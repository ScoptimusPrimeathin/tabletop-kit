// =============================================================
// views/swswarm.js — Daemon's Line on the fight and Travel screens
// -------------------------------------------------------------
// Starting a Combat Event, its turn, the Escape Check and the Guardian
// Fellows. Numbers in ../swswarm.js, dice in ../swfight.js.
//   ui.sg (not saved): { n (guardian), i (chosen action), pick: [token ids] }
//   ui.sfMagic: Magic Power for a spell the book gives none for
// =============================================================

import { openGuard, tell } from './swfellow.js';
import { stoneChips, pickStone } from './swalong.js';
import { stones, split } from '../swalong.js';
import * as U from '../swuse.js';
import { ui, emit } from '../state.js';
import { esc, sheet, closeSheet, toast } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as M from '../swmonsters.js';
import * as F from '../swfight.js';
import * as S from '../swswarm.js';
import * as T from '../swline.js';

const btn = (act, label, data = '', cls = '') => `<button class="chip ${cls}" data-act="${act}" ${data}>${label}</button>`;
const top = () => { document.getElementById('main').scrollTop = 0; };

// ---------------------------------------------------------------
// The Travel screen
// ---------------------------------------------------------------
/** Go to the fight screen with these enemies. line: see swfight.js. */
export function toFight(foes, line) {
  F.start(foes, false, null, line);
  ui.swTab = 'fight'; ui.sf = ui.sfLast = ui.sg = null; top(); emit();
}
/** Under an event that is a Combat Event. */
export function eventButton(t) {
  const { fight } = t.event;
  if (t.fought) return `<br><span class="small">${{ won: 'You won the Combat Event.', fled: 'You got away.' }[t.fought] || 'The Combat Event is over.'}</span>`;
  if (!fight || !B.builtPcs().length || !M.byId(fight)) return '';
  return `<div class="sl-fight">${F.fight() ? btn('sfOpen', '⚔️ Back to the fight', '', 'primary') : btn('slSwarm', '⚔️ Play this Combat Event', `data-id="${esc(fight)}"`, 'primary')}</div>`;
}
/** For the Combat Events of scenes and Shallow Abysses: by page, so that nothing is given away. */
export const pageButton = () => (S.swarms().length && B.builtPcs().length && !F.fight() ? btn('slPage', '⚔️ Combat Event') : '');
function openPage() {
  const el = sheet('Combat Event', `<p class="small">When a scene in the book sends you into one.</p><label>On which page are its numbers?<input type="number" inputmode="numeric" id="ss-page"></label><div id="ss-found"></div>`);
  const draw = () => {
    const p = el.querySelector('#ss-page').value; const found = S.swarms().filter((s) => s.p === +p);
    el.querySelector('#ss-found').innerHTML = found.map((s) => `<button class="mon-row" data-swarm="${s.id}"><span class="mon-level">${s.level}</span><b>${esc(s.n)}</b></button>`).join('') || (p ? `<p class="muted small">No Combat Event has its numbers on p. ${esc(p)}.</p>` : '');
  };
  el.addEventListener('input', draw);
  el.addEventListener('click', (e) => { const id = e.target.closest('[data-swarm]')?.dataset.swarm; if (id) { closeSheet(); toFight([{ id }], { swarm: id, name: M.byId(id).name }); } });
}
/** The way to their tables, once there is one. */
export const guardButton = () => (S.met().length ? btn('slGuards', '🌟 Guardian Fellows') : '');
const FACES = [['1–2', [7, 6]], ['3–4', [8, 5]], ['5', [9, 4]], ['6', [10, 3]]];
function openGuards(rolled = null) {
  const al = S.partyLevel();
  const el = sheet('Guardian Fellows', S.met().map((g) => {
    const mine = rolled?.n === g.n ? rolled.die : 0;
    return `<section class="ss-guard"><div class="row spread"><h3>${esc(g.n)}</h3><span class="chip-row"><button class="chip" data-card="${esc(g.n)}">Open card</button><button class="chip" data-roll="${esc(g.n)}">🎲 Roll 1d${mine ? `: <b>${mine}</b>` : ''}</button></span></div>
      <p class="muted small">${esc(g.about)} · level ${al} · ${S.maxMp(g, al)} MP · p. ${g.p}</p>
      ${FACES.map(([face, rs]) => { const on = mine && S.rowOf(mine)[0] === rs[0]; return `<div class="ss-row ${on ? 'on' : ''}"><b>${face}</b><span>${S.acts(g, al, rs).map((a) => `<span class="ss-act"><b>${esc(a.n)}</b> <span class="muted small">${esc(S.words(a, al))}</span>${a.line ? `<br><span class="small"><i>“${esc(a.line)}”</i></span>` : ''}</span>`).join('') || '<span class="muted small">nothing</span>'}</span></div>`; }).join('')}</section>`;
  }).join('') + `<p class="muted small">They only help inside a Shallow Abyss, while someone wears one of their relics (p. 25)${T.trip()?.pro ? ', except in the Prologue' : ''}. Actions of other relics show up once you have ticked those.</p>`);
  el.addEventListener('click', (e) => { const own = e.target.closest('[data-card]')?.dataset.card; if (own) { openGuard(own); return; } const n = e.target.closest('[data-roll]')?.dataset.roll; if (n) openGuards({ n, die: 1 + Math.floor(crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 * 6) }); });
}

