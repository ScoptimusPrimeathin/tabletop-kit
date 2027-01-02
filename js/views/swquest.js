// =============================================================
// views/swquest.js — Sword World tab → Quests
// -------------------------------------------------------------
// Scenarios you can play without a GM: pick a request, then go
// through its events and battles one step at a time. What happens
// next stays hidden until you get there. Rules in ../swquest.js.
// =============================================================

import { ui, emit, save } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, askConfirm } from '../ui.js';
import { rollDie } from '../rng.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as M from '../swmonsters.js';
import * as X from '../swextras.js';
import * as Q from '../swquest.js';
import * as shallow from './swshallow.js';
import { doCheck, resultCard } from './swrolls.js';
import { openSession } from './swplay.js';
import { actions as fightActions } from './swfight.js';
import * as Fight from '../swfight.js';
import { bookText, peekPerson } from './swextras.js';
import { on } from '../swbooks.js';
import * as line from './swline.js';
import { active as lineOn } from '../swline.js';
import { offHint } from './swbooks.js';
import * as arena from './swarena.js';

const { num } = SW;
const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const offered = () => !!Q.data() && on('raxia');
const others = () => !!(offered() || Q.quest() || shallow.available());
export const available = () => lineOn() || others() || arena.available();
const levels = (r) => (r.al[1] > 20 ? `${r.al[0]} and up` : r.al.join(' or '));
const btn = (act, label, data = '', cls = '') => `<button class="chip ${cls}" data-act="${act}" ${data}>${label}</button>`;

/** Travel for Daemon's Line comes first when that book is on; the rest is one tap away. */
export function render() {
  const tabs = [lineOn() && ['line', 'Travel', line.render], others() && ['quests', lineOn() ? 'Other quests' : 'Quests', quests], arena.available() && ['arena', 'Arena', arena.render]].filter(Boolean);
  if (tabs.length < 2) return tabs[0] ? tabs[0][2]() : quests();
  const tab = tabs.some(([id]) => id === ui.questTab) ? ui.questTab : tabs[0][0];
  return `<div class="segmented">${tabs.map(([id, label]) => `<button class="${tab === id ? 'on' : ''}" data-act="questTab" data-id="${id}">${label}</button>`).join('')}</div>${tabs.find(([id]) => id === tab)[2]()}`;
}

function quests() {
  if (shallow.running()) return shallow.render();
  if (!offered() && !Q.quest()) return `${shallow.startCard()}${offHint()}`;
  if (!Q.data()) return '<section class="card"><p class="muted">Import your private Sword World file again to continue this scenario.</p><button class="wide" data-act="importData">Import file</button></section>';
  const q = Q.quest();
  return q ? running(q) : board();
}

// ---------- choosing ----------
const party = () => ({ al: Math.max(1, num(ui.drafts.questAl, Q.partyLevel())), n: Math.max(1, num(ui.drafts.questN, B.builtPcs().length || 1)) });

