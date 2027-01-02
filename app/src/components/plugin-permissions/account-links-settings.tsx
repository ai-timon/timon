'use client';

/**
 * The plugins acting for the signed-in person, on their account's page: a
 * list, and the page of one link, where a request is answered and a link in
 * force ended. The facts are the core's (see `account-link-dialog.tsx`); only
 * the plugin's own sentence is quoted as such.
 */
import { useEffect, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { Unlink } from 'lucide-react';
import { Button } from '@/components/kit/actions/button';
import { IconButton } from '@/components/kit/actions/icon-button';
import { SettingsRow } from '@/components/kit/display/settings-row';
import type { Status } from '@/components/kit/display/status-dot';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { PaneNote, PaneSkeleton, RowStatus, SettingsSubpageView } from '@/components/settings/settings-pane';
import { useInlineConfirm } from '@/components/settings/use-inline-confirm';
import { t } from '@/lib/i18n';
import { formatDateTime } from '@/lib/intl';
import type { PluginPublic } from '@/lib/plugin-gallery';
import { accountLinkActionLabel, accountLinkStatusText, answerAccountLink, isLiveAccountLink, type AccountLink } from '@/lib/plugin-account-links';
import { useAccountLinks } from '@/lib/use-account-links';
import { pluginSignatureLabel, useAccountLinkReview } from './account-link-dialog';

/** Plugin names for the rows; the id stands in while they load, or for a plugin since removed. */
function usePluginLabels(): ReadonlyMap<string, string> {
  const [labels, setLabels] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    const abort = new AbortController();
    void fetch('/api/ui/plugins', { cache: 'no-store', signal: abort.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { plugins?: Pick<PluginPublic, 'id' | 'label'>[] } | null) => {
        if (abort.signal.aborted || !Array.isArray(body?.plugins)) return;
        setLabels(new Map(body.plugins.flatMap(({ id, label }) => (label ? [[id, label] as const] : []))));
      })
      .catch(() => { /* the ids stay */ });
    return () => abort.abort();
  }, []);
  return labels;
}

const STATE: Readonly<Record<AccountLink['status'], Status>> = {
  active: 'done', pending: 'waiting', suspended: 'blocked', expired: 'idle', revoked: 'idle',
};

/** `reading`: the link whose page is open, held by the account's page, which then shows nothing else. */
export function AccountLinksSettings({ reading, onRead, parent }: {
  reading: string | null;
  onRead: (id: string | null) => void;
  parent: string;
}): ReactElement {
  const { links, error, reload } = useAccountLinks();
  const labels = usePluginLabels();
  const confirm = useInlineConfirm();
  const [saving, setSaving] = useState(false);
  const [answerError, setAnswerError] = useState<string | null>(null);
  const titleOf = (link: AccountLink): string => labels.get(link.pluginId) ?? link.pluginId;

  const open = reading === null ? undefined : links?.find(({ id }) => id === reading);
  // Gone meanwhile (the plugin was removed): back to the account.
  const lost = reading !== null && links !== null && !open;
  useEffect(() => { if (lost) onRead(null); }, [lost, onRead]);
  if (open) return <AccountLinkPage link={open} title={titleOf(open)} parent={parent} onBack={() => onRead(null)} onChanged={reload} />;

  async function revoke(link: AccountLink): Promise<void> {
    // A request is taken back without a question: nothing acts on it yet.
    if (link.status !== 'pending' && !await confirm.ask({
      title: t('accountLinks.settings.revokeConfirm', { name: titleOf(link) }), confirmLabel: t('accountLinks.revoke'), destructive: true,
    }, link.id)) return;
    setSaving(true);
    setAnswerError(null);
    try {
      await answerAccountLink(link.id, 'revoke');
    } catch (failure) {
      setAnswerError(failure instanceof Error ? failure.message : t('accountLinks.errors.answer'));
    } finally {
      setSaving(false);
      reload();
    }
  }

  const failure = error ?? answerError;
  return (
    <div className="flex flex-col gap-2" data-account-links-settings>
      {links === null && !error ? <PaneSkeleton rows={1} /> : (
        <SettingsSection title={t('accountLinks.settings.title')}>
          {links?.length
            ? links.map((link) => (
              <SettingsRow
                key={link.id}
                variant="link"
                data-account-link-row={link.id}
                data-status={link.status}
                title={titleOf(link)}
                description={<>
                  <bdi className="block truncate">{link.subject}</bdi>
                  <RowStatus state={STATE[link.status]}>{accountLinkStatusText(link)}</RowStatus>
                </>}
                aside={isLiveAccountLink(link) && link.status !== 'pending' ? (
                  <IconButton size="sm" icon={<Unlink />} className="relative text-kit-muted-foreground" disabled={saving}
                    aria-label={t('accountLinks.revokeOf', { name: titleOf(link) })} title={t('accountLinks.revoke')} onClick={() => { void revoke(link); }} />
                ) : undefined}
                below={confirm.question(link.id) ?? undefined}
                onOpen={() => onRead(link.id)}
              />
            ))
            : <p className="m-0 px-4 py-3 text-kit-ui text-kit-muted-foreground">{t('accountLinks.settings.empty')}</p>}
        </SettingsSection>
      )}
      {failure && <PaneNote role="alert">{failure}</PaneNote>}
    </div>
  );
}

