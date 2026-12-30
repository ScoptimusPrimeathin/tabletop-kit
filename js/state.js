// =============================================================
// state.js — the app's single source of truth (+ campaigns)
// -------------------------------------------------------------
// Everything the app remembers lives in one object, `state`.
// Views read from it to draw the screen; actions change it and
// then call save() + the app re-draws.
//
// Pattern used throughout:
//   state.something = newValue;
//   save('something');      // write that part to IndexedDB
//   emit();                 // tell the app to re-draw
//
// CAMPAIGNS. Data is either GLOBAL (shared by every campaign) or
// belongs to the CURRENT CAMPAIGN. Views don't need to care: they
// always read state.log, state.trackers… and those hold the current
// campaign's data. Switching campaign swaps them out.
//
//   Global   : settings, tables (unless a table is marked for one
//              campaign), Mythic setup (rules + which tables), campaigns
//   Campaign : log, decks, trackers, dice favourites, Mythic play state
//              (chaos, scenes, thread tracks, keyed scenes)
//
// Every new feature must pick one of these two (see DESIGN.md).
// `ui` is separate: temporary screen stuff we don't save.
// =============================================================

import * as store from './store.js';
import { uid } from './rng.js';

// ---------- defaults ----------
const DEFAULT_SETTINGS = {
  theme: 'auto',            // 'auto' or an id from themes.js
  tarotReversals: true,     // can tarot cards come up upside down?
  jokers: true,             // include 2 jokers in the playing-card deck?
  obsidianVault: '',        // vault name ('' = whatever vault is open)
  obsidianTarget: 'daily',  // 'daily' (daily note) | 'file'
  obsidianFile: 'Solo/Session Log',
  exportStyle: 'callout',   // 'callout' | 'plain'
  games: {},                // game modules switched on, e.g. { apothecaria: true } (see games.js)
  obsidian: false,          // show the Obsidian buttons and settings (off since v0.8.23: the app is the journal)
  noIcons: {},              // kinds of log line shown without their emoji, e.g. { dice: true }
  looks: {},                // your color and emoji per kind of line, e.g. { dice: { color, icon } } (see voices.js)
  lastBackup: 0,            // when a full backup was last saved
  backupLater: 0,           // when "Later" was tapped on the backup reminder
  peopleTables: false,      // the same for the lists of the character generator
  peopleMoreTables: false,  // and for the longer version's lists
  peopleLifeTables: false,  // and for the lists that came in v0.8.27
  peopleLoveTables: false,  // and for the one of v0.8.28
  peoplePowerTables: false, // and for the one of v0.8.31
  makerOff: [],             // lines of the generator you switched off
  swHideStats: false,       // Sword World fights: a failed knowledge check hides a monster's numbers (the book's rule)
  readAsk: true,            // oracle answers in the log's reading view
  makerShort: false,        // the generator shows only the most important lines
  peopleSwTables: false,    // and for its Sword World list, added when that game is switched on
  jobTables: false,         // the lists of the job board, added when it is first switched on
  placeTables: false,       // the rumors for place cards
  placeMakerTables: false,  // the lists of the places generator
  placePartTables: false,   // and those of "What's in here?"
  placeOff: [],             // its lines you switched off, as 'kind:line' (see placemaker.js)
  placeShort: true,         // it shows only the most important lines
  generalTables: false,     // the app's own tables were copied into Tables → General (see general.js)
};

