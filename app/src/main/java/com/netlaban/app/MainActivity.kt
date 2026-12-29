package com.netlaban.app

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.PictureInPictureParams
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.media.AudioManager
import android.util.Log
import android.util.Rational
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream

class MainActivity : Activity() {

    private lateinit var webView: WebView
    private lateinit var rootLayout: LinearLayout
    private lateinit var topBar: LinearLayout
    @Volatile private var pipEligible = false
    @Volatile private var playerViewVisible = false
    private var exitDialog: AlertDialog? = null
    private var customFullscreenView: View? = null
    private var customFullscreenCallback: WebChromeClient.CustomViewCallback? = null
    private var previousOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    private var customPreviousOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    private var playerFullscreenActive = false
    private val observedResourceHosts =
        java.util.Collections.synchronizedSet(mutableSetOf<String>())

    private fun recordShieldHost(hostValue: String, blocked: Boolean, source: String) {
        val host = hostValue.lowercase()
        if (host.isBlank() || host == appHost || host == liveHost ||
            host == "appassets.androidplatform.net") return
        if (observedResourceHosts.add(host)) {
            Log.d(
                "NetLabanShieldProbe",
                "$source host=$host blocked=$blocked"
            )
        }
    }

    // Curated ad, pop-under, push-notification and tracking endpoints.
    // Keep player/CDN hosts out of this list to avoid breaking playback.
    private val blockedHosts = setOf(
        "doubleclick.net",
        "googlesyndication.com",
        "googleadservices.com",
        "adservice.google.com",
        "adnxs.com",
        "adsrvr.org",
        "adform.net",
        "advertising.com",
        "ad-maven.com",
        "adsterra.com",
        "adnow.com",
        "adf.ly",
        "adfoc.us",
        "bidgear.com",
        "bidswitch.net",
        "casalemedia.com",
        "clickadu.com",
        "clicksvenue.com",
        "criteo.com",
        "exoclick.com",
        "evadav.com",
        "hilltopads.net",
        "juicyads.com",
        "mgid.com",
        "monetag.com",
        "onclickads.net",
        "onclickalgo.com",
        "outbrain.com",
        "popads.net",
        "popcash.net",
        "popunder.net",
        "propellerads.com",
        "pushground.com",
        "richpush.co",
        "revcontent.com",
        "taboola.com",
        "trafficjunky.net",
        "trafficstars.com",
        "yllix.com"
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
        fun getMusicVolume(): Int {
            val audio=getSystemService(AUDIO_SERVICE) as AudioManager
            return audio.getStreamVolume(AudioManager.STREAM_MUSIC)
        }
        @JavascriptInterface
        fun getMusicVolumeMax(): Int {
            val audio=getSystemService(AUDIO_SERVICE) as AudioManager
            return audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        }
        @JavascriptInterface
        fun setMusicVolume(percent: Int) {
            runOnUiThread {
                val audio=getSystemService(AUDIO_SERVICE) as AudioManager
                val max=audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                audio.setStreamVolume(AudioManager.STREAM_MUSIC,(percent.coerceIn(0,100)*max/100f).toInt(),0)
            }
        }
        @JavascriptInterface
        fun setScreenBrightness(level: Float) {
            runOnUiThread {
                val attributes=window.attributes
                attributes.screenBrightness=level.coerceIn(0.05f,1f)
                window.attributes=attributes
            }
        }
        @JavascriptInterface
        fun setPlayerViewVisible(visible: Boolean) {
            playerViewVisible = visible
        }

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

        @JavascriptInterface
        fun enterPictureInPicture() {
            runOnUiThread {
                // This method is called directly from the in-app movie Back
                // button. Do not gate an explicit user request on pipEligible:
                // the preceding setPipEligible() bridge call is asynchronous
                // and may not have reached the UI thread yet.
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                    !isInPictureInPictureMode
                ) {
                    updatePipParams()
                    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
                        enterPictureInPictureMode(
                            PictureInPictureParams.Builder()
                                .setAspectRatio(Rational(16, 9))
                                .build()
                        )
                    } else {
                        enterPictureInPictureMode(
                            PictureInPictureParams.Builder()
                                .setAspectRatio(Rational(16, 9))
                                .setAutoEnterEnabled(true)
                                .setSeamlessResizeEnabled(true)
                                .build()
                        )
                    }
                }
            }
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

        topBar.addView(
            brand,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )
        rootLayout.addView(
            topBar,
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

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)
        webView.addJavascriptInterface(NetLabanBridge(), "NetLabanNative")
        webView.addJavascriptInterface(GoogleSignInBridge(this, webView), "NetLabanGoogle")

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
                    hideSystemBars()
                } else {
                    topBar.visibility =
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
                val host = target.host?.lowercase() ?: return request.isForMainFrame

                // Reject known ad-network navigations even when they originate inside
                // the cross-origin player iframe (common pop-under/redirect path).
                val blocked = isBlockedHost(host)
                recordShieldHost(host, blocked, "NAVIGATION")
                if (blocked) return true

                if (!request.isForMainFrame) return false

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
                val blocked = isBlockedHost(host)
                recordShieldHost(host, blocked, "RESOURCE")
                if (blocked) {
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
            hideSystemBars()
        } else if (playerFullscreenActive) {
            playerFullscreenActive = false
            requestedOrientation = previousOrientation
            topBar.visibility = if (isInPictureInPictureModeCompat()) View.GONE else View.VISIBLE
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
            webView.evaluateJavascript(
                "document.body.classList.add('pip-mode');" +
                    "document.getElementById('miniPlayerOverlay')?.classList.add('hidden')",
                null
            )
            topBar.visibility = View.GONE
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
        if (::webView.isInitialized) {
            val script = if (isInPictureInPictureMode) {
                "document.body.classList.add('pip-mode');" +
                    "document.getElementById('miniPlayerOverlay')?.classList.add('hidden')"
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
            showExitConfirmation()
            return
        }

        // Do not wait for an asynchronous WebView response at the Home screen.
        // The native Activity owns the exit decision.
        if (playerViewVisible) {
            webView.evaluateJavascript(
                "window.netlabanHandleAndroidBack ? window.netlabanHandleAndroidBack() : false",
                null
            )
        } else {
            showExitConfirmation()
        }
    }

    private fun showExitConfirmation() {
        if (isFinishing || isDestroyed || exitDialog?.isShowing == true) return
        exitDialog = AlertDialog.Builder(this)
            .setTitle("Exit NetLaban?")
            .setMessage("Your Continue Watching progress is saved. Are you sure you want to leave the app?")
            .setPositiveButton("STAY IN APP") { dialog, _ -> dialog.dismiss() }
            .setNegativeButton("EXIT") { dialog, _ ->
                dialog.dismiss()
                finish()
            }
            .setOnDismissListener { exitDialog = null }
            .setCancelable(true)
            .create()
        exitDialog?.show()
    }

    // Catch the three-button navigation bar Back key before Android's
    // default Activity handling can finish the WebView host.
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK) {
            if (event.action == KeyEvent.ACTION_UP && !event.isCanceled) {
                Log.d("NetLabanBack", "Hardware Back key intercepted")
                handleBackPress()
            }
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    @Deprecated("Deprecated in Android API")
    override fun onBackPressed() {
        Log.d("NetLabanBack", "Activity onBackPressed callback")
        handleBackPress()
    }
}
