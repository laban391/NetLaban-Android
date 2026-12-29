package com.netlaban.app

import android.app.Activity
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.launch
import org.json.JSONObject

class GoogleSignInBridge(private val activity: Activity, private val webView: WebView) {
    @JavascriptInterface
    fun signIn(requestId: String) {
        activity.runOnUiThread {
            CoroutineScope(Dispatchers.Main).launch {
                try {
                    val option = GetGoogleIdOption.Builder()
                        .setServerClientId("168780036191-jrhidi5r9qmu898cffs6ns68kftbqr0l.apps.googleusercontent.com")
                        .setFilterByAuthorizedAccounts(false)
                        .setAutoSelectEnabled(false)
                        .build()
                    val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
                    val result = CredentialManager.create(activity).getCredential(activity, request)
                    val credential = result.credential
                    if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                        throw IllegalStateException("Google did not return a valid sign-in credential.")
                    }
                    val token = JSONObject.quote(GoogleIdTokenCredential.createFrom(credential.data).idToken)
                    val id = JSONObject.quote(requestId)
                    webView.post { webView.evaluateJavascript("window.netLabanGoogleSignInResult?.($id, $token, null);", null) }
                } catch (error: Exception) {
                    val id = JSONObject.quote(requestId)
                    val message = JSONObject.quote(error.message ?: "Google sign-in failed.")
                    webView.post { webView.evaluateJavascript("window.netLabanGoogleSignInResult?.($id, null, $message);", null) }
                }
            }
        }
    }
}