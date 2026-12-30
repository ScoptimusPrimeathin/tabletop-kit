// =============================================================
// views/search.js — the 🔍 in the top bar: search everything (v0.8.48)
// -------------------------------------------------------------
// A panel over the screen you're on, so closing it leaves you where you
// were. Tapping a result goes there. What can be found, and what stays
// hidden, is in ../search.js.
//
// Nothing is saved. What you searched for last is remembered until the
// app closes, so you can go back to the results.
// =============================================================

import { state, ui, save, emit, activeCampaign, readCampaign, visiting, switchCampaign } from '../state.js';
import * as S from '../search.js';
import * as SW from '../swordworld.js';
import { getTable } from '../tables.js';
import { esc, sheet, closeSheet, askConfirm, toast } from '../ui.js';
import { openAt } from './recall.js';
import { openPlace } from './places.js';
import { openLook } from './looks.js';
import { openCampaigns } from './campaigns.js';
import { openFolder } from './tables.js';
import { openRow, openPage } from './swlibrary.js';
import { actions as mythicActions } from './mythic.js';
import { actions as monsterActions } from './swmonsters.js';
import { actions as bagActions } from './swbag.js';

const FEW = 5;    // results of each group while you look at everything
const MOST = 100; // results of one group
const last = { q: '', group: '', all: false };

export function openSearch() {
  const several = state.campaigns.list.length > 1;
  const el = sheet('Search', `
    <input type="search" id="find-q" value="${esc(last.q)}" placeholder="A name, a place, a rule…" aria-label="Search everything" autocomplete="off" autocorrect="off" enterkeyhint="search">
    <div class="chip-row find-groups"></div>
    ${several ? `<label class="toggle"><input type="checkbox" id="find-all" ${last.all ? 'checked' : ''}> All campaigns</label>` : ''}
    <div class="find-list" aria-live="polite"></div>`);
  el.classList.add('find-sheet');
  el.parentElement.classList.add('find-wrap');
  const input = el.querySelector('#find-q'), chips = el.querySelector('.find-groups'), list = el.querySelector('.find-list');
  let mine = null, others = null; // made when you first type

  /** The rows to look through. Those of other campaigns have their campaign's id. */
  function rows() {
    mine ??= S.collect();
    if (!last.all || !several) return mine;
    if (!others) { others = []; loadOthers().then((r) => { others = r; if (el.isConnected) draw(); }); }
    return [...mine, ...others];
  }

  function draw() {
    const words = S.wordsOf(last.q);
    const found = words.length ? S.find(rows(), last.q, last.group) : null;
    chips.innerHTML = [['', 'Everything'], ...S.GROUPS].map(([id, label]) => {
      const n = found && id ? found[id].length : 0;
      return `<button class="chip ${id === last.group ? 'primary' : ''}" data-group="${id}" aria-pressed="${id === last.group}">${label}${n ? ` <span class="small">${n}</span>` : ''}</button>`;
    }).join('');
    const groups = S.GROUPS.filter(([id]) => (!last.group || id === last.group) && found?.[id].length);
    const most = last.group ? MOST : FEW;
    shownRows = [];
    list.innerHTML = !found ? '<p class="muted small">Looks through your journal, people, places, characters, quests, lists, rules and tables.</p>'
      : `${groups.map(([id, label]) => `${last.group ? '' : `<h3>${label}</h3>`}${found[id].slice(0, most).map((r) => row(r, words)).join('')}
        ${found[id].length <= most ? '' : last.group ? `<p class="muted small">Showing ${most} of ${found[id].length}. Add a word to narrow it down.</p>`
    : `<button class="wide" data-group="${id}">All ${found[id].length} in ${label}</button>`}`).join('') || '<p class="muted">Nothing found.</p>'}
      ${last.group ? '' : '<button class="wide" data-group="tables">Search inside the tables too</button>'}`;
  }
  let shownRows = [];
  function row(r, words) {
    const why = S.snippet(r, words, last.group === 'tables');
    const camp = r.camp && state.campaigns.list.find((c) => c.id === r.camp);
    return `<button class="mon-row find-row ${r.group === 'journal' ? 'find-line' : ''}" data-i="${shownRows.push(r) - 1}"><span aria-hidden="true">${esc(r.icon)}</span><span class="grow"><b>${bright(short(r.name, words), words)}</b>
      ${r.sub || camp ? `<span class="muted small">${camp ? `<span class="tag">${esc(camp.name)}</span> ` : ''}${bright(r.sub, words)}</span>` : ''}${why ? `<span class="small">${bright(why, words)}</span>` : ''}</span></button>`;
  }

  input.addEventListener('input', () => { last.q = input.value; list.scrollTop = 0; draw(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); }); // puts the keyboard away
  list.addEventListener('touchmove', () => input.blur(), { passive: true });
  el.querySelector('#find-all')?.addEventListener('change', (e) => { last.all = e.target.checked; draw(); });
  el.addEventListener('click', (e) => {
    const g = e.target.closest('[data-group]');
    if (g) { last.group = g.dataset.group; list.scrollTop = 0; draw(); chips.querySelector('.primary')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return; }
    const r = shownRows[e.target.closest('[data-i]')?.dataset.i];
    if (r) go(r);
  });
  draw();
  input.focus();
  input.select();
}

