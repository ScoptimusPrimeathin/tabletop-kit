// =============================================================
// views/swmonsters.js — Sword World tab → Monsters
// -------------------------------------------------------------
// The list, one monster's page, Monster Knowledge rolls and the
// monster creator. Rules and data live in ../swmonsters.js.
// =============================================================

import { state, ui, save, emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, richText, toast, sheet, closeSheet, askConfirm } from '../ui.js';
import { pick } from '../rng.js';
import * as SW from '../swordworld.js';
import * as M from '../swmonsters.js';
import { offHint } from './swbooks.js';
import { moodCard, moodChange } from './swtactics.js';

const PAGE = 40; // rows shown before "Show more"
const show = (n) => (n == null ? '—' : n);
const top = () => { document.getElementById('main').scrollTop = 0; };

// ---------- list ----------
const filters = () => ({
  q: ui.drafts.monQ || '', type: ui.drafts.monType || '', mine: !!ui.monMine,
  min: ui.drafts.monMin ? SW.num(ui.drafts.monMin, null) : null,
  max: ui.drafts.monMax ? SW.num(ui.drafts.monMax, null) : null,
});

export function render() {
  const m = ui.monId && M.byId(ui.monId);
  return m ? page(m) : list();
}

function list() {
  if (!M.monsters().length) {
    return `<section class="card"><h3>No monsters yet</h3>
      <p class="muted small">Import your private Sword World file, or make your own.</p>
      <div class="row"><button class="grow" data-act="importData">Import file</button><button class="grow" data-act="newMonster">＋ Make one</button></div></section>`;
  }
  const found = M.search(filters());
  const shown = found.slice(0, ui.monShown || PAGE);
  const level = (key, label) => `<label>${label}<input type="number" inputmode="numeric" min="1" data-draft="${key}" data-rerender value="${esc(ui.drafts[key] || '')}"></label>`;
  return `
  <section class="card">
    <div class="row"><input type="search" placeholder="Name, type or habitat" aria-label="Search monsters" data-draft="monQ" data-rerender value="${esc(ui.drafts.monQ || '')}"></div>
    <div class="sw-fields">
      <label>Type<select data-draft="monType" data-rerender><option value="">All</option>${M.TYPES.map((t) => `<option ${ui.drafts.monType === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      ${level('monMin', 'Level from')}${level('monMax', 'Level to')}
    </div>
    <div class="chip-row">
      <button class="chip ${ui.monMine ? 'primary' : ''}" data-act="monMine">Only mine</button>
      <button class="chip" data-act="randomMonster" ${found.length ? '' : 'disabled'}>🎲 Pick one</button>
      <button class="chip" data-act="clearFilters">Clear</button>
      <button class="chip ghost" data-act="newMonster">＋ Make a monster</button>
    </div>
    <label class="toggle"><input type="checkbox" data-act="gmView" ${SW.play().gmView ? 'checked' : ''}> Show all stats <span class="muted small">(this campaign; no knowledge rolls needed)</span></label>
  </section>
  <section class="card">
    <h3>${found.length} monster${found.length === 1 ? '' : 's'}</h3>
    ${shown.map((m) => `<button class="mon-row" data-act="openMonster" data-id="${esc(m.id)}">
      <span class="mon-level">${show(m.level)}</span>
      <span class="grow"><b>${esc(m.name)}</b><br><span class="muted small">${esc(m.type)}${m.custom ? ' · mine' : ''}${m.habitat ? ` · ${esc(m.habitat)}` : ''}</span></span>
      <span class="muted small">${M.statsKnown(m) ? '✓' : '?'}</span></button>`).join('')}
    ${found.length > shown.length ? `<button class="wide" data-act="moreMonsters">Show more (${found.length - shown.length})</button>` : ''}
    ${offHint()}
  </section>`;
}

// ---------- one monster ----------
/** A monster's description. It needs no knowledge check. */
const descHTML = (m) => `<p>${richText(m.desc)}</p>`;
/** The same as a pop-up, for the fight screen. */
export const openDesc = (m) => sheet(m.name, `${descHTML(m)}${m.src ? `<p class="muted small">${esc(m.src)}</p>` : ''}`);
/** A button for it, or nothing when there is no description. */
export const descButton = (m) => (m?.desc ? `<button class="chip small" data-act="monDesc" data-id="${esc(m.id)}" aria-label="Description of ${esc(m.name)}">📖 Description</button>` : '');

function page(m) {
  const stats = M.statsKnown(m);
  const last = ui.monRoll?.id === m.id ? ui.monRoll : null;
  return `
  <div class="row spread"><button data-act="closeMonster">← ${{ quest: 'Quest', fight: 'Fight', job: 'Job' }[ui.monFrom] || 'Monsters'}</button>
    ${stats ? `<span><button class="chip" data-act="editMonster" data-id="${esc(m.id)}">Edit</button>
      <button class="chip" data-act="copyMonster" data-id="${esc(m.id)}">Copy and change</button></span>` : ''}</div>
  <section class="card">
    <h3>${esc(m.name)} <span class="muted">Level ${show(m.level)}</span></h3>
    <p class="muted small">${esc(m.type)}${m.src ? ` · ${esc(m.src)}` : ''}${m.custom ? ' · made by you' : m.edited ? ' · changed by you' : ''}</p>
    ${stats ? '' : '<p>You haven\'t identified this monster yet.</p>'}
    ${last ? `<div class="potion-check"><b>${esc(last.text)}</b><br><span class="muted small">${esc(last.detail)}</span></div>` : ''}
    ${stats && M.weakKnown(m) ? '' : knowledge(m, stats)}
  </section>
  ${description(m)}
  ${moodCard(m)}
  ${stats ? details(m) : ''}`;
}

const PLURAL = { Undead: 'undead', Construct: 'constructs', Magitech: 'magitech', Fairy: 'fairies' };
/** What all monsters of its type share, which the books leave off the single monster. */
export function sharedHTML(m) {
  const t = M.traits(m);
  return t ? `${t.list.map(([name, x]) => `<p class="small"><b>${esc(name)}</b><br>${esc(x)}</p>`).join('')}<p class="muted small">${esc(t.src)}. Its own skills count first where they say something else.</p>` : '';
}
/** 'All undead' */
export const sharedTitle = (m) => `All ${PLURAL[m.type]}`;

function description(m) {
  if (m.desc) return `<section class="card"><h3>Description</h3>${descHTML(m)}</section>`;
  return m.custom || m.swarm ? '' : '<p class="muted small">No description yet. Import your newest private Sword World file (Settings, Sword World), or write one with Edit.</p>';
}

function knowledge(m, stats) {
  const c = SW.pc();
  if (stats && m.weak == null) return '<p class="muted small">No Weakness value is given for this monster.</p>';
  return `<div class="sw-fields">
      <label>${esc(c.name)}: Standard Value<input type="number" data-know="sv" value="${c.know?.sv ?? ''}" placeholder="0"></label>
      <label>Bonus or penalty<input type="number" data-draft="monMod" value="${esc(ui.drafts.monMod || '')}" placeholder="0"></label>
    </div>
    <label class="toggle"><input type="checkbox" data-know="sage" ${c.know?.sage ? 'checked' : ''}> Has Sage levels (needed to find a Weak Point)</label>
    ${M.triedNow(m) ? '<p class="muted small">You already rolled for this monster this session.</p>' : ''}
    ${m.type === 'Fairy' && c.build?.classes?.['Fairy Tamer'] && !stats && !M.isOlden(m) ? `<p class="small">A Fairy Tamer knows this one without a roll, so use Reveal without rolling (Core Rulebook II, p. 398).</p>` : ''}
    ${m.rep == null ? '<p class="muted small">No Reputation value is given, so reveal it by hand.</p>' : `<button class="primary wide" data-act="knowledge" data-id="${esc(m.id)}">🎲 Monster Knowledge${stats ? ' for its Weak Point' : ''}</button>`}
    <button class="wide" data-act="revealMonster" data-id="${esc(m.id)}">Reveal without rolling</button>`;
}

function details(m) {
  const val = (n) => (n == null ? '—' : `${n} (${M.fixed(n)})`);
  const line = (label, v) => (v || v === 0 ? `<div><span class="muted">${label}</span> ${esc(v)}</div>` : '');
  const weak = M.weakKnown(m);
  return `
  <section class="card">
    <p class="muted small">Numbers in brackets are Fixed Values.</p>
    <div class="mon-scroll"><table class="mon-table">
      <tr><th>Attack</th><th>Acc.</th><th>Damage</th><th>Evasion</th><th>Def.</th><th>HP</th><th>MP</th></tr>
      ${m.parts.map((p) => `<tr><td>${esc(p.attack || '—')}${p.name ? `<br><span class="muted small">${esc(p.name)}</span>` : ''}${p.qty > 1 ? ` ×${p.qty}` : ''}</td>
        <td>${val(p.acc)}</td><td>${p.dmg == null ? '—' : `2d${p.dmg ? SW.signed(p.dmg) : ''}`}</td><td>${val(p.eva)}</td><td>${show(p.def)}</td><td>${show(p.hp)}</td><td>${show(p.mp)}</td></tr>`).join('')}
    </table></div>
    ${line('Main section:', m.main)}
    <div class="chip-row">${m.parts.map((p, i) => (p.eva == null ? '' : `<button class="chip" data-act="targetPart" data-id="${esc(m.id)}" data-i="${i}">🎯 Attack ${esc(p.name || 'it')}</button>`)).join('')}</div>
  </section>
  <section class="card mon-lines">
    ${line('Weak Point:', weak ? m.weakPoint || 'None' : 'not found this session')}
    ${line('Reputation / Weakness:', `${show(m.rep)} / ${show(m.weak)}`)}
    ${line('Initiative:', show(m.init))}
    ${line('Movement:', m.move)}
    ${line('Fortitude:', val(m.fort))}${line('Willpower:', val(m.will))}
    ${line('Intellect:', m.intellect)}${line('Perception:', m.perception)}${line('Disposition:', m.disposition)}
    ${line('Soulscars:', m.soulscars)}${line('Language:', m.language)}${line('Habitat:', m.habitat)}
    ${m.note ? `<p class="notice-text small">${esc(m.note)}</p>` : ''}
  </section>
  ${m.skills ? `<section class="card"><h3>Unique Skills</h3>${skills(m.skills)}</section>` : ''}
  ${M.traits(m) ? `<section class="card"><h3>${sharedTitle(m)}</h3>${sharedHTML(m)}</section>` : ''}
  ${m.loot.length ? `<section class="card mon-lines"><h3>Loot</h3>${m.loot.map(([r, item]) => `<div><span class="muted">${esc(r)}</span> ${esc(item)}</div>`).join('')}</section>` : ''}
  ${m.about?.length ? `<section class="card"><h3>About it</h3>${m.about.map(([t, text]) => `<details class="ref"><summary><b>${esc(t)}</b></summary><p class="small">${esc(text).replace(/\n/g, '<br>')}</p></details>`).join('')}</section>` : ''}
  <button class="danger wide" data-act="rmMonster" data-id="${esc(m.id)}">Delete from library</button>`;
}

/** Lines starting with a skill mark are headings; ● names a section. */
const skills = (t) => t.split('\n').map((l) => (/^●/.test(l) ? `<h4>${esc(l.slice(1).trim())}</h4>`
  : /^[◯〇○►▶⏩🗨△]/u.test(l) ? `<div class="mon-skill"><b>${esc(l)}</b></div>` : `<div class="small">${richText(l)}</div>`)).join('');

// ---------- taps ----------
const get = (el) => M.byId(el.dataset.id);

export const actions = {
  openMonster: (el) => { ui.monFrom = null; ui.monId = el.dataset.id; ui.monScroll = document.getElementById('main').scrollTop; ui.monRoll = null; top(); emit(); },
  monDesc: (el) => { openDesc(get(el)); },
  closeMonster: () => {
    ui.monId = null;
    if (ui.monFrom === 'job') { ui.tab = 'jobs'; ui.swTab = 'rolls'; ui.monFrom = null; }
    else if (ui.monFrom) { ui.swTab = ui.monFrom; ui.monFrom = null; }
    emit();
    // Back to where you were in the list, once it has been drawn.
    requestAnimationFrame(() => { document.getElementById('main').scrollTop = ui.monScroll || 0; });
  },
  moreMonsters: () => { ui.monShown = (ui.monShown || PAGE) + PAGE; emit(); },
  monMine: () => { ui.monMine = !ui.monMine; emit(); },
  clearFilters: () => { for (const k of ['monQ', 'monType', 'monMin', 'monMax']) ui.drafts[k] = ''; ui.monMine = false; ui.monShown = PAGE; emit(); },
  randomMonster: () => { ui.monId = pick(M.search(filters())).id; ui.monScroll = 0; ui.monRoll = null; top(); emit(); },
  gmView: (el) => { SW.play().gmView = el.checked; save('swPlay'); emit(); },

  knowledge: (el) => {
    const m = get(el);
    const c = SW.pc();
    const mod = SW.num(ui.drafts.monMod);
    const r = M.rollKnowledge(c, m, mod);
    const result = r.weak ? 'Identified, with its Weak Point' : r.stats ? 'Identified' : r.auto === 'failure' ? 'Automatic failure' : 'Not identified';
    const detail = `[${r.dice[0]}, ${r.dice[1]}] ${SW.signed(r.sv)}${mod ? ` ${SW.signed(mod)}` : ''}${SW.tiredText(r)}${r.auto === 'success' ? ' +5 (double 6s)' : ''} = ${r.value} vs Reputation ${m.rep}, Weakness ${show(m.weak)}${r.auto === 'failure' ? `. Double 1s: +${SW.XP_PER_FAIL} XP` : ''}`;
    ui.monRoll = { id: m.id, text: result, detail };
    addLog('dice', `${SW.party().length > 1 ? `${SW.pc().name}, ` : ''}Monster Knowledge: ${m.name} → ${r.value} (${result})`, detail);
  },
  revealMonster: (el) => { M.reveal(get(el), { stats: true, weak: true }); emit(); },
  targetPart: (el) => {
    const m = get(el);
    const p = m.parts[+el.dataset.i];
    ui.drafts.swEva = String(M.fixed(p.eva));
    ui.drafts.swDef = String(p.def ?? 0);
    ui.swTab = 'rolls';
    toast(`Target: ${m.name}${p.name ? ` (${p.name})` : ''}`);
    top();
    emit();
  },
  rmMonster: async (el) => {
    const m = get(el);
    if (!(await askConfirm(`Delete ${m.name} from the library for all campaigns?${m.custom ? '' : ' Importing your file again brings it back.'}`, 'Delete'))) return;
    M.removeMonster(m.id);
    ui.monId = null;
    emit();
  },
  newMonster: () => openEditor(null),
  editMonster: (el) => openEditor(get(el)),
  copyMonster: (el) => {
    const m = get(el);
    openEditor({ ...structuredClone(m), id: '', name: `${m.name} (copy)`, src: '', custom: true, edited: false });
  },
};

/** Fields that save as soon as they change (called from the tab's onChange). */
export function onChange(el) {
  moodChange(el);
  const key = el.dataset.know;
  if (!key) return;
  const c = SW.pc();
  c.know = { sv: 0, sage: false, ...c.know, [key]: key === 'sage' ? el.checked : SW.num(el.value) };
  delete c.know.from; // typed by hand now, so a character sheet leaves it alone
  save('swPlay');
}

// ---------- creator / editor ----------
const PART_LABELS = { acc: 'Accuracy', dmg: 'Damage 2d+', eva: 'Evasion', def: 'Defense', hp: 'HP', mp: 'MP' };
const box = (name, label, value, type = 'number') => `<label>${label}<input type="${type}" data-f="${name}" value="${esc(value ?? '')}"></label>`;
const choice = (name, label, options, value) => `<label>${label}<select data-f="${name}"><option value=""></option>${options.map((o) => `<option ${o === value ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`;

const partHTML = (p = {}) => `<div class="mon-part">
  <div class="row spread"><b>Section</b><button class="icon-btn" data-ed="rmPart" aria-label="Remove section">✕</button></div>
  <div class="sw-fields">${box('name', 'Section name', p.name, 'text')}${box('attack', 'Attack', p.attack, 'text')}${box('qty', 'How many', p.qty ?? 1)}
    ${M.PART_NUMBERS.map((k) => box(k, PART_LABELS[k], p[k])).join('')}</div></div>`;

function openEditor(m) {
  const isNew = !m?.id;
  const el = sheet(isNew ? 'Make a monster' : `Edit ${m.name}`, `
    <div data-main>
      ${box('name', 'Name', m?.name, 'text')}
      <div class="sw-fields">${box('level', 'Level', m?.level)}${choice('type', 'Type', M.TYPES, m?.type)}</div>
      <button class="wide" data-ed="typical">Fill blanks with typical numbers for this level</button>
      <p class="muted small" data-hint>Typical numbers are the middle values of your books' monsters, not a rule from the book. Accuracy, Evasion, Fortitude and
        Willpower are Standard Values, without the +7. Leave anything unknown blank.</p>
      <div data-parts>${(m?.parts?.length ? m.parts : [{}]).map(partHTML).join('')}</div>
      <button class="wide" data-ed="addPart">＋ Another section</button>
      ${box('main', 'Main section <span class="small">(if it has several)</span>', m?.main, 'text')}
      <div class="sw-fields">
        ${box('init', 'Initiative', m?.init)}${box('fort', 'Fortitude', m?.fort)}${box('will', 'Willpower', m?.will)}
        ${box('rep', 'Reputation', m?.rep)}${box('weak', 'Weakness', m?.weak)}${box('soulscars', 'Soulscars', m?.soulscars)}
      </div>
      ${box('weakPoint', 'Weak Point', m?.weakPoint, 'text')}
      <div class="sw-fields">
        ${choice('intellect', 'Intellect', M.INTELLECTS, m?.intellect)}${choice('disposition', 'Disposition', M.DISPOSITIONS, m?.disposition)}
        ${box('perception', 'Perception', m?.perception, 'text')}${box('move', 'Movement', m?.move, 'text')}
        ${box('language', 'Language', m?.language, 'text')}${box('habitat', 'Habitat', m?.habitat, 'text')}
      </div>
      <label>Description<textarea rows="4" data-f="desc">${esc(m?.desc)}</textarea></label>
      <label>Unique Skills<textarea rows="6" data-f="skills">${esc(m?.skills)}</textarea></label>
      <label>Loot <span class="small">(one per line, like 2-7: Nothing)</span><textarea rows="4" data-f="loot">${esc(M.lootToText(m?.loot || []))}</textarea></label>
      ${box('note', 'Note', m?.note, 'text')}
    </div>
    <button class="primary wide" data-ed="save">Save</button>`);

  // Fields inside a section block vs. the monster's own fields.
  const own = (name) => [...el.querySelectorAll(`[data-f="${name}"]`)].find((x) => !x.closest('.mon-part'));
  const parts = () => [...el.querySelectorAll('.mon-part')];
  const whole = (x) => (x.value.trim() === '' ? null : SW.num(x.value, null));
  const fill = (x, v) => { if (x && x.value.trim() === '' && v != null) x.value = v; };

  el.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ed]');
    if (!btn) return;
    const act = btn.dataset.ed;
    if (act === 'addPart') el.querySelector('[data-parts]').insertAdjacentHTML('beforeend', partHTML());
    if (act === 'rmPart') {
      if (parts().length > 1) btn.closest('.mon-part').remove();
      else toast('A monster needs at least one section');
    }
    if (act === 'typical') {
      const level = whole(own('level'));
      if (!level) return toast('Enter a level first');
      const t = M.typical(level);
      if (!t) return toast('Your library has no monsters near that level');
      for (const k of ['init', 'fort', 'will', 'rep', 'weak']) fill(own(k), t[k]);
      for (const p of parts()) for (const k of M.PART_NUMBERS) fill(p.querySelector(`[data-f="${k}"]`), t.part[k]);
      el.querySelector('[data-hint]').textContent = `Filled from ${t.count} one-section monsters of level ${t.spread ? `${Math.max(1, level - t.spread)}–${level + t.spread}` : level} in your library. This is a starting point, not a rule from the book.`;
    }
    if (act === 'save') {
      const name = own('name').value.trim();
      if (!name) return toast('Give it a name');
      const data = { ...(m || {}), id: m?.id || '', name };
      for (const k of ['type', 'main', 'weakPoint', 'intellect', 'disposition', 'perception', 'move', 'language', 'habitat', 'skills', 'note', 'desc']) data[k] = own(k).value;
      for (const k of ['level', 'init', 'fort', 'will', 'rep', 'weak', 'soulscars']) data[k] = whole(own(k));
      data.loot = M.textToLoot(own('loot').value);
      data.parts = parts().map((p) => {
        const f = (k) => p.querySelector(`[data-f="${k}"]`);
        return { name: f('name').value, attack: f('attack').value, qty: whole(f('qty')) || 1, ...Object.fromEntries(M.PART_NUMBERS.map((k) => [k, whole(f(k))])) };
      });
      ui.monId = M.putMonster(data).id;
      closeSheet();
      toast('Saved');
      top();
      emit();
    }
  });
}
