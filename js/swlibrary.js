// =============================================================
// swlibrary.js — Sword World rules library (v0.8.17)
// -------------------------------------------------------------
// Everything you can look up: classes, races, spells, techniques,
// songs, evocations, stunts, feats and items. No screen code here,
// and no book text: it all comes from your private data file.
//
//   Global : state.sw.library = { version, entries, notes }
//     entry = { id, name, kind, cls, group?, lvl, mark?, sum, text,
//               src, rolls?, npc?, …fields shown by FACTS }
//       kind  = spell | technique | spellsong | finale | evocation | stunt
//               | infusion | unique (see swforms.js)
//               | aspect | stratagem | maneuver (see swfield.js)
//               | daemon (see swdaemon.js) | weaving (see swabyss.js)
//               | arcane (typed in by the player, see swarcane.js)
//               | mount (with table: one row per section at each level)
//       group = the god or fairy element ('Basic' = every caster of
//               the class), npc = only for Barbarous priests
//       rolls = [{ label?, power, crit, mp? }]
//       table = [[up to, n], …]  2d on this table + Magic Power, physical
//       gain  = [{ power, label }]  a Power roll without Magic Power
//       enh = materials that make a spell stronger (see swabyss.js)
//       banish, noRefund = what a spell does to a banishment
//     note  = { cls, title, text, src }
//   Races, classes, feats, items, schools and Secrets are read from state.sw.builder,
//   and work skills, townsfolk, traps and the world from state.sw.extras (see swextras.js, swtraps.js, swworld.js).
// =============================================================

import { state, save } from './state.js';
import * as B from './swbuilder.js';
import * as F from './swforms.js';
import * as S from './swschools.js';
import * as AR from './swarcane.js';
import * as Y from './swfairy.js';
import * as W from './swworld.js';
import { shown, on, bookOf } from './swbooks.js';

export const library = () => state.sw.library || null;

/** The sections of the library, in menu order. */
export const SECTIONS = [
  ['classes', 'Classes'], ['races', 'Races'], ['spells', 'Spells'], ['arcane', 'Arcane Magic'], ['techniques', 'Techniques'], ['songs', 'Songs'],
  ['evocations', 'Evocations'], ['stunts', 'Stunts'], ['infusions', 'Infusions'], ['aspects', 'Aspects'], ['tactics', 'Stratagems'], ['weavings', 'Essence Weaving'], ['daemons', 'Daemons'], ['uniques', 'Unique skills'], ['mounts', 'Mounts'], ['feats', 'Combat feats'], ['schools', 'Schools'], ['secrets', 'Secrets'], ['items', 'Items'], ['abyss', 'Abyss gear'], ['gods', 'Gods'], ['lore', 'History and peoples'], ['places', 'Regions and places'], ['figures', 'Famous people'], ['traps', 'Traps'], ['work', 'Work skills'], ['people', 'Townsfolk'],
];
/** The same sections in groups, for the buttons at the top. */
export const GROUPS = [
  ['characters', 'Characters', ['classes', 'races', 'feats', 'uniques', 'schools', 'secrets']],
  ['magic', 'Magic', ['spells', 'arcane', 'weavings', 'daemons']],
  ['skills', 'Skills', ['techniques', 'songs', 'evocations', 'stunts', 'infusions', 'aspects', 'tactics']],
  ['gear', 'Gear', ['items', 'abyss', 'mounts']],
  ['world', 'World', ['gods', 'lore', 'places', 'figures', 'traps', 'work', 'people']],
];
const KINDS = { spells: ['spell'], arcane: ['arcane'], techniques: ['technique'], songs: ['spellsong', 'finale'], evocations: ['evocation'], stunts: ['stunt'], infusions: ['infusion'], aspects: ['aspect'], tactics: ['stratagem', 'maneuver'], weavings: ['weaving'], daemons: ['daemon'], uniques: ['unique'], mounts: ['mount'] };
export const KIND_NAMES = { spell: 'Spell', arcane: 'Arcane Magic', technique: 'Technique', spellsong: 'Spellsong', finale: 'Finale', evocation: 'Evocation', stunt: 'Stunt', infusion: 'Infusion', aspect: 'Aspect', stratagem: 'Stratagem', maneuver: 'Maneuver', weaving: 'Essence Weaving', daemon: 'Daemon', unique: 'Unique skill', mount: 'Mount' };

