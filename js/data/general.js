// =============================================================
// general.js — general-use tables that come with the app (v0.8.5)
// -------------------------------------------------------------
// Written from scratch for Tabletop Kit, for any game or setting.
// They are copied into Tables → General once, and from then on the
// copies are yours to edit (see js/general.js).
//
// NPC lines say what the NPC does with the conversation, not their
// exact words. Each one works on its own, whatever you're talking about.
// =============================================================

const rows = (text) => text.trim().split('\n').map((l, i) => ({ min: i + 1, max: i + 1, text: l.trim() }));
const grid = (cols) => Object.entries(cols).map(([name, text]) => ({ name, entries: rows(text) }));

const NPC_SAYS = grid({
  Warm: `
    Agrees, and adds a detail you didn't know
    Offers to help before you ask
    Thanks you for something you'd forgotten
    Shares a small secret to show they trust you
    Tells you who else you should talk to
    Compares it to something that happened to them
    Gives you honest advice, even if it stings a little
    Invites you to stay, eat or sit down
    Admits they were wrong about you
    Offers you something small to take along
    Promises to keep an ear open for you
    Laughs, and tells a story about someone you both know
    Asks how you're really doing
    Warns you about something, for your own good
    Says they'd hoped you would bring this up
    Offers to put in a good word for you
    Tells you what they would do in your place
    Lets something slip because they feel at ease
    Asks to come along, or to hear how it ends
    Agrees, then asks a small favor of their own`,
  Curious: `
    Asks why you want to know
    Asks who told you that
    Wants to hear it again, from the beginning
    Points out a detail in your story that doesn't fit
    Asks what you'll do if you're wrong
    Guesses at your real reason, and gets close
    Asks what's in it for you
    Compares it with a rumor they heard
    Wants to see proof
    Asks about someone you didn't mention
    Offers an answer in exchange for one of yours
    Connects it to something that happened here recently
    Asks how long you've known
    Repeats your last words slowly, thinking
    Asks whether anyone else knows
    Gets sidetracked by one odd detail
    Asks what you haven't tried yet
    Suggests a different explanation
    Asks where you're from, and what brought you here
    Says that explains something, but not what`,
  Guarded: `
    Dodges the question
    Answers a different question from the one you asked
    Says it's not their place to talk about it
    Changes the subject to something harmless
    Gives a short answer and waits for you to leave
    Says you should ask someone else, and names them
    Claims not to remember
    Tells the truth, but leaves out something important
    Says "maybe", and means no
    Looks around before answering quietly
    Asks for time to think about it
    Repeats the official story, word for word
    Wants something from you before saying more
    Politely disagrees and won't say why
    Pretends to be busy
    Says they don't want any trouble
    Corrects a small mistake and ignores the rest
    Agrees far too quickly
    Tells you what they think you want to hear
    Starts to say something, then thinks better of it`,
  Hostile: `
    Tells you to mind your own business
    Blames you for something that went wrong
    Mocks the way you talk, dress or work
    Brings up an old mistake of yours
    Says you'll regret this
    Demands an apology
    Calls you a liar
    Threatens to tell someone who matters
    Turns it into a story about how they were wronged
    Makes sure everyone nearby can hear
    Gives you one last chance to leave
    Insults someone you care about
    Says they've already warned others about you
    Laughs at you and won't explain why
    Accuses you of working for someone else
    Names a price they know you can't pay
    Twists your words into something worse
    Says you owe them, and it's time to pay
    Reveals they know more about you than you'd like
    Turns their back on you in the middle of a sentence`,
  Troubled: `
    Admits they're afraid, but not of what
    Asks you not to repeat what they're about to say
    Says it reminds them of someone they lost
    Begs you to drop the matter
    Asks if you think it was their fault
    Says they haven't slept since it happened
    Starts to explain, then can't go on
    Says someone has been watching them
    Asks you to check on someone for them
    Tells you it's worse than people think
    Wonders aloud whether to leave this place
    Confesses to something small, and hints at more
    Says they tried to warn people
    Asks what will happen to them now
    Insists they're fine, and clearly aren't
    Says it's already too late
    Wants a promise from you before they go on
    Regrets something they said to someone
    Hands you something they no longer want to keep
    Asks you to stay a little longer`,
});

const SCENE_PLACES = rows(`
  A crossroads at dusk
  A crowded common room
  A bridge over fast water
  An empty street before dawn
  A market that's packing up
  A storeroom with one door
  A camp that was left in a hurry
  A garden behind a high wall
  A sickroom with the curtains drawn
  A rooftop in the wind
  A workshop, tools still warm
  A shrine nobody looks after
  A long road between two stops
  A waiting room, full of strangers
  A cellar that goes further back than it should
  A landing place in thick fog
  A house where someone grew up
  A clearing where nothing makes a sound
  The back room of a busy place
  A gate that's usually open
  A ruin that someone has swept clean
  A celebration in full swing
  A narrow stair, lit from below
  A lookout with a view of everything
  A graveside, freshly dug
  A kitchen in the middle of the night
  A vehicle, boat or cart on the move
  A shelter during bad weather
  A public square, with a crowd gathering
  A place you've been before, slightly changed`);

