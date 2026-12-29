/**
 * The shipped half of `plugins/local-dictation`, against a fake desktop bridge:
 * what it registers, and that its consent card closes when the package leaves,
 * not while it is being mounted.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const CONSENT_TOAST = 'local-dictation-consent';

test('mounting registers the engine and leaves the toaster alone; leaving closes the consent card', async () => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event'] as const) {
    Object.defineProperty(globalThis, key, { value: (dom.window as unknown as Record<string, unknown>)[key], configurable: true, writable: true });
  }
  const model = { modelId: 'parakeet-tdt-0.6b-v3-int8', status: 'absent', receivedBytes: 0, totalBytes: 1, error: null };
  (dom.window as unknown as { timonDesktop: unknown }).timonDesktop = {
    restartAfterSetup: async () => {},
    speech: {
      getState: async () => ({ engine: 'available', model, sessionId: null }),
      downloadModel: async () => model,
      cancelDownload: async () => true,
      deleteModel: async () => model,
      startDictation: async () => ({ ok: false, code: 'model-missing', message: '' }),
      feed: () => {},
      stopDictation: async () => {},
      cancelDictation: async () => {},
      microphone: async () => ({ status: 'granted' }),
      onEvent: () => () => {},
    },
  };

  // The platform loads sonner through `require` under the test runner: take the same instance.
  const { toast } = createRequire(join(process.cwd(), 'package.json'))('sonner') as typeof import('sonner');
  const dismissed: unknown[] = [];
  const dismiss = toast.dismiss;
  toast.dismiss = (id) => { dismissed.push(id); return id ?? ''; };
  try {
    const { packageSurfaces } = await import('@/lib/package-client-test-dom');
    const { surfaces, dispose } = await packageSurfaces('local-dictation');
    assert.deepEqual(surfaces.map(({ slot, key }) => [slot, key]), [['dictation.engine', 'local']]);
    assert.deepEqual(dismissed, []);
    dispose();
    assert.deepEqual(dismissed, [CONSENT_TOAST]);
  } finally {
    toast.dismiss = dismiss;
    dom.window.close();
  }
});
