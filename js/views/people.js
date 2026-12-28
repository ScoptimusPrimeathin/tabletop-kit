// =============================================================
// views/people.js — the character generator on screen
// -------------------------------------------------------------
// openMaker: one line per detail, each with its own 🎲 and lock.
// Nothing is saved until you tap Save. Until then the draft is in
// ui.makers, so closing the pop-up by accident loses nothing.
// aboutLines: what was saved, for a card or a sheet.
// =============================================================

import { ui, state, save as store } from '../state.js';
import { groupsFor, read, write, rollAll, rollLine, optionsFor, summary, glance, hasAbout, hasUne, linesOff, unlinked, coveredBy, COVERS, LABELS } from '../people.js';
import { esc, fold, sheet, closeSheet, toast } from '../ui.js';

const drafts = () => (ui.makers ??= {});
/** In the short version: the lines to show anyway, because they're filled in. In the full one: null. */
const short = (v) => (state.settings.makerShort ? new Set(Object.keys(v).filter((k) => v[k])) : null);
/** The groups on screen now. A line you switched off still shows when it's filled in. */
const shownFor = (who, v) => groupsFor(who, short(v), linesOff(who), new Set(Object.keys(v).filter((k) => v[k])));
const idOf = (who) => `${who.type}:${who.fresh ? 'new' : who.it.id}`;

/**
 *   who:   { type, it, fresh } (see ../people.js); fresh: someone who doesn't exist yet, so everything is rolled
 *   title: of the pop-up
 *   save:  runs after the lines are written to `who.it`
 */
