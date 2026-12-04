package com.neurotab.connect

/**
 * O que sai do celular: só notificações dos apps de banco escolhidos que tenham um valor em reais
 * e que não sejam códigos, tokens ou senhas. Quem decide se é gasto ou recebimento é a NeuroTab no computador.
 */
object Filter {
    private val money = Regex("""(R\$\s?-?\s?\d|BRL\s?\d)""")
    private val secret = Regex("""(?i)(c[oó]digo|token|senha|verifica[cç][aã]o|\bOTP\b)""")

    fun looksLikeMoney(title: String, text: String): Boolean {
        val all = "$title\n$text"
        return money.containsMatchIn(all) && !secret.containsMatchIn(all)
    }

    private val code = Regex("""(?<!\d[.,]|\d)\d{4,8}(?!\d|[.,]\d)|\b[A-Z0-9]{6,8}\b""")

    /** Notificação que parece código de verificação ou senha (0.9.7.2): o texto não sai do celular. */
    fun isSecret(title: String, text: String): Boolean {
        val all = "$title\n$text"
        return secret.containsMatchIn(all) && code.containsMatchIn(all)
    }

    /** Lê o link do QR (http://ip:porta/#t=…) ou o do botão "Ligar o app" (neurotab://pair?u=…&t=…). */
    fun parsePairLink(raw: String): Pair<String, String>? {
        val s = raw.trim()
        if (s.startsWith("neurotab://", ignoreCase = true)) {
            val q = s.substringAfter('?', "")
            val m = q.split('&').mapNotNull { kv -> kv.split('=', limit = 2).takeIf { it.size == 2 }?.let { it[0] to java.net.URLDecoder.decode(it[1], "UTF-8") } }.toMap()
            val u = m["u"]?.trimEnd('/') ?: return null
            val t = m["t"] ?: return null
            return if (u.startsWith("http://") && t.length >= 16) u to t else null
        }
        val m = Regex("""^(https?://[^/#?\s]+)[^#]*#(?:.*&)?t=([^&\s]+)""").find(s) ?: return null
        val t = java.net.URLDecoder.decode(m.groupValues[2], "UTF-8")
        return if (t.length >= 16) m.groupValues[1] to t else null
    }
}
