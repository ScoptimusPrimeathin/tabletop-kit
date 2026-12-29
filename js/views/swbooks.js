// =============================================================
// views/swbooks.js — the switches for Sword World books
// -------------------------------------------------------------
// The same list shows in Settings, on the New campaign form and in
// a pop-up behind the "Books" button. Rules in ../swbooks.js.
// =============================================================

import { activeCampaign } from '../state.js';
import { gameOn } from '../games.js';
import { esc, sheet } from '../ui.js';
import * as K from '../swbooks.js';

/** Are there books to switch at all? */
export const any = () => gameOn('swordworld') && K.present().length > 0;

/** One switch per book. `attr` marks the boxes for whoever reads them, isOn(id) says which are ticked. */
export const switches = (attr, isOn) => K.present().map((b) => `<label class="toggle"><input type="checkbox" ${attr} data-book="${b.id}" ${isOn(b.id) ? 'checked' : ''}>
  <span><b>${esc(b.name)}</b><br><span class="muted small">${esc(b.what)}${b.needs ? `. Also uses ${esc(b.needs.map((id) => K.bookById(id).name).join(' and '))}` : ''}</span></span></label>`).join('');

export const about = 'The Core Rulebooks are always on. Off only hides a book: characters keep what they already have, and nothing is deleted.';

/** How many are on, for the way in. */
export const count = () => `${K.present().filter((b) => K.on(b.id)).length} of ${K.present().length} on`;

/** Their page in Settings, for the campaign you are in. */
export const bookCard = () => (any() ? `<section class="card" id="sw-books">
  <p class="muted small">${about} A new campaign starts with all of them off.</p>
  ${switches('data-act="toggleBook"', (id) => K.on(id))}</section>` : '');

/** Under a list that hides something. In a pop-up there is no button. */
export function offHint(inSheet = false) {
  const text = K.offText();
  return text ? `<p class="muted small">${text} ${inSheet ? 'Switch books on under Settings → Sword World.' : '<button class="chip" data-act="swBooks">📖 Books</button>'}</p>` : '';
}

export function openBooks() {
  const el = sheet('Sword World books', `<p class="muted small">For <b>${esc(activeCampaign().name)}</b>. ${about}</p>${switches('', (id) => K.on(id))}`);
  el.addEventListener('change', (e) => { if (e.target.dataset.book) K.setBook(e.target.dataset.book, e.target.checked); });
}
