// =============================================================
// views/swabyss.js — Abyss Enhancement, Essence Weaving and the
// materials of Abyssal Magic
// -------------------------------------------------------------
// Cards for the sheet and the Rolls screen, the window that enhances
// an item, and the choices on a spell. Rules live in ../swabyss.js.
// =============================================================

import { ui, emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, sheet, askConfirm } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as L from '../swlibrary.js';
import * as P from '../swplay.js';
import * as A from '../swabyss.js';
import { doCheck, rollDmg, show } from './swrolls.js';
import { on } from '../swbooks.js';

const { signed } = SW;
const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const para = (s) => esc(s).replace(/\n/g, '<br>');
const me = () => SW.pc();
const done = (c) => { B.touch(c); emit(); };
const own = (id) => me().build.gear.find((g) => g.uid === id);
const entry = (id) => L.library().entries.find((e) => e.id === id);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function abyssCards(c) {
  const b = c.build;
  return A.rules() ? hunter(b) + bornCard(b) + abyss(b) : '';
}

// ---------- a curse from birth ----------
/** The curse of a race that has one, on the sheet and in the builder. */
export function bornCard(b, building = false) {
  if (!A.bornCursed(b)) return '';
  const c = b.curse && A.curseOf(b.curse);
  const { redo } = B.raceOf(b).curse;
  const live = A.ownCurse(b);
  return `<section class="card"><h3>Abyss Curse</h3>
    ${c ? `<p class="small"><b>${esc(c.name)}</b>${b.curse.cursePick ? ` (${esc(b.curse.cursePick)})` : ''}${live ? '' : ' <span class="muted">not in effect now</span>'}<br>${esc(c.text)}</p>
      ${c.mod ? '<p class="muted small">This curse is written for a weapon or armor, so the sheet doesn\'t change any number for it.</p>' : ''}` : '<p class="small">Roll it, or choose the one your own dice gave.</p>'}
    ${building ? `<div class="row"><button class="grow ${c ? '' : 'primary'}" data-act="swaBornRoll">🎲 Roll ${c ? 'again' : 'the curse'}</button></div>
      <label>Curse<select data-swb="curse"><option value="">Choose…</option>${A.rules().curses.map((x) => `<option value="${x.roll}" ${b.curse?.curse === x.roll ? 'selected' : ''}>${x.roll[0]}-${x.roll[1]} ${esc(x.name)}</option>`).join('')}</select></label>`
    : c ? `<label class="toggle"><input type="checkbox" data-act="swaShallow" ${b.now?.shallow ? 'checked' : ''}><span>Inside a Shallow Abyss <span class="muted small">(the curse sleeps there)</span></span></label>
      <button class="chip" data-act="swaBornRedo" ${A.shards(b) < redo ? 'disabled' : ''}>🎲 Roll another (${redo} Abyss Shards, you have ${A.shards(b)})</button>` : `<button class="wide" data-act="swbEdit" data-id="race">Set the curse</button>`}</section>`;
}

