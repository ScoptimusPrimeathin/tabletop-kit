// =============================================================
// swstory.js — Sword World 2.5 story creation (v0.8.9, second book v0.8.16)
// -------------------------------------------------------------
// Rolls a character's life and turns it into a finished sheet, at
// level 2 or level 4. No screen code, and no book text: the tables
// come from your private file (the Character Building Book).
//
//   Global   : state.sw.story = { types, env, child, juv, adol,
//                happen, events, why, learn, sets, packs, extra,
//                four, creeds, pride, bonds, names, gods, deeds, … }
//              state.sw.story2 = the same kind of tables from a second book
//                (Outlaw Profile). It holds only what differs, plus:
//                addRaces    = new races for the first book's types
//                whyVagrant, singleTypes, and `mains` on a type whose
//                main class is a choice
//   Campaign : on a character's sheet, pc.build.story = the choices
//                described in newStory() below
//              state.swPlay.grace = true when the roleplay bonus is
//                used, and pc.grace = { spent, armed } for each character
//
// The story is a draft: nothing on the sheet changes until make()
// builds a fresh sheet from it. You can come back and make it again.
//
// A row of a table has r: [from, to], the dice results it covers.
// Page numbers are the Character Building Book, or Outlaw Profile (OP).
// =============================================================

import { state, save } from './state.js';
import { rollDie } from './rng.js';
import * as B from './swbuilder.js';
import { on, shown } from './swbooks.js';

let memo = {};
/** Both books: `one` lists every type and race, `two` is the second book with the first filling its gaps. */
function books() {
  const a = state.sw.story || null;
  const b = (a && state.sw.story2) || null;
  if (memo.a === a && memo.b === b && memo.one) return memo;
  if (!b) return (memo = { a, b, one: a, two: null });
  const types = [...a.types.map((t) => ({ ...t, races: [...t.races, ...(b.addRaces?.[t.id] || [])] })), ...b.types];
  memo = { a, b, one: { ...a, types, names: b.names }, two: { ...a, ...b, types } };
  return memo;
}
const bookOf = (s) => books().one?.types.find((t) => t.id === s.type)?.book;
/** The tables of the book a story's type comes from. */
export const tables = (s) => (s && books().two && bookOf(s) ? books().two : books().one);
/** The same for home and childhood: races only the second book has use its tables. */
const place = (s) => (books().two && s.race && !books().one.env[s.race] ? books().two : tables(s));
/** Is story creation on in this campaign? Either book will do. */
export const offered = () => !!tables() && (on('character') || (!!books().two && on('outlaw')));
/** Can this class be learned here? */
const hasClass = (name) => !B.classByName(name) || shown(B.classByName(name));
/** The types of the books that are on, without those that need a class from a book that is off. */
export const allTypes = () => tables().types.filter((t) => on(t.book ? 'outlaw' : 'character') && (t.mains || [t.primary]).some((m) => hasClass(m[0])) && (!t.sub || t.sub.options.some(hasClass)));
/** The races of a type that are on, and the one already chosen. */
export const racesOf = (s) => typeOf(s).races.filter((r) => r.race === s.race || !B.raceById(r.race) || shown(B.raceById(r.race)));

/** Import the story parts of a private data file. Returns how many types they held. */
export function importStory(s, second = null) {
  const need = ['types', 'adol', 'sets', 'packs', 'happen'];
  if (!s || !need.every((k) => Array.isArray(s[k]) && s[k].length)) return 0;
  if (!s.env || !s.child || !s.juv || !s.events || !s.why?.rows || !s.four) return 0;
  state.sw.story = s;
  const fits = second && ['types', 'adol', 'sets', 'packs', 'extra', 'names'].every((k) => Array.isArray(second[k])) && second.env && second.child && second.juv;
  if (fits) state.sw.story2 = second; else delete state.sw.story2;
  save('sw');
  return s.types.length + (fits ? second.types.length : 0);
}

export const CATEGORIES = [['warrior', 'Warrior'], ['spy', 'Spy'], ['support', 'Remote Support'], ['magic', 'Magic Warrior']];
export const START_AGE = [15, 50];  // suggested, in human years (p. 65)
const MAX_CLASSES = 3;              // main, sub and support class (p. 64)

