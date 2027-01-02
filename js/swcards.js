// =============================================================
// swcards.js — an Alchemist's Material Cards (v0.8.86)
// -------------------------------------------------------------
// Five colors in four ranks. Evocations take cards out of the gear,
// and loot can be made into crude cards (Core Rulebook III
// p. 108-113 and 190). No screen code here.
//
//   Campaign : cards are things in a character's gear, so handing over,
//              selling, the party bag and backups work like for anything
//     gear[].custom.card = { c: 'Red', r: 'A' }   a card of that kind
//     gear[].custom.sell = what the loot was worth, for a crude card
//   build.now.field.evo = { combine, deluxe }  ranks (0-3) of Combine
//              Materials and Deluxe Materials while they last, until
//              combat ends or you end them
// =============================================================

import { uid, pick } from './rng.js';
import * as B from './swbuilder.js';
import * as D from './swdisgrace.js';
import * as I from './swbag.js';
import * as P from './swplay.js';
import * as U from './swuse.js';
import { field, change, entries } from './swfield.js';

export const COLORS = ['Red', 'Green', 'Black', 'White', 'Gold'];
export const SIGNS = { Red: '🔴', Green: '🟢', Black: '⚫', White: '⚪', Gold: '🟡' };
export const RANKS = ['B', 'A', 'S', 'SS'];
export const PRICE = { B: 20, A: 200, S: 2000, SS: 20000 };
export const COMBINE = 'evoc-alc-combine-materials'; export const DELUXE = 'evoc-alc-deluxe-materials';
const TOGETHER = [10, 8, 6, 4]; // cards Combine Materials makes one of, by its rank
const BONUS = [2, 4, 6, 10];    // what Deluxe Materials adds, by its rank
const LEAST = 10;               // loot below this can't become a card
const KITS = ['alchemy-kit', 'card-shooter'];

const knows = (b, id) => B.derive(b).known.some((k) => k.id === id);
export const cardOf = (g) => g.custom?.card || null;
export const kit = (b) => b.gear.some((g) => g.eq && KITS.includes(g.id));
export const evocations = (b) => entries(b, 'Alchemist');

/** What a card is in the gear. worth: what the loot of a crude card was worth. */
export function cardItem(c, r, worth = 0) {
  const id = `card-${c}-${r}${worth ? `-${worth}` : ''}`.toLowerCase();
  return { id, name: `${worth ? 'Crude' : 'Material'} Card (${c} ${r})`, kind: 'item', group: 'Material Cards', price: worth ? 0 : PRICE[r], ...(worth ? { sell: worth } : {}), card: { c, r }, note: worth ? 'Made from loot. Sells for what that was worth' : 'Used up by Evocations', src: 'Core Rulebook III, p. 110' };
}
function put(b, c, r, n, { paid = 0, worth = 0 } = {}) {
  const custom = cardItem(c, r, worth);
  const g = { uid: uid(), id: custom.id, qty: n, paid, ...(paid ? {} : { found: true }), custom };
  b.gear.push(g);
  B.restack(b, g);
}
const held = (b, c, r) => b.gear.filter((g) => { const k = cardOf(g); return k && k.c === c && (r == null || k.r === r); });
const sum = (list) => list.reduce((n, g) => n + (g.qty || 1), 0);
export const count = (b, c, r) => sum(held(b, c, r));
export const crude = (b, c, r) => held(b, c, r).filter((g) => g.custom.sell);

