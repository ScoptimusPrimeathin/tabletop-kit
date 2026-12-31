// =============================================================
// app.js — starts the app and wires the screens together
// -------------------------------------------------------------
// Layout:
//   phone  → one screen at a time, five groups in the bottom bar
//   (⚙ and 🔍 are in the top bar on both)
//   iPad   → sidebar tabs, the screen in the middle, and the log
//            on the right (wide screens only). The Play tab is the
//            log over the full width.
//
// Taps: instead of attaching a listener to every button, we put
// ONE listener on the page and look for the nearest element with
// data-act="…". That's called "event delegation", and it keeps
// working after the screen re-draws.
// =============================================================

import { state, ui, load, subscribe, emit, save, flush, onSaveTrouble, activeCampaign } from './state.js';
import { themeById } from './themes.js';
import { openCampaigns } from './views/campaigns.js';
import * as dice from './views/dice.js';
import * as cards from './views/cards.js';
import * as tables from './views/tables.js';
import * as mythic from './views/mythic.js';
import * as jobsView from './views/jobs.js';
import * as track from './views/track.js';
import * as npcsView from './views/npcs.js';
import * as placesView from './views/places.js';
import * as foesView from './views/foes.js';
import * as apoView from './views/apothecaria.js';
import * as swView from './views/swordworld.js';
import * as logView from './views/log.js';
import * as settings from './views/settings.js';
import { importPack } from './tables.js';
import { installGeneralTables } from './general.js';
import { upgradeLibrary } from './apothecaria.js';
import { EXAMPLES_PACK } from './data/examples.js';
import { openSearch } from './views/search.js';
import { closeSheet, esc, toast } from './ui.js';

// Tabs and their icons. The log is 'Play' on screen.
const TABS = [
  { id: 'log', icon: '📖', view: logView },
  { id: 'chars', icon: '🧙', view: swView.charsTab }, // your characters, for a game with sheets in the app
  { id: 'jobs', icon: '📌', view: jobsView }, // when the campaign uses the job board
  { id: 'fight', icon: '🛡️', view: swView.fightTab }, // the fight screen of the campaign's game, when it has one
  { id: 'foes', icon: '👹', view: foesView }, // enemies without a game's rules, when switched on
  { id: 'dice', icon: '🎲', view: dice },
  { id: 'cards', icon: '🔮', view: cards },
  { id: 'tables', icon: '📜', view: tables },
  { id: 'mythic', icon: '🌀', view: mythic },
  { id: 'npcs', icon: '👥', view: npcsView },
  { id: 'places', icon: '📍', view: placesView }, // when the campaign uses place cards
  // Game tabs only appear when the campaign's Game matches (see view.visible).
  { id: 'apothecaria', icon: '🌿', view: apoView },
  { id: 'swordworld', icon: '⚔️', view: swView },
  { id: 'track', icon: '📊', view: track },
  { id: 'settings', icon: '⚙︎', view: settings },
];
/**
 * Groups (v0.8.28). A phone shows one button per group, and the tabs of a
 * group with more than one above the screen. The iPad's sidebar has room
 * for every tab, under the group's name. Characters (v0.8.72) is its own
 * button on a phone, and comes right after Play in the sidebar.
 */
const GROUPS = [
  { name: 'Play', icon: '📖', tabs: ['log', 'jobs', 'fight', 'foes'] },
  { name: 'Characters', icon: '🧙', tabs: ['chars'] },
  { name: 'People', icon: '👥', tabs: ['npcs', 'places'] },
  { name: 'Game', tabs: ['apothecaria', 'swordworld'] },
  { name: 'Tools', icon: '🧰', tabs: ['dice', 'cards', 'tables', 'mythic', 'track'] },
];
const SIDEBAR = [{ name: 'Play', tabs: ['log', 'chars', 'jobs', 'fight', 'foes'] }, ...GROUPS.slice(2)];
const lastIn = {}; // the tab you used last in each group
const tabById = (id) => TABS.find((t) => t.id === id);
/** Tabs for the current campaign (game tabs hide unless they apply). */
const shownTabs = () => TABS.filter((t) => !t.view.visible || t.view.visible());

const wide = window.matchMedia('(min-width: 900px)');