export const newStory = () => ({
  level: 2,       // 2 or 4
  type: '',       // id of a type
  race: '',
  magic: '',      // the wizard class of a Magic Warrior, Magic Sworder or Spellpuncher
  main: '',       // the main class, when the type leaves a choice ('' = the usual one)
  vagrant: false, // outside the Adventurer's Guild: other feats, another reason
  long: false,    // Meria: the long-lived kind
  coef: 2,        // Nightmare: how slowly they age, 1 to 3
  life: {},       // adol.alt = 'vagrant' or 'swap' when another feat was taken
                  // { env, more, origin, child, h1, juv, h2, adol, why } → see roll()
  later: [],      // third and later happenings
  growth: [0, 0, 0, 0, 0, 0],
  pattern: null, support: '', feat: null, // level 4 only
  set: null, packs: {}, extra: null,      // gear: numbers in tables().sets, packs and extra
  deeds: null,    // level 4: adventures so far, one row number per column
});

// ---------- looking things up ----------
export function typeOf(s) {
  const t = tables().types.find((x) => x.id === s.type) || null;
  if (!t?.mains) return t;
  const open = t.mains.filter((m) => m[0] === s.main || hasClass(m[0]));
  const main = s.main || t.prefer?.[s.race]; // the book prefers one for some races
  const [name, lv, left] = open.find((m) => m[0] === main) || open[0] || t.mains[0];
  return { ...t, mains: open.length ? open : t.mains, primary: [name, lv], xp: left };
}
/** Main classes to choose from, or [] when the type has just one. */
export const mainOptions = (s) => (typeOf(s)?.mains || []).map((m) => m[0]);
/** How tables refer to this character: "dragoon", and "dragoon:Fencer" for each class. */
const tags = (s) => [s.type, ...classesOf(s).classes.map(([n]) => `${s.type}:${n}`)];
export const raceRow = (s) => typeOf(s)?.races.find((r) => r.race === s.race) || null;
/** Wizard classes this type and race can take as their second class. */
export function magicOptions(s) {
  const options = (typeOf(s)?.sub?.options || []).filter((c) => c === s.magic || hasClass(c));
  const no = B.raceById(s.race)?.restricted || [];
  return options.length > 1 ? options.filter((c) => !no.includes(c)) : [];
}

export function pickType(s, id) {
  if (s.type === id) return;
  const before = place(s);
  s.type = id; s.main = '';
  if (!raceRow(s)) s.race = '';
  if (!magicOptions(s).includes(s.magic)) s.magic = '';
  forget(s, [...(place(s) === before && s.race ? [] : ['env', 'more', 'origin']), 'child', 'juv', 'adol']);
}
export function pickRace(s, id) {
  if (s.race === id) return;
  s.race = id;
  if (!magicOptions(s).includes(s.magic)) s.magic = '';
  forget(s, ['env', 'more', 'origin', 'child', 'juv', 'adol']);
}
/** Changing one answer clears the ones that depended on it. */
export function forget(s, keys) {
  for (const k of keys) delete s.life[k];
  fitAdol(s);
  if (keys.includes('juv')) s.later = s.later.map((h) => (h.go === 'juvenile' ? { ...h, row: null, learned: null } : h));
  Object.assign(s, { pattern: null, support: '', set: null, packs: {}, extra: null });
}

// ---------- dice ----------
export const d6 = () => rollDie(6);
export const d66 = () => d6() * 10 + d6();
const twoD = () => d6() + d6();
export const dieOf = (rows) => (rows[rows.length - 1].r[1] > 6 ? 66 : 6);
export const rollOn = (rows) => { const n = dieOf(rows) === 66 ? d66() : d6(); return rows.findIndex((x) => n >= x.r[0] && n <= x.r[1]); };
/** Roll until the result is allowed, as the book asks. -1 = nothing is. */
function rollAllowed(rows, ok) {
  if (!rows.some(ok)) return -1;
  for (;;) { const i = rollOn(rows); if (ok(rows[i])) return i; }
}

// ---------- the tables of a character's life ----------
export const homes = (s) => place(s).env[s.race]?.rows || [];
export const childTable = (s) => place(s).child[s.race]?.[typeOf(s)?.cat] || null;
export const childOk = (s, row) => { const mine = tags(s); return !row.no?.some((x) => mine.includes(x)); };
export const childRow = (s) => childTable(s)?.rows[s.life.child] || null;
export const envRow = (s) => homes(s)[s.life.env] || null;

/** The extra table that goes with a race's childhood home, when it applies (p. 76, 81, 82). */
export function moreTable(s) {
  const t = place(s).env[s.race];
  if (!t?.more) return null;
  // Human nobles are sent to it by their row. Nightmares use it if they were locked away.
  if (s.race === 'human') return new RegExp(`“${t.more.name.split(' ')[0]}`).test(envRow(s)?.text || '') ? t.more : null;
  return envRow(s) ? t.more : null;
}
/** A Nightmare's parents: "(Origin: 1-3: Human, 4: Elf)" → [{ r, name }] (p. 81). */
export function origins(s) {
  const m = /\(Origin: ([^)]*)\)/.exec(envRow(s)?.text || '');
  if (!m) return [];
  return m[1].split(', ').map((x) => {
    const p = /^(?:(\d)(?:-(\d))?: )?(.+)$/.exec(x);
    return { r: [+(p[1] || 1), +(p[2] || p[1] || 6)], name: p[3] };
  });
}

