// =============================================================
// views/swpc.js — the ⋯ menu of a Sword World character (v0.8.23)
// -------------------------------------------------------------
// The same menu on Rolls and Characters: rename, copy, archive,
// delete. Archived characters are listed here too.
// Per campaign: an archived character has `archived: true`.
// =============================================================

import { ui, save, emit } from '../state.js';
import * as SW from '../swordworld.js';
import { openLook } from './looks.js';
import { esc, sheet, closeSheet, toast, askText, askConfirm } from '../ui.js';

export const pcMenuChip = (c) => `<button class="chip ghost" data-act="pcMenu" aria-label="${esc(c.name)}: rename, copy, archive or delete">⋯</button>`;

/** Another character is on screen now. */
function moved() {
  ui.results.swordworld = null;
  ui.swbEdit = false;
  document.getElementById('main').scrollTop = 0;
  emit();
}

export function openPcMenu() {
  const c = SW.pc();
  const away = SW.play().pcs.filter((x) => x.archived);
  const el = sheet(c.name, `
    <button class="wide" data-do="rename">✎ Rename</button>
    <button class="wide" data-do="look">🎨 Color and emoji in the log</button>
    <button class="wide" data-do="copy">⧉ Make a copy</button>
    <button class="wide" data-do="archive">🗄 Archive <span class="muted small">(hide, keep everything)</span></button>
    ${c.build ? '<button class="wide danger" data-do="sheet">Delete only the sheet <span class="small">(typed weapons and checks stay)</span></button>' : ''}
    <button class="wide danger" data-do="delete">Delete ${esc(c.name)}</button>
    ${away.length ? `<h3>Archived</h3>${away.map((x) => `<div class="row spread"><span>${esc(x.name)}</span>
      <button class="chip" data-back="${esc(x.id)}">Bring back</button></div>`).join('')}` : ''}`);
  el.addEventListener('click', async (e) => {
    const back = e.target.closest('[data-back]');
    if (back) { closeSheet(); SW.archivePc(away.find((x) => x.id === back.dataset.back), false); moved(); return; }
    const act = e.target.closest('[data-do]')?.dataset.do;
    if (!act) return;
    closeSheet();
    if (act === 'rename') rename(c);
    if (act === 'look') openLook({ who: `pc:${c.id}` });
    if (act === 'copy') { SW.copyPc(c); moved(); toast('Copied. Rename it from the same menu'); }
    if (act === 'archive') {
      SW.archivePc(c, true); moved();
      toast(`${c.name} is archived`, { label: 'Undo', run: () => { SW.archivePc(c, false); moved(); } });
    }
    if (act === 'sheet') removeSheet(c);
    if (act === 'delete') {
      if (!(await askConfirm(`Delete ${c.name} with their ${c.build ? 'sheet, ' : ''}weapons and checks?`, 'Delete'))) return;
      const undo = SW.removePc(c.id);
      moved();
      toast(`${c.name} is deleted`, { label: 'Undo', run: () => { undo(); moved(); } });
    }
  });
}

export async function rename(c = SW.pc()) {
  const name = (await askText('Character name', c.name))?.trim();
  if (!name) return;
  c.name = name;
  if (c.build) c.build.updatedAt = Date.now();
  save('swPlay'); emit();
}

async function removeSheet(c) {
  if (!(await askConfirm(`Delete ${c.name}'s sheet? The weapons and checks on the Rolls screen stay. This can't be undone.`, 'Delete sheet'))) return;
  for (const x of [...c.weapons, ...c.checks]) delete x.from;
  if (c.know) delete c.know.from;
  delete c.build;
  save('swPlay'); moved();
}
