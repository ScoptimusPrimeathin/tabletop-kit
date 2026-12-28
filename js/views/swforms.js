// =============================================================
// views/swforms.js — Barbarous characters on the sheet
// -------------------------------------------------------------
// Transforming, the other sections of a body, unique skills, the
// Infusion picker, a Drake's magic sword and the Barbarous history
// tables. Rules live in ../swforms.js.
// =============================================================

import { ui, emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, askConfirm, askText } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as F from '../swforms.js';
import * as P from '../swplay.js';
import * as L from '../swlibrary.js';
import { doCheck, rollHit, rollDmg, show } from './swrolls.js';
import { bornCard } from './swabyss.js';

const { signed, num } = SW;
const para = (s) => esc(s).replace(/\n/g, '<br>');
const done = (c) => { B.touch(c); emit(); };
const option = (value, label, on) => `<option value="${esc(value)}" ${on ? 'selected' : ''}>${esc(label)}</option>`;

/** What the present form keeps from casting, or ''. */
export const speechNote = (c) => { const text = F.speechLine(c?.build); return text && `<p class="warn small">${esc(text)}</p>`; };

// ---------- on the sheet ----------
/** Forms and switches: transform, return, gear on the ground, flying. */
export function formCard(c) {
  const b = c.build;
  const f = F.formOf(b);
  const states = F.states(b);
  if ((!f || f.always) && !states.length) return '';
  const now = F.inForm(b);
  const why = F.formBlock(b);
  const drop = F.fallen(b);
  const left = F.formsLeft(b);
  const ready = f?.gear ? b.gear.filter((g) => g.giant) : [];
  return `<section class="card"><h3>${f && !f.always ? `Form: ${now ? esc(f.name) : 'usual'}` : esc(B.raceOf(b).name)}${B.raceOf(b).kind ? ` (${esc(B.raceOf(b).kind)})` : ''}</h3>
    ${f && !f.always ? (now ? `<button class="wide" data-act="swfBack">↩ Back to the usual form${f.back ? ` <span class="muted small">(${esc(f.back)})</span>` : ''}</button>
        <p class="muted small">${esc([f.wait, f.note, f.main?.note].filter(Boolean).join(' '))}</p>`
      : `<button class="primary wide" data-act="swfForm" ${why ? 'disabled' : ''}>🔥 ${esc(f.ability)} <span class="small">(${esc(F.formAction(b))})</span></button>
        ${why ? `<p class="warn small">${esc(why)}</p>` : `<p class="muted small">${f.full ? 'HP and MP become full. ' : ''}${f.strip ? 'Armor and most gear fall off; ear accessories stay. ' : ''}${esc(f.wait)}${left == null ? '' : ` ${left} left today.`}</p>${f.gear ? `<p class="muted small">${ready.length ? `Changes into: ${esc(ready.map((g) => B.itemOf(g).name).join(', '))}.` : 'Nothing is prepared for this form, so armor comes off.'} Mark gear for it under Gear.</p>` : ''}`}`) : ''}
    ${drop.length ? `<p class="small"><b>On the ground:</b> ${esc(drop.map((x) => B.itemOf(x.g).name).join(', '))}</p>
      ${now ? '' : '<button class="wide" data-act="swfPick">Put it all back on</button>'}
      ${drop.filter((x) => x.torn).map((x) => `<div class="row spread"><span class="small">${esc(B.itemOf(x.g).name)} may have been torn apart. That is up to the GM.</span><button class="chip" data-act="swfLost" data-id="${esc(x.g.uid)}">It is lost</button></div>`).join('')}` : ''}
    ${states.map((s) => `<label class="toggle"><input type="checkbox" data-act="swfState" data-id="${esc(s.id)}" ${s.on ? 'checked' : ''} ${s.why ? 'disabled' : ''}><span>${esc(s.name)} <span class="muted small">${esc([s.why || s.fx.map(fxText).join(', '), s.text].filter(Boolean).join('. '))}</span></span></label>`).join('')}${speechNote(c)}${F.orderLine(b) ? `<p class="warn small">${F.orderLine(b)}</p>` : ''}
  </section>`;
}
const FX = { fort: 'Fortitude', will: 'Willpower', eva: 'Evasion', acc: 'Accuracy', def: 'Defense', dmg: 'Damage', cast: 'Spellcasting', hp: 'Maximum HP', strMod: 'Strength modifier', agiMod: 'Agility modifier' };
const fxText = (e) => (e.stat === 'armorFree' ? 'casts freely in armor' : `${e.stat === 'package' ? `${e.only || 'All'} checks` : FX[e.stat] || e.stat} ${signed(e.n)}`);

