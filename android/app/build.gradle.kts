import java.util.Properties

// App de la tienda para la Play Store: abre https://www.anita-new-style.xyz a pantalla completa
// en Chrome (Trusted Web Activity). Todo lo que se ve es la página; no hay código propio aquí.

val firma = Properties().apply {
    val archivo = rootProject.file("firma/firma.properties")
    if (archivo.exists()) archivo.inputStream().use { load(it) }
}

plugins {
    id("com.android.application")
}

android {
    namespace = "xyz.anitanewstyle.tienda"
    compileSdk = 36

    defaultConfig {
        applicationId = "xyz.anitanewstyle.tienda"
        minSdk = 24
        targetSdk = 36
        // Subir versionCode en 1 cada vez que se publique una versión nueva en la Play Store.
        versionCode = 2
        versionName = "1.0.1"
    }

    signingConfigs {
        create("subida") {
            if (firma.isNotEmpty()) {
                storeFile = rootProject.file("firma/" + firma.getProperty("archivo"))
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
