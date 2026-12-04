package com.neurotab.connect

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject
import java.security.MessageDigest

/**
 * Lê as notificações dos apps de banco escolhidos e põe na fila as que têm um valor em reais. Desde a 0.9.7.2,
 * também espelha as notificações dos apps escolhidos e as ligações na NeuroTab (Mirror) e espera os comandos dela.
 * (O nome da classe fica: o acesso que a pessoa deu no Android está ligado a ele.)
 */
class BankNotificationService : NotificationListenerService() {
    @Volatile private var alive = false
    private var loop: Thread? = null

    override fun onListenerConnected() {
        alive = true
        Ble.start(this) // Bluetooth (em teste): o serviço fica de pé, então o anúncio também
        if (loop?.isAlive == true) return
        loop = Thread { commands() }.apply { isDaemon = true; name = "neurotab-cmds"; start() }
    }

    override fun onListenerDisconnected() { alive = false; loop?.interrupt() }

    override fun onDestroy() { alive = false; loop?.interrupt(); super.onDestroy() }

    override fun onNotificationRemoved(sbn: StatusBarNotification) = Mirror.removed(this, sbn)

    /** Espera os comandos da NeuroTab pela Ponte. Sem Wi-Fi de casa, tenta de novo cada vez mais devagar. */
    private fun commands() {
        var backoff = 2_000L
        var lastState = 0L
        while (alive) {
            try {
                val p = Prefs(this)
                if (!Mirror.on(p)) { Thread.sleep(30_000); continue }
                if (System.currentTimeMillis() - lastState > 5 * 60_000) { Mirror.post(this, Mirror.state(this)); lastState = System.currentTimeMillis() }
                for (c in Api(p).cmds()) {
                    val err = Mirror.run(this, c)
                    if (c.optString("action") != "sync") {
                        Mirror.post(this, JSONObject().put("kind", "result").put("cmd", c.optString("id")).put("action", c.optString("action")).put("ok", err == null).put("error", err ?: ""))
                    }
                }
                backoff = 2_000L
            } catch (_: InterruptedException) {
                return
            } catch (_: Exception) {
                try { Thread.sleep(backoff) } catch (_: InterruptedException) { return }
                backoff = minOf(backoff * 2, 60_000L)
            }
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        Mirror.posted(this, sbn)
        val p = Prefs(this)
        if (!p.finOn || !p.paired || !p.disclosureOk) return
        val pkg = sbn.packageName ?: return
        if (pkg == packageName || pkg !in (p.banks ?: emptySet())) return
        val n = sbn.notification ?: return
        if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
        val ex = n.extras ?: return
        val title = ex.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val lines = ex.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)?.joinToString("\n") { it.toString() }
        val text = (ex.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: ex.getCharSequence(Notification.EXTRA_TEXT))?.toString()
            ?.takeIf { it.isNotBlank() } ?: lines.orEmpty()
        if (text.isBlank() || !Filter.looksLikeMoney(title, text)) return
        // "when" muda a cada notificação nova e fica igual quando o app só atualiza a mesma
        val id = sha("$pkg|${sbn.key}|${n.`when`}|$title|$text").take(24)
        if (p.seen(id)) return
        val app = try { packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString() } catch (_: Exception) { pkg }
        Queue(this).add(JSONObject().put("type", "fin").put("id", id).put("pkg", pkg).put("app", app)
            .put("title", title.take(200)).put("text", text.take(1000)).put("at", sbn.postTime))
        Sender.kick(this)
    }

    private fun sha(s: String): String =
        MessageDigest.getInstance("SHA-256").digest(s.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it.toInt() and 0xff) }
}
