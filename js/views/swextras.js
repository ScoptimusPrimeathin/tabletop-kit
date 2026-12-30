// =============================================================
// views/swextras.js — Sword World optional rules and mounts
// -------------------------------------------------------------
// Cards for the character sheet (work skills, connections, mounts),
// the sheets for days between adventures, townsfolk, and the
// treasure drops card above the monsters.
// Rules live in ../swextras.js.
// =============================================================

import { state, ui, emit, save } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, sheet, closeSheet, askConfirm } from '../ui.js';
import { rollDie } from '../rng.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as P from '../swplay.js';
import * as L from '../swlibrary.js';
import * as X from '../swextras.js';
import { newNpc, addNpc } from '../npcs.js';
import { doCheck, show } from './swrolls.js';
import { mountBody, workBody, openRow } from './swlibrary.js';
import { on } from '../swbooks.js';

const { signed, num } = SW;
const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const done = (c) => { B.touch(c); emit(); };
const option = (value, label, on) => `<option value="${esc(value)}" ${on ? 'selected' : ''}>${esc(label)}</option>`;

// ---------- work skills ----------
export function workCard(c) {
  const b = c.build;
  const w = X.work();
  if (!w && !b.work?.length) return '';
  const list = b.work || [];
  return `<section class="card"><div class="row spread"><h3>Work skills</h3>${w && !b.free ? `<span class="muted small">${X.workTotal(b)}${w.most ? ' levels' : ` of ${X.freeWork(b)} levels`}${X.workXp(b) ? ` · ${X.workXp(b)} Work XP` : ''}</span>` : ''}</div>
    ${list.map((x, i) => { const why = X.workBlock(b, x); const of = X.workInfo(x.name); return `<div class="counter"><span class="cname">${of ? `<details class="swb-more"><summary><b>${esc(x.name)}</b></summary><p class="small">${esc(of.text)}</p>${X.workBonuses(x).map(([n, t]) => `<p class="small"><b>Level ${n}:</b> ${esc(t)}</p>`).join('')}
        ${of.more ? `<button class="chip" data-act="swxWorkBook" data-id="${esc(of.name)}">📚 Read more</button>` : `<p class="muted small">${esc(of.src)}</p>`}</details>` : `<b>${esc(x.name)}</b>`}</span>
      <button class="round" data-act="swxWorkRoll" data-i="${i}" aria-label="Roll ${esc(x.name)}">🎲</button>
      <button class="round" data-act="swxWorkStep" data-i="${i}" data-d="-1" aria-label="${esc(x.name)}: level down">−</button><span class="cval">${x.level}</span>
      <button class="round" data-act="swxWorkStep" data-i="${i}" data-d="1" aria-label="${esc(x.name)}: level up" ${why ? 'disabled' : ''}>＋</button></div>`; }).join('') || '<p class="muted small">Optional: what your character can do besides adventuring. A check adds the level to an ability modifier.</p>'}
    ${w?.most && !b.free ? `<p class="muted small">${X.workTotal(b) < X.freeWork(b) ? `The first ${X.freeWork(b)} levels are free, up to ${w.each} in one skill.` : 'More levels cost Work XP: as much as the level you have.'} Work between sessions can earn Work XP.</p>` : ''}
    ${w ? '<button class="wide" data-act="swxWorkAdd">＋ Add a work skill</button>' : ''}</section>`;
}

function openWork() {
  const c = SW.pc(); const b = c.build;
  const work = X.work();
  const why = X.workBlock(b);
  if (why) { toast(why); return; }
  const el = sheet('Work skill', `<input type="search" id="swx-q" placeholder="Search, or type your own" aria-label="Work skill">
    <div class="row"><button class="grow" data-roll>🎲 Random</button><button class="grow" data-own disabled>Add my own</button></div>
    <div id="swx-list"></div>
    <details class="help"><summary>What the levels mean</summary>${work.guide.map(([n, t]) => `<p class="small"><b>${n}</b> ${esc(t)}</p>`).join('')}</details>`);
  const q = el.querySelector('#swx-q');
  const draw = () => {
    const f = L.fold(q.value).trim();
    const found = work.skills.filter((s) => L.fold(`${s.name} ${s.job} ${s.text} ${s.more?.cat || ''}`).includes(f));
    el.querySelector('[data-own]').disabled = !f;
    el.querySelector('#swx-list').innerHTML = found.map((s) => `<button class="mon-row" data-add="${esc(s.name)}"><span class="grow"><b>${esc(s.name)}</b><br><span class="muted small">${esc(s.text)}</span></span></button>`).join('') || '<p class="muted small">Not in the book. You can add it as your own.</p>';
  };
  const add = (name) => {
    if (!X.addWork(b, name)) { toast(`${c.name} already has ${name}`); return; }
    closeSheet(); done(c);
  };
  draw();
  q.addEventListener('input', draw);
  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.add) add(t.dataset.add);
    else if ('own' in t.dataset) add(q.value.trim());
    else if ('roll' in t.dataset) { const r = X.rollWork(); q.value = r.name; draw(); toast(`Rolled ${r.dice.join(', ')}: ${r.name}`); }
  });
}

