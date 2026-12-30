// =============================================================
// views/swcity.js — Travel in Daemon's Line: a city, quests and ★ (v0.8.45)
// -------------------------------------------------------------
// The part of the Travel screen that a city adds, the card with quests,
// stars and relics, and the pop-ups behind them. Rules in ../swcity.js.
//   ui.slCity: { at, tab } the part of the city on screen
//   ui.slPray: { level } the priest you asked last (not saved)
// =============================================================

import { ui, emit } from '../state.js';
import { esc, sheet, closeSheet, toast } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as P from '../swplay.js';
import * as T from '../swline.js';
import { guardButton, pageButton } from './swswarm.js';
import * as C from '../swcity.js';
import * as A from '../swalong.js';
import { openShop } from './swbuilder.js';
import { aimLine } from './swprologue.js';

// Used by views/swline.js too.
export const btn = (act, label, data = '', cls = '') => `<button class="chip ${cls}" data-act="${act}" ${data}>${label}</button>`;
export const wide = (act, label, data = '', cls = '') => `<button class="wide ${cls}" data-act="${act}" ${data}>${label}</button>`;
export const small = (html) => `<p class="muted small">${html}</p>`;
export const page = (p) => (p ? `p. ${p}` : '');
export const dice = (d) => (d?.length ? `Rolled ${d.join(' + ')}` : '');

const { G } = C;
const hint = (text) => `<span class="muted small">${text}</span>`;
const id = (x) => `data-id="${esc(x)}"`;
const pages = () => C.towns().pages;
const stars = (n) => `${n}★`;
const prize = (q) => [q.g && G(q.g), q.stars && stars(q.stars)].filter(Boolean).join(' and ') || 'no money or ★';
const poor = () => toast('The party has too little money');
/** Pay for something, or say why not. */
const paid = (fn) => (el) => { if (fn(el) === false) poor(); };

// ---------- a city ----------
const TABS = [['rest', '🛏️ Rest'], ['info', '🍺 Tavern'], ['guild', '⚔️ Guild'], ['store', '🛒 Store'], ['temple', '⛪ Temple'], ['leave', '🧭 Leave']];
export function cityCard(t, leave) {
  const c = C.city();
  const head = `<h3>In ${esc(c.n)}</h3>`;
  if (!C.towns()) return `${head}${small('Import the newest private data file to see what this city has.')}${leave}${wide('slEnd', 'Let time pass')}`;
  const tabs = c.away ? TABS.filter(([k]) => k === 'rest' || k === 'leave') : TABS;
  const tab = ui.slCity?.at === t.at && tabs.some(([k]) => k === ui.slCity.tab) ? ui.slCity.tab : 'rest';
  const got = T.unclaimed(t);
  const [from, to, p] = c.days || [];
  return `${head}${got ? wide('slFirst', `⭐ Your first visit: take ${stars(got)}`, '', 'primary') : ''}
    ${from && t.day >= from && t.day <= to ? `<p class="warn"><b>Days ${from} to ${to}:</b> read ${page(p)}.</p>` : ''}
    <div class="chip-row">${tabs.map(([k, l]) => btn('slTab', l, `${id(k)} aria-pressed="${k === tab}"`, k === tab ? 'primary' : '')).join('')}</div>
    ${{ rest, info, guild, store, temple, leave: () => `${routes(t)}<h4>On foot</h4>${leave}` }[tab](t, c)}`;
}

const rest = (t, c) => `${wide('slInn', `Sleep at the inn ${hint(`${G(C.innFee())} for everyone, with meals`)}`)}
  ${c.bath ? wide('slBath', t.bath ? '✓ Bath taken' : `Take a bath ${hint(`${G(C.bathFee())} for everyone, Fatigue −${c.bath[1]}`)}`, t.bath ? 'disabled' : '') : c.away ? '' : small('No bathhouse here.')}
  ${wide('slEnd', 'Let time pass without resting')}`;

