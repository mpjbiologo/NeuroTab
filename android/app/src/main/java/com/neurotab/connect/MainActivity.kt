package com.neurotab.connect

import android.Manifest
import android.app.StatusBarManager
import android.content.ComponentName
import android.graphics.drawable.Icon as AIcon
import android.net.Uri
import android.os.Build
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.Devices
import androidx.compose.material.icons.rounded.EditNote
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.OpenInNew
import androidx.compose.material.icons.rounded.PhotoCamera
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material.icons.rounded.Widgets
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Alarm
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.Bluetooth
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.DesktopWindows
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
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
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
import androidx.compose.ui.text.style.TextOverflow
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
    // 0.9.7.1
    val inbox: List<Logic.InItem> = emptyList(),
    val pcClip: List<Logic.InItem> = emptyList(),
    val update: String = "",
    val updNotes: String = "",
    val notifOk: Boolean = true,
    val notifyPush: Boolean = true,
    val alarms: Int = 0,
    val ponteAlerts: Boolean? = null,
    val lastFetch: Long = 0,
    // 0.9.7.2
    val notifOn: Boolean = false,
    val notifApps: Int? = null,
    val callsOn: Boolean = true,
    val canAnswer: Boolean = false,
    val bleOn: Boolean = false,
    val ble: String = "off",
    val bleErr: String = "",
)

sealed interface Dlg {
    data object Paste : Dlg
    data object Disclosure : Dlg
    data object NotifDisclosure : Dlg
    data object Unpair : Dlg
    data class Password(val error: String?) : Dlg
}

/** Tela principal: ligar ao computador (lendo o QR), gastos dos bancos, fila e como compartilhar. */
class MainActivity : ComponentActivity() {
    private lateinit var p: Prefs
    private var home by mutableStateOf(Home())
    private var dialog by mutableStateOf<Dlg?>(null)
    private var message by mutableStateOf<String?>(null)
    private var dl by mutableStateOf<Int?>(null) // baixando a versão nova (%)
    @Volatile private var live = false