/** Numbers and attacks of every section besides the main one. */
export function sectionCards(c, d) {
  const b = c.build;
  return d.sections.map((s) => `<section class="card"><div class="row spread"><h3>${esc(s.name)}</h3><span class="${s.hp <= 0 || s.off ? 'warn' : 'muted'} small">${s.off ? 'Disabled' : s.out ? 'Unconscious' : ''}</span></div>
    <p>HP <b>${s.hp} / ${s.maxHp}</b> · MP <b>${s.mp} / ${s.maxMp}</b> · Defense <b>${s.def}</b></p>
    <div class="chip-row"><button class="chip" data-act="swfEva" data-part="${esc(s.name)}">🎲 Evasion ${signed(s.eva)}</button></div>
    ${s.attacks.map((a) => `<div class="sw-weapon"><b>${esc(a.name)}</b><br><span class="${a.why ? 'warn' : 'muted'} small">${a.why ? esc(a.why) : `Accuracy ${a.acc} · Power ${a.power ?? '—'} · Crit ${a.crit ?? '—'} · Extra ${signed(a.extra)}`}</span>
      ${a.why && !b.free ? '' : `<div class="row"><button class="grow" data-act="swfHit" data-part="${esc(s.name)}" data-id="${esc(a.key)}">🎯 Accuracy</button><button class="grow" data-act="swfDmg" data-part="${esc(s.name)}" data-id="${esc(a.key)}">💥 Damage</button></div>`}</div>`).join('')}
    <details class="help"><summary>Where the numbers come from</summary>${[['Evasion', s.evaParts], ['Defense', s.defParts], ...s.attacks.flatMap((a) => [[`${a.name}: Accuracy`, a.accParts], [`${a.name}: Extra Damage`, a.dmgParts]])].map(([t, l]) => `<p class="small"><b>${esc(t)}</b><br>${l.map(([n, x]) => `${esc(n)} ${signed(x)}`).join(' · ') || 'Straight roll'}</p>`).join('')}
      <p class="muted small">Fortitude and Willpower are the Main Section's.${b.classes.Heritor ? '' : ' Without the Heritor class this section makes straight rolls.'}</p></details></section>`).join('');
}

/** Unique skills with their rolls and MP. */
export function skillCard(c, d) {
  const list = F.uniques(c.build, d);
  if (!list.length) return '';
  return `<section class="card"><h3>Unique skills</h3>${list.map(({ e, ranks, payer, why }) => `<details class="ref"><summary><b>${esc(L.mark(e))}${esc(e.name)}</b>${e.eye ? ` <span class="muted small">rank ${esc(ranks.map((r) => r.rank).join(', '))}</span>` : ''} <span class="muted small">${esc(ranks[0].sum)}</span></summary>
    ${why ? `<p class="warn small">${esc(why)}</p>` : ''}
    ${ranks.map((r, i) => `<div class="swb-item">${r.rank ? `<b>Rank ${esc(r.rank)}:</b> ` : ''}${esc(r.sum)}<p class="small">${para(r.text)}</p>
      <p class="muted small">${esc([r.sv == null ? '' : `Success Value ${signed(r.sv)}`, `Resistance: ${e.res}`, r.power ? `Power ${r.power}, Crit ${r.crit}, Extra ${signed(r.extra)}` : '', r.fixed ? `${r.fixed} fixed damage` : '', r.mpText || (r.mp ? `${r.mp} MP${r.each ? ' for each target' : ''}${r.hp ? ` and ${r.hp} HP each` : ''}` : r.hp ? `${r.hp} HP` : 'No MP'), r.left == null ? '' : `${r.left} of ${r.uses} left today`, payer ? `used by the ${payer} section` : ''].filter(Boolean).join(' · '))}</p>
      ${why ? '' : `<div class="chip-row">${r.sv == null ? (r.mp || r.hp || r.uses ? btn('swfUse', e, i, `Use${costText(r)}`, '', r.left === 0) : '') : btn('swfUse', e, i, `🎲 Use${costText(r)}`, 'primary', r.left === 0)}${r.power ? btn('swfSkillDmg', e, i, `💥 Power ${r.power}`) : ''}${r.dice ? btn('swfDice', e, i, `💥 ${r.dice}`) : ''}</div>`}</div>`).join('')}
    <p class="muted small">${esc(e.src)}</p></details>`).join('')}</section>`;
}
const costText = (r) => (r.each ? '' : r.mp ? ` (${r.mp} MP)` : r.hp ? ` (${r.hp} HP)` : '');
const btn = (act, e, i, label, cls = '', off = false) => `<button class="chip ${cls}" data-act="${act}" data-id="${esc(e.id)}" data-i="${i}" ${off ? 'disabled' : ''}>${label}</button>`;

