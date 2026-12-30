// =============================================================
// swalong.js — Fellows who travel with you, outside a fight (v0.8.67)
// -------------------------------------------------------------
// What a Fellow does by the die (checks, healing), getting MP back, and
// their share of the rewards, which goes to the character they were made
// from. The sheet itself: swfellow.js. In a fight: swfight.js.
//
//   Campaign : on the sheet (npc.fellow)
//     slept   hours of sleep that counted today; rested = a race's own
//             ways to recover, done today
//     earned  [{ id, ts, what, xp, g, rep, given }] what came in on
//             adventures; given = it is on the character's sheet already
//
// Rules: Core I p. 196–199 (rewards, one share for each Fellow whether they
// want it or not), p. 203 (MP, Mako Stones). Guardian Fellows don't count
// (Daemon's Line p. 28), so along() leaves them out.
// =============================================================

import { state, save, emit, editCampaign } from './state.js';
import { rollDie, uid } from './rng.js';
import { addLog, addTyped } from './log.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as P from './swplay.js';
import * as U from './swuse.js';
import * as I from './swbag.js';
import * as S from './swswarm.js';
import * as F from './swfellow.js';

/** The Fellows who travel with the party. Empty when the switch is off. */
export const along = () => (F.on() && B.book() ? F.everyone().filter((n) => n.party) : []);
/** "Kaya and Bram" */
export const names = (list = along()) => list.map((n) => n.name).join(list.length === 2 ? ' and ' : ', ');
const keep = () => save('npcs', 'swPlay');

// ---------- MP (p. 203) ----------
const DAY = 6; // hours of sleep that restore something in a day, as for characters
export const mp = (n) => F.mpNow(n.fellow);
export function setMp(n, value) {
  const f = n.fellow; const v = Math.max(0, Math.min(f.mp || 0, value));
  if (v < (f.mp || 0)) f.now = v; else delete f.now;
  save('npcs');
}
const race = (f) => B.book()?.races.find((r) => r.name.toLowerCase() === String(f.race || '').trim().toLowerCase());
export const raceOf = (n) => race(n.fellow) || null;
export const sleeps = (n) => !race(n.fellow)?.noSleep;
/** What their race does instead of sleeping, or on top of it. */
export const ownRests = (n) => (race(n.fellow)?.rests || []).filter((r) => !r.level || n.fellow.level >= r.level);
/** Half of the MP for 3 hours, all of it for 6. */
export const restored = (n, hours) => Math.min((n.fellow.mp || 0) - mp(n), Math.ceil((n.fellow.mp || 0) * hours / 6));
const regain = (n, hours) => { const got = restored(n, hours); setMp(n, mp(n) + got); return got; };
export const sleepLeft = (n) => DAY - (n.fellow.slept || 0);
export function sleep(n, hours) {
  const h = Math.min(hours, sleepLeft(n));
  if (h <= 0 || !sleeps(n)) return 0;
  n.fellow.slept = (n.fellow.slept || 0) + h;
  return regain(n, h);
}
export function ownRest(n, name) {
  const r = ownRests(n).find((x) => x.name === name); const f = n.fellow;
  if (!r || f.rested?.includes(name)) return 0;
  f.rested = [...(f.rested || []), name];
  return regain(n, r.hours);
}
export function newDay(n) { delete n.fellow.slept; delete n.fellow.rested; save('npcs'); }
/** Everyone along sleeps with the party. Returns a line for each who got something back. */
export const sleepAll = (hours, list = along()) => list.map((n) => [n, sleep(n, hours)]).filter(([, got]) => got).map(([n, got]) => `${n.name}: +${got} MP, MP ${mp(n)}/${n.fellow.mp}`);

