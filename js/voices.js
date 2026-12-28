// =============================================================
// voices.js — who speaks, and what each line of the log looks like
// -------------------------------------------------------------
// A line you type is an entry of kind 'note' (see log.js) with:
//     mode — 'do' | 'say' | 'ask' | 'result' | 'note' | 'story'
//     who  — key of the person: 'npc:<id>', 'pc:<id>' (a Sword World
//            character) or 'cast:<id>' (a name you added)
//     name — that person's name when the line was written, used if the
//            person is deleted later
// Lines without a mode are read from their text (see parse), so older
// notes and typed Lonelog symbols look right too.
//
//   Global   : state.settings.looks = { <kind>: { color, icon } }
//              state.settings.noIcons = { <kind>: true }
//   Campaign : color and icon on an NPC, a Sword World character or a
//              cast member; state.voice = { mode, who, doer, cast: [] }
// Nothing about colors is stored on a line. That's why a new color also
// changes the old lines.
// =============================================================

import { state, save, emit } from './state.js';
import { uid } from './rng.js';
import { gameOn } from './games.js';
import { themeById } from './themes.js';
import { FIRST_NAME } from './swordworld.js';

/** Modes of the text box: [id, name, placeholder]. */
export const MODES = [
  ['do', 'Do', 'Force the door'],
  ['say', 'Say', 'Anyone home?'],
  ['ask', 'Ask', 'Is she alone?'],
  ['story', 'Story', 'Rain hammers the roof.'],
  ['result', 'Result', 'The guards heard me'],
  ['note', 'Note', 'Check this rule later'],
];

/**
 * Kinds of line. The bar beside a line shows its kind, whatever the color:
 * its shape is .k-<id> in app.css.
 *   ink: standard color of the text and the bar · bar: only of the bar
 */
export const KINDS = [
  { id: 'do', icon: '👣', name: 'Do', ink: '#4a90d9', sample: 'Force the door' },
  { id: 'say', icon: '💬', name: 'Say', sample: '“Anyone home?”' },
  { id: 'mythic', icon: '🌀', name: 'Ask and Mythic', bar: 'var(--accent)', sample: 'Is she alone? **No**' },
  { id: 'story', icon: '📖', name: 'Story', sample: 'Rain hammers the roof.' },
  { id: 'result', icon: '💥', name: 'Result', ink: '#d98a2b', sample: 'The guards heard me' },
  { id: 'note', icon: '📝', name: 'Notes to yourself', sample: 'Check this rule later' },
  { id: 'dice', icon: '🎲', name: 'Dice', sample: '2d6+1 → 9' },
  { id: 'table', icon: '📜', name: 'Tables', sample: 'Weather (4): Fog' },
  { id: 'card', icon: '🃏', name: 'Playing cards', sample: 'Drew 7♠' },
  { id: 'tarot', icon: '🔮', name: 'Tarot', sample: 'Tarot · One card' },
  { id: 'npc', icon: '👥', name: 'NPC results', sample: 'Marta: Polite → Happy' },
  { id: 'job', icon: '📌', name: 'Jobs', sample: 'Took a job: Find the ferry bell' },
  { id: 'track', icon: '📊', name: 'Counters and tracking', sample: 'Healed 4, HP 18/20' },
  { id: 'fight', icon: '⚔️', name: 'Fights', sample: 'Round 2: Goblin A falls' },
  { id: 'apo', icon: '🌿', name: 'Apothecaria', sample: 'Set out to the Bog' },
];
const kindById = (id) => KINDS.find((k) => k.id === id);
/** The emoji of a kind of line, or '' when it is switched off. */
export const kindIcon = (id) => (state.settings.noIcons?.[id] ? '' : state.settings.looks?.[id]?.icon || kindById(id)?.icon || '•');
export const kindLook = (id) => ({ ...(state.settings.looks?.[id] || {}) });

export function setKindLook(id, changes) {
  state.settings.looks = { ...state.settings.looks, [id]: { ...kindLook(id), ...changes } };
  save('settings'); emit();
}

// ---------------------------------------------------------------
// People: your characters and the NPCs
// ---------------------------------------------------------------
const ME = 'cast:me'; // used until a campaign has a character of its own

const asPerson = (type, h) => ({ key: `${type}:${h.id}`, type, name: h.name, color: h.color || '', icon: h.icon || '' });
const cast = () => state.voice.cast;

