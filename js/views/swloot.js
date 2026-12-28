// =============================================================
// views/swloot.js — loot nobody has taken yet, and who took what:
// at the end of a fight, on Rolls and with a character's gear
// =============================================================

import { ui } from '../state.js';
import * as SW from '../swordworld.js';
import * as T from '../swloot.js';
import { isOn } from '../swbag.js';
import { esc, sheet, closeSheet, toast, date } from '../ui.js';

const row = (x) => `<button class="mon-row" data-act="lootOpen" data-id="${x.id}"><span class="grow"><b>${esc(T.label(x))}</b><br><span class="muted small">${esc(T.about(x) || 'No price given')}</span></span><span class="muted" aria-hidden="true">›</span></button>`;

/** always: also when nothing is waiting (at the end of a fight). */
export function lootCard({ always = false } = {}) {
  const list = T.waiting();
  const past = T.taken();
  if (!list.length && !past.length) return always ? '<section class="card"><h3>🎁 Loot</h3><p class="muted small">Nothing this time.</p></section>' : '';
  const who = T.takers();
  const history = past.length ? `<details class="help" ${ui.lootPast ? 'open' : ''}><summary data-act="lootPast">${list.length ? 'Who took what' : '🎁 Loot: who took what'} (${past.length})</summary>${past.map((x) => `<p class="small"><b>${esc(T.label(x))}</b>, ${esc(x.to)} <span class="muted">${esc([T.about(x), x.ts ? date(x.ts) : ''].filter(Boolean).join(' · '))}</span></p>`).join('')}</details>` : '';
  if (!list.length && !always) return `<section class="card loot">${history}</section>`;
  return `<section class="card loot"><h3>🎁 Loot</h3>
    ${list.length ? `<p class="muted small">Tap something to put it ${isOn() ? "in the party bag or a character's gear" : "in a character's gear"}.</p>${list.map(row).join('')}
      ${list.length > 1 && who.length ? `<div class="chip-row">${isOn() ? '<button class="chip primary" data-act="lootAll" data-id="bag">Everything to the party bag</button>' : ''}${who.map((c) => `<button class="chip" data-act="lootAll" data-id="${c.id}">Everything to ${esc(c.name)}</button>`).join('')}</div>` : ''}` : '<p class="muted small">Everything has been taken.</p>'}
    ${history}</section>`;
}

function openLoot(id) {
  const x = T.loot().find((y) => y.id === id);
  if (!x) return;
  const who = T.takers();
  const el = sheet(T.label(x), `<p class="muted small">${esc(T.about(x) || 'No price given')}</p>
    ${x.n > 1 ? `<label>How many of ${x.n}<input type="number" inputmode="numeric" min="1" max="${x.n}" id="loot-n" value="${x.n}"></label>` : ''}
    ${who.length && isOn() ? '<button class="wide primary" data-to="bag">Put in the party bag</button>' : ''}
    ${who.map((c) => `<button class="wide ${!isOn() && who.length === 1 ? 'primary' : ''}" data-to="${c.id}">Give to ${esc(c.name)}</button>`).join('') || '<p class="muted small">Finish a character first, then it can go in their gear.</p>'}
    <button class="wide danger" data-drop>Leave it behind</button>
    <p class="muted small">You can keep it, or sell it later for its full price.</p>`);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-to], [data-drop]');
    if (!b) return;
    const n = Math.max(1, SW.num(el.querySelector('#loot-n')?.value, x.n));
    closeSheet();
    if (b.dataset.to) { T.give([id], b.dataset.to, n); told(b.dataset.to); } else T.drop(id, n);
  });
}
const told = (pc) => toast(pc === 'bag' ? 'In the party bag' : `In ${SW.play().pcs.find((c) => c.id === pc)?.name}'s gear`);

export const actions = {
  lootOpen: (el) => openLoot(el.dataset.id),
  lootAll: (el) => { T.give(T.waiting().map((x) => x.id), el.dataset.id); told(el.dataset.id); },
  lootPast: () => { ui.lootPast = !ui.lootPast; }, // the browser opens/closes it; we just remember
};