function info(t, c) {
  return `${small(`One try for each topic in every half-day (${page(pages().info)}). The page number comes with the answer.`)}
    ${C.topics(t).map((x) => {
    const a = t.asked?.[x.n];
    if (t.info?.[x.n]) return `<div class="sl-row"><b>${esc(x.n)}</b><br><span class="small">✓ Read ${page(x.p)}</span></div>`;
    return `<div class="sl-row"><b>${esc(x.n)}</b>${a ? `<br><span class="small">${dice(a.dice)}${a.plus ? ` + ${a.plus}` : ''}: ${a.fail ? 'nobody knows anything. Try again in the next half-day.' : `someone knows, for <b>${G(a.g)}</b>`}</span>${a.fail ? '' : `<div class="chip-row">${btn('slLearn', `Pay ${G(a.g)}`, id(x.n), 'primary')}</div>${small('Or leave it, and ask again in the next half-day.')}`}`
      : `<div class="chip-row">${btn('slAsk', '🎲 Ask around', id(x.n))}</div>`}</div>`;
  }).join('')}`;
}

/** Everything an Adventurers' Guild does. Also for a guild outside a city. */
function guild(t) {
  const owed = C.regional(t);
  const ready = (t.quests || []).filter((q) => C.reportable(q, t));
  const offers = C.offers(t);
  return `<h4>Report</h4>
    ${owed.map((x) => wide('slRegional', `${esc(x.n)} ${hint(prize(x))}`, `data-kind="${x.kind}" ${id(x.area)}`, 'primary')).join('')}
    ${ready.map((q) => wide('slReport', `${esc(q.n)} ${hint(prize(q))}`, id(q.id), 'primary')).join('')}
    ${owed.length || ready.length ? '' : small('Nothing to report here now.')}
    ${C.towns().regional.map((x) => wide('slHandIn', `${esc(x.n)} ${hint(`${prize(x)}, any number of times`)}`, id(x.id))).join('')}
    ${small('For these two, take what you hand in out of your gear yourself.')}
    ${offers.length ? `<h4>Quests to take</h4>${small(`Their text is on ${page(T.placePage(t.at))}.`)}${offers.map((q) => wide('slTake', `＋ ${esc(q.n)} ${hint([prize(q), q.note && esc(q.note)].filter(Boolean).join(' · '))}`, id(q.id))).join('')}` : ''}
    <h4>Grow</h4>${growLine()}
    ${C.dead().map((c) => wide('slRevive', `Bring ${esc(c.name)} back ${hint(`${G(P.REVIVE_COST)} as a debt`)}`, id(c.id))).join('')}
    ${SW.party().filter((c) => C.debtOf(c.id)).map((c) => wide('slRepay', `${esc(c.name)} pays back the debt ${hint(G(C.debtOf(c.id)))}`, id(c.id))).join('')}`;
}
function growLine() {
  const n = C.stars(); const need = C.needed();
  return n >= need ? wide('slGrow', `⭐ Spend ${stars(n)} to grow`, '', 'primary') : small(`You have ${stars(n)}. Growing takes ${stars(need)} (average level + 2, ${page(pages().growth)}).`);
}

function store(t, c) {
  const built = B.book() ? B.builtPcs() : [];
  return `${C.supplies().map((x) => wide('slStock', x.key === 'light' ? `Torches for a night ${hint(G(x.price))}` : `${esc(x.name)} ${hint(G(x.price))}`, id(x.key))).join('')}
    ${built.length ? `<h4>Everything else</h4><div class="chip-row">${built.map((x) => btn('slShop', `${esc(x.name)} ${hint(G(B.money(x.build).left))}`, id(x.id))).join('')}</div>${small('Opens the shop on that character’s sheet. Sell things there under Gear, at half price.')}` : ''}
    ${(c.shops || []).map((x) => small(`Workshop here: ${esc(x)}.`)).join('')}`;
}

