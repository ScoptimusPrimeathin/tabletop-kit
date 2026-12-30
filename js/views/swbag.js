// =============================================================
// views/swbag.js — the Inventory screen (v0.8.41)
// -------------------------------------------------------------
// Everything the party has, or only the bag, or only one character.
// Tap an item to move, sell or read it. Rules in ../swbag.js.
// =============================================================

import { ui, emit } from '../state.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as I from '../swbag.js';
import { shown } from '../swbooks.js';
import { offHint } from './swbooks.js';
import { itemBody, openShop } from './swbuilder.js';
import * as U from '../swuse.js';
import { openUse } from './swuse.js';
import * as A from '../swalong.js';
import { ticked } from './swalong.js';
import { esc, sheet, closeSheet, toast, fold, date } from '../ui.js';

const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const times = (n) => (n > 1 ? ` ×${n}` : '');
const goTop = () => { document.getElementById('main').scrollTop = 0; };

/** The way in, on the Characters screen. */
export const bagButton = () => (B.book() && I.people().length ? '<button class="wide" data-act="bagOpen">🎒 Inventory <span class="muted small">(what everyone has)</span></button>' : '');

/** The switch in Settings → Sword World, for the campaign you are in. */
export const bagSwitch = () => `<label class="toggle"><input type="checkbox" data-act="bagSwitch" ${I.isOn() ? 'checked' : ''}>
    <span><b>Party bag</b><br><span class="muted small">A shared bag and purse. Off hides them; what is inside is kept.</span></span></label>`;

// =============================================================
// The screen
// =============================================================
/** 'all', 'bag' or a character's id; what is gone falls back to everything. */
const view = () => (I.places().includes(ui.bagView) ? ui.bagView : 'all');

export function render() {
  const v = view();
  const tab = (id, label) => `<button class="chip ${v === id ? 'primary' : ''}" data-act="bagView" data-id="${id}" ${v === id ? 'aria-current="page"' : ''}>${esc(label)}</button>`;
  const list = I.listed(v === 'all' ? I.places() : [v]);
  return `<section class="card"><div class="row spread"><h3>🎒 Inventory</h3><button class="chip" data-act="swTab" data-id="sheet">‹ Characters</button></div>
    <div class="chip-row">${tab('all', 'Everything')}${I.places().map((p) => tab(p, I.placeName(p))).join('')}</div>
    ${v === 'bag' ? purseRow() : v === 'all' ? '' : pcRow(v)}</section>
  ${list.map((t) => `<section class="card bag-list"><h3>${t.label}</h3>${t.rows.map((r) => itemRow(r, v)).join('')}</section>`).join('')
    || `<section class="card"><p class="muted">${v === 'bag' ? "Nothing in the bag yet. Open a character's list and tap an item to put it here." : 'Nothing here yet.'}</p></section>`}
  ${v === 'bag' ? bagEnd() : ''}`;
}

const purseRow = () => `<div class="row spread"><span>Party purse: <b>${G(I.bag().g)}</b></span><button class="chip" data-act="bagPurse">Put in or take out</button></div>${I.people().length > 1 ? carrierRow() : ''}`;
/** Who has it in a fight, and the house rule that makes it not matter. */
const carrierRow = () => fold('bag-carrier', `In a fight: ${I.forAll() ? 'everyone reaches it' : `${esc(I.carrier().name)} carries it`}`, `
  ${I.forAll() ? '' : `<div class="chip-row">${I.people().map((c) => `<button class="chip ${I.carrier() === c ? 'primary' : ''}" data-act="bagCarrier" data-id="${esc(c.id)}" aria-pressed="${I.carrier() === c}">${esc(c.name)}</button>`).join('')}</div>
  <p class="muted small">They use what is in it like their own things. Anyone else needs it handed over.</p>`}
  <label class="toggle"><input type="checkbox" data-act="bagForAll" ${I.forAll() ? 'checked' : ''}> <span>House rule: everyone reaches into the bag in a fight</span></label>`);
