// =============================================================
// views/swstory.js — story creation, and the roleplay bonus
// -------------------------------------------------------------
// One long page: type, race, a rolled life, gear, then "Make this
// character". Rules live in ../swstory.js. Also the small buttons
// for names and personality, and the card for Sword's Grace.
//
// Drop-downs use data-sty="name" and are handled in onChange().
// =============================================================

import { save, emit } from '../state.js';
import { addLog } from '../log.js';
import { esc, toast, sheet, closeSheet, askConfirm } from '../ui.js';
import * as SW from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as S from '../swstory.js';
import { on } from '../swbooks.js';

const G = (n) => `${Number(n).toLocaleString('en-US')}G`;
const option = (value, label, on) => `<option value="${esc(value)}" ${on ? 'selected' : ''}>${esc(label)}</option>`;
const draft = () => SW.pc().build.story;
const span = (r) => (r[0] === r[1] ? r[0] : `${r[0]}–${r[1]}`);
const goTop = () => { document.getElementById('main').scrollTop = 0; };
/** Change the draft, save and redraw. */
const edit = (fn) => (el) => { fn(draft(), el); save('swPlay'); emit(); };
/** Text boxes: add a line instead of replacing what is there. */
const addLine = (old, line) => [String(old || '').trim(), line].filter(Boolean).join('\n');

/** The way in, shown in the builder. */
export function storyEntry(b) {
  if (!S.tables() || b.done || !(S.offered() || b.story)) return '';
  return `<section class="card"><h3>${b.story ? 'Life story' : 'Roll a life story instead?'}</h3>
    <p class="muted small">${b.story ? 'This character came from a life story. You can go back to it, but making it again replaces the sheet.' : 'Pick a type and a race, roll their childhood and youth, and get a finished level 2 or level 4 adventurer. You can reroll or choose anything.'}</p>
    <button class="wide" data-act="styOpen">🎲 ${b.story ? 'Back to the life story' : 'Start with a life story'}</button></section>`;
}

// =============================================================
// The page
// =============================================================
export function storyPage(c) {
  const s = draft();
  const t = S.typeOf(s);
  const ready = t && s.race && (!S.magicOptions(s).length || s.magic);
  const left = S.missing(s);
  return `<section class="card"><div class="row spread"><h3>${esc(c.name)}: life story</h3><button class="chip" data-act="renamePc">Rename</button></div>
    <div class="segmented">${[2, 4].map((n) => `<button class="${s.level === n ? 'on' : ''}" data-act="styLevel" data-id="${n}">Start at level ${n}</button>`).join('')}</div>
    <button class="chip" data-act="swbStep" data-id="race">Use the step-by-step builder</button></section>
  ${typeCard(s, t)}
  ${t ? raceCard(s, t) : ''}
  ${ready ? lifeCard(s) : ''}
  ${ready && S.childRow(s) ? scoreCard(s) : ''}
  ${ready && s.level === 4 && S.childRow(s) ? fourCard(s) : ''}
  ${ready && S.childRow(s) ? gearCard(s) : ''}
  ${ready ? `<section class="card">${left.length ? `<h3>Left to do</h3>${left.map((x) => `<p class="warn small">${esc(x)}</p>`).join('')}` : ''}
    ${!left.length && S.blanks(s).length ? '<p class="muted small">Parts of the story are still open. You can leave them out.</p>' : ''}
    <button class="primary wide" data-act="styMake" ${left.length ? 'disabled' : ''}>Make this character</button>
    <p class="muted small">Fills in the character sheet. You can change everything afterwards.</p></section>` : ''}`;
}