function board() {
  const { al, n } = party();
  const list = [...Q.data().requests].sort((a, b) => Q.fits(b, al) - Q.fits(a, al));
  const box = (key, label, value) => `<label>${label}<input type="number" inputmode="numeric" min="1" data-draft="${key}" data-rerender value="${esc(ui.drafts[key] ?? value)}"></label>`;
  return `<section class="card"><h3>Play without a GM</h3>
    <p class="small">Take on a request, meet a few events on the way, and face what waits at the end. The enemies and the ending stay hidden until you reach them.</p>
    <div class="sw-fields">${box('questN', 'Player characters', n)}${box('questAl', 'Adventure level (AL)', al)}</div>
    <p class="muted small">AL is the average adventurer level of the party, rounded up.</p></section>
  <section class="card"><h3>Requests</h3>
    ${list.map((r) => `<details class="ref"><summary><b>${esc(r.title)}</b> <span class="${Q.fits(r, al) ? '' : 'muted'} small">AL ${levels(r)}${Q.fits(r, al) ? ', fits your party' : ''}</span><br><span class="small">${esc(r.details)}</span></summary>
      ${requestText(r)}<button class="wide ${Q.fits(r, al) ? 'primary' : ''}" data-act="questStart" data-id="${r.id}">Take this request</button></details>`).join('')}</section>
  ${shallow.startCard()}
  <section class="card"><details class="ref" ${ui.questOwn ? 'open' : ''}><summary data-act="questOwnOpen"><b>Make your own scenario</b></summary>
    <label>Name<input type="text" data-draft="questTitle" value="${esc(ui.drafts.questTitle || '')}"></label>
    <div class="sw-fields"><label>Reward for each character (G)<input type="number" inputmode="numeric" min="0" data-draft="questReward" value="${esc(ui.drafts.questReward || '')}"></label>
      <label>Boss<select data-draft="questBoss"><option value="">Decide later</option>${M.search({ min: al, max: al + 4 }).map((m) => `<option value="${esc(m.id)}" ${ui.drafts.questBoss === m.id ? 'selected' : ''}>${esc(m.name)} (${m.level})</option>`).join('')}</select></label></div>
    <label>What it is about<textarea rows="3" data-draft="questText">${esc(ui.drafts.questText || '')}</textarea></label>
    <button class="wide" data-act="questOwnStart">Start</button>
    <p class="muted small">It begins with two journey events and one before the boss. You can add or remove steps after you start. More events make it lighter, more battles make it harder.</p></details></section>`;
}
const requestText = (r) => `${bookText(r.intro)}
  <p class="small"><b>Client:</b> ${btn('questWho', esc(X.personById(r.client)?.name || r.client), `data-id="${esc(r.client)}"`)}<br><b>Reward for each:</b> ${G(r.reward)}</p><p class="muted small">${esc(r.src)}</p>`;

// ---------- playing ----------
function running(q) {
  const c = SW.pc();
  const at = Q.current(q);
  const r = Q.request(q);
  return `<section class="card"><div class="row spread"><h3>${esc(q.title)}</h3>${btn('questEnd', 'Stop')}</div>
    <p class="muted small">AL ${q.al} · ${q.n} player character${q.n === 1 ? '' : 's'}</p>
    ${r ? `<details class="help"><summary>The request</summary>${requestText(r)}</details>` : q.own?.text ? `<p class="small">${esc(q.own.text)}</p>` : ''}
    <div class="chip-row">${SW.party().map((x) => `<button class="chip ${x.id === c.id ? 'primary' : ''}" data-act="questPc" data-id="${x.id}">${esc(x.name)}</button>`).join('')}</div>
    <p class="muted small">Checks are rolled for the character you pick here.</p></section>
  ${q.steps.map((s, i) => step(q, s, i, at)).join('')}
  ${at >= 0 ? `<section class="card"><details class="help"><summary>Change the steps</summary>
    <div class="chip-row">${btn('questAdd', '＋ Journey event', 'data-step="journey"')}${btn('questAdd', '＋ Event before the boss', 'data-step="preboss"')}${Object.entries(Q.ENVS).map(([k, l]) => btn('questAdd', `＋ Battle: ${l.toLowerCase()}`, `data-step="battle:${k}"`)).join('')}</div></details>
    <p class="muted small">Between steps you can heal with items and magic, but not sleep.</p></section>` : ''}
  <section class="card"><h3>Rewards and notes</h3>
    <div class="sw-fields">${field('reward', 'Reward for each (G)', q.reward)}${field('found', 'Other money for each (G)', q.found)}${field('xp', 'Other XP for each', q.xp)}</div>
    <label>Notes<textarea rows="3" data-quest="notes" placeholder="Effects that last, items you found, promises made">${esc(q.notes)}</textarea></label>
    ${at < 0 ? finishCard(q) : ''}</section>`;
}
const field = (key, label, value) => `<label>${label}<input type="text" data-quest="${key}" value="${esc(value || '')}" placeholder="0"></label>`;

