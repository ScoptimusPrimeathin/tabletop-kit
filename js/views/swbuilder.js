// =============================================================
// views/swbuilder.js — Sword World character builder and sheet
// -------------------------------------------------------------
// The "Characters" part of the Sword World tab. Seven steps you can
// visit in any order, then a finished sheet. Every tap is saved at
// once. All the sums live in ../swbuilder.js.
//
// Fields here use data-swb="name" and are handled in onChange();
// buttons use data-act like everywhere else.
// =============================================================

import { ui, save, emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, sheet, closeSheet, askConfirm, askText } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as OB from '../obsidian.js';
import { pcMenuChip } from './swpc.js';
import { resultCard, doCheck, rollHit, rollDmg } from './swrolls.js';
import * as L from '../swlibrary.js';
import { entryBody } from './swlibrary.js';
import { vitals, progress, openPart } from './swplay.js';
import * as ST from '../swstory.js';
import { storyPage, storyEntry, graceCard } from './swstory.js';
import { extras } from '../swextras.js';
import { workCard, mountCard, tieCard } from './swextras.js';
import * as F from '../swforms.js';
import { formCard, sectionCards, skillCard, chooseField, swordCard, infusionPick, historyCard, kindText, speechNote } from './swforms.js';
import { fieldCards } from './swfield.js';
import { daemonCard } from './swdaemon.js';
import { fairyCard, gemNote, gemChip } from './swfairy.js';
import { CLS as FAIRY } from '../swfairy.js';
import { abyssCards, enhanceChip } from './swabyss.js';
import { planPage } from './swplan.js';
import * as A from '../swabyss.js';
import { arcaneCard } from './swarcane.js';
import { CLS as ARCANIST } from '../swarcane.js';
import * as S from '../swschools.js';
import { on, shown } from '../swbooks.js';
import { offHint } from './swbooks.js';
import { useChip, stoneNote } from './swuse.js';
import { schoolCard, bonusRow, vagrantBox, flexToggle, schoolActions } from './swschools.js';

import { waiting } from '../swloot.js';
import { lootCard } from './swloot.js';
import { bagButton } from './swbag.js';
import * as I from '../swbag.js';
import { favCard, star } from './swfavs.js';
import { openMaker, aboutLines } from './people.js';
import { hasAbout } from '../people.js';

const who = (c) => ({ type: 'pc', it: c }); // for the generator
const { signed, num } = SW;
const STEPS = [
  ['race', 'Race'], ['background', 'Background'], ['scores', 'Ability scores'], ['classes', 'Classes'],
  ['feats', 'Feats & languages'], ['gear', 'Gear'], ['finish', 'Finish'],
];
const INFO = [['gender', 'Gender'], ['age', 'Age'], ['god', 'Faith'], ['dialect', 'Which regional dialect']];
// Personality is optional and changes no numbers (Character Building Book p. 68).
export const PERSONALITY = [['creed', 'Creeds'], ['pride', 'Pride or obsession'], ['bond', 'Ties to other characters']];
const FEAT_KINDS = { passive: 'Passive', active: 'Active', major: 'Declared (major action)' };
const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const goTop = () => { document.getElementById('main').scrollTop = 0; };
const para = (s) => esc(s).replace(/\n/g, '<br>');
const option = (value, label, on) => `<option value="${esc(value)}" ${on ? 'selected' : ''}>${esc(label)}</option>`;

/** Save a change, refresh the Rolls screen and redraw. */
function changed(c = SW.pc()) { B.touch(c); emit(); }

// =============================================================
// Which screen
// =============================================================
export function render() {
  const c = SW.pc();
  return `<section class="card"><div class="chip-row">
      ${SW.party().map((x) => `<button class="chip ${x.id === c.id ? 'primary' : ''}" data-act="pickPc" data-id="${x.id}">${esc(x.name)}</button>`).join('')}
      ${B.book() ? '<button class="chip ghost" data-act="swbNew">＋ New character</button>' : ''}
      ${pcMenuChip(c)}
    </div>${bagButton()}</section>
  ${!B.book() ? noBook() : !c.build ? noSheet(c) : c.build.done && !ui.swbEdit ? sheetPage(c) : c.build.done && ui.swbEdit === 'plan' ? planPage(c) : builder(c)}`;
}

const noBook = () => `<section class="card"><h3>Character builder</h3>
  <p class="muted small">The builder uses the races, classes, feats and items from your own books. Import your private Sword World file to start.
    That data is shared by all campaigns; characters belong to the current campaign.</p>
  <button class="primary wide" data-act="importData">Import file</button></section>`;

const noSheet = (c) => `<section class="card"><h3>${esc(c.name)} has no sheet yet</h3>
  <p class="muted small">Build one step by step. ${c.weapons.length || c.checks.length ? 'The weapons and checks you typed on the Rolls screen stay as they are.' : 'When it is finished, it fills in the Rolls screen for you.'}</p>
  <button class="primary wide" data-act="swbStart">Build ${esc(c.name)}'s sheet</button></section>`;

// =============================================================
// Builder
// =============================================================
function builder(c) {
  const b = c.build;
  if (b.step === 'story' && ST.tables() && b.story) return storyPage(c);
  const d = B.derive(b);
  const bad = B.problems(b, d);
  const step = STEPS.some(([id]) => id === b.step) ? b.step : 'race';
  const i = STEPS.findIndex(([id]) => id === step);
  const body = { race: raceStep, background: bgStep, scores: scoreStep, classes: classStep, feats: featStep, gear: gearStep, finish: finishStep }[step];
  const begun = { feats: d.level, gear: b.gear.length, finish: false };
  const mark = (id) => (begun[id] ?? true) && !bad.some(([s, , soft]) => s === id && !soft) ? '✓ ' : '';
  const st = d.stats;
  const x = B.xp(b); const m = B.money(b);
  return `
  <section class="card swb-head">
    <div class="row spread"><h3>${esc(c.name)}</h3><span>${b.done ? '<button class="chip primary" data-act="swbDone">Back to the sheet</button> ' : ''}<button class="chip" data-act="renamePc">Rename</button></span></div>
    <div class="chip-row swb-steps">${STEPS.map(([id, label]) => `<button class="chip ${id === step ? 'primary' : ''}" data-act="swbStep" data-id="${id}" ${id === step ? 'aria-current="step"' : ''}>${mark(id)}${label}</button>`).join('')}</div>
    <div class="muted small">${d.ready ? `HP ${st.hp.value} · MP ${st.mp.value ?? '—'} · Evasion ${st.eva.value} · Defense ${st.def.value} · ` : ''}<span class="${x.left < 0 ? 'warn' : ''}">${x.left} XP left</span> · <span class="${m.left < 0 ? 'warn' : ''}">${G(m.left)} left</span></div>
  </section>
  ${body(c, b, d)}
  <div class="row swb-nav">
    <button class="grow" data-act="swbStep" data-id="${STEPS[Math.max(0, i - 1)][0]}" ${i ? '' : 'disabled'}>‹ Back</button>
    ${i < STEPS.length - 1 ? `<button class="grow primary" data-act="swbStep" data-id="${STEPS[i + 1][0]}">Next: ${STEPS[i + 1][1]} ›</button>`
      : `<button class="grow primary" data-act="swbDone">${b.done ? 'Back to the sheet' : 'Finish'}</button>`}
  </div>`;
}

// ---------- 1. race ----------
function raceStep(c, b) {
  const rows = B.book().highLevel || [];
  return `${storyEntry(b)}<section class="card">
    <label>Experience<select data-swb="high">
      ${option('', 'Brand-new adventurer', !b.high)}
      ${rows.map((h) => option(h.level, `Experienced: about level ${h.level}`, b.high === h.level)).join('')}</select></label>
    ${B.highRow(b) ? `<p class="muted small">${highText(B.highRow(b))}</p>` : ''}
  </section>
  ${chooseField(b)}
  <section class="card"><h3>Race</h3>
    ${offHint()}${B.raceList(b).map((r) => `<details class="ref" ${b.race === r.id ? 'open' : ''}><summary>${b.race === r.id ? '✓ ' : ''}<b>${esc(r.name)}</b>
      <span class="muted small">${esc(r.abilities.map((a) => a.name).join(', '))}</span></summary>
      <p class="small">${para(r.text)}</p>
      ${r.abilities.map((a) => `<p class="small"><b>${esc(a.name)}</b><br>${para(a.text)}</p>`).join('')}
      ${(r.enhanced || []).map((a) => `<p class="small muted"><b>From level ${a.level}: ${esc(a.name)}</b><br>${para(a.text)}</p>`).join('')}
      ${kindText(r)}
      ${B.speciesList(r, b).length ? `<p class="small">Rare species: ${esc(B.speciesList(r, b).join(', '))}. Choose one after choosing the race.</p>` : ''}
      <p class="small">Languages: ${esc(r.languages.map((l) => `${l.name}${l.speak && l.write ? '' : l.speak ? ' (spoken)' : ' (written)'}`).join(', '))}
        ${B.cantLearn(r).length ? `<br>Can't learn: ${esc(B.cantLearn(r).join(', '))}` : ''}
        ${r.soulscars ? `<br>Soulscars: ${r.soulscars}` : ''}${r.cap ? `<br>Classes stop at level ${r.cap}` : ''}
        <br>Dice: ${B.ABILITIES.map(([, name], i) => `${name} ${esc(r.dice['ABCDEF'[i]])}`).join(', ')}
        <br><span class="muted">${esc(r.src)}</span></p>
      ${b.race === r.id ? '' : `<button class="primary wide" data-act="swbRace" data-id="${esc(r.id)}">Choose ${esc(r.name)}</button>`}
    </details>`).join('')}</section>`;
}
const highText = (h) => `${h.growths} growths, ${h.xp.toLocaleString('en-US')} extra XP, ${G(h.money)} instead of the usual money, ${h.reputation || 0} reputation${h.shards ? `, ${h.shards} Sword Shards` : ''}.`;