// ---------- Dark Hunter ----------
function hunter(b) {
  if (!b.classes[A.HUNTER]) return '';
  const list = A.weavings(b);
  if (!list.length) return '<section class="card"><h3>Essence Weaving</h3><p class="muted small">Nothing learned yet. <button class="chip" data-act="swbEdit" data-id="feats">Choose weavings</button></p></section>';
  const power = A.mental(B.derive(b));
  const why = A.weaveUseBlock(b);
  const on = list.filter((e) => A.going(b, e));
  const row = (e) => `<details class="ref"><summary><span class="row spread swb-buy"><span><b>${esc(L.mark(e))}${esc(e.name)}</b>${e.cost ? ` <span class="muted small">${esc(e.cost)}</span>` : ''}</span>${button(e)}</span><span class="small">${esc(e.sum)}</span></summary>
    <p class="small">${para(e.text)}</p>${(e.rolls || []).length ? `<div class="chip-row">${e.rolls.map((x, i) => `<button class="chip" data-act="swaHurt" data-id="${esc(e.id)}" data-i="${i}">💥 Power ${x.power}${i ? ' (Daemon, Undead)' : ''}</button>`).join('')}</div>` : ''}</details>`;
  const chip = (act, e, label) => `<button class="chip ${why ? '' : 'primary'}" data-act="${act}" data-id="${esc(e.id)}" ${why ? 'disabled' : ''}>${label}</button>`;
  const button = (e) => (e.spectral === 'throw' ? '<span class="muted small">under Attacks</span>'
    : A.majorCap(e) ? chip('swaMajor', e, `🎲 ${signed(power)}`)
      : e.pay ? (b.now?.shallow ? '<span class="muted small">free here</span>' : chip('swaWeave', e, `Pay ${e.pay} HP`))
        : e.cost ? (e.shallow && b.now?.shallow ? '<span class="muted small">always on here</span>' : chip('swaWeave', e, A.going(b, e) ? 'Again' : 'Use')) : '');
  const active = list.filter((e) => e.cost || e.pay);
  const passive = list.filter((e) => !active.includes(e));
  return `<section class="card"><h3>Essence Weaving</h3>
    <p class="small">Mental Power <b>${power}</b>. Weavings are paid with HP.</p>
    <label class="toggle"><input type="checkbox" data-act="swaShallow" ${b.now?.shallow ? 'checked' : ''}> Inside a Shallow Abyss</label>
    ${on.length ? `<h4>In effect</h4>${on.map((e) => `<div class="row spread"><span class="small"><b>${esc(e.name)}</b><br>${esc(e.dur)}</span><button class="chip" data-act="swaStop" data-id="${esc(e.id)}">End</button></div>`).join('')}` : ''}
    ${why ? `<p class="warn small">${esc(why)}</p>` : ''}
    ${active.map(row).join('')}
    ${passive.length ? `<details class="help"><summary>Always on (${passive.length})</summary>${passive.map(row).join('')}</details>` : ''}</section>`;
}

// ---------- enhanced gear, curses, corruption, materials ----------
function abyss(b) {
  const armed = b.gear.some((g) => g.abyss?.length);
  const kit = A.kit(b);
  const magic = (b.now?.shallow || armed || b.corrupt?.length || b.classes['Abyss Gazer'] || kit.some((x) => x.n));
  if (!magic) return '';
  const curses = A.activeCurses(b);
  const skills = armed ? A.skills(b) : [];
  const level = A.corruptionLevel(b); const { limit, cost } = A.rules().corruption;
  return `<section class="card"><h3>Abyss</h3>
    ${skills.map(({ g, e, sv, extra }) => `<details class="ref"><summary><b>${esc(e.name)}</b> <span class="muted small">${esc(e.when)}</span></summary><p class="small">${esc(e.text)}</p>
      <div class="chip-row">${sv == null ? '' : `<button class="chip primary" data-act="swaSkill" data-uid="${g.uid}" data-id="${esc(e.id)}">🎲 Check ${signed(sv)} against ${{ fort: 'Fortitude', will: 'Willpower', eva: 'Evasion' }[e.vs]}</button>`}
      ${e.dmg ? `<button class="chip" data-act="swaSkillHurt" data-uid="${g.uid}" data-id="${esc(e.id)}">💥 Power ${e.dmg.power}${extra ? ` ${signed(extra)}` : ''}</button>` : ''}
      <button class="chip" data-act="swaCorrupt" data-uid="${g.uid}">Receive Abyss Corruption</button></div></details>`).join('')}
    ${curses.length ? `<details class="help"><summary>Curses that count now (${curses.length})</summary>${curses.map(({ g, r, c }) => `<p class="small"><b>${esc(c.name)}</b>${r.cursePick ? ` (${esc(r.cursePick)})` : ''} <span class="muted">${esc((g.custom || B.gearById(g.id) || {}).name || '')}</span><br>${esc(c.text)}</p>`).join('')}<p class="muted small">Plain number changes are already in the sheet. Watch for the rest yourself.</p></details>` : ''}
    ${b.corrupt?.length ? `<h4>Abyss Corruption${level ? `: level ${level} of ${limit}` : ''}</h4>${level >= limit ? '<p class="warn small">The mind is lost to Daemonization. This character now belongs to the GM.</p>' : ''}
      ${b.corrupt.map((x) => `<div class="row spread"><span class="small">${esc(A.corruptionRow(x)?.text || '')}${x.note ? ` <b>${esc(x.note)}</b>` : ''}</span><span class="row"><button class="chip" data-act="swaCleanse" data-id="${x.id}">Remove</button></span></div>`).join('')}
      <p class="muted small">Removing one takes ${cost} Abyss Shards, or a destroyed Abyss Core.</p>` : ''}
    <details class="help" ${b.classes['Abyss Gazer'] ? 'open' : ''}><summary>Shards and materials</summary>
      ${kit.map((x) => `<div class="row spread"><span class="small">${esc(x.name)}: <b>${x.n}</b></span><span class="row"><button class="chip" data-act="swaSpend" data-id="${esc(x.id)}" ${x.n ? '' : 'disabled'} aria-label="Use one ${esc(x.name)}">−</button><button class="chip" data-act="swaGain" data-id="${esc(x.id)}" aria-label="Found one ${esc(x.name)}">+</button></span></div>`).join('')}
      <p class="muted small">+ adds one you found. Buy Daemon's Blood under Gear.</p>
      <button class="chip" data-act="swaCorrupt">Receive Abyss Corruption</button></details></section>`;
}

