// =============================================================
// swarena.js — the Arena (v0.8.80, characters and battlefields v0.8.81)
// -------------------------------------------------------------
// Battle Mastery p. 178–192, to play without a GM: an event in town,
// opponents from the tables, a battlefield, a fight, and Glory Points.
// The tables are in your private file (sw.extras.arena). No screen code
// here: views/swarena.js, and swfight.js for the fight itself.
//
//   Campaign : state.swPlay.arena = { on, own (true = the enemies don't follow
//                the book's 1d table), now: the match you are in }
//     now      = { id, pcs: [ids], al, ev: id of the event, dice, ready (the event
//                has been dealt with), notes: [what it did], gift (a Mako Stone nobody
//                has taken yet), pair (two bosses to choose from), foes: [{ cls, id, boss, n }],
//                field, fieldDie, how: 'won' | 'lost' | 'refrained', points (Excitement
//                Points), pay: { pc id: { g, xp, glory, dis, growth, done } }, free: [who took
//                a free item: "pc id:item id"], npc, stage, yes (one of the recurring
//                characters, which of the three scenes, and your answer), ally (their help was
//                asked for), round: 2 (the second fight in a row), next (it is being offered or
//                waiting), extra (you asked for that one), polish: { pc id: [items] } }
//     npc      = { id: scenes finished }, for the whole party
//     pcs[].arena = { glory, dis (Dishonor Points), n (matches fought), items: { id: how many },
//                keep: [trophies and rooms] }, on the character, so a copy has it too
//     a borrowed weapon is in the character's gear with `lent`, until the match is over
//     fight.arena = { al, ev, field, guide, e (what the event and a character change), water: { full, open,
//                next }, fever (Excitement Points), secrets (counted), aim (whom the ally attacks),
//                imps: { pc id: [borrowed implements] }, boom: { pc id: how many blew up }, used: { pc id: { item: n } }, dis: { pc id: n } }:
//                counted when the fight is closed, so that Undo works
//   Global   : nothing but the tables
//
// The rules leave some things open; DESIGN.md (v0.8.80) says how they are read here.
// =============================================================

import { state, save, emit } from './state.js';
import { uid, rollDie, pick } from './rng.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as P from './swplay.js';
import * as M from './swmonsters.js';
import * as F from './swfight.js';
import * as Books from './swbooks.js';
import * as C from './swcond.js';
import * as Forms from './swforms.js';
import { partyLevel } from './swswarm.js';

export const data = () => state.sw.extras?.arena || null;
export const BOOKS = ['battle', 'lore'];
const mine = () => (SW.play().arena ??= {});
const store = () => { save('swPlay'); emit(); };

// ---------- the switch ----------
export const on = () => !!state.swPlay?.arena?.on;
export const booksOn = () => BOOKS.every((id) => Books.on(id));
export const match = () => state.swPlay?.arena?.now || null;
/** Shown at all? A match you are in stays, whatever is switched off. */
export const available = () => !!data() && ((on() && booksOn()) || !!match());
/** On also switches on the two books it takes its rules and monsters from. */
export function setOn(value) {
  if (value) { BOOKS.filter((id) => !Books.on(id)).forEach((id) => Books.setBook(id, true)); mine().on = true; } else delete mine().on;
  store();
}
/** Do the enemies follow the book's 1d table? (p. 182) */
export const guideOn = () => !state.swPlay?.arena?.own;
export function setGuide(value) { if (value) delete mine().own; else mine().own = true; if (F.fight()?.arena) F.fight().arena.guide = value; store(); }

// ---------- one character ----------
const EMPTY = { glory: 0, dis: 0, n: 0, items: {}, keep: [] };
export const of = (c) => ({ ...EMPTY, ...(c.arena || {}) });
const rec = (c) => (c.arena ??= structuredClone(EMPTY));
const pcById = (id) => SW.play().pcs.find((c) => c.id === id);
export const people = (m = match()) => (m?.pcs || []).map(pcById).filter((c) => c?.build);
export const itemById = (id) => data()?.items.find((x) => x.id === id);
export const rankOf = (c) => { const { keep } = of(c); return data().ranks.filter((r) => !r.id || keep.includes(r.id)).at(-1); };
export const nextRank = (c) => data().ranks[data().ranks.indexOf(rankOf(c)) + 1] || null;
export const STUCK = 50;   // no backing out from here on
export const BANNED = 100;
export const banned = (c) => of(c).dis >= BANNED && !of(c).keep.includes('trophies');

