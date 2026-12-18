import JSZip from 'jszip';

export interface ApkConfig {
  appName: string;
  packageId: string;
  versionName: string;
  versionCode: number;
  themeColor: string;
  htmlContent: string;
}

const MIPMAP_DENSITIES: ReadonlyArray<{ folder: string; size: number }> = [
  { folder: 'mipmap-mdpi', size: 48 },
  { folder: 'mipmap-hdpi', size: 72 },
  { folder: 'mipmap-xhdpi', size: 96 },
  { folder: 'mipmap-xxhdpi', size: 144 },
  { folder: 'mipmap-xxxhdpi', size: 192 },
];

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeKotlinString(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

async function renderLauncherIconBlob(
  size: number,
  themeColor: string,
  round: boolean
): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return new Uint8Array();
  }

  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  if (round) {
    ctx.arc(size / 2, size / 2, size * 0.48, 0, Math.PI * 2);
  } else {
    const r = size * 0.22;
    const pad = size * 0.04;
    const w = size - pad * 2;
    ctx.roundRect(pad, pad, w, w, r);
  }
  ctx.clip();

  ctx.fillStyle = themeColor || '#1f5fd6';
  ctx.fillRect(0, 0, size, size);

  const cardW = size * 0.52;
  const cardH = size * 0.48;
  const cardX = (size - cardW) / 2;
  const cardY = size * 0.3;
  const cardR = size * 0.07;

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, cardR);
  ctx.fill();

  ctx.fillStyle = '#dbeafe';
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH * 0.28, [cardR, cardR, 0, 0]);
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, size * 0.055);
  ctx.lineCap = 'round';
  const pinY1 = size * 0.23;
  const pinY2 = size * 0.34;
  ctx.beginPath();
  ctx.moveTo(size * 0.38, pinY1);
  ctx.lineTo(size * 0.38, pinY2);
  ctx.moveTo(size * 0.62, pinY1);
  ctx.lineTo(size * 0.62, pinY2);
  ctx.stroke();

  ctx.strokeStyle = themeColor || '#1f5fd6';
  ctx.lineWidth = Math.max(2, size * 0.065);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.37, size * 0.58);
  ctx.lineTo(size * 0.46, size * 0.67);
  ctx.lineTo(size * 0.64, size * 0.49);
  ctx.stroke();

  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return new Uint8Array();
  const buffer = await blob.arrayBuffer();
  return new Uint8Array(buffer);
}

export function isValidAndroidPackageId(pkg: string): boolean {
  return /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(pkg.trim());
}

