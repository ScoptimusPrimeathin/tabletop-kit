// =============================================================
// swline.js — travel and Fatigue for Daemon's Line (v0.8.35)
// -------------------------------------------------------------
// Keeps the clock, your place on the map, the Lords, food, light and
// each character's Fatigue, and rolls events and camping. No screen
// code here, and no book text: squares, tables and maps come from
// your private data file. The scenes themselves stay in the book.
//
//   Global   : state.sw.line = { cities, areas, squares, camp, maps, pages,
//                towns } (cities and towns: see swcity.js)
//     place  = 'A' to 'H' (a city) or '1.2' (area 1, square 2; '5.4a'
//              is a part of a square)
//     square = { p (page), n (name), to: [places], if: [[place, page]],
//              odd: [places] (in the text, not on the map), safe, slow, ev }
//     ev     = missing (nothing happens) | { one } (the area's table; `one`
//              happens on double 1s) | { fix } (always this event) |
//              { die, to, e } (this many dice, up to `to` = e) |
//              { own } (read the page) | { unsaid }; `until` ('area' or
//              'done') = can be over
//     event  = { n (name), p, if ('shallow' | 'lord'), do ('lord' |
//              'threat' | 'house'), times, plus, fight (id of a Combat Event) }
//     lord   = { at, n, id, level, stars, p, move, path, loop }
//              move = one entry per die: 0, 1 or -1 (along the path) or
//              [square, else]
//   Campaign : state.swPlay.line = { day, night, at, step: 'move' |
//                'lord' | 'event' | 'free' | 'end', met (the Lord is here),
//                fresh (on a new square), lit, food, light, dark (everyone
//                sees at night), known: { area }, lords: { area: { at, dead,
//                threat } }, shallow: { area: conquered }, over: { square },
//                house, lord, event, camp, plus, rested, bath,
//                fed (day with a meal from elsewhere), stars, seen:
//                { city }, city (the last one), kills: { area: Lords
//                defeated }, from (the place before this one), fought (how
//                the Combat Event of this half-day ended), guard (see
//                swswarm.js), hist } and what swcity.js adds
//                objective and pro (the Prologue), see swprologue.js
//              on a character: tired (Fatigue Level), awake (half-days
//                since the last rest)
//
// Page numbers are Daemon's Line.
// =============================================================

import { state, save, emit } from './state.js';
import { rollDie, uid } from './rng.js';
import { addLog } from './log.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as P from './swplay.js';
import * as Fate from './swfate.js';
import * as BAG from './swbag.js';
import * as A from './swalong.js';
import { on } from './swbooks.js';
import { gain, have, take } from './swabyss.js';
import { gameOn } from './games.js';

export const book = () => state.sw.line || null;
export const active = () => !!book() && on('line');
export const trip = () => state.swPlay?.line || null;

const UNDO = 12;           // steps you can take back
const CAMP_TARGET = 12;    // plus the area's number (p. 16)
const HOUSE = 2;           // an unoccupied house helps the Camping check
const MOST_DAYS = 11;      // the highest day modifier (p. 15)

/** Import the Daemon's Line part of a private data file. True when there was one. */
export function importLine(x) {
  if (!x?.squares || !x.areas || !x.cities || !x.camp?.length || !x.maps?.region) return false;
  state.sw.line = x;
  save('sw');
  return true;
}

// ---------- places ----------
export const areaOf = (at) => (at?.includes('.') ? at.split('.')[0] : '');
export const area = (n) => book().areas[n] || null;
export const square = (at) => book().squares[at] || null;
export const placeName = (at) => (areaOf(at) ? `${area(areaOf(at)).n} ${at.split('.')[1]}` : book().cities[at]?.n || at);
export const placePage = (at) => square(at)?.p || book().cities[at]?.p;
/** Name of the city or area you are in, while you travel. For place cards: only ever where you are now, never a place ahead. */
export const whereNow = () => {
  const t = gameOn('swordworld') && active() ? trip() : null;
  return !t || t.sea || t.pro || !known(t.at) ? '' : areaOf(t.at) ? area(areaOf(t.at)).n : placeName(t.at);
};
/** Is this place in the data? A newer or older file could lack one. */
export const known = (at) => !!(square(at) || book().cities[at]);

