// =============================================================
// views/swshallow.js — Sword World tab → Quests → Shallow Abyss
// -------------------------------------------------------------
// The random Shallow Abyss: start card, map, events, battles and the
// end. Rules live in ../swshallow.js. Whatever you haven't reached
// yet is not shown, because the app plays the GM here.
// =============================================================

import { ui, emit, save } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, sheet, closeSheet, askConfirm } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as P from '../swplay.js';
import * as M from '../swmonsters.js';
import * as Q from '../swquest.js';
import * as S from '../swshallow.js';
import * as A from '../swalong.js';
import * as along from './swalong.js';
import { openSession } from './swplay.js';
import { bookText } from './swextras.js';
import { on } from '../swbooks.js';

const { num, signed } = SW;
const btn = (act, label, data = '', cls = '') => `<button class="chip ${cls}" data-act="${act}" ${data}>${label}</button>`;
const wide = (act, label, data = '', cls = '') => `<button class="wide ${cls}" data-act="${act}" ${data}>${label}</button>`;
const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const offered = () => !!S.data() && on('abyss');
export const available = () => !!(offered() || S.trip());
export const running = () => !!S.trip();

// ---------- the start ----------
const chosen = () => { const all = B.builtPcs(); const off = ui.shOff || []; return all.filter((c) => !off.includes(c.id)); };
function plan() {
  const pcs = chosen();
  return {
    pcs: pcs.map((c) => c.id),
    n: Math.max(pcs.length, num(ui.drafts.shN, pcs.length)),
    al: Math.max(1, num(ui.drafts.shAl, Q.partyLevel(pcs))),
    first: ui.shFirst ?? (pcs.length > 0 && pcs.every((c) => !c.build.ledger?.length && B.adventurerLevel(c.build) <= 2)),
    place: ui.drafts.shPlace || '',
  };
}
export function startCard() {
  const d = S.data();
  if (!offered()) return '';
  const all = B.builtPcs();
  const o = plan();
  return `<section class="card" id="sh-start"><h3>Random Shallow Abyss</h3>
    <p class="small">Explore seven unknown areas, find what opens the door, and destroy the Abyss Core. The app keeps the map, the events and the enemies secret until you get there.</p>
    ${all.length ? `<p class="small"><b>Who goes?</b></p><div class="chip-row">${all.map((c) => btn('shWho', `${o.pcs.includes(c.id) ? '✓ ' : ''}${esc(c.name)}`, `data-id="${c.id}" aria-pressed="${o.pcs.includes(c.id)}"`, o.pcs.includes(c.id) ? 'primary' : '')).join('')}</div>
    <div class="sw-fields"><label>Player characters<input type="number" inputmode="numeric" min="1" data-draft="shN" data-rerender value="${esc(ui.drafts.shN || o.n)}"></label>
      <label>Adventure level (AL)<input type="number" inputmode="numeric" min="1" data-draft="shAl" data-rerender value="${esc(ui.drafts.shAl || o.al)}"></label>
      <label>Place<select data-draft="shPlace"><option value="">Roll for it</option>${d.places.map((p) => `<option value="${p.id}" ${o.place === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="mix" ${o.place === 'mix' ? 'selected' : ''}>Mix all three</option></select></label></div>
    <label class="toggle"><input type="checkbox" data-act="shFirst" ${o.first ? 'checked' : ''}> First adventure of new characters (easier enemies)</label>
    ${o.n < 3 ? '<p class="muted small">The book is made for 3 to 5 characters. With fewer, the app sends fewer enemies too, and at least one.</p>' : ''}
    ${o.al > S.MAX_AL ? `<p class="muted small">The enemy tables stop at AL ${S.MAX_AL}, so you meet those enemies.</p>` : ''}
    ${o.n > o.pcs.length ? '<p class="muted small">Characters without a sheet here count for the enemies. Roll their checks and damage yourself.</p>' : ''}
    ${wide('shBegin', 'Start', o.pcs.length ? '' : 'disabled', 'primary')}` : '<p class="muted small">Make a character first, under Characters.</p>'}
    <p class="muted small">${esc(d.src)}</p></section>`;
}

// ---------- on the way ----------
export function render() {
  const z = S.trip();
  if (!S.data()) return '<section class="card"><p class="muted">Import your private Sword World file again to continue in the Shallow Abyss.</p><button class="wide" data-act="importData">Import file</button></section>';
  if (z.phase === 'intro') return intro(z);
  if (z.phase === 'won' || z.phase === 'lost') return ending(z);
  const down = !S.able(z).length;
  return `${head(z)}
    ${z.before || z.fled ? `<section class="card">${z.fled ? `<h4>You flee</h4>${lines(z.fled)}` : ''}${z.before ? `<h4>On the way: ${esc(z.before.title)}</h4>${lines(z.before.log)}` : ''}</section>` : ''}
    <section class="card" id="sh-now">${here(z)}</section>
    ${down ? `<section class="card"><p class="warn">Everyone here is unconscious. If nobody else in the party can help, the adventure is lost.</p></section>` : ''}
    ${partyCard(z)}${along.strip()}${haulCard(z)}
    ${z.phase === 'free' ? restCard() : ''}
    <section class="card"><label>Notes<textarea rows="2" data-sh="notes" placeholder="Anything you want to remember">${esc(z.notes)}</textarea></label>
      <div class="chip-row">${btn('shLose', 'We give up')}${btn('shQuit', 'Delete this adventure')}</div></section>`;
}
const lines = (list) => (list || []).map((t) => `<p class="small ${t.startsWith('› ') ? 'sh-choice' : ''}">${esc(t)}</p>`).join('');

function intro(z) {
  const d = S.data();
  return `<section class="card" id="sh-now"><h3>Into the Shallow Abyss</h3>${bookText(d.intro)}
    <p class="small"><b>Threat Level:</b> ${z.al + 1}<br><b>Reward for each character:</b> ${G(d.reward[z.first ? 'F' : z.al <= 2 ? '1' : Math.min(z.al, S.MAX_AL)])}<br><b>Food:</b> the guild gives everyone enough for the ${z.food} days there and back.</p>
    <p class="small">What you find inside is yours to keep. Moving takes 10 minutes, and the longer you stay, the stronger the last enemy gets.</p>
    ${wide('shEnter', 'Enter the Shallow Abyss', '', 'primary')}${wide('shQuit', 'Not now')}</section>`;
}

function head(z) {
  const p = S.placeOf(z);
  return `<section class="card"><div class="row spread"><h3>${esc(p.name)}</h3><span class="chip" id="sh-clock">⏱ ${S.clock(z.time)}</span></div>
    ${map(z)}
    <details class="help"><summary>About this place</summary>${bookText(p.front)}<h4>Special rules here</h4><ul class="small">${p.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
      ${z.knowsArc ? `<p class="small">Routes that bend downward (‿) can bring trouble on the way: ${esc(p.common.title)}. Routes that bend upward (⌒) are safe.</p>` : ''}
      <p class="muted small">AL ${z.al} · ${z.n} player character${z.n === 1 ? '' : 's'} · ${esc(p.src)}</p></details></section>`;
}

/** The 4 by 4 map: areas you visited, and routes you know. */
function map(z) {
  const f = S.data().forms[z.form];
  const xy = (a) => [f.at[a][1] * 60 + 30, f.at[a][0] * 60 + 30];
  const seen = Object.keys(z.seen);
  const known = f.routes.filter(([a, b]) => seen.some((s) => (s === a || s === b) && (s !== z.at || z.phase === 'free' || (z.seen[a] && z.seen[b]))));
  const open = new Map(z.phase === 'free' ? S.routes(z).map((r) => [r.to, r]) : []);
  // An upward arc leaves the lower area upward and reaches the higher one from the side.
  const arc = ([a, b, k]) => {
    const [lo, hi] = f.at[a][0] > f.at[b][0] ? [xy(a), xy(b)] : [xy(b), xy(a)];
    const c = k === 'u' ? [lo[0], hi[1]] : [hi[0], lo[1]];
    return `<path d="M${lo} Q${c} ${hi}" class="sh-arc"/>`;
  };
  const shown = new Set([...seen, ...known.flatMap(([a, b]) => [a, b])]);
  const order = (a) => seen.indexOf(a) + 1;
  return `<svg class="sh-map" viewBox="0 0 240 240" role="group" aria-label="Map">
    ${Array.from({ length: 16 }, (_, i) => `<rect x="${(i % 4) * 60 + 4}" y="${Math.floor(i / 4) * 60 + 4}" width="52" height="52" rx="6" class="sh-cell"/>`).join('')}
    ${known.map(arc).join('')}
    ${[...shown].map((a) => {
    const [x, y] = xy(a); const r = open.get(a); const can = r && !r.shut;
    const label = a === z.at ? '★' : a === 'G' && !z.door ? '🔒' : z.seen[a] ? order(a) : '?';
    return `<g class="sh-area ${a === z.at ? 'now' : ''} ${can ? 'can' : ''}" ${can ? `data-act="shMove" data-id="${a}" role="button" tabindex="0"` : ''} aria-label="${a === z.at ? 'You are here' : z.seen[a] ? `Area ${order(a)}` : a === 'G' && !z.door ? 'Behind the door' : 'Unknown area'}"><rect x="${x - 19}" y="${y - 19}" width="38" height="38" rx="8"/><text x="${x}" y="${y + 7}">${label}</text></g>`;
  }).join('')}</svg>`;
}

function here(z) {
  const a = S.areaOf(z);
  const where = `<p>${esc(a.front)}</p>${(a.special || []).map((t) => `<p class="small">${esc(t)}</p>`).join('')}${lines(z.news)}`;
  if (z.phase === 'battle') return `${where}${battle(z)}`;
  if (z.phase === 'event') {
    const e = S.evOf(z);
    const way = z.ev.src === 'common' && z.ev.then;
    return `${way ? '<p class="muted small">On the way to the next area</p>' : where}<h4>${esc(e.title)}</h4><p class="small">${esc(e.front)}</p>${lines(z.ev.log)}${ask(z)}`;
  }
  const e = S.eventAt(z);
  return `${where}${z.ev?.log ? `<h4>${esc(e?.title || '')}</h4><p class="small">${esc(e?.front || '')}</p>${lines(z.ev.log)}` : e ? '<p class="muted small">Nothing new happens here.</p>' : z.seen[z.at].won ? '<p class="small">You won the battle here.</p>' : ''}
    ${door(z)}${onward(z)}`;
}

function door(z) {
  if (z.at !== 'F') return '';
  const m = S.memory(z);
  if (z.door) return `<h4>The door is open</h4><p class="small"><i>${esc(m[2])}</i></p>${S.areaOf(z).opens ? `<p class="small">${esc(S.areaOf(z).opens)}</p>` : ''}`;
  return `<h4>Something blocks the way: ${esc(m[1])}</h4><p class="small">It is faintly translucent, and can't be moved or opened. Something that belongs to it must be somewhere in this Shallow Abyss.</p>
    ${S.canOpen(z) ? wide('shDoor', `Place the ${esc(m[0].toLowerCase())} next to it`, '', 'primary') : z.remnant ? '<p class="small">You carry what belongs to it, but you can\'t get close enough yet.</p>' : ''}
    ${S.doorBlocked(z) ? wide('shAgain', 'Go back to what is in the way') : ''}`;
}
function onward(z) {
  return `<h4>Where to?</h4>${S.routes(z).map((r) => wide('shMove', `${r.arc === 'u' ? '⌒' : '‿'} ${r.dir[0].toUpperCase()}${r.dir.slice(1)}<br><span class="muted small">${r.shut ? 'The door is shut' : r.seen ? `Back to area ${Object.keys(z.seen).indexOf(r.to) + 1}` : 'Unknown'} · 10 min${z.knowsArc && r.arc === 'd' ? `, ${esc(S.placeOf(z).common.title)}` : ''}</span>`, `data-id="${r.to}" ${r.shut ? 'disabled' : ''}`)).join('')}`;
}

/** The question or roll an event is waiting for. */
function ask(z) {
  const s = S.stepOf(z); const { ev } = z;
  if (s.join && !ev.ready) {
    const { cost, max } = s.join;
    return `<div class="chip-row">${S.able(z).map((c) => btn('shJoin', `${ev.join.includes(c.id) ? '✓ ' : ''}${esc(c.name)}`, `data-id="${c.id}" aria-pressed="${ev.join.includes(c.id)}"`, ev.join.includes(c.id) ? 'primary' : '')).join('')}</div>${max ? `<p class="muted small">Up to ${max}.</p>` : ''}
      ${cost ? `${wide('shJoinOk', `Pay ${cost.shard} Abyss Shard each`, `data-pay="shard" ${ev.join.length && S.shardsLeft(z) >= ev.join.length * cost.shard ? '' : 'disabled'}`, 'primary')}${wide('shJoinOk', `Pay ${cost.g}G each`, `data-pay="g" ${ev.join.length ? '' : 'disabled'}`, 'primary')}${wide('shJoinOk', 'Nobody after all', ev.join.length ? 'disabled' : '')}` : wide('shJoinOk', ev.join.length ? 'Go on' : 'Nobody', '', 'primary')}`;
  }
  if (s.check) return rollBox(z, s.check);
  if (s.opts) return s.opts.map((o, i) => { const short = o.shards && S.shardsLeft(z) < o.shards; return wide('shOpt', `${esc(o.t)}${o.time ? ` <span class="small">(${S.clock(o.time)})</span>` : ''}${short ? `<br><span class="small">You have ${S.shardsLeft(z)}</span>` : ''}`, `data-i="${i}" ${short ? 'disabled' : ''}`, i ? '' : 'primary'); }).join('');
  if (s.trade) {
    const left = s.trade.max - (z.seen[z.at].trades || 0);
    return `<p class="small">Trades left: <b>${left}</b></p>${wide('shTrade', `Mako Stone (${s.trade.mako} pts.) for 1 Abyss Shard<br><span class="muted small">Taken off a sheet if someone has it. If not, only do this if you own one.</span>`, 'data-id="mako"')}
      ${S.lootOf(z).map((l) => wide('shTrade', `${esc(l.name)} for ${G(l.worth * 2)}${l.c ? `<br><span class="muted small">${esc(l.c.name)}</span>` : ''}`, `data-id="${l.uid}"`)).join('')}
      ${wide('shLeave', 'Done trading', '', 'primary')}`;
  }
  if (s.wait) {
    const min = Math.max(...Object.values(ev.asleep).map((x) => x.min));
    return `${wide('shWake', `Wait until everyone wakes (${S.clock(min)})`, 'data-id="wait"', 'primary')}${wide('shWake', esc(s.wait.t))}`;
  }
  return wide('shLeave', 'Go on', '', 'primary');
}

function rollBox(z, k) {
  const goal = S.target(z, k);
  const list = S.rollers(z);
  const one = k.who === 'one';
  const name = `${k.name}${k.or ? ` or ${k.or}` : ''}`;
  return `<div class="swx-part"><p><b>${esc(name)}</b>${goal == null ? '' : ` against <b>${goal}</b>`}${k.type ? ` <span class="muted small">(${esc(k.type)} type)</span>` : ''}</p>
    ${goal == null && !k.soak ? `<label class="quest-mod">Target Number<input type="number" inputmode="numeric" data-draft="shTn" value="${esc(ui.drafts.shTn || '')}" placeholder="?"></label><p class="muted small">The book gives no number here, so type your own.</p>` : ''}
    ${list.map((c) => {
    const v = S.skill(z, c, k); const safe = ui.shSafe?.includes(c.id);
    return `<div class="sh-roller"><div class="grow"><b>${esc(c.name)}</b> ${signed(v.sv)}<br><span class="muted small">${esc([v.from, ...v.parts.map(([t, n]) => `${t} ${signed(n)}`)].join(', '))}</span></div>
      <label>Bonus<input type="text" inputmode="text" data-draft="shMod-${c.id}" value="${esc(ui.drafts[`shMod-${c.id}`] || '')}" placeholder="0"></label>
      ${one ? btn('shRoll', '🎲 Roll', `data-id="${c.id}"`, 'primary') : k.type ? btn('shSafe', safe ? '✓ Immune' : 'Immune', `data-id="${c.id}" aria-pressed="${!!safe}"`, safe ? 'primary' : '') : ''}</div>`;
  }).join('')}
    ${one ? '<p class="muted small">Choose who does it.</p>' : wide('shRoll', list.length > 1 ? '🎲 Roll for everyone' : `🎲 Roll for ${esc(list[0]?.name || '')}`, '', 'primary')}
    ${k.who === 'any' ? `<p class="muted small">One success is enough.</p>${S.others(z) > 0 ? wide('shRoll', 'Roll, and someone without a sheet succeeds', 'data-help="1"') : ''}` : ''}</div>`;
}

const foeRow = (f) => `<button class="mon-row" data-act="questFoe" data-id="${esc(f.id)}" ${M.byId(f.id) ? '' : 'disabled'}><span class="mon-level">${f.level ?? '—'}</span><span class="grow"><b>${esc(f.name)}</b>${f.n > 1 ? ` ×${f.n}` : ''}${f.boss ? ' <span class="small">boss</span>' : ''}
  ${[f.part && `${f.part[0]} sections: ${f.part[1]}`, f.enh && 'stronger in a Shallow Abyss', f.note].filter(Boolean).map((t) => `<br><span class="muted small">${esc(t)}</span>`).join('')}</span><span class="muted">›</span></button>`;
function battle(z) {
  const s = z.seen[z.at]; const boss = z.at === 'G';
  const back = S.routes(z).filter((r) => r.seen);
  return `<h4>${boss ? 'The last battle' : 'Battle'}</h4>${s.foes.map(foeRow).join('')}
    ${boss ? `<p class="small">After ${S.clock(z.time)} in here, the boss carries <b>${S.bossShards(z)} Sword Shard${S.bossShards(z) === 1 ? '' : 's'}</b> (Core Rulebook I, p. 384). They go to the main section, or to the first one if it has none. When the boss falls, the rest disappear and you win.</p>` : ''}
    <p class="muted small">${s.foes.length > 1 ? 'The first kind stands in front, the second behind.' : 'All stand in front.'}</p>
    <details class="help"><summary>How the enemies fight</summary><ul class="small">${S.data().control.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>
    ${wide('shWon', 'We won', '', 'primary')}
    ${back.length ? `<details class="help"><summary>Flee</summary><p class="small">You can flee together at the end of a round. Everyone takes 2d+${z.al} fixed damage, and the enemies are back at full strength when you return.</p>${back.map((r) => wide('shFlee', `Back to area ${Object.keys(z.seen).indexOf(r.to) + 1}`, `data-id="${r.to}"`)).join('')}</details>` : ''}`;
}

function partyCard(z) {
  return `<section class="card"><h3>Party</h3>${S.party(z).map((c) => {
    const v = P.vitals(c.build);
    return `<div class="swx-part"><div class="row spread"><b>${esc(c.name)}</b><span class="small">HP ${v.hp}/${v.maxHp}${v.mp == null ? '' : ` · MP ${v.mp}/${v.maxMp}`}${v.dead ? ' · <span class="warn">dead</span>' : v.out ? ' · <span class="warn">unconscious</span>' : ''}</span></div>
      ${S.effects(z, c.id).map((e) => `<p class="small">${esc(e.t)} <span class="muted">(${S.clock(e.end - z.time)} left)</span></p>`).join('')}
      <div class="chip-row">${btn('shSheet', 'Open sheet', `data-id="${c.id}"`)}${btn('shFly', `${z.fly[c.id] ? '✓ ' : ''}Flying or floating`, `data-id="${c.id}" aria-pressed="${!!z.fly[c.id]}"`, z.fly[c.id] ? 'primary' : '')}</div></div>`;
  }).join('')}<p class="muted small">Damage, HP and MP go straight to the sheets.</p></section>`;
}
function haulCard(z) {
  const pcs = S.party(z);
  return `<section class="card"><h3>Found so far</h3>
    ${z.money ? `<p class="small">Money for the party: <b>${G(z.money)}</b>, shared at the end${A.along().length ? `, with ${esc(A.names())} as ${A.along().length > 1 ? 'one each' : 'one more'}` : ''}.</p>` : ''}
    ${z.haul.map((h) => `<div class="swx-part"><b>${esc(h.name)}</b>${h.n > 1 ? ` ×${h.n}` : ''}${h.worth ? ` <span class="muted small">${G(h.worth)}</span>` : ''}<div class="chip-row">${pcs.map((c) => btn('shGive', `To ${esc(c.name)}`, `data-id="${h.uid}" data-pc="${c.id}"`)).join('')}</div></div>`).join('') || (z.money ? '' : '<p class="muted small">Nothing to hand out yet.</p>')}
    ${btn('shLoot', '＋ Loot from monsters')}</section>`;
}
const restCard = () => `<section class="card"><details class="help"><summary>Rest and other actions</summary>
  <p class="small">After the event of an area you can heal, use herbs and potions, search or loot. Add the time here.</p>
  <div class="chip-row">${btn('shTime', '+10 min')}</div>
  <p class="small">Sleep heals as usual, but each sleeper needs a Willpower check against the Abyss Night Terrors, or loses MP after waking.</p>
  <label class="toggle"><input type="checkbox" data-act="shZone" ${ui.shZone ? 'checked' : ''}> An Abyss Gazer cast Safety Zone</label>
  <div class="chip-row">${btn('shSleep', '😴 Sleep 3 hours', 'data-h="3"')}${btn('shSleep', '😴 Sleep 6 hours', 'data-h="6"')}</div>
  ${lines(ui.shSlept)}</details></section>`;

// ---------- the end ----------
function ending(z) {
  const d = S.data(); const r = S.rewards(z); const won = z.phase === 'won';
  return `<section class="card" id="sh-now"><h3>${won ? 'The Shallow Abyss is gone' : 'Rescued'}</h3>${bookText(won ? d.ending : d.lost)}
    ${won ? `<p class="small">The core left <b>${z.core} Abyss Shards</b> for the whole party.</p>` : ''}
    <h4>Rewards</h4><p class="small">${won ? 'Hand out what you found first, then add' : 'Add'} the rewards to each character.${r.shards ? ` The party also found ${r.shards} Sword Shard${r.shards > 1 ? 's' : ''} together, filled in for the first character you reward. If you donate them, everyone gets the same reputation.` : ''}</p>
    ${S.party(z).map((c) => wide('shPay', `${z.paid?.includes(c.id) ? '✓ ' : ''}Rewards for ${esc(c.name)}`, `data-id="${c.id}"`, z.paid?.includes(c.id) ? '' : 'primary')).join('')}
    ${wide('shClose', 'Close this adventure')}</section>
    ${haulCard(z)}${partyCard(z)}`;
}

// ---------- taps ----------
const stay = () => { save('swPlay'); emit(); };
const jump = () => { emit(); requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('sh-now')?.scrollIntoView({ block: 'start' }))); };
/** Write what an event did to the log, once it is over. */
function record(z) {
  if (z.before && !z.before.logged) { z.before.logged = true; addLog('track', z.before.title, z.before.log.join('\n')); }
  if (z.phase === 'free' && z.ev && !z.ev.logged) {
    z.ev.logged = true;
    addLog('track', S.eventAt(z)?.title || 'Shallow Abyss', z.ev.log.join('\n'));
  }
  if (z.phase === 'battle' && !z.seen[z.at].told) { z.seen[z.at].told = true; addLog('track', `Enemies: ${names(z.seen[z.at].foes)}`); }
  save('swPlay');
}
const names = (foes) => foes.map((f) => `${f.name}${f.n > 1 ? ` ×${f.n}` : ''}`).join(', ');
const after = () => { record(S.trip()); jump(); };

export const actions = {
  shWho: (el) => { const off = ui.shOff || []; ui.shOff = off.includes(el.dataset.id) ? off.filter((x) => x !== el.dataset.id) : [...off, el.dataset.id]; delete ui.drafts.shN; delete ui.drafts.shAl; emit(); },
  shFirst: (el) => { ui.shFirst = el.checked; emit(); },
  shBegin: () => {
    const z = S.begin(plan());
    for (const k of ['shN', 'shAl', 'shPlace']) delete ui.drafts[k];
    ui.shFirst = undefined; ui.shSlept = null;
    addLog('track', 'Random Shallow Abyss', `AL ${z.al}, ${z.n} character${z.n === 1 ? '' : 's'}`);
    jump();
  },
  shEnter: () => { const z = S.trip(); S.enter(z); addLog('track', `Entered ${S.placeOf(z).name}`); after(); },
  shMove: (el) => { ui.shSlept = null; if (S.move(S.trip(), el.dataset.id)) after(); },
  shOpt: (el) => { if (S.choose(S.trip(), +el.dataset.i)) after(); },
  shJoin: (el) => { S.toggleJoin(S.trip(), el.dataset.id); emit(); },
  shJoinOk: (el) => { const why = S.confirmJoin(S.trip(), el.dataset.pay); if (why) toast(why); else after(); },
  shSafe: (el) => { const on = ui.shSafe || []; ui.shSafe = on.includes(el.dataset.id) ? on.filter((x) => x !== el.dataset.id) : [...on, el.dataset.id]; emit(); },
  shRoll: (el) => {
    const z = S.trip(); const k = S.stepOf(z).check;
    const tn = ui.drafts.shTn ? num(ui.drafts.shTn) : null;
    if (S.target(z, k) == null && !k.soak && tn == null) { toast('Type a Target Number first'); return; }
    const mods = Object.fromEntries(z.pcs.map((id) => [id, num(ui.drafts[`shMod-${id}`])]));
    S.roll(z, { ids: el.dataset.id ? [el.dataset.id] : null, mods, tn, safe: k.type ? ui.shSafe || [] : [], helped: !!el.dataset.help });
    for (const id of z.pcs) delete ui.drafts[`shMod-${id}`];
    delete ui.drafts.shTn; ui.shSafe = null;
    after();
  },
  shTrade: (el) => { S.trade(S.trip(), el.dataset.id); after(); },
  shLeave: () => { S.leave(S.trip()); after(); },
  shWake: (el) => { S.wake(S.trip(), el.dataset.id === 'wait'); after(); },
  shDoor: () => { const z = S.trip(); S.openDoor(z); addLog('track', 'The door opened', S.memory(z)[2]); jump(); },
  shAgain: () => { S.again(S.trip()); after(); },
  shFly: (el) => { const { fly } = S.trip(); fly[el.dataset.id] = !fly[el.dataset.id]; stay(); },
  shSheet: (el) => { SW.play().active = el.dataset.id; ui.swTab = 'sheet'; document.getElementById('main').scrollTop = 0; stay(); },
  shGive: (el) => { const c = S.handOver(S.trip(), el.dataset.id, el.dataset.pc); if (c) toast(`${c.name} has it now`); emit(); },
  shLoot: () => {
    const el = sheet('Loot from monsters', `<label>Name<input type="text" id="sh-loot"></label><label>Worth (G)<input type="number" inputmode="numeric" min="0" id="sh-worth" placeholder="0"></label>
      <p class="muted small">Looting takes 10 minutes. Add that under Rest and other actions, once for each time.</p><button class="primary wide" data-ok>Add</button>`);
    el.querySelector('[data-ok]').addEventListener('click', () => {
      const name = el.querySelector('#sh-loot').value.trim();
      if (!name) { toast('Give it a name'); return; }
      S.addLoot(S.trip(), name, Math.max(0, num(el.querySelector('#sh-worth').value)));
      closeSheet(); emit();
    });
  },
  shTime: () => { S.spend(S.trip(), 10); emit(); },
  shZone: (el) => { ui.shZone = el.checked; emit(); },
  shSleep: (el) => { ui.shSlept = S.sleep(S.trip(), +el.dataset.h, { safe: !!ui.shZone }); addLog('track', `Slept ${el.dataset.h} hours in the Shallow Abyss`, ui.shSlept.join('\n')); emit(); },
  shWon: () => {
    const z = S.trip(); const { foes } = z.seen[z.at];
    const end = (beaten) => { S.won(z, beaten); addLog('track', `Won against ${names(foes)}`); if (z.phase === 'won') addLog('track', 'Destroyed the Abyss Core', `${z.core} Abyss Shards`); jump(); };
    if (z.at !== 'G' || foes.reduce((a, f) => a + f.n, 0) === 1) { end(); return; }
    const el = sheet('How many did you defeat?', `<p class="small">Enemies that disappear with the boss give no XP and no loot.</p>
      ${foes.map((f, i) => `<label>${esc(f.name)} (of ${f.n})<input type="number" inputmode="numeric" min="0" max="${f.n}" data-n="${i}" value="${f.n}" ${f.boss ? 'disabled' : ''}></label>`).join('')}<button class="primary wide" data-ok>We won</button>`);
    el.querySelector('[data-ok]').addEventListener('click', () => { const got = [...el.querySelectorAll('[data-n]')].map((x) => Math.max(0, num(x.value))); closeSheet(); end(got); });
  },
  shFlee: (el) => { S.flee(S.trip(), el.dataset.id); addLog('track', 'Fled from the battle', S.trip().fled.join('\n')); after(); },
  shLose: async () => {
    if (!(await askConfirm('Give up? Others will clear the Shallow Abyss and rescue you. There is no reward, and only 500 XP for the goal.', 'Give up'))) return;
    S.lose(S.trip()); addLog('track', 'The Shallow Abyss was too much', 'Rescued by other adventurers'); jump();
  },
  shQuit: async () => {
    if (!(await askConfirm('Delete this adventure? Your characters stay as they are, and what you found but did not hand out is lost.', 'Delete'))) return;
    S.quit(); emit();
  },
  shClose: async () => {
    const z = S.trip();
    if (!(await askConfirm(z.haul.length ? 'Close this adventure? What you did not hand out is lost.' : 'Close this adventure? Rewards you added stay.', 'Close'))) return;
    S.quit(); emit();
  },
  shPay: (el) => {
    const z = S.trip();
    SW.play().active = el.dataset.id;
    openSession({ ...S.rewards(z), what: `Shallow Abyss: ${S.placeOf(z, 'A').name}`, done: (c) => { z.paid = [...(z.paid || []), c.id]; } });
  },
};
export function onChange(el) {
  const z = el.dataset.sh && S.trip();
  if (z) { z[el.dataset.sh] = el.value; save('swPlay'); }
}