/** Your characters: Sword World ones, then names you added. "Me" if there are none. */
export function players() {
  const sw = gameOn('swordworld') ? (state.swPlay?.pcs || [])
    // The empty character a campaign starts with isn't anyone yet.
    .filter((c) => !c.archived && (c.build || c.weapons?.length || c.checks?.length || c.name !== FIRST_NAME)) : [];
  const own = [...sw.map((c) => asPerson('pc', c)), ...cast().map((c) => asPerson('cast', c))];
  return own.length ? own : [person(ME)];
}

/** NPCs who travel with you: `party` on their card. In Sword World, your Fellows. */
export const companions = () => npcPeople().filter((p) => holder(p.key).party);
/** Everyone on your side: your characters, then who travels with them. */
export const party = () => [...players(), ...companions()];

export const npcPeople = () => state.npcs.filter((n) => !n.archived)
  .sort((a, b) => a.name.localeCompare(b.name)).map((n) => asPerson('npc', n));

/** The stored object behind a key. */
function holder(key) {
  const [type, id] = String(key || '').split(/:(.*)/s);
  const list = { npc: state.npcs, pc: state.swPlay?.pcs || [], cast: cast() }[type];
  return list?.find((x) => x.id === id) || null;
}

export function person(key) {
  const h = holder(key);
  if (h) return asPerson(key.split(':')[0], h);
  return key === ME ? { key: ME, type: 'cast', name: 'Me', color: '', icon: '' } : null;
}

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** The person with this name, for lines typed as Marta: "Hello". */
function named(name) {
  const h = (type, list) => { const x = list.find((y) => same(y.name, name)); return x && `${type}:${x.id}`; };
  return h('cast', cast()) || h('pc', state.swPlay?.pcs || []) || h('npc', state.npcs) || null;
}

/** Change a person's color or emoji ('' = automatic). */
export function setLook(key, changes) {
  let h = holder(key);
  if (!h && key === ME) { h = { id: 'me', name: 'Me' }; cast().push(h); }
  if (!h) return;
  Object.assign(h, changes);
  save({ npc: 'npcs', pc: 'swPlay', cast: 'voice' }[key.split(':')[0]]);
  emit();
}

/** Add a character for a game without sheets. Returns its key. */
export function addCast(name) {
  const c = { id: uid(), name: name.trim() };
  cast().push(c);
  save('voice'); emit();
  return `cast:${c.id}`;
}
export function removeCast(key) {
  state.voice.cast = cast().filter((c) => `cast:${c.id}` !== key);
  save('voice'); emit();
}

