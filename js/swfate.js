// =============================================================
// swfate.js — turning over a roll, "Change Fate" (v0.8.34)
// -------------------------------------------------------------
// Core Rulebook I p. 63: once a day a Human turns both dice of one of
// their own 2d rolls to the opposite side. From level 6 the new result
// counts 1 higher, from level 11 it counts 2 higher (II p. 37, III p. 70).
//
//   Campaign : pc.build.now.fate = true once it is used today. "Start a
//              new day" and "Set HP and MP to full" under Rest clear it.
//
// The Character Building Book has a roleplay bonus that is also called
// Sword's Grace. That one is in swstory.js and has nothing to do with this.
// =============================================================

import { state } from './state.js';
import * as B from './swbuilder.js';
import * as P from './swplay.js';

const NAME = /change fate/i;

/** Does this character have the ability at all? */
export const knows = (c) => !!c?.build && !!B.raceOf(c.build)?.abilities?.some((a) => NAME.test(a.name));
export const ready = (c) => knows(c) && !c.build.now?.fate;
export function setUsed(c, on = true) { if (on) P.now(c.build).fate = true; else delete P.now(c.build).fate; }
/** What a higher level adds to the turned roll. */
export const bonus = (c) => (B.raceOf(c.build).enhanced || []).filter((x) => NAME.test(x.name) && x.level <= B.adventurerLevel(c.build)).length;
export const flip = (dice) => dice.map((n) => 7 - n);
/** Everyone who could still use it. */
export const party = () => (state.swPlay ? B.builtPcs().filter(ready) : []);