function finishCard(q) {
  const got = Q.rewards(q);
  const pcs = B.builtPcs();
  return `<h4>Finished</h4><p class="small">Add the rewards to each character. Monster levels, Sword Shards and money are filled in for you, and you can change them first.${got.shards ? ` The party found ${got.shards} Sword Shards together, filled in for the first character you reward. If you donate them, everyone gets the same reputation.` : ''}</p>
    ${pcs.map((c) => `<button class="wide ${q.paid?.includes(c.id) ? '' : 'primary'}" data-act="questPay" data-id="${c.id}">${q.paid?.includes(c.id) ? '✓ ' : ''}Rewards for ${esc(c.name)}</button>`).join('')}
    <button class="wide" data-act="questClose">Close this scenario</button>
    <p class="muted small">Before the next one, rest to full HP and MP, level up, and shop.</p>`;
}

function step(q, s, i, at) {
  const name = `${i + 1}. ${Q.KINDS[s.kind]}`;
  const e = s.kind === 'battle' || s.kind === 'climax' ? null : Q.eventOf(q, s);
  const title = e?.title || (s.kind === 'battle' && s.env ? Q.ENVS[s.env] : '');
  if (s.done) {
    return `<section class="card"><details class="ref"><summary>✓ <b>${esc(name)}</b>${title ? ` <span class="muted small">${esc(title)}</span>` : ''}</summary>${body(q, s, i, e)}</details></section>`;
  }
  if (i !== at) {
    return `<section class="card quest-later"><div class="row spread"><span class="muted">${esc(name)}</span>${Q.removable(s) ? btn('questDrop', 'Remove', `data-i="${i}"`) : ''}</div></section>`;
  }
  return `<section class="card" id="quest-now"><h3>${esc(name)}</h3>${title ? `<h4>${esc(title)}</h4>` : ''}${body(q, s, i, e)}</section>`;
}

function body(q, s, i, e) {
  const id = `data-i="${i}"`;
  const next = s.done ? '' : `<button class="wide primary" data-act="questNext" ${id}>Go on</button>`;
  if (s.kind === 'battle') {
    return `${s.foes ? '' : `<p class="small">Something stands in your way. Roll for the enemies.</p>`}${battle(q, s, i)}`;
  }
  if (s.kind === 'climax') return climax(q, s, i);
  if (!e) return `<button class="wide primary" data-act="questRoll" ${id}>🎲 Roll the event</button>${s.kind === 'journey' ? `<button class="wide" data-act="questDrop" ${id}>Skip this step</button>` : ''}`;
  const say = (t) => Q.fillIn(t, q.al);
  const { back, rolls, more } = Q.readable(e, s);
  const chosen = s.pick || s.seen || !(e.opts?.length || more);
  const text = [...(e.front || e.text), ...back].join(' ');
  const people = X.people().filter((p) => new RegExp(`\\b${p.name.split(' ')[0]}\\b`).test(text));
  return `${bookText(e.front || e.text, say)}${e.note ? `<p class="muted small">${esc(e.note)}</p>` : ''}
    ${(e.opts || []).map(([k, t]) => (s.pick ? (s.pick === k ? `<p><b>You chose: ${esc(t)}</b></p>` : '') : `<button class="wide" data-act="questPick" ${id} data-k="${k}">${k}. ${esc(t)}</button>`)).join('')}
    ${s.pick || s.done ? '' : checks(q, s, i, rolls)}
    ${more ? `<button class="wide" data-act="questSee" ${id}>Show what happens</button>` : ''}
    ${bookText(back, say)}
    ${s.pick || s.done ? checks(q, s, i, rolls) : ''}
    ${people.length ? `<div class="chip-row">${people.map((p) => btn('questWho', `👤 ${esc(p.name)}`, `data-id="${esc(p.id)}"`)).join('')}</div>` : ''}
    ${e.battle && chosen ? battle(q, s, i, e.battle) : ''}
    ${e.foes ? foeList(Q.foesFor(e.foes, q.n)) : ''}
    ${s.done ? '' : `<div class="chip-row">${btn('questDie', '🎲 1d', 'data-n="1"')}${btn('questDie', '🎲 2d', 'data-n="2"')}${!chosen && !s.rolls?.length && s.kind !== 'unique' ? btn('questRoll', 'Roll another event', id) : ''}</div>${s.dice ? `<p class="small">Rolled <b>${esc(s.dice)}</b></p>` : ''}`}
    <p class="muted small">${esc(e.src || Q.request(q)?.src || '')}</p>
    ${chosen ? next : ''}`;
}

