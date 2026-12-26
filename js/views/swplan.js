// =============================================================
// views/swplan.js — planning ahead, and classes side by side
// -------------------------------------------------------------
// The plan page of a character and the Library's comparison of up to
// three classes. Rules live in ../swplan.js.
// =============================================================

import { ui, emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, askConfirm } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as L from '../swlibrary.js';
import * as PL from '../swplan.js';
import { gains, pickFeat } from './swbuilder.js';

const N = (n) => Number(n).toLocaleString('en-US');
const { signed } = SW;
const me = () => SW.pc();
const done = (c) => { B.touch(c); emit(); };
const option = (v, label, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(label)}</option>`;

// ---------- the plan of a character ----------
/** The line on the sheet that leads to the plan. */
export function planLine(b) {
  const list = PL.steps(b);
  return `<button class="wide" data-act="planOpen">🧭 Plan ahead${list.length ? ` <span class="muted small">(next: ${esc(list[0].cls)} ${list[0].lvl})</span>` : ''}</button>`;
}

export function planPage(c) {
  const b = c.build;
  const w = PL.walk(b);
  const x = B.xp(b);
  const why = PL.takeBlock(b);
  return `<section class="card"><div class="row spread"><h3>Plan for ${esc(c.name)}</h3><button class="chip primary" data-act="swbDone">Back to the sheet</button></div>
    <p>XP to spend now: <b>${N(x.left)}</b>${w.rows.length ? `<br>The whole plan: <b>${N(w.total)}</b>${w.total > x.left ? `, so <b>${N(w.total - x.left)}</b> still to earn` : ''}` : ''}</p>
    ${w.rows.length ? totals(w) : '<p class="muted small">Put the class levels you want in order. The app adds up the XP and shows what each step brings. Nothing changes on the sheet until you take a step.</p>'}</section>
  ${adder(b)}
  ${w.rows.length ? `<section class="card"><h3>Steps</h3>${w.rows.map((r, i) => stepRow(b, r, i)).join('')}
    <button class="wide ${why ? '' : 'primary'}" data-act="planTake" ${why ? 'disabled' : ''}>Take the first step${why ? ` <span class="small">(${esc(why)})</span>` : ''}</button>
    <button class="chip danger" data-act="planClear">Clear the plan</button>
    <p class="muted small">Ability growth isn't counted, because it comes from sessions and dice. Gear stays as it is now, without any form or temporary effect.</p></section>` : ''}`;
}

/** The numbers now and at the end. */
function totals({ start, end }) {
  const magic = (d, cls) => d.magic.find((m) => m.cls === cls)?.power;
  const best = (d) => { const list = d.attacks.filter((a) => !a.why); return list.length ? Math.max(...list.map((a) => a.acc)) : null; };
  const rows = [['Level', start.level, end.level], ...['hp', 'mp', 'fort', 'will', 'eva'].map((k) => [end.stats[k].name, start.stats[k].value, end.stats[k].value]),
    ['Best Accuracy', best(start), best(end)], ...end.magic.map((m) => [m.magic, magic(start, m.cls), m.power])].filter(([, p, q]) => p != null || q != null);
  return `<table class="swl-table"><tr><th></th><th>Now</th><th>At the end</th></tr>${rows.map(([n, p, q]) => `<tr><td>${esc(n)}</td><td>${p ?? '–'}</td><td>${p === q ? q : `<b>${q ?? '–'}</b>`}</td></tr>`).join('')}</table>`;
}

function adder(b) {
  const open = B.book().classes.filter((k) => PL.planned(b, k.name) < PL.ceiling(b, k.name));
  const cls = open.find((k) => k.name === ui.drafts.planCls)?.name || '';
  const from = cls ? PL.planned(b, cls) + 1 : 0;
  const to = cls ? Math.min(PL.ceiling(b, cls), Math.max(from, Number(ui.drafts.planTo) || from)) : 0;
  const have = (k) => { const n = PL.planned(b, k.name); return n ? `${k.name} (${n})` : k.name; };
  return `<section class="card"><h3>Add class levels</h3><div class="sw-fields">
      <label>Class<select data-draft="planCls" data-rerender>${option('', 'Choose…', !cls)}${open.map((k) => option(k.name, have(k), k.name === cls)).join('')}</select></label>
      ${cls ? `<label>Up to level<select data-draft="planTo" data-rerender>${Array.from({ length: PL.ceiling(b, cls) - from + 1 }, (_, i) => from + i).map((n) => option(n, `${n} (${N(B.xpCost(cls, from - 1, n))} XP)`, n === to)).join('')}</select></label>` : ''}</div>
    <button class="wide ${cls ? 'primary' : ''}" data-act="planAdd" data-cls="${esc(cls)}" data-to="${to}" ${cls ? '' : 'disabled'}>Add to the plan</button></section>`;
}

function stepRow(b, r, i) {
  const { slot } = r;
  const move = (by, label, sign) => `<button class="round" data-act="planMove" data-i="${i}" data-d="${by}" aria-label="${esc(r.cls)} ${r.lvl}: ${label}" ${PL.canMove(b, i, by) ? '' : 'disabled'}>${sign}</button>`;
  const magic = r.d.magic.filter((m) => m.power !== r.was.magic.find((o) => o.cls === m.cls)?.power).map((m) => `${m.magic} ${m.power}`);
  return `<div class="plan-step"><div class="counter"><span class="cname"><b>${esc(r.cls)} ${r.lvl}</b> <span class="muted small">${N(r.cost)} XP</span></span>
      ${move(-1, 'earlier', '↑')}${move(1, 'later', '↓')}<button class="round" data-act="planDrop" data-i="${i}" aria-label="${esc(r.cls)} ${r.lvl}: remove">✕</button></div>
    <p class="small">Level ${r.d.level} · ${r.need ? `${N(r.need)} XP to earn` : 'you have the XP'}<br><span class="muted">${esc([gains(r.was, r.d, 'feat'), ...magic].filter(Boolean).join(', '))}</span></p>
    ${slot ? `<button class="chip ${slot.feat ? '' : 'primary'}" data-act="planFeat" data-i="${i}">Feat for level ${slot.level}: ${slot.feat ? esc(B.featName(slot.feat, slot.choice.pick)) : 'choose'}</button>${slot.problems.length ? `<p class="warn small">Needs ${esc(slot.problems.join(', '))}</p>` : ''}` : ''}</div>`;
}

// ---------- classes side by side ----------
const MARKS = [5, 10, 15];
const FIGHT = { melee: 'Melee', throw: 'Thrown', shoot: 'Ranged' };
/** What each class is compared by: [label, class → html]. */
const FACTS = [
  ['Type', (c) => ({ warrior: 'Warrior', wizard: 'Wizard' }[c.kind] || 'Other')],
  ...MARKS.map((n) => [`XP to level ${n}`, (c) => N(B.xpCost(c.name, 0, n))]),
  ['Weapons', (c) => (c.uses || []).map((u) => FIGHT[u] || esc(u)).join(', ')],
  ['Evasion', (c) => (c.evade ? 'Yes' : '')],
  ['Magic', (c) => esc(c.magic || '')],
  ['Spells', (c) => { const n = L.search({ sec: c.arcane ? 'arcane' : 'spells', cls: c.name }).filter((r) => !r.of.npc).length; return n || ''; }],
  ['Checks', (c) => (c.checks || []).map((k) => esc(k.name)).join('<br>')],
  ['Learns', (c) => (c.learn ? `${c.learn.perLevel} ${esc(c.learn.what)} per level` : '')],
  ['Languages', (c) => [...(c.languages || []).map((l) => esc(l.name)), c.learnLanguages && 'One more per level'].filter(Boolean).join('<br>')],
  ['Needs', (c) => esc(c.needs || '')],
  ['Armor', (c) => [c.light && 'Light only, no shield', c.onlyCat && `${esc(c.onlyCat)} gear only`, c.halfStr && 'Strength counts half', c.armorPenalty && `Metal ${signed(c.armorPenalty.metal)} to magic`, c.armorPenalty?.heavy && `Strength 10+ ${signed(c.armorPenalty.heavy)}`].filter(Boolean).join('<br>')],
  ['Feats it brings', (c) => L.featsFor(c.name).auto.map((f) => `${f.auto.level}: ${esc(f.name)}`).join('<br>')],
  ['Not for', (c) => B.book().races.filter((r) => r.restricted?.includes(c.name)).map((r) => esc(r.name)).join(', ')],
  ['Book', (c) => esc(c.src)],
];
const picked = () => (ui.swCompare ??= ['', '', '']);

export function comparePage(back) {
  const all = B.book().classes;
  const names = picked();
  const cols = names.map((n) => B.classByName(n));
  const used = cols.filter(Boolean);
  const rows = FACTS.map(([label, f]) => [label, cols.map((c) => (c ? String(f(c)) : null))]).filter(([, v]) => v.some(Boolean));
  return `<section class="card">${back}
    <div class="cmp-grid">${names.map((n, i) => `<label class="cmp-pick"><b class="small">${esc(n || `Class ${i + 1}`)}</b><select data-act="cmpPick" data-i="${i}" aria-label="Class ${i + 1}">${option('', 'None', !n)}${all.filter((c) => c.name === n || !names.includes(c.name)).map((c) => option(c.name, c.name, c.name === n)).join('')}</select></label>`).join('')}</div>
    ${used.length ? rows.map(([label, v]) => `<h4 class="cmp-label">${label}</h4><div class="cmp-grid">${v.map((x) => `<div class="small">${x === null ? '' : x || '<span class="muted">–</span>'}</div>`).join('')}</div>`).join('')
      : '<p class="muted small">Choose up to three classes.</p>'}</section>
  ${used.map((c) => `<button class="wide" data-act="libPage" data-type="class" data-id="${esc(c.name)}">Open ${esc(c.name)}</button>`).join('')}`;
}

// ---------- taps ----------
const plan = (fn) => (el) => { const c = me(); fn(c.build, el); done(c); };
export const actions = {
  planOpen: () => { ui.swbEdit = 'plan'; document.getElementById('main').scrollTop = 0; emit(); },
  planAdd: plan((b, el) => { PL.add(b, el.dataset.cls, +el.dataset.to); ui.drafts.planTo = ''; }),
  planDrop: plan((b, el) => PL.remove(b, +el.dataset.i)),
  planMove: plan((b, el) => PL.move(b, +el.dataset.i, +el.dataset.d)),
  planClear: async () => {
    const c = me();
    if (await askConfirm('Clear the whole plan? The sheet itself stays as it is.', 'Clear')) { PL.clear(c.build); done(c); }
  },
  planFeat: (el) => {
    const c = me();
    const r = PL.walk(c.build).rows[+el.dataset.i];
    pickFeat(r.build, r.slot, (choice) => { PL.setFeat(c.build, r.slot.level, choice); done(c); });
  },
  planTake: async () => {
    const c = me();
    const [s] = PL.steps(c.build);
    if (!(await askConfirm(`Raise ${s.cls} to level ${s.lvl} for ${N(B.xpCost(s.cls, s.lvl - 1, s.lvl))} XP?`, 'Level up'))) return;
    const r = PL.take(c.build);
    if (!r) return;
    addLog('track', `${c.name}: ${r.cls} ${r.lvl}`, gains(r.was, r.d));
    toast(gains(r.was, r.d));
    c.build.said = { ...c.build.classes }; // it is in the log now
    done(c);
  },
};
/** The class menus of the comparison. */
export function onChange(el) {
  if (el.dataset.act !== 'cmpPick') return;
  picked()[+el.dataset.i] = el.value;
  emit();
}
