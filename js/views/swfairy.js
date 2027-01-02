// =============================================================
// views/swfairy.js — choosing a Fairy Tamer's types of the day (v0.8.51)
// -------------------------------------------------------------
// The card on the sheet and the Rolls screen, the line above spell lists
// and in fights, and the picker. Rules: ../swfairy.js.
// =============================================================

import { emit } from '../state.js';
import { esc, sheet, closeSheet } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as Y from '../swfairy.js';
import * as H from '../swgems.js';
import * as I from '../swbag.js';
import { act } from './swbag.js';

const NAMES = { 4: 'Four elements', 3: 'Three elements', 6: 'All six' };
const typeList = (types) => types.map((t) => `<span class="fairy-name">${Y.ICONS[t]} ${esc(t)}</span>`).join(' · ');
const button = (c, label, cls = '') => `<button class="chip ${cls}" data-act="fairyPick" data-id="${esc(c.id)}">${label}</button>`;

/** How many spells the gems hide, and what to do about it. */
function gemLine(c, t) {
  const b = c.build;
  const { n, basic } = Y.hiddenByGems(b);
  const text = t ? Y.gemWarning(b, t.types) : '';
  if (!n && !text) return '';
  const none = basic && !text ? "Basic Fairy Magic needs a Fairy Tamer's Gem for your level too." : '';
  return `<p class="warn small">${n ? `<b>${n} spell${n === 1 ? '' : 's'} hidden because of your gems.</b> ` : ''}${esc([text, none].filter(Boolean).join(' '))}</p>${Y.canReady(b, t?.types || []) ? `<div class="row"><button class="chip primary" data-act="fairyReady" data-id="${esc(c.id)}">💎 Put the right gems in</button></div>` : ''}`;
}

/** Today's types in one line, with the way to change them. '' for everyone who isn't a Fairy Tamer. */
export function fairyLine(c) {
  const b = c?.build;
  if (!b?.done || !Y.levelOf(b)) return '';
  const t = Y.today(b);
  const why = gemLine(c, t);
  if (!t) return `<div class="row spread fairy-line"><span class="warn small">No elements chosen for today, so only Basic Fairy Magic works.</span>${button(c, '🧚 Choose', 'primary')}</div>${why}`;
  return `<div class="row spread fairy-line"><span class="small">${typeList(t.types)}<br><span class="muted">${t.mode === 4 ? '' : `Spells to rank ${t.rank}${t.mode === 6 ? ', and Chaos spells' : ''}. `}${t.old ? "Still yesterday's choice." : ''}</span></span>${button(c, t.old ? '🧚 New day: choose' : 'Change', t.old ? 'primary' : '')}</div>${why}`;
}

export function fairyCard(c) {
  const line = fairyLine(c);
  if (!line) return '';
  return `<section class="card"><h3>Today's fairies</h3>${line}</section>`;
}

const GEM_WORD = { ok: '💎 gem ready', low: 'gem too low', away: 'gem not equipped', none: 'no gem', unsure: 'gem not set' };
const pickOne = (value) => ['', ...Y.TYPES].map((t) => `<option value="${t}" ${t === value ? 'selected' : ''}>${t || 'Not set'}</option>`).join('');
const gemPlace = (x) => (x.home ? `in the ${B.itemOf(x.home).name}${x.home.eq ? '' : ', not worn'}` : x.ready ? String(x.g.eq).toLowerCase() : 'loose');
/** Which element each gem is. One row for each piece. */
function gemRows(b) {
  const all = Y.gems(b);
  if (!all.length) return '<p class="muted small">No Fairy Tamer\'s Gems in this character\'s gear.</p>';
  return all.map((x, i) => `<label class="fairy-gem"><span>Gem ${i + 1} <span class="muted small">${[x.grade && B.gradeText(x.grade), esc(gemPlace(x))].filter(Boolean).join(', ')}</span></span><select data-gem="${esc(x.g.uid)}" data-at="${x.at}">${pickOne(x.type)}</select></label>`).join('');
}