/** Buttons for an event's checks, and what was rolled so far. */
function checks(q, s, i, rolls) {
  if (!rolls.length) return '';
  syncRoll(q);
  const c = SW.pc();
  const e = Q.eventOf(q, s);
  const list = Q.checksFor(c.build?.done ? c.build : null, rolls);
  const sum = (s.rolls || []).reduce((n, r) => n + r.value, 0);
  return `<div class="swx-part">${s.done ? '' : `<label class="quest-mod">Bonus or penalty<input type="number" data-draft="questMod" value="${esc(ui.drafts.questMod || '')}" placeholder="0"></label>
    ${list.map((v, k) => `<button class="wide" data-act="questCheck" data-i="${i}" data-k="${k}">🎲 ${esc(v.r.name)} ${SW.signed(v.sv)}${e.total ? '' : ` against ${q.al + v.r.tn}`}<br><span class="muted small">${esc(`${c.name}: ${v.from}`)}</span></button>${v.r.note ? `<p class="muted small">${esc(v.r.note)}</p>` : ''}`).join('')}`}
    ${(s.rolls || []).map((r) => `<p class="small">${esc(r.who)}, ${esc(r.name)}: <b>${r.value}</b>${r.good == null || e.total ? '' : ` <span class="${r.good ? '' : 'warn'}">${r.good ? 'success' : 'failure'}</span>`}</p>`).join('')}
    ${e.total && s.rolls?.length ? `<p class="small">Together <b>${sum}</b> against ${(q.al + rolls[0].tn) * q.n}: ${sum >= (q.al + rolls[0].tn) * q.n ? 'success' : 'not enough yet'}</p>` : ''}
    ${ui.questRoll === i && s.rolls?.length && ui.results.swordworld ? resultCard(ui.results.swordworld) : ''}</div>`;
}
/** Sword's Grace can still change the last roll, so copy it back. */
function syncRoll(q) {
  const r = ui.results.swordworld;
  const last = q.steps[ui.questRoll]?.rolls?.at(-1);
  if (!last || !r?.check || r.check.name !== last.name || (last.value === r.big && last.good === r.good)) return;
  Object.assign(last, { value: r.big, good: r.good });
  save('swPlay');
}

const foeList = (foes) => foes.map((f) => {
  const known = M.byId(f.id);
  return `<button class="mon-row" data-act="questFoe" data-id="${esc(f.id)}" ${known ? '' : 'disabled'}><span class="mon-level">${f.level ?? '—'}</span><span class="grow"><b>${esc(f.name)}</b>${f.n > 1 ? ` ×${f.n}` : ''}${f.boss ? ' <span class="small">boss</span>' : ''}
    ${[f.lvl && `level ${f.lvl}`, f.shards && `carries ${f.shards} Sword Shards`, f.note].filter(Boolean).map((t) => `<br><span class="muted small">${esc(t)}</span>`).join('')}</span><span class="muted">›</span></button>`;
}).join('');

/** Roll and fight a battle from the tables. */
function battle(q, s, i, env = s.env) {
  if (!s.foes) return s.done ? '' : `<button class="wide" data-act="questFight" data-i="${i}" data-env="${env}">🎲 Roll the enemies</button>`;
  return `${foeList(s.foes)}<p class="muted small">Rolled ${s.die}, ${Q.ENVS[s.env].toLowerCase()}. ${s.foes.length > 1 ? 'The first kind stands in front, the second behind.' : 'All stand in front.'} Pull some forward if your party has many fighters in front.</p>
    ${fightButton(s, i)}
    ${s.done ? '' : `<div class="row"><button class="grow" data-act="questFight" data-i="${i}" data-env="${env}">Roll again</button>${s.kind === 'battle' ? `<button class="grow primary" data-act="questWon" data-i="${i}">We won</button>` : ''}</div>`}`;
}

/** Play it on the fight screen. */
function fightButton(s, i) {
  if (s.done || !s.foes?.length || !B.builtPcs().length || !s.foes.some((f) => M.byId(f.id))) return '';
  return Fight.fight() ? btn('sfOpen', '⚔️ Back to the fight') : `<button class="wide" data-act="questBattle" data-i="${i}">⚔️ Play it on the fight screen</button>`;
}