// ---------- 2. background ----------
const optName = (list) => (list.length ? list.join(' + ') : 'No starting class');
function bgStep(c, b) {
  const r = B.raceOf(b);
  if (!r) return needFirst('race', 'Choose a race first.');
  // Each book has its own table of rolls, so group them by page. A rare species has one more.
  const groups = [...new Set(r.backgrounds.filter((x) => (!x.species || b.species || b.free) && shown(x)).map((x) => x.src))];
  const cur = b.bg && r.backgrounds[b.bg.i];
  // Which starting classes are on offer; one already chosen stays in the menu.
  const open = (x, i) => x.classes.map((_, o) => o).filter((o) => B.bgOptions(x).includes(o) || (b.bg?.i === i && b.bg.opt === o));
  return `${cur ? `<section class="card"><h3>${esc(b.bg.name)}</h3>
      ${open(cur, b.bg.i).length > 1 ? `<label>Starting class<select data-swb="opt">${open(cur, b.bg.i).map((i) => option(i, optName(cur.classes[i]), i === b.bg.opt)).join('')}</select></label>` : `<p>Starts with: <b>${esc(optName(b.bg.classes))}</b></p>`}
      <div class="sw-fields">${B.BASES.map((n, i) => `<label>${n}<input type="number" inputmode="numeric" data-swb="base" data-i="${i}" value="${b.bg.base[i]}"></label>`).join('')}</div>
      <p class="muted small">${b.bg.xp.toLocaleString('en-US')} XP to spend.${cur.note ? ` ${esc(cur.note)}` : ''}
      ${cur.base.some((x) => typeof x !== 'number') ? 'Its base scores are rolled; change them if you rolled real dice.' : ''}</p></section>` : ''}
  ${groups.map((src) => `<section class="card"><div class="row spread"><h3>${esc(src)}</h3><button class="chip" data-act="swbRollBg" data-src="${esc(src)}">🎲 Roll 2d</button></div>
    ${r.backgrounds.map((x, i) => (x.src !== src ? '' : `<button class="mon-row ${b.bg?.i === i ? 'swb-on' : ''}" data-act="swbBg" data-i="${i}" ${B.bgBlock(x, b) ? 'disabled' : ''}>
      <span class="mon-level">${x.roll ? (x.roll[0] === x.roll[1] ? x.roll[0] : `${x.roll[0]}–${x.roll[1]}`) : '·'}</span>
      <span class="grow"><b>${b.bg?.i === i ? '✓ ' : ''}${esc(x.name)}</b> <span class="muted small">${esc(B.bgBlock(x, b) || (open(x, i).length ? open(x, i).map((o) => optName(x.classes[o])).join(' or ') : x.classes.length ? x.classes.map(optName).join(' or ') : x.missing || 'No starting class'))}</span><br>
      <span class="muted small">Skill ${x.base[0]} · Body ${x.base[1]} · Mind ${x.base[2]} · ${x.xp.toLocaleString('en-US')} XP</span></span></button>`)).join('')}</section>`).join('')}`;
}
const needFirst = (step, text) => `<section class="card"><p>${text}</p><button class="wide" data-act="swbStep" data-id="${step}">Go there</button></section>`;

