// =============================================================
// places.js — places: towns, dungeons and everywhere else (v0.8.56)
// -------------------------------------------------------------
// One card per place. A scene is linked to a card when it starts, so the
// card can show who you met there and what happened. The words in the
// journal are never changed by anything here.
// No screen code here (see views/places.js).
//
//   Campaign : state.places = { on, list: [place] } · null until switched on
//     place  = { id, name, icon, desc, now, in (id of the place around it, or ''),
//                about (what the generator made, see placemaker.js; missing = nothing),
//                notes, rumors: [rumor], archived, created }
//     rumor  = { id, text, npc (id of who told you, or ''), from (their name),
//                state: '' (open) | 'true' | 'false', thread (id of its line on
//                Mythic's Threads list, or ''), job (id of the notice or job
//                made from it) }
//     scene.at (log.js) = id of its place · '' = you chose "no card" ·
//                missing = no card with that name yet
//     npc.home (npcs.js) = id of the place where they live
//   Global   : the list Rumors in Tables → General (data/places.js)
// =============================================================

import { state, save, emit } from './state.js';
import { uid } from './rng.js';
import { sessions, openScene, updateScene } from './log.js';
import { ensureMythicLists, getList, addListItem } from './mythic.js';

const LIST_MAX = 25; // lines on a Mythic list

export const on = () => !!state.places?.on;
export const data = () => (state.places ??= { on: false, list: [] });
const store = () => { save('places'); emit(); };
export function setOn(value) { data().on = value; store(); }

const all = () => state.places?.list || [];
export const getPlace = (id) => (id && all().find((p) => p.id === id)) || null;
const byName = (a, b) => a.name.localeCompare(b.name);
export const activePlaces = () => all().filter((p) => !p.archived).sort(byName);
export const archivedPlaces = () => all().filter((p) => p.archived).sort(byName);

// ---------------------------------------------------------------
// Names: which card does "Old mill, night" belong to?
// ---------------------------------------------------------------
/** A name without what doesn't matter: capitals, accents, emoji, a leading "the". */
export const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^the (?=.)/, '');
/** The pieces of what you typed: "Old mill, night" → ["Old mill", "night"]. */
const pieces = (text) => String(text || '').split(/\s*(?:[,;(]|\s[-–—]\s)\s*/).map((x) => x.replace(/\)\s*$/, '').trim()).filter(Boolean);
/** The part that names the place. */
export const baseName = (text) => pieces(text)[0] || '';

const named = (name, where = () => true) => {
  const n = norm(name);
  const hits = n ? all().filter((p) => norm(p.name) === n && where(p)) : [];
  return hits.find((p) => !p.archived) || hits[0] || null;
};
/** The card a scene's "Where" is about, or null. "Fennick Ford, the Eel" finds the Eel inside Fennick Ford. */
export function findPlace(text) {
  const whole = named(text);
  if (whole) return whole;
  const [first, ...rest] = pieces(text);
  const outer = named(first);
  if (!outer) return null;
  const inside = within(outer.id);
  for (const r of rest) { const p = named(r, (x) => x !== outer && inside.has(x.id)); if (p) return p; }
  return outer;
}

// ---------------------------------------------------------------
// Cards
// ---------------------------------------------------------------
export const newPlace = (name) => ({ id: uid(), name: name.trim() || 'New place', icon: '', desc: '', now: '', in: '', notes: '', rumors: [], archived: false, created: Date.now() });

export const addPlace = (name) => insertPlace(newPlace(name));
/** Add a card that is already filled in (the generator's). */
export function insertPlace(p) {
  data().list.push(p);
  adopt(p);
  store();
  return p;
}

export function updatePlace(id, changes) {
  const p = getPlace(id);
  if (!p) return;
  Object.assign(p, changes);
  if ('name' in changes) adopt(p);
  store();
}

/** The card goes; scenes and people stay, without a link. What was inside moves one place out. */
export function deletePlace(id) {
  const p = getPlace(id);
  if (!p) return;
  data().list = all().filter((x) => x !== p);
  for (const x of all()) if (x.in === id) x.in = p.in;
  for (const n of state.npcs) if (n.home === id) delete n.home;
  for (const e of state.log) if (e.at === id) delete e.at;
  for (const n of [...(state.jobs?.board || []), ...(state.jobs?.list || []), ...(state.jobs?.loose || [])]) if (n.place === id) n.place = '';
  save('npcs', 'log', 'jobs'); store();
}

