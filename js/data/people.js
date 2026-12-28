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

const asTables = (list) => list.map(([key, name, entries]) => ({
  id: `people-${key}`, name, folder: 'General/People', die: 'auto', campaign: null, entries,
  notes: `Used by the character generator.${EXTRA[key] || ''} Comes with Tabletop Kit. Edit it as you like.`,
}));
const PEOPLE_TABLES = asTables(TABLES);

// The deeper lines (v0.8.26)
const MORE = [
  ['origin', 'Origins', rows(`
    a fishing village on a cold coast
    a farm half a day from anywhere
    the poor quarter of a big city
    a street of craftspeople
    a mining town that has seen better days
    a mountain pass with one inn
    a river barge, never long in one place
    a caravan
    a village in the deep woods
    a wealthy house in the city
    a temple that takes in children
    a garrison town near the border
    a harbor full of foreign sailors
    a village that no longer exists
    an island with more sheep than people
    the rooms above a tavern
    a mill outside a small town
    a country far away, rarely mentioned
    the edge of old ruins
    a town famous for one thing only`)],
  ['clothes', 'Clothes', rows(`
    plain work clothes, neatly mended
    a long coat with too many pockets
    bright colors that don't quite match
    travel clothes, dusty up to the knees
    good clothes that went out of fashion years ago
    everything in black
    an apron that never seems to come off
    a uniform with the badges removed
    layers of shawls and scarves
    simple clothes of very good cloth
    borrowed clothes, a size too large
    old armor parts worn as everyday clothing
    sturdy boots, and little care for the rest
    embroidered sleeves, clearly handmade
    a hooded cloak, even indoors
    a fur collar in every season
    spotless clothes, somehow, on any road
    patches from other clothes, worn with pride
    a wide hat and a faded vest
    festival clothes on an ordinary day
    a leather coat with burn marks
    sleeves rolled up, always ready to work`)],
  ['adorn', 'Tattoos, Piercings and Scars', rows(`
    a small tattoo of a bird behind the ear
    a tattoo of a ship on the forearm
    a line of dots tattooed on the fingers
    a tattoo in a language few can read
    an old tattoo, badly covered by a new one
    a guild sign tattooed on the wrist
    several rings in one ear
    a small stud in the nose
    a single silver earring
    a ring through the eyebrow
    a bone pin through the earlobe
    a thin scar through one eyebrow
    a scar along the jaw
    rope scars around the wrists
    claw marks across one shoulder
    an old burn on the neck
    a bite scar on the forearm
    a scar on the chin from a childhood fall
    a dueling scar on the cheek
    painted nails, slightly chipped
    dark paint around the eyes
    painted lips, never without them`)],
  ['scent', 'Scents', rows(`
    wood smoke
    lavender
    horses
    fresh bread
    old paper and ink
    the sea
    pipe tobacco
    wet earth
    soap
    medicinal herbs
    oil and metal
    oranges
    incense
    leather
    cheap wine
    pine needles
    cinnamon
    nothing at all, strangely`)],
  ['carry', 'Things They Always Carry', rows(`
    a letter, folded and unfolded many times
    a pocketknife from a grandparent
    a set of dice with worn corners
    a small sewing kit
    a flask, not always filled with what it seems
    a notebook full of sketches
    a whistle on a string
    dried fruit, happily shared
    a key to a house that is gone
    a lucky coin from abroad
    a deck of cards with one missing
    a tiny portrait
    a walking stick with notches
    a piece of chalk
    a book, always the same one
    candle stubs
    a child's toy
    a bundle of herbs against bad luck
    a map with places crossed out
    a spoon carved by hand
    a length of good rope
    a broken watch`)],
  ['mood', 'Usual Moods', rows(`
    cheerful, even in the rain
    calm and hard to surprise
    restless, always on the way to something
    a little sad, but good at hiding it
    grumpy until the first meal
    dreamy and easily distracted
    tense, as if waiting for bad news
    content with small things
    serious, with a rare and lovely laugh
    curious about everything
    tired, but friendly
    playful, seldom quite serious
    quietly angry about something old
    hopeful against all evidence
    bored, and looking for trouble
    different every hour`)],
  ['stress', 'Under Pressure', rows(`
    goes very quiet
    starts giving orders
    makes jokes, worse and worse ones
    gets angry at the nearest person
    becomes strangely calm
    looks for a way out first
    takes care of everyone else
    freezes, then acts too late
    argues about details
    does something reckless
    prays, or something like it
    blames only one person: the one in the mirror
    sticks to the plan, whatever happens
    asks others what to do
    cleans, sorts or repairs something
    pretends that nothing is wrong
    fights harder than anyone expects
    cries first, then gets it done`)],
  ['stranger', 'With Strangers', rows(`
    talks to anyone as if to an old friend
    polite, and nothing more
    asks a lot and tells little
    suspicious until proven otherwise
    shy at first, then hard to stop
    tries to impress
    offers a drink or a seat right away
    stays near the door
    judges by the state of the shoes
    lets others do the talking
    tests people with small lies
    tries to sell something
    helpful, but expects a favor in return
    stares a moment too long
    gives everyone a nickname
    warms up as soon as music or food is involved`)],
  ['value', 'What Matters Most', rows(`
    family, before anything else
    keeping a promise
    freedom to come and go
    being respected
    a full table and a safe roof
    the truth, even when it hurts
    money, because it was missing once
    old traditions
    learning something new every day
    doing the work well
    loyalty to friends
    the weak, who have nobody else
    peace and quiet
    faith
    winning
    beauty in everyday things
    justice, or at least revenge
    being remembered
    the place called home
    a good story`)],
  ['hobby', 'Hobbies', rows(`
    carving small animals out of wood
    fishing, mostly without catching anything
    collecting songs from every town
    growing vegetables in odd places
    playing cards for tiny stakes
    writing bad poems
    cooking for far too many people
    collecting buttons
    stargazing
    dancing at every festival
    keeping bees
    repairing old tools
    knitting on the road
    telling ghost stories
    drawing maps of familiar places
    brewing beer, with mixed results
    training a pet to do tricks
    pressing flowers in a book
    long walks before dawn
    playing an instrument, loudly
    betting on races
    learning words of other languages
    board games, taken very seriously
    making candles
    swimming in any weather
    reading everything, even old bills`)],
  ['thing', 'Likes and Dislikes', rows(`
    thunderstorms
    crowded markets
    early mornings
    small children
    dogs
    cats
    horses
    magic
    priests and temples
    the smell of the sea
    snow
    long speeches
    surprises
    being touched
    singing in company
    strong drink
    sweet food
    spicy food
    fish
    heights
    deep water
    silence
    gossip
    nobles
    soldiers
    gambling
    strict rules
    insects
    birds
    old ruins
    compliments
    bright colors
    hot baths
    sleeping outdoors
    haggling
    ghost stories
    festivals
    hard physical work
    cold weather
    summer heat`)],
  ['food', 'Favorite Food and Drink', rows(`
    honey cakes
    strong black tea
    grilled fish with lemon
    onion soup with old bread
    sour apples
    smoked cheese
    spiced wine
    mutton stew
    roasted chestnuts
    pickled anything
    fresh milk
    dumplings from one particular stall
    dark beer
    berries straight from the bush
    fried dough with sugar
    porridge, to everyone's surprise
    very hot peppers
    a family recipe nobody else likes
    eggs, in every form
    mushrooms picked in the forest`)],
  ['color', 'Favorite Colors', rows(`
    deep red
    sea green
    sky blue
    sunny yellow
    violet
    forest green
    midnight blue
    warm orange
    pure white
    black
    silver grey
    rust brown
    pale pink
    gold
    turquoise
    the color of old wine`)],
  ['talent', 'Talents', rows(`
    remembers every face
    can cook with almost nothing
    reads people well
    good with animals
    whistles like a bird
    never gets lost
    can sleep anywhere
    throws with great aim
    draws a good likeness
    knows a remedy for most small pains
    picks simple locks
    imitates voices
    sings beautifully
    does sums faster than any merchant
    climbs like a squirrel
    repairs whatever is broken
    knows when it will rain
    tells stories that hold a whole room
    knows old laws and customs
    finds the best price in any town
    stays on any horse
    moves without a sound`)],
  ['inept', 'Hopeless At', rows(`
    keeping a secret
    cooking
    directions
    telling a joke
    lying
    dancing
    being on time
    saving money
    handwriting
    staying awake on watch
    singing, but does it anyway
    remembering names
    swimming
    apologizing
    sitting still
    anything with animals
    accepting help
    packing light
    saying goodbye
    losing a game
    noticing when someone is flirting
    knots`)],
  ['family', 'Family', rows(`
    many brothers and sisters, all louder
    an only child, much spoiled
    raised by grandparents
    one parent, never spoken about
    a twin who chose another life
    a famous relative, hard to live up to
    no family left
    a big family that writes too many letters
    adopted, and proud of it
    parents who still think it's just a phase
    an older sibling who did everything first
    a younger sibling to look after
    family by choice, not by blood
    a family feud, three generations old
    an aunt who knows everybody
    never knew either parent
    a sibling on the wrong side of the law
    a large house, and little warmth in it
    parents who run a small business together
    a relative who disappeared`)],
  ['youth', 'Childhood', rows(`
    happy, and over too soon
    worked from an early age
    moved from town to town
    sick for years, and read a lot
    always in trouble
    strictly raised, with lessons every day
    ran wild with the other children
    lonely, with one imaginary friend
    spent mostly in the kitchen
    marked by a hungry winter
    learned a trade in a workshop
    hid a talent from everyone
    raised on stories of heroes
    looked after the animals
    ran away once and came back
    was the best at school, and disliked for it
    grew up in a time of war
    served in a noble house
    lived among another people
    nobody asks, and it's never explained`)],
  ['event', 'Turning Points', rows(`
    survived a shipwreck
    was saved by a stranger
    lost everything in a fire
    found something in the woods better left alone
    won a contest nobody expected
    was accused of a crime, wrongly
    was accused of a crime, rightly
    left someone at the altar
    saw a monster and wasn't believed
    inherited a debt
    broke a promise to a dying friend
    met a hero and was disappointed
    spent a year in prison
    healed from an illness that kills most people
    walked away from a comfortable life
    let someone escape
    was chosen for something, then forgotten
    lost a close friend on the road
    had a dream that came true
    stood up to someone powerful
    found out that a parent had lied
    got lost for weeks, and came back changed`)],
  ['love', 'Romance', rows(`
    happily single
    married, and glad of it
    married, mostly by letter
    in love with a friend, who has no idea
    heartbroken, and claims to be over it
    widowed
    engaged, and not in a hurry
    falls in love in every town
    separated, but on good terms
    separated, and never mention it
    has a secret admirer
    writes to someone far away
    not interested, thank you
    promised to someone by the family
    in love with someone from the wrong side
    too busy for that
    newly in love and unbearable about it
    waiting for someone to come back`)],
  ['home', 'Homes', rows(`
    a rented room above a shop
    a small house, full of plants
    a house shared with too many relatives
    wherever the road ends that day
    a boat that leaks a little
    a room at the workplace
    a fine house, half of it unused
    a tent outside the walls
    an attic with a good view
    a cottage at the edge of the woods
    a cellar that floods in spring
    a corner of a friend's kitchen
    a room in a temple
    barracks, with a bed by the window
    an old tower nobody else wanted
    a tidy little house where nothing may be moved`)],
  ['fame', 'Reputations', rows(`
    always pays back a debt
    never pays back a debt
    the one to ask when something is lost
    said to bring bad luck
    well liked, though nobody knows why
    a troublemaker
    trusted by the children of the neighborhood
    said to be richer than it looks
    known for one embarrassing evening
    a hero in one small village
    hard, but fair
    someone who knows the right people
    thought to be a spy
    the best in the trade, on a good day
    hardly known at all
    known under another name elsewhere
    a gossip
    honest to a fault
    someone who should have retired long ago
    blamed for something that was never proven`)],
];

