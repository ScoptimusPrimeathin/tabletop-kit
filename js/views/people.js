// =============================================================
// views/people.js — the character generator on screen
// -------------------------------------------------------------
// openMaker: one line per detail, each with its own 🎲 and lock.
// Nothing is saved until you tap Save. Until then the draft is in
// ui.makers, so closing the pop-up by accident loses nothing.
// aboutCard: what was saved, for a card or a sheet.
// =============================================================

import { ui } from '../state.js';
import { groupsFor, read, write, rollAll, rollLine, summary, hasAbout } from '../people.js';
import { esc, sheet, closeSheet, toast } from '../ui.js';

const drafts = () => (ui.makers ??= {});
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
    if (who.fresh) d = { v: rollAll(who, v, new Set()), locked: new Set() };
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
      <button class="icon-btn lock ${on ? 'on' : ''}" data-lock="${k}" aria-pressed="${on}" aria-label="Keep ${esc(label)}">${on ? '🔒' : '🔓'}</button></div>`;
  };
  const grow = (t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
  const sum = () => esc(summary(d.v)) || '<span class="muted">Nothing here yet. Roll, or type your own.</span>';
  const draw = () => {
    const top = body.scrollTop;
    body.innerHTML = `
      <div class="maker-top"><p class="interp" data-sum>${sum()}</p>
        <button class="wide" data-all>🎲 Roll everything that isn't locked</button></div>
      ${groupsFor(who).map(([name, lines]) => `<h3>${esc(name)}</h3>${lines.map(row).join('')}`).join('')}
      <p class="muted small">Typing in a line locks it. The lists are in Tables → General → People, and you can edit them.</p>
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
  body.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { roll, lock } = b.dataset;
    if (roll) {
      d.v[roll] = rollLine(roll, d.v, who, true);
      if (!d.v[roll]) toast(roll === 'trait' ? 'No list for this species. Type one if you like' : 'That list is empty');
      draw();
    }
    if (lock) { if (d.locked.has(lock)) d.locked.delete(lock); else d.locked.add(lock); draw(); }
    if ('all' in b.dataset) {
      d.v = rollAll(who, d.v, d.locked);
      draw();
      if (groupsFor(who).every(([, lines]) => lines.every(([k]) => d.locked.has(k)))) toast('Every line is locked');
    }
    if ('cancel' in b.dataset) { delete drafts()[id]; closeSheet(); }
    if ('save' in b.dataset) {
      write(who, d.v);
      delete drafts()[id];
      closeSheet();
      save();
    }
  });
}

/** The saved lines, by group, with a summary on top. Hooks stay folded, because they're spoilers. */
export function aboutLines(who) {
  if (!hasAbout(who)) return '';
  const v = read(who);
  // Name and occupation, and a sheet's gender and age, are already on the card.
  const skip = who.type === 'pc' ? ['gender', 'age', 'species'] : ['name', 'job'];
  const part = ([name, lines]) => {
    const some = lines.filter(([k]) => v[k] && !skip.includes(k));
    if (!some.length) return '';
    const list = name === 'Hooks'
      ? some.map(([k, label]) => `<div><span class="muted">${esc(label)}:</span> ${esc(v[k])}</div>`).join('')
      : `<div>${some.map(([k]) => esc(v[k])).join(' · ')}</div>`;
    return name === 'Hooks' ? `<details class="help"><summary>Hooks and secret</summary><div class="small">${list}</div></details>`
      : `<div class="about-part"><span class="muted small">${esc(name)}</span>${list}</div>`;
  };
  return `<p class="interp">${esc(summary(v))}</p>${groupsFor(who).map(part).join('')}`;
}
