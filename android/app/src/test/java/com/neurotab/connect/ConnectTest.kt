package com.neurotab.connect

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ConnectTest {
    @Test
    fun pbkdf2EHmacIguaisAosDaPaginaDoCelular() {
        // mesmos valores calculados com o crypto do Node (PBKDF2-HMAC-SHA256, 20000 voltas, 32 bytes)
        val key = Crypto.pbkdf2("sénha123", Crypto.unhex("00112233445566778899aabbccddeeff"), 20000)
        assertEquals("aab5dcb1c60ffe727408fb888c293cd94ce14aaddddec31f09667efd27c45b6b", Crypto.hex(key))
        assertEquals("185bf0a2ad63a2dd3561de8d03ad3c0164f133fdada19a5c9af1650b930c4835", Crypto.hex(Crypto.hmac(key, "abc123".toByteArray())))
    }

    @Test
    fun soSaiNotificacaoComValorESemCodigo() {
        assertTrue(Filter.looksLikeMoney("Compra aprovada", "Compra de R$ 45,90 em IFOOD"))
        assertTrue(Filter.looksLikeMoney("Pix recebido", "Você recebeu R$10,00"))
        assertFalse(Filter.looksLikeMoney("Nubank", "Seu código de verificação é 1234 para a compra de R$ 10,00"))
        assertFalse(Filter.looksLikeMoney("Promoção", "Aproveite as ofertas"))
    }

    @Test
    fun leOsDoisTiposDeLink() {
        val tok = "abcdef0123456789abcd"
        assertEquals("http://192.168.0.5:41414" to tok, Filter.parsePairLink("http://192.168.0.5:41414/#t=$tok"))
        assertEquals("http://192.168.0.5:41414" to tok, Filter.parsePairLink("neurotab://pair?u=http%3A%2F%2F192.168.0.5%3A41414&t=$tok&n=PC"))
        assertNull(Filter.parsePairLink("http://192.168.0.5:41414/"))
        assertNull(Filter.parsePairLink("neurotab://pair?u=ftp%3A%2F%2Fx&t=$tok"))
    }

    @Test
    fun sugereBancos() {
        assertTrue(Banks.likely("com.nu.production", "Nubank"))
        assertTrue(Banks.likely("com.algo", "Banco Fictício"))
        assertFalse(Banks.likely("com.whatsapp", "WhatsApp"))
    }
}
