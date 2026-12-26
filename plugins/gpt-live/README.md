# Voice calls

Official Timon package: talking out loud with a mission, through GPT-Live.

It ships with Timon and can be removed like any plugin. It serves
`/api/gpt-live/*` and the spoken turns of a mission. The button of the
composer, the call itself (microphone, sound) and the Voice settings are part
of the chat: without the package they are not shown.

- `src/routes.ts`: status, playback reports, spoken turns kept in the thread.
- `src/codex/`: the call, one `codex app-server` process held for its length, on
  the ChatGPT sign-in the caller's Codex missions use. Its private folder,
  under `voice-runs` in the Timon home, is removed with the call.

It is built on the system API (`ctx.timon`), which only packages signed by
Timon receive: do not start a plugin of yours from it, see `examples/`.

`npm run build` writes `lib/`, which is committed. `npm run typecheck` checks
the sources.
