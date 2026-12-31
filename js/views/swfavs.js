// =============================================================
// views/swfavs.js — favorites of a Sword World character (v0.8.28)
// -------------------------------------------------------------
// ☆ on an attack, check, spell, technique, item, feat or ability puts it
// on top of the sheet and the Rolls screen, and in the log's quick rolls.
//   Per campaign: favs on the character = [{ k, id }], in your order.
//     k 'weapon', 'check'  id as on the Rolls screen (from the sheet: s-<key>)
//     k 'skill'            name of a check in ../swchecks.js
//     k 'lib'              id of a library row: spell, feat, item, Secret…
//     k 'gear'             uid of the item you own
//     k 'ability'          name of the race's ability
// Something that is gone (sold, forgotten) is skipped, and comes back with it.
// =============================================================

import { ui, save, emit } from '../state.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as K from '../swchecks.js';
import * as L from '../swlibrary.js';
import * as S from '../swschools.js';
import { rollHit, rollDmg, doCheck } from './swrolls.js';
import { rowBody } from './swlibrary.js';
import { itemBody } from './swbuilder.js';
import { esc, sheet } from '../ui.js';

const para = (s) => esc(s).replace(/\n/g, '<br>');
const list = (c) => c.favs || [];
const at = (c, k, id) => list(c).findIndex((f) => f.k === k && f.id === id);

/** The ☆ of one thing. */
export function star(k, id, name, cls = 'icon-btn small') {
  const on = at(SW.pc(), k, id) >= 0;
  return `<button class="${cls} star ${on ? 'on' : ''}" data-act="fav" data-k="${k}" data-id="${esc(id)}" aria-pressed="${on}" aria-label="Favorite: ${esc(name)}">${on ? '★' : '☆'}</button>`;
}

/** What a favorite points to: { name, weapon, check, body, spell }, or null when it isn't there now. */
function find(c, { k, id }, d) {
  const b = c.build;
  if (k === 'weapon') {
    const w = c.weapons.find((x) => x.id === id) || (d && d.attacks.filter((a) => !a.why || b.free).map(B.asWeapon).find((x) => x.id === id));
    return w && { name: w.name, weapon: w };
  }
  if (k === 'check') { const x = c.checks.find((y) => y.id === id); return x && { name: x.name, check: x }; }
  if (k === 'skill') { const x = d && K.named(b, d, id, ui.swNature ?? !b.classes.Scout); return x && { name: x.name, skill: x }; }
  if (k === 'gear') {
    const g = b?.gear.find((x) => x.uid === id);
    return g && { name: `${B.itemOf(g).name}${g.qty > 1 ? ` ×${g.qty}` : ''}`, body: itemBody(B.itemOf(g)) };
  }
  if (k === 'ability') {
    const a = d && [...(d.race?.abilities || []), ...(d.race?.enhanced || []).filter((x) => x.level <= d.level)].find((x) => x.name === id);
    return a && { name: a.name, body: `<p class="small">${para(a.text)}</p>` };
  }
  const r = B.book() && L.rows().find((x) => x.id === id);
  if (!r) return null;
  const e = r.sec === 'secrets' ? (r.of.type === 'spell' ? S.asSpell(r.of) : null) : r.of;
  const spell = e?.kind && !['mount', 'daemon', 'arcane'].includes(e.kind) && b && L.caster(b, e) ? e : null;
  return { name: r.name, body: rowBody(r, false), spell };
}

/** Everything that is there now: [{ fav, name, … }]. */
export function favorites(c) {
  if (!list(c).length) return [];
  const d = c.build && B.book() ? B.derive(c.build) : null;
  return list(c).map((fav) => ({ fav, ...find(c, fav, d) })).filter((x) => x.name);
}

export const canDamage = (w) => w.power == null || !!SW.powerRow(w.power);
export const castLabel = (e) => { const mp = L.mpCost(e); return `🎲 Cast${mp ? ` (${mp} MP)` : ''}`; };

