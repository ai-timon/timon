import { machineLocalStorage } from '@/lib/machines/machine-storage';

/**
 * The input device the user picked, kept on this computer. Only the captures
 * Timon opens itself follow it: the browser's Web Speech takes no device.
 */

const KEY = 'timon.audio.input-device.v1';

export type InputDevice = { id: string; label: string };

export function loadInputDevice(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return machineLocalStorage()?.getItem(KEY) || null;
  } catch {
    return null;
  }
}

/** Null = the system's default. */
export function saveInputDevice(id: string | null): void {
  try {
    const store = machineLocalStorage();
    if (id) store?.setItem(KEY, id);
    else store?.removeItem(KEY);
  } catch {
    // Disabled storage: the default device is used.
  }
}

/** Ids and labels are empty until the microphone was allowed once. */
export async function listInputDevices(media: MediaDevices | undefined = navigator.mediaDevices): Promise<InputDevice[]> {
  if (!media?.enumerateDevices) return [];
  const devices = await media.enumerateDevices();
  return devices
    .filter((device) => device.kind === 'audioinput' && device.deviceId !== '')
    .map((device) => ({ id: device.deviceId, label: device.label }));
}

/** `getUserMedia` on the chosen device, else on the default one when it left. */
export async function openMicrophone(
  audio: MediaTrackConstraints,
  media: MediaDevices = navigator.mediaDevices,
  preferred: string | null = loadInputDevice(),
): Promise<{ stream: MediaStream; fellBack: boolean }> {
  if (preferred) {
    try {
      return { stream: await media.getUserMedia({ audio: { ...audio, deviceId: { exact: preferred } } }), fellBack: false };
    } catch (error) {
      const name = (error as { name?: unknown }).name;
      if (name !== 'OverconstrainedError' && name !== 'NotFoundError') throw error;
    }
  }
  const constraints = Object.keys(audio).length > 0 ? audio : true;
  return { stream: await media.getUserMedia({ audio: constraints }), fellBack: preferred !== null };
}
