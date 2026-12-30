// =============================================================
// swcity.js — cities, quests and ★ in Daemon's Line (v0.8.45)
// -------------------------------------------------------------
// Inns, baths, information, the temple, trains, quests, growing with ★,
// coming back from the dead, and the list of relics. The clock, the map
// and Fatigue are in swline.js. No book text here.
//
//   Global   : in state.sw.line, from your private data file
//     cities[x] = { n, p, star (first visit), bath: [fee, levels],
//                info: [{ n, p, area }], routes: [{ to, kind, fare, days,
//                area (its Shallow Abyss must be conquered; its Lord makes
//                it faster), quest (must be reported), p (read this) }],
//                quests: [{ id, n, g, stars, at: [cities to report in], to,
//                needs: [areas], note, p }], shops, days: [from, to, page],
//                away (not on the map, only an inn is known) }
//     towns     = { inn (price), table: [[up to, null | 0 | [dice, times]]],
//                regional, conquer and lord: [base, per area, ★], relics:
//                [[guardian, name]], pages }
//   Campaign : in state.swPlay.line
//     quests    = [{ id, n, g, stars, at, own }] taken
//     reported  = { quest id: day }, paid = { conquer: { area }, lord:
//                { area: times } }, info = { topic }, relics = [names],
//     sea       = the city a ship is sailing to
//     debt      = { character id: G }, asked and prayed (this half-day)
//
// Page numbers are Daemon's Line.
// =============================================================

import { rollDie, uid } from './rng.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as P from './swplay.js';
import * as Q from './swquest.js';
import * as T from './swline.js';
import * as BAG from './swbag.js';
import * as A from './swalong.js';

export const towns = () => T.book()?.towns || null;
export const city = (at = T.trip().at) => T.book().cities[at];
const PRIEST_FEE = 50;       // for each Priest level, up to 500 (p. 18)
const PRIEST_BONUS = 3;      // Standard Value = level + 3
const STAR_XP = 200;         // p. 11
const FOOD = ['preserved-food-1-week', 7]; const TORCHES = ['torch', 1];

// ---------- money ----------
const purses = () => SW.party().filter((c) => c.build?.done && B.book());
const left = (c) => Math.max(0, B.money(c.build).left);
const purse = () => (BAG.isOn() ? BAG.bag().g : 0);
export const wealth = () => purses().reduce((n, c) => n + left(c), purse());
/** Characters without a sheet have no money in the app, so then nothing is counted. */
export const canPay = (g) => !purses().length || wealth() >= g;
/** Split evenly; who has too little pays what they have, and the others the rest. */
export function shares(g, has) {
  const out = has.map(() => 0);
  let rest = g;
  for (let open = has.map((_, i) => i); rest > 0 && open.length;) {
    const each = Math.floor(rest / open.length); const more = rest % open.length;
    open.forEach((i, k) => { const n = Math.min(has[i] - out[i], each + (k < more ? 1 : 0)); out[i] += n; rest -= n; });
    open = open.filter((i) => out[i] < has[i]);
  }
  return out;
}
/** The party purse pays first, then everyone the same. */
function pay(g, what) {
  const list = purses();
  if (!list.length) return;
  const first = Math.min(purse(), g);
  T.fromPurse(first, what);
  shares(g - first, list.map(left)).forEach((n, i) => T.post(list[i], what, -n));
}
/** A reward for the party. Half of someone's share goes to their debt first (p. 24). Each Fellow counts as one more (Core I p. 198). */
export function earn(t, g, what) {
  const list = purses(); const more = list.length ? A.along() : [];
  if (g && more.length) T.note(`${A.names(more)} count${more.length > 1 ? '' : 's'} as ${more.length > 1 ? 'one each' : 'one'} when the reward is split`);
  shares(g, [...list, ...more].map(() => Infinity)).forEach((n, i) => {
    const c = list[i];
    if (!c) { A.earn(more[i - list.length], { what, g: n }); return; }
    T.post(c, what, n);
    const back = Math.min(t.debt?.[c.id] || 0, Math.floor(n / 2));
    if (back) settle(t, c, back);
  });
}
function settle(t, c, n) {
  T.post(c, 'Debt to the Adventurers’ Guild', -n);
  t.debt[c.id] -= n;
  T.note(`${c.name} pays back ${G(n)}`, t.debt[c.id] ? `${G(t.debt[c.id])} left` : 'The debt is paid');
  if (!t.debt[c.id]) delete t.debt[c.id];
}
export const G = (n) => `${n.toLocaleString('en-US')}G`;
/** Do something that costs money. False when the party can't afford it. */
export function buy(g, what, fn) {
  if (!canPay(g)) return false;
  T.step((t) => { pay(g, what); fn(t); });
  return true;
}
const heads = () => T.travelers().length;

