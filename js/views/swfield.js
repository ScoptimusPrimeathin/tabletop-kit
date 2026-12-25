// =============================================================
// views/swfield.js — Geomancer and Tactician cards on the sheet
// -------------------------------------------------------------
// Qi, Aspects and random targets; Edge, Stratagems and Maneuvers.
// Rules live in ../swfield.js.
// =============================================================

import { ui, emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, sheet, closeSheet, askConfirm } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as L from '../swlibrary.js';
import * as D from '../swfield.js';
import { entryBody } from './swlibrary.js';

const done = (c) => { B.touch(c); emit(); };
const chip = (act, label, more = '') => `<button class="chip" data-act="${act}" ${more}>${label}</button>`;
const entry = (id) => L.library().entries.find((e) => e.id === id);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Both cards, for the classes this character has. Nothing without the data for them. */
export function fieldCards(c) {
  const b = c.build;
  if (!L.library()) return '';
  return (b.classes.Geomancer && B.classByName('Geomancer') ? geomancer(b) : '') + (b.classes.Tactician && B.classByName('Tactician') ? tactician(b) : '');
}
const endButton = (b) => (D.active(b) ? '<button class="wide" data-act="swdEnd">End of combat</button>' : '');
const empty = (cls, what) => `<p class="muted small">Nothing learned yet. ${chip('swbEdit', `Choose ${what}`, 'data-id="feats"')}</p>`;
/** One thing to use, opening to its full text. */
const usable = (e, why, act, label) => `<details class="ref"><summary><span class="row spread swb-buy"><span><b>${esc(L.mark(e))}${esc(e.name)}</b> <span class="muted small">${esc(e.rankText || e.cost || '')}${e.edge ? ` · ${e.edge} Edge` : ''}</span></span>
  <button class="chip ${why ? '' : 'primary'}" data-act="${act}" data-id="${esc(e.id)}" ${why ? 'disabled' : ''}>${label}</button></span><span class="small">${esc(e.sum)}</span>${why ? `<br><span class="muted small">${esc(why)}</span>` : ''}</summary>${entryBody(e)}</details>`;

function geomancer(b) {
  const geo = D.geograph(b);
  const f = D.field(b);
  if (!geo) return `<section class="card"><h3>Qi and Aspects</h3><p class="muted small">Put a Geograph in use to gather Qi. ${chip('swbEdit', 'Gear', 'data-id="gear"')}</p></section>`;
  const list = D.entries(b, 'Geomancer');
  const on = D.running(b);
  const limits = geo.geo.limit;
  return `<section class="card"><h3>Qi and Aspects</h3>
    <p class="small">${esc(geo.name)}, range ${geo.geo.range}m. ${f.up ? '<b>Deployed.</b> Only Limited Moves.' : 'Not deployed.'}</p>
    ${f.up ? `<div class="swd-qi">${D.QI.map((name, i) => `<div><span class="small">${name}</span> <b>${f.qi[i]}/${limits[i]}</b><div class="row"><button class="chip" data-act="swdQi" data-i="${i}" data-n="-1" aria-label="${name} Qi down">−</button><button class="chip" data-act="swdQi" data-i="${i}" data-n="1" aria-label="${name} Qi up">＋</button></div></div>`).join('')}</div>
      ${on.length ? `<h4>In effect</h4>${on.map((a) => `<p class="small"><b>${esc(a.e.name)}</b> with ${a.n} Qi<br>${esc(a.sum)}${a.e.type ? ` <span class="muted">(${esc(a.e.type)})</span>` : ''}</p>`).join('')}
        <div class="row"><label class="grow">In range, with you and every section<input type="number" inputmode="numeric" min="1" max="99" data-draft="swdCount" value="${esc(ui.drafts.swdCount ?? '')}" placeholder="How many?"></label><button data-act="swdTarget">🎲 Target</button></div>${f.hit ? `<p class="swd-hit"><b>${esc(f.hit)}</b></p>` : ''}
        <p class="muted small">At the end of each of your turns, all of them hit the same random target. You may cancel once you see who it is.</p>` : ''}
      <div class="row"><button class="grow primary" data-act="swdTurn">My next turn (+1 Qi each)</button><button class="grow" data-act="swdRetract">Retract</button></div>`
    : '<button class="primary wide" data-act="swdDeploy">Deploy the Geograph</button>'}
    ${list.length ? `<details class="help" ${f.up ? 'open' : ''}><summary>Aspects (${list.length})</summary>${list.map((e) => usable(e, D.aspectBlock(b, e), 'swdAspect', 'Use')).join('')}</details>` : empty('Geomancer', 'Aspects')}
    ${endButton(b)}</section>`;
}

