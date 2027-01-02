// =============================================================
// views/swgear.js — the Gear screen: items and equipment (v0.8.74)
// -------------------------------------------------------------
// Laid out like the menu of an old console RPG. "Items" lists what a
// character, the party bag or everyone has, with what you can do with
// the one under the cursor. "Equip" shows every place on the body, what
// fits there, and which numbers would change before you put it on.
//
// Rules live in ../swbag.js (who has what) and ../swbuilder.js (what is
// worn). Where the cursor stands is in ui.gear and is never saved.
// =============================================================

import { ui, save, emit } from '../state.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as I from '../swbag.js';
import * as U from '../swuse.js';
import { waiting } from '../swloot.js';
import { itemBody, itemLine, itemOptions, openShop, onChange as buildChange } from './swbuilder.js';
import { bagCards, openPurse, openAdd, act } from './swbag.js';
import { openUse, stoneNote } from './swuse.js';
import { gemNote, gemPart } from './swfairy.js';
import { nameGem, settled } from '../swfairy.js';
import * as H from '../swgems.js';
import { swordCard } from './swforms.js';
import { lootCard } from './swloot.js';
import { star } from './swfavs.js';
import { lossNote } from './swdisgrace.js';
import { esc, sheet, closeSheet } from '../ui.js';

const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const times = (n) => (n > 1 ? ` ×${n}` : '');
const gearOf = (place) => (place === 'bag' ? I.bag().gear : pcBy(place).build.gear);
/** The gems in a Gem Case, as pictures after its name. */
const gemsIn = (place, g) => { const s = H.pictures(gearOf(place), g); return s && ` <span class="gem-row">${s}</span>`; };
const pcBy = (id) => SW.play().pcs.find((c) => c.id === id);

// Category: [id, icon, name, the types of ../swbag.js in it]
const CATS = [
  ['all', '🎒', 'Everything'], ['use', '🧪', 'To use up', ['use']], ['weapon', '⚔️', 'Weapons and ammunition', ['weapon', 'ammo']],
  ['armor', '🛡️', 'Armor and shields', ['armor']], ['accessory', '💍', 'Accessories', ['accessory']],
  ['tool', '🧰', 'Tools and other things', ['tool', 'material', 'mount']], ['loot', '💎', 'Loot to sell', ['loot']],
];
const ICONS = { use: '🧪', weapon: '⚔️', ammo: '🏹', armor: '🛡️', accessory: '💍', tool: '🧰', material: '🪨', mount: '🐎', loot: '💎' };
const icon = (g) => (H.isGem(g) ? `<span class="gem-row">${H.ICONS[g.fairy] || '💎'}</span>` : ICONS[I.typeOf(B.itemOf(g))] || '🧰');

/**
 * Where the cursor stands:
 * { pc, mode: 'items' | 'equip', who: 'me' | 'bag' | 'all', cat, place, uid, ask: '' | 'give' | 'sell', n, slot, pick }
 */
function at() {
  const c = SW.pc();
  if (ui.gear?.pc !== c.id) ui.gear = { mode: ui.gear?.mode || 'items', cat: 'all', slot: '', pc: c.id, who: 'me', n: 1 };
  if (ui.gear.who === 'bag' && !I.isOn()) ui.gear.who = 'me';
  return ui.gear;
}
const set = (x) => { Object.assign(at(), x); emit(); };

// =============================================================
// The screen
// =============================================================
export function render() {
  const c = SW.pc(); const s = at();
  I.people().forEach((x) => settled(x.build)); // gems from before v0.8.87
  B.splitWorn(c.build); // characters from before v0.8.23 could have a whole stack in one place
  const mode = (id, label) => `<button class="grow" data-act="gearMode" data-id="${id}" aria-pressed="${s.mode === id}">${label}</button>`;
  return `<div class="jr"><div class="jr-top"><div class="win jr-row">${mode('items', 'Items')}${mode('equip', 'Equip')}</div>${moneyWindow(c, s)}</div>
    ${s.mode === 'equip' ? equipMode(c, s) : itemsMode(c, s)}
    <div class="row"><button class="grow" data-act="gearShop">🛒 Shop</button><button class="grow" data-act="gearAdd">＋ Add found item</button></div></div>
  ${s.mode === 'items' && s.who !== 'me' && I.isOn() ? bagCards() : ''}
  ${waiting().length ? lootCard() : ''}${swordCard(c.build)}`;
}

