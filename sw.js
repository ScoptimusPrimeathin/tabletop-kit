// =============================================================
// sw.js — service worker: makes the app work offline
// -------------------------------------------------------------
// On first visit the browser installs this worker, which downloads
// every file below into a cache. After that, every request is
// tried online first and falls back to the cache, so the app opens
// with no internet and also when the website is broken.
//
// IMPORTANT when updating the app: bump VERSION. That makes the
// browser fetch fresh copies of everything and delete the old cache.
// Settings shows this version too, so it is written only here.
// (Your saved data is in IndexedDB, not this cache, so it's safe.)
// =============================================================

const VERSION = 'tk-v0.8.87';

const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './css/themes.css',
  './js/app.js',
  './js/state.js',
  './js/store.js',
  './js/rng.js',
  './js/dice.js',
  './js/decks.js',
  './js/tables.js',
  './js/general.js',
  './js/jobs.js',
  './js/jobsw.js',
  './js/places.js',
  './js/placemaker.js',
  './js/placesw.js',
  './js/data/placemaker.js',
  './js/foes.js',
  './js/tune.js',
  './js/data/foes.js',
  './js/data/places.js',
  './js/log.js',
  './js/lonelog.js',
  './js/voices.js',
  './js/themes.js',
  './js/people.js',
  './js/recall.js',
  './js/search.js',
  './js/data/people.js',
  './js/obsidian.js',
  './js/views/send.js',
  './js/views/scenes.js',
  './js/views/looks.js',
  './js/views/people.js',
  './js/views/recall.js',
  './js/views/search.js',
  './js/views/swfavs.js',
  './js/views/composer.js',
  './js/mythic.js',
  './js/npcs.js',
  './js/apothecaria.js',
  './js/apobooks.js',
  './js/apoplay.js',
  './js/swordworld.js',
  './js/swchecks.js',
  './js/swhand.js',
  './js/swrhythm.js',
  './js/swcards.js',
  './js/swmonsters.js',
  './js/swbuilder.js',
  './js/swplay.js',
  './js/swlibrary.js',
  './js/swstory.js',
  './js/swextras.js',
  './js/swworld.js',
  './js/swdisgrace.js',
  './js/swquest.js',
  './js/swfight.js',
  './js/swswarm.js',
  './js/swtactics.js',
  './js/swrare.js',
  './js/swfate.js',
  './js/swfairy.js',
  './js/swgems.js',
  './js/swfellow.js',
  './js/swalong.js',
  './js/swdeclare.js',
  './js/swuse.js',
  './js/swloot.js',
  './js/swbag.js',
  './js/swshallow.js',
  './js/swtraps.js',
  './js/swarcane.js',
  './js/swplan.js',
  './js/swforms.js',
  './js/swfield.js',
  './js/swdaemon.js',
  './js/swabyss.js',
  './js/swupgrade.js',
  './js/swgm.js',
  './js/swcond.js',
  './js/swmade.js',
  './js/swarena.js',
  './js/swbooks.js',
  './js/swline.js',
  './js/swcity.js',
  './js/swprologue.js',
  './js/swschools.js',
  './js/games.js',
  './js/names.js',
  './js/letstalk.js',
  './js/une.js',
  './js/data/letstalk.js',
  './js/keepingcontact.js',
  './js/data/keepingcontact.js',
  './js/views/npcs.js',
  './js/views/places.js',
  './js/views/foes.js',
  './js/views/tune.js',
  './js/views/apothecaria.js',
  './js/views/apobooks.js',
  './js/views/apoplay.js',
  './js/views/swordworld.js',
  './js/views/swchecks.js',
  './js/views/swhand.js',
  './js/views/swdata.js',
  './js/views/swmonsters.js',
  './js/views/swbuilder.js',
  './js/views/swplay.js',
  './js/views/swlibrary.js',
  './js/views/swstory.js',
  './js/views/swextras.js',
  './js/views/swworld.js',
  './js/views/swdisgrace.js',
  './js/views/swquest.js',
  './js/views/swfight.js',
  './js/views/swswarm.js',
  './js/views/swtactics.js',
  './js/views/swrare.js',
  './js/views/swfate.js',
  './js/views/swfairy.js',
  './js/views/swfellow.js',
  './js/views/swalong.js',
  './js/views/swuse.js',
  './js/views/swloot.js',
  './js/views/swbag.js',
  './js/views/swgear.js',
  './js/views/swshallow.js',
  './js/views/swtraps.js',
  './js/views/swarcane.js',
  './js/views/swplan.js',
  './js/views/swforms.js',
  './js/views/swfield.js',
  './js/views/swcards.js',
  './js/views/swdaemon.js',
  './js/views/swabyss.js',
  './js/views/swupgrade.js',
  './js/views/swgm.js',
  './js/views/swcond.js',
  './js/views/swmade.js',
  './js/views/swarena.js',
  './js/views/swbooks.js',
  './js/views/swline.js',
  './js/views/swcity.js',
  './js/views/swprologue.js',
  './js/views/swschools.js',
  './js/views/swrolls.js',
  './js/views/swpc.js',
  './js/ui.js',
  './js/data/tarot.js',
  './js/data/examples.js',
  './js/data/general.js',
  './js/data/jobs.js',
  './js/views/dice.js',
  './js/views/cards.js',
  './js/views/tables.js',
  './js/views/mythic.js',
  './js/views/track.js',
  './js/views/jobs.js',
  './js/views/jobsw.js',
  './js/views/log.js',
  './js/views/wrapup.js',
  './js/views/settings.js',
  './js/views/campaigns.js',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

// Install: download everything into a new cache.
self.addEventListener('install', (event) => {
  // 'reload': straight from the server. The browser's own cache may still hold the last version.
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
  self.skipWaiting(); // start using the new version right away
});

// Activate: delete caches from older versions.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()));
});

// Fetch: NETWORK FIRST, cache as the fallback.
// When the server (or GitHub Pages) is reachable you always get the
// newest files. When it isn't (offline, server stopped) or it answers
// with an error page (site down, 404) the cached copy is used.
// Only "install" writes to the cache, so the saved copy is always one
// whole version: a mix of old and new files doesn't start (v0.8.70).
// A 3-second limit stops a bad connection from hanging the app. After
// one failure the next files come from the cache at once, or they would
// each wait their turn.
const LIMIT = 3000;
const REST = 15000;
let badUntil = 0;
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const saved = () => caches.match(req, { ignoreSearch: true });
    if (Date.now() < badUntil) { const hit = await saved(); if (hit) return hit; }
    try {
      const res = await Promise.race([
        fetch(req, { cache: 'no-cache' }), // ask the server, don't trust the browser's HTTP cache
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), LIMIT)),
      ]);
      if (res.ok) return res;
      return (await saved()) || res; // an error page: prefer our saved copy, if there is one
    } catch {
      badUntil = Date.now() + REST;
      return (await saved()) || Response.error();
    }
  })());
});
