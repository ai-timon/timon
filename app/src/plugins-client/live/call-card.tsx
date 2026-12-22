'use client';

/**
 * The Live call card: the thread with Timon, the work it started and the
 * controls of the call. It floats above every page through the app's single
 * toaster, so changing page never closes it; closing it never ends the call.
 *
 * What is simulated says so: the voice engine and, in this version, the
 * agents (a read-only reading of one file, no AI). The microphone is never
 * opened by the simulation.
 */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactElement } from 'react';
import { MessageSquareText, PhoneOff, Play, SlidersHorizontal, Square, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { dictationLang } from '@/lib/dictation/recognition';
import { formatBytes } from '@/lib/intl';
import { settingsPath } from '@/lib/settings-path';
import type { DialogueProviderView, LiveJob, LiveSession } from '@/lib/live/session';
import { downloadWakeModel, wakeSummary, type WakeSummary } from '@/lib/live/waker';

/**
 * On the desktop, during standby: the offer to download the wake-word
 * detector, once. Nothing shows where there is no detector to offer (the
 * browser, an older desktop) or once it is installed.
 */
function WakeOffer(): ReactElement | null {
  const [summary, setSummary] = useState<WakeSummary | null>(null);
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    let gone = false;
    void wakeSummary(dictationLang()).then((next) => { if (!gone) setSummary(next); });
    return () => { gone = true; };
  }, []);
  if (!summary) return null;
  if (summary.status === 'downloading') return <span className="text-[12px] text-muted-foreground">{t('live.card.wakeDownloading')}</span>;
  if (summary.status === 'ready') return asked ? <span className="text-[12px] text-muted-foreground">{t('live.card.wakeReady')}</span> : null;
  if (summary.status === 'unavailable') return null;
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        title={t('live.card.wakeOfferHint')}
        onClick={() => {
          setAsked(true);
          setSummary({ ...summary, status: 'downloading' });
          void downloadWakeModel(dictationLang()).then(setSummary);
        }}
      >
        {t('live.card.wakeOffer', { size: formatBytes(summary.totalBytes) })}
      </Button>
      {summary.status === 'error' && asked && <span role="alert" className="text-[12px] text-destructive">{t('live.card.wakeFailed')}</span>}
    </>
  );
}

function useLive(session: LiveSession) {
  return useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);
}

function stateLabel(job: LiveJob): string {
  if (job.state === 'done' || job.state === 'stopped') {
    if (job.verdict) return t(`live.job.verdict.${job.verdict}`);
  }
  return t(`live.job.state.${job.state}`);
}

function JobDetail({ job }: { job: LiveJob }): ReactElement | null {
  const r = job.result ?? {};
  if (job.state === 'uncertain') return <p className="text-[12px] text-muted-foreground">{t('live.job.uncertain')}</p>;
  if (job.verdict === 'to_verify') return <p className="text-[12px] text-muted-foreground">{t('live.job.toVerify')}</p>;
  if (job.verdict === 'blocked') {
    const reason = typeof r.reason === 'string' ? r.reason : 'missing';
    return <p className="text-[12px] text-muted-foreground">{t(`live.job.blocked.${reason === 'unreadable' || reason === 'incomplete' ? reason : 'missing'}`)}</p>;
  }
  if (job.verdict === 'failure' || job.verdict === 'success') {
    const failures = Array.isArray(r.failures) ? (r.failures as Array<{ id: string; title: string; expected: unknown; actual: unknown }>) : [];
    return (
      <div className="space-y-1 text-[12px] text-muted-foreground">
        <p>{t('live.job.counts', { failed: Number(r.failed ?? 0), total: Number(r.total ?? 0) })}</p>
        {failures.map((f) => (
          <p key={f.id}>{t('live.job.failure', { id: f.id, title: f.title, expected: String(f.expected ?? ''), actual: String(f.actual ?? '') })}</p>
        ))}
      </div>
    );
  }
  if (job.verdict === 'reviewed') {
    const findings = Array.isArray(r.findings) ? (r.findings as Array<{ first: string; second: string }>) : [];
    if (findings.length === 0) return <p className="text-[12px] text-muted-foreground">{t('live.job.noFinding')}</p>;
    return (
      <div className="space-y-1 text-[12px] text-muted-foreground">
        {findings.map((f) => <p key={f.first}>{t('live.job.contradiction', { first: f.first, second: f.second })}</p>)}
      </div>
    );
  }
  return null;
}

