// =============================================================
// views/swfairy.js — choosing a Fairy Tamer's types of the day (v0.8.51)
// -------------------------------------------------------------
// The card on the sheet and the Rolls screen, the line above spell lists
// and in fights, and the picker. Rules: ../swfairy.js.
// =============================================================

import { emit } from '../state.js';
import { esc, sheet, closeSheet } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as Y from '../swfairy.js';

const NAMES = { 4: 'Four elements', 3: 'Three elements', 6: 'All six' };
const typeList = (types) => types.map((t) => `<span class="fairy-name">${Y.ICONS[t]} ${esc(t)}</span>`).join(' · ');
const button = (c, label, cls = '') => `<button class="chip ${cls}" data-act="fairyPick" data-id="${esc(c.id)}">${label}</button>`;

/** How many spells the gems hide, and what to do about it. */
function gemLine(b, t) {
  const { n, basic } = Y.hiddenByGems(b);
  const text = t ? Y.gemWarning(b, t.types) : '';
  if (!n && !text) return '';
  const none = basic && !text ? "Basic Fairy Magic needs a Fairy Tamer's Gem for your level too." : '';
  return `<p class="warn small">${n ? `<b>${n} spell${n === 1 ? '' : 's'} hidden because of your gems.</b> ` : ''}${esc([text, none].filter(Boolean).join(' '))}</p>`;
}

/** Today's types in one line, with the way to change them. '' for everyone who isn't a Fairy Tamer. */
export function fairyLine(c) {
  const b = c?.build;
  if (!b?.done || !Y.levelOf(b)) return '';
  const t = Y.today(b);
  const why = gemLine(b, t);
  if (!t) return `<div class="row spread fairy-line"><span class="warn small">No elements chosen for today, so only Basic Fairy Magic works.</span>${button(c, '🧚 Choose', 'primary')}</div>${why}`;
  return `<div class="row spread fairy-line"><span class="small">${typeList(t.types)}<br><span class="muted">${t.mode === 4 ? '' : `Spells to rank ${t.rank}${t.mode === 6 ? ', and Chaos spells' : ''}. `}${t.old ? "Still yesterday's choice." : ''}</span></span>${button(c, t.old ? '🧚 New day: choose' : 'Change', t.old ? 'primary' : '')}</div>${why}`;
}

export function fairyCard(c) {
  const line = fairyLine(c);
  if (!line) return '';
  return `<section class="card"><h3>Today's fairies</h3>${line}</section>`;
}

const GEM_WORD = { ok: '💎 gem ready', low: 'gem too low', away: 'gem not equipped', none: 'no gem', unsure: 'gem not set' };
const pickOne = (value) => ['', ...Y.TYPES].map((t) => `<option value="${t}" ${t === value ? 'selected' : ''}>${t || 'Not set'}</option>`).join('');
/** Which element each gem is. One row for each piece. */
function gemRows(b) {
  const all = Y.gems(b);
  if (!all.length) return '<p class="muted small">No Fairy Tamer\'s Gems in this character\'s gear.</p>';
  return all.map((x, i) => `<label class="fairy-gem"><span>Gem ${i + 1} <span class="muted small">${[x.grade && B.gradeText(x.grade), x.worn ? esc(x.g.eq) : 'not worn on its own'].filter(Boolean).join(', ')}</span></span><select data-gem="${esc(x.g.uid)}" data-at="${x.at}">${pickOne(x.type)}</select></label>`).join('');
}

/** The picker. The elements only change with the button at the bottom; gems change right away. */
export function openFairies(c, atGems = false) {
  const b = c.build;
  const all = Y.patterns(Y.levelOf(b));
  const had = Y.today(b);
  let mode = had?.mode || 4;
  let types = [...(had?.types || [])];
  let open = atGems;
  const el = sheet(`${c.name}: today's fairies`, '<div id="fairy-pick"></div>');
  const about = { 4: (r) => `Spells to rank ${r}`, 3: (r) => `Spells to rank ${r}`, 6: (r) => `Spells to rank ${r}, plus Chaos spells` };
  const draw = () => {
    const now = mode === 6 ? Y.TYPES : types;
    const full = now.length === mode;
    const ready = Y.gemCheck(b, now);
    // An element you haven't chosen shows whether its gem would be ready.
    const word = (t) => { const at = now.includes(t) ? ready : Y.gemCheck(b, full ? [t] : [...now, t]); return Object.keys(GEM_WORD).find((k) => at[k].includes(t)); };
    const lacking = Y.gemWarning(b, now);
    el.querySelector('#fairy-pick').innerHTML = `
      ${all.length > 1 ? `<div class="fairy-modes">${all.map((p) => `<button class="${p.mode === mode ? 'primary' : ''}" data-mode="${p.mode}" aria-pressed="${p.mode === mode}"><b>${NAMES[p.mode]}</b><br><span class="small">${about[p.mode](p.rank)}</span></button>`).join('')}</div>` : ''}
      <p class="small">${mode === 6 ? 'Every element works today.' : `Choose ${mode}. <b>${types.length} of ${mode}</b>`}</p>
      <div class="fairy-types">${Y.TYPES.map((t) => { const on = now.includes(t); const w = word(t); return `<button class="${on ? 'primary' : ''}" data-type="${t}" aria-pressed="${on}" ${mode === 6 || (full && !on) ? 'disabled' : ''}>${Y.ICONS[t]} ${t}<br><span class="small" data-word="${w}">${w === 'ok' ? '' : '⚠️ '}${GEM_WORD[w]}</span></button>`; }).join('')}</div>
      ${lacking ? `<p class="warn small">${esc(lacking)} You can still choose, but spells without the right gem stay hidden.</p>` : ''}
      <button class="primary wide" data-ok ${full ? '' : 'disabled'}>${had?.old ? 'Use these today' : 'Save'}</button>
      <details class="help" ${open ? 'open' : ''}><summary>💎 Which element is each gem?</summary>${gemRows(b)}
        <p class="muted small">Each gem belongs to one element. It has to be worn, or be in a Gem Case you wear, and it is good for spells up to its level.</p></details>
      <p class="muted small">By the book you choose at 6:00 each morning, for the whole day, and each element needs its own gem. Basic Fairy Magic works with any of them.</p>`;
  };
  el.addEventListener('toggle', (e) => { open = e.target.open; }, true);
  el.addEventListener('change', (e) => {
    const id = e.target.dataset.gem;
    if (!id) return;
    open = true;
    Y.nameGem(b, id, +e.target.dataset.at, e.target.value);
    B.touch(c); draw(); emit();
  });
  draw();
  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.mode) { mode = +t.dataset.mode; types = types.slice(0, mode); draw(); }
    else if (t.dataset.type) { types = types.includes(t.dataset.type) ? types.filter((x) => x !== t.dataset.type) : [...types, t.dataset.type]; draw(); }
    else if (t.hasAttribute('data-ok')) {
      Y.choose(b, mode, mode === 6 ? Y.TYPES : types);
      B.touch(c); closeSheet(); emit();
    }
  });
}

/** For a gem in a list of gear: its element, and the way to set it. */
export const gemNote = (g) => (Y.isGem(g) ? g.fairy || 'element not set' : '');
export const gemChip = (c, g) => (Y.isGem(g) && Y.levelOf(c.build) ? '<button class="chip" data-act="fairyGems">💎 Set its element</button> ' : '');

export const actions = {
  fairyGems: () => openFairies(SW.pc(), true),
  fairyPick: (el) => { const c = SW.party().find((x) => x.id === el.dataset.id); if (c) openFairies(c); },
};
