// =============================================================
// jobs.js — the job board: notices, jobs in play, loose ends
// -------------------------------------------------------------
// Roll a board of notices, take one, play it part by part, and let
// what you leave open turn up as a linked notice on the next board.
// No screen code here (see views/jobs.js).
//
//   Global   : the lists it rolls from, in Tables → General/Job Board
//              (data/jobs.js; added when a campaign first uses the board)
//   Campaign : state.jobs = { on, tune (see tune.js), sw (its Sword World part), board: [notice], list: [job], loose: [end],
//                             arcs: [arc] }
//     notice = { id, title, client, why, where, place, offer, catch, link }
//       place = id of the place card it is about, or '' (missing before v0.8.57)
//       client = { npc: id | '', name, role } (name and role in case the
//                card is gone) · link = the loose end it follows from
//     job    = a notice + { taken, thread, parts: [part], opened, notes,
//                done, outcome, loose }
//       thread = id of its line on Mythic's Threads list, or ''
//       opened = the catch is no longer sealed
//     part   = { kind, prompt, words: [], entry, state: '' | 'now' | 'done' }
//       entry  = its line in the log
//     end    = { id, text, kind, job, client, where, place, faction, next }
//       kind   = the column of Linked Jobs it leads to · next = the job it became
//     arc    = { id, jobs: [job id], who: { type: 'npc' | 'faction', id, name },
//                say: '' | 'yes' | 'no' }   who is behind linked jobs, once you say yes
//     Sword World adds a few fields of its own, see jobsw.js.
//
// An NPC's own motivation (UNE, or "Wants now" from the generator) is the
// reason for the job they post. Nothing here rolls UNE or changes Mythic's chaos.
// =============================================================

import { state, save, emit } from './state.js';
import { uid, pick, rollDie } from './rng.js';
import { visibleTables } from './tables.js';
import { rollGeneral } from './general.js';
import { JOB_TABLES } from './data/jobs.js';
import { randomName } from './names.js';
import { addLog, updateEntry } from './log.js';
import { read } from './people.js';
import { getNpc, newNpc, addNpc, addToMythic, inMythic } from './npcs.js';
import * as P from './places.js';
import * as SWJ from './jobsw.js';
import { jobNumber, jobChance } from './tune.js';
import { ensureMythicLists, getList, addListItem, removeListItem, meaningOptions, rollMeaning } from './mythic.js';

export const PARTS = ['Find out', 'Trouble', 'The heart of it'];
export const OUTCOMES = ['Done', 'Partly done', 'Failed', 'Walked away'];
const LIST_MAX = 25; // lines on a Mythic list

export const on = () => !!state.jobs?.on;
export const data = () => (state.jobs ??= { on: false, sw: false, board: [], list: [], loose: [] });
export function setOn(value) { data().on = value; store(); }
/** The Sword World part (jobsw.js). It needs the board, so switching it on switches on both. */
export function setSw(value) { data().sw = value; if (value) data().on = true; store(); }
const store = () => { save('jobs'); emit(); };

export const noticeById = (id) => data().board.find((n) => n.id === id) || null;
export const jobById = (id) => data().list.find((j) => j.id === id) || null;
export const looseById = (id) => data().loose.find((l) => l.id === id) || null;
export const running = () => data().list.filter((j) => !j.done);
export const finished = () => data().list.filter((j) => j.done).reverse();
/** Loose ends that haven't become a job yet. */
export const openEnds = () => data().loose.filter((l) => !l.next);

// ---------------------------------------------------------------
// Rolling
// ---------------------------------------------------------------
const roll = (id, col) => rollGeneral(id, col).text;
const table = (id) => visibleTables().find((t) => t.id === id) || JOB_TABLES.find((t) => t.id === id);
/** The columns of a list. If you made it a plain list, it counts as one column. */
const columns = (id) => { const names = (table(id).columns || []).map((c) => c.name); return names.length ? names : ['Anything']; };

/** Put names in place of {client}, {place}, {faction} and {foe}. */
const fill = (text, names) => text.replace(/\{(client|place|faction|foe)\}/g, (m, k) => names[k] || m);

