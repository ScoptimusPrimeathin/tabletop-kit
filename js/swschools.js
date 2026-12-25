// =============================================================
// swschools.js — Sword World schools and their Secrets (v0.8.13)
// -------------------------------------------------------------
// Joining a school, learning Secrets and buying school gear all cost
// Reputation. No screen code here, and no book text: the schools come
// from your private file.
//
//   Global   : state.sw.builder.schools = [{ id, name, src, text,
//                join: [{ rep, who? }], gear: [item ids], from?, req?,
//                flex?: { prices, min, src } }]
//              state.sw.builder.secrets = [{ id, name, school, rep, type,
//                req?, basic?, limit?, gives?, …the facts it is shown with }]
//                type = variant | unique | passive | major | spell
//                req  = { feats: [[any of these]], secrets: [[any of these]],
//                         classes: { Conjurer: 2 } }
//              state.sw.builder.schoolNotes = [{ title, src, text }]
//   Campaign : build.schools = [{ id, paid, out? }]  out = expelled or left
//              build.secrets = [{ id, paid }]
// =============================================================

import * as B from './swbuilder.js';
import { rank } from './swplay.js';

export const schools = () => B.book()?.schools || [];
export const secrets = () => B.book()?.secrets || [];
export const notes = () => B.book()?.schoolNotes || [];
export const schoolById = (id) => schools().find((s) => s.id === id) || null;
export const secretById = (id) => secrets().find((s) => s.id === id) || null;
export const secretsOf = (id) => secrets().filter((s) => s.school === id);
export const TYPES = { variant: 'Secret Variant', unique: 'Unique Secret', passive: 'Always on', major: 'Major Action', spell: 'Spell' };

/** A school this character is in or was in: { id, paid, out }. */
export const joined = (b, id) => (b.schools || []).find((s) => s.id === id) || null;
export const isMember = (b, id) => !!joined(b, id) && !joined(b, id).out;
export const knows = (b, id) => (b.secrets || []).some((s) => s.id === id);

/** Reputation the Adventurer Rank lets you use without spending it. */
export function freeRep(b) {
  const { name } = rank(b);
  return B.book()?.ranks?.find((r) => r.name === name)?.free || 0;
}
/** What something costs this character: nothing when the rank covers it all. */
export const priceFor = (b, rep) => (rep <= freeRep(b) ? 0 : rep);

const featName = (id) => B.featById(id)?.name || id;
/** What is still missing, from a list where any one of each group will do. */
function unmet(b, req, known) {
  const out = [];
  for (const any of req?.feats || []) if (!any.some((id) => B.hasFeat(known, id))) out.push(any.map(featName).join(' or '));
  for (const any of req?.secrets || []) if (!any.some((id) => knows(b, id))) out.push(any.map((id) => secretById(id)?.name || id).join(' or '));
  if (Array.isArray(req?.classes)) { if (!req.classes.some((c) => b.classes[c])) out.push(`the ${req.classes.join(' or ')} class`); } else {
    for (const [c, level] of Object.entries(req?.classes || {})) if ((b.classes[c] || 0) < level) out.push(`${c} level ${level}`);
  }
  return out;
}
export const secretNeeds = (b, s, known = B.resolveFeats(b).known) => unmet(b, s.req, known);

const tooDear = (b, rep) => (priceFor(b, rep) > B.money(b).repLeft ? [`${priceFor(b, rep)} reputation, you have ${B.money(b).repLeft}`] : []);
/** Why a school can't be joined ([] = it can). `i` is which joining price. */
export function joinProblems(b, s, i = 0, known = B.resolveFeats(b).known) {
  if (b.free) return [];
  return [...unmet(b, s.req, known), ...tooDear(b, s.join[i].rep)];
}
export function secretProblems(b, s, known = B.resolveFeats(b).known) {
  if (b.free) return [];
  return [...(isMember(b, s.school) ? [] : [`membership of ${schoolById(s.school)?.name || 'its school'}`]), ...secretNeeds(b, s, known), ...tooDear(b, s.rep)];
}

export function join(b, s, i = 0) {
  if (joined(b, s.id) || joinProblems(b, s, i).length) return false;
  (b.schools ??= []).push({ id: s.id, paid: priceFor(b, s.join[i].rep) });
  return true;
}
/** Undo a mistaken tap: the Reputation comes back, and the Secrets go. */
export function undoJoin(b, id) {
  b.schools = b.schools.filter((s) => s.id !== id);
  b.secrets = (b.secrets || []).filter((x) => secretById(x.id)?.school !== id);
}
/** Expelled, or back in. Secrets and items stay, but nothing new can be had. */
export function setOut(b, id, out) {
  if (out) joined(b, id).out = true; else delete joined(b, id).out;
}
/** Learn a Secret. Gear that comes with it is added when it costs nothing. */
export function learn(b, s) {
  if (knows(b, s.id) || secretProblems(b, s).length) return false;
  (b.secrets ??= []).push({ id: s.id, paid: priceFor(b, s.rep) });
  return true;
}
export function forget(b, id) { b.secrets = b.secrets.filter((s) => s.id !== id); }

/** Learned Secrets, with what they are missing right now. */
export function learned(b, known = B.resolveFeats(b).known) {
  return (b.secrets || []).map((x) => secretById(x.id)).filter(Boolean).map((s) => ({ s, needs: secretNeeds(b, s, known) }));
}

/** Why a school's gear can't be bought ('' = it can, or it isn't school gear). */
export function gearBlock(b, item) {
  if (b.free) return '';
  if (item.secret) return knows(b, item.secret) ? '' : `comes with the Secret ${secretById(item.secret)?.name || item.secret}`;
  if (!item.school || isMember(b, item.school)) return '';
  return `sold to members of ${schoolById(item.school)?.name || 'its school'}`;
}

/** The school that fits shields with a second grip, if this character is in it. */
export const flexSchool = (b) => schools().find((s) => s.flex && isMember(b, s.id)) || null;

/** A Secret that is a spell, in the shape the library casts from. */
export const asSpell = (s) => ({ ...s, kind: 'spell', src: s.src });
