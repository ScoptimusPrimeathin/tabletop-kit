// =============================================================
// views/swcards.js — an Alchemist's card case and Evocations (v0.8.86)
// -------------------------------------------------------------
// The card on the sheet and in fights, and its pop-ups. Rules live
// in ../swcards.js.
// =============================================================

import { addLog } from '../log.js';
import { esc, sheet, toast } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as I from '../swbag.js';
import * as L from '../swlibrary.js';
import * as K from '../swcards.js';
import { emit } from '../state.js';
import { doCheck } from './swrolls.js';
import { act } from './swbag.js';
import { entryBody } from './swlibrary.js';

const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const times = (n) => (n > 1 ? ` ×${n}` : '');
const WAYS = { major: 'Major Action', minor: 'Minor Action', prep: 'Combat Preparation' };
const LASTS = { combine: 'Combine Materials', deluxe: 'Deluxe Materials' };
const chip = (attrs, on, label) => `<button class="chip ${on ? 'primary' : ''}" ${attrs} aria-pressed="${!!on}">${label}</button>`;
const howMany = (id, max) => `<label>How many<input type="number" inputmode="numeric" min="1" ${max ? `max="${max}"` : ''} id="${id}" value="1"></label>`;
const read = (el, id) => Math.max(1, Math.min(999, Math.floor(SW.num(el.querySelector(`#${id}`)?.value, 1))));
/** A pop-up whose taps come here. fn(target) for every button with data-k. */
function pop(title, html, fn) {
  document.getElementById('toast').classList.remove('show', 'has-action'); // it would cover the buttons
  const el = sheet(title, html);
  el.addEventListener('click', (e) => { const t = e.target.closest('[data-k]'); if (t && !t.disabled) fn(t, el); });
  return el;
}

/** The card, for the sheet and for fights. */
export function alchemist(b, empty, endButton) {
  const list = K.evocations(b); const plain = K.plain(b); const loot = K.loot(b); const on = K.lasting(b);
  const cell = (c, r) => { const n = K.count(b, c, r); return `<button class="${n ? '' : 'none'}" data-act="cardCell" data-c="${c}" data-r="${r}" aria-label="${c}, rank ${r}: ${n}">${n}</button>`; };
  return `<section class="card" id="cards"><h3>Material Cards</h3>
    ${K.kit(b) ? '' : `<p class="warn small">Evocations need an Alchemy Kit or a Card Shooter in use. <button class="chip" data-act="swbEdit" data-id="gear">Gear</button></p>`}
    <div class="card-case"><span></span>${K.COLORS.map((c) => `<span class="small">${K.SIGNS[c]}<br>${c}</span>`).join('')}
      ${K.RANKS.map((r) => `<b>${r}</b>${K.COLORS.map((c) => cell(c, r)).join('')}`).join('')}</div>
    <p class="muted small">Tap a number to buy, add or take away cards.</p>
    ${plain.length ? `<button class="wide primary" data-act="cardSort">Choose a color for ${plain.reduce((n, g) => n + (g.qty || 1), 0)} plain Material Card${plain.length > 1 || plain[0].qty > 1 ? 's' : ''}</button>` : ''}
    ${loot.length ? `<button class="wide" data-act="cardCraft">Make crude cards from loot (${loot.reduce((n, x) => n + (x.g.qty || 1), 0)})</button>` : ''}
    ${Object.entries(on).map(([k, r]) => `<div class="row spread"><span class="small"><b>${LASTS[k]}</b> rank ${K.RANKS[r]} is on, for 18 rounds</span><button class="chip" data-act="cardEnd" data-id="${k}">It ended</button></div>`).join('')}
    ${list.length ? `<details class="help" open><summary>Evocations (${list.length})</summary>${list.map((e) => `<details class="ref"><summary><span class="row spread swb-buy"><span><b>${esc(L.mark(e))}${esc(e.name)}</b> <span class="muted small">${K.needs(e).map(([c, n]) => `${K.SIGNS[c]}${n > 1 ? `×${n}` : ''}`).join(' ')}</span></span>
      <button class="chip primary" data-act="cardUse" data-id="${esc(e.id)}">Use</button></span><span class="small">${esc(e.sum)}</span></summary>${entryBody(e)}</details>`).join('')}</details>
    <p class="muted small">One Evocation a turn, as a Major or a Minor Action.</p>` : empty('Alchemist', 'Evocations')}
    ${endButton(b)}</section>`;
}