const pcRow = (id) => {
  const c = SW.play().pcs.find((x) => x.id === id);
  return `<div class="row spread"><span>Money: <b>${G(B.money(c.build).left)}</b></span><button class="chip" data-act="bagShop" data-id="${id}">Buy or change gear</button></div>`;
};
const lootWorth = () => I.lootInBag().reduce((n, g) => n + I.price(g) * (g.qty || 1), 0);
function bagEnd() {
  const loot = I.lootInBag();
  const log = I.bag().log;
  return `<section class="card"><div class="row"><button class="grow" data-act="bagAdd">＋ Add something</button><button class="grow" data-act="bagBuy">Buy for the bag</button>
    ${loot.length ? `<button class="grow" data-act="bagSellLoot">Sell all loot <span class="muted small">(${G(lootWorth())})</span></button>` : ''}</div>
    ${log.length ? fold('bag-log', `Purse history (${log.length})`, [...log].reverse().map((l) => `<div class="row spread small"><span>${esc(l.what)} <span class="muted">${esc(date(l.ts))}</span></span><b>${l.g < 0 ? '−' : '+'}${G(Math.abs(l.g))}</b></div>`).join('')) : ''}</section>`;
}

const inUse = (g) => (g.eq ? (typeof g.eq === 'string' ? g.eq : 'in use') : '');
/** Who has a row's things: "Mira ×2 (in use), Party bag". */
function holders(r) {
  const by = new Map();
  for (const h of r.held) { const x = by.get(h.place) || { n: 0, use: false }; x.n += h.n; x.use ||= !!h.g.eq; by.set(h.place, x); }
  return [...by].map(([p, x]) => `${I.placeName(p)}${by.size > 1 ? times(x.n) : ''}${x.use ? ' (in use)' : ''}`).join(', ');
}
function itemRow(r, v) {
  const under = v === 'all' ? holders(r) : r.held.map((h) => inUse(h.g)).filter(Boolean).join(', ');
  return `<button class="mon-row" data-act="bagItem" data-place="${esc(r.held[0].place)}" data-id="${esc(r.held[0].g.uid)}" ${r.held.length > 1 ? 'data-many="1"' : ''}>
    <span class="grow"><b>${esc(r.name)}</b>${under ? `<br><span class="muted small">${esc(under)}</span>` : ''}</span><span>${r.n > 1 ? `×${r.n}` : ''}</span><span class="muted" aria-hidden="true">›</span></button>`;
}

// =============================================================
// Pop-ups
// =============================================================
/** A pop-up. The message with Undo would cover its buttons, so that one goes. */
function pop(title, html) {
  document.getElementById('toast').classList.remove('show', 'has-action');
  return sheet(title, html);
}
/** Do it, say so, and offer to take it back. */
function act(text, run) {
  const undo = I.withUndo(run);
  closeSheet(); emit();
  toast(text, { label: 'Undo', run: () => { if (!undo()) toast('Something else changed since, so this stays'); } });
}

/** The same thing in several places or stacks: which one? */
function openWhich(place, id) {
  const v = view();
  const row = I.listed(v === 'all' ? I.places() : [v]).flatMap((t) => t.rows).find((r) => r.held.some((h) => h.place === place && h.g.uid === id));
  if (!row) return;
  const el = pop(row.name, `<p class="muted small">Which one?</p>${row.held.map((h, i) => `<button class="mon-row" data-i="${i}"><span class="grow"><b>${esc(I.placeName(h.place))}</b>${times(h.n)}${inUse(h.g) ? ` <span class="muted small">${esc(inUse(h.g))}</span>` : ''}</span><span class="muted" aria-hidden="true">›</span></button>`).join('')}`);
  el.addEventListener('click', (e) => { const h = row.held[e.target.closest('[data-i]')?.dataset.i]; if (h) openItem(h.place, h.g.uid); });
}

