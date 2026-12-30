/* SwingLab: het gezicht van de 3D-spelers (versie 279).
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
   lid = hoeveel graden het bovenste ooglid verder open gaat. plek = [afstand tot het midden, hoogte op het plaatje, breed, hoog, opzij, omhoog, naar voren (mm)], links en rechts gelijk */
var VORM = {
  m_licht: { lid: 8.5, plek: [
    [50, 205, 34, 22, 0, 2.2, -0.6], [115, 200, 40, 24, 0, 1.4, -0.8],          /* wenkbrauwen: binnenkant hoger, minder zwaar */
    [130, 266, 12, 10, 0, 0.8, 0],                                              /* buitenste ooghoek */
    [54, 482, 26, 20, 0.8, 3.2, -0.2], [86, 466, 30, 26, 0.6, 1.4, 0.8],        /* mondhoeken */
    [100, 385, 40, 34, 0.8, 1.0, 1.6],                                          /* jukbeenderen */
    [40, 382, 14, 16, -1.6, 0.4, 0], [0, 368, 20, 16, 0, 1.4, -1.6], [0, 300, 14, 40, 0, 0, 1.2],   /* neus: smaller, puntje hoger, brug iets hoger */
    [0, 515, 34, 12, 0, 0, 0.8], [0, 605, 40, 26, 0, 0, 1.6], [70, 600, 34, 26, 1.0, 0, 0.8], [215, 560, 46, 50, 1.6, 0, 0] ] },   /* onderlip, kin, kaak */
  m_donker: { lid: 5.5, plek: [
    [50, 205, 34, 22, 0, 2.2, -0.6], [115, 200, 40, 24, 0, 1.4, -0.6],
    [130, 266, 12, 10, 0, 0.8, 0],
    [54, 482, 26, 20, 0.8, 3.0, -0.2], [86, 466, 30, 26, 0.6, 1.4, 0.8],
    [100, 385, 40, 34, 0.8, 1.0, 1.6],
    [40, 382, 14, 16, -1.4, 0.4, 0], [0, 300, 14, 40, 0, 0, 1.0],
    [0, 605, 40, 26, 0, 0, 1.6], [215, 560, 46, 50, 1.4, 0, 0] ] },
  v_licht: { lid: 6.5, plek: [
    [50, 205, 34, 22, 0, 2.0, -0.4], [115, 200, 40, 24, 0, 1.8, -0.4],
    [130, 266, 12, 10, 0.4, 1.4, 0],
    [54, 482, 26, 20, 0.8, 3.2, -0.2], [86, 466, 30, 26, 0.6, 1.4, 1.0],
    [105, 385, 40, 34, 0.6, 1.4, 2.0],
    [40, 382, 14, 16, -1.8, 0.6, -0.4], [0, 368, 20, 16, 0, 2.0, -2.4],
    [0, 452, 30, 10, 0, 0.4, 0.9], [0, 515, 34, 12, 0, 0, 1.2],
    [150, 560, 50, 45, -2.6, 0, 0], [230, 540, 50, 60, -2.4, 0, 0], [0, 610, 30, 24, 0, 0, 0.8] ] },
  v_donker: { lid: 6, plek: [
    [50, 205, 34, 22, 0, 2.2, -0.4], [115, 200, 40, 24, 0, 1.8, -0.4],
    [130, 266, 12, 10, 0.4, 1.4, 0],
    [54, 482, 26, 20, 1.0, 3.2, -0.2], [86, 466, 30, 26, 0.6, 1.4, 1.0],
    [105, 385, 40, 34, 0.6, 1.4, 2.0],
    [40, 382, 14, 16, -1.6, 0.4, -0.2], [0, 368, 20, 16, 0, 1.0, -0.8],
    [150, 560, 50, 45, -2.2, 0, 0], [230, 540, 50, 60, -2.0, 0, 0], [0, 610, 30, 24, 0, 0, 0.8] ] }
};
function plekken(g) { var u = g.attributes.uv, n = u.count, R = new Float32Array(n * 2), i; for (i = 0; i < n; i++) { R[i * 2] = (650 - u.getY(i) * 1024) * 3; R[i * 2 + 1] = (u.getX(i) * 1024 - 770) * 3; } return R; }
Z.vorm = function (k, M) {
  var F = VORM[M.id], H = k.huid; if (!F || !H || !H.geo.attributes.uv) return;
  var X = plekken(H.geo), P = H.P.slice(0), n = H.n, V = [], i, j, q, oog = { 1: k.bot.LeftEye, '-1': k.bot.RightEye };
  for (i = 0; i < n; i++) {
    var a = X[i * 2] - MID, y = X[i * 2 + 1], z = a < 0 ? -1 : 1, b = Math.abs(a), d = [0, 0, 0], i3 = i * 3; if (b > 420 || y < -60 || y > 760) continue;
    for (j = 0; j < F.plek.length; j++) { q = F.plek[j]; var u = (b - q[0]) / q[2], v = (y - q[1]) / q[3], w = u * u + v * v; if (w > 7) continue; w = Math.exp(-w); d[0] += q[4] * w * z * Math.min(1, b / 14); d[1] += q[5] * w; d[2] += q[6] * w; }
    P[i3] += d[0] / 1000; P[i3 + 1] += d[1] / 1000; P[i3 + 2] += d[2] / 1000;
    /* het bovenste ooglid draait rond het oog open, zo blijft het er altijd even ver vanaf */
    u = (b - 102) / 33; if (Math.abs(u) < 1 && y > 222 && y < 268.5) {
      w = Math.pow(1 - u * u, 0.8) * trap(222, 251, y) * F.lid / 57.3; var o = oog[P[i3] > 0 ? 1 : -1], e = P[i3 + 1] - o.y, f = P[i3 + 2] - o.z, c = Math.cos(w), s = Math.sin(w); P[i3 + 1] = o.y + e * c + f * s; P[i3 + 2] = o.z + f * c - e * s;
    }
    if (Math.abs(P[i3] - H.P[i3]) + Math.abs(P[i3 + 1] - H.P[i3 + 1]) + Math.abs(P[i3 + 2] - H.P[i3 + 2]) > 2e-5) V.push(i);
  }
  /* waar bewoog de huid, en hoeveel: ogen, wenkbrauwen, wimpers, tanden en baarden gaan mee */
  var los = k.gezicht = []; V.forEach(function (i) { los.push([H.P[i * 3], H.P[i * 3 + 1], H.P[i * 3 + 2], P[i * 3] - H.P[i * 3], P[i * 3 + 1] - H.P[i * 3 + 1], P[i * 3 + 2] - H.P[i * 3 + 2]]); });
  for (i = 0; i < n; i++) { var hx = H.P[i * 3]; if (H.P[i * 3 + 1] > k.bot.Head.y - 0.08 && Math.abs(hx) < 0.1 && Math.abs(P[i * 3] - hx) + Math.abs(P[i * 3 + 1] - H.P[i * 3 + 1]) + Math.abs(P[i * 3 + 2] - H.P[i * 3 + 2]) <= 2e-5) los.push([hx, H.P[i * 3 + 1], H.P[i * 3 + 2], 0, 0, 0]); }
  H.P.set(P); H.geo.setAttribute('position', new THREE.BufferAttribute(H.P, 3)); richting(H, V);
  M.gltf.scene.traverse(function (o) { if (!o.isSkinnedMesh || !/^(eyebrows|eyelashes|mouth|teeth|tongue|skin details)$/i.test(o.material.name || '')) return; Z.mee(k, o.geometry, null, o.geometry); (k.D[o.material.name] || []).forEach(function (D) { D.P.set(o.geometry.attributes.position.array); }); });
};
/* nieuwe richting (voor het licht), enkel waar de huid bewoog */
function richting(H, V) {
  var zelf = new Uint8Array(H.n), m = new Map(), z = new Uint32Array(H.n), I = H.I, P = H.P, N = new Float32Array(H.n * 3), i, k, s; V.forEach(function (i) { zelf[i] = 1; });
  for (i = 0; i < H.n; i++) { s = (Math.round(P[i * 3] * 20000) * 7919 + Math.round(P[i * 3 + 1] * 20000)) * 7919 + Math.round(P[i * 3 + 2] * 20000); if (m.has(s)) z[i] = m.get(s); else { m.set(s, i); z[i] = i; } }
  for (i = 0; i < I.length; i += 3) {
    var a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; if (P[a + 1] < 1e-9 && P[b + 1] < 1e-9) continue;
    var ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    for (k = 0; k < 3; k++) { var q = z[I[i + k]] * 3; N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
  }
  for (i = 0; i < H.n; i++) if (zelf[i]) { s = z[i] * 3; var l = Math.hypot(N[s], N[s + 1], N[s + 2]); if (!l) continue; H.N[i * 3] = N[s] / l; H.N[i * 3 + 1] = N[s + 1] / l; H.N[i * 3 + 2] = N[s + 2] / l; }
  H.geo.setAttribute('normal', new THREE.BufferAttribute(H.N, 3));
}
/* een los stuk volgt de huid die er het dichtst bij ligt. rust = van de maten van dat bestand naar die van het lichaam (leeg = gelijk) */
Z.mee = function (k, geo, rust, zelf) {
  if (!k || !k.gezicht) return geo; var c = k.meeGez || (k.meeGez = new Map()); if (!zelf && c.has(geo)) return c.get(geo);
  var L = k.gezicht, vak = new Map(), m = 0.006, i, g = zelf || geo.clone(), p = g.attributes.position, n = p.count, uit = new Float32Array(n * 3), v = new THREE.Vector3(), d = new THREE.Vector3(), terug = rust && rust.clone().invert(), t = rust && new THREE.Matrix3().setFromMatrix4(terug);
  function sl(x, y, z) { return ((Math.floor(x / m) + 512) * 1024 + Math.floor(y / m) + 512) * 1024 + Math.floor(z / m) + 512; }
  L.forEach(function (q) { var s = sl(q[0], q[1], q[2]), l = vak.get(s); if (l) l.push(q); else vak.set(s, [q]); });
  for (i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i); uit[i * 3] = v.x; uit[i * 3 + 1] = v.y; uit[i * 3 + 2] = v.z; if (rust) v.applyMatrix4(rust);
    var dm = 9, w = [], a, b, e; for (a = -2; a < 3; a++) for (b = -2; b < 3; b++) for (e = -2; e < 3; e++) { var l = vak.get(sl(v.x + a * m, v.y + b * m, v.z + e * m)); if (l) for (var j = 0; j < l.length; j++) { var r = Math.hypot(l[j][0] - v.x, l[j][1] - v.y, l[j][2] - v.z); if (r < dm) dm = r; w.push(r, l[j]); } }
    if (!w.length) continue; var som = 0; d.set(0, 0, 0); for (j = 0; j < w.length; j += 2) { if (w[j] > dm + 0.008) continue; var f = Math.exp(-(w[j] - dm) / 0.0022); som += f; d.x += w[j + 1][3] * f; d.y += w[j + 1][4] * f; d.z += w[j + 1][5] * f; }
    d.multiplyScalar(1 / som); if (t) d.applyMatrix3(t); uit[i * 3] += d.x; uit[i * 3 + 1] += d.y; uit[i * 3 + 2] += d.z;
  }
  g.setAttribute('position', new THREE.BufferAttribute(uit, 3)); if (!zelf) c.set(geo, g); return g;
};

