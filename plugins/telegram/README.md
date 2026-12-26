# Telegram

Official Timon package: keeps the two workers of the inbound channels running
beside the daemon, so you can talk to an agent from Telegram.

It ships with Timon **switched off** and can be removed like any plugin. Two
pollers on one bot take each other's messages: before you switch it on, stop
the `telegram-poll` and `reply-worker` services if you run them with Docker
Compose. A channel is a file of `~/.timon/channels/`; removing the package
leaves them where they are.

- `src/index.ts`: starts the workers, and stops them when the package leaves.
- `src/workers.ts`: when they run, their environment, and their supervision.

The workers themselves (`app/src/workers/`) belong to the app, which also
receives the messages.

It is built on the system API (`ctx.timon`), which only packages signed by
Timon receive: do not start a plugin of yours from it, see `examples/`.

`npm run build` writes `lib/`, which is committed. `npm run typecheck` checks
the code.
