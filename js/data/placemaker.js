// =============================================================
// data/placemaker.js — lists for the places generator (v0.8.63)
// -------------------------------------------------------------
// Written from scratch for Tabletop Kit. Copied into Tables once
// (General/Places); the copies are yours to edit, and the generator
// (js/placemaker.js) rolls your copy.
//
// One table per line of the generator. Lines that several kinds of place
// have get a column per kind.
// Each entry is a short phrase that reads well after its label:
// "Known for: smoked eel". For "What it is" the words before a comma
// are also used in the name: "mine, closed after a cave-in" → "The Old Mine".
// =============================================================

const rows = (text) => text.trim().split('\n').map((l, i) => ({ min: i + 1, max: i + 1, text: l.trim() }));

const LISTS = {
  what: ['What it is', {
    Town: `
      a dozen houses and a well
      a hamlet along one road
      a farming village
      a fishing village
      a village that is half empty
      a village that is growing too fast
      a small town
      a market town
      a mining town
      a walled town
      a river port
      a harbor town
      a border town
      a town built inside something much older
      a camp that became permanent
      a large town with villages around it
      a small city
      a crowded city`,
    Building: `
      inn
      inn
      tavern
      tavern
      teahouse
      general store
      smithy
      bakery
      apothecary
      temple
      shrine
      guild hall
      bathhouse
      workshop
      warehouse
      mill
      library
      school
      watchtower
      town hall
      manor
      boarding house
      stables
      theater
      gambling house
      pawnshop
      hospital
      barracks`,
    Dungeon: `
      mine, closed after a cave-in
      temple, to someone nobody names
      fortress, taken and never held
      tomb, built for more than one
      prison, emptied in one night
      cave, widened by hand
      sewer, older than the town above it
      laboratory, sealed from the outside
      monastery, abandoned in the middle of a meal
      vault, made to keep something in
      manor, burned on one side only
      shipwreck, far from any water
      tower, sunk to its upper floors
      library, moved underground in a hurry
      waterworks, still running
      crypt, with fresh flowers
      theater, buried by a landslide
      workshop, where the tools still move
      shelter, dug for a disaster that came late
      barracks, with the beds still made`,
    Wilds: `
      forest
      pine forest
      marsh
      moor
      hills
      gorge
      valley
      mountain pass
      river bend
      lake
      coast
      cliffs
      grassland
      dunes
      badlands
      island
      hot springs
      orchard, gone wild
      cave mouth
      snowfield`,
  }],
  impression: ['First impression', {
    Town: `
      smoke from every chimney, even at noon
      everyone stops talking for a moment
      laundry hangs across every street
      more dogs than people outside
      fresh paint over old damage
      music from somewhere, always one street away
      half the shutters are closed
      children follow at a safe distance
      the streets are cleaner than they need to be
      a market in full swing and nobody haggling
      everyone seems to be packing
      wet stone, narrow lanes, warm windows
      someone waves as if they were expecting you
      a guard writes down who comes in
      too quiet for the size of it
      everything leans a little to one side
      flags out, and no one says what for
      the smell of bread, then the smell of something else`,
    Building: `
      warm, crowded and loud
      smaller inside than it looked
      larger inside than it looked
      one table is always kept empty
      everything has a label
      nobody looks up
      the door sticks, and then slams
      very clean, very cold
      a fire is burning, but no one sits near it
      someone was just arguing
      shelves up to the ceiling, and no ladder
      the floor has been scrubbed in one spot
      plants on every surface
      it looks closed, but it isn't
      a cat is clearly in charge
      candles, though it's the middle of the day
      old furniture, well looked after
      new furniture, already broken`,
    Dungeon: `
      doors broken outward
      dust everywhere, except on the floor
      knee-deep in still water
      roots have come through the ceiling
      every wall has been written on
      stripped bare, down to the hinges
      half collapsed and propped up with new wood
      in perfect order, as if someone still cleans
      black with old smoke
      covered in pale moss that gives a little light
      furniture piled against one door
      statues with their faces turned to the wall
      frozen over, with things under the ice
      split by a crack you can't see the bottom of
      full of small offerings
      a camp near the entrance, left in a hurry
      the stairs are worn down in the middle
      strung with bells on thin wire`,
    Wilds: `
      wide open, with nowhere to hide
      no birds
      the light is green and dim
      mist that stays knee-high
      flowers, far more than there should be
      the wind never stops
      old stumps, cut very neatly
      so quiet you hear your own steps
      everything grows in one direction
      beautiful, and nobody around
      the ground gives a little under your feet
      insects in clouds
      stones stacked by someone patient
      it feels like being watched from above
      the sky seems too big
      a sharp line where the snow, sand or grass begins
      burnt ground with new green on it
      something large passed through not long ago`,
  }],
  known: ['Known for', { Town: `
      smoked eel
      bells you can hear for miles
      the best bread on the road
      its cheap, strong cider
      glass in impossible colors
      a yearly race that people get hurt in
      a battle it would rather forget
      stubborn mules
      its long bridge
      a healer people travel weeks to see
      honest scales at the market
      crooked scales at the market
      a famous child who never came back
      its wool, and the smell of it
      carved masks
      fighting pits
      a tree that is older than the town
      hot springs
      clockwork toys
      letting anyone in
      letting no one leave during the festival
      paper lanterns
      blue dye that never washes out
      the graves outside its walls` }],
  boss: ['In charge', {
    Town: `
      an elected mayor who wants to quit
      a council that never agrees
      a ferry owner nobody voted for
      an old family with a new name
      a captain who was only sent here for a season
      the head of the largest guild
      a priest who settles every argument
      three siblings who take turns
      a judge, since the mayor disappeared
      a noble who has never been seen here
      whoever shouts loudest this week
      a retired adventurer with a bad knee
      a young heir and a patient adviser
      the innkeeper, though nobody says so
      a stranger who arrived with papers
      a schoolteacher everyone is a little afraid of
      a merchant that half the town owes money to
      nobody, and it works well enough`,
    Building: `
      two siblings who don't speak to each other
      a cheerful widow with a locked cellar
      a former soldier who sits facing the door
      someone far too young for it
      a couple who finish each other's sentences
      a nervous nephew, just for this week
      someone who remembers every face
      an old hand who has outlived three owners
      a newcomer who paid too much for it
      a perfectionist who does everything alone
      someone who used to be rich
      a talker who never answers questions
      a sleepy clerk with a very sharp memory
      a retired thief, very proud of the locks
      someone who won it in a card game
      a former sailor who hates water
      a scholar who needed the money
      the owner's daughter, who does all the work`,
  }],
  mood: ['Mood', { Town: `
      cheerful on purpose
      tired
      waiting for news
      busy with a celebration
      suspicious of each other
      proud and a little smug
      in mourning
      restless, especially after dark
      hopeful for the first time in years
      polite and closed
      quarrelsome
      relaxed, almost sleepy
      frightened, and hiding it badly
      greedy, since something was found
      bored
      divided into two camps` }],
  trouble: ['Right now', { Town: `
      The river has dropped by half and no one will say why
      The bridge is closed, and the guards don't know the reason either
      Two people have gone missing this week
      The harvest is in, and most of it is spoiled
      A trial starts tomorrow and nobody wants to be on the jury
      A caravan is three days late
      Someone is setting small fires
      The well has been locked
      Tax collectors have taken over the inn
      A sickness is going around, and it only takes the healthy
      The festival was moved forward without a reason
      Soldiers are camped outside and won't say whose they are
      The clock stopped, and people take it seriously
      A strike has closed the harbor, the mine or the mill
      Something has been digging in the graveyard
      A wedding is about to go very wrong
      Everyone has been told to stay in after dark
      An election is two days away
      A wanted poster went up, and the face looks familiar
      Refugees arrived last night, more than the town can feed` }],
  layout: ['Layout', { Town: `
      one long street
      rings around an old well
      steps and stairs, hardly a flat street
      split in two by a river
      houses on stilts
      a tangle of alleys with one straight road through it
      built up against a cliff
      a square with everything on it
      two halves that used to be separate towns
      spread out between fields
      stacked, with bridges between the roofs
      built around the ruins of something
      along both sides of a canal
      an old wall, with more town outside than inside
      laid out neatly by someone with a ruler
      half of it underground` }],
  landmark: ['Landmark', {
    Town: `
      a bell tower without a bell
      a statue with its name chiseled off
      a huge old tree in the square
      a lighthouse, far too far inland
      a bridge with houses on it
      a clock that shows something other than the time
      a fountain that runs warm
      a gate that is never opened
      an unfinished temple
      the skull of something enormous
      a wall covered in handprints
      a windmill with painted sails
      a crooked tower everyone gives directions by
      a ship, set in stone in the middle of town
      a garden nobody is allowed into
      a black stone that stays dry in the rain`,
    Wilds: `
      a lone tree struck by lightning
      a ring of standing stones
      a bridge with no road leading to it
      a waterfall that is almost silent
      a rock shaped like a sleeping animal
      the ribs of something enormous
      a chimney, without its house
      a signpost with too many arms
      a pool that reflects the wrong sky
      a watchtower with a tree growing through it
      a wide stairway cut into the hillside
      a hollow tree with a door
      a cart, long overgrown
      a cairn that travelers add stones to
      an arch of natural stone
      a field of old, rusted blades`,
  }],
  trade: ['Lives off', { Town: `
      fishing
      sheep and wool
      timber
      a quarry
      a mine that is running out
      a toll on the road
      travelers who stay longer than planned
      salt
      orchards and cider
      horses
      repairing ships and wagons
      pilgrims
      weapons, though nobody says so
      river trade
      herbs and medicine
      smuggling
      paper and ink
      one single workshop that employs everyone` }],
  wealth: ['Money', { Town: `
      comfortable, and careful to hide it
      poor, but nobody goes hungry
      poor, and it shows
      rich on one side of the street only
      newly rich and not used to it
      living on credit
      used to be rich
      gets by, except in winter
      wealthy, with walls to match
      trades favors more than coins
      doing better than its neighbors, who have noticed
      one bad season from ruin` }],
  law: ['Law', { Town: `
      no weapons inside the walls
      strangers must register
      a curfew that is only for some
      fines for everything
      hardly any, and it shows
      disputes are settled in public
      the guards can be paid
      the guards can't be paid, everyone has tried
      old laws that nobody dares to remove
      magic needs a permit
      debts pass on to the family
      exile is the only punishment
      one judge, one opinion
      neighbors keep an eye on neighbors
      no trade after sunset
      lying to an official is worse than stealing` }],
  defense: ['Defenses', { Town: `
      a high wall in good shape
      a wall with a gap everyone knows
      a ditch and good intentions
      a few bored guards
      volunteers with farm tools
      a well-trained watch
      hired swords, not paid this month
      watchtowers, only one of them manned
      the river
      steep paths and one narrow gate
      dogs
      an old pact that has held so far
      nothing at all, and they don't seem worried
      a warning bell and a place to hide` }],
  faith: ['Faith', { Town: `
      one temple, always full
      one temple, always empty
      small shrines on every corner
      two faiths that share a building
      an old custom that nobody calls a faith
      ancestors come first
      whatever keeps the river calm
      a new preacher is drawing crowds
      quietly forbidden
      a holy place just outside town
      they thank the harvest, and nothing else
      a relic that hasn't been shown for years
      mostly habit
      loud, with processions` }],
  custom: ['Custom', { Town: `
      guests must accept the first thing they are offered
      nobody says goodbye, only "until then"
      shoes stay outside
      a lamp in the window means visitors are welcome
      bargaining is rude
      not bargaining is rude
      the dead are spoken of as if they just stepped out
      names are given on the second meeting
      everyone stops when the bell rings
      a pinch of salt for every new face
      masks are worn one day each month
      the youngest speaks first
      nobody whistles after dark
      doors are never locked, and never opened without knocking
      a stranger's first drink is free, and their second costs double
      whoever finds it keeps it, if they tell everyone` }],
  food: ['Food and drink', { Town: `
      smoked fish on dark bread
      a stew that has been simmering for years
      sour plum wine
      flatbread with herbs and honey
      pickled everything
      dumplings, sold from windows
      a cheese that visitors are dared to try
      roasted chestnuts
      spiced milk
      mushrooms, in every dish
      black beer, thick as soup
      river crab with butter
      a sweet bun with a hard nut baked into one of the dozen
      tea with salt
      very good soup, very small bowls
      sausages nobody asks questions about` }],
  stranger: ['With strangers', { Town: `
      friendly until you ask about the past
      curious to the point of rude
      polite, at a distance
      only interested in news from outside
      only interested in your money
      they assume you're here to help
      they assume you're someone else
      warm, and a little too eager to have you stay
      cold until someone vouches for you
      they stare
      hardly notice, so many pass through
      children are called inside` }],
  crowd: ['Who comes here', { Building: `
      regulars, each with their own place
      travelers who need to be gone by morning
      people with something to sell
      workers after their shift
      off-duty guards
      people who don't want to be seen together
      students and other people without money
      the well-to-do, slightly in disguise
      old friends who only meet here
      people who need a favor
      whole families
      hardly anyone, and still it stays open
      people waiting for someone
      sailors, drivers and couriers
      people who were thrown out elsewhere
      different people by day and by night` }],
  off: ["What's off", { Building: `
      one door is painted shut
      there is one more window outside than inside
      the owner counts the guests twice
      a bell rings below the floor
      the same stranger has sat there for three days
      nobody uses the back stairs
      all the mirrors are covered
      deliveries arrive, but nothing leaves
      the prices are far too low
      someone is living in the attic
      the staff changes every week
      a chair is set out for someone who never comes
      a smell of the sea, far from any coast
      the sign was changed recently, and badly
      every clock shows another hour
      a dog growls at one part of the wall
      two people give two different names for the owner
      fresh scratches around the lock` }],
  outside: ['Outside', { Building: `
      crooked timber and a new roof
      brick, with ivy up to the windows
      a painted front and bare sides
      squeezed between two larger houses
      a sign that creaks in any wind
      stone, thick walls, small windows
      a yard full of carts and crates
      a deep porch with benches
      patched so often that nothing matches
      once grand, now flaking
      on a corner, with a door on each street
      half on stilts over the water
      steps down from street level
      a wide gate that is always open
      flower boxes, carefully kept
      soot-black, with one clean window` }],
  inside: ['Inside', { Building: `
      one big room under old beams
      a maze of small rooms
      a counter, and a curtain behind it
      a gallery that looks down on everything
      a long table that everyone shares
      booths with high backs
      chests, drawers and boxes, all numbered
      an open hearth in the middle
      paintings of people nobody knows
      a spiral staircase
      ropes, hooks and pulleys everywhere
      low ceilings and worn carpets
      a courtyard with a well
      colored glass and dim light
      trophies, each with a story
      bare boards and one good chair` }],
  senses: ['Sounds and smells', {
    Building: `
      woodsmoke and wet coats
      fresh bread
      hot metal
      old paper and lamp oil
      a fiddle, slightly out of tune
      dice, laughter and a dropped mug
      herbs drying overhead
      beeswax and silence
      a creaking floor upstairs
      onions, always onions
      soap and steam
      horses next door
      someone humming in the back
      cold stone and incense
      sawdust
      whispering that stops when you come in`,
    Dungeon: `
      dripping water, never in rhythm
      wet earth
      a draft that sounds like breathing
      old smoke
      distant tapping
      something sweet and rotten
      metal scraping on stone
      your own steps, a moment late
      rust
      wings, somewhere high up
      lamp oil, recently burned
      a low hum you feel in your teeth
      nothing at all
      salt and seaweed
      a chain that swings slowly
      a voice, too far away to follow`,
    Wilds: `
      pine resin
      frogs, until you come close
      rushing water you can't see
      damp leaves
      a single bird that repeats one call
      smoke on the wind
      wind in dry grass
      salt air
      mud and rotting reeds
      creaking trunks
      wild thyme, crushed underfoot
      something heavy, moving away
      distant thunder that never comes closer
      bees
      cold, clean air and nothing else
      a howl, answered from the other side`,
  }],
  state: ['Condition', { Building: `
      spotless
      worn but solid
      leaks when it rains
      being repaired, for years now
      brand new
      held together by habit
      older than it looks
      one floor is closed off
      fire damage, painted over
      better kept than the owner can afford
      dusty, except for one corner
      due to be torn down` }],
  prices: ['Prices', { Building: `
      fair
      fair, for people they like
      cheap, and you get what you pay for
      cheap, and nobody knows how
      high, and worth it
      high, and not worth it
      whatever you look like you can pay
      a favor will do
      only payment up front
      they write it down and never ask for it
      double for strangers
      free on one day a week` }],
  regular: ['A regular', { Building: `
      a courier who is never in a hurry
      an old woman who always wins at cards
      a poet who pays with poems
      a guard who drinks only water
      a child who delivers messages
      someone who draws everyone's portrait
      a merchant hiding from a partner
      a gravedigger with cheerful stories
      twins who pretend to be one person
      a fisher who knows tomorrow's weather
      a scholar who asks what you dreamed
      a retired judge who still gives verdicts
      someone who says they built the place
      a traveler who has been leaving tomorrow for a year
      a musician with a borrowed instrument
      a noble who thinks nobody knows` }],
  dweller: ['Who or what is inside', { Dungeon: `
      looters who can't agree
      an animal, large and with young
      the dead, and they aren't resting
      someone who fled here and is starving
      a cult that thinks it is alone
      guards that nobody relieved
      a swarm that hates light
      deserters with one good weapon each
      something made by hand, still following orders
      a hermit who calls it home
      a rival party, already hurt
      things that came up from further down
      a spirit that wants to be asked nicely
      smugglers and their goods
      a hunter who is hunting something in here
      nothing alive, but something moves
      a monster that has learned to speak
      two groups on either side of a barricade
      children, and they say they are fine
      someone who was sent to stop you` }],
  danger: ['Main danger', {
    Dungeon: `
      floors that won't hold
      bad air in the lower parts
      traps, well maintained
      traps, badly maintained
      water that rises at certain hours
      it is easy to get in and hard to get out
      the way back changes
      whatever lives here hunts by sound
      the ceiling, everywhere
      something that spreads by touch
      people who heard you coming
      cold that gets into the bones
      a door that must stay closed
      an old spell that still works
      darkness that swallows lamplight
      greed, mostly your own side's
      a drop you won't see until you're over it
      it isn't as empty as it wants you to think`,
    Wilds: `
      getting lost
      sudden weather
      a predator that follows for days
      bandits who know every path
      ground that swallows a leg, or a horse
      falling rocks
      no clean water
      something that imitates voices
      plants that are better not touched
      cold at night
      flash floods
      territory that belongs to someone
      hunters who don't look twice
      old traps that nobody collected
      a cliff edge hidden by green
      whatever made the tracks`,
  }],
  why: ['Why go there', {
    Dungeon: `
      someone went in and hasn't come back
      something was hidden here before the end
      it is the only way through
      the answer to an old question is written inside
      whatever comes out at night has to be stopped
      a reward, suspiciously high
      a map that shows one room too many
      a key that fits nothing above ground
      someone else must not get there first
      shelter, and there is nothing else for miles
      a promise to someone who died
      a rare thing grows only here
      proof of what really happened
      a voice asked for help
      to put something back
      to close it for good`,
    Wilds: `
      herbs that grow nowhere else
      it is the shortest way
      good hunting
      to be alone
      to bury someone
      an old shrine
      to cross without being seen
      timber, stone or peat
      a dare
      the water is said to heal
      to meet someone unseen
      to look for someone who came earlier
      grazing in summer
      a ruin that hasn't been searched
      a view that people travel for
      nobody does, and that is the point`,
  }],
  entrance: ['Entrance', { Dungeon: `
      a stair behind a false wall
      a hole that was a cellar once
      a grand gate, slightly open
      a shaft with a rusted ladder
      a crack in the rock, just wide enough
      a door that was locked from outside
      under water, a short dive
      through someone's house
      a tunnel dug recently from another cellar
      a well
      a hatch under dead leaves
      a gate with a riddle, already solved in chalk
      a broken window high up
      several, and one was used today` }],
  light: ['Light and air', { Dungeon: `
      pitch dark and stuffy
      lamps that still burn
      thin beams through cracks above
      glowing moss, weak and green
      warm air from below
      a steady cold draft
      smoke that hangs at head height
      damp, with fog near the floor
      dry, and dust in every breath
      light at the far end, not daylight
      fresh air, so there is another way out
      darker the closer you look` }],
  feature: ['Strange feature', { Dungeon: `
      a room where nothing makes a sound
      a door frame that stands on its own
      a table set for guests
      a well with stars in it
      a mural that shows people like you
      a clock that runs backward
      stairs that end at the ceiling
      a tree growing without light
      footprints that begin in the middle of a room
      a mirror that is slightly late
      a cage, big enough for a house
      rain, indoors
      hundreds of keys on strings
      a bed that has been slept in
      an echo that answers in other words
      a machine without a visible purpose
      a wall that is warm to the touch
      a throne facing a blank wall` }],
  rival: ['Who else is looking', { Dungeon: `
      nobody, as far as you know
      a collector with deep pockets
      the family of someone who died there
      a scholar and three hired guards
      the people who sealed it
      the authorities, who deny it exists
      a treasure hunter who is always a day ahead
      a cult that calls it holy
      children on a dare
      an old friend who didn't mention it
      someone who has been inside before
      a company that has bought the land
      whoever drew the map
      a thief who only needs you to open the way` }],
  weather: ['Weather', { Wilds: `
      fog until noon
      sun and a hard wind
      a drizzle that never quite stops
      clear and bitterly cold
      heavy, still heat
      a storm building in the west
      four seasons in a day
      snow, out of season
      dry for months
      warm rain
      frost in the shade
      always a little better than nearby` }],
  life: ['Plants and animals', { Wilds: `
      deer that aren't afraid
      wolves, heard but not seen
      crows, in great numbers
      wild goats on impossible ledges
      brambles taller than a person
      mushrooms in rings
      herons standing like statues
      wild boar and churned earth
      berries, ripe and untouched
      moths as big as a hand
      snakes on the warm stones
      twisted, wind-bent trees
      a hive the size of a cart
      horses that belong to nobody
      carnivorous flowers, small ones mostly
      a fox that keeps turning up` }],
  path: ['Paths', { Wilds: `
      an old paved road, half swallowed
      animal trails only
      a good path that suddenly stops
      marked with ribbons, some of them moved
      one track, wide enough for a cart
      stepping stones
      a rope along the worst part
      many paths, and they all bend left
      none
      a river is the only road
      signs in a language few can read
      a path kept clear by someone unseen
      boardwalks, with planks missing
      a steep one and a long one` }],
  shelter: ['Shelter', { Wilds: `
      a dry cave with old ashes
      a hunter's hut, stocked with wood
      an overhang, enough for two
      the roots of a fallen tree
      a ruined wall that breaks the wind
      a shepherd's hut, already taken
      none for miles
      a hollow full of dry leaves
      an abandoned camp in good shape
      a chapel without a roof
      a farm that rents out its barn
      a tree house nobody claims` }],
  history: ['Past', {
    Town: `
      founded by people who were thrown out elsewhere
      burned down twice, rebuilt in the same place
      changed sides in an old war, more than once
      was a camp for the workers of something never finished
      a plague left half the houses empty
      was the capital, long ago and briefly
      the river moved, and the town didn't
      built with stones from an older city
      bought its freedom, and is still paying
      began as a single inn
      two villages joined after a wedding, or a feud
      someone found silver here, once
      a monastery stood here first
      it used to be under water
      once saved by an enemy, which nobody likes to mention
      nobody agrees on how old it is`,
    Building: `
      it was a house of prayer first
      the last owner left without a word
      built by a rich man for someone who never came
      moved here, stone by stone
      it survived the great fire, alone on its street
      a famous murder, never solved
      it has always been in the family
      used as a hospital in the war
      it belonged to a guild that no longer exists
      the cellar is much older than the rest
      won and lost in the same night
      it was a prison for a short while
      someone important was born upstairs
      closed for years, opened again last spring
      built on a bet
      it has had five names`,
    Dungeon: `
      its builders left in one day
      it was attacked from within
      it was never finished
      a flood closed it for a hundred years
      it was sealed by people who left no records
      it was rebuilt on top of itself, three times
      everyone who worked here was paid to forget
      it was a place of healing, at first
      two groups fought over it and both lost
      it was found by accident last winter
      it was used to hide people in the war
      the last expedition said it was empty
      someone tried to live here again, and stopped
      it has been robbed often, but never completely
      it was built to look much older
      it moved, or the land around it did`,
    Wilds: `
      a battle was fought here, and the ground shows it
      there was a village once
      a road ran through it when the kingdom was larger
      it was a hunting ground for nobles
      a fire cleared it a generation ago
      people were sent here to disappear
      it was a lake
      a treaty was signed here, and broken here
      it used to be farmland
      nobody would buy it, at any price
      pilgrims crossed it every spring
      something fell from the sky here
      it was a border for so long that both sides forgot it
      someone planted all of it by hand
      old maps show it as empty
      giants are blamed for the shape of it`,
  }],
  secret: ['Secret', {
    Town: `
      the person in charge isn't who they say they are
      everyone knows who did it, and has agreed to be quiet
      there is another town beneath it
      its wealth comes from something they dig up at night
      a guest is chosen every year
      the enemy pays the watch
      someone thought dead is being hidden here
      the trouble was started on purpose, to keep people away
      a child here is heir to something large
      the water is making people forget
      the founding document is a forgery
      it made a bargain, and the time is nearly up
      half the council belongs to the same cult
      something sleeps under the landmark
      the town was moved here to guard something
      the last visitors never left`,
    Building: `
      a tunnel leads out of the cellar
      the owner is holding someone's place
      stolen goods pass through every week
      someone is buried under the floor
      it is a meeting place for people who are wanted
      the owner reports on every guest
      a small room is missing from the plans
      it was sold twice, to different people
      the real owner lives in the kitchen
      something valuable hangs on the wall, unnoticed
      it burned down once, with someone inside
      messages are left in one of the books, jars or bottles
      it is about to be robbed
      the staff are all from one family in hiding
      an old spell keeps something in
      the whole business is a front, and a very good one`,
    Dungeon: `
      it was built to be found
      the danger is there to protect you from something worse
      the treasure is a person
      there is a second level nobody has reported
      someone above ground brings it food
      what you came for was taken long ago, and replaced
      it is still being built, from below
      the one who sent you has been here before
      whatever was sealed in got out years ago
      it wakes a little more with every visitor
      the exit is in the first room
      its last keeper is still alive
      the writing on the walls is a list, and it is getting longer
      it belongs to someone who will want rent
      the dead here are not from here
      it connects to a place you already know`,
    Wilds: `
      someone powerful is hiding here
      something is buried under the landmark
      the animals here are not animals
      the safest path is the one people warn about
      it is slowly growing
      whoever sleeps here is seen by someone far away
      a door opens on certain nights
      the bandits are protecting it
      it was made to keep an army out
      the real map was drawn wrong on purpose
      a lost expedition is still here, and settled
      something returns here to die
      there is gold, and those who know are frightened
      it answers if you call the right name
      a spy crosses here every week
      it remembers who takes from it`,
  }],
};

