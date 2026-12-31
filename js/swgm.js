// =============================================================
// swgm.js — help with being your own GM in Sword World (v0.8.78)
// -------------------------------------------------------------
// How hard a check is, what helps or hinders it, how long it takes, trying
// it again, falling, and breaking things. No screen code here. The words
// are this app's own, the numbers are from Core Rulebook I p. 95-97, 112-113
// and 143, II p. 43-47, 75-76 and 80, and III p. 120-125.
//
//   Global   : state.sw.extras.structures = { src, list: [{ id, name, of,
//                cm, def, hp, nocrit: [weapon categories and damage types],
//                ice }] } from the private file. Nothing is saved.
//   A check on screen carries skill = { name, tries, step, rush }:
//     tries  how often this character tried it before
//     step   its place in TIMES now, rush: steps taken off this time
// =============================================================

import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as K from './swchecks.js';
import { extras } from './swextras.js';

// ---------- how hard is it (I p. 95) ----------
/** Target Number and what that means. */
export const HARD = [
  [5, 'Hardly anyone fails, trained or not'],
  [7, 'An amateur needs a few minutes for it'],
  [9, 'Fine for someone trained, hard for others'],
  [11, 'A coin toss for an amateur'],
  [13, 'Training alone needs some luck'],
  [15, 'Takes real experience in the class'],
  [17, 'Takes a high level and a trained ability'],
  [19, 'For a master who trained hard'],
  [21, 'A master needs a gift for it, and luck'],
];

// ---------- what helps or hinders (I p. 96-97, II p. 71-76) ----------
/** How much a circumstance of your own counts. */
export const WEIGHT = [[1, 'Slight'], [2, 'Clear'], [3, 'Strong'], [4, 'Overwhelming']];
/** [name, bonus, group]. Two of the same group don't go together. */
const ANY = [
  ['Moonlight or starlight only', -2, 'see'], ['No light at all', -4, 'see'], ['Fog or a sandstorm', -2, 'fog'], ['One eye can\'t see', -1, 'eye'], ['Blind', -4, 'eye'],
  ['Lying down', -2], ['Mud or ice underfoot', -2], ['Caught in a net or vines', -2], ['One arm or leg can\'t be used', -2, 'limb'], ['Both arms or legs can\'t be used', -4, 'limb'],
  ['In water up to the waist', -2, 'water'], ['Deeper in water', -4, 'water'],
];
const HEARING = ['First Aid', 'Disable Device', 'Pickpocket', 'Hide', 'Follow', 'Notice', 'Listen', 'Danger Sense', 'Search', 'Meteorology', 'Spot Trap'];
const LIGHT = ['Carrying very little', 2];
const WIND = ['Strong wind', -2];
const OWN = {
  Jump: [['Can\'t see the landing', -2], WIND, LIGHT, ['Run-up of 5 m or more', 2]],
  Climb: [['Steep, with nothing to hold', -4, 'wall'], ['A rope hanging free', -4, 'wall'], WIND, LIGHT, ['Rope or climbing tools', 2]],
  Swim: [['In the sea', 1], ['A current', -2, 'flow'], ['Rapids', -4, 'flow'], ['High waves', -2, 'waves'], ['A storm at sea', -4, 'waves'], ['Mud, rocks or driftwood', -4], ['Dressed for swimming', 2], ['A pack on your back', -2], ['One arm free', 2], ['Something that floats', 4]],
};
/** Checks with a distance: { name, unit, step, from } and −2 for every step past `from` (cm for a high jump). */
export const FAR = {
  Jump: [{ id: 'long', name: 'Long jump', unit: 'm', from: 3, step: 1, now: 3 }, { id: 'high', name: 'High jump', unit: 'cm', from: 100, step: 10, now: 100 }],
  Climb: [{ id: 'climb', name: 'Height', unit: 'm', from: 5, step: 5, now: 5 }],
};
export const farther = (f, n) => (n > f.from ? -2 * Math.ceil((n - f.from) / f.step) : 0);
/** The Target Number a check usually has, or null. */
export const usual = (name) => (OWN[name] ? 10 : null);
/** The circumstances that can matter for a check: [[name, bonus, group]]. */
export function circumstances(name) {
  const ears = !HEARING.includes(name) ? [] : name === 'Listen' ? [['Deaf in one ear', -2, 'ear'], ['Noise or strong wind', -2, 'noise']] : [['Deaf in one ear', -1, 'ear'], ['Deaf', -2, 'ear'], ['Noise or strong wind', -1, 'noise']];
  const own = OWN[name] || [];
  // Water has rules of its own when you swim, and the wind is in the list already.
  return [...own, ...ANY.filter(([, , g]) => !(name === 'Swim' && g === 'water')), ...ears];
}

