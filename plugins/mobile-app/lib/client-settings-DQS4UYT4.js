import {
  PLUGIN
} from "/api/ui/plugin-bundles/timon-remote-phone/client-chunk-QFRU574N.js";

// src/settings.tsx
import { createElement as createElement12, useCallback as useCallback4, useEffect as useEffect7, useState as useState8 } from "react";
import { actingUser, listDevices, TonePill, useMe } from "@timon/system";
import { Button as Button9, confirmAction as confirmAction5 } from "@timon/ui";

// src/api.ts
var CallError = class extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
  code;
};
function codeOf(error) {
  return error instanceof CallError ? error.code : "unreachable";
}
async function call(method, path, body) {
  const response = await fetch(`/api/ui/plugins/${PLUGIN}${path}`, {
    method,
    cache: "no-store",
    ...body === void 0 ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new CallError(typeof data?.error === "string" ? data.error : `http_${response.status}`);
  return data;
}
var PAIRING_STEPS = /* @__PURE__ */ new Set(["scan", "digits", "checked", "redeeming"]);
function isPairing(pairing) {
  return PAIRING_STEPS.has(pairing.step);
}
function every(ms, run) {
  run();
  const visible = () => {
    if (!document.hidden) run();
  };
  const timer = setInterval(visible, ms);
  document.addEventListener("visibilitychange", visible);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", visible);
  };
}

// src/connect-phone.tsx
import { createElement as createElement2, Fragment, useEffect as useEffect2, useRef as useRef2, useState as useState2 } from "react";
import { issuePairingCode, MakeReachable, pairingAddress } from "@timon/system";
import { Button as Button2, formatTime } from "@timon/ui";

// src/parts.tsx
import { createElement, useCallback, useEffect, useId, useRef, useState } from "react";
import { copyToClipboard, toast } from "@timon/system";
import { Button, Switch } from "@timon/ui";

// src/qr-code.ts
var VERSIONS = [
  { ecc: 10, blocks: 1, total: 26, align: [] },
  { ecc: 16, blocks: 1, total: 44, align: [18] },
  { ecc: 26, blocks: 1, total: 70, align: [22] },
  { ecc: 18, blocks: 2, total: 100, align: [26] },
  { ecc: 24, blocks: 2, total: 134, align: [30] },
  { ecc: 16, blocks: 4, total: 172, align: [34] },
  { ecc: 18, blocks: 4, total: 196, align: [22, 38] },
  { ecc: 22, blocks: 4, total: 242, align: [24, 42] },
  { ecc: 22, blocks: 5, total: 292, align: [26, 46] },
  { ecc: 26, blocks: 5, total: 346, align: [28, 50] }
];
var MASKS = [
  (x, y) => (x + y) % 2,
  (_x, y) => y % 2,
  (x) => x % 3,
  (x, y) => (x + y) % 3,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2,
  (x, y) => x * y % 2 + x * y % 3,
  (x, y) => (x * y % 2 + x * y % 3) % 2,
  (x, y) => ((x + y) % 2 + x * y % 3) % 2
];
function times(a, b) {
  let out = 0;
  for (let left = a, right = b; right; right >>= 1) {
    if (right & 1) out ^= left;
    left = left << 1 ^ (left & 128 ? 285 : 0);
  }
  return out;
}
function reedSolomon(data, size) {
  let generator = [1];
  for (let i = 0, root = 1; i < size; i += 1, root = times(root, 2)) {
    const shifted = [...generator, 0];
    generator = shifted.map((value, k) => value ^ (k > 0 ? times(generator[k - 1] ?? 0, root) : 0));
  }
  const rest = [...data, ...new Array(size).fill(0)];
  for (let i = 0; i < data.length; i += 1) {
    const factor = rest[i] ?? 0;
    if (factor) generator.forEach((value, k) => {
      rest[i + k] = (rest[i + k] ?? 0) ^ times(value, factor);
    });
  }
  return rest.slice(data.length);
}
function wordsOf(bytes, version, long) {
  const { ecc, blocks, total } = version;
  const room = total - ecc * blocks;
  const bits = [];
  const put = (value, count) => {
    for (let i = count - 1; i >= 0; i -= 1) bits.push(value >> i & 1);
  };
  put(4, 4);
  put(bytes.length, long ? 16 : 8);
  bytes.forEach((byte) => put(byte, 8));
  put(0, Math.min(4, room * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let pad = 236; data.length < room; pad ^= 236 ^ 17) data.push(pad);
  const short = Math.floor(room / blocks);
  const parts = [];
  for (let i = 0, at = 0; i < blocks; i += 1) {
    const size = short + (i >= blocks - room % blocks ? 1 : 0);
    parts.push(data.slice(at, at + size));
    at += size;
  }
  const checks = parts.map((part) => reedSolomon(part, ecc));
  const words = [];
  const weave = (rows, length) => {
    for (let i = 0; i < length; i += 1) for (const row of rows) {
      const word = row[i];
      if (word !== void 0) words.push(word);
    }
  };
  weave(parts, short + 1);
  weave(checks, ecc);
  return words;
}
var Grid = class {
  constructor(size) {
    this.size = size;
    this.dark = new Uint8Array(size * size);
    this.fixed = new Uint8Array(size * size);
  }
  size;
  dark;
  fixed;
  get(x, y) {
    return this.dark[y * this.size + x] ?? 0;
  }
  isFixed(x, y) {
    return this.fixed[y * this.size + x] === 1;
  }
  write(x, y, on) {
    this.dark[y * this.size + x] = on;
  }
  fix(x, y, on) {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return;
    this.write(x, y, on ? 1 : 0);
    this.fixed[y * this.size + x] = 1;
  }
  square(cx, cy, radius, dark) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) this.fix(cx + dx, cy + dy, dark(Math.max(Math.abs(dx), Math.abs(dy))));
    }
  }
  flip(mask) {
    const hides = MASKS[mask];
    if (!hides) return;
    for (let y = 0; y < this.size; y += 1) {
      for (let x = 0; x < this.size; x += 1) if (!this.isFixed(x, y) && hides(x, y) === 0) this.write(x, y, this.get(x, y) ^ 1);
    }
  }
};
function checked(value, polynomial, degree) {
  let rest = value;
  for (let i = 0; i < degree; i += 1) rest = rest << 1 ^ (rest >> degree - 1) * polynomial;
  return value << degree | rest;
}
function drawFormat(grid, mask) {
  const { size } = grid;
  const format = checked(mask, 1335, 10) ^ 21522;
  const bit = (i) => (format >> i & 1) === 1;
  for (let i = 0; i < 6; i += 1) {
    grid.fix(8, i, bit(i));
    grid.fix(5 - i, 8, bit(i + 9));
  }
  grid.fix(8, 7, bit(6));
  grid.fix(8, 8, bit(7));
  grid.fix(7, 8, bit(8));
  for (let i = 0; i < 8; i += 1) grid.fix(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i += 1) grid.fix(8, size - 15 + i, bit(i));
  grid.fix(8, size - 8, true);
}
function drawFrame(grid, number, align) {
  const { size } = grid;
  for (let i = 0; i < size; i += 1) {
    grid.fix(6, i, i % 2 === 0);
    grid.fix(i, 6, i % 2 === 0);
  }
  const marks = align.length ? [6, ...align] : [];
  const last = marks.at(-1);
  for (const x of marks) {
    for (const y of marks) {
      const corner = x === 6 && y === 6 || x === 6 && y === last || x === last && y === 6;
      if (!corner) grid.square(x, y, 2, (distance) => distance !== 1);
    }
  }
  const eye = (distance) => distance !== 2 && distance !== 4;
  grid.square(3, 3, 4, eye);
  grid.square(size - 4, 3, 4, eye);
  grid.square(3, size - 4, 4, eye);
  if (number >= 7) {
    const version = checked(number, 7973, 12);
    for (let i = 0; i < 18; i += 1) {
      const far = size - 11 + i % 3;
      const near = Math.floor(i / 3);
      const on = (version >> i & 1) === 1;
      grid.fix(far, near, on);
      grid.fix(near, far, on);
    }
  }
  drawFormat(grid, 0);
}
function drawWords(grid, words) {
  const { size } = grid;
  let at = 0;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < size; i += 1) {
      const y = (right + 1 & 2) === 0 ? size - 1 - i : i;
      for (const x of [right, right - 1]) {
        if (grid.isFixed(x, y)) continue;
        grid.write(x, y, (words[at >> 3] ?? 0) >> 7 - (at & 7) & 1);
        at += 1;
      }
    }
  }
}
function score(grid) {
  const { size } = grid;
  const EYE = [1, 0, 1, 1, 1, 0, 1];
  let penalty = 0;
  let dark = 0;
  for (let line = 0; line < size; line += 1) {
    for (const at of [(i) => grid.get(i, line), (i) => grid.get(line, i)]) {
      for (let i = 1, run = 1; i <= size; i += 1) {
        if (i < size && at(i) === at(i - 1)) run += 1;
        else {
          if (run >= 5) penalty += run - 2;
          run = 1;
        }
      }
      for (let i = 0; i + 7 <= size; i += 1) if (EYE.every((value, k) => at(i + k) === value)) penalty += 40;
    }
  }
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const on = grid.get(x, y);
      dark += on;
      if (x && y && on === grid.get(x, y - 1) && on === grid.get(x - 1, y) && on === grid.get(x - 1, y - 1)) penalty += 3;
    }
  }
  return penalty + Math.floor(Math.abs(dark / size / size - 0.5) * 20) * 10;
}
function qrCode(text) {
  const bytes = new TextEncoder().encode(text);
  const index = VERSIONS.findIndex((row, i) => bytes.length + (i >= 9 ? 3 : 2) <= row.total - row.ecc * row.blocks);
  const version = VERSIONS[index];
  if (!version) throw new Error("qr_too_long");
  const number = index + 1;
  const grid = new Grid(17 + number * 4);
  drawFrame(grid, number, version.align);
  drawWords(grid, wordsOf(bytes, version, number >= 10));
  let best = 0;
  let lowest = Infinity;
  MASKS.forEach((_, mask) => {
    drawFormat(grid, mask);
    grid.flip(mask);
    const penalty = score(grid);
    grid.flip(mask);
    if (penalty < lowest) {
      lowest = penalty;
      best = mask;
    }
  });
  drawFormat(grid, best);
  grid.flip(best);
  return grid;
}
var QUIET_ZONE = 4;
function drawQr(text) {
  const grid = qrCode(text);
  let path = "";
  for (let y = 0; y < grid.size; y += 1) {
    for (let x = 0; x < grid.size; x += 1) if (grid.get(x, y)) path += `M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z`;
  }
  return { side: grid.size + 2 * QUIET_ZONE, path };
}

// src/strings.ts
import { createTranslator } from "@timon/ui";

// locales/de.json
var de_default = {
  mobileApp: {
    switch: "Mobile App",
    lead: "Verfolge deine Agenten und antworte ihnen aus der Timon-App, auf deinem iPhone oder Android-Telefon.",
    warning: "Ein verbundenes Telefon kann deine Agenten steuern und damit auf diesem Computer handeln. Verbinde nur deine eigenen Telefone.",
    administrator: "Nur ein direkt an diesem Rechner angemeldeter Administrator kann den Zugriff einschalten oder die Verbindung ändern.",
    loading: "Wird geladen…",
    retry: "Wiederholen",
    cancel: "Abbrechen",
    allowHost: "{host} erlauben",
    lastAnswer: "Letzte Antwort des Relays: {date}.",
    status: {
      off: "Aus",
      tailscale: "An, über dein Tailscale-Netzwerk",
      waiting: "Dein Relay geht online…",
      setup: "Richte die Verbindung unten fertig ein",
      connected: "Mit dem Relay verbunden",
      stopped: "Verbindung gestoppt",
      connecting: "Verbindung zum Relay wird hergestellt…",
      unpublished: "Noch nicht in deinem Tailscale-Netzwerk veröffentlicht"
    },
    off: {
      title: "Mobile App ausschalten?",
      confirm: "Ausschalten",
      relay: "Telefone, die über das Relay laufen, erreichen diesen Computer dann nicht mehr. Sie bleiben gekoppelt und verbinden sich erneut, sobald du den Zugriff wieder einschaltest.",
      direct: "Telefone, die Timon direkt erreichen, über Tailscale oder über seine Adresse, behalten ihren Zugriff: Trenne sie einzeln, um ihn zu beenden.",
      silent: "Solange die mobile App ausgeschaltet ist, wird kein Telefon benachrichtigt."
    },
    connection: {
      title: "Verbindung",
      relay: "Relay: {host}. Die Nachrichten sind Ende-zu-Ende-verschlüsselt: Das Relay kann sie nicht lesen.",
      change: "Verbindung ändern",
      changeTitle: "Zu „{name}“ wechseln?",
      changeEffects: "Telefone, die über das aktuelle Relay gekoppelt sind, müssen einen neuen QR-Code scannen.",
      meanwhile: "„{name}“ bleibt aktiv, bis das abgeschlossen ist.",
      shared: {
        name: "Timon-Relay",
        why: "Am einfachsten: nichts zu installieren.",
        coming: "Bald verfügbar."
      },
      tailscale: {
        name: "Tailscale",
        why: "Ohne Relay, in deinem privaten Netzwerk.",
        need: "Tailscale muss auf diesem Computer und auf dem Telefon eingeschaltet sein, mit demselben Konto. Funktioniert zu Hause und unterwegs."
      },
      cloudflare: {
        name: "Mein Cloudflare",
        why: "Dein eigenes Relay, von Timon in deinem kostenlosen Konto eingerichtet."
      },
      addressTitle: "Adresse des Relays ändern?"
    },
    cloudflare: {
      step1: "Cloudflare-Schlüssel erstellen",
      open: "Cloudflare öffnen",
      how: "Ändere nichts: Geh weiter zur Zusammenfassung, erstelle das Token und kopiere es.",
      signUp: "Noch kein Konto?",
      step2: "Schlüssel einfügen",
      check: "Prüfen",
      step3: "Relay einrichten",
      account: "Im Konto {name}. Timon bewahrt den Schlüssel nicht auf.",
      accountChoose: "Cloudflare-Konto",
      install: "Mein Relay einrichten",
      installing: "Wird eingerichtet…",
      otherKey: "Anderen Schlüssel verwenden",
      waitingTitle: "Das Relay geht online…",
      waiting: "Meist dauert es 1 bis 5 Minuten. Du kannst diese Seite schließen: Der Zugriff schaltet sich von selbst ein.",
      waitingLong: "Es dauert länger als üblich. Timon versucht es von selbst weiter.",
      redo: "Relay neu einrichten"
    },
    connect: {
      start: "Telefon verbinden",
      again: "Neuen QR-Code anzeigen",
      qrLabel: "QR-Code zum Verbinden",
      copyLink: "Link kopieren",
      linkCopied: "Link kopiert",
      scan: "Öffne die Timon-App und scanne diesen QR-Code.",
      scanHint: "Das Telefon zeigt danach sechs Ziffern an, die du hier eingibst. Der QR-Code gilt einmal und läuft nach 5 Minuten ab.",
      tailscaleHint: "Dieser Code gilt einmal und läuft um {time} ab, auch wenn er ausgeblendet ist. Er genügt, um ein Telefon zu verbinden: Zeige ihn niemandem.",
      digits: "Gib die sechs Ziffern ein, die „{name}“ anzeigt.",
      wrongDigits: "Falsche Ziffern. {left, plural, one {Noch # Versuch} other {Noch # Versuche}}.",
      noDigits: "Wenn dein Telefon keine Ziffern anzeigt, brich ab: Jemand anderes hat diesen Code gescannt.",
      confirm: "Dieses Telefon verbinden",
      done: "„{name}“ ist verbunden.",
      busy: "Ein anderes Konto verbindet gerade ein Telefon. Warte einen Moment.",
      unpublished: "Timon ist noch nicht in deinem Tailscale-Netzwerk veröffentlicht. Bitte einen Administrator, das in diesem Tab zu tun.",
      hide: "Ausblenden",
      connecting: "„{name}“ wird verbunden…"
    },
    phones: {
      title: "Deine Telefone",
      empty: "Noch kein Telefon verbunden.",
      unnamed: "Telefon",
      otherAccount: "Anderes Konto",
      waiting: "Warten auf das Telefon…",
      relay: "Über das Relay · Verbunden am {date}",
      tailscale: "Über Tailscale · Zuletzt gesehen am {date}",
      direct: "Über die Adresse · Zuletzt gesehen am {date}",
      directAway: "Über die Adresse · Offline",
      number: "Nr. {code}",
      disconnect: "Trennen",
      disconnectTitle: "„{name}“ trennen?",
      disconnectEffects: "Um das Telefon wieder zu verbinden, musst du einen neuen QR-Code scannen.",
      disconnected: "„{name}“ ist getrennt",
      terminal: "Terminal-Fernzugriff",
      terminalFor: "Terminal-Fernzugriff für {name}",
      terminalOn: "Erlaubt, wenn das eingebaute Terminal von Timon verfügbar ist",
      terminalOff: "Auf diesem Telefon blockiert",
      allow: "Erlauben",
      terminalTitle: "Terminal auf „{name}“ erlauben?",
      terminalWarning: "Dieses Telefon kann dann Terminals lesen und Befehle mit den Rechten des Systemkontos ausführen, unter dem Timon läuft, auch außerhalb des Projekts.",
      directHint: "Vergleiche zuerst die Nummer mit der in den Einstellungen der App.",
      directCheck: "Die Nummer {code} muss in den Einstellungen der App auf „{name}“ stehen.",
      directLeave: "Ein über die Adresse angemeldetes Telefon meldest du in der App selbst ab, in deren Einstellungen.",
      revoked: "Zugriff entzogen",
      otherRelay: "Über ein Relay gekoppelt, das nicht verwendet wird"
    },
    notifications: {
      title: "Benachrichtigungen",
      hint: "Das Telefon meldet sich, wenn ein Agent eine Frage stellt oder mit seiner Antwort fertig ist, und zeigt nie den Text.",
      empty: "Kein Telefon ist registriert. Schalte die Benachrichtigungen in den Einstellungen der App ein.",
      device: "Telefon registriert am {date}",
      never: "Noch nichts gesendet",
      accepted: "Letzte Benachrichtigung ({when}) angenommen",
      failed: "Letzte Benachrichtigung ({when}) fehlgeschlagen. {reason}",
      test: "Testen",
      sent: "Test gesendet. Falls er nicht ankommt, prüfe, ob das Telefon Benachrichtigungen der App erlaubt.",
      named: "{name} · Registriert am {date}",
      paused: "Pausiert, solange die mobile App ausgeschaltet ist.",
      remove: "Entfernen",
      removeTitle: "Dieses Telefon nicht mehr benachrichtigen?",
      removeEffects: "Um wieder benachrichtigt zu werden, schalte die Benachrichtigungen in den Einstellungen der App aus und wieder ein."
    },
    plugins: {
      title: "Plugins auf deinem Telefon",
      hint: "Deine Auswahl gilt für alle Telefone deines Kontos.",
      empty: "Kein aktives Plugin hat eine Ansicht für das Telefon.",
      failed: "Deine Auswahl konnte nicht gelesen oder geändert werden."
    },
    repair: {
      hint: "Versuche es zuerst erneut. Ändert sich nichts, kann ein Administrator mit einer neuen Identität neu beginnen: Die über ein Relay gekoppelten Telefone müssen dann erneut verbunden werden.",
      start: "Neu beginnen",
      confirm: "Neue Identität erstellen?",
      effects: "{count, plural, =0 {Es wird kein Telefon getrennt.} one {Ein Telefon wird getrennt und muss einen neuen QR-Code scannen.} other {# Telefone werden getrennt und müssen einen neuen QR-Code scannen.}} Bei „Mein Cloudflare“ muss auch das Relay neu eingerichtet werden."
    },
    errors: {
      administrator_required: "Das kann nur ein direkt an diesem Rechner angemeldeter Administrator tun.",
      cloudflare_denied: "Timon braucht die Freigabe eines Administrators, um Cloudflare zu erreichen.",
      cloudflare_failed: "Cloudflare konnte das Relay nicht einrichten. Versuche es in ein paar Minuten erneut.",
      cloudflare_no_account: "Dieser Schlüssel öffnet kein Cloudflare-Konto. Erstelle ihn neu und lass die bereits ausgewählten Berechtigungen, wie sie sind.",
      cloudflare_subdomain: "Deine workers.dev-Adresse konnte nicht erstellt werden. Öffne in Cloudflare „Workers & Pages“, wähle eine Subdomain und versuche es dann erneut.",
      cloudflare_token: "Cloudflare hat diesen Schlüssel abgelehnt. Erstelle über „Cloudflare öffnen“ einen neuen und füge ihn vollständig ein.",
      cloudflare_unreachable: "Cloudflare ist von diesem Computer aus nicht erreichbar. Prüfe die Verbindung und versuche es dann erneut.",
      code_refused: "Timon hat es abgelehnt, den Zugriff zu erstellen.",
      expired: "Die Zeit ist abgelaufen. Zeige einen neuen QR-Code an.",
      here_required: "Verbinde ein Telefon direkt an diesem Computer: Über einen anderen Rechner oder ein verbundenes Gerät lehnt Timon es ab.",
      host_not_allowed: "Dieses Relay akzeptiert diesen Rechner nicht.",
      host_replaced: "Ein anderer Rechner verwendet dieselbe Identität: Die Verbindung wurde hier gestoppt. Schalte die mobile App auf dem anderen Rechner aus und versuche es dann erneut.",
      identity_unreadable: "Timon kann den Schlüssel, der die Identität dieses Rechners schützt, nicht mehr lesen. Nichts wurde gelöscht oder ersetzt.",
      internal: "In Timon ist etwas fehlgeschlagen. Versuche es erneut.",
      login_invalid: "Das Relay hat diesen Rechner abgelehnt.",
      not_confirmed: "Das Telefon hat die Verbindung nicht abgeschlossen: Ihm wurde der Zugriff entzogen.",
      not_connected: "Noch nicht mit dem Relay verbunden. Versuche es in ein paar Sekunden erneut.",
      pairing_busy: "Ein anderes Konto verbindet gerade ein Telefon. Warte einen Moment.",
      pairing_expired: "Die Zeit ist abgelaufen. Zeige einen neuen QR-Code an.",
      person_required: "Das kann nur eine in Timon angemeldete Person tun.",
      phone_not_found: "Dieses Telefon ist nicht mehr verbunden.",
      push_delivery_refused: "Der Benachrichtigungsdienst hat den Versand abgelehnt.",
      push_device_gone: "Dieses Telefon nimmt keine Benachrichtigungen mehr an. Schalte sie in der App wieder ein.",
      push_device_missing: "Dieses Telefon ist nicht mehr registriert. Schalte die Benachrichtigungen in der App wieder ein.",
      push_not_allowed: "Timon braucht die Freigabe eines Administrators, um den Benachrichtigungsdienst zu erreichen.",
      push_provider_unavailable: "Der Benachrichtigungsdienst antwortet nicht.",
      push_rate_limited: "Warte zehn Sekunden bis zum nächsten Test.",
      push_storage_unreadable: "Die Registrierungen der Telefone können nicht gelesen werden. Schalte die Benachrichtigungen in der App aus und wieder ein.",
      push_unavailable: "Benachrichtigungen sind nicht verfügbar.",
      refused: "Timon hat es abgelehnt, den Zugriff zu erstellen.",
      relay_denied: "Timon braucht die Freigabe eines Administrators, um dieses Relay zu erreichen.",
      relay_dns: "Timon findet die Adresse des Relays nicht. Prüfe zuerst die Verbindung dieses Computers. Bei einer ganz neuen Adresse kann es bis zu 30 Minuten dauern, bis sie gefunden wird. Timon versucht es weiter.",
      relay_missing: "Das Timon-Relay ist noch nicht verfügbar. Wähle eine andere Verbindung.",
      relay_private: "Die Adresse des Relays führt jetzt in ein privates Netzwerk, was Timon ablehnt.",
      relay_unreachable: "Das Relay antwortet nicht. Timon versucht es von selbst weiter.",
      repair_not_needed: "Die Identität dieses Rechners ist wieder lesbar.",
      request_invalid: "Diese Anfrage ist ungültig. Lade die Seite neu.",
      setup_required: "Timon konnte den Schlüssel dieses Rechners nicht in seinem Tresor speichern. Prüfe in Timon den Bereich „Geheimnisse“ und versuche es dann erneut.",
      terminal_disabled: "Prüfe, ob das eingebaute Terminal in Timon eingeschaltet ist und ob dieses Konto es öffnen darf.",
      terminal_refused: "Lass die App auf dem Telefon geöffnet. Öffne Timon auf deinem Computer mit demselben Konto und prüfe, welches Telefon du ausgewählt hast.",
      terminal_unavailable: "Das Terminal ist auf diesem Telefon nicht verfügbar. Lade die Seite neu.",
      too_many_codes: "Zu viele Codes angefordert. Warte ein paar Minuten.",
      too_many_errors: "Drei Fehlversuche: Die Anfrage wurde abgebrochen. Zeige einen neuen QR-Code an.",
      too_many_phones: "Es sind bereits zwanzig Telefone verbunden. Trenne zuerst eines.",
      unknown: "Der Vorgang ist fehlgeschlagen ({code}).",
      unreachable: "Timon antwortet nicht. Prüfe, ob es auf diesem Computer läuft."
    }
  }
};

