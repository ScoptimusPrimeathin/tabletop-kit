// =============================================================
// views/swmade.js — golems, undead and familiars (v0.8.79)
// -------------------------------------------------------------
// The card on the sheet, the window that makes one, the page of one
// creature and of the familiar, and the row in the fight that brings them
// along. Rules live in ../swmade.js.
// =============================================================

import { emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, richText, toast, sheet, closeSheet, askConfirm } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as P from '../swplay.js';
import * as M from '../swmonsters.js';
import * as U from '../swuse.js';
import * as F from '../swfight.js';
import * as MK from '../swmade.js';
import { choosePay } from './swuse.js';

const { signed, num } = SW;
const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const done = (c) => { B.touch(c); emit(); };
const who = (id) => SW.play().pcs.find((c) => c.id === id);
const chip = (data, label, on = false, more = '') => `<button class="chip ${on ? 'primary' : ''}" ${data} aria-pressed="${on}" ${more}>${label}</button>`;
const inFight = (c, id) => !!F.fight()?.tokens.some((t) => (id === 'familiar' ? t.fam === c.id : t.made?.id === id));
const hpText = (x) => MK.bodyOf(x).map((s) => `${s.label ? `${s.label} ` : ''}${s.hp}/${s.maxHp}`).join(' · ');
const stateText = (x) => (x.state === 'gone' ? 'Destroyed' : x.state === 'over' ? 'Fell apart' : inFightAny(x) ? 'In the fight' : x.old ? 'Its day may be over' : '');
const inFightAny = (x) => !!F.fight()?.tokens.some((t) => t.made?.id === x.id);

/** The card, for a Conjurer or Sorcerer whose data file has the creatures. */
export function madeCard(c) {
  const b = c.build;
  if (!b?.done || !MK.data()) return '';
  const list = MK.creatures(b); const fam = MK.familiar(b); const lv = MK.familiarLevel(b);
  const makes = MK.can(b, 'golem');
  if (!list.length && !fam && !lv && !makes) return '';
  const row = (data, name, small, warn) => `<button class="mon-row" ${data}><span class="grow"><b>${esc(name)}</b><br><span class="small ${warn ? 'warn' : 'muted'}">${small}</span></span><span aria-hidden="true">›</span></button>`;
  const id = `data-id="${esc(c.id)}"`;
  return `<section class="card"><h3>${makes || list.length ? `Golems${lv || fam ? ', undead and familiar' : ' and undead'}` : 'Familiar'}</h3>
    ${list.map((x) => row(`data-act="mkOpen" ${id} data-x="${x.id}"`, MK.nameOf(x), esc([stateText(x), `HP ${hpText(x)}`, x.how === 'instant' ? '' : MK.COMMANDS[x.cmd][0]].filter(Boolean).join(' · ')), !!x.state || x.old)).join('')}
    ${fam ? row(`data-act="mkFamiliar" ${id}`, MK.familiarName(fam), `${fam.mp} of ${fam.maxMp} MP`, false) : ''}
    <div class="chip-row">${makes ? `<button class="chip" data-act="mkMake" ${id} data-how="golem">🗿 Create a golem</button><button class="chip" data-act="mkMake" ${id} data-how="undead">💀 Create undead</button>` : ''}${lv && !fam ? `<button class="chip" data-act="mkFamiliar" ${id}>🐈 Call a familiar</button>` : ''}</div></section>`;
}

