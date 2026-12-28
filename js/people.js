// =============================================================
// people.js — the character generator: looks, personality, how
// someone talks, and hooks (v0.8.25)
// -------------------------------------------------------------
// For NPCs, Sword World characters and the characters you add by hand.
// It never changes a rule or a number.
//
//   Per campaign : `about` on the NPC, on a Sword World sheet (build) or
//                  on a cast member (voices.js) = { <line>: text }.
//                  Name, occupation, and a sheet's gender and age stay in
//                  their usual fields; read() and write() know where.
//   Global       : the tables (data/people.js), copied into Tables.
//
// UNE (v0.8.31): three lines of an NPC live in its `une` field, as before:
//   une = modifier + noun · power · motives = the motivations.
// `une` and `motives` need your copy of the UNE tables. Where they say the
// same as another line, that line isn't rolled as well (see COVERS).
// =============================================================

import { state } from './state.js';
import { rollDie, pick } from './rng.js';
import { visibleTables, columnTable, rollTable } from './tables.js';
import { PEOPLE_TABLES, MORE_TABLES, LIFE_TABLES, LOVE_TABLES, POWER_TABLES, SW_TABLES } from './data/people.js';
import { randomName } from './names.js';
import { gameOn } from './games.js';
import { book, raceList, raceOf } from './swbuilder.js';
import * as ST from './swstory.js';
import * as UNE from './une.js';

/** Groups of lines: [name, [[key, label], …]]. A line rolls the table people-<key>, or the one in TABLE. */
export const GROUPS = [
  ['Basics', [['name', 'Name'], ['gender', 'Gender'], ['orientation', 'Sexuality'], ['age', 'Age'], ['species', 'Species'], ['origin', 'Comes from'], ['une', 'In two words'], ['job', 'Occupation'], ['power', 'Compared to you']]],
  ['Face', [['trait', 'Species trait'], ['face', 'Face'], ['eyes', 'Eyes'], ['hair', 'Hair'], ['skin', 'Skin'], ['beard', 'Facial hair']]],
  ['Body', [['height', 'Height'], ['build', 'Build'], ['posture', 'Posture'], ['hands', 'Hands']]],
  ['Style', [['impression', 'First impression'], ['clothes', 'Clothes'], ['adorn', 'Tattoo, piercing or scar'], ['scent', 'Smells of'], ['carry', 'Always carries']]],
  ['Noticeable features', [['mark', 'Feature'], ['mark2', 'Another one']]],
  ['Personality', [['good', 'Strength'], ['good2', 'Another strength'], ['flaw', 'Flaw'], ['habit', 'Habit'], ['mood', 'Usual mood'], ['stress', 'Under pressure'], ['stranger', 'With strangers'], ['value', 'Cares most about']]],
  ['How they talk', [['voice', 'Voice'], ['pace', 'Pace'], ['verbal', 'Verbal habit']]],
  ['Likes and dislikes', [['hobby', 'Hobby'], ['like', 'Likes'], ['dislike', 'Dislikes'], ['food', 'Favorite food or drink'], ['color', 'Favorite color'], ['music', 'Favorite music']]],
  ['Views', [['outlook', 'Outlook on life'], ['faith', 'Faith'], ['conflict', 'When it comes to a fight']]],
  ['Life', [['born', 'Birthday'], ['standing', 'Social standing'], ['school', 'Education'], ['money', 'Money'], ['jobfeel', 'About the work'], ['health', 'Health'], ['family', 'Family'], ['youth', 'Childhood'], ['event', 'Turning point'], ['love', 'Romance'], ['home', 'Lives in'], ['talent', 'Talent'], ['inept', 'Hopeless at'], ['fame', 'Reputation']]],
  ['Hooks', [['motives', 'Motivations'], ['want', 'Wants now'], ['fear', 'Fears'], ['secret', 'Secret'], ['tie', 'Tie']]],
];
/** The label of each line. */
export const LABELS = Object.fromEntries(GROUPS.flatMap(([, lines]) => lines));
/** Only in the full version (v0.8.26). The short one leaves them out, unless they're filled in. */
const FULL = new Set(['orientation', 'origin', 'clothes', 'adorn', 'scent', 'carry', 'mood', 'stress', 'stranger', 'value', 'hobby', 'like', 'dislike', 'food', 'color',
  'family', 'youth', 'event', 'love', 'home', 'talent', 'inept', 'fame',
  'impression', 'born', 'standing', 'school', 'money', 'jobfeel', 'health', 'music', 'outlook', 'faith', 'conflict']);
