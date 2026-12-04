package com.neurotab.connect

import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.security.SecureRandom
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * Protocolo do Bluetooth LE com a Ponte (o mesmo de ponte/bletunnel.go; vetor conferido nos dois testes).
 * Pedaço: [id 2][seq 2][flags 1][dados]; flags&1 = último. Mensagem: nonce(12) + AES-256-GCM, AAD = sentido
 * ('P' do celular, 'C' do computador). Chave = HMAC-SHA256(código do QR, "neurotab-ble-v1").
 */
object BleProto {
    val SERVICE: UUID = UUID.fromString("6e740001-4e54-4f4e-8b0a-6e6575726f74")
    val TO_PC: UUID = UUID.fromString("6e740002-4e54-4f4e-8b0a-6e6575726f74")
    val TO_PHONE: UUID = UUID.fromString("6e740003-4e54-4f4e-8b0a-6e6575726f74")
    const val HEADER = 5
    const val MAX_MSG = 4 shl 20
    private val rnd = SecureRandom()

    fun key(token: String): ByteArray {
        val m = Mac.getInstance("HmacSHA256")
        m.init(SecretKeySpec(token.toByteArray(Charsets.UTF_8), "HmacSHA256"))
        return m.doFinal("neurotab-ble-v1".toByteArray(Charsets.UTF_8))
    }

    fun seal(key: ByteArray, dir: Char, plain: ByteArray, nonce: ByteArray? = null): ByteArray {
        val n = nonce ?: ByteArray(12).also { rnd.nextBytes(it) }
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, n))
        c.updateAAD(byteArrayOf(dir.code.toByte()))
        return n + c.doFinal(plain)
    }

    /** null = não abriu (outro código, sentido errado ou mexido no caminho). */
    fun open(key: ByteArray, dir: Char, blob: ByteArray): ByteArray? = try {
        if (blob.size < 28) null else {
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, blob.copyOfRange(0, 12)))
            c.updateAAD(byteArrayOf(dir.code.toByte()))
            c.doFinal(blob, 12, blob.size - 12)
        }
    } catch (_: Exception) { null }

    fun chunks(id: Int, msg: ByteArray, size: Int): List<ByteArray> {
        val room = maxOf(1, size - HEADER)
        val out = mutableListOf<ByteArray>()
        var off = 0
        var seq = 0
        do {
            val n = minOf(room, msg.size - off)
            val last = off + n == msg.size
            val f = ByteBuffer.allocate(HEADER + n).putShort(id.toShort()).putShort(seq.toShort()).put((if (last) 1 else 0).toByte()).put(msg, off, n).array()
            out += f
            off += n
            seq++
        } while (off < msg.size)
        return out
    }

    /** Junta os pedaços de cada mensagem; fora de ordem descarta a mensagem. */
    class Assembler {
        private class Part(var next: Int = 0, val buf: ByteArrayOutputStream = ByteArrayOutputStream(), var at: Long = 0)
        private val parts = HashMap<Int, Part>()

        @Synchronized
        fun feed(f: ByteArray, now: Long = System.currentTimeMillis()): Pair<Int, ByteArray>? {
            if (f.size < HEADER) return null
            val b = ByteBuffer.wrap(f)
            val id = b.short.toInt() and 0xffff
            val seq = b.short.toInt() and 0xffff
            val last = (b.get().toInt() and 1) == 1
            parts.entries.removeAll { now - it.value.at > 60_000 }
            var p = parts[id]
            if (seq == 0) { p = Part(); parts[id] = p }
            if (p == null || seq != p.next || p.buf.size() + f.size - HEADER > MAX_MSG) { parts.remove(id); return null }
            p.buf.write(f, HEADER, f.size - HEADER)
            p.next++
            p.at = now
            if (!last) return null
            parts.remove(id)
            return id to p.buf.toByteArray()
        }
    }
}