function climax(q, s, i) {
  if (!s.seen) return `<p class="small">This is the end of the scenario. Heal up first if you need to.</p><button class="wide primary" data-act="questClimax" data-i="${i}">Show the climax</button>`;
  const c = Q.request(q)?.climax;
  const shards = s.foes.some((f) => f.shards);
  return `${c ? `<p>${esc(c.text)}</p>${c.env ? `<p class="muted small">${esc(c.env)}</p>` : ''}` : ''}
    ${foeList(s.foes)}
    ${c ? `${s.foes.length > 1 ? `<p class="muted small">In front: ${esc(c.front)}. Behind: ${esc(c.rear)}.</p>` : ''}${c.special ? `<h4>Special rules</h4>${bookText(c.special)}` : ''}` : s.foes.length ? '' : '<p class="small">Choose the last enemy yourself, for example under Monsters.</p>'}
    ${shards ? `<p class="muted small">Sword Shards make the boss stronger (Core Rulebook I, p. 384). For an easier fight, leave them out.</p>${s.done ? '' : btn('questNoShards', 'Without Sword Shards', `data-i="${i}"`)}` : ''}
    ${fightButton(s, i)}
    ${s.done ? (c ? `<h4>Victory</h4><p>${esc(c.win)}</p>` : '<p><b>Victory!</b></p>') : `<button class="wide primary" data-act="questWon" data-i="${i}">We won</button><p class="muted small">If the whole party falls, the scenario is lost. Tap Stop at the top.</p>`}`;
}

// ---------- taps ----------
const stepOf = (el) => Q.quest().steps[+el.dataset.i];
/** Redraw without jumping to the top. */
const stay = () => { save('swPlay'); emit(); };
const toStep = () => { emit(); requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('quest-now')?.scrollIntoView({ block: 'start' }))); };
const names = (foes) => foes.map((f) => `${f.name}${f.n > 1 ? ` ×${f.n}` : ''}`).join(', ');
function begin(q) {
  addLog('track', `Scenario: ${q.title}`, `AL ${q.al}, ${q.n} character${q.n === 1 ? '' : 's'}`);
  ui.questRoll = null; document.getElementById('main').scrollTop = 0; emit();
}

/** From the job board: start this request, or show where the Shallow Abyss starts. */
export function openQuests({ request = '', shallow: abyss = false } = {}) {
  Object.assign(ui, { tab: 'swordworld', swTab: 'quest', questTab: 'quests', monId: null, monFrom: null });
  const r = request && Q.data().requests.find((x) => x.id === request);
  // Always at the party's own level: the boxes on the Quests screen may still hold an older one.
  if (r) return begin(Q.start(r, { al: Q.partyLevel(), n: Math.max(1, B.builtPcs().length) }));
  document.getElementById('main').scrollTop = 0; emit();
  if (abyss) requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('sh-start')?.scrollIntoView({ block: 'start' })));
}