function temple(t) {
  const list = SW.party();
  return `${small(`A priest can try to lift poison, a disease or a curse, once for each character in every half-day (${page(pages().temple)}).`)}
    ${list.map((c) => { const a = t.prayed?.[c.id]; return a ? `<div class="sl-row"><b>${esc(c.name)}</b><br><span class="small">${dice(a.dice)}, Success Value <b>${a.value}</b>${a.target == null ? '. It is lifted if this is higher than its own value.' : ` against ${a.target}: ${a.ok ? 'lifted' : 'no effect'}`}</span></div>` : wide('slPray', `🙏 ${esc(c.name)}`, id(c.id)); }).join('')}`;
}

function routes(t) {
  const list = C.city().routes || [];
  if (!list.length) return '';
  const icon = { train: '🚂', ropeway: '🚠', ship: '⛵' };
  return `<h4>Trains and more</h4>${list.map((r, i) => {
    const why = C.closed(r, t); const d = C.daysOf(r, t);
    return wide('slBoard', `${icon[r.kind]} ${r.kind[0].toUpperCase()}${r.kind.slice(1)} to ${esc(T.placeName(r.to))} ${hint(`${G(C.fare(r))} for everyone${r.p ? `, about 2 days, play it from ${page(r.p)}` : `, ${d} day${d > 1 ? 's' : ''}`}`)}${why ? `<br>${hint(esc(why))}` : ''}`, `data-i="${i}" ${why ? 'disabled' : ''}`);
  }).join('')}`;
}

/** On a ship: the voyage itself is played from the book. */
export function atSea(t) {
  const r = Object.values(T.book().cities).flatMap((c) => c.routes || []).find((x) => x.kind === 'ship');
  return `<h3>⛵ On the way to ${esc(T.placeName(t.sea))}</h3><p class="small">Read ${page(r?.p)} and roll there. Then tap what fits.</p>
    ${wide('slSail', t.night ? '☀️ Sleep on board, on to the morning' : '🌙 Half a day goes by', '', 'primary')}
    ${wide('slLand', `We arrive in ${esc(T.placeName(t.sea))} ${hint('after half a day')}`)}
    ${small('You eat your own food on board.')}`;
}

