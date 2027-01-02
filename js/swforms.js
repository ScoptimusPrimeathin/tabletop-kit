// =============================================================
// swforms.js — Sword World Barbarous characters (v0.8.16)
// -------------------------------------------------------------
// Transformations, bodies with several sections, Infusions of the
// Heritor class, unique skills, and a Drake's magic sword. No screen
// code here, and no book text: it all comes from your private file.
//
//   Global   : state.sw.builder.barbarous = { values, innate, denudation,
//                history, eyes }
//                values[section][Heritor level] = [HP, MP, Defense]
//                innate[weapon] = item ids at rank B, A, S and SS
//              A race can have:
//                form   = { name, ability, actions, strip, full, always,
//                           main, parts: [section], fx }
//                         gear = armor and weapons change with the body,
//                         daily = [[level, times a day]]
//                states = things you switch on, such as flying. `from` is
//                         the level it starts at; an effect with `keep`
//                         raises the highest HP without healing
//                kinds  = what each option of `choose` adds to the race
//                choose, sword, skills, innate, places, cap, dodge
//              Library entries of kind 'infusion' (numbers in `fx`)
//              and 'unique' (one entry per skill, with `ranks`: mp, hp,
//              uses = times a day, fixed = damage, on = state it starts,
//              adv and until = first and last level it applies).
//   Campaign : on the character's sheet (pc.build)
//     choice   = what a race's `choose` was set to
//     now.form = transformed at the moment
//     now.on   = { state id: true }
//     now.parts = { section: { hurt, spent, out, off } }  (not the Main
//                Section, which uses the character's own HP and MP)
//     now.fell = [{ uid, eq, torn, kept }]  gear that dropped off
//     now.swap = [{ uid, eq }]  what was in use before a form with `gear`
//     now.uses = { skill id or 'form': times used today }
//     gear: `sword` marks the magic sword (with up, plus), `denuded`
//           armor that survives a transformation
//
// Page numbers are Barbarous Rage.
// =============================================================

import * as B from './swbuilder.js';
import * as L from './swlibrary.js';
import { now, part as removeGear } from './swplay.js';
import { rollCheck } from './swordworld.js';
import { uid } from './rng.js';
import { shown } from './swbooks.js';

const RANKS = ['B', 'A', 'S', 'SS'];
export const data = () => B.book()?.barbarous || null;
const race = (b) => B.raceOf(b);
export const heritor = (b) => b.classes.Heritor || 0;
const byLevel = (list, level) => (list || []).filter((x) => (x.level ?? x[0]) <= Math.max(1, level)).pop();
const add = (list, key) => list.reduce((n, x) => n + (x?.[key] || 0), 0);

// ---------- Infusions (p. 57–63) ----------
let memo = {};
/** What stands on the character's Infusion list: [{ e, pick }]. */
export function infusions(b) {
  const level = heritor(b);
  const text = level ? b.learned?.Heritor || '' : '';
  const key = [text, level, b.race, !!b.free].join('|');
  if (memo.key === key && memo.lib === L.library()) return memo.list;
  const list = [];
  for (const line of text.split('\n').map((x) => x.trim()).filter(Boolean)) {
    const e = L.byName('Heritor', line)?.of;
    if (e && e.lvl <= level && (b.free || !e.race || e.race === b.race)) list.push({ e, pick: e.fx.picks ? pickOf(e, line) : '' });
  }
  memo = { key, lib: L.library(), list };
  return list;
}
/** "Evil Eye Half MP/**" → what stands in for the stars on a line. */
const stem = (e) => e.name.replace(/\/?\*+$/, '');
const pickOf = (e, line) => (line.length > stem(e).length ? line.slice(line.lastIndexOf('/') + 1).trim() : '');
export const lineFor = (e, pick) => (pick ? `${stem(e)}/${pick}` : e.name);
const fxOf = (b, key) => infusions(b).map((x) => x.e.fx[key]).filter((x) => x != null);
const knows = (b, name, pick) => infusions(b).some((x) => x.e.name === name && (!pick || x.pick === pick));

