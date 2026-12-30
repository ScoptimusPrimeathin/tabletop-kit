// =============================================================
// views/swline.js — Sword World tab → Quests → Travel
// -------------------------------------------------------------
// Daemon's Line: the map, the half-day step by step, food, light and
// Fatigue. Events show only their name and page once they are
// rolled; you read the scene in the book. Rules in ../swline.js.
//   ui.slMap: the map on screen when it isn't the one you're on
//   ui.slTent, ui.slSuits: what you chose for the camp (not saved)
// =============================================================

import { state, ui, emit } from '../state.js';
import * as Places from '../places.js';
import { openPlace } from './places.js';
import { esc, sheet, closeSheet, toast, askConfirm } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as P from '../swplay.js';
import * as M from '../swmonsters.js';
import * as F from '../swfight.js';
import * as T from '../swline.js';
import * as PRO from '../swprologue.js';
import * as pro from './swprologue.js';
import * as along from './swalong.js';
import { toFight, eventButton } from './swswarm.js';
import { fateButton, askFate } from './swfate.js';
import { fairyLine } from './swfairy.js';
import { due } from '../swfairy.js';
import { btn, wide, small, page, dice, cityCard, questCard, wipedCard, atSea, actions as cityActions } from './swcity.js';

const pages = () => T.book().pages;

export function render() {
  const t = T.trip();
  if (!t) return startCard();
  if (t.pro) return pro.render(t, { clock: T.canUndo() ? btn('slUndo', '↶ Undo') : '', party: partyCard(t) });
  if (!T.known(t.at)) return `<section class="card">${small('Your data file does not know the place you are in. Import the newest one, or put yourself somewhere else.')}${wide('slHand', '✎ Change by hand')}</section>`;
  return `<div class="sl-grid"><div>${now(t)}</div><div class="sl-side">${mapCard(t)}${supplies(t)}</div><div>${questCard(t)}${partyCard(t)}${along.strip()}</div></div>`;
}

const startCard = () => `<section class="card"><h3>Daemon's Line</h3>
  <p class="small">The app keeps the clock, the map, food, light and Fatigue, and rolls events and camping. You read the scenes in the book: an event shows its name and page once it is rolled.</p>
  ${PRO.data() ? `${wide('spBegin', 'Begin with the Prologue', '', 'primary')}${wide('slStart', `Skip it and begin in ${esc(T.placeName('A'))}`)}` : `${small(`Play the Prologue first. To play it here, step by step, import the newest private data file. Travel begins on day 1, in the daytime, in ${esc(T.placeName('A'))} (${page(pages().start)}).`)}
  ${wide('slStart', `Begin in ${esc(T.placeName('A'))}`, '', 'primary')}`}</section>`;

// ---------- clock and supplies ----------
function clock(t) {
  const mod = T.dayMod(t.day);
  return `<div class="row spread"><h3>${t.night ? '🌙' : '☀️'} ${T.when(t)}</h3><span class="sl-tools">${T.canUndo() ? btn('slUndo', '↶ Undo') : ''}${btn('slHand', '✎', 'aria-label="Change by hand"')}</span></div>
    <p class="small">${T.areaOf(t.at) ? '' : '🏠 '}<b>${esc(T.placeName(t.at))}</b> <span class="muted">${page(T.placePage(t.at))}${mod ? ` · events +${mod}` : ''}</span>${Places.on() && T.whereNow() ? ` ${btn('slPlace', Places.findPlace(T.whereNow()) ? '📍 Place card' : '📍 Make a card')}` : ''}</p>
    ${t.day >= T.book().last ? `<p class="warn"><b>Day ${T.book().last}:</b> go to ${page(T.book().lastPage)} at noon.</p>` : ''}`;
}