/** The picker. The elements only change with the button at the bottom; gems change right away. */
export function openFairies(c) {
  const b = c.build;
  const all = Y.patterns(Y.levelOf(b));
  const had = Y.today(b);
  let mode = had?.mode || 4;
  let types = [...(had?.types || [])];
  let open = false;
  const el = sheet(`${c.name}: today's fairies`, '<div id="fairy-pick"></div>');
  const about = { 4: (r) => `Spells to rank ${r}`, 3: (r) => `Spells to rank ${r}`, 6: (r) => `Spells to rank ${r}, plus Chaos spells` };
  const draw = () => {
    const now = mode === 6 ? Y.TYPES : types;
    const full = now.length === mode;
    // Saving puts the gems in place, so this looks at how it will be then.
    const look = (types) => Y.gemCheck(Y.readied(b, types), types);
    const ready = look(now);
    // An element you haven't chosen shows whether its gem would be ready.
    const word = (t) => { const at = now.includes(t) ? ready : look(full ? [t] : [...now, t]); return Object.keys(GEM_WORD).find((k) => at[k].includes(t)); };
    const lacking = Y.gemWarning(Y.readied(b, now), now);
    el.querySelector('#fairy-pick').innerHTML = `
      ${all.length > 1 ? `<div class="fairy-modes">${all.map((p) => `<button class="${p.mode === mode ? 'primary' : ''}" data-mode="${p.mode}" aria-pressed="${p.mode === mode}"><b>${NAMES[p.mode]}</b><br><span class="small">${about[p.mode](p.rank)}</span></button>`).join('')}</div>` : ''}
      <p class="small">${mode === 6 ? 'Every element works today.' : `Choose ${mode}. <b>${types.length} of ${mode}</b>`}</p>
      <div class="fairy-types">${Y.TYPES.map((t) => { const on = now.includes(t); const w = word(t); return `<button class="${on ? 'primary' : ''}" data-type="${t}" aria-pressed="${on}" ${mode === 6 || (full && !on) ? 'disabled' : ''}>${Y.ICONS[t]} ${t}<br><span class="small" data-word="${w}">${w === 'ok' ? '' : '⚠️ '}${GEM_WORD[w]}</span></button>`; }).join('')}</div>
      ${lacking ? `<p class="warn small">${esc(lacking)} You can still choose, but spells without the right gem stay hidden.</p>` : ''}
      <button class="primary wide" data-ok ${full ? '' : 'disabled'}>${had?.old ? 'Use these today' : 'Save'}</button>
      <details class="help" ${open ? 'open' : ''}><summary>💎 Which element is each gem?</summary>${gemRows(b)}
        <p class="muted small">Each gem belongs to one element. It has to be worn, or be in a Gem Case you wear, and it is good for spells up to its level. Saving puts the gems for your elements in the case for you.</p></details>
      <p class="muted small">By the book you choose at 6:00 each morning, for the whole day, and each element needs its own gem. Basic Fairy Magic works with any of them.</p>`;
  };
  el.addEventListener('toggle', (e) => { open = e.target.open; }, true);
  el.addEventListener('change', (e) => {
    const id = e.target.dataset.gem;
    if (!id) return;
    open = true;
    Y.nameGem(b, id, +e.target.dataset.at, e.target.value);
    B.touch(c); draw(); emit();
  });
  draw();
  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.mode) { mode = +t.dataset.mode; types = types.slice(0, mode); draw(); }
    else if (t.dataset.type) { types = types.includes(t.dataset.type) ? types.filter((x) => x !== t.dataset.type) : [...types, t.dataset.type]; draw(); }
    else if (t.hasAttribute('data-ok')) {
      Y.choose(b, mode, mode === 6 ? Y.TYPES : types);
      B.touch(c); closeSheet(); emit();
    }
  });
}

// =============================================================
// Gems on the Gear screen
// =============================================================
/** A word about a gem or what holds gems, for a list of gear. */
export function gemNote(g, gear = []) {
  if (!H.isGem(g)) return '';
  const h = H.home(gear, g);
  return [!g.fairy && 'element not set', h && `in the ${B.itemOf(h).name}`].filter(Boolean).join(', ');
}
const gearOf = (place) => (place === 'bag' ? I.bag() : SW.play().pcs.find((c) => c.id === place).build);
const where = (place, g) => `data-place="${esc(place)}" data-uid="${esc(g.uid)}"`;
const grade = (g) => { const n = B.gemGrade(g); return n ? B.gradeText(n) : 'level not known'; };
const pic = (t) => `<span class="gem-row">${H.ICONS[t] || '💎'}</span>`;
const nameOf = (g) => `${pic(g.fairy)} ${g.fairy || 'No element set'}`;

/** What an item that has to do with gems shows under its description. '' for everything else. */
export function gemPart(place, g) {
  const b = gearOf(place);
  if (H.isGem(g)) return gemElements(place, g) + intoCase(place, b, g);
  if (H.withOwnSix(g)) return `<p class="dim">The app counts it as made with six gems, one of each element, good for spells of any level.</p><div class="jr-acts"><button data-act="gemOwn" ${where(place, g)}>Put in my own gems instead</button></div>`;
  const n = H.room(g);
  if (!n) return '';
  const list = H.inside(b.gear, g);
  return `<div><p class="dim">Gems inside: ${list.length} of ${n}</p><div class="gem-places">${Array.from({ length: n }, (_, i) => list[i]).map((x) => (x
    ? `<button data-act="gemOpen" ${where(place, x)}>${nameOf(x)}<br><span class="dim">${grade(x)}</span></button>`
    : `<button class="empty" data-act="gemChoose" ${where(place, g)}>＋ Empty place</button>`)).join('')}</div></div>
  ${H.couldFill(b, g) || H.canOpen(g) ? `<div class="jr-acts">${H.couldFill(b, g) ? `<button data-act="gemFill" ${where(place, g)}>Fill it with loose gems</button>` : ''}${H.canOpen(g) ? `<button data-act="gemMade" ${where(place, g)}>Use the six it was made with</button>` : ''}</div>` : ''}
  ${g.eq ? '' : '<p class="dim">Gems in it only work while it is worn.</p>'}`;
}
const gemElements = (place, g) => `<div><p class="dim">Element${g.qty > 1 ? `, for one of the ${g.qty}` : ''}</p><div class="gem-places">${H.TYPES.map((t) => `<button data-act="gemType" data-type="${t}" ${where(place, g)} aria-pressed="${g.fairy === t}">${pic(t)} ${t}</button>`).join('')}</div></div>`;
/** Buttons to put a loose gem in what is at the same place. */
function intoCase(place, b, g) {
  const list = b.gear.filter((h) => H.room(h));
  if (g.eq || !list.length) return '';
  const open = list.filter((h) => !H.refuses(b.gear, h, g.fairy));
  return open.length ? `<div class="jr-acts">${open.map((h) => `<button data-act="gemPut" data-case="${esc(h.uid)}" ${where(place, g)}>Put in the ${esc(B.itemOf(h).name)}${list.length > 1 ? ` (${esc(typeof h.eq === 'string' ? h.eq : h.eq ? 'worn' : 'not worn')}, ${H.inside(b.gear, h).length} of ${H.room(h)})` : ''}</button>`).join('')}</div>`
    : '<p class="dim">No case here has a place for it.</p>';
}

