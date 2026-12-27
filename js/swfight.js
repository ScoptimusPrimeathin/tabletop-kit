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
//     tokens     [{ id, side, name, area ('pc' | 'front' | 'foe'), pc | mon,
//                   group, part, main, hp, maxHp, mp, maxMp, shards, dice,
//                   began, acted, moved, prep, fled, out, fx }]
//                A character's HP and MP stay on the sheet, nowhere else.
//                Each section of a monster is a token; group ties them together.
//     fx         [{ id, name, text, left, by, mod }]: a reminder. left = rounds
//                (null = the whole fight), counted when `by` starts a turn.
//     hist       snapshots for Undo
//     over       what the finished fight gave (see finish)
//   state.swPlay.pcs[].won = { levels, shards }, for "End of session"
//   Global   : settings.swHideStats = true: a failed knowledge check hides the
//              monster's numbers (the book's rule, p. 382)
//
// In the log a fight is a few entries of kind 'fight':
//   { fight: id, mark: 'start' | 'end' } or { fight: id, round, cont, turns:
//   [{ seq, who, lines, hi }] }, where hi are the bits worth a place in the title.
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
import { endCombat } from './swfield.js';

export const MAX_SIDE = 8;      // tokens a side
const MAX_UNDO = 20;
const WITHDRAW = -4;            // p. 139: Evasion after "Prepare to withdraw", and after a full move
export const AREAS = { foe: 'Enemy rear', front: 'Front line', pc: 'Our rear' };
export const RESIST = { eva: 'Evasion', fort: 'Fortitude', will: 'Willpower' };
export const MODS = { acc: 'Accuracy', eva: 'Evasion', dmg: 'Damage', def: 'Defense', res: 'Fort. and Will.' };

const { signed } = SW;
const store = () => save('swPlay');
export const fight = () => state.swPlay?.fight || null;
export const byId = (id) => fight()?.tokens.find((t) => t.id === id) || null;
export const pcOf = (t) => (t.pc ? SW.play().pcs.find((c) => c.id === t.pc) || null : null);
export const monOf = (t) => (t.mon ? M.byId(t.mon) : null);
export const partOf = (t) => monOf(t)?.parts[t.part] || null;
export const sideOf = (side) => fight().tokens.filter((t) => t.side === side);
const other = (side) => (side === 'pc' ? 'foe' : 'pc');

// ---------------------------------------------------------------
// Numbers of a token
// ---------------------------------------------------------------
/** { hp, maxHp, mp, maxMp } of anyone. hp is null for a monster without a number. */
export function vit(t) {
  if (!t.pc) return { hp: t.hp, maxHp: t.maxHp, mp: t.mp, maxMp: t.maxMp };
  const c = pcOf(t);
  return c?.build ? P.vitals(c.build) : { hp: 0, maxHp: 0, mp: null, maxMp: null, out: true };
}
/** Can't act any more. */
export function down(t) {
  const v = vit(t);
  return !!(t.fled || t.out || v.out || v.dead || (t.pc ? v.hp <= 0 : v.hp != null && v.hp <= 0));
}
export const alive = (side) => sideOf(side).filter((t) => !down(t));
const fxSum = (t, key) => t.fx.reduce((n, x) => n + (x.mod?.[key] || 0), 0);

/** Fortitude and Willpower rise with Sword Shards (p. 385). */
const shardBonus = (n) => (n > 15 ? 4 : n > 10 ? 3 : n > 5 ? 2 : n > 0 ? 1 : 0);

/** The Standard Value to defend with, with reminders counted in; null when the book gives none. */
export function guard(t, kind) {
  const plus = fxSum(t, kind === 'eva' ? 'eva' : 'res');
  if (t.pc) { const c = pcOf(t); return c?.build ? B.derive(c.build).stats[kind].value + plus : null; }
  const base = kind === 'eva' ? partOf(t)?.eva : monOf(t)?.[kind];
  return base == null ? null : base + plus + (kind === 'eva' ? 0 : shardBonus(t.shards));
}
export function defense(t) {
  const c = pcOf(t);
  return Math.max(0, (t.pc ? (c?.build ? B.derive(c.build).stats.def.value : 0) : partOf(t)?.def || 0) + fxSum(t, 'def'));
}

