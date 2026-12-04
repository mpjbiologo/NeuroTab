package com.neurotab.connect

import android.content.ComponentName
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.Computer
import androidx.compose.material.icons.rounded.CreditCard
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.LinkOff
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.QrCodeScanner
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import java.text.DateFormat
import java.util.Date

/** O que a tela mostra; recalculado ao voltar para o app e depois de cada ação. */
data class Home(
    val paired: Boolean = false,
    val pcName: String = "",
    val address: String = "",
    val finOn: Boolean = true,
    val listener: Boolean = false,
    val banks: Int? = null,
    val queue: Int = 0,
    val last: String = "",
    val busy: Boolean = false,
)

sealed interface Dlg {
    data object Paste : Dlg
    data object Disclosure : Dlg
    data object Unpair : Dlg
    data class Password(val error: String?) : Dlg
}

/** Tela principal: ligar ao computador (lendo o QR), gastos dos bancos, fila e como compartilhar. */
class MainActivity : ComponentActivity() {
    private lateinit var p: Prefs
    private var home by mutableStateOf(Home())
    private var dialog by mutableStateOf<Dlg?>(null)
    private var message by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        p = Prefs(this)
        Sender.schedule(this)
        setContent { ConnectTheme { Screen() } }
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

    private fun refresh(busy: Boolean = false) {
        val last = if (p.lastAt > 0) "${DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(p.lastAt))} · ${p.lastStatus}" else ""
        home = Home(
            paired = p.paired, pcName = p.pcName.ifEmpty { "Computador" }, address = p.base.removePrefix("http://"),
            finOn = p.finOn, listener = listenerOn(), banks = p.banks?.size, queue = Queue(this).count(), last = last, busy = busy,
        )
    }

    // ---------- ações ----------

