// =============================================================
// views/swlibrary.js — Sword World tab → Library
// -------------------------------------------------------------
// Class and race pages, and searchable lists of everything else.
// Rows open in place. Data and search live in ../swlibrary.js.
// =============================================================

import { ui, emit } from '../state.js';
import { esc, toast, askText } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as P from '../swplay.js';
import * as L from '../swlibrary.js';
import { doCheck, rollDmg, rollTable, rollGain } from './swrolls.js';
import { itemBody, priceOf, itemLine } from './swbuilder.js';
import { personBody, bookText } from './swextras.js';
import { extras } from '../swextras.js';
import { worldBody } from './swworld.js';
import * as W from '../swworld.js';
import { kindText, speciesText, speechNote } from './swforms.js';
import { castHere } from './swmade.js';
import { data as barbarous } from '../swforms.js';
import * as S from '../swschools.js';
import { schoolBody, secretBody } from './swschools.js';
import * as D from '../swdaemon.js';
import { chartTable } from './swdaemon.js';
import * as A from '../swabyss.js';
import { spellBox, chosen } from './swabyss.js';
import { trapBar, trapBody } from './swtraps.js';
import { comparePage } from './swplan.js';
import { arcaneBar, arcaneBody, arcaneTables } from './swarcane.js';
import { star } from './swfavs.js';
import { choosePay, stoneChip } from './swuse.js';
import * as U from '../swuse.js';
import { CLS as ARCANIST } from '../swarcane.js';
import { shown } from '../swbooks.js';
import { offHint } from './swbooks.js';
import * as Y from '../swfairy.js';
import { fairyLine } from './swfairy.js';

const PAGE = 50; // rows shown before "Show more"
const para = (s) => esc(s).replace(/\n/g, '<br>');
const N = (n) => Number(n).toLocaleString('en-US');
const goTop = () => { document.getElementById('main').scrollTop = 0; };
const lib = () => (ui.lib ??= { sec: 'classes', page: null, back: [], open: new Set(), shown: PAGE });
const DRAFTS = ['libQ', 'libCls', 'libGroup', 'libMin', 'libMax'];
const secName = (id) => L.SECTIONS.find(([x]) => x === id)?.[1] || 'Everything';

export function render() {
  if (!B.book()) {
    return `<section class="card"><h3>The library is empty</h3><p class="muted small">Import your private Sword World file to fill it.</p>
      <button class="wide" data-act="importData">Import file</button></section>`;
  }
  const s = lib();
  if (s.q !== (ui.drafts.libQ || '')) { s.q = ui.drafts.libQ || ''; s.shown = PAGE; }
  if (s.page) return s.page.type === 'compare' ? comparePage(backBar('Compare classes')) : (s.page.type === 'class' ? classPage : racePage)(s.page.id);
  if (!L.sections().some(([id]) => id === s.sec)) s.sec = 'classes'; // its book was switched off
  const q = ui.drafts.libQ || '';
  const isList = q || !['classes', 'races'].includes(s.sec);
  return `<section class="card">
    <input type="search" placeholder="Search everything" aria-label="Search the library" data-draft="libQ" data-live value="${esc(q)}">
    ${sectionButtons(s.sec)}
    ${L.library() ? '' : '<p class="warn small">Import your private Sword World file again to add spells, techniques, songs, evocations and stunts.</p><button class="wide" data-act="importData">Import file</button>'}
  </section>
  ${isList ? list(s, q) : s.sec === 'classes' ? classes() : races()}${offHint()}`;
}

/** The groups that have something in this campaign: [{ id, name, list: [[section, label]] }]. */
const shownGroups = () => { const all = L.sections(); return L.GROUPS.map(([id, name, ids]) => ({ id, name, list: ids.map((x) => all.find(([y]) => y === x)).filter(Boolean) })).filter((g) => g.list.length); };
function sectionButtons(sec) {
  const groups = shownGroups();
  const now = groups.find((g) => g.list.some(([id]) => id === sec));
  return `<div class="segmented lib-groups ${groups.length > 4 ? 'five' : ''}">${groups.map((g) => `<button class="${g === now ? 'on' : ''}" data-act="libGroupTab" data-id="${g.id}" aria-pressed="${g === now}">${g.name}</button>`).join('')}</div>
    <div class="chip-row">${now.list.map(([id, label]) => `<button class="chip ${id === sec ? 'primary' : ''}" data-act="libSec" data-id="${id}" aria-pressed="${id === sec}">${label}</button>`).join('')}</div>`;
}

