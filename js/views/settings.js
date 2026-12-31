// =============================================================
// views/settings.js — a menu of pages: features, games, journal,
// appearance, backups
// =============================================================

import { THEMES } from '../themes.js';
import { state, ui, save, emit, activeCampaign, exportBackup, importBackup } from '../state.js';
import { obsidianURI } from '../log.js';
import { obsidianOn } from '../obsidian.js';
import { esc, toast, date, isoDay, saveJSON, openJSON, askConfirm } from '../ui.js';
import { openLooks } from './looks.js';
import { requestPersistence } from '../store.js';
import { GAMES, gameOn } from '../games.js';
import { bookCard, any as anyBooks, count as booksCount } from './swbooks.js';
import { book as builderBook } from '../swbuilder.js';
import { wanted as jobExtras } from '../jobsw.js';
import { bookCard as expansionCard } from './apobooks.js';
import { bagSwitch } from './swbag.js';
import { setOn } from '../swbag.js';
import { tacticsSwitch } from './swtactics.js';
import { arenaSwitch } from './swarena.js';
import { disgraceSwitch } from './swdisgrace.js';
import { setOn as setDisgrace } from '../swdisgrace.js';
import { setOn as setArena } from '../swarena.js';
import { rareSwitch, actions as rareActions } from './swrare.js';
import { setOn as setFellows, on as fellowsOn } from '../swfellow.js';
import { setOn as setTactics, on as tacticsOn } from '../swtactics.js';
import { on as rareOn } from '../swrare.js';
import { setBook } from '../swbooks.js';
import { setBook as setExpansion } from '../apobooks.js';
import { installGeneralTables } from '../general.js';
import * as Jobs from '../jobs.js';
import * as Places from '../places.js';
import * as PlacesSw from '../placesw.js';
import * as Foes from '../foes.js';
import * as Tune from './tune.js';
import { powersCard, actions as dataActions } from './swdata.js';

export const title = 'Settings';

// The version is written in one place only: VERSION in sw.js. The
// installed copy of the app is stored under that name, so ask for it.
let version = '';
async function readVersion() {
  const names = globalThis.caches ? await caches.keys().catch(() => []) : [];
  const newest = names.filter((n) => n.startsWith('tk-v')).map((n) => n.slice(4))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1) || '';
  if (newest !== version) { version = newest; emit(); }
}

// ---------------------------------------------------------------
// Pages (v0.8.59). The first one is a short menu; ui.settingsPage is
// the page you are on. back = where its back button goes.
// ---------------------------------------------------------------
const campaignName = () => esc(activeCampaign()?.name || 'this campaign');
const gameById = (id) => GAMES.find((g) => g.id === id);
const PAGES = {
  '': { title: 'Settings' },
  features: { title: 'Features', here: true, draw: features },
  swordworld: { title: 'Sword World 2.5', draw: swordWorld },
  swbooks: { title: 'Sword World books', here: true, back: 'swordworld', draw: bookCard, shown: anyBooks },
  apothecaria: { title: 'Apothecaria', draw: apothecaria },
  journal: { title: 'Journal', draw: journal },
  look: { title: 'Appearance', draw: appearance },
  backup: { title: 'Backup', draw: backupPage },
};
/** The page you are on, or the menu when that page has nothing to show any more. */
function here() {
  const p = PAGES[ui.settingsPage];
  return !p || (p.shown && !p.shown()) ? '' : ui.settingsPage || '';
}
export function openPage(id) { ui.settingsPage = id; document.getElementById('main').scrollTop = 0; emit(); }

/** A line of the menu: what it is, how it stands now. */
const line = (id, icon, name, now) => `<button class="mon-row set-row" data-act="setPage" data-id="${id}"><span class="set-icon" aria-hidden="true">${icon}</span>
  <span class="grow"><b>${name}</b><br><span class="muted small">${now}</span></span><span class="muted" aria-hidden="true">›</span></button>`;
const toggle = (act, on, name, text, data = '') => `<label class="toggle"><input type="checkbox" data-act="${act}" ${data} ${on ? 'checked' : ''}>
  <span><b>${name}</b><br><span class="muted small">${text}</span></span></label>`;
