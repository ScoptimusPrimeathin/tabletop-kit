// =============================================================
// swbuilder.js — Sword World 2.5 character builder (v0.8.17)
// -------------------------------------------------------------
// No screen code here: this file keeps a character's CHOICES and
// works every number out from them. The races, classes, feats and
// items all come from the private file you import, never from here.
//
//   Global   : state.sw.builder = { races, classes, xp, languages,
//                feats, gear, highLevel, weaponCats, armorCats, … }
//   Campaign : a character in state.swPlay.pcs gets `build`, the
//                choices described in newBuild() below
//
// Nothing calculated is saved. derive(build) works it all out each
// time, so correcting the data file corrects every character.
//
// Data entries can carry `fx`, a list of effects the app can count:
//   { stat: 'def', n: 1 }            always +1 Defense while in use
//   { stat: 'dmg', n: 1, pick: true }  only for the category you chose
//   { pick: ['dex', 'agi'], n: 2 }   you choose which ability it raises
//   { stat: 'def', from: 'int', cap: 6 }  as big as that modifier, up to 6
//   { stat: 'eva', n: 2, emptyHands: true }  only while holding nothing
//   { stat: 'def', n: 2, with: 'id' }  only while that item is in use
//   { stat: 'acc', n: 1, melee: true }  only with melee weapons
//   { stat: 'dmg', n: 2, phys: true }  not for guns, which deal magic damage
//   { stat: 'acc', n: 1, thrown: true }  only with thrown weapons
//   { stat: 'package', n: 1, only: 'Knowledge' }  one check package, or all
// and an item can have: otherSlot (room for one more accessory), set
// (a brand in builder.sets that rewards wearing several kinds), dock
// (a chain weapon and the shield that holds it, one hand each).
// A feat can be `vagrant` (only for people outside the Adventurer's
// Guild), stand in for an automatic one (insteadOf), or turn a shield
// into a weapon (bash). A class can bring a `bonus` feat from its own
// list, and `learnedChecks`, which only count once that thing is learned.
// builder.combined lists magic that comes from having two classes, such as
// Deep Magic. School gear has `school`, see swschools.js; Geographs and
// insignias are explained in swfield.js, Imp Seals in swdaemon.js, and
// Abyss Enhancements, their curses and Essence Weaving in swabyss.js.
// A class can name an `armorPenalty`: { metal: -4, heavy: -2, stats },
// for casting in armor. An effect { stat: 'armorFree' } cancels it.
// Effects of the same item, or with the same `group`, don't add up:
// only the largest one counts.
// =============================================================

import { state, save } from './state.js';
import { rollDie, uid } from './rng.js';
import { play } from './swordworld.js';
import * as F from './swforms.js';
import * as S from './swschools.js';
import * as A from './swabyss.js';
import * as U from './swupgrade.js';
import * as AR from './swarcane.js';
import * as H from './swgems.js';
import { shown } from './swbooks.js';

/** Ability scores: key, name, which base score they start from. */
export const ABILITIES = [
  ['dex', 'Dexterity', 0], ['agi', 'Agility', 0],
  ['str', 'Strength', 1], ['vit', 'Vitality', 1],
  ['int', 'Intelligence', 2], ['spi', 'Spirit', 2],
];
export const BASES = ['Skill', 'Body', 'Mind'];
export const MAX_LEVEL = 15;
const NEW_LEVEL_CAP = 2;          // no class above level 2 for a brand-new character
const HEAVY_ARMOR = 10;           // minimum Strength from which even soft armor hampers some casters (Core I p. 176)
const IMPLEMENT_COST = 100;       // turning a weapon into a magical implement
const PACKAGES = ['Technique', 'Movement', 'Observation', 'Knowledge']; // Core I p. 114
const RANKS = ['B', 'A', 'S', 'SS'];
const SLOTS = ['Head', 'Face', 'Ear', 'Neck', 'Back', 'Right Hand', 'Left Hand', 'Waist', 'Feet'];

// ---------- the data from your books ----------
export const book = () => state.sw.builder || null;

/** Import the builder part of a private data file. Returns what it held, or null. */
export function importBuilder(b) {
  const lists = ['races', 'classes', 'feats', 'gear', 'languages'];
  if (!b || !lists.every((k) => Array.isArray(b[k]) && b[k].length)) return null;
  if (!Array.isArray(b.xp?.major) || !Array.isArray(b.xp?.minor)) return null;
  state.sw.builder = b;
  index = null;
  save('sw');
  return { races: b.races.length, classes: b.classes.length, feats: b.feats.length, gear: b.gear.length };
}

// Look-ups by id/name, rebuilt whenever the data changes.
let index = null;
function lookup() {
  const b = book();
  if (index?.of !== b) {
    const by = (list, key) => new Map((list || []).map((x) => [x[key], x]));
    index = { of: b, race: by(b?.races, 'id'), cls: by(b?.classes, 'name'), feat: by(b?.feats, 'id'), gear: by(b?.gear, 'id') };
  }
  return index;
}
export const raceById = (id) => lookup().race.get(id) || null;
/**
 * The character's race. Two things can change it: a rare species
 * (`species`, chosen with b.species) takes some abilities away and adds
 * its own, and a kind (`kinds`, chosen with b.choice) only adds.
 */
export function raceOf(b) {
  const r = raceById(b.race);
  const s = r?.species?.[b.species];
  const k = r?.kinds?.[b.choice];
  if (!s && !k) return r;
  const out = s ? { ...rare(r, s), kind: b.species } : r;
  return k ? { ...out, ...k, ...joined(out, k), name: r.name, kind: b.choice } : out;
}
const joined = (a, b) => Object.fromEntries(['skills', 'abilities', 'enhanced', 'fx', 'fxAt', 'states'].map((x) => [x, [...(a[x] || []), ...(b[x] || [])]]));
/** A race as one of its rare species (Arcane Relic p. 34). */
function rare(r, s) {
  const gone = (list) => (a) => !list?.includes(a.name);
  const base = { ...r, abilities: r.abilities.filter(gone(s.drop)), enhanced: (r.enhanced || []).filter(gone(s.drop)).filter(gone(s.dropEnhanced)) };
  for (const key of s.unset || []) delete base[key];
  return { ...base, ...joined(base, s), languages: [...r.languages, ...(s.addLanguages || [])], species: null, askLanguage: s.homes || r.askLanguage, lowest: 1 };
}
/** Belong to a rare species, or to the common one (''). */
export function pickSpecies(b, name) {
  const r = raceById(b.race);
  if (name && !r?.species?.[name]) return;
  if (r?.species?.[b.species]?.homes?.includes(b.home)) b.home = '';
  if (name) b.species = name; else delete b.species;
  const homes = r.species[name]?.homes;
  if (homes?.length === 1) [b.home] = homes;
  if (b.now) { delete b.now.on; delete b.now.uses; }
  if (!name && !b.free && b.bg && r.backgrounds[b.bg.i]?.species) dropBackground(b);
}
/** Take the background away, with the class levels it gave. */
function dropBackground(b) {
  for (const c of b.bg.classes) { b.classes[c] = (b.classes[c] || 1) - 1; if (!b.classes[c]) delete b.classes[c]; }
  b.bg = null;
}
export const classByName = (name) => lookup().cls.get(name) || null;
export const featById = (id) => lookup().feat.get(id) || null;
// ---------- Fairy Tamer's Gems ----------
// One entry in the books, in a pricier grade for every two levels: 50G more
// each time (II p. 95, III from level 11). A grade is a number from 1 to 8.
//   gear.grade = the one bought since v0.8.52. Without it the price paid tells.
export const GEM = 'fairy-tamers-gem';
const GEM_GRADES = 8;
export const gemReach = (grade) => Math.min(15, grade * 2); // the highest level it is good for
export const gradeFor = (level) => Math.ceil(level / 2);
export const gradeText = (grade) => (grade === GEM_GRADES ? 'level 15' : `level ${grade * 2 - 1}–${grade * 2}`);
/** The grade of a gem you own, or 0 when nothing tells. A gem from loot goes by what it sells for, half its price. */
export function gemGrade(g) {
  if (g.grade) return g.grade;
  const base = gearById(GEM)?.price;
  const paid = g.custom ? (g.custom.sell || 0) * 2 : g.paid ?? base;
  return base ? Math.min(GEM_GRADES, Math.floor(paid / base)) : 0;
}
/** The entry as one grade and element, or as it stands in the book for grade 0. */
export const gemOf = (item, grade, type = '') => (!grade ? (type ? { ...item, name: `${item.name} (${type})` } : item) : { ...item, grade, name: `${item.name} (${type ? `${type}, ` : ''}${gradeText(grade)})`, price: item.price * grade, priceFrom: false, priceText: '', note: `Fairy Magic up to Fairy Tamer level ${gemReach(grade)}` });
/** The items to buy or add: everything in the books, with the gems grade by grade. */
export const stock = () => book().gear.flatMap((g) => (g.id === GEM ? Array.from({ length: GEM_GRADES }, (_, i) => gemOf(g, i + 1)) : [g]));
/** One of them by the key its button carries. */
export const stockKey = (g) => (g.grade ? `${g.id}#${g.grade}` : g.id);
export const fromStock = (key) => { const [id, grade] = key.split('#'); const g = gearById(id); return grade ? gemOf(g, +grade) : g; };

