/**
 * System area `browser-annotations`: the sealed store of what a person pointed at
 * in the built-in browser. It stays with the browser, which also writes to it, so
 * the annotations outlive the package that shows them.
 */
import type {
  AnnotationRect, AnnotationTarget, BrowserAnnotationMetadata, BrowserAnnotationOrigin, BrowserAnnotationSourceView,
  BrowserAnnotationStatus,
} from '../src/contract/browser-annotations.js';
import type { MissionRow } from './rows.js';
import type { BrowserProfile } from './shared.js';

export type AgentAnnotationView = {
  id: string;
  status: BrowserAnnotationStatus;
  batchId: string | null;
  capturedAt: number;
  hasThumbnail: boolean;
  comment: string;
  page: {
    target: AnnotationTarget;
    title: string;
    outerHtml: string;
    outerHtmlTruncated: boolean;
    textWithheld: boolean;
    scroll: { x: number; y: number; };
    url: string;
    rect: AnnotationRect;
    point: { x: number; y: number; };
    viewport: { width: number; height: number; };
    capturedAt: number;
  };
  source: BrowserAnnotationSourceView;
  resolution: {
    status: 'resolved';
    summary: string | null;
    reason?: undefined;
  } | { status: 'dismissed'; reason: string | null; summary?: undefined; } | null;
};

export type FormatOptions = {
  /** The batch these annotations were sent in, when they all share it. */
  batchId?: string | null;
  /** The annotations whose thumbnail the composer hands over as an image of the same turn. */
  attachedImages?: ReadonlySet<string>;
};

export type BrowserAnnotationFilter = {
  profileId?: string;
  status?: BrowserAnnotationStatus;
  batchId?: string;
};

export type SealedBody = {
  version: 1;
  id: string;
  profileId: string;
  ownerUserId: string | null;
  comment: string;
  capture: StoredCapture;
  /** The page's source path checked against the cwd it was sent to (`missionSourcePath`), or null. */
  sourcePath: string | null;
  /** The resolver's summary (resolved) or reason (dismissed). */
  note: string | null;
};

export type StoredCapture = Omit<SanitizedAnnotationCapture, 'thumbnail'>;

export interface SanitizedAnnotationCapture {
  capturedAt: number;
  /** Masked like a recorded URL; '' for an internal page. */
  url: string;
  title: string;
  point: {
    x: number;
    y: number;
  };
  target: AnnotationTarget;
  rect: AnnotationRect;
  viewport: {
    width: number;
    height: number;
  };
  scroll: {
    x: number;
    y: number;
  };
  outerHtml: string;
  outerHtmlTruncated: boolean;
  source: RawAnnotationSource;
  thumbnail: AnnotationThumbnail | null;
}

/** The source as the page reported it. */
export type RawAnnotationSource = {
  detected: false;
} | {
  detected: true;
  framework: AnnotationSourceFramework;
  file: string;
  line?: number;
  column?: number;
  component?: string;
  via: AnnotationSourceVia;
  approximate?: true;
};

export type AnnotationSourceFramework = 'react' | 'vue' | 'svelte';

export type AnnotationSourceVia = 'debugSource' | 'debugStack' | 'vueFile' | 'svelteMeta';

export interface AnnotationThumbnail {
  mimeType: 'image/jpeg';
  data: string;
  width: number;
  height: number;
}

export type BrowserAnnotationResolution = {
  status: 'resolved' | 'dismissed';
  note: string;
};

export type SavedBrowserAnnotations = {
  annotations: BrowserAnnotationMetadata[];
  /** Picks dropped: invalid, or past `MAX_ANNOTATIONS_PER_OWNER`. */
  refused: number;
  /** Kept without their thumbnail, past `THUMBNAIL_BUDGET_PER_OWNER`. */
  thumbnailsDropped: number;
};

export type BrowserAnnotationTarget = {
  missionId: string | null;
  agentName: string | null;
  cwd: string | null;
};

