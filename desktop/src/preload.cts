// Sandboxed preloads must be CommonJS and expose capabilities, never raw IPC.
const { contextBridge, ipcRenderer, webFrame } = require('electron') as typeof import('electron');

contextBridge.exposeInMainWorld('timonDesktop', {
  selectDirectory: (defaultPath?: string): Promise<string | null> => ipcRenderer.invoke('timon:select-directory', defaultPath),
  selectPluginSource: (kind: 'folder' | 'archive'): Promise<string | null> => ipcRenderer.invoke('timon:select-plugin-source', kind),
  selectExecutable: (defaultPath?: string): Promise<string | null> => ipcRenderer.invoke('timon:select-executable', defaultPath),
  revealPath: (request: { agentId: string; path: string }): Promise<unknown> => ipcRenderer.invoke('timon:reveal-path', request),
  // An agent and a path inside its folder, never an absolute path: the main process asks the daemon.
  openFile: (request: { agentId: string; path: string }): Promise<unknown> => ipcRenderer.invoke('timon:open-file', request),
  setupRestartPending: (): Promise<boolean> => ipcRenderer.invoke('timon:setup-restart-pending'),
  restartAfterSetup: (): Promise<void> => ipcRenderer.invoke('timon:restart-after-setup'),
  // End of a first setup: the service takes over, then the window opens `route`, a path of the interface.
  handOverToService: (route: string): Promise<string> => ipcRenderer.invoke('timon:setup-handover', route),
  appInfo: (): Promise<{ version: string }> => ipcRenderer.invoke('timon:app-info'),
  openLogsFolder: (): Promise<string> => ipcRenderer.invoke('timon:open-logs'),
  // About Timon and the speech-model licences (TODO #582).
  openAbout: (): Promise<void> => ipcRenderer.invoke('timon:open-about'),
  // Said inside `beforeunload` while a call is on: `true` when the call alone holds the page.
  // Synchronous, so the shell has it before Electron asks it about that very close.
  unloadHeldByCall: (alone: boolean): void => { ipcRenderer.sendSync('timon:unload-held-by-call', alone === true); },
  uninstall: {
    info: () => ipcRenderer.invoke('timon:uninstall-info'),
    run: (request: { mode: 'keep' | 'delete'; confirmation: string; locale: string }) => ipcRenderer.invoke('timon:uninstall', request),
  },
  // Local dictation (TODO #443). Audio is 16 kHz mono Float32 PCM, ~100 ms per
  // chunk; events carry the session id, and `stopped` is always the last one.
  speech: {
    getState: (modelId?: string): Promise<unknown> => ipcRenderer.invoke('timon:speech-state', modelId ? { modelId } : undefined),
    downloadModel: (modelId?: string): Promise<unknown> => ipcRenderer.invoke('timon:speech-download', modelId ? { modelId } : undefined),
    cancelDownload: (modelId?: string): Promise<boolean> => ipcRenderer.invoke('timon:speech-cancel-download', modelId ? { modelId } : undefined),
    deleteModel: (modelId?: string): Promise<unknown> => ipcRenderer.invoke('timon:speech-delete-model', modelId ? { modelId } : undefined),
    // `language`: 'auto' or a tag ('fr', 'fr-FR'); the main process picks the model that fits.
    // `interim`: 'auto' | 'live' | 'delayed' | 'final-only'; it can only make the model's own mode stricter.
    startDictation: (modelId?: string, language?: string, interim?: string): Promise<unknown> => ipcRenderer.invoke(
      'timon:speech-start',
      modelId || language || interim
        ? { ...(modelId ? { modelId } : {}), ...(language ? { language } : {}), ...(interim ? { interim } : {}) }
        : undefined,
    ),
    // The live catalog (TODO #484): built-in models, confirmed packs, local imports.
    listModels: (): Promise<unknown> => ipcRenderer.invoke('timon:speech-list-models'),
    // The main process opens the folder picker: no path ever crosses from the page.
    importModel: (request?: { family?: string; languages?: string[] }): Promise<unknown> => ipcRenderer.invoke('timon:speech-import-model', request),
    // A plugin's model entry; the main process asks the user before anything downloads.
    proposePack: (request: { pluginId: string; modelId: string }): Promise<unknown> => ipcRenderer.invoke('timon:speech-propose-pack', request),
    feed: (sessionId: string, samples: Float32Array): void => ipcRenderer.send('timon:speech-feed', { sessionId, samples, sampleRate: 16000 }),
    stopDictation: (sessionId: string): Promise<void> => ipcRenderer.invoke('timon:speech-stop', { sessionId }),
    cancelDictation: (sessionId: string): Promise<void> => ipcRenderer.invoke('timon:speech-cancel', { sessionId }),
    // 'granted' | 'denied' | 'restricted' | 'not-determined' | 'unknown'; `request` prompts on macOS.
    microphone: (request?: boolean): Promise<{ status: string }> => ipcRenderer.invoke('timon:speech-microphone', request ? { request: true } : undefined),
    onEvent: (listener: (event: unknown) => void): (() => void) => {
      const forward = (_event: unknown, payload: unknown): void => listener(payload);
      ipcRenderer.on('timon:speech-event', forward);
      return () => { ipcRenderer.removeListener('timon:speech-event', forward); };
    },
  },
  // The machine this window drives (multi-window V3): an id, and the page to open should the
  // machine have no live page in the window (V4). `shown`: the shell switched pages, nothing reloads.
  windowMachine: {
    set: (id: string, request?: { route?: string }): Promise<{ id: string; shown?: boolean }> =>
      ipcRenderer.invoke('timon:window-machine', id, request?.route === undefined ? undefined : { route: request.route }),
  },
  // The light/dark mode this page paints, and the machine it was served for: the shell
  // paints the next window or page of that machine with it before it loads.
  windowScheme: (request: { scheme: 'light' | 'dark'; machineId?: string }): Promise<{ recorded: boolean }> =>
    ipcRenderer.invoke('timon:window-scheme', request),
  // The Dock icon (macOS): `get` resolves to null where there is no Dock; a page of another machine is refused.
  dockIcon: {
    get: (): Promise<{ icon: string } | null> => ipcRenderer.invoke('timon:dock-icon-get'),
    set: (icon: string): Promise<{ icon: string }> => ipcRenderer.invoke('timon:dock-icon-set', { icon }),
  },
  // "Install as app" (local pages only): an app is named by its id; its name and logo are read
  // by the shell with this page's session, never taken from the page.
  standaloneApps: {
    state: (id: string): Promise<unknown> => ipcRenderer.invoke('timon:standalone-apps-state', { id }),
    install: (id: string, options?: { desktopShortcut?: boolean }): Promise<unknown> =>
      ipcRenderer.invoke('timon:standalone-apps-install', options?.desktopShortcut === undefined ? { id } : { id, desktopShortcut: options.desktopShortcut }),
    uninstall: (id: string): Promise<unknown> => ipcRenderer.invoke('timon:standalone-apps-uninstall', { id }),
    open: (id: string): Promise<unknown> => ipcRenderer.invoke('timon:standalone-apps-open', { id }),
  },
  // The window's frame (no system title bar): its state, and the three gestures of the buttons the top bar draws.
  windowFrame: {
    get: (): Promise<unknown> => ipcRenderer.invoke('timon:window-frame-get'),
    act: (action: 'minimize' | 'toggle-maximize' | 'close'): Promise<unknown> => ipcRenderer.invoke('timon:window-frame-action', { action }),
    onChange: (listener: (state: unknown) => void): (() => void) => {
      const forward = (_event: unknown, payload: unknown): void => listener(payload);
      ipcRenderer.on('timon:window-frame-changed', forward);
      return () => { ipcRenderer.removeListener('timon:window-frame-changed', forward); };
    },
  },
  // The interface size of this screen, every window alike: a factor, snapped by the shell to one of `steps`.
  // `current`: the factor this page is laid out at now, read from Blink without a round trip.
  zoom: {
    current: (): number => webFrame.getZoomFactor(),
    get: (): Promise<{ factor: number; steps: number[] }> => ipcRenderer.invoke('timon:ui-zoom-get'),
    set: (factor: number): Promise<{ factor: number }> => ipcRenderer.invoke('timon:ui-zoom-set', { factor }),
    step: (direction: 'in' | 'out' | 'reset'): Promise<{ factor: number }> => ipcRenderer.invoke('timon:ui-zoom-step', { direction }),
    onChange: (listener: (factor: number) => void): (() => void) => {
      const forward = (_event: unknown, payload: unknown): void => {
        const factor = (payload as { factor?: unknown } | null)?.factor;
        if (typeof factor === 'number' && Number.isFinite(factor)) listener(factor);
      };
      ipcRenderer.on('timon:ui-zoom-changed', forward);
      return () => { ipcRenderer.removeListener('timon:ui-zoom-changed', forward); };
    },
  },
  // One more window on this window's machine, at a route of this interface (V5): a path, never a URL.
  openWindow: (request: { route: string; machineId?: string }): Promise<{ opened: boolean }> => ipcRenderer.invoke('timon:open-window', request),
  browser: {
    // `conversation`, `locale` and `scheme` tell the annotation bubble where to send and how to speak (TODO #481).
    attach: (request: { profileId: string; viewToken: string; bounds: { x: number; y: number; width: number; height: number };
      conversation?: { agent: string; mission: string | null }; locale?: string; scheme?: 'light' | 'dark' }): Promise<{ attached: boolean } | void> =>
      ipcRenderer.invoke('timon:browser-attach', request),
    // The view's last frame, for the panel to show while the view is away (null without one).
    detach: (): Promise<{ frame: { data: string; mimeType: string; width: number; height: number } | null } | void> =>
      ipcRenderer.invoke('timon:browser-detach'),
    // "Open in Timon's browser" from the right-click menu of a link: the shell hands the address to the page.
    onOpenUrl: (listener: (url: string) => void): (() => void) => {
      const forward = (_event: unknown, payload: unknown): void => {
        const url = (payload as { url?: unknown } | null)?.url;
        if (typeof url === 'string') listener(url);
      };
      ipcRenderer.on('timon:open-in-timon-browser', forward);
      return () => { ipcRenderer.removeListener('timon:open-in-timon-browser', forward); };
    },
  },
  // A newer Timon (docs/AUTO-UPDATE.md P2, P3): the shell downloads and installs the
  // installer the local daemon verified. No URL, path or version crosses from the page.
  updates: {
    state: (): Promise<unknown> => ipcRenderer.invoke('timon:update-state'),
    start: (): Promise<unknown> => ipcRenderer.invoke('timon:update-start'),
    cancel: (): Promise<unknown> => ipcRenderer.invoke('timon:update-cancel'),
    open: (target: 'folder' | 'installer'): Promise<unknown> => ipcRenderer.invoke('timon:update-open', { target }),
    // P3: installs the verified file; `confirmed` = « install anyway » past running missions.
    install: (confirmed: boolean): Promise<unknown> => ipcRenderer.invoke('timon:update-install', { confirmed: confirmed === true }),
    onState: (listener: (state: unknown) => void): (() => void) => {
      const forward = (_event: unknown, payload: unknown): void => listener(payload);
      ipcRenderer.on('timon:update-event', forward);
      return () => { ipcRenderer.removeListener('timon:update-event', forward); };
    },
  },
  // The daemon decides which verified package; nothing crosses from the page.
  tailscale: {
    openInstaller: (): Promise<unknown> => ipcRenderer.invoke('timon:tailscale-installer'),
    openApp: (): Promise<unknown> => ipcRenderer.invoke('timon:tailscale-open-app'),
  },
});

