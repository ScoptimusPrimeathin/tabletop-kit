// =============================================================
// views/swschools.js — schools, Secrets and Vagrant feats
// -------------------------------------------------------------
// The school card on the sheet and in the builder, the screen for
// joining schools and learning Secrets, and the switches a character
// has for feats from outside the Guild. Rules live in ../swschools.js.
// =============================================================

import { emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, sheet, askConfirm } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as S from '../swschools.js';
import { entryBody } from './swlibrary.js';
import { shown } from '../swbooks.js';

const para = (s) => esc(s).replace(/\n/g, '<br>');
const option = (value, label, on) => `<option value="${esc(value)}" ${on ? 'selected' : ''}>${esc(label)}</option>`;
const list = (x) => x.filter(Boolean).map(esc).join(' · ');

// ---------- in words ----------
const joinText = (s) => s.join.map((j) => `${j.rep} reputation${j.who ? ` for ${j.who}` : ''}`).join(', ');
/** Conditions as the book has them, met or not. */
function reqText(req) {
  const feats = (req?.feats || []).map((any) => any.map((id) => B.featById(id)?.name || id).join(' or '));
  const known = (req?.secrets || []).map((any) => any.map((id) => S.secretById(id)?.name || id).join(' or '));
  const classes = Array.isArray(req?.classes) ? [`${req.classes.join(' or ')} class`] : Object.entries(req?.classes || {}).map(([c, n]) => `${c} level ${n}`);
  return [...feats, ...known, ...classes].join(', ');
}

/** A Secret in full. */
export function secretBody(s) {
  const facts = [['School', S.schoolById(s.school)?.name], ['Costs', `${s.rep} reputation`], ['Type', S.TYPES[s.type] + (s.prep ? ', also during Combat Preparation' : '')], ['Needs', reqText(s.req)], ['Limited to', s.limit], ['Use', s.use], ['Applies to', s.appl], ['Risk', s.risk]].filter(([, v]) => v && v !== 'None');
  return `<dl class="swl-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${s.type === 'spell' ? entryBody(S.asSpell(s)) : `<p class="small">${para(s.text)}</p><p class="muted small">${esc(s.src)}</p>`}`;
}

