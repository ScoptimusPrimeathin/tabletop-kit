// =============================================================
// views/swtraps.js — Sword World tab → Library → Traps
// -------------------------------------------------------------
// The level and random trap above the list, and what opens under a
// trap: its Target Numbers, checks and damage. Rules live in
// ../swtraps.js.
// =============================================================

import { ui, emit } from '../state.js';
import { rollDie } from '../rng.js';
import { esc, toast } from '../ui.js';
import * as SW from '../swordworld.js';
import * as T from '../swtraps.js';
import * as M from '../swmonsters.js';
import { doCheck, show } from './swrolls.js';
import * as G from '../swgm.js';

const { signed, num } = SW;
const para = (s) => esc(s).replace(/\n/g, '<br>');
/** The average level everything here is worked out for. */
const level = () => Math.max(1, num(ui.drafts.trapAl, T.partyLevel()) || T.partyLevel());

/** Above the list: the average level, a random trap, and the general rules. */
export function trapBar() {
  const t = ui.trapPick && T.trapById(ui.trapPick);
  return `<section class="card"><h3>Traps for a dungeon</h3>
    <label>Average adventurer level<input type="number" inputmode="numeric" min="1" max="15" data-draft="trapAl" data-rerender value="${esc(ui.drafts.trapAl ?? '')}" placeholder="${T.partyLevel()}"></label>
    <p class="muted small">Every Target Number and damage below is for this level. Left empty, it is the average of your finished characters.</p>
    <div class="chip-row">${[...T.places(), 'chest'].map((p) => `<button class="chip" data-act="trapRandom" data-id="${esc(p)}">🎲 ${p === 'chest' ? 'Treasure chest' : esc(p)}</button>`).join('')}</div>
    ${t ? `<h4>${esc(t.name)} <span class="muted small">(${esc(t.place)})</span></h4><p class="small">${esc(t.sum)}</p>${trapBody(t)}<button class="chip" data-act="trapClear">Clear</button>` : ''}
    ${T.traps().notes.map((n) => `<details class="help"><summary>${esc(n.name)}</summary><p class="small">${para(n.text)}</p></details>`).join('')}
    <details class="help"><summary>Poisonous trap effects (1d)</summary>${T.traps().poison.map((p, i) => `<p class="small"><b>${i + 1}. ${esc(p.name)}</b><br>${para(p.text)}</p>`).join('')}<button class="chip" data-act="trapPoison">🎲 Roll a poison</button></details>
  </section>`;
}

export function trapBody(t) {
  const al = level();
  const c = SW.pc();
  const btn = (act, i, label, cls = '') => `<button class="chip ${cls}" data-act="${act}" data-id="${esc(t.id)}" data-i="${i}">${label}</button>`;
  /** A check of this trap for the character on screen, or '' without a number to reach. */
  const look = (i, label, x) => { const n = T.target(x, al); return n == null ? '' : btn('trapCheck', i, `🎲 ${label} vs ${n}`); };
  const said = [['search', 'Search', t.search], ['spot', 'Spot Trap', t.spot], ['disable', 'Disable Device', t.disable]];
  const monster = T.monsterAt(t, al);
  const known = monster && M.monsters().find((m) => m.name === monster);
  const tables = [t.table, ...(t.tables || [])].filter(Boolean);
  const rows = (x) => x.rows.map((r, i) => (Array.isArray(r) ? r : [i + 1, r]));
  const from = (list, i) => (i ? list[i - 1][0] + 1 : 1);
  return `<dl class="swl-facts"><div><dt>Danger</dt><dd>${esc(t.danger)}</dd></div>${said.map(([, l, x]) => `<div><dt>${l}</dt><dd>${esc(T.targetText(x, al))}${l === 'Disable Device' && t.scout ? ' (Scout only)' : ''}</dd></div>`).join('')}</dl>
    <p class="small">${para(t.effect)}</p>
    ${tables.map((x) => { const r = rows(x); return `<h4>${esc(x.name)}</h4><p class="small">${r.map(([to, name], i) => `<b>${from(r, i) === to ? to : `${from(r, i)}-${to}`}</b> ${esc(name)}`).join('<br>')}</p>`; }).join('')}
    ${monster ? `<p class="small">At level ${al}: <b>${esc(monster)}</b> ${known ? `<button class="chip" data-act="trapFoe" data-id="${esc(known.id)}">Open</button>` : ''}</p>` : ''}
    <div class="chip-row">${said.map(([id, l, x]) => look(id, l, x)).join('')}
      ${(t.rolls || []).map((r, i) => (r.kind === 'check' ? look(i, r.name, r.tn) : btn('trapRoll', i, `💥 ${esc(r.name)}`))).join('')}
      ${tables.map((x, i) => btn('trapTable', i, `🎲 ${esc(x.name)}`)).join('')}</div>
    <p class="muted small">${c.build?.done ? `Checks are rolled for ${esc(c.name)}.` : `${esc(c.name)} has no finished sheet, so checks are a straight 2d roll.`}</p>
    <p class="small"><b>How to deal with it</b><br>${para(t.deal)}</p><p class="muted small">${esc(t.src)}</p>`;
}