function JobCard({ job, session, live }: { job: LiveJob; session: LiveSession; live: boolean }): ReactElement {
  const announcing = job.policy === 'on_failure' && job.announceHere;
  const running = job.state === 'reserved' || job.state === 'dispatching' || job.state === 'running';
  return (
    <li className="space-y-1.5 rounded-lg bg-muted/50 p-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-[12.5px] font-medium">{t('live.job.title', { agent: job.agentName ?? job.agent, project: job.projectName ?? job.project })}</span>
        <span className={cn('shrink-0 text-[11.5px]', job.verdict === 'failure' ? 'text-destructive' : 'text-muted-foreground')}>{stateLabel(job)}</span>
      </div>
      <p className="text-[12px]">{job.action}</p>
      <JobDetail job={job} />
      <div className="flex flex-wrap gap-1.5">
        {live && job.kind === 'test-report' && job.state !== 'stopped' && (
          <Button size="sm" variant="ghost" className="h-7 px-2 text-[11.5px]" onClick={() => void session.setPolicy(job.id, announcing ? 'never' : 'on_failure')}>
            {announcing ? t('live.job.mute') : t('live.job.announceHere')}
          </Button>
        )}
        {running && (
          <Button size="sm" variant="ghost" className="h-7 px-2 text-[11.5px]" onClick={() => void session.stopJob(job.id)}>
            <Square aria-hidden />
            {t('live.job.stop')}
          </Button>
        )}
      </div>
    </li>
  );
}

/** What the engines panel lists, read when it opens. */
export type EnginesView = {
  engines: Array<{ id: string; label: string }>;
  preferred: string;
  localOnly: boolean;
  nearVoice: boolean;
  /** The dictation part listening (or named), null when none can. */
  dictation: string | null;
  voices: Array<{ id: string; label: string }>;
  voice: string | null;
  voiceName: string;
  dialogue: DialogueProviderView;
};

const DICTATION_PARTS = new Set(['web-speech', 'sherpa-local', 'dictation-window', 'dictation-daemon', 'dictation-remote']);

/** A person's name for where the voice is heard; a plugin's own part keeps its id. */
function dictationLabel(part: string): string {
  return DICTATION_PARTS.has(part) ? t(`live.engines.dictationPart.${part}`) : part;
}

function EnginesPanel({ view }: { view: EnginesView }): ReactElement {
  const order = view.engines.map((e) => e.label).join(' → ');
  const preferred = view.engines.find((e) => e.id === view.preferred)?.label ?? view.preferred;
  const dialogue = !view.dialogue ? t('live.engines.none')
    : 'unavailable' in view.dialogue ? t('live.engines.unavailable', { reason: view.dialogue.unavailable })
      : view.dialogue.model ? t('live.engines.providerModel', { provider: view.dialogue.backend, model: view.dialogue.model })
        : t('live.engines.providerDefault', { provider: view.dialogue.backend });
  const rows: Array<[string, string]> = [
    [t('live.engines.engine'), view.preferred === 'auto' ? t('live.engines.auto', { order }) : t('live.engines.preferred', { engine: preferred, order })],
    [t('live.engine.part.dictation'), view.dictation ? dictationLabel(view.dictation) : t('live.engines.none')],
    [t('live.engine.part.dialogue'), dialogue],
    [t('live.engine.part.voice'), [view.voice ?? t('live.engines.none'), view.voiceName].filter(Boolean).join(' · ')],
    [t('live.engines.rule'), [view.localOnly ? t('live.engines.localOnly') : t('live.engines.anywhere'), view.nearVoice ? t('live.engines.nearVoice') : t('live.engines.anyVoice')].join(' · ')],
  ];
  return (
    <div className="space-y-2 rounded-lg bg-muted/40 p-2.5 text-[12px]">
      <h3 className="font-semibold">{t('live.engines.title')}</h3>
      <dl className="space-y-1.5">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[11px] text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {view.dialogue && 'note' in view.dialogue && view.dialogue.note && (
        <p className="text-[11.5px] text-muted-foreground">{t('live.engine.dialoguePassedOver', { reason: view.dialogue.note })}</p>
      )}
      <p className="text-[11.5px] text-muted-foreground">{t('live.engines.where', { settingsPath: settingsPath('plugins') })}</p>
    </div>
  );
}