// ---------- time (II p. 43-47) ----------
export const TIMES = ['10 seconds', '1 minute', '10 minutes', '1 hour', '6 hours', '24 hours', '1 week'];
const LAST = TIMES.length - 1;
/** Place in TIMES of each check by name; left out = instant. */
const TAKES = {
  Conceal: 1, 'First Aid': 2, 'Disable Device': 1, Pickpocket: 0, Disguise: 2, 'Set Trap': 2, Hide: 1, Acrobatics: 1, Follow: 2, Track: 1, Listen: 0, Search: 2,
  Meteorology: 1, Cartography: 2, Insight: 0, Appraise: 2, Engineering: 2, Herbology: 1, Literature: 2, Pathology: 2, Detect: 0, Jump: 0, Swim: 1, Investigation: 3, Climb: 1, Strength: 0,
};
export const takes = (name) => TAKES[name] ?? null;
/** How many steps faster this one can go: never under 10 seconds, and a retry can't be rushed. */
export const canRush = (name, want) => Math.max(0, Math.min(want, takes(name) ?? 0));
export const RUSH = -2;
/** What a check by name carries along. */
export const first = (name, rush = 0) => { const r = canRush(name, rush); return { name, tries: 0, step: takes(name) == null ? null : takes(name) - r, rush: r }; };

/**
 * Ways to try a check again: [{ id, name, what, skill }], or { no: why not }.
 * was: the skill of the check that was rolled (see top).
 */
export function again(was) {
  const usualStep = takes(was.name);
  if (usualStep == null) return { no: 'This happens in an instant, so there is no second try.' };
  const go = (step) => ({ name: was.name, tries: was.tries + 1, step, rush: 0, slow: Math.max(was.slow ?? usualStep, step) });
  const now = was.slow ?? usualStep;
  const calm = was.rush ? usualStep : Math.min(LAST, now + 1);
  if (was.name === 'Swim') return [{ id: 'same', name: 'Try once more', what: 'You lose the minute you were at it, and nothing gets harder.', skill: go(usualStep) }];
  const out = [{ id: 'calm', name: 'Nothing is lost by trying', what: was.rush ? 'After rushing, the next try takes the usual time, without the penalty.' : `Each try takes one step longer${calm === now ? ', up to a week' : ''}.${was.name === 'Search' ? ' You found nothing, but it may still be there.' : ''}`, skill: go(calm) }];
  if (!was.rush) out.push({ id: 'cost', name: 'Every try costs or risks something', what: 'Pay the cost or take the risk again, and it takes no longer than before.', skill: go(now) });
  if (was.name === 'Disable Device') out.push({ id: 'trap', name: 'A trap, right away', what: 'It takes no longer than before, but if this fails too, the trap goes off.', skill: { ...go(now), trap: true } });
  return out;
}
/** What to say under the result: how long it took, and what a failure means here. */
export function lines(skill, failed) {
  if (!skill || skill.step == null) return [];
  const out = [`${skill.tries ? `Try ${skill.tries + 1}, takes` : skill.rush ? 'Rushed, takes' : 'Takes'} ${TIMES[skill.step]}${skill.rush ? `: ${RUSH * skill.rush}`.replace('-', '−') : ''}`];
  if (failed && skill.name === 'Disable Device' && (skill.trap || skill.rush)) out.push('If this is a trap, it goes off');
  if (failed && skill.name === 'Climb') out.push('You fall from half the height you tried to climb');
  return out;
}
/** Something to think of before trying again. */
export const caution = (name) => ({
  Hide: 'Once somebody has seen you, you can\'t hide by rolling again.',
  'Disable Device': 'You may decide that a lock breaks after a few failures. Then only magic opens it, so keep that for things you can do without.',
  Climb: 'If you fell, deal with the fall first.',
  'First Aid': 'The ten minutes have passed, so whoever is unconscious makes a Death Check first.',
  Pickpocket: 'If they noticed you, there is no second try.',
  Follow: 'If they noticed you, there is no second try.',
}[name] || '');

