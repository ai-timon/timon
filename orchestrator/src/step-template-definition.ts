/**
 * Schema of a reusable Kanban step template, the built-in templates, and how a
 * pipeline step that references one is resolved.
 *
 * A template describes one step once, so many pipelines can use it: who runs
 * it (an agent, through a project post or a named agent, or a person), what
 * it is told, which models it uses, what it hands over (its output contract)
 * and what it must prove to leave, plus what it does to the chain's Git work
 * (its capabilities, which the graph rules read). A pipeline step names a
 * template by id and version (`<id>@<version>`) and keeps only what belongs to
 * its place in the graph (its transitions, its visit budget, whether it is
 * terminal) and the few things it may override.
 *
 * The built-in templates `code`, `review`, `merge` and `doc` are the steps of
 * the built-in `full` pipeline, read-only and versioned 1: a pipeline step
 * resolved from one behaves exactly as the built-in step does.
 *
 * Pure on purpose (zod only, no SQLite, no I/O): the store
 * (`kanban-step-templates.ts`) hands in how to look a template up.
 */
import { z } from 'zod';
import { isValidAgentName } from './agent-name.js';
import {
  CHAIN_STEP_KINDS, HUMAN_STEP_KIND, kindCapabilities, pipelineStepSchema, sameCapabilities, stepCapabilitiesSchema, storedPipelineDefinitionSchema, TEMPLATE_REF_RE,
  type ChainStepKind, type OutputField, type PipelineStep, type StepCapability, type StepProof,
} from './pipeline-definition.js';
import { BUILTIN_PIPELINES } from './pipeline-modes.js';

/** Who runs a step made from the template: an agent, or a person (slice 10c). */
export const STEP_EXECUTORS = ['agent', 'human'] as const;
export type StepExecutor = (typeof STEP_EXECUTORS)[number];

export const MAX_TEMPLATE_DESCRIPTION = 500;

const slug = z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/, 'lowercase letters, digits, "-" or "_", 40 characters at most');

const stepShape = pipelineStepSchema.shape;

/** The post or the named agent a step made from the template runs on by
 *  default (slice 9): `role` is the post, `agent` wins over it when set. */
const runnerSchema = z.strictObject({
  role: slug,
  agent: z.string().refine(isValidAgentName, 'not an agent name').optional(),
});

/** Who a person's step is assigned to by default: the chain root's owner, or
 *  a named account of the instance (its id). */
const assigneeSchema = z.union([
  z.literal('owner'),
  z.strictObject({ user: z.string().min(1).max(200) }),
]);

const templateShape = z.strictObject({
  id: slug,
  name: z.string().trim().min(1).max(120),
  version: z.number().int().min(1),
  builtin: z.boolean(),
  /** An icon name the interface draws (a lowercase word, dashes allowed). */
  icon: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, 'an icon name: lowercase letters, digits or "-"').optional(),
  description: z.string().max(MAX_TEMPLATE_DESCRIPTION).default(''),
  executor: z.enum(STEP_EXECUTORS),
  /** What the engine does with an agent's step: a code task, a review
   *  verdict, a merge sha, a doc. Absent on a person's step. */
  kind: z.enum(CHAIN_STEP_KINDS).optional(),
  runner: runnerSchema.optional(),
  assignee: assigneeSchema.optional(),
  instructions: stepShape.instructions,
  backend: stepShape.backend,
  model: stepShape.model,
  fallbackBackend: stepShape.fallbackBackend,
  fallbackModel: stepShape.fallbackModel,
  output: stepShape.output,
  proof: stepShape.proof,
  /** Absent: the capabilities the kind and proofs give (`kindCapabilities`). */
  capabilities: stepCapabilitiesSchema.optional(),
});

type TemplateShape = z.output<typeof templateShape>;

