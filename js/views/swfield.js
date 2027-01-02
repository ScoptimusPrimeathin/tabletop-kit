// =============================================================
// views/swfield.js — Geomancer, Tactician, Bard and Alchemist cards on the sheet
// -------------------------------------------------------------
// Qi, Aspects and random targets; Edge, Stratagems and Maneuvers.
// Rhythm, songs and pets. Rules live in ../swfield.js and ../swrhythm.js.
// =============================================================

import { ui, emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, sheet, closeSheet, askConfirm } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as L from '../swlibrary.js';
import * as D from '../swfield.js';
import * as R from '../swrhythm.js';
import { entryBody } from './swlibrary.js';
import { doCheck } from './swrolls.js';
import { alchemist } from './swcards.js';

const done = (c) => { B.touch(c); emit(); };
const chip = (act, label, more = '') => `<button class="chip" data-act="${act}" ${more}>${label}</button>`;
const entry = (id) => L.library().entries.find((e) => e.id === id);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const has = (b, cls) => b.classes[cls] && B.classByName(cls);
/** [class, what it counts, its card] */
const CARDS = [['Geomancer', 'Qi', (b) => geomancer(b)], ['Tactician', 'Edge', (b) => tactician(b)], ['Bard', 'Rhythm', (b) => bard(b)], ['Alchemist', 'Material Cards', (b) => alchemist(b, empty, endButton)]];
/** "Qi and Rhythm": what this character counts. */
export const fieldNames = (b) => CARDS.filter((x) => has(b, x[0])).map((x) => x[1]).join(', ').replace(/, ([^,]*)$/, ' and $1');

/** The cards, for the classes this character has. Nothing without the data for them. */
export function fieldCards(c) {
  const b = c.build;
  if (!L.library()) return '';
  return CARDS.filter((x) => has(b, x[0])).map((x) => x[2](b)).join('');
}
const endButton = (b) => (D.active(b) ? '<button class="wide" data-act="swdEnd">End of combat</button>' : '');
const empty = (cls, what) => `<p class="muted small">Nothing learned yet. ${chip('swbEdit', `Choose ${what}`, 'data-id="feats"')}</p>`;
/** One thing to use, opening to its full text. */
const usable = (e, why, act, label, off = !!why) => `<details class="ref"><summary><span class="row spread swb-buy"><span><b>${esc(L.mark(e))}${esc(e.name)}</b> <span class="muted small">${esc(e.rankText || e.cost || '')}${e.edge ? ` · ${e.edge} Edge` : ''}</span></span>
  <button class="chip ${off ? '' : 'primary'}" data-act="${act}" data-id="${esc(e.id)}" ${off ? 'disabled' : ''}>${label}</button></span><span class="small">${esc(e.sum)}</span>${why ? `<br><span class="muted small">${esc(why)}</span>` : ''}</summary>${entryBody(e)}</details>`;

function geomancer(b) {
  const geo = D.geograph(b);
  const f = D.field(b);
  if (!geo) return `<section class="card"><h3>Qi and Aspects</h3><p class="muted small">Put a Geograph in use to gather Qi. ${chip('swbEdit', 'Gear', 'data-id="gear"')}</p></section>`;
  const list = D.entries(b, 'Geomancer');
  const on = D.running(b);
  const limits = geo.geo.limit;
  return `<section class="card"><h3>Qi and Aspects</h3>
    <p class="small">${esc(geo.name)}, range ${geo.geo.range}m. ${f.up ? '<b>Deployed.</b> Only Limited Moves.' : 'Not deployed.'}</p>
    ${f.up ? `<div class="swd-qi">${D.QI.map((name, i) => `<div><span class="small">${name}</span> <b>${f.qi[i]}/${limits[i]}</b><div class="row"><button class="chip" data-act="swdQi" data-i="${i}" data-n="-1" aria-label="${name} Qi down">−</button><button class="chip" data-act="swdQi" data-i="${i}" data-n="1" aria-label="${name} Qi up">＋</button></div></div>`).join('')}</div>
      ${on.length ? `<h4>In effect</h4>${on.map((a) => `<p class="small"><b>${esc(a.e.name)}</b> with ${a.n} Qi<br>${esc(a.sum)}${a.e.type ? ` <span class="muted">(${esc(a.e.type)})</span>` : ''}</p>`).join('')}
        <div class="row"><label class="grow">In range, with you and every section<input type="number" inputmode="numeric" min="1" max="99" data-draft="swdCount" value="${esc(ui.drafts.swdCount ?? '')}" placeholder="How many?"></label><button data-act="swdTarget">🎲 Target</button></div>${f.hit ? `<p class="swd-hit"><b>${esc(f.hit)}</b></p>` : ''}
        <p class="muted small">At the end of each of your turns, all of them hit the same random target. You may cancel once you see who it is.</p>` : ''}
      <div class="row"><button class="grow primary" data-act="swdTurn">My next turn (+1 Qi each)</button><button class="grow" data-act="swdRetract">Retract</button></div>`
    : '<button class="primary wide" data-act="swdDeploy">Deploy the Geograph</button>'}
    ${list.length ? `<details class="help" ${f.up ? 'open' : ''}><summary>Aspects (${list.length})</summary>${list.map((e) => usable(e, D.aspectBlock(b, e), 'swdAspect', 'Use')).join('')}</details>` : empty('Geomancer', 'Aspects')}
    ${endButton(b)}</section>`;
}

