/**
 * Asks before the document of a live call is left (`beforeunload`). A browser
 * words that question itself. The desktop app words its own, so it is told
 * whether the call is all that holds the page: with unsaved changes as well, it
 * keeps warning about those.
 */
export function holdPageForCall(page: Window): () => void {
  const hold = (event: BeforeUnloadEvent) => {
    const tell = (alone: boolean) => page.timonDesktop?.unloadHeldByCall?.(alone);
    tell(!event.defaultPrevented && !page.onbeforeunload);
    const prevent = event.preventDefault.bind(event);
    // Listening first, the call hears of every other guard when that one holds the page. A listener
    // added now to run last would not do: a browser never calls it during this event.
    event.preventDefault = () => { tell(false); prevent(); };
    prevent();
  };
  page.addEventListener('beforeunload', hold, true);
  return () => page.removeEventListener('beforeunload', hold, true);
}
