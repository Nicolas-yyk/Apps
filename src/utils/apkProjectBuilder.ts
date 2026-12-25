import JSZip from 'jszip';

export type ApkMode = 'online' | 'offline';

export interface ApkConfig {
  mode: ApkMode;
  appName: string;
  packageId: string;
  versionName: string;
  versionCode: number;
  themeColor: string;
  appUrl?: string;
  htmlContent?: string;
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
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$');
}

export function isValidAndroidPackageId(pkg: string): boolean {
  return /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(pkg.trim());
}

export function isValidAppUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function getDefaultPublishedAppUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin;
    if (origin.startsWith('https://') || origin.startsWith('http://')) {
      return origin;
    }
  }
  return 'https://ais-pre-vsmv2jagswqr43qparm2oy-411006051149.us-west2.run.app';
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

  let drewRasterIcon = false;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('icon_load_failed'));
      image.src = '/pwa-512x512.png';
    });
    ctx.drawImage(img, 0, 0, size, size);
    drewRasterIcon = true;
  } catch {
    drewRasterIcon = false;
  }

  if (!drewRasterIcon) {
    ctx.fillStyle = themeColor || '#2563EB';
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

    ctx.strokeStyle = themeColor || '#2563EB';
    ctx.lineWidth = Math.max(2, size * 0.065);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(size * 0.37, size * 0.58);
    ctx.lineTo(size * 0.46, size * 0.67);
    ctx.lineTo(size * 0.64, size * 0.49);
    ctx.stroke();
  }

  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return new Uint8Array();
  const buffer = await blob.arrayBuffer();
  return new Uint8Array(buffer);
}

function buildOfflineFallbackHtml(appName: string, themeColor: string): string {
  const safeTitle = escapeXml(appName);
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Sem conexão</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #0B1220;
      color: #F1F5F9;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .card {
      width: 100%;
      max-width: 360px;
      background: #172438;
      border: 1px solid #24354F;
      border-radius: 20px;
      padding: 28px 24px;
      text-align: center;
    }
    .badge {
      width: 56px;
      height: 56px;
      margin: 0 auto 16px;
      border-radius: 16px;
      background: ${themeColor}22;
      color: #60A5FA;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 26px;
    }
    h1 { font-size: 19px; margin-bottom: 8px; }
    p { font-size: 14px; color: #94A3B8; line-height: 1.5; margin-bottom: 22px; }
    button {
      width: 100%;
      min-height: 46px;
      border: none;
      border-radius: 12px;
      background: ${themeColor};
      color: #FFFFFF;
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">&#9888;</div>
    <h1>Sem conexão com a internet</h1>
    <p>Verifique sua rede Wi-Fi ou dados móveis e toque abaixo para abrir o ${safeTitle}.</p>
    <button onclick="if (window.AndroidBridge && window.AndroidBridge.reloadApp) { window.AndroidBridge.reloadApp(); } else { location.reload(); }">
      Tentar novamente
    </button>
  </div>
</body>
</html>
`;
}

function buildMainActivityKotlin(params: {
  pkg: string;
  mode: ApkMode;
  safeColor: string;
  appUrl: string;
}): string {
  const { pkg, mode, safeColor, appUrl } = params;
  const isOnline = mode === 'online';
  const startUrlLiteral = isOnline
    ? `"${escapeKotlinString(appUrl)}"`
    : `"file:///android_asset/index.html"`;

  let allowedHost = '';
  if (isOnline) {
    try {
      allowedHost = new URL(appUrl).hostname.toLowerCase();
    } catch {
      allowedHost = '';
    }
  }

  const onlineHelpers = isOnline
    ? `
    private val appStartUrl = ${startUrlLiteral}
    private val appHost = "${escapeKotlinString(allowedHost)}"

    private fun shouldOpenInsideWebView(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase() ?: return false
        if (scheme == "file" || scheme == "about" || scheme == "blob" || scheme == "data") {
            return true
        }
        val host = uri.host?.lowercase() ?: return false
        if (appHost.isNotEmpty() && (host == appHost || host.endsWith(".$appHost"))) {
            return true
        }
        return host.endsWith(".firebaseapp.com") ||
            host.endsWith(".web.app") ||
            host.endsWith(".googleapis.com") ||
            host.endsWith(".gstatic.com")
    }`
    : '';

  const overrideUrlBody = isOnline
    ? `val uri = request?.url ?: return false
                if (shouldOpenInsideWebView(uri)) {
                    return false
                }
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                    true
                } catch (_: Exception) {
                    false
                }`
    : `val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase() ?: return false
                if (scheme == "file" || scheme == "about") {
                    return false
                }
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                    true
                } catch (_: Exception) {
                    false
                }`;

  const errorHandler = isOnline
    ? `
            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: android.webkit.WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    view?.loadUrl("file:///android_asset/offline.html")
                }
            }`
    : '';

  const reloadBridgeMethod = isOnline
    ? `
        @JavascriptInterface
        fun reloadApp() {
            runOnUiThread {
                webView.loadUrl(appStartUrl)
            }
        }`
    : '';

  return `package ${pkg}

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.webkit.CookieManager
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
${onlineHelpers}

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
                    } catch (_: Exception) {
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

        val cookieManager = CookieManager.getInstance()
        cookieManager.setAcceptCookie(true)
        cookieManager.setAcceptThirdPartyCookies(webView, true)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = true
            javaScriptCanOpenWindowsAutomatically = true
            loadWithOverviewMode = true
            useWideViewPort = true
            cacheMode = WebSettings.LOAD_DEFAULT
            ${isOnline ? 'mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE' : ''}
        }

        webView.addJavascriptInterface(AndroidBridge(), "AndroidBridge")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                ${overrideUrlBody}
            }
