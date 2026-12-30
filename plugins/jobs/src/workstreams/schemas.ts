/**
 * The input of each route and tool. One schema serves both, and the JSON Schema
 * an agent reads is derived from it, so they cannot drift apart.
 */
import * as z from 'zod/mini';
import { LINK_KINDS, WORKSTREAM_STATES, type LinkKind } from './types.js';

const id = z.string().check(z.regex(/^[A-Za-z0-9_-]{1,255}$/));
const text = (max: number) => z.string().check(z.trim(), z.minLength(1), z.maxLength(max));
const clearable = (max: number, description: string) =>
  z.optional(z.nullable(text(max))).check(z.describe(description));
const order = z.int().check(z.minimum(0), z.maximum(100_000));

const REFS: Record<LinkKind, RegExp> = {
  task: /^[A-Za-z0-9_-]{1,255}$/,
  mission: /^[A-Za-z0-9_-]{1,255}$/,
  series: /^[A-Za-z0-9_-]{1,255}$/,
  todo: /^[1-9]\d{0,15}$/,
  pull_request: /^https:\/\/[^\s?#]+$/,
};

export const listInput = z.strictObject({
  states: z.optional(z.array(z.enum(WORKSTREAM_STATES)).check(z.minLength(1), z.maxLength(WORKSTREAM_STATES.length)))
    .check(z.describe('Default: queued and active, plus those closed in the last 7 days.')),
  project: z.optional(text(200)).check(z.describe('Main project slug. Default: every project.')),
});

export const getInput = z.strictObject({ id });

const milestoneInput = z.strictObject({
  id: z.optional(id).check(z.describe('Omit to add a milestone.')),
  title: z.optional(text(300)).check(z.describe('Required for a new milestone.')),
  weight: z.optional(z.union([z.literal(1), z.literal(2), z.literal(3)])).check(z.describe('Share of the work, 1 by default.')),
  position: z.optional(order).check(z.describe('Lower comes first. Default: after the others.')),
  proof: clearable(2000, 'Validates the milestone: what shows it is reached (commit, test, address). null opens it again.'),
  remove: z.optional(z.literal(true)).check(z.describe('Deletes the milestone. Its links stay on the workstream.')),
}).check(z.refine(value => value.id !== undefined || (value.title !== undefined && !value.remove), 'A new milestone needs a title.'));

export const saveInput = z.strictObject({
  id: z.optional(id).check(z.describe('Omit to create a workstream.')),
  title: z.optional(text(200)).check(z.describe('Required to create.')),
  doneWhen: z.optional(text(2000)).check(z.describe('What has to be true for it to be finished. Required to create.')),
  project: clearable(200, 'Main project slug.'),
  // No `delivered`: a delivery is confirmed (`deliveryInput`) or closed (`closeInput`), each with its own checks.
  state: z.optional(z.enum(['queued', 'active', 'dropped']))
    .check(z.describe('queued by default. Propose a delivery with delivery. active reopens a workstream an agent closed.')),
  rank: z.optional(order).check(z.describe('Lower comes first.')),
  nextAction: clearable(500, 'The next step, in one sentence.'),
  waitingOn: clearable(500, 'What it waits for outside Timon, such as a customer answer.'),
  pilotAgent: clearable(255, 'Name of the agent that leads it.'),
  lastMissionId: z.optional(z.nullable(id)).check(z.describe('Latest conversation of the pilot.')),
  milestones: z.optional(z.array(milestoneInput).check(z.maxLength(50)))
    .check(z.describe('Milestones to add or change. The ones left out stay as they are.')),
  delivery: clearable(2000, 'Proposes the delivery: what was delivered, for a person to confirm. null withdraws the proposal.'),
}).check(z.refine(value => value.id !== undefined || (value.title !== undefined && value.doneWhen !== undefined),
  'A new workstream needs title and doneWhen.'));

export const linkInput = z.strictObject({
  workstreamId: id,
  kind: z.enum(LINK_KINDS),
  ref: text(500).check(z.describe('Task or mission id, id of the series, number of the TO DO idea, or https address of the pull request. Link the root task only: its reviews and merges follow.')),
  milestoneId: z.optional(z.nullable(id)).check(z.describe('Milestone of this workstream the work serves. null for the whole workstream.')),
  label: clearable(300, 'Title to show, useful for a pull request.'),
  remove: z.optional(z.literal(true)).check(z.describe('Unlinks the work. The work itself is untouched.')),
}).check(z.refine(value => REFS[value.kind].test(value.ref), 'This reference does not fit its kind.'));

/** A person's answer to a proposed delivery. A route only, never a tool. */
export const deliveryInput = z.strictObject({ confirm: z.boolean() });

/** An agent marking a workstream as delivered. A tool only: the screen has `deliveryInput`. */
export const closeInput = z.strictObject({
  id,
  request: z.optional(text(500))
    .check(z.describe('The words of the person asking to close it, quoted from this conversation. Never write them yourself. Leave out when nobody asked.')),
  delivery: z.optional(text(2000)).check(z.describe('What was delivered. Default: the proposed delivery, if any.')),
});

export type CloseInput = z.output<typeof closeInput>;
export type ListInput = z.output<typeof listInput>;
export type SaveInput = z.output<typeof saveInput>;
export type LinkInput = z.output<typeof linkInput>;
export type DeliveryInput = z.output<typeof deliveryInput>;
