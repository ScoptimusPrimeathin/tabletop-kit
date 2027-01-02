# Tabletop Kit — design document

Offline solo-TTRPG toolkit, built as a PWA for iPhone/iPad. Personal use only.
Update this file with every change so the project can be picked up by anyone (or any AI).

**Version:** 0.8.87 (Gems in their cases)

## Goals
- Works fully offline once installed (vacation use).
- One generic engine; specific games are added as **packs** (data), not code, wherever possible.
- The app is the journal: play, write, look back and edit in the log. (Since v0.8.23. Obsidian is optional and off by default.)
- Vanilla HTML/CSS/JS, no build step, heavily commented code.

## Running it
- Any static web server works. Service workers (offline mode) need **HTTPS or localhost**.
- Easiest real install: push the folder to a GitHub repo → Settings → Pages → deploy from branch.
  Open the `https://…github.io/…` URL in Safari → Share → Add to Home Screen. Then turn on airplane mode to test.
- Updating: change files, **bump `VERSION` in `sw.js`**, push. Open the app online once to pick up the update.

## File map
| File | Role |
|---|---|
| `index.html` | App shell: header, nav, main area, iPad side log |
| `css/app.css` | Theme variables (dark/light) and phone/iPad layouts (breakpoint 900px) |
| `sw.js` | Precaches every file for offline use. Add new files to `FILES`! |
| `js/app.js` | Start-up, tab routing, event delegation (`data-act`, `data-draft`, `data-setting`, `data-enter`) |
| `js/state.js` | Single state object, debounced IndexedDB saves, backup export/import |
| `js/store.js` | Minimal IndexedDB key→value wrapper |
| `js/rng.js` | All randomness (crypto RNG, Fisher–Yates shuffle) |
| `js/dice.js` | Dice notation: `NdM`, `+/-`, `kh/kl`, `d%`, `dF` |
| `js/decks.js` | Stateful decks (draw/discard piles). Playing cards (± jokers), tarot (± reversals) |
| `js/tables.js` | Table parse (book paste formats), roll, `[[nested]]` + `{dice}`, packs |
| `js/general.js` | The app's own General tables: installs them once, rolls them for NPC cards, conversations and scenes |
| `js/data/general.js` | Those tables' text, original to this app |
| `js/themes.js`, `css/themes.css` | Color themes: the list, and the colors |
| `js/npcs.js` | NPC hub: cards, shared −2..+2 Attitude, UNE relationship mapping, Mythic Characters link (`item.npcId`) |
| `js/letstalk.js` | Let's Talk dialogue engine (greetings, tone deck, reactions, mood effects, wildcard, Err…hmm, hardcore, lying, persuading) |
| `js/data/letstalk.js` | Let's Talk rules data, used under the author's non-commercial permission (credited), descriptions in our own words |
| `js/keepingcontact.js` | Keeping Contact rules on any holder with `.attitude` + `.kc` (cards, pairs, factions) |
| `js/data/keepingcontact.js` | KC level names per relationship type + paraphrased first-impression/backstory prompts (author's non-commercial permission) |
| `js/obsidian.js` | Vault settings per campaign, obsidian:// links (append / replace / daily), app-owned note builders (NPC, faction, Campaign Overview), changed-since-sent, tiny ZIP writer |
| `js/views/send.js` | "Send to note" picker: campaign log, daily note, pinned, recent, typed path |
| `js/apothecaria.js` | Apothecaria library: reagent + ailment parsers (user-pasted pages), add/replace by source, potency, `curesFor`, `forageValue`, `bestLocale` |
| `js/views/apothecaria.js` | Apothecaria tab (Settings → Games): library, ★ fixing, Cure finder, paste sheet |
| `js/games.js` | Game module list + `gameOn(id)`; Settings shows a toggle per module, its tab shows only when on |
| `js/apoplay.js` | Apothecaria game engine per campaign (`state.apoPlay`): reputation/tier, silver, calendar, tools, stock, patient draw, foraging (events, points, timer), brew check, pay, Witch clues, shop |
| `js/views/apoplay.js` | Apothecaria Play and Setup screens (`data-change` fields → `onPlayChange`) |
| `js/swordworld.js` | Sword World 2.5 rules: 2d checks, damage with critical chains, Power rows (user-supplied), characters |
| `js/views/swordworld.js` | Characters tab (its frame, and Rolls) and Sword World tab (Quests, Library, Monsters) |
| `js/swchecks.js`, `js/views/swchecks.js` | Every skill check by name, who can do it and with what; the Checks card and the list of all checks |
| `js/views/swdata.js` | Data from your books: importing the private file and typing Power rows (Settings → Sword World) |
| `js/swplay.js` | Characters in play: HP/MP, rest, Death Checks, session rewards, rank, soulscars, selling |
| `js/views/swpc.js` | The ⋯ menu of a character: rename, copy, archive, delete |
| `js/views/swplay.js` | HP/MP on top of the Characters tab and their number pad, rest and end-of-session sheets, growth and rewards card |
| `js/views/swrolls.js` | Roll helpers and result card shared by the Rolls screen and the character sheet |
| `js/swlibrary.js` | Library data and search: classes, races, spells, techniques, songs, evocations, stunts, feats, items |
| `js/views/swlibrary.js` | Library screens: class and race pages, searchable lists, casting a spell |
| `js/swstory.js` | Story creation rules: rolling a life, level 4 start, gear sets, names, personality, Sword's Grace |
| `js/views/swstory.js` | Story creation page, the choosers, name ideas, Sword's Grace card |
| `js/swextras.js` | Optional rules: work skills, work between sessions, daily events, treasure drops; townsfolk and connections; a Rider's mounts |
| `js/views/swextras.js` | Work skill, connection and mount cards on the sheet, between-adventures sheets, townsfolk pages, treasure drops card |
| `js/swquest.js` | Scenarios without a GM: steps, events, checks, enemy tables, rewards |
| `js/views/swquest.js` | Quests screen: choosing a request, playing it step by step |
| `js/swshallow.js` | The random Shallow Abyss: map, events, battles, time and rewards |
| `js/views/swshallow.js` | Its screens, inside the Quests tab |
| `js/swtraps.js` | Dungeon traps: Target Numbers for a level, checks, damage, a random trap |
| `js/views/swtraps.js` | The Traps part of the Library |
| `js/swarcane.js` | Bibliomancer: typed-in Arcane Magic, buying, finding and selling spells, slots, critical failure |
| `js/views/swarcane.js` | Arcane Magic card, the window to get a spell, the form to type one in |
| `js/swplan.js` | Planning a character ahead: class levels in order, their XP, feats on the way |
| `js/views/swplan.js` | The plan page, and up to three classes side by side |
| `js/swupgrade.js`, `js/views/swupgrade.js` | Weapon and armor upgrades and personal equipment: rules, prices, the window |
| `js/swgm.js`, `js/views/swgm.js` | Be your own GM: Target Numbers and bonuses in words, time, retries, falls, breaking things |
| `js/swcond.js`, `js/views/swcond.js` | Invisible, blind, deaf, in water and more, as reminders in a fight |
| `js/swarena.js`, `js/views/swarena.js` | The Arena: matches without a GM from tables, ranks, Glory Points and Glory Items |
| `js/swworld.js`, `js/views/swworld.js` | The world in the Library: gods, history, regions, famous people; links to characters, places and NPCs |
| `js/swrhythm.js` | A Bard's Rhythm: three kinds, songs, Finales, pets, special instruments |
| `js/swcards.js`, `js/views/swcards.js` | An Alchemist's Material Cards: card case, buying, crude cards from loot, paying for Evocations |
| `js/swhand.js`, `js/views/swhand.js` | Changing any number of a character by hand: what to store so that it comes out as typed |
| `js/swdisgrace.js`, `js/views/swdisgrace.js` | Disgrace, Dishonor Marks and Infamous Jockey titles: what they cost, how they come and go |
| `js/swmade.js`, `js/views/swmade.js` | Golems with Enhancing Items, undead and familiars: making them, their numbers, bringing them into a fight |
| `js/swabyss.js` | Abyss Enhancement and its curses, Abyss Corruption, Essence Weaving, materials for Abyssal Magic |
| `js/views/swabyss.js` | Essence Weaving and Abyss cards, the enhancement window, choices on a spell |
| `js/swmonsters.js` | Monster library: import, search, Monster Knowledge, typical numbers by level |
| `js/views/swmonsters.js` | Monsters screen: list, monster page, knowledge roll, creator |
| `js/swbuilder.js` | Character builder rules: choices → every number, feats, gear, filling the Rolls screen |
| `js/views/swbuilder.js` | Characters screen: seven-step builder, finished sheet |
| `js/une.js` | UNE procedures only; tables are user-pasted and linked to slots (auto-matched by name) |
| `js/views/npcs.js` | NPCs tab: list → card → talk; UNE setup and conversation options sheets |
| `js/mythic.js` | Mythic 2e procedures only. The book's tables are pasted in by the user |
| `js/log.js` | Session log, sessions, scenes, deleting with Undo, backup reminder, Markdown export, what still needs sending |
| `js/lonelog.js` | Log entries and typed lines → Lonelog notation for scene notes |
| `js/jobs.js`, `js/views/jobs.js` | Job board: notices, jobs played in parts, loose ends that lead to the next job |
| `js/jobsw.js`, `js/views/jobsw.js` | Sword World on the job board: enemies, pay, notices from Raxia Life and the Shallow Abyss |
| `js/data/jobs.js` | What the board rolls from, original to this app |
| `js/places.js`, `js/views/places.js` | Place cards: people, rumors, the scenes played there, and which card a scene belongs to |
| `js/data/places.js` | Rumors to roll, original to this app |
| `js/placemaker.js`, `js/data/placemaker.js` | Places generator: its lines per kind of place, rolling, and the lists. Its pop-up is the one in `js/views/people.js` |
| `js/placesw.js` | Sword World in the places generator: races, temples, townsfolk |
| `js/foes.js`, `js/views/foes.js` | Enemies tab (off by default) for games without a fight screen: what they do, whether they run, Rare and Legendary ones. Holds the general switches |
| `js/tune.js`, `js/views/tune.js` | Fine-tuning: your changes to personalities, traits and numbers, your own ones, and the closed parts in Settings |
| `js/data/foes.js` | Personalities, titles and traits, for that tab and for Sword World |
| `js/voices.js` | Who speaks, what kind of line it is, colors and emojis |
| `js/views/wrapup.js` | 🏁 Wrap up: rewards for each character, backup, next session |
| `js/views/composer.js` | The log's text box: modes, speaker, who's here, quick rolls |
| `js/recall.js`, `js/views/recall.js` | Search, stars, reading view, Story so far, NPC history |
| `js/swfight.js` | Sword World fights: tokens, turns, reach, attacks, spells, reminders, undo, the log lines, the end |
| `js/views/swfight.js` | The fight screen, from setup to loot |
| `js/swfellow.js`, `js/views/swfellow.js` | Fellows (their fights: `js/swfight.js`): the action table on an NPC card, made from a character or typed in; cards of the Guardian Fellows |
| `js/swalong.js`, `js/views/swalong.js` | Fellows outside a fight: asking for help by the die, rest and MP, their share of rewards and passing it on to their character |
| `js/swtactics.js`, `js/views/swtactics.js` | How enemies act: personality, whom they go for, running away, the suggestion on their turn |
| `js/swrare.js`, `js/views/swrare.js` | Rare and Legendary enemies: chances, traits, a borrowed skill, extra rewards |
| `js/swfate.js`, `js/views/swfate.js` | Change Fate: who has it, used today, the button and its preview |
| `js/swfairy.js`, `js/views/swfairy.js` | Fairy Tamer: types of the day, contract patterns, gems, the picker |
| `js/swgems.js` | What holds Fairy Tamer's Gems, putting them in and out, getting the right ones ready |
| `js/swuse.js`, `js/views/swuse.js` | Using items up: what each does, taking it out of the gear and back, Mako Stones paying for spells |
| `js/swdeclare.js` | Declared combat feats as numbers: which fit an attack or spell, what they add up to |
| `js/swbag.js`, `js/views/swbag.js`, `js/views/swgear.js` | Party bag and purse, moving things between characters, everything by type; the Gear screen (items and equipment) |
| `js/swloot.js`, `js/views/swloot.js` | Loot from fights: what waits, who took what, into the gear |
| `js/views/swfavs.js` | Favorites of a Sword World character |
| `js/apobooks.js`, `js/views/apobooks.js` | Which Apothecaria expansions a campaign uses: `reagents()` and `ailments()` for everything on offer, the switches |
| `js/swbooks.js` | Which Sword World books a campaign uses: the list, the switches, `shown()` for everything on offer |
| `js/views/swbooks.js` | Those switches: the Settings card, the New campaign form, the pop-up, the line under a filtered list |
| `js/swline.js` | Daemon's Line: the half-day clock, places, Lords, events, camping, food, light, Fatigue, undo |
| `js/views/swline.js` | Its Travel screen under Quests, and the Fatigue line on the HP card |
| `js/swcity.js` | Daemon's Line: cities (inn, information, temple, trains), quests, ★ and growing, debts, relics |
| `js/swprologue.js` | Daemon's Line: the Prologue step by step, and the objective |
| `js/views/swprologue.js` | Its screen, and the objective on the Quests and ★ card |
| `js/views/swcity.js` | The city part of the Travel screen, the Quests and ★ card, their pop-ups |
| `js/swswarm.js`, `js/views/swswarm.js` | Daemon's Line in fights: Combat Events, the Escape Check, Guardian Fellows |
| `js/search.js`, `js/views/search.js` | 🔍 in the top bar: the list of everything that can be found, what stays hidden, going there |
| `js/people.js`, `js/views/people.js` | Character generator; its lists are in `js/data/people.js` |
| `js/views/looks.js` | Draws a log line; pop-ups for colors, emojis and choosing people |
| `js/views/scenes.js` | Scene pop-ups: start, edit/end/send, edit a note, Lonelog symbol reminder |
| `js/ui.js` | Helpers: escaping, toast, clipboard, file save/open, sheets |
| `js/data/tarot.js` | 78 cards, original plain-English meanings, spreads, reading guide |
| `js/data/examples.js` | Starter pack installed on first launch |
| `js/views/*.js` | One per screen: `render()` returns HTML, `actions` handles taps |

## Campaigns: the scope rule
Every piece of data is either **global** or **per-campaign**. A new feature MUST say which one it is, and put it in the right place.

| Scope | What | Stored under |
|---|---|---|
| Global | settings, Mythic setup (rules, odds data, table choices), UNE setup (slot → table), campaign list, Apothecaria library (reagents, ailments), Sword World Power rows, monsters and character builder data | `settings`, `mythic`, `une`, `campaigns`, `apo`, `sw` |
| Global by default | tables (`campaign: null`). A table with `campaign: id` belongs to that campaign only | `tables` |
| Per-campaign | Apothecaria game (`apoPlay`), Sword World characters with their sheets, weapons, checks and failures, and identified monsters (`swPlay`), log, decks, trackers (counters and lists, including Mythic Threads and Characters), dice favourites, Mythic play state (chaos, scene, tracks, keyed scenes), NPC cards, social options (Let's Talk + KC), the dialogue in progress, NPC↔NPC pairs and faction ties (`relations`), factions, the job board (`jobs`), place cards (`places`) | `c:<campaignId>` |
| Per-campaign overrides | Mythic method, chaos variant (`campaign.overrides`, '' = use global) | in `campaigns` |
| Per-campaign books | Sword World books switched on (`campaign.books`, missing = a campaign from before v0.8.33), Apothecaria expansions (`campaign.apoBooks`, missing = before v0.8.49, all on) | in `campaigns` |
| Per-campaign travel | Daemon's Line: day, place, Lords, supplies, quests, ★, debts, relics (`swPlay.line`), Fatigue on each character (`tired`, `awake`) | in `c:<id>` |
| Per-campaign fairies | Sword World: a Fairy Tamer's types of the day (`build.fairy` on the character) | in `c:<id>` |
| Per-campaign party bag | Sword World: shared things and purse, and its switch (`swPlay.bag`) | in `c:<id>` |
| Per-campaign enemies, any game | The general switches, the chances for Rare and Legendary, the enemies on the Enemies tab (`foes`) | in `c:<id>` |
| Fine-tuning | Changed numbers: `foes.tune`, `jobs.tune`. Personalities and traits you made are global: `settings.ownMoods`, `settings.ownTraits` | in `c:<id>` |
| Per-campaign Fellows | Sword World: the switch (`swPlay.fellows`), the sheet on an NPC card (`npc.fellow`), which Guardian Fellow a card is (`npc.guard`, `swPlay.guardCards`) | in `c:<id>` |
| Per-campaign enemies | Sword World: whether enemies act by personality (`swPlay.tactics`), and in the fight what each one is like. A personality fixed for a monster is global (`settings.swMoods`). Whether Rare and Legendary enemies appear (`swPlay.rare`) | in `c:<id>` |
| Per-campaign vault | `campaign.vault` = { name, npcFolder, factionFolder, logMode, logNote, overviewNote, pinned, recent } | in `campaigns` |

In memory, `state.log/decks/trackers/dice` always hold the current campaign; `state.mythic` is global setup and current play
merged together. `state.save()` splits it again. `visibleTables()` = global tables + the current campaign's own tables.
Switching campaign: flush, load `c:<id>`, swap. Campaign files (`tabletop-kit-campaign`) export one campaign and its own tables;
importing always creates a new campaign. Backups are version 2 (all campaigns); v1 backups migrate like a first run.

## Data model (IndexedDB keys)
- `settings`: theme, tarotReversals, jokers, obsidianVault/Target/File, exportStyle, games (`{apothecaria: true}`)
- `log`: `[{id, ts, kind, title, body, sent}]`. `kind: 'session'` and `'scene'` are dividers
- `decks`: `{deckId: {draw: [ids], discard: [{id, rev}], built}}`
- `tables`: `[{id, name, folder, die, entries: [{min, max, text}], notes}]`. `die: 'card'` = card-keyed (A=1…10, J=11, Q=12, K=13, Joker=14), rolled by drawing from the `standard` deck
- `apo`: `{reagents: [{id, source, name, pot, type, locales: [{name, value}], seasons: {Season: ±n}, poison, sweet,
  parts: [{part, methods, tags, causes}], desc}], ailments: [{id, source, tier, rank, name, tags: [{tag, pot}], timer, desc, consequence}]}`.
  `pot: null` = ★ potency didn't survive the paste; set in the app. Re-pasting replaces by source+name / source+tier+rank and keeps hand-set potency
- `trackers`: `{counters: [{id, name, value, max}], lists: [{id, name, items: [{id, text}]}]}`
- `mythic`: `{chaos, scene, method: 'check'|'chart', variant: 'standard'|'mid'|'low'|'none',
  checkMods: {variant: {odds: {label: n}, chaos: {1..9: n}}}, charts: {variant: {odds, cells}},
  focusTable, actionTables: [id, id], descriptionTables: [id, id], elementsFolder, sceneAdjustTable,
  discoveryTable, defaultMeaning, tracks: [{id, thread, length, points, flash: [], pendingFlashpoint, done}], activeTrack,
  keyed: [{id, name, trigger, event, count, target, auto}], noDiscovery}`. `migrate()` converts v0.1 saves.
- `dice`: `{favorites: []}`

Pack file: `{format: 'tabletop-kit-pack', version: 1, name, tables: [...]}`. Importing replaces tables with the same folder and name.
Backup file: `{format: 'tabletop-kit-backup', version: 1, data: {...all keys}}`.

## Features (v0.1)
- **Dice:** quick dice, expression builder, favourites, breakdown with dropped dice struck through.
- **Cards:** persistent playing-card deck (draw 1–3, put last back, shuffle all back, jokers toggle).
  Tarot with spreads (single, past/present/future, situation/obstacle/advice, NPC, scene, relationship, quest hook),
  reversals toggle, meanings and comparison, suit and number context, a "how to read" guide, and a browser for all 78 cards.
- **Tables:** folders = packs, search, roll/reroll, editor with paste-in parsing (`01-05`, `96-00`, wrapped lines, plain lists),
  gap/overlap warnings, test roll, pack import/export.
- **Mythic (2e, v0.2):** sub-tabs Play / Lists / Thread / Keyed.
  - Fate Check (2d10 + odds + chaos modifiers; ≥11 Yes, 18–20 Exc Yes, 2–4 Exc No) is the default; Fate Chart (d100) optional.
    Custom % always available. Random events on doubles ≤ CF with both methods.
  - Chaos variants (standard/mid/low/none), each with its own pasted modifiers/chart.
  - Question types: normal, NPC action (shows how to read the answer), Discovery (needs a track; odds floor 50/50;
    Yes → discovery table ×1, Exc Yes ×2, Exc No → no more discovery this scene; "+N" in a result is added to the track).
  - Scene test: d10 ≤ CF → odd Altered (+ Scene Adjustment; a "2 adjustments" result rolls two more), even Interrupt (+ event).
  - Random events: Focus table; when the focus mentions an existing thread or NPC, roll the list (2e: 5 sections × 5 lines,
    section die d4/d6/d8/d10 by active sections, d10 for the line, empty line = Choose). Empty list → Current Context.
  - Meaning: Actions (2 tables), Descriptions (2 tables), any table in the Elements folder (rolled twice).
  - Thread Progress Track 10/15/20, Progress/Flashpoint +2, phases of 5; a phase crossed without a Flashpoint triggers one
    (now, or at the next scene test in bookkeeping mode); Conclusion at the end.
  - Keyed Scenes: user rules with counter/target, optional auto-count per scene, due banner.
- **Sub-folders (v0.2.1):** folder names use `/` (e.g. `Mythic/Elements`). Tree view with collapsible parents, ✎ rename/move a folder
  and everything in it, ⇪ export includes sub-folders, `[[Elements/Smells]]` or `[[Mythic/Elements/Smells]]` references,
  and the Mythic Elements folder includes its sub-folders.
- **Paste fixes (v0.2.1):** a range alone on a line is joined to the text on the next line; `# A | B | C` headings split
  side-by-side tables wherever the numbering restarts on a line.
- **Whole-page paste (v0.2.2):** ALL-CAPS lines count as headings (title-cased); consecutive headings = side-by-side tables;
  items are dealt out in reading order, moving to the next table whenever the number doesn't go up. The number of side-by-side
  tables is inferred from the numbering, so a page title above the headings is dropped. Page numbers (bare numbers > 100) are
  ignored, and `100:Word` without a space parses.
- **Robust columns (v0.2.3):** each numbered item goes to the left-most side-by-side table that lacks that number, so one bad
  column can't shift the others. A run of 3+ number-less lines (a column whose numbers didn't copy) fills the gaps of the table
  missing that many entries, in order; bare `51:` lines are joined to the text on the next line.
- **Per-thread tracks (v0.2.4):** each thread can have its own Thread Progress Track; progress is kept when you switch.
  The Thread tab picks threads from the Threads list (or "Other…"), shows all tracks as chips, and the highlighted one is used
  by Discovery Checks. A Flashpoint queued on any track fires at the next scene test. v0.2.3 saves migrate automatically.
- **Track tidy-up (v0.2.5):** tracks can be minimized (`paused`, progress kept) and live under a collapsed "Minimized" group;
  concluded tracks move to a collapsed "Concluded" group automatically (never deleted unless you tap Delete). A concluded track
  offers "Remove this thread from the Threads list". Threads on Lists show a small progress bar (⏸ minimized, ✓ concluded) that
  opens their track.
- **Campaigns (v0.3.0):** top-bar campaign menu to switch, create (optionally copying lists, counters, dice favourites and
  that campaign's own tables), rename, set game/notes, override Mythic rules or the Obsidian note, export, import, archive and delete.
  Existing data became "Campaign 1". Tables can be "All campaigns" or "Only this campaign" (editor and bulk paste).
  Folder / pack is now a dropdown of existing folders plus "＋ New folder…".
- **NPC hub (v0.4.0):** NPCs tab with one card per NPC (per campaign): name, role, Attitude (−2..+2), UNE profile, relationship
  override, personality mood, romance and cooldown flags, notes, archive. Features read and update cards: Mythic Characters list
  items link to cards (adding a character creates a card; renaming a card renames its list items; random events and list
  rolls offer "Open card"). Let's Talk uses the card's Attitude/mood/romance and the aftermath adjusts Attitude. UNE fills the
  profile, and rolls conversation mood (relationship) and discussion (demeanor → bearing + focus).
- **Obsidian (v0.6.0):** one vault per campaign, folders at the vault root (defaults `NPC`, `The World/Factions`,
  `Sessions/Session Log`, `Campaign Overview`). App → vault only (iOS can't let the app read the vault); every send opens
  Obsidian. NPC/faction/overview notes are app-owned and replaced on send (Properties + sections, with a callout saying so);
  you write story in your own notes and link `[[Name]]`. Cards track `updatedAt` vs `sentAt` and show • when the note is out
  of date. Log entries/sessions can go to any note (picker with pinned + recent paths). "All notes as .zip" exports every
  app-owned note plus the log for unzipping into the vault (Files app).
- **Random names (v0.5.1):** 🎲 next to an NPC's name opens 6 suggestions. Source per campaign (`social.names`): built-in
  original syllable sets (Fantasy, Rustic, Harsh, Lyrical, Sci-fi), one of your tables rolled once (full names), or a table
  rolled 2–3 times and joined (name fragments, e.g. a syllable table). Code: `js/names.js`.
- **Keeping Contact (v0.5.0):** on every card: AR bar with limits (−4/+6; Bond or finished quest −5/+5; both −6/+4),
  Stressed/Pleased, approve (little / a lot / great favour / once-in-a-lifetime) and disapprove (little / angered / great harm /
  betrayal → foe), romance makes AR changes one bigger, hurt-feelings cooldown, Update relationships (volatility 1–3/4/5),
  Create/Break Bond (max 5 Bonds incl. factions; +quest stages; 7–9 → +2 next time), Start/End romance (+1 to Attitude rolls in
  romance), Ask for something (debt, intimidation, social skill), personal quest (3 stages, neglect, failure), courage rerolls,
  first impression (1d6 hunch). Relations tab: NPC↔NPC pairs (moment of intimacy, polite conversation, heated argument, next-roll
  modifiers, crushes, deal two at random, backstory). Factions tab: Reputation/Status/Leadership, join (Bond) → member (Status
  ≤0), leader, leaving (treason), hunted, rebellion, faction quest, ties between factions (Entente cordiale, For the mutual
  benefit, Butting heads), choosing sides (helping one annoys factions at Ties −2). Let's Talk aftermath uses approve/disapprove,
  romance stage drives the Romantic tone, and the KC "porting" rule replaces the ends-of-scale rule (extra d10s keep high/low).
- **Let's Talk rules implemented:** topic d10, mood (2d10 grid, by attitude, personality, or chosen), deck of 9 base tones
  (+Flirting if Unfriendly or better and not on cooldown, +Romantic for romances, +Wildcard copy of the PC's tone), draw 3 per
  exchange, unusable tones greyed out, reaction roll d10 vs attitude, tone→reaction table, max 3 exchanges, Furious ends it,
  Advanced Mood effects (modifiers, restrict, reshuffle, shift, until/after/exchange windows, Negotiator, Pragmatic, Tired),
  Wildcard+tone forces the tone and you choose the reaction, ±beyond the scale → choose / automatic Negative, Err…hmm,
  Hardcore (keep first 3, swap one when stuck), lying, persuading (Yes / Yes but / No but / No).
- **Bulk paste (Tables):** many tables at once under `# Name` headings; splits multi-column `N: word` lines; previews gaps.
- **Track:** counters (with max) and lists with random pick.
- **Log:** sessions, scenes, notes, per-entry copy/send/delete, copy session as Markdown,
  send unsent entries to Obsidian (daily note or a set file; callout or bullet style).
- **Settings:** Obsidian, theme, backup export/restore, persistent-storage request.

## v0.7.1 — Apothecaria groundwork
- **Card-keyed tables:** Die → "Playing card". Labels `A`, `2`–`10`, `J`, `Q`, `K`, `Joker`, words (`Queen`), ranges (`J-K`, `Queen/King`).
  Handles PDF copies where the label sits mid-entry (blank-line blocks) and stacked bare `J`/`Q`/`K` labels. "A + lowercase word" is text, not
  the Ace. Bulk paste auto-detects card tables. Drawing uses the shared playing-card deck (cards stay out until reshuffled); a Joker with no
  Joker entry says so.
- **Apothecaria library:** paste reagent or ailment pages (kind auto-detected). Reagent header `Name ★ - TYPE - Locale (n) - …` (dashes need
  spaces), season lines, `Add(s) N point(s) of POISON|SWEET`, part lines `X can be CRUSHED then BOILED for [A] and [B]` (nameless
  `Can be added RAW…`, wrapped tag lines, `but CAUSES [X]` = side effect). Ailment header `1) Name - [TAG ★★] - Timer: 6`, tier from a
  "Novice Ailments" heading, `Consequence:` (wrapped). Potency accepts ★, *, or a digit. Locale spellings unified ignoring a final "s".
- **Tab** (v0.7.2: switched on in Settings → Games, global; the campaign Game field is just a label). Ailments by tier, Reagents (search name/tag/locale/type, season-adjusted
  values), Needs-★ filter with tap-to-set stars, Cure finder (by ailment or tags; reagent potency ≥ tag potency; unknown potency still listed).
- **Rule notes from the book (for 0.7.2+):** potion pays 20/30/40/50 by tier, Poison −4 / Sweet +4 each (cancel), 5 Poison = no pay +
  Consequence + −1 Rep; one part per reagent; foraging: event, card ≥ value finds it, else +1 point (+2 Sickle), events don't repeat per
  ailment, changing locale −1 Timer and new track; starting locales Forest/Mountain/Loch/Dungeon (first travel free); Village −1 Timer;
  downtime = 6-segment timer; 13 weeks per season then a festival; Joker or a Joker-less season = Witch clue (First Steps → About the Witch
  → The Plot Thickens → The Finale); suits ♥ villager ♦ adventurer ♣ monster ♠ repeat patient; Rep starts 5, tiers 0–10/11–21/22–32/33+.

## v0.7.2 — paste fixes from real iPad copies
- **How the book's ★ copies (tested):** ★ → nothing; ★★ AND ★★★ → a line break (so a break = "2 or 3", `guess: '2-3'`, shown ★★/★★★?, treated as 3 by the Cure finder so no cure is hidden). Parsers glue broken lines back (a header whose
  `- TYPE - Locale (n)` part landed on the next line; an unclosed `[TAG` continued on the next line) and insert a marker there,
  read as ★★. No mark → ★. Both are stored as guesses (`potGuess` / `tag.guess`), shown as amber `★?`, listed by "Needs ★",
  and confirmed by tapping a star value. Re-pasting never overwrites a confirmed value with a guess. Typed ★/*/digits are trusted.
- Book typos `[TAG}` / `{TAG]` read as `[TAG]`. An unclosed `[` is only continued when the next line starts with a symbol (e.g. `]`) or it's an ailment header; a name is only joined to a following `- TYPE -` line if it's short, has no `[` and isn't a part line.
- Ailment text run onto the header line after `Timer: n` becomes the description. Unicode line separators count as line breaks.
- Lines that look like reagent headers but can't be read are listed in the paste preview.
- Game modules toggles in Settings (`games.js`) replace the campaign-Game check. Existing Apothecaria data turns the module on.

## Service worker (v0.7.2-3)
- Network first, cache fallback (3 s timeout), cache refreshed on every successful fetch. Updates show up on a plain reload
  whenever the server is reachable; offline still works. Still bump `VERSION` in `sw.js` on every build (even re-builds of the same
  version, e.g. `tk-v0.7.2-3`) so old caches get cleared. Lesson: re-zipping 0.7.2 without a bump left the old cache-first worker
  serving stale files.

## v0.7.3 — Apothecaria play loop + editing
- **Potency is never guessed** (user's choice): only real ★ / * / digits count; otherwise `pot: null` (amber ?★) until set by
  hand. `upgradeLibrary()` (run at start-up) clears 0.7.2 guesses and pulls `Requires a … to collect` out of old descriptions.
- `Requires a Wand to collect` → `reagent.requires` (anywhere in a line; the rest stays description). Foraging warns / blocks.
- **Editor:** ✎ Edit and ＋ Reagent / ＋ Ailment open the entry as text in the book's layout (`reagentToText` / `ailmentToText`),
  re-parsed on save with a live preview. Stock ± on each reagent.
- **Tab modes:** 🧪 Play · 📚 Library · ⚙︎ Setup.
- **Play:** status (Reputation + tier, Silver, Week/Season/Year with ± fixes) → draw patient (tier choice, lower = no Reputation;
  suit → Villager/Adventurer/Monster/Repeat; Joker → clue + redraw) or pick by hand → patient card (timer ring ±, 13-turn rule
  for untimed) → shopping list (per tag: in stock ✓, else the easiest open cures; tap to hunt = travel + target) → forage (first trip
  free, moves −1 Timer + reset points, draw = event once per ailment via forced card roll on the linked table, card ≥ value or points ≥
  value finds it, Sickle +2, Timer −1, Joker = clue) → village (−1 Timer) → brew (stock checkboxes, one part per reagent, best part
  preselected; tags ✓/✗ by potency, Poison/Sweet net, side effects, tool check, pay = tier base − 4 × net, +1 Rep at own tier or
  higher, 5+ net Poison = no pay, −1 Rep; >13 turns untimed = −1 Rep) → week +1. Season change → festival + clue note if no Joker.
- **Setup:** locale → card table links and 4 Witch clue tables (global, in `state.apo`), current Witch stage, tools (buy with silver
  or tick for free; Coracle opens Bog, Broom opens Isles), story locales (unlock toggles).
- Rule notes: reputation pay uses YOUR tier (book: "as your Reputation rises you gain more silver"). No exact-tags bonus (not in book).

## v0.7.4 — Home, downtime, village, festivals
- **Pay** stays as the book has it: 20/30/40/50 by your Reputation tier, −4 per net Poison, +4 per net Sweet (confirmed with user).
- New tab mode **🏡 Home** (per campaign): familiar (name, form — drawn from a linked card table or typed — and skill, drawn or
  chosen), apprentices (Spare Room), tools, upgrades (buy or add free; slots for the reagents they hold, Travel Stone links 2
  locales), special items (toggles; Moonstone has 4 uses).
- **Skills** (familiar + apprentices stack): Forager/Hunter/Magic Eye lower values, Scout +2 Timer, Helpful ±1 on the potion,
  Shrewd +50% on silver gained, Ways = one reagent (value ≤ 7) always available, Independent = once per ailment send them to
  another locale (one card, no events), Prepared = tracks start at 2 points, Transport = free moves, Useful = counts as a chosen
  tool. Cute is narrative (noted).
- **Always available** reagents = upgrade slots + Ways: shown as "home", usable in brews without using stock.
- **Upgrades:** Garden Plot (start with 1), Hive (+1 Sweet, 4 per season, reset at season change), Fish Tank, Paddock, Basement
  Hollow, Glimmerwood Greenhouse, Meltwater Pond, Mini Mountain (slot limits and type/locale/value filters), Treatment Room (Timers
  +3, +10 silver), Spare Room (Rep 30+, adds an apprentice), Spirit Seal (narrative), Travel Stone (free moves between its pair),
  Raven Loft (listed; second-patient flow not automated yet).
- **Items:** Flower Crown (PLANT −2), Crown of Bones (ANIMAL −2), Bata's Oar (2 points a miss in the Loch), Sun Sugar (+3 Sweet),
  Moonstone (Poison → 0, 4 uses), Mimic (village services cost no Timer), Golem / Tourist Map (narrative).
- **Downtime:** 6-step timer; forage, village, spend time with someone (NPC list), apprentices collect one reagent each; End → week +1.
  Trips are shared code: `trip()` = the patient or the downtime.
- **Village** (fold-out under Forage): go (−1 Timer), Copper Fox (10 silver → adventurer, cancels one drawn event), Lunar Tower (card
  → +⌊value/2⌋ points), Bits & Bobs (−1 Timer, 3 cards; buy a reagent whose printed value equals a card for 2 × its highest value),
  Ritual Circle (Athame; once per ailment; −1 Timer; sacrificed values ≥ new reagent's value).
- **Festivals** at each season's end (`FESTIVALS`): Play shows the festival instead of patients until "Festival over". Card games:
  Flower dance (K/Q → Flower Crown), baking contest (blackjack vs 3 face-down cards → Sun Sugar), rowboat race (highest single card
  of 2 each → Bata's Oar), Spooky Soiree (K/Q → Crown of Bones), speech (+100), snowball (5 vs 4 totals), sled (10+ → 20 silver).
  Prompts stay in the user's book. Jokers anywhere → pending clue card at the top of Play.
- **Patients → NPC cards** (👤 button; links `patient.npcId`). **Obsidian:** "↗ Obsidian note" replaces an app-owned `Apothecary`
  note (status, home, familiar, stock, last 20 patients, Witch clues).

## v0.7.5 — expansion support
Read (rules pages, by search and skim): Tinker's Troubles, Bogle's Night (Halloween), Nightfall, Shimmersnow Valley, The Wild Highland,
The Cursed Coast, Dance of Seasons (early access: Spring/Summer), The Modern Witch Catalogue. Most content is tables; the rules
that repeat across them are built as general features, and one-off procedures stay manual (counters + card draws).
- **Parsers:** ailment card ranges (`1 - 4)`, `A & 2)`, `9 – Q)`, `JQK)`) → `rank`/`rankMax`; tags or Timer on the following lines;
  `Timer:` / `4`; `Timer: 1 Season (13 Weeks)` → `timerText` (no countdown); `Extra:` → `extra`; `Requires: A & B` → `needs`
  (specific reagents); tagless "special cure" ailments allowed. Reagents: any CAPS type (MADE, MINERAL, WATER), `MADE?`, missing dash
  after the type, `???` / `Only Found After …` → `where`, value on the next line, `during` seasons and lists ("Spring and Summer",
  "Summer, Harvest, and Winter"; Harvest = Autumn), `Can only be found during …` → `only`, "a [TAG] of your choosing" → `ANY`,
  "Added RAW for …" without "can be", "removes 1 point of Poison", "for 1 point of Sweet", "give it 5 Sweet". Page numbers are now
  dropped after gluing (so `Timer:` / `4` survives).
- **Card tables:** suit labels (`7♥`, `1♦`, `K♣`) and suit-only tables (`♥ Bear…`, only when no rank labels exist; otherwise "♥ - …"
  inside an entry stays text). Rolling prefers the drawn suit's entry, then a suitless one. `rollTable(…, forced, forcedSuit)`.
- **Patients:** "Ailments from" source chips per campaign (`apoPlay.sources`, [] = all); several matches → random. Brew rules: a
  tag listed twice needs separate reagents; ANY covers one missing tag; `needs` must all be in the potion; special cures count as cured
  (user checks). Timer-in-weeks ailments skip the 13-turn rule.
- **Raven Loft:** a second card = far-away patient (`patient.far`, own timer ticking with yours); Brew has "Far away" target; cured in
  time = double silver; left unfinished when the main patient ends = Consequence.
- **Golem:** task per season (Home) resolved at season end: Make builds the chosen upgrade, Search brings one of each of ≤10 reagents,
  Tend doubles next season's Hive boosts.
- **Event variants:** `state.apo.localeVariants[locale] = [{ when, table }]`, when = Night | a season | a named state. Lookup: Night (🌙
  toggle in Forage) → named state chosen in Play → season → default.
- **Quests & counters** (Play, per campaign) + patients-cured count. **Event effects** for the current forage/downtime (`trip.mods`:
  points per miss, value change per type or all). **Your own gear** (Home): name/note + points per miss, value change by type, Timer
  bonus, tags needing 1★ less, free move pair; on/off. **Shops** (Setup links card tables; Home: browse draws 5, prices read from
  "N Silver", buy → owned list).

## v0.8.0 — grid tables + fishing
- **Grid tables** (general): `table.columns = [{ name, entries }]`, written with `## Column` sections (editor and bulk paste; a
  `##` line inside a `#` table is a column, not a new table). `entries` mirrors the first column so old code keeps working.
  `applyText`, `parseColumns`, `columnTable(table, name)` (roll one column), `dieSize` = largest column, `checkTable` only reports
  overlaps (uneven columns are normal). Tables screen: rolling a grid asks for a column (chips), Reroll keeps it, other columns one tap.
  Packs keep columns.
- **Fishing** (The Cursed Coast), per campaign `apoPlay.fishing = { rod, boat, bulb }`, global `state.apo.fishingTable` (grid) and
  `fishingBoat[column]`. Home → Fishing gear (rods: Beginner's +0, Pro up to +2, Legendary up to +4; buy or choose; boat; Capture
  Bulb). Setup → Fishing (pick grid, tick columns needing a boat). Downtime → Fishing card: pick column, optional chum (5 silver,
  +2), Cast (Timer −1, Jokers are clues) → one option per rod bonus 0…max; picking one applies "Gain N Silver" (Shrewd counts),
  "Gain/Lose N Reputation", a reagent with the catch's name → stock, `[[Table]]` in the cell is rolled (e.g. Pirate Chests),
  "End Fishing" stops fishing until the downtime ends.

## v0.8.1 — Sword World 2.5: rolls
Rules from Core Rulebook I (page numbers are in `js/swordworld.js`). No book text or Power numbers are in the repo.
- **Data:** global `state.sw = { powers: { power: [ten values for 2d 3–12] } }`; per campaign `state.swPlay = { active, pcs: [{ id, name, fails,
  weapons: [{ name, power, crit, extra, acc, fencer, magic }], checks: [{ name, sv, kind }] }] }`. `crit: null` = never crits.
- **Checks:** 2d + Standard Value ± modifier. Double 1s = automatic failure (+50 XP), double 6s = automatic success, except Initiative.
  Kinds: `check` (tie succeeds), `contest` (active side must beat the number, used for Accuracy vs Evasion), `initiative`.
- **Damage:** Power row by 2d, rerolls and adds while the roll ≥ Critical Value (never below 8; 13+ never crits; Fencer −1). Extra Damage once.
  First-roll double 1s = no damage and +50 XP; on a reroll the chain just ends. Magical damage ignores Defense. Optional Lethal Strike I.
- **Private data file:** `{ format: 'tabletop-kit-swordworld', version: 1, powers }`, merged on import. Kept out of the repo. Monsters will join it.
- **Assumption:** a bonus or penalty also applies to the "+5" Success Value of double 6s.
- **Next:** encounters and battle (0.8.3), Fellows (0.8.4), session wrap-up (0.8.5).
- **Service worker:** an error page from the site (404, 5xx) now falls back to the saved copy, not only being offline.

## v0.8.2 — Sword World monsters
- **Data:** global `state.sw.monsters` (shape in `js/swmonsters.js`; `null` = blank). Per campaign `swPlay.known[id] = { stats, weak, tried }`,
  `swPlay.gmView`, and `know: { sv, sage }` on each character. No monster data is in the repo.
- **Import:** the private file gains `monsters: [...]` with stable ids. Importing again replaces book monsters, never ones you made or changed.
- **Monster Knowledge:** 2d + Standard Value ≥ Reputation shows the stats for good; ≥ Weakness also shows the Weak Point, only with Sage levels.
  Double 6s succeed at both (Weak Point still needs Sage). The Weak Point lasts until the next session divider in the log.
- **Creator:** new, copy, or edit. The books have no creation rules, so "typical numbers" are medians of one-section book monsters at that level
  (widening by up to 2 levels when there are fewer than 5). They only fill blanks.
- **Attack a section:** copies its Evasion (Fixed Value) and Defense to Rolls. Unique Skills are text only.

## v0.8.3 — scene log
A general tool, not a game module, so it has no Settings toggle. Without an open scene the Log works as before.
- **Data (per campaign):** scenes are entries in `state.log`: `{ kind: 'scene', n, place, goal, next, diary, open, sent, nextSent, diarySent }`.
  `addLog` stamps `scene: id` on every entry made while one is open. `skip: true` = left out of the note. Older scene entries have no `n`
  and stay plain dividers, so nothing is migrated.
- **Flow:** ＋ Scene (place, goal; offers the last scene's Next as the goal) → play, one bullet per line you add → End scene (Next, optional diary)
  → send picker. A new scene or session ends the open one. An ended scene can be picked up again.
- **Numbering** is Mythic's `scene` counter. `nextScene()` advances it without a test; a scene test (Mythic screen or the ＋ Scene sheet) opens the scene.
- **Note (0.8.3, format replaced in 0.8.4):** heading, *goal*, lines, **Next:**, `> diary`. A roll is its title only. `addLog(kind, title, body, story)`: `story` = body
  lines worth keeping as sub-bullets (events, adjustments, motivations). Leave it out and NPC/Apothecaria entries keep their whole body, others none.
  **New features should pass `story` when the body holds more than dice math.**
- **Nothing is sent twice:** only unsent parts go, under "(continued)" when the heading was sent before. "Send again" sends the whole scene.
  "Session to…" and Copy always use the whole session.
- **Lonelog reminder** (link under the note box): notation by Roberto Bisceglie, CC BY-SA 4.0, described in our own words. Scene notes
  use it since 0.8.4.

## v0.8.4 — scenes in Lonelog format
- Follows the [Lonelog document](https://lonelog.org/docs/en/lonelog.html): `### S2 *Old mill, night*`, notation in ` ```lonelog ` blocks, narration as
  ordinary text between them. Goal, **Next:** and the diary quote stay as ordinary Markdown. Log entries outside a scene keep the callout/plain style.
- `js/lonelog.js` works from each entry's `kind` and `title`, so existing scenes convert and no saved data changes. Table entries now also store `die`.
  A new `addLog` title format needs a matching rule in `headline()`; unknown kinds become `(note: …)`.
- Fate question → `? …` / `-> Yes`; dice → `d: 2d6=7`; tables → `tbl: Loot d100=42 -> …`; cards → `tbl: draw=7h`; NPC and Apothecaria results → `=>`;
  bookkeeping → `(note: …)`; kept story lines are indented as `Label -> value`.
- Typed lines: a leading symbol makes it notation, `Marta: "…"` becomes `N (Marta): "…"`, `Me: "…"` becomes `PC: "…"`, the rest is narration.

## v0.8.5 — general random tables
General tools, not a game module, so no Settings toggle. All text is original (`js/data/general.js`).
- **Tables (global):** What an NPC Says (grid: Warm, Curious, Guarded, Hostile, Troubled), Scene Opener (= Scene Place + Scene Trouble), Complications
  (grid: Yes, but / No, but / Failed roll / NPC: yes, but / NPC: no, but). Copied into Tables → General once (`settings.generalTables`), then the
  user's to edit. Deleted ones stay deleted until "Put back the app's General tables".
- **Fixed ids** (`general-…`) are how features find them, so renaming or moving is safe. Deleted → the original in the code is rolled. Renamed
  columns fall back to the first column.
- **NPC card:** 🗣 What do they say? Column from Attitude (+1/+2 Warm, 0 Curious, −1 Guarded, −2 Hostile), chips for the others.
- **Let's Talk:** same button under each reaction, column from the reaction (`moodForReaction`). Kept on the exchange as `h.says` (per campaign). A
  "but…" answer when asking for something offers 🎲 But what? These only describe results; the Let's Talk rules are unchanged.
- **Scene log:** ＋ Scene → 🎲 Suggest an opening (fills an empty Where, trouble becomes the first line); 🎲 Complication under the note box.
- Rolls are ordinary `table` log entries (per campaign) via `addTableRoll`; rerolling replaces the entry unless it was already sent.

## v0.8.6 — Sword World character builder
A third part of the Sword World tab (📜 Characters), under the existing Settings toggle. Rules in `js/swbuilder.js`, screens in `js/views/swbuilder.js`.
- **Data (global):** `state.sw.builder` = races, backgrounds, classes, XP table, languages, feats, gear, high-level table. It comes only from the private
  file (`builder` key) and replaces the older copy on each import. The repo holds no book data, and its tests stay out too.
- **Characters (per campaign):** `pc.build` in `state.swPlay` holds only the *choices* (see `newBuild()`). `derive(build)` works out every number, so
  corrected data corrects old characters. Characters without `build` work as before.
- **Effects:** entries carry `fx` (`{ stat, n, group, cat, pick, … }`, explained at the top of `swbuilder.js`). Things that only count sometimes
  (declared feats, songs, spells) are shown as text and not counted.
- **Hand changes:** tap a number → "Change by hand" (`build.adj`). "Let me break the rules" (`build.free`) turns blocks into warnings.
- **Rolls:** a finished sheet fills Rolls. Those entries have `from: 'sheet'` and fixed ids; `edited` ones keep your numbers, deleted ones are listed in
  `build.hidden`. "Refill Rolls" resets both. Entries typed by hand are never touched. Guns have `power: null`; the app asks for the bullet's Power.
- **Obsidian:** one-way, app-owned note `Characters/<name> (app sheet)`; folder set per campaign (`vault.characterFolder`). Also in the zip export.
- **Rules assumed:** with Fencer as the only fighting class, half Strength (rounded up) counts for Minimum Strength; with Fighter or Grappler levels too,
  full Strength counts for that class. Feats with a higher version upgrade themselves at the next learning slot. High-level money replaces the 1,200G.

## v0.8.7 — Sword World level up and play
Rules in `js/swplay.js`, screens in `js/views/swplay.js`, under the same Settings toggle.
- **Data (per campaign):** new optional fields on `pc.build`. 0.8.6 characters have none of them and open at full HP and MP.
  - `now`: HP and MP *missing* (so a higher maximum raises both), unconscious, dead, sleep and once-a-day recoveries used today.
  - `ledger`: one line per session, reward or payment. XP, money, reputation, shards and growths are summed from it, so removing a line undoes it.
  - `used`: cost of things used up or sold. `floor`: class levels at the last session, which can't be lowered (XP isn't refunded). `scars`: soulscars.
- **Data (global):** the private file gained `ranks`, `soulscars` and race recovery keys (`rests`, `noSleep`, `convert`). Without them those parts stay hidden.
- **Level up** reuses the builder's steps. The new-character level limit ends with the first XP earned.
- **Rolling:** `js/views/swrolls.js` holds what the Rolls screen and the sheet share. Rolls from the sheet use no target number or bonus.
- **Rules assumed:** items sell for half price, rounded down; money, shards and reputation can go below zero through "Gain or pay" (the app only warns).
- **Not automatic:** the −1 for missed food or sleep, hourly Death Checks, and what 5 soulscars does beyond the warning.

## v0.8.8 — Sword World library
A fourth part of the Sword World tab (📚 Library), under the same Settings toggle. Data and search in `js/swlibrary.js`, screens in `js/views/swlibrary.js`.
- **Data (global):** `state.sw.library = { entries, notes }` from the private file's `library` key; each import replaces it. Races, classes, feats and
  items come from `state.sw.builder`. Without `library`, those four still show and the screen asks for a new import. Nothing new is saved per campaign:
  casting changes the character's `now.spent`, and picks go into the existing `build.learned` text (one name per line).
- **Search** ignores accents and curly quotes, needs every word, and lists name matches first. `data-live` on an input re-draws while you type.
- **Sheet:** learned techniques, songs, stunts and evocations open their full text when the name matches; each magic class links to its spells.
- **Casting** pays the printed MP cost, then rolls. Costs that vary are asked. Feats and gear that change the cost are not counted.
- **Not included:** mount data, and which god or fairies a character has (every spell of the class is listed; filter by god or element).

## v0.8.9 — Sword World story creation
An optional way through the builder, under the same Settings toggle. Rules in `js/swstory.js`, screens in `js/views/swstory.js`.
- **Data (global):** `state.sw.story`, from the private file's `story` key; each import replaces it. Without it nothing new shows.
- **Data (per campaign):** `build.story` (every choice, as row numbers, so it can be reopened), `build.info.creed/pride/bond`,
  `pc.grace` = `{ spent, armed }`, and the switch `swPlay.grace`. Older characters need no change.
- **Flow:** type, race, life (home, childhood, event, youth, event, coming of age, reason), level 4 extras, gear. `make(story, old)` writes an ordinary
  `build`, so the sheet, level up and export work as before. Making it again replaces the sheet after asking.
- **Tables decide each other:** the childhood's tendency picks the coming of age table, and barred youth classes are rolled again. Changing a type or race clears what no longer fits.
- **Level 4** uses the core higher start for growth, money, reputation and shards. A feat can't be learned twice.
- **Gear sets** are priced from the item list. Going over budget is allowed, as the book does: it shows as money owed.
- **Sword's Grace** is off until turned on. Once per session: +4 before an own check (kept if it fails) or +2 after seeing another character's. `endSession` gives it back.

## v0.8.10 — Sword World items, mounts and optional rules
Everything is under the same Settings toggle. Rules in `js/swextras.js`, screens in `js/views/swextras.js`. All book data is in the private file.
- **Data (global):** `state.sw.extras` = `{ pointBuy, work, days, treasure }` from the private file's `extras` key. Mounts are library entries
  (`kind: 'mount'`, a row per section and level); a gear entry with `mount` points at one. Without this data nothing new shows.
- **Data (per campaign):** `build.work`, `build.buy` (with `build.kept`, the rolled sets to go back to), on a mount in `build.gear`: `rented` and
  `parts` (HP lost and mount gear per section), on treasure: `found`, and `swPlay.treasure` = `{ points, finds }`. Older characters need no change.
- **New item fields** (see the top of `swbuilder.js`): `otherSlot`, `set`, `dock`, `emptyHands`, and `also` on a weapon mode. `tidySlots` runs on
  every change and takes off what lost its place; an item can't make room for itself.
- **Point buy** picks each dice result. The total must be 0 or less, counted apart for base scores that are normally rolled.
- **Work skills:** up to 5 levels each and 10 in all, unless the character may break the rules. The player picks the ability for each check.
- **Daily events** move money only when rolled, as the book says, and the amount can be changed first.
- **Treasure drops:** points buy a roll on a table. A find costs nothing (`paid: 0`) but sells for half its price (`saleValue`).
- **Mounts** use the adventurer level, up to the mount's highest, once the Rider level allows it. Mount gear is added up; stunts are not.
- **Not included:** advanced combat and the extended Fellow table (they wait for battles and Fellows), weapon and armor enhancements.

## v0.8.11 — Sword World work, townsfolk and quests
Under the same Settings toggle. Rules in `js/swextras.js` and `js/swquest.js`, screens in their `js/views/` files. All book data is in the private file.
- **Data (global):** `state.sw.extras` gains `people`, `scenarios`, and in `work`: `more` on each skill (checks, bonuses at 5, 10 and 15), `most`, `income`,
  `craft`, `table9`. Older data files keep working with the old limits, and nothing new shows without the new data.
- **Data (per campaign):** ledger lines with `workXp`, `workUp` + `to`, `job`, or `tie` + `stage`; `swPlay.quest`, the scenario being played; `person` on an NPC card
  made from the book. Older characters need no change.
- **Work XP** is a sum of ledger lines. The first 10 levels are free (5 in one skill); after that a level costs the level you have. Lowering a bought level refunds it,
  so its ledger line can't be removed on its own. A brand-new skill beyond the free levels costs 1 (the book gives no price).
- **Income** uses the level of the chosen work skill. One roll before each session is a reminder, not a block.
- **Connections** cost the difference in Reputation to the next stage. The stage is the newest ledger line for that person, so removing a line undoes it.
- **Quests:** `readable()` decides what may be shown, so the outcome of a choice, the enemies and the climax stay hidden until you get there. Event effects are read, not
  applied; only checks, enemy groups, shards and rewards are worked out. A check without the class is a straight roll plus a fitting work skill.
- **Finishing** opens the normal end-of-session sheet, filled in from the quest.

## v0.8.12 — Sword World Barbarous characters
Under the same Settings toggle. Rules in `js/swforms.js`, screens in `js/views/swforms.js`. All book data is in the private file.
- **Data (global):** `state.sw.builder.barbarous` (values per section and Heritor level, innate weapons, history tables), extra fields on races (`form`, `states`,
  `skills`, `choose`, `sword`, `places`, `cap`…, listed at the top of `js/swforms.js`), and Library entries of kind `infusion` and `unique`.
  Without them nothing new shows, and older app versions accept the newer file.
- **Data (per campaign):** on the sheet: `choice`, `now.form`, `now.on`, `now.parts`, `now.fell`; `sword`, `plus`, `up` and `denuded` on gear. Older characters need no change.
- **Sections:** the Main Section is the character itself (`derive`), so HP, MP and rolls keep working as before. The others are worked out by `sections()` and only store
  damage, MP spent and whether they are out or disabled. They reset at each transformation, except those that were out.
- **Gear when transforming:** what falls off is remembered in `now.fell` and can be put back on in one tap. Armor without Denudation asks first. Whether it is lost is the player's call.
- **Infusions** are lines in `learned.Heritor`; one with a choice ends in `/choice`. Their numbers are applied, the rest is text.
- **Flying** is a switch, because the book's sample sheets leave it out. Time limits (1 hour, 3 hours) are shown as reminders and not enforced.
- **Backgrounds** whose class is in a book that isn't loaded are shown but can't be picked (`missing`).
- **Not included:** the scenarios and setting chapters, life stories for these races, weapon enhancements other than Denudation.

## v0.8.13 — Sword World Battle Dancer, schools and Secrets
Under the same Settings toggle. Rules in `js/swschools.js` and `js/swbuilder.js`, screens in `js/views/swschools.js`. All book data is in the private file.
- **Data (global):** `state.sw.builder.schools`, `secrets` and `schoolNotes`; on a class `light`, `bare` and `bonus`; on a feat `vagrant`, `insteadOf` and `bash`;
  on gear `school`, `secret` and `noOther`. Without them nothing new shows, and older app versions accept the newer file.
- **Data (per campaign):** on the sheet: `schools`, `secrets`, `bonusFeat`, `vagrant`, `instead`; `vagrant` on a chosen feat and `flex` on a shield. Older characters need no change.
- **Reputation** for schools and Secrets is stored as what was paid (`paid`), 0 when the Adventurer Rank's free amount covers the whole price. `money()` adds it up.
- **Vagrant feats** need the switch only while learning. A feat learned with it on remembers that, so joining the Guild later keeps it, and it still improves.
- **The extra feat** is worked out as if the class was there from the start, because the app doesn't store when a class was learned.
- **Secrets** show their rules as text. Their bonuses are not added to the numbers, because they are declared for one action. The spells among them can be cast.
- **Shield Bash** adds an attack for the shield in use.
- **Not included:** converting 2.0 schools, arenas (p. 178-192), action charts for Daemons.

## v0.8.14 — Sword World Geomancer, Tactician and Deep Magic
Under the same Settings toggle. Rules in `js/swfield.js` and `js/swbuilder.js`, screens in `js/views/swfield.js`. All book data is in the private file.
- **Data (global):** `state.sw.builder.combined` (magic from having two classes) and `commandArea`; `learnedChecks` on a class; `geo`, `insignia`, `area` and `edge`
  on gear; Library kinds `aspect`, `stratagem` and `maneuver`. Without them nothing new shows, and older app versions accept the newer file.
- **Data (per campaign):** `build.now.field` on the sheet: Qi, Aspects in effect, Edge and the Stratagem of the last round. "End of combat" and a full recovery clear it. Older characters need no change.
- **Deep Magic** goes up to the lower of the two class levels and takes its power from the higher. Every line in `derive().magic` now has its own `level`, and casting looks there.
- **Qi and Aspects:** the app counts Qi up to the Geograph's limit, allows one Aspect per turn, fills the Qi paid into the summary, and rolls the random target. It doesn't change anyone's HP.
- **Stratagems:** `openRank()` holds the rank rule. A famed insignia is only used up when a rank would otherwise be closed. An unconscious Tactician has 0 Edge.
- **Not included:** golem making, and the book's setting chapters.

## v0.8.15 — Sword World Druid, Daemonologist and Daemons
Under the same Settings toggle. Rules in `js/swdaemon.js` and `js/swbuilder.js`, screens in `js/views/swdaemon.js`. All book data is in the private file.
- **Data (global):** Library kind `daemon` (Action Charts, offerings, costs), `state.sw.builder.gateImp`, `armorPenalty` on a class, `armorFree` on a race state, and `table` / `gain` on spells.
  Without them nothing new shows, and older app versions accept the newer file.
- **Data (per campaign):** `build.now.daemon` (the Daemon that is out), `build.imp` (the Gate Imp), and offerings as own gear items with `custom.offering`. Older characters need no change.
- **One Daemon at a time.** It has no HP to track, because enemies can't harm it. A full recovery leaves it out, since only banishing sends it back.
- **Offerings** bought and found are separate stacks, and found ones are used first. The app takes them and the MP when you summon or banish.
- **Casting in heavy or metal armor** is now counted for every class whose data has `armorPenalty`. Magic Power never goes below 0, and the sheet says why a number is lower.
- **Spells with a 2d table** roll on their own table and add Magic Power, not the Power Table.
- **Not included:** golems and familiars, race changes for playing humanoid monsters, and the natural history chapter.

## v0.8.16 — Sword World Outlaw Profile
Under the same Settings toggle. Rules in `js/swstory.js`, `js/swbuilder.js` and `js/swforms.js`. All book data is in the private file.
- **Data (global):** `state.sw.story2`, a second set of life-story tables beside `state.sw.story`. It is a separate field, so older app versions accept the newer file.
  Importing a file without it removes it, and the app then works as in 0.8.15.
- **Data (per campaign):** the story draft gains `main` and `vagrant`. A character's `choice` now also holds the kind of race. Older characters need no change.
- **Two books of types.** Each type uses the tables of its own book. The newer book also adds races to the older types (`addRaces`), and those races use its tables.
- **Kinds of a race** (`race.kinds`): what `choice` adds to the race. Always read a character's race with `B.raceOf(b)`, not `B.raceById(b.race)`, when its skills or bonuses matter.
- **Race bonuses that grow** are in `fxAt`, by adventurer level. The largest one reached counts.
- **States with the same `only`** can't be on together. Turning one on turns the other off.
- **Vagrant** in the story sets `build.vagrant`, the same switch the builder has. It opens other reasons to leave and, on some rows, a Vagrant feat instead of the usual one.

## v0.8.17 — Sword World Abyss Breaker
Under the same Settings toggle. Rules in `js/swabyss.js`, screens in `js/views/swabyss.js`. All book data is in the private file.
- **Data (global):** `state.sw.builder.abyss` (enhancements, Abyss Skills, two curse tables, corruption), Library kind `weaving`, `enh` on spells, `limited` on a check.
  Without `builder.abyss` nothing new shows, and older app versions accept the newer file.
- **Data (per campaign):** `gear[].abyss`, `gear[].knife`, `build.corrupt`, and `build.now.weave`, `.shallow` and `.enh`. Older characters need no change.
- **Always read an item with `B.itemOf(g)`.** It works enhancements and curses into the name, numbers and notes. Effects on the whole character go through `A.extraFx(b)`.
- **Curses:** plain number changes are counted. The rest are listed on the Abyss card as reminders.
- **Throwing with the mind** makes extra attacks from the gear a Dark Hunter carries. `hpCost` on such a weapon makes the accuracy roll pay HP, on the sheet and on the Rolls screen.
- **Materials** are normal gear items. Found ones are used first, then the cheapest that will do.
- **Not included:** enhancing a Drake's own sword, and the random Shallow Abyss.

## v0.8.18 — Sword World random Shallow Abyss
Under the same Settings toggle, in the Quests tab. Rules in `js/swshallow.js`, screens in `js/views/swshallow.js`. All book data is in the private file.
- **Data (global):** `state.sw.extras.shallow` (three places, nine maps, events, enemy tables). Without it nothing new shows, and older app versions accept the newer file.
- **Data (per campaign):** `swPlay.shallow`, one adventure at a time. Older campaigns need no change.
- **The app is the acting GM.** Show only what the party has reached. Never print the map letters, the die or an enemy ahead of time.
- **Events are data.** An event is a set of small steps (text, a choice, a check, a table, effects). The header of `js/swshallow.js` lists them. `go()` runs steps until one needs the player.
- **Checks** use the sheet: class levels, tools, metal armor, the place and effects that are still going. Damage, HP, MP and money go straight to the sheets.
- **The haul** holds what the party found until someone gets it. A party of one gets it at once.
- **Version number:** written only in `sw.js`. Settings reads it from the name of the installed cache, so the two can't differ.

## v0.8.19 — Sword World Arcane Relic
Under the same Settings toggle. Rules in `js/swbuilder.js`, `js/swforms.js`, `js/swabyss.js` and `js/swtraps.js`. All book data is in the private file.
- **Data (global):** `race.species` (rare species), new races with `form.gear`, `form.daily` and `curse`, `mimic`, `lowCrit` and `special` on gear, `uses`, `fixed` and `until`
  on unique skills, `about` on monsters, and `state.sw.extras.traps`. Without them nothing new shows, and older app versions accept the newer file.
- **Data (per campaign):** `build.species`, `build.curse`, `gear[].giant`, `gear[].as`, and `build.now.swap` and `.uses`. Older characters need no change.
- **A rare species** takes away what `drop` and `unset` name and adds its own. `B.raceOf(b)` does this, so always read the race with it.
  Backgrounds of rare species come last in `race.backgrounds`, because a character stores the position of its background.
- **Modifiers without scores:** the effects `strMod`, `agiMod` and so on raise the modifier only.
- **Once-a-day things** count up in `now.uses` and start over with a new day.
- **A form with `gear`** swaps armor and weapons for the ones marked as prepared, and puts the old ones back afterwards.
- **A curse from birth** uses the curse table of `builder.abyss`. It sleeps in a Shallow Abyss, and while its `curseState` is off.
- **Traps** save nothing. The random trap is the app's own help, not a rule from the book.
- **Not included:** the chapter about the world, and the ready-made character sheets.

## v0.8.20 — Sword World Bibliomancer
Under the same Settings toggle. Rules in `js/swarcane.js`, screens in `js/views/swarcane.js`. The book's numbers are in the private file.
- **Made from a preview.** It has the class rules but no spell list. The player types spells in, and any field but name and rank may stay blank.
- **Data (global):** `arcane` on the class in `state.sw.builder` (slots, prices, times, a few names), and `state.sw.arcane`, the typed-in spells by id.
  The second one is the player's. Importing the private file never changes it, and backups include it. Without the first one nothing new shows.
- **Data (per campaign):** `build.arcane` = known spells, prepared ones and this session's critical failure value. Older characters need no change.
- **Money:** a bought spell counts as spent, like gear. A sale is an entry in the ledger.
- **Casting** goes through `doCheck` with `fatal`: dice that show exactly that number fail, without XP.
- **Not in the preview:** the spells, the Grimoire's price and special Grimoires, and what the three Grimoire feats do.

## v0.8.21 — Sword World planner and comparison
Under the same Settings toggle. Rules in `js/swplan.js`, screens in `js/views/swplan.js`. It needs no new book data.
- **Data (per campaign):** `build.plan` = the steps ahead and the feats planned for learning slots. Older characters need no change. The comparison saves nothing.
- **No second set of rules.** `walk()` raises one class at a time on a copy of the character and asks `B.derive()` for the numbers.
- **Reached steps drop out** by themselves, also when the level was bought in the builder.
- **Taking a step** uses `B.classBlock()`, so it follows the same limits as the builder. A planned feat comes along when its conditions are met.
- **Not counted:** ability growth, new gear, forms and passing effects.
- **All planned Sword World releases are built.** Offered next, not confirmed: a battle tracker, Fellows and session wrap-up.

## v0.8.22 — Check-up of the whole app
A first session played through from an empty app, then random taps on every screen. No new book data, and no change to saved data.
- **Healing rolls.** Entries whose Crit Value is "N/A" or empty had no Power button, which left out the basic healing spells. They now roll and never crit. A healing bullet uses the gun's Extra Damage.
- **Giving it to someone:** a healing result has a button for each character (`result.give` in `swrolls.js`), once each.
- **Bard Finales** roll with Bardic Power (`L.bardic()`), the same number as the Performance check.
- **Priests** see basic spells and those of their own god. `L.godOf()` matches the typed Faith by name. "All" still shows everything.
- **The log says who rolled** when there is more than one character.
- **Log screen:** on screens at least 600 px tall only the entries scroll, so the buttons stay in view. It opens at the newest entry, and a redraw keeps your place.
- **Small:** the last step of the builder points out a character without a name; table results wrap on small phones.

## v0.8.23 — The log as the journal
Scott chose to keep the whole journal in the app. First of five releases (next: text box modes with colors, a generator for NPCs and player characters, favorites and tabs, a combat screen).
- **Data (per campaign):** the log as before, without a size limit. `archived: true` on a Sword World character. Nothing is converted; old logs open unchanged.
- **Data (global):** `settings.obsidian` (false), `noIcons` (`{ kind: true }` = no emoji), `lastBackup` and `backupLater` (times).
- **Sessions:** `sessions()` splits the log at its dividers. `ui.logSession` is null (current), 'list' or an id. Lines before the first divider are the session 'first'.
- **Scenes** count from 1 in each session (`nextNumber()`). `mythic.scene` still counts on for itself and is no longer shown. Existing scenes keep their number.
- **Editing:** every line opens in `openLineSheet`. A changed detail also changes in `story`, which scene notes use.
- **Deleting** always goes through `removeEntries()`, which remembers one step for Undo in memory: each entry with the one before it. The current session's divider
  is never deleted, so new lines can't land in an older session. "Delete the whole log" gives that divider today's date.
- **Backup reminder:** an hour after the last line, when 5 or more lines are newer than the last backup. Closing the share sheet doesn't count as a backup.
- **Obsidian:** `obsidianOn()` hides every button and vault setting. The code stays, and Settings switches it back on.
- **`SW.party()`** = characters that aren't archived. Use it for lists on screen; `play().pcs` has everyone, for lookups by id.
- **Gear:** a worn item is always one of its stack (`splitWorn()`), so several Fairy Tamer's Gems can each have a place. Taking one off stacks it again.
  Weapons aren't split by themselves, because thrown weapons are used as a stack; "Separate one" does it by hand.

## v0.8.24 — Writing in the log: modes, speakers, colors
Second of the five journal releases. The log tab is now called **Play**; on an iPad it uses the full width, and beside other tabs the log is still a side panel.
- **Data (per campaign):** `state.voice` = `{ mode, who, doer, cast }` (`cast` = characters you add in games without sheets); `color`, `icon` and `auto` on an NPC,
  a Sword World character or a cast member; `here` on a scene (who is in it).
- **Data (global):** `settings.looks` = `{ kind: { color, icon } }`. `noIcons` stays the switch that hides emojis; an old "Your notes" switch now also covers Do, Say, Story and Result.
- **Typed lines** are still entries of kind `note`, with `mode`, `who` and `name` (see `js/voices.js`). Without a mode, `parse()` reads the Lonelog symbols, so nothing had to be converted
  and older lines copy exactly as before. A Story line is saved without a mode. A typed symbol wins over the mode.
- **Colors are never stored on a line.** `lineOf()` finds the speaker and `lookOf()` the color, so a change also recolors old lines, including typed ones like `Marta: "Hi"`.
  `readable()` changes the shade until its contrast is 4.5 in the current theme. `auto` is the color someone gets until you choose one.
- **Bars** show the kind by their shape (`.k-<kind>` in `app.css`), whatever the color.
- **Ask** uses `askQuestion()` in `views/mythic.js`, the same as the Mythic screen. "Don't roll" only writes the question.
- **Lonelog:** `@ …`, or `@(Fae) …` when someone is named; `PC: "…"` with one character and `PC (Fae): "…"` with several; `N (Marta): "…"`; `? …`; `=> …`; `(note: …)`.
- **Who's here:** whoever speaks or acts joins the open scene. A new scene starts with your characters from the last one, without the NPCs.
- **Quick rolls** (🎲) roll without target numbers, Evasion or Defense. The Rolls screen has those.

## v0.8.25 — Character generator, readable creeds
Third of the five journal releases. For NPCs, Sword World characters and characters added by hand. It never changes a rule or a number.
- **Data (per campaign):** `about` = `{ line: text }` on an NPC, a Sword World sheet (`build.about`) or a cast member. An NPC's name and occupation stay in `name` and `role`,
  a sheet's gender and age in `info`, and its species is its race. Older data needs no change.
- **Data (global):** the lists are ordinary tables in General/People (ids `people-…`), rolled from the user's copy. `settings.peopleTables` and `peopleSwTables` remember that they were added,
  so deleted ones stay deleted. "Someone" in a tie becomes a person of the campaign.
- **Order:** species, gender and age are rolled first, because names, facial hair and some looks depend on them. `LEAVE_OUT` in `js/people.js` skips lines that don't fit a race.
- **Drafts** live in `ui.makers` until Save, so closing the pop-up loses nothing. On someone who already exists, filled lines start locked.
- **Sword World:** races come from the imported data, without Barbarous. The `Sword World Traits` list is our own wording of how a race looks, with the race's name as column.
- **Creeds:** `creedText()` turns "X (Y, Z): Take" into "Lives by x (or y, or z)." when shown. New rolls are saved as sentences.
- The UNE identity roll stays as its own button, once its tables are set up. (Since v0.8.31 it is part of the generator.)

## v0.8.26 — A deeper generator
Scott asked for more depth, with an online character generator as inspiration for which kinds of detail to have. All lists are our own.
- **New lines:** origin, style (clothes, tattoo/piercing/scar, smell, what they carry), mood, under pressure, with strangers, what matters most, hobby, likes, dislikes,
  food, color, and life (family, childhood, turning point, romance, home, talent, hopeless at, reputation). Same storage as v0.8.25 (per campaign, in `about`); lists global, added once (`settings.peopleMoreTables`).
- **Short or Full** (global, `settings.makerShort`): Short shows the v0.8.25 lines, plus any other line that is filled in.
- **▾ picks** from a line's list and locks it. "Child" and "teenager" can be picked but are never rolled; young people get no romance, facial hair or grey hair, and children no occupation.
- Likes and dislikes share one list and are never the same.

## v0.8.27 — Standing, views and health
Eleven more generator lines, after seeing full results of the site Scott sent: first impression, birthday, social standing, education, money, feelings about the work,
health, outlook, faith, how they are in a fight, favorite music. Stored like the others (per campaign, `about`). Lists global, added once (`settings.peopleLifeTables`).
Opinions about race or gender, sexuality and percentages were left out on purpose.

## v0.8.28 — Favorites, grouped tabs, looking back
- **Tabs in groups** (`GROUPS` in `app.js`): Play, People, Game, Tools. A phone or upright iPad shows one button per group, and the tabs of a larger group above the screen.
  The wide sidebar shows every tab. The app opens on Play.
- **Favorites** (per campaign, `favs` on a Sword World character = `[{ k, id }]`, see `js/views/swfavs.js`): on top of the sheet, Rolls and the log's quick rolls.
  On Rolls they use the target numbers and bonuses typed there. What is gone is skipped, not deleted.
- **Looking back** (`js/recall.js`, `js/views/recall.js`): search and starred lines over all sessions (`star: true` on an entry, per campaign), a reading view with only
  Do, Say, Story and Result (`settings.readAsk`, global: also oracle answers), "Story so far" when a session starts, and the history on an NPC's card. History is read
  from the log each time, not stored.
- **Generator:** sexuality (adults only; its list is global, added once with `settings.peopleLoveTables`), more genders to pick, and `settings.makerOff` (global) with the lines you don't use.
  Switching a line off never deletes what a person has.

## v0.8.29 — Sword World fights
Rolls → Start a fight (also from a quest's enemies). Simplified Combat for characters with a finished sheet against library monsters, up to 8 tokens a side.
The app does the arithmetic, the player decides what everyone does. There is no enemy AI.
- **Data (per campaign):** `swPlay.fight` (shape at the top of `js/swfight.js`), removed when the fight is closed. Characters' HP, MP and automatic failures are the ones on
  the sheet; a fight never keeps a copy, except in its Undo snapshots. `won = { levels, shards }` on a character fills in "End of session" and is cleared by it.
  A fight started from a quest doesn't add to `won`, because the quest counts its own monsters.
- **Data (global):** `settings.swHideStats` (off): hide the numbers of a monster that isn't identified. Off is a house rule; a failed check then only hides the Weak Point.
- **Steps:** setup, knowledge and initiative, placement, turns, end. A monster section is a token; sections move together, and a Main Section at 0 HP takes the whole monster out.
- **Rolls:** characters roll, monsters use Standard Value + 7 unless "Roll dice" is ticked for a roll or for the monster. Ties and double automatic successes go to the passive side.
  Half damage is halved without a critical and rounded up, bonuses added after. Monsters never crit. Stray shots go to a random token in front, on either side.
- **Reminders** (`fx` on a token) come from spells with a duration or are typed. Rounds count down when the caster's turn starts, or when their side ends without them.
  Numbers in a reminder are added to the rolls. Text alone is not.
- **Undo:** up to 20 steps, as snapshots of the fight and of the characters' `build.now`. HP changed on the sheet during a fight is therefore undone with the step before it.
- **Log:** kind `fight`. A start line, one entry a round with its `turns`, an end line. `title` and `body` are worked out from the turns, so search, copying and backups need nothing new.
  A typed line between turns splits the round into "(continued)", so the line stands where it was said. "＋ Add a line here" does the same for an earlier turn (`splitRound`).
- **Not worked out:** feats that are declared (since v0.8.34 they are), items, Heritor body sections, spell materials, Sword's Grace, skills without numbers in their heading,
  Fellows, NPCs with numbers, and moving limits (a warning only).

## v0.8.30 — Fight results with their sums, and loot
- A result in a fight is one short line ("hit, 8 damage, HP 12/20"). Tapping it opens the sums: both checks and the damage, with every die, level, modifier, reminder,
  Weak Point and Defense by name. The same on the fight screen and in the log (`fightLine` in `views/looks.js`).
- **Data (per campaign):** `turns[].more = { [line number]: [text, …] }` on a fight's log entry. `lines` stay plain text, so search, copying and older versions work as before;
  copies have the short lines. Rounds from 0.8.29 have no `more` and show their old text.
- The parts come from the sheet (`accParts`, `dmgParts`, `stats[].parts`). A number you typed over yourself shows as one part. With the "hide numbers" switch on, a monster that
  isn't identified shows only its total. `ui.fightSums` remembers what is open.
- **Enemy range:** `attackReach()` reads it from the attack's name (bow, gun) and the library's skills. Without one the attack is melee, and a small button changes it by hand.
- **Extra actions:** `token.did` (per campaign, in the fight) counts attacks, spells and other major actions of a turn. `tooMuch()` compares them with one major action plus what
  feats, monster skills, Haste and body sections allow, and the screen asks "Do it anyway?". It never blocks. Minor actions (⏩) and things only written down don't count.
- **Loot (per campaign):** `swPlay.loot`, shape at the top of `js/swloot.js`. A won fight adds to it, and "x 2d" is rolled there. The card shows at the end of a fight, on Rolls and
  above a character's gear while something waits. Giving it to a character makes an item with `sell`, so it sells for its full price. Material cards' kind ("Red A") is in its note.
  The first time, `loot()` reads the "Loot:" lines of fights already in the log. "Not over yet" takes a fight's loot back, also from the gear.

## v0.8.31 — Simpler NPC cards
Scott found the card confusing: four systems at once, under their own names.
- **Card:** three buttons (Speak in the log, What do they say?, Have a conversation), attitude and notes, looks and personality, history. The rest is folded under "More tools",
  and named after what it does. Results of those tools show on top of that part.
- **Folding parts:** `fold(key, head, html)` in `js/ui.js`; `ui.folds` remembers what is open across redraws (not saved).
- **Looks and personality:** `glance()` in `js/people.js` gives five labeled lines; every line is below, folded by subject, with its label in front. Also on Sword World sheets.
- **UNE in the generator:** the lines `une` (modifier + noun), `power` and `motives` exist only for NPCs and are still stored in `npc.une`, so older cards need no change.
  `une` and `motives` show only with the book's tables linked. `COVERS` lists what they replace (occupation and first impression, "wants now"), so nothing is rolled twice;
  switching the UNE line off brings the other back. Without UNE, `power` rolls our own list `people-power`.
- **Data (per campaign):** `social.disorder` = UNE's order-to-chaos level, for the power table. `dialogue.history[].entry` and `.lines` = ids of the log entries of an exchange.
- **Data (global):** the table `people-power`; `settings.peoplePowerTables` remembers that it was added.
- **Talk:** a box under each exchange writes speech into the log, taking turns between you and the NPC. On the last exchange a line goes at the end of the log; on an earlier one,
  after that exchange. Text you typed but didn't add is written when you finish.

## v0.8.32 — Your party in conversations, and color themes
Scott plays several characters alone, and in Sword World with Fellows. Fights are unchanged.
- **Who:** `party()` in `js/voices.js` = your characters, then companions: NPCs with `party` ticked on their card (a Fellow in Sword World). There is no separate Fellow sheet.
- **Attitudes:** `relationOf(a, b, change)` in `js/npcs.js` finds what holds the attitude between two people. An NPC feels the same about everyone (the card itself) until
  something changes with one character; then `ownFeelings()` makes a copy for that character, with its own approval, bond and quest. Two of your characters, or two NPCs
  (a Fellow is one), use their pair on Relations, one attitude for both ways. With one character nothing is split.
- **Data (per campaign):** `npc.party`; `npc.toward = { <key>: { npc, toward, attitude, kc } }`; `relations[].a/b` may also be `pc:<id>` or `cast:<id>`;
  `dialogue.with` and `dialogue.as` (keys; `npcId` stays for NPCs), `dialogue.history[].as`. The old pair with 'pc' ("You") still works.
- **Talk:** someone else can take over between exchanges, and then their own attitude counts from there. Let's Talk is written for one character, so this is our own addition.
- **Themes (shared):** `settings.theme` = an id from `js/themes.js`. Colors are in `css/themes.css`; `data-mode` (light or dark) is for the few rules that need it.
  Every theme keeps text at 4.5:1 or better.

## v0.8.33 — Sword World books per campaign
Scott's rule: every expansion can be switched on and off, and a new campaign starts with all of them off. Core Rulebooks I to III are always on.
- **Data (per campaign):** `campaign.books = { magus: true, … }`. Ids are in `BOOKS` in `js/swbooks.js`. A new campaign has `{}`. A campaign from before has nothing there, and
  every book of that time is on; the first switch you touch writes the others down as on. An imported campaign file without `books` keeps that meaning. Copying from a campaign doesn't copy its books.
- **Off hides, never deletes.** Look things up by id or name in the full data (`B.raceById`, `L.byName`, `L.rows`), because characters keep what they have. Everything that is
  *offered* or rolled at random goes through the switches: `B.classList / raceList / speciesList / featList / bgOptions`, `L.listed` (behind `search`, `groups`, `sections`), `M.search`, `X.work`, `ST.allTypes / offered`, or `shown(x)`.
  A class, god, race, school or running quest that someone in the campaign already has stays on offer to them.
- A thing belongs to the book its `src` names, so new data needs a `src`. Epic Treasury repeats the core books' mounts and golem materials: those carry `core: true` in the data file (`builder.coreMarks` says
  the file has these marks). Files without marks go by page, so a few mounts and materials that only Epic Treasury has still show.
- A later book gets `late: true` in `BOOKS`: off in old campaigns too.
- Automatic extras go with their book as well: Deep Magic (Magus Arts), Work XP (Raxia Life), Sword's Grace (Character Building Book, unless it is already in use).

## v0.8.34 — Change Fate and declared feats
- **Change Fate** (Core I p. 63; +1 from level 6, +2 from level 11): a button under a result when turning a character's roll over would help. It shows both versions first.
  In fights: Accuracy, Evasion, resistance, casting, damage, healing, Death Checks, knowledge, initiative and loot. On Rolls and in quick rolls: checks and Power rolls.
  Anyone whose race has an ability by that name gets it. It has nothing to do with the roleplay bonus "Sword's Grace" in `swstory.js`.
- **How it works in a fight:** `play()` in `js/swfight.js` names every roll of an action (`two6(key)`). `changeFate()` undoes the action and plays it again with one roll turned over
  and all other dice kept, so new dice are rolled only where there were none. So **every random thing inside an action must go through `two6`, `one6` or `pickOne`**, never `rollDie`.
  The dice are only in memory: after another step or a restart, the roll stands. The app rolls Accuracy and damage at once, so you may see the damage before you decide.
- **Declared feats:** `FEATS` in `js/swdeclare.js` holds the numbers in our own words, by the feat's id. Class and hands come from the `use` line in the data file. Attack and spell panels show
  only known feats that fit. "Feat" holds those for a whole turn (Defensive Stance, Cover, Shadow Step's reroll) and any feat the app doesn't know, which it only writes down.
- **Limit:** one declaration a turn, more with Battle Master, Rune Master or Ever-Changing. Going over it asks first and never blocks. A risk is a reminder on the character until their next turn.
- **Assumptions:** Cleave I takes 3 off the damage of every hit, also when only one lands. Mana Strike uses the highest Magic Power. Metamagic for distance, area and time counts as double.
  Rune Master's "one of them for wizards" isn't checked.
- **By hand:** Snipe's double damage, Cover's change of target, falling prone after Shield Bash, bard, tactician and alchemist feats, the exact level of Double Cast's second spell.
- **Data (per campaign):** `build.now.fate` (used today, cleared by a new day or full recovery), `token.did.feats`, `token.did.double`, `token.spells`, `fight.plunder`, and on reminders `foe`, `tillHit`, `reroll`.

## v0.8.35 — Daemon's Line: travel and Fatigue
A campaign book Scott plays, so nothing in the app, the log or this file may give its story away. The app keeps the counts and rolls; an event shows its name and page
only after it is rolled, and the scene is read in the book.
- **Data (shared):** `state.sw.line` from the private file: cities, areas (event table, Lord, its moves), squares (page, ways out, event phase), the camping table, and the nine maps
  as small PNGs with the place of each square as a fraction of the picture. Its header in `js/swline.js` has every field.
- **Data (per campaign):** `swPlay.line`, and `tired` / `awake` on a character. Its switch `line` is `late`: off everywhere until you turn it on. With the switch off, Fatigue shows nowhere and costs nothing.
- **Every change goes through `step()`**, which keeps the last 12 states for Undo (place, clock, HP, MP, Fatigue, failures, points in Mako Stones) and removes the log lines that step wrote.
- **Fatigue in checks:** `SW.rollCheck` subtracts it (`tiredMod`), so every 2d roll of a character has it, and `r.tired` tells the screens to show it. Damage rolls don't.
- **Change Fate** also works on the camping check: `campFate()` undoes the check and does it again with one roll turned over and every other die kept. Daybreak on the road gives it back.
- The step buttons ignore a second tap until the screen is redrawn, because the same button would act on the next step.
- **Readings of the book:** 24 hours without rest cost a level, then one more every 12 hours. A failed Camping check costs one level in all, so it also restarts those 24 hours. Meria lose a level at
  daybreak and need no rest. A Lord on a path that joins itself further on stays in that loop. Where a square's text and the map disagree, both ways are offered and the button says so.
- Cities came in 0.8.45. Combat Events and Guardian Fellows in 0.8.47.

## v0.8.39 — Job board
Quests for any game: roll five notices, take one, play it over a few sessions. Not tied to Sword World. 0.8.36 to 0.8.38 are other releases, planned earlier.
- **Data (per campaign):** `jobs = { on, board, list, loose }`, shape at the top of `js/jobs.js`. `null` until the board is switched on in Settings. `on: false` only hides it.
- **Data (shared):** ten lists in Tables → General/Job Board (`js/data/jobs.js`), added once when a campaign first uses the board (`settings.jobTables` remembers that). The board rolls your copy,
  or the original if you deleted or emptied it. `{client}`, `{place}`, `{faction}` and `{foe}` are filled in by the board, not by the table engine.
- **A new board:** at most one notice from an open loose end (🔗), up to two from NPCs, the rest from strangers. NPCs who post are neutral or friendlier, not archived, not traveling with you, and
  without a job in progress. An unfriendly NPC can be part of a catch (one in three, if there is one).
- **Why they post it:** one of the NPC's UNE motivations, or else "Wants now", or else the list. Nothing is rolled in UNE.
- **Mythic:** taking a job can add a line to Threads and the client to Characters. A word pair uses `rollMeaning()`. The board never changes chaos and never tests a scene.
- **Playing:** parts are Find out, Trouble, The heart of it. A prompt is rolled when a part starts, and the catch opens with the first part that isn't Find out.
- **Log:** kind `job` (its color and emoji can be changed like the others). Another prompt changes the part's line, unless you edited it.
- **Loose ends:** the columns of Job Loose Ends and Linked Jobs belong together. A loose end is used up when its job is taken, not when it shows on a board.

## v0.8.41 — Inventory and the party bag
- **Data (per campaign):** `swPlay.bag` = `{ gear, g, log, off, carrier, all }`, shape at the top of `js/swbag.js`. Missing = never used, so older campaigns need no change. Its switch is in Settings, on by default.
- **Money is worked out from gear**, so nothing may just change lists. Whoever gives an item away keeps its cost in `build.used`, and whoever gets it has the same taken off theirs (`settle()`), so `used`
  can be negative. The item stays an ordinary one: it stacks, sells and refunds as before. Always go through `move()`.
- **Purse:** a payment is a ledger line with `purse`. Removing that line puts the money back. A copied character loses the marks, because the purse got that money only once.
- **Screen:** behind a button on Characters, not a tab of its own. Everything (by type, with who has it), the bag, or one character. Rows with the same name are one row; a tap asks which one.
- **Can't move:** things in use, a character's own magic sword, what a transformation will put back on, and what brought Abyss Corruption.
- **Loot** can go in the bag. "Not over yet" takes it back from there too, and Abyss Shards also from whoever has them now.
- **Undo** compares everything it would change first, and does nothing when more has happened since.
- **The book:** each item is carried by one character (Core I p. 140, 147), and lending money is up to the GM (p. 79). Fights and using things from the bag: v0.8.46.

## v0.8.42 — Usable items
- **What can be used:** everything in the groups Herbs, Potions and "(Consumables)" of the data file, and Mako Stones and Charge Crystals, which are known by their name. Loot with the same name as a
  shop item works too. Power and HP or MP come from the data file. `SPECIAL` in `js/swuse.js` has what isn't a number there (perfume, awake potion, reminders). Anything else is only taken away and written down.
- **From the sheet:** "Use an item" beside HP and MP, or "Use" on the item. Choose who gets it and whose Ranger skill counts. The result has its sums, Change Fate and Undo.
- **In a fight:** an Item tab. A major action, or a minor one with Potion Master once a round. Only what can be sprinkled goes to a friend in the same area. A herb asks first, because it takes 10 minutes.
- **Mako Stones** pay MP of a spell or a bullet, chosen while casting: one stone, or two with Mako Stones Master. Your own MP pay the rest. An empty one shatters, a Charge Crystal refills with a new day.
  Summon Fairy uses up a whole stone, and what is above its 5 points can pay MP. A stone that is only sold as "1-5 pts." asks once how many points it has, and can set its price to match.
- **Undo:** taking something returns a record (`take`, `drain`), and `putBack` restores the same entry with the same `uid`. In a fight the records are on the Undo snapshot (`hist[].took`).
- **Assumptions:** without the Ranger class nothing is added, not even the ability modifier (straight rolls, Core I p. 91). When someone else helps with a potion, the better bonus counts, not both.
  Double 1s on the Power roll restore nothing and give 50 XP, as with healing spells. A Unicorn Horn counts one use for each one in the gear.
- **By hand:** throwing a Potion Ball, handing an item over in a fight, Repair Tape, Fairy Drops, the poison and petrification an antidote cures, stones for Arcane Magic outside fights ("Use its points").
- **Data (per campaign):** `gear[].pts` and `gear[].left` on a stone, `build.now.plus` (raised maximum HP), `token.did.potion`, `mod.mdef` and `plus` on reminders, `hist[].took`.

## v0.8.44 — Job board: Sword World, and someone behind it all
Planned as 0.8.40. 0.8.42 is another release, and 0.8.43 was never used.
- **Data (per campaign):** new optional fields on `state.jobs`: `arcs`, `reqs`, and on a job or part `party`, `pay`, `paid`, `foes`, `fight`. Shapes at the top of `js/jobs.js` and `js/jobsw.js`. Older boards need no change.
- **Data (shared):** none. Monsters, requests and pay are read from the private data file. Everything here hides when the Sword World module is off.
- **Enemies** follow Core Rulebook I, p. 359-360: as many as the characters and of their level, one of them a level higher; a boss is 1 or 2 levels higher. Sections count as enemies. All of one type, only from
  books that are on. Left out: friendly and neutral monsters, bosses with a story, and Daemon's Line. The last part of a job gets a boss, with Sword Shards by Raxia Life p. 125 when that book is on, else none.
- **Fights** from a job (`fight.job`) count like any other fight: levels and shards wait in `pc.won`, so End of session works after each session of a long job. "We won without the app" adds the same.
- **Pay:** the Raxia Life reward at the party's level, or blank without the book. Half when the goal wasn't fully met (Core Rulebook I, p. 362), nothing after walking away. Always yours to change.
- **Notices from books:** at most one request (1 in 2) and one Shallow Abyss (1 in 3) on a new board, when a character is finished and no scenario is running. Taking one opens the Quests screen; it isn't a job on
  the list and leaves no loose end. A request you took doesn't come back on the board. With its book off, the notice is hidden.
- **Someone behind it all:** offered once two linked jobs are finished. An NPC or faction you have, twice as likely if they dislike you. After a yes they are in half the catches of jobs that follow from that chain.

## v0.8.45 — Daemon's Line: cities, quests and ★
- **Data (shared):** in `state.sw.line`, new fields on each city and `towns` (prices, the information table, Regional Quests, relics). Header of `js/swcity.js`. With an older
  private file the city screen only asks for the new one.
- **Data (per campaign):** in `swPlay.line`: `stars`, `seen`, `kills`, `quests`, `reported`, `paid`, `info`, `relics`, `debt`, `sea`. A trip from 0.8.35 has none of them: `kills()` then counts
  the Lords marked as defeated, and a city you stand in offers its first-visit ★ with a button.
- **Money** is paid and earned as lines in each character's ledger, split evenly (`shares()`); who has too little pays what they have. The party purse (`js/swbag.js`) pays first. `T.post()` ties those lines to the step, so Undo removes them.
- **Growing** closes a session on every sheet (`P.endSession`): 200 XP for each ★, the monsters and automatic failures since the last time, one ability growth. It clears the Undo list, because
  levels may be bought right after.
- **No spoilers:** a topic shows its page only once someone told you. Quests from scenes are typed in by you; the app doesn't hint that a page has one.
- **Readings of the book:** on trains and the ropeway everyone sleeps and eats, without using supplies. Reporting pays ★, and they are spent only when there are enough (p. 11). Coming back from the
  dead sets Fatigue to 0. Train lines are as each city's page lists them, so one of them runs one way only. The ship's voyage is rolled from the book.

## v0.8.46 — Using the party bag
- **At hand:** `atHand(build)` in `js/swuse.js` is a character's gear plus the bag. `take()`, `drain()` and `pay()` see for themselves where an item is; from the bag nobody's `used` changes, and the record has `bag: true`,
  so `putBack()` knows where it goes. Outside a fight everyone reaches the bag: "Use an item", the item in the Inventory, and Mako Stones for a spell.
- **In a fight** the carrier (`bag.carrier`, else the first character; if they aren't in the fight, the first one who is) uses it like their own gear. Chosen in the setup or on the bag's page.
- **Handing over** (Core I p. 140): a major action, and the other one takes it on their own later turn as a minor action. Works for the giver's own things too. Until it is taken it stays where it was
  (`fight.handed`), so nothing is lost when the fight ends; the app doesn't make it fall to the ground. Taking it makes it an ordinary item of that character, and Undo reverses it (`hist[].took`).
- **Never blocked:** someone else can use the bag after a yes, like every other limit in a fight.
- **House rule** (`bag.all`, off, per campaign): everyone reaches into the bag. On the bag's page.
- **Shop:** two switches, "Pay from the party purse" and "Put it in the party bag". The purse pays the whole price or nothing. Paid for a character, it is a ledger line with `purse`; into the bag it never touches
  a character, except for reputation, which is always someone's own.
- Only things that are used up are on the Item tab. Weapons and armor in the bag are moved in the Inventory.

## v0.8.47 — Daemon's Line: Combat Events, escaping, Guardian Fellows
- **Data (shared):** `state.sw.line.swarms` and `.guards`, and `fight` on events; header of `js/swswarm.js`. The book's monsters and items are ordinary library entries (`src` "Daemon's Line", monsters "DL"),
  so its switch hides them. An older private file only lacks the buttons.
- **Data (per campaign):** `swPlay.line.from` (the place before this one), `.fought`, `.guard` (MP between fights); in the fight `line`, `guards`, `away`.
- **A Combat Event is a monster** to the fight screen: `byId()` finds it, no list shows it. No knowledge check, no placement. Its HP are its Might for the number of characters in the setup.
  Its turn is one button (`swarmTurn()`). Damage that hits a wide area is doubled after Defense (p. 22).
- **From Travel and back:** an event offers its fight; a scene's is found by the page of its numbers, which gives nothing away. `fought()` in `js/swline.js` then does the rest as one step with Undo:
  ★, the event over, the Lord defeated, or back to the place before.
- **Escape Check (p. 23):** only at the start of the party's round, and for every fight while the book is on, except beside a Guardian Fellow, because nobody escapes in a Shallow Abyss.
- **Guardian Fellows** are not tokens, since nobody can target them. They act once in the party's round: 1d, then one of the actions of that row. Only actions you know are shown.
- **Readings of the book:** XP for a Combat Event is its level × 10, like one section. The party's level for ★ is the average, rounded up. Bad effects never stick to a Combat Event. Fleeing within an area
  goes on with free activities, into another one it takes the half-day. One guardian with two or more characters, two with a single one (p. 20 rather than p. 26). Magic Power that the book leaves out is typed in.
- **Changed from 0.8.35:** getting away from a Lord leads back to the place before, instead of staying on its square.

## v0.8.48 — Search across everything
🔍 in the top bar of every screen.
- **Data:** none, per campaign or shared. The list is made from what is there each time the panel opens. Your last search is kept in memory only.
- **Groups:** Journal (newest first), People, Characters, Quests and lists, Rules, Tables. The first five of each, or one group in full. The inside of tables is only searched in the Tables group.
- **A new feature with things to find** adds rows in `collect()` in `js/search.js` and a way to open them in `GO` in `js/views/search.js`. A row's `to` holds only ids, because it can belong to another campaign.
- **No spoilers. Anything the app hides must stay hidden here too:** sealed catches and parts of a job you haven't reached, what an unidentified monster can do (its name, type and habitat show, as in the monster list),
  and Daemon's Line: its places, events, topics, untaken quests, Combat Events and Guardian Fellows are never in the list, and a monster or item whose `src` starts with that book's name shows only once it is in the log, in someone's gear, or was identified.
- **Switched off** games, the job board and books aren't searched. Archived NPCs are, marked as archived. Archived Sword World characters aren't.
- **All campaigns** (off, not saved) adds what the others have of their own. `visiting()` in `js/state.js` puts a copy of another campaign in `state` for one function call that doesn't wait, then puts everything back. Going to a result there asks first.
- The library, monsters, NPCs, tables and reagents keep their own search, which filters the list on screen. The Log's own search is gone since v0.8.50.

## v0.8.49 — Apothecaria expansions per campaign
- **Data (per campaign):** `campaign.apoBooks`, by the name of the source, like `books` for Sword World. New campaigns start with `{}` (base game only). Older campaigns have none and keep everything on.
- An expansion is a **source in the library**. The base game is the source named "Base…", "Core…" or "Apothecaria", or else the one with the most in it.
- **What is offered** comes from `K.reagents()` and `K.ailments()`; `getReagent()` and `getAilment()` see everything, so a running patient, a shopping list and what you have in stock keep working.
  Locales follow the reagents. Setup still lists every locale, because event tables are shared by all campaigns.
- Pasting or saving an entry switches its source on for the campaign you are in.
- **Not covered:** event tables and Your own gear aren't tied to a book. Tables are linked by hand in Setup, gear is typed in per campaign.

## v0.8.50 — Tidying up
From a review of the whole app. **Data:** nothing new, and nothing saved changes.
- **Campaign menu:** "This campaign" is saved as you type (`saveField` in `js/views/campaigns.js`). An empty name keeps the old one.
- **⚙ is in the top bar** on every device, not in the sidebar, so all tabs fit on an iPad held sideways.
- **Log lines** only have ☆. Tap a line to edit, copy or delete it; for a round of a fight, open it. The top row has Read; Copy this session is under ⋯.
- **One search for the journal:** 🔍 in the top bar. Starred lines stay in the Log.
- **Threads and Characters** only show on Mythic → Lists. They are still stored in `state.trackers.lists`, so a new screen that shows lists has to leave out ids that start with `mythic-`.
- **Table folders start closed** each time the app opens. Saving, pasting, moving or finding a table opens its folder (`openFolder`).

## v0.8.51 — A Fairy Tamer's types of the day
- **Data (per campaign):** `build.fairy = { mode: 4 | 3 | 6, types, old }` on the character. Missing = never chosen, as for every character from before this version. No new private data file.
- **Rules:** Core II p. 95-97, Magus Arts p. 135-136. Four types to the class level, or from level 3 three types with higher ranks, or all six with lower ranks plus Chaos spells.
  The ranks aren't in the code: `readRanks()` reads them from the "Contract patterns" note of the library. That note belongs to Magus Arts, so without the book (or its switch) only four types are offered.
- **What works today** is `block(b, e)` in `js/swfairy.js`: '' or the reason why not. `L.caster()` asks it, so the Library, favorites and fights all follow. Without a choice only Basic Fairy Magic works.
  The Library shows every spell, with "What … can cast today" as a filter that the sheet's button sets. A cantrip's type is read from its text.
- **A new day** (Rest, or the morning in Daemon's Line) sets `old`. Rest opens the picker. Until you choose, yesterday's types go on, because Core II says you *may* select new ones. Changing them at any time is possible.
- **Gems** (per campaign, `gear.fairy` = the element): each belongs to one element (Magus Arts p. 137), missing = not set, as for older gems. `gemCheck()` says for each element whether its gem is ready, owned but not worn, missing, or possibly one of those without an element.
  Loose gems count as inside a worn case; Ornate Jewelry counts as holding its six.
- **By hand:** choosing a summoned fairy that fits. Summon Fairy only names today's types.

## v0.8.52 — Fairy Tamer's Gems by level
- **Data (per campaign):** `gear.grade` 1 to 8 on a gem bought or added since this version. Without it, `gemGrade()` goes by the price paid, so older gems whose price was changed by hand get the right grade, and ones at the book's 50G are level 1-2. 0 = unknown.
- The data file still has one entry. `B.stock()` lists it grade by grade for the shop and the party bag, `stockKey()` and `fromStock()` carry the grade through a button. The Library shows the one entry with all prices. No new private data file.
- **Gems now hide spells** (0.8.51 only warned): `block()` asks the day's contract first, then `noGem()`. Core II p. 95: a gem equipped, and a pricier one for higher spells.
  - A spell needs a gem of its element for its rank, but never above your class level, so the right gem for your level also covers the higher ranks of three elements (Core III p. 113 goes by class level).
  - Basic Fairy Magic takes any gem, of a grade for the spell. Chaos spells take one of all six elements. Both are readings: the books only say that a gem must be equipped.
  - A gem without an element counts for every element that has none, and one of unknown grade (found, no price) reaches everything. Ornate Jewelry has no grade either. So nothing hides by mistake.
- `fairyLine()` says how many spells the gems hide and what to get, on the sheet, in the Library and in fights. The Library can still show every spell, with the reason.

## v0.8.53 — A Lykant's voice
- **No new data** and no new private file. It goes by the Beast Form switch on the sheet (`build.now.on.beast`, per campaign).
- `speechBlock()` in `swforms.js` says why a form keeps a class from casting. `L.castBlock()` asks it before the Fairy Tamer's day and gems, and `L.caster()` asks that, so the sheet, Library, favorites and fights agree. The Library still shows every spell, with the reason.
- Beast Form leaves only Divine Magic (Core I p. 69) and Nature Magic (Monstrous Lore p. 16). Named as blocked: Truespeech, Spiritualism, Magitech (Core I p. 69), Fairy (Core II p. 94), Summoning Arts and calling a Daemon (Monstrous Lore p. 30-31), Abyssal (Abyss Breaker p. 18), Arcane (Tyrants' Crypts preview p. 16). Deep Magic has the conditions of Truespeech (Magus Arts p. 95).
- The two herbivore Lykants lose every spell that needs speech (Arcane Relic p. 42-43). Read literally: no exception for Divine or Nature Magic. A spell that says it needs no vocalization still works.
- Checked, no such limit: the forms of Diablo, Drake, Basilisk, Baba Yaga (Barbarous Rage p. 54), Broken Drake, Spriggan, and Nightmare, whose form even casts without speech.
- A Tactician in Beast Form gets a reminder that Stratagems only reach those who speak Lycant (Magus Arts p. 31). Nothing is blocked.

## v0.8.54 — Wrap up a session
🏁 Wrap up in the log's top row, for the current session. ＋ Session without it is under ⋯ and in the list of sessions.
- **Data:** nothing new. Rewards are the same line in a character's history as End of session (per campaign), through the shared `rewardForm()` in `js/views/swplay.js`.
- **Pages:** rewards for each finished Sword World character (goal, money, other XP and reputation carry over to the next one; monsters and shards are their own), then one page with the next goal, the next session's name, and one button that backs up and starts it.
  Other games only have the last page. Each character counts as soon as you tap Add, so closing halfway loses nothing.
- **Already rewarded** since the session began (a quest, a job, or a second try): Skip is suggested, with no goal XP and no growth filled in.
- **Daemon's Line** pays XP for ★ at a Guild, so the rewards are left out, with a button to add them anyway.
- **The backup can't be automatic:** iOS only lets a web app save a file after a tap, and asks where. If you close that window, the next session doesn't start.
- **The date:** an empty session that is still named after its date takes the day of its first line (`dateSession` in `js/log.js`).

## v0.8.55 — Enemies with a personality
On an enemy's turn the app suggests what it does and says why: Do it, Roll again, or Choose myself. Everything in `js/swtactics.js`; plan approved by Scott 2026-12-29.
- **Switch (per campaign):** `swPlay.tactics`, off by default, in Settings and in a fight's setup. Off, a fight is as before and saves nothing new.
- **Data (per campaign):** in the fight only, shape at the top of `js/swtactics.js`. **Data (shared):** `settings.swMoods`, a personality you fix for a monster on its page or in a fight. No new private file.
- **From the book (Core I):** Low and Animal minds pick targets at random, a smarter commander directs them, Average and High minds use tactics (p. 360). Withdrawing takes a turn at −4 Evasion (p. 139). Nobody leaves when your side is in their rear (p. 146).
- **House rules:** the seven personalities, all percentages (`MOODS`, `ODDS`), the roll to run, and full XP but no loot or Sword Shards for whoever you drove off.
- **Readings:** the commander is the one enemy with an Average or High mind and the highest level among those; two of the same level means no commander. Minds of None never take orders, Servants do. A monster without an Intellect counts as Low.
  A Protective enemy without friends left runs like a badly hurt one (30%).
- **Running** is rolled once for each reason, when its turn starts, for the whole monster. The log has the roll.
- **What it can pick:** the attack, major-action skills with numbers, damage spells it has the MP for (one of its four strongest), healing for a friend at 60% HP or less, Cover. After a normal move no shooting or casting at range. Areas only where they hit more of yours than of its own.
  "Not on consecutive turns" and "only once" are followed; other conditions show a warning. A major-action skill without numbers is named with its text and played by hand. Minor actions and declared feats besides Cover are left to you.
- **Another attack:** when its skills seem to allow one, the app suggests it, with a note to check.
- **Combat Events** of Daemon's Line and Guardian Fellows are unchanged.
- **Checked:** every monster of the library for four rounds; simulated fights of two characters against two monsters of their level: at level 3 and 5 as hard as before, at level 8 clearly harder (won 63% instead of 89%), because strong monsters now use their spells, skills and extra attacks.

## v0.8.56 — Place cards
A card per town, dungeon or anywhere else. First of two releases; the second links the job board and Daemon's Line.
- **Data (per campaign):** `places = { on, list }`, shape at the top of `js/places.js`; `null` until switched on in Settings. `on: false` only hides it. New optional fields: `at` on a scene (its card) and `home` on an NPC.
- **Data (shared):** the table `place-rumors` (Tables → General), added once when a campaign first uses places (`settings.placeTables`).
- **Which card a scene belongs to:** `findPlace()` reads its "Where": the whole text, or the part before a comma, bracket or dash, so "Harbor, night" is Harbor. Capitals, accents and a leading "the" don't matter.
  A new or renamed card takes in older scenes with its name. `at: ''` means you chose no card, and is never filled in by itself.
- **The journal's words never change.** A renamed or deleted card leaves scene titles alone. Lines outside a scene aren't on any card.
- **A place inside another** counts for both: its scenes and people also show on the larger place. Deleting a place moves what was inside it one place out.
- **People:** "lives here" is set by you, "met here" is read from who was in the scenes. Who travels with you isn't listed.
- **A new campaign** that copies NPCs from another doesn't copy places, so `home` is dropped there.

## v0.8.57 — Places on the job board and in Daemon's Line
- **Data (per campaign):** new optional fields: `place` on a notice, job and loose end (id of its card), `job` on a rumor (id of the notice, which the job keeps). **Data (shared):** none. Older boards need no change.
- **Job board:** with place cards on, one notice in four is set in a place you have. `placeOf()` takes the link, or else a card with the name in "Where", so typed notices and older jobs match too. Notices from books have no place.
  A rumor can become a notice; who told you posts it. When that notice is gone from the board, the rumor offers it again. A finished job doesn't decide whether the rumor was true.
- **Daemon's Line:** `whereNow()` in `js/swline.js` is the only thing places read from it: the city or area you are in, by name, never the square, and nothing while at sea. New scene offers it, and the Travel screen opens or makes its card.
  No spoilers: a place you haven't reached is never offered, listed or found, unless you typed it yourself.

## v0.8.58 — Rare and Legendary enemies
Now and then an enemy is tougher, has something of its own, and is worth more. Everything in `js/swrare.js`; part two of the plan approved by Scott 2026-12-29.
- **Switch and data (per campaign):** `swPlay.rare = { on, rare, legendary }`, off by default, in Settings (with the chances) and in a fight's setup. In the fight: `tokens[].rare`, `rareRoll`, `rareDone`, shapes at the top of `js/swrare.js`. No new private file.
- **The roll:** a d100 once per fight, when you leave the setup: 3% Legendary, 15% Rare, one enemy at random. Left out: Combat Events, bosses, whoever already has Sword Shards, and monsters without a level or HP. With the switch on you can also make any enemy one yourself, or change what it got.
- **From the book (Core I p. 384-385):** the extra HP and MP and the bonus to Fortitude and Willpower are Sword Shards, which are always found afterwards and give no XP. How many: what Raxia Life gives a boss of that level (p. 125), at least 1; a Legendary one twice that.
- **House rules:** everything else. Rare: Accuracy and damage +1, one trait, XP ×2, one more loot roll and +1 on all of them. Legendary: +2, Evasion +1, one trait and a skill of another monster, never runs, XP ×3, two more loot rolls and +2 on all of them. Both bonuses count only for what is rolled against Evasion.
  A loot result over 12 counts as 12 when the monster's table ends there. That is also so for a bonus you type in yourself.
- **Borrowed skill:** a major-action skill with numbers and damage from a monster of its level or up to 3 lower (or any lower one when there is none), in the books that are on. Skills that need a body part it lacks, MP, or another section are left out. If nothing fits, it gets a second trait.
- **Traits:** `TRAITS`. Poison and the last burst are resisted with Fortitude against its level + 8. A monster of several sections has the trait on all of them; healing, the last stand and the borrowed skill only on the main one.
- **Quests** count their monsters themselves, so the fight only adds what is on top: the extra levels and the extra shards. One you drove off is worth its normal XP.
- **Hidden numbers:** with the book's rule on, an enemy you haven't identified only shows that it is Rare or Legendary.
- **Checked:** every monster of the library as Rare and as Legendary for four rounds; simulated fights of two characters against two monsters of their level, normal / one Rare / one Legendary: won 100 / 99 / 97% at level 3, 98 / 96 / 89% at level 5, 60 / 52 / 31% at level 8.

## v0.8.59 — Settings as a menu of pages
First of three releases; the next ones add enemies for any game (0.8.60) and fine-tuning (0.8.61). Plan approved by Scott 2026-12-29.
- **Scott's rule for features:** build them for any game, with a switch under Features. What a game adds has its own switch on that game's page, off in a new campaign, and never depends on one book or campaign.
- **Menu:** `PAGES` in `js/views/settings.js`; `ui.settingsPage` is the page you are on, and ⚙ always goes to the menu. Lines show how things stand. Every page says whether it is for this campaign or for all.
  A new feature gets a line under Features. A new game module gets a line under Games and a page with its switch first; the rest of that page only shows while the game is on. Export backup stays on the menu.
- **Data (per campaign):** `jobs.sw`, the job board's Sword World part (enemies, pay, notices from books). Missing = a board from before, which keeps it on. A board first made from now on starts with `false`.
  Switching it on switches on the board too; with the board off it is paused and remembered. Jobs already taken keep their enemies and pay, hidden while it is off.

## v0.8.60 — Enemies for any game
The second of three. Personalities and Rare monsters now work without Sword World, beside your game's own rules: no HP, no numbers. Everything in `js/foes.js`.
- **Data (per campaign):** `foes = { moods, rare, chance, list, rolled }`, shape at the top of `js/foes.js`; `null` until first used. **Data (shared):** none.
- **Two switches each:** the general ones (`foes.moods`, `foes.rare`) are under Features and bring the Enemies tab. Sword World's (`swPlay.tactics`, `swPlay.rare.on`) only count while the general one is on, and switch it on too.
  While `foes` is `null`, `general()` reads the general ones and the chances from Sword World's, so what was on in 0.8.59 stays on. The chances for a fight are only in `foes.chance` now, for both.
- **What it does:** an action by the personality's percentages (`does`) and a target in words. A mindless one gets a name from your side, picked at random.
- **Does it run?** You say what happened, the app rolls against the same percentages as in Sword World. Legendary ones never run, nor does anyone while a Commanding one stands. You may ask again.
- **Rare or Legendary:** one d100 for a fight, with the first action or the button. A Legendary one has two traits, because it can't borrow a skill. `PLAIN_TRAITS` has the same ids as `TRAITS` in `js/swrare.js`; keep them in step.
- **The journal** only gets what you write down (kind `fight`).

## v0.8.61 — Fine-tuning
The last of three. Under a feature that is on, a closed **Fine-tune** part holds the numbers behind it. Never opened, everything works as before.
- **Data (per campaign):** `foes.tune` and `jobs.tune`, only what differs from the built-in numbers. **Data (shared):** `settings.ownMoods` and `settings.ownTraits`. Shapes at the top of `js/tune.js`.
- **Always ask `js/tune.js`** for a personality or trait (`moodOf`, `trait`, `traitsOn`, `rollMood`), and `R.tier()` for the Rare and Legendary numbers. `MOODS`, `PLAIN_TRAITS`, `TRAITS` and `TIERS` are only the built-in values.
- **Personalities:** changing a built-in one counts in this campaign, your own are the same everywhere. Percentages are weights, so they needn't add up to 100. Once the numbers of a built-in one change, its description is made from them.
  In Sword World one can also change Accuracy, Evasion, damage and Defense; all start at 0. Accuracy and damage count only for what is rolled against Evasion, as with Rare enemies.
- **Traits of your own** are words, plus the same four numbers in Sword World.
- **Deleting** one of your own only marks it `gone`, because a fight in any campaign may still use it. A campaign file doesn't carry your own ones: on a device without them, such an enemy counts as Savage and the trait shows as "?". Backups have everything.
- **Job board:** the numbers are in `JOB_NUMBERS`. A Shallow Abyss notice is now 33% instead of 1 in 3.
- **A new feature** with numbers worth changing gets its own closed part here, not more switches.

## v0.8.62 — Fight tab
Scott didn't like the general enemy screen and wanted the current game's fight screen in its place.
- **Fight tab** (group Play) is the fight screen of the campaign's game: the fight that is going on, or a button to set one up. Only Sword World has one. A later game with a fight screen should use the same tab.
- It is `fightTab` in `js/views/swordworld.js` and shares its actions. `ui.swTab === 'fight'` still means "on the fight screen"; `render()` in `js/app.js` moves `ui.tab` between `swordworld` and `fight` to match, so the buttons that lead to a fight need not know about the tab.
- **Enemies tab:** off everywhere until switched on in Features, also where 0.8.60 showed it. Its enemies stay saved. **Data (per campaign):** `foes.screen`, missing = off. It needs one of the two general switches: switching it on alone brings personalities, and it goes off with the last of them.
- **Settings** warns when personalities or Rare monsters are on in general but off for Sword World, because its fights then don't show them.

## v0.8.63 — Places generator
Scott asked for the NPC generator, but for places. First of two releases; the second adds "What's in here?" and the Sword World details.
- **Kinds:** Town, Building, Dungeon, Wilds, or a rolled one. Each has its own lines (`GROUPS` in `js/placemaker.js`). It is part of Places: no switch of its own.
- **One pop-up for both generators:** `openMaker()` in `js/views/people.js` takes a `kit` that knows the lines and lists. `PEOPLE_KIT` is the default, `PLACE_KIT` is in `js/placemaker.js`. Changing the pop-up changes both.
- **Data (per campaign):** `about` on a place = `{ kind, <line>: text, auto }`. The name stays in `name`, and a town's "Right now" is the card's `now`. `auto` is the short description the generator gave the card; only that one is ever replaced. Older cards need no change.
- **Data (shared):** the lists `place-g-…` in General/Places, added once (`settings.placeMakerTables`), `settings.placeOff` (`kind:line`) and `settings.placeShort` (Short is the default here).
- **Existing card:** "Add details" asks for the kind, keeps and locks what you wrote, and rolls the rest. Later edits start with everything locked and never fill a line you emptied.
- **Another kind** in the pop-up has other lines; going back brings the earlier ones back until you save.
- **The secret** is covered in the pop-up, folded on the card, and left out of the summary and of search.
- **Names** use the campaign's name style, plus the list "Words for place names"; for a building, dungeon or wilds also what it is. A name that already has a card is rolled again.

## v0.8.64 — What's in here?
Second of the two releases for the places generator.
- **What's in here?** on the card of a town, dungeon or wilds made with the generator gives five ideas (`ideas()`): buildings, rooms or spots. The ticked ones become cards inside that place (`in`). Rooms and spots are kinds of their own (`PARTS`), with few lines, and can't be chosen in the pop-up. No map on purpose: the random Shallow Abyss has one.
- **Who's in charge:** a town or building offers to make an NPC card, with the generator, who then lives there. `about.bossNpc` (per campaign) is that card. Without it, or after another "In charge", the button is back.
- **Sword World details:** own switch, `swPlay.places` (per campaign, missing = off). Lines `race` and `god`, and townsfolk among who is in charge of a building; all from the user's data file and only from books that are on. Townsfolk show by name and nickname, because their role can give away what they hide. Switching off hides the two lines and keeps them.
- **Data (shared):** the lists `place-g-in-…`, added once (`settings.placePartTables`).

## v0.8.65 — Fellow sheets
First of three releases; the next ones bring Fellows into fights, then checks, healing, rests, XP and pay outside them. Plan approved by Scott 2026-12-29, "by the book": Fellows can't be hurt.
(0.8.63 and 0.8.64 are the places generator.)
- **Rules:** Core Rulebook I p. 193–214, II p. 121–126, III p. 129–130. The second action of each row is from Epic Treasury p. 92 and shows only while that book is on.
- **Switch (per campaign):** `swPlay.fellows`, off by default, in Settings under Sword World. Guardian Fellows need Daemon's Line instead, as before.
- **Data (per campaign):** `npc.fellow`, shape at the top of `js/swfellow.js`. An action has the same fields as a Guardian Fellow's, with finished numbers, so a fight can use both. Older cards need no change.
- **From a character** of any campaign, archived ones too (`people`, `withPc`, read-only). `options(c)` lists all they can do, `make()` works out one action, `suggest()` fills a first table and `refresh()` does the
  numbers again after they level up; typed actions and lines stay. Someone new is made in the character builder first.
- **What is counted:** Success Value = the usual bonus + the assumed result (7, 8, 9, 10; second action 6, 5, 4, 3). Weapon Power to the nearest 5. Shooting and Area: Shot spells need Targeting. Techniques add 3 MP each.
  The same action once on 1–4 and once on 5–6: a warning, never a block. Summoning and creating golems or undead are left out.
- **Assumptions:** every feat with a cost to yourself (Power Strike and the like) means the Fellow rests the next turn, and what it would cost their Defense or HP is left out. Two weapons count for Dual Wielding only when they
  are the same. Feats that need an earlier action (Double Cast, Multi-Action, Cheat Cast) have to be typed in. Songs, evocations, aspects and stratagems are text; you apply them.
- **Guardian Fellows:** once one of their relics is ticked, they get an NPC card (`syncGuards`) with their table and what they say. Crossing the relic out removes an unused card; one you delete stays deleted until "Open card".
  Who they are and what they say needs the new private data file (`line.guards[]`: `race, gender, age, classes, languages, intro`, and `line` on each action). Without it the cards show the numbers only.

## v0.8.66 — Fellows in fights
Second of the three Fellow releases. They use the Guardian Fellows' engine in `js/swfight.js`, with finished numbers instead of ones that grow with the party (`guardPlus`).
- **Setup:** a "Fellows" card (`fellowSetup`) with everyone who has a sheet, while the switch is on. Reminders only, nothing is blocked: a normal and a Guardian Fellow at once with two or more characters, more Fellows than
  characters (both Daemon's Line p. 26, with that book on), and someone who is in the fight already. Normal Fellows count as characters for the Might of a Combat Event, Guardian Fellows don't (p. 28).
- **Turn:** roll 1d, choose the action and then the targets, as the book has it, or do nothing. After Power Strike and the like they sit out the next turn (`resting`). A Fellow counts as being beside a character of your choice.
- **What they say** is written in the log and on the result, for Guardian Fellows too (with the data file from 0.8.65).
- **Cover:** adds the Fellow's Defense, or takes the given amount off magic damage, for the next hit on that friend (Core I p. 211).
- **Spells without damage** go by the library entry: who can resist does, and the reminder counts down. As with a character's own spells, you apply the effect. Attacks without a number, songs and the like are text.
- **Data (per campaign):** in the fight `guards[]` with `npc`, `acts`, `resting`. MP carry over on the sheet as `npc.fellow.now` (missing = full); "Full MP" in the setup and on the card until resting did it (0.8.67).
- **Also changed:** reminders of a Fellow who doesn't act in a round now count down, and a die left open when you end your side is gone the next round.
- **Left out:** effects that help a Fellow (a buff on their attacks) are not counted.

## v0.8.67 — Fellows outside fights
Last of the three Fellow releases. All of it is for ordinary Fellows with "Travels with your party" on (`along()` in `js/swalong.js`); Guardian Fellows don't count (Daemon's Line p. 28).
- **Ask for help:** a "Fellows" card on the character, travel and Shallow Abyss screens, and ▶ on their own card. Roll 1d, and if the action is what you wanted, do it: healing picks a character and rolls, a check gives its value (against a number if you type one), anything else goes into the log. One try for each roll, with Undo.
- **MP (Core I p. 203):** they sleep when the party does, 3 hours for half and 6 for all, at most 6 hours a day. On a character's Rest sheet it is a tick. In a Daemon's Line camp they make no check and sleep as long as whoever slept longest (our reading). A race that doesn't sleep uses its own ways.
- **Handed over by characters:** a Mako Stone pays for an action, in fights too (`guardAct(…, stone)`), and items that restore MP can be used on them outside a fight. Healing items leave them out, since they can't be hurt.
- **Rewards (p. 198–199):** a Fellow counts as one more share, also when they don't want it; then nobody gets that part. This works for quests in Daemon's Line, money from a Shallow Abyss and sharing the party purse (a tick there). XP and money only when their sheet wants them, reputation always. The End of session form has a tick for each, and ★ give them the same XP. Automatic failures, Sword Shards and ability growth stay with the characters.
- **To their character:** what comes in waits on the card until "Give it to …", which writes it to that character's ledger, also in another campaign (`editCampaign()` in `js/state.js`). A typed-in Fellow's part is only ticked off.
- **Data (per campaign):** `npc.fellow.slept`, `.rested`, `.earned`. A campaign made with copied NPCs starts without them, so nothing is paid twice. Undo in Daemon's Line and the party bag covers them.
- **Left out:** inns, baths and fares don't charge for Fellows and they need no food; the book doesn't say. MP items on a Fellow during a fight.

## v0.8.68 — Daemon's Line: the Prologue
Travel can begin with the Prologue: Objective, Departure, Shallow Abyss, Reward. The scenes stay in the book; a step only names what you have reached.
- **Data (shared):** `state.sw.line.prologue` from the private file, header of `js/swprologue.js`. An older file keeps the old start and asks for the new one.
- **Data (per campaign):** `swPlay.line.pro` (gone once travel begins), `.objective`, `.begun`; in the fight `count` and allies. It belongs to the Daemon's Line switch.
- **The trip exists already** during the Prologue, on day 1, so Undo, ★ and money work as usual. Only `render()` and `whereNow()` look at `pro`. A trip on its first day with nothing done can go back to it.
- **Objective:** also on the Quests and ★ card, with what is missing, its reward or penalty, +2 to ask around, and its own topic in every city.
- **Fights:** `more` in the fight's `line` adds enemies by the number of characters while you set up. `count` rolls at the end of each round. The boss's Sword Shards are split over its sections (p. 21).
- **Allies:** a token of your side with `mon` instead of `pc` uses a monster's numbers and rolls dice. You act for it. Items can't be used on one; healing by spells and the Guardian Fellow can. Ask `seen(t)`, not
  `statsShown()`, whether its numbers may show, and check `t.side` before treating a token without `pc` as an enemy.
- **Undo of things handed out:** `giveOwn()` and `giveParty()` in `js/swline.js`.
- **Readings of the book:** the rings are given before the Shallow Abyss, the money and ★ after it. The Mercenaries' contract money is for the whole party. Half the number of characters is rounded up. Only characters roll
  initiative, not allies. After a defeat everyone is brought back with the usual debt and the Shallow Abyss starts again, and travel still begins on day 1, because no city was visited yet.

## v0.8.69 — Sword Shards spread over a boss's sections
- In every fight started from Travel (the fight has a `line`), `share()` gives each section the same number of Sword Shards, what is left over going to the main sections first (Daemon's Line p. 21, for play without a GM). In 0.8.68 only
  the Prologue did this. Also when you change the number while you set up, and for a Rare or Legendary enemy there. A fight already under way keeps its numbers. Other fights still put them all on one section.
- **Data:** nothing new.

## v0.8.70 — Safer saving, and small menu fixes
- **Saving** (`js/store.js`, `flush()` in `js/state.js`): one save at a time, each one transaction, so all of it is written or none. What to write is collected
  before anything is awaited. Before, switching campaigns while a save was under way could lose the last change. A save that fails is kept and tried again every 5 seconds,
  and `onSaveTrouble` shows a bar that stays until it works. Campaigns can't be switched while something is unsaved.
- **Dropped connection:** iPadOS can close the database while the app is in the background. `run()` in `store.js` connects again and retries once.
- **Restoring a backup** is one transaction too. A file without campaigns is refused before anything changes.
- **Offline copy** (`sw.js`): only `install` writes to the cache, straight from the server, so the copy is always one whole version. After one failed or
  timed-out request, files come from the cache for 15 seconds instead of each waiting 3 seconds. So **always bump `VERSION`**: without it an update never reaches the offline copy.
- **A screen that fails** (`draw()` in `app.js`) shows a message in its place; the other screens and the backup keep working. If the data can't be opened at start-up, the app says so and stops instead of starting empty.
- Dates in file names and notes are local (`isoDay` in `ui.js`), no longer a day ahead in the evening.
- Menus: bigger 🔍, ⚙ and ✎ and Apothecaria's − ＋; every tab fits an iPad's sidebar held sideways; Undo after removing a line from a Track list.
- **Data:** nothing new.

## v0.8.71 — Tidier menus
- **Campaign menu:** the open campaign, the others and "＋ New campaign" come first. Name, notes, options, export, archive and delete are folded under "Name, notes and options" (`openCampaigns({ details: true })` opens it unfolded, for the search).
- **Library:** `GROUPS` in `js/swlibrary.js` puts the sections in five groups; a group opens at the list you last used (`ui.lib.last`, not saved). A new section must be added to a group too.
- **Log ⋯ menu:** grouped, with everything that deletes folded at the end.
- **Data:** nothing new.

## v0.8.72 — Characters in the main list
First of three releases for the character sheet that Scott approved from a sketch. Next: Rolls and Sheet become Rolls / Skills / Gear / Profile with the checks by name, then a Gear screen like a JRPG's that replaces Inventory.
- **Characters tab** (🧙): right after Play in the sidebar, its own button on a phone. It holds Rolls, Sheet and Inventory; the Sword World tab keeps Quests, Library and Monsters. It shows only while Sword World is on in Settings (a switch for the whole app); characters stay saved when it is off.
- **Which tab is which:** `ui.swTab` still names the screen, and `homeOf()` in `js/views/swordworld.js` says which of the tabs `chars`, `swordworld` and `fight` it lives in. `render()` in `js/app.js` moves `ui.tab` to match, so code that sets `ui.swTab` need not know. A new screen of the Sword World tab must be in its `TABS`, otherwise it counts as Characters.
- **Pinned on top** (`pinned()` in `js/views/swplay.js`): the characters, HP, MP, Evasion, Defense, Unconscious or Dead with their buttons, and the parts. Not while a sheet is being built, and not on a screen less than 560px high. Tapping HP or MP opens a number pad (`openPad`); it changes the section of the body you picked, if any.
- **Results** (`resultBar()` in `js/views/swrolls.js`): a bar at the bottom of Characters, Library and Monsters, until you close it or pick another character. Rolling no longer jumps to the top. Tap it for every line (`ui.rollOpen`, not saved). Quests still show a roll at its own step.
- **Data:** nothing new.

## v0.8.73 — The sheet in four parts, and checks by name
Second of the three releases for the character sheet. Rolls and Sheet showed much of the same twice; now each thing has one place.
- **Parts:** Rolls (attacks, checks, today, daily class tools, changing form), Skills (spells, feats, race, schools, mounts, sections of the body), Gear, Profile (numbers, about, growth, automatic failures, work skills, Sword's Grace switch). Two columns from 700px, except where the log leaves too little room.
  `ui.swTab` is `rolls`, `skills`, `gear`, `profile` or `bag`; `sheet` still works and means Profile. `render(part)` in `js/views/swbuilder.js` shows the steps of the builder in place of any part until the sheet is finished.
- **Attacks and checks** come from `c.weapons` and `c.checks`, as on Rolls before. Tap a weapon's name to see where its numbers come from. "Edit" on the Checks card shows ☆ and ✎.
- **Anyone can try:** the four Adventurer Checks (Detect, Jump, Climb, Strength). **All checks by name:** 29 checks with what they are for, found by any word in the hint. The list is `SKILLS` in `js/swchecks.js`: rules and our own words, no book text, so nothing needs importing. The Shallow Abyss and traps use the same list (`bestWay`).
- **Readings of the book:** untrained means 2d only (Core I p. 91). The best class counts. Rangers do Search, Notice, Spot Trap, Cartography, Disable Device and Set Trap only in nature: a switch in the list, on from the start for a Ranger who is no Scout (`ui.swNature`, not saved). Metal armor gives −4 to Tumble, Hide, Acrobatics, Follow, Jump and Climb. A Scout without Scout's Tools takes −4 to Disable Device and Set Trap. Not added for you: distance and weather for Jump and Climb.
- **Data from your books** moved from Rolls to Settings, Sword World. With nothing imported yet, Rolls offers it too.
- **Data (per campaign):** a favorite can be `{ k: 'skill', id: name }`. An older version skips it.

## v0.8.74 — Gear like a console RPG
Last of the three releases for the character sheet. It replaces the Inventory screen and the old Gear part.
- **Items:** windows for who (each character, Bag, Everyone), category, the list and the item under the cursor, with Use, Equip or Take off, Give, Sell and Details. A name here also changes the character on top. **Equip:** every place on the body, what fits it (own things first, then what the bag and the others can spare), and Evasion and Defense before and after. Any other number shows only when it changes.
- **Code:** screen in `js/views/swgear.js`, cursor in `ui.gear` (not saved). `outfit`, `markFor` and `equip` in `js/swbuilder.js`; `fitting`, `trying` (a copy, nothing saved) and `putOn` in `js/swbag.js`. `js/views/swbag.js` keeps the purse, carrier and "Add found item" pop-ups. A list that scrolls by itself keeps its place with `data-keep` (`js/app.js`).
- **Rules used:** two hands, one suit of armor, one shield, one item for each accessory place. What is in the way comes off, and the screen says so first. "Right Hand" and "Left Hand" are accessory places; weapons and shields have lines of their own. Carrying, hand-overs in fights, the purse and who paid for what are unchanged.
- **Details** has price, number and extras of an item (implement, rent, Denudation, Abyss Enhancement). The Gear step of the builder is unchanged for new characters.
- **Colors:** always dark, tinted with the accent of the theme, so the light text reads on all of them.
- **Data:** nothing new. Items are per campaign as before.

## v0.8.75 — Monster descriptions
- **Where:** a Description card on every monster's page, a 📖 button in a fight (setup, knowledge step, an enemy's turn), and in the pop-up of an enemy on the field.
- **Never hidden** (Scott, 2026-12-31): no Monster Knowledge check, and the "hide all numbers" switch doesn't touch it. A few texts hint at a weakness; they show as printed. The Weak Point itself works as before.
- **Bosses with a story** (`about`): what they are, look like and how they live is now the description. How they fight and past incidents stay under "About it", after identifying.
- **Data (shared):** `desc` on a monster in `state.sw.monsters`, plain text from the private file, or typed in the editor. Importing also adds it to a book monster you changed, if that has none; your numbers stay. Combat Events have none.
- **Search** finds words in descriptions. Daemon's Line monsters you haven't met stay out, as before.

## v0.8.76 — Checks for every class, shared monster traits, item descriptions
Scott asked for a look through the rulebooks for anything missed, and wants the gaps closed in stages. This is the first stage.
- **Checks by name** (`js/swchecks.js`): `MORE` says what the packages of Rider, Alchemist (Core Rulebook III p. 82-83), Geomancer (Magus Arts p. 18) and Bibliomancer
  cover. Before, those characters showed as untrained in the list. A rule that names one class (`only`) still leaves them out.
- **Monster Knowledge** takes a Sage first, then a Rider (who can't find a Weak Point), then a Dark Hunter (some types only): the order the sheet already used.
- **Rider Observation** needs the stunt Search Command. It is a `learnedChecks` of the class in the private data. The mount does it, so the hint also tells what the character has without it.
- **Swim and Investigation** (Core Rulebook II p. 40, 74-76) are two more that anyone can try. Swim takes −2 in nonmetallic armor and doesn't roll in metal armor (`no` in `named()`);
  the other bonuses depend on the water, so they go in the bonus box. Investigation is "any class", so it uses the adventurer level.
- **Shared traits:** `traits(m)` in `js/swmonsters.js` has, in our own words, what the books print once for all undead, constructs, magitech and fairies. Shown after the monster is identified,
  on its page and in its pop-up in a fight. A monster's own skills win. An unidentified ordinary fairy tells a Fairy Tamer that no roll is needed; an Olden Fairy doesn't.
  Nothing is worked out from these in a fight: they are there to read.
- **Item descriptions:** gear may have `desc` and `descSrc`, shown wherever the item is and found by the search in the Library.
- **Data:** shared (the private file: `desc`, Rider Observation, one spell that was missing). Nothing new is saved per campaign. An older version ignores the new fields, and an older file only lacks the texts.

## v0.8.77 — Weapon and armor upgrades, personal equipment
Second stage of the rulebook gaps; Scott approved the plan 2026-12-31. Core Rulebook II p. 112 and 242-245, III p. 245-246.
- **Where:** ⚒️ Upgrade in an item's details, and "Buy with upgrades" on weapons, armor and shields in the shop. One window for both: pick the work, see the new name, numbers and cost, confirm.
- **How it counts:** `gear.up` is a list of what was done, each with what it cost. `itemOf()` works it into the item (name, Minimum Strength, Power, Accuracy, Defense), then Abyss Enhancements come on top,
  so the sheet, the Gear screen and fights need nothing special. The money is part of `unitPrice()`, Reputation of `unitRep()`: moving, selling and undoing a purchase stay right.
- **Order:** Magic Weapon or Armor +1 can't follow anything that makes the item magic (Fairy, Ignidite, Abyss, rank SS). Picked together, the +1 is done first.
- **Silvered** only when buying, or during character creation. "It came like this" adds any work for free, for things that were found.
- **Ignidite** needs an Acquaintance with a Dark Dwarf Blacksmith (Core Rulebook III p. 127), 100 Reputation once per character. The one in Epic Treasury counts. Not for guns, which have no Power of their own.
- **Fairy Weapon** in a fight: the password row in the attack panel sets the type, and the Weak Point bonus counts it. The Minor Action is noted, not enforced.
- **Bulletproof** in a fight: "Gun hit" in a character's pop-up lowers the damage by the armor's Defense and uses one of six. An enemy's own attack roll doesn't do it by itself.
- **Personal equipment:** `build.me` is a tag for the owner, so a thing works only for them and says so for others. +2 in an ability only counts for its one check, so it adds 0 or 1 there.
  One kind of personal equipment per item. A weapon that is also an implement has to be in use.
- **Assumed:** the waiting time is shown, and the item can be used at once. A repair adds to what was spent, not to what the armor is worth.
- **Left out:** the Barbarous Rage enhancements (Magic Weapon +2 and Soulscar Processing).
- **Data:** per campaign, with the item. Older versions show the item without its upgrades. The private file now has the whole Power Table, 0 to 100, because forged weapons can have any Power.

## v0.8.78 — Help with being your own GM
Third stage of the rulebook gaps; Scott approved the plan 2026-12-31. Core Rulebook I p. 95-97, 112-113, 143; II p. 43-47, 68-80; III p. 120-125.
- **How hard is it?** on the Checks card: difficulty in words, circumstances with their numbers (jumps, climbs and swims have their own), and rushing at −2 a step. It fills in the two
  fields, or rolls right away. Rushing (`ui.swRush`) counts for one check by name only; the fields stay, as before, until Clear.
- **Try again** shows on the result of a check by name that failed, or had no Target Number. `check.skill` carries the time and number of tries. Without a cost each try takes a step longer,
  up to a week; with a cost or risk it takes as long as before; after rushing it takes the usual time. Disable Device has the trap's own rule as a third way. Checks that happen in an instant say so.
  A character's own checks and straight rolls have no known time, so no button.
- **A fall:** 3 damage a metre after what the landing changes, minus the Tumble check, minus Defense (it is physical). One tap takes it off the HP. Catching someone is left out.
- **Break something:** `extras.structures` (private file). Defense, halved and rounded up against magic, and no criticals for some weapon categories and damage types. The button is hidden without that data.
  The book's "Slashing" for iron isn't checked, because weapons have no such type in the data.
- **Conditions** (`js/swcond.js`) are reminders with `cond`, for the whole fight, set for one, a side or everyone. Their numbers are in `mod`, so the fight needs nothing special for them.
  Who can't see whom depends on two sides: `sees()` in `js/swfight.js`. Not seen = no target from another area (an area effect still hits), −4 to hit, −4 to evade, no stray shots, and free to leave the front.
  Being blind already has the −4, so it never counts twice. Monsters with magic or mechanical senses, Darkvision and those at home in water are spared: the condition is there, crossed out.
- **Read as:** the older table gives −4 on all Action checks for blindness, the later rules say casting has no penalty. The later one counts, for darkness without light too.
  Spells that end invisibility aren't known to the app: take the condition off yourself. What helps only one side, such as an item for the blind, goes in a reminder.
- **Data:** nothing new is saved for good. A condition is part of the campaign's current fight, and an older version shows it as an ordinary reminder.

## v0.8.79 — Golems, undead and familiars
Fourth stage of the rulebook gaps; Scott approved the plan 2026-12-31. Core Rulebook I p. 222 and 432-435; II p. 87-92, 134 and 413-427; III p. 430-439; Magus Arts p. 96.
- **Data:** `build.now.made` and `build.now.familiar` on the character's sheet, so **per campaign**; the shapes are at the top of `js/swmade.js`. Being in `now` is what lets Undo in a fight take their HP and MP back.
  The rules are **shared**: `extras.made` in the private file, five golems more in the monster library, and each Enhancing Item as gear. Without that block nothing of this shows. An older version ignores all of it,
  but its full recovery would clear the creatures.
- **Making one** is a window from the card on the sheet (Rolls), or from the spell in the Library. Materials and Enhancing Items come out of the character's own gear first, the rest is bought on the spot.
  What can come back moves from `gear` into `goods` of the creature, and its price into `used`, so the money left never changes (`takeOut`, `putIn`).
- **Its numbers** are `version(monster, creature, section)`: a changed copy of the library's monster, remembered per combination. `monOf()` in `js/swfight.js` gives that for tokens with `made`, so everything else in a fight just works.
- **In a fight** they are allies (tokens of your side without `pc`). `orderBlock(t)` says why one can't act: one that obeys acts after its creator's turn, one creature a round for each creator. Starting its turn is the command.
  "Defend" acts by itself, "Follow" and "No command" don't act. A side with only creatures left has lost.
- **Familiars** stay off the field, because one that touches its master can't be targeted. Bring it in to have it attack: then it is a token with `fam`, uses its master's Fortitude and Willpower, and all damage goes to the master.
  `P.mpToPay()` is what someone can pay with: own MP first, then the familiar's while it touches them. It rests together with its master.
- **Instant Golem** is cast during the caster's turn, lasts six of the caster's rounds, and needs the class level in both Conjurer and Sorcerer. Undo restores the whole gear (`goods` in the snapshot).
- **Read as:** an Enhancing Item that has to be on every section takes one piece for each section, and each piece counts for the maximum. The advanced material is lost if any section was brought below 0 HP when the golem is destroyed.
  Enemies don't know your creatures' Weak Points. The app doesn't end a creature by itself: after a new day it only says that its 24 hours may be over.
- **By hand:** halving from a Quartz Disruptor, Sunstone Brilliance, and which single creature blocks enemies. The Skills of the creature say so.
- Fellows can't make any, as the book says. Named golem materials are Core gear, so they show without Epic Treasury.

## v0.8.80 — The Arena, first half
Fifth stage of the rulebook gaps; Scott approved the plan 2026-12-31, in two releases. Battle Mastery p. 178-192. The second half: the four recurring characters, and the special battlefields worked into the fight.
- **Switch:** Settings, Sword World, Extras. Per campaign, off by default. It needs Battle Mastery and Monstrous Lore and switches them on. Hidden without `extras.arena` in the private file, so an older data file changes nothing.
- **Data:** the match, `state.swPlay.arena`, and points, items and trophies, `pcs[].arena`, are **per campaign**. The tables are **shared**, in `extras.arena`. An older version ignores all of it. Shapes: top of `js/swarena.js`.
- **A match:** event (nothing happens until you go on, so that a Lucky Charm can still roll it again), opponents, battlefield, in or out, fight, rewards. Quests, Travel and Arena are tabs of one screen, shown when there is more than one.
- **The fight** has `arena`. What is used up or earns Dishonor Points there is kept in it, and only counted in `fought()` when the fight is closed, so Undo works. Changes by an event are ordinary reminders with numbers.
  Glory Items are offered as if they were gear (`usable()`, uid `arena:…`). Leaving a fight without counting goes back to the match before it.
- **Enemies by the book's table** (p. 182): `byTable()` rolls, `guide()` in `js/swtactics.js` says what is possible. It is a suggestion in the same box as personalities, which rest during such a fight. A switch in the match turns it off.
  The app can't read every skill: one without numbers is suggested by name to play by its text, and "strengthens allies" is recognised by words.
- **Rewards** go through End of session, filled in, with the XP for monsters and automatic failures.
- **Read as:** no backing out from 50 Dishonor Points on (one page says 50, another more than 50). The Feverish Battlefield pays on top of the rank's reward. An event's ×1.5 counts for the battlefield's points too, but not for a guest ticket.
  Fractions are rounded up. A match you back out of doesn't count towards the growth every second match. A boss's extra HP go to its main section. Without minions, the boss stands in front when it goes second, because somebody has to.
  Dishonor Points can always be paid off with Glory Points you have. The Dragon trophy needs the Eagle Lion's (the book names itself there). Potions are what the shop lists as such, plus the two drinks.
- **By hand:** the Warm-up Massage, the Dedicated Training Ground, coupons and tickets. With a data file older than 0.8.81's, also the characters' stories and what the Puddle, Magic Circles and Feverish battlefields do in the fight.

## v0.8.81 — The Arena, second half
Battle Mastery p. 183-192: the recurring characters and the special battlefields.
- **Data:** stories and lent items are **shared**, in `extras.arena.npcs` and `.lend`. How far each story is, `state.swPlay.arena.npc`, is **per campaign** and for the whole party. Without `npcs` in the data file the Arena works as in 0.8.80.
- **Stories:** a character's event shows only the next scene, and a scene is finished by winning. The bonus of a friendship is shown once it is earned. "Stories" on the Arena's page sets the count by hand, for matches played on paper.
  What a scene changes (opponents, rewards, backing out, a second fight) is numbers in the data file, read by `rules()`; the code knows the four people by id for their bonuses.
- **A second fight** keeps HP, MP and the battlefield; rewards for both come after it.
- **Lent gear** is in `build.gear` with `lent: true`, costs nothing and goes back after the match. When it blows up, that is part of the fight and Undo brings it back.
- **Battlefields:** `tide()` keeps the water's penalties on whoever stands in front and is run after every change to the fight. The lever is a minor action. The magic circle is rolled when a round ends. Excitement Points are counted on the fight, and a button adds what the app can't see (School Secrets).
- **Read as:** lent implements blow up on a casting roll of 4 or less (the book prints "4 or more", but the weapons' rule says less). Several reasons for double Dishonor Points still make it twice. The money for things blown up is paid for a win only.
  An ally in the fight attacks the enemy you picked, else the one with the least HP. Monsters open the drain when the water is worse for their side. An invitation you decline can come again.
- **By hand:** cheaper processing from a friend.

## v0.8.82 — The world in the Library
What ten rulebooks tell about the world, as four sections of the Library's World group: Gods, History and peoples, Regions and places, Famous people.
- **Data:** the texts are **shared**, in `extras.world.list`, private data file only. Without it the sections are hidden. `world` on an NPC or place card (the entry it was made from) is **per campaign**.
- **Books:** an entry holds one part per book and shows the parts of the books that are on. An entry with no such part is hidden.
- **Long texts** fold by heading. Both searches look through the whole text.
- **Links:** a god named in a character's faith or a place's details gets a button with the god's page, found by name (`godIn`). A god's page opens that god's spells. Race and class pages list what the world says about them.
- **Cards:** a famous person becomes an NPC (role, race, gender, age, a short note), a place becomes a place card, inside its region's card when you have one. The text stays in the Library, the card has a button to it. An entry makes one card per campaign.
- **Not in it:** maps and holy symbols, which are pictures. Books that disagree are shown one after another, not merged.

## v0.8.83 — Disgrace
Core Rulebook II p. 118-120 and III p. 100-102. Own switch in Settings, Sword World; off until you switch it on.
- **Data:** the switch, `state.swPlay.disgrace`, is **per campaign**. Disgrace and titles, `build.disgrace`, are on the character, so **per campaign** too. The marks, titles and their numbers are **shared**, in `extras.disgrace`, private data file only. Without it there is no switch. Off hides and stops everything; what was counted is kept.
- **Comes by itself:** a Renowned Item (it takes Reputation) that is sold, or "used up or lost" when it isn't something made to be used up. From the party bag it counts for whoever put it there. Undo takes it back.
- **By hand:** a rank lost, a rented mount lost or returned hurt, anything else. Handing an item to a friend is a loan and doesn't count; giving it away for good is added by hand. What a rank gave for free and no longer covers is by hand too.
- **Shops:** with a mark, the shop asks whether you buy through the Adventurers' Guild, since the rules limit it to the Guild's services. What comes on top is a ledger line of its own (`over`), so selling prices don't change. Rounded up. Mounts are the Riders' Guild's: only the Infamous Jockey fee counts there.
- **Rank:** `rank()` reads the ledger in order; a line with `rankTo` is a loss. A rank high enough keeps all of a mark's effects away, else none.
- **Paying:** general Disgrace one for one. A title is paid whole, the worst first, with the Disgrace of that title. A line and the ledger line it goes with disappear together.
- **Read as:** the numbers in the title table before the brackets are added each time, those in brackets are the sum. After the worst title nothing more is added.
- **Not in it:** the higher rent every session, prices of services and of work done later, the names a Guild may use instead, and Glory Ranks in Barbarous society.

## v0.8.84 — Any number by hand
Scott asked to be able to edit any stat on the sheet, money included.
- **Where:** tap a number on Profile, or "Change any number" below them for one window with everything: HP and MP now, money and rewards, abilities and their modifiers, maximums, defenses, Magic Power, every attack, skill checks, class levels, sections of the body. Money on Gear opens its own small window. The HP and MP pad has "Set HP" and "Set MP".
- **You type the total**, not a difference. `make()` in `js/swhand.js` finds the difference that gives it, also where the rules halve a number. That difference goes in `build.adj`, so gear and level-ups still count on top. New keys: `strMod` and so on, `part:<section>:hp|mp|eva|def`.
- **Money, reputation, XP, shards, growths, Work XP and rank** become a "Changed by hand" line in History, so removing the line undoes it. Soulscars get an entry with `hand: true`.
- **All or nothing:** one box that can't be read changes nothing and keeps the window open. An emptied box goes back to the rulebook's number.
- **Class levels** typed here skip the limits (race, XP, no going back) and use XP as the book has it, so XP can go below 0.
- **Not in it:** MP of a race that has none, numbers of a single weapon (✎ on Rolls), Full Move (always 3 × Movement).
- **Rhythm signs:** ⮭ and ⮯ are missing on iPad and looked the same there. `esc()` in `js/ui.js` shows ↑ and ↓ instead, everywhere, and the Library adds the names. The private data keeps the book's signs, so nothing needs importing.
- **Data (per campaign):** all of it is on the character. Older versions ignore the new keys.

## v0.8.85 — Rhythm
Core Rulebook II p. 100-109 and 230-232. A card for every Bard, on Rolls and in a fight, beside the ones for Geomancers and Tacticians. No switch of its own, like those two.
- **Counted apart:** Uplifting, Calming, Enchanting, each with − and ＋. From 0 up, no maximum, back to 0 when combat ends.
- **Play** on a learned song or Finale rolls Performance and does the rest: Base Rhythm, Extra Rhythm from the Flourish Value or on double 6s, nothing on double 1s. A Finale needs its cost, and the cost is gone also when the roll fails. A conditional song tells you when it has no effect yet; it looks at what earlier songs built up.
- **My next turn:** every kind goes down by 1, unless you played a song or a Finale since the last one or a pet carries a song on.
- **Pets** from level 3. The app counts songs joined today but doesn't block, since it doesn't know how many pets there are.
- **Instruments:** choose which one you play. −4 for those without a melody, Akane's Flute, Fabled Lute (say which one) and Horn of the Muse count. Maraca, flail, cymbal and String Bow in use get buttons for the Rhythm they make.
- **Read as:** the cost of a Finale is paid on an automatic failure, because the book says "immediately". "3 a day" is for each pet.
- **By hand:** resistance of the targets, damage of a Finale (its Power button), and Rhythm after Change Fate or Sword's Grace changed a roll.
- **Data (per campaign):** `build.now.field.rhy|song|finale|pet|said`, `build.now.pets`, `build.instrument`, `gear[].lute`. No new private data file.

## v0.8.86 — Material Cards
Core Rulebook III p. 108-113 and 190-198. A card for every Alchemist, on Rolls and in a fight. First of four releases that count what each class uses up; the others follow: Enhancer techniques, limited uses, ammunition.
- **Card case:** five colors by four ranks. Tap a number to buy (also from the party purse), add found ones, take away or undo a purchase. Cards are things in the gear, so money, handing over, selling and the party bag work as always.
- **Use** on a learned Evocation: how (Major, Minor, Combat Preparation, as its icons allow), which rank, how many targets. It shows what will be taken. Cards of the chosen rank go first, crude ones before bought ones, then better ones, because the lowest rank decides. A Major Action rolls the check; on an automatic failure the cards are lost. With too few cards you can still go on.
- **Counted:** Card Reduction, Distant Evocations, Combine Materials and Deluxe Materials while they last.
- **Crude cards:** from loot with a color in its data, one card from each piece, also out of the party bag. They sell for what the loot was worth.
- **Plain Material Cards** from the shop, a starting pack or treasure stay as they are until you choose color and rank, or roll the color.
- **Read as:** "None" in an Evocation's list means that rank can't be used. Card Reduction does nothing for an Evocation that takes one card of each of two colors. With Distant Evocations, a Touch Evocation takes its cards once for each target, like any other. Loot you typed in yourself can become any color.
- **By hand:** one Evocation a turn, what it does to the target, how long it lasts, and the curse Slipping Through Fingers.
- **Data (per campaign):** `gear[].custom.card`, `build.now.field.evo`. No new private data file.

## v0.8.87 — Gems in their cases
Scott asked for the Gem Case and the like to hold the gems themselves. Code: `js/swgems.js`, screens in `js/views/swfairy.js` (`gemPart`).
- **Gear screen:** something that holds gems shows its places. Tap an empty one to put a loose gem in, a filled one to set the element or take it out, or fill it in one go. Gems inside leave the list of items; the case shows their pictures and has a row of its own. A gem has its element in its name and six buttons to set it.
- **Places by the book:** Gem Case 4 (Core II p. 223), Snow, Moon, Flower Jewelry six different or two each of three (Battle Mastery p. 89), Shield of the Great Sacred Tree 6 (Daemon's Line p. 111).
- **Ornate Jewelry, unclear:** Core II p. 223 says "made with 6", p. 96 "can be equipped with 6". It still counts as having its six, of any level. A button makes it hold six of your own instead.
- **Only what is worn counts:** a gem works when it is worn, or inside something worn. Before, every loose gem counted as inside. Choosing the day's elements puts their gems in the case (`pack()`), and swaps out only what is in the way. The warning about gems has a button that does the same.
- **Going along:** giving a case away takes its gems along, and nobody's money changes. Sold, lost or undone, its gems stay behind as loose ones.
- **Data (per campaign):** `gear.in`, `gear.own`, `build.gemsIn`, explained at the top of `js/swgems.js`. Characters from before get their loose gems put in the case they wear, once (`settle()`). Older versions ignore the keys. No new private data file.

## Decisions
- Mythic tables (and Fate Check modifiers) are **user-supplied** (pasted from the user's own copy) so the code works with 1e or 2e and ships no copyrighted text.
  Exceptional thresholds default to the 1/5 rule (50% → 1–10 / 91–100) unless the pasted chart gives explicit triplets.
- Tarot meanings are original summaries of the common RWS-tradition readings.
- Re-draw the whole screen on change (simple). Drafts kept in `ui.drafts` so typing survives re-draws.
- Obsidian integration uses `obsidian://daily|new?…&append=true&content=…`. No plugin needed. The app switches to Obsidian when sending.

## Roadmap / ideas
- [ ] Apothecaria: upgrade changes locked to season start; Cute familiar draw-twice; Witch stage auto-advance option; reagent potency loss in the Shimmersnow fridge
- [ ] Expansion mini-games as one-tap card challenges (Wild Hunt fight, Colossus climb, Passing the Mist, Guisers vs Treats, fishing grid) if the generic counters + Cards screen feel too manual
- [x] Grid tables (v0.8.0)
### Next iteration (requested)
- [ ] Grid table type: enter column headers once, then rows as label + ranges; the app splits it into one table per row (UNE power/mood/bearing, Mythic fate chart)
- [ ] Device moves: export/import a single campaign via iCloud (exists: campaign menu → Export/Import). A plugin is optional later
- [ ] (Offered, not confirmed) "Choose focus" option for random events: pick a focus result instead of rolling it

- [ ] Mythic: NPC statistics questions, Adventure Crafter, prepared-adventure focus table
- [x] Card-keyed tables (v0.7.1)
- [x] **v0.7.3** Apothecaria play loop: per-campaign state (reputation/tier, silver, week/season, stock, tools, upgrades, familiar, unlocked
  locales, Witch clue stage), new patient draw (suit → patient type, rank → ailment), shopping list, forage track + timer ring, brew check + pay
- [x] **v0.7.4** Downtime (6-step timer, character time), Village services, upgrades (garden plots etc., seasonal yields), apprentices, familiars + skills (affect values), special items (Golem, Moonstone, Mimic, Tourist Map), festival prompts, patients as NPC cards, Obsidian note for the apothecary
- [ ] Apothecaria expansions (mostly more pasted data; any new rules as found); Apawthecaria (travel days, foraging hours, weight)
- [ ] Iron Valley tables; Shadowdark, Worlds Without Number, Traveller, Ars Magica packs as needed
- [ ] Imported "NPC relations / dialogue" GM guides as packs
- [ ] d66 / two-dice tables; roll N times / unique results; weighted list syntax
- [ ] Custom decks (user-defined card lists)