// ---------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------
function render() {
  // Sword World has three tabs: Characters, Fight and Sword World. ui.swTab says which screen you are on.
  if (swView.HOMES.includes(ui.tab)) ui.tab = swView.homeOf(ui.swTab);
  // Switched off the game of this tab? Go to Play.
  if (!shownTabs().some((t) => t.id === ui.tab)) ui.tab = 'log';
  const tab = tabById(ui.tab);

  applyTheme();
  document.getElementById('title').textContent = tab.view.title;
  const camp = activeCampaign();
  document.getElementById('campaign-btn').textContent = `${camp ? camp.name : 'Campaign'} ▾`;

  // Keep the scroll position and focused input across re-draws.
  const main = document.getElementById('main');
  const scroll = main.scrollTop;
  const active = document.activeElement;
  const focused = active?.dataset?.draft;
  const caret = active?.selectionStart;

  const side = document.getElementById('side-log');
  const panel = wide.matches && ui.tab !== 'log'; // the log beside another tab
  const logBefore = logPlace(panel ? side : main);
  const lists = [...main.querySelectorAll('[data-keep]')].map((x) => [x.dataset.keep, x.scrollTop]); // lists that scroll by themselves
  main.innerHTML = draw(tab.view);
  main.scrollTop = scroll;
  for (const [key, top] of lists) { const list = [...main.querySelectorAll('[data-keep]')].find((x) => x.dataset.keep === key); if (list) list.scrollTop = top; }
  main.classList.toggle('log-main', ui.tab === 'log');

  document.getElementById('app').classList.toggle('full', !panel);
  if (panel) {
    side.innerHTML = draw(logView);
    placeLog(side, logBefore);
  } else {
    side.innerHTML = '';
    placeLog(main, logBefore);
  }

  drawNav();

  if (focused) {
    const el = document.querySelector(`[data-draft="${focused}"]`);
    if (el) {
      el.focus();
      const v = el.value; el.value = ''; el.value = v; // caret to end
      if (caret != null && caret < v.length) el.setSelectionRange(caret, caret); // or where it was
    }
  }
}

/** A screen's HTML. A mistake in one screen must not lock you out of the others, or of your backup. */
function draw(view) {
  try { return view.render(); } catch (e) {
    console.error(e);
    return `<section class="card notice"><h3>This screen can't be shown</h3>
      <p class="small">Your data is still on this device. The other screens work, and you can export a backup.</p>
      <p class="muted small">${esc(view.title)}: ${esc(e.message)}</p>
      <button data-tab="settings">Open Settings</button></section>`;
  }
}

function drawNav() {
  const button = (t, on, icon, label) => `<button class="${on ? 'on' : ''}" data-tab="${t.id}" ${on ? 'aria-current="page"' : ''}>
      <span class="ico">${icon}</span><span class="lbl">${label}</span></button>`;
  const shown = shownTabs();
  const groups = (wide.matches ? SIDEBAR : GROUPS).map((g) => ({ ...g, tabs: g.tabs.map((id) => shown.find((t) => t.id === id)).filter(Boolean) })).filter((g) => g.tabs.length);
  const now = groups.find((g) => g.tabs.some((t) => t.id === ui.tab));
  if (now) lastIn[now.name] = ui.tab;
  const full = (list) => list.map((t) => button(t, t.id === ui.tab, t.icon, t.view.title)).join('');
  document.getElementById('nav').innerHTML = wide.matches
    ? groups.map((g) => (g.tabs.length > 1 ? `<span class="nav-group">${g.name}</span>` : '') + full(g.tabs)).join('')
    : groups.map((g) => { const t = g.tabs.find((x) => x.id === lastIn[g.name]) || g.tabs[0]; return button(t, g === now, g.icon || t.icon, g.name); }).join('');
  document.getElementById('settings-btn').classList.toggle('on', ui.tab === 'settings');
  document.getElementById('subnav').innerHTML = !wide.matches && now?.tabs.length > 1 ? full(now.tabs) : '';
}

/** Where the log on screen is scrolled to, and how many entries it shows. */
function logPlace(container) {
  const list = container.querySelector('.log-entries');
  return list && { key: list.dataset.key, top: list.scrollTop, count: list.querySelectorAll('.log-entry').length };
}
/** Show the newest entry, or stay in the same place when nothing was added. */
function placeLog(container, before) {
  const list = container.querySelector('.log-entries');
  if (!list) return;
  if (before && before.key !== list.dataset.key) { // another session, or the list of them
    list.scrollTop = list.dataset.key === 'now' ? list.scrollHeight : 0;
    return;
  }
  const added = !before || list.querySelectorAll('.log-entry').length > before.count;
  list.scrollTop = added ? list.scrollHeight : before.top;
}

function applyTheme() {
  const t = state.settings.theme;
  const now = themeById(t) || themeById(matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  Object.assign(document.documentElement.dataset, { theme: now.id, mode: now.light ? 'light' : 'dark' });
}

// Redraw at most once per animation frame, however many emits.
let queued = false;
subscribe(() => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; render(); });
});

// ---------------------------------------------------------------
// Events
// ---------------------------------------------------------------
/** Which view owns this element? (side log vs main screen) */
function viewFor(el) {
  if (el.closest('#side-log')) return logView;
  return tabById(ui.tab).view;
}

