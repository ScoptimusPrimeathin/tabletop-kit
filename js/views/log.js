// =============================================================
// views/log.js — the session log: the Play tab, and on a wide
// screen also the panel beside the other tabs
// -------------------------------------------------------------
// Three views, in ui.logSession:
//   null   the current session, where new lines arrive
//   'list' every session
//   an id  one older session, to read and edit
//   'stars'  starred lines (views/recall.js); searching is the 🔍 in the top bar
// ui.logRead shows a session as a story, without the dice.
// ui.logPick is a Set of entry ids while you select lines to delete.
// The Obsidian buttons only show when they're on in Settings.
// =============================================================

import { state, ui, emit, save, activeCampaign } from '../state.js';
import {
  startSession, currentSession, sessions, renameSession, sessionTitle, insertNote, removeEntries,
  sceneIds, canUndo, undoRemove, toMarkdown, backupDue, unsaved,
  sendUnsentToObsidian, markEntriesSent, pendingEntries, openScene, sceneById, sceneTitle, updateEntry,
} from '../log.js';
import { obsidianOn } from '../obsidian.js';
import { esc, richText, copy, time, date, toast, sheet, closeSheet, askText, askConfirm } from '../ui.js';
import { openSendPicker } from './send.js';
import { backupNow, lastBackupText } from './settings.js';
import { openWrapUp } from './wrapup.js';
import { openStartScene, openSceneSheet, openLineSheet, openSymbols } from './scenes.js';
import { drawLine, fightLine, openLooks } from './looks.js';
import { renderStars, renderRead, openStorySoFar, hasStory, actions as recallActions } from './recall.js';
import { splitRound } from '../swfight.js';
import { MODES, players, npcPeople } from '../voices.js';
import { renderComposer, renderHere, actions as composerActions } from './composer.js';

export const title = 'Play';

/** The older session on screen, or null for the current one. */
function openedSession() {
  if (!ui.logSession || ['list', 'stars'].includes(ui.logSession)) return null;
  const all = sessions();
  const s = all.find((x) => x.id === ui.logSession);
  return s && s !== all.at(-1) ? s : null;
}

export function render() {
  if (ui.logSession === 'list') return renderList();
  if (ui.logSession === 'stars') return renderStars();
  const old = openedSession();
  if (!old) ui.logSession = null;
  if (ui.logRead && !ui.logPick) return renderRead(old || sessions().at(-1) || { id: 'first', entries: [] });
  const entries = old ? old.entries : currentSession();
  const scene = !old && openScene();
  const list = `<div class="log-entries" data-key="${old ? esc(old.id) : 'now'}">
    ${entries.length ? renderEntries(entries) : '<p class="muted">Nothing logged yet. Rolls and draws show up here.</p>'}
    ${!old && !ui.logPick && entries.every((e) => e.kind === 'session') && hasStory() ? '<button class="wide" data-act="storySoFar">📖 Story so far</button>' : ''}
  </div>`;
  if (ui.logPick) return pickBar(entries) + list;
  if (old) return `
  <div class="log-tools">
    <button data-act="logList">‹ Sessions</button>
    <button data-act="read">👓 Read</button>
    ${obsidianOn() ? '<button data-act="sendSessionTo">↗ Send…</button>' : ''}
    <button data-act="logMenu" aria-label="More">⋯</button>
  </div>
  <div class="row spread log-old"><span class="muted small">${esc(date(old.ts))}. Tap a line to edit it.</span>
    <button class="chip" data-act="logNow">Current session ›</button></div>
  ${list}
  <div class="row"><button class="wide" data-act="addOld">＋ Add a line at the end</button></div>`;
  const unsent = obsidianOn() ? pendingEntries().length : 0;
  return `
  <div class="log-tools">
    <button data-act="logList">‹ Sessions</button>
    <button data-act="read">👓 Read</button>
    <button data-act="wrapUp">🏁 Wrap up</button>
    <button data-act="logMenu" aria-label="More">⋯</button>
  </div>
  ${obsidianOn() ? `<div class="log-tools"><button data-act="sendSessionTo">↗ Session to…</button>
    <button data-act="sendUnsent" ${unsent ? '' : 'disabled'}>→ Obsidian${unsent ? ` (${unsent})` : ''}</button></div>` : ''}
  ${backupDue() ? `<div class="log-backup"><span class="small">${unsaved()} lines aren't in a backup yet. This device has the only copy.</span>
    <span class="row"><button class="chip primary" data-act="backup">Back up now</button><button class="chip" data-act="backupLater">Later</button></span></div>` : ''}
  <div class="scene-bar">${scene
    ? `<button class="scene-now" data-act="editScene" data-id="${scene.id}">🎬 ${esc(sceneTitle(scene))}</button>
       <button class="primary" data-act="editScene" data-id="${scene.id}" data-end="1">End scene</button>`
    : '<button class="primary" data-act="newScene">＋ Scene</button>'}</div>
  ${renderHere()}
  ${list}
  ${renderComposer()}`;
}

