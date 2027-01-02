# plugin-mission-row

Replaces the line of a conversation (slot `mission.row`) in every list of
missions — the Missions widget and page, the composer's popup, the cockpit, the
phone — with two plain lines of text. The product's lines come back as soon as
the plugin is removed.

The component takes no props: it reads `useMissionRow()` from `@timon/ui`
(client API 45):

- `id`, `title`, `agent` (`name`, `label`), `project` (only when it is not the
  one the list is about), `group` (the workstream, where the list does not
  already say it);
- `state` (`waiting`, `working`, `failed`, `idle`) and `stateLabel`, the same in
  translated words (`null` at rest);
- `time` (ready to show) and `at` (epoch ms), `selected`, `pinned`, `archived`;
- `works`: how many tasks and missions it started, and how many wait, run or
  failed;
- `open()`, which opens the conversation, or what waits for an answer in it.

The list keeps the data, the right-click menu, the drag, the actions at the end
of the line and the works folded under it. What a replacement must respect is in
[Slots](../../public-docs/docs/plugins/slots.md), under `mission.row`.

The package deliberately ships no `SIGNATURE` file.