/** Evil Eyes a Basilisk has: the first one, then those from Evil Eye Mutation. */
export const eyes = (b) => [...new Set(['Petrification', ...infusions(b).filter((x) => x.e.fx.picks === 'new' && x.pick).map((x) => x.pick)])];
/** What an Infusion that must be chosen for something can be chosen for. */
export function picksFor(b, e) {
  const p = e.fx.picks;
  if (p === 'new') return data().eyes.filter((x) => x !== 'Petrification');
  if (p === 'eyes') return eyes(b);
  if (p === 'half') return infusions(b).filter((x) => x.e.fx.picks === 'eyes' && x.e.name.includes('Half') && x.pick).map((x) => x.pick);
  return (p || []).filter((x) => !(race(b)?.id === 'basilisk' && x.startsWith('Water')));
}
/** What is still missing to learn an Infusion ('' = nothing). */
export function infusionBlock(b, e, pick = '') {
  if (b.free) return '';
  if (e.race && e.race !== b.race) return `Only for a ${B.raceById(e.race)?.name || e.race}`;
  const feats = B.resolveFeats(b).known;
  const missing = (e.needs || []).filter((n) => {
    if (infusions(b).some((x) => x.e.name === n && (!pick || !n.endsWith('**') || x.pick === pick))) return false;
    if (/\/[^*]+$/.test(n)) { const x = L.byName('Heritor', n)?.of; if (x?.fx.picks && knows(b, x.name, pickOf(x, n))) return false; }
    return !feats.some((k) => B.featById(k.id).name.replace(/\/\*\*$/, '') === n);
  });
  return missing.length ? `Needs ${missing.map((n) => n.replace('**', pick || '…')).join(' and ')}` : '';
}

// ---------- forms (p. 53–56) ----------
export const formOf = (b) => race(b)?.form || null;
export const inForm = (b) => { const f = formOf(b); return !!f && (!!f.always || !!b.now?.form); };
/** The body changed so much that armor and most gear came off. */
export const stripped = (b) => inForm(b) && !!formOf(b).strip;
const manyParts = (b) => inForm(b) && !!formOf(b).parts && !!data();
/** Sections besides the Main Section, or [] with a normal body. */
export function parts(b) {
  if (!manyParts(b)) return [];
  const list = formOf(b).parts;
  const eye = list.find((p) => p.name === 'Evil Eye');
  return eye && fxOf(b, 'eye2').length ? [...list, { ...eye, name: 'Evil Eye 2' }] : list;
}
const partNow = (b, name) => b.now?.parts?.[name] || {};
const values = (b, table) => data().values[table][Math.min(B.MAX_LEVEL, heritor(b))];
const others = (b, key) => add(fxOf(b, 'other'), key);
const byHand = (b, p, key) => b.adj[`part:${p.name}:${key}`] || 0; // see swhand.js
const partMax = (b, p) => values(b, p.table)[0] + others(b, 'hp') + byHand(b, p, 'hp');
const down = (b, name) => {
  const p = parts(b).find((x) => x.name === name);
  return !!p && (!!partNow(b, name).off || partMax(b, p) - (partNow(b, name).hurt || 0) <= 0);
};

/** The action it takes at this level. */
export const formAction = (b) => byLevel(formOf(b)?.actions, B.adventurerLevel(b))?.[1] || '';

const armorOn = (b) => b.gear.find((g) => g.eq && B.itemOf(g).kind === 'armor');
/** Why the character can't transform right now ('' = they can). */
export function formBlock(b) {
  const f = formOf(b);
  if (!f || f.always || b.now?.form) return 'Not possible';
  if (b.now?.dead || b.now?.out) return 'Not while unconscious';
  if (b.free) return '';
  if (formsLeft(b) === 0) return 'Used up for today. A new day starts under Rest.';
  if (f.sword && !b.gear.some((g) => g.sword)) return 'Needs the magic sword. Choose it under Gear.';
  if (f.uses && !b.gear.some((g) => g.id === f.uses)) return `Needs a ${B.itemOf({ id: f.uses }).name}. Add it to your gear first.`;
  const a = armorOn(b);
  if (f.strip && a && B.itemOf(a).cat === 'Metal Armor' && !a.denuded) return `Not in metal armor (${B.itemOf(a).name}) without Denudation`;
  return '';
}

