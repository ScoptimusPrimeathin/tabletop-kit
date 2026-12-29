// =============================================================
// views/looks.js — colors and emojis of people and kinds of line
// -------------------------------------------------------------
// The rules are in ../voices.js. This file draws a log line and has
// the pop-ups: the overview, one color picker, and who speaks.
// =============================================================

import { ui, state, save, emit } from '../state.js';
import {
  KINDS, SWATCHES, lineOf, lookOf, kindLook, setKindLook, person, personColor, readable, setLook,
  players, companions, npcPeople, addCast, removeCast,
} from '../voices.js';
import { newNpc, addNpc } from '../npcs.js';
import { openMaker, aboutLines } from './people.js';
import { placeNow, residents } from '../places.js';
import { addHere, removeHere, hereNow } from '../log.js';
import { esc, richText, sheet, closeSheet, askText, askConfirm } from '../ui.js';

const LEADING = /^(?:\p{Extended_Pictographic}[\uFE0F\u200D]*)+\s*/u;

/** The words of a line, with emoji, speaker and quotes. */
function words(line, icon) {
  let { text } = line;
  if (line.kind === 'apo' && LEADING.test(text)) { // Apothecaria lines bring their own emoji
    if (!icon || kindLook('apo').icon) text = text.replace(LEADING, ''); else icon = '';
  }
  const speaks = line.kind === 'say';
  if (speaks && !/^\[.*\]|["“]/.test(text)) text = `“${text}”`;
  const name = (speaks || line.kind === 'do') && line.name ? `<b class="who">${esc(line.name)}${speaks ? '' : ':'}</b> ` : '';
  return `${icon ? `<span class="ico">${esc(icon)}</span> ` : ''}${name}${richText(text)}`;
}

/** How an entry looks: { cls, style, html } for the box around it and its text. */
export function drawLine(entry) { return draw(lineOf(entry)); }

/** A result of a fight: one short line, and the sums behind it once you tap it. key: remembers which are open. */
export function fightLine(text, more, key) {
  if (!more?.length) return `<div>${richText(text)}</div>`;
  const open = !!ui.fightSums?.has(key);
  return `<button class="fight-line" data-act="fightSums" data-key="${esc(key)}" aria-expanded="${open}">${richText(text)} <span class="muted small">${open ? '▴' : '▾'}</span></button>${open ? `<div class="fight-sums">${more.map((x) => `<div>${richText(x)}</div>`).join('')}</div>` : ''}`;
}
function draw(line) {
  const look = lookOf(line);
  return {
    cls: `k-${line.kind}`,
    style: `--bar:${look.bar}${look.ink ? `;--ink:${look.ink}` : ''}`,
    html: words(line, look.icon),
  };
}

const sampleBox = (line) => { const d = draw(line); return `<span class="log-entry ${d.cls}" style="${esc(d.style)}"><span class="line-text">${d.html}</span></span>`; };
const kindSample = (k) => (k.id === 'say' ? { kind: 'say', text: 'Anyone home?', who: players()[0].key, name: players()[0].name } : { kind: k.id, text: k.sample, who: null });
const personSample = (p) => ({ kind: 'say', text: 'Hello there.', who: p.key, name: p.name });

/** A name as a small button in its own color. */
export const personChip = (p, attrs, on = false) => `<button class="chip who-chip ${on ? 'on' : ''}" ${attrs} style="--ink:${readable(personColor(p.key, p.name))}"
  ${on ? 'aria-pressed="true"' : ''}>${p.icon ? `${esc(p.icon)} ` : ''}${esc(p.name)}</button>`;

// ---------------------------------------------------------------
// Everything that has a color
// ---------------------------------------------------------------
export function openLooks() {
  const row = (attr, sample) => `<button class="look-row" ${attr}>${sample}</button>`;
  const el = sheet('Colors and emojis', `
    <h3>Kinds of line <span class="muted small">(all campaigns)</span></h3>
    <p class="muted small">The bar's shape shows the kind, so it stays the same. Tap one to change its color or emoji, or to switch the emoji off.</p>
    ${KINDS.map((k) => row(`data-kind="${k.id}" aria-label="${esc(k.name)}"`, `<span class="muted small">${esc(k.name)}</span>${sampleBox(kindSample(k))}`)).join('')}
    <h3>Characters and NPCs <span class="muted small">(this campaign)</span></h3>
    ${[...players(), ...npcPeople()].map((p) => row(`data-who="${esc(p.key)}"`, sampleBox(personSample(p)))).join('')}`);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('.look-row');
    if (b) openLook(b.dataset, openLooks);
  });
}

