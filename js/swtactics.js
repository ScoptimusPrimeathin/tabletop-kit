// =============================================================
// swtactics.js — how enemies act in Sword World fights (v0.8.55)
// -------------------------------------------------------------
// Every enemy has a personality: how often it attacks, uses a skill,
// guards or hangs back, whom it goes for, and when it runs. On its turn
// the app suggests an action; you do it, roll again or choose yourself.
// No screen code here.
//
// From the book (Core Rulebook I p. 360): Low and Animal minds pick
// targets at random, a smarter commander directs them, Average and High
// minds use tactics. Withdrawing is p. 139, being cornered p. 146. The
// personalities and every percentage are a house rule.
//
//   Campaign : state.swPlay.tactics = true when switched on; the general
//              switch is in foes.js. In a fight:
//     tokens[].mood   id of a personality (tune.js), the same for all sections of a monster
//     tokens[].nerve  reasons to run it already rolled for
//     tokens[].run    why it is running, once it is
//     tokens[].used   { [name of a skill]: round it was last used }
//     tokens[].plan   what it is about to do, see think()
//     lead            group of the commander, or null
//     hurts           { [group]: { by: token id, n } } who hurt it last
//     focus           id of the last target of an enemy
//   Shared   : settings.swMoods = { [monster id]: mood } fixed by you
// =============================================================

import { state, save, emit } from './state.js';
import { rollDie, pick, shuffle } from './rng.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as M from './swmonsters.js';
import * as L from './swlibrary.js';
import * as F from './swfight.js';
import * as R from './swrare.js';
import * as AR from './swarena.js';
import * as E from './foes.js';
import * as TU from './tune.js';

const AIMS = {
  random: 'picked at random', grudge: 'who hurt it last', weakest: 'who has the least HP', healer: 'your healer', avenge: 'who last hurt one of its friends',
  strongest: 'your highest-level character', focus: 'the same target as its allies', only: 'the only one it can reach',
};

/** Its own switch, which only counts while the general one (foes.js) is on. */
export const on = () => !!SW.play().tactics && E.on('moods');
export function setOn(value) {
  E.setOn('moods', value || E.on('moods')); // before the switch here, because that one decides an older campaign's
  if (value) SW.play().tactics = true; else delete SW.play().tactics;
  if (value && F.fight()) F.sideOf('foe').forEach(settle);
  save('swPlay'); emit();
}

/** 'none' | 'animal' | 'low' | 'average' | 'high'. Servants only obey, and a monster without a word for it counts as Low. */
export function mind(m) {
  const s = String(m?.intellect || '').toLowerCase();
  return /none|servant/.test(s) ? 'none' : /animal/.test(s) ? 'animal' : /average|human/.test(s) ? 'average' : /high/.test(s) ? 'high' : 'low';
}
const smart = (m) => ['average', 'high'].includes(mind(m));

export const fixedMood = (id) => { const m = state.settings.swMoods?.[id]; return m && TU.mood(m) && !state.settings.ownMoods?.[m]?.gone ? m : ''; };
/** Always the same personality for this monster; '' = rolled each time. */
export function setFixed(id, mood) {
  const all = { ...state.settings.swMoods };
  if (mood) all[id] = mood; else delete all[id];
  state.settings.swMoods = all;
  save('settings'); emit();
}
export const rollMood = (m) => fixedMood(m?.id) || TU.rollMood(mind(m));
export const oddsOf = (m) => TU.oddsText(mind(m));

const groupOf = (t) => F.sideOf('foe').filter((x) => x.group === t.group);
export const moodOf = (t) => (on() && !AR.guided() && !t.pc && !F.isSwarm(t) && t.mood && TU.moodOf(t.mood)) || null;
/** Give a monster its personality, once. */
export function settle(t) {
  if (!on() || t.pc || F.isSwarm(t) || t.mood) return;
  const mood = rollMood(F.monOf(t));
  groupOf(t).forEach((x) => { x.mood = mood; });
}
/** Change it for this fight. '' = roll again. */
export function setMood(group, mood) {
  const all = F.sideOf('foe').filter((x) => x.group === group);
  const id = mood || rollMood(F.monOf(all[0]));
  all.forEach((x) => { x.mood = id; delete x.run; delete x.nerve; });
  const t = F.byId(F.fight().turn);
  if (t?.group === group && t.plan) t.plan = think(t);
  save('swPlay'); emit();
}

