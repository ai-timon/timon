'use client';

/** The two pages behind the account's "Sign-in" rows: another address, another password. */
import { useState, type FormEvent, type ReactElement } from 'react';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/kit/actions/button';
import { IconButton } from '@/components/kit/actions/icon-button';
import { Input } from '@/components/kit/actions/input';
import { SettingsSubpageView } from '@/components/settings/settings-pane';
import { confirmEmailLink } from '@/lib/confirm-email-link';
import { t } from '@/lib/i18n';

const MIN_PASSWORD = 8;

export async function readError(response: Response, fallback: string): Promise<string> {
  const body = await response.json().catch(() => ({}));
  return (body as { error?: string }).error ?? fallback;
}

/**
 * Moving the login identity.
 *
 * The daemon parks the address until the confirmation link is followed, and
 * there is no mailer in the product — invitations are handed over the same
 * way. So the link is shown here to be copied and sent; nothing pretends an
 * email went out. Every superadmin is notified daemon-side.
 */
export function EmailPage({ current, parent, onBack }: { current: string; parent: string; onBack: () => void }): ReactElement {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch('/api/ui/auth/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, current_password: password }),
      });
      if (!response.ok) {
        toast.error(await readError(response, t('profile.emailError')));
        return;
      }
      const body = await response.json() as { token: string };
      setLink(confirmEmailLink(window.location.origin, body.token));
      setPassword('');
      toast.success(t('profile.emailRequested'));
    } catch (error) {
      // Without this the request just fails silently: `finally` clears the
      // spinner and nothing on screen changes.
      toast.error((error as Error).message || t('profile.emailError'));
    } finally {
      setBusy(false);
    }
  }

  const copy = () => {
    if (!link) return;
    void navigator.clipboard.writeText(link)
      .then(() => toast.success(t('profile.emailLinkCopied')))
      .catch(() => toast.error(t('profile.emailLinkCopyFailed')));
  };

  return (
    <SettingsSubpageView title={t('profile.emailTitle')} parent={parent} onBack={onBack}>
      <p className="m-0 px-1 text-kit-ui text-kit-foreground-2">{t('profile.emailDescription')}</p>
      <form className="flex flex-col gap-5" onSubmit={(event) => { void submit(event); }}>
        <div className="flex flex-col gap-5 rounded-kit-card bg-kit-surface-1 p-4">
          <Input label={t('profile.newEmail')} help={`${t('profile.currentEmail')} ${current}`} type="email" autoComplete="email"
            value={email} onChange={(event) => { setEmail(event.target.value); }} />
          <Input label={t('session.currentPassword')} type="password" autoComplete="current-password"
            value={password} onChange={(event) => { setPassword(event.target.value); }} />
        </div>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={busy || !email.trim() || password.length === 0}>
            {busy ? t('profile.emailSending') : t('profile.emailSubmit')}
          </Button>
        </div>
      </form>
      {link && (
        <div className="flex flex-col gap-3 rounded-kit-card bg-kit-surface-1 p-4">
          <p role="status" className="m-0 text-kit-small text-kit-foreground-2">{t('profile.emailLinkHint')}</p>
          <div className="flex min-w-0 items-center gap-1 rounded-kit-control bg-kit-surface-sunken py-1 pe-1 ps-4">
            <span dir="ltr" className="min-w-0 flex-1 select-all break-all text-kit-ui text-kit-foreground">{link}</span>
            <IconButton size="sm" icon={<Copy />} className="text-kit-muted-foreground" aria-label={t('profile.emailLinkCopy')} onClick={copy} />
          </div>
        </div>
      )}
    </SettingsSubpageView>
  );
}

/**
 * secu-9 — self-service password rotation.
 *
 * Deliberately minimal and reachable by ANY signed-in account: the whole
 * point of the finding is that needing a superadmin to rotate a password
 * pushes people towards sharing credentials. Every other session of the
 * account is dropped daemon-side, so the form warns about it.
 */
export function PasswordPage({ parent, onBack }: { parent: string; onBack: () => void }): ReactElement {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ on: 'next' | 'confirm'; text: string } | null>(null);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (next.length < MIN_PASSWORD) { setError({ on: 'next', text: t('session.passwordTooShort', { min: String(MIN_PASSWORD) }) }); return; }
    if (next !== confirm) { setError({ on: 'confirm', text: t('session.passwordMismatch') }); return; }
    setError(null);
    setBusy(true);
    try {
      const response = await fetch('/api/ui/auth/password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ current_password: current, password: next }),
      });
      if (!response.ok) {
        toast.error(await readError(response, t('session.passwordError')));
        return;
      }
      toast.success(t('session.passwordChanged'));
      onBack();
    } catch (failure) {
      toast.error((failure as Error).message || t('session.passwordError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsSubpageView title={t('session.changePassword')} parent={parent} onBack={onBack}>
      <form className="flex flex-col gap-5" onSubmit={(event) => { void submit(event); }}>
        <div className="flex flex-col gap-5 rounded-kit-card bg-kit-surface-1 p-4">
          <Input label={t('session.currentPassword')} type="password" autoComplete="current-password"
            value={current} onChange={(event) => { setCurrent(event.target.value); }} />
          <Input label={t('session.newPassword')} help={t('session.passwordHint')} type="password" autoComplete="new-password"
            error={error?.on === 'next' ? error.text : undefined}
            value={next} onChange={(event) => { setNext(event.target.value); setError(null); }} />
          <Input label={t('session.confirmPassword')} type="password" autoComplete="new-password"
            error={error?.on === 'confirm' ? error.text : undefined}
            value={confirm} onChange={(event) => { setConfirm(event.target.value); setError(null); }} />
        </div>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={busy || current.length === 0 || next.length === 0}>
            {busy ? t('session.passwordSaving') : t('session.changePassword')}
          </Button>
        </div>
      </form>
    </SettingsSubpageView>
  );
}
