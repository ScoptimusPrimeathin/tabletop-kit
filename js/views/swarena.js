// =============================================================
// views/swarena.js — Sword World tab → Quests → Arena (v0.8.80)
// -------------------------------------------------------------
// A match step by step: the event in town, the opponents, the
// battlefield, in or out, the fight, and the rewards. Also the counter
// for Glory Items and trophies. Rules in ../swarena.js.
// =============================================================

import { ui, emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, richText, toast, sheet, closeSheet, askConfirm } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as M from '../swmonsters.js';
import * as F from '../swfight.js';
import * as R from '../swrare.js';
import * as A from '../swarena.js';
import { openSession } from './swplay.js';
import { descButton } from './swmonsters.js';

const { num } = SW;
const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const btn = (act, label, data = '', cls = '') => `<button class="chip ${cls}" data-act="${act}" ${data}>${label}</button>`;
const who = (id) => SW.play().pcs.find((c) => c.id === id);
const top = () => { document.getElementById('main').scrollTop = 0; };
export const available = A.available;

/** The switch in Settings → Sword World, for the campaign you are in. */
export const arenaSwitch = () => (A.data() ? `<label class="toggle" id="sw-arena"><input type="checkbox" data-act="arenaSwitch" ${A.on() && A.booksOn() ? 'checked' : ''}>
    <span><b>Arena</b><br><span class="muted small">Matches without a GM, up to level 10: an event, opponents and a battlefield from the tables, then a fight for money and Glory Points. Under Sword World, Quests.${A.booksOn() ? '' : ' Switches on Battle Mastery and Monstrous Lore too.'}</span></span></label>` : '');

export function render() {
  if (!A.data()) return '<section class="card"><p class="muted">Import your private Sword World file again to continue this match.</p><button class="wide" data-act="importData">Import file</button></section>';
  return A.match() ? running(A.match()) : lobby();
}

