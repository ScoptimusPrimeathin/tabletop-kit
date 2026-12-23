// =============================================================
// log.js — the session log + Markdown / Obsidian export
// -------------------------------------------------------------
// Every result (dice, cards, tables, Mythic) becomes a log entry:
//   { id, ts, kind, title, body, sent }
//     kind  — 'dice' | 'card' | 'tarot' | 'table' | 'mythic'
//             | 'track' | 'note' | 'session' | 'scene'
//     title — one-line summary, e.g. "2d6+1 → 9"
//     body  — Markdown details (can be empty)
//     sent  — true once it has been sent to Obsidian
//
// In a scene (v0.8.3) an entry also has:
//     scene — id of the scene entry it belongs to
//     story — body lines worth keeping in the scene note (see storyOf)
//     skip  — true = left out of the scene note, still in the log
//
// A 'scene' entry is the heading of a scene. Scenes made since v0.8.3
// also carry { n, place, goal, next, diary, open, nextSent, diarySent }.
// Older ones only have a title and stay plain dividers.
//
// A 'session' entry is a divider: "the current session" means
// every entry after the most recent session divider.
// =============================================================

import { state, save, emit } from './state.js';
import { logURI, go } from './obsidian.js';
import { uid } from './rng.js';
import { sceneHeading, lonelogBody } from './lonelog.js';

const MAX_ENTRIES = 3000; // old entries roll off so storage never balloons

/**
 * Add an entry to the log. Returns the entry. While a scene is open,
 * the entry joins it.
 *   story: the part of body that tells the story (random events, what an
 *          NPC wants…), one item per line. Dice math stays out of it.
 */
export function addLog(kind, title, body = '', story) {
  const entry = { id: uid(), ts: Date.now(), kind, title, body, sent: false };
  if (story !== undefined) entry.story = story;
  if (kind === 'session') endScene(); // a new session never continues an open scene
  else if (kind !== 'scene' && openScene()) entry.scene = openScene().id;
  state.log.push(entry);
  if (state.log.length > MAX_ENTRIES) state.log.splice(0, state.log.length - MAX_ENTRIES);
  save('log');
  emit();
  return entry;
}

/**
 * Log a table roll (the result of rollTable). Pass the entry of an earlier
 * roll to replace it, unless it's gone or Obsidian already has it.
 */
export function addTableRoll(r, name = r.table.name, replace = null) {
  const title = `${name} (${r.shown}): ${r.text}`;
  const old = replace && state.log.find((e) => e.id === replace.id && !e.sent);
  if (old) { updateEntry(old.id, { title, die: r.size }); return old; }
  const entry = addLog('table', title);
  entry.die = r.size; // for "d20=7" in a scene note
  return entry;
}

export function startSession(name) {
  const title = name || `Session — ${new Date().toLocaleDateString()}`;
  return addLog('session', title);
}

/** Entries in the current session (after the last divider). */
export function currentSession() {
  let start = 0;
  for (let i = state.log.length - 1; i >= 0; i--) {
    if (state.log[i].kind === 'session') { start = i; break; }
  }
  return state.log.slice(start);
}

// ---------------------------------------------------------------
// Scenes. Per campaign: they are log entries, so they are saved,
// backed up and exported with the campaign's log.
// ---------------------------------------------------------------
const isScene = (e) => e.kind === 'scene' && e.n !== undefined;
export const sceneById = (id) => state.log.find((e) => e.id === id && isScene(e)) || null;
export const openScene = () => state.log.findLast((e) => isScene(e) && e.open) || null;
export const lastScene = () => state.log.findLast(isScene) || null;
export const sceneTitle = (s) => `Scene ${s.n}${s.place ? `: ${s.place}` : ''}`;
const linesOf = (scene) => state.log.filter((e) => e.scene === scene.id);

/** Start a scene (ends the open one). n = scene number, shared with Mythic. */
export function startScene({ n, place = '', goal = '' }) {
  endScene();
  const s = addLog('scene', '');
  Object.assign(s, { n, place: place.trim(), goal: goal.trim(), next: '', diary: '', open: true });
  s.title = sceneTitle(s);
  return s;
}

/** Close the open scene, if any. Later entries no longer join it. */
export function endScene() {
  const s = openScene();
  if (!s) return;
  s.open = false;
  save('log'); emit();
}

/** Carry on with an ended scene (ends the open one). */
export function reopenScene(id) {
  endScene();
  const s = sceneById(id);
  if (s) s.open = true;
  save('log'); emit();
}

/** Change place, goal, next or diary. */
export function updateScene(id, changes) {
  const s = sceneById(id);
  if (!s) return;
  Object.assign(s, changes);
  s.title = sceneTitle(s);
  save('log'); emit();
}

/** Remove a scene heading; its lines stay in the log. */
export function removeScene(id) {
  state.log.forEach((e) => { if (e.scene === id) { delete e.scene; delete e.skip; } });
  removeEntry(id);
}