// ---------------------------------------------------------------
// The list of sessions
// ---------------------------------------------------------------
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const linesIn = (s) => s.entries.filter((e) => !['session', 'scene'].includes(e.kind)).length;

function renderList() {
  const all = sessions();
  const rows = [...all].reverse().map((s, i) => {
    const scenes = s.entries.filter((e) => e.kind === 'scene').length;
    const on = ui.logPick && s.entries.every((e) => ui.logPick.has(e.id));
    return `<button class="session-row ${on ? 'picked' : ''}" data-act="${ui.logPick ? 'pickSession' : 'openSession'}" data-id="${esc(s.id)}" ${ui.logPick ? `aria-pressed="${!!on}"` : ''}>
      ${ui.logPick ? `<span class="tick">${on ? '☑' : '☐'}</span>` : ''}
      <span><b>${esc(s.title)}</b>${i ? '' : ' <span class="muted small">(current)</span>'}<br>
      <span class="muted small">${esc(date(s.ts))} · ${plural(scenes, 'scene')} · ${plural(linesIn(s), 'line')}</span></span></button>`;
  }).join('');
  const list = `<div class="log-entries" data-key="list">${rows || '<p class="muted">No sessions yet.</p>'}</div>`;
  if (ui.logPick) return pickBar(state.log) + list;
  return `
  <div class="log-tools">
    <button data-act="logNow">Current session ›</button>
    <button data-act="newSession">＋ Session</button>
    <button data-act="logMenu" aria-label="More">⋯</button>
  </div>
  <div class="log-tools"><button data-act="logStars">★ Starred lines</button></div>${list}`;
}

// ---------------------------------------------------------------
// Entries
// ---------------------------------------------------------------
/** Entries in order, with a thin divider where a scene ends or is picked up again. */
function renderEntries(entries) {
  let inScene = null; // id of the scene we're drawing
  return entries.map((e) => {
    let divider = '';
    const id = e.kind === 'scene' ? (e.n !== undefined ? e.id : null) : e.scene || null;
    if (id !== inScene && e.kind !== 'scene' && e.kind !== 'session') {
      const s = sceneById(id || inScene);
      if (s) divider = `<div class="log-scene-end">${id ? `${esc(sceneTitle(s))} (continued)` : `End of scene ${s.n}`}</div>`;
    }
    inScene = id;
    return divider + (ui.logPick ? renderPick(e) : renderEntry(e));
  }).join('');
}

/** The turns of a round, under its title once you open it. */
function renderTurns(e) {
  if (!ui.logFights?.has(e.id)) return '';
  return `<div class="log-turns">${e.turns.map((t) => `<div class="log-turn"><b>${esc(t.who || 'Changes')}</b>${t.lines.map((l, i) => fightLine(l, t.more?.[i], `${e.id}:${t.seq}:${i}`)).join('')}
    <button class="chip ghost" data-act="fightAdd" data-id="${e.id}" data-seq="${t.seq}">＋ Add a line here</button></div>`).join('')}
    <div class="chip-row"><button class="chip" data-act="copyEntry" data-id="${e.id}">⧉ Copy this round</button><button class="chip danger" data-act="rmEntry" data-id="${e.id}">Delete this round</button></div></div>`;
}

/** A line of speech, an action or a note after one turn of a round. */
function openInsert(id, seq) {
  let mode = 'say'; let who = players()[0].key;
  const el = sheet('Add a line here', '');
  const body = el.querySelector('.sheet-body');
  let text = '';
  const draw = () => {
    body.innerHTML = `<div class="modes" role="group" aria-label="What are you writing?">${MODES.filter(([m]) => m !== 'ask').map(([m, name]) => `<button class="${m === mode ? 'on' : ''}" data-mode="${m}" aria-pressed="${m === mode}">${name}</button>`).join('')}</div>
      ${['say', 'do'].includes(mode) ? `<label>${mode === 'say' ? 'Who speaks' : 'Who acts'}<select data-who>${[...players(), ...npcPeople()].map((p) => `<option value="${esc(p.key)}" ${p.key === who ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : ''}
      <textarea rows="3" id="line-text" aria-label="Text" placeholder="${esc(MODES.find(([m]) => m === mode)[2])}">${esc(text)}</textarea>
      <div class="row spread"><button data-close>Cancel</button><button class="primary" data-add>Add</button></div>`;
  };
  draw();
  el.addEventListener('input', (ev) => { if (ev.target.id === 'line-text') text = ev.target.value; });
  el.addEventListener('change', (ev) => { if (ev.target.matches('[data-who]')) who = ev.target.value; });
  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (b?.dataset.mode) { mode = b.dataset.mode; draw(); }
    if (!b?.hasAttribute('data-add') || !text.trim()) return;
    closeSheet();
    insertNote(splitRound(id, seq), text.trim(), mode, ['say', 'do'].includes(mode) ? who : '');
  });
}

