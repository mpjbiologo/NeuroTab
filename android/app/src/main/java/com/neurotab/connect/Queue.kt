package com.neurotab.connect

import android.content.Context
import org.json.JSONObject
import java.io.File
import java.util.UUID

/**
 * Fila do que ainda não chegou ao computador (fora de casa, computador desligado, cofre bloqueado).
 * Cada item é um arquivo JSON; arquivos compartilhados ficam copiados em queue/files até serem enviados.
 */
class Queue(ctx: Context) {
    private val dir = File(ctx.applicationContext.filesDir, "queue").apply { mkdirs() }
    val filesDir = File(dir, "files").apply { mkdirs() }

    @Synchronized
    fun add(item: JSONObject) {
        val name = "${System.currentTimeMillis()}-${UUID.randomUUID().toString().take(8)}.json"
        File(dir, name).writeText(item.toString())
        trim()
    }

    @Synchronized
    fun list(): List<Pair<File, JSONObject>> = (dir.listFiles { f -> f.isFile && f.name.endsWith(".json") } ?: emptyArray())
        .sortedBy { it.name }
        .mapNotNull { f -> try { f to JSONObject(f.readText()) } catch (_: Exception) { f.delete(); null } }

    @Synchronized
    fun remove(f: File, item: JSONObject? = null) {
        item?.optString("path")?.takeIf { it.isNotEmpty() }?.let { File(it).delete() }
        f.delete()
    }

    fun count(): Int = dir.listFiles { f -> f.isFile && f.name.endsWith(".json") }?.size ?: 0

    /** Até 2000 itens; gastos com mais de 30 dias saem (a NeuroTab não lançaria algo tão antigo sem você ver). */
    private fun trim() {
        val now = System.currentTimeMillis()
        val all = list()
        all.filter { (_, j) -> j.optString("type") == "fin" && now - j.optLong("at", now) > 30L * 86_400_000 }.forEach { (f, j) -> remove(f, j) }
        val rest = list()
        if (rest.size > 2000) rest.take(rest.size - 2000).forEach { (f, j) -> remove(f, j) }
    }
}