function openCell(c, r) {
  const pc = SW.pc(); const b = pc.build; const n = K.count(b, c, r); const rough = K.crude(b, c, r);
  const name = `${c} ${r}`; const bought = b.gear.some((g) => !g.found && K.cardOf(g)?.c === c && K.cardOf(g)?.r === r);
  pop(`${K.SIGNS[c]} ${c} cards, rank ${r}`, `<p>${esc(pc.name)} has <b>${n}</b>.${rough.length ? ` Crude: ${rough.map((g) => `${g.qty || 1} worth ${G(g.custom.sell)}`).join(', ')}.` : ''}</p>
    ${howMany('card-n')}
    <button class="wide primary" data-k="buy">Buy, ${G(K.PRICE[r])} each <span class="small">(${G(B.money(b).left)} left)</span></button>
    ${I.isOn() && I.bag().g ? `<button class="wide" data-k="purse">Buy from the party purse <span class="muted small">(${G(I.bag().g)} in it)</span></button>` : ''}
    <button class="wide" data-k="found">Found or given, no cost</button>
    ${n ? '<button class="wide" data-k="used">Used up or lost</button>' : ''}
    ${bought ? '<button class="wide" data-k="undo">Undo a purchase, money back</button>' : ''}
    <p class="muted small">To sell or hand over cards, use the Gear screen.</p>`, (t, el) => {
    const k = read(el, 'card-n'); const how = t.dataset.k;
    if (how === 'found') act(`${name}${times(k)}: added`, () => { K.found(b, c, r, k); B.touch(pc); });
    else if (how === 'used' || how === 'undo') act(`${name}: ${how === 'undo' ? 'purchase undone' : 'taken away'}`, () => { K.drop(b, c, r, k, how); B.touch(pc); });
    else {
      const purse = how === 'purse';
      if (!purse && B.money(b).left < K.PRICE[r] * k) { toast(`That costs ${G(K.PRICE[r] * k)}, and ${pc.name} has ${G(B.money(b).left)}`); return; }
      let why = ''; const was = K.count(b, c, r);
      if (purse && I.bag().g < K.PRICE[r] * k) { toast(`The purse has only ${G(I.bag().g)}`); return; }
      act(`${name}${times(k)}: bought`, () => { why = K.buy(b, c, r, k, purse); B.touch(pc); });
      if (K.count(b, c, r) === was) toast(why || 'Nothing was bought');
    }
  });
}

function openSort() {
  const pc = SW.pc(); const b = pc.build; const g = K.plain(b)[0];
  if (!g) return;
  let rank = K.plainRank(g); const most = g.qty || 1;
  const el = pop('Choose their color', `<p><b>${esc(B.itemOf(g).name)}</b>${times(most)}</p><div id="card-ranks"></div>${most > 1 ? howMany('card-n', most) : ''}
    <div class="chip-row">${K.COLORS.map((c) => chip(`data-k="color" data-v="${c}"`, false, `${K.SIGNS[c]} ${c}`)).join('')}</div>
    <button class="wide" data-k="color" data-v="">🎲 At random <span class="muted small">(for treasure)</span></button>
    ${g.found ? '' : '<p class="muted small">What you paid follows the rank: 20G, 200G, 2,000G or 20,000G.</p>'}`, (t) => {
    if (t.dataset.k === 'rank') { rank = t.dataset.v; ranks(); return; }
    if (!rank) { toast('Choose the rank first'); return; }
    const k = Math.min(most, read(el, 'card-n')); const c = t.dataset.v;
    act(`${k} card${k > 1 ? 's' : ''}: ${c || 'random colors'}, rank ${rank}`, () => { K.sort(b, g, c, rank, k); B.touch(pc); });
  });
  const ranks = () => { el.querySelector('#card-ranks').innerHTML = `<div class="chip-row"><span class="small">Rank</span>${K.RANKS.map((r) => chip(`data-k="rank" data-v="${r}"`, r === rank, r)).join('')}</div>`; };
  ranks();
}

function openCraft() {
  const pc = SW.pc(); const b = pc.build; const list = K.loot(b);
  if (!list.length) return;
  const el = pop('Crude cards from loot', `<p class="small">Each card takes 10 minutes without interruption and uses up the loot. You can still sell the card for the same money.</p>${list.some((x) => x.g.qty > 1) ? howMany('card-n') : ''}
    ${list.map((x) => `<div class="card-loot"><b>${esc(B.itemOf(x.g).name)}</b>${times(x.g.qty)} <span class="muted small">${G(x.worth)}, rank ${x.rank}${I.inBag(x.g) ? ', in the party bag' : ''}</span>
      <div class="chip-row">${x.colors.map((c) => chip(`data-k="${c}" data-id="${esc(x.g.uid)}"`, false, `${K.SIGNS[c]} ${c}`)).join('')}</div></div>`).join('')}`, (t) => {
    const x = list.find((y) => y.g.uid === t.dataset.id); const n = Math.min(x.g.qty || 1, read(el, 'card-n'));
    const name = B.itemOf(x.g).name;
    act(`${n} crude card${n > 1 ? 's' : ''}, ${t.dataset.k} ${x.rank}: ${n * 10} minutes`, () => { K.craft(b, x.g.uid, t.dataset.k, n); B.touch(pc); });
    addLog('track', `${pc.name}: crude ${t.dataset.k} ${x.rank} card${times(n)}`, `From ${name}, ${n * 10} minutes`);
  });
}