// ---------------------------------------------------------------
// The commander
// ---------------------------------------------------------------
/** The highest-level enemy with an Average or High mind, if there is just one. */
export function findLead() {
  const all = F.groups();
  const able = all.filter((g) => smart(M.byId(g.mon)) && !g.tokens.every(F.down)).map((g) => ({ g, level: M.byId(g.mon).level || 0 })).sort((a, b) => b.level - a.level);
  return all.length > 1 && able.length && able[0].level !== able[1]?.level ? able[0].g.id : null;
}
const leadTokens = () => F.sideOf('foe').filter((x) => x.group === F.fight().lead);
const leadStands = () => leadTokens().some((x) => !F.down(x));

// ---------------------------------------------------------------
// Whom it goes for
// ---------------------------------------------------------------
const rows = () => L.rows().filter((r) => r.sec === 'spells' && r.of.rolls?.some((x) => F.heals(r.of, x))).map((r) => r.of);
const canHeal = (t) => { const c = F.pcOf(t); return !!c?.build && rows().some((e) => L.caster(c.build, e) && !L.castBlock(c.build, e)); };
const hpOf = (t) => F.vit(t).hp ?? Infinity;
const least = (list) => { const n = Math.min(...list.map(hpOf)); return pick(list.filter((x) => hpOf(x) === n)); };
const levelOf = (t) => (F.pcOf(t)?.build ? B.adventurerLevel(F.pcOf(t).build) : 0);

/** The rule this enemy picks by: { aim, by: name of the commander or '' }. */
function ruleOf(t) {
  const m = F.monOf(t);
  if (mind(m) === 'none') return { aim: 'random', by: /none/i.test(m?.intellect || '') || !leadStands() ? '' : leadTokens()[0].name.split(':')[0] };
  if (F.fight().lead !== t.group && leadStands()) { const l = leadTokens()[0]; return { aim: TU.moodOf(l.mood).aim, by: l.name.split(':')[0] }; }
  return { aim: smart(m) ? TU.moodOf(t.mood).aim : 'random', by: '' };
}
/** One of these: { x, why }. */
function choose(t, list) {
  if (list.length === 1) return { x: list[0], why: AIMS.only };
  const f = F.fight();
  const { aim, by } = ruleOf(t);
  const has = (id) => list.find((x) => x.id === id);
  const give = (x, a = aim) => ({ x, why: AIMS[a] + (by && a !== 'random' ? `, on ${by}'s orders` : '') });
  if (aim === 'weakest') return give(least(list));
  if (aim === 'strongest') { const n = Math.max(...list.map(levelOf)); return give(pick(list.filter((x) => levelOf(x) === n))); }
  if (aim === 'healer') { const able = list.filter(canHeal); return able.length ? give(least(able)) : give(least(list), 'weakest'); }
  if (aim === 'focus' && has(f.focus)) return give(has(f.focus));
  if (aim === 'grudge' && has(f.hurts?.[t.group]?.by)) return give(has(f.hurts[t.group].by));
  if (aim === 'avenge') {
    const last = Object.entries(f.hurts || {}).filter(([g, h]) => g !== t.group && has(h.by)).sort((a, b) => b[1].n - a[1].n)[0];
    if (last) return give(has(last[1].by));
  }
  return give(pick(list), 'random');
}