function moneyWindow(c, s) {
  if (s.mode === 'items' && s.who !== 'me' && I.isOn()) return `<button class="win jr-money" data-act="gearPurse" aria-label="Party purse, ${G(I.bag().g)}. Put in or take out"><span class="dim">Purse</span> <b>${G(I.bag().g)}</b> <span class="dim" aria-hidden="true">±</span></button>`;
  const m = B.money(c.build);
  return `<button class="win jr-money" data-act="handOpen" data-id="money" aria-label="Money ${G(m.left)}. Change it"><span class="dim">Money</span> <b class="${m.left < 0 ? 'down' : ''}">${G(m.left)}</b>${m.rep || m.repSpent ? ` <span class="dim">Reputation</span> <b>${m.repLeft}</b>` : ''} <span class="dim" aria-hidden="true">✎</span></button>`;
}

const cursor = (on) => `<span class="cur" aria-hidden="true">${on ? '▶' : ''}</span>`;
const line = (attrs, on, body) => `<button class="jr-line" ${attrs} aria-pressed="${on}">${cursor(on)}${body}</button>`;

// ---------- items ----------
const placesOf = (c, s) => (s.who === 'all' ? I.places() : [s.who === 'bag' ? 'bag' : c.id]);

function itemsMode(c, s) {
  const owner = (who, id, label) => `<button data-act="gearWho" data-who="${who}" data-id="${esc(id)}" aria-pressed="${s.who === who && (who !== 'me' || id === c.id)}">${esc(label)}</button>`;
  const types = CATS.find(([id]) => id === s.cat);
  const lists = I.listed(placesOf(c, s)).filter((t) => !types[3] || types[3].includes(t.type));
  const rows = lists.flatMap((t) => t.rows);
  const row = rows.find((r) => r.held.some((h) => h.place === s.place && h.g.uid === s.uid)) || rows[0];
  const held = row && (row.held.find((h) => h.place === s.place && h.g.uid === s.uid) || row.held[0]);
  const tag = (r) => (s.who === 'all' ? [...new Set(r.held.map((h) => (h.place === 'bag' ? 'Bag' : I.placeName(h.place))))].join(', ') : '');
  const worn = (r) => (r.held.some((h) => h.g.eq) ? ' <span class="mark" title="In use">E</span>' : '');
  return `<div class="jr-tabs"><div class="win jr-row wrap">${I.people().map((x) => owner('me', x.id, x.name)).join('')}${I.isOn() ? owner('bag', 'bag', 'Bag') : ''}${I.places().length > 1 ? owner('all', 'all', 'Everyone') : ''}</div>
    <div class="win jr-row">${CATS.map(([id, ic, name]) => `<button class="grow jr-ic" data-act="gearCat" data-id="${id}" aria-pressed="${s.cat === id}" aria-label="${name}">${ic}</button>`).join('')}</div></div>
  <div class="jr-two"><div class="win jr-list" data-keep="items ${esc(`${s.pc} ${s.who} ${s.cat}`)}">
    ${lists.map((t) => `<p class="dim">${t.label}</p>${t.rows.map((r) => line(`data-act="gearItem" data-place="${esc(r.held[0].place)}" data-id="${esc(r.held[0].g.uid)}"`, r === row,
    `<span aria-hidden="true">${icon(r.held[0].g)}</span><span class="grow">${esc(r.name)}${gemsIn(r.held[0].place, r.held[0].g)}${worn(r)}${tag(r) ? `<br><span class="mark">${esc(tag(r))}</span>` : ''}</span><b>${r.n > 1 ? `×${r.n}` : ''}</b>`)).join('')}`).join('')
    || `<p class="dim">${types[2]}</p><p>${s.cat !== 'all' ? 'Nothing here.' : s.who === 'bag' ? 'The bag is empty. Pick an item from someone and tap Give to put it here.' : 'Nothing yet.'}</p>`}</div>
  <div class="win jr-info">${row ? itemInfo(c, s, row, held) : '<p class="dim">Pick an item to see what you can do with it.</p>'}</div></div>`;
}

