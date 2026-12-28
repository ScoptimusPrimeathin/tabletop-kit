// =============================================================
// lonelog.js — writes scene lines in Lonelog notation (v0.8.4)
// -------------------------------------------------------------
// Lonelog is a notation for solo play by Roberto Bisceglie,
// CC BY-SA 4.0: https://lonelog.org/docs/en/lonelog.html
//   @ action · ? question · d: roll · tbl: table or card · -> result
//   => consequence · N (Name): "speech" · (note: aside)
// Its rules for Markdown: notation goes in code blocks, narration is
// ordinary text between them. A scene heading is ### S1 *context*.
//
// Everything is worked out from the log entry's own text, so older
// entries convert too.
// =============================================================

const SUITS = { '♠': 's', '♥': 'h', '♦': 'd', '♣': 'c' };
const cardCode = (s) => s.replace(/🃏/g, 'Jkr').replace(/[♠♥♦♣]\uFE0F?/g, (c) => SUITS[c[0]]);
/** Text safe inside a code block, where ** would show as stars. */
const plain = (s) => String(s).replace(/\*\*/g, '').replace(/```/g, "'''").trim();
const indent = (s) => plain(s).replace(/\s*\n\s*/g, '\n  ');

/** Heading: "### S2 *Old mill, night*". */
export function sceneHeading(scene, continued) {
  const place = (scene.place || '').replace(/\*/g, '');
  return `### S${scene.n}${place ? ` *${place}*` : ''}${continued ? ' (continued)' : ''}`;
}

