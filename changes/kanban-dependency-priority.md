---
type: fixed
---
On the Kanban board, a low-priority task that a more urgent one depends on now starts at the urgent task's priority instead of waiting at the end of the queue, and the agent piloting a task of priority 4 or 5 is told once when that task has waited on its dependencies for 15 minutes (`TIMON_PRIORITY_WAIT_ALERT_MS`).
