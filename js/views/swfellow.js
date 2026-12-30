// =============================================================
// views/swfellow.js — the Fellow sheet on an NPC card
// -------------------------------------------------------------
// The card with the action table, making a Fellow from a character,
// filling in one row, and the details above the table. Rules and data:
// ../swfellow.js. A Guardian Fellow's table can't be changed.
//   ui.fellow (not saved): { id, die } the last roll on a card
// =============================================================

import { state, ui, save, emit } from '../state.js';
import { addTyped } from '../log.js';
import { rollDie } from '../rng.js';
import { getNpc, newNpc, updateNpc } from '../npcs.js';
import * as F from '../swfellow.js';
import * as S from '../swswarm.js';
import * as T from '../swline.js';
import * as X from '../swfight.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import { earned, actions as along } from './swalong.js';
import { esc, sheet, closeSheet, toast, askConfirm } from '../ui.js';

const say = (line) => `“${esc(line)}”`;
const range = (r) => F.ROWS.find((x) => x.r.includes(r)).face;

/** What an action does, in a few words. al: the level a guardian's numbers grow with. */
export function tell(a, al = 0) {
  return [
    S.words(a, al), a.do === 'cover' ? ['takes the attack for a friend', [a.def != null && `Defense ${a.def}`, a.mdef && `magic damage −${a.mdef}`].filter(Boolean).join(', ')].filter(Boolean).join(': ') : '',
    a.lethal ? 'Power Table rolls +1' : '', a.most > 1 ? `up to ${a.most} targets` : a.area && !a.all ? 'an area' : '',
    a.far && a.power != null ? `Range ${a.far}` : '', a.rest ? `rests ${a.rest > 1 ? `${a.rest} turns` : 'the next turn'}` : '',
  ].filter(Boolean).join(' · ');
}

// ---------------------------------------------------------------
// On the NPC card
// ---------------------------------------------------------------
export const newButton = () => (F.on() && B.book() ? '<button data-act="feNew">🤝 New Fellow</button>' : '');

function row(n, x, acts, al, mine) {
  const die = ui.fellow?.id === n.id ? ui.fellow.die : 0;
  const lit = x.dice.includes(die);
  const list = mine ? F.results(x).map((r) => ({ r, a: acts.find((a) => a.r === r) })) : acts.filter((a) => x.r.includes(a.r)).map((a) => ({ r: a.r, a }));
  return `<div class="ss-row ${lit ? 'on' : ''}"><b>${x.face}</b><div>${list.map(({ r, a }) => `<div class="fe-act"><span class="grow">${a ? `<b>${esc(a.n)}</b> <span class="muted small">${esc(tell(a, al))}</span>${a.line ? `<br><span class="small"><i>${say(a.line)}</i></span>` : ''}` : '<span class="muted small">Nothing yet</span>'}</span>
      ${lit && a?.line ? `<button class="icon-btn small" data-act="feSay" data-r="${r}" data-n="${acts.indexOf(a)}" aria-label="Write their line in the log">💬</button>` : ''}
      ${lit && a && mine ? `<button class="icon-btn small" data-act="faDo" data-r="${r}" aria-label="${esc(a.n)}: do it">▶</button>` : ''}
      ${mine ? `<button class="icon-btn small" data-act="feRow" data-r="${r}" aria-label="${a ? 'Change' : 'Fill in'} the action for ${x.face}">${a ? '✎' : '＋'}</button>` : ''}</div>`).join('') || '<span class="muted small">Nothing</span>'}</div></div>`;
}
const table = (n, acts, al, mine) => `${F.ROWS.map((x) => row(n, x, acts, al, mine)).join('')}
  <button class="wide" data-act="feRoll">🎲 Roll 1d${ui.fellow?.id === n.id ? `: <b>${ui.fellow.die}</b>` : ''}</button>`;
const who = (f) => [f.race, f.gender, f.age && `${f.age} years`].filter(Boolean).join(' · ');

