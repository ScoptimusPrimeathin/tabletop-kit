// =============================================================
// views/swfight.js — the Sword World fight screen (v0.8.29)
// -------------------------------------------------------------
// The Fight tab, or Rolls → Start a fight. Setup, knowledge and initiative, placement,
// the turns, and the end. Rules live in ../swfight.js.
//   ui.sf (not saved): what is being chosen in the current turn
//     { on: token id, act: 'attack' | 'spell' | 'skill' | …, key, pick: [ids],
//       acc, dmg, mp, all, dice, … }
//   ui.sfLast: the last result · ui.sfWrite: the text box is open
// =============================================================

import { state, ui, save, emit } from '../state.js';
import { esc, richText, toast, sheet, closeSheet, askConfirm } from '../ui.js';
import { fightLine } from './looks.js';
import { lootCard } from './swloot.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as M from '../swmonsters.js';
import * as L from '../swlibrary.js';
import * as F from '../swfight.js';
import { descButton, sharedHTML, sharedTitle } from './swmonsters.js';
import { backToJob, fightEnded } from './jobsw.js';
import { fieldCards, fieldNames } from './swfield.js';
import { favorites } from './swfavs.js';
import { renderComposer, actions as composerActions } from './composer.js';
import { fateButton, askFate } from './swfate.js';
import * as Feats from '../swdeclare.js';
import * as U from '../swuse.js';
import * as I from '../swbag.js';
import { askPoints } from './swuse.js';
import * as Y from '../swfairy.js';
import { fairyLine } from './swfairy.js';
import { speechNote } from './swforms.js';
import * as T from '../swline.js';
import * as AR from '../swarena.js';
import { fieldText } from './swarena.js';
import * as COND from '../swcond.js';
import { openCond, condWord } from './swcond.js';
import { companionRow, turnRow, waitNote } from './swmade.js';
import * as PRO from '../swprologue.js';
import * as TAC from '../swtactics.js';
import * as R from '../swrare.js';
import * as UP from '../swupgrade.js';
import { rareCard, rareChip, rareFacts, rareIcon, rareToggle, actions as rareActions } from './swrare.js';
import { planBox, moodChip, moodIcon, openMood } from './swtactics.js';
import { fellowSetup, fightActions } from './swfellow.js';
import { guardSetup, swarmFacts, swarmPanel, guardChips, guardTurn, fleeButton, actions as lineActions } from './swswarm.js';

const { signed, num } = SW;
const LIST = 25; // monsters or spells shown at once
const btn = (act, label, data = '', cls = '') => `<button class="chip ${cls}" data-act="${act}" ${data}>${label}</button>`;
const top = () => { document.getElementById('main').scrollTop = 0; };
const attempt = (fn) => { try { return fn(); } catch (e) { toast(e.message); return null; } };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The way in, on the Rolls screen. */
export function fightCard() {
  const f = F.fight();
  if (f) return `<button class="wide primary sf-enter" data-act="sfOpen">⚔️ Back to the fight${f.step === 'on' ? ` (round ${f.round})` : ''} ›</button>`;
  return M.monsters().length && B.builtPcs().length ? '<button class="wide sf-enter" data-act="sfStart">⚔️ Start a fight</button>' : '';
}

export function render() {
  const f = F.fight();
  if (!f) return idle();
  if (f.step !== 'on') ui.sf = null;
  return { setup, before, place: placement, on: battle, end: ending }[f.step]();
}

/** No fight: start one, or say what is missing. */
function idle() {
  const pcs = B.builtPcs().length, mons = M.monsters().length;
  const need = (id, label) => `<button class="wide" data-act="swTab" data-id="${id}">${label} ›</button>`;
  return `<section class="card"><h3>No fight right now</h3>
    ${pcs && mons ? '<p class="muted small">Choose who fights, then roll for initiative.</p><button class="wide primary" data-act="sfStart">⚔️ Set up a fight</button>'
    : `<p class="small">A fight needs ${[!pcs && 'a character with a finished sheet', !mons && 'monsters in your library'].filter(Boolean).join(' and ')}.</p>${pcs ? '' : need('sheet', '📜 Characters')}${mons ? '' : need('monsters', '👹 Monsters')}`}</section>`;
}

const steps = (n) => `<p class="muted small sf-steps">${['Who fights', F.swarmed() ? 'Initiative' : 'Knowledge and initiative', ...(F.swarmed() ? [] : ['Placement'])].map((s, i) => (i === n ? `<b>${s}</b>` : s)).join(' › ')}</p>`;
const nav = (back, next, label, off = false) => `<div class="row spread">${back ? `<button data-act="sfStep" data-id="${back}">‹ Back</button>` : btn('sfCancel', 'Cancel')}
  <button class="primary" data-act="${next}" ${off ? 'disabled' : ''}>${label} ›</button></div>`;

// ---------------------------------------------------------------
// Setup
// ---------------------------------------------------------------
function setup() {
  const inIt = F.sideOf('pc'); const foes = F.groups();
  const q = ui.drafts.sfQ || '';
  const level = (key, label) => `<label>${label}<input type="number" inputmode="numeric" min="1" data-draft="${key}" data-rerender value="${esc(ui.drafts[key] || '')}"></label>`;
  const found = M.search({ q, min: ui.drafts.sfMin ? num(ui.drafts.sfMin, null) : null, max: ui.drafts.sfMax ? num(ui.drafts.sfMax, null) : null });
  const count = F.sideOf('foe').length;
  const event = F.swarmed() && M.byId(foes[0].mon);
  return `${steps(0)}
  <section class="card"><h3>Your side</h3>
    <div class="chip-row">${B.builtPcs().map((c) => { const on = inIt.some((t) => t.pc === c.id); return btn('sfPc', `${on ? '✓ ' : ''}${esc(c.name)}`, `data-id="${esc(c.id)}" aria-pressed="${on}"`, on ? 'primary' : ''); }).join('')}</div>
    <p class="muted small">Characters with a finished sheet. HP and MP are the ones on the sheet.</p>${companionRow(inIt.map(F.pcOf).filter(Boolean))}${inIt.some((t) => t.ally != null) ? `<p class="small">With you: ${inIt.filter((t) => t.ally != null).map((t) => `<b>${esc(t.name)}</b> ${t.hp}/${t.maxHp} HP`).join(', ')}</p>` : ''}${bagRow(inIt.filter((t) => t.pc))}</section>
  ${fellowSetup()}${guardSetup()}
  ${event ? `<section class="card"><h3>${esc(event.name)} <span class="muted small">Combat Event, level ${event.level}</span></h3>${swarmFacts(event)}</section>` : `<section class="card"><h3>Enemies <span class="muted small">${count} of ${F.MAX_SIDE}</span></h3>
    ${foes.map((g) => { const m = M.byId(g.mon); const s = g.tokens.reduce((n, t) => n + t.shards, 0); return `<div class="sf-foe"><span><b>${esc(g.tokens[0].name.split(':')[0])}</b> <span class="muted small">level ${m?.level ?? '—'}${g.tokens.length > 1 ? ` · ${g.tokens.length} sections` : ''}</span> ${moodChip(g)} ${rareChip(g)} ${descButton(m)}</span>
      <span class="sf-step"><span class="muted small">Shards</span>${step('sfShard', s, `data-id="${g.id}"`)}<button class="icon-btn" data-act="sfDrop" data-id="${g.id}" aria-label="Remove">✕</button></span></div>`; }).join('') || '<p class="muted small">Tap a monster below to add it. Tap it again for another one.</p>'}
    <label class="toggle small"><input type="checkbox" data-act="tacticsSwitch" ${TAC.on() ? 'checked' : ''}> <span>Enemies act by personality <span class="muted">(this campaign, a house rule)</span></span></label>
    ${rareToggle()}
    <div class="row"><input type="search" placeholder="Search monsters" aria-label="Search monsters" data-draft="sfQ" data-live value="${esc(q)}"></div>
    <div class="sw-fields">${level('sfMin', 'Level from')}${level('sfMax', 'Level to')}</div>
    <div class="sf-list">${found.slice(0, LIST).map((m) => `<button class="mon-row" data-act="sfAdd" data-id="${esc(m.id)}" ${count + F.tokensFor(m) > F.MAX_SIDE ? 'disabled' : ''}><span class="mon-level">${m.level ?? '—'}</span><span class="grow"><b>${esc(m.name)}</b>${F.tokensFor(m) > 1 ? ` <span class="muted small">${F.tokensFor(m)} sections</span>` : ''}</span><span class="muted">＋</span></button>`).join('') || '<p class="muted small">Nothing matches.</p>'}</div>
    ${found.length > LIST ? `<p class="muted small">${found.length - LIST} more. Search or set a level.</p>` : ''}
    <p class="muted small">Up to ${F.MAX_SIDE} on a side. Each section of a big monster counts as one.</p></section>`}
  ${nav('', 'sfToBefore', 'Next', !inIt.some((t) => t.pc) || !foes.length)}`;
}
/** Who has the party bag, when that can matter. */
const bagRow = (list) => (I.isOn() && I.bag().gear.length && list.length > 1 && !I.forAll() ? `<div class="small">Who carries the party bag?</div>
    <div class="chip-row">${list.map((t) => { const on = F.carrier() === t; return btn('sfCarrier', `${on ? '🎒 ' : ''}${esc(t.name)}`, `data-id="${esc(t.pc)}" aria-pressed="${on}"`, on ? 'primary' : ''); }).join('')}</div>` : '');
const step = (act, n, data = '', min = 0) => `<button class="round" data-act="${act}" data-d="-1" ${data} aria-label="Less" ${n <= min ? 'disabled' : ''}>−</button><b class="sf-n">${n}</b><button class="round" data-act="${act}" data-d="1" ${data} aria-label="More">＋</button>`;