/** The home table can also decide what kind of a race someone is, such as a Weakling's parents (OP p. 71). */
export const kindOf = (s) => envRow(s)?.origin || '';
export const kinds = (s) => [...new Set(homes(s).map((r) => r.origin).filter(Boolean))];
/** Choose the kind, then roll its second column. */
export function rollKind(s, kind) {
  const n = d66();
  s.life.env = homes(s).findIndex((r) => r.origin === kind && n >= r.or[0] && n <= r.or[1]);
  settle(s);
}
/** What the race adds to each ability score, in the usual order. */
export const raceBonus = (s) => { const fx = B.raceOf({ race: s.race, choice: kindOf(s) })?.fx || []; return B.ABILITIES.map(([k]) => fx.filter((e) => e.stat === k).reduce((n, e) => n + e.n, 0)); };

/** The classes known before growing up, and the XP left over. */
function start(s) {
  const t = typeOf(s);
  const classes = [[...t.primary]];
  if (t.sub) classes.push([t.sub.options.length > 1 ? s.magic : t.sub.options[0], t.sub.lvl]);
  return { classes, left: t.xp };
}
/** Main, sub and support class at level 2, as [name, level], in that order. */
export function classesOf(s) {
  if (!typeOf(s)) return { classes: [], left: 0 };
  const now = start(s);
  for (const x of youths(s)) if (x.learned) { now.classes.push([x.row.cls, 1]); now.left -= x.row.xp; }
  return now;
}
export const juvTable = (s) => tables(s).juv[typeOf(s)?.cat === 'support' ? 'support' : 'warrior'];
/** Magic Warriors, and most types of the second book, have no time for anything else (p. 104, OP p. 96–97). */
export function singleMinded(s) {
  const t = tables(s);
  if (!bookOf(s)) return s.type === 'magic-warrior' ? t.single : null;
  return t[t.singleTypes?.[s.type]] || null;
}

/** Every youth experience in order, with whether it brought its class. */
export function youths(s) {
  const t = typeOf(s);
  if (!t) return [];
  const rows = juvTable(s).rows;
  const { classes, left } = start(s);
  const known = classes.map(([n]) => n);
  let xp = left;
  const list = [s.life.juv, ...s.later.filter((h) => h.go === 'juvenile')].filter((x) => x && x.row != null);
  return list.map((at) => {
    const row = rows[at.row];
    const learned = known.length < MAX_CLASSES && row.xp <= xp && !known.includes(row.cls);
    if (learned) { known.push(row.cls); xp -= row.xp; }
    return { at, row, learned };
  });
}
/** May this youth experience be taken? (p. 104: reroll known classes and barred races or types) */
export function juvOk(s, row, at) {
  const others = start(s).classes.map(([n]) => n).concat(youths(s).filter((y) => y.at !== at && y.learned).map((y) => y.row.cls));
  return !others.includes(row.cls) && !(row.not || []).some((x) => x === s.race || x === s.type)
    && !B.raceById(s.race)?.restricted?.includes(row.cls);
}
/** What a new class brings: a technique, song, stunt or evocation (p. 105). */
export const learnTable = (cls) => tables().learn[cls] || null;

/** The table that gives the first combat feat (p. 106–109). */
export function adolTable(s) {
  const lean = childRow(s)?.lean;
  const mine = tags(s);
  const list = tables(s).adol;
  const any = list.filter((t) => t.types.some((x) => mine.includes(x)));
  return any.find((t) => !t.leans.length || t.leans.includes(lean))
    // Gaps in the book: a Spellpuncher's durable childhood, and a Beastmaster without one of the classes it names.
    || any[0] || list.find((t) => t.types.some((x) => x.startsWith(`${s.type}:`))) || null;
}
/** Another class can mean another table. Then the old result no longer counts. */
export function fitAdol(s) {
  const a = s.life.adol;
  if (a?.from != null && a.from !== tables(s).adol.indexOf(adolTable(s))) delete s.life.adol;
}
export const takeAdol = (s, row) => { s.life.adol = { row, pick: '', from: tables(s).adol.indexOf(adolTable(s)) }; noDouble(s); };
/** The feats a result offers: [{ alt, feat, pick }]. Vagrants may take the other one (OP p. 98–101). */
export function adolFeats(s) {
  const row = s.life.adol && adolTable(s)?.rows[s.life.adol.row];
  if (!row) return [];
  const out = [{ alt: '', feat: row.feat, pick: row.pick || '' }];
  if (row.vagrant && s.vagrant) out.push({ alt: 'vagrant', feat: row.vagrant, pick: '' });
  if (row.swap && classesOf(s).classes.some(([n]) => n === row.swap.cls)) out.push({ alt: 'swap', feat: row.swap.feat, pick: '' });
  return out;
}
/** The one taken, or null. */
export const adolFeat = (s) => { const all = adolFeats(s); return all.find((x) => x.alt === (s.life.adol.alt || '')) || all[0] || null; };
export const whyTable = (s) => (s.vagrant && books().two?.whyVagrant) || tables(s).why;
export const canBeVagrant = () => !!books().two?.whyVagrant && on('outlaw');

