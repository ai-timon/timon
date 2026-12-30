import type { WebContents } from 'electron';
import { shellText } from './shell-i18n.js';

/**
 * The page asked to keep the user — a document with unsaved changes
 * (TIM-0128) or a voice call sets `beforeunload`. A browser asks on its own;
 * Electron does not: it refuses the close, the reload or the quit in silence
 * unless the shell answers `will-prevent-unload`. This is the question it asks.
 */
export type UnloadPrompt = {
  type: 'warning';
  title: string;
  message: string;
  detail: string;
  buttons: string[];
  defaultId: number;
  cancelId: number;
  noLink: true;
};

/** Index of the button that lets the window go. */
export const LEAVE = 0;

/** `preload.cts` sends it; a sandboxed preload cannot import this name. */
export const UNLOAD_CALL_CHANNEL = 'timon:unload-held-by-call';

/**
 * Listens to what the page of `contents` says while its `beforeunload` runs.
 * The returned function tells whether a call alone holds the page, once: the
 * next question starts from nothing.
 */
export function watchUnloadCall(contents: Pick<WebContents, 'ipc'>): () => boolean {
  let call = false;
  contents.ipc.on(UNLOAD_CALL_CHANNEL, (event, alone: unknown) => {
    call = alone === true;
    // The page waits for this answer.
    event.returnValue = null;
  });
  return () => {
    const said = call;
    call = false;
    return said;
  };
}

/** `call`: hanging up is all that leaving costs; otherwise the page has unsaved changes. */
export function unloadPrompt(locale: string, title: string, call = false): UnloadPrompt {
  const t = shellText(locale);
  return {
    type: 'warning',
    title,
    message: call ? t('unload.callMessage') : t('unload.message'),
    detail: call ? t('unload.callDetail') : t('unload.detail'),
    buttons: [call ? t('unload.hangUp') : t('unload.leave'), t('unload.stay')],
    // Enter and Escape both stay: losing the changes or the call takes a click.
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  };
}