/* ---------- het plaatje van het gezicht ----------
   glad = hoe egaal de huid (0 tot 1), lip = kleur en dekking van de lippen, blos, lijn = randje langs de wimpers, schaduw = kleur boven het oog */
var VERF = {
  m_licht: { glad: 0.9, lip: ['#bd857a', 0.6], blos: ['#d99c88', 0.16], lijn: ['#5a3c2e', 0.4], schaduw: ['#a5765f', 0.12], licht: 0.10, wit: 0.10 },
  m_donker: { glad: 0.9, lip: ['#7a5046', 0.65], blos: ['#8a5440', 0.16], lijn: ['#1c100b', 0.5], schaduw: ['#3a2219', 0.14], licht: 0.10, wit: 0.05 },
  v_licht: { glad: 0.95, lip: ['#d98f88', 0.85], blos: ['#e2998e', 0.5], lijn: ['#3a231b', 0.7], schaduw: ['#b0806a', 0.24], licht: 0.10, wit: 0.10 },
  v_donker: { glad: 0.92, lip: ['#94595a', 0.75], blos: ['#95533f', 0.24], lijn: ['#140a07', 0.75], schaduw: ['#55291d', 0.26], licht: 0.12, wit: 0.06 }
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
  if (boven) { c.moveTo(MID - 56, 479); c.bezierCurveTo(MID - 44, 464, MID - 32, 442, MID - 19, 440); c.quadraticCurveTo(MID - 8, 441, MID, 447); c.quadraticCurveTo(MID + 8, 441, MID + 19, 440); c.bezierCurveTo(MID + 32, 442, MID + 44, 464, MID + 56, 479); c.lineTo(MID + 48, 484); c.lineTo(MID - 48, 484); c.closePath(); }
  if (onder) { c.moveTo(MID - 54, 482); c.bezierCurveTo(MID - 44, 510, MID - 26, 531, MID, 532); c.bezierCurveTo(MID + 26, 531, MID + 44, 510, MID + 54, 482); c.closePath(); }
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
  [-1, 1].forEach(function (z) { vlek(c, MID + z * 135, 385, 90, 62, F.blos[0], F.blos[1]); vlek(c, MID + z * 95, 305, 58, 26, '#fff2e4', F.licht * 0.8); vlek(c, MID + z * 150, 345, 60, 34, '#fff2e4', F.licht * 0.6); });
  vlek(c, MID, 300, 13, 90, '#fff2e4', F.licht); vlek(c, MID, 150, 90, 60, '#fff2e4', F.licht * 0.4);
  /* oogleden: tint boven het oog, plooi, en een lijn langs de wimpers */
  beide(c, function (c) {
    zacht(c, 5, function (x) { x.fillStyle = F.schaduw[0]; x.beginPath(); x.ellipse(MID + 106, 246, 46, 17, 0, 0, 7); x.fill(); }, F.schaduw[1]);
    zacht(c, 3, function (x) { x.strokeStyle = F.schaduw[0]; x.lineWidth = 3.4; x.beginPath(); x.moveTo(MID + 66, 252); x.quadraticCurveTo(MID + 104, 229, MID + 142, 252); x.stroke(); }, 0.4);
    zacht(c, 2, function (x) { x.strokeStyle = F.lijn[0]; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(MID + 78, 262); x.quadraticCurveTo(MID + 104, 248, MID + 131, 263); x.stroke(); }, F.lijn[1]);
    zacht(c, 2.5, function (x) { x.strokeStyle = F.lijn[0]; x.lineWidth = 3; x.beginPath(); x.moveTo(MID + 84, 276); x.quadraticCurveTo(MID + 108, 283, MID + 130, 271); x.stroke(); }, F.lijn[1] * 0.4);
  });
  /* lippen */
  zacht(c, 2.5, function (x) { x.fillStyle = F.lip[0]; lippen(x, 1, 1); }, F.lip[1]);

  zacht(c, 2, function (x) { x.strokeStyle = '#2a0a08'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(MID - 50, 481); x.quadraticCurveTo(MID, 484, MID + 50, 481); x.stroke(); }, 0.35);
  vlek(c, MID, 513, 30, 9, '#ffe6dc', 0.2); vlek(c, MID, 540, 40, 10, '#5a2a1c', 0.12);
  var t = new THREE.CanvasTexture(cv); t.flipY = false; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; map.userData.gez = t; return t;
};
var GLANS = { m_licht: 0.86, m_donker: 0.9, v_licht: 0.84, v_donker: 0.86 };   /* hoe mat de huid is */
/* de huid krijgt dat plaatje erbij in de tekening zelf: de rest van het lichaam blijft zoals het is */
Z.huid = function (m, id) {
  if (!m.map || !m.map.image || !VERF[id] || m.userData.gez) return; var u = m.userData.gez = { value: Z.kaart(m.map, id) }, oud = m.onBeforeCompile, sl = m.customProgramCacheKey();
  m.roughness = GLANS[id];
  m.onBeforeCompile = function (s, r) {
    oud.call(m, s, r); s.uniforms.uGez = u;
    /* het spel toont licht zonder correctie voor het scherm: schaduw op huid wordt daardoor snel hard en rood. Enkel de huid krijgt een zachtere overgang */
    s.fragmentShader = s.fragmentShader.replace('#include <output_fragment>', '#include <output_fragment>\ngl_FragColor.rgb = pow(max(gl_FragColor.rgb, vec3(0.)), vec3(.8, .78, .76)); gl_FragColor.rgb *= 1.2 / (1. + .4 * gl_FragColor.rgb);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGez;').replace('#include <map_fragment>', ['vec4 hk = texture2D(map, vUv); vec2 gp = vec2((.634766 - vUv.y) * 4.096, (vUv.x - .751953) * 4.452174);',
      'float gr = smoothstep(0., .08, gp.x) * smoothstep(1., .92, gp.x) * smoothstep(0., .08, gp.y) * smoothstep(1., .92, gp.y);', 'hk.rgb = mix(hk.rgb, texture2D(uGez, gp).rgb, gr); diffuseColor *= hk;'].join('\n'));
  };
  m.customProgramCacheKey = function () { return 'gz' + (/broekje/.test(sl) ? sl : ''); }; m.needsUpdate = true;
};
Z.lid = function (kant) { return [(226 / 3 + 770) / 1024, (650 - (MID + kant * 107) / 3) / 1024]; };   /* huidkleur voor het knipperende ooglid: net onder de wenkbrauw */
Z.wissel = function (m, id) { if (m.userData.gez && m.map && m.map.image) m.userData.gez.value = Z.kaart(m.map, id); };   /* een ander plaatje voor de huid (kaal) */

