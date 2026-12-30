import type { VoiceUtterance } from '../src/contract/voice.js';

/** A page an agent sends its user to. */
export type CallPage = {
  id: string;
  path: string;
  params: Record<string, string>;
};

/** What `timon.voice` holds. */
export interface SystemVoice {
  begin: (request: unknown, callId: string, pluginId: string, engineId: string) => boolean;
  follow: (callId: string, missionId: string) => void;
  answer: (callId: string, utterance: VoiceUtterance) => Promise<boolean>;
  end: (callId: string) => void;
  onPage: (handler: (userId: string, missionId: string, page: CallPage, suggested: boolean) => 'opened' | 'asked' | null) => void;
}
