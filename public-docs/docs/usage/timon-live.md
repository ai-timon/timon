---
title: Timon Live (preview)
sidebar_position: 8.6
---

Timon Live is a call with Timon that follows you from page to page. You ask for work out loud (or in writing), Timon records it, the agents do it, and you carry on talking about something else. When a result matters, Timon tells you at a pause; everything else stays in writing in your thread.

This is a **preview**: it is off by default. When no voice engine can run, it falls back to a simulation that never opens the microphone and never calls an AI.

## Turning it on

Open **Settings → Plugins → Timon Live** and turn on **Timon Live**. It is separate from GPT-Live: turning one on or off never changes the other.

Once it is on, **Talk to Timon** appears at the foot of the navigation. The shortcut **Alt+Shift+T** opens it from any page.

## A call

Click **Talk to Timon**: a call card opens and stays on screen while you move between pages. Click **Start talking** to begin the call: the microphone never opens before that second click. Changing page never ends the call. Closing the card only hides it; the call goes on.

- **Hang up** closes the microphone and stops the voice at once, before anything else.
- **Interrupt** stops Timon mid-sentence. Speaking over Timon does the same, as soon as your voice rises over its own, before your words are even recognized.
- What you say a few seconds after hanging up is kept in the thread, marked as heard after the call, and never acted on.
- Opening a call in another window or on another device ends the call here; the card says so.