const only = () => `<p class="muted small set-scope">Only for <b>${campaignName()}</b></p>`;
const everywhere = '<p class="muted small set-scope">For all campaigns</p>';

export function render() {
  readVersion();
  const id = here(), page = PAGES[id];
  if (!id) return menu();
  return `<div class="set-head"><button class="chip" data-act="setPage" data-id="${page.back || ''}">‹ ${PAGES[page.back || ''].title}</button><h2>${page.title}</h2></div>
    ${page.here ? only() : ''}${page.draw()}`;
}

function menu() {
  const using = [Jobs.on() && 'Job board', Places.on() && 'Places', Foes.on('moods') && 'Enemy personalities', Foes.on('rare') && 'Rare monsters'].filter(Boolean).join(', ');
  const theme = THEMES.find((t) => t.id === state.settings.theme)?.name || 'Follows the device';
  return `
  <section class="card">
    ${line('features', '🧩', 'Features', `${using || 'All off'} in ${campaignName()}`)}
  </section>
  <section class="card">
    <h3>Games</h3>
    ${GAMES.map((g) => line(g.id, g.icon, esc(g.name), gameOn(g.id) ? 'On' : 'Off')).join('')}
  </section>
  <section class="card">
    ${line('journal', '📖', 'Journal', `Colors and emojis · Obsidian ${obsidianOn() ? 'on' : 'off'}`)}
    ${line('look', '🎨', 'Appearance', esc(theme))}
  </section>
  <section class="card">
    <h3>Backup</h3>
    <p class="small"><b>Last backup: ${esc(lastBackupText())}</b></p>
    <button class="wide" data-act="exportBackup">⇪ Export backup</button>
    ${line('backup', '🗄️', 'Restore and more', 'Bring a backup back, and how backups work')}
  </section>
  <p class="muted small center">Tabletop Kit${version ? ` v${version}` : ''} · works offline · ${state.campaigns.list.length} campaign${state.campaigns.list.length === 1 ? "" : "s"} · ${state.tables.length} tables</p>`;
}

/** What works in any game. A game's own additions are on that game's page. */
function features() {
  const sw = gameOn('swordworld');
  const where = sw ? 'For Sword World fights, once it is on there too.' : 'You see it on the general enemy screen below.';
  /** On here, but off for Sword World: its fights would not show it. */
  const inSw = (which, on) => (sw && Foes.on(which) && !on ? '<p class="warn small">Not in Sword World fights yet. Switch it on under Sword World extras below.</p>' : '');
  const more = sw ? '<button class="chip" data-act="setPage" data-id="swordworld">⚔️ Sword World extras</button>' : '';
  return `<section class="card">
    <p class="muted small">These work with any game. Off only hides them; what you made stays. A new campaign starts with all of them off.</p>
    ${toggle('toggleJobs', Jobs.on(), 'Job board', 'Roll quests from a board and play them over a few sessions. It adds a Jobs tab next to Play.')}${Jobs.on() ? Tune.jobTune() : ''}
    ${toggle('togglePlaces', Places.on(), 'Places', 'A card for each town or dungeon, with its people, rumors and scenes, and a generator to roll one. It adds a Places tab next to NPCs.')}
    ${toggle('toggleFoes', Foes.on('moods'), 'Enemy personalities', 'The app says what each enemy does, whom it goes for and whether it runs. ' + where, 'data-which="moods"')}${inSw('moods', tacticsOn())}${Foes.on('moods') ? Tune.moodTune() : ''}
    ${toggle('toggleFoes', Foes.on('rare'), 'Rare and Legendary monsters', 'Now and then one enemy in a fight is special, with a title and a trait or two. ' + where, 'data-which="rare"')}${inSw('rare', rareOn())}${Foes.on('rare') ? Tune.rareTune() : ''}
    ${toggle('toggleFoes', Foes.on('screen'), 'General enemy screen', `An Enemies tab next to Play for a game without its own fight screen: you type in the enemies, and it uses the two switches above.${sw ? ' Sword World has the Fight tab instead.' : ''}`, 'data-which="screen"')}
    ${more}
  </section>`;
}

/** On and off for a whole game: the first card on its page. */
const gameSwitch = (id) => `${everywhere}<section class="card">${toggle('toggleGame', gameOn(id), `Use ${esc(gameById(id).name)}`, `${esc(gameById(id).desc)} Off only hides its tab; its data stays.`, `data-game="${id}"`)}</section>`;

