/* SwingLab: 3D-rackets op ware grootte (maten in mm, resultaat in meter).
   Oorsprong = midden van de greep, blad naar boven (+y), slagvlak naar +z. */
var SwingRackets = (function () {
  var MM = 0.001, FIJN = true;
  function lin(hex) { var c = new THREE.Color(hex); return FIJN ? c.convertSRGBToLinear() : c; }   /* het spel tekent zonder sRGB-uitvoer */
  function tint(hex, f) { var c = new THREE.Color(hex), t = new THREE.Color(f < 0 ? '#000' : '#fff'); return '#' + c.lerp(t, Math.abs(f)).getHexString(); }
  function licht(hex) { var c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.55; }
  var METAAL = { '#b9bec6': 1, '#e6b53a': 1, '#b0703a': 1, '#dfe9f2': 1, '#7fd8ff': 1 };
  function lak(hex) {
    var m = METAAL[hex.toLowerCase()];
    if (!FIJN) return new THREE.MeshStandardMaterial({ color: lin(hex), roughness: m ? 0.28 : 0.38, metalness: m ? 0.4 : 0.1 });
    return new THREE.MeshPhysicalMaterial({ color: lin(hex), roughness: m ? 0.24 : 0.38, metalness: m ? 0.85 : 0.05, clearcoat: m ? 0.8 : 0.4, clearcoatRoughness: 0.22, envMapIntensity: m ? 1 : 0.8, specularIntensity: m ? 1 : 0.4 });
  }
  function mat(hex, r) { return new THREE.MeshStandardMaterial({ color: lin(hex), roughness: r == null ? 0.8 : r, metalness: 0 }); }

  /* ---- hulpvormen ---- */
  function rondRecht(w, d, r, n) {           /* doorsnede: afgeronde rechthoek, tegen de klok in */
    if (!FIJN) n = 1;
    var out = [], k = [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]];
    k.forEach(function (h) { for (var i = 0; i <= n; i++) { var a = (h[2] + i / n) * Math.PI / 2; out.push([h[0] + Math.cos(a) * r, h[1] + Math.sin(a) * r]); } });
    return out;
  }
  function herverdeel(p, n, dicht) {         /* punten op gelijke afstand */
    var q = p.slice(); if (dicht) q.push(p[0]);
    var L = [0]; for (var i = 1; i < q.length; i++) L.push(L[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
    var out = [], tot = L[L.length - 1], j = 1, m = dicht ? n : n - 1;
    for (var k = 0; k < n; k++) {
      var s = tot * k / m; while (j < L.length - 1 && L[j] < s) j++;
      var f = (s - L[j - 1]) / Math.max(1e-9, L[j] - L[j - 1]);
      out.push([q[j - 1][0] + (q[j][0] - q[j - 1][0]) * f, q[j - 1][1] + (q[j][1] - q[j - 1][1]) * f]);
    }
    return out;
  }
  function normalen(p, dicht) {              /* links van de looprichting = buitenkant */
    return p.map(function (_, i) {
      var a = p[dicht ? (i - 1 + p.length) % p.length : Math.max(0, i - 1)], b = p[dicht ? (i + 1) % p.length : Math.min(p.length - 1, i + 1)];
      var x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [-y / l, x / l];
    });
  }
  function schuif(p, d, dicht) { var n = normalen(p, dicht); return p.map(function (q, i) { return [q[0] + n[i][0] * d, q[1] + n[i][1] * d]; }); }
  function buis(p, prof, dicht, diep) {    /* doorsnede langs een lijn trekken */
    var n = normalen(p, dicht), M = prof.length, pos = [], idx = [], N = p.length;
    for (var i = 0; i < N; i++) { var s = diep ? diep(p[i][1]) : 1; for (var j = 0; j < M; j++) pos.push((p[i][0] + n[i][0] * prof[j][0]) * MM, (p[i][1] + n[i][1] * prof[j][0]) * MM, prof[j][1] * s * MM); }
    for (i = 0; i < (dicht ? N : N - 1); i++) for (j = 0; j < M; j++) {
      var i2 = (i + 1) % N, j2 = (j + 1) % M, a = i * M + j, b = i * M + j2, c = i2 * M + j, d = i2 * M + j2;
      idx.push(a, b, c, b, d, c);
    }
    if (!dicht) [0, N - 1].forEach(function (e) {   /* uiteinden dicht */
      var m = pos.length / 3; pos.push(p[e][0] * MM, p[e][1] * MM, 0); for (var j = 0; j < M; j++) { var o = (e * M + j) * 3; pos.push(pos[o], pos[o + 1], pos[o + 2]); }
      for (j = 0; j < M; j++) { var x = m + 1 + j, y = m + 1 + (j + 1) % M; if (e) idx.push(x, y, m); else idx.push(y, x, m); }
    });
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function bezier(start, delen, n) {         /* delen: [x1,y1,x2,y2,x,y] */
    var out = [start], p = start;
    delen.forEach(function (b) {
      for (var i = 1; i <= n; i++) { var t = i / n, u = 1 - t; out.push([u * u * u * p[0] + 3 * u * u * t * b[0] + 3 * u * t * t * b[2] + t * t * t * b[4], u * u * u * p[1] + 3 * u * u * t * b[1] + 3 * u * t * t * b[3] + t * t * t * b[5]]); }
      p = [b[4], b[5]];
    });
    return out;
  }
  function spiegel(rechts) { return rechts.slice(1).reverse().map(function (p) { return [-p[0], p[1]]; }).concat(rechts); }   /* linksonder, over de top, rechtsonder */
  function binnen(p, x, y) { var r = false; for (var i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; }
  function afstand(p, x, y) {
    var m = 1e9; for (var i = 0, j = p.length - 1; i < p.length; j = i++) { var ax = p[j][0], ay = p[j][1], bx = p[i][0] - ax, by = p[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1))); m = Math.min(m, Math.hypot(x - ax - bx * t, y - ay - by * t)); }
    return m;
  }
  function doek(w, h, f) { var c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }
  function textuur(c, kleur) { var t = new THREE.CanvasTexture(c); if (kleur && FIJN) t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t; }

  /* blad: plaat met (gaatjes en) een tekening op voor- en achterkant */
  function plaat(omtrek, dikte, gaten, teken, ruw, zijkleur) {
    var s = new THREE.Shape(omtrek.map(function (p) { return new THREE.Vector2(p[0], p[1]); }));
    (gaten || []).forEach(function (g) { var h = new THREE.Path(); h.absarc(g[0], g[1], 6.5, 0, Math.PI * 2, false); s.holes.push(h); });
    var b = 1, geo = new THREE.ExtrudeGeometry(s, { depth: dikte - 2 * b, bevelEnabled: true, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: FIJN ? 2 : 1, curveSegments: FIJN ? 10 : 4 });
    geo.translate(0, 0, -dikte / 2 + b); geo.computeBoundingBox();
    var bb = geo.boundingBox.clone(), w = bb.max.x - bb.min.x, h = bb.max.y - bb.min.y, P = geo.attributes.position, U = geo.attributes.uv;
    for (var i = 0; i < P.count; i++) { var u = (P.getX(i) - bb.min.x) / w; U.setXY(i, P.getZ(i) >= 0 ? u : 1 - u, (P.getY(i) - bb.min.y) / h); }
    geo.scale(MM, MM, MM);
    var px = (FIJN ? 2048 : 512) / Math.max(w, h), tx = textuur(doek(Math.round(w * px), Math.round(h * px), function (c, W, H) {
      c.setTransform(px, 0, 0, -px, -bb.min.x * px, bb.max.y * px);   /* tekenen in mm, y naar boven */
      teken(c, bb);
    }), true);
    var kap = !FIJN ? new THREE.MeshStandardMaterial({ map: tx, roughness: Math.max(0.45, ruw), metalness: 0.05 }) : new THREE.MeshPhysicalMaterial({ map: tx, roughness: ruw, metalness: 0.08, clearcoat: ruw < 0.5 ? 0.5 : 0.05, clearcoatRoughness: 0.25, envMapIntensity: 0.55 });
    return new THREE.Mesh(geo, [kap, mat(zijkleur, 0.9)]);
  }
  /* ---- opdruk ---- */
  function lijkt(a, b) { var p = new THREE.Color(a), q = new THREE.Color(b); return Math.abs(p.r - q.r) + Math.abs(p.g - q.g) + Math.abs(p.b - q.b) < 0.35; }
  function opKleur(k) { return lijkt(k.frame, k.face) ? (licht(k.face) ? '#15171c' : '#ffffff') : k.frame; }   /* altijd zichtbaar op het blad */
  function inkt(hex) { return licht(hex) ? '#15171c' : '#ffffff'; }
  function boogTekst(c, t, cx, cy, r, mid, h, kleur) {   /* strak woordmerk dat een boog volgt */
    var L = [], tot = 0; c.save(); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = '700 ' + h + 'px Archivo, "Segoe UI", Arial, sans-serif'; c.fillStyle = kleur; c.globalAlpha = 0.72;
    for (var i = 0; i < t.length; i++) { var b = c.measureText(t[i]).width + h * 0.34; L.push(tot + b / 2); tot += b; }
    for (i = 0; i < t.length; i++) { var a = mid + (L[i] - tot / 2) / r; c.save(); c.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); c.rotate(a + Math.PI / 2); c.scale(1, -1); c.fillText(t[i], 0, 0); c.restore(); }
    c.restore();
  }
  function staart(c, p, af, van, tot, kleur, a0, dicht) {   /* zwaaistreep langs een lijn: dun begin, breed einde */
    var n = normalen(p), N = p.length - 1, in1 = [], in2 = [];
    p.forEach(function (q, i) { var w = van + (tot - van) * (dicht ? Math.pow(i / N, 1.4) : Math.pow(Math.sin(i / N * Math.PI), 1.2)); if (!dicht) w *= Math.min(1, Math.min(i, N - i) / 12); in1.push([q[0] - n[i][0] * af, q[1] - n[i][1] * af]); in2.push([q[0] - n[i][0] * (af + w), q[1] - n[i][1] * (af + w)]); });
    var v = c.createLinearGradient(p[0][0], p[0][1], p[N][0], p[N][1]), kl = new THREE.Color(kleur), rgb = [kl.r, kl.g, kl.b].map(function (x) { return Math.round(x * 255); }).join(',');
    v.addColorStop(0, 'rgba(' + rgb + ',0)'); v.addColorStop(0.35, 'rgba(' + rgb + ',' + a0 * 0.6 + ')'); v.addColorStop(0.75, 'rgba(' + rgb + ',' + a0 + ')'); v.addColorStop(1, 'rgba(' + rgb + ',' + (dicht ? a0 : 0) + ')');
    c.fillStyle = v; c.beginPath(); in1.concat(in2.reverse()).forEach(function (q, i) { c[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }); c.fill();
  }
  /* woordmerk op de rand van het frame, loopt mee met de bocht. zij: 'voor', 'achter' of 'buiten' */
  function randTekst(g, p, zij, af, hoogte, kleur) {
    if (!FIJN) return;
    p = herverdeel(p, 40); var n = normalen(p), pos = [], uv = [], idx = [], lang = 0, N = p.length;
    for (var i = 1; i < N; i++) lang += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    p.forEach(function (q, i) { [1, -1].forEach(function (s) {
      var o = zij === 'buiten' ? af : s * hoogte / 2, z = zij === 'buiten' ? -s * hoogte / 2 : zij === 'voor' ? af : -af;
      pos.push((q[0] + n[i][0] * o) * MM, (q[1] + n[i][1] * o) * MM, z * MM); uv.push(zij === 'achter' ? 1 - i / (N - 1) : i / (N - 1), s > 0 ? 1 : 0); }); if (i < N - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); });
    var geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    var tx = textuur(doek(1024, Math.max(16, Math.round(1024 * hoogte / lang)), function (c, W, H) { c.fillStyle = kleur; c.font = '700 ' + H * 0.8 + 'px Archivo, "Segoe UI", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; try { c.letterSpacing = H * 0.28 + 'px'; } catch (e) {} c.fillText('SWINGLAB', W / 2, H * 0.55); }), true);
    g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.4, transparent: true, side: THREE.DoubleSide, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false })));
  }
  function weefsel(c, bb, basis) {           /* fijn carbon, schuin geweven */
    var st = FIJN ? 2.4 : 7, wit = licht(basis), op = wit ? 'rgba(0,0,0,.035)' : 'rgba(255,255,255,.04)', neer = wit ? 'rgba(0,0,0,.008)' : 'rgba(0,0,0,.12)';
    for (var y = bb.min.y, r = 0; y < bb.max.y; y += st, r++) for (var x = bb.min.x, k = 0; x < bb.max.x; x += st, k++) { c.fillStyle = (r + k) % 4 < 2 ? op : neer; c.fillRect(x, y, st, st); }
  }

  /* greep met gewikkelde grip, afwerkband en dop */
  function greep(g, len, w, d, kleur, accent, dopb, kw, kd, logo) {   /* kw, kd: hoeveel breder de kraag is */
    kw = kw || 3.4; kd = kd || 3.4;
    var T = FIJN ? 40 : 14, Y = FIJN ? Math.round(len * 1.3) : 3, pos = [], uv = [], idx = [], pitch = 24;
    for (var i = 0; i <= Y; i++) for (var j = 0; j <= T; j++) {
      var y = -len / 2 + len * i / Y, th = j / T * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
      var e = 3.2, r = 1 / Math.pow(Math.pow(Math.abs(c) / (w / 2), e) + Math.pow(Math.abs(s) / (d / 2), e), 1 / e);
      var f = y / pitch + j / T; f -= Math.floor(f);
      if (FIJN) r += Math.min(1, Math.max(0, (len / 2 - Math.abs(y) - 12) / 14)) * (0.7 * f - 1.3 * Math.exp(-Math.pow(Math.min(f, 1 - f) / 0.05, 2)));   /* overlap en naad */
      pos.push(c * r * MM, y * MM, s * r * MM); uv.push(j / T * 6, y / 16);
    }
    for (i = 0; i < Y; i++) for (j = 0; j < T; j++) { var a = i * (T + 1) + j, b = a + 1, k = a + T + 1, l = k + 1; idx.push(a, k, b, b, k, l); }
    var geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    var bt = textuur(doek(64, 64, function (c) { c.fillStyle = '#999'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#333'; [[16, 16], [48, 16], [32, 48], [0, 48], [64, 48]].forEach(function (p) { c.beginPath(); c.arc(p[0], p[1], 5, 0, 7); c.fill(); }); }));
    bt.wrapS = bt.wrapT = THREE.RepeatWrapping;
    var m = mat(kleur, 0.92); m.bumpMap = bt; m.bumpScale = 0.0006; g.add(new THREE.Mesh(geo, m));
    function ring(y0, y1, a, b, mt) {        /* afgerond blokje: [breedte, diepte] onder en boven */
      var n = FIJN ? 72 : 18, pos = [], idx = [], f = [[a, y0], [b, y1]];
      f.forEach(function (q) { for (var i = 0; i < n; i++) { var t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), r = 1 / Math.pow(Math.pow(Math.abs(c) / (q[0][0] / 2), 3.6) + Math.pow(Math.abs(s) / (q[0][1] / 2), 3.6), 1 / 3.6); pos.push(c * r * MM, q[1] * MM, s * r * MM); } });
      for (var i = 0; i < n; i++) { var j = (i + 1) % n; idx.push(i, i + n, j, j, i + n, j + n); }
      f.forEach(function (q, e) { var m = pos.length / 3; pos.push(0, q[1] * MM, 0); for (var i = 0; i < n; i++) pos.push(pos[(e * n + i) * 3], pos[(e * n + i) * 3 + 1], pos[(e * n + i) * 3 + 2]); for (i = 0; i < n; i++) { var x = m + 1 + i, y = m + 1 + (i + 1) % n; if (e) idx.push(m, y, x); else idx.push(m, x, y); } });
      var cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setIndex(idx); cg.computeVertexNormals(); g.add(new THREE.Mesh(cg, mt));
    }
    var zw = mat('#17191d', 0.6), B = -len / 2, W = w + kw, D = d + kd, bw = w + dopb, bd = d + dopb;
    ring(len / 2 - 24, len / 2 - 12, [w + 0.6, d + 0.6], [W, D], zw); ring(len / 2 - 12, len / 2 + 2, [W, D], [W, D], zw); ring(len / 2 + 2, len / 2 + 3.5, [W, D], [W - 2.5, D - 2.5], zw);
    ring(B + 5, B + 13, [bw, bd], [w + 0.6, d + 0.6], zw); ring(B - 3, B + 5, [bw, bd], [bw, bd], zw); ring(B - 5, B - 3, [bw - 4, bd - 4], [bw, bd], zw);
    if (logo && FIJN) {                              /* klein merkteken onderaan */
      var lg = new THREE.CircleGeometry(9 * MM, 40); lg.rotateX(Math.PI / 2); lg.translate(0, (B - 5.15) * MM, 0);
      g.add(new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ roughness: 0.6, map: textuur(doek(256, 256, function (c) { c.fillStyle = '#17191d'; c.fillRect(0, 0, 256, 256); c.strokeStyle = c.fillStyle = '#8b929d'; c.lineWidth = 9; c.beginPath(); c.arc(128, 128, 112, 0, 7); c.stroke(); c.font = '700 150px Archivo, "Segoe UI", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('S', 128, 138); }), true) })));
    }
  }
  /* dicht stuk waar twee armen samenkomen, met een ronde boog bovenaan */
  function hartstuk(g, L, R, zak, diep, boog, m) {   /* L en R: arm van onder naar boven */
    var l = L[L.length - 1], r = R[R.length - 1], u = herverdeel(bezier(l, [[l[0] * 0.72, l[1] - zak * 1.3, r[0] * 0.72, r[1] - zak * 1.3, r[0], r[1]]], 24), 30);
    var hs = new THREE.Shape(L.concat(u.slice(1, -1), R.slice().reverse()).map(function (p) { return new THREE.Vector2(p[0] * MM, p[1] * MM); }));
    var hg = new THREE.ExtrudeGeometry(hs, { depth: diep * MM, bevelEnabled: false }); hg.translate(0, 0, -diep / 2 * MM);
    g.add(new THREE.Mesh(hg, m), new THREE.Mesh(buis(u, rondRecht(boog, diep + 1.5, boog * 0.42, 6)), m));
  }

  /* ---- padel ---- */
  var PADEL = {
    standaard: [[72, 330, 129, 281, 129, 212], [129, 142, 84, 90, 50, 50], [34, 31, 20, 14, 17, -14]],
    rond:      [[74, 318, 131, 262, 131, 190], [131, 128, 92, 88, 54, 53], [35, 35, 20, 14, 17, -14]],
    traan:     [[76, 330, 129, 290, 129, 227], [129, 155, 78, 91, 48, 50], [35, 31, 20, 14, 17, -14]],
    diamant:   [[80, 330, 129.5, 297, 129.5, 237], [129.5, 164, 75, 92, 47, 50], [34.5, 30.5, 20, 14, 17, -14]]
  };
  function padel(g, vorm, k, det) {
    var len = 122, y0 = len / 2, lakF = lak(k.frame);
    greep(g, len, 34, 29, k.grip, lakF, 7, 11, 9, false);
    var buiten = herverdeel(spiegel(bezier([0, vorm === 'rond' ? 318 : 330], PADEL[vorm], 24)), det ? 200 : 64).map(function (p) { return [p[0], p[1] + y0]; });
    var midden = schuif(buiten, -6), dik = 38, prof = rondRecht(12, dik, 4.6, 5);
    g.add(new THREE.Mesh(buis(midden, prof, false, function (y) { var t = Math.max(0, Math.min(1, (y - y0) / 55)); return 0.7 + 0.3 * t * t * (3 - 2 * t); }), lakF));
    /* dicht hart onderaan, waar de armen samenkomen */
    var lk = [], rk = []; midden.forEach(function (p) { if (p[1] < y0 + 40) (p[0] < 0 ? lk : rk).push(p); }); rk.reverse();
    hartstuk(g, lk, rk, 12, 26, 10, lakF);
    /* brug onder het blad */
    var yb = y0 + 92, links = null, rechts = null;
    midden.forEach(function (p) { if (p[1] >= yb) { if (!links) links = p; rechts = p; } });
    var brug = herverdeel(bezier(links, [[links[0] * 0.6, yb - 24, rechts[0] * 0.6, yb - 24, rechts[0], rechts[1]]], 30), 40);
    g.add(new THREE.Mesh(buis(brug, rondRecht(11, dik - 2, 4.5, 5)), lakF));
    /* blad met echte gaatjes, plaats vrij voor het woordmerk */
    var vlak = midden.filter(function (p) { return p[1] >= yb; }).concat(brug.slice(1, -1).reverse()), gaten = [], my = y0 + 236, nb = midden.length, baan = herverdeel(midden.slice(Math.round(nb * 0.2), Math.round(nb * 0.72)), 80);
    for (var r = 0, y = y0 + 122; y < y0 + 325; y += 22, r++) for (var x = -125 + (r % 2 ? 12.5 : 0); x < 130; x += 25) {
      var rr = Math.hypot(x, y - my), letters = y < my && rr > 108 && Math.abs(x) < 70;
      if (binnen(vlak, x, y) && afstand(vlak, x, y) > 23 && !letters) gaten.push([x, y]);
    }
    g.add(plaat(vlak, dik - 5, gaten, function (c, bb) {
      c.fillStyle = k.face; c.fillRect(-200, -200, 400, 900);
      weefsel(c, bb, k.face); var kl = opKleur(k);
      staart(c, baan, 13, 1, 9, kl, 0.85); staart(c, baan, 28, 0.4, 2, kl, 0.5);
      boogTekst(c, 'SWINGLAB', 0, my, 134, -Math.PI / 2, 12.5, inkt(k.face));
    }, 0.42, tint(k.face, licht(k.face) ? -0.35 : 0.4)));
    [[0.13, 0.31], [0.69, 0.87]].forEach(function (s) { randTekst(g, midden.slice(Math.round(nb * s[0]), Math.round(nb * s[1])), 'buiten', 6.2, 13, inkt(k.frame)); });
    /* stootrand bovenaan */
    var n = buiten.length, top = midden.slice(Math.round(n * 0.34), Math.round(n * 0.66) + 1);
    g.add(new THREE.Mesh(buis(top, rondRecht(13.2, dik * 0.62, 5, 5)), mat(tint(k.frame, -0.72), 0.5)));
    if (!det) return;                        /* in de hand: geen koord */
    /* polskoord: door een oogje in de dop, met een knoop */
    var kd2 = mat('#1b1d22', 0.9), oog = new THREE.Mesh(new THREE.TorusGeometry(5.4 * MM, 1.3 * MM, 10, 32), mat('#8b929d', 0.35)); oog.rotation.x = Math.PI / 2; oog.position.y = -(len / 2 + 5) * MM; g.add(oog);
    var P = [[1.9, -58, 0], [1.9, -72, 0], [1.8, -86, 0], [13, -106, 5], [25, -134, 7], [19, -166, 3], [0, -178, 0], [-19, -166, -3], [-25, -134, 0], [-13, -106, 1], [-1.8, -86, 0], [-1.9, -72, 0], [-1.9, -58, 0]].map(function (p) { return new THREE.Vector3(p[0] * MM, p[1] * MM, p[2] * MM); });
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 90, 1.8 * MM, 10), kd2));
    var knoop = new THREE.Mesh(new THREE.SphereGeometry(4.6 * MM, 20, 14), kd2); knoop.scale.set(1.05, 1.25, 0.85); knoop.position.y = -84 * MM; g.add(knoop);
  }

  /* ---- tennis ---- */
  var TENNIS = { standaard: [130, 171], oversize: [141, 184], compact: [121, 160] };
  function tennis(g, vorm, k, det) {
    var len = 190, y0 = len / 2, a = TENNIS[vorm][0] - 5.5, b = TENNIS[vorm][1] - 5.5, tot = 685, cy = tot - len / 2 - b - 5.5, lakF = lak(k.frame), lakA = lak(k.face);
    greep(g, len, 33, 29, k.grip, lakF, 9, 5, 5, true);
    var N = det ? 180 : 80, ov = [];
    function punt(t) { var s = Math.sin(t); return [a * Math.cos(t) * (1 + 0.035 * s), cy + b * s]; }   /* iets breder bovenaan */
    for (var i = 0; i < 400; i++) ov.push(punt(-Math.PI / 2 - i / 400 * Math.PI * 2));   /* met de klok mee vanaf onder */
    ov = herverdeel(ov, N, true);
    var prof = rondRecht(11, 23, 4.8, 6);
    function stuk(f0, f1) { var o = []; for (var i = Math.round(f0 * N); i <= Math.round(f1 * N); i++) o.push(ov[i % N]); return o; }
    [[0.33, 0.67, lakF], [0.83, 1.17, lakF], [0.17, 0.33, lakA], [0.67, 0.83, lakA]].forEach(function (s) { g.add(new THREE.Mesh(buis(stuk(s[0], s[1]), prof), s[2])); });   /* kleurvlakken liggen gelijk met het frame */
    [[0.185, 0.315], [0.685, 0.815]].forEach(function (s) { randTekst(g, stuk(s[0], s[1]), 'buiten', 5.65, 10, inkt(k.face)); });
    g.add(new THREE.Mesh(buis(schuif(stuk(0.38, 0.62), 2.6), rondRecht(8, 13, 3.4, 4)), mat('#15171b', 0.6)));       /* stootrand */
    /* hals: twee armen naar de schacht */
    var armen = {};
    [1, -1].forEach(function (s) {
      var t0 = -Math.PI / 2 + s * 0.60, p = punt(t0), q = punt(t0 + s * 0.02), dx = (p[0] - q[0]), dy = (p[1] - q[1]), l = Math.hypot(dx, dy); dx /= l; dy /= l;
      var arm = [0.25, 0.2, 0.15, 0.1, 0.05].map(function (e) { return punt(t0 + s * e); }).concat(bezier(p, [[p[0] + dx * 30, p[1] + dy * 30, s * 34, cy - b - 22, s * 21, cy - b - 72], [s * 13, cy - b - 103, s * 8, y0 + 40, s * 7, y0 - 14]], 24));
      arm = herverdeel(arm, 60); armen[s] = arm.filter(function (p) { return p[1] < y0 + 42; }).reverse();
      g.add(new THREE.Mesh(buis(arm, rondRecht(10.8, 22.4, 4.7, 5)), lakF));
    });
    hartstuk(g, armen[-1], armen[1], 9, 20.6, 7, lakF);
    if (!det) {                              /* van ver: snaren als tekening, dat flikkert niet */
      var sv = new THREE.ShapeGeometry(new THREE.Shape(ov.map(function (p) { return new THREE.Vector2(p[0], p[1]); }))), SP = sv.attributes.position, SU = sv.attributes.uv;
      for (i = 0; i < SP.count; i++) SU.setXY(i, SP.getX(i) / 300 + 0.5, (SP.getY(i) - cy) / 380 + 0.5); sv.scale(MM, MM, MM);
      var st2 = textuur(doek(512, 648, function (c, W, H) { c.strokeStyle = k.strings; c.lineWidth = 4.5; for (var j = -8; j <= 8; j++) { c.beginPath(); c.moveTo(W / 2 + j * 28, 0); c.lineTo(W / 2 + j * 28, H); c.stroke(); } for (j = -12; j <= 12; j++) { c.beginPath(); c.moveTo(0, H / 2 + j * 28); c.lineTo(W, H / 2 + j * 28); c.stroke(); } }));
      g.add(new THREE.Mesh(sv, new THREE.MeshStandardMaterial({ map: st2, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.6 }))); return;
    }
    /* snaren: echt geweven, 16 x 19, tot in het frame */
    var pos = [], idx = [], R = 0.75, K = 6, ai = a - 3, bi = b - 3, mx = [], cr = [], ogen = [], rand = schuif(ov, -1, true);
    for (i = 0; i < 16; i++) mx.push((i - 7.5) * (2 * ai * 0.9 / 15));
    for (i = 0; i < 19; i++) cr.push(cy + (i - 9) * (2 * bi * 0.89 / 18));
    function einden(v, as) {                 /* waar een snaar het frame raakt */
      var lo = 1e9, hi = -1e9; rand.forEach(function (p, i) { var q = rand[(i + 1) % rand.length]; if ((p[as] - v) * (q[as] - v) > 0 || p[as] === q[as]) return; var s = p[1 - as] + (q[1 - as] - p[1 - as]) * (v - p[as]) / (q[as] - p[as]); lo = Math.min(lo, s); hi = Math.max(hi, s); });
      return [lo, hi];
    }
    function snaar(vast, kruis, staand, par) {
      var SEG = det ? 150 : 24, st = pos.length / 3, stap = kruis[1] - kruis[0], e = einden(vast, staand ? 0 : 1); e.forEach(function (v, i) { ogen.push([staand ? vast : v, staand ? v : vast, staand, i ? -1 : 1]); });
      for (var i = 0; i <= SEG; i++) {
        var s = e[0] + (e[1] - e[0]) * i / SEG, z = 0.75 * Math.cos((s - kruis[0]) / stap * Math.PI) * (par ? 1 : -1) * Math.min(1, Math.min(i, SEG - i) / SEG * 14);
        for (var j = 0; j < K; j++) { var h = j / K * Math.PI * 2, u = vast + Math.cos(h) * R; pos.push((staand ? u : s) * MM, (staand ? s : u) * MM, (z + Math.sin(h) * R) * MM); }
      }
      for (i = 0; i < SEG; i++) for (j = 0; j < K; j++) { var A = st + i * K + j, B = st + i * K + (j + 1) % K, C = A + K, D = B + K; if (staand) idx.push(A, C, B, B, C, D); else idx.push(A, B, C, B, D, C); }
    }
    mx.forEach(function (x, i) { snaar(x, cr, true, i % 2 === 0); });
    cr.forEach(function (y, i) { snaar(y, mx, false, i % 2 === 1); });
    var sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setIndex(idx); sg.computeVertexNormals();
    g.add(new THREE.Mesh(sg, mat(k.strings, 0.45)));
    if (det) {                               /* oogjes waar de snaren het frame ingaan */
      var og = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.35 * MM, 1.7 * MM, 7 * MM, 12), mat('#17191d', 0.6), ogen.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), een = new THREE.Vector3(1, 1, 1), op = new THREE.Vector3(0, 1, 0);
      ogen.forEach(function (o, i) { var v = o[2] ? new THREE.Vector3(0, o[3], 0) : new THREE.Vector3(o[3], 0, 0); Q.setFromUnitVectors(op, v); M4.compose(new THREE.Vector3(o[0], o[1], 0).addScaledVector(v, 3.6).multiplyScalar(MM), Q, een); og.setMatrixAt(i, M4); }); g.add(og);
    }
    var dem = new THREE.Mesh(new THREE.SphereGeometry(6 * MM, 20, 14), mat(k.frame, 0.6)); dem.scale.set(1.25, 1, 0.75); dem.position.set(0, (cr[0] - 11) * MM, 0); g.add(dem);   /* demper */
  }

  /* ---- pickleball ---- */
  var PICKLE = { standaard: [198, 275, 126, 46], lang: [186, 283, 138, 50], breed: [212, 262, 122, 40] };
  function pickle(g, vorm, k, det) {
    var d = PICKLE[vorm], w = d[0] / 2, h = d[1], len = d[2], r = d[3], y0 = len / 2, q = 0.45, lakF = lak(k.frame);
    greep(g, len, 34, 28, k.grip, lakF, 7, 10, 6, true);
    var re = [[0, h], [w - r, h]].concat(bezier([w - r, h], [[w - r * q, h, w, h - r * q, w, h - r]], 16).slice(1), bezier([w, h - r], [[w, h * 0.62, w, h * 0.45, w - 1.5, h * 0.3], [w - 4, h * 0.14, 46, 24, 27, 9], [21, 4, 17, 0, 16, -12]], 18).slice(1));
    var buiten = herverdeel(spiegel(re), det ? 180 : 80).map(function (p) { return [p[0], p[1] + y0]; });
    var midden = schuif(buiten, -2.6);
    g.add(new THREE.Mesh(buis(midden, rondRecht(6, 18, 2.8, 5)), lakF));
    g.add(plaat(midden, 14.5, null, function (c, bb) {
      c.fillStyle = k.face; c.fillRect(-200, -200, 400, 900);
      weefsel(c, bb, k.face); var kl = opKleur(k), s = w / 99, X = -78 * s, Y = y0 + h * 0.5 + 150, R = 196, baan = [];
      for (var i = 0; i <= 60; i++) { var a = (-112 + i * 1.95) * Math.PI / 180; baan.push([X + Math.cos(a) * R, Y + Math.sin(a) * R]); }
      staart(c, baan, -46, 1, 13, kl, 0.85, true); staart(c, baan, -66, 0.4, 3, kl, 0.5, true);
      boogTekst(c, 'SWINGLAB', X, Y, R + 26, -70 * Math.PI / 180, 15, inkt(k.face));
      for (var i = 0; i < 9000; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.09)'; c.fillRect(bb.min.x + Math.random() * 230, bb.min.y + Math.random() * 320, 0.7, 0.7); }   /* ruw oppervlak */
    }, 0.72, '#24272d'));
  }

  return {
    vormen: { padel: [['standaard', 'Standaard'], ['rond', 'Rond'], ['traan', 'Traan'], ['diamant', 'Diamant']], tennis: [['standaard', 'Standaard'], ['oversize', 'Groot blad'], ['compact', 'Compact']], pickleball: [['standaard', 'Standaard'], ['lang', 'Lang'], ['breed', 'Breed']] },
    maak: function (sport, vorm, kleuren, detail) {
      FIJN = detail !== false; var g = new THREE.Group(); (sport === 'padel' ? padel : sport === 'tennis' ? tennis : pickle)(g, vorm, kleuren, detail !== false);
      g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g;
    }
  };
})();
