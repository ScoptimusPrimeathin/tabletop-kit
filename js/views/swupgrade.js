// =============================================================
// views/swupgrade.js — the window that upgrades an item, or buys one
// with the work already done (v0.8.77). Rules in ../swupgrade.js.
// =============================================================

import { emit } from '../state.js';
import { esc, toast, sheet, closeSheet } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as I from '../swbag.js';
import * as D from '../swdisgrace.js';
import * as U from '../swupgrade.js';
import { itemLine } from './swbuilder.js';

const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);

/** The button for an item, or ''. */
export function upgradeChip(g) {
  const work = U.workable(g);
  if (!work && !U.personalFor(g).length && !g.up) return '';
  return `<button class="chip" data-act="swuOpen" data-id="${esc(g.uid)}">⚒️ ${work ? 'Upgrade' : 'Make it personal'}${g.up ? ` (${g.up.length})` : '…'}</button>`;
}

/**
 * The window. buying: { item, how, back } = a new item from the shop,
 * how it is paid (see I.buy), and what to open afterwards.
 */
function open(c, g, buying = null) {
  const b = c.build;
  const fresh = () => ({ forge: 0, fairy: [], own: '' });
  let pick = fresh(); let came = false;
  const el = sheet(buying ? 'Buy with upgrades' : U.workable(g) ? 'Upgrade' : 'Personal equipment', '<div id="swu-box"></div>');
  const box = el.querySelector('#swu-box');
  const o = () => ({ buying: !!buying || !b.done, came });
  const free = () => came && !buying;
  const recs = () => U.records(b, B.itemOf(g), pick, free());

  /** One kind of work: its price, what it does, and how to choose it. */
  const row = (id) => {
    const k = U.KINDS[id]; const item = B.itemOf(g);
    const price = U.priceOf(item, id);
    const why = (price == null && !free() ? 'Not for this rank' : '') || U.block(b, g, id, o())
      || (id === 'ignis' && !free() && !b.free && !U.knowsSmith(b) ? 'smith' : '');
    const each = { forge: ' for each step', fairy: ' for each type' }[id] || '';
    const head = `<b>${k.name}</b> <span class="muted small">${price == null || free() ? '' : `${G(price)}${each}`}${k.time && !buying ? `${price == null || free() ? '' : ', '}${k.time}` : ''}</span>`;
    const about = `<br><span class="small">${esc(k.text)}</span>`;
    if (why === 'smith') {
      const short = B.money(b).repLeft < U.smithRep;
      return `<div class="swu-row"><p>${head}${about}</p><button class="chip" data-smith ${short ? 'disabled' : ''}>Get to know a Dark Dwarf Blacksmith (${U.smithRep} Reputation${short ? `, you have ${B.money(b).repLeft}` : ''})</button></div>`;
    }
    if (why) return `<div class="swu-row muted"><p>${head}${about}<br><span class="small">${esc(why)}.</span></p></div>`;
    if (id === 'forge') {
      const [low, high] = U.forgeRange(item);
      return `<div class="swu-row"><p>${head}${about}</p><div class="row spread"><span>Minimum Strength and Power</span><span class="sf-step"><button class="round" data-step="-1" ${pick.forge <= low ? 'disabled' : ''} aria-label="Less">−</button><b class="sf-n">${pick.forge ? signed(pick.forge) : 0}</b><button class="round" data-step="1" ${pick.forge >= high ? 'disabled' : ''} aria-label="More">＋</button></span></div></div>`;
    }
    if (id === 'fairy') return `<div class="swu-row"><p>${head}${about}</p><div class="chip-row">${U.TYPES.filter((t) => !U.typesOf(g).includes(t)).map((t) => `<button class="chip ${pick.fairy.includes(t) ? 'primary' : ''}" data-type="${t}" aria-pressed="${pick.fairy.includes(t)}">${t}</button>`).join('')}</div></div>`;
    return `<div class="swu-row"><label class="toggle"><input type="checkbox" data-kind="${id}" ${pick[id] ? 'checked' : ''}> <span>${head}${about}</span></label></div>`;
  };
  const personal = () => {
    const list = U.has(g, 'own') ? [] : U.personalFor(g);
    if (!list.length) return '';
    return `<h3>Personal equipment</h3><p class="small">Made for ${esc(c.name)} with Reputation. It works for nobody else.</p>
      ${list.map((w) => `<div class="swu-row"><label class="toggle"><input type="checkbox" data-own="${w}" ${pick.own === w ? 'checked' : ''}> <span><b>${U.PERSONAL[w].gives}</b> <span class="muted small">${U.PERSONAL[w].rep} Reputation</span></span></label></div>`).join('')}`;
  };
  /** Work already done, with a way back. */
  const doneRows = () => U.list(g).map((r, i) => {
    const cost = U.repairPrice(g);
    return `<div class="swu-row row spread"><span><b>${esc(U.title(r))}</b>${r.id === 'own' && !U.owns(b, g) ? `<br><span class="small warn">Made for someone else, so it does nothing for ${esc(c.name)}.</span>` : ''}
      ${r.id === 'bullet' ? `<br><span class="small">${U.left(g)} of ${U.USES} uses left</span>` : ''}</span>
      <span class="chip-row">${r.id === 'bullet' ? `<button class="chip" data-shot ${U.left(g) ? '' : 'disabled'}>Use one</button><button class="chip" data-repair ${r.used && cost != null ? '' : 'disabled'}>${cost == null ? 'No repair price in the book' : `Repair one (${G(cost)}, 1 day)`}</button>` : ''}
      <button class="chip" data-undo="${i}">${r.fee || r.rep ? `Undo (${[r.fee && G(r.fee), r.rep && `${r.rep} Reputation`].filter(Boolean).join(', ')} back)` : 'Remove'}</button></span></div>`;
  }).join('');

  const draw = () => {
    const add = recs(); const item = B.itemOf(g);
    const next = B.itemOf({ ...g, up: [...U.list(g), ...add] });
    const plain = U.fees({ up: add }) + (buying ? buying.item.price || 0 : 0);
    const fee = plain + (buying ? D.extra(b, buying.item, plain, buying.how.guild) : 0);
    const rep = U.reps({ up: add }) + (buying ? buying.item.rep || 0 : 0);
    const m = B.money(b); const purse = !!buying?.how.purse;
    const money = purse ? I.bag().g : m.left;
    const kinds = U.kindsFor(g).filter((id) => (id === 'fairy' ? U.typesOf(g).length < U.TYPES.length : !U.has(g, id)));
    const why = add.length ? B.equipProblems(b, { ...g, up: [...U.list(g), ...add] }) : [];
    box.innerHTML = `<p><b>${esc(item.name)}</b><br><span class="small">${esc(itemLine(item))}</span></p>
      ${doneRows()}
      ${kinds.length && !buying ? `<label class="toggle"><input type="checkbox" data-came ${came ? 'checked' : ''}> It came like this <span class="muted small">(found or given, costs nothing)</span></label>` : ''}
      ${kinds.map(row).join('')}${personal()}
      <div class="swu-sum">${add.length ? `<p><b>${esc(next.name)}</b><br><span class="small">${esc(itemLine(next))}</span></p>` : ''}
        ${why.length ? `<p class="warn small">${esc(why.join('; '))}</p>` : ''}
        <p>Costs <b>${G(fee)}</b>${fee > plain ? ` (${G(fee - plain)} for Disgrace)` : ''}${rep ? ` and <b>${rep} Reputation</b>` : ''}. <span class="${money < fee ? 'warn' : 'muted'} small">${purse ? 'The purse has' : `${esc(c.name)} has`} ${G(money)}${rep ? `<span class="${m.repLeft < rep ? 'warn' : ''}"> and ${m.repLeft} Reputation</span>` : ''}.</span></p>
        ${!buying && !free() && add.some((r) => U.KINDS[r.id]?.time) ? '<p class="muted small">The book lets you wait that long for the work. The app doesn\'t: it is ready now.</p>' : ''}
        <button class="wide primary" data-go ${!add.length || (!b.free && (m.repLeft < rep || money < fee)) ? 'disabled' : ''}>${buying ? 'Buy it' : 'Do it'}</button></div>`;
  };
  const changed = () => { B.touch(c); emit(); };
  draw();
  el.addEventListener('change', (e) => {
    const t = e.target;
    if ('came' in t.dataset) { came = t.checked; pick = { ...fresh(), own: pick.own }; }
    if (t.dataset.kind) pick[t.dataset.kind] = t.checked;
    if (t.dataset.own) pick.own = t.checked ? t.dataset.own : '';
    draw();
  });
  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    const x = t.dataset;
    if (x.step) pick.forge += +x.step;
    else if (x.type) pick.fairy = pick.fairy.includes(x.type) ? pick.fairy.filter((y) => y !== x.type) : [...pick.fairy, x.type];
    else if ('smith' in x) { U.meetSmith(b); changed(); }
    else if ('shot' in x) { U.wear(g); changed(); }
    else if ('repair' in x) { U.repair(b, g); changed(); }
    else if (x.undo) { U.undo(g, +x.undo); changed(); }
    else if ('go' in x) {
      const add = recs();
      if (buying) {
        const no = I.buy(c, { ...buying.item, up: add }, buying.how);
        if (no) { toast(no); return; }
        closeSheet(); changed(); buying.back();
        toast(`Bought ${B.itemOf({ ...g, up: add }).name}`);
        return;
      }
      U.apply(b, g, add); changed();
      pick = fresh();
      toast(`Ready: ${B.itemOf(g).name}`);
    } else return;
    draw();
  });
}

/** From the shop. */
export const buyUpgraded = (c, item, how, back) => open(c, { uid: 'new', id: item.id, qty: 1 }, { item, how, back });

export const actions = {
  swuOpen: (el) => { const c = SW.pc(); const g = c.build.gear.find((x) => x.uid === el.dataset.id); if (g) open(c, g); },
};
