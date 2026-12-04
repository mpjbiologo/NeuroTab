package com.neurotab.connect

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.json.JSONArray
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

    @Test
    fun versoesDaRelease() {
        assertEquals(90701L, Logic.codeOf("v0.9.7.1"))
        assertEquals(90700L, Logic.codeOf("0.9.7"))
        assertEquals(1_000_000L, Logic.codeOf("1.0"))
        assertEquals(0L, Logic.codeOf("v1.0-beta"))
        assertTrue(Logic.codeOf("0.9.10") > Logic.codeOf("0.9.9.9"))
        assertEquals("ab".repeat(32), Logic.shaOf("${"AB".repeat(32)}  neurotab-connect.apk\n"))
        assertNull(Logic.shaOf("nada"))
    }

    @Test
    fun leARelease() {
        val json = """{"tag_name":"v0.9.7.1","html_url":"https://github.com/x/releases/v0.9.7.1","body":"**Novidades**\n\n- 📱 **Enviar para o celular**\n- 🔄 Atualização no app",
          "assets":[{"name":"neurotab-v0.9.7.1.zip","browser_download_url":"https://x/z.zip"},
                    {"name":"neurotab-connect.apk","browser_download_url":"https://x/neurotab-connect.apk"},
                    {"name":"neurotab-connect.apk.sha256","browser_download_url":"https://x/neurotab-connect.apk.sha256"}]}"""
        val r = Logic.parseRelease(json)!!
        assertEquals("0.9.7.1", r.version)
        assertEquals("https://x/neurotab-connect.apk", r.apk)
        assertEquals("Novidades\n• 📱 Enviar para o celular\n• 🔄 Atualização no app", r.notes)
        assertNull("sem o APK não há o que instalar", Logic.parseRelease("""{"tag_name":"v1.0","assets":[]}"""))
        assertNull(Logic.parseRelease("isto não é json"))
    }

    @Test
    fun separaOQueChegouDoComputador() {
        val items = JSONArray("""[
          {"id":"p1","at":3,"kind":"text","text":"Receita\nhttps://ex.com/bolo","title":"Receita","url":"https://ex.com/bolo","push":true,"from":{"id":"pc","name":"Notebook"}},
          {"id":"c1","at":2,"kind":"text","text":"copiado no PC","from":{"id":"pc","name":"Notebook"}},
          {"id":"m1","at":2,"kind":"media","text":"📎 foto.jpg","from":{"id":"pc"}},
          {"id":"eu","at":1,"kind":"text","text":"mandei daqui","from":{"id":"android-1"}},
          {"id":"i1","at":1,"kind":"image","text":"","image":{"data":"data:image/png;base64,AAA"},"from":{"id":"pc"}},
          {"id":"","at":1,"text":"sem id"}]""")
        val (pushed, clip) = Logic.split(items, "android-1")
        assertEquals(listOf("p1"), pushed.map { it.id })
        assertEquals(listOf("c1", "i1"), clip.map { it.id })
        assertTrue(clip[1].image)
        assertEquals("https://ex.com/bolo", Logic.linkOf(pushed[0]))
        assertEquals("Notebook", pushed[0].from)
        assertEquals("https://a.b/c", Logic.linkOf(Logic.InItem("x", 1, "veja https://a.b/c", "", "", "", false)))
        assertEquals(pushed[0], Logic.InItem.of(pushed[0].toJson()))
    }

    @Test
    fun leOsLembretes() {
        assertNull("a extensão ainda não mandou: não mexe no agendado", Logic.parseAlerts("""{"known":false,"alerts":[]}"""))
        val l = Logic.parseAlerts("""{"known":true,"at":1,"alerts":[{"id":"rem-1","at":1000,"title":"⏰ Luz","text":"boleto"},{"id":"cal-x","at":2000,"title":"📅 Dentista","kind":"event"},{"id":"","at":1,"title":"x"}]}""")!!
        assertEquals(listOf("rem-1", "cal-x"), l.map { it.id })
        assertEquals("remind", l[0].kind)
        assertEquals("event", l[1].kind)
        assertEquals(emptyList<Logic.Alert>(), Logic.parseAlerts("""{"known":true,"alerts":[]}"""))
    }

    @Test
    fun escondeCodigosNasNotificacoes() {
        assertTrue(Filter.isSecret("Banco X", "Seu código de verificação é 482913"))
        assertTrue(Filter.isSecret("WhatsApp", "Seu código do WhatsApp: 123-456. Não compartilhe".replace("-", "")))
        assertTrue(Filter.isSecret("Google", "G-ABC123 é o seu código"))
        assertFalse(Filter.isSecret("Ana", "Mandei o código do projeto no e-mail"))
        assertFalse(Filter.isSecret("Ana", "Chego às 8, tá?"))
        assertFalse(Filter.isSecret("Loja", "Pedido 123456 saiu para entrega"))
        assertTrue(Filter.isSecret("Banco", "Use o token 4829."))
        assertFalse(Filter.isSecret("Banco", "Senha do cartão alterada. Compra de R$ 1.234,56"))
    }

    private fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }

    @Test
    fun bluetoothFalaAMesmaLinguaDaPonte() {
        // os mesmos bytes de ponte/ble_vector_test.go
        val key = BleProto.key("0123456789abcdef0123")
        assertEquals("f8d7ad6b125e204b", hex(key).take(16))
        val plain = """{"m":"GET","p":"/api/ping"}""".toByteArray()
        val blob = BleProto.seal(key, 'P', plain, ByteArray(12))
        assertEquals("000000000000000000000000db2ee26508d025b8a4f00a378a120dd98c8cc5c6bebc97c14e3ff4fb0be4f884e01e8a271e4ff3c39cc405", hex(blob))
        assertEquals(String(plain), String(BleProto.open(key, 'P', blob)!!))
        assertNull("o sentido faz parte da autenticação", BleProto.open(key, 'C', blob))
        assertNull("outro código não abre", BleProto.open(BleProto.key("outro-codigo-outro-c"), 'P', blob))
        // pedaços e remontagem
        val msg = "NeuroTab ".repeat(100).toByteArray()
        val cs = BleProto.chunks(7, msg, 23)
        assertEquals((msg.size + 17) / 18, cs.size)
        val a = BleProto.Assembler()
        cs.dropLast(1).forEach { assertNull(a.feed(it)) }
        val (id, out) = a.feed(cs.last())!!
        assertEquals(7, id)
        assertEquals(String(msg), String(out))
        assertEquals(1, BleProto.chunks(1, ByteArray(0), 100).size)
        val c2 = BleProto.chunks(9, msg, 50)
        a.feed(c2[0]); assertNull("fora de ordem", a.feed(c2[2])); assertNull(a.feed(c2.last()))
    }
}