// ---------- classes and races ----------
const TYPES = [['warrior', 'Warrior-type'], ['wizard', 'Wizard-type'], ['other', 'Other']];
const card = (type, id, name, sub) => `<button class="mon-row" data-act="libPage" data-type="${type}" data-id="${esc(id)}"><span class="grow"><b>${esc(name)}</b><br><span class="muted small">${esc(sub)}</span></span><span class="muted">›</span></button>`;
const typeOf = (c) => TYPES.find(([k]) => k === c.kind) || TYPES[2];

function classes() {
  return `<button class="wide" data-act="libPage" data-type="compare" data-id="">⚖️ Compare up to three classes</button>` + TYPES.map((t) => {
    const of = B.classList().filter((c) => typeOf(c) === t);
    return of.length ? `<section class="card"><h3>${t[1]} classes</h3>${of.map((c) => card('class', c.name, c.name, firstLine(c.text))).join('')}</section>` : '';
  }).join('');
}
const firstLine = (t) => { const m = /^.{20,}?[.!](?=\s|$)/s.exec(t || ''); return m ? m[0] : t || ''; };
const races = () => `<section class="card"><h3>Races</h3>${B.raceList().map((r) => card('race', r.id, r.name, firstLine(r.text))).join('')}</section>`;
const backBar = (name) => `<div class="row spread"><button class="chip" data-act="libBack">‹ Back</button><h2 class="swl-title">${esc(name)}</h2></div>`;

function classPage(name) {
  const c = B.classByName(name);
  const feats = L.featsFor(name);
  const xp = L.xpTable(name);
  const facts = [
    ['Type', typeOf(c)[1]],
    c.magic && ['Magic', c.magic],
    c.checks && ['Checks', c.checks.map((k) => `${k.name} (${B.ABILITIES.find(([x]) => x === k.stat)?.[1] || k.stat})`).join(', ')],
    c.uses && ['Fights with', c.uses.map((u) => ({ melee: 'melee weapons', throw: 'thrown weapons', shoot: 'ranged weapons' }[u] || u)).join(', ')],
    c.light && ['Armor', 'Only what Grapplers can wear, and no shield'],
    c.bonus && ['Extra feat', `One of ${c.bonus.feats.map((id) => B.featById(id)?.name).filter(Boolean).join(', ')}`],
    c.needs && ['Needs', c.needs],
    c.learn && ['Learns', `${c.learn.perLevel} ${c.learn.what.toLowerCase()} per level`],
    B.raceList().some((r) => r.restricted?.includes(name)) && ['Not for', B.raceList().filter((r) => r.restricted?.includes(name)).map((r) => r.name).join(', ')],
  ].filter(Boolean);
  return `<section class="card">${backBar(name)}
    <p>${para(c.text)}</p>${factList(facts)}<p class="muted small">${esc(c.src)}</p></section>
  ${L.learnedBy(name).map(([sec, rows]) => `<section class="card"><h3>${secName(sec)} (${rows.length})</h3>${byLevel(rows)}</section>`).join('')}
  ${name === 'Heritor' ? sectionTable() : name === ARCANIST ? arcaneTables() : ''}
  ${L.notesFor(name).map((n) => `<section class="card"><details class="ref"><summary><b>${esc(n.title)}</b></summary><p class="small">${para(n.text)}</p><p class="muted small">${esc(n.src)}</p></details></section>`).join('')}
  ${feats.auto.length ? `<section class="card"><h3>Feats learned automatically</h3>${feats.auto.map((f) => featRow(f, `Level ${f.auto.level}`)).join('')}</section>` : ''}
  ${feats.only.length ? `<section class="card"><h3>Combat feats for this class</h3>${feats.only.map((f) => featRow(f)).join('')}</section>` : ''}
  ${inWorld('cls', name)}
  <section class="card"><details class="ref"><summary><b>XP for each level</b></summary>
    <table class="swl-table"><tr><th>Level</th><th>XP</th><th>In total</th></tr>${xp.map((x) => `<tr><td>${x.level}</td><td>${N(x.cost)}</td><td>${N(x.total)}</td></tr>`).join('')}</table></details></section>`;
}
/** What the books tell about this race or class, as rows to open. */
function inWorld(key, name) {
  const ids = new Set(W.about(key, name).map((e) => e.id));
  return ids.size ? `<section class="card"><h3>In the world</h3>${L.rows().filter((r) => ids.has(r.id)).map((r) => row(r)).join('')}</section>` : '';
}
const featRow = (f, tag) => row(L.rows().find((r) => r.id === `feat-${f.id}`), tag);

