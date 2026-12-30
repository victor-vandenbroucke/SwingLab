/* SwingLab: het spel op het grote scherm (versie 120). Wordt pas geladen als er een telefoon verbonden is.
   play.html = startpagina met de code en de verbinding, sport-*.js = wat bij een sport hoort, dit bestand = stadion, spelers, regels en ballen. */
(function () {
'use strict';
var START = window.SwingStart;

var SPORT_ACC = {}, COURTS = {}, BALL_K = {}, DRILLS = {}, VENUES = {}, SOUND = {}, TOSS = {}, FYS = {}, EFFECT = {}, SPORT_HEX = {};   /* versie 120: gevuld per sport uit sport-padel.js, sport-tennis.js of sport-pickleball.js */
function ACC() { var c = SPORT_ACC[S.sport] || SPORT_ACC.padel; return 'rgb(' + c.join(',') + ')'; }
function ACCA(a) { var c = SPORT_ACC[S.sport] || SPORT_ACC.padel; return 'rgba(' + c.join(',') + ',' + a + ')'; }
var LEVELS = { rustig: 2.0, normaal: 1.55, snel: 1.2 };
var BALLS = 20, G = 9.81, NET_MS = 30;
var WIN_PERFECT = 200, WIN_GOOD = 620;   // het blijft een spel: zeer ruime marges (te vroeg mag altijd: het spel wacht dan op de bal)
/* versie 121: hoe lang kun je na het raakmoment nog slaan? Zolang de bal binnen je bereik is en nog geen tweede keer gestuit heeft.
   Is hij voorbij, dan telt je slag niet meer. Komt hij bij padel terug van het glas, dan kun je hem weer raken.
   NA_MIN = altijd een kwart seconde speling voor wie net te laat zwaait (vraag van Victor), REIK = meter rond het raakpunt, NET_WACHT = zolang wachten we op een bericht dat onderweg is */
var NA_MIN = 250, REIK = 1.8, NET_WACHT = 600;
function nogRaakbaar(b, t) {
  if (t <= b.tContact + (b.dr && b.dr.type === 'serveown' ? 450 : NA_MIN)) return true;
  if (!b.baan) return false;
  var s = (t - b.t0 - balRem(b, t)) / 1000, tc = (b.tContact - b.t0) / 1000, k = b.baan.bounceTimes, eind = b.baan.pts.length * b.baan.dt;
  for (var i = 0; i < k.length; i++) if (k[i] > tc || i > 0) { eind = Math.min(eind, i > 0 ? k[i] : (k[i + 1] || eind)); break; }
  if (b.volley || s >= eind) return false;
  var p = langs(b.baan, s); return Math.hypot(p[0] - b.c[0], p[1] - b.c[1]) <= REIK && p[2] <= 2.6;
}
/* versie 276: wie een tikje te laat zwaait, sloeg een bal die al meters voorbij zijn speler was. Daarom vliegt een bal naar een speler met een gsm vanaf het raakmoment heel even trager
   (na 0,04 s nog 15 % van zijn snelheid, na 0,2 tot 0,3 s weer gewoon), zodat het racket hem nog raakt. balRem = hoeveel ms hij op tijdstip t al achterligt (hooguit 196). Alles wat met de vlucht van zo'n bal rekent, moet dit eraf trekken */
function balRem(b, t) {
  var q = b.vlug, vr = q ? (q.D - q.T) * clamp((t - q.t) / q.D, 0, 1) : 0;
  if (!b.rem) return vr; var x = Math.min(300, t - b.tContact); if (x <= 0) return vr;
  return vr + 0.85 * (x < 40 ? x * x / 80 : x < 200 ? x - 20 : x - 20 - (x - 200) * (x - 200) / 200);
}
/* versie 278 (vraag van Victor: geen vertraging als je slaat): zwaai je te vroeg, dan wachtte je slag vroeger op de bal, tot een halve seconde. Nu komt de bal naar je racket: hij vliegt het laatste stukje van zijn eigen baan (stuit en net inbegrepen) in enkele beelden.
   b.vlug = { t: vanaf wanneer, T: hoeveel ms vlucht er nog over was, D: in hoeveel ms hij die nu doet }. Zit in balRem, dus alles wat daarmee rekent klopt vanzelf. Enkel tussen je zwaai en het raken, de gewone vlucht blijft altijd echt */
function haalTijd(T) { return T <= 450 ? 0.2 * T : 90 + 0.45 * (T - 450); }
/* waar en wanneer raak je de bal het vlugst? t = moment op de gewone vlucht, D = hoeveel ms dat nu duurt. Je speler moet er ook geraken (0,6 m reiken en glijden, de rest lopen) */
function vlugRaak(b, mir, now, w, van) {
  var L = court().L, nY = L / 2, t1 = w && S.sport === 'pickleball' && b.baan && b.baan.bounceTimes.length ? b.t0 + b.baan.bounceTimes[0] * 1000 : 0, best = null, eind = Math.max(now, b.tContact);
  if (!w && b.dr && b.dr.type === 'serveown') van = Math.max(van || 0, b.tContact - (S.sport === 'tennis' ? 250 : 200));
  for (var t = now; ; t = Math.min(eind, t + 15)) {
    var p = ballPos(b, t), D = haalTijd(t - now), kan = t >= eind || !(t < (van || 0) || (mir ? L - p[1] : p[1]) > nY - (t < t1 ? 1.9 : 0.8) || p[2] > (w ? 2.7 : 3) || (w && p[2] < 0.3));
    if (best && D >= best.D) break;
    if (kan) {
      var lo = w ? Math.max(0, (loopNog(w, p) - 0.6) / 0.0065) : 0;   /* zoveel ms moet je speler nog lopen */
      if (lo <= t - now || t >= eind) { D = Math.min(t - now, Math.max(D, lo)); if (!best || D < best.D - 1) best = { t: t, D: D }; }
    }
    if (t >= eind) break;
  }
  return best;
}
/* het laatste moment waarop de bal nog te raken is (een keer berekend per bal) */
function laatsteKans(b) {
  if (b.laatste == null) { b.laatste = b.tContact + (b.dr && b.dr.type === 'serveown' ? 450 : NA_MIN); for (var t = b.tContact + 2500; t > b.laatste; t -= 20) if (nogRaakbaar(b, t)) { b.laatste = t; break; } }
  return b.laatste;
}
var WIN_K = { rustig: 1.2, normaal: 1.0, snel: 0.85 };
function winP() { return WIN_PERFECT * (WIN_K[S.level] || 1); }
function winG() { return WIN_GOOD * (WIN_K[S.level] || 1); }
/* volleys zijn makkelijker: een veel ruimere timing */
function isVolleyBall(b) { return !!b && !b.overhead && ((b.dr && b.dr.type === 'volley') || !!b.volley); }
function winFor(b) { return winG() * 3.6; }   // elke slag heel vergevingsgezind: de kleinste zwaai in de buurt van de bal is genoeg
function winPFor(b) { return winP() * 2.6; }
var REBOUND = { rustig: 9, normaal: 11, snel: 14 };          // km/u die de inkomende bal zelf meegeeft
var RACKET_SCALE = 2.5;                             // racket iets groter tekenen zodat je hem goed ziet

/* ---------- Trainingen per sport ----------
   type: ground (na een stuits), volley (zonder stuits), overhead (hoge bal boven je hoofd),
   glass (padel: via de achterwand), serve (service returneren), dink (zachte bal aan de kitchen).
   P = waar je staat (meter vanaf je eigen achterlijn). target = zone voor bonuspunten op de helft van de tegenstander
   (y: 0 = net, 1 = achterlijn; x: -1 = links, 1 = rechts). */
var LF = { rustig: 1.25, normaal: 1.0, snel: 0.8 }; // tempo: hoe lang ballen onderweg zijn

/* ---------- Toernooien en omgevingen ----------
   Elke ronde speel je op een willekeurige locatie van de gekozen sport. Alles is zelf gemaakt in 3D, naar voorbeeld van echte toernooien.
   licht: dag, goud, avond of hal, lucht: drie kleuren van boven naar de horizon, court/out: veld en vloer eromheen, stand/crowd: tribunes en publiek,
   accent: kleur van ledborden en licht, decor: wat er rond het veld staat (uitleg bij "velden en stadions"). */
var CROWD = ['#2c3e66', '#5a6b8f', '#d5d6da', '#8a3a38', '#c99a62', '#3d5c4b', '#f0efea', '#8a8fa0', '#24272e', '#4a7fa8', '#b8b2a2', '#d8d0c0', '#6b3f55', '#2f6d6a', '#e2e4e8', '#c25a3c'];
function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hashStr(s) { var x = 2166136261; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
var lastVenue = {};
/* de ondergrond bepaalt de stuit: gras laag en snel, gravel hoger en trager */
function BALL_R() { return S.sport === 'pickleball' ? 0.037 : 0.033; }
function pickVenue() {
  var list = VENUES[S.sport] || VENUES.padel, i;
  if (S.wantVenue) { var wv = list.filter(function (v) { return v.venue === S.wantVenue; })[0]; if (wv) { S.venue = wv; S.venueUsed = false; envCache.key = ''; lastVenue[S.sport] = wv; if (typeof setAmbience === 'function') setAmbience(); return; } }
  var eerst = START.eerste && START.eerste[S.sport];   /* versie 251: het veld dat op het laadscherm stond, een keer */
  if (eerst != null && list[eerst]) { i = eerst; START.eerste[S.sport] = null; }
  else do { i = Math.floor(Math.random() * list.length); } while (list.length > 1 && list[i] === lastVenue[S.sport]);
  lastVenue[S.sport] = list[i];
  S.venue = list[i]; S.venueUsed = false; envCache.key = '';
  if (typeof setAmbience === 'function') setAmbience();
}
function env() { return (S.venue && (VENUES[S.sport] || []).indexOf(S.venue) >= 0) ? S.venue : null; }
/* Arena-stijl zoals Victors voorbeeld: donkere hal, blauwe ledlijnen, ledpanelen, groot scherm, spots aan het plafond.
   Voor alle padellocaties met tribunes; binnen ook donker gemaakt, buiten blijft de lucht. */
var NEON = '#3d8dff';
function neonize(id) {
  [id].forEach(function (sp) {
    (VENUES[sp] || []).forEach(function (E) {
      if (!E.crowd) return;
      E.arena = true;
      // de eigen kleuren van elke locatie blijven: tribunes, vloer, lucht en accentkleur (de ledlijnen nemen de accentkleur over)
    });
  });
}
function accHex(E) { return E && /^#[0-9a-f]{6}$/i.test(E.accent || '') ? E.accent : NEON; }
/* SwingLab-logo (het app-icoon) als reclame op de borden */
var SL_LOGO = new Image(), SL_V = 0;
SL_LOGO.onload = function () { SL_V = 1; envCache.key = ''; if (G3 && G3.arena) G3.arena.key = ''; if (G3) G3.stadKey = ''; refreshScreen(); };
SL_LOGO.src = window.SWINGLAB_LOGO || 'icon-192.png';
function drawSL(c, x, y, s) {
  // logo in een afgerond vierkant (x, y = linksboven)
  var r = s * 0.22;
  c.save(); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + s, y, x + s, y + s, r); c.arcTo(x + s, y + s, x, y + s, r); c.arcTo(x, y + s, x, y, r); c.arcTo(x, y, x + s, y, r); c.closePath(); c.clip();
  if (SL_V) c.drawImage(SL_LOGO, x, y, s, s);
  else { c.fillStyle = '#B9E631'; c.fillRect(x, y, s, s); c.fillStyle = '#0b1222'; c.font = '900 ' + Math.round(s * 0.7) + 'px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('S', x + s / 2, y + s * 0.55); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; }
  c.restore();
}
/* SwingLab-reclame: logo met het woord SWINGLAB (x, y = linksonder), geeft de breedte terug */
function drawSLAd(c, x, y, h, col) {
  drawSL(c, x, y - h, h);
  c.fillStyle = col || '#ffffff'; c.font = '800 ' + Math.round(h * 0.56) + 'px system-ui, -apple-system, Segoe UI, sans-serif'; c.textBaseline = 'alphabetic';
  c.fillText('SWINGLAB', x + h * 1.2, y - h * 0.27);
  return h * 1.2 + c.measureText('SWINGLAB').width;
}
function slAdWidth(c, h) { c.font = '800 ' + Math.round(h * 0.56) + 'px system-ui, -apple-system, Segoe UI, sans-serif'; return h * 1.2 + c.measureText('SWINGLAB').width; }
/* versie 167: Linkworx altijd in zijn eigen kleuren (keuze van Victor), op een wit vlak want donkerblauw is op donker niet te lezen.
   lxTeken: alleen het logo, midden op x, ym; drawLX: met een wit vlak van hoogte h (x = links), breedte lxBreed(h) */
var LX_ASP = 1128 / 338, LX_WIT = '#f6f8fa';
function lxKlaar() { return logoImg('kleur').ok ? 1 : 0; }
function lxTeken(c, xm, ym, h) { var li = logoImg('kleur'), b = h * LX_ASP, d = h * 0.007; if (li.ok) { c.drawImage(li, xm - b / 2 - d, ym - h / 2, b, h); c.drawImage(li, xm - b / 2 + d, ym - h / 2, b, h); } }
function witVlak(c, x, y, b, h, r) { c.fillStyle = LX_WIT; c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + b, y, x + b, y + h, r); c.arcTo(x + b, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + b, y, r); c.closePath(); c.fill(); }
function lxBreed(h) { return h * (0.8 * LX_ASP + 0.36); }
function drawLX(c, x, ym, h) { var b = lxBreed(h); witVlak(c, x, ym - h / 2, b, h, h * 0.16); lxTeken(c, x + b / 2, ym, h * 0.8); return b; }
/* SwingLab en Linkworx naast elkaar in het midden, met een streepje ertussen */
function duoBreed(c, h) { return slAdWidth(c, h) + lxBreed(h * 1.22) + h * 1.1; }
function drawDuo(c, w, hh, h) { var a = slAdWidth(c, h), g = h * 0.55, x = (w - duoBreed(c, h)) / 2; drawSLAd(c, x, hh / 2 + h / 2, h); c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(x + a + g - 1.5, hh / 2 - h * 0.45, 3, h * 0.9); drawLX(c, x + a + g * 2, hh / 2, h * 1.22); }
function sportLabel() { return ({ padel: 'PADEL', tennis: 'TENNIS', pickleball: 'PICKLEBALL' })[S.sport] || 'PADEL'; }
/* eigen logo: een padelracket met gaatjes, met een woord ernaast (x, y = linksonder) */
function drawLogo(c, x, y, h, label, col, bg) {
  col = col || '#ffffff'; c.fillStyle = col;
  var kind = label === 'TENNIS' ? 'tennis' : label === 'PICKLEBALL' ? 'pickle' : 'padel';
  var cx = x + h * 0.36, cy = y - h * 0.6, rx = h * 0.3, ry = h * 0.36, r = h * 0.052;
  if (kind === 'padel') {
    for (var gy = -3; gy <= 3; gy++) for (var gx = -3; gx <= 3; gx++) {
      var px = cx + gx * h * 0.095, py = cy + gy * h * 0.1;
      if (((px - cx) / rx) * ((px - cx) / rx) + ((py - cy) / ry) * ((py - cy) / ry) <= 1) { c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill(); }
    }
    for (var hd = 1; hd <= 3; hd++) { c.beginPath(); c.arc(cx, cy + ry + hd * h * 0.1, r * (hd === 3 ? 1.15 : 0.95), 0, Math.PI * 2); c.fill(); }
  } else {
    // bal: tennis met naad, pickleball met gaatjes
    var R0 = h * 0.33, by = y - h * 0.5; c.beginPath(); c.arc(cx, by, R0, 0, Math.PI * 2); c.fill();
    c.fillStyle = bg || '#0b1222';
    if (kind === 'tennis') {
      c.lineWidth = h * 0.05; c.strokeStyle = bg || '#0b1222';
      c.beginPath(); c.arc(cx - R0 * 1.25, by, R0 * 0.95, -0.75, 0.75); c.stroke(); c.beginPath(); c.arc(cx + R0 * 1.25, by, R0 * 0.95, Math.PI - 0.75, Math.PI + 0.75); c.stroke();
    } else {
      [[0, 0], [-0.5, -0.3], [0.5, -0.3], [-0.5, 0.35], [0.5, 0.35], [0, -0.62], [0, 0.65]].forEach(function (q) { c.beginPath(); c.arc(cx + q[0] * R0, by + q[1] * R0, R0 * 0.14, 0, Math.PI * 2); c.fill(); });
    }
    c.fillStyle = col;
  }
  if (label) { c.font = 'italic 800 ' + Math.round(h * 0.62) + 'px system-ui, -apple-system, Segoe UI, sans-serif'; c.textBaseline = 'alphabetic'; c.fillText(label, x + h * 0.82, y - h * 0.24); }
  return h * 0.82 + (label ? c.measureText(label).width : 0);
}


/* versie 120: een sport opnemen zodra zijn bestand geladen is (bij de start, of als de gastheer van sport wisselt) */
function neemSport(id) {
  var d = START.SPORT[id]; if (!d || COURTS[id]) return;
  COURTS[id] = d.baan; SPORT_HEX[id] = d.kleur; SPORT_ACC[id] = d.acc; BALL_K[id] = d.bal; EFFECT[id] = d.effect; TOSS[id] = d.opslag;
  FYS[id] = d.fysica; SOUND[id] = d.geluid; DRILLS[id] = d.trainingen; VENUES[id] = d.banen;
  neonize(id);
}
var S = { phase: 'pair', sport: START.sport || 'padel', hand: 'right', level: 'normaal', drill: 'basis', demo: false };
Object.keys(START.SPORT).forEach(neemSport);
function drillList() { return DRILLS[S.sport] || DRILLS.padel; }
function drillDef(id) { var l = drillList(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return l[0]; }
function curDrill() { return drillDef(S.drill); }
var R = null;            // lopende ronde
var balls = [];          // alle ballen in beeld
var parts = [];          // vonkjes bij een raak
var conn = null;
var cv = document.getElementById('cv'), ctx = cv.getContext('2d');
var W = 0, H = 0, DPR = 1, CAM = { x: 0, y: -12, z: 7 };

function $(id) { return document.getElementById(id); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function court() { return COURTS[S.sport] || COURTS.padel; }
function SPORTNAME() { return court().name; }
function playerLine() {
  var t = '';
  if (S.player) t += ' · ' + START.kort(S.player);
  if (S.challenge) t += ' · uitdaging tegen ' + START.kort(String(S.challenge.vs || '')) + (S.challenge.target != null ? ': haal meer dan ' + S.challenge.target.toLocaleString('nl-BE') : ': zet een score neer');
  return t;
}

/* ---------- Scherm ---------- */
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize);
resize();

var camTarget = { y: -12, z: 7 };
function camFor(P) { var k = court().L / 20; return { y: -10 * k + (P - 1) * 0.85, z: 4.6 * k }; }
function setCamera() {
  var P = oefNu().y + 0.45;
  camTarget = camFor(P);
  CAM = { x: 0, y: camTarget.y, z: camTarget.z };
}
function proj(x, y, z) {
  var dy = Math.max(0.5, y - CAM.y), f = Math.min(H * 1.05, W * 0.6);
  return { x: W / 2 + (x - CAM.x) * f / dy, y: H * 0.3 - (z - CAM.z) * f / dy, s: f / dy };
}

/* ---------- Geluid ---------- */
var audio = null, noiseBuf = null;
function unlockAudio() {
  try {
    if (!audio) {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      audio = START.audio || new AC();
      noiseBuf = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.12), audio.sampleRate);
      var ch = noiseBuf.getChannelData(0);
      for (var i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    }
    if (audio.state === 'suspended') audio.resume();
  } catch (e) {}
  setAmbience();
}
/* Publiek: een zacht geroezemoes dat altijd doorloopt, en applaus na een mooie slag */
var amb = null;
var cheer = { until: 0, s: 1 };
function celebrate(strength) {
  cheer.until = performance.now() + 2600; cheer.s = strength || 1;
  if (typeof crowdCheer === 'function') crowdCheer(cheer.s);
  // gejoel: aanzwellend geruis bovenop het applaus
  if (audio) try {
    var len = Math.floor(audio.sampleRate * 1.8), buf = audio.createBuffer(1, len, audio.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    var src = audio.createBufferSource(), bp = audio.createBiquadFilter(), g = audio.createGain(), t = audio.currentTime;
    src.buffer = buf; bp.type = 'bandpass'; bp.Q.value = 1.4; bp.frequency.setValueAtTime(380, t); bp.frequency.linearRampToValueAtTime(820, t + 0.6); bp.frequency.linearRampToValueAtTime(520, t + 1.8);
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.32 * cheer.s, t + 0.25); g.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
    src.connect(bp); bp.connect(g); g.connect(audio.destination); src.start(t);
  } catch (e) {}
  applause(Math.min(1.4, 1 * cheer.s));
}
/* juichende fans: armen in de lucht en opspringen */
function setAmbience() {
  if (!audio) return;
  var E = env(), level = E ? (E.crowd || 0) * (E.outdoor ? 0.05 : 0.08) : 0;
  try {
    if (!amb) {
      var len = audio.sampleRate * 4, buf = audio.createBuffer(1, len, audio.sampleRate), d = buf.getChannelData(0), last = 0;
      for (var i = 0; i < len; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = last * 8 * (0.7 + 0.3 * Math.sin(i / audio.sampleRate * 1.3)); }
      var src = audio.createBufferSource(); src.buffer = buf; src.loop = true;
      var bp = audio.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 650; bp.Q.value = 0.5;
      var g = audio.createGain(); g.gain.value = 0;
      src.connect(bp); bp.connect(g); g.connect(audio.destination); src.start();
      amb = g;
    }
    amb.gain.setTargetAtTime(level, audio.currentTime, 0.8);
  } catch (e) {}
}
function applause(strength) {
  if (!audio || !noiseBuf) return;
  var E = env(); if (E && !E.crowd) return;
  var n = Math.round(25 + 50 * strength), t0 = audio.currentTime;
  for (var i = 0; i < n; i++) {
    var t = t0 + Math.random() * (0.6 + strength * 0.8), src = audio.createBufferSource(), bp = audio.createBiquadFilter(), g = audio.createGain();
    src.buffer = noiseBuf; bp.type = 'bandpass'; bp.frequency.value = 1200 + Math.random() * 1800; bp.Q.value = 1.2;
    var v = (0.04 + Math.random() * 0.05) * (0.6 + strength * 0.6) * (1 - (t - t0) / 1.8);
    g.gain.setValueAtTime(Math.max(0.001, v), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    src.connect(bp); bp.connect(g); g.connect(audio.destination); src.start(t); src.stop(t + 0.06);
  }
}
function tone(type, f0, f1, vol, dur, delay) {
  if (!audio) return;
  var t = audio.currentTime + (delay || 0), o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(freq, q, vol, dur) {
  if (!audio) return;
  var t = audio.currentTime, src = audio.createBufferSource(), bp = audio.createBiquadFilter(), g = audio.createGain();
  src.buffer = noiseBuf; bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(bp); bp.connect(g); g.connect(audio.destination); src.start(t); src.stop(t + dur + 0.02);
}
function playHit(strength) {
  mee('raak', strength || 1);
  var p = SOUND[S.sport] || SOUND.padel, s = clamp(strength || 1, 0.6, 1.3);
  noise(p.nf, p.nq, p.nv * s, p.nd); tone('sine', p.f0, p.f1, p.bv * s, p.bd);
}
function playBounce(vol) { noise(900, 1.5, 0.35 * vol, 0.03); tone('sine', 160, 90, 0.25 * vol, 0.05); }
function playPerfect() { mee('perfect'); tone('sine', 880, 880, 0.18, 0.12, 0.05); tone('sine', 1320, 1320, 0.16, 0.18, 0.13); }
function playGlass() { noise(500, 0.8, 0.5, 0.08); tone('sine', 110, 70, 0.35, 0.12); }
function playMiss() { tone('triangle', 220, 140, 0.12, 0.25); }
function playCount(last) { tone('sine', last ? 880 : 520, last ? 880 : 520, 0.2, last ? 0.3 : 0.12); }

/* ---------- Fases ---------- */
function setPhase(p) {
  S.phase = p; mee('fase', p);
  if (p === 'pair') document.body.removeAttribute('data-sport');   /* het codescherm heeft geen sportkleur */
  $('pair').hidden = p !== 'pair';
  if (START.fase) START.fase(p);   /* versie 253: de lobby is het laadscherm van play.html */
  $('countdown').hidden = p !== 'countdown';
  $('hud').hidden = !(p === 'play' || p === 'countdown');
  $('done').hidden = p !== 'done';
  $('demoHint').hidden = !(S.demo && p === 'play'); toonTelt();
  broadcast({ type: 'phase', phase: p });   /* versie 115: alle telefoons volgen dezelfde stand, niet alleen de gastheer */
}

function veldNaam() {
  var E = env();
  $('vTier').textContent = E && E.tier ? E.tier : ''; $('vTier').hidden = !E || !E.tier;
  $('vCity').textContent = E ? E.city + ', ' + E.land : '';
  $('vName').textContent = E ? E.venue : '';
}
function startCountdown() {
  if (MS && MS.winner != null) MS = null;
  $('pauseTimer').hidden = true; if (!MS) meeNieuw();
  if (!MS) { document.body.classList.remove('match'); $('matchBoard').hidden = true; $('done').querySelector('h1').textContent = 'Ronde klaar'; $('doneMiss').parentNode.hidden = false; }
  // de eerste ronde speelt op de locatie die al in beeld stond; pas daarna een nieuwe
  if (!env() || S.venueUsed) pickVenue();
  var tour = !S.venueUsed && startTour();   // eerste keer op deze locatie: een ronde door het stadion
  S.venueUsed = true;
  setCamera();
  if (MS) camTarget = camFor(1);
  veldNaam();
  balls = []; parts = [];
  R = { balls: 0, score: 0, streak: 0, perfect: 0, good: 0, miss: 0, outs: 0, best: 0, inc: null, nextLaunch: 0, lastJudge: 0, endAt: 0, pending: 0 };
  if (!MS) { oefVast = null; R.volg = oefPlan(R, 0); }
  updateHud();
  $('hudDrill').textContent = (env() ? env().city + ' · ' : '') + SPORTNAME() + ', ' + curDrill().name.toLowerCase() + playerLine();
  $('hudSpeed').textContent = ''; $('hudSpeedLbl').textContent = '';
  setPhase('countdown');
  var klaarT = 0, n = 3, nr = S.telNr = (S.telNr || 0) + 1;   /* versie 245: valt je gsm weg en start je opnieuw, dan stopt de vorige aftelling */
  $('countNum').textContent = ''; klaarZeg([]); wachtAf();
  /* versie 253: na Start in de lobby vliegt de camera meteen, en intussen neemt iedereen de wachthouding aan. Pas als het laadscherm open is, de vlucht voorbij is en iedereen klaarstaat, telt het af */
  function wachtAf() {
    if (S.phase !== 'countdown' || nr !== S.telNr) return;
    var nu = performance.now(), voor = !!(START.voor && START.voor()), mist = S.wachtOp ? wieMist() : [];
    if (voor && S.tour) S.tour.t0 = nu;
    if (!voor && !mist.length && !(S.tour && nu - S.tour.t0 < S.tour.dur - 200)) {
      var sm = schermMist(); klaarT = klaarT || nu;   /* versie 255: ook wachten op het eigen scherm van wie op afstand speelt, hooguit 25 seconden */
      if (sm.length && nu - klaarT < 25000) { klaarZeg([], 'Wachten op het scherm van ' + sm.map(function (q) { return q.name; }).join(' en ')); setTimeout(wachtAf, 60); return; }
      S.wachtOp = false; klaarZeg([]); runCount(); return;
    }
    klaarZeg(voor || S.tour && nu - S.tour.t0 < 900 ? [] : mist); setTimeout(wachtAf, 60);
  }
  function runCount() {
  $('countNum').textContent = n; playCount(false); mee('tel', n);
  var iv = setInterval(function () {
    n--;
    if (S.phase !== 'countdown' || nr !== S.telNr) { clearInterval(iv); return; }
    mee('tel', n); if (n > 0) { $('countNum').textContent = n; playCount(false); return; }
    clearInterval(iv); playCount(true);
    R.nextLaunch = performance.now() + 400;
    setPhase('play');
  }, 1000);
  }
}

function endRound() {
  var key = 'swinglab.tv.best.' + S.sport + '.' + S.level, prev = 0;
  try { prev = +localStorage.getItem(key) || 0; } catch (e) {}
  var rec = !S.demo && R.score > prev;
  if (rec) { try { localStorage.setItem(key, String(R.score)); } catch (e) {} }
  $('doneScore').textContent = R.score.toLocaleString('nl-BE');
  $('donePerfect').textContent = R.perfect; $('doneGood').textContent = R.good;
  $('doneMiss').textContent = R.miss; $('doneOut').textContent = R.outs; $('doneBest').textContent = R.best;
  $('doneRecord').hidden = !rec; $('doneRecord').textContent = 'Nieuw record';
  $('doneDrill').textContent = (env() ? env().city + ', ' + env().venue + '. ' : '') + SPORTNAME() + ', ' + curDrill().name.toLowerCase() + (S.challenge ? '. Uitdaging tegen ' + S.challenge.vs + (S.challenge.target != null ? (R.score > S.challenge.target ? ': gewonnen!' : R.score === S.challenge.target ? ': gelijkspel.' : ': verloren.') : ': je score is verstuurd.') : '');
  if (S.challenge) S.challenge = null; // een uitdaging telt voor één ronde
  $('doneAgain').textContent = S.demo ? 'Spatie: nog een ronde. 1 tot 5: andere training. Esc: stoppen.' : 'Zwaai om nog een ronde te spelen, of kies op je telefoon een andere training';
  R.endAt = performance.now();
  setPhase('done');
  send({ type: 'round', venue: env() ? env().city : '', drill: S.drill, score: R.score, perfect: R.perfect, good: R.good, miss: R.miss, outs: R.outs, best: R.best, balls: R.balls, record: rec });
}

/* ---------- Ballen ---------- */
function dist2(a, b) { return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }

/* Bouwt de baan van een inkomende bal als een reeks punten (lancering, stuits, wand, raakpunt).
   Tussen twee punten vliegt de bal in een rechte lijn over de grond en een paraboolboog in de hoogte. */
function makeIncoming(pl, now) {
  var dr = pl.dr, side = pl.side, c = court(), L = c.L, nY = L / 2, hw = c.Wd / 2, lf = LF[S.level] || 1, fo = feedOrigin(), q = slagPlek(pl.slag), los = function (m) { return (Math.random() * 2 - 1) * m; };
  /* waar je de bal raakt: op armlengte van waar je speler al staat. Elke bal een klein beetje anders, zoals bij een echte trainer */
  var doel = [pl.x + side * Math.abs(q[0]) + los(0.13), pl.y + q[1] + los(0.08), slagHoogte(pl.slag)];
  function klaar(o) {
    o.kind = 'in'; o.dr = dr; o.side = side; o.anySide = dr.type === 'serveown' || dr.type === 'overhead'; o.rem = dr.type !== 'serveown'; o.t0 = now; o.evIdx = 1; o.fromTrainer = !!fo; o.tContact = now + o.Tf * 1000; o.judged = o.wrong = false; o.cand = null;
    o.plan = pl; o.slag = pl.slag; o.sta = [o.c[0] - side * Math.abs(q[0]), o.c[1] - q[1]]; return o;
  }
  if (dr.type === 'serveown') {
    /* je eigen opslag: de bal gaat uit je vrije hand omhoog (tennis) of je laat hem stuiten (padel, pickleball) */
    var van0 = opslagHand(pl.x, pl.y), wps; doel[0] = pl.x + side * Math.abs(q[0]); doel[1] = pl.y + q[1];
    if (S.sport === 'tennis') wps = [{ p: van0, kind: '', t: 0 }, { p: [doel[0], doel[1], 2.55], kind: '', t: 1.05 * lf }];
    else wps = [{ p: van0, kind: '', t: 0 }, { p: [van0[0] + (doel[0] - van0[0]) * 0.4, van0[1] + (doel[1] - van0[1]) * 0.4, 0], kind: 'ground', t: 0.313 }, { p: [doel[0], doel[1], 0.8], kind: '', t: 0.313 + 0.45 * lf }];
    for (var i = 0; i < wps.length - 1; i++) { var T = wps[i + 1].t - wps[i].t; wps[i].vz = (wps[i + 1].p[2] - wps[i].p[2] + G / 2 * T * T) / T; }
    return klaar({ opgooi: S.sport === 'tennis', Tf: wps[wps.length - 1].t, wps: wps, c: wps[wps.length - 1].p.slice() });
  }
  /* versie 240: de trainer speelt een echte bal die precies op die plek uitkomt. Volley en lob gaan rechtstreeks, de andere ballen botsen eerst */
  var rx = los(hw * 0.3), van = dr.type === 'overhead' ? [rx, L - 2, 0.8] : dr.type === 'serve' ? [-0.8, L + 0.3, 2.6] : dr.type === 'dink' ? [rx * 0.6, nY + 2.0, 0.6] : [rx, L - 1.5, 1.0];
  if (fo) van = fo.slice();
  var vp = [-van[0], L - van[1], van[2]], cp = [-doel[0], L - doel[1], doel[2]], N = null, n;
  if (dr.type === 'volley' || dr.type === 'overhead') {
    var Tv = (dr.type === 'overhead' ? { padel: 1.4, tennis: 1.45, pickleball: 1.3 } : { padel: 0.86, tennis: 0.92, pickleball: 0.78 })[S.sport] * (1 + (lf - 1) * 0.6) * (1 + los(0.04));
    for (n = 0; n < 7 && !N; n++, Tv *= 1.07) { N = baanNaar(vp, [(cp[0] - vp[0]) / Tv, (cp[1] - vp[1]) / Tv, (cp[2] - vp[2]) / Tv + G / 2 * Tv], [0, 0, 0], Tv, cp); if (N && (N.bounceTimes[0] < N.Tn || N.netClear == null || N.netClear < 0.2)) N = null; }
  } else {
    var glas = dr.type === 'glass', snel = { padel: 54, tennis: 74, pickleball: 44 }[S.sport] / lf * (1 + los(0.04)), P = doel[1];
    var K = { glass: { v: [1, 0.85], d: [2, 2.8, 3.6, 4.4], h: [0.3] }, serve: { v: [1.35, 1.15], d: [nY - 6.1, nY - 5.4, nY - 4.6], h: [0.2] }, 'short': { v: [0.6], d: [P + 0.7, P + 1.2, P + 1.7], h: [0.3, 0.8] }, dink: { v: [0.5], d: [P + 0.8, P + 1.2, P + 1.6], h: [0.12, 0.35] } }[dr.type] || { v: [0.95, 0.75], d: [P + 2, P + 3.2, P + 4.4, P + 5.6], h: [0.35, 1] };
    var az = Math.atan2(cp[0] - vp[0], (glas ? 2 * L - cp[1] : cp[1]) - vp[1]) * 180 / Math.PI, best = null, bc = 1e9;
    K.v.forEach(function (kv) { K.h.forEach(function (kh) { K.d.forEach(function (dy) {
      var sim = mik(vp, az, L - clamp(dy, 0.4, nY - 0.5), snel * kv, { rpm: dr.type === 'dink' ? 0 : 200, max: 900, vrij: kh }); if (sim.outcome !== 'in') return;
      var t1 = sim.bounceTimes[0], t2 = sim.bounceTimes[1] || 9, tg = sim.wallHits.length ? sim.wallHits[0].t : 9;
      for (var i = Math.ceil(t1 / sim.dt) + 6; i < sim.pts.length - 1; i += 2) {
        var t = i * sim.dt, s = sim.pts[i]; if (t > t2 - 0.03) break; if (glas ? t < tg + 0.05 : t > tg) continue;
        var k = Math.abs(s[2] - cp[2]) * 1.5 + Math.abs(s[1] - cp[1]) * 0.8 + (t - t1) * 0.3; if (k < bc) { bc = k; best = { sim: sim, t: t }; }
      }
    }); }); });
    if (best) {
      var e = best.sim.el * Math.PI / 180, a = best.sim.az * Math.PI / 180, w = best.sim.rpm * RPM, v0 = [best.sim.v * Math.cos(e) * Math.sin(a), best.sim.v * Math.cos(e) * Math.cos(a), best.sim.v * Math.sin(e)];
      N = baanNaar(vp, v0, [-w * Math.cos(a), w * Math.sin(a), 0], best.t, cp);
      if (N && !(N.outcome === 'in' && N.netClear > 0.05 && N.bounceTimes[0] < N.Tn - 0.04 && !(N.bounceTimes[1] < N.Tn) && (N.wallHits.length && N.wallHits[0].t < N.Tn) === glas)) N = null;
      if (!N) { N = best.sim; N.Tn = best.t; }   /* precies daar lukt niet: dan de mooiste bal in de buurt, en je speler zet een stapje */
    }
  }
  if (!N) { N = mik(vp, 0, L - Math.max(2, doel[1]), { padel: 54, tennis: 74, pickleball: 44 }[S.sport], {}); N.Tn = (N.bounceTimes[0] || 1) + 0.3; }
  var sp = spiegel(N); return klaar({ baan: sp, Tf: N.Tn, wps: baanPunten(sp, N.Tn), c: langs(sp, N.Tn) });
}
/* de baan die na T seconden door c gaat: telkens het verschil bijsturen (ook na een bots of het glas). Geeft null als het niet lukt */
function baanNaar(p, v, w, T, c) {
  var s, q, f = function (y, z, max) { s = vlucht(p, [v[0], v[1] + y, v[2] + z], w, max || T + 0.05, true); return langs(s, T); };
  for (var n = 0; n < 8; n++) {
    q = f(0, 0); var ex = c[0] - q[0], ey = c[1] - q[1], ez = c[2] - q[2]; if (Math.abs(ex) + Math.abs(ey) + Math.abs(ez) < 0.02) break; if (n === 7) return null;
    var a = f(0.12, 0), b = f(0, 0.12), yy = (a[1] - q[1]) / 0.12, zy = (a[2] - q[2]) / 0.12, yz = (b[1] - q[1]) / 0.12, zz = (b[2] - q[2]) / 0.12, det = yy * zz - yz * zy; if (Math.abs(det) < 1e-4) return null;
    v = [v[0] + ex / T, v[1] + clamp((ey * zz - ez * yz) / det, -1.5, 1.5), v[2] + clamp((ez * yy - ey * zy) / det, -1.5, 1.5)];
  }
  f(0, 0, 5); s.Tn = T; s.v = Math.hypot(v[0], v[1], v[2]); return s;
}

/* ---------- versie 240: hoe een training verloopt ----------
   Vraag van Victor: je speler mag niet zelf kiezen of nog naar zijn plek moeten lopen, en de ballen moeten goed gegeven worden.
   Voor elke bal staat vooraf een plan vast (R.volg): welke oefening, welke kant, welke slag en waar je speler staat. Hij gaat daar meteen na de vorige bal heen,
   en de trainer geeft pas aan als hij er staat (oefTik). Tijdens de bal verandert er niets meer aan de slag. */
var OEFY = { ground: { padel: 1.5, tennis: -0.6, pickleball: -0.4 }, serve: { tennis: -0.9 }, serveown: { padel: 1.9, tennis: -0.3, pickleball: -0.45 } };
function oefY(dr) { var y = (OEFY[dr.type] || {})[S.sport]; return y == null ? (dr.P || 1) - 0.45 : y; }
function slagHoogte(k) { var T = SLAG[S.sport + '_' + k] || SLAG[k] || SLAG.fh, A = T.k[T.c], n = v3norm([A[3], A[4], A[5]]); return A[2] + n[2] * (BLAD[S.sport] || 0.3); }
/* de bal in je vrije hand, klaar voor je opslag */
function opslagHand(x, y) { return [x + 0.06 * (S.hand === 'left' ? -1 : 1), y + 0.4, S.sport === 'tennis' ? 1.25 : 0.95]; }
/* de mix: een stuk vanaf achter, een korte bal, een stuk aan het net, en dan opnieuw. Zo loop je zoals in een echt punt, en niet na elke bal heen en weer */
function oefMix(Q, i) {
  if (!Q.mix || Q.mix.sport !== S.sport) {
    var nY = court().L / 2, A = [], N = [], K = [], u = []; drillList().forEach(function (d) { if (d.type === 'short') K.push(d); else if (['mix', 'serveown', 'serve'].indexOf(d.type) < 0) (d.P < nY * 0.45 ? A : N).push(d); });
    var blok = function (l, n) { var z = [], v = null; for (var j = 0; j < n; j++) { if (!z.length) { z = l.slice().sort(function () { return Math.random() - 0.5; }); if (z.length > 1 && z[0] === v) z.reverse(); } v = z.shift(); u.push(v); } };
    while (u.length < BALLS) { blok(A, 4); blok(K, 1); blok(N, 5); } Q.mix = u; Q.mix.sport = S.sport;
  }
  return Q.mix[i % Q.mix.length];
}
function oefPlan(Q, i) {
  var dr = curDrill(), fh = sideFor('fh'), x = 0, l = Q.kant || (Q.kant = []), side, dicht = false; if (dr.type === 'mix') dr = oefMix(Q, i);
  side = Math.random() < 0.5 ? -1 : 1; if (l.length > 1 && l[l.length - 1] === side && l[l.length - 2] === side) side = -side;   /* niet 3x dezelfde kant */
  if (dr.type === 'serveown') { side = fh; x = (i < BALLS / 2 ? 1 : -1) * Math.min(court().Wd / 2, 4.115) * 0.4; }   /* eerst een reeks van rechts, dan een reeks van links */
  else if (dr.type === 'overhead') { side = fh; dicht = S.sport === 'padel' && curDrill().type === 'overhead' && i >= BALLS / 2; }   /* versie 261: eerst bandeja's, dan een reeks vlak bij het net: van daar kan een harde smash het veld uit */
  else { l.push(side); if (dr.type === 'serve') x = 1.8; }
  var tk = side === fh ? 'fh' : 'bh', slag = dr.type === 'serveown' ? OPSLAG[S.sport] : dr.type === 'overhead' ? (S.sport === 'padel' && !dicht ? 'band' : 'over') : ({ volley: 'v', glass: 'g', dink: 'd' }[dr.type] || '') + tk;
  return { drill: S.drill, sport: S.sport, hand: S.hand, dr: dr, side: side, slag: slag, x: x, y: dicht ? court().L / 2 - 3.4 : oefY(dr) };
}
var oefVast = null;
function oefGeldig(pl) { return pl && pl.drill === S.drill && pl.sport === S.sport && pl.hand === S.hand; }
/* het plan van nu: de bal die komt, de volgende bal, of (voor de ronde begint) waar je straks begint */
function oefNu() {
  if (R && !MS && (S.phase === 'play' || S.phase === 'countdown')) { if (R.inc && !R.inc.judged && R.inc.plan) return R.inc.plan; if (oefGeldig(R.volg)) return R.volg; if (R.inc && R.inc.plan) return R.inc.plan; }
  if (!oefGeldig(oefVast)) oefVast = oefPlan({}, 0); return oefVast;
}
function oefTik(now) {
  if (R.balls >= BALLS || (R.inc && !R.inc.judged)) return;
  if (!oefGeldig(R.volg)) { R.volg = oefPlan(R, R.balls); R.volgT = now; R.klaarT = 0; } if (!R.volgT) R.volgT = now;
  if (R.klaarT) return;
  var own = R.volg.dr.type === 'serveown', voor = own ? 850 : TRAINER.on ? FEED.voor : 0, staat = !trainW || S.demo || (dist2([trainW.x, trainW.y], [inCageXT(R.volg.x), R.volg.y]) < 0.35 && (trainW.spd || 0) < 0.7);
  R.nextLaunch = Math.max(R.nextLaunch, now + voor);
  if ((staat && (own || !TRAINER.on || TRAINER.arrived)) || now - R.volgT > 9000) R.klaarT = now;
}
function losBal(p, now) { return { kind: 'out', held: true, sim: { pts: [p], dt: 1, bounceTimes: [], wallHits: [], outcome: 'in', tEvent: 99, apex: 1 }, tr: now, bounceIdx: 0, dr: { type: 'ground' } }; }
/* een bal die iemand vasthoudt: tonen op p, of weghalen als p leeg is */
function toonVast(naam, p, now, los) {
  var b = R && R[naam]; if (!p) { if (b) { balls = balls.filter(function (x) { return x !== b; }); R[naam] = null; } return; }
  if (!b) { b = R[naam] = losBal(p, now); balls.push(b); } b.sim.pts[0] = p; b.los = !!los;
}

function launchBall(now) {
  var pl = oefGeldig(R.volg) ? R.volg : oefPlan(R, R.balls), b = makeIncoming(pl, now); R.volg = null; R.volgT = R.klaarT = 0;
  toonVast('aan', null); toonVast('vast', null);
  camTarget = camFor(pl.y + 0.45);
  balls.push(b);
  R.inc = b; R.balls++;
  $('hudSpeed').textContent = ''; $('hudSpeedLbl').textContent = '';   /* versie 115: niet de snelheid van de vorige bal */
  R.nextLaunch = b.tContact + 1150;
  updateHud();
}

/* versie 240: opgooien zoals een mens: de eerste kwart seconde draagt je hand de bal omhoog, dan laat ze los. T = moment van de slag (s), z1 = hoogte op dat moment */
var OPDRAAG = 0.25;
function opgooi(t, T, z1) { var u0 = T - OPDRAAG, v = (z1 - 1.25 + G / 2 * u0 * u0) / (OPDRAAG / 2 + u0), u = t - OPDRAAG; return t <= 0 ? 1.25 : u < 0 ? 1.25 + v * t * t / (2 * OPDRAAG) : 1.25 + v * OPDRAAG / 2 + v * u - G / 2 * u * u; }
function tossPos(b, now) {
  var t = (now - b.tossT0 - balRem(b, now)) / 1000, p0 = b.sim.pts[0];
  /* versie 194: slaat de computer op, dan gaat de bal opzij naar de plek waar het racket hem raakt */
  var px = p0[0], py = p0[1], nr = b.naar; if (nr) { var kn = clamp(t * 1000 / TOSS[S.sport].ideal, 0, 1); px += (nr[0] - px) * kn; py += (nr[1] - py) * kn; }
  if (S.sport === 'tennis') { var z = opgooi(t, TOSS.tennis.ideal / 1000, 2.55); return [px, py, Math.max(0.03, z)]; }   /* versie 194: omhoog tot 2,85 m, en op het slagmoment op 2,55 m. Vroeger was hij dan al gezakt tot 1,7 m en sprong hij omhoog */
  /* padel en pickleball: de bal licht naar beneden duwen, één stuit, en weer omhoog tot bijna je heup (0,86 m). Vroeger kwam hij maar 37 cm hoog */
  var tb = 0.313, z2;
  if (t < tb) z2 = 0.95 - 1.5 * t - 4.9 * t * t; else { var u = t - tb; z2 = 4.1 * u - 4.9 * u * u; }
  z2 = Math.max(0.03, z2);
  return [px, py, z2];
}
/* versie 255, enkel op een tweede scherm: wachtOp = de computer raakt de bal nu, zijn slag is nog onderweg. glij = een slag die iets te laat binnenkomt schuift in 130 ms op zijn plaats in plaats van te springen */
function ballPos(b, now) {
  var g = b.glij, p, u;
  if (b.wachtOp && now > b.wachtOp) {
    if (now < b.wachtOp + 170) return balPlek(b, b.wachtOp);
    p = balPlek(b, b.wachtOp); u = balPlek(b, now); b.wachtOp = 0; g = b.glij = { t: now, d: [p[0] - u[0], p[1] - u[1], p[2] - u[2]] };
  }
  p = balPlek(b, now); if (!g) return p;
  u = clamp(1 - (now - g.t) / 130, 0, 1); if (!u) { b.glij = null; return p; }
  u *= u; return [p[0] + g.d[0] * u, p[1] + g.d[1] * u, Math.max(0.03, p[2] + g.d[2] * u)];
}
function balPlek(b, now) {
  if (b.tossT0) return tossPos(b, now);
  if (b.kind === 'in') {
    if (b.baan) return langs(b.baan, (now - b.t0 - balRem(b, now)) / 1000);
    var t = (now - b.t0 - balRem(b, now)) / 1000, w = b.wps, i = 0;
    while (i < w.length - 2 && t > w[i + 1].t) i++;
    var a = w[i], e = w[i + 1], T = e.t - a.t, u = t - a.t;
    var x = a.p[0] + (e.p[0] - a.p[0]) * u / T, y = a.p[1] + (e.p[1] - a.p[1]) * u / T;
    var z = b.opgooi ? opgooi(t, b.Tf, b.c[2]) : a.p[2] + a.vz * u - G / 2 * u * u;
    if (z < 0) z = -z * 0.3; // na het raakpunt gemist: zacht nastuitsen
    var Cg = court();
    if (Cg.glass) {
      // gemist bij padel: de bal kaatst terug van het glas, hij gaat er nooit door
      var W2 = Cg.Wd / 2 - 0.04;
      if (y < 0.04) y = 0.04 + (0.04 - y) * 0.55;
      if (y > Cg.L - 0.04) y = Cg.L - 0.04 - (y - Cg.L + 0.04) * 0.55;
      if (x > W2) x = W2 - (x - W2) * 0.55; else if (x < -W2) x = -W2 + (-W2 - x) * 0.55;
    }
    return [x, y, z];
  }
  // terugslag: volg de vooraf berekende baan
  // het beeld kan een fractie vroeger getekend worden dan het moment van de slag: nooit vóór het begin van de baan
  var pts = b.sim.pts, f = Math.max(0, (now - b.tr - balRem(b, now)) / 1000 / b.sim.dt), i = Math.floor(f);
  if (i >= pts.length - 1) return pts[pts.length - 1].slice();
  var a = pts[i], c = pts[i + 1], u3 = f - i;
  return [a[0] + (c[0] - a[0]) * u3, a[1] + (c[1] - a[1]) * u3, a[2] + (c[2] - a[2]) * u3];
}

/* ---------- Balfysica van je terugslag ----------
   Zwaartekracht, luchtweerstand, het net, stuitsen en bij padel de glazen wanden.
   Uitkomst: 'in', 'out' (uit of rechtstreeks tegen het glas) of 'net' (in het net of te kort). */
/* ---------- Balfysica (versie 119) ----------
   Eén rekenkern voor alles: jouw slagen, de bots, de opslag, het glas en de training. Tijd en zwaartekracht zijn echt (9,81 m/s²).
   Krachten in de lucht: zwaartekracht, luchtweerstand (cd) en effect (Magnus: topspin duwt omlaag, slice houdt de bal in de lucht).
   Gemeten waarden: tennisbal cd 0,51 en 58 g (Cross en Lindsey 2013), pickleball cd 0,33 (Lindsey en Cross 2025), padelbal volgens de FIP-regels (56-59,4 g, 135-145 cm terug na 2,54 m).
   e = hoeveel snelheid een bal loodrecht op de vloer behoudt, mu = wrijving. Bij pickleball volgt e uit de regels (81 cm terug na 198 cm). */
var ONDERGROND = { grass: { e: 0.7, mu: 0.52 }, clay: { e: 0.79, mu: 0.75 }, hard: { e: 0.76, mu: 0.6 } };
var RPM = Math.PI / 30;
function fys() {
  var f = FYS[S.sport] || FYS.padel, o = S.sport === 'tennis' ? (ONDERGROND[surfaceType(env())] || ONDERGROND.hard) : f, q = 0.5 * 1.204 * Math.PI * f.r * f.r / f.m;
  return { r: f.r, a: f.a, e: o.e, mu: o.mu, ge: f.ge, gmu: f.gmu, kd: q * f.cd, kl: q * f.cl };
}
/* stuit op een vlak met normaal n: terugkaatsen, en wrijving die vaart en draaiing uitwisselt (glijden of rollen) */
function stuit(v, w, n, F, e, mu) {
  var vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; if (vn >= 0) return;
  var c = [-F.r * n[0], -F.r * n[1], -F.r * n[2]], u = [v[0] - vn * n[0] + w[1] * c[2] - w[2] * c[1], v[1] - vn * n[1] + w[2] * c[0] - w[0] * c[2], v[2] - vn * n[2] + w[0] * c[1] - w[1] * c[0]];
  var ul = Math.sqrt(u[0] * u[0] + u[1] * u[1] + u[2] * u[2]), J = Math.min(mu * (1 + e) * -vn, ul * F.a / (1 + F.a)), k = ul > 1e-6 ? -J / ul : 0, j = [u[0] * k, u[1] * k, u[2] * k], I = F.a * F.r * F.r;
  for (var i = 0; i < 3; i++) v[i] += j[i] - (1 + e) * vn * n[i];
  w[0] += (c[1] * j[2] - c[2] * j[1]) / I; w[1] += (c[2] * j[0] - c[0] * j[2]) / I; w[2] += (c[0] * j[1] - c[1] * j[0]) / I;
}
/* versnelling in de lucht */
function luchtA(v, w, F, uit) {
  var s = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]), wl = Math.sqrt(w[0] * w[0] + w[1] * w[1] + w[2] * w[2]), k = -F.kd * s;
  uit[0] = k * v[0]; uit[1] = k * v[1]; uit[2] = k * v[2] - G;
  if (wl > 1 && s > 0.5) { var L = F.kl * s / (2 + s / (F.r * wl)) / wl; uit[0] += L * (w[1] * v[2] - w[2] * v[1]); uit[1] += L * (w[2] * v[0] - w[0] * v[2]); uit[2] += L * (w[0] * v[1] - w[1] * v[0]); }
}
/* de volledige vlucht: net, stuiten, glas en gaas. slag = true: geslagen vanaf de eigen helft naar +y, dan bepaalt hij ook in, uit of net */
var STUITMEER = 1;   /* versie 261: enkel in smashUit even hoger, voor de eerste stuit van een heel harde smash naar beneden */
function vlucht(p0, v0, w0, maxT, slag) {
  var c = court(), F = fys(), L = c.L, nY = L / 2, W2 = c.Wd / 2, hw = (MS && MS.hwIn) || W2, dt = 1 / 240, t = 0;
  var p = [p0[0], p0[1], Math.max(F.r, p0[2])], v = v0.slice(), w = w0.slice(), a = [0, 0, 0], vm = [0, 0, 0];
  var pts = [p.slice()], bounces = 0, bounceTimes = [], wallHits = [], apex = p[2], land = null, outcome = null, tEvent = 0, netX = null, tNet = 0, netClear = null, netHit = false, netZ = 0, netD = 0, PX = paalX(), uitT = null;
  function einde(o) { if (!outcome) { outcome = o; tEvent = t; } }
  for (var i = 1; t < maxT; i++) {
    luchtA(v, w, F, a); vm[0] = v[0] + a[0] * dt / 2; vm[1] = v[1] + a[1] * dt / 2; vm[2] = v[2] + a[2] * dt / 2;   // midpunt: nauwkeurig genoeg
    luchtA(vm, w, F, a);
    var px = p[0], py = p[1], pz = p[2];
    p[0] += vm[0] * dt; p[1] += vm[1] * dt; p[2] += vm[2] * dt; v[0] += a[0] * dt; v[1] += a[1] * dt; v[2] += a[2] * dt; t += dt;
    if (p[2] > apex) apex = p[2];
    if (((py - nY) * (p[1] - nY) < 0 || (py < nY && p[1] === nY)) && Math.abs(p[0]) < PX) {
      if (slag && netClear == null) netClear = p[2] - netTop(p[0]);
      if (!netHit && p[2] < netTop(p[0])) {
        /* versie 258: het net vangt de bal: hij duwt het 0,2 s mee, komt dan traag terug en valt */
        netHit = true; netX = p[0]; netZ = p[2]; tNet = t; if (slag) einde('net'); var nk = py < nY ? 1 : -1, nv = Math.abs(v[1]); netD = clamp(0.06 + 0.011 * nv, 0.09, 0.3);
        for (var nt = dt; nt < 0.2; nt += dt) { t += dt; i++; p[0] += v[0] * 0.2 * (1 - nt / 0.2) * dt; p[1] = nY + nk * (netD * netVeer(nt) - 0.03); p[2] = Math.max(F.r, p[2] + (clamp(v[2] * 0.15, -1, 0.6) * (1 - nt / 0.2) - 2.5 * nt) * dt); if (i % 4 === 0) pts.push(p.slice()); }
        p[1] = nY - nk * 0.03; v[0] *= 0.15; v[1] = -nk * (0.5 + 0.03 * nv); v[2] = -0.5; w = [0, 0, 0];
      }
    }
    if (c.glass) {
      /* de kooi: achterwanden 3 m glas en 1 m gaas, zijwanden 4 m (eerste 2 m) en daarna 3 m. Wat over de kooi vliegt, blijft buiten */
      var ver = p[1] > L - F.r;
      if ((ver && v[1] > 0 && py <= L) || (p[1] < F.r && v[1] < 0 && py >= 0)) {
        if (p[2] < 4) { if (slag && ver && !bounces) einde('out'); var g1 = p[2] < 3; p[1] = ver ? L - F.r : F.r; stuit(v, w, [0, ver ? -1 : 1, 0], F, g1 ? F.ge : 0.3, g1 ? F.gmu : 0.6); wallHits.push({ t: t, p: p.slice(), glass: g1 }); }
      }
      if (Math.abs(p[0]) > W2 - F.r && p[0] * v[0] > 0 && Math.abs(px) <= W2 && p[1] > -0.05 && p[1] < L + 0.05) {
        var dE = Math.min(p[1], L - p[1]);
        if (p[2] < (dE < 2 ? 4 : 3)) { if (slag && p[1] > nY && !bounces) einde('out'); var g2 = p[2] < 3, sx = p[0] > 0 ? 1 : -1; p[0] = sx * (W2 - F.r); stuit(v, w, [-sx, 0, 0], F, g2 ? F.ge : 0.3, g2 ? F.gmu : 0.6); wallHits.push({ t: t, p: p.slice(), glass: g2 }); }
      }
      if (uitT == null && bounces && (Math.abs(p[0]) > W2 + 0.02 || p[1] > L + 0.02 || p[1] < -0.02)) uitT = t;   /* versie 218: over het hek gesprongen, het veld uit */
    }
    if (p[2] <= F.r && v[2] < 0) {
      var f = clamp((pz - F.r) / Math.max(1e-6, pz - p[2]), 0, 1), rest = dt * (1 - f);   // precies op het moment van de stuit
      v[2] += G * rest; p[0] = px + (p[0] - px) * f; p[1] = py + (p[1] - py) * f; p[2] = F.r;
      bounces++; bounceTimes.push(t - rest);
      if (bounces === 1) { land = [p[0], p[1]]; if (slag) { var th = t; t -= rest; einde(p[1] < nY ? 'net' : (p[1] > L + F.r || Math.abs(p[0]) > hw + F.r ? 'out' : 'in')); t = th; } }   /* de lijn is altijd in */
      stuit(v, w, [0, 0, 1], F, F.e * (bounces === 1 ? STUITMEER : 1), F.mu);
      p[0] += v[0] * rest; p[1] += v[1] * rest; p[2] += v[2] * rest;
      if (bounces >= 5) { pts.push(p.slice()); break; }
    }
    if (i % 4 === 0) pts.push(p.slice());
  }
  einde('out');
  return { pts: pts, dt: 4 / 240, outcome: outcome, tEvent: tEvent, apex: apex, land: land, el: 0, bounceTimes: bounceTimes, netX: netX, netZ: netZ, netD: netD, tNet: tNet, wallHits: wallHits, netClear: netClear, uitT: uitT };
}
/* een slag met snelheid (m/s), hoogtehoek, richting (graden) en topspin (toeren per minuut, negatief = slice) */
function schiet(p, v, el, az, rpm, zij) {   /* zij = zijwaarts effect: plus duwt de bal naar links */
  var e = el * Math.PI / 180, z = az * Math.PI / 180, dx = Math.sin(z), dy = Math.cos(z), w = (rpm || 0) * RPM;
  var s = vlucht(p, [v * Math.cos(e) * dx, v * Math.cos(e) * dy, v * Math.sin(e)], [-w * dy, w * dx, (zij || 0) * RPM], 5, true);
  s.el = el; s.v = v; s.az = az; s.rpm = rpm || 0; return s;
}
/* de netpaal: daarbuiten mag de bal lager dan het net voorbij (versie 218). Bij padel staat het net tot tegen het glas */
function paalX() { var c = court(); return c.glass ? 99 : c.Wd / 2 + (S.sport === 'tennis' ? 0.914 : 0.305); }
/* mikken met zijwaarts effect: de richting bijsturen tot de bal toch op zijn plek neerkomt */
function mikZij(p, az, ty, kmh, o) {
  var s = mik(p, az, ty, kmh, o); if (!o || !o.zij) return s;
  var tx = p[0] + Math.tan(az * Math.PI / 180) * (ty - p[1]), a = az;
  for (var i = 0; i < 3; i++) { var q = schiet(p, s.v, s.el, a, s.rpm, o.zij); if (!q.land) return s; a += Math.atan2(tx - q.land[0], ty - p[1]) * 180 / Math.PI; }
  q = schiet(p, s.v, s.el, a, s.rpm, o.zij); return q.outcome === 'in' ? q : s;
}
/* snelle voorberekening in één vlak: waar komt de bal neer (s) en hoe hoog gaat hij over het net (zNet)? */
function kort(z0, v, el, sNet, rpm, F) {
  var e = el * Math.PI / 180, vs = v * Math.cos(e), vz = v * Math.sin(e), s = 0, z = z0, dt = 1 / 100, zNet = null, w = Math.abs(rpm) * RPM, sg = rpm < 0 ? -1 : 1;
  for (var i = 0; i < 600; i++) {
    var sp = Math.sqrt(vs * vs + vz * vz), L = w > 1 ? sg * F.kl * sp / (2 + sp / (F.r * w)) : 0, as = -F.kd * sp * vs + L * vz, az = -G - F.kd * sp * vz - L * vs;
    var s0 = s, z1 = z; s += vs * dt + as * dt * dt / 2; z += vz * dt + az * dt * dt / 2; vs += as * dt; vz += az * dt;
    if (zNet == null && s >= sNet) zNet = z1 + (z - z1) * (sNet - s0) / Math.max(1e-6, s - s0);
    if (z <= F.r && vz < 0) return { s: s0 + (s - s0) * (z1 - F.r) / Math.max(1e-6, z1 - z), zNet: zNet };
  }
  return { s: s, zNet: zNet };
}
/* Mikken zoals een speler: de bal moet op diepte ty landen en ruim over het net. Eerst met meer topspin, en lukt dat niet, dan iets minder hard. */
function mik(p, az, ty, kmh, o) {
  o = o || {}; var F = fys(), nY = court().L / 2, ca = Math.cos(az * Math.PI / 180), sN = (nY - p[1]) / ca, sT = (ty - p[1]) / ca, v = kmh / 3.6, hoog = o.laag ? F.r + 0.03 : netTop(p[0] + Math.tan(az * Math.PI / 180) * (nY - p[1])) + F.r + (o.vrij == null ? 0.35 : o.vrij);
  var r0 = o.rpm == null ? 300 : o.rpm, r1 = Math.max(r0, o.max == null ? EFFECT[S.sport] : o.max), el = 20, rpm = r0;
  for (var n = 0; n < 60; n++) {
    var tekort = false;
    for (var q = 0; q <= 3; q++) {
      rpm = r0 + (r1 - r0) * q / 3; var lo = -40, hi = 48;
      if (kort(p[2], v, hi, sN, rpm, F).s < sT) { tekort = q === 0; break; }
      for (var i = 0; i < 13; i++) { var mid = (lo + hi) / 2; if (kort(p[2], v, mid, sN, rpm, F).s < sT) lo = mid; else hi = mid; }
      el = hi; var k = kort(p[2], v, el, sN, rpm, F);
      if (sN <= 0 || (k.zNet != null && k.zNet >= hoog)) return schiet(p, v, el, az, rpm);
    }
    v *= tekort ? 1.06 : 0.95;
  }
  return schiet(p, v, el, az, rpm);
}
/* een lob: de hoek ligt vast, de kracht volgt uit hoe diep hij moet vallen */
function mikLob(p, az, ty, el, rpm) {
  var F = fys(), nY = court().L / 2, ca = Math.cos(az * Math.PI / 180), sN = (nY - p[1]) / ca, sT = (ty - p[1]) / ca, v = 10;
  for (var n = 0; n < 6; n++) {
    var lo = 3, hi = 45; for (var i = 0; i < 16; i++) { v = (lo + hi) / 2; if (kort(p[2], v, el, sN, rpm || 0, F).s < sT) lo = v; else hi = v; }
    var k = kort(p[2], v, el, sN, rpm || 0, F); if (sN <= 0 || k.zNet > netTop(0) + 0.6) break; el += 6;
  }
  return schiet(p, v, el, az, rpm || 0);
}
/* versie 276: van dichtbij en van laag haalt een gewone baan het net niet (heel zachte slagen gingen zo in het net). Dan een boogje: zo laag als kan, zo hoog als moet */
function mikBoog(p, az, ty, rpm) {
  var F = fys(), nY = court().L / 2, ca = Math.cos(az * Math.PI / 180), sN = (nY - p[1]) / ca, sT = (ty - p[1]) / ca, hoog = netTop(p[0] + Math.tan(az * Math.PI / 180) * (nY - p[1])) + F.r + 0.12, s = null;
  for (var el = 36; el <= 84; el += 4) {
    var lo = 1, hi = 40; for (var i = 0; i < 16; i++) { var v = (lo + hi) / 2; if (kort(p[2], v, el, sN, rpm, F).s < sT) lo = v; else hi = v; }
    if (sN > 0 && !(kort(p[2], hi, el, sN, rpm, F).zNet >= hoog)) continue;
    s = schiet(p, hi, el, az, rpm); if (s.outcome === 'in') return s;
  }
  return s;
}
/* Jouw slag, in een wedstrijd en in training: hoe harder je zwaait, hoe sneller en dieper; hoger zwaaien wordt een lob, omlaag zwaaien een vlakke bal of slice.
   De spelhulp kiest een baan die echt kan: een bal die te hard is om binnen te vallen, krijgt topspin of wordt iets getemperd. */
function slagVan(p, kmh, lift, az, o) {
  o = o || {}; var C = court(), L = C.L, nY = L / 2, hw = ((MS && MS.hwIn) || C.Wd / 2) - 0.35, lf = typeof lift === 'number' && isFinite(lift) ? lift : 0, over = p[2] > 1.9;
  var hard = clamp((kmh - 12) / 60, 0, 1), diep = o.blok ? 0.5 + Math.random() * 0.15 : 0.5 + 0.28 * hard + (Math.random() - 0.5) * (o.perfect ? 0.1 : 0.2), spin = o.rpm != null ? o.rpm : (EIGENSPIN[S.sport][o.spin || S.lastSpin] || EIGENSPIN[S.sport].vlak);
  if (o.kort) diep = 0.13 + 0.2 * hard + Math.random() * 0.05; diep += o.diep || 0; if (lf > 6) diep += 0.08; if (lf < -10) diep -= 0.08;
  var ty = nY + nY * clamp(diep, 0.14, 0.9), binnen = function (a, y) { var r = 180 / Math.PI, d = Math.max(0.5, y - p[1]); return clamp(a, Math.atan2(-hw - p[0], d) * r, Math.atan2(hw - p[0], d) * r); };
  if (lf > 16 && !o.blok && !(over && lf < 35)) { ty = nY + nY * (0.8 + Math.random() * 0.1); return mikLob(p, binnen(az, ty), ty, clamp(launchAngle(14, lf), 28, 60), o.lobRpm || 200); }
  var v = o.blok ? clamp((o.vin || 40) * 0.4 + 14, 26, 48) : ballSpeed(kmh, o.dr) * 3.6;
  if (over && S.sport !== 'pickleball') v *= 1.1;
  if (o.kort) v = Math.min(v, S.sport === 'pickleball' ? 30 : 42);
  var s = mikZij(p, binnen(az, ty), ty, v * (o.k || 1), { rpm: o.blok ? -200 : spin, zij: o.zij, vrij: S.sport === 'tennis' ? 0.4 : 0.25 }), bg;
  if (s.outcome !== 'in' && p[1] < nY) { bg = mikBoog(p, binnen(az, ty), ty, clamp(spin, -300, 300)); if (bg && bg.outcome === 'in') s = bg; }
  return s;
}
/* versie 261: een smash is echt hard, en niets houdt de bal tegen na de stuit (vraag van Victor). Hoe harder je zwaait, hoe sneller; hoe meer je naar beneden slaat, hoe korter achter het net hij stuit.
   Waar hij dan heen gaat, volgt gewoon uit de vlucht: recht naar beneden springt hij over het hek, schuiner gaat hij via het glas over de zijkant, over het achterglas of terug over het net.
   SMASH = [vaste snelheid, per km/u van je zwaai, hoogste snelheid] in km/u */
var SMASH = { padel: [46, 1.5, 172], tennis: [56, 1.5, 195], pickleball: [32, 0.72, 90] };
function smashSnel(kmh) { var q = SMASH[S.sport] || SMASH.padel; return Math.min(q[2], q[0] + q[1] * kmh); }
function smashBal(p, kmh, lift, az, o) {
  o = o || {}; var C = court(), L = C.L, nY = L / 2, F = fys(), hw = ((MS && MS.hwIn) || C.Wd / 2) - 0.35, v = smashSnel(kmh) * (o.k || 1), rpm = o.rpm == null ? 200 : o.rpm, r = 180 / Math.PI, a = az, f = clamp(((lift || 0) + 58 - 8 * clamp((kmh - 45) / 20, 0, 1)) / 70, 0, 1), s = null;   /* hoe harder je zwaait, hoe dichter bij het net hij stuit en hoe hoger hij opspringt */
  if (o.perfect !== true) f = clamp(f + (Math.random() - 0.5) * 0.16, 0, 1);
  for (var n = 0; n < 24; n++, v *= 0.95) {
    var y1 = nY + nY * (0.3 + 0.55 * f), d1 = Math.max(0.5, y1 - p[1]); a = clamp(az, Math.atan2(-hw - p[0], d1) * r, Math.atan2(hw - p[0], d1) * r);
    var ca = Math.cos(a / r), sN = (nY - p[1]) / ca, sD = (L - 0.8 - p[1]) / ca, hoog = netTop(p[0] + Math.tan(a / r) * (nY - p[1])) + F.r + (o.vrij == null ? 0.12 : o.vrij), lo = -70, hi = 25, m, k, i;
    for (i = 0; i < 13; i++) { m = (lo + hi) / 2; k = kort(p[2], v / 3.6, m, sN, rpm, F); if (k.zNet == null || k.zNet < hoog) lo = m; else hi = m; }
    var k0 = kort(p[2], v / 3.6, hi, sN, rpm, F); if (k0.s > sD) continue;   /* te hard om van hier binnen te vallen: iets zachter */
    var sT = k0.s + (sD - k0.s) * f; lo = hi; hi = 40; for (i = 0; i < 12; i++) { m = (lo + hi) / 2; if (kort(p[2], v / 3.6, m, sN, rpm, F).s < sT) lo = m; else hi = m; }
    s = schiet(p, v / 3.6, f < 0.02 ? lo : hi, a, rpm); if (s.outcome === 'in') return S.sport === 'padel' && !o.zoekt && f < 0.12 && kmh >= 55 ? smashUit(s, p, kmh, lift, a, o) : s;
  }
  return null;
}
/* recht naar beneden en heel hard: dan mag hij over het hek vliegen met enkel de grond (vraag van Victor). Een beetje minder rol, vlakker over het net of iets schuiner is daar soms voor nodig */
function smashUit(s, p, kmh, lift, a, o) {
  if (smashWeg(s) === 'uit') return s;
  for (var i = 0; i < SMASHZOEK.length; i++) {
    var z = SMASHZOEK[i], q; STUITMEER = z[3]; try { q = smashBal(p, kmh, lift, a + z[0], { zoekt: 1, perfect: true, k: o.k, rpm: z[1], vrij: z[2] }); } finally { STUITMEER = 1; }
    if (q && smashWeg(q) === 'uit') return q;
  }
  return s;
}
var SMASHZOEK = [[0, -200, 0.06, 1], [0, -900, 0.04, 1.08], [5, -500, 0.05, 1.08], [-5, -500, 0.05, 1.08], [0, -1200, 0.04, 1.18], [9, -1200, 0.04, 1.18], [-9, -1200, 0.04, 1.18], [0, -1500, 0.04, 1.28]];   /* graden schuiner, rol, hoogte boven het net, hoeveel hoger de stuit */
/* waar ging de smash heen? 'uit' = over het hek zonder glas, 'glas' = via het glas de kooi uit, 'terug' = via het glas terug over het net, '' = gewoon in het veld */
function smashWeg(q) {
  if (!q || q.outcome !== 'in' || !court().glass) return ''; var t1 = q.bounceTimes[0], t2 = q.bounceTimes[1] || 9, nY = court().L / 2, i, g = q.wallHits.some(function (w) { return w.t > t1 && w.t < Math.min(t2, q.uitT || 9); });
  if (q.uitT && q.uitT < t2) return g ? 'glas' : 'uit';
  for (i = Math.ceil(t1 / q.dt); i < q.pts.length && i * q.dt < t2; i++) if (q.pts[i][1] < nY) return 'terug';
  return '';
}
var SMASHZIN = { uit: ' slaat hem het veld uit!', glas: ' smasht hem via het glas het veld uit!', terug: ' smasht hem terug over het net!' };
/* de zin bij het punt, en hoelang we eerst nog naar de bal kijken (ms) */
function smashPunt(b, anders) { var g = b.baan && b.hitter && b.hitter.sk === 'over' ? smashWeg(b.baan) : b.baan && b.baan.uitT ? 'uit' : ''; return g ? b.hitter.name + SMASHZIN[g] : anders; }
function smashKijk(b, now) { var g = b.baan ? smashWeg(b.baan) : ''; return g === 'uit' || g === 'glas' ? clamp(b.t0 + b.baan.uitT * 1000 + 450 - now, 700, 1700) : g ? 1000 : 700; }
/* hoeveel de bal draait bij jouw effect (toeren per minuut), gemeten bij echte spelers en dan wat rustiger */
var EIGENSPIN = { padel: { vlak: 300, topspin: 1200, slice: -800 }, tennis: { vlak: 900, topspin: 2300, slice: -1300 }, pickleball: { vlak: 250, topspin: 1000, slice: -600 } };
/* waar is de bal t seconden na de slag? */
function langs(sim, t) {
  var q = sim.pts, f = Math.max(0, t / sim.dt), i = Math.floor(f); if (i >= q.length - 1) return q[q.length - 1].slice();
  var a = q[i], c = q[i + 1], u = f - i; return [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, a[2] + (c[2] - a[2]) * u];
}
/* dezelfde baan, gezien vanaf de overkant */
function spiegel(sim) {
  var L = court().L, m = function (q) { return q && (q.length > 2 ? [-q[0], L - q[1], q[2]] : [-q[0], L - q[1]]); };
  return Object.assign({}, sim, { pts: sim.pts.map(m), land: m(sim.land), wallHits: sim.wallHits.map(function (w) { return { t: w.t, glass: w.glass, p: m(w.p) }; }) });
}
/* de punten waar je iets hoort of ziet (stuit, glas) tot aan het raakmoment tc */
function baanPunten(sim, tc) {
  var u = [{ p: sim.pts[0].slice(), kind: '', t: 0 }];
  sim.bounceTimes.forEach(function (t) { if (t < tc) { var q = langs(sim, t); u.push({ p: [q[0], q[1], 0], kind: 'ground', t: t }); } });
  sim.wallHits.forEach(function (w) { if (w.t < tc) u.push({ p: w.p.slice(), kind: 'wall', t: w.t }); });
  u.sort(function (a, b) { return a.t - b.t; }); u.push({ p: langs(sim, tc), kind: '', t: tc }); return u;
}
/* na het raakmoment, als je (nog) niet raakte: de bal vliegt gewoon verder op dezelfde baan. Je kan hem binnen de timing nog steeds raken. */
function continueBall(b, now) {
  if (!b || b.kind !== 'in' || b.cont) return;
  var hier = ballPos(b, now); b.cont = true; b.kind = 'out';
  if (b.baan) { var t = (now - b.t0 - balRem(b, now)) / 1000, voor = function (q) { return (q.t != null ? q.t : q) <= t; }; b.sim = b.baan; b.tr = b.t0; b.bounceIdx = b.baan.bounceTimes.filter(voor).length; b.wallIdx = b.baan.wallHits.filter(voor).length; return; }
  var tt = (now - b.t0 - balRem(b, now)) / 1000, w = b.wps, i = 0; b.rem = false; b.vlug = null; while (i < w.length - 2 && tt > w[i + 1].t) i++;
  var a = w[i], e = w[i + 1], T = e.t - a.t;
  b.sim = vlucht(hier, [(e.p[0] - a.p[0]) / T, (e.p[1] - a.p[1]) / T, a.vz - G * (tt - a.t)], [0, 0, 0], 3, false); b.tr = now; b.bounceIdx = 0; b.wallIdx = 0;
}

/* Het diagonale servicevak, gezien vanuit de serveerder (die achter zijn eigen baseline staat, naar +y slaat) */
function serviceBoxFor(sxh) {
  var C = court(), nY = C.L / 2, half;
  if (S.sport === 'tennis') half = [nY, nY + 6.4, 4.115];
  else if (S.sport === 'padel') half = [nY, nY + 6.95, C.Wd / 2];
  else half = [nY + 2.13, C.L, C.Wd / 2];
  var right = sxh > 0;   // van rechts serveren: diagonaal naar links
  return { x0: right ? -half[2] : 0, x1: right ? 0 : half[2], y0: half[0], y1: half[1] };
}
function inBox(land, box) { var r = BALL_R(); return !!land && land[0] >= box.x0 - r && land[0] <= box.x1 + r && land[1] >= box.y0 - r && land[1] <= box.y1 + r; }   // de lijn is altijd in

/* balsnelheid uit je zwaai: het blijft een spel, ook de kleinste zwaai krijgt een vlotte rallybal */
function ballSpeed(racketKmh, dr) {
  var reb = dr && dr.reb != null ? dr.reb : (REBOUND[S.level] || 11);
  // het blijft een spel: ook de kleinste zwaai krijgt minstens de kracht van een rustige rallyslag
  var minK = S.sport === 'tennis' ? 60 : S.sport === 'padel' ? 45 : 48;
  return clamp((Math.max(racketKmh, minK) * (BALL_K[S.sport] || 1) + reb) / 3.6 * ((dr && dr.zacht) || 1), 4, 42);
}
/* Opwaartse zwaai: hoe meer je van laag naar hoog zwaait, hoe hoger de bal, tot ongeveer 55 graden (een echte lob).
   Neerwaarts zwaaien drukt de bal omlaag. */
function launchAngle(el0, lift) {
  // kleine afwijkingen (tot 6 graden omhoog of 10 omlaag) tellen als een gewone slag
  var eff = lift > 0 ? Math.max(0, lift - 6) : Math.min(0, lift + 10);
  if (eff >= 0) return clamp(el0 + (55 - el0) * Math.min(eff, 60) / 35, el0, 66);
  return clamp(el0 + 0.9 * Math.max(eff, -60), -10, el0);
}

function hitBall(b, d, speed, lift, now, otherSide, faceAz, chosenSide) {
  var c = court(), perfect = !b.block && !otherSide && Math.abs(d) <= winPFor(b), nY = c.L / 2;
  var p = ballPos(b, now);
  b.judged = true; b.kind = 'out'; b.tr = now; b.bounceIdx = 0; b.rem = false; b.vlug = null;
  var hasLift = typeof lift === 'number' && isFinite(lift);
  if (hasLift && b.dr.liftOffset && p[2] > 1.9) lift += b.dr.liftOffset; // alleen als de bal nog boven je is (versie 244: anders werd een late smash een lob). Een smash gaat van nature omlaag: dat is hier neutraal
  // vroeg = cross, laat = langs de lijn
  var az = b.side * clamp(d / winG(), -1, 1) * 16 - b.side * 3 + (Math.random() - 0.5) * 6;
  // de richting van het blad bepaalt mee of de bal cross of langs de lijn gaat
  if (typeof faceAz === 'number') az = clamp(0.6 * faceAz + 0.4 * az, -30, 30);
  if (b.dr.type === 'serveown') {
    // opslag: richten op het diagonale servicevak; je zwaai bepaalt hoogte en richting
    var sb = serviceBoxFor(p[0]), stx = (sb.x0 + sb.x1) / 2, sty = sb.y0 + (sb.y1 - sb.y0) * serveDepth();
    az = Math.atan2(stx - p[0], sty - p[1]) * 180 / Math.PI + (typeof faceAz === 'number' ? clamp(faceAz, -35, 35) * 0.3 : 0) + clamp(d / winG(), -1, 1) * 4;
    var sm = mik(p, az, sty, serveSpeed(speed), { rpm: S.sport === 'tennis' ? 900 : 100, vrij: 0.12 }); b.serveBox = sb;
    b.sim = hasLift ? schiet(p, sm.v, sm.el + clamp(lift, -30, 30) * 0.03, az, sm.rpm) : sm;
    if (!(b.sim.outcome === 'in' && inBox(b.sim.land, sb))) { b.serveFault = true; if (b.sim.outcome === 'in') b.sim.outcome = 'out'; }
  } else b.sim = (b.dr.type === 'overhead' && p[2] > 1.9 && !b.block && (S.sport !== 'padel' || (speed >= 40 && S.lastSpin !== 'slice')) && smashBal(p, speed, hasLift ? lift - (b.dr.liftOffset || 0) : -20, az, { rpm: S.lastSpin === 'topspin' ? (S.sport === 'padel' ? 1900 : EIGENSPIN[S.sport].topspin) : S.lastSpin === 'slice' ? -700 : 250, perfect: perfect })) || slagVan(p, speed, hasLift ? lift : 0, az, { dr: b.dr, perfect: perfect, blok: b.block, vin: b.block ? incomingSpeed(b) * 3.6 : 0, kort: b.dr.target && b.dr.target.y1 < 0.5, diep: b.dr.type === 'overhead' ? 0.12 : 0 });
  window.__lastShot = { el: Math.round(b.sim.el), top: +b.sim.apex.toFixed(1), land: b.sim.land, outcome: b.sim.outcome }; // alleen voor tests

  var timingPts = otherSide ? 40 : (perfect ? 100 : 60);
  if (perfect) R.perfect++; else R.good++;
  if (speed > R.best) R.best = Math.round(speed);
  R.laatst = { t: performance.now(), v: speed };
  R.pending++;

  playHit(speed / 60); if (perfect) playPerfect();
  burst(p, perfect);
  showVerdict(b.block ? 'Blok' : (perfect ? 'Perfect' : 'Goed'), perfect ? 'perfect' : 'good');
  $('hudShot').className = 'shot';
  $('hudSpeed').textContent = Math.round(speed) + ' km/u';
  $('hudSpeedLbl').textContent = (b.dr.type === 'overhead' ? 'boven je hoofd' : ((chosenSide != null ? chosenSide : b.side) === sideFor('fh') ? 'forehand' : 'backhand')) + (hasLift ? ', ' + (lift >= 0 ? '+' : '') + Math.round(lift) + '° omhoog' : '');
  updateHud();
  send({ type: 'result', verdict: b.block ? 'Blok' : (perfect ? 'Perfect' : 'Goed'), hit: true, swung: true, perfect: perfect, points: 0, speed: Math.round(speed) });
  // langere slagen (lobs) krijgen meer tijd voor de volgende bal komt
  R.nextLaunch = Math.max(R.nextLaunch, now + b.sim.tEvent * 1000 + 500);
  setTimeout(function () { resolveShot(b, perfect, speed, timingPts); }, b.sim.tEvent * 1000);
}

function resolveShot(b, perfect, speed, timingPts) {
  if (!R || S.phase !== 'play') return;
  var sim = b.sim, c = court(), now = performance.now();
  var lob = sim.el >= 26 && sim.apex >= 3.4 && b.dr.type !== 'overhead' && b.dr.type !== 'serveown';
  var kind = lob ? 'Lob' : (speed >= 80 ? 'Harde slag' : 'Slag');
  if (b.dr.type === 'dink') kind = 'Dink';
  if (b.dr.type === 'overhead') kind = speed >= 60 ? 'Smash' : (S.sport === 'padel' ? 'Bandeja' : 'Overhead');
  if (b.dr.type === 'volley') kind = 'Volley';
  if (b.dr.type === 'serve' && !lob) kind = 'Return';
  R.pending--; R.lastJudge = now;
  if (sim.outcome === 'in') {
    var deep = sim.land && sim.land[1] > c.L * 0.8;
    var t = b.dr.target, nY = c.L / 2, hw = c.Wd / 2, inZone = false;
    if (t && sim.land) {
      var fy = (sim.land[1] - nY) / (c.L - nY), fx = sim.land[0] / hw;
      inZone = fy >= t.y0 && fy <= t.y1 && fx >= t.x0 && fx <= t.x1;
    }
    var weg = b.dr.type === 'overhead' ? smashWeg(sim) : ''; if (weg) inZone = true;   /* versie 261: een smash die niemand nog haalt, telt altijd als in de zone */
    var mult = 1 + Math.min(R.streak, 10) * 0.1;
    var pts = Math.round((timingPts + Math.max(0, Math.round(speed - 30)) + (lob && deep ? 40 : 0) + (inZone ? 50 : 0)) * mult);
    R.streak++; R.score += pts;
    showPoints('+' + pts);
    applause(perfect ? 1 : 0.6);
    var label = weg ? kind + (weg === 'terug' ? ', terug over het net' : ', het veld uit') : kind + (deep && !inZone ? ', diep' : '') + (inZone ? ', in de zone' : ', binnen');
    showShot(label);
    send({ type: 'outcome', outcome: 'in', text: label, points: pts });
  } else {
    R.streak = 0; R.outs++;
    if (sim.outcome === 'net' && sim.netX != null) netPulse(sim.netX, 1, sim.netD, sim.netZ);
    var txt = b.serveFault ? 'Fout' : (sim.outcome === 'net' ? 'In het net' : 'Uit');
    playMiss();
    showVerdict(txt, 'bad');
    showShot(kind + ', timing ' + (perfect ? 'perfect' : 'goed'));
    send({ type: 'outcome', outcome: sim.outcome, text: txt, points: 0 });
  }
  updateHud();
}
function showShot(t, pl) {   /* pl = enkel voor deze speler: heeft hij een eigen scherm, dan staat het daar (versie 255) */
  if (pl && pl.scherm) { if (pl.scherm.aan) meeNaar([pl.scherm], { t: 'e', f: 'shot', a: [t] }); return; }
  if (!pl) mee('shot', t);
  if (WATCHERS.length && MS) uitZeg({ type: 'zeg', k: 'shot', t: t });
  var el = $('hudShot'); el.textContent = t; el.className = 'shot show'; clearTimeout(showShot._t); showShot._t = setTimeout(function () { el.className = 'shot'; }, 1600); }

function finalizeMiss(b, now) {
  b.judged = true;
  var v = b.wrong ? 'Verkeerde kant' : (b.cand != null ? (b.cand < 0 ? 'Te vroeg' : 'Te laat') : 'Gemist');
  R.streak = 0; R.miss++; R.lastJudge = now;
  playMiss();
  showVerdict(v, v === 'Gemist' ? 'miss' : 'bad');
  updateHud();
  send({ type: 'result', verdict: v, hit: false, swung: b.wrong || b.cand != null, points: 0, speed: 0 });
}

/* Blokkeren bij een volley: houd je racket stil voor je met het blad naar het net, dan kaatst de bal terug.
   Geen slag nodig. Het blad bepaalt de richting (links/rechts) en de hoogte (open of gesloten blad). */
function racketStill(hist, now) {
  if (!hist || hist.length < 3) return false;
  var cur = hist[hist.length - 1], old = hist[0];
  for (var i = hist.length - 1; i >= 0; i--) if (cur.t - hist[i].t >= 140) { old = hist[i]; break; }
  var a = v3norm(cur.y), b = v3norm(old.y), c = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1);
  return Math.acos(c) < 0.75;   // minder dan zo'n 40 graden bewogen: dat is blokkeren, geen zwaai
}
function blockPose(pl, mir, now) {
  var rk = pl && pl.rk; if (!rk || now - rk.t > 250) return null;
  var y = v3norm(rk.y), z = v3norm(rk.z);
  if (mir) { y = [-y[0], -y[1], y[2]]; z = [-z[0], -z[1], z[2]]; }
  if (z[1] < 0) z = [-z[0], -z[1], -z[2]];              // forehand- of backhandkant van het blad: allebei goed
  if (z[1] < 0.3 || y[2] < -0.6 || !racketStill(pl.rkHist, now)) return null;   // het blad moet maar ongeveer naar het net wijzen
  return { az: clamp(Math.atan2(z[0], z[1]) * 180 / Math.PI, -30, 30), lift: clamp(Math.asin(clamp(z[2], -1, 1)) * 180 / Math.PI * 0.8, -15, 30), dir: (y[0] >= 0) === (pl.hand !== 'left') ? 'fh' : 'bh' };
}
function incomingSpeed(b) { var w = b.wps, A = w[w.length - 2], B = w[w.length - 1]; return dist2(A.p, B.p) / Math.max(0.1, B.t - A.t); }
function blockSpeed(b) { return clamp(incomingSpeed(b) * 3.6 * 0.35, 12, 32); }   // een blok vangt de vaart van de bal op
/* een geraakte volley gaat bijna altijd binnen: zoek de dichtstbijzijnde richting, hoogte en kracht die binnen valt */
/* versie 115: te vroeg gezwaaid? Dan wachten we tot de bal op jouw helft is, en niet te hoog, voor hij geraakt wordt */
/* versie 194: w = de speler in een wedstrijd. De bal wordt pas geraakt als die er lopend bij kan zijn, en bij pickleball nooit uit de lucht in de keuken (2,13 m voor het net) */
function raakbaarVanaf(b, mir, t0, w) {
  var L = court().L, nY = L / 2, t1 = w && S.sport === 'pickleball' && b.baan && b.baan.bounceTimes.length ? b.t0 + b.baan.bounceTimes[0] * 1000 : 0;
  if (!w && b.dr && b.dr.type === 'serveown') t0 = Math.max(t0, b.tContact - (S.sport === 'tennis' ? 250 : 200));   /* versie 244: zwaai je te vroeg bij je opslag in een training, dan wacht het spel op de bal (na de stuit, of bijna boven) */
  for (var t = t0; t < b.tContact; t += 15) {
    var p = ballPos(b, t); if ((mir ? L - p[1] : p[1]) > nY - (t < t1 ? 1.9 : 0.8) || p[2] > (w ? 2.7 : 3) || (w && p[2] < 0.3)) continue;
    if (w && loopNog(w, p) > 0.4 + 6.5 * (t - t0) / 1000) continue;   /* versie 195: gerekend tot de plek waar je speler moet staan, niet tot de bal */
    return t;
  }
  return Math.max(t0, b.tContact);
}
/* versie 118: elke bal kan je blokken door je racket stil voor je te houden, niet alleen een volley. Alleen je eigen opslag niet */
function isBlockable(b) { return b && b.wps && !(b.dr && b.dr.type === 'serveown'); }
/* Bij een volley meteen; na een stuit iets later, zodat een gewone zwaai altijd voorgaat */
function blokNu(b, pl, mir, now) {
  if (!isBlockable(b) || !pl || !nogRaakbaar(b, now)) return null;
  var vol = b.volley || (b.dr && b.dr.type === 'volley'); if (now < b.tContact + (vol ? -30 : 20)) return null;
  return blockPose(pl, mir, now);
}
function tryBlockTraining(b, now) {
  var hp = hostPlayer(); if (!hp) return false;
  var bp = blokNu(b, hp, false, now); if (!bp) return false;
  b.block = true;
  hitBall(b, 0, blockSpeed(b), bp.lift, now, false, bp.az, sideFor(bp.dir));
  return true;
}
function sideFor(dir) {
  var fh = S.hand === 'left' ? -1 : 1;
  return dir === 'fh' ? fh : -fh;
}

/* Slag binnen: tp = geschatte toptijd van de zwaai op dit toestel */
/* Wanneer was de slag echt? De telefoon stuurt het tijdstip van de slag mee (op zijn eigen klok),
   en de klokken van telefoon en scherm worden om de 2 seconden gelijkgezet. Zo maakt een laat
   aangekomen bericht (traag netwerk of een haperend beeld) de slag zelf niet later. */
function swingTvTime(pl, m, now) {
  if (pl && pl.clockOff != null && typeof m.tp === 'number') return clamp(m.tp + pl.clockOff, now - 900, now);
  return now - clamp(+m.lag || 0, 0, 400) - NET_MS;
}
var DIAG = { delays: [], gaps: [], on: /[?&]debug=1/.test(location.search) };
function diagSwing(pl, m, now) {
  if (pl && pl.clockOff != null && typeof m.tp === 'number') { DIAG.delays.push(Math.round(now - (m.tp + pl.clockOff))); if (DIAG.delays.length > 12) DIAG.delays.shift(); DIAG.rtt = pl.rtt; }
}
function onSwing(side, speed, lagMs, lift, az) {
  var now = performance.now(), tp = S.swingAt != null ? S.swingAt : now - lagMs - (S.demo ? 0 : NET_MS);
  if (S.phase === 'done') { if (!isMatchMode() && now - ((R && R.endAt) || 0) > 2000) startCountdown(); return; }   /* versie 181: kwam er een vriend bij, dan start een zwaai geen training alleen */
  if (S.phase !== 'play' || !R) return;
  var b = R.inc;
  /* versie 262: komt vlak na een zwaai een veel hardere in dezelfde beweging, dan was de eerste maar het begin. De hardste telt */
  if (b && b.wacht && !b.judged) { if (speed > b.wacht.v) b.wacht = { v: speed, lift: lift, az: az, side: side }; return; }
  if (!b || b.judged) { if (R.laatst && now - R.laatst.t < 350 && speed > R.laatst.v * 1.2) { R.laatst.v = speed; if (speed > R.best) R.best = Math.round(speed); $('hudSpeed').textContent = Math.round(speed) + ' km/u'; } return; }
  var d = tp - b.tContact;
  if (!nogRaakbaar(b, tp)) { b.cand = d; return; }   /* de bal is al voorbij */
  var tHit = Math.max(tp, now - 700);
  if (Math.abs(d) < winFor(b) + 500) {
    var kan = raakbaarVanaf(b, false, tHit);
    if (kan > now + 20) {
      var vr = vlugRaak(b, false, now); kan = now + Math.max(12, vr.D); if (vr.t - now > 12) b.vlug = { t: now, T: vr.t - now, D: Math.max(12, vr.D) };
      b.wacht = { v: speed, lift: lift, az: az, side: side };
      setTimeout(function () { var q = b.wacht; if (R && R.inc === b && !b.judged && S.phase === 'play') hitBall(b, clamp(d, -winFor(b), winFor(b)), q.v, q.lift, performance.now(), false, q.az, q.side); }, kan - now);
      return;
    }
    tHit = Math.max(tHit, kan);
  }
  if (Math.abs(d) <= winFor(b)) {
    // forehand of backhand kies je zelf: beide kanten tellen even goed
    hitBall(b, d, speed, lift, tHit, false, az, side);
    return;
  }
  // net buiten het venster maar duidelijk een poging: toch meteen slaan, zodat de bal nooit seconden blijft doorvliegen
  if (Math.abs(d) < winFor(b) + 500) { hitBall(b, clamp(d, -winFor(b), winFor(b)), speed, lift, tHit, false, az, side); return; }
  if (Math.abs(d) < 900 && (b.cand == null || Math.abs(d) < Math.abs(b.cand))) b.cand = d;
}

/* ---------- HUD ---------- */
function updateHud() {
  if (!R || MS) return;
  $('hudScore').textContent = R.score.toLocaleString('nl-BE');
  $('hudBall').textContent = R.balls + '/' + BALLS;
  var m = 1 + Math.min(R.streak, 10) * 0.1;
  $('hudCombo').hidden = R.streak < 2;
  $('hudCombo').textContent = 'x' + m.toFixed(1).replace('.', ',') + ' reeks';
}
function showVerdict(text, cls) {
  mee('oordeel', text, cls);
  if (WATCHERS.length) uitZeg({ type: 'zeg', k: 'oordeel', t: text, c: cls });
  var el = $('verdict');
  el.className = 'verdict'; void el.offsetWidth;
  el.textContent = text; el.className = 'verdict show ' + cls;
}
function showPoints(text) {
  var el = $('points');
  el.className = 'points num'; void el.offsetWidth;
  el.textContent = text; el.className = 'points num show';
}
function burst(p, perfect) {
  mee('vonk', p.map(mm), perfect ? 1 : 0);
  for (var i = 0; i < (perfect ? 26 : 14); i++) {
    var a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 3;
    parts.push({ x: p[0], y: p[1], z: p[2], vx: Math.cos(a) * sp, vy: Math.random() * 2, vz: Math.sin(a) * sp, t: performance.now(), lime: perfect || Math.random() < 0.4 });
  }
}

/* ---------- Tekenen ---------- */
function poly(pts, fill, stroke, lw) {
  ctx.beginPath();
  pts.forEach(function (p, i) { var q = proj(p[0], p[1], p[2] || 0); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}

/* huidskleuren van het publiek en de mensen rond het veld */
var SKIN = ['#f1c9a5', '#e0ac85', '#c68863', '#8d5a3b', '#5c3a26', '#f6d7bd'];

/* ---------- Ondergrond: kunstgras met zand, gras met maaistroken, gravel met korrel of hardcourt ---------- */
/* het terrein is overal hetzelfde per sport (zoals op de foto's); de omgeving eromheen verschilt per locatie */
/* elke locatie heeft weer zijn eigen baan: kleur, rand, kitchen en bij tennis gras, gravel of hardcourt */
var COURT_STYLE = { padel: {}, tennis: {}, pickleball: {} };   // leeg: de kleuren komen van de locatie zelf
function courtCol(E) {
  var st = COURT_STYLE[S.sport] || {}, def = court();
  return { court: st.court || (E && E.court) || def.court || '#2a5fae', out: st.out || (E && E.out) || def.out || '#3a3f46',
           kitchen: S.sport === 'pickleball' ? (st.kitchen || (E && E.kitchen) || null) : null };
}
function hexRgb(hx) { var m = /^#?([0-9a-f]{6})$/i.exec(hx || ''); if (!m) return null; var n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function surfaceType(E) {
  if (S.sport === 'padel') return 'turf';
  if (S.sport !== 'tennis') return 'hard';
  if (E && E.surface) return E.surface;
  var c = hexRgb(courtCol(E).court); if (!c) return 'hard';
  if (c[1] > c[0] && c[1] > c[2]) return 'grass';                         // groen: gras
  if (c[0] > 140 && c[0] > c[1] * 1.4 && c[0] > c[2] * 2) return 'clay';  // rood-oranje: gravel
  return 'hard';
}
/* ---------- Het decor ----------
   Het veld en de tribunes zijn één foto van het 3D-stadion (bakDecor). Die opnieuw maken kost tijd, dus alleen als de camera, het veld of het scherm verandert. */
var envCache = { cv: null, key: '' };
function drawCourt(now) {
  if (!env()) pickVenue();
  var E = env(); if (!E) { ctx.fillStyle = '#07080c'; ctx.fillRect(0, 0, W, H); return; }
  var stil = Math.abs(CAM.y - camTarget.y) + Math.abs(CAM.z - camTarget.z) < 0.02;
  var key = E.city + E.venue + S.sport + '|' + W + 'x' + H + '|' + CAM.y.toFixed(2) + ',' + CAM.z.toFixed(2) + (stil ? '' : '~') + (S.tour ? 't' : '');
  if (envCache.key !== key) {
    if (!envCache.cv) envCache.cv = document.createElement('canvas');
    var oc = envCache.cv; oc.width = cv.width; oc.height = cv.height;
    var c2 = oc.getContext('2d'); c2.setTransform(DPR, 0, 0, DPR, 0, 0);
    bakDecor(E, c2); envCache.key = key; envCache.n = (envCache.n || 0) + 1;
  }
  var vast = stil && vastLaag(now); VAST.aan = !!vast;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(vast || envCache.cv, 0, 0); ctx.restore();
}

/* hoogte van het net: in het midden iets lager dan aan de palen, zoals een echt gespannen net */
function netTop(x) {
  var c = court(), hw = c.Wd / 2 + 0.3, post = c.netPost || c.net + 0.04, u = clamp(x / hw, -1, 1);
  return post - (post - c.net) * (1 - u * u);
}
var netHits = [];
function netPulse(x, sign, amp, h) {   /* h = hoe hoog de bal het net raakt */
  mee('net', mm(x), sign || 1, amp || 0.22, h || 0);
  netHits.push({ x: x, s: sign || 1, a: amp || 0.22, h: h || 0.55, t: performance.now() });
  if (audio) { noise(220, 0.7, 0.45, 0.12); tone('sine', 90, 60, 0.25, 0.14); }
}
function netOffset(x, z, now) {
  /* versie 258: een echt net. Onderaan hangt het bijna vast, bovenaan houdt de kabel het strak, in het midden geeft het het meest mee.
     Een bal duwt een bult in het net, en van daar loopt er een golf naar de palen. Een racket of arm duwt het mee en laat het daarna terugveren (netRaak). En het hangt nooit helemaal stil */
  var u = z / 0.9, sh = u < 0.55 ? 0.1 + 0.9 * smooth01(u / 0.55) : 1 - 0.45 * smooth01((u - 0.55) / 0.45), rand = Math.min(1, (court().Wd / 2 + 0.3 - Math.abs(x)) / 0.7), e = env(), s = now / 1000, i, t, d,
    off = (e && e.licht === 'hal' ? 0.006 : 0.022) * sh * (Math.sin(x * 0.9 - s * 1.5) * (0.65 + 0.35 * Math.sin(s * 0.37 + x * 0.2)) + 0.45 * Math.sin(x * 2.3 + s * 2.3 + z * 1.4));
  for (i = 0; i < netHits.length; i++) {
    var n = netHits[i]; t = (now - n.t) / 1000; if (t < 0) continue; d = Math.abs(x - n.x);
    off += n.s * n.a * (Math.exp(-d * d / 0.55) * (0.4 * sh + 0.6 * Math.exp(-Math.pow((z - n.h) / 0.32, 2)) * (0.4 + 0.6 * sh)) * netVeer(t) + 0.45 * sh * smooth01((d - 0.3) / 0.8) * Math.exp(-Math.pow((d - 5.5 * t) / 0.6, 2)) * Math.exp(-0.9 * t));
  }
  for (i = 0; i < netDruk.length; i++) { var k = netDruk[i]; d = x - k.x; if (Math.abs(d) < 1.8) off += k.o * Math.exp(-d * d / 0.5) * (0.4 * sh + 0.6 * Math.exp(-Math.pow((z - k.z) / 0.4, 2))); }
  return off * rand;
}
function netVeer(t) { return Math.sin(15.7 * t) * Math.exp(-2.4 * t); }   /* een bal duwt het net 0,2 s weg en het veert na */
/* de bovenrand danst op en neer na een bal: een beetje bij een bal in het gaas, veel bij een bal op de band. Van achter je speler zie je dat het best */
function netDans(x, now) {
  var z = 0; for (var i = 0; i < netHits.length; i++) { var n = netHits[i], t = (now - n.t) / 1000, d = Math.abs(x - n.x); if (t < 0) continue; z -= n.a * (0.16 + 0.3 * smooth01((n.h - netTop(n.x) + 0.2) / 0.15)) * (Math.exp(-d * d / 0.8) + 0.5 * Math.exp(-Math.pow((d - 7 * t) / 0.7, 2)) * smooth01(d)) * Math.sin(19 * t) * Math.exp(-3 * t); }
  return z * Math.min(1, (court().Wd / 2 + 0.3 - Math.abs(x)) / 0.7);
}
/* versie 258: waar een racket of hand voorbij het net komt (onder de bovenrand), duwt hij het net mee; daarna veert het terug */
var netDruk = [];
function netRaak(w, H3, hand, Yr, dt) {
  var C = court(), nY = C.L / 2, f = w.team === 1 ? -1 : 1, K = H3.netK, diep = 0, px = 0, pz = 0; if (Math.abs(w.y - nY) > 1.8 && !K) return;
  [0, 0.6, 1.1, 1.5].forEach(function (a) { var l = a * (BLAD[S.sport] || 0.3), x = hand.x + Yr.x * l, z = hand.y + Yr.y * l, v = (-(hand.z + Yr.z * l) - nY) * f + 0.03; if (z > 0.05 && z < netTop(x) && v > diep && v < 0.7 && Math.abs(x) < C.Wd / 2) { diep = v; px = x; pz = z; } });
  if (diep && !K) { K = H3.netK = { x: px, z: pz, o: 0, v: 0 }; netDruk.push(K); }
  if (!K) return; dt = clamp(dt, 0.002, 0.05);
  if (diep) { var n = diep * f, k = 1 - Math.exp(-dt * 45), o0 = K.o; K.x += (px - K.x) * k; K.z += (pz - K.z) * k; K.o += (n - K.o) * k; K.v = clamp((K.o - o0) / dt, -3, 3); K.rust = 0; }
  else { K.v += (-150 * K.o - 4.5 * K.v) * dt; K.o = clamp(K.o + K.v * dt, -0.6, 0.6); K.rust = Math.abs(K.o) + Math.abs(K.v) * 0.05 < 0.004 ? (K.rust || 0) + dt : 0; if (K.rust > 0.2) { netDruk.splice(netDruk.indexOf(K), 1); H3.netK = null; } }
}
/* niemand loopt door het net: een speler stopt er een halve meter voor */
var NETPLAATS = 0.5;
function vanNet(y, team) { var nY = court().L / 2; return team === 1 ? Math.max(y, nY + NETPLAATS) : Math.min(y, nY - NETPLAATS); }

function drawFlashes(now) {
  var c = court(); if (!c.glass) return;
  flashes = flashes.filter(function (f) { return now - f.t < 400; });
  flashes.forEach(function (f) {
    var q = proj(f.p[0], f.p[1], f.p[2]), k = (now - f.t) / 400;
    ctx.beginPath(); ctx.ellipse(q.x, q.y, q.s * (0.2 + k * 0.6), q.s * (0.15 + k * 0.45), 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(200,235,255,' + (0.8 * (1 - k)) + ')'; ctx.lineWidth = 3; ctx.stroke();
  });
}

function drawTarget() {
  if (MS) return;
  var b = R && R.inc, dr = (b && b.dr) || curDrill();
  if (!dr.target || S.phase !== 'play') return;
  var c = court(), nY = c.L / 2, hw = c.Wd / 2, t = dr.target;
  var y0 = nY + (c.L - nY) * t.y0, y1 = nY + (c.L - nY) * t.y1;
  poly([[t.x0 * hw, y0], [t.x1 * hw, y0], [t.x1 * hw, y1], [t.x0 * hw, y1]], ACCA(.13), ACCA(.45), 1.5);
}
function drawZones(now) {
  var pl = MS ? { x: 0, y: 0.5, side: 1, slag: 'fh' } : oefNu(), vk = slagPlek(pl.slag), P = pl.y + vk[1], een = pl.dr && (pl.dr.type === 'serveown' || pl.dr.type === 'overhead');
  (een ? [pl.side] : [-1, 1]).forEach(function (side) {
    var q = proj(pl.x + Math.abs(vk[0]) * side, P, 0);
    ctx.beginPath(); ctx.ellipse(q.x, q.y, 0.45 * q.s, 0.16 * q.s, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 2; ctx.stroke();
  });
  var b = R && R.inc;
  if (S.phase === 'play' && b && !b.judged) {
    var left = (b.tContact - now) / 1000;
    if (left < 0.9 && left > -NA_MIN / 1000) {
      var q2 = proj(b.c[0], b.c[1], b.c[2]), br = 0.14 * q2.s;
      var r = br * (1 + 6 * clamp(left / 0.9, 0, 1));
      var inPerfect = Math.abs(left * 1000) <= winP();
      ctx.beginPath(); ctx.arc(q2.x, q2.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = inPerfect ? ACC() : 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(2, br * 0.35); ctx.stroke();
    }
  }
}

var flashes = [];
/* ---------- versie 210: de streep achter de bal (vraag van Victor, in plaats van de gloed) ----------
   Hij volgt de echte baan van de laatste STREEP.ms, ook om een stuit of slag heen, en loopt uit in een punt. Een trage of stilliggende bal heeft er geen. */
var STREEP = { ms: 330, max: 9 };
function balAfstand(a, c) { return Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]); }
function balSpoor(b, now, p) {
  var l = b.spoor || (b.spoor = []), v = l[l.length - 1], been = b.kind + (b.tr || b.t0) + (b.tossT0 || ''), t;
  if (v && (now < v.t || now - v.t > 250 || balAfstand(v.p, p) > 1 + (now - v.t) * 0.08)) { l.length = 0; v = null; }   /* sprong in tijd of plaats: opnieuw beginnen */
  if (v && been === b.been) for (t = v.t + 8; t < now - 8; t += 8) l.push({ t: t, p: ballPos(b, t) });   /* bij weinig beelden per seconde toch elke stuit meenemen */
  v = l[l.length - 1]; b.been = been; if (!v || now - v.t >= 7) l.push({ t: now, p: p });
  while (l.length > 2 && now - l[1].t > STREEP.ms) l.shift();
}
/* van de bal naar achter: [{ p, u }], u = 0 bij de bal en 1 in de punt. Leeg als hij te traag gaat */
function streepPunten(b, now, p) {
  var l = b.spoor || [], uit = [{ p: p, s: 0 }], som = 0, eind = now - STREEP.ms, vT = now, vP = p, i, q, d, f, max = b.vlug ? 2.2 : STREEP.max;   /* versie 278: komt de bal vlug naar je racket, dan geen dikke streep */
  for (i = l.length - 1; i >= 0 && uit.length < 44; i--) {
    q = l[i]; d = balAfstand(vP, q.p); if (d < 0.01) { vT = q.t; continue; }
    f = Math.min(1, (max - som) / d, vT > q.t ? (vT - eind) / (vT - q.t) : 1); if (f <= 0) break;
    som += d * f; uit.push({ p: [vP[0] + (q.p[0] - vP[0]) * f, vP[1] + (q.p[1] - vP[1]) * f, vP[2] + (q.p[2] - vP[2]) * f], s: som }); if (f < 1) break;
    vT = q.t; vP = q.p;
  }
  uit.dekking = clamp((som / STREEP.ms * 1000 - 3) / 4, 0, 1); if (uit.length < 3 || !uit.dekking) { uit.length = 0; return uit; }
  uit.forEach(function (x) { x.u = x.s / som; }); return uit;
}
function volgBal(b, now) {
  var p = ballPos(b, now); balSpoor(b, now, p);
  if (b.kind === 'out' && b.sim && b.sim.wallHits && b.sim.wallHits.length) {
    var tt2 = (now - b.tr - balRem(b, now)) / 1000; b.wallIdx = b.wallIdx || 0;
    while (b.wallIdx < b.sim.wallHits.length && tt2 >= b.sim.wallHits[b.wallIdx].t) {
      var wh = b.sim.wallHits[b.wallIdx]; b.wallIdx++;
      if (wh.glass) { playGlass(); flashes.push({ p: wh.p.slice(), t: now }); } else playBounce(0.3);
    }
  }
  if (b.kind === 'in') {
    var tt = (now - b.t0 - balRem(b, now)) / 1000;
    while (b.evIdx < b.wps.length - 1 && tt >= b.wps[b.evIdx].t) {
      var ev = b.wps[b.evIdx]; b.evIdx++;
      if (ev.kind === 'ground') playBounce(0.6);
      if (ev.kind === 'wall') { playGlass(); flashes.push({ p: ev.p.slice(), t: now }); }
    }
  }
  if (b.kind === 'out' && b.sim) {
    var tt = Math.max(0, (now - b.tr - balRem(b, now)) / 1000);
    while (b.bounceIdx < b.sim.bounceTimes.length && tt >= b.sim.bounceTimes[b.bounceIdx]) { b.bounceIdx++; playBounce(b.bounceIdx === 1 ? 0.45 : 0.2); }
  }
  b.p3 = p; return p;
}

/* ---------- Rackets ----------
   Een spookracket (stippellijn) op de plek waar je de bal moet raken, en een in de wachthouding. Het echte racket van de spelers is 3D. */
function v3add(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
function v3norm(a) { var n = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; }
function v3cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function v3dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

function ellipsePts(cx, cy, a, b, n, fn) { var o = []; for (var i = 0; i < n; i++) { var t = i / n * Math.PI * 2, x = Math.cos(t), y = Math.sin(t); o.push(fn ? fn(x, y, a, b) : [cx + a * x, cy + b * y]); } return o; }
function roundRect(x0, y0, x1, y1, r, n) {
  var o = [], cs = [[x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180], [x1 - r, y0 + r, 270]];
  cs.forEach(function (c) { for (var i = 0; i <= n; i++) { var a = (c[2] + i / n * 90) * Math.PI / 180; o.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); } });
  return o;
}
/* de omtrek van het racket voor de stippellijn, in echte maten (meter): x = breedte, y = lengte (+ = naar de kop), het midden van de kop = 0. hals: de stukken tussen kop en greep, greep: begin en einde */
var MODELS = {
  padel: { head: ellipsePts(0, 0, 0.13, 0.15, 40, function (x, y) { return [0.13 * x * (y < 0 ? 1 - 0.22 * y * y : 1), (y > 0 ? 0.155 : 0.135) * y]; }),
    hals: [[[-0.075, -0.112], [0.075, -0.112], [0.022, -0.2], [-0.022, -0.2]]], greep: [-0.2, -0.33] },
  tennis: { head: ellipsePts(0, 0, 0.125, 0.16, 44),
    hals: [[[-0.07, -0.13], [-0.055, -0.14], [-0.009, -0.3], [-0.018, -0.3]], [[0.07, -0.13], [0.055, -0.14], [0.009, -0.3], [0.018, -0.3]]], greep: [-0.3, -0.5] },
  pickleball: { head: roundRect(-0.095, -0.135, 0.095, 0.135, 0.04, 6), greep: [-0.135, -0.265] }
};
function pathPts(pts) { ctx.moveTo(pts[0].x, pts[0].y); for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.closePath(); }
function drawRacket(H, yv, zv, hot) {
  yv = v3norm(yv);
  zv = v3norm(v3add(zv, yv, -v3dot(zv, yv)));
  var xv = v3cross(yv, zv), M = MODELS[S.sport] || MODELS.padel, k = RACKET_SCALE;
  function P2(q) { return proj.apply(null, v3add(v3add(H, xv, q[0] * k), yv, q[1] * k)); }
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.setLineDash([6, 6]); ctx.strokeStyle = hot ? ACCA(.95) : 'rgba(255,255,255,.55)';
  var head = M.head.map(P2), g0 = P2([0, M.greep[0]]), g1 = P2([0, M.greep[1]]);
  ctx.lineWidth = Math.max(2.5, head[0].s * 0.03);
  ctx.beginPath(); pathPts(head); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(g0.x, g0.y); ctx.lineTo(g1.x, g1.y); ctx.stroke();
  (M.hals || []).forEach(function (h) { ctx.beginPath(); pathPts(h.map(P2)); ctx.stroke(); });
  ctx.setLineDash([]);
}

function drawGhost(now) {
  var b = R && R.inc;
  if (S.phase !== 'play' || !b || b.judged) return;
  var left = (b.tContact - now) / 1000;
  if (left > 1.3 || left < -NA_MIN / 1000) return;
  var yv = b.dr.type === 'overhead' ? v3norm([0.25 * b.side, 0.15, 1]) : v3norm([b.side * 1, 0.28, 0.12]);
  var hot = Math.abs(left * 1000) <= winP();
  drawRacket(b.c, yv, [0, 1, 0], hot);
}

function drawReadyGhost(now) {
  if (MS || window.SWINGLAB_VIEWER) return;
  var b = R && R.inc, show = (S.phase === 'connected' && S.step === 'ready') || S.phase === 'countdown' ||
    (S.phase === 'play' && (!b || b.judged || (b.tContact - now) / 1000 > 1.1));
  if (!show) return;
  var pl = isMatchMode() ? null : oefNu(), hs = S.hand === 'left' ? -1 : 1, P = pl ? pl.y + 0.45 : curDrill().P || 1, px = pl ? pl.x : 0;
  var yv = v3norm([0, 0.95, 0.3]), Hc = [px, P - 0.6 + 0.95 * yv[1], 1.05 + 0.95 * yv[2]];
  var hot = !!S.rk && now - S.rk.t < 600 && v3dot(v3norm(S.rk.y), yv) > 0.93;
  // markering op de grond onder de plek waar de racketkop hoort, want van achteren zie je het racket op zijn kant
  var g = proj(Hc[0], Hc[1], 0);
  ctx.beginPath(); ctx.ellipse(g.x, g.y, 0.35 * g.s, 0.13 * g.s, 0, 0, Math.PI * 2);
  ctx.setLineDash([5, 5]); ctx.strokeStyle = hot ? ACCA(.9) : 'rgba(255,255,255,.55)'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.setLineDash([]);
  if (hot) { ctx.fillStyle = ACCA(.18); ctx.fill(); }
  drawRacket(Hc, yv, [hs, 0, 0], hot);
  var q = proj(px, Hc[1] - 1.5, 0);
  ctx.font = '600 ' + Math.round(Math.max(13, q.s * 0.09)) + 'px system-ui, sans-serif';
  /* versie 115: op een donker vlakje, zodat je het ook op een lichte vloer leest */
  var wt = TAAL.t(hot ? 'Wachthouding' : 'Terug naar de wachthouding'), wf = Math.round(Math.max(13, q.s * 0.09)), ww = ctx.measureText(wt).width / 2 + wf * 0.9, wh = wf * 1.9, wr = wh / 2, wy = q.y - wf * 0.35 - wh / 2;
  ctx.beginPath(); ctx.moveTo(q.x - ww + wr, wy); ctx.arcTo(q.x + ww, wy, q.x + ww, wy + wh, wr); ctx.arcTo(q.x + ww, wy + wh, q.x - ww, wy + wh, wr); ctx.arcTo(q.x - ww, wy + wh, q.x - ww, wy, wr); ctx.arcTo(q.x - ww, wy, q.x + ww, wy, wr); ctx.closePath();
  ctx.fillStyle = hot ? ACC() : 'rgba(12,16,26,.72)'; ctx.fill();
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  ctx.fillText(wt, q.x, q.y);
}

function drawParts(now) {
  parts = parts.filter(function (pt) { return now - pt.t < 600; });
  parts.forEach(function (pt) {
    var t = (now - pt.t) / 1000, q = proj(pt.x + pt.vx * t * 0.6, pt.y + pt.vy * t, pt.z + pt.vz * t * 0.6 - 2 * t * t);
    ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1.5, 0.035 * q.s), 0, Math.PI * 2);
    ctx.fillStyle = pt.lime ? ACCA(1 - t / 0.6) : 'rgba(255,255,255,' + (1 - t / 0.6) + ')';
    ctx.fill();
  });
}

/* versie 253: in de lobby dekt het laadscherm alles af. We tekenen enkel nu en dan een beeld, om de beurt het spelbeeld en een stuk van de vlucht: zo staat alles al klaar op de grafische chip en hapert het niet als het begint */
var lobbyN = 0, lobbyT = 0, lobbyRand = false, VOOR = { bots: [], wie: null };
function lobbyBeeld(now) {
  if (RAND.taak) lobbyRand = true; else if (lobbyRand) { lobbyRand = false; lobbyN = Math.min(lobbyN, 6); }   /* de mensen rond het veld zijn net klaar: ook die eens tekenen */
  perf3.last = 0; perf3.t0 = 0; perf3.n = 0; if (now - lobbyT < (lobbyN < 14 || RAND.taak ? 90 : 900)) return;
  var k = lobbyN++ % 6; S.tour = k ? { t0: now - (k - 1) * 195, dur: 1000, proef: true } : null; VOOR.wie = voorSpelers().slice(0, lobbyN - 1);
  try { drawFrame(now); } catch (err) { if (window.console) console.error('SwingLab tv:', err); }
  S.tour = null; VOOR.wie = null; perf3.last = 0; lobbyT = performance.now();
}
/* wie straks in een wedstrijd meespeelt staat in de lobby ook al klaar (per beeld een erbij): de andere spelers, en computers tot er vier zijn. startMatch neemt dezelfde figuren over (_wid, av) */
function voorSpelers() {
  var l = players.filter(function (q) { return !q.host && q.av; }).map(function (q) { return q.voor || (q.voor = { kind: 'human', p: q, _wid: ++WID }); });
  while (!START.mee && VOOR.bots.length < 3) VOOR.bots.push({ kind: 'bot', _wid: ++WID, g: botRij()[VOOR.bots.length].g });   /* versie 255: op een ander scherm komen de computers van de baas */
  l = l.concat(VOOR.bots.slice(0, Math.max(0, 4 - players.length)));
  l.forEach(function (w, i) { if (w.x == null) { w.team = 0; w.idx = 1; w.x = w.tx = (i - 1) * 1.6; w.y = w.ty = -court().L * 0.3; w.spd = 0; w.runPh = 0; w.cT = 0; w.zone = 'back'; } if (w.p) { w.name = w.p.name; w.hand = w.p.hand; w.av = w.p.av; } else { w.name = START.mee ? 'Bot' : botRij()[VOOR.bots.indexOf(w)].n; w.hand = 'right'; botAvatar(w); } });
  if (!START.mee && BOTZ !== botRij().map(function (q) { return q.n; }).join()) botsZeg();   /* een naam die moest wijzigen gaat meteen naar de gsm's */
  return l;
}
/* Elk beeld apart beveiligd: een fout in één beeld mag het spel nooit laten bevriezen */
function frame(now) {
  if (S.phase === 'pair' && !STUDIO && !S.demo && !window.SWINGLAB_VIEWER) { perf3.last = 0; perf3.t0 = 0; perf3.n = 0; requestAnimationFrame(frame); return; }   /* versie 120: het codescherm dekt alles af, dus niet tekenen */
  if (START.lobbyOp && START.lobbyOp() && !WATCHERS.length) { lobbyBeeld(now); requestAnimationFrame(frame); return; }
  bouwtNog = false; lobbyN = 0;
  try { drawFrame(now); } catch (err) { if (window.console) console.error('SwingLab tv:', err); }
  if (!bouwtNog && START.laadt && START.laadt()) START.laadBouw(1);
  requestAnimationFrame(frame);
}
/* versie 205: staat het laadscherm er nog voor, dan bouwen we het stadion in stappen, één per beeld, zodat de laadbalk echt meeloopt (anders staat alles 2 seconden stil).
   f = hoe ver het bouwen is. Geeft true als de rest van dit beeld moet wachten. */
var bouwtNog = false;
function bouwStap(f) { if (!START.laadt || !START.laadt()) return false; bouwtNog = true; perf3.last = 0; START.laadBouw(f); return true; }
/* een lichte handcamera-beweging, zoals bij een tv-uitzending, en een schok bij een punt */
var shakeS = { t0: 0, s: 0 };
function shake(s) { var now = performance.now(), live = now - shakeS.t0 < 300 ? shakeS.s : 0; shakeS.t0 = now; shakeS.s = Math.max(s || 1, live); }
function cameraMotion(now) {
  var el = document.getElementById('cv'); if (!el) return;
  var st = (now - shakeS.t0) / 1000;
  el.style.willChange = 'transform'; el._moved = true;
  var t = now / 1000, dx = Math.sin(t * 0.7) * 2.2 + Math.sin(t * 1.9) * 0.8, dy = Math.cos(t * 0.55) * 1.6 + Math.sin(t * 2.3) * 0.6, rot = Math.sin(t * 0.43) * 0.12;
  if (st < 0.55 && shakeS.s) { var k = Math.exp(-st * 7) * shakeS.s; dx += Math.sin(st * 70) * 9 * k; dy += Math.cos(st * 83) * 7 * k; rot += Math.sin(st * 55) * 0.5 * k; }
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { dx = dy = rot = 0; }
  el.style.transform = 'translate3d(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px,0) rotate(' + rot.toFixed(3) + 'deg) scale(1.025)';
}
/* Karakterstudio: een man en een vrouw naast elkaar op een podium, om ze te bestuderen en beter te maken */
var STUDIO = null;
var STUDIO_DEF = function () { return { anim: 'staan', rot: 0, zoom: 1, chars: [
  { label: 'Man', av: { gender: 'm', model: 'm_licht', skin: 's0', hair: 'eigen', hairCol: 'bruin', shirt: 'sport', shorts: 'zwart', shoes: 'wit', extra: 'geen', rok: false, body: JSON.parse(JSON.stringify(BODY.m)) } },
  { label: 'Vrouw', av: { gender: 'v', model: 'v_licht', skin: 's0', hair: 'eigen', hairCol: 'bruin', shirt: 'sport', shorts: 'zwart', shoes: 'wit', extra: 'geen', rok: false, body: JSON.parse(JSON.stringify(BODY.v)) } }] }; };
function studioSetup() {
  if (STUDIO.wacht && performance.now() < STUDIO.wacht) return false;   /* versie 120: even wachten op jouw uiterlijk, anders laden we eerst een verkeerd model */
  if (!G3.studio) {
  var sc = new THREE.Scene(); sc.background = new THREE.Color('#141922');
  var hemi = new THREE.HemisphereLight(0xe8f0ff, 0x2a2e36, 0.8); sc.add(hemi);
  var vul = new THREE.DirectionalLight(0xfff3e8, 0.24); vul.position.set(-3, 2.4, -5); sc.add(vul);   /* versie 279: zacht licht op de andere kant, anders ligt het halve gezicht in de schaduw */
  var key = new THREE.DirectionalLight(0xffffff, 1.06); key.position.set(2.5, 5, -5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  var kc = key.shadow.camera; kc.left = -3; kc.right = 3; kc.top = 3; kc.bottom = -1; kc.near = 1; kc.far = 20; key.shadow.bias = -0.0005; sc.add(key);
  var rim = new THREE.DirectionalLight(0x9fc4ff, 0.9); rim.position.set(-4, 3, 5); sc.add(rim);
  var floor = new THREE.Mesh(new THREE.CircleGeometry(3.2, 72), new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.85 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
  var ring = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.2, 72), new THREE.MeshBasicMaterial({ color: new THREE.Color(SPORT_HEX[S.sport]) })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.002; sc.add(ring);
  G3.studio = { scene: sc, cam: new THREE.PerspectiveCamera(30, 1, 0.1, 60), chars: [null, null], ring: ring, floor: floor, hemi: hemi,
    w: [{ x: 0.75, y: 0, team: 0, hand: 'right', spd: 0, runPh: 0, name: 'Man' }, { x: -0.75, y: 0, team: 0, hand: 'right', spd: 0, runPh: 0, name: 'Vrouw' }] };
  }
  var st = G3.studio, ok = true;
  STUDIO.chars.forEach(function (c, i) {
    var id = modelFor(c.av), M = PLAYERS3D[id];
    if (!M.ready) { loadModel(id); ok = false; return; }
    var H3 = st.chars[i];
    if (!H3 || H3.modelId !== id || (H3.metHand || 'right') !== (c.hand || 'right')) {
      if (H3) { st.scene.remove(H3.g); ruimOp(H3.g); st.scene.remove(H3.cloth.g); ruimOp(H3.cloth.g); if (H3.racket) st.scene.remove(H3.racket); }
      H3 = makeRigged(c.av); st.scene.add(H3.g); st.scene.add(H3.cloth.g); st.chars[i] = H3; H3.metHand = st.w[i].hand = c.hand || 'right';   /* versie 244: speel je links, dan staat je speler er ook linkshandig */
    }
  });
  return ok;
}
/* versie 109: het racket apart in beeld (Jouw speler, deel Racket): fijn model, studiolicht, draaibaar */
function renderRacketStudio(now) {
  var r = G3.r, sp = S.sport, d = racketDesign(STUDIO.chars[0].av, sp), key = sp + JSON.stringify(d), R0 = G3.rkStudio;
  var px = Math.min(DPR, 2); if (G3.w !== W || G3.h !== H || G3.px !== px) { r.setPixelRatio(px); r.setSize(W, H, false); G3.w = W; G3.h = H; G3.px = px; }
  if (!R0) {
    var sc = new THREE.Scene(), env = new THREE.Scene(), box = function (x, y, z, w, h, dd, l, s) { var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), new THREE.MeshBasicMaterial({ color: new THREE.Color(l, l, l), side: s || THREE.FrontSide })); m.position.set(x, y, z); env.add(m); };
    box(0, 0, 0, 10, 10, 10, 0.05, THREE.BackSide); box(0, 4.8, 0, 5, 0.1, 4, 3.2); box(-4.8, 1, 2, 0.1, 6, 1.6, 3); box(4.8, 1, 1, 0.1, 6, 2.4, 1.6); box(1.5, 1, 4.8, 1.2, 6, 0.1, 1); box(0, 0, -4.8, 6, 3, 0.1, 1);
    var pm = new THREE.PMREMGenerator(r); sc.environment = pm.fromScene(env, 0.02).texture; pm.dispose();
    var zon = new THREE.DirectionalLight(0xffffff, 1.1); zon.position.set(-1, 1.6, 2.2); zon.castShadow = true; zon.shadow.mapSize.set(1024, 1024); var c = zon.shadow.camera; c.left = c.bottom = -0.5; c.right = c.top = 0.5; c.near = 0.5; c.far = 5; zon.shadow.bias = -0.0004; zon.shadow.normalBias = 0.002; sc.add(zon);
    var draai = new THREE.Group(); sc.add(draai);
    R0 = G3.rkStudio = { scene: sc, draai: draai, cam: new THREE.PerspectiveCamera(26, 1, 0.05, 20), key: '', last: now };
  }
  if (R0.key !== key) {
    while (R0.draai.children.length) { var oud = R0.draai.children[0]; R0.draai.remove(oud); oud.traverse(function (o) { if (o.isMesh) { o.geometry.dispose(); [].concat(o.material).forEach(function (m) { if (m.map) m.map.dispose(); if (m.bumpMap) m.bumpMap.dispose(); m.dispose(); }); } }); }
    var g = SwingRackets.maak(sp, racketVorm(sp, d.shape), racketKleuren(d, sp), true), b = new THREE.Box3().setFromObject(g), sz = b.getSize(new THREE.Vector3());
    g.position.y = -(b.min.y + b.max.y) / 2; R0.draai.add(g); R0.w = sz.x; R0.h = sz.y; R0.key = key;
  }
  if (STUDIO.rkAuto) STUDIO.rkY += Math.min(50, now - R0.last) * 0.0005; R0.last = now;
  var sig = [key, STUDIO.rkX, STUDIO.rkY, W, H, px, DONKER && DONKER.matches].join(); if (R0.sig === sig) return; R0.sig = sig;   // niets veranderd: niet opnieuw tekenen (spaart batterij)
  R0.draai.rotation.set(STUDIO.rkX || 0, STUDIO.rkY || 0, STUDIO.vriend ? -0.24 : 0, 'ZYX');   /* op de vriendpagina een beetje schuin, rechts van de naam */
  var cam = R0.cam, t = Math.tan(cam.fov * Math.PI / 360); cam.aspect = W / H; cam.position.set(0, 0, Math.max(R0.h / 2 / t, R0.w / 2 / t / cam.aspect) * 1.1 + 0.1); cam.lookAt(0, 0, 0); if (STUDIO.vriend) cam.setViewOffset(W, H, -W * 0.2, 0, W, H); cam.updateProjectionMatrix();
  studioGrond();
  var enc = r.outputEncoding; r.outputEncoding = THREE.sRGBEncoding; r.render(R0.scene, cam); r.outputEncoding = enc;
  ctx.drawImage(r.domElement, 0, 0, W, H);
  if (!STUDIO.rkOk) { STUDIO.rkOk = true; try { parent.postMessage({ type: 'swinglab-racket-ok' }, location.origin); } catch (e) {} }
}
/* versie 144: achtergrond van Jouw speler. Licht overdag, zodat je ook een donkere speler goed ziet; rustig donkerblauw in de donkere modus */
var DONKER = null; try { DONKER = matchMedia('(prefers-color-scheme: dark)'); } catch (e) {}
function studioGrond() {
  var d = DONKER && DONKER.matches, g = ctx.createLinearGradient(0, 0, 0, H);
  var k = STUDIO.grond ? STUDIO.grond[d ? 'donker' : 'licht'] : d ? ['#3a475c', '#182130'] : ['#e6ecf4', '#a9b9ce'];   /* de vriendpagina geeft de kleur van de divisie mee */
  g.addColorStop(0, k[0]); g.addColorStop(1, k[1]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); return d;
}
function renderStudio(now) {
  if (STUDIO.vriend && STUDIO.wacht > now) { studioGrond(); return; }   /* eerst weten welk racket */
  if (STUDIO.solo && STUDIO.focus === 'racket') { renderRacketStudio(now); if (START.laadKlaar) START.laadKlaar(); return; }
  if (G3.rkStudio) G3.rkStudio.sig = '';
  var donker = true; if (STUDIO.solo) donker = studioGrond(); else { ctx.fillStyle = '#141922'; ctx.fillRect(0, 0, W, H); }
  if (!studioSetup()) {
    /* versie 205: een laadbalk met het percentage van het model zelf (play.html). Lukt het niet, dan staat hier de tekst */
    var ms = STUDIO.chars.map(function (c) { return PLAYERS3D[modelFor(c.av)]; }), mis = ms.some(function (M) { return M.failed; });
    if (START.laadSpeler) START.laadSpeler(mis ? -1 : ms.reduce(function (s, M) { return s + (M.ready ? 1 : M.deel || 0); }, 0) / ms.length);
    if (START.laadSpeler && !mis) return;
    ctx.fillStyle = donker ? 'rgba(255,255,255,.8)' : 'rgba(20,28,40,.75)'; ctx.font = '600 22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(TAAL.t(mis ? 'Je speler kon niet geladen worden' : 'Speler laden'), W / 2, H / 2); ctx.textAlign = 'left'; return; }
  if (START.laadKlaar) START.laadKlaar();
  var st = G3.studio, dt = Math.min(0.05, Math.max(0, (now - (st.last || now)) / 1000)); st.last = now;
  var px = Math.min(DPR, 1.5); if (G3.w !== W || G3.h !== H || G3.px !== px) { G3.r.setPixelRatio(px); G3.r.setSize(W, H, false); G3.w = W; G3.h = H; G3.px = px; }
  st.ring.material.color.set(SPORT_HEX[S.sport]);
  if (STUDIO.solo) { st.scene.background = null; var dk = PLAYERS3D[modelFor(STUDIO.chars[0].av)].dark; st.hemi.intensity = dk ? 1.05 : 0.8;   /* anders zie je het gezicht van een donkere speler amper */ st.floor.material.color.set(donker ? (dk ? '#0f141d' : '#1b2433') : dk ? '#31343a' : '#565a63'); }
  STUDIO.chars.forEach(function (c, i) {
    var w = st.w[i], a = STUDIO.juich > now ? 'juichen' : STUDIO.anim, thc = (STUDIO.rot || 0) * Math.PI / 180, sg = i === 0 ? 1 : -1; w.av = c.av; w.name = c.name != null ? c.name : c.label;
    var off = STUDIO.chars.length === 1 ? 0 : 0.75;
    w.x = sg * off * Math.cos(thc); w.y = -sg * off * Math.sin(thc);          // altijd naast elkaar, ook als de camera rond draait (alleen: in het midden)
    w.spd = a === 'wandelen' ? 1.3 : a === 'lopen' ? 4.6 : 0; w.runPh = (w.runPh || 0) + dt * w.spd * 2.4;
    if (a === 'forehand' || a === 'backhand' || a === 'smash' || SLAG[a]) { w.slag = SLAG[a] ? a : ''; w.sk = SLAG[a] ? SLAG[a].sk : a === 'forehand' ? 'fh' : a === 'backhand' ? 'bh' : 'over'; if (!w.cT || now > w.cT + 1400) w.cT = now + 640 + i * 140; } else w.cT = 0;
    w.cheer = a === 'juichen';
    var H3 = st.chars[i]; updateRigged(H3, w, now, null, dt);
    if (H3.racket && H3.racket.parent !== st.scene) st.scene.add(H3.racket);
  });
  var th = (STUDIO.rot || 0) * Math.PI / 180, R = 6.6 / (STUDIO.zoom || 1), cam = st.cam, ty = 0.92 + (1 - 1 / (STUDIO.zoom || 1)) * 0.35;
  var camY = 1.05;
  if (STUDIO.solo) {
    // vloeiend inzoomen: hoofd (haar, haarkleur, baard, extra), schoenen, of de hele speler
    var Rb = W < H ? 5.6 : 4.4, tR = Rb, tT = 0.93, tY = 1.05, H0 = st.chars[0];
    if (STUDIO.focus === 'head' && H0 && H0.B.head) { var hp0 = wpos(H0.B.head); tR = W < H ? 1.7 : 1.35; tT = hp0.y + 0.05; tY = hp0.y + 0.08; }
    else if (STUDIO.focus === 'arm') { tR = W < H ? 2.2 : 1.8; tT = 1.02; tY = 1.12; }
    else if (STUDIO.focus === 'feet') { tR = W < H ? 2.1 : 1.7; tT = 0.14; tY = 0.42; }
    var nowT = performance.now(), dtc = Math.min(0.1, (nowT - (STUDIO.camT || nowT)) / 1000); STUDIO.camT = nowT;
    var kk = STUDIO.camR == null ? 1 : 1 - Math.exp(-dtc * 4.5);
    STUDIO.camR = STUDIO.camR == null ? tR : STUDIO.camR + (tR - STUDIO.camR) * kk;
    STUDIO.camTy = STUDIO.camTy == null ? tT : STUDIO.camTy + (tT - STUDIO.camTy) * kk;
    STUDIO.camY = STUDIO.camY == null ? tY : STUDIO.camY + (tY - STUDIO.camY) * kk;
    R = STUDIO.camR; ty = STUDIO.camTy; camY = STUDIO.camY;
    var opK = STUDIO.focus === 'head' && hp0 ? [hp0.x, hp0.z] : [0, 0]; STUDIO.camK = (STUDIO.camK || opK).map(function (o, i) { return o + (opK[i] - o) * kk * 0.7; });   /* versie 226: hij staat niet meer kaarsrecht, dus de camera volgt zijn hoofd */
  }
  if (STUDIO.portrait && st.chars[0] && st.chars[0].B.head) { var hp = wpos(st.chars[0].B.head); R = 1.05; ty = hp.y + 0.02; cam.fov = 30; cam.position.set(0, hp.y + 0.06, -R); cam.lookAt(0, ty, 0); cam.aspect = W / H; cam.updateProjectionMatrix(); G3.r.render(st.scene, cam); ctx.drawImage(G3.r.domElement, 0, 0, W, H); portraitTick(); return; }
  cam.aspect = W / H; cam.fov = 30; if (window.__studioLook) ty = window.__studioLook; var ck = STUDIO.camK || [0, 0]; cam.position.set(ck[0] + Math.sin(th) * R, camY, ck[1] - Math.cos(th) * R); cam.lookAt(ck[0], ty, ck[1]);
  cam.updateProjectionMatrix();
  G3.r.render(st.scene, cam);
  ctx.drawImage(G3.r.domElement, 0, 0, W, H);
  // naam boven elk karakter
  st.chars.forEach(function (H3, i) {
    if (!H3 || !STUDIO.chars[i]) return;
    var hd = H3.B.head ? wpos(H3.B.head) : new THREE.Vector3(st.w[i].x, 1.7, 0); hd.y += 0.32; hd.project(cam);
    var sx = (hd.x + 1) / 2 * W, sy = (1 - hd.y) / 2 * H, lab = STUDIO.chars[i].label, b = bodyOf(STUDIO.chars[i].av);
    if (!lab) return;
    ctx.font = '700 ' + Math.round(H * 0.03) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(lab, sx, sy);
    ctx.font = '500 ' + Math.round(H * 0.02) + 'px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillText(b.h + ' cm', sx, sy + H * 0.028); ctx.textAlign = 'left';
  });
}
function drawFrame(now) {
  if (STUDIO) { var cvs = document.getElementById('cv'); if (cvs && cvs.style.transform) cvs.style.transform = ''; renderStudio(now); return; }
  cameraMotion(now);
  var fade = 0;
  if (S.tour) {
    if (!S.tour.proef && START.voor && START.voor()) { S.tour.t0 = now; perf3.last = 0; }   /* versie 253: de vlucht begint pas als het laadscherm opengaat */
    var tu = (now - S.tour.t0) / S.tour.dur;
    if (tu < 1) { if (tu < 0.9) { if (renderTour(now)) return; } else fade = (1 - tu) / 0.1; }
    else S.tour = null;
  }
  drawFrameMain(now);
  if (fade > 0 && S.tour) { ctx.save(); ctx.globalAlpha = clamp(fade, 0, 1); renderTour(now, true); ctx.restore(); }   // de vlucht vervaagt in het spelbeeld
}
function drawFrameMain(now) {
  if (VOLG) volgTick(now);
  else if (MS) { matchTick(now); meeTik(now); }
  else if (R && S.phase === 'play') {
    oefTik(now); if (R.balls < BALLS && (!R.inc || R.inc.judged) && now >= R.nextLaunch) launchBall(now);
    var b = R.inc;
    if (b && !b.judged && isBlockable(b) && now >= b.tContact - 30) tryBlockTraining(b, now);
    if (b && !b.judged && b.kind === 'in' && now > b.tContact + 45) continueBall(b, now);
    if (b && !b.judged && now > laatsteKans(b) + NET_WACHT) finalizeMiss(b, now);
    if (R.balls >= BALLS && R.inc && R.inc.judged && R.pending === 0 && now > R.lastJudge + 1300) endRound();
  }
  // ballen opruimen
  balls = balls.filter(function (b) {
    if (b.held) return !!MS || !!R && (b === R.vast || b === R.aan) && (S.phase === 'play' || S.phase === 'countdown');   // de bal in je hand (of die van de trainer) blijft tot hij vertrekt
    if (b.kind === 'in') return now < b.t0 + b.Tf * 1000 + 900;
    return now < b.tr + (b.sim.pts.length * b.sim.dt + 0.4) * 1000;
  });

  CAM.y += (camTarget.y - CAM.y) * 0.06; CAM.z += (camTarget.z - CAM.z) * 0.06;
  var stadWas = G3.stadKey; drawCourt(now);
  if (G3.stadKey !== stadWas && bouwStap(0.45)) return;
  drawTarget(); drawZones(now);
  balls.forEach(function (b) { volgBal(b, now); });
  render3D(now);
  drawGhost(now); drawReadyGhost(now); drawParts(now); drawFlashes(now);
  // donkere randen, zoals een echt camerabeeld
  var vg = ctx.createRadialGradient(W / 2, H * 0.55, H * 0.5, W / 2, H * 0.55, H * 1.1);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.32)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}

/* ---------- Verbinding met de telefoon ---------- */
/* de code, de verbinding en het laden zitten in play.html (SwingStart); hier komt binnen wat de telefoons sturen */
var setStatus = START.status;
function send(m) { if (conn && conn.open) { try { conn.send(m); } catch (e) {} } }

/* ---------- Meerdere telefoons op één tv ----------
   De eerste telefoon is de gastheer: die kiest alles. Tot 4 spelers kunnen dezelfde code intikken. */
var players = START.spelers;   /* dezelfde lijst als in play.html: nooit vervangen, alleen aanvullen of leegmaken */
function hostPlayer() { for (var i = 0; i < players.length; i++) if (players[i].host) return players[i]; return null; }
function sendTo(pl, m) { if (pl && pl.conn && pl.conn.open) { try { pl.conn.send(m); } catch (e) {} } }
function broadcast(m) { players.forEach(function (pl) { sendTo(pl, m); }); }
function lobbyMsg() {
  var list = players.map(function (q) { return { id: q.id, name: q.name, host: q.host, ready: !!q.ready, scherm: !!q.scherm }; });
  players.forEach(function (pl) { sendTo(pl, { type: 'lobby', you: pl.id, host: pl.host, players: list, mode: S.mode, sport: S.sport }); }); botsZeg();
  toonCode();
}
function removePlayer(pl) {
  var i = players.indexOf(pl); if (i < 0) return;
  players.splice(i, 1);
  if (MS) MS.who.forEach(function (w) {
    if (w.p !== pl) return;
    var moetOpslaan = MS.state === 'serveWait' && MS.srvInfo && MS.srvInfo.w === w;
    w.kind = 'bot'; w.name = botNieuw(MS.who.concat(players).map(function (q) { return q.name; }), w.av && w.av.gender, !!w.av).n; w.p = null;
    if (moetOpslaan) { balls = balls.filter(function (b) { return b !== MS.heldBall; }); MS.heldBall = null; MS.state = 'wait'; MS.after = 'serve'; MS.nextAt = performance.now() + 800; }
  });
  if (pl.host && players.length) { players[0].host = true; conn = players[0].conn; }
  if (!players.length) { phoneGone(); kijkersStand('pauze'); return; }
  lobbyMsg(); toonTelt();
  if (MS && MS.winner == null) updateMatchHud();
  if (S.phase === 'done' && isMatchMode()) $('doneAgain').textContent = opnieuwTekst();
  magStarten();
}
/* versie 115: de start van een wedstrijd op één plaats. Wordt opnieuw bekeken bij elke wijziging: iemand staat klaar, komt erbij of gaat weg.
   ready = klaar voor deze start; cal = heeft de wachthouding al eens ingesteld; gevraagd = we vroegen om de wachthouding */
function isMatchMode() { return S.mode === 'match' || S.mode === 'ranked'; }
function opnieuwTekst() { return (hostPlayer() ? hostPlayer().name : 'De eerste speler') + ' kan op de telefoon een nieuwe wedstrijd starten.'; }
function vraagHouding(pl) { if (!pl.host && !pl.cal && !pl.gevraagd) { pl.gevraagd = true; sendTo(pl, { type: 'goReady' }); } }
function magStarten() {
  if (!isMatchMode() || !players.length) return;
  if (S.phase === 'done') {
    if (!S.wilStart) return;
    var mist = players.filter(function (q) { return !q.cal; });
    if (mist.length) { mist.forEach(vraagHouding); $('doneAgain').textContent = 'Wacht op ' + mist.map(function (q) { return q.name; }).join(' en ') + ': neem de wachthouding aan en tik op je telefoon.'; return; }
    startMatch(); return;
  }
  if ((S.phase === 'connected' || S.phase === 'pair') && players.every(function (q) { return q.ready; })) startSpel();
}
/* versie 253 (vraag van Victor): de gastheer klikte op Start. Het laadscherm gaat open (B.start in play.html, als alles geladen is), de vlucht door het stadion begint,
   en intussen neemt iedereen op zijn telefoon de wachthouding aan: zie wachtAf in startCountdown. S.startKomt = er is geklikt maar het scherm is nog niet open, S.wachtOp = dit begin wacht op de wachthouding */
function startSpel() {
  if (S.startKomt) return; S.startKomt = true;
  (START.start || function (f) { f(); })(function () {
    S.startKomt = false; if (S.phase === 'play' || S.phase === 'countdown') return;
    S.wachtOp = true; TRAINER.on = false; if (isMatchMode()) startMatch(); else { MS = null; startCountdown(); }
  });
}
function wieMist() { return (MS ? players : players.filter(function (q) { return q.host; })).filter(function (q) { return !q.cal; }); }
function klaarZeg(l, tekst) {
  var el = $('klaarMsg'), t = !l.length ? tekst || '' : (l.length < players.length && players.length > 1 ? l.map(function (q) { return q.name; }).join(', ').replace(/, ([^,]*)$/, ' en $1') + ': racket' : 'Racket') + ' op navelhoogte, recht naar het scherm. Tik dan op je telefoon.';
  if (el.textContent !== t) { el.textContent = t; mee('klaar', t); } el.hidden = !t;
}
/* versie 116: de code blijft zichtbaar zolang er nog iemand bij kan */
function toonCode() {
  var code = START.code, kan = code && players.length > 0 && players.length < 4;
  Array.prototype.forEach.call(document.querySelectorAll('.lobbycode'), function (el) {
    el.hidden = !kan; el.innerHTML = kan ? '<span>Nog iemand erbij? Tik deze code in op je telefoon:</span><b class="num">' + code + '</b>' : '';
  });
}

function escTv(t) { return String(t || '').replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/* ---------- jouw speler in 3D op de telefoon (in een venster van de app) ---------- */
function soloAv(a) {
  a = a || {}; var g = a.gender === 'v' ? 'v' : 'm';
  return { racket: a.racket || null, beard: a.beard || 'geen', gender: g, skin: a.skin || 's0', hair: a.hair || 'eigen', hairCol: a.hairCol || 'zwart', shirt: a.shirt || 'sport', shorts: a.shorts || 'zwart', shoes: a.shoes || 'wit', extra: a.extra || 'geen', bril: a.bril || 'geen', sieraad: a.sieraad || 'geen', pols: a.pols || 'geen', kostuum: a.kostuum || 'geen', sokken: a.sokken || 'laag', rok: false, body: JSON.parse(JSON.stringify(BODY[g])) };
}
function startSolo() {
  document.body.classList.add('solo');
  STUDIO = { anim: 'staan', rot: 0, zoom: 1.35, solo: true, wacht: performance.now() + 1500, chars: [{ label: '', av: soloAv(null) }] };
  document.body.classList.add('studio');
  /* versie 160: de pagina van een vriend toont het racket van zijn sport (vraag van Victor), geen speler: dan hoeft er ook geen spelersmodel te laden */
  STUDIO.vriend = /[?&]vriend=1/.test(location.search); var rustig = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  STUDIO.stil = rustig;   /* wie op zijn toestel minder beweging vraagt, ziet enkel de losse houding, ademen en knipperen */
  if (STUDIO.vriend) { STUDIO.wacht = performance.now() + 8000; STUDIO.focus = 'racket'; STUDIO.rkY = -0.5; STUDIO.rkX = 0.06; STUDIO.rkAuto = !rustig; }
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin) return; var m = e.data || {};
    if (m.type === 'swinglab-focus') { if (m.focus === 'racket' && STUDIO.focus !== 'racket') { STUDIO.rkY = -0.5; STUDIO.rkX = 0.06; STUDIO.rkAuto = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } STUDIO.focus = m.focus; return; }
    if (m.type === 'swinglab-av') { STUDIO.wacht = 0; STUDIO.nieuw = performance.now(); if (m.grond) STUDIO.grond = m.grond; STUDIO.chars[0].av = soloAv(m.av); STUDIO.chars[0].hand = m.hand === 'left' ? 'left' : 'right'; STUDIO.chars[0].name = m.name || ''; if (START.SPORT[m.sport]) S.sport = m.sport; else if (m.sport) START.metSport(m.sport, function () { S.sport = m.sport; }); }
  });
  // draaien met je vinger
  var drag = null, el = document.getElementById('cv') || document.body;
  el.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, r: STUDIO.rot || 0, ry: STUDIO.rkY || 0, rx: STUDIO.rkX || 0 }; STUDIO.rkAuto = false; try { el.setPointerCapture(e.pointerId); } catch (_) {} });
  el.addEventListener('pointermove', function (e) { if (drag && STUDIO.focus === 'racket') { STUDIO.rkY = drag.ry + (e.clientX - drag.x) * 0.012; STUDIO.rkX = Math.max(-1.2, Math.min(1.2, drag.rx + (e.clientY - drag.y) * 0.009)); } else if (drag) STUDIO.rot = drag.r + (e.clientX - drag.x) * 0.6; });   /* versie 108: draait mee met je vinger */
  ['pointerup', 'pointercancel'].forEach(function (t) { el.addEventListener(t, function (e) { if (STUDIO.vriend && drag) STUDIO.rkAuto = !rustig; drag = null; }); });
  el.style.touchAction = STUDIO.vriend ? 'pan-y' : 'none';
  try { parent.postMessage({ type: 'swinglab-solo-ready' }, location.origin); } catch (e) {}
  if (/[?&]portrait=1/.test(location.search)) {
    STUDIO.portrait = true; STUDIO.jobs = [];
    window.addEventListener('message', function (e) { if (e.origin === location.origin && e.data && e.data.type === 'swinglab-portrait') STUDIO.jobs.push({ key: e.data.key, av: soloAv(e.data.av), f: 0 }); });
    try { parent.postMessage({ type: 'swinglab-portrait-ready' }, location.origin); } catch (e) {}
  }
}
function portraitTick() {
  if (!STUDIO.jobs) return;
  var j = STUDIO.job || (STUDIO.job = STUDIO.jobs.shift()); if (!j) return;
  if (j.f === 0) { STUDIO.chars[0].av = j.av; STUDIO.chars[0].name = ''; }
  var M = PLAYERS3D[modelFor(j.av)]; if (!M.ready) return;
  j.f++; if (j.f < 14) return;
  try {
    var src = document.getElementById('cv'), t = document.createElement('canvas'); t.width = t.height = 160;
    var s = Math.min(src.width, src.height); t.getContext('2d').drawImage(src, (src.width - s) / 2, (src.height - s) / 2, s, s, 0, 0, 160, 160);
    parent.postMessage({ type: 'swinglab-portrait', key: j.key, url: t.toDataURL('image/jpeg', 0.84) }, location.origin);
  } catch (e) {}
  STUDIO.job = null;
}
/* ---------- online: wie meekijkt krijgt het beeld van dit scherm ---------- */
var WATCHERS = [];
/* versie 178: de kijker weet of er iemand speelt ('live' of 'pauze'), anders staart hij naar een stilstaand beeld */
function kijkersStand(t) { uitZeg({ type: t }); }
/* versie 257: het beeld is enkel het veld, de stand staat in gewone tekst erboven. Daarom krijgt een kijker ook de stand (uitStand, enkel als er iets verandert), elke slag (uitSlag) en elk oordeel, en tekent play.html (startWatch) daar een uitzending van. MS.kt = de cijfers van deze wedstrijd */
var UITZ = { s: '', iv: 0 }, SLAGNAAM = { fh: 'Forehand', bh: 'Backhand', over: 'Smash', vfh: 'Volley', vbh: 'Volley', gfh: 'Via het glas', gbh: 'Via het glas', lfh: 'Lob', lbh: 'Lob', kfh: 'Korte bal', kbh: 'Korte bal', jfh: 'Bajada', jbh: 'Bajada', hfh: 'Halfvolley', hbh: 'Halfvolley', ufh: 'Forehand', ubh: 'Backhand', dfh: 'Dink', dbh: 'Dink', wfh: 'Dink', wbh: 'Dink', efh: 'Erne', ebh: 'Erne', sbh: 'Slice', pbh2: 'Backhand', band: 'Bandeja', vib: 'Víbora', uit3: 'Smash het veld uit', eig: 'Via het eigen glas', ste: 'Opslag', spa: 'Opslag', spi: 'Opslag' };
function uitZeg(m) { WATCHERS.forEach(function (w) { try { if (w.c.open) w.c.send(m); } catch (e) {} }); }
function kijkCijfers() { return MS.kt || (MS.kt = { p: [0, 0], v: [0, 0], op: [0, 0], rij: [0, 0], r: 0, l: 0, n: 0, h: [] }); }
function uitSlag(w, baan, kind) {
  if (!w || !MS || MS.volg) return; var K = kijkCijfers(), p = baan.pts, v = 0;
  if (p && p.length > 1) v = Math.round(Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]) / baan.dt * 3.6);
  K.r = kind === 'serve' ? 1 : K.r + 1; K.l = Math.max(K.l, K.r); K.v[w.team] = Math.max(K.v[w.team], v);
  if (WATCHERS.length) uitZeg({ type: 'slag', n: K.r, w: w.name, t: w.team, s: kind === 'serve' ? 'Opslag' : SLAGNAAM[w.slag] || SLAGNAAM[w.sk] || 'Slag', v: v });
}
function uitPunt(t, waarom) {
  var K = kijkCijfers(), nul = !MS.pts[0] && !MS.pts[1], l = MS.sets[MS.sets.length - 1], g = S.sport === 'pickleball' ? null : MS.games, s;
  s = MS.winner != null ? scoreLine(0) : !nul ? pointText(0) + '-' + pointText(1) : g && (g[0] || g[1]) ? g[0] + '-' + g[1] : l ? l[0] + '-' + l[1] : pointText(0) + '-' + pointText(1);
  K.p[t]++; K.op[t]++; K.op[1 - t] = 0; K.rij[t] = Math.max(K.rij[t], K.op[t]); K.n++; K.h.unshift([t, waarom, noteTxt, s]); K.h.length = Math.min(K.h.length, 8);
}
function uitStand() {
  var v = VENUES[S.sport] || [], e = START.eerste && START.eerste[S.sport], E = S.phase === 'connected' && v[e] || env() || v[0] || {}, o = { type: 'stand', fase: S.phase, sport: S.sport, veld: Math.max(0, v.indexOf(E)), waar: (E.venue || '') + (E.city ? ', ' + E.city : ''), kijkers: WATCHERS.length, soort: MS ? (MS.ranked ? 'ranked' : 'match') : S.mode };
  if (S.phase === 'connected' || !MS && !R) { o.fase = 'connected'; o.wie = players.map(function (q) { return q.name; }); o.les = isMatchMode() ? '' : curDrill().name; return o; }
  if (MS) {
    var K = MS.volg ? null : kijkCijfers(), pk = S.sport === 'pickleball', uit = MS.winner != null; if (!uit && !MS.volg) serverNow();
    Object.assign(o, { nr: MS.nr, ploeg: MS.teams.map(function (T, t) { return { n: teamName(t), w: T.map(function (w) { return w.name; }), op: !uit && MS.server === t ? 1 : 0 }; }), sets: MS.sets.map(function (s) { return [s[0], s[1]]; }), g: pk ? MS.setsWon : MS.games, p: [pointText(0), pointText(1)], wint: uit ? MS.winner : -1,
      extra: uit ? '' : pk ? 'Stand ' + pkCall() : MS.tb ? (MS.superTB ? 'Super tie-break tot 10' : 'Tie-break') : '', rust: MS.state === 'wait' ? 1 : 0, k: K ? { p: K.p, v: K.v, rij: K.rij, l: K.l, n: K.n, h: K.h } : null });
  } else Object.assign(o, { wie: [S.player || 'Speler'], les: curDrill().name, punten: R.score, bal: R.balls, van: BALLS, reeks: R.streak, k: { perfect: R.perfect, goed: R.good, mis: R.miss + R.outs, top: Math.round(R.best) } });
  return o;
}
function uitTik() {
  if (!WATCHERS.length) { clearInterval(UITZ.iv); UITZ.iv = 0; UITZ.s = ''; return; }
  try { var o = uitStand(), s = JSON.stringify(o); if (s !== UITZ.s) { UITZ.s = s; uitZeg(o); } } catch (e) { if (window.console) console.error('SwingLab kijkers:', e); }
}
function addWatcher(c) {
  var wie = c.metadata && c.metadata.wie; if (wie) WATCHERS.slice().forEach(function (w) { if (w.wie === wie) { WATCHERS.splice(WATCHERS.indexOf(w), 1); try { w.call.close(); w.c.close(); } catch (e) {} } });   /* versie 266: dezelfde kijker is terug na een onderbreking, zijn vorige plaats komt vrij */
  if (WATCHERS.length >= 3) { try { c.send({ type: 'vol' }); } catch (e) {} setTimeout(function () { try { c.close(); } catch (e) {} }, 600); return; }
  try {
    var cv = document.getElementById('cv'), st = cv.captureStream ? cv.captureStream(30) : null; if (!st || !c.open) return;
    var call = START.peer.call(c.peer, st); WATCHERS.push({ c: c, call: call, wie: wie });
    if (!players.length) c.send({ type: 'pauze' });
    UITZ.s = ''; uitTik(); if (!UITZ.iv) UITZ.iv = setInterval(uitTik, 200);
    c.on('close', function () { WATCHERS = WATCHERS.filter(function (w) { return w.c !== c; }); try { call.close(); } catch (e) {} });
    showShot('Iemand kijkt online mee (' + WATCHERS.length + ')');
  } catch (e) {}
}
/* versie 277: de gsm zag een heel kleine of trage zwaai en is niet zeker. Die telt enkel als er op dat moment een bal bij jou is (rond het raakmoment), en nooit als opslag.
   We wachten tot net na het raakmoment (zo lang duurt het ook voor een gewone slag van de gsm hier is): komt er intussen een gewone slag of trekt de gsm hem in, dan telt de twijfel niet */
var ZACHT_VOOR = 300, ZACHT_NA = 250, ZACHT_WACHT = 170;
function zachteBal(pl) {
  if (S.phase !== 'play') return null; var b = MS ? MS.ball : R && R.inc;
  if (!b || b.judged || b.wacht || (MS ? MS.state !== 'rally' || !MS.receiver || MS.receiver.kind !== 'human' || MS.receiver.p !== pl : !pl.host || b.dr && b.dr.type === 'serveown')) return null;
  return b;
}
function zachteSlag(pl, m) {
  var b = zachteBal(pl), nu = performance.now(), tp = swingTvTime(pl, m, nu); if (!b) return;
  if (m.weg) { b.zacht = null; return; }
  if (!(+m.speed > 0 && +m.speed <= 40) || tp < b.tContact - ZACHT_VOOR || tp > b.tContact + ZACHT_NA) return;
  var z = b.zacht = { t: Math.max(tp, b.tContact) };
  setTimeout(function () {
    if (b.zacht !== z || zachteBal(pl) !== b) return; var q = Object.assign({}, m, { type: 'swing', lag: performance.now() - z.t - NET_MS }); delete q.tp; handleData(q, pl);
  }, Math.max(0, b.tContact + ZACHT_WACHT - nu));
}
function onData(m, pl) {
  try { handleData(m, pl || hostPlayer() || { host: true, name: 'Speler', hand: S.hand }); if (m && (m.type === 'swing' || m.type === 'toss')) meeTik(performance.now()); } catch (err) { if (window.console) console.error('SwingLab tv bericht:', err); }
}
function handleData(m, pl) {
  if (!m || typeof m !== 'object') return;
  pl = pl || hostPlayer() || { host: true, name: 'Speler', hand: S.hand };
  if ((m.type === 'hello' || m.type === 'config') && pl) {
    if (typeof m.player === 'string' && m.player.trim()) pl.name = START.kort(m.player);
    if (m.hand === 'left' || m.hand === 'right') pl.hand = m.hand;
    if (m.av && typeof m.av === 'object') pl.av = m.av;
    if (typeof m.first === 'string' && m.first.trim()) pl.first = m.first.trim().slice(0, 20);
    if (MS && S.phase === 'countdown') MS.who.forEach(function (w) { if (w.p === pl) { w.name = pl.name; w.hand = pl.hand; w.av = pl.av; } });   /* versie 253: het spel is al gebouwd als de wachthouding komt */
    if (!pl.host) { lobbyMsg(); if (m.type === 'hello' && (S.phase === 'connected' && S.step === 'ready' || S.wachtOp)) vraagHouding(pl); return; }   // alleen de gastheer kiest de instellingen
    // gekozen baan (bijvoorbeeld Wimbledon of Roland Garros); leeg = verrassing
    var wv = null;   // banen altijd willekeurig
    if (wv !== S.wantVenue) { S.wantVenue = wv; S.venueUsed = true; }
    // de telefoon de lijst van banen van deze sport geven (om te kiezen)
    S.mode = m.mode === 'match' ? 'match' : 'train';
    S.teamMode = m.team === 'tegen' ? 'tegen' : 'samen';
    S.botLevel = BOT_LV[m.bots] ? m.bots : 'normaal';
    S.length = ['kort', 'middel', 'lang'].indexOf(m.length) >= 0 ? m.length : 'kort';
    S.tennisFmt = m.tennis === 'dubbel' ? 'dubbel' : 'enkel';
    S.deuce = ['golden', 'star', 'adv'].indexOf(m.deuce) >= 0 ? m.deuce : 'golden';
    if (m.mode === 'ranked') S.mode = 'ranked';
    S.opp = m.opp && typeof m.opp.name === 'string' ? { name: m.opp.name.slice(0, 30), partner: String(m.opp.partner || 'Partner').slice(0, 30), div: m.opp && m.opp.div != null ? +m.opp.div : null, lvl: clamp(+m.opp.lvl || 0, 0, 1), rank: m.opp.rank | 0 } : null;
  }
  if (m.type === 'hello' || m.type === 'config') {
    var anders = COURTS[m.sport] && S.sport !== m.sport; if (COURTS[m.sport]) S.sport = m.sport;
    document.body.dataset.sport = S.sport;
    if (pl && pl.host) sendTo(pl, { type: 'venues', sport: S.sport, list: (VENUES[S.sport] || []).map(function (v) { return { n: v.venue, c: v.city, i: v.iconic || '' }; }) });
    if (m.hand === 'left' || m.hand === 'right') S.hand = m.hand;
    if (LEVELS[m.level]) S.level = m.level;
    if (typeof m.drill === 'string') S.drill = drillDef(m.drill).id;
    S.player = typeof m.player === 'string' ? m.player.slice(0, 40) : '';
    S.challenge = m.challenge && typeof m.challenge.vs === 'string' ? { vs: m.challenge.vs.slice(0, 40), target: typeof m.challenge.target === 'number' ? m.challenge.target : null } : null;
    /* versie 253: een andere sport na het spel = terug naar de lobby. En het veld is altijd dat van het beeld in de lobby */
    if (S.phase === 'done' && anders) { MS = null; R = null; balls = []; document.body.classList.remove('match'); $('matchBoard').hidden = true; setPhase('connected'); }
    if (S.phase !== 'play' && S.phase !== 'countdown') { if (!env() || S.phase !== 'done' && START.eerste && START.eerste[S.sport] != null) pickVenue(); setCamera(); }
    if (S.phase === 'done') $('doneAgain').textContent = isMatchMode() ? opnieuwTekst() : 'Volgende ronde: ' + curDrill().name.toLowerCase() + '. Zwaai om te starten.';
    if (S.phase === 'pair') { S.demo = false; setPhase('connected'); }
    voorladen();
    lobbyMsg();
    send({ type: 'phase', phase: S.phase });
  } else if (m.type === 'recal') {
    if (S.phase === 'play' || S.phase === 'countdown' || S.phase === 'done') showShot('Opnieuw gekalibreerd');
  } else if (m.type === 'step') {
    if (!pl.host) return;
    if (S.phase === 'pair') setPhase('connected');
    S.step = m.step;
    if (m.step === 'ready' && S.phase !== 'play' && S.phase !== 'countdown') { S.wilStart = false; players.forEach(function (q) { q.ready = false; q.cal = false; q.gevraagd = true; }); broadcast({ type: 'goReady' }); if (S.phase === 'connected') startSpel(); }
  } else if (m.type === 'ready') {
    pl.ready = true; pl.cal = true;   /* ook onthouden als de gastheer nog niet klaar is */
    if (S.startKomt || S.phase === 'countdown') { lobbyMsg(); return; }   /* versie 253: er is al op Start geklikt, wachtAf gaat vanzelf verder */
    if (isMatchMode()) {
      lobbyMsg();
      if (S.phase === 'done' && pl.host) S.wilStart = true;
      magStarten();
      return;
    }
    if (!pl.host) return;
    if (S.phase === 'done') startCountdown(); else if (S.phase === 'connected' || S.phase === 'pair') startSpel();
  } else if (m.type === 'again') {
    if (S.phase === 'done') startCountdown();
  } else if (m.type === 'toss') {
    if (pl && MS && MS.state === 'serveWait' && MS.srvInfo && MS.srvInfo.w.p === pl && MS.heldBall) { if (!MS.heldBall.tossT0) { MS.heldBall.tossT0 = performance.now(); MS.srvInfo.t0 = performance.now(); } }
  } else if (m.type === 'telt') {
    pl.telt = { n: clamp(m.n | 0, 0, 99999), w: clamp(m.w | 0, 0, 99999), net: m.net !== false, vol: !!m.vol, uit: !!m.uit }; toonTelt();
  } else if (m.type === 'clock') {
    if (pl && typeof m.off === 'number' && (+m.rtt || 0) < 600) { pl.clockOff = m.off; pl.rtt = +m.rtt || 0; }
  } else if (m.type === 'zacht') {
    zachteSlag(pl, m);
  } else if (m.type === 'swing') {
    window.__lastSwing = m; // alleen voor tests
    var nowSw = performance.now(); S.swingAt = swingTvTime(pl, m, nowSw); diagSwing(pl, m, nowSw);
    if (!(+m.speed > 0 && +m.speed <= 230)) return; // onmogelijke snelheid: geen slag
    S.lastSpin = typeof m.spin === 'string' ? m.spin : 'vlak';
    if (MS && !(S.phase === 'done' && !isMatchMode())) { onMatchSwing(pl, m); S.swingAt = null; return; }   /* versie 181: na een wedstrijd kan je met een zwaai een training starten */
    if (!pl.host) return;
    onSwing(sideFor(m.dir), +m.speed || 0, clamp(+m.lag || 0, 0, 400), (typeof m.lift === 'number') ? m.lift : null, (typeof m.az === 'number') ? clamp(m.az, -35, 35) : null);
    S.swingAt = null;
  } else if (m.type === 'o') {
    if (Array.isArray(m.y) && Array.isArray(m.z)) {
      pl.rk = { y: m.y, z: m.z, p: Array.isArray(m.p) ? m.p : null, t: performance.now() };
      (pl.rkHist || (pl.rkHist = [])).push({ t: pl.rk.t, y: m.y }); if (pl.rkHist.length > 24) pl.rkHist.shift();
      if (pl.host) S.rk = pl.rk;
    }
  } else if (m.type === 'bye') {
    if (players.indexOf(pl) >= 0) removePlayer(pl); else phoneGone();
  }
}


/* versie 250: rechtsboven staat hoeveel goede slagen al meetellen in het klassement. De gsm meldt het (telt): n = geteld, w = wachten nog, net = internet.
   Zo zie je meteen dat er niets verloren gaat als het internet wegvalt. Wie niet in het klassement staat of geen account heeft, staat er gewoon niet bij. */
function toonTelt() {
  var vak = $('telt'), maak = function (soort, tekst, in_) { var e = document.createElement(soort); e.textContent = tekst; if (in_) in_.appendChild(e); return e; }, getal = function (n) { return n.toLocaleString('nl-BE'); };
  var l = S.phase === 'pair' ? [] : players.filter(function (q) { return q.telt && !q.telt.uit && (q.telt.n || q.telt.w || !q.telt.net); }), weg = l.filter(function (q) { return !q.telt.net; });
  vak.hidden = !l.length; if (!l.length) return;
  vak.textContent = ''; maak('h2', 'Telt mee in het klassement', vak);
  l.forEach(function (q) {
    var rij = maak('div', '', vak); maak('span', players.length > 1 ? q.name : q.telt.n + q.telt.w === 1 ? 'goede slag' : 'goede slagen', rij);
    var b = maak('b', getal(q.telt.n), rij); if (q.telt.w && !q.telt.vol) maak('small', '+' + getal(q.telt.w), b);
  });
  if (weg.length) maak('p', 'Geen internet' + (weg.length < players.length ? ' bij ' + weg.map(function (q) { return q.name; }).join(' en ') : '') + (weg.length < players.length ? '. De' : '. Je') + ' slagen zijn bewaard en tellen later mee.', vak);
  else if (l.some(function (q) { return q.telt.vol && q.telt.w; })) maak('p', 'Maximum voor vandaag bereikt.', vak);
}
function phoneGone() {
  conn = null; MS = null; players.length = 0; S.wilStart = S.wachtOp = S.startKomt = false; S.step = ''; document.body.classList.remove('match'); $('matchBoard').hidden = true; $('pauseTimer').hidden = true;
  if (S.demo) return;
  R = null; balls = [];
  setPhase('pair');
  setStatus('Verbinding met je telefoon verbroken. Tik de code opnieuw in om verder te spelen.', true);
}

/* ---------- Wedstrijd: spelers, bots, rally's en de telling ---------- */
var BOT_LV = { makkelijk: { p: 0.68, v: 10, deep: 0.4 }, normaal: { p: 0.82, v: 12.5, deep: 0.6 }, moeilijk: { p: 0.92, v: 15, deep: 0.8 } };
var MS = null;
/* hoe goed een bot speelt: van een beginner (0) tot de nummer 1 van de wereld (1) */
function botParams(w) {
  var l = w && w.lvl != null ? w.lvl : ({ makkelijk: 0.15, normaal: 0.5, moeilijk: 0.85 })[S.botLevel] || 0.5;
  return { p: 0.62 + 0.33 * l, v: { padel: 50 + 24 * l, tennis: 58 + 40 * l, pickleball: 38 + 18 * l }[S.sport], deep: 0.35 + 0.5 * l };   // v = balsnelheid in km/u bij het raken
}
function startMatch() {
  var C = court(), L = C.L, hw = C.Wd / 2;
  var hum = players.slice(0, 4), dbl = S.sport !== 'tennis' || S.tennisFmt === 'dubbel' || hum.length > 2;
  var nb = 0; function bot() { var q = botRij()[nb++] || botNieuw(BOTR.map(function (z) { return z.n; })); return { kind: 'bot', name: q.n, g: q.g, hand: 'right' }; }
  function hu(q) { return { kind: 'human', p: q, name: q.name, hand: q.hand, av: q.av, _wid: q.host ? trainW && trainW._wid : q.voor && q.voor._wid }; }
  var A, B;
  if (!hum.length) {
    // geen telefoons: bots tegen bots (voor de veldenviewer)
    if (!dbl) { A = [bot()]; B = [bot()]; } else { A = [bot(), bot()]; B = [bot(), bot()]; }
  } else if (S.mode === 'ranked' && S.opp) {
    var o = S.opp, partnerLvl = 0.5;
    if (S.sport === 'tennis') { dbl = false; A = [hu(hum[0])]; B = [Object.assign(bot(), { name: o.name, lvl: o.lvl })]; }
    else { dbl = true; A = [hu(hum[0]), Object.assign(bot(), { lvl: partnerLvl })]; B = [Object.assign(bot(), { name: o.name, lvl: o.lvl }), Object.assign(bot(), { lvl: Math.max(0, o.lvl - 0.05) })]; }
  } else if (!dbl) { A = [hu(hum[0])]; B = [hum[1] ? hu(hum[1]) : bot()]; }
  else if (hum.length <= 1) { A = [hu(hum[0]), bot()]; B = [bot(), bot()]; }
  else if (hum.length === 2) { if (S.teamMode === 'tegen') { A = [hu(hum[0]), bot()]; B = [hu(hum[1]), bot()]; } else { A = [hu(hum[0]), hu(hum[1])]; B = [bot(), bot()]; } }
  else if (hum.length === 3) { A = [hu(hum[0]), hu(hum[1])]; B = [hu(hum[2]), bot()]; }
  else { A = [hu(hum[0]), hu(hum[1])]; B = [hu(hum[2]), hu(hum[3])]; }
  var who = [];
  [A, B].forEach(function (team, ti) {
    team.forEach(function (w, k) {
      w.team = ti; w.idx = k;
      var sx = team.length === 1 ? (ti === 0 ? -0.6 : 0) : (k === 0 ? -1 : 1) * hw * 0.45;
      if (ti === 1) sx = -sx;
      w.zone = 'back'; w.x0 = sx; w.y0 = zoneY(ti, 'back'); w.x = sx; w.y = w.y0; w.tx = sx; w.ty = w.y0; w.spd = 0; w.runPh = 0; w.cT = 0;
      w.st = { swings: 0, hits: 0, perfect: 0, best: 0 };
      if (w.kind === 'human' && w.p) w.av = w.p.av;
      else if (VOOR.bots.length) { var vb = VOOR.bots.shift(); if (vb.av) { w.av = vb.av; w._wid = vb._wid; } }
      who.push(w);
    });
  });
  VOOR.bots = []; players.forEach(function (q) { q.voor = null; }); if (nb) { BOTR = []; botsZeg(); }   /* de volgende wedstrijd tegen andere */
  var len = S.length || 'kort';
  MS = { ranked: S.mode === 'ranked' && !!S.opp, oppDiv: S.opp && S.opp.div != null ? S.opp.div : null, teams: [A, B], who: who, dbl: dbl, hwIn: (S.sport === 'tennis' && !dbl) ? 4.115 : hw,
         pts: [0, 0], games: [0, 0], server: 0, serveIdx: [0, 0], ball: null, receiver: null, state: 'start', after: '', nextAt: 0, winner: null,
         fmt: matchFormat(S.sport, len), sets: [], setsWon: [0, 0], tb: false, superTB: false, tbTarget: 7, tbFirst: 0, tbBase: [0, 0], deuce: S.deuce || 'golden', deuceN: 0,
         pk: { team: 0, startTeam: 0, num: 2, first: true, sideRight: true, right: [1, 1], switched: false }, nr: ++MEE.nr };
  meeNieuw(); players.forEach(function (q) { q.ready = false; }); S.wilStart = false;
  document.body.classList.add('match');
  $('matchBoard').hidden = false;
  startCountdown();
  updateMatchHud(); meeTik(performance.now());
}
/* vlot bewegen zoals een mens. Versie 219: even reageren, afzetten, op snelheid komen, op tijd afremmen. Niemand vertrekt nog in een oogwenk of samen met de anderen, en een andere richting wordt een bocht */
function moveRunner(w, tx, ty, dt, now) {
  /* versie 194: wat nog ontbrak tot de bal op het raakmoment, glijdt in een paar beelden bij in plaats van te springen */
  if (w.gl) { var gk = 1 - Math.exp(-dt * 7), gx = w.gl[0] * gk, gy = w.gl[1] * gk; w.x += gx; w.y += gy; w.gl[0] -= gx; w.gl[1] -= gy; if (!w.tempo) w.y = vanNet(w.y, w.team); if (Math.abs(w.gl[0]) + Math.abs(w.gl[1]) < 0.02) w.gl = null; }
  var A = w.aard || (w.aard = { r: Math.random(), t: 0.92 + Math.random() * 0.16, b: Math.random() < 0.5 ? -1 : 1 }), haast = w.cT && w.cT > now, rust = !!MS && MS.state === 'wait', tl = haast ? (w.cT - now) / 1000 - 0.2 : 9;
  /* een nieuw doel: je lichaam heeft even nodig. Wie de bal krijgt reageert meteen (hij zag het aankomen), de anderen wat later en elk op zijn eigen moment */
  if (w.doelX == null) { w.doelX = tx; w.doelY = ty; }
  if (Math.hypot(tx - w.doelX, ty - w.doelY) > 0.3 && (!w.nx || Math.hypot(tx - w.nx[0], ty - w.nx[1]) > 0.3)) {
    var r = Math.random(); w.nx = [tx, ty]; w.wacht = now + (rust ? 60 + 340 * r : haast ? (tl < 0.7 ? 20 : tl < 1 ? 50 + 60 * r : 100 + 70 * r) : now - (w.swingT || 0) < 400 ? 170 + 120 * r : 120 + 190 * r); w.b = A.b * (0.1 + 0.2 * Math.random());
  }
  var fs = w.team ? -1 : 1, nieuw = false;
  if (!w.nx || now >= w.wacht) { nieuw = !!w.nx || w.hoe == null; w.doelX = tx; w.doelY = ty; w.nx = null; } else if (w.nx) w.nx = [tx, ty];
  var dx = w.doelX - w.x, dy = w.doelY - w.y, d = Math.sqrt(dx * dx + dy * dy), vx = w.vx || 0, vy = w.vy || 0, want, op, af;
  /* versie 240: hoe ga je ernaartoe? 0 = een paar kleine pasjes met de borst naar het net, 1 = omdraaien en echt lopen (naar opzij vanaf twee meter, of als het vlug moet). Eens gekozen, blijft het zo tot het volgende doel */
  if (nieuw || w.haast0 !== haast) { w.haast0 = haast; var naarV = dy * fs; w.hoe = d < (rust ? 0.9 : 1.1) || (naarV < 0.5 * d && d < (rust ? 0.9 : haast ? 1.5 : 2.1) && !(haast && d / Math.max(0.15, tl) > 2.4)) ? 0 : 1; }
  /* versie 269: wie stilstaat en rustig vertrekt, brengt eerst zijn gewicht op een been (bij mensen 0,3 tot 0,5 s). Nooit als er een bal onderweg is */
  if (nieuw && !haast && (rust && MS.nextAt - now > 700 + 620 * d || w.tempo) && d > 0.9 && (w.spd || 0) < 0.25) w.zet = now + 300 + 100 * A.r; else if (!rust && !w.tempo) w.zet = 0;
  var scheef = w.kijk == null || d < 0.3 ? 0 : Math.abs(draaiHoek(Math.atan2(dx * fs, dy * fs) - w.kijk)), recht = w.kijk == null || !w.hoe ? 1 : smooth01((1.5 - scheef) / 1.05);   /* recht = 1: hij kijkt al waar hij heen gaat */
  if (rust) {   /* tussen twee punten: wandelen, een drafje als het ver is, en op tijd klaarstaan. Eerst draaien, dan stappen */
    var nog = (MS.nextAt - now) / 1000; want = d / Math.max(0.5, nog - 0.3); want = !w.hoe ? 0.95 : want < 1.8 && !(w.jog && d > 1.2) ? Math.max(1.3, want) : clamp(want, 2.4, 3.9); w.jog = want > 2.3;   /* wandelen of een drafje, niets ertussen */
    want *= A.t * (0.12 + 0.88 * recht); op = w.jog ? 4 : 2.2; af = w.jog ? 3.4 : 2;
  }
  else if (w.tempo) { w.hoe = w.ver > 0.55 ? 1 : 0; want = Math.min(w.tempo, 0.35 + 1.6 * w.ver) * (0.12 + 0.88 * (w.hoe ? recht : 1)); op = 2; af = 1.8; }   /* versie 240: de trainer wandelt */
  else if (haast) {
    /* versie 269: wie moet sprinten, staat niet stil voor hij slaat maar loopt door de bal heen. w.ren = hoe hard hij moet lopen (0 tot 1), beslist bij het vertrek. Daarna remt hij rustig uit */
    if (nieuw || w.ren0 !== w.cT) { w.ren0 = w.cT; w.ren = smooth01((d / Math.max(0.12, tl) - 2.6) / 2.2); } tl += 0.15 * w.ren;
    var moet = d / Math.max(0.12, tl), max = w.kind === 'bot' ? loopMax(w) + 0.8 : 8.5, langs = d > 0.01 ? (vx * dx + vy * dy) / d : 0, uit = 2.4 * w.ren;
    if (S.sport === 'padel' && uit > 0 && d > 0.05) { var Ck = court(), rx = dx > 0 ? Ck.Wd / 2 - 0.32 - w.doelX : w.doelX + Ck.Wd / 2 - 0.32, ry = dy > 0 ? Ck.L - 0.32 - w.doelY : w.doelY - 0.32; uit = Math.min(uit, Math.sqrt(9 * Math.max(0, Math.min(rx * d / Math.max(0.01, Math.abs(dx)), ry * d / Math.max(0.01, Math.abs(dy)))))); }   /* niet tegen het glas lopen */
    /* hoe hard moet hij lopen om er te zijn als hij rustig remt (7 m/s2, als het moet 10) en met uit m/s door de bal loopt? */
    af = 7; var tx0 = Math.max(0.06, tl + 0.08 * (1 - w.ren)), Tq = tx0 + uit / af, dq = af * af * Tq * Tq - 2 * af * d - uit * uit; if (dq < -0.3 * (2 * af * d + uit * uit)) { af = 10; Tq = tx0 + uit / af; dq = af * af * Tq * Tq - 2 * af * d - uit * uit; if (dq > 0) dq = Math.max(dq, 1e-4); } else dq = Math.max(dq, 1e-4); var vp = dq > 0 ? af * Tq - Math.sqrt(dq) : Math.max(moet * 1.15, d / tx0 * 1.2); moet = Math.min(moet, vp);
    want = Math.min(max, Math.max(vp * 1.06, Math.min(w.hoe ? 4.4 : 2.3, 1 + 1.5 * d))); if (moet < 3.5) want = Math.max(moet, want * (0.35 + 0.65 * recht));
    op = clamp(2.6 * (d - langs * tl) / Math.max(0.03, tl * tl), 6, 34); w.zr = langs > 0.3 ? af * 1.2 : 0;   /* genoeg tijd: gewoon vertrekken; weinig tijd: sprinten */
  } else {
    want = Math.min(w.hoe ? 3.9 : 2.1, 0.8 + 1.2 * d) * A.t; op = 5; af = 4.5;
    /* versie 237: op het moment dat de tegenstander slaat, komt iedereen bijna tot stilstand met de voeten naast elkaar (split step), en pas daarna gaat hij verder. Wie nog ver moet, loopt tot dan wat harder door */
    if (MS && MS.state === 'rally' && MS.receiver && MS.receiver.team !== w.team && MS.ball && !MS.ball.judged) {
      var nogT = (MS.ball.tContact - now) / 1000; if (nogT > 0.45) want = Math.max(want, Math.min(w.hoe ? (S.sport === 'padel' ? 3.7 : 4.6) : 2.4, d / (nogT - 0.2)) * A.t); want *= 0.3 + 0.7 * recht;
      if (nogT > -0.16 && nogT < 0.5) { want = Math.min(want, 0.55 + 7.5 * Math.max(0, nogT - 0.03)); af = 6.5; }
    }
  }
  if (w.zet > now) want = Math.min(want, 0.18);
  want = Math.min(want, Math.sqrt((haast ? uit * uit : 0) + 2 * af * d) * 0.95); if (d < 0.03 && !(haast && uit > 0.5)) want = 0;
  /* zonder haast loop je met een lichte bocht */
  var hk = haast || d < 0.8 ? 0 : (w.b || 0) * smooth01((d - 0.8) / 2), ux = d > 0.01 ? dx / d : 0, uy = d > 0.01 ? dy / d : 0, c = Math.cos(hk), s = Math.sin(hk);
  var ax = (ux * c - uy * s) * want - vx, ay = (ux * s + uy * c) * want - vy, m = Math.hypot(ax, ay), rem = vx * ax + vy * ay < 0, g = Math.min(m * (haast ? 16 : 9), rem ? (haast && w.zr ? w.zr : Math.max(op, af * 1.25)) : op) / (m || 1);
  var k = 1 - Math.exp(-dt * (haast ? 34 : 16)); w.ax = (w.ax || 0) + (ax * g - (w.ax || 0)) * k; w.ay = (w.ay || 0) + (ay * g - (w.ay || 0)) * k;
  w.vx = vx + w.ax * dt; w.vy = vy + w.ay * dt;
  if (!w.tempo) { var nogN = Math.abs(vanNet(w.y, w.team) - w.y) > 1e-6 ? 0 : Math.abs(vanNet(w.y + 9 * fs, w.team) - w.y), hardst = Math.sqrt(18 * nogN); if (w.vy * fs > hardst) { w.vy = hardst * fs; if (w.ay * fs > 0) w.ay = 0; } }   /* versie 258: op tijd afremmen voor het net, ook na een slag met veel vaart */
  w.x += w.vx * dt; w.y += w.vy * dt; if (!w.tempo) w.y = vanNet(w.y, w.team);
  if (S.sport === 'padel' && !w.tempo) {
    // door het glas van de kooi mag niets: binnen blijven, met wat ruimte voor het lichaam
    var C0 = court(), hw0 = C0.Wd / 2 - 0.32, L0 = C0.L;
    if (w.x > hw0) { w.x = hw0; w.vx = Math.min(0, w.vx); } else if (w.x < -hw0) { w.x = -hw0; w.vx = Math.max(0, w.vx); }
    if (w.y < 0.32) { w.y = 0.32; w.vy = Math.max(0, w.vy); } else if (w.y > L0 - 0.32) { w.y = L0 - 0.32; w.vy = Math.min(0, w.vy); }
  }
  var sp = Math.sqrt(w.vx * w.vx + w.vy * w.vy);
  w.spd = sp; w.runPh = (w.runPh || 0) + sp * dt * 3.3;
}
/* waar staat een team: achteraan of aan het net */
function zoneY(team, zone) {
  var C = court(), L = C.L, nY = L / 2;
  var back = { padel: 1.4, tennis: -0.6, pickleball: 0.3 }[S.sport], net = { padel: 3.2, tennis: 2.8, pickleball: 2.4 }[S.sport];
  var y = zone === 'net' ? nY - net : back;
  return team === 0 ? y : L - y;
}
function setZone(team, zone) { MS.teams[team].forEach(function (w) { w.zone = zone; }); }
/* ---------- VERSIE 237: waar hoort iemand te staan? ----------
   Nagemeten bij echte wedstrijden (padel, tennis, pickleball). Niemand heeft een vaste plek: je schuift mee met de bal en met je partner.
   Alles is gerekend vanaf de speler zelf: x = rechts, y = 0 op zijn eigen achterlijn, het net op nY. MS.nu = de bal die nu onderweg is (waar en door wie hij geraakt wordt).
   net = afstand tot het net, achter = plaats achteraan, br en brA = hoe breed een ploeg staat (voor en achter), mee = hoeveel het midden van de ploeg met de bal meeschuift */
var PLEK = {
  padel: { net: 3.2, achter: 1.6, br: 3.35, brA: 3.9, mee: 0.3 },
  tennis: { net: 2.9, achter: -1, br: 4.6, brA: 5, mee: 0.2 },
  pickleball: { net: 2.4, achter: -0.6, br: 2.35, brA: 2.75, mee: 0.32 }
};
function plek(w) {
  var sp = S.sport, P = PLEK[sp], nY = court().L / 2, hw = court().Wd / 2, N = MS.nu, voor = w.zone === 'net', k = (w.team ? -w.x0 : w.x0) >= 0 ? 1 : -1, x, y = voor ? nY - P.net : P.achter;
  if (!N) return [(w.team ? -w.x0 : w.x0), y];
  var c = eigen(w, N.c), bx = clamp(c[0], -hw, hw), wij = N.recv.team === w.team, ver = Math.abs(c[1] - nY), nood = smooth01((N.haast - 0.6) / 0.3);
  if (MS.teams[w.team].length < 2) {
    /* alleen: achteraan schuin tegenover de slager (het midden van alles wat hij kan slaan), aan het net aan de kant van de bal */
    if (voor) return [bx * 0.32, y + 0.4 * nood - (N.overhead ? 1 : 0)];
    return [sp === 'padel' ? bx * 0.12 : -bx * (sp === 'tennis' ? 0.22 : 0.14), y + (sp === 'tennis' ? 0.6 * nood - 0.7 * smooth01((8 - ver) / 4) : 0.2 * nood)];
  }
  /* met twee: het midden van de ploeg schuift mee, alsof er een touw tussen de spelers zit */
  x = bx * P.mee * (voor ? 1 : 0.8) + k * (voor ? P.br : P.brA) / 2;
  var balkant = k * bx > 0.4 ? 1 : k * bx < -0.4 ? -1 : 0;
  if (!wij) {
    if (voor) {   /* de andere ploeg slaat: dichter bij het net als ze in nood zijn, achteruit bij een smash. Wie aan de kant van de bal staat, staat iets verder vooraan */
      y += (sp === 'pickleball' ? 0.1 : 0.45) * nood + balkant * (sp === 'pickleball' ? 0.06 : 0.22);
      if (N.overhead) y -= sp === 'pickleball' ? 0.7 : 1; else if (sp === 'padel' && ver > 7 && N.haast < 0.5) y -= 0.2;   /* tijd genoeg achteraan: daar komt vaak een lob uit */
    } else if (sp === 'pickleball') y = MS.shotNo < 2 ? -0.9 : y; else y += balkant * 0.2;
  } else {
    /* je partner slaat: blijf naast hem. Gaat hij achteruit voor een hoge bal, zet dan een stap mee terug. Staat hij midden in het veld, kom dan mee */
    if (voor) { if (N.overhead && ver > P.net + 1.2) y -= sp === 'pickleball' ? 0.4 : 0.8; }
    else y += (clamp(c[1], y, nY - P.net) - y) * 0.6 + (sp === 'padel' ? 0.5 : 0);
  }
  return [x, y];
}
function goHome(w) { var p = eigen(w, plek(w).concat(0)); w.tx = inCageX(p[0]); w.ty = p[1]; }
/* wedstrijdformaten uit de reglementen van Tennis Vlaanderen, Padel Vlaanderen en de pickleballregels */
function matchFormat(sport, len) {
  len = len || 'kort';
  if (sport === 'pickleball') return { pk: true, to: 11, gamesToWin: ({ kort: 1, middel: 2, lang: 3 })[len] || 1 };
  if (sport === 'tennis') return ({ kort: { setGames: 4, tbAt: 4, setsToWin: 1 }, middel: { setGames: 6, tbAt: 6, setsToWin: 1 }, lang: { setGames: 6, tbAt: 6, setsToWin: 2, superTB: true } })[len];
  return ({ kort: { setGames: 4, tbAt: 4, setsToWin: 1 }, middel: { setGames: 9, tbAt: 8, setsToWin: 1 }, lang: { setGames: 6, tbAt: 6, setsToWin: 2, superTB: true } })[len];
}
/* versie 248: twee lange namen samen worden twee voornamen, zodat ze heel op het scorebord staan */
function teamName(t) {
  var T = MS.teams[t], n = T.map(function (w) { return w.name; }), s = n.join(' & '); if (n.length < 2 || s.length <= 24) return s;
  var v = n.map(function (x, i) { return T[i].kind === 'human' ? x.split(/\s+/)[0] : x; });
  if (v[0] === v[1]) v = n.map(function (x) { var d = x.split(/\s+/); return d[0] + (d[1] ? ' ' + d[1].charAt(0) + '.' : ''); });
  return v.join(' & ');
}
function pointText(t) {
  if (S.sport === 'pickleball' || MS.tb) return String(MS.pts[t]);
  var a = MS.pts[t], o = MS.pts[1 - t];
  if (a >= 3 && o >= 3) { if (a > o) return 'AD'; if (a === o && MS.deuce === 'star' && MS.deuceN >= 2 && S.sport === 'padel') return 'STAR'; return '40'; }
  return ['0', '15', '30', '40'][Math.min(a, 3)];
}
/* pickleball: de stand zoals je hem afroept, eerst het serverende team, dan het ontvangende, dan het servernummer */
function pkCall() { var P = MS.pk, s = P.team; return MS.pts[s] + '-' + MS.pts[1 - s] + (MS.dbl ? '-' + P.num : ''); }
var noteTxt = '';
function note(t) { noteTxt = noteTxt ? noteTxt + '. ' + t : t; }
/* tennis en padel: game, set, tie-break */
function tpPoint(t) {
  if (MS.tb) {
    MS.pts[t]++;
    if (MS.pts[t] >= MS.tbTarget && MS.pts[t] - MS.pts[1 - t] >= 2) return setWon(t);
    return false;
  }
  var a = MS.pts[t], o = MS.pts[1 - t];
  if (a <= 2) { MS.pts[t]++; return false; }
  if (a === 3 && o <= 2) return gameWon(t);
  if (S.sport === 'padel' && MS.deuce === 'golden') return gameWon(t);                      // gouden punt bij 40-40
  if (S.sport === 'padel' && MS.deuce === 'star' && MS.deuceN >= 2 && a === o) return gameWon(t);   // star point na deuce 3
  if (a > o) return gameWon(t);                                                              // had voordeel
  if (o > a) { MS.pts[1 - t]--; MS.deuceN++; if (S.sport === 'padel' && MS.deuce === 'star') note('Deuce ' + (MS.deuceN + 1) + (MS.deuceN >= 2 ? ': star point' : '')); return false; }
  MS.pts[t]++; return false;                                                                 // deuce: voordeel
}
function gameWon(t) {
  MS.games[t]++; MS.pts = [0, 0]; MS.deuceN = 0; MS.srvFault = 0;
  MS.server = 1 - MS.server; MS.serveIdx[MS.server]++;
  var F = MS.fmt, g = MS.games[t], o = MS.games[1 - t];
  if (g >= F.setGames && g - o >= 2) return setWon(t);
  if (MS.games[0] === F.tbAt && MS.games[1] === F.tbAt) { MS.tb = true; MS.tbTarget = 7; MS.tbFirst = MS.server; MS.tbBase = tbVolgorde(); note('Tie-break'); }
  return false;
}
/* versie 115: tie-break in het dubbel. Het team dat begint staat al op zijn volgende serveerder; bij het andere team is de partner van de laatste serveerder aan de beurt */
function tbVolgorde() { var v = MS.serveIdx.slice(); v[1 - MS.server]++; return v; }
function setWon(t) {
  var wasTB = MS.tb, superTB = MS.superTB;
  if (wasTB && superTB) MS.sets.push([MS.pts[0], MS.pts[1], 'stb']);
  else MS.sets.push([MS.games[0] + (wasTB && t === 0 ? 1 : 0), MS.games[1] + (wasTB && t === 1 ? 1 : 0)]);
  MS.setsWon[t]++; MS.games = [0, 0]; MS.pts = [0, 0]; MS.deuceN = 0; MS.srvFault = 0;
  if (wasTB) { MS.server = 1 - MS.tbFirst; MS.serveIdx[MS.server]++; }          // wie de tie-break begon, ontvangt in de volgende set
  MS.tb = false; MS.superTB = false;
  if (MS.setsWon[t] >= MS.fmt.setsToWin) return true;
  if (MS.fmt.superTB && MS.setsWon[0] === MS.fmt.setsToWin - 1 && MS.setsWon[1] === MS.fmt.setsToWin - 1) {
    MS.tb = true; MS.superTB = true; MS.tbTarget = 10; MS.tbFirst = MS.server; MS.tbBase = tbVolgorde(); note('Set voor ' + teamName(t) + '. Super tie-break tot 10');
  } else note('Set voor ' + teamName(t));
  return false;
}
/* pickleball: alleen het serverende team scoort; server 1 en 2; side-out */
function pkDeciding() { var F = MS.fmt; return F.gamesToWin > 1 && MS.setsWon[0] === F.gamesToWin - 1 && MS.setsWon[1] === F.gamesToWin - 1; }
function pkPoint(t) {
  var P = MS.pk, F = MS.fmt;
  if (t === P.team) {
    MS.pts[t]++;
    if (MS.dbl) P.right[t] = 1 - P.right[t];   // de serveerder wisselt van kant na een punt
    P.sideRight = !P.sideRight;
    if (MS.pts[t] >= F.to && MS.pts[t] - MS.pts[1 - t] >= 2) return pkGameWon(t);
    return false;
  }
  if (MS.dbl && P.num === 1 && !P.first) { P.num = 2; P.sideRight = !P.sideRight; note('Tweede server'); }
  else { P.team = 1 - P.team; P.num = 1; P.first = false; P.sideRight = true; note('Side-out'); }
  MS.server = P.team;
  return false;
}
function pkGameWon(t) {
  var P = MS.pk;
  MS.sets.push([MS.pts[0], MS.pts[1]]); MS.setsWon[t]++; MS.pts = [0, 0];
  if (MS.setsWon[t] >= MS.fmt.gamesToWin) return true;
  P.startTeam = 1 - P.startTeam; P.team = P.startTeam; P.num = 2; P.first = true; P.sideRight = true; P.right = [1, 1]; P.switched = false;
  MS.server = P.team;
  note('Game voor ' + teamName(t));
  return false;
}
function updateMatchHud() {
  if (!MS) return;
  if (MS.winner == null) serverNow();   /* versie 115: het bolletje staat meteen bij wie nu moet opslaan */
  var pk = S.sport === 'pickleball', uit = MS.winner != null;   /* versie 181: na het laatste punt geen 0-0 meer */
  var rows = [0, 1].map(function (t) {
    var sets = MS.sets.map(function (s) { return '<span>' + s[t] + '</span>'; }).join('');
    return '<div class="mrow' + (uit ? ' af' : MS.server === t ? ' serving' : '') + '"><i class="srv"></i><div class="nm">' + escTv(teamName(t)) + '</div><div class="sts">' + sets + '</div>' +
      (pk ? '<div class="gm">' + MS.setsWon[t] + '</div>' : uit ? '' : '<div class="gm">' + MS.games[t] + '</div>') + (uit ? '' : '<div class="pt">' + pointText(t) + '</div>') + '</div>';
  }).join('');
  var extra = uit ? '' : pk ? '<div class="mcall">Stand ' + pkCall() + '</div>' : (MS.tb ? '<div class="mcall">' + (MS.superTB ? 'Super tie-break tot 10' : 'Tie-break') + '</div>' : '');
  $('matchBoard').innerHTML = rows + extra;
  refreshScreen();
  var txt = teamName(0) + ' ' + (uit ? scoreLine(0) : pk ? 'stand ' + pkCall() : (scoreLine(0) ? scoreLine(0) + ', ' : '') + MS.games[0] + '-' + MS.games[1] + ' (' + pointText(0) + '-' + pointText(1) + ')') + ' ' + teamName(1);
  broadcast({ type: 'score', text: txt });
}
function serviceSpot() {
  var C = court(), nY = C.L / 2;
  if (S.sport === 'tennis') return 6.4 * 0.65;
  if (S.sport === 'padel') return 6.95 * 0.6;
  return 2.13 + (nY - 2.13) * 0.55;
}
function nearestOf(team, x) {
  /* versie 237: tijdens een punt schuift een ploeg mee met de bal, dus telt waar iemand nu staat en naartoe loopt; bij de opslag zijn vaste kant */
  var nu = !!MS.nu, best = null, bd = 0; MS.teams[team].forEach(function (w) { var d = Math.abs((nu ? (w.x + w.tx) / 2 : w.x0) - x); if (!best || d < bd) { best = w; bd = d; } }); return best;
}
/* bouwt een baan: van de slag, via de stuits, naar het raakpunt van de ontvanger */
function inCageX(v) { var C = court(), lim = C.glass ? C.Wd / 2 - 0.35 : MS.hwIn + 0.6; return clamp(v, -lim, lim); }
function inCageXT(v) { var C = court(), lim = C.glass ? C.Wd / 2 - 0.35 : C.Wd / 2 + 1.5; return clamp(v, -lim, lim); }
function inCageY(v) { var C = court(); return C.glass ? clamp(v, 0.35, C.L - 0.35) : v; }
/* de raakmomenten waaruit jij kiest met je timing: volley (voor de bots), na de bots, en bij padel via het glas */
function shotChoices(b, recv, twoBounce, kind) {
  var toNear = recv.team === 0, list = [], at = function (tt) { return ballPos(b, b.t0 + tt * 1000); }, t1 = b.baan.bounceTimes[0] || 0;
  var last = { kind: b.viaGlass ? 'glass' : (b.volley ? (b.overhead ? 'over' : 'volley') : 'bounce'), t: b.tContact };
  if (!b.volley && !twoBounce && kind !== 'serve' && t1) {
    var yv = zoneY(recv.team, 'net'), w1 = at(t1);
    if (toNear ? w1[1] < yv - 0.3 : w1[1] > yv + 0.3) {
      for (var s = 1; s <= 80; s++) {
        var tt = t1 * s / 80, pp = at(tt);
        if (toNear ? pp[1] <= yv : pp[1] >= yv) { if (pp[2] > 0.35 && pp[2] < 2.7) list.push({ kind: pp[2] > 1.9 ? 'over' : 'volley', t: b.t0 + tt * 1000 }); break; }
      }
    }
  }
  if (b.viaGlass) {
    var g1 = b.baan.wallHits.filter(function (q) { return q.t > t1; })[0], tb = g1 ? t1 + (g1.t - t1) * 0.55 : 0;
    if (tb && at(tb)[2] > 0.35) list.push({ kind: 'bounce', t: b.t0 + tb * 1000 });
  }
  list.push(last);
  return list;
}
/* Hoe snel moet deze speler lopen om op tijd bij punt p te zijn? Een armlengte hoeft hij niet te lopen. */
/* versie 218: een bot heeft ook tijd nodig om te zien waar de bal heen gaat, een beginner wat meer */
function loopSnelheid(w, p, t) { return Math.max(0, dist2([w.x, w.y], p) - 1.1) / Math.max(0.1, t - (w.kind === 'bot' ? 0.34 - 0.13 * botLvl(w) : 0.15)); }
function loopMax(w) { return w.kind === 'human' ? 8.5 : (LOOP0 + LOOP1 * botLvl(w)) * (S.sport === 'padel' ? 0.93 : 1); }   /* versie 269: op een padelveld loop je minder hard (profs halen in een match gemiddeld 15 km/u als top) */
var LOOP0 = 4.3, LOOP1 = 2;   /* versie 218: iets minder snel dan vroeger, zodat een goede bal van jou ook echt een winner kan zijn */
/* Aan het net: het punt op de vlucht waar de speler de bal uit de lucht kan nemen. Te hoog, te laag of te ver = niets. */
function raakInLucht(sim, recv, lob) {
  var nY = court().L / 2, yn = zoneY(recv.team, 'net'), best = null, bc = 1e9, t1 = sim.bounceTimes[0] || 9;
  for (var i = 6; i < sim.pts.length - 1; i++) {
    var t = i * sim.dt, p = sim.pts[i], z = p[2]; if (t >= t1) break;
    var vrijN = S.sport === 'pickleball' ? 1.75 : 0.8; if (recv.team === 0 ? p[1] > nY - vrijN : p[1] < nY + vrijN) continue;   /* versie 194: bij pickleball niet uit de lucht in de keuken */
    var dicht = lob && S.sport === 'padel' && Math.abs(p[1] - nY) < 3.2;   /* versie 218: vlak bij het net springen ze naar de bal, om steil te kunnen smashen */
    if (lob ? (z < 2 || z > (dicht ? 2.72 : 2.5) || sim.pts[i + 1][2] > z) : (z < 0.4 || z > 2.4)) continue;
    if (Math.abs(p[1] - yn) > (lob ? 5.5 : 1.4) || loopSnelheid(recv, p, t) > loopMax(recv)) continue;
    var c = Math.abs(p[1] - yn) + Math.abs(z - (lob ? 2.3 : 1.2)) * 0.8; if (dicht) c = Math.abs(Math.abs(p[1] - nY) - 2.5) * 0.3 + Math.abs(z - 2.68) * 1.5 - 0.6;
    if (recv.kind === 'human' && t < 0.52) c += (0.52 - t) * 12;   /* versie 218: jij krijgt minstens een halve seconde, neem de bal dan iets later */
    if (c < bc) { bc = c; best = t; }
  }
  return best;
}
/* Na de stuit: het beste raakpunt voor de tweede stuit, bij padel ook na het glas */
function raakNaStuit(sim, recv) {
  var C = court(), L = C.L, nY = L / 2, t1 = sim.bounceTimes[0] || 0, t2 = sim.bounceTimes[1] || sim.pts.length * sim.dt, near = recv.team === 0, bc = 1e9, tc = t1 + (t2 - t1) * 0.6, GL = !C.glass || (recv.kind === 'bot' && Math.random() < 0.06) ? 0 : 2.2;   /* bij padel liever niet vlak tegen je eigen glas */
  if (sim.uitT) { t2 = Math.min(t2, sim.uitT); tc = t1 + (t2 - t1) * 0.6; }
  for (var i = Math.ceil((t1 + 0.07) / sim.dt); i < sim.pts.length - 1; i++) {
    var t = i * sim.dt, p = sim.pts[i]; if (t > t2 - 0.03) break;
    var diep = near ? -p[1] : p[1] - L, naarNet = near ? nY - p[1] : p[1] - nY;
    if (naarNet < 0.4 || (C.glass && (diep > -0.25 || Math.abs(p[0]) > C.Wd / 2 - 0.2))) continue;
    var v = loopSnelheid(recv, p, t), c = (t - t1) * 0.8 + Math.max(0, 1.25 + diep) * GL + Math.abs(p[2] - 1) * 1.6 + v * 0.25 + (S.sport === 'padel' ? Math.max(0, v - 3.1) * 1.3 : 0) + Math.max(0, v - loopMax(recv) * 0.92) * 6 + (p[2] < 0.3 ? 2 : 0)
      + Math.max(0, diep - (near ? 1 : 2)) * 3 + Math.max(0, Math.abs(p[0]) - (C.Wd / 2 + 1.5)) * 3 + (t - t1 < 0.2 ? 1 : 0);
    if (c < bc) { bc = c; tc = t; }
  }
  return tc;
}

/* Na de stuit vliegt de bal met zijn eigen snelheid en richting verder, bij padel ook via het glas.
   Uit die baan kiest de speler het beste raakpunt voor de tweede stuit. */
function launchShot(hitter, baan, recv, now, kind) {
  var C = court(), wps, cx, cy, cz, glass, tc, land = baan.land;
  kind = kind || 'drive'; uitSlag(hitter, baan, kind);
  /* versie 119: baan is de echte vlucht van de bal (vlucht/schiet), van de slag tot na de laatste stuit. De ontvanger zoekt waar hij hem kan raken en loopt ernaartoe. */
  var twoBounce = S.sport === 'pickleball' && (MS.shotNo || 0) < 2;   // pickleball: de return en de derde bal moeten eerst stuiten
  var aanNet = !twoBounce && recv.zone === 'net' && kind !== 'serve' && (kind !== 'drop' || (S.sport === 'pickleball' && Math.random() < 0.3)), X = kind === 'serve' ? null : bijzonder(baan, recv, kind, twoBounce);
  var volley = false, overhead = false, uitLucht = aanNet && (kind !== 'lob' || Math.random() < 0.6) ? raakInLucht(baan, recv, kind === 'lob') : null;
  if (X) { tc = X.t; volley = X.lucht; }
  else if (uitLucht) {
    tc = uitLucht; overhead = langs(baan, tc)[2] > 1.9; volley = !overhead;
    if (volley && recv.kind === 'human') showShot(recv.name + ': volley! Tik hem terug of houd je racket ervoor');
  } else {
    if (aanNet && kind !== 'drop') setZone(recv.team, 'back');   // de bal gaat over de speler aan het net heen
    tc = raakNaStuit(baan, recv);
  }
  wps = baanPunten(baan, tc); glass = wps.some(function (q) { return q.kind === 'wall' && q.t > (baan.bounceTimes[0] || 0); });
  var eind = wps[wps.length - 1].p; cx = eind[0]; cy = eind[1]; cz = eind[2];
  if (window.__shotLog) window.__shotLog.push({ overhead: overhead, kind: kind, volley: volley, glass: glass, recvZone: recv.zone, recvTeam: recv.team, hitter: hitter.name });  // alleen voor tests
  MS.nu = { c: [cx, cy, cz], recv: recv, haast: loopSnelheid(recv, [cx, cy], tc) / loopMax(recv), overhead: overhead };
  MS.who.forEach(function (o) { if (o !== recv) goHome(o); });
  var Tf = tc, b = { kind: 'in', baan: baan, match: true, dr: { type: overhead ? 'overhead' : (volley ? 'volley' : 'ground'), P: cy }, side: 1, anySide: false, t0: now, Tf: Tf, wps: wps, evIdx: 1,
    moetStuiten: twoBounce || kind === 'serve', c: [cx, cy, cz], tContact: now + Tf * 1000, judged: false, wrong: false, cand: null, hitter: hitter, recv: recv, shot: kind, volley: volley || overhead, overhead: overhead, viaGlass: glass };
  /* te snel of te ver: een bot haalt hem dan niet meer */
  b.haast = loopSnelheid(recv, [cx, cy], Tf) / loopMax(recv); b.bijz = X;
  b.nietTeHalen = recv.kind === 'bot' && !X && (b.haast > 1 || cz > 2.75 || Math.random() < (b.haast - 0.7) * 0.9);   /* een ver geplaatste bal is soms gewoon te goed */
  /* versie 261: een harde smash van een speler die uit de kooi springt of terug over het net komt, haalt de computer meestal niet meer. Hoe harder en hoe beter de computer, hoe meer het scheelt */
  if (recv.kind === 'bot' && !b.nietTeHalen && hitter && hitter.kind === 'human' && hitter.sk === 'over' && !/^(band|vib)$/.test(hitter.slag || '') && kind !== 'serve') {
    var sWeg = smashWeg(baan), sHard = clamp(((baan.v || 0) * 3.6 - (S.sport === 'pickleball' ? 45 : 85)) / (S.sport === 'pickleball' ? 40 : 75), 0, 1);
    if (Math.random() < (sWeg === 'uit' ? 0.95 : sWeg === 'glas' ? 0.85 : sWeg === 'terug' ? 0.2 + 0.6 * sHard : 0.45 * sHard) - 0.2 * botLvl(recv)) b.nietTeHalen = true;
  }
  if (overhead && recv.kind === 'human') showShot(recv.name + ': hoge bal, smash!');
  if (hitter && kind !== 'serve' && hitter.sk === 'over' && !/^(band|vib)$/.test(hitter.slag || '')) { shake(0.5); mee('schok', 0.5); }
  // aan welke kant van de ontvanger komt de bal: forehand of backhand?
  var rel = (cx - recv.x) * (recv.team === 0 ? 1 : -1), right = rel >= 0;
  b.expDir = (recv.hand === 'left') ? (right ? 'bh' : 'fh') : (right ? 'fh' : 'bh');
  // naast de bal gaan staan, op een armlengte: de bal komt dan aan je forehand- of backhandkant langs (versie 194: waar het blad van het racket echt komt)
  var face = recv.team === 0 ? 1 : -1, relx = (cx - recv.x) * face, sideR = relx >= 0 ? 1 : -1;
  if (Math.abs(relx) < 0.35) sideR = recv.hand === 'left' ? -1 : 1;     // recht op het lijf: forehand
  if (X) sideR = X.kant;
  var welke = function (s) { return cz > 1.8 ? 'over' : (s > 0) === (recv.hand !== 'left') ? 'fh' : 'bh'; }, plaats = function (s) { return cx - s * face * Math.abs(slagPlek(welke(s))[0]); };
  if (!X && Math.abs(inCageXT(plaats(sideR)) - plaats(sideR)) > 0.25) sideR = -sideR;   /* geen plaats tussen de bal en het glas: dan aan de andere kant gaan staan */
  /* versie 218: is de bal bijna tegen je eigen achterglas, dan kan je hem alleen nog tegen dat glas slaan (altijd met de forehand) */
  if (C.glass && !volley && cz < 1.25 && (recv.team === 0 ? cy : C.L - cy) < 0.95) { var fhS = recv.hand === 'left' ? -1 : 1, ex = cx - fhS * face * slagPlek('eig')[0]; var ey = cy - face * slagPlek('eig')[1]; if (Math.abs(inCageXT(ex) - ex) < 0.2 && Math.abs(inCageY(ey) - ey) < 0.2 && loopSnelheid(recv, [ex, ey], Tf) < loopMax(recv) * 0.8 && Math.random() < 0.8) { b.eig = true; sideR = fhS; } }
  b.side = sideR * face;
  recv.sk = welke(sideR);
  /* versie 218: de computer beslist nu al wat hij gaat slaan, zodat zijn uithaal daarbij hoort. Bij jou is het een gok tot je zwaait */
  if (recv.kind === 'bot') b.plan = botPlan(recv, b);
  recv.slag = b.plan ? b.plan.slag : b.eig ? 'eig' : slagGok(recv, b);
  if (/^(band|vib)$/.test(recv.slag) && Math.abs(inCageXT(cx - sideR * face * Math.abs(slagPlek(recv.slag)[0])) - (cx - sideR * face * Math.abs(slagPlek(recv.slag)[0]))) > 0.2) recv.slag = 'over';   /* geen plaats om ernaast te staan */
  var SP = slagPlek(recv.slag), SV = slagVanW(recv).v;
  recv.voor = clamp(Tf * 1000 - 130, Math.min(150, SV), SV);   /* weinig tijd: een kortere uithaal */
  recv.tx = inCageXT(cx - sideR * face * (recv.slag === 'eig' ? SP[0] : Math.abs(SP[0])));   /* versie 221: wie zich omdraait, heeft de bal aan de andere kant */ recv.ty = inCageY(cy - face * SP[1]); recv.cT = b.tContact; recv.raak = [cx, cy, cz];
  if (b.nietTeHalen) { var kd = dist2([recv.x, recv.y], [recv.tx, recv.ty]); if (kd > 1.2) { recv.tx -= (recv.tx - recv.x) / kd * 0.7; recv.ty -= (recv.ty - recv.y) / kd * 0.7; } }   /* hij komt er net niet bij */
  b.expDir = recv.sk === 'bh' ? 'bh' : 'fh';
  if (recv.kind === 'human') {
    b.cands = shotChoices(b, recv, twoBounce, kind); b.rem = true;
    if (!MS.blokHint) { MS.blokHint = true; showShot(recv.name + ': zwaai, of houd je racket stil voor je'); }
    else if (b.cands.length > 1 && !MS.choiceHint) { MS.choiceHint = true; showShot(recv.name + ': jij kiest: volley, na de bots' + (glass ? ' of via het glas' : '') + '. Je timing beslist'); }
  }
  balls.push(b);
  MS.ball = b; MS.receiver = recv; MS.state = 'rally';
  if (R) R.inc = recv.kind === 'human' && !(recv.p && recv.p.scherm) ? b : null;   /* versie 255: wie een eigen scherm heeft, ziet de cirkel daar */
}
function serverNow() {
  var st, srv, right;
  if (S.sport === 'pickleball') {
    var P = MS.pk; st = P.team;
    if (MS.dbl) { right = P.sideRight; srv = MS.teams[st][right ? P.right[st] : 1 - P.right[st]]; }
    else { srv = MS.teams[st][0]; right = MS.pts[st] % 2 === 0; }
  } else if (MS.tb) {
    // tie-break: eerst 1 punt, daarna telkens 2 punten per serveerder, beginnend van rechts
    var k = MS.pts[0] + MS.pts[1], first = MS.tbFirst;
    st = (Math.floor((k + 1) / 2) % 2 === 0) ? first : 1 - first;
    var turn = st === first ? Math.floor((k + 1) / 4) : Math.floor((k - 1) / 4);
    srv = MS.teams[st][MS.dbl ? (MS.tbBase[st] + turn) % MS.teams[st].length : 0]; right = k % 2 === 0;
  } else { st = MS.server; srv = MS.teams[st][MS.dbl ? MS.serveIdx[st] % MS.teams[st].length : 0]; right = (MS.pts[0] + MS.pts[1]) % 2 === 0; }
  MS.server = st;
  return { st: st, srv: srv, right: right };
}
function botLvl(w) { return w && w.lvl != null ? w.lvl : ({ makkelijk: 0.15, normaal: 0.5, moeilijk: 0.85 })[S.botLevel] || 0.5; }
/* versie 194: waar het midden van het blad is op het raakmoment, gezien vanaf de speler: [opzij, vooruit] in meter */
function slagPlek(k) { var T = SLAG[S.sport + '_' + k] || SLAG[k] || SLAG.fh, A = T.k[T.c], n = v3norm([A[3], A[4], A[5]]), d = BLAD[S.sport] || 0.3; return [(A[0] + n[0] * d) * 0.94, (A[1] + n[1] * d) * 0.94]; }   /* versie 218: afgelezen uit de houding van die slag */
var BLAD = { padel: 0.3, tennis: 0.52, pickleball: 0.25 };   /* van de hand tot het midden van het blad */
/* versie 194: iedereen naar zijn plek voor de volgende opslag. Dat gebeurt lopend, tijdens de pauze na een punt; vroeger sprongen de spelers er in een beeld naartoe */
function opstelling() {
  var C = court(), L = C.L, hw = C.Wd / 2, sn = serverNow(), st = sn.st, srv = sn.srv;
  setZone(0, 'back'); setZone(1, 'back'); MS.opg = true; MS.nu = null;
  if (S.sport === 'pickleball' && MS.dbl) {
    // wie rechts staat volgens de pickleballrotatie
    [0, 1].forEach(function (ti) { MS.teams[ti].forEach(function (w, k) { var isRight = k === MS.pk.right[ti]; w.x0 = (ti === 0 ? 1 : -1) * (isRight ? 1 : -1) * hw * 0.45; }); });
  }
  /* versie 237: zoals bij echte wedstrijden serveer je dicht bij het midden (tennis dubbel breder) */
  var sx = (st === 0 ? 1 : -1) * (sn.right ? 1 : -1) * (S.sport === 'padel' ? 0.7 : S.sport === 'tennis' ? (MS.dbl ? 2.2 : 1.2) : 0.7);
  /* versie 181: bij dubbel staat de partner aan de andere kant dan wie opslaat; de ontvangers houden hun eigen kant */
  if (S.sport !== 'pickleball' && MS.dbl) MS.who.forEach(function (w) {
    if (w.huis == null) w.huis = w.x0;
    w.x0 = w.team !== st || MS.teams[st].length < 2 ? w.huis : (w === srv ? 1 : -1) * Math.sign(sx) * hw * 0.45;
  });
  MS.receiver = null;
  var recv = nearestOf(1 - st, -sx);
  /* bij dubbel staat er al iemand aan het net: de partner van wie opslaat, bij pickleball die van de ontvanger (de bal moet daar twee keer stuiten) */
  if (MS.dbl) MS.teams[S.sport === 'pickleball' ? 1 - st : st].forEach(function (w) { if (w !== srv && w !== recv) w.zone = 'net'; });
  MS.who.forEach(function (w) { goHome(w); w.cT = 0; w.raak = null; w.voor = 0; w.slag = ''; });
  // padel: de serveerder staat achter de servicelijn (niet achter het glas); tennis en pickleball achter de baseline
  var baseY = S.sport === 'padel' ? 1.9 : S.sport === 'tennis' ? -0.3 : -0.45;
  if (MS.dbl) MS.who.forEach(function (w) {   /* versie 237: de wachtplekken bij de opslag */
    if (w === srv) return; var e = eigen(w, [w.tx, w.ty, 0]), nY = L / 2;
    if (S.sport === 'padel') { if (w.team === st) e = [e[0] * 0.8, nY - 3.9]; else if (w !== recv) e[1] = 2.4; }   /* de partner van de serveerder wacht iets verder van het net en stapt in */
    else if (S.sport === 'pickleball') { if (w.team === st) e = [e[0] * 1.45, -1]; else if (w === recv) e[1] = -1; else e = [e[0] * 0.85, nY - 2.8]; }
    e = eigen(w, e.concat(0)); w.tx = e[0]; w.ty = e[1];
  });
  srv.tx = sx; srv.ty = st === 0 ? baseY : L - baseY;
  if (!MS.dbl) { recv.tx = -sx * (S.sport === 'tennis' ? 2.5 : 1.7); recv.ty = eigen(recv, [0, S.sport === 'tennis' ? -1.4 : S.sport === 'padel' ? 1.6 : -0.9, 0])[1]; }   /* in het enkel wacht de ontvanger schuin tegenover de opslag */
  return { sn: sn, sx: sx, recv: recv };
}
function opZijnPlek() { return MS.who.every(function (w) { return dist2([w.x, w.y], [w.tx, w.ty]) < 0.35; }); }   /* versie 269: wie na het wachten nog een halve meter moet, wandelt gewoon verder in plaats van te verspringen (enkel de serveerder moet er echt staan) */
function serve(now) {
  var o = opstelling(), sn = o.sn, sx = o.sx, recv = o.recv, st = sn.st, srv = sn.srv, C = court(), L = C.L, nY = L / 2, f = st === 0 ? 1 : -1, hs = srv.hand === 'left' ? -1 : 1;
  MS.shotNo = 0; MS.pauseFrom = 0; MS.opg = false;
  MS.who.forEach(function (w) { if (dist2([w.x, w.y], [w.tx, w.ty]) > (w === srv ? 0.35 : 2.5)) { w.x = w.tx; w.y = w.ty; } });
  srv.gl = [srv.tx - srv.x, srv.ty - srv.y]; srv.vx = srv.vy = srv.ax = srv.ay = 0;   /* versie 219: het laatste stapje glijdt bij, hij springt niet */
  var hx = sx + f * 0.06 * hs, hy = srv.ty + f * 0.4;   /* in de vrije hand, voor het lichaam */
  var from = [hx, hy, S.sport === 'tennis' ? 2.55 : 0.86];
  MS.heldBall = { kind: 'out', held: true, sim: { pts: [[hx, hy, S.sport === 'tennis' ? 1.25 : 0.95]], dt: 1, bounceTimes: [], wallHits: [], outcome: 'in', tEvent: 99, apex: 1 }, tr: now, bounceIdx: 0, dr: { type: 'ground' } };
  balls.push(MS.heldBall); if (R) R.inc = null;
  MS.srvInfo = { w: srv, from: from, recv: recv, t0: now }; srv.cT = 0; srv.sk = S.sport === 'tennis' ? 'over' : 'fh'; srv.slag = OPSLAG[S.sport]; srv.voor = 0; srv.raak = null;
  if (srv.kind === 'human' && srv.p) {
    // jouw opslag: de tv wacht tot je zwaait
    MS.state = 'serveWait';
    showShot(srv.name + (MS.srvFault ? ': tweede opslag' : ': jouw opslag') + '. Zwaai wanneer je klaar bent');
    sendTo(srv.p, { type: 'serveTurn', second: !!MS.srvFault });
    return;
  }
  /* versie 194: ook de computer houdt de bal eerst vast, gooit hem op of laat hem stuiten, haalt uit en slaat dan */
  var sp = slagPlek(srv.slag), hb = MS.heldBall; MS.state = 'botServe'; MS.srvInfo.op = now + 450; MS.srvInfo.raak = MS.srvInfo.op + TOSS[S.sport].ideal;
  hb.naar = [srv.x + sp[0] * hs * f, srv.y + sp[1] * f]; srv.cT = MS.srvInfo.raak; srv.raak = [hb.naar[0], hb.naar[1], from[2]];
  showShot(srv.name + (MS.srvFault ? ': tweede opslag' : ' serveert'));
}
var OPSLAG = { padel: 'spa', tennis: 'ste', pickleball: 'spi' };
/* de computer raakt zijn opslag */
function botServe(info, now) {
  var C = court(), L = C.L, nY = L / 2, srv = info.w, st = srv.team, f = st === 0 ? 1 : -1, recv = info.recv, sx = srv.x, from = tossPos(MS.heldBall, info.raak);
  balls = balls.filter(function (b) { return b !== MS.heldBall; }); MS.heldBall = null;
  srv.swingT = now; playHit(0.8);
  /* niet elke opslag naar dezelfde plek en even hard */
  var breed = Math.min(MS.hwIn, C.Wd / 2), lx = -Math.sign(sx) * breed * (0.22 + Math.random() * 0.4), ly = nY + f * serviceSpot() * (0.92 + Math.random() * 0.22), hard = 0.94 + Math.random() * 0.12;
  // ook bots slaan soms een fout of een let
  var l = botLvl(srv), pk = S.sport === 'pickleball';
  var pFault = pk ? 0.004 + 0.025 * (1 - l) : (MS.srvFault ? (S.sport === 'tennis' ? 0.03 + 0.08 * (1 - l) : 0.02 + 0.05 * (1 - l)) : (S.sport === 'tennis' ? 0.12 + 0.25 * (1 - l) : 0.06 + 0.12 * (1 - l)));
  if (Math.random() < pFault) {
    var mir = st === 1, ph = mir ? [-from[0], L - from[1], from[2]] : from.slice(), intoNet = Math.random() < 0.5;
    /* versie 194: even hard als een gewone opslag, en de fout is zeker een fout */
    var fv = (S.sport === 'tennis' ? 86 + 42 * l : S.sport === 'padel' ? 58 + 12 * l : 52 + 10 * l) / 3.6, faz = Math.atan2((mir ? -lx : lx) - ph[0], (mir ? L - ly : ly) - ph[1]) * 180 / Math.PI, fel = intoNet ? 2 : 12, vak = serviceBoxFor(mir ? -sx : sx), fs;
    if (S.sport === 'padel') vak = { x0: vak.x0 - 0.4, x1: vak.x1 + 0.4, y0: vak.y0, y1: vak.y1 + 0.6 };   /* versie 274: ook een foute opslag is duidelijk fout */
    for (var fk = 0; fk < 20; fk++) { fs = schiet(ph, fv, fel, faz, 0); if (intoNet ? fs.outcome === 'net' : fs.outcome === 'out' || fs.outcome === 'in' && !inBox(fs.land, vak)) break; fel += intoNet ? -2 : 2; }
    showOutBall(fs, mir, now); MS.state = 'busy';
    if (!pk && !MS.srvFault) { MS.srvFault = 1; showShot(srv.name + ': fout, tweede opslag'); later(function () { MS.state = 'wait'; MS.after = 'serve'; MS.nextAt = performance.now() + 900; }, 900); }
    else { MS.srvFault = 0; later(function () { pointTo(1 - st, srv.name + (pk ? ': opslag fout' : ': dubbele fout')); }, 1000); }
    return;
  }
  var kmh = (S.sport === 'tennis' ? 80 + 42 * l : S.sport === 'padel' ? 52 + 12 * l : 46 + 10 * l) * (MS.srvFault ? 0.88 : 1), opt = { rpm: 100, vrij: 0.12 }, vk = serviceBoxFor(st === 1 ? -sx : sx), hsS = srv.hand === 'left' ? -1 : 1, ro = Math.random();
  /* versie 218: tennis eerst vlak of met slice, de tweede opslag met topspin (kick) of slice; padel met slice naar het zijglas of door het midden */
  if (S.sport === 'tennis') { if (MS.srvFault) { opt = ro < 0.65 ? { rpm: 2400, zij: 500 * hsS, vrij: 0.45 } : { rpm: 900, zij: 1700 * hsS, vrij: 0.3 }; kmh *= 0.94; } else opt = ro < 0.6 ? { rpm: 700, vrij: 0.12 } : { rpm: 900, zij: 1700 * hsS, vrij: 0.15 }; }
  else if (S.sport === 'padel') { opt = { rpm: -450, zij: 500 * hsS, vrij: 0.14 }; lx = -Math.sign(sx) * breed * (ro < 0.45 ? 0.6 + 0.16 * Math.random() : ro < 0.75 ? 0.08 + 0.12 * Math.random() : 0.25 + 0.3 * Math.random()); }
  var goed = function (s) {   /* in het vak, en bij padel na de stuit niet tegen het gaas */
    var g = st === 1 ? [-s.land[0], L - s.land[1]] : s.land, b1 = s.bounceTimes[0] || 0, b2 = s.bounceTimes[1] || 99;
    return s.outcome === 'in' && inBox(g, vk) && !(S.sport === 'padel' && s.wallHits.some(function (w) { return w.glass === false && w.t > b1 && w.t < b2; }));
  };
  var bal = botSlag(from, st === 1, lx, ly, kmh * hard, opt); if (!bal.land || !goed(bal)) bal = botSlag(from, st === 1, -Math.sign(sx) * breed * 0.36, nY + f * serviceSpot(), kmh, { rpm: S.sport === 'tennis' ? 1200 : 100, vrij: 0.15 });
  if (!pk && Math.random() < 0.025) {
    // let: de bal raakt het net en valt in het vak, de opslag wordt overgedaan
    showShot('Let: ' + srv.name + ' serveert opnieuw'); showOutBall(bal, false, now); var ref = MS; setTimeout(function () { if (MS === ref) netPulse(-lx * 0.3, f, 0.12, 0.9); }, Math.abs(nY - from[1]) / (kmh / 3.6) * 1000);
    MS.state = 'wait'; MS.after = 'serve'; MS.nextAt = now + 1700; return;
  }
  launchShot(srv, bal, recv, now, 'serve');
  if (S.sport === 'padel') { setZone(st, 'net'); MS.teams[st].forEach(goHome); }       // bij padel loopt de serveerder naar het net
}
/* een punt dat pas na een vertraging valt, telt alleen als het nog dezelfde wedstrijd is */
function later(fn, ms) { var ref = MS; setTimeout(function () { if (MS && MS === ref) fn(); }, ms); }
/* een opslag gaat met een rustige zwaai al vlot over het net; harder slaan geeft een snellere opslag */
function serveDepth() { return S.sport === 'tennis' ? 0.82 : S.sport === 'padel' ? 0.7 : 0.6; }   // snelle opslagen dieper richten: meer ruimte boven het net
function serveSpeed(kmh) {
  // gecontroleerd: een normale zwaai landt netjes in het servicevak
  var sp = S.sport;
  if (sp === 'tennis') return clamp(80 + kmh * 0.55, 90, 165);
  if (sp === 'padel') return clamp(40 + kmh * 0.25, 45, 70);
  return clamp(42 + kmh * 0.2, 48, 65);
}
function humanServe(info, m, q) {
  q = q == null ? 0.8 : q;
  var w = info.w, C = court(), L = C.L, mir = w.team === 1, now = performance.now();
  balls = balls.filter(function (b) { return b !== MS.heldBall; }); MS.heldBall = null;
  var speed = serveSpeed(+m.speed || 0), lift = (typeof m.lift === 'number' ? m.lift : 0) * 0.5, faz = typeof m.az === 'number' ? clamp(m.az, -35, 35) : 0;
  var ph = mir ? [-info.from[0], L - info.from[1], 0] : [info.from[0], info.from[1], 0];
  ph[2] = S.sport === 'tennis' ? 2.6 : (S.sport === 'padel' ? 0.75 : 0.7); w.sk = S.sport === 'tennis' ? 'over' : 'fh'; w.slag = OPSLAG[S.sport];
  var osp = m.spin || 'vlak', hsM = w.hand === 'left' ? -1 : 1, oEf = S.sport === 'tennis' ? (osp === 'topspin' ? { rpm: 2300, vrij: 0.4 } : osp === 'slice' ? { rpm: 900, zij: 1700 * hsM, vrij: 0.2 } : { rpm: 900, vrij: 0.12 }) : { rpm: osp === 'slice' ? -450 : 100, vrij: 0.12 };
  var box = serviceBoxFor(ph[0]), tx = (box.x0 + box.x1) / 2, ty = box.y0 + (box.y1 - box.y0) * serveDepth();
  // richthulp: goede timing = recht in het vak; slechte timing = meer afwijking en soms een fout
  var az = Math.atan2(tx - ph[0], ty - ph[1]) * 180 / Math.PI + faz * 0.15 * (1 - q) + (Math.random() - 0.5) * 6 * (1 - q);
  if (oEf.rpm > 2000) speed *= 0.88;
  var sm = mikZij(ph, az, ty, speed, oEf), el = sm.el + clamp(lift, -30, 30) * 0.06 * (1 - q) + (Math.random() - 0.5) * 2.4 * (1 - q);
  if (q < 0.3 && Math.random() < 0.6) el += Math.random() < 0.5 ? -3.5 : 3.5;
  var sim = schiet(ph, sm.v, el, sm.az, sm.rpm, oEf.zij), ok = sim.outcome === 'in' && inBox(sim.land, box);
  // let (tennis, padel): de bal raakte het net en viel in het vak: opslag overdoen. Bij pickleball speel je door.
  if (ok && S.sport !== 'pickleball' && sim.netClear != null && sim.netClear < 0.033) {
    w.swingT = now; w.cT = now; playHit(speed / 60); netPulse(ph[0] * 0.5, mir ? -1 : 1, 0.14, 0.9);
    showOutBall(sim, mir, now); showVerdict('Let', 'good'); showShot(w.name + ': let, de bal raakte het net. Opnieuw');
    sendTo(w.p, { type: 'result', verdict: 'Let', hit: false, swung: false });
    MS.state = 'wait'; MS.after = 'serve'; MS.nextAt = now + 1600; return;
  }
  // padel: na de stuit in het vak mag de bal het gaas niet raken voor de tweede stuit
  if (ok && S.sport === 'padel') {
    var b1 = sim.bounceTimes[0] || 0, b2 = sim.bounceTimes.length > 1 ? sim.bounceTimes[1] : 99;
    if ((sim.wallHits || []).some(function (wh) { return wh.glass === false && wh.t > b1 && wh.t < b2; })) { ok = false; sim.meshFault = true; }
  }
  w.swingT = now; w.cT = now; playHit(speed / 60);
  MS.state = 'busy'; w.st.swings++;
  if (ok) {
    MS.srvFault = 0; w.st.hits++;
    showVerdict(w.name + ': opslag in', 'good');
    sendTo(w.p, { type: 'result', verdict: 'Opslag in', hit: true, swung: true, speed: Math.round(speed) });
    launchShot(w, mir ? spiegel(sim) : sim, info.recv, now, 'serve');
    if (S.sport === 'padel') { setZone(w.team, 'net'); MS.teams[w.team].forEach(goHome); }
  } else {
    showOutBall(sim, mir, now);
    var second = S.sport !== 'pickleball' && !MS.srvFault;
    sendTo(w.p, { type: 'result', verdict: second ? 'Fout' : (S.sport === 'pickleball' ? 'Fout' : 'Dubbele fout'), hit: false, swung: true, speed: Math.round(speed) });
    if (second) { MS.srvFault = 1; showVerdict('Fout', 'bad'); showShot(w.name + (sim.meshFault ? ': fout, de bal raakte het gaas' : ': fout') + '. Tweede opslag'); MS.state = 'wait'; MS.after = 'serve'; MS.nextAt = now + 1800; }
    else { MS.srvFault = 0; showVerdict(S.sport === 'pickleball' ? 'Fout' : 'Dubbele fout', 'bad'); later(function () { pointTo(1 - w.team, w.name + (S.sport === 'pickleball' ? ': opslag fout' : ': dubbele fout')); }, 900); }
  }
}
function pauseTimer(now) {
  var el = $('pauseTimer'); if (!el) return;
  var on = MS && S.phase === 'play' && MS.state === 'wait' && MS.after === 'serve' && MS.pauseFrom && now < MS.nextAt;
  el.hidden = !on; if (!on) return;
  var left = Math.max(0, MS.nextAt - now), tot = Math.max(1, MS.nextAt - MS.pauseFrom);
  el.querySelector('b').textContent = Math.ceil(left / 1000);
  el.style.setProperty('--p', (1 - left / tot).toFixed(3));
}
/* versie 116: de bal is niet geraakt. Bij tennis gaat hij vanzelf opnieuw omhoog; bij padel en pickleball krijg je hem terug in je hand */
function opnieuwOpgooien(hb, now) {
  hb.tossT0 = 0; hb.vlug = null; hb.terug = now;
  if (S.sport === 'tennis') { hb.tossAt = now + 1200; return; }
  var w = MS.srvInfo && MS.srvInfo.w; if (w && w.p) sendTo(w.p, { type: 'serveTurn', second: !!MS.srvFault, again: true });
}
function matchTick(now) {
  pauseTimer(now);
  if (!MS || S.phase !== 'play') return;
  if (MS.state === 'serveWait' && MS.heldBall && MS.srvInfo && MS.srvInfo.w.kind === 'human') {
    var hb0 = MS.heldBall;
    var zelf = S.sport !== 'tennis';   /* versie 116: bij padel en pickleball beslis jij wanneer de bal stuit */
    if (!zelf && !hb0.tossT0 && !hb0.tossAt) hb0.tossAt = now + 1500;
    MS.srvInfo.w.cT = hb0.sla ? hb0.sla.t : hb0.tossT0 ? hb0.tossT0 + TOSS[S.sport].ideal : 0;   /* versie 218: je speler gaat mee met de opgooi */
    if (!hb0.tossT0 && hb0.tossAt && now >= hb0.tossAt) { hb0.tossT0 = now; hb0.tossAt = 0; MS.srvInfo.t0 = now; if (MS.srvInfo.w.p) sendTo(MS.srvInfo.w.p, { type: 'tossNow' }); }
    if (hb0.sla) { if (now >= hb0.sla.t) humanServe(MS.srvInfo, hb0.sla.m, 0.85); }
    else if (hb0.tossT0 && now - hb0.tossT0 > TOSS[S.sport].dur) opnieuwOpgooien(hb0, now);   // niet geraakt: geen fout, gewoon opnieuw opgooien
  }
  if (MS.state === 'serveWait' && MS.srvInfo && now - (MS.srvInfo.begin || (MS.srvInfo.begin = now)) > (S.sport === 'tennis' ? 15000 : 30000)) humanServe(MS.srvInfo, { speed: 50, lift: 0, az: 0 });   // te lang gewacht: dan serveert de tv voor je
  if (MS.state === 'botServe' && MS.srvInfo && MS.heldBall) {
    if (!MS.heldBall.tossT0 && now >= MS.srvInfo.op) MS.heldBall.tossT0 = MS.srvInfo.op;
    if (now >= MS.srvInfo.raak) botServe(MS.srvInfo, now);
  }
  var slaatOp = (MS.state === 'serveWait' || MS.state === 'botServe') && MS.srvInfo ? MS.srvInfo.w : null;
  var dt = MS.lastT ? clamp((now - MS.lastT) / 1000, 0.001, 0.05) : 0.016; MS.lastT = now;
  MS.teams.forEach(function (team) {
    if (team.length < 2) return;
    var a = team[0], b = team[1], r = MS.receiver, mover = r === a ? b : (r === b ? a : null);
    if (Math.abs(a.tx - b.tx) < 1.5 && Math.abs((a.ty || a.y0) - (b.ty || b.y0)) < 1.5) {
      if (!mover) mover = b;
      if (mover === slaatOp) mover = mover === a ? b : a;   /* wie opslaat blijft bij zijn bal */
      var other = mover === a ? b : a, dir = mover.x0 >= other.tx ? 1 : -1;
      mover.tx = inCageX(other.tx + dir * 1.6);
    }
  });
  MS.who.forEach(function (w) { moveRunner(w, w.tx, w.ty != null ? w.ty : w.y0, dt, now); });
  // teamgenoten houden ruimte tussen elkaar, ook tijdens het lopen
  MS.teams.forEach(function (team) {
    if (team.length < 2) return;
    var a = team[0], b = team[1], dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy), minD = 1.15;
    if (d < minD) {
      var mv = MS.receiver === a ? b : (MS.receiver === b ? a : b); if (mv === slaatOp) mv = mv === a ? b : a;
      var sgn = mv === b ? 1 : -1, push = (minD - d);
      if (MS.state === 'wait') { mv.y = inCageY(mv.y + sgn * (dy < 0 ? -1 : 1) * push * 0.5); return; }   /* tussen twee punten wandelen ze langs elkaar */
      var ux = d > 0.01 ? dx / d : (b.x0 >= a.x0 ? 1 : -1);
      mv.x = inCageX(mv.x + sgn * ux * push * (1 - Math.exp(-dt * 10))); mv.tx = inCageX(mv.tx + sgn * ux * push * 0.5);   /* versie 219: zacht uitwijken, niet springen */
    }
  });
  if (MS.state === 'start') { MS.state = 'wait'; MS.after = 'serve'; MS.nextAt = now + 700; opstelling(); MS.who.forEach(function (w) { w.x = w.tx; w.y = w.ty; }); }
  if (MS.state === 'wait' && now >= MS.nextAt && !(MS.wachtS && schermWacht(now))) {
    if (MS.after === 'serve') { if (!MS.opg) opstelling(); var svW = serverNow().srv; if (opZijnPlek() || now > MS.nextAt + (dist2([svW.x, svW.y], [svW.tx, svW.ty]) > 0.35 ? 3200 : 1600)) serve(now); }
    else if (MS.after === 'end') endMatch();
  }
  var b = MS.ball;
  if (MS.state === 'rally' && b && !b.judged && b.kind === 'in' && MS.receiver && MS.receiver.kind === 'human' && now > b.tContact + 45 &&
      !(isBlockable(b) && nogRaakbaar(b, now) && MS.receiver.p && blockPose(MS.receiver.p, MS.receiver.team === 1, now))) continueBall(b, now);
  if (MS.state === 'rally' && b && !b.judged) {
    if (MS.receiver.kind === 'bot') { if (now >= b.tContact - 15) { if (b.nietTeHalen || now > b.tContact + 600 /* versie 245: het tabblad stond even weg, de bal is al lang voorbij */ || dist2([MS.receiver.x, MS.receiver.y], b.c) > 2) botTeLaat(b, now); else botHit(b, now); } }
    else if (blokNu(b, MS.receiver.p, MS.receiver.team === 1, now)) {
      var bp = blockPose(MS.receiver.p, MS.receiver.team === 1, now);
      b.block = true;
      onMatchSwing(MS.receiver.p, { type: 'swing', speed: blockSpeed(b), dir: bp.dir, lift: bp.lift, az: bp.az, lag: 0, block: true });
    }
    else if (now > laatsteKans(b) + NET_WACHT) {
      b.judged = true;
      sendTo(MS.receiver.p, { type: 'result', verdict: b.laat ? 'Te laat' : 'Gemist', hit: false, swung: !!b.laat });
      pointTo(1 - MS.receiver.team, b.laat ? MS.receiver.name + ' slaat te laat' : smashPunt(b, MS.receiver.name + ' mist de bal'));
    }
  }
}
/* versie 117: de bal is te snel of te ver weg. Hij vliegt gewoon door en het punt is voor wie sloeg */
function botTeLaat(b, now) {
  var w = MS.receiver;
  continueBall(b, now); b.judged = true; MS.state = 'busy';
  later(function () { pointTo(1 - w.team, smashPunt(b, 'Winner van ' + b.hitter.name + '!')); }, smashKijk(b, now));
}
/* een slag van een bot: mikken op een punt (wereldcoordinaten) met een balsnelheid in km/u */
function botSlag(p, mir, lx, ly, kmh, o) {
  var L = court().L, ph = mir ? [-p[0], L - p[1], p[2]] : p.slice(), tx = mir ? -lx : lx, ty = mir ? L - ly : ly, az = Math.atan2(tx - ph[0], ty - ph[1]) * 180 / Math.PI;
  var s = o.lob ? mikLob(ph, az, ty, o.lob, 0) : mikZij(ph, az, ty, kmh, o);
  return mir ? spiegel(s) : s;
}
/* ---------- VERSIE 218: wat slaat de computer? ----------
   Nagekeken bij echte wedstrijden: per sport kiest een speler zijn slag naar waar hij staat, hoe hoog de bal komt, hoeveel tijd hij heeft en waar de tegenstander staat.
   Alles hier is gerekend vanaf de speler zelf: hij staat onderaan en slaat naar +y. Een plan zegt welke beweging (slag), hoe hard (v in km/u), waarheen (x, diep) en met welk effect. */
function eigen(w, p) { return w.team === 1 ? [-p[0], court().L - p[1], p[2]] : p.slice(); }
/* hoe hard komt de bal aan? (km/u) */
function aankomst(b) { var a = langs(b.baan, Math.max(0, b.Tf - 0.04)), c = langs(b.baan, b.Tf); return Math.sqrt(Math.pow(c[0] - a[0], 2) + Math.pow(c[1] - a[1], 2) + Math.pow(c[2] - a[2], 2)) / 0.04 * 3.6; }
/* padel: een smash met topspin die na de stuit over het zijhek springt. Geeft null als het van hier niet kan */
function uitSmash(p) {
  var d = court().L / 2 - p[1], k = p[0] >= 0 ? -1 : 1, azs = [38, 32, 44, 26], vs = [115, 128, 142]; if (d > 3.3 || p[2] < 2) return null;   /* alleen van dicht bij het net en hoog genoeg: steil naar beneden, dan springt hij over het hek */
  for (var a = 0; a < azs.length; a++) for (var i = 0; i < vs.length; i++) {
    var el = Math.atan2(1 - p[2], d / Math.cos(azs[a] * Math.PI / 180)) * 180 / Math.PI, q = null;
    for (var j = 0; j < 5; j++, el += 1) { q = schiet(p, vs[i] / 3.6, el, k * azs[a], 2000); if (q.outcome !== 'net') break; }
    if (q.outcome === 'in' && q.uitT && q.uitT < (q.bounceTimes[1] || 9) && !q.wallHits.some(function (w) { return w.t < q.uitT; })) return q;
  }
  return null;
}
/* padel: de bal is je voorbij en je staat bijna tegen je eigen achterglas. Dan sla je hem tegen dat glas en vliegt hij over het net */
function eigenGlas(p) {
  var nY = court().L / 2, best = null, bs = 1e9;
  for (var v = 58; v <= 94; v += 6) for (var el = 28; el <= 52; el += 6) {
    var az = 180 - clamp(p[0] * 2, -8, 8), q = schiet(p, v / 3.6, el, az, 0); if (q.outcome !== 'in' || !q.wallHits.length || !q.wallHits[0].glass || q.netClear == null || q.netClear < 0.5) continue;
    var sc = Math.abs((q.land[1] - nY) / nY - 0.72) + Math.max(0, q.apex - 6) * 0.1; if (sc < bs) { bs = sc; best = q; } if (sc < 0.08) return q;
  }
  return best;
}
/* pickleball: de bal is zo breed weg dat je hem naast de netpaal terug kan slaan, zelfs lager dan het net */
function omDePaal(p) {
  var C = court(), nY = C.L / 2, k = p[0] > 0 ? 1 : -1, px = paalX() + 0.1, d = nY - p[1];
  for (var dt = 3.4; dt <= 5.6; dt += 0.4) for (var f = 0.95; f > 0.6; f -= 0.08) {
    var tx = k * C.Wd / 2 * f; if (Math.abs(p[0] + (tx - p[0]) * d / (d + dt)) < px) continue;
    var q = mik(p, Math.atan2(tx - p[0], d + dt) * 180 / Math.PI, nY + dt, 44, { rpm: 200, laag: true }); if (q.outcome === 'in') return q;
  }
  return null;
}
/* pickleball: kan deze speler een Erne slaan (naast de keuken springen) of rond de netpaal? Geeft het moment en de kant */
function bijzonder(baan, w, kind, twee) {
  if (S.sport !== 'pickleball' || twee || w.kind !== 'bot' || w.zone !== 'net' || kind === 'lob') return null;
  var C = court(), nY = C.L / 2, hw = C.Wd / 2, l = botLvl(w), t1 = baan.bounceTimes[0] || 9, t2 = baan.bounceTimes[1] || baan.pts.length * baan.dt, uit = null, r = Math.random();
  if (l < 0.4 || r > 0.3) return null;
  for (var i = 8; i < baan.pts.length - 1; i++) {
    var t = i * baan.dt, p = eigen(w, baan.pts[i]), d = nY - p[1], ax = Math.abs(p[0]); if (t > t2 - 0.03) break;
    var kant = p[0] > 0 ? 'rechts' : 'links';
    if (t < t1 && d > 0.25 && d < 1.3 && ax > hw - 0.75 && ax < hw + 0.3 && p[2] > 0.7 && p[2] < 1.6 && r < 0.1 + 0.08 * l && loopSnelheid(w, baan.pts[i], t) < loopMax(w) * 1.1) return { t: t, lucht: true, erne: true, kant: kant === 'rechts' ? -1 : 1 };
    if (r < 0.09 && t > t1 + 0.08 && ax > paalX() + 0.3 && d > 0.6 && d < 4 && p[2] > 0.18 && p[2] < 0.95 && loopSnelheid(w, baan.pts[i], t) < loopMax(w)) { var q = omDePaal(p); if (q) uit = { t: t, lucht: false, paal: true, kant: kant === 'rechts' ? 1 : -1 }; if (uit && p[2] < 0.6) return uit; }
  }
  return uit;
}
function botPlan(w, b) {
  var C = court(), nY = C.L / 2, hw = MS.hwIn, l = botLvl(w), sp = S.sport, p = eigen(w, b.c), z = p[2], d = nY - p[1], n = MS.shotNo || 0, r = Math.random, k = r(), lv = botParams(w).v,
    opp = MS.teams[1 - w.team], netO = opp.filter(function (q) { return q.zone === 'net'; }), oppNet = netO.length > 0, K = w.sk === 'bh' ? 'bh' : 'fh', haast = loopSnelheid(w, b.c, b.Tf) / loopMax(w), vin = aankomst(b),
    sinds = b.Tf - (b.baan.bounceTimes[0] || 0), lucht = b.volley, ver = haast > 0.7 && z < 1.45 && w.sk !== 'over', mens = opp.some(function (q) { return q.kind === 'human'; }), hs = w.hand === 'left' ? -1 : 1;
  /* e = kans op een fout, voor deze soort bal */
  var P = { soort: 'drive', slag: K, v: lv * (0.92 + 0.2 * r()), rpm: 300, vrij: 0.3, diep: 0.6 + 0.3 * r(), x: 0, e: 1, tekst: '' };
  function zet(o) { return Object.assign(P, o); }
  /* waar staan ze niet? Een betere speler kijkt beter */
  function vrijX(f) { var best = 0, bs = -1; for (var i = 0; i < 1 + Math.round(2.4 * l); i++) { var x = (r() * 2 - 1) * hw * f, s = Math.min.apply(null, opp.map(function (q) { return Math.abs(eigen(w, [q.x0, 0, 0])[0] - x); })); if (s > bs) { bs = s; best = x; } } return best; }
  /* laag bij de voeten van wie aan het net staat, of tussen de twee spelers in */
  function voetX() { var q = netO[Math.floor(r() * netO.length)]; return netO.length > 1 && r() < 0.4 ? (r() - 0.5) * 1.2 : clamp(eigen(w, [q.x0, 0, 0])[0] + (r() - 0.5) * 1.6, -hw * 0.92, hw * 0.92); }
  P.x = vrijX(0.8);
  if (b.bijz && b.bijz.erne) return zet({ slag: 'e' + K, v: lv * 1.05, rpm: 100, vrij: 0.1, diep: 0.5 + 0.25 * r(), x: vrijX(0.8), e: 0.6, net: 1, tekst: 'Erne!' });
  if (b.bijz && b.bijz.paal) { var pq = omDePaal(p); if (pq) return zet({ slag: ver ? 'u' + K : 'g' + K, sim: pq, e: 0.7, net: 1, tekst: 'rond de netpaal!' }); }

  if (sp === 'padel') {
    if (w.sk === 'over') {
      if (b.overhead && !mens && l >= 0.4 && k < 0.2 + 0.5 * l) { var us = uitSmash(p); if (us) return zet({ soort: 'smash', slag: 'uit3', sim: us, e: 0.8, net: 1, tekst: 'smash het veld uit!' }); }
      if (d < 4 && z > 1.95) return zet({ soort: 'smash', slag: 'over', v: lv * (1.45 + 0.25 * r()), rpm: 200, vrij: 0.12, diep: 0.5 + 0.3 * r(), x: vrijX(0.85), e: 0.8, net: 1, tekst: 'smash!' });
      var hoek = (r() < 0.7 ? (vrijX(0.8) >= 0 ? 1 : -1) : (r() < 0.5 ? 1 : -1)) * hw;
      if (l >= 0.35 && r() < 0.34) return zet({ slag: 'vib', v: 64 + 18 * l, rpm: -500, zij: 1500 * hs, vrij: 0.25, diep: 0.66 + 0.16 * r(), x: hoek * (0.72 + 0.14 * r()), e: 0.7, net: d < 8.5, tekst: 'víbora' });
      return zet({ slag: 'band', v: 57 + 15 * l, rpm: -900, vrij: 0.35, diep: 0.74 + 0.16 * r(), x: hoek * (0.55 + 0.3 * r()), e: 0.55, net: d < 8.5, tekst: 'bandeja' });
    }
    if (lucht) {
      if (k < 0.12 && d < 4.6) return zet({ soort: 'drop', slag: 'v' + K, v: lv * 0.5, rpm: -400, vrij: 0.15, diep: 0.2 + 0.12 * r(), x: vrijX(0.88), e: 1, net: 1, tekst: 'korte volley' });
      if (oppNet) return zet({ slag: ver ? 'u' + K : 'v' + K, v: lv * 0.85, rpm: -200, vrij: 0.15, diep: 0.3 + 0.16 * r(), x: voetX(), e: 0.85, net: 1 });
      return zet({ slag: ver ? 'u' + K : 'v' + K, v: lv * (0.88 + 0.16 * r()), rpm: -400, vrij: 0.3, diep: 0.76 + 0.17 * r(), x: vrijX(0.88), e: 0.75, net: 1 });
    }
    if (p[1] < 0.95 && z < 1.25 && b.eig) { var eg = eigenGlas(p); if (eg) return zet({ soort: 'lob', slag: 'eig', sim: eg, e: 0.9, tekst: 'via het eigen glas' }); }
    if (b.viaGlass && z > 1.38 && w.sk !== 'over') return zet({ slag: 'j' + K, v: lv * 1.15, rpm: 200, vrij: 0.14, diep: oppNet ? 0.34 + 0.2 * r() : 0.6 + 0.25 * r(), x: oppNet ? voetX() : vrijX(0.8), e: 0.85, tekst: 'bajada' });
    var G = b.viaGlass ? 'g' + K : sinds < 0.2 && z < 0.6 ? 'h' + K : K; if (ver) G = 'u' + K;
    if (oppNet) {
      if (k < 0.2 + 0.1 * Math.min(1, haast)) return zet({ soort: 'lob', slag: ver ? G : 'l' + K, lob: 38 + 7 * r(), rpm: 0, diep: r() < 0.3 - 0.22 * l ? 0.42 + 0.16 * r() : 0.8 + 0.12 * r(), x: vrijX(0.75), e: 0.75, net: 1, tekst: 'lob' });   /* soms te kort: dan kan je smashen */
      if (k < 0.46 + 0.1 * l && !ver) return zet({ slag: 'k' + K, v: 40 + 8 * l, rpm: 300, vrij: 0.12, diep: 0.22 + 0.08 * r(), x: voetX(), e: 0.75, net: r() < 0.5, tekst: 'chiquita' });
      return zet({ slag: G, v: lv * (0.86 + 0.16 * r()), rpm: 400, vrij: 0.14, diep: 0.34 + 0.2 * r(), x: voetX(), e: 0.95 });
    }
    return zet({ slag: G, vrij: 0.4, diep: 0.7 + 0.22 * r(), x: vrijX(0.82), e: 0.8, net: d < 6.5 && r() < 0.5 });
  }

  if (sp === 'tennis') {
    var tv = Math.max(70, lv), dp = 0.5 + 0.12 * l + 0.22 * r();   /* niet te traag: anders moet de bal met een hoge boog over het net */
    if (w.sk === 'over') return zet({ soort: 'smash', slag: 'over', v: lv * (d < 8 ? 1.6 : 1.2), rpm: d < 8 ? 300 : 900, vrij: d < 8 ? 0.15 : 0.5, diep: 0.6 + 0.25 * r(), x: vrijX(0.8), e: 0.8, net: d < 9 });
    if (lucht) {
      if (k < 0.13 && d < 5 && !oppNet) return zet({ soort: 'drop', slag: 'v' + K, v: lv * 0.45, rpm: -500, vrij: 0.15, diep: 0.16 + 0.12 * r(), x: vrijX(0.8), e: 1, net: 1, tekst: 'korte volley' });
      return zet({ slag: ver ? 'u' + K : 'v' + K, v: lv * (0.8 + 0.18 * r()), rpm: -500, vrij: 0.25, diep: oppNet ? 0.38 + 0.2 * r() : 0.68 + 0.22 * r(), x: oppNet ? voetX() : vrijX(0.88), e: 0.8, net: 1 });
    }
    if (b.shot === 'serve') return vin > 74 - 14 * l || ver ? zet({ slag: ver ? 'u' + K : 'v' + K, v: lv * (0.68 + 0.1 * r()), rpm: 100, vrij: 0.6, diep: 0.66 + 0.2 * r(), x: vrijX(0.5), e: 0.85 })
      : zet({ v: tv * (0.98 + 0.15 * r()), rpm: K === 'fh' ? 1500 + 900 * l : 1100 + 600 * l, vrij: 0.5, diep: dp + 0.04, x: vrijX(0.8), e: 0.8 });
    if (sinds < 0.2 && z < 0.55) return zet({ slag: 'h' + K, v: lv * 0.72, rpm: 400, vrij: 0.35, diep: 0.6 + 0.2 * r(), x: vrijX(0.7), e: 1 });
    var binnen = nY - d > 1, top = K === 'fh' ? 1600 + 1300 * l : 1100 + 800 * l;
    if (oppNet) {
      if (k < 0.26) return l >= 0.45 && r() < 0.5 && z > 0.65 && !ver ? zet({ soort: 'lob', slag: K, lob: 35 + 5 * r(), rpm: 2200, diep: 0.78 + 0.1 * r(), x: vrijX(0.75), e: 0.85, tekst: 'topspinlob' })
        : zet({ soort: 'lob', slag: ver ? 'u' + K : 'l' + K, lob: 36 + 7 * r(), rpm: 0, diep: r() < 0.3 - 0.22 * l ? 0.4 + 0.2 * r() : 0.8 + 0.1 * r(), x: vrijX(0.75), e: 0.8, tekst: 'lob' });
      return zet({ slag: ver ? 'u' + K : K, v: tv * (0.98 + 0.14 * r()), rpm: top, vrij: 0.2, diep: 0.42 + 0.3 * r(), x: MS.dbl && r() < 0.4 ? (r() - 0.5) * 1.4 : vrijX(0.94), e: 1 });
    }
    if (binnen && k < 0.1 + 0.08 * l && !ver) return zet({ soort: 'drop', slag: 'k' + K, v: lv * 0.55, rpm: -900, vrij: 0.2, diep: 0.12 + 0.1 * r(), x: vrijX(0.75), e: 1, net: 1, tekst: 'dropshot' });
    if (ver) return zet({ slag: 'u' + K, v: tv * 0.82, rpm: 600, vrij: 0.8, diep: dp, x: vrijX(0.5), e: 0.8 });
    if (K === 'bh' && k > 0.8) return zet({ slag: 'sbh', v: tv * 0.94, rpm: -1400, vrij: 0.3, diep: dp, x: vrijX(0.75), e: 0.7, tekst: 'slice' });
    return zet({ v: tv * (0.98 + 0.17 * r()), rpm: top, vrij: 0.5 + 0.3 * r(), diep: dp, x: vrijX(0.82), e: 0.85, net: nY - d > 2.5 && r() < 0.4 });
  }

  /* pickleball */
  var keuken = nY * 0 + 2.13 / nY, eigenNet = d < 3.6, naarNet = n !== 1 || r() < 0.75;
  if (w.sk === 'over') return zet({ soort: 'smash', slag: 'over', v: lv * 1.45, rpm: 200, vrij: 0.12, diep: 0.5 + 0.35 * r(), x: vrijX(0.8), e: 0.7, net: 1 });
  if (n === 0) return zet({ slag: ver ? 'u' + K : K, v: lv * (0.88 + 0.12 * r()), rpm: 100, vrij: 0.7, diep: 0.74 + 0.16 * r(), x: vrijX(0.6), e: 0.3, net: 1 });   /* de return: diep, en dan naar het net */
  if (n === 1 || (!eigenNet && oppNet)) {   /* de derde bal, of nog achteraan: zacht in de keuken en oprukken, of een lage harde bal */
    if (k < 0.52 + 0.18 * l || ver) return zet({ soort: 'drop', slag: ver ? 'u' + K : 'k' + K, v: 42 + 5 * r(), rpm: 200, vrij: 0.18, diep: keuken * (0.72 + 0.4 * r()), x: vrijX(0.8), e: 0.8, net: naarNet });
    return zet({ slag: K === 'bh' && l >= 0.4 && r() < 0.5 ? 'pbh2' : K, v: lv * (0.98 + 0.12 * r()), rpm: 700, vrij: 0.1, diep: 0.5 + 0.25 * r(), x: oppNet ? voetX() : vrijX(0.7), e: 0.9, net: naarNet });
  }
  if (oppNet) {
    if (lucht) {
      if (vin > 34 && r() < 0.42 - 0.12 * l) return zet({ soort: 'drop', slag: z < 0.75 ? 'd' + K : 'v' + K, v: 22 + 5 * r(), rpm: -100, vrij: 0.2, diep: keuken * (0.35 + 0.5 * r()), x: vrijX(0.75), e: 0.8, net: 1 });   /* reset */
      if (vin > 34 || z > 0.95) return zet({ slag: 'v' + K, v: lv * (0.9 + 0.12 * r()), rpm: 100, vrij: 0.1, diep: 0.42 + 0.25 * r(), x: voetX(), e: 0.9, net: 1 });
    } else {
      if (z > 0.5 && k < 0.1 + 0.12 * l) return zet({ slag: K === 'bh' && l >= 0.4 ? 'pbh2' : K, v: lv * (0.86 + 0.12 * r()), rpm: 700, vrij: 0.08, diep: 0.48 + 0.2 * r(), x: voetX(), e: 1, net: 1 });   /* versnellen op het lichaam */
      if (k > 0.94 && d < 3.2) return zet({ soort: 'lob', slag: 'l' + K, lob: 50 + 6 * r(), rpm: 0, diep: 0.8 + 0.1 * r(), x: vrijX(0.7), e: 0.9, net: 1, tekst: 'lob' });
    }
    var rol = z > 0.35 && r() < 0.15 + 0.2 * l;
    return zet({ soort: 'drop', slag: (haast > 0.62 || Math.abs(p[0] - eigen(w, [w.x, 0, 0])[0]) > 1.5 ? 'w' : 'd') + K, v: 22 + 6 * r(), rpm: rol ? 700 : -100, vrij: 0.18 + 0.2 * r(), diep: keuken * (0.38 + 0.55 * r()), x: r() < 0.16 ? (r() < 0.5 ? 1 : -1) * hw * (0.86 + 0.08 * r()) : vrijX(0.85), e: 0.45, net: 1 });
  }
  if (lucht) return zet({ slag: ver ? 'u' + K : 'v' + K, v: lv * (0.9 + 0.14 * r()), rpm: 100, vrij: 0.2, diep: 0.66 + 0.24 * r(), x: vrijX(0.8), e: 0.8, net: 1 });
  if (d < 4.5 && k < 0.1) return zet({ soort: 'drop', slag: 'k' + K, v: 30, rpm: -200, vrij: 0.18, diep: keuken * 0.7, x: vrijX(0.8), e: 1, net: 1, tekst: 'korte bal' });
  return zet({ slag: ver ? 'u' + K : K, vrij: 0.35, diep: 0.68 + 0.22 * r(), x: vrijX(0.75), e: 0.8, net: 1 });
}
/* het plan uitvoeren: van waar de bal nu is, in eigen richting gerekend */
function planSim(P, p, v) {
  var nY = court().L / 2, ty = nY + nY * clamp(P.diep || 0.6, 0.05, 0.96), az = Math.atan2(P.x - p[0], ty - p[1]) * 180 / Math.PI, s;
  if (P.sim) { s = schiet(p, P.sim.v, P.sim.el, P.sim.az, P.sim.rpm); if (s.outcome === 'in' && !(P.sim.uitT && !s.uitT)) return s; if (P.slag === 'eig') return P.sim; P = Object.assign({}, P, { sim: null, x: clamp(p[0], -2, 2) * 0.5, diep: 0.6 }); ty = nY * 1.6; az = Math.atan2(P.x - p[0], ty - p[1]) * 180 / Math.PI; }
  return P.lob ? mikLob(p, az, ty, P.lob, P.rpm || 0) : mikZij(p, az, ty, v || P.v, { rpm: P.rpm, vrij: P.vrij, zij: P.zij });
}
/* wanneer een bal vanaf de speler zelf gezien diepte y voorbij is (s) */
function tijdTot(s, y) { for (var i = 0; i < s.pts.length; i++) if (s.pts[i][1] >= y) return i * s.dt; return 9; }
/* versie 274, vraag van Victor: slaat een computer bij padel uit, dan zie je dat goed. De bal raakt het glas ruim boven de grond (h, in meter), niet in de hoek met de vloer waar je twijfelt of hij eerst stuitte */
function echtUit(s, h) { if (s.outcome !== 'out') return false; if (S.sport !== 'padel') return true; var g = (s.wallHits || [])[0]; return !g || g.p[2] >= h; }
/* langer en hoger slaan tot de bal zeker uit is */
function teLang(P, p, s, v, el, az, rpm, h) { for (var i = 0; i < 60 && !echtUit(s, h); i++) { if (P.lob) v *= 1.02; else { el += 0.5; v *= 1.012; } s = schiet(p, v, el, az, rpm); } return s; }
/* een fout die op een echte fout lijkt: net te laag, net te lang of net naast de lijn */
function misSlag(P, p, goed) {
  var v = goed.v, el = goed.el, az = goed.az, rpm = goed.rpm || 0, r = Math.random(), s = goed, i, h = 0.9 + 0.8 * Math.random(), net = P.lob ? false : P.soort === 'drop' ? r < 0.72 : r < 0.5;
  if (Math.abs(az) > 90) { net = true; az = 0; el = 10; v = 12; }
  if (net) { for (i = 0; i < 40 && s.outcome !== 'net'; i++) { el -= P.soort === 'drop' ? 0.7 : 0.5; if (i > 14) v *= 0.96; s = schiet(p, v, el, az, rpm); } return s; }
  if (P.soort !== 'drop' && !P.lob && Math.random() < 0.35) { var k = az >= 0 ? 1 : -1; for (i = 0; i < 40 && s.outcome !== 'net' && !echtUit(s, h); i++) { az += k * 0.8; s = schiet(p, v, el, az, rpm); } if (echtUit(s, h)) return s; az = goed.az; s = goed; }
  return teLang(P, p, s, v, el, az, rpm, h);
}
/* een bot raakt de bal: zijn plan uitvoeren. Hoe moeilijker de bal en hoe lager het niveau, hoe vaker het fout gaat */
function botHit(b, now) {
  var w = MS.receiver, l = botLvl(w), L = court().L, nY = L / 2, mir = w.team === 1, opp = 1 - w.team, P = b.plan || (b.plan = botPlan(w, b));
  b.judged = true; w.swingT = now;
  var p = ballPos(b, now), ph = eigen(w, p), haast = loopSnelheid(w, b.c, Math.max(0.2, b.Tf)) / loopMax(w); ph[2] = Math.max(0.25, ph[2]);
  balls = balls.filter(function (x) { return x !== b; });
  var fout = (FOUT0[S.sport] - FOUT1[S.sport] * l) * P.e + (b.hard || 0) * 0.16 + clamp((b.haast || 0) - 0.6, 0, 0.6) * 0.3 + (ph[2] < 0.35 ? 0.04 : 0) + (b.shot === 'drop' && !b.volley && P.slag !== 'd' + w.sk ? 0.03 : 0);
  var lx = mir ? -P.x : P.x, ly = nY + nY * (P.diep || 0.6), doelw = nearestOf(opp, lx), v = P.v;
  /* sta jij aan het net, dan speelt de bot rustiger; en je krijgt altijd minstens een halve seconde */
  if (doelw.kind === 'human' && (P.soort === 'drive' || P.soort === 'smash')) { if (doelw.zone === 'net') v *= 0.86; var dm = eigen(w, [doelw.x, doelw.y, 0]); v = Math.min(v, Math.hypot(dm[0] - ph[0], (doelw.zone === 'net' ? dm[1] : ly) - ph[1]) / (P.soort === 'smash' ? 0.45 : 0.55) * 3.6); }
  var sim = planSim(P, ph, v);
  /* versie 181: haalt de bal het net niet, dan hoger mikken; lukt dat ook niet, dan is het een echte fout */
  for (var hg = 1; hg <= 3 && sim.outcome !== 'in'; hg++) sim = planSim(P.lob ? Object.assign({}, P, { lob: P.lob + hg * 5 }) : { x: P.x * 0.85, diep: Math.max(0.35, P.diep || 0.6), v: v, rpm: 300, vrij: 0.3 + hg * 0.25 }, ph, v);
  /* echt een halve seconde: staat hij dichtbij, dan slaat de bot zachter tot de bal er lang genoeg over doet */
  if (doelw.kind === 'human' && (P.soort === 'drive' || P.soort === 'smash')) for (var tr = 0, bij = eigen(w, [doelw.x, doelw.y, 0])[1] - 0.6; tr < 8 && sim.outcome === 'in' && tijdTot(sim, bij) < 0.52; tr++) { v = (sim.v * 3.6 || v) * 0.92; var zs = planSim(P.sim ? { x: P.x, diep: P.diep || 0.6, rpm: 300, vrij: 0.2 } : P, ph, v); if (zs.outcome !== 'in') break; sim = zs; }
  if (sim.outcome === 'in' && Math.random() < fout) sim = misSlag(P, ph, sim);
  else if (sim.outcome === 'out' && !echtUit(sim, 0.9)) sim = teLang(P, ph, sim, sim.v, sim.el, sim.az, sim.rpm, 0.9 + 0.8 * Math.random());
  playHit(P.soort === 'drop' ? 0.45 : P.lob || P.slag === 'band' || P.slag === 'eig' || /^k/.test(P.slag) ? 0.65 : P.soort === 'smash' ? 1.1 : 0.85);
  if (sim.outcome !== 'in') {
    showOutBall(sim, mir, now); MS.ball = null; MS.state = 'busy';
    later(function () { pointTo(1 - w.team, w.name + (sim.outcome === 'net' ? ' slaat in het net' : ' slaat uit')); }, Math.max(300, sim.tEvent * 1000));
    return;
  }
  MS.shotNo = (MS.shotNo || 0) + 1;
  if (P.net) setZone(w.team, 'net');
  if (P.tekst) showShot(w.name + ': ' + P.tekst);
  launchShot(w, mir ? spiegel(sim) : sim, nearestOf(opp, mir ? -sim.land[0] : sim.land[0]), now, P.soort === 'smash' ? 'drive' : P.soort);
}
/* hoe vaak een bot een gewone bal mist: beginner min niveau (zie botLvl) */
var FOUT0 = { padel: 0.2, tennis: 0.29, pickleball: 0.24 }, FOUT1 = { padel: 0.11, tennis: 0.165, pickleball: 0.13 };
/* welke beweging past bij jouw bal, voor je geslagen hebt */
function slagGok(w, b) {
  var K = w.sk === 'bh' ? 'bh' : 'fh', d = Math.abs(b.c[1] - court().L / 2), pk = S.sport === 'pickleball', ver = loopSnelheid(w, b.c, b.Tf) / 7 > 0.7 && b.c[2] < 1.45;
  if (w.sk === 'over') return S.sport === 'padel' && d > 4.6 ? 'band' : 'over';
  if (pk && b.shot === 'drop' && d < 3.6) return (ver ? 'w' : 'd') + K;
  return (ver ? 'u' : b.volley ? 'v' : b.viaGlass ? (b.c[2] > 1.38 ? 'j' : 'g') : b.Tf - (b.baan.bounceTimes[0] || 0) < 0.18 && b.c[2] < 0.55 ? 'h' : '') + K;
}
/* Jouw slag: je zwaai en je effect bepalen wat het wordt. Hoog en slice = bandeja (harder: víbora), hoog en topspin aan het net = het veld uit, laag en slice = slice, zacht aan de keuken = dink */
function mijnSlag(w, b, p, m, speed, now) {
  var K = w.sk === 'bh' ? 'bh' : 'fh', sp = S.sport, nY = court().L / 2, d = nY - p[1], spin = m.spin || 'vlak', lift = typeof m.lift === 'number' ? m.lift : 0, t1 = b.baan && b.baan.bounceTimes[0], sinds = t1 != null ? (now - b.t0) / 1000 - t1 : 9,
    oppNet = MS.teams[1 - w.team].some(function (q) { return q.zone === 'net'; }), R = { slag: K, tekst: '' };
  function zet(o) { return Object.assign(R, o); }
  if (w.sk === 'over') {
    var hard = !m.block && spin !== 'lob' && lift < 28;
    if (sp !== 'padel') { if (hard && (spin !== 'slice' || speed >= 45)) { var sb = smashBal(p, speed, lift, m.azN || 0, { rpm: spin === 'slice' ? -700 : spin === 'topspin' ? EIGENSPIN[sp].topspin : EIGENSPIN[sp].vlak, perfect: m.perfect }); if (sb) return zet({ slag: 'over', sim: sb, tekst: 'smash, ' + Math.round(sb.v * 3.6) + ' km/u!' }); } return zet({ slag: 'over' }); }
    /* versie 261: vanaf een gewone zwaai is het een echte smash. Hoe harder en hoe steiler, hoe verder hij na de stuit wegspringt */
    if (hard && spin !== 'slice' && (d <= 4 || speed >= 40)) { var u = smashBal(p, speed, lift, m.azN || 0, { rpm: spin === 'topspin' ? 1900 : 250, perfect: m.perfect }), wg = smashWeg(u); if (u) return zet({ slag: wg === 'uit' && spin === 'topspin' ? 'uit3' : 'over', sim: u, tekst: 'smash, ' + Math.round(u.v * 3.6) + ' km/u!' }); }
    if (spin === 'slice') return speed >= 55 ? zet({ slag: 'vib', o: { rpm: -500, zij: w.hand === 'left' ? -1500 : 1500, k: 0.95, diep: 0.05 }, tekst: 'víbora' }) : zet({ slag: 'band', o: { rpm: -900, k: 0.85, diep: 0.14 }, tekst: 'bandeja' });
    return zet({ slag: d > 7 || d > 4 && speed < 40 ? 'band' : 'over' });
  }
  if (m.block) return zet({ slag: 'v' + K });
  if (sp === 'padel' && !b.volley && p[1] < 0.95 && p[2] < 1.25) { var g = eigenGlas(p); if (g) return zet({ slag: 'eig', sim: g, tekst: 'via het eigen glas' }); }
  var ver = loopNog(w, ballPos(b, now), K) > 1.3;
  if (lift > 16) return sp === 'tennis' && spin === 'topspin' ? zet({ slag: K, o: { lobRpm: 2200 }, tekst: 'topspinlob' }) : zet({ slag: ver ? 'u' + K : 'l' + K });
  if (sp === 'pickleball' && d < 3.8 && speed < 27 && lift <= 16) return zet({ slag: (ver ? 'w' : 'd') + K, o: { kort: true } });
  if (spin === 'slice' && speed < 26 && !b.volley && (sp === 'padel' ? oppNet : sp === 'tennis' && nY - d > 0.5)) return zet({ slag: 'k' + K, o: { kort: true }, tekst: sp === 'padel' ? 'chiquita' : 'dropshot' });   /* zacht en met slice, van binnen het veld: een korte bal */
  if (ver) return zet({ slag: 'u' + K });
  if (b.volley) return zet({ slag: 'v' + K });
  if (sinds < 0.18 && p[2] < 0.6) return zet({ slag: 'h' + K });
  if (sp === 'padel' && b.chosen === 'glass') return p[2] > 1.38 ? zet({ slag: 'j' + K, tekst: 'bajada' }) : zet({ slag: 'g' + K });
  if (sp === 'tennis' && spin === 'slice') return zet({ slag: K === 'bh' ? 'sbh' : 'kfh', o: { k: 0.88 }, tekst: 'slice' });
  if (sp === 'pickleball' && K === 'bh' && speed > 45) return zet({ slag: 'pbh2' });
  return R;
}
function showOutBall(sim, mir, now) {
  var L = court().L;
  if (sim.outcome === 'net' && sim.netX != null) { var nx = mir ? -sim.netX : sim.netX; setTimeout(function () { netPulse(nx, mir ? -1 : 1, sim.netD, sim.netZ); }, Math.max(0, sim.tNet * 1000)); }
  var pts = sim.pts.map(function (q) { return mir ? [-q[0], L - q[1], q[2]] : q; });
  var bt = { kind: 'out', sim: { wallHits: (sim.wallHits || []).map(function (w) { return { t: w.t, glass: w.glass, p: mir ? [-w.p[0], L - w.p[1], w.p[2]] : w.p }; }), pts: pts, dt: sim.dt, bounceTimes: sim.bounceTimes, outcome: sim.outcome, tEvent: sim.tEvent, apex: sim.apex, land: sim.land, el: sim.el }, tr: now, bounceIdx: 0, dr: { type: 'ground' } };
  balls.push(bt);
}
/* hoever moet je speler nog lopen om deze bal te raken (forehand of backhand, wat het dichtst is) */
function loopNog(w, p, kant) {
  var f = w.team === 0 ? 1 : -1, hs = w.hand === 'left' ? -1 : 1;
  return Math.min.apply(null, (p[2] > 1.9 ? ['over'] : kant ? [kant] : ['fh', 'bh']).map(function (sk) { var q = slagPlek(sk); return dist2([w.x, w.y], [inCageXT(p[0] - q[0] * hs * f), inCageY(p[1] - q[1] * f)]); }));
}
/* naast het raakpunt gaan staan */
function naarBal(w, p, sk, t, slag) {
  var f = w.team === 0 ? 1 : -1, hs = w.hand === 'left' ? -1 : 1, q = slagPlek(slag || (p[2] > 1.9 ? 'over' : sk === 'bh' ? 'bh' : 'fh'));
  w.tx = inCageXT(p[0] - q[0] * hs * f); w.ty = vanNet(inCageY(p[1] - q[1] * f), w.team); w.cT = t; w.raak = p.slice();
}
/* versie 258: een zwaai is altijd een opslag. Ligt de bal nog in je hand, dan gaat hij eerst omhoog (tennis) of laat je speler hem stuiten, en raakt hij hem vanzelf op het juiste moment.
   Zwaai je te vroeg, dan wacht de slag op de bal. Zelf eerst de bal loslaten en dan slaan kan nog altijd, dan telt je timing */
var OPVLUG = 0.3, OPVAN = { tennis: 560, padel: 570, pickleball: 570 };   /* zoveel ms na het loslaten is de bal voor het eerst op slaghoogte */
function opslagZwaai(info, m) {
  var tz = TOSS[S.sport], hb = MS.heldBall, now = performance.now(), w = info.w, tp = S.swingAt != null ? S.swingAt : now - clamp(+m.lag || 0, 0, 400), van = OPVAN[S.sport]; if (!hb) return;   /* versie 181: het echte slagmoment, ook op traag wifi */
  if (hb.sla) { if ((+m.speed || 0) > (+hb.sla.m.speed || 0)) hb.sla.m = m; return; }   /* de vorige was nog de uithaal: de snelste telt */
  if (hb.tossT0 && tp >= hb.tossT0 + van && tp <= hb.tossT0 + tz.ideal + tz.win * 1.5) { humanServe(info, m, clamp(1 - Math.abs(tp - hb.tossT0 - tz.ideal) / tz.win * 0.8, 0, 1)); return; }
  var T = slagVanW(w), v = w.voor || T.v, al = hb.tossT0 ? clamp((now - (hb.tossT0 + tz.ideal - v)) / v, 0, 0.9) : 0;
  if (!hb.tossT0 || tp > hb.tossT0 + van) { if (!info.begin || now - info.begin < 350) return; hb.tossT0 = now; hb.tossAt = 0; hb.vlug = null; info.t0 = now; al = 0; }
  var nog = Math.max(0, hb.tossT0 + van - now), vl = OPVLUG * nog; if (nog > 40) hb.vlug = { t: now, T: nog, D: vl }; else vl = nog;   /* versie 278: opgooien of stuiten gaat vlugger als je al zwaait */
  hb.sla = { m: m, t: now + vl }; w.voor = clamp((hb.sla.t - now) / (1 - al), 120, T.v); w.cT = hb.sla.t;
}
/* een speler raakt de bal met zijn telefoon */
function onMatchSwing(pl, m) {
  if (MS.state === 'serveWait' && MS.srvInfo && MS.srvInfo.w.p === pl) {
    opslagZwaai(MS.srvInfo, m); return;
  }
  var b = MS.ball, w = MS.receiver;
  if (!b || b.judged || !w || w.kind !== 'human' || w.p !== pl) return;
  if (b.wacht && !m.uitgesteld) { if ((+m.speed || 0) > (+b.wacht.speed || 0)) b.wacht = m; return; }   /* versie 258: de vorige was nog de uithaal, de echte slag is de snelste */
  var now0 = performance.now(), tp = S.swingAt != null ? S.swingAt : now0 - clamp(+m.lag || 0, 0, 400) - NET_MS, now = Math.max(tp, now0 - 700);   // de bal vertrekt op het echte slagmoment
  if (!m.block && !m.uitgesteld && !nogRaakbaar(b, tp)) { b.laat = true; return; }   /* de bal is al voorbij */
  // jij kiest met je timing: het raakmoment dat het dichtst bij je zwaai ligt (volley, na de bots of via het glas)
  var cands = b.cands || [{ kind: b.volley ? 'volley' : 'bounce', t: b.tContact }], cand = cands[cands.length - 1], best = 1e9;
  cands.forEach(function (c) { var dd = tp - c.t; if (Math.abs(dd) < Math.abs(best)) { best = dd; cand = c; } });
  var wasVolley = b.volley; b.volley = cand.kind === 'volley' || cand.kind === 'over';
  var d = m.block ? 0 : m.uitgesteld ? m.dd : (best === 1e9 ? tp - b.tContact : best);
  if (Math.abs(d) > winFor(b)) { b.volley = wasVolley; return; }  // te vroeg of te laat: telt niet
  var kan = m.block || m.uitgesteld ? now : raakbaarVanaf(b, w.team === 1, now, w);   /* versie 194: wie gewacht heeft, slaat nu; niet nog eens zoeken */
  var naSt = b.moetStuiten && !m.block && !m.uitgesteld ? Math.min(b.tContact, b.t0 + (b.baan.bounceTimes[0] || 0) * 1000 + 70) : 0; kan = Math.max(kan, naSt);   /* versie 181: een opslag (en bij pickleball ook de return en de derde bal) mag je pas na de stuit slaan */
  if (kan > now0 + 20 && !m.uitgesteld && !m.block) { var vr = vlugRaak(b, w.team === 1, now0, w, naSt); if (vr.D < 12 && vr.t < now0 + 20) kan = vr.t; }   /* versie 278: net binnen bereik, dan meteen */
  if (kan > now0 + 20 && !m.uitgesteld) {   /* de bal is nog onderweg: hij komt nu in enkele beelden naar je racket (vlugRaak) */
    b.volley = wasVolley; b.wacht = m; var pk = ballPos(b, vr ? vr.t : kan), kz = m.dir === 'bh' ? 'bh' : 'fh'; if (vr) { kan = now0 + Math.max(12, vr.D); if (vr.t - now0 > 12) b.vlug = { t: now0, T: vr.t - now0, D: Math.max(12, vr.D) }; } if (loopNog(w, pk, kz) > 0.6 + 6.5 * (kan - now0) / 1000) kz = kz === 'bh' ? 'fh' : 'bh';   /* te ver om naar jouw kant te lopen: dan de andere kant */
    naarBal(w, pk, kz, kan); later(function () { if (MS.ball === b && !b.judged) { S.swingAt = performance.now(); onMatchSwing(pl, Object.assign({}, b.wacht, { uitgesteld: true, dd: d, lag: 0 })); S.swingAt = null; } }, kan - now0);
    return;
  }
  now = Math.max(now, kan);
  /* versie 194: de hoogte en de stuit op het echte raakmoment bepalen welke slag het is */
  var pb = ballPos(b, now), uitL = !b.baan || !b.baan.bounceTimes.length || now - balRem(b, now) < b.t0 + b.baan.bounceTimes[0] * 1000;
  b.overhead = pb[2] > 1.9 - 0.45 * clamp((+m.h || 0) / 60, 0, 1); b.volley = uitL;   /* versie 258: wie boven het hoofd zwaait, smasht ook een bal vanaf 1,45 m */ b.chosen = uitL ? (b.overhead ? 'over' : 'volley') : cand.kind === 'glass' ? 'glass' : 'bounce'; b.tContact = cand.t;
  b.judged = true; w.swingT = now;
  var C = court(), L = C.L, perfect = !m.block && Math.abs(d) <= winPFor(b);
  w.sk = b.overhead ? 'over' : (m.dir === 'bh' ? 'bh' : 'fh');   // je eigen keuze
  if (!b.overhead) {   /* versie 194: ligt de bal duidelijk aan de andere kant en is er geen tijd meer om eromheen te lopen, dan slaat je speler aan de kant van de bal */
    var opz = (pb[0] - w.x) * (w.team === 0 ? 1 : -1) * (w.hand === 'left' ? -1 : 1); if (Math.abs(opz) > 0.25 && (opz > 0) !== (w.sk === 'fh')) w.sk = opz > 0 ? 'fh' : 'bh';
  }
  var phA = eigen(w, pb), faceAz = typeof m.az === 'number' ? clamp(m.az, -35, 35) : null, az = (phA[0] >= 0 ? -1 : 1) * 4 + clamp(d / winG(), -1, 1) * 12 * (phA[0] >= 0 ? 1 : -1) + (Math.random() - 0.5) * 6;
  if (faceAz != null) az = clamp(0.6 * faceAz + 0.4 * az, -30, 30); m.azN = faceAz != null && b.overhead ? clamp(0.85 * faceAz + 0.3 * az, -34, 34) : az; m.perfect = perfect;   /* versie 261: een smash volgt je richting meer dan een gewone slag */
  // de speler staat bij de bal op het moment dat jij slaat (ook als je vroeger of later koos dan verwacht)
  var MJ = mijnSlag(w, b, phA, m, clamp(+m.speed || 0, 0, 160), now); w.slag = MJ.slag;
  naarBal(w, pb, w.sk, now, MJ.slag); var gw = Math.min(0.7, 0.6 / Math.max(0.01, dist2([w.x, w.y], [w.tx, w.ty]))); w.gl = [(w.tx - w.x) * gw, (w.ty - w.y) * gw];
  var speed = clamp(+m.speed || 0, 0, 160);
  var lift = typeof m.lift === 'number' ? m.lift : null;
  var p = ballPos(b, now), mir = w.team === 1, ph = mir ? [-p[0], L - p[1], p[2]] : p;
  balls = balls.filter(function (x) { return x !== b; });
  var sim = MJ.sim || slagVan(ph, speed, lift, az, Object.assign({ perfect: perfect, blok: m.block, vin: m.block ? incomingSpeed(b) * 3.6 : 0, spin: m.spin }, MJ.o));
  w.st.swings++; if (speed > w.st.best) w.st.best = Math.round(speed);
  playHit(speed / 60); if (perfect) playPerfect();
  burst(p, perfect);
  var verdict = (m.block ? 'Blok' : (perfect ? 'Perfect' : 'Goed')) + (b.cands && b.cands.length > 1 ? ({ volley: ': volley', over: ': smash', bounce: ': na de bots', glass: ': via het glas' })[b.chosen] || '' : '');
  if (sim.outcome === 'in') {
    w.st.hits++; if (perfect) w.st.perfect++;
    var land = mir ? [-sim.land[0], L - sim.land[1]] : sim.land, opp = 1 - w.team, nYm = L / 2;
    var depthF = Math.abs(land[1] - nYm) / nYm, kindH = depthF < 0.32 ? 'drop' : (sim.apex > 3.8 ? 'lob' : 'drive');
    MS.shotNo = (MS.shotNo || 0) + 1;
    if (MJ.sim && MJ.sim.uitT) kindH = 'drive';
    if (kindH === 'drop' || b.volley || (S.sport === 'pickleball' && MS.shotNo !== 2) || (S.sport === 'padel' && kindH === 'lob' && MS.teams[opp].some(function (q) { return q.zone === 'net'; }))) { setZone(w.team, 'net'); if (kindH === 'drop' && !MJ.tekst && !/^[dw][fb]h$/.test(MJ.slag)) showShot(w.name + ': korte bal, naar het net!'); }
    if (MJ.tekst) showShot(w.name + ': ' + MJ.tekst);
    launchShot(w, mir ? spiegel(sim) : sim, nearestOf(opp, land[0]), now, kindH);
    MS.ball.hard = clamp((speed - 50) / 60, 0, 1);
    showVerdict(w.name + ': ' + verdict, perfect ? 'perfect' : 'good');
    sendTo(pl, { type: 'result', verdict: verdict, hit: true, swung: true, perfect: perfect, speed: Math.round(speed) });
  } else {
    showOutBall(sim, mir, now);
    MS.ball = null; MS.state = 'busy'; if (R) R.inc = null;
    sendTo(pl, { type: 'result', verdict: sim.outcome === 'net' ? 'In het net' : 'Uit', hit: false, swung: true, speed: Math.round(speed) });
    later(function () { pointTo(1 - w.team, w.name + (sim.outcome === 'net' ? ' slaat in het net' : ' slaat uit')); }, Math.max(300, sim.tEvent * 1000));
  }
}
function puntFeest(t, mens) {   /* mens = hoe hard het publiek juicht voor een echte speler, 0 = een punt voor de computer */
  mee('punt', t, mens);
  if (mens) { celebrate(mens); shake(1.2); } else { applause(0.4); shake(0.7); if (G3 && G3.crowd) crowdCheer(0.4); }
  if (G3 && G3.props) G3.props.coaches.forEach(function (co) { if (co.team === t) co.cheerUntil = performance.now() + 2600; });   // de coach van dat team juicht
}
/* punt, game en wedstrijd volgens de regels van de sport */
function pointTo(t, reason) {
  if (!MS || MS.winner != null) return;
  MS.punt = [t, reason]; MS.srvFault = 0; if (MS.heldBall) { balls = balls.filter(function (b) { return b !== MS.heldBall; }); MS.heldBall = null; }
  MS.ball = null; if (R) R.inc = null;
  noteTxt = '';
  var scoort = S.sport !== 'pickleball' || MS.pk.team === t;   /* bij pickleball scoort alleen wie opslaat */
  var won = S.sport === 'pickleball' ? pkPoint(t) : tpPoint(t);
  showShot(reason + (noteTxt ? '. ' + noteTxt : '') + (S.sport === 'pickleball' && !won ? '. Stand: ' + pkCall() : ''));
  showVerdict(scoort ? 'Punt voor ' + teamName(t) : (MS.pk.team === t ? 'Opslag voor ' + teamName(t) : 'Tweede opslagbeurt'), MS.teams[t].some(function (w) { return w.kind === 'human'; }) ? 'perfect' : 'bad');
  puntFeest(t, MS.teams[t].some(function (w) { return w.kind === 'human'; }) ? (MS.ranked ? 1.3 : 1) : 0);
  if (won) MS.winner = t;
  updateMatchHud(); uitPunt(t, reason);
  MS.state = 'wait'; MS.after = 'serve'; MS.nextAt = performance.now() + 3000; MS.pauseFrom = performance.now();   // 3 s om de stand te bekijken
  if (won) { MS.after = 'end'; MS.nextAt += 600; MS.pauseFrom = 0; }
  else { MS.opg = false; later(function () { if (MS.state === 'wait' && MS.after === 'serve' && !MS.opg) opstelling(); }, 500); }   /* even uitlopen, dan naar de plek voor het volgende punt */
}
function scoreLine(t) {
  return MS.sets.map(function (s) { return s[2] === 'stb' ? '[' + s[t] + '-' + s[1 - t] + ']' : s[t] + '-' + s[1 - t]; }).join(' ');
}
function endMatch() {
  var t = MS.winner, score = scoreLine(t);
  $('done').querySelector('h1').textContent = 'Wedstrijd voorbij';
  $('doneScore').textContent = teamName(t);
  $('doneRecord').hidden = false; $('doneRecord').textContent = 'Wint met ' + score;
  $('doneDrill').textContent = (env() ? env().city + ', ' + env().venue + '. ' : '') + SPORTNAME();
  var humans = MS.who.filter(function (w) { return w.kind === 'human'; });
  var sum = humans.reduce(function (s, w) { s.p += w.st.perfect; s.g += w.st.hits - w.st.perfect; s.m += w.st.swings - w.st.hits; s.b = Math.max(s.b, w.st.best); return s; }, { p: 0, g: 0, m: 0, b: 0 });
  $('donePerfect').textContent = sum.p; $('doneGood').textContent = sum.g; $('doneMiss').textContent = MS.games[0] + MS.games[1] ? '' : ''; $('doneOut').textContent = sum.m; $('doneBest').textContent = sum.b;
  $('doneMiss').parentNode.hidden = true;
  $('doneAgain').textContent = opnieuwTekst();
  modelMax = Math.min(4, modelMax + 1);   /* volgende wedstrijd mag er een ander model bij */
  humans.forEach(function (w) { if (w.p) sendTo(w.p, { type: 'matchEnd', ranked: MS.ranked, oppDiv: MS.oppDiv, won: w.team === t, text: (w.team === t ? 'Gewonnen ' : 'Verloren ') + score, st: w.st }); });
  R && (R.endAt = performance.now());
  mee('einde', eindeTekst()); setPhase('done');
}

/* kleren van de spelers (zelfde namen als op de telefoon) */
var AVC = {
  skin: { s0: '#f1c9a5', s1: '#e0ac85', s2: '#c68863', s3: '#8d5a3b', s4: '#5c3a26', s5: '#f6d7bd' },
  hairCol: { zwart: '#1d1a17', bruin: '#5a3a22', blond: '#d8b25a', rood: '#a8452a', grijs: '#9a9a9a', blauw: '#2f7bff', roze: '#ff5aa8' },
  shorts: { zwart: '#16181c', wit: '#f2f2f2', navy: '#1d2a4a', rood: '#c43b3b', camo: '#4a5a32', grijs: '#6b7078', groen: '#2f7d4a', blauw: '#2f6fd6', oranje: '#e07a2a' },
  shoes: { wit: '#f4f4f4', zwart: '#111111', neon: '#c6ff3a', goud: '#e6b53a', rood: '#d63b3b', blauw: '#2f7bff' }
};
/* lichaamsbouw per karakter (in cm en procent); de vrouw is kleiner, smallere schouders, bredere heupen, smallere taille */
var BODY = { m: { h: 184, sh: 100, hip: 100, waist: 100, bust: 100, arm: 100, leg: 100 }, v: { h: 172, sh: 100, hip: 100, waist: 100, bust: 100, arm: 100, leg: 100 } };   // de echte modellen hebben hun eigen vorm
function bodyOf(av) {
  var base = BODY[av && av.gender === 'v' ? 'v' : 'm'], b = (av && av.body) || {}, o = {};
  Object.keys(base).forEach(function (k) { o[k] = typeof b[k] === 'number' ? b[k] : base[k]; }); return o;
}

/* ---------- 3D: het stadion, de spelers, de bal, de rackets, het net en de padelkooi (WebGL met three.js) ----------
   Versie 225: er is alleen nog 3D, de oude getekende 2D-versie is weg (vraag van Victor). Lukt 3D niet of is het toestel te traag, dan toont play.html
   een duidelijke melding (START.geen3D en START.traag). Het stadion en de baan zijn één foto; alles wat beweegt, wordt elk beeld getekend. */
var G3 = null, WID = 0;
function T3(v) { return new THREE.Vector3(v[0], v[2], -v[1]); }
function M3(col, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(col), roughness: 0.72, metalness: 0 }, o || {})); }
function init3D() {
  if (!window.THREE) return false; snelleMatrix(); RQ1 = new THREE.Quaternion(); RQ2 = new THREE.Quaternion(); RQ3 = new THREE.Quaternion();
  try {
    var r = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    r.setClearColor(0x000000, 0); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; schaduwWrap(r);
    var scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
    var hemi = new THREE.HemisphereLight(0xdfeeff, 0x3a3a40, 0.9); scene.add(hemi);
    var sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.02;
    var sc = sun.shadow.camera; sc.left = -18; sc.right = 18; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 120; sun.shadow.bias = -0.0006;
    scene.add(sun); scene.add(sun.target);
    var zon2 = new THREE.DirectionalLight(0xffffff, 1.3); zon2.shadow.mapSize.set(4096, 4096); zon2.shadow.normalBias = 0.05; zon2.shadow.bias = -0.0008; zon2.shadow.autoUpdate = false; zon2.visible = false;
    var zc = zon2.shadow.camera; zc.left = -62; zc.right = 62; zc.top = 62; zc.bottom = -62; zc.near = 1; zc.far = 260; scene.add(zon2); scene.add(zon2.target);
    var rim = new THREE.DirectionalLight(0xfff2e2, 0.6); rim.position.set(0, 14, -60); scene.add(rim);   // tegenlicht: contouren van de spelers
    // vier lichtmasten in de hoeken: 's avonds en binnen werpt elke mast een eigen schaduw, zoals in een echt stadion
    var floods = [0, 1, 2, 3].map(function () {
      var s = new THREE.SpotLight(0xffffff, 0, 0, 0.62, 0.55, 0); s.castShadow = false; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.02;
      s.shadow.camera.near = 2; s.shadow.camera.far = 90; scene.add(s); scene.add(s.target); return s;
    });
    var catcher = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.4 }));
    catcher.rotation.x = -Math.PI / 2; catcher.receiveShadow = true; scene.add(catcher);
    G3 = { r: r, scene: scene, cam: cam, hemi: hemi, sun: sun, zon2: zon2, floods: floods, catcher: catcher, humans: [], balls: [], net: null, cage: null, sport: null, venue: null,
      geo: { cyl: new THREE.CylinderGeometry(0.82, 1, 1, 14, 1, true), sph: new THREE.SphereGeometry(1, 18, 12), box: new THREE.BoxGeometry(1, 1, 1),
             torso: new THREE.CylinderGeometry(1, 0.78, 1, 18), cap: new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), band: new THREE.TorusGeometry(1, 0.1, 6, 24) } };
    /* valt het beeld weg (de grafische chip herstart, of een laptop die uit slaapstand komt), dan komt het meestal vanzelf terug: alles opnieuw opbouwen. Anders een melding */
    r.domElement.addEventListener('webglcontextlost', function (e) { e.preventDefault(); var t = G3.weg = performance.now(); setTimeout(function () { if (G3.weg === t && START.geen3D) START.geen3D('weg'); }, 6000); });
    r.domElement.addEventListener('webglcontextrestored', function () { G3.weg = 0; G3.pm = null; G3.venue = null; G3.stadKey = ''; G3.vast = 0; G3.rkStudio = null; envCache.key = ''; if (START.geen3D) START.geen3D(''); });
    return true;
  } catch (e) { G3 = null; return false; }
}
var _UP = null;
function setLimb(m, a, b, r) {
  var A = T3(a), B = T3(b), d = B.clone().sub(A), len = d.length() || 0.001;
  m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(_UP || (_UP = new THREE.Vector3(0, 1, 0)), d.divideScalar(len)); m.scale.set(r, len, r);
}
function setSph(m, a, r, sx, sy, sz) { m.position.copy(T3(a)); m.scale.set(r * (sx || 1), r * (sy || 1), r * (sz || 1)); }
function setBasis(m, c, X, Y, Z, sx, sy, sz) {
  m.matrixAutoUpdate = false;
  m.matrix.makeBasis(X.clone().multiplyScalar(sx), Y.clone().multiplyScalar(sy), Z.clone().multiplyScalar(sz)); m.matrix.setPosition(c);
}
/* stoffen: streepjes, camo en regenboog als echte textuur op het shirt */
var texCache = {};
function canvasTex(key, w, hgt, draw) {
  if (texCache[key]) return texCache[key];
  var cv2 = document.createElement('canvas'); cv2.width = w; cv2.height = hgt; draw(cv2.getContext('2d'), w, hgt);
  var t = new THREE.CanvasTexture(cv2); t.wrapS = t.wrapT = THREE.RepeatWrapping; return (texCache[key] = t);
}
function shirtTex(kind, sport) {
  var sc = SPORT_HEX[sport];
  if (kind === 'streep') return canvasTex('streep' + sport, 64, 64, function (c, w, h2) { c.fillStyle = '#f2f2f2'; c.fillRect(0, 0, w, h2); c.fillStyle = sc; for (var i = 0; i < 4; i++) c.fillRect(0, i * 16 + 5, w, 6); });
  if (kind === 'camo') return canvasTex('camo', 128, 128, function (c, w, h2) { c.fillStyle = '#4a5a32'; c.fillRect(0, 0, w, h2); var cols = ['#2f3a20', '#6b7a45', '#3a2f20']; for (var i = 0; i < 40; i++) { c.fillStyle = cols[i % 3]; c.beginPath(); c.ellipse((i * 37) % w, (i * 53) % h2, 10 + (i % 5) * 4, 6 + (i % 3) * 3, i, 0, Math.PI * 2); c.fill(); } });
  if (kind === 'regenboog') return canvasTex('regenboog', 8, 64, function (c, w, h2) { ['#e53b3b', '#ff9a2a', '#ffd93a', '#3ac45a', '#2f7bff', '#8a3ac8'].forEach(function (col, i) { c.fillStyle = col; c.fillRect(0, i * h2 / 6, w, h2 / 6 + 1); }); });
  if (kind === 'hoepels') return canvasTex('hoepels' + sport, 64, 64, function (c, w, h2) { c.fillStyle = sc; c.fillRect(0, 0, w, h2); c.fillStyle = '#ffffff'; c.fillRect(0, h2 * 0.5, w, h2 * 0.5); });
  if (kind === 'ruit') return canvasTex('ruit' + sport, 64, 64, function (c, w, h2) { c.fillStyle = '#f2f2f2'; c.fillRect(0, 0, w, h2); c.fillStyle = sc; c.fillRect(0, 0, w / 2, h2 / 2); c.fillRect(w / 2, h2 / 2, w / 2, h2 / 2); });
  if (kind === 'stippen') return canvasTex('stippen' + sport, 64, 64, function (c, w, h2) { c.fillStyle = sc; c.fillRect(0, 0, w, h2); c.fillStyle = 'rgba(255,255,255,.85)'; [[16, 16], [48, 48], [48, 16], [16, 48]].forEach(function (q, i) { if (i < 2) { c.beginPath(); c.arc(q[0], q[1], 7, 0, Math.PI * 2); c.fill(); } }); });
  if (kind === 'diagonaal') return canvasTex('diagonaal' + sport, 64, 64, function (c, w, h2) { c.fillStyle = sc; c.fillRect(0, 0, w, h2); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 10; for (var k = -2; k < 4; k++) { c.beginPath(); c.moveTo(k * 32, h2); c.lineTo(k * 32 + h2, 0); c.stroke(); } });
  if (kind === 'pro') return canvasTex('pro' + sport, 64, 64, function (c, w, h2) { c.fillStyle = sc; c.fillRect(0, 0, w, h2); c.fillStyle = '#ffffff'; c.fillRect(0, 0, w * 0.12, h2); c.fillRect(w * 0.5, 0, w * 0.12, h2); });
  return null;
}
function latheY(profile, seg) { return new THREE.LatheGeometry(profile.map(function (q) { return new THREE.Vector2(q[1], q[0]); }), seg || 18); }
function athleteGeo() {
  if (G3.ath) return G3.ath;
  G3.ath = {
    armU: latheY([[-0.5, 0.06], [-0.38, 0.066], [-0.12, 0.068], [0.12, 0.061], [0.36, 0.049], [0.5, 0.045]]),
    fore: latheY([[-0.5, 0.048], [-0.3, 0.054], [0, 0.047], [0.3, 0.036], [0.5, 0.031]]),
    thigh: latheY([[-0.5, 0.095], [-0.3, 0.098], [0, 0.088], [0.25, 0.075], [0.45, 0.06], [0.5, 0.057]]),
    calf: latheY([[-0.5, 0.052], [-0.32, 0.064], [-0.12, 0.061], [0.2, 0.044], [0.42, 0.033], [0.5, 0.031]]),
    torso: latheY([[-0.5, 0.82], [-0.34, 0.74], [-0.1, 0.8], [0.15, 0.95], [0.32, 1.0], [0.42, 0.93], [0.5, 0.5]], 24),
    shortsLeg: latheY([[-0.5, 0.108], [-0.1, 0.106], [0.5, 0.1]]),
    sleeve: latheY([[-0.5, 0.074], [0.5, 0.07]]),
    shoe: (function () { var g2 = new THREE.SphereGeometry(1, 16, 10); return g2; })()
  };
  return G3.ath;
}
function makeHuman3D() {
  var g = new THREE.Group(), geo = G3.geo, A = athleteGeo();
  var mat = { skin: new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#e0ac85'), roughness: 0.46, sheen: 0.6, sheenRoughness: 0.45, sheenColor: new THREE.Color('#ffc8a8'), clearcoat: 0.08, clearcoatRoughness: 0.6 }), shirt: M3('#2f7bff'), shorts: M3('#16181c'), shoe: M3('#f4f4f4', { roughness: 0.5 }), hair: M3('#5a3a22', { roughness: 0.95 }),
              eye: M3('#111111', { roughness: 0.3 }), acc: M3('#2f7bff'), gold: M3('#e6b53a', { metalness: 0.85, roughness: 0.3 }), sole: M3('#dddddd') };
  function part(gg, m, shadow) { var mesh = new THREE.Mesh(gg, m); mesh.castShadow = shadow !== false; mesh.receiveShadow = shadow !== false; g.add(mesh); return mesh; }
  var P = {
    thighU: [part(A.shortsLeg, mat.shorts), part(A.shortsLeg, mat.shorts)], thighL: [part(A.thigh, mat.skin), part(A.thigh, mat.skin)],
    knee: [part(geo.sph, mat.skin), part(geo.sph, mat.skin)], shin: [part(A.calf, mat.skin), part(A.calf, mat.skin)],
    sock: [part(geo.cyl, mat.sole), part(geo.cyl, mat.sole)], foot: [part(A.shoe, mat.shoe), part(A.shoe, mat.shoe)], sole: [part(geo.box, mat.sole), part(geo.box, mat.sole)],
    hipJ: [part(geo.sph, mat.shorts), part(geo.sph, mat.shorts)], pelvis: part(geo.sph, mat.shorts), torso: part(A.torso, mat.shirt),
    shoulder: [part(geo.sph, mat.shirt), part(geo.sph, mat.shirt)], armU: [part(A.sleeve, mat.shirt), part(A.sleeve, mat.shirt)],
    armM: [part(A.armU, mat.skin), part(A.armU, mat.skin)], elbow: [part(geo.sph, mat.skin), part(geo.sph, mat.skin)],
    fore: [part(A.fore, mat.skin), part(A.fore, mat.skin)], hand: [part(geo.sph, mat.skin), part(geo.sph, mat.skin)],
    jaw: part(geo.sph, mat.skin), ears: [part(geo.sph, mat.skin, false), part(geo.sph, mat.skin, false)], trap: part(geo.sph, mat.shirt),
    neck: part(geo.cyl, mat.skin), head: part(geo.sph, mat.skin), hairCap: part(geo.cap, mat.hair), tail: part(geo.cyl, mat.hair), knot: part(geo.sph, mat.hair),
    curls: [0, 1, 2, 3, 4, 5].map(function () { return part(geo.sph, mat.hair); }), mohawk: part(geo.box, mat.hair),
    eyes: [part(geo.sph, mat.eye, false), part(geo.sph, mat.eye, false)], nose: part(geo.sph, mat.skin, false),
    cap: part(geo.cap, mat.acc), visor: part(geo.box, mat.acc), band: part(geo.band, mat.acc), glasses: part(geo.box, mat.eye, false), crown: part(new THREE.CylinderGeometry(1, 1.1, 1, 10, 1, true), mat.gold),
    skirt: part(new THREE.CylinderGeometry(1, 1.5, 1, 20, 1, true), mat.shorts), earring: [part(geo.sph, mat.gold, false), part(geo.sph, mat.gold, false)]
  };
  P.skirt.visible = false; P.earring.forEach(function (m) { m.visible = false; });
  G3.scene.add(g);
  return { g: g, mat: mat, P: P, racket: null, racketSport: null, avKey: '' };
}
function applyAvatar3D(H3, av, sport) {
  var key = JSON.stringify(av) + sport; if (H3.avKey === key) return; H3.avKey = key;
  var m = H3.mat, sc = SPORT_HEX[sport];
  m.skin.color.set(AVC.skin[av.skin] || '#e0ac85'); m.hair.color.set(AVC.hairCol[av.hairCol] || '#5a3a22');
  m.shorts.color.set(AVC.shorts[av.shorts] || '#16181c'); m.shoe.color.set(AVC.shoes[av.shoes] || '#f4f4f4'); m.acc.color.set(sc);
  var tx = shirtTex(av.shirt, sport);
  m.shirt.map = tx; m.shirt.color.set(tx ? '#ffffff' : (av.shirt === 'sport' ? sc : (SHIRT_HEX[av.shirt] || sc)));
  m.shirt.metalness = av.shirt === 'goud' ? 0.8 : 0; m.shirt.roughness = av.shirt === 'goud' ? 0.3 : 0.72; m.shirt.needsUpdate = true;
  if (m.shorts.map !== null && av.shorts !== 'camo') m.shorts.map = null;
  if (av.shorts === 'camo') { m.shorts.map = shirtTex('camo', sport); m.shorts.color.set('#ffffff'); } m.shorts.needsUpdate = true;
  var P = H3.P, hair = av.hair;
  P.hairCap.visible = hair !== 'kaal'; P.tail.visible = hair === 'staart' || hair === 'lang'; P.knot.visible = hair === 'knot';
  P.curls.forEach(function (c) { c.visible = hair === 'krullen'; }); P.mohawk.visible = hair === 'hanenkam';
  P.cap.visible = P.visor.visible = /^(pet|muts|kerstmuts|vissershoedje)/.test(av.extra); P.band.visible = /^(zweetband|haarband)/.test(av.extra);
  P.glasses.visible = /^(zonnebril|piloot|sportbril)$/.test(av.bril || av.extra); P.crown.visible = av.extra === 'kroon';
  if (P.skirt) { P.skirt.visible = false; P.earring.forEach(function (m) { m.visible = false; }); }   // alleen op het 3D-model (zie tintRig)
}
/* het skelet in 3D: dezelfde bewegingen als voorheen (lopen, wachthouding, slag), nu als gewrichten */
function computePose(w, now, live) {
  var fs = w.team === 0 ? 1 : -1, hs = w.hand === 'left' ? -1 : 1;
  function Wd(l) { return [w.x + l[0] * fs, w.y + l[1] * fs, l[2]]; }
  var spd = w.spd || 0, running = spd > 0.6, cr = running ? 0.05 : 0.13, stride = clamp(spd / 5.5, 0, 1) * 0.62, ph = w.runPh || 0;
  var p = live ? 0 : swingPhase(w, now), kind = w.sk || 'fh', tw = 0;
  if (p > 0) { var back = p < 0.25 ? smooth01(p / 0.25) : 1 - smooth01((p - 0.25) / 0.75); tw = (kind === 'bh' ? 0.65 : -0.65) * hs * back + (p > 0.45 ? (kind === 'bh' ? -0.5 : 0.5) * hs * smooth01((p - 0.45) / 0.55) : 0); }
  function rot(l) { var c = Math.cos(tw), s = Math.sin(tw); return [l[0] * c - l[1] * s, l[0] * s + l[1] * c, l[2]]; }
  var legs = [-1, 1].map(function (sd) {
    var pp = ph + (sd > 0 ? 0 : Math.PI), a = Math.sin(pp) * stride, lift = Math.max(0, Math.cos(pp)) * stride * 1.15, bk = cr * 2.5 + lift;
    var hip = [sd * 0.1, 0, 0.94 - cr];
    var knee = [sd * 0.115, Math.sin(a + bk * 0.45) * 0.44, hip[2] - Math.cos(a + bk * 0.45) * 0.44];
    var ank = [sd * 0.12, knee[1] + Math.sin(a - bk * 0.55) * 0.44, Math.max(0.08, knee[2] - Math.cos(a - bk * 0.55) * 0.44)];
    var toe = [ank[0], ank[1] + 0.17, Math.max(0.04, ank[2] - 0.05)];
    return { hip: Wd(hip), knee: Wd(knee), ank: Wd(ank), toe: Wd(toe), mid: Wd(lerp3(hip, knee, 0.42)) };
  });
  var leanS = clamp(spd / 6, 0, 1) * 0.09 + cr * 0.25;
  var shR = rot([0.21, 0.02 + leanS, 1.44 - cr]), shL = rot([-0.21, 0.02 + leanS, 1.44 - cr]), domSh = hs > 0 ? shR : shL, offSh = hs > 0 ? shL : shR;
  var wristW, ry, rz;
  if (live) {
    ry = v3norm(live.y); rz = v3norm(live.z);
    var dir = v3norm([ry[0], ry[1], ry[2] * 0.55 - 0.32]), S0 = Wd(domSh);
    wristW = [S0[0] + dir[0] * 0.5, S0[1] + dir[1] * 0.5, S0[2] + dir[2] * 0.5];
  } else {
    var wl = swingWrist(kind, p); wl = [wl[0] * hs, wl[1], wl[2] - (p > 0 ? 0 : cr * 0.5)]; wristW = Wd(wl);
  }
  var arm = armIK(Wd(domSh), wristW, 0.3, 0.28, [hs * fs * 0.6, 0, -0.8]); wristW = arm.w;
  if (!live) { var eD = v3norm([wristW[0] - arm.e[0], wristW[1] - arm.e[1], wristW[2] - arm.e[2]]); ry = v3norm([eD[0], eD[1], eD[2] + (kind === 'over' && p > 0.1 ? 0.6 : 0.45)]); rz = [0, fs, 0]; }
  var offW = live ? Wd([-hs * 0.3, 0.3, 1.15 - cr]) : Wd(p < 0.3 ? [hs * -0.02, 0.4, 1.05 - cr] : [-hs * 0.42, 0.22, 1.2 - cr]);
  var arm2 = armIK(Wd(offSh), offW, 0.3, 0.28, [-hs * fs * 0.6, 0, -0.8]);
  var lean = clamp(spd / 6, 0, 1) * 0.09 + cr * 0.25;
  return { fs: fs, hs: hs, legs: legs, pelvis: Wd([0, 0, 0.96 - cr]), chest: Wd([0, 0.05 + lean, 1.38 - cr]), neckA: Wd([0, 0.06 + lean, 1.47 - cr]), neckB: Wd([0, 0.07 + lean * 1.2, 1.57 - cr]),
    tw: tw, head: Wd([0, 0.07 + lean * 1.3, 1.68 - cr]), shD: Wd(domSh), shO: Wd(offSh), shL: Wd(shL), shR: Wd(shR), elD: arm.e, wrD: wristW, elO: arm2.e, wrO: arm2.w, ry: ry, rz: rz };
}
function updateHuman3D(H3, w, now, live) {
  var P = H3.P, q = computePose(w, now, live), F = [0, q.fs, 0];
  applyAvatar3D(H3, w.av || botAvatar(w), S.sport);
  q.legs.forEach(function (L, i) {
    // gespierde dij en kuit, met de broek over het bovenste deel van de dij
    setLimb(P.thighL[i], L.hip, L.knee, 1); setLimb(P.thighU[i], L.hip, lerp3(L.hip, L.knee, 0.48), 1); setSph(P.knee[i], L.knee, 0.056);
    var sockTop = lerp3(L.knee, L.ank, 0.84);
    setLimb(P.shin[i], L.knee, L.ank, 1); setLimb(P.sock[i], sockTop, L.ank, 0.037); setSph(P.hipJ[i], L.hip, 0.1);
    // sportschoen: afgeronde schoen met witte zool, van hiel tot teen
    var A = T3([L.ank[0], L.ank[1] - 0.05 * (L.toe[1] > L.ank[1] ? 1 : -1), L.ank[2] - 0.045]), B = T3([L.toe[0], L.toe[1], L.toe[2] - 0.01]), d = B.clone().sub(A), len = d.length() || 0.1;
    var Y = d.clone().divideScalar(len), Xv = new THREE.Vector3(1, 0, 0).addScaledVector(Y, -Y.x).normalize(), Zv = new THREE.Vector3().crossVectors(Xv, Y);
    var C = A.clone().addScaledVector(d, 0.5);
    setBasis(P.foot[i], C, Xv, Y, Zv, 0.052, len * 0.62 + 0.05, 0.05);
    setBasis(P.sole[i], C.clone().addScaledVector(Zv.y >= 0 ? Zv : Zv.clone().negate(), -0.035), Xv, Y, Zv, 0.1, len + 0.1, 0.022);
  });
  setSph(P.pelvis, q.pelvis, 0.175, 1.05, 0.72, 0.78);
  // romp: as van bekken naar nek, gedraaid met de schouders
  var Ab = T3(q.pelvis), At = T3(q.neckA), Yt = At.clone().sub(Ab), lt = Yt.length(); Yt.divideScalar(lt);
  var Xt = T3(q.shR).sub(T3(q.shL)); Xt.addScaledVector(Yt, -Xt.dot(Yt)).normalize(); var Zt = new THREE.Vector3().crossVectors(Xt, Yt);
  // V-vormige romp: brede schouders en borst, smalle taille
  setBasis(P.torso, Ab.clone().addScaledVector(Yt, lt * 0.5), Xt, Yt, Zt, 0.215, lt, 0.135);
  setBasis(P.trap, At.clone().addScaledVector(Yt, -0.03), Xt, Yt, Zt, 0.13, 0.06, 0.08);
  [[q.shD, q.elD, q.wrD], [q.shO, q.elO, q.wrO]].forEach(function (a, i) {
    setSph(P.shoulder[i], a[0], 0.078, 1, 0.9, 1);                                   // schouderspier onder de mouw
    setLimb(P.armM[i], a[0], a[1], 1); setLimb(P.armU[i], a[0], lerp3(a[0], a[1], 0.4), 1);
    setSph(P.elbow[i], a[1], 0.046); setLimb(P.fore[i], a[1], a[2], 1); setSph(P.hand[i], a[2], 0.047, 0.9, 1.1, 0.8);
  });
  setLimb(P.neck, q.neckA, q.neckB, 0.055);
  setSph(P.head, q.head, 0.108, 0.9, 1.08, 1);
  var fw0 = [0, q.fs, 0], sd0 = [q.fs, 0, 0];
  setSph(P.jaw, [q.head[0], q.head[1] + fw0[1] * 0.03, q.head[2] - 0.055], 0.075, 1.05, 0.7, 1);
  setSph(P.ears[0], [q.head[0] + sd0[0] * 0.1, q.head[1], q.head[2] - 0.005], 0.022, 0.6, 1.2, 1);
  setSph(P.ears[1], [q.head[0] - sd0[0] * 0.1, q.head[1], q.head[2] - 0.005], 0.022, 0.6, 1.2, 1);
  // gezicht en haar
  var fwd = [0, q.fs, 0], side = [q.fs, 0, 0];
  setSph(P.eyes[0], [q.head[0] + side[0] * 0.04 + fwd[0] * 0.095, q.head[1] + fwd[1] * 0.095, q.head[2] + 0.015], 0.013);
  setSph(P.eyes[1], [q.head[0] - side[0] * 0.04 + fwd[0] * 0.095, q.head[1] + fwd[1] * 0.095, q.head[2] + 0.015], 0.013);
  setSph(P.nose, [q.head[0], q.head[1] + fwd[1] * 0.108, q.head[2] - 0.012], 0.02);
  var Hc = T3(q.head), Fv = T3(fwd), Upv = new THREE.Vector3(0, 1, 0);
  var tilt = 0.45, Yh = Upv.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(Fv, -Math.sin(tilt)).normalize(), Xh = T3(side), Zh = new THREE.Vector3().crossVectors(Xh, Yh);
  setBasis(P.hairCap, Hc.clone().addScaledVector(Yh, -0.005), Xh, Yh, Zh, 0.122, 0.13, 0.124);
  setLimb(P.tail, [q.head[0], q.head[1] - fwd[1] * 0.1, q.head[2] + 0.02], [q.head[0], q.head[1] - fwd[1] * 0.16, q.head[2] - 0.22], 0.035);
  setSph(P.knot, [q.head[0], q.head[1] - fwd[1] * 0.05, q.head[2] + 0.13], 0.05);
  P.curls.forEach(function (c, i) { var a = i / 6 * Math.PI * 2; setSph(c, [q.head[0] + Math.cos(a) * 0.09, q.head[1] + Math.sin(a) * 0.09, q.head[2] + 0.07], 0.04); });
  setBasis(P.mohawk, Hc.clone().addScaledVector(Upv, 0.12), Xh, Upv, Zh, 0.03, 0.07, 0.2);
  setBasis(P.cap, Hc.clone().addScaledVector(Upv, 0.01), Xh, Upv, new THREE.Vector3().crossVectors(Xh, Upv), 0.126, 0.12, 0.126);
  setBasis(P.visor, Hc.clone().addScaledVector(Upv, 0.03).addScaledVector(Fv, 0.14), Xh, Upv, Fv, 0.17, 0.012, 0.1);
  setBasis(P.band, Hc.clone().addScaledVector(Upv, 0.04), Xh, new THREE.Vector3().crossVectors(Upv, Xh), Upv, 0.116, 0.116, 0.2);
  setBasis(P.glasses, Hc.clone().addScaledVector(Fv, 0.1).addScaledVector(Upv, 0.015), Xh, Upv, Fv, 0.16, 0.035, 0.02);
  setBasis(P.crown, Hc.clone().addScaledVector(Upv, 0.13), Xh, Upv, new THREE.Vector3().crossVectors(Xh, Upv), 0.085, 0.07, 0.085);
  // racket in de hand
  if (H3.racketSport !== S.sport) { if (H3.racket) H3.g.remove(H3.racket); H3.racket = makeRacket3D(S.sport); H3.g.add(H3.racket); H3.racketSport = S.sport; }
  var Yr = T3(q.ry).normalize(), Zr = T3(q.rz); Zr.addScaledVector(Yr, -Zr.dot(Yr)); if (Zr.lengthSq() < 1e-4) Zr = new THREE.Vector3(0, 0, -1); Zr.normalize();
  var Xr = new THREE.Vector3().crossVectors(Yr, Zr);
  setBasis(H3.racket, T3(q.wrD), Xr, Yr, Zr, 1.15, 1.15, 1.15);
  H3.g.visible = true;
  H3.head2d = proj(q.head[0], q.head[1], q.head[2] + 0.32);
}
/* ---------- Echte 3D-personages: een model met huid en skelet, en bewegingen uit motion capture ----------
   Staan, wandelen en lopen komen uit opgenomen bewegingen van echte mensen. Daarbovenop sturen we de
   slagarm via schouder, elleboog en pols (inverse kinematica), zodat de hand het racket vasthoudt
   precies zoals jij je telefoon houdt. Is er geen model, dan blijven de zelfgebouwde figuren. */
/* Realistische spelers (gemaakt met ara3d uit MakeHuman-gegevens, CC0): vier modellen, gekozen op man/vrouw en huidskleur */
var PLAYERS3D = {
  m_licht:  { file: 'speler3d/man-licht.glb', kb: 455,   g: 'm', dark: false, label: 'Licht, kort haar' },
  m_donker: { file: 'speler3d/man-donker.glb', kb: 589,  g: 'm', dark: true,  label: 'Donker, buzzcut' },
  v_licht:  { file: 'speler3d/vrouw-licht.glb', kb: 505, g: 'v', dark: false, label: 'Licht, paardenstaart' },
  v_donker: { file: 'speler3d/vrouw-donker.glb', kb: 504, g: 'v', dark: true, label: 'Donker, vlechten' }
};
Object.keys(PLAYERS3D).forEach(function (k) { var M = PLAYERS3D[k]; M.id = k; M.ready = false; M.failed = false; M.loading = false; M.gltf = null; M.clips = {}; M.height = 1.8; M.footY = 0; });
var CHAR = { ready: false, failed: false };   // "minstens een model geladen"
function modelFor(av) {
  av = av || {};
  var g = av.gender === 'v' ? 'v' : 'm';
  if (av.model && PLAYERS3D[av.model] && PLAYERS3D[av.model].g === g) return av.model;
  return g + (av.skin === 's3' || av.skin === 's4' ? '_donker' : '_licht');
}
function loadModel(id) {
  var M = PLAYERS3D[id];
  if (!M || M.loading || M.ready || performance.now() < (M.opnieuw || 0) || !window.THREE || !THREE.GLTFLoader || !THREE.SkeletonUtils) return;
  M.loading = true; M.failed = false; modelRust = Infinity;   /* failed terug op nee: bij een tweede poging toont Jouw speler weer de laadbalk */
  var onGltf = function (g) {
    M.gltf = g; g.animations.forEach(function (a) { M.clips[a.name.toLowerCase()] = a; });
    ['LeftArm', 'RightArm'].forEach(function (n) { var b = findBone(g.scene, n), q = b && b.position.length(); if (q) b.position.multiplyScalar(1 - SwingKleding.SCHOUDER[M.g].in / q); });   /* even breed als bij een echt lichaam */
    g.scene.updateMatrixWorld(true);
    try { SwingKleding.meet(M); } catch (e) { M.kl = null; if (window.console) console.warn('SwingLab kleding', e); }
    var top = findBone(g.scene, 'HeadTop_End'), head = findBone(g.scene, 'Head'), feet = ['LeftToeBase', 'RightToeBase', 'LeftFoot', 'RightFoot'].map(function (n) { return findBone(g.scene, n); }).filter(Boolean);
    if (feet.length && (top || head)) {
      var fy = Math.min.apply(null, feet.map(function (f) { return wpos(f).y; }));
      M.height = Math.max(0.01, top ? (wpos(top).y - fy) : (wpos(head).y - fy) / 0.92); M.footY = fy;
    } else { var box = new THREE.Box3().setFromObject(g.scene); M.height = (box.max.y - box.min.y) || 1.8; M.footY = box.min.y; }
    // plek voor het logo: linkerborst van het shirt (in de rusthouding), vastgemaakt aan het borstbeen van het skelet
    try {
      var sp2 = findBone(g.scene, 'Spine2'), best = null, bestZ = -9, fem = M.g === 'v';
      if (sp2) {
        var sy0 = wpos(sp2).y, v = new THREE.Vector3(), nv = new THREE.Vector3();
        g.scene.traverse(function (o) {
          if (!o.isMesh || !/tee$|tank top|top$|shirt$|jersey|singlet/i.test(o.material.name || '')) return;
          var pa = o.geometry.attributes.position, na = o.geometry.attributes.normal;
          if (o.isSkinnedMesh && o.skeleton) o.skeleton.update();
          for (var i = 0; i < pa.count; i++) {
            // echte plaats van het punt: via het skelet (de punten zijn gecomprimeerd en in de rusthouding van de botten opgeslagen)
            if (o.isSkinnedMesh && o.boneTransform) { v.fromBufferAttribute(pa, i); o.boneTransform(i, v); v.applyMatrix4(o.matrixWorld); }
            else v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld);
            var dy = v.y - sy0;
            if (dy < (fem ? 0.10 : 0.03) || dy > (fem ? 0.17 : 0.12) || v.x < 0.055 || v.x > 0.10) continue;
            if (v.z > bestZ) { bestZ = v.z; best = v.clone(); M.logoN = new THREE.Vector3(0, 0, 1); }
          }
        });
        if (best) { var inv = new THREE.Matrix4().copy(sp2.matrixWorld).invert(), nrm = (M.logoN || new THREE.Vector3(0, 0, 1)); nrm.z = Math.max(nrm.z, 0.6); nrm.normalize();
          M.logo = { pos: best.clone().addScaledVector(nrm, 0.004).applyMatrix4(inv), n: nrm.clone().transformDirection(inv), up: new THREE.Vector3(0, 1, 0).transformDirection(inv) }; }
      }
    } catch (e) {}
    try { measureShirtUV(M); } catch (e) { if (window.console) console.warn('SwingLab shirt', e); }
    M.ready = true; CHAR.ready = true; modelKlaar();
  };
  var onFail = function (e) { M.failed = true; M.opnieuw = performance.now() + 15000;   /* versie 181: niet elk beeldje opnieuw proberen */ M.loading = false; modelKlaar(); CHAR.failed = Object.keys(PLAYERS3D).every(function (k) { return PLAYERS3D[k].failed; }); if (window.console) console.warn('SwingLab: speler ' + id + ' niet geladen', e); };
  var src = (window.SPELER_GLBS && window.SPELER_GLBS[id]) || M.file;
  if (/^data:/.test(src)) {
    // ingebouwd model (veldenviewer): zelf omzetten naar bytes, zonder netwerkverzoek (gepubliceerde pagina's laten dat niet toe)
    try {
      var bin = atob(src.slice(src.indexOf(',') + 1)), buf = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      // afbeeldingen als gewone afbeelding laden (geen netwerkverzoek, dat blokkeert een gepubliceerde pagina)
      var cib = window.createImageBitmap; try { window.createImageBitmap = undefined; } catch (e2) {}
      try { new THREE.GLTFLoader().parse(SwingPak.open(buf.buffer), '', onGltf, onFail); } finally { try { window.createImageBitmap = cib; } catch (e3) {} }
    } catch (e) { onFail(e); }
  } else SwingPak.laad(src, onGltf, function (e) { M.deel = Math.min(0.98, (e && e.loaded || 0) / 1024 / M.kb); }, onFail);
}
/* versie 146: een stukje van het shirt zelf voor de naam, recht afgesneden, met eigen textuurcoördinaten.
   versie 214 (vraag van Victor): geen logo's van SwingLab en Linkworx meer op de shirts, ook niet bij de ballenkinderen. Alleen de naam op de rug. De logo's staan op de reclameborden */
function measureShirtUV(M) {
  var k = M.kl; if (!k) return; var K = SwingKleding._, sy = k.bot.Spine2.y, fem = M.g === 'v', uit = [];
  var PL = [fem ? [0, sy + 0.05, false, 0.12, 0.034, 'naam'] : [0, sy + 0.185, false, 0.13, 0.036, 'naam']];
  k.shirt.forEach(function (D) {
    PL.forEach(function (q) {
      var x0 = q[0], y0 = q[1], voor = q[2], hw = q[3], hh = q[4], q2 = K.snijd(k, D, [function (x) { return x - x0 + hw; }, function (x) { return hw - x + x0; }, function (x, y) { return y - y0 + hh; }, function (x, y) { return hh - y + y0; }], function () { return 0.0007; }, function (i) { return voor ? D.N[i * 3 + 2] > 0.05 : D.N[i * 3 + 2] < -0.05; });
      if (q2.I.length < 6) return; var uv = []; for (var i = 0; i < q2.P.length; i += 3) uv.push(0.5 + (voor ? 1 : -1) * (q2.P[i] - x0) / (2 * hw), 0.5 - (q2.P[i + 1] - y0) / (2 * hh));
      uit.push({ kind: q[5], geo: K.velGeo(q2, uv), hw: hw, hh: hh });
    });
  });
  if (uit.length) M.decals = uit;
}
/* versie 120: alleen de spelersmodellen laden die je echt ziet (elk ongeveer 2 MB), in plaats van alle vier.
   Eerst die van de spelers zelf; bots en coaches delen er samen nog een. Na elke wedstrijd mag er een nieuw model bij, voor de afwisseling. */
var modelRust = 0, modelMax = 2;
function modelKlaar() { modelRust = Object.keys(PLAYERS3D).some(function (k) { var M = PLAYERS3D[k]; return M.loading && !M.ready; }) ? Infinity : performance.now() + 2500; }
function modellenInGebruik() { return Object.keys(PLAYERS3D).filter(function (k) { return PLAYERS3D[k].loading || PLAYERS3D[k].ready; }); }
function voorladen() {
  players.forEach(function (pl) { if (pl.av) loadModel(modelFor(pl.av)); });
  var al = modellenInGebruik(), rest = Object.keys(PLAYERS3D).filter(function (k) { return al.indexOf(k) < 0; });
  /* eerst een man of een vrouw erbij als die er nog niet is: rond het veld staan ze allebei */
  var ander = rest.filter(function (k) { return !al.some(function (a) { return PLAYERS3D[a].g === PLAYERS3D[k].g; }); }); if (al.length && ander.length) rest = ander;
  ander = rest.filter(function (k) { return !al.some(function (a) { return PLAYERS3D[a].dark === PLAYERS3D[k].dark; }); }); if (al.length && ander.length) rest = ander;
  if (al.length < modelMax && rest.length) loadModel(rest[Math.floor(Math.random() * rest.length)]);
}
/* versie 274: kan er nu een man (m) of vrouw (v) als computer meespelen zonder nog een model te laden? */
function botKan(g) { var al = modellenInGebruik(); return al.length < modelMax || al.some(function (k) { return PLAYERS3D[k].g === g; }); }
/* een bot of coach neemt het uiterlijk van een model dat er al is; een echte speler houdt altijd zijn eigen uiterlijk. Versie 274: liefst een model van hetzelfde geslacht, anders past zijn naam niet meer */
function zuinigAv(av) {
  var al = modellenInGebruik(); if (al.length < modelMax || al.indexOf(modelFor(av)) >= 0) return av;
  var zelfde = al.filter(function (k) { return PLAYERS3D[k].g === av.gender; }); if (zelfde.length) al = zelfde;
  var M = PLAYERS3D[al[Math.floor(Math.random() * al.length)]];
  av.gender = M.g; av.skin = M.dark ? (Math.random() < 0.5 ? 's3' : 's4') : ['s0', 's1', 's2'][Math.floor(Math.random() * 3)];
  if (M.g === 'v' && av.hair === 'kaal') av.hair = 'eigen';
  return av;
}
/* huidtint per model: binnen een model kan je de huid lichter of donkerder kiezen */
var SKIN_TINT = { licht: { s5: '#fff3ea', s0: '#ffffff', s1: '#f0dac8', s2: '#d6b193', s3: '#a97c5d', s4: '#7d583f' }, donker: { s5: '#ffffff', s0: '#ffffff', s1: '#ffffff', s2: '#ffffff', s3: '#ffffff', s4: '#c4a999' } };
var BONE = { hips: 'Hips', spine1: 'Spine1', spine2: 'Spine2', neck: 'Neck', head: 'Head', rArm: 'RightArm', rFore: 'RightForeArm', rHand: 'RightHand', lArm: 'LeftArm', lFore: 'LeftForeArm', lHand: 'LeftHand',
  lUp: 'LeftUpLeg', lLeg: 'LeftLeg', lFoot: 'LeftFoot', lToe: 'LeftToeBase', rUp: 'RightUpLeg', rLeg: 'RightLeg', rFoot: 'RightFoot', rToe: 'RightToeBase',
  spine0: 'Spine', lSh: 'LeftShoulder', rSh: 'RightShoulder' };
function findBone(root, name) {
  var f = null;
  root.traverse(function (o) { if (!f && o.isBone && (o.name === 'mixamorig:' + name || o.name === 'mixamorig' + name || o.name === name || /[:_]/.test(o.name) && o.name.split(/[:_]/).pop() === name)) f = o; });
  return f;
}
/* versie 231: de stof van een nieuwe speler klaarzetten duurt de allereerste keer even: dat telt niet als een trage laptop (anders wordt het beeld voorgoed lichter gemaakt) */
function stofRust() { modelRust = Math.max(modelRust, performance.now() + 4000); }
/* versie 268: elk kledingstuk kreeg bij het kopieren zijn eigen skelet, terwijl het dezelfde botten zijn. Dan rekent de computer 12 tot 16 keer hetzelfde uit per speler (een kwart van alle tijd op een trage laptop). Nu delen ze er een */
/* versie 268: three.js rekent elke plaats in de wereld opnieuw uit, ook als er niets bewoog. Bij een speler met 80 botten die per beeld tientallen keren bijgestuurd wordt, is dat het meeste werk van een beeld.
   Nu kijkt elk ding eerst of het zelf of zijn ouder veranderd is (_tqs = plaats, draaiing en maat van de vorige keer, _n = hoe vaak zijn plaats in de wereld veranderde). De uitkomst is tot op het cijfer dezelfde. */
function snelleMatrix() {
  var P = THREE.Object3D.prototype, vk = new THREE.Vector3(), vs = new THREE.Vector3(); if (P._snel) return; P._snel = true;
  function wereld(o, dwing) {
    var p = o.parent, l = false;
    if (o.matrixAutoUpdate) {
      var c = o._tqs, a = o.position, q = o.quaternion, s = o.scale; if (!c) c = o._tqs = new Float64Array(10).fill(NaN);
      if (c[3] !== q._x || c[4] !== q._y || c[5] !== q._z || c[6] !== q._w || c[0] !== a.x || c[1] !== a.y || c[2] !== a.z || c[7] !== s.x || c[8] !== s.y || c[9] !== s.z) {
        c[0] = a.x; c[1] = a.y; c[2] = a.z; c[3] = q._x; c[4] = q._y; c[5] = q._z; c[6] = q._w; c[7] = s.x; c[8] = s.y; c[9] = s.z; o.matrix.compose(a, q, s); l = true;
      }
    } else l = dwing || o.matrixWorldNeedsUpdate;
    o.matrixWorldNeedsUpdate = false;
    if (p === null) { if (l || o._n === undefined || o._pp) { o.matrixWorld.copy(o.matrix); o._pp = null; o._n = (o._n || 0) + 1; } }
    else if (l || o._pp !== p || o._pn !== p._n || p._n === undefined) { o.matrixWorld.multiplyMatrices(p.matrixWorld, o.matrix); o._pp = p; o._pn = p._n; o._n = (o._n || 0) + 1; }
  }
  P.updateMatrixWorld = function (f) { wereld(this, f); for (var k = this.children, i = 0, n = k.length; i < n; i++) if (f || k[i].matrixWorldAutoUpdate) k[i].updateMatrixWorld(true); };
  P.updateWorldMatrix = function (op, neer) {
    var p = this.parent; if (op === true && p !== null && p.matrixWorldAutoUpdate === true) p.updateWorldMatrix(true, false);
    wereld(this, true); if (neer === true) for (var k = this.children, i = 0, n = k.length; i < n; i++) if (k[i].matrixWorldAutoUpdate === true) k[i].updateWorldMatrix(false, true);
  };
  /* hoek: zoals getWorldQuaternion, maar de ouders staan al juist */
  P.getWorldQuaternion = function (t) { this.updateWorldMatrix(true, false); return this.hoek(t); };
  P.hoek = function (t) { wereld(this, true); if (!this._wq || this._qn !== this._n) { this.matrixWorld.decompose(vk, this._wq || (this._wq = new THREE.Quaternion()), vs); this._qn = this._n; } return t.copy(this._wq); };
}
/* versie 268: stukken die nooit los van elkaar bewegen en precies dezelfde stof hebben, worden een stuk. Dat ziet er gelijk uit en scheelt tekenwerk (racket 13 → 6, glas van de kooi 15 → 2) */
function voegSamen(g, welke) {
  if (window.GEENVOEG) return g; var S = {}, inv = new THREE.Matrix4(), M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3(); g.updateMatrixWorld(true); inv.copy(g.matrixWorld).invert();
  g.traverse(function (o) { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !o.children.length && !o.geometry.morphAttributes.position && (!welke || welke(o))) { var k = o.material.uuid + o.renderOrder + o.castShadow + o.receiveShadow; (S[k] = S[k] || []).push(o); } });
  Object.keys(S).forEach(function (k) {
    var l = S[k]; if (l.length < 2) return; var m = l[0].material, wat = ['position'], P = {}, idx = [], nu = 0; if (l[0].geometry.attributes.normal) wat.push('normal'); if (['map', 'bumpMap', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap'].some(function (q) { return m[q]; })) wat.push('uv'); if (m.vertexColors) wat.push('color');
    if (!l.every(function (o) { return wat.every(function (a) { return o.geometry.attributes[a]; }); })) return; wat.forEach(function (a) { P[a] = []; });
    l.forEach(function (o) {
      var a = o.geometry.attributes, X = o.geometry.index, n = a.position.count, i, om; M.multiplyMatrices(inv, o.matrixWorld); N.getNormalMatrix(M); om = M.determinant() < 0;
      for (i = 0; i < n; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(M); P.position.push(v.x, v.y, v.z); if (P.normal) { v.fromBufferAttribute(a.normal, i).applyMatrix3(N).normalize(); P.normal.push(v.x, v.y, v.z); } if (P.uv) P.uv.push(a.uv.getX(i), a.uv.getY(i)); if (P.color) P.color.push(a.color.getX(i), a.color.getY(i), a.color.getZ(i)); }
      for (i = 0; i < (X ? X.count : n); i += 3) { var q = [0, 1, 2].map(function (d) { return nu + (X ? X.getX(i + d) : i + d); }); idx.push(q[0], q[om ? 2 : 1], q[om ? 1 : 2]); } nu += n;
    });
    var G = new THREE.BufferGeometry(); wat.forEach(function (a) { G.setAttribute(a, new THREE.Float32BufferAttribute(P[a], a === 'uv' ? 2 : 3)); }); G.setIndex(idx);
    var een = new THREE.Mesh(G, m); een.castShadow = l[0].castShadow; een.receiveShadow = l[0].receiveShadow; een.renderOrder = l[0].renderOrder; een.frustumCulled = l[0].frustumCulled; g.add(een); l.forEach(function (o) { o.parent.remove(o); o.geometry.dispose(); });
  });
  return g;
}
/* versie 268: een speler heeft ruim 20 stukken en een racket 14, en elk stuk werd voor elke lamp apart in de schaduw getekend: 290 van de 490 tekeningen per beeld.
   Voor de schaduw telt alleen de vorm, dus maken we daar één geheel van (per kant van de stof). Het is precies dezelfde schaduw. Verandert er iets aan kleren, haar of racket (som), dan wordt het geheel opnieuw gemaakt.
   Wat gaatjes heeft (blad van het racket met alphaTest) of zelf beweegt, blijft apart */
var NEP = null, nepBeurt = 0;
function schaduwWrap(r) {
  var R0 = r.shadowMap.render; NEP = new THREE.Object3D();
  r.shadowMap.render = function (lampen, scene, cam) {
    if (!G3 || scene !== G3.scene || !lampen.length || (!r.shadowMap.autoUpdate && !r.shadowMap.needsUpdate) || window.GEENNEP) return R0.call(this, lampen, scene, cam);
    var l = []; nepBeurt = 1; scene.children.forEach(function (o) { if (!o.visible || o.isLight) return; if (o._sch) { var n = schaduwVan(o); if (n) { l.push.apply(l, n); return; } } l.push(o); });
    NEP.children = l; R0.call(this, lampen, NEP, cam); NEP.children = [];
  };
}
function schaduwSom(o, n) {
  if (!o.visible) return n;
  if (o.isMesh && o.castShadow) { var m = o.material, e = o.matrix.elements; n = (Math.imul(n, 31) + o.id * 131 + o.geometry.id * 7 + (m.shadowSide == null ? 5 : m.shadowSide) + m.side * 3 + (m.alphaTest > 0 ? 9 : 0) + (o.isSkinnedMesh || o.matrixAutoUpdate ? 0 : Math.round((e[0] + e[12] * 3 + e[13] * 5 + e[14] * 7) * 9999))) | 0; }
  for (var i = 0, c = o.children; i < c.length; i++) n = schaduwSom(c[i], n);
  return n;
}
function schaduwVan(o) {
  var S = o._sch, som = schaduwSom(o, 7); if (S.l && S.som === som) return S.l;
  if (S.nu !== som) { S.nu = som; S.rust = 0; } if (++S.rust < 3 || !nepBeurt) return null; nepBeurt = 0;
  schaduwWeg(o); try { S.l = schaduwMaak(o); S.som = som; } catch (e) { S.l = [o]; S.som = som; if (window.console) console.warn('SwingLab schaduw', e); }
  return S.l;
}
function schaduwWeg(o) { if (o._sch && o._sch.l) { o._sch.l.forEach(function (m) { if (m._nep) m.geometry.dispose(); }); o._sch.l = null; } }
function schaduwMaak(o) {
  var los = [], G = {}, v = new THREE.Vector3(), M = new THREE.Matrix4(), kant = [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide], hoofd = null;
  o.traverse(function (m) { if (!hoofd && m.isSkinnedMesh) hoofd = m.skeleton; }); o.updateMatrixWorld(true);
  function erbij(m) {
    var a = m.material, g = m.geometry; if (Array.isArray(a) || m.userData.leeft || a.alphaTest > 0 || a.alphaMap || m.customDepthMaterial || m.isInstancedMesh || g.morphAttributes.position || a.visible === false) return false;
    var bot = -1, sk = hoofd;
    if (m.isSkinnedMesh) { sk = m.skeleton; M.copy(m.bindMatrix); }
    else if (hoofd) { bot = hoofd.bones.indexOf(m.parent); if (bot < 0 || m.matrixAutoUpdate) return false; M.copy(hoofd.boneInverses[bot]).invert().multiply(m.matrix); }
    else M.copy(o.matrixWorld).invert().multiply(m.matrixWorld);
    var side = a.shadowSide != null ? a.shadowSide : kant[a.side], k = (sk ? sk.uuid : '') + side, D = G[k] || (G[k] = { sk: sk, side: side, p: [], i: [], b: [], w: [] }), P = g.attributes.position, X = g.index, B = g.attributes.skinIndex, W2 = g.attributes.skinWeight, nieuw = {}, draai = M.determinant() < 0;
    var n = X ? X.count : P.count, van = Math.max(0, g.drawRange.start), tot = Math.min(n, van + (isFinite(g.drawRange.count) ? g.drawRange.count : n)), j, q, d, h = [0, 0, 0];
    for (j = van; j + 2 < tot; j += 3) {
      for (d = 0; d < 3; d++) {
        q = X ? X.getX(j + d) : j + d;
        if (nieuw[q] === undefined) {
          nieuw[q] = D.p.length / 3; v.fromBufferAttribute(P, q).applyMatrix4(M); D.p.push(v.x, v.y, v.z);
          if (sk) { if (bot >= 0) { D.b.push(bot, 0, 0, 0); D.w.push(1, 0, 0, 0); } else { D.b.push(B.getX(q), B.getY(q), B.getZ(q), B.getW(q)); D.w.push(W2.getX(q), W2.getY(q), W2.getZ(q), W2.getW(q)); } }
        }
        h[d] = nieuw[q];
      }
      if (draai) D.i.push(h[0], h[2], h[1]); else D.i.push(h[0], h[1], h[2]);
    }
    return true;
  }
  (function loop(m) { if (!m.visible) return; if (m.isMesh && m.castShadow && !erbij(m)) los.push(m); m.children.slice().forEach(loop); })(o);
  Object.keys(G).forEach(function (k) {
    var D = G[k], g = new THREE.BufferGeometry(), mt = new THREE.MeshBasicMaterial({ side: D.side }); mt.shadowSide = D.side;
    g.setAttribute('position', new THREE.Float32BufferAttribute(D.p, 3)); g.setIndex(D.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(D.i, 1) : new THREE.Uint16BufferAttribute(D.i, 1));
    if (D.sk) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(D.b, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(D.w, 4)); }
    var m = D.sk ? new THREE.SkinnedMesh(g, mt) : new THREE.Mesh(g, mt); m.castShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m._nep = true;
    if (D.sk) { m.skeleton = D.sk; m.bindMatrix.identity(); m.bindMatrixInverse.identity(); } else m.matrixWorld = o.matrixWorld;
    los.push(m);
  });
  return los;
}
function deelSkelet(model) {
  var l = []; model.traverse(function (o) {
    if (!o.isSkinnedMesh) return; var s = o.skeleton, z = l.filter(function (q) { return q.bones.length === s.bones.length && q.bones.every(function (b, i) { if (b !== s.bones[i]) return false; var x = q.boneInverses[i].elements, y = s.boneInverses[i].elements; for (var j = 0; j < 16; j++) if (Math.abs(x[j] - y[j]) > 1e-5) return false; return true; }); })[0];
    if (z) o.skeleton = z; else l.push(s);
  });
  model.traverse(function (o) { if (o.isBone) o.quaternion._onChange(function () {}); });   /* niemand leest de hoeken (rotation) van een bot, dus die hoeven niet telkens mee berekend te worden */
}
function makeRigged(av) {
  var id = modelFor(av), M = PLAYERS3D[id]; if (!M || !M.ready) return null;
  if (!M.gedeeld) { M.gedeeld = true; M.gltf.scene.traverse(function (o) { if (o.geometry) o.geometry.userData.gedeeld = true; }); }
  var model = THREE.SkeletonUtils.clone(M.gltf.scene), root = new THREE.Group(); deelSkelet(model);
  var sc = 1.84 / M.height; model.scale.setScalar(sc); model.position.y = -(M.footY || 0) * sc + 0.05; root.add(model);
  var mats = [], cat = { shirt: [], boord: [], bottom: [], band: [], shoes: [], zool: [], hair: [], hairMesh: [], skin: [] };
  model.traverse(function (o) {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    var list = [].concat(o.material).map(function (m0) {
      var m = m0.clone(), n = m.name || ''; m.userData.map0 = m.map; m.userData.r0 = m.roughness; mats.push(m);
      if (/jersey number/i.test(n) || /^skin details$/i.test(n) || /drawstring|elastic waistband|gathered stitching/i.test(n)) { o.visible = false; o.userData.hideAlways = true; }   /* versie 144: dat laagje maakte het haar van de donkere man wit. Versie 280: bij iedereen weg, het tekende een zwart haakje in de mondhoek */
      else if (/collar|cuffs/i.test(n)) cat.boord.push(m);
      else if (/waistband|gathered/i.test(n)) cat.band.push(m);
      else if (/midsole|outsole|laces/i.test(n)) cat.zool.push(m);
      else if (/^skin$/i.test(n)) cat.skin.push(m);
      else if (/hair|buzz|braid|afro|cornrow|mohawk/i.test(n)) { cat.hair.push(m); cat.hairMesh.push(o); }
      else if (/sneaker leather/i.test(n)) cat.shoes.push(m);
      else if (/shorts fabric|mini skirt$|skirt$|legging|pants/i.test(n)) cat.bottom.push(m);
      else if (/tee$|tank top|top$|shirt$|jersey|singlet/i.test(n)) cat.shirt.push(m);
      return m;
    });
    o.material = Array.isArray(o.material) ? list : list[0];
  });
  cat.shirt.concat(cat.boord, cat.bottom).forEach(function (m) { m.side = THREE.DoubleSide; m.shadowSide = cat.bottom.indexOf(m) < 0 ? THREE.BackSide : THREE.DoubleSide; });   /* stof heeft ook een binnenkant: anders kijk je door de hals of de mouw heen */
  if (window.SwingGezicht && !window.GEENGEZICHT) model.traverse(function (o) { if (o.isSkinnedMesh && /^eyes$/i.test([].concat(o.material)[0].name)) SwingGezicht.oog([].concat(o.material)[0], id); });   /* versie 279: heldere ogen */
  if (M.kl) { cat.shirt.forEach(function (m) { SwingKleding.stof(m, M.kl, 'shirt'); }); cat.boord.forEach(function (m) { SwingKleding.stof(m, M.kl, 'boord'); }); cat.bottom.forEach(function (m) { SwingKleding.stof(m, M.kl, 'broek'); }); cat.shoes.forEach(function (m) { SwingKleding.stof(m, M.kl, 'schoen'); }); cat.hair.forEach(function (m) { SwingKleding.haar(m); }); if (M.kl.g === 'v') cat.skin.forEach(function (m) { SwingKleding.broekje(m, M.kl); }); }
  if (window.SwingGezicht && !window.GEENGEZICHT) cat.skin.forEach(function (m) { SwingGezicht.huid(m, id); });
  var B = {}; Object.keys(BONE).forEach(function (k) { B[k] = findBone(model, BONE[k]); });
  var base = {}; ['lArm', 'rArm', 'lUp', 'rUp'].forEach(function (k) { if (B[k]) base[k] = B[k].position.clone(); });
  // vingers per hand, met hun rusthouding (om elk beeld opnieuw te kunnen sluiten)
  var fing = {}, rest = [];
  ['Left', 'Right'].forEach(function (sd) {
    var get = function (n) { var b = findBone(model, sd + 'Hand' + n); if (b) rest.push([b, b.quaternion.clone()]); return b; };
    var hand = findBone(model, sd + 'Hand'); if (!hand) return;
    var chain = function (n) { return [1, 2, 3, 4].map(function (i) { return get(n + i); }); };
    fing[sd === 'Left' ? 'L' : 'R'] = { hand: hand, thumb: chain('Thumb'), fingers: ['Index', 'Middle', 'Ring', 'Pinky'].map(chain) };
  });
  model.traverse(function (o) { if (o.isBone && /(Hand(Thumb|Index|Middle|Ring|Pinky)1|UpLeg)$/.test(o.name)) o.visible = false; });   /* versie 268: aan vingers en benen hangt niets om te tekenen, dus die botten hoeft de tekenaar niet af te lopen */
  var mixer = new THREE.AnimationMixer(model), act = {};
  ['idle', 'walk', 'run'].forEach(function (n) { if (M.clips[n]) { var a = mixer.clipAction(M.clips[n]); a.play(); a.setEffectiveWeight(n === 'idle' ? 1 : 0); act[n] = a; } });
  root._sch = {}; G3.scene.add(root);
  // van de zelfgebouwde kleding houden we alleen de accessoires over (pet, zonneklep, zweetband, bril, kroon, oorbellen)
  var cloth = makeHuman3D(), P = cloth.P, keep = [];   // de extra's zitten nu vast aan het echte hoofd (makeHeadAcc)
  Object.keys(P).forEach(function (k) { [].concat(P[k]).forEach(function (m) { if (keep.indexOf(m) < 0) { m.visible = false; m.userData.off = true; } }); });
  var decals = [];
  var skel = null, thuis = null; model.traverse(function (o) { if (o.isSkinnedMesh && !skel) { skel = o.skeleton; thuis = o.parent; } });
  if (M.decals && skel) M.decals.forEach(function (d) {
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(cv.width * d.hh / d.hw);
    var tx = new THREE.CanvasTexture(cv); tx.flipY = false; tx.encoding = THREE.sRGBEncoding; tx.anisotropy = 8; tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping;
    var mt = new THREE.MeshStandardMaterial({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.12, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false });
    var dm = new THREE.SkinnedMesh(d.geo, mt); thuis.add(dm); dm.bind(skel, new THREE.Matrix4()); dm.frustumCulled = false; dm.renderOrder = 3; dm.castShadow = false; dm.receiveShadow = true;
    decals.push({ kind: d.kind, mesh: dm, cv: cv, tex: tx, hw: d.hw, hh: d.hh });
  });
  return { decals: decals, skel: skel, thuis: thuis, kl: M.kl, rig: true, real: true, modelId: id, g: root, model: model, B: B, base: base, fing: fing, fingRest: rest, sc0: sc, py0: -(M.footY || 0) * sc, mixer: mixer, act: act, mats: mats, cat: cat, cloth: cloth, paint: null, wi: 1, ww: 0, wr: 0, racket: null, racketSport: null, avKey: '' };
}
/* kleuren op het echte model: shirt, broek of rokje, schoenen, haar en huid */
function shirtLogoTex() {
  return canvasTex('shirtlogo' + SL_V, 128, 128, function (c, w) { c.clearRect(0, 0, w, w); drawSL(c, 8, 8, w - 16); });
}
var LOGO_IMG = { wit: null, kleur: null };
function logoImg(kind) {
  if (!LOGO_IMG[kind]) { var im = new Image(); im.onload = function () { im.ok = true; LOGO_IMG.v = (LOGO_IMG.v || 0) + 1; if (kind === 'kleur') { envCache.key = ''; if (G3 && G3.arena) G3.arena.key = ''; if (G3) G3.stadKey = ''; refreshScreen(); } }; im.src = window['SWINGLAB_LOGO_' + kind.toUpperCase()] || ('linkworx-' + kind + '.png'); LOGO_IMG[kind] = im; }
  return LOGO_IMG[kind];
}
function lumOf(hex) { var c = new THREE.Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; }
/* de spelersnaam op de rug */
/* versie 166: op een shirt met een patroon krijgt alles een rand in de tegenkleur, zodat het leesbaar blijft */
var VEL = null;
function metRand(c, W, Hh, kleur, teken) {
  if (!kleur) { teken(c); return; }
  if (!VEL) VEL = document.createElement('canvas'); VEL.width = W; VEL.height = Hh; var x = VEL.getContext('2d'), r = W * 0.0095, i; teken(x);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = kleur; x.fillRect(0, 0, W, Hh); x.globalCompositeOperation = 'source-over';
  for (i = 0; i < 16; i++) c.drawImage(VEL, Math.cos(i * Math.PI / 8) * r, Math.sin(i * Math.PI / 8) * r);
  teken(c);
}
function paintDecals(H3, av, shirtCol, druk) {
  if (!H3.decals) return;
  // witte letters op zwart, camouflage, goud, regenboog en andere donkere shirts; anders donkere
  var darkText = lumOf(shirtCol) >= 0.42, rand = !druk ? null : darkText ? '#ffffff' : '#14171d';
  H3.decals.forEach(function (d) {
    var W = d.cv.width, Hh = d.cv.height, c0 = d.cv.getContext('2d'); c0.clearRect(0, 0, W, Hh); metRand(c0, W, Hh, rand, function (c) {
    if (H3.shirtName) {
      var txt = String(H3.shirtName).toUpperCase(), fs = Hh * 0.72; if (txt.length > 12) txt = txt.split(/[\s-]/)[0].slice(0, 16);   /* Christophe-Alexander = CHRISTOPHE */
      c.font = '800 ' + fs + 'px "Barlow Condensed", system-ui, Arial, sans-serif'; var tw = c.measureText(txt).width, sx = Math.min(1, W * 0.9 / tw);
      c.save(); c.translate(W / 2, Hh / 2); c.scale(sx, 1); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = darkText ? '#0b1f3a' : '#ffffff'; c.fillText(txt, 0, 0); c.restore();
    }
    });
    d.tex.needsUpdate = true; d.mesh.visible = true;
  });
}
/* versie 234: de meeste kapsels groeien nu op het hoofd zelf (kapsel3d.js); enkel deze komen nog uit een bestand */
var HAIR_EXTRA = { m: {}, v: { lang: 'long01', vlecht: 'braid01' } };
var BEARD_EXTRA = { sik: 'goatee', kort: 'short_beard', vol: 'full_beard' };
var EXTRA_GLB = {};
function extraGLB(file) {
  var e = EXTRA_GLB[file]; if (e && !(e.failed && performance.now() > e.opnieuw)) return e;   /* versie 244: mislukt (even geen internet)? Na 15 seconden opnieuw, vroeger bleef ze de hele tijd kaal */
  e = EXTRA_GLB[file] = { ready: false, failed: false, scene: null, naam: file, opnieuw: 0 };
  try {
    var done = function (g) { e.scene = g.scene; e.ready = true; }, fail = function () { e.failed = true; e.opnieuw = performance.now() + 15000; };
    var uri = window.SWINGLAB_EXTRA && window.SWINGLAB_EXTRA[file];
    if (uri) { var bin = atob(uri.split(',')[1]), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); new THREE.GLTFLoader().parse(SwingPak.open(arr.buffer), '', done, fail); }
    else SwingPak.laad('speler3d/' + file, done, undefined, fail);
  } catch (err) { fail(); }
  return e;
}
/* kapsel of baard uit een los bestand op het skelet van deze speler zetten */
function syncHairExtras(H3, av) {
  var g = PLAYERS3D[H3.modelId].g, hs = HAIR_EXTRA[g] && HAIR_EXTRA[g][av.hair], bd = g === 'm' && BEARD_EXTRA[av.beard];
  var files = []; if (hs) files.push('haar-' + g + '-' + hs + '.glb'); if (bd) files.push('baard-m-' + bd + '.glb');
  var all = files.map(extraGLB), mis = all.some(function (e) { return e.failed; });
  var eigenMaak = H3.kl && SwingKapsel.heeft(g, av.hair) ? av.hair : SwingKapsel.ONDER[av.hair] && H3.kl && !H3.kl.donker ? 'onder' : '', key = files.join('|') + '|' + eigenMaak + '|' + av.hairCol + (mis ? '|mis' : '');
  H3.cat.hairMesh.forEach(function (o) { o.visible = av.hair === 'eigen' || (!!hs && !all[0].ready); });   /* zolang het kapsel er niet is: haar eigen haar, nooit kaal */
  if (H3.extraKey === key) return;
  if (all.some(function (e) { return !e.ready && !e.failed; })) return;          // nog aan het laden: volgende keer opnieuw
  (H3.extraMeshes || []).forEach(function (m) { if (m.parent) m.parent.remove(m); m.material.dispose(); if (m.skeleton) m.skeleton.dispose(); });
  H3.extraMeshes = []; H3.extraKey = key;
  var bones = {}, parent = null; H3.model.traverse(function (o) { if (o.isBone) bones[o.name] = o; if (o.isSkinnedMesh && !parent) parent = o.parent; });
  var hc = AVC.hairCol[av.hairCol] || '#5a3a22';
  if (eigenMaak && H3.B.head) try {
    if (eigenMaak === 'onder') H3.cat.hairMesh.forEach(function (o) { var j = o.isSkinnedMesh ? o.skeleton.bones.indexOf(H3.B.head) : -1; if (j >= 0) SwingKapsel.til(H3.kl, o.geometry, H3.kl.inv.Head.clone().invert().multiply(o.skeleton.boneInverses[j]).multiply(o.bindMatrix)); });
    SwingKapsel.maak(H3.kl, eigenMaak, !STUDIO).forEach(function (q) { var mat = q[1](), m = new THREE.Mesh(q[0], mat); mat.color.set(hc); m.matrixAutoUpdate = false; m.matrix.copy(H3.kl.inv.Head); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.userData.rust = new THREE.Matrix4(); m.userData.baard = false; H3.B.head.add(m); H3.extraMeshes.push(m); });
  } catch (e) { if (window.console) console.warn('SwingLab kapsel', av.hair, e); }
  all.forEach(function (e) {
    if (!e.ready) return;
    e.scene.traverse(function (o) {
      if (!o.isSkinnedMesh) return;
      var bs = o.skeleton.bones.map(function (b) { return bones[b.name]; }); if (bs.some(function (b) { return !b; })) return;
      var sk = new THREE.Skeleton(bs, o.skeleton.boneInverses.map(function (m) { return m.clone(); }));
      /* donkere vrouw: haar haar op haar hoofd zelf stak door een los kapsel. Dat kapsel daarom een tikje ruimer */
      if (H3.kl && H3.kl.donker && g === 'v') bs.forEach(function (b, j) { if (b !== H3.B.head) return; var c = new THREE.Vector3(0, H3.kl.kop.oy, H3.kl.kop.oog.z - 0.07).applyMatrix4(H3.kl.inv.Head), s = 1.065; sk.boneInverses[j].premultiply(new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).scale(new THREE.Vector3(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z))); });
      var mat = o.material.clone(); tintHair(mat, hc);
      var m = new THREE.SkinnedMesh(o.geometry, mat); m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
      m.bind(sk, o.bindMatrix.clone()); m.frustumCulled = false; m.castShadow = true; m.userData.baard = /beard|goatee/i.test(e.naam || '');
      /* van de maten van dit bestand naar die van het lichaam (nodig om haar onder een hoed weg te laten) */
      if (H3.kl) bs.forEach(function (b, j) { if (b === H3.B.head) m.userData.rust = H3.kl.inv.Head.clone().invert().multiply(sk.boneInverses[j]).multiply(o.bindMatrix); });
      if (m.userData.baard && m.userData.rust && window.SwingGezicht) m.geometry = SwingGezicht.mee(H3.kl, o.geometry, m.userData.rust);   /* versie 279: de baard volgt de kin en de mond */
      if (hs && m.userData.rust) m.geometry = SwingKapsel.pony(H3.kl, hs, o.geometry, m.userData.rust);   /* versie 234: de pony van de vlecht hing voor een oog */
      (parent || H3.model).add(m); H3.extraMeshes.push(m);
    });
  });
}
/* de kleur loopt door onder de doorzichtige randen: anders krijgt elk lokje een donker randje */
function haarRand(tex) {
  var t = tex; tex.userData = tex.userData || {};
  try {
    var img = tex.image, w = img.width, h = img.height, cv = document.createElement('canvas'); cv.width = w; cv.height = h; var c = cv.getContext('2d'); c.drawImage(img, 0, 0);
    var p = new Uint8Array(c.getImageData(0, 0, w, h).data.buffer), i, s = 0, n = 0; for (i = 0; i < p.length; i += 4) if (p[i + 3] > 127) { s += p[i]; n++; }
    s = Math.round(s / Math.max(1, n)); for (i = 0; i < p.length; i += 4) if (p[i + 3] < 128) { var a = p[i + 3] / 128, v = p[i + 3] > 30 ? Math.round(s + (p[i] - s) * a) : s; p[i] = p[i + 1] = p[i + 2] = v; }
    t = new THREE.DataTexture(p, w, h, THREE.RGBAFormat); t.flipY = tex.flipY; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.encoding = tex.encoding; t.anisotropy = 4; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  } catch (e) { t = tex; }
  tex.userData.light = t; return t;
}
/* van een (donkere) haartextuur een lichte grijze maken: lokken en doorschijnende randen blijven, elke haarkleur werkt dan echt */
function lightHairMap(tex) {
  if (!tex || !tex.image) return tex;
  if (tex.userData && tex.userData.light) return tex.userData.light;
  if (tex.name === 'haar-klaar') return haarRand(tex);   /* versie 224: de kaart zit al klaar in het bestand */
  try {
    var img = tex.image, w = Math.min(512, img.width || 512), hh = Math.min(512, img.height || 512), cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
    var c = cv.getContext('2d'); c.drawImage(img, 0, 0, w, hh); var d = c.getImageData(0, 0, w, hh), px = d.data, lo = 255, hi = 0, i;
    for (i = 0; i < px.length; i += 4) if (px[i + 3] > 40) { var l = 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2]; if (l < lo) lo = l; if (l > hi) hi = l; }
    var rng = Math.max(8, hi - lo);
    for (i = 0; i < px.length; i += 4) { var l2 = 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2], v = Math.round(255 * (0.55 + 0.45 * (l2 - lo) / rng)); px[i] = px[i + 1] = px[i + 2] = v; }
    c.putImageData(d, 0, 0);
    var t = new THREE.CanvasTexture(cv); t.flipY = tex.flipY; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.encoding = tex.encoding; t.anisotropy = 4;
    tex.userData = tex.userData || {}; tex.userData.light = t; return t;
  } catch (e) { return tex; }
}
function tintHair(m, col) {
  if (!m.userData.hairMap0) m.userData.hairMap0 = m.map || null;
  if (m.userData.hairMap0) { var lt = lightHairMap(m.userData.hairMap0); if (m.map !== lt) { m.map = lt; m.needsUpdate = true; } }
  m.color.set(col);
}
/* het SwingLab-teken zonder wit vlak: de S in wit of zwart, het balletje in zijn eigen kleur */
var SL_TK = {};
function slTeken(wit) {
  var s = (wit ? 'w' : 'z') + SL_V; if (SL_TK[s]) return SL_TK[s]; if (!SL_V) return null;
  var c = document.createElement('canvas'); c.width = c.height = 384; var x = c.getContext('2d'); x.drawImage(SL_LOGO, 0, 0, 384, 384); var d = x.getImageData(0, 0, 384, 384), p = d.data;
  for (var i = 0; i < p.length; i += 4) {
    var hi = Math.max(p[i], p[i + 1], p[i + 2]), lo = Math.min(p[i], p[i + 1], p[i + 2]), bal = clamp((hi - lo - 50) / 50, 0, 1), a = clamp((165 - (p[i] + p[i + 1] + p[i + 2]) / 3) / 60, 0, 1), k = wit ? 255 : 18;
    p[i + 3] = 255 * Math.max(bal, a); if (bal < 1) { p[i] = p[i] * bal + k * (1 - bal); p[i + 1] = p[i + 1] * bal + k * (1 - bal); p[i + 2] = p[i + 2] * bal + (wit ? 255 : 24) * (1 - bal); }
  }
  x.putImageData(d, 0, 0); return (SL_TK[s] = c);
}
/* versie 146: alle kleding op één plek. p = patroon, k = kleuren, logo = kleur die telt voor een wit of donker logo */
function kledij(av, sport) {
  var sc = SPORT_HEX[sport], w = '#f4f4f4', z = '#16181d', donker = '#' + new THREE.Color(sc).multiplyScalar(0.42).getHexString();
  var EF = { sport: sc, wit: w, zwart: '#1d1f24', navy: '#1d2a4a', rood: '#c43b3b', groen: '#2f7d4a', oranje: '#e07a2a', roze: '#ff5fa2', paars: '#6a3fc8', lichtblauw: '#8ec5f2', geel: '#f3cf3c', bordeaux: '#6d1f33', mint: '#9fdcc2' };
  var SH = {
    streep: { p: 'streep', k: [w, sc] }, hoepels: { p: 'hoepels', k: [sc, w], logo: w }, ruit: { p: 'ruit', k: [w, sc, z] }, stippen: { p: 'stippen', k: [sc, w] }, diagonaal: { p: 'diagonaal', k: [sc, w] },
    pro: { p: 'pro', k: [sc, donker], logo: '#222222', boord: donker }, camo: { p: 'camo', k: ['#5b6b3d', '#38452a', '#8a8a5c'], logo: z, boord: '#38452a' }, regenboog: { p: 'regenboog', k: [w], logo: z, boord: w }, raglan: { p: 'raglan', k: [w, sc, z], boord: sc },
    borstband: { p: 'borstband', k: ['#1d2a4a', w, '#c43b3b'], boord: '#c43b3b' }, krijtstreep: { p: 'krijtstreep', k: ['#1d2a4a', '#dfe5f0'], boord: w }, sjerp: { p: 'sjerp', k: [w, sc, z], boord: sc }, helft: { p: 'helft', k: [sc, z, w], logo: z, boord: w },
    verloop: { p: 'verloop', k: [sc, z], logo: z }, bliksem: { p: 'bliksem', k: [z, sc, w], boord: sc }, golven: { p: 'golven', k: ['#0f3b57', '#2f9fbf', '#e8f6f8'], logo: z, boord: '#0f3b57' }, retro: { p: 'retro', k: ['#f3e6cc', '#d9572b', '#e9a92f'], boord: '#7a3a1c' },
    mozaiek: { p: 'mozaiek', k: [z, sc], logo: z, boord: z }, galaxy: { p: 'galaxy', k: ['#1a1036'], logo: z, boord: '#1a1036' }, neon: { p: 'neon', k: ['#121419', '#c6ff3a'], boord: '#c6ff3a' },
    goud: { p: 'goud', k: ['#e2ab2c', '#8f6412'], metaal: 0.55, logo: z, boord: '#8f6412' },
    div_brons: { p: 'divisie', k: ['#b5713a', '#6d3d1c', '#e2ab7c'], metaal: 0.45, logo: z, boord: '#6d3d1c' }, div_zilver: { p: 'divisie', k: ['#a3abb5', '#59616c', '#eef2f6'], metaal: 0.5, boord: '#6d757f' }, div_goud: { p: 'divisie', k: ['#dfa62a', '#8a5f10', '#ffe6a0'], metaal: 0.5, boord: '#8a5f10' },
    div_platina: { p: 'divisie', k: ['#bcd0dd', '#5f87a3', '#ffffff'], metaal: 0.35, boord: '#7d9bb3' }, div_diamant: { p: 'divisie', k: ['#7ad4fb', '#1f7fb5', '#effaff'], metaal: 0.35, boord: '#1f7fb5' }, div_pro: { p: 'divisie', k: ['#191c22', '#d9a521', '#f0cf6a'], logo: z, boord: '#d9a521' }, div_legende: { p: 'divisie', k: ['#5a22b5', '#e2b33a', '#fff0b8'], logo: z, boord: '#e2b33a' }
  };
  var BR = { sport: { k: [sc] }, camo: { p: 'camo', k: ['#5b6b3d', '#38452a', '#8a8a5c'] }, zijstreep: { p: 'zijstreep', k: [z, sc, w] }, wit_streep: { p: 'zijstreep', k: [w, sc, z] }, zoom: { p: 'zoom', k: ['#1d2a4a', '#c43b3b', w] }, verloop: { p: 'verloop', k: [z, sc] }, galaxy: { p: 'galaxy', k: ['#1a1036'] } };
  var SC = { wit: { k: ['#f4f4f4'], onder: '#b9b4aa', veter: '#ffffff', zool: '#dfe2e6' }, zwart: { k: ['#17181b'], veter: '#e9e9e9' }, neon: { k: ['#c6ff3a'], veter: '#16181d', onder: '#16181d' }, goud: { k: ['#e2ab2c'], metaal: 0.55, veter: '#8f6412' }, zilver: { k: ['#c3cad2'], metaal: 0.55, veter: '#6d757f' },
    sport: { k: [sc], veter: '#ffffff' }, tweekleur: { p: 'tweekleur', k: [w, sc], veter: sc, onder: sc }, retro: { p: 'retroschoen', k: ['#f5efdf', '#d9572b', '#2f7d4a'], veter: '#f5efdf', zool: '#efe3c6', onder: '#a9713a' }, galaxy: { p: 'galaxy', k: ['#1a1036'], veter: '#e9b8ff', onder: '#5a22b5' } };
  return { shirt: SH[av.shirt] || { k: [EF[av.shirt] || sc] }, broek: BR[av.shorts] || { k: [AVC.shorts[av.shorts] || '#16181c'] }, schoen: SC[av.shoes] || SwingKleding.SCHOEN[av.shoes] || { k: [AVC.shoes[av.shoes] || '#f4f4f4'], veter: '#ffffff' } };
}
function realLook(H3, av, sport) {

  var C = H3.cat, sc = SPORT_HEX[sport];
  var o = kledij(av, sport), glans = SwingKleding.glans();
  paintDecals(H3, av, o.shirt.logo || o.shirt.k[0], !!o.shirt.p);
  function verf(l, x) { l.forEach(function (m) { if (!m.userData.kl) { m.color.set(x.k[0]); return; } SwingKleding.patroon(m, x.p, x.k[0], x.k[1], x.k[2]); m.map = window.GEENPLOOI ? m.userData.map0 : null; m.color.set('#ffffff'); m.metalness = x.metaal || 0; m.roughness = x.metaal ? 0.34 : m.userData.r0; m.envMap = x.metaal ? glans : null; m.envMapIntensity = 0.65; m.needsUpdate = true; }); }
  verf(C.shirt, o.shirt); verf(C.bottom, o.broek); verf(C.shoes, o.schoen);
  C.boord.forEach(function (m) { var bk = o.shirt.boord || o.shirt.k[0]; if (m.userData.kl) { SwingKleding.patroon(m, '', bk); m.map = null; m.color.set('#ffffff'); } else m.color.set(bk); m.metalness = o.shirt.metaal || 0; m.roughness = o.shirt.metaal ? 0.34 : 0.8; m.envMap = o.shirt.metaal ? glans : null; m.needsUpdate = true; });
  C.skin.forEach(function (m) { if (m.userData.broekje) m.userData.broekje.value.set(o.broek.k[0]).multiplyScalar(0.8); });
  C.band.forEach(function (m) { m.color.set(o.broek.k[0]); m.roughness = 0.9; });
  C.zool.forEach(function (m) { m.color.set(/midsole/i.test(m.name) ? o.schoen.zool || '#f3f3ef' : /laces/i.test(m.name) ? o.schoen.veter || '#f0f0ee' : o.schoen.onder || '#8d8a84'); });
  C.hair.forEach(function (m) { tintHair(m, AVC.hairCol[av.hairCol] || '#5a3a22'); });   // haarkleur werkt nu ook op donker haar
  C.hairMesh.forEach(function (o) { o.visible = av.hair === 'eigen'; });
  var tint = SKIN_TINT[PLAYERS3D[H3.modelId].dark ? 'donker' : 'licht'][av.skin] || '#ffffff';
  var kaal = av.hair === 'kaal' && PLAYERS3D[H3.modelId].dark;
  var helder = STUDIO && STUDIO.solo && PLAYERS3D[H3.modelId].dark ? 1.6 : 1;   /* in Jouw speler: enkel de huid lichter, niet de kleren en het haar */
  C.skin.forEach(function (m) { m.color.set(tint).multiplyScalar(helder); if (PLAYERS3D[H3.modelId].dark) { var hm = kaal ? kaleHuid(m.userData.map0) : m.userData.map0; if (m.map !== hm) { m.map = hm; m.needsUpdate = true; if (m.userData.gez) SwingGezicht.wissel(m, H3.modelId); } } });
}
/* versie 144: bij een donkere huid is kort haar op de hoofdhuid getekend. Voor "Kaal" wordt dat deel van de textuur huidkleur */
function kaleHuid(tex) {
  if (!tex || !tex.image) return tex; tex.userData = tex.userData || {}; if (tex.userData.kaal) return tex.userData.kaal;
  try {
    var img = tex.image, w = img.width || 1024, h = img.height || 1024, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var c = cv.getContext('2d'); c.drawImage(img, 0, 0, w, h);
    var x0 = Math.round(w * 0.63), x1 = Math.round(w * 0.86), y0 = Math.round(h * 0.17), y1 = Math.round(h * 0.86), d = c.getImageData(x0, y0, x1 - x0, y1 - y0), p = d.data, i;
    /* huidkleur van het voorhoofd meten, een tikje donkerder want de schedel vangt meer licht */
    var vh = c.getImageData(Math.round(w * 0.775), Math.round(h * 0.47), Math.round(w * 0.025), Math.round(h * 0.07)).data, k = [0, 0, 0];
    for (i = 0; i < vh.length; i += 4) { k[0] += vh[i]; k[1] += vh[i + 1]; k[2] += vh[i + 2]; }
    k = k.map(function (v) { return v / (vh.length / 4) * 0.86; });
    for (i = 0; i < p.length; i += 4) {
      var x = (i / 4 % d.width) / d.width, f = Math.max(0, Math.min(1, (34 - (p[i] - p[i + 2])) / 18)) * Math.max(0, Math.min(1, (1 - x) / 0.22)), n = ((p[i] + p[i + 1] + p[i + 2]) / 3 - 24) * 0.25;
      p[i] += (k[0] + n - p[i]) * f; p[i + 1] += (k[1] + n - p[i + 1]) * f; p[i + 2] += (k[2] + n - p[i + 2]) * f;
    }
    c.putImageData(d, x0, y0);
    var t = new THREE.CanvasTexture(cv); t.flipY = tex.flipY; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.encoding = tex.encoding; t.anisotropy = tex.anisotropy; t.userData.gedeeld = true;
    tex.userData.kaal = t; return t;
  } catch (e) { return tex; }
}
/* lichaamsbouw toepassen op het skelet: na elke animatiestap, zodat het tijdens het bewegen klopt */
function applyBody(H3, b) {
  var B = H3.B, base = H3.base; if (!base) return;
  var hs = b.h / 184, s = b.sh / 100, hp = b.hip / 100, ar = b.arm / 100, lg = b.leg / 100, wa = b.waist / 100, bu = b.bust / 100;
  H3.model.scale.setScalar(H3.sc0 * hs); H3.model.position.y = H3.py0 * hs + 0.05 * hs;
  ['lArm', 'rArm'].forEach(function (k) { if (B[k] && base[k]) { B[k].position.copy(base[k]).multiplyScalar(s); B[k].scale.set(ar, 1, ar); } });          // schouderbreedte en armen
  ['lUp', 'rUp'].forEach(function (k) { if (B[k] && base[k]) { B[k].position.copy(base[k]); B[k].position.x *= hp; B[k].scale.set(lg, 1, lg); } });     // heupbreedte en benen
  if (B.spine0 && B.spine1) { B.spine0.scale.set(wa, 1, wa); B.spine1.scale.set(1 / wa, 1, 1 / wa); }                                                // taille
  if (B.spine2) { B.spine2.scale.set(1, 1, bu); if (B.neck) B.neck.scale.set(1, 1, 1 / bu); }                                                        // borst
}
function courtOf(v) { return [v.x, -v.z, v.y]; }
function comp4(a, i, k) { return k === 0 ? a.getX(i) : k === 1 ? a.getY(i) : k === 2 ? a.getZ(i) : a.getW(i); }
/* Elk punt van het model hangt aan een bot. Daarmee bepalen we per punt: huid, shirt, broek, sok, schoen of haar. */
function prepRigPaint(model) {
  var out = [];
  model.traverse(function (o) {
    if (!o.isSkinnedMesh) return;
    var g = o.geometry = o.geometry.clone(), sk = o.skeleton; g.userData = {};   /* eigen kopie: mag wel weg */
    var pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    if (!pos || !si || !sw) return;
    var names = sk.bones.map(function (b) { return b.name.replace(/^mixamorig[:_]?/, '').split(/[:_]/).pop(); });
    var bp = sk.boneInverses.map(function (inv) { return new THREE.Vector3().setFromMatrixPosition(inv.clone().invert()); });
    function at(n) { var i = names.indexOf(n); return i >= 0 ? bp[i] : null; }
    function tAlong(v, a, b) { if (!a || !b) return 0.5; var ab = b.clone().sub(a); return v.clone().sub(a).dot(ab) / Math.max(1e-9, ab.lengthSq()); }
    var hb = at('Head'), ht = at('HeadTop_End') || (hb ? hb.clone().add(new THREE.Vector3(0, hb.distanceTo(at('Neck') || hb) * 1.6 + 1e-6, 0)) : null);
    var region = new Uint8Array(pos.count), yv = new Float32Array(pos.count), v = new THREE.Vector3(), ymin = Infinity, ymax = -Infinity;
    for (var i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix);
      var best = 0, bw = -1; for (var k = 0; k < 4; k++) { var wgt = comp4(sw, i, k); if (wgt > bw) { bw = wgt; best = comp4(si, i, k); } }
      var n = (names[best] || '').replace(/Rol\d/, ''), r = 0;
      if (/^Spine/.test(n) || /Shoulder$/.test(n)) r = 1;
      else if (n === 'Hips') r = 2;
      else if (/Arm$/.test(n) && !/ForeArm$/.test(n)) r = tAlong(v, at(n), at(n.replace('Arm', 'ForeArm'))) < 0.45 ? 1 : 0;
      else if (/UpLeg$/.test(n)) r = tAlong(v, at(n), at(n.replace('UpLeg', 'Leg'))) < 0.55 ? 2 : 0;
      else if (/Leg$/.test(n)) r = tAlong(v, at(n), at(n.replace('Leg', 'Foot'))) > 0.86 ? 3 : 0;
      else if (/Foot$|ToeBase$|Toe_End$/.test(n)) r = 4;
      else if (/^Head/.test(n) && hb && ht) {
        var up = ht.clone().sub(hb), hl = up.length() || 1; up.divideScalar(hl);
        var rel = v.clone().sub(hb), u = rel.dot(up), f = rel.z;
        if (u > 0.42 * hl || (u > -0.1 * hl && f < -0.3 * hl)) r = 5;
        if (f > 0.35 * hl && u < 0.62 * hl) r = 0;          // het gezicht blijft vrij
      }
      region[i] = r; yv[i] = v.y; if (v.y < ymin) ymin = v.y; if (v.y > ymax) ymax = v.y;
    }
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
    o.material.vertexColors = true; o.material.color.set('#ffffff'); o.material.needsUpdate = true;
    out.push({ g: g, region: region, yv: yv, ymin: ymin, ymax: ymax });
  });
  return out;
}
function paintRig(paint, av, sport) {
  var c = new THREE.Color(), skin = new THREE.Color(AVC.skin[av.skin] || '#e0ac85'), sc = new THREE.Color(SPORT_HEX[sport]), white = new THREE.Color('#f2f2f2');
  var shorts = new THREE.Color(AVC.shorts[av.shorts] || '#16181c'), shoe = new THREE.Color(AVC.shoes[av.shoes] || '#f4f4f4'), hair = new THREE.Color(AVC.hairCol[av.hairCol] || '#5a3a22');
  var rb = ['#e53b3b', '#ff9a2a', '#ffd93a', '#3ac45a', '#2f7bff', '#8a3ac8'].map(function (x) { return new THREE.Color(x); });
  paint.forEach(function (P) {
    var col = P.g.attributes.color, H = Math.max(1e-6, P.ymax - P.ymin);
    if (P.sMin == null) { P.sMin = 1; P.sMax = 0; for (var j = 0; j < P.region.length; j++) if (P.region[j] === 1) { var fj = (P.yv[j] - P.ymin) / H; if (fj < P.sMin) P.sMin = fj; if (fj > P.sMax) P.sMax = fj; } }   // hoogte van het shirt
    for (var i = 0; i < P.region.length; i++) {
      var r = P.region[i], f = (P.yv[i] - P.ymin) / H;
      if (r === 1) {
        if (av.shirt === 'wit') c.copy(white); else if (av.shirt === 'zwart') c.set('#1d1f24');
        else if (av.shirt === 'streep') c.copy(Math.floor(f * 40) % 2 ? sc : white);
        else if (av.shirt === 'camo') c.set(['#4a5a32', '#2f3a20', '#6b7a45'][Math.floor((Math.sin(i * 12.9898) * 43758.5) % 3 + 3) % 3]);
        else if (av.shirt === 'goud') c.set('#e6b53a'); else if (av.shirt === 'regenboog') c.copy(rb[Math.max(0, Math.min(5, Math.floor((1 - (f - P.sMin) / Math.max(1e-6, P.sMax - P.sMin)) * 6)))]);
        else c.copy(sc);
      } else if (r === 2) c.copy(shorts);
      else if (r === 3) c.copy(white);
      else if (r === 4) c.copy(shoe);
      else if (r === 5) c.copy(av.hair === 'kaal' ? skin : hair);
      else c.copy(skin);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  });
}
function placeClothing(H3, fs) {
  var B = H3.B, P = H3.cloth.P; if (!B.hips || !B.spine2 || !B.neck) return;
  var cp = function (b) { return b ? courtOf(wpos(b)) : null; };
  var hips = cp(B.hips), chest = cp(B.spine2), neck = cp(B.neck), head = cp(B.head);
  var lA = cp(B.lArm), rA = cp(B.rArm), lF = cp(B.lFore), rF = cp(B.rFore), lU = cp(B.lUp), rU = cp(B.rUp), lK = cp(B.lLeg), rK = cp(B.rLeg);
  // shirt: van de heupen tot de nek, zo breed als de schouders
  var Ab = T3([hips[0], hips[1], hips[2] + 0.04]), At = T3([neck[0], neck[1], neck[2] - 0.03]), Yt = At.clone().sub(Ab), lt = Yt.length() || 0.5; Yt.divideScalar(lt);
  var Xt = T3(rA).sub(T3(lA)); Xt.addScaledVector(Yt, -Xt.dot(Yt)); if (Xt.lengthSq() < 1e-6) Xt.set(1, 0, 0); Xt.normalize(); var Zt = new THREE.Vector3().crossVectors(Xt, Yt);
  setBasis(P.torso, Ab.clone().addScaledVector(Yt, lt * 0.5), Xt, Yt, Zt, 0.205, lt * 1.02, 0.14);
  setBasis(P.trap, At.clone().addScaledVector(Yt, -0.02), Xt, Yt, Zt, 0.12, 0.05, 0.085);
  [[lA, lF, 0], [rA, rF, 1]].forEach(function (a) { if (!a[0] || !a[1]) return; setSph(P.shoulder[a[2]], a[0], 0.07, 1, 0.9, 1); setLimb(P.armU[a[2]], a[0], lerp3(a[0], a[1], 0.42), 0.92); });
  // broek
  setSph(P.pelvis, [hips[0], hips[1], hips[2] - 0.02], 0.17, 1.08, 0.78, 0.82);
  [[lU, lK, 0], [rU, rK, 1]].forEach(function (a) { if (!a[0] || !a[1]) return; setLimb(P.thighU[a[2]], a[0], lerp3(a[0], a[1], 0.5), 0.95); });
  // schoenen over de voeten
  [[B.lFoot, B.lToe, 0], [B.rFoot, B.rToe, 1]].forEach(function (a) {
    if (!a[0] || !a[1]) return;
    var f = courtOf(wpos(a[0])), t = courtOf(wpos(a[1])), heel = [f[0] - (t[0] - f[0]) * 0.35, f[1] - (t[1] - f[1]) * 0.35, Math.max(0.03, f[2] - 0.06)], toe = [t[0] + (t[0] - f[0]) * 0.25, t[1] + (t[1] - f[1]) * 0.25, Math.max(0.03, t[2] - 0.01)];
    var A = T3(heel), Bv = T3(toe), d = Bv.clone().sub(A), len = d.length() || 0.2, Y = d.clone().divideScalar(len), Xv = new THREE.Vector3(1, 0, 0).addScaledVector(Y, -Y.x).normalize(), Zv = new THREE.Vector3().crossVectors(Xv, Y), C = A.clone().addScaledVector(d, 0.5);
    setBasis(P.foot[a[2]], C, Xv, Y, Zv, 0.055, len * 0.58, 0.052);
    setBasis(P.sole[a[2]], C.clone().addScaledVector(Zv.y >= 0 ? Zv : Zv.clone().negate(), -0.035), Xv, Y, Zv, 0.1, len + 0.03, 0.022);
  });
  // haar, ogen en accessoires op het hoofd
  if (head) {
    var hc = [head[0], head[1], head[2] + (H3.real ? 0.085 : 0.06)], Hc = T3(hc), fwd = [0, fs, 0], side = [fs, 0, 0], Fv = T3(fwd), Upv = new THREE.Vector3(0, 1, 0);
    var tilt = 0.45, Yh = Upv.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(Fv, -Math.sin(tilt)).normalize(), Xh = T3(side), Zh = new THREE.Vector3().crossVectors(Xh, Yh);
    setBasis(P.hairCap, Hc.clone().addScaledVector(Yh, 0.005), Xh, Yh, Zh, 0.112, 0.12, 0.116);
    setSph(P.eyes[0], [hc[0] + side[0] * 0.035, hc[1] + fwd[1] * 0.09, hc[2] + 0.005], 0.012);
    setSph(P.eyes[1], [hc[0] - side[0] * 0.035, hc[1] + fwd[1] * 0.09, hc[2] + 0.005], 0.012);
    setLimb(P.tail, [hc[0], hc[1] - fwd[1] * 0.09, hc[2] + 0.02], [hc[0], hc[1] - fwd[1] * 0.15, hc[2] - 0.2], 0.033);
    setSph(P.knot, [hc[0], hc[1] - fwd[1] * 0.05, hc[2] + 0.12], 0.046);
    P.curls.forEach(function (c, i) { var a = i / 6 * Math.PI * 2; setSph(c, [hc[0] + Math.cos(a) * 0.085, hc[1] + Math.sin(a) * 0.085, hc[2] + 0.065], 0.037); });
    setBasis(P.mohawk, Hc.clone().addScaledVector(Upv, 0.11), Xh, Upv, Zh, 0.03, 0.065, 0.19);
    setBasis(P.cap, Hc.clone().addScaledVector(Upv, 0.01), Xh, Upv, new THREE.Vector3().crossVectors(Xh, Upv), 0.118, 0.11, 0.118);
    setBasis(P.visor, Hc.clone().addScaledVector(Upv, 0.03).addScaledVector(Fv, 0.13), Xh, Upv, Fv, 0.16, 0.012, 0.095);
    setBasis(P.band, Hc.clone().addScaledVector(Upv, 0.035), Xh, new THREE.Vector3().crossVectors(Upv, Xh), Upv, 0.108, 0.108, 0.2);
    setBasis(P.glasses, Hc.clone().addScaledVector(Fv, H3.rig ? 0.118 : 0.095).addScaledVector(Upv, 0.005), Xh, Upv, Fv, H3.rig ? 0.17 : 0.15, 0.036, 0.02);
    setBasis(P.crown, Hc.clone().addScaledVector(Upv, 0.12), Xh, Upv, new THREE.Vector3().crossVectors(Xh, Upv), 0.08, 0.065, 0.08);
    if (P.earring) { setSph(P.earring[0], [hc[0] + side[0] * 0.088, hc[1], hc[2] - 0.055], 0.012); setSph(P.earring[1], [hc[0] - side[0] * 0.088, hc[1], hc[2] - 0.055], 0.012); }
  }
  if (P.skirt && hips) {
    // rokje: van de heupen schuin naar buiten
    var Upk = new THREE.Vector3(0, 1, 0), Xk = Xt.clone(); Xk.y = 0; if (Xk.lengthSq() < 1e-6) Xk.set(1, 0, 0); Xk.normalize(); var Zk = new THREE.Vector3().crossVectors(Xk, Upk);
    setBasis(P.skirt, T3([hips[0], hips[1], hips[2] - 0.11]), Xk, Upk, Zk, 0.175, 0.3, 0.14);
  }
  H3.cloth.g.visible = true;
  H3.cloth.g.children.forEach(function (m) { if (m.userData.off) m.visible = false; });
}
function dressFor(av) {
  var E = env(); if (!av || !E || E.dress !== 'white') return av;
  var o = {}; for (var k in av) o[k] = av[k];
  o = SwingKleding.nieuw(o); o.shirt = 'wit'; o.shorts = 'wit'; o.shoes = 'wit'; o.sokken = /^(hoog|sport|strepen|retro|knie)/.test(o.sokken) ? 'hoog' : 'laag';
  o.extra = /^pet/.test(o.extra) ? 'petwit' : /^(zweetband|haarband)/.test(o.extra) ? 'zweetbandwit' : o.extra === 'zonneklep' ? 'zonneklep' : 'geen'; if (/^polsband/.test(o.pols)) o.pols = 'polsbandwit'; if (o.pols === 'armsleeve') o.pols = 'geen';
  return o;
}
function tintRig(H3, av, sport) {
  if (!STUDIO) av = dressFor(av); if (av.kostuum && av.kostuum !== 'geen' && H3.kl) av = SwingKleding.verkleed(av);
  applyAvatar3D(H3.cloth, av, sport);                                 // kapsel en accessoires
  var P = H3.cloth.P; P.hairCap.visible = false;
  if (P.skirt) { P.skirt.visible = !!av.rok && !H3.real; P.earring.forEach(function (m) { m.visible = av.sieraad === 'oorbellen' || av.extra === 'oorbellen'; }); }
  if (H3.real) {
    [P.torso, P.trap, P.pelvis, P.tail, P.knot, P.mohawk, P.cap, P.visor, P.band, P.glasses, P.crown].forEach(function (m) { if (m) m.visible = false; }); P.curls.forEach(function (c) { c.visible = false; });
    if (P.earring) P.earring.forEach(function (m) { m.visible = false; });
    var rk = JSON.stringify(av) + sport + SL_V + '|' + (H3.shirtName || '') + '|' + (LOGO_IMG.v || 0); if (H3.avKey !== rk) { H3.avKey = rk; realLook(H3, av, sport); }
    syncHairExtras(H3, av); SwingKleding.kleed(H3, av, SPORT_HEX[sport], slTeken);
    if (H3.zoolKey !== H3.avKey) { H3.zoolKey = H3.avKey; var sn = kledij(av, sport).schoen; SwingKleding.zool(H3, sn.zool || '#f3f3ef', sn.onder || '#8d8a84'); }
    return;
  }
  [P.torso, P.trap, P.pelvis].forEach(function (m) { m.visible = false; });
  var key = JSON.stringify(av) + sport; if (H3.avKey === key) return; H3.avKey = key;
  H3.mats.forEach(function (m) { m.roughness = 0.55; m.metalness = 0; m.needsUpdate = true; });
  paintRig(H3.paint, av, sport);                                      // huid, shirt, broek, sokken, schoenen en haar op het lichaam
}
var _q1 = null, _q2 = null;
function wpos(o) { return new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); }
/* draai een bot zodat zijn kind (bv. de elleboog) op een gewenste plek in de wereld komt */
function aimBone(bone, childWorld, desiredWorld) {
  var bp = wpos(bone), cur = childWorld.clone().sub(bp), des = desiredWorld.clone().sub(bp);
  if (cur.lengthSq() < 1e-8 || des.lengthSq() < 1e-8) return;
  var dq = new THREE.Quaternion().setFromUnitVectors(cur.normalize(), des.normalize());
  var bw = new THREE.Quaternion(), pw = new THREE.Quaternion(); bone.parent.getWorldQuaternion(pw); bone.hoek(bw);
  bone.quaternion.copy(pw.invert().multiply(dq.multiply(bw)));
  bone.updateMatrixWorld(true);
}
/* twee-bots-IK: bovenarm en onderarm zo draaien dat de pols op het doel komt, met de elleboog naar de hint */
function ikArm(A, Bn, C, target, pole) {
  if (!A || !Bn || !C) return;
  var a = wpos(A), b = wpos(Bn), c = wpos(C), L1 = a.distanceTo(b), L2 = b.distanceTo(c);
  var d = target.clone().sub(a), len = d.length() || 0.001, maxL = (L1 + L2) * 0.995;
  if (len > maxL) { d.multiplyScalar(maxL / len); len = maxL; }
  var t = a.clone().add(d), u = d.clone().divideScalar(len), x = (L1 * L1 - L2 * L2 + len * len) / (2 * len), hh = Math.sqrt(Math.max(0, L1 * L1 - x * x));
  var pb = pole.clone().sub(u.clone().multiplyScalar(pole.dot(u))); if (pb.lengthSq() < 1e-6) pb.set(0, -1, 0); pb.normalize();
  var e = a.clone().addScaledVector(u, x).addScaledVector(pb, hh);
  aimBone(A, b, e);
  /* versie 220: een elleboog of knie is een scharnier. Eerst recht zetten, dan heel de bovenarm (of dij) draaien tot het scharnier de goede kant op plooit */
  var sch = A.userData.sch; if (sch) { Bn.quaternion.copy(sch.q); rolBot(A, sch.as, e.clone().sub(a).normalize(), pb.negate()); }
  aimBone(Bn, wpos(C), t);
}
/* ---------- versie 220: elk gewricht zoals bij een echt lichaam ----------
   Een elleboog en een knie zijn scharnieren: ze plooien maar in één richting. Daarom draait eerst de bovenarm (of de dij) om zijn eigen as tot het scharnier
   goed staat (rolBot). Een pols kan niet om zijn as draaien, dat doet de onderarm (onderarmDraai). De schouder zit aan het sleutelbeen, dat mee omhoog en naar
   voren gaat (sleutelbeen). De grenzen staan in graden en komen van een gewoon, lenig mens. */
var GRAAD = Math.PI / 180;
/* één keer aflezen in de rusthouding: welke kant plooit elk scharnier op, en hoe staan onderarm, scheen en hand dan? */
function gewrichtRust(H3) {
  var B = H3.B, gq = new THREE.Quaternion(), G = H3.gw = {}; H3.g.updateMatrixWorld(true); H3.g.getWorldQuaternion(gq);
  var plaats = function (b, v) { var q = new THREE.Quaternion(); b.getWorldQuaternion(q); return v.clone().applyQuaternion(q.invert()).normalize(); }, voor = new THREE.Vector3(0, 0, 1).applyQuaternion(gq);
  ['l', 'r'].forEach(function (s) {
    var a = B[s + 'Arm'], f = B[s + 'Fore'], h = B[s + 'Hand'], d = B[s + 'Up'], k = B[s + 'Leg'];
    if (a && f && h) {
      var u = wpos(f).sub(wpos(a)).normalize(), v = wpos(h).sub(wpos(f)).normalize(), oa = v.clone(); v.addScaledVector(u, -v.dot(u)); if (v.length() < 0.17) v = voor.clone(); G[s + 'Arm'] = plaats(a, v); G[s + 'Fore'] = f.quaternion.clone(); G[s + 'Hand'] = h.quaternion.clone();
      /* versie 221: hoe staat de handpalm in rust tegenover de plooikant van de elleboog? */
      var hf = H3.fing && H3.fing[s.toUpperCase()] ? handFrame(H3.fing[s.toUpperCase()]) : null; if (hf) { var pk = v.clone().addScaledVector(oa, -v.dot(oa)).normalize(), pn = hf.n.clone().addScaledVector(oa, -hf.n.dot(oa)).normalize(); G[s + 'N'] = [pn.dot(pk), pn.dot(new THREE.Vector3().crossVectors(oa, pk))]; }
    }
    if (d && k) { G[s + 'Up'] = plaats(d, voor.clone().negate()); G[s + 'Leg'] = k.quaternion.clone(); }
  });
  [["lArm", "lFore"], ["rArm", "rFore"], ["lUp", "lLeg"], ["rUp", "rLeg"]].forEach(function (q) { if (G[q[0]]) B[q[0]].userData.sch = { as: G[q[0]], q: G[q[1]] }; });   /* ikArm gebruikt dit: een scharnier plooit maar één kant op */
  if (B.head) G.head = plaats(B.head, voor); if (B.spine2) G.spine2 = plaats(B.spine2, voor);
  G.oog = []; H3.model.traverse(function (o) { if (o.isBone && /(Left|Right)Eye$/.test(o.name)) G.oog.push(o); if (o.isBone && /Jaw$/.test(o.name)) G.kaak = o; });
}
/* draai een bot om zijn eigen as (u) tot de plooikant (as) naar 'wens' wijst */
function rolBot(b, as, u, wens) {
  var q = new THREE.Quaternion(), pq = new THREE.Quaternion(); b.parent.getWorldQuaternion(pq); b.hoek(q);
  var n = as.clone().applyQuaternion(q), z = wens.clone(); n.addScaledVector(u, -n.dot(u)); z.addScaledVector(u, -z.dot(u)); if (n.lengthSq() < 1e-6 || z.lengthSq() < 1e-6) return;
  var h = Math.atan2(new THREE.Vector3().crossVectors(n, z).dot(u), n.dot(z)); b.quaternion.copy(pq.invert().multiply(new THREE.Quaternion().setFromAxisAngle(u, h).multiply(q))); b.updateMatrixWorld(true);
}
/* hoeveel draait de hand om de onderarm (0 = duim boven, zoals bij handen schudden)? */
function handDraai(hand, q0) {
  var a = hand.position.clone().normalize(), d = hand.quaternion.clone().multiply(q0.clone().invert());
  var t = 2 * Math.atan2(d.x * a.x + d.y * a.y + d.z * a.z, d.w); return t - Math.round(t / (2 * Math.PI)) * 2 * Math.PI;
}
/* de onderarm neemt het grootste deel van die draai over; de hand zelf blijft precies staan */
function onderarmDraai(onder, hand, q0, st, dt) {
  var t = handDraai(hand, q0); if (st.t != null) t += Math.round((st.t - t) / (2 * Math.PI)) * 2 * Math.PI; if (Math.abs(t) > 3.6) t -= Math.sign(t) * 2 * Math.PI; st.t = t;
  var a = hand.position.clone().normalize(), k = clamp(t, -1.9, 1.9) * 0.6; if (st.k != null) k = st.k + clamp(k - st.k, -18 * dt, 18 * dt); st.k = k; onder.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(a, k)); hand.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(a, -k)); onder.updateMatrixWorld(true);
}
/* versie 226: in rust hangen de schouders laag en lopen ze schuin af vanaf de nek (foto van Victor). Versie 227: nek, stof en breedte zelf staan nu in kleding3d.js (K.SCHOUDER), dus hier is minder nodig. Zoveel graden zakt
   het sleutelbeen als de arm hangt; gaat de arm omhoog, dan komt de schouder vanzelf terug */
function schouderLaag(H3) { return window.SCHL != null ? window.SCHL : /^v/.test(H3.modelId || '') ? 4 : 9; }
/* het sleutelbeen: omhoog als de arm omhoog gaat, naar voren als je reikt of voor je lichaam langs gaat, naar achteren bij het uithalen */
function sleutelbeen(H3, s, doel, pool, st, k) {
  var B = H3.B, sb = B[s + 'Sh'], A = B[s + 'Arm'], Bn = B[s + 'Fore'], C = B[s + 'Hand'], an = B[(s === 'l' ? 'r' : 'l') + 'Arm']; if (!sb || !A || !Bn || !C || !an || !B.neck || !B.spine1) return;
  var a = wpos(A), up = wpos(B.neck).sub(wpos(B.spine1)).normalize(), uit = a.clone().sub(wpos(an)); uit.addScaledVector(up, -uit.dot(up)).normalize(); var voor = new THREE.Vector3().crossVectors(uit, up).multiplyScalar(s === 'l' ? 1 : -1);
  if (H3.gw.spine2) { var q = new THREE.Quaternion(); B.spine2.getWorldQuaternion(q); if (H3.gw.spine2.clone().applyQuaternion(q).dot(voor) < 0) voor.negate(); }
  /* de richting van de bovenarm, zoals ikArm hem straks zet */
  var L1 = a.distanceTo(wpos(Bn)), L2 = wpos(Bn).distanceTo(wpos(C)), d = doel.clone().sub(a), l = d.length() || 0.001, ver = clamp(l / (L1 + L2), 0, 1.15); d.divideScalar(l); l = Math.min(l, (L1 + L2) * 0.995);
  var x = (L1 * L1 - L2 * L2 + l * l) / (2 * l), hh = Math.sqrt(Math.max(0, L1 * L1 - x * x)), pb = pool.clone().addScaledVector(d, -pool.dot(d)); if (pb.lengthSq() < 1e-6) pb.set(0, -1, 0); pb.normalize();
  var o = d.clone().multiplyScalar(x).addScaledVector(pb, hh).normalize(), hef = Math.acos(clamp(-o.dot(up), -1, 1)) / GRAAD, reik = smooth01((ver - 0.8) / 0.25);
  var om = 26 * smooth01((hef - 30) / 125) + 6 * reik * clamp(d.dot(up) + 0.3, 0, 1) - 2 * reik * clamp(-d.dot(up), 0, 1) - schouderLaag(H3) * (1 - smooth01((hef - 45) / 70)), nv = clamp(o.dot(voor) * (o.dot(voor) > 0 ? 13 : 17) + clamp(-o.dot(uit), -0.2, 1) * 13 + reik * d.dot(voor) * 9, -17, 25);
  st.o += (om - st.o) * k; st.v += (nv - st.v) * k;
  var kant = s === 'l' ? 1 : -1, as1 = new THREE.Vector3().crossVectors(uit, up).normalize(), as2 = new THREE.Vector3().crossVectors(uit, voor).normalize();
  rotBoneWorld(sb, new THREE.Quaternion().setFromAxisAngle(as1, st.o * GRAAD).multiply(new THREE.Quaternion().setFromAxisAngle(as2, st.v * GRAAD)));
}
/* een pols buigt niet verder dan 'gr' graden */
function polsGrens(Fg, onder, gr) {
  var W = wpos(Fg.hand), m = Fg.fingers[1][0]; if (!m) return; var f = wpos(m).sub(W).normalize(), o = W.clone().sub(wpos(onder)).normalize(), h = Math.acos(clamp(f.dot(o), -1, 1)) - gr * GRAAD; if (h <= 0) return;
  var as = new THREE.Vector3().crossVectors(f, o); if (as.lengthSq() < 1e-8) return; rotBoneWorld(Fg.hand, new THREE.Quaternion().setFromAxisAngle(as.normalize(), h));
}
/* draait de onderarm verder dan hij kan, dan gaat de elleboog mee omhoog of omlaag, rond de lijn van schouder naar pols. Geeft de nieuwe kant van de elleboog */
function elleboogBij(arm, q0, pool, st, gr) {
  var t = handDraai(arm[2], q0); if (st.t != null) t += Math.round((st.t - t) / (2 * Math.PI)) * 2 * Math.PI; if (Math.abs(t) > 3.6) t -= Math.sign(t) * 2 * Math.PI;
  var ov = t - clamp(t, -gr * GRAAD, gr * GRAAD); if (Math.abs(ov) < 0.01) return pool;
  var a = wpos(arm[0]), c = wpos(arm[2]), w = c.clone().sub(a).normalize(), f = c.sub(wpos(arm[1])).normalize();
  return pool.clone().applyAxisAngle(w, clamp(ov / Math.max(0.45, w.dot(f)), -1.15, 1.15));
}
/* ---------- versie 227: niets gaat door het lichaam ----------
   Vraag van Victor: geen lichaamsdeel of racket mag door het lijf of door een arm gaan. SwingKleding meet per model hoe ver het lichaam met kleren komt (kl.vorm).
   lijfKlaar zet dat elk beeld klaar in de houding van nu, lijfDiep zegt hoeveel meter een punt met dikte r in romp of hoofd zit (X.nx, X.ny, X.nz = de kant naar buiten) */
var LIJFBOT = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'];
function lijfKlaar(H3) {
  var v = H3.kl && H3.kl.vorm; if (!v) return null; var X = H3.lijfX, ko = H3.los && H3.los.kostuum && H3.los.kostuum.r; if (ko && ko.vorm) v = ko.vorm; if (X) { X.v = v; X.dik = !!(ko && ko.vorm); } /* versie 272: een dik kostuum heeft een eigen maat */ if (!X) { X = H3.lijfX = { v: v, b: LIJFBOT.map(function (n) { return findBone(H3.model, n); }), m: [], w: new THREE.Matrix4() }; LIJFBOT.forEach(function () { X.m.push(new THREE.Matrix4()); }); }
  if (X.b.some(function (b) { return !b; })) return null; for (var i = 0; i < 6; i++) { X.w.multiplyMatrices(X.b[i].matrixWorld, H3.kl.inv[LIJFBOT[i]]); if (!i) X.sc = Math.hypot(X.w.elements[4], X.w.elements[5], X.w.elements[6]); X.m[i].copy(X.w).invert(); } return X;
}
function lijfDiep(X, x, y, z, r) { X.d = 0; lijfDeel(X, X.v.lijf, 2, x, y, z, r); lijfDeel(X, X.v.kop, 5, x, y, z, r); return X.d; }
function lijfDeel(X, P, n, x, y, z, r) {
  var e = X.m[n].elements, Y = X.v.y, ly = e[1] * x + e[5] * y + e[9] * z + e[13]; if (n < 5) { n = ly > Y[4] ? 4 : ly > Y[3] ? 3 : ly > Y[2] ? 2 : ly > Y[1] ? 1 : 0; e = X.m[n].elements; ly = e[1] * x + e[5] * y + e[9] * z + e[13]; }
  var h = P[Math.round(ly / X.v.st)]; if (!h) return; var lx = e[0] * x + e[4] * y + e[8] * z + e[12], lz = e[2] * x + e[6] * y + e[10] * z + e[14] - h.z, d = Math.sqrt(lx * lx + lz * lz); if ((d - h.max) * X.sc > r) return;
  var a = (Math.atan2(lz, lx) / 6.283185 + 1) * X.v.NS - 0.5, i = Math.floor(a), f = a - i; i %= X.v.NS; var q = (h[i] * (1 - f) + h[i + 1] * f - d) * X.sc + r; if (q <= X.d) return;
  X.d = q; d = 1 / (d || 1e-4); lx *= d * X.sc; lz *= d * X.sc; X.nx = e[0] * lx + e[2] * lz; X.ny = e[4] * lx + e[6] * lz; X.nz = e[8] * lx + e[10] * lz;
}
/* hoe diep zit een punt met dikte r in een van de staven L ([a, b, dikte], bijvoorbeeld een dij of de andere arm)? Zet ook de kant naar buiten */
function staafDiep(X, L, x, y, z, r) {
  X.d = 0; for (var i = 0; i < L.length; i++) { var a = L[i][0], b = L[i][1], ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, t = clamp(((x - a.x) * ux + (y - a.y) * uy + (z - a.z) * uz) / (ux * ux + uy * uy + uz * uz || 1), 0, 1), dx = x - a.x - t * ux, dy = y - a.y - t * uy, dz = z - a.z - t * uz, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4, D = L[i][2], q; if (D.length) { q = t * (D.length - 1); q = D[Math.floor(q)] * (1 - q % 1) + D[Math.ceil(q)] * (q % 1); } else q = D; q += r - l; if (q > X.d) { X.d = q; X.nx = dx / l; X.ny = dy / l; X.nz = dz / l; } } return X.d;
}
/* de hand blijft buiten het lichaam: schuif het doel van de pols naar buiten zolang pols, handpalm of vingers erin zitten. L = staven waar ze ook niet door mag */
function handVrij(X, Fg, doel, L, dun) {
  dun = dun || 1; var W = wpos(Fg.hand), P = [[0, 0, 0, 0.042 * dun]]; [Fg.fingers[1][0], Fg.fingers[1][2] || Fg.fingers[1][1], Fg.fingers[3][1], Fg.thumb[1], Fg.fingers[0][3], Fg.fingers[2][3]].forEach(function (b, i) { if (b) { var p = wpos(b).sub(W); P.push([p.x, p.y, p.z, (i > 3 ? 0.012 : i ? 0.022 : 0.03) * dun]); } }); var t = doel.clone();
  for (var n = 0; n < 4; n++) { var d = 0, nx, ny, nz; P.forEach(function (p) { [0, 1].forEach(function (s) { if (s && !L.length) return; var q = s ? staafDiep(X, L, t.x + p[0], t.y + p[1], t.z + p[2], p[3]) : lijfDiep(X, t.x + p[0], t.y + p[1], t.z + p[2], p[3]); if (q > d) { d = q; nx = X.nx; ny = X.ny; nz = X.nz; } }); }); if (d < 0.001) break; t.x += nx * d; t.y += ny * d; t.z += nz * d; }
  return t;
}
/* hetzelfde voor de hand met het racket (doel = midden van de greep, Yr = richting van het racket); k = 0 rond het raakmoment, dan hoort het blad op de bal */
function racketVrij(X, doel, Yr, bl, k, L) {
  if (k < 0.01) return doel; var t = doel.clone(), P = [[-0.05, 0.05], [0.03, 0.05], [bl * 0.55, 0.05]]; if (X.dik) P.push([bl * 0.8, 0.12], [bl * 1.05, 0.13], [bl * 1.3, 0.09]); /* versie 272: rond een dik kostuum ook met het blad */ for (var n = 0; n < (X.dik ? 8 : 4); n++) { var d = 0, nx, ny, nz; P.forEach(function (q) { var e = lijfDiep(X, t.x + Yr.x * q[0], t.y + Yr.y * q[0], t.z + Yr.z * q[0], q[1]); if (e > d) { d = e; nx = X.nx; ny = X.ny; nz = X.nz; } if (L && q[1] < 0.06 && q[0] < 0.1) { e = staafDiep(X, L, t.x + Yr.x * q[0], t.y + Yr.y * q[0], t.z + Yr.z * q[0], 0.04); if (e > d) { d = e; nx = X.nx; ny = X.ny; nz = X.nz; } } }); if (d < 0.001) break; t.x += nx * d; t.y += ny * d; t.z += nz * d; } return doel.clone().lerp(t, k);
}
/* ligt het lichaam tussen waar de hand is (a) en waar hij heen wil (b), dan gaat hij er langs zijn eigen kant omheen */
function omLijf(X, a, b, zij) {
  var m = 0, t = new THREE.Vector3(); for (var i = 1; i < 5; i++) { t.copy(a).lerp(b, i / 5); m = Math.max(m, lijfDiep(X, t.x, t.y, t.z, 0.02)); } if (m < 0.03) return b;
  t.setFromMatrixPosition(X.b[2].matrixWorld).addScaledVector(zij.setY(0).normalize(), 0.36 * X.sc); t.y = (a.y + b.y) / 2; return b.clone().lerp(t, smooth01((m - 0.03) / 0.05));
}
/* de elleboog wijkt uit: draai hem rond de lijn van schouder naar pols, net ver genoeg dat bovenarm en onderarm naast het lichaam liggen. st.uw onthoudt hoe ver, zo gaat het vloeiend */
function armVrij(X, arm, doel, pool, st, dt, L) {
  var a = wpos(arm[0]), b = wpos(arm[1]), L1 = a.distanceTo(b), L2 = b.distanceTo(wpos(arm[2])), u = doel.clone().sub(a), l = clamp(u.length(), 0.01, (L1 + L2) * 0.995); u.normalize();
  var p = pool.clone().addScaledVector(u, -pool.dot(u)); if (p.lengthSq() < 1e-6) return pool; p.normalize(); var c = new THREE.Vector3().crossVectors(u, p), xx = (L1 * L1 - L2 * L2 + l * l) / (2 * l), hh = Math.sqrt(Math.max(0, L1 * L1 - xx * xx)), r1 = X.v.Arm * X.sc - 0.004, r2 = X.v.ForeArm * X.sc - 0.004, oud = st.uw || 0;
  function in1(h) {   /* hoe erg zit de arm in het lichaam bij deze draai? */
    var s = Math.sin(h) * hh, k = Math.cos(h) * hh, ex = u.x * xx + p.x * k + c.x * s, ey = u.y * xx + p.y * k + c.y * s, ez = u.z * xx + p.z * k + c.z * s, wx = u.x * l, wy = u.y * l, wz = u.z * l, som = 0, q, i;
    for (i = 0; i < 8; i++) { var t = i < 3 ? 0.68 + i * 0.16 : (i - 2) * 0.17, f = i < 3 ? t : 1 - t, g = i < 3 ? 0 : t, x = a.x + ex * f + wx * g, y = a.y + ey * f + wy * g, z = a.z + ez * f + wz * g; q = lijfDiep(X, x, y, z, i < 3 ? r1 : r2); if (L.length) q += staafDiep(X, L, x, y, z, i < 3 ? r1 : r2); som += q * q; } return som * 2500;
  }
  var best = 0, bk = in1(0); if (bk < 1e-4 && Math.abs(oud) < 0.01) { st.uw = 0; return pool; }
  /* versie 236: een verre draai kost niet meer dan een halve, en rondom mag ook. Vroeger bleef de elleboog na een slag soms aan de verkeerde kant staan en moest de pols dat opvangen */
  function rond(h) { return h - Math.round(h / (2 * Math.PI)) * 2 * Math.PI; } function ver(h) { h -= oud; return 0.25 * Math.min(h * h, 1.2); }
  function kost(h) { return in1(h) + 0.3 * rond(h) * rond(h) + ver(h); }
  /* zoek vanaf waar de elleboog nu is naar beide kanten: wat hij onderweg door het lichaam zou moeten, telt ook. Zo gaat hij er nooit dwars door naar de andere kant */
  var zit = in1(oud); best = oud; bk = zit + 0.3 * oud * oud; [-0.2, 0.2].forEach(function (d) { for (var i = 1, muur = 0; i < 17; i++) { var h = oud + d * i, z = in1(h), k; k = z + 0.3 * rond(h) * rond(h) + ver(h) + muur; if (k < bk) { bk = k; best = h; } muur = Math.max(muur, z - zit); } });
  bk = kost(best);
  for (var s = 0.1; s > 0.02; s /= 2) [-s, s].forEach(function (e) { var k = kost(best + e); if (k < bk) { bk = k; best += e; } });
  var vl = zit > 1 ? 28 : 14; st.uw = st.uw == null ? best : oud + clamp((best - oud) * (1 - Math.exp(-dt * 30)), -vl * dt, vl * dt); st.uw = rond(st.uw); return p.applyAxisAngle(u, st.uw);
}
/* de stand van het racket draait tussen twee houdingen over de kortste boog (vroeger rechtdoor gemengd: dan sloeg het halverwege plots om) */
function standQ(r) {
  var Y = new THREE.Vector3(r[3], r[4], r[5]), Z = new THREE.Vector3(r[6], r[7], r[8]); if (Y.lengthSq() < 1e-6) Y.set(0, 0, 1); Y.normalize(); Z.addScaledVector(Y, -Z.dot(Y)); if (Z.lengthSq() < 1e-6) Z.set(Y.z, Y.x, Y.y).addScaledVector(Y, -(Y.z * Y.x + Y.x * Y.y + Y.y * Y.z)); Z.normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(Y, Z), Y, Z));
}
function mengHouding(a, b, t) {
  var r = mengRij(a, b, t), q = standQ(a).slerp(standQ(b), t), Y = new THREE.Vector3(0, 1, 0).applyQuaternion(q), Z = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  r[3] = Y.x; r[4] = Y.y; r[5] = Y.z; r[6] = Z.x; r[7] = Z.y; r[8] = Z.z; return r;
}
/* een elleboog zwaait niet plots naar de andere kant: hij draait vlot maar gelijkmatig rond de lijn van schouder naar pols */
function vloeiPool(arm, doel, pool, st, dt, vl) {
  var w = doel.clone().sub(wpos(arm[0])).normalize(), p = pool.clone().normalize(); p.addScaledVector(w, -p.dot(w)); var l = p.length();
  if (!st.e) { st.w = w.clone(); st.e = l > 1e-3 ? p.normalize().clone() : new THREE.Vector3(0, -1, 0); return pool; }
  var e = st.e.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(st.w, w)); st.w = w.clone(); e.addScaledVector(w, -e.dot(w));   /* de elleboog draait mee met de arm, zo klapt hij nooit om */
   if (e.lengthSq() < 1e-4) e.copy(p); e.normalize();
  if (l > 1e-3) { p.divideScalar(l); var h = Math.atan2(new THREE.Vector3().crossVectors(e, p).dot(w), e.dot(p)), m = 15 * vl * dt; e.applyAxisAngle(w, clamp(h * (1 - Math.exp(-dt * 26 * vl)) * smooth01(l / 0.3), -m, m)); }
  st.e = e.clone(); return e;
}
/* een hand draait niet sneller dan een echte pols en onderarm samen kunnen */
function handTempo(hand, st, dt, gr) {
  var q = new THREE.Quaternion(); hand.getWorldQuaternion(q); if (st.q) { var h = st.q.angleTo(q), m = gr * GRAAD * dt; if (h > m) { q.copy(st.q.clone().slerp(q, m / h)); var pq = new THREE.Quaternion(); hand.parent.getWorldQuaternion(pq); hand.quaternion.copy(pq.invert().multiply(q)); hand.updateMatrixWorld(true); } } st.q = q.clone();
}
/* verschuift het doel van de hand, dan schuift de kant van de elleboog netjes mee */
function poolMee(arm, oud, nieuw, pool) {
  var a = wpos(arm[0]), u = oud.clone().sub(a).normalize(), v = nieuw.clone().sub(a).normalize(); return pool.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(u, v));
}
/* een arm plooit niet helemaal dicht: de hand blijft een hand van de eigen schouder, en schuift anders naar voren (uit) */
function nietDicht(arm, doel, uit) {
  if (!arm[0] || !arm[1] || !arm[2]) return doel; var a = wpos(arm[0]), b = wpos(arm[1]), m = (a.distanceTo(b) + b.distanceTo(wpos(arm[2]))) * 0.33, d = doel.clone().sub(a), l = d.length(); if (l >= m) return doel;
  d.divideScalar(m).addScaledVector(uit, 1.5 * (1 - l / m)); if (d.lengthSq() < 1e-6) d.copy(uit); return a.add(d.setLength(m));   /* aan de rand verandert er niets, zo is er nooit een sprong */
}
/* ---------- versie 221: de greep ----------
   Een hand houdt een racket niet kaarsrecht vast: het handvat ligt schuin in de handpalm, en de hand zit vast op één plek rond het handvat (de greep: 0 = eastern,
   min = continental, plus = western). Wat de pols niet kan, doen de onderarm, de elleboog en de plek van de hand. greepZoek zoekt elk beeld de stand waarbij alles het
   natuurlijkst zit, vertrekkend van het vorige beeld, zodat er nooit een sprong is. De negen getallen (st.x):
   0 greep (draai van de hand rond het handvat), 1 schuin (hoek handvat en hand), 2 elleboog rond de lijn schouder-pols, 3 en 4 racket kantelen, 5 racket draaien, 6 tot 8 hand verplaatsen (m) */
var GREEP = {
  padel: { fh: -28, bh: -42, over: -45, rust: -32 },
  tennis: { fh: 8, bh: -45, over: -48, rust: -20, bh2: -45, vfh: -38, lfh: -5, kfh: -30, ufh: -10 },
  pickleball: { fh: -12, bh: -32, over: -40, rust: -25, dfh: -22, wfh: -22, vfh: -25 }
};
function greepVoor(w, p) { var G = GREEP[S.sport] || GREEP.padel; return (p > 0 ? G[w.slag] != null ? G[w.slag] : S.sport === 'tennis' && w.slag === 'bh' ? G.bh2 : G[w.sk || 'fh'] : G.rust) * GRAAD; }
function buiten(x, lo, hi, s) { var d = x < lo ? lo - x : x > hi ? x - hi : 0; return d * d / (s * s); }
/* a: S schouder, L1, L2, P doel van het handvat, Y en Z racket, pool (kant van de elleboog), len en chir van de hand, k (plek van de vuist op het handvat), hs, N (stand van de palm in rust),
   R, F, O (lichaam), blad, piv (1 = het blad blijft op zijn plek), g0 gewenste greep, en de gewichten wG, wR, wS, wT, wE */
function greepKost(x, a, uit) {
  var Yx = a.Y.x, Yy = a.Y.y, Yz = a.Y.z, Zx = a.Z.x, Zy = a.Z.y, Zz = a.Z.z, Xx = Yy * Zz - Yz * Zy, Xy = Yz * Zx - Yx * Zz, Xz = Yx * Zy - Yy * Zx;
  /* racket kantelen (3: naar X, 4: naar Z) */
  var v = Math.hypot(x[3], x[4]), cv = Math.cos(v), sv = v > 1e-6 ? Math.sin(v) / v : 1, dx = (Xx * x[3] + Zx * x[4]) * sv, dy = (Xy * x[3] + Zy * x[4]) * sv, dz = (Xz * x[3] + Zz * x[4]) * sv;
  var yx = Yx * cv + dx, yy = Yy * cv + dy, yz = Yz * cv + dz, q = Zx * yx + Zy * yy + Zz * yz, zx = Zx - q * yx, zy = Zy - q * yy, zz = Zz - q * yz, l = 1 / (Math.hypot(zx, zy, zz) || 1); zx *= l; zy *= l; zz *= l;
  var ux = yy * zz - yz * zy, uy = yz * zx - yx * zz, uz = yx * zy - yy * zx;   /* Y x Z */
  var h = x[0] * a.hs + x[5], c = Math.cos(h), s = Math.sin(h), nx = zx * c + ux * s, ny = zy * c + uy * s, nz = zz * c + uz * s;
  var mx = ny * yz - nz * yy, my = nz * yx - nx * yz, mz = nx * yy - ny * yx, ct = Math.cos(x[1]), ss = Math.sin(x[1]), sg = -a.chir;
  var fx = ct * yx + sg * ss * mx, fy = ct * yy + sg * ss * my, fz = ct * yz + sg * ss * mz, sx = ss * yx - sg * ct * mx, sy = ss * yy - sg * ct * my, sz = ss * yz - sg * ct * mz;
  var bl = a.piv * a.blad, px = a.P.x + x[6] + bl * (Yx - yx), py = a.P.y + x[7] + bl * (Yy - yy), pz = a.P.z + x[8] + bl * (Yz - yz);
  var wx = px - a.k * yx - a.len * fx - a.pn * nx, wy = py - a.k * yy - a.len * fy - a.pn * ny, wz = pz - a.k * yz - a.len * fz - a.pn * nz;
  /* de arm */
  var ex = wx - a.S.x, ey = wy - a.S.y, ez = wz - a.S.z, D = Math.hypot(ex, ey, ez) || 1e-4, som = a.L1 + a.L2, d = clamp(D, som * 0.3, som * 0.995); ex /= D; ey /= D; ez /= D;
  var xx = (a.L1 * a.L1 - a.L2 * a.L2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, a.L1 * a.L1 - xx * xx)), pq = a.pool.x * ex + a.pool.y * ey + a.pool.z * ez, ax = a.pool.x - pq * ex, ay = a.pool.y - pq * ey, az = a.pool.z - pq * ez; l = Math.hypot(ax, ay, az);
  if (l < 1e-3) { ax = 0; ay = -1; az = 0; pq = -ey; ax -= pq * ex; ay -= pq * ey; az -= pq * ez; l = Math.hypot(ax, ay, az) || 1; } ax /= l; ay /= l; az /= l;
  var c2 = Math.cos(x[2] * a.hs), s2 = Math.sin(x[2] * a.hs), bx = ax * c2 + (ey * az - ez * ay) * s2, by = ay * c2 + (ez * ax - ex * az) * s2, bz = az * c2 + (ex * ay - ey * ax) * s2;
  var gx = ex * xx + bx * hh, gy = ey * xx + by * hh, gz = ez * xx + bz * hh, ox = (ex * d - gx) / a.L2, oy = (ey * d - gy) / a.L2, oz = (ez * d - gz) / a.L2;   /* elleboog, en richting van de onderarm */
  var on = ox * nx + oy * ny + oz * nz, os = ox * sx + oy * sy + oz * sz, of = ox * fx + oy * fy + oz * fz, buig = Math.atan2(-on, of), zij = Math.atan2(-os, of);
  /* hoe ver draait de onderarm? 0 = duim boven, zoals bij handen schudden */
  q = -(bx * ox + by * oy + bz * oz); var kx = -bx - q * ox, ky = -by - q * oy, kz = -bz - q * oz; l = Math.hypot(kx, ky, kz) || 1; kx /= l; ky /= l; kz /= l;
  var rx = oy * kz - oz * ky, ry = oz * kx - ox * kz, rz = ox * ky - oy * kx, tx = a.N[0] * kx + a.N[1] * rx, ty = a.N[0] * ky + a.N[1] * ry, tz = a.N[0] * kz + a.N[1] * rz;
  var dr = Math.atan2((ty * nz - tz * ny) * ox + (tz * nx - tx * nz) * oy + (tx * ny - ty * nx) * oz, tx * nx + ty * ny + tz * nz);
  if (uit) { uit.Y = new THREE.Vector3(yx, yy, yz); c = Math.cos(x[5]); s = Math.sin(x[5]); uit.Z = new THREE.Vector3(zx * c + ux * s, zy * c + uy * s, zz * c + uz * s); uit.f = new THREE.Vector3(fx, fy, fz); uit.n = new THREE.Vector3(nx, ny, nz); uit.W = new THREE.Vector3(wx, wy, wz); uit.pool = new THREE.Vector3(bx, by, bz); uit.draai = dr; uit.reik = D / som; uit.buig = buig; uit.zij = zij; }
  var g = x[0] - a.g0; g -= Math.round(g / Math.PI) * Math.PI;
  var kost = buiten(buig, -0.75, 0.3, 0.3) + 0.6 * (buig + 0.25) * (buig + 0.25) + buiten(zij, -0.48, 0.25, 0.17) + 0.12 * (zij + 0.1) * (zij + 0.1) * 8 + (of < 0 ? of * of * 40 : 0)
    + buiten(dr, -1.0, 1.0, 0.28) + 0.1 * dr * dr + 9 * (x[1] - a.sch) * (x[1] - a.sch) + buiten(x[1], 0.74, 1.5, 0.09)
    + a.wG * g * g * 5.2 + a.wE * x[2] * x[2] * 2 + buiten(x[2], -1.4, 1.4, 0.2) + a.wR * (x[3] * x[3] + x[4] * x[4]) * 8 + a.wS * x[5] * x[5] * 5 + a.wT * (x[6] * x[6] + x[7] * x[7] + x[8] * x[8]) * 100
    + buiten(D / som, 0.36, 0.97, 0.03);
  /* de elleboog blijft onder de schouder zolang de hand niet hoog is, en niets zit in het lichaam */
  kost += buiten(gy, -9, Math.max(-0.05 + (a.hoog || 0), wy - a.S.y + 0.05), 0.12) * 0.8 + a.vol * (inLijf(a, a.S.x + gx, a.S.y + gy, a.S.z + gz, 0.045) + inLijf(a, a.S.x + gx + ox * a.L2 * 0.5, a.S.y + gy + oy * a.L2 * 0.5, a.S.z + gz + oz * a.L2 * 0.5, 0.04) + inLijf(a, wx, wy, wz, 0.045) + inLijf(a, px + yx * a.blad * 0.45, py + yy * a.blad * 0.45, pz + yz * a.blad * 0.45, 0.05) + inLijf(a, px + yx * a.blad, py + yy * a.blad, pz + yz * a.blad, 0.09)
    + inLijf(a, px + yx * a.blad * 1.4, py + yy * a.blad * 1.4, pz + yz * a.blad * 1.4, 0.03));
  return kost;
}
function inLijf(a, x, y, z, r) { if (!a.X) return 0; var d = lijfDiep(a.X, x, y, z, r); return d * d * 2500; }
var GSTAP = [0.05, 0.03, 0.06, 0.04, 0.04, 0.05, 0.012, 0.012, 0.012], GMAX = [0.11, 0.05, 0.16, 0.09, 0.09, 0.11, 0.03, 0.03, 0.03];
/* een stap naar de laagste kost: per getal een parabool door drie punten */
function greepStap(x, a, n, m) {
  for (var r = 0; r < n; r++) {
   var v = x.slice();
   for (var i = 0; i < 9; i++) {
    if (a.vast && (a.vast >> i & 1)) continue; var h = GSTAP[i], o = x[i], k0 = greepKost(x, a); x[i] = o + h; var kp = greepKost(x, a); x[i] = o - h; var km = greepKost(x, a), b = kp - 2 * k0 + km, g = (kp - km) / 2, s = b > 1e-6 ? -g / b * h : -Math.sign(g) * GMAX[i];
    x[i] = o + clamp(s, -GMAX[i] * m, GMAX[i] * m);
  }
   /* gaat alles samen dezelfde kant uit, dan meteen nog een stuk verder */
   var kv = greepKost(x, a), w = x.map(function (q, i) { return q + (q - v[i]) * 1.6; }); if (greepKost(w, a) < kv) for (i = 0; i < 9; i++) x[i] = w[i];
  }
}
function greepZoek(st, a, dt) {
  if (!st.x) st.fout = 9;
  /* eerste keer, of al even een slechte stand: kijk ook ver weg */
  var rust = a.rust && st.x && st.u && !st.van && !(st.fout > 0), k = rust ? 0 : st.x ? greepKost(st.x, a) : 99; st.fout = k > 6 ? (st.fout || 0) + dt : 0;
  if (st.fout > 0.12) {
    var best = null, bk = st.x ? k - 1.5 : 1e9; for (var i = 0; i < 12; i++) for (var j = -1; j < 2; j++) { if (a.g180 && st.x && Math.abs(i * Math.PI / 6 - Math.PI) < 1.7) continue; var y = [a.g0 + i * Math.PI / 6, a.sch, j * 0.8, 0, 0, 0, 0, 0, 0]; greepStap(y, a, 3, 1.5); var q = greepKost(y, a); if (q < bk) { bk = q; best = y; } }
    if (best) { if (st.x) { st.van = st.u.slice(); st.tv = 0; best[0] += Math.round((st.x[0] - best[0]) / (2 * Math.PI)) * 2 * Math.PI; } st.x = best; } st.fout = -0.25;
  }
  if (!rust) greepStap(st.x, a, a.n || 3, clamp(dt / 0.0167, 0.3, 2) * 1.5);
  var u = st.x.slice(); if (st.van) { st.tv += dt / 0.22; if (st.tv >= 1) st.van = null; else { var m = smooth01(st.tv); for (i = 0; i < 9; i++) u[i] = st.van[i] + (st.x[i] - st.van[i]) * m; } }
  st.u = st.u || u; var d = 1 - Math.exp(-dt * (a.vlug || 30)); st.u = st.u.map(function (o, i) { return o + (u[i] - o) * d; });
  var uit = {}; uit.kost = greepKost(st.u, a, uit); return uit;
}

/* ---------- versie 236: de vrije hand op het racket ----------
   Vraag van Victor (met foto): "soms staan de handen niet zo gezond, bekijk nog eens de polsgewrichten". De vrije hand lag altijd op dezelfde manier op het racket en de pols moest maar volgen, tot 60 graden.
   Nu zoekt ook die hand elk beeld de natuurlijkste plek. De vier getallen (st.x): 0 kant van het racket waar de handpalm ligt (0 = van achter tegen het blad), 1 hoek tussen vingers en racket,
   2 elleboog rond de lijn schouder-pols, 3 hoger of lager op de hals (m).
   Vraag van Victor: "zorg dat de extra hand het racket altijd onderaan vastgrijpt". De handpalm wijst dus naar boven (wO), laag aan de hals, nooit over de bovenrand */
var SPV = [], SSTAP = [0.05, 0.05, 0.06, 0.01], SMAX = [0.14, 0.14, 0.18, 0.012]; for (var spi = 0; spi < 3; spi++) SPV.push(new THREE.Vector3());
function steunVer(M, i, nX, nZ, nY, hb) { var v = 0; for (var q = -Math.round(hb * 0.7); q <= hb * 0.5; q++) { var b = M.b[i + q], d = M.d[i + q]; if (b != null) v = Math.max(v, (b < 0.024 ? Math.hypot(b * nX, d * nZ) : b * nX + d * nZ) - nY * q * 0.01); } return v; }
/* hoe diep zit deze hand in het racket of in de vuist van de andere hand? Zelfde maat als handNaast, zodat die achteraf niets meer moet wegduwen */
function steunDiep(a, wx, wy, wz, fx, fy, fz, sx, sy, sz, nx, ny, nz) {
  var Y = a.Y, Z = a.Z, X = a.Xr, G = a.G, M = a.M, L = a.len, p = SPV[0], best = 0, q = 0.6 * L;
  p.set(wx + fx * q - nx * 0.02 - G.x, wy + fy * q - ny * 0.02 - G.y, wz + fz * q - nz * 0.02 - G.z); var kx = p.dot(X) < 0 ? -1 : 1, kz = p.dot(Z) < 0 ? -1 : 1;
  for (var i = 0; i < HANDPUNT.length; i++) {
    var h = HANDPUNT[i], hf = h[0] * L, hs = h[1] * L, hn = h[2] * L, dk = h[3] * L - DRUK, e; p.set(wx + fx * hf + sx * hs + nx * hn, wy + fy * hf + sy * hs + ny * hn, wz + fz * hf + sz * hs + nz * hn);
    if (a.V) { e = vuistDiep(a.V, p, dk); if (e > best) best = e; }
    p.sub(G); var j = Math.round(p.dot(Y) * 100), b = M.vb[j]; if (b == null) continue; var d = M.vd[j], w = p.dot(X), c = p.dot(Z);
    if (b < 0.024) { var hh = Math.hypot(w, c) || 1e-4; e = dk + b * d * hh / Math.sqrt(b * b * c * c + d * d * w * w + 1e-12) - hh; }
    else e = b + dk > Math.abs(w) && d + dk > kz * c ? Math.min(b + dk - kx * w, d + dk - kz * c) : 0;
    if (e > best) best = e;
  }
  return best;
}
function steunKost(x, a, uit) {
  var Y = a.Y, Z = a.Z, X = a.Xr, U = a.U, c = Math.cos(x[0]), s = Math.sin(x[0]), nx = Z.x * c + U.x * s, ny = Z.y * c + U.y * s, nz = Z.z * c + U.z * s, h = a.h0 + x[3], hi = h * 100, i0 = Math.floor(hi), fr = hi - i0, M = a.M, nXr = nx * X.x + ny * X.y + nz * X.z;
  /* de rand loopt schuin weg naar het blad: de hand ligt er evenwijdig aan */
  var i1 = i0 + (fr > 0.5 ? 1 : 0), ks = -Math.sign(nXr) * clamp(((M.b[i1 + 3] || 0.05) - (M.b[i1 - 3] || 0.02)) / 0.06, 0, 0.9) * Math.abs(nXr), l = 1 / Math.sqrt(1 + ks * ks), yx = (Y.x + X.x * ks) * l, yy = (Y.y + X.y * ks) * l, yz = (Y.z + X.z * ks) * l;
  var q = nx * yx + ny * yy + nz * yz; nx -= q * yx; ny -= q * yy; nz -= q * yz; l = 1 / Math.hypot(nx, ny, nz); nx *= l; ny *= l; nz *= l;
  var mx = ny * yz - nz * yy, my = nz * yx - nx * yz, mz = nx * yy - ny * yx, ct = Math.cos(x[1]), ss = Math.sin(x[1]), sg = -a.chir;
  var fx = ct * yx + sg * ss * mx, fy = ct * yy + sg * ss * my, fz = ct * yz + sg * ss * mz, sx = ss * yx - sg * ct * mx, sy = ss * yy - sg * ct * my, sz = ss * yz - sg * ct * mz;
  var aX = Math.abs(nx * X.x + ny * X.y + nz * X.z), aZ = Math.abs(nx * Z.x + ny * Z.y + nz * Z.z), nY = nx * Y.x + ny * Y.y + nz * Y.z, hb = a.len * 100, plat = smooth01(((M.vb[i1] || 0.05) - 0.022) / 0.016), ver = mix2(steunVer(M, i0, aX, aZ, nY, hb), steunVer(M, i0 + 1, aX, aZ, nY, hb), fr) + 0.01 * plat + 0.175 * a.len;
  var wx = a.G.x + Y.x * h - nx * ver - fx * a.len, wy = a.G.y + Y.y * h - ny * ver - fy * a.len, wz = a.G.z + Y.z * h - nz * ver - fz * a.len;
  /* de arm, zoals in greepKost */
  var ex = wx - a.S.x, ey = wy - a.S.y, ez = wz - a.S.z, D = Math.hypot(ex, ey, ez) || 1e-4, som = a.L1 + a.L2, d = clamp(D, som * 0.3, som * 0.995); ex /= D; ey /= D; ez /= D;
  var xx = (a.L1 * a.L1 - a.L2 * a.L2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, a.L1 * a.L1 - xx * xx)), pq = a.pool.x * ex + a.pool.y * ey + a.pool.z * ez, ax = a.pool.x - pq * ex, ay = a.pool.y - pq * ey, az = a.pool.z - pq * ez; l = Math.hypot(ax, ay, az);
  if (l < 1e-3) { ax = 0; ay = -1; az = 0; pq = -ey; ax -= pq * ex; ay -= pq * ey; az -= pq * ez; l = Math.hypot(ax, ay, az) || 1; } ax /= l; ay /= l; az /= l;
  var c2 = Math.cos(x[2] * a.hs), s2 = Math.sin(x[2] * a.hs), bx = ax * c2 + (ey * az - ez * ay) * s2, by = ay * c2 + (ez * ax - ex * az) * s2, bz = az * c2 + (ex * ay - ey * ax) * s2;
  var gx = ex * xx + bx * hh, gy = ey * xx + by * hh, gz = ez * xx + bz * hh, ox = (ex * d - gx) / a.L2, oy = (ey * d - gy) / a.L2, oz = (ez * d - gz) / a.L2;
  var on = ox * nx + oy * ny + oz * nz, os = ox * sx + oy * sy + oz * sz, of = ox * fx + oy * fy + oz * fz, buig = Math.atan2(-on, of), zij = Math.atan2(-os, of);
  q = -(bx * ox + by * oy + bz * oz); var kx = -bx - q * ox, ky = -by - q * oy, kz = -bz - q * oz; l = Math.hypot(kx, ky, kz) || 1; kx /= l; ky /= l; kz /= l;
  var rx = oy * kz - oz * ky, ry = oz * kx - ox * kz, rz = ox * ky - oy * kx, tx = a.N[0] * kx + a.N[1] * rx, ty = a.N[0] * ky + a.N[1] * ry, tz = a.N[0] * kz + a.N[1] * rz;
  var dr = Math.atan2((ty * nz - tz * ny) * ox + (tz * nx - tx * nz) * oy + (tx * ny - ty * nx) * oz, tx * nx + ty * ny + tz * nz);
  if (uit) { uit.f = new THREE.Vector3(fx, fy, fz); uit.n = new THREE.Vector3(nx, ny, nz); uit.W = new THREE.Vector3(wx, wy, wz); uit.pool = new THREE.Vector3(bx, by, bz); uit.buig = buig; uit.zij = zij; uit.draai = dr; uit.reik = D / som; }
  var s2f = Math.sin(2 * x[0]), kost = buiten(buig, -0.55, 0.42, 0.2) + 1.2 * (buig + 0.08) * (buig + 0.08) + buiten(zij, -0.34, 0.2, 0.12) + 2 * (zij + 0.06) * (zij + 0.06) + (of < 0 ? 20 * of * of : 0) + buiten(dr, -1.4, 1.4, 0.25) + 0.12 * dr * dr
    + a.wE * x[2] * x[2] + buiten(x[2], -1.3, 1.3, 0.2) + 160 * x[3] * x[3] + buiten(x[3], -0.012, 0.06, 0.012) + buiten(D / som, 0.36, 0.96, 0.03) + 1.6 * s2f * s2f * plat + (ss < 0.1 ? 3 * (0.1 - ss) * (0.1 - ss) : 0)
    + 0.45 * (1 - (nx * a.wil.x + ny * a.wil.y + nz * a.wil.z)) + a.wO * buiten(ny, 0.8 * Math.sqrt(Math.max(0, 1 - Y.y * Y.y)), 9, 0.3) + buiten(fx * a.F.x + fy * a.F.y + fz * a.F.z, -0.25, 9, 0.25) + buiten(gy, -9, Math.max(-0.05, wy - a.S.y + 0.05), 0.12) * 0.8;
  /* niet in de andere hand, niet met de onderarm door het racket, niet in het lichaam */
  if (a.V) { for (var i = 0; i < 4; i++) { var z = [0, 0.6, 1, 1][i] * a.len, zs = [0, 0, 0.32, -0.32][i] * a.len, v = vuistDiep(a.V, SPV[0].set(wx + fx * z + sx * zs, wy + fy * z + sy * zs, wz + fz * z + sz * zs), i > 1 ? 0.014 : 0.026); if (v > 0) kost += v * v * 6000; } }
  for (i = 1; i < 4; i++) { v = racketDiep(M, a.G, Y, Z, SPV[1].set(wx - ox * 0.055 * i, wy - oy * 0.055 * i, wz - oz * 0.055 * i), 0.034); if (v > 0) kost += v * v * 3000; }
  v = steunDiep(a, wx, wy, wz, fx, fy, fz, sx, sy, sz, nx, ny, nz); if (v > 0) kost += v * v * 3000;
  if (a.X) kost += inLijf(a, a.S.x + gx, a.S.y + gy, a.S.z + gz, 0.045) + inLijf(a, wx - ox * a.L2 * 0.5, wy - oy * a.L2 * 0.5, wz - oz * a.L2 * 0.5, 0.04) + inLijf(a, wx, wy, wz, 0.04) + inLijf(a, wx + fx * a.len * 1.7, wy + fy * a.len * 1.7, wz + fz * a.len * 1.7, 0.012);
  return kost;
}
function mix2(a, b, t) { return a + (b - a) * t; }
function steunStap(x, a, n, m) {
  for (var r = 0; r < n; r++) for (var i = 0; i < 4; i++) { var h = SSTAP[i], o = x[i], k0 = steunKost(x, a); x[i] = o + h; var kp = steunKost(x, a); x[i] = o - h; var km = steunKost(x, a), b = kp - 2 * k0 + km, g = (kp - km) / 2; x[i] = o + clamp(b > 1e-6 ? -g / b * h : -Math.sign(g) * SMAX[i], -SMAX[i] * m, SMAX[i] * m); if (steunKost(x, a) > k0) x[i] = kp < k0 && kp < km ? o + h : km < k0 ? o - h : o; }
}
function steunZoek(st, a, dt, vlug) {
  var rust = a.rust && st.x && st.u && !st.van && !(st.fout > 0), k = rust ? 0 : st.x ? steunKost(st.x, a) : 99, i, j, y, q; st.fout = !st.x ? 9 : k > (STUDIO ? 1.3 : 3.5) ? (st.fout || 0) + dt : 0;
  if (st.fout > 0.15) {   /* eerste keer, of al even niet goed: kijk overal rond het racket */
    var L = []; for (i = 0; i < 12; i++) for (j = 0; j < 12; j++) { y = [i * Math.PI / 6, j * Math.PI / 6, 0, 0.01]; L.push([steunKost(y, a), y]); }
    L.sort(function (p, r) { return p[0] - r[0]; }); L = L.slice(0, 8); L.forEach(function (p) { steunStap(p[1], a, 5, 1.5); p[0] = steunKost(p[1], a); }); L.sort(function (p, r) { return p[0] - r[0]; });
    if (!st.x || L[0][0] < k - (STUDIO ? 0.6 : 1)) { q = L[0][1]; if (st.x) { st.van = st.u.slice(); st.tv = 0; for (i = 0; i < 2; i++) q[i] += Math.round((st.x[i] - q[i]) / (2 * Math.PI)) * 2 * Math.PI; } steunStap(q, a, 6, 1); st.x = q; } st.fout = STUDIO ? -0.45 : -0.25;
  }
  if (!rust) steunStap(st.x, a, perf3.stap.zuinig && !STUDIO ? 1 : 2, clamp(dt / 0.0167, 0.3, 2));
  var u = st.x.slice(); if (st.van) { st.tv += dt / (STUDIO ? 0.7 : 0.35); if (st.tv >= 1) st.van = null; else { var m = smooth01(st.tv); for (i = 0; i < 4; i++) u[i] = st.van[i] + (st.x[i] - st.van[i]) * m; } }
  st.u = st.u || u; var d = 1 - Math.exp(-dt * vlug); st.u = st.u.map(function (o, n) { return o + (u[n] - o) * d; }); var uit = {}; uit.kost = steunKost(st.u, a, uit); return uit;
}
/* de vrije pols blijft binnen wat gezond is: naar de handpalm en naar achter meer dan opzij. L = [handpalm, achter, duim, pink] in graden */
function polsGezond(Fg, onder, L) {
  var fr = handFrame(Fg); if (!fr) return; var o = fr.W.clone().sub(wpos(onder)).normalize(), of = clamp(o.dot(fr.f), -1, 1), an = -o.dot(fr.n), as = -o.dot(fr.s), h = Math.acos(of), l = Math.hypot(an, as); if (h < 0.05 || l < 1e-4) return;
  var b = h * an / l / GRAAD, z = h * as / l / GRAAD, v = Math.hypot(b / (b > 0 ? L[0] : L[1]), z / (z > 0 ? L[2] : L[3])); if (v <= 1) return;
  var ax = new THREE.Vector3().crossVectors(fr.f, o); if (ax.lengthSq() < 1e-8) return; rotBoneWorld(Fg.hand, new THREE.Quaternion().setFromAxisAngle(ax.normalize(), h * (1 - 1 / v)));
}

/* ---------- de hand omsluit het handvat ---------- */
var RQ1 = null, RQ2 = null, RQ3 = null;
function rotBoneWorld(bone, qw) {
  bone.parent.getWorldQuaternion(RQ1); bone.hoek(RQ3); RQ2.copy(qw).multiply(RQ3);
  bone.quaternion.copy(RQ1.invert().multiply(RQ2)); bone.updateMatrixWorld(true);
}
function handFrame(Fg) {
  var W = wpos(Fg.hand), M = Fg.fingers[1][0] ? wpos(Fg.fingers[1][0]) : null, I = Fg.fingers[0][0] ? wpos(Fg.fingers[0][0]) : null, P = Fg.fingers[3][0] ? wpos(Fg.fingers[3][0]) : null, T = Fg.thumb[0] ? wpos(Fg.thumb[0]) : null;
  if (!M || !I || !P || !T) return null;
  var f = M.clone().sub(W).normalize(), s = I.clone().sub(P); s.addScaledVector(f, -s.dot(f)).normalize();
  var n = new THREE.Vector3().crossVectors(f, s); if (n.dot(T.clone().sub(W)) < 0) n.negate();      // palmkant: waar de duim zit
  return { W: W, f: f, s: s, n: n, len: M.distanceTo(W), chir: Math.sign(n.dot(new THREE.Vector3().crossVectors(f, s))) || 1 };
}
/* draai de hand zodat ze dwars om het handvat staat (wijsvingerkant naar het blad), met zo weinig mogelijk knik in de pols */
function orientHand(Fg, Yr, fa, st) {
  var fr = handFrame(Fg); if (!fr) return null;
  var ft = fr.f.clone().addScaledVector(Yr, -fr.f.dot(Yr)); var lf = ft.length();
  /* versie 220: wijst het racket in het verlengde van de onderarm, dan kantelt de pols naar de pinkkant (zoals bij een echte greep). Vroeger was de stand dan toeval */
  if (lf < 0.6) { var kb = 1 - smooth01((lf - 0.3) / 0.3), boog = fr.f.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(fr.s, Yr)); ft.multiplyScalar(1 / Math.max(lf, 1e-3)).multiplyScalar(1 - kb).addScaledVector(boog, kb); lf = ft.length(); }
  if (st && st.f) {   /* en ze draait vloeiend rond het handvat */
    var vo = st.f.clone().addScaledVector(Yr, -st.f.dot(Yr));
    if (vo.lengthSq() > 1e-3) { vo.normalize(); var hf = lf > 1e-3 ? Math.atan2(new THREE.Vector3().crossVectors(vo, ft).dot(Yr) / lf, clamp(vo.dot(ft) / lf, -1, 1)) : 0, mf = 22 * st.dt; ft = vo.applyAxisAngle(Yr, clamp(hf * (1 - Math.exp(-st.dt * 40)) * smooth01(lf / 0.3), -mf, mf)); }
  }
  if (ft.lengthSq() < 1e-6) ft = fr.n.clone(); ft.normalize();
  if (fa) {
    // een echte pols buigt maar zo'n 55 graden ten opzichte van de onderarm: verder draait de hand niet, het racket volgt dan de hand
    var lim = 55 * Math.PI / 180, ang = Math.acos(clamp(ft.dot(fa), -1, 1));
    if (ang > lim) { var ax = new THREE.Vector3().crossVectors(fa, ft); if (ax.lengthSq() < 1e-8) ax = fr.s.clone(); ax.normalize(); ft = fa.clone().applyAxisAngle(ax, lim).normalize(); }
  }
  var st = Yr.clone().addScaledVector(ft, -Yr.dot(ft)); if (st.lengthSq() < 1e-6) st = fr.s.clone(); st.normalize();
  var nt = new THREE.Vector3().crossVectors(ft, st).multiplyScalar(fr.chir);
  var Mf = new THREE.Matrix4().makeBasis(fr.f, fr.s, fr.n), Mt = new THREE.Matrix4().makeBasis(ft, st, nt);
  rotBoneWorld(Fg.hand, new THREE.Quaternion().setFromRotationMatrix(Mt.multiply(Mf.clone().transpose())));
  var out = handFrame(Fg); if (out) out.Y = st; return out;
}
function bendToward(bone, child, axis, ang, toward) {
  if (!bone || !child) return;
  var d = wpos(child).sub(wpos(bone)).normalize(), r = d.clone().applyAxisAngle(axis, ang);
  if (r.dot(toward) < d.dot(toward)) ang = -ang;
  rotBoneWorld(bone, new THREE.Quaternion().setFromAxisAngle(axis, ang));
}
/* vingers sluiten om het handvat, duim eroverheen */
function curlFingers(Fg, fr, amount) {
  if (!fr) return;
  var A = [1.2, 1.45, 0.95];
  Fg.fingers.forEach(function (ch, fi) {
    for (var i = 0; i < 3; i++) { var ax = new THREE.Vector3().crossVectors(wpos(ch[i + 1] || ch[i]).sub(wpos(ch[i])).normalize(), fr.n); if (ax.lengthSq() < 1e-6) ax = fr.s.clone(); ax.normalize(); bendToward(ch[i], ch[i + 1], ax, A[i] * amount * (fi === 3 ? 1.05 : 1), fr.n); }
  });
  duimKrom(Fg.thumb, fr, amount);
}
function duimKrom(t, fr, amount) {
  if (t[0] && t[1]) bendToward(t[0], t[1], fr.f, 0.55 * amount, fr.n);
  for (var k = 1; k < 3; k++) if (t[k] && t[k + 1]) { var ax2 = new THREE.Vector3().crossVectors(wpos(t[k + 1]).sub(wpos(t[k])).normalize(), fr.n); if (ax2.lengthSq() > 1e-6) bendToward(t[k], t[k + 1], ax2.normalize(), 0.45 * amount, fr.f.clone().add(fr.n)); }
}
/* ---------- versie 229: een hand in rust ----------
   Vraag van Victor: de vingers leken op klauwen. Ze stonden wijd uit elkaar (de pink 24 graden opzij) en plooiden allemaal even ver. In een echte hand in rust liggen de vingers losjes naast elkaar
   en plooit elke vinger iets meer dan de vorige, van wijsvinger naar pink, met de duim ernaast. Per stand in graden: knokkel, midden, top, opzij (wijsvinger tot pink), en de drie kootjes van de duim als
   richting (langs de hand, naar de wijsvingerkant, naar de handpalm) */
var VINGER = {
  open: [[5, 9, 12, 13], [14, 16, 18, 18], [6, 8, 8, 8], [7, 1, -5, -13], [[0.62, 0.68, 0.4], [0.76, 0.56, 0.3], [0.84, 0.46, 0.26]]],
  los: [[21, 28, 34, 38], [27, 33, 37, 37], [12, 15, 17, 17], [2, -1, -4, -8], [[0.7, 0.55, 0.42], [0.88, 0.33, 0.3], [0.93, 0.16, 0.28]]],
  vuist: [[66, 72, 76, 78], [84, 90, 92, 90], [42, 45, 46, 46], [3, 0, -3, -6], [[0.66, 0.42, 0.62], [0.68, -0.12, 0.72], [0.42, -0.6, 0.68]]],
  zij: [[12, 15, 18, 22], [20, 22, 24, 25], [9, 10, 11, 12], [2, -1, -3, -6], [[0.72, 0.62, 0.3], [0.86, 0.48, 0.16], [0.92, 0.38, 0.1]]],
  steun: [[4, 5, 7, 9], [58, 60, 62, 62], [30, 32, 34, 34], [3, 0, -3, -6], [[0.55, 0.8, 0.12], [0.6, 0.79, 0.06], [0.66, 0.75, 0.02]]]
};
Object.keys(VINGER).forEach(function (n) { var v = VINGER[n]; VINGER[n] = [].concat(v[0], v[1], v[2], v[3], v[4][0], v[4][1], v[4][2]); });
/* k = hoe ver de hand dicht is: 0,15 open, 0,3 los, 0,95 een vuist */
function vingerStand(k) { return k < 0.3 ? mengRij(VINGER.open, VINGER.los, clamp((k - 0.12) / 0.18, 0, 1)) : mengRij(VINGER.los, VINGER.vuist, clamp((k - 0.3) / 0.65, 0, 1)); }
/* versie 230 (vraag van Victor: "zorg dat de vingers ook nergens meer doorgaan"): de botjes van een vinger liggen vlak onder de rug van de hand, het vlees zit aan de kant van de handpalm.
   VLEES = per vinger en kootje: hoe ver ligt het midden van de vinger van het bot, en hoe dik is hij, als deel van de lengte van de hand (nagemeten op de vier modellen). DUIMDIK = de duim, daar ligt het bot in het midden.
   DRUK = zoveel geeft de huid mee als ze ergens op ligt */
var VLEES = [[[0.047, 0.088], [0.043, 0.084], [0.025, 0.07]], [[0.057, 0.098], [0.045, 0.086], [0.025, 0.07]], [[0.053, 0.09], [0.045, 0.074], [0.028, 0.069]], [[0.035, 0.076], [0.0225, 0.0635], [0.025, 0.057]]], DUIMDIK = [0.14, 0.132, 0.09], DRUK = 0.0012;
/* van het bot tot het midden van een handvat in de handpalm, en hoe dik de handpalm zelf is */
function palmDik(len) { return 0.0174 + len * 0.238; }
/* hoe ver kan dit kootje dicht (hoogstens max) voor de vinger of het volgende kootje iets raakt? a = begin, h = stand van het vorige kootje, l en ln = lengte van dit en het volgende, V = vlees van deze vinger, len = lengte van de hand */
function raakHoek(a, u, n, h, l, ln, j, max, weg, V, len) {
  var d = new THREE.Vector3(), e = new THREE.Vector3(), p = new THREE.Vector3(), st = 0.1, x = j ? 0 : -0.45, A = V[j], B = V[j + 1];
  function op(t, v, k) { return weg(p.copy(a).addScaledVector(d, t).addScaledVector(e, v[0] * len * k), v[1] * len * k - DRUK); }
  function diep(y) { var c = Math.cos(h + y), s = Math.sin(h + y); d.copy(u).multiplyScalar(c).addScaledVector(n, s); e.copy(n).multiplyScalar(c).addScaledVector(u, -s); var m = Math.max(op(l, A, 1), op(l * 0.55, A, 1), op(l * 0.2, A, 1.13)); if (B && m < 0.001) m = Math.max(m, op(l + ln * 0.2, B, 1.13), op(l + ln * 0.55, B, 1), op(l + ln, B, 1)); return m - 0.0006; }
  if (max <= x) return max; if (diep(max) <= 0 && diep(max * 0.7) <= 0 && diep(max * 0.35) <= 0) return max;
  while (x < max && diep(x + st) <= 0) x += st; if (x < max) { var lo = x, hi = x + st; for (var k = 0; k < 4; k++) { var m = (lo + hi) / 2; if (diep(m) <= 0) lo = m; else hi = m; } x = lo; } return Math.min(x, max);
}
/* vingers veranderen nooit met een schok: onthoud de stand van elk kootje */
function vingerRust(Fg, i, x, dt) { var L = Fg.vk || (Fg.vk = []); if (L[i] == null || !dt) L[i] = x; else L[i] += (x - L[i]) * (1 - Math.exp(-dt * (x < L[i] ? 60 : 16))); return L[i]; }   /* sluiten gaat rustig, opengaan omdat er iets zit gaat vlug */
/* zet de vingers in stand v (fr = handFrame). t = seconden: dan leven ze een beetje, elke vinger op zijn eigen tel. weg(p, dikte) = hoe diep zit een punt ergens in: een vinger sluit niet verder dan tot hij iets raakt */
function zetVingers(Fg, fr, v, t, weg, dt) {
  if (!fr) return; var u = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), a, b;
  function richt(bot, kind, naar) { a = wpos(bot); b = wpos(kind).sub(a).normalize(); rotBoneWorld(bot, q.setFromUnitVectors(b, naar)); }
  Fg.fingers.forEach(function (ch, i) {
    if (!ch[0] || !ch[1] || !ch[2] || !ch[3]) return; var sp = v[12 + i] * GRAAD, lev = t == null ? 0 : (Math.sin(t * 0.7 + i * 0.55) * 1.6 + Math.sin(t * 1.9 + i * 2.1) * 0.8), h = 0; u.copy(fr.f).multiplyScalar(Math.cos(sp)).addScaledVector(fr.s, Math.sin(sp));
    for (var j = 0; j < 3; j++) {
      var x = (v[j * 4 + i] + lev * (j ? 1 : 0.6)) * GRAAD; if (weg) { a = wpos(ch[j]); b = wpos(ch[j + 1]); x = raakHoek(a, u, fr.n, h, a.distanceTo(b), j < 2 ? b.distanceTo(wpos(ch[j + 2])) : 0, j, x, weg, VLEES[i], fr.len); }
      h += vingerRust(Fg, i * 3 + j, x, dt); d.copy(u).multiplyScalar(Math.cos(h)).addScaledVector(fr.n, Math.sin(h)); richt(ch[j], ch[j + 1], d);
    }
  });
  /* de duim: zit hij ergens in, dan draait hij van de handpalm weg tot hij ernaast of erop ligt */
  var D = Fg.thumb, lt = t == null ? 0 : Math.sin(t * 0.8 + 4) * 0.03, uitw = 0; if (!D[0] || !D[1] || !D[2] || !D[3]) return;
  var beste = 9, bu = 0, kant2 = 1;
  for (var kd = 0; kd < 13; kd++) {
    if (kd === 6) { if (beste < 0.004) break; kant2 = -1; uitw = -0.2; } if (kd === 12) uitw = bu;   /* lukt het niet van de handpalm weg, dan probeert hij de andere kant, en neemt de beste */
    for (var j = 0; j < 3; j++) richt(D[j], D[j + 1], d.copy(fr.f).multiplyScalar(v[16 + j * 3]).addScaledVector(fr.s, v[17 + j * 3] + uitw * 0.25).addScaledVector(fr.n, v[18 + j * 3] + lt - uitw * (j ? 1.1 : 0.75)).normalize());
    if (!weg) break; var md = 0; for (j = 1; j < 4; j++) { var dk = DUIMDIK[j - 1] * fr.len - DRUK; md = Math.max(md, weg(wpos(D[j]), dk)); if (j > 1) md = Math.max(md, weg(a.copy(wpos(D[j - 1])).lerp(wpos(D[j]), 0.5), dk)); } if (md < beste) { beste = md; bu = uitw; } if (md < 0.0015) break; uitw = clamp(uitw + kant2 * (0.12 + md / 0.05), -1.1, 1.5);
  }
}
/* versie 229: hoe breed en hoe dik is dit racket op elke hoogte (per cm, gerekend vanaf het midden van de greep)? Een keer gemeten per racket. Zo sluit de vrije hand echt om de hals, en gaat er geen vinger door */
function racketMaat(H3) {
  var K = H3.racket; if (!K) return null; if (K.userData.maat) return K.userData.maat; var M = { b: {}, d: {} }, inv = new THREE.Matrix4(), q = new THREE.Matrix4(), v = new THREE.Vector3(); K.updateMatrixWorld(true); inv.copy(K.matrixWorld).invert();
  K.traverse(function (m) { if (!m.isMesh || !m.geometry.attributes.position) return; var pa = m.geometry.attributes.position; q.multiplyMatrices(inv, m.matrixWorld); for (var i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(q); var r = Math.round(v.y * 100); M.b[r] = Math.max(M.b[r] || 0, Math.abs(v.x)); M.d[r] = Math.max(M.d[r] || 0, Math.abs(v.z)); } });
  var l = Object.keys(M.b).map(Number), a = Math.min.apply(null, l), e = Math.max.apply(null, l); [M.b, M.d].forEach(function (o) { for (var r = a; r <= e; r++) if (o[r] == null) { var s = r; while (o[s] == null) s++; o[r] = o[r - 1] + (o[s] - o[r - 1]) / (s - r + 1); } });
  /* versie 230: vb en vd = hetzelfde, maar elke hoogte kijkt ook 1 cm hoger en lager. Een vinger is zelf ook dik: zo blijft hij uit de rand waar de grip begint */
  M.vb = {}; M.vd = {}; for (var r = a; r <= e; r++) { M.vb[r] = Math.max(M.b[r], M.b[r - 1] || 0, M.b[r + 1] || 0); M.vd[r] = Math.max(M.d[r], M.d[r - 1] || 0, M.d[r + 1] || 0); }
  return (K.userData.maat = M);
}
/* hoe diep zit punt p (dikte r) in het racket? G = midden van de greep, Y en Z = de assen van het racket */
function racketDiep(M, G, Y, Z, p, r, naast) {
  var x = p.x - G.x, y = p.y - G.y, z = p.z - G.z, a = Y.x * x + Y.y * y + Y.z * z, i = Math.round(a * 100), Mb = r > 0.004 ? M.vb : M.b, Md = r > 0.004 ? M.vd : M.d, b = Mb[i]; if (b == null) return 0; var c = Math.abs(Z.x * x + Z.y * y + Z.z * z), w = Math.sqrt(Math.max(0, x * x + y * y + z * z - a * a - c * c));
  if (b < 0.024) { var h = Math.sqrt(w * w + c * c) || 1e-4, e = Md[i]; e = r + b * e * h / Math.sqrt(b * b * c * c + e * e * w * w + 1e-12) - h; return naast ? e : Math.max(0, e); }   /* het handvat is rond, het blad is plat */
  e = Math.min(b + r - w, Md[i] + r - c); return naast ? e : Math.max(0, e);
}
/* voor de vingers van de hand die het racket vasthoudt (G = midden van de greep): hoe diep zit een punt erin, en welke kant is naar buiten */
function inGreep(H3, G, Y, Z) { var M = racketMaat(H3); if (!M) return null; var f = function (p, r) { return racketDiep(M, G, Y, Z, p, r); }; f.uit = function (p) { var v = p.clone().sub(G); return v.addScaledVector(Y, -v.dot(Y)).normalize(); }; f.diep = function (p) { return racketDiep(M, G, Y, Z, p, 0, 1); }; return f; }
/* versie 230: zit de vrije hand ergens in het racket (tijdens een slag, of onderweg naar de hals), hoeveel moet ze dan opzij? G = midden van de greep, Y en Z = de assen van het racket, fr = handFrame.
   HANDPUNT = punten van handpalm en vingers, als deel van de lengte van de hand: vooruit, naar de wijsvinger, naar de handpalm, en hoe dik */
var HANDPUNT = [[0.2, -0.12, 0.07, 0.14], [0.2, 0.16, 0.08, 0.15], [0.6, -0.3, 0.05, 0.12], [0.6, 0, 0.06, 0.13], [0.6, 0.28, 0.06, 0.13], [0.95, -0.34, 0.05, 0.1], [0.95, 0, 0.055, 0.11], [0.95, 0.3, 0.05, 0.1], [1.3, -0.3, 0.05, 0.075], [1.35, 0, 0.055, 0.085], [1.3, 0.27, 0.05, 0.08], [1.55, -0.3, 0.06, 0.07], [1.62, 0, 0.06, 0.075], [1.55, 0.24, 0.06, 0.07], [1.82, 0.02, 0.07, 0.07]];
function vuistDiep(V, p, r) { var t = clamp((p.x - V.m.x) * V.u.x + (p.y - V.m.y) * V.u.y + (p.z - V.m.z) * V.u.z, -V.h, V.h), x = p.x - V.m.x - V.u.x * t, y = p.y - V.m.y - V.u.y * t, z = p.z - V.m.z - V.u.z * t; return V.r + r - Math.sqrt(x * x + y * y + z * z); }   /* hoe diep in de vuist van de slaghand (m = midden, u = langs het handvat, h = halve lengte, r = dikte) */
function handNaast(M, G, Y, Z, fr, vuist) {
  var X = new THREE.Vector3().crossVectors(Y, Z), uit = new THREE.Vector3(), p = new THREE.Vector3(), r = new THREE.Vector3(), L = fr.len;
  /* de hele hand kiest een kant van het blad, anders duwen vingers en handpalm elkaar tegen */
  p.copy(fr.W).addScaledVector(fr.f, 0.6 * L).addScaledVector(fr.n, -0.02).sub(G); var sx = p.dot(X) < 0 ? -1 : 1, sz = p.dot(Z) < 0 ? -1 : 1;
  for (var n = 0; n < 8; n++) {
    var best = 0.0012; r.set(0, 0, 0);
    HANDPUNT.forEach(function (h) {
      p.copy(fr.W).add(uit).addScaledVector(fr.f, h[0] * L).addScaledVector(fr.s, h[1] * L).addScaledVector(fr.n, h[2] * L); if (vuist) { var dv = vuistDiep(vuist, p, h[3] * L - DRUK); if (dv > best) { best = dv; r.copy(p).sub(vuist.m); r.addScaledVector(vuist.u, -clamp(r.dot(vuist.u), -vuist.h, vuist.h)).normalize(); } }
      p.sub(G); var i = Math.round(p.dot(Y) * 100), b = M.vb[i]; if (b == null) return;
      var d = M.vd[i], w = p.dot(X), c = p.dot(Z), dk = h[3] * L - DRUK;
      if (b < 0.024) { var hh = Math.hypot(w, c) || 1e-4, e = dk + b * d * hh / Math.sqrt(b * b * c * c + d * d * w * w + 1e-12) - hh; if (e > best) { best = e; r.set(0, 0, 0).addScaledVector(X, w / hh).addScaledVector(Z, c / hh); } }
      else if (b + dk > Math.abs(w) && d + dk > sz * c) { var e1 = b + dk - sx * w, e2 = d + dk - sz * c, m = Math.min(e1, e2); if (m > best) { best = m; r.copy(e2 <= e1 ? Z : X).multiplyScalar(e2 <= e1 ? sz : sx); } }
    });
    if (!r.lengthSq()) break; uit.addScaledVector(r, best);
  }
  return uit;
}
/* versie 268: op een trage laptop (zuinig) zoeken de vingers maar om de drie beelden hun plek, elke speler op zijn beurt. Daartussen houden ze hun stand in de hand */
function beurtRust(H3) { return !!perf3.stap.zuinig && !STUDIO && ((G3.beeld || 0) + H3.g.id) % 2 === 1; }   /* om het andere beeld blijft de gevonden stand van arm en greep gewoon staan (ze ligt vast aan het racket, dus ze beweegt mee) */
function handBeurt(H3, Fg, wat, dt, f) {
  if (!perf3.stap.zuinig || STUDIO || !Fg.hand) { Fg.zk = null; return f(dt); }
  var Z = Fg.zk || (Fg.zk = {}), V = Z[wat], i; if (V) V.t += dt;
  if (V && ((G3.beeld || 0) + H3.g.id) % 3 && Z.wat === wat.charAt(0)) { if (wat !== 'd1') for (i = 0; i < V.b.length; i++) V.b[i].quaternion.copy(V.q[i]); Fg.hand.updateMatrixWorld(true); return; }
  f(V ? Math.min(0.2, V.t) : dt); Z.wat = wat.charAt(0);
  if (!V) { V = Z[wat] = { b: [], q: [], t: 0 }; Fg.fingers.concat([Fg.thumb]).forEach(function (ch) { ch.forEach(function (b) { if (b) { V.b.push(b); V.q.push(new THREE.Quaternion()); } }); }); }
  V.t = 0; for (i = 0; i < V.b.length; i++) V.q[i].copy(V.b[i].quaternion);
}
/* versie 229: de hand met het racket. Elke vinger sluit kootje per kootje tot hij het handvat raakt: niet erin en niet ernaast. k = hoe vast (1 = stevig), weg = inGreep */
var SLUIT = [78, 104, 62];
function grijp(Fg, fr, k, weg, dt) {
  if (!fr) return; if (!weg) return curlFingers(Fg, fr, k); var u = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion();
  Fg.fingers.forEach(function (ch, i) {
    if (!ch[0] || !ch[1] || !ch[2] || !ch[3]) return; var a = wpos(ch[0]), b = wpos(ch[1]).sub(a), sp = Math.atan2(b.dot(fr.s), b.dot(fr.f)) * 0.55, h = 0; u.copy(fr.f).multiplyScalar(Math.cos(sp)).addScaledVector(fr.s, Math.sin(sp));
    for (var j = 0; j < 3; j++) {
      a = wpos(ch[j]); b = wpos(ch[j + 1]).sub(a); var x = raakHoek(a, u, fr.n, h, b.length(), j < 2 ? wpos(ch[j + 2]).distanceTo(wpos(ch[j + 1])) : 0, j, SLUIT[j] * GRAAD, weg, VLEES[i], fr.len);
      h += vingerRust(Fg, i * 3 + j, x * (x > 0 ? 0.8 + 0.2 * k : 1), dt); d.copy(u).multiplyScalar(Math.cos(h)).addScaledVector(fr.n, Math.sin(h)); rotBoneWorld(ch[j], q.setFromUnitVectors(b.normalize(), d));
    }
  });
  /* de duim gaat eroverheen */
  var t = Fg.thumb; if (!t[0] || !t[1] || !t[2] || !t[3]) return; duimKrom(t, fr, k);
  function duimUit() {   /* versie 230: ook het midden van elk kootje blijft buiten het handvat */
    for (var n = 0; n < 4; n++) { var mm = 0; for (var j = 0; j < 3; j++) { var a = wpos(t[j]), b = wpos(t[j + 1]), best = 0, bp = null, bt = 1; (j ? [0.3, 0.6, 1] : [0.7, 1]).forEach(function (s) { var p = a.clone().lerp(b, s), m = weg(p, (j ? DUIMDIK[j - 1] + (DUIMDIK[j] - DUIMDIK[j - 1]) * s : DUIMDIK[0]) * fr.len - DRUK); if (m > best) { best = m; bp = p; bt = s; } }); if (best < 0.0008) continue; mm = Math.max(mm, best); var v = b.clone().sub(a).normalize(); rotBoneWorld(t[j], q.setFromUnitVectors(v, b.addScaledVector(weg.uit(bp), best / Math.max(0.5, bt) * 1.05).sub(a).normalize())); } if (mm < 0.001) break; }
  }
  duimUit(); var a, b, v;
  for (var j = 1; j < 3; j++) { a = wpos(t[j]); b = wpos(t[j + 1]); var ui = weg.uit(b), g = -weg.diep(b) - DUIMDIK[j] * fr.len + DRUK; if (g < 0.002) continue; v = b.clone().sub(a).normalize(); d.copy(b).addScaledVector(ui, -g).sub(a).normalize(); var hk = Math.acos(clamp(v.dot(d), -1, 1)), mx = (j > 1 ? 0.75 : 0.45) * (0.7 + 0.3 * k); if (hk > mx) d.lerpVectors(v, d, mx / hk).normalize(); rotBoneWorld(t[j], q.setFromUnitVectors(v, d)); } duimUit();   /* en legt zijn top erop */
}
function gripPoint(fr, Yr, hl) {
  // midden van de vuist, en het handvat zo dat de hand vlak boven het uiteinde zit
  return fr.W.clone().addScaledVector(fr.f, fr.len * 0.6).addScaledVector(fr.n, palmDik(fr.len)).addScaledVector(Yr, hl / 2 - 0.045);
}
/* organisch bewegen: ademhalen (dieper en sneller na lopen), licht wiegen, iedereen op zijn eigen ritme */
function organic(H3, w, now, dt, spd) {
  var B = H3.B; if (!B.spine2) return;
  if (H3.ph == null) { H3.ph = Math.random() * 6.28; H3.ex = 0; H3.br = Math.random() * 6.28; H3.rate = 0.9 + Math.random() * 0.25; }
  var run = spd > 2.5 ? 1 : 0;
  H3.ex += (run - H3.ex) * Math.min(1, dt * (run ? 0.7 : 0.18));                     // hijgen bouwt op tijdens lopen en zakt traag weer
  H3.br += dt * 2 * Math.PI * (0.27 + 0.55 * H3.ex) * H3.rate;
  H3.g.updateMatrixWorld(true);
  var fs = w.team === 0 ? 1 : -1, Fw = w.faceW || T3([0, fs, 0]).normalize(), Up = new THREE.Vector3(0, 1, 0), Sd = new THREE.Vector3().crossVectors(Fw, Up).normalize();
  var zu = STUDIO && H3.hz && H3.hz.lv ? H3.hz.lv : null, b = Math.sin(H3.br + 0.4 * Math.cos(H3.br)), amp = (zu ? 0.028 + 0.05 * (zu.zucht || 0) : 0.02) + 0.05 * H3.ex, inh = (b + 1) / 2;
  // vooral de borst: de borstkas zet uit (dieper en iets breder) en komt licht omhoog
  rotBoneWorld(B.spine2, new THREE.Quaternion().setFromAxisAngle(Sd, -b * amp * 0.8));
  if (B.spine1) rotBoneWorld(B.spine1, new THREE.Quaternion().setFromAxisAngle(Sd, -b * amp * 0.35));
  // de schouders gaan maar een beetje mee (een combinatie, zoals bij echt ademen)
  if (B.lSh) rotBoneWorld(B.lSh, new THREE.Quaternion().setFromAxisAngle(Fw, b * amp * 0.18));
  if (B.rSh) rotBoneWorld(B.rSh, new THREE.Quaternion().setFromAxisAngle(Fw, -b * amp * 0.18));
  if (B.neck) rotBoneWorld(B.neck, new THREE.Quaternion().setFromAxisAngle(Sd, b * amp * 0.5));
  /* versie 220: wie hijgt, ademt door de mond, en bij een slag blaas je even uit */
  if (H3.gw && H3.gw.kaak) { var kp = swingPhase(w, now), mond = 0.07 * H3.ex * inh + (kp > 0.38 && kp < 0.7 ? 0.09 * Math.sin((kp - 0.38) / 0.32 * Math.PI) : 0); if (mond > 0.004) rotBoneWorld(H3.gw.kaak, new THREE.Quaternion().setFromAxisAngle(Sd, -mond)); }
  /* de houding zelf (staan, klaar, lopen, slaan) zit sinds versie 146 in neemHouding */
}
/* het hoofd volgt de bal, binnen wat een nek kan. Versie 220: ook omhoog en omlaag, vlot maar zacht. Het hoofd blijft stil tegenover het veld terwijl de romp
   draait (zoals bij echte spelers), en de ogen gaan voor */
function lookAtBall(H3, w, now, dt) {
  var B = H3.B, G = H3.gw, tgt = null; if (!B.head || !B.neck || !G || !G.head || !G.spine2) return;
  for (var i = balls.length - 1; i >= 0; i--) { var bb = balls[i]; if (bb.held && !bb.tossT0 && !bb.los) continue; var pp = ballPos(bb, now); if (pp) { tgt = pp; break; } }
  var lv = STUDIO && H3.hz ? H3.hz.lv : null; if (lv && (STUDIO.portrait || lv.k < 0.05)) lv = null; if (lv) tgt = lv.oog;
  var hzK = !STUDIO && H3.hz && H3.hz.hd != null ? H3.hz : null; if (!tgt && !H3.kop && !(hzK && hzK.wandel > 0.02)) return;
  var V = THREE.Vector3, up = new V(0, 1, 0), q = new THREE.Quaternion(), hp = wpos(B.head); hp.y += 0.05;
  B.spine2.getWorldQuaternion(q); var borst = G.spine2.clone().applyQuaternion(q); B.head.getWorldQuaternion(q); var kop = G.head.clone().applyQuaternion(q);
  var ry = function (v) { return Math.atan2(v.x, v.z); }, by = ry(borst), ky = draaiHoek(ry(kop) - by), kp = Math.asin(clamp(kop.y, -1, 1)), K = H3.kop || (H3.kop = { y: ry(kop), p: kp, vy: 0, vp: 0, oy: 0, op: 0 });
  var wy = ky, wq = kp, wa = H3.hz && H3.hz.wandel ? H3.hz.wandel : 0, p = swingPhase(w, now);
  if (tgt) {
    var d = T3(tgt).sub(hp), pl = Math.hypot(d.x, d.z), nu = draaiHoek(K.y - by); wy = pl > 0.25 ? draaiHoek(ry(d) - by) : nu;   /* vlak bij het hoofd is de bal niet meer te volgen */
    if (Math.abs(wy) > 2.2) wy = Math.sign(nu || wy) * Math.min(Math.abs(wy), 1.2);   /* achter hem: over de schouder waar hij al keek */
    wy = clamp(wy, -1.25, 1.25) * (1 - wa); wq = clamp(Math.atan2(d.y, Math.max(0.35, pl)), -0.62, 0.9) * (1 - wa) - 0.09 * wa;
  }
  /* versie 269: tussen twee punten kijkt hij waar hij heen gaat. Het hoofd draait dus eerst, het lichaam volgt */
  if (hzK && wa > 0.01) { var fsK = w.team === 0 ? 1 : -1, wk = hzK.borst + (hzK.hr || 0), wr = clamp(draaiHoek(Math.atan2(fsK * Math.sin(wk), -fsK * Math.cos(wk)) - by), -1.25, 1.25); wy = (tgt ? wy : ky * (1 - wa)) + wr * wa; if (!tgt) wq = kp * (1 - wa) - 0.09 * wa; }
  /* net na het raken blijft het hoofd nog even stil */
  var r = lv ? 5.5 : p > 0.45 && p < 0.6 ? 6 : 15 - 5 * wa, s = Math.min(dt || 0.016, 0.033), hw = lv ? lv.kop : 1, fy = draaiHoek(by + wy * hw - K.y);
  K.vy = clamp(K.vy + (fy * r * r - 2 * r * K.vy) * s, -7, 7); K.vp = clamp(K.vp + ((wq * hw - K.p) * r * r - 2 * r * K.vp) * s, -6, 6); K.y += K.vy * s; K.p += K.vp * s;
  var ny = clamp(draaiHoek(K.y - by), -1.35, 1.35), dy = ny - ky, dp = K.p - kp; K.y = by + ny; if (!tgt && Math.abs(dy) + Math.abs(dp) < 0.01) { H3.kop = null; return; }
  rotBoneWorld(B.neck, new THREE.Quaternion().setFromAxisAngle(up, dy * 0.45)); rotBoneWorld(B.head, new THREE.Quaternion().setFromAxisAngle(up, dy * 0.55));
  B.head.getWorldQuaternion(q); kop = G.head.clone().applyQuaternion(q); var zij = new V().crossVectors(kop, up); if (zij.lengthSq() < 1e-4) return; zij.normalize();
  rotBoneWorld(B.neck, new THREE.Quaternion().setFromAxisAngle(zij, dp * 0.42)); rotBoneWorld(B.head, new THREE.Quaternion().setFromAxisAngle(zij, dp * 0.58));
  /* de ogen */
  var kk = 1 - Math.exp(-s * 40); K.oy += (clamp(wy - ny, -0.45, 0.45) - K.oy) * kk; K.op += (clamp(wq - K.p, -0.3, 0.3) - K.op) * kk;
  if (Math.abs(K.oy) + Math.abs(K.op) > 0.01) G.oog.forEach(function (o) { rotBoneWorld(o, new THREE.Quaternion().setFromAxisAngle(up, K.oy).multiply(new THREE.Quaternion().setFromAxisAngle(zij, K.op))); });
  if (lv) oogleden(H3, lv.dicht, Math.max(0, -K.op)); else if (H3.lid) oogleden(H3, 0, 0);
}
/* versie 226: knipperen. De modellen hebben geen oogleden die dichtgaan. Daarom ligt er onder het bovenste ooglid een dun schijfje van een bol in de kleur van
   de huid; dat draait over het oog en is anders verstopt. 'dicht' = 0 open tot 1 toe, 'neer' = hoeveel het oog omlaag kijkt (dan zakt het lid mee) */
function oogleden(H3, dicht, neer) {
  var L = H3.lid; if (L === 0) return;
  if (!L) {
    H3.lid = 0; var huid = null, oog = null, G = H3.gw; H3.model.traverse(function (o) { if (o.isSkinnedMesh) { var n = [].concat(o.material)[0].name; if (/^skin$/i.test(n) && !huid) huid = o; if (/^eyes$/i.test(n)) oog = o; } }); if (!huid || !oog || !G || !G.oog || G.oog.length < 2 || !huid.geometry.attributes.uv) return;
    var lees = function (o, kop, c) { var i = o.skeleton.bones.indexOf(kop), m = new THREE.Matrix4().multiplyMatrices(o.skeleton.boneInverses[i], o.bindMatrix), p = o.geometry.attributes.position, uit = [], v = new THREE.Vector3(); if (i < 0) return uit; for (var j = 0; j < p.count; j++) { v.fromBufferAttribute(p, j).applyMatrix4(m).sub(c); uit.push([v.length(), v.x, v.y, v.z, j]); } return uit; };
    var L0 = [].concat(huid.material)[0]; L = G.oog.map(function (b) {
      var c = b.position, sc = b.parent.getWorldScale(new THREE.Vector3()).x, bol = lees(oog, b.parent, c).filter(function (q) { return q[0] < 0.03 / sc && q[3] > 0; }); if (!bol.length) return null;
      var r = bol.reduce(function (a, q) { return Math.max(a, q[0]); }, 0) + 0.0007 / sc, best = null; lees(huid, b.parent, c).forEach(function (q) { var el = Math.atan2(q[2], q[3]), az = Math.atan2(q[1], q[3]); if (q[3] > 0 && el > 0.12 && el < 0.35 && Math.abs(az) < 0.3 && q[0] < 0.03 / sc && (!best || q[0] > best[0])) best = q; }); if (!best) return null;
      var uv = huid.geometry.attributes.uv, lk = window.SwingGezicht && L0.userData.gez && SwingGezicht.lid(1), u0 = lk ? lk[0] : uv.getX(best[4]), v0 = lk ? lk[1] : uv.getY(best[4]), pos = [], nor = [], uvs = [], kl = [], ix = [], A = 18, RIJ = [0, 0.05, 0.11, 0.3, 0.5, 0.72, 0.95], E = RIJ.length - 1;   /* versie 279: onderaan loopt het lid rond, met een donker wimperrandje */
      for (var i = 0; i <= A; i++) for (var j = 0; j <= E; j++) { var a = (i / A * 2 - 1) * 1.4, e = RIJ[j] - 0.13 * Math.cos(a * 1.1) * (1 - RIJ[j]), n = [Math.sin(a), Math.cos(a) * Math.sin(e), Math.cos(a) * Math.cos(e)], dk = j === 0 ? 0.1 : j === 1 ? 0.3 : 1; kl.push(dk, dk, dk); pos.push(n[0] * r, n[1] * r, n[2] * r); nor.push(n[0], n[1], n[2]); uvs.push(u0, v0); if (i < A && j < E) { var k = i * (E + 1) + j; ix.push(k, k + E + 1, k + 1, k + 1, k + E + 1, k + E + 2); } }
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(kl, 3)); g.setIndex(ix);
      var m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true })); m.position.copy(c); m.frustumCulled = false; m.receiveShadow = true; b.parent.add(m); return m;
    }).filter(Boolean); L.huid = [].concat(huid.material)[0]; H3.lid = L;
  }
  L.forEach(function (m) { var a = m.material, b = L.huid; m.visible = dicht > 0.02 || neer > 0.03; if (!m.visible) return; if (a.map !== b.map) { a.map = b.map; a.needsUpdate = true; if (b.userData.gez) { SwingGezicht.huid(a, H3.modelId); SwingGezicht.wissel(a, H3.modelId); } } a.color.copy(b.color).multiplyScalar(0.9); a.roughness = b.roughness; a.metalness = b.metalness; m.rotation.set(-0.32 + 0.72 * dicht + Math.min(0.3, neer) * 0.9 * (1 - dicht), 0, 0); });
}
/* alle botten terug naar hun rusthouding voor de animatie: zo kunnen kleine draaiingen (ademen, kijken) zich niet opstapelen */
function restPose(H3) {
  if (!H3.restQ) { H3.restQ = []; H3.model.traverse(function (o) { if (o.isBone) H3.restQ.push([o, o.quaternion.clone()]); }); return; }
  for (var i = 0; i < H3.restQ.length; i++) H3.restQ[i][0].quaternion.copy(H3.restQ[i][1]);
}
/* ---------- VERSIE 146: natuurlijke houdingen ----------
   Eén houding is een rij getallen (HK). Alles is plaatselijk: x = kant van je racket, y = vooruit, z = omhoog, in meter voor iemand
   van 1,84 m. Een slag glijdt langs een paar houdingen (uithalen, raken, uitzwaaien), vertrekkend van de houding waarin je stond.
   De voeten staan altijd plat op de grond (benen met IK), de heupen en de rug draaien mee, de vrije arm doet iets zinnigs.
   Versie 218: de heupen en de voeten draaien echt mee, elke voet heeft een eigen plek, en een houding kan springen of zich omdraaien. */
function voeten(s, k) {   /* s = stap (plus: het been van de racketkant achter), k = 0 ontspannen of 1 klaar. Geeft x, y en draaiing van de voet aan de racketkant en van de andere */
  var m = Math.abs(s), br = 0.105 + 0.1 * k + 0.03 * m, een = function (d) { var voor = s * d < 0; return [d * (br - (voor ? 0.03 * m : 0)), m * (voor ? 0.2 : -0.13) + (1 - k) * (d > 0 ? -0.045 : 0.035), d * (0.13 + 0.12 * k + (voor ? 0 : 0.45 * m))]; };
  return een(1).concat(een(-1));
}
function HK(o) {
  var r = [], v = voeten(o.stap || 0, o.kl == null ? 1 : o.kl);
  [o.pols, o.rkY, o.rkZ, [o.draai || 0, o.buig || 0, o.zij || 0], o.vrij, [o.zak || 0, o.naar || 0, o.steun || 0, o.stap || 0], o.elb || [0.55, -0.3, -0.8], o.elbV || [0.55, -0.3, -0.8],
    [o.heup == null ? (o.draai || 0) * 0.35 : o.heup], o.vr || v.slice(0, 3), o.vv || v.slice(3), [o.opzij || 0, o.spr || 0, o.hr || 0, o.hv || 0, o.keer || 0]].forEach(function (a) { r.push.apply(r, a); });
  if (o.om) { r[6] *= -1; r[7] *= -1; r[8] *= -1; }   /* versie 221: het blad wijst altijd naar de kant van de handpalm. Zo houdt een speler zijn racket in elke slag op dezelfde manier vast */
  return r;   /* 0 pols, 3 as van het racket, 6 blad, 9 draai, 10 buig, 11 zij, 12 vrije pols, 15 zak, 16 naar voren, 17 steun, 18 stap, 19 elleboog, 22 vrije elleboog, 25 heup, 26 voet racketkant (x, y, draai), 29 andere voet, 32 opzij, 33 sprong, 34 en 35 hoogte van de voeten, 36 heel het lichaam omdraaien */
}
var HOUD = {
  rust: HK({ om: 1, pols: [0.285, 0.13, 0.95], rkY: [0.16, 0.72, -0.66], rkZ: [0.94, -0.1, 0.12], buig: 0.015, vrij: [-0.265, 0.075, 0.94], zak: 0.008, elb: [0.35, -0.8, -0.3], elbV: [0.35, -0.8, -0.3], kl: 0 }),
  klaar: HK({ om: 1, pols: [0.11, 0.35, 1.02], rkY: [-0.34, 0.62, 0.7], rkZ: [0.85, 0.5, 0], buig: 0.3, vrij: [-0.2, 0.36, 1.08], zak: 0.085, naar: -0.03, steun: 1, elb: [0.75, -0.2, -0.65], elbV: [0.75, -0.2, -0.65] }),
  /* aan het net: het racket hoger, voor de borst */
  net: HK({ om: 1, pols: [0.12, 0.42, 1.15], rkY: [-0.26, 0.5, 0.82], rkZ: [0.85, 0.5, 0], buig: 0.3, vrij: [-0.19, 0.42, 1.19], zak: 0.105, naar: -0.02, steun: 1, elb: [0.75, -0.2, -0.65], elbV: [0.75, -0.2, -0.65] }),
  juich0: HK({ pols: [0.36, 0.12, 1.9], rkY: [0.2, 0.05, 0.97], rkZ: [0, 1, 0], buig: -0.1, vrij: [-0.36, 0.14, 1.84], elb: [0.9, 0.1, -0.3], elbV: [0.9, 0.1, -0.3], kl: 0 }),
  juich1: HK({ pols: [0.3, 0.16, 1.86], rkY: [0.1, 0.15, 0.97], rkZ: [0, 1, 0], draai: 0.25, buig: 0.05, vrij: [-0.25, 0.3, 1.33], zak: 0.03, elb: [0.9, 0.1, -0.3], elbV: [0.6, -0.3, -0.7], kl: 0 })
};
/* ---------- VERSIE 218: elke slag zijn eigen beweging ----------
   Nagekeken bij echte wedstrijden. v en n: hoelang de slag duurt voor en na het raken (ms); is er minder tijd, dan wordt de aanloop korter.
   k: de houdingen, f: wanneer (0 tot 0,45 is de aanloop, op 0,45 raakt het racket de bal, 1 is het einde). sk: forehand, backhand of boven het hoofd. */
var SLAG = {}, FHV = { vr: [0.2, -0.24, 1.05], vv: [-0.1, 0.24, 0.3] }, BHV = { vv: [-0.2, -0.22, -1.05], vr: [0.08, 0.26, -0.35] };
function slagErbij(id, sk, v, n, k, f, o) { SLAG[id] = Object.assign({ sk: sk, v: v, n: n, k: k.map(function (q) { q.om = (sk === 'bh') !== !!q.om; return HK(q); }), f: f || [0.22, 0.45, 1] }, o || {}); SLAG[id].c = SLAG[id].f.indexOf(0.45); }
(function () {
  var E1 = [0.5, -0.6, -0.5], E2 = [0.5, 0.6, -0.5], B1 = [0.4, 0.6, -0.65], B2 = [0.3, 0.3, -0.85], V1 = [0.3, -0.8, -0.5], V2 = [0.5, -0.4, -0.75], O1 = [0.75, -0.6, -0.1], O2 = [0.95, 0.1, -0.2];
  function h(o, x) { return Object.assign({}, x || {}, o); }
  /* ---- slagen na de stuit ---- */
  slagErbij('fh', 'fh', 460, 360, [   /* padel: korte uithaal, borst opzij */
    h({ pols: [0.4, -0.38, 1.2], rkY: [0.33, -0.3, 0.9], rkZ: [0.6, 0.8, 0.02], draai: -1.35, heup: -0.85, buig: 0.14, vrij: [0.12, 0.62, 1.2], zak: 0.11, naar: -0.08, elb: [-0.4, -0.6, -0.5] }, FHV),
    h({ pols: [0.54, 0.42, 0.99], rkY: [0.9, 0.3, 0.12], rkZ: [0, 1, 0.05], draai: 0.08, heup: 0.05, buig: 0.17, vrij: [-0.38, 0.28, 1.22], zak: 0.1, naar: 0.08, elbV: V2 }, FHV),
    h({ pols: [-0.08, 0.44, 1.42], rkY: [-0.45, 0.1, 0.85], rkZ: [-0.8, 0.5, 0], draai: 0.7, heup: 0.42, buig: 0.08, vrij: [-0.44, -0.04, 1.1], zak: 0.055, naar: 0.12, elb: E2, elbV: V1, vr: [0.17, -0.12, 0.45], vv: [-0.1, 0.24, 0.15], hr: 0.03 })]);
  slagErbij('bh', 'bh', 460, 360, [
    h({ pols: [-0.36, -0.06, 1.16], rkY: [-0.3, -0.5, 0.81], rkZ: [-0.6, 0.75, 0.2], draai: 1.2, heup: 0.75, buig: 0.14, vrij: [-0.45, -0.1, 1.2], zak: 0.11, naar: -0.07, steun: 1, elb: B1 }, BHV),
    h({ pols: [-0.38, 0.47, 1.0], rkY: [-0.9, 0.3, 0.12], rkZ: [0, 1, 0.05], draai: 0.45, heup: 0.3, buig: 0.17, vrij: [-0.42, -0.2, 1.12], zak: 0.1, naar: 0.08, elb: B2 }, BHV),
    h({ pols: [0.38, 0.42, 1.36], rkY: [0.45, 0.25, 0.86], rkZ: [0.35, 0.9, 0], draai: -0.2, heup: -0.05, buig: 0.06, vrij: [-0.42, -0.3, 1.06], zak: 0.055, naar: 0.11, vr: [0.08, 0.26, -0.1], vv: [-0.18, -0.14, -0.6], hv: 0.03 })]);
  /* tennis: het racket eerst onder de bal, van laag naar hoog, uitzwaai over de schouder */
  slagErbij('tennis_fh', 'fh', 560, 420, [
    h({ pols: [0.42, -0.5, 1.28], rkY: [0.3, -0.27, 0.91], rkZ: [0.6, 0.8, 0.03], draai: -1.45, heup: -0.95, buig: 0.12, vrij: [0.18, 0.6, 1.25], zak: 0.13, naar: -0.09, elb: [-0.5, -0.6, -0.45], vr: [0.28, -0.24, 1.1], vv: [-0.14, 0.2, 0.35] }),
    h({ pols: [0.45, -0.37, 0.92], rkY: [0.66, -0.7, -0.2], rkZ: [0.62, 0.65, -0.45], draai: -1.1, heup: -0.5, buig: 0.16, vrij: [-0.1, 0.5, 1.25], zak: 0.15, naar: 0, elb: [-0.7, -0.5, -0.3], vr: [0.28, -0.24, 0.95], vv: [-0.14, 0.2, 0.3] }),
    h({ pols: [0.56, 0.44, 0.99], rkY: [0.92, 0.25, 0.02], rkZ: [0, 1, -0.06], draai: 0.05, heup: 0.15, buig: 0.13, vrij: [-0.34, 0.24, 1.3], zak: 0.08, naar: 0.08, elbV: V2, vr: [0.28, -0.22, 0.7], vv: [-0.14, 0.2, 0.2] }),
    h({ pols: [0.29, 0.56, 1.32], rkY: [0.3, 0.55, 0.78], rkZ: [-0.87, 0.5, 0], draai: 0.5, heup: 0.4, buig: 0.1, vrij: [-0.38, 0.16, 1.26], zak: 0.06, naar: 0.1, elb: [0.4, -0.7, -0.57], elbV: V2, vr: [0.27, -0.17, 0.5], vv: [-0.14, 0.2, 0.17], hr: 0.02 }),
    h({ pols: [0.1, 0.54, 1.44], rkY: [-0.25, 0.3, 0.92], rkZ: [-0.96, 0.1, -0.25], draai: 0.75, heup: 0.5, buig: 0.08, vrij: [-0.4, 0.1, 1.24], zak: 0.055, naar: 0.12, elb: [0.52, -0.55, -0.6], elbV: V1, vr: [0.25, -0.12, 0.35], vv: [-0.14, 0.2, 0.13], hr: 0.03 }),
    h({ pols: [-0.05, 0.42, 1.57], rkY: [-0.5, -0.42, 0.76], rkZ: [-0.85, 0.25, -0.45], draai: 1.0, heup: 0.6, buig: 0.06, vrij: [-0.4, 0.06, 1.22], zak: 0.05, naar: 0.13, elb: [0.58, -0.2, -0.75], elbV: V1, vr: [0.24, -0.06, 0.25], vv: [-0.14, 0.2, 0.1], hr: 0.04 })], [0.16, 0.33, 0.45, 0.59, 0.72, 1], { door: 2 });
  /* tennis: de backhand met twee handen */
  var TW = { steun: 1 };
  slagErbij('bh2', 'bh', 540, 400, [
    h({ pols: [-0.34, 0.0, 1.12], rkY: [-0.3, -0.5, 0.81], rkZ: [-0.6, 0.75, 0.2], draai: 1.35, heup: 0.9, buig: 0.15, vrij: [-0.45, -0.05, 1.1], zak: 0.13, naar: -0.07, steun: 1, elb: B1 }, BHV),
    h({ pols: [-0.36, 0.1, 0.84], rkY: [-0.4, -0.8, -0.25], rkZ: [-0.6, 0.65, -0.2], draai: 1.15, heup: 0.6, buig: 0.18, vrij: [-0.4, 0.1, 0.95], zak: 0.14, naar: 0, steun: 1, elb: B1 }, BHV),
    h({ pols: [-0.28, 0.48, 0.99], rkY: [-0.9, 0.3, 0.06], rkZ: [0, 1, -0.02], draai: 0.35, heup: 0.15, buig: 0.18, vrij: [-0.35, 0.4, 1.0], zak: 0.09, naar: 0.08, steun: 1, elb: B2 }, BHV),
    h({ pols: [0.2, 0.33, 1.46], rkY: [0.5, -0.5, 0.7], rkZ: [0.8, 0.5, 0], draai: -0.8, heup: -0.5, buig: 0.06, vrij: [0.1, 0.34, 1.5], zak: 0.05, naar: 0.12, steun: 1, vr: [0.08, 0.26, -0.05], vv: [-0.18, -0.08, -0.35], hv: 0.04 })], [0.16, 0.33, 0.45, 1], { twee: true });
  SLAG.tennis_bh = SLAG.bh2;
  /* tennis: slice met de backhand, een hand, van hoog naar laag */
  slagErbij('sbh', 'bh', 480, 420, [
    h({ pols: [-0.3, 0.02, 1.46], rkY: [-0.12, -0.42, 0.9], rkZ: [-0.35, 0.8, 0.45], draai: 1.3, heup: 0.85, buig: 0.12, vrij: [-0.42, -0.1, 1.42], zak: 0.11, naar: -0.06, steun: 1, elb: [0.35, 0.75, -0.3] }, BHV),
    h({ pols: [-0.42, 0.46, 1.04], rkY: [-0.88, 0.28, 0.24], rkZ: [0.05, 0.86, 0.5], draai: 0.75, heup: 0.5, buig: 0.2, vrij: [-0.4, -0.36, 1.18], zak: 0.13, naar: 0.1, elb: B2 }, BHV),
    h({ pols: [0.16, 0.72, 0.98], rkY: [-0.05, 0.75, 0.62], rkZ: [0.35, 0.6, 0.7], draai: 0.35, heup: 0.25, buig: 0.16, vrij: [-0.36, -0.5, 1.22], zak: 0.09, naar: 0.13, elb: [0.5, 0.3, -0.8] }, BHV)]);
  /* pickleball: nog korter */
  slagErbij('pickleball_fh', 'fh', 400, 320, [
    h({ pols: [0.4, -0.25, 0.98], rkY: [0.5, -0.4, 0.5], rkZ: [0.55, 0.82, 0.05], draai: -1.1, heup: -0.7, buig: 0.18, vrij: [0.02, 0.56, 1.15], zak: 0.12, naar: -0.06, elb: [-0.3, -0.7, -0.55] }, FHV),
    h({ pols: [0.52, 0.44, 0.95], rkY: [0.88, 0.36, 0.1], rkZ: [0, 1, 0.08], draai: 0.05, heup: 0.05, buig: 0.2, vrij: [-0.36, 0.28, 1.18], zak: 0.11, naar: 0.08, elbV: V2 }, FHV),
    h({ pols: [0.06, 0.6, 1.3], rkY: [-0.12, 0.5, 0.85], rkZ: [-0.6, 0.7, 0], draai: 0.45, heup: 0.28, buig: 0.12, vrij: [-0.42, 0.04, 1.1], zak: 0.08, naar: 0.12, elb: E2, elbV: V1, vr: [0.18, -0.14, 0.55], vv: [-0.1, 0.24, 0.2] })]);
  slagErbij('pickleball_bh', 'bh', 400, 320, [
    h({ pols: [-0.32, 0.04, 1.02], rkY: [-0.4, -0.35, 0.7], rkZ: [-0.4, 0.85, 0.15], draai: 0.95, heup: 0.6, buig: 0.18, vrij: [-0.42, 0, 1.1], zak: 0.12, naar: -0.06, steun: 1, elb: B1 }, BHV),
    h({ pols: [-0.36, 0.48, 0.96], rkY: [-0.86, 0.36, 0.1], rkZ: [0, 1, 0.08], draai: 0.35, heup: 0.25, buig: 0.2, vrij: [-0.42, -0.1, 1.1], zak: 0.11, naar: 0.08, elb: B2 }, BHV),
    h({ pols: [0.22, 0.58, 1.26], rkY: [0.3, 0.5, 0.8], rkZ: [0.3, 0.9, 0], draai: -0.05, heup: 0, buig: 0.1, vrij: [-0.42, -0.2, 1.06], zak: 0.08, naar: 0.12 }, BHV)]);
  /* pickleball: de backhand met twee handen */
  slagErbij('pbh2', 'bh', 420, 330, [
    h({ pols: [-0.3, 0.06, 0.96], rkY: [-0.5, -0.5, 0.35], rkZ: [-0.4, 0.8, 0], draai: 1.1, heup: 0.7, buig: 0.18, vrij: [-0.4, 0.05, 1.0], zak: 0.13, naar: -0.06, steun: 1, elb: B1 }, BHV),
    h({ pols: [-0.24, 0.5, 0.95], rkY: [-0.86, 0.36, 0.06], rkZ: [0, 1, 0], draai: 0.3, heup: 0.15, buig: 0.2, vrij: [-0.3, 0.45, 1.0], zak: 0.11, naar: 0.08, steun: 1, elb: B2 }, BHV),
    h({ pols: [0.16, 0.46, 1.36], rkY: [0.3, -0.05, 0.92], rkZ: [0.7, 0.6, 0], draai: -0.5, heup: -0.3, buig: 0.1, vrij: [0.05, 0.45, 1.4], zak: 0.07, naar: 0.12, steun: 1, vr: [0.08, 0.26, -0.1], vv: [-0.18, -0.1, -0.45] })], null, { twee: true });
  /* padel: via het glas. Meedraaien met de bal, racket laag klaar, door de knieën, en dan een korte, rustige slag */
  slagErbij('gfh', 'fh', 560, 380, [
    h({ pols: [0.5, -0.24, 0.74], rkY: [0.6, -0.6, 0.12], rkZ: [0.55, 0.8, 0.2], draai: -1.45, heup: -1.0, buig: 0.2, vrij: [0.1, 0.55, 1.05], zak: 0.18, naar: -0.05, elb: E1, vr: [0.24, -0.3, 1.35], vv: [-0.08, 0.24, 0.6] }),
    h({ pols: [0.55, 0.4, 0.86], rkY: [0.9, 0.34, 0.02], rkZ: [0, 0.97, 0.22], draai: -0.15, heup: -0.15, buig: 0.22, vrij: [-0.34, 0.32, 1.1], zak: 0.17, naar: 0.06, elbV: V2, vr: [0.24, -0.3, 1.1], vv: [-0.08, 0.24, 0.45] }),
    h({ pols: [0.16, 0.64, 1.28], rkY: [0.1, 0.55, 0.83], rkZ: [-0.5, 0.8, 0.1], draai: 0.35, heup: 0.2, buig: 0.12, vrij: [-0.4, 0.08, 1.1], zak: 0.09, naar: 0.12, elb: E2, elbV: V1, vr: [0.22, -0.24, 0.8], vv: [-0.08, 0.24, 0.3] })]);
  slagErbij('gbh', 'bh', 560, 380, [
    h({ pols: [-0.36, 0.02, 0.76], rkY: [-0.6, -0.55, 0.2], rkZ: [-0.5, 0.8, 0.25], draai: 1.45, heup: 1.0, buig: 0.2, vrij: [-0.42, -0.05, 0.9], zak: 0.18, naar: -0.05, steun: 1, elb: B1, vv: [-0.22, -0.28, -1.35], vr: [0.06, 0.24, -0.6] }),
    h({ pols: [-0.4, 0.46, 0.87], rkY: [-0.9, 0.34, 0.02], rkZ: [0, 0.97, 0.22], draai: 0.6, heup: 0.45, buig: 0.22, vrij: [-0.42, -0.12, 1.08], zak: 0.17, naar: 0.06, elb: B2, vv: [-0.22, -0.28, -1.1], vr: [0.06, 0.24, -0.45] }),
    h({ pols: [0.18, 0.64, 1.26], rkY: [0.15, 0.55, 0.82], rkZ: [0.4, 0.85, 0.1], draai: 0.05, heup: 0.05, buig: 0.12, vrij: [-0.42, -0.24, 1.06], zak: 0.09, naar: 0.12, vv: [-0.2, -0.22, -0.85], vr: [0.06, 0.24, -0.3] })]);
  /* de lob: laag onder de bal, open blad, en heel hoog uitzwaaien */
  slagErbij('lfh', 'fh', 500, 460, [
    h({ pols: [0.5, -0.2, 0.74], rkY: [0.55, -0.6, -0.35], rkZ: [0.35, 0.65, 0.6], draai: -1.1, heup: -0.7, buig: 0.18, vrij: [0.05, 0.56, 1.1], zak: 0.17, naar: -0.05, elb: E1 }, FHV),
    h({ pols: [0.5, 0.44, 0.84], rkY: [0.8, 0.42, -0.25], rkZ: [0, 0.72, 0.7], draai: -0.05, heup: 0, buig: 0.13, vrij: [-0.36, 0.3, 1.2], zak: 0.12, naar: 0.07, elbV: V2 }, FHV),
    h({ pols: [0.14, 0.46, 1.78], rkY: [0.05, 0.25, 0.96], rkZ: [-0.6, 0.6, 0.3], draai: 0.35, heup: 0.25, buig: -0.06, vrij: [-0.4, 0.1, 1.2], zak: 0.02, naar: 0.1, elb: [0.7, 0.4, -0.3], elbV: V1, vr: [0.18, -0.18, 0.7], vv: [-0.1, 0.24, 0.2], hr: 0.03 })]);
  slagErbij('lbh', 'bh', 500, 460, [
    h({ pols: [-0.34, 0.04, 0.74], rkY: [-0.55, -0.55, -0.3], rkZ: [-0.35, 0.65, 0.6], draai: 1.1, heup: 0.7, buig: 0.18, vrij: [-0.4, 0, 0.9], zak: 0.17, naar: -0.05, steun: 1, elb: B1 }, BHV),
    h({ pols: [-0.36, 0.48, 0.84], rkY: [-0.8, 0.42, -0.25], rkZ: [0, 0.72, 0.7], draai: 0.45, heup: 0.3, buig: 0.13, vrij: [-0.42, -0.14, 1.12], zak: 0.12, naar: 0.07, elb: B2 }, BHV),
    h({ pols: [0.18, 0.46, 1.74], rkY: [0.15, 0.25, 0.95], rkZ: [0.5, 0.7, 0.3], draai: 0, heup: 0.05, buig: -0.05, vrij: [-0.42, -0.24, 1.1], zak: 0.02, naar: 0.1, hv: 0.03 }, BHV)]);
  /* zacht en laag: dropshot (tennis), chiquita (padel), derde bal (pickleball). Van hoog naar laag, blad open, rustig stoppen */
  slagErbij('kfh', 'fh', 460, 300, [
    h({ pols: [0.46, -0.04, 1.2], rkY: [0.35, -0.25, 0.9], rkZ: [0.4, 0.85, 0.3], draai: -0.95, heup: -0.6, buig: 0.16, vrij: [0.05, 0.56, 1.18], zak: 0.12, naar: -0.04, elb: E1 }, FHV),
    h({ pols: [0.5, 0.5, 0.88], rkY: [0.86, 0.42, 0.04], rkZ: [0, 0.8, 0.6], draai: -0.15, heup: -0.1, buig: 0.23, vrij: [-0.32, 0.3, 1.16], zak: 0.15, naar: 0.1, elbV: V2 }, FHV),
    h({ pols: [0.32, 0.7, 0.94], rkY: [0.62, 0.7, 0.25], rkZ: [-0.3, 0.6, 0.75], draai: 0.1, heup: 0.08, buig: 0.2, vrij: [-0.36, 0.2, 1.14], zak: 0.12, naar: 0.12, elbV: V2 }, FHV)]);
  slagErbij('kbh', 'bh', 460, 300, [
    h({ pols: [-0.28, 0.12, 1.24], rkY: [-0.3, -0.2, 0.92], rkZ: [-0.35, 0.85, 0.35], draai: 0.95, heup: 0.6, buig: 0.16, vrij: [-0.4, 0.05, 1.2], zak: 0.12, naar: -0.04, steun: 1, elb: B1 }, BHV),
    h({ pols: [-0.36, 0.52, 0.9], rkY: [-0.86, 0.42, 0.04], rkZ: [0, 0.8, 0.6], draai: 0.5, heup: 0.35, buig: 0.23, vrij: [-0.4, -0.16, 1.1], zak: 0.15, naar: 0.1, elb: B2 }, BHV),
    h({ pols: [-0.12, 0.72, 0.96], rkY: [-0.55, 0.75, 0.3], rkZ: [0.3, 0.6, 0.75], draai: 0.3, heup: 0.2, buig: 0.2, vrij: [-0.4, -0.2, 1.1], zak: 0.12, naar: 0.12, elb: B2 }, BHV)]);
  /* padel: de bajada, een hoge bal uit het glas naar beneden slaan */
  slagErbij('jfh', 'fh', 520, 380, [
    h({ pols: [0.39, -0.35, 1.53], rkY: [0.06, -0.1, 0.99], rkZ: [0.28, 0.95, 0.07], draai: -1.35, heup: -0.9, buig: 0.02, vrij: [0, 0.55, 1.6], zak: 0.08, naar: -0.08, elb: [-0.3, -0.4, -0.85] }, FHV),
    h({ pols: [0.5, 0.42, 1.44], rkY: [0.78, 0.35, 0.5], rkZ: [-0.1, 0.92, -0.35], draai: 0.1, heup: 0.1, buig: 0.16, vrij: [-0.36, 0.2, 1.2], zak: 0.05, naar: 0.1, elb: [0.8, -0.3, -0.3], elbV: V2 }, FHV),
    h({ pols: [-0.14, 0.5, 0.98], rkY: [-0.4, 0.6, -0.6], rkZ: [-0.7, 0.6, -0.2], draai: 0.8, heup: 0.5, buig: 0.26, vrij: [-0.44, 0, 1.1], zak: 0.08, naar: 0.16, elb: E2, elbV: V1, vr: [0.16, -0.04, 0.4], vv: [-0.1, 0.24, 0.1], hr: 0.03 })]);
  slagErbij('jbh', 'bh', 520, 380, [
    h({ pols: [-0.28, 0, 1.6], rkY: [-0.1, -0.45, 0.88], rkZ: [-0.5, 0.75, 0.35], draai: 1.35, heup: 0.9, buig: 0.04, vrij: [-0.42, -0.1, 1.5], zak: 0.08, naar: -0.07, steun: 1, elb: [0.35, 0.75, -0.2] }, BHV),
    h({ pols: [-0.36, 0.48, 1.42], rkY: [-0.78, 0.35, 0.48], rkZ: [0.1, 0.92, -0.3], draai: 0.55, heup: 0.4, buig: 0.16, vrij: [-0.42, -0.2, 1.24], zak: 0.05, naar: 0.1, elb: [0.3, 0.5, -0.6] }, BHV),
    h({ pols: [0.3, 0.6, 1.02], rkY: [0.35, 0.75, -0.3], rkZ: [0.5, 0.7, 0.1], draai: 0.05, heup: 0.05, buig: 0.22, vrij: [-0.4, -0.4, 1.16], zak: 0.08, naar: 0.15 }, BHV)]);
  /* halfvolley: net na de stuit, diep door de knieën, bijna geen zwaai */
  slagErbij('hfh', 'fh', 300, 280, [
    h({ pols: [0.46, 0.14, 0.62], rkY: [0.72, -0.1, -0.2], rkZ: [0.1, 0.95, 0.15], draai: -0.6, heup: -0.4, buig: 0.36, vrij: [-0.1, 0.52, 0.95], zak: 0.26, naar: 0, elb: E1, vr: [0.3, -0.22, 0.9], vv: [-0.12, 0.34, 0.25] }),
    h({ pols: [0.48, 0.52, 0.58], rkY: [0.85, 0.4, -0.22], rkZ: [0, 0.96, 0.2], draai: -0.15, heup: -0.1, buig: 0.38, vrij: [-0.34, 0.3, 0.98], zak: 0.27, naar: 0.08, elbV: V2, vr: [0.3, -0.22, 0.8], vv: [-0.12, 0.34, 0.2] }),
    h({ pols: [0.32, 0.72, 0.92], rkY: [0.5, 0.7, 0.35], rkZ: [-0.3, 0.9, 0.2], draai: 0.1, heup: 0.1, buig: 0.28, vrij: [-0.38, 0.22, 1.04], zak: 0.17, naar: 0.1, elbV: V2, vr: [0.28, -0.2, 0.7], vv: [-0.12, 0.34, 0.2] })]);
  slagErbij('hbh', 'bh', 300, 280, [
    h({ pols: [-0.3, 0.24, 0.64], rkY: [-0.72, -0.05, -0.15], rkZ: [-0.1, 0.95, 0.15], draai: 0.8, heup: 0.5, buig: 0.36, vrij: [-0.4, 0.1, 0.8], zak: 0.26, naar: 0, steun: 1, elb: B1, vv: [-0.3, -0.2, -0.9], vr: [0.1, 0.36, -0.25] }),
    h({ pols: [-0.36, 0.54, 0.6], rkY: [-0.85, 0.4, -0.2], rkZ: [0, 0.96, 0.2], draai: 0.45, heup: 0.3, buig: 0.38, vrij: [-0.42, -0.1, 0.96], zak: 0.27, naar: 0.08, elb: B2, vv: [-0.3, -0.2, -0.8], vr: [0.1, 0.36, -0.2] }),
    h({ pols: [-0.1, 0.72, 0.92], rkY: [-0.45, 0.72, 0.4], rkZ: [0.3, 0.9, 0.2], draai: 0.25, heup: 0.15, buig: 0.28, vrij: [-0.42, -0.16, 1.0], zak: 0.17, naar: 0.1, elb: B2, vv: [-0.28, -0.18, -0.7], vr: [0.1, 0.36, -0.2] })]);
  /* ver weg: een uitval met een grote stap, lage knie en gestrekte arm */
  slagErbij('ufh', 'fh', 360, 400, [
    h({ pols: [0.62, 0.02, 0.92], rkY: [0.75, -0.4, 0.4], rkZ: [0.35, 0.9, 0.15], draai: -0.8, heup: -0.5, buig: 0.2, vrij: [-0.25, 0.4, 1.2], zak: 0.16, opzij: 0.12, naar: 0.02, elb: E1, vr: [0.5, 0.06, 0.85], vv: [-0.3, -0.06, 0.2] }),
    h({ pols: [0.94, 0.42, 0.82], rkY: [0.93, 0.3, 0.05], rkZ: [0, 0.95, 0.3], draai: -0.3, heup: -0.25, buig: 0.2, zij: 0.32, vrij: [-0.44, 0.02, 1.32], zak: 0.27, opzij: 0.3, naar: 0.1, elb: E1, elbV: [0.6, -0.4, -0.3], vr: [0.72, 0.24, 0.85], vv: [-0.42, -0.12, 0.25] }),
    h({ pols: [0.66, 0.66, 1.1], rkY: [0.5, 0.55, 0.67], rkZ: [-0.3, 0.9, 0.2], draai: 0.05, heup: 0, buig: 0.2, zij: 0.16, vrij: [-0.44, 0.1, 1.2], zak: 0.2, opzij: 0.22, naar: 0.1, elbV: V2, vr: [0.68, 0.22, 0.7], vv: [-0.3, -0.08, 0.2] })]);
  slagErbij('ubh', 'bh', 360, 400, [
    h({ pols: [-0.42, 0.12, 0.94], rkY: [-0.65, -0.4, 0.5], rkZ: [-0.4, 0.85, 0.2], draai: 1.0, heup: 0.65, buig: 0.2, vrij: [-0.45, 0.05, 1.1], zak: 0.16, opzij: -0.12, naar: 0.02, steun: 1, elb: B1, vv: [-0.3, -0.1, -0.8], vr: [-0.16, 0.24, -0.7] }),
    h({ pols: [-0.76, 0.46, 0.84], rkY: [-0.93, 0.3, 0.05], rkZ: [0, 0.95, 0.3], draai: 0.8, heup: 0.55, buig: 0.22, zij: -0.26, vrij: [-0.3, -0.42, 1.25], zak: 0.27, opzij: -0.28, naar: 0.1, elb: B2, vv: [-0.3, -0.24, -0.9], vr: [-0.5, 0.36, -0.75] }),
    h({ pols: [-0.4, 0.72, 1.1], rkY: [-0.35, 0.6, 0.72], rkZ: [0.3, 0.9, 0.2], draai: 0.45, heup: 0.3, buig: 0.2, zij: -0.12, vrij: [-0.36, -0.34, 1.16], zak: 0.2, opzij: -0.22, naar: 0.1, elb: B2, vv: [-0.28, -0.2, -0.8], vr: [-0.48, 0.34, -0.6] })]);
  /* ---- uit de lucht ---- */
  slagErbij('vfh', 'fh', 280, 280, [   /* volley: racket hoog en voor je, kort duwen, een stap erbij */
    h({ pols: [0.42, 0.2, 1.3], rkY: [0.25, -0.05, 0.96], rkZ: [0.3, 0.92, 0.2], draai: -0.6, heup: -0.4, buig: 0.2, vrij: [-0.12, 0.5, 1.28], zak: 0.11, naar: 0, elb: [0.6, -0.4, -0.6], vr: [0.22, -0.08, 0.75], vv: [-0.16, 0.1, 0.1] }),
    h({ pols: [0.48, 0.52, 1.12], rkY: [0.76, 0.32, 0.55], rkZ: [-0.1, 0.96, 0.22], draai: -0.2, heup: -0.15, buig: 0.22, vrij: [-0.34, 0.36, 1.2], zak: 0.13, naar: 0.12, elb: [0.6, -0.5, -0.6], elbV: V2, vr: [0.22, -0.12, 0.8], vv: [-0.04, 0.44, 0.25] }),
    h({ pols: [0.36, 0.7, 1.02], rkY: [0.6, 0.6, 0.5], rkZ: [-0.25, 0.9, 0.3], draai: 0.05, heup: 0, buig: 0.22, vrij: [-0.36, 0.3, 1.16], zak: 0.12, naar: 0.14, elbV: V2, vr: [0.2, -0.08, 0.6], vv: [-0.04, 0.44, 0.2] })]);
  slagErbij('vbh', 'bh', 280, 280, [
    h({ pols: [-0.2, 0.26, 1.3], rkY: [-0.25, 0, 0.96], rkZ: [-0.3, 0.92, 0.2], draai: 0.75, heup: 0.5, buig: 0.2, vrij: [-0.36, 0.2, 1.36], zak: 0.11, naar: 0, steun: 1, elb: [0.4, 0.3, -0.8], vv: [-0.24, -0.08, -0.75], vr: [0.18, 0.1, -0.1] }),
    h({ pols: [-0.32, 0.54, 1.12], rkY: [-0.76, 0.32, 0.55], rkZ: [0.1, 0.96, 0.22], draai: 0.5, heup: 0.35, buig: 0.22, vrij: [-0.4, -0.12, 1.18], zak: 0.13, naar: 0.12, elb: B2, vv: [-0.24, -0.14, -0.8], vr: [0.02, 0.44, -0.3] }),
    h({ pols: [-0.12, 0.7, 1.04], rkY: [-0.6, 0.6, 0.5], rkZ: [0.25, 0.9, 0.3], draai: 0.3, heup: 0.2, buig: 0.22, vrij: [-0.38, -0.2, 1.16], zak: 0.12, naar: 0.14, elb: B2, vv: [-0.22, -0.1, -0.6], vr: [0.02, 0.44, -0.25] })]);
  /* pickleball: de punch aan de keuken, het batje blijft voor je */
  slagErbij('pickleball_vfh', 'fh', 200, 220, [
    h({ pols: [0.34, 0.36, 1.12], rkY: [0.4, 0.3, 0.85], rkZ: [0.1, 0.96, 0.05], draai: -0.3, heup: -0.15, buig: 0.28, vrij: [-0.2, 0.46, 1.14], zak: 0.13, naar: 0, elb: [0.6, -0.5, -0.6] }),
    h({ pols: [0.4, 0.6, 1.06], rkY: [0.62, 0.5, 0.58], rkZ: [-0.1, 0.98, 0.02], draai: -0.05, heup: -0.05, buig: 0.28, vrij: [-0.26, 0.42, 1.12], zak: 0.13, naar: 0.05, elb: [0.6, -0.5, -0.6] }),
    h({ pols: [0.32, 0.68, 1.06], rkY: [0.45, 0.65, 0.6], rkZ: [-0.25, 0.94, 0], draai: 0.05, heup: 0, buig: 0.28, vrij: [-0.24, 0.42, 1.12], zak: 0.12, naar: 0.05, elb: [0.6, -0.5, -0.6] })]);
  slagErbij('pickleball_vbh', 'bh', 200, 220, [
    h({ pols: [-0.08, 0.38, 1.12], rkY: [-0.55, 0.35, 0.75], rkZ: [-0.05, 0.96, 0.05], draai: 0.35, heup: 0.15, buig: 0.28, vrij: [-0.3, 0.4, 1.14], zak: 0.13, naar: 0, steun: 0.6, elb: [0.6, 0, -0.8] }),
    h({ pols: [-0.16, 0.6, 1.07], rkY: [-0.72, 0.48, 0.5], rkZ: [0.05, 0.98, 0.02], draai: 0.2, heup: 0.1, buig: 0.28, vrij: [-0.36, 0.2, 1.1], zak: 0.13, naar: 0.05, elb: [0.5, 0.2, -0.8] }),
    h({ pols: [-0.06, 0.68, 1.07], rkY: [-0.6, 0.6, 0.52], rkZ: [0.15, 0.96, 0], draai: 0.1, heup: 0.05, buig: 0.28, vrij: [-0.34, 0.24, 1.1], zak: 0.12, naar: 0.05, elb: [0.5, 0.2, -0.8] })]);
  /* pickleball: dink, het batje voor je en laag, een heel kleine beweging uit de schouder */
  slagErbij('dfh', 'fh', 280, 280, [
    h({ pols: [0.36, 0.34, 0.74], rkY: [0.55, 0.42, -0.5], rkZ: [0.05, 0.85, 0.5], draai: -0.25, heup: -0.15, buig: 0.4, vrij: [-0.24, 0.42, 1.0], zak: 0.18, naar: 0, elb: E1 }),
    h({ pols: [0.38, 0.54, 0.74], rkY: [0.6, 0.6, -0.42], rkZ: [0, 0.8, 0.6], draai: -0.1, heup: -0.05, buig: 0.4, vrij: [-0.28, 0.4, 1.0], zak: 0.18, naar: 0.04, elb: E1 }),
    h({ pols: [0.32, 0.68, 0.88], rkY: [0.5, 0.78, -0.12], rkZ: [-0.1, 0.75, 0.65], draai: 0, heup: 0, buig: 0.38, vrij: [-0.28, 0.4, 1.02], zak: 0.16, naar: 0.05, elb: E1 })]);
  slagErbij('dbh', 'bh', 280, 280, [
    h({ pols: [-0.12, 0.38, 0.76], rkY: [-0.6, 0.4, -0.45], rkZ: [-0.05, 0.85, 0.5], draai: 0.35, heup: 0.15, buig: 0.4, vrij: [-0.34, 0.3, 1.0], zak: 0.18, naar: 0, elb: [0.55, 0.1, -0.8] }),
    h({ pols: [-0.18, 0.56, 0.76], rkY: [-0.65, 0.56, -0.4], rkZ: [0, 0.8, 0.6], draai: 0.25, heup: 0.1, buig: 0.4, vrij: [-0.38, 0.1, 1.02], zak: 0.18, naar: 0.04, elb: [0.5, 0.2, -0.8] }),
    h({ pols: [-0.1, 0.68, 0.9], rkY: [-0.55, 0.75, -0.1], rkZ: [0.1, 0.75, 0.65], draai: 0.15, heup: 0.08, buig: 0.38, vrij: [-0.38, 0.14, 1.04], zak: 0.16, naar: 0.05, elb: [0.5, 0.2, -0.8] })]);
  /* ver opzij: dezelfde dink met een brede uitval */
  slagErbij('wfh', 'fh', 320, 340, [
    h({ pols: [0.56, 0.3, 0.68], rkY: [0.7, 0.35, -0.4], rkZ: [0.05, 0.85, 0.5], draai: -0.3, heup: -0.2, buig: 0.36, zij: 0.12, vrij: [-0.36, 0.28, 1.08], zak: 0.2, opzij: 0.12, elb: E1, vr: [0.46, 0.06, 0.6], vv: [-0.3, -0.02, -0.1] }),
    h({ pols: [0.78, 0.5, 0.66], rkY: [0.8, 0.5, -0.32], rkZ: [0, 0.8, 0.6], draai: -0.2, heup: -0.15, buig: 0.34, zij: 0.28, vrij: [-0.44, 0.14, 1.2], zak: 0.28, opzij: 0.26, naar: 0.05, elb: E1, elbV: [0.6, -0.4, -0.3], vr: [0.68, 0.16, 0.65], vv: [-0.4, -0.06, -0.1] }),
    h({ pols: [0.62, 0.66, 0.84], rkY: [0.65, 0.7, -0.05], rkZ: [-0.1, 0.75, 0.65], draai: -0.05, heup: -0.05, buig: 0.34, zij: 0.16, vrij: [-0.4, 0.2, 1.14], zak: 0.22, opzij: 0.2, naar: 0.05, elb: E1, elbV: V2, vr: [0.66, 0.14, 0.6], vv: [-0.32, -0.04, -0.1] })]);
  slagErbij('wbh', 'bh', 320, 340, [
    h({ pols: [-0.34, 0.36, 0.7], rkY: [-0.7, 0.35, -0.4], rkZ: [-0.05, 0.85, 0.5], draai: 0.55, heup: 0.3, buig: 0.36, zij: -0.1, vrij: [-0.36, 0.05, 1.05], zak: 0.2, opzij: -0.12, elb: B2, vv: [-0.42, 0, -0.55], vr: [0.22, 0.02, 0.1] }),
    h({ pols: [-0.6, 0.52, 0.68], rkY: [-0.82, 0.48, -0.3], rkZ: [0, 0.8, 0.6], draai: 0.6, heup: 0.35, buig: 0.34, zij: -0.24, vrij: [-0.3, -0.34, 1.2], zak: 0.28, opzij: -0.26, naar: 0.05, elb: B2, vv: [-0.64, 0.12, -0.65], vr: [0.3, -0.04, 0.05] }),
    h({ pols: [-0.44, 0.66, 0.84], rkY: [-0.68, 0.68, -0.05], rkZ: [0.1, 0.75, 0.65], draai: 0.45, heup: 0.25, buig: 0.34, zij: -0.14, vrij: [-0.34, -0.24, 1.14], zak: 0.22, opzij: -0.2, naar: 0.05, elb: B2, vv: [-0.62, 0.1, -0.6], vr: [0.24, -0.02, 0.1] })]);
  /* pickleball: de Erne, naast de keuken springen en de bal vlak bij het net wegtikken */
  slagErbij('efh', 'fh', 340, 420, [
    h({ pols: [0.36, 0.3, 1.3], rkY: [0.3, 0.1, 0.95], rkZ: [0.1, 0.96, 0.1], draai: -0.4, heup: -0.2, buig: 0.26, vrij: [-0.3, 0.4, 1.25], zak: 0.2, elb: O1 }),
    h({ pols: [0.42, 0.58, 1.34], rkY: [0.62, 0.45, 0.62], rkZ: [-0.1, 0.96, -0.2], draai: -0.05, heup: 0, buig: 0.22, vrij: [-0.42, 0.2, 1.36], zak: 0, spr: 0.26, naar: 0.08, elb: O1, vr: [0.24, -0.1, 0.4], vv: [-0.16, -0.2, -0.1], hr: 0.12, hv: 0.26 }),
    h({ pols: [0.26, 0.66, 1.04], rkY: [0.4, 0.75, 0.4], rkZ: [-0.3, 0.9, -0.2], draai: 0.2, heup: 0.1, buig: 0.34, vrij: [-0.36, 0.28, 1.14], zak: 0.2, naar: 0.06, vr: [0.3, 0.06, 0.35], vv: [-0.26, -0.06, -0.2] })], [0.24, 0.45, 0.85]);
  slagErbij('ebh', 'bh', 340, 420, [
    h({ pols: [-0.12, 0.36, 1.28], rkY: [-0.4, 0.15, 0.9], rkZ: [-0.1, 0.96, 0.1], draai: 0.5, heup: 0.25, buig: 0.26, vrij: [-0.36, 0.3, 1.25], zak: 0.2, steun: 0.6, elb: B2 }),
    h({ pols: [-0.24, 0.6, 1.32], rkY: [-0.7, 0.45, 0.52], rkZ: [0.1, 0.96, -0.2], draai: 0.3, heup: 0.15, buig: 0.22, vrij: [-0.42, 0.02, 1.34], zak: 0, spr: 0.26, naar: 0.08, elb: B2, vr: [0.16, -0.2, 0.1], vv: [-0.24, -0.1, -0.4], hr: 0.26, hv: 0.12 }),
    h({ pols: [-0.04, 0.68, 1.04], rkY: [-0.5, 0.75, 0.3], rkZ: [0.3, 0.9, -0.2], draai: 0.1, heup: 0.05, buig: 0.34, vrij: [-0.38, 0.1, 1.12], zak: 0.2, naar: 0.06, elb: B2, vr: [0.26, -0.06, 0.2], vv: [-0.3, 0.06, -0.35] })], [0.24, 0.45, 0.85]);
  /* ---- boven het hoofd ---- */
  var OV = { vr: [0.18, -0.28, 1.25], vv: [-0.06, 0.24, 0.5] };
  slagErbij('over', 'over', 520, 380, [   /* de smash: zijwaarts, vrije hand naar de bal, kort afmaken */
    h({ pols: [0.18, -0.46, 1.65], rkY: [-0.22, 0.15, 0.96], rkZ: [-0.28, 0.93, -0.22], draai: -1.45, heup: -1.05, buig: -0.14, zij: 0, vrij: [-0.02, 0.36, 1.92], zak: 0.1, naar: -0.08, elb: [0, -0.7, -0.7], elbV: [0.7, 0.2, -0.4] }, OV),
    h({ pols: [0.26, -0.45, 1.53], rkY: [-0.45, -0.8, -0.4], rkZ: [-0.07, -0.4, 0.92], draai: -1.05, heup: -0.5, buig: -0.12, zij: -0.02, vrij: [-0.08, 0.48, 1.62], zak: 0.05, naar: -0.02, elb: [0.4, 0.55, 0.7], elbV: [0.7, 0.2, -0.4] }, OV),
    h({ pols: [0.36, -0.11, 1.8], rkY: [-0.2, -0.62, 0.75], rkZ: [-0.12, 0.78, 0.6], draai: -0.55, heup: -0.1, buig: -0.03, zij: -0.1, vrij: [-0.16, 0.42, 1.4], zak: 0.03, naar: 0.03, elb: [0.15, 0.93, -0.25], elbV: [0.7, 0.2, -0.4] }, OV),
    h({ pols: [0.2, 0.2, 2.07], rkY: [0.05, 0.24, 0.97], rkZ: [0, 0.97, -0.24], draai: 0.1, heup: 0.1, buig: 0.1, zij: -0.16, vrij: [-0.26, 0.3, 1.25], zak: 0, naar: 0.08, elb: [0.4, 0.6, -0.6], vr: [0.18, -0.24, 0.9], vv: [-0.06, 0.24, 0.35], hr: 0.04 }),
    h({ pols: [0.18, 0.76, 1.72], rkY: [-0.15, 0.86, 0.42], rkZ: [0, 0.42, -0.88], draai: 0.35, heup: 0.25, buig: 0.2, zij: -0.08, vrij: [-0.34, 0.15, 1.18], zak: 0.03, naar: 0.12, elb: [0.4, -0.5, -0.75], elbV: V1, vr: [0.17, -0.05, 0.6], vv: [-0.08, 0.24, 0.22], hr: 0.03 }),
    h({ pols: [-0.06, 0.6, 1.02], rkY: [-0.75, 0.25, -0.6], rkZ: [0.05, -0.9, -0.43], draai: 0.6, heup: 0.4, buig: 0.3, vrij: [-0.42, 0, 1.1], zak: 0.07, naar: 0.16, elb: [0.75, -0.4, -0.1], elbV: V1, vr: [0.16, 0.14, 0.3], vv: [-0.1, 0.24, 0.1] })], [0.18, 0.32, 0.4, 0.45, 0.58, 1], { door: 1 });
  /* padel: bandeja. Rustig, bal voor je op ooghoogte, blad wat open, lang naar voren duwen */
  slagErbij('band', 'over', 560, 460, [
    h({ pols: [0.24, -0.4, 1.6], rkY: [-0.32, 0.1, 0.94], rkZ: [-0.08, 0.99, -0.12], draai: -1.45, heup: -1.0, buig: -0.04, zij: 0, vrij: [-0.02, 0.46, 1.82], zak: 0.11, naar: -0.07, elb: [0.45, -0.7, -0.4], elbV: [0.7, 0.2, -0.4] }, OV),
    h({ pols: [0.42, 0.34, 1.74], rkY: [0.52, 0.3, 0.8], rkZ: [-0.05, 0.96, 0.18], draai: -0.4, heup: -0.35, buig: 0.08, zij: 0.02, vrij: [-0.3, 0.36, 1.35], zak: 0.08, naar: 0.08, elb: [0.8, -0.15, -0.5], elbV: V2 }, OV),
    h({ pols: [0.06, 0.74, 1.22], rkY: [-0.25, 0.72, 0.64], rkZ: [-0.65, -0.6, 0.42], draai: 0.2, heup: 0.1, buig: 0.16, vrij: [-0.38, 0.16, 1.18], zak: 0.09, naar: 0.16, elb: [0.69, -0.2, -0.68], elbV: V2, vr: [0.18, -0.18, 0.9], vv: [-0.08, 0.26, 0.3] })]);
  /* padel: víbora. Sneller, naast het hoofd, en dwars langs de bal */
  slagErbij('vib', 'over', 500, 400, [
    h({ pols: [0.24, -0.42, 1.6], rkY: [-0.3, 0, 0.95], rkZ: [-0.05, 0.99, 0], draai: -1.5, heup: -1.0, buig: -0.06, zij: 0, vrij: [-0.02, 0.46, 1.86], zak: 0.12, naar: -0.08, elb: [0.45, -0.7, -0.4], elbV: [0.7, 0.2, -0.4] }, OV),
    h({ pols: [0.52, 0.3, 1.74], rkY: [0.62, 0.22, 0.75], rkZ: [-0.3, 0.94, -0.05], draai: -0.15, heup: -0.1, buig: 0.1, zij: 0, vrij: [-0.34, 0.26, 1.3], zak: 0.06, naar: 0.08, elb: [0.8, -0.3, -0.45], elbV: V2 }, OV),
    h({ pols: [-0.22, 0.46, 1.16], rkY: [-0.86, 0.1, 0.48], rkZ: [-0.25, -0.88, -0.35], draai: 0.65, heup: 0.4, buig: 0.18, vrij: [-0.44, 0, 1.16], zak: 0.08, naar: 0.15, elb: [0.88, 0.1, -0.42], elbV: V1, vr: [0.16, -0.06, 0.5], vv: [-0.08, 0.26, 0.15] })]);
  /* padel: de smash het veld uit, met een sprong en topspin */
  slagErbij('uit3', 'over', 560, 420, [
    h({ pols: [0.18, -0.46, 1.6], rkY: [-0.22, 0.15, 0.96], rkZ: [-0.28, 0.93, -0.22], draai: -1.5, heup: -1.1, buig: -0.2, zij: 0, vrij: [-0.02, 0.36, 1.9], zak: 0.2, naar: -0.06, elb: [0, -0.7, -0.7], elbV: [0.7, 0.2, -0.4] }, OV),
    h({ pols: [0.26, -0.45, 1.62], rkY: [-0.45, -0.8, -0.4], rkZ: [-0.07, -0.4, 0.92], draai: -1.05, heup: -0.45, buig: -0.2, zij: -0.02, vrij: [-0.08, 0.46, 1.7], zak: 0.03, spr: 0.12, naar: 0, elb: [0.4, 0.55, 0.7], elbV: [0.7, 0.2, -0.4], hv: 0.1, hr: 0.12 }, OV),
    h({ pols: [0.34, -0.14, 1.94], rkY: [-0.2, -0.62, 0.75], rkZ: [-0.12, 0.78, 0.6], draai: -0.55, heup: -0.05, buig: -0.09, zij: -0.12, vrij: [-0.18, 0.38, 1.45], zak: 0.01, spr: 0.2, naar: 0.03, elb: [0.15, 0.93, -0.25], elbV: [0.7, 0.2, -0.4], hv: 0.18, hr: 0.24 }, OV),
    h({ pols: [0.1, 0.12, 2.07], rkY: [-0.06, 0.2, 0.97], rkZ: [0.1, 0.97, -0.15], draai: 0.1, heup: 0.15, buig: 0.04, zij: -0.2, vrij: [-0.28, 0.26, 1.25], zak: 0, spr: 0.24, naar: 0.06, elb: [0.4, 0.6, -0.6], vr: [0.2, -0.34, 0.6], vv: [-0.1, 0.04, 0.2], hr: 0.34, hv: 0.22 }),
    h({ pols: [0.14, 0.72, 1.72], rkY: [-0.15, 0.86, 0.42], rkZ: [0, 0.42, -0.88], draai: 0.35, heup: 0.25, buig: 0.18, zij: -0.1, vrij: [-0.35, 0.13, 1.18], zak: 0.05, spr: 0.14, naar: 0.09, elb: [0.4, -0.5, -0.75], elbV: V1, vr: [0.19, -0.12, 0.45], vv: [-0.12, 0.12, 0.15], hr: 0.2, hv: 0.1 }),
    h({ pols: [-0.06, 0.6, 1.02], rkY: [-0.75, 0.25, -0.6], rkZ: [0.05, -0.9, -0.43], draai: 0.55, heup: 0.35, buig: 0.34, vrij: [-0.42, 0, 1.1], zak: 0.14, naar: 0.12, elb: [0.75, -0.4, -0.1], elbV: V1, vr: [0.18, 0.1, 0.3], vv: [-0.14, 0.2, 0.1] })], [0.18, 0.32, 0.4, 0.45, 0.56, 0.9], { door: 1 });
  /* ---- opslagen ---- */
  slagErbij('spa', 'fh', 560, 460, [   /* padel: onderhands, naast de heup, met wat slice */
    h({ pols: [0.46, -0.36, 1.1], rkY: [0.3, -0.45, 0.84], rkZ: [0.5, 0.8, 0.3], draai: -1.2, heup: -0.8, buig: 0.12, vrij: [-0.06, 0.46, 1.0], zak: 0.09, naar: -0.06, elb: E1 }, OV),
    h({ pols: [0.5, 0.36, 0.86], rkY: [0.92, 0.26, -0.05], rkZ: [0, 0.92, 0.4], draai: -0.25, heup: -0.2, buig: 0.18, vrij: [-0.3, 0.34, 1.14], zak: 0.1, naar: 0.06, elbV: V2 }, OV),
    h({ pols: [0.12, 0.72, 1.0], rkY: [0.05, 0.9, 0.42], rkZ: [-0.35, 0.7, 0.6], draai: 0.3, heup: 0.2, buig: 0.14, vrij: [-0.4, 0.1, 1.14], zak: 0.07, naar: 0.14, elb: E2, elbV: V2, vr: [0.16, 0.06, 0.4], vv: [-0.08, 0.24, 0.2], hr: 0.02 })]);
  slagErbij('spi', 'fh', 540, 480, [   /* pickleball: een slinger van achter naar voren, onder de heup */
    h({ pols: [0.36, -0.44, 0.84], rkY: [0.55, -0.5, -0.62], rkZ: [0, 0.77, -0.62], draai: -0.95, heup: -0.6, buig: 0.16, vrij: [-0.08, 0.46, 1.0], zak: 0.1, naar: -0.06, elb: [0.4, -0.8, -0.3] }, OV),
    h({ pols: [0.38, 0.42, 0.96], rkY: [0.65, 0.72, -0.2], rkZ: [-0.6, 0.65, 0.45], draai: -0.05, heup: -0.05, buig: 0.16, vrij: [-0.3, 0.28, 1.12], zak: 0.09, naar: 0.08, elb: [0.4, -0.85, -0.35], elbV: V2 }, OV),
    h({ pols: [0.18, 0.6, 1.44], rkY: [-0.08, 0.35, 0.93], rkZ: [-0.98, 0.1, -0.1], draai: 0.4, heup: 0.28, buig: 0.06, vrij: [-0.4, 0.06, 1.12], zak: 0.04, naar: 0.15, elb: [0.55, -0.5, -0.67], elbV: V1, vr: [0.17, 0.02, 0.4], vv: [-0.08, 0.24, 0.2], hr: 0.04 })]);
  slagErbij('ste', 'over', 900, 620, [   /* tennis: handen samen, trofeehouding, afzetten, springen en in het veld landen */
    h({ om: 1, pols: [0.16, 0.36, 1.06], rkY: [-0.2, 0.8, 0.55], rkZ: [0.83, 0.43, -0.34], draai: -1.0, heup: -0.7, buig: 0.12, vrij: [-0.02, 0.44, 1.12], zak: 0.03, naar: -0.05, elb: [0.47, -0.62, -0.62] }, OV),
    h({ pols: [0.17, -0.44, 1.61], rkY: [-0.22, 0.15, 0.96], rkZ: [-0.28, 0.93, -0.22], draai: -1.5, heup: -1.1, buig: -0.22, zij: 0.02, vrij: [-0.02, 0.36, 1.96], zak: 0.2, naar: 0.02, elb: [0, -0.7, -0.7], elbV: [0.7, 0.2, -0.4] }, OV),
    h({ pols: [0.26, -0.43, 1.58], rkY: [-0.45, -0.8, -0.4], rkZ: [-0.07, -0.4, 0.92], draai: -1.1, heup: -0.5, buig: -0.18, zij: -0.02, vrij: [-0.08, 0.5, 1.68], zak: 0.02, spr: 0.08, naar: 0.08, elb: [0.4, 0.55, 0.7], elbV: [0.7, 0.2, -0.4], hr: 0.1, hv: 0.05 }, OV),
    h({ pols: [0.35, -0.1, 1.86], rkY: [-0.2, -0.62, 0.75], rkZ: [-0.12, 0.78, 0.6], draai: -0.6, heup: -0.05, buig: -0.06, zij: -0.13, vrij: [-0.16, 0.42, 1.42], zak: 0.01, spr: 0.08, naar: 0.07, elb: [0.15, 0.93, -0.25], elbV: [0.7, 0.2, -0.4], hr: 0.15, hv: 0.06 }, OV),
    h({ pols: [0.18, 0.3, 2.08], rkY: [0.06, 0.2, 0.98], rkZ: [0, 0.98, -0.2], draai: 0.1, heup: 0.15, buig: 0.08, zij: -0.22, vrij: [-0.24, 0.34, 1.25], zak: 0.02, spr: 0.07, naar: 0.04, elb: [0.4, 0.6, -0.6], vr: [0.2, -0.3, 0.7], vv: [-0.08, 0.16, 0.2], hr: 0.2, hv: 0.06 }),
    h({ pols: [0.16, 0.8, 1.72], rkY: [-0.15, 0.86, 0.42], rkZ: [0, 0.42, -0.88], draai: 0.5, heup: 0.35, buig: 0.28, zij: -0.12, vrij: [-0.32, 0.2, 1.15], zak: 0.06, spr: 0.04, naar: 0.2, elb: [0.4, -0.5, -0.75], elbV: V1, vr: [0.16, -0.25, 0.45], vv: [-0.08, 0.34, 0.15], hr: 0.32, hv: 0.03 }),
    h({ pols: [-0.14, 0.62, 1.02], rkY: [-0.8, 0.2, -0.55], rkZ: [0.07, -0.9, -0.43], draai: 0.95, heup: 0.6, buig: 0.5, vrij: [-0.36, 0.1, 1.05], zak: 0.12, naar: 0.4, elb: [0.75, -0.4, -0.1], elbV: V1, vr: [0.12, -0.2, 0.2], vv: [-0.08, 0.5, 0.1], hr: 0.42 }),
    h({ elb: [0.63, -0.65, -0.41], om: 1, pols: [0.05, 0.6, 0.98], rkY: [-0.44, 0.77, 0.45], rkZ: [0.67, 0.62, -0.4], draai: 0.1, heup: 0, buig: 0.28, vrij: [-0.24, 0.55, 1.04], zak: 0.1, naar: 0.38, vr: [0.2, 0.6, 0.25], vv: [-0.18, 0.46, -0.2] })], [0.05, 0.25, 0.36, 0.415, 0.45, 0.54, 0.7, 1], { door: 1 });
  /* padel: de bal is je voorbij. Omdraaien en hem tegen je eigen glas slaan */
  slagErbij('eig', 'fh', 640, 620, [
    h({ pols: [0.41, -0.01, 1.08], rkY: [0.2, 0.31, 0.93], rkZ: [0.17, 0.95, -0.35], draai: -0.3, heup: -0.1, buig: 0.2, vrij: [0.27, 0.37, 1.15], zak: 0.1, keer: -0.85, elb: [0.13, -0.75, -0.65], elbV: [0.62, 0.25, -0.7], vr: [0.05, -0.18, 1.15], vv: [-0.02, 0.18, 0.75] }),
    h({ pols: [0.05, -0.46, 1.1], rkY: [-0.13, -0.2, 0.97], rkZ: [0.98, -0.13, 0.1], draai: -0.6, heup: -0.35, buig: 0.2, vrij: [0.5, -0.01, 1.15], zak: 0.13, keer: -1.6, elb: [-0.52, -0.59, -0.5], elbV: [0.28, 0.56, -0.8], vr: [-0.15, -0.2, 2.1], vv: [0.15, 0.13, 1.65] }),
    h({ pols: [-0.47, -0.26, 0.8], rkY: [-0.87, -0.09, -0.2], rkZ: [0.18, -0.73, 0.5], draai: -0.95, heup: -0.6, buig: 0.2, vrij: [0.36, -0.35, 1.1], zak: 0.16, keer: -2.25, elb: [-0.77, -0.15, -0.3], elbV: [-0.11, 0.62, -0.8], vr: [-0.29, -0.05, 3.05], vv: [0.23, -0.03, 2.45] }),
    h({ pols: [-0.21, -0.65, 0.76], rkY: [-0.65, -0.58, -0.42], rkZ: [0.15, -0.76, 0.62], draai: -0.05, heup: 0, buig: 0.2, vrij: [0.45, -0.06, 1.15], zak: 0.17, keer: -2.55, elb: [-0.79, 0.19, -0.55], elbV: [-0.27, 0.67, -0.3], vr: [-0.27, 0.04, 3.15], vv: [0.22, -0.12, 2.7] }),
    h({ pols: [0.24, -0.57, 1.34], rkY: [0.17, -0.49, 0.85], rkZ: [0.96, 0.15, 0], draai: 0.4, heup: 0.3, buig: 0.1, vrij: [0.34, 0.18, 1.18], zak: 0.08, keer: -2.3, elb: [-0.79, 0.17, -0.57], elbV: [-0.1, 0.71, -0.6], vr: [-0.24, -0.06, 2.75], vv: [0.23, -0.04, 2.42] }),
    h({ pols: [0.43, -0.01, 1.1], rkY: [0.35, 0.41, 0.85], rkZ: [-0.24, 0.92, -0.25], draai: 0.1, heup: 0.05, buig: 0.15, vrij: [0.21, 0.38, 1.12], zak: 0.08, keer: -1.1, elb: [0.05, -0.76, -0.65], elbV: [0.58, 0.49, -0.65], vr: [0.06, -0.16, 1.3], vv: [-0.03, 0.17, 1.05] })], [0.07, 0.14, 0.23, 0.45, 0.7, 1]);
})();
/* welke beweging hoort bij deze speler: zijn slag van nu (w.slag), met een eigen versie per sport als die er is */
function slagVanW(w) { var k = w.slag && SLAG[w.slag] && SLAG[w.slag].sk === (w.sk || 'fh') ? w.slag : w.sk || 'fh'; return SLAG[S.sport + '_' + k] || SLAG[k]; }
function mengRij(a, b, t) { var r = new Array(a.length); for (var i = 0; i < a.length; i++) r[i] = a[i] + (b[i] - a[i]) * t; return r; }
/* rustig uithalen, versnellen tot aan de bal, en uitbollen */
function slagRij(T, K, van, p) {
  var f = T.f, i = 0; while (i < f.length && p > f[i]) i++;
  if (i >= f.length) return K[K.length - 1];
  var t = (p - (i ? f[i - 1] : 0)) / (f[i] - (i ? f[i - 1] : 0));
  t = T.door === 1 && i === T.c - 1 ? Math.pow(t, 1.6) : T.door === 1 && i === T.c ? t * (0.8 + 0.2 * t) : T.door && i > T.c && i < f.length - 1 ? t : i === T.c ? Math.pow(t, 1.7) : i > T.c && i === f.length - 1 ? 1 - Math.pow(1 - t, 2.2) : i > T.c ? 1 - Math.pow(1 - t, 1.5) : smooth01(t);
  var r = mengHouding(i ? K[i - 1] : van, K[i], t);
  /* versie 220: na een bal boven je hoofd zwaait de arm in een boog voor je uit naar beneden, niet rakelings langs de schouder */
  if (i === T.c + 1 && !STUDIO) r[1] += 0.55 * clamp(K[T.c][2] - K[i][2] - 0.35, 0, 0.7) * Math.sin(Math.PI * t);
  return r;
}
/* versie 194: de arm gaat naar de bal. De houding van de slag wordt verschoven tot het blad op het raakpunt zit (w.raak): door de knieën voor een lage bal, hoger voor een hoge */
function raakRij(T, w, len, hs, fs) {
  if (!w.raak || STUDIO) return T.k;
  var x = (w.raak[0] - w.x) * fs * hs / len, y = (w.raak[1] - w.y) * fs / len, z = w.raak[2] / len, mee = clamp((2.1 - Math.hypot(x, y)) / 0.5, 0, 1); if (!mee) return T.k;
  var K = T.k.slice(), c = T.c, U = K[c - 1].slice(), A = K[c].slice(), d = (BLAD[S.sport] || 0.3) / len, n0 = v3norm([A[3], A[4], A[5]]); if (T.sk !== 'over') A[5] += clamp((z - A[2] - n0[2] * d) * 0.8, -0.9, 0.7);
  /* versie 220: een bal recht boven je hoofd: het racket kantelt en je leunt eronder */
  var bov = T.sk === 'over' ? clamp(x - A[0] - n0[0] * d + 0.15, -0.8, 0) * mee : 0; if (bov) { A[3] += bov * 0.95; A[11] += bov * 0.3; A[32] += bov * 0.35; U[11] += bov * 0.15; U[32] += bov * 0.15; }
  var n = v3norm([A[3], A[4], A[5]]), dx = clamp(x - A[0] - n[0] * d, T.sk === 'over' ? -0.7 : -0.45, 0.45) * mee, dy = clamp(y - A[1] - n[1] * d, -0.45, 0.45) * mee, dz = clamp(z - A[2] - n[2] * d, -0.85, 0.7) * mee;
  if (T.sk === 'over' && dz > 0.12) { var op = Math.min(0.32, (dz - 0.12) * 0.9); A[33] += op; A[34] += op; A[35] += op; }   /* te hoog voor je arm: een sprongetje */
  A[0] += dx; A[1] += dy; A[2] += dz; U[2] += dz * 0.45; if (dz < 0 && T.sk === 'over') { A[16] += dz * 0.7; [33, 34, 35].forEach(function (q) { A[q] = Math.max(0, A[q] + dz); }); }   /* te laag voor een gestrekte arm: niet springen, en iets achter de bal blijven */
  if (dz < 0) { A[15] -= dz * 0.58; A[10] -= dz * (T.sk === 'over' ? 0.2 : 0.6); U[15] -= dz * 0.36; }
  A[32] += clamp(dx, -0.3, 0.3) * 0.4; A[16] += clamp(dy, -0.3, 0.3) * 0.3;   /* versie 218: het lichaam gaat een beetje mee naar de bal */
  /* versie 221: de schouder komt op een armlengte van de bal. Zo reikt de arm niet verder dan hij kan (dan ligt de pols scheef), en is hij bij een smash mooi gestrekt */
  var sh = A[9] + (A[36] || 0), sx = 0.19 * Math.cos(sh) + 0.5 * A[11] + A[32], sy = 0.19 * Math.sin(sh) + 0.5 * A[10] + A[16], sz = 1.53 - A[15] + A[33] - 0.12 * A[11] - 0.1 * A[10], qx = A[0] - sx, qy = A[1] - sy, qz = A[2] - sz, qd = Math.hypot(qx, qy, qz), te = clamp(qd - 0.55, 0, 0.35) * mee;
  if (te) { A[32] += clamp(qx / qd * te, -0.25, 0.25) * 0.9; A[16] += clamp(qy / qd * te, -0.25, 0.25) * 0.9; if (qz < 0) { A[15] += clamp(-qz / qd * te, 0, 0.16) * 0.8; A[10] += clamp(-qz / qd * te, 0, 0.16) * 0.5; } }
  else if (T.sk === 'over' && qd < 0.54) { var ruim = clamp(Math.sqrt(Math.max(0, 0.292 - qy * qy - qz * qz)) - qx, 0, 0.3) * mee; A[32] -= ruim * 0.75; A[11] -= ruim * 0.35; }
  K[c - 1] = U; K[c] = A; return K;
}
/* hoe een voet plat op de grond staat: één keer afgelezen van het model in zijn beginhouding */
function voetRust(H3) {
  var g = H3.g, gq = new THREE.Quaternion(); g.updateMatrixWorld(true); g.getWorldQuaternion(gq); gq.invert();
  var y0 = g.getWorldPosition(new THREE.Vector3()).y;
  var vooruit = new THREE.Vector3(0, 0, 1).applyQuaternion(gq.clone().invert());
  H3.voet = ['lFoot', 'rFoot'].map(function (n) {
    var b = H3.B[n], tn = H3.B[n.replace('Foot', 'Toe')], q = new THREE.Quaternion(); if (!b) return null; b.getWorldQuaternion(q);
    /* hiel, bal van de voet en neus van de schoen: daarmee zien we of een voet door de grond zakt */
    var pt = [[b, -0.075], [b, 0.1], [tn || b, 0.18]].map(function (p) { var v = wpos(b).addScaledVector(vooruit, p[1]); v.y = y0; return [p[0], p[0].worldToLocal(v)]; });
    return { pt: pt, q: gq.clone().multiply(q), h: wpos(b).y - y0, teen: H3.B[n.replace('Foot', 'Toe')] ? H3.B[n.replace('Foot', 'Toe')].quaternion.clone() : null };
  });
}
function zetHand(Fg, f, n) {
  var fr = handFrame(Fg); if (!fr) return null;
  n = n.clone().addScaledVector(f, -n.dot(f)).normalize(); var s = new THREE.Vector3().crossVectors(n, f).multiplyScalar(fr.chir);
  rotBoneWorld(Fg.hand, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, s, n).multiply(new THREE.Matrix4().makeBasis(fr.f, fr.s, fr.n).transpose())));
  return handFrame(Fg);
}
/* ---------- versie 219: lopen zoals een mens ----------
   Vroeger liep er een vast filmpje onder een speler die over het veld schoof. Nu staat elke voet echt ergens op het veld (h.vt) en blijft daar tot hij een
   stap zet: afzetten op de tenen, been naar voren, landen waar het lichaam straks is. Daardoor schuift er niets en past elke pas bij de snelheid en de richting:
   zijwaarts aansluiten, een paar pasjes achteruit, of omdraaien en lopen. Het filmpje (wandelen, lopen) doet alleen nog de romp en de armen, op de maat van de voeten. */
var LOOPFASE = {};
function draaiHoek(a) { return a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI; }
/* op welk moment in het filmpje landt de linkervoet? Zo lopen armen en benen op dezelfde maat */
function loopFase(H3) {
  var F = LOOPFASE[H3.modelId]; if (F) return F; F = LOOPFASE[H3.modelId] = {};
  ['walk', 'run'].forEach(function (n) {
    var a = H3.act[n], best = -9; if (!a || !H3.B.lFoot || !H3.B.hips) return; var oud = {}; ['idle', 'walk', 'run'].forEach(function (k) { if (H3.act[k]) { oud[k] = H3.act[k].getEffectiveWeight(); H3.act[k].setEffectiveWeight(k === n ? 1 : 0); } });
    var t0 = a.time, ts = a.timeScale; a.timeScale = 0;
    for (var i = 0; i < 24; i++) { a.time = a.getClip().duration * i / 24; H3.mixer.update(0); H3.g.updateMatrixWorld(true); var y = H3.g.worldToLocal(wpos(H3.B.lFoot)).sub(H3.g.worldToLocal(wpos(H3.B.rFoot))).z; if (y > best) { best = y; F[n] = i / 24; } }
    a.time = t0; a.timeScale = ts; for (var k in oud) H3.act[k].setEffectiveWeight(oud[k]);
  });
  H3.mixer.update(0); return F;
}
/* hoe snel, welke kant op, en waar kijken heupen en borst heen: h.v, h.s, h.a (looprichting), h.kijk (heupen), h.borst (borst), h.vr (1 = gewoon vooruit lopen) */
function loopRichting(H3, w, h, dt, p, spelen, now) {
  var fs = w.team === 0 ? 1 : -1, naar = function (k) { return 1 - Math.exp(-dt * k); }, o = h.pos, dx = o ? w.x - o[0] : 0, dy = o ? w.y - o[1] : 0; h.pos = [w.x, w.y];
  if (Math.hypot(dx, dy) > Math.max(0.3, 10 * dt)) { if (h.vt) h.vt.forEach(function (f) { f.x += dx; f.y += dy; f.zw = null; }); dx = dy = 0; }
  var v = h.v || (h.v = [0, 0]), vo = [v[0], v[1]]; v[0] += (dx / dt - v[0]) * naar(25); v[1] += (dy / dt - v[1]) * naar(25); h.s = Math.hypot(v[0], v[1]);
  h.ac = h.ac || [0, 0]; h.ac[0] += ((v[0] - vo[0]) / dt - h.ac[0]) * naar(9); h.ac[1] += ((v[1] - vo[1]) / dt - h.ac[1]) * naar(9);
  if (h.s > 0.2) h.a = Math.atan2(v[0] * fs, v[1] * fs); var a = h.a || 0;
  var over = w.doelX == null ? (h.s > 0.5 ? 3 : 0) : Math.hypot(w.doelX - w.x, w.doelY - w.y), wandel = !STUDIO && (w.name === 'Trainer' || !!(MS && MS.state === 'wait')), doel = 0, ren = 0, ag = over > 0.35 && w.doelX != null ? Math.atan2((w.doelX - w.x) * fs, (w.doelY - w.y) * fs) : a, hoe = w.hoe == null ? 1 : w.hoe;
  if (h.s > 0.2 && Math.abs(draaiHoek(ag - a)) < 0.9) ag = a;   /* eens op weg volgt hij zijn eigen bocht */
  h.over = over; h.wandel = (h.wandel || 0) + ((wandel ? 1 : 0) - (h.wandel || 0)) * naar(6);
  if (wandel) doel = w.cheer || over < (w.jog ? 0.75 : 0.5) || w.doelX == null && h.s < 0.4 ? 0 : hoe ? ag : Math.abs(ag) < 1 ? ag * 0.7 : draaiHoek(ag) * 0.2;
  else {
    ren = hoe * smooth01((over - 0.35) / 0.8); if (h.s < 0.3 && over < 0.5) ren = 0;
    h.terug = !hoe && Math.abs(ag) > 1.9;
    doel = h.terug ? draaiHoek(ag - Math.PI) * 0.35 * smooth01(h.s / 0.8) : hoe ? clamp(ag, -2, 2) * 0.92 * ren : clamp(ag, -1.2, 1.2) * 0.3 * smooth01(h.s / 0.8) * smooth01((over - 0.2) / 0.5); if (p > 0.03) { doel *= 0.2 + 0.4 * smooth01((h.s - 1.5) / 1.2); if (h.r) doel = clamp(doel - h.r[25] * (w.hand === 'left' ? -1 : 1) * (1 - h.stil), -1.25, 1.25); }   /* versie 228: wie nog loopt, draait voeten en heupen al mee met de uithaal */   /* 227: snel opzij = de heupen draaien mee, anders kruisen de benen te ver */
  }
  /* versie 237: ver achteruit (een lob, een bal via het glas) loopt niemand met zijn borst naar het net. Je draait je meteen opzij, kruist je voeten en kijkt over je schouder naar de bal */
  if (w.doelX != null && !wandel) {
    var bx = (w.doelX - w.x) * fs, by = -(w.doelY - w.y) * fs, hsZ = w.hand === 'left' ? -1 : 1, bal = MS && MS.ball && MS.ball.c, mijn = MS && MS.receiver === w && w.cT > 0;
    if (!h.zk) { if (by > 1.25 && by > Math.abs(bx) * 0.6) h.zk = mijn && w.sk === 'over' ? hsZ : Math.abs(bx) > by * 0.7 ? (bx > 0 ? 1 : -1) : mijn ? (w.sk === 'bh' ? -hsZ : hsZ) : bal && Math.abs((bal[0] - w.x) * fs) > 0.5 ? ((bal[0] - w.x) * fs > 0 ? 1 : -1) : hsZ; }
    else if (by < 0.3) h.zk = 0;
  } else h.zk = 0;
  h.zij = (h.zij || 0) + ((h.zk ? 1 : 0) - (h.zij || 0)) * naar(h.zk ? 12 : 5); if (h.zk) { var zd = h.zk * (1.3 + 1.15 * smooth01((h.s - 1.7) / 1.9)); doel += (zd * (p > 0.03 ? 0.75 : 1) - doel) * h.zij; h.terug = false; }   /* versie 269: hoe sneller, hoe verder omgedraaid, anders werden het heel vlugge pasjes */
  h.ren = (h.ren || 0) + (ren - (h.ren || 0)) * naar(8);
  /* draaien met een veer: rustig op gang en zacht tot stilstand */
  /* versie 269: een mens draait eerst zijn hoofd (h.hd, zie lookAtBall), dan zijn borst en pas daarna zijn heupen en voeten. h.vb = hoeveel de borst voor is op de heupen */
  h.hd = doel; if (wandel && w.nx && !w.cheer) { var nx = (w.nx[0] - w.x) * fs, ny = (w.nx[1] - w.y) * fs; if (Math.hypot(nx, ny) > 0.9 && (w.wacht || 0) - now < 200) h.hd = Math.atan2(nx, ny); }
  if (h.bk == null || !wandel) { h.bk = h.kijk; h.bkv = h.kv || 0; h.hr = 0; }
  else {
    var bm = draaiHoek(doel - h.bk), hm = draaiHoek(h.hd - h.bk); if (Math.abs(hm) > 2.2) h.kz = h.kz || Math.sign(hm); else if (Math.abs(hm) < 1.2) h.kz = 0;   /* recht achter hem: hoofd en lichaam kiezen dezelfde kant en wisselen niet halverwege */
    if (h.kz && Math.abs(bm) > 2 && bm * h.kz < 0) bm += h.kz * 2 * Math.PI; if (h.kz && Math.abs(hm) > 2 && hm * h.kz < 0) hm += h.kz * 2 * Math.PI;
    h.bkv = clamp(h.bkv + (bm * 42 - 13 * h.bkv) * Math.min(dt, 0.03), -4.3, 4.3); h.bk = draaiHoek(h.bk + h.bkv * dt);
    h.hr = clamp(hm, -1.15, 1.15);
  }
  var kr = wandel ? 17 : p > 0.03 ? 18 : 10, mis = wandel ? draaiHoek(h.bk - h.kijk) : doel - h.kijk; h.kv = (h.kv || 0) + (mis * kr * kr - 2 * kr * (h.kv || 0)) * Math.min(dt, 0.03); h.kv = clamp(h.kv, wandel ? -4.6 : -9, wandel ? 4.6 : 9);
  h.kijk += h.kv * dt; if (wandel || Math.abs(h.kijk) > 3.3) h.kijk = draaiHoek(h.kijk);
  /* de borst blijft naar het net, behalve bij het echte lopen en het wandelen */
  var c = wandel ? 0 : p > 0.03 ? 1 : (0.88 - 0.52 * h.ren) * (1 - h.zij) + 0.42 * h.zij; h.c = h.c == null ? c : h.c + (c - h.c) * naar(p > 0.03 ? 14 : 6);
  h.vb = (h.vb || 0) + ((wandel ? clamp(draaiHoek(h.bk - h.kijk), -0.5, 0.5) : 0) - (h.vb || 0)) * naar(wandel ? 40 : 9);
  h.borst = h.kijk * (1 - h.c) + h.vb; w.kijk = h.kijk;
  var vr = smooth01((h.s - 0.5) / 0.9) * smooth01((Math.cos(a - h.kijk) - 0.35) / 0.45); h.vr = (h.vr || 0) + (vr - (h.vr || 0)) * naar(8);
}
/* de voeten: geeft per voet { x, y, z, g (draaiing), k (hiel omhoog) }. doel = waar de houding ze wil als hij stilstaat */
/* versie 227: een been gaat nooit door het andere. De zwaaiende voet gaat er voor of achter langs, en hoe verder de benen kruisen, hoe meer ruimte ertussen.
   In de richting van de heupen: g = hoeveel opzij van de andere voet (min = gekruist), y = hoeveel ervoor. Vrij is |y| >= 0,16 - 0,85 g (dan passen ook de knieën en dijen naast elkaar).
   De omweg staat dwars op de stap en wordt over de hele stap vooruit bekeken, zo wijkt de voet op tijd en vloeiend uit */
function voetLangs(q, o, z, e, d, th, fs, len, nr) {
  var Xx = Math.cos(th) * fs * d, Xy = -Math.sin(th) * fs * d, Yx = Math.sin(th) * fs, Yy = Math.cos(th) * fs, R0 = 0.16, H = 0.85;
  var ax = z.x - o.x, ay = z.y - o.y, tx = z.L[0] - z.x, ty = z.L[1] - z.y, g0 = (ax * Xx + ay * Xy) / len, y0 = (ax * Yx + ay * Yy) / len, tg = (tx * Xx + ty * Xy) / len, tf = (tx * Yx + ty * Yy) / len, l = Math.hypot(tg, tf);
  function nodig(ng, nf) {   /* hoe ver moet de voet nu opzij, als hij langs deze kant gaat? */
    var dl = Math.abs(nf) + H * ng, m = 0, sf = nf < 0 ? -1 : 1; if (dl < 0.25) return 9;
    for (var i = 0; i < 11; i++) { var f = i / 10, g = g0 + tg * f, y = y0 + tf * f, r = R0 - H * g; if (Math.abs(y) >= r) continue; var k = this.nu ? 1 - smooth01((Math.abs(f - e) - 0.08) / 0.34) : 1; m = Math.max(m, (r - sf * y) / dl * k); } return m;
  }
  if (g0 + tg < -0.26) { l = g0 + tg + 0.26; q.x -= Xx * l * len * e; q.y -= Xy * l * len * e; tg -= l; l = Math.hypot(tg, tf); }   /* niet verder kruisen dan een mens doet */
  var pg, pf; if (l < 0.05) { pg = 0.65; pf = 0.76 * (y0 < 0 ? -1 : 1); z.kn = 1; } else { pg = -tf / l; pf = tg / l; }
  if (z.kn == null || (z.kn * pg * H + Math.abs(pf) < 0.25)) { var A = nodig.call({}, pg, pf) - (pf > 0 ? 0.03 : 0), B = nodig.call({}, -pg, -pf) - (pf < 0 ? 0.03 : 0); z.kn = A <= B ? 1 : -1; }
  pg *= z.kn; pf *= z.kn; var m = Math.min(nodig.call({ nu: true }, pg, pf), 0.36); if (m < 0) m = 0;
  z.ux = (z.ux || 0) + ((Xx * pg + Yx * pf) * m * len - (z.ux || 0)) * nr; z.uy = (z.uy || 0) + ((Xy * pg + Yy * pf) * m * len - (z.uy || 0)) * nr; q.x += z.ux + (z.bx || 0); q.y += z.uy + (z.by || 0);
}
/* afstand tussen twee staven a-b en c-d (getallen, zo blijft het licht) */
function staafTussen(a, b, c, d) {
  var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2], wx = a[0] - c[0], wy = a[1] - c[1], wz = a[2] - c[2];
  var A = ux * ux + uy * uy + uz * uz || 1e-6, B = ux * vx + uy * vy + uz * vz, C = vx * vx + vy * vy + vz * vz || 1e-6, D = ux * wx + uy * wy + uz * wz, E = vx * wx + vy * wy + vz * wz, N = A * C - B * B, s = N > 1e-7 ? clamp((B * E - C * D) / N, 0, 1) : 0, t = (B * s + E) / C;
  if (t < 0) { t = 0; s = clamp(-D / A, 0, 1); } else if (t > 1) { t = 1; s = clamp((B - D) / A, 0, 1); }
  return Math.hypot(wx + s * ux - t * vx, wy + s * uy - t * vy, wz + s * uz - t * vz);
}
/* de knieën en de zwaaiende voet wijken net genoeg uit dat onderbenen en dijen naast elkaar blijven. h.bv = [knie links, knie rechts] (draai in radialen), de voet onthoudt zijn omweg in z.bx en z.by */
function beenVrij(H3, h, been, doel, polen, dt) {
  var v = H3.kl && H3.kl.vorm; if (!v) return; var sc = H3.g.scale.y || 1, rs = v.Leg * sc, ru = v.UpLeg * sc * 0.86, bv = h.bv || (h.bv = [0, 0]), P = been.map(function (k, i) {
    var a = wpos(k[0]), b = wpos(k[1]), t = doel[i].t; return { a: [a.x, a.y, a.z], L1: a.distanceTo(b), L2: b.distanceTo(wpos(k[2])), t: [t.x, t.y, t.z], p: [polen[i].x, polen[i].y, polen[i].z] }; }), zw = doel[0].zw ? 0 : doel[1].zw ? 1 : -1;
  function knie(q, h, x, z) {
    var t = [q.t[0] + x, q.t[1], q.t[2] + z], ux = t[0] - q.a[0], uy = t[1] - q.a[1], uz = t[2] - q.a[2], l = Math.hypot(ux, uy, uz) || 1e-4; ux /= l; uy /= l; uz /= l; l = Math.min(l, (q.L1 + q.L2) * 0.998);
    var d = q.p[0] * ux + q.p[1] * uy + q.p[2] * uz, px = q.p[0] - d * ux, py = q.p[1] - d * uy, pz = q.p[2] - d * uz, n = Math.hypot(px, py, pz) || 1; px /= n; py /= n; pz /= n;
    var cx = uy * pz - uz * py, cy = uz * px - ux * pz, cz = ux * py - uy * px, c = Math.cos(h), s = Math.sin(h), xx = (q.L1 * q.L1 - q.L2 * q.L2 + l * l) / (2 * l), hh = Math.sqrt(Math.max(0, q.L1 * q.L1 - xx * xx));
    var K = [q.a[0] + ux * xx + (px * c + cx * s) * hh, q.a[1] + uy * xx + (py * c + cy * s) * hh, q.a[2] + uz * xx + (pz * c + cz * s) * hh]; return [K, [q.a[0] + ux * l, q.a[1] + uy * l, q.a[2] + uz * l], [q.a[0] + (K[0] - q.a[0]) * 0.55, q.a[1] + (K[1] - q.a[1]) * 0.55, q.a[2] + (K[2] - q.a[2]) * 0.55]];
  }
  function in2(x) { var A = knie(P[0], x[0], zw === 0 ? x[2] : 0, zw === 0 ? x[3] : 0), B = knie(P[1], x[1], zw === 1 ? x[2] : 0, zw === 1 ? x[3] : 0), a = Math.max(0, 2 * rs + 0.004 - staafTussen(A[0], A[1], B[0], B[1])), b = Math.max(0, rs + ru - staafTussen(A[0], A[1], B[2], B[0])), c = Math.max(0, rs + ru - staafTussen(B[0], B[1], A[2], A[0])); return a * a + b * b + c * c; }
  var x = [bv[0], bv[1], 0, 0], oud = x.slice(); if (Math.abs(x[0]) + Math.abs(x[1]) < 0.004 && in2(x) < 1e-7) { bv[0] = bv[1] = 0; return; }
  function kost(x) { return 2500 * in2(x) + 0.12 * (x[0] * x[0] + x[1] * x[1]) + 25 * (x[2] * x[2] + x[3] * x[3]) + 0.2 * ((x[0] - oud[0]) * (x[0] - oud[0]) + (x[1] - oud[1]) * (x[1] - oud[1])); }
  var k = kost(x), S = [0.12, 0.12, 0.03, 0.03], mx = 9 * dt, mv = 3.5 * dt; for (var r = 0; r < 4; r++) { for (var i = 0; i < (zw < 0 ? 2 : 4); i++) [-S[i], S[i]].forEach(function (e) { var o = x[i], n = o + e; n = i < 2 ? clamp(clamp(n, oud[i] - mx, oud[i] + mx), -0.75, 0.75) : clamp(n, -mv, mv); if (n === o) return; x[i] = n; var q = kost(x); if (q < k) k = q; else x[i] = o; }); if (r) S = S.map(function (e) { return e / 2; }); }
  bv[0] = x[0]; bv[1] = x[1]; if (zw >= 0 && (x[2] || x[3])) { var z = doel[zw].zw; doel[zw].t.x += x[2]; doel[zw].t.z += x[3]; var o0 = T3([0, 0, 0]), ex = T3([1, 0, 0]).sub(o0), ey = T3([0, 1, 0]).sub(o0); z.bx = (z.bx || 0) + (x[2] * ex.x + x[3] * ex.z) / ex.lengthSq(); z.by = (z.by || 0) + (x[2] * ey.x + x[3] * ey.z) / ey.lengthSq(); }
  polen.forEach(function (p, i) { if (x[i]) p.applyAxisAngle(new THREE.Vector3(doel[i].t.x - P[i].a[0], doel[i].t.y - P[i].a[1], doel[i].t.z - P[i].a[2]).normalize(), x[i]); });
}
/* ---------- versie 240: de pas van een echt mens ----------
   Opgemeten aan een echt mens die wandelt (1,45 m/s) en jogt (3,1 m/s), in elf stukjes. Zwaai: e = hoever de voet al onderweg is, h = hoogte van de enkel (m), k = hiel omhoog (graden, min = tenen omhoog).
   Staan: s = hiel omhoog van landen tot afzetten. Vroeger waren de passen veel te groot: iedereen zakte door de knieën en ging opzij in spagaat. */
var PAS = {
  wandel: { e: [0, 0.024, 0.085, 0.175, 0.275, 0.383, 0.505, 0.645, 0.79, 0.92, 1], h: [0.086, 0.128, 0.17, 0.198, 0.195, 0.162, 0.11, 0.058, 0.03, 0.028, 0.03], k: [33, 55, 68, 69, 58, 45, 30, 12, -6, -18, -21], s: [-21, -14, -4, 0, 0, 0, 1, 2, 6, 14, 33] },
  ren: { e: [0, 0.023, 0.054, 0.11, 0.217, 0.364, 0.5, 0.64, 0.795, 0.943, 1], h: [0.085, 0.16, 0.265, 0.385, 0.475, 0.506, 0.425, 0.3, 0.155, 0.076, 0.02], k: [27, 56, 69, 90, 112, 111, 88, 55, 23, -1, -6], s: [-6, -5, -4, -4, -2, 0, 2, 6, 12, 19, 27] }
};
function pasPunt(rij, u) { u = clamp(u, 0, 1) * 10; var i = Math.min(9, Math.floor(u)); return rij[i] + (rij[i + 1] - rij[i]) * (u - i); }
/* wat voor pas past er bij deze snelheid en richting? Geeft: f = passen per been per seconde, be = deel dat de voet staat, voor = deel van de pas dat voor het lichaam ligt.
   rv, rz, ra = hoeveel vooruit, zijwaarts en achteruit (samen 1), g = joggen in plaats van wandelen */
function pasMaat(s, h, vaart) {
  var c = Math.cos((h.a || 0) - h.kijk), rz = 1 - c * c, rv = c > 0 ? c * c : 0, ra = c < 0 ? c * c : 0, kl = 1 - h.wandel, g = h.gang || 0, M = h.pm || (h.pm = {});
  var fw = (0.6 + 0.29 * s / Math.sqrt(h.len || 1)) * (1 - kl) + (1.12 + 0.24 * s) * kl, fr = 1.27 + 0.05 * s + 0.12 * kl + 0.3 * vaart * kl, fv = fw + (fr - fw) * g, fz = 1.5 + 0.32 * s + (h.zij || 0) * (-0.15 - 0.18 * s), fa = 0.8 + 0.42 * s + 0.2 * kl;   /* versie 269: ver achteruit = grote kruispassen */
  var bv = clamp(0.65 - 0.03 * s, 0.55, 0.65) * (1 - g) + clamp(0.47 - 0.04 * s, 0.3, 0.4) * g;   /* versie 269: bij het joggen staat een voet langer op de grond, dan zweeft hij minder */
  M.rv = rv; M.rz = rz; M.ra = ra; M.f = fv * rv + fz * rz + fa * ra + (h.zij || 0) * 0.62 * Math.min(1, s / 3); M.be = bv * rv + clamp(0.6 - 0.09 * s, 0.36, 0.56) * rz + clamp(0.64 - 0.07 * s, 0.42, 0.6) * ra; M.voor = (0.47 - 0.1 * g) * rv + (0.5 - 0.08 * (h.zij || 0)) * rz + 0.56 * ra; return M;
}
/* de zwaai op moment u: [onderweg, hoogte van de enkel, hiel omhoog (rad)]; achteruit lopen is vooruit lopen achterstevoren (zo is het ook gemeten bij mensen) */
function pasZwaai(u, h, s, uit) {
  var M = h.pm, g = h.gang || 0, W = PAS.wandel, N = PAS.ren, hs = clamp(s / 1.3, 0.5, 1.05), hr = clamp(s / 3.1, 0.6, 1.1), glad = u * u * (3 - 2 * u), e = 0, z = 0, k = 0, m;
  if (M.rv > 0.01) { m = pasPunt(W.e, u) * (1 - g) + pasPunt(N.e, u) * g; e += m * M.rv; z += (pasPunt(W.h, u) * hs * (1 - g) + pasPunt(N.h, u) * hr * g) * M.rv; k += (pasPunt(W.k, u) * hs * (1 - g) + pasPunt(N.k, u) * hr * g) * M.rv; }
  if (M.ra > 0.01) { e += (1 - pasPunt(W.e, 1 - u)) * M.ra; z += pasPunt(W.h, 1 - u) * 0.55 * M.ra; k += pasPunt(W.k, 1 - u) * 0.45 * M.ra; }
  if (M.rz > 0.01) { e += (glad * 0.8 + u * 0.2) * M.rz; z += (0.02 + (0.035 + 0.02 * s) * Math.sin(Math.PI * Math.pow(u, 0.85))) * M.rz; k += (12 * (1 - u) + 14 * Math.sin(Math.PI * u) - 3 * u) * M.rz; }
  uit[0] = e; uit[1] = z; uit[2] = k * GRAAD; return uit;
}
function pasStaan(u, h, s, reis) { var M = h.pm, g = h.gang || 0; return ((pasPunt(PAS.wandel.s, u) * (1 - g) * clamp(reis / 0.8, 0, 1) + pasPunt(PAS.ren.s, u) * g * clamp(reis / 0.6, 0, 1.2)) * M.rv + pasPunt(PAS.wandel.s, 1 - u) * 0.45 * clamp(reis / 0.6, 0, 1) * M.ra + 13 * Math.pow(u, 3) * M.rz) * GRAAD; }
var ZWU = [0, 0, 0];
/* versie 269: waar zit de enkel als de voet afrolt? k min = tenen omhoog, dan staat hij op de hiel; k plus = hiel omhoog, dan staat hij op de bal van de voet. Dat punt mag niet over de grond schuiven.
   Geeft hoever de enkel naar voren (0) en omhoog (1) gaat tegenover een platte voet; e = hoogte van de enkel */
var ROL = [0, 0];
function voetRol(k, len, e) {
  var s = Math.sin(Math.abs(k)), c = 1 - Math.cos(k), a = (k > 0 ? 0.11 : 0.075) * len;
  ROL[0] = k > 0 ? a * c + e * s : -a * c - e * s; ROL[1] = a * s - e * c; return ROL;
}
/* versie 269: iedereen heeft zijn eigen manier van lopen. Ze hangt aan je naam, dus ze is altijd dezelfde, ook op een tweede laptop: rit = tempo van de passen, arm = hoe ver de armen slingeren,
   leun = hoe recht je loopt, br = hoe breed, teen = tenen naar buiten, heup = hoeveel de heupen draaien, elb = hoe gebogen de armen hangen */
function eigenStijl(w) {
  if (w.eig) return w.eig; var r = mulberry(hashStr((w.name || '') + '|stap'));
  return w.eig = { rit: 0.94 + 0.12 * r(), arm: 0.76 + 0.48 * r(), leun: (r() - 0.5) * 0.08, br: -0.008 + 0.028 * r(), teen: -0.05 + 0.15 * r(), heup: 0.75 + 0.5 * r(), elb: (r() - 0.5) * 0.24 };
}
function klok2() { return (Math.random() + Math.random() + Math.random() - 1.5) * 1.63; }   /* toeval rond nul, meestal klein */
function zetStappen(w, h, dt, doel, len, p, sprong) {
  var fs = w.team === 0 ? 1 : -1, th = h.kijk, s = h.s, v = h.v, naar = function (k) { return 1 - Math.exp(-dt * k); }, spel = 1 - h.wandel;
  var pl = function (x, y) { var cs = Math.cos(th), sn = Math.sin(th); return [w.x + (x * cs + y * sn) * fs * len, w.y + (y * cs - x * sn) * fs * len]; };
  var D = doel.map(function (q) { var a = pl(q[0], q[1]); return [a[0], a[1], th + q[2]]; });
  if (!h.vt) h.vt = D.map(function (q) { return { x: q[0], y: q[1], g: q[2], z: 0, k: 0, zw: null, t: 0 }; });
  var f = h.vt, eig = eigenStijl(w), enk = h.vh || 0.08;
  if (sprong > 0.02) {   /* in de lucht gaan de voeten met het lichaam mee */
    f.forEach(function (q, i) { q.x += (D[i][0] - q.x) * naar(13) + v[0] * dt; q.y += (D[i][1] - q.y) * naar(13) + v[1] * dt; q.g += draaiHoek(D[i][2] - q.g) * naar(13); q.vo = (q.vo || 0) * (1 - naar(20)); q.op = (q.op || 0) * (1 - naar(20)); q.z += (0 - q.z) * naar(14); q.k += (0 - q.k) * naar(14); q.zw = null; q.t = 0; }); h.lo = false;
    return f;
  }
  var lo = h.lo ? s > 0.2 : s > 0.26, vaart = clamp(Math.hypot(h.ac[0], h.ac[1]) / 8, 0, 1) * spel, vh = s > 0.05 ? [v[0] / s, v[1] / s] : [0, 0], recht = Math.cos((h.a || 0) - th), vooruit = clamp(recht, 0, 1);
  /* pasritme (passen per been per seconde) en hoe lang een voet blijft staan: wandelen rustig, in het spel korter en sneller */
  var gr = (h.wandel > 0.5 ? w.jog : w.hoe && h.over > 1.2) ? 0.9 : h.jog ? 1.8 : 2.1; h.jog = s > gr; h.gang = (h.gang || 0) + ((h.jog ? 1 : 0) - (h.gang || 0)) * naar(h.jog ? 14 : 8);   /* wie gaat joggen, jogt vanaf de eerste pas */
  h.len = len; var pm = pasMaat(s, h, vaart), c = pm.f / Math.sqrt(len) * eig.rit, be = pm.be, reis = s * be / c;
  if (lo && !h.lo) {   /* vertrekken: zijwaarts met het been van die kant, vooruit met het achterste been */
    var bezig = f[0].zw ? 0 : f[1].zw ? 1 : -1, een = bezig; if (een < 0) { var voor = f.map(function (q) { return (q.x - w.x) * vh[0] + (q.y - w.y) * vh[1]; }); een = h.eerst != null ? h.eerst : Math.abs(recht) < 0.6 ? (voor[0] > voor[1] ? 0 : 1) : (voor[0] < voor[1] ? 0 : 1); }
    f[0].fa = f[1].fa = 0; h.ph = be + (bezig >= 0 ? f[een].zw.u * (1 - be) : 0) - 0.5 * een;
  }
  if (!lo && h.lo) f.forEach(function (q) { if (q.zw) q.zw.tr = clamp((1 - q.zw.u) * 0.28, 0.06, 0.2); });
  h.lo = lo; if (lo) h.ph = (h.ph + c * dt) % 1;
  var sinA = Math.sin((h.a || 0) - th), zijw = smooth01((Math.abs(sinA) - 0.35) / 0.35);
  f.forEach(function (q, i) {
    var d = i ? 1 : -1, o = f[1 - i], u, fa = 0, z = q.zw, tr;
    if (lo) {
      fa = ((h.ph + 0.5 * i) % 1 + 1) % 1; var ver = Math.hypot(q.x - w.x, q.y - w.y);
      if (!z && (fa >= be || (ver > 0.62 * len && !o.zw && fa > be * 0.4))) z = q.zw = { x: q.x, y: q.y, g: q.g, k: q.k, u: 0, L: null };
      else if (z && q.fa > fa + 0.3) { z = q.zw = null; q.t = 0; }   /* de pas is rond: geland */
      q.fa = fa; tr = Math.max(0.02, (1 - fa) / c);
    }
    if (!lo && !z) {   /* staan: een stapje zetten als de voet te ver van zijn plek is */
      q.t += dt; var fout = Math.hypot(D[i][0] - q.x, D[i][1] - q.y), fo = Math.hypot(D[1 - i][0] - o.x, D[1 - i][1] - o.y), gf = Math.abs(draaiHoek(D[i][2] - q.g));
      var om = p > 0.02 || h.wandel < 0.5 || Math.abs(h.kv || 0) < 0.6 ? 0 : (h.kv > 0) === (i > 0) ? 1 : -1;   /* versie 269: wie zich omdraait, zet eerst de voet aan die kant weg */
      if (!o.zw && q.t > 0.05 && (om > 0 || fout >= fo - 0.02 && (om === 0 || q.t > 0.22)) && (fout > (p > 0.02 ? 0.06 : 0.1) * len || gf > (om ? 0.3 : 0.4))) z = q.zw = { x: q.x, y: q.y, g: q.g, k: q.k, u: 0, L: null, tr: p > 0.02 ? 0.15 : 0.2 + Math.min(0.1, fout * 0.15) };
    }
    if (z) {
      if (!lo) { tr = z.tr; z.tr -= dt; }
      var L, m; if (lo) {
        /* waar is het lichaam als deze voet landt, en nog een halve pas verder; nooit voorbij de plek waar hij stopt */
        m = Math.min(s * tr + reis * pm.voor, h.over + 0.12); var br = ((0.15 - 0.085 * vooruit * smooth01((s - 0.3) / 0.9)) * (1 - zijw) + clamp((0.14 + reis * Math.abs(sinA) / len) / 2, 0.15, 0.27) * zijw) * d, zacht = smooth01((h.over - 0.3) / 0.9), a0; if (z.va == null) { z.va = 1 + clamp(klok2(), -2, 2) * 0.02; z.vb = clamp(klok2(), -2, 2) * 0.012; }
        m *= z.va; br += d * (eig.br + z.vb) * vooruit; a0 = pl(br, 0);   /* versie 269: geen twee stappen zijn precies gelijk (bij mensen lengte 2 %, breedte 15 %) */
        L = [a0[0] + vh[0] * m, a0[1] + vh[1] * m, th + d * (0.1 + eig.teen + 0.08 * (1 - vooruit))];
        L = [L[0] * zacht + (D[i][0] + vh[0] * m) * (1 - zacht), L[1] * zacht + (D[i][1] + vh[1] * m) * (1 - zacht), L[2]];
      } else L = [D[i][0] + v[0] * Math.max(0, z.tr), D[i][1] + v[1] * Math.max(0, z.tr), D[i][2]];
      if (!z.L) z.L = L; else for (var j = 0; j < 3; j++) z.L[j] += (j === 2 ? draaiHoek(L[2] - z.L[2]) : L[j] - z.L[j]) * naar(24);
      u = z.u = Math.min(1, z.u + (1 - z.u) * Math.min(1, dt / Math.max(dt, tr))); var e = u * u * (3 - 2 * u); e = e * 0.7 + u * 0.3; if (lo) { pasZwaai(u, h, s, ZWU); e = ZWU[0]; }
      q.x = z.x + (z.L[0] - z.x) * e; q.y = z.y + (z.L[1] - z.y) * e; voetLangs(q, o, z, e, d, th, fs, len, naar(34)); q.g = z.g + draaiHoek(z.L[2] - z.g) * e;
      if (z.h0 == null) z.h0 = q.z + (q.op || 0);
      if (lo) { var in0 = smooth01(u / 0.16); q.k = z.k * (1 - in0) + ZWU[2] * in0; q.z = z.h0 * (1 - in0) + ZWU[1] * len * in0; }
      else { var top = 0.03 + Math.min(0.05, Math.hypot(z.L[0] - z.x, z.L[1] - z.y) * 0.12), dk = 1 - smooth01(u / 0.75); q.k = z.k * dk; q.z = z.h0 * dk + top * len * Math.sin(Math.PI * Math.pow(u, 0.8)); }
      q.op = 0; q.vo = (z.vo = z.vo == null ? q.vo || 0 : z.vo) * (1 - smooth01(u / 0.5)) + (q.k < 0 ? voetRol(q.k, len, enk)[0] * smooth01((u - 0.6) / 0.35) : 0);
      if (u >= 0.999 || (!lo && z.tr <= 0)) { q.zw = null; q.t = 0; q.z = 0; }
    } else { q.z += (0 - q.z) * naar(30); var kd = lo ? pasStaan(fa / be, h, s, reis / len) : 0; q.k += (kd - q.k) * naar(lo ? 34 : 14); voetRol(q.k, len, enk); q.vo = ROL[0]; q.op = ROL[1]; }
  });
  return f;
}

/* ---------- VERSIE 226: stilstaan als een mens (Jouw speler) ----------
   Vraag van Victor: hij stond er als een robot. Niemand staat recht op twee benen. Het gewicht rust op één been: die heup staat hoger en meer opzij, de
   schouders hellen de andere kant op en de vrije voet staat los. Na een tijdje wisselt hij van been en zet hij de vrije voet opnieuw neer. De armen nemen af en
   toe een andere houding aan (ARMH), hij heeft kleine gewoontes (GEWOON), kijkt je aan, kijkt eens weg en knippert. Alles met een eigen, onregelmatige klok. */
var ARMH = {
  los: HK({ om: 1, pols: [0.262, 0.08, 0.895], rkY: [0.1, 0.58, -0.8], rkZ: [0.96, -0.12, 0.1], vrij: [-0.25, 0.062, 0.905], elb: [0.3, -0.9, -0.25], elbV: [0.3, -0.9, -0.25], kl: 0 }),
  heup: HK({ om: 1, pols: [0.27, 0.085, 0.89], rkY: [0.12, 0.6, -0.78], rkZ: [0.96, -0.12, 0.1], vrij: [-0.185, 0.0, 1.1], elb: [0.3, -0.9, -0.25], elbV: [0.9, -0.5, -0.1], kl: 0 }),
  voor: HK({ om: 1, pols: [0.13, 0.25, 0.99], rkY: [-0.66, 0.38, 0.65], rkZ: [0.45, 0.85, 0.05], vrij: [-0.13, 0.3, 1.08], steun: 1, elb: [0.55, -0.5, -0.65], elbV: [0.55, -0.5, -0.65], kl: 0 }),
  laag: HK({ om: 1, pols: [0.155, 0.27, 1.05], rkY: [-0.88, 0.32, 0.34], rkZ: [0.25, 0.6, 0.75], vrij: [-0.1, 0.24, 1.02], steun: 1, elb: [0.5, -0.6, -0.6], elbV: [0.85, -0.5, -0.3], kl: 0 }),
  kijk: HK({ om: 1, pols: [0.1, 0.28, 1.06], rkY: [-0.46, 0.28, 0.84], rkZ: [0.3, 0.9, -0.2], vrij: [-0.1, 0.32, 1.16], steun: 1, elb: [0.6, -0.4, -0.7], elbV: [0.6, -0.4, -0.7], kl: 0 })
};
/* kleine gewoontes en hoelang ze duren (ms) */
var GEWOON = { racket: 4600, tenen: 2100, schouders: 1900, zucht: 4200, zwaai: 3000, nek: 3000, hiel: 1900 };
function av2(av) { av = av || {}; return [[av.gender, av.shirt, av.shorts, av.rok, av.outfit].join(), av.gender + av.shoes]; }
function stilStaan(H3, w, h, now, dt) {
  var rnd = function (a, b) { return a + Math.random() * (b - a); }, kies = function (l, niet) { l = l.filter(function (x) { return x !== niet; }); return l[Math.floor(Math.random() * l.length)]; };
  var L = h.lv || (h.lv = { k: 1, g: 1, gv: 1, gd: 1, gt: -1e6, vr: [0.09, -0.03, 0.14], vv: [-0.132, 0.085, -0.46], wissel: now + rnd(2500, 4200), hou: 'los', houT: now + rnd(6000, 9000), aV: ARMH.los, aD: ARMH.los, aT: -1e6, arm: ARMH.los,
    doenT: now + rnd(5000, 8000), doet: '', ot: now + rnd(2500, 4500), weg: null, kn: now + rnd(800, 2500), kn0: -1e6, mt: 0, mj: [0, 0], fz: Math.random() * 6 });
  var vrouw = !!(w.av && w.av.gender === 'v'), sm = vrouw ? 0.86 : 1, leef = !STUDIO.stil, heel = !STUDIO.focus || STUDIO.focus === 'body', nieuw = now - (STUDIO.nieuw || -1e6) < 9000, t = now / 1000 + L.fz, D = L.doet, u = D ? (now - L.d0) / GEWOON[D] : 0;
  if (D && u >= 1) { D = L.doet = ''; u = 0; }
  L.k += ((STUDIO.anim === 'staan' && !w.cheer ? 1 : 0) - L.k) * (1 - Math.exp(-dt * 5));
  /* van been wisselen: eerst gaat het gewicht over, daarna zet hij de voet die vrijkomt opnieuw neer */
  if (leef && now > L.wissel && !L.stap && !D) { L.gv = L.g; L.gd = -L.gd; L.gt = now; L.wissel = now + rnd(6000, 11500); L.zet = now + 640; }
  L.g = L.gv + (L.gd - L.gv) * smooth01((now - L.gt) / 1200);
  if (L.zet && now > L.zet) { var wie = L.gd > 0 ? 'vv' : 'vr', sg = L.gd > 0 ? -1 : 1, vast = L.gd > 0 ? L.vr : L.vv, ny = rnd(-0.03, 0.1); if (Math.abs(ny - vast[1]) < 0.035) ny = vast[1] + (vast[1] > 0.035 ? -0.05 : 0.055); L.stap = { wie: wie, van: L[wie], naar: [sg * rnd(0.112, 0.15), ny, sg * rnd(0.3, 0.55)], t0: now }; L.zet = 0; }
  var til = { vr: 0, vv: 0 };
  if (L.stap) { var su = clamp((now - L.stap.t0) / 560, 0, 1), se = smooth01(su); L[L.stap.wie] = L.stap.van.map(function (a, i) { return a + (L.stap.naar[i] - a) * se; }); til[L.stap.wie] = Math.sin(Math.PI * su) * 0.042; if (su >= 1) L.stap = null; }
  /* de armen: los, een hand in de zij, of het racket met twee handen voor zich. Koos je net iets nieuws of kijk je van dichtbij, dan hangen ze gewoon los */
  var naarArm = function (n) { L.hou = n; L.aV = L.arm; L.aD = ARMH[n]; L.aT = now; L.houT = now + (n === 'los' ? rnd(6500, 11000) : rnd(6000, 9500)); };
  if (L.hou !== 'los' && (!heel || nieuw || !leef)) naarArm('los');
  else if (leef && heel && !nieuw && !D && now > L.houT) naarArm(L.hou !== 'los' ? 'los' : L.vorige = kies(['heup', 'voor', 'laag'], L.vorige));
  L.arm = mengHouding(L.aV, L.aD, smooth01((now - L.aT) / 1500));
  /* een kleine gewoonte, alleen met losse armen */
  if (leef && !D && now > L.doenT) { if (L.hou === 'los' && now - L.aT > 1500 && now - L.gt > 1500 && !L.stap && now > (STUDIO.nieuw || 0) + 3000) { D = L.doet = L.laatst = kies(heel ? Object.keys(GEWOON) : ['zucht'], L.laatst); L.d0 = now; u = 0; L.doenT = now + rnd(9000, 15000); } else L.doenT = now + 600; }
  var e = D ? smooth01(u / 0.25) * (1 - smooth01((u - 0.75) / 0.25)) : 0, r = D === 'racket' ? mengHouding(L.arm, ARMH.kijk, e) : L.arm.slice(), sch = 0, nek = 0; r = r.slice();
  /* armen hangen nooit helemaal stil: elk op zijn eigen tel */
  r[1] += Math.sin(t * 0.9 + 0.7) * 0.006; r[0] += Math.sin(t * 0.63) * 0.003; r[13] += Math.sin(t * 0.77 + 2.4) * 0.007 * (1 - r[17]); r[12] += Math.sin(t * 0.53 + 1.1) * 0.003 * (1 - r[17]);
  var golf = D ? Math.sin(u * GEWOON[D] / 1000 * 2 * Math.PI * (D === 'zwaai' ? 0.95 : D === 'hiel' ? 2.1 : 1)) : 0;
  if (!vrouw) r[0] -= 0.008 * (1 - Math.min(1, r[17] * 2)); else { r[2] += 0.012 * (1 - Math.min(1, r[17] * 2)); r[14] += 0.03 * (1 - r[17]); r[0] -= 0.02 * (1 - Math.min(1, r[17] * 2)); r[12] += 0.024 * (1 - r[17]) * (1 - smooth01((r[14] - 0.95) / 0.12)); }   /* kortere armen: nooit helemaal gestrekt, anders schiet de elleboog los */
  if (D === 'zwaai') { r[1] += 0.1 * golf * e; r[0] += 0.02 * e; r[4] += 0.42 * golf * e; r[13] -= 0.035 * golf * e; }
  if (D === 'schouders') { sch = 0.36 * Math.sin(Math.PI * smooth01(u)); r[10] -= 0.05 * e; }
  if (D === 'nek') nek = 0.24 * Math.sin(2 * Math.PI * u) * e;
  L.zucht = D === 'zucht' ? e : 0;
  /* het lichaam: heup boven het standbeen, schouders de andere kant op, en nooit helemaal stil */
  var g = L.g, wm = (g + 1) / 2, zw1 = Math.sin(t * 0.83) * 0.5 + Math.sin(t * 1.37 + 1.3) * 0.3 + Math.sin(t * 2.21 + 0.4) * 0.2, zw2 = Math.sin(t * 0.61 + 2) * 0.55 + Math.sin(t * 1.73) * 0.3 + Math.sin(t * 2.6 + 1) * 0.15;
  L.vr.concat(L.vv).forEach(function (a, i) { r[26 + i] = i % 3 ? a : a * sm; });   /* een vrouw staat gemiddeld wat smaller, met de heup iets meer opzij */
  r[34] = til.vr; r[35] = til.vv;
  r[32] = (L.vr[0] * sm - 0.082 * sm) * wm + (L.vv[0] * sm + 0.082 * sm) * (1 - wm) + zw1 * 0.006 - 0.022 + 0.027 * g * sm; r[16] = (L.vr[1] * wm + L.vv[1] * (1 - wm)) * 0.75 + 0.012 + zw2 * 0.005; r[15] = 0.012 + 0.012 * (1 - g * g);
  r[11] = 0.17 * g + zw1 * 0.008; r[9] += -0.07 * g + zw2 * 0.02; r[25] = 0.085 * g; r[10] += 0.02 + zw2 * 0.006; L.kantel = (vrouw ? -0.165 : -0.145) * g;
  var los = 1 - Math.min(1, Math.abs(r[17]) * 2); r[0] += (r[32] * 0.55 + 0.027 * Math.max(0, g)) * los; r[12] += (r[32] * 0.55 - 0.012 * Math.max(0, -g)) * (1 - r[17]); r[2] -= 0.012 * g * los; r[14] += 0.012 * g * (1 - r[17]); if (los < 1) { r[0] += r[32] * 0.75 * (1 - los); r[1] += r[16] * 0.7 * (1 - los); r[12] += r[32] * 0.75 * r[17]; }   /* versie 229: het racket gaat mee als hij op zijn andere been gaat staan */
  if (D === 'tenen') { var op = Math.pow(Math.sin(Math.PI * clamp((u - 0.08) / 0.84, 0, 1) * 2), 2) * 0.036; r[34] = r[35] = op; r[15] -= op * 0.95; }
  if (D === 'hiel') r[g > 0 ? 35 : 34] = Math.max(0, golf) * 0.024 * e;
  L.sch = sch; L.nek = nek + (-0.035 * g + zw2 * 0.02); L.heup = L.hou === 'heup' ? smooth01((now - L.aT - 250) / 900) : L.aV === ARMH.heup || L.heup > 0 ? Math.max(0, (L.heup || 0) - dt * 2.4) : 0;
  /* kijken: meestal naar jou, af en toe even weg, en naar zijn racket als hij dat bekijkt. De ogen gaan eerst, het hoofd volgt een stuk */
  var kop = H3.B.head ? wpos(H3.B.head) : null, hy = kop ? kop.y + 0.05 : 1.68, th = draaiHoek((STUDIO.rot || 0) * GRAAD), R = STUDIO.camR || 5.2, dicht = STUDIO.focus === 'head';
  if (leef && now > L.ot) { L.weg = L.weg ? null : [rnd(0.25, dicht ? 0.45 : 0.85) * (Math.random() < 0.5 ? -1 : 1), rnd(-0.2, 0.07)]; L.ot = now + (L.weg ? rnd(700, 1900) : rnd(2800, 6500)); if (Math.random() < 0.6) L.kn = Math.min(L.kn, now + 40); }
  if (now > L.mt) { L.mj = [rnd(-0.014, 0.014), rnd(-0.01, 0.01)]; L.mt = now + rnd(350, 1300); }
  var gy = Math.abs(th) < 1.15 ? th : 0, gp = Math.abs(th) < 1.15 ? Math.atan2((STUDIO.camY || 1.05) - hy, R) : -0.03;
  if (L.weg) { gy = L.weg[0]; gp = L.weg[1]; }
  gy += L.mj[0]; gp += L.mj[1]; L.oog = [w.x + Math.sin(gy) * 3, w.y + Math.cos(gy) * 3, hy + Math.tan(gp) * 3];
  /* trek je hem iets nieuws aan, dan bekijkt hij het even: zijn schoenen, of zijn kleren */
  var kl = av2(w.av); if (L.kl && leef && heel && !D) { if (kl[1] !== L.kl[1]) L.zie = [now + 350, now + 1700, 0.36, 0.08]; else if (kl[0] !== L.kl[0]) L.zie = [now + 350, now + 1500, 0.4, 0.98]; } L.kl = kl;
  if (L.zie) { if (now > L.zie[1]) L.zie = null; else if (now > L.zie[0]) L.oog = [w.x, w.y + L.zie[2], L.zie[3]]; }
  if (D === 'racket' && e > 0.35 && H3.racket) { var rp = new THREE.Vector3(0, BLAD[S.sport] || 0.3, 0).applyMatrix4(H3.racket.matrixWorld); L.oog = [rp.x, -rp.z, rp.y]; }
  if (D === 'hiel' && u > 0.1 && u < 0.7) L.oog = [w.x + (g > 0 ? -0.15 : 0.15), w.y + 0.5, 0.1];
  L.kop = dicht ? 0.12 : 0.62;
  /* knipperen: om de paar tellen, soms twee keer kort na elkaar */
  if (now > L.kn) { L.kn0 = now; L.kn = now + (Math.random() < 0.14 ? 330 : rnd(2600, 6600)); }
  var kt = now - L.kn0; L.dicht = kt < 75 ? smooth01(kt / 75) : kt < 105 ? 1 : 1 - smooth01((kt - 105) / 150);
  L.r = r; return L;
}
/* versie 240: de armen van iemand die wandelt of jogt. Een arm slingert vanuit de schouder, tegen het been van die kant in; bij het joggen is de elleboog gebogen. De arm met het racket slingert
   minder mee. kant = 1 rechts of -1 links; geeft de plek van de pols, en h.armT = hoever de arm nu naar voren zwaait (rad) */
function armSlinger(h, kant, racket, S, L1, L2, F, Rk, eig) {
  /* versie 269: elk zijn eigen zwaai (eig), en de arm met het racket hangt losser: de elleboog plooit en strekt mee */
  var g = h.gang || 0, s = h.s, a = Math.cos(2 * Math.PI * ((h.ph || 0) + 0.03)) * kant * (h.lo ? 1 : 0); var A0 = clamp(0.08 + 0.17 * s, 0, 0.38) * (racket ? 0.7 : 1) * eig.arm, A1 = (racket ? 0.24 : 0.46) * eig.arm;
  var th = (0.03 + (racket ? 0.03 : 0) + A0 * a) * (1 - g) + ((racket ? 0.02 : -0.2) + A1 * a) * g, be = (0.2 + eig.elb + (racket ? 0.1 : 0) + (racket ? 0.17 : 0.13) * (1 + a)) * (1 - g) + ((racket ? 1.4 : 1.5) + (racket ? 0.14 : 0.2) * a) * g, x = 0.055 * (1 - g) + (racket ? 0.05 : -0.02 - 0.05 * Math.max(0, a)) * g;
  h.armT = h.armT || {}; h.armT[kant] = th; var u = th + be, l1 = L1 * 0.99, l2 = L2 * 0.99;
  return S.clone().addScaledVector(F, l1 * Math.sin(th) + l2 * Math.sin(u)).addScaledVector(Rk, x).add(new THREE.Vector3(0, -l1 * Math.cos(th) - l2 * Math.cos(u), 0));
}
/* zet heel het lichaam: geeft terug waar het racket hoort */
function neemHouding(H3, w, now, dt, live, spd) {
  var B = H3.B, fs = w.team === 0 ? 1 : -1, hs = w.hand === 'left' ? -1 : 1, len = bodyOf(w.av).h / 184, V = THREE.Vector3, Up = new V(0, 1, 0), F = new V(0, 0, -fs), R = new V(fs, 0, 0), O = T3([w.x, w.y, 0]);
  var naar = function (k) { return 1 - Math.exp(-dt * k); }, asDraai = function (b, as, h) { if (b && h) rotBoneWorld(b, new THREE.Quaternion().setFromAxisAngle(as, h)); };
  var plek = function (a, i) { return O.clone().addScaledVector(R, a[i] * hs * len).addScaledVector(F, a[i + 1] * len).addScaledVector(Up, a[i + 2] * len); };
  var kant = function (x, y, z) { return R.clone().multiplyScalar(x * hs).addScaledVector(F, y).addScaledVector(Up, z).normalize(); };
  var h = H3.hz || (H3.hz = { klaar: 0, stil: 1, loop: 0, kijk: 0, vlug: 0, rev: 1, r: null, van: null, jui: Math.random() < 0.5 ? 0 : 1, zw: Math.random() * 6 });
  /* klaar om te spelen, of ontspannen (tussen twee punten, en in Jouw speler) */
  var spelen = STUDIO ? !!STUDIO.klaar : S.phase === 'play' && w.name !== 'Trainer' && !(MS && MS.state === 'wait' && now < (MS.nextAt || 0) - 700);
  h.klaar += ((spelen ? 1 : 0) - h.klaar) * naar(4);
  h.stil += ((1 - smooth01(spd / 1.5)) - h.stil) * naar(9); h.loop += (smooth01((spd - 0.5) / 1.3) - h.loop) * naar(9);
  h.net = (h.net || 0) + ((w.zone === 'net' && !STUDIO ? 1 : 0) - (h.net || 0)) * naar(5);
  var rust = mengRij(HOUD.rust, h.net > 0.01 ? mengRij(HOUD.klaar, HOUD.net, h.net) : HOUD.klaar, h.klaar), p = swingPhase(w, now), T = slagVanW(w), F0 = F.clone(), R0 = R.clone(), echt = !STUDIO;
  /* versie 219: heel het bovenlichaam draait mee met de borst (bij het wandelen helemaal, in het spel maar een beetje) */
  if (echt) { loopRichting(H3, w, h, dt, p, spelen, now); F.multiplyScalar(Math.cos(h.borst)).addScaledVector(R0, Math.sin(h.borst)); R.multiplyScalar(Math.cos(h.borst)).addScaledVector(F0, -Math.sin(h.borst)); }
  var loopt = h.loop * (echt ? h.vr : 1);
  var lv = STUDIO && !STUDIO.portrait && !live ? stilStaan(H3, w, h, now, dt) : null, lk = lv ? lv.k : 0; if (lv && !STUDIO.klaar) rust = mengHouding(rust, lv.r, lv.k);
  if (w.cheer) rust = HOUD['juich' + h.jui];
  /* versie 269: wie tussen twee punten even stilstaat, neemt meestal met zijn vrije hand het racket vast, zoals echte spelers */
  if (echt && w.name !== 'Trainer') {
    var stilT = !spelen && !w.cheer && !live && S.phase === 'play' && MS && MS.state === 'wait' && spd < 0.12 && p <= 0; if (!stilT) h.stT = 0; else if (!h.stT) { h.stT = now + 350 + 700 * Math.random(); if (!h.vst) h.vsh = Math.random() < 0.72 ? (Math.random() < 0.6 ? 'laag' : 'voor') : ''; }
    h.vst = clamp((h.vst || 0) + (stilT && now > h.stT && h.vsh ? dt / 0.95 : -dt / 0.5), 0, 1); if (h.vst > 0) { h.vsn = h.vsh || h.vsn; rust = mengHouding(rust, ARMH[h.vsn], smooth01(h.vst)); }
  }
  if (echt && !w.cheer) { rust = mengRij(rust, rust, 0); rust[10] += eigenStijl(w).leun * (1 - 0.6 * h.klaar); }
  if (h.loop > 0.01) { var ls = loopt * (1 - h.klaar * 0.35); rust = mengRij(rust, rust, 0); rust[17] *= 1 - loopt; [0.02, 0.8, 0.6].forEach(function (q, i) { rust[3 + i] += ((h.klaar > 0.5 || spd > 2.5 ? [0.02, 0.75, 0.62][i] : echt ? [0.1, 0.5, -0.86][i] : rust[3 + i]) - rust[3 + i]) * ls; }); rust[10] += ((echt ? 0.02 + (0.14 * h.klaar) * (1 - h.vr) + (h.gang || 0) * h.vr * (0.07 * smooth01((spd - 3.6) / 2) - 0.1) : 0.06 + 0.12 * h.klaar) - rust[10]) * h.loop; }   /* versie 240: het filmpje van het lopen leunt zelf al 14 graden voorover, een mens die jogt ongeveer 8 */
  /* versie 237: zodra je ziet dat de bal naar jou komt, draaien je schouders al mee; bij een hoge bal gaat het racket ook meteen omhoog (nagekeken bij echte wedstrijden) */
  if (echt) {
    var mb = MS && MS.state === 'rally' && MS.receiver === w && MS.ball, nogV = mb && w.raak ? w.cT - now - (w.voor || T.v) : -1, wilV = !mb || w.cheer || nogV < 0 && p <= 0 || nogV > 1300 || now - mb.t0 < 160 ? 0 : T === SLAG.eig ? 0 : T.sk === 'over' ? 0.92 : S.sport === 'pickleball' ? 0.3 : 0.5;
    h.vk = (h.vk || 0) + ((p > 0 ? 0 : wilV) - (h.vk || 0)) * naar(p > 0 ? 4 : 6); if (h.vk > 0.01 && p <= 0 && !live) {
      if (T.sk === 'over') rust = mengHouding(rust, T.k[0], h.vk);
      else {   /* schouders, armen en racket draaien als één geheel: zo gaat er niets door het lichaam */
        var k0 = T.k[0], dv = clamp(k0[9] - rust[9], -1, 1) * h.vk, cv = Math.cos(dv), sv = -Math.sin(dv); rust = rust.slice(); rust[9] += dv; [10, 15, 16, 18, 25, 26, 27, 28, 29, 30, 31, 32].forEach(function (i) { rust[i] += (k0[i] - rust[i]) * h.vk; });
        [0, 3, 6, 12, 19, 22].forEach(function (i) { var x = rust[i], y = rust[i + 1]; rust[i] = x * cv + y * sv; rust[i + 1] = y * cv - x * sv; });
      }
    }
  }
  var r;
  if (live) {
    /* jouw echte racket: de arm volgt je telefoon, het lichaam draait mee */
    var ly = [live.y[0] * fs * hs, live.y[1] * fs, live.y[2]], lz = [live.z[0] * fs * hs, live.z[1] * fs, live.z[2]];
    var beweeg = h.ly ? Math.hypot(ly[0] - h.ly[0], ly[1] - h.ly[1], ly[2] - h.ly[2]) / Math.max(dt, 0.004) : 0; h.ly = ly; h.vlug += (clamp(beweeg / 3, 0, 1) - h.vlug) * naar(beweeg / 3 > h.vlug ? 14 : 3);
    r = mengRij(HOUD.rust, HOUD.klaar, h.klaar); if (w.cheer) r = rust;
    var az = Math.atan2(ly[0], ly[1]), plat = Math.hypot(ly[0], ly[1]);
    if (!w.cheer) {
      /* versie 221: de hand staat voor je lichaam, waar ze bij die stand van het racket hoort; bij een zwaai gaat de arm verder open. De greep en de pols zoekt greepZoek */
      var neer = clamp(-ly[2], 0, 1); r[0] = 0.22 + (0.2 + 0.14 * h.vlug) * ly[0] + 0.06 * neer; r[1] = 0.34 + (0.06 + 0.12 * h.vlug) * ly[1] + (ly[0] < 0 ? -0.06 : -0.1) * Math.abs(ly[0]) - 0.24 * neer; r[2] = 1.05 + (0.13 + 0.42 * h.vlug) * Math.max(0, ly[2]) - 0.2 * neer;
      for (var i = 0; i < 3; i++) { r[3 + i] = ly[i]; r[6 + i] = lz[i]; }
      r[9] = clamp(-az * 0.5 * plat, -0.95, 0.95); r[10] = Math.min(0.22, rust[10]); r[17] = clamp(1 - Math.abs(az) / 1.1, 0, 1) * (1 - h.vlug) * clamp((plat - 0.25) * 3, 0, 1) * (1 - loopt); r[18] = -r[9] * 0.8; r[25] = r[9] * 0.35;   /* versie 261: wie wandelt of loopt, loopt rechtop, en zijn vrije hand laat het racket los */
      voeten(r[18], h.klaar).forEach(function (q, j) { r[26 + j] = q; });
      var op = smooth01((r[2] - 1.25) / 0.3); r[19] = 0.55 + 0.35 * op; r[20] = -0.4 + 0.4 * op - 0.4 * neer; r[21] = -0.75 + 0.5 * op;
      var zw = clamp(az / 1.2, -1, 1) * plat, zl = Math.max(0, -zw); r[12] = -0.27 + 0.05 * Math.max(0, zw) - 0.17 * zl; r[13] = 0.43 + 0.08 * Math.max(0, zw) - 0.27 * zl; r[14] = 1.1 + 0.05 * zw; r[22] = 0.75; r[23] = -0.3; r[24] = -0.6;   /* de vrije hand hangt los voor je, niet tegen je buik */
      /* versie 261: wijst je gsm recht omhoog, dan gaat heel je arm mee omhoog. Arm en racket liggen dan in één lijn, vanuit de schouder. Wijst hij omhoog en naar achter, dan zit de hand naast je hoofd zoals voor een smash.
         Komt er een lage bal naar je toe, dan gaat de arm maar half mee: dan is het een gewone uithaal */
      var ach = Math.max(0, -ly[1]), hgW = smooth01((ly[2] - 0.74 + 0.45 * ach) / 0.22) * (T.sk === 'over' ? 1 : 1 - 1.2 * h.vk); h.hg = (h.hg || 0) + (hgW - (h.hg || 0)) * naar(hgW > (h.hg || 0) ? 9 : 7);
      if (h.hg > 0.005) {
        var hx = ly[0] * 0.75 + 0.1, hy = Math.max(-0.12, ly[1]) * 0.8 + 0.12, hl0 = Math.hypot(hx, hy, ly[2]) || 1, arm = 0.63 * (1 - 0.44 * smooth01(ach / 0.6)), hgk = h.hg;
        [0.19 + hx / hl0 * arm + 0.1 * smooth01(ach / 0.6), 0.03 + hy / hl0 * arm, 1.475 + ly[2] / hl0 * arm].forEach(function (q, j) { r[j] += (q - r[j]) * hgk; });
        r[0] += 0.4 * hgk * (1 - hgk); r[15] *= 1 - 0.6 * hgk; r[17] *= 1 - hgk; r[10] += (0.03 - r[10]) * hgk;   /* onderweg gaat de hand naast het gezicht, en hij komt uit zijn knieën */ [0.9, 0.12, -0.35].forEach(function (q, j) { r[19 + j] += (q - r[19 + j]) * hgk; }); [-0.31, 0.26, 1.08].forEach(function (q, j) { r[12 + j] += (q - r[12 + j]) * hgk * 0.8; });
      }
      /* versie 218: je arm volgt je gsm, je benen en heupen doen de stap, de uitval of de sprong van de slag */
      if (echt && h.vk > 0.01) { r[9] += (clamp(T.k[0][9], -1, 1) - r[9]) * h.vk * 0.6; r[25] += (T.k[0][25] - r[25]) * h.vk * 0.6; }
      if (p > 0) {
        if (!h.van) h.van = h.r || rust; if (p <= 0.45 || !h.K || h.T !== T) h.K = raakRij(T, w, len, hs, fs); h.T = T;   /* versie 255: ook bij een speler met een gsm. Wisselde de slag halverwege, dan klopten de houdingen niet en viel dat beeld weg */
        var sl = slagRij(T, h.K, h.van, p), mm = smooth01(p / 0.2) * (1 - smooth01((p - 0.75) / 0.25)); r[9] += (clamp(sl[9], -1.45, 1.45) - r[9]) * mm * 0.85; r[11] += sl[11] * mm;
        [10, 15, 16, 18, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35].forEach(function (j) { r[j] += (sl[j] - r[j]) * mm; });
        for (var pj = 0; pj < 3; pj++) r[pj] += (sl[pj] - r[pj]) * mm * 0.75;   /* versie 221: en je hand gaat mee naar de bal */
      } else h.K = null;
      /* versie 258: bij een bal boven je hoofd (en de tennisopslag) doet je speler de hele slag zelf: racket omhoog en achter het hoofd, vrije hand naar de bal, gestrekte arm op het raakmoment.
         Een gsm weet niet hoe hoog je hand is, daarom bleef die vroeger op borsthoogte hangen */
      var bo = T.sk === 'over' && echt ? (p > 0 ? 1 - smooth01((p - 0.72) / 0.28) : smooth01(h.vk / 0.8)) : 0; h.bo = (h.bo || 0) + (bo - (h.bo || 0)) * naar(p > 0 ? 16 : 9);
      if (h.bo > 0.01 && T.sk === 'over') r = mengHouding(r, p > 0 ? sl : T.k[0], h.bo * 0.94);
      h.lp = h.lp || r.slice(0, 3); for (var lj = 0; lj < 3; lj++) r[lj] = h.lp[lj] += (r[lj] - h.lp[lj]) * naar(p > 0 ? 22 + 50 * h.bo : 12);
    }
    h.r = h.r ? mengRij(h.r, r, naar(p > 0 ? 20 : 11)) : r; for (i = 0; i < 9; i++) h.r[i] = r[i]; if (!(p > 0)) h.van = null; r = h.r;
    /* versie 261: tussen twee punten hangt het racket los in je hand als je wandelt. Zwaai je met je gsm of steek je hem omhoog, dan volgt het weer */
    var rk0 = (h.los || 0) * h.wandel * 0.9; if (rk0 > 0.01 && !w.cheer) {
      var rz = rust[6] * r[6] + rust[7] * r[7] + rust[8] * r[8]; if (!h.rz || rk0 < 0.05 || rz * h.rz < -0.35) h.rz = rz < 0 ? -1 : 1;
      var ru = rust.slice(); ru[6] *= h.rz; ru[7] *= h.rz; ru[8] *= h.rz; ru = mengHouding(r, ru, rk0); r = r.slice(); for (i = 3; i < 9; i++) r[i] = ru[i];
    }
  } else if (p > 0 && !w.cheer) { if (!h.van) h.van = h.r || rust; if (p <= 0.45 || !h.K || h.T !== T) h.K = raakRij(T, w, len, hs, fs); h.T = T; r = h.r = slagRij(T, h.K, h.van, p); }
  else { h.van = h.K = null; r = h.r = h.r ? mengHouding(h.r, rust, naar(w.cheer ? 10 : 7)) : rust; }

  /* de bal vasthouden voor de opslag */
  var hb = MS && (MS.state === 'serveWait' || MS.state === 'botServe') && MS.srvInfo && MS.srvInfo.w === w && MS.heldBall && !STUDIO ? MS.heldBall : null;
  h.bal = hb && !hb.tossT0 ? hb.sim.pts[0] : hb && S.sport === 'tennis' && now - hb.tossT0 - balRem(hb, now) < OPDRAAG * 1000 ? tossPos(hb, now + 50) : STUDIO ? null : w.bal || w.rand || null; h.rand = !!h.bal && h.bal === w.rand;   /* versie 240: rand = de hand rust op iets (de mand, je zak), met de handpalm naar beneden */

  /* zijwaarts of achteruit lopen: heupen naar waar je heen gaat, borst naar het net */
  var a = 0, rev = 1;
  if (!echt && w.vx != null && spd > 0.4) { a = Math.atan2(w.vx * fs, w.vy * fs); if (Math.abs(a) > (h.rev < 0 ? 1.35 : 1.8)) { a -= Math.sign(a) * Math.PI; rev = -1; } a = clamp(a, -1.2, 1.2); h.rev = rev; }
  if (!echt) {
    h.kijk += (a * h.loop - h.kijk) * naar(8);
    if (H3.act.walk) H3.act.walk.timeScale = rev * clamp(spd / 1.4, 0.7, 1.7);
    if (H3.act.run) H3.act.run.timeScale = rev * clamp(spd / 4.8, 0.7, 1.4);
  }
  var jj = 0; if (w.cheer) { var jt = now / 1000 * 1.25 + h.zw; jj = Math.pow(Math.max(0, Math.sin(jt * 2 * Math.PI)), 0.8) * 0.13; }
  /* versie 195: een smash net boven je bereik: een klein sprongetje */
  else if (p > 0.2 && p < 0.7 && w.sk === 'over' && w.raak && (!live || h.bo > 0.5) && !STUDIO) jj = clamp(w.raak[2] - (2.07 + (BLAD[S.sport] || 0.3)) * len, 0, 0.35) * smooth01(1 - Math.abs(p - 0.45) / 0.25);
  var wieg = Math.sin(now / 1000 * 0.8 + h.zw) * (0.012 + 0.012 * h.klaar) * (1 - lk), veer = h.klaar * (S.phase === 'play' && !STUDIO ? Math.pow(Math.sin(now / 1000 * Math.PI * 1.55 + h.zw), 2) * 0.016 : 0);
  var inzak = w.cheer ? Math.max(0, -Math.sin((now / 1000 * 1.25 + h.zw) * 2 * Math.PI)) * 0.07 : 0;
  /* versie 218: klein sprongetje net voor de tegenstander slaat (split step), en zacht landen */
  if (MS && !STUDIO && !w.cheer) {
    var st0 = splitTijd(w); if (st0) h.split = st0;
    /* versie 269: een mens komt los als de ander de bal raakt en staat 0,15 s later weer op de grond. Eerst even inzakken, dan een klein sprongetje */
    var su = h.split ? (now - h.split + 25) / 190 : -1, sk0 = (1 - smooth01((spd - 1.8) / 1.6)) * h.klaar * (p > 0.05 ? 0 : 1);
    if (su > 0 && su < 1) jj = Math.max(jj, 4 * su * (1 - su) * 0.05 * sk0); else if (su > -1 && su <= 0) inzak += Math.sin((su + 1) * Math.PI) * 0.03 * sk0; else if (su >= 1 && su < 2.1) inzak += Math.sin((su - 1) / 1.1 * Math.PI) * 0.048 * sk0;
  }
  jj = Math.max(jj, (r[33] || 0) * len);
  var tw = r[9] * hs, buig = r[10], uitval = p > 0.12 && p < 0.9 && /^[uw][fb]h$/.test(w.slag || '') ? 1 : 0, st = h.stil = Math.max(h.stil, uitval ? smooth01((p - 0.12) / 0.2) * 0.9 : 0), hp = r[25] * hs;
  H3.g.rotation.y += r[36] * hs - h.kijk;
  H3.g.position.addScaledVector(F, r[16] * len * st).addScaledVector(R, (wieg + ((1 - h.klaar) * 0.022 + r[32] * len) * hs) * st).addScaledVector(Up, jj - (r[15] * len + veer + inzak) * st);
  if (echt) {
    /* door de knieën bij het lopen in het spel, en met heel het lichaam mee in de versnelling: voorover bij het vertrekken, achterover bij het remmen */
    H3.g.position.y -= (1 - st) * (0.004 + h.klaar * (0.07 - 0.05 * h.vr) - 0.028 * h.vr * h.wandel * (1 - (h.gang || 0)) + (0.014 + 0.012 * h.wandel) * h.vr * (h.gang || 0)) * len;   /* wandelen doe je met een bijna gestrekt been */
    var hx = h.ac[0], hy = h.ac[1], hm = Math.hypot(hx, hy), hh = Math.min(0.2, hm * 0.02) * (p > 0.05 ? 0.35 : 1); h.hel = h.hel || [0, 0]; h.hel[0] += ((hm ? hx / hm * hh : 0) - h.hel[0]) * naar(9); h.hel[1] += ((hm ? hy / hm * hh : 0) - h.hel[1]) * naar(9);
    var hg = Math.hypot(h.hel[0], h.hel[1]); if (hg > 0.002) H3.g.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new V(-h.hel[1] / hg, 0, -h.hel[0] / hg), hg));
  }
  /* versie 269: voor de eerste stap gaat het gewicht naar het been dat blijft staan; de andere voet vertrekt */
  if (echt) {
    var gz1 = w.zet > now && h.vt && !h.lo; if (gz1 && h.eerst == null) { var hr = (w.doelX - w.x) * Math.cos(h.kijk) * fs - (w.doelY - w.y) * Math.sin(h.kijk) * fs, hv0 = h.vt.map(function (q) { return (q.x - w.x) * (w.doelX - w.x) + (q.y - w.y) * (w.doelY - w.y); }); h.eerst = Math.abs(draaiHoek(h.hd - h.kijk)) > 0.5 ? (draaiHoek(h.hd - h.kijk) > 0 ? 1 : 0) : Math.abs(hv0[0] - hv0[1]) > 0.02 ? (hv0[0] < hv0[1] ? 0 : 1) : hr > 0 ? 1 : 0; }
    if (!gz1 && (h.lo || !(w.zet > now - 400))) h.eerst = h.eerst != null && !h.lo && w.zet > now - 400 ? h.eerst : null;
    h.gwz = (h.gwz || 0) + ((gz1 ? (h.eerst ? -1 : 1) : 0) - (h.gwz || 0)) * naar(gz1 ? 9 : 5);
    if (Math.abs(h.gwz) > 0.01) H3.g.position.addScaledVector(R0, Math.cos(h.kijk) * h.gwz * 0.045 * len).addScaledVector(F0, -Math.sin(h.kijk) * h.gwz * 0.045 * len);
  }
  H3.g.updateMatrixWorld(true);
  /* versie 220: een rug draait hooguit 55 graden tegenover de heupen; wat er meer nodig is, doen de heupen */
  if (echt) { var rugD = tw - hp * st + h.kijk * h.c - h.vb, rugO = rugD - clamp(rugD, -0.96, 0.96); if (rugO && st > 0.3) hp += rugO / st; }
  /* versie 269: bij het wandelen draaien de heupen maar een beetje mee, bij het joggen net meer. Het filmpje deed het omgekeerde. De borst blijft zoals ze was */
  var hy = 0; if (echt) { var hyW = h.lo && h.pm ? (-0.065 * (1 - (h.gang || 0)) + 0.085 * (h.gang || 0)) * h.pm.rv * smooth01(spd / 1.2) * eigenStijl(w).heup : 0; h.hy = (h.hy || 0) + (hyW - (h.hy || 0)) * naar(8); hy = -h.hy * Math.cos(2 * Math.PI * (h.ph || 0)); }
  asDraai(B.hips, R, -buig * 0.45 * st); asDraai(B.hips, Up, hp * st + hy); if (lk) asDraai(B.hips, F, lv.kantel * hs * lk);   /* versie 226: de heup van het standbeen staat hoger */
  /* benen: voeten plat, op hun plek */
  var been = [[B.lUp, B.lLeg, B.lFoot, -1], [B.rUp, B.rLeg, B.rFoot, 1]];
  if ((echt || st > 0.01) && H3.voet && been.every(function (k) { return k[0] && k[1] && k[2]; })) {
    if (echt) h.vh = H3.voet[0].h;
    var gq = new THREE.Quaternion(), extra = 0, stap = echt ? zetStappen(w, h, dt, been.map(function (k) { var vi = k[3] * hs > 0 ? 26 : 29; return [r[vi] * hs, r[vi + 1], r[vi + 2] * hs]; }), len, p, jj) : null, sb = echt ? 1 : st;
    if (echt && h.lo) { var lf = loopFase(H3); ['walk', 'run'].forEach(function (n) { var ac = H3.act[n]; if (ac) { ac.timeScale = 0; ac.time = ((h.ph + (lf[n] || 0)) % 1 + 1) % 1 * ac.getClip().duration; } }); }
    var doel = been.map(function (k, i) {
      var vi = k[3] * hs > 0 ? 26 : 29, x = r[vi] * hs, y = r[vi + 1], hv = r[vi === 26 ? 34 : 35];
      if (echt) { var q = stap[i], ht = T3([q.x + Math.sin(q.g) * fs * q.vo, q.y + Math.cos(q.g) * fs * q.vo, 0]); ht.y = H3.voet[i].h + q.z + q.op + Math.max(hv * len, jj * 0.92); return { t: ht, gz: q.g, teen: Math.max(0, hv * len - jj * 0.92), k: q.k, zw: q.zw }; }
      var v = h['v' + i], n = [x, y]; if (!v) v = h['v' + i] = n; var vaart = Math.hypot(n[0] - v[0], n[1] - v[1]) / Math.max(dt, 0.004); h['v' + i] = n; h['l' + i] = (h['l' + i] || 0) + (Math.min(0.07, vaart * 0.045) - (h['l' + i] || 0)) * naar(18);
      var clip = wpos(k[2]), t = O.clone().addScaledVector(R, x * len).addScaledVector(F, y * len); t.y = H3.voet[i].h + h['l' + i] + Math.max(hv * len, jj * 0.92);
      return { clip: clip, t: clip.clone().lerp(t, st), gz: r[vi + 2] * hs, teen: Math.max(0, hv * len - jj * 0.92) };
    });
    /* versie 240: komt het achterste been te kort, dan gaat de hiel hoger en komt de voet los. Vroeger zakte heel het lichaam, en liep iedereen door de knieën */
    if (echt && h.lo) been.forEach(function (k, i) {
      var q = stap[i], dl = doel[i], hp = wpos(k[0]), L = (hp.distanceTo(wpos(k[1])) + wpos(k[1]).distanceTo(wpos(k[2]))) * 0.992, te = function () { var dx = hp.x - dl.t.x, dz = hp.z - dl.t.z; return hp.y - dl.t.y - Math.sqrt(Math.max(0.01, L * L - dx * dx - dz * dz)); };
      if ((q.zw ? q.zw.u > 0.6 : false) || te() <= 0) return;
      if (!q.zw && (q.fa || 0) > 0.5 * h.pm.be && h.pm.rv > 0.5) { var g = dl.gz, k0 = Math.max(0, dl.k); for (var n = 0; n < 6 && te() > 0.002 && dl.k < 1.05; n++) { var k1 = Math.min(1.05, Math.max(0, dl.k) + 0.12), r0 = voetRol(Math.max(0, dl.k), len, h.vh).slice(), r1 = voetRol(k1, len, h.vh), va = T3([Math.sin(g) * fs * (r1[0] - r0[0]), Math.cos(g) * fs * (r1[0] - r0[0]), 0]).sub(T3([0, 0, 0])); dl.t.y += r1[1] - r0[1]; dl.t.x += va.x; dl.t.z += va.z; dl.k = k1; } q.k = Math.max(q.k, k0 + (dl.k - k0) * 0.5); }
      else if (q.zw) { var v = dl.t.clone().sub(hp), l = v.length(); if (l > L) dl.t.copy(hp).addScaledVector(v, L / l); }
    });
    been.forEach(function (k, i) { var hp = wpos(k[0]), L = (hp.distanceTo(wpos(k[1])) + wpos(k[1]).distanceTo(wpos(k[2]))) * 0.994, dx = hp.x - doel[i].t.x, dz = hp.z - doel[i].t.z, mag = Math.sqrt(Math.max(0.01, L * L - dx * dx - dz * dz)); extra = Math.max(extra, hp.y - doel[i].t.y - mag); });
    if (echt) { extra = Math.min(0.24, Math.max(0, extra)); h.ex = (h.ex || 0) + (extra - (h.ex || 0)) * naar(extra > (h.ex || 0) ? 28 : 9); extra = h.ex; }   /* zacht door de knieën, geen schokken */
    if (extra > 0) { H3.g.position.y -= extra; H3.g.updateMatrixWorld(true); }
    var polen = been.map(function (k, i) { var gz = doel[i].gz, gk = echt ? h.kijk + draaiHoek(gz - h.kijk) * 0.6 + k[3] * 0.1 : gz * 0.8 + k[3] * 0.12; return F0.clone().multiplyScalar(Math.cos(gk)).addScaledVector(R0, Math.sin(gk)).normalize(); });
    if (echt) beenVrij(H3, h, been, doel, polen, dt);
    been.forEach(function (k, i) {
      var gz = doel[i].gz, wq = new THREE.Quaternion(), rq = new THREE.Quaternion(); k[2].getWorldQuaternion(wq);
      ikArm(k[0], k[1], k[2], doel[i].t, polen[i]);
      gq.setFromAxisAngle(Up, (fs > 0 ? Math.PI : 0) - gz); rq.copy(gq).multiply(H3.voet[i].q);
      var vas = R0.clone().multiplyScalar(Math.cos(gz)).addScaledVector(F0, -Math.sin(gz)), hiel = Math.min(doel[i].zw ? 2.1 : 1.25, Math.max(jj > 0 || doel[i].teen > 0.005 ? Math.max(Math.min(0.6, jj * 5), doel[i].teen * 5) : -1, doel[i].k || 0)); if (hiel < 0 && !(doel[i].k < 0)) hiel = 0;
      if (hiel) rq.premultiply(new THREE.Quaternion().setFromAxisAngle(vas, -hiel));
      wq.slerp(rq, sb); var pq = new THREE.Quaternion(); k[2].parent.getWorldQuaternion(pq); k[2].quaternion.copy(pq.invert().multiply(wq));
      var tn = k[3] < 0 ? B.lToe : B.rToe; if (tn && H3.voet[i].teen) tn.quaternion.slerp(H3.voet[i].teen, sb); k[2].updateMatrixWorld(true);
      if (echt && tn && hiel > 0.02 && !doel[i].zw && jj < 0.02) rotBoneWorld(tn, new THREE.Quaternion().setFromAxisAngle(vas, hiel * 0.85));   /* op de tenen: de tenen blijven plat */
    });
  }
  /* nooit door de grond: bij het afzetten zakte de neus van de schoen erin */
  if (H3.voet) been.forEach(function (k, i) {
    if (!k[2] || !H3.voet[i]) return; var laag = 0; H3.voet[i].pt.forEach(function (p) { laag = Math.min(laag, p[0].localToWorld(p[1].clone()).y); });
    if (laag < -0.004) { var q0 = new THREE.Quaternion(), p0 = new THREE.Quaternion(), d = wpos(k[2]); k[2].getWorldQuaternion(q0); d.y -= laag; ikArm(k[0], k[1], k[2], d, wpos(k[1]).sub(wpos(k[0]).add(wpos(k[2])).multiplyScalar(0.5)).addScaledVector(F, 0.05).normalize()); k[2].parent.getWorldQuaternion(p0); k[2].quaternion.copy(p0.invert().multiply(q0)); k[2].updateMatrixWorld(true); }
  });

  /* rug: buigen, opzij, draaien; het hoofd blijft naar voren kijken */
  var rest = buig * (1 - 0.45 * st), dr = tw - hp * st - hy + h.kijk * (echt ? h.c : 0.85) - (echt ? h.vb : 0), hfd = echt ? clamp(h.borst, -1.2, 1.2) * (1 - h.wandel) * 0.5 : h.kijk * 0.075;
  [[B.spine0, 0.42, 0.3], [B.spine1, 0.35, 0.35], [B.spine2, 0.23, 0.35]].forEach(function (q) { asDraai(q[0], R, -rest * q[1]); asDraai(q[0], F, r[11] * hs * q[1]); asDraai(q[0], Up, dr * q[2]); });
  var omkijk = STUDIO && !lk ? Math.sin(now / 1000 * 0.45 + h.zw) * 0.07 : 0;
  asDraai(B.neck, Up, -tw * 0.45 + hfd + omkijk * 0.5); asDraai(B.head, Up, -tw * 0.45 + hfd + omkijk * 0.5); asDraai(B.neck, R, buig * 0.4); asDraai(B.head, R, buig * 0.45); asDraai(B.neck, F, -r[11] * hs * 0.7);
  /* versie 229: een ontspannen rug is niet kaarsrecht: onderaan een beetje hol, bovenaan een beetje rond, met het hoofd iets naar voren */
  if (lk) { asDraai(B.spine0, R, 0.055 * lk); asDraai(B.spine2, R, -0.1 * lk); asDraai(B.neck, R, -0.05 * lk); asDraai(B.head, R, 0.095 * lk); }
  if (lk) { asDraai(B.neck, F, lv.nek * hs * lk * 0.5); asDraai(B.head, F, lv.nek * hs * lk * 0.5); if (lv.sch) { asDraai(B.lSh, F, lv.sch * fs * lk); asDraai(B.rSh, F, -lv.sch * fs * lk); } }

  var X = echt || STUDIO ? lijfKlaar(H3) : null;
  /* armen: bij het lopen zwaaien ze mee met de benen */
  var dom = hs > 0 ? [B.rArm, B.rFore, B.rHand] : [B.lArm, B.lFore, B.lHand], off = hs > 0 ? [B.lArm, B.lFore, B.lHand] : [B.rArm, B.rFore, B.rHand];
  /* versie 261: ook wie met een gsm speelt, slingert met zijn armen als hij loopt (vroeger stonden ze stil). De arm met het racket half in het spel, helemaal tussen twee punten */
  h.los = (h.los || 0) + ((p > 0 ? 0 : live ? loopt * (0.45 + 0.55 * h.wandel) * (1 - (h.hg || 0)) * (1 - smooth01((h.vlug - 0.45) / 0.4)) : loopt) - (h.los || 0)) * naar(p > 0 ? 14 : 7); h.losV = (h.losV || 0) + ((p > 0 ? 0 : loopt) - (h.losV || 0)) * naar(p > 0 ? 14 : 7);   /* versie 220: van lopen naar slaan en terug zonder sprong in de arm */
  var los = echt ? h.los * (1 - smooth01(p > 0 && p < 0.7 ? p / 0.35 : 0)) : p > 0 || live ? 0 : loopt, losV = echt ? h.losV * (1 - smooth01(p > 0 && p < 0.7 ? p / 0.35 : 0)) : los, doelW = plek(r, 0), Yr = kant(r[3], r[4], r[5]), Zr = kant(r[6], r[7], r[8]); Zr.addScaledVector(Yr, -Zr.dot(Yr)); if (Zr.lengthSq() < 1e-4) Zr.copy(F); Zr.normalize();
  if (los && dom[2]) {
    if (echt) { doelW.lerp(armSlinger(h, hs, true, wpos(dom[0]), wpos(dom[0]).distanceTo(wpos(dom[1])), wpos(dom[1]).distanceTo(wpos(dom[2])), F, R.clone().multiplyScalar(hs), eigenStijl(w)), los); var ry = h.armT[hs] * 0.55 * los * (1 - h.gang * 0.5), cy = Math.cos(ry), sy = Math.sin(ry), yf = Yr.dot(F), yu = Yr.y; Yr.addScaledVector(F, yf * cy - yu * sy - yf).addScaledVector(Up, yf * sy + yu * cy - yu).normalize(); }
    else doelW.lerp(wpos(dom[2]).addScaledVector(F, 0.03).addScaledVector(R, 0.03 * hs), los * 0.8);
  }
  /* versie 227: waar de armen niet door mogen: het lichaam, de benen (versie 229: met de wijdere broek of rok) en de arm met het racket */
  var been2 = X ? [[B.lUp, B.lLeg, 'UpLeg'], [B.lLeg, B.lFoot, 'Leg'], [B.rUp, B.rLeg, 'UpLeg'], [B.rLeg, B.rFoot, 'Leg']].map(function (q) { return [wpos(q[0]), wpos(q[1]), q[2] === 'UpLeg' ? X.v.Broek.map(function (d) { return d * X.sc + 0.004; }) : X.v[q[2]] * X.sc + 0.012]; }) : [];
  if (X && dom[2]) { var rv = racketVrij(X, doelW, Yr, BLAD[S.sport] || 0.3, p > 0 ? 1 - smooth01(1 - Math.abs(p - 0.45) / 0.2) : 1, lk > 0.5 ? been2 : null); if (lk > 0.5) { rv = rv.clone().sub(doelW); h.rp = h.rp ? h.rp.lerp(rv, naar(11)) : rv; doelW = doelW.clone().add(h.rp); } else { h.rp = null; doelW = rv; } }
  var hl = (S.sport === 'tennis' ? 0.19 : S.sport === 'pickleball' ? 0.13 : 0.122) * 1.15, Fg = H3.fing && H3.fing[hs > 0 ? 'R' : 'L'], Fo = H3.fing && H3.fing[hs > 0 ? 'L' : 'R'], grip = null, fr = null, poleD = kant(r[19], r[20], r[21]); if (echt && los > 0.01) poleD.lerp(kant(0.22, -0.95, -0.25), los).normalize();
  if (H3.fingRest) H3.fingRest.forEach(function (q) { q[0].quaternion.copy(q[1]); });          // vingers eerst in rust, dan opnieuw sluiten
  var vrij0 = off[2] ? wpos(off[2]) : null, gw = H3.gw || {}, kD = hs > 0 ? 'r' : 'l', kO = hs > 0 ? 'l' : 'r', stD = h.gD || (h.gD = { o: -schouderLaag(H3), v: 0, t: null }), stO = h.gO || (h.gO = { o: -schouderLaag(H3), v: 0, t: null }), Lv = live ? 1 - (h.bo || 0) : 0, kort = p > 0 && Lv < 0.5 ? clamp(500 / (w.voor || 500), 1, 3) : lk ? 0.3 : 1;   /* een snelle volley: alles gaat vlugger */
  if (h.gh !== hs) { h.gh = hs; stD.t = stO.t = stD.e = stO.e = stD.f = stD.q = stO.q = stD.x = stD.u = stD.van = null; }
  sleutelbeen(H3, kD, doelW, poleD, stD, naar(p > 0 || live ? 22 : 10));
  var uit = kant(0.12, 0.98, 0.15); ikArm(dom[0], dom[1], dom[2], nietDicht(dom, doelW, uit), poleD);
  if (Fg && gw[kD + 'N'] && (fr = handFrame(Fg))) {
    /* versie 221: greep, pols, onderarm en elleboog worden samen gezocht (greepZoek) */
    var bl = BLAD[S.sport] || 0.3, rk = Math.max(Lv, p > 0 ? smooth01(1 - Math.abs(p - 0.45) / 0.22) : 0), doelP = doelW.clone(); poleD = vloeiPool(dom, doelW, poleD, stD, dt, kort);
    /* rond het raakmoment zit het blad op de bal; daarna is de bal weg en zwaait de arm gewoon uit */
    var bij = w.raak && !STUDIO && p > 0.25 && p < 0.65 && Math.hypot(w.raak[0] - w.x, w.raak[1] - w.y) < 1.9 ? smooth01(1 - Math.abs(p - 0.45) / 0.2) : 0;
    if (bij > 0.01) { if (!(p > 0.47 && h.mis && h.misT === w.cT)) { var rc = Lv < 0.5 && h.K && h.K[slagVanW(w).c]; h.mis = T3(w.raak).addScaledVector(rc ? kant(rc[3], rc[4], rc[5]).normalize() : Yr, -bl).sub(rc ? plek(rc, 0) : doelW).clampLength(0, live ? 0.45 : 0.6); h.misT = w.cT; } doelP.addScaledVector(h.mis, bij); }
    var wil = greepVoor(w, Lv > 0.5 ? 0 : p), ga = { S: wpos(dom[0]), L1: wpos(dom[0]).distanceTo(wpos(dom[1])), L2: wpos(dom[1]).distanceTo(wpos(dom[2])), P: doelP, Y: Yr, Z: Zr, pool: poleD, len: fr.len * 0.6, pn: palmDik(fr.len), chir: fr.chir, k: hl / 2 - 0.045, hs: hs, N: gw[kD + 'N'],
      rust: beurtRust(H3) && !live && p <= 0, R: R, F: F, O: H3.g.position.clone(), len2: len, X: X, blad: bl, piv: bij * Lv + rk * (1 - Lv), g0: wil, g180: 1, vol: 1, vlug: STUDIO && p <= 0 ? 6 : live ? 45 : p > 0.12 ? 55 : 25, n: p > 0.12 ? 5 : 3, hoog: p > 0 && w.sk === "over" ? 0.3 : live ? 0.3 * (h.hg || 0) : 0, sch: p > 0 && w.sk === "over" ? 0.95 : 1.12 - (live ? 0.27 * (h.hg || 0) : 0),
      wG: 1 - 0.7 * Lv, wR: (14 - 11 * (h.hg || 0)) * Lv + (0.3 + 0.7 * rk) * (1 - Lv), wS: (14 - 11 * (h.hg || 0)) * Lv + (0.4 + 1.6 * rk) * (1 - Lv), wT: (0.3 + 1.3 * bij + 1.7 * (h.hg || 0)) * Lv + (0.5 + 2.5 * rk) * (1 - Lv), wE: 0.4 };   /* versie 261: met de arm omhoog telt de gestrekte arm zwaarder dan de precieze stand van de gsm */
    var uitk = greepZoek(stD, ga, Math.max(dt, 0.004)); Yr = uitk.Y; Zr = uitk.Z; h.gk = uitk;
    ikArm(dom[0], dom[1], dom[2], uitk.W, uitk.pool); fr = zetHand(Fg, uitk.f, uitk.n) || handFrame(Fg);
    h.knijp = (h.knijp == null ? 1 : h.knijp) + ((live || p > 0.1 && p < 0.75 ? 1.02 : 0.93 + 0.012 * Math.sin(now / 1000 * 1.3 + h.zw)) - (h.knijp == null ? 1 : h.knijp)) * naar(12);
    grip = gripPoint(fr, Yr, hl); handBeurt(H3, Fg, 'd1', dt, function (t) { grijp(Fg, fr, STUDIO ? 1 : h.knijp, inGreep(H3, grip, Yr, Zr), t); });
    if (gw[kD + 'Hand']) onderarmDraai(dom[1], dom[2], gw[kD + "Hand"], stD, dt);
  } else if (Fg) {
    // twee keer: hand om het handvat draaien, dan de arm zo bijsturen dat het handvat op de plek van de slag zit
    var fa = function () { return dom[1] && dom[2] ? wpos(dom[2]).sub(wpos(dom[1])).normalize() : null; };   // richting van de onderarm
    stD.dt = Math.max(dt, 0.004); fr = orientHand(Fg, Yr, fa(), stD);
    if (fr && gw[kD + "Hand"]) poleD = elleboogBij(dom, gw[kD + "Hand"], poleD, stD, 80);
    var dg = nietDicht(dom, fr ? doelW.clone().sub(gripPoint(fr, fr.Y, hl).sub(fr.W)) : doelW, uit); poleD = vloeiPool(dom, dg, poleD, stD, dt, kort);
    if (fr) { grip = gripPoint(fr, fr.Y, hl); ikArm(dom[0], dom[1], dom[2], nietDicht(dom, doelW.clone().sub(grip.clone().sub(fr.W)), uit), poleD); fr = orientHand(Fg, Yr, fa(), stD); }
    /* versie 195: de pols kan niet elke stand aan. Rond het raakmoment schuift de arm daarom bij tot het blad echt op de bal zit */
    var bij = fr && w.raak && !live && !STUDIO && p > 0.25 && p < 0.65 && Math.hypot(w.raak[0] - w.x, w.raak[1] - w.y) < 1.9 ? smooth01(1 - Math.abs(p - 0.45) / 0.2) : 0;
    if (bij > 0.01) {
      var rkP = T3(w.raak), hoe = doelW.clone().sub(gripPoint(fr, fr.Y, hl).sub(fr.W)), mis = new V();
      var na = p > 0.47 && h.mis && h.misT === w.cT; if (na) mis.copy(h.mis);   /* na de slag is de bal weg: dan zwaait de arm gewoon uit */
      for (var bi = 0; bi < (na ? 1 : 6) && fr; bi++) { if (!na) { var nm = rkP.clone().sub(gripPoint(fr, fr.s, hl).addScaledVector(fr.s, BLAD[S.sport] || 0.3)); if (bi && nm.length() < 0.012) break; mis.add(nm).clampLength(0, 0.45); } var dn = nietDicht(dom, hoe.clone().addScaledVector(mis, bij), uit); ikArm(dom[0], dom[1], dom[2], dn, poolMee(dom, dg, dn, poleD)); fr = orientHand(Fg, Yr, fa(), stD); }
      if (!na) { h.mis = mis.clone(); h.misT = w.cT; }
    }
    if (fr && !live) { handTempo(dom[2], stD, dt, p > 0.3 && p < 0.55 ? 4200 : p > 0 && p < 0.2 ? 1500 * kort : 2000 * kort); fr = handFrame(Fg); } else stD.q = null;
    if (fr) stD.f = fr.f.clone();
    if (fr) {
      // het racket ligt in de hand zoals die werkelijk staat (na de begrenzing van de pols)
      Yr = fr.s.clone(); Zr.addScaledVector(Yr, -Zr.dot(Yr)); if (Zr.lengthSq() < 1e-4) Zr = fr.n.clone(); Zr.normalize();
      /* versie 220: los vast tussen twee ballen, stevig bij de slag */
      h.knijp = (h.knijp == null ? 1 : h.knijp) + ((live || p > 0.1 && p < 0.75 ? 1.02 : 0.93 + 0.012 * Math.sin(now / 1000 * 1.3 + h.zw)) - (h.knijp == null ? 1 : h.knijp)) * naar(12);
      grip = gripPoint(fr, Yr, hl); handBeurt(H3, Fg, 'd2', dt, function (t) { grijp(Fg, fr, STUDIO ? 1 : h.knijp, inGreep(H3, grip, Yr, Zr), t); });
    }
    if (gw[kD + 'Hand']) onderarmDraai(dom[1], dom[2], gw[kD + "Hand"], stD, dt);
  }
  var hand = grip || (dom[2] ? wpos(dom[2]).addScaledVector(Yr, 0.04) : doelW);
  var armD = X && dom[2] ? [[wpos(dom[0]).lerp(wpos(dom[1]), 0.3), wpos(dom[1]), X.v.Arm * X.sc - 0.008], [wpos(dom[1]), wpos(dom[2]), X.v.ForeArm * X.sc - 0.008]] : [];
  /* de vrije hand: aan de hals van het racket, de bal vast, of los in balans */
  var vd = plek(r, 12), poleO = kant(-r[22], r[23], r[24]), krom = w.cheer && h.jui ? 0.95 : 0.3, steun = r[17];
  if (h.bal) { vd = T3(h.bal).addScaledVector(Up, h.rand ? 0.045 : -0.055).addScaledVector(F, -0.075); steun = 0; }
  else if (losV && vrij0) { if (echt && off[0]) { vd.lerp(armSlinger(h, -hs, false, wpos(off[0]), wpos(off[0]).distanceTo(wpos(off[1])), wpos(off[1]).distanceTo(wpos(off[2])), F, R.clone().multiplyScalar(-hs), eigenStijl(w)), losV); poleO.lerp(kant(-0.22, -0.95, -0.25), losV).normalize(); } else vd.lerp(vrij0, losV); }
  var twee = !!(T.twee && p > 0 && !live), maat = X ? racketMaat(H3) : null, tweeH = twee && !!maat, vuist = maat && fr && !tweeH ? { m: hand.clone().addScaledVector(Yr, 0.045 - hl / 2), u: Yr, h: fr.len * 0.26, r: fr.len * 0.36 } : null;
  if (lk > 0.5) steun = smooth01((steun - 0.55) / 0.3);   /* versie 236: eerst komt het racket naar voor, dan pas komt de andere hand erbij */
  if (!(steun > 0.02) || tweeH) h.sO = null;
  if (steun > 0.02 && Fo && off[0]) {
    var f, n, fo = handFrame(Fo), t2, bereik = (wpos(off[0]).distanceTo(wpos(off[1])) + wpos(off[1]).distanceTo(wpos(off[2])));
    if (maat && !tweeH && fo && gw[kO + 'N']) {
      var hU = new THREE.Vector3().crossVectors(Yr, Zr), sZ = steunZoek(h.sO || (h.sO = {}), { rust: beurtRust(H3) && p <= 0, S: wpos(off[0]), L1: wpos(off[0]).distanceTo(wpos(off[1])), L2: wpos(off[1]).distanceTo(wpos(off[2])), Y: Yr, Z: Zr, Xr: hU, U: hU, G: hand, h0: hl / 2 + 0.05 + Math.max(0, fo.len - 0.097) * 0.7, M: maat, pool: poleO, len: fo.len, chir: fo.chir, hs: -hs, N: gw[kO + 'N'], X: X, V: vuist, F: F, wE: STUDIO ? 1.7 : 0.8, wO: STUDIO ? 4 : 2.5, wil: kant(0.25, 0.75, 0.6).normalize() }, Math.max(dt, 0.004), STUDIO ? 7 : 22);
      f = sZ.f; n = sZ.n; t2 = sZ.W; h.sk = sZ; poleO = poleO.clone().normalize().lerp(sZ.pool, steun); if (poleO.lengthSq() < 0.01) poleO = sZ.pool; steun *= 1 - smooth01((sZ.kost - 7) / 6);
    } else if (maat) {
      /* versie 229: de vrije hand houdt de hals van het racket vast. Ze wijst zoals de onderarm (E = de elleboog van het vorige beeld), zo blijft de pols recht: staat het racket rechtop, dan ligt de hals in de
         handpalm, ligt het racket laag voor hem, dan rust de hand tegen de achterkant. ti en ks: de rand loopt schuin weg naar het blad, de hand ligt er evenwijdig aan */
      var hoogte = tweeH ? 0.045 - hl / 2 + (fo ? fo.len : 0.1) * 0.88 : hl / 2 + 0.05 + (fo ? Math.max(0, fo.len - 0.097) * 0.7 : 0), ih = Math.round(hoogte * 100), hals = hand.clone().addScaledVector(Yr, hoogte), rb = maat.b[ih] || 0.05, rd = maat.d[ih] || 0.019, Xr = new THREE.Vector3().crossVectors(Yr, Zr), E = wpos(off[0]).add(kant(-0.45, -0.15, -1).multiplyScalar(bereik * 0.48));
      if (h.elO) E = h.elO.clone().add(O); f = hals.clone().sub(E).normalize(); f.addScaledVector(Yr, -f.dot(Yr) * 0.55).normalize(); n = new THREE.Vector3().crossVectors(Yr, f).normalize(); if (n.dot(Up) * 0.7 + n.dot(F) + n.dot(R) * hs * 0.3 < 0) n.negate();
      var plat = tweeH ? 0 : smooth01(((maat.vb[ih] || rb) - 0.022) / 0.016);
      if (plat > 0) {   /* versie 230: is de hals daar al breed (padel, pickleball), dan ligt de hand plat tegen het blad met de vingers erlangs, of ze houdt de rand vast als de onderarm te recht op het blad staat (h.nk). De handpalm komt altijd van de kant van de elleboog (h.nz) */
        var fz = hals.clone().sub(E).normalize(), az = Math.abs(fz.dot(Zr)); if (h.nk == null || az > (h.nk ? 0.55 : 0.75) === !h.nk) h.nk = az > 0.65 ? 1 : 0; var as = h.nk ? Xr : Zr, kz = as.dot(fz) + as.dot(R) * hs * 0.4, ks0 = 'nz' + h.nk; if (!h[ks0] || kz * h[ks0] < -0.2) h[ks0] = kz < 0 ? -1 : 1;
        n.multiplyScalar(1 - plat).addScaledVector(as, plat * h[ks0]).normalize(); if (h.nn) n.copy(h.nn.lerp(n, naar(12)).normalize()); h.nn = n.clone(); f.copy(fz).addScaledVector(Yr, -fz.dot(Yr) * 0.55); f.addScaledVector(n, -f.dot(n)); if (f.lengthSq() < 0.02) f.copy(Yr).addScaledVector(n, -Yr.dot(n)); f.normalize();
      }
      var nx = n.dot(Xr), ks = clamp(((maat.b[ih + 3] || rb) - (maat.b[ih - 3] || rb)) / 0.06, 0, 0.9) * Math.abs(nx), ti = Yr.clone().addScaledVector(Xr, -Math.sign(nx) * ks).normalize(), n2 = new THREE.Vector3().crossVectors(ti, f).normalize(); if (n2.dot(n) < 0) n2.negate(); n = n2;
      if (tweeH) {   /* versie 230: twee handen op het handvat. De handpalm duwt tegen de achterkant van het blad, dus tegenover de andere hand; ze draait hooguit 50 graden mee met de onderarm */
        n = Zr.clone().multiplyScalar(fr && fr.n.dot(Zr) < 0 ? 1 : -1); var f0 = new THREE.Vector3().crossVectors(Yr, n).multiplyScalar((fo ? fo.chir : 1)), fe = hand.clone().addScaledVector(Yr, hoogte).sub(E); fe.addScaledVector(Yr, -fe.dot(Yr)).normalize();
        var hk = clamp(Math.atan2(new THREE.Vector3().crossVectors(f0, fe).dot(Yr), f0.dot(fe)), -0.87, 0.87); h.hk2 = h.hk2 == null ? hk : h.hk2 + (hk - h.hk2) * naar(20); f = f0.applyAxisAngle(Yr, h.hk2); n.applyAxisAngle(Yr, h.hk2);
      } else h.hk2 = null;
      if (!tweeH && fo) { var su = 0.024 * Math.max(0, -new THREE.Vector3().crossVectors(n, f).dot(Yr) * fo.chir); hals.addScaledVector(Yr, su); ih += Math.round(su * 100); }   /* wijst de duim naar de andere hand, dan houdt ze iets hoger vast */
      var ver = 0, nX = Math.abs(n.dot(Xr)), nZ = Math.abs(n.dot(Zr)), nY = n.dot(Yr), hb = (fo ? fo.len : 0.1) * 100; for (var iv = -Math.round(hb * 0.7); iv <= hb * 0.5; iv++) { var bv = maat.b[ih + iv], dv = maat.d[ih + iv]; if (bv != null) ver = Math.max(ver, (bv < 0.024 ? Math.hypot(bv * nX, dv * nZ) : bv * nX + dv * nZ) - nY * iv * 0.01); } ver += 0.01 * plat;   /* versie 230: naast een breed blad iets losser, dan krult de pink er niet in */
      t2 = hals.addScaledVector(n, -(ver + (fo ? fo.len : 0.1) * (tweeH ? 0.225 : 0.175))).addScaledVector(f, -(fo ? fo.len : 0.09) * (tweeH ? 0.62 : 1));
    } else {
      f = kant(0.72, 0.3, 0.12); f.addScaledVector(Yr, -f.dot(Yr)).normalize(); n = kant(0.35, 0.25, 0.9); n.addScaledVector(f, -n.dot(f)).normalize();
      t2 = hand.clone().addScaledVector(Yr, twee ? hl * 0.62 : hl / 2 + 0.05).addScaledVector(f, -(fo ? fo.len : 0.09) * 0.75).addScaledVector(n, -0.03);
    }
    steun *= clamp((bereik * 1.04 - wpos(off[0]).distanceTo(t2)) / 0.05, 0, 1); if (lk > 0.5) steun = h.sg = h.sg == null ? steun : h.sg + (steun - h.sg) * naar(7);
    if (h.sO && lk > 0.5) {   /* versie 236: ze komt van de kant van de handpalm, zoals je echt iets vastneemt: eerst boven (of onder) het racket, dan erheen, dan erop */
      var na = vd.clone().sub(t2), nd = na.dot(n); na.addScaledVector(n, -nd); vd.copy(t2).addScaledVector(na, 1 - smooth01((steun - 0.25) / 0.6)).addScaledVector(n, mix2(nd, Math.min(nd, -0.11), smooth01(steun / 0.45)) * (1 - smooth01((steun - 0.55) / 0.43)));
    } else vd.lerp(t2, steun);
  } else steun = 0;
  if (echt && !w.cheer) { var vl = vd.clone().sub(O), vm = ((p > 0 ? 9 : 5.5) + (tweeH ? 30 : 8) * steun) * dt; if (h.vl && X && dom[0]) vl = omLijf(X, h.vl.clone().add(O), vd, wpos(off[0]).sub(wpos(dom[0]))).sub(O); if (h.vl) { var vw = 26 + (tweeH ? 200 : 70) * steun, ve = Math.exp(-vw * dt), vq = h.vl.clone().sub(vl), vt = (h.vs || (h.vs = new THREE.Vector3())).clone().addScaledVector(vq, vw).multiplyScalar(dt); h.vs.addScaledVector(vt, -vw).multiplyScalar(ve); vl.add(vq.add(vt).multiplyScalar(ve)); /* versie 230: ze vertrekt en stopt vloeiend */ if (vl.distanceTo(h.vl) > vm) vl = h.vl.clone().add(vl.sub(h.vl).setLength(vm)); } else h.vs = null; h.vl = vl.clone(); vd = vl.add(O); } else h.vl = h.vs = null;
  if (lk > 0.5) { var vz = vd.clone().sub(O); if (h.vz) vz = h.vz.clone().lerp(vz, naar(9)); h.vz = vz.clone(); vd = vz.add(O); } else h.vz = null;   /* stilstaan: de vrije hand beweegt vloeiend */   /* de vrije hand schiet niet van de ene plek naar de andere */
  sleutelbeen(H3, kO, vd, poleO, stO, naar(p > 0 || live ? 22 : 10));
  vd = nietDicht(off, vd, kant(-0.12, 0.98, 0.15)); ikArm(off[0], off[1], off[2], vd, poleO);
  if (Fo) {
    var fv = null, voor = new THREE.Quaternion();
    if (lk) { var ol = Fo.hand.quaternion.clone(), vl2; zetHand(Fo, kant(0.1, 0.2, -0.97), kant(0.86, -0.5, 0)); vl2 = Fo.hand.quaternion.clone(); Fo.hand.quaternion.copy(ol).slerp(vl2, lk); Fo.hand.updateMatrixWorld(true); }   /* versie 229: hangt de arm los, dan wijst de handpalm naar het bovenbeen en iets naar achter */
    if (lk && lv.heup > 0.02) { var oh = Fo.hand.quaternion.clone(), vh; zetHand(Fo, kant(0.24, 0.84, -0.48), kant(0.95, -0.22, 0.1)); vh = Fo.hand.quaternion.clone(); Fo.hand.quaternion.copy(oh).slerp(vh, lv.heup * lk); Fo.hand.updateMatrixWorld(true); }   /* de hand in de zij */
    if (steun > 0.02 || h.bal) { var oud = Fo.hand.quaternion.clone(); fv = h.rand ? zetHand(Fo, kant(-0.15, 0.95, -0.3), kant(0.1, -0.3, -0.95)) : h.bal ? zetHand(Fo, kant(0.2, 0.97, 0.05), Up) : zetHand(Fo, f, n); voor.copy(Fo.hand.quaternion); Fo.hand.quaternion.copy(oud).slerp(voor, h.bal ? 1 : steun); Fo.hand.updateMatrixWorld(true); krom = h.bal ? 0.35 : 0.3 + 0.3 * steun; }
    if (gw[kO + 'Hand']) {
      /* versie 220: ook hier gaat de elleboog mee als de onderarm niet verder kan; de hand zelf blijft staan */
      var pO = elleboogBij(off, gw[kO + 'Hand'], poleO, stO, 80); if (h.sO) pO.lerp(poleO, steun);   /* versie 236: draagt ze het racket, dan is de elleboog al mee gezocht (steunZoek) */ pO = vloeiPool(off, vd, pO, stO, dt, kort); if (X) { var vv = handVrij(X, Fo, vd, been2, lk ? 1 - 0.45 * lv.heup * lk : 1), va = 1 - smooth01((steun - 0.85) / 0.15); if (lk > 0.5) { vv.sub(vd).multiplyScalar(va); h.vp = h.vp ? h.vp.lerp(vv, naar(11)) : vv; vd.add(h.vp); } else { h.vp = null; vd.lerp(vv, va); } if (h.vl) h.vl = vd.clone().sub(O); pO = armVrij(X, off, vd, pO, stO, dt, armD); } { var hq = new THREE.Quaternion(), pq2 = new THREE.Quaternion(); off[2].getWorldQuaternion(hq); ikArm(off[0], off[1], off[2], vd, pO); off[2].parent.getWorldQuaternion(pq2); off[2].quaternion.copy(pq2.invert().multiply(hq)); off[2].updateMatrixWorld(true); }
      polsGezond(Fo, off[1], lk > 0.5 ? [45, 42, 17, 28] : [52, 52, 20, 30]); handTempo(off[2], stO, dt, 1300 * kort);
      if (maat && !h.bal && !w.cheer) { var fn = handFrame(Fo), hu = fn && handNaast(maat, hand, Yr, Zr, fn, vuist); if (hu) { if (h.hu) { var hv = h.hu.clone().lerp(hu, naar(14)), vast = h.hu.length() > 0.015 && hu.length() < h.hu.length() * (h.huT > 0.2 ? 0.9 : 0.5); h.huT = vast ? (h.huT || 0) + dt : 0; /* versie 236: is haar plek vrij maar blijft ze aan de verkeerde kant hangen, dan mag ze erheen */ if (h.huT > 0.2) hu = hv; else { fn.W.add(hv); hu = handNaast(maat, hand, Yr, Zr, fn, vuist).add(hv); fn.W.sub(hv); } } hu.clampLength(0, 0.14); h.hu = hu.clone(); } if (hu && hu.lengthSq() > 1e-6) { var hq3 = new THREE.Quaternion(), pq3 = new THREE.Quaternion(); off[2].getWorldQuaternion(hq3); ikArm(off[0], off[1], off[2], fn.W.add(hu), pO); off[2].parent.getWorldQuaternion(pq3); off[2].quaternion.copy(pq3.invert().multiply(hq3)); off[2].updateMatrixWorld(true); } }   /* versie 230: nooit door het racket */
      { var ee = wpos(off[1]).sub(O); h.elO = h.elO ? h.elO.lerp(ee, naar(8)) : ee; } onderarmDraai(off[1], off[2], gw[kO + "Hand"], stO, dt);
    }
    /* de vrije hand gaat open bij een slag, en is een losse vuist bij het lopen; nooit met een schok */
    if (echt && !w.cheer && !h.bal) krom += ((p > 0 ? 0.2 : 0.3 + 0.28 * loopt + 0.03 * Math.sin(now / 1000 * 0.9 + h.zw)) - krom) * (1 - steun);
    h.krom = h.krom == null ? krom : h.krom + (krom - h.krom) * naar(12); krom = h.krom;
    try {
      var vst = vingerStand(krom), lh = lk ? lv.heup * lk : 0; if (lh > 0.01) vst = mengRij(vst, VINGER.zij, lh); if (steun > 0.01 && !h.bal) vst = mengRij(vst, VINGER.steun, steun);
      if (tweeH && steun > 0.8) handBeurt(H3, Fo, 'g', dt, function (t) { grijp(Fo, handFrame(Fo), 1, inGreep(H3, hand, Yr, Zr), t); });
      else if (twee && steun > 0.4 && !maat) curlFingers(Fo, handFrame(Fo), krom);
      else handBeurt(H3, Fo, h.bal ? 'b' : 'v', dt, function (dt) { zetVingers(Fo, handFrame(Fo), vst, now / 1000 + h.zw, X && !h.bal ? function (q, dk) { return Math.max(lijfDiep(X, q.x, q.y, q.z, dk), staafDiep(X, been2, q.x, q.y, q.z, dk), maat ? racketDiep(maat, hand, Yr, Zr, q, dk) : 0, vuist ? vuistDiep(vuist, q, dk) : 0); } : null, dt); });
    } catch (e) {}
  }
  return { hand: hand, Yr: Yr, Zr: Zr, fs: fs };
}
function updateRigged(H3, w, now, live, dt) {
  var spd = w.spd || 0, B = H3.B, av = w.av || botAvatar(w); w.av = av;
  tintRig(H3, av, S.sport);
  H3.g.position.copy(T3([w.x, w.y, 0])); H3.g.rotation.set(0, w.team === 0 ? Math.PI : 0, 0);
  // staan, wandelen of lopen, vloeiend gemengd volgens de snelheid
  var lv = STUDIO || !H3.hz ? 1 : H3.hz.vr || 0, tr = clamp((spd - 1.6) / 1.8, 0, 1) * lv, tw2 = clamp(spd / 1.6, 0, 1) * lv * (1 - tr), ti = Math.max(0, 1 - tr - tw2), k = 1 - Math.exp(-dt * 8);
  H3.wi += (ti - H3.wi) * k; H3.ww += (tw2 - H3.ww) * k; H3.wr += (tr - H3.wr) * k;
  if (H3.act.idle) H3.act.idle.setEffectiveWeight(H3.wi);
  if (H3.act.walk) H3.act.walk.setEffectiveWeight(H3.ww);
  if (H3.act.run) H3.act.run.setEffectiveWeight(H3.wr);
  var fn = w.first || (w.p && w.p.first) || String(w.name || '').trim().split(/\s+/)[0] || '';
  H3.shirtName = w.name === 'Trainer' ? 'COACH' : fn;
  SwingKleding.wacht = B.hips;   /* het rokje rekent pas als de houding klaar is */
  restPose(H3); applyBody(H3, bodyOf(av)); if (!H3.voet) { voetRust(H3); gewrichtRust(H3); }
  H3.mixer.update(dt); applyBody(H3, bodyOf(av));
  organic(H3, w, now, dt, spd);
  var q = neemHouding(H3, w, now, dt, live, spd);
  // racket in de hand
  var rDes = racketDesign(av, S.sport), rKey = S.sport + JSON.stringify(rDes);
  if (H3.racketSport !== rKey) { var par = H3.racket && H3.racket.parent; if (par) par.remove(H3.racket); H3.racket = makeRacket3D(S.sport, rDes); (par || G3.scene).add(H3.racket); H3.racketSport = rKey; }   // jouw racketontwerp   // het oude racket weg, waar het ook hing
  setBasis(H3.racket, q.hand, new THREE.Vector3().crossVectors(q.Yr, q.Zr), q.Yr, q.Zr, 1.15, 1.15, 1.15);
  H3.racket.visible = true;
  H3.g.visible = true;
  if (!STUDIO) netRaak(w, H3, q.hand, q.Yr, dt);
  lookAtBall(H3, w, now, dt);
  placeClothing(H3, q.fs);
  var hd = B.head ? wpos(B.head) : T3([w.x, w.y, 1.7]);
  H3.head2d = proj(hd.x, -hd.z, hd.y + 0.36);
  SwingKleding.leef(H3, dt, beurtRust(H3));
}

/* ---------- VERSIE 135: velden en stadions ----------
   Het hele stadion is één 3D-decor (G3.stad). Tijdens de vlucht zie je het rondom; tijdens het spelen nemen we er één scherpe
   foto van met de spelcamera (bakDecor) en gebruiken die als achtergrond. Zo mag het decor rijk zijn zonder dat het spel trager wordt.
   Per locatie (sport-*.js): licht (dag, goud, avond, hal), lucht (3 kleuren van boven naar de horizon), wolken (0-1), decor (lijst),
   uitzicht (lage tribune achteraan), ring (tweede ring), bord (kleuren van de borden), neon (ledlijnen), naam (stad op de vloer). */
function sfeer(E) { return E ? E.licht : 'hal'; }
function isDonker(E) { var s = sfeer(E); return s === 'avond' || s === 'hal'; }
function heeft(E, d) { return (E.decor || []).indexOf(d) >= 0; }
function maakRuis(seed) {
  var r = mulberry(seed), T = new Float32Array(65536); for (var i = 0; i < 65536; i++) T[i] = r();
  return function (x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, a = (yi & 255) << 8, b = ((yi + 1) & 255) << 8, c = xi & 255, d = (xi + 1) & 255;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    return (T[a | c] * (1 - fx) + T[a | d] * fx) * (1 - fy) + (T[b | c] * (1 - fx) + T[b | d] * fx) * fy;
  };
}
function fbm(n, x, y, o) { var s = 0, a = 0.5, t = 0; for (var i = 0; i < o; i++) { s += a * n(x, y); t += a; x = x * 2.03 + 17.3; y = y * 2.03 + 9.1; a *= 0.5; } return s / t; }
function trap(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
/* een doekje vol ruis: fn(waarde, u, v) geeft de dekking (0-1) in de gekozen kleur */
function ruisDoek(w, h, seed, sx, sy, kleur, fn) {
  var cv2 = document.createElement('canvas'); cv2.width = w; cv2.height = h;
  var c = cv2.getContext('2d'), im = c.createImageData(w, h), d = im.data, n = maakRuis(seed), k = hexRgb(kleur), i = 0;
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { d[i++] = k[0]; d[i++] = k[1]; d[i++] = k[2]; d[i++] = 255 * clamp(fn(fbm(n, x / w * sx, y / h * sy, 4), x / w, y / h), 0, 1); }
  c.putImageData(im, 0, 0); return cv2;
}
function tegel(maat, fn) { var t = document.createElement('canvas'); t.width = t.height = maat; fn(t.getContext('2d'), maat); return t; }

/* Het veld van bovenaf: ondergrond, slijtage, lijnen, schaduwranden en de naam van de stad */
function veldTextuur(E) {
  var c = court(), hw = c.Wd / 2, L = c.L, nY = L / 2, cc = courtCol(E), type = surfaceType(E), seed = hashStr(E.city + E.venue + 'veld'), rnd = mulberry(seed);
  var ppm = S.sport === 'tennis' ? 56 : S.sport === 'padel' ? 64 : 78, X0 = -hw - 6.7, X1 = hw + 6.7, Y0 = -8, Y1 = L + 5.75;
  var cv2 = document.createElement('canvas'), Wp = cv2.width = Math.round((X1 - X0) * ppm), Hp = cv2.height = Math.round((Y1 - Y0) * ppm), t = cv2.getContext('2d'), i;
  function X(x) { return (x - X0) * ppm; } function Y(y) { return (Y1 - y) * ppm; }
  function vlak(x0, y0, x1, y1, stijl) { t.fillStyle = stijl; t.fillRect(X(x0), Y(y1), (x1 - x0) * ppm, (y1 - y0) * ppm); }
  function binnen(x0, y0, x1, y1, fn) { t.save(); t.beginPath(); t.rect(X(x0), Y(y1), (x1 - x0) * ppm, (y1 - y0) * ppm); t.clip(); fn(); t.restore(); }
  function overal(tg) { t.fillStyle = t.createPattern(tg, 'repeat'); t.fillRect(0, 0, Wp, Hp); }
  function korrel(n, licht, donker, gr) { return tegel(256, function (k, m) { for (var q = 0; q < n; q++) { k.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,' + licht * rnd() + ')' : 'rgba(0,0,0,' + donker * rnd() + ')'; k.fillRect(rnd() * m, rnd() * m, gr, gr); } }); }
  t.imageSmoothingQuality = 'high';
  var padel = S.sport === 'padel';
  vlak(X0, Y0, X1, Y1, padel ? (E.floor || cc.out) : cc.out);
  if (padel) {
    /* de vloer rond de kooi: gladde evenementenvloer in grote platen, met een gekleurde loper langs het glas */
    overal(korrel(5000, 0.05, 0.08, 1.4));
    t.strokeStyle = 'rgba(0,0,0,.16)'; t.lineWidth = 1.5;
    for (i = Math.ceil(X0 / 2) * 2; i < X1; i += 2) { t.beginPath(); t.moveTo(X(i), 0); t.lineTo(X(i), Hp); t.stroke(); }
    for (i = Math.ceil(Y0 / 2) * 2; i < Y1; i += 2) { t.beginPath(); t.moveTo(0, Y(i)); t.lineTo(Wp, Y(i)); t.stroke(); }
    vlak(-hw - 1.1, -1.1, hw + 1.1, L + 1.1, cc.out);
  }
  vlak(-hw, 0, hw, L, cc.court);
  if (cc.kitchen) vlak(-hw, nY - 2.13, hw, nY + 2.13, cc.kitchen);
  if (type === 'turf') binnen(-hw, 0, hw, L, function () {
    /* kunstgras: korte vezels, zand dat ertussen ligt en zich ophoopt waar er veel gelopen wordt */
    overal(tegel(256, function (k, m) { for (var q = 0; q < 5200; q++) { var x = rnd() * m, y = rnd() * m, a = -1.57 + (rnd() - 0.5) * 1.5, l = 2 + rnd() * 3.5; k.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,' + 0.13 * rnd() + ')' : 'rgba(0,8,30,' + 0.2 * rnd() + ')'; k.beginPath(); k.moveTo(x, y); k.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); k.stroke(); } }));
    t.drawImage(ruisDoek(260, 520, seed, 16, 32, '#e6cfa2', function (v, u, w2) {
      var x = (u - 0.5) * 2 * hw, y = Math.abs((0.5 - w2) * L), plek = Math.exp(-Math.pow((Math.abs(x) - hw * 0.5) / 1.5, 2) - Math.pow((y - 6) / 2.4, 2));
      return trap(0.36, 0.8, v) * (0.05 + 0.2 * plek + 0.1 * trap(hw - 0.9, hw, Math.abs(x)));
    }), X(-hw), Y(L), 2 * hw * ppm, L * ppm);
    for (i = 0; i < 9000; i++) { t.fillStyle = 'rgba(240,222,184,' + 0.35 * rnd() + ')'; t.fillRect(X((rnd() - 0.5) * 2 * hw), Y(rnd() * L), 1.3, 1.3); }
  });
  else if (type === 'grass') {
    /* gras: maaibanen in de lengte, fijne sprieten, en een kale strook achter elke baseline */
    for (i = -9; i < 9; i++) vlak(i * 1.52, Y0, (i + 1) * 1.52, Y1, i % 2 ? 'rgba(235,255,170,.085)' : 'rgba(0,30,0,.1)');
    overal(tegel(256, function (k, m) { for (var q = 0; q < 9000; q++) { k.fillStyle = rnd() < 0.5 ? 'rgba(230,255,170,' + 0.13 * rnd() + ')' : 'rgba(0,24,0,' + 0.2 * rnd() + ')'; k.fillRect(rnd() * m, rnd() * m, 1, 2 + rnd() * 3); } }));
    t.drawImage(ruisDoek(200, 300, seed, 9, 14, '#0c3a08', function (v) { return trap(0.5, 0.8, v) * 0.2; }), 0, 0, Wp, Hp);
    t.drawImage(ruisDoek(260, 400, seed + 5, 22, 34, '#a98a55', function (v, u, w2) {
      var x = Math.abs(X0 + u * (X1 - X0)), y = Y1 - w2 * (Y1 - Y0), d = Math.min(Math.abs(y + 0.35), Math.abs(y - L - 0.35));
      return Math.exp(-Math.pow(d / 0.62, 2)) * (1 - trap(3, 4.9, x)) * (0.22 + 0.75 * trap(0.35, 0.7, v)) * 0.85 + Math.exp(-Math.pow((Math.abs(y - nY) - 5.6) / 1.2, 2) - x * x / 5) * trap(0.45, 0.8, v) * 0.16;
    }), 0, 0, Wp, Hp);
  } else if (type === 'clay') {
    /* gravel: fijne korrel, sleepsporen van de mat in bogen, en donkere glijsporen rond de baselines */
    overal(korrel(15000, 0.16, 0.17, 1.3));
    t.drawImage(ruisDoek(240, 360, seed, 8, 12, '#7a2f0e', function (v) { return trap(0.45, 0.85, v) * 0.26; }), 0, 0, Wp, Hp);
    t.drawImage(ruisDoek(240, 360, seed + 3, 10, 15, '#ffcf9a', function (v, u, w2) { var y = Y1 - w2 * (Y1 - Y0), d = Math.min(Math.abs(y + 0.3), Math.abs(y - L - 0.3)); return trap(0.45, 0.8, v) * (0.12 + 0.24 * Math.exp(-d * d / 1.4)); }), 0, 0, Wp, Hp);
    t.lineWidth = 1.4; for (i = 0; i < 190; i++) { t.strokeStyle = i % 2 ? 'rgba(255,214,170,.06)' : 'rgba(90,30,8,.07)'; var mx = X(0) + (rnd() - 0.5) * 60, r0 = 30 + i * 9; t.beginPath(); t.ellipse(mx, Y(i % 3 ? L * 0.98 : L * 0.02), r0 * 0.8, r0, 0, 0, 6.29); t.stroke(); }
    [0, L].forEach(function (by) { var sg = by ? 1 : -1; for (var k = 0; k < 46; k++) { var sx = X((rnd() - 0.5) * 2 * hw * 0.95), sy = Y(by + sg * (rnd() * 1.9 - 0.7)); t.strokeStyle = rnd() < 0.6 ? 'rgba(96,34,10,' + (0.08 + rnd() * 0.12) + ')' : 'rgba(255,216,172,' + (0.08 + rnd() * 0.1) + ')'; t.lineWidth = 3 + rnd() * 5; t.lineCap = 'round'; t.beginPath(); t.moveTo(sx, sy); t.quadraticCurveTo(sx + (rnd() - 0.5) * 40, sy + (rnd() - 0.5) * 16, sx + (rnd() - 0.5) * 100, sy + (rnd() - 0.5) * 12); t.stroke(); } });
  } else {
    /* hardcourt: gegoten toplaag met fijne korrel, lichte vlekken en rubbersporen */
    overal(korrel(12000, 0.09, 0.12, 1.2));
    t.drawImage(ruisDoek(220, 330, seed, 7, 11, '#ffffff', function (v) { return trap(0.45, 0.85, v) * 0.075; }), 0, 0, Wp, Hp);
    t.drawImage(ruisDoek(220, 330, seed + 9, 9, 13, '#000018', function (v) { return trap(0.45, 0.85, v) * 0.13; }), 0, 0, Wp, Hp);
    [0, L].forEach(function (by) { var sg = by ? 1 : -1; for (var k = 0; k < 40; k++) { var sx = X((rnd() - 0.5) * 2 * hw * 0.95), sy = Y(by + sg * (rnd() * 1.7 - 0.6)); t.strokeStyle = 'rgba(0,0,10,' + (0.05 + rnd() * 0.08) + ')'; t.lineWidth = 2 + rnd() * 3; t.lineCap = 'round'; t.beginPath(); t.moveTo(sx, sy); t.quadraticCurveTo(sx + (rnd() - 0.5) * 30, sy + (rnd() - 0.5) * 12, sx + (rnd() - 0.5) * 70, sy + (rnd() - 0.5) * 8); t.stroke(); } });
  }
  /* de naam van de stad op de vloer, achter jouw baseline en aan de overkant */
  if (E.naam !== false) {
    var kz = court().L / 20, ny = padel ? -1.85 : S.sport === 'tennis' ? -2.75 : -1.35, nh = padel ? 0.6 : S.sport === 'tennis' ? 0.85 : 0.5;
    [[ny, nh], [L + (padel ? 3 : S.sport === 'tennis' ? 3.6 : 2.6), nh * 1.25]].forEach(function (q) {
      t.save(); t.textAlign = 'center'; t.textBaseline = 'middle'; t.fillStyle = 'rgba(255,255,255,.86)'; t.font = '800 ' + Math.round(q[1] * 1.35 * ppm) + 'px Archivo, system-ui, sans-serif'; try { t.letterSpacing = Math.round(q[1] * 0.22 * ppm) + 'px'; } catch (e) {}
      t.translate(X(0), Y(q[0])); var nm = TAAL.t(E.kort || E.city).toUpperCase(), sm = Math.min(1, hw * 1.25 * ppm / t.measureText(nm).width); t.scale(sm, sm); t.fillText(nm, 0, 0); t.restore();
    });
  }
  /* lijnen: strak wit, met net zichtbare slijtage */
  function ln(a, b, c2, d, br) { t.beginPath(); t.moveTo(X(a), Y(b)); t.lineTo(X(c2), Y(d)); t.lineWidth = (br || 0.055) * ppm; t.stroke(); }
  t.lineCap = 'square'; t.strokeStyle = E.lines || '#f7f7f3';
  ln(-hw, 0, hw, 0, S.sport === 'tennis' ? 0.095 : 0.055); ln(-hw, L, hw, L, S.sport === 'tennis' ? 0.095 : 0.055); ln(-hw, 0, -hw, L); ln(hw, 0, hw, L);
  if (S.sport === 'tennis') { var s = 4.115; ln(-s, 0, -s, L); ln(s, 0, s, L); ln(-s, nY - 6.4, s, nY - 6.4); ln(-s, nY + 6.4, s, nY + 6.4); ln(0, nY - 6.4, 0, nY + 6.4); ln(0, 0, 0, 0.12); ln(0, L, 0, L - 0.12); }
  else if (padel) { ln(-hw, nY - 6.95, hw, nY - 6.95); ln(-hw, nY + 6.95, hw, nY + 6.95); ln(0, nY - 7.15, 0, nY + 7.15); }
  else { ln(-hw, nY - 2.13, hw, nY - 2.13); ln(-hw, nY + 2.13, hw, nY + 2.13); ln(0, 0, 0, nY - 2.13); ln(0, nY + 2.13, 0, L); }
  if (type === 'clay' || type === 'grass') t.drawImage(ruisDoek(300, 460, seed + 11, 60, 90, type === 'clay' ? cc.court : '#6f8f4a', function (v) { return trap(0.6, 0.9, v) * 0.5; }), 0, 0, Wp, Hp);
  /* zachte schaduw waar iets op de vloer staat: borden rondom, het glas en het net */
  function rand(x0, y0, x1, y1, vx, vy, a) { var g = t.createLinearGradient(X(vx > 0 ? x0 : vx < 0 ? x1 : 0), Y(vy > 0 ? y0 : vy < 0 ? y1 : 0), X(vx > 0 ? x1 : vx < 0 ? x0 : 0), Y(vy > 0 ? y1 : vy < 0 ? y0 : 0)); g.addColorStop(0, 'rgba(0,0,8,' + a + ')'); g.addColorStop(0.35, 'rgba(0,0,8,' + a * 0.42 + ')'); g.addColorStop(1, 'rgba(0,0,8,0)'); vlak(x0, y0, x1, y1, g); }
  rand(X0, Y0, X0 + 1.5, Y1, 1, 0, 0.6); rand(X1 - 1.5, Y0, X1, Y1, -1, 0, 0.6); rand(X0, Y1 - 1.5, X1, Y1, 0, -1, 0.6);
  rand(-hw - 0.3, nY, hw + 0.3, nY + 0.55, 0, 1, 0.24); rand(-hw - 0.3, nY - 0.55, hw + 0.3, nY, 0, -1, 0.24);
  if (padel) { rand(-hw, 0, -hw + 0.4, L, 1, 0, 0.3); rand(hw - 0.4, 0, hw, L, -1, 0, 0.3); rand(-hw - 0.45, 0, -hw, L, -1, 0, 0.38); rand(hw, 0, hw + 0.45, L, 1, 0, 0.38); rand(-hw, L - 0.45, hw, L, 0, -1, 0.32); rand(-hw, L, hw, L + 0.5, 0, 1, 0.38); }
  /* 's avonds kleurt het licht van de ledborden de vloer */
  if (E.neon && isDonker(E)) { t.globalCompositeOperation = 'lighter'; var ac = hexRgb(accHex(E)); [[X0 + 0.25, 1], [X1 - 0.25, -1]].forEach(function (q) { var g = t.createLinearGradient(X(q[0]), 0, X(q[0] + q[1] * 3), 0); g.addColorStop(0, 'rgba(' + ac + ',.3)'); g.addColorStop(0.4, 'rgba(' + ac + ',.09)'); g.addColorStop(1, 'rgba(' + ac + ',0)'); t.fillStyle = g; t.fillRect(q[1] > 0 ? 0 : X(q[0] - 3), 0, 3.25 * ppm, Hp); }); t.globalCompositeOperation = 'source-over'; }
  var tex = new THREE.CanvasTexture(cv2); tex.anisotropy = G3.r.capabilities.getMaxAnisotropy(); return { tex: tex, X0: X0, X1: X1, Y0: Y0, Y1: Y1 };
}

/* De lucht: verloop tot aan de horizon, wolken in perspectief, zon of sterren */
function zonRichting(E) { var L = court().L, p = { dag: [-20, L * 0.3, 17], goud: [-24, L + 16, 13], avond: [16, L + 60, 26], hal: [3, L * 0.35, 30] }[sfeer(E)]; return T3([p[0], p[1] - L / 2, p[2]]).normalize(); }
function luchtTextuur(E) {
  var w = 1024, h = 256, cv2 = document.createElement('canvas'); cv2.width = w; cv2.height = h;
  var c = cv2.getContext('2d'), im = c.createImageData(w, h), d = im.data, n = maakRuis(hashStr(E.venue + 'lucht')), k = E.lucht.map(hexRgb), sf = sfeer(E), zon = zonRichting(E), i = 0;
  var wk = hexRgb(sf === 'goud' ? '#ffd9b8' : sf === 'avond' ? '#39455f' : '#ffffff'), ws = hexRgb(sf === 'goud' ? '#8a5f78' : sf === 'avond' ? '#0d1424' : '#a9bdd4'), gl = hexRgb(sf === 'avond' ? '#c8d8ff' : sf === 'goud' ? '#ffb765' : '#fff6e0');
  for (var y = 0; y < h; y++) {
    var el = (1 - (y + 0.5) / h) * Math.PI / 2, se = Math.sin(el), ce = Math.cos(el), t = el / (Math.PI / 2), a = t < 0.22 ? t / 0.22 : 1, b = t < 0.22 ? 0 : (t - 0.22) / 0.78, dd = 1.5 / (se + 0.07);
    for (var x = 0; x < w; x++) {
      var ph = x / w * 6.28318, dx = -Math.cos(ph) * ce, dz = Math.sin(ph) * ce, col = [0, 0, 0], q;
      for (q = 0; q < 3; q++) col[q] = (k[2][q] + (k[1][q] - k[2][q]) * a) * (1 - b) + k[0][q] * b;
      var az = Math.max(0, dx * zon.x + se * zon.y + dz * zon.z), gg = sf === 'avond' ? 0.9 * trap(0.9993, 0.9996, az) + 0.12 * Math.pow(az, 90) : (sf === 'goud' ? 0.75 : 0.4) * Math.pow(az, sf === 'goud' ? 14 : 40) + trap(0.9985, 0.9993, az);
      if (E.wolken) {
        var u = dx * dd, v = dz * dd, f = fbm(n, u * 0.9 + 40, v * 0.9 + 40, 5), dk = trap(1 - E.wolken * 0.62, 1.02 - E.wolken * 0.4, f + 0.18) * trap(0.015, 0.09, el);
        if (dk > 0) { var lt = clamp(0.62 + (f - fbm(n, (u + zon.x * 0.3) * 0.9 + 40, (v + zon.z * 0.3) * 0.9 + 40, 3)) * 2.6, 0, 1); for (q = 0; q < 3; q++) col[q] += (ws[q] + (wk[q] - ws[q]) * lt - col[q]) * dk * 0.92; gg *= 1 - dk * 0.5; }
      }
      for (q = 0; q < 3; q++) d[i++] = col[q] + (gl[q] - col[q]) * Math.min(1, gg); d[i++] = 255;
    }
  }
  c.putImageData(im, 0, 0);
  if (sf === 'avond') { var r = mulberry(7); for (var s = 0; s < 420; s++) { c.fillStyle = 'rgba(255,255,255,' + (0.15 + r() * 0.6) + ')'; c.fillRect(r() * w, r() * h * 0.92, 0.8, 0.8); } }
  var tx = new THREE.CanvasTexture(cv2); tx.wrapS = THREE.RepeatWrapping; return tx;
}

/* Bouwer: voegt veel losse blokken samen tot één vorm, zodat de grafische kaart weinig werk heeft */
function bouwer() {
  var P = [], N = [], C = [], U = [], q = new THREE.Vector3(), nm = new THREE.Matrix3(), kl = new THREE.Color();
  var B = {
    basis: null,   /* versie 137: alles wat volgt wordt met deze matrix geplaatst (een stoel, een bank, een camera) */
    geo: function (g, m, kleur, uvs) {
      if (B.basis) m = m ? B.basis.clone().multiply(m) : B.basis;
      var gg = g.index ? g.toNonIndexed() : g, p = gg.attributes.position, n = gg.attributes.normal, u = gg.attributes.uv, sh = gg.attributes.color; kl.set(kleur || '#ffffff'); if (m) nm.getNormalMatrix(m);
      for (var i = 0; i < p.count; i++) {
        q.fromBufferAttribute(p, i); if (m) q.applyMatrix4(m); P.push(q.x, q.y, q.z);
        q.fromBufferAttribute(n, i); if (m) q.applyMatrix3(nm).normalize(); N.push(q.x, q.y, q.z);
        if (sh) C.push(kl.r * sh.getX(i), kl.g * sh.getY(i), kl.b * sh.getZ(i)); else C.push(kl.r, kl.g, kl.b);
        U.push(u ? u.getX(i) * (uvs ? uvs[0] : 1) : 0, u ? u.getY(i) * (uvs ? uvs[1] : 1) : 0);
      }
      return B;
    },
    /* w langs de breedte, h omhoog, d in de diepte; p in veldmaten [x, y, z van het midden] */
    doos: function (w, h, d, p, kleur, draai, uvs, rz) { var m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, draai || 0, rz || 0)); m.setPosition(T3(p)); return B.geo(new THREE.BoxGeometry(w, h, d), m, kleur, uvs); },
    /* afgerond blok: r = straal van de rand, hoek = [x, y, z] in radialen */
    rond: function (w, h, d, r, p, kleur, hoek, s) { var m = new THREE.Matrix4(); if (hoek) m.makeRotationFromEuler(new THREE.Euler(hoek[0], hoek[1] || 0, hoek[2] || 0)); m.setPosition(T3(p)); return B.geo(rondDoos(w, h, d, r, s), m, kleur); },
    buis: function (pts, r, kleur, zij, los) { return B.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(T3), false, 'catmullrom', los == null ? 0.12 : los), (pts.length - 1) * 5, r, zij || 7), null, kleur); },
    /* gedraaide vorm: profiel = [[hoogte, straal], ...] */
    draai: function (profiel, p, kleur, n, hoek) { var m = new THREE.Matrix4(); if (hoek) m.makeRotationFromEuler(new THREE.Euler(hoek[0], hoek[1] || 0, hoek[2] || 0)); m.setPosition(T3(p)); return B.geo(latheY(profiel, n || 14), m, kleur); },
    staaf: function (a, b, r, kleur, n) { var A = T3(a), Z = T3(b), v = Z.clone().sub(A), l = v.length(), m = new THREE.Matrix4().compose(A.add(Z).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()), new THREE.Vector3(1, 1, 1)); return B.geo(new THREE.CylinderGeometry(r, r, l, n || 5, 1, true), m, kleur); },
    deel: function (sd, t0, t1, d0, d1, z0, z1, kleur) {
      var dm = (d0 + d1) / 2, a = segPt(sd, t0, dm), b = segPt(sd, t1, dm), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return B.doos(len + (sd.type === 'arc' ? 0.05 : 0), Math.max(0.01, z1 - z0), Math.max(0.01, d1 - d0), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (z0 + z1) / 2], kleur, Math.atan2(b[1] - a[1], b[0] - a[0]), [len / 2.4, 0.4]);
    },
    klaar: function (mat) {
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      return new THREE.Mesh(g, mat || new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    },
    leeg: function () { return !P.length; }
  };
  return B;
}
function mengHex(a, b, t) { return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString(); }
/* bladeren voor de bomen: linksboven een tak met blaadjes, rechtsboven naalden, linksonder een palmblad, rechtsonder effen (stam en kern) */
function bladTextuur() {
  return canvasTex('blad137', 1024, 1024, function (c, w) {
    var h = w / 2, r = mulberry(77), i, a, d, x, y; c.clearRect(0, 0, w, w);
    function grijs(m) { var v = Math.round(255 * (m + r() * (1 - m))); return 'rgb(' + v + ',' + v + ',' + v + ')'; }
    for (i = 0; i < 210; i++) { a = r() * 6.283; d = Math.pow(r(), 0.6) * h * 0.42; x = h / 2 + Math.cos(a) * d; y = h / 2 + Math.sin(a) * d; c.save(); c.translate(x, y); c.rotate(a + (r() - 0.5) * 2.2); c.fillStyle = grijs(0.5); c.beginPath(); var l = 17 + r() * 16; c.moveTo(-l, 0); c.quadraticCurveTo(0, -l * 0.52, l, 0); c.quadraticCurveTo(0, l * 0.52, -l, 0); c.fill(); c.strokeStyle = 'rgba(40,40,40,.35)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-l, 0); c.lineTo(l, 0); c.stroke(); c.restore(); }
    for (i = 0; i < 900; i++) { a = r() * 6.283; d = r() * h * 0.3; x = h * 1.5 + Math.cos(a) * d; y = h / 2 + Math.sin(a) * d; var a2 = a + (r() - 0.5) * 1.5, l2 = 24 + r() * 44; c.strokeStyle = grijs(0.45); c.lineWidth = 2.4 + r() * 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a2) * l2, y + Math.sin(a2) * l2); c.stroke(); }
    c.strokeStyle = '#d8d8d8'; c.lineWidth = 9; c.beginPath(); c.moveTo(h / 2, w - 4); c.lineTo(h / 2, h + 20); c.stroke();
    for (i = 0; i < 46; i++) { y = w - 26 - i * (h - 60) / 46; l = h * 0.47 * Math.sin(Math.min(1, (i + 7) / 50) * 2.75 + 0.2) + 14; [-1, 1].forEach(function (s) { c.strokeStyle = grijs(0.55); c.lineWidth = 6.5; c.beginPath(); c.moveTo(h / 2, y); c.quadraticCurveTo(h / 2 + s * l * 0.5, y - 26, h / 2 + s * l, y - 34 - r() * 14); c.stroke(); }); }
    c.fillStyle = '#ffffff'; c.fillRect(h, h, h, h); for (i = 0; i < 1500; i++) { c.fillStyle = 'rgba(0,0,0,' + r() * 0.2 + ')'; c.fillRect(h + r() * h, h + r() * h, 2 + r() * 4, 12 + r() * 40); }
  });
}
function boomMat(d) {
  var m = new THREE.MeshLambertMaterial({ vertexColors: true, map: bladTextuur(), alphaTest: 0.38, side: THREE.DoubleSide, color: new THREE.Color(d, d, d) });
  /* de achterkant van een blad krijgt hetzelfde licht als de voorkant */
  m.onBeforeCompile = function (sh) { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 geometryNormal = normal;'); };
  m.customProgramCacheKey = function () { return 'boom'; };
  return m;
}

/* ingangen in de onderste ring: om de twee trappen een portaal van vijf rijen hoog */
function poorten(sd) {
  var uit = []; if (sd.type !== 'line' || sd.rows < 13 || sd.behind) return uit;   /* niet achteraan: daar staat de camera tijdens het spelen */
  var n = Math.max(1, Math.round(segLen(sd, 0) / 0.72)); for (var k = 13; k < n - 4; k += 28) uit.push({ k: k, n: n, r: 4 });
  return uit;
}
/* ---------- VERSIE 137: echte vormen en materialen ----------
   rondDoos: blok met afgeronde randen. glim: materiaal dat zijn omgeving weerspiegelt (G3.omg, per locatie gemaakt in omgeving()).
   fijn: extra korrel van dichtbij over een grote textuur. mensVorm: mensen voor het publiek en rond het veld. */
function rondDoos(w, h, d, r, s) {
  var k = 2 * (s || 2) + 1, g = new THREE.BoxGeometry(1, 1, 1, k, k, k), p = g.attributes.position, n = g.attributes.normal, hs = 0.5 / k, v = new THREE.Vector3();
  r = Math.min(r, w / 2, h / 2, d / 2);
  for (var i = 0; i < p.count; i++) {
    var x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = x < 0 ? -1 : 1, b = y < 0 ? -1 : 1, c = z < 0 ? -1 : 1;
    v.set(x - a * hs, y - b * hs, z - c * hs); if (Math.abs(v.x) < 1e-5) v.x = 0; if (Math.abs(v.y) < 1e-5) v.y = 0; if (Math.abs(v.z) < 1e-5) v.z = 0; v.normalize();
    p.setXYZ(i, a * (w / 2 - r) + v.x * r, b * (h / 2 - r) + v.y * r, c * (d / 2 - r) + v.z * r); n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
function glim(o, kracht) { var m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, envMap: G3.omg || null, envMapIntensity: kracht }, o)); m.userData.omg = true; return m; }
/* de weerspiegeling per locatie: de lucht buiten, rijen lampen binnen */
function omgeving(E, lucht) {
  if (!G3.pm) G3.pm = new THREE.PMREMGenerator(G3.r);
  var s = new THREE.Scene(), oud = G3.omgDoel, weg = [], buiten = E.outdoor && lucht;
  function bij(geo, mat) { var m = new THREE.Mesh(geo, mat); weg.push(geo, mat); s.add(m); return m; }
  if (buiten) bij(new THREE.SphereGeometry(50, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ map: lucht, side: THREE.BackSide }));
  else bij(new THREE.BoxGeometry(60, 24, 60), new THREE.MeshBasicMaterial({ color: E.hal ? '#8a8276' : '#23262e', side: THREE.BackSide }));
  bij(new THREE.CircleGeometry(60, 24), new THREE.MeshBasicMaterial({ color: mengHex(E.floor || courtCol(E).out, '#000000', isDonker(E) ? 0.45 : 0.1) })).rotation.x = -Math.PI / 2;
  if (!buiten || isDonker(E)) for (var i = 0; i < 12; i++) bij(new THREE.PlaneGeometry(6, 1.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.2, 5.6), side: THREE.DoubleSide })).position.set(-15 + (i % 4) * 10, 11, -16 + Math.floor(i / 4) * 16);
  s.children.forEach(function (m) { if (m.geometry.type === 'PlaneGeometry') m.rotation.x = Math.PI / 2; });
  G3.omgDoel = G3.pm.fromScene(s, 0.02); G3.omg = G3.omgDoel.texture;
  G3.scene.traverse(function (o) { [].concat(o.material || []).forEach(function (m) { if (m.userData && m.userData.omg) { m.envMap = G3.omg; m.needsUpdate = true; } }); });
  if (oud) oud.dispose(); weg.forEach(function (x) { x.dispose(); });
}
function fijnTextuur(soort) {
  return canvasTex('fijn-' + soort, 512, 512, function (c, w) {
    var r = mulberry(hashStr(soort)), i, x, y, a, l; c.fillStyle = '#808080'; c.fillRect(0, 0, w, w);
    function streep(n, hoek, sp, l0, l1, dk) { for (i = 0; i < n; i++) { x = r() * w; y = r() * w; a = hoek + (r() - 0.5) * sp; l = l0 + r() * l1; c.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,' + dk * r() + ')' : 'rgba(0,0,0,' + dk * r() + ')'; c.lineWidth = 0.7 + r() * 1.1; [0, -w, w].forEach(function (o) { if (o && x + o > w + 20 || x + o < -20) return; c.beginPath(); c.moveTo(x + o, y); c.lineTo(x + o + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }); } }
    if (soort === 'gras') streep(26000, -1.57, 1.5, 5, 13, 0.75);
    else if (soort === 'turf') streep(26000, -1.57, 3, 3, 7, 0.6);
    else { for (i = 0; i < 60000; i++) { c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,' + 0.5 * r() + ')' : 'rgba(0,0,0,' + 0.5 * r() + ')'; l = 1 + r() * (soort === 'grond' ? 5 : 1.6); c.fillRect(r() * w, r() * w, l, l); } if (soort === 'beton') for (i = 0; i < 70; i++) { c.fillStyle = 'rgba(0,0,0,' + (0.15 + r() * 0.3) + ')'; c.beginPath(); c.arc(r() * w, r() * w, 1 + r() * 2.4, 0, 6.3); c.fill(); } }
  });
}
/* rx, ry: hoe vaak de korrel herhaald wordt over de hele textuur; k: hoe sterk */
function fijn(m, soort, rx, ry, k) {
  var t = fijnTextuur(soort); t.anisotropy = 4;
  m.onBeforeCompile = function (sh) {
    sh.uniforms.fijnT = { value: t }; sh.uniforms.fijnR = { value: new THREE.Vector3(rx, ry, k) };
    sh.fragmentShader = 'uniform sampler2D fijnT; uniform vec3 fijnR;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= 1.0 + ( texture2D( fijnT, vUv * fijnR.xy ).r - 0.5 ) * fijnR.z;');
  };
  m.customProgramCacheKey = function () { return 'fijn'; };
  return m;
}
/* versie 252: elke ondergrond geeft het licht terug zoals in het echt (vraag van Victor: "zorg dat de glans hetzelfde is als dat je er echt op zou kijken met de zon, want nu lijken sommige ondergronden op glas").
   korrel, per, k: welke korrel, om de hoeveel meter ze herhaalt en hoe sterk | ruw: hoe breed de glans uitvloeit (0 = spiegel, 1 = krijt) | f0, f90: hoeveel glans recht van boven en als je er laag overheen kijkt (glas en water: 0.04 en 1)
   bult: hoe sterk elke korrel het licht breekt | ver: vlekjes die je van ver nog ziet, anders lijkt een veld in de verte toch weer glad.
   plaat = de harde vloer rond de padelkooi */
var GLANS = {
  grass: { korrel: 'gras', per: 0.9, k: 0.95, ruw: 0.85, f0: 0.02, f90: 0.16, bult: 1.3, ver: 0.3 },
  clay: { korrel: 'korrel', per: 0.8, k: 0.8, ruw: 1, f0: 0.006, f90: 0.02, bult: 1.3, ver: 0.3 },
  hard: { korrel: 'korrel', per: 0.8, k: 0.65, ruw: 0.9, f0: 0.014, f90: 0.09, bult: 0.8, ver: 0.16 },
  turf: { korrel: 'turf', per: 0.7, k: 1, ruw: 0.8, f0: 0.02, f90: 0.13, bult: 1.6, ver: 0.42 },
  plaat: { k: 0.35, ruw: 0.8, f0: 0.016, f90: 0.12, bult: 0.25, ver: 0.1 }
};
/* de stof van het veld. v = veldTextuur(E), kooi = [x0, y0, x1, y1] van het kunstgras: daarbuiten ligt een harde vloer */
function vloerStof(v, soort, helder, kooi) {
  var q = GLANS[soort] || GLANS.hard, p = kooi ? GLANS.plaat : q, B = v.X1 - v.X0, H0 = v.Y1 - v.Y0, t = fijnTextuur(q.korrel), m = new THREE.MeshStandardMaterial({ map: v.tex, roughness: 1, color: new THREE.Color(helder, helder, helder) });
  t.anisotropy = 8; function v4(a, b, c, d) { return { value: new THREE.Vector4(a, b, c, d) }; }
  var un = { vlT: { value: t }, vlR: { value: new THREE.Vector2(B / q.per, H0 / q.per) }, vlK: kooi ? v4((kooi[0] - v.X0) / B, (kooi[1] - v.Y0) / H0, (kooi[2] - v.X0) / B, (kooi[3] - v.Y0) / H0) : v4(-1, -1, 2, 2), vlG: v4(q.ruw, q.f0, q.f90, q.bult), vlH: v4(p.ruw, p.f0, p.f90, p.bult), vlS: v4(q.k, q.ver, p.k, p.ver) };
  m.onBeforeCompile = function (sh) {
    Object.assign(sh.uniforms, un);
    sh.fragmentShader = 'uniform sampler2D vlT; uniform vec2 vlR; uniform vec4 vlK, vlG, vlH, vlS;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n vec2 vlQ = vUv * vlR; float vlIn = step( vlK.x, vUv.x ) * step( vUv.x, vlK.z ) * step( vlK.y, vUv.y ) * step( vUv.y, vlK.w );\n' +
        ' float vlA = texture2D( vlT, vlQ ).r; vec2 vlM = mix( vlS.zw, vlS.xy, vlIn );\n' +
        ' diffuseColor.rgb *= 1.0 + ( vlA - 0.5 ) * vlM.x + ( texture2D( vlT, vlQ / 5.3 + 0.37 ).r + texture2D( vlT, vlQ.yx / 13.7 + 0.11 ).r - 1.0 ) * vlM.y;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n vec4 vlE = mix( vlH, vlG, vlIn );\n' +
        ' normal = normalize( normal - vlE.w * ( ( texture2D( vlT, vlQ + vec2( 0.002, 0.0 ) ).r - vlA ) * ( viewMatrix * vec4( 1.0, 0.0, 0.0, 0.0 ) ).xyz - ( texture2D( vlT, vlQ + vec2( 0.0, 0.002 ) ).r - vlA ) * ( viewMatrix * vec4( 0.0, 0.0, 1.0, 0.0 ) ).xyz ) );')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.roughness = vlE.x; material.specularColor = vec3( vlE.y ); material.specularF90 = vlE.z;');
  };
  m.customProgramCacheKey = function () { return 'vloer'; };
  return m;
}
/* een doek dat ergens over hangt: pad = [diepte, hoogte] van voor naar achter, met golfjes en een gekleurde rand */
function doekVorm(breed, pad, kl, rand) {
  var cu = new THREE.CatmullRomCurve3(pad.map(function (q) { return new THREE.Vector3(0, q[1], -q[0]); })), N = 22, K = 10, p = [], c = [], ix = [], a = new THREE.Color(kl), b = new THREE.Color(rand), top = Math.max.apply(null, pad.map(function (q) { return q[1]; }));
  for (var i = 0; i <= N; i++) { var q = cu.getPoint(i / N); for (var j = 0; j <= K; j++) { var u = j / K - 0.5, af = Math.min(1, (top - q.y) * 4); p.push(u * breed * (1 - af * 0.04), q.y, q.z + Math.sin(j * 1.7 + (i < N / 2 ? 0 : 2)) * 0.013 * af); var k = i === 2 || i === 3 || i === N - 2 || i === N - 3 ? b : a, s = 0.9 + 0.1 * Math.sin(j * 1.7 + 1.2) * af; c.push(k.r * s, k.g * s, k.b * s); if (i < N && j < K) { var o = i * (K + 1) + j; ix.push(o, o + 1, o + K + 2, o, o + K + 2, o + K + 1); } } }
  var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
/* het doek van een parasol: acht banen, licht hangend, met een schulprand */
function parasolVorm(r, h, a, b) {
  var p = [], c = [], n = 8, R = 5, K = 6, A = new THREE.Color(a), Z = new THREE.Color(b);
  function pt(s, k, j) { var an = (s + k / K) / n * 6.2832, f = j / R, rr = r * f * (1 - 0.05 * Math.sin(k / K * Math.PI) * f); return [Math.cos(an) * rr, h * (1 - Math.pow(f, 1.25)) - 0.035 * Math.sin(k / K * Math.PI) * f, Math.sin(an) * rr]; }
  function vlak(q, kl, s) { [0, 1, 2, 0, 2, 3].forEach(function (i) { p.push(q[i][0], q[i][1], q[i][2]); c.push(kl.r * s, kl.g * s, kl.b * s); }); }
  for (var s = 0; s < n; s++) for (var k = 0; k < K; k++) { for (var j = 0; j < R; j++) vlak([pt(s, k, j), pt(s, k, j + 1), pt(s, k + 1, j + 1), pt(s, k + 1, j)], s % 2 ? Z : A, 1); var q0 = pt(s, k, R), q1 = pt(s, k + 1, R), d0 = 0.1 + 0.05 * Math.sin(k / K * Math.PI), d1 = 0.1 + 0.05 * Math.sin((k + 1) / K * Math.PI); vlak([q0, [q0[0], q0[1] - d0, q0[2]], [q1[0], q1[1] - d1, q1[2]], q1], s % 2 ? Z : A, 0.86); }
  var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}

/* ---- mensen: één vorm per houding, met keuzes erin (armen, kapsel, mouwen, zonnebril) ----
   lokaal: x rechts, y omhoog, -z vooruit. deel: 0 shirt, 1 broek, 2 huid, 3 haar, 4 schoen, 5 onderarm, 6 zwart, 7 pet.
   keuze: 1-3 armen, 11 haar, 12 lang haar, 13 pet, 20 zonnebril; 0 = altijd */
function mensVorm(pose, fijnheid) {   /* fijnheid: 2 = rond het veld, 1 = eerste rijen, 0 = verder weg */
  var P = [], N = [], C = [], D = [], O = [], I = [], hoog = fijnheid > 1, ver = !fijnheid, ns = hoog ? 10 : ver ? 3 : 5, bs = hoog ? 16 : ver ? 6 : 7, bt = hoog ? 12 : ver ? 4 : 5, Yy = new THREE.Vector3(0, 1, 0);
  function bij(g, m, deel, keuze) {
    if (m) g.applyMatrix4(m); var p = g.attributes.position, n = g.attributes.normal, b = P.length / 3, i;
    for (i = 0; i < p.count; i++) { var y = p.getY(i), s = pose === 'zit' ? clamp(0.55 + y * 0.52, 0.55, 1) : clamp(0.78 + y * 0.2, 0.78, 1); P.push(p.getX(i), y, p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(s, s, s); D.push(deel); O.push(keuze || 0); }
    if (g.index) for (i = 0; i < g.index.count; i++) I.push(b + g.index.getX(i)); else for (i = 0; i < p.count; i++) I.push(b + i);
  }
  function lid(a, b, r0, r1, deel, keuze) { var A = new THREE.Vector3(a[0], a[1], a[2]), v = new THREE.Vector3(b[0], b[1], b[2]).sub(A), l = v.length(); bij(new THREE.CylinderGeometry(r1, r0, l, ns, 1, true), new THREE.Matrix4().compose(A.addScaledVector(v, 0.5), new THREE.Quaternion().setFromUnitVectors(Yy, v.normalize()), new THREE.Vector3(1, 1, 1)), deel, keuze); }
  function bol(x, y, z, a, b, c, deel, keuze, w, h, rx, th) { bij(new THREE.SphereGeometry(1, w || bs, h || bt, 0, 6.2832, 0, th || Math.PI), new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationX(rx || 0)).multiply(new THREE.Matrix4().makeScale(a, b, c)), deel, keuze); }
  function schoen(x, y, z) { bol(x, y, z - 0.05, 0.048, 0.045, 0.125, 4, 0, hoog ? 10 : 4, hoog ? 6 : ver ? 2 : 3); }
  var tb = { zit: 0.43, staan: 0.9, juich: 0.9, knie: 0.5 }[pose], hel = { zit: 0.09, staan: 0, juich: 0.04, knie: -0.14 }[pose], sy = tb + 0.45, kop = tb + 0.7, sz = Math.sin(hel) * 0.45 + (pose === 'zit' ? 0.06 : 0), kz = Math.sin(hel) * 0.62 + (pose === 'zit' ? 0.04 : -0.01);
  /* romp: heupen, taille, borst en schouders */
  var rg = new THREE.LatheGeometry((ver ? [[0.15, -0.04], [0.15, 0.18], [0.178, 0.42], [0.05, 0.545]] : [[0.145, -0.04], [0.16, 0.05], [0.15, 0.18], [0.172, 0.34], [0.178, 0.44], [0.13, 0.51], [0.05, 0.545]]).map(function (q) { return new THREE.Vector2(q[0], q[1]); }), hoog ? 16 : ver ? 6 : 8); rg.scale(1.12, 1, 0.68);
  bij(rg, new THREE.Matrix4().makeTranslation(0, tb, pose === 'zit' ? 0.06 : 0).multiply(new THREE.Matrix4().makeRotationX(hel)), 0);
  lid([0, tb + 0.5, sz], [0, tb + 0.64, kz], 0.048, 0.045, 2);
  bol(0, kop, kz, 0.084, 0.112, 0.098, 2);
  if (hoog) { bol(0, kop - 0.01, kz - 0.097, 0.013, 0.022, 0.018, 2, 0, 8, 6); [-1, 1].forEach(function (s) { bol(s * 0.083, kop, kz + 0.004, 0.012, 0.026, 0.018, 2, 0, 8, 6); bol(s * 0.031, kop + 0.018, kz - 0.088, 0.011, 0.007, 0.008, 6, 0, 8, 6); }); }
  bol(0, kop + 0.012, kz + 0.008, 0.092, 0.118, 0.106, 3, 11, bs, hoog ? 8 : 3, 0.5, 1.72);
  bol(0, kop - 0.09, kz + 0.075, 0.085, 0.15, 0.045, 3, 12, hoog ? 12 : 4, hoog ? 8 : 3);
  bol(0, kop + 0.02, kz, 0.094, 0.115, 0.108, 7, 13, bs, hoog ? 6 : 2, 0, 1.5); bol(0, kop + 0.035, kz - 0.12, 0.07, 0.012, 0.075, 7, 13, hoog ? 12 : 4, hoog ? 4 : 2);
  if (!ver) bij(new THREE.BoxGeometry(0.145, 0.026, 0.03), new THREE.Matrix4().makeTranslation(0, kop + 0.018, kz - 0.09), 6, 20);
  /* benen */
  [-1, 1].forEach(function (s) {
    var h, k, e;
    if (pose === 'zit') { h = [s * 0.085, 0.49, 0.06]; k = [s * 0.11, 0.51, -0.35]; e = [s * 0.115, 0.08, -0.37]; }
    else if (pose === 'knie') { h = [s * 0.08, 0.5, 0]; if (s > 0) { k = [0.12, 0.47, -0.4]; e = [0.12, 0.07, -0.34]; } else { k = [-0.1, 0.07, -0.1]; e = [-0.1, 0.07, 0.32]; } }
    else { h = [s * 0.085, 0.94, 0]; k = [s * 0.1, 0.5, -0.02]; e = [s * 0.105, 0.08, 0.015]; }
    lid(h, k, 0.082, 0.06, 1); lid(k, e, 0.058, 0.042, 1); if (hoog || (pose === 'zit' && !ver)) bol(k[0], k[1], k[2], 0.06, 0.06, 0.06, 1, 0, hoog ? 10 : 4, hoog ? 8 : 3);
    schoen(e[0], 0.045, e[2] + (pose === 'knie' && s < 0 ? 0.05 : 0));
    /* armen: schouder, elleboog, hand */
    var S0 = [s * 0.185, sy - 0.01, sz], arm = pose === 'juich' ? [[[s * 0.3, sy + 0.24, sz], [s * 0.24, sy + 0.53, sz - 0.05]]] : pose === 'zit' ? [[[s * 0.25, sy - 0.24, sz - 0.03], [s * 0.12, 0.57, -0.24]], [[s * 0.24, sy - 0.2, sz - 0.14], [s * 0.035, sy - 0.03, sz - 0.34]], [[s * 0.24, sy - 0.23, sz - 0.05], [-s * 0.09, sy - 0.2, sz - 0.2]]].concat(hoog ? [[[s * 0.23, sy - 0.12, sz - 0.2], [s * 0.075, 1.04, kz - 0.2 - (s < 0 ? 0.08 : 0)]]] : [])
      : [[[s * 0.235, sy - 0.27, 0.02], [s * 0.22, sy - 0.52, -0.05]], [[s * 0.27, sy - 0.2, -0.1], [s * 0.07, sy + 0.17, -0.25]], [[s * 0.24, sy - 0.24, -0.02], [-s * 0.09, sy - 0.2, -0.17]]];
    arm.forEach(function (a, i) { var kz2 = arm.length > 1 ? i + 1 : 0; lid(S0, a[0], 0.056, 0.044, 0, kz2); if (hoog) { bol(a[0][0], a[0][1], a[0][2], 0.043, 0.043, 0.043, 5, kz2, 8, 6); } lid(a[0], a[1], 0.041, 0.031, 5, kz2); bol(a[1][0], a[1][1], a[1][2], 0.036, 0.042, 0.036, 2, kz2, hoog ? 10 : ver ? 3 : 4, hoog ? 8 : ver ? 2 : 3); });
    if (!ver) bol(S0[0], S0[1], S0[2], 0.062, 0.058, 0.06, 0, 0, hoog ? 10 : 4, hoog ? 8 : 3);
  });
  var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('deel', new THREE.Float32BufferAttribute(D, 1)); g.setAttribute('keuze', new THREE.Float32BufferAttribute(O, 1)); g.setIndex(I);
  return g;
}
function mensWeg(k, o) { return (k > 0 && k < 5 && k !== o[0]) || (k === 11 && o[1] > 1) || (k === 12 && o[1] !== 1) || (k === 13 && o[1] !== 2) || (k === 20 && !o[3]); }
/* één ingekleurde mens voor bij het decor: k = { shirt, broek, huid, haar, schoen }, o = [armen, kapsel, lange mouwen, zonnebril] */
function mensKleur(pose, k, o) {
  var v = mensVorm(pose, 2), d = v.attributes.deel, z = v.attributes.keuze, c = v.attributes.color, ix = v.index, uit = [], kl = [k.shirt, k.broek, k.huid, k.haar, k.schoen || '#e8e8e6', o[2] ? k.shirt : k.huid, '#101216', k.pet || k.shirt].map(function (h) { return new THREE.Color(h); });
  for (var i = 0; i < d.count; i++) { var q = kl[d.getX(i)], s = c.getX(i); c.setXYZ(i, q.r * s, q.g * s, q.b * s); }
  for (i = 0; i < ix.count; i += 3) if (!mensWeg(z.getX(ix.getX(i)), o)) uit.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2));
  v.setIndex(uit); return v;
}
/* het publiek: alle kleuren en keuzes per persoon in de grafische kaart, dus één tekenopdracht voor duizenden mensen */
function publiekMat(tint) {
  var m = new THREE.MeshLambertMaterial({ color: tint, vertexColors: true });
  m.onBeforeCompile = function (sh) {
    sh.vertexShader = 'attribute float deel; attribute float keuze; attribute vec3 iBroek; attribute vec3 iHuid; attribute vec3 iHaar; attribute vec4 iKeuze;\n' + sh.vertexShader
      .replace('#include <color_vertex>', 'vec3 kk = instanceColor; if ( deel > 6.5 ) kk = iKeuze.z > 0.5 ? vec3( 0.93 ) : instanceColor; else if ( deel > 5.5 ) kk = vec3( 0.06 ); else if ( deel > 4.5 ) kk = iKeuze.z > 0.5 ? instanceColor : iHuid; else if ( deel > 3.5 ) kk = vec3( 0.75 ) - iBroek * 0.6; else if ( deel > 2.5 ) kk = iHaar; else if ( deel > 1.5 ) kk = iHuid; else if ( deel > 0.5 ) kk = iBroek; vColor = kk * color;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n if ( ( keuze > 0.5 && keuze < 4.0 && abs( keuze - iKeuze.x ) > 0.5 ) || ( keuze > 10.5 && keuze < 11.5 && iKeuze.y > 1.5 ) || ( keuze > 11.5 && keuze < 12.5 && abs( iKeuze.y - 1.0 ) > 0.5 ) || ( keuze > 12.5 && keuze < 13.5 && abs( iKeuze.y - 2.0 ) > 0.5 ) || ( keuze > 19.0 && iKeuze.w < 0.5 ) ) transformed = vec3( 0.0, 0.5, 0.0 );');
  };
  m.customProgramCacheKey = function () { return 'publiek'; };
  return m;
}
/* zachte schaduw onder meubels */
function contactMat() { return new THREE.MeshBasicMaterial({ map: canvasTex('contact', 64, 64, function (c, w) { var im = c.createImageData(w, w); for (var y = 0; y < w; y++) for (var x = 0; x < w; x++) { var a = Math.abs(x / (w - 1) * 2 - 1), b = Math.abs(y / (w - 1) * 2 - 1); im.data[(y * w + x) * 4 + 3] = 150 * (1 - trap(0.45, 1, a)) * (1 - trap(0.45, 1, b)); } c.putImageData(im, 0, 0); }), transparent: true, depthWrite: false }); }

/* Bomen: elke soort één keer gemaakt, daarna vaak neergezet met een andere maat, draai en tint */
function boomVorm(soort, rnd) {
  var B = bouwer(), EFFEN = [0.55, 0.05, 0.4, 0.4], BLAD = [0, 0.5, 0.5, 0.5], NAALD = [0.5, 0.5, 0.5, 0.5], PALM = [0, 0, 0.5, 0.5];
  function uv(g, v) { var u = g.attributes.uv; for (var i = 0; i < u.count; i++) u.setXY(i, v[0] + clamp(u.getX(i), 0, 1) * v[2], v[1] + clamp(u.getY(i), 0, 1) * v[3]); return g; }
  function kroon(x, y, z, r, plat, kleur, vak, n, maat) {
    var g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, no = g.attributes.normal, c = [], i, ru = maakRuis(1 + Math.floor(rnd() * 999));
    for (i = 0; i < p.count; i++) { var a = p.getX(i), b = p.getY(i), d = p.getZ(i), f = r * (0.6 + 0.35 * fbm(ru, a * 3 + 9, b * 3 + d * 2 + 9, 2)); p.setXYZ(i, a * f, b * f * plat, d * f); no.setXYZ(i, a, b, d); var s0 = 0.3 + 0.16 * b; c.push(s0, s0, s0); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); uv(g, EFFEN); B.geo(g, new THREE.Matrix4().makeTranslation(x, y, z), kleur);
    var P = [], N = [], C = [], U = [], X = new THREE.Vector3(), Y = new THREE.Vector3(), R = new THREE.Vector3(), q = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    for (i = 0; i < n; i++) {
      var h = 1 - 2 * (i + 0.5) / n, an = i * 2.39996 + rnd() * 0.6, sr = Math.sqrt(1 - h * h); R.set(Math.cos(an) * sr, h, Math.sin(an) * sr);
      var rr = r * (0.74 + rnd() * 0.3), m = r * maat * (0.75 + rnd() * 0.5), ox = R.x * rr, oy = R.y * rr * plat, oz = R.z * rr;
      Y.set(rnd() - 0.5, rnd() - 0.2, rnd() - 0.5).normalize(); X.crossVectors(Y, R).normalize(); Y.crossVectors(R, X).applyAxisAngle(X, (rnd() - 0.5) * 1.3);
      var li = clamp(0.62 + 0.36 * h + (rnd() - 0.5) * 0.34, 0.3, 1.15), wa = 1 + (rnd() - 0.5) * 0.16;
      q.forEach(function (k) { P.push(ox + (X.x * k[0] + Y.x * k[1]) * m, oy + (X.y * k[0] + Y.y * k[1]) * m, oz + (X.z * k[0] + Y.z * k[1]) * m); N.push(R.x, R.y + 0.25, R.z); C.push(li * wa, li, li * 0.94); U.push(vak[0] + (k[0] + 1) / 2 * vak[2], vak[1] + (k[1] + 1) / 2 * vak[3]); });
    }
    var bl = new THREE.BufferGeometry(); bl.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); bl.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); bl.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); bl.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); B.geo(bl, new THREE.Matrix4().makeTranslation(x, y, z), kleur);
  }
  function tak(a, b, r0, r1, kleur) { var A = T3(a), v = T3(b).sub(A), l = v.length(); B.geo(uv(new THREE.CylinderGeometry(r1, r0, l, 8, 1, true), EFFEN), new THREE.Matrix4().compose(A.addScaledVector(v, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()), new THREE.Vector3(1, 1, 1)), kleur); }
  function stam(h, r0, r1, kleur, buig, n, ring) { n = n || 6; for (var i = 0; i < n; i++) { var a = i / n, b = (i + 1) / n, ra = r0 + (r1 - r0) * a, rb = r0 + (r1 - r0) * b; tak([buig * a * a, 0, h * a], [buig * b * b, 0, h * b], ring ? rb * 0.94 : ra * (i ? 1 : 1.25), ring ? ra * 1.1 : rb, ring && i % 2 ? mengHex(kleur, '#000000', 0.16) : kleur); } }
  if (soort === 'palm') {
    stam(9, 0.27, 0.17, '#94806a', 1, 22, true); kroon(1, 8.85, 0, 0.42, 0.9, '#6a5636', EFFEN, 0, 1);
    for (var f = 0; f < 26; f++) {
      var dood = f > 22, az = f * 2.39996 + rnd() * 0.3, op = dood ? -0.9 : 1.05 - f / 23 * 1.35, l = (dood ? 2 : 3.5) + rnd() * 0.8, px = 0, py = 9, vr = op, v2 = [], u2 = [], c2 = [], cs = Math.cos(az), sn = Math.sin(az), vorig = null, br = dood ? 0.4 : 0.92, S = 8;
      for (var j = 0; j <= S; j++) {
        var pt = [px, py, j / S];
        if (vorig) [1, -1].forEach(function (s2) { [[vorig, 0], [pt, 0], [pt, 1], [vorig, 0], [pt, 1], [vorig, 1]].forEach(function (k) { var p = k[0], o = k[1] * br; v2.push(1 + cs * p[0] - sn * o * s2, p[1] - o * 0.5, sn * p[0] + cs * o * s2); u2.push(PALM[0] + (0.5 + s2 * k[1] * 0.5) * PALM[2], PALM[1] + p[2] * PALM[3]); var li = 0.62 + 0.4 * (1 - f / 26) + (k[1] ? 0.1 : -0.08); c2.push(li, li, li); }); });
        vorig = pt; px += Math.cos(vr) * l / S; py += Math.sin(vr) * l / S; vr -= 0.2 + 0.02 * j;
      }
      var g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(v2, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(u2, 2)); g2.setAttribute('color', new THREE.Float32BufferAttribute(c2, 3)); g2.computeVertexNormals(); var n2 = g2.attributes.normal; for (var q2 = 0; q2 < n2.count; q2++) if (n2.getY(q2) < 0) n2.setXYZ(q2, -n2.getX(q2), -n2.getY(q2), -n2.getZ(q2));
      B.geo(g2, null, dood ? '#a08a5c' : f % 3 ? '#5d8c3c' : '#4a7831');
    }
  } else if (soort === 'pijn') {       /* parasolden, zoals in Rome */
    stam(8.4, 0.42, 0.25, '#7d5a44', 0.6, 8);
    for (var a1 = 0; a1 < 7; a1++) { var h1 = a1 / 7 * 6.283 + rnd() * 0.4, ver = 2.3 + rnd() * 0.7; tak([0.5, 0, 7.6 + (a1 % 3) * 0.3], [0.7 + Math.cos(h1) * ver * 0.8, Math.sin(h1) * ver * 0.8, 10], 0.13, 0.05, '#7d5a44'); kroon(0.7 + Math.cos(h1) * ver, 10.4 + rnd() * 0.5, Math.sin(h1) * ver, 1.75, 0.5, a1 % 2 ? '#4a7340' : '#537d44', NAALD, 64, 0.42); }
    kroon(0.7, 11.1, 0, 2.5, 0.5, '#5a854a', NAALD, 100, 0.36);
  } else if (soort === 'cipres') { stam(1.6, 0.2, 0.17, '#6a4e3a', 0, 2); for (var k2 = 0; k2 < 8; k2++) kroon((rnd() - 0.5) * 0.16, 1.4 + k2 * 1.12, (rnd() - 0.5) * 0.16, 1.02 * Math.sin((k2 + 1.7) / 9.6 * Math.PI) + 0.1, 1.25, k2 % 2 ? '#3a5f38' : '#41683c', NAALD, 46, 0.5); }
  else {
    stam(4.2, 0.32, 0.2, '#6d5341', 0.3, 5);
    for (var b1 = 0; b1 < 7; b1++) { var h2 = b1 / 7 * 6.283 + rnd() * 0.3, vr2 = 1.75 + rnd() * 0.4, hz = 5.3 + (b1 % 3) * 0.85; tak([0.2, 0, 3.6], [0.3 + Math.cos(h2) * vr2 * 0.7, Math.sin(h2) * vr2 * 0.7, hz - 0.4], 0.12, 0.05, '#6d5341'); kroon(0.3 + Math.cos(h2) * vr2, hz, Math.sin(h2) * vr2, 1.55, 0.9, ['#5b8a42', '#4f7d3a', '#66954a'][b1 % 3], BLAD, 70, 0.4); }
    kroon(0.3, 7.1, 0, 2, 0.85, '#6a9b4c', BLAD, 100, 0.36);
  }
  return B.klaar().geometry;
}
function bomen(g, soort, plekken, waas, mate) {
  if (!plekken.length) return;
  var rnd = mulberry(hashStr(soort)), geo = boomVorm(soort, rnd), m = new THREE.InstancedMesh(geo, boomMat(mate ? 1 : 0.92), plekken.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Yy = new THREE.Vector3(0, 1, 0);
  plekken.forEach(function (p, i) { var s = (p[3] || 1) * (0.82 + rnd() * 0.4); Q.setFromAxisAngle(Yy, rnd() * 6.283); M.compose(T3([p[0], p[1], p[2] || 0]), Q, new THREE.Vector3(s, s * (0.92 + rnd() * 0.2), s)); m.setMatrixAt(i, M); var k = 0.82 + rnd() * 0.36; m.setColorAt(i, new THREE.Color(k, k, k * 0.95).lerp(new THREE.Color(waas || '#ffffff'), mate || 0)); });
  m.frustumCulled = false; g.add(m);
}
/* Bergen of heuvels als echt terrein, met waas in de verte */
function heuvels(g, o) {
  var n = maakRuis(o.seed), K = 220, R = 9, pos = [], col = [], idx = [], nY = court().L / 2, laag = new THREE.Color(o.laag), hoog = new THREE.Color(o.hoog), waas = new THREE.Color(o.waas), a0 = o.a0 == null ? -0.35 : o.a0, a1 = o.a1 == null ? Math.PI + 0.35 : o.a1;
  for (var j = 0; j <= R; j++) for (var i = 0; i <= K; i++) {
    var a = a0 + (a1 - a0) * i / K, r = o.straal * (0.8 + 0.42 * j / R), pr = Math.sin(Math.min(1, (j + 0.2) / (R * 0.72)) * Math.PI / 2), f = fbm(n, a * o.fijn + 30, j * 0.42 + 30, 5), rug = 1 - Math.abs(fbm(n, a * o.fijn * 1.7 + 70, j * 0.3 + 70, 4) * 2 - 1), h = Math.max(0, o.hoogte * pr * (o.basis + (1 - o.basis) * (f * 1.1 + rug * 0.75 - 0.5)));
    var p = T3([Math.cos(a) * r, nY + Math.sin(a) * r, h - (o.zak || 0)]); pos.push(p.x, p.y, p.z);
    var c = laag.clone().lerp(hoog, clamp(h / o.hoogte * 1.1 + (f - 0.5) * 0.7, 0, 1)); if (o.sneeuw && h > o.hoogte * o.sneeuw + (f - 0.5) * 14) c.lerp(new THREE.Color('#ffffff'), 0.85); c.lerp(waas, o.mate); col.push(c.r, c.g, c.b);
    if (i < K && j < R) { var q = j * (K + 1) + i; idx.push(q, q + 1, q + K + 2, q, q + K + 2, q + K + 1); }
  }
  var ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); ge.setIndex(idx); ge.computeVertexNormals();
  var hd = o.helder || 0.55; g.add(new THREE.Mesh(ge, new THREE.MeshLambertMaterial({ vertexColors: true, color: new THREE.Color(hd, hd, hd), side: THREE.DoubleSide, emissive: waas, emissiveIntensity: o.gloed == null ? 0.12 : o.gloed })));
}
function raamTextuur(nacht) {
  return canvasTex('ramen' + nacht, 128, 128, function (c, w) {
    var r = mulberry(11); c.fillStyle = nacht ? '#0b1020' : '#c9d2da'; c.fillRect(0, 0, w, w);
    for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) { var a = r(); c.fillStyle = nacht ? (a < 0.42 ? (r() < 0.7 ? '#ffd793' : '#cfe4ff') : '#141c30') : (a < 0.3 ? '#8fb2cf' : '#6d879d'); c.globalAlpha = nacht && a < 0.42 ? 0.45 + r() * 0.55 : 1; c.fillRect(x * 16 + 3, y * 16 + 3, 10, 10); c.globalAlpha = 1; }
  });
}
function skyline(g, E, o) {
  var B = bouwer(), r = mulberry(o.seed), nY = court().L / 2, nacht = sfeer(E) === 'avond';
  for (var i = 0; i < o.n; i++) { var a = o.a0 + (o.a1 - o.a0) * (i + r() * 0.8) / o.n, ra = o.straal * (0.9 + r() * 0.35), h = o.h0 + Math.pow(r(), 2.2) * o.h1, w = 7 + r() * 9; B.doos(w, h, w * 0.8, [Math.cos(a) * ra, nY + Math.sin(a) * ra, h / 2 - (o.zak || 0)], nacht ? '#ffffff' : mengHex(['#e8ddcd', '#cfd6dc', '#b9c4cf', '#dcc7b0'][i % 4], o.waas || '#c8d8e6', 0.35), -a + Math.PI / 2, [w / 11, h / 13]); }
  g.add(B.klaar(nacht ? new THREE.MeshBasicMaterial({ map: raamTextuur(true), vertexColors: true }) : new THREE.MeshLambertMaterial({ map: raamTextuur(false), vertexColors: true, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.12 })));
}
/* de zee met glinstering onder de zon of de maan */
function zee(g, E) {
  /* de zee loopt achteraan wat omhoog: zo zie je ze boven de verre tribune, ook met de lage camera van pickleball */
  var L = court().L, sf = sfeer(E), zk = Math.atan((S.sport === 'pickleball' ? 32 : 17) / 250), k = E.zee || ['#2f7fae', '#9fd0e4'], tex = canvasTex('zee' + E.venue, 512, 512, function (c, w, h) {
    var gr = c.createLinearGradient(0, 0, 0, h), r = mulberry(5); gr.addColorStop(0, k[1]); gr.addColorStop(0.35, mengHex(k[0], k[1], 0.35)); gr.addColorStop(1, k[0]); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (var i = 0; i < 2600; i++) { var y = Math.pow(r(), 1.6) * h; c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,' + 0.12 * r() + ')' : 'rgba(0,20,50,' + 0.14 * r() + ')'; c.fillRect(r() * w, y, 5 + r() * 40 * (y / h + 0.2), 1); }
    c.fillStyle = sf === 'goud' ? '#ffd29a' : '#ffffff'; for (i = 0; i < 900; i++) { var y2 = r() * h; c.globalAlpha = 0.5 * r(); c.fillRect(w * 0.36 + (r() + r() - 1) * (18 + y2 * 0.12), y2, 3 + r() * 9, 1); } c.globalAlpha = 1;
  });
  var m = new THREE.Mesh(new THREE.PlaneGeometry(700, 250), new THREE.MeshBasicMaterial({ map: tex })); m.rotation.x = -Math.PI / 2 + zk; m.position.copy(T3([0, L + 40 + 125 * Math.cos(zk), -5 + 125 * Math.sin(zk)])); g.add(m);
  var B = bouwer(), r2 = mulberry(21); for (var i = 0; i < 9; i++) { var x = -120 + r2() * 240, y = L + 95 + r2() * 90, s = 1 + r2() * 0.8, ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.8, 0, 0, 7 * s, 0, 2.7 * s, 0.8, 0, -0.2, 0.8, 0, -0.2, 6 * s, 0, -1.7 * s, 0.8, 0], 3)); ge.computeVertexNormals(); var zz = -4.8 + (y - L - 40) * Math.tan(zk), p = T3([x, y, zz]); B.geo(ge, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z), '#ffffff'); B.doos(4.4 * s, 0.7, 1, [x, y, zz + 0.2], '#f0efe9'); } g.add(B.klaar(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: sf === 'avond' ? 0x55607a : 0xffffff })));
}
function lichtVlek(g, p, maat, kleur, dekking) { var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: kleur, transparent: true, opacity: dekking, blending: THREE.AdditiveBlending, depthWrite: false })); s.position.copy(T3(p)); s.scale.setScalar(maat); g.add(s); return s; }

/* de tribunes: beton, trappen, stoelen, borstwering, loges, dak */
function bouwTribunes(g, E, lay) {
  var B = bouwer(), H = bouwer(), beton = E.beton || (isDonker(E) ? '#565a62' : '#b4b6b3'), b2 = mengHex(beton, '#000000', 0.12), wand = E.wand || '#14171c', V = bouwer(), GL = bouwer(), PL = bouwer(), licht = mengHex(beton, '#ffffff', 0.2), staal = '#c2c7cb';
  lay.sides.forEach(function (sd, si) {
    var np = segPieces(sd), top0 = sd.front[2], n = sd.type === 'line' ? Math.max(1, Math.round(segLen(sd, 0) / 0.72)) : 0, i, r, t0, t1;
    function P(t, d, z) { var q = segPt(sd, t, d); return [q[0], q[1], z]; }
    function rijen(d0, z0, tel, st, over) {
      for (var i = 0; i < np; i++) for (var r = 0; r < tel; r++) { B.deel(sd, i / np, (i + 1) / np, d0 + r * st, d0 + (r + 1) * st, over ? z0 + (r - 1.2) * over : 0, z0 + (r + 1) * (over || sd.rise), r % 2 ? beton : b2); B.deel(sd, i / np, (i + 1) / np, d0 + r * st - 0.012, d0 + r * st + 0.05, z0 + (r + 1) * (over || sd.rise) - 0.05, z0 + (r + 1) * (over || sd.rise) + 0.004, licht); }
      for (var k = 13; k < n; k += 14) {
        for (r = 0; r < tel; r++) { var rs = over || sd.rise, t0 = k / n + 0.004, t1 = (k + 1) / n - 0.004; B.deel(sd, t0, t1, d0 + r * st, d0 + r * st + st * 0.5, z0 + r * rs, z0 + r * rs + rs * 0.5 + 0.02, licht); B.deel(sd, t0, t1, d0 + r * st, d0 + r * st + 0.045, z0 + r * rs + rs * 0.47, z0 + r * rs + rs * 0.5 + 0.03, '#d9bd52'); }
        /* leuning in het midden van de trap */
        var th = (k + 0.5) / n, rs2 = over || sd.rise, poort = !over && poorten(sd).some(function (q) { return q.k === k; }), van = poort ? 9.6 : 0.6;
        if (tel > van + 2 && !sd.behind) { H.staaf(P(th, d0 + van * st, z0 + van * rs2 + 1.05), P(th, d0 + (tel - 0.4) * st, z0 + (tel - 0.4) * rs2 + 1.05), 0.024, staal); for (r = Math.ceil(van); r < tel; r += 3) H.staaf(P(th, d0 + r * st + 0.2, z0 + r * rs2), P(th, d0 + r * st + 0.2, z0 + (r + 0.24) * rs2 + 1.05), 0.02, staal); }
      }
    }
    for (i = 0; i < np; i++) { B.deel(sd, i / np, (i + 1) / np, -0.12, 0.02, 0, top0 + 0.02, wand); B.deel(sd, i / np, (i + 1) / np, -0.13, 0.03, top0 + 0.01, top0 + 0.07, mengHex(wand, '#ffffff', 0.3)); }
    /* hek op de eerste rij */
    var ph = sd.type === 'arc' ? np : Math.max(2, Math.round(segLen(sd, 0) / 1.6)), hz = lay.small ? 0.42 : 0.5;
    for (i = 0; i < ph; i++) { H.staaf(P(i / ph, -0.04, top0 + 0.06), P(i / ph, -0.04, top0 + hz), 0.02, staal); H.staaf(P(i / ph, -0.04, top0 + hz), P((i + 1) / ph, -0.04, top0 + hz), 0.026, staal, 6); H.staaf(P(i / ph, -0.04, top0 + hz * 0.56), P((i + 1) / ph, -0.04, top0 + hz * 0.56), 0.012, staal, 4); }
    rijen(0, top0, sd.rows, sd.step);
    /* ingangen */
    poorten(sd).forEach(function (q) {
      var a = (q.k - 1) / q.n, b = (q.k + 2) / q.n, w = 0.09 / segLen(sd, 0), d0 = q.r * sd.step, d1 = d0 + 5 * sd.step, z0 = top0 + q.r * sd.rise, z1 = z0 + 5 * sd.rise;
      B.deel(sd, a, a + w * 2, d0 - 0.06, d1, z0, z1 + 0.03, licht); B.deel(sd, b - w * 2, b, d0 - 0.06, d1, z0, z1 + 0.03, licht); B.deel(sd, a, b, d0 - 0.06, d1, z1 - 0.28, z1 + 0.03, licht); B.deel(sd, a, b, d0 + 0.2, d1, z0, z1 - 0.2, '#0c0d10');
      PL.deel(sd, a + w * 2, b - w * 2, d0 + 0.17, d0 + 0.19, z0 + 0.02, z1 - 0.28, '#221d18'); PL.deel(sd, a + w * 5, b - w * 5, d0 + 0.05, d0 + 0.16, z1 - 0.34, z1 - 0.3, '#fff0cf');
      [[a, d0], [b, d0], [a, d1], [b, d1], [(a + b) / 2, d0]].forEach(function (p) { H.staaf(P(p[0], p[1], z1), P(p[0], p[1], z1 + 0.95), 0.022, staal); }); [0.95, 0.5].forEach(function (h) { H.staaf(P(a, d0, z1 + h), P(b, d0, z1 + h), 0.024, staal); H.staaf(P(a, d0, z1 + h), P(a, d1, z1 + h), 0.024, staal); H.staaf(P(b, d0, z1 + h), P(b, d1, z1 + h), 0.024, staal); });
    });
    var dT = sd.rows * sd.step, zT = top0 + sd.rows * sd.rise, dB = dT + 0.12, zB = zT + 1.02;
    for (i = 0; i < np; i++) { if (!sd.upper) { B.deel(sd, i / np, (i + 1) / np, dT, dT + 0.12, 0, zT + 0.95, wand); B.deel(sd, i / np, (i + 1) / np, dT - 0.02, dT + 0.14, zT + 0.95, zT + 1.02, mengHex(wand, '#ffffff', 0.35)); } }
    if (sd.upper) {
      for (i = 0; i < np; i++) {
        t0 = i / np; t1 = (i + 1) / np; B.deel(sd, t0, t1, dT, dT + 3, zT - 0.25, zT, b2); B.deel(sd, t0, t1, dT + 1.5, dT + 3, zT + 2.05, zT + 2.3, wand); B.deel(sd, t0, t1, dT + 1.42, dT + 1.56, zT + 2.2, zT + 3.2, wand);
        V.deel(sd, t0, t1, dT + 2.7, dT + 2.85, zT, zT + 2.1, '#ffd9a0'); GL.deel(sd, t0, t1, dT + 1.56, dT + 1.62, zT, zT + 2.1, '#bcd9ee');
      }
      /* de loges: tussenwanden, een toonbank en een lichtlijn */
      var nl = Math.max(2, Math.round(segLen(sd, dT + 2.1) / 3)); for (i = 0; i <= nl; i++) { t0 = i / nl; var ww = 0.05 / segLen(sd, dT + 2); if (sd.type === 'line') { B.deel(sd, clamp(t0 - ww, 0, 1), clamp(t0 + ww, 0.0001, 1), dT + 1.5, dT + 2.8, zT, zT + 2.1, wand); } H.staaf(P(t0, dT + 1.54, zT), P(t0, dT + 1.54, zT + 2.1), 0.03, '#23262c'); }
      for (i = 0; i < np; i++) { B.deel(sd, i / np, (i + 1) / np, dT + 1.62, dT + 1.86, zT + 0.92, zT + 0.98, '#6a4f38'); PL.deel(sd, i / np, (i + 1) / np, dT + 2.2, dT + 2.3, zT + 2.0, zT + 2.04, '#fff3d6'); H.staaf(P(i / np, dT + 1.46, zT + 3.62), P((i + 1) / np, dT + 1.46, zT + 3.62), 0.026, staal); }
      rijen(dT + 2.9, zT + 2.2, 11, sd.step, 0.48 * 1.15);
      var dU = dT + 2.9 + 11 * sd.step, zU = zT + 2.2 + 11 * 0.48 * 1.15; dB = dU + 0.2; zB = zU + 1.1;
      for (i = 0; i < np; i++) B.deel(sd, i / np, (i + 1) / np, dU, dU + 0.2, 0, zU + 1.1, wand);
      if (heeft(E, 'dakring')) for (i = 0; i < np; i++) {      /* overkapping boven de tweede ring */
        var dk = E.dakkleur || '#eceeea'; B.deel(sd, i / np, (i + 1) / np, dU - 8.5, dU + 1.5, zU + 4.1, zU + 4.45, dk); B.deel(sd, i / np, (i + 1) / np, dU - 8.7, dU - 8.4, zU + 3.7, zU + 4.6, mengHex(dk, '#000000', 0.18));
        var sp = sd.type === 'line' ? Math.max(3, Math.round(segLen(sd, dU) / 5.5)) : 1;
        for (var s = 0; s < sp; s++) { var ts = (i + (s + 0.5) / sp) / np, pt = segPt(sd, ts, dU), pv = segPt(sd, ts, dU - 8.4); H.staaf([pt[0], pt[1], zU], [pt[0], pt[1], zU + 4.2], 0.16, '#d5d8d6', 8); H.staaf([pt[0], pt[1], zU + 1.6], [pv[0], pv[1], zU + 4.0], 0.08, '#d5d8d6', 6); H.staaf([pt[0], pt[1], zU + 4.0], [pv[0], pv[1], zU + 4.0], 0.07, '#d5d8d6', 6); }
      }
    }
    /* de buitenkant: betonnen ribben, een lichte sokkel en een kleurband */
    if (E.outdoor) { var nr = sd.type === 'arc' ? np : Math.max(3, Math.round(segLen(sd, 0) / 3.6)); for (i = 0; i <= nr; i++) { t0 = i / nr; var wr = 0.16 / segLen(sd, dB); B.deel(sd, clamp(t0 - wr, 0, 1), clamp(t0 + wr, 0.0001, 1), dB, dB + 0.45, 0, zB - 0.4, beton); } for (i = 0; i < np; i++) { B.deel(sd, i / np, (i + 1) / np, dB, dB + 0.5, zB - 0.45, zB - 0.05, licht); B.deel(sd, i / np, (i + 1) / np, dB, dB + 0.55, 0, 0.35, b2); B.deel(sd, i / np, (i + 1) / np, dB, dB + 0.12, zB * 0.45, zB * 0.45 + 0.7, accHex(E)); } }
  });
  var bt = canvasTex('beton137', 512, 512, function (c, w) { c.fillStyle = '#f4f4f2'; c.fillRect(0, 0, w, w); c.drawImage(ruisDoek(256, 256, 9, 6, 6, '#6b655c', function (v) { return trap(0.42, 0.85, v) * 0.42; }), 0, 0, w, w); c.drawImage(ruisDoek(512, 512, 12, 60, 60, '#3c3a36', function (v) { return trap(0.5, 0.9, v) * 0.35; }), 0, 0, w, w); var r = mulberry(3); for (var i = 0; i < 26; i++) { var x = r() * w, gr = c.createLinearGradient(0, 0, 0, w * 0.6); gr.addColorStop(0, 'rgba(50,46,40,.16)'); gr.addColorStop(1, 'rgba(50,46,40,0)'); c.fillStyle = gr; c.fillRect(x, 0, 3 + r() * 12, w * 0.6); } });
  var m = B.klaar(new THREE.MeshLambertMaterial({ vertexColors: true, map: bt })); m.castShadow = m.receiveShadow = true; g.add(m);
  var hk = H.klaar(glim({ roughness: 0.35, metalness: 0.7 }, 0.9)); hk.castShadow = true; g.add(hk);
  if (!PL.leeg()) g.add(PL.klaar(new THREE.MeshBasicMaterial({ vertexColors: true })));
  if (!V.leeg()) { g.add(V.klaar(new THREE.MeshBasicMaterial({ vertexColors: true, color: isDonker(E) ? 0xb08a58 : 0x6a5a44 }))); g.add(GL.klaar(glim({ roughness: 0.06, transparent: true, opacity: 0.22, depthWrite: false }, 1.3))); }
  /* alle stoelen, ook de lege: een kuipje met gebogen rug op een stalen poot */
  var st = crowdSeats(E).stoelen, sk = E.stand === 'rainbow' ? '#5a5f68' : (E.stand || '#5f6a70'), SB2 = bouwer();
  function deeltje(w, h, d, x, y, z, rx, ry, kl) { SB2.geo(new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0)).setPosition(x, y, z), kl); }
  deeltje(0.42, 0.035, 0.38, 0, 0.42, -0.01, 0.06, 0, '#ffffff'); deeltje(0.42, 0.05, 0.05, 0, 0.405, -0.2, 0.5, 0, '#d8d8d8');
  deeltje(0.2, 0.42, 0.03, 0, 0.66, 0.235, 0.14, 0, '#ffffff'); deeltje(0.15, 0.4, 0.03, -0.165, 0.65, 0.205, 0.14, 0.42, '#f2f2f2'); deeltje(0.15, 0.4, 0.03, 0.165, 0.65, 0.205, 0.14, -0.42, '#f2f2f2'); deeltje(0.05, 0.42, 0.06, 0, 0.21, 0.12, 0, 0, '#4a4a4a');
  var im = new THREE.InstancedMesh(SB2.klaar().geometry, new THREE.MeshLambertMaterial({ vertexColors: true }), Math.max(1, st.length)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Yy = new THREE.Vector3(0, 1, 0), een = new THREE.Vector3(1, 1, 1), rn = mulberry(3), kl = new THREE.Color();
  im.count = st.length; st.forEach(function (s, i) { Q.setFromAxisAngle(Yy, Math.atan2(-s.face[0], s.face[1])); M.compose(T3([s.x, s.y, s.z]), Q, een); im.setMatrixAt(i, M); im.setColorAt(i, kl.set(sk).multiplyScalar(0.9 + rn() * 0.2)); }); im.frustumCulled = false; im.receiveShadow = true; g.add(im);
}
/* wie en wat er rond het veld staat: ballenkinderen, lijnrechters, fotografen en tv-camera's */
/* ---------- VERSIE 138: echte mensen rond het veld ----------
   Ballenkinderen, lijnrechters, cameramensen en fotografen zijn dezelfde 3D-mannen en -vrouwen als de spelers. Ze staan stil, dus we
   zetten het model één keer in zijn houding, laten weg wat je van op afstand niet ziet en voegen iedereen per materiaal samen. */
var RAND = { taak: null, groep: null, mat: {}, plek: [] };
/* hoe ver een punt van het bot van het bovenbeen zit, en in welke richting */
function beenBak(p, A0, A1, li) { var ab = A1.clone().sub(A0), t = p.clone().sub(A0).dot(ab) / ab.lengthSq(), as = A0.clone().lerp(A1, t), u = p.clone().sub(as); return { t: t, r: u.length() || 1, u: u, as: as, k: Math.floor((Math.atan2(u.z, u.x) / 6.2832 + 0.5) * 11.999), rij: li + clamp(Math.round(t * 10), 5, 8) }; }
/* lange broek: de wijde short sluit onderaan aan op het been en beweegt daar met het bovenbeen mee */
function pasPijp(D, i, p, bb, dik, namen) {
  var N = D.p.length / 3, k; if (!D.pl) { D.pl = new Float32Array(N * 3); D.sil = new Uint16Array(N * 4); D.swl = new Float32Array(N * 4); }
  var li = bb.LeftUpLeg.distanceTo(p) < bb.RightUpLeg.distanceTo(p) ? 'Left' : 'Right', q = beenBak(p, bb[li + 'UpLeg'], bb[li + 'Leg'], li), mee = clamp((q.t + 0.05) / 0.5, 0, 1), wil = (dik[q.rij] ? dik[q.rij][q.k] : 0.09) + 0.013;
  if (wil > q.r && q.t < 0.4) wil = q.r; q.as.addScaledVector(q.u, 1 + (wil / q.r - 1) * mee); D.pl[i * 3] = q.as.x; D.pl[i * 3 + 1] = q.as.y; D.pl[i * 3 + 2] = q.as.z;
  for (k = 0; k < 4; k++) { D.sil[i * 4 + k] = D.si[i * 4 + k]; D.swl[i * 4 + k] = D.sw[i * 4 + k] * (1 - mee); }
  if (mee) { var kl = 0; for (k = 1; k < 4; k++) if (D.swl[i * 4 + k] < D.swl[i * 4 + kl]) kl = k; var kwijt = D.swl[i * 4 + kl]; D.sil[i * 4 + kl] = namen.indexOf(li + 'UpLeg'); D.swl[i * 4 + kl] = mee + kwijt; }
}
/* het vrouwenmodel heeft een rokje: voor een lange broek nemen we de broek van het mannenmodel, bot per bot op haar maat gezet */
function leenBroek(M, V) {
  if (M.leen) return M.leen; var rok = mensDelen(M).filter(function (d) { return d.soort === 'broek'; })[0], uit = []; if (!rok) return null;
  mensDelen(V).forEach(function (d) {
    if (d.soort !== 'broek' && d.soort !== 'band') return; var N = d.p.length / 3, D = { geo: rok.geo, soort: d.soort, naam: d.naam, mat: d.mat, p: new Float32Array(N * 3), n: d.n, u: d.u, si: new Uint16Array(N * 4), sw: d.sw, h: d.h, stuk: d.stuk }, p = new THREE.Vector3(), q = new THREE.Vector3(), som = new THREE.Vector3();
    var naar = d.namen.map(function (n) { return rok.namen.indexOf(n); }), mt = d.namen.map(function (n, i) { return naar[i] < 0 ? null : rok.inv[naar[i]].clone().invert().multiply(d.inv[i]); }), hip = d.namen.indexOf('Hips');
    for (var i = 0; i < N; i++) {
      p.fromArray(d.p, i * 3); som.set(0, 0, 0); for (var k = 0; k < 4; k++) { var b = d.si[i * 4 + k], w = d.sw[i * 4 + k]; if (!mt[b]) b = hip; D.si[i * 4 + k] = naar[b]; if (w) som.addScaledVector(q.copy(p).applyMatrix4(mt[b]), w); }
      som.toArray(D.p, i * 3); pasPijp(D, i, som, rok.bb, M.dik, rok.namen);
    }
    uit.push(D);
  });
  return (M.leen = uit);
}
function mensDelen(M) {
  if (M.delen) return M.delen;
  var sc = 1.84 / M.height, uit = [], v = new THREE.Vector3(), n = new THREE.Vector3(), bp = {}; M.gltf.scene.updateMatrixWorld(true);
  function kort(b) { return b.name.replace(/^mixamorig[:_]?/, '').split(/[:_]/).pop(); }
  M.gltf.scene.traverse(function (o) { if (o.isBone) bp[kort(o)] = wpos(o); });
  function langs(p, a, b) { a = bp[a]; b = bp[b]; if (!a || !b) return 0; var ab = b.clone().sub(a); return p.clone().sub(a).dot(ab) / Math.max(1e-9, ab.lengthSq()); }
  /* hoe dik de benen zijn, per hoogte (t = 0,4 tot 0,8 van de dij) en per richting: daar sluit de lange broek op aan */
  var dik = M.dik = {};
  M.gltf.scene.traverse(function (o) {
    if (!o.isSkinnedMesh || !/^skin$/i.test(o.material.name || '')) return; var bb = {}, p = new THREE.Vector3(), pa = o.geometry.attributes.position;
    o.skeleton.bones.forEach(function (b, i) { bb[kort(b)] = new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[i].clone().invert()); });
    for (var i = 0; i < pa.count; i++) { p.fromBufferAttribute(pa, i).applyMatrix4(o.bindMatrix); ['Left', 'Right'].forEach(function (li) { var A0 = bb[li + 'UpLeg'], A1 = bb[li + 'Leg']; if ((p.x > 0) !== (A0.x > 0)) return; var q = beenBak(p, A0, A1, li); if (q.t < 0.42 || q.t > 0.85 || q.r > 0.16) return; var l = dik[q.rij] || (dik[q.rij] = new Float32Array(12)); l[q.k] = Math.max(l[q.k], q.r); }); }
    Object.keys(dik).forEach(function (k) { var l = dik[k], h = Array.prototype.slice.call(l); for (var i = 0; i < 12; i++) if (!h[i]) { for (var d = 1; d < 7; d++) { var a = h[(i + d) % 12], b = h[(i + 12 - d) % 12]; if (a || b) { l[i] = a && b ? (a + b) / 2 : a || b; break; } } } });
  });
  M.gltf.scene.traverse(function (o) {
    if (!o.isSkinnedMesh) return; var nm = o.material.name || '', geo = o.geometry, pa = geo.attributes.position, na = geo.attributes.normal, ua = geo.attributes.uv, ia = geo.attributes.skinIndex, wa = geo.attributes.skinWeight;
    if (!nm || /mouth|teeth|tongue|eyelash|laces|jersey number|skin details|drawstring|stitching/i.test(nm)) return;
    var soort = /^skin$/i.test(nm) ? 'huid' : /^eyes$/i.test(nm) ? 'ogen' : /eyebrow/i.test(nm) ? 'wenk' : /hair|buzz|braid|afro|cornrow|mohawk/i.test(nm) ? 'haar' : /collar|cuffs/i.test(nm) ? 'boord' : /leather/i.test(nm) ? 'schoen' : /midsole|outsole/i.test(nm) ? 'zool' : /waistband/i.test(nm) ? 'band' : /shorts fabric|skirt$|legging|pants/i.test(nm) ? 'broek' : 'shirt';
    var N = pa.count, D = { geo: geo, soort: soort, naam: nm, mat: o.material, p: new Float32Array(N * 3), n: new Float32Array(N * 3), u: ua ? new Float32Array(N * 2) : null, si: new Uint16Array(N * 4), sw: new Float32Array(N * 4), h: new Float32Array(N), stuk: {} };
    /* gewrichten in de maten van het model zelf: daarmee snijden we mouwen, kraag en polsen recht af */
    var bb = {}; o.skeleton.bones.forEach(function (b, i) { bb[kort(b)] = new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[i].clone().invert()); });
    function stuk(p, a, b) { a = bb[a]; b = bb[b]; if (!a || !b) return 0; var ab = b.clone().sub(a); return p.clone().sub(a).dot(ab) / Math.max(1e-9, ab.lengthSq()); }
    function snij(p, a, b, t) { var q = stuk(p, a, b), ab = bb[b].clone().sub(bb[a]); if (Math.abs(q - t) * ab.length() < 0.0085) p.addScaledVector(ab, t - q); return stuk(p, a, b) > t; }
    var namen = o.skeleton.bones.map(kort), streek = new Uint8Array(N), rij = new Uint32Array(N), cel = {}, nb = new THREE.Matrix3().getNormalMatrix(o.bindMatrix), i, k; o.skeleton.update();
    for (i = 0; i < N; i++) {
      v.fromBufferAttribute(pa, i).applyMatrix4(o.bindMatrix); var p0 = v.clone();
      n.fromBufferAttribute(na, i).applyMatrix3(nb).normalize(); D.n[i * 3] = n.x; D.n[i * 3 + 1] = n.y; D.n[i * 3 + 2] = n.z;
      if (ua) { D.u[i * 2] = ua.getX(i); D.u[i * 2 + 1] = ua.getY(i); }
      var som = 0, best = 0, bw = -1; for (k = 0; k < 4; k++) { var w = comp4(wa, i, k), b = comp4(ia, i, k); D.si[i * 4 + k] = b; D.sw[i * 4 + k] = w; som += w; if (w > bw) { bw = w; best = b; } } for (k = 0; k < 4; k++) D.sw[i * 4 + k] /= som || 1;
      v.fromBufferAttribute(pa, i); o.boneTransform(i, v); v.applyMatrix4(o.matrixWorld);
      var q = namen[best] || '', zij = /^Left/.test(q) ? 'Left' : 'Right', r = 0, maat = 0.015, al = bb[zij + 'Arm'];
      /* streken van de huid: 1 = bovenlijf en mouw, 2 = rest van de arm, 3 = benen, 4 = hand, 5 = hoofd */
      if (/^Head|Eye|Jaw/.test(q)) { r = 5; maat = 0.0055; } else if (/Hand/.test(q)) { r = 4; maat = 0.007; } else if (/ForeArm$/.test(q)) r = 2; else if (/Arm$/.test(q)) r = 2; else if (/Leg$|^Hips/.test(q)) r = 3; else if (/Foot|Toe/.test(q)) maat = 0.012; else r = 1;
      if (soort === 'huid' && al) {
        if (/Arm$|Shoulder$/.test(q)) r = snij(p0, zij + 'Arm', zij + 'ForeArm', 0.55) ? 2 : 1;
        if (/ForeArm$|Hand$/.test(q)) r = snij(p0, zij + 'ForeArm', zij + 'Hand', 0.93) ? 4 : 2;
        if (/^Neck|^Head$|^Spine|Shoulder$/.test(q) && r !== 2) r = snij(p0, 'Neck', 'Head', M.g === 'v' ? 0.12 : 0.02) ? 5 : 1;

      }
      D.p[i * 3] = p0.x; D.p[i * 3 + 1] = p0.y; D.p[i * 3 + 2] = p0.z;
      streek[i] = r; D.h[i] = (v.y - M.footY) * sc;
      if (soort === 'broek') {   /* lange broek: de wijde short of het rokje sluit aan op de benen */
        pasPijp(D, i, p0, bb, M.dik, namen);
      }
      /* punten die heel dicht bij elkaar liggen worden één punt: tot drie keer lichter, van op een paar meter zie je het niet */
      if (soort === 'haar' || soort === 'ogen' || soort === 'wenk') { rij[i] = i; continue; }
      maat /= sc; var sl = Math.round(v.x / maat) + ',' + Math.round(v.y / maat) + ',' + Math.round(v.z / maat) + ',' + r + ',' + (ua ? Math.floor(D.u[i * 2] * 14) + ',' + Math.floor(D.u[i * 2 + 1] * 14) : '') + ',' + (n.x > 0 ? 1 : 0) + (n.z > 0 ? 1 : 0);
      if (cel[sl] == null) cel[sl] = i; rij[i] = cel[sl];
    }
    D.namen = namen; D.bb = bb; D.inv = o.skeleton.boneInverses;
    var ix = geo.index, L = {}, plek = {};
    for (i = 0; i < ix.count; i += 3) {
      var a = rij[ix.getX(i)], b2 = rij[ix.getX(i + 1)], c = rij[ix.getX(i + 2)]; if (a === b2 || b2 === c || a === c) continue;
      var s = soort !== 'huid' ? 0 : streek[b2] === streek[c] ? streek[b2] : streek[a], l = L[s] || (L[s] = { v: [], i: [] }), pl = plek[s] || (plek[s] = {});
      [a, b2, c].forEach(function (x) { if (pl[x] == null) { pl[x] = l.v.length; l.v.push(x); } l.i.push(pl[x]); });
    }
    D.stuk = L; uit.push(D);
  });
  return (M.delen = uit);
}
/* elk materiaal bestaat maar één keer; de kleur van shirt, huid en haar zit in de punten */
function randMat(id, D) {
  var sl = D ? id + D.naam : id, m = RAND.mat[sl]; if (m) return m;
  if (id === 'effen') m = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
  else { m = D.mat.clone(); if (D.soort === 'haar' || D.soort === 'wenk') m.map = lightHairMap(m.map); m.metalness = 0; }
  m.color.set('#ffffff'); m.vertexColors = true; m.needsUpdate = true; return (RAND.mat[sl] = m);
}
/* de houding: T zet een plek in het assenstelsel van die persoon (x, y, hoogte; -y is vooruit) om naar de wereld */
function randHouding(H, o) {
  var B = H.B, F = new THREE.Vector3(Math.sin(o.hoek), 0, Math.cos(o.hoek)), Up = new THREE.Vector3(0, 1, 0), R = new THREE.Vector3().crossVectors(F, Up).normalize(), r = o.r;
  function naar(x, y, z) { return T3([o.x, o.y, o.z]).addScaledVector(R, -x).addScaledVector(F, -y).addScaledVector(Up, z); }
  function richt(bot, kind, d) { rotBoneWorld(bot, new THREE.Quaternion().setFromUnitVectors(wpos(kind).sub(wpos(bot)).normalize(), d.normalize())); }
  function kant(s, f, u) { return R.clone().multiplyScalar(s).addScaledVector(F, f).addScaledVector(Up, u); }
  function draai(b, as, h) { if (b) rotBoneWorld(b, new THREE.Quaternion().setFromAxisAngle(as, h)); }
  function buig(h) { draai(B.spine0, R, -h * 0.4); draai(B.spine1, R, -h * 0.35); draai(B.spine2, R, -h * 0.25); }
  function arm(s, doel, pool) { var k = s < 0 ? 'l' : 'r'; ikArm(B[k + 'Arm'], B[k + 'Fore'], B[k + 'Hand'], doel, pool); }
  function been(s, dij, scheen, voet) { var k = s < 0 ? 'l' : 'r'; richt(B[k + 'Up'], B[k + 'Leg'], dij); richt(B[k + 'Leg'], B[k + 'Foot'], scheen); if (voet && B[k + 'Toe']) richt(B[k + 'Foot'], B[k + 'Toe'], voet); }
  H.g.position.copy(T3([o.x, o.y, o.z])); H.g.rotation.set(0, o.hoek, 0);
  restPose(H); if (H.act.walk) H.act.walk.setEffectiveWeight(0); if (H.act.run) H.act.run.setEffectiveWeight(0); if (H.act.idle) H.act.idle.setEffectiveWeight(1); H.mixer.setTime(r * 4);
  applyBody(H, Object.assign({}, bodyOf(o.av), { h: o.lang })); H.g.updateMatrixWorld(true);
  var vuist = 0.35, plat = F.clone().addScaledVector(Up, -0.25);
  if (o.pose === 'zit') {
    H.g.position.y += 0.53 - wpos(B.hips).y; H.g.updateMatrixWorld(true); buig(0.12);
    [-1, 1].forEach(function (s) { been(s, kant(s * 0.2, 0.97, 0.02), kant(s * 0.03, 0.06, -1), plat.clone().addScaledVector(R, s * 0.15)); });
    /* de camera aan het oog: rechterhand aan het huis, linkerhand onder de lens */
    arm(1, naar(-0.115, -0.15, 1.06), kant(0.7, 0.1, -0.7)); arm(-1, naar(0.045, -0.3, 1.0), kant(-0.35, 0.2, -0.9)); vuist = 0.6;
  } else if (o.pose === 'knie') {
    been(1, kant(0.12, 0.98, -0.06), kant(0, -0.04, -1), plat); been(-1, kant(-0.05, -0.02, -1), kant(0, -1, -0.03), kant(0, -0.35, -1)); buig(0.16);
    var kn = wpos(B.rLeg); arm(1, kn.clone().add(kant(0.02, -0.07, 0.075)), kant(0.8, -0.4, -0.3)); arm(-1, kn.clone().add(kant(-0.07, -0.13, 0.1)), kant(-0.8, -0.3, -0.3));
  } else if (o.pose === 'buk') {
    [-1, 1].forEach(function (s) { been(s, kant(s * 0.22, 0.42, -0.88), kant(s * 0.02, -0.3, -0.95), plat.clone().addScaledVector(R, s * 0.25)); }); draai(B.hips, R, -0.32);
    [-1, 1].forEach(function (s) { been(s, kant(s * 0.22, 0.42, -0.88), kant(s * 0.02, -0.3, -0.95), plat.clone().addScaledVector(R, s * 0.25)); }); buig(0.5); draai(B.neck, R, 0.4); draai(B.head, R, 0.25);
    [-1, 1].forEach(function (s) { arm(s, wpos(B[(s < 0 ? 'l' : 'r') + 'Leg']).add(kant(s * 0.03, 0.02, 0.12)), kant(s, -0.3, 0)); });
  } else {
    [-1, 1].forEach(function (s) { been(s, kant(s * (0.09 + r * 0.05), 0.02, -1), kant(s * 0.03, -0.03, -1), plat.clone().addScaledVector(R, s * 0.3)); });
    if (o.pose === 'camera') { arm(-1, naar(0.2, -0.2, 1.08), kant(-0.7, -0.5, -0.5)); arm(1, naar(-0.16, -0.27, 1.38), kant(0.6, -0.1, -0.8)); buig(0.06); vuist = 0.6; }
    else if (o.pose === 'rug') { var he = wpos(B.hips); arm(1, he.clone().add(kant(0.03, -0.175, 0.07)), kant(0.9, -0.6, 0)); arm(-1, he.clone().add(kant(-0.03, -0.19, 0.03)), kant(-0.9, -0.6, 0)); vuist = 0.45; }
    else if (o.pose === 'voor') { var h2 = wpos(B.hips); arm(1, h2.clone().add(kant(0.035, 0.2, 0.0)), kant(0.9, -0.5, 0)); arm(-1, h2.clone().add(kant(-0.03, 0.215, 0.03)), kant(-0.9, -0.5, 0)); }
    else [-1, 1].forEach(function (s) { var sh = wpos(B[(s < 0 ? 'l' : 'r') + 'Arm']); arm(s, sh.add(kant(s * 0.1, 0.05, -0.53 * o.lang / 184)), kant(s * 0.5, -1, 0)); });
  }
  draai(B.head, Up, (r - 0.5) * (o.pose === 'zit' || o.pose === 'camera' ? 0 : 0.5));
  ['L', 'R'].forEach(function (k) { if (H.fing[k]) { try { zetVingers(H.fing[k], handFrame(H.fing[k]), vingerStand(vuist)); } catch (e) {} } });
  H.g.updateMatrixWorld(true);
}
/* één persoon: model in zijn houding, elk punt uitgerekend, kleren ingekleurd */
function randMens(o, emmers) {
  var M = PLAYERS3D[o.model], H = M.pop, D = mensDelen(M), v = new THREE.Vector3(), stukken = [], laag = 9;
  if (!H) { H = M.pop = makeRigged(o.av); G3.scene.remove(H.g); if (H.cloth) G3.scene.remove(H.cloth.g); }
  randHouding(H, o); var meshes = {}; H.model.traverse(function (q) { if (q.isSkinnedMesh && q.material.name) meshes[q.geometry.uuid] = q; });
  function bij(id, d, st, kl, dik, uv, lang) {
    var q = meshes[d.geo.uuid]; if (!q || !st) return; if (!q.verver) { q.skeleton.update(); q.verver = true; }
    var n = st.v.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), bm = q.skeleton.boneMatrices, u = uv || d.u, dp = lang ? d.pl : d.p, si = lang ? d.sil : d.si, sw = lang ? d.swl : d.sw;
    for (var i = 0; i < n; i++) {
      var j = st.v[i], x = dp[j * 3], y = dp[j * 3 + 1], z = dp[j * 3 + 2], a = d.n[j * 3], b = d.n[j * 3 + 1], c = d.n[j * 3 + 2], X = 0, Y = 0, Z = 0, A = 0, Bb = 0, C = 0;
      for (var k = 0; k < 4; k++) { var w = sw[j * 4 + k]; if (!w) continue; var m = si[j * 4 + k] * 16; X += w * (bm[m] * x + bm[m + 4] * y + bm[m + 8] * z + bm[m + 12]); Y += w * (bm[m + 1] * x + bm[m + 5] * y + bm[m + 9] * z + bm[m + 13]); Z += w * (bm[m + 2] * x + bm[m + 6] * y + bm[m + 10] * z + bm[m + 14]); A += w * (bm[m] * a + bm[m + 4] * b + bm[m + 8] * c); Bb += w * (bm[m + 1] * a + bm[m + 5] * b + bm[m + 9] * c); C += w * (bm[m + 2] * a + bm[m + 6] * b + bm[m + 10] * c); }
      var l = Math.hypot(A, Bb, C) || 1, e = dik ? dik(d.h[j]) : 0; A /= l; Bb /= l; C /= l; X += A * e; Y += Bb * e; Z += C * e;
      P[i * 3] = X; P[i * 3 + 1] = Y; P[i * 3 + 2] = Z; N[i * 3] = A; N[i * 3 + 1] = Bb; N[i * 3 + 2] = C; if (u) { U[i * 2] = u[j * 2]; U[i * 2 + 1] = u[j * 2 + 1]; } if (Y < laag) laag = Y;
    }
    stukken.push([id === 'effen' ? id : o.model + d.naam, id === 'effen' ? randMat(id) : randMat(o.model, d), { P: P, N: N, U: U, I: st.i, k: new THREE.Color(kl) }]);
  }
  var tint = SKIN_TINT[M.dark ? 'donker' : 'licht'][o.av.skin] || '#ffffff', haar = AVC.hairCol[o.av.hairCol] || '#5a3a22', vrouw = M.g === 'v';
  var leen = vrouw && o.pijp && PLAYERS3D[o.man] && PLAYERS3D[o.man].ready ? leenBroek(M, PLAYERS3D[o.man]) : null; if (leen) D = D.filter(function (d) { return d.soort !== 'broek' && d.soort !== 'band'; }).concat(leen);
  D.forEach(function (d) {
    var s = d.stuk;
    if (d.soort === 'huid') {
      [0, 4, 5].forEach(function (k) { bij('', d, s[k], tint); });
      if (vrouw || o.lange) bij('effen', d, s[1], o.shirt, function () { return 0.006; }); else bij('', d, s[1], tint);
      if (o.lange) bij('effen', d, s[2], o.shirt, function () { return 0.009; }); else bij('', d, s[2], tint);
      if (o.pijp) bij('effen', d, s[3], o.broek, function (h) { return 0.012 + 0.014 * clamp((0.6 - h) / 0.5, 0, 1); }); else bij('', d, s[3], tint);
    } else if (d.soort === 'haar' || d.soort === 'wenk') bij('', d, s[0], haar); else if (d.soort === 'ogen') bij('', d, s[0], '#ffffff');
    else if (d.soort === 'shirt') bij('effen', d, s[0], o.shirt);
    else if (d.soort === 'broek') bij('effen', d, s[0], o.broek, null, null, o.pijp);
    else if (d.soort === 'schoen') bij('', d, s[0], o.schoen); else bij('effen', d, s[0], d.soort === 'boord' ? o.boord : d.soort === 'band' ? o.broek : '#e9e9e6', null, null, !!d.pl);
  });
  Object.keys(meshes).forEach(function (k) { meshes[k].verver = false; });
  var hp = o.pet && H.kl ? SwingKleding.haal(H.kl, 'extra', 'pet', '#ffffff') : null;
  if (hp) [hp.d[0]].forEach(function (q) {
    var g = q[0].clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(H.B.head.matrixWorld, H.kl.inv.Head)), n = g.attributes.position.count;
    stukken.push(['effen', randMat('effen'), { P: g.attributes.position.array, N: g.attributes.normal.array, U: new Float32Array(n * 2), I: g.index.array, k: new THREE.Color(o.pet) }]);
  });
  /* de voeten (of de knie) staan precies op de grond */
  var zak = o.pose === 'zit' ? 0 : o.z + 0.004 - laag; stukken.forEach(function (q) { if (zak) for (var i = 1; i < q[2].P.length; i += 3) q[2].P[i] += zak; (emmers[q[0]] || (emmers[q[0]] = { m: q[1], l: [] })).l.push(q[2]); });
}
function randSamen(emmers) {
  var g = new THREE.Group();
  Object.keys(emmers).forEach(function (sl) {
    var l = emmers[sl].l, n = 0, ni = 0; l.forEach(function (s) { n += s.P.length / 3; ni += s.I.length; });
    var P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3), I = new Uint32Array(ni), a = 0, b = 0;
    l.forEach(function (s) { P.set(s.P, a * 3); N.set(s.N, a * 3); U.set(s.U, a * 2); var m = s.P.length / 3, i; for (i = 0; i < m; i++) { C[(a + i) * 3] = s.k.r; C[(a + i) * 3 + 1] = s.k.g; C[(a + i) * 3 + 2] = s.k.b; } for (i = 0; i < s.I.length; i++) I[b + i] = s.I[i] + a; a += m; b += s.I.length; });
    var ge = new THREE.BufferGeometry(); [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]].forEach(function (q) { ge.setAttribute(q[0], new THREE.BufferAttribute(q[1], q[2])); }); ge.setIndex(new THREE.BufferAttribute(I, 1));
    var me = new THREE.Mesh(ge, emmers[sl].m); me.castShadow = me.receiveShadow = true; g.add(me);
  });
  return g;
}
function randWeg() { if (RAND.groep) { if (RAND.groep.parent) RAND.groep.parent.remove(RAND.groep); RAND.groep.traverse(function (o) { if (o.isMesh) o.geometry.dispose(); }); RAND.groep = null; } RAND.taak = null; }
/* per beeld één persoon, zodat er niets hapert; pas als iedereen klaar is wisselen we de eenvoudige figuren om */
function randWerk(now) {
  var T = RAND.taak; if (!T || T.stad !== G3.stad) return;
  if (!T.modellen) {
    var klaar = Object.keys(PLAYERS3D).filter(function (k) { return PLAYERS3D[k].ready; }), bezig = Object.keys(PLAYERS3D).some(function (k) { return PLAYERS3D[k].loading && !PLAYERS3D[k].ready; });
    function van(g) { return klaar.filter(function (k) { return PLAYERS3D[k].g === g; }); }
    if (bezig) return;
    /* er moeten altijd mannen én vrouwen zijn: ontbreekt er één, dan halen we dat model nog op */
    var mist = ['m', 'v'].filter(function (g) { return !van(g).length && !PLAYERS3D[g + '_licht'].failed; })[0];
    if (mist) { loadModel(mist + '_licht'); return; }
    if (!klaar.length) return; T.modellen = { m: van('m'), v: van('v') };
  }
  if (T.i < T.lijst.length) {
    var o = T.lijst[T.i++], k = T.modellen[o.g].length ? T.modellen[o.g] : T.modellen[o.g === 'm' ? 'v' : 'm'], id = k[Math.floor(o.r * 7.9) % k.length], M = PLAYERS3D[id]; o.model = id; o.man = T.modellen.m[0];
    o.av = { gender: M.g, skin: M.dark ? 's3' : ['s0', 's1', 's2'][Math.floor(o.r * 13) % 3], hair: 'eigen', hairCol: M.dark ? 'zwart' : ['bruin', 'blond', 'zwart', 'bruin'][Math.floor(o.r * 29) % 4] };
    o.lang = o.kind ? (M.g === 'v' ? 160 : 166) + o.r * 6 : o.pose === 'zit' ? 176 : (M.g === 'v' ? 170 : 181) + (o.r - 0.5) * 8;
    try { randMens(o, T.emmers); } catch (e) { RAND.taak = null; if (window.console) console.warn('SwingLab: mensen rond het veld', e); } return;
  }
  /* tijdens een rally niet: het achtergrondbeeld opnieuw maken duurt even */
  if (S.phase === 'play' && !S.tour && balls.length && !window.SWINGLAB_VRIJ) return;
  RAND.groep = randSamen(T.emmers); RAND.groep.userData.rand = true; G3.stad.add(RAND.groep); if (T.pop) T.pop.visible = false; RAND.taak = null; envCache.key = ''; if (G3.zon2) G3.zon2.shadow.needsUpdate = true; modelRust = Math.max(modelRust, now + 1200);
}
function bouwRandfiguren(g, E, hw, L) {
  var B = bouwer(), Z = bouwer(), Me = bouwer(), Li = bouwer(), alle = [B, Z, Me, Li], rnd = mulberry(hashStr(E.venue + 'rand')), HAAR = ['#1e1713', '#3a281c', '#6a4a2c', '#b08a52', '#14110f'];
  RAND.plek = [];   /* versie 262: x, y, halve breedte en hoeveel dichter bij de camera het vlak staat (zie bakRand) */
  function zet(x, y, tx, ty, br, vr) { RAND.plek.push([x, y, br || 0.6, vr || 0.3]); hier = [x, y, Math.atan2(tx - x, -(ty - y))]; var m = new THREE.Matrix4().makeRotationY(hier[2]); m.setPosition(T3([x, y, 0])); alle.forEach(function (b) { b.basis = m; }); }
  var lijst = [], nr = Math.floor(rnd() * 2), Doek = bouwer(), hier = [0, 0, 0]; alle.push(Doek);
  /* p: plaats in het huidige assenstelsel; -y is vooruit. e = { pose, kind, lange, pijp, logo } voor de echte 3D-mens (randMens) */
  function mens(pose, p, k, o, e) {
    var h = hier[2], w, q = T3(p).applyMatrix4(B.basis); w = [q.x, -q.z, q.y]; nr++;
    lijst.push(Object.assign({ x: w[0], y: w[1], z: w[2], hoek: h, g: nr % 2 ? 'v' : 'm', r: rnd(), pose: pose, shirt: k.shirt, broek: k.broek, boord: k.boord || mengHex(k.shirt, '#ffffff', 0.25), schoen: k.schoen || '#f1f1ee', pet: o[1] === 2 ? (k.pet || k.shirt) : null }, e || {}));
    B.geo(mensKleur(pose, Object.assign({ huid: SKIN[Math.floor(rnd() * 5)], haar: HAAR[Math.floor(rnd() * 5)] }, k), o), new THREE.Matrix4().makeRotationY(Math.PI).setPosition(T3(p)), '#ffffff'); }
  function buisje(a, b, r, kl, n) { Z.staaf(a, b, r, kl, n || 14); Z.geo(new THREE.CircleGeometry(r, n || 14), new THREE.Matrix4().setPosition(T3([b[0], b[1] - 0.0005, b[2]])), '#0a0c10'); }
  function lens(y0, z, l, r, wit) { buisje([0, y0, z], [0, y0 - l * 0.7, z], r * 0.86, wit ? '#e9e7e0' : '#17191d'); buisje([0, y0 - l * 0.7, z], [0, y0 - l, z], r, '#111317'); Z.geo(new THREE.SphereGeometry(r * 0.8, 12, 6, 0, 6.2832, 0, 1), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(T3([0, y0 - l + r * 0.45, z])), '#2a3e66'); }
  function camera(x, y, tx, ty) {
    zet(x, y, tx, ty, 1.35, 0.7);
    [0.5, 2.6, 4.7].forEach(function (a) { var ex = Math.cos(a) * 0.5, ey = Math.sin(a) * 0.5; Me.staaf([ex, ey, 0.04], [ex * 0.12, ey * 0.12, 1.12], 0.018, '#3a3e45', 8); Me.staaf([ex, ey, 0.1], [0, 0, 0.16], 0.01, '#6d737b', 6); Z.draai([[0, 0], [0, 0.05], [0.03, 0.05], [0.045, 0]], [ex, ey, 0], '#111317', 12); });
    Z.draai([[0, 0], [0, 0.075], [0.06, 0.085], [0.14, 0.05], [0.18, 0.05], [0.18, 0]], [0, 0, 1.1], '#1b1e23', 16);
    Z.rond(0.2, 0.25, 0.5, 0.035, [0, 0.06, 1.43], '#1d2025', null, 3); Z.rond(0.21, 0.13, 0.24, 0.03, [0, 0.38, 1.42], '#131519'); lens(-0.19, 1.43, 0.36, 0.085, false); Z.rond(0.26, 0.2, 0.09, 0.02, [0, -0.55, 1.43], '#0f1114');
    Me.buis([[0, -0.1, 1.55], [0, -0.08, 1.64], [0, 0.2, 1.64], [0, 0.22, 1.55]], 0.014, '#2a2d33', 8, 0.3); Z.rond(0.13, 0.1, 0.2, 0.02, [-0.17, -0.02, 1.54], '#15171b'); Li.doos(0.1, 0.07, 0.004, [-0.17, 0.084, 1.54], '#7fb2e6'); Me.staaf([0.06, 0.08, 1.24], [0.2, 0.55, 1.02], 0.012, '#2a2d33', 8); Li.doos(0.03, 0.03, 0.02, [0.06, -0.2, 1.57], '#ff3b30');
    Z.buis([[0, 0.3, 1.3], [0.15, 0.5, 0.5], [0.3, 0.8, 0.02], [0.2, 1.3, 0.015]], 0.012, '#101215', 6, 0.5);
    mens('staan', [0.02, 0.62, 0], { shirt: '#23262d', broek: '#1a1c21', pet: '#16181c' }, [2, 2, 1, 0], { pose: 'camera', pijp: true, schoen: '#2a2c31' });
  }
  function fotograaf(x, y, k) {
    zet(x, y, 0, L / 2 + (rnd() - 0.5) * 4, 0.85, 0.35); Z.draai([[0, 0], [0, 0.17], [0.03, 0.17], [0.05, 0.035], [0.36, 0.035], [0.38, 0.17], [0.42, 0.17], [0.43, 0]], [0, 0, 0], '#1a1d22', 16);
    mens('zit', [0, 0, 0], { shirt: k[0], broek: k[1], schoen: '#2a2c31' }, [4, k[2], 1, 0], { lange: true, pijp: true });
    /* de camera voor het oog: huis, zoeker en een lange witte lens */
    Z.rond(0.15, 0.105, 0.075, 0.02, [0, -0.21, 1.12], '#111317'); Z.rond(0.06, 0.04, 0.06, 0.012, [0, -0.2, 1.185], '#111317'); lens(-0.24, 1.115, 0.34, 0.05, true); Me.staaf([0, -0.4, 0.02], [0, -0.4, 1.06], 0.011, '#8d939b', 8);
    Z.rond(0.36, 0.26, 0.2, 0.05, [0.45, 0.05, 0.13], '#22252b'); Z.buis([[0.32, 0.05, 0.25], [0.45, 0.05, 0.36], [0.58, 0.05, 0.25]], 0.01, '#101215', 6, 0.4);
  }
  var kind = E.accent && !/^#f/i.test(E.accent) ? E.accent : SPORT_HEX[S.sport], ver = L + (S.sport === 'padel' ? 3.6 : 4.7), kk = { shirt: kind, broek: '#1c2435', pet: '#f2f2ef' }, wedstrijd = E.iconic === 'wimbledon' ? { shirt: '#2c3f73', broek: '#eeece4', pet: '#2c3f73' } : { shirt: '#26365a', broek: '#c9c1ae', pet: '#26365a' };
  var kind1 = { pose: 'rug', kind: true }, rechter = { lange: true, pijp: true };
  zet(-hw - 2.6, ver, 0, 0); mens('staan', [0, 0, 0], kk, [1, 2, 0, 0], kind1); zet(hw + 2.6, ver, 0, 0); mens('staan', [0, 0, 0], kk, [1, 1, 0, 0], kind1);
  if (S.sport !== 'padel') { zet(-hw - 0.95, L / 2 - 0.35, 0, L / 2 - 0.35); mens('knie', [0, 0, 0], kk, [1, 2, 0, 0], { kind: true }); zet(-hw - 3.7, -3, 0, 6); mens('staan', [0, 0, 0], kk, [1, 0, 0, 0], kind1); zet(hw + 3.7, -3, 0, 6); mens('staan', [0, 0, 0], kk, [1, 2, 0, 0], kind1); }
  if (S.sport === 'tennis') [[-4.1, 0, 'buk'], [0.9, 2, 'rug'], [4.3, 1, 'voor']].forEach(function (q) { zet(q[0], ver + 0.4, q[0] * 0.8, 0); mens('staan', [0, 0, 0], wedstrijd, [3, q[1], 1, 0], Object.assign({ pose: q[2] }, rechter)); });
  camera(hw + 4.4, L + 3.7, 0, L / 2); camera(-hw - 5, L + 1.6, 0, L / 2 - 2); if (S.sport !== 'padel') camera(-hw - 5.1, -3.6, 0, L / 2);
  var fy = L / 2 + (S.sport === 'tennis' ? 3.4 : 1.4), KL = [['#343a45', '#22252c', 0], ['#5a4a3a', '#2c2f36', 2], ['#2d4a5a', '#3a3128', 1], ['#6a2f33', '#23262d', 3], ['#3e4a35', '#2a2d33', 2]]; for (var i = 0; i < 5; i++) fotograaf(hw + 5.6 - (i % 2) * 0.35, fy + i * 1.15 + [0, 0.18, -0.12, 0.2, 0][i], KL[i]);
  /* gravel: het sleepnet en de bezem liggen klaar */
  if (E.surface === 'clay') { zet(-hw - 5.6, L * 0.86, -hw, L * 0.86); Z.rond(2.2, 0.12, 0.14, 0.05, [0, 0, 0.07], '#8a6a44'); Doek.geo(doekVorm(2.1, [[-0.1, 0.1], [0.1, 0.04], [0.5, 0.02], [0.9, 0.015]], '#3c5a3a', '#3c5a3a'), new THREE.Matrix4(), '#ffffff'); }
  /* de eenvoudige figuren staan er tot de echte modellen klaar zijn */
  var pop = B.klaar(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); pop.castShadow = pop.receiveShadow = pop.userData.rand = true; g.add(pop); RAND.taak = { stad: g, pop: pop, lijst: lijst, i: 0, emmers: {}, modellen: null };
  [[Doek, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })], [Z, glim({ roughness: 0.4 }, 0.5)], [Me, glim({ roughness: 0.3, metalness: 0.8 }, 1)]].forEach(function (q) { if (q[0] === Doek && E.surface !== 'clay') return; var m2 = q[0].klaar(q[1]); m2.castShadow = m2.receiveShadow = m2.userData.rand = true; g.add(m2); });
  var li = Li.klaar(new THREE.MeshBasicMaterial({ vertexColors: true })); li.userData.rand = true; g.add(li);
}
/* binnen: een donkere arena met spanten en spots, of een hal met ijzeren bogen en daglicht */
function bouwDak(g, E, lay, hw, L) {
  var B = bouwer();
  if (E.hal) {
    var sp = E.hal.breed || 27, z0 = E.hal.z || 8.5, st = E.hal.hoog || 11, N = 18, yA = -16, yZ = L + 58, stap = 7.4, hout = E.hal.hout || '#7c5a3e', ijz = E.hal.ijzer || '#3d4a44', Lk = bouwer();
    function bg(k, r) { var a = Math.PI * k / N; return [Math.cos(a) * (sp - (r || 0)), z0 + Math.sin(a) * (st - (r || 0))]; }
    for (var y = yA; y <= yZ; y += stap) {
      for (var k = 0; k < N; k++) { var a = bg(k), b = bg(k + 1), a2 = bg(k, 1.1), b3 = bg(k + 1, 1.1); B.staaf([a[0], y, a[1]], [b[0], y, b[1]], 0.17, ijz); B.staaf([a2[0], y, a2[1]], [b3[0], y, b3[1]], 0.12, ijz); B.staaf([a[0], y, a[1]], [b3[0], y, b3[1]], 0.055, ijz); B.staaf([a2[0], y, a2[1]], [a[0], y, a[1]], 0.055, ijz); }
      [-1, 1].forEach(function (s) { B.doos(0.5, z0, 0.5, [s * sp, y, z0 / 2], ijz); B.doos(1, 0.6, 1, [s * sp, y, z0 - 0.3], mengHex(ijz, '#ffffff', 0.12)); });
    }
    for (k = 0; k < N; k++) {
      var p = bg(k), q = bg(k + 1), mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], len = Math.hypot(q[0] - p[0], q[1] - p[1]), glas = Math.abs(k + 0.5 - N / 2) < N * (E.hal.glas || 0.2), hk = Math.atan2(q[1] - p[1], q[0] - p[0]);
      (glas ? Lk : B).doos(len + 0.05, 0.12, yZ - yA, [mid[0], (yA + yZ) / 2, mid[1] + 0.25], glas ? '#ffffff' : (k % 2 ? hout : mengHex(hout, '#000000', 0.1)), 0, [3, 1], hk);
      if (glas) for (y = yA; y < yZ; y += stap / 4) B.staaf([p[0], y, p[1] + 0.12], [q[0], y, q[1] + 0.12], 0.035, ijz);
      B.staaf([p[0], yA, p[1]], [p[0], yZ, p[1]], 0.08, ijz);
    }
    /* zijmuren met hoge ramen en een glazen kopgevel */
    [-1, 1].forEach(function (s) { B.doos(0.3, z0, yZ - yA, [s * (sp + 0.3), (yA + yZ) / 2, z0 / 2], E.hal.muur || '#8a5f48'); for (y = yA + stap / 2; y < yZ; y += stap) { Lk.doos(0.34, 3.4, 4.4, [s * (sp + 0.24), y, z0 - 2.6], '#ffffff'); for (var v = -1; v <= 1; v++) B.doos(0.4, 3.4, 0.1, [s * (sp + 0.18), y + v * 1.1, z0 - 2.6], ijz); B.doos(0.4, 0.1, 4.4, [s * (sp + 0.18), y, z0 - 2.6], ijz); } });
    [yZ, yA].forEach(function (yy, e) { B.doos(2 * sp, 4.6, 0.3, [0, yy, 2.3], E.hal.muur || '#8a5f48'); for (var v, x = -sp + 1.5; x < sp - 1; x += 3) { var h = z0 + st * Math.sqrt(Math.max(0, 1 - (x + 1.5) * (x + 1.5) / sp / sp)) - 4.7; if (h > 0.5) { Lk.doos(2.86, h, 0.1, [x + 1.5, yy + (e ? -0.1 : 0.1), 4.6 + h / 2], '#ffffff'); B.doos(0.14, h, 0.24, [x, yy, 4.6 + h / 2], ijz); for (v = 1; v * 2.2 < h; v++) B.doos(3, 0.09, 0.2, [x + 1.5, yy, 4.6 + v * 2.2], ijz); } } });
    g.add(Lk.klaar(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(E.hal.daglicht || '#e9f2f7') })));
    var bm = B.klaar(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: new THREE.Color('#8a7a68'), emissiveIntensity: 0.12 })); g.add(bm);
    return;
  }
  var zR = lay.upper ? 19 : 12.5, br = hw + 34, Lm = bouwer(), y0 = -14, y1 = L + 34, rn = mulberry(4);
  B.doos(2 * br, 0.4, y1 - y0 + 60, [0, (y0 + y1) / 2, zR + 3.4], '#0b0c10');
  [y0 - 26, y1 + 26].forEach(function (yw) { B.doos(2 * br, zR + 4, 0.4, [0, yw, (zR + 4) / 2], '#0e1016'); }); [-br, br].forEach(function (xw) { B.doos(0.4, zR + 4, y1 - y0 + 60, [xw, (y0 + y1) / 2, (zR + 4) / 2], '#0e1016'); });
  for (var yy2 = y0; yy2 <= y1; yy2 += 6.5) {
    B.doos(2 * br, 0.16, 0.16, [0, yy2, zR], '#3a3f49'); B.doos(2 * br, 0.16, 0.16, [0, yy2, zR + 1.6], '#3a3f49');
    for (var x2 = -br; x2 < br; x2 += 2.2) B.staaf([x2, yy2, zR], [x2 + 1.1, yy2, zR + 1.6], 0.05, '#343943', 4).staaf([x2 + 1.1, yy2, zR + 1.6], [x2 + 2.2, yy2, zR], 0.05, '#343943', 4);
    for (var x3 = -16; x3 <= 16; x3 += 3.2) { B.doos(0.42, 0.5, 0.42, [x3, yy2, zR - 0.4], '#15171c'); Lm.geo(new THREE.CircleGeometry(0.19, 12), new THREE.Matrix4().makeRotationX(0.35).setPosition(T3([x3, yy2 - 0.23, zR - 0.42])), '#ffffff'); if (yy2 > L * 0.6) lichtVlek(g, [x3, yy2 - 0.4, zR - 0.45], 1.7 + rn() * 0.7, 0xdfeaff, 0.6); }
  }
  [-12, -6, 0, 6, 12].forEach(function (x4) { B.doos(0.14, 0.14, y1 - y0, [x4, (y0 + y1) / 2, zR + 0.1], '#3a3f49'); });
  g.add(B.klaar()); g.add(Lm.klaar(new THREE.MeshBasicMaterial({ color: 0xfafcff })));
  lichtBundels(g, E, [[-13, L + 12], [-7.5, L + 15], [7.5, L + 15], [13, L + 12]], zR - 0.5, 0.075);
}
function lichtBundels(g, E, van, z, dek) {
  var tx = canvasTex('bundel', 8, 128, function (c, w, h) { var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#555'); gr.addColorStop(1, '#000'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }), L = court().L;
  van.forEach(function (p) { var A = T3([p[0], p[1], z]), Z = T3([p[0] * 0.22, L * 0.55, 0]), v = Z.clone().sub(A), l = v.length(), c = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 3.4, l, 20, 1, true), new THREE.MeshBasicMaterial({ map: tx, transparent: true, opacity: dek, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color: 0xcfe0ff })); c.position.copy(A).addScaledVector(v, 0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), v.normalize()); g.add(c); });
}
function bouwMasten(g, E, hw, L) {
  var B = bouwer(), Lm = bouwer(), nacht = isDonker(E);
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(function (q) {
    var x = q[0] * (hw + 20.5), y = q[1] > 0 ? L + 15 : -13, z = 21; B.staaf([x, y, 0], [x, y, z], 0.28, '#8d9299', 8);
    var kx = -q[0], ky = q[1] > 0 ? -1.1 : 1.1, hk = Math.atan2(kx, -ky), M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.42, hk, 0, 'YXZ')); M.setPosition(T3([x, y, z + 0.6]));
    B.geo(rondDoos(5, 2.9, 0.24, 0.05), M, '#2a2d33'); B.staaf([x, y, 0], [x, y, 1.2], 0.5, '#7b8087', 12);
    for (var rr = 0; rr < 4; rr++) B.geo(new THREE.BoxGeometry(5.1, 0.07, 0.5), M.clone().multiply(new THREE.Matrix4().makeTranslation(0, -1.38 + rr * 0.92, 0.05)), '#454a52');
    for (var tr = 0; tr < 15; tr++) { B.staaf([x - 0.34, y - 0.12, 3 + tr * 1.2], [x - 0.34, y + 0.12, 3 + tr * 1.2], 0.025, '#5d636b', 4); } [-0.12, 0.12].forEach(function (o) { B.staaf([x - 0.34, y + o, 2.6], [x - 0.34, y + o, 20.4], 0.03, '#5d636b', 4); });
    for (var r = 0; r < 3; r++) for (var k = 0; k < 6; k++) Lm.geo(new THREE.CircleGeometry(0.33, 14), M.clone().multiply(new THREE.Matrix4().makeTranslation(-2.05 + k * 0.82, -0.9 + r * 0.9, 0.17)), '#ffffff');
    if (nacht && q[1] > 0) { lichtVlek(g, [x - q[0] * 0.4, y - 0.5, z + 0.6], 15, 0xdce8ff, 0.62); lichtVlek(g, [x - q[0] * 0.4, y - 0.5, z + 0.6], 5.5, 0xffffff, 0.9); }
  });
  g.add(B.klaar()); g.add(Lm.klaar(new THREE.MeshBasicMaterial({ color: nacht ? 0xffffff : 0xe3e6e6 })));
}
/* de grond rond het stadion: vlekken gras of zand, en een plein met tegels vlak bij de tribunes */
function grondTextuur(E) {
  return canvasTex('grond' + E.venue + S.sport, 1024, 1024, function (c, w) {
    var k = E.grond || E.floor || '#3a3f46', s = hashStr(E.venue + 'grond'); c.fillStyle = k; c.fillRect(0, 0, w, w);
    c.drawImage(ruisDoek(256, 256, s, 22, 22, mengHex(k, '#000000', 0.45), function (v) { return trap(0.4, 0.8, v) * 0.55; }), 0, 0, w, w);
    c.drawImage(ruisDoek(512, 512, s + 4, 90, 90, mengHex(k, '#ffffff', 0.4), function (v) { return trap(0.5, 0.85, v) * 0.4; }), 0, 0, w, w);
  });
}
function buildStadium3D(E) {
  randWeg(); if (G3.stad) { G3.scene.remove(G3.stad); ruimOp(G3.stad); G3.stad = null; }
  if (!E) return;
  modelRust = Math.max(modelRust, performance.now() + 3000);   /* het bouwen duurt even: dat telt niet als haperen */
  var c = court(), hw = c.Wd / 2, L = c.L, nY = L / 2, g = new THREE.Group(), lay = standLayout(E), sf = sfeer(E), rnd = mulberry(hashStr(E.venue + 'decor')), waas = E.lucht[2];
  /* lucht en grond */
  var sky = new THREE.Mesh(new THREE.SphereGeometry(330, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ map: luchtTextuur(E), side: THREE.BackSide, depthWrite: false })); sky.position.copy(T3([0, nY, -6])); sky.renderOrder = -5; if (E.outdoor) g.add(sky); omgeving(E, E.outdoor ? sky.material.map : null);
  var aanZee = heeft(E, 'zee'), gl = aanZee ? L + 42 + 160 : 640, grond = new THREE.Mesh(new THREE.PlaneGeometry(640, gl), fijn(new THREE.MeshLambertMaterial({ map: grondTextuur(E) }), 'grond', 160, gl / 4, 0.7)); grond.rotation.x = -Math.PI / 2; grond.position.copy(T3([0, aanZee ? (L + 42 - 160) / 2 : nY, -0.04])); g.add(grond);
  /* het veld: elke ondergrond met zijn eigen glans (GLANS) */
  var v = veldTextuur(E), helder = { dag: 0.6, goud: 0.74, avond: 0.44, hal: E.hal ? 0.38 : 0.4 }[sf], bs = surfaceType(E), mv = new THREE.Mesh(new THREE.PlaneGeometry(v.X1 - v.X0, v.Y1 - v.Y0), vloerStof(v, bs, helder, bs === 'turf' ? [-hw, 0, hw, L] : null));
  mv.rotation.x = -Math.PI / 2; mv.position.copy(T3([(v.X0 + v.X1) / 2, (v.Y0 + v.Y1) / 2, 0])); mv.receiveShadow = true; g.add(mv);
  bouwTribunes(g, E, lay); bouwRandfiguren(g, E, hw, L);
  if (!E.outdoor) bouwDak(g, E, lay, hw, L);
  if (E.outdoor && (heeft(E, 'masten') || sf === 'avond')) bouwMasten(g, E, hw, L);
  /* omgeving */
  var ver = lay.sides[0].front[1] + (E.uitzicht ? 6 : 15) + (lay.upper ? 14 : 0), zij = hw + 31 + (lay.upper ? 14 : 0);
  function rij(n, y0, dy, br, maat) { var l = []; for (var i = 0; i < n; i++) l.push([-br + 2 * br * (i + rnd() * 0.7) / n, y0 + rnd() * dy, 0, maat]); return l; }
  function zijkant(n, maat) { var l = []; for (var i = 0; i < n; i++) l.push([(i % 2 ? 1 : -1) * (zij + rnd() * 16), -10 + rnd() * (L + 34), 0, maat]); return l; }
  if (heeft(E, 'bergen')) { heuvels(g, { seed: 11, straal: 250, hoogte: 66, basis: 0.3, fijn: 3.4, laag: E.mtn || '#8a6a55', hoog: E.mtn2 || '#b0917a', waas: waas, mate: 0.4, sneeuw: E.sneeuw }); heuvels(g, { seed: 23, straal: 185, hoogte: 26, basis: 0.25, fijn: 5, laag: E.mtn || '#8a6a55', hoog: E.mtn2 || '#a58a70', waas: waas, mate: 0.18 }); }
  if (heeft(E, 'kust')) { var kz = S.sport === 'pickleball' ? 20 : 8; heuvels(g, { seed: 31, straal: 245, hoogte: 34, basis: 0.1, fijn: 2.6, laag: E.mtn || '#4a6b47', hoog: E.mtn2 || '#7d8a62', waas: waas, mate: 0.45, zak: 6 - kz, a0: 1.95, a1: 3.7 }); heuvels(g, { seed: 37, straal: 260, hoogte: 22, basis: 0.05, fijn: 2.4, laag: E.mtn || '#4a6b47', hoog: E.mtn2 || '#7d8a62', waas: waas, mate: 0.55, zak: 5 - kz, a0: -0.5, a1: 1.05 }); }
  if (heeft(E, 'heuvels')) heuvels(g, { seed: 41, straal: 170, hoogte: 24, basis: 0.35, fijn: 2.6, laag: E.mtn || '#3f5a36', hoog: E.mtn2 || '#5f7646', waas: waas, mate: 0.3 });
  if (aanZee) zee(g, E);
  if (heeft(E, 'skyline')) { skyline(g, E, { seed: 5, n: 44, straal: 185, a0: 0.25, a1: 2.9, h0: 9, h1: 58, waas: waas }); skyline(g, E, { seed: 9, n: 34, straal: 130, a0: 0.1, a1: 3.05, h0: 6, h1: 17, waas: waas }); }
  if (heeft(E, 'stadje')) skyline(g, E, { seed: 15, n: 30, straal: 150, a0: 2.0, a1: 3.3, h0: 5, h1: 9, waas: waas });
  if (heeft(E, 'piramides')) {
    var pt = canvasTex('piramide', 256, 256, function (k, w) { var r = mulberry(2), gr = k.createLinearGradient(0, 0, 0, w); gr.addColorStop(0, '#9c7440'); gr.addColorStop(0.55, '#d6a457'); gr.addColorStop(1, '#ffd58a'); k.fillStyle = gr; k.fillRect(0, 0, w, w); for (var y = 0; y < w; y += 4) { k.fillStyle = 'rgba(50,28,8,' + (0.18 + r() * 0.2) + ')'; k.fillRect(0, y, w, 1.4); for (var x = r() * 9; x < w; x += 7 + r() * 8) { k.fillStyle = 'rgba(50,28,8,.16)'; k.fillRect(x, y, 1, 4); } } });
    [[-62, 128, 46, 0.7], [2, 150, 60, 0.85], [58, 122, 34, 0.75], [84, 128, 15, 0.6]].forEach(function (q) { var ge = new THREE.ConeGeometry(q[2] * 0.9, q[2] * 0.98, 4, 1, true), k = q[3], pm = new THREE.Mesh(ge, new THREE.MeshLambertMaterial({ map: pt, emissive: new THREE.Color(k * 0.62, k * 0.5, k * 0.36), emissiveMap: pt, color: 0x5a4a38 })); pm.geometry.computeVertexNormals(); pm.position.copy(T3([q[0], L + q[1], q[2] * 0.49 - 0.5])); pm.rotation.y = Math.PI / 4 + 0.32; g.add(pm); });
    lichtVlek(g, [2, L + 118, 3], 120, 0xffa34a, 0.14);
  }
  var nw = sf === 'avond' ? ['#10182a', 0.62] : sf === 'goud' ? ['#ffb27a', 0.12] : ['#ffffff', 0];
  if (heeft(E, 'pijnbomen')) { bomen(g, 'pijn', rij(17, ver + 4, 15, 62, 1.15).concat(zijkant(12, 1.2)), nw[0], nw[1]); bomen(g, 'cipres', rij(12, ver + 8, 24, 70, 1.35), nw[0], nw[1]); }
  if (heeft(E, 'cipressen')) bomen(g, 'cipres', rij(15, ver + 1, 9, 58, 1).concat(zijkant(10, 1.2)), nw[0], nw[1]);
  if (heeft(E, 'palmen')) bomen(g, 'palm', rij(E.palmen || 15, ver + 1, 12, 56, 1.15).concat(zijkant(12, 1.35)), nw[0], nw[1]);
  if (heeft(E, 'bomen')) bomen(g, 'loof', rij(24, ver + 3, 12, 68, S.sport === 'pickleball' ? 0.72 : 1.25).concat(zijkant(18, 1.4)), nw[0], nw[1]);
  if (heeft(E, 'vlaggen')) {
    var FB = bouwer(), kl = E.vlag || ['#ffffff', E.accent, '#ffffff', SPORT_HEX[S.sport]];
    for (var f = 0; f < 11; f++) { var fx = -25 + f * 5, fy = ver - 1.2, h = 11.5; if (E.uitzicht && Math.abs(fx) < 4) continue; FB.staaf([fx, fy, 0], [fx, fy, h], 0.06, '#dfe2e4', 6); for (var s2 = 0; s2 < 6; s2++) FB.doos(0.36, 1.5, 0.03, [fx + 0.2 + s2 * 0.34, fy + Math.sin(s2 * 1.1 + f) * 0.14, h - 0.85 - s2 * 0.05], kl[f % kl.length], Math.cos(s2 * 1.1 + f) * 0.4); }
    g.add(FB.klaar());
  }
  G3.stad = g; g.visible = false; G3.scene.add(g); G3.stadKey = E.city + E.venue + S.sport; if (G3.zon2) G3.zon2.shadow.needsUpdate = true;
}
/* de zon van het decor heeft een eigen, grote schaduw (tribunes en dak) die maar één keer berekend wordt */
function decorZon(aan) { if (!G3.zon2) return; G3.zon2.visible = !!aan; G3.sun.visible = !aan; }
function spelCamera(cam) {
  var f = Math.min(H * 1.05, W * 0.6); cam.near = 0.1; cam.far = 700;
  cam.fov = 2 * Math.atan(0.7 * H / f) * 180 / Math.PI; cam.aspect = W / (1.4 * H); cam.setViewOffset(W, 1.4 * H, 0, 0.4 * H, W, H);
  cam.position.set(CAM.x, CAM.z, -CAM.y); cam.rotation.set(0, 0, 0); cam.updateProjectionMatrix();
}
/* ---------- versie 262: ballenjongens, lijnrechters, fotografen en cameraploeg staan voor de reclameborden ----------
   Het decor is een foto, en de borden en het publiek worden daar elk beeld overheen getekend. De mensen rond het veld staan op die foto, dus verdwenen ze achter de borden.
   Daarom maken we van hen ook een foto op een doorzichtige achtergrond (bakRand). Elke mens krijgt een rechtopstaand vlak op zijn eigen plaats (RAND.plek) dat zijn stukje van die foto toont:
   zo staat hij juist voor of achter alles wat wel elk beeld getekend wordt (borden, publiek, banken, net, spelers). */
var RANDLAAG = null;
function bakRand() {
  var r = G3.r, w = r.domElement.width, h = r.domElement.height, weg = [], sch = r.shadowMap.autoUpdate;
  if (!RANDLAAG || RANDLAAG.r !== r) {
    var m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { foto: { value: null } }, transparent: true, side: THREE.DoubleSide, toneMapped: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec4 p; void main() { p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p; }', fragmentShader: 'uniform sampler2D foto; varying vec4 p; void main() { vec4 k = texture2D(foto, p.xy / p.w * 0.5 + 0.5); if (k.a < 0.02) discard; gl_FragColor = k; }' }));
    m.frustumCulled = false; m.renderOrder = -1; m.visible = false; RANDLAAG = { r: r, m: m, tex: null, w: 0, h: 0, plek: null }; G3.scene.add(m);
  }
  if (RANDLAAG.plek !== RAND.plek) {   /* de spelcamera kijkt altijd recht vooruit, dus de vlakken staan dwars op het veld */
    var P = [], I = []; RAND.plek.forEach(function (q, i) { [[-1, -0.3], [1, -0.3], [1, 2.25], [-1, 2.25]].forEach(function (k) { P.push(q[0] + k[0] * q[2], k[1], -(q[1] - q[3])); }); I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
    RANDLAAG.plek = RAND.plek; RANDLAAG.m.geometry.dispose(); RANDLAAG.m.geometry = new THREE.BufferGeometry(); RANDLAAG.m.geometry.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); RANDLAAG.m.geometry.setIndex(I);
  }
  if (!RANDLAAG.tex || RANDLAAG.w !== w || RANDLAAG.h !== h) { if (RANDLAAG.tex) RANDLAAG.tex.dispose(); var t = new THREE.FramebufferTexture(w, h, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; RANDLAAG.tex = RANDLAAG.m.material.uniforms.foto.value = t; RANDLAAG.w = w; RANDLAAG.h = h; }
  /* de diepte van de vorige foto blijft staan: zo valt wat achter een paal of stoel zit vanzelf weg */
  G3.stad.children.forEach(function (o) { if (!o.userData.rand && o.visible) { weg.push(o); o.visible = false; } });
  r.shadowMap.autoUpdate = false; r.autoClear = false; r.clear(true, false, false); r.render(G3.scene, G3.cam);
  r.copyFramebufferToTexture(new THREE.Vector2(0, 0), RANDLAAG.tex);
  r.autoClear = true; r.shadowMap.autoUpdate = sch; weg.forEach(function (o) { o.visible = true; });
}
function bakDecor(E, c2) {
  var key = E.city + E.venue + S.sport, vk = E.city + E.venue, weg = [];
  if (!G3.stad || G3.stadKey !== key) buildStadium3D(E);
  if (G3.venue !== vk) { G3.venue = vk; setLights3D(E); }
  G3.scene.children.forEach(function (o) { if (o !== G3.stad && !o.isLight && o.visible) { weg.push(o); o.visible = false; } });
  G3.stad.visible = true; decorZon(true); if (G3.zonVol && !S.tour && G3.zon2) { G3.zon2.shadow.needsUpdate = true; G3.zonVol = false; }   /* versie 268: in de vlucht stonden de spelers mee in de grote schaduw, en die bleef daarna zonder speler op de grond liggen */
  /* beweegt de camera nog, dan volstaat een gewone foto; staat ze stil, dan een extra scherpe */
  var stil = Math.abs(CAM.y - camTarget.y) + Math.abs(CAM.z - camTarget.z) < 0.02;
  c2.fillStyle = '#07080c'; c2.fillRect(0, 0, W, H);
  G3.r.setPixelRatio(Math.min(stil ? 2 : 1, DPR * 1.6, 3400 / W)); G3.r.setSize(W, H, false); G3.px = -1;
  G3.r.shadowMap.autoUpdate = true; spelCamera(G3.cam); G3.r.render(G3.scene, G3.cam);
  c2.imageSmoothingQuality = 'high'; c2.drawImage(G3.r.domElement, 0, 0, W, H);
  bakRand();
  G3.stad.visible = false; decorZon(false); weg.forEach(function (o) { o.visible = true; });
  return stil;
}
/* ---------- versie 268 (vraag van Victor: "Zorg dat het op een trage laptop ook vlot speelt"): de vaste laag ----------
   Banken, coaches, scheidsrechter, reclameborden, publiek en de verre helft van de kooi zijn samen meer dan de helft van alles wat er per beeld getekend wordt, en ze staan stil.
   Op een trage laptop (vanaf de eerste stap van perf3) maken we er een scherpe foto van, samen met het stadion. Verandert er iets (stand op het bord, iemand die juicht, een ander veld, de trainer die opstaat),
   dan maakt vastLaag een nieuwe. Juichen zijn drie foto's die elkaar afwisselen. Ze liggen allemaal buiten het veld, dus een speler, de bal en het net staan er altijd voor. */
var VAST = { aan: false, fotos: {}, wie: [], scherm: 0, keer: 0 }, JUICHT = 135;
function coachJuicht(co, now) { return now < co.cheerUntil; }
function trainerOp(co) { return TRAINER.on && isTraining() && co.team === 1; }   /* tijdens een training staat deze coach als trainer op het veld, niet ook nog op zijn stoel */
function vastLaag(now) {
  if (!G3 || G3.weg || !now || perf3.stap.vast < 1 || S.tour || STUDIO || !G3.spelKlaar) return null;
  var E = env(), P = G3.props, C = G3.crowd, A = G3.arena, tk = MS ? MS.teams.map(function (t) { return t.length; }).join(',') : '';
  if (!P || !C || G3.spelKlaar !== E.city + E.venue + S.sport + tk) return null;
  var mens = P.coaches.concat(P.ump || []), i, juich = now < C.cheerUntil, id = C.cheerUntil;
  for (i = 0; i < mens.length; i++) { if (!mens[i].H3 && !trainerOp(mens[i])) return null; if (coachJuicht(mens[i], now)) { juich = true; id += mens[i].cheerUntil + i; } }
  var f = juich ? Math.floor(now / JUICHT) % 3 : 0, naam = juich ? 'j' + f : 'rust', F = VAST.fotos[naam] || (VAST.fotos[naam] = { cv: document.createElement('canvas'), key: '' });
  var key = [envCache.key, envCache.n, P.g.uuid, A ? A.g.uuid : '', C.key, C.meshes.length ? C.meshes[0].uuid : '', G3.cage ? G3.cage.uuid : '', VAST.scherm, TRAINER.on && isTraining() ? 't' : '', mens.map(function (co) { return co.H3 ? co.H3.g.uuid : ''; }).join(), juich ? id : ''].join('|');
  if (F.key !== key) { vastFoto(F.cv, now + (juich ? f * 246 : 0), mens, juich); F.key = key; }
  VAST.wie = mens; return F.cv;
}
/* wat op de foto staat, hoeft ook niet meer elk beeld nagerekend te worden */
function vastStil(uit) {
  if (VAST.stil === uit && !uit) return; VAST.stil = uit; var l = [G3.stad, G3.props && G3.props.g, G3.arena && G3.arena.g, G3.cage].concat(G3.crowd ? G3.crowd.meshes : []);
  VAST.wie.concat(G3.props ? G3.props.coaches.concat(G3.props.ump || []) : []).forEach(function (co) { if (co.H3 && !(uit && trainerOp(co))) l.push(co.H3.g, co.H3.cloth.g); });
  l.forEach(function (o) { if (o && !o.isSprite) o.matrixWorldAutoUpdate = !uit; });   /* de flitslichten van fotografen verspringen wel */
}
function vastFoto(doek, t, mens, juich) {
  var C = G3.crowd, r = G3.r, weg = [], aan = [G3.props.g], px = juich && G3.px > 0 ? G3.px : Math.min(DPR, 1.5), licht = r.shadowMap.autoUpdate;
  publiekZet(C, t, juich && C.cheerUntil > t - 600, 1);
  mens.forEach(function (co) {
    if (!co.H3 || trainerOp(co)) return; var j = juich && co.cheerUntil > t - 500;
    tintRig(co.H3, co.av, S.sport); poseSeated(co.H3, co.o, co.hoek, j, t, 0.016); co.klaar = false; aan.push(co.H3.g, co.H3.cloth.g);
  });
  vastStil(false); if (G3.arena) aan.push(G3.arena.g); if (RANDLAAG && RANDLAAG.tex) aan.push(RANDLAAG.m); if (G3.cage) aan.push(G3.cage);
  C.groups.forEach(function (G) { if (!G.behind) aan = aan.concat(G.sit, G.stand); });
  G3.scene.children.forEach(function (o) { if (!o.isLight && o !== G3.catcher) { weg.push([o, o.visible]); o.visible = aan.indexOf(o) >= 0; } });
  if (G3.cage) G3.cage.children.forEach(function (o) { weg.push([o, o.visible]); o.visible = !o.userData.dicht; });
  if (G3.w !== W || G3.h !== H || G3.px !== px) { r.setPixelRatio(px); r.setSize(W, H, false); G3.w = W; G3.h = H; G3.px = px; }
  r.shadowMap.autoUpdate = true; spelCamera(G3.cam); r.render(G3.scene, G3.cam); r.shadowMap.autoUpdate = licht;
  if (doek.width !== cv.width || doek.height !== cv.height) { doek.width = cv.width; doek.height = cv.height; }
  var c = doek.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(envCache.cv, 0, 0); c.imageSmoothingQuality = 'high'; c.drawImage(r.domElement, 0, 0, doek.width, doek.height);
  weg.forEach(function (q) { q[0].visible = q[1]; }); VAST.keer++;
}
/* Indeling van de tribunes: dezelfde voor het speelbeeld, de vlucht en het 3D-publiek */
function standLayout(E) {
  var c = court(), hw = c.Wd / 2, L = c.L, m = 3.2;
  if (E.crowd === 0 && E.walls) return { sides: [], upper: false };
  var small = (E.standH || 1) < 0.8, upper = !small && !!E.ring;
  var X = hw + m + 3.5, Yf = L + m + 2.5, Yn = -4, R0 = 4;
  function base(o) { o.rows = small ? 8 : 13; o.rise = small ? 0.3 : 0.48; o.step = small ? 0.9 : 0.85; o.upper = !small && upper; return o; }
  function line(front, back, side, behind) { return base({ type: 'line', front: [front[0], front[1], small ? 0.3 : 1.2], back: back, side: side, behind: !!behind }); }
  function arc(cx, cy, a0, a1, behind) { return base({ type: 'arc', center: [cx, cy], a0: a0, a1: a1, R0: R0, front: [cx, cy, small ? 0.3 : 1.2], behind: !!behind }); }
  var P2 = Math.PI / 2;
  var sides = [
    line([-(X - R0), Yf], [0, 1], [2 * (X - R0), 0]),                         // 0: verre tribune
    line([-X, Yn], [-1, 0], [0, Yf - R0 - Yn]),                               // 1: links
    line([X, Yn], [1, 0], [0, Yf - R0 - Yn]),                                 // 2: rechts
    line([-(X - R0), Yn - R0], [0, -1], [2 * (X - R0), 0], true),             // 3: achter de camera
    arc(X - R0, Yf - R0, 0, P2), arc(-(X - R0), Yf - R0, P2, Math.PI),        // 4, 5: afgeronde hoeken achteraan
    arc(X - R0, Yn, -P2, 0, true), arc(-(X - R0), Yn, Math.PI, Math.PI + P2, true)   // 6, 7: hoeken achter de camera
  ];
  /* uitzicht: achteraan een lage tribune, zodat je de zee, de bergen of de piramides ziet */
  if (E.uitzicht) [0, 4, 5].forEach(function (i) { sides[i].rows = 3; sides[i].upper = false; });
  return { upper: upper, small: small, XW: X + 24, sides: sides };
}
/* punten, lengtes en kijkrichting op een tribunedeel (recht of in een boog) */
function segPt(sd, t, d) {
  if (sd.type === 'arc') { var a = sd.a0 + (sd.a1 - sd.a0) * t, r = sd.R0 + d; return [sd.center[0] + Math.cos(a) * r, sd.center[1] + Math.sin(a) * r]; }
  return [sd.front[0] + sd.side[0] * t + sd.back[0] * d, sd.front[1] + sd.side[1] * t + sd.back[1] * d];
}
function segLen(sd, d) { return sd.type === 'arc' ? Math.abs(sd.a1 - sd.a0) * Math.max(0.1, sd.R0 + d) : Math.sqrt(sd.side[0] * sd.side[0] + sd.side[1] * sd.side[1]); }
function segFace(sd, t) { if (sd.type === 'arc') { var a = sd.a0 + (sd.a1 - sd.a0) * t; return [-Math.cos(a), -Math.sin(a)]; } return [-sd.back[0], -sd.back[1]]; }
function segPieces(sd) { return sd.type === 'arc' ? 8 : 1; }
/* een blok in 3D over een stuk van een tribunedeel: van t0 tot t1, diepte d0 tot d1, hoogte z0 tot z1 */
function segBox3D(g, sd, t0, t1, d0, d1, z0, z1, mat) {
  var dm = (d0 + d1) / 2, p0 = segPt(sd, t0, dm), p1 = segPt(sd, t1, dm), len = Math.sqrt((p1[0] - p0[0]) * (p1[0] - p0[0]) + (p1[1] - p0[1]) * (p1[1] - p0[1]));
  var b = new THREE.Mesh(new THREE.BoxGeometry(len + (sd.type === 'arc' ? 0.04 : 0), Math.max(0.01, z1 - z0), Math.max(0.01, d1 - d0)), mat);
  b.position.copy(T3([(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (z0 + z1) / 2])); b.rotation.y = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]); g.add(b); return b;
}
/* elke zitplaats en elke loge: waar iemand zit of staat, en naar waar hij kijkt */
function crowdSeats(E) {
  var lay = standLayout(E), seats = [], vip = [], stoelen = [], rnd = mulberry(hashStr(E.city + E.venue + 'zitplaatsen'));
  lay.sides.forEach(function (sd) {
    var po = poorten(sd);
    function rows(d0, z0, count, rise, onder) {
      for (var r = 0; r < count; r++) {
        var d = d0 + r * sd.step + sd.step * 0.62, n = Math.max(1, Math.round(segLen(sd, d) / 0.72));
        for (var k = 0; k < n; k++) {
          if (sd.type === 'line' && k % 14 === 13) continue;                   // trap
          if (onder && po.some(function (q) { return Math.abs(k - q.k) < 2 && r >= q.r && r < q.r + 5; })) continue;   /* ingang */
          var t = (k + 0.5) / n, p = segPt(sd, t, d), plek = { voor: onder && r < 4, x: p[0], y: p[1], z: z0 + (r + 1) * rise, face: segFace(sd, t), behind: sd.behind };
          stoelen.push(plek); if (rnd() <= (E.crowd || 0)) seats.push(plek);
        }
      }
    }
    rows(0, sd.front[2], sd.rows, sd.rise, true);
    if (sd.upper) {
      var dTop = sd.rows * sd.step, topZ = sd.front[2] + sd.rows * sd.rise, dv = dTop + 2.1, nb = Math.max(2, Math.round(segLen(sd, dv) / 3));
      for (var b = 0; b < nb; b++) for (var q = 0; q < 2; q++) {                // loges: mensen achter het glas
        if (rnd() > 0.75) continue;
        var tt = (b + 0.32 + q * 0.36) / nb, pv = segPt(sd, tt, dv);
        vip.push({ x: pv[0], y: pv[1], z: topZ, face: segFace(sd, tt), behind: sd.behind });
      }
      rows(dTop + 2.9, topZ + 2.2, 11, 0.48 * 1.15);
    }
  });
  return { seats: seats, vip: vip, layout: lay, stoelen: stoelen };
}
function mergeGeos(list, shades) {
  var pos = [], nor = [], col = [];
  list.forEach(function (g, gi) { var gg = g.index ? g.toNonIndexed() : g; var p = gg.attributes.position.array, n = gg.attributes.normal.array, sh = shades ? shades[gi] : 1; for (var i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); col.push(sh); } });
  var out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (shades) out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
function boxAt(w, hh, d, x, y, z, rx, rz) { var g = new THREE.BoxGeometry(w, hh, d); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; }
/* versie 120: het vorige stadion echt uit het geheugen van de grafische chip halen (gedeelde onderdelen worden vanzelf opnieuw geladen) */
function ruimOp(g) {
  schaduwWeg(g);
  g.traverse(function (o) {
    if (o.geometry && o.geometry.userData.leent) ['position', 'normal', 'skinIndex', 'skinWeight'].forEach(function (a) { o.geometry.deleteAttribute(a); });   /* geleend van het shirt: laten staan */
    if (o.geometry && !o.geometry.userData.gedeeld) o.geometry.dispose();   /* het model van een speler wordt gedeeld: niet weggooien, anders verdwijnt een andere speler even */
    [].concat(o.material || []).forEach(function (m) { ['map', 'normalMap', 'bumpMap', 'emissiveMap', 'alphaMap', 'roughnessMap'].forEach(function (k) { if (m[k]) m[k].dispose(); }); m.dispose(); });
    if (o.isInstancedMesh) o.dispose();
    if (o.skeleton) o.skeleton.dispose();
  });
}
var PANTS = ['#1d1f24', '#2a3140', '#3a3f4a', '#4a3e32', '#22324a'];
function buildCrowd3D(E) {
  if (G3.crowd) { G3.crowd.meshes.forEach(function (m) { G3.scene.remove(m); ruimOp(m); }); G3.crowd = null; }
  if (!E || !E.crowd) return;
  var cs = crowdSeats(E), rnd = mulberry(hashStr(E.city + 'publiek')), all = cs.seats;
  // hooguit 4500 toeschouwers, zodat het ook op een gewone tv vlot blijft
  if (all.length > 4500) { var keep = 4500 / all.length; all = all.filter(function () { return rnd() < keep; }); }
  /* door elkaar schudden: de eersten in elke groep bewegen de hele tijd een beetje (zie updateCrowd) */
  for (var wi = all.length - 1; wi > 0; wi--) { var wj = Math.floor(rnd() * (wi + 1)), wt = all[wi]; all[wi] = all[wj]; all[wj] = wt; }
  var dim = { dag: 0.95, goud: 0.9, avond: 0.56, hal: 0.56 }[sfeer(E)], mat = publiekMat(new THREE.Color(dim, dim, dim * (isDonker(E) ? 1.1 : 0.97))), kleuren = E.publiek || CROWD, zonnig = E.outdoor && !isDonker(E);
  var BROEK = ['#22304a', '#2c3a56', '#16181d', '#3b3f47', '#8b7a5e', '#4b5a74', '#c9bfa8', '#5a4636'], HAAR = ['#17120f', '#2b1e16', '#4a3222', '#7a5836', '#c09a5c', '#8c8782', '#5c2f1e', '#1c1a1a'];
  var Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), zero = new THREE.Matrix4().makeScale(0, 0, 0), Y = new THREE.Vector3(0, 1, 0), kl = new THREE.Color();
  var C = { meshes: [], groups: [], cheerUntil: 0, wasCheer: false, zero: zero, key: E.city + E.venue + S.sport };
  function lijst(n) { return { b: new Float32Array(n * 3), h: new Float32Array(n * 3), r: new Float32Array(n * 3), k: new Float32Array(n * 4) }; }
  function inst(pose, L, count, fijnheid) {
    var geo = mensVorm(pose, fijnheid); [['iBroek', L.b, 3], ['iHuid', L.h, 3], ['iHaar', L.r, 3], ['iKeuze', L.k, 4]].forEach(function (q) { geo.setAttribute(q[0], new THREE.InstancedBufferAttribute(q[1], q[2])); });
    var m = new THREE.InstancedMesh(geo, mat, Math.max(1, count)); m.frustumCulled = false; m.count = count; m.setColorAt(0, new THREE.Color(0xffffff)); G3.scene.add(m); C.meshes.push(m); return m;   /* versie 120: altijd een kleurlijst, ook als de groep leeg is; anders kan het hele publiek wit worden (ze delen hetzelfde materiaal) */
  }
  function persoon(L, i, staand) {
    kl.set(BROEK[Math.floor(rnd() * BROEK.length)]).toArray(L.b, i * 3); kl.set(SKIN[Math.floor(rnd() * SKIN.length)]).toArray(L.h, i * 3); kl.set(HAAR[Math.floor(rnd() * HAAR.length)]).toArray(L.r, i * 3);
    var a = rnd(), h = rnd(); L.k[i * 4] = staand ? (a < 0.6 ? 1 : 3) : a < 0.52 ? 1 : a < 0.7 ? 2 : 3; L.k[i * 4 + 1] = h < 0.4 ? 0 : h < 0.74 ? 1 : h < (zonnig ? 0.96 : 0.84) ? 2 : zonnig || h > 0.9 ? 3 : 0; L.k[i * 4 + 2] = rnd() < (zonnig ? 0.3 : 0.6) ? 1 : 0; L.k[i * 4 + 3] = zonnig && rnd() < 0.4 ? 1 : 0;
  }
  function shirt(uit) { return uit.set(kleuren[Math.floor(rnd() * kleuren.length)]).multiplyScalar(0.86 + rnd() * 0.24); }
  function group(list, behind, fijnheid) {
    var n = list.length, L = lijst(Math.max(1, n)), G = { behind: behind, sit: [inst('zit', L, n, fijnheid)], stand: [inst('juich', L, n, fijnheid)], base: [], up: new Uint8Array(n) }, sk = new THREE.Color();
    G.stand.forEach(function (m) { m.visible = false; });
    list.forEach(function (s, i) {
      persoon(L, i); var br = 0.94 + rnd() * 0.14, ho = 0.93 + rnd() * 0.12, sch = new THREE.Vector3(br, ho, br);
      Q.setFromAxisAngle(Y, Math.atan2(-s.face[0], s.face[1]) + (rnd() - 0.5) * 0.4); Mx.compose(T3([s.x, s.y, s.z]), Q, sch); shirt(sk);
      G.sit[0].setMatrixAt(i, Mx); G.sit[0].setColorAt(i, sk); G.stand[0].setMatrixAt(i, zero); G.stand[0].setColorAt(i, sk);
      G.base.push({ p: T3([s.x, s.y, s.z]), q: Q.clone(), ph: rnd() * 6.28, s: sch });
    });
    G.sit.concat(G.stand).forEach(function (m) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
    C.groups.push(G); return G;
  }
  group(all.filter(function (s) { return !s.behind && s.voor; }), false, 1);   /* eerste vier rijen: fijner model */
  group(all.filter(function (s) { return !s.behind && !s.voor; }), false, 0);
  group(all.filter(function (s) { return s.behind; }), true, 0);       // de tribune achter de camera: alleen tijdens de vlucht
  ['front', 'back'].forEach(function (k) {
    var list = cs.vip.filter(function (s) { return (k === 'back') === !!s.behind; }), n = list.length, L = lijst(Math.max(1, n)), body = inst('staan', L, n, 0), een = new THREE.Vector3(1, 1, 1), sk = new THREE.Color();
    list.forEach(function (s, i) { persoon(L, i, true); Q.setFromAxisAngle(Y, Math.atan2(-s.face[0], s.face[1])); Mx.compose(T3([s.x, s.y, s.z]), Q, een); body.setMatrixAt(i, Mx); if (rnd() < 0.5) sk.set('#1d2230'); else shirt(sk); body.setColorAt(i, sk); });
    body.instanceMatrix.needsUpdate = true; if (body.instanceColor) body.instanceColor.needsUpdate = true; body.userData.behind = k === 'back';
  });
  C.groups.forEach(function (G) { G.sit.concat(G.stand).forEach(function (m) { m.userData.behind = G.behind; }); });
  /* flitsende camera's, alleen 's avonds en binnen */
  C.flits = []; if (isDonker(E) && C.groups[1].base.length) for (var fl = 0; fl < 5; fl++) { var fs = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xf2f6ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); fs.visible = false; fs.userData.na = 0; G3.scene.add(fs); C.meshes.push(fs); C.flits.push(fs); }
  G3.crowd = C;
}
/* juichen: een groot deel van het publiek staat recht, armen omhoog, en springt */
function crowdCheer(strength) {
  var C = G3 && G3.crowd; if (!C) return;
  C.cheerUntil = performance.now() + 2700;
  var share = Math.min(0.85, 0.45 + 0.3 * (strength || 1));
  C.groups.forEach(function (G) { for (var i = 0; i < G.base.length; i++) G.up[i] = Math.random() < share ? 1 : 0; });
}
function updateCrowd(now, tour) {
  var C = G3.crowd; if (!C) return;
  C.meshes.forEach(function (m) { if (m.userData.behind) m.visible = !!tour && (m.visible || true); });
  var on = now < C.cheerUntil, vast = VAST.aan && !tour;
  C.flits.forEach(function (s) { if (now > s.userData.na) { var b0 = C.groups[1].base; s.position.copy(b0[Math.floor(Math.random() * b0.length)].p); s.position.y += 1.05; s.userData.t = now; s.userData.na = now + (on ? 250 : 900) + Math.random() * (on ? 900 : 5200); } var a = (now - s.userData.t) / 130; s.visible = a < 1; if (s.visible) { s.scale.setScalar(1.5 * (1 - a * 0.5)); s.material.opacity = 1 - a; } });
  if (vast) { C.groups.forEach(function (G) { G.sit.concat(G.stand).forEach(function (m) { m.visible = false; }); }); return; }   /* staat al op de foto */
  /* een deel van het publiek leeft: wiegen, voorover buigen, wat praten met de buur */
  if (!on && !C.wasCheer) [0, 1].forEach(function (gi) {
    var Mi = new THREE.Matrix4(), Pi = new THREE.Vector3(), Qi = new THREE.Quaternion(), Ei = new THREE.Euler(), ti = now / 1000, G0 = C.groups[gi], nl = Math.min(gi ? 160 : 120, G0.base.length), sm = G0.sit[0];
    for (var li = 0; li < nl; li++) { var bl = G0.base[li], wg = Math.sin(ti * (0.7 + (li % 7) * 0.13) + bl.ph); Ei.set(li % 3 ? -0.05 - 0.07 * wg : 0.02 * wg, li % 4 ? 0 : 0.5 * wg, (li % 3 ? 0.03 : 0.1) * wg); Qi.setFromEuler(Ei).premultiply(bl.q); Pi.copy(bl.p); if (li % 11 === 0) Pi.y += Math.max(0, wg) * 0.12; Mi.compose(Pi, Qi, bl.s); sm.setMatrixAt(li, Mi); }
    sm.instanceMatrix.updateRange.offset = 0; sm.instanceMatrix.updateRange.count = nl * 16; sm.instanceMatrix.needsUpdate = true;
  });
  if (on || C.wasCheer) publiekZet(C, now, on, on ? Math.min(1, (C.cheerUntil - now) / 500) : 0);
  C.groups.forEach(function (G) { var vis = !G.behind || !!tour; G.sit.forEach(function (m) { m.visible = vis; }); G.stand.forEach(function (m) { m.visible = vis && on; }); });
}
/* zet iedereen op zijn stoel, of rechtstaand en springend (on) */
function publiekZet(C, now, on, fade) {
    var M = new THREE.Matrix4(), P = new THREE.Vector3(), t = now / 1000;
    C.groups.forEach(function (G) {
      for (var i = 0; i < G.base.length; i++) {
        var b = G.base[i];
        if (on && G.up[i]) { P.copy(b.p); P.y += Math.max(0, Math.sin(t * 8.5 + b.ph)) * 0.22 * fade; M.compose(P, b.q, b.s); G.stand[0].setMatrixAt(i, M); G.sit[0].setMatrixAt(i, C.zero); }
        else { M.compose(b.p, b.q, b.s); G.sit[0].setMatrixAt(i, M); G.stand[0].setMatrixAt(i, C.zero); }
      }
      G.sit.concat(G.stand).forEach(function (m) { m.instanceMatrix.updateRange.count = -1; m.instanceMatrix.needsUpdate = true; });
    });
    C.wasCheer = on;
}

/* Arena-stijl in 3D: alles wat voor het publiek hangt, zodat het juist over en achter de mensen komt */
var TILE_ASPECT = 2048 / 144;   // twee vakken per tegel: SwingLab en Linkworx
function logoWidth(c, h, label) { c.font = 'italic 800 ' + Math.round(h * 0.62) + 'px system-ui, -apple-system, Segoe UI, sans-serif'; return h * 0.82 + c.measureText(label).width; }
function stripes(c, x, y, w, hh, col) { c.fillStyle = col || '#2f7bff'; for (var k = 0; k < 2; k++) { var x0 = x + k * w * 0.55; c.beginPath(); c.moveTo(x0 + w * 0.45, y); c.lineTo(x0 + w * 0.7, y); c.lineTo(x0 + w * 0.25, y + hh); c.lineTo(x0, y + hh); c.closePath(); c.fill(); } }
function tileTex(E) {
  var acc = accHex(E), bk = E.bord || ['#0d1528', '#070b16'];
  var tex = canvasTex('tegel-' + acc + bk + SL_V + lxKlaar(), 2048, 144, function (c, w, hh) {
    var g = c.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, bk[0]); g.addColorStop(1, bk[1]); c.fillStyle = g; c.fillRect(0, 0, w, hh);
    var half = w / 2, ah = hh * 0.66, aw = slAdWidth(c, ah); drawSLAd(c, (half - aw) / 2 - 30, hh * 0.83, ah);       // vak 1: SwingLab
    c.fillStyle = LX_WIT; c.fillRect(half, 0, half, hh); lxTeken(c, half + half / 2 - 40, hh / 2, hh * 0.82);   // vak 2: Linkworx op wit
    stripes(c, half - 150, hh * 0.18, 90, hh * 0.64, acc); stripes(c, w - 150, hh * 0.18, 90, hh * 0.64, acc);
  });
  return tex;
}
function swingPlate(E) {
  var bk = (E && E.bord) || ['#0e1730', '#070b16'];
  return canvasTex('swinglab-plaat' + bk + SL_V, 640, 144, function (c, w, hh) { var g = c.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, bk[0]); g.addColorStop(1, bk[1]); c.fillStyle = g; c.fillRect(0, 0, w, hh); var ah = hh * 0.7, aw = slAdWidth(c, ah); drawSLAd(c, (w - aw) / 2, hh * 0.85, ah); });
}
function bigBoardTex(E) {
  var lab = sportLabel(), acc = accHex(E);
  return canvasTex('groot-bord-' + lab + acc + SL_V, 1024, 220, function (c, w, hh) {
    var g = c.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, '#101a33'); g.addColorStop(1, '#070b16'); c.fillStyle = g; c.fillRect(0, 0, w, hh);
    stripes(c, 30, 30, 100, hh - 60, acc); stripes(c, w - 160, 30, 100, hh - 60, acc);
    var sz = hh * 0.62, lh = hh * 0.5, lw = logoWidth(c, lh, lab), tot = sz + 40 + lw, x0 = (w - tot) / 2;
    drawSL(c, x0, (hh - sz) / 2, sz);                                                         // SwingLab-logo
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x0 + sz + 18, hh * 0.24, 3, hh * 0.52);
    drawLogo(c, x0 + sz + 40, hh * 0.74, lh, lab, '#fff', '#0b1222');
    c.strokeStyle = 'rgba(80,150,255,.9)'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, hh - 6);
  });
}
function paintScreen(cv) {
  var c = cv.getContext('2d'), w = cv.width, hh = cv.height;
  (function (c, w, hh) {
    var g = c.createLinearGradient(0, 0, w, hh); g.addColorStop(0, '#04122e'); g.addColorStop(0.55, '#0a2a6a'); g.addColorStop(1, '#0446c8'); c.fillStyle = g; c.fillRect(0, 0, w, hh);
    for (var k = 0; k < 4; k++) { c.strokeStyle = 'rgba(90,160,255,' + (0.5 - k * 0.1) + ')'; c.lineWidth = 6 - k; c.beginPath(); c.arc(w * 1.05, hh * 1.4, hh * (1.1 + k * 0.12), Math.PI * 1.05, Math.PI * 1.55); c.stroke(); }
    if (!MS) {
      var lab = sportLabel(), lw = logoWidth(c, 150, lab), sz = 170, tot = sz + 50 + lw, x0 = (w - tot) / 2;
      drawSL(c, x0, hh * 0.42 - sz / 2 - 20, sz);
      drawLogo(c, x0 + sz + 50, hh * 0.42 + 40, 150, lab);
      c.save(); c.translate(0, hh * 0.66); drawDuo(c, w, hh * 0.28, hh * 0.16); c.restore();
    }
    c.strokeStyle = 'rgba(120,180,255,.9)'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, hh - 8);
  })(c, w, hh);
  if (MS) {
    // live stand op het scherm, zoals in een echte arena
    c.fillStyle = 'rgba(3,8,22,.72)'; c.fillRect(40, hh * 0.08, w - 80, hh * 0.84);
    drawSL(c, 62, hh * 0.24 - 66, 66); drawLogo(c, 146, hh * 0.24, 70, sportLabel());
    [0, 1].forEach(function (t) {
      var y = hh * (0.47 + t * 0.27);
      c.fillStyle = MS.server === t ? '#B9E631' : 'rgba(255,255,255,.25)'; c.beginPath(); c.arc(84, y - 18, 10, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.font = '700 54px system-ui, sans-serif'; c.textBaseline = 'alphabetic';
      standRegel(c, t, 110, y, w - 200, 54); if (MS.winner != null) return;
      c.fillStyle = '#3d8dff'; c.fillRect(w - 140, y - 52, 100, 66); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(pointText(t), w - 90, y, 92); c.textAlign = 'left';
    });
  }
}
/* versie 181: naam, gespeelde sets en games. De cijfers schuiven op naar links, zodat ze in een lange wedstrijd niet over elkaar vallen */
function standRegel(c, t, x0, y, xg, maat) {
  var n = MS.sets.length, klein = n > 2 ? maat - 10 : maat, tien = MS.sets.some(function (s) { return s[0] > 9 || s[1] > 9; }), stap = (n > 2 ? 58 : 64) + (tien ? 16 : 0), nm = teamName(t), links = xg - 34 - n * stap, ruim = links - x0 - 14, m = maat;
  while (c.measureText(nm).width > ruim && m > maat * 0.6) { m -= 2; c.font = '700 ' + m + 'px system-ui, sans-serif'; }   /* versie 248: eerst kleiner, dan pas puntjes */
  if (c.measureText(nm).width > ruim) { while (nm.length > 3 && c.measureText(nm + '…').width > ruim) nm = nm.slice(0, -1); nm += '…'; }
  c.fillText(nm, x0, y);
  c.textAlign = 'right'; c.font = '700 ' + klein + 'px system-ui, sans-serif'; c.fillStyle = 'rgba(255,255,255,.55)';
  MS.sets.forEach(function (s, i) { c.fillText(String(s[t]), links + (i + 1) * stap, y); });
  c.textAlign = 'left'; c.font = '700 ' + maat + 'px system-ui, sans-serif'; c.fillStyle = '#fff';
  if (S.sport === 'pickleball' || MS.winner == null) c.fillText(String(S.sport === 'pickleball' ? MS.setsWon[t] : MS.games[t]), xg, y);
}
function screenTex() {
  var cv = document.createElement('canvas'); cv.width = 1024; cv.height = 440; paintScreen(cv);
  var tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4; tex.userData = { cv: cv }; return tex;
}
function refreshScreen() {
  VAST.scherm++;
  if (G3 && G3.arena && G3.arena.scr) { paintScreen(G3.arena.scr.userData.cv); G3.arena.scr.needsUpdate = true; }
  if (G3 && G3.arena && G3.arena.board) { paintBoard(G3.arena.board.userData.cv); G3.arena.board.needsUpdate = true; }
}
/* breed scorebord op de verre tribune (tennis, pickleball): logo's, en tijdens een wedstrijd de live stand */
function boardTex() { var cv = document.createElement('canvas'); cv.width = 1024; cv.height = 220; paintBoard(cv); var t = new THREE.CanvasTexture(cv); t.anisotropy = 4; t.userData = { cv: cv }; return t; }
function paintBoard(cv) {
  var c = cv.getContext('2d'), w = cv.width, hh = cv.height, E = env(), acc = accHex(E), lab = sportLabel();
  var g = c.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, '#101a33'); g.addColorStop(1, '#070b16'); c.fillStyle = g; c.fillRect(0, 0, w, hh);
  c.strokeStyle = 'rgba(80,150,255,.9)'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, hh - 6);
  if (!MS) {
    stripes(c, 30, 30, 100, hh - 60, acc); stripes(c, w - 160, 30, 100, hh - 60, acc);
    var dh = hh * 0.5; drawDuo(c, w, hh, dh * Math.min(1, (w - 340) / duoBreed(c, dh))); return;
  }
  // live stand: logo links, daarna per team naam, sets, games en punten
  drawSL(c, 22, 30, hh - 60);
  [0, 1].forEach(function (t) {
    var y = hh * (0.42 + t * 0.4);
    if (MS.winner == null) { c.fillStyle = MS.server === t ? '#B9E631' : 'rgba(255,255,255,.25)'; c.beginPath(); c.arc(200, y - 16, 9, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#fff'; c.font = '700 50px system-ui, sans-serif'; c.textBaseline = 'alphabetic';
    standRegel(c, t, 222, y, w - 220, 50); if (MS.winner != null) return;
    c.fillStyle = acc; c.fillRect(w - 150, y - 48, 120, 62); c.fillStyle = '#fff'; c.textAlign = 'center'; var pt = pointText(t); if (pt.length > 3) c.font = '700 38px system-ui, sans-serif'; c.fillText(pt, w - 90, pt.length > 3 ? y - 4 : y, 108); c.textAlign = 'left';
  });
}
/* tennis en pickleball: groot bord op de verre tribune, twee hoge lichtmasten (buiten) en plantenbakken */
function arenaExtras(E, g, item, post, lay, hw, L) {
  var m = 3.2, far = lay.sides[0];
  if (far) {
    var topZ = far.front[2] + far.rows * far.rise, dTop = far.rows * far.step;
    /* het bord staat boven de hoofden; bij een uitzicht rechts opzij, op twee palen */
    var opzij = E.uitzicht ? hw + 7.5 : 0, bw = E.uitzicht ? (S.sport === 'pickleball' ? 8 : 10.5) : lay.small ? 11.5 : S.sport === 'pickleball' ? 13 : 17, bh = bw * 220 / 1024, bz = topZ + (far.upper ? 1.5 : 1.75) + 1.3 - (bh - 2.6) / 2 + bh / 2 - 1.3, by = far.front[1] + dTop + (far.upper ? 0.3 : 0.6);
    if (E.uitzicht) [-1, 1].forEach(function (s) { var pl = new THREE.Mesh(new THREE.BoxGeometry(0.22, bz + 0.6, 0.22), post); pl.position.copy(T3([opzij + s * bw * 0.36, by + 0.1, (bz + 0.6) / 2])); item(pl); });
    var btex = boardTex(), bb = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.3), [post, post, post, post, new THREE.MeshBasicMaterial({ map: btex }), post]);
    g.userData.board = btex;
    bb.position.copy(T3([opzij, by, bz + (bh - 2.6) / 2])); item(bb);
    var nc = new THREE.MeshBasicMaterial({ color: new THREE.Color(accHex(E)) });
    var tl = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.1, 0.06, 0.06), nc); tl.position.copy(T3([opzij, by - 0.18, bz + (bh - 2.6) / 2 + bh / 2 + 0.03])); if (E.neon) item(tl);
  }
  if (false) {   /* versie 135: de lichtmasten horen nu bij het decor (bouwMasten) */
    // twee hoge lichtmasten achter de zijtribunes
    var lamp = new THREE.MeshBasicMaterial({ color: 0xfffdf2 });
    [-1, 1].forEach(function (sd) {
      var x = sd * (hw + m + 13), y = L + m + 3, pole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 14.4, 10), post);
      pole.position.copy(T3([x, y, 7.2])); pole.castShadow = true; item(pole);
      var head = new THREE.Group(), frame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.9, 0.4), post); head.add(frame);
      for (var r = 0; r < 2; r++) for (var k = 0; k < 4; k++) { var lm = new THREE.Mesh(new THREE.CircleGeometry(0.32, 16), lamp); lm.position.set(-1.2 + k * 0.8, -0.42 + r * 0.84, 0.21); head.add(lm); }
      head.position.copy(T3([x, y, 15])); head.lookAt(T3([0, L / 2, 0])); item(head);
    });
  }
  if (true) return;   /* versie 135: geen plantenbakken meer in de hoeken */
  var pot = M3('#1b1e24', { roughness: 0.6 }), leaf = M3('#3f7a3a', { roughness: 1, flatShading: true });
  [[-(hw + m - 0.7), L + m - 0.7], [hw + m - 0.7, L + m - 0.7], [-(hw + m - 0.7), L / 2 + 6]].forEach(function (q) {
    var pt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.6, 12), pot); pt.position.copy(T3([q[0], q[1], 0.3])); pt.castShadow = true; item(pt);
    var lf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), leaf); lf.position.copy(T3([q[0], q[1], 1.0])); lf.scale.set(1, 1.2, 1); lf.castShadow = true; item(lf);
  });
}
function buildArena3D(E) {
  if (G3.arena) { G3.scene.remove(G3.arena.g); ruimOp(G3.arena.g); G3.arena = null; }
  if (!E || !E.arena) return;
  var c = court(), hw = c.Wd / 2, L = c.L, g = new THREE.Group(), lay = standLayout(E);
  var acc = accHex(E), neonCore = new THREE.MeshBasicMaterial({ color: new THREE.Color(acc).lerp(new THREE.Color('#ffffff'), 0.25) }), neonHalo = new THREE.MeshBasicMaterial({ color: new THREE.Color(acc), transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false });
  function item(mesh, behind) { mesh.userData.behind = !!behind; g.add(mesh); return mesh; }
  function strip(len, p, rot, behind) {
    var a = new THREE.Mesh(new THREE.BoxGeometry(len, 0.045, 0.045), neonCore); a.position.copy(T3(p)); a.rotation.y = rot; item(a, behind);
    var b = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 0.22), neonHalo); b.position.copy(T3(p)); b.rotation.y = rot; item(b, behind);
  }
  function panel(len, hgt, p, rot, tex, behind) {
    var mat = new THREE.MeshBasicMaterial({ map: tex }), m = new THREE.Mesh(new THREE.BoxGeometry(len, hgt, 0.06), mat); m.position.copy(T3(p)); m.rotation.y = rot; return item(m, behind);
  }
  function tiled(len, hgt, p, rot, behind) {
    // herhalende tegels: elk logo houdt zijn verhoudingen, hoe lang het paneel ook is
    var t = tileTex(E).clone(); t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.repeat.set(Math.max(1, Math.round(len / (TILE_ASPECT * hgt))), 1);
    return panel(len, hgt, p, rot, t, behind);
  }
  lay.sides.forEach(function (sd, si) {
    var beh = sd.behind, np = segPieces(sd), fz = Math.max(0.9, sd.front[2]), topZ = sd.front[2] + sd.rows * sd.rise, dTop = sd.rows * sd.step;
    function stripAt(d, z) { if (!E.neon) return; for (var i = 0; i < np; i++) { item(segBox3D(new THREE.Group(), sd, i / np, (i + 1) / np, d - 0.022, d + 0.022, z - 0.022, z + 0.022, neonCore), beh); item(segBox3D(new THREE.Group(), sd, i / np, (i + 1) / np, d - 0.11, d + 0.11, z - 0.11, z + 0.11, neonHalo), beh); } }
    function panelAt(d, z0, hgt) {
      if (sd.type === 'arc') {   /* versie 137: in een bocht één doorlopend bord, zodat het logo niet platgedrukt wordt */
        var bl = segLen(sd, d), bk = E.bord || ['#0d1528', '#070b16'], hb = 144, wb = Math.round(hb * bl / hgt), tb = canvasTex('bocht' + wb + bk + SL_V + lxKlaar() + si % 2, wb, hb, function (c2, w, hh) { var gr = c2.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, bk[0]); gr.addColorStop(1, bk[1]); c2.fillStyle = gr; c2.fillRect(0, 0, w, hh); var ah = hh * 0.6, aw = slAdWidth(c2, ah), lb = lxBreed(hh * 0.85); if (duoBreed(c2, ah) < w * 0.92) drawDuo(c2, w, hh, ah); else if (si % 2 && lb < w * 0.94) { c2.fillStyle = LX_WIT; c2.fillRect(0, 0, w, hh); lxTeken(c2, w / 2, hh / 2, hh * 0.78); } else if (aw < w * 0.9) drawSLAd(c2, (w - aw) / 2, hh * 0.8, ah); });
        for (var bi = 0; bi < np; bi++) { var tt = tb.clone(); tt.needsUpdate = true; tt.repeat.set(1 / np, 1); tt.offset.set((np - 1 - bi) / np, 0); tt.anisotropy = 8; item(segBox3D(new THREE.Group(), sd, bi / np, (bi + 1) / np, d - 0.03, d + 0.03, z0, z0 + hgt, new THREE.MeshBasicMaterial({ map: tt })), beh); }
        return;
      }
      for (var i = 0; i < np; i++) {
        var p0 = segPt(sd, i / np, d), p1 = segPt(sd, (i + 1) / np, d), len = Math.sqrt((p1[0] - p0[0]) * (p1[0] - p0[0]) + (p1[1] - p0[1]) * (p1[1] - p0[1]));
        var t = tileTex(E).clone(); t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.repeat.set(Math.max(1, Math.round(len / (TILE_ASPECT * hgt))), 1);
        item(segBox3D(new THREE.Group(), sd, i / np, (i + 1) / np, d - 0.03, d + 0.03, z0, z0 + hgt, new THREE.MeshBasicMaterial({ map: t })), beh);
      }
    }
    panelAt(-0.16, 0, fz); stripAt(-0.2, fz + 0.03); stripAt(-0.2, 0.04);          // ledpaneel aan de voorkant met lijnen
    stripAt(dTop - 0.05, topZ + 0.04);                                             // bovenrand van de eerste ring
    if (sd.upper) {
      panelAt(dTop + 1.54, topZ + 2.2, 0.95);                                      // band boven de loges
      if (si === 0) { var sp = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.96, 0.06), new THREE.MeshBasicMaterial({ map: swingPlate(E) })); var pc = segPt(sd, 0.5, dTop + 1.5); sp.position.copy(T3([pc[0], pc[1], topZ + 2.68])); item(sp, beh); }
      stripAt(dTop + 1.5, topZ + 2.22); stripAt(dTop + 1.5, topZ + 3.17);
      stripAt(dTop + 2.9 + 11 * sd.step - 0.05, topZ + 2.2 + 11 * 0.48 * 1.15 + 0.05); // bovenrand van de tweede ring
    }
  });
  var post = M3('#0d0f13', { roughness: 0.4, metalness: 0.5 });
  if (S.sport !== 'padel' || E.uitzicht) { arenaExtras(E, g, item, post, lay, hw, L); G3.arena = { g: g, key: E.city + E.venue + S.sport, scr: null, board: g.userData.board || null }; G3.scene.add(g); refreshScreen(); return; }
  // groot scherm boven de overkant
  var stex = screenTex(), sm = new THREE.Mesh(new THREE.BoxGeometry(14, 6, 0.3), [post, post, post, post, new THREE.MeshBasicMaterial({ map: stex }), post]);
  sm.position.copy(T3([0, L + 13, 12.6])); item(sm);
  [-5, 5].forEach(function (x) { var cb = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 8, 6), post); cb.position.copy(T3([x, L + 13, 19.6])); item(cb); });

  G3.arena = { g: g, key: E.city + E.venue + S.sport, scr: stex };
  G3.scene.add(g);
}

/* de vlucht: een ronde boven het stadion, dalend tot achter je baseline */
var TOUR_MS = 6500;
function startTour() {
  if (window.SWINGLAB_VIEWER_NOTOUR) return false;
  S.tour = { t0: performance.now(), dur: window.__tourMs || TOUR_MS }; return true;
}
function renderTour(now, overlay) {
  var E = env(); if (!E) return false;
  var key = E.city + E.venue + S.sport;
  if (!G3.stad || G3.stadKey !== key) buildStadium3D(E);
  var c = court(), L = c.L, nY = L / 2, u = clamp((now - S.tour.t0) / S.tour.dur, 0, 1), e = u * u * (3 - 2 * u);
  var indoor = !E.outdoor, play = camFor(1), smal = E.hal && E.hal.breed < 25, R0 = smal ? E.hal.breed - 6 : indoor ? 21 : heeft(E, 'dakring') ? 23 : 27, H0 = smal ? 9.5 : indoor ? 12.5 : heeft(E, 'dakring') ? 21 : 23, R1 = nY - play.y, a = -1.75 * Math.PI * (1 - e);   // binnen: onder het dak blijven
  var R = R0 + (R1 - R0) * e, hgt = H0 + (play.z - H0) * Math.pow(e, 1.6);
  var pos = [Math.sin(a) * R, nY - Math.cos(a) * R, hgt], look = [0, nY + (L * 0.15) * e, 0.6 + 1.2 * e];
  var cam = G3.cam;
  cam.position.copy(T3(pos)); cam.lookAt(T3(look));
  // laatste deel: de camera glijdt precies in de spelcamera (plaats, richting en beeldhoek)
  var kb = clamp((u - 0.6) / 0.3, 0, 1); kb = kb * kb * (3 - 2 * kb);
  var fPlay = Math.min(H * 1.05, W * 0.6), fTour = (H / 2) / Math.tan(25 * Math.PI / 180), fe = fTour + (fPlay - fTour) * kb, Fh = H * (1 + 0.4 * kb);

  if (kb > 0) { var qT = cam.quaternion.clone(); cam.position.lerp(T3([CAM.x, CAM.y, CAM.z]), kb); cam.quaternion.slerpQuaternions(qT, new THREE.Quaternion(), kb); }
  cam.near = 0.1 + 0.2 * (1 - kb); cam.far = 600; cam.fov = 2 * Math.atan((Fh / 2) / fe) * 180 / Math.PI; cam.aspect = W / Fh; cam.setViewOffset(W, Fh, 0, 0.4 * H * kb, W, H); cam.updateProjectionMatrix();
  G3.stad.visible = true; G3.catcher.visible = false; decorZon(true); G3.zonVol = true;
  render3D(now, overlay ? 'overlay' : true);
  G3.stad.visible = false; G3.catcher.visible = true; decorZon(false);
  return true;
}

/* rond het veld, zoals bij een groot toernooi: per team een witte sofa met flessen, tassen, een handdoek en de rackets,
   een coach op zijn stoel, en bij tennis een scheidsrechter op zijn hoge stoel */
function removeCoach(H3) { if (!H3) return; [H3.g, H3.cloth && H3.cloth.g, H3.racket, H3.blob].forEach(function (g) { if (g) { G3.scene.remove(g); ruimOp(g); } }); }
function buildCourtside3D() {
  if (G3.props) {
    /* eerst de vorige mensen weghalen (anders bleven ze als bevroren figuren staan) */
    G3.props.coaches.concat(G3.props.ump || []).forEach(function (co) { removeCoach(co.H3); co.H3 = null; });
    G3.scene.remove(G3.props.g); ruimOp(G3.props.g); G3.props = null;
  }
  var E = env() || {}, c = court(), hw = c.Wd / 2, L = c.L, nY = L / 2, g = new THREE.Group(), zon = E.outdoor && sfeer(E) !== 'avond', acc = accHex(E), sportKl = SPORT_HEX[S.sport];
  var off = S.sport === 'padel' ? 2 : S.sport === 'tennis' ? 3.1 : 2.4, bx = -(hw + off), huis = (E.bord && E.bord[0]) || '#14203c', licht = E.hal ? '#b9b8b2' : E.iconic === 'wimbledon' ? '#e4e1d3' : '#dddcd6';
  var St = bouwer(), Pl = bouwer(), Me = bouwer(), Li = bouwer(), Gl = bouwer(), alle = [St, Pl, Me, Li, Gl], hoekNu = null;
  function zet(x, y, hoek) { hoekNu = new THREE.Matrix4().makeRotationY(hoek); hoekNu.setPosition(T3([x, y, 0])); alle.forEach(function (b) { b.basis = hoekNu; }); }
  function sticker(w, h, p, tex, hoek) { var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })), M = new THREE.Matrix4(); if (hoek) M.makeRotationFromEuler(new THREE.Euler(hoek[0], hoek[1] || 0, hoek[2] || 0)); M.setPosition(T3(p)); m.applyMatrix4(hoekNu.clone().multiply(M)); m.receiveShadow = true; g.add(m); }
  function vlek(w, d, p) { var m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), contactMat()); m.applyMatrix4(hoekNu.clone().multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(T3([p[0], p[1], 0.012])))); m.renderOrder = 1; g.add(m); }
  function fles(x, y, z, kl, dop, n, s) { s = s || 1; Pl.draai([[0, 0], [0.002, 0.031], [0.012, 0.034], [0.06, 0.034], [0.068, 0.031], [0.13, 0.031], [0.137, 0.034], [0.155, 0.031], [0.178, 0.013], [0.195, 0.013]].map(function (q) { return [q[0] * s, q[1] * s]; }), [x, y, z], kl, n); Pl.draai([[0, 0.017], [0.022, 0.016], [0.024, 0]].map(function (q) { return [q[0] * s, q[1] * s]; }), [x, y, z + 0.193 * s], dop, n); Pl.draai([[0.072, 0.0325], [0.126, 0.0325]].map(function (q) { return [q[0] * s, q[1] * s]; }), [x, y, z], '#f4f5f6', n); }
  function parasol(x, y, h, r) { Me.staaf([x, y, 0.05], [x, y, h + 0.34], 0.024, '#e4e6e8', 10); if (h > 2.2 && r > 1) { Pl.draai([[0, 0], [0, 0.3], [0.05, 0.3], [0.09, 0.24], [0.11, 0.05], [0.3, 0.045], [0.3, 0]], [x, y, 0], '#2a2e35', 20); } St.geo(parasolVorm(r, 0.42, E.iconic === 'wimbledon' ? '#1c4a30' : acc, '#f5f3ec'), new THREE.Matrix4().setPosition(T3([x, y, h])), '#ffffff'); for (var i = 0; i < 8; i++) { var a = i / 8 * 6.2832; Me.staaf([x, y, h - 0.12], [x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, h + 0.19], 0.007, '#cfd3d6', 4); } Pl.draai([[0, 0.02], [0.05, 0.016], [0.08, 0]], [x, y, h + 0.41], '#f0f0ee', 10); }
  function tas(x, y, kl, hoek, groot) {
    var s = new THREE.Shape(), k = groot ? 1.22 : 1; s.moveTo(-0.11, 0); s.quadraticCurveTo(-0.165, 0.01, -0.17, 0.2 * k); s.bezierCurveTo(-0.18, 0.5 * k, -0.14, 0.62 * k, 0, 0.62 * k); s.bezierCurveTo(0.14, 0.62 * k, 0.18, 0.5 * k, 0.17, 0.2 * k); s.quadraticCurveTo(0.165, 0.01, 0.11, 0); s.closePath();
    var ge = new THREE.ExtrudeGeometry(s, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.03, bevelSegments: 4, curveSegments: 10 }); ge.translate(0, 0.03, -0.065);
    var M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.14, hoek, 0, 'YXZ')); M.setPosition(T3([x, y, 0])); var oud = hoekNu, nieuw = hoekNu.clone().multiply(M); [St, Pl, Me].forEach(function (b) { b.basis = nieuw; });
    St.geo(ge, null, kl);
    var om = s.getPoints(10).map(function (p) { return [p.x * 1.19, 0.012, p.y * 1.045 + 0.03]; }); Pl.buis(om, 0.006, mengHex(kl, '#ffffff', 0.55), 5, 0.4);
    St.rond(0.24, 0.26 * k, 0.05, 0.022, [0, -0.125, 0.2 * k], mengHex(kl, '#000000', 0.22)); Pl.buis([[-0.1, -0.152, 0.3 * k], [0.1, -0.152, 0.3 * k]], 0.004, '#d8dade', 5);
    [-1, 1].forEach(function (z) { St.buis([[z * 0.07, 0.11, 0.56 * k], [z * 0.09, 0.19, 0.42 * k], [z * 0.1, 0.18, 0.22 * k], [z * 0.09, 0.11, 0.1 * k]], 0.016, '#1a1c21', 6, 0.4); }); St.buis([[-0.05, 0, 0.66 * k], [-0.03, 0, 0.71 * k], [0.03, 0, 0.71 * k], [0.05, 0, 0.66 * k]], 0.01, '#1a1c21', 6, 0.4);
    hoekNu = nieuw; sticker(0.13, 0.13, [0, -0.153, 0.19 * k], shirtLogoTex()); hoekNu = oud; [St, Pl, Me].forEach(function (b) { b.basis = oud; }); vlek(0.6, 0.45, [x, y]);
  }
  function koelkast(x) {
    var y = 0.08, kl = '#191c22'; vlek(0.8, 0.8, [x, y]);
    Pl.rond(0.035, 0.88, 0.5, 0.012, [x - 0.235, y, 0.46], kl); Pl.rond(0.035, 0.88, 0.5, 0.012, [x + 0.235, y, 0.46], kl); Pl.rond(0.5, 0.05, 0.52, 0.015, [x, y, 0.9], kl); Pl.rond(0.5, 0.12, 0.5, 0.015, [x, y, 0.08], kl); Pl.doos(0.46, 0.8, 0.02, [x, y + 0.235, 0.5], kl);
    Li.doos(0.42, 0.72, 0.01, [x, y + 0.2, 0.51], '#b9cede'); Li.doos(0.4, 0.012, 0.03, [x, y - 0.16, 0.865], '#ffffff');
    for (var r = 0; r < 3; r++) { var z = 0.16 + r * 0.24; Me.doos(0.43, 0.01, 0.4, [x, y, z], '#c3c8cd'); for (var k = 0; k < 5; k++) fles(x - 0.16 + k * 0.08, y - 0.12, z + 0.006, ['#bfe0f4', '#ff9a3a', '#d6ec4a'][r], ['#2f7bff', '#ffffff', '#1c1f25'][r], 8); }
    Gl.doos(0.43, 0.72, 0.008, [x, y - 0.245, 0.51], '#cfe4f2'); [[0.47, 0.03, 0, 0.13], [0.47, 0.03, 0, 0.88]].forEach(function (q) { Pl.rond(q[0], q[1], 0.03, 0.01, [x, y - 0.255, q[3]], '#0f1114'); }); [-1, 1].forEach(function (s) { Pl.rond(0.03, 0.78, 0.03, 0.01, [x + s * 0.22, y - 0.255, 0.505], '#0f1114'); }); Me.buis([[x + 0.19, y - 0.27, 0.62], [x + 0.19, y - 0.31, 0.6], [x + 0.19, y - 0.31, 0.44], [x + 0.19, y - 0.27, 0.42]], 0.009, '#d5d9dc', 6);
    [0, 1, 2].forEach(function (i) { St.rond(0.34 - i * 0.012, 0.055, 0.25, 0.024, [x - 0.03 + i * 0.008, y, 0.952 + i * 0.052], i === 1 ? acc : '#f4f3ef', [0, 0.05 * (i - 1), 0]); });
  }
  function bank(ti) {
    vlek(2.5, 1.35, [0, 0]);
    St.rond(3, 0.016, 1.55, 0.008, [0, -0.12, 0.006], mengHex(huis, '#000000', 0.25), null, 1);
    [-1, 1].forEach(function (s) {
      var x = s * 0.9; Me.buis([[x, 0.33, 0.03], [x, -0.27, 0.03], [x, -0.33, 0.07], [x, -0.35, 0.6], [x, -0.3, 0.655], [x, 0.24, 0.665]], 0.02, '#c4c9ce', 8, 0.35); Me.buis([[x, 0.3, 0.03], [x, 0.32, 0.5], [x, 0.4, 1.0]], 0.02, '#c4c9ce', 8, 0.35);
      St.rond(0.075, 0.045, 0.46, 0.02, [x, -0.06, 0.695], '#23262c'); Pl.rond(0.09, 0.025, 0.09, 0.01, [x, -0.3, 0.013], '#15171b'); Pl.rond(0.09, 0.025, 0.09, 0.01, [x, 0.3, 0.013], '#15171b');
    });
    Me.staaf([-0.9, -0.24, 0.35], [0.9, -0.24, 0.35], 0.018, '#c4c9ce', 8); Me.staaf([-0.9, 0.27, 0.35], [0.9, 0.27, 0.35], 0.018, '#c4c9ce', 8);
    Pl.rond(1.76, 0.045, 0.6, 0.018, [0, 0, 0.385], '#20242b'); Pl.rond(1.76, 0.5, 0.03, 0.014, [0, 0.355, 0.78], huis, [-0.16]);
    for (var k = -1; k <= 1; k++) { St.rond(0.575, 0.125, 0.57, 0.05, [k * 0.583, -0.015, 0.465], licht, null, 3); St.rond(0.575, 0.45, 0.115, 0.05, [k * 0.583, 0.275, 0.755], licht, [-0.16], 3); St.buis([[k * 0.583 - 0.25, 0.262, 0.965], [k * 0.583 + 0.25, 0.262, 0.965]], 0.006, acc, 5); }
    Pl.rond(1.6, 0.21, 0.02, 0.01, [0, -0.275, 0.245], huis); sticker(0.84, 0.19, [0, -0.288, 0.245], swingPlate(E));
    St.geo(doekVorm(0.42, [[0.155, 0.6], [0.175, 0.8], [0.25, 1.0], [0.335, 1.03], [0.41, 0.98], [0.42, 0.8], [0.41, 0.62]], '#f6f5f1', ti ? '#27416f' : acc), new THREE.Matrix4().makeTranslation(ti ? -0.55 : 0.55, 0, 0), '#ffffff');
    [['#bfe0f4', '#2f7bff'], ['#ff7a3a', '#ffffff'], ['#d6ec4a', '#1c1f25']].forEach(function (b, i) { fles(-0.3 + i * 0.1, -0.47, 0.016, b[0], b[1], 14, 1.15); });
    /* rackets op de zitting en ballen in een koker */
    var nPl = MS ? MS.teams[ti].length : (S.sport === 'tennis' ? 1 : 2);
    for (var pi = 0; pi < nPl; pi++) { var rk = makeRacket3D(S.sport), M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-Math.PI / 2 + 0.05, 0, (pi ? -1 : 1) * 1.25)); M.setPosition(T3([pi ? 0.18 : -0.2, -0.04, 0.55 + pi * 0.03])); rk.applyMatrix4(hoekNu.clone().multiply(M)); rk.traverse(function (o) { if (o.isMesh) o.castShadow = true; }); g.add(rk); }
    Pl.draai([[0, 0], [0, 0.038], [0.2, 0.038], [0.2, 0.034], [0.205, 0]], [0.05, -0.47, 0.016], '#e2e83a', 14); Pl.draai([[0.2, 0.04], [0.222, 0.04], [0.224, 0]], [0.05, -0.47, 0.016], '#1b1e24', 14);
    tas(ti ? 1.22 : -1.22, 0.05, ti ? '#2a8f9d' : mengHex(sportKl, '#000000', 0.12), 0.25, S.sport === 'tennis'); if (nPl > 1) tas(ti ? 1.24 : -1.24, -0.42, '#23262d', -0.5, false);
    koelkast(ti ? -1.38 : 1.38);
  }
  function stoel(x) {
    vlek(0.8, 0.8, [x, 0]); St.rond(0.47, 0.06, 0.45, 0.025, [x, 0, 0.44], '#23272f'); St.rond(0.46, 0.38, 0.05, 0.022, [x, 0.235, 0.77], '#23272f', [-0.16]);
    [-1, 1].forEach(function (s) { var a = x + s * 0.235; Me.buis([[a, -0.24, 0.02], [a, -0.19, 0.42], [a, 0.17, 0.42], [a, 0.27, 0.95]], 0.013, '#c9ced2', 7, 0.3); Me.staaf([a, 0.25, 0.02], [a, 0.1, 0.42], 0.013, '#c9ced2', 7); });
    St.buis([[x - 0.2, 0.285, 0.95], [x + 0.2, 0.285, 0.95]], 0.012, acc, 6);
  }
  /* de hoge stoel: ladder vooraan, voetplaat, gevoerde zitting, tablet, microfoon en buiten een parasol */
  function scheidsstoel(zS) {
    var F = zS - 0.47, kl = E.iconic === 'wimbledon' ? '#24533a' : E.surface === 'clay' ? '#5d4630' : mengHex(huis, '#ffffff', 0.14), al = '#c9cdd1';
    function op(z) { return [0.42 - 0.13 * z / zS, -0.62 + 0.38 * z / zS]; }
    vlek(1.4, 1.6, [0, -0.05]);
    [-1, 1].forEach(function (s) {
      Me.staaf([s * 0.42, -0.62, 0], [s * 0.29, -0.24, zS - 0.08], 0.024, al, 10); Me.staaf([s * 0.42, 0.52, 0], [s * 0.29, 0.24, zS - 0.08], 0.024, al, 10); Pl.rond(0.11, 0.05, 0.11, 0.02, [s * 0.42, -0.62, 0.025], '#15171b'); Pl.rond(0.11, 0.05, 0.11, 0.02, [s * 0.42, 0.52, 0.025], '#15171b');
      Me.staaf([s * 0.395, -0.54, 0.35], [s * 0.32, 0.3, zS * 0.78], 0.012, al, 7); Me.staaf([s * 0.395, 0.45, 0.35], [s * 0.32, -0.32, zS * 0.78], 0.012, al, 7);
      Me.buis([[s * 0.44, -0.66, zS * 0.42], [s * 0.38, -0.5, zS - 0.12], [s * 0.35, -0.32, zS + 0.23], [s * 0.35, -0.2, zS + 0.27], [s * 0.35, 0.2, zS + 0.27], [s * 0.33, 0.27, zS]], 0.014, al, 8, 0.35); St.rond(0.07, 0.04, 0.36, 0.018, [s * 0.35, -0.02, zS + 0.29], '#1f2228');
      Pl.rond(0.02, 0.46, 0.52, 0.01, [s * 0.315, 0, zS - 0.3], kl); sticker(0.5, 0.112, [s * 0.328, 0, zS - 0.26], swingPlate(E), [0, s * Math.PI / 2]);
    });
    for (var z = 0.28; z < F - 0.12; z += 0.29) { var q = op(z); Pl.rond(2 * q[0] - 0.03, 0.028, 0.13, 0.01, [0, q[1] + 0.02, z], '#2a2e35'); }
    Me.staaf([-0.39, 0.45, 0.35], [0.39, 0.45, 0.35], 0.014, al, 7); Me.staaf([-0.33, 0.33, zS * 0.65], [0.33, 0.33, zS * 0.65], 0.014, al, 7);
    Pl.rond(0.64, 0.03, 0.42, 0.012, [0, -0.4, F - 0.016], '#2a2e35'); Pl.rond(0.62, 0.05, 0.56, 0.02, [0, 0, zS - 0.1], kl);
    St.rond(0.52, 0.1, 0.5, 0.04, [0, -0.01, zS - 0.045], '#262a31', null, 3); St.rond(0.52, 0.6, 0.09, 0.04, [0, 0.28, zS + 0.33], '#262a31', [-0.12], 3); Pl.rond(0.55, 0.62, 0.025, 0.012, [0, 0.335, zS + 0.33], kl, [-0.12]); sticker(0.48, 0.108, [0, 0.352, zS + 0.36], swingPlate(E), [0.12, Math.PI]);
    Me.buis([[0.35, -0.19, zS + 0.28], [0.33, -0.33, zS + 0.33], [0.2, -0.42, zS + 0.35]], 0.01, '#8b9097', 6, 0.4); Pl.rond(0.27, 0.014, 0.19, 0.006, [0.16, -0.44, zS + 0.38], '#101216', [0.7]); Li.doos(0.24, 0.002, 0.16, [0.16, -0.444, zS + 0.387], '#6fa8e8');
    Me.buis([[-0.35, -0.2, zS + 0.28], [-0.34, -0.33, zS + 0.42], [-0.22, -0.4, zS + 0.56], [-0.13, -0.38, zS + 0.6]], 0.006, '#1a1c20', 6, 0.5); Pl.geo(new THREE.SphereGeometry(0.024, 10, 8), new THREE.Matrix4().makeScale(1, 1, 1.3).setPosition(T3([-0.11, -0.37, zS + 0.605])), '#15171b');
    fles(-0.24, -0.5, F, '#bfe0f4', '#2f7bff', 10);
    if (zon) { Me.staaf([0, 0.39, zS - 0.1], [0, 0.39, zS + 1.2], 0.016, '#e4e6e8', 8); parasol(0, 0.39, zS + 1.15, 0.92); }
  }
  var coaches = [];
  [[nY - 2.45, 0], [nY + 2.45, 1]].forEach(function (q) {
    var ti = q[1], cx = ti ? 1.95 : -1.95; zet(bx, q[0], Math.PI / 2); bank(ti); stoel(cx); if (zon) parasol(ti ? 0.75 : -0.75, 0.72, 2.35, 1.25);
    var cav = zuinigAv({ gender: Math.random() < 0.5 ? 'v' : 'm', skin: ['s0', 's1', 's2', 's3', 's4'][Math.floor(Math.random() * 5)], hair: 'eigen', hairCol: ['zwart', 'bruin', 'blond'][Math.floor(Math.random() * 3)], shirt: ti ? 'zwart' : 'sport', shorts: 'zwart', shoes: 'wit', extra: Math.random() < 0.3 ? 'pet' : 'geen' });
    coaches.push({ H3: null, av: cav, o: [bx - 0.03, q[0] + cx, 0], hoek: Math.PI / 2, team: ti, cheerUntil: 0 });   /* het echte model komt erbij zodra het geladen is */
  });
  var zS = S.sport === 'pickleball' ? 1.55 : 1.9, ux = hw + (S.sport === 'tennis' ? 1.8 : S.sport === 'padel' ? 1.55 : 1.7);
  zet(ux, nY, -Math.PI / 2); scheidsstoel(zS);
  var ump = { H3: null, av: zuinigAv({ gender: Math.random() < 0.5 ? 'v' : 'm', skin: ['s0', 's1', 's2', 's3'][Math.floor(Math.random() * 4)], hair: 'eigen', hairCol: 'bruin', shirt: 'navy', shorts: 'zwart', shoes: 'wit', extra: zon ? 'pet' : 'geen' }), o: [ux - 0.01, nY, zS - 0.49], hoek: -Math.PI / 2, team: 2, cheerUntil: 0 };
  [[St, glim({ roughness: 0.85, side: THREE.DoubleSide }, 0.25)], [Pl, glim({ roughness: 0.32 }, 0.55)], [Me, glim({ roughness: 0.28, metalness: 0.85 }, 1.1)]].forEach(function (q) { var m = q[0].klaar(q[1]); m.castShadow = m.receiveShadow = true; g.add(m); });
  g.add(Li.klaar(new THREE.MeshBasicMaterial({ vertexColors: true }))); var ruit = Gl.klaar(glim({ roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false }, 1.4)); ruit.renderOrder = 2; g.add(ruit);
  G3.props = { g: g, coaches: coaches, ump: ump, sport: S.sport, plek: E.city + E.venue, teams: MS ? MS.teams.map(function (t) { return t.length; }).join(',') : '' };
  G3.scene.add(g);
}
/* een echt mens die zit (dijen vooruit, onderbenen naar beneden, handen op de knieën) of rechtstaat om te juichen */
function poseSeated(H3, o, ang, cheer, now, dt) {
  var B = H3.B, w = { x: o[0], y: o[1], team: 0, faceW: new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang)) };
  H3.g.position.copy(T3([o[0], o[1], o[2] || 0])); H3.g.rotation.set(0, ang, 0);
  if (H3.act.idle) H3.act.idle.setEffectiveWeight(1); if (H3.act.walk) H3.act.walk.setEffectiveWeight(0); if (H3.act.run) H3.act.run.setEffectiveWeight(0);
  restPose(H3); applyBody(H3, bodyOf(H3.av)); if (!H3.voet) { voetRust(H3); gewrichtRust(H3); } H3.mixer.update(dt); applyBody(H3, bodyOf(H3.av)); H3.g.updateMatrixWorld(true);
  organic(H3, w, now, dt, 0);
  var F = w.faceW, Up = new THREE.Vector3(0, 1, 0), Sd = new THREE.Vector3().crossVectors(F, Up).normalize();
  if (!cheer) {
    var hipY = B.hips ? wpos(B.hips).y : 0.95; H3.g.position.y += 0.57 + (o[2] || 0) - hipY; H3.g.updateMatrixWorld(true);
    /* knieën wat open, licht voorover, handen losjes op de dijen */
    var z = function (b, h) { if (b) rotBoneWorld(b, new THREE.Quaternion().setFromAxisAngle(Sd, -h)); }, diep = (o[2] || 0) > 0.3 ? 0.04 : 0.2; z(B.spine0, diep * 0.4); z(B.spine1, diep * 0.35); z(B.spine2, diep * 0.25); z(B.neck, -diep * 0.35); z(B.head, -diep * 0.35);
    [['lUp', 'lLeg', 'lFoot', -1, 0], ['rUp', 'rLeg', 'rFoot', 1, 1]].forEach(function (k) {
      var up = B[k[0]], kn = B[k[1]], ft = B[k[2]]; if (!up || !kn || !ft) return;
      var d1 = wpos(kn).sub(wpos(up)).normalize(); rotBoneWorld(up, new THREE.Quaternion().setFromUnitVectors(d1, F.clone().multiplyScalar(0.96).addScaledVector(Sd, k[3] * 0.2).add(new THREE.Vector3(0, -0.08, 0)).normalize()));
      if (up.userData.sch) { kn.quaternion.copy(up.userData.sch.q); rolBot(up, up.userData.sch.as, wpos(kn).sub(wpos(up)).normalize(), new THREE.Vector3(0, -1, 0)); }   /* de knie plooit recht naar beneden */
      var d2 = wpos(ft).sub(wpos(kn)).normalize(); rotBoneWorld(kn, new THREE.Quaternion().setFromUnitVectors(d2, new THREE.Vector3(0, -1, 0).addScaledVector(F, k[4] ? 0.12 : -0.02).normalize()));
      if (H3.voet[k[4]]) { var fq = new THREE.Quaternion().setFromAxisAngle(Up, ang - k[3] * 0.22).multiply(H3.voet[k[4]].q), pq = new THREE.Quaternion(); ft.parent.getWorldQuaternion(pq); ft.quaternion.copy(pq.invert().multiply(fq)); ft.updateMatrixWorld(true); }
    });
    [['lArm', 'lFore', 'lHand', 'lLeg', -1, 'lUp', 'L'], ['rArm', 'rFore', 'rHand', 'rLeg', 1, 'rUp', 'R']].forEach(function (k) {
      if (!B[k[0]] || !B[k[3]]) return; var knee = wpos(B[k[3]]); ikArm(B[k[0]], B[k[1]], B[k[2]], knee.clone().lerp(wpos(B[k[5]]), diep > 0.1 ? 0.36 : 0.5).add(new THREE.Vector3(0, 0.1, 0)).addScaledVector(Sd, k[4] * 0.02), Sd.clone().multiplyScalar(k[4]).addScaledVector(F, -0.5).add(new THREE.Vector3(0, -0.2, 0)).normalize());
      var Fh = H3.fing && H3.fing[k[6]]; if (Fh) { zetHand(Fh, F.clone().addScaledVector(Sd, -k[4] * 0.35).add(new THREE.Vector3(0, -0.12, 0)).normalize(), new THREE.Vector3(0, -1, 0)); try { zetVingers(Fh, handFrame(Fh), vingerStand(0.24)); } catch (e) {} }
    });
  } else {
    var jj = Math.max(0, Math.sin(now / 1000 * 8 + o[1])) * 0.13; H3.g.position.y += jj; H3.g.position.addScaledVector(F, 0.5); H3.g.updateMatrixWorld(true);   /* recht voor zijn stoel */
    [['lArm', 'lFore', 'lHand', 1], ['rArm', 'rFore', 'rHand', -1]].forEach(function (k) {
      if (!B[k[0]]) return; var sh = wpos(B[k[0]]), hg = sh.clone().add(new THREE.Vector3(0, 0.6, 0)).addScaledVector(Sd, -k[3] * 0.16).addScaledVector(F, 0.06), pl = Sd.clone().multiplyScalar(-k[3]).normalize();
      if (H3.gw) sleutelbeen(H3, k[0].charAt(0), hg, pl, { o: 0, v: 0 }, 1); ikArm(B[k[0]], B[k[1]], B[k[2]], hg, pl);
    });
  }
  H3.g.visible = true; if (H3.racket) H3.racket.visible = false; if (H3.cloth) H3.cloth.g.visible = true;
  lookAtBall(H3, w, now, dt); placeClothing(H3, 1);
}
function updateCourtside(now, dt) {
  var Pp = G3.props; if (!Pp) return;
  dt = dt || 0.016;
  G3.beeld = (G3.beeld || 0) + 1;
  Pp.coaches.concat(Pp.ump || []).forEach(function (co, nr) {
    var id = modelFor(co.av), M = PLAYERS3D[id];
    if (!co.H3) { if (!M.ready) { loadModel(id); return; } co.H3 = makeRigged(co.av); co.H3.av = co.av; tintRig(co.H3, co.av, S.sport); }
    if (trainerOp(co) || (VAST.aan && VAST.wie.indexOf(co) >= 0)) { co.H3.g.visible = false; co.H3.cloth.g.visible = false; co.klaar = false; return; }
    /* versie 268: wie op een stoel zit beweegt traag, dus elk beeld is er maar een van de drie aan de beurt. Wie juicht springt, die telt altijd mee */
    var juicht = now < co.cheerUntil; co.dt = (co.dt || 0) + dt; if (!juicht && co.klaar && (nr + G3.beeld) % 3) return; co.klaar = !juicht;
    tintRig(co.H3, co.av, S.sport);
    poseSeated(co.H3, co.o, co.hoek, juicht, now, Math.min(co.dt, 0.15)); co.dt = 0;
  });
}

/* ---------- de trainer bij een training: komt het veld op met de ballenmand en geeft de ballen aan ---------- */
/* versie 240 (vraag van Victor: "maak de trainer die op het veld komt gelopen ook veel beter"): hij wandelt met de mand voor zich uit van zijn stoel naar zijn plek, bij padel door de deur van de kooi.
   Voor elke bal neemt hij er een uit de mand, brengt hem voor zich, gooit hem kort op en speelt hem rustig aan (FEED = zoveel ms voor de slag) */
var TRAINER = { on: false, w: null, H3: null, basket: null, spot: null }, FEED = { voor: 1350, pak: 1000, klaar: 500, gooi: 380 };
function trainerSpot() {
  var C = court(), nY = C.L / 2, d = S.sport === 'tennis' ? 5.6 : S.sport === 'padel' ? 3.6 : 3.0, ty = oefNu().dr.type;
  if (ty === 'serveown') return [C.Wd / 2 - 1.6, nY + 1.4];   /* jij slaat op: hij staat opzij, uit de baan van de bal */
  if (ty === 'serve') return [-0.8, C.L + 0.35];               /* hij slaat zelf op, van achter de lijn */
  return [0.7, nY + d];
}
function trainerSlag() { var ty = oefNu().dr.type; return ty === 'serve' ? OPSLAG[S.sport] : ty === 'overhead' ? 'lfh' : 'kfh'; }
/* waar zijn racket de bal raakt */
function feedOrigin() {
  var w = TRAINER.w; if (!TRAINER.on || !w || !TRAINER.arrived) return null;
  var k = w.slag || 'kfh', q = slagPlek(k); return [w.x - q[0], w.y - q[1], k === 'ste' ? 2.55 : k === 'lfh' ? 0.85 : 0.95];
}
function makeBasket() {
  var g = new THREE.Group(), steel = M3('#b9bec6', { metalness: 0.8, roughness: 0.35 }), black = M3('#16181c', { roughness: 0.85 }), rub = M3('#1b1d22', { roughness: 0.9 });
  var hgt = 0.95, s = 0.21;
  function rod(a, b, r) { var d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), steel); m.position.copy(a.clone().add(b).multiplyScalar(0.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.castShadow = true; g.add(m); }
  var V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) { rod(V(c[0] * s, 0.06, c[1] * s), V(c[0] * s, hgt, c[1] * s), 0.011); var wh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 12), rub); wh.rotation.z = Math.PI / 2; wh.position.set(c[0] * s, 0.03, c[1] * s); g.add(wh); });
  [-1, 1].forEach(function (zz) { rod(V(-s, 0.35, zz * s), V(s, 0.8, zz * s), 0.008); rod(V(s, 0.35, zz * s), V(-s, 0.8, zz * s), 0.008); });   // gekruiste stangen
  var bag = new THREE.Mesh(new THREE.BoxGeometry(2 * s - 0.01, 0.42, 2 * s - 0.01), black); bag.position.y = hgt - 0.22; bag.castShadow = true; g.add(bag);
  var lab = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshStandardMaterial({ map: shirtLogoTex(), transparent: true }));
  lab.position.set(0, hgt - 0.12, s + 0.001); g.add(lab);
  g.userData.wiel = g.children.filter(function (m) { return m.geometry.type === 'CylinderGeometry' && m.material === rub; }); g.userData.wiel.forEach(function (m) { m.rotation.order = 'YXZ'; });
  var balls3 = [], bm = ballMat(S.sport), r = S.sport === 'pickleball' ? 0.037 : 0.033;
  for (var i = 0; i < 20; i++) { var layer = Math.floor(i / 9), k = i % 9; var m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), bm); m.position.set(((k % 3) - 1) * 0.12 + (layer % 2) * 0.05, hgt - 0.04 + layer * 0.055, (Math.floor(k / 3) - 1) * 0.12 + (layer % 2) * 0.04); m.castShadow = true; g.add(m); balls3.push(m); }
  g.userData.balls = balls3; g.userData.sport = S.sport;
  G3.scene.add(g); return g;
}
function isTraining() { return !MS && !S.demo && (S.phase === 'countdown' || S.phase === 'play' || S.phase === 'done' || (S.phase === 'connected' && !isMatchMode() && !!hostPlayer())); }
function updateTrainer(now, dt) {
  var training = isTraining();
  if (!training) {
    if (TRAINER.on) { TRAINER.on = false; TRAINER.arrived = false; if (TRAINER.H3) { TRAINER.H3.g.visible = false; TRAINER.H3.cloth.g.visible = false; if (TRAINER.H3.racket) TRAINER.H3.racket.visible = false; } if (TRAINER.basket) TRAINER.basket.visible = false; }
    return null;
  }
  var co = G3.props && G3.props.coaches && G3.props.coaches[1]; if (!co) return null;
  if (TRAINER.co !== co) {   // nieuwe coaches: de vorige trainer weg, deze coach wordt de trainer
    if (TRAINER.H3) removeCoach(TRAINER.H3); TRAINER.H3 = null; TRAINER.on = false; TRAINER.co = co;
    if (TRAINER.basket) { G3.scene.remove(TRAINER.basket); ruimOp(TRAINER.basket); TRAINER.basket = null; }
  }
  var id = modelFor(co.av), M = PLAYERS3D[id]; if (!M.ready) { loadModel(id); return null; }
  if (!TRAINER.H3 || TRAINER.H3.modelId !== id || TRAINER.sport !== S.sport) {
    if (TRAINER.H3) removeCoach(TRAINER.H3);
    TRAINER.H3 = makeRigged(co.av); TRAINER.H3.av = co.av; TRAINER.sport = S.sport; TRAINER.on = false;   // andere sport: opnieuw opkomen
    if (TRAINER.basket) { G3.scene.remove(TRAINER.basket); ruimOp(TRAINER.basket); } TRAINER.basket = makeBasket();
  }
  var doel = trainerSpot(), hw = court().Wd / 2, nY = court().L / 2;
  if (!TRAINER.on) {
    TRAINER.on = true; TRAINER.arrived = false; TRAINER.spot = null;
    TRAINER.w = { name: 'Trainer', team: 1, idx: 9, kind: 'bot', hand: 'right', x: co.o[0] + 0.6, y: co.o[1], spd: 0, runPh: 0, av: co.av, sk: 'fh', cT: 0 };
  }
  var T = TRAINER.w, bk = TRAINER.basket, pad, i;
  if (!TRAINER.spot || dist2(TRAINER.spot, doel) > 0.3) {
    /* een nieuwe plek: de weg ernaartoe. Bij padel kan hij alleen door de deur bij het net */
    var nieuw = !TRAINER.spot; pad = [[T.x, T.y]]; if (S.sport === 'padel' && T.x < -hw) pad.push([-hw - 1.15, nY + 1.5], [-hw + 0.3, nY + 1.3]); pad.push(doel);
    TRAINER.len = [0]; for (i = 1; i < pad.length; i++) TRAINER.len.push(TRAINER.len[i - 1] + dist2(pad[i], pad[i - 1]));
    TRAINER.pad = pad; TRAINER.s = 0; TRAINER.spot = doel; TRAINER.arrived = false;
    if (nieuw) {   /* de ronde begint al: dan vertrekt hij dichter bij het veld, zodat je niet op hem moet wachten */
      var L0 = TRAINER.len[pad.length - 1]; if (S.phase !== 'connected') TRAINER.s = Math.max(0, L0 - (S.tour ? 12 : 6.2)); var p0 = padPunt(TRAINER.s), p1 = padPunt(TRAINER.s + 0.3); T.x = p0[0]; T.y = p0[1];
      TRAINER.r = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]); T.vx = 0.5 * Math.cos(TRAINER.r); T.vy = 0.5 * Math.sin(TRAINER.r); T.doelX = null; TRAINER.mand = null;
    }
  }
  var len = TRAINER.len[TRAINER.len.length - 1]; while (TRAINER.s < len && dist2(padPunt(TRAINER.s), [T.x, T.y]) < 0.95) TRAINER.s += 0.03;
  var naar = padPunt(TRAINER.s), rest = len - Math.min(len, TRAINER.s) + dist2(naar, [T.x, T.y]); T.tempo = 1.75; T.ver = rest;
  moveRunner(T, naar[0], naar[1], dt, now);
  if (!TRAINER.arrived && rest < 0.12 && T.spd < 0.25) TRAINER.arrived = true;
  /* de mand rolt voor hem uit, en komt aan zijn vrije hand te staan */
  if (T.spd > 0.35) TRAINER.r += draaiHoek(Math.atan2(T.vy, T.vx) - TRAINER.r) * (1 - Math.exp(-dt * 5));
  var fx = Math.cos(TRAINER.r), fy = Math.sin(TRAINER.r), vast = [doel[0] + 0.7, doel[1] - 0.04], mk = TRAINER.arrived ? 1 : smooth01((1.7 - rest) / 1.5), md = [T.x + fx * 0.66 - fy * 0.2 + T.vx / 7, T.y + fy * 0.66 + fx * 0.2 + T.vy / 7];
  md = [md[0] + (vast[0] - md[0]) * mk, md[1] + (vast[1] - md[1]) * mk]; var M0 = TRAINER.mand || (TRAINER.mand = md.slice()), mz = 1 - Math.exp(-dt * 7), dmx = (md[0] - M0[0]) * mz, dmy = (md[1] - M0[1]) * mz; M0[0] += dmx; M0[1] += dmy;
  bk.visible = true; bk.position.copy(T3([M0[0], M0[1], 0])); if (Math.hypot(dmx, dmy) > 0.004) bk.userData.wiel.forEach(function (m) { m.rotation.y = Math.atan2(dmy, dmx) + Math.PI / 2; });
  /* zijn vrije hand: op de rand van de mand, een bal nemen, voor zich houden, opgooien */
  var u = S.phase === 'play' && R && R.klaarT && R.volg && TRAINER.arrived && R.volg.dr.type !== 'serveown' ? R.nextLaunch - now : 1e9, sl = trainerSlag(), eigenOp = sl === 'ste' || sl === 'spa' || sl === 'spi', gooi = eigenOp ? TOSS[S.sport].ideal : FEED.gooi;
  var ax = T.x - M0[0], ay = T.y - M0[1], al = Math.hypot(ax, ay) || 1, rand = [M0[0] + ax / al * 0.19, M0[1] + ay / al * 0.19, 0.97], pak = [M0[0] - 0.05, M0[1], 1.03], voor = [T.x + (eigenOp ? 0.04 : 0.02), T.y - 0.44, eigenOp ? 1.25 : 1.08];
  T.rand = T.bal = null; var bal = null, hand = function (x) { if (x > FEED.pak) return lerp3(rand, pak, smooth01((FEED.voor - x) / (FEED.voor - FEED.pak))); var k = smooth01((FEED.pak - x) / (FEED.pak - Math.max(FEED.klaar, gooi + 80))), p = lerp3(pak, voor, k); p[2] += 0.08 * Math.sin(Math.PI * k); p[1] -= 0.1 * Math.sin(Math.PI * k); return p; };
  if (u > FEED.voor || u < 0) { if (al < 0.95) T.rand = rand; if (u < 0 || (R && R.inc && now - R.inc.t0 < 900)) T.rand = null; }
  else { if (u > FEED.pak - 90) T.rand = hand(u); else if (u > gooi - 60) T.bal = hand(u); }
  if (u > 0 && u < FEED.pak) {
    if (!eigenOp || sl !== T.slag || u > gooi) { T.slag = sl; T.sk = (SLAG[S.sport + '_' + sl] || SLAG[sl]).sk; } T.cT = R.nextLaunch; var ho = feedOrigin(); T.raak = ho;
    if (u > gooi) bal = hand(Math.min(FEED.pak, u + 75)); else { var g0 = hand(gooi + 1), D = gooi / 1000, tg = D - u / 1000, kg = tg / D; bal = [g0[0] + (ho[0] - g0[0]) * kg, g0[1] + (ho[1] - g0[1]) * kg, eigenOp ? opgooi(tg, D, ho[2]) : g0[2] + ((ho[2] - g0[2] + G / 2 * D * D) / D) * tg - G / 2 * tg * tg]; if (eigenOp && tg < OPDRAAG) T.bal = [bal[0], bal[1], opgooi(tg + 0.05, D, ho[2])]; }
  }
  toonVast('aan', bal, now, u < gooi);
  updateRigged(TRAINER.H3, T, now, null, dt);
  var left = Math.max(0, 20 - ((R && S.phase !== 'connected' && R.balls) || 0) - (bal ? 1 : 0));
  bk.userData.balls.forEach(function (m, i) { m.visible = i < left; });
  return T;
}
/* een punt op de weg van de trainer, s meter ver */
function padPunt(s) { var p = TRAINER.pad, l = TRAINER.len, i = 1; while (i < p.length - 1 && s > l[i]) i++; var k = clamp((s - l[i - 1]) / Math.max(0.01, l[i] - l[i - 1]), 0, 1); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k]; }

/* rackets in 3D, op ware grootte: oorsprong in het midden van het handvat, de kop naar boven, het blad kijkt naar voren */
/* versie 251: de kleuren en keuzes staan in rackets3d.js, ook het laadscherm gebruikt ze */
function racketDesign(av, sport) { return SwingRackets.ontwerp(av, sport); }
/* rackets in 3D, met jouw ontwerp: vorm en kleuren van frame, blad, grip en snaren */
var RACKET_CACHE = {};
function racketKleuren(d, sport) { return SwingRackets.kleuren(d, sport); }
function racketVorm(sport, shape) { return SwingRackets.vorm(sport, shape); }
/* versie 109: de modellen staan in rackets3d.js. In de hand een lichte versie, een keer gebouwd per ontwerp */
function makeRacket3D(sport, design) {
  design = design || racketDesign(null, sport);
  var key = sport + JSON.stringify(design);
  var rk = (RACKET_CACHE[key] || (RACKET_CACHE[key] = voegSamen(SwingRackets.maak(sport, racketVorm(sport, design.shape), racketKleuren(design, sport), false)))).clone(); rk._sch = {}; return rk;
}
/* de bal in 3D: vilt met naad (padel, tennis) of een gele bal met gaatjes (pickleball) */
function ballMat(sport) {
  var key = 'ball' + (sport === 'pickleball' ? 'p' : 't');
  var tx = canvasTex(key, 256, 128, function (c, w, h2) {
    if (sport === 'pickleball') {
      c.fillStyle = '#f0e03a'; c.fillRect(0, 0, w, h2);
      c.fillStyle = 'rgba(80,70,0,.55)'; for (var y = 16; y < h2; y += 28) for (var x = (y / 28 % 2) * 16 + 8; x < w; x += 32) { c.beginPath(); c.arc(x, y, 5, 0, Math.PI * 2); c.fill(); }
    } else {
      c.fillStyle = '#d4ec3a'; c.fillRect(0, 0, w, h2);
      for (var i = 0; i < 3000; i++) { c.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,220,.12)' : 'rgba(90,110,0,.12)'; c.fillRect(Math.random() * w, Math.random() * h2, 2, 2); }
      c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 5; c.beginPath();
      for (var x2 = 0; x2 <= w; x2 += 4) { var yy = h2 / 2 + Math.sin(x2 / w * Math.PI * 4) * h2 * 0.28; if (x2) c.lineTo(x2, yy); else c.moveTo(x2, yy); } c.stroke();
    }
  });
  return new THREE.MeshStandardMaterial({ map: tx, roughness: 0.85, emissive: new THREE.Color(sport === 'pickleball' ? '#3a3400' : '#2c3600'), emissiveIntensity: 0.6, depthFunc: THREE.AlwaysDepth });   /* altijd zichtbaar, maar hij bewaart wel zijn diepte: zo komt het net er alleen over als het er echt voor staat */
}
/* de streep achter de bal in 3D: een lint dat altijd naar de camera kijkt. vol = wat je echt ziet, door = heel licht waar een speler of het net ervoor staat, zo raak je de bal niet kwijt.
   CustomBlending zonder transparent: zo komt hij na het veld en de spelers, maar voor de bal, het net en het glas */
var STREEP_N = 44;
function streepTex(sport) {
  return canvasTex('balstreep' + (sport === 'pickleball' ? 'p' : 't'), 128, 32, function (c, w, h2) {
    var im = c.createImageData(w, h2), kl = sport === 'pickleball' ? [255, 226, 60] : [222, 246, 70], x, y, i, v, k, j;
    for (y = 0; y < h2; y++) for (x = 0; x < w; x++) {
      i = (y * w + x) * 4; v = Math.abs((y + 0.5) / h2 * 2 - 1); k = clamp(1 - v * 1.5, 0, 1) * (1 - x / w) * 0.75;
      for (j = 0; j < 3; j++) im.data[i + j] = Math.round(kl[j] + (255 - kl[j]) * k);
      im.data[i + 3] = Math.round(255 * Math.min(1, (1 - v) * 2.6) * Math.pow(1 - x / w, 0.45));
    }
    c.putImageData(im, 0, 0);
  });
}
function maakStreep() {
  var g = new THREE.BufferGeometry(), ix = [], i, uit = {};
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STREEP_N * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(STREEP_N * 4), 2).setUsage(THREE.DynamicDrawUsage));
  for (i = 0; i < STREEP_N - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix);
  [['vol', true], ['door', false]].forEach(function (x) {
    var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: streepTex(S.sport), side: THREE.DoubleSide, depthTest: x[1], depthWrite: false, fog: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }));
    m.renderOrder = 9; m.frustumCulled = false; m.visible = false; G3.scene.add(m); uit[x[0]] = m;
  });
  uit.g = g; return uit;
}
/* twee ballen staan van in het begin klaar, zodat hun materiaal al geladen is voor de eerste slag */
function zorgBallen(n) {
  while (G3.balls.length < Math.max(2, n)) { var m = new THREE.Mesh(G3.geo.sph, ballMat(S.sport)); m.castShadow = true; m.renderOrder = 10; m.visible = false; G3.scene.add(m); G3.balls.push({ m: m, st: maakStreep() }); }
}
/* versie 240: een vliegende bal is groter getekend, zodat je hem goed ziet. In een hand is hij bijna zo klein als echt, en hij groeit zodra hij vertrekt */
function balGroot(b, now, br) { var t = b.held ? (b.tossT0 ? now - b.tossT0 - balRem(b, now) : 0) : b.plan ? now - b.t0 : 1e3; if (b.opgooi || (b.held && S.sport === 'tennis')) t -= OPDRAAG * 1000; return 0.05 + (br - 0.05) * smooth01(t / 380); }
function zetStreep(st, b, now, br) {
  var l = b ? streepPunten(b, now, b.p3) : [], n = l.length, pos = st.g.attributes.position, uv = st.g.attributes.uv, i, a, c, q, k, d, z, vz = null, w, u;
  st.vol.visible = st.door.visible = n > 2; if (n < 3) return;
  for (i = 0; i < n; i++) {
    a = T3(l[Math.max(0, i - 1)].p); c = T3(l[Math.min(n - 1, i + 1)].p); q = T3(l[i].p); u = l[i].u;
    d = c.sub(a); k = G3.cam.position.clone().sub(q); z = d.cross(k); if (z.lengthSq() < 1e-8) z = vz ? vz.clone() : new THREE.Vector3(1, 0, 0); z.normalize(); if (vz && z.dot(vz) < 0) z.negate(); vz = z;
    w = br * 0.94 * (1 - u); pos.setXYZ(i * 2, q.x + z.x * w, q.y + z.y * w, q.z + z.z * w); pos.setXYZ(i * 2 + 1, q.x - z.x * w, q.y - z.y * w, q.z - z.z * w);
    u = 0.004 + u * 0.992; uv.setXY(i * 2, u, 0); uv.setXY(i * 2 + 1, u, 1);
  }
  pos.needsUpdate = uv.needsUpdate = true; st.g.setDrawRange(0, (n - 1) * 6); st.vol.material.opacity = l.dekking; st.door.material.opacity = l.dekking * 0.22;
}
function glowTex() { return canvasTex('glow', 64, 64, function (c, w) { var g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); }); }
/* het net in 3D: een doek met mazen dat doorhangt en golft */
function buildNet3D() {
  if (G3.net) { G3.net.forEach(function (m) { G3.scene.remove(m); ruimOp(m); }); }
  var NX = 48, NZ = 6, c = court(), hw = c.Wd / 2 + 0.3;
  /* versie 135: een zwart geknoopt net met een brede witte band, zoals op een toernooi */
  var tex = canvasTex('netmesh135', 64, 64, function (cx, w, h2) { cx.clearRect(0, 0, w, h2); cx.fillStyle = 'rgba(14,16,20,.10)'; cx.fillRect(0, 0, w, h2); cx.strokeStyle = 'rgba(13,15,19,.96)'; cx.lineWidth = 9; cx.strokeRect(0, 0, w, h2); cx.fillStyle = 'rgba(8,9,12,1)'; [[0, 0], [w, 0], [0, h2], [w, h2]].forEach(function (q) { cx.beginPath(); cx.arc(q[0], q[1], 9, 0, 6.3); cx.fill(); }); });
  var t2 = tex.clone(); t2.needsUpdate = true; t2.anisotropy = 8; t2.repeat.set(2 * hw / 0.075, 0.95 / 0.075);
  var geo = new THREE.PlaneGeometry(1, 1, NX, NZ), mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t2, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 1, vertexColors: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 150 }));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array((NX + 1) * (NZ + 1) * 3).fill(1), 3));   /* versie 258: een golf in het net vangt licht */
  var back = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x0b0d10, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
  var tgeo = new THREE.PlaneGeometry(1, 1, NX, 1), bandT = canvasTex('netband137', 512, 32, function (cx, w, hh) { cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, w, hh); for (var i = 0; i < 1400; i++) { cx.fillStyle = 'rgba(70,74,84,' + Math.random() * 0.09 + ')'; cx.fillRect(Math.random() * w, Math.random() * hh, 1 + Math.random() * 5, 1); } cx.strokeStyle = 'rgba(90,95,105,.55)'; cx.lineWidth = 1.3; cx.setLineDash([6, 4]); [5, hh - 5].forEach(function (y) { cx.beginPath(); cx.moveTo(0, y); cx.lineTo(w, y); cx.stroke(); }); }), tape = new THREE.Mesh(tgeo, M3('#ffffff', { map: bandT, side: THREE.DoubleSide, roughness: 0.6, emissive: new THREE.Color('#2a2a2a') })); bandT.wrapS = THREE.RepeatWrapping; bandT.repeat.set(hw * 1.6, 1);
  /* versie 137: echte netpalen met voet, dop, katrol en (rechts) een slinger; de maten worden door updateNet3D met de hoogte vermenigvuldigd */
  var posts = [-1, 1].map(function (sd) {
    var hg = netTop(hw) + 0.07, B = bouwer(), kl = env() && env().iconic === 'wimbledon' ? '#214a33' : '#30343b', h0 = -hg / 2; B.basis = new THREE.Matrix4().makeScale(1, 1 / hg, 1);
    B.draai([[0, 0], [0, 0.11], [0.018, 0.11], [0.03, 0.06], [0.05, 0.047], [hg - 0.05, 0.043], [hg - 0.045, 0.053], [hg - 0.012, 0.053], [hg, 0.035], [hg + 0.004, 0]], [0, 0, h0], kl, 18);
    B.rond(0.05, 0.11, 0.075, 0.012, [-sd * 0.03, 0, h0 + hg - 0.13], '#c5cace'); for (var hk = 0; hk < 6; hk++) B.rond(0.02, 0.016, 0.03, 0.006, [-sd * 0.05, 0, h0 + 0.12 + hk * (hg - 0.3) / 5], '#c5cace');
    if (sd > 0) { B.draai([[0, 0], [0, 0.035], [0.05, 0.035], [0.05, 0]], [0.04, 0, h0 + hg * 0.62], '#8b9198', 12, [0, 0, -Math.PI / 2]); B.staaf([0.1, 0, h0 + hg * 0.62], [0.1, -0.13, h0 + hg * 0.55], 0.009, '#c5cace', 8); B.staaf([0.1, -0.13, h0 + hg * 0.55], [0.17, -0.13, h0 + hg * 0.55], 0.013, '#15171b', 8); }
    var pm = B.klaar(glim({ roughness: 0.35, metalness: 0.4 }, 0.7)); pm.castShadow = true; return pm;
  });
  mesh.castShadow = true; tape.castShadow = true;
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t2, alphaTest: 0.5 });   // schaduw met het mazenpatroon
  /* de witte trekband in het midden (niet bij padel) */
  var trek = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 1, 1, NZ), M3('#f6f6f2', { side: THREE.DoubleSide, roughness: 0.6 })); trek.visible = S.sport !== 'padel';
  G3.net = [mesh, back, tape, posts[0], posts[1], trek]; G3.net.forEach(function (m) { G3.scene.add(m); });
  G3.netNX = NX; G3.netNZ = NZ; G3.netHW = hw;
}
function updateNet3D(now) {
  var c = court(), hw = G3.netHW, nY = c.L / 2, NX = G3.netNX, NZ = G3.netNZ, pos = G3.net[0].geometry.attributes.position, tp = G3.net[2].geometry.attributes.position;
  netHits = netHits.filter(function (n) { return now - n.t < 2600; });
  var W = NX + 1, P = pos.array, Q = tp.array, tk = G3.net[5].geometry.attributes.position, kl = G3.net[0].geometry.attributes.color, dx = 2 * hw / NX, iz, ix, i;
  for (ix = 0; ix <= NX; ix++) {
    var x = -hw + dx * ix, top = netTop(x), dans = netDans(x, now);
    for (iz = 0; iz <= NZ; iz++) { var fr = 1 - iz / NZ, z = 0.04 + (top - 0.04) * fr, o = netOffset(x, z, now); i = (iz * W + ix) * 3; P[i] = x; P[i + 1] = z + (dans - Math.abs(o) * 0.3) * fr; P[i + 2] = -(nY + o); }
    /* de witte band ligt precies op het net, anders schijnt het gaas erdoor */
    i = ix * 3; var j = i + W * 3, u = 0.075 / Math.max(0.01, P[i + 1] - P[j + 1]); Q[i] = Q[j] = x; Q[i + 1] = P[i + 1] + 0.005; Q[j + 1] = P[i + 1] - 0.075; Q[i + 2] = P[i + 2] + 0.002; Q[j + 2] = P[i + 2] + (P[j + 2] - P[i + 2]) * u + 0.002;
  }
  for (iz = 0; iz <= NZ; iz++) for (ix = 0; ix <= NX; ix++) {
    i = (iz * W + ix) * 3; var l = ix ? i - 3 : i, r = ix < NX ? i + 3 : i, b = iz ? i - W * 3 : i, d = iz < NZ ? i + W * 3 : i, hel = (P[l + 2] - P[r + 2]) / (P[r] - P[l]) * 0.7 - (P[b + 2] - P[d + 2]) / Math.max(0.05, P[b + 1] - P[d + 1]) * 0.7, li = clamp(1 + 22 * Math.max(0, hel - 0.03), 1, 11);
    kl.array[i] = kl.array[i + 1] = kl.array[i + 2] = li;
  }
  for (iz = 0; iz <= NZ; iz++) for (r = 0; r < 2; r++) { i = (iz * W + NX / 2) * 3; tk.setXYZ(iz * 2 + r, r ? 0.03 : -0.03, P[i + 1] - (iz ? 0 : 0.03), P[i + 2] + 0.006); }
  pos.needsUpdate = tp.needsUpdate = tk.needsUpdate = kl.needsUpdate = true;
  [-hw, hw].forEach(function (px, i) { var pm = G3.net[3 + i], hgt = netTop(px) + 0.07; pm.position.copy(T3([px, nY, hgt / 2])); pm.scale.set(1, hgt, 1); });
}
/* de padelkooi in 3D */
function buildCage3D() {
  if (G3.cage) { G3.scene.remove(G3.cage); ruimOp(G3.cage); G3.cage = null; }
  var c = court(); if (!c.glass) return;
  var hw = c.Wd / 2, L = c.L, nY = L / 2, g = new THREE.Group();
  /* versie 135: glas met schuine weerspiegelingen en een lichte rand per plaat */
  var ruit = canvasTex('ruit135', 256, 384, function (cx, w, h2) {
    cx.clearRect(0, 0, w, h2); var g0 = cx.createLinearGradient(0, 0, 0, h2); g0.addColorStop(0, 'rgba(214,234,255,.34)'); g0.addColorStop(0.5, 'rgba(200,226,250,.13)'); g0.addColorStop(1, 'rgba(205,230,250,.24)'); cx.fillStyle = g0; cx.fillRect(0, 0, w, h2);
    [[0.16, 0.2, 0.3], [0.44, 0.07, 0.2], [0.74, 0.13, 0.13]].forEach(function (q) { var x = q[0] * w, b = q[1] * w, gg = cx.createLinearGradient(x, 0, x + b, b * 0.4); gg.addColorStop(0, 'rgba(255,255,255,0)'); gg.addColorStop(0.5, 'rgba(255,255,255,' + q[2] + ')'); gg.addColorStop(1, 'rgba(255,255,255,0)'); cx.save(); cx.transform(1, 0, -0.34, 1, h2 * 0.17, 0); cx.fillStyle = gg; cx.fillRect(x, 0, b, h2); cx.restore(); });
    cx.strokeStyle = 'rgba(235,247,255,.75)'; cx.lineWidth = 3; cx.strokeRect(1, 1, w - 2, h2 - 2);
  });
  var glassFar = new THREE.MeshBasicMaterial({ map: ruit, color: isDonker(env()) ? 0xb4c4da : 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  var glassNear = glassFar.clone(); glassNear.opacity = 0.05;
  var steel = glim({ metalness: 0.45, roughness: 0.38 }, 0.8), steelNear = glim({ metalness: 0.45, roughness: 0.38, transparent: true }, 0.8), LED = bouwer();
  G3.cageNear = [{ m: glassNear, play: 0.035, tour: 0.5 }, { m: steelNear, play: 0.14, tour: 1 }];
  var meshTex = canvasTex('cagemesh-recht', 32, 32, function (cx, w) { cx.clearRect(0, 0, w, w); cx.strokeStyle = 'rgba(20,22,26,.9)'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(w / 2, 0); cx.lineTo(w / 2, w); cx.moveTo(0, w / 2); cx.lineTo(w, w / 2); cx.stroke(); });   // gelast gaas: rechte staven
  var gaasBij = null;
  function panel(x0, y0, x1, y1, z0, z1, kind, near) {
    var len = Math.hypot(x1 - x0, y1 - y0), hgt = z1 - z0, mat;
    if (kind === 'glass') mat = near ? glassNear : glassFar;
    else if (near && gaasBij) mat = gaasBij;
    else { var t = meshTex.clone(); t.needsUpdate = true; if (near) t.repeat.set(1, 1); else t.repeat.set(len / 0.14, hgt / 0.14); mat = new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: near ? 0.6 : 1, side: THREE.DoubleSide, depthWrite: false, alphaTest: 0.01, metalness: 0.5, roughness: 0.5 }); if (near) { G3.cageNear.push({ m: mat, play: 0.1, tour: 1 }); gaasBij = mat; } }
    var pg = new THREE.PlaneGeometry(len, hgt), n0 = kind === 'glass' ? Math.max(1, Math.round(len / 2)) : 0; if (n0) { var uv = pg.attributes.uv; for (var ui = 0; ui < uv.count; ui++) uv.setX(ui, uv.getX(ui) * n0); }
    if (mat === gaasBij) { var uw = pg.attributes.uv; for (var uj = 0; uj < uw.count; uj++) uw.setXY(uj, uw.getX(uj) * len / 0.14, uw.getY(uj) * hgt / 0.14); }   /* versie 268: het gaas dichtbij is een stof, de maat van de mazen zit in het vlak zelf */
    var m = new THREE.Mesh(pg, mat);
    m.position.copy(T3([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2])); m.rotation.y = Math.atan2(y1 - y0, x1 - x0); g.add(m);
  }
  /* versie 137: al het staal samen in twee vormen (ver en dichtbij), met voetplaten, bouten, glasklemmen, doppen en een deurlijst */
  var SV = bouwer(), SD = bouwer(), zwart = '#24272d', inox = '#c9ced3';
  function bw(near) { return near ? SD : SV; }
  function klem(x, y, z, hoek, near) {      /* ronde glasklem met een bout, aan beide kanten van de plaat */
    [-1, 1].forEach(function (s) { var n = [Math.sin(hoek) * s, -Math.cos(hoek) * s]; bw(near).staaf([x + n[0] * 0.034, y + n[1] * 0.034, z], [x + n[0] * 0.05, y + n[1] * 0.05, z], 0.03, inox, 10); var m = new THREE.Matrix4().makeRotationY(Math.atan2(n[0], -n[1])); m.setPosition(T3([x + n[0] * 0.05, y + n[1] * 0.05, z])); bw(near).geo(new THREE.CircleGeometry(0.03, 10), m, '#9aa1a8'); });
  }
  function post(x, y, hgt, near, hoek) {
    var B = bw(near); B.rond(0.07, hgt, 0.07, 0.01, [x, y, hgt / 2], zwart, null, 1); B.rond(0.2, 0.016, 0.2, 0.004, [x, y, 0.009], zwart, null, 1); B.rond(0.082, 0.02, 0.082, 0.006, [x, y, hgt + 0.006], '#0f1114', null, 1);
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(function (q) { B.staaf([x + q[0] * 0.073, y + q[1] * 0.073, 0.012], [x + q[0] * 0.073, y + q[1] * 0.073, 0.034], 0.011, inox, 6); });
    if (hoek != null) [0.35, 1.5, 2.65].forEach(function (z) { [-0.075, 0.075].forEach(function (o) { klem(x + Math.cos(hoek) * o, y + Math.sin(hoek) * o, z, hoek, near); }); });
  }
  function rail(x0, y0, x1, y1, z, near) { var len = Math.hypot(x1 - x0, y1 - y0); bw(near).rond(len, 0.05, 0.05, 0.008, [(x0 + x1) / 2, (y0 + y1) / 2, z], zwart, [0, Math.atan2(y1 - y0, x1 - x0), 0], 1); }
  [0, L].forEach(function (yb) {
    var near = yb === 0, dir = near ? 1 : -1;
    function Y(d) { return yb + dir * d; }
    panel(-hw, yb, hw, yb, 0, 3, 'glass', near); panel(-hw, yb, hw, yb, 3, 4, 'mesh', near);
    for (var x = -hw; x <= hw + 0.01; x += 2) if (!near || Math.abs(x) > hw - 0.1) post(x, yb, 4, near, 0);
    rail(-hw, yb, hw, yb, 4, near); rail(-hw, yb, hw, yb, 3, near);
    [-hw, hw].forEach(function (xs) {
      // panoramisch: glas over de hele zijkant, gaas alleen in de hoeken boven 3 m, een deur bij het net
      panel(xs, Y(0), xs, Y(nY - 1.7), 0, 3, 'glass', near); panel(xs, Y(0), xs, Y(2), 3, 4, 'mesh', near);
      panel(xs, Y(nY - 0.9), xs, Y(nY), 0, 3, 'glass', near);
      panel(xs, Y(nY - 1.7), xs, Y(nY - 0.9), 2.1, 3, 'glass', near);
      [0, 2, 4, 6, 8, nY - 1.7, nY - 0.9].forEach(function (d) { post(xs, Y(d), d < 2.01 ? 4 : 3, near, d > 0 ? Math.PI / 2 : null); });
      /* de deuropening: bovenlijst en een gevoerde stijl, en het openstaande deurblad tegen de kooi */
      var bx = bw(near), da = Y(nY - 1.7), db = Y(nY - 0.9), bu = xs > 0 ? 1 : -1; rail(xs, da, xs, db, 2.1, near); [da, db].forEach(function (y) { bx.rond(0.1, 1.9, 0.1, 0.035, [xs, y, 1.0], '#3a3f47', null, 2); });
      var dq = [xs + bu * 0.1, da], de = [xs + bu * 0.16, da - dir * 0.82]; [[dq, 0], [de, 0]].forEach(function (q) { bx.staaf([q[0][0], q[0][1], 0.04], [q[0][0], q[0][1], 2.06], 0.022, zwart, 8); }); [0.06, 1.05, 2.05].forEach(function (z) { bx.staaf([dq[0], dq[1], z], [de[0], de[1], z], 0.02, zwart, 8); }); bx.rond(0.03, 0.13, 0.05, 0.01, [de[0] + bu * 0.03, de[1] + dir * 0.06, 1.02], inox);
      rail(xs, Y(0), xs, Y(2), 4, near); rail(xs, Y(2), xs, Y(nY), 3, near); rail(xs, Y(0), xs, Y(nY), 0.03, near);
    });
  });
  // vier lichtmasten langs de kooi, zoals op de foto
  [-1, 1].forEach(function (sd) { [L * 0.22, L * 0.78].forEach(function (yy) {
    /* versie 137: een taps toelopende mast met voet, arm en twee ledlampen met koelribben */
    var x = sd * (hw + 0.7), B = bw(yy < L / 2), k = sd * 0.42;
    B.draai([[0, 0], [0, 0.2], [0.025, 0.2], [0.03, 0.1], [0.16, 0.088], [3.2, 0.07], [6.7, 0.052], [6.74, 0]], [x, yy, 0], zwart, 14); [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(function (q) { B.staaf([x + q[0] * 0.11, yy + q[1] * 0.11, 0.02], [x + q[0] * 0.11, yy + q[1] * 0.11, 0.06], 0.015, inox, 6); }); B.rond(0.02, 0.36, 0.1, 0.008, [x - sd * 0.085, yy, 0.8], '#3a3f47');
    SV.rond(0.07, 0.07, 1.3, 0.015, [x - sd * 0.08, yy, 6.6], zwart);
    [-0.36, 0.36].forEach(function (o) {
      var hx = x - sd * 0.32, hz = 6.62, M = new THREE.Matrix4().makeRotationZ(k); M.setPosition(T3([hx, yy + o, hz])); SV.geo(rondDoos(0.5, 0.07, 0.56, 0.02), M, zwart); for (var r = -3; r <= 3; r++) SV.geo(new THREE.BoxGeometry(0.44, 0.05, 0.012), M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.055, r * 0.07)), '#3a3f47');
      for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) LED.geo(new THREE.BoxGeometry(0.125, 0.012, 0.145), M.clone().multiply(new THREE.Matrix4().makeTranslation(a * 0.148, -0.038, b * 0.17)), '#fffaf0');
    });
  }); });
  g.add(SV.klaar(steel)); g.add(SD.klaar(steelNear)); g.add(LED.klaar(new THREE.MeshBasicMaterial({ vertexColors: true })));
  voegSamen(g, function (o) { return G3.cageNear.some(function (q) { return q.m === o.material; }); });
  g.children.forEach(function (o) { o.userData.dicht = G3.cageNear.some(function (q) { return q.m === o.material; }); });   /* de helft bij de camera staat nooit op de vaste foto */
  G3.cage = g; G3.scene.add(g);
}
/* licht per locatie: de zon buiten overdag, schijnwerpers binnen en 's avonds */
function setLights3D(E) {
  /* versie 135: vier sferen: dag, goud (lage zon), avond en hal */
  var c0 = court(), L = c0.L, hw = c0.Wd / 2, sf = sfeer(E), floodsOn = false;
  if (sf === 'goud') {
    G3.hemi.color.set('#f3d9d0'); G3.hemi.groundColor.set('#86614f'); G3.hemi.intensity = 0.78; G3.sun.color.set('#ffc083'); G3.sun.intensity = 1.35; G3.sun.position.copy(T3([-24, L + 16, 13]));
    G3.catcher.material.opacity = 0.4;
  } else if (sf === 'avond' || sf === 'hal') {
    // avond of binnen: vier lichtmasten, elk met een eigen schaduw; het hoofdlicht werpt zelf geen schaduw meer
    G3.hemi.color.set(sf === 'avond' ? '#c3d2ff' : '#dde5fb'); G3.hemi.groundColor.set('#30343c'); G3.hemi.intensity = E && E.hal ? 0.86 : 0.62; G3.sun.color.set('#ffffff'); G3.sun.intensity = 0.55; G3.sun.position.copy(T3([3, L * 0.35, 30]));
    floodsOn = 4; G3.catcher.material.opacity = 0.3;
  } else {
    // overdag: een lagere zon, zodat je het silhouet van elke speler duidelijk op de baan ziet
    G3.hemi.color.set('#dcebff'); G3.hemi.groundColor.set('#837e70'); G3.hemi.intensity = 0.8; G3.sun.color.set('#fff3df'); G3.sun.intensity = 1.6; G3.sun.position.copy(T3([-20, L * 0.3, 17]));
    G3.catcher.material.opacity = 0.5;
  }
  G3.sun.castShadow = !floodsOn;
  var z2 = G3.zon2; z2.color.copy(G3.sun.color); z2.intensity = G3.sun.intensity; z2.castShadow = G3.sun.castShadow; z2.target.position.copy(T3([0, L / 2, 0])); z2.target.updateMatrixWorld();
  z2.position.copy(z2.target.position).addScaledVector(zonRichting(E), 130); z2.shadow.needsUpdate = true;
  var spots = [[-hw - 3.5, -4], [hw + 3.5, -4], [-hw - 3.5, L + 4], [hw + 3.5, L + 4]];
  G3.floods.forEach(function (s, i) {
    var on = floodsOn;
    s.intensity = on ? 0.42 : 0; s.castShadow = !!on;
    var sp = spots[i];
    s.position.copy(T3([sp[0], sp[1], 17])); s.target.position.copy(T3([0, L / 2, 0])); s.target.updateMatrixWorld();
  });
  G3.sun.target.position.copy(T3([0, L / 2, 0])); G3.sun.target.updateMatrixWorld();
  var c = court(); G3.catcher.scale.set(c.Wd + 10, L + 12, 1); G3.catcher.position.copy(T3([0, L / 2, 0.003]));
  lighter3D(perf3.q);   /* een zwakke laptop blijft licht, ook op een nieuw veld */
}
var trainW = null;
function trainingParticipant(now) {
  if (MS || S.demo || !(S.phase === 'play' || S.phase === 'countdown' || S.phase === 'done' || S.phase === 'connected')) return null;
  var hp = hostPlayer(); if (!hp) return null;
  var bb = S.phase === 'play' && R && R.inc && !R.inc.judged && R.inc.sta ? R.inc : null, pl = oefNu(), tx = pl.x, ty = pl.y;
  if (!trainW || trainW.sport !== S.sport) trainW = { team: 0, idx: 0, kind: 'human', spd: 0, x: inCageXT(tx), y: ty, lastT: now, sport: S.sport, aard: trainW && trainW.aard };
  var dt = clamp((now - trainW.lastT) / 1000, 0.001, 0.05); trainW.lastT = now;
  if (bb) {
    /* versie 240: de slag staat vast zodra de bal vertrekt. Vroeger werd hij elk beeld opnieuw gekozen, en wisselde je speler nog van kant */
    if (trainW.voorBal !== bb) { trainW.voorBal = bb; trainW.slag = bb.slag; trainW.sk = (SLAG[S.sport + '_' + bb.slag] || SLAG[bb.slag]).sk; trainW.raak = bb.c; trainW.cT = bb.tContact; }
    tx = bb.sta[0]; ty = bb.sta[1];
  }
  moveRunner(trainW, inCageXT(tx), ty, dt, now);
  /* je opslag: de bal komt uit je zak in je vrije hand, je houdt hem voor je, en dan pas gaat hij omhoog */
  trainW.bal = trainW.rand = null;
  if (!bb && R && pl === R.volg && pl.dr.type === 'serveown' && (S.phase === 'play' || S.phase === 'countdown')) {
    if (pl.t0 == null) pl.t0 = now + (R.inc ? 450 : 0);
    var hs = hp.hand === 'left' ? -1 : 1, tv = now - pl.t0, zak = [trainW.x - 0.2 * hs, trainW.y + 0.02, 0.86], hand = opslagHand(trainW.x, trainW.y), hk = smooth01((tv - 330) / 480);
    if (tv > 0) { var hp0 = lerp3(zak, hand, hk); hp0[1] += 0.1 * Math.sin(Math.PI * hk); if (hk < 0.3) trainW.rand = hp0; else trainW.bal = hp0; }
    toonVast('vast', tv > 330 ? hp0.slice() : null, now);
  } else if (bb && bb.opgooi && now - bb.t0 < OPDRAAG * 1000) trainW.bal = ballPos(bb, now + 50);
  trainW.name = hp.name; trainW.hand = hp.hand; trainW.p = hp; trainW.av = hp.av || hp.avR || (hp.avR = botAvatar({ name: hp.name, team: 0, idx: 0 }));
  return trainW;
}
function liveOf(w, now) {
  if (w.kind !== 'human' || !w.p || !w.p.rk || now - w.p.rk.t > 600) return null;
  var ty = v3norm(w.p.rk.y), tz = v3norm(w.p.rk.z);
  if (w.team === 1) { ty = [-ty[0], -ty[1], ty[2]]; tz = [-tz[0], -tz[1], tz[2]]; }
  // vloeiend naar de nieuwste stand glijden (de telefoon stuurt 20 standen per seconde)
  var s = w.p.rkS; if (!s) s = w.p.rkS = { y: ty, z: tz, t: now };
  var k = 1 - Math.exp(-Math.min(0.1, (now - s.t) / 1000) * 22); s.t = now;
  s.y = v3norm([s.y[0] + (ty[0] - s.y[0]) * k, s.y[1] + (ty[1] - s.y[1]) * k, s.y[2] + (ty[2] - s.y[2]) * k]);
  s.z = v3norm([s.z[0] + (tz[0] - s.z[0]) * k, s.z[1] + (tz[1] - s.z[1]) * k, s.z[2] + (tz[2] - s.z[2]) * k]);
  return { y: s.y, z: s.z };
}
/* q = hoe licht het beeld is: 0 = volledig, en elke stap van STAP komt erbij. versie 268: eerst wat je niet ziet (de vaste laag, handen en schaduwen om het andere beeld), dan pas minder pixels en minder schaduwen.
   perf3.stap = hoe vaak elke soort al genomen is. Helpt minder pixels niet (dan is de processor te traag, niet de grafische kaart), dan wordt het beeld weer scherp (perf3.scherp) */
var STAP = ['', 'vast', 'zuinig', 'px', 'lamp', 'px', 'px', 'zon', 'px'], PX3 = [1, 0.75, 0.6, 0.5, 0.36], LICHTST = STAP.length - 1, perf3 = { t0: 0, n: 0, last: 0, q: 0, stap: {} };
function perfStap() { var s = perf3.stap = { vast: 0, zuinig: 0, px: 0, lamp: 0, zon: 0 }; for (var i = 1; i <= perf3.q; i++) s[STAP[i]]++; if (perf3.scherp) s.px = 0; }
perfStap();
/* een ander tabblad of een venster ervoor: de browser tekent dan bijna niets. Dat is geen trage laptop, dus opnieuw beginnen meten */
document.addEventListener('visibilitychange', function () { perf3.t0 = perf3.n = perf3.last = perf3.traag = 0; perf3.spikes = []; });
/* tekenprogramma's (shaders) nooit weggooien: anders moet elk volgend veld ze opnieuw maken, en dat hapert 1 tot 3 seconden */
function houdVast() { var p = G3.r.info.programs, i; if (!p || p.length === G3.vast) return; for (i = 0; i < p.length; i++) if (!p[i].blijft) { p[i].blijft = true; p[i].usedTimes++; } G3.vast = p.length; }
function lighter3D(q) {
  perfStap(); G3.px = -1;                           // pixelverhouding opnieuw instellen bij het volgende beeld
  if (perf3.stap.lamp) G3.floods.forEach(function (s) { s.castShadow = false; });
  if (perf3.stap.zon) G3.sun.castShadow = false;
}
function contactBlob() {
  var m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: canvasTex('blob', 64, 64, function (c, w) { var g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.6, 'rgba(0,0,0,.25)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); }), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1; G3.scene.add(m); return m;
}
function diagPaint() {
  var el = document.getElementById('diag');
  if (!DIAG.on) { if (el) el.hidden = true; return; }
  if (!el) { el = document.createElement('div'); el.id = 'diag'; document.body.appendChild(el); }
  el.hidden = false;
  var g = DIAG.gaps, avg = g.length ? Math.round(g.reduce(function (a, b) { return a + b; }, 0) / g.length) : 0, mx = g.length ? Math.max.apply(null, g) : 0;
  var d = DIAG.delays, dAvg = d.length ? Math.round(d.reduce(function (a, b) { return a + b; }, 0) / d.length) : null, dMx = d.length ? Math.max.apply(null, d) : null;
  el.textContent = 'Beeld: ' + (avg ? Math.round(1000 / avg) : '-') + ' fps, traagste ' + mx + ' ms · kwaliteit ' + perf3.q + '\nSlag aangekomen na: ' + (dAvg == null ? 'nog geen slag (klok wordt gelijkgezet)' : dAvg + ' ms gemiddeld, ' + dMx + ' ms traagste') + (DIAG.rtt != null ? ' · netwerk heen en terug ' + Math.round(DIAG.rtt) + ' ms' : '');
}
setInterval(diagPaint, 500);
addEventListener('keydown', function (e) { if ((e.key === 'd' || e.key === 'D') && !e.metaKey && !e.ctrlKey) { DIAG.on = !DIAG.on; diagPaint(); } });
function render3D(now, tourCam) {
  if (G3.weg) return false;
  if (!tourCam) { G3.dtLast = clamp((now - (G3.tPrev || now)) / 1000, 0.001, 0.05); G3.tPrev = now; }
  // te traag toestel? dan renderen we stap voor stap lichter (minder pixels, minder schaduwen). Helpt ook de lichtste stap niet, dan komt er een melding
  if (now < modelRust) { perf3.t0 = now; perf3.n = 0; perf3.spikes = []; }
  if (perf3.last && !window.__keep3d) { perf3.n++; if (!perf3.t0) perf3.t0 = now; if (now - perf3.t0 > 3000) { var avg = (now - perf3.t0) / perf3.n;
    if (perf3.px && !S.tour) { if (avg > perf3.px * 0.92) { perf3.scherp = true; lighter3D(perf3.q); } perf3.px = 0; }   /* minder pixels hielp niet: het ligt aan de processor, dus mag het beeld scherp blijven */
    if (avg > (S.tour ? 90 : perf3.q < 2 ? 27 : 45) && perf3.q < LICHTST) {   /* de vlucht toont het hele stadion en mag wat zwaarder zijn. De eerste twee stappen zie je niet, dus die komen vroeger */
      do { perf3.q++; } while (perf3.q < LICHTST && ((avg > 80 && perf3.q < 2) || (perf3.scherp && STAP[perf3.q] === 'px'))); perf3.px = STAP[perf3.q] === 'px' && !perf3.scherp ? avg : 0;
      lighter3D(perf3.q); if (window.console) console.warn('SwingLab: 3D lichter gemaakt (stap ' + perf3.q + ' ' + STAP[perf3.q] + ', ' + Math.round(avg) + ' ms per beeld)'); }
    else if (START.traag && !S.tour) { perf3.traag = avg > 110 ? (perf3.traag || 0) + 1 : 0; START.traag(perf3.traag > 1); }   // onder de 9 beelden per seconde klopt de timing niet meer
    perf3.t0 = now; perf3.n = 0; } }
  if (perf3.last && !window.__keep3d) {
    var gap = now - perf3.last; DIAG.gaps.push(Math.round(gap)); if (DIAG.gaps.length > 90) DIAG.gaps.shift();
    if (gap > 250 && now >= modelRust) { perf3.spikes = (perf3.spikes || []).filter(function (t) { return now - t < 6000; }); perf3.spikes.push(now);
      if (perf3.spikes.length >= 2 && perf3.q < 4) { perf3.q++; perf3.spikes = []; lighter3D(perf3.q); if (window.console) console.warn('SwingLab: haperingen, 3D lichter (stap ' + perf3.q + ')'); } }
  }
  perf3.last = now;
  try {
    if (G3.sport !== S.sport || G3.kooiLicht !== isDonker(env())) { G3.sport = S.sport; G3.kooiLicht = isDonker(env()); buildNet3D(); buildCage3D(); G3.balls.forEach(function (b) { b.m.material = ballMat(S.sport); b.st.vol.material.map = b.st.door.material.map = streepTex(S.sport); }); }
    var Ec = env(), ck = Ec ? Ec.city + Ec.venue + S.sport : '';
    if (!G3.crowd || G3.crowd.key !== ck) buildCrowd3D(Ec);
    if ((G3.arena ? G3.arena.key : '') !== (Ec && Ec.arena ? ck : '')) buildArena3D(Ec);
    if (G3.arena) G3.arena.g.children.forEach(function (o) { if (o.userData.behind) o.visible = !!tourCam; });
    var vast = VAST.aan && !tourCam;
    if (RANDLAAG) RANDLAAG.m.visible = !tourCam && !!RANDLAAG.tex && !vast;
    var tk = MS ? MS.teams.map(function (t) { return t.length; }).join(',') : '';
    var built = false;
    if (!G3.props || G3.props.sport !== S.sport || G3.props.teams !== tk || (Ec && G3.props.plek !== Ec.city + Ec.venue)) { buildCourtside3D(); built = true; }
    if (built && !tourCam && bouwStap(0.6)) { G3.compiled = false; return true; }
    if ((built || !G3.compiled) && G3.r && G3.r.compile && G3.cam) { zorgBallen(2); try { G3.r.compile(G3.scene, G3.cam); } catch (e) {} G3.compiled = true; if (!tourCam && bouwStap(0.85)) return true; }
    updateCrowd(now, tourCam); updateCourtside(now, G3.dtLast || 0.016); randWerk(now); updateTrainer(now, G3.dtLast || 0.016);
    vastStil(vast); G3.props.g.visible = !vast; if (G3.arena) G3.arena.g.visible = !vast; if (G3.cage && G3.cage.vast !== vast) { G3.cage.vast = vast; G3.cage.children.forEach(function (o) { o.visible = o.userData.dicht || !vast; }); }
    if (G3.cageNear) G3.cageNear.forEach(function (o) { var v = tourCam ? o.tour : o.play; if (o.m.opacity !== v) { o.m.opacity = v; o.m.depthWrite = v > 0.9; } });
    var px = Math.min(DPR, 1.5) * PX3[Math.min(perf3.stap.px, PX3.length - 1)];
    if (G3.w !== W || G3.h !== H || G3.px !== px) { G3.r.setPixelRatio(px); G3.r.setSize(W, H, false); G3.w = W; G3.h = H; G3.px = px; }
    var f = Math.min(H * 1.05, W * 0.6), cam = G3.cam;
    if (!tourCam) {
      spelCamera(cam);
    }
    var E = env(), vk = E ? E.city + E.venue : '';
    if (G3.venue !== vk) { G3.venue = vk; setLights3D(E); }
    // spelers
    var list = MS ? MS.who.slice() : [], tp = trainingParticipant(now); if (tp) list.push(tp); if (VOOR.wie && !MS) list = list.concat(VOOR.wie);
    G3.humans.forEach(function (H3) { H3.g.visible = false; H3.used = false; if (H3.racket && H3.rig) H3.racket.visible = false; if (H3.cloth) H3.cloth.g.visible = false; if (H3.blob) H3.blob.visible = false; });
    var dt3 = G3.lastT ? clamp((now - G3.lastT) / 1000, 0.001, 0.05) : 0.016; G3.lastT = now;
    list.forEach(function (w) {
      if (!w._wid) w._wid = ++WID;
      var H3 = null; for (var i = 0; i < G3.humans.length; i++) if (G3.humans[i].wid === w._wid) H3 = G3.humans[i];
      if (!H3) { for (var j = 0; j < G3.humans.length; j++) if (!G3.humans[j].used && !list.some(function (o) { return o._wid === G3.humans[j].wid; })) { H3 = G3.humans[j]; break; } }
      var avw = w.av || botAvatar(w), want = modelFor(avw), Mw = PLAYERS3D[want];
      if (!Mw.ready) loadModel(want);
      if (H3 && Mw.ready && (!H3.real || H3.modelId !== want)) {   // het echte model is geladen of het uiterlijk is veranderd: vervangen
        G3.scene.remove(H3.g); ruimOp(H3.g); if (H3.cloth) { G3.scene.remove(H3.cloth.g); ruimOp(H3.cloth.g); } if (H3.racket) { G3.scene.remove(H3.racket); if (H3.g) H3.g.remove(H3.racket); } if (H3.blob) { G3.scene.remove(H3.blob); ruimOp(H3.blob); }
        var ix = G3.humans.indexOf(H3); H3 = makeRigged(avw); G3.humans[ix] = H3; stofRust();
      }
      if (!H3) { H3 = Mw.ready ? makeRigged(avw) : makeHuman3D(); G3.humans.push(H3); stofRust(); }
      H3.wid = w._wid; H3.used = true; H3.w = w;
      if (!H3.blob) H3.blob = contactBlob();
      H3.blob.visible = true; H3.blob.position.copy(T3([w.x, w.y, 0.006])); H3.blob.scale.set(0.95, 0.95, 1);
      if (H3.rig) updateRigged(H3, w, now, liveOf(w, now), dt3); else updateHuman3D(H3, w, now, liveOf(w, now));
    });
    // ballen
    var shown = balls.filter(function (b) { return b.p3; });
    zorgBallen(shown.length);
    var br = S.sport === 'pickleball' ? 0.12 : 0.11;
    G3.balls.forEach(function (B, i) {
      var b = shown[i]; B.m.visible = !!b; zetStreep(B.st, b, now, br); if (!b) return;
      B.m.position.copy(T3(b.p3)); B.m.scale.setScalar(balGroot(b, now, br)); B.m.rotation.x += 0.35; B.m.rotation.z += 0.12;

    });
    updateNet3D(now);
    if (perf3.stap.zuinig && !tourCam) { G3.r.shadowMap.autoUpdate = false; if ((G3.beeld || 0) % 2) G3.r.shadowMap.needsUpdate = true; } else G3.r.shadowMap.autoUpdate = true;
    G3.r.render(G3.scene, cam); houdVast(); G3.fout = 0; if (!tourCam) G3.spelKlaar = ck + tk;
    if (tourCam === true) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
    ctx.drawImage(G3.r.domElement, 0, 0, W, H);
    if (tourCam) return true;
    // namen boven de spelers
    ctx.font = '700 ' + Math.round(Math.max(11, H * 0.018)) + 'px system-ui, sans-serif'; ctx.textAlign = 'center';
    // de namen staan nu op de rug van het shirt (geen zwevende naamplaatjes meer)
    return true;
  } catch (e) { G3.fout = (G3.fout || 0) + 1; if (G3.fout < 4 && window.console) console.error('SwingLab 3D:', e); if (G3.fout === 120 && START.geen3D) START.geen3D('weg'); return false; }   /* één mislukt beeld is niet erg, twee seconden na elkaar wel */
}

/* ---------- Spelers als 3D-mensen ----------
   Elk figuur is een skelet: heupen, knieën, enkels, schouders, ellebogen, polsen en hoofd, in 3D berekend en in perspectief
   getekend met ronde, belichte ledematen. Lopen, wachthouding en slagbeweging, met het racket in de hand. */
var SHIRT_HEX = { wit: '#f2f2f2', streep: '#f2f2f2', zwart: '#1d1f24', camo: '#4a5a32', goud: '#e6b53a', regenboog: '#8a3ac8', navy: '#1d2a4a', rood: '#c43b3b', groen: '#2f7d4a', oranje: '#e07a2a', roze: '#ff5fa2', paars: '#6a3fc8', lichtblauw: '#8ec5f2', geel: '#f3cf3c', bordeaux: '#6d1f33', mint: '#9fdcc2', borstband: '#1d2a4a', krijtstreep: '#1d2a4a', golven: '#2f9fbf', retro: '#f3e6cc', bliksem: '#16181d', mozaiek: '#16181d', neon: '#121419', galaxy: '#1a1036', raglan: '#f4f4f4', sjerp: '#f4f4f4' };
function smooth01(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
function lerp3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
/* polspositie tijdens een slag (lokaal: x = sterke kant, y = vooruit, z = omhoog), op 4 momenten */
var SWING_KEYS = {
  fh:   [[0.14, 0.36, 1.0], [0.62, -0.42, 1.06], [0.5, 0.46, 1.0], [-0.3, 0.3, 1.46]],
  bh:   [[0.14, 0.36, 1.0], [-0.6, -0.32, 1.04], [-0.4, 0.46, 1.0], [0.46, 0.3, 1.5]],
  over: [[0.14, 0.36, 1.0], [0.3, -0.26, 1.95], [0.22, 0.36, 2.34], [-0.2, 0.36, 0.95]]
};
function swingWrist(kind, p) {
  var K = SWING_KEYS[kind] || SWING_KEYS.fh;
  if (p <= 0.25) return lerp3(K[0], K[1], smooth01(p / 0.25));
  if (p <= 0.45) return lerp3(K[1], K[2], smooth01((p - 0.25) / 0.2));
  return lerp3(K[2], K[3], smooth01((p - 0.45) / 0.55));
}
function armIK(S0, Wr, L1, L2, hint) {
  var d = [Wr[0] - S0[0], Wr[1] - S0[1], Wr[2] - S0[2]], len = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) || 0.001, maxL = L1 + L2 - 0.004;
  if (len > maxL) { var k = maxL / len; d = [d[0] * k, d[1] * k, d[2] * k]; Wr = [S0[0] + d[0], S0[1] + d[1], S0[2] + d[2]]; len = maxL; }
  var a = (L1 * L1 - L2 * L2 + len * len) / (2 * len), hh = Math.sqrt(Math.max(0, L1 * L1 - a * a)), u = [d[0] / len, d[1] / len, d[2] / len];
  var dt = hint[0] * u[0] + hint[1] * u[1] + hint[2] * u[2], pb = v3norm([hint[0] - dt * u[0], hint[1] - dt * u[1], hint[2] - dt * u[2]]);
  return { e: [S0[0] + u[0] * a + pb[0] * hh, S0[1] + u[1] * a + pb[1] * hh, S0[2] + u[2] * a + pb[2] * hh], w: Wr };
}
/* versie 218: hoe ver een slag is (0 = nog niet begonnen, 0,45 = raken, 1 = klaar). Elke slag duurt zo lang als bij een echte speler; w.voor is korter als er weinig tijd is */
function swingPhase(w, now) {
  if (!w.cT) return 0;
  var T = slagVanW(w), v = w.voor || T.v, n = T.n;
  if (now < w.cT - v) return 0;
  if (now <= w.cT) return 0.45 * (now - (w.cT - v)) / v;
  if (now < w.cT + n) return 0.45 + 0.55 * (now - w.cT) / n;
  return 0;
}
/* wanneer slaat de overkant? Net daarvoor maakt een speler een klein sprongetje */
function splitTijd(w) {
  var b = MS.ball; if (MS.state === 'rally' && b && !b.judged && b.recv && b.recv.team !== w.team) return b.tContact;
  var i = MS.srvInfo; if (!i || i.w.team === w.team) return 0;
  return MS.state === 'botServe' ? i.raak : MS.state === 'serveWait' && MS.heldBall && MS.heldBall.tossT0 ? (MS.heldBall.sla ? MS.heldBall.sla.t : MS.heldBall.tossT0 + TOSS[S.sport].ideal) : 0;
}
/* versie 274, vraag van Victor: een computer heet geen Bot meer maar heeft een korte echte naam, die past bij wie je ziet (m of v). De volgende drie liggen vast (BOTR), zodat de gsm ze al toont bij "Wie speelt met wie?".
   Niemand heet zoals iemand die meespeelt. Een naam mag geen woord zijn dat in de app voorkomt (woorden.tsv), anders blijft dat woord onvertaald */
var BOTNAAM = { m: 'Tom Leo Luca Hugo Noah Liam Adam Finn Milo Theo Enzo Nico Diego Omar Bram Lars Jens Arne Iker'.split(' '), v: 'Lina Mia Noor Lea Nina Sara Ana Elin Luna Kato Fien Lola Tess Ines Julia Eva Yara Lucy Amy Ella'.split(' ') }, BOTR = [];
function voornaam(n) { return String(n || '').trim().split(/\s+/)[0].toLowerCase(); }
function botNieuw(bezet, g, vast) {   /* vast = zijn figuur staat er al, dus man of vrouw blijft zo */
  var weg = bezet.map(voornaam); g = g === 'm' || g === 'v' ? g : Math.random() < 0.5 ? 'v' : 'm'; if (!vast && !botKan(g)) g = g === 'v' ? 'm' : 'v';
  var l = BOTNAAM[g].filter(function (n) { return weg.indexOf(n.toLowerCase()) < 0; }); return { n: TAAL.naam(l[Math.floor(Math.random() * l.length)]), g: g };
}
function botRij() {
  var mens = players.map(function (q) { return q.name; }), vn = mens.map(voornaam);
  for (var i = 0; i < 3; i++) {
    /* staat zijn figuur al klaar in de lobby, dan volgt de naam die figuur. Anders kiest de naam, zolang er zo'n figuur kan komen */
    var f = VOOR.bots[i], g = f && f.av ? f.av.gender : BOTR[i] && BOTR[i].g;
    if (!BOTR[i] || vn.indexOf(BOTR[i].n.toLowerCase()) >= 0 || BOTR[i].g !== g || !(f && f.av) && !botKan(g)) BOTR[i] = botNieuw(mens.concat(BOTR.map(function (q) { return q ? q.n : ''; })), g, !!(f && f.av));
    if (f && !f.av) f.g = BOTR[i].g;
  }
  return BOTR;
}
var BOTZ = '';
function botsZeg() { var l = botRij().map(function (q) { return q.n; }); BOTZ = l.join(); players.forEach(function (pl) { sendTo(pl, { type: 'bots', l: l }); }); }
function botAvatar(w) {
  if (w.av) return w.av;
  // willekeurig per wedstrijd: geslacht, huid, haarkleur en kleding
  var pick = function (a) { return a[Math.floor(Math.random() * a.length)]; }, fem = w.g ? w.g === 'v' : Math.random() < 0.5;
  var kans = function (k, l) { return Math.random() < k ? pick(l) : 'geen'; };
  var shirt = pick(['sport', 'sport', 'wit', 'wit', 'zwart', 'streep', 'pro', 'camo', 'navy', 'lichtblauw', 'mint', 'raglan', 'borstband', 'sjerp', 'verloop', 'golven', 'retro', 'bliksem', Math.random() < 0.15 ? 'goud' : 'sport', Math.random() < 0.1 ? 'regenboog' : 'wit']);
  w.av = { gender: fem ? 'v' : 'm', skin: pick(['s0', 's1', 's2', 's3', 's4', 's5']), hair: Math.random() < 0.08 && !fem ? 'kaal' : 'eigen', hairCol: pick(['zwart', 'bruin', 'bruin', 'blond', 'rood']),
    shirt: shirt, shorts: pick(Object.keys(AVC.shorts).concat('zijstreep', 'wit_streep')), shoes: pick(Object.keys(AVC.shoes).concat('sport', 'tweekleur', 'retro')), sokken: pick(['laag', 'laag', 'laagzwart', 'hoog', 'sport', 'strepen']),
    extra: kans(0.55, fem ? ['zweetband', 'zonneklep', 'petwit', 'haarband', 'pet'] : ['zweetband', 'petwit', 'pet', 'petachter', 'zweetbandwit']), bril: kans(0.18, ['zonnebril', 'sportbril', 'bril']), sieraad: kans(fem ? 0.5 : 0.08, fem ? ['oorstekers', 'oorbellen', 'ketting'] : ['ketting']), pols: kans(0.4, ['polsband', 'polsbandwit', 'horloge', 'polsbandzwart']) };
  zuinigAv(w.av);
  return w.av;
}

/* ---------- VERSIE 255: elk een eigen scherm ----------
   Spelen op afstand: elke speler heeft thuis een laptop en ziet dezelfde wedstrijd vanaf zijn eigen kant. Er is altijd maar één baas: de laptop met de code.
   Die speelt het spel zoals altijd (alle gsm's praten met hem) en stuurt door wat er verandert. De andere laptops rekenen niets uit, ze tekenen alleen.
   - baas: START.schermen (play.html) = de andere laptops. meeTik vergelijkt na elk beeld met wat al verstuurd is en stuurt alleen het verschil. mee(...) stuurt tekst, geluid en effecten.
   - ander scherm: VOLG. volgBericht krijgt alles binnen, volgTick laat de spelers lopen. Tijden worden omgerekend naar de eigen klok (START.klok.off = klok van de baas min de onze).
   Speelt de speler van dat scherm aan de overkant, dan wordt alles bij het binnenkomen gespiegeld (VOLG.sp): hij staat zo ook onderaan. */
var MEE = { nr: 0, bid: 0, v: { b: {}, w: [], m: '', p: 0 } }, VOLG = null, MEE_MS = 60;
function mm(v) { return Math.round(v * 1000) / 1000; }
function mt(t) { return t ? Math.round(t * 10) / 10 : 0; }
function meeNaar(l, m) { l.forEach(function (q) { q.stuur(m); }); }
function meeAan() { return VOLG ? [] : START.schermen.filter(function (q) { return q.aan; }); }
function mee(f) { var l = START.schermen.length ? meeAan() : []; if (l.length) meeNaar(l, { t: 'e', f: f, a: Array.prototype.slice.call(arguments, 1) }); }
function wieNr(w) { return w && MS ? MS.who.indexOf(w) : -1; }
/* er begint iets nieuws: elk scherm krijgt het opnieuw van bij het begin */
function meeNieuw() {
  MEE.v = { b: {}, w: [], m: '', p: 0 };
  START.schermen.forEach(function (q) { q.aan = 0; if (!MS && q.mag) q.stuur({ t: 'oefen' }); });
}
function meeAlles(q) { q.mag = 1; q.aan = 0; if (MS) meeTik(performance.now()); else if (S.phase === 'play' || S.phase === 'countdown') q.stuur({ t: 'oefen' }); }
function schermMist() { return !MS ? [] : players.filter(function (pl) { return pl.scherm && pl.scherm.klaar !== MS.nr; }); }
/* valt een scherm weg tijdens een wedstrijd, dan wacht het volgende punt even */
function schermWeg(q) {
  var pl = q.p; if (!MS || MS.winner != null || !pl || !q.aan || S.phase !== 'play' || players.indexOf(pl) < 0) return;
  MS.wachtS = performance.now() + 20000; MS.wachtP = pl; showShot('Even wachten op het scherm van ' + pl.name);
}
function schermWacht(now) {
  var pl = MS.wachtP, q = pl.scherm, terug = !!q && q.aan && q.klaar === MS.nr; if (!terug && now < MS.wachtS && players.indexOf(pl) >= 0) return true;
  MS.wachtS = 0; MS.nextAt = now + 1500; if (terug) showShot(pl.name + ' is er weer'); return true;
}
/* een bal: de hele baan in één keer, in millimeter en telkens het verschil met het vorige punt (ongeveer 3 kB) */
function meeBal(b) {
  var s = b.baan || b.sim, a = b.kind === 'in', v = [0, 0, 0], p = [], o = { i: b._bid, k: b.kind, h: b.held ? 1 : 0, t: mt(a ? b.t0 : b.tr), dt: s.dt, o: s.outcome, te: mm(s.tEvent || 0), ap: mm(s.apex || 0), bt: (s.bounceTimes || []).map(mm),
    wh: (s.wallHits || []).map(function (w) { return [mm(w.t)].concat(w.p.map(mm), w.glass ? 1 : 0); }), s: b.side || 0, ty: b.dr && b.dr.type, hi: wieNr(b.hitter), ri: wieNr(b.recv) };
  s.pts.forEach(function (q) { for (var j = 0; j < 3; j++) { var n = Math.round(q[j] * 1000); p.push(n - v[j]); v[j] = n; } }); o.p = p;
  if (s.uitT) o.u = mm(s.uitT);
  if (a) { o.Tf = mm(b.Tf); o.c = b.c.map(mm); o.sh = b.shot; o.nh = b.nietTeHalen ? 1 : 0; }
  return Object.assign(o, meeBalKlein(b));
}
function meeBalKlein(b) { return { i: b._bid, j: b.judged ? 1 : 0, tt: mt(b.tossT0), ta: mt(b.tossAt), na: b.naar ? b.naar.map(mm) : 0, tc: mt(b.tContact), vo: b.volley ? 1 : 0, ov: b.overhead ? 1 : 0, gl: b.viaGlass ? 1 : 0, rm: b.rem ? 1 : 0, vl: b.vlug ? [mt(b.vlug.t), Math.round(b.vlug.T), Math.round(b.vlug.D)] : 0 }; }
function meeSpeler(w) {
  return { k: w.kind === 'human' ? 1 : 0, n: w.name, f: w.first || w.p && w.p.first || '', h: w.hand, tx: mm(w.tx), ty: mm(w.ty != null ? w.ty : w.y0), cT: mt(w.cT), sT: mt(w.swingT), sk: w.sk || '', sl: w.slag || '', v: Math.round(w.voor || 0), r: w.raak ? w.raak.map(mm) : 0, z: w.zone, ch: w.cheer ? 1 : 0 };
}
function meeStand() {
  var i = MS.state === 'serveWait' || MS.state === 'botServe' ? MS.srvInfo : null, n = MS.nu, k = MS.pk;
  return { st: MS.state, na: MS.after, nt: mt(MS.nextAt), pf: mt(MS.pauseFrom), rv: wieNr(MS.receiver), bal: MS.ball ? MS.ball._bid : 0, held: MS.heldBall ? MS.heldBall._bid : 0, sf: MS.srvFault ? 1 : 0,
    srv: i ? [wieNr(i.w), wieNr(i.recv), mt(i.t0), mt(i.op), mt(i.raak)] : 0, nu: n ? [mm(n.c[0]), mm(n.c[1]), mm(n.c[2]), wieNr(n.recv), mm(n.haast || 0), n.overhead ? 1 : 0] : 0,
    T: { s: MS.server, si: MS.serveIdx, g: MS.games, p: MS.pts, se: MS.sets, sw: MS.setsWon, tb: MS.tb ? 1 : 0, stb: MS.superTB ? 1 : 0, tt: MS.tbTarget, tf: MS.tbFirst, tba: MS.tbBase, d: MS.deuceN, w: MS.winner, pk: [k.team, k.startTeam, k.num, k.first ? 1 : 0, k.sideRight ? 1 : 0, k.right[0], k.right[1], k.switched ? 1 : 0] } };
}
function meePlek(now) {
  return { t: 'p', n: mt(now), w: MS.who.map(function (w) { return [w.x, w.y, w.vx || 0, w.vy || 0, w.tx, w.ty != null ? w.ty : w.y0].map(mm); }),
    r: MS.who.map(function (w) { var k = w.kind === 'human' && w.p && w.p.rk; return k && k.y && k.z && now - k.t < 400 ? k.y.concat(k.z).map(mm) : 0; }) };
}
function eindeTekst() {
  var g = function (id) { return $(id).textContent; };
  return { kop: $('done').querySelector('h1').textContent, wint: g('doneScore'), stand: g('doneRecord'), waar: g('doneDrill'), p: g('donePerfect'), g: g('doneGood'), o: g('doneOut'), b: g('doneBest'), weer: g('doneAgain') };
}
function meeTik(now) {
  if (!START.schermen.length || !MS || VOLG) return;
  var V = MEE.v, oud = meeAan(), ids = {}, weg = [], ballen = [], klein = [], sig;
  balls.forEach(function (b) { if (!b._bid) b._bid = ++MEE.bid; ids[b._bid] = 1; });
  Object.keys(V.b).forEach(function (i) { if (!ids[i]) { weg.push(+i); delete V.b[i]; } });
  balls.forEach(function (b) {
    var g = b.kind + (b.kind === 'in' ? b.t0 : b.tr), s = JSON.stringify(meeBalKlein(b)), v = V.b[b._bid]; if (v && v[0] === g && v[1] === s) return;
    if (!v || v[0] !== g) ballen.push(b); else klein.push(b); V.b[b._bid] = [g, s];
  });
  if (oud.length) {
    ballen.forEach(function (b) { meeNaar(oud, { t: 'b', q: meeBal(b), weg: weg }); weg = []; });
    klein.forEach(function (b) { meeNaar(oud, { t: 'k', q: meeBalKlein(b) }); });
    if (weg.length) meeNaar(oud, { t: 'weg', l: weg });
  }
  sig = JSON.stringify(meeStand()); if (sig !== V.m) { V.m = sig; if (oud.length) meeNaar(oud, { t: 'm', q: JSON.parse(sig) }); }
  MS.who.forEach(function (w, i) {
    var q = meeSpeler(w), v = V.w[i], s = JSON.stringify([q.k, q.n, q.f, q.h, q.cT, q.sT, q.sk, q.sl, q.v, q.r, q.z, q.ch]);
    if (v && v.s === s && v.av === w.av && Math.abs(v.tx - q.tx) + Math.abs(v.ty - q.ty) < 0.25) return;
    if (v && v.av !== w.av) q.av = w.av || 0; V.w[i] = { s: s, av: w.av, tx: q.tx, ty: q.ty }; if (oud.length) { q.t = 'w'; q.i = i; meeNaar(oud, q); }
  });
  if (oud.length && now - V.p >= MEE_MS) { V.p = now; var vrij = oud.filter(function (q) { return !q.druk(); }); if (vrij.length) meeNaar(vrij, meePlek(now)); }
  START.schermen.forEach(function (q) { if (!q.aan && q.mag && q.open()) meeStart(q, now); });
}
/* alles in één keer: bij het begin van een wedstrijd, en als een scherm er later bijkomt of terugkomt */
function meeStart(q, now) {
  q.aan = 1; q.klaar = 0;
  q.stuur({ t: 'match', nr: MS.nr, sport: S.sport, veld: (VENUES[S.sport] || []).indexOf(env()), dbl: MS.dbl ? 1 : 0, hw: MS.hwIn, ranked: MS.ranked ? 1 : 0, deuce: MS.deuce, ik: q.p ? MS.who.map(function (w) { return w.p; }).indexOf(q.p) : -1,
    fase: S.phase, tour: S.tour ? 1 : 0, einde: S.phase === 'done' ? eindeTekst() : 0,
    wie: MS.who.map(function (w) { return Object.assign(meeSpeler(w), { id: w.p ? w.p.id : '', av: w.av || (w.kind === 'bot' ? botAvatar(w) : 0), team: w.team, idx: w.idx }); }),
    m: meeStand(), b: balls.map(meeBal), p: meePlek(now) });
  MS.who.forEach(function (w, i) { if (MEE.v.w[i]) MEE.v.w[i].av = w.av; });
}

/* ---------- het andere scherm ---------- */
function vN(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
function vT(t) { t = vN(t); return t ? t - START.klok.off : 0; }                      /* tijd van de baas naar onze klok */
function vZ(t) { return String(t == null ? '' : t).slice(0, 160); }
function vP(p) { p = (Array.isArray(p) ? p : []).map(vN); return VOLG.sp ? [-p[0], court().L - p[1]].concat(p.slice(2)) : p; }   /* plaats, gespiegeld als wij aan de overkant spelen */
function vS(t) { return t === 0 || t === 1 ? VOLG.sp ? 1 - t : t : null; }             /* ploeg */
function v2(a) { a = Array.isArray(a) ? a : [0, 0]; return VOLG.sp ? [vN(a[1]), vN(a[0])] : [vN(a[0]), vN(a[1])]; }
function vW(i) { return MS.who[i] || null; }
function volgVeld(sport, i) {
  if (COURTS[sport] && S.sport !== sport) { S.sport = sport; S.venue = null; }
  document.body.dataset.sport = S.sport; var l = VENUES[S.sport] || [];
  if (l[i] && S.venue !== l[i]) { if (START.eerste) START.eerste[S.sport] = i; pickVenue(); } if (!env()) pickVenue();
}
function volgBericht(m) {
  if (m.t === 'lobby') { if (S.phase === 'done' && S.sport !== m.sport && COURTS[m.sport]) volgUit();   /* na de wedstrijd koos de gastheer een andere sport: zoals bij de baas terug naar de lobby */
    if (S.phase !== 'play' && S.phase !== 'countdown') { S.mode = 'match'; volgVeld(m.sport, m.veld); setCamera(); if (S.phase === 'pair') setPhase('connected'); if (m.bots) volgBots(m.bots); voorladen(); } return; }
  if (m.t === 'match') {
    if (S.phase === 'play' || S.phase === 'countdown') { MS = null; balls = []; }
    var V = VOLG = { nr: m.nr, rij: [], b: {}, sp: false, ik: null };
    START.start(function () { if (VOLG === V && V.rij) volgBouw(m, V); }); return;
  }
  if (m.t === 'oefen') { volgUit(); return; }
  if (!VOLG) return;
  if (VOLG.rij) { if (m.t !== 'p') VOLG.rij.push(m); return; }
  volgDoe(m);
}
/* dezelfde computerspelers als bij de baas klaarzetten. Wie er al staat, blijft staan */
function volgBots(l) {
  var oud = VOOR.bots; VOOR.bots = l.map(function (av) { var s = JSON.stringify(av), i = oud.findIndex(function (b) { return JSON.stringify(b.av) === s; }); return i >= 0 ? oud.splice(i, 1)[0] : { kind: 'bot', _wid: ++WID, av: av }; });
}
function volgUit() {
  VOLG = null; MS = null; balls = []; S.tour = null; document.body.classList.remove('match'); $('matchBoard').hidden = $('pauseTimer').hidden = true; klaarZeg([]);
  if (S.phase !== 'connected' && S.phase !== 'pair') setPhase('connected');
}
function volgDoe(m) {
  var now = performance.now();
  if (m.t === 'b') volgBal1(m.q, m.weg, now);
  else if (m.t === 'k') volgBalKlein(m.q);
  else if (m.t === 'weg') volgWeg(m.l);
  else if (m.t === 'm') volgStand(m.q);
  else if (m.t === 'w') volgSpeler(vW(m.i), m);
  else if (m.t === 'p') volgPlek(m, now);
  else if (m.t === 'e') volgEffect(m.f, Array.isArray(m.a) ? m.a : []);
}
function volgBouw(m, V) {
  var now = performance.now(), wie = m.wie || [], laat = m.fase === 'play' || m.fase === 'done', ik = wie[m.ik], hw = vN(m.hw), rij = V.rij, L; V.rij = null; V.sp = !!ik && ik.team === 1;
  S.mode = 'match'; volgVeld(m.sport, m.veld); L = court().L;
  MS = { volg: true, nr: m.nr, ranked: !!m.ranked, teams: [[], []], who: [], dbl: !!m.dbl, hwIn: hw || court().Wd / 2, pts: [0, 0], games: [0, 0], server: 0, serveIdx: [0, 0], ball: null, receiver: null, state: 'start', after: '', nextAt: 0, winner: null, sets: [], setsWon: [0, 0], tbBase: [0, 0], deuce: vZ(m.deuce), deuceN: 0, pk: { right: [1, 1] } };
  wie.slice(0, 4).forEach(function (q, i) {
    var pl = q.k ? players.filter(function (p) { return p.id === q.id; })[0] || { id: q.id, name: vZ(q.n) } : null, av = pl && pl.av || (q.av && typeof q.av === 'object' ? q.av : null), t = vS(q.team ? 1 : 0), s = JSON.stringify(av);
    var bot = pl ? null : VOOR.bots.filter(function (b) { return b.av && JSON.stringify(b.av) === s; })[0]; if (bot) { VOOR.bots.splice(VOOR.bots.indexOf(bot), 1); av = bot.av; }
    var w = { p: pl, av: av, team: t, idx: vN(q.idx), spd: 0, runPh: 0, cT: 0, st: {}, _wid: !pl ? bot && bot._wid : pl.host ? trainW && trainW._wid : pl.voor && pl.voor._wid }, k = vP(m.p.w[i]);
    MS.who.push(w); MS.teams[t].push(w); volgSpeler(w, q); w.x = w.x0 = k[0]; w.y = w.y0 = k[1]; if (i === m.ik) V.ik = w; if (av) loadModel(modelFor(av));
  });
  VOOR.bots = []; players.forEach(function (q) { q.voor = null; });
  balls = []; parts = []; R = { balls: 0, score: 0, streak: 0, perfect: 0, good: 0, miss: 0, outs: 0, best: 0, inc: null, nextLaunch: 0, lastJudge: 0, endAt: 0, pending: 0 };
  document.body.classList.add('match'); $('matchBoard').hidden = false; $('pauseTimer').hidden = true; $('countNum').textContent = ''; klaarZeg([]);
  S.tour = null; if (m.tour && !laat) startTour(); S.venueUsed = true; setCamera(); camTarget = camFor(1); veldNaam(); updateHud(); $('hudSpeed').textContent = $('hudSpeedLbl').textContent = '';
  (m.b || []).forEach(function (q) { volgBal1(q, null, now); }); volgStand(m.m); volgPlek(m.p, now);
  setPhase('countdown'); updateMatchHud(); if (laat) setPhase('play'); if (m.fase === 'done') volgEinde(m.einde);
  rij.forEach(volgDoe); volgKlaar(V);
}
/* zeg tegen de baas dat we zover zijn: het laadscherm is open en de vlucht voorbij. Dan pas telt hij af */
function volgKlaar(V) {
  if (VOLG !== V) return; var nu = performance.now(), voor = !!(START.voor && START.voor()); if (!V.t0) V.t0 = nu; if (voor && S.tour) S.tour.t0 = nu;
  if (voor || S.tour && S.phase === 'countdown' && nu - S.tour.t0 < S.tour.dur - 200 || !(V.n >= 3) && nu - V.t0 < 8000) { setTimeout(function () { volgKlaar(V); }, 60); return; }   /* V.n = zoveel beelden zijn er al getekend: een nieuw stadion bouwen duurt even */
  START.zeg({ t: 'klaar', nr: V.nr });
}
function volgSpeler(w, q) {
  if (!w) return; w.kind = q.k ? 'human' : 'bot'; if (!q.k) w.p = null; w.name = vZ(q.n); if (!q.k) TAAL.naam(w.name); if (q.f) w.first = vZ(q.f); w.hand = q.h === 'left' ? 'left' : 'right'; if (q.av && typeof q.av === 'object' && w.st.av) { w.av = q.av; loadModel(modelFor(q.av)); } w.st.av = 1;
  var k = vP([q.tx, q.ty]); w.tx = k[0]; w.ty = k[1]; w.cT = vT(q.cT); w.swingT = vT(q.sT) || undefined; w.sk = vZ(q.sk) || undefined; w.slag = SLAG[S.sport + '_' + q.sl] || SLAG[q.sl] ? q.sl : ''; w.voor = vN(q.v); w.raak = q.r ? vP(q.r) : null; w.zone = q.z === 'net' ? 'net' : 'back'; w.cheer = !!q.ch;
  if (VOLG.telling && MS.teams[0].length && $('matchBoard').innerHTML && w.bord !== w.name) {   /* eerst moet de stand er zijn: na een andere sport stond hier nog het oude bord */ w.bord = w.name; updateMatchHud(); }
}
function volgPlek(m, now) {
  (m.w || []).forEach(function (q, i) {
    var w = vW(i), k, s = VOLG.sp ? -1 : 1, r = m.r && m.r[i]; if (!w) return; k = vP([q[0], q[1]]); w.net = { x: k[0], y: k[1], vx: vN(q[2]) * s, vy: vN(q[3]) * s, t: vT(m.n) }; k = vP([q[4], q[5]]); w.tx = k[0]; w.ty = k[1];
    if (r && w.p) w.p.rk = { y: r.slice(0, 3).map(vN), z: r.slice(3, 6).map(vN), t: now };
  });
}
function volgStand(q) {
  var T = q.T, k = T.pk, i = q.srv, n = q.nu, oud = VOLG.telling, s = JSON.stringify(T);
  MS.state = vZ(q.st); MS.after = vZ(q.na); MS.nextAt = vT(q.nt); MS.pauseFrom = vT(q.pf); MS.receiver = vW(q.rv); MS.ball = VOLG.b[q.bal] || null; MS.heldBall = VOLG.b[q.held] || null; MS.srvFault = q.sf ? 1 : 0;
  MS.srvInfo = i ? { w: vW(i[0]), recv: vW(i[1]), t0: vT(i[2]), op: vT(i[3]), raak: vT(i[4]) } : null; if (MS.srvInfo && !MS.srvInfo.w) MS.srvInfo = null;
  MS.nu = n ? { c: vP(n.slice(0, 3)), recv: vW(n[3]), haast: vN(n[4]), overhead: !!n[5] } : null;
  if (R) R.inc = VOLG.ik && MS.ball && MS.ball.recv === VOLG.ik && MS.ball.c && !MS.ball.judged ? MS.ball : null;   /* versie 266: enkel een bal die naar je toe komt heeft een raakpunt (c). Zonder die controle viel er soms een beeld weg */
  if (s === oud) return; VOLG.telling = s;
  MS.server = vS(T.s) || 0; MS.serveIdx = v2(T.si); MS.games = v2(T.g); MS.pts = v2(T.p); MS.setsWon = v2(T.sw); MS.tbBase = v2(T.tba); MS.tb = !!T.tb; MS.superTB = !!T.stb; MS.tbTarget = vN(T.tt); MS.tbFirst = vS(T.tf) || 0; MS.deuceN = vN(T.d); MS.winner = vS(T.w);
  MS.sets = (T.se || []).map(function (a) { var b = v2(a); if (a[2] === 'stb') b.push('stb'); return b; });
  MS.pk = { team: vS(k[0]) || 0, startTeam: vS(k[1]) || 0, num: vN(k[2]), first: !!k[3], sideRight: !!k[4], right: v2([k[5], k[6]]), switched: !!k[7] };
  updateMatchHud();
}
/* een nieuwe bal, of dezelfde bal die nu iets anders doet. Hij was al even onderweg toen het bericht vertrok: dan schuift hij vlot naar zijn plaats in plaats van te springen */
function volgBal1(q, weg, now) {
  var b = VOLG.b[q.i], van = b || Array.isArray(weg) && VOLG.b[weg[0]], hier = van && balls.indexOf(van) >= 0 && !van.held && van.p3 ? ballPos(van, now) : null, pts = [], v = [0, 0, 0], p = Array.isArray(q.p) ? q.p : [], i, sim, t = vT(q.t), oud;
  for (i = 0; i + 2 < p.length && i < 3000; i += 3) { v = [v[0] + vN(p[i]), v[1] + vN(p[i + 1]), v[2] + vN(p[i + 2])]; pts.push(vP([v[0] / 1000, v[1] / 1000, v[2] / 1000])); }
  if (!pts.length) return;
  sim = { pts: pts, dt: vN(q.dt) || 1, outcome: vZ(q.o), tEvent: vN(q.te), apex: vN(q.ap), bounceTimes: (q.bt || []).map(vN), wallHits: (q.wh || []).map(function (w) { return { t: vN(w[0]), p: vP(w.slice(1, 4)), glass: !!w[4] }; }), uitT: vN(q.u) };
  volgWeg(weg); if (b) balls = balls.filter(function (x) { return x !== b; });
  oud = (now - t) / 1000 - 0.15;   /* wat al even voorbij is, hoor je niet meer */
  b = { _bid: q.i, kind: q.k === 'in' ? 'in' : 'out', match: true, held: !!q.h, sim: sim, dr: { type: vZ(q.ty) || 'ground' }, side: vN(q.s) * (VOLG.sp ? -1 : 1), anySide: false, hitter: vW(q.hi), recv: vW(q.ri), spoor: van && !van.held ? van.spoor : [],
    bounceIdx: sim.bounceTimes.filter(function (x) { return x < oud; }).length, wallIdx: sim.wallHits.filter(function (x) { return x.t < oud; }).length };
  if (b.kind === 'in') {
    b.t0 = t; b.Tf = vN(q.Tf); b.baan = sim; b.wps = baanPunten(sim, b.Tf); b.evIdx = 1; while (b.evIdx < b.wps.length - 1 && b.wps[b.evIdx].t < oud) b.evIdx++; b.c = vP(q.c); b.shot = vZ(q.sh);
  } else b.tr = t;
  VOLG.b[q.i] = b; volgBalKlein(q); if (b.kind === 'in' && b.recv && b.recv.kind === 'bot' && !q.nh) b.wachtOp = b.tContact;
  if (hier) { var h = ballPos(b, now), d = [hier[0] - h[0], hier[1] - h[1], hier[2] - h[2]], a = Math.hypot(d[0], d[1], d[2]); if (a > 0.04 && a < 9) b.glij = { t: now, d: d }; }
  balls.push(b);
}
function volgBalKlein(q) {
  var b = VOLG.b[q.i]; if (!b) return; b.judged = !!q.j; b.tossT0 = vT(q.tt); b.tossAt = vT(q.ta); b.naar = q.na ? vP(q.na) : null; b.tContact = vT(q.tc); b.volley = !!q.vo; b.overhead = !!q.ov; b.viaGlass = !!q.gl; b.rem = !!q.rm; b.vlug = Array.isArray(q.vl) ? { t: vT(q.vl[0]), T: vN(q.vl[1]), D: Math.max(1, vN(q.vl[2])) } : null; if (b.judged) { b.wachtOp = 0; if (R && R.inc === b) R.inc = null; }
}
function volgWeg(l) { if (!Array.isArray(l) || !l.length) return; balls = balls.filter(function (b) { return l.indexOf(b._bid) < 0; }); l.forEach(function (i) { delete VOLG.b[i]; }); }
function volgEinde(q) {
  if (!q || typeof q !== 'object') return; $('done').querySelector('h1').textContent = vZ(q.kop); $('doneRecord').hidden = false; $('doneMiss').parentNode.hidden = true;
  [['doneScore', 'wint'], ['doneRecord', 'stand'], ['doneDrill', 'waar'], ['donePerfect', 'p'], ['doneGood', 'g'], ['doneOut', 'o'], ['doneBest', 'b'], ['doneAgain', 'weer']].forEach(function (x) { $(x[0]).textContent = vZ(q[x[1]]); });
  setPhase('done');
}
function volgEffect(f, a) {
  if (f === 'shot') showShot(vZ(a[0])); else if (f === 'oordeel') showVerdict(vZ(a[0]), /^[a-z]*$/.test(a[1]) ? a[1] : ''); else if (f === 'klaar') klaarZeg([], vZ(a[0]));
  else if (f === 'raak') playHit(clamp(vN(a[0]), 0, 4)); else if (f === 'perfect') playPerfect(); else if (f === 'schok') shake(clamp(vN(a[0]), 0, 2));
  else if (f === 'vonk') burst(vP(a[0]), !!a[1]); else if (f === 'net') { var s = VOLG.sp ? -1 : 1; netPulse(vN(a[0]) * s, vN(a[1]) * s, clamp(vN(a[2]), 0, 0.5), clamp(vN(a[3]) || 0, 0, 1)); }
  else if (f === 'punt') puntFeest(vS(a[0]) || 0, clamp(vN(a[1]), 0, 2));
  else if (f === 'tel') { if (S.phase !== 'countdown') return; S.tour = null; klaarZeg([]); $('countNum').textContent = vN(a[0]) || ''; playCount(!a[0]); }
  else if (f === 'einde') volgEinde(a[0]);
  else if (f === 'fase') { if (a[0] === 'play') { S.tour = null; klaarZeg([]); if (S.phase !== 'play') setPhase('play'); } else if (a[0] === 'connected' || a[0] === 'pair') volgUit(); }
}
function volgTick(now) {
  VOLG.n = (VOLG.n || 0) + 1; if (!MS) return; pauseTimer(now); if (S.phase === 'done') return;
  var dt = MS.lastT ? clamp((now - MS.lastT) / 1000, 0.001, 0.05) : 0.016; MS.lastT = now;
  MS.who.forEach(function (w) {
    moveRunner(w, w.tx, w.ty, dt, now); var n = w.net, a, ex, ey, k; if (!n) return;
    a = clamp((now - n.t) / 1000, 0, 0.25); ex = n.x + n.vx * a - w.x; ey = n.y + n.vy * a - w.y;
    if (Math.abs(ex) + Math.abs(ey) > 2.6) { w.x += ex; w.y += ey; w.vx = n.vx; w.vy = n.vy; w.gl = w.nx = null; w.doelX = null; return; }
    k = 1 - Math.exp(-dt * 6); w.x += ex * k; w.y += ey * k; w.vx += (n.vx - w.vx) * k; w.vy += (n.vy - w.vy) * k;
  });
}

/* ---------- Bediening op dit scherm ---------- */
$('btnSound').addEventListener('click', unlockAudio);   /* volledig scherm en de tekst op de knop regelt play.html */
if (START.audio) unlockAudio();

function startDemo() { unlockAudio(); S.demo = true; startCountdown(); }

document.addEventListener('keydown', function (e) {
  if (S.demo && S.phase === 'play' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault();
    var sideKey = e.key === 'ArrowLeft' ? -1 : 1, ty = R && R.inc ? R.inc.dr.type : 'ground';
    if (e.shiftKey) onSwing(sideKey, 40 + Math.random() * 12, 0, 32 + Math.random() * 10);
    else if (ty === 'volley') onSwing(sideKey, 28 + Math.random() * 14, 0, (Math.random() - 0.5) * 6);
    else if (ty === 'dink') onSwing(sideKey, 19 + Math.random() * 6, 0, 6 + Math.random() * 8);
    else if (ty === 'overhead') onSwing(sideKey, 55 + Math.random() * 25, 0, -25 + (Math.random() - 0.5) * 10);
    else onSwing(sideKey, 50 + Math.random() * 25, 0, (Math.random() - 0.5) * 8);
    return;
  }
  if (S.demo && S.phase === 'done' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); startCountdown(); return; }
  if (S.demo && S.phase === 'done' && /^[1-5]$/.test(e.key)) { var dl = drillList(), di = +e.key - 1; if (dl[di]) { S.drill = dl[di].id; setCamera(); $('doneDrill').textContent = SPORTNAME() + ', ' + curDrill().name.toLowerCase(); } return; }
  if (e.key === 'Escape' && S.demo) { S.demo = false; R = null; balls = []; setPhase(conn ? 'connected' : 'pair'); }
});

setCamera();
if (!init3D()) { START.geen3D('start'); return; }
requestAnimationFrame(frame);
try { logoImg('kleur'); } catch (e) {}
var SOLO = START.solo;   // de telefoon toont hier jouw speler in 3D (geen koppeling, geen code)
if (SOLO) startSolo();
START.spel = {
  open: function (pl) { if (pl.host) conn = pl.conn; lobbyMsg(); kijkersStand('live'); },
  data: onData, weg: removePlayer, kijker: addWatcher, sport: neemSport,
  bezig: function () { return S.phase === 'play' || S.phase === 'countdown'; }, lobby: function () { return S.phase !== 'play' && S.phase !== 'countdown'; },
  /* versie 255: elk een eigen scherm */
  lobbyUit: lobbyMsg, alles: meeAlles, schermWeg: schermWeg, volg: volgBericht, volgKlaar: function () { volgUit(); S.mode = 'train'; setPhase('pair'); },   /* volgKlaar (versie 256): deze laptop gaat terug naar zijn eigen code */
  telt: toonTelt,
  stand: function () { var aan = S.phase === 'play' || S.phase === 'countdown' || S.phase === 'done'; return { soort: aan ? (MS ? 'match' : 'oefen') : '', nr: MS ? MS.nr : 0, sport: S.sport, veld: S.venue ? (VENUES[S.sport] || []).indexOf(S.venue) : -1, bots: VOOR.bots.map(function (b) { return b.av || 0; }) }; }
};

window.__view = {
  VENUES: VENUES, COURT_STYLE: COURT_STYLE,
  setVenue: function (sport, i) {
    handleData({ type: 'hello', sport: sport, hand: 'right', level: 'normaal', drill: 'basis' }, { host: true, name: 'Viewer', hand: 'right' });
    S.venue = VENUES[sport][i]; S.venueUsed = false; this.refresh();
  },
  refresh: function () { envCache.key = ''; if (G3) { G3.venue = null; G3.stadKey = ''; if (G3.arena) G3.arena.key = ''; if (G3.crowd) G3.crowd.key = ''; } },
  surfaceType: function () { return surfaceType(env()); },
  studio: function (on, cfg) { STUDIO = on ? (cfg || STUDIO || STUDIO_DEF()) : null; document.body.classList.toggle('studio', !!STUDIO); envCache.key = ''; return STUDIO; },
  studioState: function () { return STUDIO; },
  studioDefaults: function () { return STUDIO_DEF(); },
  bodyDefaults: function () { return JSON.parse(JSON.stringify(BODY)); },
  models: function () { var o = {}; Object.keys(PLAYERS3D).forEach(function (k) { o[k] = { g: PLAYERS3D[k].g, label: PLAYERS3D[k].label }; }); return o; },
  avOptions: function () { return { skin: Object.keys(AVC.skin), hair: ['eigen', 'kaal'], hairCol: Object.keys(AVC.hairCol), shirt: ['sport', 'wit', 'zwart', 'streep', 'pro', 'camo', 'goud', 'regenboog'], shorts: Object.keys(AVC.shorts), shoes: Object.keys(AVC.shoes), extra: ['geen', 'zweetband', 'pet', 'petachter', 'zonneklep', 'muts', 'kroon'], bril: ['geen', 'bril', 'zonnebril', 'sportbril'], sieraad: ['geen', 'oorbellen', 'ketting'], pols: ['geen', 'polsband', 'horloge'], sokken: ['laag', 'hoog', 'strepen'] }; },
  setCam: function (o) { camTarget = { x: o.x, y: o.y, z: o.z }; CAM = { x: o.x, y: o.y, z: o.z }; envCache.key = ''; },
  baseCam: function () { var c = camFor(1); return { x: 0, y: c.y, z: c.z }; },
  court: function () { return court(); },
  has3d: function () { return !!G3; },
  bots: function (on) {
    if (on) { players.length = 0; S.mode = 'match'; S.botLevel = 'moeilijk'; S.length = 'lang'; startMatch(); }
    else { MS = null; balls = []; document.body.classList.remove('match'); $('matchBoard').hidden = true; setPhase('connected'); }
  },
  cheer: function () { celebrate(1.2); },
  net: function () { netPulse((Math.random() - 0.5) * 3, 1, 0.24); },
  unlock: function () { try { unlockAudio(); } catch (e) {} },
  tour: function () { S.tour = { t0: performance.now(), dur: TOUR_MS }; return !!S.tour; }
};
window.__tv = { voeg: voegSamen, juich: function (k) { crowdCheer(k || 1); if (G3.props) G3.props.coaches[0].cheerUntil = performance.now() + 2600; }, vast: function () { return { aan: VAST.aan, keer: VAST.keer, stap: perf3.stap, scherp: !!perf3.scherp }; }, licht: function (q) { if (q != null) { perf3.q = q; if (G3) lighter3D(q); } return perf3.q; }, loop: moveRunner, rig: function (H3, w, now, live, dt) { updateRigged(H3, w, now, live, dt); }, slag: function (k) { return SLAG[S.sport + '_' + k] || SLAG[k]; }, slagen: SLAG, fys: { schiet: schiet, mik: mik, mikLob: mikLob, uitSmash: uitSmash, smashBal: smashBal, smashWeg: smashWeg, eigenGlas: eigenGlas, omDePaal: omDePaal, botPlan: botPlan, planSim: planSim, misSlag: misSlag, paalX: paalX }, hud: function () { updateMatchHud(); }, bord: paintBoard, g3: function () { return G3; }, trainerObj: function () { return TRAINER; }, rand: function () { return RAND; }, geheugen: function () { return G3 ? JSON.parse(JSON.stringify(G3.r.info.memory)) : null; }, lateHit: function (lateMs) { var b = R && R.inc; if (!b || b.judged) return null; var pl = { clockOff: 0, rtt: 5, host: true }; var now = performance.now(); var tSwing = b.tContact; var m = { type: 'swing', speed: 80, dir: 'fh', lag: 10, tp: tSwing }; /* de slag gebeurde precies op het raakmoment, maar het bericht komt lateMs later aan */ var realNow = performance.now; performance.now = function () { return tSwing + lateMs; }; try { S.swingAt = swingTvTime(pl, m, tSwing + lateMs); onSwing(1, 80, 10, 5, 0); } finally { performance.now = realNow; S.swingAt = null; } return { geraakt: b.judged, vertrek_t_opzichte_van_slag_ms: b.tr != null ? Math.round(b.tr - tSwing) : null, kind: b.kind }; }, R: function () { return R; }, frameProbe: function (ms) { return new Promise(function (res) { var t0 = performance.now(), last = t0, gaps = []; function f(t) { gaps.push(Math.round(t - last)); last = t; if (t - t0 < ms) requestAnimationFrame(f); else res(gaps); } requestAnimationFrame(f); }); }, hitNow: function () { var b=R&&R.inc; if(!b||b.judged) return null; var now=performance.now(); var t0=now; onSwing(1, 90, 0, 5, 0); return { verwerkt_ms: Math.round((performance.now()-t0)*100)/100, tr_na_slag_ms: b.tr ? Math.round((b.tr-now)*100)/100 : null, kind: b.kind, judged: b.judged }; }, swingTiming: function (speed) { var now=performance.now(); R.phase='play'; S.phase='play'; var c=court(); R.inc={ kind:'in', judged:false, tContact: now, side:1, dr:{type:'ground'}, wps:[{p:[0,c.L*0.2,0.9],t:0},{p:[0,c.L/2+1,0.9],t:0.5}], c:[0,c.L/2+1], trail:[], cand:null }; var t0=performance.now(); onSwing(1, speed, 0, 5, 0); var dt=performance.now()-t0; return { ms: Math.round(dt*100)/100, judged: R.inc.judged, kind: R.inc.kind }; }, assistOf: function (p, kmh, el, az) { var sp = ballSpeed(kmh, null) * 3.6, s = mik(p, az, court().L * 0.8, sp, {}); return s.outcome; }, ballSpeedOf: function (k) { return ballSpeed(k, null); }, trainerDebug: function () { return { t0: Math.round(TRAINER.t0 || 0), on: TRAINER.on, training: isTraining(), propsId: G3.props ? (G3.props.__id || (G3.props.__id = Math.random().toString(36).slice(2, 7))) : null, coSame: TRAINER.co === (G3.props && G3.props.coaches[1]), now: Math.round(performance.now()) }; }, decalDebug: function () { var o = {}; Object.keys(PLAYERS3D).forEach(function (k) { var M = PLAYERS3D[k]; o[k] = M.decals ? M.decals.map(function (d) { return d.kind + ':' + (d.index.length / 3) + ' driehoeken'; }) : (M.ready ? 'geen' : '-'); }); return o; }, soloDebug: function () { var H = G3 && G3.studio && G3.studio.chars[0]; if (!H) return 'geen'; return { av: STUDIO.chars[0].av.hair, beard: STUDIO.chars[0].av.beard, extraKey: H.extraKey, extras: (H.extraMeshes || []).length, hairMeshes: H.cat.hairMesh.length, vis: H.cat.hairMesh.map(function (o) { return o.visible; }), glb: Object.keys(EXTRA_GLB).map(function (k) { return k + ':' + EXTRA_GLB[k].ready + '/' + EXTRA_GLB[k].failed; }) }; }, shirtUVDebug: function () { var o = {}; Object.keys(PLAYERS3D).forEach(function (k) { var M = PLAYERS3D[k]; o[k] = M.shirtUV ? { front: M.shirtUV.front && { u: +M.shirtUV.front.u.toFixed(3), v: +M.shirtUV.front.v.toFixed(3), A: M.shirtUV.front.A.map(function (x) { return +x.toFixed(2); }), mat: M.shirtUV.front.mat }, back: M.shirtUV.back && { u: +M.shirtUV.back.u.toFixed(3), v: +M.shirtUV.back.v.toFixed(3), A: M.shirtUV.back.A.map(function (x) { return +x.toFixed(2); }), mat: M.shirtUV.back.mat } } : (M.ready ? 'geen' : 'niet geladen'); }); o.logos = { wit: !!(LOGO_IMG.wit && LOGO_IMG.wit.ok), kleur: !!(LOGO_IMG.kleur && LOGO_IMG.kleur.ok) }; return o; }, shotChoicesOf: function () { var b = MS && MS.ball; return b && b.cands ? b.cands.map(function (c) { return { kind: c.kind, inMs: Math.round(c.t - performance.now()) }; }) : null; }, coachDebug: function () { var P = G3.props; return { trainerOn: TRAINER.on, coaches: P ? P.coaches.map(function (co) { return { team: co.team, heeftModel: !!co.H3, zichtbaar: co.H3 ? co.H3.g.visible : null, inScene: co.H3 ? co.H3.g.parent === G3.scene : null, pos: co.H3 ? [+co.H3.g.position.x.toFixed(1), +(-co.H3.g.position.z).toFixed(1), +co.H3.g.position.y.toFixed(2)] : null, isTrainer: co.H3 === TRAINER.H3 }; }) : null, MS: !!MS, phase: S.phase }; }, people: function () { var vis = 0, all = 0; G3.scene.children.forEach(function (c) { var has = false; c.traverse(function (o) { if (o.isSkinnedMesh) has = true; }); if (has) { all++; if (c.visible) vis++; } }); return { zichtbaar: vis, totaal: all, waar: G3.scene.children.filter(function (c) { var has = false; c.traverse(function (o) { if (o.isSkinnedMesh) has = true; }); return has && c.visible; }).map(function (c) { return [+c.position.x.toFixed(1), +(-c.position.z).toFixed(1)]; }) }; }, serveSpeedOf: function (k) { return serveSpeed(k); }, trainer: function () { return { on: TRAINER.on, arrived: !!TRAINER.arrived, pos: TRAINER.w ? [+TRAINER.w.x.toFixed(2), +TRAINER.w.y.toFixed(2)] : null, left: TRAINER.basket ? TRAINER.basket.userData.balls.filter(function (m) { return m.visible; }).length : null }; }, shirtInfo: function (id) { var M = PLAYERS3D[id], g = M.gltf; g.scene.updateMatrixWorld(true); var sp = findBone(g.scene, 'Spine2'), out = { spine2: wpos(sp).toArray().map(function (x) { return +x.toFixed(3); }), meshes: [] }; g.scene.traverse(function (o) { if (!o.isMesh) return; var nm = o.material.name || '', pa = o.geometry.attributes.position, v = new THREE.Vector3(), mn = [9, 9, 9], mx = [-9, -9, -9]; if (!/shirt|tank/i.test(nm)) return; for (var i = 0; i < pa.count; i += 7) { v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); mn = [Math.min(mn[0], v.x), Math.min(mn[1], v.y), Math.min(mn[2], v.z)]; mx = [Math.max(mx[0], v.x), Math.max(mx[1], v.y), Math.max(mx[2], v.z)]; } out.meshes.push({ nm: nm, skinned: !!o.isSkinnedMesh, min: mn.map(function (x) { return +x.toFixed(3); }), max: mx.map(function (x) { return +x.toFixed(3); }), norm: pa.normalized, type: pa.array.constructor.name }); }); return out; }, logoDebug: function () { var o = {}; Object.keys(PLAYERS3D).forEach(function (k) { var M = PLAYERS3D[k]; o[k] = M.logo ? { pos: M.logo.pos.toArray().map(function (x) { return +x.toFixed(3); }) } : null; }); var st = G3 && G3.studio; if (st && st.chars[0] && st.chars[0].logo) { var l = st.chars[0].logo, wp = new THREE.Vector3(), ws = new THREE.Vector3(); l.getWorldPosition(wp); l.getWorldScale(ws); o.wereld = wp.toArray().map(function (x) { return +x.toFixed(3); }); o.schaal = +ws.x.toFixed(3); o.zicht = l.visible; } return o; }, serveDebug: function (ph, speed) { var box = serviceBoxFor(ph[0]), tx = (box.x0 + box.x1) / 2, ty = box.y0 + (box.y1 - box.y0) * serveDepth(), az = Math.atan2(tx - ph[0], ty - ph[1]) * 180 / Math.PI, el = serveElevation(ph, speed, az, ty), s = simulateShot(ph, speed, el, az, null); return { box: box, el: el, az: az, outcome: s.outcome, land: s.land, netClear: s.netClear }; }, serverNow: function () { return serverNow(); }, pkCall: function () { return pkCall(); }, matchFormat: matchFormat, tour: function () { return !!S.tour; }, startTour: startTour, shake: shake, charInfo: function () { var M = PLAYERS3D.m_licht; return { h: M.height, foot: M.footY, clips: Object.keys(M.clips) }; }, charReady: function () { return CHAR.ready; }, modelsReady: function () { return Object.keys(PLAYERS3D).filter(function (k) { return PLAYERS3D[k].ready; }); }, blockPose: function (pl, mir) { return blockPose(pl, mir, performance.now()); }, use3d: function () { return USE3D; }, sim: function (a, b, c, d) { return simulateShot(a, b, c, d, null); }, netPulse: netPulse, celebrate: celebrate, surfaceType: function () { return surfaceType(env()); }, players: function () { return players; }, MS: function () { return MS; }, startMatch: startMatch, pointTo: function (t, r) { pointTo(t, r); }, VENUES: VENUES, pickVenue: pickVenue, env: function () { return env(); }, DRILLS: DRILLS, makeIncoming: makeIncoming, ballPos: ballPos, S: S, R: function () { return R; }, onData: onData, onSwing: onSwing, startCountdown: startCountdown };
})();
