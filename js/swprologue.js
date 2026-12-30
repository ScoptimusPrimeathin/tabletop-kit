// =============================================================
// swprologue.js — the Prologue of Daemon's Line, step by step (v0.8.68)
// -------------------------------------------------------------
// Everything before travel begins: your objective, what you are given,
// the first Shallow Abyss with its fights, and the reward. The scenes
// stay in the book. No book text here, and no names: those come from
// your private data file.
//
//   Global   : state.sw.line.prologue = { p, quest, scene, after (pages),
//                aims: [{ n, p, note, ask (bonus to ask around), topic: { n, p },
//                  first (G at once), g or dice: [dice, times] (reward), needs:
//                  [areas], relics (how many), by (last day), fine, next (page) }],
//                rings: { id, few, each: [with few characters, with more] },
//                help: { id (monster), n, most, upTo (characters) }, fellow,
//                swarm (id of the Combat Event), boss: { id, stars, more: { id,
//                from }, count: { one, many, n, after, over: [n, [who]], fell, p } },
//                reward: { g, stars, relic, shard: [item, how many] } }
//   Campaign : in state.swPlay.line
//     pro       = { step: 'aim' | 'quest' | 'in' | 'after', rings (handed out),
//                 help: [{ hp, mp }] (who came along; {} = unhurt), with (the
//                 Guardian Fellow who is here), swarm: how its fight ended, lost }
//                 Gone once travel begins.
//     objective = one of `aims`, with done, fined. Stays for the whole campaign.
//     begun     = true once the Prologue is over or was skipped
//
// Everything goes through step() in swline.js, so Undo takes it back.
// Page numbers are Daemon's Line.
// =============================================================

import { rollDie } from './rng.js';
import * as SW from './swordworld.js';
import * as M from './swmonsters.js';
import * as S from './swswarm.js';
import * as T from './swline.js';
import * as C from './swcity.js';
import * as BAG from './swbag.js';
import * as A from './swalong.js';

export const data = () => (C.towns() && T.book()?.prologue) || null;
export const now = () => T.trip()?.pro || null;
/** "Number of PCs" counts ordinary Fellows too (p. 28), but not the Guardian Fellow. */
export const heads = () => T.travelers().length + A.along().length;

// ---------- in and out ----------
export const begin = () => T.start('A', { step: 'aim' });
/** Travel that began early, on its first day and with nothing done yet, can still go back to the Prologue. */
export const canGoBack = (t = T.trip()) => !!(data() && t && !t.pro && !t.begun && t.at === 'A' && t.day === 1 && !t.night && !t.quests?.length && !Object.keys(t.shallow).length);
export const goBack = () => T.step((t) => {
  t.pro = { step: 'aim' };
  t.relics = (t.relics || []).filter((x) => x !== data().reward.relic); // it comes at the end
  T.note('Daemon\'s Line: the Prologue begins');
});
const go = (step) => T.step((t) => { t.pro.step = step; });
export const toQuest = () => go('quest');
/** Leave the rest of it out: travel begins, and nothing is handed out. */
export const skip = () => T.step((t) => { leave(t); T.note('The rest of the Prologue is skipped'); });
function leave(t) {
  delete t.pro; t.begun = true;
  T.note(`Daemon's Line: travel begins in ${T.placeName(t.at)}`);
}

// ---------- the objective (p. 31) ----------
export const aims = () => data()?.aims || [];
/** i: its place in the list, or nothing to roll 1d. */
export const choose = (i = null) => T.step((t) => {
  const die = i == null ? rollDie(aims().length) : 0;
  const x = structuredClone(aims()[die ? die - 1 : i]);
  t.objective = { ...x, ...(die ? { die } : {}) };
  T.note(`Your objective: ${x.n}`, [die && `Rolled ${die}`, `p. ${x.p}`].filter(Boolean).join('\n'));
  if (x.first) C.earn(t, x.first, x.n);
});
/** What is still missing: { areas: [numbers], relics: how many more } */
export const missing = (t = T.trip()) => ({
  areas: (t.objective?.needs || []).filter((n) => !t.shallow[n]),
  relics: Math.max(0, (t.objective?.relics || 0) - (t.relics || []).length),
});
export const achieved = () => T.step((t) => {
  const x = t.objective;
  const dice = x.dice ? Array.from({ length: x.dice[0] }, () => rollDie(6)) : [];
  const g = x.g || dice.reduce((a, n) => a + n, 0) * (x.dice?.[1] || 0);
  x.done = t.day;
  T.note(`Objective achieved: ${x.n}`, [dice.length && `Rolled ${dice.join(' + ')} × ${x.dice[1]}`, g && `${C.G(g)} for the party`].filter(Boolean).join('\n'));
  if (g) C.earn(t, g, x.n);
});
export const late = (t = T.trip()) => { const x = t.objective; return !!(x?.fine && !x.done && !x.fined && t.day > x.by); };
export const payFine = () => C.buy(T.trip().objective.fine, `Penalty: ${T.trip().objective.n}`, (t) => { t.objective.fined = true; T.note(`Penalty paid: ${C.G(t.objective.fine)}`, t.objective.n); });