function supplies(t) {
  const count = (key, label, hint) => `<div class="counter"><span class="cname">${label}<br><span class="muted small">${hint}</span></span>
    <button class="round" data-act="slSupply" data-id="${key}" data-d="-1" aria-label="${label}: one less">−</button><span class="cval">${t[key]}</span><button class="round" data-act="slSupply" data-id="${key}" data-d="1" aria-label="${label}: one more">＋</button></div>`;
  return `<section class="card"><h3>Supplies</h3>
    ${count('food', 'Preserved food', 'one for each character, at the end of the night')}
    ${count('light', 'Nights of light', '12 hours each, for example 6 torches')}
    <label class="toggle"><input type="checkbox" data-act="slDark" ${t.dark ? 'checked' : ''}> Everyone can see in the dark</label></section>`;
}

// ---------- the maps ----------
const urls = new Map(); // picture → address the browser can keep, so redrawing doesn't flicker
function picture(src) {
  if (!urls.has(src)) {
    const [head, data] = src.split(',');
    urls.set(src, URL.createObjectURL(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: head.slice(5, head.indexOf(';')) })));
  }
  return urls.get(src);
}

function mapCard(t) {
  const mine = T.areaOf(t.at) || 'region';
  const shows = ui.slMap && (ui.slMap === 'region' || t.known[ui.slMap]) ? ui.slMap : mine;
  const m = T.book().maps[shows];
  const spot = (key, cls, inner = '', attrs = '') => {
    const at = m.at[key];
    return at ? `<${attrs ? 'button' : 'span'} class="sl-spot ${cls}" style="left:${at[0] * 100}%;top:${at[1] * 100}%" ${attrs}>${inner}</${attrs ? 'button' : 'span'}>` : '';
  };
  const key = (at) => (shows === 'region' ? T.areaOf(at) || at : at.split('.')[1]);
  const marks = [];
  if (shows === 'region') marks.push(spot(key(t.at), 'me', '📍'));
  else {
    if (shows === mine) {
      if (canMove(t)) for (const w of T.ways(t)) if (!w.far) marks.push(spot(key(w.at), 'go', '', `data-act="slGo" data-id="${w.at}" aria-label="Go to ${esc(T.placeName(w.at))}"`));
      marks.push(spot(key(t.at), 'me', '📍'));
    }
    const l = T.lordOf(shows, t);
    if (!l.dead) marks.push(spot(m.at[l.at] ? l.at : `${l.at}a`, 'lord', '👑'));
  }
  const tabs = ['region', ...Object.keys(t.known).sort()];
  return `<section class="card"><div class="chip-row">${tabs.map((k) => btn('slMap', esc(k === 'region' ? 'Region' : T.area(k).n), `data-id="${k}"`, k === shows ? 'primary' : '')).join('')}</div>
    <div class="sl-map"><img src="${picture(m.img)}" width="${m.w}" height="${m.h}" alt="Map: ${esc(shows === 'region' ? 'the region' : T.area(shows).n)}" decoding="sync">${marks.join('')}</div>
    ${small(shows === 'region' ? 'An area shows its map once you have been there or learned about it. Add one with ✎.' : `📍 you${T.lordOf(shows, t).dead ? '' : ' · 👑 the Lord'}${shows === mine && canMove(t) ? ' · tap a ringed square to go there' : ''}`)}</section>`;
}

// ---------- the step you are in ----------
const canMove = (t) => t.step === 'move' && !t.met && !T.blind(t);
const NAMES = { move: 'Move', lord: 'The Lord', event: 'Event', free: 'Free activities', end: 'Time passes' };

/** A Fairy Tamer who still has to choose for today. */
const fairies = () => T.travelers().filter((c) => due(c.build)).map((c) => `<p class="small"><b>${esc(c.name)}</b></p>${fairyLine(c)}`).join('');

