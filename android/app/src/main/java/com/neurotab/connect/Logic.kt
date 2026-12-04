package com.neurotab.connect

import org.json.JSONArray
import org.json.JSONObject

/** Partes sem Android (testadas em ConnectTest): versões, releases do GitHub, o que chegou do computador e os lembretes. */
object Logic {
    /** "v0.9.7.1" → 90701 (a mesma conta do build.gradle.kts). Formato estranho → 0. */
    fun codeOf(version: String): Long {
        val parts = version.trim().removePrefix("v").removePrefix("V").split(".")
        if (parts.isEmpty() || parts.size > 4) return 0
        val n = parts.map { it.toIntOrNull() ?: return 0 }
        return n.getOrElse(0) { 0 } * 1_000_000L + n.getOrElse(1) { 0 } * 10_000L + n.getOrElse(2) { 0 } * 100L + n.getOrElse(3) { 0 }
    }

    /** Linha do sha256sum ("<64 hex>  arquivo") → o hash em minúsculas. */
    fun shaOf(text: String): String? = Regex("""\b([0-9a-fA-F]{64})\b""").find(text)?.groupValues?.get(1)?.lowercase()

    data class Release(val version: String, val apk: String, val sha: String, val notes: String, val page: String)

    /** Resposta de /releases/latest → a versão e os links do APK e do .sha256 (sem eles, não há o que instalar). */
    fun parseRelease(json: String): Release? = try {
        val j = JSONObject(json)
        val tag = j.optString("tag_name")
        val assets = j.optJSONArray("assets") ?: JSONArray()
        var apk = ""
        var sha = ""
        for (i in 0 until assets.length()) {
            val a = assets.optJSONObject(i) ?: continue
            when (a.optString("name")) {
                "neurotab-connect.apk" -> apk = a.optString("browser_download_url")
                "neurotab-connect.apk.sha256" -> sha = a.optString("browser_download_url")
            }
        }
        if (codeOf(tag) == 0L || !apk.startsWith("https://") || !sha.startsWith("https://")) null
        else Release(tag.removePrefix("v"), apk, sha, notesOf(j.optString("body")), j.optString("html_url"))
    } catch (_: Exception) { null }

    /** As novidades sem Markdown pesado, curtas para caber no cartão. */
    fun notesOf(md: String): String = md.lines()
        .map { it.replace(Regex("""\*\*|__|`"""), "").replace(Regex("""^\s*[-*]\s+"""), "• ").trim() }
        .filter { it.isNotEmpty() && !it.startsWith("#") }
        .take(8).joinToString("\n").take(700)

    data class InItem(val id: String, val at: Long, val text: String, val title: String, val url: String, val from: String, val image: Boolean) {
        fun toJson(): JSONObject = JSONObject().put("id", id).put("at", at).put("text", text).put("title", title).put("url", url).put("from", from).put("image", image)
        companion object {
            fun of(j: JSONObject) = InItem(j.optString("id"), j.optLong("at"), j.optString("text"), j.optString("title"), j.optString("url"), j.optString("from"), j.optBoolean("image"))
        }
    }

    /**
     * Lista da Ponte (/api/items, mais novo primeiro) → (mandados com "📱 Enviar para o celular", área de transferência
     * do computador). Mídias ficam de fora; o que este celular mandou também.
     */
    fun split(items: JSONArray, myId: String): Pair<List<InItem>, List<InItem>> {
        val pushed = mutableListOf<InItem>()
        val clip = mutableListOf<InItem>()
        for (i in 0 until items.length()) {
            val p = items.optJSONObject(i) ?: continue
            val from = p.optJSONObject("from")
            if (from != null && myId.isNotEmpty() && from.optString("id") == myId) continue
            if (p.optString("kind") == "media") continue
            val img = p.optJSONObject("image")?.optString("data").orEmpty().startsWith("data:image/")
            val text = p.optString("text").take(20_000)
            if (text.isBlank() && !img) continue
            val it = InItem(p.optString("id").take(80), p.optLong("at"), text, p.optString("title").take(200), p.optString("url").take(4000), from?.optString("name").orEmpty().take(60), img)
            if (it.id.isEmpty()) continue
            if (p.optBoolean("push")) pushed += it else clip += it
        }
        return pushed to clip
    }

    data class Alert(val id: String, val at: Long, val title: String, val text: String, val kind: String) {
        fun toJson(): JSONObject = JSONObject().put("id", id).put("at", at).put("title", title).put("text", text).put("kind", kind)
    }

    /** /api/alerts → lista (null se a Ponte ainda não recebeu a lista da extensão: não mexe no que já está agendado). */
    fun parseAlerts(json: String): List<Alert>? = try {
        val j = JSONObject(json)
        if (!j.optBoolean("known", true)) null
        else {
            val arr = j.optJSONArray("alerts") ?: JSONArray()
            (0 until arr.length()).mapNotNull { i ->
                val a = arr.optJSONObject(i) ?: return@mapNotNull null
                val id = a.optString("id")
                val title = a.optString("title")
                if (id.isEmpty() || title.isEmpty() || a.optLong("at") <= 0) null
                else Alert(id.take(120), a.optLong("at"), title.take(200), a.optString("text").take(500), if (a.optString("kind") == "event") "event" else "remind")
            }
        }
    } catch (_: Exception) { null }

    /** Link sozinho no texto (para o botão "Abrir"). */
    fun linkOf(it: InItem): String = it.url.ifEmpty { Regex("""https?://\S+""").find(it.text)?.value.orEmpty() }
}