/** Where you can go: { at, p (needs something, see that page), odd, far (takes the rest of the half-day) }. */
export function ways(t = trip()) {
  const from = areaOf(t.at);
  const to = (at, more = {}) => ({ at, far: !from || areaOf(at) !== from, ...more });
  if (!from) return Object.entries(book().squares).filter(([, s]) => s.to.includes(t.at)).map(([at]) => to(at));
  const s = square(t.at);
  return [...s.to.map((at) => to(at)), ...(s.if || []).map(([at, p]) => to(at, { p })), ...(s.odd || []).map((at) => to(at, { odd: true }))];
}

// ---------- the clock ----------
export const dayMod = (day) => Math.min(MOST_DAYS, Math.floor(day / 7));
export const when = (t = trip()) => `Day ${t.day}, ${t.night ? 'night' : 'daytime'}`;
/** Without light nobody can move or do anything but rest (p. 14). */
export const blind = (t = trip()) => t.night && !t.lit && !t.dark;

/** pro: begin with the Prologue instead, see swprologue.js. */
export function start(at = 'A', pro = null) {
  SW.play().line = { day: 1, night: false, at, step: 'move', food: 0, light: 0, known: {}, lords: {}, shallow: {}, over: {}, seen: { [at]: true }, stars: 0, ...(pro ? { pro } : {}), hist: [] };
  arrive(trip());
  for (const c of travelers()) { c.tired ??= 0; c.awake = 0; }
  note(pro ? 'Daemon\'s Line: the Prologue begins' : `Daemon's Line: travel begins in ${placeName(at)}`);
  done();
}
export function stop() { delete state.swPlay.line; save('swPlay'); emit(); }

export const travelers = () => SW.party().filter((c) => !c.build?.now?.dead);
const built = (c) => !!(c.build?.done && B.book());
const sleeps = (c) => !built(c) || P.canSleep(c.build);

// ---------- Fatigue (p. 17) ----------
export const TOP = 5;
export const tired = (c) => c.tired || 0;
export const FATIGUE = ['No effect', 'No effect', '−1 to checks', '−2 to checks', 'Unconscious at 0 HP, −2 to Death Checks', 'Dead'];

/** Change someone's Fatigue. At 4 they fall to 0 HP, at 5 they die. */
export function tire(c, n, why = '', quiet = false) {
  const was = tired(c);
  c.tired = Math.max(0, Math.min(TOP, was + n));
  if (c.tired === was) return;
  if (built(c) && c.tired > was) {
    const now = P.now(c.build);
    if (c.tired >= 4 && was < 4) { now.hurt = Math.max(now.hurt || 0, P.vitals(c.build).maxHp); now.out = true; }
    if (c.tired >= TOP) now.dead = true;
  }
  if (!quiet) note(`${c.name}: Fatigue ${was} to ${c.tired}`, [why, FATIGUE[c.tired]].filter(Boolean).join('. '));
  touch(c);
}

/** Sleep. 6 hours also take away one level of Fatigue. */
function rest(c, hours) {
  if (hours) {
    c.awake = 0;
    if (built(c) && sleeps(c)) P.sleep(c.build, hours);
  }
  touch(c);
}
function restWell(c) { rest(c, 6); if (sleeps(c)) tire(c, -1, 'Rested'); }
const touch = (c) => { if (c.build) B.touch(c); else save('swPlay'); };

