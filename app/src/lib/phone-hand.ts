'use client';

/**
 * The hand that holds the phone: the side of the button that opens the agents
 * (`components/phone-wheel.tsx`). It describes the device, not the account nor
 * the machine, hence a plain `localStorage` key like push-to-talk's.
 */

import { useSyncExternalStore } from 'react';

export const PHONE_HANDS = ['right', 'left'] as const;
export type PhoneHand = (typeof PHONE_HANDS)[number];

export const PHONE_HAND_LS = 'timon.phone.hand';

const readPhoneHand = (raw: string | null): PhoneHand => (raw === 'left' ? 'left' : 'right');

let snapshot: PhoneHand | null = null;
const listeners = new Set<() => void>();

function current(): PhoneHand {
  if (snapshot === null) {
    try { snapshot = readPhoneHand(window.localStorage.getItem(PHONE_HAND_LS)); } catch { snapshot = 'right'; }
  }
  return snapshot;
}

function emit(): void {
  for (const listener of [...listeners]) listener();
}

/** Another window of this device changed it. */
function onStorage(event: StorageEvent): void {
  if (event.key !== null && event.key !== PHONE_HAND_LS) return;
  snapshot = null;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

export function setPhoneHand(hand: PhoneHand): void {
  snapshot = hand;
  try { window.localStorage.setItem(PHONE_HAND_LS, hand); } catch { /* storage refused: kept for this page */ }
  emit();
}

export function usePhoneHand(): PhoneHand {
  return useSyncExternalStore(subscribe, current, () => 'right');
}
