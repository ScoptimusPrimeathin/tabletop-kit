// =============================================================
// swmonsters.js — Sword World 2.5 monster library (v0.8.2)
// -------------------------------------------------------------
// Monsters come from YOUR books (private file import) or are made
// in the app. No monster data ships with the app.
//
//   Global   : state.sw.monsters = [{ id, name, level, type, src,
//                intellect, perception, disposition, soulscars, language,
//                habitat, rep, weak, weakPoint, init, move, fort, will,
//                main, parts: [{ name, attack, qty, acc, dmg, eva, def, hp, mp }],
//                skills, loot: [[range, item]], note, desc, about, custom, edited }]
//              null = not given (blank for you to fill in).
//              acc/eva/fort/will are Standard Values; +7 = Fixed Value.
//              desc = what it looks like and how it lives. Never hidden,
//              also not before a knowledge check.
//   Campaign : state.swPlay.known = { monsterId: { stats, weak, tried } }
//              weak and tried hold the log session they belong to.
//
// Page numbers in comments are Core Rulebook I.
// =============================================================

import { state, save } from './state.js';
import { uid } from './rng.js';
import { play, rollCheck } from './swordworld.js';
import { shown } from './swbooks.js';
import { asMonster } from './swswarm.js';

export const TYPES = ['Barbarous', 'Animal', 'Plant', 'Undead', 'Construct', 'Magitech', 'Mythical Beast', 'Fairy', 'Daemon', 'Humanoid', 'Other'];
export const INTELLECTS = ['None', 'Animal', 'Low', 'Average', 'High', 'Servant'];
export const DISPOSITIONS = ['Friendly', 'Neutral', 'Hostile', 'Hungry', 'Instructed'];
export const PART_NUMBERS = ['acc', 'dmg', 'eva', 'def', 'hp', 'mp'];
const NUMBERS = ['level', 'soulscars', 'rep', 'weak', 'init', 'fort', 'will'];
const TEXTS = ['name', 'type', 'src', 'intellect', 'perception', 'disposition', 'language', 'habitat', 'weakPoint', 'move', 'main', 'skills', 'note', 'desc'];

/** Fixed Value = Standard Value + 7 (p. 383). */
export const fixed = (n) => (n == null ? null : n + 7);

// ---------- cleaning ----------
const int = (v) => (Number.isInteger(v) ? v : null);
const text = (v) => (typeof v === 'string' ? v : '');

/** Keep only the fields we know, with the right types. null if unusable. */
export function clean(m) {
  if (!m || typeof m !== 'object' || !text(m.name).trim()) return null;
  const out = { id: text(m.id) || uid() };
  for (const k of TEXTS) out[k] = text(m[k]).trim();
  for (const k of NUMBERS) out[k] = int(m[k]);
  if (!TYPES.includes(out.type)) out.type = 'Other';
  out.parts = (Array.isArray(m.parts) ? m.parts : []).filter((p) => p && typeof p === 'object').map((p) => ({
    name: text(p.name).trim(), attack: text(p.attack).trim(), qty: Math.max(1, int(p.qty) || 1),
    ...Object.fromEntries(PART_NUMBERS.map((k) => [k, int(p[k])])),
  }));
  out.loot = (Array.isArray(m.loot) ? m.loot : []).filter((l) => Array.isArray(l) && l.length === 2).map((l) => l.map(String));
  // What a book tells about a boss: [[title, text]].
  const about = (Array.isArray(m.about) ? m.about : []).filter((x) => Array.isArray(x) && x.length === 2).map((x) => x.map(String));
  if (about.length) out.about = about;
  if (m.custom) out.custom = true;
  if (m.edited) out.edited = true;
  return out;
}

// ---------- library ----------
export const monsters = () => state.sw.monsters || [];
/** A monster of the library, or a Combat Event of Daemon's Line in the shape of one. */
export const byId = (id) => monsters().find((m) => m.id === id) || asMonster(id);

/**
 * Add monsters from a file. Same id replaces the old copy, except the
 * ones you changed yourself. Returns { added, kept }.
 */