/** A line you typed → { code } when it's notation, { text } when it's narration. */
export function typedLine(line) {
  const l = line.trim().replace(/^→\s*/, '-> ').replace(/^⇒\s*/, '=> ');
  // Marta: "Hello" → N (Marta): "Hello" · Me: "Hi" → PC: "Hi"
  const said = l.match(/^([\p{L}\p{N}][\p{L}\p{N} '’.-]{0,39}?)\s*:\s*["“”](.*)$/u);
  if (said) {
    const speech = plain(`"${said[2]}`.replace(/[“”]/g, '"'));
    return { code: `${/^(me|i|you|pc)$/i.test(said[1]) ? 'PC' : `N (${said[1]})`}: ${speech}` };
  }
  const prefix = l.match(/^(d|tbl|gen)(\([^)]*\))?:/i); // iPad keyboards capitalize the first letter
  if (prefix) return { code: plain(prefix[1].toLowerCase() + l.slice(prefix[1].length)) };
  if (/^(@|\?|->|=>|\([\p{L} ]+:|\[(?!\[)[\p{L}#]+:|(N|PC) ?(\([^)]*\))?:)/u.test(l)) return { code: plain(l) };
  return { text: line.trim() };
}

/**
 * A line typed in a mode → { code } or { text } (see voices.js).
 *   voice: { mine, name } of the speaker
 */
export function modeLine(e, { mine, name }) {
  const t = indent(e.title);
  if (e.mode === 'do') return { code: `@${name ? `(${name})` : ''} ${t}` };
  if (e.mode === 'say') return { code: `${mine ? 'PC' : 'N'}${name ? ` (${name})` : ''}: ${/^\[.*\]|"/.test(t) ? t : `"${t}"`}` };
  if (e.mode === 'ask') return { code: `? ${t}` };
  if (e.mode === 'result') return { code: `=> ${t}` };
  if (e.mode === 'note') return { code: `(note: ${t})` };
  return { text: e.title.trim() };
}

/** "Focus (45): NPC action" → "  Focus -> NPC action"; anything else is just indented. */
const detail = (l) => {
  const m = plain(l).match(/^([^:.!?"]{1,30}?)(?: \([^()]*\))?: (.+)$/);
  return m ? `  ${m[1]} -> ${m[2]}` : `  ${plain(l)}`;
};

/** The main line (or two) for something the app rolled or logged. */
function headline(e) {
  const t = e.title;
  let m;
  if (e.kind === 'dice') {
    // "2d6+1 → 9" and "Attack → 12 (hit)"
    if ((m = t.match(/^([\s\S]+) → (\S+?)(?: \((.+)\))?$/))) return `d: ${plain(m[1])}=${m[2]}${m[3] ? ` -> ${m[3]}` : ''}`;
    if ((m = t.match(/^([\s\S]+) → (.+)$/))) return `d: ${plain(m[1])} -> ${m[2]}`;
    return `d: ${indent(t)}`;
  }
  if (e.kind === 'table') {
    m = t.match(/^(.+?) \(([^()\s]+)\): ([\s\S]*)$/);
    if (!m) return `tbl: ${indent(t)}`;
    const roll = /[♠♥♦♣🃏]/u.test(m[2]) ? ` draw=${cardCode(m[2])}` : e.die && /^\d+$/.test(m[2]) ? ` d${e.die}=${m[2]}` : '';
    return `tbl: ${plain(m[1])}${roll} -> ${indent(m[3])}`;
  }
  if (e.kind === 'card') return t.replace(/^Drew /, '').split(' ').map((c) => `tbl: draw=${cardCode(c)}`).join('\n');
  if (e.kind === 'tarot') return `tbl: ${indent(t)}`;
  if (e.kind === 'track' && (m = t.match(/^Random from (.+?): ([\s\S]+)$/))) return `tbl: ${plain(m[1])} -> ${indent(m[2])}`;
  if (e.kind === 'mythic') {
    if ((m = t.match(/^Scene test: \*\*(.+)\*\*$/))) return `tbl: Scene test -> ${m[1]}`;
    if ((m = t.match(/^([\s\S]*?)\s*\*\*([^*]+)\*\*$/))) return `${m[1] ? `? ${indent(m[1])}\n` : ''}-> ${m[2]}`; // a fate question
    if (t === 'Random event') return 'tbl: Random event';
    if ((m = t.match(/^(Meaning \(.+?\)|.+? roll): ([\s\S]+)$/))) return `tbl: ${plain(m[1])} -> ${indent(m[2])}`;
  }
  if (e.kind === 'npc') {
    if ((m = t.match(/^(.+) → \*\*(.+)\*\*$/))) return `d: ${plain(m[1])} -> ${m[2]}`; // a Let's Talk exchange
    if ((m = t.match(/^(New NPC|Talk with .+?): (.+)$/))) return `tbl: ${plain(m[1])} -> ${plain(m[2])}`;
  }
  if (['npc', 'apo', 'fight', 'job'].includes(e.kind)) return `=> ${indent(t)}`;
  return `(note: ${indent(t)})`; // bookkeeping: chaos, thread progress, counters
}

/**
 * Scene lines as Markdown: notation in ```lonelog blocks, narration
 * between them. storyOf(entry) = the body lines worth keeping;
 * voiceOf(entry) = who speaks.
 */
export function lonelogBody(entries, storyOf, voiceOf) {
  const parts = []; // { code: bool, lines: [] }
  const add = (code, text) => {
    const last = parts.at(-1);
    if (last?.code === code) last.lines.push(text);
    else parts.push({ code, lines: [text] });
  };
  for (const e of entries) {
    if (e.kind === 'note' && e.mode) {
      const { code, text } = modeLine(e, voiceOf(e));
      add(!!code, code || text);
      continue;
    }
    if (e.kind === 'note') {
      for (const l of e.title.split('\n')) {
        if (!l.trim()) continue;
        const { code, text } = typedLine(l);
        add(!!code, code || text);
      }
      continue;
    }
    add(true, headline(e));
    for (const l of storyOf(e).split('\n')) {
      const s = l.replace(/^\s*↳?\s*/, '');
      if (s) add(true, detail(s));
    }
  }
  return parts.map((p) => (p.code ? `\`\`\`lonelog\n${p.lines.join('\n')}\n\`\`\`` : p.lines.join('\n'))).join('\n\n');
}
