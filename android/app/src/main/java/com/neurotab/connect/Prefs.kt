package com.neurotab.connect

import android.content.Context
import android.os.Build
import java.util.UUID

/** Configurações do app: a qual Ponte está ligado, o código, a sessão da senha e os bancos escolhidos. */
class Prefs(ctx: Context) {
    private val sp = ctx.applicationContext.getSharedPreferences("connect", Context.MODE_PRIVATE)

    var base: String
        get() = sp.getString("base", "") ?: ""
        set(v) = sp.edit().putString("base", v).apply()
    var token: String
        get() = sp.getString("token", "") ?: ""
        set(v) = sp.edit().putString("token", v).apply()
    var session: String
        get() = sp.getString("session", "") ?: ""
        set(v) = sp.edit().putString("session", v).apply()
    /** Chave derivada da senha (PBKDF2), nunca a senha. Vazia = sem senha ou ainda não digitada. */
    var passKey: String
        get() = sp.getString("passKey", "") ?: ""
        set(v) = sp.edit().putString("passKey", v).apply()
    var pcName: String
        get() = sp.getString("pcName", "") ?: ""
        set(v) = sp.edit().putString("pcName", v).apply()
    var finOn: Boolean
        get() = sp.getBoolean("finOn", true)
        set(v) = sp.edit().putBoolean("finOn", v).apply()
    /** null = ainda não escolheu (o app sugere os bancos instalados). */
    var banks: Set<String>?
        get() = if (sp.contains("banks")) sp.getStringSet("banks", emptySet())?.toSet() else null
        set(v) = if (v == null) sp.edit().remove("banks").apply() else sp.edit().putStringSet("banks", v).apply()
    /** Aviso de uso das notificações aceito (exigido pela Play Store antes de pedir o acesso). */
    var disclosureOk: Boolean
        get() = sp.getBoolean("disclosureOk", false)
        set(v) = sp.edit().putBoolean("disclosureOk", v).apply()
    var lastStatus: String
        get() = sp.getString("lastStatus", "") ?: ""
        set(v) = sp.edit().putString("lastStatus", v).putLong("lastAt", System.currentTimeMillis()).apply()
    val lastAt: Long get() = sp.getLong("lastAt", 0)

    // ---------- 0.9.7.1 ----------
    /** Avisar (notificação) quando o computador mandar algo com "📱 Enviar para o celular". */
    var notifyPush: Boolean
        get() = sp.getBoolean("notifyPush", true)
        set(v) = sp.edit().putBoolean("notifyPush", v).apply()
    /** A Ponte deste computador sabe dos lembretes (/api/alerts)? null = ainda não sabemos. */
    var ponteAlerts: Boolean?
        get() = if (sp.contains("ponteAlerts")) sp.getBoolean("ponteAlerts", false) else null
        set(v) = if (v == null) sp.edit().remove("ponteAlerts").apply() else sp.edit().putBoolean("ponteAlerts", v).apply()
    var lastFetch: Long
        get() = sp.getLong("lastFetch", 0)
        set(v) = sp.edit().putLong("lastFetch", v).apply()
    /** Versão nova encontrada no GitHub (vazio = nenhuma). */
    var updVersion: String
        get() = sp.getString("updVersion", "") ?: ""
        set(v) = sp.edit().putString("updVersion", v).apply()
    var updApk: String
        get() = sp.getString("updApk", "") ?: ""
        set(v) = sp.edit().putString("updApk", v).apply()
    var updSha: String
        get() = sp.getString("updSha", "") ?: ""
        set(v) = sp.edit().putString("updSha", v).apply()
    var updNotes: String
        get() = sp.getString("updNotes", "") ?: ""
        set(v) = sp.edit().putString("updNotes", v).apply()
    var updNotified: String
        get() = sp.getString("updNotified", "") ?: ""
        set(v) = sp.edit().putString("updNotified", v).apply()
    var updChecked: Long
        get() = sp.getLong("updChecked", 0)
        set(v) = sp.edit().putLong("updChecked", v).apply()
    /** Ids dos lembretes agendados neste celular (para cancelar os que saíram da lista). */
    var alarmIds: Set<String>
        get() = sp.getStringSet("alarmIds", emptySet())?.toSet() ?: emptySet()
        set(v) = sp.edit().putStringSet("alarmIds", v).apply()

