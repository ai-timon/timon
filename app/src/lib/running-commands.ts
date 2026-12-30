/**
 * What the running-command bar above the composer lists, and nothing else: the
 * calls in flight, plus the commands left running in the background.
 *
 * The bar follows the commands, never the composer. In the stacked display the
 * agent's bubble already says which call is in flight, so the bar stood down
 * whenever that bubble ended the thread: a command only showed there once a
 * message sent meanwhile had moved the bubble up, and the wait read as the
 * agent thinking.
 *
 * A background command answers its call at once, so it is known from the
 * stream instead. Claude's CLI says what it holds (`background_tasks_changed`,
 * the whole list each time), which call started each (`task_started`) and how
 * each ended (`task_updated`, `task_notification`). Other backends say nothing.
 */

/** Shell tools, under the names the backends give them. */
export function isShellCommand(name: string | undefined): boolean {
  const lower = name?.toLowerCase();
  return lower === 'bash' || lower === 'powershell';
}

/**
 * The calls the bar lists. `inline`: the thread's last bubble already shows its
 * calls in flight, so only the commands are repeated here; the quick reads and
 * edits would make the bar come and go at every step. A command both still in
 * flight and already listed in the background is one line.
 */
export function barCalls<T extends { id: string; name?: string }>(
  running: readonly T[],
  inline: boolean,
  background: readonly T[],
): T[] {
  const foreground = inline ? running.filter((call) => isShellCommand(call.name)) : running;
  return [...foreground, ...background.filter((call) => !running.some((other) => other.id === call.id))];
}

export type BackgroundCommand = {
  taskId: string;
  /** The call's own `description`, or the command when it gave none. */
  description: string;
  startedAt?: number;
};

export type BackgroundCommands = {
  tasks: readonly BackgroundCommand[];
  /** `task_id` → the `tool_use` that started it, where the command is read. */
  toolUses: Readonly<Record<string, string>>;
  /** Tasks known to be over: an older row replayed never brings one back. */
  ended: readonly string[];
};

export const NO_BACKGROUND_COMMANDS: BackgroundCommands = { tasks: [], toolUses: {}, ended: [] };

type Row = Record<string, unknown>;

const TASK_ROWS = ['background_tasks_changed', 'task_started', 'task_updated', 'task_notification'];
const FINAL_STATUSES = ['completed', 'failed', 'killed', 'stopped'];

function row(value: unknown): Row | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : null;
}
function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/** True for the CLI's `system` rows about its own tasks. */
export function isBackgroundRow(payload: unknown): boolean {
  const p = row(payload);
  return p?.type === 'system' && typeof p.subtype === 'string' && TASK_ROWS.includes(p.subtype);
}

function end(state: BackgroundCommands, taskIds: readonly string[]): BackgroundCommands {
  const fresh = taskIds.filter((id) => !state.ended.includes(id));
  if (fresh.length === 0) return state;
  return {
    ...state,
    tasks: state.tasks.filter((task) => !fresh.includes(task.taskId)),
    ended: [...state.ended, ...fresh],
  };
}

/** The mission's process is gone, and its background commands with it. */
export function endBackgroundCommands(state: BackgroundCommands): BackgroundCommands {
  return end(state, state.tasks.map((task) => task.taskId));
}

/** `state` with one row applied; the same object when it changes nothing. */
export function applyBackgroundRow(state: BackgroundCommands, payload: unknown): BackgroundCommands {
  const p = row(payload);
  if (!p || !isBackgroundRow(p)) return state;

  if (p.subtype === 'background_tasks_changed') {
    if (!Array.isArray(p.tasks)) return state;
    const tasks: BackgroundCommand[] = [];
    for (const entry of p.tasks) {
      const task = row(entry);
      const taskId = text(task?.task_id);
      // The list also holds the CLI's sub-agents and monitors: commands only.
      if (!task || !taskId || task.task_type !== 'local_bash' || state.ended.includes(taskId)) continue;
      tasks.push({
        taskId,
        description: text(task.description) ?? '',
        ...(typeof task.start_time === 'number' ? { startedAt: task.start_time } : {}),
      });
    }
    const unchanged = tasks.length === state.tasks.length && tasks.every((task, i) => task.taskId === state.tasks[i]!.taskId);
    return unchanged ? state : { ...state, tasks };
  }

  const taskId = text(p.task_id);
  if (!taskId) return state;
  if (p.subtype === 'task_started') {
    const toolUseId = text(p.tool_use_id);
    if (p.task_type !== 'local_bash' || !toolUseId || state.toolUses[taskId] === toolUseId) return state;
    return { ...state, toolUses: { ...state.toolUses, [taskId]: toolUseId } };
  }
  const status = p.subtype === 'task_updated' ? row(p.patch)?.status : p.status;
  return typeof status === 'string' && FINAL_STATUSES.includes(status) ? end(state, [taskId]) : state;
}