function now(t) {
  const n = T.areaOf(t.at);
  const steps = n ? `<p class="muted small sf-steps">${['move', 'event', 'free', 'end'].map((k) => (k === t.step ? `<b>${NAMES[k]}</b>` : NAMES[k])).join(' › ')}</p>` : '';
  const body = !T.travelers().length ? wipedCard(t) : t.met ? meeting(t) : !n ? (t.sea ? atSea(t) : t.step === 'end' ? ending(t) : cityCard(t, leave(t))) : { move: moving, event: eventStep, free, end: ending }[t.step](t);
  return `${pro.backCard(t)}<section class="card" id="sl-now">${clock(t)}${steps}${n && !t.met ? told(t) : ''}${fairies()}${body}</section>`;
}

/** What happened earlier in this half-day. */
function told(t) {
  const l = t.lord; const e = t.event;
  const where = (sq) => `${esc(T.area(T.areaOf(t.at)).n)} ${sq}`;
  const moved = (x) => `👑 The Lord ${x.to === x.from ? `stays in ${where(x.to)}` : `moved from ${where(x.from)} to ${where(x.to)}`} <span class="muted">(rolled ${x.die})</span>`;
  const line = !e ? '' : e.none ? `<p class="small">Event: nothing happens <span class="muted">(${dice(e.dice)})</span></p>`
    : `<div class="sl-event"><span class="muted small">Event${e.dice.length ? ` · ${dice(e.dice)}${T.dayMod(t.day) && e.dice.length > 1 && e.total > e.dice[0] + e.dice[1] ? ` + ${T.dayMod(t.day)}` : ''}` : ''}</span><br><b>${esc(e.n)}</b>${e.p ? `<br>Read ${page(e.p)}` : ''}
      ${e.why ? `<br><span class="small">${esc(e.why)}</span>` : ''}${(e.moves || []).map((x) => `<br><span class="small">${moved(x)}</span>`).join('')}
      ${eventButton(t)}
      ${t.house ? '<br><span class="small">You have a roof here: +2 to the camping check.</span>' : ''}</div>`;
  return `${l && !e?.moves ? `<p class="small">${moved(l)}</p>` : ''}${line}`;
}

function meeting(t) {
  const n = T.areaOf(t.at); const l = T.lordOf(n, t);
  const m = l.id && M.byId(l.id);
  return `<h3>👑 The Lord of the ${esc(T.area(n).n)} is here</h3>
    <p><b>${esc(l.n)}</b> <span class="muted small">${page(l.p)}${l.level ? `, level ${l.level}, enhanced with ${l.level} Sword Shards${m && F.tokensFor(m) > 1 ? ' spread over its sections' : ''}` : ''}</span></p>
    ${t.plus ? `<p class="warn">In this fight it has +${t.plus} to all its checks. The fight screen counts it.</p>` : ''}
    ${t.night && T.blind(t) ? small('You have no light: −2 to your checks in this fight.') : ''}
    ${F.fight() ? wide('sfOpen', '⚔️ Back to the fight', '', 'primary') : m && B.builtPcs().length ? wide('slFight', '⚔️ Play it on the fight screen', '', 'primary') : ''}
    <div class="row"><button class="grow" data-act="slLord" data-id="won">We won</button><button class="grow" data-act="slLord" data-id="away">We got away</button></div>
    ${small('Getting away leads back to where you came from (p. 23). The fight screen rolls the Escape Check.')}`;
}

const label = (w) => `${w.at.includes('.') ? '' : '🏠 '}${esc(T.placeName(w.at))}`;
function wayList(t) {
  return T.ways(t).map((w) => wide('slGo', `${label(w)}${w.far ? ' <span class="muted small">takes the rest of this half-day</span>' : ''}${w.p ? `<br><span class="muted small">Only when it is open: see ${page(w.p)}</span>` : ''}${w.odd ? '<br><span class="muted small">In the text of this square, but the map shows no road</span>' : ''}`, `data-id="${w.at}"`)).join('');
}
const elsewhere = () => wide('slJump', 'Somewhere else <span class="muted small">a train, a boat, a way you found</span>');