document.addEventListener('click', (e) => {
  // Tab bar
  const tabBtn = e.target.closest('[data-tab]');
  if (tabBtn) {
    ui.tab = tabBtn.dataset.tab;
    if (swView.HOMES.includes(ui.tab)) ui.swTab = swView.enter(ui.tab);
    closeSheet();
    document.getElementById('main').scrollTop = 0;
    emit();
    return;
  }
  if (e.target.closest('#settings-btn')) { ui.tab = 'settings'; settings.openPage(''); return; }
  if (e.target.closest('#search-btn')) { openSearch(); return; }
  if (e.target.closest('#campaign-btn')) { openCampaigns(); return; }

  // data-act buttons (checkboxes are handled on "change" below)
  const el = e.target.closest('[data-act]');
  if (!el || el.matches('input[type=checkbox]') || el.closest('.sheet')) return;
  const fn = viewFor(el).actions[el.dataset.act];
  if (fn) fn(el, e);
});

// Typing: keep drafts so re-draws don't wipe what you typed.
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.draft) ui.drafts[el.dataset.draft] = el.value;
  if (el.dataset.edit && ui.drafts.editing) ui.drafts.editing[el.dataset.edit] = el.value;
  if (el.hasAttribute('data-live')) emit(); // search boxes that filter as you type
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.closest('.sheet')) return;
  if (el.dataset.draft) ui.drafts[el.dataset.draft] = el.value;
  if (el.dataset.edit && ui.drafts.editing) ui.drafts.editing[el.dataset.edit] = el.value;
  if (el.dataset.setting) settings.onSetting(el.dataset.setting, el.value);
  if (el.matches('input[type=checkbox][data-act]')) viewFor(el).actions[el.dataset.act]?.(el, e);
  viewFor(el).onChange?.(el, e); // views can react to their own fields
  if (el.hasAttribute('data-rerender') || el.hasAttribute('data-rerender-blur')) emit();
});

// Remember which folding parts are open (see fold in ui.js).
document.addEventListener('toggle', (e) => {
  const key = e.target.dataset?.fold;
  if (key) (ui.folds ??= {})[key] = e.target.open;
}, true);

// Enter key in a text box triggers its data-enter action.
document.addEventListener('keydown', (e) => {
  const el = e.target;
  if (e.key !== 'Enter' || !el.dataset.enter || el.tagName === 'TEXTAREA') return;
  e.preventDefault();
  ui.drafts[el.dataset.draft] = el.value;
  viewFor(el).actions[el.dataset.enter]?.(el, e);
});

wide.addEventListener('change', render);
matchMedia('(prefers-color-scheme: light)').addEventListener('change', render);

// ---------------------------------------------------------------
// Start-up
// ---------------------------------------------------------------
/** Tell you as soon as something isn't saved, not when it's gone. */
onSaveTrouble((bad) => {
  document.getElementById('save-trouble')?.remove();
  if (!bad) { toast('Saving works again'); return; }
  const el = document.createElement('div');
  el.id = 'save-trouble';
  el.setAttribute('role', 'alert');
  el.innerHTML = '<span><b>Your last changes are not saved.</b> Keep the app open and export a backup. The device may be full.</span> <button data-do="again">Try again</button> <button data-do="backup">⇪ Backup</button>';
  el.addEventListener('click', (e) => {
    const what = e.target.dataset.do;
    if (what === 'again') flush().then((ok) => { if (!ok) toast('Still not saved'); });
    if (what === 'backup') settings.backupNow().catch((err) => toast(err.message));
  });
  document.getElementById('top').after(el);
});

async function start() {
  try { await load(); } catch (e) {
    // Never start with empty data: that would be saved over the real one.
    console.error(e);
    document.getElementById('main').innerHTML = `<section class="card notice"><h3>Your data can't be opened right now</h3>
      <p class="small">Nothing is lost by this. Close the app completely and open it again.</p>
      <p class="muted small">${esc(e.message || e)}</p><button id="open-again">Try again</button></section>`;
    document.getElementById('open-again').addEventListener('click', () => location.reload());
    return;
  }
  upgradeLibrary(); // fix up Apothecaria data saved by older versions
  // First launch: add the example tables + open a session.
  if (!state.tables.length && !state.log.length) {
    importPack(EXAMPLES_PACK);
    state.log.push({ id: 'welcome', ts: Date.now(), kind: 'session', title: `Session — ${new Date().toLocaleDateString()}`, sent: true });
    save('log');
  }
  installGeneralTables(); // after the first-launch check, which looks for an empty Tables tab
  settings.checkPersistence();
  render();

  // Register the service worker (offline support). It needs https
  // or localhost; elsewhere it fails quietly and the app still runs.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

start();