// ---------- rolling a life ----------
/** Roll a happening: which table, then what happened. */
function happening(n) {
  const row = tables().happen[Math.min(n, 3) - 1].rows;
  const h = { n, age: twoD(), kind: rollOn(row) };
  h.go = row[h.kind].go || '';
  return fillEvent(h);
}
/** Fill in the second roll of a happening whose table is known. */
export function fillEvent(h) {
  h.row = null; h.sub = null;
  if (h.go && h.go !== 'juvenile') {
    const rows = tables().events[h.go].rows;
    h.row = rollOn(rows);
    h.sub = rows[h.row].sub ? rollOn(rows[h.row].sub) : null;
  }
  return h;
}

/** Roll one part of a life. Later parts that hang on it are cleared. */
export function roll(s, key) {
  const l = s.life;
  if (key === 'env') { l.env = rollOn(homes(s)); settle(s); }
  else if (key === 'more') l.more = rollOn(moreTable(s).rows);
  else if (key === 'origin') l.origin = rollOn(origins(s));
  else if (key === 'child') { l.child = rollAllowed(childTable(s).rows, (r) => childOk(s, r)); afterChild(s); }
  else if (key === 'h1') l.h1 = happening(1);
  else if (key === 'h2') l.h2 = happening(2);
  else if (key === 'juv') l.juv = rollYouth(s, l.juv);
  else if (key === 'adol') takeAdol(s, rollOn(adolTable(s).rows));
  else if (key === 'why') l.why = { row: rollOn(whyTable(s).rows), age: twoD() };
}
/** The level 3 feat can't be the one from coming of age. */
export const sameFeat = (s, id, pick) => { const [first] = s.life.adol ? knownFeats(s) : []; return !!first && first.id === id && (!B.featById(id).pick || (!!pick && first.pick === pick)); };
export function noDouble(s) { if (s.feat && sameFeat(s, s.feat.id, s.feat.pick)) s.feat = null; }

/** After a new childhood home: drop or refill what belongs to it. */
export function settle(s) {
  delete s.life.more; delete s.life.origin;
  // A Nightmare is not always locked away, so that table waits for you.
  if (moreTable(s) && s.race !== 'nightmare') roll(s, 'more');
  if (origins(s).length) roll(s, 'origin');
}
/** The childhood sets the scores and the lean, so the feat and gear start over. */
export function afterChild(s) { forget(s, ['adol']); s.growth = [0, 0, 0, 0, 0, 0]; }

export function rollYouth(s, old) {
  const at = { row: null, learn: null };
  const rows = juvTable(s).rows;
  at.row = rollAllowed(rows, (r) => juvOk(s, r, old));
  if (at.row < 0) return null;
  const learn = learnTable(rows[at.row].cls);
  if (learn) at.learn = rollOn(learn.rows);
  return at;
}
/** Another happening before setting out (p. 65). */
export function addLater(s) {
  const h = happening(s.later.length + 3);
  s.later.push(h);
  if (h.go === 'juvenile') Object.assign(h, rollYouth(s, h) || { row: null });
  fitAdol(s);
}
export function rerollLater(s, i) {
  const h = happening(i + 3);
  s.later[i] = h;
  if (h.go === 'juvenile') Object.assign(h, rollYouth(s, h) || { row: null });
}