function moving(t) {
  if (T.blind(t)) {
    return `<h3>It is dark</h3><p class="small">Without light for the night nobody can move or do anything but rest (${page(pages().steps)}).</p>
      ${wide('slLight', t.light > 0 ? '🔦 Use one night of light' : '🔦 We have light another way')}${wide('slStay', 'Stay here', '', 'primary')}`;
  }
  return `<h3>Where to?</h3>${T.square(t.at).slow ? small(`Leaving this square takes a check first (${page(T.placePage(t.at))}).`) : ''}
    ${wayList(t)}${wide('slStay', 'Stay here')}${elsewhere()}`;
}

/** On foot and by other means, for the city screen. */
const leave = (t) => (T.blind(t) ? `<p class="small">You need light to travel at night.</p>${wide('slLight', t.light > 0 ? '🔦 Use one night of light' : '🔦 We have light another way')}` : `${wayList(t)}${elsewhere()}`);

const over = (t, label_) => `<label class="toggle"><input type="checkbox" data-act="slOver" ${t.over[t.at] ? 'checked' : ''}> ${label_}</label>`;
function eventStep(t) {
  const kind = T.phase(t);
  const ev = T.square(t.at).ev;
  const say = (text, html = '') => `<p>${text}</p>${html}${wide('slSkip', 'Go on', '', 'primary')}`;
  if (kind === 'stayed') return say(`You did not move, so there is no event (${page(pages().events)}).`);
  if (kind === 'none') return say(`Nothing happens in this square (${page(T.placePage(t.at))}).`);
  if (kind === 'over') return say('This square’s event is over.', over(t, 'It is over'));
  const own = ev.own ? `<p><b>This square has its own event.</b><br>Read ${page(T.placePage(t.at))}.</p>` : '';
  if (kind === 'own') return `${own}${over(t, ev.until === 'area' ? 'Beaten: it stays away until you leave this area' : 'It will not happen again')}${wide('slSkip', 'Go on', '', 'primary')}`;
  if (kind === 'unsaid') return `<p class="small">The book gives no event for this square (${page(T.placePage(t.at))}). Roll on the area's table if you like.</p>${wide('slEvent', '🎲 Roll the event')}${wide('slSkip', 'Nothing happens', '', 'primary')}`;
  return `<h3>Something may happen</h3>${wide('slEvent', ev.fix ? 'Show the event' : '🎲 Roll the event', '', 'primary')}${own}`;
}

function free(t) {
  const sq = T.square(t.at);
  const back = sq.ev?.until && !T.phase(t).match(/stayed|none/) ? over(t, sq.ev.until === 'area' ? 'Beaten: it stays away until you leave this area' : 'It will not happen again') : '';
  if (t.camp) return back + camp(t);
  return `${back}<h3>What do you do?</h3>
    ${T.blind(t) ? small('Without light you can only rest.') : wide('slExplore', `🔎 Look around or do something <span class="muted small">${page(T.placePage(t.at))}, up to 3 hours</span>`)}
    ${sq.safe ? wide('slSafe', `🛏️ Rest in a safe place <span class="muted small">${page(T.placePage(t.at))}, no camping roll</span>`) : ''}
    ${wide('slCamp', '⛺ Rest and camp <span class="muted small">roll for the camp</span>')}
    ${wide('slEnd', 'Do nothing, let time pass')}
    ${sq.safe ? '' : small('If the book gives you a safe bed here, open ✎ and use it there.')}`;
}

