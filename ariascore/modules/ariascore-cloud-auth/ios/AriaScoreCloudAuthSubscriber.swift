import ExpoModulesCore
import GoogleSignIn
import UIKit

public class AriaScoreCloudAuthSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    open url: URL,
    options: [UIApplication.OpenURLOptionsKey: Any] = [:]
  ) -> Bool {
    // Do not intercept AriaScore share links or Expo development URLs.
    guard let clientID = Bundle.main.object(forInfoDictionaryKey: "GIDClientID") as? String,
          url.scheme == clientID.split(separator: ".").reversed().joined(separator: ".") else {
      return false
    }
    return GIDSignIn.sharedInstance.handle(url)
  }
}