// ---------- between matches ----------
const chosen = () => { const all = B.builtPcs(); const ids = ui.arenaPcs || all.slice(0, 2).map((c) => c.id); return all.filter((c) => ids.includes(c.id)); };
const points = (c) => { const a = A.of(c); return `${a.glory} Glory${a.dis ? ` · <span class="warn">${a.dis} Dishonor</span>` : ''}`; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : w.endsWith('ch') ? 'es' : 's'}`;

function lobby() {
  const all = B.builtPcs(); const list = chosen(); const why = A.enterBlock(list);
  if (!all.length) return '<section class="card"><h3>The Arena</h3><p class="small">You need a character with a finished sheet.</p><button class="wide" data-act="swTab" data-id="sheet">📜 Characters ›</button></section>';
  return `<section class="card"><h3>🏟️ The Arena</h3>
    <p class="small">The app rolls what happens in town, whom you face and where. Then you decide whether you go in.</p>
    <p class="small"><b>Who takes part?</b></p>
    <div class="chip-row">${all.map((c) => { const on = list.includes(c); return btn('arPc', `${on ? '✓ ' : ''}${esc(c.name)}`, `data-id="${esc(c.id)}" aria-pressed="${on}"`, on ? 'primary' : ''); }).join('')}</div>
    ${list.some((c) => B.adventurerLevel(c.build) > 10) ? '<p class="muted small">The book made these rules for levels up to 10. The tables stop at 12.</p>' : ''}
    ${why ? `<p class="warn small">${esc(why)}.</p>` : ''}
    <button class="wide primary" data-act="arEnter" ${why ? 'disabled' : ''}>🎲 Sign up for a match</button></section>
  ${all.map(personCard).join('')}${friends()}`;
}
/** The recurring characters you have met: how far their stories are, and what a friend does for you. */
function friends() {
  const met = A.npcs().filter((x) => A.progress(x.id));
  if (!met.length) return '';
  return `<section class="card"><div class="row spread"><h3>People you know</h3>${btn('arStories', '✎ Stories', '', 'ghost')}</div>${met.map((x) => { const n = A.progress(x.id); const b = A.friend(x.id); return `<details class="ref"><summary><b>${esc(x.name)}</b> <span class="muted small">${b ? 'a friend' : `${n} of ${x.scenes.length} scenes`}</span></summary><p class="small">${esc(x.intro)}</p>${b ? `<h4>Friendship Bonus</h4><div class="small">${richText(b.text)}</div>` : ''}</details>`; }).join('')}</section>`;
}
function openStories() {
  const el = sheet('Stories in the Arena', `<p class="muted small">How many of the three scenes are finished, for matches you played on paper.</p><div class="sw-fields">${A.npcs().map((x) => `<label>${esc(x.name)}<input type="number" inputmode="numeric" min="0" max="3" data-n="${x.id}" value="${A.progress(x.id)}"></label>`).join('')}</div><button class="wide primary" data-ok>Save</button>`);
  el.querySelector('[data-ok]').addEventListener('click', () => { el.querySelectorAll('[data-n]').forEach((x) => A.setProgress(x.dataset.n, num(x.value))); closeSheet(); });
}

/** The scene with a recurring character, and what it changes. */
function scene(m) {
  const s = A.sceneOf(m);
  const ask = A.asks(m);
  if (ask === 'who') return `<p class="small">Whom do you meet?</p><div class="chip-row">${A.open().map((x) => btn('arWho', esc(x.name), `data-id="${x.id}"`)).join('')}</div>`;
  if (!s) return '<p class="small muted">You know how this story ends. Nothing more happens.</p>';
  const who = A.npcById(m.npc);
  return `<h4>${esc(who.name)}: ${esc(s.name)} <span class="muted small">${m.stage + 1} of ${who.scenes.length}</span></h4>${m.stage ? '' : `<p class="small muted">${esc(who.intro)}</p>`}<div class="small">${richText(s.text)}</div>
    <details class="help" ${ask ? 'open' : ''}><summary>What it changes</summary><div class="small">${richText(s.combat)}</div><div class="small">${richText(s.reward)}</div></details>
    ${ask ? `<div class="row"><button class="grow primary" data-act="arAnswer" data-id="1">Agree</button><button class="grow" data-act="arAnswer">Decline</button></div>` : m.yes === false ? '<p class="small">You declined. They may ask again another time.</p>' : ''}`;
}
/** Doug's Weapons and implements, for one character. */
function loans(m, c) {
  const kinds = A.lends(m); if (!kinds.length) return '';
  const imps = kinds.includes('implement') ? A.implementsFor(c) : []; const mine = m.imps?.[c.id] || [];
  return `<details class="help" ${A.lent(c).length + mine.length ? 'open' : ''}><summary>Doug's things for ${esc(c.name)}${A.lent(c).length + mine.length ? ` (${A.lent(c).length + mine.length})` : ''}</summary>
    <p class="muted small">Damage +1, but a weapon blows up when a damage roll shows 4 or less. They go back after the match.</p>
    ${A.lent(c).length ? `<div class="chip-row">${A.lent(c).map((g) => btn('arUnlend', `✕ ${esc(B.itemOf(g).name)}`, `data-id="${esc(c.id)}" data-uid="${g.uid}" aria-label="Give back ${esc(B.itemOf(g).name)}"`)).join('')}</div>` : ''}
    <label>Take a weapon<select data-lend="${esc(c.id)}"><option value="">Choose</option>${A.lendable(c).map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')}</select></label>
    ${imps.length ? `<div class="small">Implements. They blow up when a casting roll shows 4 or less.</div><div class="chip-row">${imps.map((x) => btn('arImp', `${mine.includes(x.id) ? '✓ ' : ''}${esc(x.name)}`, `data-id="${esc(c.id)}" data-imp="${x.id}" aria-pressed="${mine.includes(x.id)}"`, mine.includes(x.id) ? 'primary' : '')).join('')}</div>` : ''}</details>`;
}
/** Fields that react as soon as they change (called by swordworld.js). */
export const onChange = (el) => { if (el.dataset.lend && el.value) A.lend(who(el.dataset.lend), el.value); };
function personCard(c) {
  const a = A.of(c); const r = A.rankOf(c); const next = A.nextRank(c);
  const items = Object.entries(a.items).map(([id, n]) => `${A.itemById(id)?.name || id}${n > 1 ? ` ×${n}` : ''}`);
  const rooms = a.keep.map(A.itemById).filter(Boolean).map((x) => x.name);
  const id = `data-id="${esc(c.id)}"`;
  return `<section class="card"><div class="row spread"><h3>${esc(c.name)}</h3><b>${points(c)}</b></div>
    <p class="small">Rank: <b>${esc(r.name)}</b> · ${plural(a.n, 'match')} fought${next ? `<br><span class="muted">Next: ${esc(next.name)}, ${next.cost} Glory Points${next.lvl ? `, from level ${next.lvl}` : ''}</span>` : ''}</p>
    ${items.length || rooms.length ? `<p class="small">${esc([...rooms, ...items].join(', '))}</p>` : ''}
    ${a.dis ? `<p class="small">${a.dis >= A.BANNED ? 'Banned from the Arena.' : a.dis >= A.STUCK ? 'No backing out of a match any more.' : 'No Glory Items as long as there are Dishonor Points.'}${a.glory ? '' : ' Glory Points take them away, one for one.'}</p>` : ''}
    <div class="chip-row">${btn('arShop', '🏆 Glory Items', id, 'primary')}${a.dis && a.glory ? btn('arClean', `Pay off ${Math.min(a.dis, a.glory)} Dishonor`, id) : ''}${btn('arEdit', '✎ Points', id, 'ghost')}</div></section>`;
}

/** The counter: what Glory Points buy, and using up what you have. */
function openShop(c) {
  const el = sheet(`Glory Items for ${c.name}`, '<div data-body></div>');
  const body = el.querySelector('[data-body]');
  const draw = () => {
    const a = A.of(c); const all = A.wares();
    const row = (x) => {
      const why = A.buyBlock(c, x); const n = a.items[x.id] || 0; const mine = x.keep && a.keep.includes(x.id);
      return `<div class="ar-ware"><div class="row spread"><b>${esc(x.trophy ? `Trophy: ${x.name}` : x.name)}${n ? ` ×${n}` : ''}</b>${mine ? '<span class="sf-good">✓ yours</span>' : `<button class="chip ${why ? '' : 'primary'}" data-buy="${esc(x.id)}" ${why ? 'disabled' : ''}>${x.cost}</button>`}</div>
        <p class="small">${esc(x.text)}${x.trophy ? ` <span class="muted">A win pays AL × ${G(x.g)} and AL × ${x.glory} Glory Points.</span>` : ''}</p>${why && !mine && !/more needed/.test(why) ? `<p class="muted small">${esc(why)}</p>` : ''}
        ${n && !['potion', 'minor', 'match', 'massage', 'event', 'reward'].includes(x.use) ? `<button class="chip" data-use="${esc(x.id)}">Use one up</button>` : ''}</div>`;
    };
    const part = (title, list, hint = '') => `<h4>${title}</h4>${hint ? `<p class="muted small">${hint}</p>` : ''}${list.map(row).join('')}`;
    body.innerHTML = `<p><b>${points(c)}</b></p>${a.dis ? '<p class="warn small">Nothing is sold to someone with Dishonor Points. Pay them off first.</p>' : ''}
      ${part('Trophies', all.filter((x) => x.trophy))}${part('Rooms and staff', all.filter((x) => x.keep && !x.trophy))}
      ${part('Used up', all.filter((x) => !x.keep), 'Drinks and charms are under Item in the fight. Weapon, armor and massage count in the next fight, a guest ticket with the next win.')}`;
  };
  draw();
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-buy], [data-use]');
    if (!b) return;
    e.stopPropagation();
    if (b.dataset.use) { A.useUp(c, b.dataset.use); addLog('track', `${c.name} uses: ${A.itemById(b.dataset.use).name}`); } else {
      const x = A.buy(c, b.dataset.buy);
      if (x) { addLog('track', `${c.name}: ${x.trophy ? `Trophy of the ${x.name.replace(/ \(.*/, '')}` : x.name} for ${x.cost} Glory Points`); toast(x.trophy ? `${c.name} is now ${x.name}` : `${x.name} bought`); }
    }
    draw();
  });
}
function openPoints(c) {
  const a = A.of(c);
  const box = (k, l) => `<label>${l}<input type="number" inputmode="numeric" min="0" data-k="${k}" value="${a[k]}"></label>`;
  const el = sheet(`${c.name} in the Arena`, `<p class="muted small">For corrections, or matches you played on paper.</p><div class="sw-fields">${box('glory', 'Glory Points')}${box('dis', 'Dishonor Points')}${box('n', 'Matches fought')}</div><button class="wide primary" data-ok>Save</button>`);
  el.querySelector('[data-ok]').addEventListener('click', () => { A.setPoints(c, Object.fromEntries([...el.querySelectorAll('[data-k]')].map((x) => [x.dataset.k, num(x.value)]))); closeSheet(); });
}

// ---------- a match ----------
const card = (title, body, id = '') => `<section class="card" ${id ? `id="${id}"` : ''}><h3>${title}</h3>${body}</section>`;
const kind = (cls) => (cls === 'other' ? 'others' : cls);
const foeRow = (x) => { const m = M.byId(x.id); return m ? `<div class="sf-foe"><span><b>${esc(x.alias ? `${x.alias} (${m.name})` : m.name)}</b>${x.n > 1 ? ` ×${x.n}` : ''} <span class="muted small">level ${m.level ?? '—'} · ${x.boss ? 'boss' : x.n > 1 ? 'minions' : 'minion'}, ${esc(kind(x.cls))}</span> ${descButton(m)}</span></div>` : '<p class="warn small">Your data file doesn\'t have this monster.</p>'; };

/** A battlefield's rules, with its tables. */
export function fieldText(b) {
  if (!b?.text) return '';
  return `<div class="small">${richText(b.text)}</div>${b.table ? `<ol class="small">${b.table.map((x) => `<li><b>${esc(x.name)}</b>: ${esc(x.text)}</li>`).join('')}</ol>` : ''}
    ${b.points ? `<ul class="small">${b.points.map((x) => `<li>${esc(x.what)}: <b>${esc(x.n)}</b></li>`).join('')}</ul>${payTable(b)}` : ''}`;
}
const range = (b, i) => { const from = i ? b.pay[i - 1].max + 1 : null; const { max } = b.pay[i]; return max == null ? `${from} or more` : from == null ? `${max} or less` : `${from}–${max}`; };
const payTable = (b) => `<ul class="small">${b.pay.map((x, i) => `<li>${range(b, i)}: AL × ${x.g}G, AL × ${x.glory} Glory Points</li>`).join('')}</ul>`;

function running(m) {
  const e = A.eventOf(m); const b = A.fieldOf(m); const list = A.people(m);
  const live = F.fight()?.arena; const over = !!m.how;
  const event = `<p><b>${esc(e.name)}</b> <span class="muted small">rolled ${m.dice.join(' and ')}</span></p><p class="small">${esc(e.text)}</p>${e.effect ? `<p class="small muted">${esc(e.effect)}</p>` : ''}
    ${e.npc && A.npcs().length ? scene(m) : e.npc ? `<p class="small muted">${e.npc === 'any' ? 'Choose one of the four characters, and read' : 'Read'} the scene in Battle Mastery${e.npc === 'any' ? ', p. 185 to 188' : `, p. ${e.p}`}. The app can follow these stories with a newer data file.</p>` : ''}
    ${m.notes.map((n) => `<p class="small">• ${esc(n)}</p>`).join('')}
    ${m.gift ? `<p class="small">Who takes the Mako Stone (${m.gift} points)?</p><div class="chip-row">${list.map((c) => btn('arGift', esc(c.name), `data-id="${esc(c.id)}"`)).join('')}</div>` : ''}
    ${m.ready || A.asks(m) === 'who' ? '' : `${A.lucky().map((c) => btn('arLucky', `🍀 Roll again with ${esc(c.name)}'s Lucky Charm`, `data-id="${esc(c.id)}"`)).join('')}${A.asks(m) ? '' : `<button class="wide primary" data-act="arGo">${e.hidden ? 'Go on' : '🎲 Roll the opponents'}</button>`}`}`;
  const foes = m.pair ? `<p class="small">Choose which of the two you face.</p>${m.pair.map((x, i) => `${foeRow(x)}<button class="wide" data-act="arPick" data-i="${i}">Face ${esc(M.byId(x.id)?.name || 'this one')}</button>`).join('')}`
    : m.foes ? m.foes.map(foeRow).join('') : e.hidden ? '<p class="small">Hidden until you are in the Arena.</p>' : '';
  const ready = m.ready && !m.pair;
  const field = b ? `<p><b>${esc(b.name)}</b> <span class="muted small">rolled ${m.fieldDie}${b.glory ? ` · +${m.al * b.glory} Glory Points for a win` : ''}</span></p>${b.text ? `<details class="help"><summary>The rules</summary>${fieldText(b)}</details>` : ''}`
    : ready ? '<button class="wide primary" data-act="arField">🎲 Roll the battlefield</button>' : '';
  return `<section class="card"><div class="row spread"><h3>🏟️ The Arena</h3>${over || live ? '' : btn('arStop', 'Stop')}</div>
      <p class="small">${list.map((c) => `<b>${esc(c.name)}</b> <span class="muted">(${esc(A.rankOf(c).name === 'None' ? 'no rank' : A.rankOf(c).name)})</span>`).join(', ')} · average level (AL) ${m.al}</p></section>
    ${card('1. In town', event)}
    ${m.ready ? card(m.round ? '2. The second fight' : '2. Opponents', foes) : ''}
    ${ready ? card('3. Battlefield', field) : ''}
    ${m.next?.offer ? offer(m) : over ? result(m, list) : live ? card('4. The match', '<button class="wide primary" data-act="swTab" data-id="fight">⚔️ Back to the fight</button>') : b ? decide(m, list) : ''}`;
}
function decide(m, list) {
  const ready = list.flatMap((c) => { const a = A.of(c); return A.data().items.filter((x) => ['match', 'massage', 'potion', 'minor'].includes(x.use) && a.items[x.id]).map((x) => `${c.name}: ${x.name}${a.items[x.id] > 1 ? ` ×${a.items[x.id]}` : ''}`); });
  const free = list.flatMap((c) => A.gifts(c).map((x) => `<div class="small">${esc(x.name)}: something for <b>${esc(c.name)}</b></div><div class="chip-row">${x.list.map((y) => btn('arFree', esc(y.name), `data-id="${esc(c.id)}" data-from="${x.id}" data-item="${y.id}"`)).join('')}</div>`));
  const friend = A.friend('neja') && A.npcById('neja').name;
  const back = m.round ? '' : `<button class="wide" data-act="arRefrain" ${A.mayRefrain() ? '' : 'disabled'}>Back out <span class="muted small">(${m.al * (A.friend('inzol') ? 4 : 2)} Dishonor Points each)</span></button>
    ${A.mayRefrain() ? '' : `<p class="muted small">${A.rules(m).stay ? 'Not this time.' : m.ally ? `Not after asking ${esc(friend)}.` : `Not with ${A.STUCK} or more Dishonor Points.`}</p>`}`;
  return card(m.round ? '4. Right after the first' : '4. In or out?', `${m.round ? '<p class="small">HP and MP stay as they are. The reward for both comes afterwards.</p>' : ''}${free.join('')}${m.round ? '' : list.map((c) => loans(m, c)).join('')}
    ${A.mayAsk() ? `<label class="toggle"><input type="checkbox" data-act="arAlly" ${m.ally ? 'checked' : ''}><span>Go in with ${esc(friend)}<br><span class="muted small">${esc(friend)} attacks at the end of your side's turns. Half the money, no backing out, and twice the Dishonor Points if you give up.</span></span></label>` : ''}
    ${ready.length ? `<p class="small">With you: ${esc(ready.join(', '))}</p>` : ''}
    <label class="toggle"><input type="checkbox" data-act="arGuide" ${A.guideOn() ? 'checked' : ''}><span>Enemies follow the book's table<br><span class="muted small">On an enemy's turn the app rolls 1d and suggests an action. You can always choose yourself.</span></span></label>
    <button class="wide primary" data-act="arJoin" ${m.gift ? 'disabled' : ''}>⚔️ Go in</button>
    ${back}`, 'arena-now');
}
/** You won, and a friend can set up another fight right away. */
const offer = (m) => card('🏆 You won', `<p class="small">Ask ${esc(A.npcById('rachel').name)} for another fight right now? The boss is rolled at AL + 1 and the battlefield stays. For winning both, money and Glory Points count one and a half times. Lose, and you get nothing and twice the Dishonor Points.</p>
  <button class="wide" data-act="arAgain">⚔️ Another fight</button><button class="wide primary" data-act="arEnough">Take the rewards</button>`, 'arena-now');
function result(m, list) {
  if (A.asksPoints(m)) return card('🏆 You won', `<p class="small">How many Excitement Points did you reach?${m.points != null ? ' The app counted these.' : ''}</p>${payTable(A.fieldOf(m))}<label>Excitement Points<input type="number" inputmode="numeric" data-draft="arPoints" value="${esc(ui.drafts.arPoints ?? m.points ?? '')}"></label><button class="wide primary" data-act="arPoints">Work out the rewards</button>`, 'arena-now');
  const row = (c) => {
    const r = m.pay[c.id];
    if (!r) return '';
    const text = [r.g && G(r.g), r.glory && `<b>+${r.glory} Glory Points</b>`, r.dis && `<span class="warn">+${r.dis} Dishonor Points</span>`, `${r.xp} XP`, r.growth && 'an ability growth'].filter(Boolean).join(' · ');
    return `<p class="small"><b>${esc(c.name)}</b>: ${text}${r.ticket ? `<br><span class="muted">With the guest invitation, which is used up.</span>` : ''}</p>
      <button class="wide ${r.done ? '' : 'primary'}" data-act="arPay" data-id="${esc(c.id)}">${r.done ? '✓ ' : ''}Money and XP for ${esc(c.name)}</button>`;
  };
  const story = m.done ? `<p><b>${esc(A.npcById(m.npc).name)}:</b> ${A.friend(m.npc) ? 'the story is finished, and you have a friend in the Arena now.' : 'this scene is finished. The story goes on when you meet again.'}</p>${A.friend(m.npc) ? `<div class="small">${richText(A.friend(m.npc).text)}</div>` : ''}` : '';
  return card({ won: '🏆 You won', lost: 'You lost', refrained: 'You backed out' }[m.how], `${story}${list.map(row).join('')}
    <p class="muted small">Points are counted already. The button opens End of session, with the money, the XP and the monsters you beat filled in. An ability growth comes with every second match.</p>
    <button class="wide ${list.every((c) => m.pay[c.id]?.done) ? 'primary' : ''}" data-act="arClose">Leave the Arena</button>`, 'arena-now');
}

const foeNames = (m) => (m.foes || []).map((x) => `${M.byId(x.id)?.name || '?'}${x.n > 1 ? ` ×${x.n}` : ''}`).join(', ');
const toNow = () => requestAnimationFrame(() => document.querySelector('.sw-screen > .card:last-of-type')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
const logEvent = () => { const m = A.match(); addLog('track', `Arena: ${A.eventOf(m).name}`, `${A.people(m).map((c) => c.name).join(', ')}, AL ${m.al}`); };

export const actions = {
  arPc: (el) => { const ids = chosen().map((c) => c.id); ui.arenaPcs = ids.includes(el.dataset.id) ? ids.filter((x) => x !== el.dataset.id) : [...ids, el.dataset.id]; emit(); },
  arEnter: () => { A.enter(chosen()); logEvent(); top(); },
  arShop: (el) => openShop(who(el.dataset.id)),
  arClean: (el) => { const c = who(el.dataset.id); const n = A.clean(c); addLog('track', `${c.name}: ${n} Dishonor Points paid off with Glory Points`); },
  arEdit: (el) => openPoints(who(el.dataset.id)),
  arStories: () => openStories(),
  arWho: (el) => A.choosePerson(el.dataset.id),
  arAnswer: (el) => { A.answer(!!el.dataset.id); addLog('track', `${A.npcById(A.match().npc).name}: ${A.sceneOf().name}, ${A.match().yes ? 'agreed' : 'declined'}`); },
  arAlly: (el) => A.setAlly(el.checked),
  arUnlend: (el) => A.unlend(who(el.dataset.id), el.dataset.uid),
  arImp: (el) => A.toggleImp(who(el.dataset.id), el.dataset.imp),
  arAgain: () => { A.again(); addLog('track', `Another fight right away: ${foeNames(A.match())}`); toNow(); },
  arEnough: () => A.enough(),
  arStop: async () => { if (await askConfirm('Throw this match away? Nothing more is counted. To back out by the rules, go on to the battlefield first.', 'Throw away')) { A.leave(); top(); } },
  arLucky: (el) => { A.reroll(who(el.dataset.id)); logEvent(); },
  arGo: () => { A.settleEvent(); const m = A.match(); if (m.notes.length) addLog('dice', `Arena: ${A.eventOf(m).name}`, m.notes.join('\n')); if (m.foes) addLog('track', `Opponents: ${foeNames(m)}`); toNow(); },
  arGift: (el) => A.takeGift(who(el.dataset.id)),
  arPick: (el) => { A.choose(+el.dataset.i); addLog('track', `Opponents: ${foeNames(A.match())}`); toNow(); },
  arField: () => { A.rollField(); addLog('track', `Battlefield: ${A.fieldOf().name}`); toNow(); },
  arFree: (el) => A.takeFree(who(el.dataset.id), el.dataset.from, el.dataset.item),
  arGuide: (el) => A.setGuide(el.checked),
  arJoin: async () => {
    if (F.fight()) { toast('Finish the other fight first'); return; }
    const left = A.join();
    if (!F.fight()) return;
    if (left.length) toast(`No room for ${left.map((x) => M.byId(x.id)?.name).join(', ')}`);
    R.atStart(); F.toStep('before');
    ui.sf = ui.sfLast = null; ui.swTab = 'fight'; top(); emit();
  },
  arRefrain: async () => { if (await askConfirm(`Back out? Each character gets ${A.match().al * (A.friend('inzol') ? 4 : 2)} Dishonor Points.`, 'Back out')) { A.refrain(); addLog('track', 'Backed out of the Arena'); toNow(); } },
  arPoints: () => { A.setExcitement(num(ui.drafts.arPoints ?? A.match().points)); delete ui.drafts.arPoints; },
  arPay: (el) => { const r = A.match().pay[el.dataset.id]; SW.play().active = el.dataset.id; openSession({ what: 'Arena match', goal: 'none', xp: r.xp, g: r.g, growth: !!r.growth, done: (c) => A.paid(c.id) }); },
  arClose: async () => { if (A.people().every((c) => A.match().pay[c.id]?.done) || await askConfirm('Someone hasn\'t taken money and XP yet. Leave anyway?', 'Leave')) { A.leave(); top(); } },
};