function camp(t) {
  const r = T.campRow(t);
  const cold = T.cold(t);
  const head = `<h3>${esc(r.cold && cold ? r.cold : r.n)}</h3>${small(`${dice(t.camp.dice)} for the camp · read ${page(r.p)}`)}`;
  if (r.do === 'ok' || r.do === 'area' || r.do === 'ask') return `${head}${wide('slWell', '😴 We camp', '', 'primary')}${wide('slNoCamp', 'We do not get to rest')}`;
  const storm = r.storm && cold;
  const tents = [['tent', 'Tent'], ...(storm ? [['strong', 'Snow Mountain Tent']] : []), ['in', 'Indoors']];
  const tent = t.house ? 'in' : ui.slTent;
  const ready = !r.tent || tent;
  return `${head}${r.tent ? `<p class="small">Without a roof or a tent you cannot camp.</p><div class="chip-row">${tents.map(([k, l]) => btn('slTent', l, `data-id="${k}"`, tent === k ? 'primary' : '')).join('')}</div>` : ''}
    ${storm ? `<p class="small">Who wears a Snowsuit? The others gain a level of Fatigue.</p><div class="chip-row">${T.travelers().map((c) => btn('slSuit', esc(c.name), `data-id="${c.id}"`, ui.slSuits?.[c.id] ? 'primary' : '')).join('')}</div>` : ''}
    ${wide('slCheck', `🎲 ${r.do === 'will' ? 'Willpower' : 'Camping check'} for everyone <span class="small">against ${12 + +T.areaOf(t.at)}</span>`, ready ? '' : 'disabled', 'primary')}
    ${wide('slNoCamp', 'We do not get to rest')}`;
}

function ending(t) {
  const rolls = t.camp?.rolls || [];
  return `${rolls.map((x) => `<p class="small"><b>${esc(x.who)}</b>: ${x.value} against ${x.target}, <span class="${x.hours === 6 ? '' : 'warn'}">${x.hours ? `${x.hours} hours of sleep` : 'no sleep'}</span>${x.typed ? ' <span class="muted">(no sheet, rolled without a bonus)</span>' : ''}</p>`).join('')}
    ${fateButton(T.campFates().length, 'slFate')}
    ${t.camp?.tent ? `<p class="small">The tent: rolled ${t.camp.tent.die}, ${t.camp.tent.gone ? '<span class="warn">it is destroyed</span>' : 'it holds'}</p>` : ''}
    ${t.night && t.fed !== t.day && t.food < T.travelers().length ? `<p class="warn small">Food for ${t.food} of ${T.travelers().length}. Whoever goes hungry gains a level of Fatigue.</p>` : ''}
    ${wide('slEnd', t.night ? `☀️ On to day ${t.day + 1}` : '🌙 On to the night', '', 'primary')}`;
}

// ---------- the party ----------
/** Fatigue with its effect and − ＋. Also on the HP card (views/swplay.js). */
export function fatigueLine(c) {
  if (!T.active()) return '';
  const n = T.tired(c);
  return `<div class="counter sl-tired"><span class="cname">Fatigue ${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}<br><span class="${n > 1 ? 'warn' : 'muted'} small">${T.FATIGUE[n]}</span></span>
    <button class="round" data-act="slTired" data-id="${esc(c.id)}" data-d="-1" aria-label="${esc(c.name)}: less Fatigue">−</button><span class="cval">${n}</span><button class="round" data-act="slTired" data-id="${esc(c.id)}" data-d="1" aria-label="${esc(c.name)}: more Fatigue">＋</button></div>`;
}

function partyCard(t) {
  return `<section class="card"><h3>Party</h3>${SW.party().map((c) => {
    const v = c.build?.done && B.book() ? P.vitals(c.build) : null;
    const slept = t.rested?.[c.id];
    const rest = !v || P.canSleep(c.build) ? (slept ? `rested ${slept} hours` : c.awake ? `no rest for ${c.awake * 12} hours` : '') : 'needs no sleep';
    return `<div class="sl-pc"><div class="row spread"><button class="chip" data-act="slPc" data-id="${esc(c.id)}">${esc(c.name)} ›</button><span class="small">${v ? `${v.dead ? 'Dead' : `HP ${v.hp}/${v.maxHp}`}${v.mp == null ? '' : ` · MP ${v.mp}/${v.maxMp}`}` : ''}</span></div>
      ${fatigueLine(c)}${rest ? `<span class="muted small">${rest}</span>` : ''}</div>`;
  }).join('')}
    ${small(`Fatigue: ${page(pages().fatigue)}. When a scene or an item changes it, use − and ＋.`)}</section>`;
}

