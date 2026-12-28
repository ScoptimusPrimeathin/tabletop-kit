// =============================================================
// views/swfate.js — the Change Fate button (v0.8.34)
// -------------------------------------------------------------
// Shows what a turned-over roll would give before you decide. Used by the
// fight screen and the Rolls result. Rules: ../swfate.js.
// =============================================================

import { esc, sheet, closeSheet } from '../ui.js';
import * as Fate from '../swfate.js';

/** The button under a result, or nothing when no roll can be turned over. */
export const fateButton = (n, act) => (n ? `<div class="chip-row"><button class="chip" data-act="${act}">🔄 Change Fate</button></div>` : '');

const pair = (d) => `[${d.join(', ')}]`;
/** list: [{ name, what, from, to, was, then }]. use(x) runs for the one that is chosen. */
export function askFate(list, use) {
  const el = sheet('Change Fate', `${list.map((x, i) => `<div class="fate"><b>${esc(x.name)}</b>, ${esc(x.what)}
      <div class="fate-row"><span class="muted small">Now</span><span>${pair(x.from)}</span><span>${esc(x.was)}</span></div>
      <div class="fate-row"><span class="muted small">Turned</span><b>${pair(x.to)}</b><b>${esc(x.then)}</b></div>
      <button class="wide primary" data-fate="${i}">Turn it over</button></div>`).join('')}
    <p class="muted small">Once a day for each Human. A new day (Rest, on the sheet) gives it back.</p>
    <button class="wide" data-close>Leave it as it is</button>`);
  el.addEventListener('click', (e) => {
    const i = e.target.closest('[data-fate]')?.dataset.fate;
    if (i == null) return;
    closeSheet(); use(list[i]);
  });
}

/** On the character's sheet, next to HP and MP. */
export const fateLine = (c) => (Fate.knows(c) ? `<label class="toggle small"><input type="checkbox" data-act="swpFate" ${Fate.ready(c) ? '' : 'checked'}> Change Fate used today</label>` : '');
