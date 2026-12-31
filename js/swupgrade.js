// =============================================================
// swupgrade.js — better weapons and armor, and personal equipment (v0.8.77)
// -------------------------------------------------------------
// The work a smith or the Institute of Magitechnology does on an item
// (Core Rulebook II p. 242-245, III p. 245-246), and equipment made for
// one person with Reputation (Core Rulebook II p. 112). Prices and
// numbers only, in this app's own words. No screen code here. Abyss
// Enhancements are in swabyss.js and come on top.
//
//   Campaign : on the character's sheet, or in the party bag
//     gear item .up  [{ id, fee, rep?, n?, type?, on?, used?, what?, by? }]
//         id    a key of KINDS, or 'own' = personal equipment
//         fee   what it cost (0 = the item came like that)
//         rep   Reputation it cost (personal equipment)
//         n     Custom-Forged: -3 to 3        type  Fairy Weapon: its type
//         on    this type is awake now        used  Bulletproof: uses gone
//         what  a key of PERSONAL             by    build.me of its owner
//     build.me   a name tag for `by`, made when it is first needed
// Older versions ignore all of it: the item is plain there.
// =============================================================

import { uid } from './rng.js';
import * as B from './swbuilder.js';
import * as X from './swextras.js';
import { post } from './swplay.js';

const RANKS = ['B', 'A', 'S', 'SS'];
export const TYPES = ['Earth', 'Water/Ice', 'Fire', 'Wind', 'Lightning'];
export const FORGE = 3;            // most steps up or down
export const USES = 6;             // of Bulletproof
const REPAIR = [250, 500, 1000];   // for one use. The books give none for SS
const SMITH_REP = 100;             // to know a Dark Dwarf Blacksmith

// price: by rank B, A, S, SS (null = not for that rank). on: the kinds of item.
export const KINDS = {
  forge: { name: 'Custom-Forged', on: ['weapon'], price: [300, 1000, 3000, 6000], time: '1 week', src: 'Core Rulebook II, p. 242',
    text: 'Raise or lower its Minimum Strength by up to 3. Its Power changes as much. The price is for each step. Not for guns.' },
  silver: { name: 'Silvered', on: ['weapon'], price: [1000, 2000, 4000, 6000], time: '', src: 'Core Rulebook II, p. 243',
    text: 'Hurts monsters that ordinary weapons can\'t, and is the weak point of some. Only when you buy it, never later.' },
  plus: { name: 'Magic Weapon +1', on: ['weapon'], price: [5000, 10000, 20000, null], time: '1 month', src: 'Core Rulebook II, p. 243',
    text: 'Accuracy +1 and Extra Damage +1. Not for a weapon that is magic already.' },
  fairy: { name: 'Fairy Weapon', on: ['weapon'], price: [1500, 3000, 6000, 9000], time: '1 month for each type', src: 'Core Rulebook II, p. 244',
    text: 'A password (Minor Action) gives its damage a type until you change or end it. The price is for each type. It counts as magic.' },
  ignis: { name: 'Ignidite', on: ['weapon'], price: [5000, 10000, 20000, 40000], time: '1 week', src: 'Core Rulebook III, p. 245',
    text: 'Power +5, or +10 for rank SS. It counts as magic. Never for sale ready-made: you have to know a Dark Dwarf Blacksmith.' },
  armor: { name: 'Magic Armor +1', on: ['armor'], price: [5000, 10000, 20000, null], time: '1 month', src: 'Core Rulebook II, p. 244',
    text: 'Defense +1. Not for armor that is magic already.' },
  bullet: { name: 'Bulletproof', on: ['armor'], price: [1500, 3000, 6000, 9000], time: '1 week', src: 'Core Rulebook II, p. 245',
    text: 'Against guns and Magic Arrows or Quarrels, its Defense lowers the damage. Six times, then it needs repair.' },
  mana: { name: 'Manatite', on: ['armor', 'shield'], price: [5000, 10000, 20000, 30000], time: '1 week', src: 'Core Rulebook III, p. 246',
    text: 'Defense +1, but Minimum Strength +3. For metal armor and shields.' },
};
// What a few items say about themselves in their books.
const NEVER = {
  eclair: ['fairy'], 'calvaria-shield': ['mana'],
  'iron-sand-fist': ['plus', 'fairy', 'ignis'], 'iron-sand-steel-fist': ['plus', 'fairy', 'ignis'], 'iron-sand-adamantine-fist': ['plus', 'fairy', 'ignis'],
};