function tactician(b) {
  const f = D.field(b);
  const list = D.entries(b, 'Tactician').filter((e) => e.id !== 'mane-tac-strategic-ingenuity');
  const area = D.area(b);
  const last = f.last && entry(f.last.id);
  const cur = f.cur && entry(f.cur.id);
  const kinds = [['stratagem', 'Stratagems'], ['maneuver', 'Maneuvers']];
  return `<section class="card"><h3>Edge and Stratagems</h3>
    ${D.insignia(b).length ? '' : `<p class="warn small">Stratagems and Maneuvers need a Strategist Insignia in use. ${chip('swbEdit', 'Gear', 'data-id="gear"')}</p>`}
    <div class="row spread"><span>Edge <b>${D.edge(b)}</b>${area ? ` <span class="muted small">· Commanding area ${area}m</span>` : ''}</span><span class="row"><button class="chip" data-act="swdEdge" data-n="-1" aria-label="Edge down">−</button><button class="chip" data-act="swdEdge" data-n="1" aria-label="Edge up">＋</button></span></div>
    ${D.edgeItems(b).map(({ item, done: d }) => `<button class="chip" data-act="swdItem" data-id="${esc(item.id)}" ${d ? 'disabled' : ''}>${esc(item.name)}: +${item.edge.n} Edge${d ? ' (used)' : ''}</button>`).join(' ')}
    <p class="small">${cur ? `This round: <b>${esc(cur.name)}</b> (${esc(cur.rankText)}).` : last ? `Last round: <b>${esc(last.name)}</b> (${esc(last.rankText)}).` : 'The first Stratagem has to be rank 1.'}${(f.man || []).length ? `<br>Maneuvers this round: ${f.man.map((id) => esc(entry(id)?.name || '')).join(', ')}` : ''}${D.famedFree(b) && last && !cur ? '<br><span class="muted">Your famed insignia can keep the rank through one change of type.</span>' : ''}</p>
    <button class="wide ${cur ? 'primary' : ''}" data-act="swdRound">Next round</button>
    ${list.length ? kinds.map(([kind, name]) => { const of = list.filter((e) => e.kind === kind); return of.length ? `<details class="help" open><summary>${name} (${of.length})</summary>${of.map((e) => usable(e, D.orderBlock(b, e), 'swdOrder', 'Use')).join('')}</details>` : ''; }).join('') : empty('Tactician', 'Stratagems and Maneuvers')}
    ${endButton(b)}</section>`;
}

