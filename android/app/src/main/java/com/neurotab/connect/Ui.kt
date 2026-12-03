package com.neurotab.connect

import android.app.Activity
import android.graphics.Typeface
import android.util.TypedValue
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/** Telas simples montadas em código (sem bibliotecas de interface, o APK fica pequeno). */
fun Activity.dp(v: Int): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

fun Activity.column(): LinearLayout = LinearLayout(this).apply {
    orientation = LinearLayout.VERTICAL
    setPadding(dp(20), dp(16), dp(20), dp(24))
}

/** Rolagem que respeita a barra de status e a de navegação (no Android 15+ o app desenha atrás delas). */
fun Activity.screen(content: View): android.widget.ScrollView = android.widget.ScrollView(this).apply {
    fitsSystemWindows = true
    clipToPadding = false
    addView(content, LinearLayout.LayoutParams(-1, -2))
}

fun Activity.heading(text: String): TextView = TextView(this).apply {
    this.text = text
    setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
    setTypeface(typeface, Typeface.BOLD)
    setPadding(0, dp(18), 0, dp(6))
}

fun Activity.para(text: String, small: Boolean = false): TextView = TextView(this).apply {
    this.text = text
    setTextSize(TypedValue.COMPLEX_UNIT_SP, if (small) 13f else 15f)
    setPadding(0, dp(4), 0, dp(4))
    if (small) alpha = 0.75f
}

fun Activity.button(text: String, onClick: (View) -> Unit): Button = Button(this).apply {
    this.text = text
    isAllCaps = false
    setOnClickListener(onClick)
}
