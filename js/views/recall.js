// =============================================================
// views/recall.js — looking back: search, starred lines, reading
// view, "Story so far" and an NPC's history (v0.8.28)
// -------------------------------------------------------------
// The rules are in ../recall.js. The log screen (views/log.js) shows
// the lists when ui.logSession is 'find' or 'stars', and the reading
// view when ui.logRead is on.
// =============================================================

import { state, ui, save, emit } from '../state.js';
import { sessions, sceneById, sceneTitle } from '../log.js';
import * as R from '../recall.js';
import { drawLine } from './looks.js';
import { esc, richText, date, sheet, closeSheet } from '../ui.js';

const MOST = 200; // results on screen
const where = (e, s) => [s.title, e.kind !== 'scene' && e.scene && sceneById(e.scene) && sceneTitle(sceneById(e.scene))].filter(Boolean).join(' · ');

/** A line as a button that opens the log there. */
function hit(entry, label = '') {
  const heading = ['scene', 'session'].includes(entry.kind);
  const look = heading ? { cls: '', style: '', html: `<b>${esc(entry.title)}</b>` } : drawLine(entry);
  const more = heading ? [entry.goal, entry.next && `Next: ${entry.next}`, entry.diary].filter(Boolean).join('\n') : entry.body;
  return `<button class="log-entry hit ${look.cls}" style="${esc(look.style)}" data-act="openAt" data-id="${esc(entry.id)}">
    ${label ? `<span class="muted small">${esc(label)}</span>` : ''}<span class="line-text">${entry.star ? '★ ' : ''}${look.html}</span>${more ? `<span class="log-body">${richText(more)}</span>` : ''}</button>`;
}

export function renderFind() {
  const stars = ui.logSession === 'stars';
  const q = ui.drafts.logFind || '';
  const found = stars ? R.starred() : R.search(q);
  const empty = stars ? 'No stars yet. Tap ☆ on a line to keep a moment, a clue or a promise here.' : q.trim() ? 'Nothing found.' : 'Type a word, a name or a place. It looks in every session of this campaign.';
  return `<div class="log-tools"><button data-act="logList">‹ Sessions</button>
    ${stars ? '<button data-act="logFind">🔍 Search</button>' : '<button data-act="logStars">★ Starred</button>'}
    <button data-act="logNow">Current session ›</button></div>
  ${stars ? '<h3 class="find-title">Starred lines</h3>' : `<input type="search" data-draft="logFind" data-live value="${esc(q)}" placeholder="Search every session" aria-label="Search every session">`}
  <div class="log-entries" data-key="${stars ? 'stars' : `find ${esc(q)}`}">
    ${found.length > 1 ? `<p class="muted small">${found.length} lines, newest first</p>` : ''}
    ${found.slice(0, MOST).map(({ entry, session }) => hit(entry, where(entry, session))).join('') || `<p class="muted">${empty}</p>`}
    ${found.length > MOST ? `<p class="muted small">Showing the newest ${MOST}. Add a word to narrow it down.</p>` : ''}</div>`;
}