/* ---------- de ogen ---------- */
var IRIS = { m_licht: ['#7d5a34', '#b98d55', '#2c1a0d', 'rgba(250,247,243,.5)'], m_donker: ['#54300f', '#93592a', '#170a03', 'rgba(226,216,206,.4)'], v_licht: ['#587c5a', '#a79a5c', '#1c2c22', 'rgba(250,247,243,.5)'], v_donker: ['#5e3414', '#a0632f', '#1a0b04', 'rgba(226,216,206,.4)'] };
Z.oog = function (m, id) {
  var map = m.map, K = IRIS[id]; if (!map || !map.image || !K) return; map.userData = map.userData || {}; if (!map.userData.oog) {
    var im = map.image, W = im.width, cv = doek(W, W), c = cv.getContext('2d'), i;
    c.drawImage(im, 0, 0, W, W); c.fillStyle = K[3]; c.fillRect(0, 0, W, W);
    [[361, 152], [149, 361]].forEach(function (p) {   /* de twee irissen staan bij alle vier de spelers op dezelfde plek */
      var x = p[0] / 512 * W, y = p[1] / 512 * W, ux = 0, uy = -1, r = W * 0.125, g = c.createRadialGradient(x, y, 0, x, y, r), q; g.addColorStop(0, K[1]); g.addColorStop(0.45, K[1]); g.addColorStop(0.72, K[0]); g.addColorStop(0.9, K[2]); g.addColorStop(1, rgba(K[2], 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      c.lineWidth = W / 512; for (i = 0; i < 90; i++) { q = i / 90 * 6.283; var a = 0.35 + 0.1 * Math.sin(i * 7.3), f = 0.74 + 0.12 * Math.sin(i * 12.7); c.strokeStyle = i % 2 ? 'rgba(255,240,210,.16)' : rgba(K[2], 0.28); c.beginPath(); c.moveTo(x + Math.cos(q) * r * a, y + Math.sin(q) * r * a); c.lineTo(x + Math.cos(q) * r * f, y + Math.sin(q) * r * f); c.stroke(); }
      c.fillStyle = '#070505'; c.beginPath(); c.arc(x, y, r * 0.36, 0, 7); c.fill();
      /* boven donkerder (schaduw van het ooglid), onder lichter, en een lichtpuntje */
      g = c.createLinearGradient(x + ux * r, y + uy * r, x - ux * r, y - uy * r); g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(255,235,200,.16)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 0.95, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,.92)'; c.beginPath(); c.arc(x + ux * r * 0.34 - uy * r * 0.26, y + uy * r * 0.34 + ux * r * 0.26, r * 0.15, 0, 7); c.fill();
    });
    var t = new THREE.CanvasTexture(cv); t.flipY = map.flipY; t.encoding = map.encoding; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.anisotropy = 4; map.userData.oog = t;
  }
  m.map = map.userData.oog; m.emissive.set('#ffffff'); m.emissiveMap = m.map; m.emissiveIntensity = VERF[id].wit; m.needsUpdate = true;
};
})();
