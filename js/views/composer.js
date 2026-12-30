// =============================================================
// views/composer.js — the text box of the log: modes, who speaks,
// who is here, and quick rolls (v0.8.24)
// -------------------------------------------------------------
// Per campaign: state.voice keeps the mode and the last speaker.
// The half-typed text is ui.drafts.note and stays when you change mode.
// =============================================================

import { state, ui, save, emit } from '../state.js';
import { addLog, addTyped, openScene, hereNow } from '../log.js';
import { MODES, players, party, person } from '../voices.js';
import * as M from '../mythic.js';
import { askQuestion, pickedOdds, actions as mythicActions } from './mythic.js';
import { drawLine, personChip, openPeople, openPerson } from './looks.js';
import { placeNow } from '../places.js';
import { openPlace } from './places.js';
import { openComplications } from './scenes.js';
import { gameOn } from '../games.js';
import { roll, describe } from '../dice.js';
import * as SW from '../swordworld.js';
import { doCheck, rollHit, rollDmg, fateFor, changeFate } from './swrolls.js';
import { favorites, canDamage, castLabel } from './swfavs.js';
import { actions as libActions } from './swlibrary.js';
import { esc, richText, toast, sheet, closeSheet } from '../ui.js';

const voice = () => state.voice;
const NO_ROLL = 'none';

/** Who speaks in Say, or acts in Do ('' = just you). */
function speaker() {
  const own = players();
  if (voice().mode === 'say') return person(voice().who) ? voice().who : own[0].key;
  return voice().mode === 'do' && party().length > 1 && person(voice().doer) ? voice().doer : '';
}

/** A row with the people who are in the open scene. */
export function renderHere() {
  if (!openScene()) return '';
  const place = placeNow();
  return `<div class="here-row">${place ? `<button class="chip" data-act="openPlace" data-id="${esc(place.id)}" aria-label="Open the card of ${esc(place.name)}">📍 ${esc(place.name)}</button>` : ''}<span class="muted small">Here:</span>
    ${hereNow().map((k) => personChip(person(k), `data-act="openPerson" data-key="${esc(k)}"`)).join('')}
    <button class="chip ghost" data-act="editHere" aria-label="Who is here">＋</button></div>`;
}

export function renderComposer() {
  if (!MODES.some(([id]) => id === voice().mode)) voice().mode = 'story'; // never let an unknown one stop the log from showing
  const { mode } = voice();
  const [, , hint] = MODES.find(([id]) => id === mode);
  return `<div class="composer">
    <div class="modes" role="group" aria-label="What are you writing?">${MODES.map(([id, name]) =>
    `<button class="${id === mode ? 'on' : ''}" data-act="mode" data-mode="${id}" aria-pressed="${id === mode}">${name}</button>`).join('')}</div>
    ${mode === 'say' || (mode === 'do' && party().length > 1) ? renderWho() : ''}
    ${mode === 'ask' ? renderOdds() : ''}
    <div class="row note-row">
      <textarea rows="2" placeholder="${esc(hint)}" data-draft="note" aria-label="Text">${esc(ui.drafts.note || '')}</textarea>
      <button class="icon-btn quick" data-act="quickRolls" aria-label="Quick rolls">🎲</button>
      <button class="primary" data-act="addNote">${mode === 'ask' && ui.drafts.askOdds !== NO_ROLL ? 'Ask' : 'Add'}</button>
    </div></div>`;
}

function renderWho() {
  const say = voice().mode === 'say';
  const now = speaker();
  const keys = [...new Set([...party().map((p) => p.key), ...(say ? hereNow().filter((k) => k.startsWith('npc:')) : []), ...(now ? [now] : [])])];
  return `<div class="here-row">
    ${say ? '' : `<button class="chip who-chip ${now ? '' : 'on'}" data-act="who" data-key="">No name</button>`}
    ${keys.map((k) => personChip(person(k), `data-act="who" data-key="${esc(k)}"`, k === now)).join('')}
    <button class="chip ghost" data-act="moreWho">Someone else…</button></div>`;
}

