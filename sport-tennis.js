/* SwingLab: alles wat alleen bij tennis hoort (versie 120).
   Het grote scherm laadt dit bestand pas als je telefoon deze sport kiest. Het spel zelf staat in spel.js. */
(function () {
'use strict';
var L = window.SwingStart.LUCHT, NIGHT = L.NIGHT, HALL = L.HALL, DUSK = L.DUSK, DAY = L.DAY;
window.SwingStart.SPORT.tennis = {
  kleur: '#ff8a2a',
  acc: [255, 138, 42],
  /* maten van het veld in meter en de standaardkleuren */
  baan: { name: 'Tennis', L: 23.77, Wd: 10.97, net: 0.914, netPost: 1.07, court: '#2F6C8F', out: '#24553A', glass: false },
  /* van racketsnelheid naar balsnelheid */
  bal: 1.15,
  /* meeste topspin in toeren per minuut */
  effect: 2800,
  /* timing van de opslag in milliseconden */
  opslag: { ideal: 820, win: 260, dur: 1500 },
  /* gewicht, straal, luchtweerstand en stuit van de bal (uitleg in spel.js, "Balfysica") */
  fysica: { m: 0.058, r: 0.0329, cd: 0.51, cl: 1, a: 0.55, e: 0.76, mu: 0.6, ge: 0.7, gmu: 0.3 },
  /* klank van de slag en de stuit */
  geluid: { nf: 2600, nq: 1.6, nv: 1.0, nd: 0.04, f0: 420, f1: 180, bv: 0.6, bd: 0.07 },
  /* de trainingen (uitleg van type, P en target staat in spel.js) */
  trainingen: [
  { id: 'basis',  name: 'Rally vanaf de baseline', type: 'ground',   P: 0.3, target: { y0: 0.6, y1: 1, x0: -1, x1: 1 } },
  { id: 'return', name: 'Return van service',      type: 'serve',    P: 0.0, target: { y0: 0.5, y1: 1, x0: -1, x1: 1 }, reb: 20 },
  { id: 'volley', name: 'Volleys aan het net',     type: 'volley',   P: 8.9, target: { y0: 0.5, y1: 1, x0: -1, x1: 1 } },
  { id: 'smash',  name: 'Smash op lobs',           type: 'overhead', P: 7.4, target: { y0: 0.3, y1: 1, x0: -1, x1: 1 }, liftOffset: 25 },
  { id: 'kort',   name: 'Korte ballen, naar het net', type: 'short', P: 8.6, target: { y0: 0.5, y1: 1, x0: -1, x1: 1 } },
  { id: 'opslag', name: 'Opslag', type: 'serveown', P: -0.3, target: { y0: 0, y1: 0.54, x0: -0.75, x1: 0.75 } },
  { id: 'mix',    name: 'Mix van alles',           type: 'mix' }
  ],
  /* de velden (versie 135): weinig, maar mooi. Elke ronde een willekeurig. Uitleg van de woorden staat in spel.js, "velden en stadions" */
  banen: [
  { city: 'Londen', land: 'Verenigd Koninkrijk', venue: 'Wimbledon – Centre Court', iconic: 'wimbledon', dress: 'white', surface: 'grass', outdoor: true, licht: 'dag', sky: DAY, lucht: ['#2f74c8', '#8dbce8', '#e4eff7'], wolken: 0.7, ring: true, naam: false, decor: ['dakring'], deco: ['whiteroof', 'bigstadium'], roof: 'none',
    court: '#4f9439', out: '#4f9439', floor: '#173f24', grond: '#3f6a35', beton: '#8f978c', wand: '#12351f', stand: '#1f5334', bord: ['#12381f', '#0c2917'], accent: '#6a3a92', crowd: 0.95, lines: '#fbfbf6', dakkleur: '#e9ece8',
    publiek: ['#f3f3ef', '#ffffff', '#e8e2d2', '#cfdcea', '#9fb8d2', '#2c3e66', '#e9d3b0', '#d7a9a6', '#7f9a78', '#f1e7c0', '#5a6b8f', '#c9ccd6'] },
  { city: 'Parijs', land: 'Frankrijk', venue: 'Roland Garros – Court Philippe-Chatrier', iconic: 'rolandgarros', surface: 'clay', outdoor: true, licht: 'goud', sky: DUSK, lucht: ['#4a86cf', '#c8cfe0', '#ffe0b4'], wolken: 0.45, ring: true, naam: false, decor: ['dakring'], deco: ['whiteroof', 'bigstadium'], roof: 'none',
    court: '#c4622f', out: '#c4622f', floor: '#174a2e', grond: '#6f7a58', beton: '#b4ada2', wand: '#123d2b', stand: '#2b5f49', bord: ['#0f4a33', '#0a3323'], accent: '#e2712d', crowd: 0.96, lines: '#f8f5ee', dakkleur: '#e6e3dc',
    publiek: ['#f3efe6', '#ffffff', '#e8dcc6', '#d9b38a', '#c8744a', '#2c3e66', '#7a8fb0', '#f0d7b2', '#5c4a42', '#b9c4cf', '#8a3a38'] },
  { city: 'Indian Wells', land: 'Verenigde Staten', venue: 'Indian Wells Tennis Garden', surface: 'hard', outdoor: true, licht: 'dag', sky: DAY, lucht: ['#2a6cc4', '#86b9ea', '#f0e6d4'], wolken: 0.28, uitzicht: true, decor: ['bergen', 'palmen', 'vlaggen'], palmen: 16, mtn: '#7a5644', mtn2: '#b08a6c', deco: ['mountains', 'floodlights'], roof: 'none',
    court: '#5a55a8', out: '#3f8a58', floor: '#3a3f46', grond: '#b59a72', beton: '#c2b9ab', wand: '#2b2f5c', stand: '#5f5aa0', bord: ['#2b2a62', '#1b1b45'], accent: '#ffc24a', crowd: 0.93, vlag: ['#5a55a8', '#ffffff', '#3f8a58'] },
  { city: 'Acapulco', land: 'Mexico', venue: 'Arena GNP Seguros', surface: 'hard', outdoor: true, licht: 'avond', sky: NIGHT, lucht: ['#060a20', '#23285a', '#a3527a'], uitzicht: true, neon: true, decor: ['zee', 'kust', 'palmen', 'masten'], zee: ['#0b1838', '#3a3560'], mtn: '#1a2138', mtn2: '#2c3350', palmen: 14, deco: ['palms'], roof: 'none',
    court: '#2a55d0', out: '#1b2f7c', floor: '#2a2f3a', grond: '#2a2c33', stand: '#3b2f6a', accent: '#ff4fa0', crowd: 0.92 }
  ]
};
})();