/** What still has to be rolled or chosen, in order. */
export function blanks(s) {
  if (!s.type || !s.race || (magicOptions(s).length && !s.magic)) return [];
  const keys = ['env', 'child', 'h1', ...(singleMinded(s) ? [] : ['juv']), 'h2', 'adol', 'why'];
  return keys.filter((k) => s.life[k] == null);
}
/** Roll everything that is still open. */
export function rollRest(s) {
  for (const k of blanks(s)) roll(s, k);
  if (s.level === 4 && !growthOk(s)) autoGrowth(s);
}
/** A whole new life for the same type and race. */
export function rollLife(s) {
  s.life = {}; s.later = []; s.deeds = null;
  forget(s, []);
  s.growth = [0, 0, 0, 0, 0, 0];
  rollRest(s);
}

// ---------- age ----------
/**
 * Ages at each happening, in years (p. 64–65).
 * The first 2d is never multiplied, except for short-lived Meria. The
 * second is once adulthood is reached; every later one always is.
 * Runefolk live their first two happenings in months.
 */
export function ages(s) {
  const { life } = books().two || tables();
  const [adult, coef] = life[s.race === 'meria' && s.long ? 'meriaLong' : s.race] || [15, 1];
  const c = coef ?? s.coef ?? 2;
  const out = {};
  let age = 0;
  const month = s.race === 'runefolk' ? 1 / 12 : 1;
  const short = s.race === 'meria' && !s.long;
  if (s.life.h1) { age = s.life.h1.age * month * (short ? c : 1); out.h1 = age; }
  if (s.life.h2) { age += s.life.h2.age * month * (month === 1 && (short || age >= adult) ? c : 1); out.h2 = age; }
  out.later = s.later.map((h) => { age += h.age * c; return age; });
  if (s.life.why) { age += s.life.why.age * c; out.why = age; }
  out.now = age;
  out.human = age / c;  // roughly, to compare with the suggested 15 to 50
  return out;
}
export const ageText = (years) => (years < 2 ? `${Math.max(1, Math.round(years * 12))} months` : `${Math.floor(years)}`);

// ---------- level 4 (p. 72–74) ----------
const track = (cls) => B.classByName(cls)?.track;
/** Class patterns that fit the main and second class: [{ i, lv, left }]. */
export function patterns(s) {
  const [main, sub] = classesOf(s).classes;
  if (!main || !sub) return [];
  return tables(s).four.patterns.map((p, i) => ({ ...p, i })).filter((p) => p.main === track(main[0]) && p.sub === track(sub[0]));
}
/** Third classes you can start at level 4, unless youth already gave one. */
export function supportOptions(s) {
  const { classes } = classesOf(s);
  if (classes[2]) return [classes[2][0]];
  const no = B.raceById(s.race)?.restricted || [];
  return tables(s).four.support.filter((c) => !classes.some(([n]) => n === c) && !no.includes(c));
}
/** The two feats the book suggests for this type at level 3. */
export const suggestedFeats = (s) => { const f = tables(s).four.feats; return f[tags(s).reverse().find((x) => f[x])] || []; };
/** Five points: five scores +1, or one +2 and three +1. */
export function growthOk(s) {
  const g = [...s.growth].sort((a, b) => b - a).join('');
  return g === '111110' || g === '211100';
}
/** Five scores +1, leaving out the lowest one. */
export function autoGrowth(s) {
  const base = raceRow(s)?.base; const ab = childRow(s)?.ab; const more = raceBonus(s);
  if (!base || !ab) return;
  const score = ab.map((x, i) => x + base[B.ABILITIES[i][2]] + more[i]);
  const low = score.indexOf(Math.min(...score));
  s.growth = score.map((_, i) => (i === low ? 0 : 1));
}

// ---------- gear (p. 66, 112–119) ----------
/** Final Strength decides which sets can be used. */
const strength = (s) => (raceRow(s)?.base[1] || 0) + (childRow(s)?.ab[2] || 0) + (s.level === 4 ? s.growth[2] : 0) + raceBonus(s)[2];
const knownFeats = (s) => [adolFeat(s) && { id: adolFeat(s).feat, pick: s.life.adol.pick || adolFeat(s).pick }, s.level === 4 && s.feat].filter(Boolean);
export function gearSets(s) {
  const str = strength(s); const feats = knownFeats(s);
  const mine = tags(s);
  return tables(s).sets.map((x, i) => ({ ...x, i }))
    .filter((x) => x.lvl === s.level && x.types.some((y) => mine.includes(y)) && x.min <= str && [].concat(x.needs || []).every((n) => feats.some((f) => f.id === n.id && f.pick === n.pick)))
    .sort((a, b) => b.min - a.min);
}
/** Item packs for the classes learned. */
export function gearPacks(s) {
  const names = finalClasses(s).map(([n]) => n);
  return tables(s).packs.map((x, i) => ({ ...x, i })).filter((x) => x.lvl === s.level && names.includes(x.cls) && x.items.length);
}
/** Ammunition comes as arrows or quarrels: true when a pack is for another weapon. */
export function wrongAmmo(s, pack) {
  if (pack.cls !== 'Marksman') return false;
  const cats = (tables(s).sets[s.set]?.items || []).flatMap((x) => (itemFor(x)?.modes || []).map((m) => m.cat));
  const want = cats.includes('Crossbows') ? 'quarrel' : cats.includes('Bows') ? 'arrow-1' : '';
  return !want || !pack.items.some((x) => x.id.startsWith(want));
}
export const packOn = (s, pack) => s.packs[pack.i] ?? !wrongAmmo(s, pack);
export const extraPacks = (s) => (s.level === 4 ? tables(s).extra.map((x, i) => ({ ...x, i })).filter((x) => x.types.includes(s.type)) : []);