// ---------- taking a step back ----------
const PARTS = ['tired', 'awake', 'fails'];
/** Points left in Mako Stones and Charge Crystals, which a new day fills up: [[uid, points]] */
const charges = (c) => (c.build?.gear || []).filter((g) => g.left != null).map((g) => [g.uid, g.left]);
/** Run one step, so that it can be undone as a whole. */
export function step(fn) {
  const t = trip();
  const { hist, ...before } = t;
  posts = []; spent = null; gifts = [];
  hist.push(structuredClone({ t: before, pcs: SW.play().pcs.map((c) => ({ id: c.id, now: c.build?.now, scars: c.build?.scars, fairy: c.build?.fairy, left: charges(c), ...Object.fromEntries(PARTS.map((k) => [k, c[k]])) })), log: state.log.at(-1)?.id, ...(A.along().length ? { fellows: A.snap() } : {}) }));
  if (hist.length > UNDO) hist.shift();
  const out = fn(t);
  if (posts.length && hist.length) hist.at(-1).posts = posts;
  if (spent && hist.length) hist.at(-1).spent = spent;
  if (gifts.length && hist.length) hist.at(-1).gifts = gifts;
  done();
  return out;
}
let posts = []; // money lines the running step wrote: [character id, line id]
let spent = null; // what it took out of the party purse
let gifts = []; // things it handed out: [item id, how many, uid of a thing of its own]
/** Give a character something found. pick: the ability a ring raises. */
export function giveOwn(c, id, pick) { const g = { uid: uid(), id, qty: 1, found: true, paid: 0, ...(pick ? { pick } : {}) }; c.build.gear.push(g); gifts.push([id, 1, g.uid]); touch(c); }
/** Something counted, such as Abyss Shards: into the party bag, or with the first character. */
export function giveParty(id, n) {
  const c = BAG.isOn() ? null : BAG.people()[0];
  if (!BAG.isOn() && !c) return;
  if (c) { gain(c.build, id, n); touch(c); } else BAG.add({ id, qty: n });
  gifts.push([id, n]);
}
/** Undo a gift, wherever it is by now. */
function takeGift([id, n, own]) {
  const all = SW.play().pcs.filter((c) => c.build);
  if (own) { BAG.lose(own); for (const c of all) if (c.build.gear.some((g) => g.uid === own)) { c.build.gear = c.build.gear.filter((g) => g.uid !== own); touch(c); } return; }
  let left = n - BAG.takeOut(id, n);
  for (const c of all) { const k = Math.min(left, have(c.build, id)); if (k) { take(c.build, id, k); touch(c); left -= k; } }
}
export function fromPurse(n, what) { if (n) spent = BAG.spend(n, what); }
/** Money a character gains or pays in a step, as a line in their ledger. */
export function post(c, what, g) { if (g) posts.push([c.id, P.post(c.build, { what, g }).id]); touch(c); }
/** What just happened can't be taken back, and neither can anything before it. */
export function forget() { trip().hist.length = 0; done(); }
export const canUndo = () => !!trip()?.hist.length;
export function undo() {
  const { hist } = trip();
  const last = hist.pop();
  if (!last) return;
  const newDay = last.t.day !== trip().day;
  SW.play().line = { ...last.t, hist };
  for (const p of last.pcs) {
    const c = SW.play().pcs.find((x) => x.id === p.id);
    if (!c) continue;
    for (const k of PARTS) if (p[k] === undefined) delete c[k]; else c[k] = p[k];
    if (c.build) { if (p.now) c.build.now = p.now; else delete c.build.now; if (p.scars) c.build.scars = p.scars; else delete c.build.scars; if (newDay && p.fairy) c.build.fairy = p.fairy; for (const [id, n] of p.left || []) { const g = c.build.gear.find((x) => x.uid === id); if (g) g.left = n; } }
    touch(c);
  }
  A.putBack(last.fellows);
  if (last.spent) BAG.refund(last.spent);
  for (const g of last.gifts || []) takeGift(g);
  for (const [pc, id] of last.posts || []) { const c = SW.play().pcs.find((x) => x.id === pc); if (c?.build) { P.unpost(c.build, id); touch(c); } }
  // The lines this step wrote go too, unless Obsidian already has them.
  const from = state.log.findIndex((e) => e.id === last.log);
  if (from >= 0 || last.log === undefined) state.log = state.log.filter((e, i) => i <= from || !e.line || e.sent);
  save('log');
  done();
}
const done = () => { save('swPlay'); emit(); };
let hush = false; // while a train passes over several days
export function note(title, body = '') { if (!hush) addLog('track', title, body).line = true; }

// ---------- a new half-day ----------
/** Everything that only counts for one half-day. */
function clear(t) { for (const k of ['met', 'fresh', 'house', 'lord', 'event', 'camp', 'plus', 'fought', 'rested', 'bath', 'stay', 'asked', 'prayed']) delete t[k]; }

