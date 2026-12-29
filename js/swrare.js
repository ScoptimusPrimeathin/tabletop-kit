// =============================================================
// swrare.js — Rare and Legendary enemies in Sword World (v0.8.58)
// -------------------------------------------------------------
// Now and then an enemy turns out to be Rare or Legendary: tougher,
// with traits of its own, and worth more. A house rule. Only the extra
// HP, MP and resistance are the book's boss rule, Sword Shards (Core
// Rulebook I p. 384-385), as many as Raxia Life gives a boss. No screen
// code here; the numbers are used in swfight.js.
//
//   Campaign : state.swPlay.rare = { on }. Missing = never used. The general
//              switch and the chances for a fight are in foes.js; before
//              v0.8.60 the chances were here too.
//     In a fight:
//     tokens[].rare  { tier: 'rare' | 'legendary', title, traits: [ids],
//                    skill: { name, text, act, from } (borrowed) | null,
//                    had: Sword Shards before, gave: Sword Shards added }
//                    the same on every section of the monster
//     rareRoll       the d100 of this fight, rolled once
//     rareDone       { [group]: { stood, burst } } traits used up
// =============================================================

import { state, save, emit } from './state.js';
import { rollDie, pick, shuffle } from './rng.js';
import { randomName } from './names.js';
import * as SW from './swordworld.js';
import * as M from './swmonsters.js';
import * as Q from './swquest.js';
import * as F from './swfight.js';
import * as E from './foes.js';
import * as TU from './tune.js';
import { moodOf } from './swtactics.js';
import { EPITHETS } from './data/foes.js';

export const TIERS = {
  rare: { name: 'Rare', icon: '⭐', traits: 1, times: 1, acc: 1, dmg: 1, eva: 0, xp: 2, rolls: 1, loot: 1 },
  legendary: { name: 'Legendary', icon: '🌟', traits: 1, times: 2, acc: 2, dmg: 2, eva: 1, xp: 3, rolls: 2, loot: 2 },
};
export const TRAITS = {
  burning: { name: 'Burning', text: 'Its normal attack does 1d extra magic damage, which ignores Defense.' },
  thick: { name: 'Thick-skinned', text: '+2 Defense.' },
  nimble: { name: 'Nimble', text: '+1 Evasion.' },
  warded: { name: 'Warded', text: 'Takes 3 less magic damage.' },
  regenerating: { name: 'Regenerating', text: 'Heals HP equal to its level at the start of its turn.' },
  bloodthirsty: { name: 'Bloodthirsty', text: 'Heals half the damage its normal attack does.' },
  frenzied: { name: 'Frenzied', text: '+2 damage while it is below half its HP.' },
  swift: { name: 'Swift', text: 'One more normal attack each turn, and −2 Accuracy on all of them.' },
  venomous: { name: 'Venomous', text: 'Whoever its normal attack hurts makes a Fortitude check, or takes poison damage equal to half its level for 3 rounds.' },
  commanding: { name: 'Commanding', text: 'Its allies get +1 Accuracy and don\'t run while it stands.' },
  volatile: { name: 'Volatile', text: 'When it dies, everyone in its area takes 2d magic damage, or half with a Fortitude check.' },
  stubborn: { name: 'Stubborn', text: 'The first time it would drop to 0 HP, it stays at 1.' },
};

/** One of them with your own numbers, and one trait: a built-in one or yours. */
export const tier = (id) => ({ ...TIERS[id], ...TU.tierMods(id) });
export const trait = (id) => TRAITS[id] || TU.ownTrait(id, true) || { name: '?', text: '' };

// ---------- the switch ----------
/** Its own switch, which only counts while the general one (foes.js) is on. The chances are kept there. */
export const on = () => !!SW.play().rare?.on && E.on('rare');
export { chances } from './foes.js';
export function setOn(value) {
  E.setOn('rare', value || E.on('rare'));
  SW.play().rare = { on: !!value };
  save('swPlay'); emit();
}

// ---------- who is one ----------
const groupOf = (t) => F.fight().tokens.filter((x) => x.group === t.group);
const tokensOf = (group) => F.sideOf('foe').filter((x) => x.group === group);
export const tierOf = (t) => (t?.rare ? tier(t.rare.tier) : null);
const has = (t, id) => !!t.rare?.traits.includes(id);
/** The section that carries what the monster has only once: the main one, or else the first. */
const holder = (t) => { const all = groupOf(t); return (all.find((x) => x.main) || all[0]) === t; };
const levelOf = (t) => F.monOf(t)?.level || 0;
/** Fortitude against its poison or its end. */
const TARGET = 8;

