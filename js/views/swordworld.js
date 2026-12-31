// =============================================================
// views/swordworld.js — the Characters and Sword World tabs
// (Settings → Games)
// -------------------------------------------------------------
// Attack (hit roll, then damage), 2d checks, the count of 50 XP
// failures, and the Power rows typed or imported from your book.
// Rules live in ../swordworld.js.
// =============================================================

import { state, ui, save, emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, sheet, closeSheet, openJSON, askConfirm, askText } from '../ui.js';
import { gameOn } from '../games.js';
import * as SW from '../swordworld.js';
import { importMonsters, monsters } from '../swmonsters.js';
import * as SWB from '../swbuilder.js';
import { resultBar, doCheck, rollHit, rollDmg, actions as rollActions } from './swrolls.js';
import * as playView from './swplay.js';
import * as libView from './swlibrary.js';
import { importLibrary } from '../swlibrary.js';
import * as ST from '../swstory.js';
import * as storyView from './swstory.js';
import * as monView from './swmonsters.js';
import * as buildView from './swbuilder.js';
import { importExtras } from '../swextras.js';
import * as extraView from './swextras.js';
import { actions as formActions } from './swforms.js';
import { actions as fieldActions, fieldCards } from './swfield.js';
import * as daemonView from './swdaemon.js';
import * as abyssView from './swabyss.js';
import { actions as trapActions } from './swtraps.js';
import * as planView from './swplan.js';
import { pcMenuChip, openPcMenu, rename } from './swpc.js';
import { arcaneCard, actions as arcaneActions } from './swarcane.js';
import { favCard, star, actions as favActions } from './swfavs.js';
import * as questView from './swquest.js';
import { actions as lineActions } from './swline.js';
import { importLine } from '../swline.js';
import * as fightView from './swfight.js';
import { openBooks } from './swbooks.js';
import { lootCard, actions as lootActions } from './swloot.js';
import * as bagView from './swbag.js';
import * as alongView from './swalong.js';
import { actions as useActions } from './swuse.js';
import { fairyCard, actions as fairyActions } from './swfairy.js';

export const title = 'Sword World';
export const visible = () => gameOn('swordworld');

const d = (key) => esc(ui.drafts[key] ?? '');
const field = (key, label, hint = '') => `<label>${label}
  <input type="number" inputmode="numeric" data-draft="${key}" value="${d(key)}" placeholder="${hint}"></label>`;

// ---------- which of the three tabs ----------
/** The main tabs of this game (v0.8.72). ui.swTab names the screen, and each screen lives in one of them. */
export const HOMES = ['chars', 'swordworld', 'fight'];
const CHARS = [['rolls', '⚔️ Rolls'], ['sheet', '📜 Sheet']]; // and 'bag', opened from the sheet
const TABS = [['quest', '🗺️ Quests'], ['library', '📚 Library'], ['monsters', '👹 Monsters']];
export const homeOf = (tab) => (tab === 'fight' ? 'fight' : TABS.some(([id]) => id === tab) ? 'swordworld' : 'chars');
const last = {}; // the screen you used last in each tab
/** The screen to show when you tap one of the tabs. */
export const enter = (home) => (homeOf(ui.swTab) === home ? ui.swTab : last[home]) || { chars: 'rolls', swordworld: questView.available() ? 'quest' : 'library', fight: 'fight' }[home];

const segments = (list, now) => `<div class="segmented">${list.map(([id, label]) => `<button class="${id === now ? 'on' : ''}" data-act="swTab" data-id="${id}"><span class="ico">${label.split(' ')[0]} </span>${label.split(' ')[1]}</button>`).join('')}</div>`;

/** The Sword World tab: quests, library and monsters. */
export function render() {
  const tabs = TABS.filter(([id]) => id !== 'quest' || questView.available());
  const tab = tabs.some(([id]) => id === ui.swTab) ? ui.swTab : 'library'; // the quest book was switched off
  last.swordworld = tab;
  const body = tab === 'monsters' ? (ui.monId ? '' : extraView.treasureCard()) + monView.render() : tab === 'library' ? libView.render() : questView.render();
  // A quest shows its rolls at the step itself.
  return `<div class="sw-screen">${segments(tabs, tab)}${body}${tab === 'quest' ? '' : resultBar(ui.results.swordworld)}</div>`;
}

