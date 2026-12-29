// =============================================================
// views/foes.js — the Enemies tab, for games without a fight screen.
// Off until switched on in Settings → Features. Rules in ../foes.js.
// =============================================================

import { ui, emit } from '../state.js';
import * as E from '../foes.js';
import * as T from '../tune.js';
import { esc, sheet, closeSheet, toast } from '../ui.js';

export const title = 'Enemies';
export const visible = () => E.on('screen') && E.any();

const id = (f) => `data-id="${esc(f.id)}"`;
const minds = (now) => Object.entries(E.MINDS).map(([k, l]) => `<option value="${k}" ${k === now ? 'selected' : ''}>${l}</option>`).join('');
const OUT = { down: 'Defeated', fled: 'Got away' };

export function render() {
  const all = E.list(), up = E.standing(), out = all.filter((f) => f.out);
  return `<section class="card">
    <h3>Who is in front of you?</h3>
    <label>Enemy<input type="text" data-draft="foeName" data-enter="foeAdd" value="${esc(ui.drafts.foeName || '')}" placeholder="Bandit" autocapitalize="words"></label>
    <div class="sw-fields">${E.on('moods') ? `<label>How smart<select data-draft="foeMind">${minds(ui.drafts.foeMind || 'low')}</select></label>` : ''}
      <label>How many<input type="number" inputmode="numeric" min="1" max="${E.MAX}" data-draft="foeCount" value="${esc(ui.drafts.foeCount || '1')}"></label></div>
    <button class="primary wide" data-act="foeAdd">＋ Add</button>
    ${all.length ? '' : '<p class="muted small">The app says what they do. Hits, wounds and everything else follow your game\'s own rules.</p>'}
  </section>
  ${special(up)}
  ${up.map(card).join('')}
  ${out.length ? `<section class="card"><h3>Out of the fight</h3>${out.map((f) => `<div class="row spread"><span>${esc(E.fullName(f))} <span class="muted small">${OUT[f.out]}</span></span><button class="chip" data-act="foeBack" ${id(f)}>Bring back</button></div>`).join('')}</section>` : ''}
  ${all.length ? '<button class="wide" data-act="foeClear">New fight</button>' : ''}`;
}

/** The roll for a Rare or Legendary one, once a fight. */
function special(up) {
  if (!E.on('rare') || !up.length) return '';
  const n = E.data().rolled;
  if (n == null) return '<button class="wide" data-act="foeRare">⭐ Is one of them special?</button>';
  return E.list().some((f) => f.tier) ? '' : `<p class="muted small center">Nobody special this time (rolled ${n}).</p>`;
}

function card(f) {
  const mood = E.on('moods') && T.moodOf(f.mood), tier = E.TIERS[f.tier], s = f.say;
  return `<section class="card foe ${f.tier ? `sf-rare ${f.tier}` : ''}">
    <div class="row spread"><h3>${tier ? `<span title="${tier.name}">${tier.icon}</span> ` : ''}${esc(E.fullName(f))}</h3><button class="icon-btn" data-act="foeEdit" ${id(f)} aria-label="Change ${esc(f.name)}">✎</button></div>
    ${mood ? `<p class="small"><b>${esc(mood.icon)} ${esc(mood.name)}.</b> <span class="muted">${esc(T.describe(mood))}</span></p>` : ''}
    ${tier ? `<p class="small"><b>${tier.name}.</b> ${tier.text}</p>${f.traits.map((t) => `<p class="small"><b>${esc(T.trait(t).name)}:</b> ${esc(T.trait(t).text)}</p>`).join('')}` : ''}
    ${mood && s ? `<div class="st-plan"><p><b>${esc(f.name)} ${esc(s.text)}</b><br><span class="small">${esc(s.why[0].toUpperCase() + s.why.slice(1))}</span></p>
      <button class="wide" data-act="foeKeep" ${id(f)} ${s.kept ? 'disabled' : ''}>${s.kept ? '✓ In the journal' : 'Write it down'}</button></div>` : ''}
    ${mood ? `<button class="primary wide" data-act="foeAct" ${id(f)}>🎲 What does it do?</button>` : ''}
    <div class="chip-row">${mood ? `<button class="chip" data-act="foeFear" ${id(f)}>🏃 Does it run?</button>` : ''}<button class="chip" data-act="foeOut" ${id(f)} data-out="down">Defeated</button><button class="chip" data-act="foeOut" ${id(f)} data-out="fled">Got away</button></div>
  </section>`;
}

