package com.neurotab.connect

import android.app.Activity
import android.app.AlertDialog
import android.content.ComponentName
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import java.text.DateFormat
import java.util.Date

/** Tela principal: ligar ao computador, ler notificações dos bancos, a fila e o último envio. */
class MainActivity : Activity() {
    private lateinit var p: Prefs
    private lateinit var status: TextView
    private lateinit var queueInfo: TextView
    private lateinit var access: TextView
    private lateinit var banksBtn: android.widget.Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        p = Prefs(this)
        Sender.schedule(this)
        val col = column()
        col.addView(heading("📲 NeuroTab Connect"))
        col.addView(para("Liga este celular à NeuroTab do seu computador pelo Wi-Fi. Nada passa pela internet.", small = true))

        col.addView(heading("Computador"))
        status = para("")
        col.addView(status)
        col.addView(button("Ligar a um computador") { pairDialog() })
        col.addView(button("Testar a conexão") { test() })
        col.addView(button("Desligar deste computador") {
            AlertDialog.Builder(this).setMessage("Desligar o app deste computador? A fila continua guardada aqui.")
                .setPositiveButton("Desligar") { _, _ -> p.unpair(); refresh() }.setNegativeButton("Cancelar", null).show()
        })

        col.addView(heading("💳 Gastos e recebimentos"))
        col.addView(para("Compras no cartão, Pix, transferências e boletos avisados pelos apps de banco vão para as Finanças da NeuroTab. Só saem do celular as notificações dos apps que você marcar e que têm um valor em reais.", small = true))
        val sw = Switch(this).apply {
            text = "Mandar para as Finanças"
            isChecked = p.finOn
            setOnCheckedChangeListener { _, on -> p.finOn = on }
        }
        col.addView(sw)
        access = para("")
        col.addView(access)
        col.addView(button("Permitir ler as notificações") { disclosure { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) } })
        banksBtn = button("Escolher os apps de banco") { startActivity(Intent(this, BanksActivity::class.java)) }
        col.addView(banksBtn)

        col.addView(heading("📤 Compartilhar"))
        col.addView(para("Em qualquer app (WhatsApp, Galeria, navegador…), toque em Compartilhar → NeuroTab. Textos e links vão para o Meu cérebro ou para a área de transferência; fotos, vídeos, áudios e documentos vão para a pasta Downloads/NeuroTab/Do celular do computador.", small = true))

        col.addView(heading("Fila"))
        queueInfo = para("")
        col.addView(queueInfo)
        col.addView(button("Enviar agora") {
            Thread { Sender.flush(this); runOnUiThread { refresh() } }.start()
        })

        setContentView(screen(col))
        handle(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    override fun onResume() {
        super.onResume()
        refresh()
    }

    private fun handle(i: Intent?) {
        val data = i?.data ?: return
        if (data.scheme == "neurotab") pairWith(data.toString())
    }

    private fun listenerOn(): Boolean {
        val flat = Settings.Secure.getString(contentResolver, "enabled_notification_listeners") ?: return false
        val me = ComponentName(this, BankNotificationService::class.java).flattenToString()
        return flat.split(':').any { it == me }
    }

    private fun refresh() {
        status.text = if (p.paired) "✓ Ligado a ${p.pcName.ifEmpty { "computador" }} (${p.base.removePrefix("http://")})" else "Ainda não ligado. No computador, abra Configurações → Celular na NeuroTab, leia o QR e toque em \"Ligar o app a este computador\"."
        access.text = if (listenerOn()) "✓ O app pode ler as notificações." else "⚠️ Falta permitir a leitura das notificações."
        val n = p.banks?.size
        banksBtn.text = if (n == null) "Escolher os apps de banco" else "Escolher os apps de banco ($n marcados)"
        val q = Queue(this).count()
        val last = if (p.lastAt > 0) "\nÚltimo envio (${DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(p.lastAt))}): ${p.lastStatus}" else ""
        queueInfo.text = (if (q == 0) "Nada esperando." else "$q itens esperando o computador.") + last
    }

    /**
     * Aviso em destaque (política de dados do usuário da Play Store): antes de levar a pessoa à permissão,
     * diz o que é lido, de quais apps, para onde vai e para quê, e pede o consentimento.
     */
    private fun disclosure(then: () -> Unit) {
        if (p.disclosureOk) { then(); return }
        AlertDialog.Builder(this).setTitle("Leitura das notificações dos bancos")
            .setMessage(
                "O NeuroTab Connect lê as notificações dos apps de banco que você escolher para lançar automaticamente os seus gastos e recebimentos (compras, Pix, transferências e boletos) nas Finanças da NeuroTab, no seu computador.\n\n" +
                    "• Só são lidas as notificações dos apps que você marcar, e só saem do celular as que têm um valor em reais.\n" +
                    "• Códigos, tokens e senhas são descartados no celular.\n" +
                    "• O título e o texto da notificação vão direto para o seu computador, pela sua rede Wi-Fi. Nada é enviado para a internet, para nós ou para terceiros.\n" +
                    "• Você pode desligar quando quiser, aqui no app ou nas configurações do Android."
            )
            .setPositiveButton("Concordo") { _, _ -> p.disclosureOk = true; then() }
            .setNegativeButton("Agora não", null)
            .show()
    }

    private fun pairDialog() {
        val input = EditText(this).apply { hint = "http://192.168.0.10:41414/#t=…"; inputType = InputType.TYPE_TEXT_VARIATION_URI }
        AlertDialog.Builder(this).setTitle("Ligar a um computador")
            .setMessage("O jeito mais fácil: leia o QR da página do celular (NeuroTab → Configurações → Celular) e toque em \"Ligar o app a este computador\". Ou cole aqui o link copiado do QR.")
            .setView(input)
            .setPositiveButton("Ligar") { _, _ -> pairWith(input.text.toString()) }
            .setNegativeButton("Cancelar", null).show()
    }

    private fun pairWith(link: String) {
        val r = Filter.parsePairLink(link)
        if (r == null) { Toast.makeText(this, "Link inválido. Leia o QR da NeuroTab de novo.", Toast.LENGTH_LONG).show(); return }
        p.base = r.first
        p.token = r.second
        p.session = ""
        p.passKey = ""
        test()
    }

    private fun test(password: String? = null) {
        if (!p.paired) { pairDialog(); return }
        status.text = "Conferindo…"
        Thread {
            val msg = try {
                val api = Api(p)
                if (password != null) api.auth(password)
                val j = api.ping()
                p.pcName = j.optString("name", "")
                Sender.kick(this)
                if (j.optBoolean("fin", false)) "✓ Ligado a ${p.pcName.ifEmpty { "computador" }}." else "✓ Ligado. Atualize a extensão NeuroTab para receber os gastos dos bancos."
            } catch (e: NeedPassword) {
                runOnUiThread { askPassword(if (e.message == "senha") null else e.message) }
                null
            } catch (e: Exception) {
                "⚠️ ${e.message ?: "Sem conexão"}. Confira se o celular está no mesmo Wi-Fi e se a NeuroTab está aberta no computador."
            }
            runOnUiThread { refresh(); if (msg != null) Toast.makeText(this, msg, Toast.LENGTH_LONG).show() }
        }.start()
    }

    private fun askPassword(err: String?) {
        val input = EditText(this).apply { inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD; hint = "Senha" }
        AlertDialog.Builder(this).setTitle("🔑 Senha do computador")
            .setMessage((err?.let { "$it\n\n" } ?: "") + "A senha não passa pela rede: o app só prova que sabe. Fica lembrada neste celular.")
            .setView(input)
            .setPositiveButton("Entrar") { _, _ -> test(input.text.toString()) }
            .setNegativeButton("Cancelar", null).show()
    }
}
