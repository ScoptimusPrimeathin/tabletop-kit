// =============================================================
// views/people.js — the character generator on screen
// -------------------------------------------------------------
// openMaker: one line per detail, each with its own 🎲 and lock.
// It also makes places, with another kit (../placemaker.js).
// Nothing is saved until you tap Save. Until then the draft is in
// ui.makers, so closing the pop-up by accident loses nothing.
// aboutLines: what was saved, for a card or a sheet.
// =============================================================

import { ui, state, save as store } from '../state.js';
import { groupsFor, read, write, rollAll, rollLine, optionsFor, summary, glance, hasAbout, hasUne, linesOff, unlinked, coveredBy, COVERS, LABELS } from '../people.js';
import { pick } from '../rng.js';
import { esc, fold, sheet, closeSheet, toast } from '../ui.js';

const drafts = () => (ui.makers ??= {});

/**
 * What the pop-up needs to know about people. Places have their own (../placemaker.js).
 *   kinds:  (who) => [[id, icon, name, text]] to choose from, for a kit that has them; the one chosen is who.kind
 *   typed:  lines without a list · hidden: lines covered until you tap them
 */
const PEOPLE_KIT = {
  groupsFor, read, write, rollAll, rollLine, optionsFor, summary, linesOff, unlinked, coveredBy, covers: COVERS, labels: LABELS,
  useLine: (who, key, on) => {
    const off = state.settings.makerOff.filter((x) => x !== key);
    state.settings.makerOff = on ? off : [...off, key];
    store('settings');
  },
  switchedOff: () => state.settings.makerOff, // linesOff also has the ones left out for other reasons
  short: 'makerShort',
  typed: ['name', 'une', 'motives'],
  hidden: new Set(),
  linesText: 'For everyone you make, in every campaign. Switching a line off never deletes what someone already has.',
  help: '▾ picks from the list. For someone of a certain age, gender or species, pick that first and roll the rest. Picking or typing locks a line. The lists are in Tables → General → People, and you can edit them.',
};
const idOf = (who) => `${who.type}:${who.fresh ? 'new' : who.it.id}`;

/**
 *   who:   { type, it, fresh } (see ../people.js); fresh: someone who doesn't exist yet, so everything is rolled
 *   title: of the pop-up
 *   save:  runs after the lines are written to `who.it` · cancel: after Cancel or Discard
 *   kit:   who or what is made · note: a line above everything
 */
