// =============================================================
// swplay.js — Sword World characters in play (v0.8.7)
// -------------------------------------------------------------
// What happens to a built character after creation: losing and
// regaining HP and MP, falling unconscious, sleeping, and what a
// session earns. No screen code here.
//
//   Campaign : on each character's sheet (pc.build)
//     now    = { hurt, spent, out, dead, slept, extra: [names] }
//              hurt/spent are the HP/MP MISSING, so raising the
//              maximum (level up, new gear) raises what you have.
//              plus: maximum HP raised for a while (swuse.js);
//              form, on, parts, fell, swap, uses: see swforms.js; weave,
//              shallow, enh: see swabyss.js; made, familiar: see swmade.js
//     ledger = [{ id, ts, what, xp, g, rep, shards, growths, rank,
//                workXp, workUp, to, job, tie, stage (see swextras.js) }]
//              purse: what it put in the party purse (see swbag.js);
//              pile: Sword Shards turned in, the same id on everyone's line;
//              everything gained or paid since creation. Totals are
//              added up each time, so deleting a line undoes it.
//     used   = { g, rep }  what used-up or sold items had cost
//     floor  = class levels already paid for (XP isn't refunded)
//
// Page numbers are Core Rulebook I.
// =============================================================

import { state } from './state.js';
import { rollDie, uid, pick } from './rng.js';
import { num, play, rollCheck, XP_PER_FAIL } from './swordworld.js';
import * as B from './swbuilder.js';
import { forgetCrit } from './swarcane.js';
import * as D from './swdisgrace.js';

export const GOAL_XP = { met: 1000, missed: 500, none: 0 }; // p. 188
export const XP_PER_MONSTER_LEVEL = 10;                     // p. 384
export const SHARD_PRICE = 200;                             // p. 361
export const REVIVE_COST = 10000;                           // p. 185
const SLEEP_LIMIT = 6;                                      // hours a day that restore anything, p. 184
const LOST_AT = 5;                                          // soulscars that end a character, p. 186

export const now = (b) => (b.now ??= { hurt: 0, spent: 0, out: false, dead: false, slept: 0, extra: [] });

/** Current and maximum HP and MP. MP is null for races without any. */
export function vitals(b, d = B.derive(b)) {
  const n = b.now || {};
  const maxHp = d.stats.hp.value + (n.plus || 0);
  const maxMp = d.stats.mp.value;
  return {
    hp: maxHp - (n.hurt || 0), maxHp,
    mp: maxMp == null ? null : Math.max(0, maxMp - (n.spent || 0)), maxMp,
    out: !!n.out, dead: !!n.dead, slept: n.slept || 0, extra: n.extra || [],
  };
}

/** Take damage. `defense` is subtracted first for physical hits. */
export function harm(b, amount, { physical = false } = {}) {
  const d = B.derive(b);
  const dealt = Math.max(0, amount - (physical ? d.stats.def.value : 0));
  const n = now(b);
  n.hurt = (n.hurt || 0) + dealt;
  const v = vitals(b, d);
  if (v.hp <= 0) n.out = true; // p. 138 and 185
  return { dealt, ...vitals(b, d) };
}

/** Regain HP, up to the maximum. This alone doesn't wake anyone (p. 185). */
export function heal(b, amount) {
  const n = now(b);
  n.hurt = Math.max(0, (n.hurt || 0) - Math.max(0, amount));
  return vitals(b);
}

