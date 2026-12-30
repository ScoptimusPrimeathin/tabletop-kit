// =============================================================
// views/swuse.js — using items from the sheet (v0.8.42)
// -------------------------------------------------------------
// The list of what can be used, one item with its choices, the result,
// and paying for a spell with a Mako Stone. Rules: ../swuse.js. In a
// fight the same items are on the "Item" tab (./swfight.js).
// =============================================================

import { state, save, emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, richText, sheet, closeSheet, toast } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as P from '../swplay.js';
import * as U from '../swuse.js';
import * as I from '../swbag.js';
import * as Fate from '../swfate.js';
import { rollDie } from '../rng.js';
import { askFate, fateButton } from './swfate.js';
import * as A from '../swalong.js';

const { signed } = SW;
const done = (...cs) => { cs.filter((c) => c.build).forEach((c) => B.touch(c)); save('swPlay'); emit(); };
const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const mpHp = (c) => { if (c.fellow) return { MP: `MP ${A.mp(c)}/${c.fellow.mp}` }; const v = P.vitals(c.build); return { HP: `HP ${v.hp}/${v.maxHp}`, MP: v.mp == null ? 'no MP' : `MP ${v.mp}/${v.maxMp}` }; };
const chip = (data, label, on = false) => `<button class="chip ${on ? 'primary' : ''}" ${data} aria-pressed="${on}">${label}</button>`;
const count = (key, label, n, max = Infinity, min = -Infinity) => `<span class="sf-step"><span class="muted small">${label}</span><button class="round" data-n="${key}" data-d="-1" aria-label="${label} less" ${n <= min ? 'disabled' : ''}>−</button><b class="sf-n">${n}</b><button class="round" data-n="${key}" data-d="1" aria-label="${label} more" ${n >= max ? 'disabled' : ''}>＋</button></span>`;

/** Is there anything to use? For the button next to HP and MP. */
export const canUse = (c) => U.usable(U.atHand(c.build)).length > 0;
/** The button on an item in the gear, or nothing. */
export const useChip = (g) => { const use = U.useOf(g); return use ? `<button class="chip primary" data-act="swuUse" data-id="${g.uid}">${use.stone ? '🔮 Use its points' : '🧪 Use'}</button> ` : ''; };
/** What the gear list says about a stone. */
export const stoneNote = (g) => { const s = U.stones({ gear: [g] }).length && U.stoneOf(g); return s ? (s.left == null ? 'points not set' : `${s.left === s.full ? s.full : `${s.left} of ${s.full}`} points`) : ''; };

export function openItems() {
  const c = SW.pc();
  const row = ({ g, use }) => `<button class="mon-row" data-uid="${g.uid}"><span class="grow"><b>${esc(use.stone ? U.stoneName(g) : use.item.name)}</b>${g.qty > 1 ? ` ×${g.qty}` : ''}<br><span class="muted small">${esc(U.words(use, c))}</span></span></button>`;
  const all = U.usable(U.atHand(c.build));
  const [own, shared] = [all.filter((x) => !I.inBag(x.g)), all.filter((x) => I.inBag(x.g))];
  const el = sheet('Use an item', `${own.map(row).join('')}${shared.length ? `<h3>In the party bag</h3>${shared.map(row).join('')}` : ''}${all.length ? '' : '<p class="muted">Nothing to use. Potions and herbs are in the shop, under Items.</p>'}`);
  el.addEventListener('click', (e) => { const id = e.target.closest('[data-uid]')?.dataset.uid; if (id) openUse(c, U.findAt(c.build, id)); });
}