// ---------- 3. ability scores ----------
function scoreStep(c, b, d) {
  const r = B.raceById(b.race);
  if (!r) return needFirst('race', 'Choose a race first.');
  if (!b.bg) return needFirst('background', 'Choose a background first.');
  const row = B.highRow(b);
  const grown = b.growth.reduce((n, x) => n + x, 0);
  const allowed = B.growthsAllowed(b);
  const canRoll = b.free || b.sets.length < 3;
  const played = !!b.ledger?.length;
  // In play the starting dice are history, so growth comes first.
  const sets = `<section class="card"><h3>Roll three sets, keep one</h3>
    ${b.sets.length ? `<div class="mon-scroll"><table class="mon-table"><tr><th></th>${B.ABILITIES.map(([, n]) => `<th>${n.slice(0, 3)}</th>`).join('')}<th></th></tr>
      ${b.sets.map((s, i) => `<tr class="${b.set === i ? 'swb-on' : ''}"><td>${i + 1}</td>${s.map((x, k) => { const t = x + b.bg.base[B.ABILITIES[k][2]]; return `<td><b>${t}</b><br><span class="muted small">${x}</span></td>`; }).join('')}
        <td><button class="chip ${b.set === i ? 'primary' : ''}" data-act="swbSet" data-i="${i}">${b.set === i ? 'Kept' : 'Keep'}</button></td></tr>`).join('')}</table></div>
      <p class="muted small">Large numbers include your base scores. Small ones are the dice.</p>` : ''}
    <div class="row"><button class="grow ${canRoll && b.set == null ? 'primary' : ''}" data-act="swbRollSet" ${canRoll ? '' : 'disabled'}>🎲 Roll ${b.sets.length ? 'another set' : 'a set'}</button>
      <button class="grow" data-act="swbTypeSet">${b.set == null ? 'Type my own dice' : 'Change these dice'}</button></div>
    ${b.sets.length ? '<button class="chip" data-act="swbClearSets">Start the rolls over</button>' : ''}
  </section>`;
  const start = b.buy ? buyCard(b, r) : sets + (extras()?.pointBuy && on('treasury') ? `<section class="card"><details class="help"><summary>Buy scores with points instead (optional rule)</summary><p class="small">No dice: choose each result yourself. High ones cost points and low ones give points back. The total must be 0 or less.</p><button class="wide" data-act="swbBuyOn">Buy with points</button></details></section>` : '');
  return `${played ? '' : start}
  ${allowed || grown ? `<section class="card"><h3>Growth: ${grown} of ${allowed}</h3>
    <p class="muted small">Each growth rolls 2d. Pick one of the two abilities the dice name, and it goes up by 1.</p>
    ${b.grow ? `<div class="row">${[...new Set(b.grow)].map((n) => `<button class="grow primary" data-act="swbGrow" data-i="${n - 1}">[${n}] ${B.ABILITIES[n - 1][1]} +1</button>`).join('')}</div>`
      : `<div class="row"><button class="grow" data-act="swbGrowRoll" ${grown < allowed ? '' : 'disabled'}>🎲 Roll a growth</button></div>`}
    ${row ? `<div class="chip-row">${row.average.map((a, i) => `<button class="chip" data-act="swbAverage" data-i="${i}">Use the book's average${row.average.length > 1 ? ` ${i + 1}` : ''}: ${a.join(' / ')}</button>`).join('')}
      ${grown ? '<button class="chip" data-act="swbGrowReset">Clear growths</button>' : ''}</div>` : '<button class="chip" data-act="swbGrowReset">Clear growths</button>'}
    ${B.ABILITIES.map(([, n], i) => counter(n, b.growth[i], 'swbGrowStep', i)).join('')}</section>` : ''}
  ${d.ready ? `<section class="card"><h3>Your scores</h3>${abilityGrid(d)}<p class="muted small">Tap a score to see where it comes from or change it by hand.</p></section>` : ''}
  ${played ? `<details class="help"><summary>Starting dice</summary>${start}</details>` : ''}`;
}
/** Buying the dice results with points (Epic Treasury p. 64). */
function buyCard(b, r) {
  const p = B.pointsSpent(b);
  const costs = (kind) => { const out = []; for (let n = 1; n <= 24; n++) { const c = B.pointCost(kind, n); if (c != null) out.push([n, c]); } return out; };
  const menu = (field, i, kind, value, add) => `<select data-swb="${field}" data-i="${i}">${costs(kind).map(([n, c]) => option(n, `${n + add} (${c > 0 ? `costs ${c}` : c < 0 ? `gives ${-c}` : 'free'})`, n === value)).join('')}</select>`;
  const left = (n) => `<b class="${n > 0 ? 'warn' : ''}">${n > 0 ? `${n} too many` : -n}</b>`;
  const rolled = b.bg && r.backgrounds[b.bg.i].base.some((x) => typeof x !== 'number');
  return `<section class="card"><h3>Buy with points</h3>
    ${rolled ? `<label class="toggle"><input type="checkbox" data-act="swbBuyBase" ${b.buy === 'all' ? 'checked' : ''}> Buy the base scores too</label>` : ''}
    ${b.buy === 'all' ? `<p>Points left for base scores: ${left(p.base)}</p><div class="sw-fields">${B.BASES.map((n, i) => `<label>${n}${menu('base', i, 'base', b.bg.base[i], 0)}</label>`).join('')}</div>` : ''}
    <p>Points left${b.buy === 'all' ? ' for abilities' : ''}: ${left(p.dice)}</p>
    <div class="sw-fields">${B.ABILITIES.map(([, n, base], i) => `<label>${n} <span class="small">${esc(r.dice['ABCDEF'[i]])}</span>${menu('point', i, r.dice['ABCDEF'[i]], b.sets[b.set]?.[i], b.bg.base[base])}</label>`).join('')}</div>
    <p class="muted small">The menus show the finished score, with the base score added.</p>
    <button class="chip" data-act="swbBuyOff">Back to dice</button></section>`;
}
const counter = (name, value, act, i, extra = '') => `<div class="counter"><span class="cname">${esc(name)}${extra}</span>
  <button class="round" data-act="${act}" data-i="${esc(i)}" data-d="-1" aria-label="${esc(name)}: one fewer">−</button><span class="cval">${value}</span>
  <button class="round" data-act="${act}" data-i="${esc(i)}" data-d="1" aria-label="${esc(name)}: one more">＋</button></div>`;
const abilityGrid = (d) => `<div class="swb-grid swb-six">${B.ABILITIES.map(([k, n]) => tile(k, n, d.scores[k], signed(d.mods[k]))).join('')}</div>`;
const tile = (key, name, value, sub = '') => `<button class="swb-tile" data-act="swbStat" data-id="${esc(key)}"><span class="muted small">${esc(name)}</span><b>${value ?? '—'}</b>${sub ? `<span class="small">${esc(sub)}</span>` : ''}</button>`;

// ---------- 4. classes ----------
const CLASS_KINDS = [['warrior', 'Warrior classes'], ['wizard', 'Wizard classes'], ['other', 'Other classes']];
function classStep(c, b, d) {
  if (!b.bg) return needFirst('background', 'Choose a background first.');
  const x = B.xp(b);
  return `<section class="card"><div class="row spread"><span>XP left: <b class="${x.left < 0 ? 'warn' : ''}">${x.left.toLocaleString('en-US')}</b> of ${x.pool.toLocaleString('en-US')}</span><span>Adventurer level: <b>${d.level}</b></span></div></section>
  ${CLASS_KINDS.map(([kind, label]) => `<section class="card"><h3>${label}</h3>${B.classList(b).filter((k) => k.kind === kind).map((k) => {
    const lv = b.classes[k.name] || 0;
    const why = B.classBlock(b, k.name);
    const free = b.bg.classes.includes(k.name);
    return `<div class="counter"><span class="cname"><details class="swb-more"><summary><b>${esc(k.name)}</b> <span class="muted small">${lv >= B.MAX_LEVEL ? 'highest level' : `next: ${B.xpCost(k.name, lv, lv + 1).toLocaleString('en-US')} XP`}${free ? ' · level 1 free' : ''}${why && lv < B.MAX_LEVEL ? ` · ${esc(why)}` : ''}</span></summary>
      <p class="small">${para(k.text)}</p><p class="muted small">${esc(k.src)}</p></details></span>
      <button class="round" data-act="swbClass" data-i="${esc(k.name)}" data-d="-1" aria-label="${esc(k.name)}: level down" ${lv > B.classFloor(b, k.name) ? '' : 'disabled'}>−</button><span class="cval">${lv || '–'}</span>
      <button class="round" data-act="swbClass" data-i="${esc(k.name)}" data-d="1" aria-label="${esc(k.name)}: level up" ${why ? 'disabled' : ''}>＋</button></div>`;
  }).join('')}</section>`).join('')}${offHint()}`;
}

// ---------- 5. feats and languages ----------
function featStep(c, b, d) {
  if (!d.level) return needFirst('classes', 'Learn a class first.');
  const lang = B.languages(b);
  const all = B.book().languages;
  const auto = d.known.filter((k) => k.auto);
  return `<section class="card"><h3>Combat feats</h3>
    ${bonusRow(d)}${d.slots.map((s, i) => {
    const now = d.known.find((k) => k.slot === i);
    const up = now && s.feat && now.id !== s.feat.id ? B.featById(now.id) : null;
    return `<div class="swb-item"><div class="row spread"><span><span class="muted small">Level ${s.level}</span><br><b>${s.feat ? esc(B.featName(s.feat, s.choice.pick)) : 'Not chosen'}</b>${up ? `<br><span class="small">now ${esc(up.name)}</span>` : ''}</span>
      <button class="${s.feat ? '' : 'primary'}" data-act="swbFeat" data-i="${i}">${s.feat ? 'Change' : 'Choose'}</button></div>
      ${s.feat ? `<p class="small">${esc((up || s.feat).sum || '')}</p>` : ''}${s.problems.length ? `<p class="warn small">Needs ${esc(s.problems.join(', '))}</p>` : ''}</div>`;
  }).join('')}
    ${auto.length ? `<p class="muted small">From your classes: ${esc(auto.map((k) => B.featById(k.id).name).join(', '))}</p>` : ''}
    ${vagrantBox(b, d)}
  </section>
  ${schoolCard(c)}
  <section class="card"><h3>Languages</h3>
    <p>${lang.list.map((l) => `${esc(l.name)} <span class="muted small">${l.speak && l.write ? 'speak, write' : l.speak ? 'speak' : 'write'}</span>`).join('<br>')}</p>
    ${d.race?.askLanguage ? `<label>${esc(d.race.askLabel || "Parents' language")}<select data-swb="home">${option('', 'Choose…', !b.home)}${[...new Set([...d.race.askLanguage, b.home])].filter(Boolean).map((n) => option(n, n, b.home === n)).join('')}</select></label>` : ''}
    ${lang.open.map((o) => `<h4>${esc(o.cls)}: ${o.count} ${o.either ? 'to speak or write' : 'to speak'}</h4>${Array.from({ length: o.count }, (_, i) => {
    const p = o.picks[i] || {};
    return `<div class="row"><select class="grow" aria-label="${esc(o.cls)} language ${i + 1}" data-swb="lang" data-cls="${esc(o.cls)}" data-i="${i}">${option('', 'Choose…', !p.name)}${all.filter((l) => o.either || l.speak).map((l) => option(l.name, l.name, p.name === l.name)).join('')}</select>
      ${o.either ? `<select class="swb-mode" aria-label="Speak or write" data-swb="langMode" data-cls="${esc(o.cls)}" data-i="${i}">${option('s', 'Speak', p.mode !== 'w')}${option('w', 'Write', p.mode === 'w')}</select>` : ''}</div>`;
  }).join('')}`).join('')}
    <details class="help"><summary>About the languages</summary>${all.map((l) => `<p class="small"><b>${esc(l.name)}</b> <span class="muted">${l.speak && l.write ? 'spoken and written' : l.speak ? 'spoken only' : 'written only'}${l.by ? ` · ${esc(l.by)}` : ''}</span><br>${para(l.text)}</p>`).join('')}</details>
  </section>
  ${arcaneCard(c, true)}
  ${d.cls.filter((k) => k.learn).map((k) => {
    return `<section class="card"><h3>${esc(k.learn.what)}: ${B.learnCount(k.name, d)} to learn</h3>
      ${L.library() ? `<button class="wide" data-act="swbLearn" data-cls="${esc(k.name)}">Choose from the library</button>` : ''}
      <textarea rows="3" data-swb="learned" data-cls="${esc(k.name)}" placeholder="One per line. See ${esc(k.learn.src)}">${esc(b.learned?.[k.name] || '')}</textarea></section>`;
  }).join('')}`;
}

/** Feat list for one learning slot. */
function openFeats(i) {
  const c = SW.pc(); const b = c.build;
  pickFeat(b, B.derive(b).slots[i], (choice) => {
    if (choice && choice.id === b.feats[i]?.id && b.feats[i].vagrant) return; // already learned, back when they could
    b.feats[i] = choice;
    for (let k = 0; k < i; k++) b.feats[k] ??= null; // no holes in saved lists
    changed(c);
  });
}
/** Choose a feat for a learning slot of `b`; `take` gets { id, pick }, or null to empty it. */
export function pickFeat(b, slot, take) {
  const el = sheet(`Combat feat, level ${slot.level}`, `
    <input type="search" id="swb-q" placeholder="Search feats" aria-label="Search feats">
    <label class="toggle"><input type="checkbox" id="swb-all" ${b.free ? 'checked' : ''}> Also show feats I can't take yet</label>
    <div id="swb-list"></div>
    ${slot.choice ? '<button class="danger" data-clear>Empty this slot</button>' : ''}`);
  const draw = () => {
    const q = el.querySelector('#swb-q').value.trim().toLowerCase();
    const all = el.querySelector('#swb-all').checked;
    const list = B.featList(b).filter((f) => !f.auto && (!q || `${f.name} ${f.sum}`.toLowerCase().includes(q))).map((f) => {
      const guild = B.vagrantBlock(b, f, slot.choice?.id === f.id ? slot.choice : null);
      const picks = B.featChoices(b, f).map((p) => [p, B.featProblems(b, f, slot.level, slot.before, p)]);
      const why = f.pick ? (picks.some(([, w]) => !w.length) ? [] : picks[0][1]) : [...guild, ...B.featProblems(b, f, slot.level, slot.before)];
      return { f, picks, why };
    }).filter((x) => all || !x.why.length);
    el.querySelector('#swb-list').innerHTML = list.map(({ f, picks, why }) => `<details class="ref"><summary><b>${esc(B.featName(f))}</b> <span class="muted small">${esc(f.sum || '')}</span>${why.length ? `<br><span class="warn small">Needs ${esc(why.join(', '))}</span>` : ''}</summary>
      ${featBody(f)}
      ${why.length && !b.free ? '' : f.pick ? `<div class="chip-row">${picks.map(([p, w]) => `<button class="chip" data-take="${esc(f.id)}" data-pick="${esc(p)}" ${w.length && !b.free ? 'disabled' : ''}>${esc(p)}</button>`).join('')}</div>`
        : `<button class="primary wide" data-take="${esc(f.id)}">Take ${esc(f.name)}</button>`}</details>`).join('') || '<p class="muted">Nothing matches.</p>';
    el.querySelector('#swb-list').innerHTML += offHint(true);
  };
  draw();
  el.addEventListener('input', draw);
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-take], [data-clear]');
    if (!t) return;
    closeSheet();
    take(t.dataset.take ? B.chosen(b, t.dataset.take, t.dataset.pick || '') : null);
  });
}
const featBody = (f) => `<p class="small">${para(f.text)}</p><p class="muted small">${[FEAT_KINDS[f.kind], f.prer && f.prer !== '-' ? `Prerequisite: ${f.prer}` : '', f.use ? `Use: ${f.use}` : '', f.appl ? `Applies: ${f.appl}` : '', f.risk ? `Risk: ${f.risk}` : '', f.src].filter(Boolean).map(esc).join(' · ')}</p>`;

// ---------- 6. gear ----------
function gearStep(c, b, d) {
  B.splitWorn(b); // characters from before v0.8.23 could have a whole stack in one place
  const m = B.money(b);
  const worn = b.gear.filter((g) => ['weapon', 'armor', 'shield'].includes(B.itemOf(g).kind));
  const rest = b.gear.filter((g) => !worn.includes(g));
  return `<section class="card"><div class="row spread"><span>Money left: <b class="${m.left < 0 ? 'warn' : ''}">${G(m.left)}</b> of ${G(m.start)}</span>${m.rep || m.repSpent ? `<span>Reputation: <b>${m.repLeft}</b></span>` : `<span class="muted small">Hands in use: ${B.handsUsed(b)}</span>`}</div>
    <div class="row"><button class="grow primary" data-act="swbShop">＋ Buy from the book</button><button class="grow" data-act="swbCustom">＋ Something else</button></div></section>
  ${swordCard(b)}
  ${b.done && waiting().length ? lootCard() : ''}
  ${worn.length ? `<section class="card"><h3>Weapons and armor</h3>${worn.map((g) => gearRow(b, d, g)).join('')}</section>` : ''}
  ${rest.length ? `<section class="card"><h3>Other things</h3>${rest.map((g) => gearRow(b, d, g)).join('')}</section>` : ''}`;
}

/** One line of numbers for an item. */
export function itemLine(item) {
  const parts = [];
  if (item.rank) parts.push(`Rank ${item.rank}`);
  if (item.kind === 'armor' || item.kind === 'shield') parts.push(item.cat, `Min. Str ${item.min ?? 0}`, `Evasion ${signed(item.eva || 0)}`, `Defense ${item.def ?? 0}${item.defAttacking != null ? ` (${item.defAttacking} while attacking)` : ''}`);
  for (const w of item.modes || []) parts.push(`${w.cat} ${w.stance}: Min. Str ${w.min ?? 0}, Accuracy ${signed(w.acc || 0)}, ${w.power == null ? '' : `Power ${w.power}, `}Crit ${w.crit ?? '—'}, Extra ${signed(w.extra || 0)}${w.range ? `, Range ${w.range}` : ''}${w.load ? `, Load ${w.load}` : ''}`);
  return parts.filter(Boolean).join(' · ');
}
export const priceOf = (item) => (item.price == null ? item.priceText || 'No price' : `${G(item.price)}${item.priceFrom ? ' and up' : ''}`) + (item.rep ? ` + ${item.rep} reputation` : '');
export const itemBody = (item) => `<p class="small">${esc(itemLine(item))}</p>
  ${[item.note, ...(item.notes || []), item.detail].filter(Boolean).map((t) => `<p class="small">${para(t)}</p>`).join('')}
  ${item.id === B.GEM && !item.grade ? `<p class="small">Each gem by Fairy Tamer level: ${B.stock().filter((g) => g.id === B.GEM).map((g) => `${B.gradeText(g.grade).slice(6)} ${G(g.price)}`).join(', ')}.</p>` : ''}
  <p class="muted small">${esc([item.group, item.src, item.detailSrc].filter(Boolean).join(' · '))}</p>`;

function gearRow(b, d, g) {
  const item = B.itemOf(g);
  const why = B.equipProblems(b, g, d);
  const slots = B.slotsFor(b, item, g);
  const battle = ['weapon', 'armor', 'shield'].includes(item.kind);
  const picks = (item.fx || []).find((e) => Array.isArray(e.pick))?.pick;
  const shapes = B.gearById(g.id)?.mimic?.ids.map(B.gearById).filter(Boolean);
  const implement = item.kind === 'weapon' && !g.sword && d.cls.some((k) => k.needs === 'Magical Implement');
  const blade = item.kind === 'weapon' && !g.sword && !item.natural && item.modes.some((m) => BLADED.includes(m.cat)) && d.cls.some((k) => k.needs === B.KNIFE);
  return `<div class="swb-item"><details class="swb-more"><summary><b>${esc(item.name)}</b>${g.qty > 1 ? ` ×${g.qty}` : ''} <span class="muted small">${gemNote(g) ? `${gemNote(g)} · ` : ''}${g.found ? 'treasure' : g.sword ? 'your own' : G(B.unitPrice(g) * (g.qty || 1))}</span></summary>${itemBody(item)}
      <div class="sw-fields"><label>How many<input type="number" min="1" inputmode="numeric" data-swb="qty" data-uid="${g.uid}" value="${g.qty || 1}"></label>
      <label>Price each (G)<input type="number" min="0" inputmode="numeric" data-swb="paid" data-uid="${g.uid}" value="${g.paid ?? item.price ?? ''}"></label></div>
      ${item.rent ? `<label class="toggle"><input type="checkbox" data-act="swbRent" data-id="${g.uid}" ${g.rented ? 'checked' : ''}> Rented for ${G(item.rent)}</label>` : ''}
      ${implement ? `<label class="toggle"><input type="checkbox" data-act="swbImplement" data-id="${g.uid}" ${g.implement ? 'checked' : ''}> Also a magical implement (+100G)</label>` : ''}
      ${blade ? `<label class="toggle"><input type="checkbox" data-act="swbKnife" data-id="${g.uid}" ${g.knife ? 'checked' : ''}> Processed into an ${B.KNIFE} (+100G) <span class="muted small">needs a blade and a handle</span></label>` : ''}
      ${enhanceChip(g)}
      ${item.kind === 'armor' && F.formOf(b)?.strip ? `<label class="toggle"><input type="checkbox" data-act="swbDenude" data-id="${g.uid}" ${g.denuded ? 'checked' : ''}> Denudation (+${G(F.denudePrice(item))}): comes off safely when you transform</label>` : ''}
      ${F.swapsGear(b) && battle ? `<label class="toggle"><input type="checkbox" data-act="swbGiant" data-id="${g.uid}" ${g.giant ? 'checked' : ''}> Prepared for ${esc(F.formOf(b).name)}</label>` : ''}
      ${flexToggle(b, g)}
      ${item.kind === 'weapon' && g.qty > 1 ? `<button class="chip" data-act="swbSplit" data-id="${g.uid}">Separate one, to use it on its own</button>` : ''}
      ${g.sword ? '' : `<button class="chip danger" data-act="swbSell" data-id="${g.uid}">Remove${b.done ? ' or sell' : ''}</button>`}</details>
    ${battle ? `<div class="muted small">${esc(itemLine(item))}</div><label class="toggle"><input type="checkbox" data-act="swbEquip" data-id="${g.uid}" ${g.eq ? 'checked' : ''}> In use</label>` : ''}
    ${!battle && slots.length ? `<label>${g.qty > 1 ? `Wear one of the ${g.qty}` : 'Worn'}<select data-swb="slot" data-uid="${g.uid}">${option('', 'Not worn', !g.eq)}${slots.map((s) => option(s, s, g.eq === s)).join('')}</select></label>` : ''}
    ${shapes ? `<label>Form<select data-swb="as" data-uid="${g.uid}">${option('', 'Choose…', !g.as)}${shapes.map((x) => option(x.id, `${x.name} (${x.modes[0].cat}, rank ${x.rank}, Min. Str ${x.modes[0].min ?? 0})`, g.as === x.id)).join('')}</select></label>` : ''}
    ${picks ? `<label>Which ability<select data-swb="pick" data-uid="${g.uid}">${option('', 'Choose…', !g.pick)}${picks.map((k) => option(k, B.ABILITIES.find(([x]) => x === k)[1], g.pick === k)).join('')}</select></label>` : ''}
    ${why.length ? `<p class="${g.eq ? 'warn' : 'muted'} small">${esc(why.join('; '))}</p>` : ''}</div>`;
}

const SHOP = [['weapon', 'Weapons'], ['armor', 'Armor'], ['shield', 'Shields'], ['accessory', 'Accessories'], ['item', 'Items'], ['ammo', 'Ammunition']];
const SHOP_PAGE = 60;
const BLADED = ['Swords', 'Axes', 'Spears', 'Thrown Weapons'];
/** o: { c: who buys, purse, bag } how it starts: the party purse pays, it goes in the party bag. */
export function openShop(o = {}) {
  const c = o.c || SW.pc(); const b = c.build;
  const d = B.derive(b);
  ui.swbShop ??= { kind: 'weapon', group: '', fits: true };
  const f = ui.swbShop;
  let limit = SHOP_PAGE;
  const party = b.done && I.isOn();
  const how = { purse: !!o.purse, bag: !!o.bag };
  const groupOf = (g) => (g.kind === 'weapon' ? [...new Set(g.modes.map((m) => m.cat))] : [g.cat || g.group]).filter(Boolean);
  const el = sheet('Buy', `<div class="row spread"><span id="swb-money"></span><button class="chip" data-close>Done</button></div>
    <input type="search" id="swb-q" placeholder="Search all items" aria-label="Search items">
    <div class="sw-fields"><label>Kind<select id="swb-kind">${SHOP.map(([k, l]) => option(k, l, f.kind === k)).join('')}</select></label>
      <label>Category<select id="swb-group"></select></label></div>
    <label class="toggle"><input type="checkbox" id="swb-fits" ${f.fits ? 'checked' : ''}> Only what I can use and afford</label>
    ${party ? `<label class="toggle"><input type="checkbox" id="swb-purse" ${how.purse ? 'checked' : ''}> <span>Pay from the party purse <span class="muted small" id="swb-purse-g"></span></span></label>
    <label class="toggle"><input type="checkbox" id="swb-bag" ${how.bag ? 'checked' : ''}> Put it in the party bag</label>` : ''}
    <div id="swb-list"></div>`);
  const $ = (id) => el.querySelector(id);
  const draw = () => {
    const q = $('#swb-q').value.trim().toLowerCase();
    const m = B.money(b);
    const left = how.purse ? I.bag().g : m.left;
    if (party) $('#swb-purse-g').textContent = `(${G(I.bag().g)})`;
    $('#swb-money').innerHTML = `${how.purse ? 'In the purse' : `${party ? `${esc(c.name)}'s money` : 'Money left'}`}: <b class="${left < 0 ? 'warn' : ''}">${G(left)}</b>`;
    const stock = B.stock().filter((g) => !g.natural && shown(g));
    const inKind = stock.filter((g) => g.kind === f.kind);
    const groups = [...new Set(inKind.flatMap(groupOf))];
    if (!groups.includes(f.group)) f.group = '';
    $('#swb-group').innerHTML = option('', 'All', !f.group) + groups.map((g) => option(g, g, f.group === g)).join('');
    // A search looks through everything; the menus only narrow browsing.
    const found = (q ? stock.filter((g) => g.name.toLowerCase().includes(q)) : inKind.filter((g) => !f.group || groupOf(g).includes(f.group)))
      .map((g) => ({ g, no: S.gearBlock(b, g), why: B.equipProblems(b, { id: g.id }, d) }))
      .map((x) => ({ ...x, why: x.no ? [x.no, ...x.why] : x.why }))
      .filter(({ g, no, why }) => !f.fits || (!(how.bag ? no : why.length) && (g.price || 0) <= left && (g.rep || 0) <= m.repLeft));
    $('#swb-list').innerHTML = found.slice(0, limit).map(({ g, no, why }) => `<details class="ref"><summary><span class="row spread swb-buy"><span><b>${esc(g.name)}</b> <span class="small">${esc(priceOf(g))}</span></span><button class="chip primary" data-buy="${esc(B.stockKey(g))}" aria-label="Buy ${esc(g.name)}" ${no ? 'disabled' : ''}>Buy</button></span>
        <span class="muted small">${esc(itemLine(g) || g.note || '')}${g.grade && b.classes[FAIRY] && g.grade === B.gradeFor(b.classes[FAIRY]) ? ` · <b>right for ${esc(c.name)} now</b>` : ''}</span>${why.length ? `<br><span class="warn small">${esc(why.join('; '))}</span>` : ''}</summary>${itemBody(g)}</details>`).join('')
      + (found.length > limit ? `<button class="wide" data-more>Show more (${found.length - limit})</button>` : '') || '<p class="muted">Nothing matches. Turn off "Only what I can use and afford" to see everything.</p>';
    if (found.length <= limit) $('#swb-list').innerHTML += offHint(true);
  };
  draw();
  const refilter = () => { f.kind = $('#swb-kind').value; f.group = $('#swb-group').value; f.fits = $('#swb-fits').checked; if (party) { how.purse = $('#swb-purse').checked; how.bag = $('#swb-bag').checked; } limit = SHOP_PAGE; draw(); };
  $('#swb-q').addEventListener('input', refilter);
  el.addEventListener('change', (e) => { if (e.target.id !== 'swb-q') refilter(); });
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-more]')) { limit += SHOP_PAGE; draw(); return; }
    const t = e.target.closest('[data-buy]');
    if (!t) return;
    e.preventDefault(); // the button sits inside a <summary>
    if (t.disabled) return;
    const item = B.fromStock(t.dataset.buy);
    const no = I.buy(c, item, how);
    if (no) { toast(no); return; }
    changed(c);
    Object.assign(d, B.derive(b));
    draw();
    toast(item.price == null && !item.sell ? `Added ${item.name}. Set its price in your gear.` : `Bought ${item.name}`);
  });
}