/** The familiar and its MP (swmade.js): { …form, mp, maxMp, away }, or null. */
export function familiarOf(b) {
  const n = b?.now?.familiar; const f = n && state.sw.extras?.made?.familiars.find((x) => x.id === n.id);
  return f ? { ...f, maxMp: f.mp, mp: Math.max(0, f.mp - (n.spent || 0)), away: !!n.away } : null;
}
/** MP a character can pay with: their own, and the familiar's while it touches them (p. 433). */
export function mpToPay(b) { const f = familiarOf(b); return (vitals(b).mp ?? 0) + (f && !f.away ? f.mp : 0); }
/** Pay MP, the character's own first. Returns false, and pays nothing, when there isn't enough. */
export function spendMp(b, amount) {
  const v = vitals(b);
  if (v.mp == null || amount > mpToPay(b)) return false;
  const own = Math.min(v.mp, Math.max(0, amount));
  now(b).spent = v.maxMp - v.mp + own;
  if (amount > own) b.now.familiar.spent = (b.now.familiar.spent || 0) + amount - own;
  return true;
}
/** A familiar's MP come back at the same rate as its master's. */
function restFamiliar(b, hours) { const f = b.now?.familiar && familiarOf(b); if (f) b.now.familiar.spent = Math.max(0, (b.now.familiar.spent || 0) - Math.ceil(f.maxMp * hours / 6)); }
export function gainMp(b, amount) {
  const v = vitals(b);
  if (v.mp != null) now(b).spent = Math.max(0, v.maxMp - v.mp - Math.max(0, amount));
  return vitals(b);
}

/** Wake up: at 1 HP if still at 0 or below (p. 102, 110, 185). */
export function wake(b) {
  const n = now(b);
  const v = vitals(b);
  if (v.hp < 1) n.hurt = v.maxHp - 1;
  n.out = false;
}

/**
 * Death Check (p. 110): Adventurer level + Vitality modifier against
 * how far below 0 HP you are. Double 6s wake you at 1 HP.
 */
export function deathCheck(c, bonus = 0, dice = null) {
  const b = c.build;
  const d = B.derive(b);
  const target = Math.max(0, -vitals(b, d).hp);
  const sv = d.level + d.mods.vit + Math.max(0, ...d.fx.filter((e) => e.stat === 'death').map((e) => e.n));
  const r = rollCheck(c, { sv, mod: bonus, target, dice });
  if (r.auto === 'success') wake(b);
  else if (!r.success) now(b).dead = true;
  return { ...r, sv, target };
}

/** Sleep 3 or 6 hours: 10% of HP and half of MP per 3 hours, rounded up (p. 184). */
export function restored(b, hours) {
  const v = vitals(b);
  return { hp: Math.ceil(v.maxHp * hours / 30), mp: v.maxMp == null ? 0 : Math.ceil(v.maxMp * hours / 6) };
}
export function sleep(b, hours) {
  const n = now(b);
  const h = Math.min(hours, SLEEP_LIMIT - (n.slept || 0));
  if (h <= 0) return null;
  const got = restored(b, h);
  heal(b, got.hp); gainMp(b, got.mp); restFamiliar(b, h);
  n.slept = (n.slept || 0) + h;
  return got;
}
export const canSleep = (b) => !B.raceOf(b)?.noSleep;

/** A race's own ways to recover, once a day each. */
export const extraRests = (b) => (B.raceOf(b)?.rests || []).filter((r) => !r.level || B.adventurerLevel(b) >= r.level);
export function extraRest(b, name) {
  const r = extraRests(b).find((x) => x.name === name);
  const n = now(b);
  n.extra ??= [];
  if (!r || n.extra.includes(name)) return null;
  n.extra.push(name);
  const got = restored(b, r.hours);
  heal(b, got.hp); gainMp(b, got.mp); restFamiliar(b, r.hours);
  return got;
}
/** The maximum rises for a while (Scarlet Potion, III p. 235). It doesn't heal, and doing it again changes nothing. */
export function raise(b, to) { const n = now(b); const more = Math.max(0, to - (n.plus || 0)); n.plus = (n.plus || 0) + more; n.hurt = (n.hurt || 0) + more; }
/** Back to the usual maximum: only what is above it goes. */
export function lower(b) { const n = now(b); n.hurt = Math.max(0, (n.hurt || 0) - (n.plus || 0)); delete n.plus; }