/** A school in full, for the library. */
export function schoolBody(s) {
  const gear = s.gear.map((id) => B.gearById(id)?.name).filter(Boolean);
  return `<p class="small">${para(s.text)}</p>
    <p class="small"><b>To join:</b> ${esc(joinText(s))}${s.req ? `, and ${esc(reqText(s.req))}` : ''}</p>
    <p class="small"><b>Secrets:</b> ${esc(S.secretsOf(s.id).map((x) => `${x.name} (${x.rep})`).join(', '))}</p>
    ${gear.length ? `<p class="small"><b>Gear for members:</b> ${esc(gear.join(', '))}</p>` : ''}
    ${s.flex ? `<p class="small"><b>Flex Grip for members' shields:</b> ${esc(Object.entries(s.flex.prices).map(([r, g]) => `rank ${r} ${g}G`).join(', '))}</p>` : ''}
    <p class="muted small">${esc(s.src)}</p>`;
}

// ---------- on the sheet and in the builder ----------
export function schoolCard(c) {
  const b = c.build;
  if (!S.schools().length) return '';
  const mine = (b.schools || []).map((x) => ({ x, s: S.schoolById(x.id) })).filter(({ s }) => s);
  if (!mine.length && !S.schools().some(shown)) return '';
  const known = S.learned(b);
  return `<section class="card"><div class="row spread"><h3>Schools and Secrets</h3><button class="chip" data-act="swsOpen">${mine.length ? 'Change' : 'Join a school'}</button></div>
    ${mine.length ? mine.map(({ x, s }) => `<p><b>${esc(s.name)}</b>${x.out ? ' <span class="muted small">(expelled)</span>' : ''}</p>
      ${known.filter((k) => k.s.school === s.id).map(({ s: k, needs }) => `<details class="ref"><summary><b>${esc(k.name)}</b> <span class="muted small">${esc(k.sum || '')}</span>${needs.length ? `<br><span class="warn small">Needs ${esc(needs.join(', '))}</span>` : ''}</summary>${secretBody(k)}</details>`).join('') || '<p class="muted small">No Secrets yet.</p>'}`).join('')
      : '<p class="muted small">None. Joining costs reputation.</p>'}</section>`;
}

/** The extra feat of a class, such as Battle Dancer, above the normal slots. */
export function bonusRow(d) {
  const x = d.bonus;
  if (!x) return '';
  const now = d.known.find((k) => k.bonus);
  const up = now && x.feat && now.id !== x.feat.id ? B.featById(now.id) : null;
  return `<div class="swb-item"><div class="row spread"><span><span class="muted small">Extra feat from ${esc(x.cls)}</span><br><b>${x.feat ? esc(x.feat.name) : 'Not chosen'}</b>${up ? `<br><span class="small">now ${esc(up.name)}</span>` : ''}</span>
    <button class="${x.feat ? '' : 'primary'}" data-act="swsBonus">${x.feat ? 'Change' : 'Choose'}</button></div>
    <p class="small">${esc((up || x.feat)?.sum || '')}</p><p class="muted small">Only for checks made with ${esc(x.cls)}.</p>${x.problems.length ? `<p class="warn small">Needs ${esc(x.problems.join(', '))}</p>` : ''}</div>`;
}

/** Life outside the Guild: the switch, and what replaces automatic feats. */
export function vagrantBox(b, d) {
  const feats = B.featList(b);
  if (!b.vagrant && !feats.some((f) => f.vagrant)) return '';
  const swaps = d.known.filter((k) => k.of).map((k) => ({ k, choices: feats.filter((f) => f.insteadOf?.includes(k.of)) })).filter((x) => x.choices.length && (b.vagrant || x.k.id !== x.k.of));
  return `<label class="toggle"><input type="checkbox" data-act="swsVagrant" ${b.vagrant ? 'checked' : ''}><span>Vagrant <span class="muted small">Not in the Adventurer's Guild. Opens the Vagrant feats, and you keep the ones you have if you join later.</span></span></label>
    ${swaps.map(({ k, choices }) => `<label>${esc(k.auto)} level ${B.featById(k.of).auto.level} feat<select data-swb="instead" data-id="${esc(k.of)}">${option('', B.featById(k.of).name, k.id === k.of)}${choices.filter((f) => f.id === k.id || !d.known.some((x) => x.id === f.id)).map((f) => option(f.id, f.name, f.id === k.id)).join('')}</select></label>`).join('')}`;
}

/** Second grip for a shield (sold by one school). */
export const flexToggle = (b, g) => (B.itemOf(g).kind === 'shield' && (g.flex || S.flexSchool(b)) ? `<label class="toggle"><input type="checkbox" data-act="swsFlex" data-id="${esc(g.uid)}" ${g.flex ? 'checked' : ''}> Flex Grip (+${B.flexPrice(g)}G, Minimum Strength +1)</label>` : '');

// ---------- joining and learning ----------
function openSchools() {
  const c = SW.pc(); const b = c.build;
  const el = sheet('Schools and Secrets', `<p id="sws-rep"></p>${S.notes().map((n) => `<details class="help"><summary>${esc(n.title)}</summary><p class="small">${para(n.text)}</p><p class="muted small">${esc(n.src)}</p></details>`).join('')}<div id="sws-list"></div>`);
  const box = el.querySelector('#sws-list');
  const cost = (rep) => { const n = S.priceFor(b, rep); return n ? `${n} reputation` : `free with your rank`; };
  const draw = () => {
    const { known } = B.resolveFeats(b);
    const free = S.freeRep(b);
    const open = new Set([...box.querySelectorAll('details[open]')].map((x) => x.dataset.id));
    el.querySelector('#sws-rep').innerHTML = `Reputation: <b>${B.money(b).repLeft}</b>${free ? ` <span class="muted small">Your Adventurer Rank also covers anything up to ${free}.</span>` : ''}`;
    const all = S.schools().filter((s) => shown(s) || S.joined(b, s.id)).sort((x, y) => !!S.joined(b, y.id) - !!S.joined(b, x.id));
    box.innerHTML = all.map((s) => {
      const me = S.joined(b, s.id);
      return `<details class="ref" data-id="${esc(s.id)}" ${open.has(s.id) ? 'open' : ''}><summary><b>${me ? '✓ ' : ''}${esc(s.name)}</b> <span class="muted small">${list([me?.out ? 'expelled' : me ? 'member' : joinText(s), s.from])}</span></summary>
        <p class="small">${para(s.text)}</p>
        ${me ? '' : s.join.map((j, i) => { const why = S.joinProblems(b, s, i, known); return `<button class="primary wide" data-join="${esc(s.id)}" data-i="${i}" ${why.length ? 'disabled' : ''}>Join${j.who ? ` (${esc(j.who)})` : ''}: ${cost(j.rep)}</button>${why.length ? `<p class="warn small">Needs ${esc(why.join(', '))}</p>` : ''}`; }).join('')}
        ${S.secretsOf(s.id).map((x) => {
    const have = S.knows(b, x.id);
    const why = have ? S.secretNeeds(b, x, known) : me && !me.out ? S.secretProblems(b, x, known) : [];
    return `<details class="ref" data-id="${esc(x.id)}" ${open.has(x.id) ? 'open' : ''}><summary><span class="row spread swb-buy"><span><b>${esc(x.name)}</b> <span class="muted small">${list([S.TYPES[x.type], `${x.rep} reputation`])}</span></span>${have ? `<button class="chip primary" data-forget="${esc(x.id)}">✓ Learned</button>` : me && !me.out ? `<button class="chip" data-learn="${esc(x.id)}" ${why.length ? 'disabled' : ''}>Learn</button>` : ''}</span><span class="small">${esc(x.sum || '')}</span>${why.length ? `<br><span class="warn small">Needs ${esc(why.join(', '))}</span>` : ''}</summary>${secretBody(x)}</details>`;
  }).join('')}
        ${s.gear.length ? `<p class="small"><b>Gear for members:</b> ${esc(s.gear.map((id) => B.gearById(id)?.name).join(', '))}. ${me ? 'Buy it in the Gear step.' : ''}</p>` : ''}
        ${me ? `<div class="chip-row"><button class="chip" data-out="${esc(s.id)}">${me.out ? 'Welcome back' : 'Expelled or left'}</button><button class="chip danger" data-undo="${esc(s.id)}">Undo joining</button></div>` : ''}
        <p class="muted small">${esc(s.src)}</p></details>`;
    }).join('');
  };
  const done = () => { B.touch(c); draw(); emit(); };
  draw();
  el.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-join], [data-learn], [data-forget], [data-out], [data-undo]');
    if (!t) return;
    e.preventDefault(); // some buttons sit inside a <summary>
    if (t.disabled) return;
    if (t.dataset.join) {
      const s = S.schoolById(t.dataset.join);
      if (S.join(b, s, +t.dataset.i) && b.done) addLog('track', `${c.name} joined the ${s.name}`);
    } else if (t.dataset.learn) {
      const s = S.secretById(t.dataset.learn);
      if (S.learn(b, s)) {
        if (b.done) addLog('track', `${c.name} learned the Secret ${s.name}`);
        if (s.gives) toast(`${B.gearById(s.gives[0]).name} is now free in the shop`);
      }
    } else if (t.dataset.forget) S.forget(b, t.dataset.forget);
    else if (t.dataset.out) S.setOut(b, t.dataset.out, !S.joined(b, t.dataset.out).out);
    else {
      const id = t.dataset.undo;
      const n = S.secretsOf(id).filter((s) => S.knows(b, s.id)).length;
      if (n && !(await askConfirm(`Undo joining? The ${n === 1 ? 'Secret' : `${n} Secrets`} learned there and the reputation spent are undone too.`, 'Undo'))) return;
      S.undoJoin(b, id);
    }
    done();
  });
}

function openBonus(featBody) {
  const c = SW.pc(); const b = c.build;
  const x = B.bonusSlot(b);
  const el = sheet(`Extra feat from ${x.cls}`, `<p class="muted small">Only for checks made with ${esc(x.cls)}. It improves on its own like other feats. ${esc(x.src)}</p>
    ${x.feats.map(B.featById).filter(Boolean).map((f) => {
    const why = B.vagrantBlock(b, f);
    return `<details class="ref"><summary><b>${x.feat === f ? '✓ ' : ''}${esc(f.name)}</b> <span class="muted small">${esc(f.sum || '')}</span>${why.length ? `<br><span class="warn small">Needs ${esc(why.join(', '))}</span>` : ''}</summary>${featBody(f)}<button class="primary wide" data-take="${esc(f.id)}" ${why.length && !b.free ? 'disabled' : ''}>Take ${esc(f.name)}</button></details>`;
  }).join('')}`);
  return { c, b, el };
}

/** Buttons. `ctx` lends a few helpers from the builder screen. */
export const schoolActions = ({ edit, own, featBody, closeSheet, changed }) => ({
  swsOpen: () => openSchools(),
  swsVagrant: edit((b, el) => { if (el.checked) b.vagrant = true; else delete b.vagrant; }),
  swsFlex: edit((b, el) => { if (el.checked) own(el).flex = true; else delete own(el).flex; }),
  swsBonus: () => {
    const { c, b, el } = openBonus(featBody);
    el.addEventListener('click', (e) => {
      const t = e.target.closest('[data-take]');
      if (!t || t.disabled) return;
      b.bonusFeat = B.chosen(b, t.dataset.take);
      closeSheet(); changed(c);
    });
  },
});
