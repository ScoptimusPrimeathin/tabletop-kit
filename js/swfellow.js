// =============================================================
// swfellow.js — Fellows of Sword World: their sheet and action table
// -------------------------------------------------------------
// A Fellow is an NPC card (npcs.js) with a sheet on it. This file makes
// that sheet from a character and checks it. Screens: views/swfellow.js.
//
//   Campaign : state.swPlay.fellows = true (the switch, off = missing)
//              npc.fellow = { level, mp (full, null = none), now (MP left, missing = full), race, gender,
//                age, classes, languages, intro, xp, pay (do they want them),
//                from: { camp, pc, name } (the character it was made from),
//                acts: [{ r (assumed 2d result, says which row), n (name),
//                  line (what they say), src (what it was made from),
//                  do: 'hit' | 'spell' | 'heal' | 'fx' | 'check' | 'cover' | 'note',
//                  v (Success Value), power, x (added to it), crit, … }] }
//              npc.guard = name of a Guardian Fellow; its numbers and lines
//                come from the book data (state.sw.line.guards, swswarm.js)
//              state.swPlay.guardCards = names that already got a card
//
// An action has the same fields as a Guardian Fellow's, with the finished
// number in v and x. More fields: rest (rounds they sit out afterwards),
// lethal, times, most (targets), far, res, half, id (library entry), mdef.
//
// Rules: Core I p. 193–214, Core II p. 121–126, Core III p. 129–130. The
// second action of a row: Epic Treasury p. 92. Fellows can't be hurt.
// =============================================================

import { state, save, emit, readCampaign, visiting, activeCampaign } from './state.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as L from './swlibrary.js';
import * as F from './swfight.js';
import * as S from './swswarm.js';
import * as Y from './swfairy.js';
import * as T from './swline.js';
import * as Feats from './swdeclare.js';
import { on as bookOn } from './swbooks.js';
import { gameOn } from './games.js';
import { newNpc } from './npcs.js';

// ---------- the switch ----------
export const on = () => gameOn('swordworld') && !!state.swPlay?.fellows;
export function setOn(value) {
  if (value) SW.play().fellows = true; else delete SW.play().fellows;
  save('swPlay'); emit();
}

// ---------- the table ----------
/** 1d faces → assumed results: the usual one, then the one of the second action. */
export const ROWS = [{ face: '1–2', dice: [1, 2], r: [7, 6] }, { face: '3–4', dice: [3, 4], r: [8, 5] }, { face: '5', dice: [5], r: [9, 4] }, { face: '6', dice: [6], r: [10, 3] }];
export const second = () => bookOn('treasury');
/** The results that can be filled in: with Epic Treasury two for each row. */
export const results = (row) => (second() ? row.r : row.r.slice(0, 1));
export const actAt = (f, r) => f.acts.find((a) => a.r === r) || null;
export function setAct(f, r, act) {
  f.acts = f.acts.filter((a) => a.r !== r);
  if (act) f.acts.push({ ...act, r });
}
const HALVES = [[7, 6, 8, 5], [9, 4, 10, 3]];

export const blank = () => ({ level: 1, mp: 0, race: '', gender: '', age: '', classes: '', languages: '', intro: '', xp: false, pay: false, from: null, acts: [] });

/** Two entries count as the same action when they declare the same feats, or else use the same thing (Core I p. 204 and 208). */
const same = (a) => (a.src?.feats?.length ? `feats:${[...a.src.feats].sort()}` : a.do === 'cover' ? 'cover' : a.src?.id ? `${a.src.id}+${[...(a.src.techs || [])].sort()}` : `own:${L.fold(a.n)}`);
/** What the book wouldn't allow. A reminder, nothing is blocked. */
export function problems(f) {
  const out = [];
  const shown = f.acts.filter((a) => ROWS.some((row) => results(row).includes(a.r)));
  for (const half of HALVES) {
    const seen = new Map();
    for (const a of shown.filter((x) => half.includes(x.r))) {
      const k = same(a);
      if (seen.has(k)) out.push(`${a.n}: the same action can be once on 1–4 and once on 5–6 (p. 204).`);
      seen.set(k, a);
    }
  }
  if (shown.some((a) => a.gun) && !shown.some((a) => a.reload)) out.push('Someone who shoots a gun also needs “Reload bullets” in the table (p. 207).');
  return [...new Set(out)];
}

