// =============================================================
// placemaker.js — the places generator (v0.8.63)
// -------------------------------------------------------------
// Rolls a town, a building, a dungeon or the wilds, line by line, and
// keeps it on a place card (places.js). It never changes a rule.
// The pop-up is the one of the character generator (views/people.js);
// PLACE_KIT below is what it needs to know about places.
//
//   Campaign : `about` on a place = { kind, <line>: text, auto }
//                auto = the short description the generator gave the card,
//                so your own words are never replaced
//                bossNpc = id of the NPC card made for who is in charge
//              Two lines live in the card's usual fields: name, and a
//              town's "Right now" (now).
//   Global   : the lists (data/placemaker.js), copied into Tables.
//              settings.placeShort and placeOff.
// =============================================================

import { state, save } from './state.js';
import { pick, rollDie } from './rng.js';
import { rollTable } from './tables.js';
import { generalTable } from './general.js';
import { randomName } from './names.js';
import { findPlace } from './places.js';
import * as SW from './placesw.js';

/** The kinds: [id, icon, name, column in the lists, a line of explanation]. */
export const KINDS = [
  ['town', '🏘️', 'Town', 'From a few houses to a city'],
  ['building', '🏠', 'Building', 'An inn, a shop, a temple, a manor'],
  ['dungeon', '🕳️', 'Dungeon', 'Ruins, caves and other bad ideas'],
  ['wilds', '🌲', 'Wilds', 'Forests, hills, coasts and roads'],
];
/** Parts of a dungeon or of the wilds: only from "What's in here?" (v0.8.64). The last one is the kind they are in. */
const PARTS = [
  ['room', '🚪', 'Room', 'A part of a dungeon', 'dungeon'],
  ['spot', '📍', 'Spot', 'A part of the wilds', 'wilds'],
];
const isPart = (kind) => PARTS.some(([k]) => k === kind);
const kindRow = (kind) => [...KINDS, ...PARTS].find(([k]) => k === kind);
const kindName = (kind) => kindRow(kind)?.[2];
const PART_GROUPS = [
  ['Basics', [['name', 'Name'], ['what', 'What it is'], ['impression', 'First impression'], ['thing', 'Stands out'], ['risk', 'Watch out for']]],
  ['Secret', [['secret', 'Secret']]],
];

/** Lines by kind and group. A line rolls the list place-g-<key>. */
const GROUPS = {
  town: [
    ['Basics', [['name', 'Name'], ['what', 'What it is'], ['known', 'Known for'], ['impression', 'First impression'], ['boss', 'In charge'], ['mood', 'Mood'], ['race', 'Who lives here'], ['god', 'Temple to'], ['trouble', 'Right now']]],
    ['Looks', [['layout', 'Layout'], ['landmark', 'Landmark']]],
    ['Daily life', [['trade', 'Lives off'], ['wealth', 'Money'], ['food', 'Food and drink'], ['custom', 'Custom'], ['faith', 'Faith']]],
    ['Order', [['law', 'Law'], ['defense', 'Defenses'], ['stranger', 'With strangers']]],
    ['Past', [['history', 'Past']]],
    ['Secret', [['secret', 'Secret']]],
  ],
  building: [
    ['Basics', [['name', 'Name'], ['what', 'What it is'], ['impression', 'First impression'], ['boss', 'In charge'], ['god', 'Serves'], ['crowd', 'Who comes here'], ['off', "What's off"]]],
    ['Looks', [['outside', 'Outside'], ['inside', 'Inside'], ['senses', 'Sounds and smells'], ['state', 'Condition']]],
    ['Business', [['prices', 'Prices'], ['regular', 'A regular']]],
    ['Past', [['history', 'Past']]],
    ['Secret', [['secret', 'Secret']]],
  ],
  dungeon: [
    ['Basics', [['name', 'Name'], ['what', 'What it was'], ['impression', 'Looks now'], ['dweller', 'Who or what is inside'], ['danger', 'Main danger'], ['why', 'Why go there']]],
    ['Looks', [['entrance', 'Entrance'], ['light', 'Light and air'], ['senses', 'Sounds and smells'], ['feature', 'Strange feature']]],
    ['Past', [['rival', 'Who else is looking'], ['history', 'Past']]],
    ['Secret', [['secret', 'Secret']]],
  ],
  wilds: [
    ['Basics', [['name', 'Name'], ['what', 'Terrain'], ['impression', 'First impression'], ['landmark', 'Landmark'], ['danger', 'Main danger'], ['why', 'Why go there']]],
    ['Nature', [['weather', 'Weather'], ['life', 'Plants and animals'], ['senses', 'Sounds and smells']]],
    ['Travel', [['path', 'Paths'], ['shelter', 'Shelter']]],
    ['Past', [['history', 'Past']]],
    ['Secret', [['secret', 'Secret']]],
  ],
  room: PART_GROUPS,
  spot: PART_GROUPS,
};
/** Lines that are only there while Sword World details are on. */
const SW_LINES = ['race', 'god'];
/** The short version leaves out every group between the first and the last. */
const isFull = (kind, key) => GROUPS[kind].slice(1, -1).some(([, lines]) => lines.some(([k]) => k === key));

