// =============================================================
// views/swdata.js — data from your Sword World books (Settings →
// Sword World, v0.8.73; it was on the Rolls screen before)
// -------------------------------------------------------------
// Imports your private data file and takes Power rows by hand.
//   Global (shared by all campaigns): state.sw
// =============================================================

import { state, emit } from '../state.js';
import { esc, toast, sheet, closeSheet, openJSON, askText } from '../ui.js';
import * as SW from '../swordworld.js';
import { importMonsters, monsters } from '../swmonsters.js';
import * as B from '../swbuilder.js';
import { importLibrary } from '../swlibrary.js';
import * as ST from '../swstory.js';
import { importExtras } from '../swextras.js';
import { importLine } from '../swline.js';

export function powersCard() {
  const powers = Object.keys(state.sw.powers || {}).sort((a, b) => a - b);
  return `<section class="card">
    <h3>Data from your books <span class="muted small">(shared by all campaigns)</span></h3>
    <p class="muted small">${powers.length} Power rows and ${monsters().length} monsters saved${state.sw.builder ? `, plus the character builder (${state.sw.builder.races.length} races, ${state.sw.builder.classes.length} classes)` : ''}. Import your private Sword World file, or type a Power row from your book.</p>
    <div class="row"><button class="grow" data-act="importData">Import file</button><button class="grow" data-act="newRow">＋ Type a Power row</button></div>
    ${powers.length ? `<details class="help"><summary>Show saved Power rows</summary><div class="chip-row">
      ${powers.map((n) => `<button class="chip" data-act="editRow" data-power="${n}">${n}</button>`).join('')}</div></details>` : ''}
  </section>`;
}

/** On the Characters tab, as long as there is nothing to roll damage with. */
export const firstImport = () => (B.book() || Object.keys(state.sw.powers || {}).length ? '' : `<section class="card"><h3>Your books</h3>
  <p class="muted small">Import your private Sword World file for the character builder, the monsters and damage rolls. Later you find this in Settings, Sword World.</p>
  <button class="primary wide" data-act="importData">Import file</button></section>`);

function openRow(power) {
  const row = SW.powerRow(power) || [];
  const el = sheet(`Power ${power}`, `
    <p class="muted small">The ten numbers from this Power's line in your book, for 2d rolls of 3 to 12.</p>
    <label>Paste all ten<input type="text" id="sw-paste" inputmode="numeric" autocomplete="off"></label>
    <div class="sw-row-grid">${Array.from({ length: 10 }, (_, i) => `<label>${i + 3}<input type="number" min="0" data-cell value="${row[i] ?? ''}"></label>`).join('')}</div>
    <div class="row spread"><span></span><button class="primary" data-ok>Save</button></div>`);
  const cells = [...el.querySelectorAll('[data-cell]')];
  el.querySelector('#sw-paste').addEventListener('input', (e) => {
    const nums = SW.parseRow(e.target.value);
    if (nums) cells.forEach((c, i) => { c.value = nums[i]; });
  });
  el.querySelector('[data-ok]').addEventListener('click', () => {
    try { SW.setPowerRow(power, cells.map((c) => (c.value === '' ? NaN : Number(c.value)))); }
    catch (e) { toast(e.message); return; }
    closeSheet(); emit();
  });
}

export const actions = {
  newRow: async () => {
    const n = await askText('Which Power?');
    if (n == null) return;
    if (!/^\d+$/.test(n.trim())) return toast('Power is a whole number');
    openRow(+n);
  },
  editRow: (el) => openRow(+el.dataset.power),
  importData: async () => {
    try {
      const file = await openJSON();
      if (file?.format !== 'tabletop-kit-swordworld') throw new Error("That file isn't a Sword World data file.");
      const rows = SW.importPowers(file);
      const { added, kept } = importMonsters(Array.isArray(file.monsters) ? file.monsters : []);
      const built = B.importBuilder(file.builder);
      const entries = importLibrary(file.library);
      const lives = ST.importStory(file.story, file.story2);
      const more = importExtras(file.extras);
      const line = importLine(file.line);
      if (!rows && !added && !kept && !built && !entries && !lives && !more && !line) throw new Error('Nothing to import in that file.');
      toast(`${rows} Power rows, ${added} monsters${kept ? ` (kept ${kept} you changed)` : ''}${built ? `, ${built.classes} classes, ${built.feats} feats, ${built.gear} items` : ''}${entries ? `, ${entries} spells and techniques` : ''}${lives ? ', life story tables' : ''}${more ? ', optional rules' : ''}${line ? ", Daemon's Line" : ''}`);
      emit();
    } catch (e) { toast(e.message); }
  },
};
