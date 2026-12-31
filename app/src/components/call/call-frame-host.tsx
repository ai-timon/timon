'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { confirmAction } from '@/components/confirm-dialog/confirm-dialog-context';
import { PluginBoundary } from '@/lib/plugin-host/plugin-boundary';
import { desktopBridge } from '@/lib/desktop';
import { t } from '@/lib/i18n';
import { coverNativeViews } from '@/lib/native-view-cover';
import { CallBubbleSlot, useCallBubbles, type BubbleFall } from '@/lib/voice/bubble';
import { CALL_BUBBLE_SLOT, type CallBubbleContext } from '@/lib/voice/contract';
import { aimSlotPlace, slotPlace, slotPlaceAt, subscribeSlotPlaces } from '@/lib/island-slot-places';
import {
  centreOf, openingSizes, openingSpot, readSlot, readSpot, sphereAround, sphereIn, sphereSize, storeSlot, storeSpot, toPlace, toPoint, windowSize,
  type Bounds, type Box,
} from '@/lib/voice/frame-position';
import { callConsentAsk, callFrame, hangUpCall, hearCall, mountCallStage, subscribeCall, type CallFrame } from '@/lib/voice/lease';
import { isConversationShown, subscribeShownConversations } from '@/lib/voice/shown';
import { forgetHeldLoad, keepCallInPage } from '@/lib/voice/stay';
import { cn } from '@/lib/utils';
import { CallGuard } from './call-guard';
import { CallGuardSphere } from './call-guard-sphere';
import { CallGuardStrip, GUARD_STRIP_H } from './call-guard-strip';
import { useAskedFor, useCallHold, useCovered } from './use-call-hold';
import { VoiceConsentCard } from './voice-consent-card';

// Fetched with the first call, not with every page (docs/BUNDLE-SIZE.md).
const CallLayoutCards = dynamic(() => import('./call-layout-cards').then((m) => m.CallLayoutCards), { ssr: false });

/** The pages change under the frame without an event for it. */
const COVER_LOOK_MS = 500;
/** How far around the sphere its controls may lie. */
const CONTROLS_REACH = 130;

