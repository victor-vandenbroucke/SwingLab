/* SwingLab: materialen, licht en draaibare kijker voor de trofeeën (versie 139).
   SwingKijk.foto(id, niveau, breed, hoog, draai) maakt de foto's in trofeeen/ (zie Voorbeelden/bron/trofeeen.html).
   SwingKijk.open(vak, id, niveau, naam) toont één trofee in 3D die je met je vinger ronddraait. Niveau 0 = nog niet behaald. */
var SwingKijk = (function () {
  'use strict';
  var METAAL = [null, ['#a9632f', 0.3], ['#c5cad1', 0.24], ['#e3a62d', 0.23], ['#a5cbd8', 0.17], ['#4fb4ea', 0.17], ['#8a5fe8', 0.21]];
  var SCHAP = [0.3, -0.16, -0.34];   /* links en rechts op het schap kijken ze een beetje naar het midden */
  var R = null, sc = null, cam = null, stand = null, nu = null, lus = 0;
  function kl(h) { return new THREE.Color(h).convertSRGBToLinear(); }
  function std(h, r, m, x) { return new THREE.MeshStandardMaterial(Object.assign({ color: kl(h), roughness: r, metalness: m || 0 }, x)); }
  function lak(h, r, x) { return new THREE.MeshPhysicalMaterial(Object.assign({ color: kl(h), roughness: r, clearcoat: 0.8, clearcoatRoughness: 0.2 }, x)); }
  function stof(n, niv) {
    if (!niv) return n === 'glas' ? new THREE.MeshStandardMaterial({ color: kl('#39465a'), transparent: true, opacity: 0.25, depthWrite: false }) : std(n === 'voet' || n === 'greep' ? '#161b24' : n === 'letters' ? '#0f131a' : '#303b4d', 0.55, 0.35);
    var m = METAAL[niv];
    switch (n) {
      case 'metaal': return std(m[0], m[1], 1);
      case 'plaatje': return std(niv === 3 ? '#d9dde3' : '#e3a62d', 0.3, 1);
      case 'accent': return lak('#1b4fc4', 0.4, { metalness: 0.2 });
      case 'scherm': return lak('#0d3f8f', 0.3);
      case 'vlam': return lak('#f0661c', 0.35);
      case 'voet': return lak('#15161b', 0.42, { clearcoat: 0.55, clearcoatRoughness: 0.14, envMapIntensity: 0.75 });
      case 'bal': return std('#bcd32a', 0.95);
      case 'naad': case 'lijn': case 'snaar': return std('#f5f6f1', 0.55);
      case 'greep': return std('#23262e', 0.85);
      case 'letters': return std('#1a1b20', 0.5);
      case 'zand': return std('#e9c98a', 0.9);
      case 'fluweel': return std('#1d3f94', 0.95);
      case 'juweel': return new THREE.MeshPhysicalMaterial({ color: kl('#3f8fe8'), metalness: 0.55, roughness: 0.06, clearcoat: 1 });
      case 'glas': return new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, roughness: 0.03, clearcoat: 1, depthWrite: false });
    }
    return std('#ff00ff', 1);
  }
  function model(id, niv, naam, fijn) {
    var t = SwingTrofee.maak(id, { naam: naam, fijn: fijn || 1 }), s = SwingTrofee.perStof(t), g = new THREE.Group();
    Object.keys(s).forEach(function (k) { var m = new THREE.Mesh(SwingTrofee.vorm(s[k]), stof(k, niv)); m.castShadow = k !== 'glas'; m.receiveShadow = true; g.add(m); });
    g.userData.hoogte = t.hoogte; return g;
  }
  function weg(g) { if (!g) return; if (g.parent) g.parent.remove(g); g.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
  function toneel() {
    if (R) return; R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setClearColor(0, 0);
    R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    sc = new THREE.Scene(); var env = new THREE.Scene();
    [[0, 0, 0, 10, 10, 10, 0.16, 1], [0, 4.8, 0.8, 4.6, 0.1, 3.2, 6], [-4.8, 1.2, 1.2, 0.1, 6.5, 1.7, 4], [4.8, 1, 0.6, 0.1, 6.5, 2.4, 2.4], [-1.9, 1.6, 4.8, 1.5, 5, 0.1, 1.7], [1.7, 1.2, 4.8, 1.1, 6, 0.1, 1.2], [0, -1.2, 4.8, 8, 1.2, 0.1, 0.5], [0, 0.5, -4.8, 7, 3, 0.1, 0.9]].forEach(function (b) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(b[3], b[4], b[5]), new THREE.MeshBasicMaterial({ color: new THREE.Color(b[6], b[6], b[6]), side: b[7] || 0 })); m.position.set(b[0], b[1], b[2]); env.add(m);
    });
    var pm = new THREE.PMREMGenerator(R); sc.environment = pm.fromScene(env, 0.015).texture; pm.dispose();
    var z = new THREE.DirectionalLight(0xfff0d6, 1.2), q = z.shadow.camera; z.position.set(-70, 455, 235); z.target.position.y = 70; z.castShadow = true; z.shadow.mapSize.set(2048, 2048);
    q.left = q.bottom = -130; q.right = q.top = 130; q.near = 100; q.far = 800; z.shadow.bias = -0.0006; z.shadow.normalBias = 0.6; sc.add(z, z.target);
  }
  function licht(niv) { R.toneMappingExposure = niv ? 1.08 : 0.72; }
  /* foto voor op het schap: alles op dezelfde schaal, 124 bij 175 mm, de voet onderaan */
  function foto(id, niv, naam, b, h, draai) {
    toneel(); licht(niv); var g = model(id, niv, naam, 1.2), c = new THREE.PerspectiveCamera(20, b / h, 10, 3000), D = 175 / 2 / Math.tan(Math.PI / 18); g.rotation.y = draai; sc.add(g);
    c.position.set(0, 80.5 + 55, D); c.lookAt(0, 80.5, 0); R.setPixelRatio(1); R.setSize(b, h, false); R.render(sc, c); weg(g); return R.domElement;
  }
  function beeld() { if (nu) R.render(sc, cam); }
  function maat() {
    if (!nu) return; var b = nu.vak.clientWidth, h = nu.vak.clientHeight; if (!b || !h) return;
    R.setPixelRatio(Math.min(2.5, window.devicePixelRatio || 1)); R.setSize(b, h, false); cam.aspect = b / h;
    var H = Math.max(204, 142 / cam.aspect), D = H / 2 / Math.tan(cam.fov * Math.PI / 360); cam.position.set(0, 84 + 70, D); cam.lookAt(0, 84, 0); cam.updateProjectionMatrix(); beeld();
  }
  function open(vak, id, niv, naam, klaar) {
    toneel(); sluit(); licht(niv); cam = new THREE.PerspectiveCamera(20, 1, 10, 4000);
    if (!stand) { stand = new THREE.Mesh(new THREE.CylinderGeometry(56, 59, 9, 96), lak('#12151c', 0.35, { envMapIntensity: 0.6 })); stand.position.y = -4.6; stand.receiveShadow = true; }
    var g = model(id, niv, naam); sc.add(g, stand); nu = { vak: vak, g: g, a: SCHAP[SwingTrofee.ids.indexOf(id) % 3], v: niv ? 0.011 : 0.006, zelf: true, sleep: null, t: 0 };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) nu.v = 0;
    var el = R.domElement; el.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab'; vak.appendChild(el); maat(); g.rotation.y = nu.a; beeld();
    el.onpointerdown = function (e) { nu.sleep = { x: e.clientX, a: nu.a, l: e.clientX }; nu.zelf = false; nu.v = 0; try { el.setPointerCapture(e.pointerId); } catch (x) {} start(); };
    el.onpointermove = function (e) { if (!nu || !nu.sleep) return; nu.a = nu.sleep.a + (e.clientX - nu.sleep.x) * 0.0125; nu.v = Math.max(-0.11, Math.min(0.11, (e.clientX - nu.sleep.l) * 0.0125)); nu.sleep.l = e.clientX; };
    el.onpointerup = el.onpointercancel = function () { if (nu) nu.sleep = null; };
    window.addEventListener('resize', maat); if (klaar) klaar(); start();
  }
  function start() { if (!lus) lus = requestAnimationFrame(stap); }
  function stap(t) {
    lus = 0; if (!nu) return; var dt = nu.t ? Math.min(3, (t - nu.t) / 16.7) : 1; nu.t = t;
    if (nu.sleep) nu.v *= 0.8; else { nu.a += nu.v * dt; if (!nu.zelf) nu.v *= Math.pow(0.955, dt); }
    nu.g.rotation.y = nu.a; beeld(); if (nu.sleep || Math.abs(nu.v) > 0.0004) start(); else nu.t = 0;
  }
  function sluit() { if (lus) cancelAnimationFrame(lus); lus = 0; window.removeEventListener('resize', maat); if (!nu) return; weg(nu.g); if (stand) sc.remove(stand); nu = null; if (R && R.domElement.parentNode) R.domElement.parentNode.removeChild(R.domElement); }
  /* alles weg uit het geheugen als je de trofeekast sluit */
  function stop() { sluit(); if (!R) return; if (stand) { stand.geometry.dispose(); stand.material.dispose(); } if (sc.environment) sc.environment.dispose(); R.dispose(); if (R.forceContextLoss) R.forceContextLoss(); R = sc = stand = null; }
  return { foto: foto, schap: SCHAP, open: open, sluit: sluit, stop: stop, metaal: METAAL, staat: function () { return nu && { a: nu.a, v: nu.v, geheugen: R.info.memory.geometries }; } };
})();