function bard(b) {
  const f = D.field(b); const now = R.have(b);
  const list = R.songs(b); const own = R.instruments(b); const g = R.played(b);
  const pet = R.petSong(b); const song = f.song && list.find((e) => e.id === f.song);
  const sign = (i) => L.RHYTHM[i][0];
  const sv = (R.check(b)?.sv || 0) + R.penalty(b);
  const row = (e) => {
    const cost = R.show(R.needs(b, e)); const why = R.block(b, e);
    const line = e.kind === 'finale' ? { ...e, rankText: `costs ${cost}` } : { ...e, rankText: `+${e.base}${e.extra ? `, from ${R.flourish(b, e)} also +${e.extra}` : ''}` };
    return usable(line, why || (cost && e.kind !== 'finale' && !R.enough(b, e) ? `No effect yet: needs ${cost}. Playing it still builds Rhythm` : ''), 'swdPlay', '🎲 Play', !!why);
  };
  const kinds = [['spellsong', 'Spellsongs'], ['finale', 'Finales']];
  return `<section class="card" id="rhythm"><h3>Rhythm</h3>
    <div class="swd-qi">${R.NAMES.map((name, i) => `<div><span class="small">${name}</span><br><b>${esc(sign(i))} ${now[i]}</b><div class="row"><button class="chip" data-act="swdRhythm" data-i="${i}" data-n="-1" aria-label="${name} Rhythm down">−</button><button class="chip" data-act="swdRhythm" data-i="${i}" data-n="1" aria-label="${name} Rhythm up">＋</button></div></div>`).join('')}</div>
    ${f.said ? `<p class="swd-hit"><b>${esc(f.said)}</b></p>` : ''}
    ${song ? `<p class="small">Playing <b>${esc(song.name)}</b> until your next turn.</p>` : ''}
    ${R.petCan(b) ? `<button class="wide" data-act="swdPet">🐸 A pet joins in and carries it on <span class="muted small">(${esc(song.pet)})</span></button>` : ''}
    ${pet ? `<div class="row spread"><span class="small">🐸 A pet carries on <b>${esc(pet.name)}</b></span>${chip('swdPet', 'Stop it')}</div>` : ''}
    ${b.now?.pets ? `<p class="muted small">Songs joined by pets today: ${b.now.pets}. Each pet can join 3 a day, for up to 3 minutes (18 rounds).</p>` : ''}
    <button class="wide ${R.holds(b) ? 'primary' : ''}" data-act="swdBeat">My next turn <span class="small">${R.holds(b) ? '(Rhythm holds)' : '(no song playing: −1 each)'}</span></button>
    ${R.made(b).length ? `<div class="chip-row">${R.made(b).map((m) => chip('swdMade', `${esc(m.name)}, ${m.what}: +${esc(sign(m.kind))}1`, `data-i="${m.kind}"`)).join('')}</div>` : ''}
    ${own.length ? `<label>Instrument<select data-swb="instrument"><option value="">A plain one</option>${own.map((x) => `<option value="${esc(x.uid)}" ${x === g ? 'selected' : ''}>${esc(B.itemOf(x).name)}</option>`).join('')}</select></label>` : ''}
    ${g?.id === 'fabled-lute' ? `<label>Which lute<select data-swb="lute"><option value="">Choose…</option>${['Passion', 'Peace', 'Elegance'].map((n, i) => `<option value="${i}" ${String(g.lute) === String(i) ? 'selected' : ''}>Lute of ${n}: ${esc(sign(i))} costs 1 less</option>`).join('')}</select></label>` : ''}
    <p class="muted small">Performance ${SW.signed(sv)}${R.penalty(b) ? ` with the −4 of ${esc(B.itemOf(g).name)}, which can't play a melody` : ''}. Playing is a Major Action and allows only a Limited Move. Changed a roll afterwards? Set Rhythm right with − and ＋.</p>
    ${list.length ? kinds.map(([kind, name]) => { const of = list.filter((e) => e.kind === kind); return of.length ? `<details class="help" open><summary>${name} (${of.length})</summary>${of.map(row).join('')}</details>` : ''; }).join('') : empty('Bard', 'Spellsongs and Finales')}
    ${endButton(b)}</section>`;
}

// ---------- taps ----------
const me = () => SW.pc();
export const actions = {
  swdDeploy: () => { const c = me(); D.deploy(c.build); done(c); },
  swdRetract: async () => { const c = me(); if (D.running(c.build).length && !(await askConfirm('Retract the Geograph? All Qi is lost and every Aspect ends.', 'Retract'))) return; D.retract(c.build); done(c); },
  swdTurn: () => { const c = me(); D.nextTurn(c.build); done(c); },
  swdQi: (el) => { const c = me(); D.addQi(c.build, +el.dataset.i, +el.dataset.n); done(c); },
  swdAspect: (el, ev) => {
    ev?.preventDefault();
    const c = me(); const e = entry(el.dataset.id);
    const pay = (n) => {
      if (!D.useAspect(c.build, e, n)) return;
      addLog('track', `${c.name}: ${e.name} with ${n} Qi`, D.filled(e.sum, n));
      closeSheet(); done(c);
    };
    const most = D.mostQi(c.build, e);
    if (most <= e.min) { pay(e.min); return; }
    const box = sheet(e.name, `<p class="small">How much Qi goes into it? You pay once, and it stays until the Geograph is retracted.</p>${Array.from({ length: most - e.min + 1 }, (_, i) => e.min + i).map((n) => `<button class="wide" data-n="${n}">${n} Qi <span class="muted small">${esc(D.filled(e.sum, n))}</span></button>`).join('')}`);
    box.addEventListener('click', (x) => { const t = x.target.closest('[data-n]'); if (t) pay(+t.dataset.n); });
  },
  swdTarget: () => {
    const c = me(); const n = SW.num(ui.drafts.swdCount, 0);
    if (!(n >= 1 && n <= 99)) { toast('Type how many characters are in range, with yourself'); return; }
    const got = D.targets(c.build, Math.floor(n));
    const text = `${got.length > 1 ? 'Targets' : 'Target'}: number ${got.join(' and ')} of ${Math.floor(n)}`;
    addLog('dice', `${c.name}, Aspects. ${text}`, D.running(c.build).map((a) => `${a.e.name}: ${a.sum}`).join('\n'));
    D.setHit(c.build, text); done(c);
  },
  swdEdge: (el) => { const c = me(); D.addEdge(c.build, +el.dataset.n); done(c); },
  swdItem: (el) => { const c = me(); D.useEdgeItem(c.build, el.dataset.id); done(c); },
  swdOrder: (el, ev) => {
    ev?.preventDefault();
    const c = me(); const e = entry(el.dataset.id); const b = c.build;
    if (!D.order(b, e)) return;
    addLog('track', `${c.name}: ${e.name}`, `${e.sum}. ${plural(D.edge(b), 'point')} of Edge`);
    done(c);
  },
  swdRhythm: (el) => { const c = me(); R.add(c.build, [0, 1, 2].map((i) => (i === +el.dataset.i ? +el.dataset.n : 0))); done(c); },
  swdMade: (el) => { const c = me(); R.add(c.build, [0, 1, 2].map((i) => +(i === +el.dataset.i))); done(c); },
  swdBeat: () => { const c = me(); R.nextTurn(c.build); done(c); },
  swdPet: () => { const c = me(); if (R.petSong(c.build)) R.petStop(c.build); else if (R.petCan(c.build)) R.petStart(c.build); done(c); },
  swdPlay: (el, ev) => {
    ev?.preventDefault();
    const c = me(); const b = c.build; const e = entry(el.dataset.id); const k = R.check(b);
    if (!k || R.block(b, e)) return;
    const r = doCheck(`${e.name}: Performance`, k.sv, k.kind, { mod: R.penalty(b) });
    const { text, horn } = R.perform(b, e, r);
    addLog('track', `${c.name}: ${e.name}`, `${text} Now ${R.show(R.have(b)) || 'no Rhythm'}`);
    done(c);
    if (!horn.length) return;
    const box = sheet('Horn of the Muse', `<p class="small">One more Rhythm of a kind this song makes:</p>${horn.map((i) => `<button class="wide" data-i="${i}">${esc(L.RHYTHM[i][0])}1 ${R.NAMES[i]}</button>`).join('')}`);
    box.addEventListener('click', (x) => { const t = x.target.closest('[data-i]'); if (t) { closeSheet(); actions.swdMade(t); } });
  },
  swdRound: () => { const c = me(); D.nextRound(c.build); done(c); },
  swdEnd: () => { const c = me(); D.endCombat(c.build); toast('Everything built up is back to 0'); done(c); },
};
