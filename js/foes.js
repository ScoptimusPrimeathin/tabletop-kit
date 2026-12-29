// =============================================================
// foes.js — enemies for any game: personalities, rare ones (v0.8.60)
// -------------------------------------------------------------
// A list of the enemies in front of you. The app says what each one does,
// whether it runs, and now and then makes one Rare or Legendary. It never
// asks for HP or other numbers: your own game's rules do the fighting.
// No screen code here (see views/foes.js).
//
//   Campaign : state.foes = { moods, rare (the two switches),
//                screen (true = the Enemies tab shows; missing = off), chance:
//                { rare, legendary } (percent for a whole fight, also for
//                Sword World), list: [foe], rolled (the d100 of this fight) }
//              null until first used, see general(). Fine-tuning adds `tune`, see tune.js
//     foe    = { id, name, mind (key of MINDS), mood (its id, see tune.js),
//                tier: '' | 'rare' | 'legendary', title, traits: [ids],
//                out: '' | 'down' | 'fled', say: what it does now, or null }
//     say    = { text, why, ran (true = it runs), kept (it is in the log) }
//   Global   : nothing
//
// Sword World has switches of its own (swtactics.js, swrare.js) that only
// count while the ones here are on. Personalities, titles and traits are
// in data/foes.js, for both; tune.js adds your changes. All house rules.
// =============================================================

import { state, save, emit } from './state.js';
import { uid, rollDie, pick, shuffle } from './rng.js';
import { randomName } from './names.js';
import { party } from './voices.js';
import { addLog } from './log.js';
import { EPITHETS } from './data/foes.js';
import { moodOf as moodById, rollMood, weighted, traitsOn } from './tune.js';

export const MINDS = { none: 'Mindless', animal: 'Animal', low: 'Simple', average: 'As smart as you', high: 'Clever' };
export const TIERS = {
  rare: { name: 'Rare', icon: '⭐', traits: 1, text: 'Tougher than others of its kind, hits a little harder, and is worth more.' },
  legendary: { name: 'Legendary', icon: '🌟', traits: 2, text: 'Much tougher and harder to hit, never runs, and is worth a great deal.' },
};
export const MAX = 12; // of one kind at a time

// ---------- the switches ----------
/** Before this was first used, a campaign that has the Sword World part on has the general one on too. */
const general = () => ({ moods: !!state.swPlay?.tactics, rare: !!state.swPlay?.rare?.on, chance: { rare: state.swPlay?.rare?.rare ?? 15, legendary: state.swPlay?.rare?.legendary ?? 3 } });
export const data = () => (state.foes ??= { ...general(), list: [] });
const store = () => { save('foes'); emit(); };
/** which: 'moods' | 'rare' | 'screen' (the Enemies tab, useless without one of the others) */
export const on = (which) => !!(state.foes || general())[which];
export const any = () => on('moods') || on('rare');
export function setOn(which, value) {
  const d = data();
  d[which] = !!value;
  if (!any()) { if (which === 'screen') d.moods = !!value; else d.screen = false; }
  store();
}
export const chances = () => (state.foes || general()).chance;
/** Both together never go over 100. */
export function setChance(tier, n) {
  const c = data().chance;
  c[tier] = Math.max(0, Math.min(100 - c[tier === 'rare' ? 'legendary' : 'rare'], Math.round(n) || 0));
  store();
}

// ---------- the list ----------
export const list = () => state.foes?.list || [];
export const byId = (id) => list().find((f) => f.id === id) || null;
export const standing = () => list().filter((f) => !f.out);
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Goblin, or Goblin A, B, C… when there are more. A name in use is never given twice. */
function namesFor(name, count) {
  const used = new Set(list().map((f) => f.name.toLowerCase()));
  const one = list().find((f) => f.name.toLowerCase() === name.toLowerCase());
  if (count === 1 && !one && !list().some((f) => f.name.toLowerCase().startsWith(`${name.toLowerCase()} `))) return [name];
  const out = [];
  for (let i = 0; out.length < count; i++) {
    const n = `${name} ${LETTERS[i] || i + 1}`;
    if (!used.has(n.toLowerCase())) out.push(n);
  }
  return out;
}
export function add(name, mind, count = 1) {
  const n = Math.max(1, Math.min(MAX, Math.round(count) || 1));
  data().list.push(...namesFor(name.trim(), n).map((x) => ({ id: uid(), name: x, mind, mood: rollMood(mind), tier: '', title: '', traits: [], out: '', say: null })));
  store();
}
export function update(id, changes) { const f = byId(id); if (f) { Object.assign(f, changes); store(); } }
export function remove(id) { data().list = list().filter((f) => f.id !== id); store(); }
/** The next fight. Returns the old one, for Undo. */
export function clear() { const d = data(), old = { list: d.list, rolled: d.rolled }; d.list = []; delete d.rolled; store(); return old; }
export function putBack(old) { Object.assign(data(), old); store(); }
export const fullName = (f) => (f.tier === 'legendary' ? `${f.title} (${f.name})` : f.tier ? `${f.name} ${f.title}` : f.name);

