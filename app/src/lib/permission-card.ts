/**
 * A permission card, as the events of its mission tell it: the one that opens
 * it, then each one that changes it. Read by the chat for its own mission, and
 * by a comparison for the models at work.
 */
import { approvalScopesOf, type ApprovalScope } from './approval-scopes';
import { askAnswersOf } from './ask-user-answers';
import { shellCardOf, type CommandDecision } from './command-requests';
import { crossProjectTargetsOf, type CrossProjectTarget } from './cross-project-writes';
import { scriptChangedOf, scriptPreviewsOf, type ScriptPreview } from './script-preview';
import { planReceiptOf, type PlanReceipt } from './series-plan-blocs';

/** `pasted`: a shell command card answered "Paste into a terminal" — refused
 *  to the agent, typed (without Enter) in the user's terminal instead.
 *  `late`: the card expired but can still be answered; the answer reaches the
 *  mission as a new message (#142).
 *  `set_aside`: a form nobody answered, closed because the person wrote to the
 *  agent instead. */
export type PermissionState = 'pending' | 'allowed' | 'denied' | 'expired' | 'pasted' | 'late' | 'set_aside';

export type PermissionView = {
  request_id: string;
  tool_name: string;
  input: unknown;
  state: PermissionState;
  /** Wider answers than "this once" the agent behind the card understands. */
  scopes?: ApprovalScope[];
  /** What a wider Allow covers when Timon keeps it (`Bash(npm test)`). */
  motif?: string;
  /** A one-line shell command the card can paste into a terminal instead
   *  (`choices` then holds `paste`). */
  shell_command?: string;
  choices?: CommandDecision[];
  /** When an autonomous mission's card is auto-resolved (ms epoch); absent = never. */
  expires_at?: number;
  /** The local files the shell command would run, read by the daemon. */
  script_previews?: ScriptPreview[];
  /** Files that changed between the card and the Allow, which was refused for it. */
  script_changed?: string[];
  /** The other projects' files this call would write: the card says so before its buttons. */
  cross_project?: CrossProjectTarget[];
  /** A question form's answers, as its resolution stored them (cf. `askAnswersOf`). */
  answers?: Record<string, unknown>;
  /** A series plan card's receipt, as its resolution stored it (cf. `planReceiptOf`). */
  plan_receipt?: PlanReceipt;
};

/** The card a `permission_request` opens, `null` when it names none. */
export function permissionOf(payload: unknown): PermissionView | null {
  const p = payload as { id?: string; tool_name?: string; input?: unknown; scopes?: unknown; approval_motif?: unknown; shell_command?: unknown; choices?: unknown; expires_at?: unknown; script_previews?: unknown; cross_project?: unknown };
  if (!p.id || !p.tool_name) return null;
  const scopes = approvalScopesOf(p.scopes);
  const motif = scopes.length && typeof p.approval_motif === 'string' ? p.approval_motif : null;
  const shell = shellCardOf(p);
  const scripts = scriptPreviewsOf(p.script_previews);
  const crossProject = crossProjectTargetsOf(p.cross_project);
  return {
    request_id: p.id, tool_name: p.tool_name, input: p.input, state: 'pending',
    ...(scopes.length ? { scopes } : {}),
    ...(motif ? { motif } : {}),
    ...(shell ?? {}),
    ...(typeof p.expires_at === 'number' ? { expires_at: p.expires_at } : {}),
    ...(scripts.length ? { script_previews: scripts } : {}),
    ...(crossProject.length ? { cross_project: crossProject } : {}),
  };
}

/** `perm` once the event `type` happened: itself when the event is not about it. */
export function permissionAfter(perm: PermissionView, type: string, payload: unknown): PermissionView {
  if ((payload as { id?: unknown }).id !== perm.request_id) return perm;
  switch (type) {
    case 'permission_resolved': {
      // A paste keeps `behavior: 'deny'` for older readers; `choice` says what was clicked.
      const p = payload as { behavior?: 'allow' | 'deny'; choice?: string; script_changed?: unknown; decision?: unknown; origin?: unknown };
      const changed = scriptChangedOf(p.script_changed);
      // What the person answered to a question form: the card keeps showing it.
      const answers = askAnswersOf(p.decision);
      // What a series plan sent and where: the card shows it as its receipt.
      const receipt = planReceiptOf(p.decision);
      const state: PermissionState = p.choice === 'paste' ? 'pasted' : p.behavior === 'allow' ? 'allowed'
        : p.origin === 'user_message' ? 'set_aside' : 'denied';
      return { ...perm, state, ...(changed.length ? { script_changed: changed } : {}), ...(answers ? { answers } : {}), ...(receipt ? { plan_receipt: receipt } : {}) };
    }
    // A Web Push reached a phone: the card's deadline moved further out.
    case 'permission_timeout_adapted': {
      const expiresAt = (payload as { expires_at?: unknown }).expires_at;
      return typeof expiresAt === 'number' ? { ...perm, expires_at: expiresAt } : perm;
    }
    // The mission ended while the card was still pending: the agent can no longer act on it.
    case 'permission_expired':
      return { ...perm, state: (payload as { late_answerable?: unknown }).late_answerable === true ? 'late' : 'expired' };
    // An expired card answered later: it now shows the answer, like a resolved one.
    case 'permission_late_answered':
      return { ...perm, state: (payload as { behavior?: unknown }).behavior === 'allow' ? 'allowed' : 'denied' };
    default:
      return perm;
  }
}
