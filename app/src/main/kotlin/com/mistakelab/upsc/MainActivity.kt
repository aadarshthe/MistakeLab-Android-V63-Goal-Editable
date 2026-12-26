package com.mistakelab.upsc

import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.JavascriptInterface
import android.widget.FrameLayout
import android.widget.Toast
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.ViewCompositionStrategy
import androidx.core.view.WindowCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.mistakelab.upsc.data.WorkspaceSnapshot
import com.mistakelab.upsc.designsystem.MistakeLabTheme
import com.mistakelab.upsc.ui.HomeScreen
import com.mistakelab.upsc.ui.HomeViewModel
import com.mistakelab.upsc.ui.PlannerScreen
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject

class MainActivity : LegacyWorkspaceActivity() {
    private lateinit var overlay: ComposeView
    private val model by lazy { ViewModelProvider(this)[HomeViewModel::class.java] }
    private val handler = Handler(Looper.getMainLooper())
    private val refreshTask = Runnable { refresh() }
    private var requestPending = false
    private var refreshRequested = false
    private var dispatchPending = false
    private var generation = 0L
    private var lastDark: Boolean? = null
    private var bridgeTimeout: Runnable? = null

    // The bridge only requests an invalidation. It cannot read or write workspace data.
    inner class UpdatesBridge {
        @JavascriptInterface fun changed() {
            handler.post { requestRefresh() }
        }
    }

    override fun mountWorkspace(root: FrameLayout) {
        super.mountWorkspace(root)
        web.addJavascriptInterface(UpdatesBridge(), "MistakeLabUpdates")
        overlay = ComposeView(this).apply {
            visibility = View.GONE
            setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed)
            setContent {
                val snapshot by model.snapshot.collectAsState()
                val route by model.route.collectAsState()
                val busy by model.busy.collectAsState()
                snapshot?.let { state ->
                    MistakeLabTheme(state.dark) {
                        if (route == "home") HomeScreen(state, ::dispatch)
                        else PlannerScreen(state, route == "backlog", busy, ::dispatch)
                    }
                }
            }
        }
        root.addView(overlay, FrameLayout.LayoutParams(-1, -1))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        model.publish(null)
        model.navigate("home")
        model.setBusy(false)
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                requestRefresh()
                web.evaluateJavascript("window.mlSyncTests && window.mlSyncTests()", null)
                while (true) {
                    // Safety net for missed events, date rollover, or vendor WebView quirks.
                    delay(15_000)
                    requestRefresh()
                }
            }
        }
    }

    private fun canRefresh() = !isFinishing && !isDestroyed &&
        lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)

    private fun requestRefresh() {
        if (!canRefresh()) return
        refreshRequested = true
        if (requestPending || dispatchPending) return
        handler.removeCallbacks(refreshTask)
        handler.postDelayed(refreshTask, 60)
    }

    private fun cancelBridgeTimeout() {
        bridgeTimeout?.let(handler::removeCallbacks)
        bridgeTimeout = null
    }

    private fun armBridgeTimeout(ticket: Long, mutation: Boolean) {
        cancelBridgeTimeout()
        val timeout = Runnable {
            if (ticket == generation && canRefresh()) {
                // Invalidate late replies. Do not replay an action of unknown outcome.
                generation++
                requestPending = false
                dispatchPending = false
                refreshRequested = false
                bridgeTimeout = null
                model.setBusy(false)
                model.navigate("home")
                showSnapshot(null)
                if (mutation) Toast.makeText(this,
                    "Action status uncertain. Check the workspace before retrying.",
                    Toast.LENGTH_LONG).show()
                // Existing lifecycle watchdog will request a fresh read.
            }
        }
        bridgeTimeout = timeout
        handler.postDelayed(timeout, 8_000)
    }

    private fun refresh() {
        if (!canRefresh() || requestPending || dispatchPending) return
        refreshRequested = false
        val ticket = ++generation
        requestPending = true
        armBridgeTimeout(ticket, false)
        web.evaluateJavascript("window.MistakeLabNative ? window.MistakeLabNative.snapshot() : 'null'") { result ->
            if (ticket != generation || isDestroyed) return@evaluateJavascript
            cancelBridgeTimeout()
            requestPending = false
            showSnapshot(WorkspaceSnapshot.decode(result))
            if (refreshRequested) requestRefresh()
        }
    }

    private fun showSnapshot(snapshot: WorkspaceSnapshot?) {
        model.publish(snapshot)
        overlay.visibility = if (snapshot == null) View.GONE else View.VISIBLE
        web.importantForAccessibility = if (snapshot == null) View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
            else View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        if (snapshot != null && lastDark != snapshot.dark) {
            lastDark = snapshot.dark
            val controller = WindowCompat.getInsetsController(window, overlay)
            controller.isAppearanceLightStatusBars = !snapshot.dark
            controller.isAppearanceLightNavigationBars = !snapshot.dark
            if (android.os.Build.VERSION.SDK_INT < 35) {
                window.statusBarColor = if (snapshot.dark) 0xFF000000.toInt() else 0xFFF5F7EF.toInt()
                window.navigationBarColor = window.statusBarColor
            }
        }
    }

    private fun dispatch(action: String, key: String) {
        if (!canRefresh() || dispatchPending) return
        when (action) {
            "home", "plan", "backlog" -> { model.navigate(action); return }
        }
        val actual = when (action) {
            "planFull" -> "plan"
            "backlogFull" -> "backlog"
            else -> action
        }
        // Serialize actions to prevent accidental duplicate completion toggles.
        val ticket = ++generation
        handler.removeCallbacks(refreshTask)
        requestPending = false
        dispatchPending = true
        model.setBusy(true)
        armBridgeTimeout(ticket, true)
        val expression = "window.MistakeLabNative && window.MistakeLabNative.dispatch(${JSONObject.quote(actual)},${JSONObject.quote(key)})"
        web.evaluateJavascript(expression) { result ->
            if (ticket != generation || isDestroyed) return@evaluateJavascript
            cancelBridgeTimeout()
            dispatchPending = false
            model.setBusy(false)
            if (result != "true") {
                Toast.makeText(this, "Action unavailable. Refreshing workspace.", Toast.LENGTH_SHORT).show()
            } else if (actual != "toggle") {
                // Existing dialogs and screens remain authoritative; do not cover them.
                model.navigate("home")
                showSnapshot(null)
            }
            requestRefresh()
        }
    }

    override fun handleNativeBack(): Boolean {
        if (overlay.visibility == View.VISIBLE && model.route.value != "home") {
            model.navigate("home")
            return true
        }
        return false
    }

    override fun onStop() {
        generation++
        handler.removeCallbacks(refreshTask)
        cancelBridgeTimeout()
        requestPending = false
        dispatchPending = false
        refreshRequested = false
        model.setBusy(false)
        showSnapshot(null)
        lastDark = null
        super.onStop()
    }

    override fun onDestroy() {
        generation++
        handler.removeCallbacksAndMessages(null)
        super.onDestroy()
    }
}
