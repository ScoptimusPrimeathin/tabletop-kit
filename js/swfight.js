// =============================================================
// swfight.js — Sword World fights (v0.8.29)
// -------------------------------------------------------------
// Simplified Combat (Core Rulebook I p. 118–146) for your characters with a
// sheet against monsters from the library. No screen code here. The app
// does the arithmetic; you decide what everyone does.
//
//   Campaign : state.swPlay.fight, until you close it:
//     id, step   'setup' | 'before' | 'place' | 'on' | 'end'
//     round, side ('pc' | 'foe', whose turn it is), first (who won initiative)
//     turn       id of the token that is acting, or null
//     seq, who   number and name of the last turn in the log
//     pre        lines from before the fight (knowledge, initiative), for the log
//     quest      started from a quest, which counts the monsters itself
//     job        { id, entry } of the job (jobs.js) and part it began from
//     tokens     [{ id, side, name, area ('pc' | 'front' | 'foe'), pc | mon,
//                   group, part, main, hp, maxHp, mp, maxMp, shards, dice,
//                   began, acted, moved, prep, fled, out, fx,
//                   did: { attack, cast, other } major actions this turn, and
//                        feats: [ids] declared this turn, double: after Double Cast,
//                   spells: { [name]: round last cast } }]
//                A character's HP and MP stay on the sheet, nowhere else.
//                Each section of a monster is a token; group ties them together.
//     fx         [{ id, name, text, left, by, mod }]: a reminder. left = rounds
//                (null = the whole fight), counted when `by` starts a turn.
//                From declared feats (v0.8.34) also: foe { id, acc, dmg } only
//                against that enemy, tillHit = gone once an attack hits,
//                reroll = a failed Evasion is rolled again, with this bonus.
//                cond = id of a condition such as invisible (swcond.js, v0.8.78)
//                mod.mdef = less magic damage, plus = maximum HP raised (swuse.js).
//     plunder    [{ name, items }] taken with Plunder, given out at the end
//     handed     [{ id, by, to, uid, name }] held out to someone, who hasn't taken it
//                yet; until then it stays where it was (v0.8.46)
//     lead, hurts, focus, and on tokens mood, nerve, run, used, plan: how the enemies
//                act, only with its switch on (swtactics.js, v0.8.55)
//     rareRoll, rareDone, and rare on tokens: Rare and Legendary enemies (swrare.js, v0.8.58).
//                A reminder with dot = that much damage each time it counts down
//     hist       snapshots for Undo; took = items used in that step (v0.8.42),
//                or { moved } when one changed hands
//     over       what the finished fight gave (see finish)
//     line       a fight from the Travel screen (Daemon's Line): { swarm: id,
//                lord, plus, event }, see fought() in swline.js. In the Prologue:
//                { pro: 'swarm' | 'boss', allies, with, more, count }, see swprologue.js
//     guards     [{ n (name), mp, max, day (its once-a-day action was used), did (round), die, aim }]
//                Guardian Fellows: not tokens, because nobody can target them.
//                Other Fellows too (v0.8.66), with npc (their card), acts (their table
//                when they joined, swfellow.js) and resting (sits out until after this round)
//     count      someone the Prologue makes you protect: { left: [numbers], one, many, fell, p,
//                last: { die, total, hit }, lost }, one roll at the end of each round (v0.8.68)
//   A token of your side with mon instead of pc is an ally, such as a train guard: it uses the
//   monster's numbers, and you act for it (v0.8.68).
//     away       how everyone got away: 'escape' | the name of the action
//   made on such a token: a golem or undead, { by (character), id, items, cmd, type }; fam and form: a
//   familiar outside its master's reach, whose damage its master takes; under = fell below 0 HP.
//   goods in a snapshot: the gear before an Instant Golem (v0.8.79, swmade.js)
//   arena       a match in the Arena (v0.8.80), see swarena.js. On a token: init = more Initiative
//   state.swPlay.pcs[].won = { levels, shards }, for "End of session"
//   Global   : settings.swHideStats = true: a failed knowledge check hides the
//              monster's numbers (the book's rule, p. 382)
//
// In the log a fight is a few entries of kind 'fight':
//   { fight: id, mark: 'start' | 'end' } or { fight: id, round, cont, turns:
//   [{ seq, who, lines, hi, more }] }, where hi are the bits worth a place in the
//   title, and more = { [number of the line]: [the sums behind it] } (v0.8.30;
//   older fights have the numbers in the line itself).
// =============================================================

import { state, save, emit } from './state.js';
import { uid, rollDie, pick } from './rng.js';
import { addLog } from './log.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as P from './swplay.js';
import * as M from './swmonsters.js';
import * as L from './swlibrary.js';
import * as D from './swdaemon.js';
import { payMajor } from './swabyss.js';
import * as UP from './swupgrade.js';
import { collect, takeBack, label } from './swloot.js';
import { endCombat } from './swfield.js';
import * as Fate from './swfate.js';
import * as Feats from './swdeclare.js';
import * as U from './swuse.js';
import * as I from './swbag.js';
import * as S from './swswarm.js';
import { tire } from './swline.js';
import * as T from './swtactics.js';
import * as R from './swrare.js';
import * as AR from './swarena.js';
import * as C from './swcond.js';
import * as MK from './swmade.js';

export const MAX_SIDE = 8;      // tokens a side
const MAX_UNDO = 20;
const WITHDRAW = -4;            // p. 139: Evasion after "Prepare to withdraw", and after a full move
export const AREAS = { foe: 'Enemy rear', front: 'Front line', pc: 'Our rear' };
export const RESIST = { eva: 'Evasion', fort: 'Fortitude', will: 'Willpower' };
export const MODS = { acc: 'Accuracy', eva: 'Evasion', dmg: 'Damage', def: 'Defense', res: 'Fort. and Will.' };
/** Those, and the ones only declared feats set. */
export const MOD_NAMES = { ...MODS, fort: 'Fortitude', will: 'Willpower', cast: 'Casting', mdef: 'Magic damage taken off' };

const { signed } = SW;
const store = () => save('swPlay');
export const fight = () => state.swPlay?.fight || null;
export const byId = (id) => fight()?.tokens.find((t) => t.id === id) || null;
export const pcOf = (t) => (t.pc ? SW.play().pcs.find((c) => c.id === t.pc) || null : null);
export const monOf = (t) => (t.fam ? MK.asMonster(t.form) : t.made ? MK.version(M.byId(t.mon), t.made, t.label) : t.mon ? M.byId(t.mon) : null);
export const partOf = (t) => monOf(t)?.parts[t.part] || null;
export const sideOf = (side) => fight().tokens.filter((t) => t.side === side);
const other = (side) => (side === 'pc' ? 'foe' : 'pc');

// ---------------------------------------------------------------
// Numbers of a token
// ---------------------------------------------------------------
/** { hp, maxHp, mp, maxMp } of anyone. hp is null for a monster without a number. */
export function vit(t) {
  if (t.fam) { const m = masterOf(t); return m ? { ...vit(m), mp: null, maxMp: null } : { hp: 0, maxHp: 0, mp: null, maxMp: null, out: true }; } // no HP of its own
  if (!t.pc) return { hp: t.hp, maxHp: t.maxHp, mp: t.mp, maxMp: t.maxMp };
  const c = pcOf(t);
  return c?.build ? P.vitals(c.build) : { hp: 0, maxHp: 0, mp: null, maxMp: null, out: true };
}
/** Who made this golem or undead, or whose familiar it is: a token, or null. */
export const masterOf = (t) => fight()?.tokens.find((x) => x.pc && x.pc === (t.fam || t.made?.by)) || null;
/** Can't act any more. */
export function down(t) {
  const v = vit(t);
  return !!(t.fled || t.out || v.out || v.dead || (t.pc ? v.hp <= 0 : v.hp != null && v.hp <= 0));
}
export const alive = (side) => sideOf(side).filter((t) => !down(t));
const fxSum = (t, key) => t.fx.reduce((n, x) => n + (x.mod?.[key] || 0), 0);

/** Fortitude and Willpower rise with Sword Shards (p. 385). */
const shardBonus = (n) => (n > 15 ? 4 : n > 10 ? 3 : n > 5 ? 2 : n > 0 ? 1 : 0);

/** What a number is made of: [['Fighter level', 2], …]. */
const sum = (parts) => parts.reduce((n, [, x]) => n + x, 0);
const fxParts = (t, key) => t.fx.filter((x) => x.mod?.[key]).map((x) => [x.name, x.mod[key]]);
/** The parts behind a number of the sheet, or the plain number when they don't add up to it (you changed it yourself). */
const partsFor = (parts, total, name) => (parts && sum(parts) === total ? parts : [[name, total]]);

/** The Standard Value to defend with, in parts, with reminders counted in; null when the book gives none. */
function guardParts(t, kind) {
  const plus = [...fxParts(t, kind), ...(kind === 'eva' ? [] : fxParts(t, 'res'))];
  if (t.pc) {
    const c = pcOf(t);
    if (!c?.build) return null;
    const { value, parts } = B.derive(c.build).stats[kind];
    return [...partsFor(parts, value, RESIST[kind]), ...plus];
  }
  if (t.fam && kind !== 'eva') return masterOf(t) ? guardParts(masterOf(t), kind) : null; // Resistance Sharing (p. 433)
  const base = kind === 'eva' ? partOf(t)?.eva : monOf(t)?.[kind];
  return base == null ? null : [[RESIST[kind], base], ['Sword Shards', kind === 'eva' ? 0 : shardBonus(t.shards)], ...(kind === 'eva' ? R.evaParts(t) : []), ...plus];
}
export function guard(t, kind) { const parts = guardParts(t, kind); return parts && sum(parts); }
export function defense(t) {
  const c = pcOf(t);
  return Math.max(0, (t.pc ? (c?.build ? B.derive(c.build).stats.def.value : 0) : (partOf(t)?.def || 0) + R.defPlus(t)) + fxSum(t, 'def'));
}

/** What the Weak Point adds, once found this session: { acc, phys, magic, type, n, text }. */
export function weakness(m, shown_ = false) {
  if (!m?.weakPoint || /^none$/i.test(m.weakPoint) || (!shown_ && M.known()[m.id]?.weak !== M.sessionId())) return null;
  const text = m.weakPoint;
  const n = +(text.match(/\+\s*(\d+)/)?.[1] || 0);
  const kind = /accuracy/i.test(text) ? 'acc' : /physical/i.test(text) ? 'phys' : /magic/i.test(text) ? 'magic' : '';
  const type = kind ? '' : text.match(/\b(fire|water|ice|wind|earth|lightning|energy|bludgeoning|slashing)\b/i)?.[1].toLowerCase() || '';
  return { kind, type, n, text };
}
/** The Weak Point's bonus for an attack: { acc, dmg }. type: the damage type of a spell. */
export function weakBonus(t, { magic = false, type = '' } = {}) {
  if (t.made || t.fam) return { acc: 0, dmg: 0 }; // yours, and the enemies haven't studied it
  const twice = t.fx.some((x) => x.weak) ? 2 : 1; // exposed by a Guardian Fellow
  const w = weakness(monOf(t), twice > 1);
  if (!w) return { acc: 0, dmg: 0 };
  const fits = w.kind === (magic ? 'magic' : 'phys') || (w.type && String(type || '').toLowerCase().includes(w.type));
  return { acc: w.kind === 'acc' ? w.n * twice : 0, dmg: fits ? w.n * twice : 0 };
}
/** Numbers of this monster on screen? */
export const statsShown = (m) => !m || !state.settings.swHideStats || M.statsKnown(m);
/** The same for a token: your own side has nothing to hide. */
export const seen = (t) => t.side === 'pc' || statsShown(monOf(t));

const has = (t, feat, re) => {
  if (!t.pc) return re.test(monOf(t)?.skills || '');
  const c = pcOf(t);
  return !!c?.build && B.derive(c.build).known.some((k) => k.id === feat);
};

/** Who can't see whom (Core II p. 69). Someone without sight takes everybody for invisible. */
export const sees = (t, x) => t === x || (!C.blinded(t) && !(C.hidden(x) && C.bySight(monOf(t))));
const UNSEEN = -4;
/** The penalty for an invisible opponent. A blind one has it already, as part of the condition. */
const unseen = (t, x) => [...(!C.blinded(t) && !sees(t, x) ? [['invisible opponent', UNSEEN]] : []), ...(t.area === x.area ? t.fx.filter((y) => y.fly).map((y) => [y.name, y.fly]) : [])]; // and in the air, against melee
/** Give these tokens a condition, or take it away again. */
export function setCond(ids, id, on) {
  change(() => {
    const x = C.byId(id); const list = ids.map(byId);
    for (const t of list) {
      t.fx = t.fx.filter((y) => !(y.cond && (y.cond === id || (on && x.only && C.byId(y.cond)?.only === x.only))));
      const off = on && C.immune(x, { build: pcOf(t)?.build, mon: monOf(t) });
      if (on) t.fx.push({ id: uid(), name: x.name, text: off || x.text, left: null, by: '', mod: off ? {} : { ...x.mod }, cond: id, ...(off ? { off: true } : {}) });
    }
    note(`${list.map((t) => t.name).join(', ')}: ${on ? x.name.toLowerCase() : `no longer ${x.name.toLowerCase()}`}`);
  });
}

// ---------------------------------------------------------------
// The log
// ---------------------------------------------------------------
const mine = (f = fight()) => state.log.filter((e) => e.fight === f.id);

/** Title and text of a round, worked out from its turns. */
export function retitle(e) {
  const hi = e.turns.flatMap((t) => t.hi);
  const shown = hi.slice(0, 3);
  e.title = `Round ${e.round}${e.cont ? ' (continued)' : ''}: ${shown.join(' · ') || 'nobody is hurt'}${hi.length > shown.length ? ` · +${hi.length - shown.length} more` : ''}`;
  e.body = e.turns.map((t) => `**${t.who || 'Changes'}:** ${t.lines.join('\n')}`).join('\n');
}

/** Write a line under the turn that is going on. hi: a few words for the round's title. more: the sums behind the line. */
function note(line, hi = '', more = null) {
  const f = fight();
  if (f.step !== 'on') return;
  const who = f.actor || byId(f.turn)?.name || '';
  if (f.who !== who) { f.seq++; f.who = who; }
  let e = state.log.at(-1);
  if (!(e?.fight === f.id && e.turns && e.round === f.round)) {
    const cont = state.log.some((x) => x.fight === f.id && x.round === f.round);
    e = Object.assign(addLog('fight', ''), { fight: f.id, round: f.round, cont, turns: [] });
  }
  let t = e.turns.at(-1);
  if (t?.seq !== f.seq) e.turns.push(t = { seq: f.seq, who, lines: [], hi: [] });
  t.lines.push(line);
  if (more?.length) (t.more ??= {})[t.lines.length - 1] = more;
  if (hi) t.hi.push(hi);
  retitle(e);
  save('log');
}

/** How many lines and highlights the last turn has, so that Undo can cut back to it. */
function logPlace(f) {
  const parts = mine(f).flatMap((e) => e.turns || []).filter((t) => t.seq === f.seq);
  return { lines: parts.reduce((n, t) => n + t.lines.length, 0), hi: parts.reduce((n, t) => n + t.hi.length, 0) };
}
function cutLog(f, { lines, hi }) {
  const gone = new Set();
  for (const e of mine(f)) {
    if (e.mark === 'end' || (e.mark === 'start' && f.step !== 'on')) gone.add(e.id);
    if (!e.turns) continue;
    e.turns = e.turns.filter((t) => t.seq <= f.seq);
    for (const t of e.turns.filter((x) => x.seq === f.seq)) {
      t.lines = t.lines.slice(0, lines); lines -= t.lines.length;
      for (const i of Object.keys(t.more || {})) if (+i >= t.lines.length) delete t.more[i];
      t.hi = t.hi.slice(0, hi); hi -= t.hi.length;
    }
    e.turns = e.turns.filter((t) => t.lines.length);
    if (e.turns.length) retitle(e); else gone.add(e.id);
  }
  state.log = state.log.filter((e) => !gone.has(e.id));
  save('log');
}

/**
 * Cut a round's entry in two after one of its turns, so that a line you add
 * can stand between them. Returns the id of the entry to put it after.
 */
export function splitRound(id, seq) {
  const i = state.log.findIndex((e) => e.id === id);
  const e = state.log[i];
  const at = e.turns.findIndex((t) => t.seq === seq) + 1;
  if (at > 0 && at < e.turns.length) {
    const rest = { ...e, id: uid(), cont: true, turns: e.turns.slice(at) };
    delete rest.star;
    e.turns = e.turns.slice(0, at);
    retitle(e); retitle(rest);
    state.log.splice(i + 1, 0, rest);
    save('log');
  }
  return id;
}

// ---------------------------------------------------------------
// Undo
// ---------------------------------------------------------------
/** Call before anything changes. */
function step() {
  const f = fight();
  const { hist, ...rest } = f;
  hist.push(structuredClone({
    f: rest, log: logPlace(f),
    pcs: sideOf('pc').map(pcOf).filter(Boolean).map((c) => ({ id: c.id, now: c.build?.now || null, fails: c.fails, tired: c.tired, won: c.won || null, up: UP.state(c.build) })),
  }));
  if (hist.length > MAX_UNDO) hist.shift();
}
export const canUndo = () => !!fight()?.hist.length;
export function undo() {
  const { hist } = fight();
  const s = hist.pop();
  if (!s) return;
  last = null;
  if (fight().step === 'end') takeBack(fight().id);
  if (s.goods) { const b = pc(s.goods.pc)?.build; if (b) { b.gear = s.goods.gear; if (s.goods.used) b.used = s.goods.used; else delete b.used; } }
  for (const { pc: id, rec, moved } of [...(s.took || [])].reverse()) { const c = pc(id); if (moved) giveBack(moved); else if (c?.build) U.putBack(c.build, rec); }
  state.swPlay.fight = { ...s.f, hist };
  for (const x of s.pcs) {
    const c = SW.play().pcs.find((y) => y.id === x.id);
    if (!c?.build) continue;
    if (x.now) c.build.now = x.now; else delete c.build.now;
    UP.setState(c.build, x.up);
    c.fails = x.fails;
    if (x.tired === undefined) delete c.tired; else c.tired = x.tired;
    if (x.won) c.won = x.won; else delete c.won;
    B.touch(c);
  }
  cutLog(fight(), s.log);
  store(); emit();
}
/** Run a change with Undo, saving and a redraw around it. */
function change(fn) {
  step();
  const out = fn();
  AR.tide();
  store(); emit();
  return out;
}

// ---------------------------------------------------------------
// The dice of the last action, for Change Fate (swfate.js)
// ---------------------------------------------------------------
// Every roll of an action has a name (key). To turn one over, the action is
// undone and played again: all the other dice stay as they were, and only what
// wasn't rolled before (the damage of an attack that now hits) is new.
// Not saved: after closing the app the roll stands.
let last = null;  // { at: its Undo snapshot, again: plays it again, rolls: Map, offers, fates }
let dice = { kept: new Map(), rolls: new Map(), offers: [], fates: [] };
let next = null;  // what the action played again starts from

/** Like change(), for anything with dice in it. again: the same action once more, with fresh tokens. */
function play(again, fn) {
  dice = { kept: next?.kept || new Map(), rolls: new Map(), offers: [], fates: next?.fates || [] };
  next = null;
  const mine = dice;
  const out = change(() => {
    mine.fates.forEach((x) => { const c = pc(x.pc); Fate.setUsed(c); B.touch(c); });
    return fn();
  });
  last = { at: fight().hist.at(-1), again, ...mine };
  return out;
}
const pc = (id) => SW.play().pcs.find((c) => c.id === id);
/** The value for a key: kept from before, or new. */
function rolled(key, make) { const v = dice.kept.has(key) ? dice.kept.get(key) : make(); dice.rolls.set(key, v); return v; }
const two6 = (key) => rolled(key, () => [rollDie(6), rollDie(6)]);
const one6 = (key) => rolled(key, () => rollDie(6));
/** Someone at random, the same one again if they are still in the list. */
const pickOne = (key, list) => { const id = rolled(key, () => pick(list).id); const x = list.find((y) => y.id === id); if (x) return x; const y = pick(list); dice.rolls.set(key, y.id); return y; };
const fateOf = (key) => dice.fates.find((x) => x.key === key);
const turnedBy = (key) => fateOf(key)?.bonus || 0;