// ---------- enhancing an item ----------
/** The button for an item, or ''. */
export const enhanceChip = (g) => (A.enhanceable(g) && (on('abyss') || g.abyss?.length) ? `<button class="chip" data-act="swaOpen" data-id="${g.uid}">Abyss Enhancement${g.abyss?.length ? ` (${g.abyss.length})` : '…'}</button>` : '');

function openEnhance(id) {
  const c = me(); const b = c.build;
  let g = own(id);
  const r = A.rules();
  const f = { id: '', pick: '', ready: false, both: false, fee: A.feeFor(g) };
  const el = sheet('Abyss Enhancement', '<div id="swa-box"></div>');
  const box = el.querySelector('#swa-box');
  const plain = () => (g.custom || B.gearById(g.id)).name;
  const draw = () => {
    const list = A.choices(g);
    const e = list.find((x) => x.id === f.id);
    const have = A.shards(b);
    const full = (g.abyss?.length || 0) >= r.shards.length;
    const asks = !e?.ask ? null : e.ask === 'package' ? r.packages : (e.ask === 'class' ? r.classes : r.types).map(([, n]) => n).filter((n) => !/^Any /.test(n));
    const why = !e ? '' : A.enhanceBlock(b, g, e, f.ready);
    const opt = (x) => `<option value="${esc(x.id)}" ${x.id === f.id ? 'selected' : ''}>${esc(x.name)}</option>`;
    box.innerHTML = `<p><b>${esc(B.itemOf(g).name)}</b><br><span class="muted small">Abyss Shards: ${have}. The work takes one day.</span></p>
      ${(g.abyss || []).map((x, i) => { const k = A.curseOf(x); return `<div class="swa-one"><b>${esc(A.title(x))}</b>${x.lost ? ' <span class="muted small">(lost)</span>' : ''}<br><span class="small">Curse: <b>${esc(k?.name || '?')}</b>${x.cursePick ? ` (${esc(x.cursePick)})` : ''}, ${k?.on === 'carried' ? 'while you carry it' : 'while it is in use'}<br>${esc(k?.text || '')}</span>
        <div class="chip-row"><button class="chip" data-redo="${i}" ${have < A.redoCost(g) ? 'disabled' : ''}>🎲 New curse (${plural(A.redoCost(g), 'shard')})</button></div></div>`; }).join('')}
      ${(g.abyss?.length || 0) > 1 ? `<button class="chip" data-redo="all" ${have < A.redoCost(g, true) ? 'disabled' : ''}>🎲 Both curses (${A.redoCost(g, true)} shards)</button>` : ''}
      ${full ? '<p class="muted small">Two enhancements is the most an item can have.</p>' : `
      <label>${g.abyss?.length ? 'Second enhancement' : 'Enhancement'}<select data-f="id"><option value="">Choose…</option><optgroup label="Abyss Enhancement">${list.filter((x) => !x.skill).map(opt).join('')}</optgroup><optgroup label="Abyss Skills">${list.filter((x) => x.skill).map(opt).join('')}</optgroup></select></label>
      ${e?.skill ? `<p class="small"><b>${esc(e.when)}.</b> ${esc(e.text)}</p><p class="muted small">Its curse comes from the additional table, and using it can bring Abyss Corruption.</p>` : e?.text ? `<p class="small">${esc(e.text)}</p>` : ''}
      ${e?.implement && !g.implement && !B.isStaff(g) ? '<p class="warn small">This weapon isn\'t a magical implement, so it would do nothing.</p>' : ''}
      ${asks ? `<label>${{ class: 'Classification', type: 'Type', package: 'Check package' }[e.ask]}<select data-f="pick"><option value="">Choose…</option>${asks.map((n) => `<option ${n === f.pick ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : ''}
      <label>Cost of the work (G)<input type="number" inputmode="numeric" min="0" data-f="fee" value="${f.fee ?? ''}" placeholder="not in the book"></label>
      ${f.fee == null && A.feeFor(g) == null ? '<p class="muted small">The book gives no price for this rank. Enter what your GM decides.</p>' : ''}
      <label class="toggle"><input type="checkbox" data-f="ready" ${f.ready ? 'checked' : ''}> Bought or found already enhanced (no shards)</label>
      ${e?.skill ? '' : `<label class="toggle"><input type="checkbox" data-f="both" ${f.both ? 'checked' : ''}> Roll the curse on both tables (optional rule)</label>`}
      ${why ? `<p class="warn small">${esc(why)}</p>` : ''}
      <button class="wide primary" data-go ${!e || why || (e.ask && !f.pick) ? 'disabled' : ''}>Enhance${f.ready ? '' : ` (${plural(A.shardCost(g), 'shard')})`} and roll the curse</button>`}
      ${g.abyss?.length ? '<button class="chip danger" data-undo>Remove the last one</button>' : ''}`;
  };
  draw();
  const said = (what, recs) => {
    const words = recs.map((x) => `${A.curseOf(x).name}: ${A.curseOf(x).text}`).join('\n');
    addLog('dice', what, words);
    toast(`Curse: ${recs.map((x) => A.curseOf(x).name).join(' and ')}`);
    B.touch(c); emit(); draw();
  };
  el.addEventListener('change', (ev) => {
    const key = ev.target.dataset.f;
    if (!key) return;
    f[key] = ev.target.type === 'checkbox' ? ev.target.checked : key === 'fee' ? SW.num(ev.target.value, null) : ev.target.value;
    if (key === 'id') f.pick = '';
    draw();
  });
  el.addEventListener('click', async (ev) => {
    const t = ev.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.redo) {
      const all = t.dataset.redo === 'all';
      if (A.redo(b, g, all ? null : +t.dataset.redo, f)) said(`${c.name}: new curse on ${plain()}`, all ? g.abyss : [g.abyss[+t.dataset.redo]]);
    } else if ('go' in t.dataset) {
      const x = A.enhance(b, g, f.id, { pick: f.pick, fee: f.fee || 0, ready: f.ready, both: f.both });
      if (!x) return;
      g = x.g;
      Object.assign(f, { id: '', pick: '' });
      said(`${c.name}: Abyss Enhancement on ${plain()}, ${A.title(x.r)}`, [x.r]);
    } else if ('undo' in t.dataset) {
      g.abyss.pop();
      if (!g.abyss.length) delete g.abyss;
      B.touch(c); emit(); draw();
    }
  });
}