/** The same person can't be there two times. */
export function twice(n) {
  const { from } = n.fellow; if (!from || !n.party) return [];
  const it = (x) => x && x.camp === from.camp && x.pc === from.pc;
  const out = SW.party().some((c) => it({ camp: state.campaigns.active, pc: c.id })) ? [`${from.name} is also in your party. A Fellow is someone who isn't there already.`] : [];
  const other = state.npcs.find((x) => x.id !== n.id && x.party && !x.archived && it(x.fellow?.from));
  if (other) out.push(`${other.name} is made from ${from.name} too.`);
  return out;
}

// ---------- from a character ----------
/** Every character a Fellow can be made from: [{ camp, campName, pc, name, archived, level }]. */
export async function people() {
  const out = [];
  const here = activeCampaign();
  const list = (camp, pcs) => pcs.filter((c) => c.build?.done).forEach((c) => out.push({ camp: camp.id, campName: camp.name, pc: c.id, name: c.name, archived: !!c.archived, level: B.adventurerLevel(c.build) }));
  list(here, state.swPlay?.pcs || []);
  for (const camp of state.campaigns.list.filter((c) => c.id !== here.id)) list(camp, (await readCampaign(camp.id))?.swPlay?.pcs || []);
  return out;
}
/** Run fn(character) in the campaign they belong to. For reading only. null: they are gone. */
export async function withPc({ camp, pc }, fn) {
  const run = () => { const c = state.swPlay?.pcs.find((x) => x.id === pc); return c?.build?.done ? fn(c) : null; };
  if (camp === state.campaigns.active) return run();
  const data = state.campaigns.list.some((c) => c.id === camp) && await readCampaign(camp);
  return data ? visiting(camp, data, run) : null;
}

const five = (n) => (n == null ? null : Math.round(n / 5) * 5); // p. 205
const NO_FEATS = ['metamagic-accuracy', 'multi-action', 'double-cast', 'snipe', 'plunder'];
const TECHS = { "cat's eyes": { acc: 1 }, 'bear muscle': { dmg: 2 }, daemonfinger: { acc: 1 }, 'giant arms': { dmg: 2 } };
const TECH_MP = 3; // Core II p. 98
const NOT_FOR_FELLOWS = /^(summon|instant (undead|golem)|unsummon|create (undead|golem))/i; // Core II p. 126

const knows = (d, id) => d.known.some((k) => k.id === id);
const learned = (b, cls) => String(b.learned?.[cls] || '').split('\n').map((s) => s.trim()).filter(Boolean).map((n) => L.byName(cls, n)?.of).filter(Boolean);
const used = (a) => B.book().weaponCats.find((c) => c.name === a.mode.cat)?.use || 'melee';
/** What a feat does besides the numbers that are already in the row. A Fellow is never hurt, so the cost to itself is left out. */
const rest = (id) => Feats.describe({ id }, { ...Feats.FEATS[id], acc: 0, dmg: 0, crit: 0, cast: 0, targets: 0, mp: 0, half: false, magic: false, lethal: false, fixed: 0, risk: null, foe: null, self: 0, many: false, far: false, lasts: false });

