'use client';

/**
 * The account's own page: name, picture, login email, password, the
 * plugins acting for the account (`AccountLinksSettings`), the licence key of
 * the instance (`LicenseSection`), and who the account uses Timon for, with the
 * partner program application of an agency (`AgencyOfferRow`).
 *
 * Reachable by EVERY signed-in account (see `SELF_SERVICE_PAGES`), for the
 * same reason password rotation is: an identity one has to ask a superadmin to
 * edit is an identity people end up sharing.
 *
 * The email is the one field that does not save on the spot — see `EmailPage`.
 */

import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/kit/actions/button';
import { IconButton } from '@/components/kit/actions/icon-button';
import { Input } from '@/components/kit/actions/input';
import { Avatar } from '@/components/kit/display/avatar';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { Menu } from '@/components/kit/overlays/menu';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { LogoCropDialog, type LogoCropSource } from '@/components/logo-crop-dialog';
import { AccountLinksSettings } from '@/components/plugin-permissions/account-links-settings';
import { AgencyOfferRow } from '@/components/settings/agency-offer-row';
import { PaneNote, PaneSkeleton } from '@/components/settings/settings-pane';
import { joinName, splitName } from '@/components/user-avatar';
import { refreshMe, useMe } from '@/hooks/use-me';
import type { PublicUser } from '@/lib/auth';
import { t } from '@/lib/i18n';
import { MAX_IMAGE_UPLOAD_BYTES } from '@/lib/image-upload';
import { ConfirmEmailRow } from './confirm-email-row';
import { LicenseSection } from './license-section';
import { EmailPage, PasswordPage, readError } from './sign-in-pages';

async function patchProfile(body: Record<string, unknown>, success: string): Promise<void> {
  const response = await fetch('/api/ui/auth/profile', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await readError(response, t('profile.saveError')));
  await refreshMe();
  toast.success(success);
}

const report = (error: unknown): void => { toast.error(error instanceof Error ? error.message : t('profile.saveError')); };

function PictureRow({ user }: { user: PublicUser }): ReactElement {
  const [source, setSource] = useState<LogoCropSource | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const picture = user.avatar_url;

  function pick(picked: File | null | undefined): void {
    if (!picked) return;
    if (!picked.type.startsWith('image/')) { toast.error(t('profile.imageInvalid')); return; }
    if (picked.size > MAX_IMAGE_UPLOAD_BYTES) { toast.error(t('profile.imageTooLarge')); return; }
    // A profile picture is shown in a circle too: same framing dialog, same
    // zoom and background controls as a project logo or an agent avatar.
    setSource(picked);
  }

  return (
    <SettingsRow
      variant="action"
      title={t('profile.pictureTitle')}
      description={t('profile.identityDescription')}
      head={<Avatar name={user.name.trim() || user.email} src={picture ?? undefined} decorative />}
      aside={picture ? (
        <Menu title={t('profile.pictureTitle')} trigger={<IconButton size="sm" icon={<MoreHorizontal />} className="text-kit-muted-foreground" aria-label={t('providerPage.more')} />}
          groups={[{ items: [
            { label: t('profile.avatarAdjust'), onSelect: () => setSource(picture) },
            { label: t('profile.avatarRemove'), danger: true, onSelect: () => { void patchProfile({ avatar_url: null }, t('profile.avatarRemoved')).catch(report); } },
          ] }]} />
      ) : undefined}
      control={() => <>
        <input ref={file} type="file" accept="image/*" className="hidden" aria-hidden="true" tabIndex={-1}
          onChange={(event) => { pick(event.target.files?.[0]); event.target.value = ''; }} />
        <Button size="sm" disabled={source !== null} onClick={() => file.current?.click()}>{t(picture ? 'profile.avatarReplace' : 'profile.avatarUpload')}</Button>
        <LogoCropDialog
          source={source}
          endpoint="/api/uploads/avatars"
          onCancel={() => setSource(null)}
          onUploaded={(url) => {
            setSource(null);
            void patchProfile({ avatar_url: url }, t('profile.avatarSaved')).catch(report);
          }}
        />
      </>}
    />
  );
}

/**
 * One half of the name. Saved on leaving the field, or on Enter. The field
 * stays open while it saves: disabling it would take the focus, and what is
 * being typed, from someone who has just moved on to the other half.
 */
