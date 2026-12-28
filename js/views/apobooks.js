// =============================================================
// views/apobooks.js — the switches for Apothecaria expansions
// -------------------------------------------------------------
// The same list shows in Settings, on the New campaign form and in
// a pop-up behind the "Expansions" button. Rules in ../apobooks.js.
// =============================================================

import { activeCampaign } from '../state.js';
import { gameOn } from '../games.js';
import { esc, sheet } from '../ui.js';
import * as K from '../apobooks.js';

/** Are there expansions to switch at all? */
export const any = () => gameOn('apothecaria') && K.expansions().length > 0;
export const switches = (attr, isOn) => K.expansions().map((s) => `<label class="toggle"><input type="checkbox" ${attr} data-expansion="${esc(s)}" ${isOn(s) ? 'checked' : ''}> <b>${esc(s)}</b></label>`).join('');
export const about = 'The base game is always on. Off only hides an expansion’s ailments and reagents: nothing is deleted, and you can still use what you have in stock.';

/** The card in Settings, for the campaign you are in. */
export const bookCard = () => (any() ? `<section class="card" id="apo-books"><h3>Apothecaria expansions</h3>
  <p class="muted small">For <b>${esc(activeCampaign().name)}</b> only. ${about} A new campaign starts with all of them off.</p>
  ${switches('data-act="toggleExpansion"', (s) => K.on(s))}</section>` : '');

/** Under a list that hides something. */
export const offHint = () => (K.offText() ? `<p class="muted small">${K.offText()} <button class="chip" data-act="apoBooks">📖 Expansions</button></p>` : '');

export function openBooks() {
  const el = sheet('Apothecaria expansions', `<p class="muted small">For <b>${esc(activeCampaign().name)}</b>. ${about}</p>${switches('', (s) => K.on(s))}`);
  el.addEventListener('change', (e) => { if (e.target.dataset.expansion) K.setBook(e.target.dataset.expansion, e.target.checked); });
}
