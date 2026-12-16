import java.util.Properties

// App del panel admin para la tablet o el celular de las ventas presenciales: abre
// https://admin.anita-new-style.xyz a pantalla completa en Chrome (Trusted Web Activity).
// No va a la Play Store: se instala con el APK de GitHub → Releases → «App Panel».
// Se firma con la misma llave que la app de la tienda (android/firma, nunca en el repositorio).

val firma = Properties().apply {
    val archivo = rootProject.file("../android/firma/firma.properties")
    if (archivo.exists()) archivo.inputStream().use { load(it) }
}

plugins {
    id("com.android.application")
}

android {
    namespace = "xyz.anitanewstyle.panel"
    compileSdk = 36

    defaultConfig {
        applicationId = "xyz.anitanewstyle.panel"
        minSdk = 24
        targetSdk = 36
        // Subir los dos al cambiar algo de esta carpeta, para que la tablet acepte la actualización.
        versionCode = 1
        versionName = "1.0.0"
    }

    signingConfigs {
        create("subida") {
            if (firma.isNotEmpty()) {
                storeFile = rootProject.file("../android/firma/" + firma.getProperty("archivo"))
                storePassword = firma.getProperty("clave")
                keyAlias = firma.getProperty("alias")
                keyPassword = firma.getProperty("clave")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (firma.isNotEmpty()) signingConfig = signingConfigs.getByName("subida")
        }
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.8.0")
}