function renderOdds() {
  const pick = ui.drafts.askOdds === NO_ROLL ? NO_ROLL : pickedOdds(ui.drafts.askOdds);
  const opt = (v, label) => `<option value="${esc(v)}" ${v === pick ? 'selected' : ''}>${esc(label)}</option>`;
  return `<div class="row odds-row"><select data-draft="askOdds" data-rerender aria-label="Odds">
      ${M.oddsLabels().map((l) => opt(l, l)).join('')}${opt('%', 'Custom %')}${opt(NO_ROLL, "Don't roll, only write it")}</select>
    ${pick === '%' ? `<input type="number" min="1" max="99" class="narrow" data-draft="askPct" aria-label="Chance of yes, in %" value="${esc(ui.drafts.askPct ?? 50)}">` : ''}
    <span class="muted small">Chaos ${state.mythic.chaos}</span></div>`;
}

function mythicReady() { M.ensureMythicLists(); M.migrate(); }

function add() {
  const text = (ui.drafts.note || '').trim();
  const { mode } = voice();
  if (!text) return;
  if (mode === 'ask' && ui.drafts.askOdds !== NO_ROLL) {
    mythicReady();
    askQuestion('normal', text.replace(/^\?\s*/, ''), ui.drafts.askOdds, ui.drafts.askPct);
  } else {
    // In a scene every line is its own entry; otherwise, and for speech, keep the text whole.
    const lines = openScene() && mode !== 'say' ? text.split('\n').map((l) => l.trim()).filter(Boolean) : [text];
    lines.forEach((l) => addTyped(mode, l, speaker()));
  }
  ui.drafts.note = '';
  document.querySelector('[data-draft="note"]')?.focus(); // keep the keyboard up for the next line
  // Small phone: the whole screen scrolls, so move down to the new line once it's drawn.
  if (ui.tab === 'log') setTimeout(() => { const m = document.getElementById('main'); m.scrollTop = m.scrollHeight; }, 50);
}

const setWho = (key) => { voice()[voice().mode === 'do' ? 'doer' : 'who'] = key; save('voice'); emit(); };

export const actions = {
  /** Open or close the sums behind a line of a fight, in the log and on the fight screen. */
  fightSums: (el) => { const open = (ui.fightSums ??= new Set()); if (!open.delete(el.dataset.key)) open.add(el.dataset.key); emit(); },
  mode: (el) => { voice().mode = el.dataset.mode; save('voice'); emit(); },
  who: (el) => setWho(el.dataset.key),
  moreWho: () => openPeople({ title: voice().mode === 'do' ? 'Who acts?' : 'Who speaks?', pick: setWho }),
  editHere: () => openPeople({ title: "Who's here?" }),
  openPlace: (el) => openPlace(el.dataset.id),
  openPerson: (el) => openPerson(el.dataset.key),
  addNote: () => add(),
  quickRolls: () => openQuick(),
};

