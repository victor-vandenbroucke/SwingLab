/* SwingLab service worker: werkt offline na het eerste bezoek.
   Verhoog CACHE bij elke nieuwe versie zodat oude bestanden opgeruimd worden. */
const V = '279';
const CACHE = 'swinglab-v279';
// De 3D-spelers en kapsels (samen 4 MB, 2 MB onderweg) veranderen bijna nooit: ze worden pas bewaard als je ze nodig hebt, en blijven staan bij een nieuwe versie.
// Verandert er toch een .glb-bestand, verhoog dan dit nummer.
const VAST = 'swinglab-3d-2';
// Hetzelfde voor de foto's van de trofeeën (trofeeen/*.webp, samen 3 MB). Maak je ze opnieuw, verhoog dan dit nummer en de ?3 in trBeeld (index.html).
const TROF = 'swinglab-trofee-3';
// En voor de fotootjes in Jouw speler (speler/*.webp, samen 2,5 MB, ze laden pas als je ze ziet).
const SPEL = 'swinglab-speler-10';
// En voor de beelden van het laadscherm op de laptop (laad/*.webp). Maak je ze opnieuw, verhoog dan dit nummer.
const LAAD = 'swinglab-laad-2';
// De foto van je eigen racket, gemaakt op de telefoon zelf (zie racketfoto.js). Verandert het model of het licht, verhoog dan dit nummer hier en in RKFOTO.vak (index.html).
const RACKET = 'swinglab-racket-1';
const ASSETS = ['./', './index.html', './play.html', './tv.html', './privacy.html', './linkworx-kleur.png', './manifest.webmanifest', './taal.js?v=' + V, './taal-en.js?v=' + V, './taal-fr.js?v=' + V, './taal-es.js?v=' + V, './letters/archivo.css', './letters/archivo-latin.woff2', './letters/archivo-latin-ext.woff2', './letters/archivo-vietnamese.woff2', './peerjs.min.js', './three.min.js', './three-extra.js', './rackets3d.js', './rackets3d.js?v=' + V, './laadracket.js?v=' + V, './kleding3d.js?v=' + V, './kapsel3d.js?v=' + V, './gezicht3d.js?v=' + V, './uitpak3d.js?v=' + V, './racketfoto.html', './racketfoto.js', './trofeeen3d.js', './trofeekijk.js', './trofeeen/licht.webp', './spel.js?v=' + V, './sport-padel.js?v=' + V, './sport-tennis.js?v=' + V, './sport-pickleball.js?v=' + V, './supabase.js', './omweg.js', './config.js', './oud.js', './591.supabase.js',
  './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon-32.png'];

// Een nieuwe versie wacht tot de gebruiker in de app op "Activeren" tikt (zie index.html)
self.addEventListener('install', (e) => {
  // no-cache: vraag de server of het bestand nog klopt. Anders kon er na twee versies kort na elkaar een oud bestand in de nieuwe bewaarplaats komen
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'no-cache' })))));
});
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== VAST && k !== TROF && k !== SPEL && k !== LAAD && k !== RACKET).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // Pagina zelf: eerst online proberen (zodat updates meteen zichtbaar zijn), anders uit de cache
  if (req.mode === 'navigate') {
    // versie 244: enkel een goede pagina bewaren (geen foutpagina, geen inlogpagina van een wifi). Ligt de website even plat, dan de bewaarde pagina.
    // play.html?solo=1 en play.html?kijk=... zijn dezelfde pagina: zonder internet mag dat stuk na het vraagteken anders zijn
    const oud = () => caches.match(req).then((hit) => hit || caches.match(req, { ignoreSearch: true }));
    e.respondWith(fetch(req).then((res) => {
      if (res.ok && !res.redirected) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res.status >= 500 ? oud().then((hit) => hit || res) : res;
    }).catch(() => oud().then((hit) => hit || caches.match('./index.html'))));
    return;
  }
  // Supabase zelf nooit uit de cache, en config.js altijd vers ophalen (zodat aanpassingen meteen werken)
  const url = new URL(req.url);
  if (url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.workers.dev') || url.hostname.endsWith('.netlify.app')) return;   // je account en de omweg nooit uit de cache
  if (url.pathname.endsWith('/config.js') || url.pathname.endsWith('/omweg.js')) {   // instellingen altijd vers (een aangepast adres werkt meteen)
    e.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; }).catch(() => caches.match(req)));
    return;
  }
  // Rest (iconen, lettertype): eerst uit de cache, anders online ophalen en bewaren
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(url.pathname.endsWith('.glb') ? VAST : url.pathname.includes('/trofeeen/') ? TROF : url.pathname.includes('/speler/') ? SPEL : url.pathname.includes('/laad/') ? LAAD : CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
