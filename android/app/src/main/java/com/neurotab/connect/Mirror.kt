package com.neurotab.connect

import android.Manifest
import android.app.Notification
import android.app.RemoteInput
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.telecom.TelecomManager
import android.util.Base64
import androidx.core.graphics.drawable.toBitmap
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors

/**
 * Notificações e ligações no computador (0.9.7.2, #93). O serviço de notificações do Android (que já existia para os
 * bancos) também espelha as notificações dos apps escolhidos e as ligações, e fica esperando os comandos da NeuroTab
 * (responder, dispensar, atender, recusar) pela Ponte. Códigos e senhas ficam escondidos.
 */
object Mirror {
    /** Marcados na primeira vez (a pessoa muda na lista). */
    val DEFAULT_APPS = setOf(
        "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "org.thunderdog.challegram", "org.thoughtcrime.securesms",
        "com.facebook.orca", "com.instagram.android", "com.google.android.gm", "com.microsoft.office.outlook",
        "com.google.android.apps.messaging", "com.samsung.android.messaging", "com.android.mms", "com.discord", "com.Slack",
        "com.microsoft.teams", "com.google.android.apps.dynamite",
    )
    fun likely(pkg: String) = pkg in DEFAULT_APPS

    private val io = Executors.newSingleThreadExecutor()
    private val lastSent = LinkedHashMap<String, String>()
    private val icons = HashMap<String, String>()
    @Volatile var call: JSONObject? = null

    fun on(p: Prefs) = p.notifOn && p.paired && p.notifDisclosureOk

    fun appOn(p: Prefs, pkg: String) = pkg in (p.notifApps ?: DEFAULT_APPS)

    private fun label(ctx: Context, pkg: String) = try {
        ctx.packageManager.getApplicationLabel(ctx.packageManager.getApplicationInfo(pkg, 0)).toString()
    } catch (_: Exception) { pkg }