/** Who posted it, by today's name if they have a card. */
export function clientOf(n) {
  const npc = n.client.npc && getNpc(n.client.npc);
  return npc ? { npc: npc.id, name: npc.name, role: npc.role || [npc.une.modifier, npc.une.noun].filter(Boolean).join(' ') } : { ...n.client, npc: '' };
}
const asClient = (npc) => clientOf({ client: { npc: npc.id } });
const stranger = () => ({ npc: '', name: randomName(), role: roll('job-clients') });

const sentence = (s) => { const t = s.trim().replace(/[.\s]+$/, ''); return t && `${t[0].toUpperCase()}${t.slice(1)}.`; };
/** Why this person posts a job: what drives them, or a reason from the list. */
export function reasonFor(client) {
  const npc = client.npc && getNpc(client.npc);
  if (npc) {
    const { motives = '', want = '' } = read({ type: 'npc', it: npc });
    const drives = motives.split(';').map((x) => x.trim()).filter(Boolean);
    const drive = drives.length ? pick(drives) : want.trim();
    if (drive) return sentence(`They want ${/^to\b/i.test(drive) ? '' : 'to '}${drive[0].toLowerCase()}${drive.slice(1)}`);
  }
  return roll('job-reasons');
}

/** NPCs who could post a job: neutral or friendlier, not traveling with you, no job from them yet. */
export function posters() {
  const busy = new Set(running().map((j) => j.client.npc));
  return state.npcs.filter((n) => !n.archived && !n.party && n.attitude >= 0 && !busy.has(n.id));
}
const foes = () => state.npcs.filter((n) => !n.archived && !n.party && n.attitude < 0);

/** behind: who is behind the jobs this one follows from. They are part of every other catch. */
function rollCatch(behind = '') {
  const foe = behind ? rollDie(2) === 1 && { name: behind } : foes().length && rollDie(3) === 1 && pick(foes());
  return foe ? fill(roll('job-foes'), { foe: foe.name }) : roll('job-catches');
}

/** The place card a notice or job is about, or null. Its own link, or else a card with the name in "Where". */
export const placeOf = (n) => (P.on() && !n.sw ? P.getPlace(n.place) || P.findPlace(n.where) : null);
/** Every notice, job in play and finished job about a place or somewhere inside it. */
export function jobsAt(id) {
  const here = P.within(id), at = (n) => here.has(placeOf(n)?.id);
  return { board: data().board.filter(at), running: running().filter(at), done: finished().filter(at) };
}
/** Make a card for the place of a notice or job. */
export function makePlace(n) { n.place = P.addPlace(P.baseName(n.where)).id; store(); return n.place; }

/** A notice. client: who posts it · end: the loose end it follows from. */
export function makeNotice({ client = null, end = null } = {}) {
  let title, where = roll('job-places'), who = client, place = '';
  // Now and then it is set somewhere you know.
  const cards = P.on() && jobChance('place') ? P.activePlaces() : [];
  if (cards.length) { const p = pick(cards); where = p.name; place = p.id; }
  if (end) {
    const kinds = columns('job-linked');
    title = fill(roll('job-linked', kinds.includes(end.kind) ? end.kind : 'Anything'), { client: clientOf(end).name, place: end.where, faction: end.faction });
    if (end.kind === 'Promise') who ??= clientOf(end);
    if (end.kind === 'Place') { where = end.where; place = end.place || ''; }
  } else title = roll('job-kinds', pick(columns('job-kinds')));
  who ??= stranger();
  return { id: uid(), title, client: who, why: reasonFor(who), where, place, offer: roll('job-offers'), catch: rollCatch(end && mastermind(end)), link: end?.id || '' };
}

/** Like makeNotice, but not a job that is on the board already. */
function fresh(options, taken) {
  let n = makeNotice(options);
  for (let i = 0; i < 8 && taken.some((x) => x.title === n.title || (x.where === n.where && !options.end)); i++) n = makeNotice(options);
  return n;
}