function openEvocation(e) {
  const pc = SW.pc(); const b = pc.build; const ways = K.ways(e); const texts = K.effects(e);
  const o = { way: ways[0], targets: 1, reduce: K.canReduce(b, e), combine: false, deluxe: false };
  o.rank = K.bestRank(b, e, o.way);
  const check = B.derive(b).checks.find((k) => k.name.startsWith('Evocation'));
  const draw = () => {
    if (!K.combines(b, o.rank)) o.combine = false;
    if (o.way !== 'major' || !K.deluxe(b)) o.deluxe = false;
    const p = K.plan(b, e, o); const multi = K.many(b, e, o.way);
    el.querySelector('#evo').innerHTML = `<p class="small">${esc(e.sum)}</p>
      <div class="chip-row">${ways.map((w) => chip(`data-k="way" data-v="${w}"`, w === o.way, WAYS[w])).join('')}</div>
      <div class="card-ranks">${K.RANKS.map((r, i) => `<button class="${i === o.rank ? 'primary' : ''}" data-k="rank" data-v="${i}" aria-pressed="${i === o.rank}" ${texts[i] || (i && texts[i - 1] && K.deluxe(b)) ? '' : 'disabled'}><b>${r}</b> <span class="small">${esc(texts[i] || 'No effect')}</span></button>`).join('')}</div>
      ${multi ? `<div class="row spread"><span>Targets</span><span class="row"><button class="chip" data-k="less" aria-label="One target less">−</button><b>${o.targets}</b><button class="chip" data-k="more" aria-label="One target more">＋</button></span></div>` : ''}
      <div class="chip-row">${K.canReduce(b, e) ? chip('data-k="reduce"', o.reduce, 'Card Reduction: one card less') : ''}
        ${K.combines(b, o.rank) ? chip('data-k="combine"', o.combine, `Combine Materials: ${K.combines(b, o.rank)} ${K.RANKS[K.lasting(b).combine]} as one ${K.RANKS[o.rank]}`) : ''}
        ${K.deluxe(b) && o.way === 'major' ? chip('data-k="deluxe"', o.deluxe, `Deluxe Materials: +${K.deluxe(b)}, works one rank lower`) : ''}</div>
      <p>${p.words ? `Takes <b>${esc(p.words)}</b>.` : ''}${p.short.length ? ` <span class="warn">Missing: ${p.short.map(([c, n]) => `${n} ${c}`).join(', ')}.</span>` : ''}</p>
      ${p.effect ? '' : '<p class="warn small">No effect at that rank.</p>'}
      <p class="muted small">${o.way === 'major' ? 'You roll one Evocation check, also for several targets. On an automatic failure the cards are lost.' : 'No check: the Success Value is 0, and a target that resists always manages to.'} ${esc([e.tar, e.range, e.dur, e.res && `Resistance: ${e.res}`].filter(Boolean).join(' · '))}</p>
      <button class="wide primary" data-k="go" ${p.effect ? '' : 'disabled'}>${o.way === 'major' ? '🎲 ' : ''}${p.short.length ? 'Use it without enough cards' : 'Use it'}</button>`;
  };
  const el = pop(e.name, '<div id="evo"></div>', (t) => {
    const { k, v } = t.dataset;
    if (k === 'way') { o.way = v; o.targets = 1; } else if (k === 'rank') o.rank = +v;
    else if (k === 'less') o.targets = Math.max(1, o.targets - 1); else if (k === 'more') o.targets = Math.min(20, o.targets + 1);
    else if (k === 'go') { use(pc, e, o, check); return; } else o[k] = !o[k];
    draw();
  });
  draw();
}

function use(pc, e, o, check) {
  const b = pc.build; const p = K.plan(b, e, o);
  const r = o.way === 'major' && check ? doCheck(`${e.name}: Evocation`, check.sv, check.kind, { mod: p.bonus }) : null;
  const failed = r?.auto === 'failure';
  act(`${e.name}: ${failed ? 'automatic failure, cards lost' : p.effect}`, () => { K.spend(b, p); B.touch(pc); });
  if (!failed) K.begin(b, e, o.rank - (p.bonus ? 1 : 0));
  addLog('track', `${pc.name}: ${e.name}`, `${failed ? 'Automatic failure, no effect' : `${p.effect}${o.targets > 1 ? `, on ${o.targets} targets` : ''}`}. ${WAYS[o.way]}. Used ${p.words || 'no cards'}`);
  B.touch(pc); emit();
}

export const actions = {
  cardCell: (el) => openCell(el.dataset.c, el.dataset.r),
  cardSort: openSort,
  cardCraft: openCraft,
  cardUse: (el, ev) => { ev?.preventDefault(); const e = L.library()?.entries.find((x) => x.id === el.dataset.id); if (e) openEvocation(e); },
  cardEnd: (el) => { const c = SW.pc(); K.end(c.build, el.dataset.id); B.touch(c); emit(); },
};