/** The data for something a character owns (typed-in items carry their own). */
export const gearById = (id) => lookup().gear.get(id) || null;
export const itemOf = (g) => A.enhanced(U.upgraded(plainItem(g), g), g);
const plainItem = (g) => {
  const item = g.custom || gearById(g.id) || { id: g.id, name: g.id, kind: 'item', missing: true };
  if (g.flex && flexRule()) return { ...item, name: `${item.name} with Flex Grip`, min: (item.min || 0) + flexRule().min };
  if (g.fairy && H.isGem({ id: g.id, custom: g.custom })) return gemOf(item, item.id === GEM ? gemGrade(g) : 0, g.fairy);
  if (item.id === GEM) return gemOf(item, gemGrade(g));
  if (item.mimic && g.as) return shaped(item, gearById(g.as));
  return g.sword && !item.missing ? F.swordItem(item, g) : item;
};
/** A weapon that takes the form of another one (`mimic` = { ids, acc, extra }). */
const shaped = (item, form) => (form ? {
  ...item, name: `${item.name} (${form.name})`, rank: form.rank,
  modes: form.modes.map((m) => ({ ...m, acc: (m.acc || 0) + item.mimic.acc, extra: (m.extra || 0) + item.mimic.extra })),
} : item);
/** A second grip one school can fit to shields (Battle Mastery p. 89). */
const flexRule = () => book()?.schools?.find((s) => s.flex)?.flex || null;
export const flexPrice = (g) => flexRule()?.prices[(g.custom || gearById(g.id))?.rank] || 0;

// ---------- a character's choices ----------
export function newBuild() {
  return {
    done: false,
    high: null,        // row name of the high-level table, or null for a new character
    free: false,       // "let me break the rules"
    race: '',
    bg: null,          // { i, name, opt, base: [Skill, Body, Mind], xp, classes: [names] }
    sets: [],          // rolled sets of six dice totals
    // buy: 'dice' | 'all' = scores bought with points, see swextras.js
    set: null,         // which set you kept
    growth: [0, 0, 0, 0, 0, 0],
    classes: {},       // { Fighter: 2, … }
    feats: [],         // one per learning slot: { id, pick } or null
    home: '',          // a race's "parents' language" choice
    langs: {},         // { Sage: [{ name, mode: 's'|'w' }], … }
    gear: [],          // { uid, id, qty, paid, eq, pick, implement, custom }
    adj: {},           // hand corrections: { hp: 2, … }, see swhand.js
    evadeWith: '',     // class used for Evasion ('' = the best one)
    attackWith: {},    // { uid: class } when you don't want the best one
    info: {},          // name-tag details: gender, age, looks, story…
    // bonusFeat: { id, pick }, the extra feat a class brings
    // vagrant: true = outside the Adventurer's Guild, may learn Vagrant feats
    // instead: { automatic feat id: the feat taken in its place }
    // schools, secrets: see swschools.js
    hidden: [],        // Rolls entries you deleted, so they stay gone
    // story: the life story it was made from, see swstory.js
    // choice, now.form and more: Barbarous characters, see swforms.js
    // species: a rare species of the race; curse: see swabyss.js
    // now, ledger, used, floor, scars: added in play, see swplay.js
  };
}

export const touch = (c) => { splitWorn(c.build); tidySlots(c.build); H.tidy(c.build); F.tidySword(c.build); c.build.updatedAt = Date.now(); if (c.build.done) syncRolls(c); save('swPlay'); };

// ---------- dice ----------
/** "2d+6" → { n: 2, plus: 6 }, "1d-2" → { n: 1, plus: -2 } */
export function parseDice(text) {
  const m = /^(\d+)d([+-]\d+)?$/.exec(String(text).replace(/\s/g, ''));
  return m ? { n: +m[1], plus: +(m[2] || 0) } : null;
}
export function rollDice(text) {
  const d = parseDice(text);
  if (!d) return 0;
  let sum = d.plus;
  for (let i = 0; i < d.n; i++) sum += rollDie(6);
  return Math.max(1, sum);
}
/** One set of ability dice (A to F) for a race. */
export const rollSet = (race) => ['A', 'B', 'C', 'D', 'E', 'F'].map((k) => rollDice(race.dice[k]));

/**
 * Point buy (optional rule): what a dice total costs. `kind` is 'base'
 * for a base score, or the dice as written, such as "2d+6". Null when
 * the dice can't show that total.
 */
export function pointCost(kind, total) {
  const table = state.sw.extras?.pointBuy;
  if (kind === 'base') return table?.base[total] ?? null;
  const d = parseDice(kind);
  return table?.[`d${d.n}`]?.[total - d.plus] ?? null;
}
/** Points spent on the dice, and on the base scores when those are bought too. */
export function pointsSpent(b) {
  const race = raceById(b.race);
  const add = (list) => list.reduce((n, x) => n + (x ?? 0), 0);
  return {
    dice: add((b.sets[b.set] || []).map((x, i) => pointCost(race.dice['ABCDEF'[i]], x))),
    base: b.buy === 'all' ? add(b.bg.base.map((x) => pointCost('base', x))) : 0,
  };
}
function overspent(b) {
  if (!b.buy || !b.bg || b.set == null) return [];
  const p = pointsSpent(b);
  return [['ability scores', p.dice], ['base scores', p.base]].filter(([, n]) => n > 0).map(([what, n]) => `${n} points too many spent on ${what}`);
}
/** Start buying: every score as close to the middle as the total allows. */
export function startBuying(b) {
  const race = raceById(b.race);
  b.kept = { sets: b.sets, set: b.set };
  b.buy = 'dice';
  b.sets = [['A', 'B', 'C', 'D', 'E', 'F'].map((k) => { const d = parseDice(race.dice[k]); return d.plus + (d.n === 1 ? 3 : 7); })];
  b.set = 0;
}
/** Back to dice, with the sets that were rolled before. */
export function stopBuying(b) {
  Object.assign(b, b.kept || { sets: [], set: null });
  delete b.kept; delete b.buy;
}

// ---------- what is offered: the books that are on (see swbooks.js), plus what a character already has ----------
/** One character, or everyone in the campaign. */
const whose = (b) => (b ? [b] : (state.swPlay?.pcs || []).map((c) => c.build).filter(Boolean));
export const hasClass = (name, b = null) => whose(b).some((x) => x.classes[name] || x.bg?.classes.includes(name));
export const classList = (b = null) => book().classes.filter((c) => shown(c) || hasClass(c.name, b));
export const raceList = (b = null) => book().races.filter((r) => shown(r) || whose(b).some((x) => x.race === r.id));
export const speciesList = (r, b = null) => Object.keys(r.species || {}).filter((n) => shown(r.species[n]) || whose(b).some((x) => x.race === r.id && x.species === n));
export const featList = (b = null) => book().feats.filter((f) => shown(f) || whose(b).some((x) => x.feats.some((k) => k?.id === f.id) || x.bonusFeat?.id === f.id));
/** Classes a race can't learn, without the ones nobody can. */
export const cantLearn = (r) => (r.restricted || []).filter((n) => !classByName(n) || classList().some((c) => c.name === n));
/** A background's starting classes that can be chosen: [index, …]. */
export const bgOptions = (x, b = null) => x.classes.map((_, i) => i).filter((i) => x.classes[i].every((n) => !classByName(n) || shown(classByName(n)) || (b && hasClass(n, b))));
/** Why a background can't be taken: the class it needs isn't here. '' = it can. */
export function bgBlock(x, b) {
  if (b.free) return '';
  if (x.missing) return `${x.missing}, from a book you haven't added`;
  return x.classes.length && !bgOptions(x, b).length ? `${x.classes[0].join(' + ')}, from a book that is off in this campaign` : '';
}

/** Pick a background. Base scores written as dice are rolled now. */
export function pickBackground(b, i, opt = null) {
  const bg = raceById(b.race)?.backgrounds[i];
  if (!bg || (b.bg?.i !== i && bgBlock(bg, b))) return;
  opt ??= bgOptions(bg, b)[0] ?? 0;
  const base = b.bg?.i === i ? b.bg.base : bg.base.map((x) => (typeof x === 'number' ? x : rollDice(x)));
  const old = b.bg?.classes || [];
  if (b.buy === 'all' && b.bg?.i !== i) b.buy = 'dice'; // the new base scores were rolled
  b.bg = { i, name: bg.name, opt, base, xp: bg.xp, classes: bg.classes[opt] || [] };
  // Starting classes begin at level 1; the old background's free level goes away.
  for (const c of old) if (!b.bg.classes.includes(c)) { b.classes[c] = (b.classes[c] || 1) - 1; if (!b.classes[c]) delete b.classes[c]; }
  for (const c of b.bg.classes) b.classes[c] = Math.max(1, b.classes[c] || 0);
}

