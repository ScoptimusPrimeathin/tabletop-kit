// =============================================================
// views/swcond.js — the Conditions window of a fight (v0.8.78). Rules in
// ../swcond.js, and who can't see whom in ../swfight.js.
// =============================================================

import { esc, sheet, toast } from '../ui.js';
import { MOD_NAMES, fight, setCond, byId, vit } from '../swfight.js';
import * as C from '../swcond.js';

/** A condition on a token: "👻 Invisible", or '' for any other reminder. */
export const condWord = (x) => (x.cond ? `${C.byId(x.cond)?.icon || '⏳'} ${x.off ? `<s>${esc(x.name)}</s>` : esc(x.name)}` : '');
const counts = (x) => { const m = Object.entries(x.mod || {}); const same = m.every(([, n]) => n === m[0][1]); return !m.length ? '' : `${m.length > 2 ? 'Action checks' : m.map(([k]) => MOD_NAMES[k]).join(' and ')} ${same ? `−${-m[0][1]}` : ''}`; };

/** ids: who is chosen when it opens. */
export function openCond(ids) {
  let on = [...ids];
  const el = sheet('Conditions', '');
  const body = el.querySelector('.sheet-body');
  const all = () => fight().tokens.filter((t) => !t.fled && !t.out && !(vit(t).dead));
  const chip = (attr, label, yes) => `<button class="chip ${yes ? 'primary' : ''}" aria-pressed="${yes}" ${attr}>${label}</button>`;
  const draw = () => {
    const list = all(); on = on.filter((id) => list.some((t) => t.id === id));
    const side = (s) => list.filter((t) => t.side === s).map((t) => t.id);
    const full = (l) => l.length > 0 && l.every((id) => on.includes(id)) && on.length === l.length;
    const picked = on.map(byId);
    body.innerHTML = `<p class="small">On whom?</p>
      <div class="chip-row">${chip('data-side="all"', 'Everyone', full(list.map((t) => t.id)))}${chip('data-side="pc"', 'Our side', full(side('pc')))}${chip('data-side="foe"', 'Enemies', full(side('foe')))}</div>
      <div class="chip-row">${list.map((t) => chip(`data-id="${t.id}"`, esc(t.name), on.includes(t.id))).join('')}</div>
      ${C.GROUPS.map((g) => `<h3>${g}</h3>${C.CONDITIONS.filter((x) => x.group === g).map((x) => {
    const have = picked.filter((t) => t.fx.some((y) => y.cond === x.id)); const yes = picked.length > 0 && have.length === picked.length;
    const safe = have.filter((t) => t.fx.some((y) => y.cond === x.id && y.off));
    return `<button class="mon-row cond-row ${yes ? 'on' : ''}" data-cond="${x.id}" aria-pressed="${yes}" ${picked.length ? '' : 'disabled'}><span>${x.icon}</span><span class="grow"><b>${x.name}</b> <span class="muted small">${counts(x)}</span><br><span class="small">${esc(x.text)}</span>${safe.length ? `<br><span class="small sf-good">${esc(safe.map((t) => `${t.name} ${t.fx.find((y) => y.cond === x.id).text}`).join(', '))}: no penalty</span>` : ''}</span><b>${yes ? '✓' : have.length ? '–' : ''}</b></button>`;
  }).join('')}`).join('')}
      <p class="muted small">They stay until you take them off. The penalties are counted for you.</p>
      <div class="row spread"><span></span><button class="primary" data-close>Done</button></div>`;
  };
  draw();
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.hasAttribute('data-close')) return;
    const { side, id, cond } = b.dataset;
    if (side) { const want = all().filter((t) => side === 'all' || t.side === side).map((t) => t.id); on = want.every((x) => on.includes(x)) && on.length === want.length ? [] : want; } else if (id) on = on.includes(id) ? on.filter((x) => x !== id) : [...on, id];
    else if (cond) {
      if (!on.length) { toast('Choose who first'); return; }
      setCond(on, cond, !on.map(byId).every((t) => t.fx.some((y) => y.cond === cond)));
    } else return;
    const top = body.scrollTop; draw(); body.scrollTop = top;
  });
}