// Mythic is split in two: SETUP is global (you paste the book's
// tables once), PLAY belongs to each campaign.
const MYTHIC_SETUP = {
  method: 'check',        // 'check' = 2d10 Fate Check, 'chart' = d100 Fate Chart
  variant: 'standard',    // 'standard' | 'mid' | 'low' | 'none'
  checkMods: { standard: null, mid: null, low: null, none: null },
  charts: { standard: null, mid: null, low: null, none: null },
  focusTable: '',         // table ids…
  actionTables: [],       // [Actions 1, Actions 2]
  descriptionTables: [],  // [Descriptions 1, Descriptions 2]
  elementsFolder: '',     // every table in this folder = an Elements table
  sceneAdjustTable: '',
  discoveryTable: '',
  defaultMeaning: 'actions',
};
const MYTHIC_PLAY = {
  chaos: 5,
  scene: 0,
  tracks: [],             // Thread Progress Tracks (one per thread)
  activeTrack: null,      // id of the track shown on the Thread tab
  keyed: [],              // Keyed Scenes
  noDiscovery: false,     // Exceptional No on a Discovery Check this scene
};
const SETUP_FIELDS = Object.keys(MYTHIC_SETUP);
const PLAY_FIELDS = Object.keys(MYTHIC_PLAY);

const DEFAULT_DICE = { favorites: ['2d20kh1', '2d20kl1', '4d6kh3', '4dF'] };

// Per-campaign social settings (Let's Talk options for your PC).
const DEFAULT_SOCIAL = {
  wildcard: '',          // a tone your PC leans on ('' = no Wildcard card)
  advancedMoods: true,   // moods have mechanical effects
  hardcore: false,       // only the 3 tone cards drawn at the start
  flirting: true,        // include the Flirting card when allowed
  porting: true,         // Keeping Contact's rule for shifting past the ends of the attitude scale
  disorder: 'standard',  // UNE: how orderly this world is (order … chaos), for an NPC's power
  volatility: 3,         // Update relationships: d6 result that changes Attitude (3 normal, 4–5 more volatile)
};

// The log's text box, and your characters in games without sheets (see voices.js).
const DEFAULT_VOICE = { mode: 'story', who: '', doer: '', cast: [] };

// UNE setup is global: which pasted tables fill which slot.
const DEFAULT_UNE = { slots: {}, folder: '' };
// Apothecaria library (pasted from your own book), shared by all campaigns.
const DEFAULT_APO = { reagents: [], ailments: [] };
// Sword World Power rows and monsters (from your own books), shared by all campaigns.
const DEFAULT_SW = { powers: {}, monsters: [] };

/** A fresh, empty campaign's data. */
function emptyCampaignData() {
  return {
    log: [],
    decks: {},
    trackers: { counters: [], lists: [] },
    dice: structuredClone(DEFAULT_DICE),
    play: structuredClone(MYTHIC_PLAY),
    npcs: [],              // NPC cards (see npcs.js)
    relations: [],         // NPC↔NPC pairs and faction ties (Keeping Contact)
    factions: [],          // factions you deal with (Keeping Contact)
    social: structuredClone(DEFAULT_SOCIAL),
    dialogue: null,        // a Let's Talk conversation in progress
    apoPlay: null,         // Apothecaria game state (see apoplay.js); created on first use
    swPlay: null,          // Sword World characters, weapons, checks (see swordworld.js)
    jobs: null,            // the job board, its jobs and loose ends (see jobs.js); created on first use
    places: null,          // place cards (see places.js); created when switched on
    foes: null,            // enemies for any game and their switches (see foes.js)
    voice: structuredClone(DEFAULT_VOICE),
  };
}

// ---------- live state ----------
export const state = {
  settings: structuredClone(DEFAULT_SETTINGS),
  tables: [],
  campaigns: { list: [], active: null },
  // current campaign's data:
  log: [],
  decks: {},
  trackers: { counters: [], lists: [] },
  dice: structuredClone(DEFAULT_DICE),
  npcs: [],
  relations: [],
  factions: [],
  social: structuredClone(DEFAULT_SOCIAL),
  dialogue: null,
  apoPlay: null,          // current campaign's Apothecaria game (reputation, silver, week, stock…)
  swPlay: null,           // current campaign's Sword World characters
  jobs: null,             // current campaign's job board
  places: null,           // current campaign's place cards
  foes: null,             // current campaign's enemies (any game)
  voice: structuredClone(DEFAULT_VOICE),
  une: structuredClone(DEFAULT_UNE),      // global
  apo: structuredClone(DEFAULT_APO),      // global: Apothecaria reagents + ailments
  sw: structuredClone(DEFAULT_SW),        // global: Sword World Power rows + monsters
  // Mythic setup + current campaign's play state, merged into one
  // object so the Mythic code can simply read state.mythic.chaos etc.
  mythic: { ...structuredClone(MYTHIC_SETUP), ...structuredClone(MYTHIC_PLAY) },
};