// locales/en.json
var en_default = {
  mobileApp: {
    switch: "Mobile app",
    lead: "Follow your agents and answer them from the Timon app, on your iPhone or Android phone.",
    warning: "A connected phone can drive your agents, and so act on this computer. Connect only your own.",
    administrator: "Only an administrator signed in on this machine itself can turn access on or change the connection.",
    loading: "Loading…",
    retry: "Try again",
    cancel: "Cancel",
    allowHost: "Allow {host}",
    lastAnswer: "Last answer from the relay: {date}.",
    status: {
      off: "Off",
      tailscale: "On, over your Tailscale network",
      waiting: "Bringing your relay online…",
      setup: "Finish the connection below",
      connected: "Connected to the relay",
      stopped: "Connection stopped",
      connecting: "Connecting to the relay…",
      unpublished: "Not published on your Tailscale network yet"
    },
    off: {
      title: "Turn the mobile app off?",
      confirm: "Turn off",
      relay: "Phones that go through the relay can no longer reach this computer. They stay paired and come back when you turn access on again.",
      direct: "Phones that reach Timon directly, over Tailscale or by its address, keep their access: disconnect them one by one to cut it.",
      silent: "No phone is notified any more while it is off."
    },
    connection: {
      title: "Connection",
      relay: "Relay: {host}. Messages cross it encrypted end to end: it cannot read them.",
      change: "Change connection",
      changeTitle: "Switch to “{name}”?",
      changeEffects: "Phones paired through the current relay will need to scan a new QR code.",
      meanwhile: "“{name}” stays in use until this is finished.",
      shared: {
        name: "Timon relay",
        why: "The simplest: nothing to install.",
        coming: "Coming soon."
      },
      tailscale: {
        name: "Tailscale",
        why: "No relay, on your private network.",
        need: "Tailscale must be on, on this computer and on the phone, with the same account. Works at home and away."
      },
      cloudflare: {
        name: "My Cloudflare",
        why: "Your own relay, set up by Timon on your free account."
      },
      addressTitle: "Change the relay address?"
    },
    cloudflare: {
      step1: "Create a Cloudflare key",
      open: "Open Cloudflare",
      how: "Change nothing: “Continue to summary”, “Create Token”, then “Copy”.",
      signUp: "No account yet?",
      step2: "Paste the key",
      check: "Check",
      step3: "Set up the relay",
      account: "On the {name} account. Timon does not keep the key.",
      accountChoose: "Cloudflare account",
      install: "Set up my relay",
      installing: "Setting up…",
      otherKey: "Use another key",
      waitingTitle: "Bringing the relay online…",
      waiting: "Usually 1 to 5 minutes. You can close this page: access turns on by itself.",
      waitingLong: "This is taking longer than usual. Timon keeps trying on its own.",
      redo: "Set up the relay again"
    },
    connect: {
      start: "Connect a phone",
      again: "Show a new QR code",
      qrLabel: "Connection QR code",
      copyLink: "Copy the link",
      linkCopied: "Link copied",
      scan: "In the Timon app, tap “Scan the QR code”.",
      scanHint: "The phone then shows six digits to type here. This code works once and expires after 5 minutes.",
      tailscaleHint: "This code works once and expires at {time}, even hidden. It is enough to connect a phone: show it to nobody.",
      digits: "Type the six digits shown on “{name}”.",
      wrongDigits: "Wrong digits. {left, plural, one {# attempt left} other {# attempts left}}.",
      noDigits: "If your phone shows no digits, cancel: someone else scanned this code.",
      confirm: "Connect this phone",
      done: "“{name}” is connected.",
      busy: "Another account is connecting a phone. Wait a moment.",
      unpublished: "Timon is not published on your Tailscale network yet. Ask an administrator to do it from this tab.",
      hide: "Hide",
      connecting: "Connecting “{name}”…"
    },
    phones: {
      title: "Your phones",
      empty: "No phone connected yet.",
      unnamed: "Phone",
      otherAccount: "Another account",
      waiting: "Waiting for the phone…",
      relay: "Through the relay · Connected on {date}",
      tailscale: "Over Tailscale · Last seen {date}",
      direct: "By address · Last seen {date}",
      directAway: "By address · Offline",
      number: "No. {code}",
      disconnect: "Disconnect",
      disconnectTitle: "Disconnect “{name}”?",
      disconnectEffects: "To connect it again, you will need to scan a new QR code.",
      disconnected: "“{name}” is disconnected",
      terminal: "Remote terminal",
      terminalFor: "Remote terminal for {name}",
      terminalOn: "Allowed, when Timon's web terminal is available",
      terminalOff: "Blocked on this phone",
      allow: "Allow",
      terminalTitle: "Allow the terminal on “{name}”?",
      terminalWarning: "This phone will be able to read terminals and run commands with the rights of the system account that runs Timon, even outside the project.",
      directHint: "First compare the number with the one in the app's settings.",
      directCheck: "The number {code} must appear in the app's settings on “{name}”.",
      directLeave: "A phone signed in by address leaves from the app, with “Sign out” in its settings.",
      revoked: "Access removed",
      otherRelay: "Paired through a relay that is not in use"
    },
    notifications: {
      title: "Notifications",
      hint: "The phone tells you when an agent asks a question or finishes its reply, and never shows the text.",
      empty: "No phone is registered. Turn on the alerts in the app's settings.",
      device: "Phone registered on {date}",
      never: "Nothing sent yet",
      accepted: "Last one accepted {when}",
      failed: "The last one failed, {when}. {reason}",
      test: "Test",
      sent: "Test sent. If it does not arrive, check that the phone allows the app's notifications.",
      named: "{name} · Registered on {date}",
      paused: "Paused while the mobile app is off.",
      remove: "Remove",
      removeTitle: "Stop notifying this phone?",
      removeEffects: "To be notified again, turn the alerts off, then on again in the app's settings."
    },
    plugins: {
      title: "Plugins on your phone",
      hint: "Your choice applies to all the phones of your account.",
      empty: "No active plugin has a mobile view.",
      failed: "Your choices could not be read or changed."
    },
    repair: {
      hint: "Try again first. If nothing changes, an administrator can start over with a new identity: the phones paired through a relay will have to be connected again.",
      start: "Start over",
      confirm: "Create a new identity?",
      effects: "{count, plural, =0 {No phone will be disconnected.} one {One phone will be disconnected and will need to scan a new QR code.} other {# phones will be disconnected and will need to scan a new QR code.}} With My Cloudflare, the relay must be set up again too."
    },
    errors: {
      administrator_required: "Only an administrator signed in on this machine itself can do this.",
      cloudflare_denied: "Timon needs an administrator's consent to reach Cloudflare.",
      cloudflare_failed: "Cloudflare could not set up the relay. Try again in a few minutes.",
      cloudflare_no_account: "This key opens no Cloudflare account. Create it again and keep the permissions already selected.",
      cloudflare_subdomain: "Your workers.dev address could not be created. Open Workers & Pages in Cloudflare, choose a subdomain, then try again.",
      cloudflare_token: "Cloudflare refused this key. Create a new one with “Open Cloudflare”, then paste all of it.",
      cloudflare_unreachable: "Cloudflare cannot be reached from this computer. Check the connection, then try again.",
      code_refused: "Timon refused to create the access.",
      expired: "Time is up. Show a new QR code.",
      here_required: "Connect a phone from this computer itself: Timon refuses it through another machine or a connected device.",
      host_not_allowed: "This relay does not accept this machine.",
      host_replaced: "Another machine is using the same identity: the connection stopped here. Turn the mobile app off on the other machine, then try again.",
      identity_unreadable: "Timon can no longer read the key that protects this machine's identity. Nothing was erased or replaced.",
      internal: "Something failed in Timon. Try again.",
      login_invalid: "The relay refused this machine.",
      not_confirmed: "The phone did not finish connecting: its access was removed.",
      not_connected: "Not connected to the relay yet. Try again in a few seconds.",
      pairing_busy: "Another account is connecting a phone. Wait a moment.",
      pairing_expired: "Time is up. Show a new QR code.",
      person_required: "Only a person signed in to Timon can do this.",
      phone_not_found: "This phone is no longer connected.",
      push_delivery_refused: "The notification service refused to send it.",
      push_device_gone: "This phone no longer accepts notifications. Turn the alerts on again in the app.",
      push_device_missing: "This phone is no longer registered. Turn the alerts on again in the app.",
      push_not_allowed: "Timon needs an administrator's consent to reach the notification service.",
      push_provider_unavailable: "The notification service is not answering.",
      push_rate_limited: "Wait ten seconds before another test.",
      push_storage_unreadable: "The phones' registrations cannot be read. In the app, turn the alerts off, then on again.",
      push_unavailable: "Notifications are unavailable.",
      refused: "Timon refused to create the access.",
      relay_denied: "Timon needs an administrator's consent to reach this relay.",
      relay_dns: "Timon cannot find the relay address. Check this computer's connection first. A brand-new address can take up to 30 minutes to appear. Timon keeps trying.",
      relay_missing: "The Timon relay is not available yet. Choose another connection.",
      relay_private: "The relay's address now leads to a private network, which Timon refuses.",
      relay_unreachable: "The relay is not answering. Timon keeps trying on its own.",
      repair_not_needed: "This machine's identity can be read again.",
      request_invalid: "This request is not valid. Refresh the page.",
      setup_required: "Timon could not keep this machine's key in its vault. Check Timon's Secrets, then try again.",
      terminal_disabled: "Make sure the web terminal is enabled in Timon and this account can open it.",
      terminal_refused: "Keep the app open on the phone. On your computer, open Timon with the same account and check which phone you selected.",
      terminal_unavailable: "The terminal is unavailable on this phone. Refresh the page.",
      too_many_codes: "Too many codes requested. Wait a few minutes.",
      too_many_errors: "Three wrong attempts: request cancelled. Show a new QR code.",
      too_many_phones: "Twenty phones are already connected. Disconnect one first.",
      unknown: "The operation failed ({code}).",
      unreachable: "Timon is not answering. Check that it runs on this computer."
    }
  }
};

// locales/es.json
var es_default = {
  mobileApp: {
    switch: "App móvil",
    lead: "Sigue a tus agentes y respóndeles desde la app de Timon, en tu iPhone o en tu teléfono Android.",
    warning: "Un teléfono conectado puede dirigir a tus agentes y, por tanto, actuar en este equipo. Conecta solo los tuyos.",
    administrator: "Solo un administrador con la sesión iniciada directamente en este equipo puede activar el acceso o cambiar la conexión.",
    loading: "Cargando…",
    retry: "Reintentar",
    cancel: "Cancelar",
    allowHost: "Permitir {host}",
    lastAnswer: "Última respuesta del relé: {date}.",
    status: {
      off: "Desactivada",
      tailscale: "Activada, a través de tu red Tailscale",
      waiting: "Poniendo en línea tu relé…",
      setup: "Termina la conexión más abajo",
      connected: "Conectado al relé",
      stopped: "Conexión detenida",
      connecting: "Conectando con el relé…",
      unpublished: "Aún sin publicar en tu red Tailscale"
    },
    off: {
      title: "¿Desactivar la app móvil?",
      confirm: "Desactivar",
      relay: "Los teléfonos que pasan por el relé ya no podrán acceder a este equipo. Siguen emparejados y volverán a funcionar cuando reactives el acceso.",
      direct: "Los teléfonos que acceden a Timon directamente, por Tailscale o por su dirección, conservan el acceso: desconéctalos uno a uno para cortarlo.",
      silent: "Mientras esté desactivada, ningún teléfono recibirá notificaciones."
    },
    connection: {
      title: "Conexión",
      relay: "Relé: {host}. Los mensajes pasan por él cifrados de extremo a extremo: el relé no puede leerlos.",
      change: "Cambiar de conexión",
      changeTitle: "¿Cambiar a «{name}»?",
      changeEffects: "Los teléfonos emparejados a través del relé actual tendrán que escanear un nuevo código QR.",
      meanwhile: "«{name}» sigue en uso hasta que esto termine.",
      shared: {
        name: "Relé de Timon",
        why: "Lo más sencillo: nada que instalar.",
        coming: "Próximamente."
      },
      tailscale: {
        name: "Tailscale",
        why: "Sin relé, en tu red privada.",
        need: "Tailscale debe estar activo en este equipo y en el teléfono, con la misma cuenta. Funciona en casa y fuera de ella."
      },
      cloudflare: {
        name: "Mi Cloudflare",
        why: "Tu propio relé, que Timon instala en tu cuenta gratuita."
      },
      addressTitle: "¿Cambiar la dirección del relé?"
    },
    cloudflare: {
      step1: "Crea una clave de Cloudflare",
      open: "Abrir Cloudflare",
      how: "No cambies nada: ve al resumen, crea el token y cópialo.",
      signUp: "¿Aún no tienes cuenta?",
      step2: "Pega la clave",
      check: "Comprobar",
      step3: "Instala el relé",
      account: "En la cuenta {name}. Timon no guarda la clave.",
      accountChoose: "Cuenta de Cloudflare",
      install: "Instalar mi relé",
      installing: "Instalando…",
      otherKey: "Usar otra clave",
      waitingTitle: "Poniendo en línea el relé…",
      waiting: "Suele tardar entre 1 y 5 minutos. Puedes cerrar esta página: el acceso se activará solo.",
      waitingLong: "Está tardando más de lo habitual. Timon sigue intentándolo por su cuenta.",
      redo: "Volver a instalar el relé"
    },
    connect: {
      start: "Conectar un teléfono",
      again: "Mostrar un nuevo código QR",
      qrLabel: "Código QR de conexión",
      copyLink: "Copiar el enlace",
      linkCopied: "Enlace copiado",
      scan: "Abre la app de Timon y escanea este código QR.",
      scanHint: "El teléfono mostrará entonces seis dígitos que debes escribir aquí. El código QR sirve una sola vez y caduca a los 5 minutos.",
      tailscaleHint: "Este código sirve una sola vez y caduca a las {time}, aunque lo ocultes. Basta para conectar un teléfono: no se lo enseñes a nadie.",
      digits: "Escribe los seis dígitos que aparecen en «{name}».",
      wrongDigits: "Dígitos incorrectos. {left, plural, one {Queda # intento} other {Quedan # intentos}}.",
      noDigits: "Si tu teléfono no muestra ningún dígito, cancela: otra persona ha escaneado este código.",
      confirm: "Conectar este teléfono",
      done: "«{name}» está conectado.",
      busy: "Otra cuenta está conectando un teléfono. Espera un momento.",
      unpublished: "Timon aún no está publicado en tu red Tailscale. Pide a un administrador que lo haga desde esta pestaña.",
      hide: "Ocultar",
      connecting: "Conectando «{name}»…"
    },
    phones: {
      title: "Tus teléfonos",
      empty: "Aún no hay teléfonos conectados.",
      unnamed: "Teléfono",
      otherAccount: "Otra cuenta",
      waiting: "Esperando al teléfono…",
      relay: "Por el relé · Conectado el {date}",
      tailscale: "Por Tailscale · Última actividad {date}",
      direct: "Por dirección · Última actividad {date}",
      directAway: "Por dirección · Sin conexión",
      number: "N.º {code}",
      disconnect: "Desconectar",
      disconnectTitle: "¿Desconectar «{name}»?",
      disconnectEffects: "Para volver a conectarlo, tendrás que escanear un nuevo código QR.",
      disconnected: "«{name}» está desconectado",
      terminal: "Terminal remoto",
      terminalFor: "Terminal remoto para {name}",
      terminalOn: "Permitido, si el terminal integrado de Timon está disponible",
      terminalOff: "Bloqueado en este teléfono",
      allow: "Permitir",
      terminalTitle: "¿Permitir el terminal en «{name}»?",
      terminalWarning: "Este teléfono podrá leer los terminales y ejecutar comandos con los permisos de la cuenta del sistema que ejecuta Timon, incluso fuera del proyecto.",
      directHint: "Compara primero el número con el que aparece en la configuración de la app.",
      directCheck: "El número {code} debe aparecer en la configuración de la app en «{name}».",
      directLeave: "Un teléfono conectado por dirección se retira desde la propia app: cierra la sesión en su configuración.",
      revoked: "Acceso retirado",
      otherRelay: "Emparejado a través de un relé que no está en uso"
    },
    notifications: {
      title: "Notificaciones",
      hint: "El teléfono te avisa cuando un agente hace una pregunta o termina su respuesta, sin mostrar nunca el texto.",
      empty: "No hay ningún teléfono registrado. Activa las alertas en la configuración de la app.",
      device: "Teléfono registrado el {date}",
      never: "Aún sin envíos",
      accepted: "Último envío aceptado {when}",
      failed: "El último envío falló {when}. {reason}",
      test: "Probar",
      sent: "Prueba enviada. Si no llega, comprueba que el teléfono permita las notificaciones de la app.",
      named: "{name} · Registrado el {date}",
      paused: "En pausa mientras la app móvil esté desactivada.",
      remove: "Quitar",
      removeTitle: "¿Dejar de enviar notificaciones a este teléfono?",
      removeEffects: "Para volver a recibir notificaciones, desactiva las alertas y actívalas de nuevo en la configuración de la app."
    },
    plugins: {
      title: "Plugins en tu teléfono",
      hint: "Tu elección se aplica a todos los teléfonos de tu cuenta.",
      empty: "Ningún plugin activo tiene una vista para el teléfono.",
      failed: "No se pudo leer o cambiar tu elección."
    },
    repair: {
      hint: "Primero, vuelve a intentarlo. Si nada cambia, un administrador puede empezar de cero con una nueva identidad: habrá que volver a conectar los teléfonos emparejados a través de un relé.",
      start: "Empezar de cero",
      confirm: "¿Crear una nueva identidad?",
      effects: "{count, plural, =0 {No se desconectará ningún teléfono.} one {Se desconectará un teléfono, que tendrá que escanear un nuevo código QR.} other {Se desconectarán # teléfonos, que tendrán que escanear un nuevo código QR.}} Con «Mi Cloudflare», también habrá que volver a instalar el relé."
    },
    errors: {
      administrator_required: "Solo un administrador con la sesión iniciada directamente en este equipo puede hacer esto.",
      cloudflare_denied: "Timon necesita la autorización de un administrador para acceder a Cloudflare.",
      cloudflare_failed: "Cloudflare no pudo instalar el relé. Vuelve a intentarlo en unos minutos.",
      cloudflare_no_account: "Esta clave no da acceso a ninguna cuenta de Cloudflare. Créala de nuevo y conserva los permisos ya seleccionados.",
      cloudflare_subdomain: "No se pudo crear tu dirección workers.dev. Abre Workers & Pages en Cloudflare, elige un subdominio y vuelve a intentarlo.",
      cloudflare_token: "Cloudflare rechazó esta clave. Crea una nueva con «Abrir Cloudflare» y pégala entera.",
      cloudflare_unreachable: "No se puede acceder a Cloudflare desde este equipo. Comprueba la conexión y vuelve a intentarlo.",
      code_refused: "Timon se negó a crear el acceso.",
      expired: "Se acabó el tiempo. Muestra un nuevo código QR.",
      here_required: "Conecta el teléfono desde este mismo equipo: Timon no lo permite a través de otro equipo ni de un dispositivo conectado.",
      host_not_allowed: "Este relé no acepta este equipo.",
      host_replaced: "Otro equipo está usando la misma identidad: la conexión se ha detenido aquí. Desactiva la app móvil en el otro equipo y vuelve a intentarlo.",
      identity_unreadable: "Timon ya no puede leer la clave que protege la identidad de este equipo. No se ha borrado ni reemplazado nada.",
      internal: "Algo ha fallado en Timon. Vuelve a intentarlo.",
      login_invalid: "El relé rechazó este equipo.",
      not_confirmed: "El teléfono no terminó de conectarse: se le ha retirado el acceso.",
      not_connected: "Aún no hay conexión con el relé. Vuelve a intentarlo en unos segundos.",
      pairing_busy: "Otra cuenta está conectando un teléfono. Espera un momento.",
      pairing_expired: "Se acabó el tiempo. Muestra un nuevo código QR.",
      person_required: "Solo una persona que haya iniciado sesión en Timon puede hacer esto.",
      phone_not_found: "Este teléfono ya no está conectado.",
      push_delivery_refused: "El servicio de notificaciones rechazó el envío.",
      push_device_gone: "Este teléfono ya no acepta notificaciones. Vuelve a activar las alertas en la app.",
      push_device_missing: "Este teléfono ya no está registrado. Vuelve a activar las alertas en la app.",
      push_not_allowed: "Timon necesita la autorización de un administrador para acceder al servicio de notificaciones.",
      push_provider_unavailable: "El servicio de notificaciones no responde.",
      push_rate_limited: "Espera diez segundos antes de hacer otra prueba.",
      push_storage_unreadable: "No se pueden leer los registros de los teléfonos. En la app, desactiva las alertas y actívalas de nuevo.",
      push_unavailable: "Las notificaciones no están disponibles.",
      refused: "Timon se negó a crear el acceso.",
      relay_denied: "Timon necesita la autorización de un administrador para acceder a este relé.",
      relay_dns: "Timon no encuentra la dirección del relé. Comprueba primero la conexión de este equipo. Una dirección recién creada puede tardar hasta 30 minutos en aparecer. Timon sigue intentándolo.",
      relay_missing: "El relé de Timon aún no está disponible. Elige otra conexión.",
      relay_private: "La dirección del relé lleva ahora a una red privada, y Timon la rechaza.",
      relay_unreachable: "El relé no responde. Timon sigue intentándolo por su cuenta.",
      repair_not_needed: "La identidad de este equipo se puede leer de nuevo.",
      request_invalid: "Esta solicitud no es válida. Recarga la página.",
      setup_required: "Timon no pudo guardar la clave de este equipo en su almacén de secretos. Revisa la sección Secretos de Timon y vuelve a intentarlo.",
      terminal_disabled: "Comprueba que el terminal integrado esté activado en Timon y que esta cuenta pueda abrirlo.",
      terminal_refused: "Mantén la app abierta en el teléfono. En tu equipo, abre Timon con la misma cuenta y comprueba qué teléfono has elegido.",
      terminal_unavailable: "El terminal no está disponible en este teléfono. Recarga la página.",
      too_many_codes: "Se han pedido demasiados códigos. Espera unos minutos.",
      too_many_errors: "Tres intentos fallidos: solicitud cancelada. Muestra un nuevo código QR.",
      too_many_phones: "Ya hay veinte teléfonos conectados. Desconecta uno primero.",
      unknown: "La operación falló ({code}).",
      unreachable: "Timon no responde. Comprueba que esté en marcha en este equipo."
    }
  }
};

