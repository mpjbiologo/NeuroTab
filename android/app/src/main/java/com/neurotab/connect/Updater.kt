package com.neurotab.connect

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

/** Procura versão nova uma vez por dia e avisa (uma vez por versão). */
class UpdateWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
    override fun doWork(): Result = try {
        Updater.check(applicationContext)
        Result.success()
    } catch (_: Exception) {
        Result.retry()
    }
}

/**
 * Atualização dentro do app (0.9.7.1): o APK vem da release mais nova do GitHub da NeuroTab. Antes de instalar,
 * o app confere o arquivo com o .sha256 publicado junto; o Android só aceita se a assinatura for a mesma do
 * app instalado, e sempre pede a sua confirmação.
 */
object Updater {
    const val LATEST = "https://api.github.com/repos/mpjbiologo/NeuroTab/releases/latest"

    fun schedule(ctx: Context) {
        val net = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        val req = PeriodicWorkRequestBuilder<UpdateWorker>(1, TimeUnit.DAYS).setConstraints(net).setInitialDelay(2, TimeUnit.MINUTES).build()
        WorkManager.getInstance(ctx).enqueueUniquePeriodicWork("update-daily", ExistingPeriodicWorkPolicy.KEEP, req)
    }

    fun currentCode(ctx: Context): Long = try {
        PackageInfoCompat.getLongVersionCode(ctx.packageManager.getPackageInfo(ctx.packageName, 0))
    } catch (_: Exception) { 0 }

    private fun get(url: String, timeoutMs: Int = 20_000): HttpURLConnection {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 10_000
        c.readTimeout = timeoutMs
        c.instanceFollowRedirects = true
        if (url.startsWith("https://api.github.com/")) c.setRequestProperty("Accept", "application/vnd.github+json")
        c.setRequestProperty("User-Agent", "NeuroTab-Connect")
        return c
    }

    /** Consulta o GitHub. Devolve a release se for mais nova que este app (e guarda para o cartão da tela). */
    @Throws(IOException::class)
    fun check(ctx: Context, notify: Boolean = true): Logic.Release? {
        val c = get(LATEST)
        val code = c.responseCode
        if (code != 200) { c.disconnect(); throw IOException("O GitHub respondeu $code") }
        val body = c.inputStream.bufferedReader().use { it.readText() }
        c.disconnect()
        val p = Prefs(ctx)
        p.updChecked = System.currentTimeMillis()
        val rel = Logic.parseRelease(body)
        if (rel == null || Logic.codeOf(rel.version) <= currentCode(ctx)) {
            p.updVersion = ""
            return null
        }
        p.updVersion = rel.version; p.updApk = rel.apk; p.updSha = rel.sha; p.updNotes = rel.notes
        if (notify && p.updNotified != rel.version) {
            Notifs.update(ctx, rel.version)
            p.updNotified = rel.version
        }
        return rel
    }

    /** Baixa o APK e confere o SHA-256. Em caso de diferença, apaga e avisa. */
    @Throws(IOException::class)
    fun download(ctx: Context, progress: (Int) -> Unit): File {
        val p = Prefs(ctx)
        if (p.updApk.isEmpty()) throw IOException("Nenhuma versão nova para baixar.")
        val expected = get(p.updSha).let { c ->
            if (c.responseCode != 200) throw IOException("Não deu para baixar a verificação (${c.responseCode}).")
            c.inputStream.bufferedReader().use { Logic.shaOf(it.readText()) }.also { c.disconnect() }
        } ?: throw IOException("A verificação do arquivo veio vazia.")
        val dir = File(ctx.cacheDir, "update").apply { deleteRecursively(); mkdirs() }
        val out = File(dir, "neurotab-connect-${p.updVersion}.apk")
        val c = get(p.updApk, 120_000)
        if (c.responseCode != 200) throw IOException("Não deu para baixar o app (${c.responseCode}).")
        val total = c.contentLengthLong
        val md = MessageDigest.getInstance("SHA-256")
        c.inputStream.use { inp ->
            out.outputStream().use { o ->
                val buf = ByteArray(64 * 1024)
                var done = 0L
                var last = -1
                while (true) {
                    val n = inp.read(buf)
                    if (n < 0) break
                    o.write(buf, 0, n); md.update(buf, 0, n); done += n
                    if (total > 0) { val pct = (done * 100 / total).toInt(); if (pct != last) { last = pct; progress(pct) } }
                }
            }
        }
        c.disconnect()
        val got = md.digest().joinToString("") { "%02x".format(it) }
        if (got != expected) { out.delete(); throw IOException("O arquivo baixado não confere com a verificação. Nada foi instalado; tente de novo.") }
        return out
    }

    /** Pede ao Android para instalar. Sem a permissão "instalar apps desconhecidos" para este app, abre a tela dela. */
    fun install(a: Activity, apk: File): Boolean {
        if (Build.VERSION.SDK_INT >= 26 && !a.packageManager.canRequestPackageInstalls()) {
            a.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${a.packageName}")))
            return false
        }
        val uri = FileProvider.getUriForFile(a, "${a.packageName}.files", apk)
        a.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        return true
    }
}