const wearable = (c, g) => B.outfit(c.build).filter((r) => B.markFor(c.build, g, r.id));

/** What the item under the cursor is, and what you can do with it. */
function itemInfo(c, s, row, { place, g }) {
  const item = B.itemOf(g); const have = g.qty || 1; const n = Math.min(s.n || 1, have);
  const why = I.blocked(place, g);
  const where = `${I.placeName(place)}${g.eq ? `, ${typeof g.eq === 'string' ? esc(g.eq.toLowerCase()) : 'in use'}` : ''}${have > 1 ? `, ${have} of them` : ''}`;
  const notes = [stoneNote(g), gemNote(g)].filter(Boolean).join(', ');
  const btn = (name, label, more = '') => `<button class="grow" data-act="${name}" ${more}>${label}</button>`;
  const to = I.places().filter((p) => p !== place);
  const gems = H.inside(gearOf(place), g).length;
  const along = (text) => (gems ? `<p class="dim">${text}</p>` : '');
  const many = have > 1 ? `<div class="jr-row"><span class="grow">How many of ${have}</span>${btn('gearN', '−', `data-d="-1" aria-label="One less" ${n <= 1 ? 'disabled' : ''}`)}<b class="jr-n">${n}</b>${btn('gearN', '＋', `data-d="1" aria-label="One more" ${n >= have ? 'disabled' : ''}`)}${btn('gearN', 'All', `data-d="${have}"`)}</div>` : '';
  const back = btn('gearAsk', '‹ Back', 'data-id=""');
  const use = U.useOf(g);
  const acts = !why && s.ask === 'give' ? `${many}<div class="jr-acts">${to.map((p) => btn('gearGive', `To ${esc(p === 'bag' ? 'the bag' : I.placeName(p))}`, `data-id="${esc(p)}"`)).join('')}${back}</div>${along('The gems inside go along.')}`
    : !why && s.ask === 'sell' ? `${many}<div class="jr-acts">${btn('gearSell', `Sell for ${G(I.price(g) * n)}${place === 'bag' ? ', into the purse' : ''}`)}${btn('gearGone', 'Used up or lost')}${place !== 'bag' && !g.found ? btn('gearUnbuy', `Undo the purchase (${G(B.unitPrice(g) * n)} back)`) : ''}${back}</div>${lossNote(place === 'bag' ? pcBy(g.owner)?.build : pcBy(place).build, g, n)}${along('The gems inside stay, as loose gems.')}`
      : `<div class="jr-acts">${use ? btn('gearUse', use.stone ? 'Use its points' : 'Use') : ''}
        ${g.eq ? (g.sword ? '' : btn('gearOff', 'Take off')) : wearable(c, g).length ? btn('gearTry', 'Equip') : ''}
        ${why ? '' : `${to.length ? btn('gearAsk', 'Give', 'data-id="give"') : ''}${btn('gearAsk', 'Sell', 'data-id="sell"')}`}${btn('gearMore', 'Details')}</div>
        ${why && !g.eq ? `<p class="dim">${esc(why)}</p>` : ''}`;
  return `<div class="jr-row"><span class="jr-pic" aria-hidden="true">${icon(g)}</span><span class="grow"><b>${esc(item.name)}</b><br><span class="dim">${esc(where)}${notes ? `, ${esc(notes)}` : ''}</span></span>${place === c.id ? star('gear', g.uid, item.name) : ''}</div>
    ${row.held.length > 1 ? `<div class="jr-acts">${row.held.map((h) => `<button data-act="gearItem" data-place="${esc(h.place)}" data-id="${esc(h.g.uid)}" aria-pressed="${h.g === g}">${esc(h.place === 'bag' ? 'Bag' : I.placeName(h.place))}${times(h.n)}${h.g.eq ? ' <span class="mark">E</span>' : ''}</button>`).join('')}</div>` : ''}
    <p>${[itemLine(item), item.note, item.desc].filter(Boolean).map(esc).join('<br>') || '<span class="dim">Nothing more is written about it.</span>'}</p>${s.ask ? '' : gemPart(place, g)}${acts}`;
}

