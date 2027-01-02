'use client';

/**
 * The host's own sign-in of a provider, done in the app (TODO #426): the
 * daemon runs the provider's CLI and its page and its code show
 * here — the same steps as an added account (`AccountLoginPrompt`), so a
 * beginner never opens a terminal. `login` signs in into Timon's folder,
 * `token` mints a long-lived token. The flow starts when the dialog opens and
 * is cancelled when it closes before the end.
 */
import type { ReactElement } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AccountLoginPrompt } from '@/components/settings/backend-accounts-settings';
import { cancelHostFlow, readHostFlow, sendHostFlowCode, startHostFlow, type HostFlowKind } from '@/lib/host-sign-in';
import { t } from '@/lib/i18n';
import { useSignInFlow } from '@/lib/use-sign-in-flow';

const POLL_MS = 1000;

export function HostSignInDialog({ backend, name, kind, open, onOpenChange, onDone }: {
  /** The backend whose host sign-in this is (`claude`). */
  backend: string;
  /** The provider's name, for the title. */
  name: string;
  kind: HostFlowKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The flow succeeded: the surface reads its state again. */
  onDone: () => void;
}): ReactElement {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-host-sign-in={kind}>
        <DialogHeader>
          <DialogTitle className="text-kit-ui">
            {kind === 'login' ? t('hostSignIn.login.title', { name }) : t('hostSignIn.token.title')}
          </DialogTitle>
          <DialogDescription className="text-kit-small leading-relaxed">
            {kind === 'login' ? t('hostSignIn.login.description') : t('hostSignIn.token.description')}
          </DialogDescription>
        </DialogHeader>
        {open ? <HostFlow backend={backend} name={name} kind={kind} onClose={() => onOpenChange(false)} onDone={onDone} /> : null}
      </DialogContent>
    </Dialog>
  );
}

/** The same steps unfolded under a row of Settings, which opens no window over itself. Mounted while it is open. */
export function HostSignInPanel({ backend, name, kind, onClose, onDone }: {
  backend: string;
  name: string;
  kind: HostFlowKind;
  onClose: () => void;
  onDone: () => void;
}): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-3 py-1" data-host-sign-in={kind}>
      <div className="flex flex-col gap-1">
        <h4 className="m-0 text-kit-ui font-semibold text-kit-foreground">{kind === 'login' ? t('hostSignIn.login.title', { name }) : t('hostSignIn.token.title')}</h4>
        <p className="m-0 text-kit-small text-kit-muted-foreground">{kind === 'login' ? t('hostSignIn.login.description') : t('hostSignIn.token.description')}</p>
      </div>
      {/* Keyed: another kind is another flow. */}
      <HostFlow key={kind} backend={backend} name={name} kind={kind} onClose={onClose} onDone={onDone} />
    </div>
  );
}

/** One flow, from its start to its verdict. Leaving it cancels it. */
function HostFlow({ backend, name, kind, onClose, onDone }: {
  backend: string; name: string; kind: HostFlowKind; onClose: () => void; onDone: () => void;
}): ReactElement {
  const { login, problem, over, code, setCode, busy, submit, retry } = useSignInFlow(`host:${backend}/${kind}`, {
    start: () => startHostFlow(backend, kind),
    read: () => readHostFlow(backend, kind),
    sendCode: (pasted) => sendHostFlowCode(backend, kind, pasted),
    cancel: () => cancelHostFlow(backend, kind),
    onConnected: (signedIn) => {
      toast.success(kind === 'login' ? t('hostSignIn.login.done', { name, identity: signedIn.identity ?? '' }) : t('hostSignIn.token.done'));
      onDone();
    },
  }, POLL_MS);

  return (
    <div className="space-y-3" data-host-flow-state={problem !== null ? 'failed' : login?.state ?? 'starting'}>
      <AccountLoginPrompt
        login={login}
        problem={problem}
        code={code}
        busy={busy}
        onCode={setCode}
        onSubmit={() => void submit()}
        onRetry={retry}
        onClose={onClose}
        signInWith={t('hostSignIn.signInWith', { name })}
        connected={kind === 'token' ? t('hostSignIn.token.done') : t('hostSignIn.login.done', { name, identity: login?.identity ?? '' })}
      />
      {login?.state === 'connected' ? (
        <Button type="button" size="sm" className="h-7 text-kit-small" onClick={onClose}>{t('backendAccounts.login.close')}</Button>
      ) : null}
      {!over ? (
        <Button type="button" size="sm" variant="ghost" className="h-7 text-kit-small" onClick={onClose}>
          {t('backendAccounts.login.cancel')}
        </Button>
      ) : null}
    </div>
  );
}
