import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// A versão vem do manifest.json da extensão: 0.9.6 → versionName "0.9.6", versionCode 90600.
@Suppress("UNCHECKED_CAST")
val ext = JsonSlurper().parse(rootProject.file("../manifest.json")) as Map<String, Any>
val ver = ext["version"] as String
val code = ver.split(".").map { it.toInt() }.let { p -> (p.getOrElse(0) { 0 } * 1_000_000) + (p.getOrElse(1) { 0 } * 10_000) + (p.getOrElse(2) { 0 } * 100) + p.getOrElse(3) { 0 } }

android {
    namespace = "com.neurotab.connect"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.neurotab.connect"
        minSdk = 26
        targetSdk = 36 // exigido pela Play Store para apps novos desde 31/08/2026
        versionCode = code
        versionName = ver
        manifestPlaceholders["testExported"] = "false"
    }

    // Assinatura: no CI, a chave vem dos segredos do repositório (NT_KEYSTORE em base64, senha e alias).
    // Sem os segredos (build local), o release sai assinado com a chave de debug.
    val ks = System.getenv("NT_KEYSTORE_PATH")
    signingConfigs {
        if (ks != null && file(ks).exists()) {
            create("release") {
                storeFile = file(ks)
                storePassword = System.getenv("NT_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("NT_KEY_ALIAS")
                keyPassword = System.getenv("NT_KEY_PASSWORD") ?: System.getenv("NT_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        debug {
            manifestPlaceholders["testExported"] = "true"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
    }
    lint {
        abortOnError = false
    }
}

dependencies {
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    // Interface em Material 3 (Jetpack Compose)
    implementation(platform("androidx.compose:compose-bom:2025.06.01"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.biometric:biometric:1.1.0") // 0.9.7.9: digital/rosto/PIN para a senha do cofre
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.1")
    // Leitor de QR do Google Play services: abre a câmera sem o app precisar da permissão de câmera
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