export function openMaker(who, { title, save, saveLabel = 'Save' }) {
  const id = idOf(who);
  let d = drafts()[id];
  if (!d) {
    const v = read(who);
    if (who.fresh) d = { v: rollAll(who, v, new Set(), short(v)), locked: new Set() };
    // What you already have stays until you unlock it.
    else d = { v, locked: new Set(Object.keys(v).filter((k) => v[k])) };
    drafts()[id] = d;
  }
  const el = sheet(title, '');
  const body = el.querySelector('.sheet-body');
  const row = ([k, label]) => {
    const on = d.locked.has(k);
    return `<div class="maker-row">
      <button class="icon-btn" data-roll="${k}" aria-label="Roll ${esc(label)} again">🎲</button>
      <label><span class="small">${esc(label)}</span><textarea rows="1" data-line="${k}">${esc(d.v[k] || '')}</textarea></label>
      ${['name', 'une', 'motives'].includes(k) ? '<span class="maker-pick"></span>' : `<span class="maker-pick">▾<select data-pick="${k}" aria-label="Pick ${esc(label)} from the list"><option value="">Pick from the list</option>${optionsFor(k, d.v).map((o) => `<option>${esc(o)}</option>`).join('')}</select></span>`}
      <button class="icon-btn lock ${on ? 'on' : ''}" data-lock="${k}" aria-pressed="${on}" aria-label="Keep ${esc(label)}">${on ? '🔒' : '🔓'}</button></div>`;
  };
  const grow = (t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
  const sum = () => esc(summary(d.v)) || '<span class="muted">Nothing here yet. Roll, or type your own.</span>';
  // Switching lines on and off, in the same pop-up.
  const drawLines = () => {
    const off = state.settings.makerOff;
    body.innerHTML = `<p class="muted small">For everyone you make, in every campaign. Switching a line off never deletes what someone already has.</p>
      ${groupsFor(who).map(([name, lines]) => `<h3>${esc(name)}</h3>${lines.filter(([k]) => k !== 'name' && !unlinked().includes(k)).map(([k, label]) => { const by = coveredBy(who, k); return `<label class="toggle"><input type="checkbox" data-use="${k}" ${off.includes(k) ? '' : 'checked'}> ${esc(label)}${by ? ` <span class="muted small">(“${esc(LABELS[by])}” takes its place)</span>` : ''}</label>`; }).join('')}`).join('')}
      <div class="row spread maker-end"><span></span><button class="primary" data-lines-done>Done</button></div>`;
    body.scrollTop = 0;
  };
  const draw = () => {
    const top = body.scrollTop;
    body.innerHTML = `
      <div class="maker-top"><p class="interp" data-sum>${sum()}</p>
        <div class="segmented"><button data-size="short" class="${state.settings.makerShort ? 'on' : ''}">Short</button><button data-size="full" class="${state.settings.makerShort ? '' : 'on'}">Full</button></div>
        <button class="wide" data-all>🎲 Roll everything that isn't locked</button></div>
      ${shownFor(who, d.v).map(([name, lines]) => `<details class="maker-group" data-group="${esc(name)}" ${d.closed?.has(name) ? '' : 'open'}><summary><b>${esc(name)}</b><button data-rollgroup="${esc(name)}" aria-label="Roll ${esc(name)} again">🎲 Roll these</button></summary>${lines.map(row).join('')}</details>`).join('')}
      <button class="wide" data-lines>☑ Choose which lines to use</button>
      <p class="muted small">▾ picks from the list. For someone of a certain age, gender or species, pick that first and roll the rest. Picking or typing locks a line. The lists are in Tables → General → People, and you can edit them.</p>
      <div class="row spread maker-end"><button data-cancel>${who.fresh ? 'Discard' : 'Cancel'}</button><button class="primary" data-save>${esc(saveLabel)}</button></div>`;
    body.querySelectorAll('textarea').forEach(grow);
    body.scrollTop = top;
  };
  draw();
  body.addEventListener('input', (e) => {
    const k = e.target.dataset.line;
    if (!k) return;
    d.v[k] = e.target.value.replace(/\n/g, ' ');
    grow(e.target);
    body.querySelector('[data-sum]').innerHTML = sum();
    if (!d.locked.has(k)) { // without a redraw, which would close the keyboard
      d.locked.add(k);
      const b = body.querySelector(`[data-lock="${k}"]`);
      b.textContent = '🔒'; b.classList.add('on'); b.setAttribute('aria-pressed', 'true');
    }
  });
  body.addEventListener('change', (e) => {
    const { use } = e.target.dataset;
    if (use) {
      const off = state.settings.makerOff.filter((x) => x !== use);
      state.settings.makerOff = e.target.checked ? off : [...off, use];
      store('settings');
      if (!d.locked.has(use) && !e.target.checked) d.v[use] = ''; // it was only rolled
      if (use in COVERS) { const top = body.scrollTop; drawLines(); body.scrollTop = top; }
      return;
    }
    const k = e.target.dataset.pick;
    if (!k || !e.target.value) return;
    d.v[k] = e.target.value;
    d.locked.add(k);
    draw();
  });
  body.addEventListener('toggle', (e) => {
    const g = e.target.dataset?.group;
    if (g) (d.closed ??= new Set())[e.target.open ? 'delete' : 'add'](g);
  }, true);
  body.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { roll, lock, size, rollgroup } = b.dataset;
    if (size && (size === 'short') !== state.settings.makerShort) {
      const before = groupsFor(who).flatMap(([, lines]) => lines.map(([k]) => k));
      state.settings.makerShort = size === 'short';
      store('settings');
      const few = groupsFor(who, new Set()).flatMap(([, lines]) => lines.map(([k]) => k));
      const extra = before.filter((k) => !few.includes(k));
      // Short drops what was only rolled. Full rolls the new lines for someone new.
      if (size === 'short') extra.forEach((k) => { if (!d.locked.has(k)) d.v[k] = ''; });
      else if (who.fresh) d.v = rollAll(who, d.v, d.locked, null, extra);
      draw();
    }
    if (rollgroup) {
      e.preventDefault(); // it sits in the group's heading, which would fold
      const lines = shownFor(who, d.v).find(([name]) => name === rollgroup)[1].map(([k]) => k);
      if (lines.every((k) => d.locked.has(k))) toast('Every line here is locked');
      d.v = rollAll(who, d.v, d.locked, short(d.v), lines);
      draw();
    }
    if (roll) {
      d.v[roll] = rollLine(roll, d.v, who, true);
      if (!d.v[roll]) toast(roll === 'trait' ? 'No list for this species. Type one if you like' : 'That list is empty');
      draw();
    }
    if (lock) { if (d.locked.has(lock)) d.locked.delete(lock); else d.locked.add(lock); draw(); }
    if ('all' in b.dataset) {
      d.v = rollAll(who, d.v, d.locked, short(d.v));
      draw();
      if (shownFor(who, d.v).every(([, lines]) => lines.every(([k]) => d.locked.has(k)))) toast('Every line is locked');
    }
    if ('lines' in b.dataset) drawLines();
    if ('linesDone' in b.dataset) draw();
    if ('cancel' in b.dataset) { delete drafts()[id]; closeSheet(); }
    if ('save' in b.dataset) {
      write(who, d.v);
      delete drafts()[id];
      closeSheet();
      save();
    }
  });
}

/** Labels in front, so you can find one line without reading them all. */
const table = (rows) => `<dl class="facts">${rows.map(([label, text]) => `<dt>${esc(label)}</dt><dd>${esc(text)}</dd>`).join('')}</dl>`;
/** What is folded below the glance: [name, groups]. */
const PARTS = [
  ['Looks in detail', ['Face', 'Body', 'Style', 'Noticeable features']], ['Personality in detail', ['Personality']], ['How they talk', ['How they talk']],
  ['Likes and dislikes', ['Likes and dislikes']], ['Views', ['Views']], ['Life', ['Life']], ['Hooks and secret', ['Hooks']],
];

/** The saved lines: the main ones at a glance, and every line below, folded by subject. */
export function aboutLines(who) {
  if (!hasAbout(who) && !hasUne(who)) return '';
  const v = read(who);
  const g = glance(who);
  const groups = Object.fromEntries(groupsFor(who));
  const part = ([name, from]) => {
    const rows = from.flatMap((x) => groups[x] || []).filter(([k]) => v[k]).map(([k, label]) => [label, v[k]]);
    return rows.length ? fold(`about:${who.type}:${who.it.id}:${name}`, `${esc(name)} <span class="muted small">${rows.length}</span>`, table(rows), 'about-fold') : '';
  };
  return `${g.line ? `<p class="about-line">${esc(g.line)}</p>` : ''}${g.rows.length ? table(g.rows) : ''}${PARTS.map(part).join('')}`;
}
