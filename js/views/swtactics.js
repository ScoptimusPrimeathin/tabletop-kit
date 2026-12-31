// =============================================================
// views/swtactics.js — how enemies act, on screen (v0.8.55)
// -------------------------------------------------------------
// The switch, the suggestion on an enemy's turn, and choosing a
// personality for one fight or for good. Rules in ../swtactics.js.
// =============================================================

import { esc, richText, sheet, closeSheet } from '../ui.js';
import * as B from '../swbuilder.js';
import * as M from '../swmonsters.js';
import * as F from '../swfight.js';
import * as T from '../swtactics.js';
import * as AR from '../swarena.js';
import * as E from '../foes.js';
import * as TU from '../tune.js';

const LINE = 'Each enemy gets a personality and suggests what it does: whom it attacks, when it uses a skill, when it runs. You always have the last word.';

/** The switch in Settings → Sword World, for the campaign you are in. */
export const tacticsSwitch = () => `<label class="toggle" id="sw-tactics"><input type="checkbox" data-act="tacticsSwitch" ${T.on() ? 'checked' : ''}>
    <span><b>Enemy personalities</b><br><span class="muted small">${LINE} A house rule.${E.on('moods') ? '' : ' Switches on Enemy personalities under Features too.'}</span></span></label>`;

const label = (m) => `${esc(m.icon)} ${esc(m.name)}`;
/** The personality of a monster in the setup, as a button. */
export const moodChip = (g) => { const m = T.moodOf(g.tokens[0]); return m ? `<button class="chip small" data-act="stMood" data-id="${g.id}" aria-label="Personality of ${esc(g.tokens[0].name.split(':')[0])}: ${esc(m.name)}. Change it">${label(m)}</button>` : ''; };
export const moodIcon = (t) => { const m = T.moodOf(t); return m ? `<span title="${esc(m.name)}">${esc(m.icon)}</span> ` : ''; };

/** Its minor actions, which it always uses in the Arena. */
const quick = (t) => { const all = T.minors(t); return all.length ? `<p class="sf-note">It also uses every skill that takes a minor action: <b>${esc(all.join(', '))}</b>. The text is under 🔥 Skill.</p>` : ''; };

/** On top of an enemy's turn: what it is about to do. */
export function planBox(t) {
  const mood = T.moodOf(t); const book = AR.guided() && t.side === 'foe';
  if (!mood && !book) return '';
  const p = t.plan;
  if (!p) return F.down(t) ? '' : '<button class="chip" data-act="stAgain">🎲 Suggest an action</button>';
  return `<div class="st-plan"><p><span class="muted small">${book ? '🎲 By the Arena\'s table (p. 182)' : label(mood)}${t.run ? ', running' : ''}</span><br><b>${esc(t.name.split(':')[0])} ${esc(p.text)}</b><br><span class="small">${esc(p.why[0].toUpperCase() + p.why.slice(1))}</span></p>
    ${p.check ? '<p class="sf-note warn">This skill has conditions. Read its text under 🔥 Skill first.</p>' : ''}
    ${p.read ? `<p class="small">${richText(p.read)}</p>` : ''}
    ${p.again ? '<p class="sf-note">Its skills seem to allow more than one attack. If not, end the turn.</p>' : ''}
    <button class="wide ${p.again ? '' : 'primary'}" data-act="stDo">${p.read ? 'Write it down' : 'Do it'}</button>
    <div class="chip-row">${p.do === 'leave' ? '' : '<button class="chip" data-act="stAgain">🎲 Roll again</button>'}<button class="chip" data-act="stOwn">Choose myself</button></div>${quick(t)}</div>`;
}

/** Choose a personality for one monster in the fight, or for this kind from now on. */
export function openMood(group, done = () => {}) {
  const g = F.groups().find((x) => x.id === group);
  const m = M.byId(g.mon); const t = g.tokens[0];
  const el = sheet(`Personality of ${t.name.split(':')[0]}`, `${TU.moodChoices(t.mood).map((x) => `<button class="mon-row" data-mood="${esc(x.id)}" aria-pressed="${t.mood === x.id}"><span class="mon-level">${esc(x.icon)}</span><span class="grow"><b>${esc(x.name)}</b>${t.mood === x.id ? ' ✓' : ''}<br><span class="muted small">${esc(TU.describe(x, true))}</span></span></button>`).join('')}
    <button class="wide" data-mood="">🎲 Roll it</button>
    <label class="toggle"><input type="checkbox" data-always ${T.fixedMood(g.mon) ? 'checked' : ''}><span>Always for ${esc(m?.name || 'this monster')}<br><span class="muted small">In all campaigns. Otherwise it is rolled: ${esc(T.oddsOf(m))}.</span></span></label>`);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mood]');
    if (!b) return;
    const always = el.querySelector('[data-always]').checked;
    closeSheet();
    T.setFixed(g.mon, always ? b.dataset.mood : '');
    T.setMood(group, b.dataset.mood); done();
  });
}

/** On a monster's page. */
export function moodCard(m) {
  if (!T.on() || m.swarm) return '';
  const now = T.fixedMood(m.id);
  return `<section class="card"><h3>Personality in fights</h3>
    <label>In all campaigns<select data-mood-of="${esc(m.id)}"><option value="">Rolled: ${esc(T.oddsOf(m))}</option>${TU.moodChoices(now).map((x) => `<option value="${esc(x.id)}" ${now === x.id ? 'selected' : ''}>Always ${label(x)}</option>`).join('')}</select></label></section>`;
}
export function moodChange(el) { if (el.dataset.moodOf) T.setFixed(el.dataset.moodOf, el.value); }