/** Groups whose lines need their label to make sense. */
export const LABELED = new Set(['Style', 'Likes and dislikes', 'Views', 'Life', 'Hooks']);
const TABLE = { mark2: 'mark', good2: 'good', trait: 'sw-traits', like: 'thing', dislike: 'thing' };
const TWINS = { mark: 'mark2', mark2: 'mark', good: 'good2', good2: 'good', like: 'dislike', dislike: 'like' };
/** Ages you can pick but that are never rolled. */
const YOUNG = ['child', 'teenager'];
/** More genders to pick. The list itself is rolled as it is. */
const GENDERS = ['trans woman', 'trans man', 'genderfluid', 'agender'];
/** Only for adults. */
const ADULT = ['orientation', 'love'];

/** The lines from UNE that need the book's tables, and what they need. */
const UNE_LINES = { une: ['modifier', 'noun'], motives: ['motVerb', 'motNoun'] };
/** What a UNE line already says, so it isn't rolled a second time. */
export const COVERS = { une: ['job', 'impression'], motives: ['want'] };
const NPC_ONLY = ['une', 'power', 'motives'];

/** Lines that need UNE tables you don't have. */
export const unlinked = () => Object.keys(UNE_LINES).filter((k) => !UNE.has(...UNE_LINES[k]));
/** The line that takes the place of this one, or undefined. */
export const coveredBy = (who, key) => (who.type === 'npc' ? Object.keys(COVERS).find((k) => COVERS[k].includes(key) && !unlinked().includes(k) && !state.settings.makerOff.includes(k)) : undefined);
/** Every line that isn't rolled for this person: switched off, covered by UNE, or without its tables. */
export const linesOff = (who) => [...state.settings.makerOff, ...unlinked(), ...Object.values(COVERS).flat().filter((k) => coveredBy(who, k))];

/** Lines a race's trait already covers, or that don't fit it. */
const FUR = ['hair', 'skin', 'beard', 'hands', 'height'];
const LEAVE_OUT = {
  Tabbit: FUR, Kobold: FUR, Dawn: ['hair', 'skin', 'beard'], Lildraken: ['hair', 'skin', 'beard', 'hands'], Fluorite: ['hair', 'skin', 'beard', 'eyes'],
  Dwarf: ['height'], Grassrunner: ['height', 'beard'], Leprechaun: ['height'], Nightmare: ['skin'], Alv: ['skin', 'eyes'], Shadow: ['skin', 'hair', 'eyes'],
  Newman: ['skin', 'hair'], Tiens: ['hair', 'eyes'], 'Dark Dwarf': ['skin', 'hair', 'eyes', 'height'], Arbor: ['skin', 'hair'],
  'Dark Troll': ['skin', 'height'], Centaur: ['height'],
};

const tableFor = (key) => {
  const id = `people-${TABLE[key] || key}`;
  return visibleTables().find((t) => t.id === id) || [...PEOPLE_TABLES, ...MORE_TABLES, ...LIFE_TABLES, ...LOVE_TABLES, ...POWER_TABLES, ...SW_TABLES].find((t) => t.id === id);
};
const races = () => (gameOn('swordworld') && book() ? raceList() : null);
const traitColumn = (species) => (races() || species) && tableFor('trait').columns?.find((c) => c.name.toLowerCase() === String(species).toLowerCase())?.name;

// ---------------------------------------------------------------
// Whose lines: { type: 'npc' | 'pc' | 'cast', it }
//   it = the NPC, the Sword World character or the cast member
// ---------------------------------------------------------------
const aboutOf = ({ type, it }) => (type === 'pc' ? it.build : it).about || {};

/**
 * The lines this kind of character has, by group.
 *   short: which lines to keep anyway, for the short version
 *   off:   lines you switched off · keep: which of those to show anyway
 */
export function groupsFor(who, short = null, off = null, keep = new Set()) {
  const skip = who.type === 'pc' ? ['name', 'species', 'job', ...NPC_ONLY] : who.type === 'cast' ? ['name', 'job', ...NPC_ONLY] : [];
  return GROUPS.map(([name, lines]) => [name, lines.filter(([k]) => !skip.includes(k) && !(off?.includes(k) && !keep.has(k)) && !(short && FULL.has(k) && !short.has(k)))]).filter(([, lines]) => lines.length);
}

/** The UNE part of an NPC as lines. */
const uneOf = ({ une: u = {} }) => ({ une: [u.modifier, u.noun].filter(Boolean).join(' '), power: u.power || '', motives: (u.motivations || []).join('; ') });

