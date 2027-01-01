'use client';

/**
 * The account in Settings: who is signed in, at the top of the nav, and
 * signing out, at the foot of their page. It used to be an avatar menu in the
 * app's nav; that one keeps navigation, and everything about "me" lives with
 * the other preferences.
 */
import { useState, type ReactElement } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/kit/actions/button';
import { Avatar } from '@/components/kit/display/avatar';
import { Count } from '@/components/kit/display/count';
import { ListRow } from '@/components/kit/display/list-row';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { NavItem } from '@/components/kit/overlays/nav-item';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { cn } from '@/components/kit/cn';
import { useMe } from '@/hooks/use-me';
import type { PublicUser } from '@/lib/auth';
import { forgetAllChatMissions } from '@/lib/chat-mission-cache';
import { forgetAccountPrivateStorage } from '@/lib/account-private-storage';
import { clearSettingsDrafts } from '@/lib/settings-drafts';
import { t } from '@/lib/i18n';

const nameOf = (user: PublicUser): string => user.name.trim() || user.email;

/** The signed-in account, over the categories. Opens its page. */
export function SettingsAccountEntry({ variant, active, waiting = 0, onSelect }: {
  variant: 'full' | 'rail' | 'page';
  /** Plugins waiting for this account's answer. */
  waiting?: number;
  active: boolean;
  onSelect: () => void;
}): ReactElement | null {
  const user = useMe()?.user;
  if (!user) return null;
  const name = nameOf(user);
  const told = waiting > 0 ? t('session.pluginLinksWaiting', { count: waiting }) : undefined;
  if (variant === 'rail') {
    return (
      <NavItem href="?settings=profile" variant="rail" label={t('session.account')} active={active} count={waiting} countLabel={told} attention
        icon={<Avatar name={name} src={user.avatar_url ?? undefined} size="dense" decorative />}
        onClick={(event) => { event.preventDefault(); onSelect(); }} />
    );
  }
  return (
    <ListRow title={name} subtitle={t('session.account')} variant={active ? 'selected' : 'default'} onClick={onSelect}
      head={<Avatar name={name} src={user.avatar_url ?? undefined} decorative />}
      time={told && <><Count value={waiting} attention aria-hidden="true" /><span className="sr-only">{told}</span></>}
      className={cn('shrink-0 [&>span:last-child]:mt-0 [&>span:last-child]:self-center', variant === 'page' ? 'rounded-kit-card [--kit-fill:var(--kit-surface-1)]' : active && '[--kit-fill:var(--kit-surface-0)]')} />
  );
}

/** Signing out, in its own group at the foot of the account's page. */
export function SettingsSession(): ReactElement | null {
  const user = useMe()?.user;
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  async function logout(): Promise<void> {
    setBusy(true);
    try {
      await fetch('/api/ui/auth/logout', { method: 'POST' });
      // A soft navigation keeps this module alive for whoever signs in next.
      forgetAllChatMissions();
      clearSettingsDrafts();
      // And the browser's storage outlives the session: drafts, recalled prompts, picked accounts.
      forgetAccountPrivateStorage();
      router.replace('/login');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsSection>
      <SettingsRow variant="action" title={nameOf(user)} description={user.email}
        control={(props) => <Button {...props} aria-labelledby={undefined} size="sm" disabled={busy} onClick={() => { void logout(); }}>{t('session.logout')}</Button>} />
    </SettingsSection>
  );
}