/**
 * A template as a person or an agent writes it, every rule applied, and every
 * default filled: an agent's step runs by default on the post named after its
 * kind, a person's step is assigned to the chain root's owner, and the
 * capabilities follow from the kind and the proofs when none are declared.
 */
export const stepTemplateSchema = templateShape.superRefine(templateIssues).transform((t): StepTemplate => {
  const out: StepTemplate = { ...t, capabilities: t.capabilities ?? defaultCapabilities(t) };
  if (t.executor === 'agent' && !t.runner && t.kind) out.runner = { role: t.kind };
  if (t.executor === 'human' && !t.assignee) out.assignee = 'owner';
  return out;
});

export type StepTemplate = Omit<TemplateShape, 'capabilities'> & { capabilities: StepCapability[] };

function defaultCapabilities(t: Pick<TemplateShape, 'kind' | 'proof'>): StepCapability[] {
  return t.kind ? kindCapabilities({ kind: t.kind, proof: t.proof }) : ['none'];
}

/**
 * The step a template stands for, as one step of a one-step definition, so
 * the step rules of the pipeline schema judge its contract and proofs (a
 * proof on a missing field, a verdict outside the enum…) exactly as they
 * judge a pipeline's step. A person's step is judged with the contract rules
 * of a code step: its kind says nothing more there.
 */
function probeStep(t: TemplateShape): Record<string, unknown> {
  if (t.executor === 'human') {
    // A person's step is judged as the step it resolves to: its contract and
    // proofs follow the rules of a person's step (`humanStepIssues`).
    return { id: 'step', kind: HUMAN_STEP_KIND, instructions: t.instructions, output: t.output, proof: t.proof, terminal: true };
  }
  return {
    id: 'step',
    kind: t.kind ?? 'code',
    role: t.runner?.role ?? t.kind ?? 'code',
    ...(t.runner?.agent !== undefined ? { agent: t.runner.agent } : {}),
    instructions: t.instructions,
    output: t.output,
    proof: t.proof,
    terminal: true,
    ...(t.backend !== undefined ? { backend: t.backend } : {}),
    ...(t.model !== undefined ? { model: t.model } : {}),
    ...(t.fallbackBackend !== undefined ? { fallbackBackend: t.fallbackBackend } : {}),
    ...(t.fallbackModel !== undefined ? { fallbackModel: t.fallbackModel } : {}),
  };
}