/** Time passes: the meal at the end of the night, then what a new half-day brings (p. 14-17). */
function lapse(t) {
  const people = travelers();
  const restedNow = t.rested || {};
  let hungry = [];
  if (t.night && t.fed !== t.day) {
    const eaten = Math.min(t.food, people.length);
    t.food -= eaten;
    hungry = people.slice(eaten);
    if (eaten) note(`${eaten} preserved food eaten, ${t.food} left`);
  }
  clear(t);
  t.night = !t.night;
  if (!t.night) t.day++;
  t.step = 'move';
  t.lit = false;
  note(when(t));
  for (const c of people) {
    if (built(c)) {
      if (!t.night) P.newDay(c.build);
      const own = sleeps(c) ? null : P.extraRests(c.build)[t.night ? 1 : 0]; // Meria recover by themselves
      if (own) P.extraRest(c.build, own.name);
    }
    c.awake = restedNow[c.id] ? 0 : (c.awake || 0) + 1;
    if (hungry.includes(c)) tire(c, 1, 'Nothing to eat yesterday');
    if (!sleeps(c)) { c.awake = 0; if (!t.night && tired(c)) tire(c, -1, 'A new day'); } else if (c.awake >= 2) tire(c, 1, 'No rest for 24 hours');
    touch(c);
  }
  for (const n of A.along()) { // the same for Fellows, who only have MP
    if (!t.night) A.newDay(n);
    const own = A.sleeps(n) ? null : A.ownRests(n)[t.night ? 1 : 0];
    if (own) A.ownRest(n, own.name);
  }
  if (t.night && !t.dark && t.light > 0) light(t);
  t.met = here(t);
}
function light(t) { t.light--; t.lit = true; note(`Light for the night, ${t.light} left`); }
export const lightUp = () => step((t) => { if (t.light > 0) light(t); else { t.lit = true; note('Light for the night'); } });

// ---------- moving (p. 14-15) ----------
/** After a change of place: note the area, and forget what only lasted in the one before. */
function arrive(t, from = '') {
  const now = areaOf(t.at);
  if (now !== areaOf(from)) for (const [k, v] of Object.entries(t.over)) if (v === 'area' && areaOf(k) !== now) delete t.over[k];
  delete t.sea;
  if (!from) delete t.from; else if (from !== t.at) t.from = from; // where an escape leads back to
  if (now) t.known[now] = true;
  else if (book().cities[t.at]) { t.city = t.at; firstVisit(t); }
}
const reward = (at) => book().cities[at]?.star || 0;
/** Stars wait here because of the first visit: the trip began before the app counted them, or you were put here by hand. */
export const unclaimed = (t = trip()) => (!areaOf(t.at) && !t.seen?.[t.at] ? reward(t.at) : 0);
export function firstVisit(t) {
  const n = unclaimed(t);
  (t.seen ??= { A: true })[t.at] = true;
  if (n) star(t, n, `First visit to ${placeName(t.at)}`);
}
export function star(t, n, why) {
  t.stars = Math.max(0, (t.stars || 0) + n);
  note(`${why}: ${n}★`, `${t.stars}★ in all`);
}
/** How often the Lord of an area was defeated. */
export const kills = (n, t = trip()) => t.kills?.[n] ?? (t.lords[n]?.threat ? 1 : 0) + (t.lords[n]?.dead ? 1 : 0);
/**
 * Days on a train or a ropeway. Everyone sleeps and eats on board, and
 * you arrive at the same time of day.
 */
export function ride(t, to, days) {
  const { at } = t;
  hush = true;
  try { for (let i = 0; i < days * 2; i++) { t.fed = t.day; pass(t); } } finally { hush = false; }
  t.at = to; t.met = false; t.fresh = true; t.step = 'move';
  arrive(t, at);
}
/** Everyone died and wakes in a city at noon, `days` later. */
export function wake(t, at, days) {
  clear(t);
  Object.assign(t, { at, day: t.day + days, night: false, step: 'move', lit: false, met: false });
  for (const c of SW.party()) { c.tired = 0; c.awake = 0; touch(c); }
  arrive(t, '');
}