// ---------------------------------------------------------------
// The fight screen
// ---------------------------------------------------------------
/** While setting up: who comes along. */
export function guardSetup() {
  const f = F.fight(); const met = S.canFlee() ? S.met() : [];
  if (!met.length || f.quest || f.job) return '';
  const most = S.most(F.sideOf('pc').length);
  return `<section class="card"><h3>Guardian Fellow <span class="muted small">up to ${most}</span></h3>
    <div class="chip-row">${met.map((g) => { const on = f.guards?.find((x) => x.n === g.n); return btn('sgPick', `${on ? '✓ ' : ''}${esc(g.n)}${on ? ` · ${on.mp}/${on.max} MP` : ''}`, `data-id="${esc(g.n)}" aria-pressed="${!!on}"`, on ? 'primary' : ''); }).join('')}
    ${(f.guards || []).filter((g) => g.mp < g.max).map((g) => btn('sgFull', `${esc(g.n)}: full MP`, `data-id="${esc(g.n)}"`)).join('')}</div>
    <p class="muted small">Only inside a Shallow Abyss, and the same one until you leave it (p. 20 and 26). ${f.line?.pro ? '' : 'Someone has to wear one of their relics.'}</p></section>`;
}
/** What a Combat Event is like, for the setup. */
export function swarmFacts(m) {
  const s = m.swarm; const n = F.heads();
  return `<p class="small">Might <b>${S.might(s, n)}</b> against ${n} character${n === 1 ? '' : 's'} · Evasion, Fortitude and Willpower ${s.v} · Defense ${s.def} · Damage 2d+${s.dmg}</p>
    ${s.text ? `<p class="small">${esc(s.text)}</p>` : ''}<p class="muted small">It counts as one enemy. Damage lowers its Might, and wide attacks and spells do double damage (p. 22).</p>`;
}

/** The enemy's turn in a Combat Event. */
export function swarmPanel(t) {
  const s = F.monOf(t).swarm;
  const who = s.targets === 'each' ? 'Rolls who is hit' : s.targets === 1 ? 'Picks someone at random' : `Picks up to ${s.targets === 'half' ? 'half of 1d' : s.targets} at random`;
  return `<section class="card sf-turn"><div class="row spread"><h3>👹 ${esc(t.name)}'s turn</h3><button class="chip primary" data-act="sfDone">End turn</button></div>
    ${s.text ? `<p class="small">${esc(s.text)}</p>` : ''}
    ${t.did?.attack ? '' : `${s.cast && s.cast.mp == null ? `<label>Magic Power of ${esc(s.cast.n)} <span class="muted small">The book gives none. Blank = only say who it hits</span><input type="number" inputmode="numeric" data-draft="sfMagic" value="${esc(ui.drafts.sfMagic || '')}"></label>` : ''}
    <button class="wide primary" data-act="ssAttack">🎲 Attack <span class="small">2d+${s.dmg}, can’t be evaded</span></button><p class="muted small">${who}. Defense counts.</p>`}</section>`;
}

