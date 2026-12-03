package com.neurotab.connect

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject
import java.security.MessageDigest

/** Lê as notificações dos apps de banco escolhidos e põe na fila as que têm um valor em reais. */
class BankNotificationService : NotificationListenerService() {
    override fun onNotificationPosted(sbn: StatusBarNotification) {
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