export function read(who) {
  const v = { ...aboutOf(who) };
  if (who.type === 'npc') Object.assign(v, { name: who.it.name, job: who.it.role }, uneOf(who.it));
  if (who.type === 'pc') Object.assign(v, { gender: who.it.build.info?.gender || '', age: who.it.build.info?.age || '', species: raceOf(who.it.build)?.name || '' });
  return v;
}

/** Write the lines back. Saving is up to the caller. */
export function write(who, values) {
  if (youth(values.age)) values = { ...values, orientation: '', love: '' };
  const about = {};
  for (const [, lines] of groupsFor(who)) for (const [k] of lines) if (values[k]?.trim()) about[k] = values[k].trim();
  if (who.type === 'npc') {
    who.it.name = about.name || who.it.name;
    who.it.role = about.job || '';
    delete about.name; delete about.job;
    // Only what changed, so an old profile keeps its exact words.
    const was = uneOf(who.it), u = { ...who.it.une };
    const now = (k) => about[k] || '';
    if (now('une') !== was.une) { const [first, ...rest] = now('une').split(/\s+/); Object.assign(u, rest.length ? { modifier: first, noun: rest.join(' ') } : { modifier: '', noun: first }); }
    if (now('power') !== was.power) u.power = now('power');
    if (now('motives') !== was.motives) u.motivations = now('motives').split(';').map((x) => x.trim()).filter(Boolean);
    who.it.une = u;
    NPC_ONLY.forEach((k) => delete about[k]);
  }
  if (who.type === 'pc') {
    who.it.build.info = { ...who.it.build.info, gender: about.gender || '', age: about.age || '' };
    delete about.gender; delete about.age;
  }
  (who.type === 'pc' ? who.it.build : who.it).about = about;
}

/** Anything to show besides the name and the usual fields? */
export const hasAbout = (who) => Object.keys(aboutOf(who)).length > 0;
export const hasUne = (who) => who.type === 'npc' && Object.values(uneOf(who.it)).some(Boolean);

// ---------------------------------------------------------------
// Rolling
// ---------------------------------------------------------------
function rollName(v) {
  // Sword World names suit the race; without the story tables, the campaign's own name style.
  const race = races() && book().races.find((r) => r.name.toLowerCase() === String(v.species).toLowerCase());
  if (race && ST.offered() && ST.tables().names) {
    const kind = /\bwoman\b|^(female|f)$/i.test(v.gender) ? 'f' : /\bman\b|^(male|m)$/i.test(v.gender) ? 'm' : pick(['f', 'm']);
    return `${ST.randomName(race.id, kind)} ${ST.randomName(race.id, 's')}`;
  }
  return randomName();
}

function rollSpecies() {
  const all = races();
  if (!all) return rollTable(tableFor('species')).text;
  // Mostly humans, then the peoples who live among them. Barbarous only when you type one.
  const others = all.filter((r) => !r.barbarous && r.id !== 'human');
  const human = all.find((r) => r.id === 'human');
  return human && (!others.length || rollDie(10) <= 4) ? human.name : pick(others).name;
}

/** Names someone can have a tie with. */
const known = (who) => [...state.npcs.filter((n) => !n.archived), ...(gameOn('swordworld') ? state.swPlay?.pcs || [] : []).filter((c) => c.build && !c.archived), ...state.voice.cast]
  .filter((x) => x !== who.it && x.name).map((x) => x.name);

/** 'child' (under 13), 'teen' or '' for everyone else. An age can be a word or a number. */
function youth(age) {
  const n = /^\s*\d+/.test(age || '') ? parseInt(age, 10) : null;
  if (n !== null) return n < 13 ? 'child' : n < 18 ? 'teen' : '';
  return /\b(child|kid|baby|toddler)\b/i.test(age || '') ? 'child' : /\bteen/i.test(age || '') ? 'teen' : '';
}

const powerSlot = () => UNE.slotTable(`power:${state.social.disorder}`);

/** Everything the list of a line offers, to pick from. */
export function optionsFor(key, values) {
  if (['name', ...Object.keys(UNE_LINES)].includes(key) || (ADULT.includes(key) && youth(values.age))) return [];
  if (key === 'species' && races()) return races().map((r) => r.name);
  let t = (key === 'power' && powerSlot()) || tableFor(key);
  if (key === 'trait') {
    const col = traitColumn(values.species);
    if (!col) return [];
    t = columnTable(t, col);
  }
  const list = (t?.columns?.length ? t.columns[0].entries : t?.entries || []).map((e) => e.text);
  return [...new Set(key === 'age' ? [...YOUNG, ...list] : key === 'gender' ? [...list, ...GENDERS] : list)].filter(Boolean);
}

/**
 * Roll one line. values: the other lines, which it may depend on.
 *   asked: you tapped this line's own 🎲, so never leave it empty
 */