function renderEntry(e) {
  if (e.kind === 'session') return `<div class="log-session has-edit" data-line="${e.id}"><span>${esc(e.title)}</span>
    <button class="icon-btn small" data-act="renameSession" data-id="${e.id}" aria-label="Rename session">✎</button></div>`;
  if (e.kind === 'scene' && e.n !== undefined) return `<div class="log-scene has-edit" data-line="${e.id}"><span>${esc(e.title)}</span>
      <button class="icon-btn small" data-act="editScene" data-id="${e.id}" aria-label="Edit scene">✎</button></div>
    ${e.goal ? `<div class="scene-goal">${esc(e.goal)}</div>` : ''}`;
  if (e.kind === 'scene') return `<div class="log-scene">${esc(e.title)}</div>`;
  const vault = obsidianOn();
  const look = drawLine(e);
  return `
  <div class="log-entry ${look.cls} ${vault && e.sent ? 'sent' : ''} ${e.skip ? 'skipped' : ''}" style="${esc(look.style)}" data-id="${e.id}" data-line="${e.id}">
    <div class="log-head">
      <button class="line-text" data-act="${e.turns ? 'fightOpen' : 'editLine'}" data-id="${e.id}" ${e.turns ? `aria-expanded="${!!ui.logFights?.has(e.id)}"` : ''}>${look.html}${e.turns ? ` <span class="muted small">${ui.logFights?.has(e.id) ? '▴' : '▾'}</span>` : ''}</button>
      <span class="log-meta">${time(e.ts)}
        <button class="icon-btn small star ${e.star ? 'on' : ''}" data-act="starEntry" data-id="${e.id}" aria-pressed="${!!e.star}" aria-label="Star">${e.star ? '★' : '☆'}</button>
        ${e.scene && (vault || e.skip) ? `<button class="icon-btn small" data-act="skipEntry" data-id="${e.id}" aria-label="${e.skip ? 'Put back in the scene note' : 'Leave out of the scene note'}">${e.skip ? '↺' : '⊘'}</button>` : ''}
        ${vault ? `<button class="icon-btn small" data-act="sendEntry" data-id="${e.id}" aria-label="Send to Obsidian">→</button>` : ''}
      </span>
    </div>
    ${e.turns ? renderTurns(e) : e.body ? `<div class="log-body">${richText(e.body)}</div>` : ''}
  </div>`;
}

// ---------------------------------------------------------------
// Selecting lines to delete
// ---------------------------------------------------------------
function pickBar(entries) {
  const n = ui.logPick.size;
  const all = entries.every((e) => e.kind === 'session' || ui.logPick.has(e.id));
  return `<div class="log-tools pick-bar">
    <button data-act="pickAll">${all && n ? 'None' : 'All'}</button>
    <button class="danger" data-act="pickDelete" ${n ? '' : 'disabled'}>Delete${n ? ` (${n})` : ''}</button>
    <button class="primary" data-act="pickDone">Done</button></div>
  <p class="muted small pick-hint">${ui.logSession === 'list' ? 'Tap the sessions to delete.' : 'Tap the lines to delete. A scene heading selects its whole scene.'}</p>`;
}

function renderPick(e) {
  if (e.kind === 'session') return `<div class="log-session">${esc(e.title)}</div>`;
  const on = ui.logPick.has(e.id);
  const look = e.kind === 'scene' ? { cls: '', style: '', html: `<b>${esc(e.title)}</b>` } : drawLine(e);
  const text = e.kind === 'scene' ? look.html : `<span class="line-text">${look.html}</span>${e.body && !e.turns ? `<span class="log-body">${richText(e.body)}</span>` : ''}`;
  return `<button class="log-entry log-pick ${look.cls} ${on ? 'picked' : ''} ${e.scene ? 'in-scene' : ''}" style="${esc(look.style)}" data-act="pickEntry" data-id="${e.id}" aria-pressed="${on}">
    <span class="tick">${on ? '☑' : '☐'}</span><span class="pick-text">${text}</span></button>`;
}

