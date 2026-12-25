// =============================================================
// views/swrolls.js — Sword World dice results, shared by the
// Rolls screen and the character sheet
// -------------------------------------------------------------
// Rules live in ../swordworld.js. This file rolls, shows the result
// card and writes the log.
// =============================================================

import { ui, emit, save } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, askText } from '../ui.js';
import * as SW from '../swordworld.js';

const dice = (r) => `[${r.dice[0]}, ${r.dice[1]}]`;

export function resultCard(r, empty = 'Tap a weapon or check to roll.') {
  if (!r) return `<section class="card result-card empty muted">${empty}</section>`;
  const w = r.weaponId && SW.pc().weapons.find((x) => x.id === r.weaponId);
  return `<section class="card result-card" aria-live="polite">
    <div class="muted">${esc(r.label)}</div>
    <div class="big-number">${r.big}</div>
    ${r.answer ? `<div class="answer ${r.good ? 'yes' : 'no'}">${esc(r.answer)}</div>` : ''}
    <div class="breakdown">${r.lines.map(esc).join('<br>')}</div>
    ${w && (w.power == null || SW.powerRow(w.power)) ? `<button class="primary wide" data-act="dmg" data-id="${w.id}">💥 Roll damage</button>` : ''}
  </section>`;
}

/** Put a result on screen and in the log. */
export function show(result) {
  ui.results.swordworld = result;
  addLog('dice', `${result.label} → ${result.big}${result.answer ? ` (${result.answer})` : ''}`, result.lines.join('\n'));
  document.getElementById('main').scrollTop = 0; // the result is near the top
}

const XP_LINE = `Double 1s: +${SW.XP_PER_FAIL} XP`;

export function showCheck(name, r, { sv, mod, target, kind }, weaponId) {
  const what = kind === 'contest' ? 'Evasion' : 'target';
  const answer = r.auto === 'failure' ? 'Automatic failure'
    : r.auto === 'success' ? 'Automatic success'
      : r.success == null ? '' : weaponId ? (r.success ? 'Hit' : 'Miss') : (r.success ? 'Success' : 'Failure');
  const lines = [`${dice(r)} ${SW.signed(sv)}${mod ? ` ${SW.signed(mod)}` : ''}${r.auto === 'success' ? ' +5 (double 6s)' : ''}${target == null ? '' : ` vs ${weaponId ? what : 'target'} ${target}`}`];
  if (r.auto === 'failure') lines.push(XP_LINE);
  show({
    label: name, big: r.value, answer, good: r.success, lines,
    weaponId: weaponId && r.success !== false ? weaponId : null,
  });
}

export function doCheck(name, sv, kind, { mod = 0, target = null } = {}) {
  const opts = { sv, kind, mod, target };
  showCheck(name, SW.rollCheck(SW.pc(), opts), opts);
}

export function rollHit(w, { mod = 0, target = null } = {}) {
  const opts = { sv: w.acc, kind: 'contest', mod, target };
  showCheck(`${w.name}: Accuracy`, SW.rollCheck(SW.pc(), opts), opts, w.id);
}

export async function rollDmg(w, { bonus = 0, defense = 0, critMod = 0, lethal = false } = {}) {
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
  const r = SW.rollDamage(SW.pc(), w, { bonus, defense, critMod, lethal, power });
  const lines = r.rolls.map((x) => `${dice(x)} = ${x.sum}${lethal && x.sum !== x.dice[0] + x.dice[1] ? ' (Lethal Strike)' : ''} → ${x.value}${x.crit ? '  CRITICAL' : ''}`);
  if (r.fumble) lines.push('No damage.', XP_LINE);
  else {
    lines.push(`${r.table} ${SW.signed(w.extra)} extra${bonus ? ` ${SW.signed(bonus)} bonus` : ''} = ${r.total}`);
    if (defense) lines.push(w.magic ? 'Magical damage ignores Defense' : `− ${defense} Defense = ${r.applied}`);
  }
  const crits = r.rolls.filter((x) => x.crit).length;
  show({
    label: `${w.name}: damage`, big: r.applied, lines,
    answer: r.fumble ? 'Double 1s' : crits ? `Critical${crits > 1 ? ` ×${crits}` : ''}` : '', good: !r.fumble,
  });
  emit();
}
