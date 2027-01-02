'use client';

/**
 * A media block in the chat thread (SUG-0008): an image or a video the agent
 * showed through `chat_show_media`, or an image codex generated.
 *
 * The thread paints the SLOT `chat.media`, not this card: the product occupies
 * it by default (`fallback`, client half of `@timon/missions`), and a plugin
 * that declares the slot takes its place. The slot is declared at boot
 * (`slots.ts`), not by the cards: a replacement registers when the plugins
 * load, before any card is on screen, and must outlive every card
 * (docs/PLUGINS.md). The occupant
 * reads the block from context, never from props, because slot entries are
 * registered once and rendered by every chat.
 *
 * Everything shown is typed data: the file is a name the daemon minted, served
 * from the Timon origin; the caption and the host are text nodes. No HTML.
 */

import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import { Download, Maximize2 } from 'lucide-react';
import { cn } from '@/components/kit/cn';
import { SlotSingle, useSlotEntries } from '@/lib/plugin-host/render';
import { CHAT_MEDIA_SLOT } from '@/lib/plugin-host/slots';
import { chatMediaDownloadUrl, chatMediaUrl, mediaName, mediaProvenance, type ChatMediaBlock } from '@/lib/chat-media';
import { t } from '@/lib/i18n';
import { useMessageReveal } from '@/lib/message-reveal';
import { ChatMediaPack, type CardLeft } from './media-pack';
import { ChatMediaViewer } from './media-viewer';

export { CHAT_MEDIA_SLOT };

type ChatMediaValue = { block: ChatMediaBlock; missionId: string };

const ChatMediaContext = createContext<ChatMediaValue | null>(null);

/** Readable by a plugin that takes the slot: the block and its mission. */
export function useChatMedia(): ChatMediaValue | null {
  return useContext(ChatMediaContext);
}

export function ChatMediaSlot({ block, missionId }: ChatMediaValue) {
  return (
    <ChatMediaContext.Provider value={{ block, missionId }}>
      <SlotSingle name={CHAT_MEDIA_SLOT} />
    </ChatMediaContext.Provider>
  );
}

/** The product's card and its list. Not part of what a plugin's card reads. */
const CardContext = createContext<{ enlarge: () => void; left: RefObject<CardLeft | null>; setHeld: (held: boolean) => void; focusClass: string | undefined } | null>(null);

/**
 * The browser takes a focus moved by script for the keyboard's when nothing
 * had it before, as when an image is clicked. What the person last used
 * decides instead: no ring after a pointer, and it is back at the first key.
 */
