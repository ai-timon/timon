/**
 * Why the browser's own speech recognition refused to run. `not-allowed` alone
 * does not say it: Chromium answers it for a refused microphone, and for a
 * speech service turned off by a policy while the microphone is allowed. The
 * microphone's permission tells the two apart.
 */
export type WebSpeechRefusal = 'service' | 'denied';

export function isWebSpeechRefusal(error: string): boolean {
  return error === 'network' || error === 'service-not-allowed' || error === 'not-allowed';
}

export async function webSpeechRefusal(error: string): Promise<WebSpeechRefusal> {
  if (error !== 'not-allowed') return 'service';
  try {
    const { state } = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    return state === 'granted' ? 'service' : 'denied';
  } catch {
    // This browser cannot say: the usual cause.
    return 'denied';
  }
}
