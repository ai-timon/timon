'use client';

import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { usePhoneBarHost } from '@/lib/phone-bar';

/**
 * Keeps `children` on the single bar of a phone (`lib/phone-bar.ts`) while the
 * widget they belong to waits in the menu. Everywhere else they are painted in
 * place, or not at all with `only`: for what the widget already shows there.
 */
export function PhoneBarItem({ children, only = false }: { children?: ReactNode; only?: boolean }): ReactNode {
  const host = usePhoneBarHost('items');
  if (host) return createPortal(children, host);
  return only ? null : children;
}
