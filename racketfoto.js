/* SwingLab: maakt één foto van je 3D-racket (doorzichtige achtergrond) voor op de telefoon (versie 115). Zo hoeft de telefoon tijdens het zwaaien niets in 3D te tekenen.
   Sinds versie 254 in een eigen draad (Worker), zodat de cijfertoetsen op het codescherm niet blijven hangen. Kan een toestel dat niet, dan laadt racketfoto.html ditzelfde bestand in een klein onzichtbaar venster.
   Vraag: {key, sport, vorm, kleuren}. Antwoord: {key, w, h, blob} uit de draad, {key, w, h, url} uit het venster, of {key, fout: true}. Verandert de foto, verhoog dan RACKET in sw.js en in index.html (RKFOTO.vak). */
(function () {
  'use strict';
  var draad = typeof window === 'undefined';
  function maak(v, gl) {
    var vormen = SwingRackets.vormen[v.sport] || [], vorm = vormen.some(function (x) { return x[0] === v.vorm; }) ? v.vorm : 'standaard';
    var o = { alpha: true, antialias: true, preserveDrawingBuffer: true }; if (gl) o.canvas = gl;
    var r = new THREE.WebGLRenderer(o); r.setPixelRatio(1); r.setClearColor(0, 0);
    r.outputEncoding = THREE.sRGBEncoding; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    var sc = new THREE.Scene(), env = new THREE.Scene();
    var box = function (x, y, z, w, h, d, l, s) { var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(l, l, l), side: s || THREE.FrontSide })); m.position.set(x, y, z); env.add(m); };
    box(0, 0, 0, 10, 10, 10, 0.05, THREE.BackSide); box(0, 4.8, 0, 5, 0.1, 4, 3.2); box(-4.8, 1, 2, 0.1, 6, 1.6, 3); box(4.8, 1, 1, 0.1, 6, 2.4, 1.6); box(1.5, 1, 4.8, 1.2, 6, 0.1, 1); box(0, 0, -4.8, 6, 3, 0.1, 1);
    var pm = new THREE.PMREMGenerator(r); sc.environment = pm.fromScene(env, 0.02).texture; pm.dispose();
    var zon = new THREE.DirectionalLight(0xffffff, 1.1); zon.position.set(-1, 1.6, 2.2); zon.castShadow = true; zon.shadow.mapSize.set(1024, 1024);
    var c = zon.shadow.camera; c.left = c.bottom = -0.5; c.right = c.top = 0.5; c.near = 0.5; c.far = 5; zon.shadow.bias = -0.0004; zon.shadow.normalBias = 0.002; sc.add(zon);
    var g = SwingRackets.maak(v.sport, vorm, v.kleuren, true); g.rotation.set(0, -0.06, 0); sc.add(g);
    var b = new THREE.Box3().setFromObject(g); b.min.y = v.sport === "tennis" ? -0.06 : -0.035;   /* versie 118: het handvat afsnijden voor de dop en het koord: het loopt onderaan uit je scherm */
    var sz = b.getSize(new THREE.Vector3()), m = b.getCenter(new THREE.Vector3());
    var hoogte = 1900, breed = Math.round(hoogte * sz.x / sz.y), t = Math.tan(13 * Math.PI / 180), cam = new THREE.PerspectiveCamera(26, breed / hoogte, 0.05, 20);
    r.setSize(breed, hoogte, false); cam.position.set(m.x, m.y, m.z + sz.z / 2 + sz.y / 2 / t * 1.02); cam.lookAt(m.x, m.y, m.z); r.render(sc, cam);
    return { r: r, w: breed, h: hoogte };
  }
  function klaar(f) { f.r.dispose(); if (f.r.forceContextLoss) f.r.forceContextLoss(); }
  if (!draad) { window.RacketFoto = function (v) { var f = maak(v), url = f.r.domElement.toDataURL('image/png'); klaar(f); return { key: v.key, url: url, w: f.w, h: f.h }; }; return; }
  self.onmessage = function (e) {
    var v = e.data, mis = function () { postMessage({ key: v.key, fout: true }); };
    try {
      self.document = { createElement: function () { return new OffscreenCanvas(8, 8); } };   /* rackets3d.js tekent zijn opdruk op een doek */
      importScripts('three.min.js', 'rackets3d.js');
      var letter = Promise.resolve(); try { var l = new FontFace('Archivo', "url('letters/archivo-latin.woff2')", { weight: '400 900', stretch: '62% 125%' }); self.fonts.add(l); letter = Promise.race([l.load(), new Promise(function (r) { setTimeout(r, 900); })]).catch(function () {}); } catch (x) {}
      letter.then(function () { var gl = new OffscreenCanvas(8, 8), f = maak(v, gl); return gl.convertToBlob({ type: 'image/png' }).then(function (b) { klaar(f); postMessage({ key: v.key, blob: b, w: f.w, h: f.h }); }); }).catch(mis);
    } catch (x) { mis(); }
  };
})();
