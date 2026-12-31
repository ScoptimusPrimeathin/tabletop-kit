// =============================================================
// swcond.js — invisible, blind, deaf, in water … in a fight (v0.8.78)
// -------------------------------------------------------------
// Core Rulebook I p. 97, II p. 69-75. No screen code here. A condition is
// a reminder on a token (see fx in swfight.js) with cond = its id, for the
// whole fight. Its `mod` is counted by the fight like any other. Who can't
// see whom depends on both sides, so swfight.js asks blinded() and hidden().
//   group: only one of a group at a time     off: this one isn't bothered
// The book has no penalty on casting for someone who can't see (II p. 69).
// =============================================================

import * as B from './swbuilder.js';

const all = (n) => ({ acc: n, eva: n, cast: n });
const eyes = (n) => ({ acc: n, eva: n });
const UNSEEN = 'can only aim at who is in the same area';
const WET = 'no full move, moves at half speed';
export const CONDITIONS = [
  { id: 'hidden', group: 'Sight', name: 'Invisible', icon: '👻', text: 'can only be aimed at from the same area, −4 to hit and to evade it' },
  { id: 'oneeye', group: 'Sight', name: 'One eye', only: 'eye', icon: '👁️', mod: all(-1), text: 'one eye can\'t see' },
  { id: 'blind', group: 'Sight', name: 'Blind', only: 'eye', icon: '🙈', mod: eyes(-4), text: UNSEEN, sight: true },
  { id: 'dim', group: 'Sight', name: 'Moonlight', only: 'light', icon: '🌙', mod: all(-2), text: 'little light', sight: true, dark: true },
  { id: 'dark', group: 'Sight', name: 'Darkness', only: 'light', icon: '🌑', mod: eyes(-4), text: `no light, ${UNSEEN}`, sight: true, dark: true },
  { id: 'fog', group: 'Sight', name: 'Fog', icon: '🌫️', mod: all(-2), text: 'fog or a sandstorm', sight: true },
  { id: 'ear', group: 'Hearing', name: 'Deaf in one ear', only: 'ear', icon: '👂', mod: eyes(-1), text: '+1 to resist Spellsongs and Finales, not counted' },
  { id: 'deaf', group: 'Hearing', name: 'Deaf', only: 'ear', icon: '🔇', mod: eyes(-2), text: 'Spellsongs do nothing to them, +4 to resist Finales, not counted' },
  { id: 'noise', group: 'Hearing', name: 'Noise', icon: '📢', mod: eyes(-1), text: 'noise or strong wind. +2 to resist Spellsongs and Finales, not counted' },
  { id: 'swim', group: 'Water', name: 'Swimming', only: 'water', icon: '🏊', mod: all(-2), text: `${WET}. Take a Swim check each turn`, wet: true },
  { id: 'waist', group: 'Water', name: 'Waist-deep', only: 'water', icon: '🌊', mod: all(-2), text: WET, wet: true },
  { id: 'chin', group: 'Water', name: 'Shoulder-deep', only: 'water', icon: '🌊', mod: all(-4), text: 'no full move, moves at a quarter of its speed, no ranged attacks or Spellsongs', wet: true },
  { id: 'under', group: 'Water', name: 'Under water', only: 'water', icon: '🫧', mod: all(-4), text: 'can\'t breathe or speak: no spells, Techniques, ranged attacks or Spellsongs. Holds its breath for as many rounds as its Vitality', wet: true },
  { id: 'prone', group: 'Body', name: 'Lying down', icon: '🛌', mod: all(-2), text: 'standing up is a Minor Action, the penalty stays until the end of that turn' },
  { id: 'mud', group: 'Body', name: 'Bad footing', icon: '🧊', mod: all(-2), text: 'mud or ice' },
  { id: 'net', group: 'Body', name: 'Caught', icon: '🕸️', mod: all(-2), text: 'in a net, vines or mud' },
  { id: 'limb', group: 'Body', name: 'One arm or leg', only: 'limb', icon: '🦴', mod: all(-2), text: 'one can\'t be used' },
  { id: 'limbs', group: 'Body', name: 'Both arms or legs', only: 'limb', icon: '🦴', mod: all(-4), text: 'they can\'t be used' },
];
export const GROUPS = [...new Set(CONDITIONS.map((x) => x.group))];
export const byId = (id) => CONDITIONS.find((x) => x.id === id);

/** Does this one find its way by magic or a mechanism instead of eyes? mon: null for a character. */
export const bySight = (mon) => !/magic|magitech|mechanical/i.test(mon?.perception || '');
const raceText = (b) => JSON.stringify([B.raceOf(b)?.abilities || [], B.raceOf(b)?.enhanced || []]);
/** Why this condition does nothing to them, or ''. build: of a character, mon: of a monster. */
export function immune(x, { build = null, mon = null }) {
  if (x.sight && mon && !bySight(mon)) return 'doesn\'t need eyes';
  if (x.dark && (mon ? /darkvision/i.test(mon.perception || '') : build && /darkvision/i.test(raceText(build)))) return 'has Darkvision';
  if (x.wet && (mon ? /underwater (aptitude|specialization)|gentle water/i.test(mon.skills || '') : build && /underwater aptitude|gentle water/i.test(raceText(build)))) return 'is at home in water';
  return '';
}
const has = (t, ids) => t.fx.some((x) => !x.off && ids.includes(x.cond));
/** Nobody can see this one. */
export const hidden = (t) => has(t, ['hidden']);
/** This one can't see anybody. */
export const blinded = (t) => has(t, ['blind', 'dark']);