export const ui = {
  tab: 'log',
  results: {},      // last result shown on each screen, by tab id
  drafts: {},       // half-typed text in inputs, so re-draws keep it
};

const GLOBAL_KEYS = ['settings', 'tables', 'campaigns', 'une', 'apo', 'sw'];
const CAMPAIGN_KEYS = ['log', 'decks', 'trackers', 'dice', 'npcs', 'relations', 'factions', 'social', 'dialogue', 'apoPlay', 'swPlay', 'jobs', 'places', 'foes', 'voice'];
const campaignKey = (id) => `c:${id}`;

// ---------- change notification ----------
const listeners = new Set();
export function subscribe(fn) { listeners.add(fn); }
export function emit() { listeners.forEach((fn) => fn()); }

// ---------- helpers ----------
const pick = (obj, fields) => Object.fromEntries(fields.filter((f) => obj && f in obj).map((f) => [f, obj[f]]));
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export const activeCampaign = () => state.campaigns.list.find((c) => c.id === state.campaigns.active) || null;

/** Put a campaign's saved data into the live state. */
function applyCampaignData(data) {
  const d = { ...emptyCampaignData(), ...(data || {}) };
  state.log = d.log || [];
  state.decks = d.decks || {};
  state.trackers = { counters: [], lists: [], ...d.trackers };
  state.dice = { ...structuredClone(DEFAULT_DICE), ...d.dice };
  state.npcs = d.npcs || [];
  state.relations = d.relations || [];
  state.factions = d.factions || [];
  state.social = { ...structuredClone(DEFAULT_SOCIAL), ...d.social };
  state.dialogue = d.dialogue || null;
  state.apoPlay = d.apoPlay || null;
  state.swPlay = d.swPlay || null;
  state.jobs = d.jobs || null;
  state.places = d.places || null;
  state.foes = d.foes || null;
  state.voice = { ...structuredClone(DEFAULT_VOICE), ...d.voice };
  const setup = pick(state.mythic, SETUP_FIELDS);
  state.mythic = { ...structuredClone(MYTHIC_PLAY), ...d.play, ...setup };
}

/** The live state's campaign data, ready to save. */
function currentCampaignData() {
  return {
    log: state.log, decks: state.decks, trackers: state.trackers, dice: state.dice,
    npcs: state.npcs, relations: state.relations, factions: state.factions,
    social: state.social, dialogue: state.dialogue, apoPlay: state.apoPlay, swPlay: state.swPlay, jobs: state.jobs, places: state.places, foes: state.foes, voice: state.voice,
    play: pick(state.mythic, PLAY_FIELDS),
  };
}

/** The saved data of any campaign, to read. */
export const readCampaign = (id) => (id === state.campaigns.active ? currentCampaignData() : store.get(campaignKey(id)));

/**
 * Change the saved data of any campaign, also one that isn't open. fn(data)
 * returns false when there is nothing to save. Returns what fn returned.
 */
export async function editCampaign(id, fn) {
  if (!state.campaigns.list.some((c) => c.id === id)) return false;
  const data = await readCampaign(id);
  if (id === state.campaigns.active) { const out = fn(currentCampaignData()); if (out) save('swPlay'); return out; } // maybe opened meanwhile
  const out = !!data && fn(data);
  if (out) await store.set(campaignKey(id), data);
  return out;
}

/**
 * Run fn() as if another campaign were open, and return its result. For
 * reading only: fn must not wait for anything, and what it changes is lost.
 */
export function visiting(id, data, fn) {
  const here = { ...state };
  try {
    state.campaigns = { ...state.campaigns, active: id };
    applyCampaignData(structuredClone(data));
    return fn();
  } finally { Object.assign(state, here); }
}

