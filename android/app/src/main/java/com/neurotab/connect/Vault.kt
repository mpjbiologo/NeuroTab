package com.neurotab.connect

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.biometric.BiometricManager
import org.json.JSONObject
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * 0.9.7.9: a senha do cofre das Finanças (do computador), quando ele está bloqueado e o celular tem gastos para mandar.
 * - Vai cifrada com uma chave tirada do código do QR (o mesmo de src/lib/vault-seal.js; vetor nos dois testes):
 *   chave = HMAC-SHA256(código, "neurotab-vault-v1"); selo = nonce(12) + AES-256-GCM(senha), AAD "V".
 * - Salvar é opcional: fica cifrada pelo chip de segurança do Android (Keystore) e, se a pessoa quiser,
 *   só sai depois da digital, do rosto ou do PIN/padrão/senha da tela (BiometricPrompt na VaultActivity).
 */
object Vault {
    const val AUTH = BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL
    private const val ALIAS = "neurotab-vault"
    private val rnd = SecureRandom()

    fun key(token: String): ByteArray = Crypto.hmac(token.toByteArray(Charsets.UTF_8), "neurotab-vault-v1".toByteArray(Charsets.UTF_8))

    fun seal(token: String, password: String, nonce: ByteArray? = null): String {
        val n = nonce ?: ByteArray(12).also { rnd.nextBytes(it) }
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key(token), "AES"), GCMParameterSpec(128, n))
        c.updateAAD(byteArrayOf('V'.code.toByte()))
        return java.util.Base64.getEncoder().encodeToString(n + c.doFinal(password.toByteArray(Charsets.UTF_8)))
    }

    /** O que vai no pedido /api/fin. */
    fun field(p: Prefs, password: String): JSONObject = JSONObject().put("mode", if (p.vaultUnlock) "unlock" else "store").put("seal", seal(p.token, password))

    /** O aparelho tem digital, rosto ou bloqueio de tela para confirmar? */
    fun canConfirm(ctx: Context): Boolean = BiometricManager.from(ctx).canAuthenticate(AUTH) == BiometricManager.BIOMETRIC_SUCCESS

    // ---------- guardar no celular (Keystore) ----------

    private fun ksKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        g.init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
        return g.generateKey()
    }

    fun save(p: Prefs, password: String, confirm: Boolean) {
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, ksKey())
        p.vaultSaved = Base64.encodeToString(c.iv + c.doFinal(password.toByteArray(Charsets.UTF_8)), Base64.NO_WRAP)
        p.vaultConfirm = confirm
    }

    /** A senha salva, ou null. Quem pede confirmação (digital/PIN) chama isto só depois dela. */
    fun saved(p: Prefs): String? = try {
        val b = Base64.decode(p.vaultSaved, Base64.NO_WRAP)
        if (b.size < 13) null else {
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE, ksKey(), GCMParameterSpec(128, b.copyOfRange(0, 12)))
            String(c.doFinal(b, 12, b.size - 12), Charsets.UTF_8)
        }
    } catch (_: Exception) { null }

    fun forget(p: Prefs) { p.vaultSaved = ""; p.vaultConfirm = false }

    /** O envio automático (sem tela) pode usar a senha salva? Só se ela não pede confirmação. */
    fun automatic(p: Prefs): String? = if (p.vaultSaved.isNotEmpty() && !p.vaultConfirm) saved(p) else null
}
