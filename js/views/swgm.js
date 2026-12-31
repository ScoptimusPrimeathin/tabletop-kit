// =============================================================
// views/swgm.js — be your own GM: Target Numbers and bonuses in words,
// trying a check again, falling, breaking things (v0.8.78). Rules in
// ../swgm.js. What you pick goes into the fields of the Checks card.
// =============================================================

import { ui, emit, save } from '../state.js';
import { addLog } from '../log.js';
import { esc, sheet, closeSheet, toast } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as P from '../swplay.js';
import * as K from '../swchecks.js';
import * as G from '../swgm.js';
import { of } from './swchecks.js';
import { doCheck, show } from './swrolls.js';

const { signed, num } = SW;
const minus = (n) => signed(n).replace('-', '−');
const pressed = (on) => `aria-pressed="${!!on}" class="chip ${on ? 'primary' : ''}"`;
const blank = (x) => String(x ?? '').trim() === '';

// ---------- the Checks card ----------
export function helpRow() {
  const any = !blank(ui.drafts.swTarget) || !blank(ui.drafts.swMod) || ui.swRush;
  return `<div class="chip-row"><button class="chip" data-act="gmHelp">⚖️ How hard is it?</button>${ui.swRush ? `<span class="chip gm-rush">⏩ Rushing the next check</span>` : ''}${any ? '<button class="chip ghost" data-act="gmClear">Clear</button>' : ''}</div>`;
}
export const moreRow = () => `<div class="chip-row"><button class="chip" data-act="gmFall">🪂 A fall</button>${G.structures() ? '<button class="chip" data-act="gmBreak">🔨 Break something</button>' : ''}</div>`;

/** Roll a check by name with the fields of the card. Rushing counts once. */
export function rollSkill(k) {
  const skill = G.first(k.name, ui.swRush || 0);
  const target = blank(ui.drafts.swTarget) ? null : num(ui.drafts.swTarget);
  ui.swRush = 0;
  rollWith(k.name, k.sv, num(ui.drafts.swMod), target, skill);
}
function rollWith(name, sv, mod, target, skill) {
  doCheck(name, sv, 'check', { mod: mod + G.RUSH * skill.rush, target, skill: { ...skill, plain: mod } });
}

