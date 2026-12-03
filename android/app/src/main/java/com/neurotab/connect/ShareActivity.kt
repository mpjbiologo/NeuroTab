package com.neurotab.connect

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.widget.Toast
import org.json.JSONObject
import java.io.File
import java.util.UUID

/** Compartilhar → NeuroTab: textos e links vão para o cérebro ou a área de transferência; arquivos para a pasta do celular. */
class ShareActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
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
        val opts = arrayOf("🧠 Meu cérebro (nota ou link)", "📋 Área de transferência")
        AlertDialog.Builder(this, android.R.style.Theme_Material_Light_Dialog_Alert)
            .setTitle("Enviar para a NeuroTab")
            .setItems(opts) { _, w -> enqueue(JSONObject().put("type", "text").put("text", text.take(100_000)).put("dest", if (w == 0) "brain" else ""), "Enviando para a NeuroTab…") }
            .setOnCancelListener { finish() }
            .show()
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
