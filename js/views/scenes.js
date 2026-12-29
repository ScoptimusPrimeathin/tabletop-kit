// =============================================================
// views/scenes.js — pop-ups for the scene log (v0.8.3)
// -------------------------------------------------------------
// Start a scene, edit or end it, edit one line, and the reminder of
// Lonelog symbols. The scene data itself lives in log.js.
// =============================================================

import { ui, emit } from '../state.js';
import {
  startScene, endScene, reopenScene, updateScene, sceneById, lastScene, sceneIds, currentSession, removeEntries, undoRemove,
  sceneEntries, markEntriesSent, toMarkdown, updateEntry, addTableRoll,
} from '../log.js';
import * as P from '../places.js';
import { whereNow } from '../swline.js';
import { nextScene } from '../mythic.js';
import { rollGeneral } from '../general.js';
import { obsidianOn } from '../obsidian.js';
import { testNewScene } from './mythic.js';
import { rollPlace } from './places.js';
import { openSendPicker } from './send.js';
import { MODES, lineOf, players, npcPeople, person } from '../voices.js';
import { esc, toast, sheet, closeSheet, copy } from '../ui.js';

const CHIPS = 6; // place cards offered as buttons
/** ＋ Scene: place and goal. The last scene's "Next" is offered as the goal. from: name of the place whose card you came from. */
export function openStartScene(from = '') {
  const last = lastScene();
  if (from) ui.drafts.scenePlace = from;
  const el = sheet('New scene', `
    <label>Where are you?
      <input type="text" id="sc-place" placeholder="Old mill, night" value="${esc(ui.drafts.scenePlace || '')}"></label>
    <div id="sc-cards"></div>
    <label>What do you want? <span class="muted small">(optional)</span>
      <input type="text" id="sc-goal" placeholder="Find the missing courier" value="${esc(ui.drafts.sceneGoal ?? last?.next ?? '')}"></label>
    <button class="wide" data-opener>🎲 Suggest an opening</button>
    <div id="sc-trouble"></div>
    <div class="row spread">
      <button data-go="test">🌀 Test with Mythic</button>
      <button class="primary" data-go="start">Start</button>
    </div>
    <p class="muted small">Rolls, draws and conversations join the scene until you end it.</p>`);
  const place = el.querySelector('#sc-place'), goal = el.querySelector('#sc-goal');
  (from ? goal : place).focus();
  // Keep half-typed text if the sheet is closed by accident.
  place.addEventListener('input', () => { ui.drafts.scenePlace = place.value; drawCards(); });
  // Place cards: the latest ones as buttons, and an offer to make one for a new name.
  let make = false;
  const travel = P.on() ? whereNow() : ''; // Daemon's Line: where you are, and nothing ahead of it
  const drawCards = () => {
    if (!P.on()) return;
    const card = P.findPlace(place.value), name = P.baseName(place.value);
    const at = travel && P.findPlace(travel);
    const chips = [at && !at.archived ? at : null, ...P.recentPlaces().filter((p) => p !== at)].filter(Boolean).slice(0, CHIPS);
    if (card && !card.archived && !chips.includes(card)) chips.splice(CHIPS - 1, 1, card);
    el.querySelector('#sc-cards').innerHTML = `
      <div class="chip-row">${travel && !at ? `<button class="chip ${P.norm(place.value) === P.norm(travel) ? 'primary' : ''}" data-travel>🧭 ${esc(travel)}</button>` : ''}${chips.map((p) => `<button class="chip ${p === card ? 'primary' : ''}" data-place="${esc(p.id)}">${p.icon ? `${esc(p.icon)} ` : ''}${esc(p.name)}</button>`).join('')}<button class="chip ghost" data-rollplace>🎲 Roll a place</button></div>
      ${card ? `<p class="muted small">This scene will show on the card of ${esc(card.name)}.</p>`
    : name ? `<label class="toggle"><input type="checkbox" data-make ${make ? 'checked' : ''}> <span>Make a place card for ${esc(name)}</span></label>` : ''}`;
  };
  drawCards();
  el.addEventListener('change', (e) => { if (e.target.matches('[data-make]')) make = e.target.checked; });
  goal.addEventListener('input', () => { ui.drafts.sceneGoal = goal.value; });
  // Suggested opening: the place goes in the box, the trouble joins the scene as its first line.
  const showTrouble = () => {
    const t = ui.drafts.sceneTrouble;
    el.querySelector('#sc-trouble').innerHTML = t ? `<p class="interp"><span class="muted small">Already going wrong</span><br>${esc(t.text)}
      <button class="link-btn small" data-drop>Leave this out</button></p>` : '';
  };
  let suggested = null; // the last place we filled in; a place you typed is never replaced
  el.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-place]');
    if (chip) { place.value = suggested = ui.drafts.scenePlace = P.getPlace(chip.dataset.place).name; drawCards(); }
    // Back here afterwards, with the new place filled in.
    if (e.target.closest('[data-rollplace]')) rollPlace((p) => { ui.drafts.scenePlace = p.name; openStartScene(from && p.name); }, () => openStartScene(from));
    if (e.target.closest('[data-travel]')) { place.value = suggested = ui.drafts.scenePlace = travel; drawCards(); }
    if (e.target.closest('[data-opener]')) {
      if (!place.value.trim() || place.value === suggested) {
        place.value = suggested = ui.drafts.scenePlace = rollGeneral('general-place').text;
        drawCards();
      }
      const { table, shown, size, text } = rollGeneral('general-trouble');
      ui.drafts.sceneTrouble = { table: { name: table.name }, shown, size, text };
      showTrouble();
    }
    if (e.target.closest('[data-drop]')) { delete ui.drafts.sceneTrouble; showTrouble(); }
  });
  showTrouble();
  const go = (test) => {
    const p = place.value.trim();
    if (!p) { toast('Say where you are first'); place.focus(); return; }
    closeSheet();
    if (P.on() && make && !P.findPlace(p)) P.addPlace(P.baseName(p));
    const trouble = ui.drafts.sceneTrouble;
    delete ui.drafts.scenePlace; delete ui.drafts.sceneGoal; delete ui.drafts.sceneTrouble;
    if (test) {
      // The result shows on the Mythic screen.
      ui.tab = 'mythic'; ui.drafts.mythicSub = 'play';
      testNewScene(p, goal.value.trim());
      document.getElementById('main').scrollTop = 0;
    } else {
      nextScene(); startScene({ place: p, goal: goal.value });
      if (from) { ui.tab = 'log'; ui.logSession = ui.logPick = null; ui.logRead = false; emit(); }
    }
    if (trouble) addTableRoll(trouble);
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (b) go(b.dataset.go === 'test');
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); go(false); } });
}