const FACES = ['🙂', '😎', '🧙', '🧝', '🧛', '🐉', '🦊', '🐱', '🐺', '🗡️', '🛡️', '🏹', '🔥', '❄️', '🌸', '⭐'];
const MARKS = ['💬', '👣', '⚡', '❓', '🌀', '📖', '✨', '💥', '📝', '📌', '🎲', '📜'];

/**
 * Change one color and emoji. Saved at each tap, so the log behind it changes too.
 *   { kind } or { who }; back: where the ‹ button goes
 */
export function openLook({ kind, who }, back = null) {
  const k = KINDS.find((x) => x.id === kind);
  const p = () => person(who);
  if (!k && !p()) return;
  const set = (changes) => (k ? setKindLook(kind, changes) : setLook(who, changes));
  const now = () => (k ? kindLook(kind) : p());
  const el = sheet(k ? k.name : p().name, '');
  const body = el.querySelector('.sheet-body');
  const draw = () => {
    const { color = '', icon = '' } = now();
    const own = color && !SWATCHES.includes(color);
    const speaker = k?.id === 'say';
    const noColor = speaker || k?.id === 'npc';
    body.innerHTML = `
      <div class="look-sample">${sampleBox(k ? kindSample(k) : personSample(p()))}</div>
      ${noColor ? `<p class="muted small">${speaker ? 'Speech has the color of whoever speaks.' : 'Results about an NPC have a bar in the color of that NPC.'} Change that per person, on the previous screen.</p>` : `
      <h3>Color</h3>
      <div class="swatches">${SWATCHES.map((c) => `<button class="swatch ${c === color ? 'on' : ''}" data-color="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join('')}</div>
      <div class="row"><label class="inline-label">Any color <input type="color" data-any value="${esc(color || '#8a63d8')}" class="${own ? 'on' : ''}"></label>
        <button class="chip ${color ? '' : 'primary'}" data-color="">${k ? 'Standard' : 'Automatic'}</button></div>`}
      <h3>Emoji</h3>
      ${k ? `<label class="toggle"><input type="checkbox" data-show ${state.settings.noIcons?.[kind] ? '' : 'checked'}> Show ${speaker ? 'emojis, also the ones of the people' : 'the emoji'}</label>` : ''}
      <div class="chip-row">${(k ? MARKS : FACES).map((x) => `<button class="chip ${x === icon ? 'primary' : ''}" data-icon="${x}">${x}</button>`).join('')}</div>
      <div class="row"><input type="text" data-own placeholder="Or type any emoji" value="${esc(icon)}" aria-label="Emoji">
        <button data-icon="">${k ? 'Standard' : 'None'}</button></div>
      ${!k && p().type === 'cast' ? aboutLines({ type: 'cast', it: state.voice.cast.find((c) => `cast:${c.id}` === who) || {} }) : ''}
      ${!k && p().type === 'cast' && state.voice.cast.some((c) => `cast:${c.id}` === who) ? `<div class="row spread"><button data-do="rename">✎ Rename</button><button data-do="about">🎲 Looks and personality</button><button class="danger" data-do="remove">Remove ${esc(p().name)}</button></div>` : ''}
      <div class="row spread">${back ? '<button data-do="back">‹ Back</button>' : '<span></span>'}<button class="primary" data-close>Done</button></div>`;
  };
  draw();
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.color !== undefined) { set({ color: b.dataset.color }); draw(); }
    if (b.dataset.icon !== undefined) { set({ icon: b.dataset.icon }); draw(); }
    if (b.dataset.do === 'back') { closeSheet(); back(); }
    if (b.dataset.do === 'rename') {
      const name = (await askText('Name', p().name))?.trim();
      if (name) setLook(who, { name });
      openLook({ who }, back);
    }
    if (b.dataset.do === 'about') {
      const it = state.voice.cast.find((c) => `cast:${c.id}` === who);
      openMaker({ type: 'cast', it }, { title: it.name, save: () => { save('voice'); emit(); openLook({ who }, back); } });
    }
    if (b.dataset.do === 'remove') {
      if (await askConfirm(`Remove ${p().name} from your characters? Their lines stay in the log.`, 'Remove')) { removeCast(who); back?.(); }
    }
  });
  el.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-any]')) { set({ color: t.value }); draw(); }
    if (t.matches('[data-own]')) { set({ icon: firstEmoji(t.value) }); draw(); }
    if (t.matches('[data-show]')) { state.settings.noIcons = { ...state.settings.noIcons, [kind]: !t.checked }; save('settings'); emit(); draw(); }
  });
}

/** Only the first character, so an emoji can't push the text away. */
function firstEmoji(s) {
  const t = s.trim();
  return globalThis.Intl?.Segmenter ? [...new Intl.Segmenter().segment(t)][0]?.segment || '' : [...t].slice(0, 2).join('');
}

// ---------------------------------------------------------------
// Choosing people
// ---------------------------------------------------------------
/**
 * Everyone, your characters first.
 *   pick(key): choose one who speaks. Without it: tick who is in the scene.
 */
export function openPeople({ title, pick = null, only = null }) {
  const el = sheet(title, '');
  const body = el.querySelector('.sheet-body');
  let q = '';
  const list = () => {
    const here = hereNow();
    const npcs = only === 'players' ? [] : npcPeople().filter((p) => !companions().some((c) => c.key === p.key));
    const hit = (p) => p.name.toLowerCase().includes(q.trim().toLowerCase());
    const row = (p) => `<div class="row people-row">
      ${personChip(p, `data-pick="${esc(p.key)}"`, !pick && here.includes(p.key))}
      <button class="icon-btn" data-look="${esc(p.key)}" aria-label="Color and emoji of ${esc(p.name)}">🎨</button></div>`;
    const part = (name, people) => { const some = people.filter(hit); return some.length ? `<h3>${name}</h3>${some.map(row).join('')}` : ''; };
    // Who lives where the scene is comes before everyone else.
    const place = pick || only ? null : placeNow();
    const locals = place ? residents(place.id).map((n) => `npc:${n.id}`) : [];
    const away = npcs.filter((p) => !here.includes(p.key));
    return part('Your characters', players())
      + part('Traveling with you', only === 'players' ? [] : companions())
      + part('In this scene', npcs.filter((p) => here.includes(p.key)))
      + part(place ? `Lives in ${esc(place.name)}` : '', away.filter((p) => locals.includes(p.key)))
      + part(here.some((k) => k.startsWith('npc:')) || locals.length ? 'Other NPCs' : 'NPCs', away.filter((p) => !locals.includes(p.key)));
  };
  body.innerHTML = `
    ${pick ? '' : '<p class="muted small">Tap everyone who is in this scene.</p>'}
    <input type="search" data-q placeholder="Search, or type a new name" aria-label="Search, or type a new name">
    <div class="row new-person" hidden>${only === 'players' ? '' : '<button data-new="npc">＋ New NPC</button>'}<button data-new="cast">＋ My character</button></div>
    <div class="people-list">${list()}</div>
    ${pick ? '' : '<button class="primary wide" data-close>Done</button>'}`;
  const redraw = () => {
    body.querySelector('.people-list').innerHTML = list();
    const n = q.trim().toLowerCase();
    body.querySelector('.new-person').hidden = !n || [...players(), ...npcPeople()].some((p) => p.name.toLowerCase() === n);
  };
  const choose = (key) => {
    if (pick) { closeSheet(); pick(key); return; }
    if (hereNow().includes(key)) removeHere(key); else addHere(key);
    redraw();
  };
  body.addEventListener('input', (e) => { if (e.target.matches('[data-q]')) { q = e.target.value; redraw(); } });
  body.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.pick) choose(b.dataset.pick);
    if (b.dataset.look) openLook({ who: b.dataset.look }, () => openPeople({ title, pick, only }));
    if (b.dataset.new) {
      const name = q.trim();
      const key = b.dataset.new === 'npc' ? `npc:${addNpc(newNpc(name)).id}` : addCast(name);
      q = body.querySelector('[data-q]').value = '';
      choose(key);
    }
  });
}

/** Go to someone's card or sheet. */
export function openPerson(key) {
  const [type, id] = key.split(/:(.*)/s);
  if (type === 'npc') { ui.tab = 'npcs'; ui.drafts.npcOpen = id; ui.drafts.npcTalk = false; }
  else if (type === 'pc') { state.swPlay.active = id; save('swPlay'); ui.tab = 'swordworld'; ui.swTab = 'sheet'; ui.results.swordworld = null; ui.swbEdit = false; }
  else { openLook({ who: key }); return; }
  document.getElementById('main').scrollTop = 0;
  emit();
}
