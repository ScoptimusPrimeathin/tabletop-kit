// =============================================================
// tune.js — fine-tuning: personalities and traits as you like (v0.8.61)
// -------------------------------------------------------------
// Everything that uses a personality, a trait or the numbers behind them
// asks here, so that your changes count everywhere. The built-in ones are
// in data/foes.js and swrare.js and never change.
// No screen code here (see views/tune.js).
//
//   Campaign : state.foes.tune = {
//                moods:  { [id]: { off, and any changed field of a built-in one } },
//                traits: { [id]: { off } },
//                tiers:  { rare, legendary: { acc, dmg, eva, xp, rolls, loot } } (Sword World) }
//              state.jobs.tune = { size, npc, place, ends, raxia, shallow }
//              Missing = the built-in number.
//   Global   : settings.ownMoods  = { [id]: mood }, settings.ownTraits =
//              { [id]: trait }, made by you, for all campaigns.
//     mood   = { name, icon, aim, does, run, what, odds: { [mind]: weight },
//                sw: { acc, eva, dmg, def } }, see MOODS in data/foes.js
//     trait  = { name, text, sw }
//     gone: true = deleted. It stays readable for a fight that still uses it.
// =============================================================

import { state, save, emit } from './state.js';
import { uid, rollDie } from './rng.js';
import { MOODS, MOOD_ODDS, PLAIN_TRAITS } from './data/foes.js';

export const STATS = { acc: 'Accuracy', eva: 'Evasion', dmg: 'Damage', def: 'Defense' };
const NONE = { acc: 0, eva: 0, dmg: 0, def: 0 };
const MIND_IDS = Object.keys(MOOD_ODDS);

const tune = () => state.foes?.tune || {};
/** Its part of the campaign's changes, ready to write in. foes.js makes state.foes first. */
const mine = (part) => ((state.foes.tune ??= {})[part] ??= {});
const store = (...keys) => { save(...keys); emit(); };
export const clamp = (n, min, max) => Math.max(min, Math.min(max, Math.round(+n) || 0));

/** Picks one of [[id, weight]]. Only the proportions count. */
export function weighted(all) {
  let n = rollDie(Math.max(1, all.reduce((sum, [, w]) => sum + w, 0)));
  return all.find(([, w]) => (n -= w) <= 0)?.[0] ?? all[0][0];
}

// ---------- personalities ----------
const ownMoods = () => state.settings.ownMoods || {};
const builtIn = (id) => MOODS[id] && { ...MOODS[id], odds: Object.fromEntries(MIND_IDS.map((m) => [m, MOOD_ODDS[m].find(([x]) => x === id)?.[1] || 0])) };
/** One personality with your changes, or null. Deleted ones too. */
export function mood(id) {
  const base = builtIn(id) || ownMoods()[id];
  if (!base) return null;
  const { off, ...mod } = tune().moods?.[id] || {};
  return { ...base, ...mod, does: { ...base.does, ...mod.does }, run: { ...base.run, ...mod.run }, odds: { ...base.odds, ...mod.odds }, sw: { ...NONE, ...base.sw, ...mod.sw },
    id, own: !MOODS[id], off: !!off, changed: Object.keys(mod).length > 0 };
}
/** The same for an enemy that has it. A campaign file from another device can name one that isn't here. */
export const moodOf = (id) => mood(id) || mood('savage');
/** All of them, for the list under Fine-tune. */
export const moods = () => [...Object.keys(MOODS), ...Object.keys(ownMoods()).filter((id) => !ownMoods()[id].gone)].map(mood);
/** What you can choose from. now: the one in use, which stays on the list. */
export const moodChoices = (now) => { const all = moods().filter((m) => !m.off || m.id === now); return now && !all.some((m) => m.id === now) && mood(now) ? [...all, mood(now)] : all; };
const oddsFor = (mind) => { const all = moods().filter((m) => !m.off).map((m) => [m.id, m.odds[mind] || 0]).filter(([, w]) => w > 0); return all.length ? all : MOOD_ODDS[mind]; };
export const rollMood = (mind) => weighted(oddsFor(MOOD_ODDS[mind] ? mind : 'low'));
/** "Savage 80%, Cowardly 20%" */
export function oddsText(mind) {
  const all = oddsFor(mind), sum = all.reduce((n, [, w]) => n + w, 0);
  return all.map(([id, w]) => `${mood(id).name}${all.length > 1 ? ` ${Math.round((w / sum) * 100)}%` : ''}`).join(', ');
}