// ---------- load ----------
export async function load() {
  const settings = await store.get('settings');
  state.settings = { ...structuredClone(DEFAULT_SETTINGS), ...(settings || {}) };
  // Up to v0.8.23 every typed line was a "note", so its switch now also covers the other modes.
  if (settings && !settings.looks && settings.noIcons?.note) for (const k of ['do', 'say', 'story', 'result']) state.settings.noIcons[k] = true;
  state.tables = (await store.get('tables')) || [];
  state.une = { ...structuredClone(DEFAULT_UNE), ...((await store.get('une')) || {}) };
  state.apo = { ...structuredClone(DEFAULT_APO), ...((await store.get('apo')) || {}) };
  state.sw = { ...structuredClone(DEFAULT_SW), ...((await store.get('sw')) || {}) };
  // v0.7.1 showed the Apothecaria tab based on a campaign's Game; keep
  // it on for anyone who already has Apothecaria data.
  if (!settings?.games && (state.apo.reagents.length || state.apo.ailments.length)) state.settings.games = { apothecaria: true };
  const mythicSaved = (await store.get('mythic')) || {};
  state.mythic = { ...structuredClone(MYTHIC_SETUP), ...pick(mythicSaved, SETUP_FIELDS), ...structuredClone(MYTHIC_PLAY) };
  // v0.1 field names, converted by mythic.js migrate()
  for (const old of ['chart', 'meaningTables', 'track']) if (old in mythicSaved) state.mythic[old] = mythicSaved[old];

  const campaigns = await store.get('campaigns');
  if (campaigns && campaigns.list?.length) {
    state.campaigns = campaigns;
    applyCampaignData(await store.get(campaignKey(campaigns.active)));
  } else {
    // FIRST RUN OF v0.3: everything saved so far becomes "Campaign 1".
    const data = {
      log: (await store.get('log')) || [],
      decks: (await store.get('decks')) || {},
      trackers: (await store.get('trackers')) || { counters: [], lists: [] },
      dice: (await store.get('dice')) || structuredClone(DEFAULT_DICE),
      play: { ...structuredClone(MYTHIC_PLAY), ...pick(mythicSaved, PLAY_FIELDS) },
    };
    const c = newCampaignMeta('Campaign 1', 'Mythic');
    state.campaigns = { list: [c], active: c.id };
    applyCampaignData(data);
    // carry an old single track over too
    if (mythicSaved.track !== undefined) state.mythic.track = mythicSaved.track;
    await store.set(campaignKey(c.id), currentCampaignData());
    await store.set('campaigns', state.campaigns);
    await store.set('mythic', pick(state.mythic, SETUP_FIELDS));
    for (const k of CAMPAIGN_KEYS) await store.set(k, null); // old global copies no longer used
  }
}

// ---------- save (debounced) ----------
const pending = new Set();
let timer = null;
export function save(...keys) {
  keys.forEach((k) => pending.add(k));
  clearTimeout(timer);
  timer = setTimeout(flush, 250);
}
let writing = Promise.resolve(true); // one save at a time, in order
let troubled = false;
const troubles = new Set();
/** fn(true) when saving stops working, fn(false) when it works again. */
export function onSaveTrouble(fn) { troubles.add(fn); }

/** Save now. Returns whether everything is on the device; if not, it keeps trying. */
export function flush() {
  clearTimeout(timer);
  writing = writing.then(write);
  return writing;
}
async function write() {
  if (!pending.size) return true;
  const keys = [...pending];
  pending.clear();
  // Collected before anything is awaited, so it all belongs to the campaign that is open now.
  const pairs = keys.filter((k) => GLOBAL_KEYS.includes(k)).map((k) => [k, state[k]]);
  if (keys.includes('mythic')) pairs.push(['mythic', pick(state.mythic, SETUP_FIELDS)]);
  if (state.campaigns.active && keys.some((k) => k === 'mythic' || CAMPAIGN_KEYS.includes(k))) pairs.push([campaignKey(state.campaigns.active), currentCampaignData()]);
  let ok = true;
  try { await store.setAll(pairs); } catch (e) {
    console.warn('Saving failed', e);
    ok = false;
    keys.forEach((k) => pending.add(k));
    clearTimeout(timer);
    timer = setTimeout(flush, 5000);
  }
  if (troubled === ok) { troubled = !ok; troubles.forEach((fn) => fn(troubled)); }
  return ok;
}
/** Everything must be saved before another campaign's data takes its place. */
async function flushAll() {
  while (pending.size) if (!(await flush())) throw new Error("Your last changes couldn't be saved, so this campaign stays open. Export a backup, then close the app and open it again.");
  await writing;
}
addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
addEventListener('pagehide', () => flush());

