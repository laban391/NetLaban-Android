package com.netlaban.app

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.CompoundButton
import android.widget.LinearLayout
import android.widget.Switch
import android.widget.TextView
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream

class MainActivity : Activity() {

    private lateinit var webView: WebView
    private var shieldsEnabled = true

    private val blockedHosts = listOf(
        "doubleclick.net",
        "googlesyndication.com",
        "googleadservices.com",
        "adservice.google.com",
        "adnxs.com",
        "adsrvr.org",
        "taboola.com",
        "outbrain.com",
        "popads.net",
        "popcash.net",
        "exoclick.com",
        "adsterra.com",
        "propellerads.com",
        "trafficjunky.net"
    )

    private val appHost = "appassets.androidplatform.net"
    private val liveHost = "laban391.github.io"
    private var usingLocalFallback = false

    private val assetLoader by lazy {
        WebViewAssetLoader.Builder()
            .addPathHandler(
                "/assets/",
                WebViewAssetLoader.AssetsPathHandler(this)
            )
            .build()
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.statusBarColor = Color.rgb(8, 10, 24)
        window.navigationBarColor = Color.rgb(8, 10, 24)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.rgb(8, 10, 24))
        }

        val top = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(16, 10, 16, 10)
            setBackgroundColor(Color.rgb(14, 18, 38))
        }

        val brand = TextView(this).apply {
            text = "NETLABAN"
            textSize = 16f
            setTextColor(Color.WHITE)
            letterSpacing = 0.12f
        }

        val shieldSwitch = Switch(this).apply {
            text = "Shields"
            textSize = 13f
            setTextColor(Color.WHITE)
            isChecked = shieldsEnabled

            setOnCheckedChangeListener {
                _: CompoundButton, checked: Boolean ->
                shieldsEnabled = checked
                webView.reload()
            }
        }

        top.addView(
            brand,
            LinearLayout.LayoutParams(
                0,
                LinearLayout.LayoutParams.WRAP_CONTENT,
                1f
            )
        )
        top.addView(shieldSwitch)

        root.addView(
            top,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        webView = WebView(this)

        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.mediaPlaybackRequiresUserGesture = false
        webView.settings.javaScriptCanOpenWindowsAutomatically = false
        webView.settings.setSupportMultipleWindows(false)
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = false

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance()
            .setAcceptThirdPartyCookies(webView, true)

        webView.webChromeClient = WebChromeClient()

        webView.webViewClient = object : WebViewClient() {

            // Keep third-party ad landing pages from replacing the NetLaban
            // app shell. Embedded player/ad frames remain allowed to load.
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val target = request?.url ?: return false
                if (!request.isForMainFrame) return false

                // Only the bundled shell and our live GitHub Pages site may
                // replace the top-level page. Third-party player/ad content
                // stays embedded inside its iframe.
                val host = target.host ?: return true
                return !(host.equals(appHost, ignoreCase = true) ||
                    host.equals(liveHost, ignoreCase = true))
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: android.webkit.WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true &&
                    !usingLocalFallback &&
                    request.url.host.equals(liveHost, ignoreCase = true)
                ) {
                    usingLocalFallback = true
                    webView.loadUrl(
                        "https://appassets.androidplatform.net/assets/netlaban/index.html"
                    )
                }
            }

            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                val url = request?.url ?: return null
                val host = url.host ?: ""

                if (shieldsEnabled && isBlockedHost(host)) {
                    return WebResourceResponse(
                        "text/plain",
                        "utf-8",
                        204,
                        "Blocked",
                        emptyMap(),
                        ByteArrayInputStream(ByteArray(0))
                    )
                }

                return assetLoader.shouldInterceptRequest(url)
            }
        }

        root.addView(
            webView,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        )

        setContentView(root)

        // Android 13+ uses the predictive Back dispatcher. Registering here
        // ensures the app's player-aware handler receives the system Back press.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT
            ) {
                handleBackPress()
            }
        }

        // Load the live GitHub Pages build so web changes reach installed apps
        // after the Pages workflow deploys. If the site is unreachable, use the
        // bundled assets so the app can still open offline.
        webView.settings.cacheMode = android.webkit.WebSettings.LOAD_NO_CACHE
        webView.loadUrl("https://laban391.github.io/NetLaban-Android/")
    }

    private fun isBlockedHost(host: String): Boolean {
        val normalized = host.lowercase()
        return blockedHosts.any { blockedHost ->
            normalized == blockedHost ||
                normalized.endsWith(".$blockedHost")
        }
    }

    private fun handleBackPress() {
        if (!::webView.isInitialized) {
            finish()
            return
        }

        // Ask the web app first. While a NexStream movie is active it returns
        // true, keeping the movie page and iframe in place after Android Back.
        webView.evaluateJavascript(
            "window.netlabanHandleAndroidBack ? window.netlabanHandleAndroidBack() : false"
        ) { result ->
            if (isFinishing || isDestroyed) return@evaluateJavascript

            if (result == "true") {
                return@evaluateJavascript
            }

            if (webView.canGoBack()) {
                webView.goBack()
            } else {
                finish()
            }
        }
    }

    @Deprecated("Deprecated in Android API")
    override fun onBackPressed() {
        // Android 12 and earlier use this callback. Android 13+ is handled by
        // OnBackInvokedDispatcher above.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            handleBackPress()
        } else {
            super.onBackPressed()
        }
    }
}
