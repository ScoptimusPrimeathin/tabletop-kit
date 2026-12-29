// =============================================================
// data/foes.js — personalities, titles and traits for enemies
// -------------------------------------------------------------
// Shared by the Enemies tab (any game, foes.js) and Sword World fights
// (swtactics.js, swrare.js). House rules, original to this app.
// =============================================================

/**
 * aim: whom it goes for. does: how often, in percent. run: chance in
 * percent for each reason; below = the part of its HP under which `hp`
 * counts in Sword World. alone: only without friends.
 * what = with Sword World's words, plain = for any game (missing = the same).
 */
export const MOODS = {
  mindless: { name: 'Mindless', icon: '⚙️', aim: 'random', does: { attack: 80, skill: 20, guard: 0, back: 0 }, run: {}, what: 'Attacks whoever is there and never runs.' },
  savage: { name: 'Savage', icon: '🐺', aim: 'grudge', does: { attack: 75, skill: 25, guard: 0, back: 0 }, run: { below: 0.25, hp: 50 }, what: 'Mostly attacks, and goes for whoever hurt it last. May run when badly hurt.' },
  cowardly: { name: 'Cowardly', icon: '😨', aim: 'weakest', does: { attack: 55, skill: 25, guard: 0, back: 20 }, run: { below: 0.5, hp: 60, lead: 60, side: 60 }, what: 'Goes for whoever has the least HP, hangs back at times, and runs early.', plain: 'Goes for whoever looks weakest, hangs back at times, and runs early.' },
  cunning: { name: 'Cunning', icon: '🦊', aim: 'healer', does: { attack: 35, skill: 55, guard: 10, back: 0 }, run: { below: 0.25, hp: 40 }, what: 'Likes skills and spells, and goes for your healer first.', plain: 'Likes tricks and special moves, and goes for your healer first.' },
  protective: { name: 'Protective', icon: '🛡️', aim: 'avenge', does: { attack: 45, skill: 25, guard: 30, back: 0 }, run: { below: 0.25, hp: 30, alone: true }, what: 'Covers and heals friends, and goes for whoever hurt them. Only runs when alone.' },
  proud: { name: 'Proud', icon: '👑', aim: 'strongest', does: { attack: 55, skill: 45, guard: 0, back: 0 }, run: { below: 0.25, hp: 10 }, what: 'Goes for your highest-level character and hardly ever runs.', plain: 'Goes for whoever looks strongest and hardly ever runs.' },
  disciplined: { name: 'Disciplined', icon: '🎖️', aim: 'focus', does: { attack: 50, skill: 40, guard: 10, back: 0 }, run: { lead: 20 }, what: 'Goes for the same target as its allies. May run when its leader falls.' },
};

/** Who gets which, by how smart it is: [personality, percent]. */
export const MOOD_ODDS = {
  none: [['mindless', 100]],
  animal: [['savage', 80], ['cowardly', 20]],
  low: [['savage', 45], ['cowardly', 40], ['protective', 15]],
  average: [['disciplined', 30], ['cunning', 25], ['proud', 20], ['cowardly', 15], ['protective', 10]],
  high: [['cunning', 45], ['proud', 30], ['disciplined', 25]],
};

/** What a Rare one is called, after its name. A Legendary one gets a name of its own. */
export const EPITHETS = ['the Scarred', 'the Grim', 'the Old', 'the Restless', 'the Pale', 'the Hollow', 'the Unbroken', 'the Bitter', 'the Quiet', 'the Red', 'the Patient', 'the Crooked', 'the Sleepless', 'the Ashen', 'the Proven', 'the Lost', 'the Hungry', 'the Marked', 'the Dread', 'the Last'];

/** The traits without numbers. Sword World's version of each is in swrare.js, under the same id. */
export const PLAIN_TRAITS = {
  burning: { name: 'Burning', text: 'Its hits burn, on top of the wound.' },
  thick: { name: 'Thick-skinned', text: 'Weak blows hardly leave a mark on it.' },
  nimble: { name: 'Nimble', text: 'Harder to hit than others of its kind.' },
  warded: { name: 'Warded', text: 'Magic and strange powers do less to it.' },
  regenerating: { name: 'Regenerating', text: 'Its wounds close while you fight.' },
  bloodthirsty: { name: 'Bloodthirsty', text: 'Hurting you makes it recover.' },
  frenzied: { name: 'Frenzied', text: 'Hits harder once it is badly hurt.' },
  swift: { name: 'Swift', text: 'Attacks twice, with less care.' },
  venomous: { name: 'Venomous', text: 'Its hits are poisoned, and the poison goes on working.' },
  commanding: { name: 'Commanding', text: "Its allies fight better and don't run while it stands." },
  volatile: { name: 'Volatile', text: 'Bursts when it dies, and hurts everyone close by.' },
  stubborn: { name: 'Stubborn', text: 'Gets back up once.' },
};
