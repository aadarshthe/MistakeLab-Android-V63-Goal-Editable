package com.mistakelab.upsc.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.mistakelab.upsc.data.WorkspaceSnapshot
import com.mistakelab.upsc.designsystem.GlassCard

/** Native quick planner; all changes are dispatched through the existing checkpoint engine. */
@Composable
fun PlannerScreen(
    state: WorkspaceSnapshot,
    backlog: Boolean,
    busy: Boolean,
    onAction: (String, String) -> Unit
) {
    val c = MaterialTheme.colorScheme
    var selected by rememberSaveable(state.date, backlog) { mutableIntStateOf(1) }
    val tasks = if (backlog) state.backlog else state.tasks.getOrElse(selected) { emptyList() }
    val total = if (backlog) state.overdue else state.taskTotals.getOrElse(selected) { tasks.size }
    Box(Modifier.fillMaxSize().background(c.background), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 720.dp).fillMaxSize().padding(horizontal = 16.dp)) {
            Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { onAction("home", "") }, enabled = !busy) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back to home")
                }
                Text(if (backlog) "Overdue reviews" else "Daily planner",
                    style = MaterialTheme.typography.headlineMedium, modifier = Modifier.weight(1f))
            }
            if (!backlog) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("Yesterday", "Today", "Tomorrow").forEachIndexed { i, label ->
                        FilterChip(selected == i, { selected = i }, { Text(label) }, Modifier.weight(1f))
                    }
                }
            }
            Text("$total checkpoints", style = MaterialTheme.typography.bodyMedium,
                color = c.onSurfaceVariant, modifier = Modifier.padding(vertical = 8.dp))
            LazyColumn(Modifier.weight(1f).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp),
                contentPadding = PaddingValues(bottom = 16.dp)) {
                if (tasks.isEmpty()) item {
                    GlassCard(Modifier.fillMaxWidth()) {
                        Text(if (backlog) "No overdue checkpoints." else "No checkpoints scheduled for this day.",
                            style = MaterialTheme.typography.bodyLarge)
                    }
                }
                itemsIndexed(tasks, key = { index, task -> "${task.key}:$index" }) { _, task ->
                    GlassCard(Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            IconButton(onClick = { onAction("toggle", task.key) }, enabled = !busy) {
                                Icon(if (task.done) Icons.Outlined.CheckCircle else Icons.Outlined.RadioButtonUnchecked,
                                    if (task.done) "Undo completion" else "Mark completed", tint = c.primary)
                            }
                            Column(Modifier.weight(1f)) {
                                Text(task.subject + " · " + if (task.stage == 0) "Test" else "D${task.stage}",
                                    style = MaterialTheme.typography.labelMedium, color = c.primary)
                                Text(task.title, style = MaterialTheme.typography.bodyLarge)
                                if (backlog) Text(task.date, style = MaterialTheme.typography.labelMedium, color = c.onSurfaceVariant)
                            }
                            if (!task.done) IconButton(onClick = { onAction("study", task.key) }, enabled = !busy) {
                                Icon(Icons.Outlined.PlayArrow, "Start study session", tint = c.primary)
                            }
                        }
                    }
                }
                if (total > tasks.size) item {
                    Text("Showing ${tasks.size} of $total. Open the full workspace for the remaining checkpoints.")
                }
            }
            Button(onClick = { onAction(if (backlog) "backlogFull" else "planFull", "") },
                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp), enabled = !busy) {
                Text(if (backlog) "Full backlog: partial & reschedule" else "Full planner: dates & schedules")
            }
            Spacer(Modifier.height(8.dp))
        }
    }
}
