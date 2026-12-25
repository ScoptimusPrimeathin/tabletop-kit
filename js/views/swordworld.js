// =============================================================
// views/swordworld.js — the Sword World tab (Settings → Game modules)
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
import { importBuilder } from '../swbuilder.js';
import * as monView from './swmonsters.js';
import * as buildView from './swbuilder.js';

export const title = 'Sword World';
export const visible = () => gameOn('swordworld');

const d = (key) => esc(ui.drafts[key] ?? '');
const field = (key, label, hint = '') => `<label>${label}
  <input type="number" inputmode="numeric" data-draft="${key}" value="${d(key)}" placeholder="${hint}"></label>`;

const TABS = [['rolls', '⚔️ Rolls'], ['sheet', '📜 Characters'], ['monsters', '👹 Monsters']];

export function render() {
  const tab = ui.swTab || 'rolls';
  return `<div class="segmented">${TABS.map(([id, label]) => `<button class="${id === tab ? 'on' : ''}" data-act="swTab" data-id="${id}">${label}</button>`).join('')}</div>
  ${tab === 'monsters' ? monView.render() : tab === 'sheet' ? buildView.render() : renderRolls()}`;
}

/** Fields that react as soon as they change (called by app.js). */
export const onChange = (el) => { monView.onChange(el); buildView.onChange(el); };

function renderRolls() {
  const p = SW.play();
  const c = SW.pc();
  return `
  <section class="card">
    <div class="chip-row">
      ${p.pcs.map((x) => `<button class="chip ${x.id === c.id ? 'primary' : ''}" data-act="pickPc" data-id="${x.id}">${esc(x.name)}</button>`).join('')}
      <button class="chip ghost" data-act="addPc">＋ Character</button>
    </div>
    <div class="counter">
      <span class="cname">Automatic failures <span class="muted small">${SW.XP_PER_FAIL} XP each</span></span>
      <button class="round" data-act="fail" data-d="-1" aria-label="One fewer">−</button>
      <span class="cval">${c.fails}</span>
      <button class="round" data-act="fail" data-d="1" aria-label="One more">＋</button>
    </div>
    <div class="row spread"><span>XP from failures: <b>${c.fails * SW.XP_PER_FAIL}</b></span>
      <span><button class="chip" data-act="resetFails" ${c.fails ? '' : 'disabled'}>Reset</button>
      <button class="chip" data-act="renamePc">Rename</button>
      ${p.pcs.length > 1 ? '<button class="chip" data-act="rmPc">Delete</button>' : ''}</span></div>
  </section>

  ${resultCard(ui.results.swordworld)}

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
      ${c.checks.map((k) => `<span class="chip fav"><button data-act="check" data-id="${k.id}">🎲 ${esc(k.name)} ${SW.signed(k.sv)}</button><button class="x" data-act="editCheck" data-id="${k.id}" aria-label="Edit ${esc(k.name)}">✎</button></span>`).join('')}
      <button class="chip ghost" data-act="editCheck">＋ Check</button>
    </div>
  </section>

  ${powersCard()}`;
}