// ---------- in the builder ----------
/** What each kind of a race adds, such as a Weakling's parents. */
export const kindText = (r, only = '') => Object.entries(r?.kinds || {}).filter(([n]) => !only || n === only).map(([name, k]) => `<h4>${esc(name)}</h4>
  <p class="small">${esc([(k.fx || []).filter((e) => B.ABILITIES.some(([k]) => k === e.stat)).map((e) => `${B.ABILITIES.find(([a]) => a === e.stat)[1]} ${signed(e.n)}`).join(', '), k.weak && `Weak Point: ${k.weak}`].filter(Boolean).join('. '))}</p>
  ${k.abilities.map((a) => `<p class="small"><b>${esc(a.name)}</b><br>${para(a.text)}</p>`).join('')}
  ${(k.enhanced || []).map((a) => `<p class="small muted"><b>From level ${a.level}: ${esc(a.name)}</b><br>${para(a.text)}</p>`).join('')}`).join('');
/** A choice the race makes at creation, such as an Arbor's fire. */
export const chooseField = (b) => {
  const r = B.raceById(b.race);
  return speciesField(b, r) + (r?.choose ? `<section class="card"><h3>${esc(r.choose.name)}</h3><label>Choose one, for good<select data-swb="choice">${option('', 'Choose…', !b.choice)}${r.choose.options.map((o) => option(o, o, b.choice === o)).join('')}</select></label>${b.choice ? kindText(r, b.choice) : ''}</section>` : '') + bornCard(b, true);
};
/** The rare species of a race (Arcane Relic p. 34). */
const speciesField = (b, r) => (r?.species && B.speciesList(r, b).length ? `<section class="card"><h3>Species</h3>
  <label>Most ${esc(r.name)} characters are of the common one<select data-swb="species">${option('', `Common ${r.name}`, !b.species)}${B.speciesList(r, b).map((n) => option(n, n, b.species === n)).join('')}</select></label>
  ${b.species ? speciesText(r, b.species) : ''}</section>` : '');
