// =============================================================
// views/swdaemon.js — the Daemonologist's card on the sheet
// -------------------------------------------------------------
// Offerings, summoning, the Action Chart and banishing, and the Gate
// Imp. Rules live in ../swdaemon.js.
// =============================================================

import { ui, emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, askConfirm } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as M from '../swmonsters.js';
import * as D from '../swdaemon.js';
import { show, takeGrace, endGrace } from './swrolls.js';

const N = (n) => Number(n).toLocaleString('en-US');
const { signed } = SW;
const para = (s) => esc(s).replace(/\n/g, '<br>');
const done = (c) => { B.touch(c); emit(); };
const pair = (x) => `[${x.dice[0]}, ${x.dice[1]}]`;

/** The card, for a Daemonologist whose data file has the Daemons. */
export function daemonCard(c) {
  const b = c.build;
  if (!b.classes[D.CLS] || !B.classByName(D.CLS) || !D.daemons().length) return '';
  return `<section class="card"><h3>Daemon</h3>${D.active(b) ? summoned(b) : gate(b)}${impBox(b)}</section>`;
}

/** The chart as a table; `hit` is the number rolled. */
export function chartTable(e, hit = 0, more = 0) {
  return `<div class="mon-scroll"><table class="mon-table swdm-chart"><tr><th>1d</th><th>Target</th><th>Action</th><th>Value</th><th>Damage</th></tr>
    ${e.chart.map((r) => { const [lo, hi = lo] = r.d.split('-').map(Number); return `<tr ${hit >= lo && hit <= hi ? 'class="swdm-hit"' : ''}><td>${r.d}</td><td>${esc(r.who)}</td><td>${esc(r.act)}</td><td>${values(r, more)}</td><td>${esc(r.dmg)}</td></tr>`; }).join('')}</table></div>`;
}
const values = (r, more = 0) => `${r.sv.map((x) => x + more).join(' & ') || '—'}${r.times ? ` ×${r.times}` : ''}`;
const monster = (e) => M.monsters().find((m) => m.type === 'Daemon' && m.name === e.name && m.level === e.lvl) || M.monsters().find((m) => m.type === 'Daemon' && m.name === e.name);
const pageChip = (e) => { const m = monster(e); return m ? `<button class="chip" data-act="swdmPage" data-id="${esc(m.id)}">📖 Monster page</button>` : ''; };

