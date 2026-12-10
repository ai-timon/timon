'use client';

/**
 * Series planner: the card an orchestrator opens with the MCP tool
 * `kanban_plan` (formerly `ask_series_plan`) before launching a big piece of
 * work.
 *
 * BLOCS FIRST (slice 12). The pilot cuts the work into blocs, sets of parts
 * that leave together; the useful decision is per bloc: send what is ready
 * into a pipeline now, keep talking about the rest, launch again later. So the
 * card is one two-sided card per bloc: its parts on one side, its destination
 * on the other (a pipeline, this mission, a new mission, or held back with a
 * note for the pilot). Models are secondary: one folded line per bloc.
 *
 * The menus come from the runtime catalogue and the account's pipelines: a
 * model added to a profile shows up without a rebuild, and nothing stale can
 * be offered.
 *
 * The UI COLLECTS, it does not execute: the answer goes back to the agent,
 * which applies the plan with the exact commands the orchestrator attaches.
 * Once sent, the card is the receipt of what left and where.
 */

import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, CircleCheck, GitBranch } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ModelPickerPopover, type ModelPick } from '@/components/model-picker';
import { BrandMark } from '@/components/brand-mark';
import { PlanPresetBar, PresetSaveButton, type PresetColumn, type PresetPipelines } from '@/components/series-plan-presets';
import { cn } from '@/lib/utils';
import {
  backendLabel, backendLimits, modelLabel, useBackendCatalog, vendorLabel,
  type BackendCatalog,
} from '@/lib/backends';
import { hasKey, t } from '@/lib/i18n';
import { apiErrorMessage } from '@/lib/api-error';
import { sessionDraftStorage } from '@/lib/ask-user-draft';
import { clearSeriesPlanDraft, loadSeriesPlanDraft, saveSeriesPlanDraft } from '@/lib/series-plan-draft';
import {
  BLOC_HERE, BLOC_NEW_MISSION, BLOC_WAIT, blocAnswer, blocCarriesModels, changedCount, initialBlocChoices,
  isBlocChoice, isPipelineChoice, planBlocs,
  type BlocChoice, type BlocPicks, type PlanBloc, type PlanReceipt,
} from '@/lib/series-plan-blocs';
import {
  DEFAULT_PLAN_PIPELINE, PLAN_GROUP_ROLES, groupPipelineChoices, planGroupRoles, planPipelineOptions, resolvePlanPipeline, stepDefault, unavailableText,
  type PipelineAvailability, type PlanPipelineListState, type PlanPipelineOption, type StepDefault,
} from '@/lib/series-plan-pipelines';
import { listKanbanPipelines } from '@/plugins-client/kanban/pipeline-api';
import type { KanbanPipelineView, PipelineUnavailable } from '@/plugins-client/kanban/pipeline-types';

/* ── Contract shared with the orchestrator ───────────────────────────────────
 * Mirror of `orchestrator/src/series-plan.ts`. The two packages are separate
 * (no import possible); the duplication is deliberate and must stay aligned:
 * the server validator refuses anything that deviates.
 * ─────────────────────────────────────────────────────────────────────────── */

export type SeriesPlanMode =
  | 'sequential-here'
  | 'sequential-new-mission'
  | 'kanban-full'
  | 'kanban-code-self'
  | 'kanban-code-group';

/** `research` and `chore`: only for a step of a pipeline of the person's own
 *  that runs on that project role. */
export type SeriesPlanRole = 'orchestrator' | 'mission' | 'code' | 'review' | 'merge' | 'doc' | 'research' | 'chore';

/** `group`: the bloc the part belongs to; a part without one is a bloc of its
 *  own, named by its title. */
export type SeriesPlanVolet = { title: string; description?: string; group?: string };

/** The roles a bloc can set: those that are task types. */
export type SeriesPlanGroupRole = 'code' | 'review' | 'merge' | 'doc' | 'research' | 'chore';

/** What applies TODAY, resolved by the orchestrator when the form opens (see
 *  `series-plan-defaults.ts`). Purely informative: do not send it back in the
 *  answer, or "change nothing" would rewrite the config. */
export type SeriesPlanDefaults = Partial<
  Record<SeriesPlanRole, { model?: string; fallback?: string }>
>;

/** The job's branch, attached by the orchestrator for the project the job is
 *  for (`plan-landing.ts`). Absent when the job has no project. Every project
 *  gets the field: a new branch or one the repository has, merged into its
 *  target at the end (through the pull request in a `pr` project) or kept. */
export type SeriesPlanLanding = {
  /** The project whose check route judges a typed name. */
  project: string;
  /** `pr`: the project lands through pull requests; `local`: it merges locally. */
  mode?: 'pr' | 'local';
  /** `feat/`: shown before the field, never typed. */
  prefix: string;
  /** The name the job would get today, already numbered (`-2`). */
  branch: string;
  base_ref: string;
  /** `branch` is the job of the series still under way: the form offers it
   *  first, picked among the existing branches; any other name starts a new job. */
  continues?: boolean;
  /** Why the agent's proposal cannot be used. */
  refusal?: string;
  /** `new` unless the job under way started from a branch it did not cut. */
  kind?: SeriesPlanBranch['kind'];
  /** Where the branch ends up: merged into `target`, or kept. */
  finish?: SeriesPlanFinish;
  target?: string;
  /** The repository's branches a job may start from, newest first. */
  branches?: Array<{ name: string; committed_at: number }>;
  /** In a project that merges locally: what the job becomes when the chosen
   *  pipeline opens a pull request (`open_pr`), and why the project cannot yet. */
  pull_request?: { base_ref: string; refusal?: string };
  /** Set by the card (`landingForPipeline`): the pipeline, not the project,
   *  lands this job through a pull request. */
  viaPipeline?: { refusal?: string };
};

/** Where one bloc goes (`SeriesPlanAnswer.blocs`). */
export type SeriesPlanBlocDestination =
  | { kind: 'pipeline'; pipeline: string }
  | { kind: 'here' }
  | { kind: 'new-mission' }
  | { kind: 'wait'; note?: string };

/** What the pilot proposes for one bloc, its destination filled by the daemon
 *  with the account's default where it proposed none. */
export type SeriesPlanBlocProposal = {
  reason?: string;
  destination?: string;
  ready?: boolean;
  missing?: string;
};

export type SeriesPlanFormPayload = {
  kind: 'series_plan';
  chantier: string;
  volets: SeriesPlanVolet[];
  /** The branch the agent proposed, as it sent it. */
  branch?: string;
  defaults?: SeriesPlanDefaults;
  landing?: SeriesPlanLanding;
  /** A card in the earlier shape: the pipeline the agent proposed for the
   *  whole job, and per group. Read only when `blocs` does not say. */
  pipeline?: string;
  group_pipelines?: Record<string, string>;
  /** Set by the daemon: the account's pipelines that cannot run in the job's
   *  project, each with why. Offered disabled; an answer naming one is refused. */
  pipeline_availability?: PipelineAvailability;
  /** Per bloc, what the pilot proposed (set by the daemon on every card since
   *  slice 12). */
  blocs?: Record<string, SeriesPlanBlocProposal>;
  /** A later round of the series: its number and how many tasks earlier
   *  rounds launched. Absent on the first round. */
  round?: { number: number; earlier_tasks: number };
};

export type SeriesPlanRoleConfig = {
  backend?: string;
  model?: string;
  fallbackBackend?: string;
  fallbackModel?: string;
};

/** A bloc's models: the rows of its pipeline, or `mission`, the model of the
 *  new mission it goes to (backend and model only). */
export type SeriesPlanGroupConfig = Partial<Record<SeriesPlanGroupRole, SeriesPlanRoleConfig>> & {
  pipeline?: string;
  mission?: SeriesPlanRoleConfig;
};

export type SeriesPlanAnswer = {
  /** With `blocs`, only the saved default plan reads it: the blocs decide. */
  mode: SeriesPlanMode;
  roles: Partial<Record<SeriesPlanRole, SeriesPlanRoleConfig>>;
  /** Models per bloc, keys = bloc names. Absent when no bloc changed any. */
  groups?: Record<string, SeriesPlanGroupConfig>;
  note?: string;
  /** The job's branch, only with a `landing` and a bloc on the Kanban: a new
   *  one (full name, prefix included) or one the repository has. The daemon
   *  checks it again. */
  branch?: SeriesPlanBranch;
  /** Where the branch ends up; sent with `branch`. */
  finish?: SeriesPlanFinish;
  /** The job resolves its ideas' issues entirely: its pull request closes
   *  them (`Fixes`) even when other jobs carry the same idea. Sent when ticked. */
  resolves_issues?: boolean;
  /** A card in the earlier shape: a pipeline of the person's own. */
  pipeline?: string;
  /** Where each bloc goes. */
  blocs?: Record<string, SeriesPlanBlocDestination>;
};