/** What the Weak Point adds, once found this session: { acc, phys, magic, type, n, text }. */
export function weakness(m) {
  if (!m?.weakPoint || /^none$/i.test(m.weakPoint) || M.known()[m.id]?.weak !== M.sessionId()) return null;
  const text = m.weakPoint;
  const n = +(text.match(/\+\s*(\d+)/)?.[1] || 0);
  const kind = /accuracy/i.test(text) ? 'acc' : /physical/i.test(text) ? 'phys' : /magic/i.test(text) ? 'magic' : '';
  const type = kind ? '' : text.match(/\b(fire|water|ice|wind|earth|lightning|energy|bludgeoning|slashing)\b/i)?.[1].toLowerCase() || '';
  return { kind, type, n, text };
}
/** The Weak Point's bonus for an attack: { acc, dmg }. type: the damage type of a spell. */
export function weakBonus(t, { magic = false, type = '' } = {}) {
  const w = weakness(monOf(t));
  if (!w) return { acc: 0, dmg: 0 };
  const fits = w.kind === (magic ? 'magic' : 'phys') || (w.type && String(type || '').toLowerCase().includes(w.type));
  return { acc: w.kind === 'acc' ? w.n : 0, dmg: fits ? w.n : 0 };
}
/** Numbers of this monster on screen? */
export const statsShown = (m) => !m || !state.settings.swHideStats || M.statsKnown(m);

const has = (t, feat, re) => {
  if (!t.pc) return re.test(monOf(t)?.skills || '');
  const c = pcOf(t);
  return !!c?.build && B.derive(c.build).known.some((k) => k.id === feat);
};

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

/** Write a line under the turn that is going on. hi: a few words for the round's title. */
function note(line, hi = '') {
  const f = fight();
  if (f.step !== 'on') return;
  const who = byId(f.turn)?.name || '';
  if (f.who !== who) { f.seq++; f.who = who; }
  let e = state.log.at(-1);
  if (!(e?.fight === f.id && e.turns && e.round === f.round)) {
    const cont = state.log.some((x) => x.fight === f.id && x.round === f.round);
    e = Object.assign(addLog('fight', ''), { fight: f.id, round: f.round, cont, turns: [] });
  }
  let t = e.turns.at(-1);
  if (t?.seq !== f.seq) e.turns.push(t = { seq: f.seq, who, lines: [], hi: [] });
  t.lines.push(line);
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
    pcs: sideOf('pc').map(pcOf).filter(Boolean).map((c) => ({ id: c.id, now: c.build?.now || null, fails: c.fails, won: c.won || null })),
  }));
  if (hist.length > MAX_UNDO) hist.shift();
}
export const canUndo = () => !!fight()?.hist.length;
export function undo() {
  const { hist } = fight();
  const s = hist.pop();
  if (!s) return;
  state.swPlay.fight = { ...s.f, hist };
  for (const x of s.pcs) {
    const c = SW.play().pcs.find((y) => y.id === x.id);
    if (!c?.build) continue;
    if (x.now) c.build.now = x.now; else delete c.build.now;
    c.fails = x.fails;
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
  store(); emit();
  return out;
}

// ---------------------------------------------------------------
// Setting up
// ---------------------------------------------------------------
export function start(foes = [], quest = false) {
  SW.play().fight = { id: uid(), step: 'setup', round: 0, side: 'pc', first: null, turn: null, seq: 0, who: null, pre: [], tokens: [], hist: [], ...(quest ? { quest } : {}) };
  for (const c of B.builtPcs().slice(0, 2)) togglePc(c.id);
  const left = foes.filter((f) => !addMonster(f.id, f.n || 1, f.shards || 0));
  store(); emit();
  return left;
}
/** Leave without counting anything. */
export function cancel() { delete state.swPlay.fight; store(); emit(); }

const token = (o) => ({ id: uid(), area: 'front', fx: [], ...o });

export function togglePc(id) {
  const f = fight();
  if (f.tokens.some((t) => t.pc === id)) f.tokens = f.tokens.filter((t) => t.pc !== id);
  else if (sideOf('pc').length < MAX_SIDE) f.tokens.push(token({ side: 'pc', pc: id, name: SW.play().pcs.find((c) => c.id === id).name }));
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
    let left = shards; // one section carries them: a main one, or else the first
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
  }
  rename(); store(); emit();
  return true;
}
export function dropGroup(group) {
  const f = fight();
  const was = f.tokens.length;
  f.tokens = f.tokens.filter((t) => t.group !== group);
  if (f.tokens.length !== was) { rename(); store(); emit(); }
}
/** Goblin A, Goblin B: Head. Once the fight is on, a letter stays. */
function rename() {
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
      t.name = `${monOf(t)?.name || t.name || 'Monster'}${t.letter ? ` ${t.letter}` : ''}${t.label ? `: ${t.label}` : ''}`;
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
  return change(() => {
    const r = M.rollKnowledge(c, m);
    const text = r.weak ? 'identified, with its Weak Point' : r.stats ? 'identified' : r.auto === 'failure' ? 'automatic failure' : 'not identified';
    (fight().asked ??= []).push(`${t.id}:${m.id}`);
    fight().pre.push(`${t.name}, Monster Knowledge: ${m.name}, ${r.value}, ${text}`);
    return { ...r, text };
  });
}
export const initiativeOf = (c) => Math.max(0, ...B.derive(c.build).checks.filter((k) => k.kind === 'initiative').map((k) => k.sv));
export const foeInitiative = () => { const all = kinds().map((m) => m.init).filter((n) => n != null); return all.length ? Math.max(...all) : null; };

