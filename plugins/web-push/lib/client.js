// src/client.tsx
import { installPackageStyles, scopedToPackage, whileZoneVisible } from "@timon/system";

// timon:styles
var styles_default = ":where([data-timon-in-web-push]) .absolute, :where([data-timon-in-web-push]).absolute {\nposition: absolute\n}\n:where([data-timon-in-web-push]) .table, :where([data-timon-in-web-push]).table {\ndisplay: table\n}\n:where([data-timon-in-web-push]) .text-kit-muted-foreground, :where([data-timon-in-web-push]).text-kit-muted-foreground {\n--tw-text-opacity: 1;\ncolor: color-mix(in srgb, var(--kit-muted-foreground) calc(var(--tw-text-opacity, 1) * 100%), transparent)\n}\n:where([data-timon-in-web-push]) .filter, :where([data-timon-in-web-push]).filter {\nfilter: var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow)\n}\n@keyframes enter {\nfrom {\nopacity: var(--tw-enter-opacity, 1);\ntransform: translate3d(var(--tw-enter-translate-x, 0), var(--tw-enter-translate-y, 0), 0) scale3d(var(--tw-enter-scale, 1), var(--tw-enter-scale, 1), var(--tw-enter-scale, 1)) rotate(var(--tw-enter-rotate, 0))\n}\n}\n@keyframes exit {\nto {\nopacity: var(--tw-exit-opacity, 1);\ntransform: translate3d(var(--tw-exit-translate-x, 0), var(--tw-exit-translate-y, 0), 0) scale3d(var(--tw-exit-scale, 1), var(--tw-exit-scale, 1), var(--tw-exit-scale, 1)) rotate(var(--tw-exit-rotate, 0))\n}\n}";

// src/push-toggle.tsx
import { createElement as createElement3, useCallback, useEffect, useState } from "react";

// ../../app/node_modules/lucide-react/dist/esm/createLucideIcon.js
import { forwardRef as forwardRef2, createElement as createElement2 } from "react";

// ../../app/node_modules/lucide-react/dist/esm/shared/src/utils.js
var toKebabCase = (string) => string.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
var mergeClasses = (...classes) => classes.filter((className, index, array) => {
  return Boolean(className) && className.trim() !== "" && array.indexOf(className) === index;
}).join(" ").trim();

// ../../app/node_modules/lucide-react/dist/esm/Icon.js
import { forwardRef, createElement } from "react";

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
    return createElement(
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
        ...iconNode.map(([tag, attrs]) => createElement(tag, attrs)),
        ...Array.isArray(children) ? children : [children]
      ]
    );
  }
);

// ../../app/node_modules/lucide-react/dist/esm/createLucideIcon.js
var createLucideIcon = (iconName, iconNode) => {
  const Component = forwardRef2(
    ({ className, ...props }, ref) => createElement2(Icon, {
      ref,
      iconNode,
      className: mergeClasses(`lucide-${toKebabCase(iconName)}`, className),
      ...props
    })
  );
  Component.displayName = `${iconName}`;
  return Component;
};

