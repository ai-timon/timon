// src/client.tsx
import { whileModuleOff } from "@timon/system";
function apply(ctx) {
  whileModuleOff(ctx, "@timon/triggers", (held) => {
    held.effect(() => {
      const leaves = [];
      let gone = false;
      void import("/api/ui/plugin-bundles/routines/client-stand-in-4XT4KG6X.js").then(({ standIn }) => {
        if (gone) return;
        standIn({ ...held, effect: (setup) => {
          const leave = setup();
          if (leave) leaves.push(leave);
        } });
      }).catch((err) => {
        if (!gone) console.warn("The routines page could not be loaded", err);
      });
      return () => {
        gone = true;
        for (const leave of leaves.splice(0).reverse()) leave();
      };
    });
  });
}
export {
  apply
};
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