// ---------- equip ----------
function equipMode(c, s) {
  const rows = B.outfit(c.build);
  const slot = rows.find((r) => r.id === s.slot) || rows[0];
  const list = I.fitting(c, slot.id);
  const pick = list.find((x) => x.g.uid === s.pick) || list[0];
  const by = (x) => (x.g === slot.g ? ' <span class="mark">E</span>' : x.place === c.id ? '' : ` <span class="mark">${esc(x.place === 'bag' ? 'Bag' : I.placeName(x.place))}</span>`);
  const part = (r) => line(`data-act="gearSlot" data-id="${esc(r.id)}"`, r === slot, `<span class="dim jr-slot">${esc(r.label)}</span><span class="grow">${r.g ? esc(B.itemOf(r.g).name) + gemsIn(c.id, r.g) : '<span class="dim">—</span>'}</span>`);
  return `<div class="jr-two"><div class="win jr-list slots" data-keep="slots ${esc(s.pc)}"><p class="dim">${esc(c.name)} wears and holds</p>${rows.map(part).join('')}</div>
  <div class="win jr-info"><p class="dim">${esc(slot.label)}: what fits</p>
    ${list.length ? `<div class="jr-fits" data-keep="fits ${esc(`${s.pc} ${slot.id}`)}">${list.map((x) => line(`data-act="gearPick" data-id="${esc(x.g.uid)}"`, x === pick, `<span aria-hidden="true">${icon(x.g)}</span><span class="grow">${esc(B.itemOf(x.g).name)}${gemsIn(x.place, x.g)}${times(x.g.qty)}${by(x)}</span>`)).join('')}</div>${compare(c, slot, pick)}`
    : '<p>Nothing fits here yet. The shop or the party bag may have something.</p>'}</div></div>`;
}

/** The numbers before and after, and the button. */
function compare(c, slot, pick) {
  const b = c.build; const item = B.itemOf(pick.g);
  const off = pick.g === slot.g;
  const next = I.trying(c, slot.id, pick);
  const [a, z] = [B.derive(b), B.derive(next)];
  const rows = changes(a, z, slot, pick.g, off);
  const gone = off ? [] : B.inUse(b).filter((g) => g !== slot.g && !next.gear.find((x) => x.uid === g.uid)?.eq).map((g) => B.itemOf(g).name);
  const why = off ? [] : B.equipProblems(b, pick.g, a);
  const num = (n) => (n == null ? '—' : typeof n === 'number' && n < 0 ? `−${-n}` : n);
  return `<div class="jr-diff">${rows.map(([name, x, y, good]) => `<div class="jr-row"><span class="grow">${esc(name)}</span><b>${num(x)}</b><span aria-hidden="true">▶</span><b class="now ${good > 0 ? 'up' : good < 0 ? 'down' : ''}">${num(y)}${good > 0 ? ' ▲' : good < 0 ? ' ▼' : ''}</b></div>`).join('')}
    ${gone.length ? `<p>Also comes off: ${esc(gone.join(', '))}</p>` : ''}${why.length ? `<p class="down">${esc(item.name)}: ${esc(why.join('; '))}</p>` : ''}
    ${item.note ? `<p class="dim">${esc(item.note)}</p>` : ''}
    ${item.desc ? `<p class="dim">${esc(item.desc)}</p>` : ''}
    ${off && pick.g.sword ? '' : `<button class="wide" data-act="gearWear">${off ? 'Take it off' : pick.place === c.id ? 'Equip' : `Take it from ${esc(pick.place === 'bag' ? 'the bag' : I.placeName(pick.place))} and equip`}</button>`}</div>`;
}