const itemFor = (x) => (x.custom ? { ...x.custom, custom: true } : B.book().gear.find((g) => g.id === x.id));
export const itemNames = (list) => list.map((x) => `${itemFor(x)?.name || x.id}${x.q > 1 ? ` ×${x.q}` : ''}`);
export const priceOf = (list) => list.reduce((n, x) => n + (x.paid ?? itemFor(x)?.price ?? 0) * x.q, 0);

/** Buy a list of things and put on what can be worn. */
function buyAll(b, list) {
  for (const x of list) {
    const item = itemFor(x);
    if (!item || item.natural) continue; // Throws and the like need no buying
    const had = b.gear.length;
    const g = B.buy(b, item);
    g.qty = (b.gear.length > had ? 0 : (g.qty || 1) - 1) + x.q;
    if (x.paid != null) g.paid = x.paid;
    if (g.eq || !['item', 'accessory'].includes(item.kind)) continue;
    const taken = b.gear.map((y) => y.eq).filter((y) => typeof y === 'string');
    const slot = B.slotsFor(b, item).find((y) => !taken.includes(y) && y !== 'Held' && y !== 'Worn');
    if (slot) B.wear(b, g, slot);
  }
}

// ---------- turning the story into a sheet ----------
/** Main, sub and support class at the level asked for. */
export function finalClasses(s) {
  const { classes } = classesOf(s);
  if (s.level !== 4) return classes;
  const p = tables(s).four.patterns[s.pattern];
  if (!p) return classes;
  const third = classes[2]?.[0] || s.support;
  const out = classes.slice(0, 2).map(([n], i) => [n, p.lv[i]]);
  if (third) out.push([third, p.lv[2] || classes[2]?.[1] || 0]);
  return out.filter(([, l]) => l > 0);
}

/** Reasons the story can't become a sheet yet: [text]. */
export function missing(s) {
  if (!s.type) return ['Choose a type'];
  if (!s.race) return ['Choose a race'];
  const out = [];
  if (magicOptions(s).length && !s.magic) out.push('Choose a wizard class');
  if (kinds(s).length && !kindOf(s)) out.push('Roll or choose a childhood home: it decides the parents');
  if (childRow(s) == null) out.push('Roll or choose a childhood: it sets the ability scores');
  if (s.level === 4) {
    if (!growthOk(s)) out.push('Divide the five ability growths');
    if (!tables(s).four.patterns[s.pattern]) out.push(patterns(s).length ? 'Choose a class pattern' : 'Roll a youth: level 4 needs a second class');
    else if (tables(s).four.patterns[s.pattern].lv[2] && !classesOf(s).classes[2] && !s.support) out.push('Choose a support class');
  }
  return out;
}

/** Fill a list up to `count` in the book's recommended order. */
function fill(list, order, count) {
  for (const x of order) if (list.length < count && !list.some((y) => (y.name ?? y) === (x.name ?? x) && y.mode === x.mode)) list.push(x);
  return list.slice(0, Math.max(count, 0));
}

const SACRED = 'staff-of-the-sacred-tree';

