// @ts-check
/**
 * Kimi Code's AskUserQuestion on Timon's question card, when it comes as a permission request
 * (`AcpAgentSpec.permissionRequest`).
 *
 * Kimi Code asks through a form (`elicitation/create`) and falls back to `session/request_permission` when
 * the form is refused or fails. Read from Kimi Code 2.10.1 (read without running it): the tool call's `title`
 * is `AskUserQuestion`, its content is the question's text, and only the first question is asked. The options:
 *
 *  - one `allow_once` per answer, `q0_opt_<i>` named by its label;
 *  - `q0_skip` "Skip" (`reject_once`): the question is dismissed.
 *
 * Without this hook the daemon would read the request as a grant, and Allow (or Bypass, which allows on its
 * own) would pick the first answer for the person. No permission mode answers here: an answer is the one
 * picked on the card, else `q0_skip`.
 *
 * @typedef {import('@timon-ai/sdk/provider').AcpPermissionHook} AcpPermissionHook
 */

const TOOL = 'AskUserQuestion';
const ANSWER = /^q0_opt_\d+$/;
const SKIP = 'q0_skip';

/**
 * The question: the first text content of the call.
 * @param {Readonly<Record<string, unknown>>} toolCall
 * @returns {string | null}
 */
function questionText(toolCall) {
  const content = Array.isArray(toolCall.content) ? toolCall.content : [];
  for (const entry of content) {
    const inner = entry && typeof entry === 'object' ? /** @type {{ content?: { type?: unknown; text?: unknown } }} */ (entry).content : undefined;
    const text = inner && inner.type === 'text' && typeof inner.text === 'string' ? inner.text.trim() : '';
    if (text) return text;
  }
  return null;
}

/** @type {AcpPermissionHook} */
export async function kimiQuestion(request, cards) {
  const answers = request.options.filter((o) => ANSWER.test(o.optionId));
  const isQuestion = request.toolCall.title === TOOL
    && answers.length > 0
    && request.options.some((o) => o.optionId === SKIP)
    && request.options.every((o) => o.optionId === SKIP || ANSWER.test(o.optionId));
  // Any other request is a tool grant: the daemon's gate answers it.
  if (!isQuestion) return null;

  const id = typeof request.toolCall.toolCallId === 'string' ? request.toolCall.toolCallId : null;
  const got = await cards.ask([{
    id: 'choice',
    question: questionText(request.toolCall) ?? 'Kimi Code asks a question without its text.',
    options: answers.map((o) => ({ id: o.optionId, label: o.name })),
  }], { id });

  if (got.outcome === 'cancelled') return { outcome: 'cancelled' };
  const picked = got.outcome === 'answered' ? got.value.choice?.selected[0] : undefined;
  return { outcome: 'selected', optionId: picked ?? SKIP };
}
