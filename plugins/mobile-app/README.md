# Mobile app

Official Timon package: lets the Timon mobile app of a phone reach this
computer, so a person follows their agents and answers them from it.

It ships with Timon and can be removed like any plugin. Its switch, in
Settings, Devices & network, Mobile app, is off by default: while it is off, no
relay is contacted and no notification about the agents is sent; only a test a
phone asks for. The person's guide is
`public-docs/docs/usage/mobile-app.md`.

A request from a phone is decrypted here, checked against a closed list of
routes, then replayed on the loopback with the token of that phone. The daemon's
own checks decide: the package lends the phone no right. Over Tailscale the
phone calls the daemon itself and nothing of this goes through the package.

- `src/index.ts`: the daemon half. `src/connection.ts` holds the switch and the
  connection chosen, `src/screen-routes.ts` the routes of the tab (a person
  only; an administrator's session for what touches the whole computer),
  `src/phone-routes.ts` those the installed app calls.
- `src/shared-relay.json`: the relay Timon runs for everyone, its address and
  whether it is open. While it is closed the tab shows it greyed out and nothing
  calls it. Whoever runs Timon's servers sets both with one command, which also
  updates the hosts of `package.json` and builds; people get it with the next
  version of Timon:
  `node plugins/mobile-app/scripts/shared-relay.mjs https://relay.example.com open`
  The server to run at that address is `remote-phone/relay-vps` in the
  ai-timon/timon-mobile-app repository (its README has the installation and the
  ceiling, 500 computers by default), not the Worker of `relay-worker/`, which
  accepts only the computers listed in its `ALLOWED_HOSTS`. Once it is open, the
  guide has to say so too.
- `src/host/`: the bridge to the relay and pairing, the remote terminal, files,
  Kanban, calls, notifications and the setup of a relay on the person's own
  Cloudflare account.
- `src/protocol/`: the end-to-end encryption shared with the phone. Changing a
  format here cuts off the apps already installed.
- `relay-worker/`: the sources of the Cloudflare relay a person sets up for
  their own computer; `src/relay-worker.ts` is
  their generated copy, which a test compares with them.
- `src/client.tsx`: the browser half, the Mobile app tab.
- `locales/`: its strings, one file per language of the app.
- `src/host/phone-texts.json`: what the daemon writes or says to a phone, in the
  language of that phone.

The id stays `timon-remote-phone`, older than the name: installed phones call
`/api/plugins/timon-remote-phone`. Dictation on the computer is not provided:
`voice/status` says so and the app uses the phone's own.

It is built on the system API (`ctx.timon`, `@timon/system`), which only
packages signed by Timon receive: do not start a plugin of yours from it, see
`examples/`.

`npm run build` writes `lib/`, which is committed. `npm run typecheck` checks
both halves. The tests are `orchestrator/src/plugins/mobile-app-*.test.ts`.