function rollWorkSkill(i) {
  const c = SW.pc();
  const w = c.build.work[i];
  const { mods } = B.derive(c.build);
  const full = (k) => B.ABILITIES.find(([x]) => x === k)[1];
  const checks = X.workChecks(w).filter((k) => k.stats.length);
  const el = sheet(`${w.name} check`, `${checks.map((k, n) => k.stats.map((s) => `<button class="wide" data-stat="${s}" data-check="${n}">${esc(k.name)} ${signed(w.level + mods[s] + k.bonus)}<br><span class="muted small">${full(s)}${k.bonus ? `, +${k.bonus} for your level` : ''}${k.limit || k.only ? ` · ${esc(k.limit || k.only)}` : ''}</span></button>`).join('')).join('')}
    <p class="muted small">${checks.length ? 'Or anything else that fits the job:' : 'Which ability fits what you are doing?'}</p>
    ${B.ABILITIES.map(([k, n]) => `<button class="wide ${w.stat === k ? 'primary' : ''}" data-stat="${k}">${n} ${signed(w.level + mods[k])}</button>`).join('')}`);
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-stat]');
    if (!t) return;
    const k = t.dataset.stat;
    const of = checks[t.dataset.check];
    if (!of) w.stat = k;
    closeSheet();
    doCheck(`${w.name}${of ? `: ${of.name}` : ''} (${full(k)})`, w.level + mods[k] + (of?.bonus || 0), 'check');
    done(c);
  });
}

/** Work between two sessions, for money or for experience. */
function openJob() {
  const c = SW.pc(); const b = c.build;
  const { none } = X.extras().work.income;
  const list = b.work || [];
  const el = sheet('Work between sessions', `<p class="muted small">Earn money or learn something before the next session. One 2d roll, and nothing can change the dice.</p>
    ${X.hasWorked(b) ? '<p class="warn small">Already rolled since the last session. The book allows one roll before each session.</p>' : ''}
    ${list.length ? `<label>Work skill<select id="swx-job">${list.map((w, i) => option(i, `${w.name} ${w.level}`, false)).join('')}</select></label>` : `<p class="small">Without a work skill, the GM may let you work as a ${esc(none.name)} of level ${none.level}.</p>`}
    <div class="row"><button class="grow primary" data-want="g">🎲 Earn money</button><button class="grow" data-want="xp">🎲 Gain XP</button></div>`);
  el.addEventListener('click', (e) => {
    const want = e.target.closest('[data-want]')?.dataset.want;
    if (!want) return;
    const { dice, line, text } = X.doJob(b, list[el.querySelector('#swx-job')?.value ?? 0], want);
    const got = [want === 'g' ? G(line.g || 0) : `${line.xp || 0} XP`, line.workXp && `${line.workXp} Work XP`].filter(Boolean).join(' and ');
    addLog('track', `${c.name}, ${line.what}: ${got}`, `[${dice.join(', ')}] ${text}`);
    el.querySelector('.sheet-body').innerHTML = `<div class="result-card"><div class="muted">${esc(line.what)}, rolled ${dice.join(' + ')}</div><div class="big-number">${esc(got)}</div><p>${esc(text)}</p></div><button class="wide" data-close>Done</button><p class="muted small">Added to the character. To take it back, open History under Growth and rewards.</p>`;
    done(c);
  });
}

