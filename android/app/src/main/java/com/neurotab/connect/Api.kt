package com.neurotab.connect

import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

class NeedPassword(msg: String = "senha") : Exception(msg)
class BadCode : Exception("O código de acesso mudou. Ligue o app de novo pelo QR da NeuroTab.")

/** Conversa com a NeuroTab Ponte pela rede local, com o mesmo código (e senha opcional) da página do celular. */
class Api(private val p: Prefs) {
    companion object {
        /** O Wi-Fi falhou há pouco: vai direto pelo Bluetooth por 1 min (sem esperar o tempo do Wi-Fi a cada pedido). */
        @Volatile var lanDownUntil = 0L
    }
    data class Res(val code: Int, val body: String) {
        val ok get() = code in 200..299
        fun json(): JSONObject = try { JSONObject(body) } catch (_: Exception) { JSONObject() }
    }

    private fun open(path: String, method: String, timeoutMs: Int = 20_000): HttpURLConnection {
        val c = URL(p.base + path).openConnection() as HttpURLConnection
        c.requestMethod = method
        c.connectTimeout = 6_000
        c.readTimeout = timeoutMs
        c.setRequestProperty("X-NT-Token", p.token)
        if (p.session.isNotEmpty()) c.setRequestProperty("X-NT-Session", p.session)
        return c
    }

    private fun read(c: HttpURLConnection): Res {
        val code = c.responseCode
        val body = (if (code >= 400) c.errorStream else c.inputStream)?.bufferedReader()?.use { it.readText() } ?: ""
        c.disconnect()
        return Res(code, body)
    }

    private fun raw(method: String, path: String, json: String? = null, timeoutMs: Int = 20_000): Res {
        // Bluetooth (em teste): quando o Wi-Fi não alcança o computador, o pedido vai pelo Bluetooth
        val ble = p.bleOn && Ble.ready()
        if (ble && System.currentTimeMillis() < lanDownUntil) return viaBle(method, path, json, timeoutMs)
        return try { http(method, path, json, timeoutMs) } catch (e: IOException) {
            if (!ble) throw e
            lanDownUntil = System.currentTimeMillis() + 60_000
            viaBle(method, path, json, timeoutMs)
        }
    }

    private fun viaBle(method: String, path: String, json: String?, timeoutMs: Int): Res {
        val h = mutableMapOf("X-NT-Token" to p.token)
        if (p.session.isNotEmpty()) h["X-NT-Session"] = p.session
        if (json != null) h["Content-Type"] = "application/json; charset=utf-8"
        return Ble.request(method, path, h, json?.toByteArray(Charsets.UTF_8), timeoutMs)
    }

    private fun http(method: String, path: String, json: String?, timeoutMs: Int): Res {
        val c = open(path, method, timeoutMs)
        if (json != null) {
            c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            c.outputStream.use { it.write(json.toByteArray(Charsets.UTF_8)) }
        }
        return read(c)
    }

    /** Chama a Ponte; se a senha estiver ligada e a sessão venceu, prova a senha guardada e tenta de novo. */
    @Throws(IOException::class, NeedPassword::class, BadCode::class)
    fun call(method: String, path: String, json: String? = null, timeoutMs: Int = 20_000): Res {
        var r = raw(method, path, json, timeoutMs)
        if (r.code == 403 && r.body.contains("senha")) {
            auth()
            r = raw(method, path, json, timeoutMs)
        }
        if (r.code == 401) throw BadCode()
        return r
    }

    /** Desafio da Ponte → HMAC(chave, desafio) → sessão. Sem chave guardada: NeedPassword. */
    fun auth(password: String? = null) {
        val c = raw("GET", "/api/auth").also { if (it.code == 401) throw BadCode() }
        val j = c.json()
        if (c.code == 429) throw IOException("Muitas tentativas erradas. Espere ${(j.optInt("wait", 300) + 59) / 60} min.")
        if (!j.optBoolean("need", false)) { p.session = ""; return }
        val key = when {
            password != null -> Crypto.pbkdf2(password, Crypto.unhex(j.getString("salt")), j.optInt("iter", 20000))
            p.passKey.isNotEmpty() -> Crypto.unhex(p.passKey)
            else -> throw NeedPassword()
        }
        val nonce = j.getString("nonce")
        val proof = Crypto.hex(Crypto.hmac(key, nonce.toByteArray(Charsets.UTF_8)))
        val r = raw("POST", "/api/auth", JSONObject().put("nonce", nonce).put("proof", proof).toString())
        val s = r.json().optString("session", "")
        if (s.isEmpty()) {
            p.passKey = ""
            val left = r.json().optInt("left", 0)
            throw NeedPassword(if (left > 0) "Senha errada. Restam $left tentativas." else "Senha errada. Espere alguns minutos.")
        }
        p.session = s
        p.passKey = Crypto.hex(key)
    }