When what it hears is plainly not for it (people talking among themselves, you speaking to someone else, or asking it to step back), Timon says nothing: it plays two short falling notes and goes on standby, and the words that were not for it are erased from the thread. On standby, what the microphone hears is neither shown, kept nor sent (the ChatGPT voice is the exception, see [Voice engines](#voice-engines)), and Timon announces nothing: a result to tell you waits until you call it back. Say "Timon" to call it back (two rising notes), click **Call Timon back**, or type a message. When several people talk with Timon, it answers whoever speaks to it; when they talk among themselves about something it could help with, it asks once whether it may join in.

In the desktop app, the call card offers **Hear "Timon" better** during standby: a small detector (6 to 14 MB depending on your language, downloaded once, checked against its published checksums) that runs on your computer and listens only for the name while Timon is on standby. It hears "Timon" even when the dictation writes it as another word. It keeps nothing and sends nothing: it only tells the call that the name was said. Without it, the name written by the dictation still calls Timon back, and so do the names the dictation often writes in its place ("Simon", "Timothy", "Jimon", "Tim on") when they are said the way one calls someone: alone, at the start of a phrase and set apart ("Simon, are you there?"), or at its end. "I saw Simon at lunch" does not.

Saying "Stop" alone pauses: Timon goes quiet and asks whether you want it to step back or the work under way stopped for good. Work stops for good only on a clear order ("Stop the documentation review").

What you say shows in the thread as you speak, and the thread follows it unless you scrolled up to read. Timon takes its time when you think aloud: when a phrase sounds unfinished, it waits for the rest, and answers after a few seconds of silence. When you go on right after a short pause while Timon is already thinking about the beginning, it answers the whole sentence, never half of it. Calling its name twice while it answers gets one answer. Sounds without words ("um", "hmm") and, if you do not speak English, a lone English word the dictation invents from a noise, are left out: they are never shown, sent, nor cut Timon off.

Your thread with Timon belongs to your account. **Erase the thread** deletes it.

## Voice engines

Timon Live does not depend on one provider. Each way of talking is an engine, and the call uses the first one that can run:

1. **Voice chain** (the default): three parts, each replaceable.
   - **Listening** uses the dictation you chose in **Settings → Interface → Voice dictation** (the desktop app's local model, a plugin's engine, or your browser's recognition), with the same consent as the chat mic.
   - **Answering** uses the AI provider Timon runs by default, in a call with no tools at all. It sees only a short role, your last turns in this thread, and the names of the projects and agents you may start work on. When the provider can, it starts as the call opens and stays open until you hang up (or after five silent minutes), so each answer comes in a few seconds; otherwise it starts again for every answer, which is slower. Answering needs the same right as a chat (starting missions): without it, Timon says it cannot answer, and only the simulated voice works.
   - **Speaking** uses the desktop app's local voice once you have downloaded it, and your system's voices otherwise (see [The local voice](#the-local-voice)).
2. **Simulated voice**: a scripted demonstration, with the microphone closed.

A third engine is never used unless you name it: **ChatGPT voice** (experimental). Set **Preferred Timon Live voice engine** to `chatgpt-voice`. OpenAI's real-time voice then hears you and answers with its own voice, on the ChatGPT plan signed in to Codex on the computer Timon runs on: every account of this Timon uses that plan.

- **Your voice goes to OpenAI** for the whole call, and with it what you type, what Timon says (results it announces included) and the names of the projects and agents you may start work on. This engine has no standby: it stays silent when you speak to someone else, but it still hears you, and those words stay in the thread. Hang up to stop it listening. It does not run when **everything on this machine** is on.
- It has no access to your files, to the tools of Codex or to the services connected to your ChatGPT account. The work you ask for goes through Timon, with the same rights and the same record as with the voice chain. If the session tries to use anything else, Timon ends it.
- It relies on a feature Codex still marks as experimental: a Codex update can break it. Without Codex, the next engine takes the call and the card says so. When Codex is there but the voice cannot open (not signed in, refused), the call goes on in writing.

A plugin can add its own engine, such as another provider's live voice; it is chosen by the same rule.

The **Engines** button of the call card shows what a call uses: the engines in their order, the dictation, the provider and model of the dialogue (and why the one you named was passed over), the voice, and the rule.

Two settings in **Settings → Plugins → Timon Live** set the rule:

- **Preferred Timon Live voice engine**: `auto`, or the id of an engine to try first. When it cannot run, the next one is used and the call says which one and why.
- **Timon Live: everything on this machine**: only engines whose every part runs on your computer, and work that stays on it. A call that cannot meet it does not open. Your browser's recognition and its voices, and the AI provider, count as leaving the machine unless Timon can tell otherwise.
- **Timon Live: dictation**, **AI provider of the dialogue**, **model of the dialogue**, **voice** and **the voice's name**: each part of the voice chain, chosen on its own. Empty means the default: the chat's dictation, Timon's default provider and its default model, the desktop app's local voice or the most natural system voice of your language. Naming a system voice makes it speak in place of the local one. A small fast model makes the answers quicker. A part named that cannot run here is replaced by the default one, and the call says so.
- **Timon Live: thinking level of the dialogue**: empty for the model's own level, or a level the model accepts (for example `low`): a lower level makes spoken answers quicker. A level the model does not know makes it fail to answer.
- **Timon Live: only the voice near the microphone** (on by default): a phrase counts only when it is said clearly louder than the room around it, so people talking further away or a television are not taken for you. Your dictation still hears them; Timon simply does not act on what they say. Turn it off if Timon Live misses what you say from a distance.

## The local voice

The desktop app can speak with a neural voice computed on your computer: nothing Timon says is sent anywhere to be read aloud. It is not part of the app: open **Settings → Interface → Voice dictation**, and under **Timon Live's voice** click **Download**. The same card shows its licence, pauses the download and deletes the voice. The next call uses it, with nothing else to set.

Three voices speak French, in two downloads: **Siwis** (about 64 MB), and **Jessica and Pierre** together (about 77 MB). To choose who speaks, write `siwis`, `jessica` or `pierre` in **Timon Live: the voice's name**; empty means Siwis when it is installed, the other two otherwise. When Timon runs in another language, in a browser or on a phone, or before the download, your system's voices speak as they always did. If the local voice breaks during a call, the system's take over until you hang up, unless **everything on this machine** is on: Timon then goes on without a voice, and its answers stay readable in the card.

## Asking for work

Say what you want done, and on which project: Timon records one job per agent, then confirms. It only says "recorded" once Timon has actually saved the request. You can only ask for work on projects you are allowed to launch work on; any other request is refused and nothing starts.

Each job shows on the card with its state and, when it ends, its result in writing. For each job you choose:

- **Tell me here if it fails**: Timon speaks up once, at a pause, and only for a confirmed failure.
- **Do not announce**: the result stays in writing.
- **Stop**: the job is stopped and is never announced.

Hanging up does not stop the work: jobs carry on, and their results are waiting in the thread next time.

Timon never says something it is not sure of. A report it cannot read, a run that did not finish or two results that disagree are shown in writing as such, and are never announced as a failure or a success. A job that may have started just before an interruption is marked **State to verify**: Timon does not start it again by itself.

## What the agents may do

Work asked through Timon Live is **read-only** on your projects: the agents read and report, they never change a file. With **Simulated agents**, Timon reads the files itself, without any AI. An administrator can switch the work to real agent missions (setting `TIMON_LIVE_EXECUTOR` to `missions`); those missions run in read-only mode, whatever the agent decides.

## Privacy

With the simulated voice, nothing you say leaves your computer: the microphone stays closed and you type instead. With the voice chain, your voice goes where your dictation sends it, and your words go to the AI provider that answers; the card names the engine in use. With the ChatGPT voice, everything the microphone hears during the call goes to OpenAI, along with what you type and what Timon says. Words erased from the thread (standby, **Erase the thread**) are also forgotten by the answering provider's open session, which starts afresh; what that provider keeps on its own side follows its own rules. Timon Live announces a result only if your account can still see the project at the moment it speaks.
