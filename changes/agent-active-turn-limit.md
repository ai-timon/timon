---
type: added
---
You can limit how many turns one agent runs at once (`TIMON_MAX_ACTIVE_TURNS_PER_AGENT`, off by default): its Kanban tasks and incoming messages then wait for a free turn instead of starting more missions. `mission_send` and `timon send` accept an idempotency key that queues a follow-up once for an existing mission.