// ---------- townsfolk ----------
/** Someone from the book. `peek` leaves out the buttons, for a pop-up. */
export function personBody(p, peek = false) {
  const c = SW.pc();
  const b = c.build?.done ? c.build : null;
  const stage = b ? X.tieStage(b, p.id) : 0;
  const cost = b && X.tieCost(b, p);
  const npc = state.npcs.find((n) => n.person === p.id);
  const id = `data-id="${esc(p.id)}"`;
  const lines = (list) => list.map((t) => (t[0] === '|' ? '' : `<p class="small">${esc(t)}</p>`)).join('');
  return `<p class="small"><b>${esc(p.role)}</b><br><span class="muted">${esc([p.race, p.gender, p.age].filter(Boolean).join(', '))}</span></p>
    <p><i>“${esc(p.quote)}”</i></p>
    <p class="small"><b>Work:</b> ${p.work.map(([n, l]) => `${esc(n)} ${l}`).join(', ')}</p>
    <h4>Appearance</h4>${lines(p.look)}<h4>Story</h4>${lines(p.text)}
    <details class="help"><summary>Using ${esc(p.name)} in play <span class="muted small">(for the GM)</span></summary>${bookText(p.use)}</details>
    <p class="small"><b>Connection:</b> ${X.STAGES.map((s, i) => `${s} ${p.rep[i]}`).join(', ')} <span class="muted">Reputation in all</span>${stage ? `<br>${esc(c.name)}: <b>${X.STAGES[stage - 1]}</b>` : ''}</p>
    ${peek ? '' : `<div class="chip-row">
      ${b && cost != null ? `<button class="chip primary" data-act="swxTie" ${id}>${X.STAGES[stage]} <span class="small">(${cost} Reputation)</span></button>` : ''}
      ${stage ? `<button class="chip" data-act="swxTieLost" ${id}>Lose trust</button>` : ''}
      ${npc ? '<span class="muted small">In this campaign\'s NPCs</span>' : `<button class="chip" data-act="swxMeet" ${id}>＋ Add to this campaign's NPCs</button>`}</div>
    ${b ? `<p class="muted small">${esc(c.name)} has ${B.money(b).repLeft} Reputation. Meet and talk to someone before you connect.</p>` : ''}`}
    <p class="muted small">${esc(p.src)}</p>`;
}
/** Their card among the campaign's NPCs, made if there is none yet. */
export function meetPerson(id) {
  const p = X.personById(id);
  return state.npcs.find((n) => n.person === id) || addNpc(Object.assign(newNpc(p.name), { role: p.role, person: p.id, notes: [`“${p.quote}”`, [p.race, p.gender, p.age].filter(Boolean).join(', '), `Work: ${p.work.map(([n, l]) => `${n} ${l}`).join(', ')}`, ...p.look].join('\n\n') }));
}
export function peekPerson(id) { const p = X.personById(id); if (p) sheet(p.name, personBody(p, true)); }

/** Paragraphs from the book: "# " is a heading, "| a | b" a table row. */
export function bookText(list, change = (t) => t) {
  let out = ''; let table = false;
  for (const t of list) {
    const row = t[0] === '|';
    if (row !== table) out += row ? '<table class="swl-table">' : '</table>';
    table = row;
    out += row ? `<tr>${t.slice(1).split('|').map((x) => `<td>${esc(change(x.trim()))}</td>`).join('')}</tr>` : t.startsWith('# ') ? `<h4>${esc(t.slice(2))}</h4>` : `<p class="small">${esc(change(t))}</p>`;
  }
  return out + (table ? '</table>' : '');
}

export function tieCard(c) {
  const ties = X.tiesOf(c.build);
  return ties.length ? `<section class="card"><h3>Connections</h3>${ties.map(({ p, stage }) => `<button class="mon-row" data-act="swxPerson" data-id="${esc(p.id)}"><span class="grow"><b>${esc(p.name)}</b><br><span class="muted small">${esc(p.role)}</span></span><span class="small">${X.STAGES[stage - 1]}</span></button>`).join('')}</section>` : '';
}

