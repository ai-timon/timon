# plugin-hello

A minimal example of a complete plugin: a host route, a page and its menu entry,
a widget and an editable setting. The guide to write and install it is
[Your first plugin](../../public-docs/docs/plugins/quickstart.md).

Draw the menu entry with `NavLink` from `@timon/ui` (API 15) and register it with
`key` set to the page's route: it folds to its icon with the menu, lights on its
page, and the user can move or hide it like any other entry.

The package deliberately ships no `SIGNATURE` file.
