// =============================================================
// log.js — the session log + Markdown / Obsidian export
// -------------------------------------------------------------
// Every result (dice, cards, tables, Mythic) becomes a log entry:
//   { id, ts, kind, title, body, sent }
//     kind  — 'dice' | 'card' | 'tarot' | 'table' | 'mythic'
//             | 'track' | 'job' | 'note' | 'session' | 'scene' | 'fight'
//     title — one-line summary, e.g. "2d6+1 → 9"
//     body  — Markdown details (can be empty)
//     sent  — true once it has been sent to Obsidian
//     star  — true for a line you starred (v0.8.28)
// A line you typed is a 'note'; its mode, who and name are in voices.js.
// A 'fight' entry is one round, with its turns (see swfight.js).
//
// In a scene (v0.8.3) an entry also has:
//     scene — id of the scene entry it belongs to
//     story — body lines worth keeping in the scene note (see storyOf)
//     skip  — true = left out of the scene note, still in the log
//
// A 'scene' entry is the heading of a scene. Scenes made since v0.8.3
// also carry { n, place, goal, next, diary, open, nextSent, diarySent },
// since v0.8.24 here: keys of the people in the scene, and since
// v0.8.56 at: id of the place card it belongs to (see places.js).
// Older ones only have a title and stay plain dividers.
//
// A 'session' entry is a divider: "the current session" means
// every entry after the most recent session divider. Scene numbers
// start at 1 in each session (v0.8.23).
//
// The log has no size limit: since v0.8.23 it is the only journal.
// =============================================================

import { state, save, emit, activeCampaign } from './state.js';
import { logURI, go } from './obsidian.js';
import { uid } from './rng.js';
import { sceneHeading, lonelogBody, modeLine } from './lonelog.js';
import { findPlace } from './places.js';
import { voiceOf, parse, person, players, unquote } from './voices.js';

/**
 * Add an entry to the log. Returns the entry. While a scene is open,
 * the entry joins it.
 *   story: the part of body that tells the story (random events, what an
 *          NPC wants…), one item per line. Dice math stays out of it.
 */
export function addLog(kind, title, body = '', story) {
  if (kind !== 'session') dateSession();
  const entry = { id: uid(), ts: Date.now(), kind, title, body, sent: false };
  if (story !== undefined) entry.story = story;
  if (kind === 'session') endScene(); // a new session never continues an open scene
  else if (kind !== 'scene' && openScene()) entry.scene = openScene().id;
  state.log.push(entry);
  save('log');
  emit();
  return entry;
}

/**
 * Add a line typed in one of the modes of the text box.
 * Lonelog symbols win over the mode, so "=> …" is a result in any of them.
 *   who: key of the speaker, or of the one who acts
 */
export function addTyped(mode, text, who = '') {
  if (mode === 'story' || parse(text).kind !== 'story') return addLog('note', text);
  const e = addLog('note', mode === 'say' ? unquote(text) : text);
  e.mode = mode;
  if (who) { e.who = who; e.name = person(who)?.name || ''; addHere(who); }
  return e;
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
  return addLog('session', name || sessionTitle());
}
export const sessionTitle = (ts = Date.now()) => `Session — ${new Date(ts).toLocaleDateString()}`;
/** An empty session named after its date, made when you wrapped up the last one, gets the day you play. */
function dateSession() {
  const s = state.log.at(-1);
  if (s?.kind !== 'session' || s.sent || s.title !== sessionTitle(s.ts) || s.title === sessionTitle()) return;
  Object.assign(s, { title: sessionTitle(), ts: Date.now() });
}

/** Entries in the current session (from the last divider on). */
export function currentSession() {
  return state.log.slice(Math.max(0, state.log.findLastIndex((e) => e.kind === 'session')));
}

/**
 * Every session, oldest first: { id, title, ts, entries }. entries includes
 * the divider. Lines from before the first divider have the id 'first'.
 */
export function sessions() {
  const out = [];
  for (const e of state.log) {
    if (e.kind === 'session') out.push({ id: e.id, title: e.title, ts: e.ts, entries: [] });
    else if (!out.length) out.push({ id: 'first', title: 'Before the first session', ts: e.ts, entries: [] });
    out.at(-1).entries.push(e);
  }
  return out;
}

export function renameSession(id, title) {
  if (id !== 'first') { updateEntry(id, { title }); return id; }
  // These lines never had a divider, so give them one.
  const head = { id: uid(), ts: state.log[0].ts, kind: 'session', title, body: '', sent: false };
  state.log.unshift(head);
  save('log'); emit();
  return head.id;
}

