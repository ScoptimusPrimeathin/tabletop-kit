// =============================================================
// views/tune.js — the Fine-tune parts of Settings. They stay closed
// until you open them. Rules and data in ../tune.js.
// =============================================================

import { state, activeCampaign } from '../state.js';
import { gameOn } from '../games.js';
import { esc, fold, sheet, closeSheet, toast, askConfirm } from '../ui.js';
import { data as foesData, chances, setChance, MINDS } from '../foes.js';
import * as P from '../places.js';
import * as R from '../swrare.js';
import * as T from '../tune.js';

const box = (key, html) => fold(`tune:${key}`, '<b>Fine-tune</b>', html, 'set-tune');
const sw = () => gameOn('swordworld') && !!state.sw.builder;
const number = (label, attr, value, min = 0, max = 100) => `<label>${label}<input type="number" inputmode="numeric" min="${min}" max="${max}" ${attr} value="${value}"></label>`;
/** A plain choice, because the number keys of an iPhone have no minus. */
const bonus = (label, attr, value, max = 5) => `<label>${label}<select ${attr}>${Array.from({ length: max * 2 + 1 }, (_, i) => max - i).map((n) => `<option value="${n}" ${n === value ? 'selected' : ''}>${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}</option>`).join('')}</select></label>`;
const resetButton = (part) => `<button class="chip" data-act="tuneReset" data-part="${part}">↺ Reset to the built-in numbers</button>`;

// ---------------------------------------------------------------
// In Settings
// ---------------------------------------------------------------
const jobFields = (keys) => `<div class="sw-fields">${keys.map((k) => { const x = T.JOB_NUMBERS[k]; return number(x.name, `data-tune-job="${k}"`, T.jobNumber(k), x.min, x.max); }).join('')}</div>`;
export const jobTune = () => box('jobs', `${jobFields(['size', 'npc', ...(P.on() ? ['place'] : []), 'ends'])}
  <p class="muted small">Each board tries twice for an NPC and once for a loose end. Strangers fill the rest. What the notices say is in Tables → General → Job Board.</p>${resetButton('jobs')}`);
export const jobSwTune = () => box('jobsw', `${jobFields(['raxia', 'shallow'])}<p class="muted small">For a new board, when the book is on.</p>${resetButton('jobsw')}`);

export const moodTune = () => box('moods', `
  <p class="muted small">Tap one to change it. Changes to a built-in one count only in this campaign. Your own are shared by all campaigns.</p>
  ${T.moods().map((m) => `<button class="mon-row" data-act="tuneMood" data-id="${esc(m.id)}"><span class="set-icon">${esc(m.icon)}</span><span class="grow"><b>${esc(m.name)}</b>${[m.off && 'off', m.own && 'yours', m.changed && 'changed'].filter(Boolean).map((x) => ` <span class="muted small">· ${x}</span>`).join('')}<br><span class="muted small">${esc(T.describe(m))}</span></span><span class="muted" aria-hidden="true">›</span></button>`).join('')}
  <button class="wide" data-act="tuneNewMood">＋ New personality</button>
  ${resetButton('moods')}`);

export const rareTune = () => box('rare', `
  <p class="small"><b>Chance in each fight</b></p><div class="sw-fields">${number('⭐ Rare, %', 'data-rare-chance="rare"', chances().rare)}${number('🌟 Legendary, %', 'data-rare-chance="legendary"', chances().legendary)}</div>
  <p class="small"><b>Traits that can appear</b> <span class="muted">in this campaign</span></p>
  ${T.traitIds().map((id) => { const t = T.trait(id); return `<div class="row"><label class="toggle grow"><input type="checkbox" data-act="tuneTrait" data-id="${esc(id)}" ${T.traitOff(id) ? '' : 'checked'}><span><b>${esc(t.name)}</b><br><span class="muted small">${esc(t.text)}</span></span></label>${t.own ? `<button class="icon-btn" data-act="tuneEditTrait" data-id="${esc(id)}" aria-label="Change ${esc(t.name)}">✎</button>` : ''}</div>`; }).join('')}
  <button class="wide" data-act="tuneNewTrait">＋ New trait</button>
  ${resetButton('rare')}`);

