package com.neurotab.connect

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.widget.Toast
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import java.io.File

/** Copia um texto (botão "Copiar" da notificação e do widget). Escrever na área de transferência pode em segundo plano. */
class CopyReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        val text = i.getStringExtra("text") ?: return
        Receivers.copy(ctx, text)
        val nid = i.getIntExtra("nid", 0)
        if (nid != 0) NotificationManagerCompat.from(ctx).cancel(nid)
    }
}

/** Hora de um lembrete agendado no celular. */
class AlertReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        val id = i.getStringExtra("id") ?: return
        Notifs.reminder(ctx, id, i.getStringExtra("title").orEmpty(), i.getStringExtra("text").orEmpty())
        val p = Prefs(ctx)
        p.alarmIds = p.alarmIds - id
    }
}

/** Celular ligado de novo ou app atualizado: os alarmes do Android se perdem, então agenda outra vez. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        if (i.action == Intent.ACTION_BOOT_COMPLETED || i.action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            Alarms.restore(ctx)
            Fetch.schedule(ctx)
            Updater.schedule(ctx)
        }
    }
}

object Receivers {
    fun copy(ctx: Context, text: String) {
        val cm = ctx.getSystemService(ClipboardManager::class.java) ?: return
        cm.setPrimaryClip(ClipData.newPlainText("NeuroTab", text))
        if (Build.VERSION.SDK_INT < 33) Toast.makeText(ctx, "Copiado ✓", Toast.LENGTH_SHORT).show() // o Android 13+ já mostra um aviso
    }

    fun copyIntent(ctx: Context, text: String, nid: Int): PendingIntent = PendingIntent.getBroadcast(
        ctx, nid, Intent(ctx, CopyReceiver::class.java).setData(Uri.parse("neurotab-copy:$nid")).putExtra("text", text.take(20_000)).putExtra("nid", nid),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
}

/**
 * Lembretes e compromissos da NeuroTab agendados no próprio celular (0.9.7.1): tocam na hora mesmo com o computador
 * desligado. A lista vem da Ponte; a última fica guardada para reagendar depois de reiniciar o celular.
 */
object Alarms {
    private fun file(ctx: Context) = File(ctx.applicationContext.filesDir, "alerts.json")

    private fun pi(ctx: Context, a: Logic.Alert?, id: String, flags: Int): PendingIntent? {
        val i = Intent(ctx, AlertReceiver::class.java).setData(Uri.parse("neurotab-alert:" + Uri.encode(id)))
        if (a != null) i.putExtra("id", a.id).putExtra("title", a.title).putExtra("text", a.text)
        return PendingIntent.getBroadcast(ctx, 0, i, flags or PendingIntent.FLAG_IMMUTABLE)
    }

    fun saved(ctx: Context): List<Logic.Alert> = try {
        val arr = JSONArray(file(ctx).readText())
        (0 until arr.length()).map { i -> arr.getJSONObject(i).let { Logic.Alert(it.getString("id"), it.getLong("at"), it.getString("title"), it.optString("text"), it.optString("kind")) } }
    } catch (_: Exception) { emptyList() }

    /** Troca a agenda do celular pela lista nova: cancela o que saiu, agenda o que entrou ou mudou de hora. */
    @Synchronized
    fun reconcile(ctx: Context, list: List<Logic.Alert>) {
        val arr = JSONArray()
        list.forEach { arr.put(it.toJson()) }
        file(ctx).writeText(arr.toString())
        schedule(ctx, list)
    }

    fun restore(ctx: Context) = schedule(ctx, saved(ctx))

    private fun schedule(ctx: Context, list: List<Logic.Alert>) {
        val am = ctx.getSystemService(AlarmManager::class.java) ?: return
        val p = Prefs(ctx)
        val now = System.currentTimeMillis()
        val want = list.filter { it.at > now - 60_000 }
        val keep = want.map { it.id }.toSet()
        for (old in p.alarmIds - keep) pi(ctx, null, old, PendingIntent.FLAG_NO_CREATE)?.let { am.cancel(it); it.cancel() }
        val exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()
        for (a in want) {
            val op = pi(ctx, a, a.id, PendingIntent.FLAG_UPDATE_CURRENT) ?: continue
            val at = maxOf(a.at, now + 1_000)
            try {
                if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, op) else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, op)
            } catch (_: SecurityException) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, op)
            }
        }
        p.alarmIds = keep
    }
}
