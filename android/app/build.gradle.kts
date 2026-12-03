import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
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
        release {
            isMinifyEnabled = false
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
    lint {
        abortOnError = false
    }
}

dependencies {
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
