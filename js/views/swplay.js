// =============================================================
// views/swplay.js — a built character in play
// -------------------------------------------------------------
// HP and MP on top of the Characters tab with their number pad, rest,
// Death Checks, the end of a session and the list of what was
// earned. Rules live in ../swplay.js.
// =============================================================

import { ui, emit } from '../state.js';
import { addLog, currentSession } from '../log.js';
import { esc, toast, sheet, closeSheet, askConfirm, askText } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as A from '../swabyss.js';
import { planLine } from './swplan.js';
import * as P from '../swplay.js';
import { extras, work } from '../swextras.js';
import { on } from '../swbooks.js';
import * as F from '../swforms.js';
import { fatigueLine } from './swline.js';
import { showCheck, takeGrace, endGrace } from './swrolls.js';
import { fateLine } from './swfate.js';
import { openFairies } from './swfairy.js';
import { due } from '../swfairy.js';
import * as Fate from '../swfate.js';
import { canUse } from './swuse.js';
import { lossNote } from './swdisgrace.js';
import { handChip } from './swhand.js';
import * as Along from '../swalong.js';
import { restTicks, mateTicks, ticked, payMates } from './swalong.js';

const { signed, num } = SW;
const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const N = (n) => Number(n).toLocaleString('en-US');
const done = (c) => { B.touch(c); emit(); };
const bar = (n, max) => `<span class="swp-bar"><span style="width:${Math.max(0, Math.min(100, max ? 100 * n / max : 0))}%"></span></span>`;

// ---------- HP and MP ----------
const btn = (act, label, cls = '') => `<button class="chip ${cls}" data-act="${act}">${label}</button>`;

/** What stays on top of the Characters tab: HP, MP, Evasion and Defense of the body or the section you picked (v0.8.72). */
export function pinned(c) {
  const d = B.derive(c.build);
  const at = partOf(d);
  const v = at || P.vitals(c.build, d);
  const pool = (id, label, n, max) => `<button class="sw-pool" data-act="swpPad" data-id="${id}" aria-label="${label} ${n} of ${max}: change"><span><span class="muted small">${label}</span> <b class="${id === 'hp' && n <= 0 ? 'warn' : ''}">${n}</b> <span class="muted small">/ ${max}</span></span>${bar(n, max)}</button>`;
  const stat = (id, label, n) => `<${at ? 'span' : `button data-act="swbStat" data-id="${id}"`} class="sw-stat"><span class="muted small">${label}</span><b>${n ?? '—'}</b></${at ? 'span' : 'button'}>`;
  const state = v.dead ? 'Dead' : at?.off ? 'Disabled' : v.out ? 'Unconscious' : '';
  const ways = v.dead ? btn('swpRevive', 'Bring back') + btn('swpAlive', "They didn't die") : at?.off ? btn('swpWake', 'Restore it') : (v.hp <= 0 ? btn('swpDeath', '🎲 Death Check', 'primary') : '') + btn('swpWake', 'Wake up');
  return `${at ? `<div class="small muted">${esc(at.name)}</div>` : ''}<div class="sw-nums">${pool('hp', 'HP', v.hp, v.maxHp)}${v.mp == null ? '' : pool('mp', 'MP', v.mp, v.maxMp)}
    ${stat('eva', 'Evasion', at ? at.eva : d.stats.eva.value)}${stat('def', 'Defense', at ? at.def : d.stats.def.value)}</div>
    ${state ? `<div class="sw-state"><b class="warn">${state}</b>${ways}</div>` : ''}`;
}