const WORDS = {
  'A word for in front': `
    Old
    Crooked
    Quiet
    Red
    Drowned
    Hollow
    Broken
    Upper
    Lower
    Grey
    Long
    Forgotten
    White
    Black
    Sunken
    Silent
    Green
    Burnt
    Last
    Windy
    Copper
    Weeping
    Narrow
    Far`,
  'A word for a sign': `
    Second Lantern
    Sleeping Fox
    Blue Heron
    Empty Barrel
    Three Bells
    Patient Mule
    Silver Pike
    Laughing Crow
    Lost Glove
    Gilded Snail
    Honest Thief
    Broken Oar
    Warm Hearth
    Red Umbrella
    Ninth Cup
    Wandering Goose
    Tin Crown
    Dancing Bear
    Last Candle
    Salted Plum
    Iron Kettle
    Old Compass
    Hungry Moth
    Queen's Elbow`,
  'A word after a town name': `
    Ferry
    Crossing
    Hill
    Bridge
    Market
    Mill
    Hollow
    Gate
    Landing
    Wells
    Field
    Rock
    End
    Cross
    Harbor
    Green`,
};

/** Parts of a dungeon and of the wilds, for "What's in here?" (v0.8.64). */
const PARTS = {
  what: ['Inside: what it is', {
    Room: `
      guard room
      kitchen
      storeroom
      well shaft
      sleeping quarters
      chapel
      corridor
      stairwell
      cell block
      workshop
      armory
      cistern
      study
      great hall
      crypt
      wine cellar
      tunnel, half collapsed
      treasury, or what is left of it
      kennel
      bridge over a drop
      furnace room
      gallery
      cavern
      trophy room`,
    Spot: `
      clearing
      spring
      ford
      hut, in ruins
      camp, long cold
      cave
      stone circle
      rope bridge
      hunting stand
      grave
      den
      lookout
      waterfall
      fallen giant of a tree
      crossroads
      pond
      ravine
      shrine
      charcoal pit
      berry patch
      cart, abandoned
      watch fire`,
  }],
  impression: ['Inside: first impression', {
    Room: `
      ankle-deep in water
      warmer than the rest
      someone was here an hour ago
      everything is covered with cloth
      turned upside down by a search
      a single lamp is burning
      empty, and far too clean
      half the floor is missing
      cobwebs, all of them new
      the walls are scorched
      cold enough to see your breath
      furniture for people of another size
      bones, sorted by length
      overgrown with pale roots
      it smells of food
      the door closes by itself
      chalk marks everywhere
      a mess, but only on one side`,
    Spot: `
      sunny, sheltered and quiet
      the grass is flattened in a circle
      ashes, still warm
      shaded even at noon
      nothing grows here
      busy with birds
      a rope hangs from a branch
      the ground is covered with feathers
      someone has swept it
      mud, and a great many tracks
      hard to find twice
      a good place to be ambushed
      flowers in neat rows
      half hidden behind brambles
      a cold draft, though there is no wind
      litter from many travelers`,
  }],
  thing: ['Inside: stands out', {
    Room: `
      a chest that has been forced open
      a table with a game left half played
      a message scratched near the floor
      a locked cabinet that rattles
      a painting with the faces cut out
      a second door, bricked up
      a row of boots, one missing
      a map of these rooms, with a mistake in it
      a lever without a label
      a sleeping bag and three days of food
      a statue holding a real sword
      a hole in the ceiling with a rope
      a mirror wrapped in chains
      a bowl of fresh fruit
      someone's diary, last page torn out
      a pile of coins nobody has touched
      a bell on a cord
      a drain wide enough to crawl through`,
    Spot: `
      a boot, standing upright
      initials cut into the bark
      a buried box, badly buried
      a spring with coins in it
      a snare with something in it
      a signpost pointing straight up
      a doll tied to a branch
      an unfinished letter under a stone
      a ladder leading into a tree
      a fresh grave without a name
      a lantern, still full of oil
      a broken wheel and scattered goods
      a scarecrow facing the wrong way
      tracks that simply end
      a stone that is warm at night
      a horse, saddled and alone`,
  }],
  risk: ['Inside: watch out for', {
    Room: `
      the floor
      the ceiling
      a tripwire at knee height
      something asleep in the corner
      a second group on its way here
      the noise it makes to open anything
      gas that burns
      the water, which isn't only water
      a door that locks from outside
      whoever left the lamp
      an alarm that still works
      something that looks like furniture
      nothing at all
      nothing at all, though it feels wrong
      a swarm behind the wall
      glass on the floor, spread on purpose`,
    Spot: `
      loose stones
      a snare
      thin ice, deep mud or soft sand
      a mother with young
      the owner
      wasps
      being seen from the ridge
      the current
      a drop hidden by leaves
      someone pretending to need help
      the berries
      nothing at all
      nothing at all, though it feels wrong
      a lookout with a horn
      whatever drinks here at dusk
      a pit with a cover`,
  }],
  secret: ['Inside: secret', {
    Room: `
      a loose stone hides a key
      there is a room behind the back wall
      the thing everyone is after has been here all along
      somebody is hiding within arm's reach
      the way out is under the rug, the bed or the rubble
      a body, much more recent than the rest
      it can be heard from every other room
      the drawing on the wall is a code
      it was added later, by someone who shouldn't have been here
      one of the objects is worth more than the rest together
      the trap was set by a friend
      it is safe here, and only here
      whoever sleeps in here is watched
      nothing here is real but the door`,
    Spot: `
      someone comes here every full moon
      a cache lies under the largest stone
      it is a marker for smugglers
      this is where the missing person was last seen
      an entrance lies just below the surface
      it looks natural, but was dug by hand
      two people meet here in secret
      the tracks were made to be followed
      it heals small wounds, and asks for something back
      an old weapon is grown into the wood
      it isn't on any map, on purpose
      someone is watching from across the water or the road
      what is buried here should stay buried
      it is the safest place for miles`,
  }],
};

const NOTES = 'Used by the places generator. Written for Tabletop Kit. Edit it as you like.';
const table = (id, name, cols, notes = NOTES) => {
  const columns = Object.entries(cols).map(([n, text]) => ({ name: n, entries: rows(text) }));
  // A line that only one kind of place has is an ordinary table.
  return { id: `place-g-${id}`, name, folder: 'General/Places', die: 'auto', campaign: null, ...(columns.length > 1 ? { columns } : {}), entries: columns[0].entries, notes };
};
// The ids are fixed so the generator still finds a table after you rename or move it.
export const MAKER_TABLES = [
  ...Object.entries(LISTS).map(([key, [name, cols]]) => table(key, name, cols, key === 'what' ? `${NOTES} In Building, Dungeon and Wilds, the words before a comma are also used in the name.` : NOTES)),
  table('words', 'Words for place names', WORDS),
];
export const PART_TABLES = Object.entries(PARTS).map(([key, [name, cols]]) => table(`in-${key}`, name, cols, `Used by "What's in here?" on a place card. Written for Tabletop Kit. Edit it as you like.`));