/** Build a fresh sheet from a story. Assumes missing(s) is empty. */
export function make(s, old = null) {
  const t = typeOf(s); const r = raceRow(s); const l = s.life; const from = tables(s);
  const b = B.newBuild();
  b.story = s;
  b.info = { ...(old?.info || {}) };
  b.free = !!old?.free;
  b.race = s.race;
  if (kindOf(s)) b.choice = kindOf(s);
  if (s.vagrant) b.vagrant = true;
  // The background's starting class has to be one the character has.
  const names = finalClasses(s).map(([n]) => n);
  const bg = B.raceById(s.race).backgrounds[r.i];
  const has = (c) => c.every((n) => names.includes(n));
  const opt = Math.max(0, bg.classes.findIndex((c) => (has(r.classes) ? String(c) === String(r.classes) : has(c))));
  b.bg = { i: r.i, name: bg.name, opt, base: [...r.base], xp: r.bxp, classes: [...(has(r.classes) ? r.classes : bg.classes[opt])] };
  b.sets = [[...childRow(s).ab]]; b.set = 0;
  if (s.level === 4) { b.high = from.four.high; b.growth = [...s.growth]; }
  for (const [name, lv] of finalClasses(s)) b.classes[name] = lv;

  // Feats: coming of age, then the one from level 3.
  const adol = adolFeat(s);
  if (adol) b.feats[0] = B.chosen(b, adol.feat, l.adol.pick || adol.pick || '');
  if (s.level === 4 && s.feat) { b.feats[0] ??= null; b.feats[1] = B.chosen(b, s.feat.id, s.feat.pick || ''); }

  // Techniques, songs, stunts and evocations: what was rolled first,
  // then the book's recommended order. All of it can be changed later.
  const d = B.derive(b);
  const got = youths(s).filter((y) => y.learned && y.at.learn != null);
  for (const c of d.cls) {
    if (!c.learn) continue;
    const list = [...(t.learned?.[c.name] || []), ...got.filter((y) => y.row.cls === c.name).map((y) => learnTable(c.name).rows[y.at.learn].name)];
    fill(list, (learnTable(c.name)?.rows || []).map((x) => x.name), B.learnCount(c.name, d));
    b.learned = { ...b.learned, [c.name]: list.join('\n') };
  }
  // Languages: the type's own (p. 57), then the recommended order for Sages (p. 104).
  const count = (cls) => B.languages(b).open.find((o) => o.cls === cls)?.count || 0;
  if (s.type === 'minstrel') b.langs.Bard = [{ name: 'Barbaric', mode: 's' }, { name: 'Drakish', mode: 's' }];
  if (b.classes.Sage) {
    const speaks = B.languages(b).list;
    const order = tables().speak.order.map(([name, mode]) => ({ name, mode })).filter((x) => !speaks.some((y) => y.name === x.name && (x.mode === 'w' ? y.write : y.speak)));
    b.langs.Sage = fill([], order, count('Sage'));
  }
  const parent = origins(s)[l.origin]?.name;
  if (parent) b.home = { Human: 'Regional Dialect', Elf: 'Elven', Dwarf: 'Dwarven', Lildraken: 'Dragonic' }[parent] || '';

  // Gear. A weapon can double as the magical implement for the same 100G (p. 113).
  buyAll(b, from.sets[s.set]?.items || []);
  const staff = b.gear.some((g) => B.itemOf(g).modes?.some((m) => m.cat === 'Staves'));
  for (const p of gearPacks(s).filter((x) => packOn(s, x))) {
    const done = staff || b.gear.some((g) => g.implement || g.id === 'magical-implement');
    const weapon = b.gear.find((g) => B.itemOf(g).kind === 'weapon');
    const wand = p.items.some((x) => x.id === 'magical-implement');
    if (wand && !done && weapon) weapon.implement = true;
    // Any staff can become the Staff of the Sacred Tree for that price too (OP p. 105).
    const own = p.items.some((x) => x.id === SACRED) && b.gear.find(B.isStaff);
    if (own) own.implement = true;
    buyAll(b, p.items.filter((x) => (x.id !== 'magical-implement' || (!done && !weapon)) && (x.id !== SACRED || !own)));
  }
  if (s.extra != null) buyAll(b, from.extra[s.extra]?.items || []);

  const a = ages(s);
  if (l.why) b.info.age = ageText(a.now);
  b.info.story = tell(s);
  return b;
}

/** A row's text without pointers to other tables, which the app follows by itself. */
export const tidy = (text) => String(text || '').replace(/\s*Go to the “[^”]*” table\.?/g, '').replace(/\s*\(Origin: [^)]*\)/, '').trim();

/** A happening in words: "Lost your family (Parents)". */
export function eventText(h) {
  if (!h) return '';
  if (!h.go) return tables().happen[Math.min(h.n, 3) - 1].rows[h.kind]?.name || 'None in particular';
  if (h.go === 'juvenile') return '';
  const row = tables().events[h.go].rows[h.row];
  return `${row?.name || ''}${row?.sub?.[h.sub] ? ` (${row.sub[h.sub].name})` : ''}`;
}

