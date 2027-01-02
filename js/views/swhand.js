// =============================================================
// views/swhand.js — the window to change numbers by hand (v0.8.84)
// Rules in ../swhand.js.
// =============================================================

import { emit } from '../state.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as H from '../swhand.js';
import { esc, toast, sheet, closeSheet, askConfirm } from '../ui.js';

const SHORT = { money: ['own:g', 'own:rep'] }; // a few boxes instead of all of them

const box = (f) => `<label>${esc(f.label)}${f.adj ? ` <span class="small">(${SW.signed(f.adj)} by hand)</span>` : ''}${f.options
  ? `<select data-hand="${esc(f.key)}">${f.options.map((o) => `<option ${o === f.value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
  // Number pads on a phone have no minus key, so only boxes that never need one get it.
  : `<input type="text" inputmode="${f.min === 0 ? 'numeric' : 'text'}" autocomplete="off" data-hand="${esc(f.key)}" value="${f.value}">`}</label>`;

/** only: 'money' for that pair, the name of a group to open it first, or nothing. */
function open(only = '') {
  const c = SW.pc(); const b = c.build;
  const groups = H.groups(c); const few = SHORT[only];
  const body = few ? `<div class="sw-fields">${groups.flatMap((g) => g.fields).filter((f) => few.includes(f.key)).map(box).join('')}</div>`
    : groups.map((g) => `<details class="ref" ${g.id === only ? 'open' : ''}><summary><b>${esc(g.name)}</b></summary><div class="sw-fields">${g.fields.map(box).join('')}</div>
      ${g.id === 'attacks' ? '<p class="muted small">One weapon only? Tap ✎ beside it on Rolls.</p>' : ''}${g.id === 'classes' ? '<p class="muted small">This uses or frees XP as the book has it. XP to spend is under Money and rewards.</p>' : ''}</details>`).join('');
  const el = sheet(few ? `${c.name}: money and reputation` : `Change ${c.name}'s numbers`, `
    <p class="muted small">${few ? 'Type what there should be. History on Profile keeps the change, and you can undo it there.' : 'Type what a number should be. Gear and level-ups still count on top of it later. Empty a box to go back to the rulebook\'s number.'}</p>
    ${body}
    <div class="gm-foot hand-foot">${!few && H.count(b) ? `<button data-book>All back to the rulebook (${H.count(b)})</button>` : ''}<button class="primary grow" data-ok>Save</button></div>`);
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-ok]')) {
      const typed = Object.fromEntries([...el.querySelectorAll('[data-hand]')].map((x) => [x.dataset.hand, x.value]));
      const no = H.change(c, typed);
      if (no) { toast(no); return; }
    } else if (e.target.closest('[data-book]')) {
      if (!(await askConfirm('Put every worked-out number back to what the rulebook gives? Money, XP, class levels and what you changed for one weapon stay.', 'Put back'))) return;
      H.reset(b);
    } else return;
    closeSheet(); B.touch(c); emit();
  });
}

export const handChip = (only, label = '✎ Edit') => `<button class="chip" data-act="handOpen" data-id="${only}">${label}</button>`;
export const actions = { handOpen: (el) => open(el.dataset.id || '') };
