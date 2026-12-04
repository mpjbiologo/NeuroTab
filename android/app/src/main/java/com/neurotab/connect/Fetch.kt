package com.neurotab.connect

import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONArray
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit

/** Busca na Ponte o que o computador mandou, a área de transferência dele e os lembretes (a cada 15 min e com o app aberto). */
class FetchWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
    override fun doWork(): Result {
        Fetch.run(applicationContext)
        return Result.success()
    }
}

object Fetch {
    private val net = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    fun schedule(ctx: Context) {
        val req = PeriodicWorkRequestBuilder<FetchWorker>(15, TimeUnit.MINUTES).setConstraints(net).build()
        WorkManager.getInstance(ctx).enqueueUniquePeriodicWork("fetch-periodic", ExistingPeriodicWorkPolicy.KEEP, req)
    }

    fun kick(ctx: Context) {
        WorkManager.getInstance(ctx).enqueueUniqueWork("fetch", ExistingWorkPolicy.KEEP, OneTimeWorkRequestBuilder<FetchWorker>().setConstraints(net).build())
    }

    private fun inboxFile(ctx: Context) = File(ctx.applicationContext.filesDir, "inbox.json")
    private fun clipFile(ctx: Context) = File(ctx.applicationContext.filesDir, "pc-clip.json")

    private fun read(f: File): List<Logic.InItem> = try {
        val a = JSONArray(f.readText())
        (0 until a.length()).map { Logic.InItem.of(a.getJSONObject(it)) }
    } catch (_: Exception) { emptyList() }

    private fun write(f: File, list: List<Logic.InItem>) {
        val a = JSONArray()
        list.forEach { a.put(it.toJson()) }
        f.writeText(a.toString())
    }

    /** O que o computador mandou com "📱 Enviar para o celular" (mais novo primeiro, até 50). */
    fun inbox(ctx: Context) = read(inboxFile(ctx))
    /** A área de transferência do computador, como veio na última busca (até 30; imagens só marcadas). */
    fun pcClip(ctx: Context) = read(clipFile(ctx))

    fun removeFromInbox(ctx: Context, id: String) = synchronized(this) { write(inboxFile(ctx), inbox(ctx).filter { it.id != id }) }

    enum class Outcome { OK, OFFLINE, NOT_PAIRED, AUTH }

    /** Uma busca completa. Notifica o que é novo. Devolve como foi (para a tela). */
    @Synchronized
    fun run(ctx: Context): Outcome {
        val p = Prefs(ctx)
        if (!p.paired) return Outcome.NOT_PAIRED
        val api = Api(p)
        return try {
            val (pushed, clip) = Logic.split(api.items(), p.deviceId)
            write(clipFile(ctx), clip.take(30).map { if (it.image) it.copy(text = "") else it })
            val old = inbox(ctx)
            val fresh = pushed.filter { n -> old.none { it.id == n.id } && !p.pushSeen(n.id) }
            if (fresh.isNotEmpty()) {
                write(inboxFile(ctx), (fresh + old).sortedByDescending { it.at }.take(50))
                if (p.notifyPush) fresh.sortedBy { it.at }.takeLast(5).forEach { Notifs.pushed(ctx, it) }
            }
            try { api.alerts()?.let { Alarms.reconcile(ctx, it) } } catch (_: IOException) { }
            p.lastFetch = System.currentTimeMillis()
            Widgets.update(ctx)
            Outcome.OK
        } catch (_: NeedPassword) {
            Outcome.AUTH
        } catch (_: BadCode) {
            Outcome.AUTH
        } catch (_: IOException) {
            Widgets.update(ctx)
            Outcome.OFFLINE
        }
    }
}