const face = (g) => (g.npc ? '🤝' : '🌟');
/** Fellows that can still act this round, guardians or not. */
export const guardChips = () => F.guardsLeft().map((g) => btn('sgTurn', `${face(g)} ${esc(g.n)}`, `data-id="${esc(g.n)}"`, 'sf-big')).join('');
export const guardTurn = () => { const g = F.guardsLeft().find((x) => x.die) || F.guardsLeft().find((x) => x.n === ui.sg?.n); return g ? guardPanel(g) : ''; };
function guardPanel(g) {
  const al = F.guardPlus(g); const head = `<div class="row spread"><h3>${face(g)} ${esc(g.n)}</h3>${g.max ? `<span class="muted small">${g.mp}/${g.max} MP</span>` : ''}</div>`;
  if (!g.die) return `<section class="card sf-turn">${head}<button class="wide primary" data-act="sgRoll" data-id="${esc(g.n)}">🎲 Roll 1d for the action</button>${btn('sgBack', '‹ Someone else first')}</section>`;
  if (ui.sg?.n !== g.n) ui.sg = { n: g.n, i: null, pick: [] };
  const s = ui.sg; const acts = F.guardActs(g);
  const a = acts[s.i]; const rocks = g.npc ? stones() : []; const most = Math.max(0, ...rocks.map((x) => U.stoneOf(x.g).left || 0));
  const block = (x) => (F.usedUp(g, x) ? 'used today' : F.guardCost(x, 1) > g.mp + most ? 'not enough MP' : ['hit', 'spell', 'weak'].includes(x.do) && !F.guardTargets(x).length ? 'nobody in reach' : '');
  const list = a ? F.guardTargets(a) : []; const pick = s.pick.filter((id) => list.some((x) => x.id === id));
  const cost = a ? F.guardCost(a, pick.length) : 0; const own = split(cost, rocks[s.stone]).own;
  return `<section class="card sf-turn">${head}<p class="small">Rolled <b>${g.die}</b>. ${acts.length > 1 ? 'Choose what to do.' : acts.length ? '' : 'Nothing in the table for that.'}${g.aim ? ' Aiming with Snipe.' : ''}</p>
    ${acts.map((x, i) => { const why = block(x); return `<button class="wide ${s.i === i ? 'primary' : ''}" data-act="sgAct" data-i="${i}" ${why ? 'disabled' : ''} aria-pressed="${s.i === i}">${esc(x.n)}<br><span class="small">${esc(tell(x, al))}${why ? ` · ${why}` : ''}</span>${x.line ? `<br><span class="small"><i>“${esc(x.line)}”</i></span>` : ''}</button>`; }).join('')}
    ${a && list.length ? `<div class="small">${F.guardMost(a) > 1 ? 'Targets' : 'Target'}${F.guardMost(a) > 1 && F.guardMost(a) < 99 ? `, up to ${F.guardMost(a)}` : ''}</div><div class="chip-row">${list.map((y) => { const v = F.vit(y); return btn('sgTarget', `${esc(y.name)}${y.pc ? ` <span class="small">${v.hp}/${v.maxHp}</span>` : ''}`, `data-id="${y.id}" aria-pressed="${pick.includes(y.id)}"`, `sf-big ${pick.includes(y.id) ? 'primary' : ''}`); }).join('')}</div>` : ''}
    ${a && cost && rocks.length ? `<div class="small">Pay with a stone you hand over?</div><div class="chip-row">${stoneChips(rocks, s.stone, 'data-act="sgStone"')}</div>` : ''}
    ${a && own > g.mp ? `<p class="warn small">That takes ${own} MP.</p>` : ''}
    ${a ? `<button class="wide primary" data-act="sgDo" ${(list.length && !pick.length) || own > g.mp ? 'disabled' : ''}>Do it${cost ? ` <span class="small">${own} MP${own < cost ? ` + ${cost - own} from the stone` : ''}</span>` : ''}</button>` : ''}
    <div class="chip-row">${btn('sgSkip', 'Do nothing', `data-id="${esc(g.n)}"`)}</div></section>`;
}