// ---------------------------------------------------------------
// Campaign management
// ---------------------------------------------------------------
function newCampaignMeta(name, game) {
  return {
    id: uid(), name, game: game || '', notes: '', created: Date.now(), archived: false,
    overrides: { method: '', variant: '', obsidianFile: '' }, // '' = use the global setting
    books: {}, // Sword World books switched on; a new campaign starts with the core rules only (see swbooks.js)
    apoBooks: {}, // Apothecaria expansions switched on, the same way (see apobooks.js)
  };
}

/**
 * Create a campaign and switch to it.
 *   copyFrom: id of a campaign to copy from (optional)
 *   copy: { lists: bool, tables: bool }
 *   books, apoBooks: Sword World books and Apothecaria expansions to switch on (never copied from the other campaign)
 */
export async function createCampaign({ name, game, copyFrom, copy = {}, books = {}, apoBooks = {} }) {
  await flushAll();
  const meta = { ...newCampaignMeta(name || 'New campaign', game), books, apoBooks };
  const data = emptyCampaignData();
  if (copyFrom) {
    const src = copyFrom === state.campaigns.active ? currentCampaignData() : await store.get(campaignKey(copyFrom));
    if (src && copy.lists) {
      data.trackers = structuredClone(src.trackers);
      data.dice = structuredClone(src.dice || DEFAULT_DICE);
      data.npcs = structuredClone(src.npcs || []).map(({ home, ...n }) => { if (n.fellow) for (const k of ['earned', 'now', 'slept', 'rested']) delete n.fellow[k]; return n; }); // the places stay behind, and what a Fellow earned there
      data.relations = structuredClone(src.relations || []);
      data.factions = structuredClone(src.factions || []);
      data.social = structuredClone(src.social || DEFAULT_SOCIAL);
    }
    if (copy.tables) {
      for (const t of state.tables.filter((x) => x.campaign === copyFrom)) {
        state.tables.push({ ...structuredClone(t), id: uid(), campaign: meta.id });
      }
      await store.set('tables', state.tables);
    }
  }
  state.campaigns.list.push(meta);
  await store.set(campaignKey(meta.id), data);
  await switchCampaign(meta.id);
  return meta;
}

export async function switchCampaign(id) {
  if (id === state.campaigns.active) return;
  const data = await store.get(campaignKey(id));
  await flushAll();
  // From here to applyCampaignData nothing may wait: a save in between would mix two campaigns.
  state.campaigns.active = id;
  const c = activeCampaign();
  if (c) c.archived = false;
  applyCampaignData(data);
  await store.set('campaigns', state.campaigns);
  ui.results = {};
  ui.makers = {}; // half-made characters
  ui.logRead = false; ui.historyAll = null;
  ui.logSession = ui.logPick = null; // the Log opens at this campaign's current session
  emit();
}

export function updateCampaign(id, changes) {
  const c = state.campaigns.list.find((x) => x.id === id);
  if (!c) return;
  Object.assign(c, changes);
  save('campaigns');
  emit();
}