/** The branch a planned job works on (`SeriesPlanAnswer.branch`). */
export type SeriesPlanBranch = { kind: 'new' | 'existing'; name: string };
/** `merge`: into the target (through the pull request in a `pr` project);
 *  `keep`: the work stays on the branch until it lands from the Jobs widget. */
export type SeriesPlanFinish = 'merge' | 'keep';

/** A pipeline's name: a built-in's translated, a person's as they wrote it. */
function pipelineName(option: Pick<PlanPipelineOption, 'id' | 'name' | 'builtin'>): string {
  const key = `kanbanPipelines.builtinName.${option.id}`;
  return option.builtin && hasKey(key) ? t(key) : option.name;
}

const ROLE_LABEL: Record<SeriesPlanRole, string> = {
  orchestrator: 'taskForm.seriesPlan.roles.orchestrator',
  mission: 'taskForm.seriesPlan.roles.mission',
  code: 'taskForm.seriesPlan.roles.code',
  review: 'taskForm.seriesPlan.roles.review',
  merge: 'taskForm.seriesPlan.roles.merge',
  doc: 'taskForm.seriesPlan.roles.doc',
  research: 'taskForm.seriesPlan.roles.research',
  chore: 'taskForm.seriesPlan.roles.chore',
};

/** Flat, borderless (the maintainer's request): the hierarchy goes through the surface
 *  veil and the focus ring, like `chat/ask-user-form.tsx`. */
const VEIL = 'bg-foreground/[0.04] dark:bg-foreground/[0.07]';
const VEIL_HOVER = 'hover:bg-foreground/[0.07] dark:hover:bg-foreground/[0.12]';
const FOCUS_RING = 'outline-none focus-visible:ring-2 focus-visible:ring-primary/50';
/** Active selection: solid in light mode (a 12% veil on light grey does not
 *  show), tinted in dark mode where it already showed. */
const ACTIVE = 'bg-primary text-primary-foreground dark:bg-primary/20 dark:text-foreground';
/** The surface of a control placed INSIDE an already greyed panel: the page
 *  background, so the value stays readable instead of melting into the
 *  panel's grey. */
const INSET = 'bg-background dark:bg-foreground/[0.10]';
/** The two sides of a bloc card: surface contrast, no line between them. */
const BLOC_LEFT = 'bg-foreground/[0.025] dark:bg-foreground/[0.05]';
const BLOC_RIGHT = 'bg-foreground/[0.06] dark:bg-foreground/[0.10]';
/** A held bloc's menu: the amber of "not now", not the red of an error. */
const WAIT_TINT = 'bg-amber-500/15 text-amber-800 dark:text-amber-300';

/** A chosen pair. Absent from the selections table = inherit. */
type Pair = ModelPick;

/** `backend / model`, the format of the resolved defaults (`series-plan-defaults.ts`). */
function pairLabel(pair: Pair | undefined): string | undefined {
  return pair ? `${pair.backend} / ${pair.model}` : undefined;
}

/** The pair of a `backend / model` label (defaults resolved by the daemon). */
function parsePair(label: string | undefined): Pair | undefined {
  if (!label) return undefined;
  const [backend, ...rest] = label.split(' / ');
  const model = rest.join(' / ').trim();
  return backend && model ? { backend: backend.trim(), model } : undefined;
}

/** `Label · Remote` for a backend outside Timon's folder, `· Limited` for
 *  any other declared gap, the bare label otherwise. */
function limitsLabel(catalog: BackendCatalog, id: string, label: string): string {
  const limits = backendLimits(catalog, id);
  if (limits.length === 0) return label;
  return `${label} · ${t(limits.includes('worktree') ? 'llm.remote' : 'llm.limited')}`;
}

/** A model's logo, never its provider's name: "Claude / Codex" spelled out
 *  overflowed a narrow menu, especially on mobile. */
function ModelMark({ catalog, pair, className }: { catalog: BackendCatalog; pair: Pair; className?: string }) {
  const backend = catalog.backends.find((b) => b.id === pair.backend);
  const model = backend?.models.find((m) => m.slug === pair.model);
  return (
    <BrandMark
      brand={model?.brand}
      slug={pair.model}
      fallbackBrand={backend?.brand}
      fallbackIcon={backend?.icon}
      className={cn('size-3.5', className)}
    />
  );
}

/** A pair's text: the model alone. The provider reads from the logo, and in
 *  full in the tooltip, account included, since two accounts can serve the
 *  same model. */
function pairText(catalog: BackendCatalog, pair: Pair): string {
  return modelLabel(catalog, pair.backend, pair.model);
}
function pairTitle(catalog: BackendCatalog, pair: Pair): string {
  const backend = catalog.backends.find((b) => b.id === pair.backend);
  const provider = backend ? vendorLabel(backend) : backendLabel(catalog, pair.backend);
  return limitsLabel(catalog, pair.backend, `${provider} / ${pairText(catalog, pair)}`);
}

/** A pair shown read-only: logo + model, and the sub-account as a badge when
 *  it is one, so two accounts serving the same model read apart without
 *  opening the tooltip (same badge as the ModelPicker's favourites). */
function PairView({ catalog, pair, muted }: { catalog: BackendCatalog; pair: Pair; muted?: boolean }) {
  const account = catalog.backends.find((b) => b.id === pair.backend)?.account?.name;
  return (
    <span className={cn('flex min-w-0 items-center gap-1.5', muted && 'text-muted-foreground')} title={pairTitle(catalog, pair)}>
      <ModelMark catalog={catalog} pair={pair} />
      <span className="truncate">{pairText(catalog, pair)}</span>
      {account && (
        <span className="max-w-[50%] flex-none truncate rounded bg-muted px-1 py-px text-[9px] font-medium leading-tight text-muted-foreground">
          {account}
        </span>
      )}
    </span>
  );
}

/** A cell's picker: the shared `ModelPickerPopover`. Its "inherit" entry
 *  returns `null`, i.e. no setting for this bloc. A changed cell is tinted:
 *  what the bloc changed reads at a glance. */
function ModelSelect({
  catalog,
  value,
  onChange,
  inheritLabel,
  inheritPair,
  disabled,
  title,
}: {
  catalog: BackendCatalog;
  value: Pair | undefined;
  onChange: (v: Pair | undefined) => void;
  inheritLabel: string;
  /** The pair that will apply if nothing is chosen, when known. */
  inheritPair?: Pair;
  disabled?: boolean;
  title: string;
}) {
  return (
    <ModelPickerPopover
      value={value ?? null}
      onChange={(pick) => onChange(pick ?? undefined)}
      inherit={{ label: inheritLabel }}
      disabled={disabled}
      label={title}
      renderTrigger={(trigger) => (
        <button
          type="button"
          {...trigger}
          title={title}
          data-changed={value ? 'true' : undefined}
          className={cn(
            'flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded px-2 text-left text-[11.5px] transition-colors disabled:cursor-default disabled:opacity-60',
            value ? 'bg-primary/10 font-medium text-primary dark:bg-primary/20' : INSET,
            FOCUS_RING,
          )}
        >
          <span className="flex min-w-0 flex-1">
            {value ? (
              <PairView catalog={catalog} pair={value} />
            ) : inheritPair ? (
              <PairView catalog={catalog} pair={inheritPair} muted />
            ) : (
              <span className="truncate text-muted-foreground">{inheritLabel}</span>
            )}
          </span>
          <ChevronDown aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      )}
    />
  );
}

/** One step's setting in words, inside a "per step" entry. */
function stepValueText(catalog: BackendCatalog, value: StepDefault): string {
  switch (value.type) {
    case 'pair': return pairText(catalog, value.pair);
    case 'model': return value.model;
    case 'backend': return t('taskForm.seriesPlan.stepBackend', { backend: backendLabel(catalog, value.backend) });
    case 'none': return t('taskForm.seriesPlan.noFallback');
    case 'mixed': return '';
  }
}

/**
 * The inherit entry of a cell the pipeline sets: its words, and the pair to
 * draw when there is one. A fallback the pipeline turns off, a backend alone
 * or steps that differ draw no pair: the project's default would then read as
 * what applies, and it does not.
 */
export function stepInherit(catalog: BackendCatalog, value: StepDefault): { label: string; pair?: Pair } {
  switch (value.type) {
    case 'pair': return { label: t('taskForm.seriesPlan.fromPipeline', { value: pairLabel(value.pair)! }), pair: value.pair };
    case 'model': return { label: t('taskForm.seriesPlan.fromPipeline', { value: value.model }) };
    case 'backend':
      return { label: t('taskForm.seriesPlan.fromPipelineBackend', { backend: backendLabel(catalog, value.backend) }) };
    case 'none': return { label: t('taskForm.seriesPlan.fromPipelineNoFallback') };
    case 'mixed':
      return {
        label: t('taskForm.seriesPlan.fromPipelineMixed', {
          steps: value.steps.map((s) => `${t(`kanbanPipelines.kind.${s.kind}`)}: ${
            s.value ? stepValueText(catalog, s.value) : t('taskForm.seriesPlan.stepUnset')}`).join(', '),
        }),
      };
  }
}