// ---------------------------------------------------------------
// Knowledge and initiative
// ---------------------------------------------------------------
function before() {
  const f = F.fight();
  const target = F.foeInitiative();
  const pcs = F.alive('pc').filter((t) => t.pc);
  return `${steps(1)}
  ${rareCard()}
  ${F.swarmed() ? '<section class="card"><p class="small">A Combat Event needs no Monster Knowledge check and no placement: everyone is in the same place (p. 22).</p></section>' : `<section class="card"><h3>Monster Knowledge</h3>
    ${F.kinds().map((m) => { const k = M.known()[m.id]; const weak = k?.weak === M.sessionId(); return `<div class="sf-know"><div class="row spread"><b>${esc(m.name)}</b><span class="small ${weak ? 'sf-good' : 'muted'}">${weak ? `Weak Point: ${esc(m.weakPoint || 'none')}` : M.statsKnown(m) ? 'identified, Weak Point not found' : 'not identified'}</span></div>
      <div class="chip-row">${weak ? '' : pcs.map((t) => { const c = F.pcOf(t); const did = f.asked?.includes(`${t.id}:${m.id}`); return btn('sfKnow', `🎲 ${esc(t.name)} ${signed(c.know?.sv || 0)}`, `data-id="${t.id}" data-mon="${esc(m.id)}" ${did ? 'disabled' : ''}`); }).join('') + btn('sfReveal', 'I know it', `data-mon="${esc(m.id)}"`)}${descButton(m)}</div></div>`; }).join('')}
    <label class="toggle"><input type="checkbox" data-act="sfHide" ${state.settings.swHideStats ? 'checked' : ''}> The book's rule: hide all numbers of a monster you haven't identified</label>
    <p class="muted small">Off is a house rule: a failed check only hides the Weak Point. This setting is for all campaigns.</p></section>`}
  <section class="card"><h3>Initiative <span class="muted small">enemies ${target ?? 'have no number'}</span></h3>
    <div class="chip-row">${pcs.map((t) => `<span class="muted small">${esc(t.name)} ${signed(F.initiativeOf(F.pcOf(t)))}</span>`).join('')}</div>
    <button class="wide ${f.init ? '' : 'primary'}" data-act="sfInit" ${f.init ? 'disabled' : ''}>🎲 Roll initiative</button>
    ${f.init ? `<p class="small">${esc(f.init)}</p>` : ''}
    ${fateButton(F.fates().length, 'sfFate')}
    <div class="segmented">${[['pc', 'We go first'], ['foe', 'They go first']].map(([id, l]) => `<button class="${f.first === id ? 'on' : ''}" data-act="sfFirst" data-id="${id}" aria-pressed="${f.first === id}">${l}</button>`).join('')}</div>
    <p class="muted small">You can also just choose, for example after a surprise attack.</p></section>
  ${F.swarmed() ? nav('setup', 'sfBegin', 'Fight!', !f.first) : nav('setup', 'sfToPlace', 'Next', !f.first)}`;
}

function placement() {
  const f = F.fight();
  const row = (t, n = '') => `<div class="sf-foe"><b>${esc(n || t.name)}</b><span class="segmented sf-two">${[['front', 'Front'], [t.side, 'Rear']].map(([a, l]) => `<button class="${t.area === a ? 'on' : ''}" data-act="sfPlace" data-id="${t.id}" data-area="${a}" aria-pressed="${t.area === a}">${l}</button>`).join('')}</span></div>`;
  const problem = F.placeProblem();
  const block = { pc: `<h3>Your side</h3>${F.sideOf('pc').map((t) => row(t)).join('')}`, foe: `<h3>Enemies</h3>${F.groups().map((g) => row(g.tokens[0], g.tokens[0].name.split(':')[0])).join('')}` };
  const order = f.first === 'pc' ? ['pc', 'foe'] : ['foe', 'pc'];
  return `${steps(2)}<section class="card"><p class="small">${f.first === 'pc' ? 'You go first, so you place first.' : 'The enemies go first, so they are placed first.'}</p>
    ${order.map((s) => block[s]).join('')}
    ${problem ? `<p class="warn small">${problem}.</p>` : ''}</section>
  ${nav('before', 'sfBegin', 'Fight!')}`;
}

// ---------------------------------------------------------------
// The fight
// ---------------------------------------------------------------
const bar = (n, max, cls = '') => `<span class="swp-bar ${cls}"><span style="width:${Math.max(0, Math.min(100, max ? 100 * n / max : 0))}%"></span></span>`;
const ICON = { pc: '🛡️', foe: '👹' };
const faceOf = (t) => (t.pc ? F.pcOf(t)?.icon || ICON.pc : t.fam ? '🐈' : t.made ? (F.monOf(t)?.type === 'Undead' ? '💀' : '🗿') : ICON[t.side]);
const left = (n) => (n == null ? '∞' : n);

function tokenBox(t) {
  const f = F.fight();
  const v = F.vit(t);
  const see = F.seen(t);
  const down = F.down(t);
  const cls = [t.side, f.turn === t.id ? 'now' : '', f.side === t.side && !down && !t.acted ? 'ready' : '', t.acted ? 'done' : '', down ? 'down' : '', t.rare?.tier || ''].join(' ');
  return `<button class="sf-token ${cls}" data-act="sfToken" data-id="${t.id}">
    <span class="sf-name"><span class="ico">${down ? (t.fled ? '🏃' : t.pc && !v.dead ? '💤' : '☠️') : esc(faceOf(t))}</span> ${rareIcon(t)}${down ? '' : moodIcon(t)}${esc(t.name)}</span>
    ${see ? `<span class="sf-hp">${v.hp == null ? `${t.taken || 0} taken` : `${v.hp}/${v.maxHp}`}${v.mp == null || !v.maxMp ? '' : ` · ${v.mp} MP`}</span>${v.hp == null ? '' : bar(v.hp, v.maxHp)}` : `<span class="sf-hp">${down ? '' : 'HP ?'}</span>`}
    ${t.fx.length ? `<span class="sf-fx">${t.fx.map((x) => `<span>${condWord(x) || `⏳ ${esc(x.name)} ${left(x.left)}`}</span>`).join('')}</span>` : ''}</button>`;
}

function field() {
  const { tokens } = F.fight();
  const here = (a) => tokens.filter((t) => t.area === a && !(t.fled && !t.pc));
  return `<div class="sf-field">${['foe', 'front', 'pc'].map((a) => { const list = here(a).sort((x, y) => (x.side === y.side ? 0 : x.side === 'foe' ? -1 : 1)); return `<div class="sf-area sf-${a}"><span class="sf-label">${F.AREAS[a]}</span>${list.length ? `<div class="sf-tokens">${list.map(tokenBox).join('')}</div>` : '<span class="muted small">empty</span>'}</div>`; }).join('')}</div>`;
}

function reminders() {
  const all = F.activeFx();
  return all.length ? `<section class="sf-active" aria-label="Active now"><b>⏳ Active now</b>${all.map((x) => `<span class="${x.left === 1 ? 'soon' : ''}"><b>${esc(x.name)}</b> on ${esc(x.on.join(', '))} · ${x.left == null ? 'whole fight' : plural(x.left, 'round')}</span>`).join('')}</section>` : '';
}

/** Whom the Prologue makes you protect. */
function countLine(f) {
  const c = f.count;
  if (!c) return '';
  return `<section class="sf-active" aria-label="${esc(c.many)}"><b>🛡️ ${esc(c.many)} still standing (p. ${c.p})</b>${c.left.map((n) => `<span>${n}</span>`).join('') || '<span>none</span>'}
    <span class="sf-count small">${c.lost ? esc(c.fell) : c.last ? `Last round: ${c.last.die} + ${c.last.total - c.last.die} = ${c.last.total}, ${c.last.hit ? `${esc(c.one)} ${c.last.hit} fell` : 'nobody fell'}` : 'The app rolls at the end of each round.'}</span></section>`;
}

/** The event and the battlefield of a match in the Arena, with the rules to keep in mind. */
function arenaLine(f) {
  const e = f.arena && AR.data()?.events.find((x) => x.r === f.arena.ev); const b = f.arena && AR.data()?.fields.find((x) => x.id === f.arena.field);
  const { ally } = AR.changes(); const { water, fever, aim } = f.arena || {};
  const now = [water && `🌊 ${water.full ? 'Water in the front line' : 'No water'}, the drain is ${water.open ? 'open' : 'closed'}`].filter(Boolean);
  const extra = `${now.map((x) => `<p class="small">${x}</p>`).join('')}${fever != null ? `<div class="row spread"><span class="small">📣 Excitement Points<br><span class="muted">Add 1 for each School Secret used for the first time</span></span><span class="sf-step">${btn('arCheer', '−', 'data-d="-1" aria-label="Less"')}<b class="sf-n">${fever}</b>${btn('arCheer', '＋', 'data-d="1" aria-label="More"')}</span></div>` : ''}
    ${ally && F.alive('foe').length > 1 ? `<div class="small">${esc(ally)} attacks at the end of your side's turn. Whom?</div><div class="chip-row">${[['', 'Least HP'], ...F.alive('foe').map((t) => [t.id, esc(t.name)])].map(([id, l]) => { const on = (F.alive('foe').some((t) => t.id === aim) ? aim : '') === id; return btn('arAim', l, `data-id="${id}" aria-pressed="${on}"`, on ? 'primary' : ''); }).join('')}</div>` : ally ? `<p class="small">${esc(ally)} attacks at the end of your side's turn.</p>` : ''}`;
  return e ? `${extra.trim()}<details class="help sf-arena"><summary>🏟️ ${esc(AR.changes().name || e.name)} · ${esc(b.name)}</summary><p class="small">${esc(e.effect || e.text)}</p>${fieldText(b)}</details>` : '';
}

function lastResult() {
  const r = ui.sfLast;
  if (!r || r.fight !== F.fight().id) return '';
  return `<section class="card sf-result" aria-live="polite"><b>${esc(r.who)}: ${esc(r.name)}</b>${r.lines.map((l, i) => fightLine(l, r.more?.[i], `last:${i}`)).join('')}${fateButton(F.fates().length, 'sfFate')}</section>`;
}

/** On a wide screen the log and its text box are beside the fight already. */
const beside = () => matchMedia('(min-width: 900px)').matches;

function battle() {
  const f = F.fight();
  const won = F.winner();
  const turn = F.byId(f.turn);
  const acting = turn && (!turn.pc || F.pcOf(turn)?.build) ? turn : null; // the character may be deleted by now
  return `<div class="sf-head side-${f.side}"><span><b>Round ${f.round}</b> · ${f.side === 'pc' ? 'Your side' : 'Enemies'}</span>
      <span class="row"><button class="chip" data-act="sfUndo" ${F.canUndo() ? '' : 'disabled'}>↶ Undo</button>${beside() ? '' : `<button class="chip ${ui.sfWrite ? 'primary' : ''}" data-act="sfWrite" aria-label="Write in the log" aria-pressed="${!!ui.sfWrite}">💬</button>`}<button class="chip" data-act="sfMenu" aria-label="More">⋯</button></span></div>
  ${reminders()}${countLine(f)}${arenaLine(f)}
  <div class="sf-grid"><div>${field()}</div>
  <div id="sf-panel">${won && !f.guards?.some((g) => g.die) ? `<section class="card"><b>${f.away ? 'You got away.' : won === 'pc' ? 'Every enemy is down.' : 'Your side is down.'}</b><button class="wide primary" data-act="sfEnd">Finish the fight ›</button></section>` : ''}
    ${ui.sfWrite && !beside() ? `<section class="card">${renderComposer()}<p class="muted small">This goes into the log right here, between the turns.</p></section>` : ''}
    ${lastResult()}${acting ? (F.isSwarm(acting) ? swarmPanel(acting) : turnPanel(acting)) : won ? '' : guardTurn() || nextPanel()}</div></div>`;
}

function nextPanel() {
  const f = F.fight();
  const list = F.waiting();
  return `<section class="card"><h3>${f.side === 'pc' ? 'Who acts next?' : 'Which enemy acts next?'}</h3>
    <div class="chip-row">${list.map((t, i) => btn('sfTurn', `${esc(faceOf(t))} ${esc(t.name)}`, `data-id="${t.id}"`, `sf-big ${i ? '' : 'primary'}`)).join('')}${guardChips()}${list.length || F.guardsLeft().length ? '' : '<span class="muted">Nobody is left to act.</span>'}</div>
    ${waitNote()}${fleeButton()}
    <button class="wide" data-act="sfPass">${f.side === 'pc' ? 'End our side' : 'End the enemy side'}</button></section>`;
}