// ---------------------------------------------------------------
// What it can do from here
// ---------------------------------------------------------------
const foesOf = (t, n) => F.targets(t, { n }).filter((x) => x.side !== t.side && !F.down(x));
/** Where it could go first with a normal move: [area]. */
const steps = (t) => (t.moved || t.full ? [] : (t.area === t.side ? ['front'] : t.area === 'front' ? ['pc'] : []).filter((a) => !F.moveBlock(t, a)));
/** Reach someone from here, or after a step when `walk`: { area, list }. */
function within(t, n, walk) {
  for (const area of [t.area, ...(walk ? steps(t) : [])]) {
    const list = foesOf(area === t.area ? t : { ...t, area }, n);
    if (list.length) return { area, list };
  }
  return null;
}
const canHit = (t) => { const p = F.partOf(t); return !!p && p.acc != null && !/^none$/i.test(p.attack || ''); };
function attackNow(t) {
  if (!canHit(t)) return null;
  const { far, only } = F.attackReach(t);
  if ((only || t.area !== 'front') && far && !t.moved) { const at = within(t, far); if (at) return { ...at, far }; }
  if (only) return null;
  const at = within(t, 0, true);
  return at && { ...at, far: 0 };
}
/** The area with the most of your side in it, and more of yours than of its own. */
function zone(t, n, max = 99) {
  const all = F.fight().tokens.filter((x) => !F.down(x) && x !== F.byId(t.id) && F.reaches(t, x, { n }));
  const best = Object.keys(F.AREAS).map((a) => { const here = all.filter((x) => x.area === a); return { here, more: here.filter((x) => x.side !== t.side).length - here.filter((x) => x.side === t.side).length }; }).sort((a, b) => b.more - a.more)[0];
  return best.more > 0 ? shuffle(best.here).slice(0, max) : null;
}
/** Can this skill be used again already? The usual limits in the texts; anything else is for you to check. */
export function rested(t, k) {
  const last = t.used?.[k.name];
  if (last == null) return true;
  if (/only be used once(?! (per|a|each|every) (round|turn))|can be used only once(?! (per|a|each|every) (round|turn))|once per (day|combat|battle)/i.test(k.text)) return false;
  return !(/consecutive|in a row/i.test(k.text) && last >= F.fight().round - 1);
}
/** Words in a skill's text that the app doesn't follow. */
const limits = (text) => /\bonly (if|when|be used|in|with|against)\b|cannot be used|can.t be used|recharge|\bMP\b|once per/i.test(text);

function skillsNow(t) {
  return F.skillsOf(t).map((k, i) => {
    if (k.act?.does !== 'other' || !rested(t, k)) return null;
    const { n } = F.reach(k.act.range);
    if (F.wide(k.text)) { const ids = zone(t, n); return ids && { do: 'skill', i, name: k.act.name, ids: ids.map((x) => x.id), check: limits(k.text) }; }
    const at = within(t, n, n === 0);
    return at && { do: 'skill', i, name: k.act.name, at, check: limits(k.text) };
  }).filter(Boolean);
}
// Left out of the suggestions: ways to attack (they count as the attack), feats it always has, changing shape, songs.
const NOT_NOW = /aptitude|techniques|attack|strike|^\d|\bbow\b|gun|reload|form\b|humani|dragonif|shift|spellsong|finale|\]|portrait|paradox|wordbreak|guardian daemon/i;
/** Major actions without numbers in their heading: named, and played by hand. */
const handNow = (t) => (foesOf(t, 2).length ? F.skillsOf(t).filter((k) => k.major && !NOT_NOW.test(k.name) && rested(t, k)).map((k) => ({ do: 'hand', name: k.name.replace(/\/(can.t|optional).*$/i, ''), read: k.text })) : []);
const affords = (t, mp) => t.mp == null || t.mp >= (mp || 0);
/** all: every spell it could cast, not one it happens to think of. */
function spellsNow(t, all = false) {
  return F.skillsOf(t).flatMap((k, i) => {
    if (!k.magic) return null;
    const can = F.foeSpells(k.magic).filter((x) => x.act.does && affords(t, x.act.mp)).map(({ e, act }) => {
      const { n } = F.reach(act.range); const s = F.spread(e);
      if ((t.moved && n > 0) || !s.max) return null; // no casting at range after a normal move (p. 126)
      if (s.area) { const ids = zone(t, n, s.max); return ids && { do: 'spell', i, key: e.id, name: e.name, ids: ids.map((x) => x.id) }; }
      const at = within(t, n);
      return at && { do: 'spell', i, key: e.id, name: e.name, at };
    }).filter(Boolean);
    if (all) return can;
    return can.length ? pick(can.slice(-4)) : null; // one of the four strongest it can use now
  }).filter(Boolean);
}
const LIFELESS = /undead|construct|magitech/i;
function healNow(t) {
  const hurt = F.alive(t.side).filter((x) => x.hp != null && x.hp <= x.maxHp * 0.6 && !LIFELESS.test(F.monOf(x)?.type || ''));
  if (!hurt.length) return null;
  const x = hurt.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  const all = F.skillsOf(t).filter((k) => k.magic).flatMap((k) => F.foeHeals(k.magic)).filter(({ e, mp }) => { const r = F.reach(e.range); return affords(t, mp) && !(t.moved && r.n > 0) && (x === t || !r.self) && F.reaches(t, x, r); });
  const best = all.at(-1);
  return best ? { do: 'heal', key: best.e.id, name: best.e.name, ids: [x.id] } : null;
}
/** With Cover it takes the next attack on a friend beside it. A declared feat, so it still acts. */
function coverNow(t) {
  if (!F.skillsOf(t).some((k) => /^cover i/i.test(k.name))) return null;
  const list = F.alive(t.side).filter((x) => x.group !== t.group && x.area === t.area && !x.fx.some((y) => y.name === 'Cover'));
  return list.length ? list.sort((a, b) => hpOf(a) - hpOf(b))[0].id : null;
}
/** Out of the front, but only while a friend still holds it. */
const canBack = (t) => (t.area === 'front' ? !(t.moved && F.moveBlock(t, t.side) === '') && F.alive(t.side).some((x) => x.group !== t.group && x.area === 'front') : t.area === t.side && !F.attackReach(t).far);

