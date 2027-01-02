// =============================================================
// search.js — one search over the whole app (v0.8.48)
// -------------------------------------------------------------
// Makes a list of everything you can find and filters it. No screen
// code here (see views/search.js), and nothing is ever saved: the list
// is made again each time the search opens.
//
//   row = { group, icon, name, sub (always shown), text (searched, and
//           shown where it matches), lines (the inside of a table, only
//           searched in the Tables group), find, to: [where, …ids] }
//   `to` has only ids, because a row can belong to another campaign.
//
// What stays out, so that a search never gives something away:
//   • Daemon's Line: places, events, topics and quests you haven't taken.
//     Its monsters and items show up once you met them (see `met`).
//   • the catch of a job while it is sealed, and parts you haven't reached
//   • what a monster can do, until it is identified in this campaign
//   • games, books and place cards that are switched off
// Anything new that is hidden somewhere in the app has to stay hidden here.
// =============================================================

import { state, activeCampaign } from './state.js';
import * as Apo from './apobooks.js';
import { gameOn } from './games.js';
import { sessions, sceneTitle } from './log.js';
import { textOf } from './recall.js';
import { lineOf, kindIcon } from './voices.js';
import { read, GROUPS as ABOUT } from './people.js';
import { attitudeName } from './npcs.js';
import { trackFor } from './mythic.js';
import { visibleTables, textFor } from './tables.js';
import * as P from './places.js';
import { details } from './placemaker.js';
import * as J from './jobs.js';
import { offered, requestOf } from './jobsw.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as BAG from './swbag.js';
import * as Q from './swquest.js';
import * as M from './swmonsters.js';
import * as L from './swlibrary.js';
import * as T from './swline.js';
import { bookOf, shown } from './swbooks.js';

/** Your own story first, the books after it. */
export const GROUPS = [
  ['journal', 'Journal'], ['people', 'People'], ['places', 'Places'], ['chars', 'Characters'], ['quests', 'Quests and lists'], ['rules', 'Rules'], ['tables', 'Tables'],
];

export const fold = L.fold;
export const wordsOf = (q) => fold(q).split(/\s+/).filter(Boolean);
const join = (...parts) => parts.flat().filter(Boolean).join('\n');
const inline = (...parts) => parts.flat().filter(Boolean).join(' · ');
/** What the generator filled in about someone, one line each: "Eyes: green". */
const about = (who, skip = []) => { const v = read(who); return ABOUT.flatMap(([, lines]) => lines).filter(([k]) => v[k] && !skip.includes(k)).map(([k, label]) => `${label}: ${v[k]}`); };

// ---------------------------------------------------------------
// The list
// ---------------------------------------------------------------
/** Everything in the current campaign. shared: also the rules and tables all campaigns use. */
export function collect({ shared = true } = {}) {
  const rows = [];
  const add = (group, icon, name, to, { sub = '', text = '', lines = null } = {}) => { if (name) rows.push({ group, icon, name, sub, text, lines, to }); };
  journal(add);
  people(add);
  if (P.on()) places(add);
  if (gameOn('swordworld')) characters(add);
  quests(add);
  if (shared) rules(add);
  for (const t of visibleTables()) if (shared || t.campaign) add('tables', '📜', t.name, ['table', t.id], { sub: t.folder, lines: () => textFor(t) });
  for (const r of rows) r.find = fold(join(r.name, r.sub, r.text));
  return rows;
}

function journal(add) {
  for (const s of sessions().reverse()) {
    const scenes = new Map(s.entries.filter((e) => e.kind === 'scene' && e.n !== undefined).map((e) => [e.id, sceneTitle(e)]));
    for (const e of [...s.entries].reverse()) {
      const to = ['line', e.id];
      if (e.kind === 'session') add('journal', '📅', e.title, to);
      else if (e.kind === 'scene') add('journal', '🎬', e.title, to, { sub: s.title, text: textOf(e).slice(e.title.length).trim() });
      else {
        const line = lineOf(e);
        const said = line.kind === 'say' ? `“${line.text}”` : line.text;
        add('journal', kindIcon(line.kind), line.name ? `${line.name}: ${said}` : said, to, { sub: inline(s.title, scenes.get(e.scene)), text: e.body });
      }
    }
  }
}

