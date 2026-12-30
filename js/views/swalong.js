// =============================================================
// views/swalong.js — Fellows outside a fight (v0.8.67)
// -------------------------------------------------------------
// "Fellows" on the character, travel and Shallow Abyss screens, the
// pop-ups for their action and their rest, and what they earned, on
// their card and in the End of session form. Rules: ../swalong.js.
// =============================================================

import { state, ui, save, emit } from '../state.js';
import { addLog, currentSession } from '../log.js';
import { rollDie } from '../rng.js';
import { getNpc } from '../npcs.js';
import * as SW from '../swordworld.js';
import * as P from '../swplay.js';
import * as U from '../swuse.js';
import * as A from '../swalong.js';
import { tell } from './swfellow.js';
import { askPoints } from './swuse.js';
import { esc, sheet, closeSheet, toast } from '../ui.js';

const mpText = (n) => (n.fellow.mp ? `${A.mp(n)}/${n.fellow.mp} MP` : 'no MP');

// ---------- Mako Stones they are handed ----------
/** Buttons for A.stones(). data: the attribute that says what a tap does. */
export const stoneChips = (list, picked, data) => list.map((x, i) => `<button class="chip ${picked === i ? 'primary' : ''}" ${data} data-i="${i}" aria-pressed="${picked === i}">${picked === i ? '✓ ' : ''}🔮 ${esc(U.stoneName(x.g))}${x.g.qty > 1 ? ` ×${x.g.qty}` : ''} <span class="small">(${x.bag ? 'bag' : esc(x.c.name)})</span></button>`).join('');
/** Pick a stone; asks first how many points are in it when nobody has said so yet. */
export async function pickStone(x, done) { if (x && (U.stoneOf(x.g).full != null || await askPoints(x.c, x.g))) done(); }

// ---------- on the character, travel and Shallow Abyss screens ----------
export function strip() {
  const list = A.along();
  if (!list.length) return '';
  return `<section class="card" id="fellows-along"><h3>🤝 Fellows</h3>${list.map((n) => `<div class="row spread"><button class="link-btn grow" data-act="faCard" data-id="${esc(n.id)}">${esc(n.name)}<br><span class="muted small">${mpText(n)}</span></button>
    ${A.inFight(n) ? '<span class="muted small">in the fight</span>' : `<span><button class="chip primary" data-act="faHelp" data-id="${esc(n.id)}">🎲 Ask for help</button>${n.fellow.mp ? ` <button class="chip" data-act="faRest" data-id="${esc(n.id)}">😴 Rest</button>` : ''}</span>`}</div>`).join('')}</section>`;
}

