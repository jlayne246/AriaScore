package expo.modules.ariascorecloudauth

import android.app.Activity
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.Scope
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.functions.Queues

class AriaScoreCloudAuthModule : Module() {
  private var pending: Promise? = null
  private val requestCode = 27421
  private val driveScope = "https://www.googleapis.com/auth/drive.file"
  // Diagnostic: use the same per-file grant for library and Inbox access.
  private val inboxScope = driveScope
  private var requestedScope = driveScope

  private fun reject(code: String, message: String) {
    val promise = pending
    pending = null
    promise?.reject(code, message, null)
  }

  private fun complete(result: AuthorizationResult) {
    val token = result.accessToken
    if (token.isNullOrBlank() || !result.grantedScopes.contains(requestedScope)) {
      reject("ERR_DRIVE_SCOPE", "Google Drive permission was not granted.")
      return
    }
    // Refuse previously granted broader Drive scopes so they cannot invalidate this experiment.
    if (result.grantedScopes.any { it.startsWith("https://www.googleapis.com/auth/drive") && it != driveScope }) {
      reject("ERR_DRIVE_SCOPE", "Broader Drive permission detected. Use a fresh test Google account with only per-file access.")
      return
    }
    val promise = pending
    pending = null
    // Token is passed only to the foreground diagnostic caller; never logged or persisted.
    promise?.resolve(token)
  }

  private fun authorize(scope: String, promise: Promise, interactive: Boolean = true) {
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("ERR_NO_ACTIVITY", "Open AriaScore before connecting Google Drive.", null)
      } else if (pending != null) {
        promise.reject("ERR_AUTH_BUSY", "Google authorization is already in progress.", null)
      } else {
        pending = promise
        requestedScope = scope
        try {
          val request = AuthorizationRequest.builder()
            .setRequestedScopes(listOf(Scope(scope)))
            .build()
          Identity.getAuthorizationClient(activity).authorize(request)
            .addOnSuccessListener { result ->
              if (pending !== promise) return@addOnSuccessListener
              if (result.hasResolution()) {
                if (!interactive) {
                  reject("ERR_AUTH_INTERACTION_REQUIRED", "Google Drive discovery needs authorization.")
                  return@addOnSuccessListener
                }
                val intent = result.pendingIntent
                if (intent == null) {
                  reject("ERR_AUTH_RESOLUTION", "Google authorization could not open.")
                } else {
                  try {
                    activity.startIntentSenderForResult(intent.intentSender, requestCode, null, 0, 0, 0)
                  } catch (_: Exception) {
                    reject("ERR_AUTH_RESOLUTION", "Google authorization could not open.")
                  }
                }
              } else {
                complete(result)
              }
            }
            .addOnFailureListener { error ->
              if (pending === promise) {
                val status = (error as? ApiException)?.statusCode
                reject("ERR_AUTH", "Google authorization failed" + (status?.let { " (status $it)" } ?: "") + ".")
              }
            }
        } catch (_: Exception) {
          reject("ERR_AUTH", "Google authorization could not start.")
        }
      }
  }

  override fun definition() = ModuleDefinition {
    Name("AriaScoreCloudAuth")
    AsyncFunction("readEmailMailbox") {
      MailboxCredentialVault(requireNotNull(appContext.reactContext)).read()
    }
    AsyncFunction("writeEmailMailbox") { value: String ->
      MailboxCredentialVault(requireNotNull(appContext.reactContext)).write(value)
    }
    AsyncFunction("clearEmailMailbox") {
      MailboxCredentialVault(requireNotNull(appContext.reactContext)).clear()
    }
    AsyncFunction("authorize") { promise: Promise -> authorize(driveScope, promise) }.runOnQueue(Queues.MAIN)
    AsyncFunction("authorizeDiscovery") { promise: Promise -> authorize(inboxScope, promise) }.runOnQueue(Queues.MAIN)
    AsyncFunction("refreshDiscovery") { promise: Promise -> authorize(inboxScope, promise, false) }.runOnQueue(Queues.MAIN)

    OnActivityResult { activity, result ->
      if (result.requestCode == requestCode && pending != null) {
        val data = result.data
        if (result.resultCode != Activity.RESULT_OK || data == null) {
          reject("ERR_AUTH_CANCELLED", "Google authorization was cancelled.")
        } else {
          try {
            complete(Identity.getAuthorizationClient(activity).getAuthorizationResultFromIntent(data))
          } catch (error: ApiException) {
            reject("ERR_AUTH", "Google authorization failed (status ${error.statusCode}).")
          } catch (_: Exception) {
            reject("ERR_AUTH", "Google authorization returned an invalid result.")
          }
        }
      }
    }

    OnActivityDestroys {
      reject("ERR_AUTH_INTERRUPTED", "Google authorization was interrupted.")
    }
  }
}