const SCENE_TROUBLES = rows(`
  Someone is already here, and they're hiding
  The person you came to meet isn't here
  An argument stops the moment you arrive
  Something was broken only minutes ago
  You're being mistaken for someone else
  The way back has just closed
  Somebody is hurt and won't say how
  Someone you'd rather avoid is here too
  A thing you need has gone missing
  You smell smoke
  People are leaving, quickly and quietly
  A stranger greets you by name
  You arrived later than you thought
  Everyone is waiting for something to happen
  An animal is badly frightened
  There's a price for being here, and nobody told you
  A message was left for you
  Two people want your help, against each other
  Someone is asking questions about you
  The light goes out
  A child is here alone
  Whoever is in charge has just changed
  Something valuable is lying in plain sight
  You've been followed
  A deal is going wrong in front of you
  Something here should not be possible
  You've interrupted a goodbye
  A promise you made comes due
  The weather, or the building, is about to give way
  Nobody will tell you what happened here`);

const COMPLICATIONS = grid({
  'Yes, but': `
    It takes much longer than you hoped
    Someone saw you do it
    You use up or break something you needed
    It only works halfway, for now
    You leave a trace that leads back to you
    It makes a lot of noise
    You end up somewhere you didn't plan to be
    Somebody else gets the credit, or the blame
    It works once, and won't work again
    You get hurt, tired or shaken doing it
    An ally has to pay part of the price
    You learn something you'd rather not know
    It solves this problem and exposes another
    You now owe somebody
    Something else had to be left behind
    It draws the attention of someone powerful
    You can't stop it now that it has started
    It was too easy, and that's a bad sign
    Your way out is no longer safe
    It works, but not for the reason you thought`,
  'No, but': `
    You find another way to try
    You learn exactly what stands in the way
    Nobody noticed the attempt
    Someone offers to help, at a price
    You find something useful that you weren't looking for
    You buy yourself a little time
    Whoever opposes you makes a mistake
    You keep everything you risked
    You find out who can do it
    It weakens the obstacle for next time
    You notice a detail everyone else missed
    You earn someone's respect for trying
    You can try once more, if you hurry
    It turns out to matter less than you thought
    You end up in a safer position than before
    The trouble hits someone else first
    You spot a danger before it spots you
    You now know someone was lying
    A smaller version of what you wanted is within reach
    An old acquaintance turns up`,
  'Failed roll': `
    You're separated from someone or something you need
    An alarm goes up, or word gets around
    Something you rely on breaks or runs out
    The other side acts first
    You're stuck where you are, for now
    You believe something that isn't true
    The danger moves on to someone who can't handle it
    You lose your footing, your temper or your nerve
    Someone new arrives, and they aren't friendly
    You have to choose between two things you want to keep
    Time runs out sooner than you thought
    You give away more than you meant to
    Somebody you trusted lets you down
    The place itself becomes dangerous
    You're blamed for it
    What you were after moves out of reach
    You're caught in the act
    An old problem comes back at the worst time
    You need help, and only one person can give it
    It seems to go well, until it matters`,
  'NPC: yes, but': `
    They want something done for them first
    They want it kept secret
    They insist on coming along
    They'll only do part of it
    They need a few days
    They want something of yours as security
    They'll do it once, and never again
    You have to do it their way
    They expect a bigger favor later
    They have to ask someone else first
    They want to know the whole truth
    Someone close to them must not find out
    You can't tell anyone who helped you
    They'll deny it if it goes wrong
    They need something that's hard to get
    They want a rival left out of it
    They ask for more than it's worth
    They want you to promise something
    They'll do it, but they think less of you now
    They agree, and you notice they're hiding something`,
  'NPC: no, but': `
    They know someone who might
    They won't stand in your way
    They tell you what would change their mind
    They give you a smaller thing instead
    They won't tell anyone you asked
    They let slip why they can't
    They'll think about it if you come back later
    They tell you what to watch out for
    They're sorry, and they mean it
    They'll look the other way, once
    They tell you who asked before you
    They'll trade it for something else
    They point you to a place worth looking
    They offer you shelter, food or rest
    They let you see something they shouldn't
    They'll pass on a message for you
    They tell you what the last person did
    They wish they could, and hint who is stopping them
    They'll owe you if you let the matter rest
    They give you a head start`,
});

const PLAIN = 'Comes with Tabletop Kit. Edit it as you like.';

// The ids are fixed so the NPC cards and the scene log still find a
// table after you rename or move it. Never change or reuse one.
export const GENERAL_TABLES = [
  { id: 'general-npc-says', name: 'What an NPC Says', notes: `The gist of what they say; you decide the words. ${PLAIN}`, columns: NPC_SAYS },
  { id: 'general-opener', name: 'Scene Opener', notes: `Where you are, and what's already going wrong. ${PLAIN}`,
    entries: [{ min: 1, max: 1, text: '[[Scene Place]]. [[Scene Trouble]].' }] },
  { id: 'general-place', name: 'Scene Place', notes: `Used by Scene Opener. ${PLAIN}`, entries: SCENE_PLACES },
  { id: 'general-trouble', name: 'Scene Trouble', notes: `Used by Scene Opener. ${PLAIN}`, entries: SCENE_TROUBLES },
  { id: 'general-complications', name: 'Complications', notes: `For "yes, but" and "no, but" results and failed rolls. ${PLAIN}`, columns: COMPLICATIONS },
].map((t) => ({ folder: 'General', die: 'auto', campaign: null, ...t, entries: t.entries || t.columns[0].entries }));