// Standing, views and more (v0.8.27)
const LIFE = [
  ['impression', 'First Impressions', rows(`
    seems friendly right away
    hard to read
    seems in a hurry
    gives off a feeling of calm
    easy to overlook
    fills the whole room
    looks harmless, perhaps too harmless
    a little intimidating
    seems to know more than is said
    looks like trouble
    oddly familiar
    warm, but tired
    seems out of place
    looks important, or wants to
    seems about to laugh
    makes people lower their voices`)],
  ['standing', 'Social Standing', rows(`
    born poor, still poor
    born poor, and moved up
    from a respected working family
    from a family of merchants
    from an old family without money
    from a noble house, far down the line
    a true noble, though it's rarely mentioned
    an outsider here
    part of a guild, with all its rules
    cast out by a former circle
    servant of someone important
    well known in the neighborhood, unknown beyond it
    somewhere in the middle, and happy there
    lives outside of all ranks`)],
  ['school', 'Education', rows(`
    never went to school
    taught at home by a parent
    learned to read late, and is proud of it
    can't read, and hides it
    an apprentice's training, start to finish
    an apprentice's training, never finished
    a few years at a temple school
    private tutors
    a famous academy
    thrown out of a famous academy
    taught by an old soldier
    learned everything on the street
    taught by books alone
    always the slowest in class, never gave up`)],
  ['money', 'Money', rows(`
    deep in debt
    one bad week away from trouble
    just enough
    comfortable
    rich, and shows it
    rich, and hides it
    poor, and hides it
    never has any, always gives it away
    saves every coin for something
    earns well, spends faster
    lives on someone else's money
    trades favors instead
    recently came into some
    recently lost most of it`)],
  ['jobfeel', 'Feelings About the Work', rows(`
    loves it
    loves it, but it doesn't pay
    good at it, and bored by it
    never chose it
    hates every day of it
    proud of it, and will tell you why
    dreams of doing something else
    does it for the family
    does it only for the money
    still learning, and nervous
    too good for it, by all accounts
    about to quit, for years now
    couldn't imagine anything else
    tired, but not done yet`)],
  ['faith', 'Faith', rows(`
    prays every morning
    goes to the temple for the company
    believes, but argues with the gods
    stopped believing after a loss
    never gave it much thought
    believes in luck more than in gods
    keeps small old customs, just in case
    deeply devout, and quiet about it
    deeply devout, and loud about it
    doesn't trust priests
    found faith late in life
    follows a god nobody here knows
    thinks the gods have better things to do
    believes in what can be seen and touched`)],
  ['outlook', 'Outlook on Life', rows(`
    things will work out
    things always get worse first
    people are good, if you let them
    trust nobody and you won't be hurt
    enjoy today, tomorrow can wait
    work hard and don't complain
    everything happens for a reason
    nothing happens for a reason, so be kind
    the world belongs to the clever
    rules are there to be followed
    rules are there for other people
    everyone gets one second chance
    it was all better in the old days
    the best is still to come
    nothing is ever free
    there are always two sides to it`)],
  ['conflict', 'When It Comes to a Fight', rows(`
    has never been in one
    avoids it at any price
    talks first, always
    stands between the two sides
    strikes first, thinks later
    fights only for others
    fights fair, and expects the same
    fights dirty, and wins
    enjoys it too much
    used to fight, and wants to forget it
    fetches help
    brave with words only
    runs, and isn't ashamed of it
    never forgets who started it`)],
  ['health', 'Health', rows(`
    healthy as a horse
    sleeps badly
    a cough that comes back every winter
    needs glasses, and won't admit it
    sees badly in the dark
    hard of hearing on one side
    a knee that aches before rain
    an old wound that never quite healed
    gets seasick, even on a bridge
    sneezes around animals
    tires quickly
    headaches when the weather turns
    strong stomach, can eat anything
    walks with a limp
    deaf, and reads lips well
    blind in one eye
    a tremor in one hand
    hardly ever ill, and unbearable when it happens`)],
  ['music', 'Favorite Music', rows(`
    old work songs
    sad ballads
    loud tavern songs
    temple choirs
    drums, the faster the better
    a lone flute
    fiddle music to dance to
    lullabies
    marches
    songs with rude verses
    harp music
    songs from far away
    sea shanties
    anything, as long as someone sings along
    none, prefers the quiet
    one song, over and over`)],
  ['born', 'Birthdays', rows(`
    born on the first day of spring
    born in late spring
    born at midsummer
    born in the heat of summer
    born at harvest time
    born in late autumn
    born on the longest night
    born in deep winter
    born during a storm
    born on a holiday, and never got enough presents
    doesn't know the day
    born on the road between two towns`)],
];
const MORE_TABLES = asTables(MORE);
const LIFE_TABLES = asTables(LIFE);
// Sexuality (v0.8.28). The words fit any gender.
const LOVE_TABLES = asTables([['orientation', 'Sexuality', weighted(`
    8: straight
    3: gay or lesbian
    4: bisexual
    2: pansexual
    2: asexual
    1: still figuring it out`)]]);

// How strong they are next to you (v0.8.31). UNE's own tables take over once they're linked.
const POWER_TABLES = asTables([['power', 'Strength Compared to You', weighted(`
    2: far weaker than you
    5: a little weaker than you
    7: about as strong as you
    4: stronger than you
    1: stronger than you, and hiding it
    1: far stronger than you`)]]);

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

export { PEOPLE_TABLES, MORE_TABLES, LIFE_TABLES, LOVE_TABLES, POWER_TABLES, SW_TABLES };
