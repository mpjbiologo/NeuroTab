package com.neurotab.connect

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp

/** Cores da NeuroTab (roxo) quando o Android não tem cores dinâmicas; no Android 12+ segue o papel de parede. */
private val Light = lightColorScheme(
    primary = Color(0xFF5B3FD9), onPrimary = Color.White,
    primaryContainer = Color(0xFFE6DEFF), onPrimaryContainer = Color(0xFF1B0063),
    secondary = Color(0xFF2D6AA8), secondaryContainer = Color(0xFFD3E4FF),
    tertiary = Color(0xFF2E9D5B), tertiaryContainer = Color(0xFFC9F0D5),
    background = Color(0xFFFFFBFF), surface = Color(0xFFFFFBFF),
    surfaceContainer = Color(0xFFF3EFFA), surfaceContainerHigh = Color(0xFFEDE8F6),
)
private val Dark = darkColorScheme(
    primary = Color(0xFFCABEFF), onPrimary = Color(0xFF2E0E9E),
    primaryContainer = Color(0xFF4426BF), onPrimaryContainer = Color(0xFFE6DEFF),
    secondary = Color(0xFFA2C9FF), secondaryContainer = Color(0xFF0A4A80),
    tertiary = Color(0xFF8FD7A8), tertiaryContainer = Color(0xFF0E5130),
    background = Color(0xFF141218), surface = Color(0xFF141218),
    surfaceContainer = Color(0xFF211F26), surfaceContainerHigh = Color(0xFF2B2930),
)

@Composable
fun ConnectTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val ctx = LocalContext.current
    val colors = when {
        Build.VERSION.SDK_INT >= 31 -> if (dark) dynamicDarkColorScheme(ctx) else dynamicLightColorScheme(ctx)
        dark -> Dark
        else -> Light
    }
    MaterialTheme(
        colorScheme = colors,
        shapes = Shapes(small = RoundedCornerShape(12.dp), medium = RoundedCornerShape(20.dp), large = RoundedCornerShape(28.dp)),
        content = content,
    )
}
