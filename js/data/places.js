// =============================================================
// data/places.js — rumors to roll for a place
// -------------------------------------------------------------
// Written from scratch for Tabletop Kit, for any game or setting.
// Copied into Tables → General once (see general.js), and from then on
// the copy is yours to edit.
// =============================================================

const rows = (text) => text.trim().split('\n').map((l, i) => ({ min: i + 1, max: i + 1, text: l.trim() }));

const RUMORS = rows(`
  Lights have been seen where nobody lives
  Someone is buying up every empty house
  The well water has started to taste of metal
  A stranger has been asking for someone by an old name
  The last person in charge didn't leave, they were made to
  There is a way in that isn't on any map
  Animals won't go near it anymore
  Someone who was buried here has been seen walking about
  A debt from long ago is about to be collected
  Whoever sleeps there wakes up with the same dream
  Two families pretend to be enemies, and nobody knows why
  Something valuable was hidden here before the trouble started
  The one who keeps the keys has lost one, and won't say which
  It gets quiet at the same hour every night
  A letter arrived for someone who died years ago
  The new arrivals aren't who they say they are
  People pay to have their names left out of the records
  There used to be another door
  A child found something and was told to put it back
  The guards take a longer way around that corner
  Somebody is leaving food out, and something is eating it
  The oldest person here has never been seen to eat
  A travelling trader never came back for their goods
  The bell rang once, and nobody was up there
  They changed the name of this place to hide what happened
  Every few years someone goes missing on the same day
  The healer turns certain people away without a reason
  A tunnel runs from here to somewhere it shouldn't
  Someone is paying for silence, and paying well
  The statue used to face the other way
  What everyone blames on the weather isn't the weather
  The person you should talk to left in a hurry last night
  Something was dragged out of the water and covered up
  A song from here has a verse that people refuse to sing
  Whoever breaks the lock gets their money back, no questions asked
  There is a meeting tonight that nobody will admit to`);

// The id is fixed so a place card still finds the table after you rename or move it.
export const PLACE_TABLES = [
  { id: 'place-rumors', name: 'Rumors', notes: 'For place cards: what people say about somewhere. You decide if it is true. Comes with Tabletop Kit. Edit it as you like.', entries: RUMORS },
].map((t) => ({ folder: 'General', die: 'auto', campaign: null, ...t }));
