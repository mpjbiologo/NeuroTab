package com.neurotab.connect

import android.app.Activity
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.widget.FrameLayout
import android.widget.RemoteViews

/** Widget da tela inicial (0.9.7.1): nota, voz, foto e "copiado" com um toque, e o último item do computador. */
class CaptureWidget : AppWidgetProvider() {
    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) = Widgets.update(ctx)
}

object Widgets {
    private fun capture(ctx: Context, mode: String, code: Int): PendingIntent = PendingIntent.getActivity(
        ctx, code,
        Intent(ctx, CaptureActivity::class.java).setData(Uri.parse("neurotab-capture:$mode")).putExtra("mode", mode)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    fun views(ctx: Context): RemoteViews {
        val p = Prefs(ctx)
        val v = RemoteViews(ctx.packageName, R.layout.widget_capture)
        v.setTextViewText(R.id.wStatus, if (p.paired) p.pcName.ifEmpty { "Computador" } else "Toque para ligar")
        v.setOnClickPendingIntent(R.id.wHead, PendingIntent.getActivity(ctx, 40, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE))
        v.setOnClickPendingIntent(R.id.wNote, capture(ctx, "note", 41))
        v.setOnClickPendingIntent(R.id.wVoice, capture(ctx, "voice", 42))
        v.setOnClickPendingIntent(R.id.wPhoto, capture(ctx, "photo", 43))
        v.setOnClickPendingIntent(R.id.wClip, capture(ctx, "clip", 44))
        // o mais recente do computador: o que foi mandado com 📱, senão o último copiado lá
        val last = Fetch.inbox(ctx).firstOrNull() ?: Fetch.pcClip(ctx).firstOrNull { !it.image }
        if (last == null) {
            v.setTextViewText(R.id.wLast, if (p.paired) "💻 Nada do computador ainda" else "💻 Ligue o app ao computador pelo QR")
            v.setOnClickPendingIntent(R.id.wLast, PendingIntent.getActivity(ctx, 45, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE))
        } else {
            v.setTextViewText(R.id.wLast, "💻 " + (last.title.ifEmpty { last.text }).replace('\n', ' ').take(140) + "  · toque para copiar")
            v.setOnClickPendingIntent(R.id.wLast, Receivers.copyIntent(ctx, last.text, 46))
        }
        return v
    }

    fun update(ctx: Context) {
        val mgr = AppWidgetManager.getInstance(ctx) ?: return
        val ids = mgr.getAppWidgetIds(ComponentName(ctx, CaptureWidget::class.java))
        if (ids.isEmpty()) return
        try { mgr.updateAppWidget(ids, views(ctx)) } catch (_: Exception) { }
    }

    /** "Adicionar o widget" sem sair do app (Android 8+, se a tela inicial deixar). */
    fun requestPin(ctx: Context): Boolean {
        val mgr = AppWidgetManager.getInstance(ctx)
        if (!mgr.isRequestPinAppWidgetSupported) return false
        return mgr.requestPinAppWidget(ComponentName(ctx, CaptureWidget::class.java), null, null)
    }
}

/** Botão no painel rápido (o que desce do topo da tela): abre a captura rápida. */
class CaptureTile : TileService() {
    override fun onStartListening() {
        qsTile?.apply {
            state = Tile.STATE_INACTIVE
            label = "NeuroTab"
            if (Build.VERSION.SDK_INT >= 29) subtitle = "Captura rápida"
            updateTile()
        }
    }

    override fun onClick() {
        val i = Intent(this, CaptureActivity::class.java).putExtra("mode", "menu").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        if (Build.VERSION.SDK_INT >= 34) {
            startActivityAndCollapse(PendingIntent.getActivity(this, 50, i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        } else {
            @Suppress("DEPRECATION", "StartActivityAndCollapseDeprecated")
            startActivityAndCollapse(i)
        }
    }
}

/** Só no APK de teste: mostra o widget numa tela, para a foto automática (a tela inicial do emulador não deixa). */
class WidgetPreviewActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val box = FrameLayout(this)
        val pad = (24 * resources.displayMetrics.density).toInt()
        box.setPadding(pad, pad * 4, pad, pad)
        box.setBackgroundColor(0xFF2A3A4A.toInt())
        box.addView(Widgets.views(this).apply(this, box), FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, (150 * resources.displayMetrics.density).toInt()))
        setContentView(box)
    }
}