/** Go to a neighboring place. Another area or a city takes the rest of the half-day. */
export function go(way) {
  step((t) => {
    const from = t.at;
    note(`${placeName(from)} to ${placeName(way.at)}`);
    if (way.far) lapse(t);
    t.at = way.at; t.fresh = true; t.met = false;
    arrive(t, from);
    if (areaOf(t.at)) lordTurn(t); else t.step = 'move';
  });
}
/** Stay where you are. A Lord on the same square attacks again before it moves. */
export const stay = () => step((t) => {
  t.fresh = false;
  if (here(t)) { t.met = true; t.stay = true; t.step = 'lord'; } else lordTurn(t);
});
/** Move by other means, or put yourself somewhere. how: 'move' | 'time' (it takes the rest of the half-day) | 'fix' (only correct it) */
export function jump(at, how) {
  if (how !== 'fix') { go({ at, far: how === 'time' }); return; }
  step((t) => {
    const from = t.at;
    t.at = at; t.met = false; delete t.event; delete t.camp; delete t.house;
    arrive(t, from);
    note(`Now in ${placeName(at)}`);
  });
}

// ---------- the Lord (p. 14-15) ----------
export function lordOf(n, t = trip()) {
  const a = area(n);
  const l = t.lords[n] || {};
  const of = l.threat ? { ...a.lord, ...a.threat } : a.lord;
  return { ...of, at: l.at || of.at, dead: !!l.dead, threat: !!l.threat };
}
const setLord = (t, n, more) => { t.lords[n] = { ...t.lords[n], ...more }; };
const sameSquare = (l, at) => !l.dead && at.split('.')[1].replace(/[ab]$/, '') === l.at;
export const here = (t = trip()) => !!areaOf(t.at) && sameSquare(lordOf(areaOf(t.at), t), t.at);

/** Where one roll takes the Lord. */
export function lordTo(l, die) {
  const m = l.move[die - 1];
  if (!m) return l.at;
  if (Array.isArray(m)) return l.at === m[0] ? m[1] : m[0];
  // Along the path, which is a loop from `loop` on. Nothing leads back to what comes before the loop.
  const loop = l.loop || 0;
  const i = l.path.indexOf(l.at);
  if (m > 0) return l.path[i + 1] ?? l.path[loop];
  return i === loop ? l.path.at(-1) : l.path[i - 1] ?? l.at;
}
/** The Lord moves once. Returns true when it meets the party. */
function lordMove(t) {
  const n = areaOf(t.at);
  const l = lordOf(n, t);
  const die = rollDie(6);
  const to = lordTo(l, die);
  setLord(t, n, { at: to });
  t.lord = { die, from: l.at, to };
  note(`Lord of the ${area(n).n}: rolled ${die}, ${to === l.at ? `stays in ${area(n).n} ${to}` : `moves to ${area(n).n} ${to}`}`);
  t.met = here(t);
  return t.met;
}
function lordTurn(t) {
  t.step = 'event';
  if (lordOf(areaOf(t.at), t).dead) return;
  lordMove(t);
}
/** The fight with the Lord is over. how: 'won' | 'away' */
export const lordDone = (how) => step((t) => {
  const n = areaOf(t.at);
  const l = lordOf(n, t);
  t.met = false; delete t.plus;
  if (how === 'won') { (t.kills ??= {})[n] = kills(n, t) + 1; setLord(t, n, { dead: true }); }
  note(how === 'won' ? `The Lord of the ${area(n).n} is defeated` : `Got away from the Lord of the ${area(n).n}`, how === 'won' ? l.n : '');
  if (how === 'won') star(t, l.stars, l.n);
  if (t.step === 'lord') { delete t.stay; lordTurn(t); }
});

// ---------- after a fight (p. 23) ----------
/** Back to the place before this one. Into another area or a city it takes the rest of the half-day. */
function goBack(t, lord = false) {
  const { at, from } = t;
  t.met = false; delete t.plus; delete t.stay; delete t.event;
  if (!from || from === at || !known(from)) { if (t.step === 'lord') t.step = 'free'; return; }
  if (areaOf(from) !== areaOf(at)) lapse(t); else if (areaOf(from)) t.step = 'free';
  t.at = from; t.fresh = false;
  arrive(t, at);
  t.met = !lord && here(t);
  note(`Back in ${placeName(from)}`);
}
/** Got away from the Lord. */
export const lordFled = () => step((t) => { note(`Got away from the Lord of the ${area(areaOf(t.at)).n}`); goBack(t, true); });
/**
 * A fight that began on the Travel screen is over. line: see swfight.js,
 * over: { how, star }, away: 'escape' | the action that got everyone out.
 */