export function LiveCallCard({ session, onDemo, describeEngines }: {
  session: LiveSession;
  onDemo: (step: 'request' | 'followUp' | 'ambiguousStop') => void;
  describeEngines: () => EnginesView;
}): ReactElement {
  const s = useLive(session);
  const [draft, setDraft] = useState('');
  const [engines, setEngines] = useState<EnginesView | null>(null);
  const end = useRef<HTMLDivElement | null>(null);
  const thread = useRef<HTMLDivElement | null>(null);
  // Whether the thread is read at its foot: it then follows the words as they come,
  // the person's own while they speak included; scrolled up to read, it stays put.
  const atFoot = useRef(true);
  const live = s.phase === 'live';
  const lastText = s.bubbles.at(-1)?.text ?? '';
  const shownPartial = s.userSpeaking ? s.partial : '';
  useEffect(() => {
    if (atFoot.current) end.current?.scrollIntoView({ block: 'nearest' });
  }, [s.bubbles.length, lastText, shownPartial]);

  const send = () => {
    if (!draft.trim()) return;
    session.hear(draft);
    setDraft('');
  };

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="timon-live-title"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); session.closeCard(); } }}
      className="flex max-h-[min(36rem,calc(100dvh-6rem))] w-[min(24rem,calc(100vw-2rem))] [@media_(pointer:coarse)]:max-h-[60dvh] flex-col gap-3 rounded-xl bg-background p-3.5 text-foreground shadow-lg ring-1 ring-foreground/5"
    >
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 id="timon-live-title" className="text-[13.5px] font-semibold">{t('live.card.title')}</h2>
          <p className="text-[11.5px] text-muted-foreground" aria-live="polite">
            {s.phase === 'opening' ? t('live.card.opening')
              : live ? (s.speaking ? t('live.card.timonSpeaks') : s.userSpeaking ? t('live.card.youSpeak') : s.standby ? t('live.card.standby') : t('live.card.listening'))
                : t('live.card.micClosed')}
          </p>
        </div>
        <Button
          size="icon"
          variant="ghost"
          className="size-7"
          aria-label={t('live.engines.toggle')}
          aria-expanded={engines !== null}
          onClick={() => setEngines(engines ? null : describeEngines())}
        >
          <SlidersHorizontal aria-hidden />
        </Button>
        <Button size="icon" variant="ghost" className="size-7" aria-label={t('live.card.close')} onClick={() => session.closeCard()}>
          <X aria-hidden />
        </Button>
      </header>

      {engines && <EnginesPanel view={engines} />}

      <div className="flex flex-wrap gap-1.5 text-[11px]">
        {s.engine === 'simulation' || (s.phase === 'idle' && !s.dialogue)
          ? <span className="rounded-full bg-primary/10 px-2 py-0.5 text-primary">{t('live.card.simulatedVoice')}</span>
          : s.engineLabel && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-primary">{s.engineLabel}</span>}
        {s.realMicrophone && live && <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{t('live.card.micOpen')}</span>}
        {s.simulatedExecutor && <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{t('live.card.simulatedAgents')}</span>}
      </div>

      {s.enabled === false ? (
        <p className="text-[12.5px] text-muted-foreground">{t('live.card.disabled')}</p>
      ) : (
        <>
          <div
            ref={thread}
            className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1"
            aria-live="polite"
            onScroll={() => {
              const el = thread.current;
              if (el) atFoot.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
            }}
          >
            {s.bubbles.length === 0 && <p className="text-[12px] text-muted-foreground">{t('live.card.empty')}</p>}
            {s.bubbles.map((b) => (
              <div key={b.id} className={cn('rounded-lg px-2.5 py-1.5 text-[12.5px]', b.role === 'user' ? 'ml-6 bg-primary/10' : b.role === 'notice' ? 'bg-muted/40 text-muted-foreground' : 'mr-6 bg-muted/60')}>
                <p>{b.text}</p>
                {b.spoken && <p className="text-[10.5px] text-muted-foreground">{t('live.card.spoken')}</p>}
                {b.journalOnly && <p className="text-[10.5px] text-muted-foreground">{t('live.card.journalOnly')}</p>}
              </div>
            ))}
            {/* The words still being recognized change at every syllable: a screen reader hears the finished phrase instead. */}
            {shownPartial && <p aria-hidden className="ml-6 rounded-lg px-2.5 py-1.5 text-[12.5px] text-muted-foreground ring-1 ring-primary/15">{shownPartial}</p>}
            <div ref={end} />
          </div>

          {s.jobs.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-[12px] font-semibold">{t('live.card.jobs')}</h3>
              <ul className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                {s.jobs.map((job) => <JobCard key={job.id} job={job} session={session} live={live} />)}
              </ul>
            </div>
          )}

          {live && (
            <div className="space-y-2">
              <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); send(); }}>
                <label className="sr-only" htmlFor="timon-live-input">{t('live.card.inputLabel')}</label>
                <Input
                  id="timon-live-input"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={t('live.card.inputPlaceholder')}
                  className="h-8 min-w-0 flex-1 px-2.5 text-[12.5px] md:text-[12.5px] [@media_(pointer:coarse)]:text-[16px]"
                />
                <Button type="submit" size="sm" variant="secondary" aria-label={t('live.card.send')}>
                  <MessageSquareText aria-hidden />
                </Button>
              </form>
              {/* The demonstration's sentences belong to the simulated call: in a real one they would be sent to the model as the person's own words. */}
              {s.engine === 'simulation' && (
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-[11.5px]" onClick={() => onDemo('request')}>{t('live.demo.stepRequest')}</Button>
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-[11.5px]" onClick={() => onDemo('followUp')}>{t('live.demo.stepFollowUp')}</Button>
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-[11.5px]" onClick={() => onDemo('ambiguousStop')}>{t('live.demo.stepStop')}</Button>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {live || s.phase === 'opening' ? (
              <>
                <Button size="sm" variant="destructive" onClick={() => session.hangup()}>
                  <PhoneOff aria-hidden />
                  {t('live.card.hangUp')}
                </Button>
                {s.speaking && (
                  <Button size="sm" variant="outline" onClick={() => session.interrupt()}>{t('live.card.interrupt')}</Button>
                )}
                {live && s.standby && (
                  <Button size="sm" variant="outline" onClick={() => session.wake()}>{t('live.card.wake')}</Button>
                )}
                {live && s.standby && <WakeOffer />}
              </>
            ) : (
              <>
                <Button size="sm" onClick={() => void session.start()} disabled={s.enabled !== true}>
                  <Play aria-hidden />
                  {t('live.card.start')}
                </Button>
                {(s.bubbles.length > 0 || s.jobs.length > 0) && (
                  <Button size="sm" variant="ghost" onClick={() => void session.eraseThread()}>{t('live.card.erase')}</Button>
                )}
              </>
            )}
          </div>
          {s.error && <p role="alert" className="text-[12px] text-destructive">{s.error}</p>}
        </>
      )}
    </section>
  );
}
