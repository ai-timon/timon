'use client';

/**
 * The images and the documents of a conversation, in its order. A click opens
 * one as the thread does, and from there leads back to its message. One panel
 * for two places, which carry its title: the island the chat's button opens
 * (`lib/conversation-panels.ts`) and a widget.
 */

import { useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from 'react';

import { useWakeAt } from '@/components/chat/google-content-block';
import { useFocusClass } from '@/components/chat/media-block';
import { MediaThumbnail } from '@/components/chat/media-thumbnail';
import { ChatMediaViewer } from '@/components/chat/media-viewer';
import { ShowInChatButton, ShowInChatProvider } from '@/components/chat/show-in-chat';
import { ChatUiDocumentSlot } from '@/components/chat/ui-document-block';
import { Button, PillTabs } from '@/components/kit/actions';
import { cn } from '@/components/kit/cn';
import { ListRow, Skeleton, StatePanel } from '@/components/kit/display';
import { CloseButton } from '@/components/kit/overlays/dialog-close';
import { Layer } from '@/components/kit/overlays/dialog-layer';
import { Disclosure } from '@/components/kit/settings';
import { KIT_FOCUS } from '@/components/kit/states';
import { useAgentLabel } from '@/lib/agent-label';
import { chatMediaUrl, mediaName } from '@/lib/chat-media';
import { t } from '@/lib/i18n';
import { formatDateTime, formatNumber, formatRelativeTime } from '@/lib/intl';
import { galleryBlock, loadMissionGallery, useMissionGallery, type GalleryDocument, type GalleryImage, type MissionGallery } from '@/lib/mission-gallery';
import { fetchUiDocument, type UiDocumentLookup } from '@/lib/ui-documents';
import { PanelNote, usePanelConversation } from './conversation-panel';

export function Gallery(): ReactElement {
  const { missionId, later, none, show } = usePanelConversation();
  const state = useMissionGallery(missionId);
  useEffect(() => { if (missionId && later) void loadMissionGallery(missionId); }, [missionId, later]);
  const panel = useRef<HTMLDivElement>(null);
  const [retried, setRetried] = useState<string | null>(null);
  const retry = async (mission: string) => {
    // The button leaves while it reads: the panel keeps the focus.
    panel.current?.focus();
    setRetried(mission);
    await loadMissionGallery(mission);
    setRetried(null);
  };

  const body = () => {
    if (none !== false) return none && <PanelNote text={t('gallery.noConversation')} />;
    if (missionId === null) return <PanelNote text={t('gallery.empty')} />;
    if (state === null || retried === missionId) return <Loading />;
    if (state === 'refused') return <PanelNote text={t('gallery.unavailable')} />;
    if (state === 'failed') {
      const button = <Button variant="link" onClick={() => void retry(missionId)}>{t('chatPage.retryLoad')}</Button>;
      return <PanelNote text={t('gallery.loadFailed')} action={button} />;
    }
    return <Shelves key={missionId} gallery={state} missionId={missionId} onShow={(eventId, image) => show(state.agent, missionId, eventId, image)} />;
  };
  return <div ref={panel} tabIndex={-1} className="h-full min-h-0 overflow-y-auto px-4 pb-4 pt-2 text-kit-foreground outline-none">{body()}</div>;
}

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(min(11rem,calc(50%-0.25rem)),1fr))] gap-2';
// A screen is known by its top: a tall one is cut below, not around its middle.
const PICTURE = cn(
  'relative aspect-[8/5] h-auto w-full rounded-kit-card [&_img]:object-top',
  // The edge of a white picture on the white card of a widget.
  'after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_0_0_1px_var(--kit-control)]',
);

function Loading(): ReactElement {
  return (
    <StatePanel variant="loading" label={t('common.loading')} className={cn(GRID, 'pt-2')}>
      {[0, 1, 2, 3].map((i) => <Skeleton key={i} variant="block" className={PICTURE} />)}
    </StatePanel>
  );
}

