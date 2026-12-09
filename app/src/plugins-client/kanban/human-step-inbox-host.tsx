'use client';

/**
 * The board's inbox of person's steps (`human-step-inbox.tsx`), with the step
 * the address names (`?human-step=<id>`, where its notification leads:
 * `lib/notification-href.ts`) opened at once. Closing that dialog takes the
 * parameter out of the address and leaves the board as it was.
 */
import type { ReactElement } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMe } from '@/hooks/use-me';
import { actingUser } from '@/lib/auth';
import { HumanStepInbox } from './human-step-inbox';

export const HUMAN_STEP_PARAM = 'human-step';

const STEP_ID = /^[0-9a-f-]{36}$/i;

export function HumanStepInboxHost({ onAnswered }: { onAnswered?: () => void }): ReactElement | null {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const me = useMe();
  // Null outside a page's router (a board mounted on its own, its tests).
  const raw = params?.get(HUMAN_STEP_PARAM) ?? null;
  const linkedId = raw && STEP_ID.test(raw) ? raw : null;
  const clear = () => {
    const next = new URLSearchParams(params?.toString() ?? '');
    next.delete(HUMAN_STEP_PARAM);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  };
  return <HumanStepInbox userId={actingUser(me)?.id ?? null} linkedId={linkedId} onLinkClosed={clear} onAnswered={onAnswered} />;
}