/** Below the list of who acts next. */
export function fleeButton() {
  if (!S.canFlee() || F.fight().side !== 'pc' || F.winner()) return '';
  const why = F.fleeBlock();
  return `<button class="wide" data-act="ssFlee" ${why ? 'disabled' : ''}>🏃 Escape <span class="muted small">${why || 'Escape Check, p. 23'}</span></button>`;
}
function openFlee(show) {
  const runners = F.alive('pc'); const fallen = F.sideOf('pc').filter((t) => !t.fled && !runners.includes(t) && !F.vit(t).dead);
  const level = Math.max(0, ...F.alive('foe').map((t) => F.monOf(t)?.level || 0));
  const el = sheet('Escape', `<p class="small">Everyone gets away, but a failed check costs HP: 2d + bonus against 2d + ${level}.</p>
    ${runners.map((t) => `<p class="small"><b>${esc(t.name)}</b> ${SW.signed(S.escapeParts(F.pcOf(t)).reduce((n, [, x]) => n + x, 0))}</p>`).join('')}
    ${fallen.map((t, i) => `<label>${esc(t.name)} can't walk<select data-fallen="${t.id}">${runners.map((r, j) => `<option value="${r.id}" ${i === j ? 'selected' : ''}>${esc(r.name)} carries them (−2)</option>`).join('')}<option value="" ${i >= runners.length ? 'selected' : ''}>Left behind: dies</option></select></label>`).join('')}
    <p class="muted small">Nobody can escape from a fight in a Shallow Abyss.</p><button class="wide primary" data-go>🎲 Escape</button>`);
  el.querySelector('[data-go]').addEventListener('click', () => {
    const carry = Object.fromEntries([...el.querySelectorAll('[data-fallen]')].map((x) => [x.dataset.fallen, x.value]));
    const by = Object.values(carry).filter(Boolean);
    if (new Set(by).size < by.length) { toast('One person can carry only one'); return; }
    closeSheet();
    try { show(F.escape(carry)); } catch (e) { toast(e.message); }
  });
}

// ---------- taps ----------
const guardNow = () => F.guardsLeft().find((g) => g.die);
export const actions = (show) => ({
  slSwarm: (el) => { const { id } = el.dataset; toFight([{ id }], { swarm: id, name: M.byId(id).name, event: true }); },
  slPage: () => openPage(),
  slGuards: () => openGuards(),
  ssAttack: () => { const mp = SW.num(ui.drafts.sfMagic, null); try { show(F.swarmTurn(F.fight().turn, { mp })); } catch (e) { toast(e.message); } },
  ssFlee: () => openFlee(show),
  sgPick: (el) => F.toggleGuard(el.dataset.id),
  sgFull: (el) => F.setGuardMp(el.dataset.id, Infinity),
  sgTurn: (el) => { ui.sg = { n: el.dataset.id, i: null, pick: [] }; ui.sfLast = null; emit(); },
  sgBack: () => { ui.sg = null; emit(); },
  sgRoll: (el) => { ui.sg = { n: el.dataset.id, i: null, pick: [] }; F.guardRoll(el.dataset.id); const g = guardNow(); if (g && F.guardActs(g).length === 1) pickAct(g, 0); },
  sgSkip: (el) => { ui.sg = null; F.guardSkip(el.dataset.id); },
  sgAct: (el) => { pickAct(guardNow(), +el.dataset.i); emit(); },
  sgTarget: (el) => {
    const s = ui.sg; const { id } = el.dataset; const most = F.guardMost(F.guardActs(guardNow())[s.i]);
    s.pick = s.pick.includes(id) ? s.pick.filter((x) => x !== id) : most === 1 ? [id] : [...s.pick, id].slice(-most);
    emit();
  },
  sgStone: (el) => pickStone(stones()[+el.dataset.i], () => { const s = ui.sg; if (s) s.stone = s.stone === +el.dataset.i ? null : +el.dataset.i; emit(); }),
  sgDo: () => { const g = guardNow(); const { i, pick, stone } = ui.sg; const x = g.npc ? stones()[stone] : null; try { const r = F.guardAct(g.n, i, pick, x ? { pc: x.c.id, uid: x.g.uid } : null); ui.sg = null; show(r); } catch (e) { toast(e.message); } },
});
/** Choose an action, with the likely targets filled in. */
function pickAct(g, i) {
  const a = F.guardActs(g)[i]; const list = F.guardTargets(a);
  const hurt = (t) => { const v = F.vit(t); return v.maxHp - v.hp; };
  const pick = a.do === 'cover' || (a.do === 'fx' && a.id) ? (list.length === 1 ? list : []) : a.do === 'heal' ? list.filter((t) => hurt(t) > 0).sort((x, y) => hurt(y) - hurt(x)) : a.do === 'fx' || a.area || list.length === 1 ? list : [];
  let n = Math.min(F.guardMost(a), pick.length);
  while (n > 1 && F.guardCost(a, n) > g.mp) n--;
  ui.sg = { n: g.n, i, pick: pick.slice(0, n).map((t) => t.id) };
}