// locales/fr.json
var fr_default = {
  mobileApp: {
    switch: "App mobile",
    lead: "Suivez vos agents et répondez-leur depuis l'app Timon, sur votre iPhone ou votre téléphone Android.",
    warning: "Un téléphone connecté peut piloter vos agents, donc agir sur cet ordinateur. Ne connectez que les vôtres.",
    administrator: "Seul un administrateur connecté directement à cette machine peut activer l'accès ou changer la connexion.",
    loading: "Chargement…",
    retry: "Réessayer",
    cancel: "Annuler",
    allowHost: "Autoriser {host}",
    lastAnswer: "Dernière réponse du relais : {date}.",
    status: {
      off: "Désactivée",
      tailscale: "Activée, par votre réseau Tailscale",
      waiting: "Mise en ligne de votre relais…",
      setup: "Terminez la connexion ci-dessous",
      connected: "Connecté au relais",
      stopped: "Connexion arrêtée",
      connecting: "Connexion au relais…",
      unpublished: "Pas encore publié sur votre réseau Tailscale"
    },
    off: {
      title: "Désactiver l'app mobile ?",
      confirm: "Désactiver",
      relay: "Les téléphones qui passent par le relais ne pourront plus joindre cet ordinateur. Ils restent appairés et reviendront si vous réactivez l'accès.",
      direct: "Les téléphones qui joignent Timon directement, par Tailscale ou par son adresse, gardent leur accès : déconnectez-les un par un pour le couper.",
      silent: "Aucun téléphone n'est plus prévenu tant qu'elle est désactivée."
    },
    connection: {
      title: "Connexion",
      relay: "Relais : {host}. Les messages y passent chiffrés de bout en bout : il ne peut pas les lire.",
      change: "Changer de connexion",
      changeTitle: "Passer à « {name} » ?",
      changeEffects: "Les téléphones appairés par le relais actuel devront scanner un nouveau QR code.",
      meanwhile: "« {name} » reste utilisé tant que ce n’est pas terminé.",
      shared: {
        name: "Relais Timon",
        why: "Le plus simple : rien à installer.",
        coming: "Bientôt disponible."
      },
      tailscale: {
        name: "Tailscale",
        why: "Sans relais, sur votre réseau privé.",
        need: "Tailscale doit être actif sur cet ordinateur et sur le téléphone, avec le même compte. Fonctionne à la maison comme dehors."
      },
      cloudflare: {
        name: "Mon Cloudflare",
        why: "Votre propre relais, que Timon installe sur votre compte gratuit."
      },
      addressTitle: "Changer l'adresse du relais ?"
    },
    cloudflare: {
      step1: "Créez une clé Cloudflare",
      open: "Ouvrir Cloudflare",
      how: "Ne changez rien : « Continuer vers le résumé », « Créer un jeton », puis « Copier ».",
      signUp: "Pas encore de compte ?",
      step2: "Collez la clé",
      check: "Vérifier",
      step3: "Installez le relais",
      account: "Sur le compte {name}. Timon ne garde pas la clé.",
      accountChoose: "Compte Cloudflare",
      install: "Installer mon relais",
      installing: "Installation…",
      otherKey: "Utiliser une autre clé",
      waitingTitle: "Mise en ligne du relais…",
      waiting: "En général 1 à 5 minutes. Vous pouvez fermer cette page : l'accès s'activera tout seul.",
      waitingLong: "C'est plus long que d'habitude. Timon continue d'essayer tout seul.",
      redo: "Réinstaller le relais"
    },
    connect: {
      start: "Connecter un téléphone",
      again: "Afficher un nouveau QR code",
      qrLabel: "QR code de connexion",
      copyLink: "Copier le lien",
      linkCopied: "Lien copié",
      scan: "Dans l'app Timon, touchez « Scanner le QR code ».",
      scanHint: "Le téléphone affichera ensuite six chiffres, à taper ici. Ce code sert une fois et expire au bout de 5 minutes.",
      tailscaleHint: "Ce code sert une fois et expire à {time}, même masqué. Il suffit à connecter un téléphone : ne le montrez à personne.",
      digits: "Tapez les six chiffres affichés sur « {name} ».",
      wrongDigits: "Chiffres incorrects. {left, plural, one {# essai restant} other {# essais restants}}.",
      noDigits: "Si votre téléphone n'affiche aucun chiffre, annulez : quelqu'un d'autre a scanné ce code.",
      confirm: "Connecter ce téléphone",
      done: "« {name} » est connecté.",
      busy: "Un autre compte connecte un téléphone. Patientez un instant.",
      unpublished: "Timon n'est pas encore publié sur votre réseau Tailscale. Demandez à un administrateur de le faire depuis cet onglet.",
      hide: "Masquer",
      connecting: "Connexion de « {name} »…"
    },
    phones: {
      title: "Vos téléphones",
      empty: "Aucun téléphone connecté pour l'instant.",
      unnamed: "Téléphone",
      otherAccount: "Autre compte",
      waiting: "En attente du téléphone…",
      relay: "Par le relais · Connecté le {date}",
      tailscale: "Par Tailscale · Vu le {date}",
      direct: "Par adresse · Vu le {date}",
      directAway: "Par adresse · Hors ligne",
      number: "Nº {code}",
      disconnect: "Déconnecter",
      disconnectTitle: "Déconnecter « {name} » ?",
      disconnectEffects: "Pour le reconnecter, il faudra scanner un nouveau QR code.",
      disconnected: "« {name} » est déconnecté",
      terminal: "Terminal à distance",
      terminalFor: "Terminal à distance pour {name}",
      terminalOn: "Autorisé, si le terminal web de Timon est disponible",
      terminalOff: "Bloqué sur ce téléphone",
      allow: "Autoriser",
      terminalTitle: "Autoriser le terminal sur « {name} » ?",
      terminalWarning: "Ce téléphone pourra lire les terminaux et exécuter des commandes avec les droits du compte système de Timon, même en dehors du projet.",
      directHint: "Comparez d'abord le numéro avec celui des réglages de l'app.",
      directCheck: "Le numéro {code} doit apparaître dans les réglages de l'app sur « {name} ».",
      directLeave: "Un téléphone connecté par adresse se retire depuis l'app, avec « Se déconnecter » dans ses réglages.",
      revoked: "Accès retiré",
      otherRelay: "Appairé par un relais qui n'est pas utilisé"
    },
    notifications: {
      title: "Notifications",
      hint: "Le téléphone prévient quand un agent pose une question ou termine sa réponse, sans jamais montrer le texte.",
      empty: "Aucun téléphone n'est inscrit. Activez les alertes dans les réglages de l'app.",
      device: "Téléphone inscrit le {date}",
      never: "Aucun envoi pour l'instant",
      accepted: "Dernier envoi accepté {when}",
      failed: "Dernier envoi en échec, {when}. {reason}",
      test: "Tester",
      sent: "Essai envoyé. S'il n'arrive pas, vérifiez que le téléphone autorise les notifications de l'app.",
      named: "{name} · Inscrit le {date}",
      paused: "En pause tant que l'app mobile est désactivée.",
      remove: "Retirer",
      removeTitle: "Ne plus prévenir ce téléphone ?",
      removeEffects: "Pour être prévenu à nouveau, désactivez puis réactivez les alertes dans les réglages de l'app."
    },
    plugins: {
      title: "Plugins sur votre téléphone",
      hint: "Votre choix vaut pour tous les téléphones de votre compte.",
      empty: "Aucun plugin actif ne propose de vue pour le téléphone.",
      failed: "Impossible de lire ou de modifier vos choix."
    },
    repair: {
      hint: "Réessayez d'abord. Si rien ne change, un administrateur peut repartir avec une nouvelle identité : il faudra reconnecter les téléphones appairés par un relais.",
      start: "Repartir à zéro",
      confirm: "Créer une nouvelle identité ?",
      effects: "{count, plural, =0 {Aucun téléphone ne sera déconnecté.} one {Un téléphone sera déconnecté et devra scanner un nouveau QR code.} other {# téléphones seront déconnectés et devront scanner un nouveau QR code.}} Avec Mon Cloudflare, il faudra aussi réinstaller le relais."
    },
    errors: {
      administrator_required: "Seul un administrateur connecté directement à cette machine peut faire cela.",
      cloudflare_denied: "Timon a besoin de l'accord d'un administrateur pour joindre Cloudflare.",
      cloudflare_failed: "Cloudflare n'a pas pu installer le relais. Réessayez dans quelques minutes.",
      cloudflare_no_account: "Cette clé n'ouvre aucun compte Cloudflare. Recréez-la en gardant les droits déjà cochés.",
      cloudflare_subdomain: "Impossible de créer votre adresse workers.dev. Ouvrez Workers & Pages dans Cloudflare, choisissez un sous-domaine, puis réessayez.",
      cloudflare_token: "Cloudflare refuse cette clé. Créez-en une nouvelle avec le bouton « Ouvrir Cloudflare », puis collez-la en entier.",
      cloudflare_unreachable: "Cloudflare est injoignable depuis cet ordinateur. Vérifiez la connexion, puis réessayez.",
      code_refused: "Timon a refusé de créer l'accès.",
      expired: "Le délai est dépassé. Affichez un nouveau QR code.",
      here_required: "Connectez un téléphone depuis cet ordinateur lui-même : Timon le refuse par une autre machine ou un appareil connecté.",
      host_not_allowed: "Ce relais n'accepte pas cette machine.",
      host_replaced: "Une autre machine utilise la même identité : la connexion s'est arrêtée ici. Désactivez l'app mobile sur l'autre machine, puis réessayez.",
      identity_unreadable: "Timon ne peut plus lire la clé qui protège l'identité de cette machine. Rien n'a été effacé ni remplacé.",
      internal: "Un problème est survenu dans Timon. Réessayez.",
      login_invalid: "Le relais a refusé cette machine.",
      not_confirmed: "Le téléphone n'a pas terminé la connexion : son accès a été retiré.",
      not_connected: "Pas encore connecté au relais. Réessayez dans quelques secondes.",
      pairing_busy: "Un autre compte connecte un téléphone. Patientez un instant.",
      pairing_expired: "Le délai est dépassé. Affichez un nouveau QR code.",
      person_required: "Seule une personne connectée à Timon peut faire cela.",
      phone_not_found: "Ce téléphone n'est plus connecté.",
      push_delivery_refused: "Le service de notification a refusé l'envoi.",
      push_device_gone: "Ce téléphone n'accepte plus les notifications. Réactivez les alertes dans l'app.",
      push_device_missing: "Ce téléphone n'est plus inscrit. Réactivez les alertes dans l'app.",
      push_not_allowed: "Timon a besoin de l'accord d'un administrateur pour joindre le service de notification.",
      push_provider_unavailable: "Le service de notification ne répond pas.",
      push_rate_limited: "Attendez dix secondes avant un nouvel essai.",
      push_storage_unreadable: "Les inscriptions des téléphones sont illisibles. Dans l'app, désactivez puis réactivez les alertes.",
      push_unavailable: "Les notifications sont indisponibles.",
      refused: "Timon a refusé de créer l'accès.",
      relay_denied: "Timon a besoin de l'accord d'un administrateur pour joindre ce relais.",
      relay_dns: "Timon ne trouve pas l'adresse du relais. Vérifiez d'abord la connexion de cet ordinateur. Une nouvelle adresse peut mettre jusqu'à 30 minutes à apparaître. Timon réessaie automatiquement.",
      relay_missing: "Le relais Timon n'est pas encore disponible. Choisissez une autre connexion.",
      relay_private: "L’adresse du relais mène maintenant à un réseau privé, ce que Timon refuse.",
      relay_unreachable: "Le relais ne répond pas. Timon réessaie tout seul.",
      repair_not_needed: "L'identité de cette machine est de nouveau lisible.",
      request_invalid: "Cette demande n'est pas valide. Actualisez la page.",
      setup_required: "Timon n'a pas pu enregistrer la clé de cette machine dans son coffre. Vérifiez les Secrets de Timon, puis réessayez.",
      terminal_disabled: "Vérifiez que le terminal web est activé dans Timon et que ce compte peut l'ouvrir.",
      terminal_refused: "Gardez l'app ouverte sur le téléphone. Sur l'ordinateur, ouvrez Timon avec le même compte et vérifiez le téléphone choisi.",
      terminal_unavailable: "Le terminal de ce téléphone est indisponible. Actualisez la page.",
      too_many_codes: "Trop de codes demandés. Patientez quelques minutes.",
      too_many_errors: "Trois erreurs : demande annulée. Affichez un nouveau QR code.",
      too_many_phones: "Vingt téléphones sont déjà connectés. Déconnectez-en un d'abord.",
      unknown: "Échec de l'opération ({code}).",
      unreachable: "Timon ne répond pas. Vérifiez qu'il tourne sur cet ordinateur."
    }
  }
};

// locales/it.json
var it_default = {
  mobileApp: {
    switch: "App mobile",
    lead: "Segui i tuoi agenti e rispondi loro dall’app di Timon, sul tuo iPhone o telefono Android.",
    warning: "Un telefono collegato può comandare i tuoi agenti e quindi agire su questo computer. Collega solo i tuoi.",
    administrator: "Solo un amministratore connesso direttamente su questo computer può attivare l’accesso o cambiare la connessione.",
    loading: "Caricamento…",
    retry: "Riprova",
    cancel: "Annulla",
    allowHost: "Consenti {host}",
    lastAnswer: "Ultima risposta del relay: {date}.",
    status: {
      off: "Disattivata",
      tailscale: "Attiva, tramite la tua rete Tailscale",
      waiting: "Il tuo relay sta andando online…",
      setup: "Completa la connessione qui sotto",
      connected: "Connesso al relay",
      stopped: "Connessione interrotta",
      connecting: "Connessione al relay…",
      unpublished: "Non ancora pubblicato sulla tua rete Tailscale"
    },
    off: {
      title: "Disattivare l’app mobile?",
      confirm: "Disattiva",
      relay: "I telefoni che passano dal relay non potranno più raggiungere questo computer. Restano abbinati e torneranno a funzionare quando riattiverai l’accesso.",
      direct: "I telefoni che raggiungono Timon direttamente, tramite Tailscale o con il suo indirizzo, mantengono l’accesso: per toglierlo, scollegali uno per uno.",
      silent: "Finché è disattivata, nessun telefono riceve notifiche."
    },
    connection: {
      title: "Connessione",
      relay: "Relay: {host}. I messaggi lo attraversano cifrati end-to-end: il relay non può leggerli.",
      change: "Cambia connessione",
      changeTitle: "Passare a “{name}”?",
      changeEffects: "I telefoni abbinati tramite il relay attuale dovranno scansionare un nuovo codice QR.",
      meanwhile: "“{name}” resta in uso finché non hai finito.",
      shared: {
        name: "Relay di Timon",
        why: "Il più semplice: niente da installare.",
        coming: "Presto disponibile."
      },
      tailscale: {
        name: "Tailscale",
        why: "Senza relay, sulla tua rete privata.",
        need: "Tailscale deve essere attivo su questo computer e sul telefono, con lo stesso account. Funziona a casa e fuori."
      },
      cloudflare: {
        name: "Il mio Cloudflare",
        why: "Un relay tutto tuo, che Timon installa sul tuo account gratuito."
      },
      addressTitle: "Cambiare l’indirizzo del relay?"
    },
    cloudflare: {
      step1: "Crea una chiave Cloudflare",
      open: "Apri Cloudflare",
      how: "Non cambiare nulla: vai al riepilogo, crea il token e copialo.",
      signUp: "Non hai ancora un account?",
      step2: "Incolla la chiave",
      check: "Verifica",
      step3: "Installa il relay",
      account: "Sull’account {name}. Timon non conserva la chiave.",
      accountChoose: "Account Cloudflare",
      install: "Installa il mio relay",
      installing: "Installazione…",
      otherKey: "Usa un’altra chiave",
      waitingTitle: "Il relay sta andando online…",
      waiting: "Di solito da 1 a 5 minuti. Puoi chiudere questa pagina: l’accesso si attiverà da solo.",
      waitingLong: "Ci vuole più del solito. Timon continua a provare da solo.",
      redo: "Reinstalla il relay"
    },
    connect: {
      start: "Collega un telefono",
      again: "Mostra un nuovo codice QR",
      qrLabel: "Codice QR di collegamento",
      copyLink: "Copia il link",
      linkCopied: "Link copiato",
      scan: "Apri l’app di Timon e scansiona questo codice QR.",
      scanHint: "Il telefono mostrerà poi sei cifre da digitare qui. Il codice QR funziona una sola volta e scade dopo 5 minuti.",
      tailscaleHint: "Questo codice funziona una sola volta e scade alle {time}, anche se lo nascondi. Basta per collegare un telefono: non mostrarlo a nessuno.",
      digits: "Digita le sei cifre mostrate su “{name}”.",
      wrongDigits: "Cifre errate. {left, plural, one {Resta # tentativo} other {Restano # tentativi}}.",
      noDigits: "Se il tuo telefono non mostra nessuna cifra, annulla: qualcun altro ha scansionato questo codice.",
      confirm: "Collega questo telefono",
      done: "“{name}” è collegato.",
      busy: "Un altro account sta collegando un telefono. Attendi un momento.",
      unpublished: "Timon non è ancora pubblicato sulla tua rete Tailscale. Chiedi a un amministratore di farlo da questa scheda.",
      hide: "Nascondi",
      connecting: "Collegamento di “{name}”…"
    },
    phones: {
      title: "I tuoi telefoni",
      empty: "Nessun telefono ancora collegato.",
      unnamed: "Telefono",
      otherAccount: "Altro account",
      waiting: "In attesa del telefono…",
      relay: "Tramite il relay · Collegato il {date}",
      tailscale: "Tramite Tailscale · Ultima attività {date}",
      direct: "Tramite indirizzo · Ultima attività {date}",
      directAway: "Tramite indirizzo · Offline",
      number: "N. {code}",
      disconnect: "Scollega",
      disconnectTitle: "Scollegare “{name}”?",
      disconnectEffects: "Per ricollegarlo dovrai scansionare un nuovo codice QR.",
      disconnected: "“{name}” è scollegato",
      terminal: "Terminale remoto",
      terminalFor: "Terminale remoto per {name}",
      terminalOn: "Consentito, se il terminale integrato di Timon è disponibile",
      terminalOff: "Bloccato su questo telefono",
      allow: "Consenti",
      terminalTitle: "Consentire il terminale su “{name}”?",
      terminalWarning: "Questo telefono potrà leggere i terminali ed eseguire comandi con i diritti dell’account di sistema che esegue Timon, anche fuori dal progetto.",
      directHint: "Prima confronta il numero con quello nelle impostazioni dell’app.",
      directCheck: "Il numero {code} deve comparire nelle impostazioni dell’app su “{name}”.",
      directLeave: "Un telefono collegato tramite indirizzo si rimuove dall’app stessa: esci dall’account nelle sue impostazioni.",
      revoked: "Accesso rimosso",
      otherRelay: "Abbinato tramite un relay non in uso"
    },
    notifications: {
      title: "Notifiche",
      hint: "Il telefono ti avvisa quando un agente fa una domanda o termina la risposta, senza mai mostrare il testo.",
      empty: "Nessun telefono registrato. Attiva gli avvisi nelle impostazioni dell’app.",
      device: "Telefono registrato il {date}",
      never: "Ancora nessun invio",
      accepted: "Ultimo invio accettato {when}",
      failed: "Ultimo invio non riuscito, {when}. {reason}",
      test: "Prova",
      sent: "Prova inviata. Se non arriva, controlla che il telefono consenta le notifiche dell’app.",
      named: "{name} · Registrato il {date}",
      paused: "In pausa finché l’app mobile è disattivata.",
      remove: "Rimuovi",
      removeTitle: "Non inviare più notifiche a questo telefono?",
      removeEffects: "Per ricevere di nuovo le notifiche, disattiva gli avvisi e riattivali nelle impostazioni dell’app."
    },
    plugins: {
      title: "Plugin sul tuo telefono",
      hint: "La tua scelta vale per tutti i telefoni del tuo account.",
      empty: "Nessun plugin attivo ha una vista per il telefono.",
      failed: "Non è stato possibile leggere o modificare le tue scelte."
    },
    repair: {
      hint: "Prima riprova. Se non cambia nulla, un amministratore può ricominciare con una nuova identità: i telefoni abbinati tramite un relay andranno collegati di nuovo.",
      start: "Ricomincia da zero",
      confirm: "Creare una nuova identità?",
      effects: "{count, plural, =0 {Nessun telefono verrà scollegato.} one {Un telefono verrà scollegato e dovrà scansionare un nuovo codice QR.} other {# telefoni verranno scollegati e dovranno scansionare un nuovo codice QR.}} Con “Il mio Cloudflare” bisognerà anche reinstallare il relay."
    },
    errors: {
      administrator_required: "Solo un amministratore connesso direttamente su questo computer può farlo.",
      cloudflare_denied: "Timon ha bisogno dell’autorizzazione di un amministratore per raggiungere Cloudflare.",
      cloudflare_failed: "Cloudflare non è riuscito a installare il relay. Riprova tra qualche minuto.",
      cloudflare_no_account: "Questa chiave non dà accesso a nessun account Cloudflare. Creala di nuovo e mantieni i permessi già selezionati.",
      cloudflare_subdomain: "Non è stato possibile creare il tuo indirizzo workers.dev. Apri Workers & Pages in Cloudflare, scegli un sottodominio, poi riprova.",
      cloudflare_token: "Cloudflare ha rifiutato questa chiave. Creane una nuova con “Apri Cloudflare”, poi incollala per intero.",
      cloudflare_unreachable: "Cloudflare non è raggiungibile da questo computer. Controlla la connessione, poi riprova.",
      code_refused: "Timon ha rifiutato di creare l’accesso.",
      expired: "Tempo scaduto. Mostra un nuovo codice QR.",
      here_required: "Collega il telefono direttamente da questo computer: Timon non lo consente da un altro computer o da un dispositivo connesso.",
      host_not_allowed: "Questo relay non accetta questo computer.",
      host_replaced: "Un altro computer sta usando la stessa identità: qui la connessione si è interrotta. Disattiva l’app mobile sull’altro computer, poi riprova.",
      identity_unreadable: "Timon non riesce più a leggere la chiave che protegge l’identità di questo computer. Nulla è stato cancellato o sostituito.",
      internal: "Qualcosa è andato storto in Timon. Riprova.",
      login_invalid: "Il relay ha rifiutato questo computer.",
      not_confirmed: "Il telefono non ha completato il collegamento: il suo accesso è stato rimosso.",
      not_connected: "Non ancora connesso al relay. Riprova tra qualche secondo.",
      pairing_busy: "Un altro account sta collegando un telefono. Attendi un momento.",
      pairing_expired: "Tempo scaduto. Mostra un nuovo codice QR.",
      person_required: "Solo una persona che ha effettuato l’accesso a Timon può farlo.",
      phone_not_found: "Questo telefono non è più collegato.",
      push_delivery_refused: "Il servizio di notifica ha rifiutato l’invio.",
      push_device_gone: "Questo telefono non accetta più notifiche. Riattiva gli avvisi nell’app.",
      push_device_missing: "Questo telefono non è più registrato. Riattiva gli avvisi nell’app.",
      push_not_allowed: "Timon ha bisogno dell’autorizzazione di un amministratore per raggiungere il servizio di notifica.",
      push_provider_unavailable: "Il servizio di notifica non risponde.",
      push_rate_limited: "Attendi dieci secondi prima di fare un’altra prova.",
      push_storage_unreadable: "Non è possibile leggere le registrazioni dei telefoni. Nell’app, disattiva gli avvisi e poi riattivali.",
      push_unavailable: "Le notifiche non sono disponibili.",
      refused: "Timon ha rifiutato di creare l’accesso.",
      relay_denied: "Timon ha bisogno dell’autorizzazione di un amministratore per raggiungere questo relay.",
      relay_dns: "Timon non trova l’indirizzo del relay. Controlla prima la connessione di questo computer. Un indirizzo appena creato può impiegare fino a 30 minuti per comparire. Timon continua a provare.",
      relay_missing: "Il relay di Timon non è ancora disponibile. Scegli un’altra connessione.",
      relay_private: "L’indirizzo del relay porta ora a una rete privata, che Timon rifiuta.",
      relay_unreachable: "Il relay non risponde. Timon continua a provare da solo.",
      repair_not_needed: "L’identità di questo computer è di nuovo leggibile.",
      request_invalid: "Questa richiesta non è valida. Ricarica la pagina.",
      setup_required: "Timon non è riuscito a conservare la chiave di questo computer nel suo archivio dei segreti. Controlla la sezione Segreti di Timon, poi riprova.",
      terminal_disabled: "Controlla che il terminale integrato sia attivato in Timon e che questo account possa aprirlo.",
      terminal_refused: "Tieni l’app aperta sul telefono. Sul computer, apri Timon con lo stesso account e controlla quale telefono hai scelto.",
      terminal_unavailable: "Il terminale non è disponibile su questo telefono. Ricarica la pagina.",
      too_many_codes: "Troppi codici richiesti. Attendi qualche minuto.",
      too_many_errors: "Tre tentativi errati: richiesta annullata. Mostra un nuovo codice QR.",
      too_many_phones: "Ci sono già venti telefoni collegati. Prima scollegane uno.",
      unknown: "L’operazione non è riuscita ({code}).",
      unreachable: "Timon non risponde. Controlla che sia in esecuzione su questo computer."
    }
  }
};

