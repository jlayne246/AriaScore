#if os(iOS)
import AVFoundation
import ExpoModulesCore
import Foundation
import UIKit
import VisionKit

// VisionKit keeps its delegate weak; the session retains it for the whole scan.
private final class DocumentScannerDelegate: NSObject, VNDocumentCameraViewControllerDelegate {
  let onFinish: (VNDocumentCameraViewController, VNDocumentCameraScan) -> Void
  let onCancel: (VNDocumentCameraViewController) -> Void
  let onFailure: (VNDocumentCameraViewController, Error) -> Void

  init(onFinish: @escaping (VNDocumentCameraViewController, VNDocumentCameraScan) -> Void,
       onCancel: @escaping (VNDocumentCameraViewController) -> Void,
       onFailure: @escaping (VNDocumentCameraViewController, Error) -> Void) {
    self.onFinish = onFinish
    self.onCancel = onCancel
    self.onFailure = onFailure
    super.init()
  }

  func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
    onFinish(controller, scan)
  }

  func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
    onCancel(controller)
  }

  func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
    onFailure(controller, error)
  }
}

private final class ScannerSession {
  let promise: Promise
  let pageLimit: Int
  let byteLimit: Int
  var opening = true
  var finishing = false
  var delegate: DocumentScannerDelegate?
  weak var controller: VNDocumentCameraViewController?

  init(promise: Promise, pageLimit: Int, byteLimit: Int) {
    self.promise = promise
    self.pageLimit = pageLimit
    self.byteLimit = byteLimit
  }
}

public class AriaScoreDocumentScannerModule: Module {
  private var pending: ScannerSession?

  public func definition() -> ModuleDefinition {
    Name("AriaScoreDocumentScanner")

    AsyncFunction("scan") { (pageLimit: Int, byteLimit: Int, promise: Promise) in
      guard self.pending == nil else {
        promise.reject("ERR_SCAN_BUSY", "A document scan is already running.")
        return
      }
      guard (1...100).contains(pageLimit), (1...(100 * 1024 * 1024)).contains(byteLimit) else {
        promise.reject("ERR_SCAN_LIMIT", "No space remains in this score. Remove pages or create the PDF.")
        return
      }
      guard VNDocumentCameraViewController.isSupported else {
        promise.reject("ERR_SCAN_UNAVAILABLE", "Document scanning is not supported on this device. Use the basic camera or import photos.")
        return
      }

      let session = ScannerSession(promise: promise, pageLimit: pageLimit, byteLimit: byteLimit)
      self.pending = session
      switch AVCaptureDevice.authorizationStatus(for: .video) {
      case .authorized:
        self.presentScanner(session)
      case .notDetermined:
        AVCaptureDevice.requestAccess(for: .video) { [weak self, weak session] granted in
          DispatchQueue.main.async {
            guard let self, let session, self.pending === session else { return }
            if granted {
              self.presentScanner(session)
            } else {
              self.reject(session, "ERR_SCAN_PERMISSION", "Allow camera access in Settings to scan music.")
            }
          }
        }
      default:
        self.reject(session, "ERR_SCAN_PERMISSION", "Allow camera access in Settings to scan music.")
      }
    }.runOnQueue(.main)

    AsyncFunction("cancelOpening") { () -> Bool in
      guard let session = self.pending, session.opening else { return false }
      self.pending = nil
      session.promise.resolve(nil)
      return true
    }.runOnQueue(.main)

    OnDestroy {
      DispatchQueue.main.async { [self] in
        guard let session = self.pending else { return }
        self.pending = nil
        session.controller?.dismiss(animated: false)
        session.promise.reject("ERR_SCAN_INTERRUPTED", "The document scan was interrupted.")
      }
    }
  }

  private func reject(_ session: ScannerSession, _ code: String, _ message: String) {
    guard pending === session else { return }
    pending = nil
    session.promise.reject(code, message)
  }

