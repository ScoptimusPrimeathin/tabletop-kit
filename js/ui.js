// =============================================================
// ui.js — small shared helpers for drawing the screen
// =============================================================

import { ui } from './state.js';

/**
 * Escape text before putting it inside HTML. ALWAYS use this on
 * anything the user typed or that came from a table, otherwise a
 * "<" in your notes could break the page.
 */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"'⮭⮯]/g, (c) => (
    { '⮭': '↑', '⮯': '↓', '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Escape + turn line breaks into <br> and **bold** into <b>. */
export function richText(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/~~(.+?)~~/g, '<s>$1</s>').replace(/\n/g, '<br>');
}

let toastTimer;
/**
 * Brief message at the bottom of the screen.
 *   action: { label, run } adds a button, and the message stays longer
 */
export function toast(msg, action = null) {
  const el = document.getElementById('toast');
  const hide = () => el.classList.remove('show', 'has-action');
  el.textContent = msg;
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.addEventListener('click', () => { hide(); action.run(); });
    el.append(b);
  }
  el.classList.toggle('has-action', !!action);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hide, action ? 8000 : 1800);
}

/** Copy text to the clipboard (must be called from a tap). */
export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied');
  } catch {
    // Old-school fallback for browsers that block the clipboard API.
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast('Copied');
  }
}

/**
 * Save a JSON file. On iPhone/iPad the share sheet is the most
 * reliable way ("Save to Files", AirDrop…). Elsewhere, download.
 * Returns false if the share sheet was closed without saving.
 */
export async function saveJSON(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const file = new File([blob], filename, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}

/** Let the user pick a .json file; resolves to the parsed object. */
export function openJSON() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const f = input.files[0];
      if (!f) return;
      try { resolve(JSON.parse(await f.text())); }
      catch { reject(new Error("Couldn't read that file as JSON.")); }
    };
    input.click();
  });
}

/** Format a timestamp as a short local time, e.g. "7:42 PM". */
export function time(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** A date for file names and notes, e.g. "2026-12-27": the day where you are, not in London. */
export function isoDay(ts = Date.now()) {
  const d = new Date(ts);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

/** Format a timestamp as a short date, e.g. "Sat, Dec 27, 2026". */
export function date(ts) {
  return new Date(ts).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * A folding part that stays open (or closed) when the screen is redrawn.
 * key: remembers which one it is · head: HTML of the line you tap
 */
export function fold(key, head, html, cls = '') {
  return `<details class="fold ${cls}" data-fold="${esc(key)}" ${ui.folds?.[key] ? 'open' : ''}><summary>${head}</summary>${html}</details>`;
}

/** Show a modal sheet. `html` is the body; returns the sheet element. */
export function sheet(title, html) {
  closeSheet();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `
    <div class="sheet" role="dialog" aria-label="${esc(title)}">
      <header><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">✕</button></header>
      <div class="sheet-body">${html}</div>
    </div>`;
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap || e.target.closest('[data-close]')) closeSheet();
  });
  document.body.appendChild(wrap);
  return wrap.querySelector('.sheet');
}

/**
 * In-app replacements for confirm() and prompt(). iOS home-screen
 * apps handle the browser pop-ups badly, so we use our own sheet.
 * Both return Promises:  if (await askConfirm('Delete?')) …
 */
export function askConfirm(message, okLabel = 'OK') {
  return new Promise((resolve) => {
    const el = sheet('Are you sure?', `<p>${esc(message)}</p>
      <div class="row spread"><button data-ans="no">Cancel</button>
      <button class="primary" data-ans="yes">${esc(okLabel)}</button></div>`);
    finish(el, resolve, (ans) => ans === 'yes');
  });
}

export function askText(title, value = '') {
  return new Promise((resolve) => {
    const el = sheet(title, `<input type="text" id="ask-input" value="${esc(value)}">
      <div class="row spread"><button data-ans="no">Cancel</button>
      <button class="primary" data-ans="yes">OK</button></div>`);
    const input = el.querySelector('#ask-input');
    input.focus();
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') el.querySelector('[data-ans="yes"]').click();
    });
    finish(el, resolve, (ans) => (ans === 'yes' ? input.value : null));
  });
}

// Shared: resolve when a button is tapped or the sheet is closed.
function finish(el, resolve, toValue) {
  let done = false;
  const wrap = el.parentElement;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ans]');
    if (!b) return;
    done = true;
    resolve(toValue(b.dataset.ans));
    closeSheet();
  });
  // Closing with ✕ or tapping outside counts as "cancel".
  new MutationObserver((_, obs) => {
    if (!document.body.contains(wrap)) { obs.disconnect(); if (!done) resolve(toValue('no')); }
  }).observe(document.body, { childList: true });
}

export function closeSheet() {
  document.querySelectorAll('.sheet-wrap').forEach((s) => s.remove());
}