// ---------- one turn ----------
/** What is being chosen, fresh for each turn. */
function pickState(t) {
  if (ui.sf?.on !== t.id) ui.sf = { on: t.id, act: '', pick: [], acc: 0, dmg: 0 };
  return ui.sf;
}
const stepper = (key, label, value) => `<span class="sf-step"><span class="muted small">${label}</span><button class="round" data-act="sfNum" data-k="${key}" data-d="-1" aria-label="${label} less">−</button><b class="sf-n">${['mp', 'stoneMp'].includes(key) ? value : signed(value)}</b><button class="round" data-act="sfNum" data-k="${key}" data-d="1" aria-label="${label} more">＋</button></span>`;
const fxLine = (t) => t.fx.map((x) => `<p class="sf-note">⏳ <b>${esc(t.name)}: ${esc(x.name)}</b>${x.text ? `, ${esc(x.text)}` : ''} <span class="muted">(${x.left == null ? 'whole fight' : plural(x.left, 'round')}${Object.entries(x.mod || {}).map(([k, n]) => `, ${F.MOD_NAMES[k]} ${signed(n)}, counted`).join('')})</span></p>`).join('');

const weapons = (t) => F.pcOf(t).weapons;
/** Range of a weapon: from the sheet; one you typed yourself is taken as melee. */
function weaponReach(c, w) {
  const a = B.derive(c.build).attacks.find((x) => `s-${x.key}` === w.id);
  if (a?.range) return F.reach(a.range);
  const use = a && B.book().weaponCats.find((x) => x.name === a.mode.cat)?.use;
  return { n: use && use !== 'melee' ? 1 : w.power == null ? 1 : 0, form: '' };
}
const bullets = (c) => L.listed().filter((r) => r.sec === 'spells' && /bullet/i.test(r.of.tar || '') && r.of.rolls && L.caster(c.build, r.of)).map((r) => r.of);
const spellById = (id) => L.rows().find((r) => r.sec === 'spells' && r.id === id)?.of;
function spellsOf(c) {
  const d = B.derive(c.build);
  const all = d.magic.flatMap((m) => { const god = m.cls === 'Priest' ? L.godOf(c.build) : ''; return L.search({ sec: 'spells', cls: m.cls, can: (e) => !L.castBlock(c.build, e), ...(m.cls === Y.CLS ? {} : { max: m.level }), ...(god ? { group: L.MINE, god } : {}) }); })
    .map((r) => r.of).filter((e) => !/bullet/i.test(e.tar || ''));
  const fav = new Set(favorites(c).filter((x) => x.spell).map((x) => x.spell.id));
  return all.map((e) => ({ e, fav: fav.has(e.id) })).sort((a, b) => b.fav - a.fav);
}

/** Everything about the chosen action: { name, r (reach), max, area, mp, act, feats … }, or null. */
function chosen(t, s) {
  const x = plain(t, s);
  if (!x || !t.pc || x.heals) return x;
  x.feats = x.w ? F.attackFeats(t, x.w, x.r.n === 0) : F.spellFeats(t, x.e, !!x.area);
  x.chosen = (s.feats || []).filter((id) => x.feats.some((f) => f.id === id) && !(Feats.FEATS[id].crowd && F.crowded(t)));
  const f = x.sum = F.featsFor(t, x.chosen);
  if (x.w && f.targets > 1) Object.assign(x, { max: f.targets, multi: true });
  if (x.e) {
    if (f.alone) Object.assign(x, { area: false, max: 1, many: true });
    if (f.many) x.multi = true;
    if (f.far) x.r = { ...x.r, n: x.r.n + 1 };
  }
  return x;
}
/** The MP it takes now, unless you set them yourself. */
function mpFor(s, x, n) {
  if (s.mp != null) return s.mp;
  const all = (x.mp || 0) * (x.many ? Math.max(1, n) : 1) * (x.sum?.mp || 1);
  return x.sum?.half ? Math.ceil(all / 2) : all;
}
function plain(t, s) {
  if (s.act === 'attack' && t.pc) {
    const c = F.pcOf(t); const w = weapons(t).find((x) => x.id === s.key);
    if (!w) return null;
    const list = w.power == null ? bullets(c) : [];
    const bullet = list.find((e) => e.id === s.bullet) || list[0] || null;
    const power = w.power ?? bullet?.rolls[0].power ?? w.lastPower;
    return { name: w.name, w, r: weaponReach(c, w), max: 1, bullet, list, power, mp: bullet ? L.mpCost(bullet) || 0 : 0, magic: w.magic, heals: bullet && F.heals(bullet, bullet.rolls[0]), type: bullet?.type || w.type || '' };
  }
  if (s.act === 'attack') { const p = F.partOf(t) || {}; return { name: p.attack || 'Attack', r: { n: farOf(t, s) }, max: 1, act: { name: p.attack || 'Attack', does: 'attack', sv: p.acc ?? 0, kind: 'eva', damage: p.dmg == null ? '2d' : `2d${p.dmg ? signed(p.dmg) : ''}` } }; }
  if (s.act === 'spell' && t.pc) { const e = spellById(s.key); return e && !L.castBlock(F.pcOf(t).build, e) ? { name: e.name, e, r: F.reach(e.range), ...F.spread(e), mp: L.mpCost(e), magic: !e.table, type: e.type || '' } : null; }
  if (s.act === 'spell') { const x = F.foeSpells(F.skillsOf(t)[s.skill].magic).find((y) => y.e.id === s.key); return x ? { name: x.e.name, e: x.e, act: x.act, r: F.reach(x.act.range), ...F.spread(x.e), mp: x.act.mp } : null; }
  if (s.act === 'item') { const { g, use } = F.itemAt(t, s.key) || {}; return use ? { name: use.item.name, g, use, r: { n: 0 }, max: 1, heals: true } : null; }
  if (s.act === 'skill' && s.form) return { name: s.form.name, r: F.reach(s.form.range), max: s.form.area ? 99 : 1, area: !!s.form.area, act: s.form, mp: num(s.form.mp) };
  return null;
}

/** How far the enemy's attack goes now: chosen, or what fits where it stands. */
function farOf(t, s) {
  if (s.far != null) return s.far;
  const { far, only } = F.attackReach(t);
  return only || t.area !== 'front' ? far : 0;
}
/** Melee and range only show as a choice when the library gives the attack a range. By hand is always possible. */
function farChoice(t, s) {
  const { far, only } = F.attackReach(t);
  const now = farOf(t, s);
  const all = s.anyFar || (now && now !== far) || (!now && only);
  const list = [[0, 'Melee'], [1, 'Range 1'], [2, 'Range 2']].filter(([n]) => all || n === far || (n === 0 && !only));
  if (list.length === 1 && !far) return btn('sfAnyFar', 'Melee · change', 'aria-label="Melee. Change how far it goes"', 'ghost small');
  return `<div class="chip-row">${list.map(([n, l]) => btn('sfFar', l, `data-id="${n}" aria-pressed="${now === n}"`, now === n ? 'primary' : '')).join('')}${all ? '' : btn('sfAnyFar', 'Other range', '', 'ghost small')}</div>`;
}

const several = (s, x) => x.multi || (x.many && s.multi);

function turnPanel(t) {
  const s = pickState(t);
  const tab = (id, label) => btn('sfAct', label, `data-id="${id}" aria-pressed="${s.act === id}"`, s.act === id ? 'primary' : '');
  const c = t.pc && F.pcOf(t);
  const skills = t.pc ? [] : F.skillsOf(t);
  const qi = t.pc ? fieldCards(c) : '';
  const feats = t.pc ? F.turnFeats(t) : [];
  const offered = t.pc ? F.offered(t) : [];
  return `<section class="card sf-turn"><div class="row spread"><h3>${esc(faceOf(t))} ${esc(t.name)}'s turn</h3><button class="chip primary" data-act="sfDone">End turn</button></div>
    ${offered.map((h) => `<div class="sf-note row spread"><span>🤝 ${esc(F.byId(h.by).name)} hands you <b>${esc(h.name)}</b></span>${btn('sfTake', 'Take it <span class="small">(minor action)</span>', `data-id="${h.id}"`, 'primary')}</div>`).join('')}
    ${fxLine(t)}${t.moved && !t.full ? `<p class="sf-note muted">${F.fight().round === 1 && !s.went ? 'Placed in front, which counts as a normal move' : 'Moved'}: no shooting or spells this turn unless a feat allows it.</p>` : ''}${t.full ? '<p class="sf-note muted">Full move: no major action this turn.</p>' : ''}
    ${t.pc ? '' : descButton(F.monOf(t))}
    ${planBox(t)}
    ${AR.pumps(t).map((x) => btn('arPump', `🌊 ${x.name} <span class="small muted">(major action)</span>`, `data-id="${x.id}"`)).join('')}
    <div class="chip-row">${tab('attack', '⚔️ Attack')}${(t.pc ? B.derive(c.build).magic.some((m) => m.cls) : skills.some((x) => x.magic)) ? tab('spell', '✨ Spell') : ''}${t.pc ? '' : tab('skill', '🔥 Skill')}${F.itemsOf(t).length || F.beyond(t).length ? tab('item', '🧪 Item') : ''}${tab('move', '👣 Move')}${tab('effect', '⏳ Reminder')}${feats.length ? tab('feat', '🎖️ Feat') : ''}${tab('other', '✎ Other')}</div>
    ${s.act ? { attack: attackPanel, spell: spellPanel, skill: skillPanel, move: movePanel, effect: effectPanel, feat: featPanel, item: itemPanel, other: otherPanel }[s.act](t, s) : ''}
    ${t.pc ? turnRow(t) : ''}
    ${qi ? `<details class="help" ${ui.sfField ? 'open' : ''}><summary data-act="sfField">${fieldNames(c.build)}</summary>${qi}</details>` : ''}</section>`;
}

/** Who can be chosen. One's own side only shows for spells that help and for areas. */
function reachable(t, s, x) {
  const helps = x.heals || x.area || (x.e && t.pc && !F.resists(x.e, t, { side: t.side === 'pc' ? 'foe' : 'pc' })) || (x.e && t.pc && !F.resists(x.e, t, t));
  return F.targets(t, { ...x.r, area: x.area }, s.all).filter((y) => s.all || helps || y.side !== t.side);
}

