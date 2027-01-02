'use client';

/**
 * A pane of Settings that shows a page of its own (a provider, a dictation
 * engine) keeps deciding when: it paints `Breadcrumb`, as it always did. Inside
 * Settings that breadcrumb hands its name and its way back to the window,
 * which shows them in its header and leaves the page alone on screen.
 */
import { createContext, useContext, useLayoutEffect, useMemo, useRef, type ReactElement, type ReactNode } from 'react';

export type SettingsSubpage = {
  /** The tab whose pane shows it. */
  tab: string;
  title: string | null;
  parent: string;
  onBack: () => void;
  /** How many pages are open over the pane, this one included: the window keeps the place of each. */
  depth: number;
};

type Page = Pick<SettingsSubpage, 'title' | 'parent' | 'onBack'>;
/** `owner` is the page's own handle: a pane may open a page over another. */
type Publish = (owner: object, page: Page | null) => void;

const SubpageContext = createContext<Publish | null>(null);

/** Around the pane of one tab: what it publishes is known to come from there. */
export function SettingsSubpageScope({ tab, onChange, children }: {
  tab: string;
  /** Stable. `null`: the pane is back on its first page. */
  onChange: (tab: string, page: SettingsSubpage | null) => void;
  children: ReactNode;
}): ReactElement {
  const publish = useMemo<Publish>(() => {
    const open = new Map<object, Page>();
    return (owner, page) => {
      // A page that only changes its name keeps its place: `Map` keeps the first insertion.
      if (page) open.set(owner, page);
      else open.delete(owner);
      const top = [...open.values()].at(-1);
      onChange(tab, top ? { ...top, tab, depth: open.size } : null);
    };
  }, [tab, onChange]);
  return <SubpageContext.Provider value={publish}>{children}</SubpageContext.Provider>;
}

/** `true` when the window around shows the name and the way back: the caller paints none. */
export function useSettingsSubpage({ title, parent, onBack }: Page): boolean {
  const publish = useContext(SubpageContext);
  const back = useRef(onBack);
  back.current = onBack;
  // Before the paint: the list the page comes from must not show above it for a frame.
  useLayoutEffect(() => {
    if (!publish) return;
    publish(back, { title, parent, onBack: () => back.current() });
  }, [publish, title, parent]);
  useLayoutEffect(() => (publish ? () => publish(back, null) : undefined), [publish]);
  return publish !== null;
}
