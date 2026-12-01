package com.netlaban.app

import android.annotation.SuppressLint
import android.app.Activity
import android.app.PictureInPictureParams
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.util.Rational
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.CompoundButton
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.Switch
import android.widget.TextView
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream
import java.util.Locale

class MainActivity : Activity() {

    private lateinit var webView: WebView
    private lateinit var rootLayout: LinearLayout
    private lateinit var topBar: LinearLayout
    private lateinit var tapTestStatus: TextView
    private var shieldsEnabled = true
    @Volatile private var pipEligible = false
    private var customFullscreenView: View? = null
    private var customFullscreenCallback: WebChromeClient.CustomViewCallback? = null
    private var previousOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    private var customPreviousOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    private var playerFullscreenActive = false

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

    private inner class NetLabanBridge {
        @JavascriptInterface
        fun setPipEligible(active: Boolean) {
            pipEligible = active
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                runOnUiThread { updatePipParams() }
            }
        }

        @JavascriptInterface
        fun setPlayerFullscreen(active: Boolean) {
            runOnUiThread { setNativePlayerFullscreen(active) }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.statusBarColor = Color.rgb(8, 10, 24)
        window.navigationBarColor = Color.rgb(8, 10, 24)

        rootLayout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.rgb(8, 10, 24))
        }

        topBar = LinearLayout(this).apply {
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
            setOnCheckedChangeListener { _: CompoundButton, checked: Boolean ->
                shieldsEnabled = checked
                webView.reload()
            }
        }

        topBar.addView(
            brand,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        )
        topBar.addView(shieldSwitch)
        rootLayout.addView(
            topBar,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        // Temporary, visible diagnostic strip. It records where the user taps
        // while allowing the original touch to continue to the provider player.
        tapTestStatus = TextView(this).apply {
            text = "TAP TEST · Tap the BLUE button, then PURPLE. Touches are only recorded."
            textSize = 11f
            setTextColor(Color.rgb(224, 231, 255))
            setBackgroundColor(Color.rgb(30, 39, 76))
            setPadding(12, 9, 12, 9)
            isClickable = true
            setOnClickListener {
                text = "TAP TEST · Cleared. Tap BLUE, then PURPLE in the player."
            }
        }
        rootLayout.addView(
            tapTestStatus,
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
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            webView.settings.safeBrowsingEnabled = true
        }
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = false

        // Observe touch-up coordinates for calibration only. Returning false is
        // essential: the user's tap still goes to the embedded player normally.
        webView.setOnTouchListener { view, event ->
            if (event.action == MotionEvent.ACTION_UP) {
                val width = view.width.coerceAtLeast(1)
                val height = view.height.coerceAtLeast(1)
                val xPercent = event.x / width * 100f
                val yPercent = event.y / height * 100f
                tapTestStatus.text = String.format(
                    Locale.US,
                    "TAP TEST · Last tap: %.1f%% across, %.1f%% down. Tap BLUE first, then PURPLE. Tap here to clear.",
                    xPercent.coerceIn(0f, 100f),
                    yPercent.coerceIn(0f, 100f)
                )
            }
            false
        }

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)
        webView.addJavascriptInterface(NetLabanBridge(), "NetLabanNative")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onCreateWindow(
                view: WebView?,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: android.os.Message?
            ): Boolean = false

            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                if (view == null) return
                if (customFullscreenView != null) {
                    callback?.onCustomViewHidden()
                    return
                }

                customFullscreenView = view
                customFullscreenCallback = callback
                customPreviousOrientation = requestedOrientation
                requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                topBar.visibility = View.GONE
                tapTestStatus.visibility = View.GONE

                val decor = window.decorView as ViewGroup
                decor.addView(
                    view,
                    FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        Gravity.CENTER
                    )
                )
                hideSystemBars()
            }

            override fun onHideCustomView() {
                val view = customFullscreenView ?: return
                (window.decorView as? ViewGroup)?.removeView(view)
                customFullscreenView = null
                customFullscreenCallback?.onCustomViewHidden()
                customFullscreenCallback = null
                requestedOrientation = if (playerFullscreenActive) {
                    ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                } else {
                    customPreviousOrientation
                }
                if (playerFullscreenActive) {
                    topBar.visibility = View.GONE
                    tapTestStatus.visibility = View.GONE
                    hideSystemBars()
                } else {
                    topBar.visibility =
                        if (isInPictureInPictureModeCompat()) View.GONE else View.VISIBLE
                    tapTestStatus.visibility =
                        if (isInPictureInPictureModeCompat()) View.GONE else View.VISIBLE
                    showSystemBars()
                }
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val target = request?.url ?: return false
                if (!request.isForMainFrame) return false
                val host = target.host?.lowercase() ?: return true
                val isAppHost = host == appHost || host == liveHost
                val isCodeSpectersHost =
                    host == "codespecters.com" || host.endsWith(".codespecters.com")
                return !(isAppHost || isCodeSpectersHost)
            }

            override fun onSafeBrowsingHit(
                view: WebView?,
                request: WebResourceRequest?,
                threatType: Int,
                callback: android.webkit.SafeBrowsingResponse?
            ) {
                callback?.backToSafety(true)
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
                        "text/plain", "utf-8", 204, "Blocked",
                        emptyMap(), ByteArrayInputStream(ByteArray(0))
                    )
                }
                return assetLoader.shouldInterceptRequest(url)
            }
        }

        rootLayout.addView(
            webView,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f
            )
        )
        setContentView(rootLayout)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT
            ) { handleBackPress() }
        }

        webView.settings.cacheMode = android.webkit.WebSettings.LOAD_NO_CACHE
        webView.loadUrl("https://laban391.github.io/NetLaban-Android/")
    }

    private fun setNativePlayerFullscreen(active: Boolean) {
        if (active) {
            if (!playerFullscreenActive) {
                previousOrientation = requestedOrientation
                playerFullscreenActive = true
            }
            requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            topBar.visibility = View.GONE
            tapTestStatus.visibility = View.GONE
            hideSystemBars()
        } else if (playerFullscreenActive) {
            playerFullscreenActive = false
            requestedOrientation = previousOrientation
            topBar.visibility = if (isInPictureInPictureModeCompat()) View.GONE else View.VISIBLE
            tapTestStatus.visibility = if (isInPictureInPictureModeCompat()) View.GONE else View.VISIBLE
            showSystemBars()
        }
    }

    private fun hideSystemBars() {
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = (
            View.SYSTEM_UI_FLAG_FULLSCREEN or
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            )
    }

    private fun showSystemBars() {
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_VISIBLE
    }

    private fun isInPictureInPictureModeCompat(): Boolean =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && isInPictureInPictureMode

    private fun updatePipParams() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return

        val builder = PictureInPictureParams.Builder()
            .setAspectRatio(Rational(16, 9))

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            builder.setAutoEnterEnabled(pipEligible)
            builder.setSeamlessResizeEnabled(true)
        }
        setPictureInPictureParams(builder.build())
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            Build.VERSION.SDK_INT < Build.VERSION_CODES.S &&
            pipEligible && !isInPictureInPictureMode
        ) {
            webView.evaluateJavascript("document.body.classList.add('pip-mode')", null)
            topBar.visibility = View.GONE
            tapTestStatus.visibility = View.GONE
            enterPictureInPictureMode(
                PictureInPictureParams.Builder()
                    .setAspectRatio(Rational(16, 9))
                    .build()
            )
        }
    }

    override fun onPictureInPictureModeChanged(
        isInPictureInPictureMode: Boolean,
        newConfig: Configuration
    ) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        if (::topBar.isInitialized) {
            topBar.visibility = if (isInPictureInPictureMode) View.GONE else View.VISIBLE
        }
        if (::tapTestStatus.isInitialized) {
            tapTestStatus.visibility =
                if (isInPictureInPictureMode) View.GONE else View.VISIBLE
        }
        if (::webView.isInitialized) {
            val script = if (isInPictureInPictureMode) {
                "document.body.classList.add('pip-mode')"
            } else {
                "document.body.classList.remove('pip-mode')"
            }
            webView.evaluateJavascript(script, null)
        }
    }

    private fun isBlockedHost(host: String): Boolean {
        val normalized = host.lowercase()
        return blockedHosts.any { blockedHost ->
            normalized == blockedHost || normalized.endsWith(".$blockedHost")
        }
    }

    private fun handleBackPress() {
        if (!::webView.isInitialized) {
            finish()
            return
        }
        webView.evaluateJavascript(
            "window.netlabanHandleAndroidBack ? window.netlabanHandleAndroidBack() : false"
        ) { result ->
            if (isFinishing || isDestroyed) return@evaluateJavascript
            if (result == "true") return@evaluateJavascript
            if (webView.canGoBack()) webView.goBack() else finish()
        }
    }

    @Deprecated("Deprecated in Android API")
    override fun onBackPressed() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            handleBackPress()
        } else {
            super.onBackPressed()
        }
    }
}