/** The whole life as text, for the Story box and the Obsidian copy. */
export function tell(s) {
  const t = tables(s); const l = s.life; const a = ages(s);
  const out = [];
  const add = (title, text) => { if (text) out.push(`${title}: ${text}`); };
  const named = (row) => (row ? `${row.name}. ${tidy(row.text)}`.trim() : '');
  const youth = youths(s);
  const youthText = (y) => (y ? `${named(y.row)}${y.learned ? ` (Learned ${y.row.cls})` : ''}` : '');
  add('Childhood home', named(envRow(s)));
  const more = moreTable(s);
  if (more && l.more != null) add(more.name, named(more.rows[l.more]));
  if (origins(s)[l.origin]) add('Parents', origins(s)[l.origin].name);
  add('Parents', kindOf(s));
  add('Childhood', named(childRow(s)));
  if (l.h1) add(`Age ${ageText(a.h1)}`, eventText(l.h1));
  if (singleMinded(s) && l.child != null) add('Youth', named(singleMinded(s))); else add('Youth', youthText(youth.find((y) => y.at === l.juv)));
  if (l.h2) add(`Age ${ageText(a.h2)}`, eventText(l.h2));
  if (l.adol && adolTable(s)) add('Coming of age', named(adolTable(s).rows[l.adol.row]));
  s.later.forEach((h, i) => add(`Age ${ageText(a.later[i])}`, h.go === 'juvenile' ? youthText(youth.find((y) => y.at === h)) : eventText(h)));
  if (l.why) add(`${s.vagrant ? 'Became a Vagrant' : 'Set out'} at ${ageText(a.why)}`, whyTable(s).rows[l.why.row].name);
  if (s.level === 4 && s.deeds) t.deeds.cols.forEach((c, i) => add(c, t.deeds.rows[s.deeds[i]].v[i]));
  return out.join('\n\n');
}
export const rollDeeds = (s) => { s.deeds = tables().deeds.cols.map(() => rollOn(tables().deeds.rows)); };

// ---------- personality and names, for any character (p. 68–69, 120) ----------
/** One creed, taken or denied. */
export function rollCreed() {
  const rows = tables().creeds.rows;
  return `${rows[rollOn(rows)].name}: ${d6() > 3 ? 'Take' : 'Deny'}`;
}
const lower = (s) => s[0].toLowerCase() + s.slice(1);
/**
 * Creeds as sentences: "Justice (Peace, Love): Take" → "Lives by justice (or peace, or love)."
 * Sheets from before v0.8.25 have the first form. Anything else is left as it is.
 */
export function creedText(text) {
  if (!/:\s*(Take|Deny)\b/i.test(text || '')) return text || '';
  return String(text || '').split(/;\s*|\n/).map((c) => {
    const m = c.trim().match(/^([^:(]+?)\s*(?:\(([^)]*)\))?\s*:\s*(Take|Deny)\.?$/i);
    if (!m) return c.trim();
    const or = m[2] ? ` (${m[2].split(/,\s*/).map((x) => `or ${lower(x)}`).join(', ')})` : '';
    return `${/take/i.test(m[3]) ? 'Lives by' : 'Rejects'} ${lower(m[1])}${or}.`;
  }).reduce((out, c) => (out ? `${out}${/[.!?]$/.test(out) ? ' ' : '; '}${c}` : c), '');
}
export function rollPersonality() {
  const a = rollCreed();
  let b = rollCreed();
  while (b.split(':')[0] === a.split(':')[0]) b = rollCreed();
  return { creed: creedText(`${a}; ${b}`), pride: rollName('pride') };
}
/** A plain result from one of the simple tables: pride, bonds, gods. */
export const rollName = (key) => { const rows = tables()[key].rows; return rows[rollOn(rows)].name; };
/** Names that suit a race. kind: 'm' | 'f' | 's' (surname) */
export function randomName(race, kind) {
  const list = tables().names.find((n) => n.races.includes(race) && n[kind]) || tables().names[0];
  return list[kind][(d6() - 1) * 6 + d6() - 1];
}

/** Names other Barbarous give, with their meaning: "Bogo (That One)" (OP p. 107). Null when a race has none. */
export function givenName(race) {
  const list = tables().names.find((n) => n.races.includes(race) && n.any);
  const i = list ? Math.floor(((d6() - 1) * 6 + d6() - 1) / 3) + (d6() > 3 ? 12 : 0) : 0;
  return list ? { name: list.any[i], mean: list.mean[i] } : null;
}

// ---------- the roleplay bonus, "Sword's Grace" (p. 70–71) ----------
export const GRACE_OWN = 4;
export const GRACE_OTHER = 2;
export const graceOn = () => !!state.swPlay?.grace;
export const graceReady = (c) => graceOn() && !c.grace?.spent;
export function setGrace(c, change) { c.grace = { ...(c.grace || {}), ...change }; save('swPlay'); }
