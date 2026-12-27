// =============================================================
// people.js — tables for the character generator (v0.8.25)
// -------------------------------------------------------------
// Written from scratch for Tabletop Kit. Like the General tables they
// are copied into Tables once (General/People) and the copies are yours
// to edit. The generator (js/people.js) rolls your copy.
//
// Each entry is a short phrase without a pronoun, so that it fits
// anyone and can stand in a sentence: "Tall, wiry, always leaning on
// something."
// =============================================================

const rows = (text) => text.trim().split('\n').map((l, i) => ({ min: i + 1, max: i + 1, text: l.trim() }));
/** "3: Human" = three rows of the die. */
const weighted = (text) => {
  let at = 0;
  return text.trim().split('\n').map((l) => {
    const [, n, what] = l.trim().match(/^(\d+): (.*)$/);
    const min = at + 1;
    at += +n;
    return { min, max: at, text: what };
  });
};
const grid = (cols) => Object.entries(cols).map(([name, text]) => ({ name, entries: rows(text) }));

const TABLES = [
  ['gender', 'Gender', weighted(`
    9: woman
    9: man
    2: nonbinary`)],
  ['age', 'Age', weighted(`
    3: barely an adult
    5: young adult
    5: in the prime of life
    4: middle-aged
    2: getting old
    1: very old`)],
  ['species', 'Species', weighted(`
    11: human
    2: elf
    2: dwarf
    2: halfling
    1: orc
    1: gnome
    1: something rarer`)],
  ['job', 'Occupation', rows(`
    innkeeper
    farmhand
    blacksmith
    healer
    town guard
    traveling merchant
    fisher
    scribe
    thief gone straight
    stable hand
    baker
    gravedigger
    priest
    courier
    hunter
    tailor
    moneylender
    sailor between ships
    street musician
    retired soldier
    apprentice to someone famous
    midwife
    carpenter
    tax collector
    guide
    smuggler
    teacher
    noble with little left
    cook
    herbalist
    clerk
    miner
    gambler
    bodyguard
    beggar who sees everything
    student`)],

  // ---------- face ----------
  ['face', 'Face', rows(`
    round face
    long, narrow face
    square jaw
    heart-shaped face
    sharp cheekbones
    soft, open face
    hollow cheeks
    broad face with a strong chin
    pointed chin
    weathered face
    youthful face
    crooked nose
    hooked nose
    small, upturned nose
    high forehead
    deep laugh lines
    permanent frown
    freckled face
    full lips
    face that is hard to remember`)],
  ['eyes', 'Eyes', rows(`
    dark brown eyes
    warm brown eyes
    pale blue eyes
    deep blue eyes
    grey eyes
    green eyes
    hazel eyes
    nearly black eyes
    amber eyes
    one brown eye and one blue
    heavy-lidded eyes
    wide, surprised eyes
    narrow, watchful eyes
    tired eyes with dark rings
    bright eyes that miss nothing
    squinting eyes
    deep-set eyes
    long lashes
    restless eyes
    a steady gaze`)],
  ['hair', 'Hair', rows(`
    short black hair
    long black hair in a braid
    tight black curls
    brown hair cut by hand
    brown hair tied back
    long, loose brown hair
    wavy chestnut hair
    red curls
    copper hair, neatly combed
    straw-blond hair
    pale blond hair, almost white
    greying hair
    silver hair worn with pride
    shaved head
    thinning hair
    hair always under a hat or scarf
    many thin braids
    hair shaved on one side
    wild hair full of twigs or dust
    hair dyed in a color that is growing out`)],
  ['skin', 'Skin', rows(`
    pale skin
    fair, easily sunburned skin
    olive skin
    light brown skin
    golden brown skin
    dark brown skin
    deep black skin
    tanned, leathery skin
    ruddy skin
    freckled skin
    smooth, cared-for skin
    skin marked by an old illness`)],
  ['beard', 'Facial Hair', weighted(`
    6: clean-shaven
    3: stubble
    2: short beard
    2: full beard
    1: braided beard
    2: mustache
    1: goatee
    1: sideburns
    1: patchy beard
    1: beard with a streak of grey`)],

  // ---------- body ----------
  ['height', 'Height', weighted(`
    1: very short
    3: short
    3: a little below average height
    5: average height
    4: tall
    2: very tall
    2: taller than expected`)],
  ['build', 'Build', rows(`
    thin
    slender
    wiry
    bony
    average build
    solid
    stocky
    broad-shouldered
    muscular
    strong but going soft
    heavyset
    round
    big-boned
    long-limbed
    athletic
    delicate`)],
  ['posture', 'Posture', rows(`
    straight-backed
    stooped
    always leaning on something
    slouching
    chin held high
    shoulders pulled up
    light on both feet
    slow and careful in every step
    never quite still
    arms usually crossed
    taking up a lot of room
    trying to take up no room at all
    rolling walk of a sailor
    stiff in one leg
    relaxed, hands in pockets
    ready to run`)],
  ['hands', 'Hands', rows(`
    rough, calloused hands
    soft hands that never did hard work
    ink-stained fingers
    burn-scarred hands
    large hands
    small, quick hands
    long fingers
    bitten nails
    dirt under the nails
    perfectly kept nails
    a missing fingertip
    swollen knuckles
    hands that tremble a little
    hands that talk along
    gloves, always
    cold hands`)],

  // ---------- noticeable features ----------
  ['mark', 'Noticeable Features', rows(`
    a scar through one eyebrow
    a scar across the throat
    a slight limp
    a ring that is always being turned
    a laugh that carries across the room
    a missing tooth
    a gold tooth
    a faded tattoo on the forearm
    a tattoo nobody is meant to see
    one ear with a piece missing
    an eyepatch, worn casually
    a birthmark on the cheek
    a strong smell of herbs
    a smell of smoke and leather
    too much perfume
    a coat far too fine for the rest of the clothes
    clothes mended many times, very neatly
    one sleeve always rolled down
    a walking stick with a carved head
    a small animal that is always nearby
    a key on a cord around the neck
    a medal, never explained
    boots that never seem to get dirty
    a hat that never comes off
    a whistle when breathing
    a mole right beside the mouth
    a bandaged hand
    a voice that doesn't match the body
    jewelry that clinks at every step
    a stain that won't wash out
    a very old book in one pocket
    a flower, always fresh
    paint or flour somewhere on the clothes
    a nose that was broken more than once
    a stare that lasts a little too long
    a smile on one side only
    a cough that has lasted for years
    a mark on the finger where a ring used to be
    a weapon that has clearly been used
    a lucky charm made of bone or wood`)],

  // ---------- personality ----------
  ['good', 'Strengths', rows(`
    kind
    patient
    brave
    honest
    generous
    loyal
    funny
    clever
    curious
    calm in a crisis
    hard-working
    good with children
    quick to forgive
    observant
    fair
    modest
    resourceful
    cheerful
    protective
    a good listener
    disciplined
    imaginative
    practical
    warm to strangers
    steady
    ambitious
    gentle
    direct
    well-read
    persuasive
    careful
    playful
    determined
    tactful
    independent
    grateful for small things`)],
  ['flaw', 'Flaws', rows(`
    nosy
    stubborn
    vain
    greedy
    easily offended
    jealous
    lazy
    reckless
    cowardly when it counts
    bossy
    gloomy
    too trusting
    trusts nobody
    short-tempered
    proud
    careless with secrets
    always late
    bad with money
    drinks too much
    lies about small things
    holds a grudge
    never admits a mistake
    impatient
    cold at first
    needs to be liked
    judges people by their clothes
    afraid of change
    promises too much
    never finishes anything
    thinks rules are for others
    superstitious
    gives up quickly
    can't take a joke
    interrupts everyone
    lives in the past
    overly suspicious of magic and clever machines`)],
  ['habit', 'Habits', rows(`
    hums while working
    counts things under the breath
    always sits facing the door
    collects something odd
    feeds every stray animal
    cleans things that are already clean
    writes everything down
    taps on tables
    chews on a straw or twig
    talks to someone who isn't there
    eats at strange hours
    never sits down
    fiddles with buttons
    checks the locks twice
    gives everyone a nickname
    prays before every small task
    sharpens or polishes the same thing every evening
    looks at the sky before deciding anything
    borrows things and forgets to return them
    keeps a bag packed
    laughs at the wrong moment
    offers food to everyone
    bets on everything
    gets up before dawn
    whittles little figures
    straightens other people's clothes`)],

  // ---------- how they talk ----------
  ['voice', 'Voice', rows(`
    deep voice
    high voice
    hoarse voice
    soft voice
    booming voice
    nasal voice
    warm, low voice
    clear, bright voice
    flat voice
    voice that cracks
    singing tone
    gravelly voice
    breathless voice
    voice used to giving orders
    whispering, even when there is no need
    accent from far away`)],
  ['pace', 'Pace', rows(`
    talks fast
    talks slowly
    long pauses
    short, clipped sentences
    long sentences that wander off
    in bursts, then silence
    calm and even
    speeds up when nervous
    chooses every word
    talks over others
    trails off before the end
    gets louder with every sentence`)],
  ['verbal', 'Verbal Habits', rows(`
    answers questions with questions
    ends sentences with "you know?"
    says "listen" before anything important
    uses old proverbs, often wrongly
    says their own name instead of "I"
    swears mildly and apologizes
    repeats the last words of others
    calls everyone "friend"
    uses titles for everyone, even children
    never says "yes", only "maybe"
    tells everything as a story
    compares everything to food
    compares everything to the weather
    quotes a parent or old teacher
    says the opposite and expects you to get it
    uses difficult words that don't quite fit
    clears the throat before speaking
    laughs at the end of every sentence
    mentions the price of things
    asks for your opinion and doesn't wait for it
    corrects other people's words
    says "honestly" when it isn't
    never uses names, only "that one"
    thinks out loud`)],

  // ---------- hooks ----------
  ['want', 'What They Want', rows(`
    to pay off a debt before anyone finds out
    to leave this place for good
    to win back someone's respect
    to find a missing relative
    to sell something quickly, no questions asked
    to be left in peace
    to get revenge on a former partner
    to keep a business alive for one more season
    to hear news from home
    to win someone's heart
    to prove that an accusation was false
    to finish a life's work
    to protect someone who doesn't want it
    to get into a place that is closed to them
    to be famous, or at least remembered
    to get back something that was stolen
    to find a worthy apprentice or heir
    to learn who sent a certain letter
    to make up for something terrible
    to stop a wedding, sale or agreement
    to be accepted by a group that looks down on them
    to cure an illness, their own or someone else's
    to keep two old friends from fighting
    to have one real adventure`)],
  ['fear', 'What They Fear', rows(`
    being forgotten
    being found by someone from the past
    dying alone
    deep water
    the dark, though they'd never say so
    fire
    losing their home
    turning into a parent
    crowds
    being laughed at
    a prophecy or bad dream coming true
    illness
    the authorities
    someone finding out how little they know
    being responsible for others
    a certain animal
    magic, or anything they can't explain
    losing the one person who believes in them
    poverty
    silence`)],
  ['secret', 'Secrets', rows(`
    isn't using their real name
    has a child nobody knows about
    works for someone you wouldn't expect
    did the crime another person was punished for
    is much richer than it seems
    is nearly broke
    can't read
    saw something they weren't supposed to see
    deserted from an army, order or crew
    is hiding someone at home
    sells information to both sides
    is seriously ill
    made up the story they're known for
    still writes to an enemy
    found something valuable and buried it
    was once someone important
    is in love with the wrong person
    took the blame for a friend
    has a deal with something that isn't human
    is planning to disappear soon
    knows where a missing person is
    owes everything to a lie
    keeps a trophy from a terrible day
    has been here before, under another name`)],
  ['tie', 'Ties', rows(`
    owes someone a favor
    grew up with someone
    is distantly related to someone
    once saved someone's life
    was cheated by someone
    has a crush on someone
    worked with someone years ago
    has heard only bad things about someone
    looks up to someone
    is looking for someone, for a reason they won't give
    lost a bet to someone
    has something that belongs to someone
    was taught by the same person as someone
    writes letters to someone
    blames someone for an old loss
    has the same enemy as someone
    is being paid to keep an eye on someone
    reminds everyone of someone
    knows a secret about someone
    once traveled with someone`)],
];