/** Offer to turn a roll over. was, then: what it gives now and what it would give. */
const offer = (c, key, what, from, was, then) => dice.offers.push({ pc: c.id, name: c.name, key, what, from, to: Fate.flip(from), was, then });
/**
 * The same for a check, if turning it helps. words(r) says what the turned
 * check would do, or '' when it changes nothing.
 */
function offerCheck(c, key, what, r, was, words, kind = 'contest') {
  if (!Fate.ready(c) || !r.dice || fateOf(key)) return;
  const x = SW.judge(Fate.flip(r.dice), { sv: r.sv + (r.tired || 0) + Fate.bonus(c), kind, target: r.target ?? null });
  const then = x.auto === 'failure' ? '' : words(x);
  if (then) offer(c, key, what, r.dice, was, then);
}
/** The last roll on the Power Table. args: what SW.damage() got; hp(table, crit) → "12 damage". */
function offerPower(c, key, what, args, roll, was, hp) {
  const i = roll.rolls.length - 1;
  const from = roll.rolls[i].dice;
  if (!Fate.ready(c) || fateOf(`${key}:${i}`)) return;
  const x = SW.damage({ ...args, roll: (n) => (n === i ? Fate.flip(from) : roll.rolls[n].dice), turned: (n) => (n === i ? Fate.bonus(c) : roll.rolls[n].turned || 0), most: i + 1 });
  if (x.fumble || x.table <= roll.table) return;
  const crit = x.rolls[i].crit && !(args.most <= i + 1);
  offer(c, `${key}:${i}`, what, from, was, `${hp(x.table, x.rolls.some((y) => y.crit))}${crit ? ' and a critical, so the damage dice are rolled again on top' : ''}`);
}
/** What can be turned over in the last action, one line for each roll. */
export const fates = () => (fight() && last && last.at === fight().hist.at(-1) ? last.offers.filter((x) => { const c = pc(x.pc); return c && Fate.ready(c); }) : []);
export function changeFate(x) {
  const c = pc(x.pc); const { again, rolls } = last;
  next = { kept: new Map(rolls).set(x.key, x.to), fates: [...last.fates, { key: x.key, pc: x.pc, name: x.name, from: x.from, to: x.to, bonus: Fate.bonus(c) }] };
  undo();
  return again();
}

// ---------------------------------------------------------------
// Setting up
// ---------------------------------------------------------------
export function start(foes = [], quest = false, job = null, line = null) {
  SW.play().fight = { id: uid(), step: 'setup', round: 0, side: 'pc', first: null, turn: null, seq: 0, who: null, pre: [], tokens: [], hist: [], ...(quest ? { quest } : {}), ...(job ? { job } : {}), ...(line ? { line } : {}) };
  for (const c of B.builtPcs().slice(0, line?.pro ? MAX_SIDE - 2 : 2)) togglePc(c.id);
  for (const x of line?.allies || []) addAlly(x);
  const left = foes.filter((f) => { const n = fight().tokens.length; const ok = addMonster(f.id, f.n || 1, f.shards || 0); if (f.boss) fight().tokens.slice(n).forEach((t) => { t.boss = true; }); return !ok; });
  if (line?.plus) sideOf('foe').forEach((t) => addFx(t, { name: 'Wrath of the Lord', text: 'all checks', mod: { acc: line.plus, eva: line.plus, res: line.plus, cast: line.plus } }));
  if (line?.with && S.met().some((g) => g.n === line.with)) toggleGuard(line.with);
  measure(); store(); emit();
  return left;
}
/** Someone with a monster's numbers on your side. They roll dice like a character. x: { mon, name, hp, mp } */
function addAlly(x) {
  const p = M.byId(x.mon)?.parts[0];
  if (p && sideOf('pc').length < MAX_SIDE) fight().tokens.push(token({ side: 'pc', mon: x.mon, group: uid(), part: 0, name: x.name, ally: x.i, main: false, shards: 0, hp: x.hp ?? p.hp, maxHp: p.hp, mp: x.mp ?? p.mp, maxMp: p.mp, dice: true }));
}