// ---------- pop-ups ----------
const options = (list, now_) => list.map(([v, l]) => `<option value="${esc(v)}" ${v === now_ ? 'selected' : ''}>${esc(l)}</option>`).join('');
/** Cities and squares of the areas you know; the others only by number. */
const places = (now_) => `<optgroup label="Cities">${options(Object.keys(T.book().cities).map((k) => [k, T.placeName(k)]), now_)}</optgroup>
  ${Object.entries(T.book().areas).map(([n, a]) => `<optgroup label="${esc(a.n)}">${options(Object.keys(T.book().squares).filter((k) => T.areaOf(k) === n).map((k) => [k, T.placeName(k)]), now_)}</optgroup>`).join('')}`;

function openJump() {
  const el = sheet('Somewhere else', `<p class="small">For ways that are not on the map, such as a train, a boat or a passage you found.</p>
    <label>Go to<select id="sl-to">${places(T.trip().at)}</select></label>
    <button class="wide primary" data-how="time">Go there <span class="small">(takes the rest of this half-day)</span></button>
    <button class="wide" data-how="move">Go there now <span class="muted small">(like a move to the next square)</span></button>`);
  el.addEventListener('click', (e) => {
    const how = e.target.closest('[data-how]')?.dataset.how;
    if (!how) return;
    const at = el.querySelector('#sl-to').value;
    closeSheet(); moved(); T.jump(at, how);
  });
}

function openHand() {
  const t = T.trip();
  const areas = Object.entries(T.book().areas);
  const el = sheet('Change by hand', `
    <label>Where you are<select id="sl-at">${places(t.at)}</select></label>
    <div class="sw-fields"><label>Day<input type="number" inputmode="numeric" min="1" id="sl-day" value="${t.day}"></label>
      <label>Time<select id="sl-night">${options([['', 'Daytime'], ['1', 'Night']], t.night ? '1' : '')}</select></label>
      <label>Next step<select id="sl-step">${options([['move', 'Move'], ['event', 'Event'], ['free', 'Free activities'], ['end', 'Time passes']], t.step)}</select></label></div>
    <h3>Areas</h3>
    ${areas.map(([n, a]) => { const l = T.lordOf(n); return `<details class="ref" data-area="${n}"><summary>${esc(a.n)}${t.known[n] ? '' : ' <span class="muted small">not known yet</span>'}</summary>
      <label class="toggle"><input type="checkbox" data-k="known" ${t.known[n] ? 'checked' : ''}> We know its map</label>
      <label class="toggle"><input type="checkbox" data-k="dead" ${l.dead ? 'checked' : ''}> The Lord is defeated</label>
      <label class="toggle"><input type="checkbox" data-k="shallow" ${t.shallow[n] ? 'checked' : ''}> The Shallow Abyss is conquered</label>
      <label>The Lord is in square<select data-k="at">${options([1, 2, 3, 4, 5, 6].map((x) => [`${x}`, `${x}`]), l.at)}</select></label></details>`; }).join('')}
    <button class="wide primary" data-do="save">Save</button>
    <h3>Rest</h3>
    <button class="wide" data-do="safe">🛏️ Everyone rests 6 hours in a safe place now</button>
    <h3>End</h3>
    <button class="wide danger" data-do="stop">Stop traveling and forget the clock and maps</button>`);
  const val = (id) => el.querySelector(id).value;
  el.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-do]')?.dataset.do;
    if (act === 'save') {
      const at = val('#sl-at'); const day = Math.max(1, SW.num(val('#sl-day'), t.day)); const night = !!val('#sl-night'); const next = val('#sl-step');
      const marks = [...el.querySelectorAll('[data-area]')].map((box) => [box.dataset.area, Object.fromEntries([...box.querySelectorAll('[data-k]')].map((x) => [x.dataset.k, x.type === 'checkbox' ? x.checked : x.value]))]);
      closeSheet(); ui.slMap = null;
      T.change((x) => T.setAll(x, { at, day, night, next, marks }));
    }
    if (act === 'safe') { closeSheet(); T.safeRest(false); }
    if (act === 'stop') {
      closeSheet();
      if (await askConfirm('Stop traveling? The day, your place, the Lords, supplies, quests, ★, relics and debts are forgotten. Characters keep their Fatigue.', 'Stop')) T.stop();
    }
  });
}