/** The pair a cell shows when nothing is picked: the pipeline's when it sets
 *  one, nothing when it sets something else, the resolved default otherwise. */
function inheritedPair(step: StepDefault | undefined, resolved: string | undefined): Pair | undefined {
  if (step) return step.type === 'pair' ? step.pair : undefined;
  return parsePair(resolved);
}

/** What a cell inherits: the step's setting, else what applies today. */
function inheritOf(
  catalog: BackendCatalog, step: StepDefault | undefined, resolved: string | undefined, column: PresetColumn,
): { label: string; pair?: Pair } {
  if (step) return { ...stepInherit(catalog, step), pair: inheritedPair(step, resolved) };
  if (resolved) return { label: t('taskForm.seriesPlan.current', { value: resolved }), pair: parsePair(resolved) };
  return { label: t(column === 'main' ? 'taskForm.seriesPlan.inheritRole' : 'taskForm.seriesPlan.noFallback') };
}

/** What each cell SHOWS: the pick, else the pair it inherits. A preset saves
 *  that, not the picks alone — a column showing the defaults is not empty. */
function shownPicks(
  roles: readonly SeriesPlanRole[],
  picks: BlocPicks,
  inherited: (role: SeriesPlanRole, column: PresetColumn) => Pair | undefined,
): BlocPicks {
  const shown: BlocPicks = {};
  for (const role of roles) {
    for (const column of ['main', 'fallback'] as const) {
      const key = `${role}:${column}`;
      const pair = picks[key] ?? inherited(role, column);
      if (pair) shown[key] = pair;
    }
  }
  return shown;
}

/** Sets or removes (inherit) a selection, without mutating the table. */
function withPick(picks: BlocPicks, key: string, value: Pair | undefined): BlocPicks {
  const next = { ...picks };
  if (value) next[key] = value;
  else delete next[key];
  return next;
}

/** Lays a preset's pairs on a column; a role the preset does not set keeps
 *  its selection. */
function withPairs(picks: BlocPicks, column: PresetColumn, pairs: Partial<Record<SeriesPlanRole, Pair>>): BlocPicks {
  const next = { ...picks };
  for (const [role, pair] of Object.entries(pairs)) {
    if (pair) next[`${role}:${column}`] = pair;
  }
  return next;
}

/** The placeholder the daemon writes when the title gives no usable name. */
const UNNAMED_TOPIC = '<topic>';

/** What the field holds: the name without the prefix the project imposes. */
export function branchTopic(landing: SeriesPlanLanding): string {
  if (landing.branch.endsWith(UNNAMED_TOPIC)) return '';
  return landing.branch.startsWith(landing.prefix) ? landing.branch.slice(landing.prefix.length) : landing.branch;
}

/** The full name a typed topic stands for, written the daemon's way. */
export function branchFullName(topic: string, prefix: string): string {
  const name = topic.trim();
  return name.startsWith(prefix) ? name : `${prefix}${name}`;
}

/** The branch the job ends up in, for a payload older than `target`. */
export function landingTarget(landing: SeriesPlanLanding): string {
  if (landing.target) return landing.target;
  const slash = landing.base_ref.indexOf('/');
  return landing.mode !== 'local' && slash > 0 ? landing.base_ref.slice(slash + 1) : landing.base_ref;
}

/**
 * The landing the card shows once its pipelines are chosen: a pipeline that
 * opens a pull request (`open_pr`) lands the job of a project that merges
 * locally through one, as the daemon plans it (`plan-landing.ts`), so the
 * field reads as in a project that lands through pull requests.
 */
export function landingForPipeline(landing: SeriesPlanLanding, opensPr: boolean): SeriesPlanLanding {
  if (!opensPr || landing.mode !== 'local' || !landing.pull_request) return landing;
  const { refusal } = landing.pull_request;
  return {
    ...landing, mode: 'pr', base_ref: landing.pull_request.base_ref, target: landingTarget(landing),
    viaPipeline: refusal ? { refusal } : {},
  };
}

/** A project without `mode` is one the field already knew: pull requests. */
export function landsThroughPr(landing: SeriesPlanLanding): boolean {
  return landing.mode !== 'local';
}

/** The repository's branches a job may start from: never its target, which
 *  the daemon refuses. */
export function startableBranches(landing: SeriesPlanLanding): string[] {
  const target = landingTarget(landing);
  const names = (landing.branches ?? []).map((b) => b.name).filter((name) => name !== target);
  // The job under way is offered first, even when the list was cut short.
  return landing.continues ? [landing.branch, ...names.filter((name) => name !== landing.branch)] : names;
}

/** The branch kind the form opens on: the job under way is an existing branch. */
export function initialBranchKind(landing: SeriesPlanLanding, drafted?: SeriesPlanBranch['kind']): SeriesPlanBranch['kind'] {
  return drafted ?? (landing.continues ? 'existing' : 'new');
}

/** The picked branch is the job under way: nothing to ask the daemon. */
function carriesOn(landing: SeriesPlanLanding, kind: SeriesPlanBranch['kind'], picked: string): boolean {
  return landing.continues === true && kind === 'existing' && picked === landing.branch;
}

/** Beyond this many branches, the list gets a search field. */
const BRANCH_SEARCH_FROM = 8;

/** The daemon's verdict on the name in the field. */
export type BranchCheck =
  | { state: 'ok'; branch: string }
  | { state: 'refused'; message: string }
  /** Typed, not judged yet; or the check could not answer (the daemon judges at launch). */
  | { state: 'pending' };

function initialBranchCheck(landing: SeriesPlanLanding, kind: SeriesPlanBranch['kind'], topic: string, picked: string): BranchCheck {
  if (carriesOn(landing, kind, picked)) return { state: 'ok', branch: landing.branch };
  if (kind === 'existing') {
    return picked === '' ? { state: 'refused', message: t('taskForm.seriesPlan.branch.pickExisting') } : { state: 'pending' };
  }
  if (landing.refusal) return { state: 'refused', message: t('apiErrors.plan_branch_refused', { detail: landing.refusal }) };
  if (topic === '') return { state: 'refused', message: t('taskForm.seriesPlan.branch.empty') };
  if (topic !== branchTopic(landing)) return { state: 'pending' };
  return { state: 'ok', branch: landing.branch };
}

/** Asks the daemon what the name would become; `pending` when it cannot say. */
async function checkBranch(project: string, branch: string, kind: SeriesPlanBranch['kind']): Promise<BranchCheck> {
  try {
    const res = await fetch(`/api/ui/projects/${encodeURIComponent(project)}/integration/branch`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ branch, kind }),
    });
    const body: unknown = await res.json().catch(() => null);
    if (res.ok && body && typeof (body as { branch?: unknown }).branch === 'string') {
      return { state: 'ok', branch: (body as { branch: string }).branch };
    }
    if (res.status === 400) return { state: 'refused', message: apiErrorMessage(body, { status: res.status }) };
  } catch { /* offline: the daemon checks the name again at launch */ }
  return { state: 'pending' };
}

/**
 * The branch the answer names. The job under way is picked as `existing`, so
 * the daemon takes it without a prefix: it keeps the kind it recorded, and a
 * project that merges locally needs the branch named to keep its job on it.
 */
export function answerBranch(
  landing: SeriesPlanLanding, kind: SeriesPlanBranch['kind'], topic: string, picked: string,
): SeriesPlanBranch {
  return kind === 'existing' ? { kind, name: picked } : { kind, name: branchFullName(topic, landing.prefix) };
}