/** The rest of a day in play. HP and MP themselves are pinned above. */
export function vitals(c) {
  const b = c.build;
  const d = B.derive(b);
  const v = P.vitals(b, d);
  const at = partOf(d);
  const tabs = d.sections.length ? `<div class="chip-row">${[{ name: '', hp: v.hp, maxHp: v.maxHp }, ...d.sections].map((s) => `<button class="chip ${s.name === (at?.name || '') ? 'primary' : ''}" data-act="swpPart" data-id="${esc(s.name)}">${esc(s.name || F.formOf(b).main.name)} ${s.hp}/${s.maxHp}</button>`).join('')}</div>` : '';
  const help = at ? (at.off ? 'Only effects that revive someone or restore body parts bring this section back.' : at.out ? "If its Death Check fails, the section is disabled. You don't die from it." : '')
    : v.out && !v.dead ? (v.hp <= 0 ? 'Roll on falling to 0 or below, each time HP drops further, and every 10 minutes. After an hour you wake with 1 HP.' : 'Healing alone does not wake someone. Use a spell, a potion or First Aid, then tap Wake up.') : '';
  if (v.dead && !tabs && !fatigueLine(c)) return '';
  return `<section class="card swp-vitals"><h3>Today</h3>${tabs}
    ${help ? `<p class="muted small">${help}</p>` : ''}
    ${at ? '' : `${fatigueLine(c)}
    ${v.dead ? '' : `<div class="chip-row">${canUse(c) ? btn('swuItems', '🧪 Use an item') : ''}${btn('swpRest', '😴 Rest')}</div>
    ${b.now?.plus ? `<div class="row spread"><span class="small">Maximum HP +${b.now.plus} for 1 minute</span>${btn('swuPlus', 'It ended')}</div>` : ''}
    ${fateLine(c)}`}`}
  </section>`;
}

/** The section picked above, or null for the Main Section. */
const partOf = (d) => d.sections.find((s) => s.name === ui.swpPart) || null;
const picked = () => partOf(B.derive(SW.pc().build));