/** The part of the window a person sees and the app paints: no on-screen keyboard, no pinned browser, no title band. */
function measureBounds(): Bounds {
  const view = window.visualViewport;
  const shell = document.getElementById('timon-shell')?.getBoundingClientRect();
  const band = window.getComputedStyle(document.documentElement).getPropertyValue('--timon-window-band-h').trim();
  const bandPx = band.endsWith('rem') ? parseFloat(band) * parseFloat(window.getComputedStyle(document.documentElement).fontSize || '16') : parseFloat(band) || 0;
  let left = view?.offsetLeft ?? 0;
  let top = view?.offsetTop ?? 0;
  let right = left + (view?.width ?? window.innerWidth);
  const bottom = top + (view?.height ?? window.innerHeight);
  top = Math.max(top, bandPx);
  // The width only: a page may be taller than the window, or not laid out yet.
  if (shell && shell.width > 0) { left = Math.max(left, shell.left); right = Math.min(right, shell.right); }
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

const same = (a: Bounds | null, b: Bounds | null) => a === b
  || (!!a && !!b && a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height);

function useBounds(): Bounds {
  const [bounds, setBounds] = useState(measureBounds);
  useEffect(() => {
    const measure = () => setBounds((before) => { const next = measureBounds(); return same(before, next) ? before : next; });
    measure();
    const shell = document.getElementById('timon-shell');
    const observer = shell && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (shell) observer?.observe(shell);
    const view = window.visualViewport;
    window.addEventListener('resize', measure);
    view?.addEventListener('resize', measure);
    view?.addEventListener('scroll', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      view?.removeEventListener('resize', measure);
      view?.removeEventListener('scroll', measure);
    };
  }, []);
  return bounds;
}

/** The parts of a chat a call never opens over, where there is a choice: what is written with, the last card, the last message's buttons. */
const CLEAR = '[data-composer-dock] > *, .composer-tray';

function keepClear(bounds: Bounds): Box[] {
  const topbar = parseFloat(window.getComputedStyle(document.documentElement).getPropertyValue('--timon-topbar-h')) || 0;
  const nodes = Array.from(document.querySelectorAll('[data-chat-shell]')).flatMap((chat) => [
    ...Array.from(chat.querySelectorAll(CLEAR)),
    ...Array.from(chat.querySelectorAll('[data-perm-id]')).slice(-1),
    // The buttons, not their row: it is as wide as the thread.
    ...Array.from(chat.querySelectorAll('[data-message-actions]')).slice(-1).flatMap((row) => Array.from(row.querySelectorAll('button'))),
  ]);
  // A phone's button of the agents, where it floats beside the message box.
  nodes.push(...Array.from(document.querySelectorAll('[data-phone-thumb="floating"]')));
  return [{ left: bounds.left, top: 0, width: bounds.width, height: topbar }, ...nodes.map((node) => node.getBoundingClientRect())]
    .filter(({ width, height }) => width > 0 && height > 0);
}

/**
 * The desktop paints its browser view above the whole page, the strip
 * included. While the frame is over one, the browser shows its last picture
 * instead, as it does under a dialog.
 */
function useCoverBrowser(at: { readonly current: Box }, reach: number): void {
  useEffect(() => {
    if (!desktopBridge()?.browser) return;
    let release: (() => void) | null = null;
    const look = () => {
      const mine = at.current;
      const over = Array.from(document.querySelectorAll('[data-browser-chrome]')).some((chrome) => {
        const r = (chrome.closest('[data-island]') ?? chrome.parentElement ?? chrome).getBoundingClientRect();
        return r.left < mine.left + mine.width + reach && mine.left - reach < r.right && r.top < mine.top + mine.height + reach && mine.top - reach < r.bottom;
      });
      if (over) release ??= coverNativeViews();
      else { release?.(); release = null; }
    };
    look();
    const timer = setInterval(look, COVER_LOOK_MS);
    return () => { clearInterval(timer); release?.(); };
  }, [at, reach]);
}

function Frame({ frame }: { frame: CallFrame }): ReactElement | null {
  const bounds = useBounds();
  const [kept, setKept] = useState(readSpot);
  const [fallen, setFallen] = useState<BubbleFall | null>(null);
  const onFall = useCallback((to: BubbleFall) => setFallen((before) => (before === 'nothing' ? before : to)), []);
  const { product, replacement } = useCallBubbles();
  const { view, commands, muted, silent, levels, live: calling } = frame;
  const empty = !view || !commands || fallen === 'nothing' || (!product && !replacement);
  const windowed = !empty && !fallen && !!replacement && replacement.bubble?.frame !== 'none';
  const kind = windowed ? 'window' : 'sphere';
  const over = !calling;
  const { missionId, draftKey } = frame;
  const here = useSyncExternalStore(subscribeShownConversations, () => isConversationShown({ missionId, draftKey }), () => false);

  // Looked for once in each form, not on every page: the call does not jump when the page changes.
  const opening = useRef<{ kind: typeof kind; spot: ReturnType<typeof openingSpot> } | null>(null);
  if (!kept && opening.current?.kind !== kind) {
    opening.current = { kind, spot: openingSpot(bounds, windowed ? [windowSize(bounds, GUARD_STRIP_H)] : openingSizes(bounds), keepClear(bounds)) };
  }
  const place = kept?.place ?? opening.current!.spot.place;
  const width = sphereSize(kept?.size ?? opening.current?.spot.size.width ?? null, bounds);
  const outer = windowed ? windowSize(bounds, GUARD_STRIP_H) : { width, height: width };
  // Put in an empty place of the cockpit, it is there whenever that place is on
  // screen, and at its own spot everywhere else.
  const [slot, setSlot] = useState(readSlot);
  const put = useSyncExternalStore(subscribeSlotPlaces, () => slotPlace(slot), nothing);
  const docked = kind === 'sphere' && put !== null;
  const box: Box = docked ? sphereIn(put, bounds) : { ...toPoint(place, bounds, outer), ...outer };
  const strip: Box = { ...box, height: GUARD_STRIP_H };
  // The arrows move it by steps: a place that pulled it in would never let it go.
  const byKey = useRef(false);
  const slotUnder = (at: Box, resized: boolean) => {
    const centre = centreOf(at);
    return kind === 'sphere' && !resized && !byKey.current ? slotPlaceAt(centre.left, centre.top) : null;
  };

  const { stage, guard, live, hold, arrange } = useCallHold({
    box, bounds, kind, over,
    carry: (at) => aimSlotPlace(slotUnder(at, Math.abs(at.width - box.width) > 0.5)),
    settle: (at, resized) => {
      aimSlotPlace(null);
      const into = slotUnder(at, resized);
      if (kind === 'sphere' && into !== slot && (into || docked)) { setSlot(into); storeSlot(into); }
      if (into) return;
      // Out of the place, it takes back the size it has on its own.
      const own = docked && !resized ? sphereAround(centreOf(at), width, bounds) : at;
      const next = { place: toPlace(own, bounds, own, place), size: resized ? at.width : kept?.size ?? null };
      setKept(next);
      storeSpot(next);
    },
  });
  useEffect(() => () => aimSlotPlace(null), [kind, over]);
  const onKey = (event: KeyboardEvent<HTMLElement>) => { byKey.current = true; hold.key(event); };
  const onDown = (event: PointerEvent<HTMLElement>) => { byKey.current = false; hold.down(event); };
  const { asked, stay, onPress } = useAskedFor(hold.moved, (target) => !!stage.current?.contains(target) || target === guard.current);
  const covered = useCovered(kind === 'sphere' && calling, live, stage);
  useCoverBrowser(live, kind === 'sphere' ? CONTROLS_REACH : 0);
  useEffect(() => {
    if (kind !== 'sphere' || over) return;
    const offs = [stage.current, guard.current].map((node) => node && hold.listen(node));
    return () => { for (const off of offs) off?.(); };
  }, [hold, kind, stage, guard, over]);

  // Kept while only the frame moves: the bubble is not painted again for a drag.
  const bubble = useMemo(() => {
    if (!view || !commands) return null;
    // The microphone's state is the core's word, not the view's.
    const value: CallBubbleContext = { call: { ...view, muted }, commands, levels };
    return <CallBubbleSlot callId={frame.id} value={value} onFall={onFall} />;
  }, [frame.id, view, commands, muted, levels, onFall]);

  if (over && empty) return null;
  const state = over ? 'ended' : muted ? 'muted' : 'open';
  // The service first, whole: the account is the engine's word and only follows it.
  const service = view?.engine.account ? `${frame.service} · ${view.engine.account}` : frame.service;
  const name = view?.interlocutor.label || service;
  const shown = asked || covered || over || empty || silent || !!view?.problem;
  const phase = view && (view.phase === 'connecting' || view.phase === 'reconnecting') ? t(`call.guard.${view.phase}`) : null;
  return (
    <>
      <CallGuard box={kind === 'sphere' ? box : strip} through={kind !== 'window'} hostRef={guard}>
        {kind === 'sphere' ? (
          <CallGuardSphere
            state={state}
            name={name}
            service={service}
            line={view?.problem?.message ?? (over ? t('call.guard.ended') : phase)}
            problem={!!view?.problem}
            silent={silent}
            shown={shown}
            arrange={arrange}
            onEnd={hangUpCall}
            onHear={hearCall}
            onMute={over || !commands ? null : () => commands.setMuted(!muted)}
            onOpen={here || !commands ? null : commands.openConversation}
            onRestart={over && commands ? commands.restart : null}
            grab={over ? null : onDown}
            onPress={onPress}
            stay={stay}
          />
        ) : (
          <CallGuardStrip
            state={state}
            service={service}
            silent={silent}
            onEnd={hangUpCall}
            onHear={hearCall}
            move={{ onPointerDown: onDown, onKeyDown: onKey }}
          />
        )}
      </CallGuard>
      {/* Under the dialogs, unlike the guard: a plugin draws here. */}
      {(kind === 'sphere' ? !over : !empty) && createPortal(
        <section
          ref={stage}
          aria-label={t('call.frame.label')}
          data-timon-call-frame={kind}
          className={cn(
            'fixed z-[45]',
            // Around the disc the page is still the page's.
            kind === 'sphere'
              ? 'pointer-events-none origin-top-left'
              : 'overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-elev-3',
          )}
          // The window is one surface and its bar lies on it.
          style={{ paddingTop: kind === 'window' ? GUARD_STRIP_H : 0 }}
        >
          {/* The slot has its own boundaries; this one is for what is ours around them. */}
          <div className="relative h-full">
            <PluginBoundary pluginId={CALL_BUBBLE_SLOT} fallback={null}>{bubble}</PluginBoundary>
          </div>
          {kind === 'sphere' && (
            <button
              type="button"
              aria-label={t('call.guard.sphere', { name })}
              aria-expanded={shown}
              className={cn(
                'pointer-events-auto absolute inset-0 cursor-grab touch-none select-none rounded-full [-webkit-app-region:no-drag] active:cursor-grabbing',
                'outline-none focus-visible:ring-2 focus-visible:ring-ring',
                // Nobody draws the call: it is still there to be seen.
                empty && 'bg-[radial-gradient(closest-side,white_12%,hsl(var(--primary))_44%,transparent_72%)]',
              )}
              // Keeps the caret where the person was typing.
              onMouseDown={(event) => event.preventDefault()}
              onPointerDown={onDown}
              onKeyDown={onKey}
              onClick={onPress}
              {...stay}
            />
          )}
        </section>,
        document.body,
      )}
    </>
  );
}

const nothing = () => null;

/** A page only a reload can show: the person chooses between it and the call. */
let askingReload = false;
async function askReload(href: string): Promise<void> {
  if (askingReload) return;
  askingReload = true;
  const yes = await confirmAction({
    title: t('call.reload.title'), description: t('call.reload.body'), confirmLabel: t('call.reload.confirm'), cancelLabel: t('call.reload.cancel'), destructive: true,
  });
  askingReload = false;
  if (!yes) { forgetHeldLoad(); return; }
  // First: nothing holds the load back once the call is over.
  hangUpCall();
  window.location.assign(href);
}

/**
 * The call's place in the app: mounted once by the root layout, outside every
 * page, so that going from one to another moves nothing. Paints nothing
 * without a call.
 */
export function CallFrameHost(): ReactElement | null {
  const frame = useSyncExternalStore(subscribeCall, callFrame, nothing);
  const ask = useSyncExternalStore(subscribeCall, callConsentAsk, nothing);
  useEffect(() => mountCallStage({
    confirmReplace: () => confirmAction({
      title: t('call.replace.title'), description: t('call.replace.body'), confirmLabel: t('call.replace.confirm'), destructive: true,
    }),
  }), []);
  const live = frame?.live === true;
  useEffect(() => (live ? keepCallInPage((href) => { void askReload(href); }) : undefined), [live]);
  return (
    <>
      {ask && <VoiceConsentCard ask={ask} />}
      {/* Two siblings never share a key: React would lose track of the first, and leave
          its sphere on the page, drawing, at every change of the call. */}
      {frame && <Frame key={`frame:${frame.id}`} frame={frame} />}
      {live && frame.missionId && <CallLayoutCards key={`cards:${frame.id}`} missionId={frame.missionId} draftKey={frame.draftKey} />}
    </>
  );
}
