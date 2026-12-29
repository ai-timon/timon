import React from 'react';

/** A made-up vault, large enough for the graph styles to show their shape. */
const FOLDERS: [name: string, sections: string[], names: string[]][] = [
  ['Projects', ['Maple Works', 'Plum Studio'], ['Quote', 'Style guide', 'Launch plan', 'Site map', 'Review notes', 'Budget', 'Contract', 'Moodboard']],
  ['Journal', ['Spring', 'Summer'], ['Monday walk', 'Meeting notes', 'Rainy day', 'Long weekend', 'Train ride', 'Quiet morning']],
  ['Reading', ['Essays', 'Novels'], ['The slow map', 'On rivers', 'Night trains', 'Paper cities', 'A field guide', 'Letters home']],
  ['Recipes', ['Bread'], ['Bread oven', 'Oven notes', 'Rye loaf', 'Plum tart', 'Broth', 'Pickles']],
  ['Workshop', ['Tools'], ['Workbench', 'Oak shelf', 'Sharpening', 'Varnish', 'Hinges']],
  ['Garden', ['Sowing', 'Beds'], ['Spring sowing', 'Garden plan', 'Compost', 'Tomatoes', 'Frost dates']],
];
const SHARE = [38, 49, 41, 34, 24, 14];
const HOUR = 3_600_000;
export const NOW = Date.UTC(2026, 11, 28, 9);

/** The same draw every time: the picture must not change between two visits. */
function draw(seed: number): () => number {
  let state = seed;
  return () => {
    state = Math.imul(state ^ state >>> 15, 2246822519) + 1831565813 | 0;
    return (state >>> 0) / 4294967296;
  };
}

export function vault(size: number) {
  const next = draw(7);
  const notes = FOLDERS.flatMap(([folder, sections, names], group) =>
    Array.from({ length: Math.max(1, Math.round(SHARE[group]! / 200 * size)) }, (_, i) => {
      const title = names[i % names.length]! + (i < names.length ? '' : ' ' + (Math.floor(i / names.length) + 1));
      const section = sections[i % sections.length]!;
      return { title, group, folder: folder + ' / ' + section, path: [folder, section, title + '.md'].join('/'),
        modifiedAt: NOW - Math.round((3 + next() * 400) * 24) * HOUR };
    }));
  // Each folder has one or two notes that most of the others point to; few links leave it.
  const all = notes.map(note => {
    if (next() < 0.05) return { ...note, links: [] };
    const near = notes.filter(other => other.group === note.group && other !== note);
    const targets = [near[Math.floor(next() ** 3 * near.length)], next() < 0.4 ? notes[Math.floor(next() * notes.length)] : undefined];
    return { ...note, links: Array.from(new Set(targets.flatMap(target => target && target !== note ? [target.path] : []))) };
  });
  const sowing = all.find(note => note.title === 'Spring sowing');
  const find = (title: string) => all.find(note => note.title === title);
  for (const [i, title] of ['Spring sowing', 'Meeting notes', 'Oven notes'].entries()) {
    const note = find(title);
    if (note) note.modifiedAt = NOW - (i + 1) * 5 * HOUR;
  }
  if (!sowing) return all;
  const linked = ['Garden plan', 'Compost', 'Meeting notes'].flatMap(title => find(title)?.path ?? []);
  sowing.links = [...linked, 'Seed swap'];
  return all.map(note => note !== sowing ? note : { ...note,
    properties: <dl><dt>Tags</dt><dd>#garden #spring</dd><dt>Status</dt><dd>In progress</dd><dt>Written by</dt><dd>Moss</dd></dl>,
    body: <p>Tomatoes and peppers under cover from mid-March, see <a href="#garden-plan" onClick={event => event.preventDefault()}>Garden plan</a>. Prick out once the nights stay above 10 °C.</p>,
  });
}

export const rules = [
  { id: 'reply', scope: 'global', type: 'preference', sentence: 'Answer in English, first names only', date: 'Nov 12' },
  { id: 'capture', scope: 'global', type: 'decision', sentence: 'A screenshot before saying “it’s done”', date: 'Dec 3' },
  { id: 'tests', scope: 'project', scopeName: 'Plum Studio', type: 'pitfall', sentence: 'Tests go through the package’s script', date: 'Yesterday', source: 'Garden/Sowing/Spring sowing.md' },
  { id: 'branch', scope: 'project', scopeName: 'Plum Studio', type: 'decision', sentence: 'One branch per step, never on main', date: 'Dec 9', source: 'Projects/Maple Works/Quote.md' },
  { id: 'temporary', scope: 'project', scopeName: 'Plum Studio', type: 'pitfall', sentence: 'The temporary folder is emptied at every restart', date: 'Today' },
  { id: 'severity', scope: 'role', scopeName: 'Reviewer', type: 'preference', sentence: 'Sort remarks by severity', date: 'Nov 28' },
] as const;

export const dreams = [
  { id: 'merge', kind: 'merge', title: 'Merge two notes', reason: 'They describe the same oven, two weeks apart.',
    sources: ['Recipes/Bread/Bread oven.md', 'Recipes/Bread/Oven notes.md'] },
  { id: 'link', kind: 'link', title: 'Link a lone note', reason: 'It quotes three books you already have notes on.',
    sources: ['Reading/Essays/A field guide.md', 'Reading / 2026'] },
  { id: 'archive', kind: 'archive', title: 'Archive the draft', reason: 'Not opened for 140 days, and nothing links to it.', sources: ['Travel draft'] },
] as const;
