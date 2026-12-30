// =============================================================
// views/swprologue.js — Travel in Daemon's Line: the Prologue (v0.8.68)
// -------------------------------------------------------------
// The step you are in, your objective, and the way back for a trip that
// began too early. Shows a page and what the app does there; what
// happens stays in the book until you get to it. Rules in ../swprologue.js.
//   ui.drafts['spRing:<character>:<n>']: the ability picked for a ring
//   ui.spHelp: how many helpers come along (not saved)
// =============================================================

import { ui, emit } from '../state.js';
import { esc, sheet, closeSheet, toast, askConfirm } from '../ui.js';
import * as B from '../swbuilder.js';
import * as F from '../swfight.js';
import * as T from '../swline.js';
import * as C from '../swcity.js';
import * as PRO from '../swprologue.js';
import * as along from './swalong.js';
import { guardButton, toFight } from './swswarm.js';
import { btn, wide, small, page, dice } from './swcity.js';

const { G } = C;
const hint = (text) => `<span class="muted small">${text}</span>`;
const STEPS = [['aim', 'Objective'], ['quest', 'Departure'], ['in', 'Shallow Abyss'], ['after', 'Reward']];

export function render(t, { clock, party }) {
  const d = PRO.data();
  const step = d ? t.pro.step : '';
  return `<div class="sl-grid"><div><section class="card" id="sl-now"><div class="row spread"><h3>📖 Prologue</h3><span class="sl-tools">${clock}</span></div>
    <p class="muted small sf-steps">${STEPS.map(([k, l]) => (k === step ? `<b>${l}</b>` : l)).join(' › ')}</p>
    ${d ? { aim, quest, in: inside, after }[step](t, d) : small('Import the newest private data file to go on.')}</section></div>
    <div class="sl-side">${party}${along.strip()}<section class="card">${t.objective && step !== 'aim' ? aimRow(t) : ''}<p class="small"><b>★ ${C.stars()}</b></p>${wide('spSkip', 'Skip the rest of the Prologue')}</section></div></div>`;
}

// ---------- the steps ----------
function aim(t, d) {
  const x = t.objective;
  return `<p>Read ${page(d.p)}. Why are you on the way?</p>
    ${x ? aimRow(t) : wide('spAim', '🎲 Roll 1d', '', 'primary')}
    ${x ? '' : PRO.aims().map((a, i) => wide('spAim', `${i + 1}. ${esc(a.n)}<br>${hint(esc(a.note))}`, `data-i="${i}"`)).join('')}
    ${x ? `${small('Undo takes it back if you want another one.')}${wide('spQuest', 'Go on ›', '', 'primary')}` : small('Roll, or choose one. It is for the whole party.')}`;
}

