// =============================================================
// views/wrapup.js — 🏁 Wrap up: the end of a session in one go
// -------------------------------------------------------------
// Rewards for each Sword World character, then a backup and the next
// session with one button. In any other game it's only that last page.
// Nothing new is saved: rewards go to the character's history as with
// End of session, and each one counts as soon as you tap Add, so you
// can close this halfway.
// =============================================================

import { ui, emit } from '../state.js';
import { startSession, currentSession, sessionTitle, sceneNow, sceneTitle, updateScene } from '../log.js';
import { gameOn } from '../games.js';
import { fight } from '../swfight.js';
import * as B from '../swbuilder.js';
import * as T from '../swline.js';
import { rewardForm } from './swplay.js';
import { backupNow, lastBackupText } from './settings.js';
import { esc, sheet, closeSheet, toast } from '../ui.js';

const played = () => currentSession().some((e) => e.kind !== 'session');

export function openWrapUp() {
  const el = sheet('Wrap up session', '');
  const body = el.querySelector('.sheet-body');
  const since = currentSession()[0]?.ts || 0;
  const pcs = gameOn('swordworld') && B.book() ? B.builtPcs() : [];
  const starred = pcs.length > 0 && T.active() && !!T.trip(); // Daemon's Line pays XP for ★ at a Guild
  let i = 0;        // the character on screen
  let form = null;  // their rewards
  let same = {};    // what you filled in for the one before
  const said = [];  // "Tam: +1,500 XP"

  const show = (html) => { body.innerHTML = html; body.scrollTop = 0; };

  function character() {
    if (i >= pcs.length) { finish(); return; }
    const c = pcs[i];
    // A quest or job may have paid them already.
    const paid = (c.build.ledger || []).filter((l) => l.session && l.ts >= since);
    form = rewardForm(c, paid.length ? { goal: 'none', growth: false } : same);
    show(`<h3>${esc(c.name)}${pcs.length > 1 ? ` <span class="muted small">${i + 1} of ${pcs.length}</span>` : ''}</h3>
      ${fight() ? '<p class="warn small">A fight is still going. Its monsters only count once you end it.</p>' : ''}
      ${paid.length ? `<p class="warn small">Already rewarded this session: ${esc(paid.map((l) => l.what).join(', '))}. Skip, unless there is more to add.</p>`
    : Object.keys(same).length ? '<p class="muted small">Goal, money, other XP and reputation are the same as for the character before.</p>' : ''}
      ${form.html}
      <div class="row spread"><button data-do="skip" class="${paid.length ? 'primary' : ''}">Skip</button><button data-do="add" class="${paid.length ? '' : 'primary'}">Add to ${esc(c.name)}</button></div>`);
    form.start(body);
  }

  function finish() {
    form = null;
    const scene = sceneNow();
    show(`${said.length ? `<p class="small">✓ ${said.map(esc).join('<br>✓ ')}</p>` : ''}
      ${starred && !said.length ? `<p class="small">In Daemon's Line, XP comes from spending ★ at a Guild, so there are no rewards to add here.</p><button class="chip" data-do="rewards">Add rewards anyway</button>` : ''}
      ${played() ? `${scene ? `<label>What do you want to do next time? <span class="muted small">(${esc(sceneTitle(scene))}, optional)</span>
        <input type="text" id="wu-next" value="${esc(scene.next)}" placeholder="Find out who he was running from"></label>` : ''}
      <label>Name of the next session <input type="text" id="wu-name" value="${esc(sessionTitle())}"></label>
      <p class="muted small">Keep the date as the name, and it changes to the day you play.</p>
      <button class="primary wide" data-do="both">⇪ Back up and start the next session</button>
      <button class="wide" data-do="start">Start it without a backup</button>`
    : '<p class="small">Nothing is written in this session yet, so it stays open.</p><button class="primary wide" data-do="backup">⇪ Back up everything</button>'}
      <p class="muted small">Your device asks where to put the file: choose Save to Files, then Save. It holds every campaign. Last backup: ${esc(lastBackupText())}.</p>`);
  }

  function next() {
    const name = body.querySelector('#wu-name').value.trim();
    startSession(name);
    ui.logSession = ui.logPick = null;
    ui.logRead = false;
    closeSheet(); emit();
  }

  body.addEventListener('input', (e) => { if (e.target.id === 'wu-next') updateScene(sceneNow().id, { next: e.target.value.trim() }); });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-do]');
    const act = b?.dataset.do;
    if (act === 'rewards') character();
    if (act === 'skip') { i += 1; character(); }
    if (act === 'add') {
      const c = pcs[i];
      const o = form.read();
      const r = form.apply();
      if (!r) return;
      if (o.goal !== 'none') same = { goal: o.goal, what: o.what, xp: o.xp, g: o.g, rep: o.rep };
      said.push(`${c.name}: ${r}`);
      i += 1; character();
    }
    if (act === 'start') { next(); toast('A new session is ready'); }
    if (act === 'both' || act === 'backup') {
      b.disabled = true; // the share sheet takes a moment
      const saved = await backupNow();
      b.disabled = false;
      if (!el.isConnected) return;
      if (!saved) { toast('Not backed up yet'); return; }
      if (act === 'both') { next(); toast('Backed up. A new session is ready'); } else closeSheet();
    }
  });
  if (starred) finish(); else character();
}