/** The images still served: one read from Google leaves at its date. */
function useServed(images: readonly GalleryImage[]): readonly GalleryImage[] {
  const served = images.filter(({ expiresAt }) => expiresAt === undefined || expiresAt > Date.now());
  const dates = served.flatMap(({ expiresAt }) => expiresAt ?? []);
  useWakeAt(dates.length ? Math.min(...dates) : null);
  return served;
}

type Show = (eventId: number, image?: string) => void;
type Tab = 'images' | 'documents';

function Shelves({ gallery, missionId, onShow }: { gallery: MissionGallery; missionId: string; onShow: Show }): ReactElement {
  const { documents, truncated, limit } = gallery;
  const created = useServed(gallery.created);
  const viewed = useServed(gallery.viewed);
  const count = created.length + viewed.length;
  const [picked, setPicked] = useState<Tab | null>(null);
  const tab = picked ?? (count === 0 && documents.length > 0 ? 'documents' : 'images');
  if (count === 0 && documents.length === 0) return <PanelNote text={t('gallery.empty')} />;
  return (
    <div className="flex flex-col gap-4">
      <PillTabs
        aria-label={t('gallery.title')}
        className="w-full"
        value={tab}
        onValueChange={(value) => setPicked(value as Tab)}
        options={[
          { value: 'images', label: <Counted label={t('gallery.images')} value={count} /> },
          { value: 'documents', label: <Counted label={t('gallery.documents')} value={documents.length} /> },
        ]}
      />
      {tab === 'images'
        ? <Images created={created} viewed={viewed} agentName={gallery.agent} missionId={missionId} onShow={onShow} />
        : <Documents documents={documents} missionId={missionId} onShow={onShow} />}
      {truncated && <p className="text-kit-small text-kit-muted-foreground">{t('gallery.truncated', { count: formatNumber(limit) })}</p>}
    </div>
  );
}

function Counted({ label, value }: { label: string; value: number }): ReactElement {
  return <span>{label} <span className="font-normal tabular-nums text-kit-muted-foreground">{formatNumber(value)}</span></span>;
}

type Opened = { images: readonly GalleryImage[]; start: number };

function Images({ created, viewed, agentName, missionId, onShow }: {
  created: readonly GalleryImage[];
  viewed: readonly GalleryImage[];
  agentName: string;
  missionId: string;
  onShow: Show;
}): ReactElement {
  const agent = useAgentLabel(agentName);
  const focusClass = useFocusClass();
  // What was opened stays as it was: an image that comes meanwhile would move the one on screen.
  const [opened, setOpened] = useState<Opened | null>(null);
  const [open, setOpen] = useState(false);
  const served = useServed(opened?.images ?? []);
  const gone = opened !== null && served.length < opened.images.length;
  useEffect(() => { if (gone) setOpen(false); }, [gone]);

  const grid = (images: readonly GalleryImage[]) => (
    <div className={GRID}>
      {images.map((image, start) => {
        const block = galleryBlock(image, agent);
        const name = mediaName(block);
        return (
          <button
            key={block.file}
            type="button"
            aria-label={name}
            title={name}
            aria-haspopup="dialog"
            onClick={(event) => {
              // Safari does not focus a clicked button, and closing gives the focus back to what had it.
              event.currentTarget.focus({ preventScroll: true });
              setOpened({ images, start });
              setOpen(true);
            }}
            className={cn('rounded-kit-card motion-safe:transition-opacity motion-safe:duration-kit-fast kit-hover:opacity-85', KIT_FOCUS)}
          >
            <MediaThumbnail src={chatMediaUrl(missionId, block.file)} kind={block.kind} className={PICTURE} />
          </button>
        );
      })}
    </div>
  );

  if (!created.length && !viewed.length) return <PanelNote text={t('gallery.noImages')} />;
  return (
    <div className={cn('flex flex-col gap-4', focusClass)}>
      {created.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-kit-ui font-semibold"><Counted label={t('gallery.created')} value={created.length} /></h3>
          {grid(created)}
        </section>
      )}
      {viewed.length > 0 && (
        <Disclosure className="gap-2" title={<span className="font-semibold text-kit-foreground"><Counted label={t('gallery.viewed')} value={viewed.length} /></span>}>
          {grid(viewed)}
        </Disclosure>
      )}
      {opened && !gone && (
        <ShowInChatProvider value={(index) => {
          const image = opened.images[index];
          if (!image) return;
          setOpen(false);
          onShow(image.eventId, galleryBlock(image, agent).file);
        }}>
          <ChatMediaViewer
            open={open}
            onClose={() => setOpen(false)}
            items={opened.images.map((image) => galleryBlock(image, agent))}
            start={opened.start}
            missionId={missionId}
            className={focusClass}
          />
        </ShowInChatProvider>
      )}
    </div>
  );
}

