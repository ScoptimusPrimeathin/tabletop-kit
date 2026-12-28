// =============================================================
// recall.js — looking back in the log (v0.8.28)
// -------------------------------------------------------------
// Search, starred lines, the reading view, "Story so far" and what an
// NPC did and said. Nothing here changes the log.
//   Per campaign : star: true on a log entry
//   Global       : settings.readAsk (oracle answers in the reading view)
// =============================================================

import { state } from './state.js';
import { sessions, sceneById } from './log.js';
import { lineOf } from './voices.js';

const fold = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const isScene = (e) => e.kind === 'scene' && e.n !== undefined;

/** Everything an entry says, in one text. */
export function textOf(e) {
  if (e.kind === 'session') return e.title;
  if (e.kind === 'scene') return [e.title, e.goal, e.next, e.diary].filter(Boolean).join('\n');
  const line = lineOf(e);
  return [line.name, line.text, e.body].filter(Boolean).join('\n');
}

/** [{ entry, session }] for each entry that passes, newest first. */
function collect(test) {
  return sessions().flatMap((s) => s.entries.filter(test).map((entry) => ({ entry, session: s }))).reverse();
}

/** Entries with all of these words, in any order. */
export function search(q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return collect((e) => { const t = fold(textOf(e)); return words.every((w) => t.includes(w)); });
}
export const starred = () => collect((e) => e.star);

// ---------------------------------------------------------------
// Reading view: the story without the dice
// ---------------------------------------------------------------
const STORY = ['do', 'say', 'story', 'result'];
/** The lines worth reading, as [{ entry, line }]. Scene and session headings have no line. */
export function readable(entries, ask = state.settings.readAsk) {
  return entries.flatMap((entry) => {
    if (entry.kind === 'session' || entry.kind === 'scene') return [{ entry }];
    const line = lineOf(entry);
    // Of a fight only how it started and ended.
    return STORY.includes(line.kind) || (entry.kind === 'fight' && entry.mark) || (ask && line.kind === 'mythic') ? [{ entry, line }] : [];
  });
}

// ---------------------------------------------------------------
// Story so far
// ---------------------------------------------------------------
const LAST = 6; // lines from the end of the last session
/**
 * What to remember before you play on, or null when there is nothing yet:
 *   session, scene (its last one), lines (how it ended), next (each scene's Next),
 *   threads (open ones on Mythic's list), stars (of that session)
 * In a session with lines of its own, "last" is the one before it.
 */
export function storySoFar() {
  const all = sessions().filter((s) => s.entries.some((e) => e.kind !== 'session'));
  const now = sessions().at(-1);
  const past = all.filter((s) => s.id !== now?.id);
  const session = past.at(-1) || null;
  const threads = [...new Set((state.trackers.lists.find((l) => l.id === 'mythic-threads')?.items || []).map((i) => i.text))];
  if (!session) return threads.length ? { session, lines: [], next: [], threads, stars: [] } : null;
  const scenes = session.entries.filter(isScene);
  return {
    session, threads,
    scene: scenes.at(-1) || null,
    lines: readable(session.entries, true).filter((x) => x.line).slice(-LAST),
    next: scenes.filter((s) => s.next),
    stars: session.entries.filter((e) => e.star),
  };
}

// ---------------------------------------------------------------
// One person's history
// ---------------------------------------------------------------
/**
 * The scenes someone was in, newest first: [{ scene, session, lines }].
 * scene is null for lines outside a scene. lines: what they said and did,
 * and results about them.
 */
export function historyOf(key) {
  const out = [];
  for (const session of sessions()) {
    const groups = new Map(); // scene id or '' → group
    const group = (scene) => {
      const id = scene?.id || '';
      if (!groups.has(id)) groups.set(id, { scene, session, lines: [] });
      return groups.get(id);
    };
    for (const e of session.entries) {
      if (isScene(e)) { if (e.here?.includes(key)) group(e); continue; }
      if (['session', 'scene'].includes(e.kind)) continue;
      const line = lineOf(e);
      if (line.who === key) group(e.scene ? sceneById(e.scene) : null).lines.push({ entry: e, line });
    }
    out.push(...groups.values());
  }
  return out.reverse();
}