// locales/ja.json
var ja_default = {
  mobileApp: {
    switch: "モバイルアプリ",
    lead: "iPhone や Android スマートフォンの Timon アプリから、エージェントの様子を確認し、返信できます。",
    warning: "接続したスマートフォンはエージェントを操作でき、それを通じてこのコンピューターも操作できます。自分のスマートフォンだけを接続してください。",
    administrator: "アクセスをオンにしたり接続を変更したりできるのは、このマシンに直接サインインした管理者だけです。",
    loading: "読み込み中…",
    retry: "再試行",
    cancel: "キャンセル",
    allowHost: "{host} を許可",
    lastAnswer: "リレーからの最後の応答: {date}。",
    status: {
      off: "オフ",
      tailscale: "オン (Tailscale ネットワーク経由)",
      waiting: "リレーを準備中…",
      setup: "下で接続の設定を完了してください",
      connected: "リレーに接続済み",
      stopped: "接続が停止しました",
      connecting: "リレーに接続中…",
      unpublished: "Tailscale ネットワークにまだ公開されていません"
    },
    off: {
      title: "モバイルアプリをオフにしますか？",
      confirm: "オフにする",
      relay: "リレーを経由するスマートフォンは、このコンピューターに接続できなくなります。ペアリングは維持され、アクセスを再びオンにすると元どおり使えます。",
      direct: "Tailscale またはアドレスで Timon に直接接続するスマートフォンは、引き続きアクセスできます。アクセスを止めるには、1 台ずつ切断してください。",
      silent: "オフの間、スマートフォンに通知は届きません。"
    },
    connection: {
      title: "接続",
      relay: "リレー: {host}。メッセージはエンドツーエンドで暗号化されて通過するため、リレーが内容を読むことはできません。",
      change: "接続を変更",
      changeTitle: "「{name}」に切り替えますか？",
      changeEffects: "現在のリレーでペアリングしたスマートフォンは、新しい QR コードをスキャンする必要があります。",
      meanwhile: "完了するまで「{name}」が引き続き使われます。",
      shared: {
        name: "Timon リレー",
        why: "最も簡単です。インストールは不要です。",
        coming: "近日公開予定です。"
      },
      tailscale: {
        name: "Tailscale",
        why: "リレーなしで、自分のプライベートネットワークを使います。",
        need: "このコンピューターとスマートフォンの両方で、同じアカウントの Tailscale をオンにしておく必要があります。自宅でも外出先でも使えます。"
      },
      cloudflare: {
        name: "自分の Cloudflare",
        why: "自分専用のリレーを、Timon が無料アカウントにセットアップします。"
      },
      addressTitle: "リレーのアドレスを変更しますか？"
    },
    cloudflare: {
      step1: "Cloudflare のキーを作成",
      open: "Cloudflare を開く",
      how: "何も変更せずに概要へ進み、トークンを作成してコピーします。",
      signUp: "アカウントをお持ちでないですか？",
      step2: "キーを貼り付け",
      check: "キーを確認",
      step3: "リレーをセットアップ",
      account: "アカウント {name} にセットアップします。Timon がキーを保存することはありません。",
      accountChoose: "Cloudflare アカウント",
      install: "セットアップを開始",
      installing: "セットアップ中…",
      otherKey: "別のキーを使う",
      waitingTitle: "リレーを準備中…",
      waiting: "通常は 1〜5 分かかります。このページは閉じてもかまいません。アクセスは自動的にオンになります。",
      waitingLong: "通常より時間がかかっています。Timon は自動的に再試行を続けます。",
      redo: "リレーを再セットアップ"
    },
    connect: {
      start: "スマートフォンを接続",
      again: "新しい QR コードを表示",
      qrLabel: "接続用の QR コード",
      copyLink: "リンクをコピー",
      linkCopied: "リンクをコピーしました",
      scan: "Timon アプリを開き、この QR コードをスキャンします。",
      scanHint: "スマートフォンに 6 桁の数字が表示されたら、ここに入力します。この QR コードは 1 回だけ使え、5 分で期限切れになります。",
      tailscaleHint: "この QR コードは 1 回だけ使え、非表示にしても {time} まで有効です。これだけでスマートフォンを接続できるため、誰にも見せないでください。",
      digits: "「{name}」に表示されている 6 桁の数字を入力してください。",
      wrongDigits: "数字が違います。{left, plural, other {あと # 回入力できます}}。",
      noDigits: "自分のスマートフォンに数字が表示されない場合は、キャンセルしてください。ほかの人がこのコードをスキャンしています。",
      confirm: "このスマートフォンを接続",
      done: "「{name}」を接続しました。",
      busy: "別のアカウントがスマートフォンを接続中です。少しお待ちください。",
      unpublished: "Timon はまだ Tailscale ネットワークに公開されていません。このタブから公開するよう、管理者に依頼してください。",
      hide: "非表示",
      connecting: "「{name}」を接続中…"
    },
    phones: {
      title: "あなたのスマートフォン",
      empty: "接続済みのスマートフォンはまだありません。",
      unnamed: "スマートフォン",
      otherAccount: "別のアカウント",
      waiting: "スマートフォンを待っています…",
      relay: "リレー経由 · 接続日時: {date}",
      tailscale: "Tailscale 経由 · 最終接続: {date}",
      direct: "アドレス経由 · 最終接続: {date}",
      directAway: "アドレス経由 · オフライン",
      number: "番号 {code}",
      disconnect: "切断",
      disconnectTitle: "「{name}」を切断しますか？",
      disconnectEffects: "もう一度接続するには、新しい QR コードをスキャンする必要があります。",
      disconnected: "「{name}」を切断しました",
      terminal: "リモートターミナル",
      terminalFor: "{name} のリモートターミナル",
      terminalOn: "許可済み (Timon の組み込みターミナルが利用できる場合)",
      terminalOff: "このスマートフォンではブロックされています",
      allow: "許可",
      terminalTitle: "「{name}」にターミナルを許可しますか？",
      terminalWarning: "このスマートフォンから、ターミナルの内容を読み、Timon を実行しているシステムアカウントの権限でコマンドを実行できるようになります。プロジェクトの外でも実行できます。",
      directHint: "先に、この番号がアプリの設定に表示されている番号と同じか確認してください。",
      directCheck: "「{name}」のアプリの設定に、番号 {code} が表示されている必要があります。",
      directLeave: "アドレスでサインインしたスマートフォンの接続を解除するには、そのスマートフォンのアプリの設定からサインアウトします。",
      revoked: "アクセス取り消し済み",
      otherRelay: "現在使用していないリレーでペアリング済み"
    },
    notifications: {
      title: "通知",
      hint: "エージェントが質問したときや返信を終えたときに、スマートフォンに通知が届きます。本文が表示されることはありません。",
      empty: "登録済みのスマートフォンはありません。アプリの設定で通知をオンにしてください。",
      device: "{date} に登録したスマートフォン",
      never: "まだ何も送信していません",
      accepted: "最後の通知: 受付済み ({when})",
      failed: "最後の通知: 失敗 ({when})。{reason}",
      test: "テスト",
      sent: "テストを送信しました。届かない場合は、スマートフォンでアプリの通知が許可されているか確認してください。",
      named: "{name} · 登録日: {date}",
      paused: "モバイルアプリがオフの間は一時停止しています。",
      remove: "削除",
      removeTitle: "このスマートフォンへの通知を停止しますか？",
      removeEffects: "もう一度通知を受け取るには、アプリの設定で通知をいったんオフにしてから、オンに戻してください。"
    },
    plugins: {
      title: "スマートフォンで使うプラグイン",
      hint: "選択内容は、あなたのアカウントのすべてのスマートフォンに適用されます。",
      empty: "有効なプラグインの中に、モバイル用の画面を持つものはありません。",
      failed: "選択内容を読み取れなかったか、変更できませんでした。"
    },
    repair: {
      hint: "まず、もう一度お試しください。それでも変わらない場合は、管理者が新しい識別情報で最初からやり直せます。その場合、リレーでペアリングしたスマートフォンをすべて接続し直す必要があります。",
      start: "最初からやり直す",
      confirm: "新しい識別情報を作成しますか？",
      effects: "{count, plural, =0 {切断されるスマートフォンはありません。} other {# 台のスマートフォンが切断されます。接続し直すには、新しい QR コードをスキャンする必要があります。}}「自分の Cloudflare」を使っている場合は、リレーも再セットアップする必要があります。"
    },
    errors: {
      administrator_required: "この操作を行えるのは、このマシンに直接サインインした管理者だけです。",
      cloudflare_denied: "Timon が Cloudflare に接続するには、管理者の同意が必要です。",
      cloudflare_failed: "Cloudflare でリレーをセットアップできませんでした。数分後にもう一度お試しください。",
      cloudflare_no_account: "このキーで開ける Cloudflare アカウントがありません。選択済みの権限をそのままにして、キーを作り直してください。",
      cloudflare_subdomain: "workers.dev のアドレスを作成できませんでした。Cloudflare で Workers & Pages を開き、サブドメインを選んでから、もう一度お試しください。",
      cloudflare_token: "Cloudflare がこのキーを拒否しました。「Cloudflare を開く」から新しいキーを作成し、全体を貼り付けてください。",
      cloudflare_unreachable: "このコンピューターから Cloudflare に接続できません。インターネット接続を確認してから、もう一度お試しください。",
      code_refused: "Timon がアクセスの作成を拒否しました。",
      expired: "時間切れです。新しい QR コードを表示してください。",
      here_required: "スマートフォンの接続は、このコンピューターで直接行ってください。別のマシンや接続済みのデバイスを経由すると、Timon が拒否します。",
      host_not_allowed: "このリレーは、このマシンを受け付けていません。",
      host_replaced: "別のマシンが同じ識別情報を使っているため、ここでの接続は停止しました。そのマシンでモバイルアプリをオフにしてから、もう一度お試しください。",
      identity_unreadable: "このマシンの識別情報を保護するキーを、Timon が読み取れなくなりました。消去や置き換えは行われていません。",
      internal: "Timon で問題が発生しました。もう一度お試しください。",
      login_invalid: "リレーがこのマシンを拒否しました。",
      not_confirmed: "スマートフォンの接続が完了しなかったため、アクセスを取り消しました。",
      not_connected: "まだリレーに接続されていません。数秒後にもう一度お試しください。",
      pairing_busy: "別のアカウントがスマートフォンを接続中です。少しお待ちください。",
      pairing_expired: "時間切れです。新しい QR コードを表示してください。",
      person_required: "この操作を行えるのは、Timon にサインインしているユーザー本人だけです。",
      phone_not_found: "このスマートフォンはもう接続されていません。",
      push_delivery_refused: "通知サービスが送信を拒否しました。",
      push_device_gone: "このスマートフォンは通知を受け付けなくなりました。アプリで通知をもう一度オンにしてください。",
      push_device_missing: "このスマートフォンはもう登録されていません。アプリで通知をもう一度オンにしてください。",
      push_not_allowed: "Timon が通知サービスに接続するには、管理者の同意が必要です。",
      push_provider_unavailable: "通知サービスが応答していません。",
      push_rate_limited: "次のテストまで 10 秒お待ちください。",
      push_storage_unreadable: "スマートフォンの登録情報を読み取れません。アプリで通知をいったんオフにしてから、オンに戻してください。",
      push_unavailable: "通知を利用できません。",
      refused: "Timon がアクセスの作成を拒否しました。",
      relay_denied: "Timon がこのリレーに接続するには、管理者の同意が必要です。",
      relay_dns: "リレーのアドレスが見つかりません。まず、このコンピューターのインターネット接続を確認してください。新しく作成したアドレスは、使えるようになるまで最大 30 分かかることがあります。Timon は再試行を続けます。",
      relay_missing: "Timon リレーはまだ利用できません。別の接続を選んでください。",
      relay_private: "リレーのアドレスがプライベートネットワークを指すようになったため、Timon は接続を拒否しています。",
      relay_unreachable: "リレーが応答していません。Timon は自動的に再試行を続けます。",
      repair_not_needed: "このマシンの識別情報は、再び読み取れるようになりました。",
      request_invalid: "このリクエストは無効です。ページを再読み込みしてください。",
      setup_required: "Timon はこのマシンのキーを保管庫に保存できませんでした。Timon の「シークレット」を確認してから、もう一度お試しください。",
      terminal_disabled: "Timon で組み込みターミナルがオンになっていて、このアカウントで開けることを確認してください。",
      terminal_refused: "スマートフォンでアプリを開いたままにしてください。コンピューターでは、同じアカウントで Timon を開き、選んだスマートフォンが正しいか確認してください。",
      terminal_unavailable: "このスマートフォンではターミナルを利用できません。ページを再読み込みしてください。",
      too_many_codes: "コードのリクエストが多すぎます。数分お待ちください。",
      too_many_errors: "3 回間違えたため、リクエストをキャンセルしました。新しい QR コードを表示してください。",
      too_many_phones: "すでに 20 台のスマートフォンが接続されています。先に 1 台を切断してください。",
      unknown: "操作に失敗しました ({code})。",
      unreachable: "Timon が応答していません。このコンピューターで動作しているか確認してください。"
    }
  }
};

// locales/ko.json
var ko_default = {
  mobileApp: {
    switch: "모바일 앱",
    lead: "iPhone이나 Android 휴대폰의 Timon 앱에서 에이전트를 확인하고 답장하세요.",
    warning: "연결된 휴대폰은 에이전트를 조작할 수 있고, 이를 통해 이 컴퓨터에서 작업을 실행할 수 있습니다. 본인의 휴대폰만 연결하세요.",
    administrator: "이 컴퓨터에 직접 로그인한 관리자만 접근을 켜거나 연결을 변경할 수 있습니다.",
    loading: "불러오는 중…",
    retry: "다시 시도",
    cancel: "취소",
    allowHost: "{host} 허용",
    lastAnswer: "릴레이의 마지막 응답: {date}.",
    status: {
      off: "꺼짐",
      tailscale: "켜짐(Tailscale 네트워크 사용)",
      waiting: "릴레이 준비 중…",
      setup: "아래에서 연결 설정을 마치세요",
      connected: "릴레이에 연결됨",
      stopped: "연결 중지됨",
      connecting: "릴레이에 연결 중…",
      unpublished: "아직 Tailscale 네트워크에 게시되지 않음"
    },
    off: {
      title: "모바일 앱을 끄시겠습니까?",
      confirm: "끄기",
      relay: "릴레이를 거치는 휴대폰은 더 이상 이 컴퓨터에 연결할 수 없습니다. 페어링은 유지되며, 접근을 다시 켜면 다시 연결됩니다.",
      direct: "Tailscale이나 주소로 Timon에 직접 연결하는 휴대폰은 계속 접근할 수 있습니다. 접근을 막으려면 한 대씩 연결을 해제하세요.",
      silent: "꺼져 있는 동안에는 어떤 휴대폰에도 알림이 가지 않습니다."
    },
    connection: {
      title: "연결",
      relay: "릴레이: {host}. 메시지는 종단 간 암호화된 상태로 지나가므로 릴레이는 내용을 읽을 수 없습니다.",
      change: "연결 변경",
      changeTitle: "“{name}”(으)로 전환하시겠습니까?",
      changeEffects: "현재 릴레이로 페어링한 휴대폰은 새 QR 코드를 스캔해야 합니다.",
      meanwhile: "완료될 때까지 “{name}” 연결이 계속 사용됩니다.",
      shared: {
        name: "Timon 릴레이",
        why: "가장 간단합니다. 설치할 것이 없습니다.",
        coming: "곧 제공됩니다."
      },
      tailscale: {
        name: "Tailscale",
        why: "릴레이 없이 내 사설 네트워크로 연결합니다.",
        need: "이 컴퓨터와 휴대폰 모두에서 같은 계정으로 Tailscale이 켜져 있어야 합니다. 집에서도 밖에서도 사용할 수 있습니다."
      },
      cloudflare: {
        name: "내 Cloudflare",
        why: "Timon이 내 무료 계정에 나만의 릴레이를 설치합니다."
      },
      addressTitle: "릴레이 주소를 변경하시겠습니까?"
    },
    cloudflare: {
      step1: "Cloudflare 키 만들기",
      open: "Cloudflare 열기",
      how: "아무것도 바꾸지 말고 요약으로 이동해 토큰을 만든 뒤 복사하세요.",
      signUp: "아직 계정이 없으신가요?",
      step2: "키 붙여넣기",
      check: "키 확인",
      step3: "릴레이 설치",
      account: "{name} 계정에 설치합니다. Timon은 키를 보관하지 않습니다.",
      accountChoose: "Cloudflare 계정",
      install: "내 릴레이 설치",
      installing: "설치 중…",
      otherKey: "다른 키 사용",
      waitingTitle: "릴레이 준비 중…",
      waiting: "보통 1~5분 걸립니다. 이 페이지를 닫아도 접근은 자동으로 켜집니다.",
      waitingLong: "평소보다 오래 걸리고 있습니다. Timon이 자동으로 계속 시도합니다.",
      redo: "릴레이 다시 설치"
    },
    connect: {
      start: "휴대폰 연결",
      again: "새 QR 코드 표시",
      qrLabel: "연결용 QR 코드",
      copyLink: "링크 복사",
      linkCopied: "링크가 복사되었습니다",
      scan: "Timon 앱을 열고 이 QR 코드를 스캔하세요.",
      scanHint: "휴대폰에 숫자 6자리가 표시되면 여기에 입력하세요. 이 QR 코드는 한 번만 쓸 수 있고 5분 뒤에 만료됩니다.",
      tailscaleHint: "이 QR 코드는 한 번만 쓸 수 있으며, 숨기더라도 {time}까지 유효합니다. 이 코드만 있으면 휴대폰을 연결할 수 있으니 아무에게도 보여 주지 마세요.",
      digits: "“{name}”에 표시된 숫자 6자리를 입력하세요.",
      wrongDigits: "숫자가 틀렸습니다. {left, plural, other {#번 더 시도할 수 있습니다}}.",
      noDigits: "내 휴대폰에 숫자가 표시되지 않으면 취소하세요. 다른 사람이 이 코드를 스캔한 것입니다.",
      confirm: "이 휴대폰 연결",
      done: "“{name}”이(가) 연결되었습니다.",
      busy: "다른 계정에서 휴대폰을 연결하고 있습니다. 잠시 기다리세요.",
      unpublished: "Timon이 아직 Tailscale 네트워크에 게시되지 않았습니다. 관리자에게 이 탭에서 게시해 달라고 요청하세요.",
      hide: "숨기기",
      connecting: "“{name}” 연결 중…"
    },
    phones: {
      title: "내 휴대폰",
      empty: "아직 연결된 휴대폰이 없습니다.",
      unnamed: "휴대폰",
      otherAccount: "다른 계정",
      waiting: "휴대폰을 기다리는 중…",
      relay: "릴레이로 연결 · 연결 시각: {date}",
      tailscale: "Tailscale로 연결 · 마지막 접속: {date}",
      direct: "주소로 연결 · 마지막 접속: {date}",
      directAway: "주소로 연결 · 오프라인",
      number: "번호 {code}",
      disconnect: "연결 해제",
      disconnectTitle: "“{name}”의 연결을 해제하시겠습니까?",
      disconnectEffects: "다시 연결하려면 새 QR 코드를 스캔해야 합니다.",
      disconnected: "“{name}”의 연결을 해제했습니다",
      terminal: "원격 터미널",
      terminalFor: "{name}의 원격 터미널",
      terminalOn: "허용됨(Timon의 내장 터미널을 사용할 수 있을 때)",
      terminalOff: "이 휴대폰에서 차단됨",
      allow: "허용",
      terminalTitle: "“{name}”에서 터미널을 허용하시겠습니까?",
      terminalWarning: "이 휴대폰에서 터미널 내용을 읽고, Timon을 실행하는 시스템 계정의 권한으로 명령을 실행할 수 있게 됩니다. 프로젝트 밖에서도 가능합니다.",
      directHint: "먼저 이 번호가 앱 설정에 있는 번호와 같은지 확인하세요.",
      directCheck: "“{name}”의 앱 설정에 번호 {code}이(가) 표시되어 있어야 합니다.",
      directLeave: "주소로 로그인한 휴대폰의 연결을 해제하려면 해당 휴대폰의 앱 설정에서 로그아웃하세요.",
      revoked: "접근 취소됨",
      otherRelay: "현재 사용하지 않는 릴레이로 페어링됨"
    },
    notifications: {
      title: "알림",
      hint: "에이전트가 질문하거나 답변을 마치면 휴대폰으로 알려 줍니다. 내용은 절대 표시하지 않습니다.",
      empty: "등록된 휴대폰이 없습니다. 앱 설정에서 알림을 켜세요.",
      device: "{date}에 등록된 휴대폰",
      never: "아직 보낸 알림이 없습니다",
      accepted: "마지막 알림: 접수됨({when})",
      failed: "마지막 알림: 실패({when}). {reason}",
      test: "테스트",
      sent: "테스트 알림을 보냈습니다. 도착하지 않으면 휴대폰에서 앱 알림이 허용되어 있는지 확인하세요.",
      named: "{name} · 등록일: {date}",
      paused: "모바일 앱이 꺼져 있는 동안 일시 중지됩니다.",
      remove: "제거",
      removeTitle: "이 휴대폰에 알림을 그만 보내시겠습니까?",
      removeEffects: "알림을 다시 받으려면 앱 설정에서 알림을 껐다가 다시 켜세요."
    },
    plugins: {
      title: "휴대폰에서 쓰는 플러그인",
      hint: "선택한 내용은 내 계정의 모든 휴대폰에 적용됩니다.",
      empty: "켜져 있는 플러그인 중 모바일 화면을 제공하는 것이 없습니다.",
      failed: "선택한 내용을 읽거나 변경할 수 없습니다."
    },
    repair: {
      hint: "먼저 다시 시도해 보세요. 그래도 달라지지 않으면 관리자가 새 식별 정보로 처음부터 다시 시작할 수 있습니다. 이 경우 릴레이로 페어링된 휴대폰을 모두 다시 연결해야 합니다.",
      start: "처음부터 다시 시작",
      confirm: "새 식별 정보를 만드시겠습니까?",
      effects: "{count, plural, =0 {연결이 해제되는 휴대폰은 없습니다.} other {휴대폰 #대의 연결이 해제되며, 새 QR 코드를 스캔해야 합니다.}} “내 Cloudflare”를 사용하는 경우 릴레이도 다시 설치해야 합니다."
    },
    errors: {
      administrator_required: "이 컴퓨터에 직접 로그인한 관리자만 이 작업을 할 수 있습니다.",
      cloudflare_denied: "Timon이 Cloudflare에 연결하려면 관리자의 동의가 필요합니다.",
      cloudflare_failed: "Cloudflare에서 릴레이를 설치하지 못했습니다. 몇 분 뒤에 다시 시도하세요.",
      cloudflare_no_account: "이 키로 열 수 있는 Cloudflare 계정이 없습니다. 이미 선택된 권한을 그대로 두고 키를 다시 만드세요.",
      cloudflare_subdomain: "workers.dev 주소를 만들지 못했습니다. Cloudflare에서 Workers & Pages를 열고 하위 도메인을 선택한 뒤 다시 시도하세요.",
      cloudflare_token: "Cloudflare가 이 키를 거부했습니다. “Cloudflare 열기”로 새 키를 만든 뒤 키 전체를 붙여넣으세요.",
      cloudflare_unreachable: "이 컴퓨터에서 Cloudflare에 연결할 수 없습니다. 인터넷 연결을 확인한 뒤 다시 시도하세요.",
      code_refused: "Timon이 접근 권한 생성을 거부했습니다.",
      expired: "시간이 초과되었습니다. 새 QR 코드를 표시하세요.",
      here_required: "휴대폰은 이 컴퓨터에서 직접 연결하세요. 다른 컴퓨터나 연결된 기기를 거치면 Timon이 거부합니다.",
      host_not_allowed: "이 릴레이는 이 컴퓨터를 허용하지 않습니다.",
      host_replaced: "다른 컴퓨터가 같은 식별 정보를 사용하고 있어 여기서는 연결이 중지되었습니다. 그 컴퓨터에서 모바일 앱을 끈 뒤 다시 시도하세요.",
      identity_unreadable: "Timon이 이 컴퓨터의 식별 정보를 보호하는 키를 더 이상 읽을 수 없습니다. 지워지거나 바뀐 것은 없습니다.",
      internal: "Timon에서 문제가 발생했습니다. 다시 시도하세요.",
      login_invalid: "릴레이가 이 컴퓨터를 거부했습니다.",
      not_confirmed: "휴대폰 연결이 완료되지 않아 접근 권한을 취소했습니다.",
      not_connected: "아직 릴레이에 연결되지 않았습니다. 몇 초 뒤에 다시 시도하세요.",
      pairing_busy: "다른 계정에서 휴대폰을 연결하고 있습니다. 잠시 기다리세요.",
      pairing_expired: "시간이 초과되었습니다. 새 QR 코드를 표시하세요.",
      person_required: "Timon에 로그인한 사용자만 이 작업을 할 수 있습니다.",
      phone_not_found: "이 휴대폰은 더 이상 연결되어 있지 않습니다.",
      push_delivery_refused: "알림 서비스가 전송을 거부했습니다.",
      push_device_gone: "이 휴대폰은 더 이상 알림을 받지 않습니다. 앱에서 알림을 다시 켜세요.",
      push_device_missing: "이 휴대폰은 더 이상 등록되어 있지 않습니다. 앱에서 알림을 다시 켜세요.",
      push_not_allowed: "Timon이 알림 서비스에 연결하려면 관리자의 동의가 필요합니다.",
      push_provider_unavailable: "알림 서비스가 응답하지 않습니다.",
      push_rate_limited: "다음 테스트까지 10초 기다리세요.",
      push_storage_unreadable: "휴대폰 등록 정보를 읽을 수 없습니다. 앱에서 알림을 껐다가 다시 켜세요.",
      push_unavailable: "알림을 사용할 수 없습니다.",
      refused: "Timon이 접근 권한 생성을 거부했습니다.",
      relay_denied: "Timon이 이 릴레이에 연결하려면 관리자의 동의가 필요합니다.",
      relay_dns: "Timon이 릴레이 주소를 찾을 수 없습니다. 먼저 이 컴퓨터의 인터넷 연결을 확인하세요. 새로 만든 주소는 사용할 수 있게 되기까지 최대 30분이 걸릴 수 있습니다. Timon이 계속 시도합니다.",
      relay_missing: "Timon 릴레이는 아직 사용할 수 없습니다. 다른 연결을 선택하세요.",
      relay_private: "릴레이 주소가 이제 사설 네트워크를 가리키므로 Timon이 거부합니다.",
      relay_unreachable: "릴레이가 응답하지 않습니다. Timon이 자동으로 계속 시도합니다.",
      repair_not_needed: "이 컴퓨터의 식별 정보를 다시 읽을 수 있습니다.",
      request_invalid: "요청이 올바르지 않습니다. 페이지를 새로 고치세요.",
      setup_required: "Timon이 이 컴퓨터의 키를 볼트에 저장하지 못했습니다. Timon의 “시크릿”을 확인한 뒤 다시 시도하세요.",
      terminal_disabled: "Timon에서 내장 터미널이 켜져 있고 이 계정으로 열 수 있는지 확인하세요.",
      terminal_refused: "휴대폰에서 앱을 열어 두세요. 컴퓨터에서는 같은 계정으로 Timon을 열고, 선택한 휴대폰이 맞는지 확인하세요.",
      terminal_unavailable: "이 휴대폰에서 터미널을 사용할 수 없습니다. 페이지를 새로 고치세요.",
      too_many_codes: "코드를 너무 많이 요청했습니다. 몇 분 기다리세요.",
      too_many_errors: "세 번 틀려서 요청이 취소되었습니다. 새 QR 코드를 표시하세요.",
      too_many_phones: "이미 휴대폰 20대가 연결되어 있습니다. 먼저 한 대의 연결을 해제하세요.",
      unknown: "작업에 실패했습니다({code}).",
      unreachable: "Timon이 응답하지 않습니다. 이 컴퓨터에서 실행 중인지 확인하세요."
    }
  }
};

