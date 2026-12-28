// =============================================================
// data/jobs.js — what the job board rolls from
// -------------------------------------------------------------
// Written from scratch for Tabletop Kit, for any game or setting.
// Copied into Tables → General/Job Board once (see general.js), and
// from then on the copies are yours to edit.
//
// {client}, {place}, {job} and {faction} are filled in by the board.
// In the two tables about loose ends, the columns belong together:
// a loose end from "Got away" leads to a job from "Got away".
// =============================================================

const rows = (text) => text.trim().split('\n').map((l, i) => ({ min: i + 1, max: i + 1, text: l.trim() }));
const grid = (cols) => Object.entries(cols).map(([name, text]) => ({ name, entries: rows(text) }));

const JOBS = grid({
  Find: `
    Find a bell that went missing overnight
    Find someone who left without saying goodbye
    Find the owner of a key nobody recognizes
    Find an animal that has run off with something valuable
    Find out where the old map really leads
    Find a witness before someone else does
    Find a ring lost by someone who won't say where
    Find the last page of a torn letter
    Find a healer who stopped seeing people
    Find a grave with no name on it`,
  Bring: `
    Bring a sealed box to someone, unopened
    Bring bad news to a family, gently
    Bring medicine through before it spoils
    Bring back a borrowed heirloom
    Bring a debt to someone who doesn't know they are owed
    Bring supplies to people who have been cut off
    Bring a letter, and wait for the answer
    Bring home the belongings of someone who died
    Bring a rare plant back alive
    Bring payment to someone you shouldn't trust`,
  Protect: `
    Protect a traveler who won't say who is after them
    Guard a door for one night and don't look inside
    Protect a witness until they have spoken
    Guard a wedding that somebody wants to stop
    Protect a crew while they finish their work
    Guard a shipment that is worth less than the guards
    Protect a child who saw something
    Guard a sickbed against visitors
    Protect a teacher from their former student
    Guard a harvest until it is in`,
  Rescue: `
    Bring back a scout who is three days late
    Free someone who was arrested for another's crime
    Get people out before the water rises
    Bring home a runaway who may not want to come
    Rescue a crew from a place they shouldn't have entered
    Get someone out of a bargain they regret
    Find the survivors, if there are any
    Buy back someone who is being held for ransom
    Bring back the rescue party that went before you
    Help a prisoner who asks to be left where they are`,
  Investigate: `
    Find out why the lights come on in an empty house
    Find out who is poisoning the well
    Learn why a whole street has stopped sleeping
    Find out who keeps leaving gifts on the doorstep
    Learn what happened to the last person who took this job
    Find out why the animals avoid one path
    Prove that an accident was not an accident
    Find out who is writing these letters
    Learn why the workers refuse to go back
    Find out what is under the floor`,
  Hunt: `
    Drive off whatever is taking the livestock
    Catch a creature alive, for someone who wants to study it
    Deal with a beast that used to be harmless
    Track something that leaves the wrong kind of footprints
    Clear a nest before the eggs hatch
    Stop a predator that only comes on market days
    Lure something away without hurting it
    Hunt the thing that everyone describes differently
    Make a road safe again before the caravans come
    Find what is hunting the hunters`,
  Explore: `
    Map the part of the ruin that wasn't there last year
    See what the landslide uncovered
    Go down into the cellar and count the doors
    Mark a safe way through before the season turns
    Find out if the old outpost can still be used
    Look for the spring that feeds the dry river
    Chart an island that only shows at low tide
    See what is behind the wall the builders hit
    Reach the light on the ridge and report back
    Find the way out that the smugglers used`,
  Persuade: `
    Settle a quarrel between two families
    Talk a craftsperson out of retiring
    Convince someone to sell what they swore to keep
    Win back a customer who was badly insulted
    Get two rivals to sit at the same table
    Talk a crowd out of doing something foolish
    Convince a hermit to come down for one evening
    Get an apology out of someone important
    Talk someone into telling the truth in public
    Persuade the last tenant to leave, or find out why not`,
  Stop: `
    Stop a thief who only takes worthless things
    Stop a duel without making either side look weak
    Stop a rumor before it ruins someone
    Stop a sale that should never go through
    Stop a messenger who left this morning
    Stop a gang from collecting money on this street
    Stop a stranger from digging where they shouldn't
    Stop a performance, or at least its last act
    Stop someone from making a terrible bargain
    Stop whoever keeps cutting the ropes`,
  Make: `
    Get a broken machine running before the inspection
    Gather what is needed for one last repair
    Help build something, and ask what it is for
    Get the stage ready while things keep going wrong
    Rebuild a bridge with people who don't get along
    Make a copy so good that nobody notices
    Cook for guests who can't agree on anything
    Restore a painting and see what is underneath
    Set up a shelter before the storm
    Win a contest for someone who can't enter it`,
});