export function pickRace(b, id) {
  if (b.race === id) return;
  b.race = id;
  b.home = ''; delete b.choice; delete b.species; delete b.curse;
  b.gear = b.gear.filter((g) => !g.sword);
  if (b.now) for (const k of ['form', 'on', 'parts', 'fell', 'swap', 'uses']) delete b.now[k];
  b.bg = null; b.sets = []; b.set = null; delete b.buy; delete b.kept; b.classes = {}; // they all depend on the race
}

// ---------- since creation (see swplay.js) ----------
/** Total of one ledger column: 'xp', 'g', 'rep', 'shards' or 'growths'. */
export const earned = (b, key) => (b.ledger || []).reduce((n, l) => n + (l[key] || 0), 0);
export const growthsAllowed = (b) => (highRow(b)?.growths || 0) + earned(b, 'growths');
/** The level 2 limit is only for characters who haven't played yet. */
const hasPlayed = (b) => (b.ledger || []).some((l) => l.xp > 0);

// ---------- experience ----------
const track = (name) => book()?.xp[classByName(name)?.track] || [];
/** XP to go from one class level to another. */
export const xpCost = (name, from, to) => track(name).slice(from, to).reduce((a, n) => a + n, 0);
export const highRow = (b) => (b.high ? book()?.highLevel?.find((h) => h.level === b.high) || null : null);

export function xp(b) {
  const pool = (b.bg?.xp || 0) + (highRow(b)?.xp || 0) + earned(b, 'xp') + (b.adj.xp || 0);
  let spent = 0;
  for (const [name, level] of Object.entries(b.classes)) spent += xpCost(name, b.bg?.classes.includes(name) ? 1 : 0, level);
  return { pool, spent, left: pool - spent };
}

/** Why a class can't go up another level ('' = it can). */
export function classBlock(b, name) {
  const level = b.classes[name] || 0;
  if (level >= MAX_LEVEL) return `Level ${MAX_LEVEL} is the highest`;
  if (b.free) return '';
  if (raceById(b.race)?.restricted?.includes(name)) return `${raceById(b.race).name} can't learn this`;
  const cap = raceById(b.race)?.cap;
  if (cap && level >= cap) return `${raceById(b.race).name}s stop at level ${cap}`;
  if (!b.high && !hasPlayed(b) && level >= NEW_LEVEL_CAP) return `New characters stop at level ${NEW_LEVEL_CAP}`;
  if (xpCost(name, level, level + 1) > xp(b).left) return 'Not enough XP';
  return '';
}

/** Lowest level a class can go back to: spent XP isn't refunded once a session has passed. */
export const classFloor = (b, name) => Math.max(b.bg?.classes.includes(name) ? 1 : 0, b.free ? 0 : b.floor?.[name] || 0);

export function setClass(b, name, level) {
  const min = classFloor(b, name);
  const n = Math.min(MAX_LEVEL, Math.max(min, level));
  if (n) b.classes[name] = n; else delete b.classes[name];
}

export const adventurerLevel = (b) => Math.max(0, ...Object.values(b.classes));

// ---------- combat feats ----------
/** Learning slots come at levels 1, 3, 5… → the level of each slot. */
export const featSlots = (b) => Array.from({ length: Math.ceil(adventurerLevel(b) / 2) }, (_, i) => i * 2 + 1);

/** Does this list include a feat, or a higher version that replaced it? */
export function hasFeat(known, id, pick) {
  return known.some((k) => {
    for (let f = featById(k.id); f; f = f.replaces ? featById(f.replaces) : null) {
      if (f.id === id) return pick === undefined || k.pick === pick;
    }
    return false;
  });
}

const isWizard = (name) => classByName(name)?.kind === 'wizard';

/**
 * Reasons a feat can't be learned at `level` (class levels count up to that level).
 * `also` is a warrior class that may stand in for the ones a feat names.
 */
export function featProblems(b, feat, level, known, pick, also = '') {
  const r = feat.req || {};
  const out = [];
  const at = (name) => Math.min(b.classes[name] || 0, level);
  if (r.adv && Math.min(adventurerLevel(b), level) < r.adv) out.push(`Adventurer level ${r.adv}`);
  if (r.classes && !r.classes.concat(also && r.classes.some((c) => classByName(c)?.kind === 'warrior') ? also : []).some((c) => at(c) >= r.level)) out.push(`${r.classes.join(' or ')} level ${r.level}`);
  if (r.wizards && Object.keys(b.classes).filter((c) => isWizard(c) && at(c) >= r.wizards.level).length < r.wizards.count) {
    out.push(`${r.wizards.count} wizard class${r.wizards.count > 1 ? 'es' : ''} at level ${r.wizards.level}`);
  }
  for (const id of r.feats || []) {
    const ok = r.sameCat && pick ? hasFeat(known, id, pick) : hasFeat(known, id);
    if (!ok) out.push(`${featById(id)?.name || id}${r.sameCat ? ' (same category)' : ''}`);
  }
  if (r.anyFeat && !known.some((k) => featById(k.id)?.name.startsWith(r.anyFeat))) out.push(`any ${r.anyFeat}…`);
  if (r.notNoMp && raceById(b.race)?.noMp) out.push('a race with MP');
  if (hasFeat(known, feat.id, feat.pick ? pick ?? null : undefined)) out.push('not already learned');
  return out;
}

/** Vagrant feats can only be LEARNED by Vagrants; one you have stays yours. */
export const vagrantBlock = (b, feat, choice) => (feat.vagrant && !b.vagrant && !choice?.vagrant ? ['being a Vagrant'] : []);
/** Remember that a feat was learned as a Vagrant, for when they join the Guild. */
export const chosen = (b, id, pick = '') => ({ id, pick, ...(featById(id)?.vagrant && b.vagrant ? { vagrant: true } : {}) });

/** The class that brings an extra feat, such as Battle Dancer, or null. */
export const bonusClass = (b) => (book()?.classes || []).find((c) => c.bonus && (b.classes[c.name] || 0) >= c.bonus.from) || null;
/** The extra feat: { cls, choice, feat, problems }, or null without such a class. */
export function bonusSlot(b) {
  const c = bonusClass(b);
  if (!c) return null;
  const choice = b.bonusFeat || null;
  const feat = choice && featById(choice.id);
  const problems = !feat ? [] : [...(c.bonus.feats.includes(feat.id) ? [] : [`to be on the ${c.name} list`]), ...vagrantBlock(b, feat, choice)];
  return { cls: c.name, src: c.bonus.src, feats: c.bonus.feats, never: c.bonus.never || [], choice, feat, problems };
}

/**
 * Work through the learning slots in order.
 * Feats with a higher version (I → II) are replaced by themselves the
 * next time a slot is gained, once their other conditions are met.
 * Returns { known: [{ id, pick, slot, auto, was }], slots: [{ level, pick, problems }] }
 */
export function resolveFeats(b) {
  const known = [];
  const slots = [];
  const list = book()?.feats || [];
  // The books don't say when the class was learned, so its extra feat counts from the start.
  const extra = bonusSlot(b);
  if (extra?.feat && (b.free || !extra.problems.length)) known.push({ id: extra.feat.id, pick: extra.choice.pick, bonus: extra.cls });
  featSlots(b).forEach((level, i) => {
    for (const k of known) {
      const up = list.find((f) => f.replaces === k.id);
      if (!up || (k.bonus && extra.never.includes(up.id))) continue;
      if (!featProblems(b, up, level, known.filter((x) => x !== k).concat({ id: k.id, pick: k.pick }), undefined, k.bonus).length) {
        k.was = k.was || k.id;
        k.id = up.id;
      }
    }
    const choice = b.feats[i] || null;
    const feat = choice && featById(choice.id);
    const problems = feat ? [...featProblems(b, feat, level, known, choice.pick), ...vagrantBlock(b, feat, choice)] : [];
    if (feat?.pick && !choice.pick) problems.push('a choice of category');
    slots.push({ level, choice, feat, problems, before: known.map((k) => ({ ...k })) });
    if (feat && (b.free || !problems.length)) known.push({ id: feat.id, pick: choice.pick, slot: i });
  });
  for (const f of list) {
    if (!f.auto) continue;
    const from = Object.keys(b.classes).find((c) => (f.auto.classes.includes(c) || (f.auto.classes.includes('Any wizard') && isWizard(c))) && b.classes[c] >= f.auto.level);
    if (!from) continue;
    const swap = featById(b.instead?.[f.id]);
    known.push({ id: swap?.insteadOf?.includes(f.id) && !known.some((k) => k.id === swap.id) ? swap.id : f.id, auto: from, of: f.id });
  }
  return { known, slots, bonus: extra };
}