/*
 * The page's half of "protected access" (computer-use-timon-surface.ts): what an agent driving the screen may touch
 * in this page. The interface declares its regions with `data-computer-access` (`act`, `see`, `none`); what declares
 * nothing is `none`. Here, in the preload, for two reasons: these listeners are the first of the page, so a shortcut
 * the page listens for never runs before the event was judged, and the page can neither call nor replace them.
 */
{
  type Access = 'act' | 'see' | 'none';
  type Answer = { ok: boolean; reason?: 'unidentified' | 'reserved' | 'not-editable'; blocked?: boolean };
  const ATTRIBUTE = 'data-computer-access';
  /** The regions of another document, or of a password: never read, whatever surrounds them. */
  const OPAQUE = 'iframe,object,embed,webview,input[type="password"]';
  /** An armed guard nobody disarmed lets go by itself: it also holds back the person's own clicks. */
  const ARMED_MS = 3000;
  let armedUntil = 0;
  let blocked = false;

  const parentOf = (node: Element): Element | null => {
    if (node.parentElement) return node.parentElement;
    const root = node.getRootNode();
    return root instanceof ShadowRoot ? root.host : null;
  };
  /** `none` wins over everything inside it; otherwise the nearest declaration decides. */
  const accessOf = (target: Element | null): Access => {
    if (!target || target.matches(OPAQUE)) return 'none';
    let found: Access | null = null;
    for (let node: Element | null = target; node; node = parentOf(node)) {
      const declared = node.getAttribute(ATTRIBUTE);
      if (declared === null) continue;
      if (declared !== 'act' && declared !== 'see') return 'none';
      found ??= declared;
    }
    return found ?? 'none';
  };
  /** This computer's own interface, of a version that declares its regions. */
  const identified = (): boolean => {
    const root = document.documentElement;
    return root.getAttribute('data-computer-guard') === '1' && root.getAttribute('data-timon-machine') === 'local';
  };
  const elementAt = (x: number, y: number): Element | null => {
    let hit = document.elementFromPoint(x * window.innerWidth, y * window.innerHeight);
    while (hit?.shadowRoot) {
      const inner = hit.shadowRoot.elementFromPoint(x * window.innerWidth, y * window.innerHeight);
      if (!inner || inner === hit) break;
      hit = inner;
    }
    return hit;
  };
  const judgePoint = (x: number, y: number, need: 'act' | 'see'): Answer => {
    const access = accessOf(elementAt(x, y));
    return access === 'act' || access === need ? { ok: true } : { ok: false, reason: 'reserved' };
  };
  const judgeKeys = (typing: boolean): Answer => {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    if (accessOf(active) !== 'act') return { ok: false, reason: 'reserved' };
    const editable = active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement || (active instanceof HTMLElement && active.isContentEditable);
    return typing && !editable ? { ok: false, reason: 'not-editable' } : { ok: true };
  };
  const arm = (answer: Answer): Answer => {
    blocked = false;
    if (answer.ok) armedUntil = Date.now() + ARMED_MS;
    return answer;
  };
  /** Every wrapper of a declared region is only a wrapper: text written straight in one belongs to no region. */
  const looseText = (): boolean => {
    const visit = (node: Element): boolean => {
      for (const child of node.childNodes) if (child.nodeType === Node.TEXT_NODE && child.textContent?.trim()) return true;
      for (const child of node.children) {
        if (child.hasAttribute(ATTRIBUTE) || !child.querySelector(`[${ATTRIBUTE}]`)) continue;
        if (visit(child)) return true;
      }
      return false;
    };
    return visit(document.body);
  };
  const painted = async (): Promise<Answer> => {
    if (looseText()) return { ok: false, reason: 'unidentified' };
    await new Promise<void>((resolve) => { requestAnimationFrame(() => requestAnimationFrame(() => resolve())); });
    return { ok: true };
  };

  const judgeEvent = (event: Event): void => {
    if (!armedUntil) return;
    if (Date.now() > armedUntil) { armedUntil = 0; return; }
    const target = event.composedPath()[0];
    if (target instanceof Element && accessOf(target) === 'act') return;
    blocked = true;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'dragstart', 'drop',
    'keydown', 'keypress', 'keyup', 'beforeinput', 'paste', 'cut', 'copy']) window.addEventListener(type, judgeEvent, true);

  const answer = async (request: { op?: unknown; x?: unknown; y?: unknown; need?: unknown; typing?: unknown; points?: unknown }): Promise<Answer> => {
    if (request.op === 'disarm') { armedUntil = 0; return { ok: true, blocked }; }
    if (!identified()) return { ok: false, reason: 'unidentified' };
    switch (request.op) {
      case 'point': return judgePoint(Number(request.x), Number(request.y), request.need === 'see' ? 'see' : 'act');
      case 'arm': {
        const points = Array.isArray(request.points) ? request.points as { x: number; y: number }[] : [];
        const refused = points.map((point) => judgePoint(point.x, point.y, 'act')).find((one) => !one.ok);
        return arm(refused ?? { ok: points.length > 0, ...(points.length ? {} : { reason: 'unidentified' as const }) });
      }
      case 'keys': return judgeKeys(request.typing === true);
      case 'arm-keys': return arm(judgeKeys(request.typing === true));
      case 'painted': return painted();
      default: return { ok: false, reason: 'unidentified' };
    }
  };
  ipcRenderer.on('timon:computer-guard', (_event: unknown, payload: unknown) => {
    const { id, request } = (payload ?? {}) as { id?: unknown; request?: Parameters<typeof answer>[0] };
    if (typeof id !== 'string' || !request) return;
    void answer(request).catch((): Answer => ({ ok: false, reason: 'unidentified' }))
      .then((result) => { ipcRenderer.send('timon:computer-guard-reply', { id, result }); });
  });
}