// ---------- how hard is it ----------
function openHelp() {
  const c = SW.pc();
  const s = { name: '', tn: blank(ui.drafts.swTarget) ? null : num(ui.drafts.swTarget), on: [], own: 0, far: {}, rush: 0 };
  const el = sheet('How hard is it?', '');
  el.classList.add('gm-sheet');
  const body = el.querySelector('.sheet-body');
  const list = () => G.circumstances(s.name);
  const total = () => s.own + list().filter(([n]) => s.on.includes(n)).reduce((n, [, x]) => n + x, 0) + (G.FAR[s.name] || []).reduce((n, f) => n + (s.far[f.id] ? G.farther(f, s.far[f.id]) : 0), 0);
  const draw = () => {
    const all = list();
    const n = total(); const most = s.name ? G.canRush(s.name, 9) : 0;
    const k = s.name && of(c, s.name);
    const need = s.tn == null || !k ? null : s.tn - k.sv - n - G.RUSH * s.rush;
    body.innerHTML = `<label>Which check?<select id="gm-name"><option value="">Any check</option>${Object.keys(K.SKILLS).sort().map((x) => `<option ${x === s.name ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <h3>Target Number</h3>${G.usual(s.name) ? `<p class="muted small">Usually ${G.usual(s.name)} for this check. What makes it harder is below.</p>` : ''}
      <div class="gm-hard">${G.HARD.map(([t, w]) => `<button data-tn="${t}" aria-pressed="${s.tn === t}"><b>${t}</b><span>${esc(w)}</span></button>`).join('')}</div>
      <h3>What helps or hinders?</h3>
      ${G.FAR[s.name] ? `<div class="sw-fields">${G.FAR[s.name].map((f) => `<label>${f.name} in ${f.unit}<input type="number" inputmode="numeric" min="0" data-far="${f.id}" value="${s.far[f.id] ?? ''}" placeholder="${f.now}"></label>`).join('')}</div>` : ''}
      <div class="chip-row">${all.map(([x, v]) => `<button ${pressed(s.on.includes(x))} data-on="${esc(x)}">${esc(x)} ${minus(v)}</button>`).join('')}</div>
      <p class="small">Anything else:</p><div class="chip-row">${[...G.WEIGHT].reverse().map(([v, w]) => `<button ${pressed(s.own === -v)} data-own="${-v}" aria-label="${w} disadvantage">−${v}</button>`).join('')}${G.WEIGHT.map(([v, w]) => `<button ${pressed(s.own === v)} data-own="${v}" aria-label="${w} advantage">+${v}</button>`).join('')}</div>
      <p class="muted small">1 slight, 2 clear, 3 strong, 4 overwhelming. Metal armor and missing Scout's Tools are counted by the app already.</p>
      ${s.name ? `<h3>Time</h3>${most ? `<div class="chip-row">${Array.from({ length: most + 1 }, (_, i) => `<button ${pressed(s.rush === i)} data-rush="${i}">${G.TIMES[G.takes(s.name) - i]}${i ? ` ${minus(G.RUSH * i)}` : ''}</button>`).join('')}</div>${s.rush && s.name === 'Disable Device' ? '<p class="warn small">Rushing a trap sets it off when you fail.</p>' : ''}` : `<p class="small">${G.takes(s.name) == null ? 'Happens in an instant.' : `Takes ${G.TIMES[G.takes(s.name)]}, which can't be shorter.`}</p>`}` : ''}
      <div class="gm-foot"><span><b>${s.tn == null ? 'No Target Number' : `Target Number ${s.tn}`}</b>${n + G.RUSH * s.rush ? ` · ${minus(n + G.RUSH * s.rush)}` : ''}<br><span class="muted small">${k?.no ? esc(k.no) : k ? `${esc(c.name)} ${minus(k.sv)}${need == null ? '' : `, needs ${need <= 3 ? 'anything but double 1s' : need > 11 ? 'double 6s' : `${need} or more`} on the dice`}` : 'For the next checks you roll'}</span></span>
        <span>${s.name ? `<button data-use>Only fill in</button><button class="primary" data-roll ${k && !k.no ? '' : 'disabled'}>🎲 Roll</button>` : '<button class="primary" data-use>Use these</button>'}</span></div>`;
  };
  draw();
  el.addEventListener('change', (e) => {
    if (e.target.id !== 'gm-name') return;
    s.name = e.target.value; s.far = {}; s.rush = 0;
    s.on = s.on.filter((n) => list().some(([x]) => x === n));
    if (G.usual(s.name)) s.tn = G.usual(s.name);
    draw();
  });
  el.addEventListener('input', (e) => { // only the foot, so that the field keeps the keyboard
    const f = e.target.dataset.far;
    if (!f) return;
    s.far[f] = num(e.target.value);
    const { value } = e.target; draw();
    const again = el.querySelector(`[data-far="${f}"]`); again.focus(); again.value = ''; again.value = value;
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const x = b.dataset;
    if (x.tn) s.tn = s.tn === +x.tn ? null : +x.tn;
    else if (x.on) {
      const mine = list().find(([n]) => n === x.on);
      s.on = s.on.includes(x.on) ? s.on.filter((n) => n !== x.on) : [...s.on.filter((n) => !mine[2] || list().find(([y]) => y === n)?.[2] !== mine[2]), x.on];
    } else if (x.own) s.own = s.own === +x.own ? 0 : +x.own;
    else if (x.rush) s.rush = +x.rush;
    else if ('roll' in x) {
      const k = of(c, s.name);
      closeSheet(); rollWith(s.name, k.sv, total(), s.tn, G.first(s.name, s.rush)); return;
    } else if ('use' in x) {
      ui.drafts.swTarget = s.tn ?? ''; ui.drafts.swMod = total() || ''; ui.swRush = s.rush;
      closeSheet(); emit(); return;
    } else return;
    draw();
  });
}

// ---------- trying again ----------
function openAgain() {
  const k = ui.results.swordworld?.check; if (!k?.skill) return;
  const ways = G.again(k.skill);
  if (ways.no) { toast(ways.no); return; }
  const note = G.caution(k.skill.name);
  const el = sheet(`${k.name}: try again`, `${note ? `<p>${esc(note)}</p>` : ''}
    ${ways.map((w, i) => `<button class="wide gm-way" data-i="${i}"><b>${esc(w.name)}</b> <span class="gm-time">${G.TIMES[w.skill.step]}</span><br><span class="small">${esc(w.what)}</span></button>`).join('')}
    <p class="muted small">This is for the same character. Somebody else who tries it starts with the usual time.</p>`);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    closeSheet();
    rollWith(k.name, k.opts.sv, k.skill.plain ?? k.skill.mod, k.opts.target, ways[+b.dataset.i].skill);
  });
}

// ---------- falling ----------
function openFall() {
  const c = SW.pc(); const s = { m: '', on: [], limp: false };
  const el = sheet('A fall', '');
  const body = el.querySelector('.sheet-body');
  const foot = () => { const x = G.fall(num(s.m), s.on); return s.m ? `<b>${x.n} damage</b> <span class="muted small">(${x.m} m × 3), before Tumble and Defense</span>` : '<span class="muted small">Type how far down it goes.</span>'; };
  const draw = () => {
    body.innerHTML = `<label>How far down, in metres<input type="number" inputmode="decimal" min="0" id="gm-m" value="${esc(s.m)}"></label>
      <div class="chip-row">${G.LANDINGS.map(([id, n, x]) => `<button ${pressed(s.on.includes(id))} data-land="${id}">${n} ${minus(x)} m</button>`).join('')}</div>
      <label class="toggle"><input type="checkbox" id="gm-limp" ${s.limp ? 'checked' : ''}> Unconscious, so no Tumble check</label>
      <p id="gm-sum">${foot()}</p>
      <button class="wide primary" data-go>🎲 ${s.limp ? `Damage for ${esc(c.name)}` : `Tumble for ${esc(c.name)}`}</button>
      <p class="muted small">After a failed Climb check you fall half the height you tried, rounded up. In a fight, use the button Physical hit on the character instead, with the number above minus the Tumble check.</p>`;
  };
  draw();
  el.addEventListener('input', (e) => { if (e.target.id === 'gm-m') { s.m = e.target.value; el.querySelector('#gm-sum').innerHTML = foot(); } });
  el.addEventListener('change', (e) => { if (e.target.id === 'gm-limp') { s.limp = e.target.checked; draw(); } });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.land) { const id = b.dataset.land; s.on = s.on.includes(id) ? s.on.filter((x) => x !== id) : [...s.on, id]; draw(); return; }
    if (!('go' in b.dataset)) return;
    if (!(num(s.m) > 0)) { toast('Type how far down it goes'); return; }
    const x = G.fall(num(s.m), s.on); const r = G.land(c, x, s.limp);
    closeSheet();
    show({
      label: 'Fall', big: r.n, answer: '', good: !r.n,
      lines: [`${x.m} metres × 3 = ${x.n}`, ...(r.roll ? [`Tumble [${r.roll.dice.join(', ')}] ${signed(r.k?.sv || 0)}${SW.tiredText(r.roll)} = −${r.roll.value}${r.roll.auto === 'failure' ? `, double 1s, +${SW.XP_PER_FAIL} XP` : ''}`] : ['No Tumble check']), `− ${r.def} Defense = ${r.n}`],
      hurt: c.build?.done && r.n ? { pc: c.id, name: c.name, n: r.n } : null,
    });
    emit();
  });
}

// ---------- breaking things ----------
function openBreak() {
  const c = SW.pc(); const { list, src } = G.structures();
  const arms = G.tools(c);
  const s = { id: '', left: 0, round: 0, arm: 0, crits: false, pierce: false, bonus: '', lines: [] };
  const el = sheet('Break something', '');
  const body = el.querySelector('.sheet-body');
  const it = () => list.find((x) => x.id === s.id);
  const size = (cm) => (cm >= 100 ? `${cm / 100} m` : `${cm} cm`);
  const draw = () => {
    const x = it(); const a = arms[s.arm];
    if (!x) {
      body.innerHTML = `${[...new Set(list.map((y) => y.of))].map((g) => `<h3>${esc(g)}</h3>${list.filter((y) => y.of === g).map((y) => `<button class="mon-row" data-id="${esc(y.id)}"><span class="grow"><b>${esc(y.name)}</b> <span class="muted small">${size(y.cm)} thick</span></span><span class="small">Defense ${y.def} · HP ${y.hp}</span></button>`).join('')}`).join('')}<p class="muted small">Usual numbers, change them as you see fit: a gate can be thicker than this. ${esc(src)}</p>`;
      return;
    }
    const no = a && !G.canCrit(x, a);
    body.innerHTML = `<div class="row spread"><b>${esc(x.name)}</b><button class="chip" data-back>Something else</button></div>
      <div class="swp-line"><b>HP</b><span class="swp-num">${s.left} / ${x.hp}</span><span class="swp-bar"><span style="width:${Math.max(0, s.left / x.hp) * 100}%"></span></span></div>
      <p class="small">Defense ${x.def}, or ${G.hardness(x, { magic: true })} against magic. No criticals: ${esc(x.nocrit.join(', '))}.${x.ice ? ' Fire counts more, water and ice do nothing.' : ''}</p>
      ${s.left ? `${arms.length ? `<p class="small">${esc(c.name)} attacks with:</p><div class="chip-row">${arms.map((y, i) => `<button ${pressed(i === s.arm)} data-arm="${i}">${esc(y.w.name)}</button>`).join('')}</div>
      <div class="chip-row"><button ${pressed(s.pierce)} data-tick="pierce">Armor Piercer</button><button ${pressed(s.crits)} data-tick="crits">Lethal Strike III</button></div>
      ${no && !s.crits ? '<p class="muted small">This weapon gets no criticals here.</p>' : ''}
      <button class="wide primary" data-hit>🎲 Attack it (10 seconds)</button>` : ''}
      <details class="help" ${arms.length ? '' : 'open'}><summary>A spell, a gun or somebody else</summary><label>Damage<input type="number" inputmode="numeric" min="0" id="gm-dmg"></label><div class="chip-row"><button class="chip" data-hurt="">Physical</button><button class="chip" data-hurt="magic">Magic</button>${x.ice ? '<button class="chip" data-hurt="fire">Magic, fire</button>' : ''}</div></details>`
    : `<p class="sf-good"><b>It breaks after ${s.round * 10 >= 60 ? `${Math.floor(s.round / 6)} min ${(s.round % 6) * 10} s` : `${s.round * 10} seconds`}.</b></p>${/chest/i.test(x.name) ? '<p class="small">Whatever is fragile inside may be broken too. You decide.</p>' : ''}`}
      ${s.lines.map((l) => `<p class="small">${esc(l)}</p>`).join('')}`;
  };
  const done = (r, who) => {
    s.round += 1;
    s.left = Math.max(0, s.left - r.n);
    s.lines.unshift(`${s.round}. ${who}: ${r.dice ? `${r.dice}, ` : ''}${r.lines.join(', ')}`);
    if (!s.left) addLog('dice', `${it().name} breaks after ${s.round * 10} seconds`, [...s.lines].reverse().join('\n'));
    draw();
  };
  draw();
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.id) { Object.assign(s, { id: d.id, left: list.find((y) => y.id === d.id).hp, round: 0, lines: [] }); body.scrollTop = 0; draw(); } else if ('back' in d) { s.id = ''; draw(); } else if (d.arm) { s.arm = +d.arm; draw(); } else if (d.tick) { s[d.tick] = !s[d.tick]; draw(); } else if ('hit' in d) { done(G.strike(c, it(), arms[s.arm], s), arms[s.arm].w.name); save('swPlay'); emit(); } else if ('hurt' in d) {
      const n = num(el.querySelector('#gm-dmg').value);
      if (!(n > 0)) { toast('Type the damage first'); return; }
      done(G.hurt(it(), n, { magic: !!d.hurt, type: d.hurt === 'fire' ? 'Fire' : '' }), d.hurt ? 'Magic' : 'Physical');
    }
  });
}

export const actions = {
  gmHelp: () => openHelp(),
  gmClear: () => { ui.drafts.swTarget = ui.drafts.swMod = ''; ui.swRush = 0; emit(); },
  gmAgain: () => openAgain(),
  gmFall: () => openFall(),
  gmBreak: () => openBreak(),
  gmHurt: () => {
    const { hurt } = ui.results.swordworld; const c = SW.play().pcs.find((x) => x.id === hurt.pc);
    if (!c?.build || hurt.done) return;
    P.harm(c.build, hurt.n); const v = P.vitals(c.build);
    addLog('track', `${c.name}: ${hurt.n} damage from a fall, HP ${v.hp}/${v.maxHp}`);
    hurt.done = true; B.touch(c); save('swPlay'); emit();
  },
};
