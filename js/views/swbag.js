// =============================================================
// views/swbag.js — the party bag: purse, who carries it, adding (v0.8.41)
// -------------------------------------------------------------
// The cards and pop-ups below the list of items. That list is the Gear
// screen, ./swgear.js. Rules in ../swbag.js.
// =============================================================

import { emit } from '../state.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as I from '../swbag.js';
import { shown } from '../swbooks.js';
import { offHint } from './swbooks.js';
import { openCustom } from './swbuilder.js';
import * as A from '../swalong.js';
import { ticked } from './swalong.js';
import { esc, sheet, closeSheet, toast, fold, date } from '../ui.js';

const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const times = (n) => (n > 1 ? ` ×${n}` : '');

/** The switch in Settings → Sword World, for the campaign you are in. */
export const bagSwitch = () => `<label class="toggle"><input type="checkbox" data-act="bagSwitch" ${I.isOn() ? 'checked' : ''}>
    <span><b>Party bag</b><br><span class="muted small">A shared bag and purse. Off hides them; what is inside is kept.</span></span></label>`;

/** Who has it in a fight, and the house rule that makes it not matter. */
const carrierRow = () => fold('bag-carrier', `In a fight: ${I.forAll() ? 'everyone reaches it' : `${esc(I.carrier().name)} carries it`}`, `
  ${I.forAll() ? '' : `<div class="chip-row">${I.people().map((c) => `<button class="chip ${I.carrier() === c ? 'primary' : ''}" data-act="bagCarrier" data-id="${esc(c.id)}" aria-pressed="${I.carrier() === c}">${esc(c.name)}</button>`).join('')}</div>
  <p class="muted small">They use what is in it like their own things. Anyone else needs it handed over.</p>`}
  <label class="toggle"><input type="checkbox" data-act="bagForAll" ${I.forAll() ? 'checked' : ''}> <span>House rule: everyone reaches into the bag in a fight</span></label>`);
const lootWorth = () => I.lootInBag().reduce((n, g) => n + I.price(g) * (g.qty || 1), 0);
/** Under the items, when the bag or everyone's things are on screen. */
export function bagCards() {
  const loot = I.lootInBag();
  const { log } = I.bag();
  const parts = [loot.length ? `<button class="wide" data-act="bagSellLoot">Sell all loot in the bag <span class="muted small">(${G(lootWorth())}, into the purse)</span></button>` : '',
    I.people().length > 1 ? carrierRow() : '',
    log.length ? fold('bag-log', `Purse history (${log.length})`, [...log].reverse().map((l) => `<div class="row spread small"><span>${esc(l.what)} <span class="muted">${esc(date(l.ts))}</span></span><b>${l.g < 0 ? '−' : '+'}${G(Math.abs(l.g))}</b></div>`).join('')) : ''].join('');
  return parts && `<section class="card"><h3>Party bag</h3>${parts}</section>`;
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
export function act(text, run) {
  const undo = I.withUndo(run);
  closeSheet(); emit();
  toast(text, { label: 'Undo', run: () => { if (!undo()) toast('Something else changed since, so this stays'); } });
}

export function openPurse() {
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
/** place: 'bag' or a character's id. */
export function openAdd(place) {
  const bag = place === 'bag'; const who = bag ? 'the bag' : I.placeName(place);
  const said = (name, n) => `${name}${times(n)}: ${bag ? 'in the party bag' : `${who} has it now`}`;
  const el = pop(`Add found item to ${who}`, `<p class="muted small">For things you found or were given: they cost nothing. To buy something, use the shop.</p>
    <label>How many<input type="number" inputmode="numeric" min="1" id="bag-qty" value="1"></label>
    <input type="search" id="bag-q" placeholder="Name of the item" aria-label="Name of the item">
    <div id="bag-found"></div>
    ${bag ? '' : '<button class="wide" data-custom>Something with numbers of its own <span class="muted small">(weapon, armor or shield)</span></button>'}`);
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
    if (id) { const x = B.fromStock(id); act(said(x.name, n), () => I.add({ id: x.id, qty: n, ...(x.grade ? { grade: x.grade } : {}) }, place)); }
    else if (e.target.closest('[data-own]')) { const name = q.value.trim(); const worth = Math.max(0, SW.num(el.querySelector('#bag-worth').value)); act(said(name, n), () => I.addOwn(name, n, worth, place)); }
    else if (e.target.closest('[data-custom]')) openCustom();
  });
}

export const actions = {
  bagSellLoot: () => act(`Loot sold for ${G(lootWorth())}, into the purse`, () => I.sellLoot()),
  bagCarrier: (el) => I.setCarrier(el.dataset.id),
  bagForAll: (el) => I.setForAll(el.checked),
};