// ---------- what is on an item ----------
export const list = (g) => g.up || [];
export const has = (g, id) => list(g).some((r) => r.id === id);
const one = (g, id) => list(g).find((r) => r.id === id);
export const fees = (g) => list(g).reduce((n, r) => n + (r.fee || 0), 0);
export const reps = (g) => list(g).reduce((n, r) => n + (r.rep || 0), 0);
/** What a record is called: "Fairy Weapon (Fire)". */
export function title(r) {
  if (r.id === 'own') return `Personal equipment: ${PERSONAL[r.what].gives}`;
  const { name } = KINDS[r.id];
  return r.id === 'forge' ? `${name} (Minimum Strength and Power ${r.n < 0 ? '−' : '+'}${Math.abs(r.n)})` : r.type ? `${name} (${r.type})` : name;
}
/** The type its damage has now, or ''. */
export const typeNow = (g) => list(g).find((r) => r.id === 'fairy' && r.on)?.type || '';
export const typesOf = (g) => list(g).filter((r) => r.id === 'fairy').map((r) => r.type);
export const wake = (g, type) => { for (const r of list(g)) if (r.id === 'fairy') { if (r.type === type) r.on = true; else delete r.on; } };

/** An item with this work done on it. */
export function upgraded(item, g) {
  if (!g.up?.length || item.missing) return item;
  const n = one(g, 'forge')?.n || 0;
  const power = n + (has(g, 'ignis') ? (item.rank === 'SS' ? 10 : 5) : 0);
  const plus = has(g, 'plus') ? 1 : 0;
  const mana = has(g, 'mana');
  const types = typesOf(g);
  const front = [has(g, 'silver') && 'Silvered', types.length && `Fairy (${types.join(', ')})`, has(g, 'ignis') && 'Ignidite', n && 'Custom-Forged', mana && 'Manatite', has(g, 'bullet') && 'Bulletproofed'];
  const out = { ...item, name: `${[...front.filter(Boolean), item.name].join(' ')}${plus || has(g, 'armor') ? ' +1' : ''}`,
    notes: [...(item.notes || []), ...list(g).map((r) => `${title(r)}. ${r.id === 'bullet' ? `${left(g)} of ${USES} uses left. ` : ''}${r.id === 'own' ? PERSONAL_SRC : KINDS[r.id].src}`)] };
  if (has(g, 'silver')) out.silvered = true;
  if (item.modes && item.kind === 'weapon') out.modes = item.modes.map((m) => ({ ...m, min: (m.min || 0) + n, power: m.power == null ? m.power : m.power + power, acc: (m.acc || 0) + plus, extra: (m.extra || 0) + plus }));
  if (mana) out.min = (item.min || 0) + 3;
  if (mana || has(g, 'armor')) out.def = (item.def || 0) + (mana ? 1 : 0) + (has(g, 'armor') ? 1 : 0);
  return out;
}

// ---------- what can still be done ----------
const guns = (item) => (item.modes || []).every((m) => m.power == null);
/** How far its Minimum Strength can go: [lowest, highest] step. It never drops below 1. */
export const forgeRange = (item) => [-Math.min(FORGE, Math.max(0, Math.min(...item.modes.map((m) => m.min || 0)) - 1)), FORGE];
/** Can any of this be done to an item? */
export const workable = (g) => { const i = B.itemOf(g); return !g.sword && !i.natural && !i.missing && ['weapon', 'armor', 'shield'].includes(i.kind); };
/** The kinds that make sense for an item at all. */
export const kindsFor = (g) => (workable(g) ? Object.keys(KINDS).filter((id) => {
  const i = B.itemOf(g);
  if (!KINDS[id].on.includes(i.kind) || NEVER[i.id]?.includes(id)) return false;
  if (['forge', 'ignis'].includes(id)) return !guns(i);
  return id !== 'mana' || i.kind === 'shield' || i.cat === 'Metal Armor';
}) : []);
/** Made magic by something, so that +1 comes too late. */
const magic = (g, item) => item.rank === 'SS' || item.special || g.abyss?.length || has(g, 'fairy') || has(g, 'ignis');
/**
 * Why this can't be done now ('' = it can). o: { buying: it is being bought,
 * came: the item was found like that }.
 */
