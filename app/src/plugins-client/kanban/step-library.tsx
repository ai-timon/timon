'use client';

/**
 * The step library, the "Steps" tab of `/kanban/pipelines`: the built-in
 * step templates and the account's own, each opened in the pipeline
 * editor's inspector (who runs it, its models, instructions, what it hands
 * over and what it proves, label above field). A built-in is read-only and
 * duplicated to be changed; an own template is created, changed (each save
 * a new version, the pipelines that name an earlier one keep it), duplicated
 * or deleted (refused while a pipeline uses it, the daemon says which).
 *
 * The template is edited as the one step it describes: the inspector's
 * fields are handed a one-step pipeline whose edits are read back into the
 * template (`step-library-model.ts`); nothing of a graph is shown.
 */
import { useCallback, useEffect, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { toast } from 'sonner';
import {
  BookOpen, Bug, Code2, Copy, FileText, GitMerge, Plus, Rocket, SearchCheck, ShieldCheck, Shapes, Trash2, User, type LucideIcon,
} from 'lucide-react';
import { confirmAction } from '@/components/confirm-dialog/confirm-dialog-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useCan } from '@/hooks/use-me';
import { hasKey, t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { HumanStepForm } from './human-step-form';
import { proofText } from './pipeline-editor-model';
import type { PipelineEditorValue } from './pipeline-editor-context';
import { MAX_PROOFS } from './pipeline-edit-model';
import { useLeaveGuard } from './pipeline-leave-guard';
import {
  AddProof, AgentFields, AssigneeField, assigneeText, ContractFields, HumanInstructionsField, IssueLines, Labelled, ProofRow,
} from './pipeline-step-editing';
import type { ChainStepKind, KanbanPipelineView, PipelineOutputField } from './pipeline-types';
import {
  createStepTemplate, deleteStepTemplate, duplicateStepTemplate, listStepTemplates, templateBody, templateChanged, updateStepTemplate,
  type StepTemplateBody, type StepTemplateView,
} from './step-library-api';
import {
  changeTemplateKind, NEW_TEMPLATE_ID, newTemplateDraft, orderTemplates, stepOfTemplate, switchExecutor, templateIssues, templateOfStep,
} from './step-library-model';
import type { PipelineIssue } from './pipeline-edit-model';
import { baseReplaced } from './kanban-proposal-model';
import { subscribeHandoff, takeHandoff } from './proposal-handoff';

const SELECT = 'h-8 min-w-0 rounded-md border border-input bg-muted/40 px-2 text-[12.5px] [@media_(pointer:coarse)]:text-[16px]';
const KINDS: readonly ChainStepKind[] = ['code', 'review', 'merge', 'doc'];

/** The icons a template may name, and what each draws. */
const ICONS: Readonly<Record<string, LucideIcon>> = {
  code: Code2, 'search-check': SearchCheck, 'git-merge': GitMerge, 'book-open': BookOpen, user: User,
  'shield-check': ShieldCheck, 'file-text': FileText, bug: Bug, rocket: Rocket,
};

function iconOf(tpl: Pick<StepTemplateBody, 'icon' | 'executor' | 'kind'>): LucideIcon {
  if (tpl.icon && ICONS[tpl.icon]) return ICONS[tpl.icon]!;
  if (tpl.executor === 'human') return User;
  return { code: Code2, review: SearchCheck, merge: GitMerge, doc: BookOpen }[tpl.kind ?? 'code'] ?? Shapes;
}

/** A built-in's name and description are the daemon's English: translated by id. */
function nameOf(tpl: StepTemplateView): string {
  const key = `kanbanPipelines.library.builtinName.${tpl.id}`;
  return tpl.builtin && hasKey(key) ? t(key) : tpl.name;
}

function descriptionOf(tpl: StepTemplateView): string {
  const key = `kanbanPipelines.library.builtinDescription.${tpl.id}`;
  return tpl.builtin && hasKey(key) ? t(key) : tpl.description;
}

function executorText(tpl: Pick<StepTemplateBody, 'executor' | 'kind'>): string {
  return tpl.executor === 'human' ? t('kanbanPipelines.kind.human') : t(`kanbanPipelines.kind.${tpl.kind ?? 'code'}`);
}

function Section({ title, children }: { title: string; children: ReactNode }): ReactElement {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="m-0 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function TemplateTile({ tpl, size = 'sm' }: { tpl: Pick<StepTemplateBody, 'icon' | 'executor' | 'kind'>; size?: 'sm' | 'md' }): ReactElement {
  const Icon = iconOf(tpl);
  const tint = tpl.executor === 'human' ? '--warning' : '--primary';
  return (
    <span aria-hidden className={cn('grid flex-none place-items-center rounded-lg', size === 'md' ? 'size-9' : 'size-7')}
      style={{ background: `hsl(var(${tint}) / 0.16)`, color: `hsl(var(${tint}))` }}>
      <Icon className={size === 'md' ? 'size-[18px]' : 'size-4'} />
    </span>
  );
}

// ─── List ────────────────────────────────────────────────────────────────

function LibraryList({ templates, selectedId, dirtyNew, canEdit, onSelect, onCreate }: {
  templates: readonly StepTemplateView[];
  selectedId: string | null;
  dirtyNew: boolean;
  canEdit: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
}): ReactElement {
  const { builtin, mine } = orderTemplates(templates);
  const item = (tpl: StepTemplateView) => (
    <li key={tpl.id}>
      <button type="button" data-template-item={tpl.id} aria-current={selectedId === tpl.id ? 'true' : undefined} onClick={() => onSelect(tpl.id)}
        className={cn('flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors',
          selectedId === tpl.id ? 'bg-primary/10' : 'hover:bg-muted/60')}>
        <TemplateTile tpl={tpl} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[13px] font-semibold">{nameOf(tpl)}</span>
          <span className="truncate text-[11.5px] text-muted-foreground">
            {executorText(tpl)}{tpl.builtin ? '' : ` · ${t('kanbanPipelines.library.version', { version: tpl.version })}`}
          </span>
        </span>
      </button>
    </li>
  );
  return (
    <nav aria-label={t('kanbanPipelines.library.label')} className="timon-island flex max-h-64 w-full flex-none flex-col gap-4 overflow-y-auto p-3 lg:max-h-none lg:w-64">
      <div className="flex flex-col gap-1">
        <h3 className="m-0 px-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('kanbanPipelines.library.builtin')}</h3>
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{builtin.map(item)}</ul>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2 px-3">
          <h3 className="m-0 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('kanbanPipelines.library.mine')}</h3>
          {canEdit && !dirtyNew && (
            <button type="button" data-template-create onClick={onCreate}
              className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-primary hover:bg-primary/10">
              <Plus className="size-3.5" aria-hidden />{t('kanbanPipelines.library.new')}
            </button>
          )}
        </div>
        {mine.length || dirtyNew ? (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {mine.map(item)}
            {dirtyNew && (
              <li>
                <button type="button" data-template-item={NEW_TEMPLATE_ID} aria-current={selectedId === NEW_TEMPLATE_ID ? 'true' : undefined}
                  onClick={() => onSelect(NEW_TEMPLATE_ID)}
                  className={cn('w-full rounded-lg px-3 py-2 text-left text-[13px] font-semibold', selectedId === NEW_TEMPLATE_ID ? 'bg-primary/10' : 'hover:bg-muted/60')}>
                  {t('kanbanPipelines.library.notSavedYet')}
                </button>
              </li>
            )}
          </ul>
        ) : <p className="m-0 px-3 text-[12px] text-muted-foreground">{t('kanbanPipelines.library.mineEmpty')}</p>}
      </div>
    </nav>
  );
}

// ─── Inspector ───────────────────────────────────────────────────────────

const noop = () => {};
const NO_EXTENSIONS = { kinds: [], proofs: [] };

/**
 * The template's step in the pipeline editor's inspector fields. A one-step
 * pipeline stands for it; an edit there is read back into the template.
 */
function TemplateFields({ draft, readOnly, saving, issues, onChange }: {
  draft: StepTemplateBody;
  readOnly: boolean;
  saving: boolean;
  issues: readonly PipelineIssue[];
  onChange: (next: StepTemplateBody) => void;
}): ReactElement {
  const step = stepOfTemplate(draft);
  const pipeline: KanbanPipelineView = {
    id: ':template', name: draft.name, version: 0, builtin: false, steps: [step], owner_user_id: null, created_at: null, updated_at: null,
  };
  const editor: PipelineEditorValue = {
    pipelines: [pipeline], loading: false, error: null, selected: pipeline, select: noop, selectedStepId: step.id, selectStep: noop,
    project: null, agents: {}, extensions: NO_EXTENSIONS, canEdit: !readOnly, readOnly, reload: async () => {},
    dirty: false, dirtyIds: [], edit: ({ steps }) => { if (steps[0]) onChange(templateOfStep(steps[0], draft)); },
    save: async () => false, discard: noop, resolveConflict: async () => false, create: noop, duplicate: async () => false,
    remove: async () => false, saving, conflict: false, writeError: null, issues,
  };
  const human = draft.executor === 'human';
  const verdict = step.proof.find((p) => p.id === 'review_verdict');
  const otherwise = t('kanbanPipelines.library.otherwise');
  const fields = Object.entries(step.output);

  if (readOnly) {
    return (
      <div data-template-readonly className="flex flex-col gap-4">
        <Section title={t('kanbanPipelines.library.runs')}>
          <p className="m-0 rounded-lg bg-muted/50 px-3 py-2 text-[12.5px]">
            {human ? assigneeText(step.assignee) : t('kanbanPipelines.runBy.card.post', { role: step.role ?? step.kind })}
          </p>
        </Section>
        <Section title={t('kanbanPipelines.inspector.instructions')}>
          <p className="m-0 whitespace-pre-wrap rounded-lg bg-muted/50 px-3 py-2 text-[12px] text-muted-foreground">
            {step.instructions || t('kanbanPipelines.inspector.noInstructionsHint')}
          </p>
        </Section>
        <Section title={t('kanbanPipelines.inspector.handsOver')}>
          {fields.length ? fields.map(([name, field]) => (
            <div key={name} data-output-field={name} className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-1.5 text-[12px]">
              <span className="font-medium">{name}</span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{fieldText(field)}</span>
            </div>
          )) : <p className="m-0 text-[12px] text-muted-foreground">{t('kanbanPipelines.inspector.handsOverEmpty')}</p>}
        </Section>
        <Section title={t('kanbanPipelines.leavesWhen')}>
          {step.proof.length ? step.proof.map((proof, i) => {
            const { key, vars } = proofText(proof);
            return <p key={i} data-proof={proof.id} className="m-0 rounded-lg bg-muted/50 px-3 py-2 text-[12px] font-medium">{t(key, vars)}</p>;
          }) : <p className="m-0 text-[12px] text-muted-foreground">{t('kanbanPipelines.inspector.noProof')}</p>}
        </Section>
      </div>
    );
  }

  return (
    <fieldset disabled={saving} data-template-fields className="contents">
      <Section title={t('kanbanPipelines.library.runs')}>
        <Labelled label={t('kanbanPipelines.library.executor')}
          aside={t(human ? 'kanbanPipelines.library.executorHuman' : 'kanbanPipelines.library.executorAgent')}>
          <select data-template-executor value={draft.executor} className={SELECT}
            onChange={(e) => onChange(switchExecutor(draft, e.target.value === 'human' ? 'human' : 'agent'))}>
            <option value="agent">{t('kanbanPipelines.library.anAgent')}</option>
            <option value="human">{t('kanbanPipelines.library.aPerson')}</option>
          </select>
        </Labelled>
        {!human && (
          <Labelled label={t('kanbanPipelines.inspector.kind')} aside={t(`kanbanPipelines.kindDescription.${draft.kind ?? 'code'}`)}>
            <select data-template-kind value={draft.kind ?? 'code'} className={SELECT}
              onChange={(e) => onChange(changeTemplateKind(draft, e.target.value as ChainStepKind))}>
              {KINDS.map((k) => <option key={k} value={k}>{t(`kanbanPipelines.kind.${k}`)}</option>)}
            </select>
          </Labelled>
        )}
      </Section>
      {human ? (
        <Section title={t('kanbanPipelines.human.who')}>
          <AssigneeField editor={editor} pipeline={pipeline} step={step} />
          <HumanInstructionsField editor={editor} pipeline={pipeline} step={step} />
        </Section>
      ) : (
        <Section title={t('kanbanPipelines.inspector.agent')}>
          <AgentFields editor={editor} pipeline={pipeline} step={step} />
        </Section>
      )}
      <Section title={t('kanbanPipelines.inspector.handsOver')}>
        <ContractFields editor={editor} pipeline={pipeline} step={step} />
      </Section>
      {human && (
        <Section title={t('kanbanPipelines.human.formPreview')}>
          <div data-human-preview className="rounded-lg bg-muted/40 p-3">
            <HumanStepForm fields={step.output} preview values={{}}
              verdict={verdict && verdict.id === 'review_verdict' ? { field: verdict.field, passes: verdict.equals } : null} />
          </div>
        </Section>
      )}
      <Section title={t('kanbanPipelines.leavesWhen')}>
        {step.proof.map((proof, i) => {
          const { key, vars } = proofText(proof);
          return (
            <div key={`${i}:${proof.id}`} data-proof={proof.id} className="flex flex-col gap-1">
              <ProofRow editor={editor} pipeline={pipeline} step={step} index={i} otherwise={otherwise}
                issues={issues.filter((x) => x.path[2] === 'proof' && x.path[3] === i)}>
                <span className="font-medium">{t(key, vars)}</span>
              </ProofRow>
            </div>
          );
        })}
        {step.proof.length < MAX_PROOFS && <AddProof editor={editor} pipeline={pipeline} step={step} />}
        <IssueLines issues={issues.filter((x) => x.path[2] === 'proof' && typeof x.path[3] !== 'number')} />
        <p className="m-0 text-[11.5px] text-muted-foreground/80">{otherwise}</p>
      </Section>
    </fieldset>
  );
}

function fieldText(field: PipelineOutputField): string {
  return field.type === 'enum'
    ? t('kanbanPipelines.fieldType.enumOf', { values: field.values.join(' · ') })
    : t(`kanbanPipelines.fieldType.${field.type}`);
}

// ─── Page ────────────────────────────────────────────────────────────────

type Note = { error: string | null; conflict: boolean; issues: PipelineIssue[] };
const NO_NOTE: Note = { error: null, conflict: false, issues: [] };

export function StepLibrary(): ReactElement {
  const canEdit = useCan('kanban-pipelines:manage') === true;
  const [templates, setTemplates] = useState<StepTemplateView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // One draft at a time: the template being changed, or a new one.
  // `baseVersion`: an agent's change opened from its card is saved from the
  // version it was proposed against, not the one listed now (a newer one
  // answers a conflict instead of being overwritten). `baseCreatedAt`: the
  // template it was proposed against, which a save names, so one deleted and
  // created again under its id since answers a conflict too.
  const [draft, setDraft] = useState<{ id: string; body: StepTemplateBody; baseVersion?: number; baseCreatedAt?: number } | null>(null);
  const [note, setNote] = useState<Note>(NO_NOTE);
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    const read = await listStepTemplates();
    if (read.ok) { setTemplates(read.value); setError(null); } else setError(read.error);
    setLoading(false);
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const [handoffs, setHandoffs] = useState(0);
  useEffect(() => subscribeHandoff(() => setHandoffs((n) => n + 1)), []);

  const stored = useMemo(() => templates.find((tpl) => tpl.id === selectedId) ?? null, [templates, selectedId]);
  const isNew = selectedId === NEW_TEMPLATE_ID;
  const selected = isNew ? null : stored ?? templates[0] ?? null;
  const body: StepTemplateBody | null = draft && draft.id === (isNew ? NEW_TEMPLATE_ID : selected?.id)
    ? draft.body : selected ? templateBody(selected) : null;
  const dirty = !!draft && (draft.id === NEW_TEMPLATE_ID || (selected !== null && draft.id === selected.id && templateChanged(selected, draft.body)));
  const readOnly = !canEdit || (!isNew && (selected?.builtin ?? true));
  // The library's draft lives in this component only: the page's tab back to
  // the pipelines unmounts it, so that tab asks as a link out does.
  useLeaveGuard(dirty, '[data-leaves-steps]');

  /** Moving to another template drops an unsaved change, once the person agreed. */
  const leave = async (): Promise<boolean> => {
    if (!dirty) return true;
    return confirmAction({
      title: t('kanbanPipelines.library.leaveTitle'),
      description: t('kanbanPipelines.library.leaveDescription'),
      confirmLabel: t('kanbanPipelines.library.leaveConfirm'),
      destructive: true,
    });
  };
  // An agent's proposal opened from its card: taken once the library is read,
  // as the unsaved draft of the template it changes, or of a new one. An
  // unsaved draft already here is only replaced once the person agreed.
  useEffect(() => {
    if (loading || !canEdit) return;
    const next = takeHandoff('step');
    if (!next) return;
    const target = next.id === null ? null : templates.find((tpl) => tpl.id === next.id);
    if (next.id !== null && (!target || target.builtin)) return;
    // Deleted and created again under its id since: not the template the
    // change was made from. Said aside, so a draft being edited keeps its notes.
    if (target && baseReplaced(next, target)) {
      toast.error(t('kanbanPipelines.proposal.baseReplaced.step'));
      return;
    }
    const id = target ? target.id : NEW_TEMPLATE_ID;
    void (async () => {
      if (dirty && !(await confirmAction({
        title: t('kanbanPipelines.proposal.replaceTitle'),
        description: t('kanbanPipelines.proposal.replaceDescription'),
        confirmLabel: t('kanbanPipelines.proposal.replaceConfirm'),
        destructive: true,
      }))) return;
      setDraft({
        id, body: next.body,
        ...(target && next.version !== null ? { baseVersion: next.version } : {}),
        ...(target && next.baseCreatedAt != null ? { baseCreatedAt: next.baseCreatedAt } : {}),
      });
      setNote(NO_NOTE);
      setSelectedId(id);
    })();
  }, [loading, canEdit, templates, handoffs, dirty]);

  const select = async (id: string) => {
    if (id === selectedId) return;
    if (!(await leave())) return;
    if (draft && draft.id !== id) setDraft(null);
    setNote(NO_NOTE);
    setSelectedId(id);
  };
  const create = async () => {
    if (!(await leave())) return;
    setDraft({ id: NEW_TEMPLATE_ID, body: newTemplateDraft(t('kanbanPipelines.library.newName')) });
    setNote(NO_NOTE);
    setSelectedId(NEW_TEMPLATE_ID);
  };
  const change = (next: StepTemplateBody) => {
    if (readOnly || saving) return;
    const id = isNew ? NEW_TEMPLATE_ID : selected!.id;
    setDraft((current) => {
      const kept = current?.id === id ? current : null;
      return {
        id, body: next,
        ...(kept?.baseVersion !== undefined ? { baseVersion: kept.baseVersion } : {}),
        ...(kept?.baseCreatedAt !== undefined ? { baseCreatedAt: kept.baseCreatedAt } : {}),
      };
    });
  };

  const save = async () => {
    if (!body || readOnly || saving) return;
    setSaving(true);
    try {
      const own = draft?.id === selected?.id ? draft : null;
      const from = own?.baseVersion !== undefined ? { ...selected!, version: own.baseVersion } : selected!;
      const written = isNew
        ? await createStepTemplate(templateBody(body))
        : await updateStepTemplate(from, templateBody(body), own?.baseCreatedAt);
      if (!written.ok) { setNote({ error: written.error, conflict: written.conflict, issues: written.issues }); return; }
      setNote(NO_NOTE);
      setDraft(null);
      setTemplates((all) => [...all.filter((tpl) => tpl.id !== written.value.id), written.value]);
      setSelectedId(written.value.id);
    } finally {
      setSaving(false);
    }
  };
  const duplicate = async () => {
    if (!selected || !canEdit || saving || !(await leave())) return;
    setSaving(true);
    try {
      const copy = await duplicateStepTemplate(selected.id);
      if (!copy.ok) { setNote({ error: copy.error, conflict: false, issues: [] }); return; }
      setNote(NO_NOTE);
      setDraft(null);
      setTemplates((all) => [...all, copy.value]);
      setSelectedId(copy.value.id);
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    if (isNew) { setDraft(null); setSelectedId(null); setNote(NO_NOTE); return; }
    if (!selected || readOnly || saving) return;
    const yes = await confirmAction({
      title: t('kanbanPipelines.library.deleteTitle', { name: selected.name }),
      description: t('kanbanPipelines.library.deleteDescription'),
      confirmLabel: t('kanbanPipelines.edit.delete'),
      destructive: true,
    });
    if (!yes) return;
    setSaving(true);
    try {
      const gone = await deleteStepTemplate(selected.id);
      // Refused while a pipeline uses it: the daemon names the pipelines.
      if (!gone.ok) { setNote({ error: gone.error, conflict: false, issues: [] }); return; }
      setNote(NO_NOTE);
      setDraft(null);
      setTemplates((all) => all.filter((tpl) => tpl.id !== selected.id));
      setSelectedId(null);
    } finally {
      setSaving(false);
    }
  };
  const reloadAfterConflict = async () => {
    setDraft(null);
    setNote(NO_NOTE);
    await reload();
  };

  const placed = templateIssues(note.issues);
  const nameIssues = placed.header.filter((i) => i.path[0] === 'name');
  const shownTemplate = body ?? null;

  return (
    <div data-step-library className="timon-island-backdrop flex min-h-0 flex-1 flex-col gap-[var(--timon-island-gap)] overflow-y-auto rounded-[var(--timon-island-radius)] p-[var(--timon-island-gap)] lg:flex-row lg:overflow-hidden">
      <LibraryList templates={templates} selectedId={isNew ? NEW_TEMPLATE_ID : selected?.id ?? null} dirtyNew={draft?.id === NEW_TEMPLATE_ID}
        canEdit={canEdit} onSelect={(id) => void select(id)} onCreate={() => void create()} />
      <section aria-label={t('kanbanPipelines.library.editor')} className="timon-island flex min-w-0 flex-1 flex-col overflow-y-auto">
        {error ? <p role="alert" className="m-auto p-6 text-[13px] text-destructive">{error}</p>
          : !shownTemplate ? <p className="m-auto p-6 text-[13px] text-muted-foreground">{t(loading ? 'kanbanPipelines.library.loading' : 'kanbanPipelines.library.empty')}</p>
            : (
              <div data-template-editor={isNew ? NEW_TEMPLATE_ID : selected?.id} className="mx-auto flex w-full max-w-xl flex-col gap-4 p-5">
                <header className="flex flex-wrap items-center gap-2.5">
                  <TemplateTile tpl={shownTemplate} size="md" />
                  {readOnly ? (
                    <h2 className="m-0 min-w-0 flex-1 truncate text-[16px] font-semibold">{selected ? nameOf(selected) : shownTemplate.name}</h2>
                  ) : (
                    <Input data-template-name aria-label={t('kanbanPipelines.library.name')} value={shownTemplate.name} maxLength={120}
                      disabled={saving} onChange={(e) => change({ ...shownTemplate, name: e.target.value })}
                      className={cn('h-8 min-w-0 flex-1 text-[15px] font-semibold', nameIssues.length && 'ring-1 ring-destructive')} />
                  )}
                  <span className="flex flex-wrap items-center gap-1.5">
                    {canEdit && !isNew && selected && (
                      <Button type="button" size="sm" variant={selected.builtin ? 'default' : 'ghost'} data-template-duplicate disabled={saving}
                        onClick={() => void duplicate()}>
                        <Copy aria-hidden />{t(selected.builtin ? 'kanbanPipelines.edit.duplicateToEdit' : 'kanbanPipelines.edit.duplicate')}
                      </Button>
                    )}
                    {!readOnly && (
                      <Button type="button" size="sm" variant="ghost" data-template-delete disabled={saving} onClick={() => void remove()}
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive">
                        <Trash2 aria-hidden />{t('kanbanPipelines.edit.delete')}
                      </Button>
                    )}
                    {!readOnly && dirty && !isNew && (
                      <Button type="button" size="sm" variant="ghost" data-template-discard disabled={saving}
                        onClick={() => { setDraft(null); setNote(NO_NOTE); }}>
                        {t('kanbanPipelines.edit.discard')}
                      </Button>
                    )}
                    {!readOnly && (
                      <Button type="button" size="sm" data-template-save disabled={!dirty || saving || note.conflict} onClick={() => void save()}>
                        {t(saving ? 'kanbanPipelines.edit.saving' : 'kanbanPipelines.edit.save')}
                      </Button>
                    )}
                  </span>
                </header>
                <p className="m-0 text-[12px] text-muted-foreground">
                  {selected?.builtin
                    ? t('kanbanPipelines.library.builtinNote')
                    : isNew ? t('kanbanPipelines.library.newNote')
                      : t('kanbanPipelines.library.versionNote', { version: selected?.version ?? 1 })}
                </p>
                {!canEdit && <p className="m-0 rounded-lg bg-muted/60 px-3 py-2 text-[12.5px] text-muted-foreground">{t('kanbanPipelines.edit.noRight')}</p>}
                {note.conflict ? (
                  <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg bg-warning/10 px-3 py-2 text-[12.5px] text-warning">
                    <span data-template-conflict className="min-w-0 flex-1">{t('kanbanPipelines.library.conflict')}</span>
                    <Button type="button" size="sm" variant="ghost" data-template-reload onClick={() => void reloadAfterConflict()}>
                      {t('kanbanPipelines.edit.reload')}
                    </Button>
                  </div>
                ) : note.issues.length > 0 ? (
                  <p role="alert" data-template-refused className="m-0 rounded-lg bg-destructive/10 px-3 py-2 text-[12.5px] text-destructive">
                    {t('kanbanPipelines.library.refused', { count: note.issues.length })}
                  </p>
                ) : note.error && (
                  <p role="alert" data-template-error className="m-0 rounded-lg bg-destructive/10 px-3 py-2 text-[12.5px] text-destructive">{note.error}</p>
                )}
                <IssueLines issues={placed.header} />
                {readOnly ? (
                  <p className="m-0 text-[12.5px]">{selected ? descriptionOf(selected) : shownTemplate.description}</p>
                ) : (
                  <Labelled label={t('kanbanPipelines.library.description')}>
                    <Textarea data-template-description rows={2} maxLength={500} value={shownTemplate.description} disabled={saving}
                      placeholder={t('kanbanPipelines.library.descriptionHint')}
                      onChange={(e) => change({ ...shownTemplate, description: e.target.value })}
                      className="text-[12.5px] md:text-[12.5px]" />
                  </Labelled>
                )}
                {!readOnly && (
                  <Labelled label={t('kanbanPipelines.library.icon')}>
                    <select data-template-icon value={shownTemplate.icon ?? ''} className={SELECT} disabled={saving}
                      onChange={(e) => {
                        const { icon: _old, ...rest } = shownTemplate;
                        change(e.target.value ? { ...rest, icon: e.target.value } : rest);
                      }}>
                      <option value="">{t('kanbanPipelines.library.iconDefault')}</option>
                      {Object.keys(ICONS).map((name) => <option key={name} value={name}>{t(`kanbanPipelines.library.icons.${name}`)}</option>)}
                    </select>
                  </Labelled>
                )}
                <TemplateFields draft={shownTemplate} readOnly={readOnly} saving={saving} issues={placed.step} onChange={change} />
              </div>
            )}
      </section>
    </div>
  );
}