// ---------- one item ----------
const has = (c, id) => U.atHand(c.build).gear.find((g) => g.id === id);
/** c: whose it is. For something in the party bag: who takes it, unless you pick someone else. */
export function openUse(c, g) {
  const use = U.useOf(g);
  if (!use) return;
  if (use.stone) { openStone(c, g); return; }
  const pcs = [c, ...SW.party().filter((x) => x !== c && x.build?.done)];
  // Fellows can't be hurt, so only MP does something for them. The characters hand it over (Core I p. 203).
  const takers = [...pcs, ...(use.what === 'MP' ? A.along().filter((n) => n.fellow.mp && !A.inFight(n)) : [])];
  // Potions: whoever helps someone drink adds their own bonus, so the better one of the two.
  const best = (on) => (!on.fellow && use.by && !use.user && U.skill(on, use.by).n > U.skill(c, use.by).n ? on : c);
  // Out of the bag, whoever helps is the one who uses it, so start with who is best at that.
  const shared = I.inBag(g);
  const first = shared && use.by ? pcs.reduce((a, x) => (U.skill(x, use.by).n > U.skill(a, use.by).n ? x : a), c) : c;
  const s = { on: c, by: first, more: 0, tools: false, pipe: !!(use.take === 'herb' && has(first, 'magic-pipe')), crit: false };
  const el = sheet(use.item.name, '<div data-body></div>');
  const body = el.querySelector('[data-body]');
  const draw = () => {
    const k = U.skill(s.by, use.by);
    const herb = use.take === 'herb' && use.power != null;
    body.innerHTML = `<p>${esc(U.words(use, s.by))}</p>
      ${use.item.detail ? `<details class="help"><summary>The full text</summary><p class="small">${richText(use.item.detail)}</p></details>` : ''}
      ${takers.length > 1 ? `<div class="small">For whom?</div><div class="chip-row">${takers.map((x, i) => chip(`data-on="${i}"`, `${esc(x.name)} <span class="muted small">${use.what ? mpHp(x)[use.what] : ''}</span>`, s.on === x)).join('')}</div>` : use.what ? `<p class="small">${esc(c.name)}: <b>${mpHp(c)[use.what]}</b></p>` : ''}
      ${use.by && pcs.length > 1 && (!use.user || shared) ? `<div class="small">${use.take === 'herb' ? 'Who prepares it?' : use.user ? 'Who uses it?' : 'Who helps with it?'}</div><div class="chip-row">${pcs.map((x, i) => chip(`data-by="${i}"`, `${esc(x.name)} <span class="muted small">${signed(U.skill(x, use.by).n)}</span>`, s.by === x)).join('')}</div>` : ''}
      ${use.by ? `<p class="muted small">${k.n ? `${signed(k.n)} ${esc(k.name)}` : `${esc(s.by.name)} isn't a Ranger, so nothing is added`}${use.take === 'herb' ? '. Takes 10 minutes.' : '.'}</p>` : ''}
      ${herb && has(s.by, 'apothecarys-tools') ? `<label class="toggle"><input type="checkbox" data-opt="tools" ${s.tools ? 'checked' : ''}> Apothecary's Tools: 1d+4 instead of 2d</label>` : ''}
      ${herb && s.on === s.by && has(s.by, 'magic-pipe') ? `<label class="toggle"><input type="checkbox" data-opt="pipe" ${s.pipe ? 'checked' : ''}> Magic Pipe: +1</label>` : ''}
      ${herb && has(s.by, 'chloroxygen') ? `<label class="toggle"><input type="checkbox" data-opt="crit" ${s.crit ? 'checked' : ''}> Use up a ChlorOxygen: roll again from 10</label>` : ''}
      ${immune(s.on, use) ? `<p class="warn small">Potions and herbs don't affect ${esc(s.on.name)}.</p>` : ''}
      ${use.scars && s.on.build && !P.soulscars(s.on.build) ? `<p class="warn small">${esc(use.item.note)}</p>` : ''}
      ${use.what ? `<div class="sf-steps-row">${count('more', 'Bonus', s.more)}</div>` : ''}
      <button class="primary wide" data-go>${use.power != null ? '🎲' : '🧪'} Use ${esc(use.item.name)}</button>`;
  };
  draw();
  el.addEventListener('change', (e) => { const k = e.target.dataset.opt; if (k) s[k] = e.target.checked; });
  el.addEventListener('click', (e) => {
    const d = e.target.closest('button')?.dataset;
    if (!d) return;
    if (d.on) { s.on = takers[+d.on]; s.by = use.take === 'herb' || shared ? s.by : best(s.on); draw(); }
    if (d.by) { s.by = pcs[+d.by]; draw(); }
    if (d.n) { s.more += +d.d; draw(); }
    if (d.go !== undefined) {
      const pipe = s.pipe && s.on === s.by && !!has(s.by, 'magic-pipe');
      const o = { ...s, pipe, tools: s.tools && !!has(s.by, 'apothecarys-tools'), crit: s.crit && !!has(s.by, 'chloroxygen') };
      try { useIt(!shared ? c : use.by ? s.by : s.on.fellow ? c : s.on, g, use, o); } catch (x) { toast(x.message); }
    }
  });
}

/** Potions and herbs do nothing for some races. */
const immune = (x, use) => (x.fellow ? !!A.raceOf(x) && U.immune({ race: A.raceOf(x).id }, use) : U.immune(x.build, use));
const unlog = (entry) => { state.log = state.log.filter((e) => e !== entry); save('log'); };
/** Do it, and show the result with Undo. dice: kept from before, when Change Fate turned one of them over. */
function useIt(c, g, use, o, dice = [], fate = null) {
  const people = [...new Set([c, o.on, o.by])];
  const was = people.map((x) => (x.fellow ? { x, mp: A.mp(x) } : { x, now: structuredClone(x.build.now || null), fails: x.fails }));
  const rolls = [];
  const roll = (i) => (rolls[i] = dice[i] || [rollDie(6), rollDie(6)]);
  // Worked out first: a missing Power row stops it before anything is gone.
  const got = use.what ? U.recover(use, { ...o, roll, turned: (i) => (fate && i === fate.i ? fate.bonus : 0) }) : null;
  const recs = [[c, U.take(c.build, g)]];
  if (o.crit) recs.push([o.by, U.take(o.by.build, has(o.by, 'chloroxygen'))]);
  if (fate) Fate.setUsed(c);
  const said = []; const sums = [];
  const { on } = o;
  if (use.max) P.raise(on.build, use.max);
  if (got) {
    const none = got.roll?.fumble;
    if (none) SW.changeFails(c, 1);
    if (use.what === 'HP') P.heal(on.build, got.n); else if (on.fellow) A.setMp(on, A.mp(on) + got.n); else P.gainMp(on.build, got.n);
    said.push(`${none ? `double 1s, no ${use.what} back` : `+${got.n} ${use.what}`}, ${mpHp(on)[use.what]}`);
    if (fate) sums.push(`Change Fate: [${fate.from.join(', ')}] turned over`);
    if (got.roll) sums.push(...got.roll.rolls.map((x) => `[${x.dice.join(', ')}] = ${x.sum}${x.turned ? ` (+${x.turned} Change Fate)` : ''} on Power ${use.power} gives ${x.value}${x.crit ? ', roll again' : ''}`));
    if (none) sums.push(`+${SW.XP_PER_FAIL} XP for the double 1s`);
    else sums.push(`${got.roll ? got.roll.table : 0}${got.parts.filter(([, n]) => n).map(([l, n]) => `, ${signed(n)} ${l}`).join('')} = ${got.n}`);
  }
  if (use.wake) { P.wake(on.build); said.push(`awake, ${mpHp(on).HP}`); }
  if (use.words && !use.wake) said.push(use.words);
  if (!said.length) said.push(use.item.note || 'used');
  const log = addLog('track', `${c.name} uses ${use.item.name}${on === c ? '' : ` on ${on.name}`}: ${said.join('. ')}`, sums.join('\n'));
  done(...people);

  const back = () => {
    for (const [x, rec] of recs.reverse()) U.putBack(x.build, rec);
    for (const y of was) { if (y.x.fellow) A.setMp(y.x, y.mp); else if (y.now) y.x.build.now = y.now; else delete y.x.build.now; if (!y.x.fellow) y.x.fails = y.fails; }
    unlog(log);
    done(...people);
  };
  // The user rolls, so it is their fate to turn. The last roll is the one that can still be turned.
  const i = rolls.length - 1;
  let turn = null;
  const v = on.fellow ? { mp: A.mp(on), maxMp: on.fellow.mp } : P.vitals(on.build);
  const full = use.what === 'HP' ? v.hp >= v.maxHp : v.mp == null || v.mp >= v.maxMp;
  if (got?.roll && !full && !fate && !o.tools && Fate.ready(c)) {
    const to = Fate.flip(rolls[i]); const bonus = Fate.bonus(c);
    const y = SW.damage({ ...got.args, roll: (n) => (n === i ? to : rolls[n]), turned: (n) => (n === i ? bonus : 0), most: i + 1 });
    if (!y.fumble && y.total > got.n) turn = { i, from: rolls[i], to, bonus, name: c.name, what: use.item.name, was: said[0].split(',')[0], then: `+${y.total} ${use.what}${y.rolls[i].crit ? ', then roll again on top' : ''}` };
  }
  const left = U.findAt(c.build, g.uid);
  const el = sheet(use.item.name, `<p class="swu-big">${esc(on.name)}: <b>${esc(said[0])}</b></p>${said.slice(1).map((x) => `<p>${esc(x)}</p>`).join('')}
    ${sums.length ? `<details class="help"><summary>How that adds up</summary>${sums.map((x) => `<p class="small">${esc(x)}</p>`).join('')}</details>` : ''}
    <div data-fate-row>${fateButton(turn ? 1 : 0, '')}</div>
    <div class="row spread"><button data-undo>↶ Undo</button>${left ? `<button data-more>Another one (${left.qty || 1} left)</button>` : ''}<button class="primary" data-close>Done</button></div>`);
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-undo]')) { back(); closeSheet(); toast('Undone. The item is back'); }
    if (e.target.closest('[data-more]')) openUse(c, left);
    if (e.target.closest('[data-fate-row] button')) askFate([turn], () => { back(); useIt(c, U.findAt(c.build, g.uid), use, o, rolls.map((d, n) => (n === i ? turn.to : d)), turn); });
  });
}

// ---------- Mako Stones ----------
/** Ask how many points are in a stone, when its name only gives a range. Resolves to true once it is set. */
export function askPoints(c, g) {
  return new Promise((resolve) => {
    const s = U.stoneOf(g);
    const paid = B.unitPrice(g);
    const el = sheet('How many points are in it?', `<div class="chip-row">${Array.from({ length: s.to - s.from + 1 }, (_, i) => `<button class="chip" data-pts="${s.from + i}">${s.from + i}</button>`).join('')}</div>
      ${s.each && !g.found ? `<label class="toggle"><input type="checkbox" data-charge checked> Set its price to match: ${G(s.each)} for each point</label><p class="muted small">Your gear has it for ${G(paid)} now.</p>` : ''}`);
    let ok = false;
    el.addEventListener('click', (e) => {
      const n = e.target.closest('[data-pts]')?.dataset.pts;
      if (!n) return;
      ok = true;
      U.setPoints(g, +n, el.querySelector('[data-charge]')?.checked ?? false);
      closeSheet(); done(c); resolve(true);
    });
    const wrap = el.parentElement;
    new MutationObserver((_, obs) => { if (!document.body.contains(wrap)) { obs.disconnect(); if (!ok) resolve(false); } }).observe(document.body, { childList: true });
  });
}

async function openStone(c, g) {
  if (U.stoneOf(g).full == null && !await askPoints(c, g)) return;
  const s = U.stoneOf(g);
  let n = Math.min(1, s.left);
  const el = sheet(U.stoneName(g), '<div data-body></div>');
  const draw = () => {
    el.querySelector('[data-body]').innerHTML = `<p class="small">A stone pays the MP of a spell. It doesn't fill up your own MP.</p>
      <p class="small">When you cast in a fight or from the library, you can pick it there and the app takes the points. Here you take points out for anything else.</p>
      <div class="sf-steps-row">${count('n', 'Points', n, s.left, 0)}</div>
      <button class="primary wide" data-go ${n ? '' : 'disabled'}>🔮 Take ${n} point${n === 1 ? '' : 's'} out</button>
      ${g.pts && s.from !== s.to ? '<button class="chip ghost" data-again>Change how many points it was made with</button>' : ''}`;
  };
  draw();
  el.addEventListener('click', async (e) => {
    const d = e.target.closest('button')?.dataset;
    if (!d) return;
    if (d.n) { n += +d.d; draw(); }
    if (d.again !== undefined) { if (await askPoints(c, g)) openStone(c, g); }
    if (d.go !== undefined) {
      const who = I.inBag(g) ? `${n} MP taken from a Mako Stone in the party bag` : `${c.name} takes ${n} MP from a Mako Stone`;
      const rec = U.drain(c.build, g, n);
      const log = addLog('track', `${who}${rec.broke ? ', which shatters' : ''}`);
      done(c); closeSheet();
      toast(rec.broke ? 'The stone is empty and shatters' : `${s.left - n} of ${s.full} points left`, { label: 'Undo', run: () => { U.putBack(c.build, rec); unlog(log); done(c); } });
    }
  });
}

/**
 * Pay for a spell, with a stone or without. ask: show the choice even when there is enough MP.
 * Resolves to the list for U.pay(), or null when it was called off or can't be paid.
 */
export function choosePay(c, e, mp, ask = false) {
  const need = U.eats(e);
  const all = U.stones(U.atHand(c.build));
  if (!need && !(ask && all.length) && U.canPay(c.build, mp)) return Promise.resolve([]);
  if (!all.length && !need) { toast('Not enough MP'); return Promise.resolve(null); }
  return new Promise((resolve) => {
    let picked = []; let want = null; let list = null; let busy = false;
    const el = sheet(`${e.name}, ${mp} MP`, '<div data-body></div>');
    const have = P.vitals(c.build).mp ?? 0;
    const draw = () => {
      const x = U.shareOut(picked, mp, need, want);
      el.querySelector('[data-body]').innerHTML = `<p class="small">${esc(c.name)} has ${have} MP.</p>
        ${all.length ? `<div class="small">Pay with a stone?</div><div class="chip-row">${all.map((g, i) => chip(`data-stone="${i}"`, `${picked.includes(g) ? '✓ ' : ''}🔮 ${esc(U.stoneName(g))}${g.qty > 1 ? ` ×${g.qty}` : ''}${I.inBag(g) ? ' <span class="small">(bag)</span>' : ''}`, picked.includes(g))).join('')}</div>` : ''}
        ${x.max ? `<div class="sf-steps-row">${count('want', 'From the stone', x.n, x.max, 0)}</div>` : ''}
        <p class="small">Your own MP: <b>${x.own}</b></p>
        ${x.problem ? `<p class="warn small">${esc(x.problem)}</p>` : ''}
        ${x.own > have ? `<p class="warn small">That is more than ${esc(c.name)} has.</p>` : ''}
        <button class="primary wide" data-go ${x.own > have ? 'disabled' : ''}>🎲 Cast${x.problem ? ' without the stone' : ''}</button>`;
      return x;
    };
    draw();
    el.addEventListener('click', async (ev) => {
      const d = ev.target.closest('button')?.dataset;
      if (!d) return;
      if (d.stone) {
        const g = all[+d.stone];
        if (U.stoneOf(g).full == null) { busy = true; await askPoints(c, g); resolve(await choosePay(c, e, mp, true)); return; } // that sheet took this one's place
        picked = picked.includes(g) ? picked.filter((y) => y !== g) : [...picked, g].slice(-U.stoneLimit(c.build));
        want = null; draw();
      }
      if (d.n) { want = U.shareOut(picked, mp, need, want).n + +d.d; draw(); }
      if (d.go !== undefined) { list = U.shareOut(picked, mp, need, want).list; closeSheet(); }
    });
    const wrap = el.parentElement;
    new MutationObserver((_, obs) => { if (!document.body.contains(wrap)) { obs.disconnect(); if (!busy) resolve(list); } }).observe(document.body, { childList: true });
  });
}
/** Under a spell in the library, for someone with a stone. */
export const stoneChip = (c, id, mp) => (mp && U.stones(U.atHand(c.build)).length ? `<button class="chip" data-act="libCast" data-id="${esc(id)}" data-stone="1">🔮 Cast with a Mako Stone</button>` : '');

export const actions = {
  swuItems: () => openItems(),
  swuUse: (el) => { const c = SW.pc(); const g = c.build.gear.find((x) => x.uid === el.dataset.id); if (g) openUse(c, g); },
  swuPlus: () => { const c = SW.pc(); P.lower(c.build); done(c); },
};