// locales/nl.json
var nl_default = {
  mobileApp: {
    switch: "Mobiele app",
    lead: "Volg je agents en antwoord ze vanuit de Timon-app, op je iPhone of Android-telefoon.",
    warning: "Een gekoppelde telefoon kan je agents aansturen en dus handelingen uitvoeren op deze computer. Koppel alleen je eigen telefoons.",
    administrator: "Alleen een beheerder die direct op deze machine is aangemeld, kan de toegang inschakelen of de verbinding wijzigen.",
    loading: "Laden…",
    retry: "Opnieuw proberen",
    cancel: "Annuleren",
    allowHost: "{host} toestaan",
    lastAnswer: "Laatste antwoord van de relay: {date}.",
    status: {
      off: "Uit",
      tailscale: "Aan, via je Tailscale-netwerk",
      waiting: "Je relay komt online…",
      setup: "Rond de verbinding hieronder af",
      connected: "Verbonden met de relay",
      stopped: "Verbinding gestopt",
      connecting: "Verbinden met de relay…",
      unpublished: "Nog niet gepubliceerd op je Tailscale-netwerk"
    },
    off: {
      title: "Mobiele app uitschakelen?",
      confirm: "Uitschakelen",
      relay: "Telefoons die via de relay verbinden, kunnen deze computer dan niet meer bereiken. Ze blijven gekoppeld en komen terug zodra je de toegang weer inschakelt.",
      direct: "Telefoons die Timon rechtstreeks bereiken, via Tailscale of via het adres, houden hun toegang: ontkoppel ze één voor één om die te beëindigen.",
      silent: "Zolang de mobiele app is uitgeschakeld, krijgt geen enkele telefoon meldingen."
    },
    connection: {
      title: "Verbinding",
      relay: "Relay: {host}. De berichten zijn end-to-end versleuteld: de relay kan ze niet lezen.",
      change: "Verbinding wijzigen",
      changeTitle: "Overstappen op ‘{name}’?",
      changeEffects: "Telefoons die via de huidige relay zijn gekoppeld, moeten een nieuwe QR-code scannen.",
      meanwhile: "‘{name}’ blijft in gebruik tot dit klaar is.",
      shared: {
        name: "Timon-relay",
        why: "Het eenvoudigst: niets te installeren.",
        coming: "Binnenkort beschikbaar."
      },
      tailscale: {
        name: "Tailscale",
        why: "Zonder relay, op je privénetwerk.",
        need: "Tailscale moet ingeschakeld zijn op deze computer en op de telefoon, met hetzelfde account. Werkt thuis en onderweg."
      },
      cloudflare: {
        name: "Mijn Cloudflare",
        why: "Je eigen relay, door Timon ingesteld op je gratis account."
      },
      addressTitle: "Adres van de relay wijzigen?"
    },
    cloudflare: {
      step1: "Maak een Cloudflare-sleutel",
      open: "Cloudflare openen",
      how: "Verander niets: ga verder naar de samenvatting, maak het token aan en kopieer het.",
      signUp: "Nog geen account?",
      step2: "Plak de sleutel",
      check: "Controleren",
      step3: "Stel de relay in",
      account: "Op het account {name}. Timon bewaart de sleutel niet.",
      accountChoose: "Cloudflare-account",
      install: "Mijn relay instellen",
      installing: "Instellen…",
      otherKey: "Andere sleutel gebruiken",
      waitingTitle: "De relay komt online…",
      waiting: "Meestal duurt het 1 tot 5 minuten. Je kunt deze pagina sluiten: de toegang gaat vanzelf aan.",
      waitingLong: "Dit duurt langer dan normaal. Timon blijft het vanzelf proberen.",
      redo: "Relay opnieuw instellen"
    },
    connect: {
      start: "Telefoon koppelen",
      again: "Nieuwe QR-code tonen",
      qrLabel: "QR-code om te koppelen",
      copyLink: "Link kopiëren",
      linkCopied: "Link gekopieerd",
      scan: "Open de Timon-app en scan deze QR-code.",
      scanHint: "De telefoon toont daarna zes cijfers die je hier typt. De QR-code werkt één keer en verloopt na 5 minuten.",
      tailscaleHint: "Deze code werkt één keer en verloopt om {time}, ook als hij verborgen is. Hij is genoeg om een telefoon te koppelen: laat hem aan niemand zien.",
      digits: "Typ de zes cijfers die op ‘{name}’ staan.",
      wrongDigits: "Onjuiste cijfers. {left, plural, one {Nog # poging} other {Nog # pogingen}}.",
      noDigits: "Als je telefoon geen cijfers toont, annuleer dan: iemand anders heeft deze code gescand.",
      confirm: "Deze telefoon koppelen",
      done: "‘{name}’ is gekoppeld.",
      busy: "Een ander account is een telefoon aan het koppelen. Wacht even.",
      unpublished: "Timon is nog niet gepubliceerd op je Tailscale-netwerk. Vraag een beheerder om dat op dit tabblad te doen.",
      hide: "Verbergen",
      connecting: "‘{name}’ koppelen…"
    },
    phones: {
      title: "Je telefoons",
      empty: "Nog geen telefoon gekoppeld.",
      unnamed: "Telefoon",
      otherAccount: "Ander account",
      waiting: "Wachten op de telefoon…",
      relay: "Via de relay · Gekoppeld op {date}",
      tailscale: "Via Tailscale · Laatst gezien op {date}",
      direct: "Via het adres · Laatst gezien op {date}",
      directAway: "Via het adres · Offline",
      number: "Nr. {code}",
      disconnect: "Ontkoppelen",
      disconnectTitle: "‘{name}’ ontkoppelen?",
      disconnectEffects: "Om deze telefoon weer te koppelen, moet je een nieuwe QR-code scannen.",
      disconnected: "‘{name}’ is ontkoppeld",
      terminal: "Terminal op afstand",
      terminalFor: "Terminal op afstand voor {name}",
      terminalOn: "Toegestaan, als de ingebouwde terminal van Timon beschikbaar is",
      terminalOff: "Geblokkeerd op deze telefoon",
      allow: "Toestaan",
      terminalTitle: "De terminal toestaan op ‘{name}’?",
      terminalWarning: "Deze telefoon kan dan terminals lezen en opdrachten uitvoeren met de rechten van het systeemaccount waaronder Timon draait, ook buiten het project.",
      directHint: "Vergelijk eerst het nummer met dat in de instellingen van de app.",
      directCheck: "Het nummer {code} moet in de instellingen van de app op ‘{name}’ staan.",
      directLeave: "Een telefoon die via het adres is aangemeld, meld je af in de app zelf, bij de instellingen.",
      revoked: "Toegang ingetrokken",
      otherRelay: "Gekoppeld via een relay die niet in gebruik is"
    },
    notifications: {
      title: "Meldingen",
      hint: "De telefoon laat het weten als een agent een vraag stelt of klaar is met zijn antwoord, en toont nooit de tekst.",
      empty: "Er is geen telefoon geregistreerd. Zet de meldingen aan in de instellingen van de app.",
      device: "Telefoon geregistreerd op {date}",
      never: "Nog niets verstuurd",
      accepted: "Laatste melding ({when}) geaccepteerd",
      failed: "Laatste melding ({when}) mislukt. {reason}",
      test: "Testen",
      sent: "Test verstuurd. Komt hij niet aan, controleer dan of de telefoon meldingen van de app toestaat.",
      named: "{name} · Geregistreerd op {date}",
      paused: "Gepauzeerd zolang de mobiele app is uitgeschakeld.",
      remove: "Verwijderen",
      removeTitle: "Deze telefoon geen meldingen meer sturen?",
      removeEffects: "Om weer meldingen te krijgen, zet je ze in de instellingen van de app uit en weer aan."
    },
    plugins: {
      title: "Plug-ins op je telefoon",
      hint: "Je keuze geldt voor alle telefoons van je account.",
      empty: "Geen enkele actieve plug-in heeft een weergave voor de telefoon.",
      failed: "Je keuzes konden niet worden gelezen of gewijzigd."
    },
    repair: {
      hint: "Probeer het eerst opnieuw. Verandert er niets, dan kan een beheerder opnieuw beginnen met een nieuwe identiteit: de telefoons die via een relay zijn gekoppeld, moeten dan opnieuw worden gekoppeld.",
      start: "Opnieuw beginnen",
      confirm: "Nieuwe identiteit aanmaken?",
      effects: "{count, plural, =0 {Er wordt geen telefoon ontkoppeld.} one {Eén telefoon wordt ontkoppeld en moet een nieuwe QR-code scannen.} other {# telefoons worden ontkoppeld en moeten een nieuwe QR-code scannen.}} Bij ‘Mijn Cloudflare’ moet ook de relay opnieuw worden ingesteld."
    },
    errors: {
      administrator_required: "Alleen een beheerder die direct op deze machine is aangemeld, kan dit doen.",
      cloudflare_denied: "Timon heeft de goedkeuring van een beheerder nodig om Cloudflare te bereiken.",
      cloudflare_failed: "Cloudflare kon de relay niet instellen. Probeer het over een paar minuten opnieuw.",
      cloudflare_no_account: "Deze sleutel geeft geen toegang tot een Cloudflare-account. Maak hem opnieuw aan en laat de al geselecteerde rechten staan.",
      cloudflare_subdomain: "Je workers.dev-adres kon niet worden aangemaakt. Open ‘Workers & Pages’ in Cloudflare, kies een subdomein en probeer het opnieuw.",
      cloudflare_token: "Cloudflare heeft deze sleutel geweigerd. Maak een nieuwe via ‘Cloudflare openen’ en plak hem in zijn geheel.",
      cloudflare_unreachable: "Cloudflare is vanaf deze computer niet bereikbaar. Controleer de verbinding en probeer het opnieuw.",
      code_refused: "Timon weigerde de toegang aan te maken.",
      expired: "De tijd is om. Toon een nieuwe QR-code.",
      here_required: "Koppel een telefoon op deze computer zelf: via een andere machine of een verbonden apparaat weigert Timon het.",
      host_not_allowed: "Deze relay accepteert deze machine niet.",
      host_replaced: "Een andere machine gebruikt dezelfde identiteit: de verbinding is hier gestopt. Schakel de mobiele app op de andere machine uit en probeer het opnieuw.",
      identity_unreadable: "Timon kan de sleutel die de identiteit van deze machine beschermt, niet meer lezen. Er is niets gewist of vervangen.",
      internal: "Er ging iets mis in Timon. Probeer het opnieuw.",
      login_invalid: "De relay heeft deze machine geweigerd.",
      not_confirmed: "De telefoon heeft het koppelen niet afgerond: de toegang is ingetrokken.",
      not_connected: "Nog niet verbonden met de relay. Probeer het over een paar seconden opnieuw.",
      pairing_busy: "Een ander account is een telefoon aan het koppelen. Wacht even.",
      pairing_expired: "De tijd is om. Toon een nieuwe QR-code.",
      person_required: "Alleen iemand die bij Timon is aangemeld, kan dit doen.",
      phone_not_found: "Deze telefoon is niet meer gekoppeld.",
      push_delivery_refused: "De meldingendienst weigerde de melding te versturen.",
      push_device_gone: "Deze telefoon accepteert geen meldingen meer. Zet ze in de app weer aan.",
      push_device_missing: "Deze telefoon is niet meer geregistreerd. Zet de meldingen in de app weer aan.",
      push_not_allowed: "Timon heeft de goedkeuring van een beheerder nodig om de meldingendienst te bereiken.",
      push_provider_unavailable: "De meldingendienst antwoordt niet.",
      push_rate_limited: "Wacht tien seconden voor een nieuwe test.",
      push_storage_unreadable: "De registraties van de telefoons kunnen niet worden gelezen. Zet de meldingen in de app uit en weer aan.",
      push_unavailable: "Meldingen zijn niet beschikbaar.",
      refused: "Timon weigerde de toegang aan te maken.",
      relay_denied: "Timon heeft de goedkeuring van een beheerder nodig om deze relay te bereiken.",
      relay_dns: "Timon kan het adres van de relay niet vinden. Controleer eerst de verbinding van deze computer. Bij een gloednieuw adres kan het tot 30 minuten duren voordat het gevonden wordt. Timon blijft het proberen.",
      relay_missing: "De Timon-relay is nog niet beschikbaar. Kies een andere verbinding.",
      relay_private: "Het adres van de relay leidt nu naar een privénetwerk, en dat weigert Timon.",
      relay_unreachable: "De relay antwoordt niet. Timon blijft het vanzelf proberen.",
      repair_not_needed: "De identiteit van deze machine is weer leesbaar.",
      request_invalid: "Dit verzoek is ongeldig. Herlaad de pagina.",
      setup_required: "Timon kon de sleutel van deze machine niet in de kluis bewaren. Controleer ‘Geheimen’ in Timon en probeer het opnieuw.",
      terminal_disabled: "Controleer of de ingebouwde terminal in Timon is ingeschakeld en of dit account hem mag openen.",
      terminal_refused: "Houd de app open op de telefoon. Open Timon op je computer met hetzelfde account en controleer welke telefoon je hebt gekozen.",
      terminal_unavailable: "De terminal is niet beschikbaar op deze telefoon. Herlaad de pagina.",
      too_many_codes: "Te veel codes aangevraagd. Wacht een paar minuten.",
      too_many_errors: "Drie foute pogingen: het verzoek is geannuleerd. Toon een nieuwe QR-code.",
      too_many_phones: "Er zijn al twintig telefoons gekoppeld. Ontkoppel er eerst een.",
      unknown: "De bewerking is mislukt ({code}).",
      unreachable: "Timon antwoordt niet. Controleer of het op deze computer draait."
    }
  }
};

// locales/pl.json
var pl_default = {
  mobileApp: {
    switch: "Aplikacja mobilna",
    lead: "Śledź swoich agentów i odpowiadaj im z aplikacji Timon na iPhonie lub telefonie z Androidem.",
    warning: "Połączony telefon może sterować twoimi agentami, a więc działać na tym komputerze. Łącz tylko własne telefony.",
    administrator: "Tylko administrator zalogowany bezpośrednio na tej maszynie może włączyć dostęp lub zmienić połączenie.",
    loading: "Wczytywanie…",
    retry: "Spróbuj ponownie",
    cancel: "Anuluj",
    allowHost: "Zezwól na {host}",
    lastAnswer: "Ostatnia odpowiedź przekaźnika: {date}.",
    status: {
      off: "Wyłączona",
      tailscale: "Włączona, przez twoją sieć Tailscale",
      waiting: "Uruchamianie twojego przekaźnika…",
      setup: "Dokończ konfigurację połączenia poniżej",
      connected: "Połączono z przekaźnikiem",
      stopped: "Połączenie zatrzymane",
      connecting: "Łączenie z przekaźnikiem…",
      unpublished: "Jeszcze nie opublikowano w twojej sieci Tailscale"
    },
    off: {
      title: "Wyłączyć aplikację mobilną?",
      confirm: "Wyłącz",
      relay: "Telefony korzystające z przekaźnika nie będą już mogły połączyć się z tym komputerem. Pozostaną sparowane i wrócą, gdy ponownie włączysz dostęp.",
      direct: "Telefony, które łączą się z Timon bezpośrednio, przez Tailscale lub przez adres, zachowają dostęp: aby go odebrać, odłącz je po kolei.",
      silent: "Dopóki aplikacja mobilna jest wyłączona, żaden telefon nie dostaje powiadomień."
    },
    connection: {
      title: "Połączenie",
      relay: "Przekaźnik: {host}. Wiadomości są szyfrowane end-to-end: przekaźnik nie może ich odczytać.",
      change: "Zmień połączenie",
      changeTitle: "Przełączyć na „{name}”?",
      changeEffects: "Telefony sparowane przez obecny przekaźnik będą musiały zeskanować nowy kod QR.",
      meanwhile: "Do zakończenia konfiguracji używane jest nadal połączenie „{name}”.",
      shared: {
        name: "Przekaźnik Timon",
        why: "Najprościej: nic nie trzeba instalować.",
        coming: "Wkrótce dostępny."
      },
      tailscale: {
        name: "Tailscale",
        why: "Bez przekaźnika, w twojej prywatnej sieci.",
        need: "Tailscale musi być włączony na tym komputerze i na telefonie, na tym samym koncie. Działa w domu i poza nim."
      },
      cloudflare: {
        name: "Mój Cloudflare",
        why: "Twój własny przekaźnik, który Timon skonfiguruje na twoim bezpłatnym koncie."
      },
      addressTitle: "Zmienić adres przekaźnika?"
    },
    cloudflare: {
      step1: "Utwórz klucz Cloudflare",
      open: "Otwórz Cloudflare",
      how: "Niczego nie zmieniaj: przejdź do podsumowania, utwórz token i skopiuj go.",
      signUp: "Nie masz jeszcze konta?",
      step2: "Wklej klucz",
      check: "Sprawdź",
      step3: "Skonfiguruj przekaźnik",
      account: "Na koncie {name}. Timon nie przechowuje klucza.",
      accountChoose: "Konto Cloudflare",
      install: "Skonfiguruj mój przekaźnik",
      installing: "Konfigurowanie…",
      otherKey: "Użyj innego klucza",
      waitingTitle: "Uruchamianie przekaźnika…",
      waiting: "Zwykle trwa to od 1 do 5 minut. Możesz zamknąć tę stronę: dostęp włączy się sam.",
      waitingLong: "To trwa dłużej niż zwykle. Timon sam próbuje dalej.",
      redo: "Skonfiguruj przekaźnik ponownie"
    },
    connect: {
      start: "Połącz telefon",
      again: "Pokaż nowy kod QR",
      qrLabel: "Kod QR do połączenia telefonu",
      copyLink: "Kopiuj link",
      linkCopied: "Skopiowano link",
      scan: "Otwórz aplikację Timon i zeskanuj ten kod QR.",
      scanHint: "Telefon pokaże potem sześć cyfr do wpisania tutaj. Kod QR działa jednorazowo i wygasa po 5 minutach.",
      tailscaleHint: "Ten kod działa jednorazowo i wygasa o {time}, nawet gdy jest ukryty. Wystarczy do połączenia telefonu: nie pokazuj go nikomu.",
      digits: "Wpisz sześć cyfr widocznych na telefonie „{name}”.",
      wrongDigits: "Nieprawidłowe cyfry. {left, plural, one {Pozostała # próba} few {Pozostały # próby} many {Pozostało # prób} other {Pozostało # próby}}.",
      noDigits: "Jeśli twój telefon nie pokazuje cyfr, anuluj: ten kod zeskanował ktoś inny.",
      confirm: "Połącz ten telefon",
      done: "Połączono telefon „{name}”.",
      busy: "Inne konto łączy właśnie telefon. Poczekaj chwilę.",
      unpublished: "Timon nie jest jeszcze opublikowany w twojej sieci Tailscale. Poproś administratora, aby zrobił to na tej karcie.",
      hide: "Ukryj",
      connecting: "Łączenie telefonu „{name}”…"
    },
    phones: {
      title: "Twoje telefony",
      empty: "Nie połączono jeszcze żadnego telefonu.",
      unnamed: "Telefon",
      otherAccount: "Inne konto",
      waiting: "Oczekiwanie na telefon…",
      relay: "Przez przekaźnik · Połączono {date}",
      tailscale: "Przez Tailscale · Ostatnio widziany {date}",
      direct: "Przez adres · Ostatnio widziany {date}",
      directAway: "Przez adres · Offline",
      number: "Nr {code}",
      disconnect: "Odłącz",
      disconnectTitle: "Odłączyć telefon „{name}”?",
      disconnectEffects: "Aby połączyć go ponownie, trzeba będzie zeskanować nowy kod QR.",
      disconnected: "Odłączono telefon „{name}”",
      terminal: "Zdalny terminal",
      terminalFor: "Zdalny terminal dla telefonu {name}",
      terminalOn: "Dozwolony, gdy wbudowany terminal Timon jest dostępny",
      terminalOff: "Zablokowany na tym telefonie",
      allow: "Zezwól",
      terminalTitle: "Zezwolić telefonowi „{name}” na dostęp do terminala?",
      terminalWarning: "Ten telefon będzie mógł odczytywać terminale i uruchamiać polecenia z uprawnieniami konta systemowego, na którym działa Timon, także poza projektem.",
      directHint: "Najpierw porównaj numer z tym w ustawieniach aplikacji.",
      directCheck: "Numer {code} musi być widoczny w ustawieniach aplikacji na telefonie „{name}”.",
      directLeave: "Telefon zalogowany przez adres wylogujesz w samej aplikacji, w jej ustawieniach.",
      revoked: "Dostęp odebrany",
      otherRelay: "Sparowany przez przekaźnik, który nie jest używany"
    },
    notifications: {
      title: "Powiadomienia",
      hint: "Telefon powiadamia, gdy agent zadaje pytanie lub kończy odpowiedź, i nigdy nie pokazuje treści.",
      empty: "Żaden telefon nie jest zarejestrowany. Włącz powiadomienia w ustawieniach aplikacji.",
      device: "Telefon zarejestrowany {date}",
      never: "Nic jeszcze nie wysłano",
      accepted: "Ostatnie powiadomienie ({when}) przyjęte",
      failed: "Ostatnie powiadomienie ({when}) nieudane. {reason}",
      test: "Testuj",
      sent: "Wysłano test. Jeśli nie dotrze, sprawdź, czy telefon zezwala na powiadomienia aplikacji.",
      named: "{name} · Zarejestrowano {date}",
      paused: "Wstrzymane, dopóki aplikacja mobilna jest wyłączona.",
      remove: "Usuń",
      removeTitle: "Nie powiadamiać już tego telefonu?",
      removeEffects: "Aby znów dostawać powiadomienia, wyłącz je i włącz ponownie w ustawieniach aplikacji."
    },
    plugins: {
      title: "Wtyczki na twoim telefonie",
      hint: "Twój wybór dotyczy wszystkich telefonów twojego konta.",
      empty: "Żadna aktywna wtyczka nie ma widoku mobilnego.",
      failed: "Nie udało się odczytać ani zmienić twojego wyboru."
    },
    repair: {
      hint: "Najpierw spróbuj ponownie. Jeśli nic się nie zmieni, administrator może zacząć od nowa z nową tożsamością: telefony sparowane przez przekaźnik trzeba będzie połączyć ponownie.",
      start: "Zacznij od nowa",
      confirm: "Utworzyć nową tożsamość?",
      effects: "{count, plural, =0 {Żaden telefon nie zostanie odłączony.} one {Jeden telefon zostanie odłączony i będzie musiał zeskanować nowy kod QR.} few {# telefony zostaną odłączone i będą musiały zeskanować nowy kod QR.} many {# telefonów zostanie odłączonych i będzie musiało zeskanować nowy kod QR.} other {# telefonu zostanie odłączone i będzie musiało zeskanować nowy kod QR.}} Przy połączeniu „Mój Cloudflare” trzeba też ponownie skonfigurować przekaźnik."
    },
    errors: {
      administrator_required: "Może to zrobić tylko administrator zalogowany bezpośrednio na tej maszynie.",
      cloudflare_denied: "Timon potrzebuje zgody administratora, aby połączyć się z Cloudflare.",
      cloudflare_failed: "Cloudflare nie mógł skonfigurować przekaźnika. Spróbuj ponownie za kilka minut.",
      cloudflare_no_account: "Ten klucz nie daje dostępu do żadnego konta Cloudflare. Utwórz go ponownie i zostaw zaznaczone uprawnienia bez zmian.",
      cloudflare_subdomain: "Nie udało się utworzyć twojego adresu workers.dev. Otwórz „Workers & Pages” w Cloudflare, wybierz subdomenę i spróbuj ponownie.",
      cloudflare_token: "Cloudflare odrzucił ten klucz. Utwórz nowy przyciskiem „Otwórz Cloudflare” i wklej go w całości.",
      cloudflare_unreachable: "Nie można połączyć się z Cloudflare z tego komputera. Sprawdź połączenie i spróbuj ponownie.",
      code_refused: "Timon odmówił utworzenia dostępu.",
      expired: "Czas minął. Pokaż nowy kod QR.",
      here_required: "Połącz telefon bezpośrednio na tym komputerze: Timon nie pozwala na to przez inną maszynę ani połączone urządzenie.",
      host_not_allowed: "Ten przekaźnik nie akceptuje tej maszyny.",
      host_replaced: "Inna maszyna używa tej samej tożsamości: połączenie zostało tu zatrzymane. Wyłącz aplikację mobilną na tamtej maszynie i spróbuj ponownie.",
      identity_unreadable: "Timon nie może już odczytać klucza, który chroni tożsamość tej maszyny. Niczego nie usunięto ani nie zastąpiono.",
      internal: "Coś się nie powiodło w Timon. Spróbuj ponownie.",
      login_invalid: "Przekaźnik odrzucił tę maszynę.",
      not_confirmed: "Telefon nie dokończył łączenia: odebrano mu dostęp.",
      not_connected: "Jeszcze nie połączono z przekaźnikiem. Spróbuj ponownie za kilka sekund.",
      pairing_busy: "Inne konto łączy właśnie telefon. Poczekaj chwilę.",
      pairing_expired: "Czas minął. Pokaż nowy kod QR.",
      person_required: "Może to zrobić tylko osoba zalogowana w Timon.",
      phone_not_found: "Ten telefon nie jest już połączony.",
      push_delivery_refused: "Usługa powiadomień odmówiła wysłania.",
      push_device_gone: "Ten telefon nie przyjmuje już powiadomień. Włącz je ponownie w aplikacji.",
      push_device_missing: "Ten telefon nie jest już zarejestrowany. Włącz ponownie powiadomienia w aplikacji.",
      push_not_allowed: "Timon potrzebuje zgody administratora, aby połączyć się z usługą powiadomień.",
      push_provider_unavailable: "Usługa powiadomień nie odpowiada.",
      push_rate_limited: "Odczekaj dziesięć sekund przed kolejnym testem.",
      push_storage_unreadable: "Nie można odczytać rejestracji telefonów. W aplikacji wyłącz powiadomienia i włącz je ponownie.",
      push_unavailable: "Powiadomienia są niedostępne.",
      refused: "Timon odmówił utworzenia dostępu.",
      relay_denied: "Timon potrzebuje zgody administratora, aby połączyć się z tym przekaźnikiem.",
      relay_dns: "Timon nie może znaleźć adresu przekaźnika. Najpierw sprawdź połączenie tego komputera. Zupełnie nowy adres może zacząć działać dopiero po pewnym czasie, do 30 minut. Timon próbuje dalej.",
      relay_missing: "Przekaźnik Timon nie jest jeszcze dostępny. Wybierz inne połączenie.",
      relay_private: "Adres przekaźnika prowadzi teraz do sieci prywatnej, a na to Timon nie pozwala.",
      relay_unreachable: "Przekaźnik nie odpowiada. Timon sam próbuje dalej.",
      repair_not_needed: "Tożsamość tej maszyny można znów odczytać.",
      request_invalid: "To żądanie jest nieprawidłowe. Odśwież stronę.",
      setup_required: "Timon nie mógł zapisać klucza tej maszyny w swoim sejfie. Sprawdź „Sekrety” w Timon i spróbuj ponownie.",
      terminal_disabled: "Sprawdź, czy wbudowany terminal jest włączony w Timon i czy to konto może go otworzyć.",
      terminal_refused: "Pozostaw aplikację otwartą na telefonie. Na komputerze otwórz Timon na tym samym koncie i sprawdź, który telefon jest wybrany.",
      terminal_unavailable: "Terminal jest niedostępny na tym telefonie. Odśwież stronę.",
      too_many_codes: "Zażądano zbyt wielu kodów. Poczekaj kilka minut.",
      too_many_errors: "Trzy błędne próby: żądanie anulowano. Pokaż nowy kod QR.",
      too_many_phones: "Połączono już dwadzieścia telefonów. Najpierw odłącz jeden z nich.",
      unknown: "Operacja nie powiodła się ({code}).",
      unreachable: "Timon nie odpowiada. Sprawdź, czy działa na tym komputerze."
    }
  }
};