const TIER_FIELDS = [['acc', 'Accuracy'], ['dmg', 'Damage'], ['eva', 'Evasion'], ['xp', 'XP, times', 1, 10], ['rolls', 'More loot rolls', 0, 5], ['loot', 'Bonus on loot']];
export const tierTune = () => box('tiers', `${Object.keys(R.TIERS).map((id) => { const x = R.tier(id); return `<p class="small"><b>${x.icon} ${x.name}</b></p><div class="sw-fields">${TIER_FIELDS.map(([k, l, min, max]) => (max ? number(l, `data-tune-tier="${id}" data-key="${k}"`, x[k], min, max) : bonus(l, `data-tune-tier="${id}" data-key="${k}"`, x[k]))).join('')}</div>`; }).join('')}
  <p class="muted small">Extra HP comes from Sword Shards and follows the book. The chances and the traits are under Features.</p>${resetButton('tiers')}`);

// ---------------------------------------------------------------
// Pop-ups
// ---------------------------------------------------------------
function openMood(id) {
  const el = sheet('Personality', '');
  const body = el.querySelector('.sheet-body');
  const draw = () => {
    const m = T.mood(id), n = (label, part, k, v = m[part][k] || 0) => number(label, `data-part="${part}" data-key="${k}"`, v);
    body.innerHTML = `
      ${m.own ? `<div class="row"><label class="tune-icon">Icon<input type="text" data-m="icon" value="${esc(m.icon)}" maxlength="8"></label><label class="grow">Name<input type="text" data-m="name" value="${esc(m.name)}"></label></div>
        <label>In a few words <span class="muted small">(empty: made from the numbers)</span><textarea rows="2" data-m="what">${esc(m.what)}</textarea></label>` : `<p><b>${m.icon} ${m.name}</b><br><span class="muted small">${esc(T.describe(m))}</span></p>`}
      <p class="muted small">${m.own ? 'Shared by all campaigns.' : `Changes count only in <b>${esc(activeCampaign().name)}</b>.`}</p>
      <label class="toggle"><input type="checkbox" data-use ${m.off ? '' : 'checked'}><span>Enemies in this campaign can get it</span></label>
      <h4>What it does</h4>
      <div class="sw-fields">${n('Attacks', 'does', 'attack')}${n('Something special', 'does', 'skill')}${n('Protects', 'does', 'guard')}${n('Hangs back', 'does', 'back')}</div>
      <p class="muted small">In percent. If they don't add up to 100, only the proportions count.</p>
      <label>Goes for<select data-m="aim">${Object.entries(T.AIM_WORDS).map(([k, l]) => `<option value="${k}" ${k === m.aim ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <h4>When it runs, chance in %</h4>
      <div class="sw-fields">${n('Badly hurt', 'run', 'hp')}${n('Its leader fell', 'run', 'lead')}${n('Its friends are falling', 'run', 'side')}</div>
      <label class="toggle"><input type="checkbox" data-alone ${m.run.alone ? 'checked' : ''}><span>Badly hurt, it only runs when it is alone</span></label>
      <details class="help"><summary>Who gets it</summary><p class="muted small">Compared with the other personalities. 0 = never by itself.</p><div class="sw-fields">${Object.entries(MINDS).map(([k, l]) => n(l, 'odds', k)).join('')}</div></details>
      ${sw() ? `<details class="help"><summary>In Sword World</summary><div class="sw-fields">${Object.entries(T.STATS).map(([k, l]) => bonus(l, `data-part="sw" data-key="${k}"`, m.sw[k])).join('')}${number('Badly hurt means below, % HP', 'data-below', Math.round((m.run.below ?? 0.25) * 100), 5, 95)}</div>
        <p class="muted small">Only Average and High minds choose whom they go for (Core Rulebook I, p. 360). The others go for anyone, unless a leader tells them.</p></details>` : ''}
      <div class="chip-row"><button class="chip" data-do="copy">⧉ Make a copy</button>${m.own ? '<button class="chip danger" data-do="delete">Delete</button>' : m.changed ? '<button class="chip" data-do="reset">↺ Reset this one</button>' : ''}</div>
      <button class="primary wide" data-close>Done</button>`;
  };
  draw();
  el.addEventListener('change', ({ target: t }) => {
    const { m, part, key } = t.dataset;
    if (m === 'aim' || m === 'what' || (m && t.value.trim())) T.setMood(id, { [m]: t.value.trim() });
    else if (m) t.value = T.mood(id)[m]; // a name can't be empty
    if (part) {
      const v = part === 'sw' ? +t.value : T.clamp(t.value, 0, 100);
      // Something has to be left for it to do.
      if (part === 'does' && !v && !Object.entries(T.mood(id).does).some(([k, x]) => k !== key && x)) { toast('It has to do something'); t.value = T.mood(id).does[key]; return; }
      t.value = v;
      T.setMood(id, { [part]: { [key]: v } });
    }
    if (t.hasAttribute('data-below')) { t.value = T.clamp(t.value, 5, 95); T.setMood(id, { run: { below: t.value / 100 } }); }
    if (t.hasAttribute('data-alone')) T.setMood(id, { run: { alone: t.checked } });
    if (t.hasAttribute('data-use')) T.setMoodOff(id, !t.checked);
  });
  el.addEventListener('click', async (e) => {
    const what = e.target.closest('[data-do]')?.dataset.do;
    if (what === 'copy') openMood(T.newMood(id));
    if (what === 'reset') { T.resetMood(id); draw(); }
    if (what === 'delete' && await askConfirm(`Delete ${T.mood(id).name}? It goes away in all campaigns. Enemies who have it now keep it until their fight ends.`, 'Delete')) { closeSheet(); T.deleteMood(id); }
  });
}

function openTrait(id) {
  const t = state.settings.ownTraits[id];
  const el = sheet('Trait', `<label>Name<input type="text" data-t="name" value="${esc(t.name)}"></label>
    <label>What it does<textarea rows="3" data-t="text" placeholder="Its roar shakes everyone who hears it">${esc(t.text)}</textarea></label>
    ${sw() ? `<h4>In Sword World</h4><div class="sw-fields">${Object.entries(T.STATS).map(([k, l]) => bonus(l, `data-sw="${k}"`, t.sw[k] || 0)).join('')}</div><p class="muted small">The app adds these numbers by itself. What you write above, you play yourself.</p>` : ''}
    <p class="muted small">Shared by all campaigns.</p>
    <div class="row spread"><button class="danger" data-delete>Delete</button><button class="primary" data-close>Done</button></div>`);
  el.addEventListener('change', ({ target: x }) => {
    if (x.dataset.t && (x.dataset.t === 'text' || x.value.trim())) T.setTrait(id, { [x.dataset.t]: x.value.trim() });
    if (x.dataset.sw) T.setTrait(id, { sw: { [x.dataset.sw]: +x.value } });
  });
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-delete]') && await askConfirm(`Delete ${t.name}? It goes away in all campaigns. Enemies who have it now keep it until their fight ends.`, 'Delete')) { closeSheet(); T.deleteTrait(id); }
  });
}

export const actions = {
  tuneMood: (el) => { foesData(); openMood(el.dataset.id); },
  tuneNewMood: () => { foesData(); openMood(T.newMood()); },
  tuneTrait: (el) => { foesData(); T.setTraitOff(el.dataset.id, !el.checked); },
  tuneNewTrait: () => openTrait(T.newTrait()),
  tuneEditTrait: (el) => openTrait(el.dataset.id),
  tuneReset: async (el) => {
    const { part } = el.dataset;
    if (!(await askConfirm(`Go back to the built-in numbers in this part for ${activeCampaign().name}? ${['moods', 'rare'].includes(part) ? 'What you made yourself stays.' : ''}`, 'Reset'))) return;
    foesData();
    if (part === 'jobs' || part === 'jobsw') T.resetJobs(part === 'jobsw');
    else if (part === 'rare') { T.reset('traits'); setChance('legendary', 0); setChance('rare', 15); setChance('legendary', 3); }
    else T.reset(part);
    toast('Built-in numbers are back');
  },
};
export function onChange(el) {
  const { tuneJob, tuneTier, key, rareChance } = el.dataset;
  if (rareChance) setChance(rareChance, +el.value);
  if (tuneJob) T.setJobNumber(tuneJob, el.value);
  if (tuneTier) { foesData(); const f = TIER_FIELDS.find(([k]) => k === key); T.setTier(tuneTier, key, f[3] ? T.clamp(el.value, f[2], f[3]) : +el.value); }
}