function people(add) {
  for (const n of state.npcs) {
    add('people', n.icon || '👤', n.name, ['npc', n.id], {
      sub: inline(n.role || [n.une.modifier, n.une.noun].filter(Boolean).join(' '), attitudeName(n.attitude), n.archived && 'Archived'),
      text: join(n.notes, about({ type: 'npc', it: n }, ['name', 'job'])),
    });
  }
  for (const f of state.factions) add('people', '🏛️', f.name, ['faction', f.id], { sub: 'Faction', text: f.notes });
  for (const c of state.voice.cast) add('chars', c.icon || '🙂', c.name, ['cast', c.id], { text: join(about({ type: 'cast', it: c })) });
}

/** What the generator made. Not the secret: it would show in the results. */
const made = (p) => { const { rows, parts } = details(p); return [...rows, ...parts.flatMap(([, list]) => list)].map(([label, text]) => `${label}: ${text}`); };
function places(add) {
  for (const p of P.data().list) {
    const outer = P.getPlace(p.in);
    add('places', p.icon || '📍', p.name, ['place', p.id], {
      sub: inline(p.desc, outer && `in ${outer.name}`, p.archived && 'Archived'),
      text: join(p.now, p.notes, made(p), p.rumors.map((r) => `Rumor: ${r.text}${r.state ? ` (${r.state})` : ''}`)),
    });
  }
}