function weaponRow(w) {
  const crit = SW.weaponCrit(w);
  const hasRow = SW.powerRow(w.power);
  return `<div class="sw-weapon">
    <div class="row spread"><b>${esc(w.name)}</b><button class="icon-btn" data-act="editWeapon" data-id="${w.id}" aria-label="Edit ${esc(w.name)}">✎</button></div>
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

// ---------- results ----------
const dice = (r) => `[${r.dice[0]}, ${r.dice[1]}]`;

function resultCard(r) {
  if (!r) return '<section class="card result-card empty muted">Tap a weapon or check to roll.</section>';
  const w = r.weaponId && SW.pc().weapons.find((x) => x.id === r.weaponId);
  return `<section class="card result-card" aria-live="polite">
    <div class="muted">${esc(r.label)}</div>
    <div class="big-number">${r.big}</div>
    ${r.answer ? `<div class="answer ${r.good ? 'yes' : 'no'}">${esc(r.answer)}</div>` : ''}
    <div class="breakdown">${r.lines.map(esc).join('<br>')}</div>
    ${w && (w.power == null || SW.powerRow(w.power)) ? `<button class="primary wide" data-act="dmg" data-id="${w.id}">💥 Roll damage</button>` : ''}
  </section>`;
}

function show(result) {
  ui.results.swordworld = result;
  addLog('dice', `${result.label} → ${result.big}${result.answer ? ` (${result.answer})` : ''}`, result.lines.join('\n'));
  document.getElementById('main').scrollTop = 0; // the result is near the top
}

const XP_LINE = `Double 1s: +${SW.XP_PER_FAIL} XP`;

function showCheck(name, r, { sv, mod, target, kind }, weaponId) {
  const what = kind === 'contest' ? 'Evasion' : 'target';
  const answer = r.auto === 'failure' ? 'Automatic failure'
    : r.auto === 'success' ? 'Automatic success'
      : r.success == null ? '' : weaponId ? (r.success ? 'Hit' : 'Miss') : (r.success ? 'Success' : 'Failure');
  const lines = [`${dice(r)} ${SW.signed(sv)}${mod ? ` ${SW.signed(mod)}` : ''}${r.auto === 'success' ? ' +5 (double 6s)' : ''}${target == null ? '' : ` vs ${weaponId ? what : 'target'} ${target}`}`];
  if (r.auto === 'failure') lines.push(XP_LINE);
  show({
    label: name, big: r.value, answer, good: r.success, lines,
    weaponId: weaponId && r.success !== false ? weaponId : null,
  });
}

/** Text box → number, or null when left blank. */
const optional = (key) => (String(ui.drafts[key] ?? '').trim() === '' ? null : SW.num(ui.drafts[key]));

function doCheck(name, sv, kind) {
  const opts = { sv, kind, mod: SW.num(ui.drafts.swMod), target: optional('swTarget') };
  showCheck(name, SW.rollCheck(SW.pc(), opts), opts);
}

const find = (list, el) => SW.pc()[list].find((x) => x.id === el.dataset.id);

export const actions = {
  ...monView.actions,
  ...buildView.actions,
  swTab: (el) => { ui.swTab = el.dataset.id; ui.monId = null; ui.swbEdit = false; document.getElementById('main').scrollTop = 0; emit(); },
  pickPc: (el) => { SW.play().active = el.dataset.id; ui.results.swordworld = null; ui.swbEdit = false; save('swPlay'); emit(); },
  addPc: async () => {
    const name = (await askText('Character name'))?.trim();
    if (name) { SW.addPc(name); ui.results.swordworld = null; emit(); }
  },
  renamePc: async () => {
    const c = SW.pc();
    const name = (await askText('Character name', c.name))?.trim();
    if (name) { c.name = name; if (c.build) c.build.updatedAt = Date.now(); save('swPlay'); emit(); }
  },
  rmPc: async () => {
    const c = SW.pc();
    if (!(await askConfirm(`Delete ${c.name} with their ${c.build ? 'sheet, ' : ''}weapons and checks?`, 'Delete'))) return;
    SW.removePc(c.id);
    ui.results.swordworld = null;
    emit();
  },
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

  hit: (el) => {
    const w = find('weapons', el);
    const opts = { sv: w.acc, kind: 'contest', mod: SW.num(ui.drafts.swHit), target: optional('swEva') };
    showCheck(`${w.name}: Accuracy`, SW.rollCheck(SW.pc(), opts), opts, w.id);
  },
  dmg: async (el) => {
    const w = find('weapons', el);
    let power = w.power;
    if (power == null) { // a gun: the bullet spell sets the Power
      const typed = await askText('Power of the bullet', w.lastPower ?? '');
      if (typed == null) return;
      power = SW.num(typed, null);
      if (!SW.powerRow(power)) return toast(`No Power ${typed.trim() || '?'} row saved`);
      w.lastPower = power;
    }
    const o = {
      bonus: SW.num(ui.drafts.swBonus), defense: SW.num(ui.drafts.swDef),
      critMod: SW.num(ui.drafts.swCrit), lethal: !!ui.swLethal, power,
    };
    const r = SW.rollDamage(SW.pc(), w, o);
    const lines = r.rolls.map((x) => `${dice(x)} = ${x.sum}${o.lethal && x.sum !== x.dice[0] + x.dice[1] ? ' (Lethal Strike)' : ''} → ${x.value}${x.crit ? '  CRITICAL' : ''}`);
    if (r.fumble) lines.push('No damage.', XP_LINE);
    else {
      lines.push(`${r.table} ${SW.signed(w.extra)} extra${o.bonus ? ` ${SW.signed(o.bonus)} bonus` : ''} = ${r.total}`);
      if (o.defense) lines.push(w.magic ? 'Magical damage ignores Defense' : `− ${o.defense} Defense = ${r.applied}`);
    }
    const crits = r.rolls.filter((x) => x.crit).length;
    show({
      label: `${w.name}: damage`, big: r.applied, lines,
      answer: r.fumble ? 'Double 1s' : crits ? `Critical${crits > 1 ? ` ×${crits}` : ''}` : '', good: !r.fumble,
    });
  },

  straight: () => doCheck('Straight roll', 0, 'check'),
  check: (el) => { const k = find('checks', el); doCheck(k.name, k.sv, k.kind); },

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
      const built = importBuilder(file.builder);
      if (!rows && !added && !kept && !built) throw new Error('Nothing to import in that file.');
      toast(`${rows} Power rows, ${added} monsters${kept ? ` (kept ${kept} you changed)` : ''}${built ? `, ${built.classes} classes, ${built.feats} feats, ${built.gear} items` : ''}`);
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
