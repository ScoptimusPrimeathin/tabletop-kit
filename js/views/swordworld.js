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
import { esc, toast, sheet, closeSheet, askConfirm, askText } from '../ui.js';
import { gameOn } from '../games.js';
import * as SW from '../swordworld.js';
import * as SWB from '../swbuilder.js';
import { firstImport, actions as dataActions } from './swdata.js';
import * as checksView from './swchecks.js';
import * as gmView from './swgm.js';
import { formCard, actions as formActions } from './swforms.js';
import { resultBar, doCheck, rollHit, rollDmg, actions as rollActions } from './swrolls.js';
import * as playView from './swplay.js';
import * as libView from './swlibrary.js';
import * as storyView from './swstory.js';
import * as monView from './swmonsters.js';
import * as buildView from './swbuilder.js';
import * as extraView from './swextras.js';

import { actions as fieldActions, fieldCards } from './swfield.js';
import { actions as cardActions } from './swcards.js';
import * as daemonView from './swdaemon.js';
import * as abyssView from './swabyss.js';
import * as upgradeView from './swupgrade.js';
import { actions as trapActions } from './swtraps.js';
import * as planView from './swplan.js';
import { pcMenuChip, openPcMenu, rename } from './swpc.js';
import { arcaneCard, actions as arcaneActions } from './swarcane.js';
import { favCard, star, actions as favActions } from './swfavs.js';
import * as questView from './swquest.js';
import { actions as lineActions } from './swline.js';
import * as fightView from './swfight.js';
import { openBooks } from './swbooks.js';
import { lootCard, actions as lootActions } from './swloot.js';
import * as bagView from './swbag.js';
import * as gearView from './swgear.js';
import * as alongView from './swalong.js';
import { actions as useActions } from './swuse.js';
import { fairyCard, actions as fairyActions } from './swfairy.js';
import { madeCard, actions as madeActions } from './swmade.js';
import { openPlace } from './places.js';
import * as arenaView from './swarena.js';
import * as worldView from './swworld.js';
import * as disgraceView from './swdisgrace.js';
import { actions as handActions } from './swhand.js';

export const title = 'Sword World';
export const visible = () => gameOn('swordworld');

const d = (key) => esc(ui.drafts[key] ?? '');
const field = (key, label, hint = '') => `<label>${label}
  <input type="number" inputmode="numeric" data-draft="${key}" value="${d(key)}" placeholder="${hint}"></label>`;

// ---------- which of the three tabs ----------
/** The main tabs of this game (v0.8.72). ui.swTab names the screen, and each screen lives in one of them. */
export const HOMES = ['chars', 'swordworld', 'fight'];
const CHARS = [['rolls', '⚔️ Rolls'], ['skills', '✨ Skills'], ['gear', '🎒 Gear'], ['profile', '📜 Profile']];
const ALIAS = { sheet: 'profile', bag: 'gear' }; // names older code uses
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
  const part = ALIAS[ui.swTab] || ui.swTab;
  const tab = CHARS.some(([id]) => id === part) ? part : 'rolls';
  last.chars = tab;
  const playing = c.build?.done && SWB.book() && !(tab !== 'rolls' && ui.swbEdit);
  const who = `<div class="sw-who"><div class="sw-pcs">${SW.party().map((x) => `<button class="chip ${x.id === c.id ? 'primary' : ''}" data-act="pickPc" data-id="${x.id}">${esc(x.name)}</button>`).join('')}<button class="chip ghost" data-act="${SWB.book() ? 'swbNew' : 'addPc'}" aria-label="New character">＋</button></div>${pcMenuChip(c)}</div>`;
  return `<div class="sw-screen"><div class="sw-pin ${playing ? 'stay' : ''}">${who}${playing ? playView.pinned(c) : ''}${segments(CHARS, tab)}</div>
  ${tab === 'rolls' ? renderRolls() : buildView.render(tab)}
  ${resultBar(ui.results.swordworld)}</div>`;
}

/** Fields that react as soon as they change (called by app.js). */
export const onChange = (el) => { monView.onChange(el); buildView.onChange(el); storyView.onChange(el); extraView.onChange(el); questView.onChange(el); daemonView.onChange(el); planView.onChange(el); fightView.onChange(el); arenaView.onChange(el); };

