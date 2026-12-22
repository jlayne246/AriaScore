package expo.modules.ariascoredocumentscanner

import android.app.Activity
import android.net.Uri
import android.os.Handler
import android.os.Looper
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class AriaScoreDocumentScannerModule : Module() {
  private data class Session(val promise: Promise, val pageLimit: Int, val byteLimit: Long, var opening: Boolean = true)
  // Separate from the existing Google Drive authorization request.
  private val requestCode = 27422
  private var pending: Session? = null
  private val mainHandler = Handler(Looper.getMainLooper())

  private fun finish(session: Session, result: List<String>?) {
    if (pending !== session) return
    pending = null
    session.promise.resolve(result)
  }

  private fun reject(session: Session, code: String, message: String) {
    if (pending !== session) return
    pending = null
    session.promise.reject(code, message, null)
  }

  private fun startScan(pageLimit: Int, byteLimit: Int, mode: String, promise: Promise) {
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("ERR_NO_ACTIVITY", "Open AriaScore before scanning.", null)
      } else if (pending != null) {
        promise.reject("ERR_SCAN_BUSY", "A document scan is already running.", null)
      } else if (pageLimit !in 1..100 || byteLimit !in 1..(100 * 1024 * 1024)) {
        promise.reject("ERR_SCAN_LIMIT", "No space remains in this score. Remove pages or create the PDF.", null)
      } else {
        val session = Session(promise, pageLimit, byteLimit.toLong())
        pending = session
        try {
          val scannerMode = when (mode) {
            "base" -> GmsDocumentScannerOptions.SCANNER_MODE_BASE
            "filters" -> GmsDocumentScannerOptions.SCANNER_MODE_BASE_WITH_FILTER
            "full" -> GmsDocumentScannerOptions.SCANNER_MODE_FULL
            else -> {
              reject(session, "ERR_SCAN_MODE", "Unsupported scanner mode.")
              return
            }
          }
          val options = GmsDocumentScannerOptions.Builder()
            .setScannerMode(scannerMode)
            .setGalleryImportAllowed(false)
            .setPageLimit(pageLimit)
            .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
            .build()
          GmsDocumentScanning.getClient(options).getStartScanIntent(activity)
            .addOnSuccessListener { sender ->
              if (pending !== session) return@addOnSuccessListener
              session.opening = false
              try {
                activity.startIntentSenderForResult(sender, requestCode, null, 0, 0, 0)
              } catch (_: Exception) {
                reject(session, "ERR_SCAN_OPEN", "The document scanner could not open.")
              }
            }
            .addOnFailureListener {
              reject(session, "ERR_SCAN_UNAVAILABLE", "The document scanner is unavailable. Check Google Play services or use the basic camera.")
            }
        } catch (_: Exception) {
          reject(session, "ERR_SCAN_OPEN", "The document scanner could not start.")
        }
      }
  }

  override fun definition() = ModuleDefinition {
    Name("AriaScoreDocumentScanner")

    AsyncFunction("scan") { pageLimit: Int, byteLimit: Int, promise: Promise ->
      startScan(pageLimit, byteLimit, "base", promise)
    }.runOnQueue(Queues.MAIN)
    // Expose supported modes to compatible JS bundles; no native rebuild for mode experiments.
    AsyncFunction("scanWithMode") { pageLimit: Int, byteLimit: Int, mode: String, promise: Promise ->
      startScan(pageLimit, byteLimit, mode, promise)
    }.runOnQueue(Queues.MAIN)

    // Cancel only while fetching the first scanner intent; the scanner's own
    // Back/Cancel controls handle cancellation once its activity is visible.
    AsyncFunction("cancelOpening") {
      val session = pending
      if (session != null && session.opening) {
        finish(session, null)
        true
      } else false
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { activity, result ->
      val session = pending
      if (result.requestCode == requestCode && session != null) {
        if (result.resultCode == Activity.RESULT_CANCELED) {
          finish(session, null)
        } else if (result.resultCode != Activity.RESULT_OK) {
          reject(session, "ERR_SCAN_RESULT", "The document scanner did not return a successful result.")
        } else {
          val pages = try {
            GmsDocumentScanningResult.fromActivityResultIntent(result.data)?.pages
          } catch (_: Exception) { null }
          if (pages.isNullOrEmpty()) {
            reject(session, "ERR_SCAN_RESULT", "No scanned pages were returned.")
          } else if (pages.size > session.pageLimit) {
            reject(session, "ERR_SCAN_LIMIT", "Too many scanned pages. Scan a smaller batch.")
          } else {
            val resolver = activity.contentResolver
            val cache = activity.cacheDir
            // Copy temporary provider URIs while access is valid. Keep disk I/O
            // off the main thread and enforce the remaining score byte budget.
            Thread {
              val files = mutableListOf<File>()
              try {
                var total = 0L
                val buffer = ByteArray(64 * 1024)
                for (page in pages) {
                  val file = File.createTempFile("scan-mlkit-", ".jpg", cache)
                  files.add(file)
                  resolver.openInputStream(page.imageUri)?.use { input ->
                    file.outputStream().use { output ->
                      while (true) {
                        val read = input.read(buffer)
                        if (read < 0) break
                        total += read
                        if (total > session.byteLimit) throw IllegalStateException("The scanned pages exceed the remaining 100 MB score limit.")
                        output.write(buffer, 0, read)
                      }
                    }
                  } ?: throw IllegalStateException("A scanned page could not be read.")
                  if (file.length() == 0L) throw IllegalStateException("A scanned page was empty.")
                }
                mainHandler.post {
                  if (pending === session) {
                    finish(session, files.map { Uri.fromFile(it).toString() })
                  } else files.forEach { it.delete() }
                }
              } catch (error: Exception) {
                files.forEach { it.delete() }
                mainHandler.post { reject(session, "ERR_SCAN_COPY", error.message ?: "Unable to import scanned pages.") }
              }
            }.start()
          }
        }
      }
    }
    OnActivityDestroys {
      pending?.let { reject(it, "ERR_SCAN_INTERRUPTED", "The document scan was interrupted.") }
    }
  }
}