    fun ping(): JSONObject {
        val r = call("GET", "/api/ping", timeoutMs = 8_000)
        if (r.code == 404) throw IOException("A NeuroTab Ponte deste computador é antiga. Atualize a Ponte (Configurações → Celular).")
        if (!r.ok) throw IOException("Erro ${r.code}")
        return r.json()
    }

    /** O que está na Ponte para o celular: área de transferência do computador e o que foi mandado com 📱. */
    fun items(): org.json.JSONArray {
        val r = call("GET", "/api/items", timeoutMs = 12_000)
        if (!r.ok) throw IOException("Erro ${r.code}")
        return r.json().optJSONArray("items") ?: org.json.JSONArray()
    }

    /** Próximos lembretes; null = Ponte antiga (sem /api/alerts) ou a extensão ainda não mandou a lista. */
    fun alerts(): List<Logic.Alert>? {
        val r = call("GET", "/api/alerts", timeoutMs = 12_000)
        if (r.code == 404) { p.ponteAlerts = false; return null }
        if (!r.ok) throw IOException("Erro ${r.code}")
        p.ponteAlerts = true
        return Logic.parseAlerts(r.body)
    }

    /** Notificação, ligação ou resultado de comando → NeuroTab (0.9.7.2). Ponte antiga (404): ignora. */
    fun notif(j: JSONObject): Res = call("POST", "/api/notif", j.put("from", from()).toString(), timeoutMs = 10_000)

    /** Espera até 25 s pelos comandos da NeuroTab (responder, dispensar, atender, recusar). */
    fun cmds(): List<JSONObject> {
        val r = call("GET", "/api/cmds?wait=25&device=" + java.net.URLEncoder.encode(p.deviceId, "UTF-8"), timeoutMs = 40_000)
        if (r.code == 404) throw IOException("Ponte antiga")
        if (!r.ok) throw IOException("Erro ${r.code}")
        val a = r.json().optJSONArray("cmds") ?: return emptyList()
        return (0 until a.length()).mapNotNull { a.optJSONObject(it) }
    }

    private fun from() = JSONObject().put("id", p.deviceId).put("name", p.deviceName)

    fun sendText(text: String, dest: String): Res =
        call("POST", "/api/send", JSONObject().put("text", text).put("dest", dest).put("from", from()).toString())

    fun sendFin(items: List<JSONObject>): Res {
        val arr = org.json.JSONArray()
        items.forEach { arr.put(it) }
        return call("POST", "/api/fin", JSONObject().put("items", arr).put("from", from()).toString(), timeoutMs = 25_000)
    }

    fun upload(file: File, name: String, mime: String): Res {
        fun go(): Res {
            val c = open("/api/upload", "POST", 120_000)
            c.doOutput = true
            c.setFixedLengthStreamingMode(file.length())
            c.setRequestProperty("Content-Type", mime.ifEmpty { "application/octet-stream" })
            c.setRequestProperty("X-NT-Name", URLEncoder.encode(name, "UTF-8"))
            c.setRequestProperty("X-NT-From-Id", URLEncoder.encode(p.deviceId, "UTF-8"))
            c.setRequestProperty("X-NT-From-Name", URLEncoder.encode(p.deviceName, "UTF-8"))
            file.inputStream().use { inp -> c.outputStream.use { inp.copyTo(it, 64 * 1024) } }
            return read(c)
        }
        var r = go()
        if (r.code == 403 && r.body.contains("senha")) { auth(); r = go() }
        if (r.code == 401) throw BadCode()
        return r
    }
}