/** An empty Mako Charge Crystal is full again after a day, one of them if there are several (Epic Treasury p. 140). */
function recharge(b) {
  const empty = b.gear.filter((g) => g.left != null && g.left < g.pts && /charge crystal/i.test(B.itemOf(g).name));
  if (empty.length) delete pick(empty).left;
}
export function newDay(b) { recharge(b); if (b.now?.plus) lower(b); const n = now(b); n.slept = 0; n.extra = []; n.converted = 0; delete n.uses; delete n.fate; delete n.pets; (n.made || []).forEach((x) => { x.old = true; }); if (b.fairy) b.fairy.old = true; }
/** Everything back to full. A transformed character stays transformed, and a Daemon stays summoned. */
export function fullRecovery(b) {
  const { form, on, fell, swap, daemon, shallow, made, familiar } = b.now || {};
  b.now = { hurt: 0, spent: 0, out: false, dead: false, slept: 0, extra: [], ...(form ? { form } : {}), ...(on ? { on } : {}), ...(fell?.length ? { fell } : {}), ...(swap ? { swap } : {}), ...(daemon ? { daemon } : {}), ...(made ? { made } : {}), ...(familiar ? { familiar: { ...familiar, spent: 0 } } : {}), ...(shallow ? { shallow } : {}) };
}

/** Runefolk style: turn HP into the same amount of MP, once a day (twice from level 11). */
export const conversionsLeft = (b) => (B.adventurerLevel(b) >= 11 ? 2 : 1) - (b.now?.converted || 0);
export function convert(b, amount) {
  const v = vitals(b);
  const n = Math.min(amount, v.maxMp - v.mp);
  if (n <= 0 || n >= v.hp || conversionsLeft(b) <= 0) return 0;
  now(b).hurt = (b.now.hurt || 0) + n;
  b.now.converted = (b.now.converted || 0) + 1;
  gainMp(b, n);
  return n;
}

// ---------- soulscars (p. 185–186) ----------
export const soulscars = (b) => (B.raceOf(b)?.soulscars || 0) + (b.scars || []).reduce((n, s) => n + s.add, 0);
export const isLost = (b) => soulscars(b) >= LOST_AT;

/** Come back from the dead after `days` days. */
export function revive(b, days) {
  let scar = null;
  const table = B.book()?.soulscars;
  if (table && !B.raceOf(b)?.noSoulscars) {
    const dice = [rollDie(6), rollDie(6)];
    const total = dice[0] + dice[1] + Math.max(0, days - 3) + soulscars(b);
    const row = table.find((r) => total <= r.to);
    scar = { dice, total, add: row.add, text: row.text };
    b.scars = [...(b.scars || []), { add: row.add, text: row.text }];
  }
  now(b).dead = false;
  delete b.now.familiar; // it disappeared when its master died (p. 433)
  wake(b);
  return scar;
}

// ---------- the ledger ----------
export function post(b, entry) {
  const line = { id: uid(), ts: Date.now(), ...entry };
  for (const k of ['xp', 'g', 'rep', 'shards', 'growths', 'workXp']) if (!line[k]) delete line[k];
  (b.ledger ??= []).push(line);
  return line;
}
export function unpost(b, id) {
  const l = (b.ledger || []).find((x) => x.id === id);
  if (l?.pile) { // one roll for everyone, so it goes for everyone
    for (const c of play().pcs) if (c.build && c.build !== b && c.build.ledger?.some((x) => x.pile === l.pile)) { c.build.ledger = c.build.ledger.filter((x) => x.pile !== l.pile); B.touch(c); }
  }
  if (l?.purse && play().bag) play().bag.g -= l.purse; // money that went in or out of the party purse goes back
  b.ledger = (b.ledger || []).filter((x) => x.id !== id);
  if (l) D.unposted(b, l);
}
/** Why a line can't be removed on its own ('' = it can). */
export const unpostBlock = (l) => (l.workUp ? `Lower ${l.workUp} on the sheet instead` : l.purse > (play().bag?.g || 0) ? 'That money is no longer in the party purse' : '');

// ---------- Sword Shards (p. 192) ----------
const shardsOf = (c) => Math.max(0, B.earned(c.build, 'shards'));
/** Everyone who still has some: [{ c, n }]. To the Guild they are one pile. */
export const shardPile = () => B.builtPcs().map((c) => ({ c, n: shardsOf(c) })).filter((x) => x.n);
/**
 * Turn in `n` shards of the party: 1d reputation each, rolled once, and every
 * character gets that same total. They come from `c` first, then the others.
 */
