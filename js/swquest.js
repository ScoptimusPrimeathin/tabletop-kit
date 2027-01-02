// =============================================================
// swquest.js — Sword World scenarios without a GM (v0.8.11)
// -------------------------------------------------------------
// A request is a row of steps: journey events, a battle on the way,
// an event before the boss, and the climax. This file picks and
// remembers them. No screen code here, and no book text: requests,
// events and enemy tables come from your private data file.
//
//   Global   : state.sw.extras.scenarios = { requests, events,
//                preboss, battles }
//     event  = { id, title, front, opts: [[letter, text]], back:
//                { all, A, B, C }, rolls: [{ on, name, cls, stat, tn,
//                work, instead }], battle }
//              on = the option it belongs to ('' = no choice, '*' = whichever)
//     foe    = { n: number | 'pcs' | 'pcs-1' | 'pcs-2', id, name, boss, lvl }
//   Campaign : state.swPlay.quest = { req, title, al, n (characters),
//                reward, found, xp, notes, steps: [step], own }
//     step   = { kind: journey | battle | preboss | unique | climax,
//                env, ev, seen, pick, rolls, die, foes, done }
//     own    = { boss, text } for a scenario you made yourself
//
// Page numbers are Raxia Life.
// =============================================================

import { save } from './state.js';
import { rollDie } from './rng.js';
import { play } from './swordworld.js';
import * as B from './swbuilder.js';
import * as M from './swmonsters.js';
import { extras } from './swextras.js';

export const data = () => extras()?.scenarios || null;
export const quest = () => play().quest || null;
export const ENVS = { natural: 'Natural environment', urban: 'Urban', barbarous: 'Barbarous', ruins: 'Ruins' };
export const KINDS = { journey: 'Journey event', battle: 'Battle on the way', preboss: 'Before the boss', unique: 'Special event', climax: 'Climax' };

/** Average adventurer level of the party, rounded up (p. 124). */
export function partyLevel(pcs = B.builtPcs()) {
  const levels = pcs.map((c) => B.adventurerLevel(c.build));
  return levels.length ? Math.max(1, Math.ceil(levels.reduce((a, n) => a + n, 0) / levels.length)) : 1;
}
export const request = (q = quest()) => data()?.requests.find((r) => r.id === q?.req) || null;
export const fits = (r, al) => al >= r.al[0] && al <= r.al[1];

const toStep = (s) => { const [kind, env] = s.split(':'); return env ? { kind, env } : { kind }; };

export function start(req, { al, n }) {
  return begin({ req: req.id, title: req.title, reward: req.reward, steps: req.steps.map(toStep) }, al, n);
}
/** A scenario of your own (p. 125): three steps to begin with, change them as you like. */
export function startOwn({ title, reward, boss, text }, { al, n }) {
  return begin({ title, reward, own: { boss, text }, steps: ['journey', 'journey', 'preboss', 'climax'].map(toStep) }, al, n);
}
function begin(q, al, n) {
  play().quest = { al, n, found: 0, xp: 0, notes: '', ...q };
  save('swPlay');
  return play().quest;
}
export function end() { delete play().quest; save('swPlay'); }

/** The first step that isn't done yet, or -1 when all are. */
export const current = (q) => q.steps.findIndex((s) => !s.done);

/** Add a step just before the climax. */
export function addStep(q, step) { q.steps.splice(q.steps.length - 1, 0, toStep(step)); save('swPlay'); }
/** Steps you haven't started can be left out, except the climax. */
export const removable = (s) => s.kind !== 'climax' && !s.done && !s.ev && !s.foes && !s.seen;
export function removeStep(q, i) { if (removable(q.steps[i])) q.steps.splice(i, 1); save('swPlay'); }

// ---------- events ----------
export function eventOf(q, s) {
  if (s.kind === 'unique') return request(q)?.unique || null;
  return (s.kind === 'preboss' ? data().preboss : data().events).find((e) => e.id === s.ev) || null;
}
/** Roll the event: D66 for the journey, one die before the boss. */
export function rollEvent(s) {
  const dice = s.kind === 'preboss' ? [rollDie(6)] : [rollDie(6), rollDie(6)];
  Object.assign(s, { ev: (s.kind === 'preboss' ? 'b' : '') + dice.join(''), rolls: [] });
  delete s.pick; delete s.seen;
  save('swPlay');
}
/** The part of an event you may read now. The rest stays hidden until you choose. */
export function readable(e, s) {
  const back = e.back || {};
  const rolls = (on) => (e.rolls || []).filter((r) => on.includes(r.on));
  if (e.opts?.length && !s.pick) return { back: [], rolls: [], more: false };
  if (!e.opts?.length && !s.seen && back.all) return { back: [], rolls: rolls(['', '*']), more: true };
  return { back: [...(back[s.pick] || []), ...(back.all || [])], rolls: rolls(['', '*', s.pick]), more: false };
}

