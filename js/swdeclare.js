// =============================================================
// swdeclare.js — combat feats that are declared (v0.8.34)
// -------------------------------------------------------------
// What each feat does to an attack or a spell, as numbers. The texts stay in
// your own data file; a feat that isn't in the list below still shows on the
// Feat tab, and is only written down. No screen code here.
//
// Rules: Core Rulebook I p. 182–183. One declaration a turn, more with some
// feats. The risk of a feat lasts until the character's next turn starts.
//
//   on       'melee' | 'weapon' | 'shot' (one attack) | 'spell' | 'turn'
//   acc, dmg, crit    added to Accuracy, Damage, Critical Value
//   lethal   Power Table rolls count 1 higher
//   risk     what it costs until the next turn (reminder numbers, see swfight.js)
//   one      with several targets, only one of those hit (at random) gets the damage part
//   single   not when attacking several at once · targets: up to this many at once
//   again    another attack after a miss (+ this much damage if the first one hits)
//   twice    two Accuracy or Spellcasting checks, the better one counts
//   miss / hit   a reminder for the target · self: fixed damage to yourself on a hit
//   pierce   Defense halved; 0 = none at all on a critical
//   cast     added to the Spellcasting check · mp: times the cost · half: half the MP
// =============================================================

import * as B from './swbuilder.js';

const EVA2 = { eva: -2 };
export const FEATS = {
  'decoy-attack-i': { on: 'melee', single: true, acc: -2, dmg: 2, miss: { eva: -1, lowest: -4 } },
  'decoy-attack-ii': { on: 'melee', single: true, acc: -2, dmg: 8, miss: { eva: -2, lowest: -8 } },
  'infight-i': { on: 'melee', single: true, foe: { acc: 2, dmg: 0 }, risk: EVA2 },
  'infight-ii': { on: 'melee', single: true, foe: { acc: 2, dmg: 4 }, risk: EVA2 },
  'repeated-strike-i': { on: 'melee', again: 0 },
  'repeated-strike-ii': { on: 'melee', again: 4 },
  'aimed-attack-i': { on: 'weapon', acc: 1, crit: 1 },
  'aimed-attack-ii': { on: 'weapon', acc: 2 },
  'aimed-attack-iii': { on: 'weapon', acc: 3 },
  'power-strike-i': { on: 'melee', one: true, dmg: 4, risk: EVA2 },
  'power-strike-ii': { on: 'melee', one: true, dmg: 12, risk: EVA2 },
  'power-strike-iii': { on: 'melee', one: true, dmg: 20, risk: EVA2 },
  'taunting-strike-i': { on: 'weapon', dmg: -2, taunt: 0 },
  'taunting-strike-ii': { on: 'weapon', dmg: -2, taunt: -2 },
  'cleave-i': { on: 'melee', bodied: false, targets: 3, dmg: -3 },
  'cleave-ii': { on: 'melee', bodied: false, targets: 5 },
  'wild-strike-i': { on: 'melee', targets: 3, acc: -2 },
  'wild-strike-ii': { on: 'melee', targets: 3 },
  'tail-swing-i': { on: 'melee', tail: true, targets: 3, acc: -1 },
  'tail-swing-ii': { on: 'melee', tail: true, targets: 5 },
  'lethal-strike-i': { on: 'melee', one: true, lethal: true, risk: EVA2 },
  'lethal-strike-ii': { on: 'melee', one: true, lethal: true, risk: { eva: -1 } },
  'lethal-strike-iii': { on: 'melee', one: true, lethal: true },
  'herald-strike': { on: 'weapon', one: true, lethal: true, fixed: 5 },
  'mana-strike': { on: 'melee', one: true, magic: true, risk: { res: -2 } },
  'armor-piercer-i': { on: 'melee', one: true, pierce: 1, crit: 1 },
  'armor-piercer-ii': { on: 'melee', one: true, pierce: 0, crit: 1 },
  'armor-piercer-iii': { on: 'melee', one: true, pierce: 0 },
  'desperate-strike-i': { on: 'melee', one: true, dmg: 5, self: 5 },
  'desperate-strike-ii': { on: 'melee', one: true, dmg: 10, self: 10 },
  'desperate-strike-iii': { on: 'melee', one: true, dmg: 30, self: 30 },
  'shadow-step-i': { on: 'melee', single: true, dmg: 2, crowd: true, turn: { reroll: 0 } },
  'shadow-step-ii': { on: 'melee', single: true, dmg: 4, crowd: true, turn: { reroll: 1 } },
  'nerve-strike': { on: 'melee', single: true, hit: { dmg: -8 } },
  'mirage-arrow': { on: 'shot', twice: true },
  plunder: { on: 'melee', single: true, loot: true, free: true },
  'multi-action': { on: 'any', says: 'an attack and a spell in one major action' },

  'violentcast-i': { on: 'spell', hurts: true, cast: 2 },
  'violentcast-ii': { on: 'spell', hurts: true, cast: 3 },
  'critical-cast-i': { on: 'spell', hurts: true, crit: -1 },
  'critical-cast-ii': { on: 'spell', hurts: true, crit: -1, critHalf: true },
  'cheat-cast-i': { on: 'spell', before: true, cast: 2 },
  'cheat-cast-ii': { on: 'spell', before: true, cast: 3 },
  'quick-cast': { on: 'spell', neg: true, half: true },
  'double-cast': { on: 'spell', double: true },
  'magic-convergence': { on: 'spell', area: true, alone: true },
  'magic-control': { on: 'spell', area: true, says: 'leave out anyone you like' },
  'metamagic-power-assurance': { on: 'spell', meta: true, hurts: true, mp: 2, sure: true },
  'metamagic-accuracy': { on: 'spell', meta: true, mp: 2, twice: true },
  'metamagic-targets': { on: 'spell', meta: true, many: true },
  'metamagic-distance': { on: 'spell', meta: true, far: true, mp: 2 },
  'metamagic-area': { on: 'spell', meta: true, area: true, mp: 2, says: 'radius +1m' },
  'metamagic-time': { on: 'spell', meta: true, lasts: true, mp: 2 },
  'universal-metamagic': { on: 'spell', all: true },

  'defensive-stance': { on: 'turn', stance: true },
  'cover-i': { on: 'turn', cover: true },
  'cover-ii': { on: 'turn', cover: true, free: true },
  snipe: { on: 'turn', aims: true },
};
const LIMITS = { 'ever-changing-i': 2, 'ever-changing-ii': 3, 'battle-master': 2, 'rune-master': 2 };
/** How often a round these feats can be declared (p. 182). */
export const limit = (d) => Math.max(1, ...d.known.map((k) => LIMITS[k.id] || 0));

