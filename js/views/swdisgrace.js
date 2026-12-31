// =============================================================
// views/swdisgrace.js — Disgrace on the Profile and in the shop (v0.8.83)
// =============================================================

import { emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, sheet, closeSheet, askConfirm } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as P from '../swplay.js';
import * as D from '../swdisgrace.js';

const N = (n) => n.toLocaleString('en-US');
const done = (c) => { B.touch(c); emit(); };
const percent = (x) => `${Math.round(x * 100)}%`;

/** The switch in Settings → Sword World, for the campaign you are in. */
export const disgraceSwitch = () => (D.data() ? `<label class="toggle" id="sw-disgrace"><input type="checkbox" data-act="dgSwitch" ${D.on() ? 'checked' : ''}>
    <span><b>Disgrace</b><br><span class="muted small">Losing Renowned Items, a rank or a rented mount gives a Dishonor Mark, and the Guild asks more. On the Profile, under Growth and rewards.</span></span></label>` : '');

const does = (m) => (m.stop ? 'No service from the Adventurers\' Guild' : `${percent(m.mult - 1)} more for everything from the Adventurers' Guild`);

/** Under Sell: what it brings besides money, or ''. */
export const lossNote = (b, g, n = 1) => { const x = D.on() && b?.done && !b.free && !g.rented ? B.unitRep(g) * n : 0; return x ? `<p class="warn small">A Renowned Item: selling or losing it brings ${N(x)} Disgrace.</p>` : ''; };

