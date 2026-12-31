// =============================================================
// views/swworld.js — gods, regions and famous people in the Library (v0.8.82)
// -------------------------------------------------------------
// What an entry of ../swworld.js shows when it is open, and the buttons
// that lead to it from a character, an NPC or a place.
// =============================================================

import { ui } from '../state.js';
import { esc, fold, sheet, toast } from '../ui.js';
import { gameOn } from '../games.js';
import * as W from '../swworld.js';
import * as P from '../places.js';
import * as L from '../swlibrary.js';
import { bookText } from './swextras.js';

const LONG = 4500; // letters before the headings of a text fold up

const lines = (list) => list.map((t) => (t.startsWith('> ') ? `<p class="small"><i>${esc(t.slice(2))}</i></p>` : bookText([t]))).join('');
/** One book's text. A long one is a list of headings to open. */
function partText(e, p, i) {
  const all = p.text.split('\n');
  if (p.text.length < LONG) return lines(all.map((t) => t.replace(/^## /, '# ')));
  const heads = all.map((t, n) => (t.startsWith('## ') ? n : -1)).filter((n) => n >= 0);
  return lines(all.slice(0, heads[0] ?? all.length)) + heads.map((n, k) => fold(`world:${e.id}:${i}:${k}`, esc(all[n].slice(3)), lines(all.slice(n + 1, heads[k + 1] ?? all.length)))).join('');
}
const spellsOf = (e) => L.listed().find((r) => r.sec === 'spells' && r.cls === 'Priest' && r.group && W.godIn(r.group) === e)?.group;

/** An open entry. peek: in a pop-up, only to read. */
export function worldBody(e, peek = false) {
  const facts = [e.epithet && `“${e.epithet}”`, e.rank, e.sec === 'gods' && e.group.replace('Gods of the ', ''), e.sec === 'figures' && [e.race, e.gender, e.age && (/^\d/.test(e.age) ? `${e.age} years old` : e.age === '?' ? '' : e.age)].filter(Boolean).join(', ')].filter(Boolean);
  const id = `data-id="${esc(e.id)}"`, card = W.cardOf(e);
  const buttons = peek ? [] : [
    e.sec === 'gods' && spellsOf(e) && `<button class="chip" data-act="wdSpells" ${id}>✨ Spells of this god</button>`,
    e.sec === 'figures' && (card ? `<button class="chip" data-act="wdCard" ${id}>👤 Open the card</button>` : `<button class="chip" data-act="wdPerson" ${id}>＋ Add to this campaign's NPCs</button>`),
    e.sec === 'places' && P.on() && (card ? `<button class="chip" data-act="wdCard" ${id}>📍 Open the card</button>` : `<button class="chip" data-act="wdPlace" ${id}>＋ Add to this campaign's places</button>`),
  ].filter(Boolean);
  return `${facts.length ? `<p class="small muted">${esc(facts.join(' · '))}</p>` : ''}
    ${W.partsOf(e).map((p, i) => `<div class="world-text">${partText(e, p, i)}<p class="muted small">${esc(p.src)}</p></div>`).join('')}
    ${buttons.length ? `<div class="chip-row">${buttons.join('')}</div>` : ''}`;
}

/** Read an entry in a pop-up, wherever you are. */
export function peekWorld(id) { const e = W.byId(id); if (e) sheet(e.name, worldBody(e, true)); }
const chip = (e) => (e && gameOn('swordworld') ? `<button class="chip" data-act="wdPeek" data-id="${esc(e.id)}">📖 ${esc(e.name)}</button>` : '');
/** A button to read about the god named in a text, or ''. */
export const godChip = (text) => (text ? chip(W.godIn(text)) : '');
/** A button to the book's text on an NPC or a place that came from it, or ''. */
export const sourceChip = (x) => (x.world ? chip(W.byId(x.world)) : '');

export const peekActions = { wdPeek: (el) => peekWorld(el.dataset.id) };
export const actions = {
  ...peekActions,
  wdSpells: (el) => { const group = spellsOf(W.byId(el.dataset.id)); ui.drafts.libQ = ''; go('spells', { libCls: 'Priest', libGroup: group }); },
  wdPerson: (el) => { W.addPerson(W.byId(el.dataset.id)); toast('Added to your NPCs'); },
  wdPlace: (el) => { W.addPlace(W.byId(el.dataset.id)); toast('Added to your places'); },
  wdCard: (el) => { const e = W.byId(el.dataset.id); const c = W.cardOf(e); if (c) openCard(e.sec, c.id); },
};
/** Set by views/swordworld.js: go to a section of the Library, and open an NPC or a place. */
let go = () => {}, openCard = () => {};
export function wire(f) { go = f.go; openCard = f.openCard; }