/** Something that isn't in the books. */
function openCustom() {
  const c = SW.pc();
  const f = (id, label, type = 'number', value = '') => `<label>${label}<input type="${type}" id="swb-${id}" value="${value}"></label>`;
  const el = sheet('Something else', `${f('name', 'Name', 'text')}
    <label>Kind<select id="swb-kind">${option('item', 'Item', true)}${option('weapon', 'Weapon')}${option('armor', 'Armor')}${option('shield', 'Shield')}</select></label>
    <div id="swb-numbers"></div>${f('price', 'Price (G)')}
    <label>Notes<textarea rows="2" id="swb-note"></textarea></label><button class="primary wide" data-add>Add</button>`);
  const v = (id) => el.querySelector(`#swb-${id}`)?.value.trim() ?? '';
  const draw = () => {
    const k = v('kind');
    el.querySelector('#swb-numbers').innerHTML = k === 'item' ? '' : `<div class="sw-fields">${k === 'weapon'
      ? `<label>Category<select id="swb-cat">${B.book().weaponCats.map((x) => option(x.name, x.name)).join('')}</select></label><label>Hands<select id="swb-hands">${option('1H', 'One')}${option('2H', 'Two')}</select></label>${f('min', 'Minimum Strength')}${f('acc', 'Accuracy')}${f('power', 'Power')}${f('crit', 'Crit Value', 'number', 10)}${f('extra', 'Extra Damage')}`
      : `${k === 'armor' ? `<label>Category<select id="swb-cat">${B.book().armorCats.filter((x) => x !== 'Shields').map((x) => option(x, x)).join('')}</select></label>` : ''}${f('min', 'Minimum Strength')}${f('eva', 'Evasion')}${f('def', 'Defense')}`}</div>`;
  };
  el.querySelector('#swb-kind').addEventListener('change', draw);
  el.querySelector('[data-add]').addEventListener('click', () => {
    if (!v('name')) return toast('Give it a name');
    const kind = v('kind');
    const item = { id: 'custom', custom: true, name: v('name'), kind, price: num(v('price')), note: v('note') };
    if (kind === 'weapon') Object.assign(item, { rank: 'B', modes: [{ cat: v('cat'), rank: 'B', stance: v('hands'), min: num(v('min')), acc: num(v('acc')), power: v('power') === '' ? null : num(v('power')), crit: v('crit') === '' ? null : num(v('crit')), extra: num(v('extra')) }] });
    if (kind === 'armor' || kind === 'shield') Object.assign(item, { rank: 'B', cat: kind === 'shield' ? 'Shields' : v('cat'), min: num(v('min')), eva: num(v('eva')), def: num(v('def')) });
    B.buy(c.build, item);
    closeSheet(); changed(c);
  });
}

