// =============================================================
// views/swarcane.js — the Bibliomancer's screens
// -------------------------------------------------------------
// The Arcane Magic card on the sheet, getting spells, and the form to
// type a spell in. Rules live in ../swarcane.js.
// =============================================================

import { ui, emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, sheet, closeSheet, askConfirm, askText } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as P from '../swplay.js';
import * as A from '../swarcane.js';
import { doCheck, rollDmg } from './swrolls.js';

const { signed } = SW;
const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const para = (s) => esc(s).replace(/\n/g, '<br>');
const me = () => SW.pc();
const done = (c) => { B.touch(c); emit(); };
/** Spells opened on the card, so they stay open after a roll. */
const opened = () => (ui.arcOpen ??= new Set());
const NO_CRIT = 13; // a blank Crit Value never crits

// ---------- a spell in full ----------
/** The facts of a spell, for the Library and the sheet. */
export function arcaneBody(s, casting = '') {
  const facts = [['Rank', s.rank], ['Cost', s.mp == null ? '' : `MP${s.mp}`], ['Target', s.tar], ['Range/Area', s.range], ['Duration', s.dur], ['Resistance', s.res], ['Type', s.type]].filter(([, v]) => v);
  return `<dl class="swl-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${s.text ? `<p class="small">${para(s.text)}</p>` : ''}
    ${s.power == null ? '' : `<p class="small">Power ${s.power}, ${s.crit == null ? "can't crit" : `Crit Value ${s.crit}`}</p>`}
    ${A.blank(s) ? '<p class="warn small">Not filled in yet. Your books here only give its name and rank.</p>' : ''}
    ${casting}<button class="chip" data-act="arcEdit" data-id="${esc(s.id)}">${A.blank(s) ? 'Fill it in' : 'Edit'}</button>
    <p class="muted small">${esc(`Arcane Magic, rank ${s.rank}, from ${A.CLS} level ${s.lvl} · ${s.src}`)}</p>`;
}

/** Above the list in the Library. */
export const arcaneBar = () => `<section class="card"><h3>Arcane Magic</h3>
  <p class="small">The preview has no spell list, so the spells are yours to type in. They are shared by all campaigns, and importing your book file doesn't change them.</p>
  <button class="wide primary" data-act="arcEdit">＋ Type in a spell</button></section>`;

/** Slots, prices and times, on the class page. */
export function arcaneTables() {
  const r = A.rules();
  if (!r) return '';
  const row = (cells) => `<tr>${cells.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`;
  const head = (cells) => `<tr>${cells.map((x) => `<th>${x}</th>`).join('')}</tr>`;
  return `<section class="card"><details class="ref"><summary><b>Prepared slots at each level</b></summary>
      <table class="swl-table">${head(['Level', ...A.RANKS.map((n) => `Rank ${n}`)])}${r.slots.map((x, i) => row([i + 1, ...A.RANKS.map((n) => x[n - 1] || '–')])).join('')}</table></details>
    <details class="ref"><summary><b>Prices and times</b></summary><div class="mon-scroll">
      <table class="swl-table">${head(['Rank', 'Buy', 'Sell', 'Sell, new to the Guild', 'Analysis', 'Prepare'])}${A.RANKS.map((n, i) => row([n, G(r.price[i]), G(r.sell[i]), G(r.sellNew[i]), r.analyze[i], r.prepare[i]])).join('')}</table></div></details>
    <p class="muted small">${esc(r.src)}</p></section>`;
}

