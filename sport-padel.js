/* SwingLab: alles wat alleen bij padel hoort (versie 120).
   Het grote scherm laadt dit bestand pas als je telefoon deze sport kiest. Het spel zelf staat in spel.js. */
(function () {
'use strict';
var L = window.SwingStart.LUCHT, NIGHT = L.NIGHT, HALL = L.HALL, DUSK = L.DUSK, DAY = L.DAY;
window.SwingStart.SPORT.padel = {
  kleur: '#2f7bff',
  acc: [47, 123, 255],
  /* maten van het veld in meter en de standaardkleuren */
  baan: { name: 'Padel', L: 20, Wd: 10, net: 0.88, netPost: 0.92, court: '#1F5C9E', out: '#0C2B4D', glass: true },
  /* van racketsnelheid naar balsnelheid */
  bal: 1.0,
  /* meeste topspin in toeren per minuut */
  effect: 1700,
  /* timing van de opslag in milliseconden */
  opslag: { ideal: 720, win: 280, dur: 1250 },
  /* gewicht, straal, luchtweerstand en stuit van de bal (uitleg in spel.js, "Balfysica") */
  fysica: { m: 0.0577, r: 0.0328, cd: 0.51, cl: 1, a: 0.55, e: 0.76, mu: 0.55, ge: 0.76, gmu: 0.3 },
  /* klank van de slag en de stuit */
  geluid: { nf: 1400, nq: 1.2, nv: 0.9, nd: 0.05, f0: 320, f1: 140, bv: 0.8, bd: 0.09 },
  /* de trainingen (uitleg van type, P en target staat in spel.js) */
  trainingen: [
  { id: 'basis',   name: 'Slagen vanaf achter',  type: 'ground',   P: 1.0, target: { y0: 0.6, y1: 1, x0: -1, x1: 1 } },
  { id: 'volley',  name: 'Volleys aan het net',  type: 'volley',   P: 7.0, target: { y0: 0.55, y1: 1, x0: -1, x1: 1 } },
  { id: 'bandeja', name: 'Bandeja en smash',     type: 'overhead', P: 6.0, target: { y0: 0.65, y1: 1, x0: -1, x1: 1 }, liftOffset: 25 },
  { id: 'glas',    name: 'Spelen met het glas',  type: 'glass',    P: 1.5, target: { y0: 0.55, y1: 1, x0: -1, x1: 1 } },
  { id: 'kort',    name: 'Korte ballen, naar het net', type: 'short', P: 6.6, target: { y0: 0.55, y1: 1, x0: -1, x1: 1 } },
  { id: 'opslag',  name: 'Opslag', type: 'serveown', P: 0.2, target: { y0: 0, y1: 0.69, x0: -1, x1: 1 } },
  { id: 'mix',     name: 'Mix van alles',        type: 'mix' }
  ],
  /* de locaties: elke ronde speel je op een willekeurige */
  banen: [
  { city: 'Riyad', land: 'Saoedi-Arabië', venue: 'Padel Rush Arena', tier: 'P1', outdoor: true, sky: NIGHT, court: '#2a62b8', out: '#5a5f68', floor: '#2b2f36', stand: '#1d2433', crowd: 0.9, accent: '#3ad0ff', roof: 'none', deco: ['beams', 'cranes', 'lightstring'] },
  { city: 'Gijón', land: 'Spanje', venue: 'Palacio de Deportes de La Guía', tier: 'P2', sky: HALL, court: '#2d6fc4', out: '#3b3f46', floor: '#24272c', stand: '#5a2e30', crowd: 0.8, accent: '#e63b3b', roof: 'truss', deco: ['screens'] },
  { city: 'Cancún', land: 'Mexico', venue: 'Rafa Nadal Tennis Center Costa Mujeres', tier: 'P2', outdoor: true, sky: DUSK, court: '#2c5fc0', out: '#2d3036', floor: '#3a3d42', stand: '#6d7177', crowd: 0.35, accent: '#ffb35c', roof: 'none', deco: ['sunset', 'trees'] },
  { city: 'Miami', land: 'Verenigde Staten', venue: 'Miami Beach Convention Center', tier: 'P1', sky: HALL, court: '#2a66c8', out: '#30343b', floor: '#1d2026', stand: '#1c2a4a', crowd: 0.55, accent: '#ff3d5a', roof: 'truss', deco: ['colorlights'] },
  { city: 'Gizeh', land: 'Egypte', venue: 'NEWGIZA Sports Club', tier: 'P2', outdoor: true, sky: ['#04060c', '#1a1220'], court: '#2c63c2', out: '#c8322b', floor: '#a02822', stand: '#2b2f3a', crowd: 0.6, accent: '#3ab8ff', roof: 'none', deco: ['pyramids', 'beams'] },
  { city: 'Brussel', land: 'België', venue: 'Gare Maritime op Tour & Taxis', tier: 'P2', sky: ['#2a2420', '#5a4a3c'], court: '#1b1c1f', out: '#8a6e52', floor: '#6e5741', stand: '#4a3d33', crowd: 0.95, accent: '#d8d0c0', roof: 'iron', deco: ['skylight'] },
  { city: 'Asunción', land: 'Paraguay', venue: 'Ueno SND Arena', tier: 'P2', sky: HALL, court: '#2f6fd0', out: '#33373d', floor: '#202328', stand: '#7a2a2e', crowd: 0.4, accent: '#ffd23a', roof: 'truss', deco: ['yellowlights', 'screens'] },
  { city: 'Buenos Aires', land: 'Argentinië', venue: 'Estadio Mary Terán de Weiss / Parque Roca', tier: 'P1', sky: HALL, court: '#2d5fc0', out: '#2c3036', floor: '#1e2126', stand: 'rainbow', crowd: 0.45, accent: '#ffffff', roof: 'dome', deco: ['screens'] },
  { city: 'Rome', land: 'Italië', venue: 'Foro Italico', tier: 'Major', outdoor: true, sky: ['#2b3f73', '#e9a36a'], court: '#2c64c4', out: '#2f3237', floor: '#3b3e44', stand: '#5f6672', crowd: 0.85, accent: '#2ecc71', roof: 'none', deco: ['pines', 'floodlights'] },
  { city: 'Valencia', land: 'Spanje', venue: 'Roig Arena', tier: 'P1', sky: HALL, court: '#2b63c6', out: '#262a30', floor: '#16191d', stand: '#123a48', crowd: 0.45, accent: '#2fe6ff', roof: 'truss', deco: ['screens', 'cyanlights'] },
  { city: 'Valladolid', land: 'Spanje', venue: 'Plaza Mayor', tier: 'P2', outdoor: true, sky: DAY, court: '#2d5fc8', out: '#cf3a2e', floor: '#a8a29a', stand: '#2b55a8', crowd: 0.35, accent: '#ffffff', roof: 'none', deco: ['facade'] },
  { city: 'Bordeaux', land: 'Frankrijk', venue: 'Arkéa Arena', tier: 'P2', sky: ['#14080a', '#3a1418'], court: '#5c6068', out: '#2b2d31', floor: '#1b1c1f', stand: '#5a1f26', crowd: 0.9, accent: '#ff3b55', roof: 'truss', deco: ['screens', 'redlights'] },
  { city: 'Málaga', land: 'Spanje', venue: 'Palacio de Deportes José María Martín Carpena', tier: 'P1', sky: HALL, court: '#2a62c8', out: '#2a2e34', floor: '#17191d', stand: '#1d3a6a', crowd: 0.5, accent: '#3ad8ff', roof: 'truss', deco: ['screens'] },
  { city: 'Pretoria', land: 'Zuid-Afrika', venue: 'SunBet Arena at Time Square', tier: 'P1', sky: HALL, court: '#3a7ad8', out: '#4a4f57', floor: '#2a2d33', stand: '#20242c', crowd: 0.3, accent: '#ffffff', roof: 'truss', deco: ['secondcourt', 'screens'] },
  { city: 'Londen', land: 'Verenigd Koninkrijk', venue: 'The O2', tier: 'P1', sky: ['#120a24', '#3a2a5a'], court: '#4a5f7a', out: '#d8dbe2', floor: '#1d3fae', stand: '#2a2f45', crowd: 0.25, accent: '#ff4fd8', roof: 'arch', deco: ['screens'] },
  { city: 'Madrid', land: 'Spanje', venue: 'Movistar Arena', tier: 'P1', sky: ['#020305', '#07090d'], court: '#2c66cc', out: '#22252a', floor: '#0f1114', stand: '#141c2e', crowd: 0.3, accent: '#2fd6ff', roof: 'truss', deco: ['spotlight', 'screens'] },
  { city: 'Parijs', land: 'Frankrijk', venue: 'Stade Roland-Garros', tier: 'Major', outdoor: true, sky: ['#7fb6e8', '#fde9c4'], court: '#2a5fd0', out: '#2c2f35', floor: '#34373d', stand: '#6a6f78', crowd: 0.95, accent: '#2a7a4a', roof: 'none', deco: ['sun', 'bigstadium'] },
  { city: 'Rotterdam', land: 'Nederland', venue: 'Rotterdam Ahoy', tier: 'P2', sky: ['#0c0604', '#2a140a'], court: '#2c6ad0', out: '#2b2e33', floor: '#1a1c20', stand: '#7a3a14', crowd: 0.95, accent: '#ff8a2a', roof: 'truss', deco: ['orangeglow'] },
  { city: 'Düsseldorf', land: 'Duitsland', venue: 'Castello Düsseldorf', tier: 'P2', sky: ['#14081c', '#3a1440'], court: '#2a5ed0', out: '#2c2f36', floor: '#1d1f25', stand: '#4a1a50', crowd: 0.7, accent: '#ff3bd0', roof: 'truss', deco: ['screens'] },
  { city: 'Milaan', land: 'Italië', venue: 'Allianz Cloud', tier: 'P1', sky: ['#0a0614', '#241440'], court: '#2f6ad8', out: '#2a2d33', floor: '#191b20', stand: '#1d2c5a', crowd: 0.6, accent: '#b04bff', roof: 'truss', deco: ['purplelights', 'screens'] },
  { city: 'Koeweit-Stad', land: 'Koeweit', venue: 'The Arena Kuwait', tier: 'Major', sky: ['#02040a', '#0a1428'], court: '#2b66d0', out: '#1f2d4a', floor: '#121a2a', stand: '#0f1a30', crowd: 0.3, accent: '#2a9dff', roof: 'truss', deco: ['ringlights', 'screens'] },
  { city: 'Dubai', land: 'Verenigde Arabische Emiraten', venue: 'Dubai Duty Free Tennis Stadium', tier: 'P1', outdoor: true, sky: NIGHT, court: '#3a76d4', out: '#4a4e56', floor: '#33363c', stand: '#2a2f3a', crowd: 1.0, accent: '#4ab8ff', roof: 'none', deco: ['floodlights', 'bigstadium'] },
  { city: 'Acapulco', land: 'Mexico', venue: 'Arena GNP Seguros', tier: 'Major', outdoor: true, sky: ['#08041a', '#2a1452'], court: '#2a2f8a', out: '#1d1a3a', floor: '#151230', stand: '#2a2050', crowd: 0.8, accent: '#c45cff', roof: 'none', deco: ['palms', 'beams', 'purplelights'] },
  { city: 'Barcelona', land: 'Spanje', venue: 'Palau Sant Jordi', tier: 'Finale', sky: ['#0a0705', '#2a1c10'], court: '#2a62c8', out: '#2c2f34', floor: '#1b1d21', stand: '#5a3a1a', crowd: 0.95, accent: '#ffc24a', roof: 'dome', deco: ['screens', 'ringlights'] }
  ]
};
})();
