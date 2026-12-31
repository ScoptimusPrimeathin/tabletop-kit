// =============================================================
// views/swrolls.js — Sword World dice results, shared by the
// Rolls screen and the character sheet
// -------------------------------------------------------------
// Rules live in ../swordworld.js. This file rolls, shows the result
// card and writes the log.
// =============================================================

import { ui, emit, save } from '../state.js';
import { addLog } from '../log.js';
import { rollDie } from '../rng.js';
import { esc, toast, askText } from '../ui.js';
import * as SW from '../swordworld.js';
import * as ST from '../swstory.js';
import * as B from '../swbuilder.js';
import * as P from '../swplay.js';
import { payMajor } from '../swabyss.js';
import * as Fate from '../swfate.js';
import { fateButton, askFate } from './swfate.js';
import * as G from '../swgm.js';

const dice = (r) => `[${r.dice[0]}, ${r.dice[1]}]`;

/** The result as a card, where a quest rolls. */
export function resultCard(r) {
  const w = r.weaponId && SW.pc().weapons.find((x) => x.id === r.weaponId);
  return `<section class="card result-card" aria-live="polite">
    <div class="muted">${esc(r.label)}</div>
    <div class="big-number">${r.big}</div>
    ${r.answer ? `<div class="answer ${r.good ? 'yes' : 'no'}">${esc(r.answer)}</div>` : ''}
    <div class="breakdown">${r.lines.map(esc).join('<br>')}</div>
    ${graceButtons(r)}${fateButton(fateFor(r), 'swrFate')}${giveButtons(r)}${againButton(r)}
    ${w && (w.power == null || SW.powerRow(w.power)) ? `<button class="primary wide" data-act="dmg" data-id="${w.id}">💥 Roll damage</button>` : ''}
  </section>`;
}

/**
 * The same result as a bar that stays at the bottom of the screen, so you
 * roll without losing your place (v0.8.72). Tap it for every line.
 */
export function resultBar(r) {
  if (!r) return '';
  const w = r.weaponId && SW.pc().weapons.find((x) => x.id === r.weaponId);
  const more = graceButtons(r) + fateButton(fateFor(r), 'swrFate') + giveButtons(r) + againButton(r);
  return `<section class="roll-bar" aria-live="polite">
    ${ui.rollOpen ? `<div class="breakdown">${r.lines.map(esc).join('<br>')}</div>` : ''}
    ${more ? `<div class="chip-row">${more}</div>` : ''}
    <div class="roll-line"><button class="roll-main" data-act="rollMore" aria-expanded="${!!ui.rollOpen}"><span class="roll-big">${r.big}</span>
      <span class="roll-text"><b class="${r.answer ? (r.good ? 'yes' : 'no') : ''}">${esc(r.answer || r.label)}</b><span class="muted small">${esc([r.answer && r.label, ...(ui.rollOpen ? [] : r.lines)].filter(Boolean).join(' · '))}</span></span></button>
    ${w && (w.power == null || SW.powerRow(w.power)) ? `<button class="primary" data-act="dmg" data-id="${w.id}">💥 Damage</button>` : ''}
    <button class="icon-btn" data-act="rollClose" aria-label="Close the result">✕</button></div>
  </section>`;
}

/** Ways Sword's Grace can still change the check on screen (Character Building Book p. 70). */
function graceButtons(r) {
  if (!r.check || !ST.graceOn() || r.check.auto) return '';
  // Without a target number the app can't tell whether the check failed.
  if (r.check.asked) return `<button class="chip" data-act="graceKeep">It failed: keep Sword's Grace</button>`;
  if (r.check.graced || r.good === true) return '';
  return SW.party().filter((x) => x.id !== r.check.pc && ST.graceReady(x)).map((x) => `<button class="chip" data-act="graceHelp" data-id="${esc(x.id)}">+${ST.GRACE_OTHER} from ${esc(x.name)}</button>`).join('');
}