/** The number pad behind HP and MP. A real keyboard works too. */
function openPad(kind) {
  const c = SW.pc();
  const d = B.derive(c.build);
  const at = partOf(d);
  const v = at || P.vitals(c.build, d);
  if (v.dead || at?.off) { toast(v.dead ? `${c.name} is dead. Bring them back first.` : `The ${at.name} is disabled. Restore it first.`); return; }
  const hp = kind === 'hp';
  const convert = hp && !at && B.raceOf(c.build)?.convert;
  const acts = hp ? [['swpHit', 'Physical hit'], ['swpHitM', 'Magic hit'], ['swpHeal', 'Heal'], ['swpSet', 'Set HP']] : [['swpSpend', 'Spend'], ['swpGain', 'Regain'], ['swpSet', 'Set MP']];
  const el = sheet(`${c.name}${at ? `, ${at.name}` : ''}: ${hp ? `HP ${v.hp} / ${v.maxHp}` : `MP ${v.mp} / ${v.maxMp}`}`, `
    <input class="pad-n" type="text" inputmode="none" maxlength="4" autocomplete="off" aria-label="Amount" placeholder="0">
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-n="${n}">${n}</button>`).join('')}<button data-n="c" aria-label="Clear">C</button><button data-n="0">0</button><button data-n="b" aria-label="Delete the last digit">⌫</button></div>
    <div class="row pad-acts">${acts.map(([act, label]) => `<button class="primary grow" data-pad="${act}">${label}</button>`).join('')}</div>
    ${convert ? `<button class="wide" data-pad="swpConvert">${esc(convert)}</button>` : ''}
    ${hp ? `<p class="muted small">A physical hit subtracts ${at ? "this section's " : ''}Defense (${at ? at.def : d.stats.def.value}) for you.</p>` : ''}`);
  const box = el.querySelector('.pad-n');
  box.focus();
  box.addEventListener('input', () => { box.value = box.value.replace(/\D/g, ''); });
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-n], [data-pad]');
    if (!t) return;
    const { n, pad } = t.dataset;
    if (n) { box.value = n === 'c' ? '' : n === 'b' ? box.value.slice(0, -1) : (box.value + n).slice(0, 4); return; }
    if (pad === 'swpSet') { if (setPool(kind, box.value)) closeSheet(); return; }
    if (!(num(box.value) > 0)) { toast('Type an amount first'); return; }
    ui.drafts.swpAmt = box.value;
    closeSheet();
    actions[pad]();
  });
}

/** HP or MP is exactly this now, whatever it was. Returns false when it can't be. */
function setPool(kind, text) {
  const c = SW.pc(); const b = c.build; const d = B.derive(b); const at = partOf(d);
  const v = at || P.vitals(b, d); const most = kind === 'hp' ? v.maxHp : v.maxMp; const n = num(text, NaN);
  const no = Number.isNaN(n) ? 'Type what it should be first' : n > most ? `The maximum is ${most}. Change it on Profile` : '';
  if (no) { toast(no); return false; }
  if (at) F.setPart(b, at.name, kind, most - n); else { P.now(b)[kind === 'hp' ? 'hurt' : 'spent'] = most - n; if (kind === 'hp' && n <= 0) b.now.out = true; }
  addLog('track', `${c.name}${at ? `, ${at.name}` : ''}: ${kind.toUpperCase()} set to ${n}/${most}`);
  done(c);
  return true;
}

/** The amount from the number pad. */
function amount() {
  const n = num(ui.drafts.swpAmt, NaN);
  if (!(n > 0)) { toast('Type an amount first'); return 0; }
  ui.drafts.swpAmt = '';
  return n;
}

function hit(physical) {
  const n = amount();
  if (!n) return;
  const c = SW.pc();
  const at = picked();
  if (at) {
    const r = F.hitPart(c.build, B.derive(c.build), at.name, n, physical);
    addLog('track', `${c.name}, ${at.name}: ${r.dealt} damage, HP ${r.hp}/${r.maxHp}`, r.hp <= 0 && !at.out ? 'Falls unconscious' : '');
    toast(r.hp <= 0 ? `${r.dealt} damage. Make a Death Check for the ${at.name}.` : `${r.dealt} damage`);
    done(c);
    return;
  }
  const was = P.vitals(c.build);
  const r = P.harm(c.build, n, { physical });
  addLog('track', `${c.name}: ${r.dealt} damage, HP ${r.hp}/${r.maxHp}`, r.hp <= 0 && !was.out ? 'Falls unconscious' : '');
  toast(r.hp <= 0 ? `${r.dealt} damage. Make a Death Check.` : `${r.dealt} damage`);
  done(c);
}

function openRest() {
  const c = SW.pc(); const b = c.build;
  const v = P.vitals(b);
  const gain = (hours) => { const r = P.restored(b, hours); return `+${r.hp} HP${v.mp == null ? '' : `, +${r.mp} MP`}`; };
  const left = 6 - v.slept;
  const el = sheet('Rest', `
    ${P.canSleep(b) ? `<p class="muted small">You need food and a sheltered place with bedding. ${left > 0 ? `${left} hours of sleep can still restore something today.` : 'You have slept enough for today.'}</p>
      ${[3, 6].map((h) => `<button class="wide" data-sleep="${h}" ${left >= h ? '' : 'disabled'}>Sleep ${h} hours <span class="muted small">${gain(h)}</span></button>`).join('')}`
    : `<p class="muted small">${esc(B.raceById(b.race).name)} do not need sleep, and recover on their own instead.</p>`}
    ${restTicks(v.slept)}
    ${P.extraRests(b).map((r) => `<button class="wide" data-extra="${esc(r.name)}" ${v.extra.includes(r.name) ? 'disabled' : ''}>${esc(r.name)} <span class="muted small">${v.extra.includes(r.name) ? 'done today' : gain(r.hours)}</span></button>`).join('')}
    <button class="wide" data-day>☀️ Start a new day <span class="muted small">(sleep and once-a-day recovery count again)</span></button>
    <button class="wide" data-full>Set HP and MP to full</button>`);
  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled || t.hasAttribute('data-close')) return;
    let got = null; let what = ''; const mates = ticked(el);
    if (t.dataset.sleep) { got = P.sleep(b, +t.dataset.sleep); Along.sleepAll(+t.dataset.sleep, mates).forEach((x) => addLog('track', x)); what = `slept ${t.dataset.sleep} hours`; }
    else if (t.dataset.extra) { got = P.extraRest(b, t.dataset.extra); what = t.dataset.extra; }
    else if (t.hasAttribute('data-day')) { P.newDay(b); Along.along().forEach(Along.newDay); toast('A new day'); }
    else if (t.hasAttribute('data-full')) { P.fullRecovery(b); mates.forEach((n) => Along.setMp(n, Infinity)); what = 'back to full HP and MP'; }
    if (what) { const x = P.vitals(b); addLog('track', `${c.name}: ${what}, HP ${x.hp}/${x.maxHp}${x.mp == null ? '' : `, MP ${x.mp}/${x.maxMp}`}`); }
    if (got) toast(`Up to +${got.hp} HP${v.mp == null ? '' : `, +${got.mp} MP`}`);
    closeSheet(); done(c);
    if (t.hasAttribute('data-day') && due(b)) openFairies(c);
  });
}

// ---------- after a session ----------
/** What the character can still do with what they earned. */
/** Automatic failures count for XP at the end of the session. */
export const failsRow = (c) => `<div class="counter"><span class="cname">Automatic failures <span class="muted small">${SW.XP_PER_FAIL} XP each</span></span>
      <button class="round" data-act="fail" data-d="-1" aria-label="One fewer">−</button><span class="cval">${c.fails}</span><button class="round" data-act="fail" data-d="1" aria-label="One more">＋</button></div>
    ${c.fails ? `<div class="row spread"><span>XP from failures: <b>${c.fails * SW.XP_PER_FAIL}</b></span><button class="chip" data-act="resetFails">Reset</button></div>` : ''}`;
export function progress(c) {
  const b = c.build;
  const m = B.money(b);
  const x = B.xp(b);
  const grow = B.growthsAllowed(b) - b.growth.reduce((n, y) => n + y, 0);
  const shards = B.earned(b, 'shards');
  const r = P.rank(b);
  const scars = P.soulscars(b);
  const row = (text, step, label) => `<div class="row spread"><span>${text}</span>${step ? `<button class="chip primary" data-act="swbEdit" data-id="${step}">${label}</button>` : ''}</div>`;
  return `<section class="card"><div class="row spread"><h3>Growth and rewards</h3>${handChip('own')}</div>
    ${row(`XP to spend: <b>${N(x.left)}</b>`, 'classes', 'Level up')}
    ${grow > 0 ? row(`Ability growth${grow > 1 ? 's' : ''} to roll: <b>${grow}</b>`, 'scores', '🎲 Grow') : ''}
    ${B.derive(b).slots.some((s) => !s.feat) ? row('A combat feat to choose', 'feats', 'Choose') : ''}
    ${row(`Money: <b>${G(m.left)}</b>`, 'gear', 'Shop')}
    ${m.rep || shards || r.name !== 'None' ? `<p class="small">Reputation: <b>${m.repLeft}</b>${shards ? ` · Sword Shards: <b>${shards}</b>` : ''}${r.known ? ` · Rank: <b>${esc(r.name)}</b>` : ''}</p>` : ''}
    ${r.next && m.repLeft >= r.next.cost ? `<button class="wide" data-act="swpRank">Rise to ${esc(r.next.name)} <span class="muted small">(${r.next.cost} reputation)</span></button>` : ''}
    ${scars ? `<p class="small ${P.isLost(b) ? 'warn' : ''}">Soulscars: <b>${scars}</b>${b.scars?.length ? ` · ${esc(b.scars.map((s) => s.text).join(', '))}` : ''}${P.isLost(b) ? '. With 5 or more, the character becomes a Revenant and is lost.' : ''}</p>` : ''}
    ${failsRow(c)}
    ${planLine(b)}
    <div class="row"><button class="grow primary" data-act="swpSession">End of session</button><button class="grow" data-act="swpOther">＋ Gain or pay</button></div>
    ${extras()?.days && on('treasury') ? '<button class="wide" data-act="swxDay">🎲 Between adventures</button>' : ''}
    ${work()?.income ? '<button class="wide" data-act="swxJob">💼 Work between sessions</button>' : ''}
    ${b.ledger?.length ? `<details class="help"><summary>History (${b.ledger.length})</summary>${[...b.ledger].reverse().map((l) => `<div class="row spread"><span class="small">${new Date(l.ts).toLocaleDateString()} <b>${esc(l.what)}</b><br><span class="muted">${esc(lineText(l))}</span></span><button class="icon-btn" data-act="swpUnpost" data-id="${l.id}" aria-label="Remove ${esc(l.what)}">✕</button></div>`).join('')}</details>` : ''}
  </section>`;
}
const lineText = (l) => [l.xp && `${signed(l.xp)} XP`, l.g && `${l.g > 0 ? '+' : '−'}${G(Math.abs(l.g))}`, l.rep && `${signed(l.rep)} reputation`,
  l.shards && `${signed(l.shards)} Sword Shards`, l.growths && `${l.growths} growth`,
  l.workXp && `${signed(l.workXp)} Work XP`].filter(Boolean).join(', ') || 'nothing';

const field = (id, label, value = '', type = 'number') => `<label>${label}<input type="${type}" ${type === 'number' ? 'inputmode="numeric" placeholder="0"' : ''} id="swp-${id}" value="${esc(value)}"></label>`;

/**
 * The rewards of one character for a session, used by End of session and by
 * Wrap up. `from` fills in what the app already knows, for example from a quest.
 * { html, start(el), read(), apply() }. apply() returns what was added in
 * words, or '' when something doesn't fit.
 */
export function rewardForm(c, from = {}) {
  const kept = P.shardPile();
  const since = currentSession()[0]?.ts || 0;
  const turned = (c.build.ledger || []).filter((l) => l.pile && l.ts >= since).reduce((n, l) => n + (l.rep || 0), 0);
  const many = B.builtPcs().length > 1;
  const won = c.won || { levels: 0, shards: 0 }; // from the fight screen (swfight.js)
  const goal = (id, label) => `<option value="${id}" ${from.goal === id ? 'selected' : ''}>${label}</option>`;
  const html = `<div class="reward-form">
    ${field('what', 'Name', from.what || `Session ${(c.build.ledger || []).filter((l) => l.session).length + 1}`, 'text')}
    <label>Goal of the session<select id="swp-goal">${goal('met', 'Reached (1,000 XP)')}${goal('missed', 'Not reached (500 XP)')}${goal('none', 'No goal XP')}</select></label>
    <div class="sw-fields">${field('levels', 'Defeated monsters: levels added up', (from.levels || 0) + won.levels || '')}${field('xp', 'Other XP', from.xp || '')}${field('g', 'Money earned (G)', from.g || '')}${field('rep', 'Other reputation', from.rep || '')}</div>
    ${won.levels ? `<p class="muted small">${won.levels} of the levels come from your fights since the last session.</p>` : ''}
    <h4>Sword Shards</h4>
    <div class="sw-fields">${field('shards', 'Found', (from.shards || 0) + won.shards || '')}${field('sell', `Sell for ${P.SHARD_PRICE}G each`)}${field('donate', 'Donate for 1d reputation each')}</div>
    ${turned ? `<p class="small">✓ ${esc(c.name)} already has the <b>+${turned} reputation</b> for the Sword Shards donated this session.</p>` : ''}
    <p class="muted small">${many ? 'Donated shards are rolled once, and every character gets that same reputation. ' : ''}${kept.length ? `Kept from before: ${many ? kept.map((x) => `${esc(x.c.name)} ${x.n}`).join(', ') : kept[0].n}. ${many ? 'You can donate all of those from here. ' : ''}` : ''}Shards you don't hand in are kept.</p>
    <label class="toggle"><input type="checkbox" id="swp-growth" ${from.growth === false ? '' : 'checked'}> One ability growth</label>
    ${mateTicks(from.what)}
    <p><b id="swp-sum"></b></p></div>`;
  let el = null;
  const v = (id) => el.querySelector(`#swp-${id}`).value;
  const read = () => ({ ...Object.fromEntries(['what', 'goal', 'levels', 'xp', 'g', 'rep', 'shards', 'sell', 'donate'].map((k) => [k, v(k)])), growth: el.querySelector('#swp-growth').checked });
  const sum = () => {
    const o = read();
    const total = P.GOAL_XP[o.goal] + Math.max(0, num(o.levels)) * P.XP_PER_MONSTER_LEVEL + (c.fails || 0) * SW.XP_PER_FAIL + num(o.xp);
    el.querySelector('#swp-sum').textContent = `Total: ${N(total)} XP${c.fails ? ` (with ${c.fails * SW.XP_PER_FAIL} from ${c.fails} automatic failure${c.fails > 1 ? 's' : ''})` : ''}`;
  };
  const start = (box) => { el = box.querySelector('.reward-form'); sum(); el.addEventListener('input', sum); };
  const apply = () => {
    let r; const o = read(); const mates = ticked(el);
    try { r = P.endSession(c, o); } catch (e) { toast(e.message); return ''; }
    const t = r.turned;
    const gave = t ? `+${t.rep} reputation${t.all.length > 1 ? ' for everyone' : ''}` : '';
    addLog('track', `${c.name}: ${r.line.what} done, ${lineText(r.line)}`, t ? `${t.dice.length} Sword Shard${t.dice.length === 1 ? '' : 's'} donated: ${t.dice.join(' + ')}${t.dice.length > 1 ? ` = ${t.rep}` : ''} reputation${t.all.length > 1 ? ` each for ${t.all.map((x) => x.name).join(', ')}` : ''}` : '');
    toast(t ? `Sword Shards: ${gave}` : `${N(r.line.xp || 0)} XP added`);
    // Their own automatic failures, kept shards and growth stay with the character. Reputation is always the same for a Fellow (p. 198).
    payMates(mates, { what: r.line.what, xp: P.GOAL_XP[o.goal] + Math.max(0, num(o.levels)) * P.XP_PER_MONSTER_LEVEL + num(o.xp), g: num(o.g), rep: num(o.rep) + (t?.rep || 0) });
    done(c);
    return [lineText(r.line), t && `${gave} from Sword Shards`].filter(Boolean).join(', ');
  };
  return { html, start, read, apply };
}

