// =============================================================
// views/places.js — the Places tab: the list, and one place's card
// Rules and data in ../places.js.
// =============================================================

import { state, ui, emit } from '../state.js';
import * as P from '../places.js';
import { attitudeName, getNpc, updateNpc } from '../npcs.js';
import { npcPeople } from '../voices.js';
import { sceneTitle } from '../log.js';
import { rollGeneral } from '../general.js';
import * as J from '../jobs.js';
import { offered } from '../jobsw.js';
import { openJob } from './jobs.js';
import { openStartScene } from './scenes.js';
import { hit, actions as recallActions } from './recall.js';
import { openPerson } from './looks.js';
import { openMaker, table } from './people.js';
import { makePerson } from './npcs.js';
import { meetPerson } from './swextras.js';
import { godChip, sourceChip, peekActions } from './swworld.js';
import { PLACE_KIT, details, hasDetails, insideKind, ideas, bossOf, isBoss } from '../placemaker.js';
import { esc, richText, fold, toast, sheet, closeSheet, askConfirm } from '../ui.js';

export const title = 'Places';
export const visible = () => P.on();

const ICONS = ['🏘️', '🏰', '🏠', '🍺', '⛪', '🏚️', '🕳️', '🌲', '⛰️', '🌊', '🏝️', '🛤️', '🚀', '🏙️', '🎪', '⚓'];
const IDEAS = 5; // in What's in here?
const SHOWN = 5; // scenes on a card before "Show all"
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const withIcon = (p) => `${p.icon ? `${esc(p.icon)} ` : ''}${esc(p.name)}`;
const current = () => P.getPlace(ui.drafts.placeOpen);

export function render() {
  const p = current();
  return p ? renderCard(p) : renderList();
}

/** Open a card from anywhere. */
export function openPlace(id) {
  ui.tab = 'places';
  ui.drafts.placeOpen = id;
  document.getElementById('main').scrollTop = 0;
  emit();
}

// ---------------------------------------------------------------
// LIST
// ---------------------------------------------------------------
function placeRow(p) {
  const outer = P.getPlace(p.in), rumors = P.openRumors(p).length, scenes = P.countScenes(p.id);
  const badge = rumors ? plural(rumors, 'rumor') : scenes ? plural(scenes, 'scene') : '';
  return `<button class="npc-row" data-act="openPlace" data-id="${esc(p.id)}">
    <span class="npc-name">${withIcon(p)}</span>
    <span class="muted small">${esc([p.desc, outer && `in ${outer.name}`].filter(Boolean).join(' · '))}</span>
    ${badge ? `<span class="att">${badge}</span>` : ''}</button>`;
}

function renderList() {
  const archived = !!ui.drafts.placeArchived && P.archivedPlaces().length > 0;
  const q = P.norm(ui.drafts.placeSearch);
  const list = (archived ? P.archivedPlaces() : P.activePlaces()).filter((p) => !q || P.norm(`${p.name} ${p.desc} ${P.getPlace(p.in)?.name || ''}`).includes(q));
  const here = P.placeNow();
  const now = list.filter((p) => p === here), rest = list.filter((p) => p !== here);
  const old = P.unlinked();
  const any = P.data().list.length > 0;
  return `
  <section class="card">
    <div class="row">
      <input type="search" placeholder="Search places" data-draft="placeSearch" data-rerender value="${esc(ui.drafts.placeSearch || '')}">
      <button class="primary" data-act="newPlace">＋ New</button>
    </div>
    <button class="wide" data-act="rollPlace">🎲 Roll a place</button>
    ${now.length ? `<h3 class="list-head">You are here</h3>${now.map(placeRow).join('')}${rest.length ? '<h3 class="list-head">Everywhere else</h3>' : ''}` : ''}
    ${rest.map(placeRow).join('')}
    ${list.length ? '' : `<p class="muted small">${any && q ? 'Nothing found.' : 'No places yet. Make a card for a town, a dungeon or anywhere you may come back to.'}</p>`}
    ${P.archivedPlaces().length ? `<button class="wide" data-act="togglePlacesArchived">${archived ? '← Active places' : `🗄 Archived (${P.archivedPlaces().length})`}</button>` : ''}
  </section>
  ${!old.length || archived ? '' : any ? fold('places:old', `<b>From your journal (${old.length})</b> <span class="muted small">places without a card</span>`, fromJournal(old), 'more-tools') : fromJournal(old)}`;
}