/** Why it might run. */
function openFear(f) {
  const el = sheet(`Does ${f.name} run?`, `<p class="muted small">What happened?</p>${Object.entries(E.FEARS).map(([k, l]) => `<button class="mon-row" data-fear="${k}"><span class="grow"><b>${l}</b><br><span class="muted small">${E.nerve(f, k).chance}% that it runs${E.nerve(f, k).why ? `: ${E.nerve(f, k).why}` : ''}</span></span></button>`).join('')}`);
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-fear]'); if (b) { closeSheet(); E.fear(f.id, b.dataset.fear); } });
}

/** Name, personality, and what makes it special. */
function openEdit(f) {
  const el = sheet('Change this enemy', '');
  const body = el.querySelector('.sheet-body');
  const draw = () => {
    body.innerHTML = `<label>Name<input type="text" data-f="name" value="${esc(f.name)}"></label>
      ${E.on('moods') ? `<label>Personality<select data-f="mood">${T.moodChoices(f.mood).map((m) => `<option value="${esc(m.id)}" ${m.id === f.mood ? 'selected' : ''}>${esc(m.icon)} ${esc(m.name)}</option>`).join('')}</select></label><p class="muted small">${esc(T.describe(T.moodOf(f.mood)))}</p>
        <button class="chip" data-roll="mood">🎲 Roll another</button>` : ''}
      ${E.on('rare') || f.tier ? `<h4>Rare or Legendary?</h4><div class="segmented">${[['', 'Normal'], ['rare', '⭐ Rare'], ['legendary', '🌟 Legendary']].map(([k, l]) => `<button class="${f.tier === k ? 'on' : ''}" data-tier="${k}" aria-pressed="${f.tier === k}">${l}</button>`).join('')}</div>
        ${f.traits.map((t, i) => `<div class="row"><label class="grow">Trait<select data-trait="${i}">${[...new Set([t, ...T.traitsOn()])].map((k) => `<option value="${esc(k)}" ${k === t ? 'selected' : ''} ${k !== t && f.traits.includes(k) ? 'disabled' : ''}>${esc(T.trait(k).name)}</option>`).join('')}</select></label><button class="icon-btn" data-roll="${i}" aria-label="Roll another trait">🎲</button></div><p class="muted small">${esc(T.trait(t).text)}</p>`).join('')}
        ${f.tier ? `<label>${f.tier === 'rare' ? 'Title' : 'Its own name'}<input type="text" data-f="title" value="${esc(f.title)}"></label>` : ''}` : ''}
      <div class="row spread"><button class="danger" data-gone>Remove</button><button class="primary" data-close>Done</button></div>`;
  };
  draw();
  el.addEventListener('change', (e) => {
    const { f: field, trait } = e.target.dataset, value = e.target.value.trim();
    if (field && value) E.update(f.id, { [field]: value, ...(field === 'mood' ? { say: null } : {}) });
    if (trait) E.setTrait(f.id, +trait, value);
    if (field === 'mood' || trait) draw();
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.hasAttribute('data-close')) return;
    if (b.hasAttribute('data-gone')) { closeSheet(); E.remove(f.id); return; }
    if (b.dataset.roll === 'mood') E.update(f.id, { mood: T.rollMood(f.mind), say: null });
    else if (b.dataset.roll) E.setTrait(f.id, +b.dataset.roll);
    if (b.dataset.tier != null && b.dataset.tier !== f.tier) E.make(f.id, b.dataset.tier);
    draw();
  });
}

const withFoe = (fn) => (el) => { const f = E.byId(el.dataset.id); if (f) fn(f, el); };
function rare() {
  const f = E.rollRare();
  if (f) toast(`${E.fullName(f)} is ${E.TIERS[f.tier].name}!`);
}
export const actions = {
  foeAdd: () => {
    const name = (ui.drafts.foeName || '').trim();
    if (!name) { toast('Type a name first'); return; }
    E.add(name, ui.drafts.foeMind || 'low', +(ui.drafts.foeCount || 1));
    ui.drafts.foeName = ''; ui.drafts.foeCount = '1';
    emit();
  },
  foeRare: rare,
  // The first turn also settles whether one of them is special.
  foeAct: withFoe((f) => { rare(); E.act(f.id); }),
  foeFear: withFoe(openFear),
  foeKeep: withFoe((f) => E.keep(f.id)),
  foeOut: withFoe((f, el) => E.update(f.id, { out: el.dataset.out })),
  foeBack: withFoe((f) => E.update(f.id, { out: '', say: null })),
  foeEdit: withFoe(openEdit),
  foeClear: () => { const old = E.clear(); toast('Ready for the next fight', { label: 'Undo', run: () => E.putBack(old) }); },
};