const second = (t, x) => (x.e && t.pc && F.isSecond(t, x.e) ? '<p class="sf-note"><b>Second spell of Double Cast:</b> Magic Power −10, counted. It can be up to half the level of your best spell.</p>' : '');
/** Whom this one can't see, and what that does. */
function blind(t, picked) {
  const gone = F.fight().tokens.filter((y) => !F.down(y) && y !== t && y.side !== t.side && !F.sees(t, y));
  if (!gone.length) return picked.some((y) => !F.sees(y, t)) && COND.hidden(t) ? '<p class="sf-note sf-good">The target can\'t see this one: Evasion −4, counted.</p>' : '';
  return `<p class="sf-note">${COND.blinded(t) ? `${esc(t.name)} can't see anybody` : `${esc(t.name)} can't see ${esc(gone.map((y) => y.name).join(', '))}`}, so only targets in the same area can be chosen, unless it hits a whole area. Attacks have −4, counted.</p>`;
}
/** The targets as buttons, what counts for them, the bonuses and the roll. */
function aim(t, s, x) {
  const list = x.max === 0 ? [] : reachable(t, s, x);
  const picked = x.max === 0 ? [t] : s.pick.map(F.byId).filter((y) => y && list.includes(y));
  const hidden = !s.all && x.max !== 0 && F.targets(t, x.r, true).some((y) => !list.includes(y));
  const foe = picked.some((y) => !y.pc);
  const eva = (y) => { if (!F.seen(y)) return ''; const kind = x.e && t.pc ? F.resists(x.e, t, y) : x.act?.kind ?? (x.heals ? '' : 'eva'); if (!kind) return ''; const g = F.guard(y, kind); return g == null ? '' : ` <span class="muted small">${F.RESIST[kind]} ${y.pc ? signed(g) : y.dice ? signed(g) : M.fixed(g)}</span>`; };
  const weak = !t.pc ? '' : picked.map((y) => { const w = F.weakness(F.monOf(y)); if (!w) return ''; const b = F.weakBonus(y, { magic: !!x.magic, type: x.type }); return `<p class="sf-note sf-good">Weak Point of ${esc(y.name)}: ${esc(w.text)}${b.acc || b.dmg ? ' (counted)' : ' (not counted, add it below if it applies)'}</p>`; }).join('');
  const stray = picked.some((y) => (x.act || x.w || /shot/i.test(x.r.form)) && x.act?.kind !== 'fort' && F.strays(t, y, x.r)) && picked.length === 1;
  const hurts = t.pc ? !x.e || x.e.rolls || x.e.table : true;
  const mp = mpFor(s, x, picked.length);
  const paid = payment(t, s, x, mp);
  return `${featChips(t, s, x)}${second(t, x)}${x.max === 0 ? '<p class="small">On the caster.</p>' : `<div class="row spread"><span class="small">${x.area ? `Who is in the area?${x.max < 99 ? ` Up to ${x.max}.` : ''}` : x.w && x.max > 1 ? `Targets, up to ${x.max}` : 'Target'}</span>${!t.pc && !x.area ? btn('sfRandom', '🎲 Someone else') : ''}</div>
    <div class="chip-row">${list.map((y) => btn('sfPick', `${esc(faceOf(y))} ${esc(y.name)}${eva(y)}`, `data-id="${y.id}" aria-pressed="${picked.includes(y)}"`, `sf-big ${picked.includes(y) ? 'primary' : ''}`)).join('') || '<span class="muted small">Nobody is in reach from here.</span>'}</div>
    ${x.many && !x.multi ? `<label class="toggle small"><input type="checkbox" data-act="sfMulti" ${s.multi ? 'checked' : ''}> More than one target <span class="muted">(Metamagic, pays the MP again for each)</span></label>` : ''}
    ${hidden || s.all ? `<label class="toggle small"><input type="checkbox" data-act="sfAll" ${s.all ? 'checked' : ''}> Show everyone, also friends and who is out of reach</label>` : ''}`}
    ${blind(t, picked)}${weak}${picked.filter((y) => y !== t).map(fxLine).join('')}
    ${stray ? `<p class="sf-note warn">Both sides are in front, so this hits someone there at random. <label class="toggle small"><input type="checkbox" data-act="sfSafe" ${s.safe ? 'checked' : ''}> Not this time</label></p>` : ''}
    <div class="sf-steps-row">${stepper('acc', x.e ? 'Casting' : 'Accuracy', s.acc)}${hurts ? stepper('dmg', x.heals ? 'Healing' : 'Damage', s.dmg) : ''}${t.pc && (x.e || x.bullet) ? stepper('mp', 'MP', mp) : ''}</div>
    ${stoneRow(t, s, paid)}
    ${x.e && x.mp == null && s.mp == null ? `<p class="warn small">Set the MP: the book says ${esc(x.e.cost || 'it varies')}.</p>` : ''}
    ${x.e?.rolls?.length > 1 && t.pc ? `<div class="chip-row">${x.e.rolls.map((y, i) => btn('sfRollNo', `${y.label ? `${esc(y.label)}, ` : ''}Power ${y.power}`, `data-i="${i}"`, (s.roll || 0) === i ? 'primary' : '')).join('')}</div>` : ''}
    ${!t.pc || foe ? `<label class="toggle small"><input type="checkbox" data-act="sfDice" ${(t.pc ? s.dice ?? picked.some((y) => y.dice) : s.dice ?? t.dice) ? 'checked' : ''}> ${t.pc ? 'Roll dice for the enemy too' : 'Roll dice'} instead of the fixed number</label>` : ''}
    <button class="wide primary" data-act="sfRoll" ${picked.length ? '' : 'disabled'}>🎲 ${esc([x.name, ...(x.sum?.names || [])].join(', '))}${picked.length && x.max ? ` on ${esc(picked.length > 2 ? plural(picked.length, 'target') : picked.map((y) => y.name).join(' and '))}` : ''}</button>`;
}

function attackPanel(t, s) {
  const x = chosen(t, s);
  if (!t.pc) {
    const more = F.seen(t) ? [['Accuracy', R.accParts(t, x.act.does === 'attack')], ['damage', R.dmgParts(t)]].filter(([, l]) => l.length).map(([n, l]) => `${n} ${l.map(([w, k]) => `${signed(k)} ${w}`).join(', ')}`) : [];
    return `<p class="small">${esc(x.name)} · Accuracy ${F.seen(t) ? `${signed(x.act.sv)} (${M.fixed(x.act.sv)})` : '?'} · ${esc(x.act.damage)}${more.length ? `<br><span class="muted">Added for you: ${more.join('; ')}</span>` : ''}</p>
      ${farChoice(t, s)}${aim(t, s, x)}`;
  }
  const c = F.pcOf(t);
  return `<div class="chip-row">${weapons(t).map((w) => btn('sfKey', `${esc(w.name)} <span class="muted small">${signed(w.acc)}</span>`, `data-id="${esc(w.id)}" aria-pressed="${s.key === w.id}"`, s.key === w.id ? 'primary' : '')).join('') || `<span class="muted small">${esc(c.name)} has no weapon ready.</span>`}</div>
    ${x?.w.power == null && x ? `<div class="chip-row">${x.list.map((e) => btn('sfBullet', `${esc(e.name)} <span class="muted small">Power ${e.rolls[0].power}</span>`, `data-id="${esc(e.id)}"`, x.bullet === e ? 'primary' : '')).join('') || (speechNote(c) || '<span class="warn small">No bullet spell known for this gun.</span>')}</div>` : ''}
    ${x ? fairyTypes(c, x.w) : ''}${x ? aim(t, s, x) : ''}`;
}
/** A Fairy Weapon: which password is spoken now. */
function fairyTypes(c, w) {
  const g = c.build.gear.find((y) => y.uid === F.attackOf(c, w)?.uid);
  const types = g ? UP.typesOf(g) : [];
  return types.length ? `<p class="small">Password, a Minor Action:</p><div class="chip-row">${['', ...types].map((n) => btn('sfPassword', n || 'No type', `data-id="${esc(n)}" data-uid="${esc(g.uid)}" aria-pressed="${UP.typeNow(g) === n}"`, UP.typeNow(g) === n ? 'primary' : '')).join('')}</div>` : '';
}

const factsOf = (e) => [e.cost, e.tar, e.range, e.dur, e.res && `resist: ${e.res}`, e.type].filter(Boolean).join(' · ');
function spellPanel(t, s) {
  const x = chosen(t, s);
  if (x) {
    return `<div class="row spread"><b>${esc(x.name)}</b>${btn('sfKey', 'Other spell', 'data-id=""')}</div><p class="muted small">${esc(factsOf(x.e))}</p>
      <details class="help"><summary>${esc(x.e.sum || 'What it does')}</summary><p class="small">${richText(x.e.text || '')}</p></details>${t.pc && Y.summons(x.e) ? fairyLine(F.pcOf(t)) : ''}${aim(t, s, x)}`;
  }
  const q = L.fold(ui.drafts.sfSpell || '');
  let all;
  if (t.pc) all = spellsOf(F.pcOf(t));
  else { all = F.foeSpells(F.skillsOf(t)[s.skill].magic); }
  const found = all.filter(({ e }) => L.fold(`${e.name} ${e.sum} ${e.cls}`).includes(q));
  const quiet = t.pc ? speechNote(F.pcOf(t)) : '';
  if (quiet && !all.length) return quiet;
  return `${quiet || (t.pc ? fairyLine(F.pcOf(t)) : '')}<input type="search" data-draft="sfSpell" data-live placeholder="Search spells" aria-label="Search spells" value="${esc(ui.drafts.sfSpell || '')}">
    <div class="sf-list">${found.slice(0, LIST).map(({ e, fav }) => `<button class="mon-row" data-act="sfKey" data-id="${esc(e.id)}"><span class="mon-level">${e.lvl}</span><span class="grow"><b>${fav ? '★ ' : ''}${esc(e.name)}</b> <span class="muted small">${esc(e.cost || '')}</span><br><span class="muted small">${esc(e.sum || '')}</span></span></button>`).join('') || '<p class="muted small">Nothing matches.</p>'}</div>
    ${found.length > LIST ? `<p class="muted small">${found.length - LIST} more. Search for them.</p>` : ''}
    ${t.pc ? '' : '<p class="muted small">Damage spells of its class and level from your library. For anything else, use Other or a reminder.</p>'}`;
}

