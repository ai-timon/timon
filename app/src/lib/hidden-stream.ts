/**
 * A hidden tab holds no stream of its own.
 *
 * A browser opens at most six HTTP/1.1 connections to one host, all tabs
 * together. The global stream is shared (`shared-stream.ts`), but the chat's
 * mission stream is one per conversation: left open in every background tab,
 * a few of them took what remained and every later request waited for ever.
 */

/** Long enough for a glance at another tab to reopen nothing. */
export const HIDDEN_STREAM_GRACE_MS = 5_000;

/** `busy`: the stream is still needed, ask again later. `none`: nothing open. */
export type ReleaseOutcome = 'released' | 'busy' | 'none';

export type HiddenStreamHold = {
  /** A stream was just opened: a tab already hidden gives it back in turn. */
  opened(): void;
  /** The view moved on: what was released is not to be resumed. */
  forget(): void;
  /** The stream is closed on purpose: nothing must reopen it meanwhile. */
  released(): boolean;
  dispose(): void;
};

export function holdWhileVisible(
  { release, resume, graceMs = HIDDEN_STREAM_GRACE_MS }: {
    release: () => ReleaseOutcome;
    /** Catches up and calls `opened` (or `forget`). */
    resume: () => void | Promise<void>;
    graceMs?: number;
  },
  doc: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'> = document,
): HiddenStreamHold {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let released = false;
  let resuming = false;

  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const schedule = () => {
    if (!doc.hidden || released || timer !== null) return;
    timer = setTimeout(() => {
      timer = null;
      if (!doc.hidden) return;
      const outcome = release();
      if (outcome === 'released') released = true;
      else if (outcome === 'busy') schedule();
    }, graceMs);
  };
  const onVisibility = () => {
    if (doc.hidden) {
      schedule();
      return;
    }
    cancel();
    if (!released || resuming) return;
    resuming = true;
    void Promise.resolve(resume()).finally(() => { resuming = false; });
  };

  doc.addEventListener('visibilitychange', onVisibility);
  schedule();

  return {
    opened() {
      released = false;
      schedule();
    },
    forget() {
      released = false;
      cancel();
    },
    released: () => released,
    dispose() {
      cancel();
      doc.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