export async function generateAndroidApkProjectZip(config: ApkConfig): Promise<Blob> {
  const zip = new JSZip();
  const pkg = config.packageId.trim();
  const pkgPath = pkg.replace(/\./g, '/');
  const safeName = config.appName.trim() || 'Agenda Técnica';
  const safeVersionName = config.versionName.trim() || '1.0.0';
  const safeVersionCode = Math.max(1, Math.floor(config.versionCode || 1));
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(config.themeColor) ? config.themeColor : '#1f5fd6';

  zip.file(
    'settings.gradle.kts',
    `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "${escapeKotlinString(safeName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AgendaTecnica')}"
include(":app")
`
  );

  zip.file(
    'build.gradle.kts',
    `plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
}
`
  );

  zip.file(
    'gradle.properties',
    `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`
  );

  zip.file(
    'gradle/wrapper/gradle-wrapper.properties',
    `distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-8.7-bin.zip
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`
  );

  zip.file(
    'app/build.gradle.kts',
    `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "${pkg}"
    compileSdk = 34

    defaultConfig {
        applicationId = "${pkg}"
        minSdk = 24
        targetSdk = 34
        versionCode = ${safeVersionCode}
        versionName = "${escapeKotlinString(safeVersionName)}"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
}
`
  );

  zip.file('app/proguard-rules.pro', '# Keep rules for release builds\n');

  zip.file(
    'app/src/main/AndroidManifest.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />

    <queries>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="https" />
        </intent>
        <intent>
            <action android:name="android.intent.action.DIAL" />
            <data android:scheme="tel" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="geo" />
        </intent>
    </queries>

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.AgendaTecnica">
        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>

</manifest>
`
  );

  zip.file(
    'app/src/main/res/values/strings.xml',
    `<resources>
    <string name="app_name">${escapeXml(safeName)}</string>
</resources>
`
  );

  zip.file(
    'app/src/main/res/values/colors.xml',
    `<resources>
    <color name="primary">${safeColor}</color>
    <color name="primary_dark">${safeColor}</color>
</resources>
`
  );

  zip.file(
    'app/src/main/res/values/themes.xml',
    `<resources>
    <style name="Theme.AgendaTecnica" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="android:statusBarColor">@color/primary</item>
    </style>
</resources>
`
  );

  zip.file(
    `app/src/main/kotlin/${pkgPath}/MainActivity.kt`,
    `package ${pkg}

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import java.nio.charset.StandardCharsets

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var pendingBackupContent: String? = null

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = fileUploadCallback
            fileUploadCallback = null
            if (callback == null) return@registerForActivityResult
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            callback.onReceiveValue(uris)
        }

    private val createBackupLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val content = pendingBackupContent
            pendingBackupContent = null
            if (result.resultCode == Activity.RESULT_OK && content != null) {
                result.data?.data?.let { uri ->
                    try {
                        contentResolver.openOutputStream(uri)?.use { stream ->
                            stream.write(content.toByteArray(StandardCharsets.UTF_8))
                        }
                        Toast.makeText(this, "Backup salvo com sucesso.", Toast.LENGTH_SHORT).show()
                    } catch (e: Exception) {
                        Toast.makeText(this, "Não foi possível salvar o backup.", Toast.LENGTH_SHORT).show()
                    }
                }
            }
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.statusBarColor = Color.parseColor("${safeColor}")

        webView = WebView(this)
        setContentView(webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = true
            cacheMode = WebSettings.LOAD_DEFAULT
        }

        webView.addJavascriptInterface(AndroidBridge(), "AndroidBridge")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase() ?: return false
                if (scheme == "file" || scheme == "about") {
                    return false
                }
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                    true
                } catch (_: Exception) {
                    false
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                val bridgeScript = """
                    (function() {
                      if (window.__androidBlobHooked) return;
                      window.__androidBlobHooked = true;
                      const origClick = HTMLAnchorElement.prototype.click;
                      HTMLAnchorElement.prototype.click = function() {
                        if (this.href && this.href.startsWith('blob:') && this.download && window.AndroidBridge) {
                          const filename = this.download;
                          fetch(this.href)
                            .then(function(r) { return r.text(); })
                            .then(function(text) { window.AndroidBridge.saveBackupFile(filename, text); })
                            .catch(function() {});
                          return;
                        }
                        return origClick.apply(this, arguments);
                      };
                    })();
                """.trimIndent()
                view?.evaluateJavascript(bridgeScript, null)
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileUploadCallback?.onReceiveValue(null)
                fileUploadCallback = filePathCallback
                val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "application/json"
                }
                return try {
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    fileUploadCallback = null
                    false
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        webView.loadUrl("file:///android_asset/index.html")
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun saveBackupFile(filename: String, content: String) {
            runOnUiThread {
                pendingBackupContent = content
                val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "application/json"
                    putExtra(Intent.EXTRA_TITLE, filename)
                }
                try {
                    createBackupLauncher.launch(intent)
                } catch (_: Exception) {
                    pendingBackupContent = null
                    Toast.makeText(
                        this@MainActivity,
                        "Não foi possível abrir o gerenciador de arquivos.",
                        Toast.LENGTH_SHORT
                    ).show()
                }
            }
        }
    }
}
`
  );

  zip.file('app/src/main/assets/index.html', config.htmlContent);

  for (const density of MIPMAP_DENSITIES) {
    const squareBytes = await renderLauncherIconBlob(density.size, safeColor, false);
    const roundBytes = await renderLauncherIconBlob(density.size, safeColor, true);
    zip.file(`app/src/main/res/${density.folder}/ic_launcher.png`, squareBytes);
    zip.file(`app/src/main/res/${density.folder}/ic_launcher_round.png`, roundBytes);
  }

  zip.file(
    '.github/workflows/build-apk.yml',
    `name: Gerar APK Android

on:
  workflow_dispatch:
  push:
    branches: [ main, master ]

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Baixar código
        uses: actions/checkout@v4

      - name: Configurar Java 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17

      - name: Configurar Gradle
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: 8.7

      - name: Compilar APK de Debug
        run: gradle assembleDebug --no-daemon

      - name: Publicar arquivo APK
        uses: actions/upload-artifact@v4
        with:
          name: agenda-tecnica-apk
          path: app/build/outputs/apk/debug/app-debug.apk
`
  );

  zip.file(
    'README.md',
    `# ${safeName} — Projeto Android (APK)

Este pacote contém o projeto Android completo com o arquivo HTML embutido em \`app/src/main/assets/index.html\`, suporte a \`localStorage\`, Backup/Restauração de JSON nativo, links externos para WhatsApp e Google Maps e ícones em todas as resoluções.

## Opção 1: Gerar o .apk na nuvem (sem instalar nada no PC)
1. Crie um repositório no GitHub e envie todos os arquivos deste ZIP.
2. Abra a aba **Actions** do repositório no GitHub.
3. Execute o workflow **Gerar APK Android** (ou aguarde o push terminar).
4. Ao finalizar, baixe o artefato **agenda-tecnica-apk** contendo o arquivo \`app-debug.apk\`.
5. Envie o \`app-debug.apk\` para o celular Android e toque para instalar.

## Opção 2: Gerar o .apk no Android Studio
1. Abra esta pasta no **Android Studio**.
2. Aguarde a sincronização do Gradle.
3. No menu superior, clique em **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
4. O arquivo gerado estará em \`app/build/outputs/apk/debug/app-debug.apk\`.
`
  );

  return zip.generateAsync({ type: 'blob' });
}