const ALWAYS = ['eva', 'def'];
/** [[name, before, after, 1 better / −1 worse / 0 same]]. Evasion and Defense always, the rest only when it changes. */
function changes(a, z, slot, g, off) {
  const out = [];
  const add = (name, x, y, always = false, low = false) => { if (always || x !== y) out.push([name, x, y, x == null || y == null || x === y ? 0 : (y > x) !== low ? 1 : -1]); };
  const weapon = (name, x, y) => {
    add(`${name}Accuracy`, x?.acc, y?.acc); add(`${name}Power`, x?.power, y?.power);
    add(`${name}Extra Damage`, x?.extra, y?.extra); add(`${name}Crit Value`, x?.crit, y?.crit, false, true);
  };
  const first = (d, uid) => { const l = d.attacks.filter((x) => x.uid === uid); return l.find((x) => !x.why) || l[0]; };
  if (slot.id.startsWith('weapon')) weapon('', slot.g && first(a, slot.g.uid), off ? undefined : first(z, g.uid));
  for (const id of ALWAYS) add(a.stats[id].name, a.stats[id].value, z.stats[id].value, true);
  for (const [id, x] of Object.entries(a.stats)) if (!ALWAYS.includes(id) && z.stats[id]) add(x.name, x.value, z.stats[id].value);
  for (const [k, name] of B.ABILITIES) add(name, a.scores[k], z.scores[k]);
  // Weapons that stay in hand
  for (const x of a.attacks) {
    const y = z.attacks.find((o) => o.key === x.key);
    if (y && !(slot.id.startsWith('weapon') && [g.uid, slot.g?.uid].includes(x.uid))) weapon(`${x.name}: `, x, y);
  }
  return out;
}

// =============================================================
// What the buttons do
// =============================================================
/** What is under the cursor in the list of items, as { c, place, g, item, n }. The screen shows the first one when nothing was picked. */
function current() {
  const c = SW.pc(); const s = at();
  const types = CATS.find(([id]) => id === s.cat)[3];
  const rows = I.listed(placesOf(c, s)).filter((t) => !types || types.includes(t.type)).flatMap((t) => t.rows);
  const all = rows.flatMap((r) => r.held);
  const h = all.find((x) => x.place === s.place && x.g.uid === s.uid) || all[0];
  return h && { c, place: h.place, g: h.g, item: B.itemOf(h.g), n: Math.min(s.n || 1, h.g.qty || 1) };
}
/** A button that does something with it. */
const doIt = (fn) => (el) => { const x = current(); if (x) { Object.assign(at(), { ask: '', n: 1 }); fn(x, el); } };

/** Everything about an item, and for the character on top also its price, its number and its extras. */
function openMore({ c, place, g, item }) {
  const mine = place === c.id;
  const el = sheet(item.name, `${itemBody(item)}${mine ? itemOptions(c.build, B.derive(c.build), g) : ''}`);
  // A pop-up looks after its own taps (see app.js).
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]');
    if (t && !t.matches('input')) { closeSheet(); (actions[t.dataset.act] || SHEET[t.dataset.act])?.(t, e); }
  });
  el.addEventListener('change', (e) => { if (e.target.matches('input[data-act]')) SHEET[e.target.dataset.act]?.(e.target, e); buildChange(e.target); });
}
let SHEET = {}; // the actions of the whole Characters tab
export const wire = (all) => { SHEET = all; };

/** From the search: put the cursor on an item. many: several people have it. */
export function goTo(place, id, many) {
  const c = place === 'bag' ? (SW.pc().build?.done ? SW.pc() : I.people()[0]) : pcBy(place);
  if (!c) return;
  if (SW.pc() !== c) { SW.play().active = c.id; save('swPlay'); }
  ui.gear = { pc: c.id, mode: 'items', who: many ? 'all' : place === 'bag' ? 'bag' : 'me', cat: 'all', place, uid: id, slot: '', n: 1 };
}