// ---------- daily events ----------
function openDay() {
  const c = SW.pc();
  const level = Math.max(1, B.adventurerLevel(c.build));
  const el = sheet('Between adventures', `<p class="muted small">What happened to ${esc(c.name)} on their days off? The book suggests one event between two adventures.</p>
    <div class="row"><button class="grow primary" data-roll>🎲 Roll</button></div>
    <label>Or choose one<select id="swx-day">${option('', 'Choose…', true)}${X.extras().days.table.map((r, i) => r.map((e, k) => option(`${i + 1}-${k + 1}`, `${i + 1}-${k + 1} ${e.name}`)).join('')).join('')}</select></label>
    <div id="swx-event"></div>`);
  const box = el.querySelector('#swx-event');
  let now = null;
  const put = (row, col, random) => {
    const event = X.dayEvent(row, col);
    // The book moves money only when the event came up at random.
    now = { event, ...(random ? X.dayMoney(event, level) : { g: null, note: '' }) };
    box.innerHTML = `<h4>${row}-${col}: ${esc(event.name)}</h4><p>${esc(event.text)}</p>
      ${now.note ? `<p><b>${esc(now.note)}</b></p>` : ''}
      ${now.g == null ? '' : `<label>Money (G)<input type="text" id="swx-g" value="${now.g}"></label>`}
      <button class="primary wide" data-keep>Write it down</button>
      <p class="muted small">Adds it to the log${now.g == null ? '' : ' and changes the money'}.</p>`;
  };
  el.querySelector('#swx-day').addEventListener('change', (e) => { if (e.target.value) put(...e.target.value.split('-').map(Number), false); });
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-roll]')) { el.querySelector('#swx-day').value = ''; put(rollDie(6), rollDie(6), true); }
    if (e.target.closest('[data-keep]')) {
      const g = num(el.querySelector('#swx-g')?.value);
      if (g) P.post(c.build, { what: now.event.name, g });
      addLog('track', `${c.name}, between adventures: ${now.event.name}${g ? ` (${g > 0 ? '+' : '−'}${G(Math.abs(g))})` : ''}`, now.note);
      closeSheet(); toast('Written down'); done(c);
    }
  });
}

// ---------- treasure drops ----------
export function treasureCard() {
  const t = X.extras()?.treasure;
  if (!t || !(on('treasury') || state.swPlay?.treasure?.finds?.length)) return '';
  const h = X.hoard();
  const party = B.builtPcs();
  const levels = party.reduce((n, c) => n + B.adventurerLevel(c.build), 0);
  const total = num(ui.drafts.swxLevels, levels);
  const c = SW.pc();
  const ability = (k) => B.ABILITIES.find(([x]) => x === k)[1];
  return `<section class="card"><details class="ref" ${ui.swxTreasure ? 'open' : ''}><summary data-act="swxOpen"><b>💎 Treasure drops</b> <span class="muted small">optional rule${h.points ? ` · ${h.points} point${h.points === 1 ? '' : 's'}` : ''}</span></summary>
    <p class="small">Make a monster stronger with Treasure Points. When it is defeated, spend the same points on treasure. Points don't carry over to the next scenario.</p>
    <label>Adventurer levels of the party, added up<input type="number" inputmode="numeric" min="0" data-draft="swxLevels" data-rerender value="${esc(ui.drafts.swxLevels ?? (levels || ''))}"></label>
    ${total ? `<p class="small">${X.suggestPoints(total) ? `Suggested for one scenario: <b>${esc(X.suggestPoints(total))} point${X.suggestPoints(total) === '1' ? '' : 's'}</b>. Each is worth about ${G(t.worth)}.` : 'The book has no suggestion for that many levels.'}</p>` : ''}
    <details class="help"><summary>What points do for the monster</summary>${t.abilities.map((a) => `<p class="small"><b>${esc(a.name)}</b> <span class="muted">${a.levels.map(([n, v]) => `${n}: ${esc(v)}`).join(' · ')}</span><br>${esc(a.text)}</p>`).join('')}<p class="muted small">The number before each effect is its cost in points. ${esc(t.src)}</p></details>
    <div class="counter"><span class="cname">Points earned</span>
      <button class="round" data-act="swxPoints" data-d="-1" aria-label="One point fewer" ${h.points ? '' : 'disabled'}>−</button><span class="cval">${h.points}</span>
      <button class="round" data-act="swxPoints" data-d="1" aria-label="One point more">＋</button></div>
    <div class="chip-row">${X.dropTables().map((x) => `<button class="chip" data-act="swxDrop" data-id="${x.id}" ${h.points >= x.points ? '' : 'disabled'}>🎲 ${x.id} <span class="small">${x.points} pt${x.points === 1 ? '' : 's'}</span></button>`).join('')}</div>
    ${h.finds.map((f) => { const item = B.itemOf({ id: f.gear }); const value = f.worth ?? item.price; return `<div class="swb-item"><div><b>${esc(f.name)}</b>${f.qty > 1 ? ` ×${f.qty}` : ''}${f.pick ? ` (${ability(f.pick)})` : ''} <span class="muted small">table ${esc(f.table)}, rolled ${f.dice.join(', ')}${value ? ` · worth ${G(value)}${f.qty > 1 ? ' each' : ''}` : ''}</span></div>
      ${f.note ? `<p class="muted small">${esc(f.note)}</p>` : ''}
      <div class="row">${f.to ? `<span class="grow muted small">Given to ${esc(f.to)}</span>` : c.build ? `<button class="chip primary" data-act="swxGive" data-id="${esc(f.id)}">Give to ${esc(c.name)}</button>` : ''}<button class="chip" data-act="swxDropGone" data-id="${esc(f.id)}">Remove</button></div></div>`; }).join('')}
  </details></section>`;
}