const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);
/** The feat in a few words of our own. x: other numbers, to leave some out. */
export function describe(f, x = FEATS[f.id]) {
  if (!x) return f.sum || '';
  const risk = Object.entries(x.risk || {}).map(([k, n]) => `${k === 'eva' ? 'Evasion' : 'Fort. and Will.'} ${signed(n)} until your next turn`);
  const foe = x.foe ? [`Accuracy ${signed(x.foe.acc)}${x.foe.dmg ? `, damage ${signed(x.foe.dmg)}` : ''} against this enemy all turn, and you attack nobody else`] : [];
  return [
    x.targets && `up to ${x.targets} targets`,
    x.acc && `Accuracy ${signed(x.acc)}`, x.cast && `casting ${signed(x.cast)}`,
    x.dmg && `damage ${signed(x.dmg)}`, x.magic && 'damage + your Magic Power',
    x.lethal && 'Power Table rolls +1', x.crit && `Critical Value ${signed(x.crit)}`, x.critHalf && 'criticals even when resisted',
    x.fixed && `the Accuracy dice count as ${x.fixed}`,
    x.pierce != null && `half Defense${x.pierce ? '' : ', none on a critical'}`,
    x.again != null && `attack again after a miss${x.again ? `, damage ${signed(x.again)} if the first one hits` : ''}`,
    x.twice && 'roll the check twice, the better one counts',
    x.miss && `on a miss, their Evasion ${signed(x.miss.eva)} for a round`, x.hit && `on a hit, their physical damage ${signed(x.hit.dmg)} for a round`,
    x.taunt != null && 'on a hit, they go for you',
    x.self && `you take ${x.self} yourself on a hit`,
    x.loot && 'a critical takes loot instead of more damage',
    x.sure && 'a damage roll of 4 or less is rolled again', x.many && 'more targets, each pays the MP again', x.far && 'one area further',
    x.lasts && 'lasts twice as long', x.half && 'half the MP', x.mp && `MP ×${x.mp}`,
    x.alone && 'an area spell on one target', x.double && 'cast a second spell after it, with Magic Power −10', x.all && 'any Metamagic, together',
    x.stance && '+4 on Evasion, Fortitude or Willpower, −4 on your own checks', x.cover && 'take the attacks aimed at a friend', x.aims && 'major action: aim now, shoot next turn for double damage if you beat Evasion by 3',
    x.says, ...foe, ...risk,
  ].filter(Boolean).join(', ');
}

const WARRIORS = ['Fighter', 'Grappler', 'Battle Dancer', 'Fencer', 'Marksman'];
/** Does the feat's "Use" line allow this attack? It names classes and one or two hands. */
function allowed(f, x, a) {
  const use = f.use || '';
  const cls = WARRIORS.filter((w) => use.includes(w));
  if (!a) return !cls.length && !x.tail; // a weapon you typed in yourself
  const { cat, stance = '' } = a.mode || {};
  if (cls.length && !cls.includes(a.cls)) return false;
  if (/2H/.test(use) && !/^2H/.test(stance)) return false;
  if (/1H/.test(use) && !/^1H/.test(stance)) return false;
  if (x.bodied === false && cat === 'Wrestling') return false;
  return !x.tail || /tail/i.test(a.item?.name || '');
}