/** One character on their own, from the sheet, a quest or a job. */
export function openSession(from = {}) {
  const c = SW.pc();
  const form = rewardForm(c, from);
  const el = sheet('End of session', `${form.html}<button class="primary wide" data-ok>Add to ${esc(c.name)}</button>`);
  form.start(el);
  el.querySelector('[data-ok]').addEventListener('click', () => {
    if (!form.apply()) return;
    closeSheet();
    from.done?.(c);
    emit();
  });
}

function openOther() {
  const c = SW.pc();
  const el = sheet('Gain or pay', `<p class="muted small">For anything outside a session: a reward, an inn, a gift, reputation spent. Use a minus sign to pay.</p>
    ${field('what', 'What for', '', 'text')}
    <div class="sw-fields">${field('g', 'Money (G)')}${field('xp', 'XP')}${field('rep', 'Reputation')}${field('shards', 'Sword Shards')}${field('growths', 'Ability growths')}</div>
    <button class="primary wide" data-ok>Save</button>`);
  // Phone number pads often have no minus key, so these take text.
  el.querySelectorAll('input[type=number]').forEach((x) => { x.type = 'text'; x.inputMode = 'text'; });
  const v = (id) => el.querySelector(`#swp-${id}`).value;
  el.querySelector('[data-ok]').addEventListener('click', () => {
    const o = Object.fromEntries(['g', 'xp', 'rep', 'shards', 'growths'].map((k) => [k, num(v(k))]));
    if (!Object.values(o).some(Boolean)) { toast('Type at least one number'); return; }
    const line = P.post(c.build, { what: v('what').trim() || 'Other', ...o });
    addLog('track', `${c.name}: ${line.what}, ${lineText(line)}`);
    closeSheet(); done(c);
  });
}