function skillPanel(t, s) {
  const all = F.skillsOf(t);
  const f = s.form;
  if (f) {
    const inp = (k, label, value, type = 'number') => `<label>${label}<input type="${type}" ${type === 'number' ? 'inputmode="numeric"' : ''} data-sf="${k}" value="${esc(value ?? '')}"></label>`;
    return `<div class="row spread"><b>${esc(f.name)}</b>${btn('sfForm', 'Other skill', 'data-i="-1"')}</div>${f.text ? `<p class="small">${richText(f.text)}</p>` : ''}
      <details class="help" ${f.own ? 'open' : ''}><summary>Its numbers</summary><div class="sw-fields">${inp('sv', 'Standard Value', f.sv)}
        <label>Defended with<select data-sf="kind">${[['', 'Nothing'], ...Object.entries(F.RESIST)].map(([k, l]) => `<option value="${k}" ${f.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>If that works<select data-sf="half"><option value="">No effect</option><option value="1" ${f.half ? 'selected' : ''}>Half damage</option></select></label>
        ${inp('damage', 'Damage (2d+3)', f.damage, 'text')}${inp('mp', 'MP', f.mp)}
        <label>Defense counts<select data-sf="magic"><option value="1">No, magic</option><option value="" ${f.magic ? '' : 'selected'}>Yes, physical</option></select></label></div></details>
      <label class="toggle small"><input type="checkbox" data-act="sfArea" ${f.area ? 'checked' : ''}> More than one target</label>${aim(t, s, chosen(t, s))}`;
  }
  return `${all.map((k, i) => `<details class="ref"><summary><b>${esc(k.name)}</b></summary><p class="small">${richText(k.text || 'No text.')}</p>${k.act ? '' : btn('sfForm', 'Use it with numbers', `data-i="${i}"`)}${btn('sfUse', 'Only write it down', `data-i="${i}"`)}</details>${k.act ? `<button class="wide" data-act="sfForm" data-i="${i}">🔥 ${esc(k.name)} <span class="muted small">${signed(k.act.sv)} against ${F.RESIST[k.act.kind]}${k.act.damage ? ` · ${esc(k.act.damage)}` : ''}</span></button>` : ''}`).join('') || '<p class="muted small">The library has no skills for it.</p>'}
    ${btn('sfForm', '＋ Something else with numbers', 'data-i="new"', 'ghost')}`;
}

function movePanel(t) {
  const can = Object.keys(F.AREAS).filter((a) => a !== t.area);
  return `${can.map((a) => { const why = F.moveBlock(t, a); return `<div class="sf-foe"><span>${F.AREAS[a]}${why ? `<br><span class="warn small">${why}</span>` : ''}</span><span>${btn('sfMove', why ? 'Move anyway' : 'Move', `data-id="${a}"`, why ? '' : 'primary')}${why ? '' : btn('sfMove', 'Full move', `data-id="${a}" data-full="1"`)}</span></div>`; }).join('')}
    ${t.area === 'front' && F.moveBlock(t, t.side) ? `<button class="wide" data-act="sfPrep">Prepare to withdraw <span class="muted small">major action, Evasion −4 until the next turn</span></button>` : ''}`;
}

const fxForm = () => `<label>Name<input type="text" id="sf-fx-name" placeholder="Slowed"></label><label>What it does<input type="text" id="sf-fx-text" placeholder="Optional"></label>
  <div class="sw-fields"><label>Rounds<input type="number" inputmode="numeric" min="1" id="sf-fx-left" placeholder="blank = whole fight"></label>${Object.entries(F.MODS).map(([k, l]) => `<label>${l}<input type="text" id="sf-fx-${k}" placeholder="0"></label>`).join('')}</div>
  <p class="muted small">Numbers you fill in are added to the rolls by themselves.</p>`;
const readFx = (el, by) => { const v = (k) => el.querySelector(`#sf-fx-${k}`).value.trim(); return { name: v('name'), text: v('text'), left: v('left') ? Math.max(1, num(v('left'), 1)) : null, by, mod: Object.fromEntries(Object.keys(F.MODS).map((k) => [k, num(v(k))])) }; };
function effectPanel(t, s) {
  const all = F.targets(t, { n: 2 }, true);
  return `<p class="small">On whom?</p><div class="chip-row">${all.map((y) => btn('sfPick', esc(y.name), `data-id="${y.id}" data-many="1" aria-pressed="${s.pick.includes(y.id)}"`, s.pick.includes(y.id) ? 'primary' : '')).join('')}</div>
    ${btn('sfFx', '⏳ Write the reminder', s.pick.length ? '' : 'disabled', 'primary')}<p class="muted small">Its rounds count down when ${esc(t.name)}'s turn starts. Spells with a duration set their own reminder.</p>`;
}
// ---------- declared feats ----------
const featName = (id) => B.featById(id)?.name || id;
/** The feats that fit this attack or spell, as buttons. Tap one to declare it with the roll. */
function featChips(t, s, x) {
  const list = t.pc && !x.heals && x.feats ? x.feats : [];
  if (!list.length) return '';
  const on = x.chosen;
  const old = F.declared(t);
  const over = on.length ? F.tooManyFeats(t, on) : '';
  const off = (f) => (Feats.FEATS[f.id].crowd && F.crowded(t) ? 'needs more of your side than enemies in front' : '');
  return `<div class="small">Declare a feat${old.length ? ` <span class="muted">(this turn: ${esc(old.map(featName).join(', '))})</span>` : ''}</div>
    <div class="chip-row">${list.map((f) => btn('sfFeat', esc(f.name), `data-id="${f.id}" aria-pressed="${on.includes(f.id)}" ${off(f) ? 'disabled' : ''}`, on.includes(f.id) ? 'primary' : '')).join('')}</div>
    ${list.filter((f) => on.includes(f.id) || off(f)).map((f) => `<p class="sf-note ${off(f) ? 'muted' : ''}"><b>${esc(f.name)}:</b> ${esc(off(f) || Feats.describe(f))}</p>`).join('')}
    ${over ? `<p class="sf-note warn">${esc(over)}</p>` : ''}`;
}
/** Feats for the whole turn, and those the app only writes down. */
function featPanel(t, s) {
  const friends = F.alive('pc').filter((y) => y !== t && y.area === t.area);
  const foes = F.alive('foe');
  const go = (f, label, data = '') => btn('sfDeclare', label, `data-id="${f.id}" ${data}`, 'primary');
  return F.turnFeats(t).map((f) => {
    const x = Feats.FEATS[f.id] || {};
    const pickOn = (list, none) => list.map((y) => go(f, esc(y.name), `data-on="${y.id}"`)).join('') || `<span class="muted small">${none}</span>`;
    const words = x.turn ? `Roll one failed Evasion again${x.turn.reroll ? ` with +${x.turn.reroll}` : ''}, until your next turn. For more damage, choose it with an attack.` : Feats.describe(f);
    return `<div class="sf-feat"><b>${esc(f.name)}</b><br><span class="small">${esc(words)}</span>
      <div class="chip-row">${x.stance ? Object.entries(F.RESIST).map(([k, l]) => go(f, `${l} +4`, `data-stat="${k}"`)).join('') : x.cover ? pickOn(friends, 'No friend in the same area.') : x.aims ? pickOn(foes, 'No enemy left.') : go(f, 'Declare')}</div>
      ${f.text ? `<details class="help"><summary>The full text</summary><p class="small">${richText(f.text)}</p></details>` : ''}</div>`;
  }).join('');
}

// ---------- paying with Mako Stones ----------
/** What the stones you picked pay: see shareOut in ../swuse.js. null when there is nothing to pay or no stone. */
function payment(t, s, x, mp) {
  if (!t.pc || !(x.e || x.bullet)) return null;
  const need = U.eats(x.e);
  const all = F.stonesOf(t);
  if (!mp && !need) return null;
  const picked = (s.stones || []).map((id) => all.find((g) => g.uid === id)).filter(Boolean);
  return { all, need, picked, ...U.shareOut(picked, mp, need, s.stoneMp ?? null) };
}
function stoneRow(t, s, p) {
  if (!p) return '';
  const have = F.vit(t).mp ?? 0;
  const short = p.own > have ? `<p class="sf-note warn">Not enough MP: this takes ${p.own}, and ${esc(t.name)} has ${have}.${p.all.length && !p.picked.length ? ' A Mako Stone can pay.' : ''}</p>` : '';
  const chips = p.all.map((g) => { const on = p.picked.includes(g); return btn('sfStone', `${on ? '✓ ' : ''}🔮 ${esc(U.stoneName(g))}${g.qty > 1 ? ` ×${g.qty}` : ''}${I.inBag(g) ? ' <span class="small">(bag)</span>' : ''}`, `data-id="${g.uid}" aria-pressed="${on}"`, on ? 'primary' : ''); }).join('');
  return `${chips ? `<div class="small">Pay with a stone?</div><div class="chip-row">${chips}</div>` : ''}
    ${p.picked.length && p.max ? `<div class="sf-steps-row">${stepper('stoneMp', 'From the stone', p.n)}<span class="muted small">${p.own ? `${p.own} MP of your own` : 'none of your own MP'}</span></div>` : ''}
    ${p.problem ? `<p class="sf-note warn">${esc(p.problem)}</p>` : ''}${short}`;
}

// ---------- items ----------
function itemPanel(t, s) {
  const x = chosen(t, s); const c = F.pcOf(t);
  if (!x) {
    const row = ({ g, use }) => `<button class="mon-row" data-act="sfKey" data-id="${g.uid}"><span class="grow"><b>${esc(use.item.name)}</b>${F.spare(g) > 1 ? ` ×${F.spare(g)}` : ''}<br><span class="muted small">${esc(U.words(use, c))}</span></span></button>`;
    const all = F.itemsOf(t); const shared = all.filter((y) => I.inBag(y.g)); const far = F.beyond(t);
    return `<div class="sf-list">${all.filter((y) => !shared.includes(y)).map(row).join('') || (shared.length || far.length ? '' : '<p class="muted small">Nothing left to use.</p>')}
      ${shared.length ? `<div class="small"><b>🎒 In the party bag</b></div>${shared.map(row).join('')}` : ''}
      ${far.length ? `<div class="small"><b>🎒 In the party bag</b>, which ${esc(F.carrier().name)} carries</div>${far.map(row).join('')}` : ''}</div>
      ${F.stonesOf(t).length ? '<p class="muted small">Mako Stones pay for spells: pick one under the spell when you cast.</p>' : ''}`;
  }
  const { use } = x;
  const list = F.itemTargets(t, use);
  const on = list.find((y) => s.pick.includes(y.id)) || t;
  const skill = use.by ? U.skill(c, use.by) : null;
  const far = F.outOfReach(t, x.g);
  const hands = far || x.g.arena || (I.inBag(x.g) && I.forAll()) ? [] : F.handTo(t);
  return `<div class="row spread"><b>${esc(use.item.name)}</b>${btn('sfKey', 'Other item', 'data-id=""')}</div>
    <p class="small">${esc(U.words(use, c))}${skill ? ` <span class="muted">(${skill.n ? `${signed(skill.n)} ${esc(skill.name)}` : 'no bonus without the Ranger class'})</span>` : ''}</p>
    ${use.item.detail ? `<details class="help"><summary>The full text</summary><p class="small">${richText(use.item.detail)}</p></details>` : ''}
    ${list.length > 1 ? `<div class="chip-row">${list.map((y) => btn('sfPick', `${esc(faceOf(y))} ${esc(y.name)}`, `data-id="${y.id}" aria-pressed="${on === y}"`, `sf-big ${on === y ? 'primary' : ''}`)).join('')}</div>` : use.to === 'touch' || use.take === 'herb' ? '' : `<p class="muted small">In a fight, only for ${esc(t.name)}.</p>`}
    ${U.immune(F.pcOf(on).build, use) ? `<p class="sf-note warn">Potions and herbs don't affect ${esc(on.name)}.</p>` : ''}
    ${use.take === 'herb' ? '<p class="sf-note warn">Herbs take 10 minutes, so by the book they are for after the fight.</p>' : use.minor ? '<p class="sf-note sf-good">A minor action.</p>' : F.quickPotion(t, use, on) ? '<p class="sf-note sf-good">Potion Master: a minor action.</p>' : '<p class="muted small">Takes the major action.</p>'}
    ${use.what ? `<div class="sf-steps-row">${stepper('dmg', use.what, s.dmg)}</div>` : ''}
    <button class="wide primary" data-act="sfItem">🧪 Use ${esc(use.item.name)}${on === t ? '' : ` on ${esc(on.name)}`}</button>
    ${far ? `<p class="sf-note">${esc(far)} That is ${esc(F.carrier().name)}'s major action, on their own turn: Item, pick it, then "Hand it to". ${esc(t.name)} takes it on a later turn.</p>` : ''}
    ${hands.length ? `<div class="small">Or hand it to <span class="muted">(your major action; they take it on their next turn)</span></div><div class="chip-row">${hands.map((y) => btn('sfHand', `🤝 ${esc(y.name)}`, `data-id="${y.id}"`)).join('')}</div>` : ''}`;
}

function otherPanel() {
  return `<div class="row"><input type="text" data-draft="sfOther" data-enter="sfNote" placeholder="Kicks over the table" aria-label="What happens" value="${esc(ui.drafts.sfOther || '')}"><button data-act="sfNote">Write</button></div>
    <p class="muted small">For anything the app doesn't work out. Tap someone on the field to change HP or MP by hand.</p>`;
}

// ---------- the end ----------
function ending() {
  const f = F.fight(); const o = f.over;
  return `<section class="card"><h3>${{ won: '🏆 You won', lost: 'You lost', fled: 'You got away', other: 'The fight is over' }[o.how]} after ${plural(o.rounds, 'round')}</h3>
    ${o.left.map((x) => `<p class="small">${esc(x)}</p>`).join('')}
    <p><b>${o.xp} XP</b> for each character${o.shards ? ` and <b>${plural(o.shards, 'Sword Shard')}</b>` : ''}</p>
    ${(o.rare || []).map((x) => `<p>${R.tier(x.tier).icon} <b>${esc(x.name)}</b> was ${R.tier(x.tier).name}: ${R.tier(x.tier).xp} times the XP, and better loot${o.how === 'won' ? '' : ' if you had won'}.</p>`).join('')}
    <p class="muted small">${f.quest && o.top ? 'The quest already counts these monsters at their normal XP. The rest, for the special ones, waits in End of session. Tap "We won" there.' : f.quest ? 'The quest already counts these monsters. Tap "We won" there.' : f.arena ? 'The reward and the Glory Points are waiting in the Arena.' : 'Monster levels and shards wait for you in End of session, on the character\'s sheet.'}</p>
</section>
  ${o.driven ? `<section class="card"><p>🏃 Driven off: <b>${esc(o.driven.join(', '))}</b>. The XP is counted, there is no loot from ${o.driven.length === 1 ? 'it' : 'them'}.</p></section>` : ''}${o.star ? `<section class="card"><p><b>${o.star}★</b> when you go back to Travel.</p></section>` : ''}${fateButton(F.fates().length, 'sfFate')}${o.how === 'won' ? lootCard({ always: true }) : ''}
  <div class="row spread"><button data-act="sfUndo">↶ Not over yet</button><button class="primary" data-act="sfClose">${f.quest ? 'Back to the quest' : f.job ? 'Back to the job' : f.line ? 'Back to Travel' : f.arena ? 'Back to the Arena' : 'Close'} ›</button></div>`;
}

function openEnd() {
  const won = F.winner() === 'pc'; const { away, arena } = F.fight();
  const el = sheet('Finish the fight', `<p class="small">Defeated enemies count for XP however it ends.</p>
    <label>Bonus on loot rolls<input type="number" inputmode="numeric" id="sf-loot" placeholder="0"></label>
    ${(arena ? [['won', '🏆 We won'], ['lost', '🏳️ We lost, or give up']] : [['won', '🏆 We won'], ['fled', '🏃 We got away'], ['lost', '☠️ We lost'], ['other', 'It ended another way']]).map(([id, l]) => `<button class="wide ${(away ? id === 'fled' : won && id === 'won') ? 'primary' : ''}" data-how="${id}">${l}</button>`).join('')}`);
  el.addEventListener('click', (e) => {
    const how = e.target.closest('[data-how]')?.dataset.how;
    if (!how) return;
    const bonus = num(el.querySelector('#sf-loot').value);
    closeSheet(); F.finish(how, bonus); top();
  });
}

function openMenu() {
  const el = sheet('Fight', `<button class="wide" data-do="join">＋ An enemy joins</button><button class="wide" data-do="cond">👁️ Darkness, water and other conditions</button><button class="wide" data-do="end">Finish the fight</button><button class="wide danger" data-do="cancel">Leave without counting anything</button>`);
  el.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-do]')?.dataset.do;
    if (act === 'end') openEnd();
    if (act === 'join') openJoin();
    if (act === 'cond') openCond([]);
    if (act === 'cancel') { closeSheet(); if (await askConfirm('Leave this fight? HP and MP stay as they are now, and the log keeps its lines. There is no XP or loot.', 'Leave')) leave(); }
  });
}
function openJoin() {
  const el = sheet('Who joins?', '<input type="search" id="sf-join" placeholder="Search monsters" aria-label="Search monsters"><div id="sf-found"></div>');
  const draw = () => { el.querySelector('#sf-found').innerHTML = M.search({ q: el.querySelector('#sf-join').value }).slice(0, LIST).map((m) => `<button class="mon-row" data-mon="${esc(m.id)}"><span class="mon-level">${m.level ?? '—'}</span><b>${esc(m.name)}</b></button>`).join(''); };
  draw();
  el.addEventListener('input', draw);
  el.addEventListener('click', (e) => { const id = e.target.closest('[data-mon]')?.dataset.mon; if (!id) return; closeSheet(); if (!F.join(id)) toast(`No room: up to ${F.MAX_SIDE} on a side`); });
}
function leave() { const { job, line, arena } = F.fight(); F.cancel(); ui.sf = ui.sfLast = null; ui.swTab = line || arena ? 'quest' : job ? 'rolls' : 'fight'; if (line) ui.questTab = 'line'; if (arena) ui.questTab = 'arena'; if (job) backToJob(job.id); top(); emit(); }