export function useFocusClass(): string | undefined {
  const [pointer, setPointer] = useState(false);
  useEffect(() => {
    const onPointer = () => setPointer(true);
    // Not the shortcuts, nor Ctrl held to zoom with the wheel.
    const onKey = (event: globalThis.KeyboardEvent) => { if (!event.ctrlKey && !event.metaKey && !event.altKey) setPointer(false); };
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);
  return pointer ? '[&_:focus-visible]:!outline-0 [&_:focus-visible::after]:!outline-0' : undefined;
}

/**
 * Whether media shown in a row are drawn as one pack: only while the product's
 * own card holds the slot. A plugin's card gets every media, one by one.
 */
export function useMediaPacks(): boolean {
  return useSlotEntries(CHAT_MEDIA_SLOT)[0]?.Component === ChatMediaCard;
}

/** The media of a bubble: a card for one, a pack for several. */
export function ChatMediaList({ blocks, missionId }: { blocks: readonly ChatMediaBlock[]; missionId: string }): ReactElement {
  const packs = useMediaPacks();
  const [index, setIndex] = useState(0);
  const reveal = useMessageReveal();
  // Led back to one of these images from a list: the pack opens on that one.
  useEffect(() => {
    if (!reveal?.image || reveal.missionId !== missionId) return;
    const asked = blocks.findIndex(({ file }) => file === reveal.image);
    if (asked >= 0) setIndex(asked);
  }, [reveal, missionId, blocks]);
  // Held here, not in the card: the next image of the turn turns the card into
  // a pack, which must not close the viewer the person is looking at.
  const [open, setOpen] = useState(false);
  // The card's video fills the screen or floats in its own window: that player cannot be replaced, the pack waits.
  const [held, setHeld] = useState(false);
  const enlarge = () => setOpen(true);
  const left = useRef<CardLeft | null>(null);
  const enlargeButton = useRef<HTMLButtonElement>(null);
  const focusClass = useFocusClass();
  /** The card that opened the viewer may be gone since, and the focus with it. */
  const onClosed = () => {
    if (document.activeElement === document.body) enlargeButton.current?.focus({ preventScroll: true });
  };
  const [only, ...others] = blocks;
  if (!packs || !only) {
    return <>{blocks.map((block) => <ChatMediaSlot key={block.file} block={block} missionId={missionId} />)}</>;
  }
  return (
    <>
      {others.length && !held ? (
        <ChatMediaPack items={blocks} index={index} onIndex={setIndex} onEnlarge={enlarge} enlargeButton={enlargeButton} left={left} missionId={missionId} className={focusClass} />
      ) : (
        <CardContext.Provider value={{ enlarge, left, setHeld, focusClass }}><ChatMediaSlot block={only} missionId={missionId} /></CardContext.Provider>
      )}
      <ChatMediaViewer open={open} onClose={() => setOpen(false)} onClosed={onClosed} items={blocks} start={index} onMove={setIndex} missionId={missionId} className={focusClass} />
    </>
  );
}

/** The product's card: preview, enlarge, download. */
export function ChatMediaCard() {
  const value = useChatMedia();
  const list = useContext(CardContext);
  const left = list?.left;
  const figure = useRef<HTMLElement>(null);
  const [failed, setFailed] = useState(false);
  // On its way out but still in the page: the focus and the video are lost right after.
  useLayoutEffect(() => () => {
    const card = figure.current;
    if (!card || !left) return;
    const video = card.querySelector('video');
    left.current = {
      focused: card.contains(document.activeElement),
      video: video && { currentTime: video.currentTime, volume: video.volume, muted: video.muted, playbackRate: video.playbackRate, paused: video.paused, focused: video === document.activeElement },
    };
  }, [left]);
  const setHeld = list?.setHeld;
  useEffect(() => {
    const video = figure.current?.querySelector('video');
    if (!video || !setHeld) return;
    const update = (event: Event) => setHeld(
      event.type === 'webkitbeginfullscreen' || document.fullscreenElement === video || document.pictureInPictureElement === video,
    );
    // The `webkit` ones are the iPhone's, which has no `fullscreenElement`.
    const events = ['fullscreenchange', 'enterpictureinpicture', 'leavepictureinpicture', 'webkitbeginfullscreen', 'webkitendfullscreen'];
    events.forEach((type) => video.addEventListener(type, update));
    return () => {
      events.forEach((type) => video.removeEventListener(type, update));
      setHeld(false);
    };
    // `failed`: a player that gives way to the error message holds nothing any more.
  }, [setHeld, failed]);
  if (!value) return null;
  const { block, missionId } = value;
  const src = chatMediaUrl(missionId, block.file);
  const label = mediaName(block);
  const enlarge = (event: React.MouseEvent<HTMLButtonElement>) => {
    // Safari does not focus a clicked button, and closing gives the focus back to what had it.
    event.currentTarget.focus({ preventScroll: true });
    list?.enlarge();
  };

  if (failed) {
    return (
      <div className="chat-media chat-media-failed" role="note">
        <span className="chat-media-caption">{label}</span>
        <span className="chat-media-note">{t('chatMedia.loadFailed')}</span>
      </div>
    );
  }

  return (
    <figure ref={figure} className={cn('chat-media', list?.focusClass)} data-media-kind={block.kind}>
      {block.kind === 'video' ? (
        <video
          className="chat-media-el"
          src={src}
          controls
          preload="metadata"
          playsInline
          onError={() => setFailed(true)}
        />
      ) : (
        <button
          type="button"
          className="chat-media-frame"
          onClick={enlarge}
          aria-label={t('chatMedia.enlarge')}
          title={t('chatMedia.enlarge')}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="chat-media-el"
            src={src}
            alt={label}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
          />
        </button>
      )}
      <figcaption className="chat-media-bar">
        <span className="chat-media-caption">{label}</span>
        {block.caption && <span className="chat-media-note">{mediaProvenance(block)}</span>}
        <span className="chat-media-actions">
          {block.kind === 'image' && (
            <button type="button" className="chat-media-action" onClick={enlarge}>
              <Maximize2 aria-hidden="true" className="h-3.5 w-3.5" />
              {t('chatMedia.enlarge')}
            </button>
          )}
          <a
            className="chat-media-action"
            href={chatMediaDownloadUrl(missionId, block.file)}
            download
            referrerPolicy="no-referrer"
          >
            <Download aria-hidden="true" className="h-3.5 w-3.5" />
            {t('chatMedia.download')}
          </a>
        </span>
      </figcaption>
    </figure>
  );
}