/** This place and everything inside it, as a set of ids. */
export function within(id) {
  const out = new Set([id]);
  for (const x of out) for (const p of all()) if (p.in === x) out.add(p.id); // a Set also visits what is added on the way
  return out;
}
export const insideOf = (id) => activePlaces().filter((p) => p.in === id);
/** Where a place can be put: anywhere but in itself. */
export const outerOptions = (id) => { const own = within(id); return activePlaces().filter((p) => !own.has(p.id)); };

// ---------------------------------------------------------------
// The journal
// ---------------------------------------------------------------
const isScene = (e) => e.kind === 'scene' && e.n !== undefined;
const scenes = () => state.log.filter(isScene);

/** Link the scenes that name this place and have no card yet. */
function adopt(p) {
  let n = 0;
  for (const s of scenes()) if (s.at === undefined && findPlace(s.place) === p) { s.at = p.id; n++; }
  if (n) save('log');
}

/**
 * Places named in your scenes that have no card: [{ name, count }], the most
 * visited first. Scenes where you chose "no card" aren't counted.
 */
export function unlinked() {
  const out = new Map();
  for (const s of scenes()) {
    if (s.at !== undefined || !norm(baseName(s.place))) continue;
    const key = norm(baseName(s.place));
    if (!out.has(key)) out.set(key, { name: baseName(s.place), count: 0 });
    out.get(key).count++;
  }
  return [...out.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** The place of the open scene, or null. */
export const placeNow = () => (on() ? getPlace(openScene()?.at) : null);

/** Scenes in a place or inside it, newest first: [{ scene, session, lines }]. lines: results and starred ones. */
export function historyOf(id) {
  const here = within(id);
  return sessions().flatMap((session) => session.entries.filter((e) => isScene(e) && here.has(e.at)).map((scene) => ({
    scene, session,
    lines: session.entries.filter((e) => e.scene === scene.id && (e.star || (e.kind === 'note' && e.mode === 'result'))),
  }))).reverse();
}
export const countScenes = (id) => { const here = within(id); return scenes().filter((s) => here.has(s.at)).length; };

/** Places by when you last had a scene there, then by when you made the card. */
export function recentPlaces() {
  const last = new Map(scenes().map((s, i) => [s.at, i]));
  return activePlaces().sort((a, b) => (last.get(b.id) ?? -1) - (last.get(a.id) ?? -1) || b.created - a.created);
}

/**
 * What a scene's link becomes when its "Where" is edited. was = { place, at } before the edit.
 * The same place at another hour keeps its card, also when the card has been renamed.
 */
export function relink(text, was) {
  const p = findPlace(text);
  if (p) return p.id;
  return norm(baseName(text)) === norm(baseName(was.place)) ? was.at : undefined;
}
export function linkScene(id, at) { updateScene(id, { at }); }

// ---------------------------------------------------------------
// People
// ---------------------------------------------------------------
/** Who lives here or inside: [npc]. */
export function residents(id) {
  const here = within(id);
  return state.npcs.filter((n) => !n.archived && here.has(n.home)).sort(byName);
}
/** NPCs who were in a scene here and live elsewhere. Who travels with you isn't listed. */
export function metHere(id) {
  const here = within(id);
  const keys = new Set(scenes().filter((s) => here.has(s.at)).flatMap((s) => s.here || []));
  return state.npcs.filter((n) => !n.archived && !n.party && !here.has(n.home) && keys.has(`npc:${n.id}`)).sort(byName);
}

// ---------------------------------------------------------------
// Rumors
// ---------------------------------------------------------------
export const RUMOR_STATES = [['', 'Still open'], ['true', 'True'], ['false', 'False']];
export const openRumors = (p) => p.rumors.filter((r) => !r.state);
export const getRumor = (p, id) => p?.rumors.find((r) => r.id === id) || null;
/** Who told you: the name on their card today, or the name you typed. */
export const heardFrom = (r) => state.npcs.find((n) => n.id === r.npc)?.name || r.from || '';

export function addRumor(p, fields) {
  const r = { id: uid(), text: '', npc: '', from: '', state: '', thread: '', ...fields };
  p.rumors.push(r);
  store();
  return r;
}
export function updateRumor(r, changes) { Object.assign(r, changes); store(); }
export function deleteRumor(p, id) { p.rumors = p.rumors.filter((r) => r.id !== id); store(); }

/** Its line on Mythic's Threads list, while it is there. */
export const threadOf = (r) => (r.thread && getList('mythic-threads')?.items.find((i) => i.id === r.thread)) || null;
/** Put a rumor on Mythic's Threads list. False when the list is full. */
export function makeThread(r) {
  ensureMythicLists();
  const list = getList('mythic-threads');
  if (list.items.length >= LIST_MAX) return false;
  addListItem('mythic-threads', r.text);
  updateRumor(r, { thread: list.items.at(-1).id });
  return true;
}