export function rollInitiative() {
  return change(() => {
    const f = fight();
    const target = foeInitiative();
    const rolls = alive('pc').map((t) => ({ t, r: SW.rollCheck(pcOf(t), { sv: initiativeOf(pcOf(t)), target, kind: 'initiative' }) }));
    const best = rolls.reduce((a, x) => (!a || x.r.value > a.r.value ? x : a), null);
    f.init = rolls.map(({ t, r }) => `${t.name} ${r.value} ${two(r)}`).join(', ');
    if (target != null) f.first = best && best.r.value >= target ? 'pc' : 'foe';
    f.pre.push(`Initiative: ${f.init} against ${target ?? '?'}`);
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
  const front = (s) => alive(s).filter((t) => t.area === 'front').length;
  const need = Math.min(alive(second).length, Math.max(1, Math.ceil(front(first) / 2)));
  return front(second) >= need ? '' : `${second === 'pc' ? 'Your side' : 'The enemy side'} goes second, so it needs at least ${need} in front`;
}

export function begin() {
  change(() => {
    const f = fight();
    const names = (side) => (side === 'pc' ? sideOf('pc').map((t) => t.name).join(', ') : kinds().map((m) => { const n = groups().filter((g) => g.mon === m.id).length; return `${m.name}${n > 1 ? ` ×${n}` : ''}`; }).join(', '));
    Object.assign(f, { step: 'on', round: 1, side: f.first });
    // The side that acts first was placed after it won: being in front counts as a normal move (p. 126).
    for (const t of alive(f.first)) if (t.area === 'front') t.moved = true;
    const e = addLog('fight', `Fight: ${names('pc')} against ${names('foe')}. ${f.first === 'pc' ? 'Your side goes' : 'The enemies go'} first`, f.pre.join('\n'));
    Object.assign(e, { fight: f.id, mark: 'start' });
    save('log');
  });
}

// ---------------------------------------------------------------
// Rounds, turns and reminders
// ---------------------------------------------------------------
/** Count down the reminders this token cast. Returns the ones that ended. */
function tick(t) {
  const ended = [];
  for (const x of fight().tokens) {
    x.fx = x.fx.filter((fx) => {
      if (fx.by !== t.id || fx.left == null) return true;
      fx.left -= 1;
      if (fx.left <= 0) ended.push(`${fx.name} on ${x.name} ends`);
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
    if (t.prep) t.prep = 'ready'; // prepared last turn, so now they may leave
    return tick(t);
  });
}
export function endTurn() { return change(finishTurn); }
function finishTurn() {
  const f = fight();
  const t = byId(f.turn);
  if (t) {
    if (!mine().some((e) => e.turns?.some((x) => x.seq === f.seq)) || f.who !== t.name) note('does nothing');
    t.acted = true; t.moved = false; t.full = false;
    if (t.prep === 'ready') delete t.prep;
  }
  f.turn = null;
  return alive(f.side).every((x) => x.acted) ? passSide() : [];
}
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
  sideOf(f.side).forEach((t) => { t.acted = false; t.moved = false; });
  f.turn = null;
  if (f.side !== f.first) { f.round += 1; f.who = null; }
  f.side = other(f.side);
  return ended;
}
/** Who could go next, in the order of the field. A monster finishes all its sections first. */
export function waiting() {
  const f = fight();
  const left = alive(f.side).filter((t) => !t.acted);
  const busy = f.tokens.find((t) => t.group && t.acted && left.some((x) => x.group === t.group));
  return busy ? [...left.filter((t) => t.group === busy.group), ...left.filter((t) => t.group !== busy.group)] : left;
}

const addFx = (t, { name, text = '', left = null, by = '', mod = {} }) => {
  t.fx = t.fx.filter((x) => !(x.name === name && x.by === by)); // cast again: it starts over
  t.fx.push({ id: uid(), name, text, left, by, mod: Object.fromEntries(Object.entries(mod).filter(([, n]) => n)) });
};
const rounds = (n) => (n == null ? 'the whole fight' : `${n} round${n === 1 ? '' : 's'}`);
export function remind(ids, fx) {
  change(() => { const ts = ids.map(byId); ts.forEach((t) => addFx(t, fx)); note(`${fx.name} on ${ts.map((t) => t.name).join(', ')}, ${rounds(fx.left)}`); });
}
export function dropFx(tokenId, fxId) {
  change(() => { const t = byId(tokenId); const x = t.fx.find((y) => y.id === fxId); t.fx = t.fx.filter((y) => y !== x); note(`${x.name} on ${t.name} ends`); });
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
export function moveBlock(t, area) {
  if (t.area === area) return 'Already there';
  if (area === other(t.side)) return inFront(other(t.side)) ? 'The enemies in front are in the way' : '';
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
    t.prep = 'now';
    addFx(t, { name: 'Withdrawing', text: 'May leave the front next turn', left: 1, by: t.id, mod: { eva: WITHDRAW } });
    note('prepares to withdraw (Evasion −4 until the next turn)');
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
export const strays = (t, target, r) => r.n > 0 && t.area !== target.area && target.area === 'front' && inFront('pc') > 0 && inFront('foe') > 0
  && !has(t, 'targeting', /targeting/i);
const strayTo = (area) => pick(fight().tokens.filter((x) => !down(x) && x.area === area));

/** Someone at random, for an enemy to attack. */
export function randomTarget(t, r) {
  const list = targets(t, r).filter((x) => x.side !== t.side && !down(x));
  return list.length ? pick(list) : null;
}
/** Everyone who can be chosen, enemies of t first. */
export function targets(t, r, everyone = false) {
  const all = fight().tokens.filter((x) => !x.out && !x.fled && (everyone || reaches(t, x, r)) && (x.pc ? pcOf(x)?.build : !down(x)));
  return [...all.filter((x) => x.side !== t.side && !down(x)), ...all.filter((x) => x.side !== t.side && down(x)), ...all.filter((x) => x.side === t.side)];
}

// ---------------------------------------------------------------
// Rolling
// ---------------------------------------------------------------
/** A check for anyone: characters roll, monsters use the fixed value unless `dice`. */
function check(t, sv, mod = 0, dice = !!t.pc) {
  if (t.pc) return SW.rollCheck(pcOf(t), { sv, mod, kind: 'contest' });
  if (dice) return SW.judge([rollDie(6), rollDie(6)], { sv, mod, kind: 'contest' });
  return { dice: null, auto: null, value: Math.max(0, M.fixed(sv) + mod) };
}
/** Active against passive side (p. 98): a tie goes to the passive side, and so do two automatic successes. */
export function beats(a, d) {
  if (a.auto === 'failure' || d.auto === 'success') return false;
  if (a.auto === 'success' || d.auto === 'failure') return true;
  return a.value > d.value;
}
const shown = (r) => (r.auto === 'failure' ? 'double 1s' : `${r.value}${r.auto === 'success' ? ' (double 6s)' : ''}`);

/** Defend against a finished check. Returns { hit, text }. */
function defend(t, a, kind, { mod = 0, dice = t.dice } = {}) {
  if (a.auto === 'failure') return { hit: false, text: `${shown(a)}, automatic failure` };
  const sv = guard(t, kind);
  // Unconscious, or no number in the book: nothing to roll.
  if (sv == null || (t.pc && down(t))) return { hit: true, text: `${shown(a)}, ${t.pc ? `${t.name} can't defend` : `no ${RESIST[kind]} given`}` };
  const d = check(t, sv, mod, t.pc ? true : dice);
  return { hit: beats(a, d), text: `${shown(a)} against ${RESIST[kind]} ${shown(d)}` };
}

/** Take HP away. Returns a text like "7 damage, HP 10/17". */
function lose(t, n) {
  const was = down(t);
  if (t.pc) { const c = pcOf(t); P.harm(c.build, n); B.touch(c); } else if (t.hp != null) t.hp = Math.max(0, t.hp - n); else t.taken = (t.taken || 0) + n;
  const v = vit(t);
  let text = `${n} damage, ${v.hp == null ? `${t.taken} in total` : `HP ${v.hp}/${v.maxHp}`}`;
  const hi = [n ? `${t.name} takes ${n}` : ''];
  if (!was && down(t)) { hi[0] = `${t.name} falls`; text += `. **${t.name} falls**`; checkMain(t); }
  return { text, hi: hi[0] };
}
/** With its Main Section down, the whole monster is out (p. 385). */
function checkMain(t) {
  if (!t.main) return;
  const all = fight().tokens.filter((x) => x.group === t.group);
  if (/\(all\)/i.test(monOf(t)?.main || '') && all.some((x) => x.main && !down(x))) return;
  all.forEach((x) => { x.out = true; });
}
function gain(t, n) {
  if (t.pc) { const c = pcOf(t); P.heal(c.build, n); B.touch(c); } else if (t.hp != null) t.hp = Math.min(t.maxHp, t.hp + n);
  const v = vit(t);
  return `+${n} HP, HP ${v.hp}/${v.maxHp}`;
}
function pay(t, mp) {
  if (!mp) return true;
  if (t.pc) { const c = pcOf(t); const ok = P.spendMp(c.build, mp); if (ok) B.touch(c); return ok; }
  if (t.mp != null) t.mp = Math.max(0, t.mp - mp);
  return true;
}

/** Damage after Defense and halving. Bonuses are never halved (p. 170). half: rounded up. */
export function settle({ base, bonus = 0, half = false, def = 0 }) {
  return Math.max(0, (half ? Math.ceil(base / 2) : base) + bonus - def);
}
const diceText = (rolls) => rolls.map((x) => `[${x.dice.join(', ')}]${x.crit ? '!' : ''}`).join(' ');

/** Read "2d+3", "2d-1" or "Power 10 + 4" (a monster's spell). null = no damage in it. */
export function parseDamage(text) {
  const s = String(text || '').replace(/−|–/g, '-');
  let m = s.match(/power\s*(\d+)\s*(?:([+-])\s*(\d+))?/i);
  if (m) return { power: +m[1], plus: m[3] ? +`${m[2]}${m[3]}` : 0 };
  m = s.match(/(\d*)\s*d(?:6)?\s*(?:([+-])\s*(\d+))?/i);
  return m ? { n: +(m[1] || 1), plus: m[3] ? +`${m[2]}${m[3]}` : 0 } : null;
}
function foeDamage(d) {
  if (d.power != null) {
    const row = SW.powerRow(d.power);
    if (!row) throw new Error(`Add the numbers for Power ${d.power} first.`);
    const r = SW.damage({ row, crit: null, extra: d.plus });
    return { base: r.total, text: `${diceText(r.rolls)} Power ${d.power}` };
  }
  const dice = Array.from({ length: d.n }, () => rollDie(6));
  return { base: Math.max(0, dice.reduce((a, x) => a + x, 0) + d.plus), text: `[${dice.join(', ')}]${d.plus ? signed(d.plus) : ''}` };
}

/** One target after another, with the result for the screen. */
function resolve(t, name, list, one) {
  const lines = []; const hits = [];
  for (const x of list) {
    const r = one(x);
    const on = r.on || x.name; // a stray shot hits someone else
    lines.push(`${on}: ${r.text}`);
    if (r.hi) hits.push(r.hi);
    note(`${name} on ${on}: ${r.text}`, r.hi);
  }
  return { who: t.name, name, lines, hi: hits };
}

/**
 * A character attacks with a weapon (p. 131–138).
 *   o: { acc, dmg, crit, lethal, power, mp, critMod, name, safe: no stray shot }
 */
export function attack(t, w, r, target, o = {}) {
  const c = pcOf(t);
  const power = w.power ?? o.power;
  if (!SW.powerRow(power)) throw new Error(`Add the numbers for Power ${power ?? '?'} first (Rolls, at the bottom).`);
  if (o.mp && !(P.vitals(c.build).mp >= o.mp)) throw new Error('Not enough MP');
  return change(() => {
    pay(t, o.mp);
    const aim = !o.safe && strays(t, target, r) ? strayTo(target.area) : target;
    const weak = weakBonus(aim, { magic: w.magic, type: o.type });
    return resolve(t, o.name || w.name, [aim], (x) => {
      const stray = x === target ? '' : `the shot strays from ${target.name}. `;
      const a = check(t, w.acc, (o.acc || 0) + weak.acc + fxSum(t, 'acc'));
      if (w.hpCost) { payMajor(c.build, w.hpCost, a.dice, a.auto === 'failure'); B.touch(c); }
      const d = defend(x, a, 'eva', { mod: o.their || 0, dice: o.theirDice ?? x.dice });
      if (!d.hit) return { on: x.name, text: `${stray}${d.text}, miss` };
      const bonus = (o.dmg || 0) + weak.dmg + fxSum(t, 'dmg');
      const def = defense(x);
      const roll = SW.rollDamage(c, w, { bonus, defense: def, critMod: o.crit || 0, lethal: !!o.lethal, power });
      if (roll.fumble) return { on: x.name, text: `${stray}${d.text}, hit, but double 1s: no damage` };
      const crits = roll.rolls.filter((y) => y.crit).length;
      const l = lose(x, roll.applied);
      return { on: x.name, text: `${stray}${d.text}, hit. ${diceText(roll.rolls)} ${roll.total}${w.magic || !def ? '' : ` − ${def}`}${crits ? `, critical${crits > 1 ? ` ×${crits}` : ''}` : ''}: ${l.text}`, hi: crits && l.hi ? `${l.hi} (critical)` : l.hi };
    });
  });
}

/**
 * Something with a success value of its own against one or more targets: a
 * monster's attack, skill or spell.
 *   act: { name, sv, kind ('eva' | 'fort' | 'will' | ''), half, damage (see parseDamage), magic, mp, left, effect }
 */
export function strike(t, act, r, list, o = {}) {
  const parsed = parseDamage(act.damage);
  if (parsed?.power != null && !SW.powerRow(parsed.power)) throw new Error(`Add the numbers for Power ${parsed.power} first (Rolls, at the bottom).`);
  if (act.damage && !parsed) throw new Error('Write the damage like 2d+3 or Power 10+4');
  return change(() => {
    pay(t, act.mp);
    const a = act.kind ? check(t, act.sv || 0, (o.acc || 0) + (act.kind === 'eva' ? fxSum(t, 'acc') : 0), o.dice ?? t.dice) : null;
    const hitBy = [];
    const out = resolve(t, act.name, list, (target) => {
      const x = !o.safe && list.length === 1 && strays(t, target, r) ? strayTo(target.area) : target;
      const stray = x === target ? '' : `the shot strays from ${target.name}. `;
      const d = a ? defend(x, a, act.kind, { mod: o.their || 0 }) : { hit: true, text: '' };
      const failed = !d.hit && (!act.half || !parsed || a?.auto === 'failure');
      if (failed) return { on: x.name, text: `${stray}${d.text}, ${act.kind === 'eva' ? 'miss' : 'no effect'}` };
      if (d.hit) hitBy.push(x);
      const how = a ? `${d.text}, ${d.hit ? 'hit' : 'half'}. ` : '';
      if (!parsed) return { on: x.name, text: `${stray}${how}${act.effect || 'it works'}`, hi: `${act.name} on ${x.name}` };
      const roll = foeDamage(parsed);
      const def = act.magic ? 0 : defense(x);
      const n = settle({ base: roll.base, bonus: (o.dmg || 0) + (act.kind === 'eva' ? fxSum(t, 'dmg') : 0), half: !d.hit, def });
      const l = lose(x, n);
      return { on: x.name, text: `${stray}${how}${roll.text}${def ? ` − ${def}` : ''}: ${l.text}`, hi: l.hi };
    });
    if (act.left !== undefined && hitBy.length) hitBy.forEach((x) => addFx(x, { name: act.name, text: act.effect || '', left: act.left, by: t.id }));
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

/** A character casts a spell. o: { acc, dmg, roll (index into rolls), mp, safe } */
export function cast(t, e, r, list, o = {}) {
  const c = pcOf(t);
  const can = L.caster(c.build, e);
  const useless = D.spellBlock(c.build, e);
  if (useless) throw new Error(useless);
  if (o.mp && !(P.vitals(c.build).mp >= o.mp)) throw new Error('Not enough MP');
  const x = e.rolls?.[o.roll || 0];
  if (x && !SW.powerRow(x.power)) throw new Error(`Add the numbers for Power ${x.power} first (Rolls, at the bottom).`);
  return change(() => {
    pay(t, o.mp);
    note(`casts ${e.name}${o.mp ? ` (${o.mp} MP)` : ''}`);
    const a = check(t, can.cast, o.acc || 0);
    if (a.auto === 'failure') { note('Double 1s: the spell fails'); return { who: t.name, name: e.name, lines: ['Double 1s: the spell fails'], hi: [] }; }
    D.afterSpell(c.build, e);
    const stay = lasts(e);
    const hitBy = [];
    const out = resolve(t, e.name, list, (target) => {
      const y = !o.safe && list.length === 1 && /shot/i.test(r.form) && strays(t, target, r) ? strayTo(target.area) : target;
      const stray = y === target ? '' : `the shot strays from ${target.name}. `;
      const kind = resists(e, t, y);
      const d = kind ? defend(y, a, kind, { dice: o.theirDice ?? y.dice }) : { hit: true, text: '' };
      const half = !d.hit && /half/i.test(e.res || '');
      if (!d.hit && !(half && (x || e.table))) return { on: y.name, text: `${stray}${d.text}, resisted` };
      if (d.hit) hitBy.push(y);
      const how = `${stray}${d.text ? `${d.text}, ${d.hit ? 'not resisted' : 'half'}. ` : ''}`;
      if (x && heals(e, x)) {
        const roll = SW.damage({ row: SW.powerRow(x.power), crit: null, extra: can.power, bonus: o.dmg || 0 });
        if (roll.fumble) { SW.changeFails(c, 1); return { on: y.name, text: `${how}double 1s: no healing` }; }
        const text = gain(y, roll.total);
        return { on: y.name, text: `${how}${diceText(roll.rolls)}: ${text}`, hi: `${y.name} +${roll.total} HP` };
      }
      if (!x && !e.table) return { on: y.name, text: `${how}${e.sum || 'it works'}`, hi: `${e.name} on ${y.name}` };
      let base; let text; let crits = 0;
      if (x) {
        const roll = SW.damage({ row: SW.powerRow(x.power), crit: d.hit ? SW.finalCrit(critOf(x)) : null, extra: can.power });
        if (roll.fumble) { SW.changeFails(c, 1); return { on: y.name, text: `${how}double 1s: no damage` }; }
        base = roll.total; crits = roll.rolls.filter((z) => z.crit).length; text = `${diceText(roll.rolls)} ${roll.total}`;
      } else {
        const dice = [rollDie(6), rollDie(6)];
        base = e.table.find(([to]) => dice[0] + dice[1] <= to)[1] + can.power; text = `[${dice.join(', ')}] ${base}`;
      }
      const def = e.table ? defense(y) : 0;
      const bonus = (o.dmg || 0) + weakBonus(y, { magic: !e.table, type: e.type }).dmg;
      const l = lose(y, settle({ base, bonus, half: !d.hit, def }));
      return { on: y.name, text: `${how}${text}${bonus ? ` ${signed(bonus)}` : ''}${def ? ` − ${def}` : ''}${crits ? `, critical${crits > 1 ? ` ×${crits}` : ''}` : ''}: ${l.text}`, hi: crits && l.hi ? `${l.hi} (critical)` : l.hi };
    });
    if (stay !== undefined) hitBy.filter((y) => !down(y)).forEach((y) => addFx(y, { name: e.name, text: e.sum || '', left: stay, by: t.id }));
    B.touch(c);
    return out;
  });
}

/** A bullet that heals: no Accuracy, the gun's Extra Damage counts (p. 179). */
export function shootHeal(t, w, e, target, o = {}) {
  const c = pcOf(t);
  const x = e.rolls[0];
  if (!SW.powerRow(x.power)) throw new Error(`Add the numbers for Power ${x.power} first (Rolls, at the bottom).`);
  if (o.mp && !(P.vitals(c.build).mp >= o.mp)) throw new Error('Not enough MP');
  return change(() => {
    pay(t, o.mp);
    return resolve(t, e.name, [target], (y) => {
      const roll = SW.damage({ row: SW.powerRow(x.power), crit: null, extra: w.extra, bonus: o.dmg || 0 });
      if (roll.fumble) { SW.changeFails(c, 1); return { text: 'double 1s: no healing' }; }
      return { text: `${diceText(roll.rolls)}: ${gain(y, roll.total)}`, hi: `${y.name} +${roll.total} HP` };
    });
  });
}

/** Something you handle yourself: only written down. */
export function write(text) { change(() => note(text)); }

// ---------- by hand ----------
/** Change HP or MP. d < 0 takes away; physical: Defense counts. */
export function adjust(id, what, d, physical = false) {
  change(() => {
    const t = byId(id);
    if (what === 'mp') {
      if (t.pc) { const c = pcOf(t); if (d > 0) P.gainMp(c.build, d); else P.spendMp(c.build, Math.min(-d, P.vitals(c.build).mp)); B.touch(c); }
      else if (t.mp != null) t.mp = Math.max(0, Math.min(t.maxMp, t.mp + d));
      const v = vit(t);
      note(`${t.name}: ${signed(d)} MP, MP ${v.mp}/${v.maxMp}`);
    } else if (d < 0) {
      const l = lose(t, Math.max(0, -d - (physical ? defense(t) : 0)));
      note(`${t.name}: ${l.text}`, l.hi);
    } else {
      note(`${t.name}: ${gain(t, d)}`, `${t.name} +${d} HP`);
      if (t.out && !t.main && groupOk(t)) t.out = false;
    }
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
export function deathCheck(id) {
  return change(() => {
    const t = byId(id); const c = pcOf(t);
    const r = P.deathCheck(c);
    B.touch(c);
    const text = r.auto === 'success' ? 'wakes up at 1 HP' : r.success ? 'survives, still unconscious' : 'dies';
    note(`${t.name}, Death Check: ${shown(r)} against ${r.target}, ${text}`, `${t.name} ${text}`);
    return { who: t.name, name: 'Death Check', lines: [`${two(r)} ${shown(r)} against ${r.target}: ${text}`], hi: [] };
  });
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
  return out.filter((s) => s.head && own(s)).map((s) => {
    const name = s.head.replace(/^(?:[●◯〇○►▶⏩🗨△\uFE0E\uFE0F]|\s)+/u, '');
    const h = name.match(/^(.*?)\s*\/\s*(\d+)\s*(?:\(\d+\))?\s*\/\s*(evasion|fortitude|willpower)\s*\/\s*(half|neg)/i);
    const spells = name.match(/^(.*?magi.*?)(\d+)\s*level?\s*[/,]\s*magic power\s*(\d+)/i);
    if (spells) return { name, text: s.text, magic: { cls: castersOf(spells[1]), level: +spells[2], power: +spells[3] } };
    if (!h) return { name, text: s.text };
    const dmg = s.text.replace(/−|–/g, '-').match(/(\d+d(?:6)?\s*(?:[+-]\s*\d+)?)[^.]{0,40}?\bdamage/i);
    const left = s.text.match(/\((\d+) ?rounds?\)/i);
    return {
      name: h[1], text: s.text,
      act: {
        name: h[1], sv: +h[2], kind: { e: 'eva', f: 'fort', w: 'will' }[h[3][0].toLowerCase()], half: /half/i.test(h[4]),
        damage: dmg ? dmg[1].replace(/\s/g, '') : '', magic: !/physical damage/i.test(s.text), ...(left ? { left: +left[1], effect: '' } : {}),
        range: s.text.match(/range[^:]*:\s*["“]?([^”"]+)/i)?.[1] || '',
      },
    };
  });
}
/** Classes behind "Truespeech Magic, Spiritualism Magic". */
const castersOf = (text) => (B.book()?.classes || []).filter((c) => c.magic && text.toLowerCase().includes(c.magic.replace(/ magic$/i, '').toLowerCase())).map((c) => c.name);
/** Damage spells a monster with this magic could use, as { e, act }. */
export function foeSpells({ cls, level, power }) {
  return (L.library()?.entries || []).filter((e) => e.kind === 'spell' && cls.includes(e.cls) && e.lvl <= level && !e.npc && e.rolls?.some((x) => critOf(x) != null) && !/bullet/i.test(e.tar || ''))
    .map((e) => {
      const x = e.rolls.find((y) => critOf(y) != null);
      return { e, act: { name: e.name, sv: power, kind: resistOf(e), half: /half/i.test(e.res || ''), damage: `Power ${x.power}+${power}`, magic: true, mp: L.mpCost(e) || 0, range: e.range || '' } };
    }).sort((a, b) => a.e.lvl - b.e.lvl);
}
const resistOf = (e) => (/can.t|n\/a|optional/i.test(e.res || '') ? '' : /^fort/i.test(e.res || '') ? 'fort' : 'will');

// ---------------------------------------------------------------
// The end
// ---------------------------------------------------------------
export const winner = () => (!alive('foe').length ? 'pc' : !alive('pc').length ? 'foe' : null);
const inRange = (range, n) => { const m = range.match(/^(\d+)\s*(?:-\s*(\d+)|(\+))?$/); return !!m && n >= +m[1] && n <= (m[2] ? +m[2] : m[3] ? 99 : +m[1]); };

/** Loot of one monster: once for each section, and "Always" once (p. 388). */
export function rollLoot(m, times, bonus = 0) {
  const out = [];
  for (const [r, item] of m.loot) if (/^always/i.test(r)) out.push(item);
  if (m.loot.some(([r]) => /^\d/.test(r))) {
    for (let i = 0; i < times; i++) {
      const n = rollDie(6) + rollDie(6) + bonus;
      const row = m.loot.find(([r]) => inRange(r, n));
      out.push(row ? row[1] : `? (rolled ${n})`);
    }
  }
  return out.filter((x) => !/^nothing$/i.test(x));
}

/**
 * Close the fight. how: 'won' | 'lost' | 'fled' | 'other'. Defeated monsters
 * count in every case: level × 10 XP for each section (p. 384 and 387).
 */
export function finish(how, lootBonus = 0) {
  change(() => {
    const f = fight();
    f.turn = null;
    const beaten = groups().filter((g) => g.tokens.every((t) => down(t) && !t.fled));
    const levels = beaten.reduce((n, g) => n + (M.byId(g.mon)?.level || 0) * g.tokens.length, 0);
    const shards = beaten.reduce((n, g) => n + g.tokens.reduce((k, t) => k + (t.shards || 0), 0), 0);
    const loot = how === 'won' ? beaten.map((g) => ({ name: g.tokens[0].name.split(':')[0], items: rollLoot(M.byId(g.mon) || { loot: [] }, g.tokens.length, lootBonus) })) : [];
    const left = sideOf('pc').map((t) => { const v = vit(t); return `${t.name} ${v.dead ? 'dead' : `HP ${v.hp}/${v.maxHp}`}${v.mp == null ? '' : `, MP ${v.mp}/${v.maxMp}`}`; });
    f.over = { how, rounds: f.round, levels, xp: levels * P.XP_PER_MONSTER_LEVEL, shards, loot, left };
    f.step = 'end';
    for (const t of sideOf('pc')) {
      const c = pcOf(t);
      if (!c?.build) continue;
      endCombat(c.build);
      if (!f.quest && (levels || shards)) c.won = { levels: (c.won?.levels || 0) + levels, shards: c.won?.shards || 0 };
      B.touch(c);
    }
    // Sword Shards belong to the party, so they are counted once.
    const one = pcOf(sideOf('pc')[0] || {});
    if (shards && !f.quest && one) one.won.shards += shards;
    const items = loot.flatMap((x) => x.items);
    const e = addLog('fight', `${{ won: 'Fight won', lost: 'Fight lost', fled: 'Got away from the fight', other: 'Fight over' }[how]} after ${f.round} round${f.round === 1 ? '' : 's'}`,
      [left.join('\n'), `${f.over.xp} XP for each character${shards ? `, ${shards} Sword Shard${shards === 1 ? '' : 's'}` : ''}`, items.length ? `Loot: ${items.join(', ')}` : ''].filter(Boolean).join('\n'));
    Object.assign(e, { fight: f.id, mark: 'end' });
    save('log');
  });
}
