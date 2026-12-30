/** Electron half of `computer-use-timon-surface.ts`: the interface pages on screen, each with its guard. */
import { randomUUID } from 'node:crypto';
import { ipcMain, type BrowserWindow, type NativeImage, type WebContents, type WebContentsView } from 'electron';
import { TIMON_GUARD_CHANNEL, TIMON_GUARD_REPLY_CHANNEL, type GuardAnswer, type GuardRequest, type SurfacePicture, type TimonPage } from './computer-use-timon-surface.js';

/**
 * One interface page as the shell shows it. `origin`: the address the shell loaded it from. `otherMachine`: it shows
 * another computer's Timon, whose own setting nobody read here.
 */
export interface ShownPage { window: BrowserWindow; view: WebContentsView; origin: string; otherMachine: boolean }

/** A page that does not answer in this time (frozen, minimised, not ours) is not identified. */
const GUARD_TIMEOUT_MS = 2_000;

function askGuard(contents: WebContents, request: GuardRequest): Promise<GuardAnswer> {
  const id = randomUUID();
  return new Promise((resolve) => {
    const done = (answer: GuardAnswer): void => {
      clearTimeout(timer);
      ipcMain.removeListener(TIMON_GUARD_REPLY_CHANNEL, onReply);
      resolve(answer);
    };
    // Only this page's own document answers for it: neither another page nor a frame inside it.
    const onReply = (event: Electron.IpcMainEvent, payload: unknown): void => {
      const reply = payload as { id?: unknown; result?: GuardAnswer } | null;
      if (reply?.id !== id || event.sender !== contents || event.senderFrame !== contents.mainFrame) return;
      done(reply.result && typeof reply.result.ok === 'boolean' ? reply.result : { ok: false, reason: 'unidentified' });
    };
    const timer = setTimeout(() => done({ ok: false, reason: 'unidentified' }), GUARD_TIMEOUT_MS);
    ipcMain.on(TIMON_GUARD_REPLY_CHANNEL, onReply);
    try { contents.send(TIMON_GUARD_CHANNEL, { id, request }); } catch { done({ ok: false, reason: 'unidentified' }); }
  });
}

function pictureOf(image: NativeImage): SurfacePicture {
  const size = image.getSize();
  return {
    size: () => size,
    pixel: (x, y) => {
      const spot = image.crop({ x, y, width: 1, height: 1 });
      // BGRA, on the three systems.
      const bytes = spot.isEmpty() ? null : spot.toBitmap();
      return bytes && bytes.length >= 4 ? { r: bytes[2]!, g: bytes[1]!, b: bytes[0]! } : null;
    },
    encode: (maxWidth) => {
      const width = Math.min(size.width, maxWidth);
      const height = Math.max(1, Math.round((size.height * width) / size.width));
      const shot = width === size.width ? image : image.resize({ width, height, quality: 'best' });
      const jpeg = shot.toJPEG(75);
      if (jpeg.length > 0) return { data: jpeg, mimeType: 'image/jpeg', width, height };
      const png = shot.toPNG();
      return png.length > 0 ? { data: png, mimeType: 'image/png', width, height } : null;
    },
  };
}

function originIn(contents: WebContents): string | null {
  try { return new URL(contents.getURL()).origin; } catch { return null; }
}

export function timonPage({ window, view, origin, otherMachine }: ShownPage): TimonPage | null {
  const contents = view.webContents;
  if (window.isDestroyed() || contents.isDestroyed()) return null;
  // `window:<number>:0`, the number the system lists the window under.
  const windowId = window.getMediaSourceId().split(':')[1];
  if (!windowId) return null;
  return {
    windowId,
    title: window.getTitle(),
    focused: window.isFocused(),
    local: () => !otherMachine && originIn(contents) === origin,
    size: () => { const { width, height } = view.getBounds(); return { width, height }; },
    place: () => {
      const content = window.getContentBounds();
      const { x, y } = view.getBounds();
      return { x: content.x + x, y: content.y + y };
    },
    covered: (x, y) => {
      const at = view.getBounds();
      const children = window.contentView.children;
      return children.slice(children.indexOf(view) + 1).some((other) => {
        const box = other.getBounds();
        return other.getVisible() && at.x + x >= box.x && at.x + x < box.x + box.width && at.y + y >= box.y && at.y + y < box.y + box.height;
      });
    },
    guard: (request) => askGuard(contents, request),
    cover: async (css) => {
      const key = await contents.insertCSS(css, { cssOrigin: 'user' });
      return () => contents.removeInsertedCSS(key);
    },
    picture: async () => {
      const image = await contents.capturePage();
      return image.isEmpty() ? null : pictureOf(image);
    },
    send: (event) => { contents.sendInputEvent(event as Electron.MouseInputEvent | Electron.MouseWheelInputEvent | Electron.KeyboardInputEvent); },
    insertText: (text) => contents.insertText(text),
    focus: () => {
      if (window.isMinimized()) window.restore();
      window.show();
      contents.focus();
    },
  };
}
