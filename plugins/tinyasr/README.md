# TinyASR dictation (experimental)

A `dictation.engine` occupant that runs
[TinyASR](https://github.com/dkaraush/tinyasr) in the window, in English and
French. Optional: nothing is downloaded before someone asks for a language in
Settings, Interface, Voice, and Timon never picks this engine by itself.

- **Daemon half** (`src/index.ts`): downloads the recognizer (WebAssembly) and
  the models from addresses pinned to an exact revision, checks the sha256 of
  each file before keeping it, stores them in `speech/tinyasr` under the Timon
  home, and serves them to the page. The page could not fetch them itself:
  the window's Content-Security-Policy only allows the app's own origin.
- **Browser half** (`src/client.tsx`): runs the recognizer in a worker. No
  audio leaves the window. The WebAssembly module gets a clock and nothing
  else; one that asks for another import is refused.

The pins are in `src/assets.ts`. Moving them means reading the upstream sources
again: `src/client/worker-source.ts` calls the C API of `include/tinyasr.h` by
hand.

Licences of what is downloaded: see `NOTICE`.
