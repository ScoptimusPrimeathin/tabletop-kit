// =============================================================
// views/swchecks.js — the Checks card of the Rolls screen, and every
// skill check by name (v0.8.73). Rules in ../swchecks.js.
// =============================================================

import { ui, emit } from '../state.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as K from '../swchecks.js';
import { star } from './swfavs.js';
import { helpRow, moreRow } from './swgm.js';
import { esc, sheet, closeSheet } from '../ui.js';

const d = (key) => esc(ui.drafts[key] ?? '');
const field = (key, label, hint) => `<label>${label}
  <input type="number" inputmode="numeric" data-draft="${key}" value="${d(key)}" placeholder="${hint}"></label>`;
const tile = (act, id, name, sv, more = '') => `<button data-act="${act}" data-id="${esc(id)}" ${more}><span>${esc(name)}</span><b>${SW.signed(sv)}</b></button>`;

/** In natural surroundings? A Ranger who is no Scout is, until you say otherwise. Not saved. */
const nature = (b) => ui.swNature ?? !b.classes.Scout;
/** A check by name for this character, as it stands now. */
export const of = (c, name, der = c.build?.done && B.book() ? B.derive(c.build) : null) => (der ? K.named(c.build, der, name, nature(c.build)) : null);

/** der: the numbers of a finished sheet, or null. */
export function card(c, der) {
  const edit = ui.swChecksEdit;
  return `<section class="card">
    <div class="row spread"><h3>Checks</h3><button class="chip" data-act="checksEdit" aria-pressed="${!!edit}">${edit ? 'Done' : 'Edit'}</button></div>
    <div class="sw-fields">${field('swTarget', 'Target Number', 'just roll')}${field('swMod', 'Bonus or penalty', '0')}</div>
    ${helpRow()}
    ${edit ? `<div class="chip-row">${c.checks.map((k) => `<span class="chip fav"><button data-act="editCheck" data-id="${k.id}">${esc(k.name)} ${SW.signed(k.sv)}</button>${star('check', k.id, k.name, 'x')}<button class="x" data-act="editCheck" data-id="${k.id}" aria-label="Edit ${esc(k.name)}">✎</button></span>`).join('')}
      <button class="chip ghost" data-act="editCheck">＋ Check</button></div>`
    : `<div class="sw-checks">${c.checks.map((k) => tile('check', k.id, k.name, k.sv)).join('')}${tile('straight', '', 'Straight roll', 0)}</div>`}
    ${der ? `<h4>Anyone can try</h4><div class="sw-checks">${K.ANYONE.map((n) => { const k = of(c, n, der); return tile('skill', n, n, k.sv, `title="${esc(k.what)}"`); }).join('')}</div>
    <button class="wide" data-act="checksAll">🔎 All checks by name</button>` : ''}
    ${moreRow()}
  </section>`;
}

/** Every named check, the ones you are trained in first. */
function openAll() {
  const c = SW.pc();
  const el = sheet('All checks', `<input type="search" id="ck-q" placeholder="Find a check, such as lie or door" aria-label="Find a check">
    ${K.outdoors(c.build) ? `<label class="toggle"><input type="checkbox" id="ck-nature" ${nature(c.build) ? 'checked' : ''}> In natural surroundings <span class="muted small">(a Ranger needs them for some checks)</span></label>` : ''}
    <div id="ck-list"></div>`);
  el.classList.add('find-sheet', 'checks-sheet');
  const box = el.querySelector('#ck-list');
  const draw = () => {
    const words = el.querySelector('#ck-q').value.toLowerCase().split(/\s+/).filter(Boolean);
    const der = B.derive(c.build);
    const all = Object.keys(K.SKILLS).map((n) => of(c, n, der)).filter((k) => words.every((w) => `${k.name} ${k.what}`.toLowerCase().includes(w)));
    const row = (k) => `<div class="ck-row"><span class="grow"><b>${esc(k.name)}</b><br><span class="small">${esc(k.what)}</span>${k.none ? '' : `<br><span class="muted small">${esc(k.from)}</span>`}</span>${star('skill', k.name, k.name)}<button data-roll="${esc(k.name)}" aria-label="Roll ${esc(k.name)}">🎲 ${SW.signed(k.sv)}</button></div>`;
    const group = (name, list) => (list.length ? `<h3>${name}</h3>${list.map(row).join('')}` : '');
    const free = (k) => K.ANYONE.includes(k.name);
    const by = (a, b) => a.name.localeCompare(b.name);
    box.innerHTML = group(`${esc(c.name)} is trained`, all.filter((k) => !k.none && !free(k)).sort(by)) + group(`Anyone can try: level ${der.level}`, all.filter(free))
      + group('Untrained: only the two dice', all.filter((k) => k.none).sort(by)) || '<p class="muted">Nothing matches. Try another word.</p>';
  };
  draw();
  el.querySelector('#ck-q').addEventListener('input', draw);
  el.querySelector('#ck-nature')?.addEventListener('change', (e) => { ui.swNature = e.target.checked; draw(); emit(); });
  el.addEventListener('click', (e) => {
    const fav = e.target.closest('[data-act=fav]');
    if (fav) { e.stopPropagation(); favorite(fav); draw(); return; } // redrawn: app.js would take it for a second tap
    const t = e.target.closest('[data-roll]');
    if (!t) return;
    closeSheet();
    roll({ dataset: { id: t.dataset.roll } });
  });
}
// The taps that live elsewhere: ☆ in swfavs.js, the roll with its Target Number in swordworld.js.
let favorite; let roll;
export const wire = (x) => { ({ favorite, roll } = x); };

export const actions = {
  checksAll: () => openAll(),
  checksEdit: () => { ui.swChecksEdit = !ui.swChecksEdit; emit(); },
};