const shardsFor = (m, tier) => Math.max(1, Q.bossShards(m.level, F.sideOf('pc').length)) * TIERS[tier].times;
const sumShards = (group) => tokensOf(group).reduce((n, t) => n + (t.shards || 0), 0);

// ---------- a skill from another monster ----------
const BODY = /\b(tails?|wings?|horns?|tentacles?|claws?|fangs?|bites?|necks?|legs?|arms?|heads?|beaks?|trunks?|petals?|flying|flight|hoo(?:f|ves)|jaws?|mouths?|stingers?|eyes?|tongue|vines?|roots?|branch(?:es)?|barrels?|cannons?|guns?|turrets?|bow|web|swallow\w*|hands?|feet|foot|talons?|shell)\b/gi;
const NOT = /\bsections?\b|\[|\bMP\b|\bonly\b|cannot be used (when|if|unless)|rider|consum|chrysalis|spellsong|summon/i;
/** Every skill this monster could borrow, from its level or up to 3 below, in the books that are on. */
export function borrowable(m) {
  const own = `${m.parts.map((p) => `${p.name} ${p.attack}`).join(' ')} ${m.skills}`.toLowerCase();
  const names = new Set(F.skillsOf({ mon: m.id, part: 0, label: '' }).map((k) => k.name.toLowerCase()));
  const from = (min) => M.search({ min, max: m.level }).filter((x) => x.id !== m.id).flatMap((x) => F.skillsOf({ mon: x.id, part: 0, label: '' })
    .filter((k) => k.act?.does === 'other' && F.parseDamage(k.act.damage) && !names.has(k.name.toLowerCase()) && !NOT.test(`${k.name} ${k.text}`)
      && (`${k.name} ${k.text}`.match(BODY) || []).every((w) => own.includes(w.toLowerCase().replace(/s$/, ''))))
    .map((k) => ({ name: k.name, text: k.text.replaceAll(x.name, m.name), act: k.act, from: x.name })));
  const near = from(Math.max(1, m.level - 3));
  return near.length ? near : from(1);
}

// ---------- making one ----------
export const able = (g) => { const m = M.byId(g.mon); return !!m && !m.swarm && !!m.level && g.tokens.some((t) => t.hp != null); };
/** Make a whole monster Rare or Legendary; tier '' = normal again. Before the fight. */
export function make(group, tier) {
  const all = tokensOf(group); const m = F.monOf(all[0]); const was = all[0].rare;
  if (was) { all.forEach((t) => { delete t.rare; }); F.setShards(group, was.had); }
  if (tier) {
    const had = sumShards(group);
    const count = Math.max(had, shardsFor(m, tier));
    const skills = tier === 'legendary' ? borrowable(m) : [];
    const traits = shuffle(TU.traitsOn().filter((id) => id !== 'commanding' || F.groups().length > 1)).slice(0, TIERS[tier].traits + (tier === 'legendary' && !skills.length ? 1 : 0));
    const rare = { tier, title: tier === 'rare' ? pick(EPITHETS) : randomName().split(' ')[0], traits, skill: skills.length ? pick(skills) : null, had, gave: count - had };
    all.forEach((t) => { t.rare = structuredClone(rare); });
    F.setShards(group, count);
  }
  F.rename(); save('swPlay'); emit();
}
/** Choose a trait, or another borrowed skill: -1 = roll it. */
export function setTrait(group, i, id) {
  const all = tokensOf(group); const { traits } = all[0].rare;
  const free = TU.traitsOn().filter((x) => !traits.includes(x));
  const to = id || (free.length ? pick(free) : traits[i]);
  if (!traits.includes(to)) all.forEach((t) => { t.rare.traits[i] = to; });
  save('swPlay'); emit();
}
export function newSkill(group) {
  const all = tokensOf(group); const m = F.monOf(all[0]); const now = all[0].rare.skill;
  const list = borrowable(m).filter((k) => k.name !== now?.name);
  if (!list.length) return false;
  const skill = pick(list); all.forEach((t) => { t.rare.skill = structuredClone(skill); });
  save('swPlay'); emit();
  return true;
}
/** Leaving the setup: the roll of this fight, once, and the shards for as many characters as there are now. */
export function atStart() {
  const f = F.fight();
  for (const g of F.groups()) {
    const { rare } = g.tokens[0];
    if (!rare || sumShards(g.id) !== rare.had + rare.gave) continue; // you set another number yourself
    const count = Math.max(rare.had, shardsFor(F.monOf(g.tokens[0]), rare.tier));
    g.tokens.forEach((t) => { t.rare.gave = count - rare.had; });
    F.setShards(g.id, count);
  }
  if (!on() || F.swarmed() || f.rareRoll != null) return;
  const list = F.groups().filter((g) => able(g) && !g.tokens[0].rare && !sumShards(g.id) && !g.tokens[0].boss);
  if (!list.length) return;
  f.rareRoll = rollDie(100);
  const { rare, legendary } = E.chances();
  const tier = f.rareRoll <= legendary ? 'legendary' : f.rareRoll <= legendary + rare ? 'rare' : '';
  if (tier) make(pick(list).id, tier); else save('swPlay');
}
/** Name of one: "Goblin the Scarred", "Vorga the Goblin". */
export const nameOf = (t, name) => (!t.rare ? '' : t.rare.tier === 'rare' ? `${name} ${t.rare.title}` : `${t.rare.title} the ${name}`);
/** A line for the log at the start. */
export const lines = () => F.groups().filter((g) => g.tokens[0].rare).map((g) => { const r = g.tokens[0].rare; const head = `${g.tokens[0].name.split(':')[0]} is ${TIERS[r.tier].name}`; return !F.statsShown(F.monOf(g.tokens[0])) ? head : `${head}: ${[...r.traits.map((id) => trait(id).name), r.skill && `${r.skill.name} (borrowed)`].filter(Boolean).join(', ')}`; });

// ---------------------------------------------------------------
// In the fight. Parts are [name, number], for the sums behind a result.
// ---------------------------------------------------------------
const below = (t) => t.maxHp && t.hp < t.maxHp / 2;
const leader = (t) => F.alive('foe').find((x) => x.group !== t.group && has(x, 'commanding'));
/** Accuracy against Evasion. normal: its normal attack. */
/** What its personality and your own traits add: [[name, number]]. k: a key of STATS in tune.js. */
const extra = (t, k) => (t.pc ? [] : [moodOf(t), ...(t.rare?.traits || []).map((id) => TU.ownTrait(id))].filter((x) => x?.sw[k]).map((x) => [x.name, x.sw[k]]));
export function accParts(t, normal) {
  if (t.pc) return [];
  const x = tierOf(t);
  return [...(x?.acc ? [[x.name, x.acc]] : []), ...(normal && has(t, 'swift') ? [['Swift', -2]] : []), ...(leader(t) ? [['Commanding ally', 1]] : []), ...extra(t, 'acc')];
}
export function dmgParts(t) { const x = tierOf(t); return [...(x?.dmg ? [[x.name, x.dmg]] : []), ...(has(t, 'frenzied') && below(t) ? [['Frenzied', 2]] : []), ...extra(t, 'dmg')]; }
export function evaParts(t) { const x = tierOf(t); return [...(x?.eva ? [[x.name, x.eva]] : []), ...(has(t, 'nimble') ? [['Nimble', 1]] : []), ...extra(t, 'eva')]; }
export const defPlus = (t) => (has(t, 'thick') ? 2 : 0) + extra(t, 'def').reduce((n, [, x]) => n + x, 0);
export const magicLess = (t) => (has(t, 'warded') ? 3 : 0);
export const burns = (t) => has(t, 'burning');
export const drinks = (t) => has(t, 'bloodthirsty');
export const poisons = (t) => has(t, 'venomous') && { target: levelOf(t) + TARGET, dot: Math.ceil(levelOf(t) / 2) };
export const moreAttacks = (t) => (has(t, 'swift') ? 1 : 0);
export const borrowed = (t) => (t.rare?.skill && holder(t) ? { name: t.rare.skill.name, text: t.rare.skill.text, act: t.rare.skill.act, major: true, from: t.rare.skill.from } : null);
export const heals = (t) => (has(t, 'regenerating') && holder(t) && !F.down(t) && t.hp < t.maxHp ? levelOf(t) : 0);
/** Allies of a Commanding monster keep their nerve, and a Legendary one never runs. */
export const steady = (t) => t.rare?.tier === 'legendary' || !!leader(t);

const done = (group) => ((F.fight().rareDone ??= {})[group] ??= {});
/** Stubborn: the first time the monster would fall, it doesn't. */
export function stands(t) {
  if (!has(t, 'stubborn') || !holder(t) || done(t.group).stood) return false;
  done(t.group).stood = true;
  return true;
}
/** Volatile monsters that just died: [{ t, target }], each once. */
export function bursting() {
  return F.groups().filter((g) => has(g.tokens[0], 'volatile') && !g.tokens.some((t) => t.fled) && g.tokens.every(F.down) && !done(g.id).burst)
    .map((g) => { done(g.id).burst = true; return { t: g.tokens[0], target: levelOf(g.tokens[0]) + TARGET }; });
}
/** What a beaten one is worth: { xp: times, rolls, loot }. */
export const worth = (t) => { const x = tierOf(t); return x ? { xp: x.xp, rolls: x.rolls, loot: x.loot } : { xp: 1, rolls: 0, loot: 0 }; };