// ---------- 7. finish ----------
function finishStep(c, b, d) {
  const bad = B.problems(b, d);
  return `<section class="card"><h3>${bad.length ? 'Left to do' : 'Everything is filled in'}</h3>
    ${bad.map(([step, text, soft]) => `<div class="row spread"><span class="${soft ? 'muted' : 'warn'} small">${esc(text)}</span><button class="chip" data-act="swbStep" data-id="${step}">Go</button></div>`).join('')}
    ${c.name === SW.FIRST_NAME ? `<div class="row spread"><span class="muted small">Still called ${SW.FIRST_NAME}</span><button class="chip" data-act="renamePc">Rename</button></div>` : ''}
    ${bad.length ? '<p class="muted small">You can finish anyway and come back later.</p>' : ''}
    <label class="toggle"><input type="checkbox" data-act="swbFree" ${b.free ? 'checked' : ''}> Let me break the rules <span class="muted small">(blocked choices become warnings)</span></label></section>
  ${b.done ? '' : storyEntry(b)}
  ${workCard(c)}
  ${historyCard(b)}
  <section class="card"><h3>Looks and personality</h3>
    ${aboutLines(who(c)) || '<p class="muted small">Face, body, noticeable features, personality, how they talk, and hooks. Roll it all, keep what you like and change the rest. It never changes any numbers.</p>'}
    <button class="wide" data-act="swbPerson">${hasAbout(who(c)) ? '✎ Edit or reroll' : '🎲 Generate'}</button></section>
  <section class="card"><h3>About ${esc(c.name)}</h3>
    ${ST.offered() ? `<div class="chip-row"><button class="chip" data-act="styNames">🎲 Name ideas</button><button class="chip" data-act="styPersonality">🎲 Creeds and pride</button><button class="chip" data-act="styBond">🎲 Tie to another character</button><button class="chip" data-act="styFaith">🎲 Faith</button></div>` : ''}
    <div class="sw-fields">${INFO.map(([k, l]) => `<label>${l}<input type="text" data-swb="info" data-key="${k}" value="${esc(b.info[k] || '')}"></label>`).join('')}</div>
    <label>${hasAbout(who(c)) ? 'More about looks' : 'Looks'}<textarea rows="2" data-swb="info" data-key="looks">${esc(b.info.looks || '')}</textarea></label>
    ${ST.offered() || PERSONALITY.some(([k]) => b.info[k]) ? PERSONALITY.map(([k, l]) => `<label>${l}<textarea rows="2" data-swb="info" data-key="${k}">${esc(k === 'creed' ? ST.creedText(b.info.creed) : b.info[k] || '')}</textarea></label>${k === 'creed' ? '<p class="muted small">Two principles: one they live by helps them decide, and one they reject is something they avoid or fight. The words in parentheses are other choices, so keep the one that fits. Roleplay only.</p>' : ''}`).join('') : ''}
    <label>Story<textarea rows="4" data-swb="info" data-key="story">${esc(b.info.story || '')}</textarea></label></section>`;
}