function NameRow({ title, autoComplete, value, onSave }: {
  title: string;
  autoComplete: string;
  value: string;
  /** `false`: refused, the field goes back to the saved name. */
  onSave: (value: string) => Promise<boolean>;
}): ReactElement {
  const [draft, setDraft] = useState(value);
  const saved = useRef(value);
  /** The last value sent, so that Enter then leaving the field saves once. */
  const asked = useRef(value);
  const pending = useRef(0);
  // The saved name is the source of truth: another tab, or a superadmin
  // renaming the account, must not be overwritten by a stale draft. The answer
  // to this field's own save leaves alone what was typed since.
  useEffect(() => {
    saved.current = value;
    if (pending.current > 0 || value === asked.current) return;
    asked.current = value;
    setDraft(value);
  }, [value]);
  const commit = async (): Promise<void> => {
    const next = draft.trim();
    setDraft(next);
    if (next === asked.current) return;
    asked.current = next;
    pending.current += 1;
    const done = await onSave(next);
    pending.current -= 1;
    if (done || asked.current !== next) return;
    asked.current = saved.current;
    setDraft((now) => (now.trim() === next ? saved.current : now));
  };
  return (
    <SettingsRow variant="select" title={title} control={(p) => (
      <div className="w-56 max-w-full">
        <Input {...p} size="sm" autoComplete={autoComplete} value={draft}
          onChange={(event) => setDraft(event.target.value)} onBlur={() => void commit()}
          onKeyDown={(event) => { if (event.key === 'Enter') void commit(); }} />
      </div>
    )} />
  );
}

type NameHalves = ReturnType<typeof splitName>;

export function IdentitySection({ user }: { user: PublicUser }): ReactElement {
  // The halves as typed here, before and after the last save. The account holds
  // one name: cutting it again would move the "Pierre" of "Jean Pierre" into the
  // last name while that one is being typed.
  const [typed, setTyped] = useState<readonly NameHalves[]>([]);
  const shown = typed.find((halves) => joinName(halves.first, halves.last) === user.name) ?? splitName(user.name);
  const saved = useRef(shown);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => { saved.current = shown; });

  // One at a time: a save sends the whole name, so the second half has to be
  // joined to what the first one left, or it would put the old one back.
  function save(half: Partial<NameHalves>): Promise<boolean> {
    const run = async (): Promise<boolean> => {
      const next = { ...saved.current, ...half };
      const name = joinName(next.first, next.last);
      if (!name) { toast.error(t('profile.nameRequired')); return false; }
      setTyped([saved.current, next]);
      try {
        await patchProfile({ name }, t('profile.saved'));
        saved.current = next;
        return true;
      } catch (error) {
        report(error);
        return false;
      }
    };
    const result = queue.current.then(run);
    queue.current = result;
    return result;
  }

  return (
    <SettingsSection title={t('profile.identityTitle')}>
      <PictureRow user={user} />
      <NameRow title={t('profile.firstName')} autoComplete="given-name" value={shown.first} onSave={(first) => save({ first })} />
      <NameRow title={t('profile.lastName')} autoComplete="family-name" value={shown.last} onSave={(last) => save({ last })} />
    </SettingsSection>
  );
}

/** `embedded`: inside Settings, which has its own title, margins and scroll. `children`: what Settings adds under the account. */
export function ProfileClient({ embedded = false, children }: { embedded?: boolean; children?: ReactNode }): ReactElement {
  const me = useMe();
  const user = me?.user;
  const [page, setPage] = useState<'email' | 'password' | 'license' | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const back = () => setPage(null);
  const parent = t(embedded ? 'session.account' : 'profile.title');

  let content: ReactNode;
  if (!user) content = embedded ? <PaneSkeleton rows={4} /> : <PaneNote>{t('route.loading')}</PaneNote>;
  else if (page === 'email') content = <EmailPage current={user.email} parent={parent} onBack={back} />;
  else if (page === 'password') content = <PasswordPage parent={parent} onBack={back} />;
  else {
    const license = <LicenseSection canEdit={user.is_superadmin} embedded={embedded} entering={page === 'license'} onEntering={(entering) => setPage(entering ? 'license' : null)} />;
    const links = <AccountLinksSettings reading={link} onRead={setLink} parent={parent} />;
    content = page === 'license' ? license : link !== null ? links : <>
      <IdentitySection user={user} />
      <SettingsSection title={t('profile.signInTitle')}>
        {me?.emailUnverified === true && <ConfirmEmailRow email={user.email} />}
        <SettingsRow variant="link" title={t('profile.emailTitle')} description={user.email} onOpen={() => setPage('email')} />
        <SettingsRow variant="link" title={t('session.changePassword')} onOpen={() => setPage('password')} />
      </SettingsSection>
      {links}
      {license}
      <AgencyOfferRow />
      {children}
    </>;
  }

  if (embedded) return <div className="flex min-w-0 flex-col gap-5">{content}</div>;
  return (
    <div className="relative z-[1] h-full overflow-auto px-4 pb-8 pt-5 sm:px-7">
      <div className="mx-auto flex max-w-[720px] flex-col gap-5">
        {page === null && link === null && <h1 className="m-0 text-kit-h1 text-kit-foreground">{t('profile.title')}</h1>}
        {content}
      </div>
    </div>
  );
}
