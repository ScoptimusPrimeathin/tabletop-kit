// =============================================================
// jobsw.js — what Sword World adds to the job board (v0.8.44)
// -------------------------------------------------------------
// Enemies for a part of a job, the pay, and notices that lead to a
// Raxia Life request or the random Shallow Abyss. Only while the
// Sword World module and its own switch are on. No screen code (see views/jobsw.js) and
// no book text: monsters, requests and pay come from your data file.
//
//   Campaign : on the jobs of state.jobs (jobs.js)
//     jobs.sw = false when switched off (Settings → Sword World)
//     notice.sw = { req: request id } | { shallow: true }
//     job.party = { n, al } when you changed who fights
//     job.pay   = money for each character, once you typed it
//     job.paid  = [character id]
//     part.foes = [{ id, name, n, level, boss, shards }]
//     part.fight = how the fight with them ended: won | lost | fled | other
//     jobs.reqs = requests already taken from the board
//   What a fight gives waits in state.swPlay.pcs[].won, like any other
//   fight, so it is there for End of session after every session.
//
// Page numbers are Core Rulebook I unless they say otherwise.
// =============================================================

import { state, save } from './state.js';
import { pick, rollDie, shuffle } from './rng.js';
import { gameOn } from './games.js';
import { jobChance } from './tune.js';
import * as B from './swbuilder.js';
import * as M from './swmonsters.js';
import * as Q from './swquest.js';
import * as S from './swshallow.js';
import * as F from './swfight.js';
import { personById } from './swextras.js';
import { on as bookOn, bookOf } from './swbooks.js';

/** Its own switch per campaign. Missing = a board from before v0.8.59, where it was always there. */
export const wanted = () => !!state.jobs && state.jobs.sw !== false;
export const on = () => gameOn('swordworld') && wanted();
export const hasMonsters = () => on() && M.monsters().length > 0;
const raxia = () => on() && bookOn('raxia') && Q.data();
const abyss = () => on() && bookOn('abyss') && S.data();
/** A scenario or Shallow Abyss is being played: the Quests screen has room for one. */
export const busy = () => !!(Q.quest() || S.trip());

/** Who fights: every finished character at the party's level, unless you changed it. */
export const partyOf = (j) => j.party || { n: Math.max(1, B.builtPcs().length), al: Q.partyLevel() };

// ---------- enemies ----------
export const sections = (m) => F.tokensFor(m);
/** Not on their own: bosses with a story, and Daemon's Line, which has its own encounters. */
const usable = (m) => m.level != null && !m.about && bookOf(m.src) !== 'line' && !['Friendly', 'Neutral'].includes(m.disposition);
/** The ones closest to a level. */
function near(list, level) {
  const gap = Math.min(...list.map((m) => Math.abs(m.level - level)));
  return list.filter((m) => Math.abs(m.level - level) === gap);
}
const foe = (m, n = 1) => ({ id: m.id, name: m.name, n, level: m.level });

/** Enemies of one type, and how far they are from the levels we want. */
function band(pool, al, n, boss) {
  const top = boss ? al + rollDie(2) : n > 1 ? al + 1 : al;
  const room = Math.min(F.MAX_SIDE, boss && n > 1 ? n + 1 : n);
  const heads = pool.filter((m) => sections(m) <= room);
  if (!heads.length) return null;
  const head = pick(near(heads, top));
  let off = Math.abs(head.level - top);
  const foes = [{ ...foe(head), ...(boss ? { boss: true, shards: raxia() ? Q.bossShards(head.level, n) : 0 } : {}) }];
  const rest = Math.min(n, F.MAX_SIDE) - sections(head);
  if (rest > 0) {
    const others = pool.filter((m) => sections(m) === 1 && m.id !== head.id);
    if (!others.length) return null;
    const m = pick(near(others, al));
    off += Math.abs(m.level - al);
    foes.push(foe(m, rest));
  }
  return { foes, off };
}
/**
 * Enemies for a fight (p. 359-360): as many as the characters and of their
 * level, one of them a level higher. A boss is 1 or 2 levels higher.
 * Sections count as enemies. They are all of one type, so they fit together.
 */