// ---------- one token's pop-up ----------
function openToken(id) {
  const el = sheet(F.byId(id).name, '');
  const body = el.querySelector('.sheet-body');
  const draw = () => {
    const t = F.byId(id); const f = F.fight();
    const v = F.vit(t); const m = F.monOf(t); const see = F.seen(t); const down = F.down(t);
    const fixed = (n) => (n == null ? '—' : t.pc ? signed(n) : `${signed(n)} (${M.fixed(n)})`);
    body.innerHTML = `
      ${f.side === t.side && !t.acted && !down && f.turn !== t.id ? '<button class="wide primary" data-do="turn">Start this turn</button>' : ''}${t.made && f.side === t.side && !t.acted && !down && F.orderBlock(t) ? `<p class="warn small">${esc(F.orderBlock(t))}.</p>` : ''}
      ${see ? `<div class="swp-line"><b>HP</b><span class="swp-num">${v.hp ?? '—'} / ${v.maxHp ?? '—'}</span>${bar(v.hp, v.maxHp)}</div>${v.mp == null ? '' : `<div class="swp-line"><b>MP</b><span class="swp-num">${v.mp} / ${v.maxMp}</span>${bar(v.mp, v.maxMp)}</div>`}` : '<p class="muted">Not identified, so its numbers are hidden.</p>'}
      ${down ? `<p class="warn"><b>${t.fled ? 'Left the fight' : v.dead ? 'Dead' : t.pc ? 'Unconscious' : 'Defeated'}</b></p>` : ''}
      <div class="row"><input type="number" inputmode="numeric" min="0" id="sf-amt" placeholder="Amount" aria-label="Amount"></div>
      <div class="chip-row"><button class="chip" data-do="hit">Physical hit</button><button class="chip" data-do="magic">Magic hit</button>${t.pc && UP.vest(F.pcOf(t)?.build) ? `<button class="chip" data-do="gun">Gun hit <span class="muted small">Bulletproof ${UP.left(UP.vest(F.pcOf(t).build))}</span></button>` : ''}<button class="chip" data-do="heal">Heal</button>${v.mp == null ? '' : '<button class="chip" data-do="spend">Spend MP</button><button class="chip" data-do="gain">Regain MP</button>'}</div>
      <p class="muted small">A physical hit subtracts Defense${see ? ` (${F.defense(t)})` : ''} for you.</p>
      ${t.pc && !t.fled && down && !v.dead ? `<div class="chip-row">${v.hp <= 0 ? '<button class="chip primary" data-do="death">🎲 Death Check</button>' : ''}<button class="chip" data-do="wake">Wake up</button></div>` : ''}
      ${see ? `<p class="small">Evasion ${fixed(F.guard(t, 'eva'))} · Fortitude ${fixed(F.guard(t, 'fort'))} · Willpower ${fixed(F.guard(t, 'will'))} · Defense ${F.defense(t)}${m ? `<br>Accuracy ${fixed(F.partOf(t)?.acc)} · Damage ${F.partOf(t)?.dmg == null ? '—' : `2d${F.partOf(t).dmg ? signed(F.partOf(t).dmg) : ''}`}` : ''}</p>` : ''}
      ${m?.desc ? `<details class="help"><summary>Description</summary><p class="small">${richText(m.desc)}</p></details>` : ''}
      ${rareFacts(t)}
      ${TAC.moodOf(t) ? `<div class="row spread"><span>Personality: ${moodIcon(t)}<b>${TAC.moodOf(t).name}</b>${t.run ? ', running' : ''}</span><button class="chip" data-do="mood">Change</button></div>` : ''}
      ${m && F.weakness(m) ? `<p class="small sf-good">Weak Point: ${esc(F.weakness(m).text)}</p>` : ''}
      <h3>Reminders</h3>${t.fx.map((x) => `<div class="sf-foe"><span><b>${esc(x.name)}</b>${x.text ? `<br><span class="small">${esc(x.text)}</span>` : ''}</span><span class="sf-step">${x.left == null ? '<span class="muted small">whole fight</span>' : `<button class="round" data-fx="${x.id}" data-d="-1" ${x.left < 2 ? 'disabled' : ''} aria-label="Less">−</button><b class="sf-n">${x.left}</b><button class="round" data-fx="${x.id}" data-d="1" aria-label="More">＋</button>`}<button class="icon-btn" data-drop="${x.id}" aria-label="Remove ${esc(x.name)}">✕</button></span></div>`).join('') || '<p class="muted small">None.</p>'}
      <div class="chip-row"><button class="chip" data-do="cond">👁️ Invisible, blind, in water …</button><button class="chip ghost" data-do="fx">＋ Reminder</button></div>
      <h3>More</h3><div class="chip-row">${Object.entries(F.AREAS).filter(([a]) => a !== t.area).map(([a, l]) => `<button class="chip" data-area="${a}">Put in: ${l}</button>`).join('')}<button class="chip" data-do="flee">${t.fled ? 'Comes back' : 'Leaves the fight'}</button><button class="chip" data-do="sheet">${t.pc ? 'Open the sheet' : t.fam || t.made ? 'Open its master\'s sheet' : 'Open its page'}</button></div>
      ${t.pc ? '' : `<label class="toggle"><input type="checkbox" data-dice ${t.dice ? 'checked' : ''}> Always roll dice for it</label>`}
      ${m?.skills && see ? `<details class="help"><summary>Skills</summary>${F.skillsOf(t).map((k) => `<p class="small"><b>${esc(k.name)}</b><br>${richText(k.text)}</p>`).join('')}</details>` : ''}
      ${see && M.traits(m) ? `<details class="help"><summary>${sharedTitle(m)}</summary>${sharedHTML(m)}</details>` : ''}
      <div class="row spread"><span></span><button class="primary" data-close>Done</button></div>`;
  };
  draw();
  el.addEventListener('change', (e) => { if (e.target.matches('[data-dice]')) F.setDice(id, e.target.checked); });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.hasAttribute('data-close')) return;
    const t = F.byId(id);
    if (b.dataset.fx) F.setLeft(id, b.dataset.fx, t.fx.find((x) => x.id === b.dataset.fx).left + +b.dataset.d);
    if (b.dataset.drop) F.dropFx(id, b.dataset.drop);
    if (b.dataset.area) F.place(t, b.dataset.area);
    const act = b.dataset.do;
    if (act === 'turn') { closeSheet(); beginTurn(id); return; }
    if (act === 'fx') { openFx([id], id); return; }
    if (act === 'cond') { openCond(t.group ? F.fight().tokens.filter((x) => x.group === t.group).map((x) => x.id) : [id]); return; }
    if (act === 'sheet') { closeSheet(); if (t.pc) { SW.play().active = t.pc; ui.swTab = 'sheet'; ui.swbEdit = false; } else if (t.fam || t.made) { SW.play().active = t.fam || t.made.by; ui.swTab = 'sheet'; ui.swbEdit = false; } else { ui.swTab = 'monsters'; ui.monId = t.mon; ui.monFrom = 'fight'; } top(); emit(); return; }
    if (act === 'mood') { closeSheet(); openMood(t.group); return; }
    if (act === 'flee') F.flee(id, !!t.fled);
    if (act === 'wake') F.wake(id);
    if (act === 'death') show(F.deathCheck(id));
    if (['hit', 'magic', 'gun', 'heal', 'spend', 'gain'].includes(act)) {
      const n = num(el.querySelector('#sf-amt').value, 0);
      if (!(n > 0)) { toast('Type an amount first'); return; }
      F.adjust(id, act === 'spend' || act === 'gain' ? 'mp' : 'hp', act === 'heal' || act === 'gain' ? n : -n, act === 'hit', act === 'gun');
    }
    draw();
  });
}
function openFx(ids, by) {
  const el = sheet('New reminder', `<p class="small">On ${esc(ids.map((x) => F.byId(x).name).join(', '))}</p>${fxForm()}<button class="wide primary" data-ok>Add</button>`);
  // Phone number pads often have no minus key, so the bonuses take text.
  el.querySelector('[data-ok]').addEventListener('click', () => {
    const fx = readFx(el, by);
    if (!fx.name) { toast('Give it a name'); return; }
    closeSheet(); F.remind(ids, fx);
    if (ui.sf) { ui.sf.act = ''; ui.sf.pick = []; emit(); }
  });
}