export const actions = {
  ...shallow.actions,
  questTab: (el) => { ui.questTab = el.dataset.id; document.getElementById('main').scrollTop = 0; emit(); },
  questStart: (el) => begin(Q.start(Q.data().requests.find((r) => r.id === el.dataset.id), party())),
  questOwnOpen: () => { ui.questOwn = !ui.questOwn; }, // the browser opens/closes it; we just remember
  questOwnStart: () => {
    const title = (ui.drafts.questTitle || '').trim();
    if (!title) { toast('Give it a name'); return; }
    const q = Q.startOwn({ title, reward: Math.max(0, num(ui.drafts.questReward)), boss: ui.drafts.questBoss || '', text: (ui.drafts.questText || '').trim() }, party());
    for (const k of ['questTitle', 'questReward', 'questBoss', 'questText']) delete ui.drafts[k];
    begin(q);
  },
  questWho: (el) => peekPerson(el.dataset.id),
  questPc: (el) => { SW.play().active = el.dataset.id; stay(); },
  questAdd: (el) => { Q.addStep(Q.quest(), el.dataset.step); emit(); },
  questDrop: (el) => { Q.removeStep(Q.quest(), +el.dataset.i); emit(); },

  questRoll: (el) => { const s = stepOf(el); Q.rollEvent(s); addLog('track', `${Q.KINDS[s.kind]}: ${Q.eventOf(Q.quest(), s).title}`); toStep(); },
  questPick: (el) => {
    const s = stepOf(el);
    s.pick = el.dataset.k;
    addLog('track', `Chose: ${Q.eventOf(Q.quest(), s).opts.find(([k]) => k === s.pick)[1]}`);
    stay();
  },
  questSee: (el) => { stepOf(el).seen = true; stay(); },
  questDie: (el) => {
    const dice = Array.from({ length: +el.dataset.n }, () => rollDie(6));
    const q = Q.quest(); const s = q.steps[Q.current(q)];
    s.dice = dice.length > 1 ? `${dice.join(' + ')} = ${dice[0] + dice[1]}` : `${dice[0]}`;
    addLog('dice', `${q.title}: ${dice.length}d → ${s.dice}`);
    stay();
  },
  questCheck: (el) => {
    const q = Q.quest(); const s = stepOf(el); const c = SW.pc();
    const e = Q.eventOf(q, s);
    const v = Q.checksFor(c.build?.done ? c.build : null, Q.readable(e, s).rolls)[+el.dataset.k];
    const main = document.getElementById('main'); const top = main.scrollTop;
    doCheck(v.r.name, v.sv, 'check', { mod: num(ui.drafts.questMod), target: e.total ? null : q.al + v.r.tn });
    main.scrollTop = top; // the result is shown right here
    const r = ui.results.swordworld;
    (s.rolls ??= []).push({ who: c.name, name: v.r.name, value: r.big, good: r.good });
    ui.questRoll = +el.dataset.i;
    stay();
  },
  questFight: (el) => { const s = stepOf(el); Q.rollBattle(Q.quest(), s, el.dataset.env); addLog('track', `Enemies: ${names(s.foes)}`); stay(); },
  questFoe: (el) => { ui.monFrom = 'quest'; ui.monId = el.dataset.id; ui.monScroll = document.getElementById('main').scrollTop; ui.monRoll = null; ui.swTab = 'monsters'; document.getElementById('main').scrollTop = 0; emit(); },
  questBattle: (el) => fightActions.sfQuest(el, stepOf(el).foes),
  questClimax: (el) => { const s = stepOf(el); Q.openClimax(Q.quest(), s); addLog('track', `Climax: ${names(s.foes) || Q.quest().title}`); toStep(); },
  questNoShards: (el) => { for (const f of stepOf(el).foes) delete f.shards; stay(); },
  questWon: (el) => {
    const s = stepOf(el);
    Q.finish(s);
    addLog('track', `Won against ${names(s.foes) || 'the last enemy'}`);
    if (s.kind === 'climax') { addLog('track', `Scenario done: ${Q.quest().title}`); emit(); } else toStep();
  },
  questNext: (el) => {
    const q = Q.quest(); const s = stepOf(el);
    const foes = Q.eventOf(q, s)?.foes;
    if (foes) s.foes = Q.foesFor(foes, q.n); // they count for the rewards
    Q.finish(s); toStep();
  },
  questEnd: async () => {
    if (!(await askConfirm('Stop this scenario? Its steps and notes are removed. Your characters stay as they are.', 'Stop'))) return;
    addLog('track', `Scenario stopped: ${Q.quest().title}`);
    Q.end(); emit();
  },
  questClose: async () => {
    if (!(await askConfirm('Close this scenario? Its steps and notes are removed. Rewards you added stay.', 'Close'))) return;
    Q.end(); emit();
  },
  questPay: (el) => {
    const q = Q.quest();
    SW.play().active = el.dataset.id;
    openSession({ ...Q.rewards(q), what: q.title, done: (c) => { q.paid = [...(q.paid || []), c.id]; } });
  },
};

/** The reward, money, XP and notes boxes. */
export function onChange(el) {
  shallow.onChange(el);
  const key = el.dataset.quest;
  const q = key && Q.quest();
  if (!q) return;
  q[key] = key === 'notes' ? el.value : num(el.value);
  save('swPlay');
}