// locales/pt-BR.json
var pt_BR_default = {
  mobileApp: {
    switch: "App móvel",
    lead: "Acompanhe seus agentes e responda a eles pelo app do Timon, no seu iPhone ou celular Android.",
    warning: "Um celular conectado pode comandar seus agentes e, portanto, agir neste computador. Conecte somente os seus.",
    administrator: "Somente um administrador conectado diretamente neste computador pode ativar o acesso ou mudar a conexão.",
    loading: "Carregando…",
    retry: "Tentar novamente",
    cancel: "Cancelar",
    allowHost: "Permitir {host}",
    lastAnswer: "Última resposta do relay: {date}.",
    status: {
      off: "Desativado",
      tailscale: "Ativado, pela sua rede Tailscale",
      waiting: "Colocando seu relay no ar…",
      setup: "Conclua a conexão abaixo",
      connected: "Conectado ao relay",
      stopped: "Conexão interrompida",
      connecting: "Conectando ao relay…",
      unpublished: "Ainda não publicado na sua rede Tailscale"
    },
    off: {
      title: "Desativar o app móvel?",
      confirm: "Desativar",
      relay: "Os celulares que passam pelo relay não conseguirão mais acessar este computador. Eles continuam pareados e voltam a funcionar quando você reativar o acesso.",
      direct: "Os celulares que acessam o Timon diretamente, pelo Tailscale ou pelo endereço dele, mantêm o acesso: para cortá-lo, desconecte-os um a um.",
      silent: "Enquanto ele estiver desativado, nenhum celular recebe notificações."
    },
    connection: {
      title: "Conexão",
      relay: "Relay: {host}. As mensagens passam por ele criptografadas de ponta a ponta: ele não consegue lê-las.",
      change: "Mudar de conexão",
      changeTitle: "Mudar para “{name}”?",
      changeEffects: "Os celulares pareados pelo relay atual precisarão escanear um novo código QR.",
      meanwhile: "“{name}” continua em uso até você terminar.",
      shared: {
        name: "Relay do Timon",
        why: "O mais simples: nada para instalar.",
        coming: "Em breve."
      },
      tailscale: {
        name: "Tailscale",
        why: "Sem relay, na sua rede privada.",
        need: "O Tailscale precisa estar ativo neste computador e no celular, com a mesma conta. Funciona em casa e fora dela."
      },
      cloudflare: {
        name: "Meu Cloudflare",
        why: "Seu próprio relay, que o Timon instala na sua conta gratuita."
      },
      addressTitle: "Mudar o endereço do relay?"
    },
    cloudflare: {
      step1: "Crie uma chave do Cloudflare",
      open: "Abrir o Cloudflare",
      how: "Não mude nada: vá para o resumo, crie o token e copie-o.",
      signUp: "Ainda não tem conta?",
      step2: "Cole a chave",
      check: "Verificar",
      step3: "Instale o relay",
      account: "Na conta {name}. O Timon não guarda a chave.",
      accountChoose: "Conta do Cloudflare",
      install: "Instalar meu relay",
      installing: "Instalando…",
      otherKey: "Usar outra chave",
      waitingTitle: "Colocando o relay no ar…",
      waiting: "Costuma levar de 1 a 5 minutos. Você pode fechar esta página: o acesso será ativado automaticamente.",
      waitingLong: "Está demorando mais do que o normal. O Timon continua tentando sozinho.",
      redo: "Reinstalar o relay"
    },
    connect: {
      start: "Conectar um celular",
      again: "Mostrar um novo código QR",
      qrLabel: "Código QR de conexão",
      copyLink: "Copiar o link",
      linkCopied: "Link copiado",
      scan: "Abra o app do Timon e escaneie este código QR.",
      scanHint: "O celular mostrará então seis dígitos para digitar aqui. O código QR funciona uma única vez e expira após 5 minutos.",
      tailscaleHint: "Este código funciona uma única vez e expira às {time}, mesmo oculto. Ele basta para conectar um celular: não o mostre a ninguém.",
      digits: "Digite os seis dígitos exibidos em “{name}”.",
      wrongDigits: "Dígitos incorretos. {left, plural, one {Resta # tentativa} other {Restam # tentativas}}.",
      noDigits: "Se o seu celular não mostrar nenhum dígito, cancele: outra pessoa escaneou este código.",
      confirm: "Conectar este celular",
      done: "“{name}” está conectado.",
      busy: "Outra conta está conectando um celular. Aguarde um momento.",
      unpublished: "O Timon ainda não está publicado na sua rede Tailscale. Peça a um administrador que faça isso nesta aba.",
      hide: "Ocultar",
      connecting: "Conectando “{name}”…"
    },
    phones: {
      title: "Seus celulares",
      empty: "Nenhum celular conectado ainda.",
      unnamed: "Celular",
      otherAccount: "Outra conta",
      waiting: "Aguardando o celular…",
      relay: "Pelo relay · Conectado em {date}",
      tailscale: "Pelo Tailscale · Última atividade {date}",
      direct: "Pelo endereço · Última atividade {date}",
      directAway: "Pelo endereço · Offline",
      number: "Nº {code}",
      disconnect: "Desconectar",
      disconnectTitle: "Desconectar “{name}”?",
      disconnectEffects: "Para conectá-lo novamente, será preciso escanear um novo código QR.",
      disconnected: "“{name}” está desconectado",
      terminal: "Terminal remoto",
      terminalFor: "Terminal remoto para {name}",
      terminalOn: "Permitido, se o terminal integrado do Timon estiver disponível",
      terminalOff: "Bloqueado neste celular",
      allow: "Permitir",
      terminalTitle: "Permitir o terminal em “{name}”?",
      terminalWarning: "Este celular poderá ler os terminais e executar comandos com os direitos da conta do sistema que executa o Timon, mesmo fora do projeto.",
      directHint: "Primeiro, compare o número com o que aparece nas configurações do app.",
      directCheck: "O número {code} deve aparecer nas configurações do app em “{name}”.",
      directLeave: "Um celular conectado pelo endereço é removido no próprio app: saia da conta nas configurações dele.",
      revoked: "Acesso removido",
      otherRelay: "Pareado por um relay que não está em uso"
    },
    notifications: {
      title: "Notificações",
      hint: "O celular avisa quando um agente faz uma pergunta ou termina a resposta, sem nunca mostrar o texto.",
      empty: "Nenhum celular registrado. Ative os alertas nas configurações do app.",
      device: "Celular registrado em {date}",
      never: "Nada enviado ainda",
      accepted: "Último envio aceito {when}",
      failed: "O último envio falhou {when}. {reason}",
      test: "Testar",
      sent: "Teste enviado. Se ele não chegar, verifique se o celular permite as notificações do app.",
      named: "{name} · Registrado em {date}",
      paused: "Em pausa enquanto o app móvel estiver desativado.",
      remove: "Remover",
      removeTitle: "Parar de enviar notificações a este celular?",
      removeEffects: "Para voltar a receber notificações, desative os alertas e ative-os novamente nas configurações do app."
    },
    plugins: {
      title: "Plugins no seu celular",
      hint: "Sua escolha vale para todos os celulares da sua conta.",
      empty: "Nenhum plugin ativo tem uma tela para o celular.",
      failed: "Não foi possível ler ou alterar suas escolhas."
    },
    repair: {
      hint: "Primeiro, tente novamente. Se nada mudar, um administrador pode recomeçar com uma nova identidade: será preciso conectar de novo os celulares pareados por um relay.",
      start: "Recomeçar do zero",
      confirm: "Criar uma nova identidade?",
      effects: "{count, plural, =0 {Nenhum celular será desconectado.} one {Um celular será desconectado e precisará escanear um novo código QR.} other {# celulares serão desconectados e precisarão escanear um novo código QR.}} Com “Meu Cloudflare”, também será preciso reinstalar o relay."
    },
    errors: {
      administrator_required: "Somente um administrador conectado diretamente neste computador pode fazer isso.",
      cloudflare_denied: "O Timon precisa da autorização de um administrador para acessar o Cloudflare.",
      cloudflare_failed: "O Cloudflare não conseguiu instalar o relay. Tente novamente em alguns minutos.",
      cloudflare_no_account: "Esta chave não dá acesso a nenhuma conta do Cloudflare. Crie-a novamente e mantenha as permissões já selecionadas.",
      cloudflare_subdomain: "Não foi possível criar seu endereço workers.dev. Abra Workers & Pages no Cloudflare, escolha um subdomínio e tente novamente.",
      cloudflare_token: "O Cloudflare recusou esta chave. Crie uma nova com “Abrir o Cloudflare” e cole-a por inteiro.",
      cloudflare_unreachable: "Não é possível acessar o Cloudflare a partir deste computador. Verifique a conexão e tente novamente.",
      code_refused: "O Timon se recusou a criar o acesso.",
      expired: "O tempo acabou. Mostre um novo código QR.",
      here_required: "Conecte o celular diretamente neste computador: o Timon não permite isso por outro computador nem por um dispositivo conectado.",
      host_not_allowed: "Este relay não aceita este computador.",
      host_replaced: "Outro computador está usando a mesma identidade: a conexão foi interrompida aqui. Desative o app móvel no outro computador e tente novamente.",
      identity_unreadable: "O Timon não consegue mais ler a chave que protege a identidade deste computador. Nada foi apagado nem substituído.",
      internal: "Algo falhou no Timon. Tente novamente.",
      login_invalid: "O relay recusou este computador.",
      not_confirmed: "O celular não concluiu a conexão: o acesso dele foi removido.",
      not_connected: "Ainda não conectado ao relay. Tente novamente em alguns segundos.",
      pairing_busy: "Outra conta está conectando um celular. Aguarde um momento.",
      pairing_expired: "O tempo acabou. Mostre um novo código QR.",
      person_required: "Somente quem entrou no Timon com uma conta pode fazer isso.",
      phone_not_found: "Este celular não está mais conectado.",
      push_delivery_refused: "O serviço de notificações recusou o envio.",
      push_device_gone: "Este celular não aceita mais notificações. Ative os alertas novamente no app.",
      push_device_missing: "Este celular não está mais registrado. Ative os alertas novamente no app.",
      push_not_allowed: "O Timon precisa da autorização de um administrador para acessar o serviço de notificações.",
      push_provider_unavailable: "O serviço de notificações não está respondendo.",
      push_rate_limited: "Aguarde dez segundos antes de fazer outro teste.",
      push_storage_unreadable: "Não é possível ler os registros dos celulares. No app, desative os alertas e ative-os novamente.",
      push_unavailable: "As notificações estão indisponíveis.",
      refused: "O Timon se recusou a criar o acesso.",
      relay_denied: "O Timon precisa da autorização de um administrador para acessar este relay.",
      relay_dns: "O Timon não encontra o endereço do relay. Verifique primeiro a conexão deste computador. Um endereço recém-criado pode levar até 30 minutos para aparecer. O Timon continua tentando.",
      relay_missing: "O relay do Timon ainda não está disponível. Escolha outra conexão.",
      relay_private: "O endereço do relay agora leva a uma rede privada, o que o Timon recusa.",
      relay_unreachable: "O relay não está respondendo. O Timon continua tentando sozinho.",
      repair_not_needed: "A identidade deste computador pode ser lida novamente.",
      request_invalid: "Esta solicitação não é válida. Recarregue a página.",
      setup_required: "O Timon não conseguiu guardar a chave deste computador no cofre de segredos. Confira a seção Segredos do Timon e tente novamente.",
      terminal_disabled: "Verifique se o terminal integrado está ativado no Timon e se esta conta pode abri-lo.",
      terminal_refused: "Mantenha o app aberto no celular. No computador, abra o Timon com a mesma conta e confira qual celular você escolheu.",
      terminal_unavailable: "O terminal está indisponível neste celular. Recarregue a página.",
      too_many_codes: "Muitos códigos solicitados. Aguarde alguns minutos.",
      too_many_errors: "Três tentativas erradas: solicitação cancelada. Mostre um novo código QR.",
      too_many_phones: "Já há vinte celulares conectados. Desconecte um primeiro.",
      unknown: "A operação falhou ({code}).",
      unreachable: "O Timon não está respondendo. Verifique se ele está em execução neste computador."
    }
  }
};

// locales/zh-CN.json
var zh_CN_default = {
  mobileApp: {
    switch: "移动应用",
    lead: "在 iPhone 或 Android 手机上的 Timon 应用中，查看智能体的进展并回复它们。",
    warning: "已连接的手机可以操控你的智能体，从而在此计算机上执行操作。请只连接你自己的手机。",
    administrator: "只有直接在此计算机上登录的管理员才能开启访问或更改连接。",
    loading: "正在加载…",
    retry: "重试",
    cancel: "取消",
    allowHost: "允许 {host}",
    lastAnswer: "中继上次响应时间：{date}。",
    status: {
      off: "已关闭",
      tailscale: "已开启，通过你的 Tailscale 网络",
      waiting: "你的中继正在上线…",
      setup: "请在下方完成连接设置",
      connected: "已连接到中继",
      stopped: "连接已停止",
      connecting: "正在连接中继…",
      unpublished: "尚未发布到你的 Tailscale 网络"
    },
    off: {
      title: "要关闭移动应用吗？",
      confirm: "关闭",
      relay: "通过中继连接的手机将无法再访问此计算机。配对会保留，重新开启访问后即可恢复连接。",
      direct: "通过 Tailscale 或地址直接连接 Timon 的手机仍可访问。如需停止访问，请逐一断开连接。",
      silent: "关闭期间，任何手机都不会收到通知。"
    },
    connection: {
      title: "连接",
      relay: "中继：{host}。消息经过中继时全程端到端加密，中继无法读取内容。",
      change: "更改连接",
      changeTitle: "要切换到“{name}”吗？",
      changeEffects: "通过当前中继配对的手机需要扫描新的二维码。",
      meanwhile: "完成之前，仍会使用“{name}”。",
      shared: {
        name: "Timon 中继",
        why: "最简单，无需安装任何东西。",
        coming: "即将推出。"
      },
      tailscale: {
        name: "Tailscale",
        why: "不经过中继，使用你的私有网络。",
        need: "此计算机和手机都必须开启 Tailscale，并使用同一个账号。在家和外出时均可使用。"
      },
      cloudflare: {
        name: "我的 Cloudflare",
        why: "你专属的中继，由 Timon 在你的免费账号上搭建。"
      },
      addressTitle: "要更改中继地址吗？"
    },
    cloudflare: {
      step1: "创建 Cloudflare 密钥",
      open: "打开 Cloudflare",
      how: "无需更改任何内容：前往摘要页，创建令牌，然后复制。",
      signUp: "还没有账号？",
      step2: "粘贴密钥",
      check: "检查密钥",
      step3: "搭建中继",
      account: "将在 {name} 账号上搭建。Timon 不会保留该密钥。",
      accountChoose: "Cloudflare 账号",
      install: "搭建我的中继",
      installing: "正在搭建…",
      otherKey: "使用其他密钥",
      waitingTitle: "中继正在上线…",
      waiting: "通常需要 1 到 5 分钟。你可以关闭此页面，访问会自动开启。",
      waitingLong: "用时比平常更长。Timon 会自动继续尝试。",
      redo: "重新搭建中继"
    },
    connect: {
      start: "连接手机",
      again: "显示新的二维码",
      qrLabel: "连接二维码",
      copyLink: "复制链接",
      linkCopied: "链接已复制",
      scan: "打开 Timon 应用，扫描此二维码。",
      scanHint: "手机随后会显示六位数字，请在此处输入。此二维码只能使用一次，5 分钟后过期。",
      tailscaleHint: "此二维码只能使用一次，有效期至 {time}，隐藏后仍然有效。仅凭它就能连接手机，请勿向任何人展示。",
      digits: "请输入“{name}”上显示的六位数字。",
      wrongDigits: "数字不正确。{left, plural, other {还可以尝试 # 次}}。",
      noDigits: "如果你的手机没有显示数字，请取消：扫描此二维码的是其他人。",
      confirm: "连接此手机",
      done: "“{name}”已连接。",
      busy: "另一个账号正在连接手机，请稍候。",
      unpublished: "Timon 尚未发布到你的 Tailscale 网络。请联系管理员在此标签页中完成发布。",
      hide: "隐藏",
      connecting: "正在连接“{name}”…"
    },
    phones: {
      title: "你的手机",
      empty: "尚未连接任何手机。",
      unnamed: "手机",
      otherAccount: "其他账号",
      waiting: "正在等待手机…",
      relay: "通过中继 · 连接时间：{date}",
      tailscale: "通过 Tailscale · 上次在线：{date}",
      direct: "通过地址 · 上次在线：{date}",
      directAway: "通过地址 · 离线",
      number: "编号 {code}",
      disconnect: "断开连接",
      disconnectTitle: "要断开与“{name}”的连接吗？",
      disconnectEffects: "如需重新连接，必须扫描新的二维码。",
      disconnected: "已断开与“{name}”的连接",
      terminal: "远程终端",
      terminalFor: "{name} 的远程终端",
      terminalOn: "已允许（需要 Timon 的内置终端可用）",
      terminalOff: "已禁止此手机使用",
      allow: "允许",
      terminalTitle: "要允许“{name}”使用终端吗？",
      terminalWarning: "此手机将能够读取终端内容，并以运行 Timon 的系统账号的权限执行命令，即使在项目之外也可以。",
      directHint: "请先核对此编号与应用设置中显示的编号是否一致。",
      directCheck: "“{name}”的应用设置中必须显示编号 {code}。",
      directLeave: "如需移除通过地址登录的手机，请在该手机的应用设置中退出登录。",
      revoked: "访问权限已撤销",
      otherRelay: "配对时使用的中继目前未启用"
    },
    notifications: {
      title: "通知",
      hint: "智能体提问或完成回复时，手机会通知你，但绝不会显示具体内容。",
      empty: "没有已登记的手机。请在应用设置中开启通知。",
      device: "{date} 登记的手机",
      never: "尚未发送任何通知",
      accepted: "上次通知：已受理（{when}）",
      failed: "上次通知：发送失败（{when}）。{reason}",
      test: "测试",
      sent: "测试通知已发送。如果没有收到，请检查手机是否允许此应用发送通知。",
      named: "{name} · 登记日期：{date}",
      paused: "移动应用关闭期间，通知会暂停。",
      remove: "移除",
      removeTitle: "要停止向此手机发送通知吗？",
      removeEffects: "如需重新接收通知，请在应用设置中先关闭通知，再重新开启。"
    },
    plugins: {
      title: "手机上的插件",
      hint: "你的选择适用于你账号下的所有手机。",
      empty: "已启用的插件都没有手机界面。",
      failed: "无法读取或更改你的选择。"
    },
    repair: {
      hint: "请先重试。如果仍无变化，管理员可以用新的身份重新开始，之后需要重新连接所有通过中继配对的手机。",
      start: "重新开始",
      confirm: "要创建新的身份吗？",
      effects: "{count, plural, =0 {不会断开任何手机。} other {# 部手机将断开连接，需要扫描新的二维码。}}如果使用“我的 Cloudflare”，还需要重新搭建中继。"
    },
    errors: {
      administrator_required: "只有直接在此计算机上登录的管理员才能执行此操作。",
      cloudflare_denied: "Timon 需要管理员同意才能连接 Cloudflare。",
      cloudflare_failed: "Cloudflare 未能搭建中继。请几分钟后重试。",
      cloudflare_no_account: "此密钥无法打开任何 Cloudflare 账号。请重新创建密钥，并保留已选中的权限。",
      cloudflare_subdomain: "无法创建你的 workers.dev 地址。请在 Cloudflare 中打开 Workers & Pages，选择一个子域名，然后重试。",
      cloudflare_token: "Cloudflare 拒绝了此密钥。请通过“打开 Cloudflare”创建新密钥，然后完整粘贴。",
      cloudflare_unreachable: "此计算机无法连接 Cloudflare。请检查网络连接，然后重试。",
      code_refused: "Timon 拒绝创建访问权限。",
      expired: "已超时。请显示新的二维码。",
      here_required: "请直接在此计算机上连接手机。通过另一台计算机或已连接的设备操作时，Timon 会拒绝。",
      host_not_allowed: "此中继不接受此计算机。",
      host_replaced: "另一台计算机正在使用相同的身份，因此此处的连接已停止。请在那台计算机上关闭移动应用，然后重试。",
      identity_unreadable: "Timon 无法再读取保护此计算机身份的密钥。没有任何内容被清除或替换。",
      internal: "Timon 出现问题，请重试。",
      login_invalid: "中继拒绝了此计算机。",
      not_confirmed: "手机未完成连接，其访问权限已撤销。",
      not_connected: "尚未连接到中继。请几秒钟后重试。",
      pairing_busy: "另一个账号正在连接手机，请稍候。",
      pairing_expired: "已超时。请显示新的二维码。",
      person_required: "只有已登录 Timon 的用户才能执行此操作。",
      phone_not_found: "此手机已不再连接。",
      push_delivery_refused: "通知服务拒绝发送。",
      push_device_gone: "此手机不再接收通知。请在应用中重新开启通知。",
      push_device_missing: "此手机已不在登记列表中。请在应用中重新开启通知。",
      push_not_allowed: "Timon 需要管理员同意才能连接通知服务。",
      push_provider_unavailable: "通知服务没有响应。",
      push_rate_limited: "请等待 10 秒后再测试。",
      push_storage_unreadable: "无法读取手机的登记信息。请在应用中先关闭通知，再重新开启。",
      push_unavailable: "通知不可用。",
      refused: "Timon 拒绝创建访问权限。",
      relay_denied: "Timon 需要管理员同意才能连接此中继。",
      relay_dns: "Timon 找不到中继地址。请先检查此计算机的网络连接。全新的地址最长可能需要 30 分钟才能生效。Timon 会继续尝试。",
      relay_missing: "Timon 中继目前尚不可用。请选择其他连接方式。",
      relay_private: "中继地址现在指向专用网络，Timon 会拒绝连接。",
      relay_unreachable: "中继没有响应。Timon 会自动继续尝试。",
      repair_not_needed: "此计算机的身份已可重新读取。",
      request_invalid: "此请求无效。请刷新页面。",
      setup_required: "Timon 无法将此计算机的密钥保存到保险库。请检查 Timon 的“密钥与凭据”设置，然后重试。",
      terminal_disabled: "请确认 Timon 已启用内置终端，并且此账号有权打开它。",
      terminal_refused: "请在手机上保持应用打开。在计算机上，用同一个账号打开 Timon，并检查所选的手机是否正确。",
      terminal_unavailable: "此手机上无法使用终端。请刷新页面。",
      too_many_codes: "请求二维码的次数过多，请等待几分钟。",
      too_many_errors: "已输错三次，请求已取消。请显示新的二维码。",
      too_many_phones: "已连接 20 部手机。请先断开其中一部。",
      unknown: "操作失败（{code}）。",
      unreachable: "Timon 没有响应。请检查它是否正在此计算机上运行。"
    }
  }
};