// ---------- Change Fate (../swfate.js) ----------
/** What turning the roll on screen over would give: { name, what, from, to, was, then }, or null. */
export function fateFor(r) {
  const k = r?.check || r?.power;
  const c = k && !k.fixed && SW.play().pcs.find((x) => x.id === k.pc);
  if (!c || !Fate.ready(c)) return null;
  if (r.power) {
    const x = again(k, c, k.rolls.length);
    if (x.fumble || x.table <= k.table) return null;
    return { name: c.name, what: r.label, from: k.rolls.at(-1).dice, to: Fate.flip(k.rolls.at(-1).dice), was: r.answer === 'Double 1s' ? 'double 1s' : `${r.big}`, then: `${x.applied}${x.rolls.at(-1).crit ? ', and a critical: the dice are rolled again on top' : ''}` };
  }
  const to = Fate.flip(k.dice);
  const x = SW.judge(to, { ...k.opts, mod: (k.opts.mod || 0) + Fate.bonus(c) });
  if (r.good === true || x.auto === 'failure' || x.value <= r.big) return null;
  const word = (y) => (y.auto === 'success' ? 'automatic success' : y.auto ? 'automatic failure' : y.success == null ? '' : y.success ? 'success' : 'failure');
  return { name: c.name, what: k.name, from: k.dice, to, was: [r.big, word({ auto: k.auto, success: r.good })].filter(Boolean).join(', '), then: [x.value, word(x)].filter(Boolean).join(', ') };
}
/** The Power roll once more with its last dice turned over. most: stop after that many. */
const again = (k, c, most = Infinity) => {
  const last = k.rolls.length - 1;
  const roll = (i) => (i < last ? k.rolls[i].dice : i === last ? Fate.flip(k.rolls[i].dice) : [rollDie(6), rollDie(6)]);
  return SW.damage({ ...k.args, roll, turned: (i) => (i === last ? Fate.bonus(c) : 0), most });
};
export function changeFate() {
  const r = ui.results.swordworld; const x = fateFor(r);
  if (!x) return;
  askFate([x], () => {
    const k = r.check || r.power;
    const c = SW.play().pcs.find((y) => y.id === k.pc);
    const plus = Fate.bonus(c);
    const line = `Change Fate: [${x.from.join(', ')}] becomes [${x.to.join(', ')}]${plus ? `, +${plus}` : ''}`;
    Fate.setUsed(c);
    if (r.power) {
      if (r.answer === 'Double 1s') SW.changeFails(c, -1);
      showDamage(k, again(k, c), line);
    } else {
      const opts = { ...k.opts, mod: (k.opts.mod || 0) + plus };
      const y = SW.judge(x.to, opts);
      if (k.auto === 'failure') SW.changeFails(c, -1); // it never was one, so no XP for it
      if (k.hpCost) { P.heal(c.build, k.paid); k.paid = payMajor(c.build, k.hpCost, x.to, false); }
      if (k.death && y.auto === 'success') P.wake(c.build);
      if (k.death && y.success) c.build.now.dead = false;
      showCheck(k.name, y, opts, k.weapon, 0, k.death, [line, k.hpCost ? `Costs ${k.paid} HP instead` : ''].filter(Boolean).join('. '), { ...k, fixed: true });
    }
    B.touch(c); save('swPlay'); emit();
  });
}

/** A check by name that failed, or that nobody could judge, may be tried again (../swgm.js). */
const againButton = (r) => (r.check?.skill && r.good !== true && G.takes(r.check.skill.name) != null ? '<button class="chip" data-act="gmAgain">↻ Try again</button>'
  : r.hurt ? `<button class="chip" data-act="gmHurt" ${r.hurt.done ? 'disabled' : ''}>${r.hurt.done ? '✓ ' : ''}${esc(r.hurt.name)} takes ${r.hurt.n}</button>` : '');

/** Healing goes to a character with one tap, once each. */
function giveButtons(r) {
  if (!r.give) return '';
  const { n, what, done } = r.give;
  const to = SW.party().filter((c) => c.build?.done && (what === 'HP' || P.vitals(c.build).mp != null)).map((c) => (done.includes(c.id)
    ? `<button class="chip" disabled>✓ ${esc(c.name)}</button>`
    : `<button class="chip" data-act="giveHeal" data-id="${esc(c.id)}">${esc(c.name)} +${n} ${what}</button>`)).join('');
  return `<div class="chip-row give-row">${to}</div>`;
}

/** Use an armed Sword's Grace: returns the bonus for this check. */
export const takeGrace = (c) => (ST.graceReady(c) && c.grace?.armed ? ST.GRACE_OWN : 0);
/** After the check: a failure doesn't use it up. */
export function endGrace(c, bonus, r) {
  if (bonus) ST.setGrace(c, { armed: false, spent: r.success !== false });
}

