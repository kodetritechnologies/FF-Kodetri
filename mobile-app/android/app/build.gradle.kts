import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// The admin panel's build worker writes app.properties: package name, label and release signing.
val appProps = Properties().apply {
    val file = rootProject.file("app.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}
val appId: String = appProps.getProperty("applicationId") ?: "com.example.store"

android {
    namespace = "com.example.store_app"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = appId
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
        manifestPlaceholders["appLabel"] = appProps.getProperty("appLabel") ?: "Store"
    }

    signingConfigs {
        create("release") {
            val store = appProps.getProperty("storeFile")
            if (store != null) {
                storeFile = file(store)
                storePassword = appProps.getProperty("storePassword")
                keyAlias = appProps.getProperty("keyAlias")
                keyPassword = appProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            signingConfig = if (appProps.getProperty("storeFile") != null) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}

// Firebase is added only when the admin uploaded google-services.json.
if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}