// ---------- enhancing a spell ----------
/** Enhancements ticked for a spell on screen. */
export const chosen = (e) => { const all = (ui.swaEnh ??= {}); return (all[e.id] ??= new Set()); };
export function spellBox(b, e) {
  if (!e.enh?.length) return '';
  return `<div class="swa-enh"><h4>Enhancement</h4>${e.enh.map((x, i) => {
    const head = `<b>${esc(A.rules() ? A.matName(x) : x.mat)}</b> <span class="muted">${esc(x.dur)}</span>`;
    if (!b) return `<p class="small">${head}<br>${esc(x.text)}</p>`;
    const on = A.running(b, e, i);
    return `<label class="toggle"><input type="checkbox" data-act="swaPick" data-id="${esc(e.id)}" data-i="${i}" ${chosen(e).has(i) ? 'checked' : ''}> <span class="small">${head}${on ? ' <b>(paid, still going)</b>' : ''}<br>${esc(x.text)}</span></label>${on ? `<button class="chip" data-act="swaEnhEnd" data-id="${esc(e.id)}" data-i="${i}">It has ended</button>` : ''}`;
  }).join('')}</div>`;
}

// ---------- taps ----------
export const actions = {
  swaBornRoll: () => {
    const c = me(); const b = c.build;
    b.curse = A.newCurse(b);
    toast(`Curse: ${A.curseOf(b.curse).name}`);
    done(c);
  },
  swaBornRedo: async () => {
    const c = me(); const b = c.build;
    const old = A.curseOf(b.curse);
    const cost = B.raceOf(b).curse.redo;
    if (!(await askConfirm(`Use ${cost} Abyss Shards to roll another curse? The shards are gone even if you then keep "${old.name}".`, 'Roll'))) return;
    const r = A.redoOwn(b);
    if (!r) return;
    const got = A.curseOf(r);
    addLog('dice', `${c.name}: new Abyss Curse, ${got.name}`, got.text);
    done(c); // the shards are spent, whatever comes next
    if (await askConfirm(`Rolled "${got.name}": ${got.text} Take it instead of "${old.name}"?`, 'Take it')) { b.curse = r; done(c); }
  },
  swaShallow: (el) => { const c = me(); P.now(c.build).shallow = el.checked; done(c); },
  swaWeave: (el) => {
    const c = me(); const e = entry(el.dataset.id);
    const n = A.weave(c.build, e);
    addLog('track', `${c.name}: ${e.name}`, `Costs ${n} HP. ${e.sum}`);
    toast(`${e.name}: ${n} HP`);
    done(c);
  },
  swaStop: (el) => { const c = me(); A.stopWeave(c.build, el.dataset.id); done(c); },
  swaMajor: (el) => {
    const c = me(); const e = entry(el.dataset.id);
    doCheck(e.name, A.mental(B.derive(c.build)), 'contest', { hpCost: A.majorCap(e) });
    emit();
  },
  swaHurt: (el) => {
    const e = entry(el.dataset.id); const x = e.rolls[+el.dataset.i];
    rollDmg({ name: e.name, power: x.power, crit: +x.crit, extra: A.mental(B.derive(me().build)), magic: true });
  },
  swaSkill: (el) => {
    const s = A.skills(me().build).find((x) => x.g.uid === el.dataset.uid && x.e.id === el.dataset.id);
    doCheck(s.e.name, s.sv, 'contest'); emit();
  },
  swaSkillHurt: (el) => {
    const { e, extra } = A.skills(me().build).find((x) => x.g.uid === el.dataset.uid && x.e.id === el.dataset.id);
    rollDmg({ name: e.name, power: e.dmg.power, crit: e.dmg.crit, extra, magic: !!e.dmg.magic });
  },
  swaCorrupt: (el) => {
    const c = me();
    const r = A.corrupt(c.build, el.dataset.uid);
    const { limit } = A.rules().corruption;
    show({ label: `${c.name}: Abyss Corruption`, big: r.roll, answer: r.level >= limit ? 'Lost to Daemonization' : r.row.level ? `Corruption level ${r.level}` : '', good: false, lines: [`[${r.dice[0]}, ${r.dice[1]}]`, r.row.text, r.note].filter(Boolean) });
    done(c);
  },
  swaCleanse: async (el) => {
    const c = me(); const b = c.build;
    const { cost } = A.rules().corruption;
    const pay = A.shards(b) >= cost;
    if (!(await askConfirm(pay ? `Remove this with ${cost} Abyss Shards? You have ${A.shards(b)}.` : `You have ${A.shards(b)} of ${cost} Abyss Shards. Was an Abyss Core destroyed instead?`, pay ? `Pay ${cost} shards` : 'Yes, remove it'))) return;
    A.cleanse(b, el.dataset.id, !pay); done(c);
  },
  swaGain: (el) => { const c = me(); A.gain(c.build, el.dataset.id); done(c); },
  swaSpend: (el) => { const c = me(); A.take(c.build, el.dataset.id, 1); done(c); },
  swaOpen: (el) => openEnhance(el.dataset.id),
  swaPick: (el) => { const s = chosen(entry(el.dataset.id)); const i = +el.dataset.i; if (el.checked) s.add(i); else s.delete(i); emit(); },
  swaEnhEnd: (el) => { const c = me(); A.stopEnh(c.build, entry(el.dataset.id), +el.dataset.i); done(c); },
};