function quest(t, d) {
  const each = PRO.ringsEach(); const who = PRO.ringed(); const most = PRO.helpers();
  const n = Math.min(most, ui.spHelp ?? 0);
  return `<p>Read on to the introduction quest (${page(d.quest)}).</p>
    ${t.pro.rings ? small('✓ Rings handed out. Put them on under Gear, on each sheet.') : who.length ? `<h4>${each > 1 ? `${each} rings` : 'A ring'} for everyone</h4>${small('Ability-Enhancing Rings: +1 to the ability you pick. Two rings for the same ability don’t add up.')}
      ${who.map((c) => `<div class="sw-fields">${Array.from({ length: each }, (_, i) => `<label>${esc(c.name)}${each > 1 ? `, ring ${i + 1}` : ''}<select data-draft="spRing:${esc(c.id)}:${i}">${PRO.ABILITIES.map(([k, l]) => `<option value="${k}" ${picked(c, i) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`).join('')}</div>`).join('')}
      ${wide('spRings', 'Take the rings')}` : ''}
    ${most ? `<h4>Take ${esc(d.help.n.toLowerCase())}s along?</h4><div class="segmented">${[0, 1, 2].filter((k) => k <= most).map((k) => `<button class="${n === k ? 'on' : ''}" data-act="spHelp" data-id="${k}" aria-pressed="${n === k}">${k || 'None'}</button>`).join('')}</div>
      ${small(`They fight on your side, and you act for them. Each counts as a character, so fights can get harder too (${page(d.quest)}).`)}` : ''}
    ${wide('spEnter', 'Into the Shallow Abyss ›', '', 'primary')}`;
}
const picked = (c, i) => ui.drafts[`spRing:${c.id}:${i}`] || PRO.ABILITIES[i][0];

function inside(t, d) {
  if (t.pro.lost || !T.travelers().length) {
    return `<h3>The fight is lost</h3><p class="small">By the book everyone dies (p. 24). The Guild brings you back, and each of you owes ${G(10000)}. Then the Shallow Abyss starts again, with everything in it as it was.</p>${wide('spAgain', '🎲 Bring us back', '', 'primary')}
      ${small('Did the fight go differently? Undo takes this back.')}`;
  }
  const ready = B.builtPcs().length;
  const fights = F.fight() ? wide('sfOpen', '⚔️ Back to the fight', '', 'primary') : !ready ? small('A fight needs a character with a finished sheet.')
    : `${t.pro.swarm ? small(t.pro.swarm === 'won' ? '✓ You won the Combat Event.' : 'The Combat Event is over.') : wide('spFight', `⚔️ A Combat Event ${hint('when the scene sends you into one')}`, 'data-id="swarm"')}
      ${wide('spFight', `⚔️ A battle ${hint('when the scene says that one begins')}`, 'data-id="boss"', 'primary')}`;
  const team = PRO.team(t);
  return `<p>Read ${page(d.scene)}, from its first scene on. This Shallow Abyss is only a Central Area, so there is no roll for an Outer Area.</p>
    ${fights}
    ${small('The app fills in the enemies for your number of characters.')}
    ${team.length ? `<h4>With you</h4>${team.map((x) => `<div class="row spread sl-row"><span><b>${esc(x.name)}</b> ${hint(x.down ? 'fell' : `HP ${x.hp}/${x.maxHp}`)}</span>${x.hp < x.maxHp ? btn('spMend', 'Full HP', `data-id="${x.i}"`) : ''}</div>`).join('')}` : ''}
    <div class="chip-row">${guardButton()}${F.fight() ? '' : btn('spWon', 'We won the battle without the app')}</div>`;
}

function after(t, d) {
  const { g, stars, relic, shard } = d.reward;
  return `<p>Read ${page(d.after)}, from where the scene sends you to the end of the Prologue. Then take what you earned:</p>
    <ul class="small"><li>${G(g)} for the party</li><li>${stars}★</li><li>${shard[1]} Abyss Shards</li><li>${esc(relic)}</li></ul>
    ${wide('spFinish', `Take it and go on to ${esc(T.placeName('A'))} ›`, '', 'primary')}
    ${small(`Travel then begins on day 1, in the daytime (${page(T.book().pages.start)}).`)}`;
}

// ---------- the objective ----------
function aimRow(t) {
  const x = t.objective;
  return `<div class="sl-event"><span class="muted small">Your objective${x.die ? ` · ${dice([x.die])}` : ''} · ${page(x.p)}</span><br><b>${esc(x.n)}</b><br><span class="small">${esc(x.note)}</span></div>`;
}
/** On the Quests and ★ card. */
export function aimLine(t) {
  if (!PRO.data()) return '';
  const x = t.objective;
  if (!x) return `<div class="chip-row">${btn('spPick', '🎯 Choose your objective')}</div>`;
  const prize = x.g ? G(x.g) : x.dice ? `${x.dice[0]}d × ${G(x.dice[1])}` : '';
  const no = PRO.missing(t);
  const open = [no.areas.length && `Shallow Abyss still open: ${no.areas.map((n) => esc(t.known[n] ? T.area(n).n : `Area ${n}`)).join(', ')}`, no.relics && `${no.relics} more relic${no.relics > 1 ? 's' : ''}`].filter(Boolean).join(' · ');
  return `<div class="sl-row"><b>🎯 ${esc(x.n)}</b> ${hint(page(x.p))}<br>${hint(esc(x.note))}
    ${x.done ? `<br><span class="small">✓ Achieved on day ${x.done}${x.next ? `. Read ${page(x.next)}` : ''}</span>` : `${open ? `<br>${hint(open)}` : ''}${PRO.late(t) ? `<p class="warn small">Day ${x.by} has passed. The penalty is ${G(x.fine)} (${page(x.p)}).</p>` : ''}
      <div class="chip-row">${open ? '' : btn('spDone', `Achieved${prize ? `: take ${prize}` : ''}`)}${PRO.late(t) ? btn('spFine', `Pay ${G(x.fine)}`) : ''}</div>`}</div>`;
}
function openAims() {
  const el = sheet('Your objective', `${small(`From the Prologue, ${page(PRO.data().p)}. One for the whole party.`)}<button class="wide primary" data-i="">🎲 Roll 1d</button>
    ${PRO.aims().map((a, i) => `<button class="wide" data-i="${i}">${i + 1}. ${esc(a.n)}<br>${hint(esc(a.note))}</button>`).join('')}`);
  el.addEventListener('click', (e) => { const i = e.target.closest('[data-i]')?.dataset.i; if (i == null) return; closeSheet(); PRO.choose(i === '' ? null : +i); });
}

/** For a trip that began before the Prologue was in the app. */
export const backCard = (t) => (PRO.canGoBack(t) ? `<section class="card"><p class="small">The app can now take you through the Prologue. You keep your characters, ★ and supplies, and come back here at its end.</p>${wide('spBack', '📖 Play the Prologue first')}</section>` : '');

export const actions = (then) => ({
  spBegin: then(() => PRO.begin()),
  spBack: then(() => PRO.goBack()),
  spAim: then((el) => PRO.choose(el.dataset.i == null ? null : +el.dataset.i)),
  spQuest: then(() => PRO.toQuest()),
  spRings: then(() => { const n = PRO.ringsEach(); PRO.giveRings(Object.fromEntries(PRO.ringed().map((c) => [c.id, Array.from({ length: n }, (_, i) => picked(c, i))]))); }),
  spHelp: (el) => { ui.spHelp = +el.dataset.id; emit(); },
  spEnter: async () => {
    if (!PRO.now()?.rings && PRO.ringed().length && !await askConfirm('Go in without the rings?', 'Go in')) return;
    PRO.enter(ui.spHelp ?? 0); document.getElementById('main').scrollTop = 0;
  },
  spFight: (el) => toFight(...PRO.setup(el.dataset.id)),
  spMend: (el) => PRO.mend(+el.dataset.id),
  spWon: async () => { if (await askConfirm(`You won the battle outside the app? You get ${PRO.data().boss.stars}★.`, 'We won')) PRO.won(); },
  spAgain: then(() => PRO.again()),
  spFinish: then(() => { PRO.finish(); toast('Travel begins'); }),
  spSkip: async () => { if (await askConfirm(`Skip to ${T.placeName('A')}? The app hands out nothing from the steps you leave out. Undo brings you back.`, 'Skip')) PRO.skip(); },
  spPick: () => openAims(),
  spDone: then(() => PRO.achieved()),
  spFine: then(() => { if (PRO.payFine() === false) toast('The party has too little money'); }),
});
