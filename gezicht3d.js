/* SwingLab: het gezicht van de 3D-spelers (versie 279, vriendelijker in 280).
   De vier hoofden zijn op dezelfde manier uitgetekend. Daarom werkt alles hier met een plek op het "gezichtsplaatje": 750 breed, 690 hoog, rechtop,
   midden van het gezicht op 362. Zo is een ooglid of een mondhoek bij elke speler dezelfde plek, wat ook de volgorde van de punten is.
   - SwingGezicht.vorm(k, M)     verfijnt de vorm (ogen open, wenkbrauwen, mondhoeken, neus, kaak), een keer per model, voor het opmeten
   - SwingGezicht.huid(m, id)    geeft de huid een scherper gezicht (egale huid, lippen, oogleden)
   - SwingGezicht.oog(m, id)     heldere ogen
   - SwingGezicht.mee(k, g, r)   een los stuk (baard) volgt de nieuwe vorm */
(function () {
'use strict';
var Z = window.SwingGezicht = {}, MID = 362, BR = 750, HO = 690;
function trap(a, b, x) { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }

/* ---------- de vorm ----------
   lid = hoeveel graden het bovenste ooglid verder open gaat, onder = hoeveel graden het onderste omhoog komt. lach = hoeveel mm de mondhoek omhoog, opzij en naar achter gaat. plek = [afstand tot het midden, hoogte op het plaatje, breed, hoog, opzij, omhoog, naar voren (mm)], links en rechts gelijk */
var VORM = {
  m_licht: { lid: 5.2, onder: 3.5, lach: [4.6, 2.8, 1.6], plek: [
    [44, 208, 40, 26, 0.4, 6.6, 0], [112, 200, 34, 26, 0, 3.4, 0], [165, 212, 34, 30, 0, -0.4, 0],     /* wenkbrauwen: binnenkant hoog, buitenkant laag = open en vriendelijk */
    [130, 266, 14, 12, 0, -0.5, 0],                                             /* buitenste ooghoek */
    [100, 372, 44, 40, 0.8, 2.6, 2.6],                                          /* wangen gaan mee omhoog */
    [40, 382, 14, 16, -1.6, 0.4, 0], [0, 368, 20, 16, 0, 1.4, -1.6], [0, 300, 14, 40, 0, 0, 1.2],   /* neus: smaller, puntje hoger, brug iets hoger */
    [0, 515, 34, 12, 0, 0, 0.8], [0, 605, 40, 26, 0, 0, 1.6], [70, 600, 34, 26, 1.0, 0, 0.8], [215, 560, 46, 50, 1.6, 0, 0] ] },   /* onderlip, kin, kaak */
  m_donker: { lid: 4, onder: 3, lach: [4.2, 2.6, 1.6], plek: [
    [44, 208, 40, 26, 0.4, 6.6, 0], [112, 200, 34, 26, 0, 3.6, 0], [165, 212, 34, 30, 0, 0, 0],
    [130, 266, 14, 12, 0, -0.5, 0],
    [100, 372, 44, 40, 0.8, 2.6, 2.6],
    [40, 382, 14, 16, -1.4, 0.4, 0], [0, 300, 14, 40, 0, 0, 1.0],
    [0, 605, 40, 26, 0, 0, 1.6], [215, 560, 46, 50, 1.4, 0, 0] ] },
  v_licht: { lid: 4.2, onder: 3.5, lach: [4.4, 2.8, 1.6], plek: [
    [44, 208, 40, 26, 0.4, 7.4, 0], [112, 200, 34, 26, 0, 1.4, 0], [165, 212, 34, 30, 0, -2.0, 0],
    [130, 266, 14, 12, 0.4, 0.2, 0],
    [105, 372, 44, 40, 0.6, 2.8, 3.0],
    [40, 382, 14, 16, -1.8, 0.6, -0.4], [0, 368, 20, 16, 0, 2.0, -2.4],
    [0, 452, 30, 10, 0, 0.4, 0.9], [0, 515, 34, 12, 0, 0, 1.2],
    [150, 560, 50, 45, -2.6, 0, 0], [230, 540, 50, 60, -2.4, 0, 0], [0, 610, 30, 24, 0, 0, 0.8] ] },
  v_donker: { lid: 4, onder: 3, lach: [4.0, 2.6, 1.6], plek: [
    [44, 208, 40, 26, 0.4, 7.2, 0], [112, 200, 34, 26, 0, 1.6, 0], [165, 212, 34, 30, 0, -1.8, 0],
    [130, 266, 14, 12, 0.4, 0.2, 0],
    [105, 372, 44, 40, 0.6, 2.8, 3.0],
    [40, 382, 14, 16, -1.6, 0.4, -0.2], [0, 368, 20, 16, 0, 1.0, -0.8],
    [150, 560, 50, 45, -2.2, 0, 0], [230, 540, 50, 60, -2.0, 0, 0], [0, 610, 30, 24, 0, 0, 0.8] ] }
};
/* de glimlach (versie 280): beide lippen gaan samen mee, het meest in de mondhoek (49 van het midden), en verder zacht uit naar wang en kin.
   Nooit de ene lip anders verschuiven dan de andere: dan gaat de mond open en zie je de tanden */
function lachen(b, y) { var s = b < 52 ? trap(2, 56, b) : 1 - trap(54, 128, b); return s * (y < 455 ? trap(372, 455, y) : 1 - trap(512, 584, y)); }
/* ligt dit punt op de lippen? 2 = in de spleet ertussen, 1 = op de lip zelf (voor de baard, zie Z.mee) */
function opLip(b, y) { if (b < -900) return 2; b = Math.abs(b); return b < 58 && y > 464 && y < 496 ? 2 : b < 58 && y > 444 && y < 514 ? 1 : 0; }
/* de mondhoek is bij het model een diep putje met een scherpe rand, dat leest als een zwart haakje. Elk punt schuift daar naar het midden van zijn buren */
function strijk(H, P, X, V) {
  var I = H.I, B = new Map(), n = H.n, i, k, r, W = new Map(), naam = new Map(), zit = new Set(V);
  function plek(i) { return Math.round(H.P[i * 3] * 20000) + ',' + Math.round(H.P[i * 3 + 1] * 20000) + ',' + Math.round(H.P[i * 3 + 2] * 20000); }
  for (i = 0; i < n; i++) { var b = (Math.abs(X[i * 2] - MID) - 51) / 7, y = (X[i * 2 + 1] - 484) / 7, w = b * b + y * y; if (w < 4) W.set(i, 0.75 * Math.exp(-w)); }
  W.forEach(function (w, i) { var s = plek(i); if (!naam.has(s)) naam.set(s, []); naam.get(s).push(i); });
  function bij(a, b) { var s = plek(a); if (!B.has(s)) B.set(s, new Map()); B.get(s).set(plek(b), b); }
  for (i = 0; i < I.length; i += 3) for (k = 0; k < 3; k++) if (W.has(I[i + k])) { bij(I[i + k], I[i + (k + 1) % 3]); bij(I[i + k], I[i + (k + 2) % 3]); }
  for (r = 0; r < 4; r++) { var N = []; naam.forEach(function (l, s) { var m = [0, 0, 0], c = 0, i = l[0], w = W.get(i); (B.get(s) || []).forEach(function (j) { m[0] += P[j * 3]; m[1] += P[j * 3 + 1]; m[2] += P[j * 3 + 2]; c++; }); if (c) N.push([l, [0, 1, 2].map(function (k) { return P[i * 3 + k] * (1 - w) + m[k] / c * w; })]); });
    N.forEach(function (q) { q[0].forEach(function (i) { P[i * 3] = q[1][0]; P[i * 3 + 1] = q[1][1]; P[i * 3 + 2] = q[1][2]; if (!zit.has(i)) { zit.add(i); V.push(i); } }); }); }
}
function plekken(g) { var u = g.attributes.uv, n = u.count, R = new Float32Array(n * 2), i; for (i = 0; i < n; i++) { R[i * 2] = (650 - u.getY(i) * 1024) * 3; R[i * 2 + 1] = (u.getX(i) * 1024 - 770) * 3; } return R; }
Z.vorm = function (k, M) {
  var F = VORM[M.id], H = k.huid; if (!F || !H || !H.geo.attributes.uv) return;
  var X = plekken(H.geo), P = H.P.slice(0), n = H.n, V = [], i, j, q, oog = { 1: k.bot.LeftEye, '-1': k.bot.RightEye };
  for (i = 0; i < n; i++) {
    var a = X[i * 2] - MID, y = X[i * 2 + 1], z = a < 0 ? -1 : 1, b = Math.abs(a), d = [0, 0, 0], i3 = i * 3; if (b > 420 || y < -60 || y > 760) continue;
    for (j = 0; j < F.plek.length; j++) { q = F.plek[j]; var u = (b - q[0]) / q[2], v = (y - q[1]) / q[3], w = u * u + v * v; if (w > 7) continue; w = Math.exp(-w); d[0] += q[4] * w * z * Math.min(1, b / 14); d[1] += q[5] * w; d[2] += q[6] * w; }
    w = lachen(b, y); if (w > 0) { d[0] += F.lach[1] * w * z; d[1] += F.lach[0] * w; d[2] -= F.lach[2] * w; }
    P[i3] += d[0] / 1000; P[i3 + 1] += d[1] / 1000; P[i3 + 2] += d[2] / 1000;
    /* het bovenste ooglid draait rond het oog open, zo blijft het er altijd even ver vanaf */
    u = (b - 102) / 33; if (Math.abs(u) < 1 && y > 222 && y < 268.5) {
      w = Math.pow(1 - u * u, 0.8) * trap(222, 251, y) * F.lid / 57.3; var o = oog[P[i3] > 0 ? 1 : -1], e = P[i3 + 1] - o.y, f = P[i3 + 2] - o.z, c = Math.cos(w), s = Math.sin(w); P[i3 + 1] = o.y + e * c + f * s; P[i3 + 2] = o.z + f * c - e * s;
    }
    /* versie 280: het onderste ooglid komt een beetje omhoog, zoals bij iemand die lacht */
    u = (b - 102) / 40; if (Math.abs(u) < 1 && y >= 268.5 && y < 318) {
      w = Math.pow(1 - u * u, 0.8) * (1 - trap(281, 318, y)) * F.onder / 57.3; o = oog[P[i3] > 0 ? 1 : -1]; e = P[i3 + 1] - o.y; f = P[i3 + 2] - o.z; c = Math.cos(w); s = Math.sin(w); P[i3 + 1] = o.y + e * c + f * s; P[i3 + 2] = o.z + f * c - e * s;
    }
    if (Math.abs(P[i3] - H.P[i3]) + Math.abs(P[i3 + 1] - H.P[i3 + 1]) + Math.abs(P[i3 + 2] - H.P[i3 + 2]) > 2e-5) V.push(i);
  }
  /* de lippen lopen binnenin door, dat stuk ligt ergens anders op het plaatje. Het moet precies mee met de rand van de lip, anders scheurt de mond open */
  var rand = [], hy = k.bot.LeftEye.y; for (i = 0; i < n; i++) if (Math.abs(X[i * 2] - MID) < 56 && X[i * 2 + 1] > 468 && X[i * 2 + 1] < 496) rand.push(i);
  for (i = 0; i < n; i++) {
    i3 = i * 3; if (X[i * 2] - MID > -900 || Math.abs(H.P[i3]) > 0.04 || H.P[i3 + 1] > hy - 0.04 || H.P[i3 + 1] < hy - 0.11) continue;
    var som = 0, dm = 9, m = [0, 0, 0]; for (j = 0; j < rand.length; j++) { q = rand[j] * 3; w = Math.hypot(H.P[q] - H.P[i3], H.P[q + 1] - H.P[i3 + 1], H.P[q + 2] - H.P[i3 + 2]); if (w < dm) dm = w; w = w < 5e-5 ? 1e6 : Math.exp(-w * w / 3.2e-5); som += w; m[0] += (P[q] - H.P[q]) * w; m[1] += (P[q + 1] - H.P[q + 1]) * w; m[2] += (P[q + 2] - H.P[q + 2]) * w; }
    if (!som || dm > 0.03) continue; w = Math.exp(-dm * dm / 2e-4) / som; P[i3] += m[0] * w; P[i3 + 1] += m[1] * w; P[i3 + 2] += m[2] * w; V.push(i);
  }
  strijk(H, P, X, V);
  /* waar bewoog de huid, en hoeveel: ogen, wenkbrauwen, wimpers, tanden en baarden gaan mee */
  var los = k.gezicht = []; V.forEach(function (i) { los.push([H.P[i * 3], H.P[i * 3 + 1], H.P[i * 3 + 2], P[i * 3] - H.P[i * 3], P[i * 3 + 1] - H.P[i * 3 + 1], P[i * 3 + 2] - H.P[i * 3 + 2], opLip(X[i * 2] - MID, X[i * 2 + 1])]); });
  for (i = 0; i < n; i++) { var hx = H.P[i * 3]; if (H.P[i * 3 + 1] > k.bot.Head.y - 0.08 && Math.abs(hx) < 0.1 && Math.abs(P[i * 3] - hx) + Math.abs(P[i * 3 + 1] - H.P[i * 3 + 1]) + Math.abs(P[i * 3 + 2] - H.P[i * 3 + 2]) <= 2e-5) los.push([hx, H.P[i * 3 + 1], H.P[i * 3 + 2], 0, 0, 0]); }
  var oud = H.P.slice(0); H.P.set(P); H.geo.setAttribute('position', new THREE.BufferAttribute(H.P, 3)); richting(H, V, oud, X);
  M.gltf.scene.traverse(function (o) { if (!o.isSkinnedMesh || !/^(eyebrows|eyelashes|mouth|teeth|tongue|skin details)$/i.test(o.material.name || '')) return; if (/^(mouth|teeth|tongue)$/i.test(o.material.name) && o.material.color) { o.material.map = null; o.material.color.set('#1b0a08'); o.material.roughness = 1; o.material.metalness = 0; o.material.envMapIntensity = 0; } Z.mee(k, o.geometry, null, o.geometry); (k.D[o.material.name] || []).forEach(function (D) { D.P.set(o.geometry.attributes.position.array); }); });
};
/* nieuwe richting (voor het licht), enkel waar de huid bewoog. Alleen het verschil met vroeger telt, zo blijven fijne plooien zoals de mondhoek zacht */
function vlakken(H, P) {
  var m = new Map(), z = new Uint32Array(H.n), I = H.I, N = new Float32Array(H.n * 3), i, k, s, q;
  for (i = 0; i < H.n; i++) { s = (Math.round(P[i * 3] * 20000) * 7919 + Math.round(P[i * 3 + 1] * 20000)) * 7919 + Math.round(P[i * 3 + 2] * 20000); if (m.has(s)) z[i] = m.get(s); else { m.set(s, i); z[i] = i; } }
  for (i = 0; i < I.length; i += 3) {
    var a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; if (P[a + 1] < 1e-9 && P[b + 1] < 1e-9) continue;
    var ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    for (k = 0; k < 3; k++) { q = z[I[i + k]] * 3; N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
  }
  return function (i) { var s = z[i] * 3, l = Math.hypot(N[s], N[s + 1], N[s + 2]) || 1; return [N[s] / l, N[s + 1] / l, N[s + 2] / l]; };
}
function richting(H, V, oud, X) {
  var A = vlakken(H, oud), B = vlakken(H, H.P);
  V.forEach(function (i) { var a = A(i), b = B(i), x = H.N[i * 3] + b[0] - a[0], y = H.N[i * 3 + 1] + b[1] - a[1], z = H.N[i * 3 + 2] + b[2] - a[2], l = Math.hypot(x, y, z); if (l < 0.2) return; H.N[i * 3] = x / l; H.N[i * 3 + 1] = y / l; H.N[i * 3 + 2] = z / l; });
  if (X) mondhoek(H, V, X);
  H.geo.setAttribute('normal', new THREE.BufferAttribute(H.N, 3));
}
/* in de mondhoek ligt een heel klein plooitje dat als een donker haakje te zien is: het licht komt daar van de wang ernaast */
function mondhoek(H, V, X) {
  [-1, 1].forEach(function (z) {
    var g = [0, 0, 0], l; V.forEach(function (i) { var b = (X[i * 2] - MID) * z, y = X[i * 2 + 1]; if (b > 66 && b < 92 && y > 456 && y < 504) { g[0] += H.N[i * 3]; g[1] += H.N[i * 3 + 1]; g[2] += H.N[i * 3 + 2]; } });
    l = Math.hypot(g[0], g[1], g[2]); if (!l) return;
    V.forEach(function (i) { var b = ((X[i * 2] - MID) * z - 55) / 14, y = (X[i * 2 + 1] - 482) / 14, w = b * b + y * y; if (w > 4) return; w = 0.7 * Math.exp(-w * w); var a = H.N[i * 3] * (1 - w) + g[0] / l * w, c = H.N[i * 3 + 1] * (1 - w) + g[1] / l * w, d = H.N[i * 3 + 2] * (1 - w) + g[2] / l * w, m = Math.hypot(a, c, d) || 1; H.N[i * 3] = a / m; H.N[i * 3 + 1] = c / m; H.N[i * 3 + 2] = d / m; });
  });
}
/* een los stuk volgt de huid die er het dichtst bij ligt. rust = van de maten van dat bestand naar die van het lichaam (leeg = gelijk) */
Z.mee = function (k, geo, rust, zelf) {
  if (!k || !k.gezicht) return geo; var c = k.meeGez || (k.meeGez = new Map()); if (!zelf && c.has(geo)) return c.get(geo);
  var L = k.gezicht, vak = new Map(), m = 0.006, i, g = zelf || geo.clone(), p = g.attributes.position, n = p.count, uit = new Float32Array(n * 3), v = new THREE.Vector3(), d = new THREE.Vector3(), terug = rust && rust.clone().invert(), lip = rust && new Uint8Array(n), t = rust && new THREE.Matrix3().setFromMatrix4(terug);
  function sl(x, y, z) { return ((Math.floor(x / m) + 512) * 1024 + Math.floor(y / m) + 512) * 1024 + Math.floor(z / m) + 512; }
  L.forEach(function (q) { var s = sl(q[0], q[1], q[2]), l = vak.get(s); if (l) l.push(q); else vak.set(s, [q]); });
  for (i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i); uit[i * 3] = v.x; uit[i * 3 + 1] = v.y; uit[i * 3 + 2] = v.z; if (rust) v.applyMatrix4(rust);
    var dm = 9, w = [], a, b, e, dq = null; for (a = -2; a < 3; a++) for (b = -2; b < 3; b++) for (e = -2; e < 3; e++) { var l = vak.get(sl(v.x + a * m, v.y + b * m, v.z + e * m)); if (l) for (var j = 0; j < l.length; j++) { var r = Math.hypot(l[j][0] - v.x, l[j][1] - v.y, l[j][2] - v.z); if (r < dm) { dm = r; dq = l[j]; } w.push(r, l[j]); } }
    if (!w.length) continue; if (lip) lip[i] = dq[6]; var som = 0; d.set(0, 0, 0); for (j = 0; j < w.length; j += 2) { if (w[j] > dm + 0.008) continue; var f = Math.exp(-(w[j] - dm) / 0.0022); som += f; d.x += w[j + 1][3] * f; d.y += w[j + 1][4] * f; d.z += w[j + 1][5] * f; }
    d.multiplyScalar(1 / som); if (t) d.applyMatrix3(t); uit[i * 3] += d.x; uit[i * 3 + 1] += d.y; uit[i * 3 + 2] += d.z;
  }
  g.setAttribute('position', new THREE.BufferAttribute(uit, 3));
  /* versie 280: haartjes van een baard die tussen de lippen staan, gaan weg. Bij de donkere man ligt de snor onder de huid en kwamen enkel de puntjes tussen zijn lippen uit */
  if (lip && g.index) { var ia = g.index.array, ni = []; for (i = 0; i < ia.length; i += 3) { var la = lip[ia[i]], lb = lip[ia[i + 1]], lc = lip[ia[i + 2]]; if (k.donker ? la || lb || lc : Math.max(la, lb, lc) > 1 || (la && lb && lc)) continue; ni.push(ia[i], ia[i + 1], ia[i + 2]); } if (ni.length < ia.length) g.setIndex(ni); }
  if (!zelf) c.set(geo, g); return g;
};

/* ---------- het plaatje van het gezicht ----------
   glad = hoe egaal de huid (0 tot 1), lip = kleur en dekking van de lippen en hoeveel glans, mond = schaduw tussen de lippen, raak = waar de bovenlip en de onderlip elkaar raken (hoogte op het plaatje, gemeten met raak.js), blos, lijn = randje langs de wimpers, schaduw = kleur boven het oog */
var VERF = {
  m_licht: { glad: 0.9, lip: ['#c0837a', 0.62, 0.12], mond: ['#5a241c', 0.6], raak: [459, 506], blos: ['#d99c88', 0.16], lijn: ['#5a3c2e', 0.28], schaduw: ['#a5765f', 0.12], licht: 0.10, wit: 0.08 },
  m_donker: { glad: 0.9, lip: ['#74473d', 0.7, 0.07], mond: ['#1e0b07', 0.65], raak: [458, 502], blos: ['#8a5440', 0.16], lijn: ['#1c100b', 0.4], schaduw: ['#3a2219', 0.14], licht: 0.10, wit: 0.05 },
  v_licht: { glad: 0.95, lip: ['#d08a84', 0.85, 0.16], mond: ['#6a2822', 0.6], raak: [460, 506], blos: ['#e2998e', 0.5], lijn: ['#3a231b', 0.5], schaduw: ['#b0806a', 0.24], licht: 0.10, wit: 0.08 },
  v_donker: { glad: 0.92, lip: ['#87504a', 0.75, 0.08], mond: ['#260d09', 0.65], raak: [465, 502], blos: ['#95533f', 0.24], lijn: ['#140a07', 0.55], schaduw: ['#55291d', 0.26], licht: 0.12, wit: 0.05 }
};
function doek(b, h) { var c = document.createElement('canvas'); c.width = b; c.height = h; return c; }
function rgba(k, a) { var n = parseInt(k.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
/* een zachte vlek */
function vlek(c, x, y, rx, ry, kleur, a, wijze) { c.save(); c.globalCompositeOperation = wijze || 'source-over'; c.translate(x, y); c.scale(rx, ry); var g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, rgba(kleur, a)); g.addColorStop(0.45, rgba(kleur, a * 0.62)); g.addColorStop(0.75, rgba(kleur, a * 0.2)); g.addColorStop(1, rgba(kleur, 0)); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); }
/* iets tekenen met zachte randen: eerst klein, dan groot (vervagen met filter kan niet op elke iPhone) */
function zacht(c, m, teken, a, wijze) { var k = doek(Math.ceil(BR / m), Math.ceil(HO / m)), x = k.getContext('2d'); x.scale(1 / m, 1 / m); teken(x); c.save(); c.globalAlpha = a == null ? 1 : a; c.globalCompositeOperation = wijze || 'source-over'; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(k, 0, 0, k.width * m, k.height * m); c.restore(); }
function beide(c, f) { f(c); c.save(); c.translate(2 * MID, 0); c.scale(-1, 1); f(c); c.restore(); }   /* f tekent de rechterhelft van het plaatje, de linker is het spiegelbeeld */
function lippen(c, boven, onder) {
  c.beginPath();
  if (boven) { c.moveTo(MID - 53, 482); c.bezierCurveTo(MID - 42, 468, MID - 32, 444, MID - 18, 441); c.quadraticCurveTo(MID - 8, 442, MID, 447); c.quadraticCurveTo(MID + 8, 442, MID + 18, 441); c.bezierCurveTo(MID + 32, 444, MID + 42, 468, MID + 53, 482); c.lineTo(MID + 48, 485); c.lineTo(MID - 48, 485); c.closePath(); }
  if (onder) { c.moveTo(MID - 56, 484); c.bezierCurveTo(MID - 49, 508, MID - 28, 528, MID, 529); c.bezierCurveTo(MID + 28, 528, MID + 49, 508, MID + 56, 484); c.closePath(); }
  c.fill();
}
Z.kaart = function (map, id) {
  map.userData = map.userData || {}; if (map.userData.gez) return map.userData.gez;
  var im = map.image, s = (im.width || 1024) / 1024, F = VERF[id], cv = doek(BR, HO), c = cv.getContext('2d', { willReadFrequently: true });
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.save(); c.transform(0, 3, -3, 0, BR, 0); c.drawImage(im, 770 * s, 400 * s, 230 * s, 250 * s, 0, 0, 230, 250); c.restore();
  /* de ogen en lippen van het oude plaatje weg: huidkleur van vlak ernaast eroverheen */
  var d = c.getImageData(0, 0, BR, HO), p = d.data; function kl(x, y, r) { var k = [0, 0, 0], n = 0; for (var a = -r; a <= r; a += 2) for (var b = -r; b <= r; b += 2) { var o = ((y + b) * BR + x + a) * 4; k[0] += p[o]; k[1] += p[o + 1]; k[2] += p[o + 2]; n++; } return '#' + k.map(function (v) { return ('0' + Math.round(v / n).toString(16)).slice(-2); }).join(''); }
  var wang = kl(MID + 107, 330, 14), kin = kl(MID, 572, 12), voor = kl(MID, 170, 16);
  [-1, 1].forEach(function (z) { vlek(c, MID + z * 107, 262, 95, 52, wang, 1); vlek(c, MID + z * 107, 262, 80, 40, wang, 1); vlek(c, MID + z * 50, 300, 34, 60, wang, 0.6); });
  vlek(c, MID, 486, 100, 72, kin, 1); vlek(c, MID, 486, 84, 58, kin, 1); vlek(c, MID, 425, 40, 26, kin, 0.5);
  /* egale huid: vlekken weg, fijne tekening blijft een beetje */
  var kn = doek(47, 43), kc = kn.getContext('2d'), gr = doek(BR, HO), gc = gr.getContext('2d', { willReadFrequently: true }); kc.imageSmoothingQuality = 'high'; var hv = doek(188, 172), hc = hv.getContext('2d'); hc.imageSmoothingQuality = 'high'; hc.drawImage(cv, 0, 0, 188, 172); kc.drawImage(hv, 0, 0, 47, 43); gc.imageSmoothingQuality = 'high'; gc.drawImage(kn, 0, 0, BR, HO);
  d = c.getImageData(0, 0, BR, HO); p = d.data; var g = gc.getImageData(0, 0, BR, HO).data, x, y, o = 0;
  for (y = 0; y < HO; y++) for (x = 0; x < BR; x++, o += 4) { var u = (x - MID) / 330, v = (y - 350) / (y < 350 ? 285 : 345), w = F.glad * (1 - trap(0.6, 1, u * u + v * v)), nx = Math.abs(Math.abs(x - MID) - 24) / 26, ny = (y - 389) / 20; w *= trap(0.5, 1.3, nx * nx + ny * ny); if (w > 0) { p[o] += (g[o] - p[o]) * w; p[o + 1] += (g[o + 1] - p[o + 1]) * w; p[o + 2] += (g[o + 2] - p[o + 2]) * w; } }
  c.putImageData(d, 0, 0);
  /* licht en kleur: blos op de wangen, licht op neusbrug, jukbeen en onder het oog */
  [-1, 1].forEach(function (z) { vlek(c, MID + z * 135, 385, 90, 62, F.blos[0], F.blos[1]); vlek(c, MID + z * 95, 305, 58, 26, '#fff2e4', F.licht * 0.8); vlek(c, MID + z * 150, 345, 60, 34, '#fff2e4', F.licht * 0.6); vlek(c, MID + z * 110, 228, 52, 20, '#fff2e4', F.licht); });
  vlek(c, MID, 300, 13, 90, '#fff2e4', F.licht); vlek(c, MID, 150, 90, 60, '#fff2e4', F.licht * 0.4);
  /* oogleden: tint boven het oog, plooi, en een lijn langs de wimpers */
  beide(c, function (c) {
    zacht(c, 5, function (x) { x.fillStyle = F.schaduw[0]; x.beginPath(); x.ellipse(MID + 106, 246, 46, 17, 0, 0, 7); x.fill(); }, F.schaduw[1]);
    zacht(c, 3, function (x) { x.strokeStyle = F.schaduw[0]; x.lineWidth = 3.4; x.beginPath(); x.moveTo(MID + 66, 252); x.quadraticCurveTo(MID + 104, 229, MID + 142, 252); x.stroke(); }, 0.4);
    zacht(c, 2, function (x) { x.strokeStyle = F.lijn[0]; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(MID + 78, 262); x.quadraticCurveTo(MID + 104, 248, MID + 131, 263); x.stroke(); }, F.lijn[1]);
    zacht(c, 2.5, function (x) { x.strokeStyle = F.lijn[0]; x.lineWidth = 3; x.beginPath(); x.moveTo(MID + 84, 276); x.quadraticCurveTo(MID + 108, 283, MID + 130, 271); x.stroke(); }, F.lijn[1] * 0.4);
  });
  /* lippen */
  zacht(c, 5, function (x) { x.fillStyle = F.lip[0]; lippen(x, 1, 1); }, F.lip[1] * 0.55); zacht(c, 3, function (x) { x.fillStyle = F.lip[0]; lippen(x, 1, 1); }, F.lip[1] * 0.6);
  vlek(c, MID, 451, 34, 8, '#ffeadf', 0.1); vlek(c, MID, 517, 30, 9, '#ffe6dc', F.lip[2]); vlek(c, MID, 541, 40, 10, '#5a2a1c', 0.12);
  /* waar de lippen elkaar raken (raak: hoogte van de rand van bovenlip en onderlip) ligt een zachte schaduw, die in de mondhoek uitloopt */
  var ho = F.raak[0] + 1, la = F.raak[1] - 1;
  zacht(c, 3, function (x) { x.fillStyle = F.mond[0]; x.beginPath(); x.moveTo(MID - 54, 482); x.bezierCurveTo(MID - 40, 472, MID - 24, ho, MID, ho); x.bezierCurveTo(MID + 24, ho, MID + 40, 472, MID + 54, 482); x.bezierCurveTo(MID + 40, 496, MID + 24, la, MID, la); x.bezierCurveTo(MID - 24, la, MID - 40, 496, MID - 54, 482); x.closePath(); x.fill(); }, F.mond[1]);
  [-1, 1].forEach(function (z) { vlek(c, MID + z * 54, 487, 17, 11, F.mond[0], F.mond[1] * 0.55); });
  var t = new THREE.CanvasTexture(cv); t.flipY = false; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; map.userData.gez = t; return t;
};
var GLANS = { m_licht: 0.86, m_donker: 0.9, v_licht: 0.84, v_donker: 0.86 };   /* hoe mat de huid is */
/* de huid krijgt dat plaatje erbij in de tekening zelf: de rest van het lichaam blijft zoals het is */
Z.huid = function (m, id) {
  if (!m.map || !m.map.image || !VERF[id] || m.userData.gez) return; var u = m.userData.gez = { value: Z.kaart(m.map, id) }, raak = { value: new THREE.Vector2(VERF[id].raak[0], VERF[id].raak[1]) }, oud = m.onBeforeCompile, sl = m.customProgramCacheKey();
  m.roughness = GLANS[id];
  m.onBeforeCompile = function (s, r) {
    oud.call(m, s, r); s.uniforms.uGez = u; s.uniforms.uLip = raak;
    /* het spel toont licht zonder correctie voor het scherm: schaduw op huid wordt daardoor snel hard en rood. Enkel de huid krijgt een zachtere overgang */
    s.fragmentShader = s.fragmentShader.replace('#include <output_fragment>', '#include <output_fragment>\ngl_FragColor.rgb = pow(max(gl_FragColor.rgb, vec3(0.)), vec3(.8, .78, .76)); gl_FragColor.rgb *= 1.2 / (1. + .4 * gl_FragColor.rgb);');
    /* de rand van de onderlip ligt in de schaduw van de bovenlip: anders blinkt daar een wit streepje */
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= lipg; reflectedLight.indirectSpecular *= lipg; reflectedLight.directDiffuse *= .35 + .65 * lipd; reflectedLight.indirectDiffuse *= .5 + .5 * lipd;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGez; uniform vec2 uLip;').replace('#include <map_fragment>', ['vec4 hk = texture2D(map, vUv); vec2 gp = vec2((.634766 - vUv.y) * 4.096, (vUv.x - .751953) * 4.452174);',
      'float gr = smoothstep(0., .08, gp.x) * smoothstep(1., .92, gp.x) * smoothstep(0., .08, gp.y) * smoothstep(1., .92, gp.y);', /* tussen de lippen en binnenin de mond komt geen licht, ook geen glans */
      'vec2 lq = vec2(abs(gp.x * 750. - 362.), gp.y * 690.); float lk = min(1., lq.x * lq.x / 2700.), lb = mix(uLip.x, 475., lk), lo = mix(uLip.y, 493., lk);',
      'float lz = smoothstep(lb - 6., lb + 2., lq.y) * (1. - smoothstep(lo - 2., lo + 6., lq.y)), lin = 1. - step(.951, vUv.y) * step(.764, vUv.x) * step(vUv.x, .918), lipd = (1. - (1. - smoothstep(50., 64., lq.x)) * lz) * lin, lipg = (1. - (1. - smoothstep(62., 78., lq.x)) * lz) * lin;',
      'hk.rgb = mix(hk.rgb, texture2D(uGez, gp).rgb, gr); diffuseColor *= hk;'].join('\n'));
  };
  m.customProgramCacheKey = function () { return 'gz' + (/broekje/.test(sl) ? sl : ''); }; m.needsUpdate = true;
};
Z.lid = function (kant) { return [(226 / 3 + 770) / 1024, (650 - (MID + kant * 107) / 3) / 1024]; };   /* huidkleur voor het knipperende ooglid: net onder de wenkbrauw */
Z.wissel = function (m, id) { if (m.userData.gez && m.map && m.map.image) m.userData.gez.value = Z.kaart(m.map, id); };   /* een ander plaatje voor de huid (kaal) */