/** Everything Glory Points buy: trophies first. { …, trophy } */
export const wares = () => [...data().ranks.filter((r) => r.id).map((r, i, all) => ({ ...r, trophy: true, keep: true, before: all[i - 1]?.id })), ...data().items];
const nameOf = (id) => { const r = data().ranks.find((x) => x.id === id); return r ? `the ${r.name} trophy` : itemById(id)?.name || id; };
/** Why this one can't be bought now ('' = it can). */
export function buyBlock(c, x) {
  const a = of(c);
  if (x.keep && a.keep.includes(x.id)) return 'Already yours';
  if (a.dis) return 'Not with Dishonor Points';
  const miss = [x.before, ...(x.needs || [])].filter((id) => id && !a.keep.includes(id));
  if (miss.length) return `Needs ${miss.map(nameOf).join(' and ')}`;
  if (x.lvl && B.adventurerLevel(c.build) < x.lvl) return `Needs adventurer level ${x.lvl}`;
  if (x.max && (a.items[x.id] || 0) >= x.max) return `No more than ${x.max} at a time`;
  return a.glory < x.cost ? `${x.cost - a.glory} more needed` : '';
}
export function buy(c, id) {
  const x = wares().find((y) => y.id === id);
  if (!x || buyBlock(c, x)) return null;
  const a = rec(c);
  a.glory -= x.cost;
  if (x.keep) a.keep.push(x.id); else a.items[x.id] = (a.items[x.id] || 0) + 1;
  store();
  return x;
}
/** One is used up, sold on or handed over. */
export function useUp(c, id, n = 1) { const a = rec(c); a.items[id] = Math.max(0, (a.items[id] || 0) - n); if (!a.items[id]) delete a.items[id]; store(); }
/** Glory Points take Dishonor Points away, one for one. Returns how many. */
export function clean(c) { const a = rec(c); const n = Math.min(a.glory, a.dis); a.glory -= n; a.dis -= n; store(); return n; }
/** Correct the numbers by hand. */
export function setPoints(c, o) { const a = rec(c); for (const k of ['glory', 'dis', 'n']) if (o[k] != null) a[k] = Math.max(0, Math.floor(o[k]) || 0); store(); }

// ---------- a new match ----------
/** Why these can't enter ('' = they can). */
export function enterBlock(list) {
  if (!list.length) return 'Choose who takes part';
  if (list.length > F.MAX_SIDE) return `Up to ${F.MAX_SIDE} can take part`;
  const out = list.filter(banned);
  return out.length ? `${out.map((c) => c.name).join(' and ')} ${out.length > 1 ? 'are' : 'is'} banned, with ${BANNED} or more Dishonor Points` : '';
}
export function enter(list) { mine().now = { id: uid(), pcs: list.map((c) => c.id), al: partyLevel(list), notes: [], free: [] }; rollEvent(); }
export function leave() { giveBack(); delete mine().now; store(); }
export const eventOf = (m = match()) => data()?.events.find((e) => e.r === m?.ev) || null;
export const fieldOf = (m = match()) => data()?.fields.find((f) => f.id === m?.field) || null;

function rollEvent() {
  const m = match(); m.dice = [rollDie(6), rollDie(6)]; m.ev = m.dice.join('-');
  delete m.npc; delete m.stage; delete m.yes;
  const { npc } = eventOf(m);
  if (npc && npc !== 'any') meet(npc);
  store();
}