export function block(b, g, id, o = {}) {
  const item = B.itemOf(g);
  if (id === 'fairy') { if (typesOf(g).length === TYPES.length) return 'It has every type'; } else if (has(g, id)) return 'Done already';
  if (id === 'silver') {
    if (item.silvered) return 'It is silvered already';
    if (!o.buying && !o.came) return 'Only when you buy the weapon';
  }
  if (id === 'ignis' && o.buying) return 'Never for sale ready-made. Have it done after buying';
  if (['plus', 'armor'].includes(id) && magic(g, item)) return `Rank SS and things that are magic already can't get it`;
  return '';
}
/** What one costs for this item, or null when the books give no price. */
export const priceOf = (item, id) => KINDS[id].price[RANKS.indexOf(item.rank)] ?? null;

// ---------- the Dark Dwarf Blacksmith (Core Rulebook III p. 127) ----------
const SMITH = 'dark-dwarf-smith';
/** Does this character know one? The one in Epic Treasury counts too. */
export const knowsSmith = (b) => [SMITH, 'azahar'].some((id) => X.tieStage(b, id) > 0);
export const smithRep = SMITH_REP;
export const meetSmith = (b) => post(b, { what: 'Acquaintance: Dark Dwarf Blacksmith', rep: -SMITH_REP, tie: SMITH, stage: 1 });

