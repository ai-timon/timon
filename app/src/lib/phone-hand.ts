'use client';

/**
 * The hand that holds the phone: the side of the button that opens the agents
 * (`components/phone-wheel.tsx`), and how high the person moved it. It describes the device, not the account nor
 * the machine, hence plain `localStorage` keys like push-to-talk's.
 */

import { useSyncExternalStore } from 'react';

export const PHONE_HANDS = ['right', 'left'] as const;
export type PhoneHand = (typeof PHONE_HANDS)[number];

export const PHONE_HAND_LS = 'timon.phone.hand';

/** Apart from the hand, which an older Timon on this phone still reads. */
export const PHONE_HEIGHT_LS = 'timon.phone.height';

/** `height`: of the middle of the button in the window, from 0 to 1; `null` in its corner. */
export type PhonePlace = { hand: PhoneHand; height: number | null };

const readPhoneHand = (raw: string | null): PhoneHand => (raw === 'left' ? 'left' : 'right');

function readPhoneHeight(raw: string | null): number | null {
  const height = Number(raw);
  return height > 0 && height < 1 ? height : null;
}

let snapshot: PhonePlace | null = null;
const listeners = new Set<() => void>();

function current(): PhonePlace {
  if (snapshot === null) {
    try {
      snapshot = { hand: readPhoneHand(window.localStorage.getItem(PHONE_HAND_LS)), height: readPhoneHeight(window.localStorage.getItem(PHONE_HEIGHT_LS)) };
    } catch { snapshot = { hand: 'right', height: null }; }
  }
  return snapshot;
}

function emit(): void {
  for (const listener of [...listeners]) listener();
}

/** Another window of this device changed it. */
function onStorage(event: StorageEvent): void {
  if (event.key !== null && event.key !== PHONE_HAND_LS && event.key !== PHONE_HEIGHT_LS) return;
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

export function setPhonePlace(place: PhonePlace): void {
  snapshot = place;
  try {
    window.localStorage.setItem(PHONE_HAND_LS, place.hand);
    if (place.height === null) window.localStorage.removeItem(PHONE_HEIGHT_LS);
    else window.localStorage.setItem(PHONE_HEIGHT_LS, String(place.height));
  } catch { /* storage refused: kept for this page */ }
  emit();
}

/** The other side, at the same height. */
export function setPhoneHand(hand: PhoneHand): void {
  setPhonePlace({ ...current(), hand });
}

/** Back in its corner, on the same side. */
export function resetPhoneHeight(): void {
  setPhonePlace({ ...current(), height: null });
}

export function usePhoneHand(): PhoneHand {
  return useSyncExternalStore(subscribe, () => current().hand, () => 'right');
}

export function usePhoneHeight(): number | null {
  return useSyncExternalStore(subscribe, () => current().height, () => null);
}
