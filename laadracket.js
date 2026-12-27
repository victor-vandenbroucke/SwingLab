/* SwingLab: de draaiende rackets in de spelerslijst van het laadscherm (versie 251, vraag van Victor: "met de racket van hun die draait net zoals in de profielpaginas").
   Zelfde model, licht, stand en tempo als renderRacketStudio in spel.js (de pagina van een vriend).
   Draait in een eigen draad (Worker): zo blijven ze vloeiend terwijl de pagina het stadion bouwt, en houden ze het laden niet op.
   Kan een browser dat niet, dan laadt play.html ditzelfde bestand gewoon in de pagina en gebruikt window.LaadRackets.
   Opdrachten: warm | leeg {id, canvas, cw, ch} (doek klaarzetten) | zet {id, canvas, w, h, cw, ch, sport, av, x, stil} | maat {id, w, h, cw, ch, x} | weg {id} | draai {id} (een extra snelle draai, zonder id allemaal) | rust. Antwoord: ok {id} bij het eerste beeld, mis als 3D hier niet kan. */
(function () {
  var draad = typeof window === 'undefined';
  function maak(meld) {
    var T = THREE, L = {}, klok = 0, laatst = 0, R, SC, CAM, draai, warm = [];
    var beeld = self.requestAnimationFrame ? function (f) { return self.requestAnimationFrame(f); } : function (f) { return setTimeout(function () { f(performance.now()); }, 16); };
    var gl = draad ? new OffscreenCanvas(8, 8) : document.createElement('canvas');
    R = new T.WebGLRenderer({ canvas: gl, alpha: true, antialias: true, powerPreference: 'high-performance' });
    R.setClearColor(0, 0); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.outputEncoding = T.sRGBEncoding; R.setPixelRatio(1);
    SC = new T.Scene(); draai = new T.Group(); SC.add(draai); CAM = new T.PerspectiveCamera(26, 1, 0.05, 20);
    (function licht() {
      var env = new T.Scene(), box = function (x, y, z, w, h, d, l, s) { var m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(l, l, l), side: s || T.FrontSide })); m.position.set(x, y, z); env.add(m); };
      box(0, 0, 0, 10, 10, 10, 0.05, T.BackSide); box(0, 4.8, 0, 5, 0.1, 4, 3.2); box(-4.8, 1, 2, 0.1, 6, 1.6, 3); box(4.8, 1, 1, 0.1, 6, 2.4, 1.6); box(1.5, 1, 4.8, 1.2, 6, 0.1, 1); box(0, 0, -4.8, 6, 3, 0.1, 1);
      var pm = new T.PMREMGenerator(R); SC.environment = pm.fromScene(env, 0.02).texture; pm.dispose();
      var zon = new T.DirectionalLight(0xffffff, 1.1), c = zon.shadow.camera; zon.position.set(-1, 1.6, 2.2); zon.castShadow = true; zon.shadow.mapSize.set(1024, 1024); c.left = c.bottom = -0.5; c.right = c.top = 0.5; c.near = 0.5; c.far = 5; zon.shadow.bias = -0.0004; zon.shadow.normalBias = 0.002; SC.add(zon);
    })();
    function bouw(sport, av) { var d = SwingRackets.ontwerp(av, sport), k = SwingRackets.kleuren(d, sport), g = SwingRackets.maak(sport, SwingRackets.vorm(sport, d.shape), k, true), b = new T.Box3().setFromObject(g); g.position.y = -(b.min.y + b.max.y) / 2; return { g: g, b: b.max.x - b.min.x, h: b.max.y - b.min.y, kleur: k.frame }; }
    function ruim(m) { if (m) m.g.traverse(function (o) { if (o.isMesh) { o.geometry.dispose(); [].concat(o.material).forEach(function (x) { if (x.map) x.map.dispose(); if (x.bumpMap) x.bumpMap.dispose(); x.dispose(); }); } }); }
    function tint(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
    /* de gloed in de kleur van het racket, en bij een hoge kaart een donkere voet voor de naam. Hier getekend en niet met CSS: zo staat alles er meteen, ook als de pagina net vastzit in het laden */
    function gloed(r, k) {
      var c = r.c, w = r.w, h = r.h, hoog = w / h < 1.3, rx = w * (hoog ? 0.8 : 0.62), ry = h * (hoog ? 0.62 : 0.95), g;
      c.save(); c.globalAlpha = k; c.translate(w * (hoog ? 0.54 : 0.73), h * (hoog ? 0.42 : 0.46)); c.scale(rx, ry); g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, tint(r.m.kleur, 0.78)); g.addColorStop(hoog ? 0.6 : 0.55, tint(r.m.kleur, 0.25)); g.addColorStop(1, tint(r.m.kleur, 0)); c.fillStyle = g; c.fillRect(-2, -2, 4, 4); c.restore();
      if (hoog) { g = c.createLinearGradient(0, h, 0, 0); g.addColorStop(0, 'rgba(9,13,21,.94)'); g.addColorStop(0.2, 'rgba(9,13,21,.5)'); g.addColorStop(0.42, 'rgba(9,13,21,0)'); c.globalAlpha = k; c.fillStyle = g; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
    }
    function een(r, t) {
      var m = r.m, d = (t - r.t0) / 1000, tan = Math.tan(CAM.fov * Math.PI / 360), a = r.w / r.h;
      if (gl.width !== r.w || gl.height !== r.h) R.setSize(r.w, r.h, false);
      /* een lage, brede kaart: dichterbij, met het blad helemaal in beeld en het handvat dat onderaan uit beeld loopt */
      var z = Math.max(1, Math.min(1.6, 0.4 + a * 0.36)), ver = Math.max(m.h / 2 / tan, m.b / 2 / tan / a) * 1.1 / z + 0.1, y = z > 1 ? Math.max(0, m.h * 0.485 - (ver - 0.1) * tan * 0.93) : a < 1.3 ? -m.h * 0.05 : 0;   /* een hoge kaart: iets hoger, de naam staat eronder */
      CAM.aspect = a; CAM.position.set(0, y, ver); CAM.setViewOffset(r.w, r.h, -r.w * r.x, 0, r.w, r.h); CAM.updateProjectionMatrix();
      /* komt met een snelle draai binnen en draait dan rustig verder, zoals op de profielpagina */
      var x = r.extra ? (t - r.extra) / 1000 : 9;   /* versie 253: iemand komt erbij, of het spel begint: een ronde vlug rond, vloeiend in en uit */
      draai.rotation.set(0.06, -0.5 + (r.stil ? 0 : 0.5 * d - 6.283 * Math.exp(-d / 0.6) + (x < 1.1 ? 6.283 * (1 - Math.pow(1 - x / 1.1, 3)) : 0)), -0.24, 'ZYX');
      draai.add(m.g); R.render(SC, CAM); draai.remove(m.g);
      var kom = r.stil ? 1 : Math.min(1, d / 0.45); r.c.clearRect(0, 0, r.w, r.h); gloed(r, kom); r.c.globalAlpha = kom; r.c.drawImage(gl, 0, 0); r.c.globalAlpha = 1;
      if (!r.ok) { r.ok = true; meld({ t: 'ok', id: r.id }); }
    }
    function teken() {
      klok = 0; var t = performance.now(), id, r, n = 0;
      if (t - laatst < 11) { klok = beeld(teken); return; } laatst = t;   /* op een scherm van 144 beelden per seconde hoeft het niet zo vaak */
      for (id in L) { r = L[id]; if (!r.m || r.rust || r.stil && r.ok) continue; een(r, t); if (!r.stil) n++; }
      if (n) klok = beeld(teken);
    }
    /* cw en ch = de maat van het doek, w en h = het stuk linksboven dat de kaart toont */
    function doek(r, o) { if (r.cv.width !== o.cw || r.cv.height !== o.ch) { r.cv.width = o.cw; r.cv.height = o.ch; } else r.c.clearRect(0, 0, o.cw, o.ch); }
    function start() { if (!klok) klok = beeld(teken); }
    return function (o) {
      var r = L[o.id];
      if (o.t === 'warm') {   /* op het codescherm: alles een keer tekenen, dan staat het racket er straks meteen */
        ['padel', 'tennis', 'pickleball'].forEach(function (s) { var m = bouw(s, null); warm.push(m); R.setSize(64, 64, false); CAM.clearViewOffset(); CAM.aspect = 1; CAM.position.set(0, 0, 2); CAM.updateProjectionMatrix(); draai.add(m.g); R.render(SC, CAM); draai.remove(m.g); });
      } else if (o.t === 'leeg') {
        r = L[o.id] = { id: o.id, cv: o.canvas, c: o.canvas.getContext('2d') }; doek(r, o); r.c.fillStyle = 'rgba(0,0,0,.004)'; r.c.fillRect(0, 0, o.cw, o.ch);
      } else if (o.t === 'zet') {
        if (!r) r = L[o.id] = { id: o.id, cv: o.canvas, c: o.canvas.getContext('2d') };
        doek(r, o); r.w = o.w; r.h = o.h; r.x = o.x; r.stil = o.stil; var sleutel = o.sport + JSON.stringify((o.av && o.av.racket && o.av.racket[o.sport]) || 0);
        if (r.sleutel !== sleutel) { ruim(r.m); r.m = bouw(o.sport, o.av); r.sleutel = sleutel; }
        r.t0 = performance.now(); r.ok = false; r.rust = false; start();
      } else if (o.t === 'maat' && r) { doek(r, o); r.w = o.w; r.h = o.h; r.x = o.x; if (r.m && !r.rust) een(r, performance.now()); }
      else if (o.t === 'draai') { for (var nr in L) if (!o.id || L[nr] === r) L[nr].extra = performance.now(); }
      else if (o.t === 'weg' && r) { ruim(r.m); delete L[o.id]; }
      else if (o.t === 'rust') for (var id in L) { L[id].rust = true; L[id].c.clearRect(0, 0, L[id].cv.width, L[id].cv.height); }   /* het spel is begonnen: niets meer tekenen */
    };
  }
  if (!draad) { window.LaadRackets = maak; return; }
  var rij = [], doe = null;
  self.onmessage = function (e) { if (doe) doe(e.data); else rij.push(e.data); };
  try {
    self.document = { createElement: function () { return new OffscreenCanvas(8, 8); } };   /* rackets3d.js tekent zijn opdruk op een doek */
    importScripts('three.min.js', 'rackets3d.js' + self.location.search);
    /* de letter van de opdruk op het racket: zonder dit lettertype staat er een andere letter */
    var letter = Promise.resolve(); try { var f = new FontFace('Archivo', "url('letters/archivo-latin.woff2')", { weight: '400 900', stretch: '62% 125%' }); self.fonts.add(f); letter = Promise.race([f.load(), new Promise(function (r) { setTimeout(r, 900); })]).catch(function () {}); } catch (e) {}
    letter.then(function () { doe = maak(function (m) { postMessage(m); }); rij.splice(0).forEach(doe); }).catch(function (e) { postMessage({ t: 'mis', wat: String(e) }); });
  } catch (e) { postMessage({ t: 'mis', wat: String(e) }); }
})();
