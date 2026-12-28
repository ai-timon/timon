# plugin-ui-gallery

The 64 components of [`@timon/ui`](../../public-docs/docs/plugins/ui-kit.md#flat-components),
one screen each, with their states and made-up data. Read it to pick a component
before you build one.

- `route: /ui-gallery`
- Minimum API: **42**
- No permission, no route, no setting: the page reads and writes nothing.

```bash
timon plugin add ./examples/plugin-ui-gallery
```

It is unsigned: turn on developer mode first. Then open `/ui-gallery`.

The header switches between dark and light, and between the desktop page and the
same page in a frame 390 px wide, where overlays turn into phone sheets. The
address names the component on screen, for example
`/ui-gallery?component=Dialog&theme=light`.

The mascots are still images from `assets/mascots/`, inlined by the build. They
are not covered by the MIT licence of the code: see
[`assets/mascots/NOTICE.md`](assets/mascots/NOTICE.md).

`lib/client.js` is built from `src/`. After a change, from this folder:

```bash
npm run build
```
