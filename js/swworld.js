// =============================================================
// swworld.js — the world of Sword World: gods, regions, people (v0.8.82)
// -------------------------------------------------------------
// What the rulebooks tell about the world, to read in the Library. The
// texts are in your private data file; there is none here. No screen code.
//
//   Global : state.sw.extras.world = { list: [entry] }
//     entry = { id, sec, name, epithet?, group, sum, src, parts: [{ src, text }] }
//       sec   = gods | lore | places | figures (sections of the Library)
//       group = the Sword, the topic or the region
//       text  = lines; "## " starts a heading, "> " a quote
//       rank  = of a god · race, gender, age = of a person
//       race, cls = on lore: the race or class it is about
//     One entry can be told in several books. Only those that are on are shown.
//   Campaign : `world` on an NPC or a place = the entry it was made from
// =============================================================

import { state } from './state.js';
import * as P from './places.js';
import { addNpc, newNpc } from './npcs.js';
import { shown } from './swbooks.js';

export const SECS = ['gods', 'lore', 'places', 'figures'];
const NONE = [];
export const list = () => state.sw.extras?.world?.list || NONE;
export const byId = (id) => list().find((e) => e.id === id) || null;
/** The parts from books that are on, or all of them for an entry you open anyway. */
export const partsOf = (e) => { const on = e.parts.filter(shown); return on.length ? on : e.parts; };

const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** The god named in a text like "Kilhia, God of Wisdom" or "raised by priests of Sien", or null. */
export function godIn(text) {
  const t = ` ${fold(text).replace(/[^a-z-]+/g, ' ')} `;
  return t.trim() ? list().find((e) => e.sec === 'gods' && shown(e) && t.includes(` ${fold(e.name)} `)) || null : null;
}
/** What the books tell about a race or a class. */
export const about = (key, name) => list().filter((e) => e.sec === 'lore' && e[key] === name && shown(e));

// ---------- into the campaign ----------
/** The card made from an entry, or null. */
export const cardOf = (e) => (e.sec === 'figures' ? state.npcs : P.data().list).find((x) => x.world === e.id) || null;
const quoteOf = (e) => /^> (.+)$/m.exec(e.parts[0].text)?.[1] || '';

export function addPerson(e) {
  const about = Object.fromEntries([['species', e.race], ['gender', e.gender?.toLowerCase()], ['age', /^\d+$/.test(e.age) ? e.age : '']].filter(([, v]) => v && !v.includes('?')));
  return cardOf(e) || addNpc(Object.assign(newNpc(e.name), { role: e.epithet || '', world: e.id, about, notes: [quoteOf(e), e.sum].filter(Boolean).join('\n\n') }));
}
const ICONS = [[/church|temple/i, '⛪'], [/desert|plains?|steppe|forest|marsh/i, '🌲'], [/mountains?|rift|breach/i, '⛰️'], [/lake|fleet|port/i, '🌊'], [/island/i, '🏝️'], [/labyrinth|ruins/i, '🕳️'], [/station/i, '🛤️'], [/wall|domain/i, '🏰'], [/kingdom|empire|republic|union|dukedom|principality|country|queendom|federation|nation/i, '🏰'], [/city|ward/i, '🏙️']];
export function addPlace(e) {
  const old = cardOf(e);
  if (old) return old;
  const region = P.data().list.find((x) => x.world && byId(x.world)?.name === e.group && x.world !== e.id);
  return P.insertPlace({ ...P.newPlace(e.name), icon: ICONS.find(([re]) => re.test(`${e.name} ${e.epithet || ''}`))?.[1] || '', desc: [e.epithet, e.group !== e.name && e.group].filter(Boolean).join(', '), in: region?.id || '', notes: e.sum, world: e.id });
}
