/**
 * ACP `elicitation/create` in form mode, both ways: the form an agent asks the
 * person to fill in becomes the daemon's question card (`cards.ask`), and the
 * answers become the `content` the agent reads back.
 *
 * Kimi Code sends its AskUserQuestion this way once the client announces
 * `elicitation.form`: one `q<i>` property per question, a single choice as a
 * `string` with `oneOf`, a multiple choice as an `array` whose `items` hold
 * `anyOf`. Nothing here names it: the shapes are the protocol's (the elicitation
 * RFD, MCP's restricted JSON Schema).
 *
 * The card can show single choices, multiple choices and free text, at most four
 * questions. Anything else (numbers, booleans, a `pattern` or `format` the card
 * cannot check) is a form the daemon cannot render, and the agent is told
 * `decline`: an answer is never made up for a field nobody saw.
 *
 * Leaf: types, validation, translation. The wait on the person is the driver's.
 */
import { SESSION_ASK_MAX_QUESTIONS, SESSION_LABEL_MAX_CHARS, SESSION_QUESTION_MAX_CHARS } from '../session-questions.js';
import type { AcpCardAnswer, AcpCardQuestion } from './extensions.js';

export const ELICITATION_METHOD = 'elicitation/create';

/** The values a form answer carries (the protocol's `ElicitationContentValue`, the subset the card produces). */
export type AcpElicitationContent = Record<string, string | string[]>;

/** A header longer than this is not "a very short label": it stays out of the card. */
const HEADER_MAX_CHARS = 60;
const ID_MAX_CHARS = 200;
/** Bounds what is parsed at all; the card's own limits (2 to 4 options) are checked by `cards.ask`. */
const MAX_ENUM = 64;
const MAX_PROPERTIES = 32;

// The checks below are written by hand, not with zod: this module is part of the ACP driver, which ships
// in the published provider bench, and the bench imports nothing but Node's builtins (sdk-closure.test.ts).
// Each one returns `BAD` for a value that does not fit, `null` for an absent one where that is allowed.
// Keys a form adds beyond these are ignored, as the protocol's schema allows.

/** Fails the parse. */
const BAD = Symbol('bad');
type Bad = typeof BAD;

type Obj = Readonly<Record<string, unknown>>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

/** An optional field: absent (`undefined` or `null`) reads as `null`. */
function nullish<T>(v: unknown, read: (v: unknown) => T | Bad): T | null | Bad {
  return v === undefined || v === null ? null : read(v);
}
const textOf = (max: number) => (v: unknown): string | Bad => (isText(v, max) ? v : BAD);
const countOf = (v: unknown): number | Bad => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : BAD);
function listOf<T>(v: unknown, max: number, read: (v: unknown) => T | Bad): T[] | Bad {
  if (!Array.isArray(v) || v.length > max) return BAD;
  const out: T[] = [];
  for (const item of v) {
    const got = read(item);
    if (got === BAD) return BAD;
    out.push(got);
  }
  return out;
}

type EnumOption = { readonly const: string; readonly title: string | null; readonly description: string | null };

function enumOption(v: unknown): EnumOption | Bad {
  if (!isObj(v) || !isText(v.const, SESSION_LABEL_MAX_CHARS)) return BAD;
  const title = nullish(v.title, textOf(SESSION_LABEL_MAX_CHARS));
  const description = nullish(v.description, textOf(SESSION_QUESTION_MAX_CHARS));
  if (title === BAD || description === BAD) return BAD;
  return { const: v.const, title, description };
}

type StringProperty = {
  readonly type: 'string';
  readonly title: string | null;
  readonly description: string | null;
  readonly oneOf: readonly EnumOption[] | null;
  readonly enum: readonly string[] | null;
  readonly minLength: number | null;
  readonly maxLength: number | null;
  // Read only to refuse them: the card cannot hold a typed answer to either, and an agent's regular
  // expression is not run in the daemon.
  readonly pattern: string | null;
  readonly format: string | null;
};

type ArrayProperty = {
  readonly type: 'array';
  readonly title: string | null;
  readonly description: string | null;
  readonly minItems: number | null;
  readonly maxItems: number | null;
  readonly items: { readonly anyOf: readonly EnumOption[] } | { readonly enum: readonly string[] };
};

type Property = StringProperty | ArrayProperty;

const anyText = (v: unknown): string | Bad => (typeof v === 'string' ? v : BAD);
const labels = (v: unknown): string[] | Bad => listOf(v, MAX_ENUM, textOf(SESSION_LABEL_MAX_CHARS));
const options = (v: unknown): EnumOption[] | Bad => listOf(v, MAX_ENUM, enumOption);