/** Remove an item: used up, sold or bought by mistake. */
export function openPart(g) {
  const c = SW.pc();
  const item = B.itemOf(g);
  const price = B.unitPrice(g);
  const worth = B.saleValue(g);
  const many = (g.qty || 1) > 1;
  const el = sheet(item.name, `${many ? field('qty', `How many of ${g.qty}`, 1) : ''}
    <button class="wide" data-how="used">Used up or lost <span class="muted small">(no money back)</span></button>
    <button class="wide" data-how="sold" ${A.stuck(c.build, g) && !c.build.free ? 'disabled' : ''}>${item.sell ? 'Sell' : A.saleFactor(g) < 1 ? 'Sell for a quarter' : 'Sell for half'} <span class="muted small">(${G(Math.floor(worth / 2))}${many ? ' each' : ''})</span></button>
    ${A.stuck(c.build, g) ? '<p class="warn small">It brought Abyss Corruption, so it can\'t be sold until all of that is removed.</p>' : ''}${lossNote(c.build, g)}
    <button class="wide" data-how="undo" ${g.found ? 'hidden' : ''}>Undo the purchase <span class="muted small">(${G(price)}${many ? ' each' : ''} back)</span></button>`);
  el.addEventListener('click', (e) => {
    const how = e.target.closest('[data-how]')?.dataset.how;
    if (!how) return;
    P.part(c.build, g, Math.max(1, num(el.querySelector('#swp-qty')?.value, 1)), how);
    closeSheet(); done(c);
  });
}