// ---------------------------------------------------------------
// Quick rolls: roll without leaving the log
// ---------------------------------------------------------------
function openQuick() {
  const el = sheet('Quick rolls', '<div id="quick-result" aria-live="polite"></div><div id="quick-list"></div>');
  const party = () => (gameOn('swordworld') && state.swPlay ? SW.party().filter((c) => c.weapons.length || c.checks.length) : []);
  const chip = (act, label, data = '') => `<button class="chip" data-q="${act}" ${data}>${label}</button>`;
  const list = () => {
    const pcs = party();
    const c = pcs.find((x) => x.id === state.swPlay.active) || pcs[0];
    const favs = c ? favorites(c).filter((x) => x.weapon || x.check || x.spell) : [];
    const fav = (x) => favs.some((f) => f.weapon === x || f.check === x);
    const weapon = (w) => `<div class="row spread quick-weapon"><span>${esc(w.name)}</span><span>${chip('hit', '🎯 Accuracy', `data-id="${esc(w.id)}"`)}
        ${canDamage(w) ? chip('dmg', '💥 Damage', `data-id="${esc(w.id)}"`) : ''}</span></div>`;
    const check = (k) => chip('check', `${esc(k.name)} ${SW.signed(k.sv)}`, `data-id="${esc(k.id)}"`);
    el.querySelector('#quick-list').innerHTML = `
      ${favs.length ? `<h3>★ ${esc(c.name)}'s favorites</h3>${favs.map((x) => (x.weapon ? weapon(x.weapon) : '')).join('')}<div class="chip-row">${favs.map((x) => (x.check ? check(x.check) : x.spell ? chip('cast', `${esc(x.name)}: ${castLabel(x.spell)}`, `data-id="${esc(x.spell.id)}"`) : '')).join('')}</div>` : ''}
      <h3>Dice</h3>
      <div class="chip-row">${[...state.dice.favorites.map((f) => chip('dice', esc(f), `data-x="${esc(f)}"`)), ...[4, 6, 8, 10, 12, 20, 100].map((n) => chip('dice', `d${n}`, `data-x="1d${n}"`))].join('')}</div>
      <div class="row"><input type="text" id="quick-dice" placeholder="2d6+1" autocapitalize="off" autocomplete="off" aria-label="Dice to roll"><button data-q="typed">Roll</button></div>
      <h3>Oracle</h3>
      <div class="chip-row">${chip('ask', '❓ Ask a question')}${chip('event', '⚡ Random event')}${M.meaningOptions().length ? chip('meaning', '💡 Meaning') : ''}${chip('comp', '💥 Complication')}</div>
      ${c ? `<h3>Sword World</h3>
      ${pcs.length > 1 ? `<div class="chip-row">${pcs.map((x) => `<button class="chip ${x === c ? 'primary' : ''}" data-q="pc" data-id="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>` : ''}
      ${c.weapons.filter((w) => !fav(w)).map(weapon).join('')}
      <div class="chip-row">${c.checks.filter((k) => !fav(k)).map(check).join('')}</div>
      <p class="muted small">Without a target number, Evasion or Defense. For those, use the Rolls screen.</p>` : ''}`;
  };
  list();
  let shown = state.log.at(-1);
  const result = (sw = false) => { // sw: a Sword World roll, which Change Fate may turn over
    const e = state.log.at(-1);
    if (!e || e === shown) return; // nothing was rolled
    shown = e;
    const d = drawLine(e);
    el.querySelector('#quick-result').innerHTML = `<div class="log-entry ${d.cls}" style="${esc(d.style)}"><span class="line-text">${d.html}</span>${e.body ? `<div class="log-body">${richText(e.body)}</div>` : ''}</div>${sw && fateFor(ui.results.swordworld) ? '<button class="chip" data-q="fate">🔄 Change Fate</button>' : ''}`;
    el.querySelector('.sheet-body').scrollTop = 0;
  };
  const dice = (x) => {
    try { const r = roll(x); addLog('dice', `${r.expr} → ${r.total}`, describe(r, true)); result(); } catch (err) { toast(err.message); }
  };
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'quick-dice') dice(e.target.value); });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    const { q, x, id } = b.dataset;
    const c = activePc(party());
    if (q === 'dice') dice(x);
    if (q === 'typed') dice(el.querySelector('#quick-dice').value);
    if (q === 'ask') { closeSheet(); voice().mode = 'ask'; save('voice'); emit(); }
    if (q === 'event' || q === 'meaning') { mythicReady(); mythicActions[q](); result(); }
    if (q === 'comp') openComplications();
    if (q === 'pc') { state.swPlay.active = id; ui.results.swordworld = null; save('swPlay'); emit(); list(); }
    if (q === 'hit') { rollHit(weaponOf(c, id)); save('swPlay'); result(true); }
    if (q === 'check') { const k = c.checks.find((y) => y.id === id); doCheck(k.name, k.sv, k.kind); save('swPlay'); result(true); }
    if (q === 'fate') changeFate();
    if (q === 'cast') { await libActions.libCast(b); if (el.isConnected) result(true); }
    if (q === 'dmg') { await rollDmg(weaponOf(c, id)); save('swPlay'); if (el.isConnected) result(true); }
  });
}

const weaponOf = (c, id) => c.weapons.find((w) => w.id === id) || favorites(c).find((x) => x.weapon?.id === id).weapon;

/** The character that rolls: the one on the Rolls screen, if it has anything to roll. */
function activePc(pcs) {
  const c = pcs.find((x) => x.id === state.swPlay.active) || pcs[0];
  if (c && c.id !== state.swPlay.active) state.swPlay.active = c.id;
  return c;
}