function templateIssues(t: TemplateShape, ctx: z.RefinementCtx): void {
  const add = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  if (t.executor === 'agent') {
    if (!t.kind) add(['kind'], 'an agent\'s step names its kind: code, review, merge or doc');
    if (t.assignee !== undefined) add(['assignee'], 'only a person\'s step has an assignee: an agent\'s step has a runner');
  } else {
    if (t.kind !== undefined) add(['kind'], 'a person\'s step has no kind: what they hand over is its contract');
    if (t.runner !== undefined) add(['runner'], 'a person\'s step has no runner: it has an assignee');
    for (const key of ['backend', 'model', 'fallbackBackend', 'fallbackModel'] as const) {
      if (t[key] !== undefined) add([key], 'a person\'s step takes no model');
    }
    // Its form has one verdict field: a second verdict proof is refused here
    // as in a pipeline (`humanStepIssues`), which the probe below, read as
    // stored, does not check.
    t.proof.forEach((proof, p) => {
      if (proof.id === 'review_verdict' && t.proof.findIndex((q) => q.id === 'review_verdict') !== p) {
        add(['proof', p, 'id'], 'a person\'s step template proves one review_verdict at most: its form has one verdict field');
      }
    });
    if (t.capabilities?.includes('writes_worktree')) {
      add(['capabilities'], 'a person\'s step never writes the worktree: only the code step an agent runs does');
    } else if (t.capabilities && !sameCapabilities(t.capabilities, ['none'])) {
      add(['capabilities'], 'a person\'s step hands over what its contract declares and changes no branch: its capabilities are none');
    }
  }
  if (t.runner?.role === 'doc' && t.kind !== 'doc') add(['runner', 'role'], 'only a doc step has the doc role');
  if (t.kind === 'review' && !t.proof.some((p) => p.id === 'review_verdict')) {
    add(['proof'], 'a review step needs a review_verdict proof: its verdict is what it passes or fails on');
  }
  if (t.kind === 'merge' && !t.proof.some((p) => p.id === 'merged_sha')) {
    add(['proof'], 'a merge step needs a merged_sha proof: the merge guard refuses a merge closed without its sha');
  }
  // An agent's step does what its kind does: its capabilities are the ones
  // the engine gives that kind, declared or not, so the graph rules never
  // read a capability the step does not have.
  if (t.kind && t.capabilities && !sameCapabilities(t.capabilities, kindCapabilities({ kind: t.kind, proof: t.proof }))) {
    add(['capabilities'], `a ${t.kind} step with these proofs has the capabilities ${kindCapabilities({ kind: t.kind, proof: t.proof }).join(', ')}`);
  }
  const probe = storedPipelineDefinitionSchema.safeParse({ id: 'probe', name: 'probe', version: 1, builtin: false, steps: [probeStep(t)] });
  if (probe.success) return;
  for (const issue of probe.error.issues) {
    // `steps.0.<field>` of the probe is the template's `<field>`; the probe's
    // own fields (its id, role, terminal) were set here and are right.
    if (issue.path[0] !== 'steps' || issue.path[1] !== 0) continue;
    const rest = issue.path.slice(2).map((k) => (typeof k === 'symbol' ? String(k) : k));
    const field = rest[0];
    if (field === 'role' || field === 'agent') add(['runner', ...rest], issue.message);
    else add(rest, issue.message);
  }
}

// ── Built-in templates ─────────────────────────────────────────────────────

/** The built-in template ids: the steps of the `full` pipeline. */
export const BUILTIN_TEMPLATE_IDS = ['code', 'review', 'merge', 'doc'] as const satisfies readonly ChainStepKind[];

const TEMPLATE_TEXT: Record<ChainStepKind, { name: string; icon: string; description: string }> = {
  code: { name: 'Code', icon: 'code', description: 'An agent writes the change on the chain\'s own branch, in its worktree.' },
  review: { name: 'Review', icon: 'search-check', description: 'An agent reads the branch and passes it or requests changes.' },
  merge: { name: 'Merge', icon: 'git-merge', description: 'An agent integrates the reviewed branch into its base and proves the merge commit.' },
  doc: { name: 'Doc', icon: 'book-open', description: 'The project\'s librarian documents what the chain changed.' },
};

function builtinTemplate(kind: ChainStepKind): StepTemplate {
  const step = BUILTIN_PIPELINES[0]!.steps.find((s) => s.kind === kind && s.scope === 'part')!;
  return {
    id: kind,
    version: 1,
    builtin: true,
    ...TEMPLATE_TEXT[kind],
    executor: 'agent',
    kind,
    runner: { role: step.role ?? kind },
    instructions: step.instructions,
    output: structuredClone(step.output),
    proof: structuredClone(step.proof),
    capabilities: kindCapabilities(step),
  };
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const inner of Object.values(value)) deepFreeze(inner);
    Object.freeze(value);
  }
  return value;
}

/** The built-in templates, in `BUILTIN_TEMPLATE_IDS` order; frozen, shared. */
export const BUILTIN_STEP_TEMPLATES: readonly StepTemplate[] = Object.freeze(BUILTIN_TEMPLATE_IDS.map((k) => deepFreeze(builtinTemplate(k))));

export function isBuiltinTemplateId(id: unknown): boolean {
  return typeof id === 'string' && (BUILTIN_TEMPLATE_IDS as readonly string[]).includes(id);
}

// ── References ─────────────────────────────────────────────────────────────

