# Local dictation

Official Timon package: the desktop app's speech-to-text engine. It registers in
the `dictation.engine` slot, holding `dictation:engine` like a third-party
engine, and the product reaches it only through that registration.

It ships with Timon and can be removed like any plugin. It has a browser half
only: outside the desktop app there is no bridge, so nothing is registered
there. The models it downloads live under the Timon data folder and stay when
the package goes.

The app treats this engine as the product's own (first in Automatic, no consent
asked, "on this computer") because the daemon vouches for the package, never
because of its id (`isProductEngine` in `app/src/lib/dictation/destination.ts`).
It runs from this computer's copy whatever machine the window drives
(`app/src/lib/plugin-host/remote-plugins.ts`).

- `src/client.tsx`: the registration, the consent card's toast, the styles.
- `src/engine.ts`, `src/desktop-speech.ts`: the engine over the desktop bridge
  (`window.timonDesktop.speech`), which is the one thing a third party has not.
- `src/model-catalog.tsx`, `src/model-controls.tsx`, `src/model-import.tsx`,
  `src/model-view.ts`: the pane's catalog, its downloads and its imports.
- `src/voice-settings.ts`, `src/plugin-packs.ts`: the language of the voice and
  the models a plugin offers.

Its strings are the app's (`dictation.*` in `app/src/locales/<lang>/core.json`),
read through `@timon/ui`: the pane is painted inside the app's Settings, beside
the other engines, and half its keys are the app's own.

It uses the platform surfaces (`@timon/ui`, `@timon/system`), which only
packages signed by Timon receive: do not start a plugin of yours from them, see
`examples/`.

`npm run build` writes `lib/`, which is committed. `npm run typecheck` checks it.
Its tests live with the app's, in `app/src/lib/dictation/local/`.