    private fun icon(ctx: Context, pkg: String): String = icons.getOrPut(pkg) {
        try {
            val bmp = ctx.packageManager.getApplicationIcon(pkg).toBitmap(64, 64, Bitmap.Config.ARGB_8888)
            val out = ByteArrayOutputStream()
            bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
            "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        } catch (_: Exception) { "" }
    }

    private fun canReply(n: Notification) = n.actions?.any { a -> a.remoteInputs?.any { it.allowFreeFormInput } == true } == true

    /** Texto da notificação: a conversa (últimas mensagens), o texto grande ou as linhas. */
    private fun textOf(n: Notification): String {
        val ex = n.extras
        @Suppress("DEPRECATION") val msgs = ex.getParcelableArray(Notification.EXTRA_MESSAGES)
        if (msgs != null && msgs.isNotEmpty()) {
            val list = Notification.MessagingStyle.Message.getMessagesFromBundleArray(msgs)
            val group = ex.getBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION, false)
            val lines = list.takeLast(4).map { m ->
                val who = (if (Build.VERSION.SDK_INT >= 28) m.senderPerson?.name else null) ?: @Suppress("DEPRECATION") m.sender
                if (group && who != null) "$who: ${m.text}" else m.text.toString()
            }
            if (lines.isNotEmpty()) return lines.joinToString("\n")
        }
        val big = ex.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()
        if (!big.isNullOrBlank()) return big
        val t = ex.getCharSequence(Notification.EXTRA_TEXT)?.toString()
        if (!t.isNullOrBlank()) return t
        return ex.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)?.joinToString("\n").orEmpty()
    }

    /** Notificação → o que vai à NeuroTab (null = não vai). */
    fun toJson(ctx: Context, sbn: StatusBarNotification): JSONObject? {
        val n = sbn.notification ?: return null
        if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return null
        if (n.flags and Notification.FLAG_ONGOING_EVENT != 0) return null // música, download, navegação…
        val ex = n.extras ?: return null
        val title = (ex.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE) ?: ex.getCharSequence(Notification.EXTRA_TITLE))?.toString().orEmpty()
        var text = textOf(n)
        if (title.isBlank() && text.isBlank()) return null
        var reply = canReply(n)
        if (Filter.isSecret(title, text)) { text = "🔒 Parece um código ou senha: veja no celular."; reply = false }
        return JSONObject().put("key", sbn.key).put("pkg", sbn.packageName).put("app", label(ctx, sbn.packageName))
            .put("icon", icon(ctx, sbn.packageName)).put("title", title.take(200)).put("text", text.take(2000))
            .put("convo", ex.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString().orEmpty().take(120))
            .put("at", sbn.postTime).put("canReply", reply)
    }

    fun isCall(sbn: StatusBarNotification) = sbn.notification?.category == Notification.CATEGORY_CALL

    /** Ligação → {state: ringing|active, name}. */
    fun callOf(ctx: Context, sbn: StatusBarNotification): JSONObject {
        val n = sbn.notification
        val ex = n.extras
        var state = "active"
        if (Build.VERSION.SDK_INT >= 31 && ex.containsKey(Notification.EXTRA_CALL_TYPE)) {
            state = if (ex.getInt(Notification.EXTRA_CALL_TYPE) == 2) "active" else "ringing" // 1 = entrando, 3 = triagem
        } else if (n.fullScreenIntent != null) state = "ringing"
        val person = when {
            Build.VERSION.SDK_INT >= 33 -> ex.getParcelable(Notification.EXTRA_CALL_PERSON, android.app.Person::class.java)?.name?.toString()
            Build.VERSION.SDK_INT >= 31 -> @Suppress("DEPRECATION") (ex.getParcelable<android.app.Person>(Notification.EXTRA_CALL_PERSON))?.name?.toString()
            else -> null
        }
        val name = person ?: ex.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        return JSONObject().put("state", state).put("name", name.take(120)).put("key", sbn.key).put("app", label(ctx, sbn.packageName))
            .put("canAnswer", canAnswer(ctx) || (n.actions?.size ?: 0) >= 2)
    }

    fun canAnswer(ctx: Context) = ctx.checkSelfPermission(Manifest.permission.ANSWER_PHONE_CALLS) == PackageManager.PERMISSION_GRANTED

    /** Manda à Ponte, fora da linha principal. Sem rede, perde (notificação velha não interessa). */
    fun post(ctx: Context, j: JSONObject) {
        val app = ctx.applicationContext
        io.execute { try { Api(Prefs(app)).notif(j) } catch (_: Exception) { } }
    }

    fun posted(ctx: Context, sbn: StatusBarNotification) {
        val p = Prefs(ctx)
        if (!on(p) || sbn.packageName == ctx.packageName) return
        if (isCall(sbn)) {
            if (!p.callsOn) return
            val c = callOf(ctx, sbn)
            if (c.toString() == call?.toString()) return
            call = c
            post(ctx, JSONObject(c.toString()).put("kind", "call"))
            return
        }
        if (!appOn(p, sbn.packageName)) return
        val j = toJson(ctx, sbn) ?: return
        val sig = j.optString("title") + "\u0000" + j.optString("text")
        synchronized(lastSent) {
            if (lastSent[sbn.key] == sig) return // o app só atualizou a mesma notificação
            lastSent[sbn.key] = sig
            if (lastSent.size > 300) lastSent.remove(lastSent.keys.first())
        }
        post(ctx, j.put("kind", "notif"))
    }

    fun removed(ctx: Context, sbn: StatusBarNotification) {
        val p = Prefs(ctx)
        if (!on(p)) return
        if (isCall(sbn)) {
            if (call?.optString("key") == sbn.key) { call = null; post(ctx, JSONObject().put("kind", "call").put("state", "ended")) }
            return
        }
        val was = synchronized(lastSent) { lastSent.remove(sbn.key) } ?: return
        if (was.isNotEmpty()) post(ctx, JSONObject().put("kind", "removed").put("key", sbn.key))
    }

    /** Tudo o que está aberto agora (ao ligar, a cada poucos minutos e quando a NeuroTab pede). */
    fun state(s: NotificationListenerService): JSONObject {
        val p = Prefs(s)
        val arr = JSONArray()
        val active = try { s.activeNotifications ?: emptyArray() } catch (_: Exception) { emptyArray() }
        synchronized(lastSent) { lastSent.clear() }
        var c: JSONObject? = null
        for (sbn in active) {
            if (sbn.packageName == s.packageName) continue
            if (isCall(sbn)) { if (p.callsOn) c = callOf(s, sbn); continue }
            if (!appOn(p, sbn.packageName)) continue
            val j = toJson(s, sbn) ?: continue
            synchronized(lastSent) { lastSent[sbn.key] = j.optString("title") + "\u0000" + j.optString("text") }
            arr.put(j)
        }
        call = c
        return JSONObject().put("kind", "state").put("notifs", arr).put("call", c ?: JSONObject.NULL)
    }

    // ---------- comandos da NeuroTab ----------
    private fun find(s: NotificationListenerService, key: String) = try { s.activeNotifications?.firstOrNull { it.key == key } } catch (_: Exception) { null }

    private fun callAction(s: NotificationListenerService, answer: Boolean): Notification.Action? {
        val sbn = try { s.activeNotifications?.firstOrNull { isCall(it) } } catch (_: Exception) { null } ?: return null
        val acts = sbn.notification.actions ?: return null
        val words = if (answer) Regex("(?i)atender|answer|aceitar|accept|responder") else Regex("(?i)recusar|decline|rejeitar|reject|desligar|hang ?up|encerrar|end")
        return acts.firstOrNull { words.containsMatchIn(it.title ?: "") } ?: if (acts.size >= 2) (if (answer) acts.last() else acts.first()) else null
    }

    /** Executa um comando. Devolve null = deu certo, ou a mensagem de erro para a NeuroTab mostrar. */
    @Suppress("DEPRECATION", "MissingPermission")
    fun run(s: NotificationListenerService, cmd: JSONObject): String? {
        val action = cmd.optString("action")
        val key = cmd.optString("key")
        return try {
            when (action) {
                "sync" -> { post(s, state(s)); null }
                "dismiss" -> { s.cancelNotification(key); null }
                "reply" -> {
                    val sbn = find(s, key) ?: return "A notificação já não está no celular."
                    val a = sbn.notification.actions?.firstOrNull { x -> x.remoteInputs?.any { it.allowFreeFormInput } == true }
                        ?: return "Este app não aceita resposta pela notificação."
                    val ri = a.remoteInputs.first { it.allowFreeFormInput }
                    val intent = Intent()
                    RemoteInput.addResultsToIntent(a.remoteInputs, intent, Bundle().apply { putCharSequence(ri.resultKey, cmd.optString("text")) })
                    a.actionIntent.send(s, 0, intent)
                    null
                }
                "answer" -> {
                    if (canAnswer(s)) {
                        s.getSystemService(TelecomManager::class.java).acceptRingingCall()
                    } else {
                        (callAction(s, true) ?: return "Permita \"Atender e recusar ligações\" no app NeuroTab Connect.").actionIntent.send()
                    }
                    // viva-voz, se o Android deixar (a voz continua no celular)
                    Handler(Looper.getMainLooper()).postDelayed({
                        try { s.getSystemService(AudioManager::class.java).isSpeakerphoneOn = true } catch (_: Exception) { }
                    }, 1500)
                    null
                }
                "decline", "hangup" -> {
                    if (Build.VERSION.SDK_INT >= 28 && canAnswer(s)) {
                        if (!s.getSystemService(TelecomManager::class.java).endCall()) return "O celular não deixou encerrar a ligação."
                    } else {
                        (callAction(s, false) ?: return "Permita \"Atender e recusar ligações\" no app NeuroTab Connect.").actionIntent.send()
                    }
                    null
                }
                else -> "Comando desconhecido."
            }
        } catch (e: Exception) {
            "O celular não conseguiu: ${e.message ?: e.javaClass.simpleName}"
        }
    }
}