/** `<id>@<version>` as its parts; null when the text is not a reference. */
export function parseTemplateRef(ref: string): { id: string; version: number } | null {
  if (!TEMPLATE_REF_RE.test(ref)) return null;
  const at = ref.lastIndexOf('@');
  return { id: ref.slice(0, at), version: Number(ref.slice(at + 1)) };
}

export function templateRef(t: Pick<StepTemplate, 'id' | 'version'>): string {
  return `${t.id}@${t.version}`;
}

/** A template by id and version (null = its latest version), or null when
 *  there is none the caller may use. */
export type TemplateLookup = (id: string, version: number | null) => StepTemplate | null;

export type TemplateIssue = { path: (string | number)[]; message: string };

const REF_INPUT_RE = /^[a-z][a-z0-9_-]{0,39}(@[1-9][0-9]{0,8})?$/;

/** JSON with every object's keys sorted: two values that only differ in the
 *  order their keys were written in read the same. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
    : v));
}

function sameJson(a: unknown, b: unknown): boolean {
  return canonical(a) === canonical(b);
}

function sameField(a: unknown, b: OutputField): boolean {
  // The step's own field is still raw: compare it with its defaults applied.
  const parsed = stepShape.output.safeParse({ f: a });
  return parsed.success && sameJson(parsed.data.f, b);
}

/** A template's capabilities with those its kind gains from the step's
 *  proofs (still raw: one that is not a proof gives nothing), `none` dropped
 *  once another is there. */
function effectiveCapabilities(own: readonly StepCapability[], proof: readonly unknown[], kind: string): StepCapability[] {
  const ids = proof.flatMap((p) => (p && typeof p === 'object' && typeof (p as { id?: unknown }).id === 'string' ? [{ id: (p as { id: string }).id }] : []));
  const all = [...new Set([...own, ...kindCapabilities({ kind, proof: ids })])];
  return all.length > 1 ? all.filter((c) => c !== 'none') : all;
}

/**
 * Fills the steps of a raw definition that reference a template (`template`)
 * from it, before the definition is parsed: the kind, the runner, the
 * instructions, the models, the output contract, the proofs and the
 * capabilities come from the template, and the step may override:
 *  - its runner (`role` and/or `agent`: sent, they replace the template's
 *    runner as a whole);
 *  - its instructions (absent or empty: the template's);
 *  - its models (the primary pair, the fallback pair, each as a whole);
 *  - its contract, by adding output fields and proofs; a field of the
 *    template is never changed nor removed.
 * The reference is stored as `<id>@<version>`; a bare id takes the latest
 * version. A step already resolved, sent back as it was read, resolves to
 * itself. Anything that is not a reference to resolve is returned as it is,
 * for the schema to judge. A message never repeats a value the caller sent.
 */
