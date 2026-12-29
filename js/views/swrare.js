// =============================================================
// views/swrare.js — Rare and Legendary enemies, on screen (v0.8.56)
// -------------------------------------------------------------
// The switch with its chances, the card before a fight, and making an
// enemy Rare or Legendary by hand. Rules in ../swrare.js.
// =============================================================

import { activeCampaign } from '../state.js';
import { esc, richText, sheet, toast } from '../ui.js';
import { gameOn } from '../games.js';
import { signed } from '../swordworld.js';
import * as B from '../swbuilder.js';
import * as F from '../swfight.js';
import * as R from '../swrare.js';

const first = (g) => g.tokens[0].name.split(':')[0];
const chance = (tier) => `<label>${R.TIERS[tier].icon} ${R.TIERS[tier].name}, %<input type="number" inputmode="numeric" min="0" max="100" data-rare-chance="${tier}" value="${R.chances()[tier]}"></label>`;

/** In Settings, under the personality switch, for the campaign you are in. */
export const rareSwitch = () => (gameOn('swordworld') && B.book() ? `<section class="card" id="sw-rare"><h3>Rare and Legendary enemies</h3>
  <label class="toggle"><input type="checkbox" data-act="rareSwitch" ${R.on() ? 'checked' : ''}>
    <span>Now and then an enemy is Rare or Legendary<br><span class="muted small">For <b>${esc(activeCampaign().name)}</b> only. Such an enemy has more HP, better numbers, a trait or a borrowed skill, and gives more XP and loot. A house rule, off in a new campaign.</span></span></label>
  ${R.on() ? `<p class="small">Chance in each fight:</p><div class="sw-fields">${chance('rare')}${chance('legendary')}</div>` : ''}</section>` : '');
export const rareToggle = () => `<label class="toggle small"><input type="checkbox" data-act="rareSwitch" ${R.on() ? 'checked' : ''}> <span>Rare and Legendary enemies may appear <span class="muted">(this campaign, a house rule)</span></span></label>`;

export const rareIcon = (t) => { const x = R.tierOf(t); return x ? `<span title="${x.name}">${x.icon}</span> ` : ''; };
/** In the setup: which one it is, or make it one. */
export const rareChip = (g) => { const x = R.tierOf(g.tokens[0]); return (x || R.on()) && R.able(g) ? `<button class="chip small" data-act="rareOpen" data-id="${g.id}" aria-label="${esc(first(g))}: ${x ? x.name : 'normal'}. Change it">${x ? `${x.icon} ${x.name}` : '☆ Normal'}</button>` : ''; };

const plus = (x) => `Accuracy and damage ${signed(x.acc)}${x.eva ? `, Evasion ${signed(x.eva)}` : ''}`;
/** Everything special about one. */
export function rareFacts(t) {
  const x = R.tierOf(t);
  if (!x) return '';
  if (!F.statsShown(F.monOf(t))) return `<p class="small"><b>${x.icon} ${x.name}.</b> Identify it to see what is special about it.</p>`;
  const { traits, skill, gave } = t.rare;
  return `<p class="small"><b>${x.icon} ${x.name}.</b> ${plus(x)}${gave ? `, ${gave} Sword Shard${gave === 1 ? '' : 's'} more` : ''}. ${x.xp} times the XP and better loot.${t.rare.tier === 'legendary' ? ' It never runs.' : ''}</p>
    ${traits.map((id) => `<p class="small"><b>${R.TRAITS[id].name}:</b> ${R.TRAITS[id].text}</p>`).join('')}
    ${skill ? `<details class="help"><summary>Borrowed skill: ${esc(skill.name)}</summary><p class="small">${richText(skill.text)}</p><p class="muted small">From ${esc(skill.from)}.</p></details>` : ''}`;
}
/** Before the fight: what the roll gave. */
export function rareCard() {
  const list = F.groups().filter((g) => g.tokens[0].rare);
  const n = F.fight().rareRoll;
  if (!list.length) return n == null ? '' : `<p class="muted small">No Rare or Legendary enemy this time (rolled ${n}).</p>`;
  return list.map((g) => `<section class="card sf-rare ${g.tokens[0].rare.tier}"><h3>${esc(first(g))}</h3>${rareFacts(g.tokens[0])}
    <div class="chip-row"><button class="chip" data-act="rareOpen" data-id="${g.id}">Change</button><button class="chip" data-act="rareOff" data-id="${g.id}">Make it normal again</button></div></section>`).join('');
}

/** Make one by hand, or change what it got. */
function open(group) {
  const find = () => F.groups().find((x) => x.id === group);
  const el = sheet('Rare or Legendary?', '');
  const body = el.querySelector('.sheet-body');
  const draw = () => {
    const g = find(); const t = g.tokens[0]; const now = t.rare?.tier || '';
    body.innerHTML = `<p><b>${esc(first(g))}</b></p>
      <div class="segmented">${[['', 'Normal'], ['rare', '⭐ Rare'], ['legendary', '🌟 Legendary']].map(([id, l]) => `<button class="${now === id ? 'on' : ''}" data-tier="${id}" aria-pressed="${now === id}">${l}</button>`).join('')}</div>
      ${t.rare ? `${t.rare.traits.map((id, i) => `<div class="row"><label class="grow">Trait<select data-trait="${i}">${Object.entries(R.TRAITS).map(([k, x]) => `<option value="${k}" ${k === id ? 'selected' : ''} ${k !== id && t.rare.traits.includes(k) ? 'disabled' : ''}>${x.name}</option>`).join('')}</select></label><button class="icon-btn" data-roll="${i}" aria-label="Roll another trait">🎲</button></div>`).join('')}
      ${t.rare.skill ? '<button class="chip" data-skill>🎲 Another borrowed skill</button>' : ''}
      ${rareFacts(t)}` : ''}
      <div class="row spread"><span></span><button class="primary" data-close>Done</button></div>`;
  };
  draw();
  el.addEventListener('change', (e) => { const s = e.target.closest('[data-trait]'); if (s) { R.setTrait(group, +s.dataset.trait, s.value); draw(); } });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.hasAttribute('data-close')) return;
    if (b.dataset.tier != null && b.dataset.tier !== (find().tokens[0].rare?.tier || '')) R.make(group, b.dataset.tier);
    if (b.dataset.roll) R.setTrait(group, +b.dataset.roll);
    if (b.hasAttribute('data-skill') && !R.newSkill(group)) toast('No other skill fits');
    draw();
  });
}

export function rareChange(el) { if (el.dataset.rareChance) R.setChance(el.dataset.rareChance, +el.value); }

export const actions = {
  rareSwitch: (el) => R.setOn(el.checked),
  rareOpen: (el) => open(el.dataset.id),
  rareOff: (el) => R.make(el.dataset.id, ''),
};
