// =============================================================
// swdaemon.js — Sword World Daemonologists (v0.8.15)
// -------------------------------------------------------------
// Summoning a Daemon, its roll on the Action Chart every turn, and
// banishing it within the hour. No screen code here; the Daemons
// come from your private file.
//
//   Campaign : on the character's sheet
//     build.now.daemon  while one is summoned:
//       { id, mp, tries, sv, dmg, ban, free, roll, canceled }
//         mp    MP paid for it, which a banishment gives back
//         tries Banish checks failed so far (10 minutes each)
//         sv, dmg  changes to its success values and damage
//         ban   changes to the Banish check from spells
//         free  no MP comes back (from a spell)
//         roll  the 1d of this turn
//     build.imp         { look, nature, met, name, lost } your Gate Imp
//     gear              offerings are your own items with
//                       custom.offering = { kind: 'sacrifice' | 'tribute', id }
//
//   Fields in the data file: Library entries of kind `daemon` with
//   will, sac { name, price }, tribute and chart [{ d, who, act, sv,
//   dmg, times, rolls: [{ power?, crit?, plus }] }]; `banish` and
//   `noRefund` on a spell; `seal` { cast, banish, daemon } on an Imp
//   Seal; builder.gateImp.
//   Page numbers are Monstrous Lore.
// =============================================================

import { rollDie, uid } from './rng.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as L from './swlibrary.js';
import * as P from './swplay.js';
import { speechBlock } from './swforms.js';

export const CLS = 'Daemonologist';
export const MAX_TRIES = 6;       // six tries of 10 minutes in the hour, p. 34
const MAX_PENALTY = -8;           // from spells, p. 37
const TRIBUTE_BONUS = 4;          // for a Daemon above your class level, p. 33
const CONTRACT_PRICE = 200;       // for each class level, p. 30

export const daemons = () => (L.library()?.entries || []).filter((e) => e.kind === 'daemon');
export const byId = (id) => daemons().find((e) => e.id === id) || null;
export const current = (b) => b.now?.daemon || null;
export const active = (b) => byId(current(b)?.id);
const level = (b) => b.classes[CLS] || 0;

// ---------- offerings ----------
const offerings = (b, kind, e) => b.gear.filter((g) => g.custom?.offering?.kind === kind && g.custom.offering.id === e.id);
export const have = (b, kind, e) => offerings(b, kind, e).reduce((n, g) => n + (g.qty || 1), 0);
/** Put an offering with the gear. Found ones cost nothing. */
export function addOffering(b, kind, e, found = false) {
  const old = offerings(b, kind, e).find((g) => !!g.found === found);
  if (old) { old.qty = (old.qty || 1) + 1; return; }
  const name = kind === 'sacrifice' ? `Sacrifice: ${e.sac.name} (${e.name})` : `Banish Tribute (${e.name})`;
  const id = uid();
  const price = kind === 'sacrifice' ? e.sac.price : e.tribute;
  b.gear.push({ uid: uid(), id, qty: 1, custom: { id, name, kind: 'item', src: e.src, price, custom: true, offering: { kind, id: e.id } }, ...(found ? { found: true, paid: 0 } : {}) });
}
/** Use one up, found ones first. */
function useOffering(b, kind, e) {
  const list = offerings(b, kind, e);
  const g = list.find((x) => x.found) || list[0];
  if (g) P.part(b, g, 1, 'used');
}

// ---------- the seal and the imp ----------
const seals = (b) => b.gear.filter((g) => g.eq).map(B.itemOf).filter((i) => i.seal);
export const sealed = (b) => seals(b).length > 0;
export const imp = (b) => b.imp || {};
export function rollImp(b) {
  const pick = (list) => list[rollDie(6) - 1][0];
  const t = B.book().gateImp;
  b.imp = { name: b.imp?.name || '', look: pick(t.look), nature: pick(t.nature), met: pick(t.met) };
}
export const contractPrice = (b) => CONTRACT_PRICE * level(b);
/** A new Gate Imp after losing one. */
export function newContract(b) {
  if (B.money(b).left < contractPrice(b)) return false;
  P.post(b, { what: 'New contract with a Gate Imp', g: -contractPrice(b) });
  b.imp = {};
  return true;
}

// ---------- summoning ----------
export const summonCost = (e) => e.lvl * 2;
export const cancelCost = (e) => e.lvl;
/** Daemons this character may call: up to the Adventurer level. */
export const callable = (b) => daemons().filter((e) => e.lvl <= B.adventurerLevel(b));

/** Why a Daemon can't be summoned now ('' = it can). */
export function summonBlock(b, e) {
  const v = P.vitals(b);
  if (v.out || v.dead) return 'You are unconscious';
  if (imp(b).lost) return 'You have no Gate Imp';
  if (speechBlock(b, CLS)) return `The words are Daemonic: ${speechBlock(b, CLS)}`; // p. 31
  if (!sealed(b)) return 'Needs an Imp Seal in use';
  if (!have(b, 'sacrifice', e)) return `Needs the sacrifice: ${e.sac.name}`;
  return P.mpToPay(b) < summonCost(e) ? `Costs ${summonCost(e)} MP` : '';
}
export function summon(b, e) {
  if (summonBlock(b, e) || !P.spendMp(b, summonCost(e))) return false;
  useOffering(b, 'sacrifice', e);
  P.now(b).daemon = { id: e.id, mp: summonCost(e), tries: 0, sv: 0, dmg: 0, ban: 0 };
  return true;
}