/** Labels of an entry's fields, in the order they are shown. */
export const FACTS = [
  ['cost', 'Cost'], ['rankText', 'Type and rank'], ['edgeCost', 'Edge cost'], ['edgeGain', 'Edge gained'], ['cards', 'Cards'], ['rhythm', 'Rhythm cost'], ['sphere', 'Magisphere'], ['prer', 'Needs'], ['mounts', 'Mounts'], ['part', 'Applies to'], ['inHuman', 'In Human form'],
  ['tar', 'Target'], ['range', 'Range/Area'], ['dur', 'Duration'], ['res', 'Resistance'], ['type', 'Type'],
  ['sing', 'Singing'], ['pet', 'Pet'], ['cond', 'Condition'], ['base', 'Base Rhythm'], ['flourish', 'Flourish Value'], ['extra', 'Extra Rhythm'],
];

/** The three kinds of Rhythm (Core Rulebook II p. 101): the book's sign, and its name. esc() in ui.js shows arrows an iPad has. */
export const RHYTHM = [['⮭', 'Uplifting'], ['⮯', 'Calming'], ['♡', 'Enchanting']];
/** A fact in words: "⮯1" becomes "⮯1 Calming". */
export const factText = (key, v) => (['rhythm', 'cond', 'base', 'extra'].includes(key) ? String(v).replace(/([⮭⮯♡])(\d+)(?=(.?))/gu, (_, sign, n, more) => `${sign}${n} ${RHYTHM.find(([x]) => x === sign)[1]}${more ? ', ' : ''}`) : v);

/** Replace the library with the one in an import file. Returns the entry count, or 0. */
export function importLibrary(lib) {
  if (!Array.isArray(lib?.entries) || !lib.entries.length) return 0;
  if (!lib.entries.every((e) => e?.id && e.name && e.kind && e.cls)) return 0;
  state.sw.library = lib;
  save('sw');
  return lib.entries.length;
}

