const FRAME_END = '\n\n';

/**
 * Several SSE responses as one. A chunk may stop in the middle of a frame:
 * each source is passed on by whole frames only, or two of them would mix. A
 * source that failed or ended leaves the others running.
 */
export function mergeSse(sources: readonly Response[]): Response {
  const encoder = new TextEncoder();
  const readers = sources.flatMap((source) => (source.ok && source.body ? [source.body.getReader()] : []));
  if (readers.length === 0) return sources[0] ?? new Response(null, { status: 204 });
  let closed = false;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      await Promise.all(readers.map(async (reader) => {
        const decoder = new TextDecoder();
        let rest = '';
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done || closed) return;
            rest += decoder.decode(value, { stream: true });
            const end = rest.lastIndexOf(FRAME_END);
            if (end < 0) continue;
            controller.enqueue(encoder.encode(rest.slice(0, end + FRAME_END.length)));
            rest = rest.slice(end + FRAME_END.length);
          }
        } catch {
          // This source broke: the reader of the page asks for the state again anyway.
        }
      }));
      if (!closed) controller.close();
    },
    cancel() {
      closed = true;
      for (const reader of readers) void reader.cancel().catch(() => {});
    },
  });
  return new Response(body, { status: 200, headers: sources.find((source) => source.ok)!.headers });
}