export function fought(line, over, away) {
  if (!trip() || !over) return;
  if (line.lord && over.how === 'won') { lordDone('won'); return; }
  if (line.lord && over.how === 'fled') { lordFled(); return; }
  if (line.lord) return;
  step((t) => {
    if (line.event) t.fought = over.how;
    if (over.how === 'won' && over.star) star(t, over.star, line.name || 'Combat Event');
    if (over.how === 'won' && line.event && areaOf(t.at) && square(t.at).ev?.until && square(t.at).ev?.fix) t.over[t.at] = square(t.at).ev.until === 'area' ? 'area' : 'done';
    if (over.how === 'fled' && (!away || away === 'escape') && areaOf(t.at)) goBack(t);
  });
}

// ---------- events (p. 15-16) ----------
/** Why an event can't happen, or ''. */
export function blocked(e, t = trip()) {
  const n = areaOf(t.at);
  if (e.if === 'shallow' && t.shallow[n]) return 'The Shallow Abyss of this area is conquered, so this does not happen.';
  if ((e.if === 'lord' || e.do === 'lord') && lordOf(n, t).dead) return 'The Lord of this area is defeated, so this does not happen.';
  return '';
}
/** What kind of event phase this is: 'none' | 'stayed' | 'over' | 'own' | 'unsaid' | 'roll' */
export function phase(t = trip()) {
  const { ev } = square(t.at);
  if (!ev) return 'none';
  if (!t.fresh && !ev.every) return 'stayed';
  if (t.over[t.at]) return 'over';
  return ev.own && !ev.die ? 'own' : ev.unsaid ? 'unsaid' : 'roll';
}

/** Do what an event does to the Lord or the camp, and remember it. */
function happen(t, e, dice, total) {
  const n = areaOf(t.at);
  const why = blocked(e, t);
  const out = { n: e.n, p: e.p, dice, total, ...(why ? { why } : e.fight ? { fight: e.fight } : {}) };
  note(`Event: ${e.n}`, [`${when(t)}, ${placeName(t.at)}`, dice.length ? `Rolled ${dice.join(' + ')}${total > dice.reduce((a, x) => a + x, 0) ? ` + ${dayMod(t.day)} = ${total}` : ''}` : '', e.p ? `p. ${e.p}` : '', why].filter(Boolean).join('\n'));
  t.event = out;
  if (why) return;
  if (e.do === 'house') t.house = true;
  if (e.do === 'lord') {
    for (let i = 0; i < e.times && !t.met; i++) { lordMove(t); (out.moves ??= []).push(t.lord); }
    if (t.met) t.plus = e.plus;
  }
  if (e.do === 'threat') {
    const l = lordOf(n, t);
    if (l.threat && !l.dead) out.why = 'It is already here, so nothing happens.';
    else { t.lords[n] = { at: area(n).threat.at, threat: true, dead: false }; t.met = here(t); note(`A new Lord of the ${area(n).n}`); }
  }
}
/** Roll on the area's table; double 1s can have an event of their own. */
function areaEvent(t, one) {
  const dice = [rollDie(6), rollDie(6)];
  const total = dice[0] + dice[1] + dayMod(t.day);
  const e = one && dice[0] + dice[1] === 2 ? one : area(areaOf(t.at)).table.find(([to]) => total <= to)[1];
  happen(t, e, dice, total);
}
export const rollEvent = () => step((t) => {
  const ev = square(t.at).ev || {};
  if (ev.fix) happen(t, ev.fix, [], 0);
  else if (ev.die) {
    const dice = Array.from({ length: ev.die }, () => rollDie(6));
    const total = dice.reduce((a, x) => a + x, 0);
    if (total <= ev.to) happen(t, ev.e, dice, total);
    else { t.event = { dice, total, none: true }; note('Event: nothing happens', `Rolled ${total}`); }
  } else areaEvent(t, ev.one);
  t.step = 'free';
});
export const skipEvent = () => step((t) => { t.step = 'free'; });
/** The square's own event won't come back: for good, or until you leave the area. */
export const setOver = (value) => step((t) => { if (value) t.over[t.at] = square(t.at).ev?.until === 'area' ? 'area' : 'done'; else delete t.over[t.at]; });