/** The Characters tab. Who it is, HP and MP stay on top while you scroll. */
function renderChars() {
  const c = SW.pc();
  const tab = ui.swTab === 'sheet' || ui.swTab === 'bag' ? ui.swTab : 'rolls';
  last.chars = tab;
  const playing = tab !== 'bag' && c.build?.done && SWB.book() && !(tab === 'sheet' && ui.swbEdit);
  const add = tab === 'rolls' ? '<button class="chip ghost" data-act="addPc">＋ Character</button>' : SWB.book() ? '<button class="chip ghost" data-act="swbNew">＋ New character</button>' : '';
  const who = tab === 'bag' ? '' : `<div class="sw-who"><div class="sw-pcs">${SW.party().map((x) => `<button class="chip ${x.id === c.id ? 'primary' : ''}" data-act="pickPc" data-id="${x.id}">${esc(x.name)}</button>`).join('')}${add}</div>${pcMenuChip(c)}</div>`;
  return `<div class="sw-screen"><div class="sw-pin ${playing ? 'stay' : ''}">${who}${playing ? playView.pinned(c) : ''}${segments(CHARS, tab === 'bag' ? 'sheet' : tab)}</div>
  ${tab === 'sheet' ? buildView.render() : tab === 'bag' ? bagView.render() : renderRolls()}
  ${tab === 'bag' ? '' : resultBar(ui.results.swordworld)}</div>`;
}

/** Fields that react as soon as they change (called by app.js). */
export const onChange = (el) => { monView.onChange(el); buildView.onChange(el); storyView.onChange(el); extraView.onChange(el); questView.onChange(el); daemonView.onChange(el); planView.onChange(el); fightView.onChange(el); };

function renderRolls() {
  const c = SW.pc();
  return `
  ${fightView.fightCard()}
  ${lootCard()}
  ${favCard(c, true)}
  ${c.build?.done && SWB.book() ? playView.vitals(c) + fieldCards(c) + fairyCard(c) + daemonView.daemonCard(c) + arcaneCard(c) + abyssView.abyssCards(c) : ''}
  ${alongView.strip()}
  ${storyView.graceCard(c)}

  <section class="card">
    <h3>Attack</h3>
    <div class="sw-fields">
      ${field('swEva', "Target's Evasion", 'blank = just roll')}
      ${field('swDef', "Target's Defense", '0')}
    </div>
    <details class="help" ${ui.swMods ? 'open' : ''}><summary data-act="toggleMods">Changes for this attack</summary>
      <div class="sw-fields">
        ${field('swHit', 'Accuracy bonus', '0')}
        ${field('swBonus', 'Damage bonus', '0')}
        ${field('swCrit', 'Crit Value change', '0')}
      </div>
      <label class="toggle"><input type="checkbox" data-act="lethal" ${ui.swLethal ? 'checked' : ''}> Lethal Strike I (rolls of 3–11 count as 1 higher)</label>
      <button class="chip" data-act="clearMods">Clear these</button>
    </details>
    ${c.weapons.length ? '' : '<p class="muted small">Add a weapon with the numbers from your character sheet.</p>'}
    ${c.weapons.map(weaponRow).join('')}
    <button class="wide" data-act="editWeapon">＋ Weapon or damage spell</button>
  </section>

  <section class="card">
    <h3>Checks</h3>
    <div class="sw-fields">
      ${field('swTarget', 'Target Number', 'blank = just roll')}
      ${field('swMod', 'Bonus or penalty', '0')}
    </div>
    <div class="chip-row">
      <button class="chip" data-act="straight">🎲 Straight roll</button>
      ${c.checks.map((k) => `<span class="chip fav"><button data-act="check" data-id="${k.id}">🎲 ${esc(k.name)} ${SW.signed(k.sv)}</button>${star('check', k.id, k.name, 'x')}<button class="x" data-act="editCheck" data-id="${k.id}" aria-label="Edit ${esc(k.name)}">✎</button></span>`).join('')}
      <button class="chip ghost" data-act="editCheck">＋ Check</button>
    </div>
  </section>

  <section class="card">
    <div class="counter">
      <span class="cname">Automatic failures <span class="muted small">${SW.XP_PER_FAIL} XP each</span></span>
      <button class="round" data-act="fail" data-d="-1" aria-label="One fewer">−</button>
      <span class="cval">${c.fails}</span>
      <button class="round" data-act="fail" data-d="1" aria-label="One more">＋</button>
    </div>
    <div class="row spread"><span>XP from failures: <b>${c.fails * SW.XP_PER_FAIL}</b></span>
      <span><button class="chip" data-act="resetFails" ${c.fails ? '' : 'disabled'}>Reset</button></span></div>
  </section>

  ${storyView.graceToggle()}
  ${powersCard()}`;
}