    private val askNotif = registerForActivityResult(ActivityResultContracts.RequestPermission()) { refresh() }
    private val askBle = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
        if (r.values.all { it }) Ble.start(this) else message = "Sem a permissão de Bluetooth, o app usa só o Wi-Fi."
        refresh()
    }
    private val askCalls = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (!ok) message = "Sem a permissão, o computador ainda mostra a ligação, mas Atender e Recusar podem não funcionar."
        refresh()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        p = Prefs(this)
        Sender.schedule(this)
        Fetch.schedule(this)
        Updater.schedule(this)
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
        startLive()
        // versão nova: no máximo uma consulta ao GitHub a cada 12 h pela tela (o trabalho diário também procura)
        if (System.currentTimeMillis() - p.updChecked > 12 * 3600_000L) Thread { try { Updater.check(this, notify = false) } catch (_: Exception) { }; runOnUiThread { refresh() } }.start()
    }

    override fun onPause() {
        super.onPause()
        live = false
    }

    /** Com o app aberto, busca no computador a cada 5 s (área de transferência e o que ele mandar). */
    private fun startLive() {
        if (live || !p.paired) return
        live = true
        Thread {
            while (live) {
                val r = Fetch.run(this)
                runOnUiThread { refresh() }
                Thread.sleep(if (r == Fetch.Outcome.OK) 5_000 else 15_000)
            }
        }.start()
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
            inbox = Fetch.inbox(this).take(6), pcClip = Fetch.pcClip(this).take(8), update = p.updVersion, updNotes = p.updNotes,
            notifOk = Notifs.allowed(this), notifyPush = p.notifyPush, alarms = Alarms.saved(this).count { it.at > System.currentTimeMillis() },
            ponteAlerts = p.ponteAlerts, lastFetch = p.lastFetch,
            notifOn = p.notifOn, notifApps = p.notifApps?.size, callsOn = p.callsOn, canAnswer = Mirror.canAnswer(this),
            bleOn = p.bleOn, ble = if (!Ble.permitted(this)) "perm" else Ble.status, bleErr = Ble.lastError,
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
            runOnUiThread { refresh(); startLive(); Fetch.kick(this); if (msg != null) message = msg }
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

    /** Notificações no computador: aviso de uso na primeira vez, depois a leitura das notificações. */
    private fun setNotifOn(on: Boolean) {
        if (on && !p.notifDisclosureOk) { dialog = Dlg.NotifDisclosure; return }
        p.notifOn = on
        if (on && !listenerOn()) startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        if (on && p.callsOn && !Mirror.canAnswer(this)) askCalls.launch(Manifest.permission.ANSWER_PHONE_CALLS)
        refresh()
    }

    /** 0.9.7.8: manda um "ping" pelo Bluetooth mesmo com o Wi-Fi bom, para saber se o caminho funciona. */
    private fun bleTest() {
        refresh(busy = true)
        Thread {
            val msg = try {
                val r = Ble.request("GET", "/api/ping", mapOf("X-NT-Token" to p.token, "X-NT-Session" to p.session), null, 15_000)
                if (r.code in 200..299) "Bluetooth funcionando: o computador respondeu ✓" else "O computador respondeu pelo Bluetooth, mas com erro ${r.code}"
            } catch (e: Exception) {
                "Bluetooth sem resposta: ${e.message ?: "erro"}"
            }
            runOnUiThread { message = msg; refresh() }
        }.start()
    }

    /** Bluetooth (em teste): caminho quando o Wi-Fi não alcança o computador. */
    private fun setBleOn(on: Boolean) {
        p.bleOn = on
        if (!on) Ble.stop(this)
        else if (!Ble.permitted(this)) askBle.launch(arrayOf(Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_CONNECT))
        else Ble.start(this)
        refresh()
    }

    private fun setCallsOn(on: Boolean) {
        p.callsOn = on
        if (on && !Mirror.canAnswer(this)) askCalls.launch(Manifest.permission.ANSWER_PHONE_CALLS)
        refresh()
    }

    private fun copy(text: String) {
        Receivers.copy(this, text)
        if (Build.VERSION.SDK_INT >= 33) message = "Copiado ✓"
    }

    private fun open(url: String) {
        try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } catch (_: Exception) { message = "Nenhum app abre este link." }
    }

    private fun capture(mode: String) = startActivity(Intent(this, CaptureActivity::class.java).putExtra("mode", mode))

    private fun allowNotifications() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) askNotif.launch(Manifest.permission.POST_NOTIFICATIONS)
        else startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
    }

    private fun addWidget() {
        if (!Widgets.requestPin(this)) message = "Segure um espaço vazio da tela inicial → Widgets → NeuroTab Connect."
    }

    private fun addTile() {
        if (Build.VERSION.SDK_INT >= 33) {
            getSystemService(StatusBarManager::class.java)?.requestAddTileService(
                ComponentName(this, CaptureTile::class.java), "NeuroTab", AIcon.createWithResource(this, R.drawable.ic_stat_neurotab), mainExecutor,
            ) { }
        } else message = "Desça a barra do topo duas vezes → ✏️ (editar) → arraste o botão NeuroTab para cima."
    }

    private fun updateNow() {
        dl = 0
        Thread {
            val msg = try {
                val apk = Updater.download(this) { pct -> runOnUiThread { dl = pct } }
                runOnUiThread { dl = null; if (!Updater.install(this, apk)) message = "Permita instalar apps do NeuroTab Connect e toque em Atualizar de novo." }
                null
            } catch (e: Exception) { e.message ?: "Não deu para baixar." }
            runOnUiThread { if (msg != null) { dl = null; message = msg } }
        }.start()
    }

    private fun checkUpdate() {
        refresh(busy = true)
        Thread {
            val msg = try { Updater.check(this, notify = false)?.let { "Versão ${it.version} disponível." } ?: "Você já tem a versão mais nova." } catch (e: Exception) { "Sem conexão com o GitHub: ${e.message}" }
            runOnUiThread { refresh(); message = msg }
        }.start()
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
                    if (home.update.isNotEmpty()) UpdateCard()
                    ComputerCard()
                    if (home.paired) {
                        CaptureCard()
                        FromPcCard()
                        ClipCard()
                    }
                    if (home.paired) NotifCard()
                    MoneyCard()
                    QueueCard()
                    ShareCard()
                    TextButton(onClick = { checkUpdate() }, enabled = !home.busy, modifier = Modifier.fillMaxWidth()) {
                        Icon(Icons.Rounded.SystemUpdate, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Procurar atualização")
                    }
                    Text(
                        "NeuroTab Connect ${BuildConfigLite.version(this@MainActivity)} · seus dados só na sua rede local",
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
            Spacer(Modifier.height(6.dp))
            Row2(
                Icons.Rounded.Bluetooth, MaterialTheme.colorScheme.primary, "Bluetooth (em teste)",
                when {
                    !home.bleOn -> "Para quando o Wi-Fi não alcança o computador"
                    home.ble == "perm" -> "Falta permitir o Bluetooth"
                    home.ble == "on" -> "Ligado ao computador pelo Bluetooth"
                    home.ble == "connected" -> "O computador conectou, terminando a ligação…"
                    home.ble == "bt-off" -> "Ligue o Bluetooth do celular"
                    home.ble == "no-adv" -> "Este celular não consegue anunciar pelo Bluetooth"
                    home.ble.startsWith("error") -> home.bleErr.ifEmpty { "Não deu para anunciar (${home.ble})" }
                    !home.listener -> "Precisa da leitura das notificações ligada (mantém o app de pé)"
                    home.bleErr.isNotEmpty() -> "Esperando o computador · ${home.bleErr}"
                    else -> "Esperando o computador (ligue o Bluetooth na NeuroTab)"
                },
                onClick = null,
                action = { Switch(checked = home.bleOn, onCheckedChange = { setBleOn(it) }) },
            )
            if (home.bleOn && home.ble == "on") {
                TextButton(onClick = { bleTest() }, enabled = !home.busy, modifier = Modifier.fillMaxWidth()) { Text("Testar pelo Bluetooth agora") }
            }
            // o estado do Bluetooth muda sozinho: atualiza a cada 2 s enquanto ele estiver ligado
            LaunchedEffect(home.bleOn) {
                while (home.bleOn) { kotlinx.coroutines.delay(2_000); if (!home.busy) refresh() }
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
    private fun NotifCard() = Section(
        Icons.Rounded.DesktopWindows, "Notificações no computador",
        trailing = { Switch(checked = home.notifOn, onCheckedChange = { setNotifOn(it) }) },
    ) {
        Muted("As notificações dos apps que você escolher aparecem no widget 📱 Celular da NeuroTab, com Responder e Dispensar. Ligações chegam com Atender e Recusar.")
        if (home.notifOn) {
            Spacer(Modifier.height(8.dp))
            val ok = MaterialTheme.colorScheme.tertiary
            val warn = MaterialTheme.colorScheme.error
            Row2(
                if (home.listener) Icons.Rounded.CheckCircle else Icons.Rounded.WarningAmber, if (home.listener) ok else warn,
                "Leitura das notificações", if (home.listener) "Permitida" else "Falta permitir",
                onClick = { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) },
                action = { if (!home.listener) FilledTonalButton(onClick = { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) }) { Text("Permitir") } },
            )
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = .5f))
            Row2(
                Icons.Rounded.Apps, MaterialTheme.colorScheme.primary, "Quais apps",
                when (val n = home.notifApps) { null -> "Mensagens e e-mail (WhatsApp, Telegram…)"; 0 -> "Nenhum marcado"; 1 -> "1 app marcado"; else -> "$n apps marcados" },
                onClick = { startActivity(Intent(this@MainActivity, BanksActivity::class.java).putExtra("mode", "notif")) },
                action = { Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
            )
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = .5f))
            Row2(
                Icons.Rounded.Call, if (!home.callsOn || home.canAnswer) MaterialTheme.colorScheme.primary else warn, "Ligações",
                when {
                    !home.callsOn -> "Não aparecem no computador"
                    home.canAnswer -> "Atender e recusar pelo computador (a voz fica no celular)"
                    else -> "Falta permitir atender e recusar"
                },
                onClick = { if (home.callsOn && !home.canAnswer) askCalls.launch(Manifest.permission.ANSWER_PHONE_CALLS) },
                action = { Switch(checked = home.callsOn, onCheckedChange = { setCallsOn(it) }) },
            )
            Spacer(Modifier.height(4.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Rounded.Lock, null, Modifier.size(14.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.width(6.dp))
                Text("Códigos e senhas ficam escondidos. Só vai para o seu computador, pelo Wi-Fi.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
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
            "📱" to "Do computador para cá: botão direito → NeuroTab → Mais → Enviar para o celular",
        )) {
            Row(Modifier.padding(vertical = 4.dp)) {
                Text(emoji, modifier = Modifier.width(30.dp))
                Text(t, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }

    @Composable
    private fun UpdateCard() = Section(Icons.Rounded.SystemUpdate, "Versão ${home.update} disponível") {
        if (home.updNotes.isNotEmpty()) Muted(home.updNotes)
        Spacer(Modifier.height(12.dp))
        val pct = dl
        if (pct != null) {
            LinearProgressIndicator(progress = { pct / 100f }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            Muted("Baixando… $pct%")
        } else {
            Button(onClick = { updateNow() }, modifier = Modifier.fillMaxWidth().height(50.dp), shape = MaterialTheme.shapes.medium) {
                Icon(Icons.Rounded.SystemUpdate, null); Spacer(Modifier.width(8.dp)); Text("Atualizar agora")
            }
            Spacer(Modifier.height(6.dp))
            Text("Vem do GitHub da NeuroTab e é conferido antes de instalar. O Android pede a sua confirmação.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }

    @Composable
    private fun QuickButton(icon: ImageVector, label: String, modifier: Modifier, onClick: () -> Unit) {
        Surface(color = MaterialTheme.colorScheme.surfaceContainerHigh, shape = RoundedCornerShape(18.dp), modifier = modifier.clip(RoundedCornerShape(18.dp)).clickable(onClick = onClick)) {
            Column(Modifier.padding(vertical = 12.dp).fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                Icon(icon, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(26.dp))
                Spacer(Modifier.height(4.dp))
                Text(label, style = MaterialTheme.typography.labelMedium)
            }
        }
    }

    @Composable
    private fun CaptureCard() = Section(Icons.Rounded.Bolt, "Captura rápida") {
        Muted("Anote, dite ou fotografe direto para o Meu cérebro. Fotos de comprovantes são reconhecidas nas Finanças.")
        Spacer(Modifier.height(12.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QuickButton(Icons.Rounded.EditNote, "Nota", Modifier.weight(1f)) { capture("note") }
            QuickButton(Icons.Rounded.Mic, "Voz", Modifier.weight(1f)) { capture("voice") }
            QuickButton(Icons.Rounded.PhotoCamera, "Foto", Modifier.weight(1f)) { capture("photo") }
            QuickButton(Icons.Rounded.ContentPaste, "Copiado", Modifier.weight(1f)) { capture("clip") }
        }
        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { addWidget() }, modifier = Modifier.weight(1f)) { Icon(Icons.Rounded.Widgets, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Widget") }
            OutlinedButton(onClick = { addTile() }, modifier = Modifier.weight(1f)) { Icon(Icons.Rounded.Bolt, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Painel rápido") }
        }
    }

    @Composable
    private fun ItemRow(it: Logic.InItem, onRemove: (() -> Unit)? = null) {
        val link = Logic.linkOf(it)
        Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                if (it.image) Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.Image, null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant); Spacer(Modifier.width(6.dp)); Text("Imagem", style = MaterialTheme.typography.bodyMedium)
                } else {
                    // título e o resto do texto (sem repetir quando o texto é só o título)
                    val rest = if (it.title.isNotEmpty()) it.text.removePrefix(it.title).trim() else it.text
                    if (it.title.isNotEmpty()) Text(it.title, style = MaterialTheme.typography.bodyLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (rest.isNotEmpty()) Text(rest,
                        style = if (it.title.isNotEmpty()) MaterialTheme.typography.bodySmall else MaterialTheme.typography.bodyMedium,
                        color = if (it.title.isNotEmpty()) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
                Text(DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT).format(Date(it.at)), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (!it.image) IconButton(onClick = { copy(it.text) }) { Icon(Icons.Rounded.ContentCopy, "Copiar") }
            if (link.isNotEmpty()) IconButton(onClick = { open(link) }) { Icon(Icons.Rounded.OpenInNew, "Abrir") }
            if (onRemove != null) IconButton(onClick = onRemove) { Icon(Icons.Rounded.Close, "Tirar da lista", tint = MaterialTheme.colorScheme.onSurfaceVariant) }
        }
    }

    @Composable
    private fun FromPcCard() = Section(Icons.Rounded.Devices, "Do computador") {
        if (home.inbox.isEmpty()) {
            Muted("No computador, clique com o botão direito numa página, num link ou num texto → NeuroTab → Mais → \"Enviar para o celular\".")
        } else {
            home.inbox.forEachIndexed { i, it ->
                if (i > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = .5f))
                ItemRow(it) { Fetch.removeFromInbox(this@MainActivity, it.id); refresh() }
            }
        }
        Spacer(Modifier.height(8.dp))
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = .5f))
        val ok = MaterialTheme.colorScheme.tertiary
        val warn = MaterialTheme.colorScheme.error
        Row2(
            if (home.notifOk) Icons.Rounded.CheckCircle else Icons.Rounded.WarningAmber, if (home.notifOk) ok else warn,
            "Avisos no celular", if (!home.notifOk) "Falta permitir as notificações" else if (home.notifyPush) "Avisa quando chegar algo" else "Desligados",
            onClick = { if (!home.notifOk) allowNotifications() },
            action = { if (!home.notifOk) FilledTonalButton(onClick = { allowNotifications() }) { Text("Permitir") } else Switch(checked = home.notifyPush, onCheckedChange = { p.notifyPush = it; refresh() }) },
        )
        Row2(
            Icons.Rounded.Alarm, MaterialTheme.colorScheme.primary, "Lembretes e agenda",
            when {
                home.ponteAlerts == false -> "Atualize a NeuroTab Ponte no computador para receber os lembretes"
                home.alarms == 0 -> "Nenhum agendado neste celular"
                home.alarms == 1 -> "1 agendado neste celular: toca mesmo com o computador desligado"
                else -> "${home.alarms} agendados neste celular: tocam mesmo com o computador desligado"
            },
            onClick = null,
        )
    }

    @Composable
    private fun ClipCard() = Section(Icons.Rounded.ContentPaste, "Área de transferência") {
        Button(onClick = { capture("clip") }, modifier = Modifier.fillMaxWidth().height(50.dp), shape = MaterialTheme.shapes.medium) {
            Icon(Icons.Rounded.ContentPaste, null); Spacer(Modifier.width(8.dp)); Text("Enviar o que copiei aqui")
        }
        Spacer(Modifier.height(10.dp))
        if (home.pcClip.isEmpty()) Muted("O que você copiar no computador aparece aqui (com a página do celular ligada na NeuroTab). Toque para copiar no celular.")
        else {
            Text("Copiado no computador", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            home.pcClip.forEachIndexed { i, it ->
                if (i > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = .5f))
                ItemRow(it)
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
            Dlg.NotifDisclosure -> AlertDialog(
                onDismissRequest = { dialog = null },
                icon = { Icon(Icons.Rounded.DesktopWindows, null) },
                title = { Text("Notificações no computador") },
                text = {
                    Column(Modifier.verticalScroll(rememberScrollState())) {
                        Text("O NeuroTab Connect vai ler as notificações dos apps que você escolher (por exemplo, WhatsApp e e-mail) e as ligações, e mostrá-las na NeuroTab do seu computador, de onde você pode responder, dispensar, atender e recusar.")
                        Spacer(Modifier.height(10.dp))
                        for (t in listOf(
                            "Só os apps que você marcar. Os outros não saem do celular.",
                            "Códigos de verificação e senhas ficam escondidos.",
                            "Vai direto para o seu computador, pelo Wi-Fi. Nada vai para a internet, para nós ou para terceiros, e no computador fica só até fechar o navegador.",
                            "A voz das ligações continua no celular.",
                            "Desligue quando quiser, aqui ou nas configurações do Android.",
                        )) Row(Modifier.padding(vertical = 3.dp)) { Text("•  "); Text(t, style = MaterialTheme.typography.bodyMedium) }
                    }
                },
                confirmButton = { Button(onClick = { dialog = null; p.notifDisclosureOk = true; setNotifOn(true) }) { Text("Concordo") } },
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