/** Two or three exclusive choices side by side, the chosen one filled. */
function Segmented<V extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  testId,
}: {
  label: string;
  value: V;
  options: ReadonlyArray<{ value: V; label: string; title?: string }>;
  onChange: (value: V) => void;
  disabled: boolean;
  testId: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex min-w-0 flex-1 flex-wrap gap-1 rounded p-0.5', INSET)} data-testid={testId}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          disabled={disabled}
          title={o.title}
          onClick={() => onChange(o.value)}
          data-value={o.value}
          className={cn(
            'min-w-0 flex-1 truncate rounded px-2 py-1 text-[11.5px] transition-colors',
            FOCUS_RING,
            o.value === value ? ACTIVE : VEIL_HOVER,
            disabled && 'cursor-default opacity-70',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The repository's branches, newest first, filtered by a search field when long. */
function ExistingBranchList({
  branches,
  picked,
  onPick,
  disabled,
  invalid,
}: {
  branches: string[];
  picked: string;
  onPick: (name: string) => void;
  disabled: boolean;
  invalid: boolean;
}) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const shown = needle === '' ? branches : branches.filter((name) => name.toLowerCase().includes(needle));
  if (branches.length === 0) {
    return <span className="text-[11.5px] text-muted-foreground" data-testid="plan-branch-none">{t('taskForm.seriesPlan.branch.noBranches')}</span>;
  }
  return (
    <div className={cn('flex min-w-0 flex-1 flex-col gap-1 rounded p-1', INSET, invalid && 'ring-1 ring-inset ring-destructive/60')}>
      {branches.length > BRANCH_SEARCH_FROM && (
        <input
          type="search"
          value={query}
          disabled={disabled}
          spellCheck={false}
          autoComplete="off"
          placeholder={t('taskForm.seriesPlan.branch.search')}
          aria-label={t('taskForm.seriesPlan.branch.search')}
          onChange={(e) => setQuery(e.target.value)}
          className={cn('h-7 w-full rounded px-2 text-[12px] outline-none placeholder:text-muted-foreground/60 [@media_(pointer:coarse)]:text-[16px]', VEIL)}
          data-testid="plan-branch-search"
        />
      )}
      <div role="listbox" aria-label={t('taskForm.seriesPlan.branch.existingList')} className="flex max-h-40 flex-col overflow-y-auto" data-testid="plan-branch-list">
        {shown.map((name) => (
          <button
            key={name}
            type="button"
            role="option"
            aria-selected={name === picked}
            disabled={disabled}
            onClick={() => onPick(name)}
            className={cn(
              'flex min-w-0 items-center gap-1.5 rounded px-2 py-1 text-left text-[12px] transition-colors',
              FOCUS_RING,
              name === picked ? ACTIVE : VEIL_HOVER,
            )}
          >
            <GitBranch aria-hidden className="size-3 shrink-0" />
            <span className="truncate">{name}</span>
          </button>
        ))}
        {shown.length === 0 && (
          <span className="px-2 py-1 text-[11.5px] text-muted-foreground">{t('taskForm.seriesPlan.branch.noMatch')}</span>
        )}
      </div>
    </div>
  );
}

/** The folded summary's destination: "merged into main", "PR to main", "kept on the branch". */
export function finishSummary(landing: SeriesPlanLanding, finish: SeriesPlanFinish): string {
  if (finish === 'keep') return t('taskForm.seriesPlan.branch.summaryKeep');
  const target = landingTarget(landing);
  return landsThroughPr(landing)
    ? t('taskForm.seriesPlan.branch.summaryPr', { target })
    : t('taskForm.seriesPlan.branch.summaryMerge', { target });
}

/**
 * The job's branch and where it ends up, folded under "Advanced": most plans
 * keep the new branch the agent proposed, merged into the target. A new name
 * takes the project's prefix, which is not typed; an existing branch is picked
 * from the repository's list. The daemon judges every name
 * (`POST …/integration/branch`), so the field never accepts one the plan's
 * answer would refuse.
 */
function BranchField({
  landing,
  kind,
  onKind,
  topic,
  onTopic,
  picked,
  onPicked,
  finish,
  onFinish,
  check,
  resolvesIssues,
  onResolvesIssues,
  disabled,
}: {
  landing: SeriesPlanLanding;
  kind: SeriesPlanBranch['kind'];
  onKind: (kind: SeriesPlanBranch['kind']) => void;
  topic: string;
  onTopic: (topic: string) => void;
  picked: string;
  onPicked: (name: string) => void;
  finish: SeriesPlanFinish;
  onFinish: (finish: SeriesPlanFinish) => void;
  check: BranchCheck;
  resolvesIssues: boolean;
  onResolvesIssues: (value: boolean) => void;
  disabled: boolean;
}) {
  const panelId = useId();
  const resolvesId = useId();
  // A name to fix opens the field: folded, the error would stay unseen.
  const [open, setOpen] = useState(() => check.state === 'refused');
  useEffect(() => { if (check.state === 'refused') setOpen(true); }, [check.state]);
  const pr = landsThroughPr(landing);
  const target = landingTarget(landing);
  const typed = branchFullName(topic, landing.prefix);
  const named = kind === 'existing' ? picked : typed;
  const shown = check.state === 'ok' ? check.branch : named;
  const refused = check.state === 'refused';
  const continuing = carriesOn(landing, kind, picked);
  // The box only means something with a pull request that closes issues.
  const offersResolves = pr && finish === 'merge';
  const labelClass = 'w-[76px] shrink-0 text-[12px] font-medium sm:w-[92px]';
  const hintClass = 'text-[10.5px] sm:pl-[100px]';
  return (
    <section className={cn('rounded-md', VEIL)} data-testid="plan-branch">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className={cn('flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left transition-colors', VEIL_HOVER, FOCUS_RING)}
      >
        <ChevronRight aria-hidden className={cn('h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />
        <span className="shrink-0 text-[12px] font-medium">{t('taskForm.seriesPlan.branch.advanced')}</span>
        <span className="flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
          <GitBranch aria-hidden className="size-3 shrink-0" />
          <span className="truncate" data-testid="plan-branch-summary">{shown || t('taskForm.seriesPlan.branch.unpicked')}</span>
          <span className="shrink-0" data-testid="plan-finish-summary">· {finishSummary(landing, finish)}</span>
          {/* Folded, the ticked box would go unseen: the summary says it. */}
          {offersResolves && resolvesIssues && (
            <span className="ml-1 inline-flex shrink-0 items-center gap-1 text-foreground/75" data-testid="plan-resolves-summary" title={t('taskForm.seriesPlan.branch.resolvesIssues')}>
              <CircleCheck aria-hidden className="size-3" />{t('taskForm.seriesPlan.branch.resolvesIssuesSummary')}
            </span>
          )}
        </span>
      </button>
      {landing.viaPipeline && (
        <p className="m-0 px-2.5 pb-2 text-[11px] text-muted-foreground" data-testid="plan-pipeline-pr">
          {t('taskForm.seriesPlan.branch.pipelinePr', { target })}
          {landing.viaPipeline.refusal && (
            <span role="alert" className="block text-destructive">
              {t('taskForm.seriesPlan.branch.pipelinePrRefused', { detail: landing.viaPipeline.refusal })}
            </span>
          )}
        </p>
      )}
      {open && (
        <div id={panelId} className="flex flex-col gap-1.5 px-2.5 pb-2.5">
          <div className="flex items-center gap-2">
            <span className={labelClass}>{t('taskForm.seriesPlan.branch.label')}</span>
            <Segmented
              label={t('taskForm.seriesPlan.branch.kindLabel')}
              value={kind}
              options={[
                { value: 'new', label: t('taskForm.seriesPlan.branch.kindNew') },
                { value: 'existing', label: t('taskForm.seriesPlan.branch.kindExisting') },
              ]}
              onChange={onKind}
              disabled={disabled}
              testId="plan-branch-kind"
            />
          </div>
          <div className="flex items-start gap-2 sm:pl-[100px]">
            {kind === 'existing' ? (
              <ExistingBranchList
                branches={startableBranches(landing)}
                picked={picked}
                onPick={onPicked}
                disabled={disabled}
                invalid={refused}
              />
            ) : (
              <div
                className={cn(
                  'flex h-8 min-w-0 flex-1 items-center rounded px-2 text-[12px]',
                  INSET,
                  refused && 'ring-1 ring-inset ring-destructive/60',
                )}
              >
                <span className="shrink-0 text-muted-foreground" data-testid="plan-branch-prefix">{landing.prefix}</span>
                <input
                  aria-label={t('taskForm.seriesPlan.branch.label')}
                  value={topic}
                  disabled={disabled}
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={refused}
                  onChange={(e) => onTopic(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent outline-none disabled:opacity-70 [@media_(pointer:coarse)]:text-[16px]"
                  data-testid="plan-branch-input"
                />
              </div>
            )}
          </div>
          {refused ? (
            <span role="alert" className={cn(hintClass, 'text-destructive')} data-testid="plan-branch-error">{check.message}</span>
          ) : kind === 'new' && check.state === 'ok' && check.branch !== typed ? (
            <span className={cn(hintClass, 'text-muted-foreground')}>
              {t('taskForm.seriesPlan.branch.createdAs', { branch: check.branch })}
            </span>
          ) : continuing ? (
            <span className={cn(hintClass, 'text-muted-foreground')} data-testid="plan-branch-continues">{t('taskForm.seriesPlan.branch.continues')}</span>
          ) : null}
          <div className="flex items-center gap-2 pt-1">
            <span className={labelClass}>{t('taskForm.seriesPlan.branch.finishLabel')}</span>
            <Segmented
              label={t('taskForm.seriesPlan.branch.finishLabel')}
              value={finish}
              options={[
                {
                  value: 'merge',
                  label: pr ? t('taskForm.seriesPlan.branch.finishPr', { target }) : t('taskForm.seriesPlan.branch.finishMerge', { target }),
                },
                { value: 'keep', label: t('taskForm.seriesPlan.branch.finishKeep'), title: t('taskForm.seriesPlan.branch.finishKeepHint') },
              ]}
              onChange={onFinish}
              disabled={disabled}
              testId="plan-finish"
            />
          </div>
          {offersResolves && (
            <div className="flex items-center gap-2 pt-1 sm:pl-[100px]" title={t('taskForm.seriesPlan.branch.resolvesIssuesHint')}>
              <input
                id={resolvesId}
                type="checkbox"
                checked={resolvesIssues}
                disabled={disabled}
                onChange={(e) => onResolvesIssues(e.target.checked)}
                className="size-3.5 shrink-0 accent-primary"
                data-testid="plan-resolves-issues"
              />
              <label htmlFor={resolvesId} className="text-[12px]">{t('taskForm.seriesPlan.branch.resolvesIssues')}</label>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Why a pipeline cannot run in the job's project, in plain words. */
function reasonText(u: PipelineUnavailable): string {
  const { key, vars } = unavailableText(u);
  return t(key, vars);
}

/** The pipeline a bloc's menu names, as the card resolves it. */
type BlocPipeline = {
  /** The pipeline it follows: the one named, else `full` when that one is
   *  gone or cannot run here. */
  option: PlanPipelineOption | null;
  /** The id named that the list no longer has, or that cannot run here. */
  missing: string | null;
  /** Its reason when it cannot run here. */
  reason: string | null;
  /** Named before the list is read: the launch waits for it. */
  unresolved: boolean;
};

/** "Launch N tasks" at the right, with what waits beside it: above and below
 *  the blocs, so a long plan never hides it. */
function LaunchBar({
  readyParts, waiting, canLaunch, onLaunch, onCancel, busy, cancel,
}: {
  readyParts: number;
  waiting: number;
  canLaunch: boolean;
  onLaunch: () => void;
  onCancel: () => void;
  busy: boolean;
  /** Only the lower bar carries Cancel: one is enough. */
  cancel: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2" data-testid="plan-launch-bar">
      <span className="min-w-0 flex-1 text-right text-[11.5px] text-muted-foreground" data-testid="plan-waiting">
        {waiting > 0 ? t('taskForm.seriesPlan.blocs.waiting', { count: waiting }) : t('taskForm.seriesPlan.blocs.allLeave')}
      </span>
      {cancel && (
        <Button size="sm" variant="ghost" disabled={busy} onClick={onCancel} className={cn('h-7 gap-1.5', VEIL, VEIL_HOVER)}>
          {t('taskForm.cancel')}
        </Button>
      )}
      <Button size="sm" disabled={!canLaunch} onClick={onLaunch} className="h-7 gap-1.5" data-testid="plan-launch">
        {readyParts > 0 ? t('taskForm.seriesPlan.blocs.launch', { count: readyParts }) : t('taskForm.seriesPlan.blocs.nothing')}
      </Button>
    </div>
  );
}

/** The model rows of a bloc, its presets, and its reset. */
function BlocModels({
  bloc, choice, rows, pipeline, picks, onPick, onPairs, onPipeline, presetPipelines, defaults, catalog, disabled,
}: {
  bloc: string;
  choice: BlocChoice;
  rows: readonly SeriesPlanRole[];
  pipeline: PlanPipelineOption | null;
  picks: BlocPicks;
  onPick: (key: string, value: Pair | undefined) => void;
  onPairs: (column: PresetColumn, pairs: Partial<Record<SeriesPlanRole, Pair>>) => void;
  /** A preset that names a pipeline moves the bloc to it. */
  onPipeline: (id: string) => void;
  presetPipelines?: PresetPipelines;
  defaults: SeriesPlanDefaults | undefined;
  catalog: BackendCatalog;
  disabled: boolean;
}) {
  const mission = choice === BLOC_NEW_MISSION;
  // A new mission takes a model only: its fallback is the series pilot's.
  const columns: Record<PresetColumn, readonly SeriesPlanRole[]> = { main: rows, fallback: mission ? [] : rows };
  /** The backend a step model without one rides on: the role's own today. */
  const roleBackend = (role: SeriesPlanRole) => parsePair(defaults?.[role]?.model)?.backend;
  const cell = (role: SeriesPlanRole, column: PresetColumn) => {
    const step = pipeline ? stepDefault(pipeline, role, column, roleBackend(role)) : undefined;
    return inheritOf(catalog, step, column === 'main' ? defaults?.[role]?.model : defaults?.[role]?.fallback, column);
  };
  // A person's step has no model: it is said in its place.
  const people = (pipeline?.steps ?? []).filter((s) => s.kind === 'human');
  const header = (column: PresetColumn) => columns[column].length > 0 && (
    <PresetSaveButton
      catalog={catalog}
      column={column}
      roles={columns[column]}
      picks={shownPicks(columns[column], picks, (role, col) => cell(role, col).pair)}
      pipeline={pipeline ? { id: pipeline.id, name: pipelineName(pipeline) } : undefined}
      disabled={disabled}
    />
  );
  return (
    <div className={cn('mt-1.5 flex flex-col gap-2 rounded-md p-2', INSET)} data-testid="bloc-models-panel">
      <PlanPresetBar
        catalog={catalog}
        roles={columns}
        onApply={(column, pairs, id) => {
          if (id !== undefined && id !== choice) onPipeline(id);
          onPairs(column, pairs);
        }}
        pipelines={presetPipelines}
        disabled={disabled}
      />
      <div className="flex items-center gap-2 px-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
        <span className="w-[68px] shrink-0" />
        <span className="flex min-w-0 flex-1 items-center justify-between gap-1">{t('taskForm.seriesPlan.model')}{header('main')}</span>
        {!mission && <span className="flex min-w-0 flex-1 items-center justify-between gap-1">{t('taskForm.seriesPlan.fallback')}{header('fallback')}</span>}
      </div>
      {rows.map((role) => {
        const main = cell(role, 'main');
        const fb = cell(role, 'fallback');
        return (
          <div key={role} className="flex items-center gap-2" data-bloc-row={role}>
            <span className="w-[68px] shrink-0 truncate text-[11.5px] text-muted-foreground">{t(ROLE_LABEL[role])}</span>
            <ModelSelect
              catalog={catalog}
              value={picks[`${role}:main`]}
              onChange={(v) => onPick(`${role}:main`, v)}
              inheritLabel={main.label}
              inheritPair={main.pair}
              disabled={disabled}
              title={t('taskForm.seriesPlan.blocs.models.cellMain', { bloc, role: t(ROLE_LABEL[role]) })}
            />
            {!mission && (
              <ModelSelect
                catalog={catalog}
                value={picks[`${role}:fallback`]}
                onChange={(v) => onPick(`${role}:fallback`, v)}
                inheritLabel={fb.label}
                inheritPair={fb.pair}
                disabled={disabled}
                title={t('taskForm.seriesPlan.blocs.models.cellFallback', { bloc, role: t(ROLE_LABEL[role]) })}
              />
            )}
          </div>
        );
      })}
      {people.map((step) => (
        <div key={step.id} className="flex items-center gap-2" data-bloc-person>
          <span className="w-[68px] shrink-0 truncate text-[11.5px] text-muted-foreground">{t('kanbanPipelines.kind.human')}</span>
          <span className="min-w-0 flex-1 truncate px-2 text-[11.5px] text-muted-foreground">{t('taskForm.seriesPlan.blocs.models.person')}</span>
        </div>
      ))}
    </div>
  );
}

/** The destination menu of a bloc: a native select, grouped in the three
 *  kinds of destination the spec names. */
function DestinationMenu({
  bloc, value, pipelines, onChange, disabled,
}: {
  bloc: string;
  value: BlocChoice;
  pipelines: readonly PlanPipelineOption[];
  onChange: (choice: BlocChoice) => void;
  disabled: boolean;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="px-0.5 text-[11px] font-semibold text-muted-foreground">
        {t('taskForm.seriesPlan.blocs.destination')}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-label={t('taskForm.seriesPlan.blocs.destinationOf', { bloc })}
        className={cn(
          'h-8 w-full min-w-0 rounded px-2 text-[12.5px] font-medium disabled:opacity-70 [@media_(pointer:coarse)]:text-[16px]',
          value === BLOC_WAIT ? WAIT_TINT : INSET,
          FOCUS_RING,
        )}
        data-testid="bloc-destination"
      >
        <optgroup label={t('taskForm.seriesPlan.blocs.groupKanban')} data-group="kanban">
          {pipelines.map((o) => (
            <option key={o.id} value={o.id} disabled={!!o.unavailable}>
              {o.unavailable ? t('taskForm.seriesPlan.pipeline.optionUnavailable', { name: pipelineName(o), reason: reasonText(o.unavailable) }) : pipelineName(o)}
            </option>
          ))}
        </optgroup>
        <optgroup label={t('taskForm.seriesPlan.blocs.groupSequence')} data-group="sequence">
          <option value={BLOC_HERE}>{t('taskForm.seriesPlan.blocs.here')}</option>
          <option value={BLOC_NEW_MISSION}>{t('taskForm.seriesPlan.blocs.newMission')}</option>
        </optgroup>
        <optgroup label={t('taskForm.seriesPlan.blocs.groupWait')} data-group="wait">
          <option value={BLOC_WAIT}>{t('taskForm.seriesPlan.blocs.wait')}</option>
        </optgroup>
      </select>
    </div>
  );
}

/** One bloc: its parts on one side, where it goes on the other. */
function BlocCard({
  bloc, choice, onChoice, pipelines, resolved, rows, changed, open, onToggle, onReset, note, onNote, models, disabled,
}: {
  bloc: PlanBloc;
  choice: BlocChoice;
  onChoice: (choice: BlocChoice) => void;
  pipelines: readonly PlanPipelineOption[];
  resolved: BlocPipeline;
  rows: readonly SeriesPlanRole[];
  changed: number;
  open: boolean;
  onToggle: () => void;
  onReset: () => void;
  note: string;
  onNote: (note: string) => void;
  models: ReactNode;
  disabled: boolean;
}) {
  const panelId = useId();
  const waits = choice === BLOC_WAIT;
  const mission = choice === BLOC_NEW_MISSION;
  // A pipeline gone or unavailable: the menu shows the `full` it falls back to.
  const shown = resolved.missing ? DEFAULT_PLAN_PIPELINE : choice;
  const offersModels = blocCarriesModels(bloc.name, choice) && (mission || rows.length > 0);
  const line = waits
    ? (bloc.missing ? { text: t('taskForm.seriesPlan.blocs.missing', { missing: bloc.missing }), warn: true } : bloc.reason ? { text: bloc.reason, warn: false } : null)
    : bloc.held && !bloc.reason ? { text: t('taskForm.seriesPlan.blocs.sentAnyway'), warn: false }
      : bloc.reason ? { text: bloc.reason, warn: false } : null;
  return (
    <section
      className="grid grid-cols-1 overflow-hidden rounded-lg sm:grid-cols-[minmax(0,1fr)_minmax(0,280px)]"
      data-testid="plan-bloc"
      data-bloc={bloc.name}
      data-state={waits ? 'wait' : 'ready'}
    >
      <div className={cn('flex min-w-0 flex-col gap-1 px-3 py-2.5', BLOC_LEFT)}>
        <div className="text-[12.5px] font-semibold leading-snug" data-testid="bloc-name">{bloc.name}</div>
        {line && (
          <div className={cn('text-[11.5px] leading-snug', line.warn ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground')} data-testid="bloc-why">
            {line.text}
          </div>
        )}
        <ul className={cn('mt-1 flex flex-col gap-0.5', waits && 'opacity-55')} data-testid="bloc-parts">
          {bloc.parts.map(({ volet, index }) => (
            <li key={`${index}-${volet.title}`} className="flex items-baseline gap-2 text-[12px] leading-relaxed">
              <span aria-hidden className="size-1 shrink-0 -translate-y-0.5 rounded-full bg-muted-foreground" />
              <span className="min-w-0">
                <span>{volet.title}</span>
                {volet.description && <span className="text-muted-foreground"> — {volet.description}</span>}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className={cn('flex min-w-0 flex-col gap-1.5 px-3 py-2.5', BLOC_RIGHT)}>
        <DestinationMenu
          bloc={bloc.name}
          value={shown}
          pipelines={resolved.unresolved && resolved.option ? [...pipelines, resolved.option] : pipelines}
          onChange={onChoice}
          disabled={disabled}
        />
        {resolved.missing && (
          <div role="status" className="rounded px-1 text-[10.5px] leading-snug text-amber-700 dark:text-amber-300" data-testid="bloc-pipeline-missing">
            {resolved.reason
              ? t('taskForm.seriesPlan.pipeline.unavailable', { id: resolved.missing, reason: resolved.reason })
              : t('taskForm.seriesPlan.pipeline.missing', { id: resolved.missing })}
          </div>
        )}
        {waits ? (
          <input
            value={note}
            disabled={disabled}
            onChange={(e) => onNote(e.target.value)}
            maxLength={2000}
            aria-label={t('taskForm.seriesPlan.blocs.noteLabel', { bloc: bloc.name })}
            placeholder={t(bloc.missing ? 'taskForm.seriesPlan.blocs.notePlaceholderMissing' : 'taskForm.seriesPlan.blocs.notePlaceholder')}
            className={cn(
              'h-8 w-full min-w-0 rounded px-2 text-[12px] placeholder:text-muted-foreground/70 disabled:opacity-70 [@media_(pointer:coarse)]:text-[16px]',
              INSET,
              FOCUS_RING,
            )}
            data-testid="bloc-note"
          />
        ) : offersModels ? (
          <div className="flex flex-col">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={onToggle}
                className={cn('flex min-w-0 items-center gap-1 rounded text-left text-[11.5px] text-muted-foreground transition-colors hover:text-foreground', FOCUS_RING)}
                data-testid="bloc-models"
              >
                <span className="truncate">
                  {changed > 0 ? (
                    <>
                      {t(mission ? 'taskForm.seriesPlan.blocs.models.labelMission' : 'taskForm.seriesPlan.blocs.models.label')}{' '}
                      <span className="font-semibold text-primary">{t('taskForm.seriesPlan.blocs.models.changed', { count: changed })}</span>
                    </>
                  ) : t(mission ? 'taskForm.seriesPlan.blocs.models.mission' : 'taskForm.seriesPlan.blocs.models.pipeline')}
                </span>
                <ChevronDown aria-hidden className={cn('size-3 shrink-0 transition-transform', open && 'rotate-180')} />
              </button>
              {changed > 0 && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={onReset}
                  className={cn('shrink-0 rounded px-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground', FOCUS_RING)}
                  data-testid="bloc-models-reset"
                >
                  {t('taskForm.seriesPlan.blocs.models.reset')}
                </button>
              )}
            </div>
            {open && <div id={panelId}>{models}</div>}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** The name a receipt gives a destination. */
function destinationText(destination: Exclude<PlanReceipt['blocs'][number]['destination'], { kind: 'wait' }>, options: readonly PlanPipelineOption[]): string {
  if (destination.kind === 'here') return t('taskForm.seriesPlan.blocs.here');
  if (destination.kind === 'new-mission') return t('taskForm.seriesPlan.blocs.newMission');
  const option = options.find((o) => o.id === destination.pipeline);
  return option ? pipelineName(option) : destination.pipeline;
}

/** The round of the series this card belongs to, from the second on. */
function RoundLine({ round, earlier }: { round: number | undefined; earlier: number | undefined }) {
  if (!round || round < 2) return null;
  return (
    <div className="text-[11.5px] text-muted-foreground" data-testid="plan-round">
      <span className="font-medium text-foreground/80">{t('taskForm.seriesPlan.blocs.round', { round })}</span>
      {earlier !== undefined && earlier > 0 && <> · {t('taskForm.seriesPlan.blocs.earlier', { count: earlier })}</>}
    </div>
  );
}

/** What an answered card shows: what left and where, what stays in
 *  discussion. Not editable. */
function ReceiptView({ receipt, options }: { receipt: PlanReceipt; options: readonly PlanPipelineOption[] }) {
  const left = receipt.blocs.filter((b) => b.destination.kind !== 'wait');
  const held = receipt.blocs.filter((b) => b.destination.kind === 'wait');
  const tag = (kind: string) => t(kind === 'pipeline' ? 'taskForm.seriesPlan.blocs.receipt.tagKanban'
    : kind === 'here' ? 'taskForm.seriesPlan.blocs.receipt.tagHere' : 'taskForm.seriesPlan.blocs.receipt.tagNewMission');
  return (
    <div className="flex flex-col gap-1.5" data-testid="plan-receipt">
      {left.length > 0 && (
        <>
          <div className="px-0.5 pt-1 text-[11.5px] font-semibold text-muted-foreground">{t('taskForm.seriesPlan.blocs.receipt.launched')}</div>
          {left.map((b) => (
            <div key={b.bloc} className={cn('flex flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-md px-3 py-1.5', VEIL)} data-receipt-bloc={b.bloc}>
              <span className="text-[12px] font-semibold">{b.bloc}</span>
              <span className="min-w-0 flex-1 text-[11.5px] text-muted-foreground">
                {t('taskForm.seriesPlan.blocs.receipt.line', {
                  count: b.parts,
                  destination: destinationText(b.destination as Exclude<typeof b.destination, { kind: 'wait' }>, options),
                })}
                {b.changed > 0 && <> · {t('taskForm.seriesPlan.blocs.receipt.changed', { count: b.changed })}</>}
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2 py-px text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                {tag(b.destination.kind)}
              </span>
            </div>
          ))}
        </>
      )}
      {held.length > 0 && (
        <>
          <div className="px-0.5 pt-1 text-[11.5px] font-semibold text-muted-foreground">{t('taskForm.seriesPlan.blocs.receipt.talking')}</div>
          {held.map((b) => {
            const note = b.destination.kind === 'wait' ? b.destination.note : undefined;
            return (
              <div key={b.bloc} className={cn('flex flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-md px-3 py-1.5', VEIL)} data-receipt-bloc={b.bloc}>
                <span className="text-[12px] font-semibold">{b.bloc}</span>
                <span className="min-w-0 flex-1 text-[11.5px] text-muted-foreground">
                  {note || b.missing || t('taskForm.seriesPlan.blocs.receipt.heldByYou')}
                </span>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

export function SeriesPlanForm({
  form,
  pending,
  busy,
  onSubmit,
  onCancel,
  missionId = null,
  receipt = null,
}: {
  form: SeriesPlanFormPayload;
  pending: boolean;
  busy: boolean;
  /** `false` when the answer did not reach the daemon: the draft is kept. */
  onSubmit: (answer: SeriesPlanAnswer) => void | boolean | Promise<boolean>;
  onCancel: () => void;
  /** Scope of the session draft (`lib/series-plan-draft.ts`); none without it. */
  missionId?: string | null;
  /** The receipt the daemon kept with the answer (`planReceiptOf`): an
   *  answered card shows it, after a reload too. */
  receipt?: PlanReceipt | null;
}) {
  const catalog = useBackendCatalog();
  // A reload, or a card that expired and came back, starts from what the user
  // had already chosen. An answered card never reads it: it would show choices
  // that were not the ones sent.
  const [draft] = useState(() => (pending ? loadSeriesPlanDraft(sessionDraftStorage(), missionId, form) : null));
  const blocs = useMemo(() => planBlocs(form), [form]);
  /** What the card proposes before the person touches it: the draft keeps
   *  only what differs from it. */
  const [proposed] = useState(() => initialBlocChoices(form));
  const [choices, setChoices] = useState<Record<string, BlocChoice>>(() => initialBlocChoices(form, draft?.blocs));
  const [picks, setPicks] = useState<Record<string, BlocPicks>>(() => draft?.picks ?? {});
  const [notes, setNotes] = useState<Record<string, string>>(() => draft?.notes ?? {});
  const [openModels, setOpenModels] = useState<Record<string, boolean>>({});
  /** The account's pipelines: the built-ins show before (and without) them.
   *  A list that could not be read is not an empty one: a pipeline of the
   *  person's own stays selected, unresolved, until a retry reads it. */
  const [listed, setListed] = useState<{ state: PlanPipelineListState; pipelines: KanbanPipelineView[] }>({ state: 'loading', pipelines: [] });
  const [listAttempt, setListAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void listKanbanPipelines().then((read) => {
      if (!live) return;
      setListed((prev) => (read.ok ? { state: 'loaded', pipelines: read.value } : { state: 'failed', pipelines: prev.pipelines }));
    });
    return () => { live = false; };
  }, [listAttempt]);
  function retryList() {
    setListed((prev) => ({ ...prev, state: 'loading' }));
    setListAttempt((n) => n + 1);
  }
  const [note, setNote] = useState(() => draft?.note ?? '');
  const landing = form.landing;
  // The job under way opens picked among the existing branches; the person
  // may pick another one or name a new branch, which starts a new job.
  const [branchKind, setBranchKind] = useState<SeriesPlanBranch['kind']>(() =>
    (landing ? initialBranchKind(landing, draft?.branchKind) : 'new'));
  /** The new branch's topic, without the project's prefix. */
  const [topic, setTopic] = useState(() => (draft?.branch !== undefined ? draft.branch : landing && !landing.continues ? branchTopic(landing) : ''));
  /** The existing branch picked in the repository's list. */
  const [picked, setPicked] = useState(() => draft?.existing ?? (landing?.continues ? landing.branch : ''));
  const [finish, setFinish] = useState<SeriesPlanFinish>(() => (landing ? draft?.finish ?? landing.finish ?? 'merge' : 'merge'));
  const [branchCheck, setBranchCheck] = useState<BranchCheck>(() =>
    (landing ? initialBranchCheck(landing, branchKind, topic, picked) : { state: 'pending' }));
  const [resolvesIssues, setResolvesIssues] = useState(() => draft?.resolvesIssues === true);
  useEffect(() => {
    if (!landing || !pending) return;
    let name: string;
    if (carriesOn(landing, branchKind, picked)) { setBranchCheck({ state: 'ok', branch: landing.branch }); return; }
    if (branchKind === 'existing') {
      if (picked === '') { setBranchCheck({ state: 'refused', message: t('taskForm.seriesPlan.branch.pickExisting') }); return; }
      name = picked;
    } else {
      if (topic.trim() === '') { setBranchCheck({ state: 'refused', message: t('taskForm.seriesPlan.branch.empty') }); return; }
      // The opening already judged the proposal: no request until the name changes.
      if (topic === branchTopic(landing) && !landing.refusal) { setBranchCheck({ state: 'ok', branch: landing.branch }); return; }
      if (topic === branchTopic(landing) && landing.refusal) {
        setBranchCheck({ state: 'refused', message: t('apiErrors.plan_branch_refused', { detail: landing.refusal }) });
        return;
      }
      name = branchFullName(topic, landing.prefix);
    }
    setBranchCheck({ state: 'pending' });
    let live = true;
    // A pick is one click: no need to wait for the typing to settle.
    const timer = setTimeout(() => {
      void checkBranch(landing.project, name, branchKind).then((out) => { if (live) setBranchCheck(out); });
    }, branchKind === 'existing' ? 0 : 350);
    return () => { live = false; clearTimeout(timer); };
    // `landing` comes with `form`, a new object on every render of the card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchKind, topic, picked, pending]);
  useEffect(() => {
    if (!pending) return;
    const proposedTopic = landing && !landing.continues ? branchTopic(landing) : '';
    const branch = landing && topic !== proposedTopic ? { branch: topic } : {};
    const kind = landing && branchKind !== initialBranchKind(landing) ? { branchKind } : {};
    const existing = landing && picked !== '' && picked !== (landing.continues ? landing.branch : '') ? { existing: picked } : {};
    const changedFinish = landing && finish !== (landing.finish ?? 'merge') ? { finish } : {};
    const resolves = resolvesIssues ? { resolvesIssues: true as const } : {};
    const moved = Object.fromEntries(Object.entries(choices).filter(([name, choice]) => proposed[name] !== choice));
    saveSeriesPlanDraft(sessionDraftStorage(), missionId, form, {
      blocs: moved, picks, notes, note, ...branch, ...kind, ...existing, ...changedFinish, ...resolves,
    });
    // `form` is a new object on every render of the card; the draft follows what the user changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choices, picks, notes, note, topic, branchKind, picked, finish, resolvesIssues]);

  const availability = form.pipeline_availability;
  const options = useMemo(() => planPipelineOptions(listed.pipelines, availability ?? {}), [listed.pipelines, availability]);
  /** A bloc never follows `code-group`, whose grouped merge gathers the whole job. */
  const menuPipelines = useMemo(() => groupPipelineChoices(options), [options]);
  const fullOption = options.find((o) => o.id === DEFAULT_PLAN_PIPELINE)!;
  const disabled = !pending || busy;

  /** The pipeline a bloc's choice names, resolved against the list: one gone
   *  or unavailable falls back to `full`, said in the bloc. */
  function pipelineOf(name: string): BlocPipeline {
    const choice = choices[name] ?? DEFAULT_PLAN_PIPELINE;
    if (!isPipelineChoice(choice)) return { option: null, missing: null, reason: null, unresolved: false };
    const r = resolvePlanPipeline(choice, options, listed.state);
    if (r.missing) return { option: fullOption, missing: r.missing, reason: r.unavailable ? reasonText(r.unavailable) : null, unresolved: false };
    return { option: r.option, missing: null, reason: null, unresolved: r.unresolved };
  }
  /** The choice the answer sends: `full` for a pipeline that fell back. */
  const sentChoice = (name: string): BlocChoice => (pipelineOf(name).missing ? DEFAULT_PLAN_PIPELINE : choices[name] ?? DEFAULT_PLAN_PIPELINE);
  /** A bloc's model rows: the roles its pipeline's steps run on, or the new
   *  mission's model. */
  function rowsOf(name: string): readonly SeriesPlanRole[] {
    const choice = sentChoice(name);
    if (choice === BLOC_NEW_MISSION) return ['mission'];
    const { option } = pipelineOf(name);
    return option ? planGroupRoles('kanban', fullOption, option) : [];
  }
  const presetPipelines: PresetPipelines = {
    known: listed.state === 'loaded' ? menuPipelines.map((o) => o.id) : null,
    fallback: fullOption.id,
    // A pipeline whose steps are not read yet may run on any role: a preset
    // applied before the list keeps all its pairs, and the rows the pipeline
    // really has decide, once read, what is shown and sent.
    rolesFor: (id) => {
      const option = options.find((o) => o.id === id);
      const rows = option ? planGroupRoles('kanban', fullOption, option)
        : listed.state === 'loaded' ? planGroupRoles('kanban', fullOption, fullOption) : PLAN_GROUP_ROLES;
      return { main: rows, fallback: rows };
    },
    nameOf: (id) => {
      const option = options.find((o) => o.id === id);
      return option ? pipelineName(option) : id;
    },
  };

  const ready = blocs.filter((b) => choices[b.name] !== BLOC_WAIT);
  const readyParts = ready.reduce((n, b) => n + b.parts.length, 0);
  const waiting = blocs.length - ready.length;
  const kanbanBlocs = blocs.filter((b) => isPipelineChoice(sentChoice(b.name)));
  /** Pipelines of the person's own named while the list is not read (or could
   *  not be): the launch waits for them, never sends a guess. */
  const unresolved = blocs.flatMap((b) => (pipelineOf(b.name).unresolved ? [choices[b.name]!] : []));
  const waitsForList = unresolved.length > 0;
  // A bloc on a pipeline that opens a pull request lands the whole job through
  // one (`planOpensPullRequest` of the daemon).
  const opensPr = kanbanBlocs.some((b) => (pipelineOf(b.name).option?.steps ?? []).some((s) => s.kind === 'open_pr'));
  // The branch and the finish are the Kanban job's: shown only when a bloc
  // goes there.
  const shownLanding = landing && kanbanBlocs.length > 0 ? landingForPipeline(landing, opensPr) : undefined;
  // A project that cannot open the pull request its pipeline asks for: the
  // daemon would refuse the plan, the card says why before.
  const branchRefused = shownLanding !== undefined && (branchCheck.state === 'refused' || !!shownLanding.viaPipeline?.refusal);
  const canLaunch = pending && !busy && readyParts > 0 && !branchRefused && !waitsForList;

  function choose(name: string, choice: BlocChoice) {
    if (!isBlocChoice(choice)) return;
    setChoices((prev) => ({ ...prev, [name]: choice }));
    // Models belong to a destination: a new one starts from its own.
    setPicks((prev) => ({ ...prev, [name]: {} }));
    setOpenModels((prev) => ({ ...prev, [name]: false }));
  }

  async function submit() {
    if (!canLaunch) return;
    const sentChoices = Object.fromEntries(blocs.map((b) => [b.name, sentChoice(b.name)]));
    const answer: SeriesPlanAnswer = {
      ...blocAnswer(blocs, sentChoices, notes, picks, rowsOf),
      note: note.trim() || undefined,
      ...(shownLanding ? { branch: answerBranch(shownLanding, branchKind, topic, picked), finish } : {}),
      ...(shownLanding && landsThroughPr(shownLanding) && finish === 'merge' && resolvesIssues ? { resolves_issues: true } : {}),
    };
    const delivered = await onSubmit(answer);
    if (delivered !== false) clearSeriesPlanDraft(sessionDraftStorage(), missionId, form);
  }

  // Only the daemon's receipt: it may still refuse a plan it received, and a
  // receipt built here would then show tasks that never left.
  const shownReceipt = !pending ? receipt : null;
  const header = (
    <div>
      <div className="text-[12.5px] text-muted-foreground">{t('taskForm.seriesPlan.heading')}</div>
      <div className="mt-0.5 text-[13.5px] font-medium leading-snug">{form.chantier}</div>
      <RoundLine round={shownReceipt?.round ?? form.round?.number} earlier={shownReceipt?.earlierTasks ?? form.round?.earlier_tasks} />
    </div>
  );
  if (shownReceipt) {
    return (
      <div className="flex flex-col gap-2">
        {header}
        <ReceiptView receipt={shownReceipt} options={options} />
      </div>
    );
  }

  const bar = (lower: boolean) => (
    <LaunchBar
      readyParts={readyParts}
      waiting={waiting}
      canLaunch={canLaunch}
      onLaunch={() => void submit()}
      onCancel={onCancel}
      busy={busy}
      cancel={lower}
    />
  );

  return (
    <div className="flex flex-col gap-2.5">
      {header}
      {pending && bar(false)}

      {listed.state === 'failed' && (
        <div role="alert" className="flex items-start gap-2 rounded-md bg-amber-500/10 px-2.5 py-1.5 text-[11.5px] text-foreground/80" data-testid="plan-pipelines-failed">
          <span className="min-w-0 flex-1">
            {t('taskForm.seriesPlan.pipeline.listFailed')}
            {waitsForList && ` ${t('taskForm.seriesPlan.pipeline.listFailedKept', { ids: unresolved.map((id) => `“${id}”`).join(', ') })}`}
          </span>
          <button
            type="button"
            onClick={retryList}
            className={cn('shrink-0 rounded px-2 py-0.5 text-[11px] font-medium transition-colors', VEIL, VEIL_HOVER, FOCUS_RING)}
            data-testid="plan-pipelines-retry"
          >
            {t('taskForm.seriesPlan.pipeline.retry')}
          </button>
        </div>
      )}
      {listed.state === 'loading' && waitsForList && (
        <div role="status" className="text-[11px] text-muted-foreground" data-testid="plan-pipelines-loading">
          {t('taskForm.seriesPlan.pipeline.listLoading')}
        </div>
      )}

      <div className="flex flex-col gap-2" data-testid="plan-blocs">
        {blocs.map((bloc) => {
          const choice = choices[bloc.name] ?? DEFAULT_PLAN_PIPELINE;
          const resolved = pipelineOf(bloc.name);
          const rows = rowsOf(bloc.name);
          const own = picks[bloc.name] ?? {};
          return (
            <BlocCard
              key={bloc.name}
              bloc={bloc}
              choice={choice}
              onChoice={(c) => choose(bloc.name, c)}
              pipelines={menuPipelines}
              resolved={resolved}
              rows={rows}
              changed={changedCount(own, rows, sentChoice(bloc.name))}
              open={openModels[bloc.name] === true}
              onToggle={() => setOpenModels((prev) => ({ ...prev, [bloc.name]: !prev[bloc.name] }))}
              onReset={() => setPicks((prev) => ({ ...prev, [bloc.name]: {} }))}
              note={notes[bloc.name] ?? ''}
              onNote={(value) => setNotes((prev) => ({ ...prev, [bloc.name]: value }))}
              disabled={disabled}
              models={(
                <BlocModels
                  bloc={bloc.name}
                  choice={choice}
                  rows={rows}
                  pipeline={resolved.option}
                  picks={own}
                  onPick={(key, value) => setPicks((prev) => ({ ...prev, [bloc.name]: withPick(prev[bloc.name] ?? {}, key, value) }))}
                  onPairs={(column, pairs) => setPicks((prev) => ({ ...prev, [bloc.name]: withPairs(prev[bloc.name] ?? {}, column, pairs) }))}
                  onPipeline={(id) => { if (isBlocChoice(id)) setChoices((prev) => ({ ...prev, [bloc.name]: id })); }}
                  presetPipelines={isPipelineChoice(choice) ? presetPipelines : undefined}
                  defaults={form.defaults}
                  catalog={catalog}
                  disabled={disabled}
                />
              )}
            />
          );
        })}
      </div>

      {shownLanding && (
        <BranchField
          landing={shownLanding}
          kind={branchKind}
          onKind={setBranchKind}
          topic={topic}
          onTopic={setTopic}
          picked={picked}
          onPicked={setPicked}
          finish={finish}
          onFinish={setFinish}
          check={branchCheck}
          resolvesIssues={resolvesIssues}
          onResolvesIssues={setResolvesIssues}
          disabled={disabled}
        />
      )}

      <textarea
        value={note}
        disabled={disabled}
        onChange={(e) => setNote(e.target.value)}
        placeholder={t('taskForm.seriesPlan.notePlaceholder')}
        className={cn(
          'min-h-[52px] w-full resize-y rounded-md px-2.5 py-1.5 text-[12.5px] leading-snug transition-colors [@media_(pointer:coarse)]:text-[16px]',
          'placeholder:text-muted-foreground/60 focus-visible:bg-foreground/[0.06] dark:focus-visible:bg-foreground/[0.10] disabled:opacity-70',
          VEIL,
          FOCUS_RING,
        )}
      />

      {pending ? bar(true) : (
        <span className={cn('w-fit rounded px-2 py-0.5 text-[10.5px] text-muted-foreground', VEIL)}>
          {t('taskForm.seriesPlan.answered')}
        </span>
      )}
    </div>
  );
}