function weaponRow(w) {
  const crit = SW.weaponCrit(w);
  const hasRow = SW.powerRow(w.power);
  return `<div class="sw-weapon">
    <div class="row spread"><b>${esc(w.name)}</b><span>${star('weapon', w.id, w.name, 'icon-btn')}<button class="icon-btn" data-act="editWeapon" data-id="${w.id}" aria-label="Edit ${esc(w.name)}">✎</button></span></div>
    <div class="muted small">Accuracy ${w.acc} · ${w.power == null ? 'Power from the bullet' : `Power ${w.power}`} · Crit ${crit ?? 'never'} · Extra ${SW.signed(w.extra)}${w.magic ? ' · magical' : ''}</div>
    <div class="row"><button class="grow" data-act="hit" data-id="${w.id}">🎯 Accuracy</button>
      ${hasRow || w.power == null ? `<button class="grow" data-act="dmg" data-id="${w.id}">💥 Damage</button>`
        : `<button class="grow" data-act="editRow" data-power="${w.power}">Add Power ${w.power} row</button>`}</div>
  </div>`;
}

function powersCard() {
  const powers = Object.keys(state.sw.powers || {}).sort((a, b) => a - b);
  return `<section class="card">
    <h3>Data from your books <span class="muted small">(shared by all campaigns)</span></h3>
    <p class="muted small">${powers.length} Power rows and ${monsters().length} monsters saved${state.sw.builder ? `, plus the character builder (${state.sw.builder.races.length} races, ${state.sw.builder.classes.length} classes)` : ''}. Import your private Sword World file, or type a Power row from your book.</p>
    <div class="row"><button class="grow" data-act="importData">Import file</button><button class="grow" data-act="newRow">＋ Type a Power row</button></div>
    ${powers.length ? `<details class="help"><summary>Show saved Power rows</summary><div class="chip-row">
      ${powers.map((n) => `<button class="chip" data-act="editRow" data-power="${n}">${n}</button>`).join('')}</div></details>` : ''}
  </section>`;
}

/** Text box → number, or null when left blank. */
const optional = (key) => (String(ui.drafts[key] ?? '').trim() === '' ? null : SW.num(ui.drafts[key]));
const check = (name, sv, kind) => doCheck(name, sv, kind, { mod: SW.num(ui.drafts.swMod), target: optional('swTarget') });
const find = (list, el) => SW.pc()[list].find((x) => x.id === el.dataset.id);

