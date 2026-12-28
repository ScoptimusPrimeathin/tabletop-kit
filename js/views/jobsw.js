// =============================================================
// views/jobsw.js — Sword World on the Jobs screen: enemies for a
// part, the rewards at the end, and notices from the books.
// Rules in ../jobsw.js.
// =============================================================

import { ui, emit, save } from '../state.js';
import { addLog, removeEntries } from '../log.js';
import { esc, sheet, closeSheet, toast } from '../ui.js';
import * as J from '../jobs.js';
import * as SWJ from '../jobsw.js';
import * as B from '../swbuilder.js';
import * as M from '../swmonsters.js';
import * as SW from '../swordworld.js';
import * as F from '../swfight.js';
import { offText } from '../swbooks.js';
import { bookText } from './swextras.js';
import { openSession } from './swplay.js';
import { openQuests } from './swquest.js';

const { num } = SW;
const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const chip = (name, label, data = '', cls = '') => `<button class="chip ${cls}" data-act="${name}" ${data}>${label}</button>`;
const top = () => { document.getElementById('main').scrollTop = 0; };
const keep = () => { save('jobs'); emit(); };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const names = (foes) => foes.map((f) => `${f.name}${f.n > 1 ? ` ×${f.n}` : ''}`).join(', ');

// ---------------------------------------------------------------
// Notices
// ---------------------------------------------------------------
/** More rows for a notice or a job: [[name, html]]. */
export function noticeFacts(n) {
  const r = SWJ.requestOf(n);
  if (r) return [['What', esc(r.details)], ['Pays each', G(r.reward)], ['From', `<span class="muted small">${esc(r.src)}</span>`]];
  if (n.sw || !SWJ.on()) return [];
  const pay = SWJ.payOf(n);
  return [['Pays each', pay != null && `${G(pay)}${n.pay == null ? ' <span class="muted small">usual at your level</span>' : ''}`]];
}
export const noticeText = (n) => { const r = SWJ.requestOf(n); return r ? bookText(r.intro) : ''; };
export const takeLabel = (n) => (n.sw?.shallow ? 'Get ready for the Shallow Abyss' : 'Take this request');

/** A notice from a book opens the screen that plays it. */
export function takeFromBook(n) {
  if (SWJ.busy()) { toast('Finish or stop the scenario you are in first'); openQuests(); return; }
  const r = SWJ.requestOf(n);
  if (r) (J.data().reqs ??= []).push(r.id);
  J.dropNotice(n.id);
  openQuests(r ? { request: r.id } : { shallow: true });
}

// ---------------------------------------------------------------
// Enemies of the part you are in
// ---------------------------------------------------------------
const ENDED = { won: '✓ You beat them', lost: 'They won', fled: 'You got away', other: 'The fight is over' };

export function foesBox(j, p) {
  if (!SWJ.hasMonsters()) return '';
  const id = `data-id="${j.id}"`, foes = p.foes || [], who = SWJ.partyOf(j);
  const head = `<h4>Enemies</h4>`;
  const for_ = `<p class="muted small">For ${plural(who.n, 'character')} at level ${who.al}. ${esc(offText())}</p>`;
  if (!foes.length) return `<div class="job-foes">${head}<div class="chip-row">${chip('jswRoll', '⚔️ Suggest enemies', id)}${chip('jswSetup', 'Who fights?', id)}</div>${for_}</div>`;
  const pcs = B.builtPcs().length;
  return `<div class="job-foes">${head}
    ${foes.map((f, i) => `<button class="mon-row" data-act="jswFoe" ${id} data-i="${i}" ${p.fight ? 'disabled' : ''}><span class="mon-level">${f.level ?? '—'}</span><span class="grow"><b>${esc(f.name)}</b>${f.n > 1 ? ` ×${f.n}` : ''}${f.boss ? ' <span class="small">boss</span>' : ''}${f.shards ? `<br><span class="muted small">carries ${plural(f.shards, 'Sword Shard')}</span>` : ''}</span>${p.fight ? '' : '<span class="muted">›</span>'}</button>`).join('')}
    ${p.fight ? `<p class="small"><b>${ENDED[p.fight]}.</b>${p.fight === 'won' ? ' <span class="muted">Their XP waits in End of session.</span>' : ''}</p><div class="chip-row">${chip('jswRoll', '⚔️ Another fight', id)}</div>` : `
    ${F.fight() ? `<button class="wide" data-act="jswBack">⚔️ Back to the fight</button>` : pcs ? `<button class="wide" data-act="jswFight" ${id}>⚔️ Play it on the fight screen</button>` : ''}
    <div class="chip-row">${chip('jswRoll', '🎲 Others', id)}${chip('jswFoe', '＋ Add one', `${id} data-i="${foes.length}"`)}${chip('jswSetup', 'Who fights?', id)}${pcs && !F.fight() ? chip('jswWon', 'We won without the app', id) : ''}</div>${for_}`}</div>`;
}
/** The enemies you met in an earlier part. */
export const foesMet = (p) => (p.foes?.length && SWJ.on() ? `<br><span class="muted">⚔️ ${esc(names(p.foes))}</span>` : '');