export function suggestFoes({ n, al }, boss = false, type = '') {
  const pool = M.search({ type }).filter(usable);
  let best = null;
  for (const t of shuffle([...new Set(pool.map((m) => m.type))])) {
    const b = band(pool.filter((m) => m.type === t), al, n, boss);
    if (b && (!best || b.off < best.off)) best = b;
    if (best?.off === 0) break;
  }
  return best?.foes || [];
}
/** Another enemy for the same place: near its level, no bigger than it was. */
export function swapFoe(foes, i) {
  const f = foes[i], was = M.byId(f.id), size = was ? sections(was) : 1;
  const pool = M.search().filter((m) => usable(m) && sections(m) <= size && !foes.some((x) => x.id === m.id));
  const alike = pool.filter((m) => m.type === was?.type && Math.abs(m.level - f.level) <= 1);
  const m = alike.length ? pick(alike) : pool.length ? pick(near(pool, f.level ?? 1)) : null;
  return m && { ...f, ...foe(m, f.n) };
}
export const levelsOf = (foes) => foes.reduce((n, f) => n + (f.level || 0) * f.n, 0);
export const shardsOf = (foes) => foes.reduce((n, f) => n + (f.shards || 0), 0);

/**
 * Won at the table instead of on the fight screen: each character gets the
 * levels, the party gets the shards once. Returns a way to take it back.
 */
export function countWin(foes) {
  const pcs = B.builtPcs(), levels = levelsOf(foes), shards = shardsOf(foes);
  const add = (sign) => {
    pcs.forEach((c, i) => {
      const won = { levels: Math.max(0, (c.won?.levels || 0) + sign * levels), shards: Math.max(0, (c.won?.shards || 0) + (i ? 0 : sign * shards)) };
      if (won.levels || won.shards) c.won = won; else delete c.won;
    });
    save('swPlay');
  };
  add(1);
  return () => add(-1);
}

// ---------- pay ----------
/** What Raxia Life pays each character at a level, or null without the book. */
export function usualPay(al) {
  const fits = raxia() ? Q.data().requests.filter((r) => Q.fits(r, al)) : [];
  return fits.length ? Math.max(...fits.map((r) => r.reward)) : null;
}
/** Half when the goal wasn't met (p. 362), nothing when you walked away. */
export function payOf(j) {
  if (j.pay != null) return j.pay;
  const full = usualPay(partyOf(j).al);
  return full == null || !j.done || j.outcome === 'Done' ? full : j.outcome === 'Walked away' ? 0 : full / 2;
}

// ---------- notices from the books ----------
export const requestOf = (n) => (n.sw?.req && raxia() ? Q.data().requests.find((r) => r.id === n.sw.req) || null : null);
/** False for a notice from a book that is switched off now. */
export const offered = (n) => !n.sw || !!(n.sw.shallow ? abyss() : requestOf(n));

/** Up to one request and one Shallow Abyss for a new board. make: makes an ordinary notice. */
export function extraNotices(make) {
  if (!on() || busy() || !B.builtPcs().length) return [];
  const out = [];
  const taken = state.jobs?.reqs || [];
  const list = raxia() ? Q.data().requests.filter((r) => Q.fits(r, Q.partyLevel()) && !taken.includes(r.id)) : [];
  if (list.length && jobChance('raxia')) {
    const r = pick(list);
    const who = personById(r.client)?.name || r.client;
    out.push({ ...make(), title: r.title, client: { npc: '', name: who, role: '' }, why: '', where: '', place: '', offer: '', catch: '', sw: { req: r.id } });
  }
  if (abyss() && jobChance('shallow')) {
    out.push({ ...make(), title: 'Close a Shallow Abyss before it spreads', why: 'It opened a few days ago, and nobody who went in has come back.', where: 'Where the ground split open', place: '', offer: 'What the guild pays for closing one', catch: '', sw: { shallow: true } });
  }
  return out;
}
