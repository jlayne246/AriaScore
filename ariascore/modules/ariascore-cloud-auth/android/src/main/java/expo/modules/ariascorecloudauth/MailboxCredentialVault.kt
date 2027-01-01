package expo.modules.ariascorecloudauth

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** App-private, non-backed-up mailbox credentials; the encryption key never leaves Android Keystore. */
internal class MailboxCredentialVault(context: Context) {
  private val file = AtomicFile(File(context.noBackupFilesDir, "ariascore-mailbox.v1"))
  private val alias = "ariascore.email-import.credentials.v1"
  private val aad = "ariascore-email-import-v1".toByteArray(Charsets.UTF_8)

  private fun key(create: Boolean): SecretKey {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    val existing = store.getKey(alias, null) as? SecretKey
    if (existing != null) return existing
    check(create) { "Mailbox encryption key unavailable." }
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
      init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .build())
      generateKey()
    }
  }

  fun read(): String? = synchronized(lock) {
    val bytes = try { file.readFully() } catch (_: java.io.FileNotFoundException) { return@synchronized null }
    check(bytes.size in 29..8192) { "Mailbox credentials are invalid." }
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, key(false), GCMParameterSpec(128, bytes.copyOfRange(0, 12)))
    cipher.updateAAD(aad)
    String(cipher.doFinal(bytes.copyOfRange(12, bytes.size)), Charsets.UTF_8)
  }

  fun write(value: String) = synchronized(lock) {
    val plain = value.toByteArray(Charsets.UTF_8)
    require(plain.size in 1..4096)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, key(true))
    cipher.updateAAD(aad)
    check(cipher.iv.size == 12)
    val bytes = cipher.iv + cipher.doFinal(plain)
    val stream = file.startWrite()
    try {
      stream.write(bytes)
      file.finishWrite(stream)
    } catch (e: Exception) {
      file.failWrite(stream)
      throw e
    }
  }

  fun clear() = synchronized(lock) {
    file.delete()
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    store.deleteEntry(alias)
    check(!file.baseFile.exists()) { "Mailbox credential removal failed." }
  }

  companion object { private val lock = Any() }
}