const found = (el) => { const { place, uid } = el.dataset; const b = gearOf(place); return { place, b, g: b.gear.find((x) => x.uid === uid) }; };
const change = (place, text, fn) => act(text, () => I.gems(place, fn));
/** A pop-up whose buttons do something by themselves (app.js skips those). */
function choices(title, html, pick) {
  const el = sheet(title, html);
  el.addEventListener('click', (e) => { const t = e.target.closest('button[data-go]'); if (t) pick(t.dataset); });
}
/** A gem in its case: its element, or out. */
function openGem({ place, b, g }) {
  const h = H.home(b.gear, g); const name = B.itemOf(h).name;
  choices(`Gem in the ${name}`, `<p class="small">${nameOf(g)}, ${grade(g)}. ${esc(B.itemOf(g).note || '')}</p><p class="small"><b>Which element is it?</b></p>
    <div class="fairy-types">${H.TYPES.map((t) => `<button class="${g.fairy === t ? 'primary' : ''}" data-go="type" data-type="${t}" aria-pressed="${g.fairy === t}" ${H.refuses(b.gear, h, t, g) ? 'disabled' : ''}>${H.ICONS[t]} ${t}</button>`).join('')}</div>
    <button class="wide" data-go="out">Take it out</button>`, ({ go, type }) => {
    if (go === 'out') change(place, `${B.itemOf(g).name}: out of the ${name}`, (x) => H.takeOut(x, g));
    else change(place, `Gem in the ${name}: ${type}`, (x) => Y.nameGem(x, g.uid, 0, type));
  });
}
/** An empty place: which loose gem goes in. */
function openChoose({ place, b, g: h }) {
  const name = B.itemOf(h).name;
  const loose = b.gear.filter((g) => H.isGem(g) && !H.home(b.gear, g));
  choices(`Put a gem in the ${name}`, loose.length ? loose.map((g) => {
    const why = H.refuses(b.gear, h, g.fairy);
    return `<button class="mon-row" data-go="in" data-id="${esc(g.uid)}" ${why ? 'disabled' : ''}><span class="grow"><b>${nameOf(g)}</b>${g.qty > 1 ? ` ×${g.qty}` : ''}<br><span class="muted small">${esc([grade(g), typeof g.eq === 'string' && `worn: ${g.eq.toLowerCase()}`, why].filter(Boolean).join(', '))}</span></span></button>`;
  }).join('') : `<p>No loose gems ${place === 'bag' ? 'in the party bag' : 'here'}. The shop sells them under Items, Class-Specific Items, and Give moves one here from someone else.</p>`, ({ id }) => {
    const g = b.gear.find((x) => x.uid === id);
    change(place, `${B.itemOf(g).name}: in the ${name}`, (x) => H.put(x, h, g));
  });
}

export const actions = {
  fairyPick: (el) => { const c = SW.party().find((x) => x.id === el.dataset.id); if (c) openFairies(c); },
  fairyReady: (el) => { const c = SW.party().find((x) => x.id === el.dataset.id); if (c) change(c.id, 'The right gems are in', (b) => Y.ready(b, Y.today(b)?.types || [])); },
  gemOpen: (el) => openGem(found(el)),
  gemChoose: (el) => openChoose(found(el)),
  gemFill: (el) => { const { place, g } = found(el); change(place, `${B.itemOf(g).name}: filled`, (b) => H.fillOne(b, g, b.fairy?.types)); },
  gemOwn: (el) => { const { place, g } = found(el); change(place, `${B.itemOf(g).name}: put your own gems in`, (b) => H.setOwn(b, g, true)); },
  gemMade: (el) => { const { place, g } = found(el); change(place, `${B.itemOf(g).name}: with its own six gems`, (b) => H.setOwn(b, g, false)); },
};