// =============================================================
// Finished sheet
// =============================================================
const editChip = (step, label = 'Change') => `<button class="chip" data-act="swbEdit" data-id="${step}">${label}</button>`;
const classText = (b) => Object.entries(b.classes).sort((x, y) => y[1] - x[1]).map(([n, l]) => `${n} ${l}`).join(', ');

/** Everything on the sheet that is rolled with 2d. */
const sheetChecks = (d) => [
  ...['eva', 'fort', 'will'].map((k) => ({ key: k, name: d.stats[k].name, sv: d.stats[k].value, kind: 'check' })),
  ...d.magic.map((m) => ({ key: m.key, name: `Cast ${m.magic}`, sv: m.cast, kind: 'contest' })),
  ...d.checks,
];

function sheetPage(c) {
  const b = c.build;
  const d = B.derive(b);
  const st = d.stats;
  const bad = B.problems(b, d).filter(([, , soft]) => !soft);
  const feats = d.known.map((k) => ({ k, f: B.featById(k.id) }));
  const listed = d.magic.filter((m) => m.cls !== ARCANIST); // Arcane Magic has its own card
  return `
  ${ui.results.swordworld ? resultCard(ui.results.swordworld) : ''}
  ${favCard(c)}
  ${vitals(c)}
  ${graceCard(c)}
  ${formCard(c)}
  ${fieldCards(c)}
  ${fairyCard(c)}
  ${daemonCard(c)}
  ${arcaneCard(c)}
  ${abyssCards(c)}
  <section class="card"><div class="row spread"><h3>${esc(c.name)}</h3><button class="chip" data-act="renamePc">Rename</button></div>
    ${d.sections.length ? `<p class="small">These are the numbers of the <b>${esc(F.formOf(b).main.name)}</b>, the Main Section.</p>` : ''}
    <p>${esc(d.race?.name || 'No race')}${d.race?.kind ? ` (${esc(d.race.kind)})` : ''}, level ${d.level}<br><span class="muted">${esc(classText(b))}</span></p>
    ${bad.length ? `<p class="warn small">${bad.length} thing${bad.length > 1 ? 's' : ''} to check. ${editChip('finish', 'Show')}</p>` : ''}
    ${abilityGrid(d)}
    <div class="swb-grid">${tile('hp', 'HP', st.hp.value)}${tile('mp', 'MP', st.mp.value)}${tile('fort', 'Fortitude', st.fort.value)}${tile('will', 'Willpower', st.will.value)}
      ${tile('eva', 'Evasion', st.eva.value, st.eva.cls)}${tile('def', 'Defense', st.def.value)}${tile('move', 'Movement', `${st.move.value}m`, d.fullMove == null ? 'no Full Move' : `Full ${d.fullMove}m`)}
      ${d.magic.map((x) => tile(x.key, x.magic, x.power, 'Magic Power')).join('')}</div>
    <p class="muted small">Tap a number to see where it comes from or change it by hand.</p></section>
  <section class="card"><div class="row spread"><h3>Attacks${d.sections.length ? `: ${esc(F.formOf(b).main.name)}` : ''}</h3>${editChip('gear')}</div>
    ${d.attacks.map((a) => `<div class="sw-weapon"><div class="row swb-attack"><button class="swb-link" data-act="swbAttack" data-id="${esc(a.key)}"><b>${esc(a.name)}</b><br>
      <span class="${a.why ? 'warn' : 'muted'} small">${a.why ? esc(a.why) : `Accuracy ${a.acc} · ${a.power == null ? 'Power from the bullet' : `Power ${a.power}`} · Crit ${a.crit == null ? '—' : a.crit + (a.critDown ? -1 : 0)} · Extra ${signed(a.extra)}${a.range ? ` · Range ${esc(a.range)}` : ''}`}</span></button>${star('weapon', `s-${a.key}`, a.name, 'icon-btn')}</div>
      ${a.why && !b.free ? '' : `<div class="row"><button class="grow" data-act="swbHit" data-id="${esc(a.key)}">🎯 Accuracy</button><button class="grow" data-act="swbDmg" data-id="${esc(a.key)}">💥 Damage</button></div>`}</div>`).join('') || '<p class="muted small">No weapon in use.</p>'}
    <button class="wide" data-act="swTab" data-id="rolls">⚔️ Rolls screen <span class="muted small">(target numbers, bonuses)</span></button></section>
  ${sectionCards(c, d)}
  ${skillCard(c, d)}
  <section class="card"><h3>Checks</h3><div class="chip-row">${sheetChecks(d).map((k) => `<span class="chip fav"><button data-act="swbRoll" data-id="${esc(k.key)}">🎲 ${esc(k.name)} ${signed(k.sv)}</button>${star('check', `s-${k.key}`, k.name, 'x')}<button class="x" data-act="swbStat" data-id="${esc(k.key)}" aria-label="${esc(k.name)}: where it comes from">✎</button></span>`).join('')}</div></section>
  ${mountCard(c)}
  ${workCard(c)}
  ${tieCard(c)}
  ${progress(c)}
  <section class="card"><div class="row spread"><h3>Combat feats</h3>${editChip('feats')}</div>
    ${feats.map(({ k, f }) => `<details class="ref"><summary><b>${esc(B.featName(f, k.pick))}</b> <span class="muted small">${esc(f.sum || '')}${k.auto || k.bonus ? ` · from ${esc(k.auto || k.bonus)}` : ''}</span>${star('lib', `feat-${f.id}`, f.name)}</summary>${featBody(f)}</details>`).join('')}
    ${Object.entries(b.learned || {}).filter(([n, t]) => t && b.classes[n]).map(([n, t]) => `<h4>${esc(B.classByName(n).learn.what)}</h4>${lines(t).map((name) => learnedRow(n, name)).join('')}`).join('')}</section>
  ${schoolCard(c)}
  ${L.library() && listed.length ? `<section class="card"><h3>Spells</h3><p class="muted small">Every spell of the class up to your level. Open one to cast it.${b.classes.Priest && !L.godOf(b) ? ' To leave out what other gods grant, fill in a Faith under About.' : ''}</p>${speechNote(c)}${listed.filter((m) => !F.speechBlock(b, m.cls)).map((m) => `<button class="wide" data-act="libList" data-sec="spells" data-cls="${esc(m.cls)}" data-max="${m.level}">📚 ${esc(m.magic)} ${m.cls === FAIRY ? 'you can cast today' : `to level ${m.level}`}</button>`).join('')}</section>` : ''}
  <section class="card"><div class="row spread"><h3>${esc(d.race?.name || 'Race')} and languages</h3>${editChip('race')}</div>
    ${(d.race?.abilities || []).concat((d.race?.enhanced || []).filter((a) => a.level <= d.level)).map((a) => `<details class="ref"><summary><b>${esc(a.name)}</b>${star('ability', a.name, a.name)}</summary><p class="small">${para(a.text)}</p></details>`).join('')}
    <p class="small">${B.languages(b).list.map((l) => `${esc(l.name)}${l.speak && l.write ? '' : l.speak ? ' (speak)' : ' (write)'}`).join(', ')}</p></section>
  <section class="card"><div class="row spread"><h3>Gear</h3>${editChip('gear')}</div>
    ${b.gear.map((g) => { const item = B.itemOf(g); return `<details class="ref"><summary>${esc(item.name)}${g.qty > 1 ? ` ×${g.qty}` : ''}${g.eq ? ` <span class="muted small">${g.eq === true ? 'in use' : esc(g.eq)}</span>` : ''}${stoneNote(g) || gemNote(g) ? ` <span class="muted small">${stoneNote(g) || gemNote(g)}</span>` : ''}${star('gear', g.uid, item.name)}</summary>${itemBody(item)}${useChip(g)}${gemChip(c, g)}${g.sword ? '' : `<button class="chip" data-act="swbSell" data-id="${g.uid}">${useChip(g) ? 'Sell or remove' : 'Use up, sell or remove'}</button> ${enhanceChip(g)}`}</details>`; }).join('') || '<p class="muted small">Nothing yet.</p>'}</section>
  <section class="card"><div class="row spread"><h3>About</h3>${editChip('finish')}</div>
    <p class="small">${b.bg ? `Background: ${esc(b.bg.name)}<br>` : ''}${[...INFO, ...PERSONALITY].filter(([k]) => b.info[k]).map(([k, l]) => `${l}: ${esc(k === 'creed' ? ST.creedText(b.info.creed) : b.info[k])}<br>`).join('')}</p>
    ${aboutLines(who(c))}
    <button class="wide" data-act="swbPerson">${hasAbout(who(c)) ? '✎ Looks and personality' : '🎲 Generate looks and personality'}</button>
    ${b.info.looks ? `<p>${para(b.info.looks)}</p>` : ''}${b.info.story ? `<p>${para(b.info.story)}</p>` : ''}
    ${OB.obsidianOn() ? `<button class="wide" data-act="swbSend">📤 Send sheet to Obsidian${b.sentAt && !OB.needsSend(b) ? ' <span class="muted small">(up to date)</span>' : ''}</button>
    <p class="muted small">Goes to ${esc(OB.characterPath(c))}, a note the app rewrites each time. Your own sheet notes are never touched.</p>` : ''}
    <button class="wide" data-act="swbRefill">↻ Refill Rolls from this sheet</button></section>`;
}

