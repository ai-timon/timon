// @ts-check
/**
 * Kimi Code's plan review on Timon's plan card (`AcpAgentSpec.permissionRequest`).
 *
 * Read from Kimi Code 2.10.1 (its ACP server's `approval.ts`, read without running it): when the model calls
 * ExitPlanMode, Kimi asks for the review with `session/request_permission`, in every one of its modes, `yolo`
 * included. The tool call's `title` is `ExitPlanMode`; its content is the plan (prefixed with
 * "Plan saved to: <path>" when Kimi wrote it to a file) and a last line "Requesting approval to …". The options:
 *
 *  - one `allow_once` per approach, `plan_opt_<i>` named by its label, when the model passed two or more
 *    (its prompt asks for 2 or 3 at most); else one `plan_approve` "Approve";
 *  - `plan_revise` "Revise" (`reject_once`): plan mode stays on and the model revises;
 *  - `plan_reject_and_exit` "Reject and Exit" (`reject_once`): plan mode ends, nothing is carried out.
 *
 * `cancelled` dismisses the review and leaves plan mode on. The reply has no room for text: the person's
 * remark goes to Kimi after its turn (`tellAfterTurn`), and the model may propose again in the same turn,
 * before the remark reaches it.
 *
 * Without this hook the daemon would read the request as a grant: Allow would approve a plan nobody read,
 * and with approaches it would be a question card whose skip is Revise.
 *
 * What Timon answers, by the mission's permission mode:
 *
 * | Timon mode                                     | Plan review                                              |
 * |------------------------------------------------|----------------------------------------------------------|
 * | `plan`, `default`, `acceptEdits`, `dontAsk`    | the plan card: Approve (or an approach), Reject, a remark |
 * | `bypassPermissions`                            | approved without a card: `plan_approve`, or the first approach |
 * | unattended mission, no card, card closed       | `plan_reject_and_exit`: never a Revise nobody asked for   |
 * | the agent stopped waiting                      | `cancelled`                                              |
 *
 * On the card, Approve (or an approach) answers `plan_approve` (or its `plan_opt_<i>`); Reject with a remark
 * answers `plan_revise` and tells Kimi the remark after its turn; Reject with no remark answers
 * `plan_reject_and_exit`. In Timon's Plan mode an approval ends Kimi's own read-only plan mode, but Timon's
 * gate stays where it was: each edit or command the plan leads to still gets the Allow/Deny card, and is
 * refused on an unattended mission.
 *
 * @typedef {import('@timon-ai/sdk/provider').AcpPermissionHook} AcpPermissionHook
 * @typedef {import('@timon-ai/sdk/provider').AcpPermissionAnswer} AcpPermissionAnswer
 * @typedef {import('@timon-ai/sdk/provider').AcpCardOption} AcpCardOption
 */

export const PLAN_APPROVE = 'plan_approve';
export const PLAN_REVISE = 'plan_revise';
export const PLAN_REJECT_AND_EXIT = 'plan_reject_and_exit';
const APPROACH = /^plan_opt_\d+$/;
/** The approaches the plan card holds beside its Reject option (`approvePlan`). */
const CARD_MAX_APPROACHES = 3;
const REQUEST_LINE = 'Requesting approval to ';

/** @param {string} optionId @returns {AcpPermissionAnswer} */
const pick = (optionId) => ({ outcome: 'selected', optionId });

/**
 * The plan's text: the first text content that is not Kimi's "Requesting approval to …" line.
 * @param {Readonly<Record<string, unknown>>} toolCall
 * @returns {string | null}
 */
function planText(toolCall) {
  const content = Array.isArray(toolCall.content) ? toolCall.content : [];
  for (const entry of content) {
    const inner = entry && typeof entry === 'object' ? /** @type {{ content?: { type?: unknown; text?: unknown } }} */ (entry).content : undefined;
    const text = inner && inner.type === 'text' && typeof inner.text === 'string' ? inner.text.trim() : '';
    if (text && !text.startsWith(REQUEST_LINE)) return text;
  }
  return null;
}

/** @type {AcpPermissionHook} */
export async function kimiPlanReview(request, cards) {
  const ids = request.options.map((o) => o.optionId);
  const approaches = request.options.filter((o) => APPROACH.test(o.optionId));
  const isReview = request.toolCall.title === 'ExitPlanMode'
    && ids.includes(PLAN_REJECT_AND_EXIT)
    && (ids.includes(PLAN_APPROVE) || approaches.length > 0);
  // Any other request is a tool grant: the daemon's gate answers it.
  if (!isReview) return null;
  const approve = approaches.length > 0 ? approaches[0].optionId : PLAN_APPROVE;

  // Bypass approves without asking, like every other request in that mode. Kimi's own `yolo` still asks.
  if (request.permissionMode === 'bypassPermissions') return pick(approve);

  if (approaches.length > CARD_MAX_APPROACHES) {
    return {
      ...pick(PLAN_REJECT_AND_EXIT),
      tellAfterTurn: `The plan review offered ${approaches.length} approaches; Timon shows at most ${CARD_MAX_APPROACHES}. Propose the plan again with ${CARD_MAX_APPROACHES} approaches at most.`,
    };
  }

  const id = typeof request.toolCall.toolCallId === 'string' ? request.toolCall.toolCallId : null;
  /** @type {AcpCardOption[]} */
  const choices = approaches.map((o) => ({ id: o.optionId, label: o.name }));
  const got = await cards.approvePlan({
    title: 'Kimi Code proposes a plan',
    plan: planText(request.toolCall) ?? 'Kimi Code sent no plan text.',
    ...(choices.length > 0 ? { choices } : {}),
  }, { id });

  if (got.outcome === 'cancelled') return { outcome: 'cancelled' };
  // Nobody may answer (an unattended mission), there is no card, or it was closed: the plan is not carried
  // out, and Kimi is not sent back to revise a plan nobody read.
  if (got.outcome === 'unanswered') return pick(PLAN_REJECT_AND_EXIT);
  const verdict = got.value;
  if (verdict.approved) return pick(verdict.choice && ids.includes(verdict.choice) ? verdict.choice : approve);
  const note = verdict.note?.trim();
  if (note && ids.includes(PLAN_REVISE)) return { ...pick(PLAN_REVISE), tellAfterTurn: `About the plan you proposed: ${note}` };
  return pick(PLAN_REJECT_AND_EXIT);
}
