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
  /* de velden (versie 135): weinig, maar mooi. Elke ronde een willekeurig. Uitleg van de woorden staat in spel.js, "velden en stadions" */
  banen: [
  { city: 'Rome', land: 'Italië', venue: 'Foro Italico', outdoor: true, licht: 'goud', sky: DUSK, lucht: ['#4f79b4', '#e8b492', '#ffd9a6'], wolken: 0.5, uitzicht: true, decor: ['pijnbomen', 'heuvels', 'vlaggen'], deco: ['pines', 'floodlights'], roof: 'none',
    court: '#2360c4', out: '#1c3f86', floor: '#8c7f73', grond: '#8f8a66', beton: '#d9cdb9', wand: '#23304f', stand: '#c9bda8', bord: ['#16264f', '#0d1938'], accent: '#ffb35c', crowd: 0.88, vlag: ['#2f8a4a', '#f4f4f0', '#c63a34'] },
  { city: 'Barcelona', land: 'Spanje', venue: 'Palau Sant Jordi', licht: 'hal', sky: HALL, ring: true, neon: true, decor: [], deco: ['screens'], roof: 'truss',
    court: '#1f5fd0', out: '#123a86', floor: '#20242c', stand: '#27345a', accent: '#3aa0ff', crowd: 0.96 },
  { city: 'Brussel', land: 'België', venue: 'Gare Maritime', licht: 'hal', sky: HALL, hal: { breed: 28, z: 8.5, hoog: 12, glas: 0.17, hout: '#8a6546', ijzer: '#33453f', muur: '#94614a', daglicht: '#e6eff4' }, decor: [], deco: ['skylight'], roof: 'iron',
    court: '#23262c', out: '#c8963c', floor: '#7d6650', beton: '#8d8378', wand: '#1b1a1a', stand: '#3a3a3e', bord: ['#1d1a18', '#0f0d0c'], accent: '#f2c33c', crowd: 0.94 },
  { city: 'Gizeh', land: 'Egypte', venue: 'Newgiza Sports Club', outdoor: true, licht: 'avond', sky: NIGHT, lucht: ['#050a1c', '#1b2547', '#5a4256'], uitzicht: true, neon: true, decor: ['piramides', 'palmen', 'masten'], palmen: 9, deco: ['pyramids'], roof: 'none',
    court: '#1f63cf', out: '#a3352a', floor: '#4a3a34', grond: '#5a4632', stand: '#3a3f55', accent: '#ffb04a', crowd: 0.86 }
  ]
};
})();