/** A new board. Returns the old one, for Undo. */
export function rollBoard() {
  const old = data().board;
  const board = [];
  const ends = openEnds(), size = jobNumber('size');
  if (ends.length && jobChance('ends')) board.push(fresh({ end: pick(ends) }, board));
  const known = posters().filter((n) => n.id !== board[0]?.client.npc);
  // Up to two from people you know, so a small cast doesn't fill every board.
  for (let i = 0; i < 2 && known.length; i++) {
    if (!jobChance('npc')) continue;
    board.push(fresh({ client: asClient(known.splice(rollDie(known.length) - 1, 1)[0]) }, board));
  }
  board.push(...SWJ.extraNotices(makeNotice).slice(0, size - board.length));
  while (board.length < size) board.push(fresh({}, board));
  // In any order, so the linked one isn't always on top.
  data().board = board.map((n) => [rollDie(10000), n]).sort((a, b) => a[0] - b[0]).map(([, n]) => n);
  store();
  return old;
}
export function putBoard(board) { data().board = board; store(); }

/** Another notice in the same place. A linked one stays linked, someone you know stays the client. */
export function reroll(id) {
  const board = data().board, i = board.findIndex((n) => n.id === id);
  if (i < 0) return null;
  const old = board[i], end = looseById(old.link);
  board[i] = fresh(end && !end.next ? { end } : { client: getNpc(old.client.npc) ? clientOf(old) : null }, board);
  store();
  return board[i];
}

/** "Ask about work" on a card: one job from this NPC, on top of the board. */
export function askNpc(npc) {
  const n = fresh({ client: asClient(npc) }, data().board);
  data().board.unshift(n);
  store();
  return n;
}
/** A notice about a rumor. Who told you posts it, if they have a card. Returns its id, which the job keeps. */
export function askRumor(text, place, npcId) {
  const npc = getNpc(npcId), n = makeNotice({ client: npc && !npc.archived ? asClient(npc) : null });
  Object.assign(n, { title: `Find out if it's true: ${text}`, where: place.name, place: place.id });
  data().board.unshift(n);
  store();
  return n.id;
}
/** A notice of your own, or changes to one. sealed: roll a catch for it. */
export function writeNotice(id, fields, sealed) {
  let n = noticeById(id);
  if (n && fields.where !== n.where) n.place = ''; // written by hand: goes by its name from now on
  if (n) Object.assign(n, fields);
  else {
    n = { id: uid(), link: '', catch: sealed ? rollCatch() : '', ...fields };
    data().board.unshift(n);
  }
  store();
  return n;
}
export function dropNotice(id) { data().board = data().board.filter((n) => n.id !== id); store(); }

// ---------------------------------------------------------------
// Taking a job and playing it
// ---------------------------------------------------------------
export const threadsFull = () => { ensureMythicLists(); return getList('mythic-threads').items.length >= LIST_MAX; };
export const charactersFull = () => { ensureMythicLists(); return getList('mythic-characters').items.length >= LIST_MAX; };
export const onCharacters = (npcId) => inMythic(npcId);

function addThread(j) {
  if (threadsFull()) return;
  addListItem('mythic-threads', j.title);
  j.thread = getList('mythic-threads').items.at(-1).id;
}

/** thread, card, character: what else to do with it (card = make one for a new client). */
export function take(id, { thread = true, card = true, character = true } = {}) {
  const n = noticeById(id);
  if (!n) return null;
  let client = clientOf(n);
  if (!client.npc && card) client = asClient(addNpc({ ...newNpc(client.name), role: client.role }));
  const j = { ...n, client, taken: Date.now(), thread: '', parts: PARTS.map((kind) => ({ kind, prompt: '', words: [], entry: '', state: '' })), opened: false, notes: '', done: 0, outcome: '', loose: '' };
  data().board = data().board.filter((x) => x.id !== id);
  data().list.push(j);
  const end = looseById(j.link);
  if (end) end.next = j.id;
  if (thread) addThread(j);
  if (character && client.npc && !onCharacters(client.npc) && !charactersFull()) addToMythic(client.npc);
  const about = [`Posted by ${client.name}${client.role ? `, ${client.role}` : ''}`, j.why, j.where, j.offer && `Offers: ${j.offer}`].filter(Boolean).join('\n');
  addLog('job', `Took a job: ${j.title}`, about, about);
  startPart(j, j.parts[0]);
  return j;
}

