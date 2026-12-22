/* SwingLab: alles wat alleen bij pickleball hoort (versie 120).
   Het grote scherm laadt dit bestand pas als je telefoon deze sport kiest. Het spel zelf staat in spel.js. */
(function () {
'use strict';
var L = window.SwingStart.LUCHT, NIGHT = L.NIGHT, HALL = L.HALL, DUSK = L.DUSK, DAY = L.DAY;
window.SwingStart.SPORT.pickleball = {
  kleur: '#2fbf5b',
  acc: [47, 191, 91],
  /* maten van het veld in meter en de standaardkleuren */
  baan: { name: 'Pickleball', L: 13.41, Wd: 6.1, net: 0.86, netPost: 0.914, court: '#2D5F8C', out: '#2E5E40', glass: false },
  /* van racketsnelheid naar balsnelheid */
  bal: 0.65,
  /* meeste topspin in toeren per minuut */
  effect: 1300,
  /* timing van de opslag in milliseconden */
  opslag: { ideal: 720, win: 280, dur: 1250 },
  /* gewicht, straal, luchtweerstand en stuit van de bal (uitleg in spel.js, "Balfysica") */
  fysica: { m: 0.0243, r: 0.0371, cd: 0.33, cl: 0.7, a: 0.6, e: 0.64, mu: 0.4, ge: 0.6, gmu: 0.3 },
  /* klank van de slag en de stuit */
  geluid: { nf: 1800, nq: 6, nv: 0.7, nd: 0.035, f0: 1100, f1: 700, bv: 0.7, bd: 0.06 },
  /* de trainingen (uitleg van type, P en target staat in spel.js) */
  trainingen: [
  { id: 'basis',  name: 'Drives vanaf achter',     type: 'ground',   P: 0.3, target: { y0: 0.55, y1: 1, x0: -1, x1: 1 } },
  { id: 'dink',   name: 'Dinks aan de kitchen',    type: 'dink',     P: 4.3, target: { y0: 0, y1: 0.32, x0: -1, x1: 1 }, reb: 3 },
  { id: 'volley', name: 'Volleys aan de kitchen',  type: 'volley',   P: 4.3, target: { y0: 0.4, y1: 1, x0: -1, x1: 1 } },
  { id: 'smash',  name: 'Smash op lobs',           type: 'overhead', P: 3.2, target: { y0: 0.3, y1: 1, x0: -1, x1: 1 }, liftOffset: 25 },
  { id: 'kort',   name: 'Korte ballen, naar de kitchen', type: 'short', P: 4.2, target: { y0: 0, y1: 0.32, x0: -1, x1: 1 }, reb: 4 },
  { id: 'opslag', name: 'Opslag', type: 'serveown', P: 0.2, target: { y0: 0.32, y1: 1, x0: -1, x1: 1 } },
  { id: 'mix',    name: 'Mix van alles',           type: 'mix' }
  ],
  /* de velden (versie 135): weinig, maar mooi. Elke ronde een willekeurig. Uitleg van de woorden staat in spel.js, "velden en stadions" */
  banen: [
  { city: 'Portorož', land: 'Slovenië', venue: 'Portorož Beach Arena', outdoor: true, licht: 'dag', sky: DAY, lucht: ['#2674cc', '#86c0ec', '#e6f2f6'], wolken: 0.45, uitzicht: true, decor: ['zee', 'kust', 'cipressen', 'vlaggen'], zee: ['#1f86b4', '#9fd6e2'], deco: ['trees'], roof: 'none',
    court: '#1f5fae', kitchen: '#35a3d6', out: '#d9c08e', floor: '#cdb588', grond: '#9fa77a', beton: '#d5d2c8', wand: '#1c4a78', stand: '#3f86b8', bord: ['#17507f', '#0f3a60'], accent: '#ffd23f', crowd: 0.9, vlag: ['#2a7fc4', '#ffffff', '#ffd23f'] },
  { city: 'Brisbane', land: 'Australië', venue: 'Queensland Tennis Centre', outdoor: true, licht: 'goud', sky: DUSK, lucht: ['#43659f', '#e59b7c', '#ffd08f'], wolken: 0.55, uitzicht: true, decor: ['skyline', 'bomen'], deco: ['trees'], roof: 'none',
    court: '#2a5cb8', kitchen: '#e07f3a', out: '#2f7f6a', floor: '#2f7f6a', grond: '#6d7a4e', beton: '#c4b5a6', wand: '#1c3d3a', stand: '#3d8f7a', bord: ['#17423d', '#0e2c29'], accent: '#ff9a4a', crowd: 0.9 },
  { city: 'Hongkong', land: 'China', venue: 'Kai Tak Arena', licht: 'hal', sky: HALL, ring: true, neon: true, decor: [], deco: ['screens'], roof: 'truss',
    court: '#5a2ec4', kitchen: '#8a4bf0', out: '#1a1d3a', floor: '#1a1d3a', stand: '#33285e', accent: '#2fe0d0', crowd: 0.95 },
  { city: 'Rijsel', land: 'Frankrijk', venue: 'JOCO Pickleball', licht: 'hal', sky: HALL, standH: 0.5, hal: { breed: 21, z: 6, hoog: 8.5, glas: 0.24, hout: '#c9a274', ijzer: '#2f4a55', muur: '#a8644a', daglicht: '#f2f7f9' }, decor: [], deco: ['skylight'], roof: 'iron',
    court: '#e0662a', kitchen: '#f2a03c', out: '#1f7f7c', floor: '#1f7f7c', beton: '#b39a7c', wand: '#17474a', stand: '#e8e2d4', bord: ['#143f42', '#0c2a2c'], accent: '#ffb347', crowd: 0.8 }
  ]
};
})();