// ---------------------------------------------------------------
// Taps
// ---------------------------------------------------------------
const show = (r) => { if (r) { for (const k of ui.fightSums || []) if (k.startsWith('last:')) ui.fightSums.delete(k); ui.sfLast = { ...r, fight: F.fight().id }; emit(); toPanel(); } };
/** On a phone the panel is under the field: bring it on screen. */
function toPanel() {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const p = document.getElementById('sf-panel'); const main = document.getElementById('main');
    if (p && p.getBoundingClientRect().top > main.getBoundingClientRect().top + main.clientHeight * 0.55) p.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }));
}
const ends = (list) => { if (list?.length) toast(list.join('. '), { label: 'OK', run: () => {} }); };
function beginTurn(id) {
  const t = F.byId(id);
  ends(F.startTurn(id));
  ui.sf = null; ui.sfLast = null;
  if (t.pc) { state.voice.who = state.voice.doer = `pc:${t.pc}`; save('voice'); SW.play().active = t.pc; }
  if (!F.isSwarm(t) && !F.byId(id).plan) choose(t, 'attack'); else emit();
  toPanel();
}
/** Pick an action, with the most likely choices filled in. */
function choose(t, act) {
  const s = pickState(t);
  Object.assign(s, { act, pick: [], key: '', form: null, acc: 0, dmg: 0, mp: null, roll: 0, dice: undefined, safe: false, multi: false, all: false, feats: [], stones: [], stoneMp: null });
  if (act === 'attack' && t.pc) s.key = weapons(t)[0]?.id || '';
  if (act === 'spell' && !t.pc) s.skill = F.skillsOf(t).findIndex((x) => x.magic);
  suggest(t, s);
  emit();
}
/** Enemies get a random target. A character with one enemy in reach gets that one, and an area takes everyone in it. */
function suggest(t, s) {
  const x = chosen(t, s);
  s.pick = [];
  if (!x || !x.max) return;
  const list = F.targets(t, { ...x.r, area: x.area }, s.all).filter((y) => !F.down(y));
  const foes = list.filter((y) => y.side !== t.side);
  if (x.area) {
    const at = foes.find((y) => y.area === 'front') ? 'front' : foes[0]?.area;
    const inside = list.filter((y) => y.area === at && y !== t);
    s.pick = shuffled(inside).slice(0, x.max).map((y) => y.id);
  } else if (x.e && t.pc && !F.resists(x.e, t, foes[0] || t)) s.pick = []; // a spell for friends: you choose
  else if (!t.pc) { const y = F.randomTarget(t, x.r); if (y) s.pick = [y.id]; }
  else if (foes.length === 1 && !x.heals) s.pick = [foes[0].id];
}
/** Fill the panel in with what the enemy is about to do. */
function fill(t, p) {
  const act = { attack: 'attack', skill: 'skill', spell: 'spell' }[p.do];
  if (!act) { choose(t, 'attack'); return; }
  choose(t, act);
  const s = pickState(t);
  if (act === 'attack') s.far = p.far;
  if (act === 'skill') s.form = formOf(F.skillsOf(t)[p.i]);
  if (act === 'spell') { s.skill = p.i; s.key = p.key; }
  s.pick = [...p.ids];
}
/** A skill with its numbers, ready to change. */
function formOf(k) {
  const form = k?.act ? { ...k.act, text: k.text } : { name: k?.name || 'Skill', text: k?.text || '', sv: 0, kind: 'will', half: false, damage: '', magic: true, range: '2(30m)', own: true };
  form.area = F.wide(k?.text);
  return form;
}
const shuffled = (list) => list.map((x) => [crypto.getRandomValues(new Uint32Array(1))[0], x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
const now = () => F.byId(F.fight()?.turn);

/** Going over what a turn allows only takes a yes. */
const goAhead = async (t, kind) => { const why = F.tooMuch(t, kind); return !why || askConfirm(`${why} If a feat, a skill or your own ruling allows it, go ahead.`, 'Do it anyway'); };

async function rollIt() {
  const t = now(); const s = pickState(t); const x = chosen(t, s);
  const list = x.max === 0 ? [t] : s.pick.map(F.byId).filter((y) => reachable(t, s, x).includes(y));
  if (x.max && list.length > x.max && !x.many) { toast(`Up to ${plural(x.max, 'target')}`); return; }
  const mp = mpFor(s, x, list.length);
  const feats = x.chosen || [];
  const paid = payment(t, s, x, mp);
  if (paid && !U.canPay(F.pcOf(t).build, mp, paid.list)) { toast(paid.all.length && !paid.picked.length ? 'Not enough MP. Pick a Mako Stone to pay with' : 'Not enough MP'); return; }
  const o = { acc: s.acc, dmg: s.dmg, safe: s.safe, mp, feats, stones: paid?.list || [] };
  const over = feats.length ? F.tooManyFeats(t, feats) : '';
  if (over && !await askConfirm(`${over} If your own ruling allows it, go ahead.`, 'Do it anyway')) return;
  if (!await goAhead(t, x.w ? 'attack' : t.pc ? F.spellTakes(x.e) : x.act.does)) return;
  const r = attempt(() => {
    if (t.pc && x.w) {
      if (x.heals) return F.shootHeal(t, x.w, x.bullet, list[0], o);
      const crit = num(x.bullet?.rolls[0].crit.replace('±', ''), 0);
      return F.attack(t, x.w, x.r, list, { ...o, power: x.power, name: x.bullet ? `${x.w.name}, ${x.bullet.name}` : x.w.name, type: x.type, crit: Math.abs(crit) < 5 ? crit : 0, theirDice: s.dice });
    }
    if (t.pc) return F.cast(t, x.e, x.r, list, { ...o, roll: s.roll, theirDice: s.dice });
    const act = s.form ? { ...x.act, sv: num(s.form.sv), mp: num(s.form.mp) } : { ...x.act, mp: x.many ? (x.act.mp || 0) * list.length : x.act.mp };
    return F.strike(t, act, x.r, list, { ...o, dice: s.dice });
  });
  if (!r) return;
  Object.assign(s, { act: '', pick: [], form: null });
  show(r);
}

export const actions = {
  ...composerActions,
  ...lineActions((r) => show(r)), ...fightActions,
  sfOpen: () => { ui.swTab = 'fight'; top(); emit(); },
  sfStart: () => { F.start(); ui.swTab = 'fight'; ui.sf = ui.sfLast = null; top(); emit(); },
  /** From a quest: its enemies are filled in. */
  sfQuest: (el, foes) => {
    const out = F.start(foes, true);
    if (out.length) toast(`No room for ${out.map((f) => f.name).join(', ')}. Up to ${F.MAX_SIDE} on a side.`);
    ui.swTab = 'fight'; ui.sf = ui.sfLast = null; top(); emit();
  },
  sfCancel: async () => { if (!F.sideOf('foe').length || await askConfirm('Leave this fight?', 'Leave')) leave(); },
  sfStep: (el) => { F.toStep(el.dataset.id); top(); },
  sfPc: (el) => F.togglePc(el.dataset.id),
  sfAdd: (el) => { if (!F.addMonster(el.dataset.id)) toast(`No room: up to ${F.MAX_SIDE} on a side`); },
  sfDrop: (el) => F.dropGroup(el.dataset.id),
  sfShard: (el) => { const g = F.groups().find((x) => x.id === el.dataset.id); F.setShards(g.id, g.tokens.reduce((n, t) => n + t.shards, 0) + +el.dataset.d); },
  sfToBefore: () => { R.atStart(); F.toStep('before'); top(); },
  sfKnow: (el) => { const r = F.knowledge(el.dataset.id, M.byId(el.dataset.mon)); toast(`${r.value}: ${r.text}${r.auto === 'failure' ? `, +${SW.XP_PER_FAIL} XP` : ''}`); },
  sfReveal: (el) => { M.reveal(M.byId(el.dataset.mon), { stats: true, weak: true }); emit(); },
  sfHide: (el) => { state.settings.swHideStats = el.checked; save('settings'); emit(); },
  sfInit: () => F.rollInitiative(),
  sfFirst: (el) => F.setFirst(el.dataset.id),
  sfToPlace: () => { AR.placeFoes(); F.toStep('place'); top(); },
  sfPlace: (el) => F.place(F.byId(el.dataset.id), el.dataset.area),
  sfBegin: () => { F.begin(); ui.sf = ui.sfLast = null; top(); },

  // ---------- enemies with a personality (swtactics.js) ----------
  tacticsSwitch: (el) => TAC.setOn(el.checked),
  ...rareActions,
  stMood: (el) => openMood(el.dataset.id),
  stAgain: () => { const t = now(); ui.sf = null; TAC.rethink(t.id); toPanel(); },
  arPump: (el) => { const t = now(); goAhead(t, 'other').then((ok) => { if (ok) { F.pump(t.id, el.dataset.id); ui.sf = null; emit(); } }); },
  arCheer: (el) => F.cheer(+el.dataset.d),
  arAim: (el) => F.aim(el.dataset.id),
  stOwn: () => { const t = now(); const p = t.plan; TAC.forget(t.id); fill(t, p); emit(); },
  stDo: async () => {
    let t = now(); const p = t.plan; const { id } = t;
    if (['leave', 'back', 'hold'].includes(p.do)) { ends(F.backOff(id, p.do)); ui.sf = ui.sfLast = null; emit(); return; }
    const kind = { prep: 'other', pump: 'other', heal: 'cast' }[p.do];
    if (kind && !await goAhead(t, kind)) return;
    if (p.do === 'pump') { F.pump(id, p.id); ui.sf = null; emit(); return; }
    if (p.do === 'prep') { F.prepare(t); ui.sf = null; emit(); return; }
    if (p.do === 'hand') { if (await goAhead(t, 'other')) { F.byHand(id, p.name); ui.sf = null; emit(); } return; }
    if (p.do === 'heal') { const r = attempt(() => F.mend(id, p.key, p.ids[0])); if (r) show(r); return; }
    if (p.move && t.area !== p.move) { F.move(t, p.move); t = now(); pickState(t).went = true; }
    if (p.do === 'advance') { TAC.forget(id); ui.sf = null; emit(); return; }
    if (p.cover) { F.coverFriend(id, p.cover); t = now(); }
    fill(t, p);
    await rollIt();
  },

  sfToken: (el) => openToken(el.dataset.id),
  sfTurn: (el) => beginTurn(el.dataset.id),
  sfPass: () => { ends(F.endSide()); ui.sf = ui.sfLast = null; emit(); },
  sfDone: () => { ends(F.endTurn()); ui.sf = null; emit(); },
  sfUndo: () => { F.undo(); ui.sf = ui.sfLast = ui.sg = null; emit(); },
  sfField: () => { ui.sfField = !ui.sfField; }, // the browser opens/closes it; we just remember
  sfWrite: () => { ui.sfWrite = !ui.sfWrite; emit(); if (ui.sfWrite) toPanel(); },
  sfMenu: () => openMenu(),
  sfEnd: () => openEnd(),
  sfClose: () => { const { quest, job, line, arena, over, away } = F.fight(); F.cancel(); ui.sfLast = ui.sf = ui.sg = null; ui.swTab = quest || line || arena ? 'quest' : 'rolls'; if (line) { ui.questTab = 'line'; ui.slMap = null; if (line.pro) PRO.fought(line, over); else T.fought(line, over, away); } if (arena) { ui.questTab = 'arena'; AR.fought(arena, over); } if (job) fightEnded(job, over?.how); top(); emit(); },

  sfAct: (el) => { const t = now(); const s = pickState(t); if (s.act === el.dataset.id && !s.form) { s.act = ''; emit(); } else choose(t, el.dataset.id); },
  sfKey: (el) => { const t = now(); const s = pickState(t); Object.assign(s, { key: el.dataset.id, bullet: null, mp: null, roll: 0, stones: [], stoneMp: null }); suggest(t, s); emit(); },
  sfPassword: (el) => { const t = now(); F.password(t.id, el.dataset.uid, el.dataset.id); },
  sfBullet: (el) => { const t = now(); const s = pickState(t); s.bullet = el.dataset.id; s.mp = null; suggest(t, s); emit(); },
  sfAnyFar: () => { pickState(now()).anyFar = true; emit(); },
  sfFar: (el) => { const t = now(); const s = pickState(t); s.far = +el.dataset.id; suggest(t, s); emit(); },
  sfPick: (el) => {
    const t = now(); const s = pickState(t); const { id, many } = el.dataset;
    const x = many ? null : chosen(t, s);
    if (many || x.area || several(s, x)) s.pick = s.pick.includes(id) ? s.pick.filter((y) => y !== id) : [...s.pick, id];
    else s.pick = [id];
    s.mp = s.mp != null && x?.many ? null : s.mp;
    emit();
  },
  sfFeat: (el) => {
    const t = now(); const s = pickState(t); const { id } = el.dataset;
    const have = chosen(t, s).chosen;
    if (have.includes(id)) s.feats = have.filter((y) => y !== id);
    else {
      const keep = have.filter((y) => !Feats.clash(y, id));
      s.feats = keep.length && F.tooManyFeats(t, [...keep, id]) ? [id] : [...keep, id];
    }
    s.mp = null;
    const x = chosen(t, s);
    if (!x.area && !several(s, x)) s.pick = s.pick.slice(0, 1); else if (x.max) s.pick = s.pick.slice(0, x.many ? undefined : x.max);
    if (!s.pick.length) suggest(t, s);
    emit();
  },
  sfDeclare: async (el) => {
    const t = now(); const { id, on, stat } = el.dataset;
    const major = B.featById(id).kind === 'major';
    if (major && !await goAhead(t, 'other')) return;
    const why = major ? '' : F.tooManyFeats(t, [id]);
    if (why && !await askConfirm(`${why} If your own ruling allows it, go ahead.`, 'Do it anyway')) return;
    F.declareTurn(t.id, id, { on, stat }); ui.sf.act = ''; emit();
    toast(`${featName(id)} declared`);
  },
  sfStone: async (el) => {
    const t = now(); const s = pickState(t); const { id } = el.dataset; const c = F.pcOf(t);
    const g = U.findAt(c.build, id);
    if (U.stoneOf(g).full == null && !await askPoints(c, g)) return;
    const have = s.stones || [];
    s.stones = have.includes(id) ? have.filter((x) => x !== id) : [...have, id].slice(-U.stoneLimit(c.build));
    s.stoneMp = null;
    emit();
  },
  sfItem: async () => {
    const t = now(); const s = pickState(t); const { use, g } = chosen(t, s);
    const on = F.itemTargets(t, use).find((y) => s.pick.includes(y.id)) || t;
    const far = F.outOfReach(t, g);
    if (far && !await askConfirm(`${far} If your own ruling allows it, go ahead.`, 'Do it anyway')) return;
    if (!F.quickPotion(t, use, on) && !await goAhead(t, 'other')) return;
    if (use.take === 'herb' && !await askConfirm('Herbs take 10 minutes, so by the book they are for after the fight. If your own ruling allows it, go ahead.', 'Do it anyway')) return;
    const r = attempt(() => F.useItem(t, g.uid, on, { more: s.dmg }));
    if (!r) return;
    Object.assign(s, { act: '', pick: [], key: '' });
    show(r);
  },
  sfHand: async (el) => {
    const t = now(); const s = pickState(t); const { g, use } = chosen(t, s); const to = F.byId(el.dataset.id);
    if (!await goAhead(t, 'other')) return;
    F.handOver(t.id, g.uid, to.id);
    Object.assign(s, { act: '', pick: [], key: '' }); emit();
    toast(`${to.name} can take ${use.item.name} on their next turn`);
  },
  sfTake: (el) => { F.receive(el.dataset.id); toast('Taken. It is in their own gear now'); },
  sfCarrier: (el) => I.setCarrier(el.dataset.id),
  sfFate: () => askFate(F.fates(), (x) => { const r = F.changeFate(x); if (r?.lines && F.fight().step === 'on') show(r); else emit(); }),
  sfRandom: () => { const t = now(); const s = pickState(t); const y = F.randomTarget(t, chosen(t, s).r); if (y) s.pick = [y.id]; emit(); },
  sfAll: (el) => { ui.sf.all = el.checked; emit(); },
  sfArea: (el) => { const s = ui.sf; s.form.area = el.checked; if (!el.checked) s.pick = s.pick.slice(0, 1); emit(); },
  sfMulti: (el) => { ui.sf.multi = el.checked; if (!el.checked) ui.sf.pick = ui.sf.pick.slice(0, 1); emit(); },
  sfSafe: (el) => { ui.sf.safe = el.checked; emit(); },
  sfDice: (el) => { ui.sf.dice = el.checked; emit(); },
  sfNum: (el) => {
    const s = ui.sf; const { k } = el.dataset;
    if (k === 'stoneMp') { const t = now(); const x = chosen(t, s); const p = payment(t, s, x, mpFor(s, x, s.pick.length)); s.stoneMp = Math.max(0, Math.min(p.max, p.n + +el.dataset.d)); }
    else if (k === 'mp') { const x = chosen(now(), s); s.mp = Math.max(0, mpFor(s, x, s.pick.length) + +el.dataset.d); } else s[k] += +el.dataset.d;
    emit();
  },
  sfRollNo: (el) => { const s = ui.sf; s.roll = +el.dataset.i; const x = chosen(now(), s).e.rolls[s.roll]; if (x.mp) s.mp = x.mp; emit(); },
  sfRoll: () => rollIt(),
  sfForm: (el) => {
    const t = now(); const s = pickState(t); const { i } = el.dataset;
    if (i === '-1') { s.form = null; emit(); return; }
    const k = F.skillsOf(t)[+i];
    s.form = formOf(k);
    suggest(t, s); if (!s.form.area && s.pick.length > 1) s.pick = s.pick.slice(0, 1);
    emit();
  },
  sfUse: (el) => { F.write(`uses ${F.skillsOf(now())[+el.dataset.i].name}`); toast('Written in the log'); },
  sfMove: async (el) => { const t = now(); if (!await goAhead(t, el.dataset.full ? 'full' : 'move')) return; F.move(t, el.dataset.id, { full: !!el.dataset.full }); const s = pickState(t); s.act = ''; s.went = true; emit(); },
  sfPrep: async () => { if (!await goAhead(now(), 'other')) return; F.prepare(now()); ui.sf.act = ''; emit(); },
  sfFx: () => openFx([...ui.sf.pick], now().id),
  sfNote: () => { const text = (ui.drafts.sfOther || '').trim(); if (!text) return; F.write(text); ui.drafts.sfOther = ''; ui.sf.act = ''; emit(); },
};

/** The numbers of a skill you fill in yourself. */
export function onChange(el) {
  const k = el.dataset.sf;
  const f = ui.sf?.form;
  if (!k || !f) return;
  f.own = true; // keeps its numbers open
  f[k] = k === 'half' || k === 'magic' ? !!el.value : el.value;
  emit();
}