// ---------------------------------------------------------------
// Running
// ---------------------------------------------------------------
/** With your side in their rear they can't get away (p. 146). */
const cornered = () => F.alive('pc').some((x) => x.area === 'foe');
function share(t) {
  const g = groupOf(t); const main = g.filter((x) => x.main);
  const of = (main.length ? main : g).filter((x) => x.maxHp);
  const max = of.reduce((n, x) => n + x.maxHp, 0);
  return max ? of.reduce((n, x) => n + Math.max(0, x.hp), 0) / max : 1;
}
/** Every reason to run that holds now: [{ id, chance, why }]. */
function fears(t) {
  if (R.steady(t)) return [];
  const { run } = TU.moodOf(t.mood);
  const all = F.groups(); const gone = all.filter((g) => g.tokens.every(F.down)).length;
  const friends = F.alive('foe').some((x) => x.group !== t.group);
  const f = F.fight();
  return [
    run.hp && share(t) < run.below && !(run.alone && friends) && { id: 'hp', chance: run.hp, why: run.below === 0.5 ? 'it has lost more than half its HP' : 'it is badly hurt' },
    run.lead && f.lead && f.lead !== t.group && !leadStands() && { id: 'lead', chance: run.lead, why: 'its leader is gone' },
    run.side && all.length > 1 && gone * 2 >= all.length && { id: 'side', chance: run.side, why: 'half its side is gone' },
  ].filter(Boolean);
}

/** Start of an enemy's turn: does it keep its nerve, and what will it do? note: writes in the log. */
export function onTurn(t, note) {
  if (AR.guided() && t.side !== 'pc') { t.plan = guide(t); return; }
  if (!on() || t.side === 'pc' || F.isSwarm(t)) return;
  settle(t);
  const f = F.fight();
  if (f.lead === undefined) f.lead = findLead();
  if (!t.run && !cornered()) {
    for (const x of fears(t).filter((y) => !t.nerve?.includes(y.id))) {
      const n = rollDie(100);
      groupOf(t).forEach((y) => { y.nerve = [...(y.nerve || []), x.id]; if (n <= x.chance) y.run = x.why; });
      if (n <= x.chance) { note(`wants to run, because ${x.why}`, `${t.name.split(':')[0]} wants to run`, [`**Nerve:** d100 = ${n}, runs on ${x.chance} or less (${TU.moodOf(t.mood).name})`]); break; }
    }
  }
  t.plan = think(t);
}

// ---------------------------------------------------------------
// The suggestion
// ---------------------------------------------------------------
const names = (ids) => { const all = ids.map((id) => F.byId(id).name); return all.length > 2 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all.join(' and '); };
/**
 * What t does now: { do, text, why, … }. do is one of
 *   attack { far, ids } · skill { i, ids } · spell { i, key, ids } · heal { key, ids }
 *   hand { name, read }: a skill without numbers · again: a second attack
 *   prep · leave · back · advance { move } · hold
 * with move: the area it goes to first, cover: the friend it covers, check: read the skill's text.
 */