// ---------- taps ----------
export const actions = {
  swpPad: (el) => openPad(el.dataset.id),
  swpHit: () => hit(true),
  swpHitM: () => hit(false),
  swpPart: (el) => { ui.swpPart = el.dataset.id; emit(); },
  swpHeal: () => { const n = amount(); if (!n) return; const c = SW.pc(); const at = picked(); if (at) { F.healPart(c.build, at.name, n); addLog('track', `${c.name}, ${at.name}: healed ${n}`); done(c); return; } const v = P.heal(c.build, n); addLog('track', `${c.name}: healed ${n}, HP ${v.hp}/${v.maxHp}`); done(c); },
  swpSpend: () => {
    const n = amount();
    if (!n) return;
    const c = SW.pc();
    const at = picked();
    if (!(at ? F.spendPart(c.build, B.derive(c.build), at.name, n) : P.spendMp(c.build, n))) toast('Not enough MP');
    done(c);
  },
  swpGain: () => { const n = amount(); if (!n) return; const c = SW.pc(); const at = picked(); if (at) F.gainPart(c.build, at.name, n); else P.gainMp(c.build, n); done(c); },
  swpConvert: () => { const n = amount(); if (!n) return; const c = SW.pc(); const got = P.convert(c.build, n); toast(got ? `${got} HP became ${got} MP` : P.conversionsLeft(c.build) <= 0 ? 'Already used today. Rest has a new day button.' : 'That would not leave any HP, or MP is full'); done(c); },
  swpRest: () => openRest(),
  swpFate: (el) => { const c = SW.pc(); Fate.setUsed(c, el.checked); done(c); },
  swpWake: () => { const c = SW.pc(); const at = picked(); if (at) F.wakePart(c.build, B.derive(c.build), at.name); else P.wake(c.build); done(c); },
  swpDeath: () => {
    const c = SW.pc();
    const grace = takeGrace(c);
    const at = picked();
    const r = at ? F.deathPart(c, at.name, grace) : P.deathCheck(c, grace);
    endGrace(c, grace, r);
    showCheck(`${c.name}${at ? `, ${at.name}` : ''}: Death Check`, r, { sv: r.sv, mod: grace, target: r.target, kind: 'check' }, null, grace, true);
    done(c);
  },
  swpAlive: () => { const c = SW.pc(); c.build.now.dead = false; done(c); },
  swpRevive: async () => {
    const c = SW.pc();
    const days = await askText('Days since death', '0');
    if (days == null) return;
    const s = P.revive(c.build, num(days));
    addLog('track', `${c.name} is brought back`, s ? `Soulscar roll ${s.total}: +${s.add}, ${s.text}` : '');
    if (await askConfirm(`${s ? `Soulscar roll ${s.total}: +${s.add}. ${s.text}. ` : ''}Pay ${G(P.REVIVE_COST)} for the ritual?`, 'Pay')) P.post(c.build, { what: 'Resurrection ritual', g: -P.REVIVE_COST });
    done(c);
  },
  swpSession: () => openSession(),
  swpOther: () => openOther(),
  swpRank: () => { const c = SW.pc(); const l = P.buyRank(c.build); if (l) { addLog('track', `${c.name}: ${l.what}`); done(c); } },
  swpUnpost: async (el) => {
    const c = SW.pc();
    const l = c.build.ledger.find((x) => x.id === el.dataset.id);
    if (P.unpostBlock(l)) { toast(P.unpostBlock(l)); return; }
    if (!(await askConfirm(`Remove "${l.what}" (${lineText(l)})? Its rewards go too.${l.pile && B.builtPcs().length > 1 ? ' That goes for every character, and the shards come back.' : ''}`, 'Remove'))) return;
    P.unpost(c.build, l.id);
    done(c);
  },
};