// ---------- making one ----------
/** The window. how: 'golem' | 'undead' | 'instant' (from a fight, by the token t). */
export function openMake(c, how, t = null) {
  const b = c.build;
  const all = MK.choices(b, how);
  const o = { how, mon: '', adv: false, items: [], corpse: false, cmd: 'obey', type: '' };
  const el = sheet(`${c.name}: ${MK.HOW[how]}`, '<div data-body></div>');
  const body = el.querySelector('[data-body]');
  const itemRow = (g, at) => (x) => {
    const it = MK.itemById(x.i); const on = o.items.some((y) => y.i === x.i && y.at === at);
    const why = on ? '' : MK.itemBlock(g, o.items, x.i, at); const n = MK.pieces(g, { i: x.i });
    const text = it.does ? it.does.replace('{}', it.hp?.[g.grade]) : (x.skill || (Array.isArray(it.skill) ? it.skill[g.grade] : it.skill)).split('\n')[0].replace(/^[^\p{L}]+/u, '').replace(/ ?\(\{type\}\)/, '').replace(/\/(\d+)\(.*/, ', value $1');
    return `<label class="toggle mk-item ${why && why !== 'Already on it' ? 'muted' : ''}"><input type="checkbox" data-item="${x.i}" data-at="${esc(at)}" ${on ? 'checked' : ''} ${why ? 'disabled' : ''}><span class="grow">${esc(it.name)}${n > 1 ? ` ×${n}` : ''}<br><span class="muted small">${esc(text)}${why && why.startsWith('Needs') ? `. ${esc(why)}` : ''}</span></span><span class="small">${G(it.price[g.grade] * n)}</span></label>`;
  };
  const draw = () => {
    const g = o.mon ? MK.infoOf(o) : null;
    if (!g) {
      body.innerHTML = `<p class="small">${how === 'instant' ? 'One action. The golem stays for one minute (6 rounds) and only obeys (Magus Arts p. 96).' : 'The spell takes one hour, and the creature stays for a day (Core II p. 87).'}${how === 'undead' ? ' Most towns forbid undead.' : ''}</p>
        ${all.map((x) => { const m = M.byId(x.mon); return `<button class="mon-row" data-mon="${esc(x.mon)}"><span class="mon-level">${x.lvl}</span><span class="grow"><b>${esc(m.name)}</b><br><span class="muted small">HP ${esc(MK.bodyOf({ mon: x.mon, items: [] }).map((z) => `${z.label ? `${z.label} ` : ''}${z.maxHp}`).join(' · '))}</span></span><span class="small">${x.mp} MP</span></button>`; }).join('')}
        <p class="muted small">Up to ${how === 'instant' ? 'the lower of your Conjurer and Sorcerer levels' : 'your Conjurer level'}, ${MK.levelFor(b, how)}.</p>`;
      return;
    }
    const m = M.byId(g.mon); const need = MK.needs(b, o); const cost = MK.costOf(need); const why = MK.createBlock(b, o);
    const mat = (id) => B.book().gear.find((x) => x.id === id);
    const used = MK.countItems(g, o.items);
    const spots = g.items ? [...new Set(g.items.flatMap((x) => MK.places(g, x)))].sort((x, y) => !x - !y) : [];
    const body2 = MK.bodyOf({ mon: g.mon, items: o.items });
    body.innerHTML = `<div class="row spread"><h3>${esc(m.name)}</h3><button class="chip" data-back>Another one</button></div>
      ${body2.map((s) => { const v = MK.version(m, o, s.label); const p = v.parts[s.part]; return `<p class="small">${s.label ? `<b>${esc(s.label)}</b> · ` : ''}HP ${s.maxHp} · Accuracy ${signed(p.acc)} · Damage 2d${p.dmg ? signed(p.dmg) : ''} · Evasion ${signed(p.eva)} · Defense ${p.def}</p>`; }).join('')}
      <p class="muted small">Movement ${esc(MK.version(m, o).move)} · Weak Point: ${esc(MK.version(m, o).weakPoint)}</p>
      <h4>Material</h4>
      ${how === 'undead' ? `<div class="chip-row">${chip('data-corpse=""', `${esc(mat(g.mat).name)}, ${G(mat(g.mat).price)}`, !o.corpse)}${chip('data-corpse="1"', esc(g.corpse), o.corpse)}</div><p class="muted small">Used up either way.</p>`
    : `<div class="chip-row">${chip('data-adv=""', `Enchanted, ${G(mat(g.mat).price)}`, !o.adv)}${chip('data-adv="1"', `Strongly Enchanted, ${G(mat(g.adv).price)}`, o.adv)}</div><p class="muted small">${o.adv ? `${esc(mat(g.adv).name)}: comes back afterwards, unless the golem falls below 0 HP.` : `${esc(mat(g.mat).name)}: used up.`}</p>`}
      ${g.items ? `<h4>Enhancing Items <span class="muted small">${used} of ${g.max}</span></h4><p class="muted small">Chosen now, not later. They can be used again for the next golem.</p>
        ${spots.map((at) => `<details class="help" ${open.has(at) ? 'open' : ''} data-spot="${esc(at)}"><summary>${at ? esc(at) : spots.length > 1 ? 'The whole golem' : 'Choose'} <span class="muted small">${o.items.filter((y) => y.at === at).map((y) => esc(MK.itemById(y.i).name)).join(', ')}</span></summary>${g.items.filter((x) => MK.places(g, x).includes(at)).map(itemRow(g, at)).join('')}</details>`).join('')}
        ${o.items.some((y) => MK.itemById(y.i).types) ? `<label>The Quartz Disruptor resists<select data-type><option value="">Choose…</option>${MK.itemById('quartz-disruptor').types.filter((x) => !weakTo(m, x)).map((x) => `<option ${x === o.type ? 'selected' : ''}>${x}</option>`).join('')}</select></label>` : ''}` : ''}
      ${how === 'instant' ? '' : `<label>Its command<select data-cmd>${Object.entries(MK.COMMANDS).map(([k, [n]]) => `<option value="${k}" ${k === o.cmd ? 'selected' : ''}>${n}</option>`).join('')}</select></label><p class="muted small">${esc(MK.COMMANDS[o.cmd][1])}</p>`}
      <h4>What it takes</h4><ul class="small mk-needs"><li>${g.mp} MP</li>${need.map((x) => `<li>${esc(x.name)}${x.n > 1 ? ` ×${x.n}` : ''}: ${x.have >= x.n ? 'in your gear' : `${x.have ? `${x.have} in your gear, the rest bought for ` : 'bought for '}${G(x.price)}`}</li>`).join('')}</ul>
      ${why ? `<p class="warn small">${esc(why)}.</p>` : ''}
      <button class="wide primary" data-go ${why ? 'disabled' : ''}>Create ${esc(m.name)} (${g.mp} MP${cost ? `, ${G(cost)}` : ''})</button>`;
  };
  const open = new Set(['']);
  draw();
  body.addEventListener('toggle', (e) => { const d = e.target.dataset; if (d?.spot === undefined) return; if (e.target.open) open.add(d.spot); else open.delete(d.spot); }, true);
  body.addEventListener('change', (e) => {
    const d = e.target.dataset;
    if (d.item) o.items = e.target.checked ? [...o.items, { i: d.item, at: d.at }] : MK.without(o.items, d.item, d.at);
    if (d.type !== undefined) o.type = e.target.value;
    if (d.cmd !== undefined) o.cmd = e.target.value;
    if (!o.items.some((y) => MK.itemById(y.i).types)) o.type = '';
    draw();
  });
  body.addEventListener('click', async (e) => {
    const x = e.target.closest('button'); if (!x) return;
    e.stopPropagation();
    const d = x.dataset;
    if (d.mon) { o.mon = d.mon; el.scrollTop = 0; }
    if (d.back !== undefined) Object.assign(o, { mon: '', items: [], adv: false, type: '' });
    if (d.adv !== undefined) o.adv = !!d.adv;
    if (d.corpse !== undefined) o.corpse = !!d.corpse;
    if (d.go !== undefined) { await make(c, o, t); return; }
    draw();
  });
}
/** Whether a Weak Point is about this damage type; a Quartz Disruptor can't take that one (p. 416). */
const weakTo = (m, type) => type.split('/').some((x) => m.weakPoint.toLowerCase().includes(x.toLowerCase()));

async function make(c, o, t) {
  const g = MK.infoOf(o); const b = c.build; const name = M.byId(o.mon).name;
  const pays = await choosePay(c, { name: MK.HOW[o.how] }, g.mp);
  if (!pays) return;
  closeSheet();
  if (t) { try { F.instant(t.id, o, pays); } catch (e) { toast(e.message); } return; }
  U.pay(b, g.mp, pays);
  const bought = MK.costOf(MK.needs(b, o));
  MK.create(b, o);
  addLog('track', `${c.name} creates ${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`, [`${g.mp} MP${bought ? ` and ${G(bought)}` : ''}, one hour.`, o.items.length ? `With ${o.items.map((y) => `${MK.itemById(y.i).name}${y.at ? ` (${y.at})` : ''}`).join(', ')}.` : ''].filter(Boolean).join(' '));
  toast(`${name} is ready`);
  done(c);
}

// ---------- one creature ----------
export function openCreature(c, id) {
  const b = c.build;
  const el = sheet(MK.nameOf(MK.creature(b, id)), '<div data-body></div>');
  const body = el.querySelector('[data-body]');
  const draw = () => {
    const x = MK.creature(b, id); const m = M.byId(x.mon); const busy = inFight(c, id);
    if (!m) { body.innerHTML = '<p class="small">This creature is no longer in your library.</p><button class="wide" data-end>Remove it</button>'; return; }
    const v = MK.version(m, x);
    const back = x.goods.filter((y) => !y.adv || MK.matBack(x)).map((y) => B.itemOf(y.g).name);
    const lost = x.goods.filter((y) => y.adv && !MK.matBack(x)).map((y) => B.itemOf(y.g).name);
    const stones = MK.stoneCount(b);
    body.innerHTML = `
      ${busy ? '<p class="sf-note"><b>It is in the fight.</b> Change its HP there.</p>' : ''}
      ${x.state ? `<p class="warn">${x.state === 'gone' ? 'It was destroyed.' : 'Its minute is over.'}</p>` : x.old ? '<p class="warn small">A new day began since it was made. It lasts 24 hours, so its time ends at the hour it was made.</p>' : ''}
      ${MK.bodyOf(x).map((s) => { const p = MK.version(m, x, s.label).parts[s.part]; return `<div class="sf-foe"><span><b>${s.label ? esc(s.label) : 'HP'}</b> ${s.hp} / ${s.maxHp}<br><span class="muted small">${esc(p.attack)} ${signed(p.acc)}, 2d${p.dmg ? signed(p.dmg) : ''} · Evasion ${signed(p.eva)} · Defense ${p.def}</span></span>${busy || x.state ? '' : `<span class="sf-step"><button class="round" data-hp="-1" data-at="${esc(s.label)}" aria-label="Less HP" ${s.hp ? '' : 'disabled'}>−</button><button class="round" data-hp="1" data-at="${esc(s.label)}" aria-label="More HP" ${s.hp < s.maxHp ? '' : 'disabled'}>＋</button></span>`}</div>`; }).join('')}
      <p class="small">Initiative ${v.init ?? '—'} · Movement ${esc(v.move)} · Fortitude ${signed(m.fort)} · Willpower ${signed(m.will)}<br>Weak Point: ${esc(v.weakPoint)}</p>
      ${x.items.length ? `<p class="small">Enhancing Items: ${x.items.map((y) => esc(`${MK.itemById(y.i)?.name || y.i}${y.at ? ` (${y.at})` : ''}`)).join(', ')}</p>` : ''}
      ${x.how === 'instant' || x.state ? '' : `<label>Command<select data-cmd ${busy ? 'disabled' : ''}>${Object.entries(MK.COMMANDS).map(([k, [n]]) => `<option value="${k}" ${k === x.cmd ? 'selected' : ''}>${n}</option>`).join('')}</select></label><p class="muted small">${esc(MK.COMMANDS[x.cmd][1])} A new command takes a Command Stone (${stones ? `you have ${stones}, one is used up` : 'you have none'}) or the Command spell.</p>`}
      <details class="help"><summary>Skills</summary><p class="small">${richText(v.skills)}</p></details>
      ${m.desc ? `<details class="help"><summary>Description</summary><p class="small">${richText(m.desc)}</p></details>` : ''}
      <h4>When it is over</h4><p class="small">${back.length ? `You get back: ${esc(back.join(', '))}.` : 'Nothing comes back from it.'}${lost.length ? ` Lost, because it fell below 0 HP: ${esc(lost.join(', '))}.` : ''}</p>
      <button class="wide ${x.state ? 'primary' : ''}" data-end="1" ${busy ? 'disabled' : ''}>${x.state ? 'Clear it away' : 'Its time ends'}${back.length ? ', take those back' : ''}</button>
      ${back.length ? `<button class="wide" data-end="" ${busy ? 'disabled' : ''}>It had to be left behind</button>` : ''}`;
  };
  draw();
  body.addEventListener('change', (e) => {
    if (e.target.dataset.cmd === undefined) return;
    const used = MK.command(b, id, e.target.value);
    addLog('track', `${MK.nameOf(MK.creature(b, id))} has a new command: ${MK.COMMANDS[e.target.value][0]}`, used ? 'With a Command Stone.' : '');
    done(c); draw();
  });
  body.addEventListener('click', async (e) => {
    const x = e.target.closest('button'); if (!x) return;
    e.stopPropagation();
    if (x.dataset.hp) { const y = MK.creature(b, id); const s = MK.bodyOf(y).find((z) => z.label === x.dataset.at); MK.setHp(y, s.label, Math.min(s.maxHp, s.hp + +x.dataset.hp)); done(c); draw(); return; }
    if (x.dataset.end !== undefined) {
      const y = MK.creature(b, id); const name = MK.nameOf(y);
      if (!x.dataset.end && y.goods.length && !(await askConfirm(`Leave ${y.goods.map((z) => B.itemOf(z.g).name).join(', ')} behind for good?`, 'Leave it'))) return;
      const got = MK.dismiss(b, id, !!x.dataset.end);
      addLog('track', `${name} is no more`, got.length ? `${c.name} takes back ${got.join(', ')}.` : '');
      closeSheet(); toast(got.length ? `Back in the gear: ${got.join(', ')}` : `${name} is gone`); done(c);
    }
  });
}

// ---------- the familiar ----------
export function openFamiliar(c) {
  const b = c.build; const lv = MK.familiarLevel(b);
  let v = lv; let pick = !MK.familiar(b);
  const el = sheet(`${c.name}: familiar`, '<div data-body></div>');
  const body = el.querySelector('[data-body]');
  const facts = (f) => `Initiative ${f.init} · Movement ${esc(f.move)}<br>${esc(f.attack)} ${signed(f.acc)}, 2d${f.dmg ? signed(f.dmg) : ''} · Evasion ${signed(f.eva)} · Defense ${f.def} · ${f.maxMp ?? f.mp} MP`;
  const draw = () => {
    const f = MK.familiar(b);
    if (pick) {
      const cost = MK.familiarCost(v); const short = P.mpToPay(b) < cost && !U.stones(U.atHand(b)).length;
      body.innerHTML = `${lv === 2 ? `<div class="chip-row">${chip('data-v="1"', 'Familiar', v === 1)}${chip('data-v="2"', 'Familiar II', v === 2)}</div>` : ''}
        <p class="small">One hour and ${cost} MP. It stays until you cancel the contract.${f ? ` The ${esc(f.name.toLowerCase())} leaves, because you can have only one.` : ''}</p>
        ${short ? `<p class="warn small">Not enough MP.</p>` : ''}
        ${MK.forms(v).map((x) => `<button class="mon-row" data-form="${x.id}" ${short ? 'disabled' : ''}><span class="grow"><b>${esc(x.name)}</b><br><span class="muted small">${facts(x)}</span></span></button>`).join('')}
        ${f ? '<button class="wide" data-keep>Keep the one I have</button>' : ''}`;
      return;
    }
    const n = b.now.familiar; const m = MK.asMonster(f.id); const busy = inFight(c, 'familiar');
    body.innerHTML = `<h3>${esc(MK.familiarName(f))}</h3><p class="small">${facts(f)}</p>
      <div class="sf-foe"><span><b>MP</b> ${f.mp} / ${f.maxMp}<br><span class="muted small">Pays for your spells once your own MP run out. Comes back when you rest.</span></span><span class="sf-step"><button class="round" data-mp="-1" aria-label="Less MP" ${f.mp ? '' : 'disabled'}>−</button><button class="round" data-mp="1" aria-label="More MP" ${f.mp < f.maxMp ? '' : 'disabled'}>＋</button></span></div>
      <label class="toggle"><input type="checkbox" data-near ${n.away ? '' : 'checked'} ${busy ? 'disabled' : ''}><span>It touches you<br><span class="muted small">Then nobody can target it, and you can use its MP.</span></span></label>
      <h4>It was hit</h4><p class="muted small">It has no HP, so the damage goes to you.</p>
      <div class="row"><input type="number" inputmode="numeric" min="0" data-n placeholder="Damage" aria-label="Damage"><button data-hit="1">Physical</button><button data-hit="">Magic</button></div>
      <details class="help"><summary>Skills</summary><p class="small">${richText(m.skills)}</p></details>
      <div class="chip-row"><button class="chip" data-new>Call another one</button><button class="chip" data-cancel>Cancel the contract</button></div>`;
  };
  draw();
  body.addEventListener('change', (e) => { if (e.target.dataset.near === undefined) return; if (e.target.checked) delete b.now.familiar.away; else b.now.familiar.away = true; done(c); });
  body.addEventListener('click', async (e) => {
    const x = e.target.closest('button'); if (!x) return;
    e.stopPropagation();
    const d = x.dataset;
    if (d.v) v = +d.v;
    if (d.keep !== undefined) pick = false;
    if (d.new !== undefined) { if (inFight(c, 'familiar')) { toast('It is in the fight'); return; } pick = true; }
    if (d.mp) { const n = b.now.familiar; n.spent = Math.max(0, (n.spent || 0) - +d.mp); done(c); }
    if (d.hit !== undefined) {
      const n = num(body.querySelector('[data-n]').value, 0);
      if (!(n > 0)) { toast('Type an amount first'); return; }
      const f = MK.familiar(b); const lost = Math.max(0, n - (d.hit ? f.def : 0));
      const now = P.harm(b, lost); addLog('track', `${c.name} takes ${lost} damage from a hit on the ${f.name.toLowerCase()}`, `HP ${now.hp}/${now.maxHp}`);
      toast(`${c.name}: HP ${now.hp}/${now.maxHp}`); done(c);
    }
    if (d.cancel !== undefined) {
      if (inFight(c, 'familiar')) { toast('It is in the fight'); return; }
      const { name } = MK.familiar(b);
      if (!(await askConfirm(`Cancel the contract? The ${name.toLowerCase()} disappears.`, 'Cancel it'))) return;
      MK.release(b); addLog('track', `${c.name} lets the familiar go`); closeSheet(); done(c); return;
    }
    if (d.form) {
      const f = MK.forms(v).find((y) => y.id === d.form); const mp = MK.familiarCost(v);
      const pays = await choosePay(c, { name: v === 2 ? 'Familiar II' : 'Familiar' }, mp);
      if (!pays) return;
      closeSheet(); U.pay(b, mp, pays); MK.contract(b, f.id);
      addLog('track', `${c.name} calls a familiar: ${f.name}`, `${mp} MP, one hour.`); toast(`The ${f.name.toLowerCase()} is with you`); done(c); return;
    }
    draw();
  });
}

// ---------- in a fight ----------
/** Chips to bring creatures and a familiar into the fight, or take them out again. list: characters. */
export function companionRow(list, title = true) {
  if (!MK.data()) return '';
  const all = list.flatMap((c) => (c?.build ? F.companions(c).map((x) => ({ c, x })) : []));
  if (!all.length) return '';
  return `${title ? '<div class="small">Golems, undead and familiars</div>' : ''}<div class="chip-row">${all.map(({ c, x }) => chip(`data-act="mkJoin" data-id="${esc(c.id)}" data-x="${x.id}"`, `${x.on ? '✓ ' : ''}${esc(x.name)}${x.why ? ` <span class="small">${esc(x.why.toLowerCase())}</span>` : ''}`, x.on, x.why ? 'disabled' : '')).join('')}</div>
    ${all.some(({ x }) => x.id === 'familiar') ? `<p class="muted small">A familiar that stays with its master can't be targeted. Bring it in only to have it attack or go somewhere.</p>` : ''}`;
}
/** The same during a turn, with Instant Golem. */
export function turnRow(t) {
  const c = F.pcOf(t);
  if (!c?.build || !MK.data()) return '';
  const golem = MK.can(c.build, 'instant') ? `<button class="chip" data-act="mkInstant" data-id="${t.id}">🗿 Instant Golem</button>` : '';
  const row = companionRow([c], false);
  return row || golem ? `<details class="help"><summary>Golems, undead and familiars</summary>${row}${golem ? `<div class="chip-row">${golem}</div>` : ''}</details>` : '';
}
/** Creatures of this side that can't act yet, and why. */
export function waitNote() {
  const f = F.fight(); if (f.side !== 'pc') return '';
  const seen = new Set();
  return F.alive('pc').filter((t) => t.made && !t.acted && F.orderBlock(t) && !seen.has(t.group) && seen.add(t.group)).map((t) => `<p class="muted small">${esc(t.name.split(':')[0])}: ${esc(F.orderBlock(t))}.</p>`).join('');
}

/** The Library sends these spells here instead of rolling for them. Returns true when it did. */
export function castHere(c, e) {
  if (!MK.data() || !c?.build?.done) return false;
  const how = Object.keys(MK.HOW).find((k) => MK.HOW[k] === e.name);
  if (how === 'instant' && !F.fight()?.turn) { if (!MK.can(c.build, how)) return false; toast('Cast it in a fight, on your turn'); return true; }
  if (how && MK.can(c.build, how)) { openMake(c, how, how === 'instant' ? F.byId(F.fight().turn) : null); return true; }
  if (/^Familiar( II)?$/.test(e.name) && MK.familiarLevel(c.build)) { openFamiliar(c); return true; }
  return false;
}

export const actions = {
  mkMake: (el) => openMake(who(el.dataset.id), el.dataset.how),
  mkOpen: (el) => openCreature(who(el.dataset.id), el.dataset.x),
  mkFamiliar: (el) => openFamiliar(who(el.dataset.id)),
  mkJoin: (el) => F.toggleCompanion(who(el.dataset.id), el.dataset.x),
  mkInstant: (el) => { const t = F.byId(el.dataset.id); openMake(F.pcOf(t), 'instant', t); },
};