// ---------- before the Shallow Abyss (p. 32) ----------
export const ABILITIES = [['dex', 'Dexterity'], ['agi', 'Agility'], ['str', 'Strength'], ['int', 'Intelligence']];
/** Only a character with a finished sheet can take one. */
export const ringed = () => BAG.people().filter((c) => T.travelers().includes(c));
export const ringsEach = () => { const { few, each } = data().rings; return heads() <= few ? each[0] : each[1]; };
/** picks: { [character id]: [abilities] } */
export const giveRings = (picks) => T.step((t) => {
  t.pro.rings = true;
  for (const c of ringed()) for (const a of picks[c.id]) T.giveOwn(c, data().rings.id, a);
  T.note('Rings from the Railroad Guild', ringed().map((c) => `${c.name}: ${picks[c.id].map((a) => ABILITIES.find(([k]) => k === a)[1]).join(' and ')}`).join('\n'));
});
/** How many helpers may come along now. */
export const helpers = () => (M.byId(data().help.id) && heads() <= data().help.upTo ? data().help.most : 0);
export const enter = (n) => T.step((t) => {
  t.pro.step = 'in'; t.pro.with = data().fellow;
  t.pro.help = Array.from({ length: Math.min(n, helpers()) }, () => ({}));
  T.note('Into the Shallow Abyss', t.pro.help.length ? `With ${t.pro.help.length} ${data().help.n.toLowerCase()}${t.pro.help.length > 1 ? 's' : ''}` : '');
});

// ---------- the Shallow Abyss (p. 98) ----------
/** Those who came along: [{ i, name, hp, maxHp, down }] */
export const team = (t = T.trip()) => (t.pro.help || []).map((x, i) => { const maxHp = M.byId(data().help.id)?.parts[0].hp; const hp = x.hp ?? maxHp; return { i, name: `${data().help.n} ${i + 1}`, hp, maxHp, mp: x.mp, down: hp <= 0 }; });
export const mend = (i) => T.step((t) => { t.pro.help[i] = {}; });
/** What the fight screen needs for one of the two fights: [enemies, line]. */
export function setup(kind) {
  const d = data(); const t = T.trip();
  const line = { pro: kind, with: t.pro.with, allies: team(t).filter((x) => !x.down).map((x) => ({ i: x.i, mon: d.help.id, name: x.name, hp: x.hp, mp: x.mp })) };
  if (kind === 'swarm') return [[{ id: d.swarm }], { ...line, name: M.byId(d.swarm)?.name }];
  const { after, ...count } = d.boss.count;
  return [[{ id: d.boss.id, shards: M.byId(d.boss.id)?.level || 0, boss: true }], { ...line, more: d.boss.more, count: { ...count, gone: t.pro.swarm === 'won' ? after : [] } }];
}
/** One of them is over. */
export function fought(line, over) {
  if (!now() || !over) return;
  T.step((t) => {
    if (over.how === 'lost') { t.pro.lost = true; return; }
    if (line.pro === 'swarm') { t.pro.swarm = over.how; if (over.how === 'won' && over.star) T.star(t, over.star, line.name); }
    else if (over.how === 'won') beaten(t);
  });
}
function beaten(t) {
  t.pro.step = 'after';
  T.star(t, data().boss.stars, 'The boss of the Shallow Abyss');
}
export const won = () => T.step(beaten);
/** Everyone died in there (p. 24). No city was reached yet, so they start the Shallow Abyss again, and the days don't count. */
export const again = () => T.step((t) => {
  const die = rollDie(6);
  T.note('The whole party died', `Rolled ${die}: ${Math.ceil(die / 2)} days until everyone is back. Travel still begins on day 1.`);
  for (const c of SW.party().filter((x) => x.build?.done)) C.raise(t, c, Math.ceil(die / 2));
  for (const c of SW.party()) if (c.build && !c.build.done) delete c.build.now?.dead;
  delete t.pro.lost; delete t.pro.swarm; delete t.guard;
  t.pro.help = (t.pro.help || []).map(() => ({}));
});

// ---------- the reward (p. 32) ----------
export const finish = () => T.step((t) => {
  const { g, stars, relic, shard } = data().reward;
  T.giveParty(...shard);
  t.relics = [...(t.relics || []).filter((x) => x !== relic), relic];
  T.note('The Shallow Abyss is conquered', `${C.G(g)} for the party, ${shard[1]} Abyss Shards, ${relic}`);
  C.earn(t, g, 'Prologue');
  T.star(t, stars, 'Prologue');
  leave(t);
});
/** Does the Guardian Fellow's table exist in the data? */
export const guardian = () => S.guard(data()?.fellow);
