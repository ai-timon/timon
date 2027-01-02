/**
 * How a message leaves for an agent: the next turn of a mission, or a new
 * mission. The one way out, for the chat and for what writes from another page.
 * The answer is handed back as it came: what a refusal means (queue it, say it,
 * start over) is the caller's.
 */
import { SEND_RETRY_DELAY_MS, missionGone } from './mission-gone';

type Body = Readonly<Record<string, unknown>>;

const post = (url: string, body: Body): Promise<Response> => fetch(url, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

/** One try at the next turn of a mission. */
export const postTurn = (missionId: string, body: Body): Promise<Response> =>
  post(`/api/ui/missions/${encodeURIComponent(missionId)}/send`, body);

/**
 * The same, for a message the person just wrote. Only `mission_not_found` means
 * the conversation is gone. Any other 404 is a mission that still exists, caught
 * while its process was being replaced: try once more before saying so (TIM-0167).
 */
export async function sendTurn(missionId: string, body: Body): Promise<Response> {
  const res = await postTurn(missionId, body);
  if (res.status !== 404 || await missionGone(res)) return res;
  await new Promise((resolve) => setTimeout(resolve, SEND_RETRY_DELAY_MS));
  return postTurn(missionId, body);
}

export const startMission = (body: Body): Promise<Response> => post('/api/ui/missions', body);
