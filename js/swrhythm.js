// =============================================================
// swrhythm.js — a Bard's Rhythm in combat (v0.8.85)
// -------------------------------------------------------------
// Three kinds of Rhythm, counted apart: Spellsongs build them up,
// Finales spend them, and silence wears them down (Core Rulebook II
// p. 101-109, instruments p. 230-232). No screen code here.
//
//   Campaign : on the character's sheet, in build.now.field like the
//              other classes' counters (swfield.js), until combat ends
//     rhy     [Uplifting, Calming, Enchanting]
//     song    id of the Spellsong of this turn, until the next turn
//     finale  a Finale was played this turn
//     pet     id of the Spellsong a pet carries on
//     said    what the last performance did, as text
//   build.now.pets   songs pets joined today (3 a day for each pet)
//   build.instrument uid of the instrument that is played ('' = a plain one)
//   gear[].lute      0-2: which kind of Rhythm a Fabled Lute saves
// =============================================================

import * as B from './swbuilder.js';
import * as L from './swlibrary.js';
import { field, change, entries } from './swfield.js';

const SIGN = L.RHYTHM.map(([sign]) => sign);
export const NAMES = L.RHYTHM.map(([, name]) => name);
export const PET_LEVEL = 3;
export const FLUTE = 'akanes-flute'; const LUTE = 'fabled-lute'; const HORN = 'horn-of-the-muse';
const NO_TUNE = -4;
// Instruments that can't play a melody, and weapons that make Rhythm by themselves: [what happened, which kind].
const TUNELESS = ['pallass-maraca', 'percussion-flail', 'cymbal-shield'];
const MAKES = {
  'pallass-maraca': [['hit', 0], ['missed', 1]], 'percussion-flail': [['hit', 0], ['missed', 1]],
  'cymbal-shield': [['you evaded', 0], ['you took physical damage, even 0', 1]], 'string-bow': [['you rolled Accuracy', 2]],
};

/** "⮭4♡2" as [4, 0, 2]. Anything else is nothing. */
export const parse = (text) => SIGN.map((s) => +(new RegExp(`${s}(\\d+)`, 'u').exec(text || '')?.[1] || 0));
const ARROWS = ['↑', '↓', '♡']; // signs an iPad has, also for the log and its export
/** [4, 0, 2] as "↑4 ♡2". */
export const show = (list) => list.map((n, i) => (n ? `${ARROWS[i]}${n}` : '')).filter(Boolean).join(' ');

export const have = (b) => field(b).rhy || [0, 0, 0];
export function add(b, more, times = 1) { const was = have(b); change(b).rhy = was.map((n, i) => Math.max(0, n + more[i] * times)); }

// ---------- instruments ----------
/** Everything this character owns that can be played. */
export const instruments = (b) => b.gear.filter((g) => { const i = B.itemOf(g); return i.instrument || g.id === FLUTE; });
export const played = (b) => instruments(b).find((g) => g.uid === b.instrument) || null;
const plays = (b, id) => played(b)?.id === id;
/** What the instrument takes off the Performance check. */
export const penalty = (b) => (TUNELESS.includes(played(b)?.id) ? NO_TUNE : 0);
/** Rhythm from weapons and shields in use: [{ uid, name, what, kind }]. */
export const made = (b) => b.gear.filter((g) => g.eq && MAKES[g.id]).flatMap((g) => MAKES[g.id].map(([what, kind]) => ({ uid: g.uid, name: B.itemOf(g).name, what, kind })));

// ---------- playing ----------
export const songs = (b) => entries(b, 'Bard');
/** What a Finale costs or a Spellsong needs, with the lute's help. */
export function needs(b, e) {
  const list = parse(e.kind === 'finale' ? e.rhythm : e.cond); const g = played(b);
  return g?.id === LUTE && g.lute != null ? list.map((n, i) => (i === +g.lute ? Math.max(0, n - 1) : n)) : list;
}
export const enough = (b, e) => needs(b, e).every((n, i) => n <= have(b)[i]);
/** Why a Finale can't be played now ('' = it can). A Spellsong always can, but may have no effect. */
export const block = (b, e) => (e.kind === 'finale' && !enough(b, e) ? `Costs ${show(needs(b, e))}` : '');
export const flourish = (b, e) => +e.flourish - (plays(b, FLUTE) ? 1 : 0);
/** The Performance check on the sheet, before the instrument. Null without one. */
export const check = (b) => B.derive(b).checks.find((k) => k.name.startsWith('Performance')) || null;

/**
 * What a Performance check brought. r = { auto, value } from the roll.
 * Returns { text, horn }; horn lists the kinds a Horn of the Muse may add one of.
 */
export function perform(b, e, r) {
  const f = change(b); const failed = r.auto === 'failure';
  let text; let horn = [];
  if (e.kind === 'finale') {
    const cost = needs(b, e);
    add(b, cost, -1);
    f.finale = true;
    text = `${failed ? 'Automatic failure, no effect' : 'Played'}. Spent ${show(cost)}.`;
  } else if (failed) text = 'Automatic failure, no effect and no Rhythm.';
  else {
    // The effect looks at what earlier songs built up, so this comes first.
    const works = enough(b, e) ? '' : ` No effect yet: it needs ${show(needs(b, e))}.`;
    const base = parse(e.base); const extra = parse(e.extra);
    const grand = r.auto === 'success' || r.value >= flourish(b, e);
    add(b, base); if (grand) add(b, extra);
    f.song = e.id;
    if (grand && plays(b, HORN)) horn = [0, 1, 2].filter((i) => base[i] || extra[i]);
    text = `Gained ${show(base)}${grand ? `, and ${show(extra)} for the flourish` : ''}.${works}`;
  }
  f.said = `${e.name}: ${text}`;
  return { text, horn };
}

// ---------- turns and pets ----------
/** Does Rhythm hold at the start of the next turn? */
export const holds = (b) => { const f = field(b); return !!(f.song || f.finale || f.pet); };
/** Your next turn starts. Returns true when Rhythm went down by 1. */
export function nextTurn(b) {
  const fades = !holds(b) && have(b).some(Boolean);
  if (fades) add(b, [1, 1, 1], -1);
  Object.assign(change(b), { song: null, finale: false, said: fades ? 'No song was playing: every kind of Rhythm went down by 1' : '' });
  return fades;
}
/** Can a pet join in the song of this turn? */
export const petCan = (b) => { const f = field(b); const e = f.song && songs(b).find((x) => x.id === f.song); return (b.classes.Bard || 0) >= PET_LEVEL && !f.pet && !!e && !!e.pet && e.pet !== '-'; };
export const petStart = (b) => { const f = change(b); f.pet = f.song; b.now.pets = (b.now.pets || 0) + 1; };
export const petStop = (b) => { change(b).pet = null; };
export const petSong = (b) => songs(b).find((e) => e.id === field(b).pet) || null;