export function importMonsters(list) {
  const lib = new Map(monsters().map((m) => [m.id, m]));
  let added = 0, kept = 0;
  for (const raw of list) {
    const m = clean(raw);
    if (!m) continue;
    const old = lib.get(m.id);
    if (old?.edited || old?.custom) {
      // Your numbers stay, but a description it never had is added.
      if (!old.custom && !old.desc && m.desc) lib.set(m.id, { ...old, desc: m.desc });
      kept++;
      continue;
    }
    lib.set(m.id, m);
    added++;
  }
  state.sw.monsters = [...lib.values()];
  save('sw');
  return { added, kept };
}

/** Save a monster from the editor (new ones get an id and count as yours). */
export function putMonster(m) {
  const old = m.id && byId(m.id);
  const c = clean({ about: old?.about, ...m, custom: old ? old.custom : true, edited: !!old });
  state.sw.monsters = old ? monsters().map((x) => (x.id === c.id ? c : x)) : [...monsters(), c];
  save('sw');
  return c;
}

export function removeMonster(id) {
  state.sw.monsters = monsters().filter((m) => m.id !== id);
  delete known()[id];
  save('sw', 'swPlay');
}

/** The books that are on, filtered and sorted by level, then name. Blank filters match everything. */
export function search({ q = '', type = '', min = null, max = null, mine = false } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return monsters().filter((m) => {
    if (!shown(m)) return false;
    if (type && m.type !== type) return false;
    if (mine && !m.custom) return false;
    if (min != null && (m.level == null || m.level < min)) return false;
    if (max != null && (m.level == null || m.level > max)) return false;
    const hay = `${m.name} ${m.type} ${m.habitat}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  }).sort((a, b) => (a.level ?? 99) - (b.level ?? 99) || a.name.localeCompare(b.name));
}

// ---------- what every monster of a type shares ----------
// The books print these once for the type and leave them off the single
// monsters, so they are shown beside the monster's own skills. In this
// app's own words. Pages: Core Rulebook I p. 380, II p. 398, Monstrous Lore
// p. 133, 148, 158, 186.
const MADE = (what) => [
  ['Poison and disease', 'Immune to their effects and their damage.'],
  ['Psychic', 'Immune to psychic effects.'],
  ['Healing', `Only Spiritualism and a few special items restore the HP of a ${what}. Divine, Fairy and Nature Magic don't.`],
  ['Can be detected', 'Sense Magic and similar effects find it.'],
];
const SHARED = {
  Undead: { src: 'Core Rulebook I, p. 380; Monstrous Lore, p. 133', list: [
    ['Poison and disease', 'Immune to their effects and their damage.'],
    ['Psychic (Weak)', 'Immune to effects of the psychic (weak) type.'],
    ['Healing', 'Healing from Divine Magic, or from items like the Unicorn\'s Horn, damages it. Magitech, Fairy and Nature Magic do nothing. Spiritualism and a few other effects do heal it.'],
  ] },
  Construct: { src: 'Core Rulebook I, p. 380; Monstrous Lore, p. 148', list: MADE('construct') },
  Magitech: { src: 'Core Rulebook I, p. 380; Monstrous Lore, p. 158', list: MADE('magitech') },
};
const FAIRY = 'Core Rulebook II, p. 398; Monstrous Lore, p. 186';
/** One of the Olden Fairies, which have two types and which a Fairy Tamer doesn't know by heart. */
export const isOlden = (m) => m.type === 'Fairy' && /\bOlden\/Type|is an olden fairy/i.test(m.skills);
function fairy(m) {
  const olden = isOlden(m);
  const dark = /olden fairy[^\n]*of all types/i.test(m.skills) || /Type:[^\n]*\bdark\b[^\n]*\/Magic Power/i.test(m.skills);
  return [
    ['Unseen by Runefolk', 'Runefolk can\'t see fairies.'],
    ['Its type', `${olden ? 'It has more than one type. No' : 'No'} damage and no bad effect of ${olden ? 'any of those types' : 'its own type'} touches it. It casts Fairy Magic of ${olden ? 'each type' : 'that type'} up to its own level, but no basic Fairy Magic.`],
    ...(dark ? [['Psychic', 'Immune, because it is of the dark type.']] : []),
    olden ? ['Monster Knowledge', 'A Fairy Tamer has to roll for it like everyone else.']
      : ['Monster Knowledge', 'A Fairy Tamer identifies it without a roll. Its Weak Point still takes a Sage and a high enough roll.'],
    ['No loot', 'It leaves nothing behind.'],
  ];
}
/** What all monsters of its type share: { list: [[name, text]], src }, or null. */
export const traits = (m) => (m?.type === 'Fairy' ? { list: fairy(m), src: FAIRY } : SHARED[m?.type] || null);

// ---------- Monster Knowledge (p. 108, 382–383) ----------
/** What this campaign has identified. */
export function known() {
  const p = play();
  p.known ??= {};
  return p.known;
}

/** Id of the log's current session: a Weak Point lasts one session. */
export function sessionId() {
  for (let i = state.log.length - 1; i >= 0; i--) if (state.log[i].kind === 'session') return state.log[i].id;
  return 'start';
}

export const statsKnown = (m) => !!m.custom || !!m.swarm || !!play().gmView || !!known()[m.id]?.stats;
export const weakKnown = (m) => !!play().gmView || known()[m.id]?.weak === sessionId();
export const triedNow = (m) => known()[m.id]?.tried === sessionId();

export function reveal(m, { stats = false, weak = false }) {
  const k = known()[m.id] ??= {};
  if (stats) k.stats = true;
  if (weak) k.weak = sessionId();
  save('swPlay');
}

/**
 * Apply a finished check: Reputation reached = stats; Weakness reached
 * = Weak Point too, but only for a character with Sage levels.
 */
export function judgeKnowledge(m, r, sage) {
  const stats = r.auto === 'success' || (r.auto !== 'failure' && m.rep != null && r.value >= m.rep);
  const weak = sage && m.weak != null && stats && (r.auto === 'success' || r.value >= m.weak);
  return { stats, weak };
}

/** Roll Monster Knowledge for a character. */
export function rollKnowledge(c, m, mod = 0, dice = null) {
  const { sv = 0, sage = false } = c.know || {};
  const r = rollCheck(c, { sv, mod, target: m.rep, dice });
  const got = judgeKnowledge(m, r, sage);
  const k = known()[m.id] ??= {};
  k.tried = sessionId();
  reveal(m, got);
  return { ...r, ...got, sv };
}

// ---------- typical numbers for the creator ----------
const median = (list) => {
  const s = list.filter((n) => n != null).sort((a, b) => a - b);
  if (!s.length) return null;
  const mid = s.length >> 1;
  return Math.round(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2);
};

/**
 * The middle value for each number among your books' one-section
 * monsters of this level. This is a starting point, not a book rule.
 * Looks one or two levels either side when there are fewer than five.
 */
export function typical(level) {
  const pool = monsters().filter((m) => !m.custom && m.level != null && m.parts.length === 1 && m.parts[0].qty === 1);
  for (let spread = 0; spread <= 2; spread++) {
    const near = pool.filter((m) => Math.abs(m.level - level) <= spread);
    if (near.length >= 5 || (spread === 2 && near.length)) {
      return {
        count: near.length, spread,
        ...Object.fromEntries(['init', 'fort', 'will', 'rep', 'weak'].map((k) => [k, median(near.map((m) => m[k]))])),
        part: Object.fromEntries(PART_NUMBERS.map((k) => [k, median(near.map((m) => m.parts[0][k]))])),
      };
    }
  }
  return null;
}

// ---------- loot text ("2-9: Nothing", one per line) ----------
export const lootToText = (loot) => loot.map(([r, item]) => `${r}: ${item}`).join('\n');
export function textToLoot(t) {
  return String(t).split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^(always|\d+\s*[-–]\s*\d+|\d+\s*\+?)\s*[:\s]\s*(.+)$/i);
    return m ? [m[1].replace(/\s/g, '').replace('–', '-').replace(/^always$/i, 'Always'), m[2]] : ['', l];
  });
}