/** Put a result on screen and in the log. With a party, the log says who rolled. */
export function show(result) {
  ui.results.swordworld = result;
  const { pcs } = SW.play();
  const c = pcs.find((x) => x.id === result.check?.pc) || SW.pc();
  const who = pcs.length > 1 && !result.label.startsWith(c.name) ? `${c.name}, ` : '';
  addLog('dice', `${who}${result.label} → ${result.big}${result.answer ? ` (${result.answer})` : ''}`, result.lines.join('\n'));
}

const pickKept = ({ hpCost = 0, paid = 0, fixed = false, skill = null }) => ({ hpCost, paid, fixed, skill });
const XP_LINE = `Double 1s: +${SW.XP_PER_FAIL} XP`;

export function showCheck(name, r, { sv, mod = 0, target, kind }, weaponId, grace = 0, death = false, more = '', kept = {}) {
  if (r.tired) mod += r.tired;
  const what = kind === 'contest' ? 'Evasion' : 'target';
  const answer = r.auto === 'fatal' ? 'Critical failure' : r.auto === 'failure' ? 'Automatic failure'
    : r.auto === 'success' ? 'Automatic success'
      : r.success == null ? '' : weaponId ? (r.success ? 'Hit' : 'Miss') : (r.success ? 'Success' : 'Failure');
  const lines = [`${dice(r)} ${SW.signed(sv)}${mod ? ` ${SW.signed(mod)}` : ''}${r.auto === 'success' ? ' +5 (double 6s)' : ''}${target == null ? '' : ` vs ${weaponId ? what : 'target'} ${target}`}`];
  if (r.auto === 'failure') lines.push(XP_LINE);
  if (r.tired) lines.push(`Fatigue: −${-r.tired}`);
  if (grace) lines.push(`Sword's Grace: +${grace}`);
  if (more) lines.push(more);
  lines.push(...G.lines(kept.skill, r.success === false));
  show({
    check: { pc: SW.pc().id, name, dice: r.dice, auto: r.auto, opts: { sv, mod, target, kind }, weapon: weaponId, death, graced: !!grace, asked: grace === ST.GRACE_OWN && r.success == null, ...pickKept(kept) },
    label: name, big: r.value, answer, good: r.success, lines,
    weaponId: weaponId && r.success !== false ? weaponId : null,
  });
}

/**
 * `hpCost`: the dice also say how much HP this costs, up to that many (Essence Weaving).
 * `skill`: a check by name, with its time and tries (see ../swgm.js).
 * `fatal`: dice that show exactly this fail, without XP (an emergency casting of Arcane Magic).
 */
export function doCheck(name, sv, kind, { mod = 0, target = null, hpCost = 0, fatal = null, skill = null } = {}, weaponId = null) {
  const c = SW.pc();
  const grace = takeGrace(c);
  const opts = { sv, kind, mod: mod + grace, target };
  const r = SW.rollCheck(c, opts);
  let more = ''; let paid = 0;
  if (fatal != null && !r.auto && r.dice[0] + r.dice[1] === fatal) {
    Object.assign(r, { auto: 'fatal', success: false, value: 0 });
    more = `The dice show the critical failure value (${fatal}). The MP are spent, and there is no XP.`;
  }
  endGrace(c, grace, r);
  if (hpCost && c.build) {
    paid = payMajor(c.build, hpCost, r.dice, r.auto === 'failure');
    more = `Costs ${paid} HP`;
    B.touch(c);
  }
  showCheck(name, r, opts, weaponId, grace, false, more, { hpCost, paid, fixed: fatal != null, skill: skill && { ...skill, mod } });
  return r;
}

export function rollHit(w, { mod = 0, target = null } = {}) {
  doCheck(`${w.name}: Accuracy`, w.acc, 'contest', { mod, target, hpCost: w.hpCost }, w.id);
}

export const actions = {
  rollMore: () => { ui.rollOpen = !ui.rollOpen; emit(); },
  rollClose: () => { ui.results.swordworld = null; emit(); },
  swrFate: () => changeFate(),
  giveHeal: (el) => {
    const c = SW.play().pcs.find((x) => x.id === el.dataset.id);
    const { n, what, done } = ui.results.swordworld.give;
    if (what === 'HP') { const v = P.heal(c.build, n); addLog('track', `${c.name}: healed ${n}, HP ${v.hp}/${v.maxHp}`); }
    else { const v = P.gainMp(c.build, n); addLog('track', `${c.name}: +${n} MP, MP ${v.mp}/${v.maxMp}`); }
    done.push(c.id);
    B.touch(c); save('swPlay'); emit();
  },
  /** Another character helps after seeing the result: +2, no second roll. */
  graceHelp: (el) => {
    const k = ui.results.swordworld.check;
    const helper = SW.play().pcs.find((x) => x.id === el.dataset.id);
    const opts = { ...k.opts, mod: k.opts.mod + ST.GRACE_OTHER };
    const r = SW.judge(k.dice, opts);
    ST.setGrace(helper, { spent: true, armed: false });
    const c = SW.play().pcs.find((x) => x.id === k.pc);
    if (k.death && r.success && c.build?.now) c.build.now.dead = false;
    showCheck(k.name, r, opts, k.weapon, ST.GRACE_OTHER, false, '', k);
    save('swPlay'); emit();
  },
  graceKeep: () => {
    const k = ui.results.swordworld.check;
    k.asked = false;
    ST.setGrace(SW.play().pcs.find((x) => x.id === k.pc), { spent: false });
    emit();
  },
};