// ---------- inn, bath, supplies ----------
export const innFee = () => towns().inn * heads();
export const inn = () => buy(innFee(), `Inn in ${T.placeName(T.trip().at)}`, (t) => T.bed(t, true));
export const bathFee = () => (city().bath?.[0] || 0) * heads();
export const bath = () => !T.trip().bath && buy(bathFee(), `Bath in ${T.placeName(T.trip().at)}`, (t) => T.bathe(t, city().bath[1]));
/** Quick supplies from the core book's price list: { key, name, n, price } */
export const supplies = () => [['food', FOOD], ['light', TORCHES]].flatMap(([key, [id, n]]) => {
  const item = B.book()?.gear.find((g) => g.id === id);
  return item?.price ? [{ key, name: item.name, n, price: item.price }] : [];
});
export const stock = (key) => { const x = supplies().find((y) => y.key === key); return !!x && buy(x.price, x.name, (t) => { t[key] += x.n; T.note(`Bought ${x.name}`, `${G(x.price)}`); }); };

// ---------- information (p. 18) ----------
/** What people here can tell you about, with the one of your objective. */
export const topics = (t = T.trip()) => [...(city(t.at).info || []), ...(t.objective?.topic ? [t.objective.topic] : [])];
/** Roll for a topic, once in each half-day. The price is known before you pay. */
export const ask = (n) => T.step((t) => {
  const dice = [rollDie(6), rollDie(6)]; const plus = t.objective?.ask || 0;
  const row = (towns().table.find(([to]) => dice[0] + dice[1] + plus <= to) || towns().table.at(-1))[1];
  const cost = row ? Array.from({ length: row[0] }, () => rollDie(6)) : [];
  const x = { dice, ...(plus ? { plus } : {}), cost, g: row ? cost.reduce((a, d) => a + d, 0) * row[1] : 0, fail: row === null };
  (t.asked ??= {})[n] = x;
  T.note(`${n}: ${x.fail ? 'nobody knows anything' : x.g ? `someone knows, for ${G(x.g)}` : 'someone tells you for free'}`, `Rolled ${dice.join(' + ')}${plus ? ` + ${plus}` : ''}${cost.length ? `, price ${cost.join(' + ')} × ${row[1]}` : ''}`);
  if (!x.fail && !x.g) learn(t, n);
});
function learn(t, n) {
  const x = topics(t).find((y) => y.n === n);
  (t.info ??= {})[n] = true;
  if (x?.area) t.known[x.area] = true;
  T.note(`Learned: ${n}`, `p. ${x.p}`);
}
export const payInfo = (n) => { const x = T.trip().asked?.[n]; return !!x?.g && buy(x.g, n, (t) => learn(t, n)); };

// ---------- the temple (p. 18) ----------
export const donation = (level) => Math.min(500, level * PRIEST_FEE);
/** A priest tries to lift poison, a disease or a curse. bonus: from an item you lend. */
export const pray = (c, level, target, bonus = 0) => !T.trip().prayed?.[c.id] && buy(donation(level), 'Donation to the temple', (t) => {
  const r = SW.judge([rollDie(6), rollDie(6)], { sv: level + PRIEST_BONUS, mod: bonus, target, kind: 'contest' });
  (t.prayed ??= {})[c.id] = { dice: r.dice, value: r.value, auto: r.auto, ok: r.success, target };
  T.note(`${c.name} at the temple: ${r.value}${target == null ? '' : ` against ${target}`}${r.success == null ? '' : r.success ? ', lifted' : ', no effect'}`, `Priest level ${level}, ${G(donation(level))}. Rolled ${r.dice.join(' + ')}`);
});

