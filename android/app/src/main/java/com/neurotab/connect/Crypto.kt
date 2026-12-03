package com.neurotab.connect

import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/** Mesmas contas da página do celular: PBKDF2-HMAC-SHA256 (32 bytes) e HMAC-SHA256 em hexadecimal. */
object Crypto {
    fun hmac(key: ByteArray, data: ByteArray): ByteArray {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(key, "HmacSHA256"))
        return mac.doFinal(data)
    }

    fun pbkdf2(password: String, salt: ByteArray, iter: Int): ByteArray {
        val pass = password.toByteArray(Charsets.UTF_8)
        var u = hmac(pass, salt + byteArrayOf(0, 0, 0, 1))
        val t = u.copyOf()
        for (i in 1 until iter) {
            u = hmac(pass, u)
            for (j in t.indices) t[j] = (t[j].toInt() xor u[j].toInt()).toByte()
        }
        return t
    }

    fun hex(b: ByteArray): String = b.joinToString("") { "%02x".format(it.toInt() and 0xff) }

    fun unhex(s: String): ByteArray {
        val clean = s.trim()
        require(clean.length % 2 == 0) { "hex" }
        return ByteArray(clean.length / 2) { clean.substring(it * 2, it * 2 + 2).toInt(16).toByte() }
    }
}