function swordWorld() {
  const top = gameSwitch('swordworld');
  if (!gameOn('swordworld')) return top;
  const data = !!builderBook(), jobsOn = Jobs.on() && jobExtras();
  return `${top}${only()}
  ${anyBooks() ? `<section class="card">${line('swbooks', '📚', 'Books', booksCount())}</section>` : ''}
  <section class="card" id="sw-extras">
    <h3>Extras</h3>
    <p class="muted small">What Sword World adds. All but the party bag are off in a new campaign.</p>
    ${toggle('toggleJobsSw', jobsOn, 'Job board: Sword World jobs', `Enemies for each part, pay, and notices from Raxia Life and the Shallow Abyss when those books are on.${Jobs.on() ? '' : ' Switches on the job board too.'}`)}${jobsOn ? Tune.jobSwTune() : ''}
    ${data ? `${toggle('togglePlacesSw', PlacesSw.on(), 'Places: Sword World details', `Races and temples for a town, and the books' townsfolk in charge of a building, in the places generator. Only descriptions.${Places.on() ? '' : ' Switches on Places too.'}`)}${tacticsSwitch()}${tacticsOn() ? '<button class="chip" data-act="tuneMoods">Fine-tune personalities ›</button>' : ''}${rareSwitch()}${rareOn() ? Tune.tierTune() : ''}${toggle('toggleFellows', fellowsOn(), 'Fellows', 'A Fellow sheet on NPC cards: the table of actions from the core rules, made from a character or typed in. Guardian Fellows from Daemon’s Line come with that book instead.')}${bagSwitch()}${arenaSwitch()}${disgraceSwitch()}` : '<p class="muted small">Import your data file below to see the switches for books, enemies, Fellows and the party bag.</p>'}
  </section>
  ${everywhere}${powersCard()}`;
}

function apothecaria() {
  const cards = expansionCard();
  return `${gameSwitch('apothecaria')}${cards ? only() + cards : ''}`;
}

function journal() {
  const s = state.settings;
  return `${everywhere}
  <section class="card">
    <h3>Log</h3>
    <button data-act="looks">🎨 Colors and emojis</button>
  </section>
  <section class="card">
    <h3>Obsidian</h3>
    <label class="toggle"><input type="checkbox" data-act="toggleObsidian" ${obsidianOn() ? 'checked' : ''}>
      <span>Show the Obsidian buttons<br><span class="muted small">Off: the app is your journal. Your vault settings and the notes already there are kept.</span></span></label>
    ${obsidianOn() ? `<p class="muted small"><b>Each campaign has its own vault and folders</b>: set them in the campaign menu (top bar). The values here are only the fallback.</p>
    <p class="muted small">"→ Obsidian" appends log entries to a note through Obsidian's own link scheme. It works offline. Obsidian opens, adds the text, and you swipe back here.</p>
    <label>Vault name <span class="muted small">(leave blank to use the open vault)</span>
      <input type="text" data-setting="obsidianVault" value="${esc(s.obsidianVault)}" autocapitalize="off"></label>
    <label>Send to
      <select data-setting="obsidianTarget">
        <option value="daily" ${s.obsidianTarget === 'daily' ? 'selected' : ''}>Today's daily note</option>
        <option value="file" ${s.obsidianTarget === 'file' ? 'selected' : ''}>A specific note</option>
      </select></label>
    ${s.obsidianTarget === 'file' ? `<label>Note path <span class="muted small">(created if missing)</span>
      <input type="text" data-setting="obsidianFile" value="${esc(s.obsidianFile)}" autocapitalize="off"></label>` : ''}
    <label>Format
      <select data-setting="exportStyle">
        <option value="callout" ${s.exportStyle === 'callout' ? 'selected' : ''}>Callouts (boxed results)</option>
        <option value="plain" ${s.exportStyle === 'plain' ? 'selected' : ''}>Plain bullet list</option>
      </select></label>
    <button data-act="testObsidian">Send a test line</button>` : ''}
  </section>`;
}