// ---------- taking something back ----------
/** What a rest, an action or a reward can change, for undo. */
export const snap = () => state.npcs.filter((n) => n.fellow).map((n) => { const f = n.fellow; return { id: n.id, now: f.now ?? null, slept: f.slept ?? null, rested: f.rested ? [...f.rested] : null, earned: (f.earned || []).map((x) => x.id) }; });
export function putBack(list) {
  for (const x of list || []) {
    const f = state.npcs.find((n) => n.id === x.id)?.fellow; if (!f) continue;
    for (const k of ['now', 'slept', 'rested']) if (x[k] == null) delete f[k]; else f[k] = x[k];
    // Something that is on a character's sheet already has to be taken off there first.
    if (f.earned) f.earned = f.earned.filter((y) => x.earned.includes(y.id) || y.given);
  }
  if (list?.length) save('npcs');
}

// ---------- doing something by the die ----------
/** What this number of 1d allows, with the finished numbers. */
export const actsFor = (n, die) => F.asFighter(n).acts.filter((a) => S.rowOf(die).includes(a.r));
/** Are they busy in a fight? Then their MP and actions are over there. */
export const inFight = (n) => !!state.swPlay?.fight?.guards?.some((g) => g.npc === n.id) && state.swPlay.fight.step !== 'end';
export const costOf = (a, count) => (a.mp || 0) * (a.many ? Math.max(1, count) : 1);
export const mostOf = (a) => (a.all || a.many ? 99 : a.most || (a.area ? 99 : 1));
/** Who can be healed. */
export const patients = () => SW.party().filter((c) => c.build?.done && !P.vitals(c.build).dead);
/** Mako Stones the characters could hand over: [{ c (whose gear it is reached from), g, bag }] */
export function stones() {
  const pcs = SW.party().filter((c) => c.build?.done); if (!pcs.length) return [];
  return [...pcs.flatMap((c) => U.stones(U.atHand(c.build, false)).map((g) => ({ c, g, bag: false }))), ...(I.isOn() ? U.stones(I.bag()).map((g) => ({ c: pcs[0], g, bag: true })) : [])];
}
/** How much of a cost a stone pays, and how much is left for the Fellow. */
export function split(cost, stone) { const n = Math.min(cost, stone ? U.stoneOf(stone.g).left || 0 : 0); return { stone: n, own: cost - n }; }

/**
 * Do one of the actions. o: { pcs: who gets it, stone: one of stones(), target: a number to reach }
 * Returns { title, lines, sums, undo }.
 */
export function act(n, a, { pcs = [], stone = null, target = null } = {}) {
  const list = a.do === 'heal' ? pcs : [];
  const cost = costOf(a, list.length); const pays = split(cost, stone);
  if (pays.own > mp(n)) throw new Error(`${n.name} has only ${mp(n)} MP`);
  const row = a.do === 'heal' && a.power != null ? SW.powerRow(a.power) : null;
  if (a.do === 'heal' && a.power != null && !row) throw new Error(`Add the numbers for Power ${a.power} first (Rolls, at the bottom).`);
  const before = snap(); const was = list.map((c) => [c, structuredClone(c.build.now || null)]); const logs = [];
  const at = state.campaigns.active;
  if (a.line) logs.push(addTyped('say', a.line, `npc:${n.id}`));
  setMp(n, mp(n) - pays.own);
  const rec = pays.stone ? U.drain(stone.c.build, stone.g, pays.stone) : null;
  if (rec) B.touch(stone.c);
  const lines = []; const sums = [];
  for (const c of list) {
    const roll = row && SW.damage({ row, crit: null, extra: a.x || 0, roll: () => [rollDie(6), rollDie(6)] });
    const got = roll ? (roll.fumble ? 0 : Math.max(0, roll.total)) : a.x || 0;
    P.heal(c.build, got); B.touch(c);
    const v = P.vitals(c.build);
    lines.push(roll?.fumble ? `${c.name}: double 1s, no healing` : `${c.name}: +${got} HP, HP ${v.hp}/${v.maxHp}`);
    if (roll) sums.push(`${c.name}: ${roll.rolls.map((x) => `[${x.dice.join(', ')}]`).join(' ')} on Power ${a.power}${roll.fumble ? '' : ` gives ${roll.table}, ${SW.signed(a.x || 0)} from the table = ${got}`}`);
  }
  if (!list.length) {
    if (a.v != null) lines.push(`${a.n}: ${a.v}${target == null ? '' : a.v >= target ? ` against ${target}, success` : ` against ${target}, failure`}`);
    const more = [a.power != null && a.do !== 'heal' && `Power ${a.power} ${SW.signed(a.x || 0)}`, a.text].filter(Boolean).join('. ');
    if (more || !lines.length) lines.push(more || a.n);
  }
  const paid = [pays.own && `${pays.own} MP`, pays.stone && `${pays.stone} from a Mako Stone${rec.broke ? ', which shatters' : ''}`].filter(Boolean).join(' and ');
  if (paid) sums.push(`Paid: ${paid}. ${n.name} has ${mp(n)} of ${n.fellow.mp || 0} MP`);
  logs.push(addLog('track', `${n.name}${list.length ? ` uses ${a.n}` : ''}: ${lines.join('. ')}`, sums.join('\n')));
  keep(); emit();
  return {
    title: a.n, lines, sums,
    undo() {
      if (state.campaigns.active !== at) return;
      putBack(before);
      for (const [c, now] of was) { if (now) c.build.now = now; else delete c.build.now; B.touch(c); }
      if (rec) { U.putBack(stone.c.build, rec); B.touch(stone.c); }
      state.log = state.log.filter((e) => !logs.includes(e)); save('log');
      keep(); emit();
    },
  };
}