// ---------- personal equipment (Core Rulebook II p. 112) ----------
const PERSONAL_SRC = 'Core Rulebook II, p. 112';
const UP = 2;
// at: must be in use. score: this ability counts 2 higher for that one thing.
export const PERSONAL = {
  weapon: { rep: 50, at: true, score: 'dex', gives: 'Dexterity +2 for Accuracy with it' },
  shield: { rep: 50, at: true, score: 'agi', gives: 'Agility +2 for Evasion' },
  armor: { rep: 50, at: true, gives: 'Movement +2' },
  tools: { rep: 50, score: 'dex', gives: 'Dexterity +2 for Disable Device and Set Trap' },
  hp: { rep: 50, at: true, gives: 'Max HP +2' },
  mp: { rep: 50, at: true, gives: 'Max MP +2' },
  implement: { rep: 100, score: 'int', cls: ['Sorcerer', 'Conjurer'], gives: 'Intelligence +2 for Truespeech and Spiritualism Magic Power' },
  holy: { rep: 100, score: 'int', cls: ['Priest'], gives: 'Intelligence +2 for Divine Magic Power' },
  sphere: { rep: 100, score: 'int', cls: ['Artificer'], gives: 'Intelligence +2 for Magitech Magic Power' },
  gems: { rep: 100, score: 'int', cls: ['Fairy Tamer'], gives: 'Intelligence +2 for Fairy Magic Power' },
  music: { rep: 100, score: 'spi', gives: 'Spirit +2 for Bardic Power' },
};
/** What personal equipment this item could be. */
export function personalFor(g) {
  const i = B.itemOf(g);
  if (i.missing || i.natural) return [];
  const music = i.instrument || /^Musical Instrument/.test(i.name) || i.group === 'Special Instruments' ? ['music'] : [];
  if (i.kind === 'weapon') return ['weapon', ...(g.implement || B.isStaff(g) || g.sword ? ['implement'] : []), ...music];
  if (i.kind === 'shield' || i.kind === 'armor') return [i.kind, ...music];
  if (i.kind === 'accessory') return ['hp', 'mp'];
  if (/^Scout's Tools/.test(i.name)) return ['tools'];
  if (/^Magical Implement/.test(i.name)) return ['implement'];
  if (/Holy Symbol/.test(i.name)) return ['holy'];
  if (/^Magisphere/.test(i.name)) return ['sphere'];
  if (/^Gem Case/.test(i.name)) return ['gems'];
  return music;
}
/** Is this character the owner it was made for? */
export const owns = (b, g) => { const r = one(g, 'own'); return !!r && !!b.me && r.by === b.me; };
/** The personal thing of this kind that counts now, or undefined. used: what is worn and held. */
const mine = (b, what, used) => b.gear.find((g) => owns(b, g) && one(g, 'own').what === what
  && (!(PERSONAL[what].at || ['weapon', 'shield'].includes(B.itemOf(g).kind)) || used.includes(g)));
/** 2 more in an ability, as the change in its modifier: 0 or 1. */
const step = (d, key) => Math.floor((d.scores[key] + UP) / 6) - Math.floor(d.scores[key] / 6);
/** The part [label, n] it adds, for a kind or for a class's Magic Power. */
export function part(b, d, used, what) { const g = mine(b, what, used); return g ? [`Personal ${what === 'tools' ? 'tools' : 'equipment'}`, step(d, PERSONAL[what].score)] : ['', 0]; }
export function magicPart(b, d, used, cls) { const what = Object.keys(PERSONAL).find((k) => PERSONAL[k].cls?.includes(cls)); return what ? part(b, d, used, what) : ['', 0]; }
/** The same for one weapon in hand. */
export const weaponPart = (b, d, g) => (owns(b, g) && one(g, 'own').what === 'weapon' ? ['Personal weapon', step(d, 'dex')] : ['', 0]);
/** Effects on whole numbers, as [label, fx, key]. Two of a kind count once. */
export const extraFx = (b, used) => [['armor', 'move'], ['hp', 'hp'], ['mp', 'mp']]
  .filter(([what]) => mine(b, what, used)).map(([what, stat]) => ['Personal equipment', [{ stat, n: UP }], `own-${what}`]);

// ---------- the work ----------
/**
 * New records from what was picked: { forge: n, silver, plus, ignis, armor,
 * bullet, mana: true, fairy: [types], own: kind }. +1 is always done first.
 */
export function records(b, item, pick, free = false) {
  const cost = (id, n = 1) => (free ? 0 : (priceOf(item, id) || 0) * n);
  const out = [];
  for (const id of Object.keys(KINDS)) {
    if (id === 'forge') { if (pick.forge) out.push({ id, n: pick.forge, fee: cost(id, Math.abs(pick.forge)) }); }
    else if (id === 'fairy') for (const type of pick.fairy || []) out.push({ id, type, fee: cost(id) });
    else if (pick[id]) out.push({ id, fee: cost(id) });
  }
  if (pick.own) out.push({ id: 'own', what: pick.own, fee: 0, rep: PERSONAL[pick.own].rep, by: (b.me ??= uid()) });
  return out;
}
/** Do it to one of the stack. */
export function apply(b, g, recs) {
  if (!recs.length) return;
  if (g.qty > 1) B.splitOff(b, g);
  g.up = [...list(g), ...recs];
}
/** Take one back, with its money and Reputation. */
export function undo(g, i) { g.up = list(g).filter((_, k) => k !== i); if (!g.up.length) delete g.up; }

// ---------- Bulletproof ----------
export const left = (g) => (has(g, 'bullet') ? USES - (one(g, 'bullet').used || 0) : 0);
/** The armor in use that can still stop a bullet, or null. */
export const vest = (b) => b?.gear.find((g) => g.eq && left(g) > 0) || null;
export const wear = (g) => { const r = one(g, 'bullet'); r.used = (r.used || 0) + 1; };
export const repairPrice = (g) => REPAIR[RANKS.indexOf(B.itemOf(g).rank)] ?? null;
/** Give one use back. The price adds to what was spent, not to what the armor is worth. */
export function repair(b, g) {
  const r = one(g, 'bullet'); const cost = repairPrice(g);
  if (!r?.used || cost == null) return false;
  post(b, { what: `Repaired ${B.itemOf(g).name}`, g: -cost });
  r.used -= 1; if (!r.used) delete r.used;
  return true;
}

// ---------- Undo in a fight ----------
/** Uses gone and types awake: [[uid, used, type]]. */
export const state = (b) => (b?.gear || []).filter((g) => g.up).map((g) => [g.uid, one(g, 'bullet')?.used || 0, typeNow(g)]);
export function setState(b, was) {
  for (const [id, used, type] of was || []) {
    const g = b.gear.find((x) => x.uid === id); if (!g) continue;
    wake(g, type);
    const r = one(g, 'bullet');
    if (r) { if (used) r.used = used; else delete r.used; }
  }
}