// ---------- getting cards ----------
export const found = (b, c, r, n) => put(b, c, r, n);
/** Buy cards. purse: the party purse pays. Returns why not, or ''. */
export function buy(b, c, r, n, purse = false) {
  const item = cardItem(c, r);
  const no = D.refused(b, item, true);
  if (no) return no;
  const more = D.extra(b, item, item.price, true); const cost = (item.price + more) * n;
  if (purse) {
    if (I.bag().g < cost) return `The purse has only ${I.bag().g.toLocaleString('en-US')}G`;
    I.spend(cost, `${item.name}${n > 1 ? ` ×${n}` : ''}`);
    P.post(b, { what: `From the party purse, for ${item.name}${n > 1 ? ` ×${n}` : ''}`, g: cost, purse: -cost });
  }
  put(b, c, r, n, { paid: item.price });
  for (let i = 0; i < n; i++) D.charge(b, item, more);
  return '';
}
/** Take n of them away, crude ones first. how: 'used', or 'undo' for money back on bought ones. */
export function drop(b, c, r, n, how = 'used') {
  const list = held(b, c, r).filter((g) => how !== 'undo' || !g.found).sort((x, y) => (y.custom.sell ? 1 : 0) - (x.custom.sell ? 1 : 0));
  let left = n;
  for (const g of list) { const k = Math.min(left, g.qty || 1); if (k) P.part(b, g, k, how); left -= k; }
  return n - left;
}