/** In the shop: where you buy, when it makes a difference. */
export function shopNote(b) {
  const m = D.trouble(b); const t = b.done && !b.free && D.on() ? D.title(b) : null;
  return `${m ? `<label class="toggle"><input type="checkbox" id="swb-guild" checked> <span>Through the Adventurers' Guild <span class="warn small">(${esc(m.name)}: ${m.stop ? 'suspended' : `+${percent(m.mult - 1)}`})</span></span></label>` : ''}
    ${t ? `<p class="warn small">${esc(t.name)}: the Riders' Guild ${t.stop ? 'rents and sells you no mounts' : `asks ${percent(t.fee)} more for mounts`}.</p>` : ''}`;
}

export function disgraceCard(c) {
  const b = c.build;
  if (!D.on() || !b.done) return '';
  const n = D.total(b); const m = D.mark(b); const t = D.title(b); const rep = B.money(b).repLeft; const other = D.other(b);
  const list = D.lines(b);
  return `<section class="card" id="dg-card"><div class="row spread"><h3>Disgrace</h3><b>${N(n)}</b></div>
    ${m ? `<p><b>${esc(m.name)}</b><br><span class="small ${m.safe ? 'muted' : 'warn'}">${does(m)}${m.safe ? `. Your rank keeps you from it (${esc(m.prevent)} or higher)` : m.prevent ? `. The rank ${esc(m.prevent)} would keep you from it` : ''}.</span></p>` : '<p class="muted small">No Dishonor Mark.</p>'}
    ${t ? `<p><b>${esc(t.name)}</b> <span class="muted small">Infamous Jockey, ${D.titleNo(b)} of ${D.titles().length}</span><br><span class="small warn">${t.stop ? 'Banned from the Riders\' Guild for now: no mounts to rent or buy' : `Mounts from the Riders' Guild cost ${percent(t.fee)} more, for rent every session`}.</span></p>` : ''}
    ${n ? `<p class="small">Reputation to pay with: <b>${N(rep)}</b></p><div class="chip-row">
      ${other ? `<button class="chip primary" data-act="dgPay" ${rep > 0 ? '' : 'disabled'}>Pay off…</button>` : ''}
      ${t ? `<button class="chip" data-act="dgPayTitle" ${rep >= t.add ? '' : 'disabled'}>Pay ${t.add} to lose the title</button>` : ''}</div>` : ''}
    <div class="chip-row"><button class="chip" data-act="dgAdd">＋ Add Disgrace</button>${P.rank(b).name !== 'None' ? '<button class="chip" data-act="dgRank">Lose a rank…</button>' : ''}<button class="chip" data-act="dgMount">Rented mount lost…</button></div>
    ${list.length ? `<details class="help"><summary>History (${list.length})</summary>${list.map((l) => `<div class="row spread"><span class="small">${new Date(l.ts).toLocaleDateString()} <b>${esc(l.what)}</b><br><span class="muted">${l.n > 0 ? '+' : '−'}${N(Math.abs(l.n))}</span></span><button class="chip" data-act="dgDrop" data-id="${esc(l.id)}">${l.back ? 'Got it back' : 'Undo'}</button></div>`).join('')}</details>` : ''}
    <details class="help"><summary>How it works</summary>
      <p class="small">Selling or losing a Renowned Item counts by itself: what it takes in Reputation, also when you got it for free. Things made to be used up don't count when you use them. Give one away for good? Add it by hand.</p>
      <p class="small">Marks:</p><ul class="small">${D.data().marks.map((x, i, all) => `<li>${x.from}${all[i + 1] ? `–${all[i + 1].from - 1}` : '+'} <b>${esc(x.name)}</b>: ${x.stop ? 'suspended' : `+${percent(x.mult - 1)}`}${x.prevent ? `, not from ${esc(x.prevent)}` : ''}</li>`).join('')}</ul>
      <p class="small">Infamous Jockey:</p><ul class="small">${D.titles().map((x) => `<li><b>${esc(x.name)}</b>: ${x.stop ? 'banned for now' : `+${percent(x.fee)}`}, ${x.add} Disgrace</li>`).join('')}</ul>
      <p class="muted small">${esc(D.data().src)}; ${esc(D.data().jockey.src)}</p></details>
  </section>`;
}

const say = (c, text) => { addLog('track', `${c.name}: ${text}`, `Disgrace ${D.total(c.build)}`); done(c); };

function openPay() {
  const c = SW.pc(); const b = c.build; const most = Math.min(D.other(b), B.money(b).repLeft);
  const el = sheet('Pay off Disgrace', `<p>One Reputation takes away one Disgrace. ${esc(c.name)} has <b>${N(B.money(b).repLeft)}</b> Reputation and <b>${N(D.other(b))}</b> Disgrace to pay off${D.titleNo(b) ? ', besides the Infamous Jockey title' : ''}.</p>
    <label>How much<input type="number" inputmode="numeric" min="1" max="${most}" id="dg-n" value="${most}"></label><button class="wide primary" data-ok>Pay</button>`);
  el.querySelector('[data-ok]').addEventListener('click', () => {
    const n = D.pay(b, Math.floor(Number(el.querySelector('#dg-n').value) || 0));
    if (!n) { toast('Type how much'); return; }
    closeSheet(); say(c, `paid ${n} Reputation against Disgrace`);
  });
}
function openAdd() {
  const c = SW.pc();
  const el = sheet('Add Disgrace', `<label>What happened<input type="text" id="dg-what" placeholder="Gave the family ring away"></label>
    <label>Disgrace<input type="number" inputmode="numeric" min="1" id="dg-n" placeholder="0"></label>
    <p class="muted small">For a Renowned Item: the Reputation it takes to get one.</p><button class="wide primary" data-ok>Add</button>`);
  el.querySelector('[data-ok]').addEventListener('click', () => {
    const n = Math.floor(Number(el.querySelector('#dg-n').value) || 0);
    if (n < 1) { toast('Type how much'); return; }
    const what = el.querySelector('#dg-what').value.trim() || 'Added by hand';
    D.add(c.build, what, n, { back: true });
    closeSheet(); say(c, `${what}, +${n} Disgrace`);
  });
}
function openRank() {
  const c = SW.pc(); const r = P.rank(c.build).name;
  const el = sheet('Lose a rank', `<p>${esc(c.name)} is <b>${esc(r)}</b>. A rank that is taken away or given back brings as much Disgrace as it took Reputation. To get it back, pay for it again.</p>
    <button class="wide" data-all="">One rank down</button><button class="wide" data-all="1">All ranks</button>
    <p class="muted small">Membership or an item you got for free because of the rank has to be paid for now, or it is lost too. Do that by hand.</p>`);
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-all]'); if (!t) return;
    const n = D.loseRank(c.build, !!t.dataset.all);
    closeSheet(); say(c, `is no longer ${r}, +${n} Disgrace`);
  });
}
function openMount() {
  const c = SW.pc(); const b = c.build; const next = D.titles()[D.titleNo(b)];
  const have = D.rented(b);
  const el = sheet('Rented mount', next ? `<p>A rented mount that died, can't be returned, or comes back destroyed or with a section disabled brings the title <b>${esc(next.name)}</b> and ${next.add} Disgrace. Healed or repaired before you return it, it doesn't. Nor does a mount of your own.</p>
    ${have.map((g) => `<button class="wide" data-id="${esc(g.uid)}">${esc(B.itemOf(g).name)}, and take it off the gear</button>`).join('')}
    <button class="wide" data-id="">${have.length ? 'Another one' : 'Yes, that happened'}</button>` : `<p>${esc(c.name)} already has the worst title.</p>`);
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-id]'); if (!t) return;
    D.loseMount(b, t.dataset.id);
    closeSheet(); say(c, `is now called ${D.title(b).name}`);
  });
}

export const actions = {
  dgPay: openPay,
  dgAdd: openAdd,
  dgRank: openRank,
  dgMount: openMount,
  dgPayTitle: () => { const c = SW.pc(); const t = D.title(c.build); if (t && D.payTitle(c.build)) say(c, `paid ${t.add} Reputation, no longer ${t.name}`); },
  dgDrop: async (el) => {
    const c = SW.pc(); const l = D.lines(c.build).find((x) => x.id === el.dataset.id);
    if (!l || !(await askConfirm(l.back ? `${l.what}: it came back, so its ${l.n} Disgrace goes away?` : `Take back "${l.what}"?`, 'Yes'))) return;
    D.drop(c.build, l.id); done(c);
  },
};