/** Add a line right after another entry, in the same scene. mode and who: as in addTyped. */
export function insertNote(afterId, text, mode = '', who = '') {
  const i = state.log.findIndex((e) => e.id === afterId);
  if (i < 0) return;
  const before = state.log[i];
  const note = { id: uid(), ts: before.ts, kind: 'note', title: text, body: '', sent: false };
  const scene = isScene(before) ? before.id : before.scene;
  if (scene) note.scene = scene;
  if (mode && mode !== 'story' && parse(text).kind === 'story') {
    if (mode === 'say') note.title = unquote(text);
    Object.assign(note, { mode }, who ? { who, name: person(who)?.name || '' } : {});
  }
  state.log.splice(i + 1, 0, note);
  save('log'); emit();
  return note;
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
/** The latest scene of this session, open or not. */
export const sceneNow = () => currentSession().findLast(isScene) || null;
/** Scenes count from 1 in each session. (Mythic keeps its own count for its rules.) */
const nextNumber = () => currentSession().reduce((n, e) => (isScene(e) ? Math.max(n, e.n) : n), 0) + 1;

/** Start a scene (ends the open one). */
export function startScene({ place = '', goal = '' }) {
  endScene();
  const n = nextNumber();
  // Your characters come along from the last scene. NPCs may not.
  const here = (lastScene()?.here || []).filter((k) => !k.startsWith('npc:'));
  const s = addLog('scene', '');
  Object.assign(s, { n, place: place.trim(), goal: goal.trim(), next: '', diary: '', open: true, here });
  const card = findPlace(s.place);
  if (card) s.at = card.id;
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

/** Who is in the open scene. Whoever speaks or acts joins by themselves. */
export const hereNow = () => (openScene()?.here || [])
  // "Me" steps aside once you have a character with a name.
  .filter((k) => person(k) && (k.startsWith('npc:') || k.startsWith('pc:') || players().some((p) => p.key === k)));
export function addHere(key) {
  const s = openScene();
  if (s && !s.here?.includes(key)) updateScene(s.id, { here: [...(s.here || []), key] });
}
export function removeHere(key) {
  const s = openScene();
  if (s) updateScene(s.id, { here: (s.here || []).filter((k) => k !== key) });
}

/** Change place, goal, next, diary or who is here. */
export function updateScene(id, changes) {
  const s = sceneById(id);
  if (!s) return;
  Object.assign(s, changes);
  s.title = sceneTitle(s);
  save('log'); emit();
}

/** A scene heading's id and those of its lines. */
export const sceneIds = (id) => state.log.filter((e) => e.id === id || e.scene === id).map((e) => e.id);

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

// ---------------------------------------------------------------
// Deleting, with one step of Undo (until the app is closed)
// ---------------------------------------------------------------
// { campaign, removed: [{ entry, prev }], was: [{ id, fields }] }
//   prev = id of the entry that stood before it; was = what changed on
//   entries that stayed.
let undo = null;
export const canUndo = () => !!undo && undo.campaign === activeCampaign()?.id;

/**
 * Delete entries by id. Lines that lose their scene heading stay in the
 * log. The current session's divider always stays, so that new lines
 * never land in an older session. Returns how many entries went.
 *   fresh: the current session starts over, with today's date
 */
export function removeEntries(ids, { fresh = false } = {}) {
  const gone = new Set(ids);
  const now = state.log.findLast((e) => e.kind === 'session');
  if (now) gone.delete(now.id);
  const change = { campaign: activeCampaign()?.id, removed: [], was: [] };
  const kept = [];
  state.log.forEach((e, i) => {
    if (gone.has(e.id)) { change.removed.push({ entry: e, prev: state.log[i - 1]?.id ?? null }); return; }
    kept.push(e);
    if (e.scene && gone.has(e.scene)) {
      change.was.push({ id: e.id, fields: { scene: e.scene, skip: e.skip } });
      delete e.scene; delete e.skip;
    }
  });
  if (fresh && now) {
    change.was.push({ id: now.id, fields: { title: now.title, ts: now.ts } });
    Object.assign(now, { title: sessionTitle(), ts: Date.now() });
  }
  if (!change.removed.length && !change.was.length) return 0;
  undo = change;
  state.log = kept;
  save('log'); emit();
  return change.removed.length;
}
export const removeEntry = (id) => removeEntries([id]);

/** Put back what was deleted last, each entry where it was. */
export function undoRemove() {
  if (!canUndo()) return;
  const next = new Map(undo.removed.map(({ entry, prev }) => [prev, entry]));
  const out = [];
  const put = (e) => {
    out.push(e);
    for (let n; (n = next.get(out.at(-1).id));) { next.delete(out.at(-1).id); out.push(n); }
  };
  if (next.has(null)) { const first = next.get(null); next.delete(null); put(first); }
  state.log.forEach(put);
  state.log = out;
  for (const { id, fields } of undo.was) {
    const e = state.log.find((x) => x.id === id);
    if (!e) continue;
    Object.assign(e, fields);
    if (e.skip === undefined) delete e.skip;
  }
  // A scene that was open may be back while another one has started.
  const here = currentSession();
  const open = here.findLast((e) => isScene(e) && e.open);
  state.log.forEach((e) => { if (isScene(e) && e.open && e !== open) e.open = false; });
  undo = null;
  save('log'); emit();
}

// ---------------------------------------------------------------
// Backup reminder
// ---------------------------------------------------------------
const PAUSE = 60 * 60 * 1000; // an hour without new lines = you stopped playing
const ENOUGH = 5;             // lines worth a reminder
/** Lines of this campaign that no backup has. */
export const unsaved = (since = state.settings.lastBackup || 0) => state.log.filter((e) => e.kind !== 'session' && e.ts > since).length;
/** Time to suggest a backup? After playing, unless "Later" was tapped since. */
export function backupDue() {
  const { lastBackup = 0, backupLater = 0 } = state.settings;
  const last = state.log.at(-1);
  return !!last && Date.now() - last.ts > PAUSE && unsaved(Math.max(lastBackup, backupLater)) >= ENOUGH;
}

// Callout types per kind. Obsidian renders any type; these just
// pick nicer built-in colours/icons.
const CALLOUT = {
  dice: 'example', card: 'abstract', tarot: 'abstract', table: 'info',
  mythic: 'question', track: 'tip', npc: 'quote', job: 'todo', fight: 'danger',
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
  const body = lonelogBody(entries.filter((e) => e !== scene && !e.skip), storyOf, voiceOf);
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
    if (e.kind === 'note' && e.mode) {
      out.push(single ? Object.values(modeLine(e, voiceOf(e)))[0] : lonelogBody([e], storyOf, voiceOf));
      continue;
    }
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