/** What the other campaigns have of their own, archived ones too. */
async function loadOthers() {
  const out = [];
  for (const c of state.campaigns.list.filter((x) => x.id !== state.campaigns.active)) {
    const data = await readCampaign(c.id);
    if (data) out.push(...visiting(c.id, data, () => S.collect({ shared: false })).map((r) => ({ ...r, camp: c.id })));
  }
  return out;
}

/** Text with the words you typed marked. */
function bright(text, words) {
  let out = '', at = 0;
  for (const [from, to] of S.marks(text, words)) { out += `${esc(text.slice(at, from))}<mark>${esc(text.slice(from, to))}</mark>`; at = to; }
  return out + esc(text.slice(at));
}
/** A long line of the journal, cut around the word. */
const short = (name, words) => (name.length <= 200 ? name : S.snippet({ name: '', sub: '', text: name }, words) || `${name.slice(0, 160)}…`);

// ---------------------------------------------------------------
// Going there
// ---------------------------------------------------------------
async function go(r) {
  if (r.camp && r.camp !== state.campaigns.active) {
    const c = state.campaigns.list.find((x) => x.id === r.camp);
    if (!(await askConfirm(`This is in ${c.name}. Switch from ${activeCampaign().name} to that campaign?${c.archived ? ' It also comes out of the archive.' : ''}`, 'Switch'))) { openSearch(); return; }
    try { await switchCampaign(c.id); } catch (e) { toast(e.message); return; }
  }
  closeSheet();
  const [where, ...ids] = r.to;
  GO[where](...ids);
}

/** Show a tab from the top. */
function show(tab) {
  ui.tab = tab;
  document.getElementById('main').scrollTop = 0;
  emit();
}
/** Once the screen is drawn, bring one thing into view and light it up. */
function light(selector, box) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector(`#main ${selector}`)?.closest(box);
    el?.scrollIntoView({ block: 'center' });
    el?.classList.add('found');
  }));
}
const has = (name, id) => `[data-${name}="${CSS.escape(id)}"]`;
const el = (dataset) => ({ dataset }); // what an action expects to be tapped
const openFold = (key) => { (ui.folds ??= {})[key] = true; };
function sword(tab) { ui.swTab = tab; ui.swbEdit = false; show('swordworld'); }
function npcs(changes) { Object.assign(ui.drafts, { npcTalk: false, npcOpen: null, ...changes }); ui.results.npcs = null; show('npcs'); }
function mythic(sub) { ui.drafts.mythicSub = sub; show('mythic'); }
function apo(tab, id) {
  Object.assign(ui.drafts, { apoMode: 'library', apoTab: tab, apoOpen: id, apoSearch: '', apoNeedStars: false });
  show('apothecaria');
  light(`.apo-item ${has('id', id)}`, '.apo-item');
}

const GO = {
  line: (id) => openAt(id),
  npc: (id) => npcs({ npcOpen: id }),
  faction: (id) => npcs({ npcSub: 'factions', factionOpen: id }),
  place: (id) => openPlace(id),
  cast: (id) => openLook({ who: `cast:${id}` }),
  pc: (id) => { SW.play().active = id; save('swPlay'); ui.results.swordworld = null; sword('sheet'); },
  gear: (place, id, many) => { ui.bagView = 'all'; sword('bag'); bagActions.bagItem(el({ place, id, many })); },
  campaign: () => openCampaigns({ details: true }),
  job: (id) => { ui.drafts.jobOpen = id; show('jobs'); },
  notice: (id) => { ui.drafts.jobOpen = ''; openFold(`job:${id}`); show('jobs'); light(has('fold', `job:${id}`), 'details'); },
  loose: () => { ui.drafts.jobOpen = ''; openFold('jobs:ends'); show('jobs'); light(has('fold', 'jobs:ends'), 'details'); },
  quest: () => { ui.questTab = 'quests'; sword('quest'); },
  travel: () => { ui.questTab = 'line'; sword('quest'); },
  thread: (id) => { mythic('lists'); light(has('item', id), 'li'); },
  track: (id) => { mythicActions.openTrack(el({ id })); show('mythic'); },
  keyed: (id) => { mythic('keyed'); light(`[data-act=rmKeyed]${has('id', id)}`, '.card'); },
  counter: (id) => { show('track'); light(`[data-act=bump]${has('id', id)}`, '.counter'); },
  list: (id) => { show('track'); light(`[data-act=pickList]${has('id', id)}`, '.card'); },
  item: (id) => { show('track'); light(has('item', id), 'li'); },
  page: (type, id) => { sword('library'); openPage(type, id); },
  rule: (sec, id) => { sword('library'); openRow(sec, id); },
  monster: (id) => { sword('monsters'); monsterActions.openMonster(el({ id })); },
  ailment: (id) => apo('ailments', id),
  reagent: (id) => apo('reagents', id),
  table: (id) => {
    if (ui.drafts.editing) { show('tables'); toast('Save or cancel the table you are editing first'); return; }
    openFolder(getTable(id)?.folder || '');
    ui.drafts.tableSearch = '';
    show('tables');
    light(`[data-act=roll]${has('id', id)}`, '.table-row');
  },
};
