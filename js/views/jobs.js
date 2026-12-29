// =============================================================
// views/jobs.js — the Jobs screen: the board, or one job
// Rules and data in ../jobs.js.
// =============================================================

import { state, ui, emit } from '../state.js';
import { getNpc } from '../npcs.js';
import { randomName } from '../names.js';
import * as P from '../places.js';
import { openPlace } from './places.js';
import { esc, fold, sheet, closeSheet, toast, askConfirm } from '../ui.js';
import * as J from '../jobs.js';
import { offered } from '../jobsw.js';
import * as SWV from './jobsw.js';

export const title = 'Jobs';
export const visible = () => J.on();

const act = (name, label, data = '', cls = '') => `<button class="${cls}" data-act="${name}" ${data}>${label}</button>`;
const chip = (name, label, data = '') => act(name, label, data, 'chip');
const byline = (n) => { const c = J.clientOf(n); return `${esc(c.name)}${c.role ? `, <span>${esc(c.role[0].toLowerCase() + c.role.slice(1))}</span>` : ''}`; };
const known = (n) => !!getNpc(n.client.npc);
/** Where it is: with a button to its card, or one to make a card for a job you took. */
function where(n) {
  const p = J.placeOf(n);
  if (p) return `${P.norm(p.name) === P.norm(n.where) ? '' : `${esc(n.where)} `}${chip('jobPlace', `📍 ${esc(p.name)}`, `data-id="${p.id}"`)}`;
  return `${esc(n.where)}${P.on() && J.jobById(n.id) && !n.sw && P.baseName(n.where) ? ` ${chip('jobMakePlace', '📍 Make a card', `data-id="${n.id}"`)}` : ''}`;
}
const facts = (rows) => `<dl class="facts">${rows.filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;

export function render() {
  const open = ui.drafts.jobOpen && J.jobById(ui.drafts.jobOpen);
  return open ? renderJob(open) : renderBoard();
}

// ---------------------------------------------------------------
// The board
// ---------------------------------------------------------------
function renderBoard() {
  const board = J.data().board.filter(offered), jobs = J.running(), ends = J.openEnds(), old = J.finished();
  return `
  ${J.openArcs().map(arcCard).join('')}
  ${jobs.length ? `<section class="card"><h3>Your ${jobs.length === 1 ? 'job' : 'jobs'}</h3>
    ${jobs.map((j) => jobRow(j, J.nowPart(j)?.kind || '')).join('')}</section>` : ''}
  <section class="card">
    <h3>Job board</h3>
    ${board.length ? board.map(notice).join('') : `<p class="muted small">${jobs.length || old.length ? 'The board is empty.' : 'Roll five notices, take one, and play it over a few sessions. What you leave open can come back on the next board.'}</p>`}
    <div class="row spread">
      ${act('jobRoll', board.length ? '🎲 New board' : '🎲 Roll the board', '', board.length ? '' : 'primary')}
      ${act('jobWrite', '✎ Write your own')}
    </div>
  </section>
  ${ends.length ? fold('jobs:ends', `<b>Loose ends (${ends.length})</b>`, `<section class="card">
    <p class="muted small">One of these turns up on each new board, marked 🔗.</p>
    ${ends.map((l) => `<div class="loose-row"><span>${esc(l.text)}</span>${chip('jobLetGo', 'Let go', `data-id="${l.id}"`)}</div>`).join('')}</section>`, 'more-tools') : ''}
  ${old.length ? fold('jobs:old', `<b>Finished jobs (${old.length})</b>`, `<section class="card">${old.map((j) => jobRow(j, j.outcome)).join('')}</section>`, 'more-tools') : ''}`;
}

const jobRow = (j, right) => `<button class="npc-row" data-act="jobOpen" data-id="${j.id}">
  <span class="npc-name">${j.link ? '🔗 ' : ''}${esc(j.title)}</span><span class="muted small">${byline(j)}</span>${right ? `<span class="att">${esc(right)}</span>` : ''}</button>`;

function notice(n) {
  const id = `data-id="${n.id}"`, end = J.looseById(n.link), book = !!n.sw;
  return fold(`job:${n.id}`, `<b>${end ? '🔗 ' : ''}${esc(n.title)}</b><br><span class="small">${known(n) ? '👤 ' : ''}${byline(n)}</span>`, `
    ${facts([['Why', esc(n.why)], ['Where', where(n)], ['Offers', esc(n.offer)], ...SWV.noticeFacts(n), ['Follows from', end && esc(end.text)], ['The catch', n.catch && '<span class="muted">Sealed until the trouble starts</span>']])}
    ${SWV.noticeText(n)}
    <button class="primary wide" data-act="jobTake" ${id}>${book ? SWV.takeLabel(n) : 'Take this job'}</button>
    <div class="chip-row">${chip('jobReroll', '🎲 Another one', id)}${book ? '' : chip('jobWrite', '✎ Change', id)}${chip('jobDrop', 'Take it down', id)}</div>`, 'job-notice');
}

// ---------------------------------------------------------------
// One job
// ---------------------------------------------------------------
function renderJob(j) {
  const { from, to } = J.chain(j), end = J.looseById(j.loose), came = J.looseById(j.link);
  const id = `data-id="${j.id}"`, next = J.nextPart(j), arc = J.arcOf(j);
  const link = (x) => chip('jobOpen', esc(x.title), `data-id="${x.id}"`);
  return `
  <div class="row">${act('jobBack', '← Job board')}</div>
  <section class="card">
    <h2 class="npc-title">${esc(j.title)}</h2>
    ${facts([
    ['Posted by', known(j) ? chip('jobClient', `👤 ${esc(J.clientOf(j).name)}`, id) + ` <span class="muted small">${esc(J.clientOf(j).role)}</span>` : byline(j)],
    ['Why', esc(j.why)], ['Where', where(j)], ['Offers', esc(j.offer)], ...(j.done ? [] : SWV.noticeFacts(j)),
    ['The catch', j.catch && (j.opened ? esc(j.catch) : chip('jobCatch', '🔒 Sealed. Open it now?', id))],
    ['Follows from', came && `${esc(came.text)}${from ? `<br>${link(from)}` : ''}`],
    ['Behind it', arc?.say === 'yes' && `${esc(J.nameBehind(arc))} ${chip('jobArcNo', 'Change', `data-id="${arc.id}"`)}`],
  ])}
  </section>
  ${arc && !arc.say ? arcCard(arc) : ''}
  ${j.done ? `<section class="card"><h3>${esc(j.outcome)}</h3>
    ${facts([['Loose end', end ? esc(end.text) : 'None'], ['Led to', to && link(to)]])}
    ${j.parts.filter((p) => p.state).map((p) => partText(p)).join('')}
  </section>${SWV.rewardCard(j)}` : `${j.parts.map((p, i) => part(j, p, i, next)).join('')}`}
  <section class="card">
    <label>Notes <textarea rows="3" data-job="notes" placeholder="Names, clues, promises made">${esc(j.notes)}</textarea></label>
    ${j.done ? `<div class="row spread">${act('jobReopen', '↩︎ Not over yet', id)}${act('jobRemove', 'Delete', id, 'danger')}</div>` : `
    <button class="wide ${next ? '' : 'primary'}" data-act="jobFinish" ${id}>🏁 Finish this job</button>
    ${fold(`job:${j.id}:more`, 'Change the job', `<div class="chip-row">${J.PARTS.slice(0, 2).map((k) => chip('jobAddPart', `＋ ${k}`, `${id} data-kind="${k}"`)).join('')}${act('jobRemove', 'Delete this job', id, 'chip danger')}</div>
      <p class="muted small">More parts make it longer. You can skip a part you haven't reached.</p>`)}`}
  </section>`;
}
const partText = (p) => `<p class="small"><b>${esc(p.kind)}.</b> ${esc(p.prompt)}${p.words.length ? ` <span class="muted">(${esc(p.words.join('; '))})</span>` : ''}${SWV.foesMet(p)}</p>`;

function part(j, p, i, next) {
  const id = `data-id="${j.id}"`;
  if (p.state === 'done') return `<section class="card job-part">✓ ${partText(p)}</section>`;
  if (!p.state) return `<section class="card job-part"><span class="muted">${i + 1}. ${esc(p.kind)}</span>${chip('jobSkip', 'Skip', `${id} data-i="${i}"`)}</section>`;
  return `<section class="card" id="job-now">
    <h3>${i + 1}. ${esc(p.kind)}</h3>
    <p class="interp">${esc(p.prompt)}</p>
    ${p.words.map((w) => `<p class="small">🌀 ${esc(w)}</p>`).join('')}
    <div class="chip-row">${chip('jobPrompt', '🎲 Another prompt', id)}${J.hasWords() ? chip('jobWords', '🌀 Word pair', id) : ''}</div>
    ${SWV.foesBox(j, p)}
    ${next ? `<button class="primary wide" data-act="jobNext" ${id}>Go on: ${esc(next.kind.toLowerCase())}</button>` : ''}</section>`;
}

/** Two linked jobs are done: is someone behind them? */
const arcCard = (a) => `<section class="card"><h3>Someone behind it all?</h3>
  <p class="small">${J.jobsBehind(a).map((j) => esc(j.title)).join(' → ')}</p>
  <p>What if <b>${esc(J.nameBehind(a))}</b> is behind these jobs?</p>
  <div class="chip-row">${act('jobArcYes', 'Yes, that fits', `data-id="${a.id}"`, 'chip primary')}${chip('jobArcRoll', '🎲 Someone else', `data-id="${a.id}"`)}${chip('jobArcNo', 'No one', `data-id="${a.id}"`)}</div>
  <p class="muted small">If yes, they can turn up in the catch of jobs that follow from these.</p></section>`;

// ---------------------------------------------------------------
// Pop-ups
// ---------------------------------------------------------------
/** What to do besides taking it. */
function openTake(n) {
  const c = J.clientOf(n), name = esc(c.name);
  const row = (key, label, off = '') => `<label class="toggle"><input type="checkbox" data-take="${key}" ${off ? 'disabled' : 'checked'}><span>${label}${off ? `<br><span class="muted small">${off}</span>` : ''}</span></label>`;
  const full = 'That list is full (25 lines).';
  const newPlace = P.on() && !n.sw && !J.placeOf(n) && P.baseName(n.where); // off, like in New scene
  const el = sheet('Take this job', `<p><b>${esc(n.title)}</b></p>
    ${c.npc ? '' : row('card', `Make an NPC card for ${name}`)}
    ${row('thread', "Add it to Mythic's Threads list", J.threadsFull() ? full : '')}
    ${c.npc && J.onCharacters(c.npc) ? '' : row('character', `Add ${name} to Mythic's Characters list`, J.charactersFull() ? full : '')}
    ${newPlace ? `<label class="toggle"><input type="checkbox" data-place><span>Make a place card for ${esc(newPlace)}</span></label>` : ''}
    <button class="primary wide" data-go>Take it</button>`);
  const box = (k) => el.querySelector(`[data-take="${k}"]`);
  // Everyone on the Characters list has a card.
  box('card')?.addEventListener('change', (e) => { const b = box('character'); if (b && !J.charactersFull()) { b.disabled = !e.target.checked; b.checked = e.target.checked; } });
  el.querySelector('[data-go]').addEventListener('click', () => {
    const j = J.take(n.id, Object.fromEntries(['card', 'thread', 'character'].map((k) => [k, !!box(k)?.checked])));
    if (j && el.querySelector('[data-place]')?.checked) J.makePlace(j);
    closeSheet();
    if (j) show(j.id);
  });
}

/** Write a notice, or change one. */
function openWrite(n) {
  const c = n && J.clientOf(n);
  const people = state.npcs.filter((x) => !x.archived || x.id === c?.npc).sort((a, b) => a.name.localeCompare(b.name));
  const el = sheet(n ? 'Change this notice' : 'Write your own', `
    <label>The job<textarea rows="2" id="jb-title">${esc(n?.title || '')}</textarea></label>
    <label>Posted by<select id="jb-npc"><option value="">Someone new</option>${people.map((x) => `<option value="${x.id}" ${c?.npc === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
    <div id="jb-new"><label>Name<div class="row"><input type="text" id="jb-name" value="${esc(c && !c.npc ? c.name : '')}"><button class="icon-btn" data-dice aria-label="Random name">🎲</button></div></label>
      <label>Who they are<input type="text" id="jb-role" value="${esc(c && !c.npc ? c.role : '')}" placeholder="e.g. Ferry keeper"></label></div>
    <label>Why<textarea rows="2" id="jb-why" placeholder="${n ? '' : 'Leave empty to roll it'}">${esc(n?.why || '')}</textarea></label>
    <label>Where<input type="text" id="jb-where" value="${esc(n?.where || '')}"></label>
    <label>What they offer<input type="text" id="jb-offer" value="${esc(n?.offer || '')}"></label>
    ${n ? '' : '<label class="toggle"><input type="checkbox" id="jb-catch" checked> Roll a sealed catch</label>'}
    <button class="primary wide" data-go>${n ? 'Save' : 'Put it on the board'}</button>`);
  const $ = (id) => el.querySelector(`#jb-${id}`), val = (id) => $(id).value.trim();
  const draw = () => { $('new').hidden = !!$('npc').value; };
  draw();
  $('npc').addEventListener('change', draw);
  el.querySelector('[data-dice]').addEventListener('click', () => { $('name').value = randomName(); });
  el.querySelector('[data-go]').addEventListener('click', () => {
    if (!val('title')) return toast('Write what the job is');
    const npc = getNpc(val('npc'));
    const client = npc ? { npc: npc.id, name: npc.name, role: npc.role } : { npc: '', name: val('name') || randomName(), role: val('role') };
    // Another client has another reason, unless you wrote one.
    const why = val('why') && (val('why') !== n?.why || client.npc === c?.npc) ? val('why') : J.reasonFor(client);
    const saved = J.writeNotice(n?.id, { title: val('title'), client, why, where: val('where'), offer: val('offer') }, $('catch')?.checked);
    openFold(saved.id);
    closeSheet();
  });
}

function openFinish(j) {
  let ends = J.suggestEnds(j), outcome = J.OUTCOMES[0], choice = '0', own = '';
  const el = sheet('Finish this job', '');
  const body = el.querySelector('.sheet-body');
  const option = (v, html) => `<label class="toggle"><input type="radio" name="jb-end" value="${v}" ${choice === v ? 'checked' : ''}><span>${html}</span></label>`;
  const draw = () => {
    body.innerHTML = `<p><b>${esc(j.title)}</b></p>
      <div class="chip-row">${J.OUTCOMES.map((o) => `<button class="chip ${o === outcome ? 'primary' : ''}" data-out="${o}" aria-pressed="${o === outcome}">${o}</button>`).join('')}</div>
      <h3>What is left open?</h3>
      ${ends.map((x, i) => option(String(i), esc(x.text))).join('')}
      ${option('own', 'Something else')}
      <textarea rows="2" id="jb-own" placeholder="In your own words" ${choice === 'own' ? '' : 'hidden'}>${esc(own)}</textarea>
      ${option('none', 'Nothing')}
      <button class="chip" data-more>🎲 Three others</button>
      ${j.thread ? '<label class="toggle"><input type="checkbox" id="jb-thread" checked> Take it off Mythic\'s Threads list</label>' : ''}
      <button class="primary wide" data-go>Finish</button>`;
  };
  draw();
  let thread = true;
  const redraw = () => { draw(); const t = el.querySelector('#jb-thread'); if (t) t.checked = thread; };
  el.addEventListener('input', (e) => { if (e.target.id === 'jb-own') own = e.target.value; });
  el.addEventListener('change', (e) => {
    if (e.target.name === 'jb-end') { choice = e.target.value; redraw(); if (choice === 'own') el.querySelector('#jb-own').focus(); }
    if (e.target.id === 'jb-thread') thread = e.target.checked;
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.out) { outcome = b.dataset.out; redraw(); }
    if (b && 'more' in b.dataset) { ends = J.suggestEnds(j); choice = '0'; redraw(); }
    if (b && 'go' in b.dataset) {
      if (choice === 'own' && !own.trim()) return toast('Write what is left open, or pick Nothing');
      J.finish(j, outcome, choice === 'own' ? { kind: 'Anything', text: own } : ends[+choice] || null, thread);
      closeSheet();
      document.getElementById('main').scrollTop = 0;
    }
  });
}