// ---------- cards without a color yet ----------
/** "Material Card" from the shop, a starting pack or treasure: the rank in its name or price, or ''. */
export function plainRank(g) {
  const { name, price } = B.itemOf(g);
  const said = name.match(/\b(SS|S|A|B)[- ]?rank\b/i) || name.match(/card \(?(SS|S|A|B)\b/i);
  if (said) return said[1].toUpperCase();
  const paid = g.paid || (g.id === 'material-card' ? 0 : price);
  return RANKS.find((r) => PRICE[r] === paid) || '';
}
export const plain = (b) => b.gear.filter((g) => !cardOf(g) && (g.id === 'material-card' || /\bmaterial card\b/i.test(B.itemOf(g).name)));
/** Give n of them a color and a rank. color '' = each one at random. Bought ones keep what was paid, unless the rank costs something else. */
export function sort(b, g, color, r, n) {
  const k = Math.min(n, g.qty || 1);
  const paid = g.found ? 0 : PRICE[r];
  if (k >= (g.qty || 1)) b.gear = b.gear.filter((x) => x !== g); else g.qty -= k;
  for (let i = 0; i < k; i++) put(b, color || pick(COLORS), r, 1, { paid });
}

// ---------- crude cards from loot ----------
/** What card a piece of loot can become: { colors, rank, worth }, or null. */
export function fromLoot(g) {
  const item = B.itemOf(g);
  const worth = item.sell;
  if (cardOf(g) || g.eq || !(worth >= LEAST) || item.group === 'Enhancement Materials') return null;
  const kind = /^Loot worth [\d,]+G(?:, (.*))?$/.exec(item.note || '');
  const rank = worth >= 10000 ? 'SS' : worth >= 1000 ? 'S' : worth >= 100 ? 'A' : 'B';
  if (kind) { // from a monster: its data says which
    const colors = COLORS.filter((c) => (kind[1] || '').includes(c));
    return colors.length ? { colors, rank: /\b(SS|S|A|B)$/.exec(kind[1])?.[1] || rank, worth } : null;
  }
  return item.group === 'Other' && g.custom ? { colors: COLORS, rank, worth } : null;
}
/** Loot that can become cards, the party bag's too: [{ g, colors, rank, worth }]. */
export const loot = (b) => U.atHand(b).gear.map((g) => ({ g, ...fromLoot(g) })).filter((x) => x.colors);
export function craft(b, id, c, n) {
  const g = U.findAt(b, id); const x = g && fromLoot(g);
  if (!x?.colors.includes(c)) return 0;
  const k = Math.min(n, g.qty || 1);
  for (let i = 0; i < k; i++) U.take(b, g);
  put(b, c, x.rank, k, { worth: x.worth });
  return k;
}

// ---------- using an Evocation ----------
/** "Green x 2" as [['Green', 2]]. */
export const needs = (e) => [...String(e.cards || '').matchAll(/(Red|Green|Black|White|Gold)(?:\s*x\s*(\d+))?/g)].map(([, c, n]) => [c, +(n || 1)]);
/** What each rank does, as four texts. '' = that rank can't be used. */
export function effects(e) {
  const text = e.text || ''; const from = text.search(/(?:^|\s)B: /);
  const list = from < 0 ? '' : text.slice(from);
  return RANKS.map((r) => { const m = new RegExp(`(?:^|\\s)${r}: ([\\s\\S]*?)(?=\\s(?:B|A|S|SS): |$)`).exec(list); const t = (m?.[1] || '').trim(); return /^(none|-|–)\.?$/i.test(t) ? '' : t; });
}
/** The ways it can be used: major, minor, prep (Combat Preparation). */
export function ways(e) {
  const quick = /⏩/.test(e.mark || ''); const prep = /△/.test(e.mark || '');
  return [...(quick ? ['minor'] : []), ...(quick || !prep ? ['major'] : []), ...(prep ? ['prep'] : [])];
}
/** Can it go on several characters at once? */
export const many = (b, e, way) => way === 'major' && /^1 Character$/i.test(e.tar || '') && (!/^Touch/i.test(e.range || '') || knows(b, 'distant-evocations'));
export const canReduce = (b, e) => knows(b, 'card-reduction') && needs(e).some(([, n]) => n > 1);
export const lasting = (b) => field(b).evo || {};
/** Does Combine Materials make cards of this rank now? How many it takes, or 0. */
export const combines = (b, rank) => { const k = lasting(b).combine; return k != null && Math.min(3, k + 1) === rank ? TOGETHER[k] : 0; };
export const deluxe = (b) => { const k = lasting(b).deluxe; return k == null ? 0 : BONUS[k]; };

/**
 * What using it takes. o: { rank: 0-3 of the cards, way, targets, reduce, combine, deluxe }
 * Returns { take: [[gear, n]], short: [[color, missing]], words, effect, bonus }.
 * Cards of that rank go first; better ones fill in, because the lowest rank counts.
 */
export function plan(b, e, o) {
  const each = o.combine ? combines(b, o.rank) : 0;
  const times = many(b, e, o.way) ? Math.max(1, o.targets || 1) : 1;
  const low = o.deluxe && deluxe(b) && o.way === 'major';
  const take = []; const short = []; const words = [];
  for (const [c, base] of needs(e)) {
    let left = Math.max(1, base - (o.reduce && canReduce(b, e) ? 1 : 0)) * times * (each || 1);
    const rank = each ? lasting(b).combine : o.rank;
    for (const r of each ? [RANKS[rank]] : RANKS.slice(rank)) {
      let n = 0;
      for (const g of held(b, c, r).sort((x, y) => (x.custom.sell ? x.custom.sell - 1e9 : 0) - (y.custom.sell ? y.custom.sell - 1e9 : 0))) {
        const k = Math.min(left, g.qty || 1);
        if (k) { take.push([g, k]); n += k; left -= k; }
      }
      if (n) words.push(`${n} ${c} ${r}`);
    }
    if (left) short.push([c, left]);
  }
  const at = o.rank - (low ? 1 : 0);
  return { take, short, words: words.join(', '), effect: at < 0 ? '' : effects(e)[at], bonus: low ? deluxe(b) : 0 };
}
/** The lowest rank that works and is there, or the lowest that works. */
export function bestRank(b, e, way) {
  const ok = effects(e).map((t, i) => [t, i]).filter(([t]) => t).map(([, i]) => i);
  return ok.find((rank) => { const p = plan(b, e, { rank, way }); return !p.short.length && p.take.every(([g]) => cardOf(g).r === RANKS[rank]); }) ?? ok.find((rank) => !plan(b, e, { rank, way }).short.length) ?? ok[0] ?? 0;
}
export const spend = (b, p) => { for (const [g, n] of p.take) P.part(b, g, n, 'used'); };
/** Combine Materials and Deluxe Materials stay on for a while. */
export function begin(b, e, rank) { const k = e.id === COMBINE ? 'combine' : e.id === DELUXE ? 'deluxe' : ''; if (k) { const f = change(b); f.evo = { ...f.evo, [k]: rank }; } }
export function end(b, k) { const f = change(b); if (f.evo) { delete f.evo[k]; if (!Object.keys(f.evo).length) delete f.evo; } }