// src/strings.ts
var t = createTranslator({ de: de_default, en: en_default, es: es_default, fr: fr_default, it: it_default, ja: ja_default, ko: ko_default, nl: nl_default, pl: pl_default, "pt-BR": pt_BR_default, "zh-CN": zh_CN_default });
var KNOWN = en_default.mobileApp.errors;
function explain(code) {
  return code !== "unknown" && Object.hasOwn(KNOWN, code) ? t(`mobileApp.errors.${code}`) : t("mobileApp.errors.unknown", { code });
}
function isExplained(code) {
  return Object.hasOwn(KNOWN, code);
}

// src/parts.tsx
var CARD = "rounded-md bg-muted/30 px-3 py-2.5";
var HINT = "max-w-[65ch] text-[12px] leading-snug text-muted-foreground";
var ACTION = "h-7 text-[12px] [@media_(pointer:coarse)]:h-11";
var FIELD = "h-8 w-full min-w-0 rounded-md border border-border bg-field-page px-2 text-[12.5px] [@media_(pointer:coarse)]:h-11 [@media_(pointer:coarse)]:text-[16px]";
var LINK = "text-foreground underline underline-offset-4";
function Section({ title, hint, action, children }) {
  const id = useId();
  return /* @__PURE__ */ createElement("section", { "aria-labelledby": id, className: "space-y-2" }, /* @__PURE__ */ createElement("div", { className: "flex flex-wrap items-start justify-between gap-2" }, /* @__PURE__ */ createElement("div", { className: "min-w-0 space-y-0.5" }, /* @__PURE__ */ createElement("h3", { id, className: "text-[13px] font-medium" }, title), hint && /* @__PURE__ */ createElement("p", { className: HINT }, hint)), action), children);
}
function Notice({ tone, children }) {
  return /* @__PURE__ */ createElement("div", { role: "alert", className: `space-y-2 rounded-md px-3 py-2.5 text-[12px] leading-snug ${tone === "blocked" ? "bg-destructive/10" : "bg-warning/10"}` }, children);
}
function SwitchRow({ title, hint, label, checked: checked2, disabled, onChange }) {
  const id = useId();
  return /* @__PURE__ */ createElement("div", { className: "flex items-start justify-between gap-3" }, /* @__PURE__ */ createElement("label", { htmlFor: id, className: "min-w-0 flex-1 cursor-pointer leading-snug" }, /* @__PURE__ */ createElement("span", { className: "block text-[12.5px] font-medium" }, title), hint && /* @__PURE__ */ createElement("span", { className: "block text-[11.5px] text-muted-foreground" }, hint)), /* @__PURE__ */ createElement(Switch, { id, checked: checked2, disabled: disabled ?? false, "aria-label": label ?? title, onCheckedChange: onChange }));
}
function QrCard({ link, busy, leave, onLeave, children }) {
  const { side, path } = drawQr(link);
  const steps = useRef(null);
  useEffect(() => {
    steps.current?.focus();
  }, []);
  const copy = async () => {
    if (await copyToClipboard(link)) toast.success(t("mobileApp.connect.linkCopied"));
  };
  return /* @__PURE__ */ createElement("div", { className: "flex flex-col items-start gap-4 sm:flex-row" }, /* @__PURE__ */ createElement("svg", { viewBox: `0 0 ${side} ${side}`, role: "img", "aria-label": t("mobileApp.connect.qrLabel"), shapeRendering: "crispEdges", className: "size-52 shrink-0 rounded-md" }, /* @__PURE__ */ createElement("rect", { width: side, height: side, fill: "#fff" }), /* @__PURE__ */ createElement("path", { d: path, fill: "#000" })), /* @__PURE__ */ createElement("div", { className: "min-w-0 flex-1 space-y-3" }, /* @__PURE__ */ createElement("div", { ref: steps, tabIndex: -1, className: "space-y-3 outline-none" }, children), /* @__PURE__ */ createElement("div", { className: "flex flex-wrap gap-2" }, /* @__PURE__ */ createElement(Button, { type: "button", size: "sm", variant: "outline", className: ACTION, onClick: () => void copy() }, t("mobileApp.connect.copyLink")), /* @__PURE__ */ createElement(Button, { type: "button", size: "sm", variant: "ghost", className: ACTION, disabled: busy, onClick: onLeave }, leave))));
}
function useAct(after) {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const act = useCallback(async (run) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await run();
    } catch (error) {
      toast.error(explain(codeOf(error)));
    } finally {
      await after();
      running.current = false;
      setBusy(false);
    }
  }, [after]);
  return { busy, act };
}

// src/connect-phone.tsx
async function newCode() {
  const result = await issuePairingCode();
  if (!result.ok) throw new CallError(result.error ?? `http_${result.status}`);
  return result.value;
}
async function tailnetAddress() {
  const response = await fetch("/api/ui/webui-access", { cache: "no-store" });
  if (!response.ok) throw new CallError(`http_${response.status}`);
  const address = pairingAddress(await response.json());
  return address?.startsWith("https://") ? address : null;
}
function ThroughRelay({ state, busy, act }) {
  const [link, setLink] = useState2(null);
  const [digits, setDigits] = useState2("");
  const cancelled = useRef2(false);
  const { pairing } = state;
  const { step } = pairing;
  const [seen, setSeen] = useState2(false);
  const underWay = isPairing(pairing);
  useEffect2(() => {
    if (underWay) setSeen(true);
  }, [underWay]);
  const ended = seen && isExplained(step);
  const name = "name" in pairing ? pairing.name ?? "" : "";
  const left = "left" in pairing ? pairing.left ?? 3 : 3;
  const start = () => act(async () => {
    setDigits("");
    setLink(await call("POST", "/pairing"));
  });
  const cancel = () => act(async () => {
    cancelled.current = true;
    setLink(null);
    await call("DELETE", "/pairing");
  });
  const confirm = (event) => {
    event.preventDefault();
    void act(async () => {
      if (step !== "checked") {
        const check = await call("POST", "/pairing/digits", { digits });
        if (!check.ok) {
          setDigits("");
          return;
        }
      }
      const { code } = await newCode();
      try {
        await call("POST", "/pairing/finish", { code });
      } catch (error) {
        await call("DELETE", "/pairing").catch(() => void 0);
        throw error;
      } finally {
        setLink(null);
      }
    });
  };
  if (step === "redeeming") {
    return /* @__PURE__ */ createElement2("div", { className: `${CARD} space-y-3` }, /* @__PURE__ */ createElement2("p", { role: "status", className: "text-[12.5px] font-medium" }, t("mobileApp.connect.connecting", { name })), /* @__PURE__ */ createElement2(Button2, { type: "button", size: "sm", variant: "ghost", className: ACTION, disabled: busy, onClick: () => void cancel() }, t("mobileApp.cancel")));
  }
  if (step === "digits" || step === "checked") {
    return /* @__PURE__ */ createElement2("form", { onSubmit: confirm, className: `${CARD} space-y-3` }, /* @__PURE__ */ createElement2("label", { className: "block space-y-2 text-[12.5px] font-medium" }, /* @__PURE__ */ createElement2("span", { className: "block" }, t("mobileApp.connect.digits", { name })), /* @__PURE__ */ createElement2(
      "input",
      {
        inputMode: "numeric",
        autoComplete: "off",
        autoFocus: true,
        maxLength: 6,
        value: digits,
        onChange: (event) => setDigits(event.target.value.replace(/\D/g, "")),
        className: "block h-12 w-48 rounded-md border border-border bg-field-page px-3 text-center text-2xl font-semibold tracking-[0.25em] tabular-nums"
      }
    )), left < 3 && /* @__PURE__ */ createElement2("p", { role: "alert", className: "text-[12px] text-destructive" }, t("mobileApp.connect.wrongDigits", { left })), /* @__PURE__ */ createElement2("p", { className: HINT }, t("mobileApp.connect.noDigits")), /* @__PURE__ */ createElement2("div", { className: "flex flex-wrap gap-2" }, /* @__PURE__ */ createElement2(Button2, { type: "submit", size: "sm", className: ACTION, disabled: busy || digits.length !== 6 }, t("mobileApp.connect.confirm")), /* @__PURE__ */ createElement2(Button2, { type: "button", size: "sm", variant: "ghost", className: ACTION, disabled: busy, onClick: () => void cancel() }, t("mobileApp.cancel"))));
  }
  if (step === "scan" && link && "until" in pairing && pairing.until === link.until) {
    return /* @__PURE__ */ createElement2("div", { className: CARD }, /* @__PURE__ */ createElement2(QrCard, { link: link.qr, busy, leave: t("mobileApp.cancel"), onLeave: () => void cancel() }, /* @__PURE__ */ createElement2("p", { className: "text-[12.5px] font-medium" }, t("mobileApp.connect.scan")), /* @__PURE__ */ createElement2("p", { className: HINT }, t("mobileApp.connect.scanHint"))));
  }
  return /* @__PURE__ */ createElement2("div", { className: "space-y-2 outline-none", tabIndex: -1, ref: (box) => {
    if (box && cancelled.current) {
      cancelled.current = false;
      box.focus();
    }
  } }, step === "busy" && /* @__PURE__ */ createElement2("p", { role: "status", className: HINT }, t("mobileApp.connect.busy")), ended && /* @__PURE__ */ createElement2(Notice, { tone: "action" }, /* @__PURE__ */ createElement2("p", null, explain(step))), /* @__PURE__ */ createElement2(Button2, { type: "button", size: "sm", className: ACTION, disabled: busy || step === "busy", onClick: () => void start() }, t(underWay || ended ? "mobileApp.connect.again" : "mobileApp.connect.start")));
}
function OverTailscale({ state, own, onAddress, busy, act }) {
  const [code, setCode] = useState2(null);
  const [hidden, setHidden] = useState2(false);
  const [arrived, setArrived] = useState2(null);
  const [unpublished, setUnpublished] = useState2(false);
  const [now, setNow] = useState2(() => Date.now());
  const known = useRef2(null);
  useEffect2(() => {
    if (!code) return;
    const timer = setInterval(() => setNow(Date.now()), 1e3);
    return () => clearInterval(timer);
  }, [code]);
  useEffect2(() => {
    if (!code || !own) return;
    if (!known.current) {
      known.current = new Set(own.map((device) => device.id));
      return;
    }
    const phone = own.find((device) => !known.current?.has(device.id));
    if (!phone) return;
    setCode(null);
    setArrived(phone.id);
  }, [code, own]);
  const show = async (address) => {
    const { code: secret, expiresAt } = await newCode();
    known.current = own && new Set(own.map((device) => device.id));
    setNow(Date.now());
    setUnpublished(false);
    setHidden(false);
    setArrived(null);
    onAddress(address);
    setCode({ link: `${new URL(address).origin}/connect#v=1&c=${encodeURIComponent(secret)}`, until: expiresAt });
  };
  const start = async () => {
    if (code && code.until > Date.now()) {
      setHidden(false);
      return;
    }
    await act(async () => {
      const address = await tailnetAddress();
      if (address) await show(address);
      else setUnpublished(true);
    });
  };
  if (code && code.until > now && !hidden) {
    return /* @__PURE__ */ createElement2("div", { className: CARD }, /* @__PURE__ */ createElement2(QrCard, { link: code.link, busy: false, leave: t("mobileApp.connect.hide"), onLeave: () => setHidden(true) }, /* @__PURE__ */ createElement2("p", { className: "text-[12.5px] font-medium" }, t("mobileApp.connect.scan")), /* @__PURE__ */ createElement2("p", { className: HINT }, t("mobileApp.connect.tailscaleHint", { time: formatTime(code.until, { timeStyle: "short" }) }))));
  }
  if (unpublished) {
    return /* @__PURE__ */ createElement2("div", { className: `${CARD} space-y-2` }, state.administers ? /* @__PURE__ */ createElement2(MakeReachable, { onAddress: (address) => void act(() => show(address)) }) : /* @__PURE__ */ createElement2(Fragment, null, /* @__PURE__ */ createElement2("p", { className: HINT }, t("mobileApp.connect.unpublished")), /* @__PURE__ */ createElement2(Button2, { type: "button", size: "sm", variant: "outline", className: ACTION, disabled: busy, onClick: () => void start() }, t("mobileApp.retry"))));
  }
  const newcomer = own?.find((device) => device.id === arrived);
  const expired = code !== null && code.until <= now;
  return /* @__PURE__ */ createElement2("div", { className: "space-y-2" }, newcomer && /* @__PURE__ */ createElement2("p", { role: "status", className: "text-[12px]" }, t("mobileApp.connect.done", { name: newcomer.name })), expired && /* @__PURE__ */ createElement2(Notice, { tone: "action" }, /* @__PURE__ */ createElement2("p", null, explain("expired"))), /* @__PURE__ */ createElement2(Button2, { type: "button", size: "sm", className: ACTION, disabled: busy, autoFocus: hidden, onClick: () => void start() }, t(expired ? "mobileApp.connect.again" : "mobileApp.connect.start")));
}
function ConnectPhone({ own, onAddress, ...props }) {
  if (!props.state.here) return /* @__PURE__ */ createElement2("p", { className: HINT }, explain("here_required"));
  return props.state.via === "tailscale" && !isPairing(props.state.pairing) ? /* @__PURE__ */ createElement2(OverTailscale, { ...props, own, onAddress }) : /* @__PURE__ */ createElement2(ThroughRelay, { ...props });
}

// src/connection-choice.tsx
import { createElement as createElement9, useEffect as useEffect4, useState as useState5 } from "react";
import { cn as cn2 } from "@timon/ui";

// src/cloudflare-steps.tsx
import { createElement as createElement6, Fragment as Fragment3, useEffect as useEffect3, useRef as useRef3, useState as useState4 } from "react";

// ../../app/node_modules/lucide-react/dist/esm/createLucideIcon.js
import { forwardRef as forwardRef2, createElement as createElement4 } from "react";

// ../../app/node_modules/lucide-react/dist/esm/shared/src/utils.js
var toKebabCase = (string) => string.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
var mergeClasses = (...classes) => classes.filter((className, index, array) => {
  return Boolean(className) && className.trim() !== "" && array.indexOf(className) === index;
}).join(" ").trim();

// ../../app/node_modules/lucide-react/dist/esm/Icon.js
import { forwardRef, createElement as createElement3 } from "react";

// ../../app/node_modules/lucide-react/dist/esm/defaultAttributes.js
var defaultAttributes = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round"
};

// ../../app/node_modules/lucide-react/dist/esm/Icon.js
var Icon = forwardRef(
  ({
    color = "currentColor",
    size = 24,
    strokeWidth = 2,
    absoluteStrokeWidth,
    className = "",
    children,
    iconNode,
    ...rest
  }, ref) => {
    return createElement3(
      "svg",
      {
        ref,
        ...defaultAttributes,
        width: size,
        height: size,
        stroke: color,
        strokeWidth: absoluteStrokeWidth ? Number(strokeWidth) * 24 / Number(size) : strokeWidth,
        className: mergeClasses("lucide", className),
        ...rest
      },
      [
        ...iconNode.map(([tag, attrs]) => createElement3(tag, attrs)),
        ...Array.isArray(children) ? children : [children]
      ]
    );
  }
);

// ../../app/node_modules/lucide-react/dist/esm/createLucideIcon.js
var createLucideIcon = (iconName, iconNode) => {
  const Component = forwardRef2(
    ({ className, ...props }, ref) => createElement4(Icon, {
      ref,
      iconNode,
      className: mergeClasses(`lucide-${toKebabCase(iconName)}`, className),
      ...props
    })
  );
  Component.displayName = `${iconName}`;
  return Component;
};

// ../../app/node_modules/lucide-react/dist/esm/icons/check.js
var Check = createLucideIcon("Check", [["path", { d: "M20 6 9 17l-5-5", key: "1gmf2c" }]]);

// src/cloudflare-steps.tsx
import { Button as Button4, cn } from "@timon/ui";

// src/allow-host.tsx
import { createElement as createElement5, Fragment as Fragment2, useState as useState3 } from "react";
import { PluginPermissionDialog } from "@timon/system";
import { Button as Button3 } from "@timon/ui";
function AllowHost({ host, onAllowed }) {
  const [asked, setAsked] = useState3(false);
  const [target] = useState3(() => ({
    plugin: { id: PLUGIN, label: t("mobileApp.switch"), builtin: true, signed: true, source: "bundled" },
    scope: { kind: "http:outbound", host }
  }));
  return /* @__PURE__ */ createElement5(Fragment2, null, /* @__PURE__ */ createElement5(Button3, { type: "button", size: "sm", className: ACTION, "aria-haspopup": "dialog", onClick: () => setAsked(true) }, t("mobileApp.allowHost", { host })), /* @__PURE__ */ createElement5(PluginPermissionDialog, { target: asked ? target : null, onClose: () => setAsked(false), onResolved: onAllowed }));
}

// src/confirm-change.ts
import { confirmAction } from "@timon/ui";
var dependsOnRelay = (state) => state.phones.some((phone) => !phone.elsewhere);
function confirmChange(title) {
  return confirmAction({
    title,
    description: t("mobileApp.connection.changeEffects"),
    confirmLabel: t("mobileApp.connection.change"),
    cancelLabel: t("mobileApp.cancel")
  });
}
var addressTitle = () => t("mobileApp.connection.addressTitle");
var switchTitle = (via) => t("mobileApp.connection.changeTitle", { name: t(`mobileApp.connection.${via}.name`) });

// src/cloudflare-steps.tsx
var LONG_WAIT_MS = 10 * 6e4;
var KEY_MIN = 30;
function Step({ number, title, state, always, arrived, children }) {
  const heading = useRef3(null);
  useEffect3(() => {
    if (arrived) heading.current?.focus();
  }, [arrived]);
  return /* @__PURE__ */ createElement6("li", { className: "flex gap-3" }, /* @__PURE__ */ createElement6("span", { "aria-hidden": true, className: cn(
    "flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-medium tabular-nums",
    state === "active" ? "bg-primary text-primary-foreground" : state === "done" ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
  ) }, state === "done" ? /* @__PURE__ */ createElement6(Check, { className: "size-3.5" }) : number), /* @__PURE__ */ createElement6("div", { className: "min-w-0 flex-1 space-y-2" }, /* @__PURE__ */ createElement6("p", { ref: heading, tabIndex: -1, className: cn("text-[12.5px] font-medium leading-6 outline-none", state === "todo" && "text-muted-foreground") }, title), (always || state !== "todo") && children));
}
function CloudflareSteps({ state, busy, act }) {
  const [key, setKey] = useState4("");
  const [opened, setOpened] = useState4(false);
  const [accounts, setAccounts] = useState4(null);
  const [account, setAccount] = useState4("");
  const [refused, setRefused] = useState4(false);
  const [installing, setInstalling] = useState4(false);
  const [redo, setRedo] = useState4(false);
  const [again, setAgain] = useState4(false);
  if (state.pending && !redo) {
    const long = Date.now() - state.pending.since > LONG_WAIT_MS;
    return /* @__PURE__ */ createElement6("div", { role: "status", className: "space-y-1" }, /* @__PURE__ */ createElement6("p", { className: "text-[12.5px] font-medium" }, t("mobileApp.cloudflare.waitingTitle")), /* @__PURE__ */ createElement6("p", { className: HINT }, t(long ? "mobileApp.cloudflare.waitingLong" : "mobileApp.cloudflare.waiting")), long && /* @__PURE__ */ createElement6(Button4, { type: "button", size: "sm", variant: "outline", className: ACTION, onClick: () => setRedo(true) }, t("mobileApp.cloudflare.redo")));
  }
  const check = (value) => act(async () => {
    setRefused(false);
    const answer = await call("POST", "/cloudflare/accounts", { token: value.trim() }).catch((error) => {
      if (codeOf(error) !== "cloudflare_denied") throw error;
      return null;
    });
    if (!answer) {
      setRefused(true);
      return;
    }
    const { accounts: found } = answer;
    setAccounts(found);
    setAccount(found[0]?.id ?? "");
  });
  const install = async () => {
    const send = (move) => call("POST", "/cloudflare/install", { token: key.trim(), account, move });
    setInstalling(true);
    await act(async () => {
      try {
        await send(false);
      } catch (error) {
        if (codeOf(error) !== "relay_moves") throw error;
        if (!await confirmChange(state.via === "cloudflare" ? addressTitle() : switchTitle("cloudflare"))) return;
        await send(true);
      }
      setKey("");
      setAccounts(null);
      setRedo(false);
    });
    setInstalling(false);
  };
  const usable = key.trim().length >= KEY_MIN;
  const only = accounts?.length === 1 ? accounts[0] : void 0;
  return /* @__PURE__ */ createElement6("ol", { className: "space-y-4" }, /* @__PURE__ */ createElement6(Step, { number: 1, title: t("mobileApp.cloudflare.step1"), state: accounts || opened || usable ? "done" : "active" }, !accounts && /* @__PURE__ */ createElement6(Fragment3, null, /* @__PURE__ */ createElement6(Button4, { asChild: true, size: "sm", variant: opened ? "outline" : "default", className: ACTION }, /* @__PURE__ */ createElement6("a", { href: state.cloudflareTokenUrl, target: "_blank", rel: "noopener noreferrer", onClick: () => setOpened(true) }, t("mobileApp.cloudflare.open"))), /* @__PURE__ */ createElement6("p", { className: HINT }, t("mobileApp.cloudflare.how"), " ", /* @__PURE__ */ createElement6("a", { href: "https://dash.cloudflare.com/sign-up", target: "_blank", rel: "noopener noreferrer", className: LINK }, t("mobileApp.cloudflare.signUp"))))), /* @__PURE__ */ createElement6(Step, { number: 2, always: true, title: t("mobileApp.cloudflare.step2"), state: accounts ? "done" : opened || usable ? "active" : "todo" }, !accounts && /* @__PURE__ */ createElement6("form", { className: "flex gap-2", onSubmit: (event) => {
    event.preventDefault();
    if (usable) void check(key);
  } }, /* @__PURE__ */ createElement6(
    "input",
    {
      type: "password",
      autoComplete: "new-password",
      autoCapitalize: "none",
      spellCheck: false,
      maxLength: 400,
      className: FIELD,
      readOnly: busy,
      autoFocus: again,
      "aria-label": t("mobileApp.cloudflare.step2"),
      value: key,
      onChange: (event) => setKey(event.target.value),
      onPaste: (event) => {
        if (busy) return;
        const pasted = event.clipboardData.getData("text").trim();
        if (pasted.length < KEY_MIN) return;
        event.preventDefault();
        setKey(pasted);
        void check(pasted);
      }
    }
  ), /* @__PURE__ */ createElement6(Button4, { type: "submit", size: "sm", variant: "outline", className: "h-8 text-[12px] [@media_(pointer:coarse)]:h-11", disabled: busy || !usable }, t("mobileApp.cloudflare.check"))), !accounts && refused && /* @__PURE__ */ createElement6(Notice, { tone: "action" }, /* @__PURE__ */ createElement6("p", null, explain("cloudflare_denied")), /* @__PURE__ */ createElement6(AllowHost, { host: "api.cloudflare.com", onAllowed: () => void check(key) }))), /* @__PURE__ */ createElement6(Step, { number: 3, arrived: accounts !== null, title: t("mobileApp.cloudflare.step3"), state: accounts ? "active" : "todo" }, only ? /* @__PURE__ */ createElement6("p", { className: HINT }, t("mobileApp.cloudflare.account", { name: only.name })) : /* @__PURE__ */ createElement6("select", { className: FIELD, "aria-label": t("mobileApp.cloudflare.accountChoose"), disabled: busy, value: account, onChange: (event) => setAccount(event.target.value) }, accounts?.map((row) => /* @__PURE__ */ createElement6("option", { key: row.id, value: row.id }, row.name))), /* @__PURE__ */ createElement6("div", { className: "flex flex-wrap gap-2" }, /* @__PURE__ */ createElement6(Button4, { type: "button", size: "sm", className: ACTION, disabled: busy || !account, onClick: () => void install() }, t(installing ? "mobileApp.cloudflare.installing" : "mobileApp.cloudflare.install")), /* @__PURE__ */ createElement6(Button4, { type: "button", size: "sm", variant: "ghost", className: ACTION, disabled: busy, onClick: () => {
    setAccounts(null);
    setKey("");
    setAgain(true);
  } }, t("mobileApp.cloudflare.otherKey")))));
}

// src/relay-problem.tsx
import { createElement as createElement8 } from "react";
import { Button as Button6, confirmAction as confirmAction3, formatDateTime as formatDateTime2 } from "@timon/ui";