/** What a feat's "**" can stand for. */
export function featChoices(b, feat) {
  if (feat.pick === 'weapon') return book().weaponCats.map((c) => c.name);
  if (feat.pick === 'armor') return book().armorCats;
  if (feat.pick === 'wizard') return book().classes.filter((c) => c.kind === 'wizard').map((c) => c.name);
  return [];
}
export const featName = (f, pick) => (f.pick ? f.name.replace('**', pick || '…') : f.name);

/** How many techniques, songs, stunts or evocations a class may know: one per level, plus feats. */
export function learnCount(name, d) {
  const k = d.cls.find((x) => x.name === name);
  if (!k?.learn) return 0;
  return k.learn.perLevel * k.level + d.known.reduce((n, f) => n + (featById(f.id).fx || []).filter((e) => e.stat === 'learn' && e.class === name).reduce((a, e) => a + e.n, 0), 0);
}

// ---------- languages ----------
/** Every language: [{ name, speak, write, from }], plus open picks per class. */
export function languages(b) {
  const race = raceOf(b);
  const out = new Map();
  const add = (name, speak, write, from) => {
    if (!name) return;
    const old = out.get(name) || { name, speak: false, write: false, from };
    out.set(name, { ...old, speak: old.speak || speak, write: old.write || write });
  };
  for (const l of race?.languages || []) {
    const home = race.askLanguage && !book().languages.some((x) => x.name === l.name);
    add(home ? b.home : l.name, l.speak, l.write, race.name);
  }
  const open = [];
  for (const [name, level] of Object.entries(b.classes)) {
    const c = classByName(name);
    for (const l of c?.languages || []) add(l.name, l.speak, l.write, name);
    const each = c?.learnLanguages?.speakOrWrite || c?.learnLanguages?.speak || 0;
    if (!each) continue;
    const picks = (b.langs[name] || []).slice(0, each * level);
    open.push({ cls: name, count: each * level, picks, either: !!c.learnLanguages.speakOrWrite });
    for (const p of picks) if (p?.name) add(p.name, p.mode !== 'w', p.mode === 'w', name);
  }
  return { list: [...out.values()], open };
}

// ---------- gear ----------
export const unitPrice = (g) => (g.sword ? 0 : (g.paid ?? itemOf(g).price ?? 0) + (g.implement ? IMPLEMENT_COST : 0) + (g.knife ? IMPLEMENT_COST : 0) + A.fees(g) + U.fees(g) + (g.denuded ? F.denudePrice(itemOf(g)) : 0) + (g.flex ? flexPrice(g) : 0));
/** Reputation it took: the item's own, and what made it personal. */
export const unitRep = (g) => (itemOf(g).rep || 0) + U.reps(g);
/** What selling is based on: treasure cost nothing, but it is worth its price. Loot (`sell`) brings its full price. */
export function saleValue(g) {
  const item = itemOf(g);
  const part = g.left != null && g.pts && !/charge crystal/i.test(item.name) ? g.left / g.pts : 1; // a Mako Stone with points used up
  if (item.sell) return Math.floor(item.sell * part) * 2;
  return part * (g.found ? (item.price || 0) + A.fees(g) + U.fees(g) : unitPrice(g)) * A.saleFactor(g);
}
export function money(b) {
  const start = (highRow(b)?.money ?? book()?.startMoney ?? 0) + earned(b, 'g') + (b.adj.money || 0);
  const spent = b.gear.reduce((n, g) => n + unitPrice(g) * (g.qty || 1), b.used?.g || 0) + (b.arcane?.known || []).reduce((n, k) => n + (k.paid || 0), 0);
  const rep = (highRow(b)?.reputation || 0) + earned(b, 'rep') + (b.adj.reputation || 0);
  const repSpent = b.gear.reduce((n, g) => n + unitRep(g) * (g.qty || 1), b.used?.rep || 0)
    + [...(b.schools || []), ...(b.secrets || [])].reduce((n, x) => n + (x.paid || 0), 0);
  return { start, spent, left: start - spent, rep, repLeft: rep - repSpent, repSpent };
}

export function buy(b, item, d = derive(b)) {
  const g = { uid: uid(), id: item.id, qty: 1 };
  if (item.custom) g.custom = item;
  if (item.grade) g.grade = item.grade;
  if (item.up?.length) g.up = item.up; // bought with the work done, see swupgrade.js
  const stack = !item.custom && ['item', 'ammo'].includes(item.kind) && b.gear.find((x) => x.id === item.id && !x.eq && x.paid == null && x.pts == null && !x.fairy && !x.in && !x.own && !x.up && !H.inside(b.gear, x).length && (!item.grade || gemGrade(x) === item.grade));
  if (stack) { stack.qty = (stack.qty || 1) + 1; return stack; }
  b.gear.push(g);
  // Put weapons, armor and shields straight on when nothing is in the way.
  if (['weapon', 'armor', 'shield'].includes(item.kind) && !equipProblems(b, g, d).length && canHold(b, g)) g.eq = true;
  return g;
}

/** Hands an item takes up while in use. `held` is everything in use with it. */
function hands(g, held) {
  const item = itemOf(g);
  if (g.eq === 'Held') return item.hands || 1;
  if (item.kind === 'shield') return /^2H/.test(item.stance) ? 2 : 1;
  if (item.kind !== 'weapon' || item.natural) return 0;
  const s = item.modes?.[0]?.stance || '1H';
  if (item.dock && held.some((x) => docked(item, itemOf(x)))) return 1;
  return /#|1HW/.test(s) ? 0 : /^2H/.test(s) ? 2 : 1;
}
/** A shield with a matching dock holds the chain of a two-handed weapon. */
const docked = (weapon, shield) => !!weapon.dock && shield?.kind === 'shield' && shield.dock === weapon.dock;
export const inUse = (b) => b.gear.filter((g) => g.eq);
export const canHold = (b, g) => {
  const item = itemOf(g);
  if (item.kind === 'armor') return !inUse(b).some((x) => itemOf(x).kind === 'armor');
  if (item.kind === 'shield' && inUse(b).some((x) => itemOf(x).kind === 'shield')) return false;
  if (item.family && inUse(b).some((x) => itemOf(x).family === item.family)) return false;
  const held = [...inUse(b).filter((x) => x !== g), g];
  return held.reduce((n, x) => n + hands(x, held), 0) <= 2;
};
export const handsUsed = (b) => { const held = inUse(b); return held.reduce((n, x) => n + hands(x, held), 0); };

/** Accessory places this character has. An item can't make room for itself, so `but` is left out. */
export function accessorySlots(b, but = null) {
  const more = new Set(inUse(b).filter((g) => g !== but && itemOf(g).otherSlot).map((g) => g.id)).size;
  const race = raceOf(b);
  const places = race?.places || {}; // a body with other places than usual
  const extra = A.hasFx(b, 'noOther') ? 0 : more + ((race?.slots || []).filter((s) => s.level <= Math.max(1, adventurerLevel(b))).pop()?.other || 1);
  return [...SLOTS.filter((s) => !places.drop?.includes(s)), ...(places.add || []).filter((s) => s.level <= Math.max(1, adventurerLevel(b))).map((s) => s.name), ...Array.from({ length: extra }, (_, i) => (i ? `Other ${i + 1}` : 'Other'))];
}
/** Take off what no longer has a place, such as after removing an item that gave one. */
export function tidySlots(b) {
  if (!book()) return;
  for (let again = true; again;) {
    const lost = b.gear.find((g) => (/^Other/.test(g.eq) || (SLOTS.concat('Waist 2', 'Back 2')).includes(g.eq)) && !accessorySlots(b, g).includes(g.eq));
    if (lost) lost.eq = null;
    again = !!lost;
  }
}
/** Places a given item can go ([] = it isn't worn). */
export function slotsFor(b, item, g = null) {
  const all = accessorySlots(b, g);
  const other = all.filter((s) => s.startsWith('Other'));
  if (item.both) return ['Both Hands'];
  const out = new Set();
  for (const s of item.slots || []) {
    if (s === 'Any') all.forEach((x) => out.add(x));
    else if (s === 'Hand') { out.add('Right Hand'); out.add('Left Hand'); } else if (s === 'Other') other.forEach((x) => out.add(x));
    else if (/^[12]H$/.test(s)) out.add('Held');
    else all.filter((x) => x === s || x.replace(/ \d$/, '') === s).forEach((x) => out.add(x));
  }
  if (item.kind === 'accessory' && !item.noOther) other.forEach((x) => out.add(x));
  if (!out.size && item.fx) out.add('Worn');
  return [...out];
}
/** Wear something, taking off whatever was in that place. */
export function wear(b, g, slot) {
  const covers = (s) => (s === 'Both Hands' ? ['Right Hand', 'Left Hand'] : [s]);
  if (slot && slot !== 'Held' && slot !== 'Worn') {
    for (const x of b.gear) if (x !== g && typeof x.eq === 'string' && covers(x.eq).some((s) => covers(slot).includes(s))) x.eq = null;
  }
  g.eq = slot || null;
}