/** Work out the "ALx100" and "AL+9" in the book's text. */
export function fillIn(text, al) {
  return text
    .replace(/(\d+)?AL ?x ?(\d+)(?!\d)/g, (m, a, n) => (a ? m : `${m} (= ${(al * n).toLocaleString('en-US')})`))
    .replace(/\bAL\+(\d+)/g, (m, n) => `${m} (= ${al + +n})`)
    .replace(/\b1d\+AL\b/g, (m) => `${m} (AL = ${al})`);
}

/**
 * What a character adds to 2d for an event's check: { sv, from }.
 * Several ways to do the same check give the best one. Without the
 * class it is a straight roll, but a fitting work skill still counts.
 */
export function checkValue(b, r) {
  if (!b) return { sv: 0, from: 'no sheet, add your own bonus' };
  const d = B.derive(b);
  const work = (b.work || []).filter((w) => r.work?.includes(w.name)).sort((x, y) => y.level - x.level)[0];
  if (typeof r.cls === 'string') {
    const st = d.stats[r.cls];
    return { sv: st.value + (work?.level || 0), from: [st.name, work && `${work.name} ${work.level}`].filter(Boolean).join(', ') };
  }
  const best = r.cls.map((n) => ({ n, lv: n === 'Adventurer' ? d.level : b.classes[n] || 0 })).sort((x, y) => y.lv - x.lv)[0];
  if (r.instead && work && work.level > best.lv) Object.assign(best, { n: work.name, lv: work.level });
  const plus = r.instead ? 0 : work?.level || 0;
  const own = best.lv ? best.lv + d.mods[r.stat] : 0;
  return { sv: own + plus, from: [best.lv ? `${best.n} ${best.lv}` : `straight roll, no ${r.cls.join(' or ')}`, plus && `${work.name} ${plus}`].filter(Boolean).join(', ') };
}

/** An event's checks for one character: the best way for each name. */
export function checksFor(b, rolls) {
  const out = new Map();
  for (const r of rolls) {
    const v = { r, ...checkValue(b, r) };
    const key = `${r.on} ${r.name}`;
    if (!out.has(key) || out.get(key).sv < v.sv) out.set(key, v);
  }
  return [...out.values()];
}

// ---------- battles ----------
const COUNT = { pcs: 0, 'pcs-1': 1, 'pcs-2': 2 };
/** Turn enemies from a table into { id, name, n, level, boss, shards }. */
export function foesFor(list, n) {
  return list.map((f) => {
    const level = f.lvl ?? M.byId(f.id)?.level ?? null;
    const out = { id: f.id, name: f.name, n: f.n in COUNT ? Math.max(0, n - COUNT[f.n]) : f.n, level };
    if (f.lvl) out.lvl = f.lvl;
    if (f.note) out.note = f.note;
    if (f.boss) Object.assign(out, { boss: true, shards: bossShards(level, n) });
    return out;
  }).filter((f) => f.n > 0);
}
/** A boss has as many Sword Shards as its level, fewer against a small party (p. 125). */
export const bossShards = (level, n) => Math.max(0, (level || 0) - Math.max(0, 4 - n));

const column = (al) => (al <= 2 ? '1-2' : al >= 9 ? '9+' : String(al));
export function rollBattle(q, s, env = s.env) {
  s.env = env;
  s.die = rollDie(6);
  s.foes = foesFor(data().battles[env][column(q.al)][s.die - 1], q.n);
  save('swPlay');
}
/** Show the climax: the boss and its helpers. */
export function openClimax(q, s) {
  const c = request(q)?.climax;
  let list = c?.foes || [];
  if (c?.small && q.n <= 2) list = list.map((f) => (f.boss ? { ...c.small, boss: true } : f)); // "change the boss to…"
  if (q.own?.boss) { const m = M.byId(q.own.boss); if (m) list = [{ n: 1, id: m.id, name: m.name, boss: true }]; }
  s.seen = true;
  s.foes = foesFor(list, q.n);
  save('swPlay');
}
export const finish = (s) => { s.done = true; save('swPlay'); };

/** What the scenario brought each character so far, for the end of the session. */
export function rewards(q) {
  const beaten = q.steps.filter((s) => s.done && s.foes).flatMap((s) => s.foes);
  return {
    levels: beaten.reduce((a, f) => a + (f.level || 0) * f.n, 0),
    g: (q.steps.at(-1).done ? q.reward || 0 : 0) + (q.found || 0),
    xp: q.xp || 0,
    shards: q.paid?.length ? 0 : beaten.reduce((a, f) => a + (f.shards || 0), 0), // the party's, so only once
  };
}