function characters(add) {
  for (const c of SW.party()) {
    const b = c.build;
    if (!b && c.name === SW.FIRST_NAME && !c.weapons.length && !c.checks.length) continue; // nobody yet
    const known = b && B.book();
    add('chars', c.icon || '🧝', c.name, ['pc', c.id], {
      sub: known ? inline(B.raceOf(b)?.name, Object.entries(b.classes).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ')) : 'Character',
      text: join(Object.values(b?.info || {}).filter((v) => typeof v === 'string'), known && about({ type: 'pc', it: c }, ['gender', 'age', 'species']),
        known && b.feats.map((f) => f && B.featById(f.id)?.name), c.weapons.map((w) => w.name), c.checks.map((k) => k.name)),
    });
  }
  if (!B.book()) return;
  for (const r of BAG.listed(BAG.places()).flatMap((t) => t.rows)) {
    const who = [...new Set(r.held.map((h) => BAG.placeName(h.place)))].join(', ');
    add('chars', '🎒', r.name, ['gear', r.held[0].place, r.held[0].g.uid, r.held.length > 1 ? 'many' : ''], { sub: inline(who, r.n > 1 && `×${r.n}`) });
    for (const { place, g } of r.held) for (const x of BAG.gemsIn(place, g)) add('chars', '💎', B.itemOf(x).name, ['gear', place, g.uid, ''], { sub: inline(BAG.placeName(place), `in the ${r.name}`) });
  }
}

function quests(add) {
  const camp = activeCampaign();
  if (camp?.notes) add('quests', '🗒️', 'Campaign notes', ['campaign'], { sub: camp.name, text: camp.notes });
  if (J.on()) {
    for (const j of [...J.running(), ...J.finished()]) {
      const arc = J.arcOf(j);
      add('quests', '📌', j.title, ['job', j.id], {
        sub: inline(j.done ? j.outcome : 'Job', J.clientOf(j).name),
        text: join(j.notes, j.why, j.where, j.offer, j.opened && j.catch, j.parts.filter((p) => p.state).map((p) => join(p.prompt, p.words)), arc?.say === 'yes' && `Behind it: ${J.nameBehind(arc)}`),
      });
    }
    for (const n of J.data().board.filter(offered)) add('quests', '📋', n.title, ['notice', n.id], { sub: inline('On the job board', J.clientOf(n).name), text: join(n.why, n.where, n.offer, requestOf(n)?.details) });
    for (const l of J.openEnds()) add('quests', '🔗', l.text, ['loose'], { sub: 'Loose end' });
  }
  if (gameOn('swordworld')) {
    const q = Q.quest();
    if (q) add('quests', '🗺️', q.title, ['quest'], { sub: 'Scenario you are playing', text: q.notes });
    if (T.active()) for (const x of T.trip()?.quests || []) add('quests', '🗺️', x.n, ['travel'], { sub: 'Quest you took' });
  }
  const list = (id) => state.trackers.lists.find((l) => l.id === id)?.items || [];
  const threads = new Set();
  for (const i of list('mythic-threads')) {
    const name = i.text.trim().toLowerCase();
    if (threads.has(name)) continue; // on the list twice for more weight
    threads.add(name);
    const t = trackFor(i.text);
    add('quests', '🧵', i.text, t ? ['track', t.id] : ['thread', i.id], { sub: inline('Thread', t && `${t.points}/${t.length}`) });
  }
  for (const t of state.mythic.tracks) if (!threads.has(t.thread.trim().toLowerCase())) add('quests', '🧵', t.thread, ['track', t.id], { sub: inline(t.done ? 'Concluded thread' : 'Thread', `${t.points}/${t.length}`) });
  // Someone with a card is already under People.
  for (const i of list('mythic-characters')) if (!state.npcs.some((n) => n.id === i.npcId)) add('people', '👥', i.text, ['thread', i.id], { sub: 'On Mythic\'s Characters list' });
  for (const k of state.mythic.keyed) add('quests', '🔑', k.name, ['keyed', k.id], { sub: 'Keyed scene', text: join(k.trigger, k.event) });
  for (const c of state.trackers.counters) add('quests', '📊', c.name, ['counter', c.id], { sub: `${c.value}${c.max != null ? ` / ${c.max}` : ''}` });
  for (const l of state.trackers.lists.filter((x) => !x.id.startsWith('mythic-'))) {
    add('quests', '📊', l.name, ['list', l.id], { sub: 'List' });
    for (const i of l.items) add('quests', '📊', i.text, ['item', i.id], { sub: l.name });
  }
}

function rules(add) {
  if (gameOn('swordworld')) {
    const met = meeting();
    if (B.book()) {
      for (const c of B.classList()) add('rules', '📚', c.name, ['page', 'class', c.name], { sub: 'Class', text: c.text });
      for (const r of B.raceList()) add('rules', '📚', r.name, ['page', 'race', r.id], { sub: 'Race', text: join(r.text, r.abilities.map((a) => `${a.name}: ${a.text}`)) });
      const section = Object.fromEntries(L.SECTIONS);
      for (const r of L.listed()) {
        if (!met(r)) continue;
        add('rules', '📚', r.name, ['rule', r.sec, r.id], { sub: inline(section[r.sec], [r.cls, r.lvl].filter(Boolean).join(' '), r.group), text: join(r.sum, r.text) });
      }
    }
    for (const m of M.search()) {
      if (!met(m)) continue;
      add('rules', '👹', m.name, ['monster', m.id], {
        sub: inline(`Monster${m.level == null ? '' : `, level ${m.level}`}`, m.type, m.habitat),
        text: join(m.desc, ...(M.statsKnown(m) ? [m.skills, m.note, m.loot.map(([, x]) => x), M.weakKnown(m) && m.weakPoint && `Weak Point: ${m.weakPoint}`] : [])),
      });
    }
  }
  if (gameOn('apothecaria')) {
    for (const a of Apo.ailments()) add('rules', '🌿', a.name, ['ailment', a.id], { sub: inline('Ailment', a.tier, a.tags.map((t) => t.tag).join(', ')), text: join(a.desc, a.extra, a.consequence) });
    for (const r of Apo.reagents()) add('rules', '🌿', r.name, ['reagent', r.id], { sub: inline('Reagent', r.locales.map((l) => l.name).join(', ')), text: join(r.parts.map((p) => `${p.part}: ${p.tags.join(', ')}`), r.desc) });
  }
}

/** Is it safe to name this? Yes for every book but Daemon's Line; for that one only what your campaign has seen. */
function meeting() {
  let story = null;
  return (x) => {
    const src = x.of?.src || x.src;
    if (x.custom || bookOf(src) !== 'line') return true;
    if (!shown({ src })) return false;
    if (M.known()[x.id]) return true;
    story ??= fold(join(state.log.map(textOf), B.book() ? BAG.listed(BAG.places()).flatMap((t) => t.rows.map((r) => r.name)) : []));
    return story.includes(fold(x.name));
  };
}

// ---------------------------------------------------------------
// Looking
// ---------------------------------------------------------------
/**
 * The rows with every word, in any order: { group: [row, …] }. Names that match come
 * first, except in the journal, which stays newest first.
 * group: the one you picked; the inside of tables is only searched there.
 */
export function find(rows, q, group = '') {
  const out = Object.fromEntries(GROUPS.map(([id]) => [id, []]));
  const words = wordsOf(q);
  if (!words.length) return out;
  const all = (text) => words.every((w) => text.includes(w));
  for (const r of rows) {
    if (group === 'tables' && r.lines && r.inside === undefined) { r.text = r.lines(); r.inside = fold(join(r.name, r.sub, r.text)); }
    if (all(group === 'tables' && r.inside ? r.inside : r.find)) out[r.group].push(r);
  }
  for (const [id, list] of Object.entries(out)) {
    if (id === 'journal') continue;
    const rank = new Map(list.map((r) => { const n = fold(r.name); return [r, n === words.join(' ') ? 0 : n.startsWith(words[0]) && all(n) ? 1 : all(n) ? 2 : 3]; }));
    list.sort((a, b) => rank.get(a) - rank.get(b));
  }
  return out;
}

/** The piece of a row's text that shows why it was found, or '' when its name and sub line say it. */
export function snippet(r, words, inside = false) {
  const top = fold(`${r.name} ${r.sub}`);
  const missing = words.filter((w) => !top.includes(w));
  if (!missing.length || !r.text || (r.lines && !inside)) return '';
  const count = (l) => { const f = fold(l); return missing.filter((w) => f.includes(w)).length; };
  const line = r.text.split('\n').reduce((best, l) => { const n = count(l); return n > best.n ? { l, n } : best; }, { l: '', n: 0 }).l.trim();
  const at = Math.min(...marks(line, missing).map(([from]) => from));
  if (line.length <= LONG || !Number.isFinite(at)) return line.slice(0, LONG);
  const from = at < BEFORE ? 0 : line.indexOf(' ', at - BEFORE) + 1 || at;
  const start = from > at ? at : from;
  return `${start ? '…' : ''}${line.slice(start, start + LONG)}${start + LONG < line.length ? '…' : ''}`;
}
const LONG = 160, BEFORE = 50; // letters in a snippet, and how many of them before the word

/** Where the words are in a text, as [from, to] in its own letters (folding can change the length). */
export function marks(text, words) {
  let flat = ''; const at = [];
  let i = 0;
  for (const ch of text) { const f = fold(ch); flat += f; for (let k = 0; k < f.length; k++) at.push([i, i + ch.length]); i += ch.length; }
  const out = [];
  for (const w of words) for (let p = flat.indexOf(w); p >= 0; p = flat.indexOf(w, p + w.length)) out.push([at[p][0], at[p + w.length - 1][1]]);
  out.sort((a, b) => a[0] - b[0]);
  return out.reduce((list, m) => { const last = list.at(-1); if (last && m[0] <= last[1]) last[1] = Math.max(last[1], m[1]); else list.push([...m]); return list; }, []);
}
