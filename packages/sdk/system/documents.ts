/**
 * System area `documents`: the HTML documents of a conversation. What one is,
 * who may read it and how its answer reaches the agent stay in the daemon,
 * where the plugin facade (`ctx.ui.documents`) goes through the same functions.
 */
import type { z } from 'zod';
import type { UiDocumentActor, UiDocumentBridge, UiDocumentOriginKind, UiDocumentView } from '../src/contract/ui-documents.js';
import type { PermissionModel } from '../src/provider/types.js';
import type { MissionRow, UiDocumentRow } from './rows.js';
import type { DbViewer } from './shared.js';

export type DocumentsViewer = DbViewer | null;

export type ModelCreateInput = {
  mission: MissionRow;
  origin: {
    kind: UiDocumentOriginKind;
    id: string | null;
  };
  title: string;
  html: string;
  bridge?: UiDocumentBridge;
  height?: number | null;
  expectsReply?: boolean;
  ref?: {
    provider: string;
    ref: string;
  } | null;
  /** The agent's `message`, posted right above the card; only an agent's document has one. */
  message?: string | null;
  id: string;
};

export type CreateRefusal = {
  ok: false;
  status: 409;
  error: 'no_owner';
} | {
  ok: false;
  status: 413;
  error: 'document_too_large';
} | {
  ok: false;
  status: 429;
  error: 'too_many_documents';
} | {
  ok: false;
  status: 409;
  error: 'ref_taken';
};

/** Who reads a document: a browser session that already passed the mission's read check, a mission's own token, or a plugin. */
export type UiDocumentReader = {
  kind: 'session';
} | {
  kind: 'mission';
  missionId: string;
} | {
  kind: 'plugin';
  id: string;
};

export type DocumentResolveOptions = {
  /** Where a late answer goes; tests stand in for the agent. */
  deliver?: (missionId: string, text: string) => void;
};

export type DocumentResolveOutcome = {
  ok: true;
  row: UiDocumentRow;
  delivered: boolean;
} | {
  ok: false;
  error: 'not_found' | 'already_answered' | 'not_expecting_reply';
};

export declare class HtmlFileError extends Error {
  readonly status: 400 | 403 | 404 | 413 | 415;
  readonly code: string;
  readonly detail?: string | undefined;
  constructor(status: 400 | 403 | 404 | 413 | 415, code: string, detail?: string | undefined);
}

/** What `timon.documents` holds. */
export interface SystemDocuments {
  /** What a request may carry, and its bounds. */
  CreateBody: z.ZodType<{
    title: string;
    mission_id?: string | undefined;
    html?: string | undefined;
    path?: string | undefined;
    reply?: boolean | undefined;
    height?: number | undefined;
  }>;
  DocumentId: z.ZodType<string>;
  ListQuery: z.ZodType<{ mission_id: string; limit?: number | undefined; }>;
  ReplyBody: z.ZodType<{ reply: Record<string, unknown>; }>;
  MAX_DOCUMENTS_PER_MISSION: number;
  MAX_HTML_BYTES: number;
  MAX_REPLY_BYTES: number;
  MAX_REPLY_DEPTH: number;
  /** Deepest nesting of arrays and objects, without recursion: a check that cannot itself overflow. */
  nestingDepth: (raw: unknown) => number;
  /** A card route's body split into its `message` and the rest, which the route's own schema then checks as before. */
  splitCardMessage: (raw: unknown) => {
    ok: true;
    message: string | null;
    rest: Record<string, unknown>;
  } | {
    ok: false;
    defect: string;
  };
  /** The mission as this viewer sees it. */
  mission: (viewer: DocumentsViewer, id: string) => MissionRow | undefined;
  /** The row as stored: it leaves the daemon through `projectUiDocument` only. */
  get: (id: string) => UiDocumentRow | undefined;
  list: (missionId: string, limit: number) => UiDocumentRow[];
  /** Checks the caps, records the document and puts it in the conversation. */
  createUiDocument: (input: ModelCreateInput) => {
    ok: true;
    row: UiDocumentRow;
    note?: string;
  } | CreateRefusal;
  /** The ONLY way out of this module for a document (D8). */
  projectUiDocument: (row: Omit<UiDocumentRow, 'html'> & {
    html?: string;
  }, reader: UiDocumentReader) => UiDocumentView;
  /**
   * Settles a document — answered by its owner, or dismissed by its owner, its creator mission or its creator
   * plugin — and hands the outcome to whoever waits for it.
   */
  resolveUiDocument: (id: string, outcome: {
    status: 'answered';
    reply: string;
  } | {
    status: 'dismissed';
  }, by: UiDocumentActor, opts?: DocumentResolveOptions) => DocumentResolveOutcome;
  /** An HTML file of the mission, by path. */
  HtmlFileError: typeof HtmlFileError;
  readHtml: (mission: MissionRow, path: string, explain: boolean) => string;
  /** The page as it is served: its headers, and the bridge written into it. */
  documentHeaders: () => Record<string, string>;
  /**
   * The bridge's bootstrap, right after the doctype (BOM and blanks allowed before it), else first: before any
   * script of the document either way.
   */
  injectBootstrap: (html: string, bootstrap?: string) => string;
  /** The agent's side of an answer: waited for, promised for later, or not awaited at all. */
  defaultProposalWaitMs: (model: PermissionModel | null) => number;
  isAutonomousMission: (m: {
    source_channel: string | null;
    task_id: string | null;
  }) => boolean;
  /** How the backend serving a live mission arbitrates tool uses; null when no process serves it right now. */
  missionPermissionModel: (missionId: string) => PermissionModel | null;
  /** Waits up to `ms` for the document to be settled. */
  waitForDocumentReply: (id: string, ms: number, signal?: AbortSignal) => Promise<UiDocumentRow | null>;
  /** Whether an answer sent now would still reach the agent that asked (the card says so otherwise). */
  replyDeliverable: (row: Pick<UiDocumentRow, 'id' | 'mission_id' | 'origin_kind' | 'expects_reply'>) => boolean;
  /** What the agent reads once the document is settled. */
  documentReplyText: (row: Pick<UiDocumentRow, 'id' | 'title' | 'status' | 'reply'>) => string;
  PENDING_REPLY: string;
  UNATTENDED_REPLY: string;
  /** Removes the documents of missions finished longer than the chat attachments' retention, and of missions that no longer exist. */
  purge: (now?: number) => number;
}