// ---------- the four recurring characters (p. 185–188) ----------
export const npcs = () => data()?.npcs || [];
export const npcById = (id) => npcs().find((x) => x.id === id) || null;
/** How many of someone's three scenes are finished. */
export const progress = (id) => state.swPlay?.arena?.npc?.[id] || 0;
export const friend = (id) => (progress(id) >= 3 && npcById(id)?.bonus) || null;
export const open = () => npcs().filter((x) => progress(x.id) < x.scenes.length);
function meet(id) { const m = match(); if (npcById(id) && progress(id) < 3) { m.npc = id; m.stage = progress(id); if (!sceneOf(m).ask) m.yes = true; } }
/** An event that lets you choose whom you meet. */
export function choosePerson(id) { meet(id); store(); }
export function answer(yes) { match().yes = yes; store(); }
export const sceneOf = (m = match()) => (m?.npc ? npcById(m.npc)?.scenes[m.stage] : null) || null;
/** What has to be decided before the match goes on: 'who' | 'answer' | ''. */
export const asks = (m = match()) => (m.ready ? '' : eventOf(m)?.npc === 'any' && !m.npc && open().length ? 'who' : m.npc && m.yes == null ? 'answer' : '');
/** The event, with what a character changes on top. */
export function rules(m = match()) {
  const e = eventOf(m) || {}; const s = m?.yes && sceneOf(m);
  if (!s) return e;
  const { text, combat, reward, ask, ...keys } = s;
  return { ...e, ...keys };
}
/** Correct how far a story is, by hand. */
export function setProgress(id, n) { (mine().npc ??= {})[id] = Math.max(0, Math.min(3, n)); store(); }
/** A Lucky Charm rolls the event again, as long as nothing has come of it. */
export const lucky = () => (match()?.ready ? [] : people().filter((c) => of(c).items.lucky));
export function reroll(c) { useUp(c, 'lucky'); rollEvent(); }

