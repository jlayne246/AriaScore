import ExpoModulesCore
import Foundation
import GoogleSignIn
import UIKit

private final class DriveAuthorizationRequest {
  let scope: String
  let interactive: Bool
  let promise: Promise

  init(scope: String, interactive: Bool, promise: Promise) {
    self.scope = scope
    self.interactive = interactive
    self.promise = promise
  }
}

public class AriaScoreCloudAuthModule: Module {
  private let driveScope = "https://www.googleapis.com/auth/drive.file"
  private let inboxScope = "https://www.googleapis.com/auth/drive"
  private var pending: DriveAuthorizationRequest?

  private var configured: Bool {
    guard let clientID = Bundle.main.object(forInfoDictionaryKey: "GIDClientID") as? String,
          clientID.hasSuffix(".apps.googleusercontent.com"),
          let urlTypes = Bundle.main.object(forInfoDictionaryKey: "CFBundleURLTypes") as? [[String: Any]] else {
      return false
    }
    let scheme = clientID.split(separator: ".").reversed().joined(separator: ".")
    return urlTypes.contains { ($0["CFBundleURLSchemes"] as? [String])?.contains(scheme) == true }
  }

  public func definition() -> ModuleDefinition {
    Name("AriaScoreCloudAuth")
    Function("isConfigured") { self.configured }
    AsyncFunction("authorize") { (promise: Promise) in
      self.authorize(self.driveScope, interactive: true, promise: promise)
    }.runOnQueue(.main)
    AsyncFunction("authorizeDiscovery") { (promise: Promise) in
      self.authorize(self.inboxScope, interactive: true, promise: promise)
    }.runOnQueue(.main)
    AsyncFunction("refreshDiscovery") { (promise: Promise) in
      self.authorize(self.inboxScope, interactive: false, promise: promise)
    }.runOnQueue(.main)

    OnDestroy {
      DispatchQueue.main.async { [self] in
        if let request = self.pending {
          self.reject(request, "ERR_AUTH_INTERRUPTED", "Google authorization was interrupted.")
        }
      }
    }
  }

  private func authorize(_ scope: String, interactive: Bool, promise: Promise) {
    guard configured else {
      promise.reject("ERR_AUTH_CONFIGURATION", "Google Drive authorization is not configured for this iOS build.")
      return
    }
    guard pending == nil else {
      promise.reject("ERR_AUTH_BUSY", "Google authorization is already in progress.")
      return
    }

    let request = DriveAuthorizationRequest(scope: scope, interactive: interactive, promise: promise)
    pending = request
    let signIn = GIDSignIn.sharedInstance
    if let user = signIn.currentUser {
      continueAuthorization(request, user: user)
    } else if signIn.hasPreviousSignIn() {
      signIn.restorePreviousSignIn { [weak self, weak request] user, _ in
        guard let self, let request, self.pending === request else { return }
        if let user {
          self.continueAuthorization(request, user: user)
        } else {
          self.startInteractiveSignIn(request)
        }
      }
    } else {
      startInteractiveSignIn(request)
    }
  }

  private func hasScope(_ scope: String, user: GIDGoogleUser) -> Bool {
    let scopes = Set(user.grantedScopes ?? [])
    return scopes.contains(scope) ||
      (scope == driveScope && scopes.contains(inboxScope))
  }

  private func presenter() -> UIViewController? {
    guard let controller = appContext?.utilities?.currentViewController(),
          controller.viewIfLoaded?.window != nil,
          !controller.isBeingDismissed, !controller.isBeingPresented else { return nil }
    return controller
  }

  private func startInteractiveSignIn(_ request: DriveAuthorizationRequest) {
    guard pending === request else { return }
    guard request.interactive else {
      reject(request, "ERR_AUTH_INTERACTION_REQUIRED", "Google Drive discovery needs authorization.")
      return
    }
    guard let controller = presenter() else {
      reject(request, "ERR_NO_ACTIVITY", "Open AriaScore before connecting Google Drive.")
      return
    }
    GIDSignIn.sharedInstance.signIn(withPresenting: controller, hint: nil, additionalScopes: [request.scope]) { [weak self, weak request] result, error in
      guard let self, let request, self.pending === request else { return }
      guard let user = result?.user, error == nil else {
        self.rejectGoogleError(request, error)
        return
      }
      self.complete(request, user: user)
    }
  }

  private func continueAuthorization(_ request: DriveAuthorizationRequest, user: GIDGoogleUser) {
    guard pending === request else { return }
    if hasScope(request.scope, user: user) {
      complete(request, user: user)
      return
    }
    guard request.interactive else {
      reject(request, "ERR_AUTH_INTERACTION_REQUIRED", "Google Drive discovery needs authorization.")
      return
    }
    guard let controller = presenter() else {
      reject(request, "ERR_NO_ACTIVITY", "Open AriaScore before connecting Google Drive.")
      return
    }
    user.addScopes([request.scope], presenting: controller) { [weak self, weak request] result, error in
      guard let self, let request, self.pending === request else { return }
      guard let user = result?.user, error == nil else {
        self.rejectGoogleError(request, error)
        return
      }
      self.complete(request, user: user)
    }
  }

  private func complete(_ request: DriveAuthorizationRequest, user: GIDGoogleUser) {
    guard pending === request else { return }
    guard hasScope(request.scope, user: user) else {
      reject(request, "ERR_DRIVE_SCOPE", "Google Drive permission was not granted.")
      return
    }
    user.refreshTokensIfNeeded { [weak self, weak request] refreshed, error in
      guard let self, let request, self.pending === request else { return }
      guard let refreshed, error == nil else {
        if request.interactive {
          self.rejectGoogleError(request, error)
        } else {
          self.reject(request, "ERR_AUTH_INTERACTION_REQUIRED", "Google Drive discovery needs authorization.")
        }
        return
      }
      guard self.hasScope(request.scope, user: refreshed),
            !refreshed.accessToken.tokenString.isEmpty else {
        self.reject(request, "ERR_DRIVE_SCOPE", "Google Drive permission was not granted.")
        return
      }
      self.pending = nil
      // The SDK handles its own Keychain state; never log or persist this token in AriaScore.
      request.promise.resolve(refreshed.accessToken.tokenString)
    }
  }

  private func rejectGoogleError(_ request: DriveAuthorizationRequest, _ error: Error?) {
    let nsError = error.map { $0 as NSError }
    if nsError?.domain == kGIDSignInErrorDomain && nsError?.code == GIDSignInErrorCode.canceled.rawValue {
      reject(request, "ERR_AUTH_CANCELLED", "Google authorization was cancelled.")
    } else {
      // Do not include OAuth URLs, account details, or tokens in errors.
      reject(request, "ERR_AUTH", "Google authorization failed. Check Google authorization and connectivity.")
    }
  }

  private func reject(_ request: DriveAuthorizationRequest, _ code: String, _ message: String) {
    guard pending === request else { return }
    pending = nil
    request.promise.reject(code, message)
  }
}