function appearance() {
  const s = state.settings;
  return `${everywhere}
  <section class="card">
    <label>Theme
      <select data-setting="theme">
        <option value="auto">Follow the device (dark or light)</option>
        ${THEMES.map((t) => `<option value="${t.id}" ${s.theme === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
      </select></label>
  </section>`;
}

function backupPage() {
  return `${everywhere}
  <section class="card">
    <p class="small"><b>Last backup: ${esc(lastBackupText())}</b></p>
    <p class="muted small">Everything is stored only on this device. iOS can clear web-app data that goes unused for a long time, so export a backup after each session. Save it to the Files app, which works offline, and keep a copy off this device when you can. A backup holds <b>every campaign</b> and moves your setup between iPhone and iPad. (To share or archive one campaign, use the campaign menu in the top bar.)</p>
    <div class="row spread">
      <button data-act="exportBackup">⇪ Export backup</button>
      <button data-act="importBackup">⇩ Restore backup</button>
    </div>
    <p class="muted small" id="persist-status">${ui.drafts.persisted == null ? '' : ui.drafts.persisted ? '✓ Browser agreed to keep data persistent.' : 'Browser did not promise persistent storage, so keep backups.'}</p>
  </section>`;
}

/** "today", "3 days ago"… */
export function lastBackupText() {
  const at = state.settings.lastBackup;
  if (!at) return 'none yet';
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 14 ? `${days} days ago` : date(at);
}

/** Save a full backup file. Remembers when, unless you closed the share sheet. Returns whether it was saved. */
export async function backupNow() {
  const at = Date.now();
  const file = await exportBackup();
  file.data.settings = { ...file.data.settings, lastBackup: at }; // restoring it counts as backed up
  if (!(await saveJSON(`tabletop-kit-backup-${isoDay(at)}.json`, file))) return false;
  state.settings.lastBackup = at;
  save('settings');
  toast('Backup saved');
  emit();
  return true;
}

export const actions = {
  ...Tune.actions,
  ...dataActions,
  tuneMoods: () => { (ui.folds ??= {})['tune:moods'] = true; openPage('features'); },
  setPage: (el) => openPage(el.dataset.id),
  looks: () => openLooks(),
  toggleObsidian: (el) => { state.settings.obsidian = el.checked; save('settings'); emit(); },
  toggleGame: (el) => {
    state.settings.games = { ...state.settings.games, [el.dataset.game]: el.checked };
    installGeneralTables(); // some lists come with a game
    save('settings');
    emit();
  },
  toggleFellows: (el) => setFellows(el.checked),
  tacticsSwitch: (el) => setTactics(el.checked),
  arenaSwitch: (el) => setArena(el.checked),
  dgSwitch: (el) => setDisgrace(el.checked),
  rareSwitch: rareActions.rareSwitch,
  bagSwitch: (el) => setOn(el.checked),
  toggleJobs: (el) => { Jobs.setOn(el.checked); installGeneralTables(); /* its lists */ },
  toggleJobsSw: (el) => { Jobs.setSw(el.checked); installGeneralTables(); },
  togglePlaces: (el) => { Places.setOn(el.checked); installGeneralTables(); /* its rumors */ },
  togglePlacesSw: (el) => { PlacesSw.setOn(el.checked); installGeneralTables(); },
  toggleFoes: (el) => Foes.setOn(el.dataset.which, el.checked),
  toggleBook: (el) => setBook(el.dataset.book, el.checked),
  toggleExpansion: (el) => setExpansion(el.dataset.expansion, el.checked),
  testObsidian: () => {
    window.location.href = obsidianURI(`> [!example] Tabletop Kit test: ${new Date().toLocaleString()}\n`);
  },
  exportBackup: () => backupNow(),
  importBackup: async () => {
    try {
      const obj = await openJSON();
      if (!(await askConfirm('Replace everything on this device with this backup?', 'Restore'))) return;
      await importBackup(obj);
      installGeneralTables(); // backups from before v0.8.5 don't have them
      toast('Backup restored');
      emit();
    } catch (e) { toast(e.message); }
  },
};

/** Called by app.js when a [data-setting] field changes. */
export const { onChange } = Tune;

export function onSetting(key, value) {
  state.settings[key] = value;
  save('settings');
  emit();
}

export async function checkPersistence() {
  ui.drafts.persisted = await requestPersistence();
}