/** Everything a rare species changes. */
export const speciesText = (r, name) => {
  const s = r.species[name];
  const lost = [...new Set((s.drop || []).filter((n) => r.abilities.some((a) => a.name === n)))];
  const adds = (s.addLanguages || []).map((l) => l.name);
  return `<p class="small">${para(s.text)}</p>
    ${lost.length ? `<p class="small">Doesn't have: ${esc(lost.join(', '))}</p>` : ''}${adds.length ? `<p class="small">Also speaks: ${esc(adds.join(', '))}</p>` : ''}
    ${s.homes ? `<p class="small">Racial language of the parents: ${esc(s.homes.join(' or '))}</p>` : ''}
    ${s.abilities.map((a) => `<p class="small"><b>${esc(a.name)}</b><br>${para(a.text)}</p>`).join('')}
    ${(s.enhanced || []).map((a) => `<p class="small muted"><b>From level ${a.level}: ${esc(a.name)}</b><br>${para(a.text)}</p>`).join('')}
    ${s.note ? `<p class="muted small">${esc(s.note)}</p>` : ''}<p class="muted small">${esc(s.src)}</p>`;
};

export function swordCard(b) {
  if (!B.raceById(b.race)?.sword || !F.data()) return '';
  const g = F.swordOf(b);
  const list = F.swordChoices(b);
  if (g && !list.some((x) => x.id === g.id)) list.unshift(B.gearById(g.id));
  return `<section class="card"><h3>Drake's Magic Sword</h3>
    <label>Which weapon it is<select data-swb="sword">${option('', 'Choose…', !g)}${list.filter(Boolean).map((x) => option(x.id, `${x.name} (${x.modes[0].cat}, rank ${x.rank}, Min. Str ${x.modes[0].min ?? 0})`, g?.id === x.id)).join('')}</select></label>
    <p class="muted small">Free, and also a magical implement. Any rank B melee weapon, but not a magic weapon, special product or school weapon. Infusions allow higher ranks.</p>
    ${g && F.canReforge(b) ? `<label>Magic Sword Reforged: more Minimum Strength and Power this session<select data-swb="swordUp">${[0, 1, 2, 3, 4, 5].map((n) => option(n, `+${n}`, (g.up || 0) === n)).join('')}</select></label>` : ''}</section>`;
}

/** One Infusion in the picker: a button, or one for each choice. */
export function infusionPick(b, r, have) {
  const e = r.of;
  const picks = e.fx.picks ? F.picksFor(b, e) : null;
  const lines = new Set(have);
  const chip = (pick, label) => {
    const on = lines.has(F.lineFor(e, pick));
    const why = on ? '' : F.infusionBlock(b, e, pick);
    return { why, html: `<button class="chip ${on ? 'primary' : ''}" data-infuse="${esc(F.lineFor(e, pick))}" ${why ? 'disabled' : ''}>${on ? '✓ ' : ''}${esc(label)}</button>` };
  };
  const all = picks ? picks.map((p) => chip(p, p)) : [chip('', lines.has(e.name) ? 'Learned' : 'Learn')];
  const why = all.length ? all.find((x) => x.why)?.why : F.infusionBlock(b, e) || 'Nothing to choose yet';
  return { chips: all.map((x) => x.html).join(''), many: !!picks, why };
}

/** The history tables for Barbarous characters (p. 10). */
export const historyCard = (b) => (B.raceById(b.race)?.barbarous && F.data()?.history ? `<section class="card"><h3>Barbarous history <span class="muted small">(optional, up to three)</span></h3>
    <div class="chip-row">${[['A', 'Among Humanoids'], ['B', 'Among Humanoids, more'], ['C', 'Raised as Barbarous']].map(([k, l]) => `<button class="chip" data-act="swfHistory" data-id="${k}">🎲 ${l}</button>`).join('')}</div>
    <p class="muted small">Each roll adds a line to the story below. The last table has some grim entries. Change or delete whatever doesn't suit you.</p></section>` : '');

// ---------- taps ----------
const sectionOf = (el) => B.derive(SW.pc().build).sections.find((s) => s.name === el.dataset.part);
const weapon = (el) => { const s = sectionOf(el); const a = s.attacks.find((x) => x.key === el.dataset.id); return { ...B.asWeapon(a), name: `${s.name}: ${a.name}` }; };
const skill = (el) => { const x = F.uniques(SW.pc().build).find((u) => u.e.id === el.dataset.id); return { ...x, r: x.ranks[+el.dataset.i] }; };

export const actions = {
  swfForm: async () => {
    const c = SW.pc(); const b = c.build;
    const f = F.formOf(b);
    const armor = f.strip && b.gear.find((g) => g.eq && B.itemOf(g).kind === 'armor' && !g.denuded);
    if (armor && !(await askConfirm(`${B.itemOf(armor).name} has no Denudation, so it may be torn and lost. Transform anyway?`, 'Transform'))) return;
    if (!F.transform(b)) return;
    addLog('track', `${c.name}: ${f.ability}, now in ${f.name}`);
    const fell = F.fallen(b);
    if (fell.length) toast(`On the ground: ${fell.map((x) => B.itemOf(x.g).name).join(', ')}`);
    done(c);
  },
  swfBack: () => { const c = SW.pc(); F.revert(c.build); ui.swpPart = ''; addLog('track', `${c.name}: back to the usual form`); done(c); },
  swfPick: () => { const c = SW.pc(); F.pickUp(c.build); done(c); },
  swfLost: (el) => { const c = SW.pc(); const g = c.build.gear.find((x) => x.uid === el.dataset.id); P.part(c.build, g, g.qty || 1, 'used'); done(c); },
  swfState: (el) => { const c = SW.pc(); F.setState(c.build, el.dataset.id, el.checked); done(c); },
  swfEva: (el) => { const s = sectionOf(el); doCheck(`Evasion: ${s.name}`, s.eva, 'check'); },
  swfHit: (el) => rollHit(weapon(el)),
  swfDmg: (el) => rollDmg(weapon(el)),
  swfUse: async (el) => {
    const c = SW.pc(); const b = c.build;
    const { e, r, payer } = skill(el);
    let n = 1;
    if (r.each) { n = num(await askText('How many targets?', '1'), 0); if (n < 1) return; }
    const mp = (r.mp || 0) * n;
    const ok = !mp || (payer ? F.spendPart(b, B.derive(b), payer, mp) : P.spendMp(b, mp));
    if (!ok) { toast('Not enough MP'); return; }
    if (r.hp) P.harm(b, r.hp * n);
    F.countUse(b, e, r);
    if (r.on || e.on) F.setState(b, r.on || e.on, true);
    B.touch(c);
    const cost = [mp && `${mp} MP`, r.hp && `${r.hp * n} HP`].filter(Boolean).join(', ');
    if (r.sv == null) { addLog('track', `${c.name}: ${e.name}`, cost); toast(`${e.name}${cost ? `: ${cost}` : ''}`); } else doCheck(`${e.name}${cost ? ` (${cost})` : ''}`, r.sv, 'contest');
    emit();
  },
  swfSkillDmg: (el) => { const { e, r } = skill(el); rollDmg({ name: e.name, power: r.power, crit: r.crit, extra: r.extra, magic: true }); },
  swfDice: (el) => {
    const { e, r } = skill(el);
    const n = B.rollDice(r.dice);
    show({ label: `${e.name}: damage`, big: n, lines: [r.dice], answer: '', good: true });
    emit();
  },
  swfHistory: (el) => {
    const c = SW.pc(); const b = c.build;
    const d = `${B.rollDice('1d')}${B.rollDice('1d')}`;
    const text = F.data().history[el.dataset.id][d];
    b.info.story = [b.info.story, text].filter(Boolean).join('\n');
    toast(`${d[0]}-${d[1]}: ${text}`);
    done(c);
  },
};