/** One searchable row per thing: { id, sec, name, cls, group, lvl, sum, src, of }. All of them: see listed() for what this campaign offers. */
let cache = null;
export function rows() {
  const lib = library(); const book = B.book(); const work = state.sw.extras?.work; const people = state.sw.extras?.people; const traps = state.sw.extras?.traps; const arcane = AR.spells(); const world = W.list();
  if (cache && cache.lib === lib && cache.book === book && cache.work === work && cache.people === people && cache.traps === traps && cache.arcane === arcane && cache.world === world) return cache.rows;
  const out = [];
  for (const [sec, kinds] of Object.entries(KINDS)) {
    for (const e of [...(lib?.entries || []), ...arcane]) if (kinds.includes(e.kind)) out.push({ ...pick(e), id: e.id, sec, of: e });
  }
  for (const f of book?.feats || []) {
    out.push({ id: `feat-${f.id}`, sec: 'feats', name: f.name, group: f.auto ? 'Learned automatically' : FEAT_KINDS[f.kind], sum: f.sum, src: f.src, text: f.text, of: f });
  }
  for (const g of book?.gear || []) {
    out.push({ id: `item-${g.id}`, sec: 'items', name: g.name, group: g.cat || g.group || g.modes?.[0]?.cat || ITEM_KINDS[g.kind], sum: '', src: g.src, text: [g.desc, g.note, ...(g.notes || []), g.detail].filter(Boolean).join('\n'), of: g });
  }
  const school = new Map((book?.schools || []).map((x) => [x.id, x]));
  for (const x of school.values()) out.push({ id: `school-${x.id}`, sec: 'schools', name: x.name, group: x.from ? `From ${x.from}` : 'Schools', sum: `${x.join[0].rep} reputation to join`, src: x.src, text: x.text, of: x });
  for (const x of book?.secrets || []) out.push({ id: `secret-${x.id}`, sec: 'secrets', name: x.name, group: school.get(x.school)?.name, sum: x.sum, src: x.src, text: [x.limit, x.text].filter(Boolean).join('\n'), of: x });
  const ab = book?.abyss;
  if (ab) {
    const add = (id, group, name, sum, text, src = ab.src) => out.push({ id: `abyss-${id}`, sec: 'abyss', name, group, sum, src, text, of: { text, src } });
    for (const e of ab.enh) add(e.id, e.skill ? 'Abyss Skills' : 'Enhancements', e.name, `${e.on.map((k) => ITEM_KINDS[k]).join(', ')}${e.when ? `. ${e.when}` : ''}`, e.text || '', e.src);
    for (const [t, list] of [['Curses', ab.curses], ['Additional curses', ab.curses2]]) for (const c of list) add(`${t}-${c.roll}`, t, c.name, `Roll ${c.roll[0]}–${c.roll[1]}, ${c.on === 'carried' ? 'when carried' : 'when equipped'}`, c.text);
    for (const r of ab.corruption.rows) add(`corruption-${r.roll}`, 'Abyss Corruption', `Corruption ${r.roll}`, '', r.text);
  }
  for (const w of work?.skills || []) out.push({ id: `work-${w.name}`, sec: 'work', name: w.name, group: w.more?.cat, sum: w.job === w.name ? '' : w.job, src: w.src, text: [w.text, ...(w.more?.checks || []).map((k) => k.name)].join('\n'), of: w });
  for (const p of people || []) out.push({ id: `person-${p.id}`, sec: 'people', name: p.name, group: p.race, sum: `${p.role}, "${p.nick}"`, src: p.src, text: [...p.look, ...p.work.map(([n]) => n), ...p.text].join('\n'), of: p });
  for (const t of traps?.list || []) out.push({ id: `trap-${t.id}`, sec: 'traps', name: t.name, group: t.place, sum: t.sum, src: t.src, text: [t.effect, t.deal].join('\n'), of: t });
  for (const e of world) out.push({ id: e.id, sec: e.sec, name: e.name, group: e.group, sum: e.epithet || e.sum, src: e.src, text: [e.epithet && e.sum, ...e.parts.map((p) => p.text.replace(/^(## |> )/gm, ''))].filter(Boolean).join('\n'), of: e });
  for (const r of out) r.find = fold([r.name, r.cls, r.group, r.sum, r.text, r.of.type].filter(Boolean).join(' '));
  cache = { lib, book, work, people, traps, arcane, world, rows: out };
  return out;
}
const pick = ({ name, cls, group, lvl, sum, src, text }) => ({ name, cls, group, lvl, sum, src, text });
const FEAT_KINDS = { passive: 'Always on', active: 'Declared', major: 'Major Action' };
const ITEM_KINDS = { weapon: 'Weapons', armor: 'Armor', shield: 'Shields', accessory: 'Accessories', item: 'Items', ammo: 'Ammunition' };

/** Lower case without accents or curly quotes, so "epee" finds "Épée". */
export const fold = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").toLowerCase();

/** The class of a row, when someone in this campaign has it although its book is off. */
const keptClasses = () => new Set((B.book()?.classes || []).filter((c) => !shown(c) && B.hasClass(c.name)).map((c) => c.name));
/**
 * The rows of the books that are on in this campaign (see swbooks.js).
 * A class or god someone already has brings its own spells along.
 */
export function listed(keep = null) {
  const mine = keptClasses();
  const gods = new Set((state.swPlay?.pcs || []).map((c) => godOf(c.build)).filter(Boolean));
  const book = (r) => (r.sec === 'arcane' ? 'crypts' : bookOf(r.src));
  return rows().filter((r) => (r.sec === 'arcane' ? on('crypts') : shown(r.of.src ? r.of : r)) || (r.sec === 'work' && r.of.more && on('raxia'))
    || (mine.has(r.cls) && book(r) === bookOf(B.classByName(r.cls).src)) || (r.cls === 'Priest' && gods.has(r.group)) || keep?.has(r.id));
}

/**
 * Find rows. Every word must appear somewhere; name matches come first.
 *   sec   section id, or '' for all
 *   max   highest level (rows without a level always pass)
 *   keep  ids to show even when their book is off
 *   can   a test each thing itself has to pass
 *   group a group name, or MINE with `god` for what a Priest of that god can use
 */
export function search({ q = '', sec = '', cls = '', group = '', god = '', min = null, max = null, keep = null, can = null } = {}) {
  const other = group === MINE ? otherGod(god) : null;
  const words = fold(q).split(/\s+/).filter(Boolean);
  const inName = (r) => { const n = fold(r.name); return words.every((w) => n.includes(w)); };
  const found = listed(keep).filter((r) => (!sec || r.sec === sec) && (!cls || r.cls === cls) && (!group || (other ? !other(r) : r.group === group))
    && (r.lvl == null || ((min == null || r.lvl >= min) && (max == null || r.lvl <= max)))
    && (!can || can(r.of)) && words.every((w) => r.find.includes(w)));
  const by = (r) => (words.length && !inName(r) ? 1 : 0);
  return found.sort((a, b) => by(a) - by(b) || (a.lvl ?? 99) - (b.lvl ?? 99));
}

/**
 * The god a character serves, as a group name, or ''. Faith is typed by
 * hand, so one matching name is enough: "Lyphos" finds "Divine Ancestor Lyphos".
 */
export function godOf(b) {
  const said = new Set(fold(b?.info?.god || '').split(/[^a-z]+/));
  const names = (g) => fold(g.replace(/^Barbarous: /, '').split(',')[0]).split(/[^a-z]+/).filter((w) => w && !['divine', 'ancestor', 'basic', 'cantrips'].includes(w));
  return groupsOf(rows(), 'spells', 'Priest').find((g) => names(g).some((w) => said.has(w))) || '';
}
/** Spells of other gods, which this Priest can't use. */
const otherGod = (god) => (r) => r.cls === 'Priest' && r.group !== god && !['Basic', 'Cantrips'].includes(r.group)
  && !(r.group === 'Barbarous: basic' && god.startsWith('Barbarous'));
export const MINE = 'mine';

/** The groups to filter a section by (gods, elements, item categories). */
const groupsOf = (list, sec, cls) => [...new Set(list.filter((r) => r.sec === sec && (!cls || r.cls === cls) && r.group).map((r) => r.group))];
export const groups = (sec, cls = '') => groupsOf(listed(), sec, cls);
/** Classes that have entries in a section. */
export const classesIn = (sec) => [...new Set(listed().filter((r) => r.sec === sec && r.cls).map((r) => r.cls))];

/** The sections this campaign has something for. */
export const sections = () => { const has = new Set(listed().map((r) => r.sec)); return SECTIONS.filter(([id]) => !['arcane', 'mounts', 'work', 'people', 'traps', 'infusions', 'aspects', 'tactics', 'weavings', 'daemons', 'uniques', 'schools', 'secrets', 'abyss', ...W.SECS].includes(id) || has.has(id)); };

/** Everything for a class, by section: [[sec, rows], …]. */
export const learnedBy = (cls) => Object.keys(KINDS).map((sec) => [sec, search({ sec, cls })]).filter(([, r]) => r.length);
export const notesFor = (cls) => (library()?.notes || []).filter((n) => n.cls === cls && (shown(n) || bookOf(n.src) === bookOf(B.classByName(cls)?.src)));

/** Feats that name a class: gained automatically, or usable by it only. */
export function featsFor(cls) {
  const from = bookOf(B.classByName(cls)?.src); // a class you can see shows its own book's feats
  const feats = (B.book()?.feats || []).filter((f) => shown(f) || (from && bookOf(f.src) === from));
  return {
    auto: feats.filter((f) => f.auto?.classes?.includes(cls)).sort((a, b) => a.auto.level - b.auto.level),
    only: feats.filter((f) => !f.auto && (f.req?.classes?.includes(cls) || String(f.use || '').includes(cls))),
  };
}

/** XP for each level of a class: [{ level, cost, total }]. */
export function xpTable(cls) {
  const c = B.classByName(cls);
  let total = 0;
  return (B.book().xp[c.track] || []).map((cost, i) => ({ level: i + 1, cost, total: total += cost }));
}

/** The entry with this name that a class can learn (for "learned" lists). */
export function byName(cls, name) {
  const find = (n) => (n ? rows().find((r) => r.cls === cls && plain(r.name) === n) || null : null);
  // "Natural Aspect/Fire" is the entry "Natural Aspect", learned for fire.
  return find(plain(name)) || (name.includes('/') ? find(plain(name.slice(0, name.lastIndexOf('/')))) : null);
}
const plain = (s) => fold(s).replace(/^\W*(finale:)?\s*/, '').replace(/[^a-z0-9]/g, '');

/** The timing marks before a name, kept from turning into emoji. */
export const mark = (e) => (e.mark || '').replace(/[⏩►]/g, '$&\uFE0E');

/** Plain MP cost of a spell, or null when it varies or costs more than MP. */
export const mpCost = (e) => { const m = /^MP(\d+)(?: \+ Mako Stone \d+ pts\.)?$/.exec(e.cost || ''); return m ? +m[1] : null; };

/** Why a spell can't be cast in this form or on this day, or ''. Its level is another matter, except for a Fairy Tamer. */
export const castBlock = (b, e) => (['spell', 'arcane'].includes(e.kind) && F.speechBlock(b, e.cls, e)) || Y.block(b, e);
/** Can this build cast the spell? Gods are left to you; a Fairy Tamer needs the right types today (swfairy.js), and a Lykant its voice (swforms.js). */
export function caster(b, e) {
  if (e.school && !S.knows(b || {}, e.id)) return null; // a school's own spell has to be learned
  if (e.kind !== 'spell' || !b?.done) return null;
  return B.derive(b).magic.find((m) => m.cls === e.cls && (m.cls === Y.CLS || m.level >= e.lvl) && !castBlock(b, e)) || null;
}
/** Bardic Power for a Finale: the same number as the Performance check (Core Rulebook II p. 100). */
export function bardic(b, e) {
  if (e.kind !== 'finale' || !b?.done || !(b.classes[e.cls] >= e.lvl)) return null;
  const sings = B.derive(b).checks.find((k) => k.name === 'Performance');
  return sings ? { power: sings.sv } : null;
}
