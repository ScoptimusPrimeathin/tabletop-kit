// =============================================================
// views/scenes.js — pop-ups for the scene log (v0.8.3)
// -------------------------------------------------------------
// Start a scene, edit or end it, edit one line, and the reminder of
// Lonelog symbols. The scene data itself lives in log.js.
// =============================================================

import { ui } from '../state.js';
import {
  startScene, endScene, reopenScene, updateScene, removeScene, sceneById, lastScene,
  sceneEntries, markEntriesSent, toMarkdown, updateEntry,
} from '../log.js';
import { nextScene } from '../mythic.js';
import { testNewScene } from './mythic.js';
import { openSendPicker } from './send.js';
import { esc, toast, sheet, closeSheet, askConfirm } from '../ui.js';

/** ＋ Scene: place and goal. The last scene's "Next" is offered as the goal. */
export function openStartScene() {
  const last = lastScene();
  const el = sheet('New scene', `
    <label>Where are you?
      <input type="text" id="sc-place" placeholder="Old mill, night" value="${esc(ui.drafts.scenePlace || '')}"></label>
    <label>What do you want? <span class="muted small">(optional)</span>
      <input type="text" id="sc-goal" placeholder="Find the missing courier" value="${esc(ui.drafts.sceneGoal ?? last?.next ?? '')}"></label>
    <div class="row spread">
      <button data-go="test">🌀 Test with Mythic</button>
      <button class="primary" data-go="start">Start</button>
    </div>
    <p class="muted small">Rolls, draws and conversations join the scene until you end it.</p>`);
  const place = el.querySelector('#sc-place'), goal = el.querySelector('#sc-goal');
  place.focus();
  // Keep half-typed text if the sheet is closed by accident.
  place.addEventListener('input', () => { ui.drafts.scenePlace = place.value; });
  goal.addEventListener('input', () => { ui.drafts.sceneGoal = goal.value; });
  const go = (test) => {
    const p = place.value.trim();
    if (!p) { toast('Say where you are first'); place.focus(); return; }
    closeSheet();
    delete ui.drafts.scenePlace; delete ui.drafts.sceneGoal;
    if (test) {
      // The result shows on the Mythic screen.
      ui.tab = 'mythic'; ui.drafts.mythicSub = 'play';
      testNewScene(p, goal.value.trim());
      document.getElementById('main').scrollTop = 0;
    } else startScene({ n: nextScene(), place: p, goal: goal.value });
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (b) go(b.dataset.go === 'test');
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); go(false); } });
}

/** Edit, end or send a scene. ending: opened with the End scene button. */
export function openSceneSheet(id, ending = false) {
  const s = sceneById(id);
  if (!s) return;
  const input = (field, label, hint) => `<label>${label}
    <input type="text" data-scene="${field}" value="${esc(s[field])}" placeholder="${esc(hint)}"></label>`;
  const place = input('place', 'Where', 'Old mill, night') + input('goal', 'What you wanted', 'Find the missing courier');
  const fresh = sceneEntries(s).length > 0; // anything Obsidian doesn't have yet?
  const el = sheet(ending ? `End scene ${s.n}` : `Scene ${s.n}`, `
    ${ending ? '' : place}
    ${input('next', 'Next <span class="muted small">(optional, offered as your next goal)</span>', 'Find out who he was running from')}
    <details ${s.diary ? 'open' : ''}><summary>Diary line (optional)</summary>
      <textarea rows="3" data-scene="diary" placeholder="Past tense, in your character's voice">${esc(s.diary)}</textarea></details>
    <div class="row spread">
      ${s.open ? '<button data-do="end">End without sending</button>' : '<button data-do="reopen">Keep adding to it</button>'}
      <button class="primary" data-do="send">${s.open ? 'End and send' : fresh ? 'Send to Obsidian' : 'Send again'}</button>
    </div>
    ${ending ? '' : '<button class="wide" data-do="remove">Remove this scene heading</button>'}`);
  // Saved as you type, so closing the sheet never loses anything.
  el.addEventListener('input', (e) => {
    const f = e.target.dataset.scene;
    if (!f) return;
    updateScene(id, { [f]: e.target.value.trim() });
    if (!s.open) el.querySelector('[data-do="send"]').textContent = sceneEntries(s).length ? 'Send to Obsidian' : 'Send again';
  });
  el.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-do]')?.dataset.do;
    if (!act) return;
    closeSheet();
    if (act === 'end') endScene();
    if (act === 'reopen') reopenScene(id);
    if (act === 'send') {
      if (s.open) endScene();
      sendScene(s);
    }
    if (act === 'remove' && await askConfirm('Remove the heading? Its lines stay in the log.', 'Remove')) removeScene(id);
  });
}

/** Send what's new in a scene, or all of it again if nothing is new. */
function sendScene(s) {
  const fresh = sceneEntries(s);
  const entries = fresh.length ? fresh : sceneEntries(s, true);
  openSendPicker(toMarkdown(entries, { onlyNew: fresh.length > 0 }), () => markEntriesSent(entries));
}

/** Fix a note you wrote. */
export function openLineSheet(entry) {
  if (!entry) return;
  const el = sheet('Edit note', `<textarea rows="4" id="line-text">${esc(entry.title)}</textarea>
    ${entry.sent ? '<p class="muted small">Obsidian already has this line, so change it there too.</p>' : ''}
    <div class="row spread"><button data-close>Cancel</button><button class="primary" data-save>Save</button></div>`);
  const ta = el.querySelector('#line-text');
  ta.focus();
  el.querySelector('[data-save]').addEventListener('click', () => {
    const text = ta.value.trim();
    if (!text) return toast('Use ✕ in the log to delete a line');
    updateEntry(entry.id, { title: text });
    closeSheet();
  });
}

// Lonelog is a notation by Roberto Bisceglie (CC BY-SA 4.0). The meanings
// and the example are in our own words.
const SYMBOLS = [
  ['@', 'What you do'],
  ['?', 'A question for the oracle'],
  ['d:', 'A dice roll'],
  ['tbl:', 'A table roll or card'],
  ['->', 'The result'],
  ['=>', 'What changes because of it'],
  ['N (Marta): "…"', 'Someone speaks'],
  ['PC: "…"', 'You speak'],
  ['(note: …)', 'A note to yourself'],
];
export function openSymbols() {
  const row = ([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`;
  sheet('Lonelog symbols', `
    <table class="symbols">${SYMBOLS.map(row).join('')}</table>
    <p class="small">Type anything else as normal text: it's narration. You can also just type <b>Marta: "Hello"</b>
      or <b>Me: "Hi"</b>, and the app writes it the Lonelog way.</p>
    <h3>Example</h3>
    <pre class="send-preview">${esc(`Old mill, night. The door is locked.
@ Force the door
d: 2d6+3=11 -> Success, but loud
? Is anyone inside?
-> Yes, and they heard me
N (Kid): "He paid me to wait here."
=> Someone is hunting the courier`)}</pre>
    <p class="muted small">Your app rolls get their symbols by themselves when a scene goes to Obsidian. The Lonelog plugin
      colors them there. Lonelog is by Roberto Bisceglie, CC BY-SA 4.0 (lonelog.org).</p>`);
}