const isBoss = (p) => p.kind === J.PARTS[2];
function suggest(j, p, type = '', boss = isBoss(p)) {
  const foes = SWJ.suggestFoes(SWJ.partyOf(j), boss, type);
  if (!foes.length) { toast('No fitting enemies in the books that are on'); return; }
  p.foes = foes;
  delete p.fight;
  keep();
}

/** How many characters, their level, and what kind of enemies. */
function openSetup(j, p) {
  const who = SWJ.partyOf(j);
  const el = sheet('Who fights?', `<div class="sw-fields">
      <label>Characters<input type="number" inputmode="numeric" min="1" max="${F.MAX_SIDE}" id="js-n" value="${who.n}"></label>
      <label>Their level<input type="number" inputmode="numeric" min="1" id="js-al" value="${who.al}"></label></div>
    <label>Enemies<select id="js-type"><option value="">Any type</option>${M.TYPES.filter((t) => t !== 'Other').map((t) => `<option>${t}</option>`).join('')}</select></label>
    <label class="toggle"><input type="checkbox" id="js-boss" ${isBoss(p) ? 'checked' : ''}> A boss leads them</label>
    <p class="muted small">The book suggests as many enemies as characters, at their level, one of them a level higher. A boss is one or two levels higher. A monster with several sections counts as several (Core Rulebook I, p. 359).</p>
    <button class="primary wide" data-go>Suggest enemies</button>`);
  const v = (id) => el.querySelector(`#js-${id}`);
  el.querySelector('[data-go]').addEventListener('click', () => {
    j.party = { n: Math.min(F.MAX_SIDE, Math.max(1, num(v('n').value, 1))), al: Math.max(1, num(v('al').value, 1)) };
    save('jobs');
    closeSheet();
    suggest(j, p, v('type').value, v('boss').checked);
  });
}

/** Change, swap or remove one enemy, or add one (i past the end). */
function openFoe(j, p, i) {
  const { al } = SWJ.partyOf(j);
  let f = p.foes[i];
  const lv = f?.level ?? al;
  const list = M.search({ min: Math.min(lv, al - 1), max: Math.max(lv, al + 3) });
  if (f && !list.some((m) => m.id === f.id)) list.unshift({ id: f.id, name: f.name, level: f.level });
  if (!list.length) { toast('No enemies near this level in the books that are on'); return; }
  const el = sheet(f ? 'Change this enemy' : 'Add an enemy', `
    <label>Monster<select id="js-mon">${list.map((m) => `<option value="${esc(m.id)}" ${m.id === f?.id ? 'selected' : ''}>${esc(m.name)} (${m.level ?? '—'})</option>`).join('')}</select></label>
    <div class="sw-fields"><label>How many<input type="number" inputmode="numeric" min="1" max="${F.MAX_SIDE}" id="js-many" value="${f?.n || 1}"></label>
      <label>Sword Shards<input type="number" inputmode="numeric" min="0" id="js-shards" value="${f?.shards || ''}" placeholder="0"></label></div>
    <p class="muted small">Sword Shards make a boss stronger, and the party gets them for winning (Core Rulebook I, p. 384).</p>
    <button class="primary wide" data-go>${f ? 'Save' : 'Add'}</button>
    ${f ? `<div class="chip-row"><button class="chip" data-swap>🎲 Another one</button>${M.byId(f.id) ? '<button class="chip" data-look>Look it up</button>' : ''}<button class="chip danger" data-drop>Remove</button></div>` : ''}`);
  const v = (id) => el.querySelector(`#js-${id}`);
  const on = (sel, fn) => el.querySelector(sel)?.addEventListener('click', fn);
  on('[data-go]', () => {
    const m = list.find((x) => x.id === v('mon').value);
    const shards = Math.max(0, num(v('shards').value));
    p.foes[i] = { id: m.id, name: m.name, level: m.level, n: Math.min(F.MAX_SIDE, Math.max(1, num(v('many').value, 1))), ...(f?.boss ? { boss: true } : {}), ...(shards ? { shards } : {}) };
    closeSheet(); keep();
  });
  on('[data-swap]', () => {
    const x = SWJ.swapFoe(p.foes, i);
    if (!x) { toast('No other enemy fits here'); return; }
    p.foes[i] = x;
    closeSheet(); keep();
  });
  on('[data-drop]', () => { p.foes.splice(i, 1); closeSheet(); keep(); });
  on('[data-look]', () => {
    closeSheet();
    Object.assign(ui, { tab: 'swordworld', swTab: 'monsters', monFrom: 'job', monId: f.id, monScroll: document.getElementById('main').scrollTop, monRoll: null });
    top(); emit();
  });
}