const LOOKS = { search: 'Search', spot: 'Spot Trap', disable: 'Disable Device' };
const trap = (el) => T.trapById(el.dataset.id);

/** Show one of the six poisons. */
function showPoison(al) {
  const p = T.poison(al);
  show({ label: 'Poisonous trap', big: p.hurt ? p.hurt.n : p.roll, answer: p.name, good: false, lines: [`1d: ${p.roll}`, p.text, ...(p.hurt ? [...p.hurt.lines, ...(p.hurt.half ? [`Half with a successful Fortitude check: ${Math.ceil(p.hurt.n / 2)}`] : []), 'Magic damage, so Defense does not count'] : [])] });
}

export const actions = {
  trapRandom: (el) => { ui.trapPick = T.randomTrap(el.dataset.id).id; emit(); },
  trapClear: () => { ui.trapPick = null; emit(); },
  trapPoison: () => { showPoison(level()); emit(); },
  trapCheck: (el) => {
    const t = trap(el); const al = level(); const c = SW.pc();
    const r = t.rolls?.[el.dataset.i];
    const name = r ? r.name : LOOKS[el.dataset.i];
    const k = T.checkFor(c, r ? r.stat : name, el.dataset.i === 'disable' && t.scout);
    const target = T.target(r ? r.tn : t[el.dataset.i], al);
    const own = !r && el.dataset.i !== 'spot' && G.first(name);
    const got = doCheck(`${t.name}: ${name}`, k?.sv || 0, 'check', { target, skill: own || null });
    if (k) ui.results.swordworld.lines.push(`Uses ${k.from}`);
    if (r?.poison && got.success === false) toast('Poisoned: roll the poison');
    emit();
  },
  trapRoll: (el) => {
    const t = trap(el); const al = level();
    const r = t.rolls[+el.dataset.i];
    if (r.kind === 'fall') {
      const x = T.fall(r);
      const k = T.checkFor(SW.pc(), 'Tumble');
      const roll = SW.rollCheck(SW.pc(), { sv: k?.sv || 0 });
      show({ label: `${t.name}: fall`, big: Math.max(0, x.n - roll.value), answer: '', good: false, lines: [`${x.m} metres × 3 = ${x.n}`, `Tumble [${roll.dice.join(', ')}] ${signed(k?.sv || 0)}${SW.tiredText(roll)} = −${roll.value}${k ? ` (${k.from})` : ''}`, 'Physical damage, so Defense counts too', ...(roll.auto === 'failure' ? [`Double 1s: +${SW.XP_PER_FAIL} XP`] : [])] });
    } else {
      const x = T.hurt(r, al);
      if (!x) { toast(`No Power ${r.power} row saved`); return; }
      show({ label: `${t.name}: ${r.name}`, big: x.n, answer: '', good: r.kind === 'heal', lines: [...x.lines, ...(x.half ? [`Half with a successful check: ${Math.ceil(x.n / 2)}`] : []), ...(r.type ? [r.type === 'physical' ? 'Physical damage, so Defense counts' : `${r.type[0].toUpperCase()}${r.type.slice(1)} damage, so Defense does not count`] : [])] });
    }
    emit();
  },
  trapTable: (el) => {
    const t = trap(el);
    const x = [t.table, ...(t.tables || [])].filter(Boolean)[+el.dataset.i];
    const n = rollDie(6);
    const hit = Array.isArray(x.rows[0]) ? x.rows.find(([to]) => n <= to)[1] : x.rows[n - 1];
    show({ label: `${t.name}: ${x.name}`, big: n, answer: hit, good: true, lines: [] });
    const next = x.traps && T.traps().list.find((y) => y.name === hit);
    if (next) ui.trapPick = next.id;
    emit();
  },
  trapFoe: (el) => { Object.assign(ui, { monFrom: null, monId: el.dataset.id, monScroll: 0, monRoll: null, swTab: 'monsters' }); document.getElementById('main').scrollTop = 0; emit(); },
};
