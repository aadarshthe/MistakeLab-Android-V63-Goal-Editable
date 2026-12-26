package com.mistakelab.upsc.ui

import androidx.lifecycle.ViewModel
import com.mistakelab.upsc.data.WorkspaceSnapshot
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Read-only mirror. The legacy workspace remains the authoritative mutable data source. */
class HomeViewModel : ViewModel() {
    private val mutableSnapshot = MutableStateFlow<WorkspaceSnapshot?>(null)
    val snapshot = mutableSnapshot.asStateFlow()
    private val mutableRoute = MutableStateFlow("home")
    val route = mutableRoute.asStateFlow()
    private val mutableBusy = MutableStateFlow(false)
    val busy = mutableBusy.asStateFlow()
    fun navigate(route: String) { mutableRoute.value = route }
    fun setBusy(busy: Boolean) { mutableBusy.value = busy }
    fun publish(snapshot: WorkspaceSnapshot?) { mutableSnapshot.value = snapshot }
}

fun formatMinutes(minutes: Int): String = "${minutes.coerceAtLeast(0) / 60}h ${minutes.coerceAtLeast(0) % 60}m"
fun progressFraction(minutes: Int, target: Int): Float =
    if (target > 0) (minutes.toFloat() / target).coerceIn(0f, 1f) else 0f