const CLIENTS = rows(`
  Ferry keeper
  Innkeeper with a full house
  Retired soldier
  Young heir
  Traveling merchant
  Scribe with ink on their sleeves
  Nervous clerk
  Midwife
  Gravedigger
  Fishmonger
  Schoolteacher
  Caravan master
  Apprentice far from their master
  Widowed landowner
  Night watch captain
  Collector of curiosities
  Local priest
  Out of work actor
  Foreman of a stalled project
  Herbalist
  Gambler on a losing streak
  Judge who shouldn't be asking
  Baker who hears everything
  Messenger with a hurt leg
  Beekeeper
  Tailor to important people
  Dockworker
  Scholar with a deadline
  Village elder
  Someone who only signs with a symbol
`);

const REASONS = rows(`
  They made a promise and can't keep it alone.
  They already tried, and it went badly.
  Someone they love is involved.
  The people who should handle this won't.
  They will lose their position if this gets out.
  They owe someone, and this would settle it.
  They feel responsible for how it started.
  They have dreamed about it three nights in a row.
  A stranger advised them to ask for help now.
  They want it done before a certain visitor arrives.
  They are too proud to say how bad it is.
  It happened to their family once before.
  They hope to win someone back with this.
  They are leaving soon and want to put things right.
  Everyone says they are imagining it.
  They placed a bet on it.
  They want to be first, before a rival is.
  They found something that made them change their mind.
  They can't afford to wait any longer.
  They want to prove that someone is innocent.
  They were told not to get involved.
  They need it done quietly.
  An anniversary is coming up.
  They want to sleep again.
`);

const PLACES = rows(`
  An old mill outside town
  A market street, after closing time
  The bridge and the houses under it
  A shrine that people still visit in secret
  A farm at the end of a long road
  The harbor, at the far pier
  An inn with one room that is never rented out
  A quarry that shut down last year
  A garden behind a high wall
  The hills, a day's walk away
  A workshop that burned down once
  The oldest part of town
  A forest path with a bad name
  A house that is being emptied
  The cellars under the main square
  A camp of people passing through
  A tower with a good view of everything
  A graveyard on a slope
  A ship that hasn't moved in months
  A school during the holidays
  A border post with too few guards
  The marsh, where the path ends
  A theater between two shows
  A village that isn't on the newer maps
`);

const OFFERS = rows(`
  Fair pay, half of it up front
  Good pay, but only when it is finished
  Less money than it is worth, and they know it
  A place to stay for as long as you need it
  A favor from someone well placed
  An heirloom they say they won't miss
  A share of whatever you find
  Free passage, whenever you ask
  An introduction to someone who is hard to meet
  Information you have been looking for
  A good word with the local authorities
  Tools or supplies from their own stock
  Their silence about something
  A debt of yours, forgotten
  Lessons in what they do best
  More money than it should be worth
  A meal every time you pass through
  A key, and the address will follow
  Whatever you think is fair
  A letter that will open some doors
`);

const CATCHES = rows(`
  The client left out something important, and is ashamed of it.
  Someone else was hired for the same job.
  The person you are up against has a good reason.
  It was never lost, stolen or broken. It was hidden.
  The client is not who they say they are.
  Doing it well will hurt someone who did nothing wrong.
  There is much less time than you were told.
  Someone who seems helpful wants you to fail.
  The reward doesn't belong to the client.
  This has happened before, and it was covered up.
  A child is involved.
  The thing everybody fears is afraid too.
  The authorities already know, and are waiting.
  Two people each believe that it belongs to them.
  Somebody dead turns out to be alive.
  Finishing the job will start something bigger.
  The real problem is in the client's own house.
  A friend or ally is on the other side.
  What you find is worth far more than you were told.
  What you find is worthless, and someone will kill for it anyway.
  They picked you because of something in your past.
  The person who started it wants to be caught.
  The place itself doesn't want you there.
  It would stop by itself if everyone left it alone.
`);

