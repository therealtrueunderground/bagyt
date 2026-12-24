package kz.bagyt.mobile

import android.os.Bundle
import android.view.View
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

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
}