// ---------- trains and other ways ----------
/** What is missing before a route is open, or ''. */
export function closed(r, t = T.trip()) {
  if (r.area && !t.shallow[r.area]) return `Runs once the Shallow Abyss of the ${T.area(r.area).n} is conquered`;
  if (r.quest && !t.reported?.[r.quest]) return 'Sails once the Port Guild’s quest is reported';
  return '';
}
export const daysOf = (r, t = T.trip()) => (r.area && T.kills(r.area, t) ? 1 : r.days);
export const fare = (r) => r.fare * heads();
/** Pay and go. A route with a page of its own only takes the money: you play the voyage from the book. */
export const board = (r) => !closed(r) && buy(fare(r), `${r.kind[0].toUpperCase()}${r.kind.slice(1)} to ${T.placeName(r.to)}`, (t) => {
  const from = T.placeName(t.at);
  if (r.p) { t.sea = r.to; T.note(`The ${r.kind} to ${T.placeName(r.to)} leaves ${from}`, `p. ${r.p}`); return; }
  const days = daysOf(r, t);
  T.ride(t, r.to, days);
  T.note(`By ${r.kind} from ${from} to ${T.placeName(r.to)}`, `${days} day${days > 1 ? 's' : ''}. Now ${T.when(t)}`);
});
/** On a ship: half a day goes by, or you land. */
export const sail = () => T.step((t) => T.pass(t));
export const land = () => T.step((t) => { const to = t.sea; delete t.sea; T.pass(t); T.reach(t, to); });

// ---------- quests (p. 19, 33) ----------
/** Is there an Adventurers' Guild here? */
export const guild = (t = T.trip()) => (T.areaOf(t.at) ? !!T.square(t.at).guild : !city(t.at).away);
export const offers = (t = T.trip()) => (city(t.at)?.quests || []).filter((q) => !t.reported?.[q.id] && !t.quests?.some((x) => x.id === q.id));
export const take = (id) => T.step((t) => {
  const { n, g, stars, at, to, needs, note } = city(t.at).quests.find((q) => q.id === id);
  (t.quests ??= []).push({ id, n, g, stars, at, ...(to ? { to } : {}), ...(needs ? { needs } : {}), ...(note ? { note } : {}) });
  T.note(`Quest taken: ${n}`, `${at.map(T.placeName).join(' or ')}`);
});
export const addOwn = (q) => T.step((t) => { (t.quests ??= []).push({ id: uid(), own: true, at: [], ...q }); T.note(`Quest taken: ${q.n}`); });
export const drop = (id) => T.step((t) => { const q = t.quests.find((x) => x.id === id); t.quests = t.quests.filter((x) => x !== q); T.note(`Quest dropped: ${q.n}`); });
/** Areas whose Shallow Abyss a quest still needs. */
export const missing = (q, t = T.trip()) => (q.needs || []).filter((n) => !t.shallow[n]);
/** Can it be reported here? Your own quests anywhere, the book tells you where. */
export const reportable = (q, t = T.trip()) => (q.own || (!T.areaOf(t.at) && q.at.includes(t.at))) && !missing(q, t).length;
function reward(t, n, g, stars) {
  T.note(`Quest reported: ${n}`, [g && `${G(g)} for the party`].filter(Boolean).join(', '));
  earn(t, g, n);
  if (stars) T.star(t, stars, n);
}
export const report = (id) => T.step((t) => {
  const q = t.quests.find((x) => x.id === id);
  t.quests = t.quests.filter((x) => x !== q);
  if (!q.own) (t.reported ??= {})[id] = t.day;
  reward(t, q.n, q.g, q.stars);
});
/** What the Regional Quests owe you: [{ kind, area, n, g, stars }] */
export function regional(t = T.trip()) {
  const sum = ([base, each, stars], n) => ({ g: base + each * n, stars });
  return Object.keys(T.book().areas).flatMap((n) => [
    ...(t.shallow[n] && !t.paid?.conquer?.[n] ? [{ kind: 'conquer', area: n, n: `Shallow Abyss of the ${T.area(n).n} conquered`, ...sum(towns().conquer, +n) }] : []),
    ...(T.kills(n, t) > (t.paid?.lord?.[n] || 0) ? [{ kind: 'lord', area: n, n: `Lord of the ${T.area(n).n} defeated`, ...sum(towns().lord, +n) }] : []),
  ]);
}
export const reportRegional = (kind, n) => T.step((t) => {
  const x = regional(t).find((y) => y.kind === kind && y.area === n);
  if (!x) return;
  const paid = ((t.paid ??= {})[kind] ??= {});
  paid[n] = (paid[n] || 0) + 1;
  reward(t, x.n, x.g, x.stars);
});
export const handIn = (id) => T.step((t) => { const x = towns().regional.find((y) => y.id === id); reward(t, x.n, x.g, x.stars); });
/** A Shallow Abyss is conquered: always 3★ (p. 98-105). */
export const conquer = (n) => T.step((t) => { t.shallow[n] = true; T.star(t, 3, `Shallow Abyss of the ${T.area(n).n} conquered`); });