// ---------- limits for each day ----------
export const usedToday = (b, id) => b.now?.uses?.[id] || 0;
const useUp = (b, id) => { const n = now(b); n.uses = { ...n.uses, [id]: usedToday(b, id) + 1 }; };
/** Transformations left today, or null when there is no limit. */
export function formsLeft(b) {
  const most = byLevel(formOf(b)?.daily, B.adventurerLevel(b))?.[1];
  return most ? Math.max(0, most - usedToday(b, 'form')) : null;
}
/** Uses of a unique skill left today, or null when there is no limit. */
export const usesLeft = (b, e, r) => (r.uses ? Math.max(0, r.uses - usedToday(b, e.id)) : null);
export function countUse(b, e, r) { if (r.uses) useUp(b, e.id); }

// ---------- changing the body ----------
const BATTLE = ['weapon', 'armor', 'shield'];
export const swapsGear = (b) => !!formOf(b)?.gear;
/** Change into the gear prepared for the form (g.giant). Without any, hands keep what they hold. */
function swapGear(b) {
  const n = now(b);
  const mine = b.gear.filter((g) => g.eq && BATTLE.includes(B.itemOf(g).kind));
  n.swap = mine.map((g) => ({ uid: g.uid, eq: g.eq }));
  const ready = b.gear.filter((g) => g.giant && BATTLE.includes(B.itemOf(g).kind));
  const hands = ready.some((g) => B.itemOf(g).kind !== 'armor');
  for (const g of mine) if (B.itemOf(g).kind === 'armor' || hands) g.eq = null;
  for (const g of ready) if (B.canHold(b, g)) g.eq = true;
}
/** Back into what was in use before. */
function swapBack(b) {
  const list = b.now.swap;
  if (!list) return;
  for (const g of b.gear) if (g.eq && BATTLE.includes(B.itemOf(g).kind)) g.eq = null;
  for (const x of list) { const g = b.gear.find((y) => y.uid === x.uid); if (g) g.eq = x.eq; }
  delete b.now.swap;
}

