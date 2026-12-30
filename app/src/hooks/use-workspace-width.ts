'use client';

import { useLayoutEffect, useState } from 'react';

/** Measures the available content width, including changes when the nav is pinned. */
export function useWorkspaceWidth(includesNav: boolean, workspace = false) {
  const [element, measure] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);
  const [gap, setGap] = useState(8);
  useLayoutEffect(() => {
    if (!element) return;
    const read = () => {
      const style = getComputedStyle(element);
      const nav = includesNav ? Number.parseFloat(style.getPropertyValue('--timon-nav-w')) || 0 : 0;
      const gutter = Number.parseFloat(style.getPropertyValue('--timon-island-gap')) || 8;
      const edge = workspace && window.matchMedia('(min-width: 768px)').matches ? gutter : 0;
      setWidth(Math.max(0, element.getBoundingClientRect().width - nav - edge));
      if (workspace) setGap(gutter);
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const resize = new ResizeObserver(read);
    resize.observe(element);
    const nav = includesNav && typeof MutationObserver !== 'undefined' ? new MutationObserver(read) : null;
    nav?.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    return () => { resize.disconnect(); nav?.disconnect(); };
  }, [element, includesNav, workspace]);
  return { width, gap, measure };
}