function arrayItems(v: unknown): ArrayProperty['items'] | Bad {
  if (!isObj(v)) return BAD;
  const anyOf = options(v.anyOf);
  if (anyOf !== BAD) return { anyOf };
  if (v.type !== undefined && v.type !== 'string') return BAD;
  const listed = labels(v.enum);
  return listed === BAD ? BAD : { enum: listed };
}

function property(v: unknown): Property | Bad {
  if (!isObj(v)) return BAD;
  const title = nullish(v.title, textOf(SESSION_QUESTION_MAX_CHARS));
  const description = nullish(v.description, textOf(SESSION_QUESTION_MAX_CHARS));
  if (title === BAD || description === BAD) return BAD;
  if (v.type === 'string') {
    const oneOf = nullish(v.oneOf, options);
    const listed = nullish(v.enum, labels);
    const minLength = nullish(v.minLength, countOf);
    const maxLength = nullish(v.maxLength, countOf);
    const pattern = nullish(v.pattern, anyText);
    const format = nullish(v.format, anyText);
    if (oneOf === BAD || listed === BAD || minLength === BAD || maxLength === BAD || pattern === BAD || format === BAD) return BAD;
    return { type: 'string', title, description, oneOf, enum: listed, minLength, maxLength, pattern, format };
  }
  if (v.type === 'array') {
    const minItems = nullish(v.minItems, countOf);
    const maxItems = nullish(v.maxItems, countOf);
    const items = arrayItems(v.items);
    if (minItems === BAD || maxItems === BAD || items === BAD) return BAD;
    return { type: 'array', title, description, minItems, maxItems, items };
  }
  return BAD;
}

type Params = {
  readonly sessionId: string;
  readonly toolCallId: string | null;
  readonly message: string;
  readonly properties: Obj;
  readonly required: readonly string[] | null;
};

/**
 * Form mode, scoped to a session (`sessionId`, and the tool call it belongs to when the agent names one).
 * A request scoped to a JSON-RPC request (`requestId`), or `url` mode, fails here: Timon announces neither.
 */
function params(v: unknown): Params | Bad {
  if (!isObj(v) || v.mode !== 'form') return BAD;
  if (!isText(v.sessionId, ID_MAX_CHARS) || v.sessionId.length === 0) return BAD;
  if (!isText(v.message, SESSION_QUESTION_MAX_CHARS)) return BAD;
  const toolCallId = nullish(v.toolCallId, textOf(ID_MAX_CHARS));
  if (toolCallId === BAD) return BAD;
  const schema = v.requestedSchema;
  if (!isObj(schema) || (schema.type !== undefined && schema.type !== 'object')) return BAD;
  const properties = schema.properties;
  if (!isObj(properties)) return BAD;
  for (const key of Object.keys(properties)) if (key.length === 0 || key.length > ID_MAX_CHARS) return BAD;
  const required = nullish(schema.required, (r) => listOf(r, MAX_PROPERTIES, anyText));
  if (required === BAD) return BAD;
  return { sessionId: v.sessionId, toolCallId, message: v.message, properties, required };
}

type Field = {
  readonly key: string;
  readonly required: boolean;
  readonly property: Property;
  /** The card offers options (a single or a multiple choice). */
  readonly choice: boolean;
};

/** A form the card can show: its questions, and the way back from the card's answers. */
export type AcpElicitationForm = {
  readonly sessionId: string;
  readonly toolCallId: string | null;
  readonly questions: readonly AcpCardQuestion[];
  /** The `content` of an `accept`, or `null` when the answers do not fill the form (a required field left empty). */
  content(answers: Readonly<Record<string, AcpCardAnswer>>): AcpElicitationContent | null;
};

export type AcpElicitationParse =
  | { readonly ok: true; readonly form: AcpElicitationForm }
  | { readonly ok: false; readonly reason: string };