/** The Fellow part of an NPC card, or nothing. */
export function card(n) {
  const g = F.guardOf(n);
  if (g) {
    const al = S.partyLevel();
    return `<section class="card" id="fellow"><h3>🌟 Guardian Fellow</h3>
      <p class="small">${[who(g), esc(g.classes || g.about)].filter(Boolean).join('<br>')}<br>Level ${al}, like your party · ${S.maxMp(g, al)} MP</p>
      ${g.intro ? `<p class="small"><i>${say(g.intro)}</i></p>` : ''}
      ${table(n, S.acts(g, al), al, false)}
      <p class="muted small">Only helps inside a Shallow Abyss, while someone wears one of their relics. With two or more characters one Guardian Fellow comes along, with a single one up to two. The book suggests a normal Fellow while you explore (p. 25–26). More about them: Daemon's Line p. ${g.p}.</p>
      ${g.acts.some((a) => a.line) ? '' : '<p class="muted small">Import your newest data file on the Sword World tab to see what they say.</p>'}</section>`;
  }
  if (!F.on() || !B.book() || n.guard) return '';
  const f = n.fellow;
  if (!f) {
    return `<section class="card" id="fellow"><h3>🤝 Fellow sheet</h3><p class="muted small">Gives ${esc(n.name)} a table of actions, so they can help in Sword World.</p>
      <div class="chip-row"><button data-act="feFrom">From a character</button><button data-act="feBlank">Type it in</button></div></section>`;
  }
  const level = B.builtPcs().length ? S.partyLevel() : f.level;
  const bad = [...F.problems(f), ...F.twice(n)];
  return `<section class="card" id="fellow"><div class="row spread"><h3>🤝 Fellow sheet</h3><button class="chip" data-act="feInfo">✎ Details</button></div>
    <p class="small">${[esc(who(f)), esc(f.classes)].filter(Boolean).join('<br>')}${who(f) || f.classes ? '<br>' : ''}Level ${f.level} · ${!f.mp ? 'no MP' : F.mpNow(f) < f.mp ? `<b>${F.mpNow(f)}</b>/${f.mp} MP <button class="chip" data-act="faRest">😴 Rest</button>` : `${f.mp} MP`}${f.languages ? `<br>${esc(f.languages)}` : ''}</p>
    ${f.intro ? `<p class="small"><i>${say(f.intro)}</i></p>` : ''}
    ${table(n, f.acts, 0, true)}
    ${bad.map((x) => `<p class="warn small">${esc(x)}</p>`).join('')}
    ${f.level !== level ? `<p class="muted small">Your party is level ${level}. A Fellow fits best at the same level (p. 195).</p>` : ''}
    ${earned(n)}
    <div class="chip-row">${f.from ? `<button class="chip" data-act="feUpdate">↻ Update from ${esc(f.from.name)}</button>` : ''}<button class="chip" data-act="feDrop">Remove the sheet</button></div>
    <p class="muted small">Fellows can't be hurt, and only do what the die says (p. 196–203).</p></section>`;
}

// ---------------------------------------------------------------
// Pop-ups
// ---------------------------------------------------------------
/** Choose the character. done(person) gets one of F.people(). */
async function pickPerson(done, extra = '') {
  const all = await F.people();
  const here = state.campaigns.active;
  const line = (x, i) => `<button class="mon-row" data-i="${i}"><span class="mon-level">${x.level}</span><span class="grow"><b>${esc(x.name)}</b>${x.camp !== here || x.archived ? `<br><span class="muted small">${[x.camp !== here && esc(x.campName), x.archived && 'archived'].filter(Boolean).join(', ')}</span>` : ''}</span></button>`;
  const el = sheet('Make a Fellow', `<p class="small">From which character? They stay as they are.</p>
    ${all.map(line).join('') || '<p class="muted small">No finished character sheets yet.</p>'}
    <p class="muted small">For someone new, make them under Sword World, Characters first. You can archive them afterwards.</p>${extra}`);
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { closeSheet(); done(all[+b.dataset.i]); } else if (e.target.closest('[data-blank]')) { closeSheet(); done(null); } });
}
/** Put the sheet on a card. n: null = make the card too. */
async function give(n, x) {
  const f = x ? await F.withPc(x, (c) => ({ ...F.blank(), ...F.details(c, x.camp), acts: F.suggest(c) })) : F.blank();
  if (!f) { toast('That character is gone'); return; }
  const at = n || newNpc(x?.name || 'New Fellow');
  if (!n) { state.npcs.push(at); ui.drafts.npcOpen = at.id; }
  updateNpc(at.id, { fellow: f, party: true });
  if (x) { requestAnimationFrame(() => document.getElementById('fellow')?.scrollIntoView({ block: 'start' })); toast('Check the table, and give them something to say'); } else openInfo(at);
}