/** Column of Job Prompts for a part, or the first one if you renamed it. */
const prompt = (kind) => roll('job-prompts', kind);
const partTitle = (p) => `${p.kind}: ${p.prompt}`;

function startPart(j, p) {
  const opens = p.kind !== PARTS[0] && !j.opened && j.catch;
  if (p.kind !== PARTS[0]) j.opened = true;
  Object.assign(p, { state: 'now', prompt: prompt(p.kind) });
  const story = opens ? `The catch: ${j.catch}` : '';
  p.entry = addLog('job', partTitle(p), [`Job: ${j.title}`, story].filter(Boolean).join('\n'), story).id;
  store();
}
export const nowPart = (j) => j.parts.find((p) => p.state === 'now') || null;
export const nextPart = (j) => j.parts.find((p) => !p.state) || null;

/** This part is over, on to the next one. */
export function goOn(j) {
  const now = nowPart(j), next = nextPart(j);
  if (!next) return;
  if (now) now.state = 'done';
  startPart(j, next);
}
/** Another prompt for the part you are in. Its line in the log changes with it, unless you changed that line. */
export function reprompt(j) {
  const p = nowPart(j);
  if (!p) return;
  const was = partTitle(p);
  for (let i = 0, old = p.prompt; i < 8 && p.prompt === old; i++) p.prompt = prompt(p.kind);
  const e = state.log.find((x) => x.id === p.entry);
  if (e && e.title === was && !e.sent) updateEntry(e.id, { title: partTitle(p) });
  store();
}
export const hasWords = () => meaningOptions().length > 0;
/** A word pair from your Mythic meaning tables, when the prompt isn't enough. */
export function wordPair(j) {
  const p = nowPart(j), mn = rollMeaning();
  if (!p || !mn) return;
  const words = mn.words.map((w) => w.text).join(' + ');
  p.words.push(words);
  addLog('mythic', `Meaning (${mn.option}): ${words}`);
  store();
}
export function openCatch(j) { j.opened = true; store(); }

/** One more part: before the heart of it, or at the end once you are there. */
export function addPart(j, kind) {
  const i = j.parts.findIndex((p) => p.kind === PARTS[2] && !p.state);
  j.parts.splice(i < 0 ? j.parts.length : i, 0, { kind, prompt: '', words: [], entry: '', state: '' });
  store();
}
export function dropPart(j, i) { if (!j.parts[i]?.state) j.parts.splice(i, 1); store(); }
export function setNotes(j, text) { j.notes = text; save('jobs'); }

// ---------------------------------------------------------------
// Finishing, and loose ends
// ---------------------------------------------------------------
/** Three things the job could leave open, each of another kind: [{ kind, text }]. */
export function suggestEnds(j) {
  const faction = state.factions.length ? pick(state.factions).name : '';
  const kinds = columns('job-loose').filter((k) => k !== 'Faction' || faction);
  const names = { client: clientOf(j).name, place: j.where, faction };
  const out = [];
  while (out.length < 3 && kinds.length) {
    const [kind] = kinds.splice(rollDie(kinds.length) - 1, 1);
    // Without a place there is nothing to put between the brackets.
    out.push({ kind, faction, text: fill(roll('job-loose', kind), names).replace(/ \(\{place\}\)/, '') });
  }
  return out;
}

/** end: { kind, text, faction } or null · closeThread: take it off Mythic's Threads list. */
export function finish(j, outcome, end = null, closeThread = true) {
  const now = nowPart(j);
  if (now) now.state = 'done';
  Object.assign(j, { done: Date.now(), outcome, opened: true });
  if (end?.text.trim()) {
    const l = { id: uid(), text: end.text.trim(), kind: end.kind || 'Anything', job: j.id, client: clientOf(j), where: j.where, place: j.place || '', faction: end.faction || '', next: '' };
    data().loose.push(l);
    j.loose = l.id;
  }
  if (closeThread && j.thread) { removeListItem('mythic-threads', j.thread); j.thread = ''; }
  const story = j.loose ? `Loose end: ${looseById(j.loose).text}` : '';
  offerArc(j);
  addLog('job', `Job ${outcome.toLowerCase()}: ${j.title}`, story, story);
  store();
}