function nonEmpty(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function choices(p: Property): AcpCardQuestion['options'] {
  const listed = p.type === 'string' ? { oneOf: p.oneOf, enum: p.enum } : 'anyOf' in p.items ? { oneOf: p.items.anyOf, enum: null } : { oneOf: null, enum: p.items.enum };
  if (listed.oneOf?.length) {
    return listed.oneOf.map((o) => ({
      id: o.const,
      label: nonEmpty(o.title) ?? o.const,
      ...(nonEmpty(o.description) ? { description: nonEmpty(o.description)! } : {}),
    }));
  }
  if (listed.enum?.length) return listed.enum.map((v) => ({ id: v, label: v }));
  return undefined;
}

/**
 * The text of each question. The agent's `message` says what it asks; each property's `title` names its
 * field (Kimi Code puts the question's short header there) and `description` adds to it. One field: the
 * message is its question. Several: a message of one line per field gives each its question; otherwise
 * each field shows its own title, the message ahead of the first.
 */
function questionTexts(message: string, fields: readonly Field[]): Array<{ question: string; header?: string }> {
  const lines = message.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const own = (f: Field): string => [nonEmpty(f.property.title), nonEmpty(f.property.description)].filter(Boolean).join('\n\n') || f.key;
  const withHeader = (question: string, f: Field): { question: string; header?: string } => {
    const title = nonEmpty(f.property.title);
    const description = nonEmpty(f.property.description);
    const full = description && !question.includes(description) ? `${question}\n\n${description}` : question;
    return title && title !== question && title.length <= HEADER_MAX_CHARS ? { question: full, header: title } : { question: full };
  };
  if (fields.length === 1) {
    const ask = nonEmpty(message);
    return [ask ? withHeader(ask, fields[0]!) : { question: own(fields[0]!) }];
  }
  if (lines.length === fields.length) return fields.map((f, i) => withHeader(lines[i]!, f));
  const lead = nonEmpty(message);
  return fields.map((f, i) => ({ question: i === 0 && lead ? `${lead}\n\n${own(f)}` : own(f) }));
}

/** Why the card cannot hold this field, or `null`. */
function fieldProblem(f: Field): string | null {
  const p = f.property;
  if (p.type === 'string' && (p.pattern || p.format)) return `\`${f.key}\`: a pattern or format the card cannot check`;
  if (p.type === 'array' && !f.choice) return `\`${f.key}\`: a list without choices`;
  return null;
}

function answerOf(f: Field, answer: AcpCardAnswer | undefined): string | string[] | null | 'invalid' {
  const p = f.property;
  const selected = answer?.selected ?? [];
  if (p.type === 'array') {
    if (selected.length === 0) return null;
    if (p.minItems != null && selected.length < p.minItems) return 'invalid';
    if (p.maxItems != null && selected.length > p.maxItems) return 'invalid';
    return [...selected];
  }
  // A choice is answered by a choice: words typed beside it fit no `const`.
  if (f.choice) return selected[0] ?? null;
  const typed = answer?.text ?? null;
  if (typed === null || typed === '') return null;
  if (p.minLength != null && typed.length < p.minLength) return 'invalid';
  if (p.maxLength != null && typed.length > p.maxLength) return 'invalid';
  return typed;
}

/** Reads an `elicitation/create` request, network input, into a form the card shows; a reason when it cannot. */
export function parseElicitation(raw: unknown): AcpElicitationParse {
  const got = params(raw);
  if (got === BAD) return { ok: false, reason: 'not a form request Timon can show' };
  const keys = Object.keys(got.properties);
  if (keys.length === 0) return { ok: false, reason: 'a form with no field' };
  if (keys.length > SESSION_ASK_MAX_QUESTIONS) return { ok: false, reason: `${keys.length} fields (at most ${SESSION_ASK_MAX_QUESTIONS})` };
  const required = new Set(got.required ?? []);
  for (const key of required) if (!keys.includes(key)) return { ok: false, reason: `\`${key.slice(0, 40)}\` is required but not described` };
  const fields: Field[] = [];
  for (const key of keys) {
    const parsed = property(got.properties[key]);
    if (parsed === BAD) return { ok: false, reason: `\`${key.slice(0, 40)}\`: a field the card cannot show` };
    const field: Field = { key, required: required.has(key), property: parsed, choice: Boolean(choices(parsed)?.length) };
    const problem = fieldProblem(field);
    if (problem) return { ok: false, reason: problem };
    fields.push(field);
  }
  const texts = questionTexts(got.message, fields);
  const questions: AcpCardQuestion[] = fields.map((f, i) => {
    const options = choices(f.property);
    return {
      id: f.key,
      ...texts[i]!,
      ...(options?.length ? { options } : {}),
      ...(f.property.type === 'array' ? { multiSelect: true } : {}),
    };
  });
  return {
    ok: true,
    form: {
      sessionId: got.sessionId,
      toolCallId: got.toolCallId,
      questions,
      content(answers) {
        const content: AcpElicitationContent = {};
        for (const f of fields) {
          const value = answerOf(f, answers[f.key]);
          if (value === 'invalid') return null;
          if (value === null) {
            if (f.required) return null;
            continue;
          }
          content[f.key] = value;
        }
        return content;
      },
    },
  };
}