// ---------------------------------------------------------------
// Actions
// ---------------------------------------------------------------
const openFold = (id) => { (ui.folds ??= {})[`job:${id}`] = true; emit(); };
/** From a place card: one job, or a notice on the board. */
export function openJob(id) {
  ui.tab = 'jobs';
  if (J.jobById(id)) { show(id); return; }
  ui.drafts.jobOpen = '';
  document.getElementById('main').scrollTop = 0;
  openFold(id);
}
function show(id) { ui.drafts.jobOpen = id; document.getElementById('main').scrollTop = 0; emit(); }
/** From an NPC's card: roll one job from them and show it. */
export function askAboutWork(npc) {
  const n = J.askNpc(npc);
  ui.tab = 'jobs';
  ui.drafts.jobOpen = '';
  document.getElementById('main').scrollTop = 0;
  openFold(n.id);
}

const withArc = (fn) => (el) => { const a = J.arcById(el.dataset.id); if (a) fn(a); };
const withJob = (fn) => (el) => { const j = J.jobById(el.dataset.id); if (j) return fn(j, el); };
const undoBoard = (old, text) => toast(text, { label: 'Undo', run: () => J.putBoard(old) });

export const actions = {
  ...SWV.actions,
  jobArcYes: withArc((a) => J.answerArc(a, 'yes')),
  jobArcRoll: withArc((a) => J.rerollArc(a)),
  // "Change" on a job asks again, "No one" on the card settles it.
  jobArcNo: withArc((a) => J.answerArc(a, a.say === 'yes' ? '' : 'no')),
  jobRoll: () => { const old = J.rollBoard(); if (old.length) undoBoard(old, 'New board'); },
  jobReroll: (el) => { const n = J.reroll(el.dataset.id); if (n) openFold(n.id); },
  jobDrop: (el) => { const old = J.data().board; J.dropNotice(el.dataset.id); undoBoard(old, 'Taken down'); },
  jobWrite: (el) => openWrite(J.noticeById(el.dataset.id)),
  jobTake: (el) => { const n = J.noticeById(el.dataset.id); if (n?.sw) SWV.takeFromBook(n); else if (n) openTake(n); },
  jobLetGo: async (el) => { if (await askConfirm('Let this loose end go? It won\'t come back on the board.', 'Let go')) J.letGo(el.dataset.id); },
  jobOpen: (el) => show(el.dataset.id),
  jobBack: () => show(''),
  jobClient: withJob((j) => { ui.tab = 'npcs'; ui.drafts.npcOpen = j.client.npc; ui.drafts.npcTalk = false; document.getElementById('main').scrollTop = 0; emit(); }),
  jobPlace: (el) => openPlace(el.dataset.id),
  jobMakePlace: withJob((j) => { J.makePlace(j); toast('Card made'); }),
  jobCatch: withJob((j) => J.openCatch(j)),
  jobPrompt: withJob((j) => J.reprompt(j)),
  jobWords: withJob((j) => J.wordPair(j)),
  jobNext: withJob((j) => J.goOn(j)),
  jobSkip: withJob((j, el) => J.dropPart(j, +el.dataset.i)),
  jobAddPart: withJob((j, el) => J.addPart(j, el.dataset.kind)),
  jobFinish: withJob((j) => openFinish(j)),
  jobReopen: withJob((j) => J.reopen(j)),
  jobRemove: withJob(async (j) => {
    if (!(await askConfirm(`Delete "${j.title}"? Its lines in the log stay.`, 'Delete'))) return;
    J.removeJob(j);
    show('');
  }),
};

export function onChange(el) {
  const j = el.dataset.job && J.jobById(ui.drafts.jobOpen);
  if (j && el.dataset.job === 'pay') SWV.setPay(j, el.value);
  else if (j) J.setNotes(j, el.value);
}
