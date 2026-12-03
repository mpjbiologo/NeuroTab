package com.neurotab.connect

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.ScrollView

/** Lista os apps instalados; os de banco vêm primeiro e marcados na primeira vez. */
class BanksActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val p = Prefs(this)
        val pm = packageManager
        val apps = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
            .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }
            .filter { it.first != packageName }
            .distinctBy { it.first }
            .sortedWith(compareBy({ !Banks.likely(it.first, it.second) }, { it.second.lowercase() }))
        val chosen = (p.banks ?: apps.filter { Banks.likely(it.first, it.second) }.map { it.first }.toSet()).toMutableSet()
        p.banks = chosen
        val col = column()
        col.addView(heading("Apps de banco"))
        col.addView(para("Marque os apps cujas notificações de compras, Pix e transferências devem ir para as Finanças. As notificações dos outros apps não saem do celular.", small = true))
        for ((pkg, label) in apps) {
            col.addView(CheckBox(this).apply {
                text = label
                isChecked = pkg in chosen
                setOnCheckedChangeListener { _, on -> if (on) chosen.add(pkg) else chosen.remove(pkg); p.banks = chosen.toSet() }
            })
        }
        setContentView(ScrollView(this).apply { addView(col, LinearLayout.LayoutParams(-1, -2)) })
    }
}