const EXTRA = {
  tie: ' "Someone" becomes a person from your campaign.',
  species: ' With Sword World switched on, your imported races are used instead.',
};

const PEOPLE_TABLES = TABLES.map(([key, name, entries]) => ({
  id: `people-${key}`, name, folder: 'General/People', die: 'auto', campaign: null, entries,
  notes: `Used by the character generator.${EXTRA[key] || ''} Comes with Tabletop Kit. Edit it as you like.`,
}));

// What shows that someone is of this people. The column is the name of
// the race. Only the looks, in our own words.
const TRAITS = grid({
  Elf: `
    long, pointed ears
    pointed ears with small rings
    slim even for an elf
    moves without a sound`,
  Dwarf: `
    hair with a metallic shine
    hair in a bright, unusual color
    short, but hard to push over
    hair braided with small metal beads`,
  Tabbit: `
    white fur and upright ears
    brown fur with one folded ear
    grey fur and very long whiskers
    black fur with white paws
    spotted fur and a restless nose
    sand-colored fur, always brushed`,
  Runefolk: `
    a hard, dark collar grown around the neck
    hard plates where the ears would be
    a smooth metal-like patch on one cheek
    forearms of the same hard material as the neck
    a number still readable on the hard part of the neck`,
  Nightmare: `
    one small horn, hidden under the hair
    two small horns, worn openly
    very pale skin with a dark mark on the shoulder
    a mark that runs from the neck down one arm`,
  Lykant: `
    furry ears and a bushy grey tail
    russet ears and a tail that gives every mood away
    black ears, one with a notch
    a pale, thick-furred tail, carefully brushed`,
  Lildraken: `
    green scales and a blunt snout
    dark blue scales that shine when wet
    copper scales, dull with age
    sand-colored scales and one broken horn
    white scales on the throat
    a chipped tail tip, dressed up with a ring`,
  Grassrunner: `
    small enough to be taken for a child
    bare feet, whatever the weather
    small, and always on top of something
    a grin that seems too big for the face`,
  Meria: `
    a white flower above one ear
    small blue flowers along the shoulders
    a red flower that closes when upset
    yellow flowers around both wrists`,
  Tiens: `
    a green jewel in the forehead
    a red jewel on the back of each hand
    a blue jewel in the chest, usually covered
    metallic hair and three small jewels in the forehead`,
  Leprechaun: `
    large, furry ears
    large ears with tufts at the tips
    furry ears tucked under goggles
    furry ears that turn toward every sound`,
  Alv: `
    waxy white skin and golden eyes in black
    waxy white skin and red eyes in black`,
  Shadow: `
    grey skin and a third eye, half closed
    grey skin and three green eyes
    grey skin, silver hair and three golden eyes`,
  Newman: `
    snow-white hair and skin
    snow-white hair, cut very short`,
  Fluorite: `
    a clear, blue body with a soft glow in the head
    a pink, glassy body hidden under a robe
    a green, see-through body whose light flickers with every mood`,
  'Dark Dwarf': `
    pale skin and pupils so large that the eyes look black
    white hair and dark red eyes`,
  Kobold: `
    brown fur and drooping ears
    short grey fur and a wagging tail
    spotted fur and a wet nose`,
  Dawn: `
    dark grey fur under a deep hood
    black fur and quiet, pale eyes`,
  Arbor: `
    white skin and eye-like patterns on the forehead
    pale green hair and patterns like eyes along the arms`,
  'Dark Troll': `
    skin as black and hard as rock
    a giant with stone-hard skin and old battle scars`,
  Centaur: `
    the body of a chestnut horse
    the body of a grey horse, mane braided
    the body of a black horse with one white leg`,
});
const SW_TABLES = [{
  id: 'people-sw-traits', name: 'Sword World Traits', folder: 'General/People', die: 'auto', campaign: null,
  columns: TRAITS, entries: TRAITS[0].entries,
  notes: 'What shows that someone is of this race. Used by the character generator. Written for Tabletop Kit. Edit it as you like.',
}];

export { PEOPLE_TABLES, SW_TABLES };
