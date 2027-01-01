import React from 'react';

/**
 * Hover, press and focus last as long as the pointer: these rules hold them
 * still so a page can show them side by side. Only the gallery needs them, a
 * component already answers the real pointer and the real keyboard.
 */
const HELD = `
[data-show=hover] [class*='--kit-fill:']{background-color:color-mix(in srgb,var(--kit-fill),var(--kit-foreground) var(--kit-state-hover))!important}
[data-show=press] [class*='--kit-fill:']{background-color:color-mix(in srgb,var(--kit-fill),var(--kit-foreground) var(--kit-state-press))!important;transform:scale(.98)}
[data-show=hover] [class*='--kit-field-hover']{background-color:color-mix(in srgb,var(--kit-fill),var(--kit-foreground) var(--kit-field-hover))!important}
[data-show=focus] :is(button,textarea,input:not([type=range])):not([tabindex='-1']),[data-show=focus] .thumb{outline:2px solid var(--kit-ring)!important;outline-offset:2px}
[data-show=focus] input[type=radio]:not(:checked){outline:0!important}
[data-show=focus] [role=radio]{outline-offset:0!important}
[data-row] [data-show=press] button{transform:scale(.99)}
[data-row] [data-show=focus] button{outline-offset:-2px!important}
[data-show=hover] .halo{background:color-mix(in srgb,var(--kit-foreground) var(--kit-state-hover),transparent)}
[data-show=press] .halo{background:color-mix(in srgb,var(--kit-foreground) var(--kit-state-press),transparent)}
[data-show=press] .thumb{background:var(--kit-foreground);transform:translateX(-50%) scale(1.125)}
[data-show=hover] input:is([type=checkbox],[type=radio]){filter:brightness(1.1)}
[data-show=hover] [data-time]{color:var(--kit-muted-foreground)}
[data-show=press] [data-secondary]{color:var(--kit-foreground-2)}
`;

export function Note({ children }: React.PropsWithChildren) {
  return <span style={{ fontSize: 12, lineHeight: '16px', color: 'var(--kit-faint-foreground)' }}>{children}</span>;
}

/** One example, with what it shows written under it. */
export function Show({ as, note, fill, children }: React.PropsWithChildren<{
  as?: 'hover' | 'press' | 'focus'; note?: React.ReactNode;
  /** Takes the whole width: a field, a row. */
  fill?: boolean;
}>) {
  return <div data-show={as} style={{ display: 'grid', gap: 8, minWidth: 0, marginInlineEnd: fill ? 0 : 8, justifyItems: fill ? 'stretch' : 'start', alignContent: 'start' }}>
    {as && <style>{HELD}</style>}
    {children}
    {note && <Note>{note}</Note>}
  </div>;
}

/** As many equal columns as fit, never narrower than `min`. */
export function Columns({ min = 260, children }: React.PropsWithChildren<{ min?: number }>) {
  return <div style={{ display: 'grid', width: '100%', minWidth: 0, gap: '24px 20px', alignItems: 'start',
    gridTemplateColumns: `repeat(auto-fill,minmax(min(${min}px,100%),1fr))` }}>{children}</div>;
}

const surfaces = { card: 'var(--kit-surface-1)', island: 'var(--kit-surface-0)', frame: 'var(--kit-chrome)' };

/** A surface of the app: a card in an island, or the frame around the islands. */
export function Surface({ on = 'card', title, pad = 16, children }: React.PropsWithChildren<{ on?: keyof typeof surfaces; title?: string; pad?: number }>) {
  return <div style={{ display: 'grid', minWidth: 0, gap: 16, alignContent: 'start', gridTemplateColumns: 'minmax(0,1fr)',
    padding: pad, background: surfaces[on], borderRadius: 'var(--kit-radius-card)' }}>
    {title && <h4 style={{ fontSize: 14, fontWeight: 600 }}>{title}</h4>}
    {children}
  </div>;
}

export function Line({ gap = 12, children }: React.PropsWithChildren<{ gap?: number }>) {
  return <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap, minWidth: 0 }}>{children}</div>;
}