// ---------- mounts ----------
export function mountCard(c) {
  const list = X.mountsOf(c.build);
  if (!list.length) return '';
  const b = c.build;
  return `<section class="card"><h3>Mounts</h3>${list.map(({ g, m, level, rows }) => {
    const id = `data-uid="${g.uid}"`;
    if (!rows) return `<p><b>${esc(m.name)}</b><br><span class="warn small">Needs Rider level ${m.lvl}.</span></p>`;
    return `<div class="swb-item"><div class="row spread"><span><b>${esc(m.name)}</b> <span class="muted small">level ${level}${g.rented ? ', rented' : ''} · ${esc(m.move)}</span></span><button class="chip" data-act="swxMount" data-id="${esc(m.id)}">Skills</button></div>
      ${rows.map((r, i) => `<div class="swx-part"><p class="small"><b>${esc(r.style === 'None' ? 'No attack' : r.style)}</b>${m.main && r.style.includes(`(${m.main})`) ? ' <span class="muted">main section</span>' : ''}<br>
        HP <b class="${r.now <= 0 ? 'warn' : ''}">${r.now}</b>/${r.hp} · MP ${r.mp ?? '—'} · Evasion ${r.eva ?? '—'} · Defense ${r.def ?? '—'}</p>
        <div class="chip-row">${r.acc == null ? '' : `<button class="chip" data-act="swxAcc" ${id} data-i="${i}">🎯 Accuracy ${r.acc}</button><button class="chip" data-act="swxDmg" ${id} data-i="${i}">💥 ${esc(r.dmg)}</button>`}
          ${r.eva == null ? '' : `<button class="chip" data-act="swxEva" ${id} data-i="${i}">Evasion ${r.eva}</button>`}
          ${r.fort == null ? '' : `<button class="chip" data-act="swxFort" ${id} data-i="${i}">Fortitude ${r.fort}</button><button class="chip" data-act="swxWill" ${id} data-i="${i}">Willpower ${r.will}</button>`}</div>
        <div class="sw-fields"><label>HP lost<input type="number" inputmode="numeric" min="0" data-swx="hurt" ${id} data-i="${i}" value="${g.parts?.[i]?.hurt || ''}" placeholder="0"></label>
          ${['weapon', 'armor'].map((s) => { const own = X.mountGear(b, m, s); return own.length ? `<label>Mount ${s}<select data-swx="${s}" ${id} data-i="${i}">${option('', 'None', !g.parts?.[i]?.[s])}${own.map((x) => option(x.id, x.name, g.parts?.[i]?.[s] === x.id)).join('')}</select></label>` : ''; }).join('')}</div>
        ${r.worn.filter((x) => !x.mountGear.fx).map((x) => `<p class="muted small">${esc(x.name)}: ${esc(x.note)}</p>`).join('')}</div>`).join('')}</div>`;
  }).join('')}<p class="muted small">Mount weapons and armor are added up. Stunts and other bonuses aren't, so add those yourself.</p></section>`;
}
/** The mount section behind a button. */
function part(el) {
  const x = X.mountsOf(SW.pc().build).find(({ g }) => g.uid === el.dataset.uid);
  return { ...x, i: +el.dataset.i, r: x.rows[+el.dataset.i], name: `${x.m.name}${x.rows.length > 1 ? `, ${x.rows[+el.dataset.i].style}` : ''}` };
}
const rollPart = (key, what, kind) => (el) => { const p = part(el); doCheck(`${p.name}: ${what}`, p.r[key], kind); emit(); };

