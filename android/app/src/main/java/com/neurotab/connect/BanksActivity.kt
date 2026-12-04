package com.neurotab.connect

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.graphics.drawable.toBitmap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

data class AppRow(val pkg: String, val label: String, val icon: ImageBitmap?, val likely: Boolean)

/**
 * Escolha dos apps de banco: os que parecem bancos vêm primeiro e marcados na primeira vez.
 * Com mode = "notif" (0.9.7.2): os apps cujas notificações vão para o computador (os de mensagem vêm primeiro).
 */
class BanksActivity : ComponentActivity() {
    private lateinit var p: Prefs
    private val notif by lazy { intent.getStringExtra("mode") == "notif" }
    private var chosenPref: Set<String>?
        get() = if (notif) p.notifApps else p.banks
        set(v) { if (notif) p.notifApps = v else p.banks = v }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        p = Prefs(this)
        setContent { ConnectTheme { Screen() } }
    }

    private fun loadApps(): List<AppRow> {
        val pm = packageManager
        return pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
            .map { it.activityInfo.packageName to it }
            .filter { it.first != packageName }
            .distinctBy { it.first }
            .map { (pkg, ri) ->
                val label = ri.loadLabel(pm).toString()
                val icon = try { ri.loadIcon(pm).toBitmap(96, 96).asImageBitmap() } catch (_: Exception) { null }
                AppRow(pkg, label, icon, if (notif) Mirror.likely(pkg) else Banks.likely(pkg, label))
            }
            .sortedWith(compareBy({ !it.likely }, { it.label.lowercase() }))
    }

    @OptIn(ExperimentalMaterial3Api::class)
    @Composable
    private fun Screen() {
        val apps by produceState<List<AppRow>?>(null) { value = withContext(Dispatchers.IO) { loadApps() } }
        var chosen by remember { mutableStateOf(chosenPref) }
        var query by remember { mutableStateOf("") }
        val list = apps
        LaunchedEffect(list) {
            if (list != null && chosen == null) {
                chosen = list.filter { it.likely }.map { it.pkg }.toSet()
                chosenPref = chosen
            }
        }
        fun toggle(pkg: String) {
            val cur = chosen ?: emptySet()
            chosen = if (pkg in cur) cur - pkg else cur + pkg
            chosenPref = chosen
        }
        Scaffold(
            topBar = {
                TopAppBar(
                    title = { Text(if (notif) "Apps no computador" else "Apps de banco") },
                    navigationIcon = { IconButton(onClick = { finish() }) { Icon(Icons.AutoMirrored.Rounded.ArrowBack, "Voltar") } },
                )
            },
        ) { pad ->
            if (list == null) {
                Box(Modifier.fillMaxSize().padding(pad), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                return@Scaffold
            }
            val q = query.trim().lowercase()
            val shown = list.filter { q.isEmpty() || it.label.lowercase().contains(q) }
            LazyColumn(contentPadding = PaddingValues(bottom = 24.dp), modifier = Modifier.padding(pad)) {
                item {
                    Text(
                        if (notif) "Marque os apps cujas notificações devem aparecer na NeuroTab do computador. As dos outros apps não saem do celular. Códigos e senhas ficam escondidos."
                        else "Marque os apps cujas notificações de compras, Pix e transferências devem ir para as Finanças. As notificações dos outros apps não saem do celular.",
                        style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp),
                    )
                    OutlinedTextField(
                        query, { query = it }, placeholder = { Text("Buscar app") }, singleLine = true,
                        leadingIcon = { Icon(Icons.Rounded.Search, null) }, shape = RoundedCornerShape(28.dp),
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
                    )
                }
                val groups = listOf((if (notif) "Mensagens e e-mail" else "Parecem bancos") to shown.filter { it.likely }, "Outros apps" to shown.filter { !it.likely })
                for ((title, rows) in groups) {
                    if (rows.isEmpty()) continue
                    item(key = "h-$title") {
                        Text(title, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.padding(start = 20.dp, top = 16.dp, bottom = 4.dp))
                    }
                    items(rows, key = { it.pkg }) { app -> AppItem(app, app.pkg in (chosen ?: emptySet())) { toggle(app.pkg) } }
                }
            }
        }
    }

    @Composable
    private fun AppItem(app: AppRow, checked: Boolean, onToggle: () -> Unit) {
        Row(
            Modifier.fillMaxWidth().clickable(onClick = onToggle).padding(horizontal = 20.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (app.icon != null) Image(app.icon, null, Modifier.size(40.dp).clip(RoundedCornerShape(10.dp)))
            else Spacer(Modifier.size(40.dp))
            Spacer(Modifier.width(16.dp))
            Text(app.label, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
            Checkbox(checked = checked, onCheckedChange = { onToggle() })
        }
    }
}
