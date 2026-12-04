package com.neurotab.connect

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.Psychology
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import org.json.JSONObject
import java.io.File
import java.util.UUID

/** Compartilhar → NeuroTab: textos e links vão para o cérebro ou a área de transferência; arquivos para a pasta do celular. */
class ShareActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        val p = Prefs(this)
        if (!p.paired) {
            Toast.makeText(this, "Ligue o NeuroTab Connect a um computador primeiro.", Toast.LENGTH_LONG).show()
            startActivity(Intent(this, MainActivity::class.java))
            finish(); return
        }
        val uris = streams(intent)
        val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim().orEmpty()
        val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)?.trim().orEmpty()
        when {
            uris.isNotEmpty() -> copyFiles(uris, text)
            text.isNotEmpty() -> askDest(if (subject.isNotEmpty() && !text.startsWith(subject)) "$subject\n$text" else text)
            else -> { Toast.makeText(this, "Nada para enviar.", Toast.LENGTH_SHORT).show(); finish() }
        }
    }

    @Suppress("DEPRECATION")
    private fun streams(i: Intent): List<Uri> = when (i.action) {
        Intent.ACTION_SEND -> listOfNotNull(if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java) else i.getParcelableExtra(Intent.EXTRA_STREAM))
        Intent.ACTION_SEND_MULTIPLE -> (if (Build.VERSION.SDK_INT >= 33) i.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java) else i.getParcelableArrayListExtra(Intent.EXTRA_STREAM)) ?: emptyList()
        else -> emptyList()
    }

    private fun askDest(text: String) {
        setContent { ConnectTheme { DestSheet(text) } }
    }

    /** Painel que sobe de baixo, desenhado na própria janela (transparente) do app que compartilhou. */
    @Composable
    private fun DestSheet(text: String) {
        var shown by remember { mutableStateOf(false) }
        LaunchedEffect(Unit) { shown = true }
        Box(
            Modifier.fillMaxSize().background(Color.Black.copy(alpha = if (shown) .4f else 0f))
                .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { finish() },
            contentAlignment = Alignment.BottomCenter,
        ) {
            AnimatedVisibility(shown, enter = slideInVertically { it } + fadeIn()) {
                Surface(
                    shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp), color = MaterialTheme.colorScheme.surfaceContainer,
                    modifier = Modifier.fillMaxWidth().clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { },
                ) {
                    Column(Modifier.padding(horizontal = 20.dp).navigationBarsPadding()) {
                        Box(Modifier.fillMaxWidth().padding(vertical = 12.dp), contentAlignment = Alignment.Center) {
                            Box(Modifier.size(width = 36.dp, height = 4.dp).clip(RoundedCornerShape(2.dp)).background(MaterialTheme.colorScheme.outlineVariant))
                        }
                        Text("Enviar para a NeuroTab", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                        Spacer(Modifier.height(6.dp))
                        Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 3, overflow = TextOverflow.Ellipsis)
                        Spacer(Modifier.height(16.dp))
                        Choice(Icons.Rounded.Psychology, "Meu cérebro", if (text.startsWith("http")) "Guarda o link como página" else "Guarda como nota") {
                            enqueue(JSONObject().put("type", "text").put("text", text.take(100_000)).put("dest", "brain"), "Indo para o Meu cérebro…")
                        }
                        Spacer(Modifier.height(10.dp))
                        Choice(Icons.Rounded.ContentPaste, "Área de transferência", "Para colar no computador") {
                            enqueue(JSONObject().put("type", "text").put("text", text.take(100_000)).put("dest", ""), "Indo para a área de transferência…")
                        }
                        Spacer(Modifier.height(24.dp))
                    }
                }
            }
        }
    }

    @Composable
    private fun Choice(icon: ImageVector, title: String, sub: String, onClick: () -> Unit) {
        Surface(
            color = MaterialTheme.colorScheme.surfaceContainerHigh, shape = RoundedCornerShape(20.dp),
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).clickable(onClick = onClick),
        ) {
            Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                Surface(shape = RoundedCornerShape(14.dp), color = MaterialTheme.colorScheme.primaryContainer) {
                    Icon(icon, null, tint = MaterialTheme.colorScheme.onPrimaryContainer, modifier = Modifier.padding(10.dp).size(24.dp))
                }
                Spacer(Modifier.width(14.dp))
                Column {
                    Text(title, style = MaterialTheme.typography.titleMedium)
                    Text(sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }

    private fun enqueue(item: JSONObject, msg: String) {
        Queue(this).add(item)
        Sender.kick(this)
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()
        finish()
    }

    private fun copyFiles(uris: List<Uri>, caption: String) {
        Toast.makeText(this, "Preparando ${uris.size} arquivo(s)…", Toast.LENGTH_SHORT).show()
        val app = applicationContext
        Thread {
            val q = Queue(app)
            var ok = 0
            for (u in uris) {
                try {
                    val (name, _) = meta(u)
                    val mime = contentResolver.getType(u) ?: "application/octet-stream"
                    val dest = File(q.filesDir, UUID.randomUUID().toString().take(12) + "-" + name.replace(Regex("""[\\/:*?"<>|]"""), "_").take(80))
                    contentResolver.openInputStream(u)?.use { inp -> dest.outputStream().use { inp.copyTo(it, 64 * 1024) } } ?: continue
                    q.add(JSONObject().put("type", "file").put("path", dest.absolutePath).put("name", name).put("mime", mime))
                    ok++
                } catch (_: Exception) { /* arquivo que não abre: pula */ }
            }
            if (caption.isNotEmpty() && !caption.startsWith("http")) q.add(JSONObject().put("type", "text").put("text", caption.take(10_000)).put("dest", ""))
            Sender.kick(app)
            runOnUiThread {
                Toast.makeText(app, if (ok == uris.size) "✓ $ok arquivo(s) indo para a NeuroTab." else "$ok de ${uris.size} arquivo(s) na fila.", Toast.LENGTH_LONG).show()
                finish()
            }
        }.start()
    }

    private fun meta(u: Uri): Pair<String, Long> {
        var name = u.lastPathSegment?.substringAfterLast('/') ?: "arquivo"
        var size = -1L
        try {
            contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { c ->
                if (c.moveToFirst()) {
                    c.getString(0)?.let { name = it }
                    if (!c.isNull(1)) size = c.getLong(1)
                }
            }
        } catch (_: Exception) { }
        return name to size
    }
}