// ---------- the card on the sheet ----------
/** `building`: in the builder, where there is nothing to cast yet. */
export function arcaneCard(c, building = false) {
  const b = c.build;
  if (!A.rules() || !A.level(b)) return '';
  const list = A.known(b);
  const used = list.filter((x) => x.ready);
  const slots = A.slots(b).map((n, i) => (n ? `${n} of rank ${i + 1}` : '')).filter(Boolean).join(', ');
  const crit = A.critValue(b);
  const d = B.derive(b);
  const rows = (of) => of.map((x) => spellRow(b, d, x, building)).join('');
  const others = list.filter((x) => !x.ready);
  return `<section class="card"><h3>Arcane Magic</h3>
    <p class="small">Prepared slots: <b>${esc(slots)}</b>. A slot also takes a lower rank.</p>
    ${building ? '' : `<div class="row spread"><span class="small">Critical failure value: <b>${crit ?? 'not rolled'}</b></span><button class="chip ${crit == null ? 'primary' : ''}" data-act="arcCrit">🎲 ${crit == null ? 'Roll it for this session' : 'New session'}</button></div>`}
    <h4>Prepared (${used.length})</h4>${rows(used) || '<p class="muted small">Nothing prepared.</p>'}
    ${others.length ? `<h4>Not prepared</h4>${building ? '' : `<p class="muted small">Casting these is an emergency casting: a Major Action only, and it fails when the dice show the critical failure value.</p>`}${rows(others)}` : ''}
    <button class="wide" data-act="arcGet">Buy a spell or add a found one</button></section>`;
}
function spellRow(b, d, x, building) {
  const { k, s, ready } = x;
  const id = esc(s.id);
  const mp = A.mpCost(b, s, d);
  const why = A.castBlock(b, x);
  const state = k.wait ? `the Guild needs ${k.wait}` : k.found ? 'found Grimoire' : '';
  const cannot = A.learned(k) && !ready ? A.readyBlock(b, s.id) : '';
  const can = d.magic.find((m) => m.cls === A.CLS);
  const casting = building ? '' : `<div class="chip-row"><button class="chip primary" data-act="arcCast" data-id="${id}" ${why ? 'disabled' : ''}>🎲 ${ready ? 'Cast' : 'Emergency casting'}${mp == null ? '' : ` (${mp} MP)`}</button>
      ${s.power == null ? '' : `<button class="chip" data-act="arcPower" data-id="${id}">${s.use === 'heal' ? '💚' : '💥'} Power ${s.power}</button>`}</div>
    ${why ? `<p class="warn small">${esc(why)}</p>` : `<p class="muted small">Casting ${signed(can.cast)}, Magic Power ${can.power}. Only a Limited Move this turn.</p>`}`;
  const chips = [
    A.learned(k) ? `<button class="chip" data-act="arcReady" data-id="${id}" ${cannot ? 'disabled' : ''}>${ready ? 'Take out of its slot' : 'Prepare'}</button>${cannot ? ` <span class="muted small">${esc(cannot)}</span>` : ''}` : '',
    k.found && !building ? `<button class="chip" data-act="arcSell" data-id="${id}">Sell to the Guild (${G(A.sellPrice(s, k))})</button>` : '',
    k.wait ? `<button class="chip" data-act="arcTaught" data-id="${id}">The time has passed: learn it</button>` : '',
    `<button class="chip danger" data-act="arcDrop" data-id="${id}">Remove</button>`,
  ].join('');
  return `<details class="ref" ${opened().has(s.id) ? 'open' : ''}><summary data-act="arcOpen" data-id="${id}"><b>${esc(s.name)}</b> <span class="muted small">rank ${s.rank}${state ? ` · ${esc(state)}` : ''}</span>${s.sum && A.blank(s) ? `<br><span class="small">${esc(s.sum)}</span>` : ''}</summary>
    ${arcaneBody(s, casting)}<div class="chip-row">${chips}</div></details>`;
}