/** Roll for what they do and do it. start: { die, r } when it was rolled on their card already. */
export function openHelp(n, start = {}) {
  if (A.inFight(n)) { toast(`${n.name} is in the fight. Their turn is there.`); return; }
  let { die = 0 } = start; let pick = null; let ids = []; let stone = null; let target = '';
  const el = sheet(`${n.name} helps`, '<div data-body></div>');
  const body = el.querySelector('[data-body]');
  const pcs = A.patients(); const hurt = (c) => { const v = P.vitals(c.build); return v.maxHp - v.hp; };
  const choose = (a) => {
    pick = a; stone = null;
    ids = a.do === 'heal' ? [...pcs].filter((c) => hurt(c) > 0 || pcs.length === 1).sort((x, y) => hurt(y) - hurt(x)).slice(0, A.mostOf(a)).map((c) => c.id) : [];
    while (ids.length > 1 && A.costOf(a, ids.length) > A.mp(n)) ids.pop();
  };
  const listNow = () => (die ? A.actsFor(n, die) : []);
  function draw() {
    const acts = listNow(); const rocks = A.stones(); const a = pick;
    const cost = a ? A.costOf(a, ids.length) : 0; const pays = A.split(cost, rocks[stone]);
    body.innerHTML = `${die ? '' : `<p class="small">Decide what you hope they do. Then the die says what they really do. One try, together with your characters.</p>`}
      ${die ? `<p class="small">Rolled <b>${die}</b>. ${acts.length ? 'If that isn’t what you need, they can’t help this time.' : 'Nothing in the table for that, so they can’t help this time.'}</p>` : '<button class="wide primary" data-roll>🎲 Roll 1d</button>'}
      ${acts.map((x, i) => `<button class="wide ${x.r === a?.r ? 'primary' : ''}" data-pick="${i}" aria-pressed="${x.r === a?.r}">${esc(x.n)}<br><span class="small">${esc(tell(x))}</span>${x.line ? `<br><span class="small"><i>“${esc(x.line)}”</i></span>` : ''}</button>`).join('')}
      ${a?.do === 'heal' ? `<div class="small">For whom?${A.mostOf(a) > 1 && A.mostOf(a) < 99 ? ` Up to ${A.mostOf(a)}` : ''}</div><div class="chip-row">${pcs.map((c) => { const v = P.vitals(c.build); return `<button class="chip ${ids.includes(c.id) ? 'primary' : ''}" data-pc="${esc(c.id)}" aria-pressed="${ids.includes(c.id)}">${esc(c.name)} <span class="small">HP ${v.hp}/${v.maxHp}</span></button>`; }).join('') || '<span class="muted small">Nobody to heal</span>'}</div>` : ''}
      ${a?.do === 'check' ? `<label>Number to reach <span class="muted small">(optional)</span><input type="number" inputmode="numeric" data-target value="${esc(target)}"></label>` : ''}
      ${a && cost && rocks.length ? `<div class="small">Pay with a stone you hand over?</div><div class="chip-row">${stoneChips(rocks, stone, 'data-stone')}</div>` : ''}
      ${a && ['hit', 'spell', 'cover'].includes(a.do) ? '<p class="muted small">Outside a fight this only goes into the log. In a fight, the fight screen works it out.</p>' : ''}
      ${a && pays.own > A.mp(n) ? `<p class="warn small">${esc(n.name)} has only ${A.mp(n)} MP, so this doesn't happen.</p>` : ''}
      ${a ? `<button class="wide primary" data-go ${pays.own > A.mp(n) || (a.do === 'heal' && !ids.length) ? 'disabled' : ''}>Do it${cost ? ` <span class="small">${pays.own} MP${pays.stone ? ` + ${pays.stone} from the stone` : ''}</span>` : ''}</button>` : ''}
      ${die ? '<button class="wide" data-close>Nothing this time</button>' : ''}`;
  }
  const first = () => { const l = listNow(); const x = start.r ? l.find((y) => y.r === start.r) : l.length === 1 ? l[0] : null; if (x) choose(x); };
  if (die) first();
  draw();
  el.addEventListener('input', (e) => { if (e.target.dataset.target !== undefined) target = e.target.value; });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); const d = b?.dataset; if (!d || b.disabled) return;
    if ('roll' in d) { die = rollDie(6); ui.fellow = { id: n.id, die }; first(); draw(); }
    if (d.pick) { choose(listNow()[+d.pick]); draw(); }
    if (d.pc) { const most = A.mostOf(pick); ids = ids.includes(d.pc) ? ids.filter((x) => x !== d.pc) : most === 1 ? [d.pc] : [...ids, d.pc].slice(-most); draw(); }
    if ('stone' in d) {
      const i = +d.i; const x = A.stones()[i]; const asks = U.stoneOf(x.g).full == null;
      if (asks) { pickStone(x, () => openHelp(n, { die, r: pick.r })); return; } // that sheet took this one's place
      stone = stone === i ? null : i; draw();
    }
    if ('go' in d) {
      try { result(A.act(n, pick, { pcs: pcs.filter((c) => ids.includes(c.id)), stone: stone == null ? null : A.stones()[stone], target: String(target).trim() === '' ? null : SW.num(target, 0) })); } catch (x) { toast(x.message); }
    }
  });
  function result(r) {
    ui.fellow = null; emit(); // one try for each roll
    const box = sheet(`${n.name}: ${r.title}`, `${pick.line ? `<p><i>“${esc(pick.line)}”</i></p>` : ''}${r.lines.map((x) => `<p class="swu-big"><b>${esc(x)}</b></p>`).join('')}
      ${r.sums.length ? `<details class="help"><summary>How that adds up</summary>${r.sums.map((x) => `<p class="small">${esc(x)}</p>`).join('')}</details>` : ''}
      <div class="row spread"><button data-undo>↶ Undo</button><button class="primary" data-close>Done</button></div>`);
    box.querySelector('[data-undo]').addEventListener('click', () => { r.undo(); closeSheet(); toast('Undone'); });
  }
}

// ---------- resting ----------
export function openRest(n) {
  if (A.inFight(n)) { toast(`${n.name} is in the fight`); return; }
  const f = n.fellow; const left = A.sleepLeft(n);
  const el = sheet(`${n.name} rests`, `<p class="small">MP: <b>${A.mp(n)}</b> of ${f.mp || 0}. When your characters sleep, Fellows who travel with you can sleep too, so you rarely need this.</p>
    ${A.sleeps(n) ? [3, 6].map((h) => `<button class="wide" data-sleep="${h}" ${left >= h ? '' : 'disabled'}>Sleep ${h} hours <span class="muted small">+${A.restored(n, h)} MP</span></button>`).join('') : `<p class="muted small">${esc(f.race)} do not need sleep, and recover on their own instead.</p>`}
    ${A.ownRests(n).map((r) => { const done = f.rested?.includes(r.name); return `<button class="wide" data-own="${esc(r.name)}" ${done ? 'disabled' : ''}>${esc(r.name)} <span class="muted small">${done ? 'done today' : `+${A.restored(n, r.hours)} MP`}</span></button>`; }).join('')}
    <button class="wide" data-day>☀️ Start a new day <span class="muted small">(sleep counts again)</span></button>
    <button class="wide" data-full>Set MP to full</button>`);
  el.addEventListener('click', (e) => {
    const d = e.target.closest('button')?.dataset; if (!d) return;
    let what = '';
    if (d.sleep) { A.sleep(n, +d.sleep); what = `slept ${d.sleep} hours`; } else if (d.own) { A.ownRest(n, d.own); what = d.own; } else if ('full' in d) { A.setMp(n, Infinity); what = 'back to full MP'; } else if ('day' in d) { A.newDay(n); toast('A new day'); } else return;
    if (what) addLog('track', `${n.name}: ${what}, MP ${A.mp(n)}/${f.mp}`);
    closeSheet(); emit();
  });
}
/** Ticks for a character's Rest sheet: who sleeps too. slept: hours the character had today, so that the second one doesn't count twice. */
export const restTicks = (slept) => A.along().filter((n) => A.mp(n) < (n.fellow.mp || 0) && !A.inFight(n)).map((n) => `<label class="toggle"><input type="checkbox" data-mate="${esc(n.id)}" ${(n.fellow.slept || 0) <= slept ? 'checked' : ''}> <span>${esc(n.name)} rests too <span class="muted small">(${mpText(n)})</span></span></label>`).join('');
/** The Fellows ticked in a sheet. */
export const ticked = (el) => [...el.querySelectorAll('[data-mate]:checked')].map((x) => getNpc(x.dataset.mate)).filter((n) => n?.fellow);

// ---------- what they earned (p. 198–199) ----------
const wishes = (f) => [f.xp && 'XP', f.pay && 'money', 'reputation'].filter(Boolean).join(', ').replace(/, (?=[^,]*$)/, ' and ').replace(/^reputation$/, 'only reputation');
/** Ticks for the End of session form. what: a name that is known already (a quest), or '' for a whole session. */
export function mateTicks(what = '') {
  const list = A.along(); if (!list.length) return '';
  const since = currentSession()[0]?.ts || 0;
  return `<h4>Fellows</h4>${list.map((n) => {
    const had = (n.fellow.earned || []).some((x) => (what ? x.what === what : x.ts >= since));
    return `<label class="toggle"><input type="checkbox" data-mate="${esc(n.id)}" ${had ? '' : 'checked'}> <span>${esc(n.name)} earns the same <span class="muted small">(${had ? 'has something from this already' : wishes(n.fellow)})</span></span></label>`;
  }).join('')}<p class="muted small">When the reward was one sum for everybody, split it with each Fellow as one more, whether they want it or not (p. 198).</p>`;
}
/** Give the ticked ones their part. line: what the character's ledger says. */
export function payMates(list, { what, xp = 0, g = 0, rep = 0 }) {
  for (const n of list) { const x = A.earn(n, { what, xp, g, rep }); if (x) addLog('track', `${n.name} earned ${A.amounts(x)}`, n.fellow.from ? `For ${n.fellow.from.name}, the character they were made from` : ''); }
}

/** On the Fellow's card. */
export function earned(n) {
  const list = A.waiting(n); const f = n.fellow; const old = (f.earned || []).filter((x) => x.given);
  const one = (x, cut) => `<div class="row spread"><span class="small"><b>${esc(x.what)}</b><br><span class="muted">${esc(A.amounts(x))}</span></span>${cut ? `<button class="icon-btn" data-act="faCut" data-id="${x.id}" aria-label="Remove ${esc(x.what)}">✕</button>` : ''}</div>`;
  return `<h4>Earned on adventures</h4>${list.length ? `${list.map((x) => one(x, true)).join('')}
    <button class="wide primary" data-act="faGive">${f.from ? `Give it to ${esc(f.from.name)}` : 'Passed on to their player'} <span class="small">${esc(A.amounts(A.total(list)))}</span></button>` : `<p class="muted small">${old.length ? 'Nothing waiting.' : 'Nothing yet. Rewards come from the end of a session, a quest or the party purse.'}</p>`}
    ${old.length ? `<details class="help"><summary>${f.from ? `With ${esc(f.from.name)} already` : 'Passed on'} (${old.length})</summary>${old.map((x) => one(x)).join('')}</details>` : ''}`;
}

const current = () => getNpc(ui.drafts.npcOpen);
export const actions = {
  faCard: (el) => { Object.assign(ui.drafts, { npcOpen: el.dataset.id, npcSub: 'people', npcTalk: false }); ui.tab = 'npcs'; emit(); requestAnimationFrame(() => document.getElementById('fellow')?.scrollIntoView({ block: 'start' })); },
  faHelp: (el) => openHelp(getNpc(el.dataset.id)),
  faRest: (el) => openRest(el.dataset.id ? getNpc(el.dataset.id) : current()),
  faDo: (el) => openHelp(current(), { die: ui.fellow.die, r: +el.dataset.r }),
  faCut: (el) => {
    const n = current(); const was = [...n.fellow.earned];
    A.forget(n, el.dataset.id);
    toast('Removed', { label: 'Undo', run: () => { n.fellow.earned = was; save('npcs'); emit(); } });
  },
  faGive: async (el) => {
    if (el.disabled) return;
    el.disabled = true; // two quick taps would pay twice
    const n = current(); const { from } = n.fellow;
    const sum = A.amounts(A.total(A.waiting(n)));
    const back = await A.handOver(n);
    if (!back) { el.disabled = false; toast(`${from.name} is gone`); return; }
    const camp = from && from.camp !== state.campaigns.active ? ` in ${state.campaigns.list.find((c) => c.id === from.camp)?.name || 'their campaign'}` : '';
    toast(from ? `${from.name}${camp}: ${sum}` : 'Passed on', { label: 'Undo', run: back });
  },
};
