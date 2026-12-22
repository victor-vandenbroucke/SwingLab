/* SwingLab: 21 trofeeën als echte 3D-modellen (versie 139).
   Maten in mm, y is omhoog, de voet staat op y = 0 en het naamplaatje kijkt naar +z.
   Elk onderdeel is een gesloten vorm: dezelfde modellen worden in de app getoond en als 3MF geprint.
   SwingTrofee.maak(id, { fijn: 1, print: false, naam: 'Speeltijd' }) geeft { delen: [{ stof, p, i, hoek }], hoogte } */
var SwingTrofee = (function () {
  'use strict';
  var FIJN = 1, PRINT = false, PI = Math.PI, B = 27;   /* B = bovenkant van de voet */
  function N(n, min) { return Math.max(min || 5, Math.round(n * FIJN)); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function glad(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function V(x, y, z) { return new THREE.Vector3(x, y, z); }

  /* ---------- bouwstenen: elk geeft { p: [x,y,z,...], i: [a,b,c,...] }, gesloten en met de buitenkant naar buiten ---------- */
  function inhoud(m) {
    var s = 0, p = m.p, q = m.i;
    for (var k = 0; k < q.length; k += 3) { var a = q[k] * 3, b = q[k + 1] * 3, c = q[k + 2] * 3; s += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); }
    return s / 6;
  }
  function keer(m) { if (inhoud(m) < 0) for (var k = 0; k < m.i.length; k += 3) { var t = m.i[k + 1]; m.i[k + 1] = m.i[k + 2]; m.i[k + 2] = t; } return m; }
  function samen() { var u = { p: [], i: [] }; Array.prototype.concat.apply([], arguments).forEach(function (m) { var b = u.p.length / 3; for (var k = 0; k < m.p.length; k++) u.p.push(m.p[k]); for (k = 0; k < m.i.length; k++) u.i.push(m.i[k] + b); }); return u; }
  /* verplaatsen: { x, y, z, rx, ry, rz, s } of een THREE.Matrix4 */
  function zet(m, o) {
    var M = o.isMatrix4 ? o : new THREE.Matrix4().compose(V(o.x || 0, o.y || 0, o.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, o.orde || 'XYZ')), Array.isArray(o.s) ? V(o.s[0], o.s[1], o.s[2]) : V(o.s || 1, o.s || 1, o.s || 1));
    var u = { p: new Array(m.p.length), i: m.i.slice() }, v = V();
    for (var k = 0; k < m.p.length; k += 3) { v.set(m.p[k], m.p[k + 1], m.p[k + 2]).applyMatrix4(M); u.p[k] = v.x; u.p[k + 1] = v.y; u.p[k + 2] = v.z; }
    return keer(u);
  }
  function kopie(m, n, f) { var l = []; for (var k = 0; k < n; k++) l.push(zet(m, f(k))); return samen(l); }

  /* vloeiende lijn door punten; elk punt krijgt vlag 0 (niet meer afronden) */
  function krul(pt, n) {
    var c = new THREE.CatmullRomCurve3(pt.map(function (q) { return V(q[0], q[1], 0); }), false, 'centripetal');
    return c.getPoints(N(n || 14, 4)).map(function (q) { return [Math.max(0, q.x), q.y, 0]; });
  }
  /* scherpe hoeken krijgen een klein rond randje: daar vangt metaal het licht */
  function rondaf(pr, r) {
    var u = [], n = N(4, 2);
    pr.forEach(function (q, k) {
      var a = pr[k - 1], b = pr[k + 1], R = q[2] == null ? r : q[2]; if (!a || !b || !R || q[0] < 1e-6) { u.push([q[0], q[1]]); return; }
      var ax = a[0] - q[0], ay = a[1] - q[1], bx = b[0] - q[0], by = b[1] - q[1], la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); if (la < 1e-6 || lb < 1e-6) return;
      if ((ax * bx + ay * by) / la / lb < -0.985) { u.push([q[0], q[1]]); return; }
      var d = Math.min(R, la * 0.46, lb * 0.46), p0 = [q[0] + ax / la * d, q[1] + ay / la * d], p1 = [q[0] + bx / lb * d, q[1] + by / lb * d];
      for (var j = 0; j <= n; j++) { var t = j / n, s = 1 - t; u.push([s * s * p0[0] + 2 * s * t * q[0] + t * t * p1[0], s * s * p0[1] + 2 * s * t * q[1] + t * t * p1[1]]); }
    });
    return u.filter(function (q, k) { return !k || Math.hypot(q[0] - u[k - 1][0], q[1] - u[k - 1][1]) > 1e-4; });
  }
  /* draaibank: profiel van de as (r = 0) langs buiten terug naar de as. mal(hoek, y, r) vervormt de cirkel */
  function draai(pr, o) {
    o = o || {}; var q = rondaf(pr, o.rand == null ? 0.8 : o.rand), n = o.n || N(o.seg || 64, 12), m = { p: [], i: [] }, rijen = [];
    if (o.veelvoud) n = Math.max(o.veelvoud, Math.round(n / o.veelvoud) * o.veelvoud);
    q.forEach(function (x) {
      if (x[0] < 1e-5) { m.p.push(0, x[1], 0); rijen.push([m.p.length / 3 - 1]); return; }
      var rij = []; for (var k = 0; k < n; k++) { var a = k / n * 2 * PI, r = x[0] * (o.mal ? o.mal(a, x[1], x[0]) : 1), w = a + (o.draai ? o.draai(x[1]) : 0); m.p.push(Math.sin(w) * r, x[1], Math.cos(w) * r); rij.push(m.p.length / 3 - 1); } rijen.push(rij);
    });
    for (var j = 1; j < rijen.length; j++) {
      var a = rijen[j - 1], b = rijen[j]; if (a.length === 1 && b.length === 1) continue;
      for (var k = 0; k < n; k++) { var l = (k + 1) % n; if (a.length === 1) m.i.push(a[0], b[l], b[k]); else if (b.length === 1) m.i.push(a[k], a[l], b[0]); else m.i.push(a[k], a[l], b[l], a[k], b[l], b[k]); }
    }
    return keer(m);
  }
  /* huid over ringen van punten; dicht = de laatste ring sluit aan op de eerste */
  function huid(ringen, dicht) {
    var m = { p: [], i: [] }, n = ringen[0].length, R = ringen.length;
    ringen.forEach(function (r) { r.forEach(function (q) { m.p.push(q[0], q[1], q[2]); }); });
    for (var j = 0; j < (dicht ? R : R - 1); j++) for (var k = 0; k < n; k++) { var a = j * n + k, b = j * n + (k + 1) % n, c = ((j + 1) % R) * n + k, d = ((j + 1) % R) * n + (k + 1) % n; m.i.push(a, b, d, a, d, c); }
    if (!dicht) [0, R - 1].forEach(function (j) { var s = [0, 0, 0]; ringen[j].forEach(function (q) { s[0] += q[0] / n; s[1] += q[1] / n; s[2] += q[2] / n; }); m.p.push(s[0], s[1], s[2]); var h = m.p.length / 3 - 1; for (var k = 0; k < n; k++) { var a = j * n + k, b = j * n + (k + 1) % n; if (j) m.i.push(a, b, h); else m.i.push(b, a, h); } });
    return keer(m);
  }
  /* buis langs een pad; dik(t) geeft r of [a, b]; o.vorm = hoeken van de doorsnede, o.draai(t) = draaiing */
  function buis(pad, dik, o) {
    o = o || {}; var S = N(o.stap || 40, 8), n = o.hoeken || N(o.seg || 14, 8), T = [], P = [], k, d = o.dicht;
    for (k = 0; k < (d ? S : S + 1); k++) { var t = k / S, e = 1e-3; P.push(pad(t)); T.push((d ? pad((t + e) % 1) : pad(Math.min(1, t + e))).clone().sub(d ? pad((t - e + 1) % 1) : pad(Math.max(0, t - e))).normalize()); }
    var h = Math.abs(T[0].y) < 0.8 ? V(0, 1, 0) : V(0, 0, 1), U = [h.sub(T[0].clone().multiplyScalar(h.dot(T[0]))).normalize()], q = new THREE.Quaternion();
    if (o.op) { h = o.op.clone(); U = [h.sub(T[0].clone().multiplyScalar(h.dot(T[0]))).normalize()]; }
    for (k = 1; k < T.length; k++) { q.setFromUnitVectors(T[k - 1], T[k]); var u = U[k - 1].clone().applyQuaternion(q); U.push(u.sub(T[k].clone().multiplyScalar(u.dot(T[k]))).normalize()); }
    var rest = 0; if (d) { q.setFromUnitVectors(T[T.length - 1], T[0]); var u2 = U[T.length - 1].clone().applyQuaternion(q); rest = Math.atan2(u2.clone().cross(U[0]).dot(T[0]), u2.dot(U[0])); }
    return huid(P.map(function (c, j) {
      var t = j / S, r = dik(t), a = r.length ? r[0] : r, b = r.length ? r[1] : r, z = T[j].clone().cross(U[j]), w = rest * t + (o.draai ? o.draai(t) : 0), ring = [];
      for (var k = 0; k < n; k++) { var g = k / n * 2 * PI + (o.hoeken ? PI / n : 0), x = Math.cos(g) * a, y = Math.sin(g) * b, X = x * Math.cos(w) - y * Math.sin(w), Y = x * Math.sin(w) + y * Math.cos(w); ring.push([c.x + U[j].x * X + z.x * Y, c.y + U[j].y * X + z.y * Y, c.z + U[j].z * X + z.z * Y]); }
      return ring;
    }), d);
  }
  function lijn(pt, dicht) { var c = new THREE.CatmullRomCurve3(pt.map(function (q) { return V(q[0], q[1], q[2] || 0); }), !!dicht, 'centripetal'); return function (t) { return c.getPoint(t); }; }
  function bol(x, y, z, r, vorm, sx, sy) {
    var a = N(sx || 40, 14), b = N(sy || 26, 9), m = { p: [], i: [] }, d = V(); function pt(u, v) { d.set(Math.sin(v) * Math.sin(u), Math.cos(v), Math.sin(v) * Math.cos(u)); var q = r * (vorm ? vorm(d) : 1); m.p.push(x + d.x * q, y + d.y * q, z + d.z * q); }
    pt(0, 0); for (var j = 1; j < b; j++) for (var k = 0; k < a; k++) pt(k / a * 2 * PI, j / b * PI); pt(0, PI); var L = m.p.length / 3 - 1;
    for (k = 0; k < a; k++) { var l = (k + 1) % a; m.i.push(0, 1 + k, 1 + l); for (j = 1; j < b - 1; j++) { var s = 1 + (j - 1) * a, t = s + a; m.i.push(s + k, t + k, t + l, s + k, t + l, s + l); } s = 1 + (b - 2) * a; m.i.push(s + k, L, s + l); }
    return keer(m);
  }
  /* plaat: een vlakke vorm (punten tegen de klok in) met dikte en een schuine rand */
  function plaat(pt, dik, rand, gaten) {
    var s = new THREE.Shape(pt.map(function (q) { return new THREE.Vector2(q[0], q[1]); })); (gaten || []).forEach(function (g) { s.holes.push(new THREE.Path(g.map(function (q) { return new THREE.Vector2(q[0], q[1]); }))); });
    rand = rand || 0; var g = new THREE.ExtrudeGeometry(s, { depth: dik - 2 * rand, bevelEnabled: rand > 0, bevelThickness: rand, bevelSize: rand, bevelOffset: -rand, bevelSegments: N(3, 2), steps: 1, curveSegments: 12 });
    return zet(las(g.attributes.position.array), { z: -dik / 2 + rand });
  }
  /* losse driehoeken aan elkaar lassen: punten op dezelfde plek worden één punt */
  function las(a) { var m = { p: [], i: [] }, h = {}, r = []; for (var k = 0; k < a.length; k += 3) { var s = Math.round(a[k] * 5e3) + ',' + Math.round(a[k + 1] * 5e3) + ',' + Math.round(a[k + 2] * 5e3); if (h[s] == null) { h[s] = m.p.length / 3; m.p.push(a[k], a[k + 1], a[k + 2]); } r.push(h[s]); } for (k = 0; k < r.length; k += 3) if (r[k] !== r[k + 1] && r[k + 1] !== r[k + 2] && r[k] !== r[k + 2]) m.i.push(r[k], r[k + 1], r[k + 2]); return keer(m); }
  function rechthoek(w, h, r, n) { var u = []; n = n || N(6, 3);[[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]].forEach(function (q) { for (var k = 0; k <= n; k++) { var a = (q[2] + k / n) * PI / 2; u.push([q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r]); } }); return u; }
  function cirkel(x, y, r, n) { var u = []; n = n || N(20, 10); for (var k = 0; k < n; k++) { var a = k / n * 2 * PI; u.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } return u; }
  /* veelvlak uit punten en vlakken */
  function vlakken(p, v) { var m = { p: [], i: [] }; p.forEach(function (q) { m.p.push(q[0], q[1], q[2]); }); v.forEach(function (f) { for (var k = 2; k < f.length; k++) m.i.push(f[0], f[k - 1], f[k]); }); return keer(m); }
  /* ster met scherpe ribben, zoals op een echte beker */
  function ster(R, r, d, punten) { var p = [[0, 0, d], [0, 0, -d]], v = []; punten = punten || 5; for (var k = 0; k < punten * 2; k++) { var a = PI / 2 + k * PI / punten, q = k % 2 ? r : R; p.push([Math.cos(a) * q, Math.sin(a) * q, 0]); } for (k = 0; k < punten * 2; k++) { var l = (k + 1) % (punten * 2); v.push([0, 2 + k, 2 + l], [1, 2 + l, 2 + k]); } return vlakken(p, v); }

  /* ---------- doorsneden van de voet ---------- */
  function rondVierkant(a) { var c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return Math.pow(Math.pow(c, 9) + Math.pow(s, 9), -1 / 9); }
  function hoekVierkant(a) { var c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return 1 / Math.max(c, s, (c + s) / 1.66); }

  /* ---------- letters voor het naamplaatje: het lettertype van de app overgetrokken en verhoogd ---------- */
  function letters(tekst, breed, hoog, dik) {
    var H = 120, cv = document.createElement('canvas'), c = cv.getContext('2d', { willReadFrequently: true }), f = '800 ' + H + 'px Archivo, "Arial Black", Arial, sans-serif'; c.font = f;
    var w = Math.ceil(c.measureText(tekst).width) + 20, h = H + 60; cv.width = w; cv.height = h; c.font = f; c.textBaseline = 'middle'; c.fillText(tekst, 10, h / 2);
    var d = c.getImageData(0, 0, w, h).data, W = function (x, y) { return x < 0 || y < 0 || x >= w || y >= h ? 0 : d[(y * w + x) * 4 + 3] / 255; }, st = {}, K = 0.5;
    /* randen zoeken (marching squares): elk lijnstukje loopt van punt naar punt */
    function pk(x, y, r) { var a, b; if (r) { a = W(x, y); b = W(x, y + 1); return [x, y + (K - a) / (b - a)]; } a = W(x, y); b = W(x + 1, y); return [x + (K - a) / (b - a), y]; }
    function sl(x, y, r) { return x + '_' + y + '_' + r; }
    for (var y = -1; y < h; y++) for (var x = -1; x < w; x++) {
      var n = (W(x, y) > K ? 8 : 0) | (W(x + 1, y) > K ? 4 : 0) | (W(x + 1, y + 1) > K ? 2 : 0) | (W(x, y + 1) > K ? 1 : 0); if (!n || n === 15) continue;
      var bo = [x, y, 0], re = [x + 1, y, 1], on = [x, y + 1, 0], li = [x, y, 1], L = { 1: [[li, on]], 2: [[on, re]], 3: [[li, re]], 4: [[re, bo]], 5: [[li, bo], [re, on]], 6: [[on, bo]], 7: [[li, bo]], 8: [[bo, li]], 9: [[bo, on]], 10: [[bo, re], [on, li]], 11: [[bo, re]], 12: [[re, li]], 13: [[re, on]], 14: [[on, li]] }[n];
      L.forEach(function (q) { st[sl.apply(0, q[0])] = { p: pk.apply(0, q[0]), n: sl.apply(0, q[1]) }; });
    }
    var lussen = [], sk; for (sk in st) { if (st[sk].af) continue; var lus = [], z = sk; while (st[z] && !st[z].af) { st[z].af = 1; lus.push(st[z].p); z = st[z].n; } if (lus.length > 8) lussen.push(lus); }
    function dun(l) { /* overbodige punten weg */ var u = [], m = l.length; function af(a, b, p) { var dx = b[0] - a[0], dy = b[1] - a[1], q = Math.hypot(dx, dy) || 1; return Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / q; } function r(i, j) { var g = 0, e = -1; for (var k = i + 1; k < j; k++) { var v = af(l[i], l[j % m], l[k]); if (v > g) { g = v; e = k; } } if (g > 0.55) { r(i, e); r(e, j); } else u.push(l[i]); } var ver = 0, vi = 0; l.forEach(function (p, k) { var q = Math.hypot(p[0] - l[0][0], p[1] - l[0][1]); if (q > ver) { ver = q; vi = k; } }); r(0, vi); r(vi, m); return u; }
    function opp(l) { var s = 0; l.forEach(function (p, k) { var q = l[(k + 1) % l.length]; s += p[0] * q[1] - q[0] * p[1]; }); return s / 2; }
    function binnen(p, l) { var i = false; for (var a = 0, b = l.length - 1; a < l.length; b = a++) if ((l[a][1] > p[1]) !== (l[b][1] > p[1]) && p[0] < (l[b][0] - l[a][0]) * (p[1] - l[a][1]) / (l[b][1] - l[a][1]) + l[a][0]) i = !i; return i; }
    lussen = lussen.map(dun).filter(function (l) { return l.length > 2; }); if (!lussen.length) return null;
    var teken = lussen.reduce(function (a, l) { var o = opp(l); return Math.abs(o) > Math.abs(a) ? o : a; }, 0), buiten = lussen.filter(function (l) { return opp(l) * teken > 0; }), gat = lussen.filter(function (l) { return opp(l) * teken < 0; });
    var minx = 1e9, maxx = 0; buiten.forEach(function (l) { l.forEach(function (p) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); }); });
    var s = Math.min(breed / (maxx - minx), hoog / (H * 0.72)); function pt(p) { return [(p[0] - (minx + maxx) / 2) * s, (h / 2 - p[1]) * s]; }
    return samen(buiten.map(function (l) { var m = plaat(l.map(pt).reverse(), dik, 0, gat.filter(function (q) { return binnen(q[0], l); }).map(function (q) { return q.map(pt); })); return m; }));
  }

  /* ---------- veelgebruikte onderdelen ---------- */
  function Doos() { this.d = []; }
  Doos.prototype.bij = function (stof, m, hoek) { this.d.push({ stof: stof, p: m.p, i: m.i, hoek: hoek || 38 }); return this; };
  /* de voet: 0 = zacht vierkant, 1 = afgeschuinde hoeken, 2 = blok met ronde trappen. Metalen band, naamplaatje */
  Doos.prototype.voet = function (soort, w) {
    var mal = soort === 1 ? hoekVierkant : rondVierkant, n = N(soort === 1 ? 88 : 104, 40); w = w || 33; var o = { mal: mal, n: Math.round(n / 8) * 8, rand: 0.9 };
    if (soort === 1) { o.n = 0; }
    var bank = soort === 1 ? achtkant : draai;
    this.bij('voet', bank([[0, 0], [w + 3, 0], [w + 3, 5.5], [w - 0.5, 8], [w - 2, 22.5], [0, 22.5]], o));
    this.bij('metaal', bank([[0, 21.6], [w - 0.4, 21.6], [w - 0.4, 24.6], [0, 24.6]], o)); this.bij('voet', bank([[0, 24], [w - 3, 24], [w - 3, B], [0, B]], o));
    var hel = Math.atan2(1.5, 14.5), zp = w - 1.25; this.bij('plaatje', zet(plaat(rechthoek(44, 11, 1.6), 2.4, 0.5), { y: 15.2, z: zp, rx: -hel }));
    [-1, 1].forEach(function (k) { this.bij('metaal', zet(draai([[0, 0], [0.9, 0], [0.9, 1.3], [0, 1.6]], { seg: 12, rand: 0.3 }), { x: k * 20, y: 15.2 - 0.05, z: zp + 0.8, rx: PI / 2 - hel })); }, this);
    if (this.naam) { var l = letters(this.naam, 35, 5.4, 1.6); if (l) this.bij('letters', zet(l, { y: 15.2, z: zp + 1.35, rx: -hel }), 30); }
    return this;
  };
  /* vierkant met afgeschuinde hoeken: acht vlakke kanten, dus rechte ribben */
  function achtkant(pr, o) {
    var q = rondaf(pr, o.rand), k = 0.66, H = [[k, 1], [1, k], [1, -k], [k, -1], [-k, -1], [-1, -k], [-1, k], [-k, 1]], m = { p: [], i: [] }, rij = [];
    q.forEach(function (x) { if (x[0] < 1e-5) { m.p.push(0, x[1], 0); rij.push([m.p.length / 3 - 1]); return; } rij.push(H.map(function (h) { m.p.push(h[0] * x[0], x[1], h[1] * x[0]); return m.p.length / 3 - 1; })); });
    for (var j = 1; j < rij.length; j++) for (var e = 0; e < 8; e++) { var a = rij[j - 1], b = rij[j], l = (e + 1) % 8; if (a.length === 1) m.i.push(a[0], b[l], b[e]); else if (b.length === 1) m.i.push(a[e], a[l], b[0]); else m.i.push(a[e], a[l], b[l], a[e], b[l], b[e]); }
    return keer(m);
  }
  /* tennis- of padelbal met een verhoogde naad */
  Doos.prototype.bal = function (x, y, z, r, o) {
    o = o || {}; this.bij('bal', bol(x, y, z, r, null, 44, 28), 60); var a = 0.75 * r, b = 0.25 * r, c = 2 * Math.sqrt(a * b), M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx == null ? 0.5 : o.rx, o.ry == null ? 0.6 : o.ry, o.rz == null ? 0.35 : o.rz));
    this.bij('naad', buis(function (t) { t *= 2 * PI; return V(a * Math.cos(t) + b * Math.cos(3 * t), a * Math.sin(t) - b * Math.sin(3 * t), c * Math.sin(2 * t)).applyMatrix4(M).multiplyScalar(0.998).add(V(x, y, z)); }, function () { return r * 0.052; }, { stap: 96, seg: 8, dicht: true }), 60); return this;
  };
  /* pickleball: een bol met gaatjes */
  Doos.prototype.gatenbal = function (x, y, z, r) {
    var h = [], n = 26, g = PI * (3 - Math.sqrt(5)); for (var k = 0; k < n; k++) { var c = 1 - 2 * (k + 0.5) / n, s = Math.sqrt(1 - c * c); h.push(V(Math.cos(g * k) * s, c, Math.sin(g * k) * s)); }
    this.bij('bal', bol(x, y, z, r, function (d) { var m = 1; for (var k = 0; k < n; k++) { var c = d.dot(h[k]); if (c > 0.93) { var a = Math.acos(Math.min(1, c)); m = Math.min(m, 1 - 0.1 * (1 - glad((a - 0.08) / 0.13))); } } return m; }, 120, 78), 70); return this;
  };

  /* ---------- de 21 trofeeën ---------- */
  var T = {
    /* Goede slagen: een slanke beker met de bal erin */
    goed: function (d) {
      d.voet(0);
      d.bij('metaal', draai([[0, B - 1], [21, B - 1], [21, B + 2.5], [17, B + 4.5]].concat(krul([[12, B + 7], [6.5, B + 14], [5, B + 23]]), [[5, B + 24], [10, B + 26.5], [10, B + 29.5], [5.5, B + 32]], krul([[6, B + 34], [13, B + 41], [23.5, B + 53], [30.5, B + 68], [33.5, B + 84]], 18), [[35.5, B + 85], [35.5, B + 88], [32, B + 88], [31, B + 82], [29, B + 74], [0, B + 74]]), { seg: 72 }), 32);
      d.bij('metaal', draai([[0, B + 60], [28.8, B + 60], [28.8, B + 63], [0, B + 63]], { seg: 72, rand: 0.9 })); d.bal(0, B + 91, 0, 26);
    },
    /* Zwaaien: een wervelende zuil, zoals de lucht achter je racket */
    zwaai: function (d) {
      d.voet(0); d.bij('metaal', draai([[0, B - 1], [27.5, B - 1], [27.5, B + 2.4], [25, B + 4.5], [0, B + 4.5]], { seg: 72 })); var H = 92, S = N(72, 24), n = Math.round(N(108, 36) / 3) * 3, r = [];
      for (var j = 0; j <= S; j++) { var t = j / S, R = 25 - 13.5 * glad(t / 0.62) + 2.6 * glad((t - 0.6) / 0.4), w = -4.1 * (t * 0.8 + 0.2 * t * t), ring = []; for (var k = 0; k < n; k++) { var a = k / n * 2 * PI, l = Math.pow((1 + Math.cos(3 * a)) / 2, 1.25), q = R * (0.42 + 0.58 * l); ring.push([Math.sin(a + w) * q, B - 1 + t * H, Math.cos(a + w) * q]); } r.push(ring); }
      d.bij('metaal', huid(r), 34); d.bij('metaal', draai([[0, B + 84], [9, B + 84], [15.5, B + 92.5], [15.5, B + 95], [12, B + 96.5], [0, B + 96.5]], { seg: 48 })); d.bal(0, B + 110, 0, 19);
    },
    /* Trefzeker: een schietschijf met de bal in de roos */
    tref: function (d) {
      d.voet(1); var y = B + 64, S = { y: y, rx: PI / 2 };
      d.bij('metaal', draai([[0, B - 1], [19, B - 1], [19, B + 2]].concat(krul([[14, B + 4.5], [8, B + 11], [6.2, B + 18]]), [[6.8, B + 26], [0, B + 26]]), { seg: 48 }));
      d.bij('metaal', zet(draai([[0, -5], [34, -5], [34, -7], [43, -7], [43, 7], [34, 7], [34, 5], [0, 5]], { seg: 84, rand: 1.4 }), S));
      d.bij('accent', zet(draai([[0, -6.4], [27.5, -6.4], [27.5, 6.4], [0, 6.4]], { seg: 72, rand: 0.9 }), S)); d.bij('metaal', zet(draai([[0, -8], [18, -8], [18, 8], [0, 8]], { seg: 60, rand: 1.2 }), S));
      d.bal(0, y, 0, 12.5, { ry: 0.2 });
    },
    /* Snelheid: een bal die met drie strepen omhoog schiet */
    snel: function (d) {
      d.voet(1); var y = B + 60, s = [[9, 55], [-24, -3], [-4.5, 1.5], [-11, -48], [-3, -48], [25, 9], [5.5, 5], [25, 55]].map(function (q) { return [q[0] * 0.98, q[1]]; });
      d.bij('metaal', zet(plaat(s.slice().reverse(), 15, 3.4), { y: y }), 24);
      d.bij('metaal', draai([[0, B - 1], [22, B - 1], [22, B + 2.5]].concat(krul([[17, B + 5], [12, B + 10], [10.5, B + 17]]), [[8.500, B + 20], [0, B + 20]]), { seg: 56 }));
      /* de bal schiet door de bliksem; twee banen erachter */
      d.bal(1, y + 3.5, 1.5, 15.5, { ry: 0.35, rz: -0.4 });
    },
    /* Toptraining: een gedraaide zuil met een ster op de top */
    beste: function (d) {
      d.voet(1); var S = N(48, 16), r = []; for (var j = 0; j <= S; j++) { var t = j / S, R = 19 - 10.5 * t, w = t * 1.45, ring = []; for (var k = 0; k < 8; k++) { var a = PI / 8 + k * PI / 4 + (k % 2 ? 0.19 : -0.19); ring.push([Math.sin(a + w) * R, B - 1 + t * 70, Math.cos(a + w) * R]); } r.push(ring); }
      d.bij('metaal', huid(r), 24); d.bij('metaal', draai([[0, B - 1], [24, B - 1], [24, B + 2.6], [0, B + 2.6]], { seg: 56 }));
      d.bij('metaal', draai([[0, B + 65], [8, B + 65], [12, B + 69.5], [12, B + 72], [6.5, B + 75], [4.6, B + 80], [4, B + 92], [0, B + 92]], { seg: 40 })); d.bij('metaal', zet(ster(28.5, 12.6, 9.5), { y: B + 100 }), 12);
    },
    /* Topdag: zuilen die als een trap rond het hoogste punt klimmen */
    topdag: function (d) {
      d.voet(0); function zuil(x, z, r, h) { d.bij('metaal', zet(draai([[0, B - 1], [r, B - 1], [r, B + h - 2.4], [r - 2.4, B + h], [0, B + h]], { seg: 6, n: 6, rand: 0.55 }), { x: x, z: z }), 20); }
      [16, 28, 40, 52, 64, 76].forEach(function (h, k) { var a = -2.35 + k * PI / 3; zuil(Math.sin(a) * 17.4, Math.cos(a) * 17.4, 9.6, h); }); zuil(0, 0, 10.2, 88);
      d.bij('metaal', draai([[0, B + 86], [7, B + 86], [11, B + 91], [11, B + 93.5], [0, B + 93.5]], { seg: 40 })); d.bal(0, B + 105, 0, 15);
    },
    /* Dagen op rij: een vlam die blijft branden */
    reeks: function (d) {
      d.voet(0);
      /* een vlam als silhouet, bol opgeblazen naar voor en achter, met een kleinere vlam erin */
      function vlam(pt, D, sch, dy) {
        var c = new THREE.CatmullRomCurve3(pt.map(function (q) { return V(q[0], q[1], 0); }), true, 'centripetal').getPoints(N(110, 44)).slice(0, -1), r = [], n = N(16, 8), cx = 0, cy = 30;
        for (var j = 0; j <= n; j++) { var a = -PI / 2 + (0.06 + 0.88 * j / n) * PI, z = Math.sin(a) * D, f = Math.pow(Math.cos(a), 0.62); r.push(c.map(function (q) { return [(cx + (q.x - cx) * f) * sch, B - 3 + dy + (cy + (q.y - cy) * f) * sch, z]; })); } return huid(r);
      }
      var buiten = [[0, 0], [17, 3], [28, 16], [30, 34], [25, 50], [19, 60], [19.5, 71], [12, 63], [8, 72], [7, 86], [10, 103], [-3, 93], [-12, 79], [-15, 65], [-15.5, 54], [-21, 62], [-22.5, 72], [-29, 55], [-31, 36], [-28, 16], [-17, 3]];
      d.bij('metaal', vlam(buiten, 13.5, 1.05, 0), 50);
      d.bij('vlam', vlam([[0, 6], [11, 9], [17, 19], [17.500, 31], [12, 43], [8, 52], [8.5, 62], [0, 54], [-6, 44], [-9, 39], [-13, 43], [-17, 31], [-16.500, 19], [-10, 9]], 17.2, 1.05, 0), 50);
      d.bij('metaal', draai([[0, B - 1], [26, B - 1], [26, B + 2.4], [22, B + 5], [0, B + 5]], { seg: 60 }));
    },
    /* Dagen getraind: een lauwerkrans rond de bal */
    dagen: function (d) {
      d.voet(1); var y = B + 62, R = 36, blad = [];
      function leaf(L, W, D) { var S = N(12, 7), n = N(12, 8), r = []; for (var j = 0; j <= S; j++) { var t = j / S, w = W * Math.pow(Math.sin(PI * Math.pow(0.05 + 0.93 * t, 0.8)), 0.8) + 0.15, h = D * (1 - 0.6 * t), ring = []; for (var k = 0; k < n; k++) { var a = k / n * 2 * PI, x = Math.cos(a) * w, z = Math.sin(a) * h * (1 - 0.35 * Math.pow(Math.abs(Math.cos(a)), 2)); ring.push([x, t * L, z + Math.sin(t * PI) * 1.5]); } r.push(ring); } return huid(r); }
      var vorm = leaf(19, 5, 2.3);
      [-1, 1].forEach(function (s) {
        d.bij('metaal', buis(function (t) { var a = -PI / 2 + s * (0.02 + t * 2.62); return V(Math.cos(a) * R, y + Math.sin(a) * R, 0); }, function (t) { return 2.9 - 1.3 * t; }, { stap: 48, seg: 10 }));
        for (var k = 0; k < 9; k++) { var t = 0.1 + k * 0.105, a = -PI / 2 + s * (0.02 + t * 2.62), X = Math.cos(a) * R, Y = y + Math.sin(a) * R, ta = a + s * PI / 2 - PI / 2, m = 1 - k * 0.035; [-1, 1].forEach(function (u) { blad.push(zet(vorm, { x: X, y: Y, z: u * 0.8, rz: ta + u * 0.56, ry: 0, s: m })); }); }
        blad.push(zet(vorm, { x: Math.cos(-PI / 2 + s * 2.62) * R, y: y + Math.sin(-PI / 2 + s * 2.62) * R, rz: -PI / 2 + s * 2.62 + s * PI / 2 - PI / 2, s: 0.75 }));
      });
      d.bij('metaal', samen(blad), 50);
      d.bij('metaal', draai([[0, B - 1], [20, B - 1], [20, B + 2]].concat(krul([[14, B + 5], [8, B + 12], [6, B + 20]]), [[8, B + 24], [8, B + 29], [4.6, B + 32], [4.2, B + 40], [10, B + 46.5], [10, B + 49], [0, B + 49]]), { seg: 48 })); d.bal(0, y, 0, 18);
    },
    /* Dagdoel gehaald: de klassieke beker met twee oren */
    doel: function (d) {
      d.voet(1);
      d.bij('metaal', draai([[0, B - 1], [23, B - 1], [23, B + 2.5], [19, B + 4.5]].concat(krul([[13, B + 7.5], [7, B + 14], [5.4, B + 22]]), [[5.4, B + 23], [10.5, B + 25.5], [10.5, B + 28.5], [6, B + 31]], krul([[7, B + 33], [16, B + 39], [26, B + 49], [31.5, B + 62], [32.5, B + 78], [33.5, B + 92]], 22), [[37, B + 94], [37, B + 97.5], [33, B + 97.5], [31.5, B + 90], [30, B + 84], [0, B + 84]]), { seg: 96, veelvoud: 16, mal: function (a, y, r) { var f = glad((y - B - 33) / 3) * (1 - glad((y - B - 53) / 5)); return 1 + f * 0.055 * (Math.abs(Math.cos(a * 8)) * 1.6 - 0.8); } }), 34);
      d.bij('metaal', draai([[0, B + 58], [32.6, B + 58], [32.6, B + 60.5], [0, B + 60.5]], { seg: 84, rand: 1 }));
      [-1, 1].forEach(function (s) { d.bij('metaal', buis(lijn([[30 * s, B + 86], [41 * s, B + 91], [50.5 * s, B + 84], [50 * s, B + 70], [42 * s, B + 60], [33 * s, B + 52.5], [18 * s, B + 48]]), function (t) { return [3.4 - 0.7 * Math.sin(t * PI), 4.4 - 1.1 * Math.sin(t * PI)]; }, { stap: 46, seg: 16 }), 60); d.bij('metaal', bol(50.6 * s, B + 86, 0, 4.4, null, 20, 14)); });
      d.bij('plaatje', zet(ster(11.5, 4.9, 4.6), { y: B + 76, z: 32.2, rx: -0.05 }), 12);
    },
    padel: function (d) {
      d.voet(0); var y = B + 4, spiegel = function (h) { return h.concat(h.slice(1, -1).reverse().map(function (q) { return [-q[0], q[1]]; })); };
      function lus(p, n, open) { return new THREE.CatmullRomCurve3(p.map(function (q) { return V(q[0], q[1], 0); }), !open, 'centripetal').getPoints(N(n, 36)).slice(0, open ? undefined : -1).map(function (q) { return [q.x, q.y]; }); }
      var h = [[7.2, 36], [9.5, 43], [19, 52], [28.5, 65], [32, 81], [29.5, 97], [19.5, 109.5], [0, 114]], c = lus(h.concat(h.slice(0, 7).reverse().map(function (q) { return [-q[0], q[1]]; })), 84, true), gat = [];
      [[0, 0], [-1, 0], [1, 0], [0, 1], [0, -1], [-1, 1], [1, 1], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, 2], [0, -2]].forEach(function (g) { gat.push(cirkel(g[0] * 9, 86.5 + g[1] * 9, 2.4, N(18, 10)).reverse()); });
      var hart = [[0, 43.5], [6.2, 50], [0, 54], [-6.2, 50]].reverse();
      d.bij('metaal', zet(plaat(c, 11, 1.8, gat.concat([hart])), { y: y }), 34);
      d.bij('accent', zet(plaat(lus(spiegel([[0, 60], [13, 61.5], [22.5, 69], [26.5, 82], [24.500, 95.500], [16, 105.500], [0, 109]]), 84), 12.2, 0.6, gat), { y: y }), 34);
      d.bij('greep', draai([[0, B - 1], [6.9, B - 1], [6.9, B + 38], [0, B + 38]], { seg: 28, rand: 0.6 }), 40);
      d.bij('greep', samen(greep(B, 38, 7.1))); d.bij('metaal', draai([[0, B - 1], [15, B - 1], [15, B + 2.5], [10.5, B + 6], [0, B + 6]], { seg: 48 })); d.bij('metaal', draai([[0, B + 37], [8.8, B + 37], [8.8, B + 41.5], [0, B + 41.5]], { seg: 36 }));
      d.bal(20.5, B + 9.6, 17, 10.6, { ry: 1.1 });
    },
    tennis: function (d) {
      d.voet(0); var cy = B + 86, a = 26.5, b = 33.5, sn = [], k;
      d.bij('metaal', buis(function (t) { t *= 2 * PI; return V(Math.sin(t) * a, cy - Math.cos(t) * b, 0); }, function () { return [2.9, 4.6]; }, { stap: 84, seg: 14, dicht: true, op: V(0, 1, 0) }), 60);
      [-1, 1].forEach(function (s) { d.bij('metaal', buis(lijn([[2.6 * s, B + 34, 0], [4.5 * s, B + 42, 0], [11 * s, B + 53, 0], [19.8 * s, B + 65, 0]]), function (t) { return [3.1, 4.5]; }, { stap: 24, seg: 14, op: V(1, 0, 0) }), 60); });
      for (k = -4; k <= 4; k++) { var x = k * 5.5, h = b * Math.sqrt(1 - x * x / a / a); sn.push(zet(draai([[0, -h], [0.95, -h], [0.95, h], [0, h]], { n: N(8, 6), rand: 0 }), { x: x, y: cy, z: 0.45 })); }
      for (k = -5; k <= 5; k++) { var q = k * 5.5, w = a * Math.sqrt(1 - q * q / b / b); sn.push(zet(draai([[0, -w], [0.95, -w], [0.95, w], [0, w]], { n: N(8, 6), rand: 0 }), { y: cy + q, z: -0.45, rz: PI / 2 })); }
      d.bij('snaar', samen(sn), 60); d.bij('greep', draai([[0, B - 1], [6.6, B - 1], [6.3, B + 37], [0, B + 37]], { n: 8, rand: 0.6 }), 20); d.bij('greep', samen(greep(B, 34, 6.7)));
      d.bij('metaal', draai([[0, B - 1], [15, B - 1], [15, B + 2.5], [10, B + 6], [0, B + 6]], { seg: 48 })); d.bij('metaal', draai([[0, B + 34], [8.4, B + 34], [8.4, B + 38.5], [0, B + 38.5]], { seg: 36 })); d.bal(20.5, B + 9.6, 17, 10.6, { ry: 2.2 });
    },
    pickle: function (d) {
      d.voet(0); var v = rechthoek(56, 68, 17, N(10, 5)).map(function (q) { return [q[0], q[1] + 78]; }), kop = v; var P = [];
      /* onderaan loopt het blad schuin naar de greep */
      P = [[7, 32], [8.5, 38], [15, 44], [23, 50], [27.5, 58], [28, 68]].concat([]); var bov = kop.filter(function (q) { return q[1] > 70 && q[0] >= 0; }).sort(function (a, b) { return Math.atan2(a[1] - 78, a[0]) - Math.atan2(b[1] - 78, b[0]); }); var re = P.concat(bov), om = re.concat(re.slice().reverse().map(function (q) { return [-q[0], q[1]]; }));
      om = om.filter(function (q, k) { var l = om[(k + 1) % om.length]; return Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.05; });
      d.bij('metaal', zet(plaat(om, 10, 1.7), { y: B }), 34); d.bij("accent", zet(plaat(rechthoek(46, 52, 13, N(8, 4)), 11.2, 0.6), { y: B + 81.5 }), 34);
      d.bij('metaal', zet(plaat([[-1.4, -20], [1.4, -20], [1.4, 20], [-1.4, 20]], 12, 0.5), { y: B + 82, rz: -0.42, x: -4 })); d.bij('metaal', zet(plaat([[-1.4, -20], [1.4, -20], [1.4, 20], [-1.4, 20]], 12, 0.5), { y: B + 82, rz: -0.42, x: 4 }));
      d.bij('greep', draai([[0, B - 1], [6.9, B - 1], [6.9, B + 36], [0, B + 36]], { n: 8, rand: 0.6 }), 20); d.bij('greep', samen(greep(B, 33, 7)));
      d.bij('metaal', draai([[0, B - 1], [15, B - 1], [15, B + 2.5], [10, B + 6], [0, B + 6]], { seg: 48 })); d.bij('metaal', draai([[0, B + 33], [8.8, B + 33], [8.8, B + 37], [0, B + 37]], { seg: 36 })); d.gatenbal(20, B + 11, 16.5, 12);
    },
    /* Vroege vogel: de opkomende zon */
    vroeg: function (d) {
      d.voet(1); var y = B + 66, st = [];
      for (var k = 0; k < 20; k++) { var L = k % 2 ? 37 : 46, w = k % 2 ? 3.4 : 4.4, D = k % 2 ? 3.4 : 4.4, e = 0.24, q = [[-w, 19, 0], [0, 19, D], [w, 19, 0], [0, 19, -D], [-w * e, L, 0], [0, L, D * e], [w * e, L, 0], [0, L, -D * e]]; st.push(zet(vlakken(q, [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]]), { y: y, rz: k * PI / 10 })); }
      d.bij('metaal', samen(st), 14); d.bij('metaal', zet(draai([[0, -6], [24, -6], [26, -3], [26, 3], [24, 6], [0, 6]], { seg: 72, rand: 1.2 }), { y: y, rx: PI / 2 })); d.bij('metaal', zet(draai([[0, -8], [21, -8], [21, 8], [0, 8]], { seg: 64, rand: 1.4 }), { y: y, rx: PI / 2 }));
      d.bal(0, y, 0, 17); d.bij('metaal', draai([[0, B - 1], [22, B - 1], [22, B + 2.5]].concat(krul([[17, B + 5], [9.5, B + 13], [6.6, B + 24]]), [[8, B + 30], [6.5, B + 41], [0, B + 41]]), { seg: 48 }));
    },
    /* Nachtuil: de maan met een ster */
    laat: function (d) {
      d.voet(1); var y = B + 63, R = 31;
      d.bij('metaal', buis(function (t) { var a = 1.02 + t * 4.5; return V(Math.cos(a) * R - 1, y + Math.sin(a) * R, 0); }, function (t) { var q = Math.pow(Math.sin(PI * clamp(t, 0.004, 0.996)), 0.85); return [1 + 14.2 * q, 1 + 9 * q]; }, { stap: 84, seg: 26, op: V(1, 0, 0) }), 60);
      /* de ster steekt met drie punten in de maan: zo zit hij vast */
      d.bij('plaatje', zet(ster(23, 9.8, 8), { x: 2.5, y: y - 1, rz: 0.1 }), 12);
      d.bij('metaal', draai([[0, B - 1], [22, B - 1], [22, B + 2.5]].concat(krul([[17, B + 5], [9, B + 12], [7, B + 18]]), [[9, B + 23], [8, B + 29], [0, B + 29]]), { seg: 48 }));
    },
    /* Weekend: zaterdag en zondag, twee ringen in elkaar */
    weekend: function (d) {
      d.voet(0); var y = B + 53;
      [[34, 0.62], [34, 0.62 - PI / 2]].forEach(function (q) { d.bij('metaal', zet(buis(function (t) { t *= 2 * PI; return V(Math.sin(t) * q[0], -Math.cos(t) * q[0], 0); }, function () { return 5.6; }, { stap: 108, hoeken: 4, dicht: true, op: V(0, 1, 0), draai: function () { return PI / 4; } }), { y: y, ry: q[1] }), 26); });
      d.bij('metaal', zet(bol(0, 0, 0, 7, null, 28, 18), { y: y + 34 })); 
      d.bij('metaal', draai([[0, B - 1], [22, B - 1], [22, B + 2.5]].concat(krul([[17, B + 5], [10.5, B + 11], [8.5, B + 17]]), [[10.5, B + 22], [7, B + 26]], krul([[4, B + 30], [3.4, B + 33], [6, B + 37.500]], 8), [[9.500, B + 40], [9.500, B + 42], [0, B + 42]]), { seg: 48 })); d.bal(0, y, 0, 17);
    },
    /* Groot scherm: een scherm waar de bal uit komt */
    laptop: function (d) {
      d.voet(0); var r = [], n = N(6, 3), y = B + 66; [[0, 38, 26], [3, 38, 26], [5.5, 33, 22], [9.5, 20, 14], [15, 14, 10.5], [24, 13, 10], [32, 17, 10], [38, 28, 10.5], [44, 40, 10.5]].forEach(function (q) { r.push(rechthoek(q[1], q[2], 3.6, n).map(function (p) { return [p[0], B - 1 + q[0], p[1]]; })); });
      d.bij('metaal', huid(r), 30); d.bij('metaal', zet(plaat(rechthoek(84, 56, 6), 11, 1.6), { y: y })); d.bij('scherm', zet(plaat(rechthoek(75, 47, 3), 12.2, 0.4), { y: y }));
      function stok(a, b, w, z) { var x = b[0] - a[0], q = b[1] - a[1], l = Math.hypot(x, q); return zet(plaat([[-l / 2 - w / 2, -w / 2], [l / 2 + w / 2, -w / 2], [l / 2 + w / 2, w / 2], [-l / 2 - w / 2, w / 2]], 1.6, 0), { x: (a[0] + b[0]) / 2, y: y + (a[1] + b[1]) / 2, z: z || 6.3, rz: Math.atan2(q, x) }); }
      d.bij('lijn', samen([stok([-30, -17], [30, -17], 1.7), stok([-15, 10], [15, 10], 1.3), stok([-30, -17], [-15, 10], 1.6), stok([30, -17], [15, 10], 1.6), stok([-25, -8], [25, -8], 1.4), stok([0, -8], [0, 10], 1.3)])); d.bij('metaal', zet(plaat(rechthoek(48, 4.6, 0.8), 2.6, 0.5), { y: y + 1.5, z: 6.8 }));
      d.bal(22, y + 14, 9.2, 14, { ry: 0.3 });
    },
    /* Alle sporten: drie zuilen, drie ballen */
    sporten: function (d) {
      d.voet(1); [0, 1, 2].forEach(function (k) {
        var a0 = k * 2 * PI / 3 + 0.5, H = [58, 74, 90][k]; function pad(t) { var a = a0 + t * 1.75, r = 15 - 6 * Math.sin(t * PI) + 7 * glad(t); return V(Math.sin(a) * r, B - 2 + t * H, Math.cos(a) * r); } var e = pad(1);
        d.bij('metaal', buis(pad, function (t) { return 6.6 - 2.6 * Math.sin(t * PI * 0.9) + 0.5 * t; }, { stap: 48, seg: 20 }), 60); d.bij('metaal', zet(draai([[0, -3], [5.5, -3], [12, 4], [12, 6.2], [0, 6.2]], { seg: 40 }), { x: e.x, y: e.y, z: e.z }));
        if (k === 0) d.gatenbal(e.x, e.y + 16, e.z, 14); else d.bal(e.x, e.y + 16, e.z, 14, { ry: k * 1.4 });
      });
      d.bij('metaal', draai([[0, B - 1], [25, B - 1], [25, B + 2.5], [21, B + 5], [0, B + 5]], { seg: 60 }));
    },
    /* Competitie: de grote beker met deksel */
    rang: function (d) {
      d.voet(1, 34); d.bij('voet', draai([[0, B - 1], [25, B - 1], [25, B + 8], [0, B + 8]], { seg: 72 })); d.bij('metaal', draai([[0, B + 1.5], [25.7, B + 1.5], [25.7, B + 4], [0, B + 4]], { seg: 72 })); var C = B + 7;
      function rib(a, y) { var f = glad((y - C - 27) / 3) * (1 - glad((y - C - 46) / 5)); return 1 + f * 0.06 * (Math.abs(Math.cos(a * 9)) * 1.6 - 0.8); }
      d.bij('metaal', draai([[0, C], [21, C], [21, C + 2.5], [17, C + 4.5]].concat(krul([[12, C + 7], [6.5, C + 13], [5.6, C + 18]]), [[11, C + 20.5], [11, C + 23.5], [6.5, C + 26]], krul([[7.5, C + 27.5], [17, C + 33], [27.5, C + 43], [32, C + 55], [29.5, C + 66], [27.5, C + 73], [30, C + 80]], 26), [[34, C + 82], [34, C + 85], [0, C + 85]]), { seg: 108, veelvoud: 18, mal: rib }), 34);
      d.bij('metaal', draai([[0, C + 50.5], [32.6, C + 50.5], [32.6, C + 53], [0, C + 53]], { seg: 84, rand: 1 })); d.bij('metaal', kopie(bol(0, 0, 0, 1.7, null, 12, 8), Math.round(N(36, 20) / 2) * 2, function (k) { var a = k / (Math.round(N(36, 20) / 2) * 2) * 2 * PI; return { x: Math.sin(a) * 29.2, y: C + 69, z: Math.cos(a) * 29.2 }; }));
      d.bij('metaal', draai([[0, C + 84], [31.5, C + 84], [31.5, C + 87]].concat(krul([[29.5, C + 88.5], [23, C + 96], [12, C + 102], [5.5, C + 105]]), [[4, C + 107], [8.5, C + 110.5], [8.5, C + 112.5], [0, C + 112.5]]), { seg: 96, veelvoud: 18, mal: function (a, y) { var f = glad((y - C - 89) / 3) * (1 - glad((y - C - 101) / 3)); return 1 + f * 0.05 * (Math.abs(Math.cos(a * 9)) * 1.6 - 0.8); } }), 34);
      [-1, 1].forEach(function (s) { d.bij('metaal', buis(lijn([[27 * s, C + 74], [36 * s, C + 84], [48 * s, C + 83], [54 * s, C + 72], [50.5 * s, C + 58], [42 * s, C + 47], [32 * s, C + 41.5], [15 * s, C + 39]]), function (t) { return [3.6 - 0.8 * Math.sin(t * PI), 4.8 - 1.2 * Math.sin(t * PI)]; }, { stap: 54, seg: 16 }), 60); d.bij('metaal', bol(54.4 * s, C + 73.5, 0, 4.8, null, 22, 14)); d.bij('metaal', bol(45 * s, C + 49.5, 0, 4.2, null, 20, 14)); });
      /* schild met ster, zoals bij je divisie */
      var sch = [[0, -14], [5.5, -10.5], [10, -4.5], [11, 2], [11, 9.5], [0, 13.5], [-11, 9.5], [-11, 2], [-10, -4.5], [-5.5, -10.5]]; d.bij('accent', zet(plaat(sch, 7, 1.2), { y: C + 58, z: 31.4 }), 24); d.bij('plaatje', zet(ster(7.6, 3.3, 3), { y: C + 58.3, z: 34.8 }), 12);
      d.bal(0, C + 120.5, 0, 10.5);
    },
    /* Speeltijd: een zandloper */
    tijd: function (d) {
      d.voet(1); var y = B + 5; function schijf(a, b) { return [[0, a], [27, a], [27, b], [0, b]]; }
      d.bij('metaal', draai([[0, B - 1], [28, B - 1], [28, B + 3], [25.5, B + 5.5], [16, B + 7], [0, B + 7]], { seg: 72 })); d.bij('metaal', draai([[0, y + 81], [16.5, y + 81], [25.5, y + 88], [28, y + 90.5], [28, y + 95], [24, y + 97.5], [0, y + 97.5]], { seg: 72 }));
      var zand = krul([[16, y], [18.5, y + 9], [17.5, y + 20], [10, y + 32], [2.9, y + 41.5], [10, y + 51], [17.5, y + 63], [18.5, y + 74], [16, y + 83]], 44);
      if (PRINT) d.bij('zand', draai([[0, y]].concat(zand, [[0, y + 83]]), { seg: 64 }), 60);
      else {
        d.bij('zand', draai([[0, y + 1]].concat(krul([[15, y + 1], [17, y + 9], [15.6, y + 17]], 10), [[8, y + 21.5], [0, y + 25]]), { seg: 48, rand: 0 }), 60); d.bij('zand', draai([[0, y + 43.500], [1.900, y + 43.500]].concat(krul([[9, y + 52.500], [14.600, y + 60]], 8), [[7, y + 58], [0, y + 56.500]]), { seg: 48, rand: 0 }), 60); d.bij('zand', draai([[0, y + 24], [0.7, y + 24], [0.7, y + 45], [0, y + 45]], { n: 8, rand: 0 }), 60);
        d.bij('glas', draai([[0, y]].concat(zand, [[0, y + 83]]), { seg: 60 }), 60);
      }
      d.bij('metaal', kopie(draai([[0, y - 1], [3.6, y - 1], [3.6, y + 6], [2.4, y + 9]].concat(krul([[2.400, y + 26], [3.700, y + 41.500], [2.400, y + 57]], 12), [[2.4, y + 74], [3.6, y + 78], [3.6, y + 92], [0, y + 92]]), { seg: 18 }), 4, function (k) { var a = PI / 4 + k * PI / 2; return { x: Math.sin(a) * 23, z: Math.cos(a) * 23 }; }));
      d.bij('metaal', draai([[0, y + 39.5], [4.8, y + 39.5], [4.8, y + 43.5], [0, y + 43.5]], { seg: 32, rand: 1.6 })); d.bal(0, y + 106, 0, 11.5);
    },
    /* Topweek: een kroon met zeven punten, een voor elke dag */
    week: function (d) {
      d.voet(0); var y = B + 33, n = 7 * N(18, 8), r = [];
      d.bij('metaal', draai([[0, B - 1], [23, B - 1], [23, B + 2.5], [19, B + 4.5]].concat(krul([[12.5, B + 8], [8, B + 15]]), [[12, B + 17.5], [12, B + 20], [9, B + 22]], krul([[10, B + 23], [19, B + 27.5], [30, B + 34.5]], 10), [[30, B + 37], [0, B + 37]]), { seg: 72 }));
      d.bij('fluweel', bol(0, y + 14, 0, 29, function (q) { return Math.abs(q.y) < 1e-3 ? 1 : 1 / Math.pow(Math.pow(Math.hypot(q.x, q.z), 2.6) + Math.pow(Math.abs(q.y) / (q.y > 0 ? 0.92 : 0.45), 2.6), 1 / 2.6) * (1 - 0.035 * Math.abs(Math.sin(Math.atan2(q.x, q.z) * 3.5)) * (q.y > 0 ? 1 : 0)); }, 84, 34), 60);
      for (var k = 0; k < n; k++) { var a = k / n * 2 * PI, u = Math.abs(((k / n * 7) % 1) * 2 - 1), h = 17 + 24 * Math.pow(u, 1.7), f = function (q) { return 30.6 + 0.1 * q + 0.0035 * q * q; }; function pt(rr, yy) { return [Math.sin(a) * rr, y + yy, Math.cos(a) * rr]; } r.push([pt(f(0) + 1.4, 0), pt(f(h * 0.5) + 1.4, h * 0.5), pt(f(h) + 1.1, h), pt(f(h) - 1.1, h), pt(f(h * 0.5) - 1.4, h * 0.5), pt(f(0) - 1.4, 0)]); }
      d.bij('metaal', huid(r, true), 34); d.bij('metaal', draai([[0, y - 1.5], [33.6, y - 1.5], [33.6, y + 1.5], [32, y + 2.5], [0, y + 2.5]], { seg: 84 }));
      var band = []; for (k = 0; k < 7; k++) { a = k / 7 * 2 * PI; band.push(bol(Math.sin(a) * 39.8, y + 43.5, Math.cos(a) * 39.8, 4.3, null, 22, 14)); } d.bij('metaal', samen(band)); d.bij('metaal', ring(32.6, y + 12.6, 1.5));
      for (k = 0; k < 14; k++) { a = (k + 0.5) / 14 * 2 * PI; var j = zet(bol(0, 0, 0, 1, null, 14, 10), { s: k % 2 ? [2.3, 2.3, 1.9] : [2.9, 3.8, 2.2], x: Math.sin(a) * 32.4, y: y + 7, z: Math.cos(a) * 32.4, ry: a }); d.bij(k % 2 ? 'naad' : 'juweel', j, 60); }
      d.bal(0, y + 51, 0, 11.5);
    },
    /* Verzamelaar: een geslepen diamant */
    kast: function (d) {
      d.voet(1); var y = B + 62, p = [], v = [], k, n = 16, R = 33;
      for (k = 0; k < 8; k++) { var a = k * PI / 4; p.push([Math.sin(a) * 18.5, 17, Math.cos(a) * 18.5]); }                                    /* 0-7: tafel */
      for (k = 0; k < 8; k++) { a = (k + 0.5) * PI / 4; p.push([Math.sin(a) * 26.4, 9.4, Math.cos(a) * 26.4]); }                                  /* 8-15: kroon */
      for (k = 0; k < n; k++) { a = k * PI / 8; p.push([Math.sin(a) * R, 1.3, Math.cos(a) * R]); }                                               /* 16-31: rondist */
      for (k = 0; k < n; k++) { a = k * PI / 8; p.push([Math.sin(a) * R, -1.3, Math.cos(a) * R]); }                                              /* 32-47 */
      for (k = 0; k < 8; k++) { a = (k + 0.5) * PI / 4; p.push([Math.sin(a) * 15, -20.5, Math.cos(a) * 15]); }                                     /* 48-55: paviljoen */
      p.push([0, -36, 0]); v.push([7, 6, 5, 4, 3, 2, 1, 0].reverse());
      for (k = 0; k < 8; k++) { var l = (k + 1) % 8, m = (k + 7) % 8, g = 2 * k, g1 = g + 1, g2 = (g + 2) % 16; v.push([k, 8 + k, l], [k, 8 + m, 16 + g, 8 + k], [8 + k, 16 + g, 16 + g1], [8 + k, 16 + g1, 16 + g2], [48 + m, 48 + k, 32 + g].reverse(), [48 + k, 32 + g1, 32 + g].reverse(), [48 + k, 32 + g2, 32 + g1].reverse(), [56, 48 + k, 48 + m].reverse()); }
      for (k = 0; k < n; k++) v.push([16 + k, 32 + k, 32 + (k + 1) % n, 16 + (k + 1) % n]);
      d.bij('juweel', zet(richt(vlakken(p, v)), { y: y + 6, ry: PI / 8 }), 3);
      d.bij('metaal', draai([[0, B - 1], [23, B - 1], [23, B + 2.5], [18, B + 4.5]].concat(krul([[12, B + 7.5], [7, B + 14], [6.5, B + 20]]), [[11.5, B + 23], [11.5, B + 26], [8, B + 28], [9, B + 32], [13, B + 38], [0, B + 38]]), { seg: 60 }));
      for (k = 0; k < 6; k++) { a = k * PI / 3; d.bij('metaal', zet(buis(lijn([[4, B + 27, 0], [12, B + 36, 0], [22.5, B + 49, 0], [31.5, B + 60.5, 0], [35, B + 68, 0], [32.4, B + 73.5, 0]]), function (t) { return [2.7 - 0.6 * t, 3.1 - 0.9 * t]; }, { stap: 30, seg: 12 }), { ry: a }), 60); d.bij('metaal', zet(bol(32.2, B + 73.5, 0, 2.7, null, 16, 10), { ry: a })); }
    }
  };
  function greep(b, h, r) { var u = [buis(function (t) { var a = t * PI * 2 * Math.round(h / 5); return V(Math.sin(a) * (r - 0.35), b + 5 + t * (h - 8), Math.cos(a) * (r - 0.35)); }, function () { return [1.5, 0.75]; }, { stap: h * 4.4, seg: 8, op: V(0, 1, 0) })]; return u; }
  function ring(R, y, r) { return buis(function (t) { t *= 2 * PI; return V(Math.sin(t) * R, y, Math.cos(t) * R); }, function () { return r; }, { stap: 84, seg: 10, dicht: true }); }
  /* een bol veelvlak: elk vlak naar buiten richten */
  function richt(m) { for (var k = 0; k < m.i.length; k += 3) { var a = m.i[k] * 3, b = m.i[k + 1] * 3, c = m.i[k + 2] * 3, p = m.p, A = V(p[a], p[a + 1], p[a + 2]), n = V(p[b], p[b + 1], p[b + 2]).sub(A).cross(V(p[c], p[c + 1], p[c + 2]).sub(A)); if (n.dot(A) < 0) { var t = m.i[k + 1]; m.i[k + 1] = m.i[k + 2]; m.i[k + 2] = t; } } return m; }

  function maak(id, o) {
    o = o || {}; FIJN = o.fijn || 1; PRINT = !!o.print; var d = new Doos(); d.naam = o.naam; T[id](d);
    var h = 0; d.d.forEach(function (q) { for (var k = 1; k < q.p.length; k += 3) h = Math.max(h, q.p[k]); }); return { id: id, delen: d.d, hoogte: h };
  }
  /* voor het tekenen: normalen, vloeiend waar het rond is en scherp op de ribben. Alles van dezelfde stof wordt één model */
  function vorm(delen) {
    var P = [], NN = [], I = [], tel = 0; delen.forEach(function (d) {
      var n = d.i.length / 3, fn = new Float32Array(n * 3), aan = [], c = Math.cos(d.hoek * PI / 180), k, a = V(), b = V(), e = V(), p = d.p;
      for (k = 0; k < p.length / 3; k++) aan.push([]);
      var ge = new Float32Array(n);
      for (k = 0; k < n; k++) { var i0 = d.i[k * 3], i1 = d.i[k * 3 + 1], i2 = d.i[k * 3 + 2]; a.set(p[i1 * 3] - p[i0 * 3], p[i1 * 3 + 1] - p[i0 * 3 + 1], p[i1 * 3 + 2] - p[i0 * 3 + 2]); b.set(p[i2 * 3] - p[i0 * 3], p[i2 * 3 + 1] - p[i0 * 3 + 1], p[i2 * 3 + 2] - p[i0 * 3 + 2]); e.crossVectors(a, b); ge[k] = e.length(); e.normalize(); fn[k * 3] = e.x; fn[k * 3 + 1] = e.y; fn[k * 3 + 2] = e.z; aan[i0].push(k); aan[i1].push(k); aan[i2].push(k); }
      var al = {};
      for (k = 0; k < n; k++) for (var j = 0; j < 3; j++) {
        var v = d.i[k * 3 + j], x = 0, y = 0, z = 0, l = aan[v]; for (var q = 0; q < l.length; q++) { var f = l[q]; if (fn[f * 3] * fn[k * 3] + fn[f * 3 + 1] * fn[k * 3 + 1] + fn[f * 3 + 2] * fn[k * 3 + 2] >= c) { x += fn[f * 3] * ge[f]; y += fn[f * 3 + 1] * ge[f]; z += fn[f * 3 + 2] * ge[f]; } }
        var L = Math.hypot(x, y, z) || 1; x /= L; y /= L; z /= L; var s = v * 1e6 + (Math.round(x * 30) + 40) * 1e4 + (Math.round(y * 30) + 40) * 100 + Math.round(z * 30) + 40;
        if (al[s] == null) { al[s] = tel++; P.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); NN.push(x, y, z); } I.push(al[s]);
      }
    });
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(NN), 3)); g.setIndex(new THREE.BufferAttribute(tel > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1)); return g;
  }
  function perStof(t) { var u = {}; t.delen.forEach(function (d) { (u[d.stof] || (u[d.stof] = [])).push(d); }); return u; }
  return { ids: Object.keys(T), maak: maak, vorm: vorm, perStof: perStof, inhoud: inhoud, letters: letters };
})();
