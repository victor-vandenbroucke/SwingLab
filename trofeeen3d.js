/* SwingLab: 33 trofeeën als echte 3D-modellen (versie 140: eenvoudiger en abstracter, gemaakt om te printen).
   Maten in mm, y is omhoog, de voet staat op y = 0 en de naam kijkt naar +z.
   Regels voor elke vorm: nergens vlakker dan 45 graden overhangen (dus geen ondersteuning nodig), geen dunne deeltjes,
   en zo weinig mogelijk kleuren in dezelfde laag. Elk onderdeel is een gesloten vorm.
   SwingTrofee.maak(id, { fijn: 1, print: false, naam: 'Speeltijd' }) geeft { delen: [{ stof, p, i, hoek }], hoogte } */
var SwingTrofee = (function () {
  'use strict';
  var FIJN = 1, PRINT = false, PI = Math.PI, B = 18, W45 = Math.SQRT1_2;   /* B = bovenkant van de voet */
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
  /* de voet: een effen zwart blok met de naam in dikke letters */
  Doos.prototype.voet = function () {
    this.bij('voet', zet(plaat(rechthoek(66, 66, 8, N(7, 4)), B, 1.2), { y: B / 2, rx: -PI / 2 }));
    if (this.naam) { var l = letters(this.naam, 49, 7, 2.2); if (l) this.bij('letters', zet(l, { y: B / 2, z: 33.1 }), 30); }
    return this;
  };
  /* rand van een vorm: rechterhelft van onder naar boven, links gespiegeld */
  function spiegel(h) { return h.concat(h.slice().reverse().filter(function (q) { return q[0] > 1e-6; }).map(function (q) { return [-q[0], q[1]]; })); }
  function rond(pt, n) { return new THREE.CatmullRomCurve3(pt.map(function (q) { return V(q[0], q[1], 0); }), false, 'centripetal').getSpacedPoints(N(n || 40, 18)).map(function (q) { return [Math.max(0, q.x), q.y]; }); }
  /* staande plaat uit een silhouet */
  Doos.prototype.plak = function (stof, pt, dik, rand, o, hoek) { return this.bij(stof, zet(plaat(pt, dik, rand), Object.assign({ y: B }, o)), hoek || 24); };
  /* schijf op zijn kant, met het gezicht naar voor */
  function schijf(r, dik, rand) { return zet(draai([[0, -dik / 2], [r, -dik / 2], [r, dik / 2], [0, dik / 2]], { seg: 84, rand: rand || 0.8 }), { rx: PI / 2 }); }
  /* halve bal die uit een vlak komt, nooit steiler dan 45 graden */
  function koepel(r, z) { var k = r / W45, pr = [[0, z - 3], [r, z - 3]], n = N(9, 5); for (var j = 0; j <= n; j++) { var x = r * (1 - j / n); pr.push([x, z - r + Math.sqrt(k * k - x * x)]); } return zet(draai(pr, { seg: 60, rand: 0 }), { rx: PI / 2 }); }
  /* de naad van een tennisbal op een bol met straal 1 */
  function naad(M) { return function (t) { t *= 2 * PI; return V(0.75 * Math.cos(t) + 0.25 * Math.cos(3 * t), 0.75 * Math.sin(t) - 0.25 * Math.sin(3 * t), Math.sqrt(0.75) * Math.sin(2 * t)).applyMatrix4(M); }; }
  /* bal: in de app met een witte naad, geprint met een groef (dan is er maar één kleur nodig) */
  Doos.prototype.bal = function (x, y, z, r, o) {
    o = o || {}; var f = naad(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx == null ? 0.5 : o.rx, o.ry == null ? 0.6 : o.ry, o.rz == null ? 0.35 : o.rz)));
    if (PRINT) {
      var q = [], k; for (k = 0; k < 150; k++) q.push(f(k / 150));
      return this.bij('bal', bol(x, y, z, r, function (d) { var c = -1; for (var j = 0; j < 150; j++) c = Math.max(c, d.dot(q[j])); return 1 - 0.055 * (1 - glad((Math.acos(Math.min(1, c)) - 0.03) / 0.07)); }, 130, 86), 60);
    }
    this.bij('bal', bol(x, y, z, r, null, 44, 28), 60);
    return this.bij('wit', buis(function (t) { return f(t).multiplyScalar(r * 0.985).add(V(x, y, z)); }, function () { return r * 0.066; }, { stap: 96, seg: 8, dicht: true }), 60);
  };
  /* pickleball: een bol met ronde putjes */
  Doos.prototype.gatenbal = function (x, y, z, r) {
    var h = [], n = 18, g = PI * (3 - Math.sqrt(5)); for (var k = 0; k < n; k++) { var c = 1 - 2 * (k + 0.5) / n, s = Math.sqrt(1 - c * c); h.push(V(Math.cos(g * k) * s, c, Math.sin(g * k) * s)); }
    return this.bij('bal', bol(x, y, z, r, function (d) { var m = 1; for (var k = 0; k < n; k++) { var c = d.dot(h[k]); if (c > 0.9) m = Math.min(m, 1 - 0.12 * (1 - glad((Math.acos(Math.min(1, c)) - 0.13) / 0.12))); } return m; }, 110, 72), 70);
  };
  /* een bal in een kelk van 45 graden: zo hangt er niets over. y = midden van de bal */
  Doos.prototype.kelk = function (x, y, z, r, van, stof) { var h = y - r * W45, R = r * W45 + 1.4, s = van || 4; return this.bij(stof || 'metaal', zet(draai([[0, h - R + s], [s, h - R + s], [R, h], [R, h + 1.8], [0, h + 1.8]], { seg: 56, rand: 0.5 }), { x: x, z: z })); };
  /* dikke ster: vlakken naar het midden, met een rand die je kunt printen. e = halve dikte aan de rand, m = in het midden */
  function ster(R, e, m) {
    var p = [[0, 0, m], [0, 0, -m]], v = [], n = 10, k; for (k = 0; k < n; k++) { var a = PI / 2 + k * PI / 5, q = k % 2 ? R * 0.5 : R; p.push([Math.cos(a) * q, Math.sin(a) * q, e]); } for (k = 0; k < n; k++) p.push([p[2 + k][0], p[2 + k][1], -e]);
    for (k = 0; k < n; k++) { var l = (k + 1) % n; v.push([0, 2 + k, 2 + l], [1, 12 + l, 12 + k], [2 + k, 12 + k, 12 + l, 2 + l]); } return vlakken(p, v);
  }
  /* handvat van een racket: zwart, met drie brede ringen */
  Doos.prototype.steel = function (h) { var p = [[0, B - 1], [7.4, B - 1]]; for (var k = 1; k < 4; k++) { var y = B + h * k / 4; p.push([7.4, y - 1.6], [6.2, y - 0.4], [6.2, y + 0.4], [7.4, y + 1.6]); } p.push([7.4, B + h], [0, B + h]); return this.bij('voet', draai(p, { seg: 36, rand: 0.3 }), 30); };

  /* druppel: een cirkel met een punt van 45 graden (op = punt omhoog), q = straal waarmee de punt is afgerond */
  function druppel(x, y, r, q, op) { var u = [], n = N(48, 24), s = op ? -1 : 1, k, a; for (k = 0; k <= n; k++) { a = -PI / 4 + 1.5 * PI * k / n; u.push([x + Math.cos(a) * r, y + s * Math.sin(a) * r]); } for (k = 0; k <= 8; k++) { a = 1.25 * PI + PI / 2 * k / 8; u.push([x + Math.cos(a) * q, y + s * (-(r - q) * Math.SQRT2 + Math.sin(a) * q)]); } return op ? u.reverse() : u; }
  /* staaf met ronde einden van (x0,y0) naar (x1,y1) */
  function staaf(x0, y0, x1, y1, r) { var w = Math.atan2(y1 - y0, x1 - x0), u = [], n = N(12, 8), k; for (k = 0; k <= n; k++) { var a = w - PI / 2 + PI * k / n; u.push([x1 + Math.cos(a) * r, y1 + Math.sin(a) * r]); } for (k = 0; k <= n; k++) { a = w + PI / 2 + PI * k / n; u.push([x0 + Math.cos(a) * r, y0 + Math.sin(a) * r]); } return u; }
  /* padelracket dat schuin uit de voet komt: slank genoeg om ook onder een hoek zonder ondersteuning te printen */
  Doos.prototype.racket = function (x, z, hoek) {
    var g = [[0, 79], [0, 88], [0, 70], [8, 79], [-8, 79]].map(function (c) { return cirkel(c[0], c[1], 2.3, N(14, 10)).reverse(); }), o = { x: x, y: B, z: z, rz: hoek };
    this.bij('metaal', zet(plaat(spiegel([[4.6, -4]].concat(rond([[4.6, 40], [6, 47], [11, 59], [16, 71], [17.6, 81], [15.600, 91.500], [9, 98.500], [0, 100.500]]))), 9.6, 1.8, g), o), 30);
    return this.bij('accent', zet(plaat(spiegel(rond([[0, 55], [5, 57.5], [10.5, 68], [13, 80], [11, 90], [6, 94.5], [0, 96]])), 11.2, 0.8, g), o), 34);
  };

  /* ---------- de trofeeën ---------- */
  var T = {
    /* Goede slagen: één vloeiende kelk met de bal erin */
    goed: function (d) {
      d.voet(); d.bij('metaal', draai([[0, B - 1], [22, B - 1], [22, B + 1.5]].concat(krul([[17, B + 6], [10.5, B + 17], [8.6, B + 29], [11, B + 42], [18, B + 56], [25, B + 70], [29, B + 83], [30.5, B + 93]], 20), [[27, B + 93], [25, B + 85], [0, B + 85]]), { seg: 84, rand: 1 }), 40); d.bal(0, B + 95, 0, 24);
    },
    /* Zwaaien: een wervelende zuil, zoals de lucht achter je racket */
    zwaai: function (d) {
      d.voet(); var S = N(56, 24), n = N(84, 36), r = [];
      for (var j = 0; j <= S; j++) { var t = j / S, R = 27 - 15 * glad(t), w = -2.5 * t, ring = []; for (var k = 0; k < n; k++) { var a = k / n * 2 * PI, q = R * (0.76 + 0.24 * Math.cos(3 * a)); ring.push([Math.sin(a + w) * q, B - 1 + t * 84, Math.cos(a + w) * q]); } r.push(ring); }
      d.bij('metaal', huid(r), 40); d.kelk(0, B + 95, 0, 20, 5); d.bal(0, B + 95, 0, 20);
    },
    /* Trefzeker: een roos die uit de voet oprijst */
    tref: function (d) {
      d.voet(); var S = { y: B + 32 }; d.bij('metaal', zet(schijf(45, 16, 1.8), S)); d.bij('bal', zet(schijf(34, 18.4, 1), S)); d.bij('metaal', zet(schijf(23.5, 20.8, 1), S)); d.bij('bal', zet(koepel(13, 10.4), S), 50); d.bij('bal', zet(koepel(13, 10.4), { y: B + 32, ry: PI }), 50);
    },
    /* Snelheid: een bliksemschicht met de bal op de punt */
    snel: function (d) { d.voet(); d.plak('metaal', [[9, -6], [29, 56], [10, 50], [24, 104], [-3, 104], [-24, 55], [-6, 37], [-16, -6]], 17, 2.6, { x: -2 }, 20); d.bal(18.5, B + 61, 0, 11.6, { ry: 0.3 }); },
    /* Toptraining: een grote ster op een strakke zuil */
    beste: function (d) { d.voet(); d.plak('metaal', [[-17, -1], [17, -1], [23.5, 42], [-23.5, 42]], 22, 1.6); d.bij('metaal', zet(ster(38, 3.5, 11), { y: B + 60 }), 12); },
    /* Topdag: een bergtop met sneeuw */
    topdag: function (d) {
      d.voet(); function piek(stof, x, z, r0, r1, y0, y1, w) { d.bij(stof, zet(draai([[0, y0], [r0, y0], [r1, y1], [0, y1]], { n: 6, rand: 0 }), { x: x, z: z, ry: w }), 12); }
      piek('metaal', 1, -3, 33, 18.8, B - 1, B + 41, 0.26); piek('wit', 1, -3, 18.8, 9.2, B + 41, B + 69, 0.26); piek('metaal', -17, 9, 18, 2.6, B - 1, B + 38, 0.05); piek('metaal', 17, 13, 18, 2.6, B - 1, B + 27, 0.62); d.bal(1, B + 78, -3, 12.6);
    },
    /* Dagen op rij: een vlam die blijft branden */
    reeks: function (d) {
      d.voet(); function vlam(stof, x, z, H, r, plat, bocht, y0) {
        var pr = [[0.62, 0], [0.9, 0.1], [1, 0.24], [0.9, 0.42], [0.62, 0.63], [0.32, 0.83], [0.06, 1]].map(function (q) { return V(q[0], q[1], 0); }), c = new THREE.CatmullRomCurve3(pr, false, 'centripetal'), S = N(40, 18), n = N(48, 24), u = [];
        for (var j = 0; j <= S; j++) { var q = c.getPoint(j / S), t = q.y, m = x + bocht * (Math.sin(t * 5.2) * 0.5 - t * 0.1), ring = []; for (var k = 0; k < n; k++) { var a = k / n * 2 * PI; ring.push([m + Math.sin(a) * q.x * r, B - 1 + y0 + t * H, z + Math.cos(a) * q.x * r * plat]); } u.push(ring); } d.bij(stof, huid(u), 50);
      }
      vlam('metaal', 2, -4, 108, 25, 0.8, 17, 0); vlam('metaal', -17, 1, 66, 14, 0.95, -9, 0); vlam('vlam', 9, 13, 62, 14, 0.95, 10, 0);
    },
    /* Dagen getraind: een lauwerkrans rond de bal */
    dagen: function (d) {
      d.voet(); var R = 37, y = B + 28; function blad(L, W, D) { var S = N(14, 8), n = N(16, 8), r = []; for (var j = 0; j <= S; j++) { var t = j / S, w = W * Math.pow(Math.sin(PI * (0.1 + 0.86 * t)), 0.8), ring = []; for (var k = 0; k < n; k++) { var a = k / n * 2 * PI; ring.push([Math.cos(a) * w, t * L, Math.sin(a) * D * (0.35 + 0.65 * w / W)]); } r.push(ring); } return huid(r); }
      var v = blad(22, 6.6, 5);
      [-1, 1].forEach(function (s) {
        d.bij('metaal', buis(function (t) { var a = (-50 + 92 * t) * PI / 180; return V(s * Math.cos(a) * R, y + Math.sin(a) * R, 0); }, function (t) { return 4.4 - 1.4 * t; }, { stap: 36, seg: 14 }), 60);
        for (var k = 0; k < 5; k++) { var g = -34 + k * 17.5, a = g * PI / 180; [-1, 1].forEach(function (u) { var f = clamp(g + 90 + u * 30, 48, 128); d.bij('metaal', zet(v, { x: s * Math.cos(a) * R, y: y + Math.sin(a) * R, z: u * 0.6, rz: s * (f - 90) * PI / 180 }), 50); }); }
      });
      d.bij('metaal', draai([[0, B - 1], [15, B - 1], [15, B + 1]].concat(krul([[11, B + 5], [6.5, B + 14], [6, B + 26]]), [[0, B + 34]]), { seg: 56 })); d.kelk(0, B + 48, 0, 16.5); d.bal(0, B + 48, 0, 16.5);
    },
    /* Dagdoel gehaald: een strakke beker met twee oren */
    doel: function (d) {
      d.voet(); d.bij('metaal', draai([[0, B - 1], [22, B - 1], [22, B + 1.5]].concat(krul([[16, B + 6], [10, B + 15], [8.8, B + 24], [12, B + 34], [21, B + 47], [27.5, B + 60], [30.5, B + 76], [32, B + 96]], 20), [[28, B + 96], [26, B + 86], [0, B + 86]]), { seg: 84, rand: 1 }), 40);
      [-1, 1].forEach(function (s) { var q = [[14, 37], [47, 70], [47, 78], [28, 96], [28, 84.5], [38.5, 73.6], [38.5, 72.9], [14, 48.500]].map(function (p) { return [p[0] * s, p[1]]; }); d.plak('metaal', s > 0 ? q : q.reverse(), 11, 1.6); });
      d.bij('metaal', zet(ster(13, 3.4, 7), { y: B + 73, z: 29.2, rx: -0.07 }), 12);
    },
    padel: function (d) {
      d.voet(); d.steel(34); var g = []; [-1, 0, 1].forEach(function (x) { [-1, 0, 1].forEach(function (y) { g.push(cirkel(x * 11.5, 79 + y * 11.5, 3.1, N(18, 10)).reverse()); }); });
      d.bij('metaal', zet(plaat(spiegel([[7.4, 31]].concat(rond([[8.500, 34], [18, 46], [27.5, 60], [32, 77], [29, 95], [18.5, 107.5], [0, 112]]))), 13, 2, g), { y: B }), 34);
      d.bij('accent', zet(plaat(spiegel(rond([[0, 52], [11, 54], [20.500, 63], [25.500, 78], [23, 93], [14.500, 102.5], [0, 105.5]])), 14.8, 0.8, g), { y: B }), 34); d.bal(20.5, B + 7.6, 19, 11);
    },
    tennis: function (d) {
      d.voet(); d.steel(32); var cy = 79, k, el = function (a, b, n) { return cirkel(0, 0, 1, n || N(72, 36)).map(function (q) { return [q[0] * a, cy + q[1] * b]; }); }, on = [];
      d.bij('metaal', zet(plaat(el(31, 38), 12, 2.2, [el(24.5, 31.5).reverse()]), { y: B }), 34);
      for (k = 0; k <= 12; k++) { var x = 21 - 42 * k / 12; on.push([x, cy - 35 * Math.sqrt(1 - x * x / 784)]); } d.plak('metaal', [[-7.4, 29], [7.4, 29]].concat(on), 12, 1.6, null, 30);
      [-1, 1].forEach(function (s) { for (var c = -4; c <= 4; c++) { /* schuine snaren: zo hangt er nergens iets los */
        var a = 27.5, b = 34.5, o = c * 9.6, ux = W45, uy = s * W45, px = -uy * o, py = ux * o, A = ux * ux / a / a + uy * uy / b / b, H = 2 * (px * ux / a / a + py * uy / b / b), C = px * px / a / a + py * py / b / b - 1, D = H * H - 4 * A * C; if (D <= 0) continue; D = Math.sqrt(D); var t0 = (-H - D) / 2 / A, t1 = (-H + D) / 2 / A;
        d.bij('wit', zet(plaat([[t0, -1.15], [t1, -1.15], [t1, 1.15], [t0, 1.15]], 3.4 + s * 0.1, 0.4), { x: px, y: B + cy + py, rz: s * PI / 4 }), 24); } }); d.bal(20.5, B + 7.6, 19, 11, { ry: 2.2 });
    },
    pickle: function (d) {
      d.voet(); d.steel(34); d.plak('metaal', spiegel([[7.4, 31]].concat(rond([[8.500, 34], [16, 42.5], [24.500, 52], [29, 62], [30, 74], [30, 90], [28, 101], [21, 107.5], [10, 109], [0, 109]]))), 13, 2, null, 34);
      d.plak('accent', rechthoek(48, 46, 12, N(8, 5)), 14.8, 0.8, { y: B + 78 }, 34); d.plak('metaal', [[-18, -12.5], [-12, -17.5], [18, 12.5], [12, 17.5]], 16.6, 0.8, { y: B + 78 }); d.gatenbal(20, B + 8.3, 18.500, 12);
    },
    /* Vroege vogel: de zon die opkomt */
    vroeg: function (d) {
      d.voet(); var st = [], k; for (k = 0; k <= 12; k++) { var a = k * PI / 12, r = k % 2 ? 47 : 33; st.push([Math.cos(a) * r, Math.sin(a) * r + 36]); } st.push([-26, 28.5], [26, 28.5]);
      d.plak('metaal', [[-31, 38], [-15, -1], [15, -1], [31, 38]], 17, 1.6); d.plak('metaal', st, 11, 2, null, 20); d.bij('metaal', zet(schijf(24, 17, 1.2), { y: B + 38 })); [0, PI].forEach(function (w) { d.bij('bal', zet(koepel(16, 8.500), { y: B + 38, ry: w }), 50); });
    },
    /* Nachtuil: de maan met een ster */
    laat: function (d) {
      d.voet(); var R = 44, r = 34, a = 52 * PI / 180, o = 19.5, cy = 31, h = Math.acos((o * o + R * R - r * r) / 2 / o / R), hi = Math.acos(((o * o + R * R - r * r) / 2 / o - o) / r), pt = [], n = N(60, 30), k, ox = Math.cos(a) * o, oy = Math.sin(a) * o;
      h += 0.07; hi += 0.13; for (k = 0; k <= n; k++) { var w = a + h + k / n * (2 * PI - 2 * h); pt.push([Math.cos(w) * R, cy + Math.sin(w) * R]); } n = N(44, 22); for (k = 0; k <= n; k++) { w = a - hi - k / n * 2 * (PI - hi); pt.push([ox + Math.cos(w) * r, cy + oy + Math.sin(w) * r]); }
      d.plak('metaal', pt, 19, 1.8, { x: -5 }, 34); d.bij('wit', zet(ster(20, 3, 8), { x: ox - 5, y: B + cy + oy - r + 10.6 }), 12);
    },
    /* Weekend: vijf gewone dagen en twee hoge */
    weekend: function (d) { d.voet(); for (var k = 0; k < 7; k++) { var h = k < 5 ? 24 + k * 6 : 82; d.plak(k < 5 ? 'accent' : 'metaal', [[-3.6, -1], [3.6, -1], [3.6, h], [-3.6, h]], 26, 1.2, { x: -25.500 + k * 8.5 }, 30); } d.bal(21.2, B + 90.5, 0, 12.4); },
    /* Groot scherm: het veld op je laptop */
    laptop: function (d) {
      d.voet(); d.plak('metaal', [[-44, 35.5], [-13, -1], [13, -1], [44, 35.5]], 13, 1.2); d.plak('metaal', rechthoek(88, 62, 5, N(5, 3)), 13, 1.6, { y: B + 62 }); d.plak('accent', rechthoek(78, 52, 2.500, N(4, 2)), 14.8, 0.7, { y: B + 62 });
      function streep(x0, y0, x1, y1, b) { var l = Math.hypot(x1 - x0, y1 - y0) / 2 + b / 2; d.plak('metaal', [[-l, -b / 2], [l, -b / 2], [l, b / 2], [-l, b / 2]], 16.6, 0.5, { x: (x0 + x1) / 2, y: B + 62 + (y0 + y1) / 2, rz: Math.atan2(y1 - y0, x1 - x0) }); }
      streep(-30, -17, 30, -17, 2.6); streep(-18, 16, 18, 16, 2.6); streep(-30, -17, -18, 16, 2.6); streep(30, -17, 18, 16, 2.6); streep(-29, 2, 29, 2, 4); streep(0, -17, 0, 16, 2.6);
    },
    /* Alle sporten: drie zuilen, drie ballen */
    sporten: function (d) { d.voet(); [[-2.45, 104], [1.75, 78], [0, 52]].forEach(function (q, k) { var x = Math.sin(q[0]) * 16, z = Math.cos(q[0]) * 16, r = 15; d.bij('metaal', zet(draai([[0, B - 1], [9, B - 1], [9, B + q[1] - 18], [0, B + q[1] - 18]], { seg: 48 }), { x: x, z: z })); d.kelk(x, B + q[1], z, r); if (k === 1) d.gatenbal(x, B + q[1], z, r); else d.bal(x, B + q[1], z, r, { ry: k }); }); },
    /* Competitie: het schild van je divisie */
    rang: function (d) {
      d.voet(); d.plak('metaal', spiegel([[10, -1]].concat(rond([[12, 2], [26, 21], [36, 42], [39, 64], [39, 94]]), [[37, 96], [0, 106]])), 19, 3, null, 24);
      d.plak('accent', spiegel([[4, 17]].concat(rond([[6, 19], [19, 34], [27.5, 50], [30, 66], [30, 86]]), [[0, 95]])), 21, 1, null, 24); d.bij('metaal', zet(ster(21.5, 11.8, 16), { y: B + 60 }), 12);
    },
    /* Speeltijd: een zandloper */
    tijd: function (d) {
      d.voet(); d.bij('metaal', draai([[0, B - 1], [28, B - 1], [28, B + 8], [0, B + 8]], { seg: 72, rand: 1.4 })); d.bij('metaal', draai([[0, B + 80], [22, B + 80], [28, B + 86], [28, B + 94], [0, B + 94]], { seg: 72, rand: 1.2 }));
      d.bij('accent', draai([[0, B + 7], [23.5, B + 7]].concat(krul([[23.5, B + 15], [20, B + 26], [9, B + 39], [5.5, B + 44.5], [9, B + 50], [20, B + 64], [23.500, B + 75]], 18), [[23.5, B + 82], [0, B + 82]]), { seg: 72, rand: 0.4 }), 40); d.bal(0, B + 104, 0, 14.6);
    },
    /* Topweek: een kroon met zeven punten */
    week: function (d) {
      d.voet(); d.bij('metaal', draai([[0, B - 1], [22, B - 1], [22, B + 4]].concat(krul([[15.5, B + 9], [11.4, B + 15], [11.4, B + 20], [18, B + 28]], 14), [[32.5, B + 42.5], [32.5, B + 56], [0, B + 56]]), { seg: 96, rand: 1.4 }), 40);
      /* de band met zeven punten is een ronde ring (versie 174): langs de rand gaat de bovenkant op en neer */
      var u = 31.6, i = 26.4, r = 0.9, w = 2 * PI / 7, uit = [], ring = [], half = w / 2, plat = 3.2 / u, n = N(12, 6), k, j;
      for (j = 0; j < n; j++) uit.push(-half + (half - plat) * j / n); for (j = 0; j < 4; j++) uit.push(-plat + plat * j / 2); for (j = 0; j < n; j++) uit.push(plat + (half - plat) * j / n);
      uit = uit.filter(function (x, q) { return !q || x > uit[q - 1] + 1e-6; });
      for (k = 0; k < 7; k++) uit.forEach(function (x) {
        var a = k * w + x, top = B + 57 + 26 * clamp((half - Math.abs(x)) / (half - plat), 0, 1), s = Math.sin(a), c = Math.cos(a);
        ring.push([[u, B + 53], [u, top - r], [u - r * 0.3, top - r * 0.3], [u - r, top], [i + r, top], [i + r * 0.3, top - r * 0.3], [i, top - r], [i, B + 53]].map(function (q) { return [s * q[0], q[1], c * q[0]]; }));
      });
      d.bij('metaal', huid(ring, true), 28); d.bal(0, B + 70, 0, 21);
    },
    /* Verzamelaar: een geslepen diamant */
    kast: function (d) {
      d.voet(); var y = B + 62, p = [], v = [], k, n = 16, R = 36, a;
      for (k = 0; k < 8; k++) { a = k * PI / 4; p.push([Math.sin(a) * 20.5, 17, Math.cos(a) * 20.5]); } for (k = 0; k < 8; k++) { a = (k + 0.5) * PI / 4; p.push([Math.sin(a) * 28.8, 9.6, Math.cos(a) * 28.8]); }
      for (k = 0; k < n; k++) { a = k * PI / 8; p.push([Math.sin(a) * R, 1.6, Math.cos(a) * R]); } for (k = 0; k < n; k++) { a = k * PI / 8; p.push([Math.sin(a) * R, -1.6, Math.cos(a) * R]); } for (k = 0; k < 8; k++) { a = (k + 0.5) * PI / 4; p.push([Math.sin(a) * 16, -24, Math.cos(a) * 16]); }
      p.push([0, -41, 0]); v.push([7, 6, 5, 4, 3, 2, 1, 0]);
      for (k = 0; k < 8; k++) { var l = (k + 1) % 8, m = (k + 7) % 8, g = 2 * k, g1 = g + 1, g2 = (g + 2) % 16; v.push([k, 8 + k, l], [k, 8 + m, 16 + g, 8 + k], [8 + k, 16 + g, 16 + g1], [8 + k, 16 + g1, 16 + g2], [48 + m, 48 + k, 32 + g], [48 + k, 32 + g1, 32 + g], [48 + k, 32 + g2, 32 + g1], [56, 48 + k, 48 + m]); }
      for (k = 0; k < n; k++) v.push([16 + k, 32 + k, 32 + (k + 1) % n, 16 + (k + 1) % n]);
      d.bij('accent', zet(richt(vlakken(p, v)), { y: y + 6, ry: PI / 8 }), 3); d.bij('metaal', draai([[0, B - 1], [23, B - 1], [23, B + 3]].concat(krul([[17, B + 8], [10, B + 18], [9, B + 26]]), [[20.5, B + 38.5], [20.5, B + 42], [0, B + 42]]), { seg: 64, rand: 0.8 }));
    },

    /* ---------- versie 143: twaalf nieuwe trofeeën ---------- */
    /* Winnaar: een beker met twee gekruiste rackets erachter */
    winst: function (d) {
      d.voet(); [-1, 1].forEach(function (s) { d.racket(-s * 1, s < 0 ? -17 : -9, -s * 0.37); });
      d.bij('metaal', zet(draai([[0, B - 1], [19, B - 1], [19, B + 1.5]].concat(krul([[14, B + 5.5], [8, B + 14], [7.2, B + 23], [10, B + 32], [17, B + 43], [21.5, B + 54], [23, B + 65]], 18), [[20, B + 65], [18.5, B + 58], [0, B + 58]]), { seg: 72, rand: 0.9 }), { z: 7, y: B * 0.12, s: 0.88 }), 40); d.bal(0, B + 59, 7, 15);
    },
    /* Winstreeks: een trap van bekertjes */
    winreeks: function (d) {
      d.voet(); [0, 1, 2].forEach(function (k) {
        var x = -21.5 + 21.5 * k, h = 11 + 20 * k; d.plak('accent', [[-11, -1], [11, -1], [11, h], [-11, h]], 34, 1.2, { x: x }, 30);
        d.bij('metaal', zet(draai([[0, h - 1], [8.8, h - 1], [8.8, h + 1.6]].concat(krul([[6.4, h + 4], [3.9, h + 9], [3.9, h + 14], [6.6, h + 20], [9.4, h + 27], [10.3, h + 35]], 14), [[8.6, h + 35], [8, h + 31], [0, h + 31]]), { seg: 48, rand: 0.6 }), { x: x, y: B }), 40); if (k === 2) d.bal(x, B + h + 36, 0, 7.6);
      });
    },
    /* Reuzendoder: de grote bal barst onder de kleine */
    reus: function (d) {
      d.voet(); d.kelk(0, B + 36, 0, 35, 14); var b = [], lijnen = [[[0.12, 0], [0.42, 0.42], [0.66, -0.1], [0.94, 0.26], [1.18, -0.12], [1.5, 0.14]], [[0.66, -0.1], [0.86, -0.5], [1.12, -0.62]], [[0.94, 0.26], [1.06, 0.62], [1.3, 0.72]], [[0.12, 3], [0.5, 3.4], [0.8, 2.9], [1.15, 3.3]]];
      lijnen.forEach(function (l) { for (var k = 1; k < l.length; k++) for (var j = 0; j <= 12; j++) { var t = j / 12, v = l[k - 1][0] + (l[k][0] - l[k - 1][0]) * t, u = l[k - 1][1] + (l[k][1] - l[k - 1][1]) * t; b.push(V(Math.sin(v) * Math.sin(u), Math.cos(v), Math.sin(v) * Math.cos(u))); } });
      d.bij('accent', bol(0, B + 36, 0, 35, function (q) { var c = -1; for (var j = 0; j < b.length; j++) c = Math.max(c, q.dot(b[j])); return 1 - 0.055 * (1 - glad((Math.acos(Math.min(1, c)) - 0.03) / 0.055)); }, 260, 170), 60);
      d.kelk(0, B + 84, 0, 14, 6); d.bal(0, B + 84, 0, 14);
    },
    /* Perfect: de bal precies in het midden van een gouden ring */
    perfect: function (d) {
      d.voet(); d.bij('metaal', zet(plaat(druppel(0, 42, 38, 7, true), 15, 2.4, [druppel(0, 42, 28, 3, true).reverse()]), { y: B }), 30); d.plak('metaal', [[-15, -1], [15, -1], [27, 15.2], [0, 7], [-27, 15.2]], 15, 1.6);
      d.bij('metaal', draai([[0, B + 9], [5, B + 9], [5, B + 27], [0, B + 27]], { seg: 40 })); d.kelk(0, B + 45, 0, 18, 5); d.bal(0, B + 45, 0, 18);
    },
    /* Foutloos: een ketting van ballen met een vinkje */
    foutloos: function (d) {
      d.voet(); var cy = 43, R = 41, r = 24, m = (R + r) / 2, h = (R - r) / 2, top = 69, u = [], n = N(40, 20), k, a;
      for (k = 0; k <= n; k++) { a = PI + k / n * PI; u.push([Math.cos(a) * R, cy + Math.sin(a) * R]); } for (k = 0; k <= 12; k++) { a = k / 12 * PI; u.push([m + Math.cos(a) * h, top + Math.sin(a) * h]); }
      for (k = 0; k <= n; k++) { a = 2 * PI - k / n * PI; u.push([Math.cos(a) * r, cy + Math.sin(a) * r]); } for (k = 0; k <= 12; k++) { a = k / 12 * PI; u.push([-m + Math.cos(a) * h, top + Math.sin(a) * h]); }
      d.plak('metaal', u, 15, 2, null, 30); d.plak('metaal', [[-15, -1], [15, -1], [29, 14], [0, 6], [-29, 14]], 15, 1.6);
      [[-m, top - 1], [-m, cy + 1], [m, cy + 1], [m, top - 1]].concat([-0.72, 0, 0.72].map(function (q) { return [Math.sin(q * 1.05) * m, cy - Math.cos(q * 1.05) * m]; })).forEach(function (q) { [0, PI].forEach(function (w) { d.bij('bal', zet(koepel(6.4, 7.2), { x: q[0], y: B + q[1], ry: w }), 50); }); });
      d.plak('accent', [[-4, 14], [22, 65], [12.5, 70], [-4.8, 34], [-12.6, 42], [-19.8, 33]], 17, 1.8);
    },
    /* De muur: hier komt geen bal voorbij */
    muur: function (d) {
      d.voet(); var H = 11.4, rij = [[-31, -10.6, 10.6, 31], [-31, -21, 0, 21, 31], [-31, -10.6, 10.6, 31], [-31, -21, 0, 21, 31], [-31, -15.6, null, 15.6, 31], [-31, -19, null, 19, 31]];
      rij.forEach(function (q, y) { for (var k = 1; k < q.length; k++) { var a = q[k - 1], b = q[k]; if (a == null || b == null) continue; var w = b - a, x = (a + b) / 2, y0 = y * H; d.plak('accent', [[-w / 2 - 0.2, -1], [w / 2 + 0.2, -1], [w / 2 + 0.2, H - 0.9], [-w / 2 - 0.2, H - 0.9]], 19, 0, { x: x, y: B + y0 }, 30); d.plak('metaal', [[-w / 2 + 0.9, 0.2], [w / 2 - 0.9, 0.2], [w / 2 - 0.9, H - 0.6], [-w / 2 + 0.9, H - 0.6]], 22.4, 1.8, { x: x, y: B + y0 }, 30); } });
      d.kelk(0, B + 57, 0, 14.6, 6); d.bal(0, B + 57, 0, 14.6);
    },
    /* Vrienden: een high five */
    vrienden: function (d) {
      d.voet(); /* een hand uit één stuk, met de duim naar rechts */
      var vg = [[13.4, 18, 85], [4.5, 6.2, 94], [-4.5, -6.2, 95], [-13.4, -18.2, 83]], hand = [[-10, -3], [10, -3], [10, 24], [17.2, 36]].concat(staaf(9, 32, 28.5, 63, 4.8).slice(0, N(12, 8) + 1), [[17.4, 53]]);
      vg.forEach(function (f, k) { if (k) hand.push([(f[0] + vg[k - 1][0]) / 2, 61]); hand = hand.concat(staaf(f[0], 62, f[1], f[2], 3.9).slice(0, N(12, 8) + 1)); }); hand.push([-17.3, 58], [-17.2, 36], [-10, 24]);
      [1, -1].forEach(function (s) {
        var M = { x: -s * 5.5, y: B, z: s * 7, rz: s * 0.15 }, op = function (st, pt, dik, rand) { d.bij(st, zet(plaat(s < 0 ? pt : pt.map(function (q) { return [-q[0], q[1]]; }).reverse(), dik, rand), M), 30); };
        op(s > 0 ? 'metaal' : 'accent', hand, 14.6, 2.2); op('bal', [[-9.6, 5.5], [9.6, 5.5], [11.4, 7.6], [11.4, 18], [-11.4, 18], [-11.4, 7.6]], 16.6, 1.7);
      });
    },
    /* Duels: een rond schild met twee gekruiste rackets */
    duels: function (d) {
      d.voet(); var sch = function (o) { return spiegel([[10 - o * 0.7, o ? 14 : -1]].concat(rond([[12 - o * 0.7, 2 + o * 1.9], [27 - o, 20 + o * 0.9], [36 - o, 42], [38 - o, 64], [37 - o, 84]]), o ? [[37 - o, 88], [20, 87], [0, 95]] : [[42, 92], [36, 99], [21, 94], [0, 104]])); };
      d.plak('metaal', sch(0), 17, 2.4, null, 24); d.plak('accent', sch(6.5), 19, 0.9, null, 24);
      var g = [[0, 29], [0, 35.500], [0, 22.500], [6, 29], [-6, 29]].map(function (c) { return cirkel(c[0], c[1], 1.7, N(12, 9)).reverse(); });
      [-1, 1].forEach(function (s) { var o = { y: B + 41, rz: -s * 0.57 }; d.bij('metaal', zet(plaat(spiegel([[2.9, -25]].concat(rond([[2.9, 3], [4.2, 8], [9.5, 15.500], [13.2, 24], [13.4, 32], [10.5, 40], [5.5, 44], [0, 45]]))), 23.6, 1.7, g), o), 34); d.bij('bal', zet(plaat(spiegel(rond([[0, 12], [4.5, 14], [8.5, 21], [9.8, 29.500], [7.8, 37], [4, 40.500], [0, 41.500]])), 24.8, 0.6, g), o), 34); });
    },
    /* Samen spelen: twee rackets naast elkaar */
    samen: function (d) {
      d.voet(); [[-17.6, 1, 'metaal', 'accent'], [17.6, 0.88, 'accent', 'metaal']].forEach(function (q, j) {
        var x = q[0], s = q[1], p = [[0, B - 1], [6.6, B - 1]]; for (var k = 1; k < 4; k++) { var y = B + 29 * s * k / 4; p.push([6.6, y - 1.5], [5.5, y - 0.4], [5.5, y + 0.4], [6.6, y + 1.5]); } p.push([6.6, B + 29.5 * s], [0, B + 29.5 * s]); d.bij('voet', zet(draai(p, { seg: 32, rand: 0.3 }), { x: x }), 30);
        var g = [[0, 0], [0, 9], [0, -9], [8, 0], [-8, 0]].map(function (c) { return cirkel(c[0] * s, (76 + c[1]) * s, 2.3, N(14, 10)).reverse(); });
        d.bij(q[2], zet(plaat(spiegel([[6.6 * s, 29 * s]].concat(rond([[7.6, 32], [13, 43], [17.5, 56], [19.2, 71], [18, 87], [11.500, 98], [0, 102]].map(function (c) { return [c[0] * s, c[1] * s]; })))), 13, 2, g), { x: x, y: B }), 34);
        d.bij(q[3], zet(plaat(spiegel(rond([[0, 49], [7, 51.5], [12, 60], [14, 74], [12.6, 87], [7.500, 94], [0, 96.5]].map(function (c) { return [c[0] * s, c[1] * s]; }))), 14.8, 0.8, g), { x: x, y: B }), 34);
      }); d.bal(0, B + 8.4, 19, 12);
    },
    /* Marathon: een stopwatch */
    marathon: function (d) {
      d.voet(); var y = 44, k; d.plak('metaal', [[-15, -1], [15, -1], [29, 16], [-29, 16]], 18, 1.8); d.bij('metaal', zet(schijf(40, 19, 2.2), { y: B + y })); d.bij('accent', zet(schijf(32.5, 21.2, 0.9), { y: B + y }));
      d.plak('metaal', [[-5, 80], [5, 80], [5, 88], [10.5, 93.5], [10.5, 101], [-10.5, 101], [-10.5, 93.5], [-5, 88]], 15, 1.6); d.bij('metaal', zet(plaat([[-5.6, 36], [5.6, 36], [5.6, 50], [-5.6, 50]], 13, 1.6), { y: B + y, rz: -PI / 4 }), 24);
      for (k = 0; k < 12; k++) d.bij('metaal', zet(plaat([[-1.5, k % 3 ? 25 : 21.5], [1.5, k % 3 ? 25 : 21.5], [1.5, 29.5], [-1.5, 29.5]], 23, 0.8), { y: B + y, rz: k * PI / 6 }), 24);
      [1, -1].forEach(function (s) { d.bij('metaal', zet(plaat([[-3, -6], [3, -6], [1.7, 21], [-1.7, 21]], 2.6, 0.9), { y: B + y, z: s * 11, rz: -s * 0.78 }), 24); d.bij('bal', zet(koepel(5.4, 12), { y: B + y, ry: s > 0 ? 0 : PI }), 50); });
    },
    /* Volle week: zeven zuilen, een voor elke dag, met de ster in het midden */
    volweek: function (d) {
      d.voet(); d.bij('metaal', draai([[0, B - 1], [10, B - 1], [10, B + 56], [18, B + 64], [18, B + 71.500], [0, B + 71.500]], { seg: 64, rand: 1.2 }), 40);
      for (var k = 0; k < 7; k++) { var a = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 2 * PI / 7; d.bij('accent', zet(draai([[0, B - 1], [8.4, B - 1], [8.4, B + 10 + k * 7], [0, B + 10 + k * 7]], { seg: 44, rand: 1.4 }), { x: Math.sin(a) * 21, z: Math.cos(a) * 21 }), 40); }
      d.bij('metaal', zet(ster(28.500, 3.6, 9.500), { y: B + 85 }), 12);
    },
    /* Trouwe speler: een boom die blijft groeien, met vruchten in de kleur van je niveau */
    trouw: function (d) {
      d.voet(); d.bij('metaal', draai([[0, B - 1], [18, B - 1]].concat(krul([[13.5, B + 2.500], [8.8, B + 9], [7.4, B + 18], [7.8, B + 34], [9.4, B + 52]], 14), [[0, B + 62]]), { seg: 56, rand: 0.6 }), 40);
      /* een gladde bol (versie 174) op een kegel van 45 graden die er precies tegenaan loopt */
      function kroon(x, y, z, r, van) { var k = r * W45, h = y - k; d.bij('bal', zet(draai([[0, h - k + van], [van, h - k + van], [k, h], [0, h + 3]], { seg: 72, rand: 0 }), { x: x, y: B, z: z }), 60); d.bij('bal', bol(x, B + y, z, r, null, 72, 46), 60); }
      [[-24, 56, 0, 18.5], [24, 61, -1, 17.5]].forEach(function (q) { d.bij('metaal', buis(lijn([[0, B + 4, 0], [q[0] * 0.56, B + q[1] - 36, 0], [q[0] * 0.98, B + q[1] - 16, q[2]]]), function () { return 5.8; }, { stap: 16, seg: 16 }), 60); kroon(q[0], q[1], q[2], q[3], 5); }); kroon(0, 83, 0, 26, 8);
      [[-10, 85, 0, 26], [11, 83.500, 0, 26], [1, 99, 0, 26], [-27, 57, 0, 18.5], [28, 62, -1, 17.5]].forEach(function (q, k) { var c = k < 3 ? [0, 83] : k === 3 ? [-24, 56] : [24, 61], z = Math.sqrt(Math.max(1, q[3] * q[3] - Math.pow(q[0] - c[0], 2) - Math.pow(q[1] - c[1], 2))) - 0.4; [1, -1].forEach(function (s) { d.bij('metaal', zet(koepel(5.4, z), { x: q[0], y: B + q[1], ry: s > 0 ? 0 : PI }), 50); }); });
    }
  };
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