export const actions = {
  gearMode: (el) => set({ mode: el.dataset.id, ask: '' }),
  gearWho: (el) => {
    const { who, id } = el.dataset;
    if (who === 'me' && id !== SW.pc().id) { SW.play().active = id; ui.results.swordworld = null; save('swPlay'); }
    set({ who, place: '', uid: '', ask: '', n: 1 });
  },
  gearCat: (el) => set({ cat: el.dataset.id, place: '', uid: '', ask: '', n: 1 }),
  gearItem: (el) => set({ place: el.dataset.place, uid: el.dataset.id, ask: '', n: 1 }),
  gearAsk: (el) => { const x = current(); if (x) set({ place: x.place, uid: x.g.uid, ask: el.dataset.id, n: 1 }); },
  gearN: (el) => { const x = current(); if (x) set({ n: Math.max(1, Math.min(x.g.qty || 1, x.n + +el.dataset.d)) }); },
  gearSlot: (el) => set({ slot: el.dataset.id, pick: '' }),
  gearPick: (el) => set({ pick: el.dataset.id }),

  gearUse: doIt(({ c, place, g }) => openUse(place === 'bag' ? c : pcBy(place), g)),
  gearMore: doIt(openMore),
  gearGive: doIt(({ place, g, item, n }, el) => act(`${item.name}${times(n)}: ${el.dataset.id === 'bag' ? 'in the party bag' : `${I.placeName(el.dataset.id)} has it now`}`, () => I.move(place, el.dataset.id, g.uid, n))),
  gearSell: doIt(({ place, g, item, n }) => act(`${item.name}${times(n)}: sold for ${G(I.price(g) * n)}`, () => I.sell(place, g.uid, n))),
  gearGone: doIt(({ place, g, item, n }) => act(`${item.name}${times(n)}: gone`, () => I.remove(place, g.uid, n))),
  gearUnbuy: doIt(({ place, g, item, n }) => act(`${item.name}${times(n)}: purchase undone`, () => I.unbuy(place, g.uid, n))),
  gearOff: doIt(({ place, g, item }) => act(`${item.name}: taken off`, () => I.takeOff(place, g.uid))),
  /** Over to Equip, with the cursor on this item. An empty place first, else what is in the way shows there. */
  gearTry: () => {
    const x = current(); if (!x) return;
    const to = wearable(x.c, x.g);
    set({ mode: 'equip', slot: (to.find((r) => !r.g) || to[0]).id, pick: x.g.uid, ask: '' });
  },
  gearWear: () => {
    const c = SW.pc(); const s = at();
    const rows = B.outfit(c.build); const slot = rows.find((r) => r.id === s.slot) || rows[0];
    const list = I.fitting(c, slot.id); const pick = list.find((x) => x.g.uid === s.pick) || list[0];
    if (!pick) return;
    const { name } = B.itemOf(pick.g);
    s.pick = '';
    if (pick.g === slot.g) act(`${name}: taken off`, () => I.takeOff(c.id, pick.g.uid));
    else act(`${c.name}: ${name} is on`, () => I.putOn(c, slot.id, pick));
  },
  /** Say which element a gem is. Tapping the same one again takes it back. */
  gemType: (el) => {
    const { place, uid, type } = el.dataset; let now;
    const off = gearOf(place).find((x) => x.uid === uid).fairy === type;
    act(off ? 'Gem: no element set' : `Gem: ${type}`, () => { now = I.gems(place, (b) => nameGem(b, uid, 0, off ? '' : type)); });
    set({ place, uid: now.uid });
  },
  /** One gem into a case. The cursor stays with the rest of the stack, or goes to the case. */
  gemPut: (el) => {
    const { place, uid, case: id } = el.dataset; const gear = gearOf(place);
    const g = gear.find((x) => x.uid === uid); const h = gear.find((x) => x.uid === id); const had = new Set(gear.map((x) => x.uid));
    act(`${B.itemOf(g).name}: in the ${B.itemOf(h).name}`, () => I.gems(place, (b) => H.put(b, h, g)));
    set({ place, uid: gearOf(place).find((x) => H.isGem(x) && !had.has(x.uid))?.uid || id, n: 1 });
  },
  gearPurse: () => openPurse(),
  gearShop: () => { const bag = at().mode === 'items' && at().who === 'bag'; openShop({ c: bag ? I.carrier() : SW.pc(), bag, purse: bag }); },
  gearAdd: () => openAdd(at().mode === 'items' && at().who === 'bag' ? 'bag' : SW.pc().id),
};