// ---------- their share (p. 198) ----------
const NUMBERS = ['xp', 'g', 'rep'];
/** Remember what a Fellow earned. XP and money only when their sheet says they want it, reputation always. */
export function earn(n, { what, xp = 0, g = 0, rep = 0 }) {
  const f = n.fellow;
  const x = { id: uid(), ts: Date.now(), what, ...(f.xp && xp ? { xp } : {}), ...(f.pay && g ? { g } : {}), ...(rep ? { rep } : {}) };
  if (!NUMBERS.some((k) => x[k])) return null;
  (f.earned ??= []).push(x); save('npcs');
  return x;
}
export const waiting = (n) => (n.fellow.earned || []).filter((x) => !x.given);
export const total = (list) => Object.fromEntries(NUMBERS.map((k) => [k, list.reduce((a, x) => a + (x[k] || 0), 0)]));
export const amounts = (x) => [x.xp && `+${x.xp.toLocaleString('en-US')} XP`, x.g && `+${x.g.toLocaleString('en-US')}G`, x.rep && `${SW.signed(x.rep)} reputation`].filter(Boolean).join(', ');
export function forget(n, id) { n.fellow.earned = n.fellow.earned.filter((x) => x.id !== id); save('npcs'); emit(); }

/**
 * Put everything that waits on the sheet of the character the Fellow was made
 * from, also in another campaign. Without such a character it is only ticked
 * off. Returns a function that takes it back, or null when the character is gone.
 */
export async function handOver(n) {
  const list = waiting(n); const { from } = n.fellow; const home = state.campaigns.active; const ids = [];
  const edit = (fn) => editCampaign(from.camp, (d) => {
    const c = d.swPlay?.pcs?.find((x) => x.id === from.pc);
    if (!c?.build) return false;
    fn(c);
    if (from.camp === state.campaigns.active) B.touch(c);
    return true;
  });
  if (from) {
    const ok = await edit((c) => { for (const x of list) ids.push(P.post(c.build, { what: `${x.what} (as a Fellow)`, xp: x.xp, g: x.g, rep: x.rep }).id); });
    if (!ok) return null;
  }
  list.forEach((x) => { x.given = true; });
  save('npcs'); emit();
  return async () => {
    if (state.campaigns.active !== home) return;
    if (from) await edit((c) => { for (const id of ids) P.unpost(c.build, id); });
    list.forEach((x) => { delete x.given; });
    save('npcs'); emit();
  };
}