export function resolveStepTemplates(raw: unknown, lookup: TemplateLookup): { raw: unknown; issues: TemplateIssue[] } {
  const issues: TemplateIssue[] = [];
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { steps?: unknown }).steps)) return { raw, issues };
  const steps = (raw as { steps: unknown[] }).steps.map((value, i) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const step = value as Record<string, unknown>;
    if (step.template === undefined) return value;
    const at = (...rest: (string | number)[]) => ['steps', i, ...rest];
    if (typeof step.template !== 'string' || !REF_INPUT_RE.test(step.template)) {
      issues.push({ path: at('template'), message: 'a step template reference: <template id>@<version>, or a template id' });
      return value;
    }
    const ref = step.template;
    const [id, version] = ref.includes('@') ? [ref.slice(0, ref.indexOf('@')), Number(ref.slice(ref.indexOf('@') + 1))] : [ref, null];
    const template = lookup(id, version);
    if (!template) {
      issues.push({ path: at('template'), message: 'no step template of this id and version is available to the pipeline\'s owner' });
      return value;
    }
    const kind = template.executor === 'human' ? HUMAN_STEP_KIND : template.kind;
    if (!kind) {
      issues.push({ path: at('template'), message: 'the step template names no kind' });
      return value;
    }
    if (step.kind !== undefined && step.kind !== kind) {
      issues.push({ path: at('kind'), message: `the step template fixes the kind of the step: ${kind}` });
      return value;
    }
    const out: Record<string, unknown> = { ...step, kind, template: templateRef(template) };
    const ownRunner = step.role !== undefined || step.agent !== undefined;
    if (template.executor === 'human') {
      // A person's step: its assignee is the template's unless the step names
      // its own; a runner sent on it is the schema's to refuse.
      if (step.assignee === undefined && template.assignee !== undefined) out.assignee = template.assignee;
    } else if (!ownRunner) {
      delete out.agent;
      if (template.runner) {
        out.role = template.runner.role;
        if (template.runner.agent !== undefined) out.agent = template.runner.agent;
      }
    } else if (step.role === undefined && template.runner) {
      out.role = template.runner.role;
    }
    // Only an absent or empty text inherits: anything else is the step's own,
    // for the schema to judge exactly as it judges an inline step's.
    if (step.instructions === undefined || step.instructions === '') out.instructions = template.instructions;
    if (step.backend === undefined && step.model === undefined) {
      delete out.backend; delete out.model;
      if (template.backend !== undefined) out.backend = template.backend;
      if (template.model !== undefined) out.model = template.model;
    }
    if (step.fallbackBackend === undefined && step.fallbackModel === undefined) {
      delete out.fallbackBackend; delete out.fallbackModel;
      if (template.fallbackBackend !== undefined) out.fallbackBackend = template.fallbackBackend;
      if (template.fallbackModel !== undefined) out.fallbackModel = template.fallbackModel;
    }
    const output: Record<string, unknown> = structuredClone(template.output);
    if (step.output !== undefined) {
      if (!step.output || typeof step.output !== 'object' || Array.isArray(step.output)) return out;
      for (const [key, field] of Object.entries(step.output as Record<string, unknown>)) {
        const own = template.output[key];
        if (own === undefined) output[key] = field;
        else if (!sameField(field, own)) {
          // The key is the caller's: never repeated.
          issues.push({ path: at('output'), message: 'a field of the step template is redeclared differently: a step adds fields, it never changes the template\'s' });
        }
      }
    }
    out.output = output;
    const proof: unknown[] = structuredClone(template.proof);
    if (step.proof !== undefined) {
      if (!Array.isArray(step.proof)) return out;
      for (const p of step.proof) if (!template.proof.some((tp: StepProof) => sameJson(tp, p))) proof.push(p);
    }
    out.proof = proof;
    // The template's capabilities, plus what a proof the step adds gives its
    // kind (a code step proving a `merged_sha` merges its own branch): the
    // graph rules read these (`capabilitiesOf`). A step sent back as it was
    // read carries the same; any other value is not the caller's to set. A
    // built-in template's are its kind's, which a step without them reads
    // (`capabilitiesOf`): its steps stay as the built-in pipelines write them.
    const capabilities = effectiveCapabilities(template.capabilities, proof, kind);
    if (step.capabilities !== undefined && !Array.isArray(step.capabilities)) return out;
    if (Array.isArray(step.capabilities)
      && !(step.capabilities.every((c) => typeof c === 'string') && sameCapabilities(step.capabilities as string[], capabilities))) {
      issues.push({ path: at('capabilities'), message: `the step template and the step's proofs give its capabilities: ${capabilities.join(', ')}` });
      return value;
    }
    if (template.builtin) delete out.capabilities;
    else out.capabilities = capabilities;
    return out;
  });
  return { raw: { ...(raw as object), steps }, issues };
}

/** The template references of a definition, each once, in step order. */
export function templateRefsOf(def: { steps: readonly Pick<PipelineStep, 'template'>[] }): string[] {
  return [...new Set(def.steps.map((s) => s.template).filter((t): t is string => t !== undefined))];
}