// ---------- getting spells ----------
function openGet() {
  const c = me(); const b = c.build;
  const el = sheet('Arcane Magic', '<div id="arc-box"></div>');
  const box = el.querySelector('#arc-box');
  let fresh = false;
  const draw = () => {
    const list = A.missing(b);
    box.innerHTML = `<p>Money left: <b>${G(B.money(b).left)}</b></p>
      <label class="toggle"><input type="checkbox" data-fresh ${fresh ? 'checked' : ''}><span>Found spells are new to the Guild <span class="muted small">(sells for more, but has to be analyzed)</span></span></label>
      ${list.map((s) => {
        const why = A.buyBlock(b, s);
        return `<div class="arc-get"><b>${esc(s.name)}</b> <span class="muted small">rank ${s.rank}${A.blank(s) ? ' · not filled in' : ''}</span>
          <div class="chip-row"><button class="chip ${why ? '' : 'primary'}" data-buy="${esc(s.id)}" ${why ? 'disabled' : ''}>Buy (${G(A.price(s))})</button><button class="chip" data-find="${esc(s.id)}">Found it</button>${why ? ` <span class="muted small">${esc(why)}</span>` : ''}</div></div>`;
      }).join('') || '<p class="muted small">Every spell you typed in is on this sheet already.</p>'}
      <button class="wide" data-new>＋ Type in another spell</button>`;
  };
  draw();
  el.addEventListener('change', (e) => { if ('fresh' in e.target.dataset) fresh = e.target.checked; });
  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if ('new' in t.dataset) { openForm(null, openGet); return; }
    const s = A.spellById(t.dataset.buy || t.dataset.find);
    if (!s) return;
    if (t.dataset.buy) {
      if (!A.buy(b, s)) return;
      addLog('track', `${c.name} learned ${s.name}`, `Bought from the Guild of Arcane Manuscripts for ${G(A.price(s))}`);
      toast(b.arcane.ready.includes(s.id) ? `Bought and prepared ${s.name}` : `Bought ${s.name}. No free slot`);
    } else {
      A.find(b, s, fresh);
      toast(`Added the Grimoire with ${s.name}`);
    }
    done(c); draw();
  });
}