/** Start over at the top of the step, and look at the map you're on. */
function moved() { ui.slMap = null; ui.slTent = ''; }
/** Bring the step back into view, for example after a tap on the map. */
const toNow = () => requestAnimationFrame(() => requestAnimationFrame(() => {
  const el = document.getElementById('sl-now'); const main = document.getElementById('main');
  if (!el) return;
  const r = el.getBoundingClientRect(); const m = main.getBoundingClientRect();
  if (r.top < m.top || r.top > m.bottom - 160) el.scrollIntoView({ block: 'start' });
}));
let busy = false; // a second tap before the screen is redrawn would act on a step that is over
const then = (fn) => (el) => {
  if (busy) return;
  busy = true;
  moved(); fn(el); toNow();
  requestAnimationFrame(() => requestAnimationFrame(() => { busy = false; }));
};

export const actions = {
  slPlace: () => { const name = T.whereNow(); openPlace((Places.findPlace(name) || Places.addPlace(name)).id); },
  ...cityActions(then),
  ...pro.actions(then),
  slStart: () => { ui.slMap = null; T.start(); document.getElementById('main').scrollTop = 0; },
  slUndo: () => { ui.slMap = null; T.undo(); toast('Taken back'); },
  slHand: () => openHand(),
  slSupply: (el) => T.setSupply(el.dataset.id, T.trip()[el.dataset.id] + +el.dataset.d),
  slDark: (el) => T.setDark(el.checked),
  slMap: (el) => { ui.slMap = el.dataset.id; emit(); },
  slGo: then((el) => { const w = T.ways().find((x) => x.at === el.dataset.id); if (w) T.go(w); }),
  slStay: then(() => T.stay()),
  slJump: () => openJump(),
  slLight: () => T.lightUp(),
  slLord: then((el) => (el.dataset.id === 'won' ? T.lordDone('won') : T.lordFled())),
  slFight: () => {
    const l = T.lordOf(T.areaOf(T.trip().at));
    toFight([{ id: l.id, n: 1, shards: l.level }], { lord: true, plus: T.trip().plus || 0 });
  },
  slEvent: then(() => T.rollEvent()),
  slSkip: then(() => T.skipEvent()),
  slOver: (el) => T.setOver(el.checked),
  slExplore: then(() => T.explore()),
  slSafe: then(() => T.safeRest(false)),
  slCamp: then(() => T.makeCamp()),
  slWell: then(() => T.campWell()),
  slNoCamp: then(() => T.noCamp()),
  slTent: (el) => { ui.slTent = el.dataset.id; emit(); },
  slSuit: (el) => { (ui.slSuits ??= {})[el.dataset.id] = !ui.slSuits[el.dataset.id]; emit(); },
  slCheck: then(() => T.campCheck({ tent: T.trip().house ? 'in' : ui.slTent, suits: ui.slSuits })),
  slFate: () => askFate(T.campFates(), T.campFate),
  slEnd: then(() => T.endPeriod()),
  slTired: (el) => T.changeTired(SW.play().pcs.find((c) => c.id === el.dataset.id), +el.dataset.d),
  slPc: (el) => { SW.play().active = el.dataset.id; ui.swTab = 'rolls'; ui.results.swordworld = null; document.getElementById('main').scrollTop = 0; emit(); },
};