function openInfo(n) {
  const f = n.fellow;
  const field = (k, l, type = 'text') => `<label>${l}<input type="${type}" ${type === 'number' ? 'inputmode="numeric" min="0"' : ''} data-k="${k}" value="${esc(f[k] ?? '')}"></label>`;
  const tick = (k, l) => `<label class="toggle"><input type="checkbox" data-k="${k}" ${f[k] ? 'checked' : ''}> ${l}</label>`;
  const el = sheet(`${n.name}: details`, `<div class="sw-fields">${field('level', 'Adventurer level', 'number')}${field('mp', 'MP', 'number')}${field('race', 'Race')}${field('gender', 'Gender')}${field('age', 'Age')}</div>
    ${field('classes', 'Classes')}${field('languages', 'Languages')}<label>How they introduce themselves<textarea rows="2" data-k="intro">${esc(f.intro)}</textarea></label>
    ${tick('xp', 'Wants Experience Points')}${tick('pay', 'Wants a reward')}<p class="muted small">Pay is always split as if they took a share (p. 198).</p>
    <button class="wide primary" data-save>Save</button>`);
  el.querySelector('[data-save]').addEventListener('click', () => {
    const v = (k) => el.querySelector(`[data-k="${k}"]`);
    const next = { ...f, level: Math.min(B.MAX_LEVEL, Math.max(1, SW.num(v('level').value, 1))), mp: v('mp').value.trim() === '' ? null : Math.max(0, SW.num(v('mp').value, 0)), xp: v('xp').checked, pay: v('pay').checked };
    for (const k of ['race', 'gender', 'age', 'classes', 'languages', 'intro']) next[k] = v(k).value.trim();
    closeSheet(); updateNpc(n.id, { fellow: next });
  });
}

const KINDS = [['hit', 'Attack'], ['spell', 'Magic with damage'], ['heal', 'Healing'], ['check', 'Check'], ['cover', 'Cover'], ['note', 'Something else']];
/** Which fields a kind of action has. */
const FIELDS = { hit: ['v', 'power', 'x', 'crit', 'mp', 'far'], spell: ['v', 'power', 'x', 'crit', 'mp', 'far'], heal: ['power', 'x', 'mp'], check: ['v'], cover: ['def', 'mdef', 'mp'], fx: ['v', 'mp'], note: ['v', 'mp'] };
const LABELS = { v: 'Value', power: 'Power', x: 'Added to it', crit: 'Critical Value', mp: 'MP', far: 'Range (areas)', def: 'Defense', mdef: 'Less magic damage' };