// ---------- the Gear screen (v0.8.74) ----------
const PLACES = ['weapon', 'shield', 'armor'];
/**
 * Everything a character wears and holds, one line for each place:
 * [{ id, label, g }]. g is missing when the place is empty.
 *   id: 'weapon0', 'weapon1', …, 'shield', 'armor', or the name of an accessory place
 */
export function outfit(b) {
  const used = inUse(b); const kind = (k) => used.filter((g) => itemOf(g).kind === k);
  const arms = kind('weapon');
  if (!arms.length || handsUsed(b) < 2) arms.push(null);
  const row = (id, label, g) => ({ id, label, g: g || null });
  const more = (slot) => { // things held or worn without a place of their own
    const on = used.filter((g) => g.eq === slot);
    return on.length || b.gear.some((g) => slotsFor(b, itemOf(g), g).includes(slot)) ? [...on, null] : [];
  };
  return [...arms.map((g, i) => row(`weapon${i}`, 'Weapon', g)), row('shield', 'Shield', kind('shield')[0]), row('armor', 'Armor', kind('armor')[0]),
    ...accessorySlots(b).map((s) => row(s, s, used.find((g) => g.eq === s || (g.eq === 'Both Hands' && /^(Right|Left) Hand$/.test(s))))),
    ...['Held', 'Worn'].flatMap((s) => more(s).map((g, i) => row(`${s}${i}`, s === 'Held' ? 'In hand' : 'Also worn', g)))];
}
/** What an item is marked with in a line of outfit(): true, the name of a place, or null when it doesn't go there. */
export function markFor(b, g, id) {
  const { kind } = itemOf(g);
  const plain = id.replace(/^(weapon|Held|Worn)\d+$/, '$1');
  if (PLACES.includes(plain)) return kind === plain || null;
  if (PLACES.includes(kind)) return null;
  const all = slotsFor(b, itemOf(g), g);
  return all.includes(plain) ? plain : /^(Right|Left) Hand$/.test(plain) && all.includes('Both Hands') ? 'Both Hands' : null;
}
/** Put something on in a line of outfit(). What is in the way comes off: the same place, the same kind, or a hand too many. */
export function equip(b, g, id) {
  const mark = markFor(b, g, id); const item = itemOf(g);
  if (!mark) return;
  const was = inUse(b).filter((x) => x !== g);
  const before = outfit(b).find((r) => r.id === id)?.g;
  if (before && before !== g) before.eq = null;
  if (mark === true) {
    for (const x of was) if ((item.kind !== 'weapon' && itemOf(x).kind === item.kind) || (item.family && itemOf(x).family === item.family)) x.eq = null;
    g.eq = true;
  } else wear(b, g, mark);
  const held = () => inUse(b).filter((x) => x !== g && hands(x, inUse(b)));
  if (hands(g, inUse(b))) while (handsUsed(b) > 2 && held().length) held().pop().eq = null;
  splitWorn(b);
  for (const x of was) if (!x.eq) restack(b, x);
  tidySlots(b);
}

/** Take one off a stack, as an item of its own right after it. Returns the rest of the stack. */
export function splitOff(b, g) {
  const rest = { ...structuredClone(g), uid: uid(), qty: g.qty - 1, eq: null };
  g.qty = 1;
  b.gear.splice(b.gear.indexOf(g) + 1, 0, rest);
  return rest;
}
/** You wear one of a stack; the others stay free for other places (several Fairy Tamer's Gems, say). */
export function splitWorn(b) {
  for (const g of [...b.gear]) if (typeof g.eq === 'string' && g.eq && g.qty > 1) splitOff(b, g);
}
/** Something you took off goes back on the stack of the same item. */
export function restack(b, g) {
  if (g.eq || !['item', 'ammo'].includes(itemOf(g).kind)) return g;
  if (g.in || H.inside(b.gear, g).length) return g; // a gem in its case, or a case with gems in it
  if (JSON.stringify(b.now || {}).includes(g.uid)) return g; // a form or fall will put this very one back on
  const plain = (x) => JSON.stringify(Object.entries({ ...x, uid: 0, qty: 0, eq: 0 }).filter(([, v]) => v != null && v !== false).sort());
  const stack = b.gear.find((x) => x !== g && !x.eq && plain(x) === plain(g) && !H.inside(b.gear, x).length);
  if (!stack) return g;
  stack.qty = (stack.qty || 1) + (g.qty || 1);
  b.gear = b.gear.filter((x) => x !== g);
  return stack;
}

/** Highest rank this character may use for a weapon or armor category. */
function allowedRank(known, type, cat, item) {
  let best = 0;
  for (const k of known) {
    const u = featById(k.id)?.unlock;
    if (u?.instrument && item?.instrument) best = Math.max(best, RANKS.indexOf(item.rank));
    if (u?.[type] && (u.all || k.pick === cat)) best = Math.max(best, RANKS.indexOf(u[type]));
  }
  return best;
}

/** May a weapon of this rank be used with these feats? */
export const rankAllowed = (known, m, item) => m.cat === 'Shields' || RANKS.indexOf(m.rank) <= allowedRank(known, 'weapon', m.cat, item);

/** Why something can't be equipped ([] = it can). */
export function equipProblems(b, g, d = derive(b)) {
  const item = itemOf(g);
  const out = [];
  const need = item.needs;
  if (need && (b.classes[need.class] || 0) < need.level) out.push(`needs ${need.class} level ${need.level}`);
  if (item.kind === 'armor' || item.kind === 'shield') {
    if (RANKS.indexOf(item.rank) > allowedRank(d.known, 'armor', item.cat, item)) out.push(`rank ${item.rank} needs a proficiency feat`);
    const limit = item.kind === 'shield' ? d.strength.held : d.strength.armor;
    if ((item.min || 0) > limit) out.push(`Minimum Strength ${item.min}, yours counts as ${limit}`);
  }
  if (item.kind === 'weapon' && !item.natural) {
    const why = (item.modes || []).map((m) => modeProblems(b, d, item, m));
    if (why.length && why.every((w) => w)) out.push(why[0]);
  }
  return out;
}

/** Why one way of using a weapon is out of reach ('' = fine). */
function modeProblems(b, d, item, m) {
  if (!rankAllowed(d.known, m, item)) return `rank ${m.rank} needs a proficiency feat`;
  if ((m.min || 0) > d.strength.held) return `Minimum Strength ${m.min}, yours counts as ${d.strength.held}`;
  return '';
}

// ---------- working everything out ----------
/** Add up effects. Same group (or same item) → only the largest counts. */
function total(list, stat, test = () => true) {
  const groups = new Map();
  for (const e of list) {
    if (e.stat !== stat || !test(e)) continue;
    const key = e.group || e.from;
    const old = groups.get(key);
    if (!old || Math.abs(e.n) > Math.abs(old.n)) groups.set(key, e);
  }
  return [...groups.values()].map((e) => [e.label, e.n]);
}
const sum = (parts) => parts.reduce((n, [, x]) => n + x, 0);

