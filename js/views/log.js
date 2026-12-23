// =============================================================
// views/log.js — the session log (a tab on phone, a side panel
// on iPad) with copy / send-to-Obsidian buttons
// =============================================================

import { state, ui, emit } from '../state.js';
import {
  addLog, startSession, currentSession, removeEntry, toMarkdown,
  sendUnsentToObsidian, markEntriesSent, pendingEntries, openScene, sceneById, sceneTitle, updateEntry,
} from '../log.js';
import { esc, richText, copy, time, toast, askText } from '../ui.js';
import { openSendPicker } from './send.js';
import { openStartScene, openSceneSheet, openLineSheet, openSymbols, openComplications } from './scenes.js';

export const title = 'Log';

const ICON = { dice: '🎲', card: '🃏', tarot: '🔮', table: '📜', mythic: '🌀', track: '📊', note: '✎', npc: '👥' };

export function render() {
  const entries = currentSession();
  const unsent = pendingEntries().length;
  const scene = openScene();
  return `
  <div class="log-tools">
    <button data-act="copySession">⧉ Copy</button>
    <button data-act="sendSessionTo">↗ Session to…</button>
    <button data-act="sendUnsent" ${unsent ? '' : 'disabled'}>→ Obsidian${unsent ? ` (${unsent})` : ''}</button>
    <button data-act="newSession">＋ Session</button>
  </div>
  <div class="scene-bar">${scene
    ? `<button class="scene-now" data-act="editScene" data-id="${scene.id}">🎬 ${esc(sceneTitle(scene))}</button>
       <button class="primary" data-act="editScene" data-id="${scene.id}" data-end="1">End scene</button>`
    : '<button class="primary" data-act="newScene">＋ Scene</button>'}</div>
  <div class="log-entries">
    ${entries.length ? renderEntries(entries) : '<p class="muted">Nothing logged yet. Rolls and draws show up here.</p>'}
  </div>
  <div class="row note-row">
    <textarea rows="2" placeholder="${scene ? 'What happened? One line each' : 'Add a note…'}" data-draft="note">${esc(ui.drafts.note || '')}</textarea>
    <button data-act="addNote">Add</button>
  </div>
  <div class="row spread">
    <button class="link-btn small" data-act="symbols">@ ? -&gt; Lonelog symbols</button>
    <button class="link-btn small" data-act="complication">🎲 Complication</button>
  </div>`;
}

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
    return divider + renderEntry(e);
  }).join('');
}

function renderEntry(e) {
  if (e.kind === 'session') return `<div class="log-session">${esc(e.title)}</div>`;
  if (e.kind === 'scene' && e.n !== undefined) return `<div class="log-scene has-edit"><span>${esc(e.title)}</span>
      <button class="icon-btn small" data-act="editScene" data-id="${e.id}" aria-label="Edit or send scene">✎</button></div>
    ${e.goal ? `<div class="scene-goal">${esc(e.goal)}</div>` : ''}`;
  if (e.kind === 'scene') return `<div class="log-scene">${esc(e.title)}</div>`;
  return `
  <div class="log-entry ${e.sent ? 'sent' : ''} ${e.skip ? 'skipped' : ''}" data-id="${e.id}">
    <div class="log-head">
      ${e.kind === 'note'
        ? `<button class="line-text" data-act="editLine" data-id="${e.id}" aria-label="Edit note">✎ ${richText(e.title)}</button>`
        : `<span>${ICON[e.kind] || '•'} ${richText(e.title)}</span>`}
      <span class="log-meta">${time(e.ts)}
        ${e.scene ? `<button class="icon-btn small" data-act="skipEntry" data-id="${e.id}" aria-label="${e.skip ? 'Put back in the scene note' : 'Leave out of the scene note'}">${e.skip ? '↺' : '⊘'}</button>` : ''}
        <button class="icon-btn small" data-act="copyEntry" data-id="${e.id}" aria-label="Copy">⧉</button>
        <button class="icon-btn small" data-act="sendEntry" data-id="${e.id}" aria-label="Send to Obsidian">→</button>
        <button class="icon-btn small" data-act="rmEntry" data-id="${e.id}" aria-label="Delete">✕</button>
      </span>
    </div>
    ${e.body ? `<div class="log-body">${richText(e.body)}</div>` : ''}
  </div>`;
}

const byId = (id) => state.log.find((e) => e.id === id);

export const actions = {
  copySession: () => copy(toMarkdown(currentSession())),
  sendUnsent: () => {
    const n = sendUnsentToObsidian();
    if (!n) toast('Nothing new to send');
  },
  newSession: async () => {
    const name = await askText('Session name', `Session — ${new Date().toLocaleDateString()}`);
    if (name === null) return;
    startSession(name.trim());
  },
  addNote: () => {
    const text = (ui.drafts.note || '').trim();
    if (!text) return;
    ui.drafts.note = '';
    // In a scene every line is its own bullet; otherwise keep the note whole.
    if (openScene()) text.split('\n').map((l) => l.trim()).filter(Boolean).forEach((l) => addLog('note', l));
    else addLog('note', text);
    document.querySelector('[data-draft="note"]')?.focus(); // keep the keyboard up for the next line
    // Phone: the whole screen scrolls, so move down to the new line once it's drawn.
    if (ui.tab === 'log') setTimeout(() => { const m = document.getElementById('main'); m.scrollTop = m.scrollHeight; }, 50);
  },
  newScene: () => openStartScene(),
  editScene: (el) => openSceneSheet(el.dataset.id, !!el.dataset.end),
  editLine: (el) => openLineSheet(byId(el.dataset.id)),
  symbols: () => openSymbols(),
  complication: () => openComplications(),
  skipEntry: (el) => {
    const e = byId(el.dataset.id);
    updateEntry(e.id, { skip: !e.skip });
    toast(!e.skip ? 'Back in the scene note' : e.sent ? 'Left out. Obsidian already has it, so remove it there too' : 'Left out of the scene note');
  },
  copyEntry: (el) => copy(toMarkdown([byId(el.dataset.id)], { single: true })),
  // → on one entry: choose which note it goes to.
  sendEntry: (el) => { const e = byId(el.dataset.id); openSendPicker(toMarkdown([e], { single: true }), () => markEntriesSent([e])); },
  // Whole session to any note.
  sendSessionTo: () => { const es = currentSession(); openSendPicker(toMarkdown(es), () => markEntriesSent(es)); },
  rmEntry: (el) => removeEntry(el.dataset.id),
};

export { emit };