// src/phones.tsx
import { createElement as createElement7 } from "react";
import { revokeDevice, toast as toast2 } from "@timon/system";
import { Button as Button5, confirmAction as confirmAction2, formatDateTime } from "@timon/ui";
var PHONE_CLIENT = /CFNetwork|okhttp|Dalvik/i;
function tailscalePhones(devices, phones) {
  const relayed = new Set(phones.map((phone) => phone.device));
  return devices.filter((device) => device.status === "active" && !relayed.has(device.id) && PHONE_CLIENT.test(device.user_agent ?? ""));
}
async function revoke(id) {
  const result = await revokeDevice(id);
  if (!result.ok && result.status !== 404) throw new CallError(result.error ?? `http_${result.status}`);
}
async function removePhone(phone) {
  if (phone.device) await revoke(phone.device);
  await call("DELETE", `/phones/${encodeURIComponent(phone.id)}`);
}
async function removeDevice(device) {
  await revoke(device.id);
  await call("POST", "/phones/silence", { device: device.id, account: device.user_id });
}
function relayDetail(phone, state, revoked) {
  if (revoked) return t("mobileApp.phones.revoked");
  if (phone.elsewhere) return t("mobileApp.phones.otherRelay");
  return phone.confirmed ? t("mobileApp.phones.relay", { date: when(phone.created) }) : t("mobileApp.phones.waiting");
}
var when = (ms) => formatDateTime(ms, { dateStyle: "medium", timeStyle: "short" });
function confirmDisconnect(name) {
  return confirmAction2({
    title: t("mobileApp.phones.disconnectTitle", { name }),
    description: t("mobileApp.phones.disconnectEffects"),
    confirmLabel: t("mobileApp.phones.disconnect"),
    cancelLabel: t("mobileApp.cancel"),
    destructive: true
  });
}
function Row({ name, badge, detail, busy, onDisconnect, terminal }) {
  return /* @__PURE__ */ createElement7("li", { className: `${CARD} space-y-2.5` }, /* @__PURE__ */ createElement7("div", { className: "flex items-start justify-between gap-3" }, /* @__PURE__ */ createElement7("div", { className: "min-w-0 space-y-0.5" }, /* @__PURE__ */ createElement7("p", { className: "flex flex-wrap items-center gap-2" }, /* @__PURE__ */ createElement7("span", { className: "truncate text-[13px] font-medium" }, name), badge && /* @__PURE__ */ createElement7("span", { className: "rounded-full bg-muted px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground" }, badge)), /* @__PURE__ */ createElement7("p", { className: "text-[11.5px] tabular-nums text-muted-foreground" }, detail)), onDisconnect && /* @__PURE__ */ createElement7(Button5, { type: "button", size: "sm", variant: "ghost", className: `${ACTION} shrink-0 text-destructive`, disabled: busy, onClick: onDisconnect }, t("mobileApp.phones.disconnect"))), terminal && /* @__PURE__ */ createElement7(SwitchRow, { title: t("mobileApp.phones.terminal"), label: t("mobileApp.phones.terminalFor", { name }), hint: terminal.hint, checked: terminal.on, disabled: busy, onChange: terminal.onChange }));
}
function Phones({ state, devices, overTailscale, account, busy, act }) {
  if (!state.phones.length && !state.directPhones.length && !overTailscale.length) {
    return isPairing(state.pairing) ? null : /* @__PURE__ */ createElement7("p", { className: HINT }, t("mobileApp.phones.empty"));
  }
  const setTerminal = async (path, name, on, warning) => {
    if (on && !await confirmAction2({
      title: t("mobileApp.phones.terminalTitle", { name }),
      description: warning,
      confirmLabel: t("mobileApp.phones.allow"),
      cancelLabel: t("mobileApp.cancel"),
      destructive: true
    })) return;
    await act(() => call("POST", `${path}/terminal`, { on }));
  };
  const disconnect = async (name, run) => {
    if (!await confirmDisconnect(name)) return;
    await act(async () => {
      await run();
      toast2.success(t("mobileApp.phones.disconnected", { name }));
    });
  };
  const revoked = new Set(devices.filter((device) => device.status !== "active").map((device) => device.id));
  const directName = (phone) => phone.model ?? phone.name ?? t("mobileApp.phones.unnamed");
  return /* @__PURE__ */ createElement7("ul", { className: "space-y-2" }, state.phones.map((phone) => /* @__PURE__ */ createElement7(
    Row,
    {
      key: phone.id,
      name: phone.name,
      busy,
      badge: phone.mine ? void 0 : t("mobileApp.phones.otherAccount"),
      detail: relayDetail(phone, state, revoked.has(phone.device)),
      onDisconnect: () => void disconnect(phone.name, () => removePhone(phone)),
      terminal: phone.confirmed && phone.mine && !phone.elsewhere && !revoked.has(phone.device) ? {
        on: phone.terminal,
        hint: t(phone.terminal ? "mobileApp.phones.terminalOn" : "mobileApp.phones.terminalOff"),
        onChange: (on) => void setTerminal(`/phones/${encodeURIComponent(phone.id)}`, phone.name, on, t("mobileApp.phones.terminalWarning"))
      } : void 0
    }
  )), overTailscale.map((device) => /* @__PURE__ */ createElement7(
    Row,
    {
      key: device.id,
      name: device.name,
      busy,
      badge: account && device.user_id !== account ? t("mobileApp.phones.otherAccount") : void 0,
      detail: t("mobileApp.phones.tailscale", { date: when(device.last_seen_at) }),
      onDisconnect: () => void disconnect(device.name, () => removeDevice(device))
    }
  )), state.directPhones.map((phone) => /* @__PURE__ */ createElement7(
    Row,
    {
      key: phone.id,
      name: directName(phone),
      busy,
      badge: phone.code ? t("mobileApp.phones.number", { code: phone.code }) : void 0,
      detail: phone.seen > 0 ? t("mobileApp.phones.direct", { date: when(phone.seen) }) : t("mobileApp.phones.directAway"),
      terminal: phone.code ? {
        on: phone.terminal === true,
        hint: t(phone.terminal ? "mobileApp.phones.terminalOn" : "mobileApp.phones.directHint"),
        onChange: (on) => void setTerminal(
          `/direct-phones/${encodeURIComponent(phone.id)}`,
          directName(phone),
          on,
          `${t("mobileApp.phones.directCheck", { code: phone.code ?? "", name: directName(phone) })} ${t("mobileApp.phones.terminalWarning")}`
        )
      } : void 0
    }
  )), state.directPhones.length > 0 && /* @__PURE__ */ createElement7("li", { className: HINT }, t("mobileApp.phones.directLeave")));
}

// src/relay-problem.tsx
var PASSING = /* @__PURE__ */ new Set(["relay_unreachable", "relay_dns"]);
function declaredHost(state) {
  const host = (state.pending?.origin ?? state.origin)?.replace("https://", "");
  if (!host) return null;
  return state.via === "cloudflare" ? "*.workers.dev" : host;
}
function RelayProblem({ state, busy, act }) {
  const { problem, since } = state.relay;
  if (!state.on || !problem) return null;
  const unreadable = problem === "identity_unreadable";
  const refused = problem === "relay_denied" && state.administers ? declaredHost(state) : null;
  const startOver = async () => {
    const yes = await confirmAction3({
      title: t("mobileApp.repair.confirm"),
      description: t("mobileApp.repair.effects", { count: state.phones.length }),
      confirmLabel: t("mobileApp.repair.start"),
      cancelLabel: t("mobileApp.cancel"),
      destructive: true
    });
    if (!yes) return;
    await act(async () => {
      for (const phone of state.phones) await removePhone(phone);
      await call("POST", "/repair");
    });
  };
  return /* @__PURE__ */ createElement8(Notice, { tone: PASSING.has(problem) ? "action" : "blocked" }, /* @__PURE__ */ createElement8("p", null, explain(problem)), unreadable && /* @__PURE__ */ createElement8("p", { className: "text-muted-foreground" }, t("mobileApp.repair.hint")), since !== null && /* @__PURE__ */ createElement8("p", { className: "tabular-nums text-muted-foreground" }, t("mobileApp.lastAnswer", { date: formatDateTime2(since, { dateStyle: "medium", timeStyle: "short" }) })), /* @__PURE__ */ createElement8("div", { className: "flex flex-wrap gap-2" }, refused && /* @__PURE__ */ createElement8(AllowHost, { key: refused, host: refused, onAllowed: () => void act(() => call("POST", "/retry")) }), /* @__PURE__ */ createElement8(Button6, { type: "button", size: "sm", variant: "outline", className: ACTION, disabled: busy, onClick: () => void act(() => call("POST", "/retry")) }, t("mobileApp.retry")), unreadable && state.administers && /* @__PURE__ */ createElement8(Button6, { type: "button", size: "sm", variant: "ghost", className: ACTION, disabled: busy, onClick: () => void startOver() }, t("mobileApp.repair.start"))));
}

// src/connection-choice.tsx
var WAYS = ["shared", "tailscale", "cloudflare"];
function Way({ via, why, chosen, disabled, onChoose }) {
  return /* @__PURE__ */ createElement9("label", { className: cn2(
    "flex min-w-0 items-start gap-2 rounded-md px-3 py-2.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
    chosen ? "bg-primary/10" : "bg-muted/30",
    disabled ? "cursor-default" : "cursor-pointer"
  ) }, /* @__PURE__ */ createElement9("input", { type: "radio", name: "mobile-app-connection", value: via, checked: chosen, disabled, onChange: onChoose, className: "mt-0.5 size-3.5 shrink-0 accent-primary" }), /* @__PURE__ */ createElement9("span", { className: "min-w-0 leading-snug" }, /* @__PURE__ */ createElement9("span", { className: cn2("block text-[12.5px] font-medium", disabled && !chosen && "text-muted-foreground") }, t(`mobileApp.connection.${via}.name`)), /* @__PURE__ */ createElement9("span", { className: "block text-[11.5px] text-muted-foreground" }, why)));
}
var SETUP_PROBLEMS = /* @__PURE__ */ new Set(["host_not_allowed", "login_invalid", "relay_dns", "relay_private", "relay_unreachable"]);
var KEY_PROBLEMS = /* @__PURE__ */ new Set(["identity_unreadable", "setup_required"]);
function SetupAgain({ problem, ...props }) {
  const [open, setOpen] = useState5(problem);
  useEffect4(() => {
    if (problem) setOpen(true);
  }, [problem]);
  return /* @__PURE__ */ createElement9("details", { className: CARD, open, onToggle: (event) => setOpen(event.currentTarget.open) }, /* @__PURE__ */ createElement9("summary", { className: "cursor-pointer text-[12px] text-muted-foreground" }, t("mobileApp.cloudflare.redo")), /* @__PURE__ */ createElement9("div", { className: "pt-3" }, /* @__PURE__ */ createElement9(CloudflareSteps, { ...props })));
}
function ConnectionChoice({ state, busy, act }) {
  const [asked, setAsked] = useState5(null);
  useEffect4(() => {
    setAsked(null);
  }, [state.via]);
  const shown = asked ?? state.via;
  const setupProblem = state.on && SETUP_PROBLEMS.has(state.relay.problem ?? "");
  const choose = async (via) => {
    if (via === state.via) {
      setAsked(null);
      return;
    }
    if (via === "cloudflare" && !state.cloudflareReady) {
      setAsked(via);
      return;
    }
    if (dependsOnRelay(state) && !await confirmChange(switchTitle(via))) return;
    setAsked(null);
    await act(() => call("POST", "/connection", { via }));
  };
  const setup = shown === "cloudflare" && state.administers;
  const first = shown !== state.via || !state.origin || state.pending !== null;
  const host = state.origin ? new URL(state.origin).host : null;
  return /* @__PURE__ */ createElement9(Section, { title: t("mobileApp.connection.title") }, /* @__PURE__ */ createElement9("div", { role: "radiogroup", "aria-label": t("mobileApp.connection.title"), className: "grid gap-2 sm:grid-cols-3" }, WAYS.map((via) => {
    const coming = via === "shared" && !state.sharedRelay;
    return /* @__PURE__ */ createElement9(
      Way,
      {
        key: via,
        via,
        why: t(coming ? "mobileApp.connection.shared.coming" : `mobileApp.connection.${via}.why`),
        chosen: shown === via,
        onChoose: () => void choose(via),
        disabled: busy || !state.administers || coming
      }
    );
  })), setup && state.via === "tailscale" && KEY_PROBLEMS.has(state.relay.problem ?? "") && /* @__PURE__ */ createElement9(RelayProblem, { state, busy, act }), setup && first && /* @__PURE__ */ createElement9("div", { className: `${CARD} space-y-3` }, asked && /* @__PURE__ */ createElement9("p", { className: HINT }, t("mobileApp.connection.meanwhile", { name: t(`mobileApp.connection.${state.via}.name`) })), /* @__PURE__ */ createElement9(CloudflareSteps, { state, busy, act })), !asked && state.via !== "tailscale" && host && !state.pending && /* @__PURE__ */ createElement9("p", { className: HINT }, t("mobileApp.connection.relay", { host })), setup && !first && /* @__PURE__ */ createElement9(SetupAgain, { key: state.origin, problem: setupProblem, state, busy, act }), shown === "tailscale" && /* @__PURE__ */ createElement9("p", { className: HINT }, t("mobileApp.connection.tailscale.need")));
}

// src/notifications.tsx
import { createElement as createElement10, useCallback as useCallback2, useEffect as useEffect5, useState as useState6 } from "react";
import { Button as Button7, confirmAction as confirmAction4, formatDateTime as formatDateTime3, formatRelativeTime } from "@timon/ui";
var POLL_MS = 1e4;
function outcome(sent) {
  return sent.ok ? t("mobileApp.notifications.accepted", { when: formatRelativeTime(sent.at) }) : t("mobileApp.notifications.failed", { when: formatRelativeTime(sent.at), reason: explain(sent.code ?? "push_unavailable") });
}
function Notifications({ on, administers, names }) {
  const [status2, setStatus] = useState6(null);
  const [failure, setFailure] = useState6(null);
  const [busy, setBusy] = useState6(false);
  const [tested, setTested] = useState6(null);
  const load = useCallback2(async () => {
    try {
      setStatus(await call("GET", "/push/status"));
      setFailure(null);
    } catch (error) {
      setFailure(codeOf(error));
    }
  }, []);
  useEffect5(() => every(POLL_MS, () => void load()), [load]);
  const test = async (id) => {
    setBusy(true);
    setTested(null);
    try {
      await call("POST", "/push/test", { id });
      setTested({ id, code: null });
    } catch (error) {
      setTested({ id, code: codeOf(error) });
    }
    await load();
    setBusy(false);
  };
  const remove = async (id) => {
    if (!await confirmAction4({
      title: t("mobileApp.notifications.removeTitle"),
      description: t("mobileApp.notifications.removeEffects"),
      confirmLabel: t("mobileApp.notifications.remove"),
      cancelLabel: t("mobileApp.cancel"),
      destructive: true
    })) return;
    setBusy(true);
    setTested(null);
    try {
      await call("POST", "/push/devices/remove", { id });
      await load();
    } catch (error) {
      setFailure(codeOf(error));
    }
    setBusy(false);
  };
  const lost = (id) => status2 !== null && !status2.devices.some((device) => device.id === id);
  const latest = status2?.last;
  const vanished = tested?.code && lost(tested.id) ? explain(tested.code) : latest?.code === "push_device_gone" && !status2?.devices.some((device) => device.registeredAt > latest.at) ? outcome(latest) : null;
  return /* @__PURE__ */ createElement10(Section, { title: t("mobileApp.notifications.title"), hint: t(on ? "mobileApp.notifications.hint" : "mobileApp.notifications.paused") }, failure !== null && /* @__PURE__ */ createElement10(Notice, { tone: "action" }, /* @__PURE__ */ createElement10("p", null, explain(failure))), vanished !== null && /* @__PURE__ */ createElement10(Notice, { tone: "action" }, /* @__PURE__ */ createElement10("p", null, vanished)), status2?.devices.length === 0 && /* @__PURE__ */ createElement10("p", { className: HINT }, t("mobileApp.notifications.empty")), status2 && status2.devices.length > 0 && /* @__PURE__ */ createElement10("ul", { className: "space-y-2" }, status2.devices.map((device) => {
    const date = formatDateTime3(device.registeredAt, { dateStyle: "medium" });
    const name = device.access === void 0 ? void 0 : names.get(device.access);
    return /* @__PURE__ */ createElement10("li", { key: device.id, className: `${CARD} space-y-2` }, /* @__PURE__ */ createElement10("div", { className: "flex items-start justify-between gap-3" }, /* @__PURE__ */ createElement10("div", { className: "min-w-0 space-y-0.5" }, /* @__PURE__ */ createElement10("p", { className: "text-[12.5px] font-medium tabular-nums" }, name === void 0 ? t("mobileApp.notifications.device", { date }) : t("mobileApp.notifications.named", { name, date })), /* @__PURE__ */ createElement10("p", { className: device.last && !device.last.ok ? "text-[11.5px] text-destructive" : "text-[11.5px] text-muted-foreground" }, device.last ? outcome(device.last) : t("mobileApp.notifications.never"))), /* @__PURE__ */ createElement10("div", { className: "flex shrink-0 flex-wrap justify-end gap-2" }, on && /* @__PURE__ */ createElement10(Button7, { type: "button", size: "sm", variant: "outline", className: ACTION, disabled: busy, onClick: () => void test(device.id) }, t("mobileApp.notifications.test")), /* @__PURE__ */ createElement10(Button7, { type: "button", size: "sm", variant: "ghost", className: `${ACTION} text-destructive`, disabled: busy, onClick: () => void remove(device.id) }, t("mobileApp.notifications.remove")))), on && administers && device.last?.code === "push_not_allowed" && /* @__PURE__ */ createElement10(AllowHost, { host: "exp.host", onAllowed: () => void test(device.id) }), tested?.id === device.id && tested.code === null && /* @__PURE__ */ createElement10("p", { role: "status", className: HINT }, t("mobileApp.notifications.sent")), tested?.id === device.id && tested.code !== null && device.last?.code !== tested.code && /* @__PURE__ */ createElement10("p", { role: "alert", className: "text-[12px] text-destructive" }, explain(tested.code)));
  })));
}

// src/phone-plugins.tsx
import { createElement as createElement11, useCallback as useCallback3, useEffect as useEffect6, useState as useState7 } from "react";
import { Button as Button8 } from "@timon/ui";
function PhonePlugins() {
  const [plugins, setPlugins] = useState7(null);
  const [failed, setFailed] = useState7(false);
  const [busy, setBusy] = useState7(false);
  const load = useCallback3(async () => {
    try {
      setPlugins((await call("GET", "/mobile/settings")).plugins);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect6(() => {
    void load();
  }, [load]);
  const change = async (plugin, enabled) => {
    setBusy(true);
    try {
      await call("PUT", `/mobile/settings/${encodeURIComponent(plugin.id)}`, { enabled });
      await load();
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  return /* @__PURE__ */ createElement11(Section, { title: t("mobileApp.plugins.title"), hint: t("mobileApp.plugins.hint") }, failed && /* @__PURE__ */ createElement11(Notice, { tone: "action" }, /* @__PURE__ */ createElement11("p", null, t("mobileApp.plugins.failed")), /* @__PURE__ */ createElement11(Button8, { type: "button", size: "sm", variant: "outline", className: ACTION, disabled: busy, onClick: () => void load() }, t("mobileApp.retry"))), plugins?.length === 0 && /* @__PURE__ */ createElement11("p", { className: HINT }, t("mobileApp.plugins.empty")), plugins && plugins.length > 0 && /* @__PURE__ */ createElement11("div", { className: `${CARD} space-y-3` }, plugins.map((plugin) => /* @__PURE__ */ createElement11(SwitchRow, { key: plugin.id, title: plugin.label, checked: plugin.enabled, disabled: busy, onChange: (on) => void change(plugin, on) }))));
}

// src/settings.tsx
var POLL_MS2 = 1500;
var DEVICES_POLL_MS = 5e3;
function status(state, address) {
  if (!state.on) return { tone: "off", label: t("mobileApp.status.off") };
  if (state.via === "tailscale") {
    if (address === null) return { tone: "action", label: t("mobileApp.status.unpublished") };
    return { tone: address ? "ready" : "off", label: t("mobileApp.status.tailscale") };
  }
  if (state.pending && state.relay.problem) return { tone: "blocked", label: t("mobileApp.status.stopped") };
  if (state.pending) return { tone: "action", label: t("mobileApp.status.waiting") };
  if (!state.origin) return { tone: "action", label: t("mobileApp.status.setup") };
  if (state.relay.connected) return { tone: "ready", label: t("mobileApp.status.connected") };
  if (state.relay.problem && !PASSING.has(state.relay.problem)) return { tone: "blocked", label: t("mobileApp.status.stopped") };
  return { tone: "action", label: t("mobileApp.status.connecting") };
}
function MobileAppSettings() {
  const [state, setState] = useState8(null);
  const [devices, setDevices] = useState8(null);
  const [address, setAddress] = useState8(void 0);
  const account = actingUser(useMe())?.id;
  const [failure, setFailure] = useState8(null);
  const loadDevices = useCallback4(async () => {
    const result = await listDevices().catch(() => null);
    if (result?.ok) setDevices(result.value);
  }, []);
  const load = useCallback4(async () => {
    try {
      setState(await call("GET", "/state"));
      setFailure(null);
    } catch (error) {
      setFailure(codeOf(error));
    }
  }, []);
  const refresh = useCallback4(async () => {
    await Promise.all([load(), loadDevices()]);
  }, [load, loadDevices]);
  const { busy, act } = useAct(refresh);
  useEffect7(() => every(POLL_MS2, () => void load()), [load]);
  useEffect7(() => every(DEVICES_POLL_MS, () => void loadDevices()), [loadDevices]);
  const overTailnet = state?.on === true && state.via === "tailscale";
  useEffect7(() => {
    if (!overTailnet) return;
    let live = true;
    void tailnetAddress().catch(() => void 0).then((found) => {
      if (live) setAddress(found);
    });
    return () => {
      live = false;
    };
  }, [overTailnet]);
  if (!state) {
    return failure === null ? /* @__PURE__ */ createElement12("p", { role: "status", className: HINT }, t("mobileApp.loading")) : /* @__PURE__ */ createElement12(Notice, { tone: "blocked" }, /* @__PURE__ */ createElement12("p", null, explain(failure)), /* @__PURE__ */ createElement12(Button9, { type: "button", size: "sm", variant: "outline", className: ACTION, onClick: () => void refresh() }, t("mobileApp.retry")));
  }
  const overTailscale = tailscalePhones(devices ?? [], state.phones);
  const names = new Map([...(devices ?? []).map((device) => [device.id, device.name]), ...state.phones.map((phone) => [phone.device, phone.name])]);
  const direct = overTailscale.length + state.directPhones.length;
  const { tone, label } = status(state, address);
  const mayBeDirect = direct > 0 || devices === null;
  const toggle = async (on) => {
    if (!on && (state.phones.length > 0 || mayBeDirect)) {
      const yes = await confirmAction5({
        title: t("mobileApp.off.title"),
        confirmLabel: t("mobileApp.off.confirm"),
        cancelLabel: t("mobileApp.cancel"),
        description: [state.phones.length ? t("mobileApp.off.relay") : "", mayBeDirect ? t("mobileApp.off.direct") : "", t("mobileApp.off.silent")].filter(Boolean).join(" ")
      });
      if (!yes) return;
    }
    await act(() => call("POST", "/connection", { on }));
  };
  const usable = state.on && (state.via === "tailscale" || state.relay.connected);
  const known = state.phones.length + direct > 0;
  return /* @__PURE__ */ createElement12("div", { "data-mobile-app": true, className: "max-w-3xl space-y-6" }, /* @__PURE__ */ createElement12("div", { className: `${CARD} space-y-2` }, /* @__PURE__ */ createElement12(SwitchRow, { title: t("mobileApp.switch"), hint: t("mobileApp.lead"), checked: state.on, disabled: busy || !state.administers, onChange: (on) => void toggle(on) }), /* @__PURE__ */ createElement12(TonePill, { tone, "data-mobile-app-status": tone }, label), !state.administers && /* @__PURE__ */ createElement12("p", { className: HINT }, t("mobileApp.administrator")), !state.on && !known && /* @__PURE__ */ createElement12("p", { className: HINT }, t("mobileApp.warning"))), failure !== null && /* @__PURE__ */ createElement12(Notice, { tone: "action" }, /* @__PURE__ */ createElement12("p", null, explain(failure))), state.via !== "tailscale" && /* @__PURE__ */ createElement12(RelayProblem, { state, busy, act }), state.on && /* @__PURE__ */ createElement12(ConnectionChoice, { state, busy, act }), (state.on || known) && /* @__PURE__ */ createElement12(Section, { title: t("mobileApp.phones.title"), hint: t("mobileApp.warning") }, devices === null && !known ? /* @__PURE__ */ createElement12("p", { role: "status", className: HINT }, t("mobileApp.loading")) : /* @__PURE__ */ createElement12(Phones, { state, devices: devices ?? [], overTailscale, account, busy, act }), (usable || isPairing(state.pairing)) && /* @__PURE__ */ createElement12(ConnectPhone, { state, own: devices && overTailscale.filter((device) => device.user_id === account), onAddress: setAddress, busy, act })), (state.on || known) && /* @__PURE__ */ createElement12(Notifications, { on: state.on, administers: state.administers, names }), (state.on || known) && /* @__PURE__ */ createElement12(PhonePlugins, null));
}
export {
  MobileAppSettings
};
/*! Bundled license information:

lucide-react/dist/esm/shared/src/utils.js:
lucide-react/dist/esm/defaultAttributes.js:
lucide-react/dist/esm/Icon.js:
lucide-react/dist/esm/createLucideIcon.js:
lucide-react/dist/esm/icons/check.js:
lucide-react/dist/esm/lucide-react.js:
  (**
   * @license lucide-react v0.460.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   *)
*/
