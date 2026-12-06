package com.neurotab.connect

import android.os.Bundle
import android.widget.Toast
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.biometric.BiometricPrompt
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity

/**
 * 0.9.7.9: senha do cofre das Finanças (do computador) para mandar os gastos que estão esperando.
 * Abre pela notificação "Cofre bloqueado" ou pelo cartão Cofre das Finanças. Tudo opcional:
 * salvar ou não, pedir digital/rosto/PIN ou não, só guardar ou desbloquear por um tempo.
 */
class VaultActivity : FragmentActivity() {
    private lateinit var p: Prefs
    private var pass by mutableStateOf("")
    private var unlock by mutableStateOf(false)
    private var save by mutableStateOf(false)
    private var confirm by mutableStateOf(true)
    private var busy by mutableStateOf(false)
    private var msg by mutableStateOf("")
    private var saved by mutableStateOf(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        p = Prefs(this)
        if (!p.paired) { Toast.makeText(this, "Ligue o NeuroTab Connect a um computador primeiro.", Toast.LENGTH_LONG).show(); finish(); return }
        unlock = p.vaultUnlock
        saved = p.vaultSaved.isNotEmpty()
        setContent { ConnectTheme { Sheet() } }
    }

    private fun waiting() = Queue(this).list().count { it.second.optString("type") == "fin" }

    /** Usa a senha salva: com confirmação, só depois da digital/rosto/PIN. */
    private fun useSaved() {
        if (!p.vaultConfirm) { Vault.saved(p)?.let { send(it, keep = false) } ?: run { msg = "Não deu para ler a senha salva. Digite de novo."; Vault.forget(p); saved = false }; return }
        val prompt = BiometricPrompt(this, ContextCompat.getMainExecutor(this), object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                Vault.saved(p)?.let { send(it, keep = false) } ?: run { msg = "Não deu para ler a senha salva. Digite de novo."; Vault.forget(p); saved = false }
            }
            override fun onAuthenticationError(code: Int, err: CharSequence) { if (code != BiometricPrompt.ERROR_USER_CANCELED && code != BiometricPrompt.ERROR_CANCELED) msg = err.toString() }
        })
        prompt.authenticate(BiometricPrompt.PromptInfo.Builder()
            .setTitle("Senha do cofre das Finanças")
            .setSubtitle("Confirme que é você para usar a senha salva")
            .setAllowedAuthenticators(Vault.AUTH)
            .build())
    }

    private fun send(password: String, keep: Boolean) {
        busy = true; msg = ""
        p.vaultUnlock = unlock
        Thread {
            Sender.flush(this, password)
            val r = Sender.vaultResult
            runOnUiThread {
                busy = false
                when (r) {
                    "ok", "" -> {
                        if (keep) Vault.save(p, password, confirm && Vault.canConfirm(this))
                        Toast.makeText(this, if (r == "ok") "Gastos entregues ✓" else p.lastStatus, Toast.LENGTH_LONG).show()
                        finish()
                    }
                    "wrong" -> { msg = p.lastStatus; pass = "" ; saved = p.vaultSaved.isNotEmpty() }
                    else -> msg = p.lastStatus
                }
            }
        }.start()
    }

    @Composable
    private fun Opt(selected: Boolean, text: String, radio: Boolean, onClick: () -> Unit, enabled: Boolean = true) {
        Row(
            Modifier.fillMaxWidth().then(if (radio) Modifier.selectable(selected, enabled = enabled, role = Role.RadioButton, onClick = onClick) else Modifier.toggleable(selected, enabled = enabled, role = Role.Checkbox, onValueChange = { onClick() })).padding(vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (radio) RadioButton(selected = selected, onClick = null, enabled = enabled) else Checkbox(checked = selected, onCheckedChange = null, enabled = enabled)
            Text(text, Modifier.padding(start = 8.dp), style = MaterialTheme.typography.bodyMedium)
        }
    }

    @Composable
    private fun Sheet() {
        val n = waiting()
        Surface(Modifier.fillMaxWidth().imePadding().navigationBarsPadding(), color = MaterialTheme.colorScheme.surface, shape = MaterialTheme.shapes.extraLarge) {
            Column(Modifier.padding(22.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("🔒 Cofre das Finanças", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                Text(
                    if (n > 0) "O cofre está bloqueado no computador e $n ${if (n == 1) "gasto está" else "gastos estão"} esperando aqui. Mande com a senha do cofre (a mesma das Finanças da NeuroTab)."
                    else "Nada esperando agora. Aqui você escolhe o que o app faz quando o cofre do computador estiver bloqueado.",
                    style = MaterialTheme.typography.bodyMedium,
                )
                if (saved) {
                    FilledTonalButton(onClick = { useSaved() }, enabled = !busy && n > 0, modifier = Modifier.fillMaxWidth()) {
                        Text(if (p.vaultConfirm) "Usar a senha salva (digital, rosto ou PIN)" else "Usar a senha salva")
                    }
                }
                OutlinedTextField(
                    value = pass, onValueChange = { pass = it }, label = { Text("Senha do cofre") }, singleLine = true,
                    visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    modifier = Modifier.fillMaxWidth(), enabled = !busy,
                )
                Text("No computador:", style = MaterialTheme.typography.labelLarge)
                Opt(!unlock, "Só guardar os gastos (as Finanças continuam bloqueadas)", radio = true, onClick = { unlock = false })
                Opt(unlock, "Desbloquear as Finanças no computador por um tempo", radio = true, onClick = { unlock = true })
                Opt(save, "Salvar a senha neste celular", radio = false, onClick = { save = !save })
                if (save) {
                    val can = Vault.canConfirm(this@VaultActivity)
                    Opt(confirm && can, if (can) "Pedir digital, rosto ou PIN para usar" else "Pedir digital, rosto ou PIN (o celular não tem bloqueio de tela)", radio = false, onClick = { confirm = !confirm }, enabled = can)
                }
                if (msg.isNotEmpty()) Text(msg, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (saved) TextButton(onClick = { Vault.forget(p); saved = false; msg = "Senha esquecida neste celular." }, enabled = !busy) { Text("Esquecer a senha salva") }
                    Row(Modifier.weight(1f), horizontalArrangement = Arrangement.End) {
                        TextButton(onClick = { finish() }) { Text("Fechar") }
                        Button(onClick = { if (pass.isNotEmpty()) send(pass, save) else { p.vaultUnlock = unlock; finish() } }, enabled = !busy) {
                            Text(if (busy) "Mandando…" else if (pass.isNotEmpty() && n > 0) "Mandar" else "Salvar")
                        }
                    }
                }
            }
        }
    }
}