export function turnIn(c, n) {
  const all = [c, ...B.builtPcs().filter((x) => x !== c)];
  const dice = Array.from({ length: n }, () => rollDie(6));
  const rep = dice.reduce((a, x) => a + x, 0);
  const pile = uid();
  let left = n;
  for (const x of all) {
    const k = Math.min(left, shardsOf(x));
    left -= k;
    post(x.build, { what: 'Sword Shards turned in', rep, shards: -k, pile });
    if (x !== c) B.touch(x);
  }
  return { dice, rep, all };
}

/**
 * Close a session (p. 188–192, 361, 384).
 *   goal     'met' | 'missed' | 'none'
 *   levels   levels of all defeated monsters, added up
 *   shards   found; `sell` and `donate` say how many go to the Guild.
 *            Selling takes this character's own, donating the whole party's (turnIn)
 * Automatic failures are paid out and set back to 0. One ability
 * growth comes with every session, whatever happened in it.
 */
export function endSession(c, o) {
  const b = c.build;
  const have = B.earned(b, 'shards') + num(o.shards);
  const others = shardPile().reduce((n, x) => n + (x.c === c ? 0 : x.n), 0);
  const sell = Math.max(0, num(o.sell)); const donate = Math.max(0, num(o.donate));
  const few = (n) => `Only ${n} Sword Shard${n === 1 ? '' : 's'}`;
  if (sell && sell > have) throw new Error(`${few(have)} to sell`);
  if (donate && donate > Math.max(0, have - sell) + others) throw new Error(`${few(Math.max(0, have - sell) + others)} to donate`);
  const parts = {
    goal: GOAL_XP[o.goal] || 0, monsters: Math.max(0, num(o.levels)) * XP_PER_MONSTER_LEVEL,
    fails: (c.fails || 0) * XP_PER_FAIL, bonus: num(o.xp),
  };
  const line = post(b, {
    what: o.what?.trim() || 'Session', session: true,
    xp: parts.goal + parts.monsters + parts.fails + parts.bonus,
    g: num(o.g) + sell * SHARD_PRICE,
    rep: num(o.rep),
    shards: num(o.shards) - sell,
    growths: o.growth === false ? 0 : 1,
  });
  c.fails = 0;
  delete c.won; // the fights are paid out
  if (c.grace) c.grace = {}; // Sword's Grace comes back, but never adds up
  forgetCrit(b);
  b.floor = { ...b.classes };
  const turned = donate ? turnIn(c, donate) : null;
  return { line, parts, turned };
}

// ---------- Adventurer Rank (Core II p. 114) ----------
/** The rank reached, and the next one to pay for (null at the top). */
export function rank(b) {
  const list = B.book()?.ranks || [];
  const at = (name) => list.findIndex((r) => r.name === name);
  const i = (b.ledger || []).reduce((n, l) => (l.rankTo != null ? at(l.rankTo) : l.rank ? Math.max(n, at(l.rank)) : n), -1); // rankTo = lost, see swdisgrace.js
  return { name: list[i]?.name || 'None', next: list[i + 1] || null, known: list.length > 0 };
}
export function buyRank(b) {
  const { next } = rank(b);
  if (!next || B.money(b).repLeft < next.cost) return null;
  return post(b, { what: `Adventurer Rank: ${next.name}`, rep: -next.cost, rank: next.name });
}

// ---------- using and selling things ----------
/** Take away `qty` of an item. how: 'used' | 'sold' (half price) | 'undo' (money back). */
export function part(b, g, qty, how) {
  const n = Math.min(qty, g.qty || 1);
  const each = B.unitPrice(g);
  const worth = B.saleValue(g);
  if (how === 'undo') D.uncharge(b, g.id, n); else D.lost(b, g, n, how === 'sold');
  if (how !== 'undo') {
    b.used = { g: (b.used?.g || 0) + each * n, rep: (b.used?.rep || 0) + B.unitRep(g) * n };
    if (how === 'sold') post(b, { what: `Sold ${B.itemOf(g).name}${n > 1 ? ` ×${n}` : ''}`, g: Math.floor(worth / 2) * n });
  }
  if (n >= (g.qty || 1)) b.gear = b.gear.filter((x) => x !== g); else g.qty -= n;
}