/** Damage from a spell's own 2d table, plus Magic Power. It never crits. */
export function rollTable(name, table, power) {
  const d = [rollDie(6), rollDie(6)];
  const sum = d[0] + d[1];
  const [, n] = table.find(([to]) => sum <= to);
  show({ label: `${name}: damage`, big: n + power, lines: [`${dice({ dice: d })} = ${sum} → ${n}`, `+ Magic Power ${power} = ${n + power}`, 'Physical damage, so Defense counts'] });
  emit();
}

/** Something other than damage read from the Power table, with nothing added. */
export function rollGain(name, { power, label }) {
  const row = SW.powerRow(power);
  if (!row) { toast(`No Power ${power} row saved`); return; }
  const d = [rollDie(6), rollDie(6)];
  const sum = d[0] + d[1];
  const n = sum === 2 ? 0 : row[sum - 3];
  show({ label: `${name}: ${label}`, big: n, lines: [`${dice({ dice: d })} = ${sum} on Power ${power} → ${n}`] });
  emit();
}

/** `heal`: 'HP' or 'MP' when the roll restores that instead of doing damage. */
export async function rollDmg(w, { bonus = 0, defense = 0, critMod = 0, lethal = false, heal = '' } = {}) {
  let { power } = w;
  if (power == null) { // a gun: the bullet spell sets the Power
    const typed = await askText('Power of the bullet', w.lastPower ?? '');
    if (typed == null) return;
    power = SW.num(typed, null);
    if (!SW.powerRow(power)) { toast(`No Power ${typed.trim() || '?'} row saved`); return; }
    w.lastPower = power;
    save('swPlay');
  }
  if (!SW.powerRow(power)) { toast(`No Power ${power} row saved`); return; }
  const c = SW.pc();
  const r = SW.rollDamage(c, w, { bonus, defense, critMod, lethal, power });
  showDamage({ pc: c.id, name: w.name, heal, args: { row: SW.powerRow(power), crit: SW.weaponCrit(w, critMod), extra: w.extra, bonus, defense, magic: !!w.magic, lethal } }, r);
  emit();
}
/** The result of a Power roll. k: { pc, name, heal, args for SW.damage() }. fate: the line when it was turned over. */
function showDamage(k, r, fate = '') {
  const { heal, args: { extra, bonus, defense, magic, lethal } } = k;
  const lines = r.rolls.map((x) => `${dice(x)} = ${x.sum}${x.turned ? ` (+${x.turned} Change Fate)` : ''}${lethal && x.sum !== x.dice[0] + x.dice[1] + (x.turned || 0) ? ' (Lethal Strike)' : ''} → ${x.value}${x.crit ? '  CRITICAL' : ''}`);
  if (fate) lines.unshift(fate);
  if (r.fumble) lines.push(heal ? 'No healing.' : 'No damage.', XP_LINE);
  else {
    lines.push(`${r.table} ${SW.signed(extra)} extra${bonus ? ` ${SW.signed(bonus)} bonus` : ''} = ${r.total}`);
    if (defense) lines.push(magic ? 'Magical damage ignores Defense' : `− ${defense} Defense = ${r.applied}`);
  }
  const crits = r.rolls.filter((x) => x.crit).length;
  show({
    power: { ...k, rolls: r.rolls, table: r.table, fixed: !!fate },
    label: `${k.name}: ${heal ? 'healing' : 'damage'}`, big: r.applied, lines,
    give: heal && !r.fumble ? { n: r.applied, what: heal, done: [] } : null,
    answer: r.fumble ? 'Double 1s' : crits ? `Critical${crits > 1 ? ` ×${crits}` : ''}` : '', good: !r.fumble,
  });
}