export function updateEntry(id, changes) {
  const e = state.log.find((x) => x.id === id);
  if (e) Object.assign(e, changes);
  save('log'); emit();
}

/** Next or diary text that Obsidian doesn't have yet. */
const tailPending = (s) => isScene(s) && ((!!s.next && s.next !== s.nextSent) || (!!s.diary && s.diary !== s.diarySent));
/** Does this entry still need sending? */
const isPending = (e) => !e.skip && (!e.sent || tailPending(e));
export const pendingEntries = () => state.log.filter(isPending);
/** A scene's heading and lines: only the unsent ones, or all of them. */
export function sceneEntries(scene, all = false) {
  return [scene, ...linesOf(scene)].filter((e) => (all ? !e.skip : isPending(e)));
}

export function removeEntry(id) {
  state.log = state.log.filter((e) => e.id !== id);
  save('log');
  emit();
}

// Callout types per kind. Obsidian renders any type; these just
// pick nicer built-in colours/icons.
const CALLOUT = {
  dice: 'example', card: 'abstract', tarot: 'abstract', table: 'info',
  mythic: 'question', track: 'tip', npc: 'quote',
};

/** What a scene note keeps under a result. Older NPC and Apothecaria entries are all story. */
const storyOf = (e) => e.story ?? (['npc', 'apo'].includes(e.kind) ? e.body : '');

/**
 * One scene as a short note in Lonelog notation (lonelog.js): heading, goal,
 * lines, Next, diary.
 * onlyNew: the parts Obsidian already has are left out, under a
 * "(continued)" heading.
 */
function sceneMarkdown(scene, entries, onlyNew) {
  const hasHeading = entries.includes(scene);
  const continued = !hasHeading || (onlyNew && scene.sent);
  const out = [sceneHeading(scene, continued)];
  if (!continued && scene.goal) out[0] += `\n${scene.goal.includes('*') ? scene.goal : `*${scene.goal}*`}`;
  const body = lonelogBody(entries.filter((e) => e !== scene && !e.skip), storyOf);
  if (body) out.push(body);
  if (hasHeading) {
    if (scene.next && !(onlyNew && scene.next === scene.nextSent)) out.push(`**Next:** ${scene.next}`);
    if (scene.diary && !(onlyNew && scene.diary === scene.diarySent)) out.push(scene.diary.split('\n').map((l) => `> ${l}`).join('\n'));
  }
  return out.join('\n\n');
}

/**
 * Convert entries to Markdown for pasting/sending to Obsidian.
 *   onlyNew: skip scene parts that were already sent
 *   single:  one entry on its own, so no scene heading around it
 */
export function toMarkdown(entries, { onlyNew = false, single = false } = {}) {
  const style = state.settings.exportStyle;
  const out = [];
  const done = new Set(); // scenes already written (a reopened scene stays in one piece)
  for (const e of entries) {
    const scene = single ? null : isScene(e) ? e : e.scene && sceneById(e.scene);
    if (scene) {
      if (done.has(scene.id)) continue;
      done.add(scene.id);
      const part = entries.filter((x) => x === scene || x.scene === scene.id);
      if (part.some((x) => !x.skip)) out.push(sceneMarkdown(scene, part, onlyNew));
      continue;
    }
    if (e.kind === 'session') { out.push(`## ${e.title}`); continue; }
    if (e.kind === 'scene') { out.push(`### ${e.title}`); continue; }
    if (e.kind === 'note') { out.push(e.title + (e.body ? `\n${e.body}` : '')); continue; }
    if (style === 'callout') {
      const lines = [`> [!${CALLOUT[e.kind] || 'note'}] ${e.title}`];
      if (e.body) e.body.split('\n').forEach((l) => lines.push(`> ${l}`));
      out.push(lines.join('\n'));
    } else {
      out.push(`- **${e.title}**` + (e.body ? `\n  ${e.body.replace(/\n/g, '\n  ')}` : ''));
    }
  }
  return out.join('\n\n') + '\n';
}

/** The campaign's log destination (see obsidian.js). */
export const obsidianURI = (markdown) => logURI(markdown);

/** Send everything Obsidian doesn't have yet to the campaign's log note. */
export function sendUnsentToObsidian() {
  const unsent = pendingEntries();
  if (!unsent.length) return 0;
  const link = logURI(toMarkdown(unsent, { onlyNew: true }));
  markEntriesSent(unsent);
  go(link);
  return unsent.length;
}

/** Mark entries as sent (after they went to some note). */
export function markEntriesSent(entries) {
  entries.forEach((e) => {
    if (e.skip) return; // left out, so it was never sent
    e.sent = true;
    if (isScene(e)) { e.nextSent = e.next; e.diarySent = e.diary; }
  });
  save('log');
  emit();
}
