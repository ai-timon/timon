'use client';

/**
 * What the user asks of every agent: one file of the daemon, edited in
 * Settings. Typed there, it waits for the save bar of the window with the
 * settings; the bar may save it from another page, so the field that shows it
 * is told here.
 */
import { saveRequest } from '@/lib/agent-injections';

/** Its name among the drafts of the window (`settings-drafts.ts`): no setting of the daemon is called so. */
export const GLOBAL_INSTRUCTIONS_DRAFT = 'global-instructions';

const listeners = new Set<(text: string) => void>();

export function onGlobalInstructionsSaved(listener: (text: string) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The daemon refuses a text over its limit; the answer is then the caller's to tell. */
export async function saveGlobalInstructions(text: string): Promise<Response> {
  const { url, ...init } = saveRequest({ kind: 'global_instructions' }, text);
  const response = await fetch(url, init);
  if (response.ok) for (const listener of listeners) listener(text);
  return response;
}