/** Every effect in play: race, feats, and gear being used. */
function effects(b, known) {
  const out = [];
  const add = (list, from, label, pick, group) => {
    for (const e of list || []) {
      const x = { ...e, from, label, choice: pick, scale: e.from }; // scale: the ability behind it, see the top
      if (Array.isArray(e.pick)) x.stat = pick || '';
      if (group && !e.group) x.group = group;
      out.push(x);
    }
  };
  const race = raceOf(b);
  add(race?.fx, 'race', race?.name);
  // Race effects that grow: all come from the race, so only the largest counts.
  for (const x of race?.fxAt || []) if (x.level <= adventurerLevel(b)) add(x.fx, 'race', race.name);
  // The same feat for two categories counts for both, so the pick is part of its name.
  for (const k of known) add(featById(k.id)?.fx, `${k.id}:${k.pick || ''}`, featName(featById(k.id), k.pick), k.pick);
  const used = F.worn(b, inUse(b));
  for (const [label, list, key = label] of [...F.extraFx(b), ...A.extraFx(b), ...U.extraFx(b, used)]) add(list, key, label);
  for (const g of used) add(itemOf(g).fx, itemOf(g).id, itemOf(g).name, g.pick);
  // Brands that reward wearing several different kinds of accessory.
  for (const [id, s] of Object.entries(book()?.sets || {})) {
    const kinds = new Set(used.map(itemOf).filter((x) => x.set === id).map((x) => x.slots[0])).size;
    if (kinds >= s.from) out.push({ stat: s.stat, n: Math.min(s.max, kinds - s.from + 1), from: `set-${id}`, label: s.name });
  }
  const free = !used.some((g) => g.eq === 'Held' || itemOf(g).kind === 'shield' || (itemOf(g).kind === 'weapon' && !/#/.test(itemOf(g).modes?.[0]?.stance || '')));
  return out.filter((e) => (!e.with || used.some((g) => g.id === e.with)) && (!e.emptyHands || free));
}

/** Effects that only count for one class carry its name in `class`. */
const forClass = (...names) => (e) => !e.class || names.includes(e.class);

/** What armor and an Imp Seal change about casting, as effects for one class. */
function castingFx(cls, fx, armor, used) {
  const out = [];
  const free = fx.some((e) => e.stat === 'armorFree');
  for (const c of cls) {
    const p = c.armorPenalty;
    const n = !p || !armor || free ? 0 : armor.cat === 'Metal Armor' ? p.metal : armor.min >= HEAVY_ARMOR ? p.heavy || 0 : 0;
    if (n) for (const stat of p.stats) out.push({ stat, n, class: c.name, from: 'armor', label: armor.name });
    // Several seals don't add up: use the best one for each thing.
    const seals = used.map(itemOf).filter((g) => g.seal);
    if (c.needs !== 'Imp Seal' || !seals.length) continue;
    for (const stat of ['cast', 'banish']) {
      const [best] = [...seals].sort((x, y) => (y.seal[stat] || 0) - (x.seal[stat] || 0));
      if (best.seal[stat]) out.push({ stat, n: best.seal[stat], class: c.name, from: 'seal', label: best.name });
    }
  }
  return out;
}
/** One kind of magic, as the sheet and the Library use it. Magic Power never goes below 0. */
function magicLine(p, cls, magic, level, castParts) {
  p.value = Math.max(0, p.value);
  if (castParts.length) p.note = `Rolls to cast use ${p.value + sum(castParts)}: ${castParts.map(([label, n]) => `${label} ${n < 0 ? '−' : '+'}${Math.abs(n)}`).join(', ')}.`;
  return { cls, magic, power: p.value, cast: p.value + sum(castParts), castParts, key: p.key, level };
}

export function derive(b) {
  const race = raceOf(b);
  const { known, slots, bonus } = resolveFeats(b);
  const fx = effects(b, known);
  const level = adventurerLevel(b);
  const cls = Object.entries(b.classes).map(([name, lv]) => ({ ...classByName(name), name, level: lv })).filter((c) => c.kind);
  const dice = b.set == null ? null : b.sets[b.set];

  // Ability scores: base + dice + growth, then corrections and gear.
  const scores = {}; const mods = {}; const scoreParts = {};
  const levelRing = fx.some((e) => e.stat === 'levelRing');
  ABILITIES.forEach(([key, , base], i) => {
    const parts = [[BASES[base], b.bg?.base[base] || 0], ['Dice', dice?.[i] || 0], ['Growth', b.growth[i] || 0],
      ...total(fx, key, (e) => !(levelRing && e.group === 'enhance'))];
    if (b.adj[key]) parts.push(['Your change', b.adj[key]]);
    scoreParts[key] = parts;
    scores[key] = Math.max(F.inForm(b) || race?.lowest ? 1 : 0, sum(parts));
  });
  if (levelRing) {
    const order = ABILITIES.map(([k]) => k).sort((x, y) => scores[y] - scores[x]);
    for (const [k, n] of [[order[0], -1], [order[5], 2]]) { scores[k] += n; scoreParts[k].push(['Level Ring', n]); }
  }
  // Some effects raise only the modifier (`strMod`), not the score behind it.
  for (const [key] of ABILITIES) mods[key] = Math.floor(scores[key] / 6) + sum(total(fx, `${key}Mod`)) + (b.adj[`${key}Mod`] || 0);

  const d = { race, level, cls, scores, mods, scoreParts, known, slots, bonus, fx, stats: {} };
  const ready = !!(b.bg && dice);
  /** A finished number with the sums behind it. */
  const stat = (key, name, parts, extra = {}) => {
    const all = parts.filter(([, n]) => n);
    if (b.adj[key]) all.push(['Your change', b.adj[key]]);
    d.stats[key] = { key, name, value: sum(all), parts: all, ...extra };
    return d.stats[key];
  };

  // Minimum Strength. Fencer levels count only half of it (rounded up),
  // unless another class that fights is there to use the full score.
  const fighters = cls.filter((c) => c.kind === 'warrior');
  const half = Math.ceil(scores.str / 2);
  const grip = sum(total(fx, 'minStr'));
  const onlyHalf = (list) => list.length > 0 && list.every((c) => c.halfStr);
  d.strength = {
    held: (onlyHalf(fighters) ? half : scores.str) + grip,
    armor: onlyHalf(fighters.filter((c) => c.evade)) && !fighters.some((c) => c.evade && !c.halfStr) ? half : scores.str,
    half: half + grip, halfArmor: half,
  };

  const wizards = cls.filter((c) => c.kind === 'wizard');
  const wizardLevels = wizards.reduce((n, c) => n + c.level, 0);
  stat('hp', 'HP', [['Vitality', scores.vit], [`Level ${level} × 3`, level * 3], ...total(fx, 'hp')]);
  if (race?.noMp) d.stats.mp = { key: 'mp', name: 'MP', value: null, parts: [], note: `${race.name} have no MP` };
  else stat('mp', 'MP', [['Spirit', scores.spi], [`Wizard levels ${wizardLevels} × 3`, wizardLevels * 3], ...total(fx, 'mp')]);
  stat('fort', 'Fortitude', [['Adventurer level', level], ['Vitality modifier', mods.vit], ...total(fx, 'fort')]);
  stat('will', 'Willpower', [['Adventurer level', level], ['Spirit modifier', mods.spi], ...total(fx, 'will')]);
  const times = race?.moveTimes || 1;
  const move = stat('move', 'Movement', [['Agility', scores.agi], [race?.name, scores.agi * (times - 1)], ...total(fx, 'move')]);
  if (fx.some((e) => e.stat === 'halfMove')) { // rounded up
    move.parts.push(['Slow', -Math.floor(move.value / 2)]);
    move.value = Math.ceil(move.value / 2);
  }
  d.fullMove = fx.some((e) => e.stat === 'noFullMove') ? null : move.value * 3;

  // Defense: armor, one shield, then effects.
  const used = F.worn(b, inUse(b));
  const armor = used.find((g) => itemOf(g).kind === 'armor');
  const shield = used.find((g) => itemOf(g).kind === 'shield');
  const a = armor && itemOf(armor); const s = shield && itemOf(shield);
  d.armor = a || null; d.shield = s || null;
  fx.push(...castingFx(cls, fx, a, used));
  const wearing = (cat) => a?.cat === cat || s?.cat === cat;
  const def = F.mainDefense(b) || [];
  if (a) def.push([a.name, a.def || 0]);
  if (s) def.push([s.name, s.def || 0]);
  for (const e of fx.filter((x) => x.stat === 'def' && x.cap)) def.push([`${e.label} (${ABILITIES.find(([k]) => k === e.scale)[1]} modifier)`, Math.min(mods[e.scale], e.cap)]);
  const allDef = [...def, ...total(fx.filter((e) => !e.cap), 'def', (e) => !e.pick || wearing(e.choice))];
  stat('def', 'Defense', [...allDef, ['Never below 0', Math.max(0, -sum(allDef))]]);

  // Evasion: the best class that is allowed to dodge in this gear.
  const evadeOptions = cls.filter((c) => c.evade || known.some((k) => featById(k.id).evade === c.name) || F.mayDodge(b, c.name)).map((c) => {
    let why = '';
    const light = c.onlyCat || c.light;
    if (light && s) why = "can't use a shield";
    else if (light && a && !a.grappler) why = "can't dodge in this armor";
    else if (!light && a?.grappler === 'only') why = 'this armor is for Grapplers only';
    else if (c.halfStr && Math.max(a?.min || 0, 0) > d.strength.halfArmor) why = `armor needs Strength ${a.min}, half of yours is ${half}`;
    else if (c.halfStr && (s?.min || 0) > d.strength.half) why = `shield needs Strength ${s.min}, yours counts as ${d.strength.half}`;
    const parts = [[`${c.name} level`, c.level], ['Agility modifier', mods.agi],
      ...total(fx, 'eva', (e) => (!e.class || e.class === c.name) && e.notClass !== c.name)];
    return { cls: c.name, why, parts, value: sum(parts) };
  });
  const fit = evadeOptions.filter((o) => !o.why).sort((x, y) => y.value - x.value);
  const dodge = fit.find((o) => o.cls === b.evadeWith) || fit[0] || null;
  const worn = [...(a ? [[a.name, a.eva || 0]] : []), ...(s ? [[s.name, s.eva || 0], U.part(b, d, used, 'shield')] : [])];
  stat('eva', 'Evasion', [...(dodge?.parts || total(fx, 'eva', (e) => !e.class)), ...worn],
    { cls: dodge?.cls || '', options: evadeOptions, note: dodge ? '' : 'No class to dodge with: roll 2d plus this' });

  // Magic: one Magic Power per wizard class.
  d.magic = wizards.map((c) => {
    const p = stat(`magic:${c.name}`, c.magic, [[`${c.name} level`, c.level], ['Intelligence modifier', mods.int], U.magicPart(b, d, used, c.name), ...total(fx, 'magic', forClass(c.name))], { cls: c.name });
    if (b.adj.magic) { p.parts.push(['Your change', b.adj.magic]); p.value += b.adj.magic; }
    return magicLine(p, c.name, c.magic, c.level, total(fx, 'cast', forClass(c.name)));
  });

  // Magic that comes with two classes: spells up to the lower level, power from the higher.
  for (const x of book().combined || []) {
    if (!shown(x)) continue;
    const levels = x.of.map((name) => b.classes[name] || 0);
    if (levels.some((n) => !n)) continue;
    const top = x.of[levels.indexOf(Math.max(...levels))];
    const p = stat(`magic:${x.name}`, x.magic, [[`${top} level`, Math.max(...levels)], ['Intelligence modifier', mods.int], ...total(fx, 'magic', forClass(...x.of))], { cls: x.name });
    if (b.adj.magic) { p.parts.push(['Your change', b.adj.magic]); p.value += b.adj.magic; }
    d.magic.push(magicLine(p, x.name, x.magic, Math.min(...levels), total(fx, 'cast', forClass(...x.of))));
  }

  // Skill checks each class brings, named by class when two share one.
  const speaks = (name) => languages(b).list.some((l) => l.name === name && l.speak);
  const wanted = [];
  const has = (c, name) => String(b.learned?.[c.name] || '').split('\n').some((x) => x.trim() === name);
  for (const c of cls) for (const k of c.checks || []) wanted.push({ ...k, ...(k.wider && has(c, k.wider.learned) ? { name: k.wider.name } : {}), cls: c.name, level: c.level });
  for (const c of cls) for (const k of c.learnedChecks || []) if (has(c, k.learned)) wanted.push({ ...k, cls: c.name, level: c.level });
  for (const { e: { fx: { check } } } of F.infusions(b)) if (check) wanted.push({ ...check, cls: check.adv ? 'Adventurer' : 'Heritor', level: check.adv ? level : b.classes.Heritor });
  for (const k of race?.checks || []) wanted.push({ ...k, cls: 'Adventurer', level });
  d.checks = wanted.map((k) => {
    const same = wanted.filter((x) => x.name === k.name).length > 1;
    const bonus = k.monsters || k.limited ? total(fx, 'mk', (e) => !e.language || speaks(e.language)) : k.stats ? total(fx, k.stats) : [];
    const pack = /^Monster Knowledge/.test(k.name) ? 'Knowledge' : PACKAGES.find((x) => k.name.endsWith(x));
    if (pack) bonus.push(...total(fx, 'package', (e) => !e.only || e.only === pack));
    const st = stat(`check:${k.cls}:${k.name}`, same ? `${k.name} (${k.cls})` : k.name,
      [[`${k.cls} level`, k.level], [`${ABILITIES.find(([x]) => x === k.stat)[1]} modifier`, mods[k.stat]], [k.learned, k.plus || 0], k.name === 'Performance' ? U.part(b, d, used, 'music') : ['', 0], ...bonus]);
    return { key: st.key, name: st.name, sv: st.value, kind: k.kind || 'check', monsters: !!k.monsters, identify: !!k.identify, cls: k.cls };
  });

  d.attacks = ready ? attacks(b, d) : [];
  d.sections = ready ? F.sections(b, d) : [];
  d.ready = ready;
  return d;
}

export const KNIFE = 'Abyssal Knife';  // an Abyss Gazer's; any blade with a handle can become one
const SACRED = 'Staff of the Sacred Tree'; // a Druid's; any staff can become one for the price of an implement
export const isStaff = (g) => !!itemOf(g).modes?.some((m) => m.cat === 'Staves');

/** Every way the weapons in use can attack, with the finished numbers. */
function attacks(b, d) {
  const { mods, fx, cls, known, shield, armor } = d;
  const out = [];
  const changed = F.mainWeapons(b);
  const list = changed || [...F.worn(b, inUse(b)).filter((g) => itemOf(g).modes), ...F.grownWeapons(b)];
  // A feat can turn the shield in use into a weapon.
  const bash = known.map((k) => featById(k.id)).find((f) => f.bash);
  if (bash && shield && !changed) {
    const mode = { cat: 'Shields', stance: '1H', min: shield.min, acc: bash.bash.acc, power: shield.min || 0, crit: bash.bash.crit, extra: 0 };
    list.push({ uid: 'bash', eq: true, custom: { id: 'bash', name: `${bash.name}: ${shield.name}`, kind: 'weapon', src: bash.src, note: bash.risk === 'None' ? '' : `Risk: ${bash.risk}`, modes: [mode] } });
  }
  const families = new Set(list.map((g) => itemOf(g).family).filter(Boolean));
  // Bare hands (and tails) need no buying.
  const bare = cls.some((c) => c.bare);
  for (const item of changed ? [] : book().gear) {
    if (!item.natural) continue;
    const mine = item.family ? bare && !families.has(item.family) : (d.race?.weapons || []).includes(item.id);
    if (mine) list.push({ uid: item.id, id: item.id, eq: true });
  }
  for (const g of list) {
    const item = itemOf(g);
    item.modes.forEach((m, i) => {
      // A shield keeps the off hand busy, so two-handed grips are out.
      if (item.kind === 'weapon' && shield && /^2H(?!#)/.test(m.stance) && !item.natural && !docked(item, shield)) return;
      const cat = book().weaponCats.find((c) => c.name === m.cat) || { use: 'melee' };
      const min = m.min || 0;
      const options = cls.filter((c) => (c.uses?.includes(cat.use) || m.also?.includes(c.name))
        && (!c.onlyCat || (c.onlyCat === m.cat && !shield && (!armor || armor.grappler)))
        && (!c.light || (!shield && (!armor || armor.grappler)))
        && (!item.only || item.only === c.name || (item.only === 'Grappler' && c.light))
        && min <= (c.halfStr ? d.strength.half : d.strength.held));
      const best = [...options].sort((x, y) => y.level - x.level || (x.crit || 0) - (y.crit || 0));
      const c = options.find((x) => x.name === b.attackWith[g.uid]) || best[0] || null;
      const blocked = fx.some((e) => e.stat === 'noFamily' && e.family === item.family) ? "can't be used with something you wear" : item.natural ? '' : modeProblems(b, d, item, m);
      const forCat = (e) => (!e.cat || e.cat === m.cat) && (!e.pick || e.choice === m.cat)
        && (!e.melee || cat.use === 'melee') && (!e.thrown || cat.use === 'throw') && (e.hands !== 2 || /^2H(?!#)/.test(m.stance)) && (!e.phys || !cat.magicFrom);
      const acc = [[c ? `${c.name} level` : '', c?.level || 0], ['Dexterity modifier', c ? mods.dex : 0], [item.name, m.acc || 0], [g.plus?.name, g.plus?.acc || 0], c ? U.weaponPart(b, d, g) : ['', 0], ...total(fx, 'acc', forCat), ...total(fx, 'accFamily', (e) => e.family === item.family)];
      const shooter = cat.magicFrom && cls.find((x) => x.name === cat.magicFrom);
      const dmg = cat.magicFrom
        ? [[`${cat.magicFrom} Magic Power`, shooter ? d.magic.find((x) => x.cls === shooter.name).power : 0]]
        : [[c ? `${c.name} level` : '', c?.level || 0], ['Strength modifier', c && !m.noStr && !cat.noStr ? mods.str : 0]];
      dmg.push([item.name, m.extra || 0], [g.plus?.name, g.plus?.dmg || 0], ...total(fx, 'dmg', forCat));
      if (b.adj.acc) acc.push(['Your change', b.adj.acc]);
      if (b.adj.dmg) dmg.push(['Your change', b.adj.dmg]);
      const grip = m.stance?.includes('ᵴ') ? 'slash' : m.stance?.includes('ᵱ') ? 'pierce' : /R$/.test(m.stance) ? 'riding' : /^2H/.test(m.stance) ? '2H' : '1H';
      const tags = [];
      const sameGrip = item.modes.filter((x) => x.cat === m.cat && x.stance === m.stance).length > 1;
      if (item.modes.filter((x) => x.cat === m.cat).length > 1) tags.push(sameGrip ? `${grip === '1H' ? '1H, ' : ''}Power ${m.power}` : grip);
      if (cat.use === 'throw' && item.modes.some((x) => x.cat !== m.cat)) tags.push('thrown');
      out.push({
        key: `${g.uid}:${i}`, uid: g.uid, item, mode: m, cls: c?.name || '', options: options.map((x) => x.name),
        name: item.name + (tags.length ? ` (${tags.join(', ')})` : ''),
        acc: sum(acc), accParts: acc.filter(([, n]) => n), extra: sum(dmg), dmgParts: dmg.filter(([, n]) => n),
        power: m.power == null ? null : m.power + sum(total(fx, 'power', (e) => !e.family || e.family === item.family)),
        crit: m.crit, critDown: c?.crit === -1, magic: !!cat.magicFrom, type: U.typeNow(g), range: m.range || '',
        why: blocked || (c ? (cat.magicFrom && !shooter ? `needs ${cat.magicFrom} levels to fire` : '') : 'no class you have can attack with this'),
      });
    });
  }
  if (changed) return out;
  // Throwing with the mind counts as a thrown attack with its own number (swabyss.js).
  const forThrown = (m) => (e) => (!e.cat || e.cat === m.cat) && (!e.pick || e.choice === m.cat) && !e.melee && (e.hands !== 2 || /^2H/.test(m.stance));
  const numbers = (item, m, power, parts) => {
    const acc = [...(parts || [['Mental Power', power]]), [item.name, m.acc || 0], ...total(fx, 'acc', forThrown(m))].filter(([, n]) => n);
    const dmg = [['Mental Power', power], [item.name, m.extra || 0], ...total(fx, 'dmg', forThrown(m))].filter(([, n]) => n);
    return { acc: sum(acc), accParts: acc, extra: sum(dmg), dmgParts: dmg, power: m.power == null ? null : m.power + sum(total(fx, 'power', (e) => !e.family)) };
  };
  return [...out, ...A.spectral(b, d, { numbers, rank: (m, item) => rankAllowed(known, m, item) })];
}

// ---------- the Rolls screen ----------
/** An attack in the shape swordworld.js rolls with. */
export const asWeapon = (a) => ({
  id: `s-${a.key}`, name: a.name, power: a.power, crit: a.crit, extra: a.extra, acc: a.acc, fencer: a.critDown, magic: a.magic, ...(a.type ? { type: a.type } : {}), ...(a.item?.lowCrit ? { lowCrit: true } : {}), ...(a.hpCost ? { hpCost: a.hpCost } : {}),
});

/**
 * Fill the Rolls screen from the sheet. Entries made here have
 * `from: 'sheet'`. Ones you typed yourself are never touched, ones
 * you edited keep your numbers, and ones you deleted stay deleted.
 */
export function syncRolls(c, { reset = false } = {}) {
  const b = c.build;
  if (reset) b.hidden = [];
  const d = derive(b);
  const merge = (list, made) => {
    const old = new Map(list.filter((x) => x.from === 'sheet').map((x) => [x.id, x]));
    const kept = list.filter((x) => x.from !== 'sheet');
    const fresh = made.filter((x) => !b.hidden.includes(x.id)).map((x) => {
      const was = old.get(x.id);
      return !reset && was?.edited ? was : { ...x, from: 'sheet', ...(was?.lastPower ? { lastPower: was.lastPower } : {}) };
    });
    return [...fresh, ...kept];
  };
  const usable = (list) => list.filter((a) => !a.why || b.free).map(asWeapon);
  c.weapons = merge(c.weapons, [...usable(d.attacks), ...d.sections.flatMap((s) => usable(s.attacks).map((w) => ({ ...w, name: `${s.name}: ${w.name}` })))]);
  const checks = [
    { id: 's-eva', name: 'Evasion', sv: d.stats.eva.value, kind: 'check' },
    ...d.sections.map((s) => ({ id: `s-eva-${s.name}`, name: `Evasion: ${s.name}`, sv: s.eva, kind: 'check' })),
    { id: 's-fort', name: 'Fortitude', sv: d.stats.fort.value, kind: 'check' },
    { id: 's-will', name: 'Willpower', sv: d.stats.will.value, kind: 'check' },
    ...d.magic.map((m) => ({ id: `s-${m.key}`, name: `Cast ${m.magic}`, sv: m.cast, kind: 'contest' })),
    ...d.checks.map((k) => ({ id: `s-${k.key}`, name: k.name, sv: k.sv, kind: k.kind })),
  ];
  c.checks = merge(c.checks, checks);
  const mk = d.checks.find((k) => k.monsters) || d.checks.find((k) => k.identify);
  // Only Sages can find Weak Points; a Rider can still identify a monster.
  if (mk && (reset || !c.know || c.know.from === 'sheet')) c.know = { sv: mk.sv, sage: mk.monsters, from: 'sheet' };
}

/** Things worth fixing before calling the character finished. */
export function problems(b, d = derive(b)) {
  const out = [];
  if (!b.race) out.push(['race', 'Choose a race']);
  if (!b.bg) out.push(['background', 'Choose a background']);
  if (b.set == null) out.push(['scores', 'Roll and keep a set of ability scores']);
  for (const over of overspent(b)) out.push(['scores', over]);
  if (!d.level) out.push(['classes', 'Learn at least one class']);
  if (xp(b).left < 0) out.push(['classes', `${-xp(b).left} XP too much spent`]);
  for (const c of d.cls) if (d.race?.restricted?.includes(c.name)) out.push(['classes', `${d.race.name} can't learn ${c.name}`]);
  const grown = b.growth.reduce((n, x) => n + x, 0);
  const allowed = growthsAllowed(b);
  if (allowed !== grown) out.push(['scores', grown > allowed ? `${grown - allowed} more growth${grown - allowed > 1 ? 's' : ''} than earned` : `${allowed - grown} ability growth${allowed - grown > 1 ? 's' : ''} to roll`]);
  d.slots.forEach((s) => {
    if (!s.feat) out.push(['feats', `Choose a combat feat for level ${s.level}`]);
    else if (s.problems.length) out.push(['feats', `${featName(s.feat, s.choice.pick)} needs ${s.problems.join(', ')}`]);
  });
  if (d.bonus && !d.bonus.feat) out.push(['feats', `Choose the extra feat from ${d.bonus.cls}`]);
  else if (d.bonus?.problems.length) out.push(['feats', `${d.bonus.feat.name} needs ${d.bonus.problems.join(', ')}`]);
  for (const { s, needs } of S.learned(b, d.known)) if (needs.length) out.push(['feats', `${s.name} needs ${needs.join(', ')}`]);
  out.push(...AR.problems(b));
  for (const [e, why] of A.weaveProblems(b)) out.push(['feats', `${e.name} needs ${why}`]);
  if (d.race?.choose && !b.choice) out.push(['race', `${d.race.choose.name}: choose ${d.race.choose.options.join(' or ')}`]);
  if (d.race?.sword && !F.swordOf(b)) out.push(['gear', 'Choose the magic sword']);
  const lang = languages(b);
  if (d.race?.curse && A.rules() && !b.curse) out.push(['race', 'Roll or choose the Abyss Curse']);
  if (d.race?.askLanguage && !b.home) out.push(['feats', d.race.askLabel ? `Choose: ${d.race.askLabel.toLowerCase()}` : "Choose your parents' language"]);
  for (const g of b.gear) if (itemOf(g).mimic && !g.as) out.push(['gear', `${itemOf(g).name}: choose its form`]);
  for (const o of lang.open) { const n = o.count - o.picks.filter((p) => p?.name).length; if (n > 0) out.push(['feats', `${o.cls}: ${n} language${n > 1 ? 's' : ''} left to choose`]); }
  const m = money(b);
  if (m.left < 0) out.push(['gear', `${-m.left}G too much spent`]);
  if (m.repLeft < 0) out.push(['gear', `${m.repSpent} reputation spent, you have ${m.rep}`]);
  if (handsUsed(b) > 2) out.push(['gear', 'More than two hands in use']);
  for (const g of inUse(b)) for (const why of equipProblems(b, g, d)) out.push(['gear', `${itemOf(g).name}: ${why}`]);
  for (const c of d.cls) if (c.needs && !(c.needs === 'Magical Implement' && d.race?.implement?.includes(c.name)) && !b.gear.some((g) => itemOf(g).name.startsWith(c.needs.split(' (')[0]) || (c.needs === 'Magical Implement' && (g.implement || isStaff(g))) || (c.needs === SACRED && g.implement && isStaff(g)) || (c.needs === KNIFE && g.knife))) out.push(['gear', `${c.name} usually needs: ${c.needs}`, true]);
  return out;
}

/** Start building on a character (or on the untouched default one). */
export function startBuild(c) {
  c.build = newBuild();
  save('swPlay');
}
export const untouched = (c) => !c.build && !c.fails && !c.weapons.length && !c.checks.length;
export const builtPcs = () => (state.swPlay ? play().pcs.filter((c) => c.build?.done && !c.archived) : []);