/** Places of earlier scenes: tick the ones that should get a card. */
function fromJournal(old) {
  const picked = old.filter((x) => ui.placePick?.has(P.norm(x.name))).length;
  return `<section class="card">
    <h3>Places in your scenes</h3>
    <p class="muted small">Tick the ones you want a card for. Their scenes show up on it. Your journal stays as it is.</p>
    ${old.map((x) => `<label class="toggle"><input type="checkbox" data-act="pickOld" data-name="${esc(P.norm(x.name))}" ${ui.placePick?.has(P.norm(x.name)) ? 'checked' : ''}>
      <span>${esc(x.name)} <span class="muted small">${plural(x.count, 'scene')}</span></span></label>`).join('')}
    <button class="primary wide" data-act="addOld" ${picked ? '' : 'disabled'}>${picked ? `Make ${plural(picked, 'card')}` : 'Make cards'}</button>
  </section>`;
}

// ---------------------------------------------------------------
// CARD
// ---------------------------------------------------------------
function renderCard(p) {
  const outer = P.getPlace(p.in), inside = P.insideOf(p.id);
  return `
  <div class="row"><button data-act="allPlaces">← All places</button>${outer ? `<button data-act="openPlace" data-id="${esc(outer.id)}">↑ ${esc(outer.name)}</button>` : ''}</div>
  <section class="card">
    <h2 class="npc-title">${withIcon(p)}</h2>
    ${p.desc ? `<p class="muted npc-role">${esc(p.desc)}</p>` : ''}
    <button class="big-act primary" data-act="sceneHere"><span class="ico">🎬</span><span><b>Start a scene here</b><span class="small">Opens New scene with the place filled in</span></span></button>
    ${renderDetails(p)}
    <label>Right now <textarea rows="2" data-placefield="now" placeholder="Bridge closed, guards at the gate">${esc(p.now)}</textarea></label>
    <label>Notes <textarea rows="3" data-placefield="notes" placeholder="Anything you want to remember">${esc(p.notes)}</textarea></label>
    ${fold(`place:${p.id}:name`, '✎ Change name, description or emoji', `
      <label>Name <input type="text" data-placefield="name" value="${esc(p.name)}"></label>
      <label>Short description <input type="text" data-placefield="desc" value="${esc(p.desc)}" placeholder="e.g. Town on the river crossing"></label>
      <label>Inside <select data-placefield="in"><option value="">Nowhere in particular</option>${[...new Set([outer, ...P.outerOptions(p.id)])].filter(Boolean).map((x) => `<option value="${esc(x.id)}" ${x.id === p.in ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <div class="chip-row">${ICONS.map((x) => `<button class="chip ${x === p.icon ? 'primary' : ''}" data-act="placeIcon" data-icon="${x}" aria-pressed="${x === p.icon}">${x}</button>`).join('')}</div>`)}
  </section>
  ${renderRumors(p)}
  ${renderPeople(p)}
  ${inside.length || insideKind(p) ? `<section class="card"><h3>Inside</h3>${inside.map(placeRow).join('')}
    ${insideKind(p) ? `${inside.length ? '' : `<p class="muted small">Get a few ideas for a ${insideKind(p)}, and keep the ones you like.</p>`}<button class="wide" data-act="whatsInside">🎲 What's in here?</button>` : ''}</section>` : ''}
  ${J.on() ? renderJobs(p) : ''}
  ${renderHistory(p)}
  <section class="card"><div class="row spread">
    <button data-act="archivePlace">${p.archived ? '↩︎ Unarchive' : '🗄 Archive'}</button>
    <button class="danger" data-act="deletePlace">Delete</button></div></section>`;
}

/** What the generator made: the main lines, the rest folded, the secret last. */
function renderDetails(p) {
  const { rows, parts, secret } = details(p), key = `place:${p.id}`;
  const books = sourceChip(p) + godChip(p.about?.god);
  return `${rows.length ? table(rows) : ''}${books ? `<div class="chip-row">${books}</div>` : ''}
    ${parts.map(([name, list]) => fold(`${key}:${name}`, `${esc(name)} <span class="muted small">${list.length}</span>`, table(list), 'about-fold')).join('')}
    ${secret ? fold(`${key}:secret`, 'Secret <span class="muted small">tap to see it</span>', `<p>${esc(secret)}</p>`, 'about-fold') : ''}
    <button class="wide" data-act="placeDetails">${hasDetails(p) ? '✎ Edit or reroll details' : '🎲 Add details'}</button>`;
}

/** Roll a new place. done(place) runs once it has a card, cancel when you discard it. */
export function rollPlace(done, cancel) {
  const it = P.newPlace('');
  openMaker({ type: 'place', it, fresh: true }, { kit: PLACE_KIT, title: 'Roll a place', saveLabel: 'Add place', save: () => done(P.insertPlace(it)), cancel });
}

function renderRumors(p) {
  const row = (r) => {
    const who = P.heardFrom(r);
    return `<div class="rumor ${r.state ? 'done' : ''}"><p>“${richText(r.text)}”${who ? ` <span class="muted small">Heard from ${esc(who)}</span>` : ''}</p>
      <div class="chip-row"><button class="chip" data-act="editRumor" data-id="${esc(r.id)}">✎ ${esc(P.RUMOR_STATES.find(([s]) => s === r.state)[1])}</button>
      ${P.threadOf(r) ? '<span class="muted small rumor-thread">🧵 On Mythic\'s Threads list</span>' : r.state ? '' : `<button class="chip ghost" data-act="rumorThread" data-id="${esc(r.id)}">🧵 Make a thread</button>`}
      ${!J.on() ? '' : jobOf(r) ? `<button class="chip" data-act="openJob" data-id="${esc(r.job)}">📌 ${J.jobById(r.job) ? 'Your job' : 'On the job board'}</button>` : r.state ? '' : `<button class="chip ghost" data-act="rumorJob" data-id="${esc(r.id)}">📌 Make a job</button>`}</div></div>`;
  };
  return `<section class="card"><h3>Rumors</h3>
    ${[...P.openRumors(p), ...p.rumors.filter((r) => r.state)].map(row).join('') || '<p class="muted small">What people say about this place. You decide what is true.</p>'}
    <div class="row spread"><button data-act="addRumor">＋ Add a rumor</button><button data-act="rollRumor">🎲 Roll one</button></div></section>`;
}

function renderPeople(p) {
  const row = (n, how) => `<button class="npc-row" data-act="openPerson" data-key="npc:${esc(n.id)}">
    <span class="npc-name">${n.icon ? `${esc(n.icon)} ` : ''}${esc(n.name)}</span><span class="muted small">${esc([n.role, how].filter(Boolean).join(' · '))}</span>
    <span class="att att${n.attitude}">${esc(attitudeName(n.attitude))}</span></button>`;
  const rows = [...P.residents(p.id).map((n) => row(n, isBoss(p, n) ? 'in charge' : n.home === p.id ? 'lives here' : `lives in ${P.getPlace(n.home).name}`)), ...P.metHere(p.id).map((n) => row(n, 'met here'))];
  return `<section class="card"><h3>People</h3>
    ${rows.join('') || '<p class="muted small">NPCs who are in a scene here show up by themselves.</p>'}
    ${bossOf(p) ? `<button class="wide" data-act="makeBoss">🎲 Make a card for who's in charge</button>` : ''}
    ${state.npcs.some((n) => !n.archived) ? '<button class="wide" data-act="pickResidents">＋ Who lives here?</button>' : ''}</section>`;
}

/** The notice or job made from a rumor, while it exists. */
const jobOf = (r) => (r.job && (J.noticeById(r.job) || J.jobById(r.job))) || null;

function renderJobs(p) {
  const { board, running, done } = J.jobsAt(p.id);
  const row = (n, right) => `<button class="npc-row" data-act="openJob" data-id="${esc(n.id)}"><span class="npc-name">${esc(n.title)}</span><span class="muted small">${esc(J.clientOf(n).name)}</span><span class="att">${esc(right)}</span></button>`;
  const rows = [...running.map((j) => row(j, J.nowPart(j)?.kind || 'Yours')), ...board.filter(offered).map((n) => row(n, 'On the board')), ...done.map((j) => row(j, j.outcome))];
  return rows.length ? `<section class="card"><h3>Jobs here</h3>${rows.join('')}</section>` : '';
}

function renderHistory(p) {
  const past = P.historyOf(p.id), key = `place:${p.id}`, open = ui.historyAll === key;
  return `<section class="card"><h3>What happened here</h3>
    ${(open ? past : past.slice(0, SHOWN)).map(({ scene, session, lines }) => `<div class="history">
      <button class="link-btn small" data-act="openAt" data-id="${esc(scene.id)}">${esc([sceneTitle(scene), session.title].join(' · '))}</button>
      ${scene.goal ? `<p class="small">${esc(scene.goal)}</p>` : ''}${scene.diary ? `<p class="small"><i>${richText(scene.diary)}</i></p>` : ''}${lines.map((e) => hit(e)).join('')}</div>`).join('')
    || '<p class="muted small">Scenes you play here show up by themselves, with their results and starred lines.</p>'}
    ${!open && past.length > SHOWN ? `<button class="wide" data-act="historyAll" data-key="${esc(key)}">Show all ${past.length} scenes</button>` : ''}</section>`;
}

// ---------------------------------------------------------------
// Pop-ups
// ---------------------------------------------------------------
/** A new rumor, or one that is there already. text: what was rolled. */
function openRumor(p, r = null, text = '') {
  let told = r?.npc || (r?.from ? 'other' : ''), how = r?.state || '';
  const el = sheet(r ? 'Rumor' : 'New rumor', `
    <label>What do they say? <textarea rows="3" id="ru-text">${esc(r?.text || text)}</textarea></label>
    ${text ? '<button class="wide" data-do="again">🎲 Another one</button>' : ''}
    <label>Heard from <select id="ru-npc"><option value="">Nobody in particular</option>${npcPeople().map((n) => `<option value="${esc(n.key.slice(4))}" ${n.key.slice(4) === told ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}
      <option value="other" ${told === 'other' ? 'selected' : ''}>Someone else…</option></select></label>
    <label id="ru-other" ${told === 'other' ? '' : 'hidden'}>Who? <input type="text" id="ru-from" value="${esc(r?.from || '')}" placeholder="A drunk at the bar"></label>
    <div class="segmented">${P.RUMOR_STATES.map(([id, label]) => `<button data-state="${id}" class="${id === how ? 'on' : ''}" aria-pressed="${id === how}">${label}</button>`).join('')}</div>
    <div class="row spread">${r ? '<button class="danger" data-do="delete">Delete</button>' : '<button data-close>Cancel</button>'}<button class="primary" data-do="save">${r ? 'Save' : 'Add'}</button></div>`);
  const get = (id) => el.querySelector(id);
  // An archived or deleted NPC isn't in the list: keep their name.
  if (told && told !== 'other' && get('#ru-npc').value !== told) { get('#ru-npc').value = 'other'; get('#ru-from').value = P.heardFrom(r); get('#ru-other').hidden = false; }
  get('#ru-npc').addEventListener('change', (e) => { get('#ru-other').hidden = e.target.value !== 'other'; });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.state !== undefined) {
      how = b.dataset.state;
      el.querySelectorAll('[data-state]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    }
    if (b.dataset.do === 'again') get('#ru-text').value = rollGeneral('place-rumors').text;
    if (b.dataset.do === 'delete') { P.deleteRumor(p, r.id); closeSheet(); toast('Rumor deleted'); }
    if (b.dataset.do === 'save') {
      const said = get('#ru-text').value.trim(), who = get('#ru-npc').value;
      if (!said) { toast('Write the rumor first'); return; }
      const npc = who === 'other' ? '' : who;
      const fields = { text: said, npc, from: npc ? getNpc(npc)?.name || '' : who === 'other' ? get('#ru-from').value.trim() : '', state: how };
      if (r) P.updateRumor(r, fields); else P.addRumor(p, fields);
      closeSheet();
    }
  });
}

/** A few ideas for what is inside. The ones you tick get a card. */
function openInside(p) {
  const kind = insideKind(p), picked = new Set();
  let list = ideas(p, IDEAS, [], () => P.newPlace(''));
  const el = sheet("What's in here?", '');
  const draw = () => {
    el.querySelector('.sheet-body').innerHTML = `<p class="muted small">Tick what you want. Each becomes a card inside ${esc(p.name)}, and you can change it there.</p>
      ${list.map(({ place: x, line }) => `<label class="toggle"><input type="checkbox" data-idea="${esc(x.id)}" ${picked.has(x.id) ? 'checked' : ''}> <span><b>${withIcon(x)}</b><br><span class="muted small">${esc(line)}</span></span></label>`).join('')}
      <button class="wide" data-do="others" ${picked.size === list.length ? 'disabled' : ''}>🎲 ${picked.size ? 'Others for the rest' : 'Other ideas'}</button>
      <div class="row spread"><button data-close>Cancel</button><button class="primary" data-do="add" ${picked.size ? '' : 'disabled'}>${picked.size ? `Add ${plural(picked.size, kind)}` : 'Add'}</button></div>`;
  };
  draw();
  el.addEventListener('change', (e) => { const id = e.target.dataset.idea; if (id) { picked[e.target.checked ? 'add' : 'delete'](id); draw(); } });
  el.addEventListener('click', (e) => {
    const act = e.target.closest('button')?.dataset.do;
    const kept = list.filter((x) => picked.has(x.place.id));
    if (act === 'others') { list = ideas(p, IDEAS, kept, () => P.newPlace('')); draw(); }
    if (act === 'add') { closeSheet(); kept.forEach((x) => P.insertPlace(x.place)); toast(`${plural(kept.length, kind)} added`); }
  });
}

/** An NPC card for who is in charge. Someone from a Sword World book comes as they are there. */
function makeBoss(p) {
  const { text, person } = bossOf(p);
  const done = (n) => { updateNpc(n.id, { home: p.id }); P.updatePlace(p.id, { about: { ...p.about, bossNpc: n.id } }); };
  if (person) { done(meetPerson(person)); toast('Added to your NPCs'); return; }
  makePerson({ notes: `In charge of ${p.name}: ${text}` }, done, `In charge of ${p.name}: ${text}. This goes into the notes.`);
}

/** Tick who lives in this place. */
function openResidents(p) {
  const row = (n) => {
    const other = n.home !== p.id && P.getPlace(n.home);
    return `<label class="toggle"><input type="checkbox" data-npc="${esc(n.id)}" ${n.home === p.id ? 'checked' : ''}> <span>${esc(n.name)}${other ? ` <span class="muted small">lives in ${esc(other.name)}</span>` : ''}</span></label>`;
  };
  const el = sheet(`Who lives in ${p.name}?`, `${state.npcs.filter((n) => !n.archived).sort((a, b) => a.name.localeCompare(b.name)).map(row).join('')}
    <button class="primary wide" data-close>Done</button>`);
  el.addEventListener('change', (e) => { if (e.target.dataset.npc) updateNpc(e.target.dataset.npc, { home: e.target.checked ? p.id : '' }); });
}

// ---------------------------------------------------------------
// Fields and buttons
// ---------------------------------------------------------------
export function onChange(el) {
  const p = current(), f = el.dataset.placefield;
  if (p && f) P.updatePlace(p.id, { [f]: f === 'name' ? el.value.trim() || p.name : el.value });
}

export const actions = {
  ...peekActions,
  openAt: recallActions.openAt,
  historyAll: recallActions.historyAll,
  openPerson: (el) => openPerson(el.dataset.key),
  openPlace: (el) => openPlace(el.dataset.id),
  allPlaces: () => openPlace(null),
  togglePlacesArchived: () => { ui.drafts.placeArchived = !ui.drafts.placeArchived; emit(); },
  newPlace: () => {
    const p = P.addPlace(ui.drafts.placeSearch || '');
    ui.drafts.placeSearch = '';
    (ui.folds ??= {})[`place:${p.id}:name`] = true; // no description yet
    openPlace(p.id);
  },
  rollPlace: () => rollPlace((p) => openPlace(p.id)),
  placeDetails: () => { const p = current(); openMaker({ type: 'place', it: p, kind: p.about?.kind }, { kit: PLACE_KIT, title: p.name, save: () => P.updatePlace(p.id, { name: p.name }) }); },
  whatsInside: () => openInside(current()),
  makeBoss: () => makeBoss(current()),
  pickOld: (el) => { const s = (ui.placePick ??= new Set()); if (el.checked) s.add(el.dataset.name); else s.delete(el.dataset.name); emit(); },
  addOld: () => {
    const names = P.unlinked().filter((x) => ui.placePick?.has(P.norm(x.name)));
    names.forEach((x) => P.addPlace(x.name));
    ui.placePick = null;
    toast(`${plural(names.length, 'card')} made`);
  },
  placeIcon: (el) => { const p = current(); P.updatePlace(p.id, { icon: p.icon === el.dataset.icon ? '' : el.dataset.icon }); },
  sceneHere: () => openStartScene(current().name),
  addRumor: () => openRumor(current()),
  rollRumor: () => openRumor(current(), null, rollGeneral('place-rumors').text),
  editRumor: (el) => openRumor(current(), P.getRumor(current(), el.dataset.id)),
  rumorThread: (el) => toast(P.makeThread(P.getRumor(current(), el.dataset.id)) ? "Added to Mythic's Threads" : 'The Threads list is full (25)'),
  rumorJob: (el) => { const p = current(), r = P.getRumor(p, el.dataset.id); P.updateRumor(r, { job: J.askRumor(r.text, p, r.npc) }); toast('On the job board'); },
  openJob: (el) => openJob(el.dataset.id),
  pickResidents: () => openResidents(current()),
  archivePlace: () => { const p = current(); P.updatePlace(p.id, { archived: !p.archived }); if (p.archived) openPlace(null); },
  deletePlace: async () => {
    const p = current();
    if (!(await askConfirm(`Delete ${p.name}? Its notes and rumors are gone for good. Your scenes and NPCs stay. (Archive keeps the card instead.)`, 'Delete'))) return;
    P.deletePlace(p.id); openPlace(null);
  },
};