/** The catch when someone who dislikes you is part of it. */
const FOES = rows(`
  {foe} got here first and has made their own offer.
  {foe} is behind the trouble, or wants you to think so.
  {foe} will be blamed for this, and may not deserve it.
  {foe} needs you to fail, and has a good reason.
  {foe} is the only one who knows how to finish this.
  {foe} was cheated by your client, and wants it back.
`);

const PROMPTS = grid({
  'Find out': `
    Someone was here before you, asking the same questions.
    The first person you ask changes the subject.
    A small detail in the notice turns out to be wrong.
    There is a trace, and it is fresher than it should be.
    Two people tell you the same story, word for word.
    The place has been cleaned very recently.
    Somebody follows you, not very well.
    You find something that belongs to your client.
    A child knows more than the adults.
    The only record has a page missing.
    People get quiet when you say the client's name.
    An animal leads you, or keeps you away.
    Someone offers to tell you everything, for a favor.
    What you were told to look for was sold last week.
    An old injury or old damage tells you how it was done.
    You arrive during a celebration, or a funeral.
    The best lead is somewhere you aren't allowed to go.
    Somebody thanks you for something you didn't do.
    You recognize a symbol, a voice or a face.
    There are two ways in, and one is clearly watched.`,
  Trouble: `
    The way back closes behind you.
    Someone you need is hurt and can't be moved.
    You are mistaken for the people who did it.
    The weather turns, and shelter is on the wrong side.
    The other side offers you a deal that sounds reasonable.
    Something you rely on breaks, runs out or goes missing.
    A crowd gathers, and it needs only one push.
    You have to choose which of two things to save.
    The one who was helping you is gone.
    They knew that you were coming.
    A fight breaks out that isn't about you.
    Someone in charge orders you to stop.
    You find a second victim.
    The price goes up.
    Something wakes up.
    You have to pass someone you would rather not hurt.
    What you came for is already on the move.
    Your client turns up in person, at the worst time.
    A trap was set for somebody else, and you are in it.
    The only light goes out.`,
  'The heart of it': `
    It is all in front of you, and so is the one who wants to keep it.
    You can finish the job now, or do the right thing first.
    The one responsible asks you to hear them out.
    It has to happen in front of everyone.
    There is one try, and somebody has to hold the door.
    What you came for doesn't want to go with you.
    They are ready to destroy it rather than lose it.
    Someone you met earlier steps in, for or against you.
    The place is coming down around you.
    The truth would ruin your client.
    You are outnumbered, but they aren't united.
    There is an easy way out, and someone else would pay for it.
    The last obstacle is a person who is only doing their duty.
    It can only end with a bargain. Who gives up what?
    The enemy is beaten already, by something worse.
    Whoever holds it next will be in danger.
    You understand at last why the notice was written that way.
    You have to win without anyone noticing.
    The one you came to save won't leave without someone else.
    It is quiet, too easy, and nearly over. Then they arrive.`,
});

const LOOSE = grid({
  'Got away': `
    Someone involved got away, and knows your faces.
    Someone paid for all this, and you never learned who.
    One of them slipped out before the end, with something in hand.
    The one you caught was only following orders.
    A witness disappeared before anyone could talk to them.`,
  Promise: `
    You promised {client} something, and it isn't done yet.
    {client} still needs you, but was too embarrassed to say what for.
    {client} paid you with something that has a story of its own.
    {client} said they would explain everything later. Later is now.
    {client} did something risky to help you, and it was noticed.`,
  Object: `
    Something you found doesn't belong to anyone here.
    There was a second one just like it, and it is missing.
    An object from this job has started to draw attention.
    A key, a letter or a map from this job fits nothing you know.
    Part of what you were after was already gone.`,
  Lie: `
    {client} lied to you about one thing, and you don't know why.
    The story everyone tells about this leaves someone out.
    The wrong person got the blame, or the thanks.
    Someone has been using {client}'s name.
    {client} knew more about it than they should have.`,
  Place: `
    There was a door you didn't open. ({place})
    Something is still down there. ({place})
    People have started going back, and they shouldn't. ({place})
    Someone moved in as soon as you left. ({place})
    It was built for something else, a long time ago. ({place})`,
  Faction: `
    {faction} has heard what you did, and is interested.
    {faction} lost something because of you, and may not know it yet.
    One of the people involved was wearing the colors of {faction}.
    {faction} would like this whole business forgotten.
    You owe {faction} now, or they think that you do.`,
});