/** The names in a "learned" box, one per line. */
const lines = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
/** A learned technique, song, stunt or evocation; opens when the library knows it. */
function learnedRow(cls, name) {
  const r = L.byName(cls, name);
  return r ? `<details class="ref"><summary><b>${esc(name)}</b> <span class="muted small">${esc(r.sum || '')}</span>${star('lib', r.id, r.name)}</summary>${entryBody(r.of)}</details>` : `<p>${esc(name)}</p>`;
}

/** Tick what a class has learned. Names typed by hand stay in the list. */
function openLearn(cls) {
  const c = SW.pc(); const b = c.build;
  const level = b.classes[cls] || 0;
  const el = sheet(B.classByName(cls).learn.what, '<p id="swb-learn-n"></p><div id="swb-learn"></div>');
  const box = el.querySelector('#swb-learn');
  const needs = (e) => { const why = e.kind === 'weaving' && A.weaveBlock(b, e); return why ? `<br><span class="warn small">Needs ${esc(why)}</span>` : ''; };
  const draw = () => {
    const have = lines(b.learned?.[cls]);
    const known = new Set(have.map((n) => L.byName(cls, n)?.id));
    el.querySelector('#swb-learn-n').innerHTML = `Chosen: <b>${have.length}</b> of ${B.learnCount(cls, B.derive(b))}`;
    const open = new Set([...box.querySelectorAll('details[open]')].map((x) => x.dataset.id));
    if (cls === 'Heritor') {
      const mine = L.search({ cls, max: level, keep: known }).filter((r) => b.free || !r.of.race || r.of.race === b.race);
      box.innerHTML = (F.formOf(b)?.parts ? '' : '<p class="warn small">Infusions only help Diablos, Drakes, Basilisks and Scissorscorpions.</p>') + mine.map((r) => {
        const p = infusionPick(b, r, have);
        return `<details class="ref" data-id="${esc(r.id)}" ${open.has(r.id) ? 'open' : ''}><summary><span class="row spread swb-buy"><span><b>${esc(r.name)}</b> <span class="muted small">level ${r.lvl}</span></span>${p.many ? '' : p.chips}</span><span class="small">${esc(r.sum || '')}</span>${p.why ? `<br><span class="warn small">${esc(p.why)}</span>` : ''}${p.many ? `<span class="chip-row">${p.chips}</span>` : ''}</summary>${entryBody(r.of)}</details>`;
      }).join('');
      return;
    }
    box.innerHTML = L.search({ cls, max: level, keep: known }).filter((r) => r.sec !== 'mounts').map((r) => `<details class="ref" data-id="${esc(r.id)}" ${open.has(r.id) ? 'open' : ''}><summary><span class="row spread swb-buy"><span><b>${esc(L.mark(r.of))}${esc(r.name)}</b> <span class="muted small">level ${r.lvl}</span></span><button class="chip ${known.has(r.id) ? 'primary' : ''}" data-learn="${esc(r.id)}">${known.has(r.id) ? '✓ Learned' : 'Learn'}</button></span><span class="small">${esc(r.sum || '')}</span>${needs(r.of)}</summary>${entryBody(r.of)}</details>`).join('') || '<p class="muted">Nothing at this level.</p>';
  };
  draw();
  el.addEventListener('click', (e) => {
    const x = e.target.closest('[data-infuse]');
    if (x) {
      e.preventDefault();
      if (x.disabled) return;
      const had = lines(b.learned?.[cls]); const line = x.dataset.infuse;
      b.learned = { ...b.learned, [cls]: (had.includes(line) ? had.filter((n) => n !== line) : [...had, line]).join('\n') };
      B.touch(c); draw(); emit();
      return;
    }
    const t = e.target.closest('[data-learn]');
    if (!t) return;
    e.preventDefault(); // the button sits inside a <summary>
    const r = L.rows().find((x) => x.id === t.dataset.learn);
    const have = lines(b.learned?.[cls]);
    const rest = have.filter((n) => L.byName(cls, n)?.id !== r.id);
    b.learned = { ...b.learned, [cls]: (rest.length < have.length ? rest : [...have, r.name]).join('\n') };
    B.touch(c);
    draw(); emit();
  });
}
/** Where a number comes from, with room for a change by hand. */
function openStat(key) {
  const c = SW.pc(); const b = c.build;
  const d = B.derive(b);
  const ability = B.ABILITIES.find(([k]) => k === key);
  const s = ability ? { name: ability[1], value: d.scores[key], parts: d.scoreParts[key].filter(([, n]) => n) } : d.stats[key];
  if (!s) return;
  const el = sheet(s.name, `<table class="mon-table swb-sum">${s.parts.map(([label, n], i) => `<tr><td>${esc(label)}</td><td>${i ? signed(n) : n}</td></tr>`).join('')}
      <tr><td><b>Total</b></td><td><b>${s.value ?? '—'}</b></td></tr></table>
    ${s.note ? `<p class="muted small">${esc(s.note)}</p>` : ''}
    ${s.options?.length ? `<label>Dodge with<select id="swb-evade">${option('', 'The best one', !b.evadeWith)}${s.options.map((o) => option(o.cls, `${o.cls}${o.why ? ` (${o.why})` : ''}`, b.evadeWith === o.cls)).join('')}</select></label>` : ''}
    ${s.value == null ? '' : `<label>Change by hand <span class="small">(added to the total)</span><input type="number" id="swb-adj" value="${b.adj[key] || ''}" placeholder="0"></label>
    <button class="primary wide" data-ok>Save</button>`}`);
  el.querySelector('[data-ok]')?.addEventListener('click', () => {
    const n = num(el.querySelector('#swb-adj').value);
    if (n) b.adj[key] = n; else delete b.adj[key];
    const ev = el.querySelector('#swb-evade');
    if (ev) b.evadeWith = ev.value;
    closeSheet(); changed(c);
  });
}

function openAttack(key) {
  const c = SW.pc(); const b = c.build;
  const a = B.derive(b).attacks.find((x) => x.key === key);
  if (!a) return;
  const table = (title, parts, total) => `<h4>${title}</h4><table class="mon-table swb-sum">${parts.map(([l, n], i) => `<tr><td>${esc(l)}</td><td>${i ? signed(n) : n}</td></tr>`).join('')}<tr><td><b>Total</b></td><td><b>${total}</b></td></tr></table>`;
  const el = sheet(a.name, `${table('Accuracy', a.accParts, a.acc)}${table('Extra Damage', a.dmgParts, a.extra)}
    ${a.options.length > 1 ? `<label>Attack with<select id="swb-with">${option('', 'The best one', !b.attackWith[a.uid])}${a.options.map((o) => option(o, o, b.attackWith[a.uid] === o)).join('')}</select></label>` : ''}
    ${a.why ? `<p class="warn small">${esc(a.why)}</p>` : ''}${itemBody(a.item)}`);
  el.querySelector('#swb-with')?.addEventListener('change', (e) => { b.attackWith[a.uid] = e.target.value; closeSheet(); changed(c); });
}

function openSet() {
  const c = SW.pc(); const b = c.build;
  const r = B.raceById(b.race);
  const old = b.set == null ? [] : b.sets[b.set];
  const el = sheet('Dice for your ability scores', `<p class="muted small">Totals of the dice only. The base scores are added for you.</p>
    <div class="sw-fields">${B.ABILITIES.map(([, n], i) => `<label>${n} <span class="small">${esc(r.dice['ABCDEF'[i]])}</span><input type="number" inputmode="numeric" data-die value="${old[i] ?? ''}"></label>`).join('')}</div>
    <button class="primary wide" data-ok>Save</button>`);
  el.querySelector('[data-ok]').addEventListener('click', () => {
    const cells = [...el.querySelectorAll('[data-die]')];
    if (cells.some((x) => x.value.trim() === '')) return toast('Fill in all six');
    if (b.set == null) { b.sets.push([]); b.set = b.sets.length - 1; }
    b.sets[b.set] = cells.map((x) => num(x.value));
    closeSheet(); changed(c);
  });
}

/** What a level brought, in a few words. */
/** What a level brings, in words. `skip` 'feat' leaves out the new learning slot. */
export function gains(was, now, skip = '') {
  const out = ['hp', 'mp', 'fort', 'will', 'eva'].filter((k) => now.stats[k].value !== was.stats[k].value).map((k) => `${now.stats[k].name} ${was.stats[k].value} → ${now.stats[k].value}`);
  if (skip !== 'feat' && now.slots.length > was.slots.length) out.push('new combat feat');
  const had = new Set(was.known.map((k) => k.id));
  out.push(...now.known.filter((k) => k.auto && !had.has(k.id)).map((k) => B.featById(k.id).name));
  return out.join(', ') || 'Level up';
}

// =============================================================
// Taps
// =============================================================
/** The attack behind a sheet button, ready to roll. */
const weapon = (el) => {
  const w = B.asWeapon(B.derive(SW.pc().build).attacks.find((a) => a.key === el.dataset.id));
  return { ...w, lastPower: SW.pc().weapons.find((x) => x.id === w.id)?.lastPower };
};
const own = (el) => SW.pc().build.gear.find((g) => g.uid === (el.dataset.uid || el.dataset.id));
/** Run a change on the current build, then save and redraw. */
const edit = (fn) => (el) => { const c = SW.pc(); fn(c.build, el, c); changed(c); };