  private func presentScanner(_ session: ScannerSession) {
    guard pending === session else { return }
    guard let presenter = appContext?.utilities?.currentViewController(),
          presenter.viewIfLoaded?.window != nil,
          !presenter.isBeingDismissed, !presenter.isBeingPresented else {
      reject(session, "ERR_SCAN_OPEN", "The document scanner could not open. Try again.")
      return
    }
    let controller = VNDocumentCameraViewController()
    let delegate = DocumentScannerDelegate(
      onFinish: { [weak self, weak session] controller, scan in
        guard let self, let session else { return }
        self.complete(session, controller, scan)
      },
      onCancel: { [weak self, weak session] controller in
        guard let self, let session, self.pending === session, !session.finishing else { return }
        session.finishing = true
        controller.dismiss(animated: true) {
          guard self.pending === session else { return }
          self.pending = nil
          session.promise.resolve(nil)
        }
      },
      onFailure: { [weak self, weak session] controller, _ in
        guard let self, let session, self.pending === session, !session.finishing else { return }
        session.finishing = true
        controller.dismiss(animated: true) {
          self.reject(session, "ERR_SCAN_FAILED", "The document scanner could not finish. Try again or use the basic camera.")
        }
      }
    )
    session.delegate = delegate
    session.controller = controller
    controller.delegate = delegate
    // Use the scanner's own Cancel button, avoiding unreported swipe dismissal.
    controller.modalPresentationStyle = .fullScreen
    controller.isModalInPresentation = true
    session.opening = false
    presenter.present(controller, animated: true)
  }

  private func complete(_ session: ScannerSession, _ controller: VNDocumentCameraViewController, _ scan: VNDocumentCameraScan) {
    guard pending === session, !session.finishing else { return }
    session.finishing = true
    controller.dismiss(animated: true) { [weak self] in
      guard let self, self.pending === session else { return }
      guard scan.pageCount > 0, scan.pageCount <= session.pageLimit else {
        self.reject(session, "ERR_SCAN_LIMIT", "Too many or no scanned pages. Scan up to \(session.pageLimit) remaining pages.")
        return
      }
      // Preserve page order and high-quality notation. Encode one page at a time
      // away from the main queue; release each temporary image/data promptly.
      DispatchQueue.global(qos: .userInitiated).async { [weak self] in
        var files: [URL] = []
        var total = 0
        var failure: String?
        do {
          guard let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else {
            throw ScannerExportError("The app cache is unavailable.")
          }
          try FileManager.default.createDirectory(at: cache, withIntermediateDirectories: true)
          for index in 0..<scan.pageCount {
            try autoreleasepool {
              guard let jpeg = scan.imageOfPage(at: index).jpegData(compressionQuality: 0.96), !jpeg.isEmpty else {
                throw ScannerExportError("A scanned page could not be encoded.")
              }
              guard jpeg.count <= session.byteLimit - total else {
                throw ScannerExportError("The scanned pages exceed the remaining 100 MB score limit. Scan a smaller batch.")
              }
              let url = cache.appendingPathComponent("scan-visionkit-\(UUID().uuidString).jpg")
              files.append(url)
              try jpeg.write(to: url, options: .atomic)
              total += jpeg.count
            }
          }
        } catch {
          failure = (error as? ScannerExportError)?.message ?? "Unable to save scanned pages."
        }
        let output = files
        let errorMessage = failure
        DispatchQueue.main.async {
          guard let self, self.pending === session else {
            output.forEach { try? FileManager.default.removeItem(at: $0) }
            return
          }
          if let errorMessage {
            output.forEach { try? FileManager.default.removeItem(at: $0) }
            self.reject(session, "ERR_SCAN_COPY", errorMessage)
          } else {
            self.pending = nil
            session.promise.resolve(output.map { $0.absoluteString })
          }
        }
      }
    }
  }
}

private struct ScannerExportError: Error {
  let message: String
  init(_ message: String) { self.message = message }
}
#endif