// ---------- before ----------
function gate(b) {
  if (D.imp(b).lost) return `<p class="warn small">Your Gate Imp is gone, so you can't cast or summon. A new contract takes half a day.</p><button class="wide" data-act="swdmContract">New contract (${N(D.contractPrice(b))}G)</button>`;
  const list = D.callable(b);
  const e = list.find((x) => x.id === ui.drafts.swdmPick);
  const levels = [...new Set(list.map((x) => x.lvl))];
  return `<p class="small">Opening the gate and summoning are one Minor Action each. In heavy or metal armor, opening it is a Major Action.</p>
    <label>Daemon to summon<select data-draft="swdmPick" data-rerender><option value="">Choose…</option>${levels.map((n) => `<optgroup label="Level ${n}">${list.filter((x) => x.lvl === n).map((x) => `<option value="${esc(x.id)}" ${x === e ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
    ${e ? chosen(b, e) : ''}`;
}
function chosen(b, e) {
  const why = D.summonBlock(b, e);
  const auto = D.tributeRule(b, e) === 'auto';
  const offer = (kind, name, price) => `<div class="swdm-offer"><span>${esc(name)}<br><span class="muted small">You have ${D.have(b, kind, e)}</span></span><span class="row">${price == null ? '' : `<button class="chip" data-act="swdmBuy" data-id="${esc(e.id)}" data-kind="${kind}">Buy (${N(price)}G)</button>`}<button class="chip" data-act="swdmBuy" data-id="${esc(e.id)}" data-kind="${kind}" data-found="1">Found</button></span></div>`;
  return `${offer('sacrifice', `Sacrifice: ${e.sac.name}`, e.sac.price)}${e.sac.price == null ? '<p class="muted small">Not sold legally.</p>' : ''}${offer('tribute', 'Banish Tribute', e.tribute)}
    <p class="small">${auto ? 'With the tribute it goes without a check. Without it you make a Banish check' : 'It is above your class level: you need the tribute to try, and you get +4 for it'}, against Willpower ${D.willpower(e)}.</p>
    <button class="wide primary" data-act="swdmSummon" data-id="${esc(e.id)}" ${why ? 'disabled' : ''}>Summon ${esc(e.name)} (${D.summonCost(e)} MP)</button>${why ? `<p class="muted small">${esc(why)}</p>` : ''}
    <details class="help"><summary>Action Chart</summary>${chartTable(e)}<p class="small">${para(e.text)}</p>${pageChip(e)}</details>`;
}

// ---------- while it is here ----------
function summoned(b) {
  const e = D.active(b); const n = D.current(b); const r = D.row(b);
  const stuck = D.cancelBlock(b);
  const step = (key, label, value) => `<div><span class="small">${label}</span> <b>${signed(value)}</b><div class="row"><button class="chip" data-act="swdmStep" data-id="${key}" data-n="-1" aria-label="${label} down">−</button><button class="chip" data-act="swdmStep" data-id="${key}" data-n="1" aria-label="${label} up">＋</button></div></div>`;
  const result = r ? `<div class="swdm-now ${n.canceled ? 'muted' : ''}"><p><b>${n.roll}: ${esc(r.act)}</b><br>${esc(r.who)} · success value <b>${values(r)}</b><br><span class="muted small">${esc(r.dmg)}</span></p>
      ${n.canceled ? '<p class="small">Canceled.</p>' : `<div class="chip-row">${(r.rolls || []).map((x, i) => `<button class="chip primary" data-act="swdmHurt" data-i="${i}">💥 ${x.power == null ? `2d${signed(x.plus + (n.dmg || 0))}` : `Power ${x.power} ${signed(x.plus + (n.dmg || 0))}`}</button>`).join('')}<button class="chip" data-act="swdmCancel" ${stuck ? 'disabled' : ''}>Cancel (${D.cancelCost(e)} MP)</button></div>${stuck ? `<p class="muted small">Can't be canceled: ${esc(stuck)}</p>` : ''}`}</div>` : '';
  return `<p><b>${esc(e.name)}</b>, level ${e.lvl}<br><span class="muted small">Acts after each of your turns, starting with this one. Nothing the enemies do can harm it.</span></p>
    <button class="wide primary" data-act="swdmAct">🎲 Its action (1d)</button>${result}
    <details class="help"><summary>Action Chart</summary>${chartTable(e, n.roll, r?.more || 0)}<p class="small">${para(e.text)}</p>${pageChip(e)}</details>
    <details class="help"><summary>Bonuses from your spells</summary><div class="swd-qi">${step('sv', 'Values', n.sv || 0)}${step('dmg', 'Damage', n.dmg || 0)}${step('ban', 'Banish', n.ban || 0)}</div><p class="muted small">Set the first two while a spell lasts. The Banish change is added for you when you cast from the Library.</p></details>
    ${banish(b, e, n)}`;
}
function banish(b, e, n) {
  const over = n.tries >= D.MAX_TRIES;
  const auto = D.tributeRule(b) === 'auto'; const has = D.have(b, 'tribute', e);
  const why = D.banishBlock(b);
  const sv = D.banishParts(b).reduce((x, [, y]) => x + y, 0);
  return `<h4>Send it back</h4><p class="small">Within an hour of opening the gate. Each try takes 10 minutes${n.tries ? `: <b>${n.tries} of ${D.MAX_TRIES}</b> used` : ''}.${n.free ? ' No MP comes back.' : ` You get ${n.mp} MP back.`}</p>
    ${over ? '<p class="warn small">Six tries have failed, and the hour is over.</p>' : `
    ${auto ? `<button class="wide ${has ? 'primary' : ''}" data-act="swdmTribute" ${has ? '' : 'disabled'}>Give the tribute (automatic)</button>` : ''}
    <button class="wide" data-act="swdmBanish" ${why ? 'disabled' : ''}>🎲 Banish check ${signed(sv)} against ${D.willpower(e)}</button>${why ? `<p class="muted small">${esc(why)}</p>` : ''}
    <p class="muted small">${esc(D.banishParts(b).map(([label, x]) => `${label} ${signed(x)}`).join(', '))}. A failed check deals 2d + ${e.lvl} to you.${auto ? '' : ' You keep the tribute then.'}</p>
    ${has ? '' : `<button class="chip" data-act="swdmBuy" data-id="${esc(e.id)}" data-kind="tribute" data-found="1">Found a tribute</button>`}`}
    <div class="chip-row"><button class="chip" data-act="swdmGone">Beaten in a fight</button><button class="chip" data-act="swdmLost">The hour ran out</button></div>`;
}

// ---------- the Gate Imp ----------
function impBox(b) {
  const t = B.book().gateImp; const i = D.imp(b);
  if (!t || i.lost) return '';
  const line = (key, label) => { const x = t[key].find(([n]) => n === i[key]); return `<label>${label}<select data-swdm="${key}"><option value="">–</option>${t[key].map(([n]) => `<option ${n === i[key] ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>${x ? `<p class="small">${esc(x[x.length - 1])}${typeof x[1] === 'number' ? ` Insight check to recognize it: ${x[1]}.` : ''}</p>` : ''}`; };
  return `<details class="help"><summary>Your Gate Imp${i.name ? `: ${esc(i.name)}` : ''}</summary>
    <label>Name<input data-swdm="name" value="${esc(i.name || '')}" placeholder="optional"></label>
    ${line('look', 'Looks')}${line('nature', 'Nature')}${line('met', 'How you met')}
    <button class="wide" data-act="swdmRollImp">🎲 Roll all three</button></details>`;
}

// ---------- taps ----------
const me = () => SW.pc();
const left = (c, name, back) => { toast(back ? `${name} is gone. ${back} MP back.` : `${name} is gone`); done(c); };
export const actions = {
  swdmBuy: (el) => {
    const c = me(); const e = D.byId(el.dataset.id);
    D.addOffering(c.build, el.dataset.kind, e, !!el.dataset.found);
    if (!el.dataset.found && B.money(c.build).left < 0) toast('That is more money than you have');
    done(c);
  },
  swdmSummon: (el) => {
    const c = me(); const e = D.byId(el.dataset.id);
    if (!D.summon(c.build, e)) return;
    addLog('track', `${c.name} summons ${e.name}`, `${D.summonCost(e)} MP and the sacrifice: ${e.sac.name}`);
    done(c);
  },
  swdmAct: () => {
    const c = me(); const r = D.act(c.build); const e = D.active(c.build);
    addLog('dice', `${e.name}: ${D.current(c.build).roll}, ${r.act}`, `${r.who}. Success value ${r.sv.join(' & ')}${r.times ? ` ×${r.times}` : ''}. ${r.dmg}`);
    done(c);
  },
  swdmCancel: () => { const c = me(); const e = D.active(c.build); if (D.cancel(c.build)) { addLog('track', `${c.name} cancels the action of ${e.name}`, `${D.cancelCost(e)} MP`); done(c); } },
  swdmHurt: (el) => {
    const c = me(); const b = c.build; const e = D.active(b); const x = D.row(b).rolls[+el.dataset.i];
    if (x.power != null && !SW.powerRow(x.power)) { toast(`No Power ${x.power} row saved`); return; }
    const r = D.hurt(b, +el.dataset.i);
    const lines = r.rolls.map((q) => `${pair(q)} = ${q.sum}${x.power == null ? '' : ` → ${q.value}${q.crit ? '  CRITICAL' : ''}`}`);
    lines.push(r.fumble ? 'Double 1s: no damage.' : `${signed(r.plus)} = ${r.total}`);
    show({ label: `${e.name}: ${x.power == null ? 'damage' : `Power ${x.power}`}`, big: r.total, lines });
    emit();
  },
  swdmStep: (el) => { const c = me(); D.change(c.build, el.dataset.id, +el.dataset.n); done(c); },
  swdmTribute: () => { const c = me(); const { name } = D.active(c.build); const r = D.payTribute(c.build); if (!r) return; addLog('track', `${c.name} banishes ${name}`, `With the tribute. ${r.back} MP back`); left(c, name, r.back); },
  swdmBanish: () => {
    const c = me(); const e = D.active(c.build);
    const grace = takeGrace(c);
    const r = D.tryBanish(c, grace);
    if (!r) return;
    endGrace(c, grace, r);
    const lines = [`${pair(r)} ${signed(r.sv)}${grace ? ` ${signed(grace)}` : ''}${SW.tiredText(r)}${r.auto === 'success' ? ' +5 (double 6s)' : ''} against ${D.willpower(e)}`];
    if (r.auto === 'failure') lines.push(`Double 1s: +${SW.XP_PER_FAIL} XP`);
    if (grace) lines.push(`Sword's Grace: +${grace}`);
    lines.push(r.success ? `${e.name} is gone. ${r.back} MP back.` : `You take ${pair(r.harm)} + ${e.lvl} = ${r.harm.damage} damage. ${r.left} ${r.left === 1 ? 'try' : 'tries'} left.`);
    show({ label: `Banish ${e.name}`, big: r.value, answer: r.success ? 'Success' : r.auto === 'failure' ? 'Automatic failure' : 'Failure', good: r.success, lines });
    done(c);
  },
  swdmGone: async () => {
    const c = me(); const { name } = D.active(c.build);
    if (!(await askConfirm(`${name} was fought and brought to 0 HP? It leaves nothing behind, and no MP comes back.`, 'It is gone'))) return;
    D.exorcise(c.build); addLog('track', `${name} was exorcised`); left(c, name, 0);
  },
  swdmLost: async () => {
    const c = me(); const { name } = D.active(c.build);
    if (!(await askConfirm(`The hour ran out? ${name} is free, the gate stays open as a Shallow Abyss, and your Gate Imp is lost.`, 'It ran out'))) return;
    const [title, points] = B.book().gateImp?.disgrace?.[0] || [];
    D.lose(c.build);
    addLog('track', `${name} broke free`, `The Gate Imp is lost.${title ? ` The first time this gives ${points} Disgrace and the title ${title}.` : ''}`);
    toast('The Gate Imp is lost'); done(c);
  },
  swdmContract: () => { const c = me(); if (!D.newContract(c.build)) { toast(`Costs ${N(D.contractPrice(c.build))}G`); return; } addLog('track', `${c.name} has a new Gate Imp`); done(c); },
  swdmRollImp: () => { const c = me(); D.rollImp(c.build); done(c); },
  swdmPage: (el) => { Object.assign(ui, { monFrom: null, monId: el.dataset.id, monScroll: 0, monRoll: null, swTab: 'monsters' }); document.getElementById('main').scrollTop = 0; emit(); },
};

/** Name and traits of the Gate Imp. */
export function onChange(el) {
  const key = el.dataset.swdm;
  if (!key) return;
  const c = me();
  (c.build.imp ??= {})[key] = el.value.trim();
  done(c);
}