export const AIM_WORDS = {
  random: 'anyone, at random', grudge: 'whoever hurt it last', weakest: 'whoever is weakest', healer: 'your healer', avenge: 'whoever hurt one of its friends',
  strongest: 'whoever is strongest', focus: 'the same target as its allies',
};
/** What it is like. Once its numbers are changed, the sentence is made from them. sw: with Sword World's words. */
export function describe(m, sw = false) {
  if (m.own ? m.what : !['aim', 'does', 'run'].some((k) => k in (tune().moods?.[m.id] || {}))) return (!sw && m.plain) || m.what;
  const sum = Object.values(m.does).reduce((a, b) => a + b, 0) || 1, part = (n) => Math.round((n / sum) * 100);
  const does = [['attack', 'attacks'], ['skill', 'does something special'], ['guard', 'protects'], ['back', 'hangs back']].filter(([k]) => m.does[k]).map(([k, w]) => `${w} ${part(m.does[k])}%`).join(', ');
  const run = [['hp', 'badly hurt'], ['lead', 'its leader fell'], ['side', 'its friends are falling']].filter(([k]) => m.run[k]).map(([k, w]) => `${w} ${m.run[k]}%`).join(', ');
  return `Goes for ${AIM_WORDS[m.aim]}. ${does[0].toUpperCase()}${does.slice(1)}. ${run ? `Runs when: ${run}${m.run.alone ? ', and only when alone' : ''}.` : 'Never runs.'}`;
}
/** Change fields. A built-in one changes in this campaign, your own everywhere. does, run, odds and sw are merged. */
export function setMood(id, changes) {
  const at = MOODS[id] ? (mine('moods')[id] ??= {}) : ownMoods()[id];
  for (const [k, v] of Object.entries(changes)) at[k] = ['does', 'run', 'odds', 'sw'].includes(k) ? { ...at[k], ...v } : v;
  store('foes', 'settings');
}
export function setMoodOff(id, off) {
  const all = mine('moods');
  if (off) (all[id] ??= {}).off = true; else if (all[id]) { delete all[id].off; if (!Object.keys(all[id]).length) delete all[id]; }
  store('foes');
}
export function resetMood(id) { const all = mine('moods'), { off } = all[id] || {}; delete all[id]; if (off) all[id] = { off }; store('foes'); }
/** A new one of your own. from: the one it is a copy of. */
export function newMood(from) {
  const id = `own-${uid()}`, m = from && mood(from);
  const base = m ? { name: `${m.name} (copy)`, icon: m.icon, aim: m.aim, does: { ...m.does }, run: { ...m.run }, odds: { ...m.odds }, sw: { ...m.sw }, what: '' }
    : { name: 'My personality', icon: '🎭', aim: 'random', does: { attack: 70, skill: 30, guard: 0, back: 0 }, run: { below: 0.25, hp: 50 }, odds: { none: 0, animal: 0, low: 20, average: 20, high: 20 }, sw: { ...NONE }, what: '' };
  state.settings.ownMoods = { ...ownMoods(), [id]: structuredClone(base) };
  store('settings');
  return id;
}
export function deleteMood(id) { ownMoods()[id].gone = true; store('settings'); }

// ---------- traits ----------
const ownTraits = () => state.settings.ownTraits || {};
const numbers = (sw) => Object.entries(STATS).filter(([k]) => sw?.[k]).map(([k, l]) => `${sw[k] > 0 ? '+' : '−'}${Math.abs(sw[k])} ${l}`).join(', ');
/** One of your own by id, or null. text has its Sword World numbers when sw. */
export function ownTrait(id, sw = false) {
  const t = ownTraits()[id];
  if (!t) return null;
  const n = sw ? numbers(t.sw) : '';
  return { ...t, own: true, sw: { ...NONE, ...t.sw }, text: [t.text, n && `${n}.`].filter(Boolean).join(' ') || 'No description yet.' };
}
/** A trait in words, for the Enemies tab. */
export const trait = (id) => PLAIN_TRAITS[id] || ownTrait(id) || { name: '?', text: '' };
export const traitOff = (id) => !!tune().traits?.[id]?.off;
export const traitIds = () => [...Object.keys(PLAIN_TRAITS), ...Object.keys(ownTraits()).filter((id) => !ownTraits()[id].gone)];
/** Traits that can turn up. */
export const traitsOn = () => traitIds().filter((id) => !traitOff(id));
export function setTraitOff(id, off) { const all = mine('traits'); if (off) all[id] = { off: true }; else delete all[id]; store('foes'); }
export function newTrait() {
  const id = `own-${uid()}`;
  state.settings.ownTraits = { ...ownTraits(), [id]: { name: 'My trait', text: '', sw: { ...NONE } } };
  store('settings');
  return id;
}
export function setTrait(id, changes) { const t = ownTraits()[id]; Object.assign(t, changes, changes.sw ? { sw: { ...t.sw, ...changes.sw } } : {}); store('settings'); }
export function deleteTrait(id) { ownTraits()[id].gone = true; store('settings'); }

// ---------- Rare and Legendary in Sword World ----------
export const tierMods = (tier) => tune().tiers?.[tier] || {};
export function setTier(tier, key, n) { (mine('tiers')[tier] ??= {})[key] = n; store('foes'); }

/** Back to the built-in numbers. part: 'moods' | 'traits' | 'tiers'. What you made yourself stays. */
export function reset(part) { if (state.foes?.tune) delete state.foes.tune[part]; store('foes'); }

// ---------- the job board ----------
export const JOB_NUMBERS = {
  size: { name: 'Notices on a board', def: 5, min: 3, max: 10 },
  npc: { name: 'From an NPC you know, %', def: 75, min: 0, max: 100, what: 'Rolled twice for each board.' },
  place: { name: 'Set in a place you have, %', def: 25, min: 0, max: 100 },
  ends: { name: 'From a loose end, %', def: 100, min: 0, max: 100, what: 'Once for each board, when there is one.' },
  raxia: { name: 'A Raxia Life request, %', def: 50, min: 0, max: 100, sw: true },
  shallow: { name: 'A Shallow Abyss, %', def: 33, min: 0, max: 100, sw: true },
};
export const jobNumber = (k) => state.jobs?.tune?.[k] ?? JOB_NUMBERS[k].def;
export const jobChance = (k) => rollDie(100) <= jobNumber(k);
export function setJobNumber(k, n) { const { min, max } = JOB_NUMBERS[k]; (state.jobs.tune ??= {})[k] = clamp(n, min, max); store('jobs'); }
export function resetJobs(sw) { for (const [k, x] of Object.entries(JOB_NUMBERS)) if (!!x.sw === sw && state.jobs?.tune) delete state.jobs.tune[k]; store('jobs'); }