// ---------- Rare and Legendary ----------
const has = (f, id) => f.tier && f.traits.includes(id);
export function make(id, tier) {
  const f = byId(id);
  if (!f) return;
  const free = traitsOn().filter((x) => x !== 'commanding' || list().length > 1);
  Object.assign(f, tier
    ? { tier, title: tier === 'rare' ? pick(EPITHETS) : randomName().split(' ')[0], traits: shuffle(free).slice(0, TIERS[tier].traits) }
    : { tier: '', title: '', traits: [] });
  store();
}
export function setTrait(id, i, to) {
  const f = byId(id);
  const free = traitsOn().filter((x) => !f.traits.includes(x));
  const next = to || (free.length ? pick(free) : f.traits[i]);
  if (!f.traits.includes(next)) f.traits[i] = next;
  store();
}
/** Is one of them special? Rolled once for each fight. Returns the enemy, or null. */
export function rollRare() {
  const d = data(), able = standing().filter((f) => !f.tier);
  if (!on('rare') || d.rolled != null || !able.length) return null;
  d.rolled = rollDie(100);
  const { rare, legendary } = chances();
  const tier = d.rolled <= legendary ? 'legendary' : d.rolled <= legendary + rare ? 'rare' : '';
  if (!tier) { store(); return null; }
  const f = pick(able);
  make(f.id, tier);
  return f;
}

// ---------- what it does ----------
const AIMS = {
  grudge: ['whoever hurt it last', 'it holds a grudge'], weakest: ['whoever looks weakest', 'it wants an easy fight'],
  healer: ['your healer, or else whoever looks weakest', 'it knows whom you need most'], avenge: ['whoever last hurt one of its friends', 'it looks after its own'],
  strongest: ['whoever looks strongest', 'it wants a worthy fight'], focus: ['the same target as its allies', 'they work together'],
};
function target(aim) {
  if (aim !== 'random' && AIMS[aim]) return AIMS[aim];
  const side = party().filter((p) => p.key !== 'cast:me');
  return side.length > 1 ? [pick(side).name, 'picked at random'] : side.length ? [side[0].name, 'the first one it sees'] : ['whoever is closest', 'it doesn\'t think about it'];
}
/** One action, by its personality. */
export function act(id) {
  const f = byId(id), mood = moodById(f.mood), friends = standing().some((x) => x !== f);
  const want = weighted(Object.entries(mood.does));
  const [whom, why] = target(mood.aim);
  f.say = {
    attack: { text: `attacks ${whom}`, why },
    skill: { text: `uses something special on ${whom}`, why: `${why}. Pick a trick, spell or move that fits it` },
    guard: friends ? { text: 'protects a friend', why: 'shields, heals or helps whoever needs it most' } : { text: 'protects itself', why: 'nobody is left to help it' },
    back: { text: 'hangs back', why: "it doesn't dare to come closer, and waits for a chance" },
  }[want];
  store();
}

/** Reasons to run, as you see them. */
export const FEARS = { hp: 'It is badly hurt', lead: 'Its leader fell', side: 'Its friends are falling' };
/** Chance in percent, and why it is 0 when something holds it there. */
export function nerve(f, reason) {
  const { run } = moodById(f.mood), friends = standing().filter((x) => x !== f);
  if (f.tier === 'legendary') return { chance: 0, why: 'Legendary enemies never run' };
  if (friends.some((x) => has(x, 'commanding'))) return { chance: 0, why: 'its commander still stands' };
  if (reason === 'hp' && run.alone && friends.length) return { chance: 0, why: 'it stays for its friends' };
  return { chance: run[reason] || 0, why: '' };
}
export function fear(id, reason) {
  const f = byId(id), { chance, why } = nerve(f, reason);
  if (!chance) f.say = { text: 'stays and fights', why: why || `${moodById(f.mood).name.toLowerCase()} enemies don't run for that` };
  else {
    const n = rollDie(100), ran = n <= chance;
    f.say = { text: ran ? 'runs' : 'keeps its nerve', why: `rolled ${n}, runs on ${chance} or less`, ...(ran ? { ran: true } : {}) };
  }
  store();
}
/** Into the journal. One that runs is out of the fight. */
export function keep(id) {
  const f = byId(id);
  if (!f?.say || f.say.kept) return;
  addLog('fight', `${fullName(f)} ${f.say.text}`);
  f.say.kept = true;
  if (f.say.ran) f.out = 'fled';
  store();
}