// ---------- free activities and rest (p. 16, 121) ----------
export const explore = () => step((t) => { t.step = 'end'; note(`${placeName(t.at)}: explored`); });

const slept = (t, c, hours) => { (t.rested ??= {})[c.id] = hours; };
/** A safe bed. `meal`: food comes with it. */
export const safeRest = (meal) => step((t) => bed(t, meal));
export function bed(t, meal) {
  for (const c of travelers()) { restWell(c); slept(t, c, 6); }
  A.sleepAll(6);
  if (meal) t.fed = t.day;
  t.step = 'end';
  note(`${placeName(t.at)}: a safe rest`);
}
/** A bath takes away a level of Fatigue (or `n`), once in each half-day (p. 17). */
export function bathe(t, n = 1) { t.bath = true; for (const c of travelers()) tire(c, -n, 'A bath'); }

export const campRow = (t = trip()) => (t.camp ? book().camp[t.camp.row] : null);
export const cold = (t = trip()) => !!area(areaOf(t.at))?.cold;
export const makeCamp = () => step((t) => {
  const dice = [rollDie(6), rollDie(6)];
  const row = book().camp.findIndex((r) => dice[0] + dice[1] <= r.to);
  const r = book().camp[row];
  t.camp = { dice, row };
  const name = r.cold && cold(t) ? r.cold : r.n;
  note(`Camp: ${name}`, `Rolled ${dice.join(' + ')}\np. ${r.p}`);
  if (r.do === 'area') areaEvent(t, null);
  if (r.do === 'none') t.step = 'end';
});
/** Nobody gets to rest. */
export const noCamp = () => step((t) => { t.step = 'end'; t.camp.over = true; note('No rest'); });
/** The night is quiet after all. */
export const campWell = () => step((t) => { campAll(t, () => 6); });

/**
 * Everyone rolls to rest: Fortitude against 12 + the area's number, or
 * Willpower against bad dreams. how: { tent: 'tent' | 'strong' | 'in' | '',
 * suits: { character id: wears a Snowsuit } }
 */