/** Fill in one row: from what the character can do, or typed in. */
async function openRow(n, r) {
  const f = n.fellow; const was = F.actAt(f, r);
  // Everything is worked out while the character's campaign is open, then only numbers are left.
  const read = (fn) => (f.from ? F.withPc(f.from, fn) : null);
  const known = await read((c) => F.options(c).map((o) => ({ id: o.id, group: o.group, name: o.name, why: o.why, feats: o.feats.map((x) => ({ id: x.id, name: x.name })), techs: o.techs.map((e) => ({ id: e.id, name: e.name })), combo: o.combo?.name, room: o.room })));
  let id = known && was?.src ? was.src.id : was || !known ? '' : null; // '' = typed in, null = not chosen yet
  if (id && !known.some((o) => o.id === id)) id = '';
  let pick = { feats: [], techs: [], combo: false, ...(id ? was.src : {}) };
  let made = was || null; let own = { do: 'hit', ...(was || {}) };
  const el = sheet(`${n.name}: ${range(r)}`, `<p class="muted small">Counts as a roll of ${r} on 2d${[6, 5, 4, 3].includes(r) ? ', the second action of this row (Epic Treasury p. 92)' : ''}.</p>
    ${known ? `<label>Action<select id="fe-pick"><option value="" ${id === '' ? 'selected' : ''}>✎ Type it in</option>${id === null ? '<option value="-" selected>Choose…</option>' : ''}
      ${[...new Set(known.map((o) => o.group))].map((g) => `<optgroup label="${esc(g)}">${known.filter((o) => o.group === g).map((o) => `<option value="${esc(o.id)}" ${o.id === id ? 'selected' : ''} ${o.why ? 'disabled' : ''}>${esc(o.name)}${o.why ? `, ${esc(o.why)}` : ''}</option>`).join('')}</optgroup>`).join('')}</select></label>`
    : f.from ? `<p class="warn small">${esc(f.from.name)} is gone, so this has to be typed in.</p>` : ''}
    <div id="fe-body"></div>
    <label>What they say <span class="muted small">(optional)</span><input type="text" id="fe-line" value="${esc(was?.line || '')}"></label>
    <div class="row spread">${was ? '<button data-clear>Empty this row</button>' : '<span></span>'}<button class="primary" data-save>Save</button></div>`);
  const body = el.querySelector('#fe-body'); const go = el.querySelector('[data-save]');
  const chips = (list, key) => (list.length ? `<div class="chip-row">${list.map((x) => { const on = pick[key].includes(x.id); return `<button class="chip ${on ? 'primary' : ''}" data-${key}="${esc(x.id)}" aria-pressed="${on}">${esc(x.name)}</button>`; }).join('')}</div>` : '');

  const keep = () => { // what was typed so far
    body.querySelectorAll('[data-k]').forEach((x) => { const k = x.dataset.k; own[k] = x.type === 'checkbox' ? x.checked : ['n', 'text', 'do'].includes(k) ? x.value.trim() : x.value.trim() === '' ? undefined : SW.num(x.value, 0); });
  };
  const typed = () => {
    keep();
    const wants = FIELDS[own.do] || [];
    const a = { n: own.n, do: own.do };
    for (const k of wants) if (own[k] !== undefined) a[k] = own[k];
    if (own.text) a.text = own.text;
    if (own.rest) a.rest = +own.rest || 1;
    if (own.do === 'hit' && own.magic) a.magic = true;
    if (own.do === 'heal') delete a.crit;
    return a;
  };
  async function draw() {
    go.disabled = id === null;
    if (id === null) { body.innerHTML = ''; return; }
    if (id === '') {
      const kinds = own.do === 'fx' ? [...KINDS, ['fx', 'Magic with another effect']] : KINDS;
      body.innerHTML = `<label>Name<input type="text" data-k="n" value="${esc(own.n || '')}" placeholder="e.g. Sword attack"></label>
        <label>Kind<select data-k="do">${kinds.map(([k, l]) => `<option value="${k}" ${own.do === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <div class="sw-fields">${FIELDS[own.do].map((k) => `<label>${LABELS[k]}<input type="number" inputmode="${k === 'x' ? 'text' : 'numeric'}" data-k="${k}" value="${esc(own[k] ?? '')}"></label>`).join('')}</div>
        ${own.do === 'hit' ? `<label class="toggle"><input type="checkbox" data-k="magic" ${own.magic ? 'checked' : ''}> Magic damage</label><label class="toggle"><input type="checkbox" data-k="rest" ${own.rest ? 'checked' : ''}> Rests the next turn (Power Strike and the like)</label>` : ''}
        <label>Anything else it does<input type="text" data-k="text" value="${esc(own.text || '')}"></label>
        <p class="muted small">Value is the finished number: the usual bonus plus ${r}. Leave empty what it doesn't have.</p>`;
      return;
    }
    const now = id; const o = known.find((x) => x.id === id);
    const a = await read((c) => F.make(c, F.options(c).find((x) => x.id === now), r, pick));
    if (id !== now) return; // another one was chosen meanwhile
    made = a;
    body.innerHTML = `${o.feats.length ? `<div class="small">Combat feat</div>${chips(o.feats, 'feats')}` : ''}${o.techs.length ? `<div class="small">Techniques, 3 MP each</div>${chips(o.techs, 'techs')}` : ''}
      ${o.combo && !pick.feats.length ? `<div class="chip-row"><button class="chip ${pick.combo ? 'primary' : ''}" data-combo aria-pressed="${!!pick.combo}">${esc(o.combo)}</button></div>` : ''}
      <p class="small"><b>${esc(a.n)}</b><br>${esc(tell(a)) || 'You decide what it does.'}</p>`;
  }
  el.addEventListener('change', (e) => {
    if (e.target.id === 'fe-pick') {
      if (id === '') keep();
      else if (made && e.target.value === '') { const { src, ...a } = made; own = { do: 'hit', ...a }; } // go on from the numbers of the last choice
      e.target.querySelector('[value="-"]')?.remove();
      id = e.target.value; pick = { feats: [], techs: [], combo: false }; draw();
    } else if (e.target.dataset.k === 'do') { keep(); draw(); }
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const o = known?.find((x) => x.id === id);
    if (b.dataset.feats) { const x = b.dataset.feats; pick.feats = pick.feats.includes(x) ? pick.feats.filter((y) => y !== x) : F.fits(o, pick.feats, x) ? [...pick.feats, x] : [x]; pick.combo = false; draw(); }
    if (b.dataset.techs) { const x = b.dataset.techs; pick.techs = pick.techs.includes(x) ? pick.techs.filter((y) => y !== x) : [...pick.techs, x]; draw(); }
    if ('combo' in b.dataset) { pick.combo = !pick.combo; draw(); }
    if ('clear' in b.dataset) store(null);
    if ('save' in b.dataset) {
      const a = id === '' ? typed() : made;
      if (!a?.n) { toast('Give the action a name'); return; }
      const line = el.querySelector('#fe-line').value.trim().replace(/^["“”]+|["“”]+$/g, '');
      const { line: old, ...rest } = a;
      store({ ...rest, ...(line ? { line } : {}) });
    }
  });
  function store(a) { closeSheet(); F.setAct(f, r, a); updateNpc(n.id, { fellow: f }); }
  draw();
}

// ---------------------------------------------------------------
// Taps
// ---------------------------------------------------------------
const current = () => getNpc(ui.drafts.npcOpen);
export const actions = {
  ...along,
  feNew: () => pickPerson((x) => give(null, x), '<button class="wide" data-blank>Type one in instead</button>'),
  feFrom: () => { const n = current(); pickPerson((x) => give(n, x)); },
  feBlank: () => give(current(), null),
  feInfo: () => openInfo(current()),
  feRow: (el) => openRow(current(), +el.dataset.r),
  feRoll: () => { ui.fellow = { id: current().id, die: rollDie(6) }; emit(); },
  feSay: (el) => {
    const n = current(); const g = F.guardOf(n);
    const a = (g ? S.acts(g, S.partyLevel()) : n.fellow.acts)[+el.dataset.n];
    addTyped('say', a.line, `npc:${n.id}`); save('log'); toast('Written in the log');
  },
  feUpdate: async () => {
    const n = current(); const f = structuredClone(n.fellow);
    const lost = await F.withPc(f.from, (c) => F.refresh(f, c));
    if (!lost) { toast(`${f.from.name} is gone, so the numbers stay`); return; }
    updateNpc(n.id, { fellow: f });
    toast(lost.length ? `Updated. No longer possible: ${lost.join(', ')}` : `Updated: level ${f.level}`);
  },
  feDrop: async () => {
    const n = current();
    if (!(await askConfirm(`Remove ${n.name}'s Fellow sheet? The card and everything else on it stays.`, 'Remove'))) return;
    delete n.fellow; updateNpc(n.id, {});
  },
};
/** While setting up a fight: which Fellows come along. */
export function fellowSetup() {
  const list = F.on() ? F.everyone() : []; const f = X.fight();
  if (!list.length) return '';
  const pcs = X.sideOf('pc').map((t) => t.pc); const inIt = X.fellows();
  const double = list.filter((n) => inIt.some((g) => g.npc === n.id) && n.fellow.from?.camp === state.campaigns.active && pcs.includes(n.fellow.from.pc));
  const warn = [
    ...double.map((n) => `${n.name} is made from ${n.fellow.from.name}, who is in this fight already.`),
    inIt.length && T.active() && X.guardians().length && pcs.length > 1 && 'Bring either a normal Fellow or a Guardian Fellow, not both. Only a single character can have both (Daemon’s Line p. 26).',
    T.active() && inIt.length > pcs.length && 'Not more Fellows than characters (Daemon’s Line p. 26).',
  ].filter(Boolean);
  return `<section class="card" id="fe-setup"><h3>Fellows</h3>
    <div class="chip-row">${list.map((n) => { const g = inIt.find((x) => x.npc === n.id); return `<button class="chip ${g ? 'primary' : ''}" data-act="feJoin" data-id="${esc(n.id)}" aria-pressed="${!!g}">${g ? '✓ ' : ''}${esc(n.name)}${g && g.max ? ` · ${g.mp}/${g.max} MP` : ''}</button>`; }).join('')}
    ${inIt.filter((g) => g.mp < g.max).map((g) => `<button class="chip" data-act="feFill" data-id="${esc(g.n)}">${esc(g.n)}: full MP</button>`).join('')}</div>
    ${warn.map((x) => `<p class="warn small">${esc(x)}</p>`).join('')}
    <p class="muted small">Each acts once a round, by the die. Nobody can hurt them.${T.active() ? ' The book suggests them for exploring, and Guardian Fellows inside a Shallow Abyss (p. 26).' : ''}${f.line && X.swarmed() ? ' In a Combat Event a normal Fellow counts as a character (p. 28).' : ''}</p></section>`;
}
/** The taps of the setup, for the fight screen. */
export const fightActions = {
  feJoin: (el) => X.toggleFellow(F.asFighter(getNpc(el.dataset.id))),
  feFill: (el) => X.setGuardMp(el.dataset.id, Infinity),
};
/** Open the card of a guardian. Makes a new one if you deleted it. */
export function openGuard(name) {
  F.syncGuards(name);
  const n = F.guardCard(name); if (!n) return;
  closeSheet();
  Object.assign(ui.drafts, { npcOpen: n.id, npcSub: 'people', npcTalk: false }); ui.tab = 'npcs';
  document.getElementById('main').scrollTop = 0; emit();
}