/** Everyone is dead. */
export function wipedCard(t) {
  const at = t.city || 'A';
  if (!C.towns()) return '<h3>Everyone is dead</h3>';
  return `<h3>Everyone is dead</h3><p class="small">The Adventurers’ Guild brings the party back (${page(pages().wiped)}). You wake in the city you visited last, half of 1d days later, and each of you owes ${G(P.REVIVE_COST)}.</p>
    <label>City<select id="sl-wake">${Object.entries(T.book().cities).filter(([, c]) => !c.away).map(([k, c]) => `<option value="${k}" ${k === at ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}</select></label>
    ${wide('slWake', '🎲 Bring us back', '', 'primary')}`;
}

// ---------- quests, ★ and relics ----------
export function questCard(t) {
  if (!C.towns()) return '';
  const list = t.quests || [];
  const areas = Object.keys(t.known).sort();
  const relics = t.relics || [];
  return `<section class="card"><h3>Quests and ★</h3>
    <div class="counter"><span class="cname">★ to spend<br>${hint(`${C.needed()} needed to grow, at a Guild`)}</span>
      <button class="round" data-act="slStar" data-d="-1" aria-label="One star less">−</button><span class="cval">${C.stars()}</span><button class="round" data-act="slStar" data-d="1" aria-label="One star more">＋</button></div>
    ${list.map((q) => { const no = C.missing(q, t); return `<div class="sl-row"><div class="row spread"><b>${esc(q.n)}</b><button class="x" data-act="slQuest" ${id(q.id)} aria-label="${esc(q.n)}: more">⋯</button></div>
      ${hint([prize(q), q.own ? esc(q.where || 'from the book') : `report in ${q.at.map((x) => esc(T.placeName(x))).join(' or ')}`, no.length && `Shallow Abyss still open: ${no.map((n) => esc(T.area(n).n)).join(', ')}`].filter(Boolean).join(' · '))}</div>`; }).join('') || small('No quests taken.')}
    ${aimLine(t)}
    <div class="chip-row">${btn('slOwn', '＋ Quest from a scene')}${pageButton()}${guardButton()}${btn('slRelics', `Relics ${relics.length}/${C.towns().relics.length}`)}</div>
    ${T.areaOf(t.at) && C.guild(t) ? `<h3>⚔️ Adventurers’ Guild here</h3>${guild(t)}` : ''}
    ${areas.length ? `<h4>Shallow Abysses</h4><div class="chip-row">${areas.map((n) => btn('slConquer', `${t.shallow[n] ? '✓ ' : ''}${esc(T.area(n).n)}`, `${id(n)} ${t.shallow[n] ? 'disabled' : ''}`)).join('')}</div>${small('Tap one when you have conquered it: +3★. Rewards for quests come at the Guild.')}` : ''}</section>`;
}

function openQuest(q) {
  const el = sheet(q.n, `<p class="small">${esc(prize(q))}${q.note ? `<br>${esc(q.note)}` : ''}</p>
    ${q.own ? `<button class="wide primary" data-do="report">Done: take the reward</button>` : small(`You report it in ${q.at.map((x) => esc(T.placeName(x))).join(' or ')}, under Guild.`)}
    <button class="wide danger" data-do="drop">Drop this quest</button>`);
  el.addEventListener('click', (e) => {
    const what = e.target.closest('[data-do]')?.dataset.do;
    if (!what) return;
    closeSheet();
    if (what === 'report') C.report(q.id); else C.drop(q.id);
  });
}
function openOwn() {
  const f = (k, label, type = 'number') => `<label>${label}<input type="${type}" ${type === 'number' ? 'inputmode="numeric" placeholder="0"' : ''} id="slq-${k}"></label>`;
  const el = sheet('Quest from a scene', `${f('n', 'Name', 'text')}<div class="sw-fields">${f('g', 'Reward for the party (G)')}${f('stars', '★')}</div>${f('where', 'Where to report it', 'text')}
    <button class="wide primary" data-ok>Add</button>`);
  const v = (k) => el.querySelector(`#slq-${k}`).value.trim();
  el.querySelector('[data-ok]').addEventListener('click', () => {
    if (!v('n')) { toast('Give it a name'); return; }
    const q = { n: v('n'), g: Math.max(0, SW.num(v('g'))), stars: Math.max(0, SW.num(v('stars'))), where: v('where') };
    closeSheet(); C.addOwn(q);
  });
}
function openRelics() {
  const have = T.trip().relics || [];
  const groups = [...new Set(C.towns().relics.map(([w]) => w))];
  const el = sheet('Relics', `${small(`The list from the management sheet on ${page(pages().relics)}. Tick what you have found.`)}
    ${groups.map((w) => `<h4>${esc(w)}</h4>${C.towns().relics.filter((x) => x[0] === w).map(([, r]) => `<label class="toggle"><input type="checkbox" data-relic="${esc(r)}" ${have.includes(r) ? 'checked' : ''}> ${esc(r)}</label>`).join('')}`).join('')}`);
  el.addEventListener('change', (e) => { const r = e.target.dataset.relic; if (r) C.setRelic(r, e.target.checked); });
}
function openGrow() {
  const n = C.stars();
  const N = (x) => x.toLocaleString('en-US');
  const list = C.growth();
  if (!list.length) { toast('Finish a character first'); return; }
  const el = sheet(`Spend ${stars(n)}`, `${list.map((x) => `<p class="small"><b>${esc(x.c.name)}: ${N(x.total)} XP</b> and one ability growth<br>${hint([`${N(x.stars)} for ★`, x.levels && `${N(x.levels)} for monsters`, x.fails && `${N(x.fails)} for automatic failures`].filter(Boolean).join(', '))}</p>`).join('')}
    ${A.along().filter((f) => f.fellow.xp).map((f) => `<p class="small"><b>${esc(f.name)}: ${N(C.fellowXp())} XP</b><br>${hint('for the character they were made from')}</p>`).join('')}
    ${small('All ★ go at once. This and the steps before it can’t be undone, because you may level up right after.')}
    <button class="wide primary" data-ok>Spend ${stars(n)}</button>`);
  el.querySelector('[data-ok]').addEventListener('click', () => { closeSheet(); if (C.grow()) toast('XP added. Level up on each sheet.'); });
}
function openPray(c) {
  const last = ui.slPray || { level: 5 };
  const fee = (n) => `${G(C.donation(n))}`;
  const el = sheet(`${c.name} at the temple`, `<div class="sw-fields"><label>Priest level<input type="number" inputmode="numeric" min="1" max="15" id="slp-level" value="${last.level}"></label>
      <label>Success Value of the poison, disease or curse<input type="number" inputmode="numeric" id="slp-target" placeholder="not sure"></label>
      <label>Bonus from an item you lend<input type="number" inputmode="numeric" id="slp-bonus" placeholder="0"></label></div>
    ${small('The priest needs the level of the spell. Change Fate can’t be used on this roll.')}
    <button class="wide primary" data-ok>🎲 Donate <span id="slp-fee">${fee(last.level)}</span></button>`);
  const num = (k, d = 0) => { const v = el.querySelector(`#slp-${k}`).value; return v === '' ? d : SW.num(v, d); };
  const level = () => Math.max(1, Math.min(15, num('level', 1)));
  el.addEventListener('input', () => { el.querySelector('#slp-fee').textContent = fee(level()); });
  el.querySelector('[data-ok]').addEventListener('click', () => {
    ui.slPray = { level: level() };
    const target = num('target', null); const bonus = num('bonus');
    closeSheet();
    if (!C.pray(c, level(), target, bonus)) poor();
  });
}
function openRevive(c) {
  const el = sheet(`Bring ${c.name} back`, `<label>Days since the death<input type="number" inputmode="numeric" min="0" id="slr-days" value="0"></label>
    ${small(`It costs ${G(P.REVIVE_COST)}. That becomes a debt you can pay back at once. Half of ${esc(c.name)}’s quest rewards go to it.`)}
    <button class="wide primary" data-ok>Bring ${esc(c.name)} back</button>`);
  el.querySelector('[data-ok]').addEventListener('click', () => { const n = Math.max(0, SW.num(el.querySelector('#slr-days').value)); closeSheet(); C.revive(c.id, n); });
}