// ../../app/node_modules/lucide-react/dist/esm/icons/ellipsis.js
var Ellipsis = createLucideIcon("Ellipsis", [
  ["circle", { cx: "12", cy: "12", r: "1", key: "41hilf" }],
  ["circle", { cx: "19", cy: "12", r: "1", key: "1wjl8i" }],
  ["circle", { cx: "5", cy: "12", r: "1", key: "1pcz8c" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/send.js
var Send = createLucideIcon("Send", [
  [
    "path",
    {
      d: "M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z",
      key: "1ffxy3"
    }
  ],
  ["path", { d: "m21.854 2.147-10.94 10.939", key: "12cjpa" }]
]);

// src/push-toggle.tsx
import { SettingsSection } from "@timon/system";
import { apiErrorMessage, KitIconButton, KitMenu, KitSettingsRow, KitSwitch } from "@timon/ui";

// src/strings.ts
import { createTranslator } from "@timon/ui";

// locales/de.json
var de_default = {
  denied: "Benachrichtigungen sind für diese Seite blockiert. Erlaube sie in den Browsereinstellungen wieder und lade die Seite neu.",
  disabled: "Push ist auf dem Server nicht konfiguriert: Die VAPID-Schlüssel fehlen (TIMON_VAPID_PUBLIC_KEY und TIMON_VAPID_PRIVATE_KEY im Tresor). Starte den Dienst neu, sobald sie gesetzt sind.",
  disabledHere: "Benachrichtigungen für dieses Gerät ausgeschaltet.",
  enabled: "Benachrichtigungen für dieses Gerät eingeschaltet.",
  failed: "fehlgeschlagen",
  sent: "An {count, plural, one {# Gerät} other {# Geräte}} gesendet.",
  serverRefused: "Der Server hat das Abonnement abgelehnt.",
  test: "Test senden",
  unsupported: "Push ist hier nicht verfügbar: Es braucht einen HTTPS-Ursprung (zum Beispiel eine Tailscale-Adresse) oder localhost.",
  title: "Push-Benachrichtigungen",
  scope: "Auf diesem Gerät",
  receive: "Benachrichtigungen erhalten",
  receiveHint: "Auch wenn Timon geschlossen ist",
  more: "Weitere Aktionen"
};

// locales/en.json
var en_default = {
  denied: "Notifications are blocked for this site. Allow them again in the browser settings, then reload the page.",
  disabled: "Push is not configured on the server: the VAPID keys are missing (TIMON_VAPID_PUBLIC_KEY, and TIMON_VAPID_PRIVATE_KEY in the vault). Restart the service once they are set.",
  disabledHere: "Notifications turned off for this device.",
  enabled: "Notifications turned on for this device.",
  failed: "failed",
  sent: "Sent to {count, plural, one {# device} other {# devices}}.",
  serverRefused: "The server refused the subscription.",
  test: "Send a test",
  unsupported: "Push is unavailable here: it needs an HTTPS origin (for example a Tailscale address) or localhost.",
  title: "Push notifications",
  scope: "On this device",
  receive: "Receive notifications",
  receiveHint: "Even while Timon is closed",
  more: "More actions"
};

// locales/es.json
var es_default = {
  denied: "Las notificaciones están bloqueadas para este sitio. Vuelve a permitirlas en los ajustes del navegador y recarga la página.",
  disabled: "Push no está configurado en el servidor: faltan las claves VAPID (TIMON_VAPID_PUBLIC_KEY y TIMON_VAPID_PRIVATE_KEY en el almacén de secretos). Reinicia el servicio una vez definidas.",
  disabledHere: "Notificaciones desactivadas en este dispositivo.",
  enabled: "Notificaciones activadas en este dispositivo.",
  failed: "error",
  sent: "Enviado a {count, plural, one {# dispositivo} other {# dispositivos}}.",
  serverRefused: "El servidor rechazó la suscripción.",
  test: "Enviar una prueba",
  unsupported: "Push no está disponible aquí: requiere un origen HTTPS (por ejemplo, una dirección de Tailscale) o localhost.",
  title: "Notificaciones push",
  scope: "En este dispositivo",
  receive: "Recibir notificaciones",
  receiveHint: "Incluso con Timon cerrado",
  more: "Más acciones"
};

// locales/fr.json
var fr_default = {
  denied: "Notifications refusées pour ce site. Réautorise-les dans les réglages du navigateur, puis recharge la page.",
  disabled: "Push non configuré côté serveur : les clés VAPID manquent (TIMON_VAPID_PUBLIC_KEY, et TIMON_VAPID_PRIVATE_KEY dans le coffre). Redémarre le service une fois qu'elles sont posées.",
  disabledHere: "Notifications désactivées sur cet appareil.",
  enabled: "Notifications activées sur cet appareil.",
  failed: "échec",
  sent: "Envoyé à {count, plural, one {# appareil} other {# appareils}}.",
  serverRefused: "Le serveur a refusé l'abonnement.",
  test: "Envoyer un test",
  unsupported: "Push indisponible ici : il faut une origine HTTPS (par exemple une adresse Tailscale) ou localhost.",
  title: "Notifications push",
  scope: "Sur cet appareil",
  receive: "Recevoir les notifications",
  receiveHint: "Même quand Timon est fermé",
  more: "Plus d’actions"
};

// locales/it.json
var it_default = {
  denied: "Le notifiche sono bloccate per questo sito. Consentile di nuovo nelle impostazioni del browser, poi ricarica la pagina.",
  disabled: "Le notifiche push non sono configurate sul server: mancano le chiavi VAPID (TIMON_VAPID_PUBLIC_KEY e TIMON_VAPID_PRIVATE_KEY nell’archivio dei segreti). Riavvia il servizio dopo averle impostate.",
  disabledHere: "Notifiche disattivate per questo dispositivo.",
  enabled: "Notifiche attivate per questo dispositivo.",
  failed: "non riuscita",
  sent: "Inviata a {count, plural, one {# dispositivo} other {# dispositivi}}.",
  serverRefused: "Il server ha rifiutato l’iscrizione.",
  test: "Invia una prova",
  unsupported: "Le notifiche push non sono disponibili qui: servono un’origine HTTPS (per esempio un indirizzo Tailscale) o localhost.",
  title: "Notifiche push",
  scope: "Su questo dispositivo",
  receive: "Ricevere le notifiche",
  receiveHint: "Anche quando Timon è chiuso",
  more: "Altre azioni"
};

// locales/ja.json
var ja_default = {
  denied: "このサイトの通知はブロックされています。ブラウザーの設定で再度許可してから、ページを再読み込みしてください。",
  disabled: "サーバーでプッシュが設定されていません: VAPID キーがありません (TIMON_VAPID_PUBLIC_KEY と、保管庫の TIMON_VAPID_PRIVATE_KEY)。設定したらサービスを再起動してください。",
  disabledHere: "このデバイスの通知をオフにしました。",
  enabled: "このデバイスの通知をオンにしました。",
  failed: "失敗",
  sent: "{count} 台のデバイスに送信しました。",
  serverRefused: "サーバーがサブスクリプションを拒否しました。",
  test: "テストを送信",
  unsupported: "ここではプッシュを利用できません: HTTPS のオリジン (例: Tailscale のアドレス) または localhost が必要です。",
  title: "プッシュ通知",
  scope: "このデバイス",
  receive: "通知を受け取る",
  receiveHint: "Timon を閉じていても届きます",
  more: "その他の操作"
};

// locales/ko.json
var ko_default = {
  denied: "이 사이트의 알림이 차단되어 있습니다. 브라우저 설정에서 다시 허용한 뒤 페이지를 새로 고치세요.",
  disabled: "서버에 푸시가 설정되지 않았습니다: VAPID 키가 없습니다 (TIMON_VAPID_PUBLIC_KEY, 볼트의 TIMON_VAPID_PRIVATE_KEY). 설정한 뒤 서비스를 다시 시작하세요.",
  disabledHere: "이 기기의 알림을 껐습니다.",
  enabled: "이 기기의 알림을 켰습니다.",
  failed: "실패",
  sent: "기기 {count}대로 보냈습니다.",
  serverRefused: "서버가 구독을 거부했습니다.",
  test: "테스트 보내기",
  unsupported: "여기서는 푸시를 사용할 수 없습니다: HTTPS 출처(예: Tailscale 주소) 또는 localhost가 필요합니다.",
  title: "푸시 알림",
  scope: "이 기기에서",
  receive: "알림 받기",
  receiveHint: "Timon이 닫혀 있어도 받습니다",
  more: "추가 작업"
};

// locales/nl.json
var nl_default = {
  denied: "Meldingen zijn geblokkeerd voor deze site. Sta ze opnieuw toe in de browserinstellingen en herlaad de pagina.",
  disabled: "Push is niet ingesteld op de server: de VAPID-sleutels ontbreken (TIMON_VAPID_PUBLIC_KEY, en TIMON_VAPID_PRIVATE_KEY in de kluis). Herstart de dienst zodra ze zijn ingesteld.",
  disabledHere: "Meldingen uitgeschakeld voor dit apparaat.",
  enabled: "Meldingen ingeschakeld voor dit apparaat.",
  failed: "mislukt",
  sent: "Verzonden naar {count, plural, one {# apparaat} other {# apparaten}}.",
  serverRefused: "De server weigerde het abonnement.",
  test: "Test versturen",
  unsupported: "Push is hier niet beschikbaar: het vereist een HTTPS-oorsprong (bijvoorbeeld een Tailscale-adres) of localhost.",
  title: "Pushmeldingen",
  scope: "Op dit apparaat",
  receive: "Meldingen ontvangen",
  receiveHint: "Ook als Timon gesloten is",
  more: "Meer acties"
};

// locales/pl.json
var pl_default = {
  denied: "Powiadomienia są zablokowane dla tej witryny. Zezwól na nie ponownie w ustawieniach przeglądarki i odśwież stronę.",
  disabled: "Push nie jest skonfigurowany na serwerze: brakuje kluczy VAPID (TIMON_VAPID_PUBLIC_KEY oraz TIMON_VAPID_PRIVATE_KEY w sejfie). Po ich ustawieniu zrestartuj usługę.",
  disabledHere: "Powiadomienia wyłączone dla tego urządzenia.",
  enabled: "Powiadomienia włączone dla tego urządzenia.",
  failed: "nie powiodło się",
  sent: "Wysłano do urządzeń: {count}.",
  serverRefused: "Serwer odrzucił subskrypcję.",
  test: "Wyślij test",
  unsupported: "Push jest tu niedostępny: wymaga źródła HTTPS (np. adresu Tailscale) lub localhost.",
  title: "Powiadomienia push",
  scope: "Na tym urządzeniu",
  receive: "Odbieraj powiadomienia",
  receiveHint: "Nawet gdy Timon jest zamknięty",
  more: "Więcej działań"
};

// locales/pt-BR.json
var pt_BR_default = {
  denied: "As notificações estão bloqueadas para este site. Permita-as novamente nas configurações do navegador e recarregue a página.",
  disabled: "O push não está configurado no servidor: faltam as chaves VAPID (TIMON_VAPID_PUBLIC_KEY e TIMON_VAPID_PRIVATE_KEY no cofre). Reinicie o serviço depois de defini-las.",
  disabledHere: "Notificações desativadas neste dispositivo.",
  enabled: "Notificações ativadas neste dispositivo.",
  failed: "falhou",
  sent: "Enviado para {count, plural, one {# dispositivo} other {# dispositivos}}.",
  serverRefused: "O servidor recusou a inscrição.",
  test: "Enviar um teste",
  unsupported: "O push não está disponível aqui: ele exige uma origem HTTPS (por exemplo, um endereço Tailscale) ou localhost.",
  title: "Notificações push",
  scope: "Neste dispositivo",
  receive: "Receber notificações",
  receiveHint: "Mesmo com o Timon fechado",
  more: "Mais ações"
};

// locales/zh-CN.json
var zh_CN_default = {
  denied: "此网站的通知已被阻止。请在浏览器设置中重新允许通知，再刷新页面。",
  disabled: "服务器未配置推送通知：缺少 VAPID 密钥（TIMON_VAPID_PUBLIC_KEY 和机密库中的 TIMON_VAPID_PRIVATE_KEY）。设置后请重启服务。",
  disabledHere: "已为此设备关闭通知。",
  enabled: "已为此设备开启通知。",
  failed: "失败",
  sent: "已发送到 {count} 台设备。",
  serverRefused: "服务器拒绝了订阅请求。",
  test: "发送测试",
  unsupported: "此处无法使用推送通知：需要 HTTPS 来源（例如 Tailscale 地址）或 localhost。",
  title: "推送通知",
  scope: "在此设备上",
  receive: "接收通知",
  receiveHint: "即使 Timon 已关闭",
  more: "更多操作"
};

// src/strings.ts
var t = createTranslator({ de: de_default, en: en_default, es: es_default, fr: fr_default, it: it_default, ja: ja_default, ko: ko_default, nl: nl_default, pl: pl_default, "pt-BR": pt_BR_default, "zh-CN": zh_CN_default });

// src/push-toggle.tsx
function urlBase64ToBytes(base64) {
  const padding = "=".repeat((4 - base64.length % 4) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized);
  const buffer = new ArrayBuffer(raw.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) view[i] = raw.charCodeAt(i);
  return buffer;
}
function deviceLabel() {
  if (typeof navigator === "undefined") return "unknown";
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad|iPod/i.test(ua) ? "iOS" : /Windows/i.test(ua) ? "Windows" : /Mac OS X/i.test(ua) ? "macOS" : /Linux/i.test(ua) ? "Linux" : "other";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Brave/i.test(ua) ? "Brave" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "browser";
  return `${os} · ${browser}`;
}
var OBSTACLE = { unsupported: "unsupported", disabled: "disabled", denied: "denied" };
function PushToggle() {
  const [state, setState] = useState("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [publicKey, setPublicKey] = useState(null);
  const refresh = useCallback(async () => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setState("unsupported");
      return;
    }
    try {
      const r = await fetch("/api/ui/push/config", { cache: "no-store" });
      const j = await r.json();
      if (!j.enabled || !j.public_key) {
        setState("disabled");
        return;
      }
      setPublicKey(j.public_key);
      if (Notification.permission === "denied") {
        setState("denied");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    } catch {
      setState("disabled");
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const enable = useCallback(async () => {
    if (!publicKey) return;
    setBusy(true);
    setMessage(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToBytes(publicKey)
      });
      const json = sub.toJSON();
      const res = await fetch("/api/ui/push/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          device_label: deviceLabel()
        })
      });
      if (!res.ok) {
        await sub.unsubscribe().catch(() => {
        });
        setMessage(t("serverRefused"));
        setState("off");
        return;
      }
      setState("on");
      setMessage(t("enabled"));
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }, [publicKey]);
  const disable = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/ui/push/unsubscribe", {
          method: "POST",
          headers: { "content-type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ endpoint: sub.endpoint })
        }).catch(() => {
        });
        await sub.unsubscribe().catch(() => {
        });
      }
      setState("off");
      setMessage(t("disabledHere"));
    } finally {
      setBusy(false);
    }
  }, []);
  const sendTest = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await fetch("/api/ui/push/test", { method: "POST", cache: "no-store" });
      const j = await r.json();
      setMessage(r.ok ? t("sent", { count: j.devices ?? 0 }) : apiErrorMessage(j, t("failed")));
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }, []);
  const obstacle = OBSTACLE[state];
  const ready = state === "on" || state === "off";
  return /* @__PURE__ */ createElement3(SettingsSection, { title: t("title"), scope: t("scope") }, /* @__PURE__ */ createElement3(
    KitSettingsRow,
    {
      variant: "switch",
      title: t("receive"),
      description: /* @__PURE__ */ createElement3("span", { role: "status" }, message ?? t(obstacle ?? "receiveHint")),
      disabled: obstacle !== void 0,
      aside: state === "on" && /* @__PURE__ */ createElement3(
        KitMenu,
        {
          title: t("more"),
          groups: [{ items: [{ label: t("test"), icon: /* @__PURE__ */ createElement3(Send, null), onSelect: () => {
            void sendTest();
          } }] }],
          trigger: /* @__PURE__ */ createElement3(KitIconButton, { size: "sm", icon: /* @__PURE__ */ createElement3(Ellipsis, null), "aria-label": t("more"), disabled: busy, className: "text-kit-muted-foreground" })
        }
      ),
      control: (p) => /* @__PURE__ */ createElement3(
        KitSwitch,
        {
          ...p,
          disabled: p.disabled || busy || !ready,
          checked: state === "on",
          onCheckedChange: (on) => {
            void (on ? enable() : disable());
          }
        }
      )
    }
  ));
}

// src/client.tsx
var PLUGIN = "web-push";
function apply(ctx) {
  ctx.effect(() => installPackageStyles(PLUGIN, styles_default));
  ctx.effect(() => whileZoneVisible("settings.push", () => ctx.slots.register(
    { slot: "settings.notifications", key: "push", order: -10 },
    scopedToPackage(PLUGIN, PushToggle)
  )));
}
export {
  apply
};
/*! Bundled license information:

lucide-react/dist/esm/shared/src/utils.js:
lucide-react/dist/esm/defaultAttributes.js:
lucide-react/dist/esm/Icon.js:
lucide-react/dist/esm/createLucideIcon.js:
lucide-react/dist/esm/icons/ellipsis.js:
lucide-react/dist/esm/icons/send.js:
lucide-react/dist/esm/lucide-react.js:
  (**
   * @license lucide-react v0.460.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   *)
*/
/*! Licences of the bundled libraries

lucide-react

ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
*/