/** What the event does at once, and then on to the opponents. */
export function settleEvent() {
  const m = match(); const e = rules(m); const { al } = m;
  if (m.ready || asks(m)) return;
  m.ready = true;
  const fame = friend('inzol')?.townGlory;
  if (fame) for (const c of people(m)) { rec(c).glory += fame * al; m.notes.push(`${c.name}: +${fame * al} Glory Points, thanks to ${npcById('inzol').name}`); }
  for (const c of people(m)) {
    if (e.glory) { rec(c).glory += e.glory * al; m.notes.push(`${c.name}: +${e.glory * al} Glory Points`); }
    if (e.check) {
      const sv = B.derive(c.build).stats[e.check].value;
      const r = SW.rollCheck(c, { sv, target: al + 9, kind: 'check' });
      if (!r.success) (m.weak ??= []).push(c.id);
      m.notes.push(`${c.name}: ${F.RESIST[e.check]} ${r.auto === 'failure' ? 'automatic failure' : r.value} against ${al + 9}, ${r.success ? 'no harm done' : `starts with 80% of the ${e.pool.toUpperCase()} at most`}`);
    }
    if (e.sad) { const n = rollDie(6); if (n <= e.sad) (m.weak ??= []).push(c.id); m.notes.push(`${c.name}: 1d = ${n}, ${n <= e.sad ? 'Fortitude and Willpower −2 in the fight' : 'no harm done'}`); }
  }
  if (e.stone) { m.gift = al; if (m.pcs.length === 1) takeGift(people(m)[0]); }
  if (!e.hidden) rollFoes();
  store();
}
/** Someone takes the Mako Stone. */
export function takeGift(c) {
  const m = match(); const n = m.gift;
  if (!n) return;
  const g = B.book()?.gear.find((x) => { const s = /^Mako Stone \((\d+)\s*[-–]\s*(\d+)/.exec(x.name); return s && n >= +s[1] && n <= +s[2]; });
  if (g) { c.build.gear.push({ uid: uid(), id: g.id, qty: 1, found: true, paid: 0, pts: n }); B.touch(c); }
  delete m.gift;
  m.notes.push(`${c.name} has a Mako Stone with ${n} point${n === 1 ? '' : 's'}${g ? '' : '. Add it by hand, because your data file has none'}`);
  store();
}

// ---------- opponents (p. 190) ----------
const CLASSES = ['plant', 'mythical beast', 'magitech', 'animal', 'barbarous', 'humanoid'];
const RARE = ['undead', 'construct', 'daemon'];
const row = (al) => Math.max(2, Math.min(12, al)) - 2;
const rare = () => RARE[Math.ceil(rollDie(6) / 2) - 1];
/** fixed: this kind, without a roll. Its last line may be empty, and then the one before counts. */
function rollBoss(al, other, fixed) {
  let cls = fixed || (other ? rare() : CLASSES[rollDie(6) - 1]);
  let id = data().boss[cls][row(al)] || (fixed && data().boss[cls][row(11)]);
  if (!id) { cls = rare(); id = data().boss[cls][row(al)]; } // "Move to Others"
  return { cls, id, boss: true, n: 1 };
}
function rollMinions(m, e, boss) {
  let n = (m.pcs.length > 1 ? Math.ceil(m.pcs.length / 2) : 0) + (e.more || 0);
  if (F.tokensFor(M.byId(boss.id)) > 1) n -= 1;
  if (e.noMin || n < 1) return [];
  let cls = e.minCls === 'other' ? 'other' : e.minCls === 'roll' ? CLASSES[rollDie(6) - 1] : RARE.includes(boss.cls) ? 'other' : boss.cls;
  let id = data().minion[cls][row(m.al + (e.minAl || 0))];
  if (!id) { cls = 'other'; id = data().minion.other[row(m.al + (e.minAl || 0))]; }
  return [{ cls, id, n }];
}
function rollFoes() {
  const m = match(); const e = rules(m);
  const boss = () => ({ ...rollBoss(m.al + (e.bossAl || 0), e.bossOther, e.bossCls), ...(e.alias ? { alias: e.alias } : {}) });
  if (e.pick) { m.pair = [boss(), boss()]; return; }
  const first = boss();
  m.foes = [first, ...(e.both ? [boss()] : []), ...rollMinions(m, e, first)];
}
export function choose(i) { const m = match(); const b = m.pair[i]; delete m.pair; m.foes = [b, ...rollMinions(m, rules(m), b)]; store(); }
export function rollField() { const m = match(); m.fieldDie = rollDie(6); m.field = data().fields.find((f) => f.on.includes(m.fieldDie)).id; store(); }

// ---------- in or out ----------
export const mayRefrain = () => !people().some((c) => of(c).dis >= STUCK) && !rules().stay && !match().ally && !match().round;
/** Bring a friend who fights beside you: no way back then, and half the reward. */
export const mayAsk = () => !!friend('neja') && !rules().ally && !match().round;
export function setAlly(on) { if (on) match().ally = true; else delete match().ally; store(); }

/** What may be borrowed for this match: ['weapon', 'implement']. */
export const lends = (m = match()) => rules(m).lend || (friend('doug')?.lend ?? []);
const B_RANK = (item) => item.kind === 'weapon' && item.rank === 'B' && !item.natural && !item.only && item.modes?.some((x) => x.power != null);
/** B-rank weapons this character has a class and the strength for, by name. */
export function lendable(c) {
  const d = B.derive(c.build); const cats = B.book().weaponCats;
  return B.book().gear.filter((g) => B_RANK(g) && Books.shown(g) && g.modes.some((x) => d.cls.some((k) => k.uses?.includes(cats.find((y) => y.name === x.cat)?.use || 'melee') && (!k.onlyCat || k.onlyCat === x.cat) && (x.min || 0) <= (k.halfStr ? d.strength.half : d.strength.held)))).sort((a, b) => a.name.localeCompare(b.name));
}
export const lent = (c) => c.build.gear.filter((g) => g.lent);
export function lend(c, id) { c.build.gear.push({ uid: uid(), id, qty: 1, found: true, paid: 0, eq: true, lent: true, plus: { name: 'Doug\'s Weapon', dmg: 1 } }); B.touch(c); store(); }
export function unlend(c, gear) { c.build.gear = c.build.gear.filter((g) => !(g.lent && g.uid === gear)); B.touch(c); store(); }
/** Implements for the kinds of magic this character has. */
export const implementsFor = (c) => (data().lend || []).filter((x) => x.cls.some((k) => B.derive(c.build).magic.some((y) => y.cls === k)));
export function toggleImp(c, id) { const l = ((match().imps ??= {})[c.id] ??= []); match().imps[c.id] = l.includes(id) ? l.filter((x) => x !== id) : [...l, id]; store(); }
/** Everything borrowed goes back. */
function giveBack() { for (const c of SW.play().pcs) if (c.build?.gear.some((g) => g.lent)) { c.build.gear = c.build.gear.filter((g) => !g.lent); B.touch(c); } }
export function refrain() { finish('refrained'); }

/** Items an attendant gives for nothing, once a match: [{ id: of the attendant, name, list }]. */
export const gifts = (c) => { const a = of(c); return data().items.filter((x) => x.free && a.keep.includes(x.id) && !match().free.includes(`${c.id}:${x.id}`)).map((x) => ({ ...x, list: data().items.filter((y) => !y.keep && y.cost <= x.free && !(y.max && (a.items[y.id] || 0) >= y.max)) })); };
export function takeFree(c, from, id) { const a = rec(c); a.items[id] = (a.items[id] || 0) + 1; match().free.push(`${c.id}:${from}`); store(); }

/** Into the fight. Returns the enemies there was no room for. */
export function join() {
  const m = match(); const e = rules(m);
  if (!m.foes) { rollFoes(); if (m.pair) return []; }
  const left = F.start(m.foes.map(({ id, n, boss }) => ({ id, n, boss })));
  const f = F.fight();
  for (const t of F.sideOf('pc')) if (t.pc && !m.pcs.includes(t.pc)) F.togglePc(t.pc);
  for (const id of m.pcs) if (!F.sideOf('pc').some((t) => t.pc === id)) F.togglePc(id);
  const ally = e.ally || (m.ally && friend('neja')?.ally);
  f.arena = { al: m.al, ev: m.ev, field: m.field, guide: guideOn(), used: {}, dis: {}, e: { name: e.name, ...(ally ? { ally } : {}), ...(e.foeBlast ? { foeBlast: true } : {}) }, ...(m.field === 'puddle' && fieldWorks() ? { water: { full: true, open: false } } : {}), ...(m.field === 'feverish' ? { fever: m.points || 0 } : {}), ...(m.imps && lends(m).includes('implement') ? { imps: structuredClone(m.imps) } : {}), boom: {} };
  const fx = (t, name, mod, text = '') => t.fx.push({ id: uid(), name, text, left: null, by: '', mod });
  for (const g of F.groups()) {
    const { boss } = g.tokens[0]; const n = m.al * ((boss ? e.bossHp : e.minHp) || 0);
    const main = g.tokens.find((t) => t.main) || g.tokens[0];
    if (n && main.hp != null) { main.hp += n; main.maxHp += n; }
    if (boss && e.bossHalf && !m.round) g.tokens.forEach((t) => { if (t.hp != null) t.hp = Math.ceil(t.hp / 2); });
    if (boss && e.alias && !m.round) g.tokens.forEach((t) => { t.alias = e.alias; });
    for (const t of g.tokens) { t.area = boss ? 'foe' : 'front'; if (!boss && e.minMod) fx(t, e.name, e.minMod); if (boss && e.bossMod && !m.round) fx(t, e.name, e.bossMod); if (e.foeBlast && F.partOf(t)?.dmg != null) t.fx.push({ id: uid(), name: 'Doug\'s Weapon', text: 'blows up on a damage roll of 4 or less', left: null, by: '', mod: { dmg: 1 }, blast: true }); if (boss && e.init) t.init = e.init; }
    M.reveal(M.byId(g.mon), { stats: true });
  }
  for (const t of F.sideOf('pc').filter((x) => x.pc)) {
    const c = F.pcOf(t); const a = of(c);
    if (m.weak?.includes(c.id)) {
      if (e.pcMod) fx(t, e.name, e.pcMod);
      if (e.pool && !m.round) weaken(c, e.pool);
    }
    for (const x of data().items.filter((y) => ['match', 'massage'].includes(y.use) && (a.items[y.id] || m.polish?.[c.id]?.includes(y.id)))) {
      fx(t, x.name, x.mod || {}, x.mod ? '' : 'the first check with double 2s, 3s, 4s or 5s gets +2: add it by hand, then remove this');
      // Polished once, it lasts for both fights of a match.
      if (!m.polish?.[c.id]?.includes(x.id)) { (f.arena.used[c.id] ??= {})[x.id] = 1; ((m.polish ??= {})[c.id] ??= []).push(x.id); }
    }
  }
  F.rename();
  store();
  return left;
}
/** Down to 80% of the most, rounded up, unless there is less already. */
function weaken(c, pool) {
  const v = P.vitals(c.build); const [now, max] = pool === 'hp' ? [v.hp, v.maxHp] : [v.mp, v.maxMp];
  const most = Math.ceil((max || 0) * 0.8);
  if (now == null || now <= most) return;
  (c.build.now ??= {})[pool === 'hp' ? 'hurt' : 'spent'] = max - most;
  B.touch(c);
}

// ---------- during the fight (called from swfight.js) ----------
const here = () => F.fight()?.arena || null;
export const guided = () => !!here()?.guide && !!data();
/** Boss in the rear and minions in front (p. 182). Alone and second, the boss has to stand in front (Core I p. 122). */
export function placeFoes() {
  const f = F.fight();
  if (!here() || f.placed) return;
  f.placed = true;
  const put = (g, area) => g.tokens.forEach((t) => { t.area = area; });
  const all = F.groups(); const boss = all.filter((g) => g.tokens[0].boss);
  boss.forEach((g) => put(g, 'foe'));
  if (here().field === 'narrow') for (const g of boss) if (F.sideOf('foe').filter((t) => t.area === 'foe').length > 2) put(g, 'front');
  if (f.first === 'pc' && !F.sideOf('foe').some((t) => t.area === 'front') && boss[0]) put(boss[0], 'front');
  store();
}
/** The Narrow Battlefield takes two in each rear at the start. */
export function crowd() {
  if (here()?.field !== 'narrow') return '';
  const s = ['pc', 'foe'].find((x) => F.alive(x).filter((t) => t.area === x).length > 2);
  return s ? `On the Narrow Battlefield no more than 2 can start in ${F.AREAS[s].toLowerCase().replace('our', 'your').replace('enemy', 'the enemy')}` : '';
}
/** Glory Items someone can use on their turn, like things in the gear: [{ g, use }]. */
export function usable(c) {
  const f = here(); const a = f && of(c);
  if (!f || !data()) return [];
  return data().items.filter((x) => ['potion', 'minor'].includes(x.use)).map((x) => ({ x, n: (a.items[x.id] || 0) - (f.used[c.id]?.[x.id] || 0) })).filter((y) => y.n > 0)
    .map(({ x, n }) => ({
      g: { uid: `arena:${x.id}`, qty: n, arena: x.id },
      use: { item: { name: x.name, detail: x.text }, take: x.use === 'potion' ? 'potion' : 'other', minor: x.use === 'minor', by: '', ...(x.what ? { what: x.what, power: x.power, plus: 0 } : {}), ...(x.mod ? { fx: { left: x.left, mod: x.mod }, words: `${Object.entries(x.mod).map(([k, v]) => `${F.MOD_NAMES[k]} ${SW.signed(v)}`).join(', ')} for ${x.left} rounds` } : {}) },
    }));
}
export function spend(c, id) { const u = (here().used[c.id] ??= {}); u[id] = (u[id] || 0) + 1; }
/** The organizers don't like potions, or Mako Stones: Dishonor Points for using one. Returns the words for the log. */
export function frown(c, what) {
  const f = here();
  if (!f || data()?.events.find((e) => e.r === f.ev)?.ban !== what) return '';
  f.dis[c.id] = (f.dis[c.id] || 0) + f.al * 2;
  return `The organizers don't like that: ${f.al * 2} Dishonor Points for ${c.name}`;
}
/** The new battlefields need the newer data file too (it came with the characters). */
const fieldWorks = () => !!data()?.npcs;
export const changes = () => here()?.e || {};

// ---------- the special battlefields (p. 191–192) ----------
/** Puddle: everyone in the front line stands in waist-deep water, or no longer does. Called after every step of the fight. */
export function tide() {
  const w = here()?.water; const f = F.fight();
  if (!w || f.step !== 'on') return;
  const x = C.byId('waist');
  for (const t of f.tokens) {
    const has = t.fx.find((y) => y.tide); const wet = w.full && t.area === 'front' && !F.down(t) && !t.fled;
    if (has && !wet) t.fx = t.fx.filter((y) => y !== has);
    if (!has && wet) {
      const mon = F.monOf(t);
      const off = C.immune(x, { build: F.pcOf(t)?.build, mon }) || (flies(t, mon) ? 'is in the air' : '');
      t.fx.push({ id: uid(), name: x.name, text: off || x.text, left: null, by: '', mod: off ? {} : { ...x.mod }, cond: 'waist', tide: true, ...(off ? { off: true } : {}) });
    }
  }
}
/** Only someone standing on the ground is slowed down. A character who flies says so with the switch on the sheet. */
const flies = (t, mon) => (mon ? /fly/i.test(mon.move || '') || /^\W*flight/im.test(mon.skills || '') : !!F.pcOf(t)?.build && Forms.states(F.pcOf(t).build).some((s) => s.on && /fly|flight/i.test(s.name || '')));
const wetOnes = (side) => F.alive(side).filter((t) => t.fx.some((y) => y.tide && !y.off)).length;
/** What someone could do with the water from here: [{ id, name }]. Each takes the major action. */
export function pumps(t) {
  const w = here()?.water;
  if (!w || w.next) return [];
  if (t.area === 'front') return [{ id: w.open ? 'close' : 'open', name: w.open ? 'Close the drain' : 'Open the drain' }];
  return w.open || w.full ? [] : [{ id: 'lever', name: 'Pull the lever to let water in' }];
}
/** A monster opens the drain when the water is worse for its own side. */
export const wantsDrain = (t) => guided() && !!here().water?.full && pumps(t).some((x) => x.id === 'open') && wetOnes('foe') > wetOnes('pc');
export function pump(id) { const w = here().water; w.next = id; }
/** At the end of that turn the water is there, or gone. Returns the words. */
export function settleWater() {
  const w = here()?.water; if (!w?.next) return '';
  const did = w.next; delete w.next;
  if (did === 'close') { w.open = false; return 'The drain is closed'; }
  if (did === 'open') { w.open = true; const was = w.full; w.full = false; return was ? 'The water runs off' : 'The drain is open'; }
  w.full = true; return 'The front line fills with water';
}
/** Magic Circles: the effect of a 1d, or null. */
export const circle = (die) => (here()?.field === 'circles' && fieldWorks() ? data().fields.find((x) => x.id === 'circles').table[die - 1] : null);
/** Feverish: the crowd likes it, or not. */
export function cheer(n) { const f = here(); if (f?.fever != null) f.fever += n; }
export const feverOn = () => here()?.fever != null;

/** The guest who throws things: { n: how many are hit, plus } or null. */
export const throwing = () => { const e = here() && data()?.events.find((x) => x.r === here().ev); return e?.throws ? { n: e.throws, plus: here().al, name: e.name } : null; };

// ---------- what an enemy does: 1d (p. 182) ----------
/** Average damage of "2d+4" or "Power 20+9". */
export function guess(damage) {
  const p = /^Power (\d+)\+(\d+)/.exec(damage || '');
  if (p) { const r = SW.powerRow(+p[1]); return (r ? r.reduce((n, x, i) => n + x * (5 - Math.abs(4 - i) + 1), 0) / 36 : +p[1] / 5) + +p[2]; } // rolls 3 to 12 of 2d
  const d = /^(\d+)d(?:6)?([+-]\d+)?/.exec(String(damage || '').replace(/\s/g, ''));
  return d ? +d[1] * 3.5 + +(d[2] || 0) : 0;
}
/**
 * tools (swtactics.js) = { melee(), shot(), specials: [{ do, …, dmg, own (a unique skill), ids | at }], buffs: [], advance() }
 * Each entry is a way to act; the die picks one, and what isn't possible goes one lower.
 */
export function byTable(t, tools) {
  const die = rollDie(6);
  const foes = (x) => (x.ids ? x.ids.map(F.byId) : x.at.list).filter((y) => y.side !== t.side);
  const count = (x) => (x.ids ? foes(x).length : 1);
  const best = (list, score) => { const n = Math.max(...list.map(score)); return list.length ? pick(list.filter((x) => score(x) === n)) : null; };
  const hp = (y) => F.vit(y).hp ?? 0;
  const strongest = (sign) => {
    const all = F.alive('pc').filter((y) => tools.specials.some((x) => x.dmg && foes(x).includes(y)));
    const goal = best(all, (y) => sign * hp(y));
    return goal && { x: best(tools.specials.filter((x) => x.dmg && foes(x).includes(goal)), (x) => x.dmg), goal };
  };
  const ways = {
    6: () => tools.buffs.length && { x: pick(tools.buffs) },
    5: () => strongest(-1), 4: () => strongest(1),
    3: () => { const x = best(tools.specials.filter((y) => y.own), count); return x && { x }; },
    2: () => { const x = best(tools.specials.filter((y) => y.own && y.dmg), count); return x && { x }; },
    1: () => { const x = tools.shot(); return x && { x }; },
    0: () => { const x = tools.melee(); return x && { x }; },
  };
  for (let n = die; n >= 0; n--) { const way = ways[n](); if (way?.x) return { die, n, ...way }; }
  return { die, n: 0, x: null };
}

// ---------- afterwards (p. 183) ----------
/** What each one gets. Fractions are rounded up, as everywhere in these rules. */
export function rewards(c, how, m = match()) {
  const { al } = m; const e = rules(m); const f = fieldOf(m) || {};
  const twice = friend('inzol') || (how === 'lost' && (e.xDis || m.ally || m.extra)); // several reasons still make it twice
  if (how !== 'won') return { g: 0, glory: 0, dis: al * (how === 'refrained' ? 2 : 5) * (twice ? 2 : 1), xp: 250 };
  const times = (k) => (e[k] || 1) * (m.ally ? friend('neja')?.[k] || 1 : 1) * (m.extra ? friend('rachel')?.[k] || 1 : 1);
  const up = (n) => Math.ceil(Math.round(n * 1000) / 1000); // 1.2 is not exact in a computer
  const r = rankOf(c); const a = of(c);
  const fever = f.pay && f.pay.find((x) => x.max == null || (m.points || 0) <= x.max);
  const ticket = data().items.find((x) => x.use === 'reward' && a.items[x.id]);
  return {
    g: up(al * (r.g + (fever?.g || 0)) * times('xG')) + (ticket ? al * ticket.g : 0) + (m.boom?.[c.id] || 0) * (e.blastPay || 0) * al,
    glory: up(al * (r.glory + (fever ? fever.glory : f.glory || 0)) * times('xGlory')),
    dis: 0, xp: 500, ...(ticket ? { ticket: ticket.id } : {}),
  };
}
/** The points of a Feverish Battlefield, before the rewards are given out. */
export const asksPoints = (m = match()) => m?.how === 'won' && !m.pay && !m.next && !!fieldOf(m)?.pay;
export function setExcitement(n) { match().points = Math.max(0, Math.floor(n) || 0); settle(); }

function finish(how) {
  const m = match(); m.how = how;
  // A second fight in a row comes with a scene. A friend offers one.
  if (how === 'won' && !m.round) {
    const s = rules(m).second || friend('rachel')?.second;
    if (s) { m.next = { ...s, offer: !rules(m).second }; if (!m.next.offer) return again(); store(); return; }
  }
  if (!asksPoints(m)) settle(); else store();
}
/** On to the second fight: another boss, the same battlefield. */
export function again() {
  const m = match(); const { next } = m;
  if (next.offer) m.extra = true;
  delete m.next; delete m.how;
  m.round = 2; m.foes = [rollBoss(m.al + next.al, next.other)];
  store();
}
/** No second fight: on to the rewards. */
export function enough() { const m = match(); delete m.next; if (!asksPoints(m)) settle(); else store(); }
function settle() {
  const m = match();
  m.pay = {};
  if (m.how === 'won' && m.npc && m.yes) { (mine().npc ??= {})[m.npc] = m.stage + 1; m.done = true; }
  giveBack();
  for (const c of people(m)) {
    const r = rewards(c, m.how, m); const a = rec(c);
    if (m.how !== 'refrained') a.n += 1;
    r.growth = m.how !== 'refrained' && a.n % 2 === 0; // one for every two fights
    r.dis += m.frown?.[c.id] || 0;
    a.glory += r.glory; a.dis += r.dis;
    if (r.ticket) useUp(c, r.ticket);
    m.pay[c.id] = r;
  }
  store();
}
/** The fight was closed. over: what swfight.js worked out. */
export function fought(f, over) {
  const m = match();
  for (const [id, used] of Object.entries(f.used)) { const c = pcById(id); if (c) for (const [x, n] of Object.entries(used)) useUp(c, x, n); }
  if (!m) return;
  for (const [key, from] of [['frown', f.dis], ['boom', f.boom || {}]]) for (const [id, n] of Object.entries(from)) (m[key] ??= {})[id] = (m[key][id] || 0) + n;
  for (const id of Object.keys(m.imps || {})) if (f.imps) m.imps[id] = f.imps[id] || [];
  if (f.fever != null) m.points = Math.max(0, f.fever);
  finish(over?.how === 'won' ? 'won' : 'lost');
}
export const paid = (id) => { match().pay[id].done = true; store(); };