export function openMaker(who, { title, note = '', save, cancel = () => {}, saveLabel = 'Save', kit = PEOPLE_KIT }) {
  const id = idOf(who);
  const small = () => state.settings[kit.short];
  /** In the short version: the lines to show anyway, because they're filled in. In the full one: null. */
  const short = (v) => (small() ? new Set(Object.keys(v).filter((k) => v[k])) : null);
  /** The groups on screen now. A line you switched off still shows when it's filled in. */
  const shownFor = (v) => kit.groupsFor(who, short(v), kit.linesOff(who), new Set(Object.keys(v).filter((k) => v[k])));
  /** roll: fill in every line that is empty. What you already have stays until you unlock it. */
  const start = (roll = who.fresh, name = '') => {
    const v = kit.read(who);
    if (name) v.name = name;
    const locked = new Set(who.fresh ? (name ? ['name'] : []) : Object.keys(v).filter((k) => v[k]));
    d = drafts()[id] = { kept: {}, ...d, v: roll ? kit.rollAll(who, v, locked, short(v)) : v, locked, kind: who.kind, seen: new Set() };
  };
  let d = drafts()[id];
  if (d?.kind) who.kind = d.kind;
  const el = sheet(title, '');
  const body = el.querySelector('.sheet-body');
  /** Another kind has other lines. Going back to the one before brings its lines back. A name you locked goes along. */
  const setKind = (kind) => {
    const name = d?.locked.has('name') ? d.v.name : '';
    if (d) d.kept[d.kind] = { v: d.v, locked: d.locked, seen: d.seen };
    who.kind = kind;
    if (d?.kept[kind]) Object.assign(d, d.kept[kind], { kind });
    else start(true, name);
    if (name) { d.v.name = name; d.locked.add('name'); }
  };
  const drawKinds = () => {
    body.innerHTML = `${kit.kinds(who).map(([k, icon, name, text]) => `<button class="big-act" data-kind="${k}"><span class="ico">${icon}</span><span><b>${esc(name)}</b><span class="small">${esc(text)}</span></span></button>`).join('')}
      <button class="big-act" data-kind="any"><span class="ico">🎲</span><span><b>Surprise me</b><span class="small">Rolls the kind too</span></span></button>`;
  };
  const row = ([k, label]) => {
    const on = d.locked.has(k);
    return `<div class="maker-row">
      <button class="icon-btn" data-roll="${k}" aria-label="Roll ${esc(label)} again">🎲</button>
      ${kit.hidden.has(k) && d.v[k] && !d.seen.has(k) ? `<div class="maker-hidden"><span class="small">${esc(label)}</span><button data-see="${k}">🙈 Tap to see it</button></div>`
    : `<label><span class="small">${esc(label)}</span><textarea rows="1" data-line="${k}">${esc(d.v[k] || '')}</textarea></label>`}
      ${kit.typed.includes(k) ? '<span class="maker-pick"></span>' : `<span class="maker-pick">▾<select data-pick="${k}" aria-label="Pick ${esc(label)} from the list"><option value="">Pick from the list</option>${kit.optionsFor(k, d.v, who).map((o) => `<option>${esc(o)}</option>`).join('')}</select></span>`}
      <button class="icon-btn lock ${on ? 'on' : ''}" data-lock="${k}" aria-pressed="${on}" aria-label="Keep ${esc(label)}">${on ? '🔒' : '🔓'}</button></div>`;
  };
  const grow = (t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
  const sum = () => esc(kit.summary(d.v, who)) || '<span class="muted">Nothing here yet. Roll, or type your own.</span>';
  // Switching lines on and off, in the same pop-up.
  const drawLines = () => {
    const off = kit.switchedOff ? kit.switchedOff() : kit.linesOff(who);
    body.innerHTML = `<p class="muted small">${kit.linesText}</p>
      ${kit.groupsFor(who).map(([name, lines]) => `<h3>${esc(name)}</h3>${lines.filter(([k]) => k !== 'name' && !kit.unlinked().includes(k)).map(([k, label]) => { const by = kit.coveredBy(who, k); return `<label class="toggle"><input type="checkbox" data-use="${k}" ${off.includes(k) ? '' : 'checked'}> ${esc(label)}${by ? ` <span class="muted small">(“${esc(kit.labels[by])}” takes its place)</span>` : ''}</label>`; }).join('')}`).join('')}
      <div class="row spread maker-end"><span></span><button class="primary" data-lines-done>Done</button></div>`;
    body.scrollTop = 0;
  };
  const draw = () => {
    const top = body.scrollTop;
    body.innerHTML = `
      ${note ? `<p class="small">${esc(note)}</p>` : ''}<div class="maker-top"><p class="interp" data-sum>${sum()}</p>
        ${kit.kinds?.(who).length ? `<div class="segmented">${kit.kinds(who).map(([k, , name]) => `<button data-kind="${k}" class="${k === who.kind ? 'on' : ''}" aria-pressed="${k === who.kind}">${esc(name)}</button>`).join('')}</div>` : ''}
        <div class="segmented"><button data-size="short" class="${small() ? 'on' : ''}">Short</button><button data-size="full" class="${small() ? '' : 'on'}">Full</button></div>
        <button class="wide" data-all>🎲 Roll everything that isn't locked</button></div>
      ${shownFor(d.v).map(([name, lines]) => `<details class="maker-group" data-group="${esc(name)}" ${d.closed?.has(name) ? '' : 'open'}><summary><b>${esc(name)}</b><button data-rollgroup="${esc(name)}" aria-label="Roll ${esc(name)} again">🎲 Roll these</button></summary>${lines.map(row).join('')}</details>`).join('')}
      <button class="wide" data-lines>☑ Choose which lines to use</button>
      <p class="muted small">${kit.help}</p>
      <div class="row spread maker-end"><button data-cancel>${who.fresh ? 'Discard' : 'Cancel'}</button><button class="primary" data-save>${esc(saveLabel)}</button></div>`;
    body.querySelectorAll('textarea').forEach(grow);
    body.scrollTop = top;
  };
  if (!d && kit.kinds && !who.kind) drawKinds();
  else { if (!d) start(); draw(); }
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
      kit.useLine(who, use, e.target.checked);
      if (!d.locked.has(use) && !e.target.checked) d.v[use] = ''; // it was only rolled
      if (use in kit.covers) { const top = body.scrollTop; drawLines(); body.scrollTop = top; }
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
    const { roll, lock, size, rollgroup, kind, see } = b.dataset;
    if (kind && (!d || kind !== who.kind)) { setKind(kind === 'any' ? pick(kit.kinds(who))[0] : kind); draw(); body.scrollTop = 0; return; }
    if (see) { d.seen.add(see); draw(); }
    if (size && (size === 'short') !== small()) {
      const before = kit.groupsFor(who).flatMap(([, lines]) => lines.map(([k]) => k));
      state.settings[kit.short] = size === 'short';
      store('settings');
      const few = kit.groupsFor(who, new Set()).flatMap(([, lines]) => lines.map(([k]) => k));
      const extra = before.filter((k) => !few.includes(k));
      // Short drops what was only rolled. Full rolls the new lines for someone new.
      if (size === 'short') extra.forEach((k) => { if (!d.locked.has(k)) d.v[k] = ''; });
      else if (who.fresh || kit.kinds) d.v = kit.rollAll(who, d.v, d.locked, null, extra);
      draw();
    }
    if (rollgroup) {
      e.preventDefault(); // it sits in the group's heading, which would fold
      const lines = shownFor(d.v).find(([name]) => name === rollgroup)[1].map(([k]) => k);
      if (lines.every((k) => d.locked.has(k))) toast('Every line here is locked');
      lines.forEach((k) => { if (!d.locked.has(k)) d.seen.delete(k); });
      d.v = kit.rollAll(who, d.v, d.locked, short(d.v), lines);
      draw();
    }
    if (roll) {
      d.v[roll] = kit.rollLine(roll, d.v, who, true);
      d.seen.delete(roll);
      if (!d.v[roll]) toast(roll === 'trait' ? 'No list for this species. Type one if you like' : 'That list is empty');
      draw();
    }
    if (lock) { if (d.locked.has(lock)) d.locked.delete(lock); else d.locked.add(lock); draw(); }
    if ('all' in b.dataset) {
      d.seen = new Set([...d.seen].filter((k) => d.locked.has(k)));
      d.v = kit.rollAll(who, d.v, d.locked, short(d.v));
      draw();
      if (shownFor(d.v).every(([, lines]) => lines.every(([k]) => d.locked.has(k)))) toast('Every line is locked');
    }
    if ('lines' in b.dataset) drawLines();
    if ('linesDone' in b.dataset) draw();
    if ('cancel' in b.dataset) { delete drafts()[id]; closeSheet(); cancel(); }
    if ('save' in b.dataset) {
      kit.write(who, d.v);
      delete drafts()[id];
      closeSheet();
      save();
    }
  });
}

/** Labels in front, so you can find one line without reading them all. */
export const table = (rows) => `<dl class="facts">${rows.map(([label, text]) => `<dt>${esc(label)}</dt><dd>${esc(text)}</dd>`).join('')}</dl>`;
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
