// =============================================================
// views/npcs.js — the NPC hub screen
// Screens: list → card → talk (Let's Talk dialogue)
// =============================================================

import { state, ui, save, emit } from '../state.js';
import {
  ATTITUDES, RELATIONSHIPS, attitudeName, relationshipOf, newNpc, getNpc, addNpc, updateNpc,
  deleteNpc, relationOf, ownFeelings, inMythic, addToMythic, removeFromMythic, syncCharacters,
} from '../npcs.js';
import * as LT from '../letstalk.js';
import { TONES, REACTIONS, MOOD_EFFECTS, ALL_MOODS, BASE_TONES, LEVEL_NAMES, CREDIT } from '../data/letstalk.js';
import * as UNE from '../une.js';
import * as KC from '../keepingcontact.js';
import { levelName, FIRST_IMPRESSIONS, BACKSTORIES, CREDIT as KC_CREDIT } from '../data/keepingcontact.js';
import { rollDie } from '../rng.js';
import * as OB from '../obsidian.js';
import { toMarkdown, currentSession } from '../log.js';
import { STYLES, nameSettings, saveNameSettings, randomNames } from '../names.js';
import { visibleTables, folderPaths } from '../tables.js';
import { addLog, addTableRoll, addTyped, insertNote } from '../log.js';
import { rollGeneral, SAY_MOODS, moodForReaction, moodForAttitude } from '../general.js';
import { openLook, openPeople, drawLine, personChip } from './looks.js';
import { openMaker, aboutLines } from './people.js';
import { historyCard, actions as recallActions } from './recall.js';
import { hasAbout, hasUne, read, summary } from '../people.js';
import { players, party, person } from '../voices.js';
import { gameOn } from '../games.js';
import * as Places from '../places.js';
import { openPlace } from './places.js';
import { on as jobsOn } from '../jobs.js';
import { askAboutWork } from './jobs.js';
import * as Fellow from './swfellow.js';
import { sourceChip, peekActions } from './swworld.js';
import { syncGuards } from '../swfellow.js';
import { esc, fold, toast, sheet, closeSheet, askConfirm } from '../ui.js';

export const title = 'NPCs';
const maker = (n) => ({ type: 'npc', it: n }); // for the generator

export function render() {
  syncCharacters();
  syncGuards();
  if (state.dialogue && !person(LT.withKey())) LT.closeDialogue(); // that character is gone
  if (ui.drafts.npcTalk && state.dialogue) return renderTalk();
  const open = ui.drafts.npcOpen && getNpc(ui.drafts.npcOpen);
  if (open) return renderCard(open);
  const sub = ui.drafts.npcSub || 'people';
  return `
  <div class="segmented">${[['people', 'People'], ['relations', 'Relations'], ['factions', 'Factions']].map(([id, l]) =>
    `<button class="${sub === id ? 'on' : ''}" data-act="npcSub" data-sub="${id}">${l}</button>`).join('')}</div>
  ${ui.results.kcUpdate ? `<section class="card result-card"><h3>Relationships updated</h3>${ui.results.kcUpdate.length
    ? ui.results.kcUpdate.map((r) => `<p class="small"><b>${esc(r.name)}</b>${r.roll ? ` (d6 ${r.roll})` : ''}: ${esc(r.text)}</p>`).join('')
    : '<p class="muted small">Nothing was Stressed or Pleased, so nothing changed.</p>'}</section>` : ''}
  ${sub === 'relations' ? renderRelations() : sub === 'factions' ? renderFactions() : renderList()}
  ${OB.obsidianOn() ? `<section class="card">
    <h3>Obsidian vault <span class="muted small">(${esc(OB.vault().name || 'Settings default')})</span></h3>
    <p class="muted small">${changedCount()} card${changedCount() === 1 ? '' : 's'} changed since last sent.</p>
    <div class="row spread">
      <button data-act="sendOverview">↗ Send Campaign Overview</button>
      <button data-act="zipCampaign">⇩ All notes as .zip</button>
    </div>
    <p class="muted small">The overview is one note with every NPC, faction, thread and counter: one tap keeps the vault current.
      The .zip holds every NPC/faction note for unzipping into your vault (Files app) when you want them all at once.</p>
  </section>` : ''}
  ${sub === 'people' ? '' : updateCard()}`;
}

const updateCard = () => `<section class="card">
    <button class="wide" data-act="kcUpdate">⟳ Update relationships</button>
    <p class="muted small">Do this at natural pauses (making camp, long travel, a time skip), about twice a session. Only Stressed or Pleased relationships can change. ${esc(KC_CREDIT)}</p>
  </section>`;

const several = () => players().length > 1;
const attOptions = (now) => ATTITUDES.map((a) => `<option value="${a.v}" ${now === a.v ? 'selected' : ''}>${a.v > 0 ? '+' : ''}${a.v} ${a.name}</option>`).join('');
/** What they feel about each of your characters, where it differs from the party: [[person, feelings], …]. */
const ownOnes = (n) => (several() ? players().filter((p) => n.toward?.[p.key]).map((p) => [p, n.toward[p.key]]) : []);
const attBadge = (v) => `<span class="att att${v}">${esc(attitudeName(v))}</span>`;

