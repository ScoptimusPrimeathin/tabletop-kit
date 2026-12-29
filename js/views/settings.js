// =============================================================
// views/settings.js — game modules, log, Obsidian, appearance, backups
// =============================================================

import { THEMES } from '../themes.js';
import { state, ui, save, emit, activeCampaign, exportBackup, importBackup } from '../state.js';
import { obsidianURI } from '../log.js';
import { obsidianOn } from '../obsidian.js';
import { esc, toast, date, saveJSON, openJSON, askConfirm } from '../ui.js';
import { openLooks } from './looks.js';
import { requestPersistence } from '../store.js';
import { GAMES } from '../games.js';
import { bookCard } from './swbooks.js';
import { bookCard as expansionCard } from './apobooks.js';
import { bagSwitch } from './swbag.js';
import { setOn } from '../swbag.js';
import { tacticsSwitch } from './swtactics.js';
import { rareSwitch, rareChange, actions as rareActions } from './swrare.js';
import { setOn as setTactics } from '../swtactics.js';
import { setBook } from '../swbooks.js';
import { setBook as setExpansion } from '../apobooks.js';
import { installGeneralTables } from '../general.js';
import * as Jobs from '../jobs.js';
import * as Places from '../places.js';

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

export function render() {
  readVersion();
  const s = state.settings;
  return `
  <section class="card">
    <h3>Game modules</h3>
    <p class="muted small">Switch on the games you play. Each one adds its own tab. Switching one off only hides the tab; its data stays.</p>
    ${GAMES.map((g) => `<label class="toggle"><input type="checkbox" data-act="toggleGame" data-game="${g.id}" ${s.games?.[g.id] ? 'checked' : ''}>
      ${g.icon} <span><b>${esc(g.name)}</b><br><span class="muted small">${esc(g.desc)}</span></span></label>`).join('')}
  </section>

  ${bookCard()}
  ${expansionCard()}
  ${bagSwitch()}
  ${tacticsSwitch()}
  ${rareSwitch()}

  <section class="card">
    <h3>Job board</h3>
    <label class="toggle"><input type="checkbox" data-act="toggleJobs" ${Jobs.on() ? 'checked' : ''}>
      <span>Use the job board in ${esc(activeCampaign()?.name || 'this campaign')}<br><span class="muted small">Roll quests from a board and play them over a few sessions. It adds a Jobs tab next to Play. Off only hides it; your jobs stay.</span></span></label>
  </section>

  <section class="card">
    <h3>Places</h3>
    <label class="toggle"><input type="checkbox" data-act="togglePlaces" ${Places.on() ? 'checked' : ''}>
      <span>Use place cards in ${esc(activeCampaign()?.name || 'this campaign')}<br><span class="muted small">A card for each town or dungeon, with its people, rumors and scenes. It adds a Places tab next to NPCs. Off only hides it; your cards stay.</span></span></label>
  </section>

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
  </section>

  <section class="card">
    <h3>Appearance</h3>
    <label>Theme
      <select data-setting="theme">
        <option value="auto">Follow the device (dark or light)</option>
        ${THEMES.map((t) => `<option value="${t.id}" ${s.theme === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
      </select></label>
  </section>

  <section class="card">
    <h3>Backup</h3>
    <p class="small"><b>Last backup: ${esc(lastBackupText())}</b></p>
    <p class="muted small">Everything is stored only on this device. iOS can clear web-app data that goes unused for a long time, so export a backup after each session. Save it to the Files app, which works offline, and keep a copy off this device when you can. A backup holds <b>every campaign</b> and moves your setup between iPhone and iPad. (To share or archive one campaign, use the campaign menu in the top bar.)</p>
    <div class="row spread">
      <button data-act="exportBackup">⇪ Export backup</button>
      <button data-act="importBackup">⇩ Restore backup</button>
    </div>
    <p class="muted small" id="persist-status">${ui.drafts.persisted == null ? '' : ui.drafts.persisted ? '✓ Browser agreed to keep data persistent.' : 'Browser did not promise persistent storage, so keep backups.'}</p>
  </section>

  <section class="card">
    <p class="muted small center">Tabletop Kit${version ? ` v${version}` : ''} · works offline · ${state.campaigns.list.length} campaigns · ${state.tables.length} tables</p>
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
  if (!(await saveJSON(`tabletop-kit-backup-${new Date(at).toISOString().slice(0, 10)}.json`, file))) return false;
  state.settings.lastBackup = at;
  save('settings');
  toast('Backup saved');
  emit();
  return true;
}

export const actions = {
  looks: () => openLooks(),
  toggleObsidian: (el) => { state.settings.obsidian = el.checked; save('settings'); emit(); },
  toggleGame: (el) => {
    state.settings.games = { ...state.settings.games, [el.dataset.game]: el.checked };
    installGeneralTables(); // some lists come with a game
    save('settings');
    emit();
  },
  tacticsSwitch: (el) => setTactics(el.checked),
  rareSwitch: rareActions.rareSwitch,
  bagSwitch: (el) => setOn(el.checked),
  toggleJobs: (el) => { Jobs.setOn(el.checked); installGeneralTables(); /* its lists */ },
  togglePlaces: (el) => { Places.setOn(el.checked); installGeneralTables(); /* its rumors */ },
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
export const onChange = rareChange;

export function onSetting(key, value) {
  state.settings[key] = value;
  save('settings');
  emit();
}

export async function checkPersistence() {
  ui.drafts.persisted = await requestPersistence();
}