export function rollLine(key, values, who, asked = false) {
  if (ADULT.includes(key) && youth(values.age)) return '';
  if (key === 'name') return rollName(values);
  if (key === 'species') return rollSpecies();
  if (key === 'une') { const x = UNE.rollIdentity(); return asked || youth(values.age) !== 'child' ? [x.modifier, x.noun].filter(Boolean).join(' ') : ''; }
  if (key === 'motives') return UNE.rollMotivations().join('; ');
  if (key === 'power' && powerSlot() && (asked || youth(values.age) !== 'child')) return UNE.rollPower(state.social.disorder).text;
  if (key === 'trait') {
    const col = traitColumn(values.species);
    return col ? rollTable(columnTable(tableFor('trait'), col)).text : '';
  }
  if (!asked) {
    const sp = Object.keys(LEAVE_OUT).find((k) => k.toLowerCase() === String(values.species).toLowerCase());
    if (sp && LEAVE_OUT[sp].includes(key)) return '';
    if (key === 'beard' && !/\bman\b|^(male|m)$/i.test(values.gender) && !(values.gender === 'nonbinary' && rollDie(2) === 1)) return '';
    const young = youth(values.age);
    if (young && key === 'beard') return '';
    if (young === 'child' && ['job', 'adorn', 'fame', 'school', 'money', 'jobfeel', 'power'].includes(key)) return '';
    if (key === 'adorn' && rollDie(2) === 1) return ''; // not everyone has one
    if (key === 'mark2' && rollDie(2) === 1) return ''; // one or two features
  }
  const t = tableFor(key);
  let text = rollTable(t).text;
  const twin = TWINS[key] && values[TWINS[key]];
  for (let i = 0; i < 20 && twin && text === twin; i++) text = rollTable(t).text;
  for (let i = 0; i < 20 && key === 'hair' && youth(values.age) && /grey|gray|white|silver|thinning|bald/i.test(text); i++) text = rollTable(t).text;
  if (key === 'tie') {
    const names = known(who);
    if (names.length) { const name = pick(names); text = text.replace(/\bsomeone\b/i, () => name); }
  }
  return text;
}

/** Roll every line that isn't locked. only: the lines of one group. The order matters: names and looks follow species and gender. */
export function rollAll(who, values, locked, short = null, only = null) {
  const v = { ...values };
  const keys = groupsFor(who, short, linesOff(who), new Set()).flatMap(([, lines]) => lines.map(([k]) => k));
  const first = ['species', 'gender', 'age'];
  const order = [...first, ...keys.filter((k) => !first.includes(k))].filter((k) => keys.includes(k) && !locked.has(k) && (!only || only.includes(k)));
  order.forEach((k) => { v[k] = ''; });
  // Rolled before the line that takes its place was switched on.
  if (!only) Object.values(COVERS).flat().forEach((k) => { if (!locked.has(k) && coveredBy(who, k)) v[k] = ''; });
  order.forEach((k) => { v[k] = rollLine(k, v, who); });
  return v;
}

/** Who someone is at a glance: { line, rows: [[label, text]] }. */
export function glance(who) {
  const v = read(who);
  const pc = who.type === 'pc'; // a sheet shows its own gender, age and race
  const list = (...parts) => cap(parts.filter(Boolean).join(', '));
  return {
    line: cap([v.job && v.une, ...(pc ? [] : [v.gender, v.age, v.species]), v.origin && `from ${v.origin}`, v.orientation].filter(Boolean).join(' · ')),
    rows: [
      ['Looks', list(v.height, v.build, v.trait || v.hair, v.mark || v.hands)],
      ['Personality', cap(v.good && v.flaw ? `${v.good} but ${v.flaw}` : v.good || v.flaw)],
      ['Talks', list(v.voice, v.verbal)],
      ['Wants', cap(v.motives || v.want)],
      ['Compared to you', cap(v.power)],
    ].filter(([, t]) => t),
  };
}

// ---------------------------------------------------------------
// In a few sentences
// ---------------------------------------------------------------
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
const sentence = (...parts) => { const some = parts.filter(Boolean); return some.length ? `${cap(some.join(', '))}.` : ''; };

/** "Tall, stooped, burn-scarred hands. Kind but nosy. Answers questions with questions." */
export function summary(v) {
  return [
    sentence(v.une),
    sentence(v.height, v.build, v.posture),
    sentence(v.trait || v.hair, v.mark || v.hands),
    sentence(v.good && v.flaw ? `${v.good} but ${v.flaw}` : v.good || v.flaw),
    sentence(v.verbal || v.voice),
  ].filter(Boolean).join(' ');
}