function openItem(place, id) {
  const g = I.find(place, id);
  if (!g) return;
  const item = B.itemOf(g); const have = g.qty || 1;
  const why = I.blocked(place, g);
  const to = I.places().filter((p) => p !== place);
  const use = U.useOf(g);
  const el = pop(item.name, `<p class="muted small">${esc(I.placeName(place))}${have > 1 ? `, ${have} of them` : ''}${inUse(g) ? `, ${esc(inUse(g))}` : ''}</p>
    ${use ? `<button class="wide primary" data-use>${use.stone ? '🔮 Use its points' : '🧪 Use it'}</button>` : ''}
    ${why ? `<p>${esc(why)}</p>${g.eq && !g.sword ? '<button class="wide" data-off>Take it off</button>' : ''}`
    : `${have > 1 ? `<label>How many of ${have}<input type="number" inputmode="numeric" min="1" max="${have}" id="bag-n" value="1"></label>` : ''}
      ${to.length ? `<h3>Move to</h3><div class="chip-row">${to.map((p) => `<button class="chip" data-to="${esc(p)}">${esc(I.placeName(p))}</button>`).join('')}</div>` : ''}
      ${fold('bag-out', 'Sell or remove', `<button class="wide" data-sell>Sell <span class="muted small">(${G(I.price(g))}${have > 1 ? ' each' : ''}${place === 'bag' ? ', into the purse' : ''})</span></button>
        <button class="wide" data-gone>Used up or lost <span class="muted small">(no money back)</span></button>`)}`}
    ${fold('bag-what', 'What it is', itemBody(item))}`);
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-use]')) { openUse(place === 'bag' ? I.people()[0] : I.people().find((c) => c.id === place), g); return; }
    const n = Math.max(1, Math.min(have, SW.num(el.querySelector('#bag-n')?.value, 1)));
    const name = `${item.name}${times(n)}`;
    const dest = e.target.closest('[data-to]')?.dataset.to;
    if (dest) act(`${name}: ${dest === 'bag' ? 'in the party bag' : `${I.placeName(dest)} has it now`}`, () => I.move(place, dest, id, n));
    else if (e.target.closest('[data-sell]')) act(`${name}: sold for ${G(I.price(g) * n)}`, () => I.sell(place, id, n));
    else if (e.target.closest('[data-gone]')) act(`${name}: gone`, () => I.remove(place, id, n));
    else if (e.target.closest('[data-off]')) { I.takeOff(place, id); emit(); if (I.find(place, id)) openItem(place, id); else closeSheet(); }
  });
}

function openPurse() {
  const mates = A.along(); const each = (more) => G(Math.floor(I.bag().g / (I.people().length + more)));
  const el = pop('Party purse', `<p>In the purse: <b>${G(I.bag().g)}</b></p>
    <label>How much (G)<input type="number" inputmode="numeric" min="1" id="purse-n" placeholder="0"></label>
    ${I.people().map((c) => `<div class="row spread"><span>${esc(c.name)} <span class="muted small">${G(B.money(c.build).left)}</span></span><span><button class="chip" data-in="${esc(c.id)}">Puts in</button> <button class="chip" data-out="${esc(c.id)}">Takes out</button></span></div>`).join('')}
    <div class="row spread"><span>Found or paid by the party</span><span><button class="chip" data-in="">Add</button> <button class="chip" data-out="">Spend</button></span></div>
    ${I.people().length + mates.length > 1 && I.bag().g >= I.people().length + mates.length ? `${mates.map((n) => `<label class="toggle"><input type="checkbox" data-mate="${esc(n.id)}" checked> <span>${esc(n.name)} counts as one <span class="muted small">(rewards, Core I p. 198${n.fellow.pay ? '' : '. They don’t want it, so nobody gets that part'})</span></span></label>`).join('')}
    <button class="wide" data-share>Share it equally <span class="muted small">(<span data-each>${each(mates.length)}</span> each)</span></button>` : ''}`);
  el.addEventListener('change', () => { const at = el.querySelector('[data-each]'); if (at) at.textContent = each(ticked(el).length); });
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-share]')) { const list = ticked(el); act('The purse is shared out', () => I.share(list, (n, g) => A.earn(n, { what: 'Share of the party purse', g }))); return; }
    const t = e.target.closest('[data-in], [data-out]');
    if (!t) return;
    const n = Math.max(0, SW.num(el.querySelector('#purse-n').value));
    if (!n) { toast('Fill in how much'); return; }
    const plus = t.dataset.in !== undefined; const who = t.dataset.in ?? t.dataset.out;
    let why = '';
    const undo = I.withUndo(() => { why = who ? I.pay(who, plus ? n : -n) : I.purseChange(plus ? n : -n); });
    if (why) { toast(why); return; }
    closeSheet(); emit();
    toast(`The purse has ${G(I.bag().g)}`, { label: 'Undo', run: () => { if (!undo()) toast('Something else changed since, so this stays'); } });
  });
}