function Documents({ documents, missionId, onShow }: { documents: readonly GalleryDocument[]; missionId: string; onShow: Show }): ReactElement {
  const [opened, setOpened] = useState<GalleryDocument | null>(null);
  const [open, setOpen] = useState(false);
  if (!documents.length) return <PanelNote text={t('gallery.noDocuments')} />;
  return (
    <>
      <ul className="-mx-2 flex flex-col">
        {documents.map((document) => (
          <li key={document.id}>
            <ListRow
              title={document.name}
              subtitle={<time dateTime={new Date(document.at).toISOString()} title={formatDateTime(document.at)}>{formatRelativeTime(document.at)}</time>}
              aria-haspopup="dialog"
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                setOpened(document);
                setOpen(true);
              }}
            />
          </li>
        ))}
      </ul>
      {opened && (
        <DocumentWindow
          document={opened}
          missionId={missionId}
          open={open}
          onClose={() => setOpen(false)}
          onShow={() => { setOpen(false); onShow(opened.eventId); }}
        />
      )}
    </>
  );
}

/** The card of the thread, in a window like the one of the images. */
function DocumentWindow({ document, missionId, open, onClose, onShow }: {
  document: GalleryDocument;
  missionId: string;
  open: boolean;
  onClose: () => void;
  onShow: () => void;
}): ReactElement {
  const titleId = useId();
  return (
    <Layer
      open={open}
      onOpenChange={(next) => { if (!next) onClose(); }}
      aria-labelledby={titleId}
      placement="pt-[var(--timon-window-band-h,0px)]"
      size="h-full w-full"
      animation="data-[state=open]:animate-in data-[state=closed]:animate-out fade-in fade-out duration-kit-fast ease-kit-out"
      className="bg-kit-surface-0 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-none"
    >
      <div className="flex shrink-0 items-center gap-1 py-1 pl-4 pr-1 sm:gap-2 sm:py-3 sm:pl-6 sm:pr-4">
        {/* The card below shows it. */}
        <h2 id={titleId} className="sr-only">{document.name}</h2>
        <p className="min-w-0 flex-1 truncate text-kit-small text-kit-muted-foreground">{formatDateTime(document.at)}</p>
        <ShowInChatProvider value={onShow}><ShowInChatButton /></ShowInChatProvider>
        <CloseButton onClick={onClose} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 sm:px-6">
        <div className="mx-auto w-full max-w-4xl"><DocumentCard id={document.id} missionId={missionId} /></div>
      </div>
    </Layer>
  );
}

/** The gallery only names a document: its card is drawn from what the daemon holds of it now. */
function DocumentCard({ id, missionId }: { id: string; missionId: string }): ReactNode {
  const [found, setFound] = useState<UiDocumentLookup | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    setFound(null);
    void fetchUiDocument(id, request.signal).then((lookup) => { if (!request.signal.aborted) setFound(lookup); });
    return () => request.abort();
  }, [id, attempt]);
  if (!found) return <StatePanel variant="loading" label={t('common.loading')}><Skeleton variant="block" className="h-40" /></StatePanel>;
  if (found.kind === 'found') return <ChatUiDocumentSlot document={found.document} missionId={missionId} />;
  if (found.kind === 'expired') return <PanelNote text={t('uiDocument.expired')} />;
  return <PanelNote text={t('uiDocument.loadFailed')} action={<Button variant="link" onClick={() => setAttempt((n) => n + 1)}>{t('chatPage.retryLoad')}</Button>} />;
}