export const campCheck = (how = {}) => rollCamp(how, {});
/** old: { dice, bonus, die } of the check before, when one roll is turned over. */
const rollCamp = (how, old) => {
  const used = { how, dice: {}, bonus: old.bonus || {}, die: old.die };
  step((t) => {
    for (const id of Object.keys(used.bonus)) {
      const c = SW.play().pcs.find((y) => y.id === id);
      Fate.setUsed(c);
      note(`${c.name} uses Change Fate`, `[${old.dice[id].join(', ')}] after turning the camping roll over`);
    }
    const r = campRow(t);
    const blizzard = r.storm && cold(t);
    if (blizzard) for (const c of travelers()) if (!how.suits?.[c.id]) tire(c, 1, 'No Snowsuit in the blizzard');
    const target = CAMP_TARGET + +areaOf(t.at);
    const mod = (r.mod || 0) + (t.house ? HOUSE : 0);
    campAll(t, (c) => {
      const sv = built(c) ? B.derive(c.build).stats[r.do === 'will' ? 'will' : 'fort'].value : 0;
      const x = SW.rollCheck(c, { sv, mod: (r.do === 'will' ? 0 : mod) + (used.bonus[c.id] || 0), target, dice: old.dice?.[c.id] });
      used.dice[c.id] = x.dice;
      const hours = x.success ? 6 : x.auto === 'failure' ? 0 : 3;
      (t.camp.rolls ??= []).push({ pc: c.id, sum: sv + (r.do === 'will' ? 0 : mod) + (x.tired || 0), who: c.name, value: x.value, target, hours, dice: x.dice, typed: !built(c) });
      if (hours < 6 && r.do !== 'will') tire(c, 1, 'A bad night');
      return hours;
    }, r.do === 'will');
    if (blizzard && (how.tent === 'tent' || how.tent === 'strong')) {
      const die = used.die ??= rollDie(6);
      t.camp.tent = { die, gone: die <= (how.tent === 'strong' ? 1 : 3) };
      note(`The tent: rolled ${die}, ${t.camp.tent.gone ? 'destroyed' : 'it holds'}`);
    }
  });
  lastCamp = { ...used, at: trip().hist.at(-1) };
};
let lastCamp = null; // the dice of the last camping check, only until the next step
/** Who could still turn over a bad camping roll: [{ pc, name, what, from, to, was, then }] */
export function campFates() {
  const t = trip();
  if (!t?.camp?.rolls || lastCamp?.at !== t.hist.at(-1)) return [];
  const sleep = (h) => (h ? `${h} hours of sleep` : 'no sleep');
  return t.camp.rolls.flatMap((x) => {
    const c = SW.play().pcs.find((y) => y.id === x.pc);
    if (x.hours === 6 || !c || !Fate.ready(c)) return [];
    const to = Fate.flip(x.dice);
    const y = SW.judge(to, { sv: x.sum + Fate.bonus(c), target: x.target });
    const hours = y.success ? 6 : y.auto === 'failure' ? 0 : 3;
    return hours > x.hours ? [{ pc: c.id, name: c.name, what: 'camping check', from: x.dice, to, was: `${x.value}, ${sleep(x.hours)}`, then: `${y.value}, ${sleep(hours)}` }] : [];
  });
}
/** Take the check back and do it again with one roll turned over; every other die stays. */
export function campFate({ pc, to }) {
  const { how, dice, bonus, die } = lastCamp;
  undo();
  rollCamp(how, { dice: { ...dice, [pc]: to }, bonus: { ...bonus, [pc]: Fate.bonus(SW.play().pcs.find((c) => c.id === pc)) }, die });
}
function campAll(t, hoursFor, dream = false) {
  let most = 0;
  for (const c of travelers()) {
    const hours = hoursFor(c);
    most = Math.max(most, hours);
    if (hours === 6) restWell(c); else rest(c, hours);
    // One level is all a bad night costs (p. 121), so it also restarts the 24 hours.
    if (hours || !dream) slept(t, c, hours);
  }
  A.sleepAll(most); // no check for Fellows: as long as whoever slept best
  t.camp.over = true;
  t.step = 'end';
  note(`${placeName(t.at)}: camp`, (t.camp.rolls || []).map((x) => `${x.who}: ${x.value} against ${x.target}, ${x.hours ? `${x.hours} hours of sleep` : 'no sleep'}`).join('\n'));
}
/** End the half-day. */
export const endPeriod = () => step((t) => lapse(t));
/** Half a day goes by on board: no light needed, and at night everyone sleeps. */
export function pass(t) {
  const { dark } = t;
  t.dark = true;
  if (t.night) { for (const c of travelers()) { restWell(c); slept(t, c, 6); } A.sleepAll(6); }
  lapse(t);
  if (dark) t.dark = dark; else delete t.dark;
}
export function reach(t, to) { const from = t.at; t.at = to; t.fresh = true; t.step = 'move'; arrive(t, from); note(`Arrived in ${placeName(to)}`); }

// ---------- by hand ----------
export function setSupply(key, n) { trip()[key] = Math.max(0, n); done(); }
export function setDark(value) { trip().dark = value; done(); }
export function change(fn) { step(fn); }
/** Everything from the "Change by hand" sheet. marks: [[area, { known, dead, shallow, at }]] */
export function setAll(t, { at, day, night, next, marks }) {
  const from = t.at;
  if (at !== from || day !== t.day || night !== t.night) { clear(t); t.fresh = true; }
  Object.assign(t, { at, day, night, step: areaOf(at) || next === 'end' ? next : 'move' });
  for (const [n, m] of marks) {
    if (m.known) t.known[n] = true; else delete t.known[n];
    if (m.shallow) t.shallow[n] = true; else delete t.shallow[n];
    const l = lordOf(n, t);
    if (l.dead !== m.dead) (t.kills ??= {})[n] = Math.max(0, kills(n, t) + (m.dead ? 1 : -1));
    if (l.dead !== m.dead || l.at !== m.at) setLord(t, n, { dead: m.dead, at: m.at });
  }
  arrive(t, from);
  if (!here(t)) t.met = false;
  note(`Changed by hand: ${when(t)}, ${placeName(at)}`);
}
export const changeTired = (c, n) => { if (trip()) step(() => tire(c, n, 'By hand')); else { tire(c, n, 'By hand'); done(); } };