const PAGE = 30;
function openAdd() {
  const el = pop('Add to the bag', `<p class="muted small">For things you found or were given: they cost nothing. To buy something, use "Buy for the bag".</p>
    <label>How many<input type="number" inputmode="numeric" min="1" id="bag-qty" value="1"></label>
    <input type="search" id="bag-q" placeholder="Name of the item" aria-label="Name of the item">
    <div id="bag-found"></div>`);
  const q = el.querySelector('#bag-q'); const box = el.querySelector('#bag-found');
  const draw = () => {
    const text = q.value.trim(); const low = text.toLowerCase();
    if (!text) { box.innerHTML = ''; return; }
    const hits = B.stock().filter((g) => !g.natural && shown(g) && g.name.toLowerCase().includes(low));
    box.innerHTML = `${hits.slice(0, PAGE).map((g) => `<button class="mon-row" data-book="${esc(B.stockKey(g))}"><span class="grow"><b>${esc(g.name)}</b><br><span class="muted small">${esc([g.group || g.cat, g.src].filter(Boolean).join(' · '))}</span></span><span class="muted" aria-hidden="true">＋</span></button>`).join('')}
      ${hits.length > PAGE ? `<p class="muted small">${hits.length - PAGE} more. Type more of the name.</p>` : ''}
      <h3>Not in the list</h3><label>What it sells for (G), if you know<input type="number" inputmode="numeric" min="0" id="bag-worth" placeholder="0"></label>
      <button class="wide" data-own>Add “${esc(text)}”</button>${offHint(true)}`;
  };
  q.addEventListener('input', draw);
  el.addEventListener('click', (e) => {
    const n = Math.max(1, SW.num(el.querySelector('#bag-qty').value, 1));
    const id = e.target.closest('[data-book]')?.dataset.book;
    if (id) { const x = B.fromStock(id); act(`${x.name}${times(n)}: in the party bag`, () => I.add({ id: x.id, qty: n, ...(x.grade ? { grade: x.grade } : {}) })); }
    else if (e.target.closest('[data-own]')) { const name = q.value.trim(); const worth = Math.max(0, SW.num(el.querySelector('#bag-worth').value)); act(`${name}${times(n)}: in the party bag`, () => I.addOwn(name, n, worth)); }
  });
}

export const actions = {
  bagOpen: () => { ui.swTab = 'bag'; goTop(); emit(); },
  bagView: (el) => { ui.bagView = el.dataset.id; goTop(); emit(); },
  bagItem: (el) => (el.dataset.many ? openWhich : openItem)(el.dataset.place, el.dataset.id),
  bagPurse: () => openPurse(),
  bagAdd: () => openAdd(),
  bagSellLoot: () => act(`Loot sold for ${G(lootWorth())}, into the purse`, () => I.sellLoot()),
  bagBuy: () => openShop({ c: I.carrier(), bag: true, purse: true }),
  bagCarrier: (el) => I.setCarrier(el.dataset.id),
  bagForAll: (el) => I.setForAll(el.checked),
  bagShop: (el) => { const c = SW.play().pcs.find((x) => x.id === el.dataset.id); SW.play().active = c.id; c.build.step = 'gear'; ui.swTab = 'sheet'; ui.swbEdit = true; goTop(); emit(); },
};