${errorHandler}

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
                    type = "*/*"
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

        webView.loadUrl(${isOnline ? 'appStartUrl' : startUrlLiteral})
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
${reloadBridgeMethod}
    }
}
`;
}

export async function generateAndroidApkProjectZip(config: ApkConfig): Promise<Blob> {
  const zip = new JSZip();
  const mode: ApkMode = config.mode === 'offline' ? 'offline' : 'online';
  const pkg = config.packageId.trim();
  const pkgPath = pkg.replace(/\./g, '/');
  const safeName = config.appName.trim() || 'Agenda Técnica';
  const safeVersionName = config.versionName.trim() || '2.1.0';
  const safeVersionCode = Math.max(1, Math.floor(config.versionCode || 1));
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(config.themeColor) ? config.themeColor : '#2563EB';
  const appUrl = (config.appUrl || getDefaultPublishedAppUrl()).trim();
  const allowCleartext = mode === 'online' && appUrl.startsWith('http://');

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
    '.gitignore',
    `*.jks
*.keystore
release-keystore.jks
build/
app/build/
.gradle/
local.properties
.idea/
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

    val keystoreFile = file("../release-keystore.jks")
    val keystorePassword = System.getenv("KEYSTORE_PASSWORD")
    val keyAliasEnv = System.getenv("KEY_ALIAS")
    val keyPasswordEnv = System.getenv("KEY_PASSWORD")
    val hasReleaseSigning =
        keystoreFile.exists() &&
            !keystorePassword.isNullOrBlank() &&
            !keyAliasEnv.isNullOrBlank() &&
            !keyPasswordEnv.isNullOrBlank()

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = keystoreFile
                storePassword = keystorePassword
                keyAlias = keyAliasEnv
                keyPassword = keyPasswordEnv
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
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
    implementation("androidx.appcompat:appcompat:1.7.0")${
      mode === 'online'
        ? '\n    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.5.0")'
        : ''
    }
}
`
  );

  zip.file('app/proguard-rules.pro', '# Keep rules for release builds\n');

  let parsedScheme = 'https';
  let parsedHost = '';
  let parsedOrigin = '';
  try {
    const parsedUrl = new URL(appUrl);
    parsedScheme = parsedUrl.protocol.replace(':', '') || 'https';
    parsedHost = parsedUrl.hostname;
    parsedOrigin = parsedUrl.origin;
  } catch {
    parsedScheme = 'https';
    parsedHost = '';
    parsedOrigin = appUrl;
  }

  const assetStatementsJson = JSON.stringify([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'web',
        site: parsedOrigin || appUrl,
      },
    },
  ]);

  if (mode === 'online') {
    zip.file(
      'app/src/main/AndroidManifest.xml',
      `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <queries>
        <intent>
            <action android:name="android.support.customtabs.action.CustomTabsService" />
        </intent>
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
        <intent>
            <action android:name="android.intent.action.SENDTO" />
            <data android:scheme="mailto" />
        </intent>
    </queries>

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:usesCleartextTraffic="${allowCleartext ? 'true' : 'false'}"
        android:theme="@style/Theme.AgendaTecnica">

        <meta-data
            android:name="asset_statements"
            android:resource="@string/asset_statements" />

        <activity
            android:name="com.google.androidbrowserhelper.trusted.LauncherActivity"
            android:alwaysRetainTaskState="true"
            android:exported="true"
            android:label="@string/app_name"
            android:theme="@style/Theme.AgendaTecnica.Twa">
            <meta-data
                android:name="android.support.customtabs.trusted.DEFAULT_URL"
                android:value="@string/launch_url" />
            <meta-data
                android:name="android.support.customtabs.trusted.STATUS_BAR_COLOR"
                android:resource="@color/primary" />
            <meta-data
                android:name="android.support.customtabs.trusted.STATUS_BAR_COLOR_DARK"
                android:resource="@color/primary_dark" />
            <meta-data
                android:name="android.support.customtabs.trusted.NAVIGATION_BAR_COLOR"
                android:resource="@color/bg_dark" />
            <meta-data
                android:name="android.support.customtabs.trusted.NAVIGATION_BAR_COLOR_DARK"
                android:resource="@color/bg_dark" />
            <meta-data
                android:name="android.support.customtabs.trusted.FALLBACK_STRATEGY"
                android:value="webview" />

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
${
  parsedHost
    ? `
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data
                    android:scheme="${escapeXml(parsedScheme)}"
                    android:host="${escapeXml(parsedHost)}" />
            </intent-filter>`
    : ''
}
        </activity>

        <activity android:name="com.google.androidbrowserhelper.trusted.FocusActivity" />

        <activity
            android:name="com.google.androidbrowserhelper.trusted.WebViewFallbackActivity"
            android:configChanges="orientation|screenSize" />

        <service
            android:name="com.google.androidbrowserhelper.trusted.DelegationService"
            android:enabled="true"
            android:exported="true">
            <intent-filter>
                <action android:name="android.support.customtabs.trusted.TRUSTED_WEB_ACTIVITY_SERVICE" />
                <category android:name="android.intent.category.DEFAULT" />
            </intent-filter>
        </service>
    </application>

