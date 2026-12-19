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
import { z } from 'zod';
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

const text = (max: number) => z.string().max(max);

const enumOption = z.object({
  const: text(SESSION_LABEL_MAX_CHARS),
  title: text(SESSION_LABEL_MAX_CHARS).nullish(),
  description: text(SESSION_QUESTION_MAX_CHARS).nullish(),
});

const propertyBase = {
  title: text(SESSION_QUESTION_MAX_CHARS).nullish(),
  description: text(SESSION_QUESTION_MAX_CHARS).nullish(),
};

const stringProperty = z.object({
  type: z.literal('string'),
  ...propertyBase,
  oneOf: z.array(enumOption).max(MAX_ENUM).nullish(),
  enum: z.array(text(SESSION_LABEL_MAX_CHARS)).max(MAX_ENUM).nullish(),
  minLength: z.number().int().nonnegative().nullish(),
  maxLength: z.number().int().nonnegative().nullish(),
  // Read only to refuse them: the card cannot hold a typed answer to either, and an agent's regular
  // expression is not run in the daemon.
  pattern: z.string().nullish(),
  format: z.string().nullish(),
});

const arrayProperty = z.object({
  type: z.literal('array'),
  ...propertyBase,
  minItems: z.number().int().nonnegative().nullish(),
  maxItems: z.number().int().nonnegative().nullish(),
  items: z.union([
    z.object({ anyOf: z.array(enumOption).max(MAX_ENUM) }),
    z.object({ type: z.literal('string').optional(), enum: z.array(text(SESSION_LABEL_MAX_CHARS)).max(MAX_ENUM) }),
  ]),
});

const property = z.discriminatedUnion('type', [stringProperty, arrayProperty]);
type Property = z.infer<typeof property>;

/**
 * Form mode, scoped to a session (`sessionId`, and the tool call it belongs to when the agent names one).
 * A request scoped to a JSON-RPC request (`requestId`), or `url` mode, fails here: Timon announces neither.
 */
const params = z.object({
  sessionId: z.string().min(1).max(ID_MAX_CHARS),
  toolCallId: z.string().max(ID_MAX_CHARS).nullish(),
  mode: z.literal('form'),
  message: text(SESSION_QUESTION_MAX_CHARS),
  requestedSchema: z.object({
    type: z.literal('object').optional(),
    properties: z.record(z.string().min(1).max(ID_MAX_CHARS), z.unknown()),
    required: z.array(z.string()).max(MAX_PROPERTIES).nullish(),
  }),
});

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
  const got = params.safeParse(raw);
  if (!got.success) return { ok: false, reason: 'not a form request Timon can show' };
  const { requestedSchema: schema } = got.data;
  const keys = Object.keys(schema.properties);
  if (keys.length === 0) return { ok: false, reason: 'a form with no field' };
  if (keys.length > SESSION_ASK_MAX_QUESTIONS) return { ok: false, reason: `${keys.length} fields (at most ${SESSION_ASK_MAX_QUESTIONS})` };
  const required = new Set(schema.required ?? []);
  for (const key of required) if (!keys.includes(key)) return { ok: false, reason: `\`${key.slice(0, 40)}\` is required but not described` };
  const fields: Field[] = [];
  for (const key of keys) {
    const parsed = property.safeParse(schema.properties[key]);
    if (!parsed.success) return { ok: false, reason: `\`${key.slice(0, 40)}\`: a field the card cannot show` };
    const field: Field = { key, required: required.has(key), property: parsed.data, choice: Boolean(choices(parsed.data)?.length) };
    const problem = fieldProblem(field);
    if (problem) return { ok: false, reason: problem };
    fields.push(field);
  }
  const texts = questionTexts(got.data.message, fields);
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
      sessionId: got.data.sessionId,
      toolCallId: got.data.toolCallId ?? null,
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