/** The declared and major action feats of a sheet. */
export const known = (d) => d.known.map((k) => B.featById(k.id)).filter((f) => f && (f.kind === 'active' || f.kind === 'major') && !f.bash);
/** For one attack. a: the sheet's attack, or undefined for a typed weapon. */
export const forAttack = (d, a, { melee }) => known(d).filter((f) => {
  const x = FEATS[f.id];
  if (!x || a?.uid === 'bash' && (x.targets || x.on === 'shot')) return false;
  const thrown = a && ['Bows', 'Thrown Weapons'].includes(a.mode?.cat);
  const fits = x.on === 'any' || x.on === 'weapon' || (x.on === 'melee' && melee) || (x.on === 'shot' && !melee && (!a || thrown));
  return fits && (!x.magic || d.magic.length > 0) && allowed(f, x, a);
});
/** Shield Bash is a weapon of its own on the sheet: attacking with it is the declaration. */
export const bashOf = (d, a) => (a?.uid === 'bash' ? d.known.map((k) => B.featById(k.id)).find((f) => f.bash) : null);
/** For one spell. hurts: it does damage, area: it has one, before: cast earlier in this fight. */
export function forSpell(d, e, { hurts, area, before }) {
  const own = known(d);
  const meta = own.some((f) => FEATS[f.id]?.all) ? Object.keys(FEATS).filter((id) => FEATS[id].meta && !own.some((f) => f.id === id)).map(B.featById).filter(Boolean) : [];
  const self = /^(caster|touch)/i.test(e.range || '');
  return [...own, ...meta].filter((f) => {
    const x = FEATS[f.id];
    if (!x || (x.on !== 'spell' && x.on !== 'any') || x.all) return false;
    return (!x.hurts || hurts) && (!x.area || area) && (!x.before || before) && (!x.neg || /neg/i.test(e.res || ''))
      && (!x.far || !self) && (!x.many || (!area && !self)) && (!x.lasts || !/^\s*(instant|permanent)?\s*$/i.test(e.dur || ''));
  });
}
/** Everything that isn't part of one attack or spell. */
export const forTurn = (d) => known(d).filter((f) => { const x = FEATS[f.id]; return !x || x.on === 'turn' || x.turn; });

/** Can these two go into the same attack? */
export const clash = (a, b) => { const x = FEATS[a]; const y = FEATS[b]; return !!((x.targets && (y.single || y.targets)) || (y.targets && x.single) || (x.lethal && y.lethal) || (x.alone && y.area) || (y.alone && x.area)); };

/** All the numbers of the feats chosen for one attack or spell. ids → see the top; parts are [[name, n]]. */
export function combine(ids, { magic = 0 } = {}) {
  const list = ids.filter((id) => FEATS[id]).map((id) => ({ id, name: B.featById(id)?.name || id, x: FEATS[id] }));
  const first = (key) => list.find((f) => f.x[key] != null);
  const total = (key, from = list) => from.reduce((n, f) => n + (f.x[key] || 0), 0);
  const parts = (key, from = list) => from.filter((f) => f.x[key]).map((f) => [f.name, f.x[key]]);
  const one = list.filter((f) => f.x.one); const all = list.filter((f) => !f.x.one);
  return {
    list, names: list.map((f) => f.name),
    acc: parts('acc'), cast: parts('cast'), crit: total('crit', all), dmg: parts('dmg', all),
    one: { on: one.length > 0, crit: total('crit', one), dmg: [...parts('dmg', one), ...one.filter((f) => f.x.magic).map((f) => [f.name, magic])], lethal: first('lethal')?.name || '', self: total('self', one), pierce: first('pierce') },
    targets: total('targets') || 1, again: first('again'), twice: first('twice'), fixed: first('fixed')?.x.fixed ?? null,
    miss: first('miss'), hit: first('hit'), taunt: first('taunt'), foe: first('foe'), loot: first('loot'),
    mp: list.reduce((n, f) => n * (f.x.mp || 1), 1), half: !!first('half'), many: !!first('many'), far: !!first('far'), lasts: !!first('lasts'),
    alone: !!first('alone'), double: !!first('double'), sure: first('sure'), critHalf: !!first('critHalf'),
    risks: list.filter((f) => f.x.risk),
  };
}
/** How many declarations this is: Metamagic goes together with Universal Metamagic, a few feats don't count. */
export function counts(d, ids) {
  const uni = known(d).some((f) => FEATS[f.id]?.all);
  const meta = ids.filter((id) => FEATS[id]?.meta);
  return ids.filter((id) => !FEATS[id]?.free && !FEATS[id]?.meta).length + (uni ? Math.min(1, meta.length) : meta.length);
}