const LINKED = grid({
  'Got away': `
    Catch the one who got away last time
    Find out who paid for the last job's trouble
    Protect someone from a face you already know
    Follow the money to its next stop
    Stop the same trick from working a second time`,
  Promise: `
    Finish what you promised {client}
    Help {client} with what they couldn't say before
    Bring {client} to safety without telling anyone
    Clear up a mess that began with {client}'s kindness
    Meet someone on behalf of {client}, and listen`,
  Object: `
    Bring what you found to someone who can read it
    Find the second one before anyone else does
    Guard a buyer who wants exactly what you have
    Find out what the key, letter or map belongs to
    Return something to its first owner`,
  Lie: `
    Find out what {client} was hiding, for someone who pays well
    Clear the name of the person who was blamed
    Find whoever has been using {client}'s name
    Get the true story written down before it is gone
    Watch {client} for three days, and report back`,
  Place: `
    Go back and open the last door
    Get the new owners to leave, or find out who they are
    Bring back someone who went in after you did
    Seal it up for good this time
    Take a scholar to see what you saw`,
  Faction: `
    Do a small favor for {faction}, no questions
    Carry a message to {faction}, and come back
    Recover what {faction} lost, before they find out how
    Get someone out of {faction} without a fight
    Speak for yourselves in front of {faction}`,
  Anything: `
    Deal with what was left behind last time
    Help someone who heard how the last job ended
    Find out why the last job isn't really over
    Undo something that the last job set in motion
    Take the same road again, for a different reason`,
});

const PLAIN = 'Comes with Tabletop Kit, for the job board. Edit it as you like.';
const FILLED = 'The board fills in the words in { }.';

// The ids are fixed so the board still finds a table after you rename or move it.
export const JOB_TABLES = [
  { id: 'job-kinds', name: 'Jobs', notes: `What the notice asks for. ${PLAIN}`, columns: JOBS },
  { id: 'job-clients', name: 'Job Clients', notes: `Who posts it, when it isn't someone you know. ${PLAIN}`, entries: CLIENTS },
  { id: 'job-reasons', name: 'Job Reasons', notes: `Why they need it done. An NPC's own motivation comes first. ${PLAIN}`, entries: REASONS },
  { id: 'job-places', name: 'Job Places', notes: PLAIN, entries: PLACES },
  { id: 'job-offers', name: 'Job Offers', notes: PLAIN, entries: OFFERS },
  { id: 'job-catches', name: 'Job Catches', notes: `Stays sealed until the trouble starts. ${PLAIN}`, entries: CATCHES },
  { id: 'job-foes', name: 'Job Catches with Someone You Know', notes: `Used when an unfriendly NPC is part of it. ${PLAIN} ${FILLED}`, entries: FOES },
  { id: 'job-prompts', name: 'Job Prompts', notes: `One for each part of a job. ${PLAIN}`, columns: PROMPTS },
  { id: 'job-loose', name: 'Job Loose Ends', notes: `What a finished job leaves open. A column here leads to the same column of Linked Jobs. ${PLAIN} ${FILLED}`, columns: LOOSE },
  { id: 'job-linked', name: 'Linked Jobs', notes: `What a loose end turns into on the next board. "Anything" is for loose ends you write yourself. ${PLAIN} ${FILLED}`, columns: LINKED },
].map((t) => ({ folder: 'General/Job Board', die: 'auto', campaign: null, ...t, entries: t.entries || t.columns[0].entries }));