// ---------- taps ----------
export const actions = {
  swxWorkAdd: () => openWork(),
  swxWorkRoll: (el) => rollWorkSkill(+el.dataset.i),
  swxWorkStep: async (el) => {
    const c = SW.pc();
    const w = c.build.work[+el.dataset.i];
    if (+el.dataset.d < 0 && w.level === 1 && !(await askConfirm(`Remove ${w.name}?`, 'Remove'))) return;
    X.stepWork(c.build, +el.dataset.i, +el.dataset.d);
    done(c);
  },
  swxWorkBook: (el) => openRow('work', `work-${el.dataset.id}`),
  swxDay: () => openDay(),
  swxJob: () => openJob(),

  swxPerson: (el) => openRow('people', `person-${el.dataset.id}`),
  swxTie: (el) => {
    const c = SW.pc();
    const l = X.buildTie(c.build, X.personById(el.dataset.id));
    if (!l) { toast('Not enough Reputation'); return; }
    addLog('track', `${c.name}: ${l.what}`, `${l.rep} Reputation`);
    toast(l.what); done(c);
  },
  swxTieLost: async (el) => {
    const c = SW.pc(); const p = X.personById(el.dataset.id);
    if (!(await askConfirm(`${p.name} trusts ${c.name} less: one stage down, and the Reputation stays spent. The book also gives you a Disgrace; note that yourself.`, 'Lose trust'))) return;
    addLog('track', `${c.name}: ${X.loseTie(c.build, p).what}`);
    done(c);
  },
  swxMeet: (el) => {
    const n = meetPerson(el.dataset.id);
    toast(`${n.name} is in this campaign's NPCs`);
  },

  swxOpen: () => { ui.swxTreasure = !ui.swxTreasure; }, // the browser opens/closes it; we just remember
  swxPoints: (el) => { const h = X.hoard(); h.points = Math.max(0, h.points + +el.dataset.d); save('swPlay'); emit(); },
  swxDrop: (el) => {
    const f = X.rollDrop(el.dataset.id);
    if (!f) return;
    addLog('track', `Treasure drop: ${f.name}${f.qty > 1 ? ` ×${f.qty}` : ''}`, `Table ${f.table}, rolled ${f.dice.join(', ')}`);
    toast(f.name); emit();
  },
  swxGive: (el) => {
    const c = SW.pc();
    const f = X.hoard().finds.find((x) => x.id === el.dataset.id);
    X.giveFind(c.build, f);
    f.to = c.name;
    toast(`In ${c.name}'s gear`); done(c);
  },
  swxDropGone: (el) => { const h = X.hoard(); h.finds = h.finds.filter((x) => x.id !== el.dataset.id); save('swPlay'); emit(); },

  swxMount: (el) => { const m = X.mountById(el.dataset.id); sheet(m.name, mountBody(m)); },
  swxAcc: rollPart('acc', 'Accuracy', 'contest'),
  swxEva: rollPart('eva', 'Evasion', 'check'),
  swxFort: rollPart('fort', 'Fortitude', 'check'),
  swxWill: rollPart('will', 'Willpower', 'check'),
  swxDmg: (el) => {
    const p = part(el);
    const [, n, more] = /^(\d+)d([+-]\d+)?$/.exec(p.r.dmg);
    const dice = Array.from({ length: +n }, () => rollDie(6));
    const total = dice.reduce((s, x) => s + x, 0) + +(more || 0);
    show({ label: `${p.name}: damage`, big: total, lines: [`[${dice.join(', ')}] ${more ? signed(+more) : ''}`], good: true });
    emit();
  },
};

export function onChange(el) {
  const key = el.dataset.swx;
  if (!key) return;
  const c = SW.pc();
  const g = c.build.gear.find((x) => x.uid === el.dataset.uid);
  X.setPart(g, +el.dataset.i, { [key]: key === 'hurt' ? Math.max(0, num(el.value)) : el.value });
  done(c);
}
