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
  /* de locaties: elke ronde speel je op een willekeurige */
  banen: [
  { city: 'Londen', land: 'Verenigd Koninkrijk', venue: 'Wimbledon – Centre Court', tier: 'Grand Slam', iconic: 'wimbledon', dress: 'white', surface: 'grass', outdoor: true, sky: ['#3f86d8', '#e2eef9'], court: '#4f9a3a', out: '#47902f', floor: '#173f24', stand: '#24452f', crowd: 0.97, standH: 1.25, accent: '#5a2a82', roof: 'none', deco: ['whiteroof', 'bigstadium'], lines: '#f6f6f0' },
  { city: 'Parijs', land: 'Frankrijk', venue: 'Roland Garros – Court Philippe-Chatrier', tier: 'Grand Slam', iconic: 'rolandgarros', surface: 'clay', outdoor: true, sky: ['#4a8fe0', '#dcecf8'], court: '#c25f2c', out: '#ba5a29', floor: '#174a2e', stand: '#2c4a38', crowd: 0.97, standH: 1.2, accent: '#1f5a36', roof: 'none', deco: ['whiteroof', 'bigstadium'], lines: '#f4f2ec' },
  { city: 'Monte-Carlo', land: 'Monaco', venue: 'Monte-Carlo Country Club', tier: 'Tour 1000', outdoor: true, sky: ['#4a8fd8', '#cfe6f7'], court: '#c8622f', out: '#c05b2b', floor: '#2f6a3a', stand: '#5f6a70', crowd: 0.95, accent: '#1f7a3a', roof: 'none', deco: ['sea', 'hotel', 'hillside'] },
  { city: 'Rome', land: 'Italië', venue: 'Foro Italico', tier: 'Tour 1000', outdoor: true, sky: ['#5a9ee0', '#dcecf7'], court: '#b8592b', out: '#c9c6bd', floor: '#4f8a3f', stand: '#dcdad3', crowd: 0.04, standH: 0.55, accent: '#d8d5cc', roof: 'none', deco: ['statues', 'pines', 'whiteroof'] },
  { city: 'Gstaad', land: 'Zwitserland', venue: 'Roy Emerson Arena', tier: 'Tour 250', outdoor: true, sky: ['#4a8fe0', '#d6e9f8'], court: '#cd6a33', out: '#c4612e', floor: '#5a5f66', stand: '#3a4f8a', crowd: 0.75, accent: '#2a5ad0', roof: 'none', deco: ['alps', 'chalets'], mtn: '#4f7f45' },
  { city: 'Indian Wells', land: 'Verenigde Staten', venue: 'Indian Wells Tennis Garden', tier: 'Tour 1000', outdoor: true, sky: ['#6aa6e0', '#f2dcb4'], court: '#4a58a6', out: '#56a052', floor: '#3a3f46', stand: '#5a5560', crowd: 1.0, accent: '#2a7a3a', roof: 'none', deco: ['mountains', 'bigstadium', 'floodlights'], mtn: '#8a5f4a' },
  { city: 'Londen', land: 'Verenigd Koninkrijk', venue: 'The Queen\'s Club', tier: 'Tour 500', outdoor: true, sky: ['#3f86d8', '#d6e9f8'], court: '#5c9a42', out: '#538f3a', floor: '#5a2a6a', stand: '#4a3a52', crowd: 0.9, accent: '#8a2aa8', roof: 'none', deco: ['clubhouse'], lines: '#f4f4ee' },
  { city: 'Barcelona', land: 'Spanje', venue: 'Real Club de Tenis Barcelona', tier: 'Tour 500', outdoor: true, sky: ['#4a8fd8', '#d6e9f8'], court: '#c65f2e', out: '#bf592b', floor: '#3a4f7a', stand: '#2f4f8a', crowd: 0.95, accent: '#2a5ad0', roof: 'none', deco: ['floodlights', 'trees', 'flats'] },
  { city: 'Umag', land: 'Kroatië', venue: 'ITC Stella Maris', tier: 'Tour 250', outdoor: true, sky: ['#2a2f5a', '#f2894a'], court: '#c9632f', out: '#c05a2b', floor: '#2a3a6a', stand: '#2f4a8a', crowd: 0.85, accent: '#2a5ad0', roof: 'none', deco: ['sunset', 'trees', 'floodlights', 'sea'] },
  { city: 'Acapulco', land: 'Mexico', venue: 'Arena GNP Seguros', tier: 'Tour 500', outdoor: true, sky: NIGHT, court: '#2a6ad0', out: '#3ec0e0', floor: '#2a2f3a', stand: '#7a7f88', crowd: 0.4, accent: '#3a2ab8', roof: 'none', deco: ['domes', 'floodlights', 'redseats'] }
  ]
};
})();