/** Type in a spell. Every field but the name and rank may stay empty. */
function openForm(id, after = closeSheet) {
  const s = id ? A.spellById(id) : { rank: 1, use: 'damage' };
  const text = (k, label, hint = '') => `<label>${label}<input type="text" data-f="${k}" value="${esc(s[k] ?? '')}" placeholder="${hint}"></label>`;
  const num = (k, label, hint = '') => `<label>${label}<input type="number" inputmode="numeric" min="0" data-f="${k}" value="${s[k] ?? ''}" placeholder="${hint}"></label>`;
  const own = id && s.src === 'Typed in by you';
  const el = sheet(id ? 'Edit spell' : 'New Arcane Magic spell', `${text('name', 'Name')}
    <div class="sw-fields"><label>Rank<select data-f="rank">${A.RANKS.map((n) => `<option ${n === s.rank ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      ${num('mp', 'MP cost', 'asked each time')}${text('tar', 'Target')}${text('range', 'Range/Area')}${text('dur', 'Duration')}${text('res', 'Resistance')}${text('type', 'Type', 'Fire, Curse…')}
      <label>What the Power is for<select data-f="use"><option value="damage" ${s.use === 'heal' ? '' : 'selected'}>Damage</option><option value="heal" ${s.use === 'heal' ? 'selected' : ''}>Healing</option></select></label>
      ${num('power', 'Power', 'blank = no dice')}${num('crit', 'Crit Value', "blank = can't crit")}</div>
    <label>Effect<textarea rows="4" data-f="text">${esc(s.text || '')}</textarea></label>
    <p class="muted small">Leave out what you don't know. You can fill it in later. Shared by all campaigns.</p>
    <div class="row spread">${own ? `<button class="danger" data-del>${s.given ? 'Clear' : 'Delete'}</button>` : '<span></span>'}<button class="primary" data-save>Save</button></div>`);
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-save]')) {
      const f = Object.fromEntries([...el.querySelectorAll('[data-f]')].map((x) => [x.dataset.f, x.value]));
      try { A.saveSpell(id, f); } catch (err) { toast(err.message); return; }
      toast(`Saved ${f.name.trim()}`);
      emit(); after();
    } else if (e.target.closest('[data-del]')) {
      const ask = s.given ? `Clear what you typed for "${s.name}"?` : `Delete "${s.name}"? It also disappears from every character who has it.`;
      if (await askConfirm(ask, s.given ? 'Clear' : 'Delete')) { A.removeSpell(id); emit(); }
    }
  });
}

// ---------- taps ----------
const pick = (el) => A.known(me().build).find((x) => x.s.id === el.dataset.id);
export const actions = {
  // The browser opens and closes the row; this only remembers it.
  arcOpen: (el) => { if (el.parentElement.open) opened().delete(el.dataset.id); else opened().add(el.dataset.id); },
  arcEdit: (el) => openForm(el.dataset.id || null),
  arcGet: () => openGet(),
  arcCrit: () => {
    const c = me();
    A.forgetCrit(c.build);
    const n = A.rollCrit(c.build);
    addLog('dice', `${c.name}: critical failure value ${n}`);
    toast(`Critical failure value: ${n}`);
    done(c);
  },
  arcReady: (el) => {
    const c = me(); const { s, ready } = pick(el);
    if (!A.setReady(c.build, s.id, !ready)) return;
    if (!ready && c.build.done) toast(`Preparing it takes ${A.rules().prepare[s.rank - 1]}`);
    done(c);
  },
  arcSell: async (el) => {
    const c = me(); const { s, k } = pick(el);
    const free = s.rank <= A.maxRank(c.build);
    if (!(await askConfirm(`Sell the Grimoire with ${s.name} for ${G(A.sellPrice(s, k))}? ${free ? (k.fresh ? `The Guild teaches you the spell in about ${A.rules().analyze[s.rank - 1]}. Until then you can't cast it.` : 'The Guild teaches you the spell for free.') : "Its rank is too high for you, so you won't learn it, and the Grimoire is gone."}`, 'Sell'))) return;
    const r = A.sell(c.build, s.id);
    addLog('track', `${c.name} sold the Grimoire with ${s.name}`, `${G(r.g)}${r.learned ? ', and learned the spell' : r.wait ? `. The Guild analyzes it for ${r.wait}` : ''}`);
    done(c);
  },
  arcTaught: (el) => { const c = me(); const { s } = pick(el); A.taught(c.build, s.id); toast(`Learned ${s.name}`); done(c); },
  arcDrop: async (el) => {
    const c = me(); const { s, k } = pick(el);
    if (!(await askConfirm(`Take ${s.name} off this sheet?${k.paid ? ` The ${G(k.paid)} come back, since a bought spell can't be sold.` : ''}`, 'Remove'))) return;
    A.drop(c.build, s.id);
    done(c);
  },
  arcCast: async (el) => {
    const c = me(); const b = c.build; const x = pick(el);
    if (!x || A.castBlock(b, x)) return;
    const d = B.derive(b);
    let mp = A.mpCost(b, x.s, d);
    if (mp == null) {
      const typed = await askText(`MP for ${x.s.name}`, '');
      if (typed == null) return;
      mp = Math.max(0, SW.num(typed));
    }
    if (!P.spendMp(b, mp)) { toast('Not enough MP'); return; }
    const fatal = x.ready ? null : A.critValue(b) ?? A.rollCrit(b);
    const r = doCheck(`${x.s.name} (${mp} MP${x.ready ? '' : ', emergency'})`, d.magic.find((m) => m.cls === A.CLS).cast, 'contest', { fatal });
    if (r.auto === 'fatal') toast(`Critical failure. New value: ${A.rollCrit(b)}`);
    done(c);
  },
  arcPower: (el) => {
    const { s } = pick(el);
    const { power } = B.derive(me().build).magic.find((m) => m.cls === A.CLS);
    rollDmg({ name: s.name, power: s.power, crit: s.crit ?? NO_CRIT, extra: power, magic: true }, { heal: s.use === 'heal' ? 'HP' : '' });
  },
};