// ---------------------------------------------------------------
// What a line is
// ---------------------------------------------------------------
const SELF = /^(me|i|you|pc)$/i;
/** Speech without the quotes around it; the app adds those. */
export const unquote = (s) => { const m = s.trim().match(/^["“”]([^"“”]*)["“”]?$/); return m ? m[1].trim() : s.trim(); };

/** Read a typed line: { kind, text, name, pc, raw }. raw: only the symbol says what it is, so it can't be edited by mode. */
export function parse(title) {
  const t = title.trim();
  let m;
  if (/\n/.test(t)) return { kind: 'story', text: t };
  if ((m = t.match(/^@\s*(?:\(([^)]+)\))?\s*(.+)$/))) return { kind: 'do', text: m[2], name: m[1] };
  if ((m = t.match(/^(N|PC)\s*(?:\(([^),]+)(?:,\s*([^)]*))?\))?:\s*(.+)$/))) {
    return { kind: 'say', text: m[3] ? `[${m[3]}] ${m[4]}` : unquote(m[4]), name: m[2]?.trim() || (m[1] === 'PC' ? 'PC' : ''), pc: m[1] === 'PC' };
  }
  if ((m = t.match(/^([\p{L}\p{N}][\p{L}\p{N} '’.-]{0,39}?)\s*:\s*(["“”].*)$/u))) return { kind: 'say', text: unquote(m[2]), name: m[1], pc: SELF.test(m[1]) };
  if ((m = t.match(/^(->|→)\s*(.+)$/))) return { kind: 'mythic', text: `→ ${m[2]}`, raw: true };
  if ((m = t.match(/^\?\s*(.+)$/))) return { kind: 'mythic', text: m[1] };
  if ((m = t.match(/^(?:=>|⇒)\s*(.+)$/))) return { kind: 'result', text: m[1] };
  if ((m = t.match(/^\(note:\s*(.+)\)$/i))) return { kind: 'note', text: m[1] };
  if (/^d(\([^)]*\))?:/i.test(t)) return { kind: 'dice', text: t, raw: true };
  if (/^(tbl|gen)(\([^)]*\))?:/i.test(t)) return { kind: 'table', text: t, raw: true };
  return { kind: 'story', text: t };
}

/** A log entry as it is shown: { kind, text, who (key or null), name, raw }. */
export function lineOf(e) {
  if (e.kind !== 'note') {
    // A result about an NPC takes that NPC's color.
    const n = e.kind === 'npc' && state.npcs.find((x) => x.name && e.title.replace(/^Talk with /, '').match(/^[^:]+/)?.[0].startsWith(x.name));
    return { kind: e.kind, text: e.title, who: n ? `npc:${n.id}` : null };
  }
  if (e.mode) return { kind: e.mode === 'ask' ? 'mythic' : e.mode, text: e.title, who: e.who || null, name: person(e.who)?.name || e.name || '' };
  const p = parse(e.title);
  if (p.name === undefined) return { ...p, who: null };
  const me = SELF.test(p.name);
  const mine = me ? players() : [];
  const who = me ? (mine.length === 1 ? mine[0].key : null) : named(p.name);
  return { ...p, who, name: person(who)?.name || (me ? 'Me' : p.name || 'Someone') };
}

/** Name and side of a line's speaker, for Lonelog. */
export function voiceOf(e) {
  const p = person(e.who);
  const mine = /^(pc|cast):/.test(e.who || '');
  const name = p?.name || e.name || '';
  // One character: just "PC". Several, or someone who is gone: with the name.
  return { mine, name: mine && (name === 'Me' || (p && players().length === 1)) ? '' : name };
}

// ---------------------------------------------------------------
// Colors and emojis
// ---------------------------------------------------------------
export const SWATCHES = ['#e05561', '#e8823a', '#d9a520', '#8fb339', '#3fa860', '#2fa8a0', '#3f9bdc', '#5b74e0', '#8a63d8', '#b558c9', '#dd5f9c', '#a9745a'];

// Automatic colors are handed out in this order, so that the first few people look different.
const ORDER = [6, 1, 9, 2, 5, 0, 8, 3, 10, 7, 11, 4].map((i) => SWATCHES[i]);
const MY_COLOR = SWATCHES[4];

/** Everyone gets the least used color, and keeps it (`auto`) until you choose one. */
function autoColor(key) {
  const h = holder(key);
  if (!h) return MY_COLOR; // "Me"
  if (!h.auto) {
    const taken = [...state.npcs, ...(state.swPlay?.pcs || []), ...cast()].map((x) => x.color || x.auto);
    const uses = (c) => taken.filter((x) => x === c).length;
    h.auto = ORDER.reduce((best, c) => (uses(c) < uses(best) ? c : best));
    save({ npc: 'npcs', pc: 'swPlay', cast: 'voice' }[key.split(':')[0]]);
  }
  return h.auto;
}
/** Someone without a card: the same color for the same name. */
function nameColor(name) {
  let n = 7;
  for (const c of name.toLowerCase()) n = (n * 31 + c.codePointAt(0)) >>> 0;
  return name === 'Me' ? MY_COLOR : SWATCHES[n % SWATCHES.length];
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (c) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const shades = new Map(); // worked out once per color and theme
/** The chosen color, made lighter or darker only as far as needed to read it. */
export function readable(hex, theme = globalThis.document?.documentElement.dataset.theme || 'dark') {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return 'inherit';
  const known = shades.get(theme + hex);
  if (known) return known;
  const t = themeById(theme) || themeById('dark');
  const paper = rgb(t.paper), to = t.light ? 0 : 255;
  let c = rgb(hex);
  for (let i = 0; i < 20 && contrast(c, paper) < 4.5; i++) c = c.map((v) => Math.round(v + (to - v) * 0.1));
  const out = `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  shades.set(theme + hex, out);
  return out;
}

/** A person's color, chosen or automatic. */
export const personColor = (key, name = '') => { const p = person(key); return p ? p.color || autoColor(key) : nameColor(name); };

/** How to draw a line: { ink, bar, icon }. ink '' = the normal text color. */
export function lookOf(line) {
  const k = kindById(line.kind) || {};
  const own = kindLook(line.kind);
  const speaks = line.kind === 'say' || (line.kind === 'do' && (line.who || line.name));
  const p = person(line.who);
  let color = own.color || k.ink || '';
  if (speaks || (line.kind === 'npc' && p)) color = personColor(line.who, line.name);
  const ink = color ? readable(color) : '';
  const icon = state.settings.noIcons?.[line.kind] ? '' : (line.kind !== 'npc' && p?.icon) || own.icon || k.icon || '•';
  // Results about an NPC keep normal text: only their bar is colored.
  return { ink: line.kind === 'npc' && p ? '' : ink, bar: ink || k.bar || 'var(--muted)', icon };
}