/** Edit, end, copy, send or delete a scene. ending: opened with the End scene button. */
export function openSceneSheet(id, ending = false) {
  const s = sceneById(id);
  if (!s) return;
  const input = (field, label, hint) => `<label>${label}
    <input type="text" data-scene="${field}" value="${esc(s[field])}" placeholder="${esc(hint)}"></label>`;
  const place = input('place', 'Where', 'Old mill, night') + input('goal', 'What you wanted', 'Find the missing courier');
  // Which place card the scene is on.
  let was = { place: s.place, at: s.at };
  const cards = () => (P.on() && (P.getPlace(s.at) || P.activePlaces().length || P.baseName(s.place)) ? `<label>Place card
    <select data-at><option value="">None</option>${[...new Set([P.getPlace(s.at), ...P.activePlaces()])].filter(Boolean).map((p) => `<option value="${esc(p.id)}" ${p.id === s.at ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
    ${P.baseName(s.place) && !P.findPlace(s.place) ? `<option value="new">＋ New card: ${esc(P.baseName(s.place))}</option>` : ''}</select></label>` : '');
  const vault = obsidianOn();
  const here = currentSession().includes(s); // an older session's scene can't go on
  const fresh = sceneEntries(s).length > 0; // anything Obsidian doesn't have yet?
  const el = sheet(ending ? `End scene ${s.n}` : `Scene ${s.n}`, `
    ${ending ? '' : `${place}<div id="sc-at">${cards()}</div>`}
    ${input('next', 'Next <span class="muted small">(optional, offered as your next goal)</span>', 'Find out who he was running from')}
    <details ${s.diary ? 'open' : ''}><summary>Diary line (optional)</summary>
      <textarea rows="3" data-scene="diary" placeholder="Past tense, in your character's voice">${esc(s.diary)}</textarea></details>
    <div class="row spread">
      ${s.open ? `<button class="${vault ? '' : 'primary grow'}" data-do="end">${vault ? 'End without sending' : 'End scene'}</button>`
        : here ? '<button data-do="reopen">Keep adding to it</button>' : ''}
      ${vault ? `<button class="primary" data-do="send">${s.open ? 'End and send' : fresh ? 'Send to Obsidian' : 'Send again'}</button>`
        : s.open ? '' : '<button class="primary" data-close>Done</button>'}
    </div>
    ${ending ? '' : `<button class="wide" data-do="copy">⧉ Copy this scene</button>
      <button class="wide" data-do="heading">Remove only the heading</button>
      <button class="wide danger" data-do="scene">Delete the scene and its lines</button>`}`);
  // Saved as you type, so closing the sheet never loses anything.
  el.addEventListener('input', (e) => {
    const f = e.target.dataset.scene;
    if (!f) return;
    updateScene(id, { [f]: e.target.value.trim() });
    if (f === 'place') { updateScene(id, { at: P.relink(s.place, was) }); el.querySelector('#sc-at').innerHTML = cards(); }
    if (vault && !s.open) el.querySelector('[data-do="send"]').textContent = sceneEntries(s).length ? 'Send to Obsidian' : 'Send again';
  });
  el.addEventListener('change', (e) => {
    if (!e.target.matches('[data-at]')) return;
    P.linkScene(id, e.target.value === 'new' ? P.addPlace(P.baseName(s.place)).id : e.target.value);
    was = { place: s.place, at: s.at };
    el.querySelector('#sc-at').innerHTML = cards();
  });
  el.addEventListener('click', (e) => {
    const act = e.target.closest('[data-do]')?.dataset.do;
    if (!act) return;
    closeSheet();
    if (act === 'end') endScene();
    if (act === 'reopen') reopenScene(id);
    if (act === 'send') {
      if (s.open) endScene();
      sendScene(s);
    }
    if (act === 'copy') copy(toMarkdown(sceneEntries(s, true)));
    if (act === 'heading' || act === 'scene') {
      const n = removeEntries(act === 'scene' ? sceneIds(id) : [id]);
      toast(act === 'scene' ? `Scene deleted, with ${n - 1} line${n === 2 ? '' : 's'}` : 'Heading removed. Its lines stay',
        { label: 'Undo', run: undoRemove });
    }
  });
}

/** Send what's new in a scene, or all of it again if nothing is new. */
function sendScene(s) {
  const fresh = sceneEntries(s);
  const entries = fresh.length ? fresh : sceneEntries(s, true);
  openSendPicker(toMarkdown(entries, { onlyNew: fresh.length > 0 }), () => markEntriesSent(entries));
}

/** Fix any line: what you typed, or the text of a result. The dice are not rolled again.
 *  copy, remove: what the buttons at the top do. */
export function openLineSheet(entry, { copy: copyLine, remove }) {
  if (!entry) return;
  // A typed line can also change its mode and speaker. A few old ones only make sense as they were typed.
  const line = entry.kind === 'note' ? lineOf(entry) : null;
  const typed = line && !line.raw;
  const mode = typed && (line.kind === 'mythic' ? 'ask' : line.kind);
  const text = typed ? line.text : entry.title;
  const people = [...players(), ...npcPeople()];
  const lost = typed && line.name && !people.some((p) => p.key === line.who); // deleted, archived, or never had a card
  const el = sheet('Edit line', `
    <div class="row line-acts"><button class="chip" data-copy>⧉ Copy</button><button class="chip danger" data-remove>Delete this line</button></div>
    ${typed ? `<div class="row"><select id="line-mode" aria-label="Kind of line">${MODES.map(([id, name]) => `<option value="${id}" ${id === mode ? 'selected' : ''}>${name}</option>`).join('')}</select>
      <select id="line-who" aria-label="Who">
        <option value="">No name</option>
        ${lost ? `<option value="keep" selected>${esc(line.name)}</option>` : ''}
        ${people.map((p) => `<option value="${esc(p.key)}" ${!lost && p.key === line.who ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>` : ''}
    <textarea rows="${typed ? 4 : 2}" id="line-text" aria-label="Line">${esc(text)}</textarea>
    ${entry.body ? `<label>Details <textarea rows="4" id="line-body">${esc(entry.body)}</textarea></label>` : ''}
    ${/\*\*/.test(entry.title + entry.body) ? '<p class="muted small">**Stars** around a word make it bold.</p>' : ''}
    ${entry.sent && obsidianOn() ? '<p class="muted small">Obsidian already has this line, so change it there too.</p>' : ''}
    <div class="row spread"><button data-close>Cancel</button><button class="primary" data-save>Save</button></div>`);
  const ta = el.querySelector('#line-text');
  const modeBox = el.querySelector('#line-mode'), whoBox = el.querySelector('#line-who');
  const was = typed ? [mode, whoBox.value] : [];
  const fit = () => { if (typed) whoBox.hidden = !['say', 'do'].includes(modeBox.value); };
  modeBox?.addEventListener('change', () => {
    fit();
    if (modeBox.value === 'say' && !whoBox.value) whoBox.value = players()[0].key;
  });
  fit();
  ta.focus();
  el.querySelector('[data-copy]').addEventListener('click', copyLine);
  el.querySelector('[data-remove]').addEventListener('click', () => { closeSheet(); remove(); });
  el.querySelector('[data-save]').addEventListener('click', () => {
    const title = ta.value.trim();
    if (!title) return toast('Use Delete this line to remove it');
    const body = el.querySelector('#line-body')?.value.trim() ?? entry.body;
    const changes = { body, ...(entry.story && body !== entry.body ? { story: newStory(entry, body) } : {}) };
    // An untouched line stays exactly as it was typed.
    if (!typed) changes.title = title;
    else if (title !== text || modeBox.value !== was[0] || whoBox.value !== was[1]) {
      const who = whoBox.hidden ? '' : whoBox.value;
      Object.assign(changes, { title, mode: modeBox.value, who: who === 'keep' ? line.who || '' : who,
        name: who === 'keep' ? line.name : person(who)?.name || '' });
    }
    updateEntry(entry.id, changes);
    closeSheet();
  });
}

/** After editing details: which of them still tell the story (see storyOf in log.js). */
function newStory({ body, story }, edited) {
  const was = body.split('\n'), now = edited.split('\n'), kept = new Set(story.split('\n'));
  // Same number of lines: each one replaces its old self. Otherwise keep the lines that are still there.
  return now.filter((l, i) => kept.has(was.length === now.length ? was[i] : l)).join('\n');
}

/** A complication for the last roll, without leaving the log. */
export function openComplications() {
  const el = sheet('Complication', `
    <p class="small">What did you get?</p>
    <div class="chip-row">${['Yes, but', 'No, but', 'Failed roll'].map((c) => `<button class="chip" data-col="${c}">${c}</button>`).join('')}</div>
    <div id="comp-result"></div>`);
  let entry = null, col = '';
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-col]');
    if (!b) return;
    // Rolling the same column again replaces the line you didn't like.
    const old = b.dataset.col === col ? entry : null;
    col = b.dataset.col;
    const r = rollGeneral('general-complications', col);
    entry = addTableRoll(r, r.table.name, old);
    el.querySelector('#comp-result').innerHTML = `<p class="interp">${esc(r.text)}</p>
      <div class="row spread"><button data-col="${esc(col)}">↻ Another one</button><button class="primary" data-close>Keep it</button></div>`;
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
    <p class="small">You don't need these: Do, Say, Ask, Story, Result and Note write them for you. If you type one yourself, it works in any mode,
      and so does <b>Marta: "Hello"</b>.</p>
    <h3>Example</h3>
    <pre class="send-preview">${esc(`Old mill, night. The door is locked.
@ Force the door
d: 2d6+3=11 -> Success, but loud
? Is anyone inside?
-> Yes, and they heard me
N (Kid): "He paid me to wait here."
=> Someone is hunting the courier`)}</pre>
    <p class="muted small">Your app rolls get their symbols by themselves when you copy a scene${obsidianOn() ? ' or send it to Obsidian' : ''}. Lonelog is by Roberto Bisceglie, CC BY-SA 4.0 (lonelog.org).</p>`);
}