// ---------------------------------------------------------------
// Rewards of a finished job
// ---------------------------------------------------------------
export function rewardCard(j) {
  const pcs = SWJ.on() ? B.builtPcs() : [];
  if (!pcs.length) return '';
  const pay = SWJ.payOf(j), paid = (id) => j.paid?.includes(id);
  const why = j.pay != null || pay == null ? '' : j.outcome === 'Done' ? 'What Raxia Life pays at your level. ' : j.outcome === 'Walked away' ? '' : 'Half of the usual pay, because the goal was not fully met. ';
  return `<section class="card"><h3>Rewards</h3>
    <label>Money for each character (G)<input type="number" inputmode="numeric" min="0" data-job="pay" value="${pay ?? ''}" placeholder="Your choice"></label>
    <p class="muted small">${why}Change it to fit the job.</p>
    ${pcs.map((c) => `<button class="wide ${paid(c.id) ? '' : 'primary'}" data-act="jswPay" data-id="${j.id}" data-pc="${esc(c.id)}">${paid(c.id) ? '✓ ' : ''}End of session for ${esc(c.name)}</button>`).join('')}
    <p class="muted small">Monsters you beat and Sword Shards are filled in there. For a job of several sessions, use End of session on the character's sheet after each one.</p></section>`;
}
export function setPay(j, value) { if (value.trim()) j.pay = Math.max(0, num(value)); else delete j.pay; save('jobs'); }

// ---------------------------------------------------------------
// Actions
// ---------------------------------------------------------------
/** Back on the Jobs screen, for the fight screen and the monster page. */
export function backToJob(id) { ui.tab = 'jobs'; if (id) ui.drafts.jobOpen = id; }
/** The fight screen closes a fight that began here. */
export function fightEnded({ id, entry }, how) {
  const p = J.jobById(id)?.parts.find((x) => x.entry === entry);
  if (p && how) { p.fight = how; save('jobs'); }
  backToJob(id);
}

const withPart = (fn) => (el) => { const j = J.jobById(el.dataset.id), p = j && J.nowPart(j); if (p) fn(j, p, el); };

export const actions = {
  jswRoll: withPart((j, p) => suggest(j, p)),
  jswSetup: withPart(openSetup),
  jswFoe: withPart((j, p, el) => openFoe(j, p, +el.dataset.i)),
  jswBack: () => { ui.tab = 'swordworld'; ui.swTab = 'fight'; top(); emit(); },
  jswFight: withPart((j, p) => {
    const out = F.start(p.foes, false, { id: j.id, entry: p.entry });
    if (out.length) toast(`No room for ${out.map((f) => f.name).join(', ')}. Up to ${F.MAX_SIDE} on a side.`);
    Object.assign(ui, { tab: 'swordworld', swTab: 'fight', sf: null, sfLast: null });
    top(); emit();
  }),
  jswWon: withPart((j, p) => {
    const back = SWJ.countWin(p.foes);
    p.fight = 'won';
    const entry = addLog('job', `Won against ${names(p.foes)}`, `Job: ${j.title}`, '');
    keep();
    toast('Their XP waits in End of session', { label: 'Undo', run: () => { back(); delete p.fight; removeEntries([entry.id]); keep(); } });
  }),
  jswPay: (el) => {
    const j = J.jobById(el.dataset.id);
    SW.play().active = el.dataset.pc;
    openSession({ what: j.title, g: SWJ.payOf(j) || 0, goal: ['Done', 'Partly done'].includes(j.outcome) ? 'met' : 'missed', done: (c) => { j.paid = [...new Set([...(j.paid || []), c.id])]; keep(); } });
  },
};
