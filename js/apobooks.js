// =============================================================
// apobooks.js — which Apothecaria expansions a campaign uses (v0.8.49)
// -------------------------------------------------------------
// An expansion is a `source` in the library, under the name it was
// pasted with. The base game is always on. Every other source has a
// switch per campaign, and a new campaign starts with all of them
// off. Off only hides: nothing is deleted, and a reagent in stock
// can still be used.
//
//   Campaign : campaign.apoBooks = { 'Name of the source': true, … }
//              (in `campaigns`), missing = a campaign from before
//              v0.8.49, where everything is on
//
// Look things up by id in the full library; filter only what is offered.
// =============================================================

import { state, activeCampaign, updateCampaign } from './state.js';

const BASE = /^(base\b|core\b|apothecaria$)/i;

/** Every source in the library, alphabetical. */
export const sources = () => [...new Set([...state.apo.reagents, ...state.apo.ailments].map((x) => x.source))].sort();
/** The base game: by its name, or else the source with the most in it. */
export function isBase(source) {
  if (BASE.test(source)) return true;
  const all = sources();
  if (all.some((s) => BASE.test(s))) return false;
  const size = (s) => state.apo.reagents.filter((x) => x.source === s).length + state.apo.ailments.filter((x) => x.source === s).length;
  return !all.some((s) => size(s) > size(source));
}
export const expansions = () => sources().filter((s) => !isBase(s));

/** Is a source on in this campaign (the current one unless you name another)? */
export const on = (source, c = activeCampaign()) => !c?.apoBooks || !!c.apoBooks[source] || isBase(source);
export function setBook(source, value) {
  const c = activeCampaign();
  const books = Object.fromEntries(expansions().filter((s) => on(s, c)).map((s) => [s, true]));
  if (value) books[source] = true; else delete books[source];
  updateCampaign(c.id, { apoBooks: books });
}
/** You just pasted something from this source, so this campaign shows it. */
export function added(source) { const c = activeCampaign(); if (c?.apoBooks && !on(source, c)) setBook(source, true); }

/** What this campaign offers. keep: ids that stay in the list, because they are chosen already. */
export function reagents(...keep) {
  const books = new Set(sources().filter((s) => on(s)));
  const stock = state.apoPlay?.stock || {};
  return state.apo.reagents.filter((r) => books.has(r.source) || stock[r.id] > 0 || keep.includes(r.id));
}
export function ailments() {
  const books = new Set(sources().filter((s) => on(s)));
  return state.apo.ailments.filter((a) => books.has(a.source));
}
/** For under a list. '' when nothing is off. */
export function offText() {
  const off = expansions().filter((s) => !on(s)).length;
  return off ? `${off} expansion${off === 1 ? ' is' : 's are'} off in this campaign.` : '';
}