/* ---------- de ogen ---------- */
var IRIS = { m_licht: ['#7c5a3a', '#b48c5e', '#2c1a0d', 'rgba(238,230,224,.42)'], m_donker: ['#4a2c18', '#7a4d2e', '#170a03', 'rgba(206,194,184,.4)'], v_licht: ['#668c68', '#b5aa6c', '#1c2c22', 'rgba(238,230,224,.42)'], v_donker: ['#4f301c', '#825434', '#1a0b04', 'rgba(206,194,184,.4)'] };
Z.oog = function (m, id) {
  var map = m.map, K = IRIS[id]; if (!map || !map.image || !K) return; map.userData = map.userData || {}; if (!map.userData.oog) {
    var im = map.image, W = im.width, cv = doek(W, W), c = cv.getContext('2d'), i;
    c.drawImage(im, 0, 0, W, W); c.fillStyle = K[3]; c.fillRect(0, 0, W, W);
    [[361, 152], [149, 361]].forEach(function (p) {   /* de twee irissen staan bij alle vier de spelers op dezelfde plek */
      var x = p[0] / 512 * W, y = p[1] / 512 * W, ux = 0, uy = -1, r = W * 0.137, g = c.createRadialGradient(x, y, 0, x, y, r), q; g.addColorStop(0, K[1]); g.addColorStop(0.45, K[1]); g.addColorStop(0.72, K[0]); g.addColorStop(0.9, K[2]); g.addColorStop(1, rgba(K[2], 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      c.lineWidth = W / 512; for (i = 0; i < 90; i++) { q = i / 90 * 6.283; var a = 0.35 + 0.1 * Math.sin(i * 7.3), f = 0.74 + 0.12 * Math.sin(i * 12.7); c.strokeStyle = i % 2 ? 'rgba(255,240,210,.16)' : rgba(K[2], 0.28); c.beginPath(); c.moveTo(x + Math.cos(q) * r * a, y + Math.sin(q) * r * a); c.lineTo(x + Math.cos(q) * r * f, y + Math.sin(q) * r * f); c.stroke(); }
      c.fillStyle = '#070505'; c.beginPath(); c.arc(x, y, r * 0.37, 0, 7); c.fill();
      /* boven donkerder (schaduw van het ooglid), onder lichter, en een lichtpuntje */
      g = c.createLinearGradient(x + ux * r, y + uy * r, x - ux * r, y - uy * r); g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(255,235,200,.16)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 0.95, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,.92)'; c.beginPath(); c.arc(x + ux * r * 0.34 - uy * r * 0.26, y + uy * r * 0.34 + ux * r * 0.26, r * 0.2, 0, 7); c.fill();
    });
    var t = new THREE.CanvasTexture(cv); t.flipY = map.flipY; t.encoding = map.encoding; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.anisotropy = 4; map.userData.oog = t;
  }
  m.map = map.userData.oog; m.emissive.set('#ffffff'); m.emissiveMap = m.map; m.emissiveIntensity = VERF[id].wit; m.needsUpdate = true;
};
})();