// ---------- golems, undead and familiars (swmade.js) ----------
/** What this character could have beside them here: [{ id, name, on, sections, why }]. id 'familiar' = the familiar. */
export function companions(c) {
  const b = c.build; const { tokens } = fight();
  const list = MK.creatures(b).filter((x) => x.how !== 'instant' || tokens.some((t) => t.made?.id === x.id)).map((x) => {
    const on = tokens.some((t) => t.made?.id === x.id); const n = MK.bodyOf(x).filter((s) => s.hp > 0).length;
    return { id: x.id, name: MK.nameOf(x), on, sections: n, why: on ? '' : !MK.ready(x) ? 'It is out of action' : sideOf('pc').length + n > MAX_SIDE ? 'No room' : '' };
  });
  const f = MK.familiar(b); const on = tokens.some((t) => t.fam === c.id);
  if (f) list.push({ id: 'familiar', name: MK.familiarName(f), on, sections: 1, why: on || sideOf('pc').length < MAX_SIDE ? '' : 'No room' });
  return list;
}
const tellFamiliar = (pcId, away) => { const c = pc(pcId); const n = c?.build?.now?.familiar; if (!n) return; if (away) n.away = true; else delete n.away; B.touch(c); };
function bring(c, id, area = 'front') {
  const f = fight();
  if (id === 'familiar') {
    const x = MK.familiar(c.build);
    f.tokens.push(token({ side: 'pc', fam: c.id, form: x.id, group: uid(), part: 0, name: MK.familiarName(x), main: false, shards: 0, hp: null, maxHp: null, mp: null, maxMp: null, dice: true, area }));
    tellFamiliar(c.id, true);
    return;
  }
  const x = MK.creature(c.build, id); const group = uid(); const name = MK.nameOf(x);
  const made = { by: c.id, id, items: structuredClone(x.items), cmd: x.cmd, ...(x.type ? { type: x.type } : {}) };
  for (const s of MK.bodyOf(x).filter((y) => y.hp > 0)) {
    const t = token({ side: 'pc', mon: x.mon, made, group, part: s.part, label: s.label, name: s.label ? `${name}: ${s.label}` : name, main: false, shards: 0, hp: s.hp, maxHp: s.maxHp, mp: M.byId(x.mon).parts[s.part].mp ?? null, maxMp: M.byId(x.mon).parts[s.part].mp ?? null, dice: true, area });
    const less = MK.coating(x, s.label);
    if (less) t.fx.push({ id: uid(), name: MK.itemById('shimmering-onyx').name, text: '', left: null, by: '', mod: { mdef: less } });
    f.tokens.push(t);
  }
}
/** Bring a creature or familiar along, or leave it out. During the fight it counts for Undo and the log. */
export function toggleCompanion(c, id) {
  const it = companions(c).find((x) => x.id === id);
  if (!it || it.why) return;
  const is = (t) => (id === 'familiar' ? t.fam === c.id : t.made?.id === id);
  const go = () => {
    if (!it.on) { bring(c, id, fight().tokens.find((t) => t.pc === c.id)?.area); return; }
    if (id !== 'familiar') keepMade(c.id, id); else tellFamiliar(c.id, false);
    fight().tokens = fight().tokens.filter((t) => !is(t));
  };
  if (fight().step !== 'on') { go(); measure(); store(); emit(); return; }
  change(() => { go(); note(id === 'familiar' ? `${it.name} ${it.on ? `is back with ${c.name}` : `leaves ${c.name}'s side`}` : `${it.name} ${it.on ? 'leaves the fight' : 'joins the fight'}`); });
}
/** HP missing go back to the sheet, and who was destroyed is marked there. */
function keepMade(by = '', only = '') {
  const over = !only;
  for (const t of sideOf('pc').filter((x) => x.pc && (!by || x.pc === by))) {
    const c = pcOf(t); let any = false;
    for (const x of MK.creatures(c?.build)) {
      const mine = fight().tokens.filter((y) => y.made?.id === x.id);
      if (!mine.length || (only && x.id !== only)) continue;
      mine.forEach((y) => MK.setHp(x, y.label || '', y.hp)); any = true;
      if (MK.bodyOf(x).every((s) => s.hp <= 0)) { x.state = 'gone'; if (mine.some((y) => y.under)) x.low = true; }
    }
    if (over && c?.build) {
      for (const x of MK.creatures(c.build)) if (x.how === 'instant' && !x.state) { x.state = 'over'; any = true; }
      if (c.build.now?.familiar?.away) { delete c.build.now.familiar.away; any = true; }
    }
    if (any) B.touch(c);
  }
}
/** Instant Golem: made in one action, here for six rounds (Magus Arts p. 96). */
export function instant(id, o, stones = []) {
  const t = byId(id); const c = pcOf(t); const mp = MK.infoOf(o).mp;
  if (!U.canPay(c.build, mp, stones)) throw new Error('Not enough MP');
  change(() => {
    // The whole gear, because materials may have been bought just now. Undo puts Mako Stones back before that matters.
    fight().hist.at(-1).goods = { pc: c.id, gear: structuredClone(c.build.gear), used: c.build.used ? { ...c.build.used } : null };
    U.pay(c.build, mp, stones); tally(t, 'cast');
    const x = MK.create(c.build, { ...o, how: 'instant' });
    bring(c, x.id, t.area);
    fight().tokens.filter((y) => y.made?.id === x.id).forEach((y) => addFx(y, { name: MK.HOW.instant, text: 'then it falls apart', left: 6, by: t.id, ends: true }));
    B.touch(c);
    note(`casts ${MK.HOW.instant} (${mp} MP): ${MK.nameOf(x)}`, `${t.name} makes ${MK.nameOf(x)}`);
  });
}
/**
 * Why a creature can't act now ('' = it can). One that obeys goes right after its creator, who
 * spends a Minor Action on it, and only one of them each round (Core II p. 90).
 */
export function orderBlock(t) {
  if (t.fam || !t.made) return '';
  const { cmd } = t.made; const boss = masterOf(t);
  if (cmd === 'follow' || cmd === 'none') return `Its command is "${MK.COMMANDS[cmd][0]}"`;
  if (cmd === 'defend') return '';
  if (!boss || down(boss)) return 'Its creator can\'t command it';
  if (!boss.acted) return `Acts right after ${boss.name}`;
  return fight().tokens.some((x) => x.made?.by === t.made.by && x.group !== t.group && x.made.cmd === 'obey' && x.began === fight().round) ? `${boss.name} has commanded another one this round` : '';
}
/** Leave without counting anything. */
export function cancel() { keepGuards(); keepAllies(); keepMade(); fight().tokens.forEach((t) => t.fx.forEach((x) => fxOver(t, x))); delete state.swPlay.fight; store(); emit(); }

const token = (o) => ({ id: uid(), area: 'front', fx: [], ...o });

export function togglePc(id) {
  const f = fight();
  if (f.tokens.some((t) => t.pc === id)) { tellFamiliar(id, false); f.tokens = f.tokens.filter((t) => ![t.pc, t.fam, t.made?.by].includes(id)); }
  else if (sideOf('pc').length < MAX_SIDE) f.tokens.push(token({ side: 'pc', pc: id, name: SW.play().pcs.find((c) => c.id === id).name }));
  measure();
  store(); emit();
}

export const tokensFor = (m) => Math.max(1, m.parts.reduce((n, p) => n + p.qty, 0));

/** Is this section named as a Main Section? "(All)" = every one of them has to fall. */
const isMain = (m, p) => !!m.main && !/^none$/i.test(m.main) && m.main.replace(/\(all\)/i, '').split(/,|\/| or /).some((x) => { const a = x.trim().toLowerCase(); const b = p.name.toLowerCase(); return a && (a === b || a === `${b}s` || b === `${a}s`); });

/** Add monsters. Returns false when they don't fit. */
export function addMonster(id, n = 1, shards = 0) {
  const f = fight();
  const m = M.byId(id);
  if (!m || sideOf('foe').length + tokensFor(m) * n > MAX_SIDE) return false;
  const parts = m.parts.length ? m.parts : [{ name: '', qty: 1, hp: null, mp: null }];
  const many = parts.length > 1 || parts[0].qty > 1;
  for (let i = 0; i < n; i++) {
    const group = uid();
    let left = shards; // one section carries them: a main one, or else the first (not in Daemon's Line, see share)
    const holder = Math.max(0, parts.findIndex((p) => isMain(m, p)));
    parts.forEach((p, part) => {
      for (let q = 1; q <= p.qty; q++) {
        const s = part === holder ? left : 0;
        if (s) left = 0;
        const [hp, mp] = [p.hp == null ? null : p.hp + s * 5, p.mp == null ? null : p.mp + s];
        f.tokens.push(token({
          side: 'foe', mon: m.id, group, part, label: many ? `${p.name || p.attack || 'Section'}${p.qty > 1 ? ` ${q}` : ''}` : '',
          main: isMain(m, p), shards: s, hp, maxHp: hp, mp, maxMp: mp, dice: false,
        }));
      }
    });
    if (shards && f.line) share(f.tokens.filter((t) => t.group === group), shards);
  }
  sideOf('foe').forEach(T.settle);
  rename(); measure(); store(); emit();
  return true;
}
/** Every section gets the same, as far as it goes, main ones first: Daemon's Line p. 21 asks for that without a GM. */
function share(tokens, n) {
  const list = [...tokens].sort((a, b) => !!b.main - !!a.main);
  list.forEach((t, i) => {
    const p = partOf(t); t.shards = Math.floor(n / list.length) + (i < n % list.length ? 1 : 0);
    if (p.hp != null) t.hp = t.maxHp = p.hp + t.shards * 5;
    if (p.mp != null) t.mp = t.maxMp = p.mp + t.shards;
  });
}
export function dropGroup(group) {
  const f = fight();
  const was = f.tokens.length;
  f.tokens = f.tokens.filter((t) => t.group !== group);
  if (f.tokens.length !== was) { rename(); store(); emit(); }
}
/** Goblin A, Goblin B: Head. Once the fight is on, a letter stays. */
export function rename() {
  const all = groups();
  if (fight().step === 'setup') fight().tokens.forEach((t) => { delete t.letter; });
  for (const g of all) {
    const same = all.filter((x) => x.mon === g.mon);
    if (same.length > 1 && !g.tokens[0].letter) {
      const used = same.map((x) => x.tokens[0].letter);
      const letter = [...'ABCDEFGHIJKLMNOP'].find((l) => !used.includes(l));
      g.tokens.forEach((t) => { t.letter = letter; });
    }
    g.tokens.forEach((t) => {
      t.name = `${t.alias || R.nameOf(t, monOf(t)?.name) || `${monOf(t)?.name || t.name || 'Monster'}${t.letter ? ` ${t.letter}` : ''}`}${t.label ? `: ${t.label}` : ''}`;
    });
  }
}
/** The monsters, whole: [{ id, mon, tokens }]. */
export function groups(tokens = sideOf('foe')) {
  const map = new Map();
  for (const t of tokens) {
    if (!map.has(t.group)) map.set(t.group, { id: t.group, mon: t.mon, tokens: [] });
    map.get(t.group).tokens.push(t);
  }
  return [...map.values()];
}
export const kinds = () => [...new Set(sideOf('foe').map((t) => t.mon))].map(M.byId).filter(Boolean);

/** Give a monster Sword Shards before the fight: +5 HP and +1 MP each (p. 384). */
export function setShards(group, n) {
  const g = groups().find((x) => x.id === group);
  if (fight().line) { share(g.tokens, Math.max(0, n)); store(); emit(); return; }
  const t = g.tokens.find((x) => x.shards) || g.tokens.find((x) => x.main) || g.tokens[0];
  const p = partOf(t);
  t.shards = Math.max(0, n);
  if (p?.hp != null) t.hp = t.maxHp = p.hp + t.shards * 5;
  if (p?.mp != null) t.mp = t.maxMp = p.mp + t.shards;
  store(); emit();
}

export function toStep(s) { fight().step = s; store(); emit(); }

// ---------- knowledge and initiative (p. 104–108) ----------
const two = (r) => (r.dice ? `[${r.dice[0]}, ${r.dice[1]}]` : 'fixed');
export function knowledge(tokenId, m) {
  const t = byId(tokenId); const c = pcOf(t);
  return play(() => knowledge(tokenId, m), () => {
    const r = M.rollKnowledge(c, m, turnedBy('know'), two6('know'));
    const text = r.weak ? 'identified, with its Weak Point' : r.stats ? 'identified' : r.auto === 'failure' ? 'automatic failure' : 'not identified';
    (fight().asked ??= []).push(`${t.id}:${m.id}`);
    fight().pre.push(`${t.name}, Monster Knowledge: ${m.name}, ${r.value}, ${text}${fateWord('know')}`);
    if (!r.weak) {
      offerCheck(c, 'know', `Monster Knowledge, ${m.name}`, { ...r, target: m.rep }, `${r.value}, ${text}`, (x) => {
        const got = M.judgeKnowledge(m, x, !!c.know?.sage);
        return got.weak ? `${x.value}, identified, with its Weak Point` : got.stats && !r.stats ? `${x.value}, identified` : '';
      }, 'check');
    }
    return { ...r, text };
  });
}
export const initiativeOf = (c) => Math.max(0, ...B.derive(c.build).checks.filter((k) => k.kind === 'initiative').map((k) => k.sv));
export const foeInitiative = () => { const all = sideOf('foe').map((t) => { const n = monOf(t)?.init; return n == null ? null : n + (t.init || 0); }).filter((n) => n != null); return all.length ? Math.max(...all) : null; };

export function rollInitiative() {
  return play(rollInitiative, () => {
    const f = fight();
    const target = foeInitiative();
    const rolls = alive('pc').filter((t) => t.pc).map((t) => { const key = `init:${t.id}`; const sv = initiativeOf(pcOf(t)); return { t, key, sv, r: SW.rollCheck(pcOf(t), { sv, mod: turnedBy(key), target, kind: 'initiative', dice: two6(key) }) }; });
    const best = rolls.reduce((a, x) => (!a || x.r.value > a.r.value ? x : a), null);
    f.init = rolls.map(({ t, r }) => `${t.name} ${r.value} ${two(r)}`).join(', ');
    if (target != null) f.first = best && best.r.value >= target ? 'pc' : 'foe';
    f.pre.push(`Initiative: ${f.init} against ${target ?? '?'}${rolls.map((x) => fateWord(x.key)).join('')}`);
    if (f.first !== 'pc' && target != null) for (const { t, key, sv, r } of rolls) offerCheck(pcOf(t), key, 'Initiative', { ...r, sv, target }, `${r.value}, they go first`, (x) => (x.success ? `${x.value}, you go first` : ''), 'initiative');
  });
}
export function setFirst(side) { fight().first = side; store(); emit(); }

// ---------- placement (p. 122) ----------
export function place(t, area) {
  const all = t.group ? fight().tokens.filter((x) => x.group === t.group) : [t];
  all.forEach((x) => { x.area = area; });
  store(); emit();
}
/** What the book's placement rule still asks for ('' = fine). */
export function placeProblem() {
  const { first } = fight();
  const second = other(first);
  const crowd = AR.crowd();
  if (crowd) return crowd;
  const front = (s) => alive(s).filter((t) => t.area === 'front').length;
  const need = Math.min(alive(second).length, Math.max(1, Math.ceil(front(first) / 2)));
  return front(second) >= need ? '' : `${second === 'pc' ? 'Your side' : 'The enemy side'} goes second, so it needs at least ${need} in front`;
}

export function begin() {
  change(() => {
    const f = fight();
    const names = (side) => (side === 'pc' ? sideOf('pc').map((t) => t.name).join(', ') : kinds().map((m) => { const n = groups().filter((g) => g.mon === m.id).length; return `${m.name}${n > 1 ? ` ×${n}` : ''}`; }).join(', '));
    Object.assign(f, { step: 'on', round: 1, side: f.first });
    startCount(f);
    // The side that acts first was placed after it won: being in front counts as a normal move (p. 126).
    // In a Combat Event everyone is in the same place (Daemon's Line p. 22).
    if (!swarmed()) for (const t of alive(f.first)) if (t.area === 'front') t.moved = true;
    const e = addLog('fight', `Fight: ${names('pc')} against ${names('foe')}. ${f.first === 'pc' ? 'Your side goes' : 'The enemies go'} first`, [...f.pre, ...R.lines()].join('\n'));
    Object.assign(e, { fight: f.id, mark: 'start' });
    save('log');
  });
}

// ---------------------------------------------------------------
// Rounds, turns and reminders
// ---------------------------------------------------------------
/** A raised maximum HP goes back when its reminder does. */
function fxOver(t, x) { const c = x.plus && pcOf(t); if (c?.build?.now?.plus) { P.lower(c.build); B.touch(c); } }
/** Count down the reminders this token cast. Returns the ones that ended. */
function tick(t) {
  const ended = [];
  for (const x of fight().tokens) {
    x.fx = x.fx.filter((fx) => {
      if (fx.by !== t.id || fx.left == null) return true;
      if (fx.dot && !down(x)) { const l = lose(x, fx.dot); note(`${x.name}, ${fx.name}: ${l.text}`, l.hi); }
      fx.left -= 1;
      if (fx.left <= 0) { ended.push(`${fx.name} on ${x.name} ends`); fxOver(x, fx); if (fx.ends) { x.fled = true; x.over = true; } }
      return fx.left > 0;
    });
  }
  ended.forEach((line) => note(line));
  return ended;
}

/** Start someone's turn. Returns the reminders that ended. */
export function startTurn(id) {
  return change(() => {
    const f = fight();
    const t = byId(id);
    f.turn = id;
    if (t.began === f.round) return [];
    t.began = f.round;
    t.did = {};
    if (t.prep) t.prep = 'ready'; // prepared last turn, so now they may leave
    const ended = tick(t);
    if (t.made?.cmd === 'obey' && !fight().tokens.some((x) => x !== t && x.group === t.group && x.began === f.round)) note(`follows ${masterOf(t)?.name}'s command`);
    const n = R.heals(t);
    if (n) note(`regenerates: ${gain(t, n)}`, `${t.name} +${n} HP`);
    T.onTurn(t, note);
    return ended;
  });
}
export function endTurn() { return change(finishTurn); }
function finishTurn() {
  const f = fight();
  const t = byId(f.turn);
  if (t) {
    if (!mine().some((e) => e.turns?.some((x) => x.seq === f.seq)) || f.who !== t.name) note('does nothing');
    const water = AR.settleWater();
    if (water) note(water, water);
    t.acted = true; t.moved = false; t.full = false;
    if (t.prep === 'ready') delete t.prep;
    delete t.plan;
  }
  f.turn = null;
  return sideDone() ? passSide() : [];
}
const sideDone = () => { const f = fight(); return alive(f.side).every((x) => x.acted || orderBlock(x)) && !guardsLeft().length; };
/** Hand over to the other side, also when someone hasn't acted. */
export function endSide() {
  return change(() => {
    const { side, turn } = fight();
    const ended = turn ? finishTurn() : [];
    return fight().side === side ? [...ended, ...passSide()] : ended;
  });
}
function passSide() {
  const f = fight();
  // Whoever didn't act still counts down what they cast.
  const ended = sideOf(f.side).filter((t) => t.began !== f.round).flatMap((t) => { t.began = f.round; return tick(t); });
  if (f.side === 'pc') for (const g of f.guards || []) { g.die = null; if (g.did !== f.round) { g.did = f.round; ended.push(...tick(actor(g))); } }
  if (f.side === 'pc') ended.push(...helped(f));
  sideOf(f.side).forEach((t) => { t.acted = false; t.moved = false; });
  f.turn = null;
  if (f.side !== f.first) { ended.push(...countDown(f), ...thrown(f), ...battlefield(f)); f.round += 1; f.who = null; }
  f.side = other(f.side);
  return ended;
}
/** Who is still there to protect when the fight begins (Daemon's Line p. 98). */
function startCount(f) {
  const c = f.line?.count;
  if (!c) return;
  const gone = [...(c.gone || []), ...(heads() > c.over[0] ? c.over[1] : [])];
  f.count = { left: Array.from({ length: c.n }, (_, i) => i + 1).filter((n) => !gone.includes(n)), one: c.one, many: c.many, fell: c.fell, p: c.p };
}
/** At the end of a round: 1d + the rounds so far, and the highest number up to that falls. */
function countDown(f) {
  const c = f.count;
  if (!c || c.lost || winner()) return [];
  let line = c.fell;
  if (!c.left.length) { c.lost = true; delete c.last; } else {
    const die = one6(`count:${f.round}`); const total = die + f.round;
    const hit = c.left.filter((n) => n <= total).pop();
    c.last = { die, total, ...(hit ? { hit } : {}) };
    c.left = c.left.filter((n) => n !== hit);
    line = `Rolled ${die} + ${f.round} = ${total}: ${hit ? `${c.one} ${hit} falls` : `no ${c.one} falls`}`;
  }
  f.actor = `End of round ${f.round}`;
  note(line, c.lost || c.last.hit ? line.split(': ').pop() : '');
  delete f.actor;
  return [line];
}
/** Bad Customers in the Arena: things fly at the end of each round (Battle Mastery p. 189). */
function thrown(f) {
  const e = AR.throwing();
  if (!e || winner()) return [];
  const all = f.tokens.filter((t) => !down(t) && !t.fled);
  const out = [];
  f.actor = e.name;
  for (let i = 0; i < e.n && all.length; i++) {
    const t = pickOne(`throw:${f.round}:${i}`, all); all.splice(all.indexOf(t), 1);
    const d = two6(`threw:${f.round}:${i}`); const n = Math.max(0, sum2(d) + e.plus - against(t, false));
    const l = lose(t, n);
    out.push(`${e.name}: ${t.name}, ${two({ dice: d })} + ${e.plus}, ${l.text}`);
    note(`hits ${t.name}, ${two({ dice: d })} + ${e.plus}: ${l.text}`, l.hi);
  }
  delete f.actor;
  return out;
}
/** A friend in the Arena strikes at the end of your side's turn: whom you chose, or who has the least HP left. */
function helped(f) {
  const { ally } = AR.changes();
  const list = alive('foe').filter((t) => !t.fled);
  if (!ally || !list.length) return [];
  const t = list.find((x) => x.id === f.arena.aim) || list.reduce((a, x) => ((x.hp ?? 999) < (a.hp ?? 999) ? x : a));
  const d = two6(`ally:${f.round}`); const n = Math.max(0, sum2(d) + f.arena.al - against(t, true));
  f.actor = ally;
  const l = lose(t, n);
  const line = `attacks ${t.name}, ${two({ dice: d })} + ${f.arena.al}: ${l.text}`;
  note(line, l.hi);
  delete f.actor;
  return [`${ally} ${line}`];
}
/** What the battlefield does at the end of a round: the magic circle, and a crowd that gets bored (Battle Mastery p. 192). */
function battlefield(f) {
  if (!f.arena || winner()) return [];
  const out = tick({ id: 'field' });
  if (AR.feverOn() && f.round >= 6) AR.cheer(-1);
  if (!AR.circle(1)) return out;
  const die = one6(`circle:${f.round}`); const c = AR.circle(die);
  const on = f.tokens.filter((t) => t.area === 'front' && !t.fled && !t.out && (t.side === 'pc' || !down(t)));
  const amount = c.dmg || c.mp ? one6(`circle:${f.round}:n`) : c.hp ? sum2(two6(`circle:${f.round}:n`)) : 0;
  const mod = c.all ? { acc: c.all, eva: c.all, res: c.all, cast: c.all } : c.mod;
  f.actor = 'Magic circle';
  const said = on.map((t) => {
    if (c.dmg) { if (down(t)) return ''; const l = lose(t, Math.max(0, amount - against(t, true))); return `${t.name}: ${l.text}`; }
    if (c.hp) { const x = gain(t, amount); if (t.out && !t.main && groupOk(t)) t.out = false; return `${t.name}: ${x}`; }
    if (c.mp) { if (t.pc) { const y = pcOf(t); P.gainMp(y.build, amount); B.touch(y); } else if (t.mp != null) t.mp = Math.min(t.maxMp, t.mp + amount); const v = vit(t); return v.mp == null ? '' : `${t.name}: +${amount} MP, MP ${v.mp}/${v.maxMp}`; }
    addFx(t, { name: c.name, text: c.fly ? '+1 on melee attacks and against them' : c.all ? 'all checks' : '', left: 1, by: 'field', mod: mod || {}, ...(c.fly ? { fly: c.fly } : {}), hand: true });
    return t.name;
  }).filter(Boolean);
  const line = `${die}, ${c.name}${amount ? ` (${amount})` : ''}: ${said.join(', ') || 'nobody is in the front line'}`;
  note(line, c.name);
  delete f.actor;
  return [...out, `Magic circle: ${line}`];
}
/** One of Doug's things blows up: 2d + AL magic damage to these (Battle Mastery p. 186). */
function blast(name, list, out) {
  const d = two6('blast'); const n = sum2(d) + fight().arena.al;
  for (const x of [...new Set(list)]) {
    const l = lose(x, Math.max(0, n - against(x, true)));
    const text = `${name} blows up, ${two({ dice: d })} + ${fight().arena.al}: ${x.name}, ${l.text}`;
    note(text, `${name} blows up`); out.lines.push(text); out.more.push([]); out.hi.push(l.hi);
  }
  return out;
}
/** Someone's implement on loan for this kind of magic, when the casting roll was so low that it blows up. */
function spent(t, e, a) {
  const f = fight().arena; const own = f?.imps?.[t.pc] || [];
  const x = a.dice && a.dice[0] + a.dice[1] <= 4 && AR.data()?.lend?.find((y) => own.includes(y.id) && y.cls.includes(e.cls));
  if (!x) return '';
  f.imps[t.pc] = own.filter((id) => id !== x.id); f.boom[t.pc] = (f.boom[t.pc] || 0) + 1;
  return `Doug's ${x.name}`;
}
/** Who could go next, in the order of the field. A monster finishes all its sections first. */
export function waiting() {
  const f = fight();
  const left = alive(f.side).filter((t) => !t.acted && !orderBlock(t));
  const busy = f.tokens.find((t) => t.group && t.acted && left.some((x) => x.group === t.group));
  const mine = busy ? null : left.find((t) => t.made?.cmd === 'obey'); // right after its creator
  const first = busy?.group || mine?.group;
  return first ? [...left.filter((t) => t.group === first), ...left.filter((t) => t.group !== first)] : left;
}

const addFx = (t, { name, text = '', left = null, by = '', mod = {}, ...more }) => {
  if (isSwarm(t) && by !== t.id && !more.hand && !more.weak) return; // nothing bad sticks to a Combat Event
  t.fx = t.fx.filter((x) => !(x.name === name && x.by === by)); // cast again: it starts over
  t.fx.push({ id: uid(), name, text, left, by, mod: Object.fromEntries(Object.entries(mod).filter(([, n]) => n)), ...more });
};
/** One that adds up when it comes again. lowest: as far down as it goes. */
const stackFx = (t, fx, lowest = -Infinity) => {
  const old = t.fx.find((x) => x.name === fx.name && x.by === fx.by);
  addFx(t, { ...fx, mod: Object.fromEntries(Object.entries(fx.mod).map(([k, n]) => [k, Math.max(lowest, n + (old?.mod[k] || 0))])) });
};

// ---------- declared feats (swdeclare.js) ----------
const sheetOf = (t) => B.derive(pcOf(t).build);
export const declared = (t) => t.did?.feats || [];
/** How many declarations this character still has this turn. */
export const declarations = (t) => { const d = sheetOf(t); return Feats.limit(d) - Feats.counts(d, declared(t)); };
/** A warning when these are more than a turn allows, or ''. A Metamagic declared this turn stays on. */
export function tooManyFeats(t, ids) {
  const d = sheetOf(t); const old = declared(t);
  const all = [...old, ...ids.filter((id) => !(Feats.FEATS[id]?.meta && old.includes(id)))];
  if (Feats.counts(d, all) <= Feats.limit(d) || Feats.counts(d, all) === Feats.counts(d, old)) return '';
  return `${t.name} has already declared ${old.map((id) => B.featById(id)?.name).join(' and ') || 'a feat'} this turn, and ${Feats.limit(d) === 1 ? 'one feat a turn is' : `${Feats.limit(d)} are`} allowed.`;
}
/** Write down that feats are declared, with what they cost until the next turn. */
function declare(t, f) {
  t.did ??= {};
  t.did.feats = [...declared(t), ...f.list.map((x) => x.id).filter((id) => !(Feats.FEATS[id].meta && declared(t).includes(id)))];
  f.risks.forEach(({ name, x }) => stackFx(t, { name, text: 'risk of the feat', left: 1, by: t.id, mod: x.risk }));
}
/** A feat that isn't part of one attack or spell. o: { on: token id, stat: 'eva' | 'fort' | 'will' } */
export function declareTurn(id, feat, o = {}) {
  change(() => {
    const t = byId(id); const x = Feats.FEATS[feat] || {}; const { name, kind } = B.featById(feat);
    if (kind === 'major') tally(t, 'other'); else (t.did ??= {}).feats = [...declared(t), feat];
    const mine = { name, left: 1, by: t.id };
    let how = '';
    if (x.stance) { addFx(t, { ...mine, text: 'also −4 on every other check of your own', mod: { [o.stat]: 4, acc: -4, cast: -4 } }); how = `: ${RESIST[o.stat]} +4`; }
    else if (x.cover) { const y = byId(o.on); addFx(y, { ...mine, text: `${t.name} takes the attack instead, and can't evade it` }); how = ` for ${y.name}`; }
    else if (x.aims) { const y = byId(o.on); addFx(t, { ...mine, left: 2, text: `the next shot at ${y.name} does double damage if it beats Evasion by 3 or more` }); how = ` at ${y.name}`; }
    else if (x.turn) addFx(t, { ...mine, text: `one failed Evasion is rolled again${x.turn.reroll ? ` with +${x.turn.reroll}` : ''}`, reroll: x.turn.reroll });
    note(`declares ${name}${how}`);
  });
}
/** The attack or spell feats this character could declare now. */
export const attackFeats = (t, w, melee) => Feats.forAttack(sheetOf(t), attackOf(pcOf(t), w), { melee }).filter((f) => !t.fx.some((x) => x.foe && x.name === f.name));
export const spellFeats = (t, e, area) => Feats.forSpell(sheetOf(t), e, { hurts: hurts(e), area, before: t.spells?.[e.name] < fight().round });
export const turnFeats = (t) => Feats.forTurn(sheetOf(t));
const hurts = (e) => !!(e.table || e.rolls?.some((x) => !heals(e, x)));
/** Shadow Step adds damage only with more of your side in front (Battle Mastery p. 39). */
export const crowded = (t) => t.area !== 'front' || inFront(t.side) <= inFront(other(t.side));
/** What the chosen feats add up to. */
export const featsFor = (t, ids) => Feats.combine(ids, { magic: t.pc ? Math.max(0, ...sheetOf(t).magic.map((m) => m.power)) : 0 });
const rounds = (n) => (n == null ? 'the whole fight' : `${n} round${n === 1 ? '' : 's'}`);
export function remind(ids, fx) {
  change(() => { const ts = ids.map(byId); ts.forEach((t) => addFx(t, { ...fx, hand: true })); note(`${fx.name} on ${ts.map((t) => t.name).join(', ')}, ${rounds(fx.left)}`); });
}
export function dropFx(tokenId, fxId) {
  change(() => { const t = byId(tokenId); const x = t.fx.find((y) => y.id === fxId); t.fx = t.fx.filter((y) => y !== x); fxOver(t, x); note(`${x.name} on ${t.name} ends`); });
}
export function setLeft(tokenId, fxId, left) { change(() => { byId(tokenId).fx.find((x) => x.id === fxId).left = left; }); }
/** Every reminder once: [{ name, text, left, on: [names] }]. */
export function activeFx() {
  const out = [];
  for (const t of fight().tokens.filter((x) => !x.out && !x.fled)) {
    for (const x of t.fx) {
      const same = out.find((y) => y.name === x.name && y.by === x.by && y.left === x.left);
      if (same) same.on.push(t.name); else out.push({ ...x, on: [t.name] });
    }
  }
  return out.sort((a, b) => (a.left ?? 999) - (b.left ?? 999));
}

// ---------------------------------------------------------------
// Areas: moving and reaching
// ---------------------------------------------------------------
const ORDER = { pc: 0, front: 1, foe: 2 };
const inFront = (side) => alive(side).filter((t) => t.area === 'front').length;

/** Why this token can't move there by the book ('' = it can). p. 125 and 139 */
// ---------- how much fits in a turn (p. 124–127) ----------
/** Count a major action. kind: 'attack' | 'cast' | 'other'; anything else (a minor action) is free. */
function tally(t, kind) { if (['attack', 'cast', 'other'].includes(kind)) { t.did ??= {}; t.did[kind] = (t.did[kind] || 0) + 1; } }
const WORDS = { two: 2, double: 2, twice: 2, three: 3, triple: 3, four: 4, five: 5 };
const many = (text, re) => Math.max(1, ...[...text.matchAll(re)].map((m) => +m[1] || WORDS[m[1].toLowerCase()] || 1));
/**
 * What this one may do in a turn: { major, attack and cast (for one major action), both (an attack and a spell in one), kick }.
 * Generous on purpose: anything that could allow more counts, so that a legal turn never gets a warning.
 */
function allowance(t) {
  const f = fight();
  const first = f.round === 1;
  let a = { major: 1, attack: 1, cast: 1, both: false, kick: 0 };
  if (t.pc) {
    const d = B.derive(pcOf(t).build);
    const knows = (id) => d.known.some((k) => k.id === id);
    a = {
      major: Math.max(1, d.sections.length) + (first && f.first === t.side && knows('fast-action') ? 1 : 0),
      attack: (knows('dual-wielding') ? 2 : 1) * (knows('chain-attack') ? 2 : 1),
      cast: knows('double-cast') ? 2 : 1, both: knows('multi-action'), kick: t.moved && knows('flying-kick') ? 1 : 0,
    };
  } else {
    const text = skillsOf(t).map((k) => `${k.name}. ${k.text}`).join('\n');
    a.major = Math.max(many(text, /\b(\d|two|three|four|double)\s+(?:major\s+)?actions?\b/gi), /additional major action/i.test(text) ? 2 : 1);
    if (first && /fast action/i.test(text) && f.first === t.side) a.major = Math.max(2, a.major);
    a.attack = Math.max(
      many(text, /\b(\d|two|three|four|five|double|triple)\s+(?:[\w-]+\s+){0,2}attacks?\b/gi), many(text, /\battacks?\s+(twice|\d times)/gi),
      /third attack|continuous attack ii/i.test(text) ? 3 : /second attack|additional (\w+ )?attack|continuous attack|chain attack|attack the same target again|twice/i.test(text) ? 2 : 1);
    a.attack += R.moreAttacks(t);
    a.cast = many(text, /cast (two|three) spells/gi);
    a.both = /multi-?\s*action/i.test(text);
  }
  if (t.fx.some((x) => /^haste|crash bear/i.test(x.name))) a.major += 1;
  if (t.fx.some((x) => /giant crab/i.test(x.name))) a.attack = Math.max(2, a.attack);
  return a;
}
/** A warning when this goes over what a turn allows, or ''. kind: see tally, or 'move' | 'full'. */
export function tooMuch(t, kind) {
  const did = t.did || {};
  const before = (did.attack || 0) + (did.cast || 0) + (did.other || 0);
  if (kind === 'move' || kind === 'full') {
    if (t.moved) return `${t.name} has already moved this turn.`;
    return before ? `${t.name} has already taken a major action, and moving comes before that.` : '';
  }
  if (!['attack', 'cast', 'other'].includes(kind)) return '';
  if (t.full) return `${t.name} made a full move, which leaves no major action this turn.`;
  if (!before) return '';
  const a = allowance(t);
  if (did.feats?.includes('multi-action')) a.both = true;
  const n = { attack: 0, cast: 0, other: 0, ...did, [kind]: (did[kind] || 0) + 1 };
  const hits = Math.ceil(Math.max(0, n.attack - a.kick) / a.attack);
  // Double Cast and Multi-Action are declared once, for one of the major actions.
  const spells = n.cast - (n.cast > 1 ? a.cast - 1 : 0);
  const needs = n.other + hits + Math.max(0, spells) - (a.both && hits && spells ? 1 : 0);
  return needs > a.major ? `${t.name} has already used ${a.major > 1 ? `${a.major} major actions` : 'the major action'} of this turn.` : '';
}
export function moveBlock(t, area) {
  if (t.area === area) return 'Already there';
  if (area === other(t.side)) return inFront(other(t.side)) ? 'The enemies in front are in the way' : '';
  if (t.area === 'front' && C.hidden(t) && alive(other(t.side)).every((x) => x.area !== 'front' || !sees(x, t))) return ''; // nobody sees them go (Core II p. 70)
  if (t.area === 'front' && inFront(other(t.side)) && t.prep !== 'ready' && inFront(t.side) <= 2 * inFront(other(t.side))) return 'Prepare to withdraw first';
  return '';
}
export function move(t, area, { full = false } = {}) {
  change(() => {
    const all = t.group ? fight().tokens.filter((x) => x.group === t.group) : [t];
    all.forEach((x) => { x.area = area; x.moved = true; x.full = full; });
    if (full) addFx(t, { name: 'Full move', text: 'No other major action this turn', left: 1, by: t.id, mod: { eva: WITHDRAW } });
    note(`moves to ${AREAS[area].toLowerCase()}${full ? ' at full speed (Evasion −4)' : ''}`);
  });
}
export function prepare(t) {
  change(() => {
    t.prep = 'now'; tally(t, 'other');
    addFx(t, { name: 'Withdrawing', text: 'May leave the front next turn', left: 1, by: t.id, mod: { eva: WITHDRAW } });
    delete t.plan;
    note('prepares to withdraw (Evasion −4 until the next turn)');
  });
}
/** What an enemy does that ends its turn right away. how: 'leave' | 'back' | 'hold'. Returns the reminders that ended. */
export function backOff(id, how) {
  return change(() => {
    const t = byId(id); const all = t.group ? fight().tokens.filter((x) => x.group === t.group) : [t];
    if (how === 'leave') { all.forEach((x) => { x.fled = true; }); note(`${t.name.split(':')[0]} gets away and leaves the fight`, `${t.name.split(':')[0]} gets away`); }
    else if (how === 'back') { all.forEach((x) => { x.area = t.side; x.moved = true; delete x.prep; }); note(`steps back to ${AREAS[t.side].toLowerCase()}`); }
    else note('hangs back');
    return finishTurn();
  });
}
/** A skill without numbers: written down and counted as the major action, played out by hand. */
export function byHand(id, name) {
  change(() => { const t = byId(id); delete t.plan; tally(t, 'other'); (t.used ??= {})[name] = fight().round; note(`uses ${name}`, `${t.name} uses ${name}`); });
}
/** An enemy with Cover takes the next attack on a friend. */
export function coverFriend(id, friend) {
  change(() => {
    const t = byId(id); const y = byId(friend);
    addFx(y, { name: 'Cover', text: `${t.name} takes the attack instead, and can't evade it`, left: 1, by: t.id });
    if (t.plan) delete t.plan.cover;
    note(`declares Cover for ${y.name}`);
  });
}

/** A range as text ("2(30m)/Shot", "Touch/-", "1(10m)") → { n: areas away, form }. */
export function reach(text) {
  const s = String(text || '');
  const [where, form = ''] = s.split('/');
  if (/^caster/i.test(s)) return { n: 0, self: true, form };
  const n = where.match(/^\s*(\d)\s*\(/);
  return { n: n ? +n[1] : /^\s*\d+\s*m/.test(where) ? 2 : 0, form: form.trim() };
}
/** Can t reach the target? The rears can't see each other past enemies in front, without Hawk Eye (p. 127). */
export function reaches(t, target, r) {
  if (t === target) return true;
  const d = Math.abs(ORDER[t.area] - ORDER[target.area]);
  if (d > r.n) return false;
  return d < 2 || !inFront(other(t.side)) || has(t, 'hawk-eye', /hawk eye/i);
}
/** Shooting from outside into a mixed front line hits someone at random (p. 128). */
export const strays = (t, target, r) => r.n > 0 && t.area !== target.area && target.area === 'front' && ['pc', 'foe'].every((s) => alive(s).some((x) => x.area === 'front' && !C.hidden(x)))
  && !has(t, 'targeting', /targeting/i);
const strayTo = (area) => pickOne('stray', fight().tokens.filter((x) => !down(x) && x.area === area && !C.hidden(x)));

/** Someone at random, for an enemy to attack. */
export function randomTarget(t, r) {
  const list = targets(t, r).filter((x) => x.side !== t.side && !down(x));
  return list.length ? pick(list) : null;
}
/** Everyone who can be chosen, enemies of t first. Whom you can't see only from the same area, unless it hits a whole area (r.area). */
export function targets(t, r, everyone = false) {
  const all = fight().tokens.filter((x) => !x.out && !x.fled && (everyone || (reaches(t, x, r) && (r.area || x.area === t.area || sees(t, x)))) && (x.pc ? pcOf(x)?.build : !down(x)));
  return [...all.filter((x) => x.side !== t.side && !down(x)), ...all.filter((x) => x.side !== t.side && down(x)), ...all.filter((x) => x.side === t.side)];
}

// ---------------------------------------------------------------
// Rolling
// ---------------------------------------------------------------
/** A check for anyone: characters roll, monsters use the fixed value unless `roll`. key: see two6. parts: what is added to the roll. */
function check(t, key, parts, roll = !!t.pc) {
  const turned = turnedBy(key);
  const all = turned ? [...parts, ['Change Fate', turned]] : parts;
  const sv = sum(all);
  if (t.pc) {
    const r = SW.rollCheck(pcOf(t), { sv, kind: 'contest', dice: two6(key) }); // Fatigue is taken off in there
    return { ...r, parts: r.tired ? [...all, ['Fatigue', r.tired]] : all, sv, key };
  }
  if (roll) return { ...SW.judge(two6(key), { sv, kind: 'contest' }), parts: all, sv, key };
  return { dice: null, auto: null, value: Math.max(0, M.fixed(sv)), parts: all, sv, key };
}
/** The same roll with something more added, for one of several targets. */
const plusCheck = (a, parts) => { const more = sum(parts); return !more ? a : { ...a, sv: a.sv + more, parts: [...a.parts, ...parts], value: a.auto === 'failure' ? 0 : a.value + more }; };
/** Active against passive side (p. 98): a tie goes to the passive side, and so do two automatic successes. */
export function beats(a, d) {
  if (a.auto === 'failure' || d.auto === 'success') return false;
  if (a.auto === 'success' || d.auto === 'failure') return true;
  return a.value > d.value;
}
/** " (Change Fate: [1, 2] → [6, 5])" behind a line in the log. */
const fateWord = (key) => { const x = fateOf(key); return x ? ` (${x.name} changes fate: [${x.from.join(', ')}] becomes [${x.to.join(', ')}])` : ''; };
const fateDice = (key) => { const x = fateOf(key); return x ? `[${x.from.join(', ')}] turned over, ` : ''; };
const shown = (r) => (r.auto === 'failure' ? 'double 1s' : `${r.value}${r.auto === 'success' ? ' (double 6s)' : ''}`);

// ---------- the sums behind a result, for the line you can open ----------
/** "9 = **9**" says it once. */
const once = (text) => text.replace(/(\d+) = \*\*\1\*\*/, '**$1**');
const plus = (parts) => parts.filter(([, n]) => n).map(([name, n]) => `, ${signed(n)} ${name}`).join('');
/** "[4, 5] = 9, +2 Fighter level = **11**". A monster's own numbers stay out while they're hidden. */
function sumOf(t, r) {
  if (r.auto === 'failure') return `[1, 1], automatic failure${t.pc ? `, +${SW.XP_PER_FAIL} XP` : ''}`;
  const start = !r.dice ? (r.own || (r.set ? `the dice count as ${r.set}` : 'fixed 7')) : `${fateDice(r.key)}[${r.dice.join(', ')}] = ${r.dice[0] + r.dice[1]}${r.auto === 'success' ? ', +5 double 6s, automatic success' : ''}`;
  return seen(t) ? once(`${start}${plus(r.parts)} = **${r.value}**`) : `${r.dice ? `[${r.dice.join(', ')}], in all ` : ''}**${r.value}**`;
}

/** Defend against a finished check. label: what the check is, turn: which of several attacks. Returns { hit, more, d }. */
function defend(t, by, a, kind, label, { mod = 0, dice: roll = t.dice, turn = '' } = {}) {
  const head = `**${label}:** ${sumOf(by, a)}`;
  if (a.auto === 'failure') return { hit: false, more: [head] };
  const own = guardParts(t, kind);
  const parts = own && kind === 'eva' ? [...own, ...unseen(t, by)] : own;
  // Unconscious, or no number in the book: nothing to roll.
  if (!parts || (t.pc && down(t))) return { hit: true, more: [head, t.pc ? `${t.name} can't defend` : `No ${RESIST[kind]} given in the book`] };
  const key = `def:${t.id}${turn}`;
  let d = check(t, key, [...parts, [BY_HAND, mod]], t.pc ? true : roll);
  const again = kind === 'eva' && beats(a, d) && t.fx.find((x) => x.reroll != null);
  const more = [head];
  if (again) {
    more.push(`**${t.name}'s ${RESIST[kind]}:** ${sumOf(t, d)}, rolled again with ${again.name}`);
    t.fx = t.fx.filter((x) => x !== again);
    d = check(t, `${key}:again`, [...parts, [BY_HAND, mod], [again.name, again.reroll]], true);
  }
  const hit = beats(a, d);
  if (kind === 'eva' && hit) t.fx = t.fx.filter((x) => !x.tillHit);
  if (hit && t.pc) offerCheck(pcOf(t), d.key, `${t.name}'s ${RESIST[kind]}`, d, `${shown(d)} against ${shown(a)}, ${kind === 'eva' ? 'hit' : 'not resisted'}`, (x) => (beats(a, x) ? '' : `${shown(x)}, ${kind === 'eva' ? 'evaded' : 'resisted'}`));
  return { hit, d, more: [...more, `**${t.name}'s ${RESIST[kind]}:** ${sumOf(t, d)}`, `${shown(a)} against ${shown(d)}: ${kind === 'eva' ? (hit ? 'hit' : 'miss') : hit ? 'not resisted' : 'resisted'}${a.value === d.value && !a.auto && !d.auto ? ' (a tie goes to the defender)' : ''}`] };
}
const BY_HAND = 'set by you';
const badLuck = (a) => (a?.auto === 'failure' ? 'double 1s, ' : '');

/** The dice of a Power roll and what the table gives for them. */
function tableText({ rolls, table }, power, { key = '', lethal = 'Lethal Strike' } = {}) {
  const each = rolls.map((x, i) => {
    const n = x.dice[0] + x.dice[1]; const turned = x.turned || 0;
    return `${key ? fateDice(`${key}:${i}`) : ''}[${x.dice.join(', ')}] = ${n}${turned ? `, +${turned} Change Fate` : ''}${x.sum > n + turned ? `, +${x.sum - n - turned} ${lethal}` : ''}${x.sum > n ? ` = ${x.sum}` : ''} gives ${x.value}${x.crit ? ', critical, roll again' : ''}`;
  });
  return `${each.join('; ')}${rolls.length > 1 ? `; ${table} in all` : ''} (table for Power ${power})`;
}
/**
 * The way from the dice to the damage, in the order of settle().
 *   dice: text, base: what they gave, extra: parts that are halved with it, bonus: parts that aren't
 */
function damageText({ dice: text, base, extra = [], half = false, bonus = [], def = 0, magic = false, why = '' }) {
  const added = base + sum(extra);
  const n = settle({ base: added, bonus: sum(bonus), half, def });
  const steps = `${base}${plus(extra)}${half ? `${sum(extra) ? ` = ${added}` : ''}, halved = ${Math.ceil(added / 2)}` : ''}${plus(bonus)}${def ? `, ${signed(-def)} ${magic ? 'against magic' : 'Defense'}` : ''}${why ? ` (${why})` : ''}`;
  return [`**Damage dice:** ${text}`, `**Damage:** ${once(`${steps} = **${n}**`)}${magic ? ' (magic ignores Defense)' : ''}`];
}
const healText = (roll, power, extra, key) => [`**Healing dice:** ${tableText(roll, power, { key })}`, `**Healing:** ${roll.table}${plus(extra)} = **${roll.total}**`];
const noDamage = (t) => `**Damage dice:** [1, 1], nothing${t.pc ? `, +${SW.XP_PER_FAIL} XP` : ''}`;

/** Take HP away. Returns a text like "7 damage, HP 10/17". */
function lose(t, n) {
  if (t.fam) { const m = masterOf(t); const x = lose(m, n); return { ...x, text: `${m.name} takes it: ${x.text}` }; } // a familiar has no HP (p. 433)
  if (t.made && t.hp < n) t.under = true;
  const was = down(t); let stood = '';
  if (n > 0) T.hurt(t);
  if (t.pc) { const c = pcOf(t); P.harm(c.build, n); B.touch(c); } else if (t.hp != null) { t.hp = Math.max(0, t.hp - n); if (!was && !t.hp && R.stands(t)) { t.hp = 1; stood = ' (Stubborn)'; } } else t.taken = (t.taken || 0) + n;
  t.fx = t.fx.filter((x) => !x.tillHurt);
  const v = vit(t);
  let text = `${n} damage, ${v.hp == null ? `${t.taken} in total` : `HP ${v.hp}/${v.maxHp}`}${stood}`;
  const hi = [n ? `${t.name} takes ${n}` : ''];
  if (!was && down(t)) { hi[0] = `${t.name} falls`; text += `. **${t.name} falls**`; checkMain(t); thrill(t); }
  return { text, hi: hi[0] };
}
/** The crowd of a Feverish Battlefield: a section falls, the boss falls, or an enemy brings one of yours down. */
function thrill(t) {
  const f = fight();
  if (!AR.feverOn()) return;
  if (t.side === 'foe') {
    AR.cheer(1);
    if (t.boss && !(f.arena.bosses ||= []).includes(t.group) && f.tokens.every((x) => x.group !== t.group || down(x))) { f.arena.bosses.push(t.group); AR.cheer(3); }
  } else if (t.pc && f.side === 'foe') AR.cheer(1);
}
/** With its Main Section down, the whole monster is out (p. 385). */
function checkMain(t) {
  if (!t.main) return;
  const all = fight().tokens.filter((x) => x.group === t.group);
  if (/\(all\)/i.test(monOf(t)?.main || '') && all.some((x) => x.main && !down(x))) return;
  all.forEach((x) => { x.out = true; });
}
function gain(t, n) {
  if (t.fam) return `no HP of its own`;
  if (t.pc) { const c = pcOf(t); P.heal(c.build, n); B.touch(c); } else if (t.hp != null) t.hp = Math.min(t.maxHp, t.hp + n);
  const v = vit(t);
  return `+${n} HP, HP ${v.hp}/${v.maxHp}`;
}
/** A character or monster pays MP. stones: what Mako Stones add to it (see shareOut). Returns the words for that. */
function pay(t, mp, stones = []) {
  if (!t.pc) { if (mp && t.mp != null) t.mp = Math.max(0, t.mp - mp); return ''; }
  const c = pcOf(t);
  const recs = U.pay(c.build, mp || 0, stones);
  recs.forEach((rec) => took(c, rec));
  if (mp || recs.length) B.touch(c);
  const frown = recs.length ? AR.frown(c, 'stone') : '';
  return U.stoneWords(stones, recs) + (frown && `. ${frown}`);
}
/** Remember what was taken out of the gear, for Undo. */
function took(c, rec) { const h = fight().hist.at(-1); (h.took ??= []).push({ pc: c.id, rec }); }
const canPay = (c, o) => { if (!U.canPay(c.build, o.mp, o.stones)) throw new Error('Not enough MP'); };
/** Magic damage ignores Defense, but not an Anti-Magic Potion. */
const against = (t, magic) => (magic ? fxSum(t, 'mdef') + R.magicLess(t) : defense(t));

/** Damage after Defense and halving. Bonuses are never halved (p. 170). half: rounded up. */
export function settle({ base, bonus = 0, half = false, def = 0 }) {
  return Math.max(0, (half ? Math.ceil(base / 2) : base) + bonus - def);
}

/** Read "2d+3", "2d-1" or "Power 10 + 4" (a monster's spell). null = no damage in it. */
export function parseDamage(text) {
  const s = String(text || '').replace(/−|–/g, '-');
  let m = s.match(/power\s*(\d+)\s*(?:([+-])\s*(\d+))?/i);
  if (m) return { power: +m[1], plus: m[3] ? +`${m[2]}${m[3]}` : 0 };
  m = s.match(/(\d*)\s*d(?:6)?\s*(?:([+-])\s*(\d+))?/i);
  return m ? { n: +(m[1] || 1), plus: m[3] ? +`${m[2]}${m[3]}` : 0 } : null;
}
/** name: what the fixed part is called. Returns { dice, base, extra } for damageText. */
function foeDamage(d, name, x) {
  if (d.power != null) {
    const row = SW.powerRow(d.power);
    if (!row) throw new Error(`Add the numbers for Power ${d.power} first.`);
    const r = SW.damage({ row, crit: null, extra: d.plus, roll: (i) => two6(`foe:${x.id}:${i}`) });
    if (r.fumble) return { fumble: true };
    return { base: r.table, dice: tableText(r, d.power), extra: [['Magic Power', d.plus]] };
  }
  const each = Array.from({ length: d.n }, (_, i) => one6(`foe:${x.id}:${i}`));
  const base = each.reduce((a, n) => a + n, 0);
  return { base, low: d.n === 2 && base <= 4, dice: `[${each.join(', ')}] = ${base}`, extra: [[name, Math.max(-base, d.plus)]] };
}

/** Fortitude against an enemy's trait. A monster that gets caught uses its fixed number. */
const brace = (x, tn, key, was, then) => (x.pc ? withstand(x, 'fort', tn, key, was, then) : { ok: (guard(x, 'fort') ?? 0) + 7 >= tn, more: '' });
/** Volatile enemies that just died hurt everyone around them. Already in the log; returns [{ line, more, hi }]. */
function burst() {
  const out = [];
  for (let all = R.bursting(); all.length; all = R.bursting()) {
    for (const { t, target } of all) {
      const each = [one6(`burst:${t.group}`), one6(`burst:${t.group}:2`)];
      for (const x of fight().tokens.filter((y) => y.area === t.area && !down(y))) {
        const key = `burst:${t.group}:${x.id}`;
        const safe = brace(x, target, key, 'full damage', 'half damage');
        const def = against(x, true); const base = each[0] + each[1];
        const l = lose(x, settle({ base, half: safe.ok, def }));
        const line = `${t.name.split(':')[0]} bursts, ${x.name}: ${safe.ok ? 'half, ' : ''}${l.text}`;
        const more = [safe.more, ...damageText({ dice: `[${each.join(', ')}] = ${base}`, base, half: safe.ok, def, magic: true })].filter(Boolean);
        note(line, l.hi, more);
        out.push({ line, more, hi: l.hi });
      }
    }
  }
  return out;
}
/** After a venomous attack hurt x: a Fortitude check, or poison. Returns { text, more }. */
function envenom(t, x) {
  const p = R.poisons(t);
  if (!p || down(x)) return { text: '', more: [] };
  const s = brace(x, p.target, `venom:${x.id}`, 'poisoned', 'not poisoned');
  if (!s.ok) x.fx = x.fx.filter((y) => !(y.dot && y.by === t.id)); // a new dose starts over
  if (!s.ok) addFx(x, { name: 'Poison', text: `${p.dot} damage each round`, left: 3, by: t.id, dot: p.dot });
  return { text: s.ok ? '' : ', poisoned', more: [s.more].filter(Boolean) };
}

/** One target after another, with the result for the screen. */
function resolve(t, name, list, one) {
  const lines = []; const hits = []; const more = [];
  for (const x of list) {
    const r = one(x);
    const on = r.on || x.name; // a stray shot hits someone else
    lines.push(`${on}: ${r.text}`);
    more.push(r.more || []);
    if (r.hi) hits.push(r.hi);
    note(`${name} on ${on}: ${r.text}`, r.hi, r.more);
  }
  for (const b of burst()) { lines.push(b.line); more.push(b.more); if (b.hi) hits.push(b.hi); }
  return { who: t.name, name, lines, more, hi: hits };
}

/**
 * A character attacks with a weapon (p. 131–138).
 *   list: a target, or several with a feat that allows it
 *   o: { acc, dmg, crit, power, mp, name, type, feats: [ids], safe: no stray shot }
 */
export function attack(t, w, r, list, o = {}) {
  const c = pcOf(t);
  const targets = [list].flat();
  const power = w.power ?? o.power;
  const row = SW.powerRow(power);
  if (!row) throw new Error(`Add the numbers for Power ${power ?? '?'} first (Rolls, at the bottom).`);
  canPay(c, o);
  return play(() => attack(byId(t.id), w, r, targets.map((x) => byId(x.id)), o), () => {
    const stone = pay(t, o.mp, o.stones);
    if (stone) note(`pays ${o.mp} MP, ${stone}`);
    tally(t, 'attack');
    const f = featsFor(t, o.feats || []);
    const bash = Feats.bashOf(sheetOf(t), attackOf(c, w));
    if (bash) bashed(t, bash);
    declare(t, f);
    if (f.foe) addFx(t, { name: f.foe.name, text: `attacks only ${targets[0].name}`, left: 1, by: t.id, mod: f.foe.x.risk, foe: { id: groupOf(targets[0]), ...f.foe.x.foe } });
    const aims = targets.length === 1 && !o.safe && strays(t, targets[0], r) ? [strayTo(targets[0].area)] : targets;
    const stray = aims[0] === targets[0] ? '' : `the shot strays from ${targets[0].name}: `;
    const from = attackParts(c, w);
    const grappled = (x, key) => (attackOf(c, w)?.cls === 'Grappler' ? t.fx.filter((y) => y.foe?.id === groupOf(x) && y.foe[key]).map((y) => [y.name, y.foe[key]]) : []);
    const weak = new Map(aims.map((x) => [x, weakBonus(x, { magic: w.magic, type: o.type })]));
    const parts = [...from.acc, ...fxParts(t, 'acc'), ...f.acc, [BY_HAND, o.acc || 0]];

    // One Accuracy roll for everyone. With Repeated Strike another one for whoever wasn't hit.
    const roll = (turn) => {
      if (f.fixed != null) { const sv = sum(parts); return { dice: null, set: f.fixed, auto: null, parts, sv, value: Math.max(0, sv + f.fixed), key: '' }; }
      const a = check(t, `acc${turn}`, parts);
      if (!f.twice) return a;
      const b = check(t, `acc${turn}:b`, parts);
      const [best, rest] = better(a, b) ? [a, b] : [b, a];
      return { ...best, other: rest };
    };
    const tries = new Map(aims.map((x) => [x, []]));
    const strikes = [];
    for (const turn of f.again ? ['', ':2'] : ['']) {
      const left = aims.filter((x) => !tries.get(x).at(-1)?.hit);
      if (!left.length) break;
      const a = roll(turn);
      strikes.push({ a, left });
      if (w.hpCost) { payMajor(c.build, w.hpCost, a.dice || [1, f.fixed - 1], a.auto === 'failure'); B.touch(c); }
      for (const x of left) {
        const on = plusCheck(a, [['Weak Point', weak.get(x).acc], ...grappled(x, 'acc'), ...unseen(t, x)]);
        const d = defend(x, t, on, 'eva', turn ? 'To hit, again' : 'To hit', { mod: o.their || 0, dice: o.theirDice ?? x.dice, turn });
        if (a.other) d.more.splice(1, 0, `The other roll was [${a.other.dice.join(', ')}]`);
        tries.get(x).push({ ...d, a: on });
      }
    }
    offerHit(t, strikes, tries);

    const hits = aims.filter((x) => tries.get(x).at(-1).hit);
    const early = f.again?.x.again ? aims.filter((x) => tries.get(x)[0].hit) : [];
    const lucky = f.one.on && hits.length ? pickOne('lucky', hits) : null;
    const strong = early.length ? pickOne('early', early) : null;
    const name = [o.name || w.name, ...f.names].join(', ');
    const loan = c.build.gear.find((g) => g.lent && g.uid === attackOf(c, w)?.uid); let low = false;
    const done = resolve(t, name, aims, (x) => {
      const own = tries.get(x); const d = own.at(-1);
      const more = own.flatMap((y) => y.more);
      if (!d.hit) {
        if (f.miss) stackFx(x, { name: f.miss.name, text: 'until an attack hits', left: 1, by: t.id, mod: { eva: f.miss.x.miss.eva }, tillHit: true }, f.miss.x.miss.lowest);
        return { on: x.name, text: `${stray}${badLuck(d.a)}miss${own.length > 1 ? ' twice' : ''}`, more };
      }
      const one = x === lucky ? f.one : null;
      const again = own.length > 1 ? 'the second attack ' : '';
      const bonus = [['Weak Point', weak.get(x).dmg], ...grappled(x, 'dmg'), ...fxParts(t, 'dmg'), ...f.dmg, ...(one?.dmg || []), ...(x === strong ? [[f.again.name, f.again.x.again]] : []), [BY_HAND, o.dmg || 0]];
      const full = against(x, w.magic);
      const defOf = (crit) => (!one?.pierce ? full : crit && !one.pierce.x.pierce ? 0 : Math.ceil(full / 2));
      const key = `dmg:${x.id}`;
      const opts = { lethal: !!one?.lethal, most: f.loot ? 1 : Infinity };
      const crit = SW.weaponCrit(w, (o.crit || 0) + f.crit + (one?.crit || 0));
      const out = SW.rollDamage(c, w, { ...opts, critMod: (o.crit || 0) + f.crit + (one?.crit || 0), power, roll: (i) => two6(`${key}:${i}`), turned: (i) => turnedBy(`${key}:${i}`) });
      const crits = out.rolls.some((y) => y.crit);
      if (loan && fight().arena && out.rolls.some((y) => y.dice[0] + y.dice[1] <= 4)) low = true;
      AR.cheer(out.rolls.filter((y) => y.crit).length);
      const def = defOf(crits);
      const wide = isSwarm(x) && f.targets > 1;
      const dealt = (table, cr) => settle({ base: table + sum(from.dmg), bonus: sum(bonus), def: defOf(cr) }) * (wide ? 2 : 1);
      const turn = (was) => offerPower(c, key, `Damage on ${x.name}`, { row, crit, ...opts }, out, was, (table, cr) => `${dealt(table, cr)} damage`);
      const after = onHit(t, x, f);
      if (out.fumble) {
        turn('double 1s, no damage');
        return { on: x.name, text: `${stray}${again ? `${again}hits` : 'hit'}, but double 1s: no damage${after}`, more: [...more, noDamage(t)] };
      }
      const n = dealt(out.table, crits);
      const l = lose(x, n);
      if (!down(x)) turn(`${n} damage`);
      let extra = after;
      if (one?.self) extra += `. ${t.name} takes ${lose(t, one.self).text}`;
      if (f.loot && crits) extra += plunder(x);
      return {
        on: x.name, text: `${stray}${again}${crits && !f.loot ? 'critical hit' : again ? 'hits' : 'hit'}, ${l.text}${extra}`, hi: crits && l.hi ? `${l.hi} (critical)` : l.hi,
        more: [...more, ...damageText({ dice: tableText(out, power, { key, lethal: one?.lethal }), base: out.table, extra: from.dmg, bonus, def, magic: w.magic, why: one?.pierce && !w.magic ? one.pierce.name : '' }), ...(wide ? [WIDE] : [])],
      };
    });
    if (!low) return done;
    took(c, U.take(c.build, loan)); B.touch(c);
    const { boom } = fight().arena; boom[c.id] = (boom[c.id] || 0) + 1;
    return blast(`Doug's ${w.name}`, [t, ...(r.n > 0 ? [] : hits)], done);
  });
}
const groupOf = (x) => x.group || x.id;
/** The higher of two checks. */
const better = (a, b) => (a.auto === 'success' ? true : a.auto === 'failure' ? false : b.auto === 'success' ? false : b.auto === 'failure' || a.value >= b.value);
/** Turning the (last) Accuracy roll over, when that would hit someone it missed. */
function offerHit(t, strikes, tries) {
  const { a, left } = strikes.at(-1);
  const missed = left.filter((x) => !tries.get(x).at(-1).hit);
  for (const r of a.other ? [a, a.other] : [a]) {
    offerCheck(pcOf(t), r.key, 'Accuracy', r, `${shown(a)}, ${missed.length === 1 ? `misses ${missed[0].name}` : 'misses'}`, (y) => {
      const now = missed.filter((x) => { const m = tries.get(x).at(-1); const on = { ...y, value: y.value + m.a.sv - a.sv }; return !m.d || beats(on, m.d); });
      return now.length ? `${shown(y)}, hits ${now.map((x) => x.name).join(' and ')}. Then the damage is rolled` : '';
    });
  }
}
/** What a hit with a feat does besides damage. Returns the words for it. */
function onHit(t, x, f) {
  let text = '';
  if (f.hit) { addFx(x, { name: f.hit.name, text: 'weaker physical attacks', left: 1, by: t.id, mod: f.hit.x.hit }); text += `. Its physical damage ${signed(f.hit.x.hit.dmg)} for a round`; }
  if (f.taunt) {
    const smart = /high/i.test(monOf(x)?.intellect || ''); const n = f.taunt.x.taunt;
    if (!smart) { addFx(x, { name: f.taunt.name, text: `attacks ${t.name} if it can`, left: 1, by: t.id }); text += `. It must go for ${t.name} if it can`; }
    else if (n) { addFx(x, { name: f.taunt.name, text: 'too clever to be drawn in, but distracted', left: 1, by: t.id, mod: { acc: n, cast: n } }); text += `. Its checks ${signed(n)} for a round`; }
    else text += '. It is too clever to be provoked';
  }
  return text;
}
/** Shield Bash: the declaration, and with the first version the shield doesn't protect you this round (Battle Mastery p. 38). */
function bashed(t, feat) {
  (t.did ??= {}).feats = [...declared(t), feat.id];
  const s = sheetOf(t).shield;
  if (/^none$/i.test(feat.risk || 'None') || !s) return;
  addFx(t, { name: feat.name, text: 'the shield protects nothing', left: 1, by: t.id, mod: { def: -(s.def || 0), eva: -Math.max(0, s.eva || 0) } });
}
/** Plunder: one loot roll at once, for something of the same worth. The end of the fight hands it out. */
function plunder(x) {
  const m = monOf(x);
  if (!m) return '';
  if ((fight().plundered ??= []).includes(x.id)) return '. Plundered before';
  fight().plundered.push(x.id);
  const items = rollLoot({ loot: m.loot.filter(([r]) => !/^always/i.test(r)) }, 1, 0, () => two6(`plunder:${x.id}`));
  if (items.length) (fight().plunder ??= []).push({ name: `Plunder, ${x.name}`, items });
  return `. Plunder: ${items.join(', ') || 'nothing'}`;
}
/** Where a weapon's Accuracy and Extra Damage come from, as on the sheet. */
export function attackOf(c, w) {
  const d = B.derive(c.build);
  return [...d.attacks, ...d.sections.flatMap((x) => x.attacks)].find((x) => `s-${x.key}` === w.id);
}
function attackParts(c, w) {
  const a = attackOf(c, w);
  return { acc: partsFor(a?.accParts, w.acc, w.name), dmg: partsFor(a?.dmgParts, w.extra, w.name) };
}

/**
 * Something with a success value of its own against one or more targets: a
 * monster's attack, skill or spell.
 *   act: { name, sv, kind ('eva' | 'fort' | 'will' | ''), half, damage (see parseDamage), magic, mp, left, effect, does (see tally) }
 */
export function strike(t, act, r, list, o = {}) {
  const parsed = parseDamage(act.damage);
  if (parsed?.power != null && !SW.powerRow(parsed.power)) throw new Error(`Add the numbers for Power ${parsed.power} first (Rolls, at the bottom).`);
  if (act.damage && !parsed) throw new Error('Write the damage like 2d+3 or Power 10+4');
  return play(() => strike(byId(t.id), act, r, list.map((x) => byId(x.id)), o), () => {
    pay(t, act.mp); tally(t, act.does);
    if (t.side === 'foe' && !t.pc && (T.on() || AR.guided())) { delete t.plan; (t.used ??= {})[act.name] = fight().round; if (list.length === 1) fight().focus = list[0].id; }
    const own = parsed?.power != null ? 'Magic Power' : act.name;
    const a = act.kind ? check(t, 'acc', [[own, act.sv || 0], ...(act.kind === 'eva' ? R.accParts(t, act.does === 'attack') : []), ...fxParts(t, act.kind === 'eva' ? 'acc' : 'cast'), [BY_HAND, o.acc || 0]], o.dice ?? t.dice) : null;
    const hitBy = []; let low = null;
    const out = resolve(t, act.name, list, (target) => {
      const x = !o.safe && list.length === 1 && strays(t, target, r) ? strayTo(target.area) : target;
      const stray = x === target ? '' : `the shot strays from ${target.name}: `;
      const d = a ? defend(x, t, act.kind === 'eva' ? plusCheck(a, unseen(t, x)) : a, act.kind, act.kind === 'eva' ? 'To hit' : own === act.name ? act.name : 'Casting', { mod: o.their || 0 }) : { hit: true, more: [] };
      const failed = !d.hit && (!act.half || !parsed || a?.auto === 'failure');
      if (failed) return { on: x.name, text: `${stray}${badLuck(a)}${act.kind === 'eva' ? 'miss' : a?.auto === 'failure' ? 'no effect' : 'resisted'}`, more: d.more };
      if (d.hit) hitBy.push(x);
      const how = `${stray}${!d.hit ? 'half, ' : act.kind === 'eva' ? 'hit, ' : ''}`;
      if (!parsed) return { on: x.name, text: `${how}${act.effect || 'it works'}`, more: d.more, hi: `${act.name} on ${x.name}` };
      const roll = foeDamage(parsed, act.name, x);
      if (roll.fumble) return { on: x.name, text: `${stray}double 1s: no damage`, more: [...d.more, noDamage(t)] };
      if (act.does === 'attack' && t.fx.some((y) => y.blast) && roll.low) low = x;
      const def = against(x, act.magic);
      const bonus = [...(act.kind === 'eva' ? [...R.dmgParts(t), ...fxParts(t, 'dmg')] : []), [BY_HAND, o.dmg || 0]];
      const normal = act.does === 'attack';
      const fire = normal && R.burns(t) ? one6(`burn:${x.id}`) : 0;
      const hurt = settle({ base: roll.base + sum(roll.extra), bonus: sum(bonus), half: !d.hit, def });
      const burnt = fire ? Math.max(0, fire - against(x, true)) : 0;
      const l = lose(x, hurt + burnt);
      const venom = normal && hurt + burnt > 0 ? envenom(t, x) : { text: '', more: [] };
      const drunk = normal && R.drinks(t) && hurt + burnt > 0 && t.hp < t.maxHp ? `. ${t.name} heals: ${gain(t, Math.ceil((hurt + burnt) / 2))}` : '';
      return { on: x.name, text: `${how}${l.text}${venom.text}${drunk}`, hi: l.hi, more: [...d.more, ...damageText({ ...roll, half: !d.hit, bonus, def, magic: !!act.magic }), ...(fire ? [`**Burning:** [${fire}], ${burnt} more magic damage`] : []), ...venom.more] };
    });
    if (act.left !== undefined && hitBy.length) hitBy.forEach((x) => addFx(x, { name: act.name, text: act.effect || '', left: act.left, by: t.id }));
    if (low) {
      fight().tokens.filter((y) => y.group === t.group).forEach((y) => { y.fx.filter((z) => z.blast).forEach((z) => { delete z.blast; z.text = 'it blew up'; z.mod = { dmg: -2 }; }); });
      blast(`${t.name}'s weapon`, [t, ...(r.n > 0 ? [] : [low])], out);
    }
    if (act.does === 'attack' && t.side === 'foe' && (T.on() || AR.guided()) && !tooMuch(t, 'attack')) T.again(t);
    return out;
  });
}

/** Rounds in a spell's duration: a number, null = longer than a fight, undefined = nothing stays. */
export function lasts(e) {
  const s = e.dur || '';
  const m = s.match(/\((\d+) ?r\)/i);
  if (m) return +m[1];
  return /^\s*instant\s*$/i.test(s) || !s ? undefined : null;
}
const critOf = (x) => (/^\d+$/.test(x.crit) ? +x.crit : null);
/** Does this spell's Power roll restore HP? */
export const heals = (e, x) => critOf(x) == null && /\b(heal|recover|restore)(s|ed|ing)?\b/i.test(`${e.sum} ${e.text}`) && !/\bMP\b/.test(e.sum || '');
/** What a target resists with ('' = nothing). A friend doesn't resist, except against damage. */
export function resists(e, t, target) {
  if (/can.t|n\/a|optional/i.test(e.res || '') || !e.res) return '';
  const hurts = (e.rolls?.some((x) => !heals(e, x))) || e.table;
  if (t.side === target.side && !hurts) return '';
  return /^fort/i.test(e.res) ? 'fort' : 'will';
}
/** How many targets the spell takes: 1, a number for an area, or 0 = only the caster. */
export function spread(e) {
  const s = e.tar || '';
  if (/^caster/i.test(s) || (/^caster/i.test(e.range || '') && !/area|radius/i.test(s))) return { max: 0 };
  const area = /area|radius/i.test(s) || /line|breakthrough/i.test(e.range || '');
  const n = s.match(/\/\s*(\d+)\s*$/);
  // More targets cost the MP again: always possible with "1 Character X" (multi), or else with Metamagic/Targets.
  return { area, max: area ? (n ? +n[1] : 99) : 1, many: !area, multi: !area && /\bX\s*$/.test(s) };
}

/** A spell marked ⏩ is a minor action (p. 127). */
export const spellTakes = (e) => (/⏩/.test(e.mark || '') ? '' : 'cast');
/** A character casts a spell. o: { acc, dmg, roll (index into rolls), mp, safe, feats: [ids] } */
export function cast(t, e, r, list, o = {}) {
  const c = pcOf(t);
  // What a Fairy Tamer can cast is asked before; playing an action again must still work after a new choice.
  const can = L.caster(c.build, e) || B.derive(c.build).magic.find((m) => m.cls === e.cls);
  const useless = D.spellBlock(c.build, e);
  if (useless) throw new Error(useless);
  canPay(c, o);
  const x = e.rolls?.[o.roll || 0];
  if (x && !SW.powerRow(x.power)) throw new Error(`Add the numbers for Power ${x.power} first (Rolls, at the bottom).`);
  return play(() => cast(byId(t.id), e, r, list.map((y) => byId(y.id)), o), () => {
    const stone = pay(t, o.mp, o.stones);
    tally(t, spellTakes(e));
    const f = featsFor(t, o.feats || []);
    const second = isSecond(t, e);
    declare(t, f);
    if (spellTakes(e)) t.did.double = f.double;
    (t.spells ??= {})[e.name] = fight().round;
    note(`casts ${[e.name, ...f.names].join(', ')}${o.mp || stone ? ` (${[`${o.mp || 0} MP`, stone].filter(Boolean).join(', ')})` : ''}`);
    // The second spell of Double Cast has 10 less Magic Power, but never below 0 (Core II p. 208).
    const less = second ? [['Double Cast', -Math.min(10, can.power)]] : [];
    const magic = [...partsFor(B.derive(c.build).stats[can.key]?.parts, can.power, 'Magic Power'), ...less];
    const mp = sum(magic);
    const parts = [...partsFor([...magic, ...(can.castParts || [])], can.cast + sum(less), 'Magic Power'), ...fxParts(t, 'cast'), ...f.cast, [BY_HAND, o.acc || 0]];
    let a = check(t, 'cast', parts);
    if (f.twice) { const b = check(t, 'cast:b', parts); a = better(a, b) ? { ...a, other: b } : { ...b, other: a }; }
    if (a.auto === 'failure') {
      const more = [`**Casting:** ${sumOf(t, a)}`];
      offerCheck(c, a.key, 'Casting', a, 'double 1s, the spell fails', () => 'double 6s, automatic success. Then the rest is rolled');
      note('Double 1s: the spell fails', '', more);
      const lost = spent(t, e, a);
      if (lost) return blast(lost, [t], { who: t.name, name: e.name, lines: ['Double 1s: the spell fails'], more: [more], hi: [] });
      return { who: t.name, name: [e.name, ...f.names].join(', '), lines: ['Double 1s: the spell fails'], more: [more], hi: [] };
    }
    D.afterSpell(c.build, e);
    const stay = f.lasts && lasts(e) ? lasts(e) * 2 : lasts(e);
    const missed = []; // who resisted, for Change Fate
    const hitBy = [];
    const out = resolve(t, e.name, list, (target) => {
      const y = !o.safe && list.length === 1 && /shot/i.test(r.form) && strays(t, target, r) ? strayTo(target.area) : target;
      const stray = y === target ? '' : `the shot strays from ${target.name}: `;
      const kind = resists(e, t, y);
      const d = kind ? defend(y, t, a, kind, 'Casting', { dice: o.theirDice ?? y.dice }) : { hit: true, more: [`**Casting:** ${sumOf(t, a)}, nothing to resist`] };
      const half = !d.hit && /half/i.test(e.res || '');
      if (a.other) d.more.splice(1, 0, `The other casting roll was [${a.other.dice.join(', ')}]`);
      if (!d.hit) missed.push({ y, d: d.d });
      if (!d.hit && !(half && (x || e.table))) return { on: y.name, text: `${stray}resisted`, more: d.more };
      if (d.hit) hitBy.push(y);
      const how = `${stray}${d.hit ? '' : 'half, '}`;
      const key = `dmg:${y.id}`;
      const dice2 = { roll: (i) => two6(`${key}:${i}`), turned: (i) => turnedBy(`${key}:${i}`) };
      if (x && heals(e, x)) {
        const args = { row: SW.powerRow(x.power), crit: null, extra: mp, bonus: o.dmg || 0 };
        const roll = SW.damage({ ...args, ...dice2 });
        offerPower(c, key, `Healing for ${y.name}`, args, roll, roll.fumble ? 'double 1s, no healing' : `+${roll.total} HP`, (table) => `+${table + mp + (o.dmg || 0)} HP`);
        if (roll.fumble) { SW.changeFails(c, 1); return { on: y.name, text: `${how}double 1s: no healing`, more: [...d.more, noDamage(t).replace('Damage', 'Healing')] }; }
        const text = gain(y, roll.total);
        return { on: y.name, text: `${how}${text}`, hi: `${y.name} +${roll.total} HP`, more: [...d.more, ...healText(roll, x.power, [...magic, [BY_HAND, o.dmg || 0]], key)] };
      }
      if (!x && !e.table) return { on: y.name, text: `${how}${e.sum || 'it works'}`, hi: `${e.name} on ${y.name}`, more: d.more };
      const def = against(y, !e.table);
      const bonus = [['Weak Point', weakBonus(y, { magic: !e.table, type: e.type }).dmg], [BY_HAND, o.dmg || 0]];
      const wide = isSwarm(y) && spread(e).area && !f.alone;
      const dealt = (table) => settle({ base: table + mp, bonus: sum(bonus), half: !d.hit, def }) * (wide ? 2 : 1);
      let base; let text; let crit = false; let turn = () => {};
      if (x) {
        const args = { row: SW.powerRow(x.power), crit: d.hit || f.critHalf ? SW.finalCrit(critOf(x), f.crit) : null, extra: mp };
        // Power Assurance: a first roll of 4 or less is rolled again, and the better one counts.
        let spare = '';
        const sure = (i) => { const one = dice2.roll(i); if (i || !f.sure || one[0] + one[1] > 4) return one; const two = two6(`${key}:sure`); const [hi, lo] = two[0] + two[1] > one[0] + one[1] ? [two, one] : [one, two]; spare = `, the other roll was [${lo.join(', ')}] (${f.sure.name})`; return hi; };
        const roll = SW.damage({ ...args, ...dice2, roll: sure });
        turn = (was) => { if (!spare) offerPower(c, key, `Damage on ${y.name}`, args, roll, was, (table) => `${dealt(table)} damage`); };
        if (roll.fumble) turn('double 1s, no damage');
        if (roll.fumble) { SW.changeFails(c, 1); return { on: y.name, text: `${how}double 1s: no damage`, more: [...d.more, noDamage(t)] }; }
        AR.cheer(roll.rolls.filter((z) => z.crit).length);
        base = roll.table; crit = roll.rolls.some((z) => z.crit); text = tableText(roll, x.power, { key }) + spare;
      } else {
        const from = two6(`${key}:t`); const n = Math.min(12, from[0] + from[1] + turnedBy(`${key}:t`));
        const gives = (k) => e.table.find(([to]) => k <= to)[1];
        base = gives(n); text = `${fateDice(`${key}:t`)}[${from.join(', ')}] = ${n} gives ${base} (the spell's own table)`;
        turn = (was) => { const now = gives(Math.min(12, 14 - from[0] - from[1] + Fate.bonus(c))); if (Fate.ready(c) && now > base && !fateOf(`${key}:t`)) offer(c, `${key}:t`, `Damage on ${y.name}`, from, was, `${dealt(now)} damage`); };
      }
      const n = dealt(base);
      const l = lose(y, n);
      if (!down(y)) turn(`${n} damage`);
      return {
        on: y.name, text: `${how}${crit ? 'critical, ' : ''}${l.text}`, hi: crit && l.hi ? `${l.hi} (critical)` : l.hi,
        more: [...d.more, ...damageText({ dice: text, base, extra: magic, half: !d.hit, bonus, def, magic: !e.table }), ...(wide ? [WIDE] : [])],
      };
    });
    if (missed.length) {
      offerCheck(c, a.key, 'Casting', a, `${shown(a)}, ${missed.length === 1 ? `${missed[0].y.name} resists` : 'resisted'}`, (z) => {
        const now = missed.filter((m) => m.d && beats(z, m.d));
        return now.length ? `${shown(z)}, ${now.map((m) => m.y.name).join(' and ')} can't resist` : '';
      });
    }
    if (stay !== undefined) hitBy.filter((y) => !down(y)).forEach((y) => addFx(y, { name: e.name, text: e.sum || '', left: stay, by: t.id }));
    B.touch(c);
    const lost = spent(t, e, a);
    if (lost) blast(lost, [t, ...list.filter((y) => y !== t)], out);
    return { ...out, name: [e.name, ...f.names].join(', ') };
  });
}
/** Is this the second spell after declaring Double Cast? */
export const isSecond = (t, e) => !!t.did?.double && !!spellTakes(e);

/** A bullet that heals: no Accuracy, the gun's Extra Damage counts (p. 179). */
export function shootHeal(t, w, e, target, o = {}) {
  const c = pcOf(t);
  const x = e.rolls[0];
  if (!SW.powerRow(x.power)) throw new Error(`Add the numbers for Power ${x.power} first (Rolls, at the bottom).`);
  canPay(c, o);
  return play(() => shootHeal(byId(t.id), w, e, byId(target.id), o), () => {
    const stone = pay(t, o.mp, o.stones); tally(t, 'attack');
    if (stone) note(`pays ${o.mp} MP, ${stone}`);
    return resolve(t, e.name, [target], (y) => {
      const key = `dmg:${y.id}`;
      const args = { row: SW.powerRow(x.power), crit: null, extra: w.extra, bonus: o.dmg || 0 };
      const roll = SW.damage({ ...args, roll: (i) => two6(`${key}:${i}`), turned: (i) => turnedBy(`${key}:${i}`) });
      offerPower(c, key, `Healing for ${y.name}`, args, roll, roll.fumble ? 'double 1s, no healing' : `+${roll.total} HP`, (table) => `+${table + w.extra + (o.dmg || 0)} HP`);
      if (roll.fumble) { SW.changeFails(c, 1); return { text: 'double 1s: no healing', more: [noDamage(t).replace('Damage', 'Healing')] }; }
      return { text: gain(y, roll.total), hi: `${y.name} +${roll.total} HP`, more: healText(roll, x.power, [...attackParts(c, w).dmg, [BY_HAND, o.dmg || 0]], key) };
    });
  });
}

// ---------- items (swuse.js) ----------
/** Who has the party bag here: its carrier, or the first one when they aren't in this fight. null: no bag. */
export function carrier() {
  if (!I.isOn()) return null;
  const all = sideOf('pc').filter((t) => pcOf(t)?.build);
  return all.find((t) => t.pc === I.carrier()?.id) || all[0] || null;
}
/** Can this one use the bag like their own gear? */
export const reachesBag = (t) => I.isOn() && !!t.pc && (I.forAll() || carrier() === t);
/** How many are left that nobody was handed. */
export const spare = (g) => (g.qty || 1) - (fight().handed || []).filter((h) => h.uid === g.uid).length;
const left = (list) => list.filter((x) => spare(x.g || x) > 0);
export const itemsOf = (t) => (t.pc && pcOf(t)?.build ? left([...U.things(U.atHand(pcOf(t).build, reachesBag(t))), ...AR.usable(pcOf(t))]) : []);
/** One of them by its id: { g, use }, or null. The Arena's own things are not in the gear. */
export const itemAt = (t, id) => { const own = AR.usable(pcOf(t)).find((x) => x.g.uid === id); if (own) return own; const g = U.findAt(pcOf(t).build, id); const use = g && U.useOf(g); return use ? { g, use } : null; };
export const stonesOf = (t) => (t.pc && pcOf(t)?.build ? U.stones(U.atHand(pcOf(t).build, reachesBag(t))) : []);
/** What is in the bag while someone else carries it. */
export const beyond = (t) => (I.isOn() && t.pc && !reachesBag(t) ? left(U.things(I.bag())) : []);
/** Why using this is more than the book allows, or ''. */
export const outOfReach = (t, g) => (I.inBag(g) && !reachesBag(t) ? `${carrier().name} carries the party bag, so by the book they hand it over first.` : '');

// Handing something over: a major action, and taking it is a minor action
// on a later turn of the other one, in the same area (Core I p. 140).
export const handTo = (t) => sideOf('pc').filter((x) => x !== t && x.area === t.area && !down(x) && pcOf(x)?.build);
export function handOver(id, gearId, to) {
  change(() => {
    const t = byId(id); const name = B.itemOf(U.findAt(pcOf(t).build, gearId)).name;
    tally(t, 'other');
    (fight().handed ??= []).push({ id: uid(), by: id, to, uid: gearId, name });
    note(`hands ${name} to ${byId(to).name}`);
  });
}
const placeOf = (h) => (I.find('bag', h.uid) ? 'bag' : byId(h.by)?.pc);
/** What is held out to this one and still there. */
export const offered = (t) => (fight().handed || []).filter((h) => h.to === t.id && I.find(placeOf(h), h.uid));
export function receive(handId) {
  change(() => {
    const f = fight(); const h = f.handed.find((x) => x.id === handId); const t = byId(h.to);
    const from = placeOf(h);
    f.handed = f.handed.filter((x) => x !== h);
    const now = I.move(from, t.pc, h.uid, 1);
    if (!now) return;
    f.hist.at(-1).took = [{ moved: { from, to: t.pc, uid: h.uid, now } }];
    note(`takes ${h.name} from ${byId(h.by).name}`);
  });
}
function giveBack({ from, to, uid: was, now }) {
  const id = I.move(to, from, now, 1);
  if (id && !I.find(from, was)) I.find(from, id).uid = was; // the snapshot knows it by its old id
}
/** Who can get it: the user, and for what is sprinkled or touches, friends in the same area. */
export const itemTargets = (t, use) => (use.to === 'touch' ? [t, ...sideOf('pc').filter((x) => x !== t && !x.fled && x.area === t.area && pcOf(x)?.build)] : [t]);
/** Potion Master: one potion a round for yourself is a minor action (Core II p. 211). */
export const quickPotion = (t, use, target) => use.take === 'potion' && target === t && !t.did?.potion && has(t, 'potion-master', /^$/);
/** Use an item (p. 294). o: { more: added by you } */
export function useItem(t, gearId, target, o = {}) {
  const c = pcOf(t); const { g, use } = itemAt(t, gearId);
  if (use.power != null && !SW.powerRow(use.power)) throw new Error(`Add the numbers for Power ${use.power} first (Rolls, at the bottom).`);
  return play(() => useItem(byId(t.id), gearId, byId(target.id), o), () => {
    if (quickPotion(t, use, target)) (t.did ??= {}).potion = true; else if (!use.minor) tally(t, 'other');
    if (g.arena) AR.spend(c, g.arena); else { took(c, U.take(c.build, U.findAt(c.build, gearId))); B.touch(c); }
    const frown = use.take === 'potion' && AR.frown(c, 'potion');
    if (frown) note(frown);
    return resolve(t, use.item.name, [target], (x) => {
      const y = pcOf(x);
      const said = []; let more = []; let hi = '';
      if (use.max) P.raise(y.build, use.max);
      if (use.what) {
        const key = `item:${x.id}`;
        const r = U.recover(use, { by: c, on: y, more: o.more, roll: (i) => two6(`${key}:${i}`), turned: (i) => turnedBy(`${key}:${i}`) });
        if (r.roll?.fumble) SW.changeFails(c, 1);
        const turn = () => offerPower(c, key, use.item.name, r.args, r.roll, r.roll.fumble ? 'double 1s, nothing' : `+${r.n} ${use.what}`, (table) => `+${Math.max(0, table + r.args.extra)} ${use.what}`);
        if (r.roll?.fumble) said.push(`double 1s: no ${use.what} back`);
        else if (use.what === 'HP') said.push(gain(x, r.n));
        else { P.gainMp(y.build, r.n); B.touch(y); const now = vit(x); said.push(now.mp == null ? 'has no MP' : `+${r.n} MP, MP ${now.mp}/${now.maxMp}`); }
        const v = vit(x);
        if (r.roll && (use.what === 'HP' ? v.hp < v.maxHp : v.mp < v.maxMp)) turn();
        if (r.n) hi = `${x.name} +${r.n} ${use.what}`;
        more = r.roll?.fumble ? [noDamage(t).replace('Damage', 'Power')] : [...(r.roll ? [`**Power dice:** ${tableText(r.roll, use.power, { key })}`] : []), `**Restores:** ${once(`${r.roll ? r.roll.table : 0}${plus(r.parts)} = **${r.n}**`)}`];
      }
      if (use.wake) { P.wake(y.build); B.touch(y); const v = vit(x); said.push(`awake, HP ${v.hp}/${v.maxHp}`); hi = `${x.name} wakes up`; }
      if (use.fx) { addFx(x, { name: use.item.name, by: t.id, ...use.fx, ...(use.max ? { plus: use.max } : {}) }); if (!use.what) hi = `${use.item.name} on ${x.name}`; }
      if (!use.what && !use.wake) said.push(use.words || use.item.note || 'used');
      else if (use.words && !use.wake) said.push(use.words);
      return { on: x.name, text: said.join('. '), hi, more };
    });
  });
}

/** The drain and the lever of the Puddle Battlefield: a major action. */
export function pump(id, what) {
  change(() => { const t = byId(id); const x = AR.pumps(t).find((y) => y.id === what); if (!x) return; delete t.plan; tally(t, 'other'); AR.pump(what); note(`${{ open: 'opens the drain', close: 'closes the drain', lever: 'pulls the lever' }[what]}`, `${t.name} ${{ open: 'opens the drain', close: 'closes the drain', lever: 'pulls the lever' }[what]}`); });
}
/** Excitement Points by hand, and whom the friend attacks. */
export function cheer(n) { change(() => { AR.cheer(n); note(`Excitement Points ${signed(n)}`); }); }
export function aim(id) { fight().arena.aim = id; store(); emit(); }

/** Something you handle yourself: only written down. */
export function write(text) { change(() => note(text)); }

// ---------- by hand ----------
/** Change HP or MP. d < 0 takes away; physical: Defense counts. gun: Bulletproof armor lowers it and loses a use. */
export function adjust(id, what, d, physical = false, gun = false) {
  change(() => {
    const t = byId(id);
    if (what === 'mp') {
      if (t.pc) { const c = pcOf(t); if (d > 0) P.gainMp(c.build, d); else P.spendMp(c.build, Math.min(-d, P.vitals(c.build).mp)); B.touch(c); }
      else if (t.mp != null) t.mp = Math.max(0, Math.min(t.maxMp, t.mp + d));
      const v = vit(t);
      note(`${t.name}: ${signed(d)} MP, MP ${v.mp}/${v.maxMp}`);
    } else if (d < 0) {
      const vest = gun && UP.vest(pcOf(t)?.build);
      const stop = vest ? B.itemOf(vest).def || 0 : 0;
      if (vest) { UP.wear(vest); B.touch(pcOf(t)); }
      const l = lose(t, Math.max(0, -d - against(t, !physical) - stop));
      note(`${t.name}: ${l.text}${vest ? `. Bulletproof armor stopped up to ${stop}, ${UP.left(vest)} uses left` : ''}`, l.hi);
      burst();
    } else {
      note(`${t.name}: ${gain(t, d)}`, `${t.name} +${d} HP`);
      if (t.out && !t.main && groupOk(t)) t.out = false;
    }
  });
}
/** Say the password of a Fairy Weapon ('' ends the type). */
export function password(id, gear, type) {
  change(() => {
    const t = byId(id); const c = pcOf(t); const g = c.build.gear.find((x) => x.uid === gear);
    if (UP.typeNow(g) === type) return;
    UP.wake(g, type); B.touch(c);
    note(`${t.name}: password for ${B.itemOf(g).name}, ${type ? `${type.toLowerCase()} damage` : 'no type'} (Minor Action)`);
  });
}
const groupOk = (t) => !fight().tokens.some((x) => x.group === t.group && x.main && x.hp <= 0);
export function setDice(id, on) {
  const t = byId(id);
  fight().tokens.filter((x) => x.group === t.group).forEach((x) => { x.dice = on; });
  store(); emit();
}
export function flee(id, back = false) {
  change(() => {
    const t = byId(id);
    (t.group ? fight().tokens.filter((x) => x.group === t.group) : [t]).forEach((x) => { x.fled = !back; });
    note(`${t.name} ${back ? 'is back' : 'leaves the fight'}`, `${t.name} ${back ? 'is back' : 'leaves'}`);
  });
}
export function deathCheck(id) { return play(() => deathCheck(id), () => dying(byId(id))); }
function dying(t) {
  const c = pcOf(t); const key = `death:${t.id}`;
  const r = P.deathCheck(c, turnedBy(key), two6(key));
  if (!r.success) offerCheck(c, key, 'Death Check', r, `${shown(r)} against ${r.target}, dies`, (x) => (x.auto === 'success' ? 'double 6s, wakes up at 1 HP' : x.success ? `${x.value}, survives` : ''), 'check');
  B.touch(c);
  const text = r.auto === 'success' ? 'wakes up at 1 HP' : r.success ? 'survives, still unconscious' : 'dies';
  note(`${t.name}, Death Check: ${shown(r)} against ${r.target}, ${text}${fateWord(key)}`, `${t.name} ${text}`);
  return { who: t.name, name: 'Death Check', lines: [`${two(r)} ${shown(r)} against ${r.target}: ${text}`], hi: [] };
}
export function wake(id) {
  change(() => { const t = byId(id); const c = pcOf(t); P.wake(c.build); B.touch(c); note(`${t.name} wakes up`, `${t.name} wakes up`); });
}
/** A monster joins after the fight started. It acts from the next chance on. */
export function join(monId) {
  step();
  const ok = addMonster(monId);
  if (ok) { const t = fight().tokens.at(-1); note(`${monOf(t).name}${t.letter ? ` ${t.letter}` : ''} joins the fight`, `${monOf(t).name} joins`); store(); } else fight().hist.pop();
  return ok;
}

// ---------------------------------------------------------------
// A monster's skills as buttons
// ---------------------------------------------------------------
const HEAD = /^[●◯〇○►▶⏩🗨△]/u;
/**
 * The skills of a section: [{ name, text, act }]. act is only there when the
 * book's heading gives the numbers: "Name/5(12)/Willpower/Half".
 */
export function skillsOf(t) {
  const m = monOf(t);
  if (!m) return [];
  const out = [];
  let where = '';
  for (const l of m.skills.split('\n')) {
    if (/^●/.test(l)) { where = l.slice(1).trim(); continue; }
    if (HEAD.test(l) || !out.length) out.push({ head: l.trim(), where, text: '' }); else out.at(-1).text += `${out.at(-1).text ? '\n' : ''}${l}`;
  }
  const own = (s) => !s.where || /^all/i.test(s.where) || !t.label || s.where.toLowerCase().split(/[,/&]| and /).some((x) => { const a = x.replace(/\(.*\)/, '').trim().replace(/s$/, ''); return a && t.label.toLowerCase().includes(a); });
  const extra = t.rare && R.borrowed(t);
  return [...out.filter((s) => s.head && own(s)).map((s) => {
    const quick = /^[^\p{L}\d]*⏩/u.test(s.head) ? { quick: true } : {}; // a minor action
    const name = s.head.replace(/^(?:[●◯〇○►▶⏩🗨△\uFE0E\uFE0F]|\s)+/u, '');
    const h = name.match(/^(.*?)\s*\/\s*(\d+)\s*(?:\(\d+\))?\s*\/\s*(evasion|fortitude|willpower)\s*\/\s*(half|neg)/i);
    const spells = name.match(/^(.*?magi.*?)(\d+)\s*level?\s*[/,]\s*magic power\s*(\d+)/i);
    if (spells) return { name, text: s.text, magic: { cls: castersOf(spells[1]), level: +spells[2], power: +spells[3] } };
    if (!h) return { name, text: s.text, major: /^[^\p{L}\d]*►/u.test(s.head), ...quick };
    const dmg = s.text.replace(/−|–/g, '-').match(/(\d+d(?:6)?\s*(?:[+-]\s*\d+)?)[^.]{0,40}?\bdamage/i);
    const left = s.text.match(/\((\d+) ?rounds?\)/i);
    return {
      name: h[1], text: s.text, ...quick,
      act: {
        name: h[1], does: /^[^\p{L}\d]*►/u.test(s.head) ? 'other' : '', sv: +h[2], kind: { e: 'eva', f: 'fort', w: 'will' }[h[3][0].toLowerCase()], half: /half/i.test(h[4]),
        damage: dmg ? dmg[1].replace(/\s/g, '') : '', magic: !/physical damage/i.test(s.text), ...(left ? { left: +left[1], effect: '' } : {}),
        range: s.text.match(/range[^:]*:\s*["“]?([^”"]+)/i)?.[1] || '',
      },
    };
  }), ...(extra ? [extra] : [])];
}
const SHOOTS = /\b(bow|crossbow|gun|cannon|battery|javelin)\b(?! for playing)/i;
/**
 * How far this section's normal attack goes, from the skills in the library:
 * 0 = melee only, or the areas away. only: it can't be used in melee (a bow, a gun).
 */
export function attackReach(t) {
  const name = partOf(t)?.attack || '';
  const only = SHOOTS.test(name);
  const word = name.toLowerCase().replace(/(es|s)$/, '');
  let far = 0;
  for (const k of skillsOf(t)) {
    if (k.act || k.magic) continue;
    const text = `${k.name}. ${k.text}`;
    // Which sentence is about this attack? "The Machine Gun is …", "Tail attacks can …", "makes a Shooting Attack with a bow".
    for (const line of text.split(/\.\s+(?=[A-Z])/)) {
      const range = line.match(/range(?:\/area)?:?\s*["“”]?\s*([12])\s*\(/i);
      if (!range || /\d+d\b/i.test(line)) continue;
      const own = word && !/^(none|weapon)$/.test(word) && line.toLowerCase().includes(word) && (/attack|gun weapon/i.test(line));
      const shot = /^weapon$/.test(word) && /(shooting|thrown|throwing) attack/i.test(line);
      const any = name && !/^none$/i.test(name) && /\branged attack (with|using|on)\b|melee attacks? (with|that)\b|all attacks are/i.test(line);
      if (own || shot || any) far = Math.max(far, +range[1]);
    }
  }
  return { far: far || (only ? 2 : 0), only };
}
/** Classes behind "Truespeech Magic, Spiritualism Magic". */
const castersOf = (text) => (B.book()?.classes || []).filter((c) => c.magic && text.toLowerCase().includes(c.magic.replace(/ magic$/i, '').toLowerCase())).map((c) => c.name);
/** Damage spells a monster with this magic could use, as { e, act }. */
export function foeSpells({ cls, level, power }) {
  return (L.library()?.entries || []).filter((e) => e.kind === 'spell' && cls.includes(e.cls) && e.lvl <= level && !e.npc && e.rolls?.some((x) => critOf(x) != null) && !/bullet/i.test(e.tar || ''))
    .map((e) => {
      const x = e.rolls.find((y) => critOf(y) != null);
      return { e, act: { name: e.name, sv: power, kind: resistOf(e), half: /half/i.test(e.res || ''), damage: `Power ${x.power}+${power}`, magic: true, mp: L.mpCost(e) || 0, range: e.range || '', does: spellTakes(e) } };
    }).sort((a, b) => a.e.lvl - b.e.lvl);
}
/** Healing spells for one target that a monster with this magic could use: [{ e, power, plus, mp }], the strongest last. */
export function foeHeals({ cls, level, power }) {
  return (L.library()?.entries || []).filter((e) => e.kind === 'spell' && cls.includes(e.cls) && e.lvl <= level && !e.npc && spread(e).max === 1 && !/bullet/i.test(e.tar || '') && spellTakes(e) && e.rolls?.some((x) => heals(e, x)))
    .map((e) => ({ e, power: e.rolls.find((x) => heals(e, x)).power, plus: power, mp: L.mpCost(e) || 0 })).sort((a, b) => a.e.lvl - b.e.lvl);
}
/** An enemy heals a friend or itself with one of them. */
export function mend(id, key, on) {
  const spell = skillsOf(byId(id)).filter((k) => k.magic).flatMap((k) => foeHeals(k.magic)).find((x) => x.e.id === key);
  const row = SW.powerRow(spell.power);
  if (!row) throw new Error(`Add the numbers for Power ${spell.power} first (Rolls, at the bottom).`);
  return play(() => mend(id, key, on), () => {
    const t = byId(id); delete t.plan;
    pay(t, spell.mp); tally(t, 'cast');
    note(`casts ${spell.e.name}${spell.mp ? ` (${spell.mp} MP)` : ''}`);
    return resolve(t, spell.e.name, [byId(on)], (y) => {
      const r = SW.damage({ row, crit: null, extra: spell.plus, roll: (i) => two6(`heal:${i}`) });
      if (r.fumble) return { on: y.name, text: 'double 1s: no healing', more: ['**Healing dice:** [1, 1], nothing'] };
      return { on: y.name, text: gain(y, r.total), hi: `${y.name} +${r.total} HP`, more: healText(r, spell.power, [['Magic Power', spell.plus]], 'heal') };
    });
  });
}
/** Does a skill's text give it more than one target? */
export const wide = (text) => /target:\s*(all|[\d-]+ areas?|\d+m radius)|any number|\/line/i.test(text || '');
const resistOf = (e) => (/can.t|n\/a|optional/i.test(e.res || '') ? '' : /^fort/i.test(e.res || '') ? 'fort' : 'will');

// ---------------------------------------------------------------
// Daemon's Line: Combat Events, escaping, Guardian Fellows (swswarm.js)
// ---------------------------------------------------------------
export const isSwarm = (t) => !!monOf(t)?.swarm;
export const swarmed = () => sideOf('foe').some(isSwarm);
const WIDE = '**Combat Event:** doubled, because it hits a wide area';
/** The Might depends on how many characters take part (p. 22). Fellows count, Guardian Fellows don't (p. 28). */
function measure() {
  if (fight().step !== 'setup') return;
  const f = fight();
  const x = f.line?.more; // more enemies for more characters (Prologue)
  if (x && sideOf('foe').length && f.line.heads !== heads()) {
    f.line.heads = heads();
    const have = groups().filter((g) => g.mon === x.id).map((g) => g.id); const want = heads() >= x.from ? Math.ceil(heads() / 2) : 0;
    while (have.length > want) dropGroup(have.pop());
    if (have.length < want) addMonster(x.id, want - have.length);
  }
  for (const t of sideOf('foe').filter(isSwarm)) t.hp = t.maxHp = S.might(monOf(t).swarm, heads());
  if (!f.guards) return;
  f.guards = [...fellows(), ...guardians().slice(-S.most(sideOf('pc').length))];
  for (const g of guardians()) { const max = S.maxMp(S.guard(g.n), guardLevel()); g.mp = g.mp === g.max ? max : Math.min(g.mp, max); g.max = max; }
}
/** A check of a character against a Target Number: { ok, line, more }. was, then: what failing and passing mean. */
function withstand(t, kind, tn, key, was, then) {
  const r = check(t, key, guardParts(t, kind));
  const good = (x) => x.auto === 'success' || (x.auto !== 'failure' && x.value >= tn);
  const ok = good(r);
  if (!ok && t.pc) offerCheck(pcOf(t), key, `${t.name}'s ${RESIST[kind]}`, r, `${shown(r)} against ${tn}, ${was}`, (x) => (good(x) ? `${shown(x)}, ${then}` : ''));
  return { ok, line: `${RESIST[kind]} ${shown(r)} against ${tn}`, more: `**${t.name}'s ${RESIST[kind]}:** ${sumOf(t, r)}, against ${tn}` };
}

/** The enemy's turn in a Combat Event: no Accuracy, random targets (p. 22-23). o.mp: Magic Power, where the book gives none. */
export function swarmTurn(id, o = {}) {
  return play(() => swarmTurn(id, o), () => {
    const t = byId(id); const s = monOf(t).swarm;
    tally(t, 'attack');
    const out = { who: t.name, name: 'Attack', lines: [], more: [], hi: [] };
    const say = (name, x, text, hi = '', more = []) => {
      out.lines.push(x ? `${x.name}: ${text}` : text); out.more.push(more); if (hi) out.hi.push(hi);
      note(x ? `${name} on ${x.name}: ${text}` : text, hi, more);
    };
    if (s.shock) {
      for (const x of alive('pc')) {
        const l = lose(x, settle({ base: 1, def: against(x, true) }));
        const w = down(x) ? { ok: true } : withstand(x, 'will', s.shock, `shock:${x.id}`, '−1 to all checks for a round', 'no penalty');
        if (!w.ok) addFx(x, { name: 'Shocked', text: 'all checks', left: 1, by: t.id, mod: all(-1) });
        say('Shock', x, `${l.text}${w.line ? `. ${w.line}${w.ok ? '' : ': −1 to all checks for a round'}` : ''}`, l.hi, w.more ? [w.more] : []);
      }
    }
    if (!alive('pc').length) return out;
    if (s.cast && one6('way') <= s.cast.on) { swarmSpell(t, s.cast, o, say); return out; }
    const list = swarmTargets(s);
    if (!list.length) say('Attack', null, 'Nobody is hit');
    const low = [];
    for (const x of list) {
      const from = two6(`swarm:${x.id}`); let n = from[0] + from[1]; let text = `[${from.join(', ')}] = ${n}`;
      if (s.flip && !t.flipped && n < 7) { t.flipped = true; n = 15 - n; text += `, turned over and +1 = ${n}`; }
      if (s.low && n <= s.low.max) low.push(x);
      const hurt = s.weak && (s.weak.eq ? t.hp * 2 <= t.maxHp : t.hp * 2 < t.maxHp);
      const bonus = [...fxParts(t, 'dmg'), ['Unique skill', (s.high && n >= s.high.min ? s.high.plus : 0) + (hurt ? s.weak.plus : 0)]];
      const def = against(x, false);
      const l = lose(x, settle({ base: n + s.dmg, bonus: sum(bonus), def }));
      const more = damageText({ dice: text, base: n, extra: [[s.n, s.dmg]], bonus, def });
      let after = '';
      if (s.rider && !down(x)) {
        const { rider } = s;
        const bad = rider.tired ? 'Fatigue +1' : `${rider.mod} to all checks`;
        const w = withstand(x, 'fort', rider.tn, `rider:${x.id}`, bad, 'nothing more happens');
        more.push(w.more); after = `. ${w.line}${w.ok ? '' : `: ${bad}`}`;
        if (!w.ok && rider.tired) { if (x.pc) tire(pcOf(x), 1, s.n, true); }
        else if (!w.ok) addFx(x, { name: rider.n, text: rider.text || 'all checks', by: t.id, mod: all(rider.mod) });
      }
      say('Attack', x, `${l.text}${after}`, l.hi, more);
    }
    if (low.length) addFx(t, { name: 'Gathering strength', text: 'more damage in the next round', left: 2, by: t.id, mod: { dmg: s.low.plus } });
    return out;
  });
}
const all = (n) => ({ acc: n, eva: n, res: n, cast: n });
function swarmTargets(s) {
  const left = alive('pc');
  if (s.targets === 'each') return left.filter((x) => one6(`each:${x.id}`) <= 3);
  const n = s.targets === 'half' ? Math.ceil(one6('many') / 2) : s.targets;
  const out = [];
  for (let i = 0; i < n && left.length; i++) { const x = pickOne(`who:${i}`, left); out.push(x); left.splice(left.indexOf(x), 1); }
  return out;
}
function swarmSpell(t, spell, o, say) {
  const x = pickOne('who:0', alive('pc')); const mp = spell.mp ?? o.mp;
  if (mp == null) { say(spell.n, x, `the book gives no Magic Power for it, so work out ${spell.n} by hand`); return; }
  const a = check(t, 'cast', [['Magic Power', mp], ...fxParts(t, 'cast')], false);
  const d = defend(x, t, a, 'will', 'Casting');
  const roll = foeDamage({ power: spell.power, plus: mp }, spell.n, x);
  if (roll.fumble) { say(spell.n, x, 'double 1s: no damage', '', [...d.more, noDamage(t)]); return; }
  const def = against(x, true);
  const l = lose(x, settle({ base: roll.base + sum(roll.extra), half: !d.hit, def }));
  say(spell.n, x, `${d.hit ? '' : 'half, '}${l.text}`, l.hi, [...d.more, ...damageText({ ...roll, half: !d.hit, def, magic: true })]);
}

// ---------- escaping (p. 23) ----------
/** '' when the party can try now, or why not. */
export function fleeBlock() {
  const f = fight();
  if (guardians().length || f.line?.pro) return 'Nobody can escape from a fight in a Shallow Abyss';
  return f.side === 'pc' && !f.turn && !sideOf('pc').some((t) => t.acted || t.began === f.round) ? '' : 'Only at the start of your side\'s round';
}
/** The whole party leaves. carry: { [who can't act]: who carries them }. Whoever stays behind dies. */
export function escape(carry = {}) {
  return play(() => escape(carry), () => {
    const f = fight();
    const level = Math.max(0, ...alive('foe').map((t) => monOf(t)?.level || 0));
    const out = { who: 'Escape', name: `the highest level is ${level}`, lines: [], more: [], hi: [] };
    const say = (text, hi = '', more = []) => { out.lines.push(text); out.more.push(more); if (hi) out.hi.push(hi); note(text, hi, more); };
    const runners = alive('pc');
    const fallen = sideOf('pc').filter((t) => !t.fled && !runners.includes(t) && pcOf(t)?.build && !vit(t).dead);
    for (const t of runners) {
      const c = pcOf(t); const key = `flee:${t.id}`;
      const theirs = two6(`${key}:foe`); const tn = level + theirs[0] + theirs[1];
      const r = check(t, key, S.escapeParts(c, Object.values(carry).includes(t.id)));
      const good = (x) => x.auto === 'success' || (x.auto !== 'failure' && x.value >= tn);
      const more = [`**${t.name}'s Escape Check:** ${sumOf(t, r)}`, `**To beat:** [${theirs.join(', ')}] + level ${level} = **${tn}**`];
      t.fled = true;
      if (good(r)) { say(`${t.name}: ${shown(r)} against ${tn}, escapes unharmed`, `${t.name} escapes`, more); continue; }
      const was = `${shown(r)} against ${tn}, hurt while escaping`;
      offerCheck(c, key, `${t.name}'s Escape Check`, r, was, (x) => (good(x) ? `${shown(x)}, escapes unharmed` : ''));
      const row = SW.powerRow(S.ESCAPE.power);
      if (!row) throw new Error(`Add the numbers for Power ${S.ESCAPE.power} first (Rolls, at the bottom).`);
      const hit = SW.damage({ row, crit: S.ESCAPE.crit, extra: level, roll: (i) => two6(`${key}:dmg:${i}`) });
      if (hit.fumble) { say(`${t.name}: ${was}, but double 1s: no damage`, `${t.name} escapes`, [...more, noDamage({})]); continue; }
      const l = lose(t, hit.total);
      say(`${t.name}: ${was}. ${l.text}`, l.hi || `${t.name} escapes`, [...more, `**Damage dice:** ${tableText(hit, S.ESCAPE.power)}`, `**Damage:** ${hit.table}, +${level} level = **${hit.total}** (Defense does not count)`]);
      if (vit(t).hp <= 0) say(`${t.name}, Death Check: ${dyingLine(t)}`);
    }
    for (const t of fallen) {
      t.fled = true;
      const by = carry[t.id] && byId(carry[t.id]);
      if (by) say(`${by.name} carries ${t.name} away`);
      else { const c = pcOf(t); Object.assign(P.now(c.build), { out: true, dead: true }); B.touch(c); say(`${t.name} is left behind and dies`, `${t.name} dies`); }
    }
    f.away = 'escape'; f.turn = null;
    return out;
  });
}
const dyingLine = (t) => dying(t).lines[0];

// ---------- Guardian Fellows (p. 25-26), and other Fellows (Core I p. 196-203) ----------
export const fellows = () => (fight().guards || []).filter((g) => g.npc);
export const guardians = () => (fight().guards || []).filter((g) => !g.npc);
/** How many adventurers there are: characters and ordinary Fellows. */
export const heads = () => sideOf('pc').length + fellows().length;
const guardOf = (n) => fight().guards?.find((g) => g.n === n);
export const guardsLeft = () => { const f = fight(); return f.side === 'pc' && alive('pc').length ? (f.guards || []).filter((g) => (g.did !== f.round && !(g.resting >= f.round)) || g.die) : []; };
export const guardLevel = () => S.partyLevel(sideOf('pc').map(pcOf).filter(Boolean));
const saved = () => state.swPlay?.line?.guard || {};
export function toggleGuard(n) {
  const f = fight(); const have = f.guards || [];
  const max = S.maxMp(S.guard(n), guardLevel()); const old = saved()[n] || {};
  f.guards = have.some((g) => g.n === n) ? have.filter((g) => g.n !== n)
    : [...fellows(), ...[...guardians(), { n, max, mp: Math.min(max, old.mp ?? max), day: old.day ?? null }].slice(-S.most(sideOf('pc').length))];
  store(); emit();
}
/** Bring a Fellow along, or not. x: { npc (id of the card), n, mp, max, acts } from asFighter() in swfellow.js */
export function toggleFellow(x) {
  const f = fight(); const have = f.guards || [];
  if (have.some((g) => g.npc === x.npc)) f.guards = have.filter((g) => g.npc !== x.npc);
  else {
    let { n } = x; // the name tells them apart
    for (let i = 2; have.some((g) => g.n === n); i++) n = `${x.n} (${i})`;
    f.guards = [...have, { ...x, n }];
  }
  measure(); store(); emit();
}
export function setGuardMp(n, mp) { const g = guardOf(n); g.mp = Math.max(0, Math.min(g.max, mp)); store(); emit(); }
/** After the fight their MP stay as they are, for the next one in the same Shallow Abyss. */
function keepGuards() {
  const trip = state.swPlay.line;
  if (guardians().length && trip) { trip.guard ??= {}; for (const g of guardians()) trip.guard[g.n] = { mp: g.mp, day: g.day }; }
  for (const g of fellows()) { const own = state.npcs.find((x) => x.id === g.npc)?.fellow; if (own) { if (g.mp < g.max) own.now = g.mp; else delete own.now; } }
  if (fellows().length) save('npcs');
}
/** The same for the train guards of the Prologue. */
function keepAllies() {
  const pro = state.swPlay.line?.pro;
  if (pro?.help) for (const t of sideOf('pc').filter((x) => x.ally != null)) pro.help[t.ally] = { hp: t.hp, mp: t.mp };
}
const actor = (g) => ({ id: `g:${g.n}`, side: 'pc', name: g.n, area: 'front', fx: [] });
/** Run something a guardian does, with its name in the log. */
function asGuard(g, fn) { const f = fight(); f.actor = g.n; f.turn = null; try { return fn(actor(g)); } finally { delete f.actor; } }
function guardDone(g) { g.die = null; g.did = fight().round; if (!fight().away && sideDone()) passSide(); }
export function guardRoll(n) {
  change(() => { const g = guardOf(n); asGuard(g, (t) => { tick(t); g.did = fight().round; g.die = rollDie(6); note(`rolled ${g.die}`); }); });
}
export function guardSkip(n) { change(() => { const g = guardOf(n); asGuard(g, () => note('does nothing')); guardDone(g); }); }
/** What the die allows: up to two actions, more where a row has a choice. */
export const guardActs = (g) => (g.npc ? g.acts.filter((a) => S.rowOf(g.die).includes(a.r)) : S.acts(S.guard(g.n), guardLevel(), S.rowOf(g.die)));
/** What the numbers of a table are added to: a Guardian Fellow's grow with the party, others are finished. */
export const guardPlus = (g) => (g.npc ? 0 : guardLevel());
export const usedUp = (g, a) => !!a.once && g.day != null && g.day === (state.swPlay?.line?.day ?? 0);
export const guardCost = (a, n) => (a.mp || 0) * (a.many ? Math.max(1, n) : 1);
/** Who an action can be used on. A guardian counts as being next to a character of your choice (Core I p. 196). */
export function guardTargets(a) {
  const friends = () => sideOf('pc').filter((t) => !t.fled && (t.pc ? pcOf(t)?.build && !vit(t).dead : !down(t)));
  if (a.do === 'cover') return friends().filter((t) => !down(t));
  if (a.do === 'fx' && a.id) { // a spell from the library: on anyone, those it is meant for first
    const foes = alive('foe').filter((x) => alive('pc').some((y) => reaches(y, x, { n: a.far || 0 })));
    return a.self ? [] : bad(a) ? [...foes, ...friends()] : [...friends(), ...foes];
  }
  if (['heal', 'fx'].includes(a.do)) return friends();
  if (!['hit', 'spell', 'weak'].includes(a.do)) return [];
  return alive('foe').filter((x) => alive('pc').some((y) => reaches(y, x, { n: a.far || 0 })));
}
export const guardMost = (a) => (a.all || a.many ? 99 : a.most || (a.area ? 99 : 1));

const entry = (a) => L.rows().find((r) => r.id === a.id)?.of;
/** Is this spell something to resist? */
export const bad = (a) => { const e = entry(a); return !!e?.res && !/can.t|n\/a|optional/i.test(e.res); };

/** Do one of the actions. i: its place in guardActs(). stone: { pc, uid } of a Mako Stone a character hands to a Fellow (Core I p. 203). */
export function guardAct(n, i, ids, stone = null) {
  const g0 = guardOf(n); const act = guardActs(g0)[i]; const cost = guardCost(act, ids.length);
  const from = stone && pc(stone.pc);
  const pts = from ? Math.min(cost, U.stoneOf(U.findAt(from.build, stone.uid)).left || 0) : 0;
  if (cost - pts > g0.mp) throw new Error(`${n} has only ${g0.mp} MP`);
  if (usedUp(g0, act)) throw new Error('Only once a day');
  if (act.power != null && !SW.powerRow(act.power)) throw new Error(`Add the numbers for Power ${act.power} first (Rolls, at the bottom).`);
  return play(() => guardAct(n, i, ids, stone), () => {
    const g = guardOf(n); const al = guardPlus(g); const list = ids.map(byId);
    const out = asGuard(g, (t) => {
      g.mp -= cost - pts;
      if (act.once) g.day = state.swPlay?.line?.day ?? 0;
      const line = act.line ? `“${act.line}”` : '';
      if (line) note(line);
      if (pts) { const rec = U.drain(from.build, U.findAt(from.build, stone.uid), pts); took(from, rec); B.touch(from); note(`uses ${act.n} (${cost} MP, ${pts} from a Mako Stone${rec.broke ? ', which shatters' : ''})`); } else if (cost) note(`uses ${act.n} (${cost} MP)`);
      const res = (act.do === 'fx' && !list.length ? null : { hit: guardHit, spell: guardHit, heal: guardHeal, fx: guardFx, weak: guardWeak, cover: guardCover }[act.do]?.(t, g, act, al, list)) || guardOther(t, g, act, al);
      if (act.rest) { g.resting = fight().round + act.rest; note(`has to rest ${act.rest > 1 ? `for ${act.rest} turns` : 'the next turn'}`); }
      return line ? { ...res, lines: [line, ...res.lines], more: [[], ...res.more] } : res;
    });
    guardDone(g);
    return out;
  });
}
const fromTable = (al, v) => ({ dice: null, auto: null, own: `${v} from the table`, parts: [['Adventurer level', al]], sv: al + v, value: al + v, key: '' });
function guardHit(t, g, a, al, list) {
  const aim = a.do === 'hit' && !a.sure && g.aim;
  if (aim) g.aim = false;
  const missed = new Map();
  const times = a.times || 1;
  const goes = list.flatMap((x) => Array.from({ length: times }, (_, k) => ({ x, k, name: x.name })));
  return resolve(t, a.n, goes, ({ x, k }) => {
    const which = times > 1 ? `${['first', 'second', 'third'][k]} attack, ` : '';
    if (down(x)) return { on: x.name, text: `${which}already down` };
    // `bolt`: lightning with the first attack, or with the second one if that missed.
    const magic = a.do === 'spell' || !!a.magic || (!!a.bolt && (!k || missed.get(x)));
    const weak = weakBonus(x, { magic, type: a.type || (magic && a.bolt ? 'lightning' : '') });
    const v = fromTable(al, (a.v || 0) + (aim ? 2 : 0) + weak.acc);
    const kind = a.do === 'spell' ? a.res : 'eva';
    const d = a.sure || !kind ? { hit: true, more: [] } : defend(x, t, v, kind, kind === 'eva' ? 'To hit' : 'Casting', { turn: k ? `:${k + 1}` : '' });
    if (!d.hit && kind === 'eva') { missed.set(x, true); return { on: x.name, text: `${which}miss`, more: d.more }; }
    if (!d.hit && !a.half) return { on: x.name, text: 'resisted', more: d.more };
    const key = `g:${x.id}:${k}`;
    const roll = SW.damage({ row: SW.powerRow(a.power), crit: d.hit ? a.crit ?? null : null, extra: 0, lethal: !!a.lethal, roll: (j) => two6(`${key}:${j}`) });
    if (roll.fumble) return { on: x.name, text: `${which}double 1s: no damage`, more: [...d.more, noDamage(t)] };
    const full = against(x, magic); const def = !a.pierce ? full : a.pierce === 1 && roll.rolls.some((y) => y.crit) ? 0 : Math.ceil(full / 2);
    const extra = [[a.flat ? 'from the table' : `level ${al} + ${a.x}`, a.x + (a.flat ? 0 : al)]]; const bonus = [['Weak Point', weak.dmg]];
    const sure = aim && (!d.d || v.value - d.d.value >= 3);
    const wide = isSwarm(x) && !!a.area;
    const n = settle({ base: roll.table + sum(extra), bonus: sum(bonus), half: !d.hit, def }) * (sure ? 2 : 1) * (wide ? 2 : 1);
    const l = lose(x, n);
    if (a.prone && !down(x)) addFx(x, { name: 'Prone', text: 'until it stands up', by: t.id, left: 1 });
    return { on: x.name, text: `${which}${d.hit ? '' : 'half, '}${roll.rolls.some((y) => y.crit) ? 'critical, ' : ''}${l.text}`, hi: l.hi,
      more: [...d.more, ...damageText({ dice: tableText(roll, a.power), base: roll.table, extra, half: !d.hit, bonus, def, magic }), ...(sure ? ['**Snipe:** doubled'] : []), ...(wide ? [WIDE] : [])] };
  });
}
function guardHeal(t, g, a, al, list) {
  return resolve(t, a.n, list, (x) => {
    const extra = [[a.flat ? 'from the table' : `level ${al} + ${a.x}`, al + a.x]];
    if (a.power == null) { const text = gain(x, al + a.x); return { text, hi: `${x.name} +${al + a.x} HP` }; }
    const roll = SW.damage({ row: SW.powerRow(a.power), crit: null, extra: al + a.x, roll: (j) => two6(`g:${x.id}:${j}`) });
    if (roll.fumble) return { text: 'double 1s: no healing', more: [noDamage(t).replace('Damage', 'Healing')] };
    return { text: gain(x, roll.total), hi: `${x.name} +${roll.total} HP`, more: healText(roll, a.power, extra, '') };
  });
}
function guardFx(t, g, a, al, list) {
  if (g.npc) {
    const e = entry(a);
    return resolve(t, a.n, list, (x) => {
      const kind = e && resists(e, t, x);
      const d = kind ? defend(x, t, fromTable(al, a.v || 0), kind, 'Casting') : { hit: true, more: [] };
      if (!d.hit) return { text: 'resisted', more: d.more };
      if (a.rounds) addFx(x, { name: a.n, text: a.text, left: a.rounds === 99 ? null : a.rounds, by: t.id });
      return { text: a.text || 'it works', hi: `${a.n} on ${x.name}`, more: d.more };
    });
  }
  const mod = !a.only || alive('foe').some((x) => a.only.includes(monOf(x)?.type)) ? a.mod : {};
  return resolve(t, a.n, list, (x) => { addFx(x, { name: a.n, text: a.text, left: a.rounds, by: t.id, mod }); return { text: a.text, hi: `${a.n} on ${x.name}` }; });
}
/** Cover of a Fellow: the next hit on a friend does less, on top of their own Defense (Core I p. 211). */
function guardCover(t, g, a, al, list) {
  return resolve(t, a.n, list, (x) => {
    addFx(x, { name: 'Cover', text: `${g.n} takes most of the next hit`, left: 1, by: t.id, mod: { def: a.def, mdef: a.mdef }, tillHurt: true });
    return { text: ['the next hit does less', a.def && `Defense +${a.def}`, a.mdef && `magic damage −${a.mdef}`].filter(Boolean).join(', '), hi: `${g.n} covers ${x.name}` };
  });
}
function guardWeak(t, g, a, al, list) {
  return resolve(t, a.n, list, (x) => {
    const w = weakness(monOf(x), true);
    if (!w) return { text: 'it has no Weak Point' };
    addFx(x, { name: 'Weak Point exposed', text: `${w.text}, twice`, left: 1, by: t.id, weak: true });
    return { text: `${w.text}. It counts double for a round`, hi: `Weak Point of ${x.name}` };
  });
}
function guardOther(t, g, a, al) {
  const value = a.v && a.do !== 'check' && g.npc ? `Success Value ${al + a.v}` : '';
  const what = [value, a.text].filter(Boolean).join('. ');
  const text = a.do === 'check' ? `${a.n}: ${al + a.v}` : [a.n, what].filter(Boolean).join('. ');
  if (a.do === 'snipe') g.aim = true;
  if (a.do === 'away') {
    const own = new Set(sideOf('pc').map((x) => x.id));
    for (const x of sideOf('pc')) { x.fled = true; x.fx = x.fx.filter((y) => own.has(y.by) || /^g:/.test(y.by)); }
    fight().away = a.n;
  }
  note(text, a.do === 'check' ? '' : a.n);
  return { who: g.n, name: a.n, lines: [a.do === 'check' ? `Success Value ${al + a.v}` : what || 'Done'], more: [[]], hi: [] };
}

// ---------------------------------------------------------------
// The end
// ---------------------------------------------------------------
export const winner = () => (!alive('foe').length ? 'pc' : !alive('pc').some((t) => !t.made && !t.fam) ? 'foe' : null);
const inRange = (range, n) => { const m = range.match(/^(\d+)\s*(?:-\s*(\d+)|(\+))?$/); return !!m && n >= +m[1] && n <= (m[2] ? +m[2] : m[3] ? 99 : +m[1]); };

const sum2 = (d) => d[0] + d[1];
/** What a roll gives. Over 12 (from bonuses) counts as 12 when the table ends there. */
const lootFor = (m, n) => (m.loot.find(([r]) => inRange(r, n)) || (n > 12 && m.loot.find(([r]) => inRange(r, 12))))?.[1] || `? (rolled ${n})`;
/** Loot of one monster: once for each section, and "Always" once (p. 388). */
export function rollLoot(m, times, bonus = 0, roll = () => [rollDie(6), rollDie(6)]) {
  const out = [];
  for (const [r, item] of m.loot) if (/^always/i.test(r)) out.push(item);
  if (m.loot.some(([r]) => /^\d/.test(r))) {
    for (let i = 0; i < times; i++) {
      out.push(lootFor(m, sum2(roll(i)) + (typeof bonus === 'function' ? bonus(i) : bonus)));
    }
  }
  return out.filter((x) => !/^(nothing|none)\.?$/i.test(x));
}

/** What one monster leaves. Each loot roll can be turned over, also for something else of less worth. */
function lootOf(g, bonus) {
  const m = M.byId(g.mon) || { loot: [] }; if (m.swarm) return [...m.swarm.loot]; const who = g.tokens[0].name.split(':')[0];
  const key = (i) => `loot:${g.id}:${i}`;
  const more = R.worth(g.tokens[0]); bonus += more.loot;
  return rollLoot(m, g.tokens.length + more.rolls, (i) => bonus + turnedBy(key(i)), (i) => {
    const d = two6(key(i)); const c = sideOf('pc').map(pcOf).find(Fate.ready);
    const was = lootFor(m, sum2(d) + bonus);
    const then = c && lootFor(m, 14 - sum2(d) + bonus + Fate.bonus(c));
    if (c && !fateOf(key(i)) && then !== was && !/^(nothing|none|\?)/i.test(then)) offer(c, key(i), `Loot, ${who}`, d, was, then);
    return d;
  });
}
/** The dice for "x 2d" in a piece of loot: the same again when another roll is turned over. */
const dieFor = () => { const n = {}; return (name) => { n[name] = (n[name] || 0) + 1; return one6(`many:${name}:${n[name]}`); }; };

/**
 * Close the fight. how: 'won' | 'lost' | 'fled' | 'other'. Defeated monsters
 * count in every case: level × 10 XP for each section (p. 384 and 387).
 */
export function finish(how, lootBonus = 0) {
  play(() => finish(how, lootBonus), () => {
    const f = fight();
    f.turn = null;
    const beaten = groups().filter((g) => g.tokens.every((t) => down(t) && !t.fled));
    // House rule of the enemies' personalities: whoever you drove off gives XP, but no loot or shards.
    const driven = T.on() ? groups().filter((g) => g.tokens.every(down) && g.tokens.some((t) => t.fled)) : [];
    const base = (g) => (M.byId(g.mon)?.level || 0) * g.tokens.length;
    // A Rare or Legendary one counts more than once. A quest counts its monsters itself, so only what is on top goes to the characters.
    const extra = beaten.reduce((n, g) => n + base(g) * (R.worth(g.tokens[0]).xp - 1), 0);
    const levels = [...beaten, ...driven].reduce((n, g) => n + base(g), 0) + extra;
    const shards = beaten.reduce((n, g) => n + g.tokens.reduce((k, t) => k + (t.shards || 0), 0), 0);
    const spare = beaten.reduce((n, g) => n + (g.tokens[0].rare ? Math.max(0, g.tokens.reduce((k, t) => k + (t.shards || 0), 0) - g.tokens[0].rare.had) : 0), 0); // shards a quest doesn't know of
    const rare = beaten.filter((g) => g.tokens[0].rare).map((g) => ({ name: g.tokens[0].name.split(':')[0], tier: g.tokens[0].rare.tier }));
    const loot = how === 'won' ? beaten.map((g) => ({ name: g.tokens[0].name.split(':')[0], items: lootOf(g, lootBonus) })) : [];
    loot.push(...(f.plunder || []));
    const left = sideOf('pc').map((t) => { const v = vit(t); return `${t.name} ${v.dead ? 'dead' : `HP ${v.hp}/${v.maxHp}`}${v.mp == null ? '' : `, MP ${v.mp}/${v.maxMp}`}`; });
    const event = monOf(sideOf('foe')[0] || {})?.swarm;
    const star = how === 'won' && event && S.partyLevel(sideOf('pc').map(pcOf).filter(Boolean)) <= event.star ? 1 : 0;
    f.over = { how, rounds: f.round, levels, xp: levels * P.XP_PER_MONSTER_LEVEL, shards, loot, left, ...(star ? { star } : {}), ...(driven.length ? { driven: driven.map((g) => g.tokens[0].name.split(':')[0]) } : {}), ...(rare.length ? { rare, top: { levels: extra, shards: spare } } : {}) };
    f.step = 'end';
    keepMade();
    for (const t of sideOf('pc')) {
      const c = pcOf(t);
      if (!c?.build) continue;
      t.fx.forEach((x) => fxOver(t, x));
      endCombat(c.build);
      const n = f.quest ? extra : levels; const k = f.quest ? spare : shards;
      if (n || k) c.won = { levels: (c.won?.levels || 0) + n, shards: c.won?.shards || 0 };
      B.touch(c);
    }
    // Sword Shards belong to the party, so they are counted once.
    const one = pcOf(sideOf('pc').find((t) => t.pc) || {});
    const found = f.quest ? spare : shards;
    if (found && one) one.won.shards += found;
    const items = collect(f.id, loot, dieFor()).map((x) => `${label(x)}${x.worth == null ? '' : ` (${x.worth.toLocaleString('en-US')}G/${x.kind || '-'})`}`);
    const e = addLog('fight', `${{ won: 'Fight won', lost: 'Fight lost', fled: 'Got away from the fight', other: 'Fight over' }[how]} after ${f.round} round${f.round === 1 ? '' : 's'}`,
      [left.join('\n'), `${f.over.xp} XP for each character${shards ? `, ${shards} Sword Shard${shards === 1 ? '' : 's'}` : ''}`, rare.length ? `Beaten: ${rare.map((x) => `${x.name} (${R.tier(x.tier).name}, ${R.tier(x.tier).xp}× XP)`).join(', ')}` : '', driven.length ? `Driven off: ${f.over.driven.join(', ')} (XP, no loot)` : '', items.length ? `Loot: ${items.join(', ')}` : ''].filter(Boolean).join('\n'));
    Object.assign(e, { fight: f.id, mark: 'end' });
    save('log');
  });
}
