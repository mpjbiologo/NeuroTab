package com.neurotab.connect

import android.content.ActivityNotFoundException
import android.content.ClipboardManager
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.speech.RecognizerIntent
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.EditNote
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.PhotoCamera
import androidx.compose.material.icons.rounded.Psychology
import androidx.compose.material3.Button
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

/**
 * Captura rápida (0.9.7.1): pelo app, pelo atalho do painel rápido ou pelo widget.
 * - nota e ditado → Meu cérebro (ou a área de transferência do computador);
 * - foto → biblioteca de imagens do computador (comprovantes são reconhecidos nas Finanças);
 * - copiado → o que está na área de transferência do celular vai para a do computador.
 * Tudo passa pela fila: fora de casa, vai quando voltar ao Wi-Fi.
 */
class CaptureActivity : ComponentActivity() {
    private var mode by mutableStateOf("menu")
    private var text by mutableStateOf("")
    private var photo: File? = null
    private var clipRead = false

    private val speech = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val said = r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull().orEmpty()
        if (said.isEmpty()) { if (mode == "voice") finish() } else { text = if (text.isBlank()) said else "$text $said"; mode = "note" }
    }

    private val camera = registerForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val f = photo
        if (ok && f != null && f.length() > 0) {
            val name = "Foto ${SimpleDateFormat("yyyy-MM-dd HH-mm-ss", Locale.ROOT).format(Date())}.jpg"
            Queue(this).add(JSONObject().put("type", "file").put("path", f.absolutePath).put("name", name).put("mime", "image/jpeg"))
            Sender.kick(this)
            Toast.makeText(this, "📷 Foto indo para a NeuroTab", Toast.LENGTH_SHORT).show()
        } else f?.delete()
        finish()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        if (!Prefs(this).paired) {
            Toast.makeText(this, "Ligue o NeuroTab Connect a um computador primeiro.", Toast.LENGTH_LONG).show()
            startActivity(Intent(this, MainActivity::class.java))
            finish(); return
        }
        mode = intent.getStringExtra("mode") ?: "menu"
        if (savedInstanceState == null) start(mode)
        setContent { ConnectTheme { Sheet() } }
    }

    private fun start(m: String) {
        mode = m
        when (m) {
            "voice" -> listen()
            "photo" -> shoot()
        }
    }

    private fun listen() {
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
            .putExtra(RecognizerIntent.EXTRA_PROMPT, "Fale a sua nota")
        try { speech.launch(i) } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, "Este celular não tem o reconhecimento de voz. Use o microfone do teclado.", Toast.LENGTH_LONG).show()
            mode = "note"
        }
    }

    private fun shoot() {
        val f = File(Queue(this).filesDir, "foto-${UUID.randomUUID().toString().take(8)}.jpg")
        photo = f
        try { camera.launch(FileProvider.getUriForFile(this, "$packageName.files", f)) } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, "Nenhum app de câmera encontrado.", Toast.LENGTH_LONG).show(); finish()
        }
    }

    /** O Android só deixa ler a área de transferência com o app em primeiro plano e com foco. */
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (!hasFocus || mode != "clip" || clipRead) return
        clipRead = true
        val cm = getSystemService(ClipboardManager::class.java)
        val item = cm?.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)
        val t = item?.coerceToText(this)?.toString()?.trim().orEmpty()
        val uri: Uri? = item?.uri
        when {
            uri != null && (t.isEmpty() || t.startsWith("content://")) -> sendFile(uri)
            t.isNotEmpty() -> enqueueText(t, "", "📋 Indo para a área de transferência do computador")
            else -> { Toast.makeText(this, "Nada copiado no celular.", Toast.LENGTH_SHORT).show(); finish() }
        }
    }

    private fun sendFile(uri: Uri) {
        try {
            val mime = contentResolver.getType(uri) ?: "application/octet-stream"
            val ext = android.webkit.MimeTypeMap.getSingleton().getExtensionFromMimeType(mime) ?: "bin"
            val dest = File(Queue(this).filesDir, "copiado-${UUID.randomUUID().toString().take(8)}.$ext")
            contentResolver.openInputStream(uri)?.use { inp -> dest.outputStream().use { inp.copyTo(it) } }
            Queue(this).add(JSONObject().put("type", "file").put("path", dest.absolutePath).put("name", "Copiado no celular.$ext").put("mime", mime))
            Sender.kick(this)
            Toast.makeText(this, "📋 Indo para a NeuroTab", Toast.LENGTH_SHORT).show()
        } catch (_: Exception) {
            Toast.makeText(this, "Não deu para ler o que foi copiado.", Toast.LENGTH_LONG).show()
        }
        finish()
    }

    private fun enqueueText(t: String, dest: String, msg: String) {
        Queue(this).add(JSONObject().put("type", "text").put("text", t.take(100_000)).put("dest", dest))
        Sender.kick(this)
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()
        finish()
    }

    @Composable
    private fun Sheet() {
        var shown by remember { mutableStateOf(false) }
        LaunchedEffect(Unit) { shown = true }
        // foto e voz abrem outro app; "copiado" lê e fecha: nada para mostrar
        val visible = mode == "menu" || mode == "note"
        Box(
            Modifier.fillMaxSize().background(Color.Black.copy(alpha = if (shown && visible) .4f else 0f))
                .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { finish() },
            contentAlignment = Alignment.BottomCenter,
        ) {
            AnimatedVisibility(shown && visible, enter = slideInVertically { it } + fadeIn()) {
                Surface(
                    shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp), color = MaterialTheme.colorScheme.surfaceContainer,
                    modifier = Modifier.fillMaxWidth().clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { },
                ) {
                    Column(Modifier.padding(horizontal = 20.dp).navigationBarsPadding().imePadding()) {
                        Box(Modifier.fillMaxWidth().padding(vertical = 12.dp), contentAlignment = Alignment.Center) {
                            Box(Modifier.size(width = 36.dp, height = 4.dp).clip(RoundedCornerShape(2.dp)).background(MaterialTheme.colorScheme.outlineVariant))
                        }
                        if (mode == "note") Note() else Menu()
                        Spacer(Modifier.height(20.dp))
                    }
                }
            }
        }
    }

    @Composable
    private fun Menu() {
        Text("Captura rápida", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
        Text("Vai para a NeuroTab no computador", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(16.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Tile(Icons.Rounded.EditNote, "Nota", Modifier.weight(1f)) { mode = "note" }
            Tile(Icons.Rounded.Mic, "Voz", Modifier.weight(1f)) { start("voice") }
            Tile(Icons.Rounded.PhotoCamera, "Foto", Modifier.weight(1f)) { start("photo") }
            Tile(Icons.Rounded.ContentPaste, "Copiado", Modifier.weight(1f)) { clipRead = false; mode = "clip"; onWindowFocusChanged(true) }
        }
    }

    @Composable
    private fun Tile(icon: ImageVector, label: String, modifier: Modifier, onClick: () -> Unit) {
        Surface(color = MaterialTheme.colorScheme.surfaceContainerHigh, shape = RoundedCornerShape(20.dp), modifier = modifier.clip(RoundedCornerShape(20.dp)).clickable(onClick = onClick)) {
            Column(Modifier.padding(vertical = 16.dp).fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                Surface(shape = RoundedCornerShape(14.dp), color = MaterialTheme.colorScheme.primaryContainer) {
                    Icon(icon, null, tint = MaterialTheme.colorScheme.onPrimaryContainer, modifier = Modifier.padding(10.dp).size(24.dp))
                }
                Spacer(Modifier.height(8.dp))
                Text(label, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center)
            }
        }
    }

    @Composable
    private fun Note() {
        val focus = remember { FocusRequester() }
        LaunchedEffect(Unit) { try { focus.requestFocus() } catch (_: Exception) { } }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Nota rápida", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            FilledTonalButton(onClick = { listen() }) { Icon(Icons.Rounded.Mic, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Ditar") }
        }
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            text, { text = it }, placeholder = { Text("Escreva ou dite…") },
            modifier = Modifier.fillMaxWidth().heightIn(min = 120.dp).focusRequester(focus),
        )
        Spacer(Modifier.height(14.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(onClick = { enqueueText(text.trim(), "brain", "🧠 Indo para o Meu cérebro") }, enabled = text.isNotBlank(), modifier = Modifier.weight(1f).height(52.dp)) {
                Icon(Icons.Rounded.Psychology, null, Modifier.size(20.dp)); Spacer(Modifier.width(8.dp)); Text("Meu cérebro")
            }
            FilledTonalButton(onClick = { enqueueText(text.trim(), "", "📋 Indo para a área de transferência") }, enabled = text.isNotBlank(), modifier = Modifier.weight(1f).height(52.dp)) {
                Icon(Icons.Rounded.ContentPaste, null, Modifier.size(20.dp)); Spacer(Modifier.width(8.dp)); Text("Área de transf.")
            }
        }
    }
}