// ---------- falling (I p. 143, II p. 80) ----------
const PER_METRE = 3;
/** [id, name, metres added to the fall] */
export const LANDINGS = [['forest', 'Into a forest', -10], ['water', 'Into water', -5], ['slope', 'Sliding down a slope', -10], ['rock', 'On rock or paving', 5], ['wings', 'Was flying', -10]];
/** { m: metres that count, n: damage before anything takes it off }. */
export function fall(height, on = []) {
  const m = Math.max(0, height + LANDINGS.filter(([id]) => on.includes(id)).reduce((s, [, , x]) => s + x, 0));
  return { m, n: Math.ceil(m * PER_METRE) };
}
/** The Tumble check and the damage after it and Defense. limp: can't tumble. */
export function land(c, x, limp = false) {
  const der = c.build?.done ? B.derive(c.build) : null;
  const k = limp ? null : der && K.named(c.build, der, 'Tumble', true);
  const roll = limp ? null : SW.rollCheck(c, { sv: k?.sv || 0 });
  const def = der ? der.stats.def.value : 0;
  const left = Math.max(0, x.n - (roll ? roll.value : 0));
  return { roll, k, def, n: Math.max(0, left - def) };
}

// ---------- breaking things (III p. 120-125) ----------
export const structures = () => extras()?.structures || null;
/** What this character can swing or shoot at it: [{ w, cat, types }]. Guns without a Power of their own are left out. */
export function tools(c) {
  const der = c.build?.done && B.book() ? B.derive(c.build) : null;
  return c.weapons.filter((w) => w.power != null && SW.powerRow(w.power)).map((w) => ({ w, cat: der?.attacks.find((a) => `s-${a.key}` === w.id)?.mode.cat || '', type: w.type || '' }));
}
/** Defense against this hit. half: Armor Piercer. */
export function hardness(s, { magic = false, type = '', pierce = false }) {
  const up = (n) => Math.ceil(n / 2);
  const fire = s.ice && /fire/i.test(type);
  if (fire && magic) return 0;
  const n = magic || fire ? up(s.def) : s.def;
  return pierce ? up(s.def) : n;
}
export const canCrit = (s, x) => !s.nocrit.some((n) => n === x.cat || (x.type && x.type.toLowerCase().includes(n.toLowerCase())));
/** Damage types it doesn't feel at all. */
export const immune = (s, type) => /poison|disease|curse|psychic/i.test(type || '') || (!!s.ice && /water|ice/i.test(type || ''));
/** One attack on it. o: { bonus, pierce, crits: Lethal Strike III }. Returns { fumble, miss, n, lines }. */
export function strike(c, s, x, o = {}) {
  const hit = SW.rollCheck(c, { sv: x.w.acc });
  if (hit.auto === 'failure') return { miss: true, n: 0, lines: ['Accuracy double 1s: a miss', `+${SW.XP_PER_FAIL} XP`] };
  const crit = o.crits || canCrit(s, x) ? SW.weaponCrit(x.w) : null;
  const r = SW.damage({ row: SW.powerRow(x.w.power), crit, extra: x.w.extra, bonus: o.bonus || 0, magic: true });
  if (r.fumble) { SW.changeFails(c, 1); return { fumble: true, n: 0, lines: ['Damage double 1s: nothing', `+${SW.XP_PER_FAIL} XP`] }; }
  return { ...hurt(s, r.total, { magic: !!x.w.magic, type: x.type, pierce: o.pierce }), dice: r.rolls.map((y) => `[${y.dice.join(', ')}]${y.crit ? ' critical' : ''}`).join(', ') };
}
/** Damage you worked out, or rolled, after its Defense. */
export function hurt(s, total, how) {
  if (immune(s, how.type)) return { n: 0, lines: [`${how.type} damage does nothing to it`] };
  const def = hardness(s, how);
  const n = Math.max(0, total - def);
  return { n, lines: [`${total} damage − ${def} Defense = ${n}`] };
}