/** Rolls: attacks and checks first, then what a day brings. Two columns where there is room. */
function renderRolls() {
  const c = SW.pc();
  const d = c.build?.done && SWB.book() ? SWB.derive(c.build) : null;
  const known = new Set((d?.attacks || []).map((a) => `s-${a.key}`)); // the sheet can explain these
  return `${fightView.fightCard()}${lootCard()}${firstImport()}
  <div class="sw-cols"><div>
  ${favCard(c, true)}
  <section class="card">
    <h3>Attacks</h3>
    <div class="sw-fields">
      ${field('swEva', "Target's Evasion", 'just roll')}
      ${field('swDef', "Target's Defense", '0')}
    </div>
    <details class="help" ${ui.swMods ? 'open' : ''}><summary data-act="toggleMods">Bonuses for this attack</summary>
      <div class="sw-fields">
        ${field('swHit', 'Accuracy bonus', '0')}
        ${field('swBonus', 'Damage bonus', '0')}
        ${field('swCrit', 'Crit Value change', '0')}
      </div>
      <label class="toggle"><input type="checkbox" data-act="lethal" ${ui.swLethal ? 'checked' : ''}> Lethal Strike I (rolls of 3–11 count as 1 higher)</label>
      <button class="chip" data-act="clearMods">Clear these</button>
    </details>
    ${c.weapons.length ? '' : '<p class="muted small">Add a weapon with the numbers from your character sheet.</p>'}
    ${c.weapons.map((w) => weaponRow(w, known)).join('')}
    ${d ? d.attacks.filter((a) => a.why && !c.build.free).map((a) => `<p class="small"><button class="swb-link" data-act="swbAttack" data-id="${esc(a.key)}"><b>${esc(a.name)}</b></button><br><span class="warn">${esc(a.why)}</span></p>`).join('') : ''}
    <button class="wide" data-act="editWeapon">＋ Weapon or damage spell</button>
  </section>
  </div><div>
  ${checksView.card(c, d)}
  ${d ? playView.vitals(c) + formCard(c) + fieldCards(c) + fairyCard(c) + daemonView.daemonCard(c) + madeCard(c) + arcaneCard(c) + abyssView.abyssCards(c) : ''}
  ${alongView.strip()}
  ${storyView.graceCard(c)}
  ${d ? '' : failsCard(c)}
  </div></div>`;
}

/** Automatic failures of a character without a sheet. With one they are on Profile. */
const failsCard = (c) => `<section class="card">${playView.failsRow(c)}</section>`;

function weaponRow(w, known) {
  const crit = SW.weaponCrit(w);
  const hasRow = SW.powerRow(w.power);
  return `<div class="sw-weapon">
    <div class="row spread">${known.has(w.id) ? `<button class="swb-link" data-act="swbAttack" data-id="${esc(w.id.slice(2))}" aria-label="${esc(w.name)}: where the numbers come from"><b>${esc(w.name)}</b></button>` : `<b>${esc(w.name)}</b>`}<span>${star('weapon', w.id, w.name, 'icon-btn')}<button class="icon-btn" data-act="editWeapon" data-id="${w.id}" aria-label="Edit ${esc(w.name)}">✎</button></span></div>
    <div class="muted small">Accuracy ${w.acc} · ${w.power == null ? 'Power from the bullet' : `Power ${w.power}`} · Crit ${crit ?? 'never'} · Extra ${SW.signed(w.extra)}${w.magic ? ' · magical' : ''}</div>
    <div class="row"><button class="grow" data-act="hit" data-id="${w.id}">🎯 Accuracy</button>
      ${hasRow || w.power == null ? `<button class="grow" data-act="dmg" data-id="${w.id}">💥 Damage</button>`
        : `<button class="grow" data-act="editRow" data-power="${w.power}">Add Power ${w.power} row</button>`}</div>
  </div>`;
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
  ...fieldActions, ...cardActions,
  ...daemonView.actions,
  ...abyssView.actions,
  ...upgradeView.actions,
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
  ...bagView.actions, ...gearView.actions,
  ...fairyActions,
  ...madeActions,
  ...arenaView.actions,
  ...worldView.actions,
  ...disgraceView.actions,
  ...handActions,
  ...dataActions,
  ...checksView.actions, ...gmView.actions,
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
  skill: (el) => { const k = checksView.of(SW.pc(), el.dataset.id); if (k.no) return toast(k.no); gmView.rollSkill(k); },
  check: (el) => { const k = find('checks', el); check(k.name, k.sv, k.kind); },

  editWeapon: (el) => openWeapon(find('weapons', el)),
  editCheck: (el) => openCheck(find('checks', el)),
};

// ---------- editors ----------
checksView.wire({ favorite: actions.fav, roll: actions.skill });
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

/** The Characters tab (v0.8.72) and the Fight tab (v0.8.62). homeOf() says which screen is where. */
gearView.wire(actions);
worldView.wire({
  go: (sec, filters) => { actions.libSec({ dataset: { id: sec } }); Object.assign(ui.drafts, filters); document.getElementById('main').scrollTop = 0; emit(); },
  openCard: (sec, id) => { if (sec === 'places') openPlace(id); else { ui.tab = 'npcs'; Object.assign(ui.drafts, { npcSub: 'people', npcOpen: id, npcTalk: false }); document.getElementById('main').scrollTop = 0; emit(); } },
});
export const charsTab = { title: 'Characters', visible, render: renderChars, actions, onChange };
export const fightTab = { title: 'Fight', visible, render: fightView.render, actions, onChange };
