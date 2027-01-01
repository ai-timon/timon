import React from 'react';

/** As many equal columns as fit, none narrower than `min`: the states of a component, side by side. */
export function Board({ min = 288, gap = 24, children }: React.PropsWithChildren<{ min?: number; gap?: number }>) {
  return <div style={{ display: 'grid', width: '100%', minWidth: 0, gap, alignItems: 'start',
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(' + min + 'px, 100%), 1fr))' }}>{children}</div>;
}

/** One state, and what it is written under it. */
export function State({ name, note, wide, children }: React.PropsWithChildren<{ name: string; note?: string; wide?: boolean }>) {
  return <div style={{ display: 'grid', gap: 10, minWidth: 0, gridTemplateColumns: 'minmax(0,1fr)', gridColumn: wide ? '1 / -1' : undefined }}>
    {children}
    <span style={{ fontSize: 12, lineHeight: '17px', color: 'var(--kit-muted-foreground)' }}>
      <b style={{ fontWeight: 600, color: 'var(--kit-foreground-2)' }}>{name}</b>{note && ' · ' + note}
    </span>
  </div>;
}

/** The background a piece is meant to sit on, when it is not the island's own. */
export function On({ fill, pad = 16, radius = 'var(--kit-radius-card)', style, children }: React.PropsWithChildren<{
  fill: string; pad?: number | string; radius?: string; style?: React.CSSProperties;
}>) {
  return <div style={{ minWidth: 0, padding: pad, borderRadius: radius, background: 'var(--kit-' + fill + ')', ...style }}>{children}</div>;
}

/** The bottom of a phone, 390 wide: where a sheet or the composer sits. */
export function PhoneBottom({ height, children }: React.PropsWithChildren<{ height?: number }>) {
  return <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', width: '100%', maxWidth: 390, minHeight: height,
    overflow: 'hidden', borderRadius: 'var(--kit-radius-island)', background: 'var(--kit-chrome)' }}>{children}</div>;
}
