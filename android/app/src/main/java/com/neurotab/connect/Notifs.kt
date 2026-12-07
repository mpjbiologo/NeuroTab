package com.neurotab.connect

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/** Notificações do app: o que chegou do computador, lembretes e versão nova. */
object Notifs {
    private const val COMPUTER = "computer"
    private const val REMIND = "reminders"
    private const val UPDATE = "updates"

    fun allowed(ctx: Context): Boolean =
        (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
            NotificationManagerCompat.from(ctx).areNotificationsEnabled()

    private fun channels(ctx: Context) {
        if (Build.VERSION.SDK_INT < 26) return
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(COMPUTER, "Do computador", NotificationManager.IMPORTANCE_DEFAULT).apply { description = "Páginas, links e textos mandados da NeuroTab" })
        nm.createNotificationChannel(NotificationChannel(REMIND, "Lembretes e agenda", NotificationManager.IMPORTANCE_HIGH).apply { description = "Lembretes e avisos da agenda da NeuroTab" })
        nm.createNotificationChannel(NotificationChannel(UPDATE, "Atualizações", NotificationManager.IMPORTANCE_LOW).apply { description = "Versão nova do NeuroTab Connect" })
    }

    private fun openApp(ctx: Context, code: Int) = PendingIntent.getActivity(
        ctx, code, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun post(ctx: Context, id: Int, b: NotificationCompat.Builder) {
        if (!allowed(ctx)) return
        channels(ctx)
        try { NotificationManagerCompat.from(ctx).notify(id, b.build()) } catch (_: SecurityException) { }
    }

    /** "📱 Enviar para o celular": botões Copiar e Abrir (se for link). */
    fun pushed(ctx: Context, it: Logic.InItem) {
        val nid = ("push:" + it.id).hashCode()
        val title = it.title.ifEmpty { "Do computador" }
        val body = if (it.title.isNotEmpty() && it.text.startsWith(it.title)) it.text.removePrefix(it.title).trim() else it.text
        val b = NotificationCompat.Builder(ctx, COMPUTER)
            .setSmallIcon(R.drawable.ic_stat_neurotab)
            .setContentTitle("💻 $title")
            .setContentText(body.ifEmpty { it.text }.take(200))
            .setStyle(NotificationCompat.BigTextStyle().bigText(body.ifEmpty { it.text }.take(1000)))
            .setSubText(it.from.ifEmpty { null })
            .setAutoCancel(true)
            .setContentIntent(openApp(ctx, nid))
            .addAction(0, "Copiar", Receivers.copyIntent(ctx, it.text, nid))
        val link = Logic.linkOf(it)
        if (link.isNotEmpty()) {
            b.addAction(0, "Abrir", PendingIntent.getActivity(ctx, nid + 1, Intent(Intent.ACTION_VIEW, Uri.parse(link)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE))
        }
        post(ctx, nid, b)
    }

    /** 0.9.7.9: cofre bloqueado no computador com gastos esperando: tocar abre a senha do cofre. */
    fun vault(ctx: Context, force: Boolean = false) {
        val p = Prefs(ctx)
        if (!force && System.currentTimeMillis() - p.vaultNotifAt < 6 * 3600_000L) return // no máximo a cada 6 h
        p.vaultNotifAt = System.currentTimeMillis()
        val pi = PendingIntent.getActivity(ctx, 7101, Intent(ctx, VaultActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        post(ctx, 7100, NotificationCompat.Builder(ctx, REMIND)
            .setSmallIcon(R.drawable.ic_stat_neurotab)
            .setContentTitle("🔒 Cofre das Finanças bloqueado")
            .setContentText("Os gastos estão esperando no celular. Toque para mandar com a senha do cofre.")
            .setOnlyAlertOnce(true)
            .setAutoCancel(true)
            .setContentIntent(pi))
    }

    fun cancelVault(ctx: Context) { try { NotificationManagerCompat.from(ctx).cancel(7100) } catch (_: Exception) { } }

    fun reminder(ctx: Context, id: String, title: String, text: String) {
        val nid = ("alert:$id").hashCode()
        post(ctx, nid, NotificationCompat.Builder(ctx, REMIND)
            .setSmallIcon(R.drawable.ic_stat_neurotab)
            .setContentTitle(title)
            .setContentText(text.ifEmpty { "NeuroTab" })
            .setStyle(NotificationCompat.BigTextStyle().bigText(text.ifEmpty { "NeuroTab" }))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(openApp(ctx, nid)))
    }

    fun update(ctx: Context, version: String) {
        post(ctx, 7001, NotificationCompat.Builder(ctx, UPDATE)
            .setSmallIcon(R.drawable.ic_stat_neurotab)
            .setContentTitle("NeuroTab Connect $version disponível")
            .setContentText("Toque para ver as novidades e atualizar.")
            .setAutoCancel(true)
            .setContentIntent(openApp(ctx, 7001)))
    }
}
