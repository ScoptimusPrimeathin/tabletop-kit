// =============================================================
// views/swtactics.js — how enemies act, on screen (v0.8.55)
// -------------------------------------------------------------
// The switch, the suggestion on an enemy's turn, and choosing a
// personality for one fight or for good. Rules in ../swtactics.js.
// =============================================================

import { activeCampaign } from '../state.js';
import { esc, richText, sheet, closeSheet } from '../ui.js';
import { gameOn } from '../games.js';
import * as B from '../swbuilder.js';
import * as M from '../swmonsters.js';
import * as F from '../swfight.js';
import * as T from '../swtactics.js';

const LINE = 'Each enemy gets a personality and suggests what it does: whom it attacks, when it uses a skill, when it runs. You always have the last word.';

/** The card in Settings, for the campaign you are in. */
export const tacticsSwitch = () => (gameOn('swordworld') && B.book() ? `<section class="card" id="sw-tactics"><h3>Sword World enemies</h3>
  <label class="toggle"><input type="checkbox" data-act="tacticsSwitch" ${T.on() ? 'checked' : ''}>
    <span>Enemies act by personality<br><span class="muted small">For <b>${esc(activeCampaign().name)}</b> only. ${LINE} A house rule, off in a new campaign.</span></span></label></section>` : '');

const label = (id) => `${T.MOODS[id].icon} ${T.MOODS[id].name}`;
/** The personality of a monster in the setup, as a button. */
export const moodChip = (g) => { const m = T.moodOf(g.tokens[0]); return m ? `<button class="chip small" data-act="stMood" data-id="${g.id}" aria-label="Personality of ${esc(g.tokens[0].name.split(':')[0])}: ${m.name}. Change it">${m.icon} ${m.name}</button>` : ''; };
export const moodIcon = (t) => { const m = T.moodOf(t); return m ? `<span title="${m.name}">${m.icon}</span> ` : ''; };

/** On top of an enemy's turn: what it is about to do. */
export function planBox(t) {
  const mood = T.moodOf(t);
  if (!mood) return '';
  const p = t.plan;
  if (!p) return F.down(t) ? '' : '<button class="chip" data-act="stAgain">🎲 Suggest an action</button>';
  return `<div class="st-plan"><p><span class="muted small">${mood.icon} ${mood.name}${t.run ? ', running' : ''}</span><br><b>${esc(t.name.split(':')[0])} ${esc(p.text)}</b><br><span class="small">${esc(p.why[0].toUpperCase() + p.why.slice(1))}</span></p>
    ${p.check ? '<p class="sf-note warn">This skill has conditions. Read its text under 🔥 Skill first.</p>' : ''}
    ${p.read ? `<p class="small">${richText(p.read)}</p>` : ''}
    ${p.again ? '<p class="sf-note">Its skills seem to allow more than one attack. If not, end the turn.</p>' : ''}
    <button class="wide ${p.again ? '' : 'primary'}" data-act="stDo">${p.read ? 'Write it down' : 'Do it'}</button>
    <div class="chip-row">${p.do === 'leave' ? '' : '<button class="chip" data-act="stAgain">🎲 Roll again</button>'}<button class="chip" data-act="stOwn">Choose myself</button></div></div>`;
}

/** Choose a personality for one monster in the fight, or for this kind from now on. */
export function openMood(group, done = () => {}) {
  const g = F.groups().find((x) => x.id === group);
  const m = M.byId(g.mon); const t = g.tokens[0];
  const el = sheet(`Personality of ${t.name.split(':')[0]}`, `${Object.entries(T.MOODS).map(([id, x]) => `<button class="mon-row" data-mood="${id}" aria-pressed="${t.mood === id}"><span class="mon-level">${x.icon}</span><span class="grow"><b>${x.name}</b>${t.mood === id ? ' ✓' : ''}<br><span class="muted small">${x.what}</span></span></button>`).join('')}
    <button class="wide" data-mood="">🎲 Roll it</button>
    <label class="toggle"><input type="checkbox" data-always ${T.fixedMood(g.mon) ? 'checked' : ''}><span>Always for ${esc(m?.name || 'this monster')}<br><span class="muted small">In all campaigns. Otherwise it is rolled: ${T.oddsOf(m)}.</span></span></label>`);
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
    <label>In all campaigns<select data-mood-of="${esc(m.id)}"><option value="">Rolled: ${T.oddsOf(m)}</option>${Object.keys(T.MOODS).map((id) => `<option value="${id}" ${now === id ? 'selected' : ''}>Always ${label(id)}</option>`).join('')}</select></label></section>`;
}
export function moodChange(el) { if (el.dataset.moodOf) T.setFixed(el.dataset.moodOf, el.value); }