/** Tick or untick these entries together. */
function flip(ids) {
  const on = ids.every((id) => ui.logPick.has(id));
  ids.forEach((id) => (on ? ui.logPick.delete(id) : ui.logPick.add(id)));
  emit();
}

/** Delete, and offer to put it back. */
function remove(ids, opts) {
  const lines = removeEntries(ids, opts);
  ui.logPick = null;
  emit();
  toast(lines === 1 ? 'Line deleted' : `${lines} lines deleted`, { label: 'Undo', run: undo });
}
function undo() {
  undoRemove();
  toast('Put back');
}

// ---------------------------------------------------------------
// ⋯ menu and its pop-ups
// ---------------------------------------------------------------
function openMenu() {
  const list = ui.logSession === 'list';
  const s = list ? null : openedSession() || sessions().at(-1);
  const old = !list && !!openedSession();
  const count = state.log.length;
  const button = (act, label, cls = '', off = false) => `<button class="${cls}" data-do="${act}" ${off ? 'disabled' : ''}>${label}</button>`;
  const group = (name, buttons) => `<h3>${name}</h3><div class="menu-grid">${buttons.filter(Boolean).join('')}</div>`;
  // Deleting is folded away at the end, so that no slip of the finger gets there.
  const el = sheet('Log', `
    ${canUndo() ? button('undo', '↶ Undo the last delete', 'wide') : ''}
    ${s ? group(old ? 'This session' : 'Current session', [button('rename', '✎ Rename'), button('copy', '⧉ Copy'), old ? '' : button('new', '＋ New session, without wrapping up', 'whole')]) : ''}
    ${group('Look back', [button('stars', '★ Starred lines'), hasStory() && button('story', '📖 Story so far')])}
    ${group('Journal', [button('looks', '🎨 Colors and emojis'), button('symbols', '@ ? -&gt; Lonelog symbols'), button('backup', `⇪ Back up everything <span class="muted small">(${esc(lastBackupText())})</span>`, 'whole')])}
    <details class="menu-fold" id="log-delete"><summary>🗑 Delete…</summary>
      ${button('pick', `☑ Select ${list ? 'sessions' : 'lines'} to delete`, 'wide', !count)}
      ${s ? button('session', old ? 'Delete this session' : 'Delete everything in this session', 'wide danger') : ''}
      ${button('all', 'Delete the whole log…', 'wide danger', !count)}</details>`);
  el.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-do]')?.dataset.do;
    if (!act) return;
    closeSheet();
    if (act === 'undo') undo();
    if (act === 'pick') { ui.logPick = new Set(); emit(); }
    if (act === 'rename') rename(s.id);
    if (act === 'copy') actions.copySession();
    if (act === 'new') openNewSession();
    if (act === 'stars') go(act);
    if (act === 'story') openStorySoFar();
    if (act === 'looks') openLooks();
    if (act === 'symbols') openSymbols();
    if (act === 'backup') backupNow();
    if (act === 'session') {
      if (!(await askConfirm(`Delete ${old ? `"${s.title}"` : 'everything in this session'}? That's ${plural(linesIn(s), 'line')}.`, 'Delete'))) return;
      if (old) ui.logSession = 'list';
      remove(s.entries.map((x) => x.id));
    }
    if (act === 'all') openDeleteAll();
  });
}

function openDeleteAll() {
  const all = sessions();
  const el = sheet('Delete the whole log?', `
    <p>This deletes ${plural(all.reduce((n, s) => n + linesIn(s), 0), 'line')} in ${plural(all.length, 'session')} of <b>${esc(activeCampaign()?.name || 'this campaign')}</b>.</p>
    <p class="muted small">Your characters, NPCs, lists, counters and tables stay, and so do your other campaigns. You can undo it until you delete something else or close the app.</p>
    <button class="wide" data-do="backup">⇪ Back up first <span class="muted small">(${esc(lastBackupText())})</span></button>
    <div class="row spread"><button data-close>Cancel</button><button class="danger" data-do="delete">Delete the whole log</button></div>`);
  el.addEventListener('click', (e) => {
    const act = e.target.closest('[data-do]')?.dataset.do;
    if (act === 'backup') backupNow();
    if (act !== 'delete') return;
    closeSheet();
    ui.logSession = null;
    remove(state.log.map((x) => x.id), { fresh: true });
  });
}