// ---------- its turn ----------
export function act(b) {
  const n = current(b);
  n.roll = rollDie(6); n.canceled = false;
  return row(b);
}
const covers = (d, n) => { const [a, z = a] = d.split('-').map(Number); return n >= a && n <= z; };
/** The line of the Action Chart that was rolled, with every bonus in it. */
export function row(b) {
  const n = current(b);
  const r = n?.roll && active(b)?.chart.find((x) => covers(x.d, n.roll));
  if (!r) return null;
  const more = (n.sv || 0) + Math.max(0, ...seals(b).map((s) => s.seal.daemon || 0));
  return { ...r, sv: r.sv.map((x) => x + more), more };
}
/** Why the action can't be canceled ('' = it can). */
export function cancelBlock(b) {
  const v = P.vitals(b); const e = active(b);
  if (v.out || v.dead) return 'You are unconscious';
  if (!sealed(b)) return 'Needs the Imp Seal in use';
  return P.mpToPay(b) < cancelCost(e) ? `Costs ${cancelCost(e)} MP` : '';
}
export function cancel(b) {
  if (cancelBlock(b) || !P.spendMp(b, cancelCost(active(b)))) return false;
  current(b).canceled = true;
  return true;
}
/** Damage of one part of the action: 2d + bonus, or a Power. */
export function hurt(b, i) {
  const x = row(b).rolls[i];
  const plus = x.plus + (current(b).dmg || 0);
  if (x.power != null) return { ...SW.damage({ row: SW.powerRow(x.power), crit: SW.finalCrit(x.crit), extra: plus, magic: true }), plus };
  const dice = [rollDie(6), rollDie(6)];
  return { rolls: [{ dice, sum: dice[0] + dice[1], value: dice[0] + dice[1], crit: false }], fumble: false, total: dice[0] + dice[1] + plus, plus };
}
export function change(b, key, n) {
  const d = current(b);
  d[key] = key === 'ban' ? Math.max(MAX_PENALTY, (d.ban || 0) + n) : Math.max(0, (d[key] || 0) + n);
}

// ---------- spells that touch the banishment ----------
/** A spell that would take the penalty past the limit has no effect. */
export const spellBlock = (b, e) => (current(b) && e.banish < 0 && (current(b).ban || 0) + e.banish < MAX_PENALTY ? 'The Banish penalty from spells would go past -8, so it would have no effect' : '');
export function afterSpell(b, e) {
  if (!current(b) || !e.banish) return;
  change(b, 'ban', e.banish);
  if (e.noRefund) current(b).free = true;
}

// ---------- banishing ----------
/** 'auto' = the tribute is enough; 'needed' = no check without it. */
export const tributeRule = (b, e = active(b)) => (level(b) >= e.lvl ? 'auto' : 'needed');
export function banishParts(b) {
  const d = B.derive(b);
  const base = d.checks.find((k) => k.kind === 'contest' && k.cls === CLS)?.sv || 0;
  return [['Banish check', base], ['From spells', current(b).ban || 0], ['Tribute', tributeRule(b) === 'needed' ? TRIBUTE_BONUS : 0]].filter(([, n], i) => !i || n);
}
/** What it has to beat. */
export const willpower = (e) => e.will + 7;
export const banishBlock = (b, e = active(b)) => (current(b).tries >= MAX_TRIES ? 'The hour is over' : tributeRule(b) === 'needed' && !have(b, 'tribute', e) ? 'Needs the Banish Tribute' : '');

function done(b, refund) {
  const n = current(b);
  const before = P.vitals(b).mp;
  const back = refund && !n.free ? (P.gainMp(b, n.mp).mp ?? 0) - (before ?? 0) : 0;
  delete b.now.daemon;
  return back;
}
/** Hand over the tribute: it goes without a check. */
export function payTribute(b) {
  const e = active(b);
  if (tributeRule(b) !== 'auto' || !have(b, 'tribute', e) || current(b).tries >= MAX_TRIES) return null;
  useOffering(b, 'tribute', e);
  return { back: done(b, true) };
}
/** One try of 10 minutes. The Daemon wins a tie, and the tribute is kept on a failure. */
export function tryBanish(c, bonus = 0) {
  const b = c.build; const e = active(b);
  if (banishBlock(b)) return null;
  const needed = tributeRule(b) === 'needed';
  const sv = banishParts(b).reduce((n, [, x]) => n + x, 0);
  const r = SW.rollCheck(c, { sv, mod: bonus, target: willpower(e), kind: 'contest' });
  if (r.success) {
    if (needed) useOffering(b, 'tribute', e);
    return { ...r, sv, back: done(b, true) };
  }
  current(b).tries += 1;
  const dice = [rollDie(6), rollDie(6)];
  const damage = dice[0] + dice[1] + e.lvl;
  P.harm(b, damage);
  return { ...r, sv, harm: { dice, damage }, left: MAX_TRIES - current(b).tries };
}
/** Beaten as a monster: it is gone, and so are the MP. */
export function exorcise(b) { done(b, false); }
/** The hour ran out: Daemon and gate stay, the Gate Imp is lost. */
export function lose(b) { done(b, false); b.imp = { lost: true }; }
