/** Durable inbound and reply worker. Polling also recovers events missed during downtime. */
import { processInbox, processReply } from '../lib/channels/processor';
import { forwardOnce } from '../lib/channels/notifyForward';
import { channelStore } from '../lib/channels/store';
import { errorText } from '../lib/channels/error-text';

let stopped = false;
process.on('SIGTERM', () => { stopped = true; });
process.on('SIGINT', () => { stopped = true; });

async function loop(process: () => Promise<boolean>): Promise<void> {
  while (!stopped) {
    try { if (await process()) continue; }
    catch (err) { console.error(`[channels] queue unavailable; retrying: ${errorText(err)}`); }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
}

async function main(): Promise<void> {
  console.log('[channels] durable inbox and reply worker started');
  const seen = new Map<string, Set<string>>();
  let last = 0;
  const forward = async () => { if (Date.now() - last >= 5000) { last = Date.now(); await forwardOnce(seen); } return false; };
  await Promise.all([loop(() => processInbox()), loop(() => processReply()), loop(forward)]);
  channelStore().close();
}
main().catch((err: unknown) => { console.error(`[channels] worker failed: ${errorText(err)}`); process.exitCode = 1; });