function openNewSession() {
  const n = unsaved();
  const el = sheet('New session', `
    <label>Name <input type="text" id="ns-name" value="${esc(sessionTitle())}"></label>
    ${n ? `<p class="small">${n === 1 ? "1 line isn't" : `${n} lines aren't`} in a backup yet.</p><button class="wide" data-do="backup">⇪ Back up first <span class="muted small">(${esc(lastBackupText())})</span></button>` : ''}
    <div class="row spread"><button data-close>Cancel</button><button class="primary" data-do="start">Start</button></div>
    <p class="muted small">Scenes start again at 1. Earlier sessions stay under ‹ Sessions.</p>`);
  const input = el.querySelector('#ns-name');
  const start = () => {
    startSession(input.value.trim());
    ui.logSession = ui.logPick = null;
    ui.logRead = false;
    closeSheet(); emit();
    if (hasStory()) openStorySoFar();
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') start(); });
  el.addEventListener('click', (e) => {
    const act = e.target.closest('[data-do]')?.dataset.do;
    if (act === 'backup') backupNow();
    if (act === 'start') start();
  });
}

async function rename(id) {
  const s = sessions().find((x) => x.id === id);
  const name = (await askText('Session name', id === 'first' ? '' : s.title))?.trim();
  if (!name) return;
  const now = renameSession(id, name);
  if (ui.logSession === id) { ui.logSession = now; emit(); }
}

const byId = (id) => state.log.find((e) => e.id === id);
const shown = () => openedSession()?.entries || currentSession();
const go = (where) => { ui.logSession = where; ui.logPick = null; ui.logRead = false; if (ui.tab === 'log') document.getElementById('main').scrollTop = 0; emit(); };

export const actions = {
  ...composerActions,
  ...recallActions,
  read: () => { ui.logRead = true; if (ui.tab === 'log') document.getElementById('main').scrollTop = 0; emit(); },
  starEntry: (el) => { const e = byId(el.dataset.id); updateEntry(e.id, { star: !e.star }); },
  logList: () => go('list'),
  logNow: () => go(null),
  openSession: (el) => go(el.dataset.id),
  logMenu: () => openMenu(),
  renameSession: (el) => rename(el.dataset.id),
  addOld: async () => {
    const text = (await askText('Add a line'))?.trim();
    if (text) insertNote(shown().at(-1).id, text);
  },
  backup: () => backupNow(),
  backupLater: () => { state.settings.backupLater = Date.now(); save('settings'); emit(); },

  pickEntry: (el) => flip(byId(el.dataset.id).kind === 'scene' ? sceneIds(el.dataset.id) : [el.dataset.id]),
  pickSession: (el) => flip(sessions().find((s) => s.id === el.dataset.id).entries.map((e) => e.id)),
  pickAll: () => flip((ui.logSession === 'list' ? state.log : shown().filter((e) => e.kind !== 'session')).map((e) => e.id)),
  pickDone: () => { ui.logPick = null; emit(); },
  pickDelete: () => remove([...ui.logPick]),

  copySession: () => copy(toMarkdown(shown())),
  sendUnsent: () => {
    const n = sendUnsentToObsidian();
    if (!n) toast('Nothing new to send');
  },
  newSession: () => openNewSession(),
  wrapUp: () => openWrapUp(),
  newScene: () => openStartScene(),
  editScene: (el) => openSceneSheet(el.dataset.id, !!el.dataset.end),
  fightOpen: (el) => { const open = (ui.logFights ??= new Set()); if (!open.delete(el.dataset.id)) open.add(el.dataset.id); emit(); },
  fightAdd: (el) => openInsert(el.dataset.id, +el.dataset.seq),
  editLine: (el) => { const e = byId(el.dataset.id); openLineSheet(e, { copy: () => copy(toMarkdown([e], { single: true })), remove: () => remove([e.id]) }); },
  skipEntry: (el) => {
    const e = byId(el.dataset.id);
    updateEntry(e.id, { skip: !e.skip });
    toast(!e.skip ? 'Back in the scene note' : e.sent && obsidianOn() ? 'Left out. Obsidian already has it, so remove it there too' : 'Left out of the scene note');
  },
  copyEntry: (el) => copy(toMarkdown([byId(el.dataset.id)], { single: true })),
  // → on one entry: choose which note it goes to.
  sendEntry: (el) => { const e = byId(el.dataset.id); openSendPicker(toMarkdown([e], { single: true }), () => markEntriesSent([e])); },
  // Whole session to any note.
  sendSessionTo: () => { const es = shown(); openSendPicker(toMarkdown(es), () => markEntriesSent(es)); },
  rmEntry: (el) => remove([el.dataset.id]),
};

export { emit };