export const actions = {
  ...monView.actions,
  ...buildView.actions,
  ...playView.actions,
  ...alongView.actions,
  ...libView.actions,
  ...storyView.actions,
  ...extraView.actions,
  ...formActions,
  ...fieldActions,
  ...daemonView.actions,
  ...abyssView.actions,
  ...trapActions,
  ...arcaneActions,
  ...planView.actions,
  ...questView.actions,
  ...lineActions,
  ...rollActions,
  ...favActions,
  ...fightView.actions,
  ...useActions,
  ...lootActions,
  ...bagView.actions,
  ...fairyActions,
  swTab: (el) => { ui.swTab = el.dataset.id; ui.monId = ui.monFrom = null; ui.swbEdit = false; document.getElementById('main').scrollTop = 0; emit(); },
  pickPc: (el) => { SW.play().active = el.dataset.id; ui.results.swordworld = null; ui.swbEdit = false; save('swPlay'); emit(); },
  addPc: async () => {
    const name = (await askText('Character name'))?.trim();
    if (name) { SW.addPc(name); ui.results.swordworld = null; emit(); }
  },
  renamePc: () => rename(),
  pcMenu: () => openPcMenu(),
  swBooks: () => openBooks(),
  fail: (el) => { SW.changeFails(SW.pc(), +el.dataset.d); emit(); },
  resetFails: async () => {
    const c = SW.pc();
    if (!(await askConfirm(`Set ${c.name}'s failures back to 0? Note the ${c.fails * SW.XP_PER_FAIL} XP first.`, 'Reset'))) return;
    addLog('track', `${c.name}: ${c.fails} automatic failures = ${c.fails * SW.XP_PER_FAIL} XP`);
    SW.changeFails(c, -c.fails);
    emit();
  },

  toggleMods: () => { ui.swMods = !ui.swMods; }, // the browser opens/closes it; we just remember
  lethal: (el) => { ui.swLethal = el.checked; },
  clearMods: () => { ui.drafts.swHit = ui.drafts.swBonus = ui.drafts.swCrit = ''; ui.swLethal = false; emit(); },

  hit: (el) => rollHit(find('weapons', el), { mod: SW.num(ui.drafts.swHit), target: optional('swEva') }),
  dmg: (el) => rollDmg(find('weapons', el), {
    bonus: SW.num(ui.drafts.swBonus), defense: SW.num(ui.drafts.swDef),
    critMod: SW.num(ui.drafts.swCrit), lethal: !!ui.swLethal,
  }),

  straight: () => check('Straight roll', 0, 'check'),
  check: (el) => { const k = find('checks', el); check(k.name, k.sv, k.kind); },

  editWeapon: (el) => openWeapon(find('weapons', el)),
  editCheck: (el) => openCheck(find('checks', el)),
  newRow: async () => {
    const n = await askText('Which Power?');
    if (n == null) return;
    if (!/^\d+$/.test(n.trim())) return toast('Power is a whole number');
    openRow(+n);
  },
  editRow: (el) => openRow(+el.dataset.power),
  importData: async () => {
    try {
      const file = await openJSON();
      if (file?.format !== 'tabletop-kit-swordworld') throw new Error("That file isn't a Sword World data file.");
      const rows = SW.importPowers(file);
      const { added, kept } = importMonsters(Array.isArray(file.monsters) ? file.monsters : []);
      const built = SWB.importBuilder(file.builder);
      const entries = importLibrary(file.library);
      const lives = ST.importStory(file.story, file.story2);
      const more = importExtras(file.extras);
      const line = importLine(file.line);
      if (!rows && !added && !kept && !built && !entries && !lives && !more && !line) throw new Error('Nothing to import in that file.');
      toast(`${rows} Power rows, ${added} monsters${kept ? ` (kept ${kept} you changed)` : ''}${built ? `, ${built.classes} classes, ${built.feats} feats, ${built.gear} items` : ''}${entries ? `, ${entries} spells and techniques` : ''}${lives ? ', life story tables' : ''}${more ? ', optional rules' : ''}${line ? ", Daemon's Line" : ''}`);
      emit();
    } catch (e) { toast(e.message); }
  },
};

// ---------- editors ----------
const input = (id, label, value, type = 'number') => `<label>${label}<input type="${type}" id="${id}" value="${esc(value ?? '')}"></label>`;
const buttons = (existing) => `<div class="row spread">${existing ? '<button class="danger" data-ed="delete">Delete</button>' : '<span></span>'}<button class="primary" data-ed="save">Save</button></div>`;

/** Wire up Save/Delete. `onSave` returns an error message to stay open. */
function editor(el, onSave, onDelete) {
  el.addEventListener('click', (e) => {
    const act = e.target.closest('[data-ed]')?.dataset.ed;
    if (!act) return;
    if (act === 'delete') onDelete();
    else {
      const problem = onSave();
      if (problem) return toast(problem);
    }
    closeSheet();
    emit();
  });
}