// ---------------------------------------------------------------
// LIST
// ---------------------------------------------------------------
function renderList() {
  const q = (ui.drafts.npcSearch || '').toLowerCase();
  const showArchived = !!ui.drafts.npcArchived;
  const list = state.npcs
    .filter((n) => !!n.archived === showArchived)
    .filter((n) => !q || `${n.name} ${n.role} ${n.une.modifier} ${n.une.noun}`.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
  const mates = list.filter((n) => n.party), rest = list.filter((n) => !n.party);
  const row = (n) => `
      <button class="npc-row" data-act="openNpc" data-id="${n.id}">
        <span class="npc-name">${esc(n.name)}${inMythic(n.id) ? ' <span class="muted small">🌀</span>' : ''}${OB.obsidianOn() && n.sentAt && OB.needsSend(n) ? ' <span class="changed" title="Changed since last sent to Obsidian">•</span>' : ''}</span>
        <span class="muted small">${esc(n.role || [n.une.modifier, n.une.noun].filter(Boolean).join(' '))}</span>
        <span class="npc-atts">${attBadge(n.attitude)}${ownOnes(n).filter(([, h]) => h.attitude !== n.attitude).map(([p, h]) => `<span class="att att${h.attitude}">${esc(p.name)}: ${esc(attitudeName(h.attitude))}</span>`).join('')}</span>
      </button>`;
  return `
  ${state.dialogue ? `<section class="card notice">💬 Conversation in progress with <b>${esc(LT.withName())}</b>.
    <button data-act="resumeTalk">Resume</button></section>` : ''}
  <section class="card">
    <div class="row">
      <input type="search" placeholder="Search NPCs" data-draft="npcSearch" data-rerender value="${esc(ui.drafts.npcSearch || '')}">
      <button class="primary" data-act="newNpc">＋ New</button>
    </div>
    <div class="row spread">
      <button data-act="makeNpc">🎲 Generate NPC</button>
      ${several() || state.npcs.length ? '<button data-act="talkPick">🃏 Have a conversation</button>' : ''}
      ${Fellow.newButton()}
    </div>
    ${mates.length ? `<h3 class="list-head">Traveling with you</h3>${mates.map(row).join('')}${rest.length ? '<h3 class="list-head">Everyone else</h3>' : ''}` : ''}
    ${list.length ? rest.map(row).join('') : `<p class="muted small">${showArchived ? 'No archived NPCs.' : 'No NPCs yet. Characters you add on Mythic → Lists show up here too.'}</p>`}
    ${showArchived || state.npcs.some((n) => n.archived) ? `<button class="wide" data-act="toggleArchived">${showArchived ? '← Active NPCs' : `🗄 Archived (${state.npcs.filter((n) => n.archived).length})`}</button>` : ''}
  </section>
  ${fold('npcs:tools', '<b>More tools</b> <span class="muted small">relationships over time, conversation options, UNE</span>', `
  ${updateCard()}
  <section class="card">
    <div class="row spread"><button data-act="socialSetup">🃏 Conversation options</button><button data-act="uneSetup">📖 UNE tables</button></div>
    <p class="muted small">With your UNE tables pasted in, the generator uses them too. 🌀 = on Mythic's Characters list. ${esc(CREDIT)}</p>
  </section>`, 'more-tools')}`;
}

// ---------------------------------------------------------------
// CARD
// ---------------------------------------------------------------
function renderCard(n) {
  const res = ui.results.npcs;
  const u = n.une;
  const result = (tools) => (res?.npcId === n.id && !!res.tools === tools ? `<div class="npc-result">${res.html}</div>` : '');
  const talking = state.dialogue && LT.withKey() === `npc:${n.id}`;
  const big = (act, icon, label, text, cls = '') => `<button class="big-act ${cls}" data-act="${act}"><span class="ico">${icon}</span><span><b>${label}</b><span class="small">${text}</span></span></button>`;
  const moods = UNE.has('demeanor') || UNE.has('focus') || UNE.has(`mood:${relationshipOf(n)}`) || n.relationship;
  return `
  <div class="row"><button data-act="back">← All NPCs</button></div>
  <section class="card">
    <h2 class="npc-title">${n.icon ? `${esc(n.icon)} ` : ''}${esc(n.name)}</h2>
    ${n.role || u.modifier || u.noun ? `<p class="muted npc-role">${esc(n.role || [u.modifier, u.noun].filter(Boolean).join(' '))}</p>` : ''}${sourceChip(n) && `<div class="chip-row">${sourceChip(n)}</div>`}
    ${big('npcSpeak', '💬', 'Speak in the log', 'Write what they say, as them', 'primary')}
    ${big('npcSay', '🎲', 'What do they say?', 'An idea for one line that fits their attitude')}
    ${big('talk', '🃏', talking ? 'Continue the conversation' : 'Have a conversation', 'Pick your tone and see how they react')}
    ${result(false)}
    <label>Attitude toward ${several() ? 'your party' : 'you'}
      <select data-npcfield="attitude">${attOptions(n.attitude)}</select></label>
    ${several() ? `<div class="toward">${players().map((p) => `<label><span>${esc(p.name)}</span>
      <select data-toward="${esc(p.key)}" aria-label="Attitude toward ${esc(p.name)}"><option value="">Same as the party</option>${attOptions(n.toward?.[p.key]?.attitude)}</select></label>`).join('')}</div>` : ''}
    <label>Notes <textarea rows="3" data-npcfield="notes" placeholder="Anything you want to remember">${esc(n.notes)}</textarea></label>
    <label class="toggle"><input type="checkbox" data-npccheck="party" ${n.party ? 'checked' : ''}> Travels with ${several() ? 'your party' : 'you'}${gameOn('swordworld') ? ' (a Fellow)' : ''}</label>
    ${n.party ? '<p class="muted small">You can pick them as the speaker in Play, and let them do the talking in conversations.</p>' : ''}
    ${Places.on() && (Places.activePlaces().length || Places.getPlace(n.home)) ? `<label>Lives in
      <div class="row"><select data-npcfield="home"><option value="">Not set</option>${[...new Set([Places.getPlace(n.home), ...Places.activePlaces()])].filter(Boolean).map((p) => `<option value="${esc(p.id)}" ${p.id === n.home ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      ${Places.getPlace(n.home) ? `<button class="icon-btn" data-act="openPlace" data-id="${esc(n.home)}" aria-label="Open the card of ${esc(Places.getPlace(n.home).name)}">📍</button>` : ''}</div></label>` : ''}
    ${fold(`npc:${n.id}:name`, '✎ Change name or description', `
      <label>Name
        <div class="row"><input type="text" data-npcfield="name" value="${esc(n.name)}">
        <button class="icon-btn" data-act="nameGen" title="Random name" aria-label="Random name">🎲</button></div></label>
      <label>Short description <input type="text" data-npcfield="role" value="${esc(n.role)}" placeholder="e.g. Village herbalist"></label>`)}
  </section>

  ${Fellow.card(n)}

  <section class="card">
    <h3>Looks and personality</h3>
    ${aboutLines(maker(n)) || '<p class="muted small">Face, body, personality, how they talk and what they want. Roll it all, then change what you like.</p>'}
    <button class="wide" data-act="npcMaker">${hasAbout(maker(n)) || hasUne(maker(n)) ? '✎ Edit or reroll' : '🎲 Generate'}</button>
  </section>

  ${historyCard(`npc:${n.id}`)}

  ${fold(`npc:${n.id}:tools`, '<b>More tools</b> <span class="muted small">bond, quest, mood, color, archive</span>', `
  ${result(true)}
  ${renderKc(holder('n', false), false, n)}
  <section class="card">
    <h3>First impression and mood</h3>
    <button class="wide" data-act="kcFirstImpression">🎲 Roll a first impression</button>
    <p class="muted small">When you first meet: checks whether your hunch about their attitude was right, and may move it one step.</p>
    <label>Usual mood in conversations <span class="muted small">(optional)</span>
      <select data-npcfield="mood"><option value="">— none —</option>${ALL_MOODS.map((m) => `<option ${n.mood === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    ${[[null, n], ...ownOnes(n)].map(([p, h]) => [['flirtCooldown', '😚 Flirting was used recently'], ['romanceCooldown', '🥰 Romantic tone used recently']].filter(([k]) => h[k])
    .map(([k, text]) => `<p class="small">${text}${p ? ` by ${esc(p.name)}` : ''}. <button data-act="clearCooldown" data-key="${k}" data-who="${esc(p?.key || '')}">Allow again</button></p>`).join('')).join('')}
  </section>
  ${moods ? `<section class="card">
    <h3>Conversation ideas <span class="muted small">(from your UNE tables)</span></h3>
    <div class="row spread">
      <button data-act="uneMood">🎭 How do they act?</button>
      <button data-act="uneDiscuss">🗣 What do they bring up?</button>
    </div>
    <label>Relationship these use
      <select data-npcfield="relationship"><option value="">Match attitude (${esc(relationshipOf({ ...n, relationship: '' }))})</option>
        ${RELATIONSHIPS.map((r) => `<option value="${r}" ${n.relationship === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
  </section>` : ''}
  ${jobsOn() && !n.archived ? `<section class="card">
    <h3>Job board</h3>
    <button class="wide" data-act="askWork">📌 Ask about work</button>
    <p class="muted small">Puts one job from them on the board.</p>
  </section>` : ''}
  <section class="card">
    <h3>This card</h3>
    <div class="row spread">
      <button data-act="npcLook">${n.icon ? esc(n.icon) : '🎨'} Color and emoji</button>
      <button data-act="mythicToggle">${inMythic(n.id) ? '🌀 Take off the Mythic list' : '🌀 Put on the Mythic list'}</button>
    </div>
    <p class="muted small">Mythic's random events can bring back anyone on its Characters list.</p>
    ${OB.obsidianOn() ? `<div class="row spread">
      <button data-act="sendNpc">↗ ${OB.needsSend(n) ? 'Update' : 'Send'} note in Obsidian${OB.needsSend(n) && n.sentAt ? ' •' : ''}</button>
      <span class="muted small">${esc(OB.npcPath(n))}</span>
    </div>` : ''}
    <div class="row spread">
      <button data-act="archiveNpc">${n.archived ? '↩︎ Unarchive' : '🗄 Archive'}</button>
      <button class="danger" data-act="deleteNpc">Delete</button>
    </div>
  </section>`, 'more-tools')}`;
}

// ---------------------------------------------------------------
// KEEPING CONTACT on a card (also reused for factions)
// ---------------------------------------------------------------
function kindOf(h) { return h.level ? h.level : KC.ensureKc(h).stage; }

function arBar(h) {
  const kc = KC.ensureKc(h);
  const [min, max] = KC.limits(h);
  const cells = [];
  for (let v = min; v <= max; v++) cells.push(`<span class="arcell ${v === kc.ar ? 'on' : ''} ${v === 0 ? 'zero' : ''}">${v > 0 ? '+' + v : v}</span>`);
  return `<div class="arbar">${cells.join('')}</div>`;
}

function renderKc(h, isFaction = false, n = null) {
  const kc = KC.ensureKc(h);
  const kind = kindOf(h);
  const tag = isFaction ? 'f' : 'n';
  const why = (fn) => (fn ? fn(h) : '');
  const bondWhy = KC.canCreateBond(h), romWhy = isFaction ? 'x' : KC.canStartRomance(h);
  const label = isFaction ? { outsider: 'Reputation', member: 'Status', leader: 'Leadership' }[h.level] : 'Attitude';
  return `
  <section class="card">
    <h3>Relationship <span class="muted small">(Keeping Contact)</span></h3>
    ${n && several() ? `<div class="chip-row">${[['', 'Whole party'], ...players().map((p) => [p.key, p.name])].map(([k, name]) => `<button class="chip ${kcWho() === k ? 'primary' : ''}" data-act="kcWith" data-key="${esc(k)}">${esc(name)}</button>`).join('')}</div>
      ${kcWho() && !n.toward?.[kcWho()] ? `<p class="muted small">Same as the party, until something changes between them and ${esc(person(kcWho()).name)}.</p>` : ''}` : ''}
    <p><b>${esc(label)} ${h.attitude > 0 ? '+' : ''}${h.attitude}: ${esc(levelName(kind, h.attitude))}</b>
      <span class="muted small">· ${esc({ default: 'Default', bond: 'Bond', romance: 'Romance', outsider: 'Outsider', member: 'Member', leader: 'Leader' }[kind])}</span>
      ${kc.stressed ? ' <span class="att att-1">Stressed</span>' : ''}${kc.pleased ? ' <span class="att att2">Pleased</span>' : ''}
      ${kc.foe ? ' <span class="att att-2">Foe</span>' : ''}${h.hunted ? ' <span class="att att-2">Hunting you</span>' : ''}${h.rebellion ? ' <span class="att att-2">Rebellion</span>' : ''}</p>
    <div class="muted small">Approval rating (AR)</div>${arBar(h)}
    <div class="row spread">
      <select data-kcapprove="${tag}"><option value="">They approve…</option>
        <option value="slight">a little</option><option value="lot">a lot</option><option value="favor">a great favour</option><option value="lifetime">once-in-a-lifetime favour</option></select>
      <select data-kcdisapprove="${tag}"><option value="">They disapprove…</option>
        <option value="slight">a little</option><option value="clear">angered / saddened</option><option value="harm">great harm</option><option value="betrayal">betrayal</option></select>
    </div>
    <div class="row spread">
      ${kind === 'default' || kind === 'outsider' ? `<button data-act="kcBond" data-t="${tag}" ${bondWhy ? 'disabled' : ''} title="${esc(bondWhy)}">${isFaction ? '🤝 Join (Bond)' : '🤝 Create Bond'}</button>` : ''}
      ${kind === 'bond' ? `<button data-act="kcRomance" data-t="${tag}" ${romWhy ? 'disabled' : ''} title="${esc(romWhy)}">💞 Start romance</button>` : ''}
      ${kind === 'bond' || kind === 'member' || kind === 'leader' ? `<button data-act="kcBreak" data-t="${tag}">💔 ${isFaction ? 'Leave' : 'Break Bond'}</button>` : ''}
      ${kind === 'romance' ? '<button data-act="kcEndRomance">💔 End romance</button>' : ''}
      ${kind === 'member' ? `<button data-act="kcLeader" data-t="${tag}">👑 Become leader</button>` : ''}
      ${!isFaction ? '<button data-act="kcAsk">🙏 Ask for something</button>' : ''}
    </div>
    ${bondWhy && (kind === 'default' || kind === 'outsider') ? `<p class="muted small">Bond: ${esc(bondWhy)}.</p>` : ''}
    ${kind === 'bond' && romWhy ? `<p class="muted small">Romance: ${esc(romWhy)}.</p>` : ''}
    ${kind !== 'default' && kind !== 'outsider' && !isFaction ? `<div class="row spread"><span class="small">Their courage on a reroll:</span>
      <button data-act="kcCourage" data-r="fail">Still failed (−1 AR)</button><button data-act="kcCourage" data-r="crit">Critical (+1 AR)</button></div>` : ''}
    ${h.rebellion ? `<div class="row spread"><button data-act="kcRebel" data-r="deposed">Deposed</button><button data-act="kcRebel" data-r="stepdown">Step down</button><button data-act="kcRebel" data-r="won">Won them back</button></div>` : ''}
    <h3>${isFaction ? 'Faction' : 'Personal'} quest</h3>
    <div class="row"><input type="text" data-kcquest="${tag}" value="${esc(kc.quest.name)}" placeholder="What they need help with">
      <span class="small">${kc.quest.done}/3</span></div>
    <div class="row spread">
      <button data-act="kcQuest" data-t="${tag}" ${kc.quest.done >= 3 ? 'disabled' : ''}>✓ Stage done</button>
      <button data-act="kcNag" data-t="${tag}">Neglected it (−1 AR)</button>
      <select data-kcfail="${tag}"><option value="">You failed it…</option><option value="harm">by negligence (great harm)</option><option value="betrayal">on purpose (betrayal)</option></select>
    </div>
    <details class="help"><summary>Manual adjustments</summary>
      <div class="row"><span class="small">AR</span><button data-act="kcAr" data-t="${tag}" data-d="-1">−1</button><button data-act="kcAr" data-t="${tag}" data-d="1">+1</button>
        <label class="toggle small"><input type="checkbox" data-kccond="${tag}:stressed" ${kc.stressed ? 'checked' : ''}> Stressed</label>
        <label class="toggle small"><input type="checkbox" data-kccond="${tag}:pleased" ${kc.pleased ? 'checked' : ''}> Pleased</label></div>
      ${!isFaction ? `<label>Relationship type <select data-kcstage="n">${['default', 'bond', 'romance'].map((st) => `<option ${kc.stage === st ? 'selected' : ''}>${st}</option>`).join('')}</select></label>` : ''}
      ${kc.bondCooldown || kc.romanceCooldown || kc.noImprove ? `<button data-act="kcClear" data-t="${tag}">Clear cooldowns${kc.noImprove ? ' (and hurt feelings)' : ''}</button>` : ''}
    </details>
  </section>`;
}

// ---------------------------------------------------------------
// RELATIONS (NPC ↔ NPC)
// ---------------------------------------------------------------
/** Your side in pairs: your characters, or just "You" when they have no names. */
const mineInPairs = () => (players()[0].key === 'cast:me' ? [['pc', 'You']] : players().map((p) => [p.key, p.name]));
const isMine = (id) => /^(pc|cast):/.test(id);
function renderRelations() {
  const people = state.npcs.filter((n) => !n.archived);
  const opts = (sel) => mineInPairs().map(([k, name]) => `<option value="${esc(k)}" ${sel === k ? 'selected' : ''}>${esc(name)}</option>`).join('') + people.map((n) => `<option value="${n.id}" ${sel === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('');
  const pairs = state.relations.filter((p) => p.kind === 'npc');
  return `
  <section class="card">
    <h3>Between characters</h3>
    <p class="muted small">How two characters get along with each other. What an NPC feels about you${several() ? ' or your characters' : ''} is on their own card.</p>
    ${pairs.map((p) => {
      const kc = KC.ensureKc(p);
      return `<div class="pair">
        <div class="row spread"><b>${esc(KC.pairName(p))}</b><span>${attBadge(p.attitude)} <span class="small">${esc(levelName(kc.stage, p.attitude))}</span>
          ${kc.stressed ? '<span class="att att-1">Stressed</span>' : ''}${kc.pleased ? '<span class="att att2">Pleased</span>' : ''}${kc.crush ? `<span class="att att2">crush: ${esc(kc.crush)}</span>` : ''}</span></div>
        <div class="muted small">AR ${kc.ar > 0 ? '+' : ''}${kc.ar}${kc.nextMod ? ` · next roll ${kc.nextMod > 0 ? '+' : ''}${kc.nextMod}` : ''}</div>
        <div class="chip-row">
          ${['intimacy', 'polite', 'argument'].map((a) => `<button class="chip" data-act="kcPair" data-id="${p.id}" data-a="${a}">${esc(KC.PAIR_ACTIONS[a])}</button>`).join('')}
          <button class="chip" data-act="kcPairAtt" data-id="${p.id}" data-d="-1">−</button><button class="chip" data-act="kcPairAtt" data-id="${p.id}" data-d="1">＋</button>
          <button class="chip" data-act="kcPairStage" data-id="${p.id}">${kc.stage === 'romance' ? 'Romance' : kc.stage === 'bond' ? 'Bond' : 'Default'} ↻</button>
          <button class="chip" data-act="kcPairDel" data-id="${p.id}">✕</button>
        </div></div>`;
    }).join('') || '<p class="muted small">No pairs yet.</p>'}
  </section>
  <section class="card">
    <h3>Add a pair</h3>
    <div class="row"><select id="pair-a">${opts(people[0]?.id)}</select><select id="pair-b">${opts(people[1]?.id || mineInPairs()[0][0])}</select></div>
    <div class="row"><select id="pair-att">${ATTITUDES.map((a) => `<option value="${a.v}" ${a.v === 0 ? 'selected' : ''}>${a.v > 0 ? '+' : ''}${a.v}</option>`).join('')}</select>
      <button data-act="kcPairAdd">＋ Add</button><button data-act="kcPairRandom">🎲 Deal two</button></div>
    <p class="muted small">"Deal two" picks two characters at random (you included), like shuffling character cards, and rolls their backstory if they're new.</p>
  </section>`;
}

// ---------------------------------------------------------------
// FACTIONS
// ---------------------------------------------------------------
function renderFactions() {
  const open = ui.drafts.factionOpen && state.factions.find((f) => f.id === ui.drafts.factionOpen);
  if (open) {
    const ties = state.relations.filter((p) => p.kind === 'ties' && (p.a === open.id || p.b === open.id));
    return `
    <div class="row"><button data-act="factionBack">← All factions</button></div>
    <section class="card"><label>Name <input type="text" data-faction="name" value="${esc(open.name)}"></label>
      <label>Notes <textarea rows="2" data-faction="notes">${esc(open.notes)}</textarea></label>
      ${OB.obsidianOn() ? `<div class="row spread"><button data-act="sendFaction">↗ ${OB.needsSend(open) ? 'Update' : 'Send'} note in Obsidian</button>
        <span class="muted small">${esc(OB.factionPath(open))}</span></div>` : ''}</section>
    ${renderKc(open, true)}
    <section class="card"><h3>Ties with other factions</h3>
      ${ties.map((p) => { const kc = KC.ensureKc(p); const other = KC.nameOf(p.a === open.id ? p.b : p.a);
        return `<div class="pair"><div class="row spread"><b>${esc(other)}</b><span class="small">${p.attitude > 0 ? '+' : ''}${p.attitude} ${esc(levelName('ties', p.attitude))} · AR ${kc.ar}</span></div>
        <div class="chip-row">${['entente', 'mutual', 'heads'].map((a) => `<button class="chip" data-act="kcPair" data-id="${p.id}" data-a="${a}">${esc(KC.PAIR_ACTIONS[a])}</button>`).join('')}
          <button class="chip" data-act="kcPairAtt" data-id="${p.id}" data-d="-1">−</button><button class="chip" data-act="kcPairAtt" data-id="${p.id}" data-d="1">＋</button>
          <button class="chip" data-act="kcPairDel" data-id="${p.id}">✕</button></div></div>`; }).join('') || '<p class="muted small">No ties yet.</p>'}
      <div class="row"><select id="tie-b">${state.factions.filter((f) => f.id !== open.id).map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select>
        <select id="tie-att">${ATTITUDES.map((a) => `<option value="${a.v}" ${a.v === 0 ? 'selected' : ''}>${a.v > 0 ? '+' : ''}${a.v} ${esc(levelName('ties', a.v))}</option>`).join('')}</select>
        <button data-act="kcTieAdd">＋</button></div>
      <label class="toggle small"><input type="checkbox" data-act="kcSides" ${ui.drafts.kcSides !== false ? 'checked' : ''}> Choosing sides: helping this faction annoys its enemies (Ties −2)</label>
    </section>`;
  }
  return `
  <section class="card">
    <div class="row"><input type="text" placeholder="New faction name" data-draft="newFaction" value="${esc(ui.drafts.newFaction || '')}" data-enter="factionAdd">
      <button class="primary" data-act="factionAdd">＋ Add</button></div>
    ${state.factions.map((f) => `<button class="npc-row" data-act="factionOpen" data-id="${f.id}">
      <span class="npc-name">${esc(f.name)}</span>
      <span class="muted small">${esc({ outsider: 'Outsider', member: 'Member', leader: 'Leader' }[f.level])} · ${esc(levelName(f.level, f.attitude))}${f.hunted ? ' · hunting you' : ''}</span>
      ${attBadge(f.attitude)}</button>`).join('') || '<p class="muted small">No factions yet: guilds, cults, kingdoms, crews…</p>'}
  </section>`;
}

// ---------------------------------------------------------------
// TALK (Let's Talk)
// ---------------------------------------------------------------
function renderTalk() {
  const dl = state.dialogue;
  const n = person(LT.withKey());
  const others = party().filter((p) => p.key !== LT.withKey());
  const names = LT.severalTalk();
  const nameOf = (key) => esc(person(key)?.name || 'Someone');
  const eff = MOOD_EFFECTS[dl.mood.name];
  const forced = !dl.ended && LT.forcedTone();
  const choice = ui.drafts.ltChoice; // pending "pick the reaction"
  return `
  <div class="row"><button data-act="leaveTalk">← ${dl.npcId ? esc(n?.name || 'NPC') : 'All NPCs'}</button></div>
  <section class="card">
    <h3>💬 ${names ? `${nameOf(LT.asKey())} and ` : ''}${esc(n?.name || 'NPC')}</h3>
    <p class="small">${attBadge(dl.attitude)} · <b>Mood:</b> ${esc(dl.mood.name)}${dl.mood.rolls ? ` <span class="muted">(${esc(dl.mood.rolls)})</span>` : ''}
      · <b>Topic:</b> ${esc(dl.topic.text)}${dl.topic.roll ? ` <span class="muted">(d10 ${dl.topic.roll})</span>` : ''}</p>
    ${dl.options.advancedMoods && eff ? `<p class="interp small">${esc(dl.mood.name)}: ${esc(eff.text)}${LT.effectActive() ? '' : ' <i>(not active right now)</i>'}</p>` : ''}
  </section>

  ${dl.history.map((h) => `<section class="card exch">
    <div class="muted small">Exchange ${h.n}</div>
    <div>${TONES[h.tone]?.icon || ''} ${names ? nameOf(h.as || LT.asKey()) : 'You'}: <b>${esc(h.tone)}</b>${h.card === 'Wildcard' ? ' (Wildcard)' : ''}${h.lie ? ' · lying' : ''}</div>
    <div class="answer">${REACTIONS[h.reaction]?.icon || ''} ${esc(h.reaction)}${names ? ` <span class="muted small">${esc(n?.name || '')}</span>` : ''}</div>
    <div class="muted small">${esc(LEVEL_NAMES[h.level])}${h.roll != null ? ` · d10 ${h.roll}` : ''}${h.mod ? ` · attitude ${h.mod > 0 ? '+' : ''}${h.mod}` : ''}</div>
    <p class="small">${esc(REACTIONS[h.reaction]?.hint || '')}</p>
    ${h.says ? `<p class="interp">🗣 ${esc(h.says.text)}</p>` : ''}
    <button class="link-btn small" data-act="ltSay" data-n="${h.n}">${h.says ? '↻ Another idea' : '🎲 What do they say?'}</button>
    ${h.notes.length ? `<p class="muted small">${h.notes.map(esc).join(' · ')}</p>` : ''}
    ${renderLines(h)}
  </section>`).join('')}

  ${dl.ended ? renderAftermath(dl, dl.npcId && getNpc(dl.npcId)) : choice ? `
  <section class="card notice"><h3>Pick the reaction</h3>
    ${choice.options.map((o) => `<button class="wide" data-act="ltChoose" data-level="${o.level}">${REACTIONS[o.reaction]?.icon || ''} ${esc(o.reaction)} <span class="muted small">(${esc(LEVEL_NAMES[o.level])})</span></button>`).join('')}
  </section>` : `
  <section class="card">
    <h3>Exchange ${dl.exchange}: choose ${names ? `${nameOf(LT.asKey())}'s` : 'your'} tone</h3>
    ${others.length > 1 ? `<div class="here-row"><span class="muted small">Who talks?</span>${others.map((p) => personChip(p, `data-act="ltAs" data-key="${esc(p.key)}"`, p.key === LT.asKey())).join('')}</div>` : ''}
    ${forced ? `<p class="warn small">Wildcard + ${esc(forced)} drawn together: you must use ${esc(forced)}, and you pick the reaction.</p>` : ''}
    <div class="tones">${dl.hand.map((c) => {
      const why = LT.unusableReason(c);
      const tone = c === 'Wildcard' ? dl.options.wildcard : c;
      const mod = why ? 0 : LT.modifierFor(tone);
      return `<button class="tone ${why ? 'off' : ''}" data-act="ltPlay" data-card="${esc(c)}" ${why || (forced && tone !== forced) ? 'disabled' : ''}>
        <span class="ticon">${TONES[tone]?.icon || '🃏'}</span><b>${esc(c === 'Wildcard' ? `Wildcard (${tone})` : c)}</b>
        ${mod ? `<span class="small">attitude ${mod > 0 ? '+' : ''}${mod}</span>` : ''}
        <span class="small muted">${esc(why || TONES[tone]?.hint || '')}</span></button>`;
    }).join('')}</div>
    ${!LT.anyUsable() && !forced ? `<p class="warn small">No usable tone.</p>
      ${dl.options.hardcore ? `<p class="small">Hardcore: discard one and draw another:</p>${dl.hand.map((c) => `<button data-act="ltRedraw" data-card="${esc(c)}">Swap ${esc(c)}</button>`).join(' ')}` : ''}
      <button class="wide" data-act="ltPlay" data-card="Err…hmm">🤔 Err…hmm</button>` : ''}
    <label class="toggle"><input type="checkbox" data-act="ltLie" ${ui.drafts.ltLie ? 'checked' : ''}> I'm lying in this exchange</label>
    <div class="row spread"><span class="muted small">${dl.deck.length} cards left in the deck${dl.options.hardcore ? ' · Hardcore' : ''}</span>
      <button data-act="ltEnd">End conversation</button></div>
  </section>`}`;
}

// What is said in an exchange goes straight into the log. The exchange keeps
// the ids: h.entry (its own result) and h.lines (the lines you wrote).
const lineKey = (h) => `lt:${state.dialogue.id}:${h.n}`;
const linesOf = (h) => (h.lines || []).map((id) => state.log.find((e) => e.id === id)).filter(Boolean);
const isLast = (h) => h === state.dialogue.history.at(-1);
/** Who did the talking in this exchange. */
const mineIn = (h) => (person(h.as) ? h.as : LT.asKey());
/** Who says the next line: whoever you picked, or else you take turns. */
function speakerIn(h) {
  const last = linesOf(h).at(-1)?.who;
  const picked = ui.drafts[`${lineKey(h)}:who`];
  return (person(picked) && picked) || (last && last !== LT.withKey() ? LT.withKey() : mineIn(h));
}

function renderLines(h) {
  const key = lineKey(h), now = speakerIn(h);
  const said = linesOf(h).map((e) => { const l = drawLine(e); return `<div class="log-entry ${l.cls}" style="${esc(l.style)}"><span class="line-text">${l.html}</span></div>`; }).join('');
  if (!isLast(h) && !ui.drafts[`${key}:open`] && !ui.drafts[key]) return `${said}<button class="link-btn small" data-act="ltOpen" data-n="${h.n}">＋ Write another line here</button>`;
  return `<div class="say-box">${said}
    <div class="here-row">${[...new Set([mineIn(h), LT.withKey(), ...party().map((p) => p.key)])].map((k) => personChip(person(k), `data-act="ltWho" data-n="${h.n}" data-key="${esc(k)}"`, k === now)).join('')}</div>
    <div class="row note-row"><textarea rows="2" data-draft="${esc(key)}" aria-label="What ${esc(person(now).name)} says" placeholder="What ${esc(person(now).name === 'Me' ? 'you say' : `${person(now).name} says`)}">${esc(ui.drafts[key] || '')}</textarea>
      <button class="primary" data-act="ltAdd" data-n="${h.n}">Add</button></div>
    ${said ? '' : '<p class="muted small">Optional. Write as many lines as you like, taking turns; each goes straight into your log.</p>'}</div>`;
}

/** Write the typed line into the log: at the end, or after its own exchange when the conversation has moved on. */
function addLine(h) {
  const key = lineKey(h), text = (ui.drafts[key] || '').trim();
  if (!text) return false;
  const who = speakerIn(h);
  const ids = [h.entry, h.says?.entry, ...(h.lines || [])];
  const after = !isLast(h) && state.log.findLast((e) => ids.includes(e.id));
  const e = after ? insertNote(after.id, text, 'say', who) : addTyped('say', text, who);
  (h.lines ??= []).push(e.id);
  for (const k of [key, `${key}:who`]) delete ui.drafts[k];
  save('dialogue'); emit();
  return true;
}

function renderAftermath(dl, n) {
  const p = ui.drafts.ltPersuade;
  const rel = LT.relation(), kc = KC.ensureKc(rel);
  return `
  <section class="card">
    <h3>Aftermath</h3>
    <p class="small">${esc(dl.endReason)}</p>
    <p class="small">Did anything said (or done) change the relationship? Hurtful words sour things quickly, while kind words alone rarely improve them.</p>
    <div class="row spread">
      <select data-kcapprove="talk"><option value="">They approved…</option><option value="slight">a little</option><option value="lot">a lot</option></select>
      <select data-kcdisapprove="talk"><option value="">They disapproved…</option><option value="slight">a little</option><option value="clear">angered / saddened</option></select>
    </div><p class="muted small">${LT.severalTalk() ? `${esc(person(LT.asKey()).name)} and ${esc(LT.withName())}: ` : ''}AR ${kc.ar > 0 ? '+' : ''}${kc.ar}${kc.stressed ? ' · Stressed' : ''}${kc.pleased ? ' · Pleased' : ''} · ${attBadge(rel.attitude)}</p>
    <h3>Asking for something?</h3>
    <p class="small muted">A final check against their attitude. Adjust for how the conversation went.</p>
    <div class="row spread">
      <button data-act="ltPersuade" data-adj="-1">It went badly</button>
      <button data-act="ltPersuade" data-adj="0">So-so</button>
      <button data-act="ltPersuade" data-adj="1">It went well</button>
    </div>
    ${p ? `<p class="answer">${esc(p.answer)}</p><p class="muted small">d10 ${p.roll} vs ${esc(attitudeName(p.attitude))}</p>
      ${p.but ? `<p class="interp">${esc(p.but)}</p>` : ''}
      ${p.answer.includes('but') ? `<button data-act="ltBut">${p.but ? '↻ Something else' : '🎲 But what?'}</button>` : ''}` : ''}
    ${n && !n.mood ? `<button class="wide" data-act="ltKeepMood">Keep "${esc(dl.mood.name)}" as their personality mood</button>` : ''}
    <button class="primary wide" data-act="ltFinish">Done: log it and close</button>
  </section>`;
}

// ---------------------------------------------------------------
// Sheets: start talk, UNE setup, social options
// ---------------------------------------------------------------
function openStartTalk(key) {
  const partner = person(key);
  const n = key.startsWith('npc:') ? getNpc(key.slice(4)) : {};
  const mine = party().filter((p) => p.key !== key);
  if (!mine.length) return toast('Add another character to talk with them');
  const first = mine.find((p) => p.key === state.voice.who) || mine[0];
  const feels = (as) => { const { attitude } = relationOf(key, as); return `${attBadge(attitude)} ${attitude <= -2 ? 'If they hate you too much to talk at all, expect insults, attacks or flight instead.' : ''}`; };
  const el = sheet(`Talk with ${partner.name}`, `
    ${mine.length > 1 ? `<label>Who talks?
      <select id="lt-as">${mine.map((p) => `<option value="${esc(p.key)}" ${p === first ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : ''}
    <p class="small" id="lt-feels">${feels(first.key)}</p>
    <label>Who starts the conversation?
      <select id="lt-who"><option value="you">You: I pick the topic</option><option value="npc">They do: roll the topic</option></select></label>
    <input type="text" id="lt-topic" placeholder="Your topic (e.g. ask about the missing herbs)">
    <label>Their mood
      <select id="lt-mood">
        <option value="random">Roll (random mood)</option>
        <option value="attitude">Roll based on their attitude</option>
        ${n.mood ? `<option value="personality">Their personality mood (${esc(n.mood)})</option>` : ''}
        <option value="pick">Choose one…</option>
      </select></label>
    <select id="lt-pick" style="display:none">${ALL_MOODS.map((m) => `<option>${m}</option>`).join('')}</select>
    <button class="primary wide" data-start="go">Start</button>`);
  const as = el.querySelector('#lt-as');
  as?.addEventListener('change', () => { el.querySelector('#lt-feels').innerHTML = feels(as.value); });
  const who = el.querySelector('#lt-who'), topic = el.querySelector('#lt-topic');
  const mood = el.querySelector('#lt-mood'), pick = el.querySelector('#lt-pick');
  who.addEventListener('change', () => { topic.style.display = who.value === 'you' ? '' : 'none'; });
  mood.addEventListener('change', () => { pick.style.display = mood.value === 'pick' ? '' : 'none'; });
  el.querySelector('[data-start]').addEventListener('click', () => {
    const dl = LT.startDialogue(key, as?.value || first.key, {
      topic: { by: who.value, text: topic.value.trim() },
      mood: { method: mood.value, name: pick.value },
    });
    closeSheet();
    ui.drafts.npcTalk = true; ui.drafts.ltChoice = null; ui.drafts.ltLie = false; ui.drafts.ltPersuade = null;
    addLog('npc', `Talk with ${partner.name}: ${dl.mood.name} mood`, `${LT.severalTalk() ? `${person(LT.asKey()).name} talks · ` : ''}Attitude ${attitudeName(dl.attitude)} · Topic: ${dl.topic.text}`);
    emit();
  });
}

function openUneSetup() {
  const opts = (sel) => '<option value="">(auto by name)</option>' + visibleTables()
    .slice().sort((a, b) => (a.folder + a.name).localeCompare(b.folder + b.name))
    .map((t) => `<option value="${t.id}" ${sel === t.id ? 'selected' : ''}>${esc(t.folder)} › ${esc(t.name)}</option>`).join('');
  const el = sheet('UNE tables', `
    <p class="small">UNE's tables come from your copy of the book. Paste them with <b>Tables → Bulk paste</b> (e.g. folder <code>UNE</code>).
      If you name the tables like the slots below (e.g. <code># NPC Modifier</code>, <code># Mood: Friendly</code>, <code># Bearing: Scheming</code>),
      they're linked automatically. Otherwise pick each one here. After that the generator rolls them for "In two words", "Compared to you" and "Motivations".</p>
    <p class="small muted">Grid tables in the book (conversation mood, power level, bearing) become one small table per row: e.g. the
      "friendly" row of the mood table is its own table <code># Mood: Friendly</code> with lines like <code>1-2 withdrawn</code>.</p>
    <label>Look in folder <select id="une-folder"><option value="">All folders</option>${folderPaths().map((f) => `<option ${state.une.folder === f ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></label>
    <label>How orderly is this world? <span class="muted small">(this campaign, for how strong people are)</span>
      <select id="une-order">${UNE.R_LEVELS.map((r) => `<option ${state.social.disorder === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
    ${UNE.SLOTS.map((s) => {
      const t = UNE.slotTable(s.id);
      return `<label>${esc(s.label)}${s.optional ? ' <span class="muted small">(optional)</span>' : ''} ${t ? '✓' : '<span class="warn">missing</span>'}
        <select data-slot="${s.id}">${opts(state.une.slots[s.id])}</select></label>`;
    }).join('')}
    <button class="primary wide" data-une="save">Save</button>`);
  el.addEventListener('click', (e) => {
    if (!e.target.closest('[data-une="save"]')) return;
    state.une.folder = el.querySelector('#une-folder').value;
    el.querySelectorAll('[data-slot]').forEach((s) => UNE.setSlot(s.dataset.slot, s.value));
    state.social.disorder = el.querySelector('#une-order').value;
    save('une', 'social'); closeSheet(); toast('UNE tables saved'); emit();
  });
}

function openAsk() {
  const n = current();
  const kc = KC.ensureKc(holder('n', false));
  const el = sheet(`Ask ${n.name} for something`, `
    <p class="small">For something reasonable that they have a reason to consider. Roll 2d6 + Attitude${kc.stage === 'romance' ? ' (+1 romance)' : ''}.</p>
    <label class="toggle"><input type="checkbox" id="ask-debt" ${kc.pleased && !kc.stressed ? '' : 'disabled'}> Call in a debt (+2; needs Pleased, not Stressed)</label>
    <label class="toggle"><input type="checkbox" id="ask-int" ${kc.stage === 'default' ? '' : 'disabled'}> Intimidate them (+2; Attitude −1 and Stressed; not with a Bond)</label>
    <label class="toggle"><input type="checkbox" id="ask-skill"> Use a social skill (+1, once per session)</label>
    <button class="primary wide" data-ask="go">Roll</button>`);
  el.querySelector('[data-ask]').addEventListener('click', () => {
    const h = holder('n');
    const r = KC.askFor(h, { debt: el.querySelector('#ask-debt').checked, intimidate: el.querySelector('#ask-int').checked, skill: el.querySelector('#ask-skill').checked });
    closeSheet();
    finishKc(h, `Asked ${KC.titleOf(h)} for something: ${r.band === 'miss' ? 'No' : 'Yes'}`, r);
  });
}

// Random name picker: 6 suggestions, tap one to use it.
function openNames(n) {
  const ns = nameSettings();
  const tableOpts = visibleTables().slice().sort((a, b) => (a.folder + a.name).localeCompare(b.folder + b.name))
    .map((t) => `<option value="${t.id}" ${ns.tableId === t.id ? 'selected' : ''}>${esc(t.folder)} › ${esc(t.name)}</option>`).join('');
  const el = sheet(`Name for ${n.name}`, `
    <div id="name-list" class="chip-row"></div>
    <button class="wide" data-nm="reroll">🎲 More names</button>
    <h3>Source <span class="muted small">(this campaign)</span></h3>
    <select id="nm-mode">
      <option value="builtin" ${ns.mode === 'builtin' ? 'selected' : ''}>Built-in generator</option>
      <option value="table" ${ns.mode === 'table' ? 'selected' : ''}>One of my tables (full names)</option>
      <option value="syllables" ${ns.mode === 'syllables' ? 'selected' : ''}>One of my tables, joined syllables</option>
    </select>
    <select id="nm-style">${Object.entries(STYLES).map(([k, v]) => `<option value="${k}" ${ns.style === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
    <select id="nm-table"><option value="">Choose a table…</option>${tableOpts}</select>
    <div class="row" id="nm-parts"><span class="small">Syllables</span>
      <input type="number" class="narrow" id="nm-min" min="1" max="5" value="${ns.minParts || 2}"> to
      <input type="number" class="narrow" id="nm-max" min="1" max="5" value="${ns.maxParts || 3}"></div>`);
  const $ = (id) => el.querySelector(id);
  const sync = () => {
    const mode = $('#nm-mode').value;
    $('#nm-style').style.display = mode === 'builtin' ? '' : 'none';
    $('#nm-table').style.display = mode === 'builtin' ? 'none' : '';
    $('#nm-parts').style.display = mode === 'syllables' ? '' : 'none';
    saveNameSettings({ mode, style: $('#nm-style').value, tableId: $('#nm-table').value,
      minParts: +$('#nm-min').value || 2, maxParts: +$('#nm-max').value || 3 });
    const list = mode !== 'builtin' && !$('#nm-table').value ? [] : randomNames(6);
    $('#name-list').innerHTML = list.length
      ? list.map((x) => `<button class="chip" data-pick="${esc(x)}">${esc(x)}</button>`).join('')
      : '<p class="muted small">Choose a table below.</p>';
  };
  el.addEventListener('change', sync);
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-nm="reroll"]')) sync();
    const p = e.target.closest('[data-pick]');
    if (p) { updateNpc(n.id, { name: p.dataset.pick }); closeSheet(); toast(`Named ${p.dataset.pick}`); }
  });
  sync();
}

function openSocialSetup() {
  const s = state.social;
  const el = sheet('Conversation options (this campaign)', `
    <label>Your Wildcard tone <span class="muted small">(a tone your PC leans on: one extra copy in the deck)</span>
      <select id="so-wild"><option value="">None</option>${[...BASE_TONES, 'Flirting', 'Romantic'].map((t) => `<option ${s.wildcard === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="toggle"><input type="checkbox" id="so-adv" ${s.advancedMoods ? 'checked' : ''}> Moods have mechanical effects (Advanced Moods)</label>
    <label class="toggle"><input type="checkbox" id="so-flirt" ${s.flirting ? 'checked' : ''}> Include the Flirting tone when allowed</label>
    <label class="toggle"><input type="checkbox" id="so-hard" ${s.hardcore ? 'checked' : ''}> Hardcore mode (only the 3 cards drawn at the start)</label>
    <label class="toggle"><input type="checkbox" id="so-port" ${s.porting !== false ? 'checked' : ''}> Keeping Contact porting: shifts past the end of the scale roll extra d10s</label>
    <label>Update relationships: how volatile?
      <select id="so-vol">${[[3, 'Normal (1–3 changes)'], [4, 'Volatile (1–4)'], [5, 'Very volatile (1–5)']].map(([v, l]) => `<option value="${v}" ${(s.volatility || 3) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <button class="primary wide" data-so="save">Save</button>
    <p class="muted small">${esc(CREDIT)}</p>`);
  el.addEventListener('click', (e) => {
    if (!e.target.closest('[data-so="save"]')) return;
    Object.assign(state.social, {
      wildcard: el.querySelector('#so-wild').value, advancedMoods: el.querySelector('#so-adv').checked,
      flirting: el.querySelector('#so-flirt').checked, hardcore: el.querySelector('#so-hard').checked,
      porting: el.querySelector('#so-port').checked, volatility: +el.querySelector('#so-vol').value,
    });
    save('social'); closeSheet(); toast('Saved'); emit();
  });
}

// ---------------------------------------------------------------
// Field edits on the card
// ---------------------------------------------------------------
export function onChange(el) {
  // Keeping Contact selects (cards, factions, the talk aftermath)
  const t = el.dataset.kcapprove || el.dataset.kcdisapprove || el.dataset.kcfail;
  if (t && el.value) {
    const h = holder(t);
    if (!h) return;
    const level = el.value;
    let r;
    if (el.dataset.kcapprove) {
      r = KC.approve(h, level);
      // Choosing sides: their enemies disapprove at the same level.
      if (h.level && ui.drafts.kcSides !== false && (level === 'slight' || level === 'lot')) {
        for (const enemy of KC.enemiesOf(h.id)) {
          const e = KC.disapprove(enemy, level === 'slight' ? 'slight' : 'clear');
          addLog('npc', `${enemy.name} disapproves (choosing sides): AR ${e.after}`, e.roll ? `d6 ${e.roll}` : '', '');
        }
      }
    } else r = KC.disapprove(h, level);
    finishKc(h, `${KC.titleOf(h)} ${el.dataset.kcapprove ? 'approves' : 'disapproves'} (${el.selectedOptions[0].text})`, r);
    return;
  }
  if (el.dataset.kcquest) { const h = holder(el.dataset.kcquest); KC.ensureKc(h).quest.name = el.value.trim(); saveKc(); return; }
  if (el.dataset.kccond) { const [tg, cond] = el.dataset.kccond.split(':'); KC.ensureKc(holder(tg))[cond] = el.checked; saveKc(); emit(); return; }
  if (el.dataset.kcstage) { const h = holder('n'); KC.ensureKc(h).stage = el.value; KC.clampAr(h); saveKc(); emit(); return; }
  if (el.dataset.faction) { const f = holder('f'); f.updatedAt = Date.now(); f[el.dataset.faction] = el.dataset.faction === 'name' ? (el.value.trim() || f.name) : el.value; saveKc(); return; }
  const n = getNpc(ui.drafts.npcOpen);
  if (!n) return;
  if (el.dataset.npcfield) {
    const f = el.dataset.npcfield;
    if (f === 'attitude') updateNpc(n.id, { attitude: +el.value });
    else updateNpc(n.id, { [f]: f === 'name' ? (el.value.trim() || n.name) : el.value });
  }
  if (el.dataset.toward) setToward(n, el.dataset.toward, el.value);
  if (el.dataset.npccheck) updateNpc(n.id, { [el.dataset.npccheck]: el.checked });
}

/** One character's own attitude, or '' = the same as the party again. */
async function setToward(n, key, value) {
  const own = n.toward?.[key];
  const kc = own && KC.ensureKc(own);
  if (value !== '') ownFeelings(n, key).attitude = +value;
  else if (own && (!(kc.ar || kc.stressed || kc.pleased || kc.foe || kc.stage !== 'default' || kc.quest.name || kc.quest.done)
    || await askConfirm(`${n.name} has a history with ${person(key).name}: approval, a bond or a quest. Drop it and use the party's again?`, 'Drop it'))) delete n.toward[key];
  updateNpc(n.id, {});
}

const current = () => getNpc(ui.drafts.npcOpen);
const changedCount = () => [...state.npcs, ...state.factions].filter((h) => h.sentAt && OB.needsSend(h)).length;
/** The relationship holder a control refers to: 'n' card, 'f' faction, 'talk' the NPC being talked to. */
const kcWho = () => (several() && players().some((p) => p.key === ui.drafts.kcWho) ? ui.drafts.kcWho : '');
function holder(tag, change = true) {
  if (tag === 'f') return state.factions.find((f) => f.id === ui.drafts.factionOpen);
  if (tag === 'talk') return state.dialogue && LT.relation(change);
  return kcWho() ? relationOf(`npc:${ui.drafts.npcOpen}`, kcWho(), change) : getNpc(ui.drafts.npcOpen);
}
function saveKc() { save('npcs', 'factions', 'relations'); }
function finishKc(h, title, r) {
  h.updatedAt = Date.now();
  const bits = [r.roll ? `d6 ${r.roll}` : '', r.dice?.length ? `2d6 [${r.dice.join('+')}]${r.mod ? ` ${r.mod > 0 ? '+' : ''}${r.mod}` : ''} = ${r.total}` : '',
    r.after !== undefined ? `AR ${r.before} → ${r.after}` : '', ...(r.notes || []), r.text || ''].filter(Boolean);
  addLog('npc', title, bits.join(' · '), [...(r.notes || []), r.text || ''].filter(Boolean).join('\n'));
  ui.results.npcs = h.level ? null : { npcId: h.npc || h.id, tools: true, html: `<div class="answer small-answer">${esc(title)}</div><p class="small">${bits.map(esc).join('<br>')}</p>` };
  toast((bits.at(-1) || title).slice(0, 110));
  saveKc(); emit();
}
/** A result on the card: under the three big buttons, or on top of "More tools" for what is in there. */
function show(n, html, tools = false) { ui.results.npcs = { npcId: n.id, html, tools }; emit(); }
function needUne(group) {
  const miss = UNE.missingSlots(group);
  if (miss.length) { toast(`UNE tables: missing ${miss.map((s) => s.label).slice(0, 2).join(', ')}${miss.length > 2 ? '…' : ''}`); return true; }
  return false;
}

// ---------------------------------------------------------------
// Actions
// ---------------------------------------------------------------
/** Roll someone new. fields: already on the card. done(npc) runs once they have one. */
export function makePerson(fields, done, note = '') {
  const n = { ...newNpc(''), ...fields };
  openMaker({ ...maker(n), fresh: true }, { title: 'New NPC', note, saveLabel: 'Add NPC', save: () => {
    n.name ||= 'New NPC';
    addNpc(n);
    addLog('npc', `New NPC: ${n.name}${n.role ? `, ${n.role}` : ''}`, summary(read(maker(n))));
    done(n);
  } });
}

export const actions = {
  ...peekActions,
  ...Fellow.actions,
  openAt: recallActions.openAt,
  askWork: () => { const n = getNpc(ui.drafts.npcOpen); if (n) askAboutWork(n); },
  historyAll: recallActions.historyAll,
  openPlace: (el) => openPlace(el.dataset.id),
  newNpc: () => {
    const n = addNpc(newNpc((ui.drafts.npcSearch || '').trim() || 'New NPC'));
    ui.drafts.npcOpen = n.id; ui.drafts.npcSearch = '';
    (ui.folds ??= {})[`npc:${n.id}:name`] = true; // no name yet
    emit();
  },
  makeNpc: () => {
    makePerson({}, (n) => {
      ui.drafts.npcOpen = n.id; ui.results.npcs = null;
      document.getElementById('main').scrollTop = 0;
      emit();
    });
  },
  npcMaker: () => { const n = current(); openMaker(maker(n), { title: n.name, save: () => updateNpc(n.id, { name: n.name }) }); },
  toggleArchived: () => { ui.drafts.npcArchived = !ui.drafts.npcArchived; emit(); },
  openNpc: (el) => { ui.drafts.npcOpen = el.dataset.id; ui.results.npcs = null; emit(); },
  back: () => { ui.drafts.npcOpen = null; emit(); },
  resumeTalk: () => { ui.drafts.npcTalk = true; emit(); },
  leaveTalk: () => { ui.drafts.npcTalk = false; ui.drafts.npcOpen = state.dialogue?.npcId; emit(); },
  talkPick: () => (state.dialogue ? actions.resumeTalk() : openPeople({ title: 'Talk with whom?', pick: openStartTalk })),
  socialSetup: () => openSocialSetup(),
  uneSetup: () => openUneSetup(),

  mythicToggle: () => {
    const n = current();
    if (inMythic(n.id)) { removeFromMythic(n.id); toast('Removed from Characters list'); }
    else if (addToMythic(n.id)) toast('Added to Mythic Characters'); else toast('Characters list is full (25)');
  },
  clearCooldown: (el) => { const n = current(); delete (n.toward?.[el.dataset.who] || n)[el.dataset.key]; updateNpc(n.id, {}); },
  kcWith: (el) => { ui.drafts.kcWho = el.dataset.key; emit(); },
  archiveNpc: () => { const n = current(); updateNpc(n.id, { archived: !n.archived }); if (!n.archived) ui.drafts.npcOpen = null; emit(); },
  deleteNpc: async () => {
    const n = current();
    if (!(await askConfirm(`Delete ${n.name}? Their card is gone for good (Archive keeps it instead).`, 'Delete'))) return;
    deleteNpc(n.id); ui.drafts.npcOpen = null; emit();
  },

  nameGen: () => openNames(current()),

  // ----- Obsidian -----
  sendNpc: () => {
    const n = current();
    const link = OB.replaceURI(OB.npcPath(n), OB.npcNote(n));
    OB.markSent(n); save('npcs'); emit();
    OB.go(link);
  },
  sendFaction: () => {
    const f = holder('f');
    const link = OB.replaceURI(OB.factionPath(f), OB.factionNote(f));
    OB.markSent(f); save('factions'); emit();
    OB.go(link);
  },
  sendOverview: () => {
    const v = OB.vault();
    const link = OB.replaceURI(v.overviewNote || 'Campaign Overview', OB.overviewNote());
    OB.go(link);
  },
  zipCampaign: async () => {
    const files = OB.campaignFiles(toMarkdown(state.log));
    const blob = OB.makeZip(files);
    const name = `${OB.safeName(state.campaigns.list.find((c) => c.id === state.campaigns.active)?.name || 'Campaign')} notes.zip`;
    const file = new File([blob], name, { type: 'application/zip' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); } catch { /* cancelled */ }
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    const now = Date.now();
    [...state.npcs, ...state.factions].forEach((h) => { h.sentAt = now; });
    save('npcs', 'factions'); emit();
    toast(`${files.length} notes exported`);
  },

  // ----- Keeping Contact -----
  npcSub: (el) => { ui.drafts.npcSub = el.dataset.sub; ui.results.kcUpdate = null; emit(); },
  kcUpdate: () => {
    const out = KC.updateRelationships(state.social.volatility || 3);
    ui.results.kcUpdate = out;
    addLog('npc', 'Relationships updated', out.map((r) => `${r.name}: ${r.text}`).join('\n') || 'No changes.');
    emit();
  },
  kcBond: (el) => { const h = holder(el.dataset.t); finishKc(h, `${KC.titleOf(h)}: Create Bond`, KC.createBond(h)); },
  kcBreak: async (el) => {
    const h = holder(el.dataset.t);
    let treason = false;
    if (h.level) treason = await askConfirm(`Does ${KC.titleOf(h)} treat leaving as treason? (Yes = no roll, worst result.)`, 'Yes, treason');
    finishKc(h, `${KC.titleOf(h)}: ${h.level ? 'Leave faction' : 'Break Bond'}`, KC.breakBond(h, 0, treason));
  },
  kcRomance: () => { const h = holder('n'); finishKc(h, `${KC.titleOf(h)}: Start romance`, KC.startRomance(h)); },
  kcEndRomance: async () => {
    const h = holder('n');
    if (!(await askConfirm(`End the romance with ${KC.titleOf(h)} on good terms?`, 'End it'))) return;
    finishKc(h, `${KC.titleOf(h)}: End romance`, KC.endRomance(h));
  },
  kcLeader: (el) => { const h = holder(el.dataset.t); finishKc(h, `${KC.titleOf(h)}: new leader`, { text: KC.becomeLeader(h) }); },
  kcRebel: (el) => {
    const f = holder('f');
    const r = el.dataset.r;
    if (r === 'won') { f.rebellion = false; }
    else { f.rebellion = false; f.level = 'outsider'; f.attitude = -2; f.hunted = r === 'deposed'; }
    finishKc(f, `${f.name}: ${{ deposed: 'deposed', stepdown: 'stepped down', won: 'rebellion ends' }[r]}`, { text: r === 'won' ? 'You keep Leadership at -2; the rebellion is over.' : `Outsider, Reputation -2${f.hunted ? ', and they hunt you' : ''}.` });
  },
  kcAsk: () => openAsk(),
  kcCourage: (el) => { const h = holder('n'); finishKc(h, `${KC.titleOf(h)} gave you courage`, KC.courage(h, el.dataset.r)); },
  kcQuest: (el) => { const h = holder(el.dataset.t); finishKc(h, `${KC.titleOf(h)}: quest progress`, { text: KC.questStage(h) }); },
  kcNag: (el) => { const h = holder(el.dataset.t); finishKc(h, `${KC.titleOf(h)} is getting naggy`, KC.questNag(h)); },
  kcAr: (el) => { const h = holder(el.dataset.t); finishKc(h, `${KC.titleOf(h)}: AR adjusted`, KC.changeAR(h, +el.dataset.d)); },
  kcClear: (el) => { const kc = KC.ensureKc(holder(el.dataset.t)); kc.bondCooldown = kc.romanceCooldown = kc.noImprove = false; saveKc(); emit(); },
  kcSides: (el) => { ui.drafts.kcSides = el.checked; },
  kcPair: (el) => {
    const p = state.relations.find((x) => x.id === el.dataset.id);
    const r = KC.pairAction(p, el.dataset.a);
    addLog('npc', `${KC.pairName(p)}: ${KC.PAIR_ACTIONS[el.dataset.a]}`, `2d6 [${r.dice.join('+')}]${r.mod ? ` ${r.mod > 0 ? '+' : ''}${r.mod}` : ''} = ${r.total}${r.d6 ? ` · d6 ${r.d6}` : ''} · ${r.text}`, r.text);
    toast(r.text.slice(0, 110));
    saveKc(); emit();
  },
  kcPairAtt: (el) => { const p = state.relations.find((x) => x.id === el.dataset.id); p.attitude = Math.max(-2, Math.min(2, p.attitude + +el.dataset.d)); saveKc(); emit(); },
  kcPairStage: (el) => { const kc = KC.ensureKc(state.relations.find((x) => x.id === el.dataset.id)); kc.stage = { default: 'bond', bond: 'romance', romance: 'default' }[kc.stage]; saveKc(); emit(); },
  kcPairDel: async (el) => {
    if (!(await askConfirm('Remove this relationship?', 'Remove'))) return;
    state.relations = state.relations.filter((x) => x.id !== el.dataset.id); saveKc(); emit();
  },
  kcPairAdd: () => {
    const a = document.getElementById('pair-a').value, b = document.getElementById('pair-b').value;
    if (a === b) return toast('Pick two different characters');
    if (isMine(a) !== isMine(b)) return toast(`That's on ${KC.nameOf(isMine(a) ? b : a)}'s own card, under Attitude`);
    if (state.relations.some((p) => p.kind === 'npc' && ((p.a === a && p.b === b) || (p.a === b && p.b === a)))) return toast('That pair already exists');
    const att = +document.getElementById('pair-att').value;
    const p = KC.addPair(a, b, 'npc', att);
    const bs = BACKSTORIES[String(att)][rollDie(6) - 1];
    p.notes = bs;
    addLog('npc', `${KC.pairName(p)}: ${levelName('default', att)}`, `Backstory: ${bs}`);
    toast(`Backstory: ${bs}`);
  },
  kcPairRandom: () => {
    const pool = [...mineInPairs().map(([k]) => k), ...state.npcs.filter((n) => !n.archived).map((n) => n.id)];
    if (pool.length < 2) return toast('Add at least one NPC first');
    const a = pool.splice(rollDie(pool.length) - 1, 1)[0];
    const b = pool[rollDie(pool.length) - 1];
    if (isMine(a) !== isMine(b)) { // that's on the NPC's own card
      const text = `${KC.nameOf(a)} & ${KC.nameOf(b)}`;
      addLog('npc', `Dealt: ${text}`); toast(text); return;
    }
    let p = state.relations.find((x) => x.kind === 'npc' && ((x.a === a && x.b === b) || (x.a === b && x.b === a)));
    if (!p) {
      p = KC.addPair(a, b, 'npc', 0);
      p.notes = BACKSTORIES['0'][rollDie(6) - 1];
    }
    addLog('npc', `Dealt: ${KC.pairName(p)}`, p.notes ? `Backstory: ${p.notes}` : '');
    toast(`${KC.pairName(p)}${p.notes ? `: ${p.notes}` : ''}`);
    saveKc(); emit();
  },
  factionAdd: () => {
    const name = (ui.drafts.newFaction || '').trim();
    if (!name) return toast('Name the faction');
    const f = KC.addFaction(name); ui.drafts.newFaction = ''; ui.drafts.factionOpen = f.id; emit();
  },
  factionOpen: (el) => { ui.drafts.factionOpen = el.dataset.id; emit(); },
  factionBack: () => { ui.drafts.factionOpen = null; emit(); },
  kcTieAdd: () => {
    const f = holder('f'); const b = document.getElementById('tie-b')?.value;
    if (!b) return toast('Add another faction first');
    if (state.relations.some((p) => p.kind === 'ties' && ((p.a === f.id && p.b === b) || (p.a === b && p.b === f.id)))) return toast('Those ties already exist');
    KC.addPair(f.id, b, 'ties', +document.getElementById('tie-att').value);
  },
  kcFirstImpression: () => {
    const n = current();
    const r = rollDie(6);
    const shift = r === 1 ? -1 : r === 6 ? 1 : 0;
    const att = Math.max(-2, Math.min(2, n.attitude + shift));
    const imp = FIRST_IMPRESSIONS[String(att)][rollDie(6) - 1];
    updateNpc(n.id, { attitude: att });
    finishKc(n, `${n.name}: first impression`, { text: `${shift ? `Your hunch was off (d6 ${r}): Attitude ${att > 0 ? '+' : ''}${att}. ` : `Hunch confirmed (d6 ${r}). `}"${imp}"` });
  },

  // ----- UNE -----
  uneMood: () => {
    const n = current(); const rel = relationshipOf(n);
    const m = UNE.conversationMood(rel);
    if (!m) return toast(`UNE tables: Conversation mood: ${rel} table missing`);
    addLog('npc', `${n.name} is ${m.text} (UNE mood, ${rel})`);
    show(n, `<div class="muted">${esc(rel)} relationship</div><div class="answer">${esc(m.text)}</div><div class="muted small">d100 ${m.roll}</div>`, true);
    toast(m.text);
  },
  uneDiscuss: () => {
    if (needUne('focus')) return;
    const n = current(); const x = UNE.discussion('');
    if (!x.bearing) return toast(`UNE tables: Bearing: ${x.demeanor} table missing`);
    const text = UNE.discussionText(x, n.name);
    addLog('npc', text);
    show(n, `<div class="muted">${esc(x.demeanor)}</div><div class="answer">${esc(x.bearing.text)} · ${esc(x.focus.text)}</div><p class="small">${esc(text)}</p>`, true);
    toast(text);
  },

  /** To Play, with Say and this NPC already chosen. */
  npcSpeak: () => {
    Object.assign(state.voice, { mode: 'say', who: `npc:${current().id}` });
    save('voice');
    Object.assign(ui, { tab: 'log', logSession: null, logRead: false, logPick: null });
    emit();
    requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector('#main [data-draft="note"]')?.focus()));
  },
  npcLook: () => openLook({ who: `npc:${current().id}` }),

  // ----- What they say (general table) -----
  npcSay: () => sayOnCard(moodForAttitude(current().attitude)),
  npcSayAs: (el) => sayOnCard(el.dataset.mood, ui.results.npcs?.entry),
  ltSay: (el) => {
    const h = exchange(el);
    const r = rollGeneral('general-npc-says', moodForReaction(h.reaction));
    const entry = addTableRoll(r, sayTitle(person(LT.withKey())), h.says && { id: h.says.entry });
    h.says = { text: r.text, entry: entry.id };
    save('dialogue'); emit();
  },
  ltBut: () => {
    const p = ui.drafts.ltPersuade;
    p.but = rollGeneral('general-complications', p.answer.startsWith('Yes') ? 'NPC: yes, but' : 'NPC: no, but').text;
    emit();
  },

  // ----- Let's Talk -----
  ltWho: (el) => { ui.drafts[`${lineKey(exchange(el))}:who`] = el.dataset.key; emit(); focusLine(exchange(el)); },
  ltAs: (el) => LT.setSpeaker(el.dataset.key),
  ltOpen: (el) => { ui.drafts[`${lineKey(exchange(el))}:open`] = true; emit(); focusLine(exchange(el)); },
  ltAdd: (el) => { const h = exchange(el); if (!addLine(h)) toast('Type a line first'); focusLine(h); },
  talk: () => {
    const n = current();
    const same = state.dialogue && LT.withKey() === `npc:${n.id}`;
    if (state.dialogue && !state.dialogue.ended && !same) return toast(`Finish the conversation with ${LT.withName()} first`);
    if (same) { ui.drafts.npcTalk = true; return emit(); }
    openStartTalk(`npc:${n.id}`);
  },
  ltLie: (el) => { ui.drafts.ltLie = el.checked; },
  ltPlay: (el) => {
    const r = LT.playCard(el.dataset.card, { lie: !!ui.drafts.ltLie });
    if (!r) return toast("That tone can't be used");
    if (r.needsChoice) { ui.drafts.ltChoice = { card: el.dataset.card, options: r.needsChoice }; return emit(); }
    logExchange(r);
  },
  ltChoose: (el) => {
    const c = ui.drafts.ltChoice;
    ui.drafts.ltChoice = null;
    const r = LT.playCard(c.card, { lie: !!ui.drafts.ltLie, chosen: el.dataset.level });
    if (r && !r.needsChoice) logExchange(r);
  },
  ltRedraw: (el) => LT.hardcoreRedraw(el.dataset.card),
  ltEnd: async () => { if (await askConfirm('End the conversation now?', 'End')) LT.endDialogue(); },
  ltPersuade: (el) => { ui.drafts.ltPersuade = LT.persuade(+el.dataset.adj); emit(); },
  ltKeepMood: () => { const dl = state.dialogue; updateNpc(dl.npcId, { mood: dl.mood.name }); toast('Saved as personality mood'); },
  ltFinish: () => {
    state.dialogue.history.forEach(addLine); // a line you typed but didn't add
    const s = LT.summary();
    const p = ui.drafts.ltPersuade;
    const n = LT.relation();
    addLog('npc', s.title, s.body + (p ? `\nAsked for something: **${p.answer}** (d10 ${p.roll})${p.but ? `\nBut: ${p.but}` : ''}` : '') + (n ? `\nAttitude now: ${attitudeName(n.attitude)}` : ''),
      // The scene note already has each exchange, so only the outcome goes there.
      [p ? `Asked for something: **${p.answer}**` : '', p?.but ? `But: ${p.but}` : '', n ? `Attitude now: ${attitudeName(n.attitude)}` : ''].filter(Boolean).join('\n'));
    const id = state.dialogue.npcId;
    LT.closeDialogue();
    ui.drafts.npcTalk = false; ui.drafts.ltPersuade = null; ui.drafts.npcOpen = id;
    emit();
  },
};

const exchange = (el) => state.dialogue.history.find((x) => x.n === +el.dataset.n);
/** Keep the keyboard up for the next line. */
const focusLine = (h) => requestAnimationFrame(() => document.querySelector(`[data-draft="${CSS.escape(lineKey(h))}"]`)?.focus());
const sayTitle = (n) => `What ${n?.name || 'the NPC'} says`;
/** Roll what the open card's NPC says, and offer the other moods. */
function sayOnCard(mood, replace = null) {
  const n = current();
  const r = rollGeneral('general-npc-says', mood);
  const entry = addTableRoll(r, sayTitle(n), replace);
  show(n, `<div class="muted">🗣 ${esc(mood)}</div><div class="answer small-answer">${esc(r.text)}</div>
    <div class="muted small">d${r.size} ${r.shown}</div>
    <div class="chip-row">${SAY_MOODS.map((m) => `<button class="chip ${m === mood ? 'primary' : ''}" data-act="npcSayAs" data-mood="${m}">${m === mood ? '↻ ' : ''}${m}</button>`).join('')}</div>`);
  ui.results.npcs.entry = entry;
}

function logExchange(r) {
  ui.drafts.ltLie = false;
  r.entry = addLog('npc', `${LT.withName()}: ${r.tone}${LT.severalTalk() ? ` (${person(LT.asKey()).name})` : ''} → **${r.reaction}**`,
    [`${LEVEL_NAMES[r.level]}${r.roll != null ? ` (d10 ${r.roll})` : ''}`, ...r.notes].join(' · '), r.notes.join('\n')).id;
  save('dialogue');
}