const pc = (el) => SW.play().pcs.find((c) => c.id === el.dataset.id);
/** then: the guard against a second tap in views/swline.js, for steps that change the clock. */
export const actions = (then) => ({
  slTab: (el) => { ui.slCity = { at: T.trip().at, tab: el.dataset.id }; emit(); },
  slFirst: () => T.change((t) => T.firstVisit(t)),
  slInn: then(paid(() => C.inn())),
  slBath: then(paid(() => C.bath())),
  slAsk: then((el) => C.ask(el.dataset.id)),
  slLearn: then(paid((el) => C.payInfo(el.dataset.id))),
  slStock: paid((el) => C.stock(el.dataset.id)),
  slShop: (el) => { SW.play().active = el.dataset.id; openShop(); },
  slPray: (el) => openPray(pc(el)),
  slBoard: then(paid((el) => C.board(C.city().routes[+el.dataset.i]))),
  slSail: then(() => C.sail()),
  slLand: then(() => C.land()),
  slWake: then(() => C.wiped(document.getElementById('sl-wake').value)),
  slStar: (el) => { const n = +el.dataset.d; if (C.stars() + n >= 0) C.setStars(n); },
  slQuest: (el) => { const q = T.trip().quests.find((x) => x.id === el.dataset.id); if (q) openQuest(q); },
  slOwn: () => openOwn(),
  slRelics: () => openRelics(),
  slConquer: then((el) => C.conquer(el.dataset.id)),
  slRegional: then((el) => C.reportRegional(el.dataset.kind, el.dataset.id)),
  slReport: then((el) => C.report(el.dataset.id)),
  slHandIn: then((el) => C.handIn(el.dataset.id)),
  slTake: then((el) => C.take(el.dataset.id)),
  slGrow: () => openGrow(),
  slRevive: (el) => openRevive(pc(el)),
  slRepay: then((el) => { if (!C.repay(el.dataset.id)) poor(); }),
});