    // ---------- 0.9.7.2: notificações e ligações no computador ----------
    var notifOn: Boolean
        get() = sp.getBoolean("notifOn", false)
        set(v) = sp.edit().putBoolean("notifOn", v).apply()
    /** Aviso de uso aceito para espelhar notificações (separado do aviso dos bancos). */
    var notifDisclosureOk: Boolean
        get() = sp.getBoolean("notifDisclosureOk", false)
        set(v) = sp.edit().putBoolean("notifDisclosureOk", v).apply()
    /** Apps cujas notificações vão para o computador; null = os de mensagem comuns (Mirror.DEFAULT_APPS). */
    var notifApps: Set<String>?
        get() = if (sp.contains("notifApps")) sp.getStringSet("notifApps", emptySet())?.toSet() else null
        set(v) = if (v == null) sp.edit().remove("notifApps").apply() else sp.edit().putStringSet("notifApps", v).apply()
    var callsOn: Boolean
        get() = sp.getBoolean("callsOn", true)
        set(v) = sp.edit().putBoolean("callsOn", v).apply()

    /** Já avisou deste item do computador? (marca na primeira vez) */
    fun pushSeen(id: String): Boolean {
        val list = (sp.getString("pushSeen", "") ?: "").split(',').filter { it.isNotEmpty() }
        if (id in list) return true
        sp.edit().putString("pushSeen", (list + id).takeLast(300).joinToString(",")).apply()
        return false
    }

    val deviceId: String
        get() {
            val cur = sp.getString("deviceId", null)
            if (cur != null) return cur
            val id = "android-" + UUID.randomUUID().toString().take(12)
            sp.edit().putString("deviceId", id).apply()
            return id
        }
    val deviceName: String get() = (Build.MANUFACTURER.replaceFirstChar { it.uppercase() } + " " + Build.MODEL).trim().take(60)

    val paired: Boolean get() = base.isNotEmpty() && token.length >= 16

    /** Ids das notificações já colocadas na fila (evita a mesma notificação atualizada duas vezes). */
    fun seen(id: String): Boolean {
        val list = (sp.getString("seen", "") ?: "").split(',').filter { it.isNotEmpty() }
        if (id in list) return true
        sp.edit().putString("seen", (list + id).takeLast(400).joinToString(",")).apply()
        return false
    }

    fun unpair() {
        sp.edit().remove("base").remove("token").remove("session").remove("passKey").remove("pcName").remove("vaultSaved").remove("vaultConfirm").apply()
    }

    /** 0.9.7.9: cofre das Finanças. true = desbloquear no computador por um tempo; false = só guardar os gastos. */
    var vaultUnlock: Boolean
        get() = sp.getBoolean("vaultUnlock", false)
        set(v) = sp.edit().putBoolean("vaultUnlock", v).apply()
    /** A senha do cofre cifrada pelo Keystore (vazio = não salva). */
    var vaultSaved: String
        get() = sp.getString("vaultSaved", "") ?: ""
        set(v) = sp.edit().putString("vaultSaved", v).apply()
    /** Pedir digital, rosto ou PIN antes de usar a senha salva. */
    var vaultConfirm: Boolean
        get() = sp.getBoolean("vaultConfirm", false)
        set(v) = sp.edit().putBoolean("vaultConfirm", v).apply()
    var vaultNotifAt: Long
        get() = sp.getLong("vaultNotifAt", 0L)
        set(v) = sp.edit().putLong("vaultNotifAt", v).apply()
}