function typeCard(s, t) {
  const list = S.CATEGORIES.map(([cat, name]) => `<h4>${name}</h4>${S.allTypes().filter((x) => x.cat === cat).map((x) => `<button class="mon-row ${x.id === s.type ? 'swb-on' : ''}" data-act="styType" data-id="${esc(x.id)}">
    <span class="grow"><b>${x.id === s.type ? '✓ ' : ''}${esc(x.name)}</b> <span class="muted small">${esc(classLine(x))}</span><br><span class="muted small">${esc(x.about || '')}</span></span></button>`).join('')}`).join('');
  return `<section class="card"><h3>1. Type${t ? `: ${esc(t.name)}` : ''}</h3>
    ${t ? `<p class="muted small">${esc(classLine(t))}</p><details class="help"><summary>Change type</summary>${list}</details>` : `<p class="muted small">What the character is good at. It sets the main class.</p>${list}`}</section>`;
}
const classLine = (t) => `${t.mains ? t.mains.map((m) => `${m[0]} ${m[1]}`).join(' or ') : t.primary.join(' ')}${t.sub ? `, ${t.sub.options.length > 1 ? 'a wizard class' : t.sub.options[0]} ${t.sub.lvl}` : ''}, ${[...new Set((t.mains || [[0, 0, t.xp]]).map((m) => m[2].toLocaleString('en-US')))].join(' or ')} XP left`;

function raceCard(s, t) {
  const magic = S.magicOptions(s);
  const mains = S.mainOptions(s);
  const r = S.raceRow(s);
  return `<section class="card"><h3>2. Race${r ? `: ${esc(B.raceById(s.race)?.name)}` : ''}</h3>
    <div class="chip-row">${S.racesOf(s).map((x) => `<button class="chip ${x.race === s.race ? 'primary' : ''}" data-act="styRace" data-id="${esc(x.race)}">${esc(B.raceById(x.race)?.name || x.race)}</button>`).join('')}</div>
    ${r ? `<p class="muted small">Skill ${r.base[0]} · Body ${r.base[1]} · Mind ${r.base[2]} · ${esc(B.raceById(s.race).abilities.map((a) => a.name).join(', '))}</p>` : '<p class="muted small">These races suit the type.</p>'}
    ${mains.length ? `<label>Main class<select data-sty="main">${mains.map((m) => option(m, m, m === t.primary[0])).join('')}</select></label>` : ''}
    ${s.race && magic.length ? `<label>Wizard class<select data-sty="magic">${option('', 'Choose…', !s.magic)}${magic.map((m) => option(m, m, m === s.magic)).join('')}</select></label>` : ''}
    ${s.race === 'meria' ? `<label>Lifespan<select data-sty="long">${option('', 'Short-lived (about 10 years)', !s.long)}${option('1', 'Long-lived (about 300 years)', s.long)}</select></label>` : ''}
    ${s.race === 'nightmare' ? `<label>Ages like<select data-sty="coef">${[1, 1.5, 2, 2.5, 3].map((n) => option(n, n === 1 ? 'a Human' : `a Human, ${n} times slower`, s.coef === n)).join('')}</select></label>` : ''}</section>`;
}

/** One result with its buttons. `pick` names the list to choose from. */
function part(title, result, act, id, { note = '', extra = '' } = {}) {
  return `<div class="swb-item"><div class="row spread"><span><span class="muted small">${esc(title)}</span>${result ? `<br><b>${esc(result.name)}</b>` : ''}</span>
      <span class="sty-btns"><button class="chip" data-act="styRoll" data-id="${act}" ${id == null ? '' : `data-i="${id}"`} aria-label="Roll: ${esc(title)}">🎲${result ? '' : ' Roll'}</button>
      <button class="chip" data-act="styPick" data-id="${act}" ${id == null ? '' : `data-i="${id}"`} aria-label="Choose: ${esc(title)}">Choose</button></span></div>
    ${result?.text ? `<p class="small">${esc(S.tidy(result.text))}</p>` : ''}${note ? `<p class="muted small">${note}</p>` : ''}${extra}</div>`;
}
const eventName = (h) => (h ? { name: S.eventText(h) } : null);
const catSelect = (feat, value, name, attrs = '') => {
  const f = B.featById(feat);
  return f?.pick ? `<label>For which<select data-sty="${name}" ${attrs}>${option('', 'Choose…', !value)}${B.featChoices(SW.pc().build, f).map((x) => option(x, x, x === value)).join('')}</select></label>` : '';
};