function AccountLinkPage({ link, title, parent, onBack, onChanged }: {
  link: AccountLink;
  title: string;
  parent: string;
  onBack: () => void;
  onChanged: () => void;
}): ReactElement {
  const target = useMemo(() => ({ link }), [link]);
  const review = useAccountLinkReview(target, { onClose: onBack, onChanged });
  const confirm = useInlineConfirm();
  const { answerable, revocable, saving, data, loadError, answerError } = review;
  const signature = pluginSignatureLabel(data?.plugin ?? null);
  const until = formatDateTime(link.expiresAt, { dateStyle: 'medium', timeStyle: 'short' });
  const pending = link.status === 'pending';

  async function end(): Promise<void> {
    if (!pending && !await confirm.ask({
      title: t('accountLinks.settings.revokeConfirm', { name: title }), confirmLabel: t('accountLinks.revoke'), destructive: true,
    })) return;
    await review.answer('revoke');
  }

  return (
    <SettingsSubpageView title={title} parent={parent} onBack={onBack}>
      <div data-account-link={link.id} data-account-link-page={answerable ? 'request' : 'detail'} className="flex flex-col gap-5">
        <SettingsSection title={t('accountLinks.facts.actions')}>
          {link.actions.map((action) => <SettingsRow key={action} variant="value" title={accountLinkActionLabel(action)} />)}
        </SettingsSection>
        <SettingsSection>
          <Fact title={t('pluginPermissions.plugin')} note={signature}>{link.pluginId}</Fact>
          <Fact title={t('accountLinks.facts.subject')} note={link.remote ? t('accountLinks.facts.remote', { machine: link.remote.machine }) : null}>{link.subject}</Fact>
          {!answerable && <SettingsRow variant="value" title={t('accountLinks.facts.status')} description={<RowStatus state={STATE[link.status]}>{accountLinkStatusText(link)}</RowStatus>} />}
          {link.agents && link.agents.length > 0 && <Fact title={t('accountLinks.facts.agents')}>{link.agents.join(', ')}</Fact>}
          <Fact title={t('accountLinks.facts.duration')}>
            {pending ? t('accountLinks.facts.days', { days: link.days }) : t('accountLinks.facts.daysUntil', { days: link.days, date: until })}
          </Fact>
          <Fact title={t('accountLinks.facts.limits')}>
            {t('accountLinks.facts.limitsValue', { spawns: link.limits.spawnsPerHour, sends: link.limits.sendsPerHour, running: link.limits.runningMissions })}
          </Fact>
          {link.reason && (
            <Fact title={t('pluginPermissions.reason')} note={t('pluginPermissions.reasonByPlugin')}>
              <blockquote className="m-0 whitespace-pre-wrap italic">{link.reason}</blockquote>
            </Fact>
          )}
        </SettingsSection>
        {(answerable || revocable) && (
          <SettingsSection aria-busy={saving !== null}>
            {answerable ? (
              <SettingsRow variant="action" title={t('accountLinks.settings.answer')} description={t('accountLinks.settings.answerHint')} error={answerError ?? undefined}
                aside={<Button size="sm" disabled={saving !== null} loading={saving === 'decline'} onClick={() => { void review.answer('decline'); }}>{t('accountLinks.dialog.refuse')}</Button>}
                control={() => <Button size="sm" variant="primary" disabled={saving !== null} loading={saving === 'accept'} onClick={() => { void review.answer('accept'); }}>{t('accountLinks.dialog.allow')}</Button>} />
            ) : (
              <SettingsRow variant="action" title={t(pending ? 'accountLinks.withdrawRequest' : 'accountLinks.revoke')} error={answerError ?? undefined}
                below={confirm.question() ?? undefined}
                control={() => <Button size="sm" disabled={saving !== null} loading={saving === 'revoke'} onClick={() => { void end(); }}>{t(pending ? 'accountLinks.withdrawRequest' : 'accountLinks.revoke')}</Button>} />
            )}
          </SettingsSection>
        )}
        {loadError && <PaneNote role="alert">{loadError}</PaneNote>}
      </div>
    </SettingsSubpageView>
  );
}

/** What a request says of itself can be long: under its name rather than at the end of the row. */
function Fact({ title, note, children }: { title: string; note?: string | null; children: ReactNode }): ReactElement {
  return (
    <SettingsRow variant="value" title={title} description={<>
      <span dir="auto" className="block break-words text-kit-foreground-2">{children}</span>
      {note && <span className="block">{note}</span>}
    </>} />
  );
}