// who = { type: 'place', it: place, kind, fresh } · the kind can change while the pop-up is open
const kindOf = (who) => who.kind || who.it.about?.kind || 'town';
const listOf = (kind, key) => generalTable(`place-g-${isPart(kind) ? 'in-' : ''}${key}`, kindName(kind));

function groupsFor(who, short = null, off = null, keep = new Set()) {
  const kind = kindOf(who);
  return GROUPS[kind].map(([name, lines]) => [name, lines.filter(([k]) => !(SW_LINES.includes(k) && !SW.on()) && !(off?.includes(k) && !keep.has(k)) && !(short && isFull(kind, k) && !short.has(k)))]).filter(([, lines]) => lines.length);
}

const linesOff = (who) => state.settings.placeOff.filter((x) => x.startsWith(`${kindOf(who)}:`)).map((x) => x.split(':')[1]);
function useLine(who, key, on) {
  const id = `${kindOf(who)}:${key}`, rest = state.settings.placeOff.filter((x) => x !== id);
  state.settings.placeOff = on ? rest : [...rest, id];
  save('settings');
}

export const hasDetails = (p) => !!p.about?.kind;

function read(who) {
  const { kind, auto, bossNpc, ...own } = who.it.about || {};
  const v = kind === kindOf(who) ? own : {}; // another kind has other lines
  v.name = who.fresh ? '' : who.it.name;
  if (kindOf(who) === 'town') v.trouble = who.it.now || '';
  return v;
}

/** Write the lines onto the card. Saving is up to the caller. */
function write(who, values) {
  const p = who.it, kind = kindOf(who), was = p.about?.auto;
  const about = { kind };
  for (const [, lines] of groupsFor(who)) for (const [k] of lines) if (values[k]?.trim()) about[k] = values[k].trim();
  if (p.about?.kind === kind) {
    if (!SW.on()) for (const k of SW_LINES) if (p.about[k]) about[k] = p.about[k]; // hidden, not gone
    if (p.about.bossNpc && p.about.boss === about.boss) about.bossNpc = p.about.bossNpc;
  }
  p.name = about.name || p.name;
  if (kind === 'town') p.now = about.trouble || '';
  delete about.name; delete about.trouble;
  about.auto = cap(about.what || '');
  // Your own description and emoji stay.
  if (!p.desc || p.desc === was) p.desc = about.auto;
  p.icon ||= iconFor(kind, about.what);
  p.about = about;
}

const ICONS = [[/\b(inn|tavern|pub|bar)\b/i, '🍺'], [/\b(temple|shrine|church|chapel|monastery)\b/i, '⛪'], [/\b(mountain|cliffs|hills|gorge)\b/i, '⛰️'], [/\b(lake|coast|river bend)\b/i, '🌊'], [/\bisland\b/i, '🏝️'], [/\b(manor|fortress|castle)\b/i, '🏰'], [/\bcity\b/i, '🏙️'], [/\b(harbor town|river port)\b/i, '⚓']];
const iconFor = (kind, what = '') => (['town', 'building', 'wilds'].includes(kind) && ICONS.find(([re]) => re.test(what))?.[1]) || kindRow(kind)[1];

// ---------------------------------------------------------------
// Rolling
// ---------------------------------------------------------------
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
const word = (col) => rollTable(generalTable('place-g-words', col)).text;
/** "mine, closed after a cave-in" → "Mine". Nothing when it is more than a few words. */
function nounOf(what) {
  const s = String(what || '').split(',')[0].trim().replace(/^(an?|the) /i, '');
  return s && s.split(/\s+/).length <= 2 ? s.replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : '';
}

function makeName(kind, what) {
  const root = randomName().trim().split(/\s+/).at(-1), noun = nounOf(what);
  if (kind === 'town') return rollDie(2) === 1 ? root : `${root} ${word('A word after a town name')}`;
  if (kind === 'building' && (!noun || /^(inn|tavern|teahouse|gambling house|theater)$/i.test(noun))) return `The ${word('A word for a sign')}`;
  if (!noun) return `The ${word('A word for in front')} ${{ dungeon: 'Halls', room: 'Room' }[kind] || 'Reach'}`;
  if (isPart(kind) || rollDie(2) === 1) return `The ${word('A word for in front')} ${noun}`;
  return kind === 'building' ? `${root}'s ${noun}` : `${root} ${noun}`;
}
function rollName(kind, what) {
  let name = makeName(kind, what);
  for (let i = 0; i < 20 && findPlace(name); i++) name = makeName(kind, what); // a card has it already
  return name;
}