</manifest>
`
    );

    zip.file(
      'app/src/main/res/values/strings.xml',
      `<resources>
    <string name="app_name">${escapeXml(safeName)}</string>
    <string name="launch_url" translatable="false">${escapeXml(appUrl)}</string>
    <string name="asset_statements" translatable="false">${escapeXml(assetStatementsJson)}</string>
</resources>
`
    );

    zip.file(
      'app/src/main/res/values/colors.xml',
      `<resources>
    <color name="primary">${safeColor}</color>
    <color name="primary_dark">${safeColor}</color>
    <color name="bg_dark">#0B1220</color>
</resources>
`
    );

    zip.file(
      'app/src/main/res/values/themes.xml',
      `<resources>
    <style name="Theme.AgendaTecnica" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="android:statusBarColor">@color/primary</item>
    </style>
    <style name="Theme.AgendaTecnica.Twa" parent="@android:style/Theme.Translucent.NoTitleBar" />
</resources>
`
    );
  } else {
    zip.file(
      'app/src/main/AndroidManifest.xml',
      `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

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
        <intent>
            <action android:name="android.intent.action.SENDTO" />
            <data android:scheme="mailto" />
        </intent>
    </queries>

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:usesCleartextTraffic="${allowCleartext ? 'true' : 'false'}"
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
      buildMainActivityKotlin({
        pkg,
        mode,
        safeColor,
        appUrl,
      })
    );

    zip.file('app/src/main/assets/index.html', config.htmlContent || '');
  }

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

      - name: Verificar chave fixa de assinatura (GitHub Secrets)
        id: signing
        env:
          KEYSTORE_BASE64: \${{ secrets.KEYSTORE_BASE64 }}
          KEYSTORE_PASSWORD: \${{ secrets.KEYSTORE_PASSWORD }}
          KEY_ALIAS: \${{ secrets.KEY_ALIAS }}
          KEY_PASSWORD: \${{ secrets.KEY_PASSWORD }}
        run: |
          if [ -n "$KEYSTORE_BASE64" ] && [ -n "$KEYSTORE_PASSWORD" ] && [ -n "$KEY_ALIAS" ] && [ -n "$KEY_PASSWORD" ]; then
            printf '%s' "$KEYSTORE_BASE64" | tr -d '\\r\\n ' | base64 -d > release-keystore.jks
            echo "enabled=true" >> "$GITHUB_OUTPUT"
            echo "Chave fixa detectada: compilando app-release.apk assinado."
            echo "--- SHA-256 para assetlinks.json (opcional, remove a barra do Chrome no TWA) ---"
            keytool -list -v -keystore release-keystore.jks -alias "$KEY_ALIAS" -storepass "$KEYSTORE_PASSWORD" 2>/dev/null | grep -i "SHA256:" || true
          else
            echo "enabled=false" >> "$GITHUB_OUTPUT"
            echo "Secrets de assinatura nao configurados: compilando app-debug.apk."
          fi

      - name: Compilar APK Release (assinado com chave fixa)
        if: steps.signing.outputs.enabled == 'true'
        env:
          KEYSTORE_PASSWORD: \${{ secrets.KEYSTORE_PASSWORD }}
          KEY_ALIAS: \${{ secrets.KEY_ALIAS }}
          KEY_PASSWORD: \${{ secrets.KEY_PASSWORD }}
        run: gradle assembleRelease --no-daemon

      - name: Compilar APK Debug (fallback sem chave fixa)
        if: steps.signing.outputs.enabled != 'true'
        run: gradle assembleDebug --no-daemon

      - name: Remover chave temporaria do runner
        if: always()
        run: rm -f release-keystore.jks

      - name: Publicar APK Release assinado
        if: steps.signing.outputs.enabled == 'true'
        uses: actions/upload-artifact@v4
        with:
          name: agenda-tecnica-apk-release
          path: app/build/outputs/apk/release/app-release.apk

      - name: Publicar APK Debug
        if: steps.signing.outputs.enabled != 'true'
        uses: actions/upload-artifact@v4
        with:
          name: agenda-tecnica-apk-debug
          path: app/build/outputs/apk/debug/app-debug.apk