function tactician(b) {
  const f = D.field(b);
  const list = D.entries(b, 'Tactician').filter((e) => e.id !== 'mane-tac-strategic-ingenuity');
  const area = D.area(b);
  const last = f.last && entry(f.last.id);
  const cur = f.cur && entry(f.cur.id);
  const kinds = [['stratagem', 'Stratagems'], ['maneuver', 'Maneuvers']];
  return `<section class="card"><h3>Edge and Stratagems</h3>
    ${D.insignia(b).length ? '' : `<p class="warn small">Stratagems and Maneuvers need a Strategist Insignia in use. ${chip('swbEdit', 'Gear', 'data-id="gear"')}</p>`}
    <div class="row spread"><span>Edge <b>${D.edge(b)}</b>${area ? ` <span class="muted small">· Commanding area ${area}m</span>` : ''}</span><span class="row"><button class="chip" data-act="swdEdge" data-n="-1" aria-label="Edge down">−</button><button class="chip" data-act="swdEdge" data-n="1" aria-label="Edge up">＋</button></span></div>
    ${D.edgeItems(b).map(({ item, done: d }) => `<button class="chip" data-act="swdItem" data-id="${esc(item.id)}" ${d ? 'disabled' : ''}>${esc(item.name)}: +${item.edge.n} Edge${d ? ' (used)' : ''}</button>`).join(' ')}
    <p class="small">${cur ? `This round: <b>${esc(cur.name)}</b> (${esc(cur.rankText)}).` : last ? `Last round: <b>${esc(last.name)}</b> (${esc(last.rankText)}).` : 'The first Stratagem has to be rank 1.'}${(f.man || []).length ? `<br>Maneuvers this round: ${f.man.map((id) => esc(entry(id)?.name || '')).join(', ')}` : ''}${D.famedFree(b) && last && !cur ? '<br><span class="muted">Your famed insignia can keep the rank through one change of type.</span>' : ''}</p>
    <button class="wide ${cur ? 'primary' : ''}" data-act="swdRound">Next round</button>
    ${list.length ? kinds.map(([kind, name]) => { const of = list.filter((e) => e.kind === kind); return of.length ? `<details class="help" open><summary>${name} (${of.length})</summary>${of.map((e) => usable(e, D.orderBlock(b, e), 'swdOrder', 'Use')).join('')}</details>` : ''; }).join('') : empty('Tactician', 'Stratagems and Maneuvers')}
    ${endButton(b)}</section>`;
}

// ---------- taps ----------
const me = () => SW.pc();
export const actions = {
  swdDeploy: () => { const c = me(); D.deploy(c.build); done(c); },
  swdRetract: async () => { const c = me(); if (D.running(c.build).length && !(await askConfirm('Retract the Geograph? All Qi is lost and every Aspect ends.', 'Retract'))) return; D.retract(c.build); done(c); },
  swdTurn: () => { const c = me(); D.nextTurn(c.build); done(c); },
  swdQi: (el) => { const c = me(); D.addQi(c.build, +el.dataset.i, +el.dataset.n); done(c); },
  swdAspect: (el, ev) => {
    ev?.preventDefault();
    const c = me(); const e = entry(el.dataset.id);
    const pay = (n) => {
      if (!D.useAspect(c.build, e, n)) return;
      addLog('track', `${c.name}: ${e.name} with ${n} Qi`, D.filled(e.sum, n));
      closeSheet(); done(c);
    };
    const most = D.mostQi(c.build, e);
    if (most <= e.min) { pay(e.min); return; }
    const box = sheet(e.name, `<p class="small">How much Qi goes into it? You pay once, and it stays until the Geograph is retracted.</p>${Array.from({ length: most - e.min + 1 }, (_, i) => e.min + i).map((n) => `<button class="wide" data-n="${n}">${n} Qi <span class="muted small">${esc(D.filled(e.sum, n))}</span></button>`).join('')}`);
    box.addEventListener('click', (x) => { const t = x.target.closest('[data-n]'); if (t) pay(+t.dataset.n); });
  },
  swdTarget: () => {
    const c = me(); const n = SW.num(ui.drafts.swdCount, 0);
    if (!(n >= 1 && n <= 99)) { toast('Type how many characters are in range, with yourself'); return; }
    const got = D.targets(c.build, Math.floor(n));
    const text = `${got.length > 1 ? 'Targets' : 'Target'}: number ${got.join(' and ')} of ${Math.floor(n)}`;
    addLog('dice', `${c.name}, Aspects. ${text}`, D.running(c.build).map((a) => `${a.e.name}: ${a.sum}`).join('\n'));
    D.setHit(c.build, text); done(c);
  },
  swdEdge: (el) => { const c = me(); D.addEdge(c.build, +el.dataset.n); done(c); },
  swdItem: (el) => { const c = me(); D.useEdgeItem(c.build, el.dataset.id); done(c); },
  swdOrder: (el, ev) => {
    ev?.preventDefault();
    const c = me(); const e = entry(el.dataset.id); const b = c.build;
    if (!D.order(b, e)) return;
    addLog('track', `${c.name}: ${e.name}`, `${e.sum}. ${plural(D.edge(b), 'point')} of Edge`);
    done(c);
  },
  swdRound: () => { const c = me(); D.nextRound(c.build); done(c); },
  swdEnd: () => { const c = me(); D.endCombat(c.build); toast('Edge and Qi are back to 0'); done(c); },
};