function rollLine(key, values, who, asked = false) {
  const kind = kindOf(who);
  const sw = SW.on() ? SW.roll(kind, key, values, asked) : null;
  if (sw !== null) return sw;
  return key === 'name' ? rollName(kind, values.what) : rollTable(listOf(kind, key)).text;
}

/** Roll every line that isn't locked. only: the lines of one group. The name comes last, it goes by what the place is. */
function rollAll(who, values, locked, short = null, only = null) {
  const v = { ...values };
  const keys = groupsFor(who, short, linesOff(who)).flatMap(([, lines]) => lines.map(([k]) => k)).filter((k) => !locked.has(k) && (!only || only.includes(k)));
  for (const k of [...keys.filter((x) => x !== 'name'), ...keys.filter((x) => x === 'name')]) v[k] = rollLine(k, v, who);
  return v;
}

const optionsFor = (key, values, who) => (key === 'name' ? [] : [...new Set([...(SW_LINES.includes(key) ? [] : listOf(kindOf(who), key).entries.map((e) => e.text)), ...(SW.on() ? SW.options(kindOf(who), key) : [])])].filter(Boolean));

/** "A small town. Known for smoked eel. …" The secret stays out of it. */
function summary(v, who) {
  const say = (s) => s && `${cap(s.trim().replace(/[.\s]+$/, ''))}.`;
  return [v.name && `${v.name}: ${v.what || ''}`.replace(/: $/, ''), v.known && `known for ${v.known}`, v.impression, kindOf(who) === 'town' ? v.trouble : v.danger || v.off || v.risk].filter(Boolean).map(say).join(' ');
}

/** What the pop-up of views/people.js needs (see PEOPLE_KIT there). */
export const PLACE_KIT = {
  groupsFor, read, write, rollAll, rollLine, optionsFor, summary, linesOff, useLine,
  kinds: (who) => (isPart(kindOf(who)) ? [] : KINDS),
  short: 'placeShort',
  typed: ['name'],               // lines without a list to pick from
  hidden: new Set(['secret']),   // covered until you tap them
  unlinked: () => [], coveredBy: () => undefined, covers: {}, labels: {},
  linesText: 'For this kind of place, in every campaign. Switching a line off never deletes what a place already has.',
  help: '▾ picks from the list. Picking or typing locks a line. The lists are in Tables → General → Places, and you can edit them.',
};

// ---------------------------------------------------------------
// On the card and in search
// ---------------------------------------------------------------
/** { rows, parts: [[group, rows]], secret }. A row is [label, text]. What the card already shows is left out. */
export function details(p) {
  const who = { type: 'place', it: p }, v = read(who);
  if (v.what && cap(v.what) === p.desc) delete v.what;
  const { secret } = v;
  for (const k of ['name', 'trouble', 'secret']) delete v[k];
  const groups = groupsFor(who).map(([name, lines]) => [name, lines.filter(([k]) => v[k]).map(([k, label]) => [label, cap(v[k])])]).filter(([, rows]) => rows.length);
  return { rows: groups.find(([n]) => n === 'Basics')?.[1] || [], parts: groups.filter(([n]) => n !== 'Basics'), secret: cap(secret) };
}

// ---------------------------------------------------------------
// What's in here? (v0.8.64)
// ---------------------------------------------------------------
const INSIDE = { town: 'building', dungeon: 'room', wilds: 'spot' };
/** What this place can be filled with, or null. */
export const insideKind = (p) => INSIDE[p.about?.kind] || null;

/** Ideas for places inside one, next to the ones you keep: [{ place, line }]. fresh: makes an empty card. */
export function ideas(p, n, keep, fresh) {
  const kind = insideKind(p), out = [...keep];
  const seen = (v) => out.some((x) => x.place.name === v.name || x.place.about.what === v.what);
  while (out.length < n) {
    const who = { type: 'place', it: fresh(), kind, fresh: true };
    const go = () => rollAll(who, {}, new Set(), state.settings.placeShort ? new Set() : null);
    let v = go();
    for (let i = 0; i < 20 && seen(v); i++) v = go();
    write(who, v);
    who.it.in = p.id;
    out.push({ place: who.it, line: [v.what, v.impression].filter(Boolean).join(' · ') });
  }
  return out;
}

/** Who is in charge, while they have no card: { text, person }. person: one of Sword World's townsfolk. */
export function bossOf(p) {
  const { boss, bossNpc } = p.about || {};
  return boss && !state.npcs.some((n) => n.id === bossNpc) ? { text: boss, person: SW.personIn(boss)?.id || '' } : null;
}
export const isBoss = (p, npc) => p.about?.bossNpc === npc.id;