// ---------------------------------------------------------------
// Reading view
// ---------------------------------------------------------------
/** A line as part of a story: speech with a name, no icons or times. */
function prose({ entry, line }) {
  const look = drawLine(entry);
  const color = `style="${esc(look.style)}"`;
  const speech = line.kind === 'say' && !/^\[.*\]|["“]/.test(line.text) ? `“${line.text}”` : line.text;
  const name = line.name && ['say', 'do'].includes(line.kind) ? `<b class="who" ${color}>${esc(line.name)}:</b> ` : '';
  const story = line.kind === 'mythic' && entry.story ? `<br>${richText(entry.story)}` : '';
  return `<p class="read-${line.kind}">${name}${richText(speech)}${story}</p>`;
}

export function renderRead(session) {
  const all = sessions();
  const next = all[all.findIndex((s) => s.id === session.id) + 1];
  const lines = R.readable(session.entries);
  // A scene's diary comes after its last line.
  const diary = (s) => (s?.diary ? `<p class="read-diary">${richText(s.diary)}</p>` : '');
  let scene = null;
  const html = lines.map((x) => {
    const e = x.entry;
    if (x.line || !scene) return draw(e, x);
    const end = diary(scene);
    scene = null;
    return end + draw(e, x);
  }).join('') + diary(scene);
  function draw(e, x) {
    if (e.kind === 'session') return `<h2>${esc(e.title)}</h2><p class="muted small">${esc(date(e.ts))}</p>`;
    if (e.kind === 'scene') {
      scene = e;
      return `<h3>${esc(e.title)}</h3>${e.goal ? `<p class="read-goal">${esc(e.goal)}</p>` : ''}`;
    }
    return prose(x);
  }
  return `<div class="log-tools"><button class="primary" data-act="readDone">Done reading</button>
    <button data-act="readAsk" aria-pressed="${state.settings.readAsk}">${state.settings.readAsk ? '☑' : '☐'} Oracle answers</button></div>
  <div class="log-entries read-view" data-key="read ${esc(session.id)}">
    ${html}${lines.some((x) => x.line) ? '' : '<p class="muted">No story lines here yet. Do, Say, Story and Result show up; dice, tables and notes don\'t.</p>'}
    ${next ? `<button class="wide" data-act="readNext" data-id="${esc(next.id)}">Next: ${esc(next.title)} ›</button>` : ''}</div>`;
}

// ---------------------------------------------------------------
// Story so far
// ---------------------------------------------------------------
export function openStorySoFar() {
  const s = R.storySoFar();
  if (!s) return;
  const list = (title, items) => (items.length ? `<h3>${title}</h3>${items.join('')}` : '');
  const el = sheet('Story so far', `
    ${s.session ? `<p class="muted small">Last time: ${esc(s.session.title)}, ${esc(date(s.session.ts))}</p>` : ''}
    ${list(`How it ended${s.scene ? ` <span class="muted small">(${esc(sceneTitle(s.scene))})</span>` : ''}`, s.lines.map((x) => hit(x.entry)))}
    ${s.scene?.diary ? `<p class="read-diary">${richText(s.scene.diary)}</p>` : ''}
    ${list('What you wanted to do next', s.next.map((x) => `<p class="small"><span class="muted">Scene ${x.n}:</span> ${esc(x.next)}</p>`))}
    ${list('Open threads', s.threads.map((t) => `<p class="small">🧵 ${esc(t)}</p>`))}
    ${list('Starred', s.stars.map((x) => hit(x)))}
    <div class="row spread">${s.session ? '<button data-read>👓 Read that session</button>' : '<span></span>'}<button class="primary" data-close>Play on</button></div>`);
  el.addEventListener('click', (e) => {
    const line = e.target.closest('.hit');
    if (line) { closeSheet(); openAt(line.dataset.id); }
    if (e.target.closest('[data-read]')) { closeSheet(); read(s.session.id); }
  });
}
export const hasStory = () => !!R.storySoFar();

// ---------------------------------------------------------------
// An NPC's history
// ---------------------------------------------------------------
const SHOWN = 5; // scenes on the card before "Show all"
export function historyCard(key) {
  const all = R.historyOf(key);
  if (!all.length) return '';
  const open = ui.historyAll === key;
  return `<section class="card"><h3>History <span class="muted small">(from the log)</span></h3>
    ${(open ? all : all.slice(0, SHOWN)).map(({ scene, session, lines }) => `<div class="history">
      <button class="link-btn small" data-act="openAt" data-id="${esc(scene?.id || lines[0].entry.id)}">${esc([scene ? sceneTitle(scene) : 'Outside a scene', session.title].join(' · '))}</button>
      ${lines.map(({ entry }) => hit(entry)).join('') || '<p class="muted small">Was there.</p>'}</div>`).join('')}
    ${!open && all.length > SHOWN ? `<button class="wide" data-act="historyAll" data-key="${esc(key)}">Show all ${all.length} scenes</button>` : ''}</section>`;
}

// ---------------------------------------------------------------
// Going there
// ---------------------------------------------------------------
/** Open the log at one line. */
export function openAt(id) {
  const all = sessions();
  const s = all.find((x) => x.entries.some((e) => e.id === id));
  if (!s) return;
  ui.tab = 'log';
  ui.logRead = false; ui.logPick = null;
  ui.logSession = s === all.at(-1) ? null : s.id;
  emit();
  // Once it is drawn, show the line and light it up for a moment.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const line = document.querySelector(`#main .log-entries [data-line="${CSS.escape(id)}"]`);
    line?.scrollIntoView({ block: 'center' });
    line?.classList.add('found');
  }));
}
function read(id) {
  ui.tab = 'log';
  ui.logRead = true; ui.logPick = null;
  ui.logSession = id === sessions().at(-1).id ? null : id;
  emit();
}

const go = (to) => { ui.logSession = to; ui.logPick = null; ui.logRead = false; emit(); };
export const actions = {
  logFind: () => go('find'),
  logStars: () => go('stars'),
  openAt: (el) => openAt(el.dataset.id),
  readDone: () => { ui.logRead = false; emit(); },
  readNext: (el) => read(el.dataset.id),
  readAsk: () => { state.settings.readAsk = !state.settings.readAsk; save('settings'); emit(); },
  historyAll: (el) => { ui.historyAll = el.dataset.key; emit(); },
  storySoFar: () => openStorySoFar(),
};