/** Two or three blows in one action: { times, acc, name }, or null (Core I p. 210). Two weapons count only when they are the same. */
function combo(d, a) {
  if (a.magic || used(a) !== 'melee') return null;
  const fist = a.mode.cat === 'Wrestling' && /^1H/.test(a.mode.stance);
  const chain = fist && a.cls === 'Grappler' && knows(d, 'chain-attack');
  const pair = knows(d, 'dual-wielding') && /^1H(?!#)/.test(a.mode.stance) && (fist || new Set(d.attacks.filter((x) => x.item.id === a.item.id && x.mode.stance === a.mode.stance).map((x) => x.uid)).size > 1);
  if (!chain && !pair) return null;
  return { times: 1 + chain + pair, acc: pair && !knows(d, 'dual-technique') ? -2 : 0, name: [pair && 'Dual Wielding', chain && 'Chain Attack'].filter(Boolean).join(' + ') };
}

/**
 * Everything this character could have in the table:
 * [{ id, group, name, why (can't be used), feats: [feat], techs: [entry], combo, room (see fits), of }]
 */
export function options(c) {
  const b = c.build; const d = B.derive(b);
  const out = [];
  const aims = knows(d, 'targeting');
  const add = (group, id, name, of, more = {}) => out.push({ group, id, name, of, feats: [], techs: [], room: (ids) => Feats.counts(d, ids) <= Feats.limit(d), ...more });
  const techs = learned(b, 'Enhancer').filter((e) => e.kind === 'technique');

  for (const a of d.attacks.filter((x) => !x.why || b.free)) {
    const far = used(a) !== 'melee';
    const why = far && !aims ? 'needs the feat Targeting (p. 206)' : '';
    const feats = Feats.forAttack(d, a, { melee: !far }).filter((f) => !NO_FEATS.includes(f.id));
    if (a.power != null) add('Attacks', `w:${a.key}`, a.name, a, { why, feats, techs, combo: combo(d, a) });
    else for (const e of L.rows().filter((r) => r.sec === 'spells' && /bullet/i.test(r.of.tar || '') && r.of.rolls && L.caster(b, r.of)).map((r) => r.of)) add('Attacks', `w:${a.key}|${e.id}`, `${a.name}, ${e.name}`, a, { why, bullet: e, feats: F.heals(e, e.rolls[0]) ? [] : feats });
  }
  if (out.some((o) => o.bullet)) add('Attacks', 'reload', 'Reload bullets', null);

  for (const m of d.magic) {
    const god = m.cls === 'Priest' ? L.godOf(b) : '';
    for (const { of: e } of L.search({ sec: 'spells', cls: m.cls, can: (x) => !!L.caster(b, x), ...(god ? { group: L.MINE, god } : {}) })) {
      if (/bullet/i.test(e.tar || '') || NOT_FOR_FELLOWS.test(e.name)) continue;
      const s = F.spread(e); const hurts = !!e.table || !!e.rolls?.some((x) => !F.heals(e, x));
      const feats = Feats.forSpell(d, e, { hurts, area: !!s.area, before: false }).filter((f) => !NO_FEATS.includes(f.id));
      add(m.magic || m.cls, `s:${e.id}`, e.name, e, { magic: m, feats, why: s.area && /shot/i.test(F.reach(e.range).form) && !aims ? 'needs the feat Targeting (p. 206)' : '' });
    }
  }
  if (b.classes[Y.CLS] && !out.some((o) => o.magic?.cls === Y.CLS)) add('Fairy Magic', 'fairy', 'Fairy Magic', null, { why: 'needs a gem and the elements of the day on the character sheet' });
  for (const k of d.checks.filter((x) => x.kind !== 'contest')) {
    const name = k.cls === 'Adventurer' || k.name.includes(k.cls) ? k.name : `${k.cls} ${k.name}`;
    add('Checks', `c:${k.key}`, `${name.replace(/ \([^)]*\)$/, (s) => (s.includes(k.cls) ? '' : s))} check`, k);
  }
  if (knows(d, 'cover-i') || knows(d, 'cover-ii')) add('Other', 'cover', 'Cover I', d, { techs });
  for (const cls of ['Bard', 'Alchemist', 'Geomancer', 'Tactician']) for (const e of learned(b, cls)) add('Other', `l:${e.id}`, e.name, e, { cls, bard: L.bardic(b, e) });
  // Two classes can bring the same check, two hands the same weapon: once is enough.
  return out.filter((o, i) => out.findIndex((x) => x.id === o.id || (x.group === o.group && x.name === o.name && x.of?.acc === o.of?.acc && x.of?.extra === o.of?.extra && x.of?.sv === o.of?.sv)) === i);
}
/** Can this feat be declared together with these? */
export const fits = (o, ids, id) => !ids.some((x) => Feats.clash(x, id)) && o.room([...ids, id]);

/** One action of the table. o: from options(), r: the assumed result, pick: { feats, techs, combo } */
export function make(c, o, r, pick = {}) {
  const d = B.derive(c.build);
  const ids = (pick.feats || []).filter((id) => o.feats.some((f) => f.id === id));
  const techs = o.techs.filter((e) => (pick.techs || []).includes(e.id));
  const src = { id: o.id, feats: ids, techs: techs.map((e) => e.id), ...(pick.combo && o.combo && !ids.length ? { combo: true } : {}) };
  const f = Feats.combine(ids, { magic: Math.max(0, ...d.magic.map((m) => m.power)) });
  const sum = (parts) => parts.reduce((n, [, x]) => n + x, 0);
  const names = f.names.length ? ` with ${f.names.join(' and ')}` : '';
  const say = ids.map(rest).filter(Boolean);
  const skip = ids.filter((id) => Feats.FEATS[id].risk).length;
  const tech = techs.map((e) => TECHS[L.fold(e.name)] || null);
  const techMp = techs.length * TECH_MP;
  const techText = techs.filter((e, i) => !tech[i]).map((e) => `${e.name}: ${e.sum}`);
  const clean = (a) => Object.fromEntries(Object.entries({ ...a, src }).filter(([, v]) => v !== '' && v !== undefined && v !== false && v !== null));
  const text = (...parts) => parts.flat().filter(Boolean).join('. ');

  if (o.id === 'reload') return clean({ do: 'note', n: o.name, reload: true });
  if (o.id === 'cover') return clean({ do: 'cover', n: `Cover I${techs.length ? `, ${techs.map((e) => e.name).join(', ')}` : ''}`, def: d.stats.def.value, mdef: Math.ceil(d.stats.hp.value / 5), mp: techMp || undefined, most: knows(d, 'guardian-ii') ? 5 : knows(d, 'guardian-i') ? 3 : undefined, text: text(techText) });
  if (o.id.startsWith('c:')) return clean({ do: 'check', n: o.name, v: o.of.sv + r, cls: o.of.cls, kind: o.of.kind === 'check' ? undefined : o.of.kind });

  if (o.id.startsWith('w:')) {
    const a = o.of; const e = o.bullet; const x = e?.rolls[0]; const healing = e && F.heals(e, x);
    const more = src.combo ? o.combo : null;
    const crit = SW.weaponCrit(B.asWeapon(a), f.crit + f.one.crit + (x && Math.abs(+x.crit.replace('±', '')) < 5 ? +x.crit.replace('±', '') : 0));
    const cat = used(a);
    const range = a.range ? F.reach(a.range).n : cat === 'melee' ? 0 : 1;
    const acc = a.acc + sum(f.acc) + (f.foe?.x.foe.acc || 0) + tech.reduce((n, t) => n + (t?.acc || 0), 0) + (more?.acc || 0);
    return clean({
      do: healing ? 'heal' : 'hit', n: `${o.name}${names}${techs.length ? `, ${techs.map((t) => t.name).join(', ')}` : ''}${more ? `, ${more.name}` : ''}`,
      v: healing ? undefined : acc + (f.fixed ?? r), power: five(x ? x.power : a.power),
      x: a.extra + (healing ? 0 : sum(f.dmg) + sum(f.one.dmg) + (f.foe?.x.foe.dmg || 0) + tech.reduce((n, t) => n + (t?.dmg || 0), 0)), crit: healing ? undefined : crit,
      times: more?.times, most: f.targets > 1 ? f.targets : undefined, far: range, magic: a.magic, type: e?.type, gun: !!e, lethal: !!f.one.lethal, pierce: f.one.pierce ? f.one.pierce.x.pierce + 1 : undefined,
      prone: a.item.family === 'throw', mp: ((e ? L.mpCost(e) || 0 : 0) + techMp) || undefined, rest: skip || undefined,
      text: text(say, e && L.mpCost(e) == null ? `costs ${e.cost}` : '', techText),
    });
  }

  if (o.id.startsWith('s:')) {
    const e = o.of; const m = o.magic; const x = e.rolls?.[0]; const s = F.spread(e); const healing = x && F.heals(e, x);
    const mp = L.mpCost(e); const crit = x && /^\d+$/.test(x.crit) ? SW.finalCrit(+x.crit, f.crit) : undefined;
    const lasts = F.lasts(e);
    return clean({
      do: healing ? 'heal' : x ? 'spell' : e.table ? 'note' : 'fx', id: e.id, n: `${e.name}${names}`, v: m.cast + sum(f.cast) + r,
      power: x?.power, x: x ? m.power : undefined, crit, res: x && !healing && e.res && !/can.t|n\/a|optional/i.test(e.res) ? (/^fort/i.test(e.res) ? 'fort' : 'will') : undefined, half: /half/i.test(e.res || ''),
      mp: mp == null ? undefined : f.half ? Math.ceil(mp * f.mp / 2) : mp * f.mp, many: f.many || s.multi, area: s.area && !f.alone, most: s.area && s.max < 99 && !f.alone ? s.max : undefined, self: s.max === 0,
      far: F.reach(e.range).n + (f.far ? 1 : 0), type: e.type, rounds: lasts === undefined ? undefined : f.lasts && lasts ? lasts * 2 : lasts ?? 99,
      text: text(x ? '' : e.sum, mp == null ? `costs ${e.cost}` : '', say),
    });
  }

  // A song, evocation, Aspect or Stratagem: in words, you apply it yourself.
  const e = o.of; const x = e.rolls?.[0];
  const sv = { Bard: 'Performance', Alchemist: 'Evocation' }[o.cls]; const k = d.checks.find((y) => y.name.startsWith(sv || '-'));
  if (o.bard && x) return clean({ do: F.heals(e, x) ? 'heal' : 'spell', id: e.id, n: e.name, v: o.bard.power + r, power: x.power, x: o.bard.power, crit: /^\d+$/.test(x.crit) ? +x.crit : undefined, res: F.heals(e, x) || !/neg|half/i.test(e.res || '') ? undefined : 'will', half: /half/i.test(e.res || ''), far: 2, type: e.type });
  return clean({ do: 'note', id: e.id, n: e.kind === 'spellsong' ? `Play ${e.name}` : e.name, v: k ? k.sv + r : undefined, text: text(e.sum, e.cards ? `the card (${e.cards}) comes from your characters` : '') });
}

/** The upper half of the sheet, from the character. */
export function details(c, camp = state.campaigns.active) {
  const b = c.build; const d = B.derive(b);
  return {
    level: d.level, mp: d.stats.mp.value, race: d.race?.name || '', gender: b.info?.gender || '', age: b.info?.age || '',
    classes: d.cls.map((x) => `${x.name} ${x.level}`).join(', '), languages: B.languages(b).list.map((l) => l.name).join(', '),
    from: { camp, pc: c.id, name: c.name },
  };
}
/** A table to start from: what they do best, never the same thing twice in one half. */
export function suggest(c) {
  const all = options(c).filter((o) => !o.why);
  const build = (o, r, pick) => make(c, o, r, pick);
  const worth = (o) => { const a = build(o, 7); return (a.power ?? 0) + (a.x || 0) * 2 + (a.v || 0); };
  const best = (list) => [...list].sort((a, b) => worth(b) - worth(a));
  const hits = best(all.filter((o) => o.id.startsWith('w:') && (!o.bullet || build(o, 7).do === 'hit') && o.of.cls));
  const spells = all.filter((o) => o.id.startsWith('s:')).map((o) => ({ o, a: build(o, 7) })).filter(({ a }) => a.mp != null && a.mp <= Math.max(3, (B.derive(c.build).stats.mp.value || 0) / 3));
  const bolts = best(spells.filter(({ a }) => a.do === 'spell' && a.far > 0 && !a.area).map((x) => x.o)); const heals = [...best(spells.filter(({ a }) => a.do === 'heal').map((x) => x.o)), ...all.filter((o) => o.bullet && build(o, 7).do === 'heal')];
  const checks = all.filter((o) => o.id.startsWith('c:') && !/monster|initiative/i.test(o.name)).sort((a, b) => b.of.sv - a.of.sv);
  const fighter = Object.keys(c.build.classes).some((n) => B.classByName(n)?.kind === 'warrior');
  const main = (fighter ? hits[0] : bolts[0]) || hits[0] || bolts[0];
  const gun = main?.bullet && all.find((o) => o.id === 'reload');
  // Feats that make one attack better, the strongest first.
  const strikes = fighter && main && !gun ? main.feats.filter((f) => (Feats.FEATS[f.id].dmg > 0 && Feats.FEATS[f.id].one) || Feats.FEATS[f.id].acc > 0 || Feats.FEATS[f.id].lethal).sort((a, b) => (Feats.FEATS[b.id].dmg || 0) - (Feats.FEATS[a.id].dmg || 0)).map((f) => [main, { feats: [f.id] }]) : [];
  const help = [heals[0], ...checks.slice(0, 2), bolts.find((o) => o !== main)].filter(Boolean).map((o) => [o]);
  const [first, next] = strikes[0] ? strikes : [[main, { combo: true }]];
  const table = [[7, main], [8, ...(gun ? [gun] : help[0] || next || [])], [9, ...first], [10, ...((heals[0] ? help[0] : help[1] || help[0]) || [strikes[0] ? main : hits.find((o) => o !== main)])]];
  return table.filter(([, o]) => o).map(([r, o, pick]) => ({ ...build(o, r, pick), r }));
}
/** Recalculate a sheet after the character grew. Lines and typed actions stay. Returns names that can't be used any more. */
export function refresh(f, c) {
  const all = options(c); const lost = [];
  Object.assign(f, details(c, f.from.camp));
  f.acts = f.acts.map((a) => {
    if (!a.src?.id) return a;
    const o = all.find((x) => x.id === a.src.id);
    if (!o) { lost.push(a.n); return a; }
    return { ...make(c, o, a.r, a.src), r: a.r, ...(a.line ? { line: a.line } : {}) };
  });
  return lost;
}

// ---------- in a fight (swfight.js) ----------
/** Everyone with a sheet, those who travel with you first. */
export const everyone = () => state.npcs.filter((n) => n.fellow && !n.guard && !n.archived).sort((a, b) => !!b.party - !!a.party);
export const mpNow = (f) => Math.min(f.mp || 0, f.now ?? f.mp ?? 0);
/** A Fellow as swfight.js wants them. An attack without its numbers is something you play out by hand. */
export function asFighter(n) {
  const f = n.fellow; const open = ROWS.flatMap(results);
  const acts = f.acts.filter((a) => open.includes(a.r)).map(({ src, ...a }) => {
    if (['hit', 'spell'].includes(a.do) && (a.power == null || a.v == null)) return { ...a, do: 'note', power: undefined, x: undefined, text: [a.power != null && `Power ${a.power} ${SW.signed(a.x || 0)}`, a.text].filter(Boolean).join('. ') };
    if (a.do === 'heal' && a.power == null && !a.x) return { ...a, do: 'note' };
    if (a.do === 'check' && a.v == null) return { ...a, do: 'note' };
    return ['hit', 'spell', 'heal'].includes(a.do) ? { ...a, x: a.x || 0, flat: true } : a;
  });
  return { npc: n.id, n: n.name, mp: mpNow(f), max: f.mp || 0, acts: JSON.parse(JSON.stringify(acts)) };
}

// ---------- the Guardian Fellows ----------
/** The guardian behind a card, if you may see it: the book is on and one of its relics found. */
export const guardOf = (n) => (n.guard && gameOn('swordworld') && T.active() && S.met().find((g) => g.n === n.guard)) || null;
export const guardCard = (name) => state.npcs.find((n) => n.guard === name) || null;
/** A card nobody has used yet. */
const untouched = (n) => !n.updatedAt && !n.toward && !n.archived && !n.notes && !state.log.some((e) => e.who === `npc:${n.id}`) && state.dialogue?.npcId !== n.id;

/** Give each guardian you have met a card, once. again: also when you deleted it. Returns the new cards. */
export function syncGuards(again = '') {
  if (!gameOn('swordworld') || !T.active() || !state.swPlay?.line) return [];
  const met = S.met(); const had = state.swPlay.guardCards || [];
  // A relic ticked by mistake: the card goes away with it, unless you did something with it.
  const gone = state.npcs.filter((n) => n.guard && !met.some((g) => g.n === n.guard) && untouched(n));
  const made = [];
  for (const g of met) {
    if (guardCard(g.n) || (had.includes(g.n) && g.n !== again)) continue;
    const own = state.npcs.find((n) => n.name.trim().toLowerCase() === g.n.toLowerCase());
    const n = own || { ...newNpc(g.n), role: `Guardian Fellow, ${g.about}`, party: true };
    n.guard = g.n;
    if (!own) state.npcs.push(n);
    made.push(n);
  }
  if (!made.length && !gone.length) return made;
  state.npcs = state.npcs.filter((n) => !gone.includes(n));
  state.swPlay.guardCards = [...new Set([...had.filter((x) => !gone.some((n) => n.guard === x)), ...made.map((n) => n.guard)])];
  save('npcs', 'swPlay');
  return made;
}
