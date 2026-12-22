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
  /* de locaties: elke ronde speel je op een willekeurige */
  banen: [
  { city: 'Barcelona', land: 'Spanje', venue: 'Tennis Despí', tier: 'Tour Europa', outdoor: true, sky: ['#4a8fe0', '#d8eaf8'], court: '#4f93d8', kitchen: '#5fa3e2', out: '#6a6f76', floor: '#8a8e94', stand: '#6a6f76', crowd: 0.3, standH: 0.5, accent: '#1f5a46', roof: 'none', deco: ['tennisbg', 'tents'] },
  { city: 'Lille', land: 'Frankrijk', venue: 'JOCO Pickleball', tier: 'Open', sky: ['#cfd4d8', '#eef0f2'], court: '#e8742a', kitchen: '#e8742a', out: '#2f8e8c', floor: '#2a8584', walls: '#e6e8ea', accent: '#111111', roof: 'iron', roofCol: 'rgba(90,70,60,.9)', crowd: 0, deco: ['skylight', 'multicourt'] },
  { city: 'Portorož', land: 'Slovenië', venue: 'Športni center Portorož', tier: 'Tour Europa', outdoor: true, sky: DAY, court: '#2a58a8', kitchen: '#3a8ad8', out: '#3f9a5a', floor: '#8a3a2a', stand: '#3a3f46', crowd: 0.9, standH: 0.6, accent: '#3a8ad8', roof: 'none', deco: ['trees', 'multicourt'] },
  { city: 'Brisbane', land: 'Australië', venue: 'Queensland Tennis Centre', tier: 'Tour Australië', outdoor: true, sky: ['#4a8fe0', '#e0eef8'], court: '#2f62c0', kitchen: '#2f62c0', out: '#4a9a4a', floor: '#d8d6cc', stand: '#3a3f46', crowd: 0.85, standH: 0.45, accent: '#2f62c0', roof: 'none', deco: ['multicourt', 'tents'] },
  { city: 'Ho Chi Minhstad', land: 'Vietnam', venue: 'Global City', tier: 'Tour Azië', sky: ['#e6e2d8', '#f6f2ea'], court: '#2c5fa0', kitchen: '#2c5fa0', out: '#3a6ab0', floor: '#345f9a', walls: '#ece6d8', accent: '#2a2f3a', roof: 'arch', archFill: true, crowd: 0, deco: ['bigscreen'] },
  { city: 'Hongkong', land: 'China', venue: 'Kai Tak Arena', tier: 'Tour Azië', sky: ['#06080c', '#12161e'], court: '#2a6ad8', kitchen: '#2a6ad8', out: '#2462c8', floor: '#1d2a44', walls: '#14181f', accent: '#1d2a5a', roof: 'truss', crowd: 0, deco: ['multicourt'] },
  { city: 'Toronto', land: 'Canada', venue: 'Pickleplex Social Club', tier: 'Open', sky: ['#2a2a3a', '#4a4a5a'], court: '#3a2a8a', kitchen: '#e8742a', out: '#b8bcc2', floor: '#a8acb2', walls: '#3a2a7a', accent: '#1d1d24', roof: 'truss', crowd: 0, deco: ['pillars', 'multicourt'] },
  { city: 'Vancouver', land: 'Canada', venue: 'The Nest Sports', tier: 'Open', sky: ['#d8dce2', '#f0f2f4'], court: '#3e5f8e', kitchen: '#8a7a5c', out: '#4a6a96', floor: '#3e5f8e', walls: '#eceef0', accent: '#16181c', roof: 'steel', crowd: 0, deco: ['curtains', 'multicourt'] }
  ]
};
})();
