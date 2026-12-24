package kz.bagyt.mobile

import android.content.ClipData
import android.content.Intent
import android.os.Bundle
import android.os.Environment
import android.util.Base64
import android.view.View
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.content.FileProvider
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.io.File
import org.json.JSONObject

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    // Wry replaces the content child with its WebView. Keep that entire viewport
    // inside the usable rectangle, including on WebViews without CSS safe areas.
    val content = requireNotNull(findViewById<View>(android.R.id.content))
    val handled = WindowInsetsCompat.Type.systemBars() or
      WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime()
    ViewCompat.setOnApplyWindowInsetsListener(content) { container, windowInsets ->
      val edges = windowInsets.getInsets(handled)
      container.setPadding(edges.left, edges.top, edges.right, edges.bottom)
      // Keep dispatching changes (keyboard, rotation) without double padding.
      WindowInsetsCompat.Builder(windowInsets).setInsets(handled, Insets.NONE).build()
    }
    ViewCompat.requestApplyInsets(content)
  }

  // Wry has already added its own answer to Back: the previous page, or leaving.
  // This one is asked first and closes an open panel instead, see ui/back.ts.
  override fun onWebViewCreate(webView: WebView) {
    openSharing(webView)
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        webView.evaluateJavascript("window.bagytBack ? window.bagytBack() : false") { closed ->
          if (closed != "true" && !isFinishing) {
            isEnabled = false
            onBackPressedDispatcher.onBackPressed()
            isEnabled = true
          }
        }
      }
    })
  }

  // The web view has no "Share", so the page hands over one picture with a text, see share.ts.
  // Only the page of this application sees the bridge: an embedded player has another origin.
  private fun openSharing(webView: WebView) {
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
    WebViewCompat.addWebMessageListener(webView, "bagytShare", setOf("https://tauri.localhost")) { _, message, _, isMainFrame, _ ->
      val data = message.data
      if (isMainFrame && data != null && data.length < 12_000_000) runCatching { share(JSONObject(data)) }
    }
  }

  private fun share(card: JSONObject) {
    val png = Base64.decode(card.getString("png"), Base64.DEFAULT)
    require(png.size > 8 && png[1] == 'P'.code.toByte() && png[2] == 'N'.code.toByte() && png[3] == 'G'.code.toByte())
    // One file, replaced every time: the folder is private to the application and does not grow.
    val file = File(requireNotNull(getExternalFilesDir(Environment.DIRECTORY_PICTURES)), "bagyt.png").apply { writeBytes(png) }
    val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
    val send = Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri)
      .putExtra(Intent.EXTRA_TEXT, card.getString("text")).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    send.clipData = ClipData.newRawUri(null, uri)
    startActivity(Intent.createChooser(send, card.getString("title")))
  }
}