/** Delete a campaign, its data and its campaign-only tables. */
export async function deleteCampaign(id) {
  if (state.campaigns.list.length <= 1) throw new Error("You can't delete your only campaign.");
  if (id === state.campaigns.active) {
    const next = state.campaigns.list.find((c) => c.id !== id && !c.archived) || state.campaigns.list.find((c) => c.id !== id);
    await switchCampaign(next.id);
  }
  state.campaigns.list = state.campaigns.list.filter((c) => c.id !== id);
  state.tables = state.tables.filter((t) => t.campaign !== id);
  await store.set(campaignKey(id), null);
  await store.set('campaigns', state.campaigns);
  await store.set('tables', state.tables);
  emit();
}

/** One campaign (+ its own tables) as a file. */
export async function exportCampaign(id) {
  await flush();
  return {
    format: 'tabletop-kit-campaign',
    version: 1,
    exported: new Date().toISOString(),
    campaign: state.campaigns.list.find((c) => c.id === id),
    data: id === state.campaigns.active ? currentCampaignData() : await store.get(campaignKey(id)),
    tables: state.tables.filter((t) => t.campaign === id),
  };
}

/** Import a campaign file as a NEW campaign (never overwrites). */
export async function importCampaign(obj) {
  if (!obj || obj.format !== 'tabletop-kit-campaign') throw new Error("That file isn't a Tabletop Kit campaign.");
  await flushAll();
  const meta = { ...newCampaignMeta(obj.campaign?.name || 'Imported campaign'), ...obj.campaign, id: uid(), archived: false };
  if (!obj.campaign?.books) delete meta.books; // a file from before v0.8.33 keeps every book it had
  if (!obj.campaign?.apoBooks) delete meta.apoBooks; // the same for Apothecaria expansions, from before v0.8.49
  for (const t of obj.tables || []) state.tables.push({ ...t, id: uid(), campaign: meta.id });
  state.campaigns.list.push(meta);
  await store.set(campaignKey(meta.id), { ...emptyCampaignData(), ...obj.data });
  await store.set('tables', state.tables);
  await switchCampaign(meta.id);
  return meta;
}

// ---------------------------------------------------------------
// Full backup: everything, every campaign.
// ---------------------------------------------------------------
export async function exportBackup() {
  await flush();
  const campaignData = {};
  for (const c of state.campaigns.list) {
    campaignData[c.id] = c.id === state.campaigns.active ? currentCampaignData() : await store.get(campaignKey(c.id));
  }
  return {
    format: 'tabletop-kit-backup',
    version: 2,
    exported: new Date().toISOString(),
    data: {
      settings: state.settings, tables: state.tables, campaigns: state.campaigns, une: state.une, apo: state.apo, sw: state.sw,
      mythic: pick(state.mythic, SETUP_FIELDS), campaignData,
    },
  };
}

export async function importBackup(obj) {
  if (!obj || obj.format !== 'tabletop-kit-backup') throw new Error("That file isn't a Tabletop Kit backup.");
  const d = obj.data || {};
  const pairs = [['settings', { ...DEFAULT_SETTINGS, ...d.settings }], ['tables', d.tables || []], ['mythic', d.mythic || {}]];
  if (obj.version >= 2) {
    if (!d.campaigns?.list?.length || !d.campaigns.list.some((c) => d.campaignData?.[c.id])) throw new Error('That backup has no campaigns in it, so nothing was changed.');
    pairs.push(['une', d.une || {}], ['apo', d.apo || {}], ['sw', d.sw || {}], ['campaigns', d.campaigns]);
    for (const [id, data] of Object.entries(d.campaignData)) pairs.push([campaignKey(id), data]);
  } else {
    // v0.1/v0.2 backup: old layout, migrated by load() like a first run.
    for (const k of CAMPAIGN_KEYS) pairs.push([k, d[k] ?? null]);
    pairs.push(['campaigns', null]);
  }
  // All of it or nothing, and no save of the old data may come after it.
  await flush();
  pending.clear();
  clearTimeout(timer);
  await store.setAll(pairs);
  await load();
  ui.results = {};
  ui.makers = {}; // half-made characters
  ui.logRead = false; ui.historyAll = null;
  ui.logSession = ui.logPick = null;
}

export { isPlainObject };
