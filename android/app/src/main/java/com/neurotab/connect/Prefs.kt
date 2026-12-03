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
        sp.edit().remove("base").remove("token").remove("session").remove("passKey").remove("pcName").apply()
    }
}
