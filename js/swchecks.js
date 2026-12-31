// =============================================================
// swchecks.js — every Sword World skill check by name (v0.8.73)
// -------------------------------------------------------------
// Which class and package a named check uses (Core Rulebook I
// p. 102-113), and what a character adds to it. The short hints are
// this app's own words. No screen code here, and nothing is saved.
//
//   pack   the package it belongs to, cls the classes that have it
//   also   another [class, package] that may try it
//   nature Rangers can only do it in natural surroundings
//   tools  a Scout needs Scout's Tools, or takes -4
//   metal  -4 in metal armor
//   anyone everyone adds their adventurer level and this ability
//   also4  what the `also` class gets out of it, when that is less
// =============================================================

import * as B from './swbuilder.js';

const SR = ['Scout', 'Ranger'];
export const SKILLS = {
  Conceal: { pack: 'Technique', cls: SR, what: 'Hide an item, an entrance or your traces' },
  'First Aid': { pack: 'Technique', cls: ['Ranger'], what: 'Wake someone at 0 HP or below. The Target Number is how far below 0 they are' },
  'Disable Device': { pack: 'Technique', cls: SR, nature: true, tools: true, what: 'Open a locked door or chest, or take a trap apart' },
  Pickpocket: { pack: 'Technique', cls: ['Scout'], what: 'Steal from someone without being noticed' },
  Disguise: { pack: 'Technique', cls: ['Scout'], what: 'Look like someone else. −4 when you disguise another person' },
  'Set Trap': { pack: 'Technique', cls: SR, nature: true, tools: true, what: 'Lay a trap for someone else to find' },
  Tumble: { pack: 'Movement', cls: SR, metal: true, what: 'Take less damage from a fall, by the number you roll' },
  Hide: { pack: 'Movement', cls: SR, metal: true, what: 'Sneak, or stay out of sight. −2 without a minute to prepare' },
  Acrobatics: { pack: 'Movement', cls: SR, metal: true, what: 'Keep your balance on a ledge, a rope or ice' },
  Follow: { pack: 'Movement', cls: SR, metal: true, what: 'Shadow someone without being seen' },
  Track: { pack: 'Observation', cls: SR, what: 'Read footprints: how old, and which way' },
  Notice: { pack: 'Observation', cls: SR, nature: true, what: 'Spot that something is out of place' },
  Listen: { pack: 'Observation', cls: SR, what: 'Hear what is behind a door or far away' },
  'Danger Sense': { pack: 'Observation', cls: SR, what: 'Feel an ambush or other danger coming' },
  Search: { pack: 'Observation', cls: SR, nature: true, what: 'Look for traps, secret doors and hidden things. Takes ten minutes' },
  'Spot Trap': { pack: 'Observation', cls: SR, nature: true, what: 'See a trap at the last moment' },
  Meteorology: { pack: 'Observation', cls: SR, what: 'Tell what the weather will do' },
  Cartography: { pack: 'Observation', cls: SR, nature: true, also: ['Sage', 'Knowledge'], what: 'Draw a map of where you have been' },
  Insight: { pack: 'Knowledge', cls: ['Sage'], what: 'Know something about a subject' },
  'Monster Knowledge': { cls: ['Sage'], key: 'monsters', what: 'Know what a monster is and does' },
  Appraise: { pack: 'Knowledge', cls: ['Sage'], also: ['Scout', 'Observation'], also4: 'a Scout only learns the price', what: 'Work out what an item is and does. −4 to do it at a glance' },
  Engineering: { pack: 'Knowledge', cls: ['Sage'], what: 'Tell which era a building or object is from' },
  Herbology: { pack: 'Knowledge', cls: ['Sage'], also: ['Ranger', 'Observation'], what: 'Judge herbs and medicine, or find poison in food' },
  Literature: { pack: 'Knowledge', cls: ['Sage'], what: 'Find what you need in books or a library' },
  Pathology: { pack: 'Knowledge', cls: ['Sage'], also: ['Ranger', 'Observation'], what: 'Recognize a disease and how to treat it' },
  Detect: { cls: [], anyone: 'int', what: 'See through a lie, a fake, a disguise or an illusion' },
  Jump: { cls: [], anyone: 'agi', metal: true, what: 'Leap far or high. The Target Number is usually 10' },
  Climb: { pack: 'Movement', cls: SR, metal: true, anyone: 'str', what: 'Go up or down a wall, cliff or rope. The Target Number is usually 10' },
  Strength: { cls: [], anyone: 'str', what: 'Lift, push, break or bend something heavy, such as a stuck door' },
};
export const ANYONE = Object.keys(SKILLS).filter((n) => SKILLS[n].anyone);
const ABILITY = { int: 'Intelligence', agi: 'Agility', str: 'Strength' };
export const inUse = (b, test) => b.gear.some((g) => g.eq && test(B.itemOf(g)));
const METAL = -4;
export const metalPenalty = (b, name) => (SKILLS[name]?.metal && inUse(b, (i) => i.cat === 'Metal Armor') ? METAL : 0);

/**
 * The best class for a skill check: { sv, from }, and `none` when nobody's
 * training counts and it is only 2d. `nature` = in natural surroundings,
 * `only` = one class that may try it. Metal armor is not in it yet.
 */
export function bestWay(b, d, name, nature = false, only = '') {
  const s = SKILLS[name];
  const cls = only ? [only] : s.cls;
  const mine = (k) => (s.key ? k[s.key] : cls.includes(k.cls) && k.key.endsWith(`:${s.pack}`) && !(s.nature && k.cls === 'Ranger' && !nature));
  const ways = d.checks.filter((k) => mine(k) || (s.also && k.cls === s.also[0] && k.key.endsWith(`:${s.also[1]}`)))
    .map((k) => ({ sv: k.sv, from: `${k.name.includes('(') ? k.name : `${k.name} (${k.cls})`}${s.also4 && k.cls === s.also[0] ? `, ${s.also4}` : ''}`, cls: k.cls }))
    .map((k) => (s.tools && k.cls === 'Scout' && !b.gear.some((g) => /^Scout's Tools/.test(B.itemOf(g).name)) ? { ...k, sv: k.sv - 4, from: `${k.from}, no Scout's Tools −4` } : k));
  if (s.anyone) ways.push({ sv: d.level + d.mods[s.anyone], from: `Adventurer level + ${ABILITY[s.anyone]}` });
  return ways.sort((x, y) => y.sv - x.sv)[0] || { sv: 0, none: true, from: `straight roll, no ${[...cls, ...(s.also && !only ? [s.also[0]] : [])].join(' or ')}${s.nature && !nature && !only && b.classes.Ranger ? ' (Rangers need natural surroundings)' : ''}` };
}

/** One check for a character: { name, what, sv, from, none }. Null without a finished sheet or such a check. */
export function named(b, d, name, nature = false) {
  if (!SKILLS[name] || !b?.done) return null;
  const x = bestWay(b, d, name, nature);
  const n = metalPenalty(b, name);
  return { name, what: SKILLS[name].what, sv: x.sv + n, from: `${x.from}${n ? ', metal armor −4' : ''}`, none: !!x.none };
}
/** Does it matter where the character is? Only for a Ranger. */
export const outdoors = (b) => !!b.classes.Ranger;
