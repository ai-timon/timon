---
title: Group missions by goal
sidebar_position: 12.8
---

Timon lists missions by agent and by date. It does not know what they are **for**: a goal, a client, a release, a ticket of your tracker. Your plugin may know. It names its groups and the work of each, and Timon finds the missions behind that work, to show them together. The bundled [Chantiers](../usage/jobs.md) plugin does it for its workstreams. Requires **API 45** and the **`mission-groups:provide`** permission.

```json
{
  "timon": {
    "apiVersion": 45,
    "permissions": ["mission-groups:provide"]
  }
}
```

`mission-groups:provide` only lets you name groups. Your plugin is told nothing about the missions Timon finds; reading them takes [`missions:read`](permissions.md).

## Register the source

Call `ctx.missionGroups.register` from `apply`, once per plugin:

```js
const handle = ctx.missionGroups.register({
  read({ ownerUserId }) {
    return clients.of(ownerUserId).map((client) => ({
      id: client.id,
      title: client.name,
      project: 'web',
      note: 'Waiting for the signed quote',
      progress: { done: 2, total: 5 },
      closedAt: client.archivedAt,
      work: [
        { kind: 'task', ref: client.taskId },
        { kind: 'mission', ref: client.conversationId },
      ],
    }))
  },
})
```

| Field | Rule |
| --- | --- |
| `id` | Stable, 1 to 100 letters, digits, `.`, `_`, `-` or `:`. Timon names the group `<plugin id>:<id>`. |
| `title` | One line, up to 200 characters. |
| `project` | Optional. The slug of its project. |
| `progress` | Optional. Steps `done` over `total`; add `percent` when they do not weigh the same. |
| `note` | Optional. One line, up to 500 characters: the next step, or what it waits for. |
| `rank` | Optional. Lowest first; the order of your answer otherwise. Open groups always come before closed ones. |
| `closedAt` | Optional. When it ended, in milliseconds. It leaves the default list a week later. |
| `work` | The work it names, below. |

An answer holds at most 1,000 groups and 10,000 pieces of work.

## The work of a group

| `kind` | `ref` | Missions found |
| --- | --- | --- |
| `mission` | A mission id | The mission, and those it started |
| `task` | A task id | The missions of the task and of every task that followed it: review, merge, documentation |
| `series` | The id of the mission that opened the series | The missions of its tasks |
| `todo` | The number of a TO DO idea | The missions of the tasks that carry it out |

Name the root and let Timon follow: link the first task, not its review. When a mission could belong to several groups, the nearest wins: itself, then its task, its idea, its series, and last the mission that started it. Work that two groups name belongs to both.

A conversation that launched the work of a group without being named by it is shown as having **started** that work. It is not counted among the missions of the group, and may have started several.

## What `read` must do

- **Answer for one account.** Return the groups of `ownerUserId` and nothing else. `read` runs outside any request, so `ctx.user()` is `undefined`. Timon drops the missions this person may not see, but shows your titles and notes as they are.
- **Answer at once.** `read` is called each time the groups are shown, and aborted after 3 seconds. Answer from what your plugin holds; refresh it from elsewhere at your own pace.
- **Give closed groups too.** A mission keeps its group once the work is over.
- **Call `handle.changed(ownerUserId)` when something moved**, so that open screens read the groups again. Without an account, every account's screens do. Calls are grouped.

## Let a person place a mission

Add `assign` next to `read`, and the menu of each conversation in the missions list gets a **Workstream** entry, which puts it in one of your open groups and takes it out again:

```js
ctx.missionGroups.register({
  read,
  assign({ ownerUserId, groupId, missionId, remove }) {
    const client = clients.of(ownerUserId).find((one) => one.id === groupId)
    if (!client) throw new Error('unknown client')
    if (remove) client.missions.delete(missionId)
    else client.missions.add(missionId)
  },
})
```

Timon calls it only for a signed-in person, for a group your `read` names for this account, and for a mission this person may see. Like `read`, it runs outside any request: act for `ownerUserId` only. Name the mission in the `work` of the group from then on. Timon reads your groups again by itself. A throw tells the person it failed.

Without `assign`, your groups are read-only from the list.

## When something breaks

A `read` that throws, or whose answer breaks a rule above, leaves out **all** the groups of your plugin: Timon reports your plugin as not answering, and the daemon's log says why. Other plugins are not affected. When your plugin is turned off, its groups leave and the missions stay.

An account sees your groups only if it may use your plugin. The same groups are read through the API: [Missions by goal](../usage/missions.md#missions-by-goal).