/** HP, MP and Defense of a body with several sections (Barbarous Rage p. 63). */
function sectionTable() {
  const b = barbarous();
  if (!b) return '';
  const names = Object.keys(b.values);
  return `<section class="card"><details class="ref"><summary><b>HP, MP and Defense of each section</b></summary>
    <div class="mon-scroll"><table class="mon-table"><tr><th>Level</th>${names.map((n) => `<th>${esc(n)}</th>`).join('')}</tr>
    ${b.values[names[0]].map((_, i) => `<tr><td>${i}</td>${names.map((n) => `<td>${b.values[n][i].join(' / ')}</td>`).join('')}</tr>`).join('')}</table></div>
    <p class="muted small">The Main Section only uses the Defense. ${esc(b.valuesSrc)}</p></details></section>`;
}

/** Rows under level headings; gods and elements are named on each row. */
function byLevel(rows) {
  const levels = [...new Set(rows.map((r) => r.lvl))];
  return levels.map((n) => { const of = rows.filter((r) => r.lvl === n); return `<details class="help swl-level"><summary>Level ${n} <span class="muted small">(${of.length})</span></summary>${of.map((r) => row(r, '')).join('')}</details>`; }).join('');
}

function racePage(id) {
  const r = B.raceById(id);
  const names = r.languages.map((l) => `${l.name}${l.speak && l.write ? '' : l.speak ? ' (spoken)' : ' (written)'}`);
  return `<section class="card">${backBar(r.name)}<p>${para(r.text)}</p>
    ${factList([['Languages', names.join(', ')], B.cantLearn(r).length && ["Can't learn", B.cantLearn(r).join(', ')], r.soulscars && ['Soulscars', r.soulscars], r.weak && ['Weak Point', r.weak], r.cap && ['Highest class level', r.cap], ['Starting dice', B.ABILITIES.map(([, name], i) => `${name} ${r.dice['ABCDEF'[i]]}`).join(', ')]].filter(Boolean))}
    <p class="muted small">${esc(r.src)}</p></section>
  <section class="card"><h3>Abilities</h3>${r.abilities.map((a) => `<p class="small"><b>${esc(a.name)}</b><br>${para(a.text)}</p>`).join('')}
    ${(r.enhanced || []).map((a) => `<p class="small"><b>From level ${a.level}: ${esc(a.name)}</b><br>${para(a.text)}</p>`).join('')}${kindText(r)}</section>
  ${B.speciesList(r).length ? `<section class="card"><h3>Rare species</h3>${B.speciesList(r).map((n) => `<details class="ref"><summary><b>${esc(n)}</b></summary>${speciesText(r, n)}</details>`).join('')}</section>` : ''}
  ${inWorld('race', r.name)}
  <section class="card"><h3>Backgrounds</h3><table class="swl-table"><tr><th>Name</th><th>Classes</th><th>Base</th><th>XP</th></tr>
    ${r.backgrounds.filter(shown).map((b) => `<tr><td>${esc(b.name)}${b.species ? ' <span class="muted small">rare species</span>' : ''}</td><td>${esc(b.missing ? `${b.missing} (book not added)` : (B.bgOptions(b).length ? B.bgOptions(b).map((i) => b.classes[i]) : b.classes).map((x) => x.join(' + ') || 'none').join(' or '))}</td><td>${esc(b.base.join(' / '))}</td><td>${N(b.xp)}</td></tr>`).join('')}</table>
    <p class="muted small">Base is Skill, Body and Mind.</p></section>`;
}
const factList = (facts) => `<dl class="swl-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;

// ---------- lists ----------
function list(s, q) {
  // A search looks everywhere unless you are inside a list.
  const sec = ['classes', 'races'].includes(s.sec) ? '' : s.sec;
  const f = { q, sec, cls: ui.drafts.libCls || '', group: ui.drafts.libGroup || '', min: lv('libMin'), max: lv('libMax') };
  const cls = sec ? L.classesIn(sec) : [];
  const groups = sec ? L.groups(sec, f.cls) : [];
  if (!cls.includes(f.cls)) f.cls = '';
  // A Priest can hide what other gods grant.
  const god = sec === 'spells' && f.cls === 'Priest' ? L.godOf(SW.pc().build) : '';
  // A Fairy Tamer can hide what today's types leave out.
  const tamer = sec === 'spells' && f.cls === Y.CLS && SW.pc().build?.done && Y.levelOf(SW.pc().build) > 0;
  if (f.group === L.MINE && god) f.god = god;
  else if (f.group === L.MINE && tamer) { f.group = ''; f.can = (e) => !L.castBlock(SW.pc().build, e); }
  else if (!groups.includes(f.group)) f.group = '';
  const leveled = cls.length > 0 && sec !== 'uniques';
  if (!leveled) f.min = f.max = null;
  const found = L.search(f);
  const words = L.fold(q).trim();
  const pages = sec || !words ? [] : [
    ...B.classList().filter((c) => L.fold(c.name).includes(words)).map((c) => card('class', c.name, c.name, 'Class')),
    ...B.raceList().filter((r) => L.fold(r.name).includes(words)).map((r) => card('race', r.id, r.name, 'Race'))];
  const select = (key, label, options, all, first = '') => `<label>${label}<select data-draft="${key}" data-rerender><option value="">${all}</option>${first}${options.map((o) => `<option ${ui.drafts[key] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
  const level = (key, label) => `<label>${label}<input type="number" inputmode="numeric" min="1" max="15" data-draft="${key}" data-rerender value="${esc(ui.drafts[key] || '')}"></label>`;
  const filters = [cls.length > 1 && select('libCls', sec === 'uniques' ? 'Race' : 'Class', cls, 'All'), groups.length > 1 && select('libGroup', { spells: 'God or element', arcane: 'Rank', items: 'Category', mounts: 'Type', people: 'Race', work: 'Where', traps: 'Where', infusions: 'Who can learn it', tactics: 'Type', schools: 'Where', abyss: 'Type', secrets: 'School', gods: 'Sword', lore: 'Topic', places: 'Region', figures: 'Region' }[sec] || 'Kind', groups, 'All', (god || tamer) && `<option value="${L.MINE}" ${f.god || f.can ? 'selected' : ''}>What ${esc(SW.pc().name)} can ${tamer ? 'cast today' : 'use'}</option>`),
    leveled && level('libMin', 'Level from'), leveled && level('libMax', 'Level to')].filter(Boolean);
  return `${filters.length ? `<section class="card"><div class="sw-fields">${filters.join('')}</div>${DRAFTS.some((k) => ui.drafts[k]) ? '<button class="chip" data-act="libClear">Clear</button>' : ''}</section>` : ''}
  ${sec === 'spells' && speechNote(SW.pc()) ? `<section class="card">${speechNote(SW.pc())}</section>` : ''}
  ${tamer ? `<section class="card">${fairyLine(SW.pc())}</section>` : ''}
  ${sec === 'traps' ? trapBar() : sec === 'arcane' ? arcaneBar() : ''}
  <section class="card"><h3>${N(found.length + pages.length)} ${sec ? `in ${secName(sec)}` : 'found'}</h3>
    ${pages.join('')}${found.slice(0, s.shown).map((r) => row(r)).join('')}
    ${found.length > s.shown ? `<button class="wide" data-act="libMore">Show more (${N(found.length - s.shown)})</button>` : ''}
    ${found.length + pages.length ? '' : '<p class="muted small">Nothing matches.</p>'}</section>`;
}
const lv = (key) => (ui.drafts[key] ? SW.num(ui.drafts[key], null) : null);

/** One row that opens in place. `tag` replaces the line under the name. */
function row(r, tag) {
  const e = r.of;
  const open = lib().open.has(r.id);
  const where = tag ?? [r.sec === 'items' ? [itemLine(e), priceOf(e)].filter(Boolean).join(' · ') : '', r.cls && [r.cls, r.lvl].filter(Boolean).join(' '), r.sec !== 'items' && r.group].filter(Boolean).join(' · ');
  const extra = tag === '' && r.group ? r.group : where;
  return `<details class="ref" ${open ? 'open' : ''}><summary data-act="libOpen" data-id="${esc(r.id)}"><b>${esc(L.mark(e))}${esc(r.name)}</b>${extra ? ` <span class="muted small">${esc(extra)}</span>` : ''}${r.sum ? `<br><span class="small">${esc(r.sum)}</span>` : ''}</summary>
    ${open ? rowBody(r) : `<div data-lib="${esc(r.id)}"></div>`}</details>`;
}
/** What a row shows when it's open. withStar: with the ☆ for favorites. */
export const rowBody = (r, withStar = true) => (withStar ? `<div class="lib-star">${star('lib', r.id, r.name, 'chip')}</div>` : '') + body(r);
function body(r) {
  if (r.sec === 'items') return itemBody(r.of);
  if (r.sec === 'feats') {
    const f = r.of;
    return `${factList([f.prer && ['Needs', f.prer], f.use && ['Use', f.use], f.appl && ['Applies to', f.appl], f.risk && ['Risk', f.risk]].filter(Boolean))}<p class="small">${para(f.text)}</p><p class="muted small">${esc(f.src)}</p>`;
  }
  if (r.sec === 'schools') return schoolBody(r.of);
  if (r.sec === 'secrets') return secretBody(r.of);
  if (r.sec === 'abyss') return `<p class="small">${para(r.of.text)}</p><p class="muted small">${esc(r.of.src)}</p>`;
  if (r.sec === 'work') return workBody(r.of);
  if (r.sec === 'people') return personBody(r.of);
  if (r.sec === 'traps') return trapBody(r.of);
  if (W.SECS.includes(r.sec)) return worldBody(r.of);
  return entryBody(r.of);
}

/** A work skill: what it is, its checks, and what levels 5, 10 and 15 add. */
export function workBody(w) {
  const m = w.more;
  if (!m) return `<p class="small">${para(w.text)}</p><p class="muted small">${esc(w.src)}</p>`;
  const stat = (k) => B.ABILITIES.find(([x]) => x === k)[1];
  const { craft } = extras().work;
  return `<p class="small">${para(w.text)}</p>${bookText(m.about)}
    <h4>Checks</h4>${m.checks.map((k) => `<p class="small"><b>${esc(k.name)}</b> <span class="muted">level + ${k.stats.length ? k.stats.map(stat).join(' or ') : 'the ability that fits'}${[k.limit || k.only, k.time && `time: ${k.time}`, k.see && `see ${k.see}`].filter(Boolean).map((x) => ` · ${esc(x)}`).join('')}</span></p>${bookText(k.text || [])}`).join('')}
    <h4>At higher levels</h4>${m.bonus.map(([n, t]) => `<p class="small"><b>Level ${n}:</b> ${esc(t)}</p>`).join('')}
    ${m.more ? bookText(m.more) : ''}
    ${craft && /craft/i.test(m.cat) ? `<details class="help"><summary>Times and Target Numbers for making equipment</summary><table class="swl-table"><tr><th>Price (G)</th><th>Time</th></tr>${craft.time.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table>
      <table class="swl-table"><tr><th>Rank</th><th>Target Number</th></tr>${craft.rank.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>
      <table class="swl-table">${craft.enhance.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table><p class="muted small">${esc(craft.src)}</p></details>` : ''}
    <p class="muted small">${esc([m.cat, m.src, w.src !== m.src && w.src].filter(Boolean).join(' · '))}</p>`;
}

/** A mount: the numbers at every level, then its skills. */
export function mountBody(m) {
  const facts = [['Buy', `${N(m.buy)}G${m.rep ? ` + ${m.rep} reputation` : ''}`], ['Rent', m.rent ? `${N(m.rent)}G` : 'Purchase only'], m.medicine && ['Restore a section', `${N(m.medicine)}G`],
    ['Rider level', `${m.lvl} to ${m.maxLvl}`], ['Movement', m.move], ['Weak Point', m.weak], ['Intelligence', m.intel], ['Perception', m.perc], ['Languages', m.lang], m.parts && ['Sections', m.parts], m.main && ['Main section', m.main]].filter(Boolean);
  const cell = (x) => esc(x ?? '—');
  return `${factList(facts)}
    <div class="mon-scroll"><table class="mon-table"><tr><th>Level</th><th>Acc</th><th>Dmg</th><th>Eva</th><th>Def</th><th>HP</th><th>MP</th><th>Fort</th><th>Will</th></tr>
    ${m.table.map((t) => t.rows.map((r, i) => `<tr><td>${i ? '' : `<b>${t.level}</b> `}${t.rows.length > 1 ? `<span class="small">${esc(r.style)}</span>` : ''}</td><td>${cell(r.acc)}</td><td>${cell(r.dmg)}</td><td>${cell(r.eva)}</td><td>${cell(r.def)}</td><td>${cell(r.hp)}</td><td>${cell(r.mp)}</td><td>${cell(r.fort)}</td><td>${cell(r.will)}</td></tr>`).join('')).join('')}</table></div>
    <p class="small">${para(m.text)}</p><p class="small">${para(m.look || '')}</p>${m.note ? `<p class="muted small">${esc(m.note)}</p>` : ''}
    <p class="muted small">${esc([m.group, m.src, m.see && `see also ${m.see}`].filter(Boolean).join(' · '))}</p>`;
}

/** A Daemon to summon: what it costs and its Action Chart. */
function daemonBody(e) {
  return `${factList([['Summon', `${D.summonCost(e)} MP`], ['Cancel an action', `${D.cancelCost(e)} MP`], ['Sacrifice', `${e.sac.name}${e.sac.price == null ? ' (not sold legally)' : ` (${N(e.sac.price)}G)`}`], ['Banish Tribute', `${N(e.tribute)}G`], ['Willpower', D.willpower(e)]])}
    ${chartTable(e)}<p class="small">${para(e.text)}</p><p class="muted small">${esc(`Daemon, level ${e.lvl} · ${e.src}`)}</p>`;
}

/** A spell, technique, song, evocation or stunt in full. */
export function entryBody(e) {
  if (e.kind === 'mount') return mountBody(e);
  if (e.kind === 'daemon') return daemonBody(e);
  if (e.kind === 'arcane') return arcaneBody(e);
  const c = SW.pc();
  const can = L.caster(c.build, e);
  const mine = e.cls === Y.CLS || (c.build?.done && B.derive(c.build).magic.some((m) => m.cls === e.cls && m.level >= e.lvl));
  const notNow = mine && c.build?.done && L.castBlock(c.build, e);
  const base = L.mpCost(e);
  const plan = can && e.enh ? A.castWith(c.build, e, chosen(e), base) : null;
  const cost = plan ? plan.mp : base;
  // An enhancement can raise the Power of the spell.
  const rolls = (e.rolls || []).map((x) => (plan?.power == null ? x : { ...x, power: plan.power }));
  const powerChips = rolls.map((x, i) => (critOf(x) == null ? '' : `<button class="chip" data-act="libPower" data-id="${esc(e.id)}" data-i="${i}">${healOf(e, x) ? `💚 Restore ${healOf(e, x)}, Power` : '💥 Power'} ${x.power}</button>`)).join('');
  const sing = L.bardic(c.build, e);
  return `${factList(L.FACTS.filter(([k]) => e[k]).map(([k, label]) => [label, L.factText(k, e[k])]))}
    ${e.text ? `<p class="small">${para(e.text)}</p>` : ''}
    ${(e.ranks || []).map((x) => `<p class="small">${x.rank ? `<b>${/^(B|A|S|SS)$/.test(x.rank) ? 'Rank ' : ''}${esc(x.rank)}:</b> ` : ''}${esc(x.sum)}${x.mp ? ` <span class="muted">(${x.mp} MP${x.each ? ' for each target' : ''})</span>` : x.hp ? ` <span class="muted">(${x.hp} HP)</span>` : ''}<br>${para(x.text)}</p>`).join('')}
    ${rolls.length ? `<p class="small">${rolls.map((x) => `${x.label ? `<b>${esc(x.label)}:</b> ` : ''}Power ${x.power}, ${/^\d/.test(x.crit) || critOf(x) == null ? `Crit Value ${esc(x.crit)}` : 'never crits'}${x.mp ? `, MP ${x.mp}` : ''}`).join('<br>')}</p>` : ''}
    ${e.npc ? '<p class="warn small">For Barbarous priests. Player characters cannot choose this.</p>' : ''}
    ${notNow ? `<p class="warn small">${esc(c.name)} can't cast this now: ${esc(notNow)}.</p>` : ''}${can && Y.summons(e) ? `<p class="small">Only fairies of today's elements will come: ${esc(Y.today(c.build)?.types.join(', ') || 'none chosen yet')}. One with several elements needs all of them.</p>` : ''}
    ${spellBox(can && c.build, e)}${plan?.missing ? `<p class="warn small">You have no ${esc(plan.missing)} for this.</p>` : ''}
    ${can ? `<div class="chip-row"><button class="chip primary" data-act="libCast" data-id="${esc(e.id)}">🎲 Cast${cost ? ` (${cost} MP)` : ''}</button>${stoneChip(c, e.id, cost)}${powerChips}${e.table ? `<button class="chip" data-act="libTable" data-id="${esc(e.id)}">💥 2d damage</button>` : ''}${(e.gain || []).map((x, i) => `<button class="chip" data-act="libGain" data-id="${esc(e.id)}" data-i="${i}">🎲 ${esc(x.label)} (Power ${x.power})</button>`).join('')}</div>
      <p class="muted small">Rolls for ${esc(c.name)}: casting ${SW.signed(can.cast)}, Magic Power ${can.power}.${can.castParts.length ? ` ${esc(can.castParts.map(([label, n]) => `${label} ${SW.signed(n)}`).join(', '))}.` : ''}</p>` : ''}
    ${sing && powerChips ? `<div class="chip-row">${powerChips}</div><p class="muted small">Rolls for ${esc(c.name)}: Bardic Power ${sing.power}. Play the Performance check from the sheet.</p>` : ''}
    <p class="muted small">${esc(`${L.KIND_NAMES[e.kind]}${e.lvl ? `, level ${e.lvl}` : ` · ${e.cls}`} · ${e.src}`)}</p>`;
}
/** Crit Value as a number; 'None', 'N/A' or nothing never crits; '±0' depends on a gun. */
const critOf = (x) => (/^\d+$/.test(x.crit) ? +x.crit : /^(none|n\/a|-|)$/i.test(x.crit) ? 13 : null);
/** What a Power roll of this entry restores: 'HP', 'MP' or '' for damage. Healing never crits. */
const healOf = (e, x) => (critOf(x) !== 13 || !/\b(heal|recover|restore)(s|ed|ing)?\b/i.test(`${e.sum} ${e.text}`) ? '' : /\bMP\b/.test(e.sum) ? 'MP' : 'HP');
const entry = (el) => L.library()?.entries.find((e) => e.id === el.dataset.id) || S.asSpell(S.secretById(el.dataset.id));

/** Open the library on a filtered list (used by the character sheet). */
export function openList(sec, { cls = '', max = '' } = {}) {
  clear();
  ui.swTab = 'library';
  Object.assign(lib(), { sec, page: null, back: [], shown: PAGE, open: new Set() });
  ui.drafts.libCls = cls; ui.drafts.libMax = String(max);
  if (cls === 'Priest' && L.godOf(SW.pc().build)) ui.drafts.libGroup = L.MINE;
  if (cls === Y.CLS) { ui.drafts.libGroup = L.MINE; ui.drafts.libMax = ''; } // today's types set the levels
  goTop(); emit();
}
/** Open the library at one row (used by the character sheet and quests). */
export function openRow(sec, id) {
  clear();
  const r = L.rows().find((x) => x.id === id);
  ui.swTab = 'library';
  Object.assign(lib(), { sec, page: null, back: [], shown: PAGE, open: new Set([id]) });
  ui.drafts.libQ = r.name;
  emit();
  // Once it is drawn, scroll past the filters to the row itself.
  requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector(`#main summary[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'start' })));
}
/** Open the page of a class or race (used by the search). */
export function openPage(type, id) {
  clear();
  ui.swTab = 'library';
  Object.assign(lib(), { sec: type === 'race' ? 'races' : 'classes', page: { type, id }, back: [], shown: PAGE, open: new Set() });
  goTop(); emit();
}
function clear() { for (const k of DRAFTS) ui.drafts[k] = ''; }

// ---------- taps ----------
export const actions = {
  /** A group opens at the list you last used in it. */
  libGroupTab: (el) => {
    const g = shownGroups().find((x) => x.id === el.dataset.id); const { sec, last = {} } = lib();
    if (g.list.some(([id]) => id === sec)) return;
    actions.libSec({ dataset: { id: (g.list.find(([id]) => id === last[g.id]) || g.list[0])[0] } });
  },
  libSec: (el) => {
    const s = lib();
    (s.last ??= {})[L.GROUPS.find(([, , ids]) => ids.includes(el.dataset.id))[0]] = el.dataset.id;
    const q = ui.drafts.libQ;
    clear(); ui.drafts.libQ = q;
    s.sec = el.dataset.id; s.shown = PAGE; s.open.clear();
    emit();
  },
  libPage: (el) => {
    const s = lib();
    s.back.push({ page: s.page, scroll: document.getElementById('main').scrollTop });
    s.page = { type: el.dataset.type, id: el.dataset.id };
    goTop(); emit();
  },
  libBack: () => {
    const s = lib();
    const b = s.back.pop() || { page: null, scroll: 0 };
    s.page = b.page;
    emit();
    requestAnimationFrame(() => { document.getElementById('main').scrollTop = b.scroll; });
  },
  // The browser opens and closes the row; this fills it and remembers it.
  libOpen: (el) => {
    const { open } = lib();
    const { id } = el.dataset;
    const hole = el.parentElement.querySelector('[data-lib]');
    if (hole) hole.outerHTML = rowBody(L.rows().find((r) => r.id === id));
    if (el.parentElement.open) open.delete(id); else open.add(id);
  },
  libMore: () => { lib().shown += PAGE; emit(); },
  libClear: () => { clear(); emit(); },
  libList: (el) => openList(el.dataset.sec, { cls: el.dataset.cls, max: el.dataset.max }),
  libCast: async (el) => {
    const e = entry(el); const c = SW.pc();
    if (castHere(c, e)) return;
    const can = L.caster(c.build, e);
    const plan = e.enh ? A.castWith(c.build, e, chosen(e), L.mpCost(e)) : null;
    if (plan?.missing) { toast(`You have no ${plan.missing}`); return; }
    let mp = plan ? plan.mp : L.mpCost(e);
    if (mp == null) {
      const typed = await askText(`MP to spend (${e.cost || 'cost varies'})`, '');
      if (typed == null) return;
      mp = Math.max(0, SW.num(typed));
    }
    const useless = D.spellBlock(c.build, e);
    if (useless) { toast(useless); return; }
    const pays = await choosePay(c, e, mp, !!el.dataset.stone);
    if (!pays) return;
    const stone = U.stoneWords(pays, U.pay(c.build, mp, pays));
    if (plan) A.payMaterials(c.build, e, chosen(e), plan);
    B.touch(c);
    const r = doCheck(`${e.name} (${[`${mp} MP`, stone].filter(Boolean).join(', ')})`, can.cast, 'contest');
    if (r.auto !== 'failure') D.afterSpell(c.build, e);
    emit();
  },
  libTable: (el) => { const e = entry(el); rollTable(e.name, e.table, L.caster(SW.pc().build, e).power); },
  libGain: (el) => { const e = entry(el); rollGain(e.name, e.gain[+el.dataset.i]); },
  libPower: (el) => {
    const e = entry(el); const x = e.rolls[+el.dataset.i];
    const can = L.caster(SW.pc().build, e) || L.bardic(SW.pc().build, e);
    const power = (e.enh && A.castWith(SW.pc().build, e, chosen(e), 0).power) ?? x.power;
    // A healing bullet also gets the Extra Damage of the gun (Core Rulebook I p. 179).
    const gun = /bullet/i.test(e.name) && SW.pc().weapons.find((w) => w.power == null);
    rollDmg({ name: e.name, power, crit: critOf(x), extra: gun ? gun.extra : can.power, magic: true }, { heal: healOf(e, x) });
  },
};