export function think(t) {
  const prepared = groupOf(t).some((x) => x.prep === 'ready' || (x !== t && x.prep === 'now' && !x.acted));
  const free = F.moveBlock(t, t.side) !== 'Prepare to withdraw first';
  if (t.run && !cornered()) {
    const why = `because ${t.run}`;
    if (t.area !== 'front' || prepared || (free && !t.moved)) return { do: 'leave', text: 'gets away and leaves the fight', why };
    if (!groupOf(t).some((x) => x.prep)) return { do: 'prep', text: 'prepares to withdraw', why: `${why}. It leaves on its next turn, so you have one round to stop it` };
  }
  if (!t.run && t.prep === 'ready' && canBack(t)) return { do: 'back', text: 'steps back to the enemy rear', why: 'it withdrew from the front' };

  const hit = attackNow(t);
  const other = [...skillsNow(t), ...spellsNow(t), ...handNow(t)];
  const heal = healNow(t);
  const cover = coverNow(t);
  const { does } = TU.moodOf(t.mood);
  const want = t.run ? 'attack' : TU.weighted(Object.entries(does));
  const aimed = (x, words) => {
    const { at, ...rest } = x;
    if (!at) return { ...rest, text: words(names(rest.ids)), why: 'everyone in the area' };
    const c = choose(t, at.list);
    return { ...rest, ids: [c.x.id], ...(at.area === t.area ? {} : { move: at.area }), text: `${at.area === t.area ? '' : `moves to ${F.AREAS[at.area].toLowerCase()} and `}${words(c.x.name)}`, why: c.why };
  };
  const attack = () => aimed({ do: 'attack', far: hit.far, at: hit }, (on_) => `attacks ${on_}`);
  const special = () => { const x = pick(other); if (x.do === 'hand') return { ...x, text: `uses ${x.name}`, why: 'the app has no numbers for this one, so play it by the text' }; return aimed(x, (on_) => `${x.do === 'spell' ? 'casts' : 'uses'} ${x.name} on ${on_}`); };

  if (want === 'guard' && heal) return { ...heal, text: `heals ${heal.ids[0] === t.id ? 'itself' : names(heal.ids)} with ${heal.name}`, why: 'worst hurt on its side' };
  if (want === 'guard' && cover && hit) { const a = attack(); if (!a.move) return { ...a, cover, text: `covers ${names([cover])} and ${a.text}` }; }
  if (want === 'back' && canBack(t)) {
    if (t.area !== 'front') return { do: 'hold', text: 'hangs back and does nothing', why: 'it doesn\'t dare to come closer' };
    return free ? { do: 'back', text: 'steps back to the enemy rear', why: 'it wants out of the front' } : { do: 'prep', text: 'prepares to withdraw', why: 'it wants out of the front' };
  }
  if (want === 'skill' && other.length) return special();
  if (hit) return attack();
  if (other.length) return special();
  if (!canHit(t)) return { do: 'hold', text: 'has nothing to do', why: 'this part has no attack of its own' };
  if (heal) return { ...heal, text: `heals ${heal.ids[0] === t.id ? 'itself' : names(heal.ids)} with ${heal.name}`, why: 'nobody is in reach' };
  const step = steps(t)[0];
  return step ? { do: 'advance', move: step, text: `moves to ${F.AREAS[step].toLowerCase()}`, why: 'nobody is in reach' } : { do: 'hold', text: 'can\'t reach anyone', why: t.moved ? 'nobody is in reach, or it moved and can\'t shoot or cast' : 'nobody is in reach' };
}
// ---------------------------------------------------------------
// The Arena: the book's 1d table instead of a personality (Battle Mastery p. 182)
// ---------------------------------------------------------------
const BUFF = /\b(all(y|ies)|itself|self|caster|own)\b[\s\S]*(\+\s?\d|bonus|increase|strengthen|enhance)|(\+\s?\d|bonus|increase|strengthen|enhance)[\s\S]*\ball(y|ies)\b/i;
/** What this section does now by the table: a suggestion like the one of think(). */
export function guide(t) {
  const skills = skillsNow(t).map((x) => { const k = F.skillsOf(t)[x.i]; return { ...x, own: true, dmg: AR.guess(k.act.damage) }; });
  const magic = spellsNow(t, true).map((x) => ({ ...x, dmg: AR.guess(F.foeSpells(F.skillsOf(t)[x.i].magic).find((y) => y.e.id === x.key).act.damage) }));
  const hands = handNow(t);
  const buffs = hands.filter((x) => BUFF.test(x.read));
  const specials = [...skills, ...magic, ...hands.filter((x) => !buffs.includes(x)).map((x) => { const cast = /magic.*(level|power)/i.test(x.name); return { ...x, own: !cast, dmg: cast ? 10 : 0, at: { area: t.area, list: foesOf(t, 2) } }; })]; // magic of a kind you choose: by hand
  const { far, only } = F.attackReach(t);
  const p = F.partOf(t);
  const shot = () => {
    const at = canHit(t) && (only || t.area !== 'front') && far && !t.moved && within(t, far);
    const away = [...(at ? [{ do: 'attack', far, at, dmg: 7 + (p.dmg || 0) }] : []), ...specials.filter((x) => x.dmg && (!x.at || x.at.area === t.area) && (x.do === 'hand' || F.reach(x.do === 'spell' ? F.foeSpells(F.skillsOf(t)[x.i].magic).find((y) => y.e.id === x.key).act.range : F.skillsOf(t)[x.i].act.range).n > 0))];
    const most = Math.max(...away.map((x) => x.dmg));
    return away.length ? pick(away.filter((x) => x.dmg === most)) : null;
  };
  const melee = () => {
    if (!canHit(t)) return null;
    const at = !only && within(t, 0, true);
    if (at) return { do: 'attack', far: 0, at };
    const again = only && within(t, far);
    return again && !t.moved ? { do: 'attack', far, at: again } : null;
  };
  if (AR.wantsDrain(t)) return { do: 'pump', id: 'open', text: 'opens the drain', why: 'the water is worse for its side than for yours (p. 191)' };
  const got = AR.byTable(t, { specials, buffs, shot, melee });
  const why = `rolled ${got.die}${got.n < got.die ? `, and ${got.n} is the first line it can follow` : ''}: ${lower(AR.data().guide[got.n])}`;
  const { x } = got;
  if (!x) {
    if (!canHit(t)) return { do: 'hold', text: 'has nothing to do', why: 'this part has no attack of its own' };
    const step = steps(t)[0];
    return step ? { do: 'advance', move: step, text: `moves to ${F.AREAS[step].toLowerCase()}`, why: 'nobody is in reach' } : { do: 'hold', text: 'can\'t reach anyone', why: t.moved ? 'nobody is in reach, or it moved and can\'t shoot' : 'nobody is in reach' };
  }
  const { at, dmg, own, ...rest } = x;
  const words = (on_) => (x.do === 'attack' ? `attacks ${on_}` : `${x.do === 'spell' ? 'casts' : 'uses'} ${x.name} on ${on_}`);
  if (!at && x.do === 'hand') return { ...rest, text: `uses ${x.name}`, why };
  if (!at) return { ...rest, text: words(names(rest.ids)), why };
  const c = got.goal && at.list.includes(got.goal) ? got.goal : pick(at.list);
  if (x.do === 'hand') return { ...rest, text: `uses ${x.name}${dmg ? ` on ${c.name}` : ''}`, why };
  return { ...rest, ids: [c.id], ...(at.area === t.area ? {} : { move: at.area }), text: `${at.area === t.area ? '' : `moves to ${F.AREAS[at.area].toLowerCase()} and `}${words(c.name)}`, why };
}
const lower = (s) => s[0].toLowerCase() + s.slice(1).replace(/\.$/, '');
/** Its skills that take a minor action: by the book it uses all of them (p. 182). */
export const minors = (t) => (AR.guided() && t.side !== 'pc' ? F.skillsOf(t).filter((k) => k.quick).map((k) => k.name.split('/')[0].replace(/[◯△]/g, '').trim()) : []);

/** After an attack, when its skills could give it another one. */
export function again(t) {
  const hit = attackNow(t);
  if (!hit || hit.area !== t.area) return;
  const c = AR.guided() ? { x: pick(hit.list), why: AIMS.random } : choose(t, hit.list);
  t.plan = { do: 'attack', far: hit.far, ids: [c.x.id], text: `may attack ${c.x.name} as well`, why: c.why, again: true };
}
/** Roll the suggestion again. */
export function rethink(id) { const t = F.byId(id); if (t.plan?.again) again(t); else t.plan = AR.guided() ? guide(t) : think(t); save('swPlay'); emit(); }
export function forget(id) { const t = F.byId(id); if (t) delete t.plan; save('swPlay'); }

/** Someone of your side hurt an enemy: remembered for grudges. */
export function hurt(t) {
  const f = F.fight();
  const by = F.byId(f.turn);
  if (!on() || t.side === 'pc' || !by?.pc) return;
  (f.hurts ??= {})[t.group] = { by: by.id, n: Object.values(f.hurts).reduce((n, h) => Math.max(n, h.n), 0) + 1 };
}