// ---------- ★ and growing (p. 11) ----------
export const stars = () => T.trip().stars || 0;
export const setStars = (n) => T.step((t) => T.star(t, n, 'By hand'));
export const needed = () => Q.partyLevel() + 2;
/** What each character would get now: [{ c, stars, levels, fails, total }] */
export const growth = () => purses().map((c) => {
  const x = { c, stars: stars() * STAR_XP, levels: (c.won?.levels || 0) * P.XP_PER_MONSTER_LEVEL, fails: (c.fails || 0) * SW.XP_PER_FAIL };
  return { ...x, total: x.stars + x.levels + x.fails };
});
/** What a Fellow gets for the same ★ and monsters. They roll no checks, so there are no failures to pay out. */
export const fellowXp = () => stars() * STAR_XP + Math.max(0, ...purses().map((c) => c.won?.levels || 0)) * P.XP_PER_MONSTER_LEVEL;
/** Spend all ★. It closes the session on every sheet, so it can't be undone. */
export function grow() {
  const n = stars();
  if (n < needed()) return false;
  T.step((t) => {
    const x = fellowXp();
    for (const f of A.along()) if (A.earn(f, { what: `${n}★`, xp: x })) T.note(`${f.name}: ${x.toLocaleString('en-US')} XP for the character they were made from`);
    for (const c of purses()) {
      const r = P.endSession(c, { what: `${n}★`, goal: 'none', levels: c.won?.levels || 0, shards: c.won?.shards || 0, xp: n * STAR_XP });
      B.touch(c);
      T.note(`${c.name}: ${r.line.xp.toLocaleString('en-US')} XP and one ability growth`);
    }
    t.stars = 0;
    T.note(`${n}★ spent`);
  });
  T.forget();
  return true;
}

// ---------- the dead (p. 19, 24) ----------
export const dead = () => purses().filter((c) => c.build.now?.dead);
export function raise(t, c, days) {
  const scar = P.revive(c.build, days);
  c.tired = 0; c.awake = 0;
  (t.debt ??= {})[c.id] = (t.debt[c.id] || 0) + P.REVIVE_COST;
  B.touch(c);
  T.note(`${c.name} is brought back, and owes ${G(P.REVIVE_COST)}`, scar ? `Soulscars: rolled ${scar.dice.join(' + ')}, ${scar.text}` : '');
}
/** The survivors bring someone back to the Guild. */
export const revive = (id, days) => T.step((t) => raise(t, dead().find((c) => c.id === id), days));
/** Everyone died: they wake in the last city half of 1d days later. */
export const wiped = (at) => T.step((t) => {
  const die = rollDie(6);
  const days = Math.ceil(die / 2);
  T.note('The whole party died', `Rolled ${die}: ${days} day${days > 1 ? 's' : ''} later in ${T.placeName(at)}`);
  for (const c of dead()) raise(t, c, days);
  T.wake(t, at, days);
});
export const debtOf = (id) => T.trip().debt?.[id] || 0;
export const repay = (id) => {
  const c = purses().find((x) => x.id === id);
  const n = Math.min(debtOf(id), left(c));
  if (n) T.step((t) => settle(t, c, n));
  return n;
};

// ---------- relics (p. 133) ----------
export const setRelic = (name, on) => T.step((t) => {
  t.relics = (t.relics || []).filter((x) => x !== name);
  if (on) t.relics.push(name);
  T.note(`${on ? 'Relic found' : 'Relic crossed out'}: ${name}`, `${t.relics.length} of ${towns().relics.length}`);
});
