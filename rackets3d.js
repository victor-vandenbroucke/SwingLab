/* SwingLab: 3D-rackets op ware grootte (maten in mm, resultaat in meter).
   Oorsprong = midden van de greep, blad naar boven (+y), slagvlak naar +z. */
var SwingRackets = (function () {
  var MM = 0.001, FIJN = true;
  var SPORT = { padel: '#2f7bff', tennis: '#ff8a2a', pickleball: '#2fbf5b' };   /* gelijk aan kleur in sport-*.js */
  var KLEUR = { brons: '#b0703a', platina: '#dfe9f2', diamant: '#7fd8ff', pro: '#0d0f13', legende: '#6a2cc8', zwart: '#1b1d22', wit: '#f2f2f2', rood: '#d63b3b', blauw: '#2f7bff', groen: '#2fbf5b', oranje: '#ff8a2a', roze: '#ff5fa2', geel: '#f2d43a', paars: '#7a4be0', navy: '#1d2a4a', goud: '#e6b53a', neon: '#c6ff3a', zilver: '#b9bec6',
    grijs: '#6f7782', lichtblauw: '#8ccaf2', turkoois: '#19b5ad', bordeaux: '#7d2036', zand: '#d9c7a3', olijf: '#66723f', koraal: '#ff6f5e', lavendel: '#b7a3ea', titanium: '#7c848f', rosegoud: '#d99a86', parelmoer: '#efe8f3', chroom: '#d3dae2' };
  function lin(hex) { var c = new THREE.Color(hex); return FIJN ? c.convertSRGBToLinear() : c; }   /* het spel tekent zonder sRGB-uitvoer */
  function tint(hex, f) { var c = new THREE.Color(hex), t = new THREE.Color(f < 0 ? '#000' : '#fff'); return '#' + c.lerp(t, Math.abs(f)).getHexString(); }
  function licht(hex) { var c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.55; }
  /* 1 = metaal, 2 = spiegelend (chroom), 3 = parelmoer */
  var METAAL = { '#b9bec6': 1, '#e6b53a': 1, '#b0703a': 1, '#dfe9f2': 1, '#7fd8ff': 1, '#d99a86': 1, '#7c848f': 1, '#d3dae2': 2, '#efe8f3': 3 };
  function metaal(hex) { return METAAL[String(hex).toLowerCase()] || 0; }
  function lak(hex) {
    var m = metaal(hex);
    if (!FIJN) return new THREE.MeshStandardMaterial({ color: lin(hex), roughness: m === 2 ? 0.16 : m ? 0.28 : 0.38, metalness: m === 3 ? 0.15 : m ? 0.4 : 0.1 });
    if (m === 2) return new THREE.MeshPhysicalMaterial({ color: lin(hex), roughness: 0.09, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.35 });
    if (m === 3) return new THREE.MeshPhysicalMaterial({ color: lin(hex), roughness: 0.3, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.12, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [260, 260] });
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
  function plaat(omtrek, dikte, gaten, teken, ruw, zijkleur, metal, opening) {
    var s = new THREE.Shape(omtrek.map(function (p) { return new THREE.Vector2(p[0], p[1]); }));
    (gaten || []).forEach(function (g) { var h = new THREE.Path(); h.absarc(g[0], g[1], 6.5, 0, Math.PI * 2, false); s.holes.push(h); });
    if (opening) s.holes.push(new THREE.Path(opening.map(function (p) { return new THREE.Vector2(p[0], p[1]); })));
    var b = 1, geo = new THREE.ExtrudeGeometry(s, { depth: dikte - 2 * b, bevelEnabled: true, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: FIJN ? 2 : 1, curveSegments: FIJN ? 10 : 4 });
    geo.translate(0, 0, -dikte / 2 + b); geo.computeBoundingBox();
    var bb = geo.boundingBox.clone(), w = bb.max.x - bb.min.x, h = bb.max.y - bb.min.y, P = geo.attributes.position, U = geo.attributes.uv;
    for (var i = 0; i < P.count; i++) { var u = (P.getX(i) - bb.min.x) / w; U.setXY(i, P.getZ(i) >= 0 ? u : 1 - u, (P.getY(i) - bb.min.y) / h); }
    geo.scale(MM, MM, MM);
    var px = (FIJN ? 2048 : 512) / Math.max(w, h), tx = textuur(doek(Math.round(w * px), Math.round(h * px), function (c, W, H) {
      c.setTransform(px, 0, 0, -px, -bb.min.x * px, bb.max.y * px);   /* tekenen in mm, y naar boven */
      teken(c, bb);
    }), true);
    var kap = !FIJN ? new THREE.MeshStandardMaterial({ map: tx, roughness: metal ? 0.34 : Math.max(0.45, ruw), metalness: metal && metal < 3 ? 0.35 : 0.05 }) : metal === 3 ? new THREE.MeshPhysicalMaterial({ map: tx, roughness: 0.32, metalness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.18, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [300, 300], envMapIntensity: 0.8 }) :
      metal ? new THREE.MeshPhysicalMaterial({ map: tx, roughness: metal === 2 ? 0.16 : 0.3, metalness: metal === 2 ? 0.5 : 0.72, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: metal === 2 ? 0.95 : 1 }) : new THREE.MeshPhysicalMaterial({ map: tx, roughness: ruw, metalness: 0.08, clearcoat: ruw < 0.5 ? 0.5 : 0.05, clearcoatRoughness: 0.25, envMapIntensity: 0.55 });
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
  function rgba(hex, a) { var k = new THREE.Color(hex); return 'rgba(' + [k.r, k.g, k.b].map(function (x) { return Math.round(x * 255); }).join(',') + ',' + a + ')'; }
  /* versie 150: patroon op het blad, in de kleur van het frame. Alles in mm; bb = het vlak. strepen hoort bij de sport en staat in teken() */
  function patroon(c, bb, k, soort) {
    var x0 = bb.min.x, x1 = bb.max.x, y0 = bb.min.y, y1 = bb.max.y, w = x1 - x0, h = y1 - y0, kl = opKleur(k), v, i, j, x, y;
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    if (soort === 'verloop') { v = c.createLinearGradient(0, y0 + h * 0.18, 0, y1); v.addColorStop(0, rgba(kl, 0)); v.addColorStop(0.55, rgba(kl, 0.5)); v.addColorStop(1, rgba(kl, 0.96)); c.fillStyle = v; c.fillRect(x0, y0, w, h); }
    if (soort === 'helft') {
      c.fillStyle = rgba(kl, 0.92); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x0 + w * 0.72, y1); c.lineTo(x0 + w * 0.28, y0); c.lineTo(x1, y0); c.fill();
      c.strokeStyle = rgba(kl, 0.6); c.lineWidth = 1.6; c.beginPath(); c.moveTo(x0 + w * 0.72 - 9, y1); c.lineTo(x0 + w * 0.28 - 9, y0); c.stroke();
    }
    if (soort === 'lijnen') { v = c.createLinearGradient(0, y0 + h * 0.2, 0, y1); v.addColorStop(0, rgba(kl, 0)); v.addColorStop(0.4, rgba(kl, 0.45)); v.addColorStop(1, rgba(kl, 0.95)); c.strokeStyle = v; for (i = -40; i < 60; i++) { c.lineWidth = i % 4 ? 0.9 : 2.6; c.beginPath(); c.moveTo(x0 + i * 8, y0); c.lineTo(x0 + i * 8 + h * 0.62, y1); c.stroke(); } }
    if (soort === 'golven') for (i = 0; i < 26; i++) {
      var f = i / 25; c.strokeStyle = rgba(kl, 0.12 + 0.75 * f * f); c.lineWidth = 0.8 + 3.4 * f; c.beginPath();
      for (x = x0 - 4; x <= x1 + 4; x += 4) { y = y0 + h * (0.24 + 0.78 * f) + (6 + 12 * f) * Math.sin((x - x0) / w * 5.2 + f * 3.4); c[x === x0 - 4 ? 'moveTo' : 'lineTo'](x, y); } c.stroke();
    }
    if (soort === 'geo') {
      var S = 34, wil = function (a, b) { var s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, pt = function (a, b) { return [x0 + (a + (b & 1 ? 0.5 : 0) - 1) * S + (wil(a, b) - 0.5) * 15, y0 + (b - 1) * S * 0.86 + (wil(b + 9, a) - 0.5) * 15]; };
      for (j = 0; j < 14; j++) for (i = 0; i < 12; i++) {
        var A = pt(i, j), B = pt(i + 1, j), C = pt(i, j + 1), D = pt(i + 1, j + 1);
        (j & 1 ? [[A, B, D], [A, D, C]] : [[A, B, C], [B, D, C]]).forEach(function (q, n) { var t = Math.max(0, Math.min(1, ((q[0][1] + q[1][1] + q[2][1]) / 3 - y0) / h * 1.15 - 0.22)), a = t * (0.35 + 0.65 * wil(i * 3 + n, j * 7)); c.fillStyle = rgba(kl, a.toFixed(3)); c.strokeStyle = rgba(kl, (a * 0.9).toFixed(3)); c.lineWidth = 0.5; c.beginPath(); c.moveTo(q[0][0], q[0][1]); c.lineTo(q[1][0], q[1][1]); c.lineTo(q[2][0], q[2][1]); c.closePath(); c.fill(); c.stroke(); });
      }
    }
    if (soort === 'topo') for (i = 1; i < 26; i++) {
      c.strokeStyle = rgba(kl, i % 5 ? 0.42 : 0.9); c.lineWidth = i % 5 ? 0.9 : 1.8; c.beginPath();
      for (j = 0; j <= 160; j++) { var a = j / 160 * Math.PI * 2, r = i * 12 * (1 + 0.2 * Math.sin(2 * a + 0.6 + i * 0.05) + 0.11 * Math.sin(3 * a + 2 + i * 0.13) + 0.05 * Math.sin(5 * a + i * 0.21)); c[j ? 'lineTo' : 'moveTo'](x0 + w * 0.7 + Math.cos(a) * r, y0 + h * 0.72 + Math.sin(a) * r * 0.94); } c.stroke();
    }
    if (soort === 'karbon') { var st = 11, wit = licht(k.face); for (y = y0, i = 0; y < y1; y += st, i++) for (x = x0, j = 0; x < x1; x += st, j++) {
      var op = (i + j) % 4 < 2; v = op ? c.createLinearGradient(x, 0, x + st, 0) : c.createLinearGradient(0, y, 0, y + st); var l = wit ? '0,0,0' : '255,255,255', z = op ? 0.25 : 0.12; v.addColorStop(0, 'rgba(' + l + ',0.01)'); v.addColorStop(0.5, 'rgba(' + l + ',' + z + ')'); v.addColorStop(1, 'rgba(' + l + ',0.01)'); c.fillStyle = v; c.fillRect(x, y, st - 0.5, st - 0.5); } }
    c.restore();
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
  /* woordmerk op het blad: bij Helft krijgt elke kant een letterkleur die je kunt lezen */
  function merk(c, bb, k, cx, cy, r, mid, h) {
    boogTekst(c, 'SWINGLAB', cx, cy, r, mid, h, inkt(k.face)); if (k.print !== 'helft') return;
    var w = bb.max.x - bb.min.x, x0 = bb.min.x, y0 = bb.min.y, y1 = bb.max.y; c.save(); c.beginPath(); c.moveTo(bb.max.x, y1); c.lineTo(x0 + w * 0.72, y1); c.lineTo(x0 + w * 0.28, y0); c.lineTo(bb.max.x, y0); c.clip();
    patroon(c, bb, k, 'helft'); boogTekst(c, 'SWINGLAB', cx, cy, r, mid, h, inkt(opKleur(k))); c.restore();
  }
  function weefsel(c, bb, basis) {           /* fijn carbon, schuin geweven */
    var st = FIJN ? 2.4 : 7, wit = licht(basis), op = wit ? 'rgba(0,0,0,.035)' : 'rgba(255,255,255,.04)', neer = wit ? 'rgba(0,0,0,.008)' : 'rgba(0,0,0,.12)';
    if (metaal(basis)) {                     /* metaal is geborsteld, niet geweven */
      for (var q = 0; q < 900; q++) { var yy = bb.min.y + Math.random() * (bb.max.y - bb.min.y); c.fillStyle = q % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.07)'; c.fillRect(bb.min.x + (Math.random() - 0.3) * 200, yy, 60 + Math.random() * 220, 0.25 + Math.random() * 0.5); }
      var vg = c.createLinearGradient(bb.min.x, bb.max.y, bb.max.x, bb.min.y); vg.addColorStop(0, 'rgba(255,255,255,.12)'); vg.addColorStop(0.45, 'rgba(0,0,0,.06)'); vg.addColorStop(0.62, 'rgba(255,255,255,.1)'); vg.addColorStop(1, 'rgba(0,0,0,.24)'); c.fillStyle = vg; c.fillRect(bb.min.x, bb.min.y, 400, 500); return;
    }
    for (var y = bb.min.y, r = 0; y < bb.max.y; y += st, r++) for (var x = bb.min.x, k = 0; x < bb.max.x; x += st, k++) { c.fillStyle = (r + k) % 4 < 2 ? op : neer; c.fillRect(x, y, st, st); }
  }

  /* greep met gewikkelde grip, afwerkband en dop */
  function greep(g, len, w, d, kleur, wikkel, tweede, dopb, kw, kd, logo) {   /* kw, kd: hoeveel breder de kraag is */
    kw = kw || 3.4; kd = kd || 3.4;
    var T = FIJN ? 40 : 14, Y = FIJN ? Math.round(len * 1.3) : 3, pos = [], uv = [], idx = [], pitch = wikkel === 'ribbel' ? 17 : 24, band = wikkel === 'leer' || wikkel === 'tweekleur' || wikkel === 'ribbel';
    for (var i = 0; i <= Y; i++) for (var j = 0; j <= T; j++) {
      var y = -len / 2 + len * i / Y, th = j / T * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
      var e = 3.2, r = 1 / Math.pow(Math.pow(Math.abs(c) / (w / 2), e) + Math.pow(Math.abs(s) / (d / 2), e), 1 / e);
      var f = y / pitch + j / T; f -= Math.floor(f);
      if (FIJN && wikkel === 'ribbel') r += Math.min(1, Math.max(0, (len / 2 - Math.abs(y) - 12) / 10)) * (1.9 * Math.exp(-Math.pow((f - 0.5) / 0.13, 2)) - 0.5);
      else if (FIJN) r += Math.min(1, Math.max(0, (len / 2 - Math.abs(y) - 12) / 14)) * (0.7 * f - 1.3 * Math.exp(-Math.pow(Math.min(f, 1 - f) / 0.05, 2)));   /* overlap en naad */
      pos.push(c * r * MM, y * MM, s * r * MM); if (band) uv.push(j / T, y / pitch + j / T); else uv.push(j / T * 6, y / 16);
    }
    for (i = 0; i < Y; i++) for (j = 0; j < T; j++) { var a = i * (T + 1) + j, b = a + 1, k = a + T + 1, l = k + 1; idx.push(a, k, b, b, k, l); }
    var geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    var m = mat(kleur, 0.92), bt = band ? null : textuur(doek(64, 64, function (c) { c.fillStyle = '#999'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#333'; [[16, 16], [48, 16], [32, 48], [0, 48], [64, 48]].forEach(function (p) { c.beginPath(); c.arc(p[0], p[1], 5, 0, 7); c.fill(); }); }));
    if (bt) { bt.wrapS = bt.wrapT = THREE.RepeatWrapping; m.bumpMap = bt; m.bumpScale = 0.0006; }
    if (band) {                              /* de tekening loopt mee met de wikkeling: v = 0 is de naad */
      var bk = textuur(doek(512, 256, function (c, W, H) {
        c.fillStyle = kleur; c.fillRect(0, 0, W, H); var i;
        if (wikkel === 'tweekleur') { c.fillStyle = lijkt(kleur, tweede) ? inkt(kleur) : tweede; c.fillRect(0, H * 0.58, W, H * 0.42); }
        if (wikkel === 'ribbel') { var v = c.createLinearGradient(0, 0, 0, H); v.addColorStop(0, 'rgba(0,0,0,.42)'); v.addColorStop(0.32, 'rgba(0,0,0,.2)'); v.addColorStop(0.5, 'rgba(255,255,255,.12)'); v.addColorStop(0.68, 'rgba(0,0,0,.2)'); v.addColorStop(1, 'rgba(0,0,0,.42)'); c.fillStyle = v; c.fillRect(0, 0, W, H); }
        if (wikkel === 'leer') {
          for (i = 0; i < 2600; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)'; c.beginPath(); c.ellipse(Math.random() * W, Math.random() * H, 2 + Math.random() * 5, 1 + Math.random() * 2, Math.random() * 3, 0, 7); c.fill(); }
          c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, 0, W, 5); c.fillRect(0, H - 5, W, 5);
          c.strokeStyle = licht(kleur) ? 'rgba(40,28,18,.7)' : 'rgba(255,246,228,.72)'; c.lineWidth = 7; c.lineCap = 'round'; for (i = 0; i < 20; i++) { c.beginPath(); c.moveTo((i + 0.25) * W / 20, H * 0.13); c.lineTo((i + 0.75) * W / 20, H * 0.13); c.stroke(); }
        }
        if (wikkel === 'tweekleur') { c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(0, 0, W, 4); c.fillRect(0, H * 0.58 - 3, W, 5); }
      }), true); bk.wrapS = bk.wrapT = THREE.RepeatWrapping; m.map = bk; m.color.set('#fff'); if (wikkel === 'leer') m.roughness = 0.62;
    }
    g.add(new THREE.Mesh(geo, m));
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
  PADEL.dubbel = [[73, 324, 130, 272, 130, 201], [130, 135, 88, 89, 52, 52], [34.5, 33, 20, 14, 17, -14]];
  PADEL.aero = [[84, 332, 130, 288, 128, 224], [126, 160, 72, 112, 47, 62], [32, 38, 20, 16, 17, -14]];
  function padel(g, vorm, k, det) {
    var len = 122, y0 = len / 2, lakF = lak(k.frame);
    greep(g, len, 34, 29, k.grip, k.wrap, k.frame, 7, 11, 9, false);
    var buiten = herverdeel(spiegel(bezier([0, vorm === 'rond' ? 318 : vorm === 'dubbel' ? 324 : 330], PADEL[vorm], 24)), det ? 200 : 64).map(function (p) { return [p[0], p[1] + y0]; });
    var midden = schuif(buiten, -6), dik = 38, ruim = vorm === 'dubbel' || vorm === 'aero' ? 12 : 0, prof = rondRecht(12, dik, 4.6, 5);
    g.add(new THREE.Mesh(buis(midden, prof, false, function (y) { var t = Math.max(0, Math.min(1, (y - y0) / 55)); return 0.7 + 0.3 * t * t * (3 - 2 * t); }), lakF));
    /* dicht hart onderaan, waar de armen samenkomen */
    var lk = [], rk = []; midden.forEach(function (p) { if (p[1] < y0 + 40) (p[0] < 0 ? lk : rk).push(p); }); rk.reverse();
    hartstuk(g, lk, rk, 12, 26, 10, lakF);
    /* brug onder het blad */
    var yb = y0 + (vorm === 'dubbel' ? 104 : vorm === 'aero' ? 108 : 92), links = null, rechts = null;
    midden.forEach(function (p) { if (p[1] >= yb) { if (!links) links = p; rechts = p; } });
    var brug = herverdeel(bezier(links, [[links[0] * 0.6, yb - 24, rechts[0] * 0.6, yb - 24, rechts[0], rechts[1]]], 30), 40);
    g.add(new THREE.Mesh(buis(brug, rondRecht(11, dik - 2, 4.5, 5)), lakF));
    if (vorm === 'dubbel') {                 /* tweede brug eronder, met een stijl in het midden */
      var y2 = yb - 27, l2 = null, r2 = null; midden.forEach(function (p) { if (p[1] >= y2) { if (!l2) l2 = p; r2 = p; } });
      g.add(new THREE.Mesh(buis(herverdeel(bezier(l2, [[l2[0] * 0.6, y2 - 17, r2[0] * 0.6, y2 - 17, r2[0], r2[1]]], 30), 40), rondRecht(8, dik - 10, 3.4, 5)), lakF));
      g.add(new THREE.Mesh(buis([[0, y2 - 11], [0, y2], [0, yb - 17]], rondRecht(8, dik - 12, 3.2, 5)), lakF));
    }
    if (vorm === 'aero') {                   /* spoilerlijn in de kleur van het blad rond het frame */
      var sp = midden.slice(Math.round(midden.length * 0.1), Math.round(midden.length * 0.335)), sq = midden.slice(Math.round(midden.length * 0.665), Math.round(midden.length * 0.9)), lijn = lak(lijkt(k.frame, k.face) ? opKleur(k) : k.face);
      [sp, sq].forEach(function (s) { [11.5, -11.5].forEach(function (z) { var m = new THREE.Mesh(buis(schuif(s, 4.2), rondRecht(4.4, 6.5, 1.9, 4)), lijn); m.position.z = z * MM; g.add(m); }); });
    }
    /* blad met echte gaatjes, plaats vrij voor het woordmerk */
    var vlak = midden.filter(function (p) { return p[1] >= yb; }).concat(brug.slice(1, -1).reverse()), gaten = [], my = y0 + 236 + (vorm === 'aero' ? 14 : vorm === 'dubbel' ? 10 : 0), nb = midden.length, baan = herverdeel(midden.slice(Math.round(nb * 0.2), Math.round(nb * 0.72)), 80);
    for (var r = 0, y = y0 + 122 + ruim; y < y0 + 325; y += 22, r++) for (var x = -125 + (r % 2 ? 12.5 : 0); x < 130; x += 25) {
      var rr = Math.hypot(x, y - my), letters = y < my - 40 && rr > 108;
      if (binnen(vlak, x, y) && afstand(vlak, x, y) > 23 && !letters) gaten.push([x, y]);
    }
    g.add(plaat(vlak, dik - 5, gaten, function (c, bb) {
      c.fillStyle = k.face; c.fillRect(-200, -200, 400, 900);
      weefsel(c, bb, k.face); var kl = opKleur(k);
      if (k.print === 'strepen') { staart(c, baan, 13, 1, 9, kl, 0.85); staart(c, baan, 28, 0.4, 2, kl, 0.5); } else patroon(c, bb, k, k.print);
      merk(c, bb, k, 0, my, 134, -Math.PI / 2, 12.5);
    }, 0.42, tint(k.face, licht(k.face) ? -0.35 : 0.4), metaal(k.face)));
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
  /* halve breedte en hoogte van het blad, breedte en diepte van het frame, hoe ver de armen uit elkaar staan */
  var TENNIS = { standaard: [130, 171], oversize: [141, 184], compact: [121, 160], aero: [131, 172, 13.5, 27, 0.74], klassiek: [116, 151, 10, 19, 0.44] };
  function tennis(g, vorm, k, det) {
    var len = 190, y0 = len / 2, a = TENNIS[vorm][0] - 5.5, b = TENNIS[vorm][1] - 5.5, tot = 685, cy = tot - len / 2 - b - 5.5, lakF = lak(k.frame), lakA = lak(k.face);
    greep(g, len, 33, 29, k.grip, k.wrap, k.frame, 9, 5, 5, true);
    var FB = TENNIS[vorm][2] || 11, FD = TENNIS[vorm][3] || 23, HOEK = TENNIS[vorm][4] || 0.6;
    var N = det ? 180 : 80, ov = [];
    function punt(t) { var s = Math.sin(t); return [a * Math.cos(t) * (1 + 0.035 * s), cy + b * s]; }   /* iets breder bovenaan */
    for (var i = 0; i < 400; i++) ov.push(punt(-Math.PI / 2 - i / 400 * Math.PI * 2));   /* met de klok mee vanaf onder */
    ov = herverdeel(ov, N, true);
    var prof = rondRecht(FB, FD, vorm === 'klassiek' ? 3.2 : FB * 0.436, 6);
    function stuk(f0, f1) { var o = []; for (var i = Math.round(f0 * N); i <= Math.round(f1 * N); i++) o.push(ov[i % N]); return o; }
    /* waar komt de tweede kleur? delen van de omtrek, vanaf onder met de klok mee. Kleurvlakken liggen gelijk met het frame */
    var P0 = k.print, armL = lakF, armR = lakF, VL = { effen: [], helft: [[0.5, 1]], kroon: [[0.27, 0.73]], lijnen: [[0.15, 0.17], [0.19, 0.22], [0.24, 0.28], [0.72, 0.76], [0.78, 0.81], [0.83, 0.85]] }[P0] || [[0.17, 0.33], [0.67, 0.83]];
    if (lijkt(k.frame, k.face) && P0 !== 'strepen') lakA = lak(opKleur(k));
    var inktA = lijkt(k.frame, k.face) && P0 !== 'strepen' ? inkt(opKleur(k)) : inkt(k.face), inktF = inkt(k.frame);
    if (P0 === 'helft') armR = lakA; if (P0 === 'kroon') armL = armR = lakA;
    var lakV = null, onder = lin(k.frame), boven = lin(lijkt(k.frame, k.face) ? opKleur(k) : k.face);
    if (P0 === 'verloop') { VL = []; lakV = lak(k.frame).clone(); lakV.color.set('#fff'); lakV.vertexColors = true; }
    function kleurV(geo) { if (!lakV) return geo; var p = geo.attributes.position, c = [], q = new THREE.Color(); for (var i = 0; i < p.count; i++) { var t = Math.max(0, Math.min(1, (p.getY(i) / MM - (cy - b * 0.75)) / (b * 1.45))); q.copy(onder).lerp(boven, t * t * (3 - 2 * t)); c.push(q.r, q.g, q.b); } geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return geo; }
    var f0 = 0, delen = []; VL.forEach(function (s) { if (s[0] > f0) delen.push([f0, s[0], lakF]); delen.push([s[0], s[1], lakA]); f0 = s[1]; }); if (f0 < 1) delen.push([f0, 1, lakF]);
    if (delen.length === 1) delen = [[0, 0.5, delen[0][2]], [0.5, 1, delen[0][2]]];
    delen.forEach(function (s) { g.add(new THREE.Mesh(kleurV(buis(stuk(s[0], s[1]), prof)), lakV || s[2])); });
    if (P0 !== 'lijnen') [[0.185, 0.315], [0.685, 0.815]].forEach(function (s) { randTekst(g, stuk(s[0], s[1]), 'buiten', FB / 2 + 0.15, 10, P0 === 'strepen' ? inktA : P0 === 'helft' && s[0] > 0.5 ? inktA : inktF); });
    else [[0.3, 0.43], [0.57, 0.7]].forEach(function (s) { randTekst(g, stuk(s[0], s[1]), 'buiten', FB / 2 + 0.15, 10, inktF); });
    g.add(new THREE.Mesh(buis(schuif(stuk(0.38, 0.62), 2.6), rondRecht(8, 13, 3.4, 4)), mat('#15171b', 0.6)));       /* stootrand */
    /* hals: twee armen naar de schacht */
    var armen = {};
    [1, -1].forEach(function (s) {
      var t0 = -Math.PI / 2 + s * HOEK, p = punt(t0), q = punt(t0 + s * 0.02), dx = (p[0] - q[0]), dy = (p[1] - q[1]), l = Math.hypot(dx, dy); dx /= l; dy /= l;
      var arm = [0.25, 0.2, 0.15, 0.1, 0.05].map(function (e) { return punt(t0 + s * e); }).concat(bezier(p, [[p[0] + dx * 30, p[1] + dy * 30, s * (vorm === 'aero' ? 44 : vorm === 'klassiek' ? 31 : 34), cy - b - 22, s * (vorm === 'aero' ? 26 : 21), cy - b - 72], [s * 13, cy - b - 103, s * 8, y0 + 40, s * 7, y0 - 14]], 24));
      arm = herverdeel(arm, 60); armen[s] = arm.filter(function (p) { return p[1] < y0 + 42; }).reverse();
      g.add(new THREE.Mesh(kleurV(buis(arm, rondRecht(FB - 0.2, FD - 0.6, vorm === 'klassiek' ? 3.1 : FB * 0.43, 5))), lakV || (s < 0 ? armL : armR)));
    });
    hartstuk(g, armen[-1], armen[1], 9, FD - 2.4, 7, P0 === 'kroon' ? lakA : lakF);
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
  var PICKLE = { standaard: [198, 275, 126, 46], lang: [186, 283, 138, 50], breed: [212, 262, 122, 40], ovaal: [204, 284, 128, 96], open: [196, 286, 128, 48] };
  function pickle(g, vorm, k, det) {
    var d = PICKLE[vorm], w = d[0] / 2, h = d[1], len = d[2], r = d[3], y0 = len / 2, q = 0.45, lakF = lak(k.frame);
    greep(g, len, 34, 28, k.grip, k.wrap, k.frame, 7, 10, 6, true);
    if (vorm === 'ovaal') q = 0.4;
    var re = [[0, h], [w - r, h]].concat(bezier([w - r, h], [[w - r * q, h, w, h - r * q, w, h - r]], 16).slice(1), bezier([w, h - r], vorm === 'ovaal' ? [[w, h * 0.5, w - 1, h * 0.42, w - 9, h * 0.3], [w - 24, h * 0.12, 44, 26, 27, 9], [21, 4, 17, 0, 16, -12]] : vorm === 'open' ? [[w, h * 0.62, w, h * 0.45, w - 1.5, h * 0.36], [w - 5, h * 0.2, 45, 52, 33, 22], [27, 9, 18, 2, 16, -12]] : [[w, h * 0.62, w, h * 0.45, w - 1.5, h * 0.3], [w - 4, h * 0.14, 46, 24, 27, 9], [21, 4, 17, 0, 16, -12]], 18).slice(1));
    var buiten = herverdeel(spiegel(re), det ? 180 : 80).map(function (p) { return [p[0], p[1] + y0]; });
    var midden = schuif(buiten, -2.6);
    g.add(new THREE.Mesh(buis(midden, rondRecht(6, 18, 2.8, 5)), lakF));
    var gat = null;
    if (vorm === 'open') {                   /* open hals: een afgeronde driehoek tussen de armen, met een eigen rand */
      gat = herverdeel(bezier([0, y0 + 20], [[-9, y0 + 20, -14, y0 + 30, -26, y0 + 50], [-34, y0 + 63, -30, y0 + 71, -16, y0 + 72], [-6, y0 + 73, 6, y0 + 73, 16, y0 + 72], [30, y0 + 71, 34, y0 + 63, 26, y0 + 50], [14, y0 + 30, 9, y0 + 20, 0, y0 + 20]], 14), det ? 90 : 36, true);
      g.add(new THREE.Mesh(buis(gat, rondRecht(5, 17, 2.3, 4), true), lakF));
    }
    g.add(plaat(midden, 14.5, null, function (c, bb) {
      c.fillStyle = k.face; c.fillRect(-200, -200, 400, 900);
      weefsel(c, bb, k.face); var kl = opKleur(k), s = w / 99, X = -78 * s, Y = y0 + h * 0.5 + 150, R = 196, baan = [];
      for (var i = 0; i <= 60; i++) { var a = (-112 + i * 1.95) * Math.PI / 180; baan.push([X + Math.cos(a) * R, Y + Math.sin(a) * R]); }
      if (k.print === 'strepen') { staart(c, baan, -46, 1, 13, kl, 0.85, true); staart(c, baan, -66, 0.4, 3, kl, 0.5, true); } else patroon(c, bb, k, k.print);
      merk(c, bb, k, X, Y, R + 26, -70 * Math.PI / 180, 15);
      for (var i = 0; i < 9000; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.09)'; c.fillRect(bb.min.x + Math.random() * 230, bb.min.y + Math.random() * 320, 0.7, 0.7); }   /* ruw oppervlak */
    }, 0.72, '#24272d', metaal(k.face), gat));
  }

  return {
    vormen: { padel: [['standaard', 'Standaard'], ['rond', 'Rond'], ['traan', 'Traan'], ['diamant', 'Diamant'], ['dubbel', 'Dubbele brug'], ['aero', 'Aero']], tennis: [['standaard', 'Standaard'], ['oversize', 'Groot blad'], ['compact', 'Compact'], ['klassiek', 'Klassiek'], ['aero', 'Aero']], pickleball: [['standaard', 'Standaard'], ['lang', 'Lang'], ['breed', 'Breed'], ['ovaal', 'Ovaal'], ['open', 'Open hals']] },
    /* versie 251: van de keuzes van een speler (av.racket) naar vorm en kleuren. Gebruikt door spel.js en laadracket.js */
    kleur: function (n, sport, def) { return n === 'sport' ? SPORT[sport] : (KLEUR[n] || def); },
    ontwerp: function (av, sport) { var d = (av && av.racket && av.racket[sport]) || {}; return { shape: d.shape || 'standaard', frame: d.frame || 'sport', face: d.face || 'zwart', grip: d.grip || 'zwart', strings: d.strings || 'wit', print: d.print || 'strepen', wrap: d.wrap || 'standaard' }; },
    kleuren: function (d, sport) { var k = this.kleur; return { print: d.print, wrap: d.wrap, frame: k(d.frame, sport, SPORT[sport]), face: k(d.face, sport, '#1b1d22'), grip: k(d.grip, sport, '#1b1d22'), strings: k(d.strings, sport, '#f2f2f2') }; },
    vorm: function (sport, shape) { return this.vormen[sport].some(function (v) { return v[0] === shape; }) ? shape : 'standaard'; },
    /* kleuren: { frame, face, grip, strings (hex), print: patroon, wrap: wikkeling } */
    maak: function (sport, vorm, kleuren, detail) {
      kleuren = Object.assign({ print: 'strepen', wrap: 'standaard' }, kleuren); FIJN = detail !== false; var g = new THREE.Group(); (sport === 'padel' ? padel : sport === 'tennis' ? tennis : pickle)(g, vorm, kleuren, detail !== false);
      g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g;
    }
  };
})();