    private fun scan() {
        val opts = GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).enableAutoZoom().build()
        GmsBarcodeScanning.getClient(this, opts).startScan()
            .addOnSuccessListener { code -> pairWith(code.rawValue.orEmpty()) }
            .addOnCanceledListener { }
            .addOnFailureListener {
                message = "Não deu para abrir o leitor de QR neste celular. Cole o link do QR."
                dialog = Dlg.Paste
            }
    }

    private fun pairWith(link: String) {
        val r = Filter.parsePairLink(link)
        if (r == null) {
            message = "Esse QR não é o da NeuroTab. Use o QR de Configurações → Celular."
            return
        }
        p.base = r.first
        p.token = r.second
        p.session = ""
        p.passKey = ""
        test()
    }

    private fun test(password: String? = null) {
        if (!p.paired) { scan(); return }
        refresh(busy = true)
        Thread {
            val msg = try {
                val api = Api(p)
                if (password != null) api.auth(password)
                val j = api.ping()
                p.pcName = j.optString("name", "")
                Sender.kick(this)
                if (j.optBoolean("fin", false)) "Ligado a ${p.pcName.ifEmpty { "computador" }}" else "Ligado. Atualize a extensão NeuroTab para receber os gastos."
            } catch (e: NeedPassword) {
                runOnUiThread { dialog = Dlg.Password(if (e.message == "senha") null else e.message) }
                null
            } catch (e: Exception) {
                "${e.message ?: "Sem conexão"}. Confira se o celular está no mesmo Wi-Fi e se a NeuroTab está aberta no computador."
            }
            runOnUiThread { refresh(); if (msg != null) message = msg }
        }.start()
    }

    private fun sendNow() {
        refresh(busy = true)
        Thread { Sender.flush(this); runOnUiThread { refresh(); message = p.lastStatus.ifEmpty { null } } }.start()
    }

    private fun askNotifications() {
        if (!p.disclosureOk) { dialog = Dlg.Disclosure; return }
        startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
    }

    // ---------- tela ----------

    @Composable
    private fun Screen() {
        val snack = remember { SnackbarHostState() }
        LaunchedEffect(message) {
            message?.let { snack.showSnackbar(it); message = null }
        }
        Scaffold(snackbarHost = { SnackbarHost(snack) }, contentWindowInsets = WindowInsets(0, 0, 0, 0)) { pad ->
            Column(
                Modifier.fillMaxSize().padding(pad).verticalScroll(rememberScrollState()).navigationBarsPadding(),
            ) {
                Hero()
                Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Spacer(Modifier.height(2.dp))
                    ComputerCard()
                    MoneyCard()
                    QueueCard()
                    ShareCard()
                    Text(
                        "NeuroTab Connect ${BuildConfigLite.version(this@MainActivity)} · só na sua rede local",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.fillMaxWidth().padding(vertical = 18.dp),
                    )
                }
            }
        }
        Dialogs()
    }

    @Composable
    private fun Hero() {
        val c = MaterialTheme.colorScheme
        Box(
            Modifier.fillMaxWidth()
                .clip(RoundedCornerShape(bottomStart = 32.dp, bottomEnd = 32.dp))
                .background(Brush.linearGradient(listOf(Color(0xFF3B1D8F), Color(0xFF6A3FD6), Color(0xFF2D6AA8))))
                .statusBarsPadding()
                .padding(start = 22.dp, end = 22.dp, top = 22.dp, bottom = 26.dp),
        ) {
            Column {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Image(painterResource(R.mipmap.ic_launcher), contentDescription = null, modifier = Modifier.size(52.dp))
                    Spacer(Modifier.width(14.dp))
                    Column {
                        Text("NeuroTab", color = Color.White.copy(alpha = .8f), style = MaterialTheme.typography.titleSmall)
                        Text("Connect", color = Color.White, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                    }
                }
                Spacer(Modifier.height(18.dp))
                Surface(shape = CircleShape, color = Color.White.copy(alpha = .16f)) {
                    Row(Modifier.padding(horizontal = 14.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(9.dp).clip(CircleShape).background(if (home.paired) Color(0xFF7CF0A6) else Color(0xFFFFC46B)))
                        Spacer(Modifier.width(8.dp))
                        Text(
                            if (home.paired) "Ligado a ${home.pcName}" else "Ainda não ligado a um computador",
                            color = Color.White, style = MaterialTheme.typography.labelLarge,
                        )
                    }
                }
            }
            if (home.busy) CircularProgressIndicator(color = c.onPrimary, strokeWidth = 2.dp, modifier = Modifier.size(22.dp).align(Alignment.TopEnd))
        }
    }

    @Composable
    private fun Section(icon: ImageVector, title: String, trailing: @Composable (() -> Unit)? = null, content: @Composable () -> Unit) {
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
            shape = MaterialTheme.shapes.large,
        ) {
            Column(Modifier.padding(18.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Surface(shape = RoundedCornerShape(12.dp), color = MaterialTheme.colorScheme.primaryContainer) {
                        Icon(icon, null, tint = MaterialTheme.colorScheme.onPrimaryContainer, modifier = Modifier.padding(8.dp).size(22.dp))
                    }
                    Spacer(Modifier.width(12.dp))
                    Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                    trailing?.invoke()
                }
                Spacer(Modifier.height(12.dp))
                content()
            }
        }
    }

    @Composable
    private fun Muted(text: String) = Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)

    @Composable
    private fun ComputerCard() = Section(Icons.Rounded.Computer, "Computador") {
        if (home.paired) {
            Text(home.pcName, style = MaterialTheme.typography.titleLarge)
            Muted(home.address)
            Spacer(Modifier.height(14.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilledTonalButton(onClick = { test() }, enabled = !home.busy) {
                    Icon(Icons.Rounded.Sync, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Testar")
                }
                OutlinedButton(onClick = { scan() }) {
                    Icon(Icons.Rounded.QrCodeScanner, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Trocar")
                }
                TextButton(onClick = { dialog = Dlg.Unpair }) { Text("Desligar") }
            }
        } else {
            Muted("No computador, abra a NeuroTab em Configurações → Celular, ligue a página do celular e aponte a câmera para o QR.")
            Spacer(Modifier.height(16.dp))
            Button(onClick = { scan() }, modifier = Modifier.fillMaxWidth().height(54.dp), shape = MaterialTheme.shapes.medium) {
                Icon(Icons.Rounded.QrCodeScanner, null); Spacer(Modifier.width(10.dp)); Text("Escanear o QR do computador", style = MaterialTheme.typography.titleSmall)
            }
            TextButton(onClick = { dialog = Dlg.Paste }, modifier = Modifier.fillMaxWidth()) {
                Icon(Icons.Rounded.Link, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Colar o link")
            }
        }
    }

    @Composable
    private fun Row2(icon: ImageVector, tint: Color, title: String, sub: String, onClick: (() -> Unit)?, action: @Composable (() -> Unit)? = null) {
        Row(
            Modifier.fillMaxWidth().clip(MaterialTheme.shapes.small)
                .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
                .padding(vertical = 10.dp, horizontal = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(icon, null, tint = tint, modifier = Modifier.size(22.dp))
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.bodyLarge)
                Text(sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            action?.invoke()
        }
    }

    @Composable
    private fun MoneyCard() = Section(
        Icons.Rounded.CreditCard, "Gastos e recebimentos",
        trailing = { Switch(checked = home.finOn, onCheckedChange = { p.finOn = it; refresh() }) },
    ) {
        Muted("Compras no cartão, Pix, transferências e boletos avisados pelos apps de banco vão para as Finanças da NeuroTab.")
        Spacer(Modifier.height(8.dp))
        val ok = MaterialTheme.colorScheme.tertiary
        val warn = MaterialTheme.colorScheme.error
        Row2(
            if (home.listener) Icons.Rounded.CheckCircle else Icons.Rounded.WarningAmber, if (home.listener) ok else warn,
            "Leitura das notificações", if (home.listener) "Permitida" else "Falta permitir",
            onClick = { askNotifications() },
            action = { if (!home.listener) FilledTonalButton(onClick = { askNotifications() }) { Text("Permitir") } },
        )
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = .5f))
        Row2(
            Icons.Rounded.AccountBalance, MaterialTheme.colorScheme.primary, "Apps de banco",
            when (val n = home.banks) { null -> "Escolha quais apps ler"; 0 -> "Nenhum marcado"; 1 -> "1 app marcado"; else -> "$n apps marcados" },
            onClick = { startActivity(Intent(this@MainActivity, BanksActivity::class.java)) },
            action = { Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
        )
        Spacer(Modifier.height(4.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Rounded.Lock, null, Modifier.size(14.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.width(6.dp))
            Text("Só saem do celular avisos com valor em reais. Códigos e senhas são descartados.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }

    @Composable
    private fun QueueCard() = Section(Icons.Rounded.CloudUpload, "Fila") {
        Text(
            when (home.queue) { 0 -> "Nada esperando"; 1 -> "1 item esperando o computador"; else -> "${home.queue} itens esperando o computador" },
            style = MaterialTheme.typography.titleMedium,
        )
        if (home.last.isNotEmpty()) Muted(home.last)
        Spacer(Modifier.height(12.dp))
        FilledTonalButton(onClick = { sendNow() }, enabled = home.paired && !home.busy) {
            Icon(Icons.Rounded.Sync, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Enviar agora")
        }
    }

    @Composable
    private fun ShareCard() = Section(Icons.Rounded.Share, "Compartilhar com a NeuroTab") {
        Muted("Em qualquer app (WhatsApp, Galeria, navegador…), toque em Compartilhar → NeuroTab.")
        Spacer(Modifier.height(10.dp))
        for ((emoji, t) in listOf(
            "🧠" to "Textos e links: Meu cérebro ou área de transferência",
            "🖼️" to "Fotos, vídeos, áudios e documentos: pasta Downloads/NeuroTab do computador",
            "📦" to "Fora de casa, fica na fila e vai quando voltar ao Wi-Fi",
        )) {
            Row(Modifier.padding(vertical = 4.dp)) {
                Text(emoji, modifier = Modifier.width(30.dp))
                Text(t, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }

    @Composable
    private fun Dialogs() {
        when (val d = dialog) {
            null -> {}
            Dlg.Paste -> {
                var link by remember { mutableStateOf("") }
                AlertDialog(
                    onDismissRequest = { dialog = null },
                    icon = { Icon(Icons.Rounded.Link, null) },
                    title = { Text("Colar o link") },
                    text = {
                        Column {
                            Muted("Copie o link do QR (Configurações → Celular na NeuroTab) e cole aqui.")
                            Spacer(Modifier.height(12.dp))
                            OutlinedTextField(link, { link = it }, placeholder = { Text("http://192.168.0.10:41414/#t=…") }, singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth())
                        }
                    },
                    confirmButton = { Button(onClick = { dialog = null; pairWith(link) }, enabled = link.isNotBlank()) { Text("Ligar") } },
                    dismissButton = { TextButton(onClick = { dialog = null }) { Text("Cancelar") } },
                )
            }
            Dlg.Unpair -> AlertDialog(
                onDismissRequest = { dialog = null },
                icon = { Icon(Icons.Rounded.LinkOff, null) },
                title = { Text("Desligar deste computador?") },
                text = { Muted("A fila continua guardada aqui. Para ligar de novo, é só escanear o QR.") },
                confirmButton = { Button(onClick = { dialog = null; p.unpair(); refresh() }) { Text("Desligar") } },
                dismissButton = { TextButton(onClick = { dialog = null }) { Text("Cancelar") } },
            )
            Dlg.Disclosure -> AlertDialog(
                onDismissRequest = { dialog = null },
                icon = { Icon(Icons.Rounded.NotificationsActive, null) },
                title = { Text("Leitura das notificações dos bancos") },
                text = {
                    Column(Modifier.verticalScroll(rememberScrollState())) {
                        Text("O NeuroTab Connect lê as notificações dos apps de banco que você escolher para lançar seus gastos e recebimentos (compras, Pix, transferências e boletos) nas Finanças da NeuroTab, no seu computador.")
                        Spacer(Modifier.height(10.dp))
                        for (t in listOf(
                            "Só os apps que você marcar, e só os avisos com valor em reais.",
                            "Códigos, tokens e senhas são descartados no celular.",
                            "Vai direto para o seu computador, pelo Wi-Fi. Nada vai para a internet, para nós ou para terceiros.",
                            "Desligue quando quiser, aqui ou nas configurações do Android.",
                        )) Row(Modifier.padding(vertical = 3.dp)) { Text("•  "); Text(t, style = MaterialTheme.typography.bodyMedium) }
                    }
                },
                confirmButton = { Button(onClick = { dialog = null; p.disclosureOk = true; askNotifications() }) { Text("Concordo") } },
                dismissButton = { TextButton(onClick = { dialog = null }) { Text("Agora não") } },
            )
            is Dlg.Password -> {
                var pass by remember { mutableStateOf("") }
                AlertDialog(
                    onDismissRequest = { dialog = null },
                    icon = { Icon(Icons.Rounded.Lock, null) },
                    title = { Text("Senha do computador") },
                    text = {
                        Column {
                            d.error?.let { Text(it, color = MaterialTheme.colorScheme.error); Spacer(Modifier.height(8.dp)) }
                            Muted("A senha não passa pela rede: o app só prova que sabe. Fica lembrada neste celular.")
                            Spacer(Modifier.height(12.dp))
                            OutlinedTextField(pass, { pass = it }, label = { Text("Senha") }, singleLine = true, visualTransformation = PasswordVisualTransformation(),
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password), modifier = Modifier.fillMaxWidth())
                        }
                    },
                    confirmButton = { Button(onClick = { dialog = null; test(pass) }, enabled = pass.isNotEmpty()) { Text("Entrar") } },
                    dismissButton = { TextButton(onClick = { dialog = null }) { Text("Cancelar") } },
                )
            }
        }
    }
}

/** Versão do app sem depender do BuildConfig (desligado por padrão no AGP 8). */
object BuildConfigLite {
    fun version(ctx: android.content.Context): String = try {
        ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName ?: ""
    } catch (_: Exception) { "" }
}