function openWeapon(w) {
  const el = sheet(w ? 'Edit weapon' : 'New weapon or spell', `
    ${input('sw-name', 'Name', w?.name, 'text')}
    <div class="sw-fields">
      ${input('sw-acc', 'Accuracy <span class="small">(total)</span>', w?.acc)}
      ${input('sw-power', 'Power <span class="small">(blank = ask, for guns)</span>', w?.power)}
      ${input('sw-crit', 'Crit Value <span class="small">(blank = never)</span>', w ? w.crit : 10)}
      ${input('sw-extra', 'Extra Damage <span class="small">(total)</span>', w?.extra)}
    </div>
    <label class="toggle"><input type="checkbox" id="sw-fencer" ${w?.fencer ? 'checked' : ''}> I attack with Fencer levels (Crit Value −1)</label>
    <label class="toggle"><input type="checkbox" id="sw-magic" ${w?.magic ? 'checked' : ''}> Magical damage: guns and spells (ignores Defense)</label>
    <p class="muted small">Enter the Crit Value printed in the book. For Accuracy and Extra Damage, use the totals from your sheet.
      For a spell, put your Magic Power in both.</p>
    ${buttons(w)}`);
  const val = (id) => el.querySelector(id).value.trim();
  editor(el, () => {
    if (!val('#sw-name')) return 'Give it a name';
    if (!/^\d*$/.test(val('#sw-power'))) return 'Power is a whole number';
    if (val('#sw-power') === '' && !el.querySelector('#sw-magic').checked) return 'Enter its Power';
    SW.putItem('weapons', {
      id: w?.id, name: val('#sw-name'), power: val('#sw-power') === '' ? null : SW.num(val('#sw-power')),
      crit: val('#sw-crit') === '' ? null : SW.num(val('#sw-crit')),
      acc: SW.num(val('#sw-acc')), extra: SW.num(val('#sw-extra')),
      fencer: el.querySelector('#sw-fencer').checked, magic: el.querySelector('#sw-magic').checked,
      ...(w?.hpCost ? { hpCost: w.hpCost } : {}),
    });
  }, () => SW.removeItem('weapons', w.id));
}

function openCheck(k) {
  const el = sheet(k ? 'Edit check' : 'New check', `
    ${input('sw-name', 'Name', k?.name, 'text')}
    ${input('sw-sv', 'Standard Value <span class="small">(class level + ability modifier)</span>', k?.sv)}
    <label>Type<select id="sw-kind">${Object.entries(SW.KINDS).map(([id, label]) => `<option value="${id}" ${k?.kind === id ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
    ${buttons(k)}`);
  editor(el, () => {
    const name = el.querySelector('#sw-name').value.trim();
    if (!name) return 'Give it a name';
    SW.putItem('checks', { id: k?.id, name, sv: SW.num(el.querySelector('#sw-sv').value), kind: el.querySelector('#sw-kind').value });
  }, () => SW.removeItem('checks', k.id));
}

function openRow(power) {
  const row = SW.powerRow(power) || [];
  const el = sheet(`Power ${power}`, `
    <p class="muted small">The ten numbers from this Power's line in your book, for 2d rolls of 3 to 12.</p>
    <label>Paste all ten<input type="text" id="sw-paste" inputmode="numeric" autocomplete="off"></label>
    <div class="sw-row-grid">${Array.from({ length: 10 }, (_, i) => `<label>${i + 3}<input type="number" min="0" data-cell value="${row[i] ?? ''}"></label>`).join('')}</div>
    ${buttons(false)}`);
  const cells = [...el.querySelectorAll('[data-cell]')];
  el.querySelector('#sw-paste').addEventListener('input', (e) => {
    const nums = SW.parseRow(e.target.value);
    if (nums) cells.forEach((c, i) => { c.value = nums[i]; });
  });
  editor(el, () => {
    try { SW.setPowerRow(power, cells.map((c) => (c.value === '' ? NaN : Number(c.value)))); }
    catch (e) { return e.message; }
  });
}

/** The Characters tab (v0.8.72) and the Fight tab (v0.8.62). homeOf() says which screen is where. */
export const charsTab = { title: 'Characters', visible, render: renderChars, actions, onChange };
export const fightTab = { title: 'Fight', visible, render: fightView.render, actions, onChange };