function lifeCard(s) {
  const l = s.life;
  const a = S.ages(s);
  const kinds = S.kinds(s);
  const more = S.moreTable(s);
  const from = S.origins(s);
  const child = S.childRow(s);
  const adol = l.adol && S.adolTable(s)?.rows[l.adol.row];
  const feat = S.adolFeat(s);
  const other = S.adolFeats(s);
  const yearly = (h, key) => (h ? `at age ${S.ageText(a[key])}` : '');
  return `<section class="card"><h3>3. Life so far</h3>
    <div class="row">${S.blanks(s).length ? `<button class="grow primary" data-act="styRest">🎲 ${Object.keys(l).length ? "Roll what's open" : 'Roll my whole life'}</button>` : ''}
      ${Object.keys(l).length ? '<button class="grow" data-act="styLife">🎲 A whole new life</button>' : ''}</div>
    ${S.canBeVagrant() ? `<label class="toggle"><input type="checkbox" data-act="styVagrant" ${s.vagrant ? 'checked' : ''}><span>Vagrant <span class="muted small">Outside the Adventurer's Guild. Can take Vagrant feats and has other reasons to leave.</span></span></label>` : ''}
    ${part('Childhood home', S.envRow(s), 'env')}
    ${kinds.length ? `<label>Parents<select data-sty="kind">${option('', 'Rolled with the home', !S.kindOf(s))}${kinds.map((k) => option(k, k, k === S.kindOf(s))).join('')}</select></label>` : ''}
    ${from.length > 1 && l.env != null ? `<div class="row spread"><span class="small">Parents: <b>${esc(from[l.origin]?.name || '')}</b></span><button class="chip" data-act="styRoll" data-id="origin">🎲</button></div>` : ''}
    ${more ? part(more.name, more.rows[l.more], 'more', null, { note: s.race === 'nightmare' && l.more == null ? 'Only if they were locked away.' : '' }) : ''}
    ${part('Childhood: sets the ability scores', child, 'child', null, { note: child ? esc(child.lean) : '' })}
    ${part(`First event ${yearly(l.h1, 'h1')}`, eventName(l.h1), 'h1')}
    ${S.singleMinded(s) ? `<div class="swb-item"><span class="muted small">Youth</span><br><b>${esc(S.singleMinded(s).name)}</b><p class="small">${esc(S.singleMinded(s).text)}</p></div>` : youthPart(s, 'Youth: can bring another class', l.juv, 'juv')}
    ${part(`Second event ${yearly(l.h2, 'h2')}`, eventName(l.h2), 'h2')}
    ${child ? part('Coming of age: the first combat feat', adol, 'adol', null, { extra: adol ? `${other.length > 1 ? `<div class="chip-row">${other.map((x) => `<button class="chip ${x.alt === feat.alt ? 'primary' : ''}" data-act="styAlt" data-id="${x.alt}">${esc(B.featName(B.featById(x.feat), ''))}</button>`).join('')}</div>` : ''}<p>Feat: <b>${esc(B.featName(B.featById(feat.feat), feat.pick || l.adol.pick))}</b><br><span class="muted small">${esc(B.featById(feat.feat).sum || '')}</span></p>${feat.pick ? '' : catSelect(feat.feat, l.adol.pick, 'adolPick')}` : '' })
    : '<div class="swb-item"><span class="muted small">Coming of age: roll a childhood first</span></div>'}
    ${s.later.map((h, i) => (h.go === 'juvenile' ? youthPart(s, `At age ${S.ageText(a.later[i])}: something new to learn`, h, 'later', i) : part(`Another event at age ${S.ageText(a.later[i])}`, eventName(h), 'later', i))
      + `<button class="chip" data-act="styDrop" data-i="${i}">Remove this event</button>`).join('')}
    <button class="chip" data-act="styMore" ${l.h2 ? '' : 'disabled'}>＋ One more event before setting out</button>
    ${part(s.vagrant ? 'Why they became a Vagrant' : 'Why they went on an adventure', l.why && S.whyTable(s).rows[l.why.row], 'why', null, { note: l.why ? `Sets out at age ${S.ageText(a.why)}.${a.human > S.START_AGE[1] + 0.5 || a.human < S.START_AGE[0] ? ` The book suggests 15 to 50 in human years; this is about ${Math.round(a.human)}. Roll an event again, or change the age later.` : ''}` : '' })}
  </section>`;
}

function youthPart(s, title, at, act, i = null) {
  const y = at && S.youths(s).find((x) => x.at === at);
  const learn = y?.learned && S.learnTable(y.row.cls);
  const got = learn && at.learn != null && learn.rows[at.learn];
  return part(title, y?.row, act, i, { extra: y ? `<p>${y.learned ? `Learns <b>${esc(y.row.cls)} 1</b> <span class="muted small">for ${y.row.xp} XP</span>${got ? `, starting with <b>${esc(got.name)}</b> <span class="muted small">${esc(got.does)}</span>` : ''}` : `<span class="muted small">Would teach ${esc(y.row.cls)}, but there is no ${S.classesOf(s).classes.length > 2 ? 'room for a fourth class' : 'XP left for it'}.</span>`}</p>` : '' });
}

/** Ability scores as they will be. */
function scoreCard(s) {
  const base = S.raceRow(s).base; const ab = S.childRow(s).ab; const more = S.raceBonus(s);
  const { classes, left } = S.classesOf(s);
  return `<section class="card"><h3>Ability scores</h3>
    <div class="swb-grid swb-six">${B.ABILITIES.map(([, n, k], i) => { const v = base[k] + ab[i] + more[i] + (s.level === 4 ? s.growth[i] : 0); return `<div class="swb-tile"><span class="muted small">${n}</span><b>${v}</b><span class="small">${SW.signed(Math.floor(v / 6))}</span></div>`; }).join('')}</div>
    <p>${esc((s.level === 4 ? S.finalClasses(s) : classes).map((x) => x.join(' ')).join(', '))}${s.level === 2 ? ` <span class="muted small">${left} XP left</span>` : ''}</p></section>`;
}

function fourCard(s) {
  const list = S.patterns(s);
  const { classes } = S.classesOf(s);
  const p = S.tables(s).four.patterns[s.pattern];
  const third = p && p.lv[2] ? S.supportOptions(s) : [];
  const sum = s.growth.reduce((n, x) => n + x, 0);
  const row = (x) => [`${classes[0][0]} ${x.lv[0]}`, `${classes[1][0]} ${x.lv[1]}`, x.lv[2] ? `${classes[2]?.[0] || 'a new class'} ${x.lv[2]}` : ''].filter(Boolean).join(', ');
  const suggested = S.suggestedFeats(s).map((f) => (Array.isArray(f) ? { id: f[0], pick: f[1] } : { id: f, pick: '' }));
  return `<section class="card"><h3>4. Growing to level 4</h3>
    <h4>Ability growth: ${sum} of 5</h4><p class="muted small">Raise five scores by 1, or one by 2 and three by 1.</p>
    ${B.ABILITIES.map(([, n], i) => `<div class="counter"><span class="cname">${n}</span><button class="round" data-act="styGrow" data-i="${i}" data-d="-1" aria-label="${n}: one fewer">−</button><span class="cval">${s.growth[i]}</span><button class="round" data-act="styGrow" data-i="${i}" data-d="1" aria-label="${n}: one more">＋</button></div>`).join('')}
    ${sum === 5 && !S.growthOk(s) ? '<p class="warn small">That mix is not allowed.</p>' : ''}
    <button class="chip" data-act="styAutoGrow">Raise all but the lowest</button>
    <h4>Classes</h4>${list.map((x) => `<button class="mon-row ${s.pattern === x.i ? 'swb-on' : ''}" data-act="styPattern" data-i="${x.i}"><span class="grow"><b>${s.pattern === x.i ? '✓ ' : ''}${esc(row(x))}</b> <span class="muted small">${x.left ? `${x.left.toLocaleString('en-US')} XP left` : ''}</span></span></button>`).join('') || '<p class="muted small">Roll a youth first. Level 4 needs a second class.</p>'}
    ${third.length > 1 ? `<label>New class<select data-sty="support">${option('', 'Choose…', !s.support)}${third.map((x) => option(x, x, x === s.support)).join('')}</select></label>` : ''}
    <h4>Combat feat from level 3</h4><p class="muted small">The book suggests these two. For any other feat, leave this open and choose it on the sheet.</p>
    <div class="chip-row">${suggested.map((f) => { const x = B.featById(f.id); const on = s.feat?.id === f.id; return x ? `<button class="chip ${on ? 'primary' : ''}" ${S.sameFeat(s, f.id, f.pick) ? 'disabled' : ''} data-act="styFeat" data-id="${esc(f.id)}" data-pick="${esc(f.pick)}">${esc(B.featName(x, f.pick || (on ? s.feat.pick : '')))}</button>` : ''; }).join('')}</div>
    ${s.feat ? `<p class="muted small">${esc(B.featById(s.feat.id)?.sum || '')}</p>${catSelect(s.feat.id, s.feat.pick, 'featPick')}` : ''}
    <h4>Adventures so far <span class="muted small">(optional)</span></h4>
    ${s.deeds ? `<p class="small">${S.tables().deeds.cols.map((n, i) => `${esc(n)}: <b>${esc(S.tables().deeds.rows[s.deeds[i]].v[i])}</b>`).join('<br>')}</p>` : ''}
    <button class="chip" data-act="styDeeds">🎲 Roll${s.deeds ? ' again' : ' what they have done'}</button></section>`;
}

function gearCard(s) {
  const sets = S.gearSets(s);
  const packs = S.gearPacks(s);
  const extra = S.extraPacks(s);
  const line = (list) => esc(S.itemNames(list).join(', '));
  // Spent so far, with the magical implement counted once like make() does.
  const b = S.missing(s).length ? null : S.make(s, SW.pc().build);
  const m = b && B.money(b);
  return `<section class="card"><h3>${s.level === 4 ? 5 : 4}. Gear</h3>
    ${m ? `<p>Money left: <b class="${m.left < 0 ? 'warn' : ''}">${G(m.left)}</b> of ${G(m.start)}${m.left < 0 ? ' <span class="muted small">(the Guild lends it, pay it back from the first reward)</span>' : ''}</p>` : ''}
    <p class="muted small">Ready-made sets that fit this type and Strength. Prices come from the item list.</p>
    ${sets.map((x) => `<button class="mon-row ${s.set === x.i ? 'swb-on' : ''}" data-act="stySet" data-i="${x.i}"><span class="grow"><b>${s.set === x.i ? '✓ ' : ''}${esc(x.name)}</b> <span class="muted small">Strength ${x.min}+ · ${G(S.priceOf(x.items))}</span><br><span class="small">${line(x.items)}</span></span></button>`).join('') || '<p class="muted small">No set fits. Buy gear on the sheet instead.</p>'}
    ${packs.length ? `<h4>For your classes</h4>${packs.map((x) => `<label class="toggle"><input type="checkbox" data-act="styPack" data-i="${x.i}" ${S.packOn(s, x) ? 'checked' : ''}> ${esc(x.cls)}: ${line(x.items)} <span class="muted small">${G(x.price)}</span></label>`).join('')}` : ''}
    ${extra.length ? `<label>Extra pack<select data-sty="extra">${option('', 'None', s.extra == null)}${extra.map((x) => option(x.i, `${S.itemNames(x.items).join(', ')} (${G(S.priceOf(x.items))})`, s.extra === x.i)).join('')}</select></label>` : ''}</section>`;
}

// =============================================================
// Choosing a result by hand
// =============================================================
/** A list of rows to tap. `rows` = [{ row, i, off }]; done(i) gets the answer. */
function chooser(title, rows, done) {
  const el = sheet(title, rows.map(({ row, i, off }) => `<button class="mon-row" data-take="${i}" ${off ? 'disabled' : ''}><span class="mon-level">${row.r ? span(row.r) : ''}</span>
    <span class="grow"><b>${esc(row.name || '')}</b>${row.origin ? ` <span class="muted small">${esc(row.origin)}</span>` : ''}${row.lean ? ` <span class="muted small">${esc(row.lean)}</span>` : ''}${row.cls ? ` <span class="muted small">${esc(row.cls)}, ${row.xp} XP</span>` : ''}${row.feat ? ` <span class="muted small">${esc(B.featName(B.featById(row.feat), row.pick))}</span>` : ''}
    ${row.ab ? `<br><span class="small">${B.ABILITIES.map(([, n], k) => `${n.slice(0, 3)} ${row.ab[k]}`).join(' · ')}</span>` : ''}${row.text || row.does ? `<br><span class="muted small">${esc(S.tidy(row.text) || row.does)}</span>` : ''}</span></button>`).join(''));
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-take]');
    if (!t || t.disabled) return;
    closeSheet();
    done(+t.dataset.take);
  });
}
const all = (rows, ok = () => true) => rows.map((row, i) => ({ row, i, off: !ok(row) }));
const keep = () => { save('swPlay'); emit(); };

function chooseYouth(s, at, put) {
  chooser('Youth', all(S.juvTable(s).rows, (r) => S.juvOk(s, r, at)), (row) => {
    const made = { row, learn: null };
    const learn = S.learnTable(S.juvTable(s).rows[row].cls);
    const end = () => { put(made); S.forget(s, []); keep(); };
    if (!learn) { end(); return; }
    chooser(`${S.juvTable(s).rows[row].cls}: what they learn`, all(learn.rows), (i) => { made.learn = i; end(); });
  });
}
/** Pick the kind of event, then the event, then its detail. */
function chooseEvent(s, h, put) {
  const t = S.tables();
  const rows = t.happen[Math.min(h.n, 3) - 1].rows;
  const title = (g) => (g === 'juvenile' ? 'Something new to learn' : t.events[g].name);
  chooser('What kind of event?', rows.map((r, i) => ({ row: { r: r.r, name: r.go ? title(r.go) : r.name }, i })), (kind) => {
    const made = { n: h.n, age: h.age, kind, go: rows[kind].go || '', row: null, sub: null };
    if (!made.go) { put(made); keep(); return; }
    if (made.go === 'juvenile') { chooseYouth(s, h, (y) => put({ ...made, ...y })); return; }
    const list = t.events[made.go].rows;
    chooser(title(made.go), all(list), (row) => {
      made.row = row;
      if (!list[row].sub) { put(made); keep(); return; }
      chooser(list[row].name, all(list[row].sub), (sub) => { made.sub = sub; put(made); keep(); });
    });
  });
}

function choose(key, i) {
  const s = draft(); const l = s.life;
  const set = (k, after) => (n) => { l[k] = n; after?.(); keep(); };
  if (key === 'env') chooser('Childhood home', all(S.homes(s)), set('env', () => S.settle(s)));
  if (key === 'more') chooser(S.moreTable(s).name, all(S.moreTable(s).rows), set('more'));
  if (key === 'child') chooser('Childhood', all(S.childTable(s).rows, (r) => S.childOk(s, r)), set('child', () => S.afterChild(s)));
  if (key === 'adol') chooser('Coming of age', all(S.adolTable(s).rows), (row) => { S.takeAdol(s, row); keep(); });
  if (key === 'why') chooser(s.vagrant ? 'Why become a Vagrant?' : 'Why adventure?', all(S.whyTable(s).rows), (row) => { if (!l.why) S.roll(s, 'why'); l.why.row = row; keep(); });
  if (key === 'juv') chooseYouth(s, l.juv, (y) => { l.juv = y; });
  if (key === 'h1' || key === 'h2') { if (!l[key]) S.roll(s, key); chooseEvent(s, l[key], (h) => { l[key] = h; }); }
  if (key === 'later') chooseEvent(s, s.later[i], (h) => { s.later[i] = h; S.forget(s, []); });
}

// =============================================================
// Names and personality, for any character with a sheet
// =============================================================
const NAME_KINDS = [['m', 'Masculine'], ['f', 'Feminine']];
function openNames() {
  const c = SW.pc();
  const race = c.build.race || c.build.story?.race || 'human';
  const given = !!S.givenName(race);
  const el = sheet('Name ideas', '<div id="sty-names"></div><button class="wide" data-again>🎲 More</button>');
  const draw = () => {
    el.querySelector('#sty-names').innerHTML = NAME_KINDS.map(([k, label]) => `<h4>${label}</h4><div class="chip-row">${Array.from({ length: 4 }, () => { const n = `${S.randomName(race, k)} ${S.randomName(race, 's')}`; return `<button class="chip" data-name="${esc(n)}">${esc(n)}</button>`; }).join('')}</div>`).join('')
      + (given ? `<h4>Given by other Barbarous</h4><div class="chip-row">${Array.from({ length: 4 }, () => { const n = S.givenName(race); return `<button class="chip" data-name="${esc(n.name)}">${esc(n.name)} <span class="small">${esc(n.mean)}</span></button>`; }).join('')}</div>` : '');
  };
  draw();
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-again]')) { draw(); return; }
    const n = e.target.closest('[data-name]')?.dataset.name;
    if (!n) return;
    c.name = n;
    closeSheet(); save('swPlay'); emit();
  });
}

function openBond() {
  const c = SW.pc();
  const others = SW.party().filter((x) => x !== c);
  const say = (name) => { c.build.info.bond = addLine(c.build.info.bond, `${name}: ${S.rollName('bonds')}`); B.touch(c); emit(); };
  if (!others.length) { say('Someone'); return; }
  const el = sheet('A tie to whom?', others.map((x) => `<button class="wide" data-id="${esc(x.id)}">${esc(x.name)}</button>`).join(''));
  el.addEventListener('click', (e) => {
    const x = others.find((o) => o.id === e.target.closest('[data-id]')?.dataset.id);
    if (!x) return;
    closeSheet(); say(x.name);
  });
}

// =============================================================
// Sword's Grace (optional roleplay bonus)
// =============================================================
export const graceToggle = () => (S.tables() && (on('character') || S.graceOn()) ? `<section class="card"><label class="toggle"><input type="checkbox" data-act="styGrace" ${S.graceOn() ? 'checked' : ''}> Roleplay bonus: Sword's Grace <span class="muted small">(this campaign)</span></label>
  <p class="muted small">Optional rule. Each character gets it once per session, for speaking in character: +${S.GRACE_OWN} before your own check, or +${S.GRACE_OTHER} after seeing someone else's.</p></section>` : '');

export function graceCard(c) {
  if (!S.graceOn()) return '';
  const g = c.grace || {};
  return `<section class="card"><div class="row spread"><span>Sword's Grace: <b>${g.spent ? 'used' : g.armed ? `+${S.GRACE_OWN} on the next check` : 'ready'}</b></span>
    ${g.spent ? '<button class="chip" data-act="styGraceBack">Get it back</button>' : `<button class="chip ${g.armed ? 'primary' : ''}" data-act="styArm">${g.armed ? 'Not now' : `+${S.GRACE_OWN} to my next check`}</button>`}</div></section>`;
}

// =============================================================
// Taps and fields
// =============================================================
export const actions = {
  styOpen: () => {
    const c = SW.pc();
    c.build.story ??= S.newStory();
    c.build.step = 'story';
    save('swPlay'); goTop(); emit();
  },
  styLevel: edit((s, el) => { s.level = +el.dataset.id; S.forget(s, []); if (s.level === 4 && !S.growthOk(s)) S.autoGrowth(s); }),
  styType: edit((s, el) => { S.pickType(s, el.dataset.id); goTop(); }),
  styRace: edit((s, el) => S.pickRace(s, el.dataset.id)),
  styVagrant: edit((s, el) => {
    s.vagrant = el.checked;
    if (!s.vagrant && s.life.adol?.alt === 'vagrant') Object.assign(s.life.adol, { alt: '', pick: '' });
    delete s.life.why; // the other list of reasons
    s.set = null; S.noDouble(s);
  }),
  styAlt: edit((s, el) => { Object.assign(s.life.adol, { alt: el.dataset.id, pick: '' }); s.set = null; S.noDouble(s); }),
  styRest: edit((s) => S.rollRest(s)),
  styLife: async () => {
    if (!(await askConfirm('Roll a whole new life? The type and race stay.', 'Roll'))) return;
    S.rollLife(draft()); save('swPlay'); emit();
  },
  styRoll: edit((s, el) => {
    const key = el.dataset.id;
    if (key === 'later') S.rerollLater(s, +el.dataset.i); else S.roll(s, key);
    if (key === 'juv' || key === 'later') S.forget(s, []);
    if (key === 'child' && s.level === 4) S.autoGrowth(s);
  }),
  styPick: (el) => choose(el.dataset.id, +el.dataset.i),
  styMore: edit((s) => S.addLater(s)),
  styDrop: edit((s, el) => { s.later.splice(+el.dataset.i, 1); S.forget(s, []); }),

  styGrow: edit((s, el) => {
    const i = +el.dataset.i; const d = +el.dataset.d;
    if (d > 0 && s.growth.reduce((n, x) => n + x, 0) >= 5) { toast('That is all five'); return; }
    s.growth[i] = Math.max(0, Math.min(2, s.growth[i] + d));
  }),
  styAutoGrow: edit((s) => S.autoGrowth(s)),
  styPattern: edit((s, el) => { s.pattern = +el.dataset.i; s.support = ''; s.packs = {}; }),
  styFeat: edit((s, el) => { s.feat = s.feat?.id === el.dataset.id ? null : { id: el.dataset.id, pick: el.dataset.pick || '' }; s.set = null; }),
  styDeeds: edit((s) => S.rollDeeds(s)),
  stySet: edit((s, el) => { s.set = s.set === +el.dataset.i ? null : +el.dataset.i; }),
  styPack: edit((s, el) => { s.packs[el.dataset.i] = el.checked; }),

  styMake: async () => {
    const c = SW.pc();
    if (c.build.bg && !(await askConfirm('Make the sheet again from this story? It replaces the race, scores, classes, feats and gear on the sheet.', 'Make it again'))) return;
    c.build = S.make(draft(), c.build);
    c.build.step = 'finish';
    B.touch(c);
    addLog('track', `${c.name}: a new ${B.raceById(c.build.race).name} adventurer`, c.build.info.story);
    goTop(); emit();
  },

  styNames: () => openNames(),
  styPersonality: () => { const c = SW.pc(); Object.assign(c.build.info, S.rollPersonality()); B.touch(c); emit(); },
  styFaith: () => { const c = SW.pc(); c.build.info.god = S.rollName('gods'); B.touch(c); emit(); },
  styBond: () => openBond(),

  styGrace: (el) => { SW.play().grace = el.checked; save('swPlay'); emit(); },
  styArm: () => { const c = SW.pc(); S.setGrace(c, { armed: !c.grace?.armed }); emit(); },
  styGraceBack: () => { S.setGrace(SW.pc(), { spent: false, armed: false }); emit(); },
};

const FIELDS = {
  main: (s, v) => { s.main = v; S.forget(s, ['child', 'juv', 'adol']); },
  kind: (s, v) => { if (v) { S.rollKind(s, v); s.set = null; } },
  magic: (s, v) => { s.magic = v; S.forget(s, ['juv']); },
  long: (s, v) => { s.long = !!v; },
  coef: (s, v) => { s.coef = +v; },
  adolPick: (s, v) => { s.life.adol.pick = v; s.set = null; S.noDouble(s); },
  featPick: (s, v) => { if (S.sameFeat(s, s.feat.id, v)) toast('Already learned'); s.feat.pick = S.sameFeat(s, s.feat.id, v) ? '' : v; s.set = null; },
  support: (s, v) => { s.support = v; s.packs = {}; },
  extra: (s, v) => { s.extra = v === '' ? null : +v; },
};
export function onChange(el) {
  const key = el.dataset.sty;
  if (!key) return;
  FIELDS[key](draft(), el.value);
  save('swPlay'); emit();
}
