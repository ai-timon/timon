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
};

type Publish = (page: Omit<SettingsSubpage, 'tab'> | null) => void;

const SubpageContext = createContext<Publish | null>(null);

/** Around the pane of one tab: what it publishes is known to come from there. */
export function SettingsSubpageScope({ tab, onChange, children }: {
  tab: string;
  /** Stable. `null`: the pane is back on its first page. */
  onChange: (tab: string, page: SettingsSubpage | null) => void;
  children: ReactNode;
}): ReactElement {
  const publish = useMemo<Publish>(() => (page) => onChange(tab, page && { ...page, tab }), [tab, onChange]);
  return <SubpageContext.Provider value={publish}>{children}</SubpageContext.Provider>;
}

/** `true` when the window around shows the name and the way back: the caller paints none. */
export function useSettingsSubpage({ title, parent, onBack }: Omit<SettingsSubpage, 'tab'>): boolean {
  const publish = useContext(SubpageContext);
  const back = useRef(onBack);
  back.current = onBack;
  // Before the paint: the list the page comes from must not show above it for a frame.
  useLayoutEffect(() => {
    if (!publish) return;
    publish({ title, parent, onBack: () => back.current() });
  }, [publish, title, parent]);
  useLayoutEffect(() => (publish ? () => publish(null) : undefined), [publish]);
  return publish !== null;
}