/** Not over after all. Its loose end goes, unless it already led to a job. */
export function reopen(j) {
  if (j.loose && !looseById(j.loose)?.next) letGo(j.loose);
  Object.assign(j, { done: 0, outcome: '' });
  const last = j.parts.findLast((p) => p.state === 'done');
  if (last) last.state = 'now';
  addLog('job', `Back to the job: ${j.title}`, '', '');
  store();
}

/** Forget a loose end. A notice that came from it stays, as an ordinary one. */
export function letGo(id) {
  const d = data();
  d.loose = d.loose.filter((l) => l.id !== id);
  for (const n of [...d.board, ...d.list]) { if (n.link === id) n.link = ''; if (n.loose === id) n.loose = ''; }
  store();
}

/** Remove a job from the list. What it led to stays, and so does the log. */
export function removeJob(j) {
  const end = looseById(j.link);
  if (end) end.next = ''; // open again, so it can come back
  if (j.thread) removeListItem('mythic-threads', j.thread);
  data().list = data().list.filter((x) => x !== j);
  store();
}

/** The jobs before and after this one: { from, to } (either can be null). */
export const chain = (j) => ({ from: jobById(looseById(j.link)?.job), to: jobById(looseById(j.loose)?.next) });

// ---------------------------------------------------------------
// Someone behind it all
// ---------------------------------------------------------------
const arcs = () => (data().arcs ??= []);
/** This job and every job linked to it, oldest first. */
export function chainOf(j) {
  const out = [j];
  for (let x = chain(j).from; x && !out.includes(x); x = chain(x).from) out.unshift(x);
  for (let x = chain(j).to; x && !out.includes(x); x = chain(x).to) out.push(x);
  return out;
}
export const arcOf = (j) => { const ids = chainOf(j).map((x) => x.id); return arcs().find((a) => a.jobs.some((id) => ids.includes(id))) || null; };
const cardOf = (who) => (who.type === 'npc' ? getNpc(who.id) : state.factions.find((f) => f.id === who.id));
/** Today's name, or the last one we knew when the card is gone. */
export const nameBehind = (a) => cardOf(a.who)?.name || a.who.name;
export const jobsBehind = (a) => a.jobs.map(jobById).filter(Boolean);
/** Offers you haven't answered. */
export const openArcs = () => arcs().filter((a) => !a.say && jobsBehind(a).length > 1);

/** An NPC or faction you already have. Whoever dislikes you is twice as likely. */
function suspect(not = '') {
  const all = [...state.npcs.filter((n) => !n.archived && !n.party).map((x) => ['npc', x]), ...state.factions.map((x) => ['faction', x])]
    .flatMap(([type, x]) => Array(x.attitude < 0 ? 2 : 1).fill({ type, id: x.id, name: x.name }));
  const others = all.filter((x) => x.id !== not);
  return others.length ? pick(others) : all[0] || null;
}
/** Two linked jobs are done: suggest someone behind them, once. */
function offerArc(j) {
  const jobs = chainOf(j).filter((x) => x.done).map((x) => x.id);
  const who = jobs.length > 1 && !arcOf(j) && suspect();
  if (who) arcs().push({ id: uid(), jobs, who, say: '' });
}
export const arcById = (id) => arcs().find((a) => a.id === id) || null;
export function rerollArc(a) { a.who = suspect(a.who.id) || a.who; store(); }
export function answerArc(a, say) {
  a.say = say;
  if (say === 'yes') addLog('job', `Behind it all: ${nameBehind(a)}`, jobsBehind(a).map((j) => j.title).join('\n'));
  store();
}
function mastermind(end) {
  const j = jobById(end.job), a = j && arcOf(j);
  return a?.say === 'yes' ? nameBehind(a) : '';
}
