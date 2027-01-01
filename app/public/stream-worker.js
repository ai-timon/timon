// Timon's shared event stream: ONE `/api/ui/stream` for every tab of this
// browser, fanned out to them.
//
// A browser opens at most six HTTP/1.1 connections to one host, all tabs
// together, and an event stream holds its own for as long as it lives. With one
// stream per tab, a handful of windows took all six and every later request and
// page change waited for ever.
//
// The tab side is `src/lib/shared-stream.ts`. Messages in:
//   { kind: 'listen', type }    send me the events of this type
//   { kind: 'account', owner }  who the tab is signed in as, `null` for nobody
//   { kind: 'bye' }             this tab is leaving
// Messages out: { type, data, lastEventId }
//
// A browser keeps this worker while one tab holds it, older code included: a
// change of these messages takes a new worker name (`shared-stream.ts`).

const CLOSED = 2;
const clientId = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
const ports = new Set();
const wanted = new Set();
let source = null;
let account;

function forward(event) {
  const message = { type: event.type, data: event.data, lastEventId: event.lastEventId };
  for (const port of ports) port.postMessage(message);
}

function open() {
  source = new EventSource(`/api/ui/stream?client=${clientId}.g`);
  for (const type of wanted) source.addEventListener(type, forward);
}

function close() {
  if (source) source.close();
  source = null;
}

self.onconnect = (connect) => {
  const port = connect.ports[0];
  port.onmessage = ({ data }) => {
    if (data.kind === 'listen') {
      ports.add(port);
      if (!wanted.has(data.type)) {
        wanted.add(data.type);
        if (source) source.addEventListener(data.type, forward);
      }
      // The browser closes a stream for good on a refusal: the next listener reopens it.
      if (!source || source.readyState === CLOSED) open();
    } else if (data.kind === 'account') {
      // The daemon read the rights when the stream opened: another account
      // signed in here must not be served on the previous one's.
      const changed = account !== undefined && data.owner !== account;
      account = data.owner;
      if (changed && source) {
        close();
        open();
      }
    } else if (data.kind === 'bye') {
      ports.delete(port);
      if (ports.size === 0) close();
    }
  };
};
