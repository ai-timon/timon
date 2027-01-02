---
title: Work until a goal is met
---

An agent often ends its turn before the work is done. Give the conversation a goal, and Timon sends the agent back to work after each turn until another model finds the proof that the goal is met.

## Set a goal

Type it in the message box of a conversation:

```text
/goal the tests in src/export pass and npm run build ends without an error
```

The agent starts at once. At the end of each turn, another model reads what the agent did in that turn. If something is missing, the agent goes back to work with what is left to do.

**Name what proves it.** The checking model does not take the agent's word. It must quote a line that a command or a tool printed during the turn, and Timon looks for that line in the output. "The tests pass and the build is clean" can be proven; "the code is better" cannot. When a goal is hard to prove, Timon tells you and carries on.

Only you can set a goal in your conversations. The command is refused in a conversation that runs a board task or a workflow, which already check their own result.

## Follow it

While a conversation has a goal, a **Goal** button sits in the message box with the number of turns taken, or the state once the agent has stopped. Click it to read the goal, the time worked, the last check and, once the goal is met, the proof. You can pause, resume or clear the goal from there.

The same gestures exist as commands:

| Command | Effect |
| --- | --- |
| `/goal` | Says where the goal stands |
| `/goal pause` | Lets the turn under way finish; nothing follows it |
| `/goal resume` | Goes on |
| `/goal clear` | Forgets the goal; the turn under way finishes |

To replace a goal that is not over, send the new one twice. You can keep writing to the agent while it works: the goal stays.

## What stops it

| State | Why |
| --- | --- |
| **Goal met** | The proof was found in the last turn |
| **Out of reach** | The last turn shows that the goal cannot be reached |
| **Stopped** | The time is up, several turns in a row made no progress, or the limit of turns is reached |
| **Paused** | You paused it or stopped the conversation, a turn or a check failed, Timon restarted, or no provider has any quota left |

Resume a paused or stopped goal when you are ready. After a limit, resuming gives it as much again.

When a provider runs out of quota, the conversation goes on with the next one of its [fallback chain](missions.md#when-a-subscription-quota-is-exhausted), and the goal with it.

## Settings

Open **Settings → Plugins → Goal**. Only an administrator can change these settings.

| Setting | Default | Range |
| --- | --- | --- |
| Longest time, pauses left out | 4 hours | Up to 24 hours |
| Most turns | No limit | Up to 10,000 |
| Turns in a row without progress | 3 | 1 to 5 |
| Change provider at | 90% of the quota | 50 to 95% |
| Model that checks | The lightest model of the conversation's provider | Any model you have connected |

The limits apply to the next goals; a goal at work keeps its own.

Each turn and each check uses the quota of its provider. Give a long goal a limit of turns if that matters to you.