`
  );

  const modeSummary =
    mode === 'online'
      ? `Este pacote usa **Chrome Custom Tabs / Trusted Web Activity (TWA)** apontando para ${appUrl}. Assim o **login com o Google funciona com 1 toque** usando a sessão real do Chrome, além de notificações, PWA e atualizações automáticas pelo botão dentro do app. Para esconder completamente a barra superior do Chrome (modo tela cheia TWA), copie a linha \`SHA256:\` exibida no log do GitHub Actions e configure as variáveis \`ANDROID_SHA256_FINGERPRINTS\` e \`ANDROID_PACKAGE_ID\` no servidor (servido automaticamente em \`/.well-known/assetlinks.json\`).`
      : `Este pacote contém o arquivo HTML embutido em \`app/src/main/assets/index.html\`, suporte a \`localStorage\`, Backup/Restauração de JSON nativo, links externos para WhatsApp e Google Maps e ícones em 5 densidades.`;

  zip.file(
    'README.md',
    `# ${safeName} — Projeto Android (APK)

Modo selecionado: **${mode === 'online' ? 'Online (atualização automática)' : 'HTML Offline embutido'}**
Versão inicial: **v${safeVersionName} (build ${safeVersionCode})**
Pacote Android: \`${pkg}\`

${modeSummary}

## Chave fixa de assinatura (para atualizar o APK por cima sem desinstalar)
No **Termux**, execute uma única vez:
\`\`\`bash
pkg install openssl-tool -y
openssl req -x509 -newkey rsa:2048 -keyout key.pem -out cert.pem -days 10000 -nodes -subj "/CN=Agenda Tecnica"
openssl pkcs12 -export -in cert.pem -inkey key.pem -out agenda-tecnica-release.jks -name agenda-tecnica
base64 -w 0 agenda-tecnica-release.jks > agenda-tecnica-base64.txt
\`\`\`
Depois, no repositório do GitHub, vá em **Settings > Secrets and variables > Actions > New repository secret** e crie os 4 secrets abaixo:
- \`KEYSTORE_BASE64\`: conteúdo completo do arquivo \`agenda-tecnica-base64.txt\`
- \`KEYSTORE_PASSWORD\`: senha definida para o arquivo \`.jks\`
- \`KEY_ALIAS\`: \`agenda-tecnica\`
- \`KEY_PASSWORD\`: senha da chave (pode ser igual à do \`.jks\`)

> **Importante:** Nunca suba o arquivo \`.jks\` nem o \`.txt\` para o repositório público. Guarde ambos em um backup privado seguro.

## Opção 1: Gerar o .apk na nuvem (GitHub Actions — sem instalar nada no PC)
1. Crie um repositório no GitHub e envie todos os arquivos deste ZIP.
2. (Opcional recomendado) Configure os 4 secrets acima para gerar o \`app-release.apk\` assinado com sua chave fixa.
3. Abra a aba **Actions** do repositório.
4. Execute o workflow **Gerar APK Android** (ou aguarde o término automático após o envio).
5. Baixe o artefato **agenda-tecnica-apk-release** (ou **agenda-tecnica-apk-debug** se ainda não configurou os secrets).
6. Envie o \`.apk\` para o celular Android e toque para instalar.

## Opção 2: Gerar o .apk no Android Studio
1. Abra esta pasta no **Android Studio**.
2. Aguarde a sincronização do Gradle.
3. Clique em **Build > Build Bundle(s) / APK(s) > Build APK(s)** (ou **Generate Signed Bundle / APK** usando seu \`.jks\`).
`
  );

  return zip.generateAsync({ type: 'blob' });
}