/** What `timon.browser-annotations` holds. */
export interface SystemBrowserAnnotations {
  ANNOTATION_COMMENT_MAX: number;
  /** The annotate state the desktop reported, without the picks it handed over. */
  annotationStateOf: (result: unknown) => Record<string, unknown>;
  deleteBrowserAnnotation: (meta: BrowserAnnotationMetadata, origin: BrowserAnnotationOrigin, reason?: 'deleted' | 'retention') => void;
  /** The markdown an agent reads for these annotations, bounded to `FORMAT_MAX_CHARS`. */
  formatBrowserAnnotations: (views: readonly AgentAnnotationView[], options?: FormatOptions) => string;
  getBrowserAnnotation: (id: unknown) => BrowserAnnotationMetadata | undefined;
  listBrowserAnnotations: (filter: BrowserAnnotationFilter & {
    ownerUserId: string;
  }) => BrowserAnnotationMetadata[];
  listMissionAnnotations: (mission: MissionRow, filter: Omit<BrowserAnnotationFilter, 'profileId'>) => BrowserAnnotationMetadata[];
  MAX_ANNOTATIONS_PER_BATCH: number;
  /** The browser profile a mission reads annotations with: the one it would drive, or none. */
  missionAnnotationProfile: (mission: MissionRow) => BrowserProfile | null;
  /** A mission's read. The comment is the user's instruction; everything under `page` and `source` is page data. */
  missionAnnotationView: (meta: BrowserAnnotationMetadata, cwd: string | null, body?: SealedBody) => {
    id: string;
    status: BrowserAnnotationStatus;
    batchId: string | null;
    capturedAt: number;
    hasThumbnail: boolean;
    comment: string;
    page: {
      target: AnnotationTarget;
      title: string;
      outerHtml: string;
      outerHtmlTruncated: boolean;
      textWithheld: boolean;
      scroll: {
        x: number;
        y: number;
      };
      url: string;
      rect: AnnotationRect;
      point: {
        x: number;
        y: number;
      };
      viewport: {
        width: number;
        height: number;
      };
      capturedAt: number;
    };
    source: BrowserAnnotationSourceView;
    resolution: {
      status: 'resolved';
      summary: string | null;
      reason?: undefined;
    } | {
      status: 'dismissed';
      reason: string | null;
      summary?: undefined;
    } | null;
  };
  /**
   * Whether `mission` may read and resolve `meta`: sent to that mission, or to its agent's next conversation; same
   * owner; and that mission's own browser profile is the annotated one.
   */
  missionMayReachAnnotation: (meta: BrowserAnnotationMetadata, mission: MissionRow, profile: BrowserProfile | null) => boolean;
  ownerAnnotationView: (meta: BrowserAnnotationMetadata, body?: SealedBody) => {
    annotation: BrowserAnnotationMetadata;
    comment: string;
    page: {
      textWithheld: false;
      title: string;
      scroll: {
        x: number;
        y: number;
      };
      url: string;
      target: AnnotationTarget;
      rect: AnnotationRect;
      point: {
        x: number;
        y: number;
      };
      viewport: {
        width: number;
        height: number;
      };
      outerHtml: string;
      capturedAt: number;
      outerHtmlTruncated: boolean;
    };
    source: BrowserAnnotationSourceView;
    resolution: {
      status: 'resolved';
      summary: string | null;
      reason?: undefined;
    } | {
      status: 'dismissed';
      reason: string | null;
      summary?: undefined;
    } | null;
  };
  /** The desktop's answer to `annotateStop` / `annotateCollect` / `annotatePick`: its picks, sealed. */
  picksOf: (result: unknown) => unknown[];
  /**
   * Drafts and sent annotations go after `openDays` from their creation; resolved and dismissed ones after
   * `resolvedDays` from their resolution.
   */
  purgeBrowserAnnotations: (openDays: number, resolvedDays: number, now?: number) => {
    deleted: number;
  };
  /** What the user and the page said. */
  readBrowserAnnotation: (meta: BrowserAnnotationMetadata) => SealedBody;
  /** The thumbnail, `null` when it has none. */
  readBrowserAnnotationThumbnail: (meta: BrowserAnnotationMetadata) => AnnotationThumbnail | null;
  RESOLUTION_NOTE_MAX: number;
  resolveBrowserAnnotation: (meta: BrowserAnnotationMetadata, resolution: BrowserAnnotationResolution, origin: BrowserAnnotationOrigin,
    now?: number) => BrowserAnnotationMetadata;
  /**
   * Seals the picks the desktop handed back, as drafts: without a comment from the drawer's path, with the one
   * typed in the bubble from the desktop's.
   */
  saveBrowserAnnotations: (profile: BrowserProfile, picks: readonly unknown[], origin: BrowserAnnotationOrigin,
    now?: number) => SavedBrowserAnnotations;
  /** Sends drafts as one batch to a mission or to an agent's next conversation. */
  sendBrowserAnnotations: (metas: readonly BrowserAnnotationMetadata[], target: BrowserAnnotationTarget, origin: BrowserAnnotationOrigin,
    now?: number) => {
    batchId: string;
    annotations: BrowserAnnotationMetadata[];
  };
  setBrowserAnnotationComment: (meta: BrowserAnnotationMetadata, comment: string, origin: BrowserAnnotationOrigin,
    now?: number) => BrowserAnnotationMetadata;
  /**
   * Puts a batch whose turn never reached the agent back in the queue, as drafts: nothing of it was read, so the
   * user keeps the annotations, their comments and their thumbnails, and sends again.
   */
  withdrawBrowserAnnotations: (sent: readonly BrowserAnnotationMetadata[], origin: BrowserAnnotationOrigin,
    now?: number) => BrowserAnnotationMetadata[];
}