export const actions = {
  swbPerson: () => { const c = SW.pc(); openMaker(who(c), { title: c.name, save: () => { B.touch(c); save('swPlay'); emit(); } }); },
  swbNew: async () => {
    const name = (await askText('Character name'))?.trim();
    if (!name) return;
    // The empty "My character" every campaign starts with is reused.
    const spare = SW.party().find(B.untouched);
    const c = spare || SW.addPc(name);
    c.name = name;
    SW.play().active = c.id;
    ui.swbEdit = false;
    B.startBuild(c);
    goTop(); emit();
  },
  swbStart: () => { ui.swbEdit = false; B.startBuild(SW.pc()); goTop(); emit(); },
  swbStep: (el) => { SW.pc().build.step = el.dataset.id; save('swPlay'); goTop(); emit(); },
  swbEdit: (el) => { ui.swbEdit = true; SW.pc().build.step = el.dataset.id; save('swPlay'); goTop(); emit(); },
  swbDone: () => {
    const c = SW.pc();
    const first = !c.build.done;
    const said = c.build.said || {};
    const up = Object.entries(c.build.classes).filter(([n, l]) => l > (said[n] || 0));
    if (!first && c.build.said && up.length) addLog('track', `${c.name}: ${up.map(([n, l]) => `${n} ${l}`).join(', ')}`);
    c.build.said = { ...c.build.classes }; // levels already in the log
    c.build.done = true;
    ui.swbEdit = false;
    if (first) { addLog('track', `${c.name}: character sheet finished`); toast('Done. The Rolls screen is filled in.'); }
    goTop(); changed(c);
  },
  swbFree: edit((b, el) => { b.free = el.checked; }),

  swbRace: async (el) => {
    const c = SW.pc(); const b = c.build;
    if (b.bg && !(await askConfirm('Changing race clears the background, ability scores and classes. Feats and gear stay.', 'Change race'))) return;
    B.pickRace(b, el.dataset.id);
    b.step = 'background';
    goTop(); changed(c);
  },
  swbBg: edit((b, el) => { B.pickBackground(b, +el.dataset.i); goTop(); }),
  swbRollBg: edit((b, el) => {
    const n = B.rollDice('2d');
    const list = B.raceById(b.race).backgrounds;
    const i = list.findIndex((x) => x.src === el.dataset.src && x.roll && n >= x.roll[0] && n <= x.roll[1]);
    if (i < 0) { toast(`Rolled ${n}`); return; }
    const why = B.bgBlock(list[i], b);
    if (why) { toast(`Rolled ${n}: ${list[i].name} needs ${why}. Roll again.`); return; }
    B.pickBackground(b, i);
    toast(`Rolled ${n}: ${list[i].name}`);
    goTop();
  }),

  swbRollSet: edit((b) => { b.sets.push(B.rollSet(B.raceById(b.race))); }),
  swbSet: edit((b, el) => { b.set = +el.dataset.i; }),
  swbTypeSet: () => openSet(),
  swbBuyOn: edit((b) => B.startBuying(b)),
  swbBuyOff: edit((b) => B.stopBuying(b)),
  swbBuyBase: edit((b, el) => { b.buy = el.checked ? 'all' : 'dice'; if (el.checked) b.bg.base = [7, 7, 7]; }),
  swbClearSets: async () => {
    if (!(await askConfirm('Clear all the rolled sets?', 'Clear'))) return;
    const c = SW.pc();
    c.build.sets = []; c.build.set = null;
    changed(c);
  },
  swbGrowRoll: edit((b) => { b.grow = [B.rollDice('1d'), B.rollDice('1d')]; }),
  swbGrow: edit((b, el) => { b.growth[+el.dataset.i]++; b.grow = null; }),
  swbGrowStep: edit((b, el) => { b.growth[+el.dataset.i] = Math.max(0, b.growth[+el.dataset.i] + +el.dataset.d); }),
  swbGrowReset: edit((b) => { b.growth = [0, 0, 0, 0, 0, 0]; b.grow = null; }),
  swbAverage: edit((b, el) => { b.growth = [...B.highRow(b).average[+el.dataset.i]]; b.grow = null; }),

  swbClass: edit((b, el) => {
    const up = +el.dataset.d > 0;
    if (up && B.classBlock(b, el.dataset.i)) return;
    const was = B.derive(b);
    B.setClass(b, el.dataset.i, (b.classes[el.dataset.i] || 0) + (up ? 1 : -1));
    if (up && b.done) toast(gains(was, B.derive(b)));
  }),
  swbFeat: (el) => openFeats(+el.dataset.i),
  ...schoolActions({ edit, own, featBody, closeSheet, changed }),

  swbShop: () => openShop(),
  swbCustom: () => openCustom(),
  swbSell: (el) => {
    const c = SW.pc();
    if (c.build.done) { openPart(own(el)); return; }
    c.build.gear = c.build.gear.filter((g) => g !== own(el));
    changed(c);
  },
  swbEquip: edit((b, el) => {
    const g = own(el);
    const kind = B.itemOf(g).kind;
    // Only one suit of armor and one shield count, so they swap over.
    if (el.checked && kind !== 'weapon') b.gear.forEach((x) => { if (B.itemOf(x).kind === kind) x.eq = null; });
    g.eq = el.checked || null;
  }),
  swbSplit: edit((b, el) => { B.splitOff(b, own(el)); }),
  swbRent: edit((b, el) => {
    const g = own(el);
    g.rented = el.checked;
    if (el.checked) g.paid = B.itemOf(g).rent; else delete g.paid;
  }),
  swbDenude: edit((b, el) => { own(el).denuded = el.checked; }),
  swbGiant: edit((b, el) => { own(el).giant = el.checked; }),
  swbImplement: edit((b, el) => { own(el).implement = el.checked; }),
  swbKnife: edit((b, el) => { own(el).knife = el.checked; }),

  swbStat: (el) => openStat(el.dataset.id),
  swbLearn: (el) => openLearn(el.dataset.cls),
  swbRoll: (el) => {
    const k = sheetChecks(B.derive(SW.pc().build)).find((x) => x.key === el.dataset.id);
    doCheck(k.name, k.sv, k.kind);
  },
  swbHit: (el) => rollHit(weapon(el)),
  swbDmg: (el) => rollDmg(weapon(el)),
  swbAttack: (el) => openAttack(el.dataset.id),
  swbRefill: async () => {
    if (!(await askConfirm('Put the numbers from this sheet back on the Rolls screen? Changes you made there to sheet entries are lost. Entries you added yourself stay.', 'Refill'))) return;
    const c = SW.pc();
    B.syncRolls(c, { reset: true });
    save('swPlay'); toast('Rolls refilled'); emit();
  },
  swbSend: () => {
    const c = SW.pc();
    const link = OB.replaceURI(OB.characterPath(c), OB.characterNote(c));
    OB.markSent(c.build); save('swPlay'); emit();
    OB.go(link);
  },
};

// =============================================================
// Fields
// =============================================================
const FIELDS = {
  high: (b, el) => { b.high = el.value || null; b.grow = null; },
  opt: (b, el) => B.pickBackground(b, b.bg.i, +el.value),
  base: (b, el) => { b.bg.base[+el.dataset.i] = num(el.value); },
  point: (b, el) => { b.sets[b.set][+el.dataset.i] = num(el.value); },
  home: (b, el) => { b.home = el.value; },
  choice: (b, el) => { b.choice = el.value; },
  species: (b, el) => B.pickSpecies(b, el.value),
  curse: (b, el) => { if (el.value) b.curse = A.newCurse(b, el.value); else delete b.curse; },
  as: (b, el) => { own(el).as = el.value; },
  instead: (b, el) => { b.instead = { ...b.instead, [el.dataset.id]: el.value }; if (!el.value) delete b.instead[el.dataset.id]; },
  sword: (b, el) => F.setSword(b, el.value),
  swordUp: (b, el) => { F.swordOf(b).up = num(el.value); },
  lang: (b, el) => { langPick(b, el).name = el.value; },
  langMode: (b, el) => { langPick(b, el).mode = el.value; },
  learned: (b, el) => { b.learned = { ...b.learned, [el.dataset.cls]: el.value }; },
  info: (b, el) => { b.info[el.dataset.key] = el.value.trim(); },
  qty: (b, el) => { own(el).qty = Math.max(1, num(el.value, 1)); },
  paid: (b, el) => { if (el.value === '') delete own(el).paid; else own(el).paid = Math.max(0, num(el.value)); },
  pick: (b, el) => { own(el).pick = el.value; },
  slot: (b, el) => { const g = own(el); B.wear(b, g, el.value); B.splitWorn(b); if (!el.value) B.restack(b, g); },
};
function langPick(b, el) {
  const list = b.langs[el.dataset.cls] ??= [];
  for (let k = 0; k <= +el.dataset.i; k++) list[k] ??= { name: '', mode: 's' };
  return list[+el.dataset.i];
}

export function onChange(el) {
  const key = el.dataset.swb;
  if (!key) return;
  const c = SW.pc();
  FIELDS[key](c.build, el);
  // Redrawing would steal the keyboard from the next text box, so plain text is only saved.
  if (key === 'info' || key === 'learned') B.touch(c); else changed(c);
}
