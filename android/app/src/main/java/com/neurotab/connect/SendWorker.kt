package com.neurotab.connect

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit

/** Esvazia a fila quando há rede: gastos em lotes, textos e arquivos um por um. */
class SendWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
    override fun doWork(): Result {
        val r = Sender.flush(applicationContext)
        return if (r == Sender.Outcome.RETRY) Result.retry() else Result.success()
    }
}

object Sender {
    enum class Outcome { DONE, RETRY, WAIT }

    private val net = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    fun kick(ctx: Context) {
        val req = OneTimeWorkRequestBuilder<SendWorker>().setConstraints(net)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS).build()
        WorkManager.getInstance(ctx).enqueueUniqueWork("send", ExistingWorkPolicy.REPLACE, req)
    }

    fun schedule(ctx: Context) {
        val req = PeriodicWorkRequestBuilder<SendWorker>(15, TimeUnit.MINUTES).setConstraints(net).build()
        WorkManager.getInstance(ctx).enqueueUniquePeriodicWork("send-periodic", ExistingPeriodicWorkPolicy.KEEP, req)
    }

    /** O que aconteceu com a senha do cofre no último envio (para a VaultActivity mostrar). */
    @Volatile var vaultResult = ""

    /**
     * @param typed senha do cofre digitada agora (VaultActivity) ou liberada pela digital/PIN; sem ela, usa a salva
     * que não pede confirmação. Se o cofre estiver bloqueado e não houver senha, avisa com uma notificação.
     */
    @Synchronized
    fun flush(ctx: Context, typed: String? = null): Outcome {
        val p = Prefs(ctx)
        val q = Queue(ctx)
        if (!p.paired) return Outcome.WAIT
        val api = Api(p)
        var sent = 0
        try {
            // 1) gastos e recebimentos, em lotes de até 100
            var vault: org.json.JSONObject? = null // só depois de um 423 (cofre bloqueado)
            vaultResult = ""
            while (true) {
                val fin = q.list().filter { it.second.optString("type") == "fin" }.take(100)
                if (fin.isEmpty()) break
                val r = api.sendFin(fin.map { it.second }, vault)
                when (r.code) {
                    200 -> {
                        val done = r.json().optJSONArray("done")
                        val ids = (0 until (done?.length() ?: 0)).map { done!!.getString(it) }.toSet()
                        fin.filter { it.second.optString("id") in ids }.forEach { q.remove(it.first) }
                        sent += ids.size
                        if (vault != null) { vaultResult = "ok"; Notifs.cancelVault(ctx) }
                        if (ids.isEmpty()) break
                    }
                    423 -> {
                        val j = r.json()
                        val pass = if (vault == null) typed ?: Vault.automatic(p) else null
                        if (pass != null && !j.optBoolean("wrong") && j.optInt("wait") == 0 && !j.optBoolean("refused")) {
                            vault = Vault.field(p, pass) // tenta de novo, agora com a senha
                            continue
                        }
                        when {
                            j.optBoolean("refused") -> { vaultResult = "refused"; p.lastStatus = "🔒 O cofre está bloqueado e a NeuroTab não aceita a senha pelo celular (Configurações → Celular → App Android)." }
                            j.optInt("wait") > 0 -> { vaultResult = "wait"; p.lastStatus = "🔒 Muitas senhas erradas: o computador só aceita de novo em ${(j.optInt("wait") + 59) / 60} min." }
                            j.optBoolean("wrong") -> {
                                vaultResult = "wrong"
                                if (typed == null) Vault.forget(p) // a senha salva mudou no computador
                                p.lastStatus = "🔒 Senha do cofre errada" + (if (j.optInt("left") > 0) " (sobram ${j.optInt("left")} tentativas)." else ".")
                                if (typed == null) Notifs.vault(ctx, force = true)
                            }
                            else -> { vaultResult = "locked"; p.lastStatus = "🔒 O cofre das Finanças está bloqueado no computador. Os gastos esperam aqui."; if (typed == null) Notifs.vault(ctx) }
                        }
                        break
                    }
                    409 -> { p.lastStatus = "As Finanças estão desligadas para o celular na NeuroTab (Configurações → Celular → App Android)."; break }
                    503 -> { p.lastStatus = "A Ponte está aberta, mas a NeuroTab ainda não respondeu. Atualize a extensão."; return Outcome.RETRY }
                    else -> { p.lastStatus = "Erro ${r.code} ao mandar os gastos."; return Outcome.RETRY }
                }
            }
            // 2) textos e arquivos compartilhados
            for ((f, j) in q.list().filter { it.second.optString("type") != "fin" }) {
                val r = when (j.optString("type")) {
                    "text" -> api.sendText(j.optString("text"), j.optString("dest"))
                    "file" -> {
                        val file = File(j.optString("path"))
                        if (!file.exists()) { q.remove(f, j); continue }
                        api.upload(file, j.optString("name"), j.optString("mime"))
                    }
                    else -> { q.remove(f, j); continue }
                }
                if (r.ok) { q.remove(f, j); sent++ } else if (r.code == 413 || r.code == 400) { q.remove(f, j); p.lastStatus = "Um arquivo foi recusado: ${r.body.take(80)}" } else return Outcome.RETRY
            }
            if (q.count() == 0) p.lastStatus = if (sent > 0) "✓ Tudo entregue ($sent)." else "✓ Nada esperando."
            return Outcome.DONE
        } catch (e: NeedPassword) {
            p.lastStatus = "🔑 O computador pede a senha. Abra o app e digite."
            return Outcome.WAIT
        } catch (e: BadCode) {
            p.lastStatus = e.message ?: "Código inválido"
            return Outcome.WAIT
        } catch (e: IOException) {
            p.lastStatus = "Sem conexão com o computador (fora do Wi-Fi ou navegador fechado). Tenta de novo sozinho."
            return Outcome.RETRY
        }
    }
}
