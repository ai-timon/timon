/**
 * Dictation on this computer, which this package does not offer. Installed apps still ask: the two
 * answers keep the shape they know, and the phone falls back on its own dictation.
 */
const fail = (code: string, status: number) => Object.assign(new Error(code), { code, status });

export function createDictation() {
  return {
    status: () => ({
      version: 3,
      dictation: { local: false },
      // Apps up to 2.3.1 refuse the whole answer without these two, dictation included.
      providers: { openai: { configured: false }, gemini: { configured: false } },
    }),
    /** `local_missing`: the app explains it and proposes the phone's own dictation. */
    async transcribe(_owner?: string, _request?: unknown): Promise<{ text: string }> {
      throw fail('local_missing', 422);
    },
  };
}