/** Weapons and shields the changed body can still hold. */
const heldGear = (b) => (formOf(b)?.parts?.some((p) => p.holds)
  ? b.gear.filter((g) => g.eq && ((B.itemOf(g).kind === 'weapon' && /^[12]H(?![#W])/.test(B.itemOf(g).modes[0]?.stance)) || B.itemOf(g).kind === 'shield')) : []);

export function transform(b) {
  if (formBlock(b)) return false;
  const f = formOf(b);
  const n = now(b);
  if (f.uses) { const g = b.gear.find((x) => x.id === f.uses); if (g) removeGear(b, g, 1, 'used'); }
  if (f.strip) {
    const held = heldGear(b);
    n.fell = b.gear.filter((g) => g.eq && g.eq !== 'Ear' && !held.includes(g)).map((g) => {
      const item = B.itemOf(g);
      return { uid: g.uid, eq: g.eq, ...(g.sword ? { kept: true } : {}), ...(item.kind === 'armor' && !g.denuded ? { torn: true } : {}) };
    });
    for (const x of n.fell) b.gear.find((g) => g.uid === x.uid).eq = null;
  }
  if (f.gear) swapGear(b);
  if (f.daily) useUp(b, 'form');
  if (f.full) { n.hurt = 0; n.spent = 0; }
  // Other sections start fresh, except those that were already out (p. 55).
  if (f.parts) n.parts = Object.fromEntries(Object.entries(n.parts || {}).filter(([, p]) => p.out || p.off));
  n.form = true;
  return true;
}
/** Back to the usual body. Damage to the Main Section stays (p. 54). */
export function revert(b) {
  const n = now(b);
  n.form = false;
  swapBack(b);
  const kept = (n.fell || []).filter((x) => x.kept);
  putOn(b, kept);
  n.fell = (n.fell || []).filter((x) => !x.kept);
}
function putOn(b, list) {
  for (const x of list) {
    const g = b.gear.find((y) => y.uid === x.uid);
    if (g && !g.eq && !(typeof x.eq === 'string' && b.gear.some((y) => y.eq === x.eq))) g.eq = x.eq;
  }
}
/** Gear lying on the ground: [{ g, torn }]. */
export const fallen = (b) => (b.now?.fell || []).filter((x) => !x.kept).map((x) => ({ g: b.gear.find((g) => g.uid === x.uid), torn: !!x.torn })).filter((x) => x.g && !x.g.eq);
/** Put it all back on. What was put on in the meantime stays. */
export function pickUp(b) { putOn(b, b.now?.fell || []); now(b).fell = []; }

/** Gear that still counts for the character's own numbers. */
export const worn = (b, used) => (stripped(b) ? used.filter((g) => g.eq === 'Ear') : used);

// ---------- things you switch on ----------
/** Flying, sunlight, an active Fire Shield: [{ …state, on, why }]. */
export function states(b) {
  return (race(b)?.states || []).filter((s) => (!s.choice || s.choice === b.choice) && (!s.from || s.from <= B.adventurerLevel(b))).map((s) => {
    const why = s.formOnly && !inForm(b) ? `only in ${formOf(b).name}` : manyParts(b) && s.lost?.some((p) => down(b, p)) ? `lost with the ${s.lost[0].replace(/ \d$/, '')}` : '';
    return { ...s, why, on: !!b.now?.on?.[s.id] && !why, fx: byLevel(s.at, B.adventurerLevel(b)).fx };
  });
}
/** Switch something on or off. States with the same `only` exclude each other. */
export function setState(b, id, on) {
  const n = now(b);
  const all = race(b)?.states || [];
  // An effect with `keep` raises the highest HP, but not what you have now.
  const more = () => states(b).filter((s) => s.on).flatMap((s) => s.fx).filter((e) => e.keep && e.stat === 'hp').reduce((x, e) => x + e.n, 0);
  const was = more();
  const only = all.find((s) => s.id === id)?.only;
  const off = on && only ? Object.fromEntries(all.filter((s) => s.only === only).map((s) => [s.id, false])) : {};
  n.on = { ...n.on, ...off, [id]: on };
  n.hurt = Math.max(0, (n.hurt || 0) + more() - was);
}

/** Effects on the character's own numbers (the Main Section): [[label, fx]]. */
export function extraFx(b) {
  const out = [];
  const many = manyParts(b);
  for (const s of states(b)) if (s.on && !(many && s.parts)) out.push([s.name, s.fx]);
  if (inForm(b) && formOf(b).fx) out.push([formOf(b).name, formOf(b).fx]);
  if (!many) return out;
  const main = fxOf(b, 'main');
  if (main.length) out.push(['Resilient Core', [{ stat: 'def', n: add(main, 'def') }, { stat: 'hp', n: add(main, 'hp') }]]);
  const titan = titanic(b);
  if (titan) out.push(['Titanic Physique', [{ stat: 'eva', n: titan }]]);
  return out;
}
const titanic = (b) => (stripped(b) && !down(b, 'Body') ? fxOf(b, 'titan')[0] || 0 : 0);

/** Defense of a transformed Main Section comes from the table, not from armor. */
export function mainDefense(b) {
  const f = formOf(b);
  return stripped(b) && data() && f.main.table ? [[`${f.main.name}, Heritor level ${heritor(b)}`, values(b, f.main.table)[2]]] : null;
}
/** May this class dodge for the Main Section because of the race? (p. 40) */
export function mayDodge(b, name) {
  const r = race(b)?.dodge;
  return !!r && r.class === name && (B.adventurerLevel(b) >= r.always || !down(b, r.part));
}

// ---------- innate weapons (p. 64) ----------
const innateRank = (b) => Math.max(0, ...fxOf(b, 'innate').map((r) => RANKS.indexOf(r)));
const innateId = (b, weapon) => data().innate[weapon][innateRank(b)];
/** The only weapon of a transformed Main Section, or null for the usual ones. */
export function mainWeapons(b) {
  if (!stripped(b) || !data()) return null;
  const sword = fxOf(b, 'swordBody').length && b.gear.find((g) => g.sword);
  const id = innateId(b, formOf(b).main.weapon);
  return [sword || { uid: id, id, eq: true }];
}
/** Weapons a race grows by itself, with their own bonuses. */
export function grownWeapons(b) {
  const w = byLevel(race(b)?.innate, B.adventurerLevel(b));
  if (!w) return [];
  // `ranks`: the weapon itself gets better with Weapon Proficiency A and S for Wrestling.
  const has = (rank) => B.resolveFeats(b).known.some((k) => k.id === `weapon-proficiency-${rank}` && k.pick === 'Wrestling');
  const id = w.ranks ? w.ranks[has('s') ? 2 : has('a') ? 1 : 0] : w.id;
  return [{ uid: id, id, eq: true, plus: { acc: w.acc, dmg: w.dmg, name: race(b).name } }];
}

// ---------- speech ----------
// Casting takes speech (Core Rulebook I p. 157). A Lykant in Beast Form only
// speaks Lycant, which is enough for magic in any language: Divine Magic (I
// p. 69) and Nature Magic (Monstrous Lore p. 16). The two herbivore kinds can't
// cast anything that needs speech (Arcane Relic p. 42-43). No other form of a
// playable race takes speech away.
const BEAST = 'beast';
const ANY_LANGUAGE = ['Priest', 'Druid'];
const beast = (b) => states(b).find((s) => s.id === BEAST && s.on) || null;
const anyLanguage = (s) => s.name === 'Beast Form';
const SAYS = (s) => (anyLanguage(s) ? `in ${s.name} only Lycant can be spoken, so only Divine and Nature Magic work` : `in ${s.name} no spell that needs speech can be cast`);
/** Why the present form keeps a class from casting, or ''. With `e`, the spell may say it needs no speech. */
export function speechBlock(b, cls, e = null) {
  const s = b?.done && beast(b);
  if (!s || (anyLanguage(s) && ANY_LANGUAGE.includes(cls))) return '';
  return /does not require vocalization/i.test(e?.text || '') ? '' : SAYS(s);
}
/** The same for all the magic someone has, as a sentence, or '' when nothing is lost. */
export function speechLine(b) {
  const lost = b?.done && beast(b) ? B.derive(b).magic.filter((m) => speechBlock(b, m.cls)) : [];
  if (!lost.length) return '';
  const why = SAYS(beast(b));
  return `${why[0].toUpperCase()}${why.slice(1)}. Not now: ${lost.map((m) => m.magic).join(', ')}.`;
}

/** Stratagems only reach those who share a language with the Tactician (Magus Arts p. 31). */
export const orderLine = (b) => (b?.done && b.classes.Tactician && beast(b) ? 'Your Stratagems only reach those who speak Lycant now.' : '');

// ---------- the other sections (p. 54–57) ----------
/**
 * Every section besides the main one, worked out from `d` (see derive).
 * They use the Heritor level, or make a straight roll without it.
 */
export function sections(b, d) {
  const level = heritor(b);
  const warrior = fxOf(b, 'warrior').length > 0;
  const bonus = { acc: others(b, 'acc'), eva: others(b, 'eva'), def: others(b, 'def') };
  const classes = (ok) => [...(level ? [{ name: 'Heritor', level }] : []), ...(warrior ? d.cls.filter((c) => c.kind === 'warrior' && ok(c)) : [])].sort((x, y) => y.level - x.level);
  const total = (list) => list.reduce((n, [, x]) => n + x, 0);
  const tidy = (list) => list.filter(([, n]) => n);
  return parts(b).map((p) => {
    const st = partNow(b, p.name);
    const [, bookMp, def] = values(b, p.table);
    const mp = Math.max(0, bookMp + byHand(b, p, 'mp'));
    const up = states(b).filter((s) => s.on && (!s.parts || s.parts.includes(p.name)));
    const given = (stat) => up.flatMap((s) => s.fx.filter((e) => e.stat === stat).map((e) => [s.name, e.n]));
    const held = p.holds ? heldGear(b) : [];
    const shield = held.map(B.itemOf).find((i) => i.kind === 'shield');
    const dodge = classes((c) => c.evade)[0];
    const eva = tidy([[dodge ? `${dodge.name} level` : '', dodge?.level || 0], ['Agility modifier', dodge ? d.mods.agi : 0], ['Infusions', bonus.eva],
      [p.name, p.eva || 0], ['Titanic Physique', p.table === 'Evil Eye' ? titanic(b) : 0], ...given('eva'), ...(shield ? [[shield.name, shield.eva || 0]] : []), ['Your change', byHand(b, p, 'eva')]]);
    const defs = tidy([[`${p.name}, Heritor level ${level}`, def], ['Infusions', bonus.def], ...given('def'), ...(shield ? [[shield.name, shield.def || 0]] : []), ['Your change', byHand(b, p, 'def')]]);
    const maxHp = partMax(b, p);
    const weapons = [...held.filter((g) => B.itemOf(g).kind === 'weapon'), ...(p.weapon ? [{ uid: innateId(b, p.weapon), id: innateId(b, p.weapon) }] : [])];
    const attacks = weapons.flatMap((g) => {
      const item = B.itemOf(g);
      return item.modes.map((m, i) => {
        if (shield && !item.natural && /^2H(?!#)/.test(m.stance)) return null;
        const cat = B.book().weaponCats.find((c) => c.name === m.cat) || { use: 'melee' };
        const c = classes((x) => x.uses?.includes(cat.use))[0];
        // Weapon Proficiency counts for innate weapons, and for held ones from a certain level (p. 12, 55).
        const skilled = item.natural || d.level >= (p.profAt || 99);
        const prof = skilled ? Math.max(0, ...d.fx.filter((e) => e.stat === 'dmg' && e.pick === true && e.choice === m.cat).map((e) => e.n)) : 0;
        const acc = tidy([[c ? `${c.name} level` : '', c?.level || 0], ['Dexterity modifier', c ? d.mods.dex : 0], [item.name, m.acc || 0], ['Infusions', bonus.acc], ...(cat.use === 'melee' ? given('acc') : [])]);
        const dmg = tidy([[c ? `${c.name} level` : '', c?.level || 0], ['Strength modifier', c && !m.noStr && !cat.noStr ? d.mods.str : 0], [item.name, m.extra || 0], ['Weapon Proficiency', prof], ...given('dmg')]);
        const why = item.natural ? '' : cat.magicFrom ? `needs ${cat.magicFrom} levels to fire`
          : (m.min || 0) > d.scores.str ? `Minimum Strength ${m.min}, yours is ${d.scores.str}`
            : B.rankAllowed(skilled ? d.known : [], m, item) ? '' : `rank ${m.rank} needs a proficiency feat${skilled ? '' : `, which this section shares from level ${p.profAt}`}`;
        const many = item.modes.length > 1 ? ` (${m.stance.replace(/[^\dHR]/g, '')})` : '';
        return { key: `part-${p.name}-${g.uid}-${i}`, item, mode: m, name: item.name + many, acc: total(acc), accParts: acc, extra: total(dmg), dmgParts: dmg, power: m.power, crit: m.crit, critDown: false, magic: false, range: m.range || '', why, options: [], uid: g.uid };
      }).filter(Boolean);
    });
    return {
      name: p.name, maxHp, hp: maxHp - (st.hurt || 0), maxMp: mp, mp: Math.max(0, mp - (st.spent || 0)), out: !!st.out, off: !!st.off,
      eva: total(eva), evaParts: eva, def: total(defs), defParts: defs, attacks,
    };
  });
}

/** Take damage. Only the section is lost, not the character (p. 55). */
export function hitPart(b, d, name, amount, physical) {
  const s = d.sections.find((x) => x.name === name);
  const dealt = Math.max(0, amount - (physical ? s.def : 0));
  const st = own(b, name);
  st.hurt = (st.hurt || 0) + dealt;
  if (s.hp - dealt <= 0) st.out = true;
  return { dealt, hp: s.hp - dealt, maxHp: s.maxHp };
}
function own(b, name) { const n = now(b); n.parts ??= {}; return (n.parts[name] ??= {}); }
/** So much HP or MP is missing now. */
export function setPart(b, name, kind, missing) { const st = own(b, name); st[kind === 'hp' ? 'hurt' : 'spent'] = missing; if (kind === 'hp' && missing >= partMax(b, parts(b).find((p) => p.name === name))) st.out = true; }
export function healPart(b, name, amount) { const st = own(b, name); if (!st.off) st.hurt = Math.max(0, (st.hurt || 0) - amount); }
export function spendPart(b, d, name, amount) {
  const s = d.sections.find((x) => x.name === name);
  if (!s || amount > s.mp) return false;
  own(b, name).spent = s.maxMp - s.mp + amount;
  return true;
}
export function gainPart(b, name, amount) { const st = own(b, name); st.spent = Math.max(0, (st.spent || 0) - amount); }
/** Wake a section, or restore a disabled one: at 1 HP if it had none. */
export function wakePart(b, d, name) {
  const s = d.sections.find((x) => x.name === name);
  const st = own(b, name);
  if (s.hp < 1) st.hurt = s.maxHp - 1;
  st.out = false; st.off = false;
}
/** Death Check of a section: the Main Section's Fortitude; failing disables it (p. 55). */
export function deathPart(c, name, bonus = 0) {
  const b = c.build;
  const d = B.derive(b);
  const s = d.sections.find((x) => x.name === name);
  const sv = d.stats.fort.value;
  const target = Math.max(0, -s.hp);
  const r = rollCheck(c, { sv, mod: bonus, target });
  if (r.auto === 'success') wakePart(b, d, name);
  else if (!r.success) own(b, name).off = true;
  return { ...r, sv, target };
}

// ---------- unique skills (p. 65–68) ----------
/** Skills the character has, with finished numbers: [{ e, ranks, payer, why }]. */
export function uniques(b, d = B.derive(b)) {
  const r = race(b);
  if (!L.library() || !r) return [];
  const chosen = r.choose ? [r.choose.skills[r.choose.options.indexOf(b.choice)]] : [];
  const ids = [...(r.skills || []), ...chosen, ...fxOf(b, 'skill')].filter(Boolean).map((x) => `uniq-${x}`);
  const mine = L.library().entries.filter((e) => e.kind === 'unique' && (ids.includes(e.id) || (e.eye && e.eye !== 'Petrification' && r.id === 'basilisk' && eyes(b).includes(e.eye))));
  const form = inForm(b);
  return mine.map((e) => {
    const eye2 = parts(b).some((p) => p.name === 'Evil Eye 2');
    const payer = !form ? '' : e.eye ? (eye2 && e.eye !== 'Petrification' ? 'Evil Eye 2' : 'Evil Eye') : parts(b).some((p) => p.name === e.part) ? e.part : '';
    const plus = e.eye ? (form ? add(fxOf(b, 'eyeSv').map((n) => ({ n })), 'n') : 0) : e.part === 'Scorpion' ? add(fxOf(b, 'tailSv').map((n) => ({ n })), 'n') : add(fxOf(b, 'sv').map((n) => ({ n })), 'n');
    const base = (x) => (x.cls ? b.classes[x.cls] || 0 : d.level) + d.mods[x.stat];
    const known = e.ranks.filter((x) => (x.inf ? knows(b, x.inf) : x.adv ? d.level >= x.adv && !(d.level > x.until)
      : e.eye && x.rank !== 'B' ? knows(b, `Enhanced Evil Eye ${x.rank}/**`, e.eye) : true));
    // An Evil Eye (and a skill marked `keepAll`) may be used at any rank you know; others are simply replaced by the better one.
    const ranks = (e.eye || e.keepAll ? known : known.slice(-1)).map((x) => ({
      ...x, sv: e.sv && !e.noRoll ? base(e.sv) + plus + (x.sv || 0) : null, extra: x.dmg ? base(x.dmg) : 0,
      ...(x.fixed ? { fixed: x.fixed === 'level' ? d.level : x.fixed } : {}), left: usesLeft(b, e, x),
      mp: knows(b, 'Evil Eye Free MP/**', e.eye) ? 0 : knows(b, 'Evil Eye Half MP/**', e.eye) && e.eye ? Math.ceil(x.mp / 2) : x.mp,
    }));
    const need = e.needsState && states(b).find((s) => s.id === e.needsState);
    const why = need && !need.on ? `Only in ${need.name}` : e.needsForm && !form ? `Only in ${formOf(b).name}` : payer && down(b, payer) ? `The ${payer} section is down` : '';
    return { e, ranks, payer, why };
  }).filter((x) => x.ranks.length);
}

// ---------- a Drake's magic sword (p. 16, 59, 69) ----------
const swordRank = (b) => Math.max(0, ...fxOf(b, 'sword').map((r) => RANKS.indexOf(r)));
/** Melee weapons the sword can be, best rank first. */
export function swordChoices(b) {
  const melee = new Set(B.book().weaponCats.filter((c) => c.use === 'melee').map((c) => c.name));
  const best = b.free ? 3 : swordRank(b);
  return B.book().gear.filter((g) => shown(g) && g.kind === 'weapon' && !g.natural && !g.rep && !g.school && !g.special && melee.has(g.modes?.[0]?.cat) && RANKS.indexOf(g.rank) <= best)
    .sort((x, y) => RANKS.indexOf(y.rank) - RANKS.indexOf(x.rank));
}
export const swordOf = (b) => b.gear.find((g) => g.sword) || null;
export const canReforge = (b) => knows(b, 'Magic Sword Reforged');
export function setSword(b, id) {
  const old = swordOf(b);
  if (!id) { b.gear = b.gear.filter((g) => g !== old); return; }
  if (old) old.id = id;
  else {
    const g = { uid: uid(), id, qty: 1, sword: true };
    b.gear.push(g);
    if (!stripped(b) && B.canHold(b, g)) g.eq = true;
  }
  tidySword(b);
}
/** Keep the sword's bonuses in step with the Infusions. */
export function tidySword(b) {
  const g = swordOf(b);
  if (!g) return;
  g.plus = knows(b, 'Magic Sword Reinforced') && B.gearById(g.id)?.rank !== 'SS' ? 1 : 0;
  g.up = canReforge(b) ? Math.min(5, Math.max(0, g.up || 0)) : 0;
}
/** The chosen weapon with the sword's own bonuses. */
export const swordItem = (item, g) => ({
  ...item, name: `Magic Sword (${item.name})`,
  modes: (item.modes || []).map((m) => ({ ...m, min: (m.min || 0) + (g.up || 0), power: m.power == null ? null : m.power + (g.up || 0), acc: (m.acc || 0) + (g.plus || 0), extra: (m.extra || 0) + (g.plus || 0) })),
});

/** What Denudation costs for this armor (p. 69). */
export const denudePrice = (item) => data()?.denudation[item.rank] || 0;