/** The card. rolls: on the Rolls screen, where the target numbers and bonuses count. */
export function favCard(c, rolls = false) {
  const all = favorites(c);
  if (!list(c).length) return '';
  const act = (own, plain) => (rolls ? own : plain);
  const line = (x) => {
    const id = esc(x.fav.id);
    const there = rolls && c.weapons.includes(x.weapon); // otherwise it's only on the sheet
    if (x.weapon) return `<div class="row spread fav-row fav-weapon"><b>${esc(x.name)}</b><span><button data-act="${there ? 'hit' : 'favHit'}" data-id="${id}">🎯 Accuracy</button>
      ${canDamage(x.weapon) ? `<button data-act="${there ? 'dmg' : 'favDmg'}" data-id="${id}">💥 Damage</button>` : ''}</span></div>`;
    if (x.check) return `<div class="row spread fav-row"><b>${esc(x.name)}</b><button data-act="${act('check', 'favCheck')}" data-id="${id}">🎲 ${SW.signed(x.check.sv)}</button></div>`;
    if (x.skill) return `<div class="row spread fav-row"><b>${esc(x.name)}</b><button data-act="skill" data-id="${id}">🎲 ${SW.signed(x.skill.sv)}</button></div>`;
    return `<details class="ref"><summary><b>${esc(x.name)}</b>${x.spell ? `<button data-act="libCast" data-id="${esc(x.spell.id)}">${castLabel(x.spell)}</button>` : ''}</summary>${x.body}</details>`;
  };
  return `<section class="card fav-card"><div class="row spread"><h3>★ Favorites</h3><button class="chip" data-act="favEdit">Order</button></div>
    ${all.map(line).join('') || '<p class="muted small">None of them can be used now.</p>'}</section>`;
}

function openEdit() {
  const c = SW.pc();
  const el = sheet(`${c.name}: favorites`, '<div id="fav-list"></div><p class="muted small">Tap ☆ on an attack, check, feat, ability or item on the sheet, or on anything in the Library, to add it.</p>');
  const draw = () => {
    const d = c.build && B.book() ? B.derive(c.build) : null;
    el.querySelector('#fav-list').innerHTML = list(c).map((f, i) => { const x = find(c, f, d); const name = x?.name || 'Not there now'; return `<div class="row spread"><span class="${x ? '' : 'muted'}">${esc(name)}</span><span>
      <button class="icon-btn" data-move="-1" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Move ${esc(name)} up">↑</button>
      <button class="icon-btn" data-move="1" data-i="${i}" ${i < list(c).length - 1 ? '' : 'disabled'} aria-label="Move ${esc(name)} down">↓</button>
      <button class="icon-btn" data-drop="${i}" aria-label="Remove ${esc(name)}">✕</button></span></div>`; }).join('') || '<p class="muted">No favorites.</p>';
  };
  draw();
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-move], [data-drop]');
    if (!b) return;
    if (b.dataset.drop) c.favs.splice(+b.dataset.drop, 1);
    else { const i = +b.dataset.i; const [x] = c.favs.splice(i, 1); c.favs.splice(i + +b.dataset.move, 0, x); }
    save('swPlay'); draw(); emit();
  });
}

const one = (el, k) => { const c = SW.pc(); return find(c, { k, id: el.dataset.id }, c.build && B.book() ? B.derive(c.build) : null); };
export const actions = {
  fav: (el, e) => {
    e?.preventDefault(); // it can sit in a heading that opens and closes
    const c = SW.pc();
    const { k, id } = el.dataset;
    const i = at(c, k, id);
    c.favs = i < 0 ? [...list(c), { k, id }] : list(c).filter((_, j) => j !== i);
    save('swPlay'); emit();
  },
  favEdit: () => openEdit(),
  favHit: (el) => { rollHit(one(el, 'weapon').weapon); save('swPlay'); },
  favDmg: (el) => rollDmg(one(el, 'weapon').weapon),
  favCheck: (el) => { const { check } = one(el, 'check'); doCheck(check.name, check.sv, check.kind); },
};
