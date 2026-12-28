// =============================================================
// swloot.js — loot from Sword World fights (v0.8.30)
// -------------------------------------------------------------
// What a won fight gives, until someone takes it, and a list of
// what everyone took. No screen code here.
//
//   Campaign : state.swPlay.loot = [{ id, fight, from, ts, name, n,
//              worth (G each, null = unknown), kind ('Red A', for material
//              cards), to (name of who took it), gone (left behind),
//              shard (id of who took it or 'bag', for Abyss Shards) }]
//   In a character's gear it is an item of its own with `fight`, so that
//   "Not over yet" can take it back.
// =============================================================

import { state, save, emit } from './state.js';
import { uid, rollDie } from './rng.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import { gain, take, have } from './swabyss.js';
import * as BAG from './swbag.js';

const KEEP = 200; // how many taken things stay in the list

/** "Gem (1,200G / Gold A) x 1d" → { name, n, worth, kind, rolled }. The number of things is rolled here. */
export function parseLoot(text, die = () => rollDie(6)) {
  let s = String(text).trim(); let n = 1; let rolled = '';
  const many = s.match(/\s*[x×]\s*(\d+)\s*(d)?\s*$/i);
  if (many) {
    s = s.slice(0, many.index);
    n = many[2] ? Array.from({ length: +many[1] }, die).reduce((a, x) => a + x, 0) : +many[1];
    if (many[2]) rolled = `${many[1]}d`;
  }
  const price = s.match(/\s*\(([\d,]+)\s*G?\s*(?:[/\s]\s*([^()]*?))?\s*\)?\s*$/i);
  if (!price) return { name: s, n, worth: null, kind: '', rolled };
  const kind = (price[2] || '').replace(/^[-–—]$/, '');
  return { name: s.slice(0, price.index), n, worth: +price[1].replace(/,/g, ''), kind, rolled };
}
/** Split a list of loot at the commas and semicolons outside brackets. */
export const splitLoot = (text) => String(text).split(/[,;]\s+(?![^(]*\))/).map((x) => x.trim()).filter(Boolean);

const entry = (text, more, die) => { const { rolled, ...x } = parseLoot(text, die); return { id: uid(), ...x, ...more }; };

/** Everything found so far. The first time, fights already in the log are read too (up to v0.8.29 loot was only written there). */
export function loot() {
  const p = SW.play();
  if (!p.loot) {
    p.loot = state.log.filter((e) => e.kind === 'fight' && e.mark === 'end').flatMap((e) => {
      const line = e.body.split('\n').find((l) => l.startsWith('Loot: '));
      return line ? splitLoot(line.slice(6)).map((x) => entry(x, { fight: e.fight, from: '', ts: e.ts })) : [];
    });
    if (p.loot.length) save('swPlay');
  }
  return p.loot;
}
export const waiting = () => loot().filter((x) => !x.to && !x.gone);
export const taken = () => loot().filter((x) => x.to).reverse();

/** Add what a fight gave. list: [{ name, items: [text] }]. Returns the texts with the rolled numbers. die(name): the dice for one of them. */
export function collect(fight, list, die = () => rollDie(6)) {
  const all = loot();
  const out = list.flatMap((g) => g.items.flatMap(splitLoot).map((x) => entry(x, { fight, from: g.name, ts: Date.now() }, () => die(`${g.name}: ${x}`))));
  all.push(...out);
  const old = all.filter((x) => x.to || x.gone);
  if (old.length > KEEP) { const drop = new Set(old.slice(0, old.length - KEEP)); SW.play().loot = all.filter((x) => !drop.has(x)); }
  return out;
}
/** The fight isn't over after all: its loot goes, also from the gear. */
export function takeBack(fight) {
  const p = SW.play();
  if (!loot().some((x) => x.fight === fight)) return;
  // Abyss Shards sit in a stack with others. They may have been handed on since, so look with whoever took them first.
  for (const x of p.loot.filter((y) => y.fight === fight && y.shard)) {
    const id = B.book().gear.find((g) => g.name === x.name)?.id;
    let left = x.n;
    for (const place of [x.shard, 'bag', ...p.pcs.map((c) => c.id)]) {
      if (place === 'bag') { left -= BAG.takeOut(id, left); continue; }
      const c = p.pcs.find((y) => y.id === place);
      const n = c?.build ? Math.min(left, have(c.build, id)) : 0;
      if (n) { take(c.build, id, n); B.touch(c); left -= n; }
    }
  }
  p.loot = p.loot.filter((x) => x.fight !== fight);
  if (p.bag) p.bag.gear = p.bag.gear.filter((g) => g.fight !== fight);
  for (const c of p.pcs) if (c.build?.gear?.some((g) => g.fight === fight)) { c.build.gear = c.build.gear.filter((g) => g.fight !== fight); B.touch(c); }
}

/** Sword World characters who can carry something. */
export const takers = () => SW.party().filter((c) => c.build?.done);
export const label = (x) => `${x.name}${x.n > 1 ? ` ×${x.n}` : ''}`;
export const about = (x) => [x.worth == null ? '' : `${x.worth.toLocaleString('en-US')}G${x.n > 1 ? ' each' : ''}`, x.kind, x.from].filter(Boolean).join(' · ');

/** Take n of something out of the pile, as an entry of its own. */
function part(x, n) {
  const k = Math.max(1, Math.min(n, x.n));
  if (k === x.n) return x;
  x.n -= k;
  const y = { ...x, id: uid(), n: k };
  const all = loot(); all.splice(all.indexOf(x) + 1, 0, y);
  return y;
}
/** c: a character, or null for the party bag. */
function hand(id, c, n) {
  const x = loot().find((y) => y.id === id);
  if (!x || x.to || (c && !c.build)) return;
  const y = part(x, n ?? x.n);
  y.to = c ? c.name : 'Party bag';
  // Abyss Shards are something the app counts, so they stay that.
  const known = y.name === 'Abyss Shard' && B.book()?.gear.find((g) => g.name === y.name);
  if (known) { if (c) gain(c.build, known.id, y.n); else BAG.add({ id: known.id, qty: y.n }); y.shard = c ? c.id : 'bag'; return; }
  const id2 = `own-${uid()}`;
  const g = {
    uid: uid(), id: id2, qty: y.n, found: true, paid: 0, fight: y.fight,
    // Loot sells for its full price, so it is kept as `sell`.
    custom: { id: id2, name: y.name, kind: 'item', group: 'Loot', ...(y.worth ? { sell: y.worth } : {}), note: [y.worth == null ? '' : `Loot worth ${y.worth.toLocaleString('en-US')}G`, y.kind].filter(Boolean).join(', '), src: y.from || 'A fight' },
  };
  if (c) c.build.gear.push(g); else BAG.add(g);
}
/** pcId: a character's id, or 'bag'. */
export function give(ids, pcId, n) {
  const c = pcId === 'bag' ? null : SW.play().pcs.find((x) => x.id === pcId);
  if (c === undefined) return;
  ids.forEach((id) => hand(id, c, n));
  if (c) B.touch(c);
  save('swPlay'); emit();
}
export function drop(id, n) { const x = loot().find((y) => y.id === id); if (x) part(x, n).gone = true; save('swPlay'); emit(); }
