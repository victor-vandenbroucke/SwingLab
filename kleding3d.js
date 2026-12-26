/* SwingLab: kleding en extra's van de 3D-spelers (versie 146).
   Alles rekent in de rusthouding van het model (de "bindhouding"): meter, x = links van de speler, y = omhoog, z = vooruit.
   - SwingKleding.meet(M)            meet een spelersmodel op en maakt de pasvorm netjes (schouders, bandjes, tailleband, neus van de schoen)
   - SwingKleding.stof(m, soort)     geeft een stof een patroon dat rond het lichaam loopt; daarna patroon(m, {...})
   - SwingKleding.kleed(H, av, ...)  hangt hoeden, brillen, sieraden, polsbanden en sokken aan een speler
   Alles komt uit de echte maten van het hoofd en het lichaam, zodat niets zweeft of door de huid steekt. */
(function () {
'use strict';
var K = window.SwingKleding = {}, T = null;
function v3(x, y, z) { return new T.Vector3(x, y, z); }
function klem(x, a, b) { return x < a ? a : x > b ? b : x; }
function trap(a, b, x) { x = klem((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
function kort(b) { return b.name.replace(/^mixamorig\d*[:_]?/, ''); }

/* ---------- opmeten ---------- */
function lees(o) {
  var g = o.geometry, pa = g.attributes.position, na = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = pa.count, i, k;
  var D = { o: o, geo: g, naam: o.material.name || '', n: n, P: new Float32Array(n * 3), N: new Float32Array(n * 3), I: g.index ? g.index.array : null, B: new Uint16Array(n * 4), W: new Float32Array(n * 4) };
  var get = ['getX', 'getY', 'getZ', 'getW'];
  for (i = 0; i < n; i++) {
    D.P[i * 3] = pa.getX(i); D.P[i * 3 + 1] = pa.getY(i); D.P[i * 3 + 2] = pa.getZ(i); D.N[i * 3] = na.getX(i); D.N[i * 3 + 1] = na.getY(i); D.N[i * 3 + 2] = na.getZ(i);
    for (k = 0; k < 4; k++) { D.B[i * 4 + k] = si[get[k]](i); D.W[i * 4 + k] = sw[get[k]](i); }
  }
  return D;
}
/* punten opzoeken in vakjes van 2 cm */
function rooster(P, n, maat) {
  var R = new Map(), i, s, l; maat = maat || 0.02;   /* sleutel = een getal in plaats van tekst: veel vlugger */
  for (i = 0; i < n; i++) { s = ((Math.floor(P[i * 3] / maat) + 512) * 1024 + Math.floor(P[i * 3 + 1] / maat) + 512) * 1024 + Math.floor(P[i * 3 + 2] / maat) + 512; l = R.get(s); if (l) l.push(i); else R.set(s, [i]); }
  return function (x, y, z, r, f) {
    var a = Math.floor(x / maat), b = Math.floor(y / maat), c = Math.floor(z / maat), q = Math.ceil(r / maat);
    for (var i = -q; i <= q; i++) for (var j = -q; j <= q; j++) for (var k = -q; k <= q; k++) { var l = R.get(((a + i + 512) * 1024 + b + j + 512) * 1024 + c + k + 512); if (l) for (var m = 0; m < l.length; m++) f(l[m]); }
  };
}
/* de huid onder een punt: gewogen gemiddelde van wat dichtbij ligt, geeft [plek, richting] */
function huidBij(H, x, y, z) {
  var r = 0.03, s = null;
  while (r < 0.13) {
    var som = 0, q = [0, 0, 0, 0, 0, 0], dm = 9;
    H.zoek(x, y, z, r, function (i) { var a = H.P[i * 3] - x, b = H.P[i * 3 + 1] - y, c = H.P[i * 3 + 2] - z; dm = Math.min(dm, Math.sqrt(a * a + b * b + c * c)); });
    if (dm < r) {
      H.zoek(x, y, z, r, function (i) {
        var a = H.P[i * 3] - x, b = H.P[i * 3 + 1] - y, c = H.P[i * 3 + 2] - z, d = Math.sqrt(a * a + b * b + c * c); if (d > dm + 0.02) return;
        var w = Math.exp(-(d - dm) / 0.006); som += w; for (var k = 0; k < 3; k++) { q[k] += H.P[i * 3 + k] * w; q[k + 3] += H.N[i * 3 + k] * w; }
      });
      s = q.map(function (v) { return v / som; }); var l = Math.hypot(s[3], s[4], s[5]) || 1; s[3] /= l; s[4] /= l; s[5] /= l; return s;
    }
    r += 0.03;
  }
  return null;
}
/* punten op dezelfde plek horen samen (naden in de textuur) */
function samen(D) {
  if (D.zelfde) return D.zelfde; var m = {}, uit = new Uint32Array(D.n);
  for (var i = 0; i < D.n; i++) { var s = Math.round(D.P[i * 3] * 5000) + ',' + Math.round(D.P[i * 3 + 1] * 5000) + ',' + Math.round(D.P[i * 3 + 2] * 5000); if (m[s] == null) m[s] = i; uit[i] = m[s]; }
  return (D.zelfde = uit);
}
function normalen(D) {
  var z = samen(D), N = new Float32Array(D.n * 3), I = D.I, P = D.P, i, k;
  for (i = 0; i < I.length; i += 3) {
    var a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
    var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    for (k = 0; k < 3; k++) { var q = z[I[i + k]] * 3; N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
  }
  for (i = 0; i < D.n; i++) { var s = z[i] * 3, l = Math.hypot(N[s], N[s + 1], N[s + 2]) || 1; D.N[i * 3] = N[s] / l; D.N[i * 3 + 1] = N[s + 1] / l; D.N[i * 3 + 2] = N[s + 2] / l; }
}
function glad(D, keer, mag, kracht) {
  var z = samen(D), I = D.I, i, k, r; kracht = kracht || 0.5;
  for (r = 0; r < keer; r++) {
    var S = new Float32Array(D.n * 3), C = new Float32Array(D.n);
    for (i = 0; i < I.length; i += 3) for (k = 0; k < 3; k++) { var a = z[I[i + k]], b = z[I[i + (k + 1) % 3]]; for (var q = 0; q < 3; q++) { S[a * 3 + q] += D.P[b * 3 + q]; S[b * 3 + q] += D.P[a * 3 + q]; } C[a]++; C[b]++; }
    var U = D.P.slice(0); for (i = 0; i < D.n; i++) { var s = z[i], f = mag(D.P[i * 3], D.P[i * 3 + 1], D.P[i * 3 + 2], i) * kracht; if (f > 0 && C[s]) for (q = 0; q < 3; q++) U[i * 3 + q] += (S[s * 3 + q] / C[s] - U[i * 3 + q]) * f; } D.P = U;
  }
}
/* het oppervlak zelf in plaats van alleen de hoekpunten: om de 4 mm een punt met zijn richting. Stof bestaat uit grote driehoeken, dus de afstand tot de hoeken zegt te weinig */
function dicht(D, F, mag) {
  for (var i = 0; i < D.I.length; i += 3) {
    var a = D.I[i] * 3, b = D.I[i + 1] * 3, c = D.I[i + 2] * 3, P = D.P, N = D.N; if (!mag(P[a], P[a + 1], P[a + 2])) continue;
    var l = Math.max(Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]), Math.hypot(P[c] - P[b], P[c + 1] - P[b + 1], P[c + 2] - P[b + 2]), Math.hypot(P[a] - P[c], P[a + 1] - P[c + 1], P[a + 2] - P[c + 2])), n = Math.min(12, Math.max(1, Math.ceil(l / 0.004)));
    for (var u = 0; u <= n; u++) for (var v = 0; v <= n - u; v++) for (var q = 0, r = u / n, s = v / n, t = 1 - r - s; q < 3; q++) { F.P.push(P[a + q] * t + P[b + q] * r + P[c + q] * s); F.N.push(N[a + q] * t + N[b + q] * r + N[c + q] * s); }
  }
}
/* huid die nooit te zien is, weglaten: elke driehoek waarvan de drie hoeken in diep staan */
function zonder(H, diep) { var I = [], i; for (i = 0; i < H.I.length; i += 3) if (!(diep[H.I[i]] && diep[H.I[i + 1]] && diep[H.I[i + 2]])) I.push(H.I[i], H.I[i + 1], H.I[i + 2]); H.I = H.n > 65535 ? new Uint32Array(I) : new Uint16Array(I); H.geo.setIndex(new T.BufferAttribute(H.I, 1)); }
/* stof nooit dichter dan dicht op de huid die er vlak onder ligt, anders prikt de huid erdoor als de arm beweegt */
function erop(D, H, van, dicht) {
  for (var i = 0; i < D.n; i++) {
    var x = D.P[i * 3], y = D.P[i * 3 + 1], z = D.P[i * 3 + 2]; if (y < van) continue; var s = huidBij(H, x, y, z); if (!s || Math.hypot(x - s[0], y - s[1], z - s[2]) > 0.02) continue;
    var d = (x - s[0]) * s[3] + (y - s[1]) * s[4] + (z - s[2]) * s[5]; if (d < dicht) for (var k = 0; k < 3; k++) D.P[i * 3 + k] += s[k + 3] * (dicht - d);
  }
}
/* de stof volgt dezelfde botten als de huid eronder: anders komt een bandje los als de arm zakt */
function volg(D, H, mag) {
  for (var i = 0; i < D.n; i++) {
    var f = mag(D.P[i * 3], D.P[i * 3 + 1], D.P[i * 3 + 2]); if (f <= 0.01) continue; var x = D.P[i * 3], y = D.P[i * 3 + 1], z = D.P[i * 3 + 2], b = {}, som = 0, k;
    H.zoek(x, y, z, 0.04, function (j) { var d = Math.hypot(H.P[j * 3] - x, H.P[j * 3 + 1] - y, H.P[j * 3 + 2] - z), w = Math.exp(-d / 0.007); som += w; for (var k = 0; k < 4; k++) if (H.W[j * 4 + k]) b[H.B[j * 4 + k]] = (b[H.B[j * 4 + k]] || 0) + H.W[j * 4 + k] * w; });
    if (!som) continue; Object.keys(b).forEach(function (q) { b[q] = b[q] / som * f; }); for (k = 0; k < 4; k++) if (D.W[i * 4 + k]) b[D.B[i * 4 + k]] = (b[D.B[i * 4 + k]] || 0) + D.W[i * 4 + k] * (1 - f);
    var l = Object.keys(b).sort(function (p, q) { return b[q] - b[p]; }).slice(0, 4), t = 0; l.forEach(function (q) { t += b[q]; }); for (k = 0; k < 4; k++) { D.B[i * 4 + k] = l[k] == null ? 0 : +l[k]; D.W[i * 4 + k] = l[k] == null ? 0 : b[l[k]] / t; }
  }
  D.geo.setAttribute('skinIndex', new T.BufferAttribute(D.B, 4)); D.geo.setAttribute('skinWeight', new T.BufferAttribute(D.W, 4));
}
/* de verdeling over de botten uitsmeren over de buren, zodat stof en huid in een zachte bocht buigen in plaats van in een knik */
function gladBot(D, keer, mag) {
  var z = samen(D), I = D.I, nr = {}, bl = [], n = D.n, i, j, q, r; for (i = 0; i < n * 4; i++) if (D.W[i] && nr[D.B[i]] == null) { nr[D.B[i]] = bl.length; bl.push(D.B[i]); }
  var m = bl.length, V = new Float32Array(n * m), f = new Float32Array(n), dr = []; for (i = 0; i < n; i++) { f[i] = z[i] === i ? mag(D.P[i * 3], D.P[i * 3 + 1], D.P[i * 3 + 2]) : 0; for (q = 0; q < 4; q++) if (D.W[i * 4 + q]) V[i * m + nr[D.B[i * 4 + q]]] += D.W[i * 4 + q]; }
  for (i = 0; i < I.length; i += 3) for (q = 0; q < 3; q++) { var a = z[I[i + q]], b = z[I[i + (q + 1) % 3]]; if (f[a] > 0 || f[b] > 0) dr.push(a, b); }
  for (r = 0; r < keer; r++) {
    var S = new Float32Array(n * m), C = new Float32Array(n);
    for (i = 0; i < dr.length; i += 2) { var a1 = dr[i], b1 = dr[i + 1]; for (j = 0; j < m; j++) { S[a1 * m + j] += V[b1 * m + j]; S[b1 * m + j] += V[a1 * m + j]; } C[a1]++; C[b1]++; }
    for (i = 0; i < n; i++) if (f[i] > 0 && C[i]) for (j = 0; j < m; j++) V[i * m + j] += (S[i * m + j] / C[i] - V[i * m + j]) * f[i] * 0.6;
  }
  for (i = 0; i < n; i++) {
    var s = z[i]; if (!(f[s] > 0)) continue; var l = []; for (j = 0; j < m; j++) if (V[s * m + j] > 0.002) l.push(j); l.sort(function (p, t) { return V[s * m + t] - V[s * m + p]; }); l = l.slice(0, 4); var tot = 0; l.forEach(function (p) { tot += V[s * m + p]; });
    for (q = 0; q < 4; q++) { D.B[i * 4 + q] = l[q] == null ? 0 : bl[l[q]]; D.W[i * 4 + q] = l[q] == null ? 0 : V[s * m + l[q]] / tot; }
  }
  D.geo.setAttribute('skinIndex', new T.BufferAttribute(D.B, 4)); D.geo.setAttribute('skinWeight', new T.BufferAttribute(D.W, 4));
}
function schrijf(D) {
  normalen(D); D.geo.setAttribute('position', new T.BufferAttribute(D.P, 3)); D.geo.setAttribute('normal', new T.BufferAttribute(D.N, 3)); D.geo.boundingSphere = null; D.geo.boundingBox = null;
}
/* stof op een vaste afstand van de huid houden: nooit verder dan "ver", nooit dichter dan "dicht" */
function strak(D, H, ver, dicht) {
  for (var i = 0; i < D.n; i++) {
    var x = D.P[i * 3], y = D.P[i * 3 + 1], z = D.P[i * 3 + 2], lim = ver(x, y, z); if (lim == null) continue; var s = huidBij(H, x, y, z); if (!s) continue;
    var d = (x - s[0]) * s[3] + (y - s[1]) * s[4] + (z - s[2]) * s[5], e = d > lim ? lim - d : d < dicht ? dicht - d : 0; if (e) for (var k = 0; k < 3; k++) D.P[i * 3 + k] += s[k + 3] * e;
  }
}
K.meet = function (M) {
  T = window.THREE; if (M.kl) return M.kl;
  var k = M.kl = { g: M.g, donker: !!M.dark, D: {}, bot: {}, inv: {}, nr: {}, geo: {} }, sk = null, i;
  M.gltf.scene.traverse(function (o) {
    if (!o.isSkinnedMesh) return; var nm = o.material.name || ''; if (/mouth|teeth|tongue|eyelash|laces|jersey number|skin details|stitching|drawstring/i.test(nm)) return;
    if (!sk) sk = o.skeleton; var d = lees(o); (k.D[nm] || (k.D[nm] = [])).push(d);
  });
  sk.bones.forEach(function (b, j) { var n = kort(b); k.nr[n] = j; k.inv[n] = sk.boneInverses[j]; k.bot[n] = new T.Vector3().setFromMatrixPosition(sk.boneInverses[j].clone().invert()); });
  var H = k.huid = k.D.Skin[0], b = k.bot; nekschuin(k); if (!window.GEENSLB) { schoudergordel(k); gladBot(H, 8, gordel); } H.zoek = rooster(H.P, H.n);
  function gordel(x, y) { x = Math.abs(x); return trap(b.LeftArm.y - 0.2, b.LeftArm.y - 0.12, y) * trap(0.02, 0.06, x) * (1 - trap(b.LeftArm.x + 0.03, b.LeftArm.x + 0.07, x)) * (1 - trap(b.Neck.y - 0.05, b.Neck.y, y)); }   /* tussen nek en schouderkop, voor en achter */
  function elk(re, f) { Object.keys(k.D).forEach(function (n) { if (re.test(n)) k.D[n].forEach(f); }); }
  /* pasvorm: dichter bij de schouder, bandjes en tailleband tegen het lichaam */
  var S = b.LeftArm, vr = M.g === 'v';
  /* 1 = vlak bij de ander (huid of stof), dan bewegen ze precies samen; verder weg steeds minder */
  function bij(A, van, br) { return function (x, y, z) { if (y < van || Math.abs(x) > br) return 0; var d = 1; A.zoek(x, y, z, 0.035, function (j) { var e = Math.hypot(A.P[j * 3] - x, A.P[j * 3 + 1] - y, A.P[j * 3 + 2] - z); if (e < d) d = e; }); return 1 - trap(0.012, 0.034, d); }; }
  function schouder(x, y) { return trap(S.y - 0.12, S.y - 0.03, y); }
  var band = -9; elk(/short|skirt/i, function (D) { for (var i = 0; i < D.n; i++) band = Math.max(band, D.P[i * 3 + 1]); });   /* bovenkant van broek of rok */
  if (vr) {
    elk(/tank top$/i, function (D) { for (var i = 0; i < D.n; i++) { var x = D.P[i * 3], a = Math.abs(x), g = S.x * 0.72; if (a > g) D.P[i * 3] = Math.sign(x) * (a - (a - g) * 0.62 * trap(S.y - 0.09, S.y - 0.01, D.P[i * 3 + 1])); } strak(D, H, function (x, y, z) { var f = trap(S.y - 0.13, S.y - 0.05, y); return f > 0 ? 0.05 + (0.0065 - 0.05) * f : 0.05; }, 0.0045); glad(D, 2, function (x, y) { return schouder(x, y) * 0.8; }); losShirt(D, b, b.LeftForeArm.clone().sub(S).normalize(), band, 0.7, k.bot.Spine2.y); glad(D, 6, function (x, y) { return trap(k.bot.Spine2.y - 0.06, k.bot.Spine2.y + 0.02, y) * (1 - trap(S.y - 0.13, S.y - 0.08, y)) * 0.7; }); erop(D, H, S.y - 0.17, 0.004);   /* een sporttopje spant glad over de borst */  if (window.GEENSLB) volg(D, H, schouder); else { gladBot(D, 14, gordel); volg(D, H, bij(H, S.y - 0.24, 9)); } schrijf(D); });
    elk(/mini skirt$/i, function (D) { strak(D, H, function (x, y) { return y > b.Hips.y + 0.015 ? 0.011 : null; }, 0.008); glad(D, 1, function (x, y) { return y > b.Hips.y + 0.03 ? 0.5 : 0; }); schrijf(D); });
  } else {
    var KR = []; elk(/collar/i, function (D) { for (var z = samen(D), i = 0; i < D.n; i++) if (z[i] === i) KR.push(D.P[i * 3], D.P[i * 3 + 1], D.P[i * 3 + 2]); });   /* boordjes van hals en mouwen */
    function tot(x, y, z, hals) { var m = 1; for (var j = 0; j < KR.length; j += 3) { if (hals && Math.abs(KR[j]) > 0.16) continue; var a = KR[j] - x, c = KR[j + 1] - y, e = KR[j + 2] - z, d = a * a + c * c + e * e; if (d < m) m = d; } return Math.sqrt(m); }
    elk(/football shirt/i, function (D) {
      var ar = b.LeftForeArm.clone().sub(S).normalize(), vrij = new Float32Array(D.n).fill(1);   /* vlak bij de kraag blijft de stof waar ze zit, anders golft de rand */
      for (var i = 0; i < D.n; i++) vrij[i] = trap(0.012, 0.05, tot(D.P[i * 3], D.P[i * 3 + 1], D.P[i * 3 + 2]));
      strak(D, H, function (x, y, z) { var a = (Math.abs(x) - S.x) * ar.x + (y - S.y) * ar.y; if (y < S.y - 0.2) return null; return 0.007 + 0.007 * trap(0.03, 0.16, a) + 0.02 * trap(S.y - 0.06, S.y - 0.2, y); }, 0.005);
      /* stof spant van borst naar arm en vult de plooi bij de oksel, in plaats van elke spier te volgen */
      if (!/collar|cuffs/i.test(D.naam)) { glad(D, 14, function (x, y, z, i) { var a = (Math.abs(x) - S.x) * ar.x + (y - S.y) * ar.y; return trap(S.y - 0.26, S.y - 0.12, y) * (1 - trap(0.08, 0.14, a)) * (1 - trap(S.y + 0.03, S.y + 0.07, y)) * vrij[i] * 0.8; }); }
      kraagDicht(D, tot, H, b); if (!/collar|cuffs/i.test(D.naam)) { platteBorst(D, b, band); losShirt(D, b, ar, band); ribben(D, b, ar, band, 0.835); }
      volg(D, H, schouder); if (!window.GEENSLB) gladBot(D, 16, gordel); schrijf(D);
    });
    /* de huid onder het shirt gaat een halve centimeter naar binnen (niet aan de rand van de kraag), anders prikt ze door de stof als hij vooroverbuigt */
    KR.length = 0; elk(/collar/i, function (D) { for (var i = 0; i < D.n; i++) if (Math.abs(D.P[i * 3]) < 0.16) KR.push(D.P[i * 3], D.P[i * 3 + 1], D.P[i * 3 + 2]); });
    var F = { P: [], N: [] }; elk(/football shirt/i, function (D) { dicht(D, F, function (x, y) { return y > S.y - 0.1 && Math.abs(x) < 0.23; }); }); var onder = rooster(F.P, F.P.length / 3), weg = H.P.slice(0), diep = new Uint8Array(H.n);
    for (i = 0; i < H.n; i++) { var hx = H.P[i * 3], hy = H.P[i * 3 + 1], hz = H.P[i * 3 + 2], dek = 0.026, st = 0; if (hy < S.y - 0.08 || Math.abs(hx) > 0.2) continue; onder(hx, hy, hz, 0.026, function (j) { var a = hx - F.P[j * 3], c = hy - F.P[j * 3 + 1], e = hz - F.P[j * 3 + 2], d = Math.hypot(a, c, e); if (d < dek) { dek = d; st = a * F.N[j * 3] + c * F.N[j * 3 + 1] + e * F.N[j * 3 + 2]; } }); if (dek < 0.026 && Math.abs(hx) < 0.15 && tot(hx, hy, hz) > 0.01 && dek * dek - st * st < 0.00002) diep[i] = 1; if (dek < 0.026) for (var q = 0, nd = 0.006 + 0.004 * trap(0, 0.012, tot(hx, hy, hz)), m = klem(st + nd, nd * 0.9, 0.02) * (1 - trap(0.004, 0.012, Math.sqrt(Math.max(0, dek * dek - st * st)))); q < 3; q++) weg[i * 3 + q] -= H.N[i * 3 + q] * m; }
    H.P = weg; H.geo.setAttribute('position', new T.BufferAttribute(H.P, 3));
    zonder(H, diep);   /* en verder dan een centimeter onder de kraag is er geen huid nodig */
    /* en ze beweegt daar precies mee met de stof erboven, anders komt er naast de kraag huid door als de arm hoog gaat */
    function pak(re) { var A = { P: [], B: [], W: [] }; elk(re, function (D) { for (var i = 0; i < D.n; i++) if (D.P[i * 3 + 1] > S.y - 0.1 && Math.abs(D.P[i * 3]) < 0.24) for (var q = 0; q < 4; q++) { if (q < 3) A.P.push(D.P[i * 3 + q]); A.B.push(D.B[i * 4 + q]); A.W.push(D.W[i * 4 + q]); } }); A.zoek = rooster(A.P, A.P.length / 3); return A; }
    if (!window.GEENSLB) { var A = pak(/football shirt$/i); elk(/collar/i, function (D) { volg(D, A, bij(A, S.y - 0.08, 0.17)); }); A = pak(/football shirt/i); volg(H, A, bij(A, S.y - 0.08, 0.22)); }
  }
  var rk = vr && !window.GEENROK && rokVorm(k, M), eerst = vr && !rk; if (eerst && !window.GEENDEK) dijMee(k, band, rk);
  if (!window.INBROEK) pand(k, band); if (!window.GEENDEK) { if (!eerst) dijMee(k, band, rk); if (vr) onderBand(k); } if (rk) rokBotten(k, M);   /* pand maakt broek en rok smaller, pas daarna weten we welke huid eronder zit */
  if (!window.GEENROL) rolBotten(k, M);
  schoenen(k); elk(/sneaker leather/i, schrijf);
  k.shirt = k.D['Football shirt'] || k.D['Tank top']; Object.keys(k.D).forEach(function (n) { if (/shirt|top$|short|skirt|sneaker leather/i.test(n)) k.D[n].forEach(function (D) { randen(D, /leather/i.test(n)); }); }); k.hem = 9; k.top = -9; k.shirt.forEach(function (D) { for (i = 0; i < D.n; i++) { k.hem = Math.min(k.hem, D.P[i * 3 + 1]); k.top = Math.max(k.top, D.P[i * 3 + 1]); } });
  hoofd(k); vorm(k); return k;
};
/* versie 229 (vraag van Victor: "zorg dat er ook niks door de kledij kan glitchen"): bij gebogen heupen kwam de dij van de vrouw door de voorkant van haar rokje.
   De stof volgt nu dezelfde botten als de huid eronder (dichtbij helemaal, tussen de benen maar half), en de huid die toch niet te zien is, gaat een stukje naar binnen. Aan de zoom loopt dat zacht uit, zodat je geen gat ziet als je in de broek kijkt */
function dijMee(k, band, rok) {
  var H = k.huid, L = [], P = [], i; Object.keys(k.D).forEach(function (n) { if (/short|skirt/i.test(n)) L = L.concat(k.D[n]); }); if (!L.length) return;
  if (k.g === 'v' && !rok) L.forEach(function (D) {
    volg(D, H, function (x, y, z) { var d = 1; H.zoek(x, y, z, 0.06, function (j) { d = Math.min(d, Math.hypot(H.P[j * 3] - x, H.P[j * 3 + 1] - y, H.P[j * 3 + 2] - z)); }); return (1 - trap(0.018, 0.055, d)) * (1 - trap(band - 0.07, band - 0.02, y)); });
    gladBot(D, 5, function (x, y) { return 0.7 * (1 - trap(band - 0.07, band - 0.02, y)); });
  });
  L.forEach(function (D) { for (var i = 0; i < D.n * 3; i++) P.push(D.P[i]); }); var z = rooster(P, P.length / 3), uit = H.P.slice(0), diep = new Uint8Array(H.n);
  function dek(x, y, zz) { var r = 0; z(x, y, zz, 0.032, function (j) { if (r) return; var a = P[j * 3] - x, b = P[j * 3 + 1] - y, c = P[j * 3 + 2] - zz; if (a * a + b * b + c * c < 0.001024) r = 1; }); return r; }
  for (i = 0; i < H.n; i++) { var x = H.P[i * 3], y = H.P[i * 3 + 1], w = H.P[i * 3 + 2]; if (y > band - 0.01 || Math.abs(x) > 0.3 || !dek(x, y, w)) continue; var m = 0; [0.034, 0.041, 0.048, 0.055].forEach(function (d) { m += dek(x, y - d, w) / 4; }); if (m === 1 && y < band - 0.015) diep[i] = 1; for (var q = 0; q < 3; q++) uit[i * 3 + q] -= H.N[i * 3 + q] * (0.009 * m + (rok && y < k.bot.LeftUpLeg.y - 0.08 ? 0.012 * trap(k.rok.y0 + 0.015, k.rok.y0 + 0.055, y) : 0)); }   /* onder een rokje houdt het been boven de zoom op: die rand gaat extra naar binnen, anders prikt ze door de stof bij een grote pas */
  H.P = uit; H.geo.setAttribute('position', new T.BufferAttribute(H.P, 3));
  if (rok) { for (i = 0; i < H.n; i++) { y = H.P[i * 3 + 1]; x = H.P[i * 3]; if (Math.abs(x) > 0.24 || y < k.bot.LeftUpLeg.y - 0.01 || y > band + 0.06) continue; m = 1 - 0.16 * trap(band + 0.06, band + 0.02, y); H.P[i * 3] *= m; H.P[i * 3 + 2] = k.rok.cz + (H.P[i * 3 + 2] - k.rok.cz) * m; } H.geo.setAttribute('position', new T.BufferAttribute(H.P, 3)); }
  /* diep onder een rokje is er helemaal geen huid nodig: tilt ze een been hoog op, dan kan die ook niet meer door de stof komen */
  if (k.g === 'v' && !rok) zonder(H, diep);
}
/* de huid onder een bandje of rand van een topje iets naar binnen, vanaf een centimeter van de rand (dichter maakt de rand rafelig): anders prikt ze bij een geheven arm door de stof */
function onderBand(k) {
  var H = k.huid, S = k.bot.LeftArm, uit = H.P.slice(0), i, q; (k.D['Tank top'] || []).forEach(function (D) {
    var z = samen(D), tel = {}, R = [], st = rooster(D.P, D.n), I = D.I; function s(a, b) { a = z[a]; b = z[b]; return a < b ? a + '_' + b : b + '_' + a; }
    for (i = 0; i < I.length; i += 3) for (q = 0; q < 3; q++) { var n = s(I[i + q], I[i + (q + 1) % 3]); tel[n] = (tel[n] || 0) + 1; }
    for (i = 0; i < I.length; i += 3) for (q = 0; q < 3; q++) { var a = I[i + q], b = I[i + (q + 1) % 3]; if (tel[s(a, b)] === 1) for (var t = 0; t < 4; t++) for (var j = 0; j < 3; j++) R.push(D.P[a * 3 + j] + (D.P[b * 3 + j] - D.P[a * 3 + j]) * t / 4); }
    var rd = rooster(R, R.length / 3);
    for (i = 0; i < H.n; i++) { var x = H.P[i * 3], y = H.P[i * 3 + 1], w = H.P[i * 3 + 2], d = 9, e = 9; if (y < S.y - 0.26) continue; st(x, y, w, 0.016, function (j) { d = Math.min(d, Math.hypot(D.P[j * 3] - x, D.P[j * 3 + 1] - y, D.P[j * 3 + 2] - w)); }); if (d > 0.016) continue; rd(x, y, w, 0.02, function (j) { e = Math.min(e, Math.hypot(R[j * 3] - x, R[j * 3 + 1] - y, R[j * 3 + 2] - w)); }); var m = 0.005 * trap(0.011, 0.018, e); for (q = 0; q < 3; q++) uit[i * 3 + q] = H.P[i * 3 + q] - H.N[i * 3 + q] * m; }
  }); H.P = uit; H.geo.setAttribute('position', new T.BufferAttribute(H.P, 3));
}
/* versie 227 (vraag van Victor: niets mag door het lijf gaan): hoe ver komt het lichaam met zijn kleren, per hoogte (2,5 cm) en per richting (24)? En hoe dik zijn armen en benen?
   Het spel houdt daarmee handen, ellebogen en racket buiten het lichaam (lijfDiep in spel.js) */
function vorm(k) {
  var NS = 24, st = 0.025, b = k.bot, wat = [], lijf = {}, kop = {}, led = { Arm: [], ForeArm: [], UpLeg: [], Leg: [] }, broek = [[], [], [], [], [], [], [], [], []], uit = k.vorm = { NS: NS, st: st, y: [b.Hips.y, b.Spine.y, b.Spine1.y, b.Spine2.y, b.Neck.y] };
  Object.keys(k.nr).forEach(function (n) { wat[k.nr[n]] = /^Head|Jaw|Eye|Tongue/i.test(n) ? 1 : /ForeArm$/.test(n) ? 3 : /Arm$/.test(n) ? 2 : /Hand/.test(n) ? 4 : /UpLeg$/.test(n) ? 5 : /Leg$/.test(n) ? 6 : 0; });
  function doe(D, stof) {
    for (var i = 0; i < D.n; i++) {
      var g = [0, 0, 0, 0, 0, 0, 0], x = D.P[i * 3], y = D.P[i * 3 + 1], z = D.P[i * 3 + 2], q; for (q = 0; q < 4; q++) g[wat[D.B[i * 4 + q]] || 0] += D.W[i * 4 + q];
      var r = Math.round(y / st); if (g[1] > 0.5) (kop[r] = kop[r] || []).push(x, z); else if (g[2] + g[3] + g[4] < 0.3 && y > b.LeftUpLeg.y - 0.04 && y < b.Neck.y + 0.03) (lijf[r] = lijf[r] || []).push(x, z);
      /* versie 229: hoe ver staat de stof van broek of rok van het bovenbeen af, aan de buitenkant (daar hangen de handen), van heup tot knie */
      if (stof) { var bz = x > 0 ? "Left" : "Right", bA = b[bz + "UpLeg"], bB = b[bz + "Leg"], bt = (bA.y - y) / (bA.y - bB.y), bx = Math.abs(x) - Math.abs(bA.x + (bB.x - bA.x) * bt), bd = z - bA.z - (bB.z - bA.z) * bt; if (bt > -0.06 && bt < 1.06 && bx > 0 && Math.abs(bd) < bx * 2.5) broek[Math.max(0, Math.min(8, Math.round(bt * 8)))].push(Math.hypot(bx, bd)); }
      q = g[2] > 0.5 ? 'Arm' : g[3] > 0.5 ? 'ForeArm' : g[5] > 0.5 && !stof ? 'UpLeg' : g[6] > 0.5 ? 'Leg' : 0; if (!q) continue;
      var zij = x > 0 ? 'Left' : 'Right', A = b[zij + q], B = b[zij + (q === 'Arm' ? 'ForeArm' : q === 'ForeArm' ? 'Hand' : q === 'UpLeg' ? 'Leg' : 'Foot')], ux = B.x - A.x, uy = B.y - A.y, uz = B.z - A.z, t = ((x - A.x) * ux + (y - A.y) * uy + (z - A.z) * uz) / (ux * ux + uy * uy + uz * uz);
      if (t > 0.3 && t < 0.95) led[q].push(Math.hypot(x - A.x - t * ux, y - A.y - t * uy, z - A.z - t * uz));
    }
  }
  Object.keys(k.D).forEach(function (n) { if (/hair|buzz|afro|braid|corn|mohawk|eye|sneaker|sole|sock/i.test(n)) return; k.D[n].forEach(function (D) { doe(D, /short|skirt/i.test(n)); }); });
  function maak(P) {
    var rij = [];
    Object.keys(P).forEach(function (r) {
      var L = P[r], z0 = 9, z1 = -9, i, h = new Float32Array(NS + 1); if (L.length < 12) return; for (i = 1; i < L.length; i += 2) { z0 = Math.min(z0, L[i]); z1 = Math.max(z1, L[i]); } h.z = (z0 + z1) / 2; h.max = 0;
      for (i = 0; i < L.length; i += 2) { var a = Math.floor((Math.atan2(L[i + 1] - h.z, L[i]) / (2 * Math.PI) + 1) * NS) % NS, d = Math.hypot(L[i], L[i + 1] - h.z); if (d > h[a]) h[a] = d; if (d > h.max) h.max = d; }
      for (i = 0; i < NS; i++) if (!h[i]) for (d = 1; d < NS / 2; d++) { var p = h[(i + d) % NS], q = h[(i + NS - d) % NS]; if (p && q) { h[i] = Math.min(p, q); break; } }
      h[NS] = h[0]; rij[r] = h;
    }); return rij;
  }
  uit.lijf = maak(lijf); uit.kop = maak(kop); Object.keys(led).forEach(function (n) { var l = led[n].sort(function (p, q) { return p - q; }); uit[n] = l.length ? l[Math.floor(l.length * 0.6)] : 0.04; });
  uit.Broek = broek.map(function (l) { l.sort(function (p, q) { return p - q; }); return Math.max(uit.UpLeg, l.length > 3 ? l[Math.floor(l.length * 0.95)] : 0); });
}
/* versie 227, vraag van Victor (het T-shirt maakt de schouders mee slecht): het shirt van het model heeft een wijde hals en plakt aan elke spier.
   De hals gaat dichter naar de nek, over de huid die daar ligt; op andere plaatsen heeft het model onder het shirt geen huid */
function kraagDicht(D, tot, H, b) {
  var P = D.P, S = b.LeftArm, rib = /collar/i.test(D.naam) ? 0.002 : 0;   /* het boordje ligt boven op de stof */
  for (var i = 0; i < D.n; i++) {
    var x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (Math.abs(x) > 0.22 || y < S.y - 0.08) continue;
    var f = 1 - trap(0.004, 0.08, tot(x, y, z, true)), zij = klem(Math.abs(x) / 0.112, 0, 1), voor = trap(-0.16, -0.1, z); if (f < 0.01) continue; zij *= zij;
    P[i * 3] = x * (1 - 0.22 * f); P[i * 3 + 1] = y + f * (0.022 * zij + (1 - zij) * (0.016 * voor + 0.012 * (1 - voor)));
    if (f > 0.45) { var s = huidBij(H, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); if (s && Math.hypot(P[i * 3] - s[0], P[i * 3 + 1] - s[1], P[i * 3 + 2] - s[2]) < 0.035) { var d = (P[i * 3] - s[0]) * s[3] + (P[i * 3 + 1] - s[1]) * s[4] + (P[i * 3 + 2] - s[2]) * s[5], e = (d > 0.0035 + rib ? 0.0035 + rib - d : d < 0.002 + rib ? 0.002 + rib - d : 0) * trap(0.45, 0.8, f); for (var k = 0; k < 3; k++) P[i * 3 + k] += s[k + 3] * e; } }
  }
}
/* vraag van Victor: de borstkas van de man was te bol en leek op die van een vrouw. Het model is bovenaan hol en steekt onderaan uit; nu loopt de voorkant in een vlakke lijn van de hals naar de buik.
   BORST = hoe ver elke hoogte (meter onder de schouder) naar voren komt: 0 = zoals aan de hals, 1 = zoals de buik */
var BORST = [[-0.03, 0], [0, 0.25], [0.03, 0.48], [0.06, 0.7], [0.09, 0.87], [0.12, 0.99], [0.15, 1.06], [0.18, 1.1], [0.21, 1.1], [0.24, 1.08], [0.27, 1.05], [0.33, 1]];
function platteBorst(D, b, band) {
  var P = D.P, S = b.LeftArm, zK = -9, zB = -9, i;
  for (i = 0; i < D.n; i++) if (Math.abs(P[i * 3]) < 0.03) { var y = P[i * 3 + 1], z = P[i * 3 + 2]; if (Math.abs(y - S.y - 0.03) < 0.012) zK = Math.max(zK, z); if (Math.abs(y - band - 0.04) < 0.015) zB = Math.max(zB, z); }
  if (zK < -1 || zB < -1) return;
  function lijn(o) { for (var j = 1; j < BORST.length; j++) if (o <= BORST[j][0]) { var A = BORST[j - 1], B = BORST[j], u = klem((o - A[0]) / (B[0] - A[0]), 0, 1); return A[1] + (B[1] - A[1]) * u; } return 1; }
  function mag(x, y, z) { return trap(band + 0.03, band + 0.1, y) * (1 - trap(S.y - 0.01, S.y + 0.03, y)) * (1 - trap(0.115, 0.175, Math.abs(x))) * trap(-0.125, -0.095, z); }
  for (i = 0; i < D.n; i++) {
    var a = Math.abs(P[i * 3]), f = mag(a, P[i * 3 + 1], P[i * 3 + 2]); if (f < 0.01) continue; var opzij = Math.max(0, a - 0.045), doel = zK + (zB - zK) * lijn(S.y - P[i * 3 + 1]) - opzij * opzij * 2.1;
    P[i * 3 + 2] += (doel - P[i * 3 + 2]) * f * 0.9;
  }
  glad(D, 5, function (x, y, z) { return mag(x, y, z) * 0.6; });
}
/* stof valt van de borst en de schouderbladen recht naar beneden en overbrugt holtes (omhullende per hoogte); aan de broek wordt ze weer smal, want het shirt zit erin */
function losShirt(D, b, ar, band, kracht, glans) {
  var P = D.P, S = b.LeftArm, wg, nH = 72, nY = 44, y0 = 9, y1 = S.y + 0.01, cz = b.Spine2.z - 0.01, R = [], i, j, k, tau = Math.PI * 2;
  for (i = 0; i < D.n; i++) y0 = Math.min(y0, P[i * 3 + 1]); var st = (y1 - y0) / (nY - 1);
  function romp(x, y) { var a = Math.abs(x) - S.x, c = y - S.y; return trap(0.066, 0.1, -(c * ar.x - a * ar.y)); }   /* 1 = romp, 0 = mouw */
  for (j = 0; j < nY; j++) R.push(new Float32Array(nH));
  for (i = 0; i < D.I.length; i += 3) for (k = 0; k < 7; k++) {   /* ook punten midden op de driehoeken, anders blijven er vakjes leeg */
    var w = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [.34, .33, .33]][k], a = D.I[i] * 3, c = D.I[i + 1] * 3, e = D.I[i + 2] * 3, x = P[a] * w[0] + P[c] * w[1] + P[e] * w[2], y = P[a + 1] * w[0] + P[c + 1] * w[1] + P[e + 1] * w[2], z = P[a + 2] * w[0] + P[c + 2] * w[1] + P[e + 2] * w[2];
    if (y > y1 || romp(x, y) < 0.5) continue; var h = Math.round((Math.atan2(x, z - cz) / tau + 1) * nH) % nH; j = Math.round((y - y0) / st); if (j >= 0 && j < nY) R[j][h] = Math.max(R[j][h], Math.hypot(x, z - cz));
  }
  var L = R.map(function (r) { return r.slice(0); });
  for (j = nY - 2; j >= 0; j--) for (i = 0; i < nH; i++) L[j][i] = Math.max(L[j][i], L[j + 1][i] - st * 0.16);
  L = L.map(function (r) {   /* omhullende van een rij */
    var p = [], u = [], uit = new Float32Array(nH), i; for (i = 0; i < nH; i++) if (r[i] > 0) p.push([Math.sin(i / nH * tau) * r[i], Math.cos(i / nH * tau) * r[i]]); if (p.length < 6) return r;
    p.sort(function (m, n) { return m[0] - n[0] || m[1] - n[1]; }); function kr(o, m, n) { return (m[0] - o[0]) * (n[1] - o[1]) - (m[1] - o[1]) * (n[0] - o[0]); }
    function helft(l) { var o = []; l.forEach(function (q) { while (o.length > 1 && kr(o[o.length - 2], o[o.length - 1], q) <= 0) o.pop(); o.push(q); }); o.pop(); return o; } u = helft(p).concat(helft(p.slice(0).reverse()));
    for (i = 0; i < nH; i++) { var dx = Math.sin(i / nH * tau), dz = Math.cos(i / nH * tau), m = 9; for (var q = 0; q < u.length; q++) { var A = u[q], B = u[(q + 1) % u.length], nx = B[1] - A[1], nz = A[0] - B[0], n = nx * dx + nz * dz; if (n > 1e-9) m = Math.min(m, (nx * A[0] + nz * A[1]) / n); } uit[i] = m < 9 ? m : r[i]; }
    return uit;
  });
  for (k = 0; k < 3; k++) L = L.map(function (r, j) { return r.map(function (v, i) { var o = L[Math.max(0, j - 1)][i], n = L[Math.min(nY - 1, j + 1)][i]; return (v * 2 + r[(i + 1) % nH] + r[(i + nH - 1) % nH] + (o || v) + (n || v)) / 6; }); });
  if (glans) {   /* een sporttopje spant glad over de borst: de voorkant volgt een sterk vervaagde versie van dezelfde vorm (op het raster, want de punten van het model liggen er niet even dicht) */
    var G = L; for (k = 0; k < 16; k++) G = G.map(function (r, j) { return r.map(function (v, i) { return (v * 2 + r[(i + 1) % nH] + r[(i + nH - 1) % nH] + G[Math.max(0, j - 1)][i] + G[Math.min(nY - 1, j + 1)][i]) / 6; }); });
    L = L.map(function (r, j) { var y = y0 + j * st, w = trap(glans - 0.04, glans + 0.04, y) * (1 - trap(S.y - 0.09, S.y - 0.05, y)); return r.map(function (v, i) { var h = Math.min(i, nH - i) / nH * 360; return v + (G[j][i] - v) * w * (1 - trap(52, 74, h)); }); });
  }
  for (i = 0; i < D.n; i++) {
    x = P[i * 3]; y = P[i * 3 + 1]; z = P[i * 3 + 2] - cz;
    if (glans) { var hv = Math.abs(Math.atan2(x, z)) / tau * 360, wg = trap(glans - 0.04, glans + 0.04, y) * (1 - trap(S.y - 0.09, S.y - 0.05, y)) * (1 - trap(52, 74, hv)); } else wg = 0;
    var f = romp(x, y) * trap(band + 0.002, band + 0.07, y) * (1 - trap(S.y - 0.1, S.y - 0.005, y)); if (f < 0.01) continue;
    var hh = (Math.atan2(x, z) / tau + 1) * nH, h0 = Math.floor(hh), u = hh - h0, jj = klem((y - y0) / st, 0, nY - 1.001), j0 = Math.floor(jj), v = jj - j0, r = Math.hypot(x, z), doel = (L[j0][h0 % nH] * (1 - u) + L[j0][(h0 + 1) % nH] * u) * (1 - v) + (L[j0 + 1][h0 % nH] * (1 - u) + L[j0 + 1][(h0 + 1) % nH] * u) * v;
    var g = 1 + (doel > r ? (doel - r) * f * (kracht || 0.85) : (doel - r) * f * wg) / r; P[i * 3] = x * g; P[i * 3 + 2] = cz + z * g;
  }
}
/* versie 231: per punt hoe ver het van de open rand van de stof ligt (zoom, mouw, hals): daar komen de stiksels. Boven de 6 cm maakt het niet meer uit */
function randen(D, leeg) {
  var i, q, z = D.zoom || new Float32Array(D.n).fill(9); D.zoom = z;
  if (!leeg) {
    var g = samen(D), tel = {}, R = [], I = D.I; function s(a, b) { a = g[a]; b = g[b]; return a < b ? a + '_' + b : b + '_' + a; }
    for (i = 0; i < I.length; i += 3) for (q = 0; q < 3; q++) { var n = s(I[i + q], I[i + (q + 1) % 3]); tel[n] = (tel[n] || 0) + 1; }
    for (i = 0; i < I.length; i += 3) for (q = 0; q < 3; q++) { var a = I[i + q], b = I[i + (q + 1) % 3]; if (tel[s(a, b)] !== 1 || z[a] < 0.03 && z[b] < 0.03) continue; for (var t = 0; t < 4; t++) for (var j = 0; j < 3; j++) R.push(D.P[a * 3 + j] + (D.P[b * 3 + j] - D.P[a * 3 + j]) * t / 4); }
    if (R.length) { var zk = rooster(R, R.length / 3); for (i = 0; i < D.n; i++) if (z[i] > 0.06) { var x = D.P[i * 3], y = D.P[i * 3 + 1], w = D.P[i * 3 + 2], d = 0.06; zk(x, y, w, 0.06, function (j) { var e = Math.hypot(R[j * 3] - x, R[j * 3 + 1] - y, R[j * 3 + 2] - w); if (e < d) d = e; }); z[i] = d; } }
  }
  for (i = 0; i < D.n; i++) z[i] = Math.min(z[i], 0.06); D.geo.setAttribute('aZoom', new T.BufferAttribute(z, 1));
}
/* versie 229 (vraag van Victor: "laat overal zijn tshirt uit de broek ipv in de broek"): in het model stopt het shirt onder de tailleband. Hier krijgt het er een pand bij dat over de broek valt.
   Per richting (72 rond) zoeken we de vorm: de stof ligt op wat het verst uitsteekt (ribben, buik, heupen, broek) en hangt daartussen. ZOOM = hoe ver de zoom onder de broekrand komt, hang = hoe strak de stof daartussen hangt (1 = helemaal recht) */
K.ZOOM = { m: { lang: 0.155, hang: 0.8, vrij: 0.0085, plooi: 0.0036, recht: [0.006, 0.0, 0.010], los: 0.25, pijp: [0.010, 0.008, 0.010, 0.010] }, v: { lang: 0.125, hang: 0.62, vrij: 0.007, plooi: 0.0028, recht: [0.024, 0.004, 0.016], los: 0.2 } };
/* versie 231 (vraag van Victor, met foto: het shirt niet zo wijd aan de heupen): het shirt valt recht omlaag vanaf de ribben. Daarvoor gaat de broek of rok die eronder zit mee naar binnen; onder de zoom krijgt ze stilaan haar eigen breedte terug.
   recht = hoeveel de zoom breder mag zijn dan het shirt aan de ribben: [opzij, vooraan, achteraan]; los = over hoeveel meter onder de zoom de broek weer gewoon wordt */
function pand(k, band) {
  var V = K.ZOOM[k.g === 'v' ? 'v' : 'm'], b = k.bot, S = b.LeftArm, D = (k.D['Football shirt'] || k.D['Tank top'])[0], nH = 72, tau = Math.PI * 2, y0 = band - V.lang, st = 0.0125, nY = Math.ceil((S.y - 0.17 - y0) / st) + 1, cz = 0, i, j, q, L = [], BR = { P: [], B: [], W: [] };
  Object.keys(k.D).forEach(function (n) { if (/short|skirt/i.test(n)) L = L.concat(k.D[n]); }); if (!D || !L.length) return;
  var z0 = 9, z1 = -9; L.forEach(function (d) { for (var i = 0; i < d.n; i++) if (d.P[i * 3 + 1] > y0) { z0 = Math.min(z0, d.P[i * 3 + 2]); z1 = Math.max(z1, d.P[i * 3 + 2]); } }); cz = (z0 + z1) / 2;
  /* 1. de rand zoeken: zijden die maar aan een driehoek zitten */
  var z = samen(D), tel = {}, rand = []; for (i = 0; i < D.I.length; i += 3) for (q = 0; q < 3; q++) { var a = z[D.I[i + q]], c = z[D.I[i + (q + 1) % 3]], s = a < c ? a + '_' + c : c + '_' + a; tel[s] = (tel[s] || 0) + 1; }
  for (i = 0; i < D.I.length; i += 3) for (q = 0; q < 3; q++) { a = D.I[i + q]; c = D.I[i + (q + 1) % 3]; s = z[a] < z[c] ? z[a] + '_' + z[c] : z[c] + '_' + z[a]; if (tel[s] === 1 && D.P[a * 3 + 1] < band + 0.03 && D.P[c * 3 + 1] < band + 0.03) rand.push([a, c, D.I[i + (q + 2) % 3]]); }
  if (rand.length < 12) return;
  /* 2. rijen eronder bijmaken, en de zoom naar binnen omgevouwen zodat je de dikte van de stof ziet */
  var ond = 9; rand.forEach(function (r) { ond = Math.min(ond, D.P[r[0] * 3 + 1]); }); var nR = Math.ceil((ond - y0) / st), kol = {}, vol = [], ua = D.geo.attributes.uv, uv = ua ? [] : null, hoog = {}; if (nR < 1) return;
  if (uv) for (i = 0; i < D.n; i++) uv.push(ua.getX(i), ua.getY(i));
  rand.forEach(function (r) { [r[0], r[1]].forEach(function (i) { if (hoog[i] == null || D.P[r[2] * 3 + 1] > D.P[hoog[i] * 3 + 1]) hoog[i] = r[2]; if (kol[i] == null) { kol[i] = vol.length; vol.push(i); } }); });
  var n = D.n + vol.length * (nR + 2), P = new Float32Array(n * 3), B = new Uint16Array(n * 4), W = new Float32Array(n * 4), I = Array.prototype.slice.call(D.I), rij = new Int16Array(n); P.set(D.P); B.set(D.B); W.set(D.W);
  for (j = 1; j <= nR + 2; j++) vol.forEach(function (o, m) {
    var t = D.n + (j - 1) * vol.length + m, y = D.P[o * 3 + 1], u = Math.min(j, nR) / nR; P[t * 3] = D.P[o * 3]; P[t * 3 + 2] = D.P[o * 3 + 2]; P[t * 3 + 1] = y + (y0 - y) * u + (j > nR ? (j - nR) * 0.008 - 0.007 : 0); rij[t] = j > nR ? j - nR : 0;
    for (var q = 0; q < 4; q++) { B[t * 4 + q] = D.B[o * 4 + q]; W[t * 4 + q] = D.W[o * 4 + q]; }
    if (uv) { var h = hoog[o], dy = Math.max(0.004, D.P[h * 3 + 1] - y), f = Math.min(12, (y - P[t * 3 + 1]) / dy); uv.push(uv[o * 2], uv[o * 2 + 1] + (uv[o * 2 + 1] - uv[h * 2 + 1]) * f); }
  });
  function punt(i, j) { return j ? D.n + (j - 1) * vol.length + kol[i] : i; }
  rand.forEach(function (r) { for (var j = 0; j < nR + 2; j++) I.push(r[1], r[0], punt(r[0], j + 1), r[1], punt(r[0], j + 1), punt(r[1], j + 1)); for (j = 1; j < nR + 2; j++) { var l = I.length - (nR + 2 - j) * 6; I[l] = punt(r[1], j); I[l + 1] = punt(r[0], j); I[l + 3] = punt(r[1], j); } });
  /* 3. de vorm per hoogte en richting */
  function leeg() { var r = []; for (var j = 0; j < nY; j++) r.push(new Float32Array(nH)); return r; }
  function meet(d, R, van, tot) { for (var i = 0; i < d.I.length; i += 3) for (var m = 0; m < 7; m++) { var w = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [.34, .33, .33]][m], a = d.I[i] * 3, c = d.I[i + 1] * 3, e = d.I[i + 2] * 3, x = d.P[a] * w[0] + d.P[c] * w[1] + d.P[e] * w[2], y = d.P[a + 1] * w[0] + d.P[c + 1] * w[1] + d.P[e + 1] * w[2], zz = d.P[a + 2] * w[0] + d.P[c + 2] * w[1] + d.P[e + 2] * w[2]; if (y < van || y > tot) continue; var j = Math.round((y - y0) / st); if (j < 0 || j >= nY) continue; var ax = Math.abs(x) - S.x, ay = y - S.y; if (d === D && ax * 0.35 - ay * 0.94 < 0.12 && ax > -0.03) continue; var h = Math.round((Math.atan2(x, zz - cz) / tau + 1) * nH) % nH; R[j][h] = Math.max(R[j][h], Math.hypot(x, zz - cz)); } }
  function vul(R) { R.forEach(function (r) { var o = r.slice(0); for (var i = 0; i < nH; i++) if (!o[i]) for (var d = 1; d < nH / 2; d++) { var p = o[(i + d) % nH], t = o[(i + nH - d) % nH]; if (p || t) { r[i] = p && t ? (p + t) / 2 : p || t; break; } } }); }
  var RB = leeg(), RS = leeg(); L.forEach(function (d) { meet(d, RB, y0 - st, band + 0.02); }); meet(D, RS, band + 0.015, 9); vul(RB); vul(RS);
  if (V.recht && !window.GEENSMAL) {
    var ref = new Float32Array(nH), rj = Math.round((S.y - 0.27 - y0) / st), lim = []; for (i = 0; i < nH; i++) { for (j = -2; j <= 2; j++) ref[i] += RS[klem(rj + j, 0, nY - 1)][i] / 5; }
    for (q = 0; q < 3; q++) ref = ref.map(function (v, i) { return (v * 2 + ref[(i + 1) % nH] + ref[(i + nH - 1) % nH]) / 4; });
    for (i = 0; i < nH; i++) { var hc = Math.cos(i / nH * tau), hz = hc * hc; lim[i] = ref[i] + V.recht[0] * (1 - hz) + (hc > 0 ? V.recht[1] : V.recht[2]) * hz; }
    /* smal(y, richting, straal): waar de stof van de broek komt */
    var pp = V.pijp && !window.GEENPIJP && pijpen(k, L, cz, nH, V.pijp);
    var smal = function (x, y, zz) { var r = Math.hypot(x, zz), hh = (Math.atan2(x, zz) / tau + 1) * nH, h0 = Math.floor(hh), u = hh - h0, m = lim[h0 % nH] * (1 - u) + lim[(h0 + 1) % nH] * u - V.vrij, f = pp ? 1 : trap(y0 - V.los, y0 + 0.012, y); if (pp && y < y0) m += (pp.r[h0 % nH] * (1 - u) + pp.r[(h0 + 1) % nH] * u - m) * (y0 - y) / (y0 - pp.y); return r > m ? 1 + (m + (r - m) * 0.06 - r) / r * f : 1; };
    L.forEach(function (d) { for (var i = 0; i < d.n; i++) { var y = d.P[i * 3 + 1]; if (y < (pp ? pp.y : y0 - V.los)) continue; var g = smal(d.P[i * 3], y, d.P[i * 3 + 2] - cz); if (g !== 1) { d.P[i * 3] *= g; d.P[i * 3 + 2] = cz + (d.P[i * 3 + 2] - cz) * g; } } schrijf(d); });
    RB = leeg(); L.forEach(function (d) { meet(d, RB, y0 - st, band + 0.02); }); vul(RB);
  }
  for (q = 0; q < 2; q++) RB = RB.map(function (r) { return r.map(function (v, i) { return v ? Math.max(v, (v * 2 + r[(i + 1) % nH] + r[(i + nH - 1) % nH]) / 4) : 0; }); });
  var R = leeg(); for (i = 0; i < nH; i++) {
    var pt = [], om = []; for (j = 0; j < nY; j++) { var v = Math.max(RB[j][i] ? RB[j][i] + V.vrij : 0, RS[j][i]); if (v) pt.push([j, v]); }
    pt.forEach(function (p) { while (om.length > 1) { var A = om[om.length - 2], C = om[om.length - 1]; if ((C[0] - A[0]) * (p[1] - A[1]) - (C[1] - A[1]) * (p[0] - A[0]) >= 0) om.pop(); else break; } om.push(p); });   /* omhullende van boven naar onder */
    for (j = 0; j < nY; j++) { var g = 1; while (g < om.length - 1 && om[g][0] < j) g++; var A = om[g - 1], C = om[g], recht = A && C ? A[1] + (C[1] - A[1]) * klem((j - A[0]) / (C[0] - A[0]), 0, 1) : 0, eigen = Math.max(RB[j][i] ? RB[j][i] + V.vrij : 0, RS[j][i]) || recht; R[j][i] = eigen + (recht - eigen) * V.hang; }
  }
  for (q = 0; q < 4; q++) R = R.map(function (r, j) { var o = R[Math.max(0, j - 1)], u = R[Math.min(nY - 1, j + 1)]; return r.map(function (v, i) { return Math.max(RB[j][i] ? RB[j][i] + V.vrij * 0.8 : 0, (v * 2 + r[(i + 1) % nH] + r[(i + nH - 1) % nH] + o[i] + u[i]) / 6); }); });
  function straal(y, x, zz) { var hh = (Math.atan2(x, zz) / tau + 1) * nH, h0 = Math.floor(hh), u = hh - h0, jj = klem((y - y0) / st, 0, nY - 1.001), j0 = Math.floor(jj), v = jj - j0; return (R[j0][h0 % nH] * (1 - u) + R[j0][(h0 + 1) % nH] * u) * (1 - v) + (R[j0 + 1][h0 % nH] * (1 - u) + R[j0 + 1][(h0 + 1) % nH] * u) * v; }
  var top = S.y - 0.2;
  var zoom = D.zoom = new Float32Array(n).fill(9);
  for (i = 0; i < n; i++) {
    var x = P[i * 3], y = P[i * 3 + 1], zz = P[i * 3 + 2] - cz, r = Math.hypot(x, zz); if (y < band + 0.05) zoom[i] = rij[i] ? 0 : Math.max(0, y - y0); if (y > top || r < 0.02) continue; var ax = Math.abs(x) - S.x, ay = y - S.y; if (ax * 0.35 - ay * 0.94 < 0.12 && ax > -0.03) continue;
    var h = Math.atan2(x, zz), doel = straal(y, x, zz), f = 1 - trap(top - 0.09, top, y), diep = 1 - trap(y0, band + 0.07, y);
    doel += V.plooi * diep * (0.55 + 0.6 * Math.sin(h * 7 + 0.6) * Math.sin(h * 3 + 1.1) + 0.45 * Math.sin(h * 11 + 2.2 + y * 9)) - rij[i] * 0.0028;
    var g = 1 + (doel - r) * (doel > r ? f : f * (1 - trap(band - 0.02, band + 0.05, y))) / r; P[i * 3] = x * g; P[i * 3 + 2] = cz + zz * g;
    if (y < y0 + 0.05) P[i * 3 + 1] += (Math.cos(h) * 0.006 - 0.004 + Math.abs(Math.sin(h)) * 0.01) * (1 - (y - y0) / 0.05);   /* de zoom loopt niet kaarsrecht: opzij iets hoger, achteraan iets lager */
  }
  D.P = P; D.B = B; D.W = W; D.N = new Float32Array(n * 3); D.n = n; D.I = n > 65535 ? new Uint32Array(I) : new Uint16Array(I); D.zelfde = null; D.geo.setIndex(new T.BufferAttribute(D.I, 1)); if (uv) D.geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2));
  Object.keys(D.geo.attributes).forEach(function (a) { if (!/^(position|normal|uv|skinIndex|skinWeight)$/.test(a)) D.geo.deleteAttribute(a); });
  /* 4. het pand beweegt met de broek mee, anders komt een dij erdoor */
  L.forEach(function (d) { for (var i = 0; i < d.n; i++) for (var q = 0; q < 4; q++) { if (q < 3) BR.P.push(d.P[i * 3 + q]); BR.B.push(d.B[i * 4 + q]); BR.W.push(d.W[i * 4 + q]); } }); BR.zoek = rooster(BR.P, BR.P.length / 3);
  volg(D, BR, function (x, y) { return 1 - trap(band - 0.01, band + 0.09, y); }); gladBot(D, 6, function (x, y) { return y < band + 0.14 ? 0.6 : 0; }); schrijf(D);
}
/* versie 233 (vraag van Victor: de broek is nog zo wijd aan de pijpen, laat ze aansluiten zoals het shirt): elke pijp ligt rond het eigen been, met ruim = hoeveel lucht er blijft [buiten, binnen, vooraan, achteraan].
   Boven de pijp loopt de stof recht van de zoom van het shirt naar het been: daarvoor geeft dit de omtrek van beide pijpen samen terug, per richting rond het lijf, op hoogte y */
function pijpen(k, L, cz, nH, ruim) {
  var H = k.huid, A = k.bot.LeftUpLeg, B = k.bot.LeftLeg, nA = 36, st = 0.015, tau = Math.PI * 2, yb = 9, kr = 9, i, j, q, m = [9, -9, 9, -9];
  L.forEach(function (d) { for (var i = 0; i < d.n; i++) { yb = Math.min(yb, d.P[i * 3 + 1]); if (Math.abs(d.P[i * 3]) < 0.004) kr = Math.min(kr, d.P[i * 3 + 1]); } });
  for (i = 0; i < H.n; i++) { var x = H.P[i * 3], y = H.P[i * 3 + 1], z = H.P[i * 3 + 2]; if (x < 0.02 || x > 0.32 || Math.abs(y - yb - 0.02) > 0.02) continue; m[0] = Math.min(m[0], x); m[1] = Math.max(m[1], x); m[2] = Math.min(m[2], z); m[3] = Math.max(m[3], z); }
  if (m[1] < 0 || kr > 8) return null;
  /* het midden van het bovenbeen, evenwijdig met het bot */
  var hx = (B.x - A.x) / (B.y - A.y), hz = (B.z - A.z) / (B.y - A.y), ox = (m[0] + m[1]) / 2 - hx * (yb + 0.02), oz = (m[2] + m[3]) / 2 - hz * (yb + 0.02), lo = yb - 0.03, nY = Math.ceil((A.y - lo) / st) + 1, R = [], jt = 0; for (j = 0; j < nY; j++) R.push(new Float32Array(nA));
  for (i = 0; i < H.I.length; i += 3) for (q = 0; q < 7; q++) { var w = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [.34, .33, .33]][q], a = H.I[i] * 3, c = H.I[i + 1] * 3, e = H.I[i + 2] * 3; y = H.P[a + 1] * w[0] + H.P[c + 1] * w[1] + H.P[e + 1] * w[2]; j = Math.round((y - lo) / st); if (j < 0 || j >= nY) continue; x = Math.abs(H.P[a] * w[0] + H.P[c] * w[1] + H.P[e] * w[2]); if (x > 0.32) continue; z = H.P[a + 2] * w[0] + H.P[c + 2] * w[1] + H.P[e + 2] * w[2]; var dx = x - ox - hx * y, dz = z - oz - hz * y, s = Math.round((Math.atan2(dx, dz) / tau + 1) * nA) % nA; R[j][s] = Math.max(R[j][s], Math.hypot(dx, dz)); }
  for (j = 0; j < nY; j++) { for (i = 0, q = 0; i < nA; i++) if (R[j][i]) q++; if (q > nA * 0.85) jt = j; } if (!jt) return null;
  for (j = 0; j < nY; j++) for (i = 0; i < nA; i++) if (j > jt) R[j][i] = R[jt][i]; else if (!R[j][i]) R[j][i] = Math.max(R[j][(i + 1) % nA], R[j][(i + nA - 1) % nA], j ? R[j - 1][i] : 0);
  for (q = 0; q < 3; q++) R = R.map(function (r, j) { var o = R[Math.max(0, j - 1)], u = R[Math.min(nY - 1, j + 1)]; return r.map(function (v, i) { return Math.max(v - 0.001, (v * 2 + r[(i + 1) % nA] + r[(i + nA - 1) % nA] + o[i] + u[i]) / 6); }); });
  /* stof hangt recht naar beneden vanaf het dikste stuk van het been, ze volgt het niet naar binnen */
  var V = R.map(function (r) { return r.slice(0); }); for (j = nY - 2; j >= 0; j--) for (i = 0; i < nA; i++) V[j][i] = Math.max(V[j][i], V[j + 1][i] - 0.0004);
  function been(R, y, h) { var hh = (h / tau + 1) * nA, h0 = Math.floor(hh), u = hh - h0, jj = klem((y - lo) / st, 0, nY - 1.001), j0 = Math.floor(jj), v = jj - j0; return (R[j0][h0 % nA] * (1 - u) + R[j0][(h0 + 1) % nA] * u) * (1 - v) + (R[j0 + 1][h0 % nA] * (1 - u) + R[j0 + 1][(h0 + 1) % nA] * u) * v; }
  function lucht(h) { var s = Math.sin(h), c = Math.cos(h); return ruim[s > 0 ? 0 : 1] * s * s + ruim[c > 0 ? 2 : 3] * c * c; }
  var yt = lo + jt * st;
  L.forEach(function (d) {
    for (var i = 0; i < d.n; i++) { var y = d.P[i * 3 + 1]; if (y >= kr) continue; var x = d.P[i * 3], s = x < 0 ? -1 : 1, mx = ox + hx * y, mz = oz + hz * y, dx = Math.abs(x) - mx, dz = d.P[i * 3 + 2] - mz, r = Math.hypot(dx, dz) || 0.001, h = Math.atan2(dx, dz), b = been(R, y, h), t = been(V, y, h) + lucht(h), n = r > t ? t + (r - t) * 0.06 : y < yt && r < b + 0.007 ? b + 0.007 : r, g = 1 + (n / r - 1) * trap(kr, kr - 0.07, y); d.P[i * 3] = s * (mx + dx * g); d.P[i * 3 + 2] = mz + dz * g; }
    d.zelfde = null; volg(d, H, function (x, y) { return 0.9 * (1 - trap(yt - 0.05, yt + 0.01, y)); }); gladBot(d, 4, function (x, y) { return 0.6 * (1 - trap(yt, yt + 0.08, y)); });
  });
  var O = new Float32Array(nH), yo = yt - 0.01; for (i = 0; i < 360; i++) { h = i / 360 * tau; var r = been(V, yo, h) + lucht(h), px = ox + hx * yo + Math.sin(h) * r, pz = oz + hz * yo + Math.cos(h) * r - cz, l = Math.hypot(px, pz); if (px > 0) [1, -1].forEach(function (s) { var a = Math.round((Math.atan2(px * s, pz) / tau + 1) * nH) % nH; O[a] = Math.max(O[a], l); }); } var h;
  for (var U = O.slice(0), i1 = 0; i1 < nH; i1++) if (!U[i1]) for (q = 1; q < nH / 2; q++) { var p1 = U[(i1 + q) % nH], p2 = U[(i1 + nH - q) % nH]; if (p1 || p2) { O[i1] = p1 && p2 ? (p1 + p2) / 2 : p1 || p2; break; } }
  for (q = 0; q < 2; q++) O = O.map(function (v, i) { return (v * 2 + O[(i + 1) % nH] + O[(i + nH - 1) % nH]) / 4; });
  return { y: yo, r: O, kr: kr, yt: yt };
}
/* vraag van Victor: de vlakken onder de oksels leken niet op een mens. Het shirt liep daar in een punt tot in de arm, met rechte schuine vlakken naar voren en een knik boven de broek.
   Een ribbenkast is rond: elke hoogte wordt een afgeronde ellips die van de broek tot de oksel gelijkmatig breder wordt en net tegen de arm stopt. Voor- en achterkant blijven staan */
function ribben(D, b, ar, band, breed) {
  var P = D.P, S = b.LeftArm, nY = 40, st = (S.y - band) / (nY - 1), V = [], A = [], i, j, W0 = 0, W1 = S.x * breed;
  function romp(x, y) { var a = Math.abs(x) - S.x, c = y - S.y; return trap(0.062, 0.088, -(c * ar.x - a * ar.y)); }
  for (j = 0; j < nY; j++) { V.push(-9); A.push(9); }
  for (i = 0; i < D.n; i++) {
    var a = Math.abs(P[i * 3]), y = P[i * 3 + 1], z = P[i * 3 + 2]; if (y > band - 0.004 && y < band + 0.028) W0 = Math.max(W0, a); if (a > 0.05) continue;
    for (j = Math.max(0, Math.floor((y - band - 0.02) / st)); j <= Math.min(nY - 1, Math.ceil((y - band + 0.02) / st)); j++) { V[j] = Math.max(V[j], z); A[j] = Math.min(A[j], z); }
  }
  if (!W0) return; for (j = 1; j < nY; j++) { if (V[j] < -8) V[j] = V[j - 1]; if (A[j] > 8) A[j] = A[j - 1]; }
  for (i = 0; i < D.n; i++) {
    var x = P[i * 3]; y = P[i * 3 + 1]; z = P[i * 3 + 2]; var f = romp(x, y) * trap(band, band + 0.05, y) * (1 - trap(S.y - 0.1, S.y - 0.02, y)); if (f < 0.01) continue;
    var q = klem((y - band) / st, 0, nY - 1.001), v = V[Math.floor(q)], h = A[Math.floor(q)], c = (v + h) / 2, d = (v - h) / 2, W = W0 + (W1 - W0) * klem((y - band) / (S.y - 0.1 - band), 0, 1), dx = Math.abs(x) / W, dz = Math.abs(z - c) / d, r = Math.pow(Math.pow(dx, 2.3) + Math.pow(dz, 2.3), 1 / 2.3);
    if (r < 0.2) continue; f *= trap(0.3, 0.62, dx / r) * 0.95; P[i * 3] = x + (x / r - x) * f; P[i * 3 + 2] = z + (c + (z - c) / r - z) * f;
  }
  glad(D, 4, function (x, y) { return romp(x, y) * trap(band + 0.02, band + 0.07, y) * trap(0.08, 0.13, Math.abs(x)) * (1 - trap(S.y - 0.06, S.y, y)) * 0.7; });
}
/* de lijn van nek naar schouder: huid en stof zakken samen (onder de kraag zit geen huid, dus nooit alleen de stof), zodat ze schuin aflopen in plaats van opgetrokken te staan */
K.SCHOUDER = { m: { nek: 0.024, in: 0 }, v: { nek: 0.007, in: 0.024 } };
function nekschuin(k) {
  var V = K.SCHOUDER[k.g === 'v' ? 'v' : 'm'], S = k.bot.LeftArm, N = k.bot.Neck, z = V.nek; if (!z) return;
  var kop = {}; Object.keys(k.nr).forEach(function (n) { if (/^head|jaw|eye|tongue/i.test(n)) kop[k.nr[n]] = 1; });   /* wat bij het hoofd hoort blijft staan, anders zakt de kin mee */
  Object.keys(k.D).forEach(function (n) { if (/hair|eye|sneaker|short|skirt/i.test(n)) return; k.D[n].forEach(function (D) {
    var P = D.P, raak = false; for (var i = 0; i < D.n; i++) { var a = Math.abs(P[i * 3]), y = P[i * 3 + 1], f = (1 - trap(S.x * 0.65, S.x * 1.08, a)) * trap(S.y - 0.07, S.y + 0.02, y) * (1 - trap(N.y + 0.03, N.y + 0.08, y)), hw = 0; if (f <= 0.001) continue; for (var q = 0; q < 4; q++) if (kop[D.B[i * 4 + q]]) hw += D.W[i * 4 + q]; f *= 1 - trap(0, 0.6, hw); if (f > 0.001) { P[i * 3 + 1] = y - z * f; raak = true; } }
    if (raak) { D.zelfde = null; schrijf(D); }
  }); });
}
/* gezien door Victor: het leek alsof er geen sleutelbeen was. Het zit wel in het skelet, maar huid en stof volgden het maar voor 10 tot 17 %: de arm trok alles mee tot bijna aan de nek, daarom boog de schouder raar.
   Nu hangt alles tussen nek en schouderkop aan het sleutelbeen, en begint de arm pas aan de schouderkop. De borstspier en de oksel (onder het gewricht) blijven met de arm meegaan */
function schoudergordel(k) {
  var S = k.bot.LeftArm, C = k.bot.LeftShoulder, N = k.bot.Neck, ar = k.bot.LeftForeArm.clone().sub(S).normalize(), len = S.x - C.x;
  Object.keys(k.D).forEach(function (n) { if (/hair|eye|sneaker|short|skirt/i.test(n)) return; k.D[n].forEach(function (D) {
    var raak = false;
    for (var i = 0; i < D.n; i++) {
      var x = D.P[i * 3], a = Math.abs(x), y = D.P[i * 3 + 1]; if (y < S.y - 0.2 || a < C.x || a > S.x + 0.12) continue; var zij = x > 0 ? 'Left' : 'Right', nA = k.nr[zij + 'Arm'], nS = k.nr[zij + 'Shoulder'], b = {}, som = 0, q;
      for (q = 0; q < 4; q++) if (D.W[i * 4 + q]) { b[D.B[i * 4 + q]] = (b[D.B[i * 4 + q]] || 0) + D.W[i * 4 + q]; som += D.W[i * 4 + q]; } if (!som) continue;
      var t = (a - S.x) * ar.x + (y - S.y) * ar.y, wA = (b[nA] || 0) / som * trap(-0.12, 0.01, t), g = 0.85 * trap(0.12, 0.72, (a - C.x) / len) * trap(S.y - 0.19, S.y - 0.06, y) * (1 - trap(N.y - 0.045, N.y + 0.01, y)), rest = 0, wS = (b[nS] || 0) / som;
      Object.keys(b).forEach(function (j) { if (+j !== nA && +j !== nS) rest += b[j]; }); var R = 1 - wA, nw = Math.min(R, Math.max(wS, R * g)); if (rest <= 0 && nw < R) nw = R;
      Object.keys(b).forEach(function (j) { if (+j !== nA && +j !== nS) b[j] = rest ? b[j] / rest * (R - nw) : 0; }); b[nA] = wA; b[nS] = nw;
      var l = Object.keys(b).filter(function (j) { return b[j] > 0.001; }).sort(function (p, r) { return b[r] - b[p]; }).slice(0, 4), tot = 0; l.forEach(function (j) { tot += b[j]; }); for (q = 0; q < 4; q++) { D.B[i * 4 + q] = l[q] == null ? 0 : +l[q]; D.W[i * 4 + q] = l[q] == null ? 0 : b[l[q]] / tot; } raak = true;
    }
    if (raak) { D.geo.setAttribute('skinIndex', new T.BufferAttribute(D.B, 4)); D.geo.setAttribute('skinWeight', new T.BufferAttribute(D.W, 4)); }
  }); });
}
/* gezien door Victor (opslag, arm omhoog): het leek alsof de arm van het lijf gedraaid was. Een bovenarm draait om zijn eigen as, en al die draai zat precies in het gewricht: de schouder werd dichtgeknepen als een snoeppapiertje.
   In een echt lichaam draait de spier geleidelijk mee. Daarom krijgt elke arm twee hulpbotten naast de bovenarm: het eerste wijst even ver mee maar draait niet om de as (de schouderkop), het tweede draait half mee (midden van de bovenarm).
   Ze zetten zichzelf goed telkens als het model bijgewerkt wordt, dus niets anders hoeft ze te kennen. De naam eindigt op Arm, zodat alles wat naar armen zoekt ze meetelt */
function rolZet(b) {
  var d = b.userData.rol, A = b.arm; if (!A) { if (!d || !b.parent) return; A = b.arm = b.parent.children.filter(function (c) { return c.name === d.arm; })[0]; if (!A) return; b.r = { u: new T.Vector3().fromArray(d.u), L: new T.Vector3().fromArray(d.L), h: new T.Quaternion().fromArray(d.h), v: new T.Vector3(), q: new T.Quaternion() }; }
  var r = b.r; b.position.copy(A.position); b.scale.copy(A.scale); r.v.copy(r.u).applyQuaternion(A.quaternion); b.quaternion.setFromUnitVectors(r.L, r.v).multiply(r.h); if (!d.deel) return;
  /* zoveel draait de arm nog om zijn as. Voorbij 110 graden loopt het deel weer terug naar 0, anders klapt het bij 180 graden plots naar de andere kant */
  r.q.copy(b.quaternion).invert().multiply(A.quaternion); var t = 2 * Math.atan2(r.q.x * r.u.x + r.q.y * r.u.y + r.q.z * r.u.z, r.q.w); t -= Math.round(t / 6.2832) * 6.2832;
  var a = Math.abs(t); b.quaternion.multiply(r.q.setFromAxisAngle(r.u, Math.sign(t) * d.deel * (a < 1.92 ? a : 1.92 * Math.max(0, 3.1416 - a) / 1.2216)));
}
function rolBotten(k, M) {
  if (!K.Rol) K.Rol = class extends T.Bone { updateMatrixWorld(f) { rolZet(this); super.updateMatrixWorld(f); } };
  var sks = [], nieuw = {}; M.gltf.scene.traverse(function (o) { if (o.isSkinnedMesh && sks.indexOf(o.skeleton) < 0) sks.push(o.skeleton); });
  ['Left', 'Right'].forEach(function (zij) {
    var W = function (n) { return k.inv[zij + n].clone().invert(); }, qp = new T.Quaternion(), qa = new T.Quaternion(), p = new T.Vector3(), sc = new T.Vector3(); W('Shoulder').decompose(p, qp, sc); W('Arm').decompose(p, qa, sc);
    var q0 = qp.clone().invert().multiply(qa), u = k.bot[zij + 'ForeArm'].clone().applyMatrix4(k.inv[zij + 'Arm']).normalize(), L = v3(zij === 'Left' ? 1 : -1, -1, 0.5).applyQuaternion(qp.invert()).normalize(), h = new T.Quaternion().setFromUnitVectors(u.clone().applyQuaternion(q0), L).multiply(q0);
    sks.forEach(function (sk) {
      var A = sk.bones.filter(function (b) { return kort(b) === zij + 'Arm'; })[0]; if (!A) return;
      [0, 0.5].forEach(function (deel, j) {
        var naam = zij + 'Rol' + j + 'Arm', b = nieuw[A.uuid + naam]; if (!b) { b = nieuw[A.uuid + naam] = new K.Rol(); b.name = A.name.replace(zij + 'Arm', naam); b.userData.rol = { arm: A.name, deel: deel, u: u.toArray(), L: L.toArray(), h: h.toArray() }; A.parent.add(b); }
        k.nr[naam] = sk.bones.length; sk.bones.push(b); sk.boneInverses.push(sk.boneInverses[sk.bones.indexOf(A)].clone());
      });
      sk.init(); if (sk.boneTexture) { sk.boneTexture.dispose(); sk.boneTexture = null; }
    });
  });
  M.gltf.scene.updateMatrixWorld(true);
  var S = k.bot.LeftArm, ar = k.bot.LeftForeArm.clone().sub(S), len = ar.length(); ar.divideScalar(len);
  Object.keys(k.D).forEach(function (n) { if (/hair|eye|sneaker|short|skirt/i.test(n)) return; k.D[n].forEach(function (D) {
    var raak = false;
    for (var i = 0; i < D.n; i++) {
      var zij = D.P[i * 3] > 0 ? 'Left' : 'Right', nA = k.nr[zij + 'Arm'], b = {}, w = 0, q; for (q = 0; q < 4; q++) if (D.W[i * 4 + q]) { b[D.B[i * 4 + q]] = (b[D.B[i * 4 + q]] || 0) + D.W[i * 4 + q]; } w = b[nA]; if (!w) continue;
      var r = klem((((Math.abs(D.P[i * 3]) - S.x) * ar.x + (D.P[i * 3 + 1] - S.y) * ar.y + (D.P[i * 3 + 2] - S.z) * ar.z) / len - 0.12) / 0.73, 0, 1); if (r >= 1) continue; delete b[nA];
      if (r < 0.5) b[k.nr[zij + 'Rol0Arm']] = w * (1 - 2 * r); else b[nA] = w * (2 * r - 1); b[k.nr[zij + 'Rol1Arm']] = w * (r < 0.5 ? 2 * r : 2 - 2 * r);
      var l = Object.keys(b).filter(function (j) { return b[j] > 0.001; }).sort(function (p, t) { return b[t] - b[p]; }).slice(0, 4), tot = 0; l.forEach(function (j) { tot += b[j]; }); for (q = 0; q < 4; q++) { D.B[i * 4 + q] = l[q] == null ? 0 : +l[q]; D.W[i * 4 + q] = l[q] == null ? 0 : b[l[q]] / tot; } raak = true;
    }
    if (raak) { D.geo.setAttribute('skinIndex', new T.BufferAttribute(D.B, 4)); D.geo.setAttribute('skinWeight', new T.BufferAttribute(D.W, 4)); }
  }); });
}
/* versie 231 (vraag van Victor: de kledij veel mooier): een echt tennisrokje met plooien. Het rokje van het model was een strak buisje dat aan beide benen plakte, waardoor het op een broek leek.
   Dit rokje hangt aan een ring van zestien kleine botten rond de heup. Elk bot houdt zijn baan stof buiten de dijen (rokZet, alleen als een been bewoog) en zwaait mee met draaien, starten en stoppen (K.leef, een keer per beeld) */
var ROK = { bot: 16, plooi: 36, fase: [0, 0.2, 0.41, 0.62, 0.82, 0.92], rij: 18, wijd: [0.03, 0.0], ruim: 0.012, hang: 0.7, slank: 0.45, vrij: 0.018, veer: 0.008, top: 1.65, naast: 0.5, tent: 0.2, wind: 0.45, trek: 0.6, hoog: 0.42 }, ROKP = [[0, 0, 0], [0, 0, 0]];   /* versie 233 (vraag van Victor: het rokje is nog zo wijd): wijd = hoeveel het per meter breder wordt [opzij, vooraan en achteraan], hang = hoeveel van haar schuinte de stof laat zakken, dus hoe recht ze naar beneden valt, tot ze een been raakt */
function rokVorm(k, M) {
  var L = k.D['Fitted mini skirt'], D = L && L[0], b = k.bot, tau = Math.PI * 2, nH = 72, st = 0.0125, i, j, q; if (!D) return false;
  var y0 = 9, y1 = -9, z0 = 9, z1 = -9, hy = b.LeftUpLeg.y; for (i = 0; i < D.n; i++) { var y = D.P[i * 3 + 1]; y0 = Math.min(y0, y); y1 = Math.max(y1, y); if (y > hy - 0.05) { z0 = Math.min(z0, D.P[i * 3 + 2]); z1 = Math.max(z1, D.P[i * 3 + 2]); } }
  var cz = (z0 + z1) / 2, nY = Math.ceil((y1 - y0) / st) + 1, R = [], sk = null; for (j = 0; j < nY; j++) R.push(new Float32Array(nH));
  M.gltf.scene.traverse(function (o) { if (o.isSkinnedMesh && !sk) sk = o.skeleton; });
  for (i = 0; i < D.I.length; i += 3) for (q = 0; q < 7; q++) { var w = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [.34, .33, .33]][q], a = D.I[i] * 3, c = D.I[i + 1] * 3, e = D.I[i + 2] * 3, x = D.P[a] * w[0] + D.P[c] * w[1] + D.P[e] * w[2], z = D.P[a + 2] * w[0] + D.P[c + 2] * w[1] + D.P[e + 2] * w[2] - cz; y = D.P[a + 1] * w[0] + D.P[c + 1] * w[1] + D.P[e + 1] * w[2]; j = klem(Math.round((y - y0) / st), 0, nY - 1); var h = Math.round((Math.atan2(x, z) / tau + 1) * nH) % nH; R[j][h] = Math.max(R[j][h], Math.hypot(x, z)); }
  R.forEach(function (r, j) { for (var i = 0; i < nH; i++) if (!r[i]) r[i] = r[(i + 1) % nH] || r[(i + nH - 1) % nH] || (R[Math.max(0, j - 1)][i] || 0.18); });
  /* van de heup naar beneden iets wijder, en rond (geen deuk tussen de benen) */
  var jh = klem(Math.round((hy - 0.075 - y0) / st), 1, nY - 1); for (j = jh - 1; j >= 0; j--) for (i = 0; i < nH; i++) { var hc = Math.cos(i / nH * tau); var wd = window.WIJDROK ? Math.max(R[jh][i] + (jh - j) * st * (0.07 + 0.1 * hc * hc), Math.min(R[j][i], R[jh][i] + (jh - j) * st * 0.2)) : R[jh][i] + (jh - j) * st * (ROK.wijd[0] + (ROK.wijd[1] - ROK.wijd[0]) * hc * hc); R[j][i] = wd; }
  for (q = 0; q < 6; q++) R = R.map(function (r, j) { var o = R[Math.max(0, j - 1)], u = R[Math.min(nY - 1, j + 1)]; return r.map(function (v, i) { return (v * 2 + r[(i + 1) % nH] + r[(i + nH - 1) % nH] + o[i] + u[i]) / 6; }); });
  /* de heupen van het model zijn breed: opzij wat smaller, vooral bovenaan */
  R = R.map(function (r, j) { var sm = 0.88 + 0.07 * klem((hy - (y0 + j * st)) / 0.26, 0, 1); return r.map(function (v, i) { var s = Math.sin(i / nH * tau); return v * Math.sqrt(s * s * sm * sm + 1 - s * s); }); });
  function straal(y, h) { var hh = (h / tau + 1) * nH, h0 = Math.floor(hh), u = hh - h0, jj = klem((y - y0) / st, 0, nY - 1.001), j0 = Math.floor(jj), v = jj - j0; return (R[j0][h0 % nH] * (1 - u) + R[j0][(h0 + 1) % nH] * u) * (1 - v) + (R[j0 + 1][h0 % nH] * (1 - u) + R[j0 + 1][(h0 + 1) % nH] * u) * v; }
  var F = ROK.fase, nK = ROK.plooi * F.length + 1, nR = ROK.rij + 2, n = nK * nR, P = new Float32Array(n * 3), B = new Uint16Array(n * 4), W = new Float32Array(n * 4), uv = new Float32Array(n * 2), I = [], bas = sk.bones.length, nb = ROK.bot, hip = k.nr.Hips;
  for (j = 0; j < nR; j++) for (i = 0; i < nK; i++) {
    var f = F[i % F.length], pl = (Math.floor(i / F.length) + f) / ROK.plooi, v = Math.min(j, ROK.rij - 1) / (ROK.rij - 1), t = j * nK + i; h = pl * tau; y = y1 + (y0 - y1) * v; var in1 = j >= ROK.rij ? j - ROK.rij + 1 : 0;
    var s = f < 0.82 ? f / 0.82 : (1 - f) / 0.18, r = straal(y, h) + (s - 0.55) * (0.0012 + 0.0085 * trap(hy + 0.02, y0, y)) - in1 * 0.0016; P[t * 3] = Math.sin(h) * r; P[t * 3 + 2] = cz + Math.cos(h) * r; P[t * 3 + 1] = y + (in1 ? in1 * 0.006 - 0.005 : 0); uv[t * 2] = pl * 2.2; uv[t * 2 + 1] = y * 2;
    var g = 1 - trap(hy - 0.06, hy + 0.05, y), bb = pl * nb, b0 = Math.floor(bb) % nb, u = bb - Math.floor(bb); u = u * u * (3 - 2 * u); B[t * 4] = hip; W[t * 4] = 1 - g; B[t * 4 + 1] = bas + b0; W[t * 4 + 1] = g * (1 - u); B[t * 4 + 2] = bas + (b0 + 1) % nb; W[t * 4 + 2] = g * u;
    if (j < nR - 1 && i < nK - 1) I.push(t, t + nK, t + 1, t + 1, t + nK, t + nK + 1);
  }
  D.P = P; D.B = B; D.W = W; D.n = n; D.I = new Uint16Array(I); D.N = new Float32Array(n * 3); D.zelfde = null; var geo = D.geo; Object.keys(geo.attributes).forEach(function (a) { geo.deleteAttribute(a); }); geo.setIndex(new T.BufferAttribute(D.I, 1)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setAttribute('skinIndex', new T.BufferAttribute(B, 4)); geo.setAttribute('skinWeight', new T.BufferAttribute(W, 4)); schrijf(D);
  L.slice(1).forEach(function (d) { d.geo.setDrawRange(0, 0); }); k.D['Fitted mini skirt'] = [D]; k.rok = { cz: cz, y0: y0, y1: y1, nK: nK, D: D }; return true;
}
function rokBotten(k, M) {
  if (!K.Rok) K.Rok = class extends T.Bone { updateMatrixWorld(f) { rokZet(this); super.updateMatrixWorld(f); } };
  var r = k.rok, D = r.D, nb = ROK.bot, b = k.bot, py = b.LeftUpLeg.y + 0.01, H = k.inv.Hips.clone().invert(), sks = [], stap = (r.nK - 1) / nb, i, j, q, ring = [], maat = [], hang = [];
  /* per bot: het draaipunt op de stof, en de punten van de stof die het vrij van de benen houdt [naar buiten, opzij, omlaag]: zijn eigen baan en die halverwege de buren */
  for (i = 0; i < nb; i++) {
    var kol = Math.round(i * stap), h = i / nb * Math.PI * 2, n = [Math.sin(h), Math.cos(h)], pr = 0, vorig = null, lijn = [];
    for (j = 0; j < ROK.rij; j++) { var t = j * r.nK + kol, y = D.P[t * 3 + 1], ra = Math.hypot(D.P[t * 3], D.P[t * 3 + 2] - r.cz); if (vorig && vorig[0] >= py && y < py) pr = vorig[1] + (ra - vorig[1]) * (vorig[0] - py) / (vorig[0] - y); vorig = [y, ra]; }
    for (j = 2; j < ROK.rij; j += 3) for (q = -1; q < 2; q++) { t = j * r.nK + (Math.round((i + q * 0.5) * stap) + r.nK - 1) % (r.nK - 1); var dx = D.P[t * 3] - n[0] * pr, dz = D.P[t * 3 + 2] - r.cz - n[1] * pr; if (D.P[t * 3 + 1] < py) lijn.push(dx * n[0] + dz * n[1], dx * n[1] - dz * n[0], py - D.P[t * 3 + 1]); }
    ring.push(n[0] * pr, py, r.cz + n[1] * pr); maat.push(n, lijn); hang.push(window.WIJDROK ? 0 : -ROK.hang * Math.max(0, Math.atan2(vorig[1] - pr, py - vorig[0])));
  }
  /* hoe dik is het bovenbeen, per tiende van de lengte en in zestien richtingen (0 = buitenkant, 4 = voorkant). Hoger dan de zoom heeft het model geen huid: daar loopt de maat gewoon door */
  var S = k.huid, dik = [], A = b.LeftUpLeg, bt = b.LeftLeg.clone().sub(A), l2 = bt.lengthSq(), zv = v3(0, 0, 1).addScaledVector(bt, -bt.z / l2).normalize(), xb = v3(0, 0, 0).crossVectors(zv, bt).normalize(); if (xb.x < 0) xb.negate();
  for (q = 0; q < 176; q++) dik.push(0);
  for (i = 0; i < S.n; i++) { var x = S.P[i * 3], yy = S.P[i * 3 + 1], zz = S.P[i * 3 + 2]; if (x < 0.02 || yy > A.y || yy < b.LeftLeg.y) continue; var u = ((x - A.x) * bt.x + (yy - A.y) * bt.y + (zz - A.z) * bt.z) / l2, e = v3(x - A.x - u * bt.x, yy - A.y - u * bt.y, zz - A.z - u * bt.z), d = e.length(); if (u < 0 || u > 1 || d > 0.14) continue; var tw = Math.round(u * 10) * 16, se = (Math.round(Math.atan2(e.dot(zv), e.dot(xb)) / Math.PI * 8) + 16) % 16; dik[tw + se] = Math.max(dik[tw + se], d); }
  for (q = 175; q >= 0; q--) if (!dik[q] || q < 80) dik[q] = Math.min(0.095, (q < 160 && dik[q + 16] || 0.07) + 0.0008);
  var vol = dik.slice(0);
  /* boven de zoom is er geen huid die erdoor kan komen: daar rekenen we het been slanker, dan valt de stof recht van de heup naar de zoom in plaats van als een klok open te staan */
  if (!window.WIJDROK) for (q = 0; q < 80; q++) dik[q] *= ROK.slank + (1 - ROK.slank) * Math.floor(q / 16) / 5;
  /* hoe ver staat de stof, zoals hij nu echt ligt (pand heeft hem onder het shirt al smaller gemaakt) */
  function stof(y, h) { var c = Math.round((h / Math.PI / 2 + 1) * (r.nK - 1)) % (r.nK - 1), v = 0; for (var j = 0; j < ROK.rij; j++) { var t = j * r.nK + c, yy = D.P[t * 3 + 1], ra = Math.hypot(D.P[t * 3], D.P[t * 3 + 2] - r.cz); if (yy <= y) { if (!j) return ra; var t0 = t - r.nK, y0 = D.P[t0 * 3 + 1], r0 = Math.hypot(D.P[t0 * 3], D.P[t0 * 3 + 2] - r.cz); return r0 + (ra - r0) * (y0 - y) / (y0 - yy); } v = ra; } return v; }
  /* in de ruststand past het been in het rokje: nooit dikker rekenen dan daar plaats is, anders staat het rokje aan de heup al open */
  [dik, vol].forEach(function (dik) { for (var q = 0; q < 176; q++) { var uq = Math.floor(q / 16) / 10, hq = (q % 16) * Math.PI / 8; for (; dik[q] > 0.02; dik[q] -= 0.002) { var ex = A.x + bt.x * uq + (xb.x * Math.cos(hq) + zv.x * Math.sin(hq)) * dik[q], ey = A.y + bt.y * uq + (xb.y * Math.cos(hq) + zv.y * Math.sin(hq)) * dik[q], ez = A.z + bt.z * uq + (xb.z * Math.cos(hq) + zv.z * Math.sin(hq)) * dik[q] - r.cz; if (ey < r.y0 || Math.hypot(ex, ez) < stof(ey, Math.atan2(ex, ez)) - ROK.ruim) break; } } });
  if (!window.GEENONDER) onderBroekje(k, vol, bt, xb, zv);
  var qA = new T.Quaternion(), pA = v3(0, 0, 0), sA = v3(0, 0, 0); k.inv.LeftUpLeg.clone().invert().decompose(pA, qA, sA); qA.invert(); var vlak = { xb: xb.clone().applyQuaternion(qA).toArray(), zv: zv.clone().applyQuaternion(qA).toArray() }; k.inv.RightUpLeg.clone().invert().decompose(pA, qA, sA); qA.invert(); vlak.xr = v3(-xb.x, xb.y, xb.z).applyQuaternion(qA).toArray(); vlak.zr = v3(-zv.x, zv.y, zv.z).applyQuaternion(qA).toArray();
  var info = { H: H.toArray(), ring: ring, n: [], lijn: [], dik: dik, vol: vol, vlak: vlak, nb: nb, hang: hang }; for (i = 0; i < nb; i++) { info.n.push(maat[i * 2][0], maat[i * 2][1]); info.lijn.push(maat[i * 2 + 1]); }
  M.gltf.scene.traverse(function (o) { if (o.isSkinnedMesh && sks.indexOf(o.skeleton) < 0) sks.push(o.skeleton); });
  var nieuw = {}; sks.forEach(function (sk) {
    var hb = sk.bones.filter(function (c) { return kort(c) === 'Hips'; })[0]; if (!hb) return;
    for (var i = 0; i < nb; i++) { var naam = hb.uuid + i, c = nieuw[naam]; if (!c) { c = nieuw[naam] = new K.Rok(); c.name = 'RokBot' + i; c.position.set(ring[i * 3], ring[i * 3 + 1], ring[i * 3 + 2]).applyMatrix4(k.inv.Hips); c.userData.rok = { i: i, p: c.position.toArray(), info: i ? null : info }; hb.add(c); } k.nr['RokBot' + i] = sk.bones.length; sk.bones.push(c); sk.boneInverses.push(H.clone().multiply(new T.Matrix4().makeTranslation(c.position.x, c.position.y, c.position.z)).invert()); }
    sk.init(); if (sk.boneTexture) { sk.boneTexture.dispose(); sk.boneTexture = null; }
  });
  M.gltf.scene.updateMatrixWorld(true);
}
/* versie 233 (vraag van Victor: het rokje zag er bij het lopen raar uit): zoals bij een echt tennisrokje zit er een kort broekje onder, in dezelfde stof. Boven de zoom heeft het model geen been: ging het rokje omhoog, dan zweefde de knie los in de lucht.
   Twee pijpen rond de dijen (vol = hoe dik de dij is, per tiende van de lengte en in zestien richtingen), van de heup tot net boven de zoom */
function onderBroekje(k, vol, bt, xb, zv) {
  var D = k.rok.D, A = k.bot.LeftUpLeg, nR = 9, nK = 25, n0 = D.n, P = [], B = [], W = [], uv = [], I = [], z, i, j, eind = (A.y - k.rok.y0 - 0.012) / -bt.y, hip = k.nr.Hips;
  for (z = 0; z < 2; z++) { var s = z ? -1 : 1, been = k.nr[z ? 'RightUpLeg' : 'LeftUpLeg'], b0 = n0 + P.length / 3;
    for (j = 0; j < nR; j++) for (i = 0; i < nK; i++) {
      var u = -0.06 + (eind + 0.06) * j / (nR - 1), h = i / (nK - 1) * Math.PI * 2, uu = klem(u, 0, 1) * 10, u0 = Math.min(9, Math.floor(uu)), fu = uu - u0, hh = h / Math.PI * 8, h0 = Math.floor(hh), fh = hh - h0, a = u0 * 16 + h0 % 16, c = u0 * 16 + (h0 + 1) % 16;
      var r = ((vol[a] * (1 - fh) + vol[c] * fh) * (1 - fu) + (vol[a + 16] * (1 - fh) + vol[c + 16] * fh) * fu + 0.004) * (u < 0 ? 0.8 : 1), cs = Math.cos(h) * r, sn = Math.sin(h) * r, w = trap(-0.05, 0.22, u);
      P.push(s * (A.x + bt.x * u + xb.x * cs + zv.x * sn), A.y + bt.y * u + xb.y * cs + zv.y * sn, A.z + bt.z * u + xb.z * cs + zv.z * sn); uv.push(h / 6.283, u * 2); B.push(been, hip, 0, 0); W.push(w, 1 - w, 0, 0);
      if (j < nR - 1 && i < nK - 1) { var t = b0 + j * nK + i; if (z) I.push(t, t + nK, t + 1, t + 1, t + nK, t + nK + 1); else I.push(t, t + 1, t + nK, t + 1, t + nK + 1, t + nK); }
    } }
  function erbij(oud, L, Soort) { var u = new Soort(oud.length + L.length); u.set(oud); u.set(L, oud.length); return u; }
  var geo = D.geo; D.n = n0 + P.length / 3; D.P = erbij(D.P, P, Float32Array); D.B = erbij(D.B, B, Uint16Array); D.W = erbij(D.W, W, Float32Array); D.I = erbij(D.I, I, Uint16Array); D.N = new Float32Array(D.n * 3); D.zelfde = null;
  geo.setIndex(new T.BufferAttribute(D.I, 1)); geo.setAttribute('uv', new T.BufferAttribute(erbij(geo.attributes.uv.array, uv, Float32Array), 2)); geo.setAttribute('skinIndex', new T.BufferAttribute(D.B, 4)); geo.setAttribute('skinWeight', new T.BufferAttribute(D.W, 4)); schrijf(D);
}
/* de ring rond een heup klaarzetten: alles in de maat van het model, met de heup recht */
function rokRing(hb) {
  var c = hb.children, L = c.filter(function (x) { return x.userData && x.userData.rok; }), i, r = { bot: [], been: [], ang: new Float32Array(ROK.bot), min: new Float32Array(ROK.bot), los: new Float32Array(ROK.bot), duw: new Float32Array(ROK.bot * 3), zw: null, sl: new Float64Array(14).fill(9) }; if (L.length < ROK.bot) return null;
  L.forEach(function (x) { r.bot[x.userData.rok.i] = x; }); r.info = r.bot[0].userData.rok.info; if (!r.info) return null; r.H = new T.Matrix4().fromArray(r.info.H); var qh = new T.Quaternion(), p = v3(0, 0, 0), s = v3(0, 0, 0); r.H.decompose(p, qh, s); r.qi = qh.clone().invert(); r.inv = r.H.clone().invert(); r.as = [];
  for (i = 0; i < ROK.bot; i++) r.as.push(v3(-r.info.n[i * 2 + 1], 0, r.info.n[i * 2]).applyQuaternion(r.qi));
  ['Left', 'Right'].forEach(function (z) { var u = c.filter(function (x) { return x.isBone && kort(x) === z + 'UpLeg'; })[0], l = u && u.children.filter(function (x) { return x.isBone && kort(x) === z + 'Leg'; })[0]; if (l) r.been.push({ u: u, l: l, A: v3(0, 0, 0), B: v3(0, 0, 0), X: v3(0, 0, 0), Z: v3(0, 0, 0), x0: v3(0, 0, 0).fromArray(r.info.vlak[z === 'Left' ? 'xb' : 'xr']), z0: v3(0, 0, 0).fromArray(r.info.vlak[z === 'Left' ? 'zv' : 'zr']) }); }); r.qh = qh;
  return r.been.length === 2 ? r : null;
}
function rokZet(b) {
  if (b.userData.rok.i) return; var hb = b.parent; if (!hb || K.wacht === hb) return; var r = b.ring; if (r === undefined) r = b.ring = rokRing(hb); if (!r) return;
  var s = r.sl, i = 0, anders = r.nieuw, k; r.been.forEach(function (d) { var q = d.u.quaternion, p = d.u.position; [q.x, q.y, q.z, q.w, p.x, p.y, d.u.scale.x].forEach(function (v) { if (Math.abs(s[i] - v) > 1e-5) { s[i] = v; anders = true; } i++; }); }); if (!anders) return; r.nieuw = false;
  r.been.forEach(function (d) { d.A.copy(d.u.position).applyMatrix4(r.H); d.B.copy(d.l.position).multiply(d.u.scale).applyQuaternion(d.u.quaternion).add(d.u.position).applyMatrix4(r.H); d.X.copy(d.x0).applyQuaternion(d.u.quaternion).applyQuaternion(r.qh); d.Z.copy(d.z0).applyQuaternion(d.u.quaternion).applyQuaternion(r.qh); });
  var I = r.info, nb = ROK.bot, dik = I.dik, vol = I.vol;
  /* hangt het been, dan rekenen we de verborgen dij slanker (de stof valt dan recht); gaat het omhoog, dan is ze zo dik als ze echt is, want dan ligt de stof erop */
  r.been.forEach(function (d) { d.op = trap(0.92, 0.6, (d.A.y - d.B.y) / (d.A.distanceTo(d.B) || 1)); });
  /* hoe diep zit een punt in een van de dijen (r.nx.. = de kant waar het uit moet) */
  function diep(x, y, z, ruim) { var m = 0; for (var q = 0; q < 2; q++) { var d = r.been[q], ax = d.A.x, ay = d.A.y, az = d.A.z, ux = d.B.x - ax, uy = d.B.y - ay, uz = d.B.z - az, t = klem(((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / (ux * ux + uy * uy + uz * uz), 0, 1), ex = x - ax - t * ux, ey = y - ay - t * uy, ez = z - az - t * uz, l = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1e-6, e = 0.15 - l; if (e <= m) continue; var tt = t * 10, t0 = Math.min(9, Math.floor(tt)), se = Math.atan2(ex * d.Z.x + ey * d.Z.y + ez * d.Z.z, ex * d.X.x + ey * d.X.y + ez * d.X.z) / 0.392699 + 16, s0 = Math.floor(se), fs = se - s0, fo = tt - t0, a0 = t0 * 16 + s0 % 16, a1 = t0 * 16 + (s0 + 1) % 16; e = (dik[a0] * (1 - fs) + dik[a1] * fs) * (1 - fo) + (dik[a0 + 16] * (1 - fs) + dik[a1 + 16] * fs) * fo; if (d.op > 0 && t0 < 6) e += ((vol[a0] * (1 - fs) + vol[a1] * fs) * (1 - fo) + (vol[a0 + 16] * (1 - fs) + vol[a1 + 16] * fs) * fo - e) * d.op; e = e * d.u.scale.x + ruim - l; if (e > m) { m = e; r.nx = ex / l; r.ny = ey / l; r.nz = ez / l; } } return m; }
  for (i = 0; i < nb; i++) {
    var nx = I.n[i * 2], nz = I.n[i * 2 + 1], px = I.ring[i * 3], py = I.ring[i * 3 + 1], pz = I.ring[i * 3 + 2], ln = I.lijn[i], lg = I.hang[i], th = 0, g = 0, e = diep(px, py, pz, 0.006); r.duw[i * 3] = r.duw[i * 3 + 1] = r.duw[i * 3 + 2] = 0;
    if (e > 0) { e = Math.min(e, 0.07); r.duw[i * 3] = r.nx * e; r.duw[i * 3 + 1] = Math.max(0, r.ny) * e; r.duw[i * 3 + 2] = r.nz * e; px += r.duw[i * 3]; py += r.duw[i * 3 + 1]; pz += r.duw[i * 3 + 2]; }
    /* zoek vanaf de hoek van daarnet: vrij = iets terug tot het weer raakt, niet vrij = verder open */
    function mis(th) { var cs = Math.cos(th), sn = Math.sin(th), m = 0; for (var k = 0; k < ln.length; k += 3) { var o = ln[k] * cs + ln[k + 2] * sn, dn = ln[k + 2] * cs - ln[k] * sn, e = diep(px + nx * o + nz * ln[k + 1], py - dn, pz + nz * o - nx * ln[k + 1], ROK.vrij); if (e > m) { m = e; if (m > 0.03) break; } } return m; }
    th = r.los[i]; var ms = mis(th), lo = -1, hv; if (ms < 0.002) { while (th > lg && g++ < 40) { hv = Math.max(lg, th - 0.05); if (mis(hv) < 0.002) th = hv; else { lo = hv; break; } } } else while (ms >= 0.002 && th < 1.75 && g++ < 40) { lo = th; th += ms > 0.03 ? 0.09 : 0.03; ms = mis(th); }
    if (lo > -1) for (g = 0; g < 3; g++) { hv = (lo + th) / 2; if (mis(hv) < 0.002) th = hv; else lo = hv; }   /* fijner, anders schokt de zoom */
    r.los[i] = th;
    r.min[i] = Math.min(th, ROK.top);
  }
  /* de stof hangt als een tent tussen twee benen, maar de plooien gaan open: een baan naast het been blijft veel lager hangen dan die erop. Anders gaat het hele rokje als een schijf omhoog */
  for (k = 0; k < 2; k++) for (i = 0; i < nb; i++) { var gl = Math.max((r.min[(i + 1) % nb] + r.min[(i + nb - 1) % nb]) / 2 - ROK.tent, Math.max(r.min[(i + 1) % nb], r.min[(i + nb - 1) % nb]) - ROK.naast); if (gl > r.min[i]) r.min[i] = gl; }
  /* onderaan is het been bloot: ligt de stof halverwege twee banen daar in het been, dan gaat de laagste van de twee wat mee omhoog */
  function plek(i, a, o) { var ln = I.lijn[i], nx = I.n[i * 2], nz = I.n[i * 2 + 1], cs = Math.cos(r.min[i]), sn = Math.sin(r.min[i]), u = ln[a] * cs + ln[a + 2] * sn; o[0] = I.ring[i * 3] + r.duw[i * 3] + nx * u + nz * ln[a + 1]; o[1] = I.ring[i * 3 + 1] + r.duw[i * 3 + 1] - ln[a + 2] * cs + ln[a] * sn; o[2] = I.ring[i * 3 + 2] + r.duw[i * 3 + 2] + nz * u - nx * ln[a + 1]; return o; }
  for (k = 0; k < 4; k++) { var raak = 0; for (i = 0; i < nb; i++) { var j = (i + 1) % nb, erg = 0; for (var a = I.lijn[i].length - 12; a < I.lijn[i].length; a += 9) { var p1 = plek(i, a, ROKP[0]), p2 = plek(j, a - 6, ROKP[1]), d = diep((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2, ROK.vrij * 0.7); if (d > 0) erg = Math.max(erg, d / I.lijn[i][a + 2]); } if (erg > 0.01) { raak = 1; if (r.min[j] < r.min[i]) r.min[j] += Math.min(0.25, erg * 1.2); else r.min[i] += Math.min(0.25, erg * 1.2); } } if (!raak) break; }
  rokDraai(r);
}
function rokDraai(r) {
  var v = r.v || (r.v = v3(0, 0, 0)); for (var i = 0; i < ROK.bot; i++) { var c = r.bot[i], a = Math.max(r.min[i], r.zw ? r.zw[i] : r.info.hang[i]); c.quaternion.setFromAxisAngle(r.as[i], a); c.position.set(r.info.ring[i * 3] + r.duw[i * 3], r.info.ring[i * 3 + 1] + r.duw[i * 3 + 1], r.info.ring[i * 3 + 2] + r.duw[i * 3 + 2]).applyMatrix4(r.inv); }
}
/* een keer per beeld, als de houding klaar is: het rokje zwaait mee en de plooien van het shirt volgen het lijf */
K.leef = function (H3, dt) {
  K.wacht = null; if (!H3.kl || !H3.B || !H3.B.hips) return; T = window.THREE; dt = klem(dt || 0.016, 0.001, 0.05); var hb = H3.B.hips, L = H3.leven || (H3.leven = { p: v3(0, 0, 0), v: v3(0, 0, 0), a: v3(0, 0, 0), q: new T.Quaternion(), qv: null, w: 0, sn: null, t: v3(0, 0, 0), u: v3(0, 0, 0), pl: new T.Vector4() });
  var p = L.t.setFromMatrixPosition(hb.matrixWorld), q = L.q.setFromRotationMatrix(L.m || (L.m = new T.Matrix4()).identity()); L.m.extractRotation(hb.matrixWorld); q.setFromRotationMatrix(L.m);
  if (H3.kl.rok) {
    var b0 = L.b0; if (b0 === undefined) b0 = L.b0 = hb.children.filter(function (x) { return x.userData && x.userData.rok && !x.userData.rok.i; })[0] || null; if (b0) rokZet(b0); var r = b0 && b0.ring;
    if (r) {
      if (!L.sn) { L.sn = new Float32Array(ROK.bot); r.zw = new Float32Array(r.info.hang); L.p.copy(p); L.qv = q.clone(); }
      var vx = klem((p.x - L.p.x) / dt, -9, 9), vz = klem((p.z - L.p.z) / dt, -9, 9), f = 1 - Math.exp(-14 * dt), ax = klem((vx - L.v.x) / dt, -14, 14), az = klem((vz - L.v.z) / dt, -14, 14); L.v.x = vx; L.v.z = vz; L.p.copy(p); L.a.x += (ax - L.a.x) * f; L.a.z += (az - L.a.z) * f;
      var dq = L.qv.invert().premultiply(q), w = klem(2 * Math.atan2(dq.y, dq.w) / dt, -14, 14); if (Math.abs(w) >= 14) w = 0; L.w += (w - L.w) * f; L.qv = q.clone();
      var qi = q.clone().multiply(r.qi).invert(), g = L.u.set(-L.a.x * ROK.trek - vx * ROK.wind, -9.8, -L.a.z * ROK.trek - vz * ROK.wind).applyQuaternion(qi), uit = Math.min(5, L.w * L.w * 0.14);   /* wat de stof voelt: zwaartekracht, versnelling, wind en het zwieren */
      for (var i = 0; i < ROK.bot; i++) { var nx = r.info.n[i * 2], nz = r.info.n[i * 2 + 1], doel = klem(Math.atan2(g.x * nx + g.z * nz + uit, Math.max(3, -g.y)), -0.1, ROK.hoog) + r.info.hang[i], z = r.zw[i]; L.sn[i] += ((doel - z) * 90 - L.sn[i] * 9) * dt; z += L.sn[i] * dt; if (z < r.min[i] - ROK.veer) { z = r.min[i] - ROK.veer; if (L.sn[i] < 0) L.sn[i] = 0; } r.zw[i] = klem(z, r.info.hang[i] - 0.12, 1.75); }
      rokDraai(r); r.bot.forEach(function (c) { c.updateMatrixWorld(true); });
    }
  }
  /* de plooien van het shirt: sterker als het lijf draait of buigt en als een arm omhoog gaat */
  var B = H3.B, pl = L.pl, up = L.up || (L.up = v3(0, 1, 0)), a = L.x || (L.x = v3(0, 0, 0)), b = L.y || (L.y = v3(0, 0, 0)), c = L.z || (L.z = v3(0, 0, 0)); if (!B.spine2 || !B.lArm || !B.rArm || !B.lUp || !B.rUp || !B.lFore || !B.rFore) return;
  function pos(bot, uit) { return uit.setFromMatrixPosition(bot.matrixWorld); }
  pos(B.lArm, a).sub(pos(B.rArm, c)); pos(B.lUp, b).sub(pos(B.rUp, c)); var tw = Math.atan2(a.z * b.x - a.x * b.z, a.x * b.x + a.z * b.z); pos(B.spine2, a).sub(p); var bg = Math.atan2(Math.hypot(a.x, a.z), a.y);
  function hef(arm, onder) { pos(onder, b).sub(pos(arm, c)); return klem(b.y / (b.length() || 1) + 0.75, 0, 1.5); }
  var f2 = 1 - Math.exp(-10 * dt); pl.x += (klem(-tw * 1.4, -1, 1) - pl.x) * f2; pl.y += (klem((bg - 0.12) * 1.6, 0, 1) - pl.y) * f2; pl.z += (hef(B.lArm, B.lFore) - pl.z) * f2; pl.w += (hef(B.rArm, B.rFore) - pl.w) * f2;
  H3.cat.shirt.forEach(function (m) { if (m.userData.kl) m.userData.kl.uPl.value.copy(pl); });
};
/* schoenen: een ronde neus in plaats van een punt, en een echte tussenzool (die van het model zat in de schoen verstopt) */
function schoenen(k) {
  var L = k.D['Sneaker leather']; k.zolen = { zool: [], onder: [] };
  ['Left', 'Right'].forEach(function (zij) {
    var vt = k.bot[zij + 'Foot'], tn = k.bot[zij + 'Toe_End'], s = zij === 'Left' ? 1 : -1, r = v3(tn.x - vt.x, 0, tn.z - vt.z).normalize(), dw = v3(r.z, 0, -r.x), t0 = 9, t1 = -9, y0 = 9, st = 0.005;
    function elk(f) { L.forEach(function (D) { for (var i = 0; i < D.n; i++) if (D.P[i * 3] * s > 0) { var x = D.P[i * 3] - vt.x, z = D.P[i * 3 + 2] - vt.z; f(D, i, x * r.x + z * r.z, x * dw.x + z * dw.z); } }); }
    elk(function (D, i, t) { t0 = Math.min(t0, t); t1 = Math.max(t1, t); y0 = Math.min(y0, D.P[i * 3 + 1]); });
    function maten() { var R = [], n = Math.ceil((t1 - t0) / st) + 1, i; for (i = 0; i <= n; i++) R.push([9, -9]); elk(function (D, i, t, u) { if (D.P[i * 3 + 1] > y0 + 0.055) return; var q = Math.round((t - t0) / st); for (var j = -1; j <= 1; j++) { var m = R[q + j]; if (m) { m[0] = Math.min(m[0], u); m[1] = Math.max(m[1], u); } } }); return function (t) { var x = klem((t - t0) / st, 0, n), a = Math.floor(x), b = Math.min(n, a + 1), f = x - a; while (a > 0 && R[a][0] > 5) a--; while (b > 0 && R[b][0] > 5) b--; return [R[a][0] + (R[b][0] - R[a][0]) * f, R[a][1] + (R[b][1] - R[a][1]) * f]; }; }
    var m0 = maten(), t2 = t1 - 0.075, B = m0(t2), W = (B[1] - B[0]) / 2, mid = (B[0] + B[1]) / 2;
    elk(function (D, i, t, u) {
      if (t <= t2) return; var q = m0(t), h = Math.max(0.004, (q[1] - q[0]) / 2), c = (q[0] + q[1]) / 2, e = klem((t - t2) / (t1 - t2), 0, 1), wil = W * Math.pow(1 - Math.pow(e * 0.97, 2.7), 0.5), f = trap(0, 0.35, e), mm = mid + (c - mid) * (1 - 0.75 * f), u2 = mm + (u - c) * (1 + (klem(wil / h, 0.9, 3.2) - 1) * f), t3 = t - e * e * 0.008;
      D.P[i * 3] = vt.x + r.x * t3 + dw.x * u2; D.P[i * 3 + 2] = vt.z + r.z * t3 + dw.z * u2;
    });
    /* de zool volgt de omtrek van de schoen: per richting het verste punt */
    var pts = [], cT = (t0 + t1) / 2; elk(function (D, i, t, u) { if (D.P[i * 3 + 1] < y0 + 0.05) pts.push([t - cT, u - mid]); });
    var N = 72, S = [], i, j; for (i = 0; i < 180; i++) { var a = i / 180 * 6.28319, h = -9; pts.forEach(function (p) { var q = p[0] * Math.cos(a) + p[1] * Math.sin(a); if (q > h) h = q; }); S.push([Math.cos(a), Math.sin(a), h]); }
    function straal(a) { var b = 9; S.forEach(function (q) { var c = q[0] * Math.cos(a) + q[1] * Math.sin(a); if (c > 0.05) b = Math.min(b, q[2] / c); }); return b; }
    var R0 = []; for (i = 0; i < N; i++) R0.push(straal(i / N * 6.28319));
    function pl(a, d, y) { var i = Math.round(a / 6.28319 * N) % N, q = R0[i] + d, t = Math.cos(a) * q + cT, u = Math.sin(a) * q + mid, neus = trap(t1 - 0.05, t1, t); return v3(vt.x + r.x * t + dw.x * u, y0 + y + neus * 0.006 * (1 - y / 0.04), vt.z + r.z * t + dw.z * u); }
    function hiel(a) { return 0.005 * -Math.cos(a); }
    var P1 = [[0.0045, 0.002], [0.010, 0.0035], [0.017, 0.0042], [0.022, 0.0036], [0.0255, 0.0012], [0.026, -0.006]], P2 = [[0.0, -0.05], [-0.0015, -0.004], [-0.0005, 0.0018], [0.0045, 0.0026]];
    [['zool', P1], ['onder', P2]].forEach(function (q) { var V = new Vorm(), wit = kl('#ffffff'); V.net(N, q[1].length - 1, function (u, v) { var p = q[1][Math.round(v * (q[1].length - 1))], a = (u * N % N) / N * 6.28319; return pl(a, p[1] < -0.02 ? -R0[Math.round(u * N) % N] * 0.96 : p[1], p[0] + (q[0] === 'zool' ? hiel(a) * p[0] / 0.026 : 0)); }, wit); k.zolen[q[0]].push(huidVorm(k, V, L)); });
  });
}
/* een eigen vorm laten meebewegen: elk punt neemt de botten over van het dichtste punt van het model */
function huidVorm(k, V, bron) {
  var g = V.klaar(), P = g.attributes.position, B = new Uint16Array(P.count * 4), W = new Float32Array(P.count * 4), i, j;
  bron = [].concat(bron); for (i = 0; i < P.count; i++) {
    var x = P.getX(i), y = P.getY(i), z = P.getZ(i), b = {}, som = 0, dm = 9; bron.forEach(function (D) { for (j = 0; j < D.n; j++) { var a = D.P[j * 3] - x, c = D.P[j * 3 + 1] - y, e = D.P[j * 3 + 2] - z, d = a * a + c * c + e * e; if (d < dm) dm = d; } });
    dm = Math.sqrt(dm); bron.forEach(function (D) { for (j = 0; j < D.n; j++) { var a = D.P[j * 3] - x, c = D.P[j * 3 + 1] - y, e = D.P[j * 3 + 2] - z, d = Math.sqrt(a * a + c * c + e * e); if (d > dm + 0.012) continue; var w = Math.exp(-(d - dm) / 0.004); som += w; for (var q = 0; q < 4; q++) if (D.W[j * 4 + q]) b[D.B[j * 4 + q]] = (b[D.B[j * 4 + q]] || 0) + D.W[j * 4 + q] * w; } });
    var l = Object.keys(b).sort(function (p, q) { return b[q] - b[p]; }).slice(0, 4), t = 0; l.forEach(function (q) { t += b[q]; }); for (j = 0; j < 4; j++) if (l[j] != null) { B[i * 4 + j] = +l[j]; W[i * 4 + j] = b[l[j]] / t; }
  }
  g.setAttribute('skinIndex', new T.BufferAttribute(B, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(W, 4)); return g;
}
/* ---------- het hoofd: ogen, oren, schedel ---------- */
function hoofd(k) {
  var H = k.huid, h = k.bot.Head, p = [], i, eL = k.bot.LeftEye, eR = k.bot.RightEye;
  for (i = 0; i < H.n; i++) { var y = H.P[i * 3 + 1]; if (y > h.y - 0.06 && Math.abs(H.P[i * 3]) < 0.13) p.push([H.P[i * 3], y, H.P[i * 3 + 2]]); }
  var oy = (eL.y + eR.y) / 2, top = Math.max.apply(null, p.map(function (q) { return q[1]; }));
  k.kop = { p: p, oy: oy, oog: v3((eL.x - eR.x) / 2, oy, (eL.z + eR.z) / 2), top: top };
  /* het oor: het punt het verst opzij, tussen ooghoogte en neus */
  var E = [0, 0, 0]; p.forEach(function (q) { if (q[0] > E[0] && q[1] > oy - 0.05 && q[1] < oy + 0.03) E = q; });
  var oor = p.filter(function (q) { return q[0] > E[0] - 0.02 && Math.abs(q[2] - E[2]) < 0.03 && Math.abs(q[1] - E[1]) < 0.05; }), lel = E, bov = E;
  oor.forEach(function (q) { if (q[1] < lel[1]) lel = q; if (q[1] > bov[1]) bov = q; });
  k.kop.oor = { uit: E, lel: lel, bov: bov };
  /* schedel zonder oren, als strak omhulsel */
  k.kop.schedel = p.filter(function (q) { return q[1] > oy + 0.02 || (q[1] > oy - 0.05 && q[2] < E[2] - 0.022); });
}
/* breedte van het hoofd (zonder oor) op een hoogte en diepte */
function breed(k, y, z) { var m = 0; k.kop.p.forEach(function (q) { if (q[0] > m && Math.abs(q[1] - y) < 0.009 && Math.abs(q[2] - z) < 0.011) m = q[0]; }); return m; }
/* strak omhulsel rond punten: afstand van c tot de buitenkant in elke richting */
function omhulsel(pts, c) {
  var n = 420, R = [], ga = Math.PI * (3 - Math.sqrt(5)), i;
  for (i = 0; i < n; i++) { var y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), d = [Math.cos(ga * i) * r, y, Math.sin(ga * i) * r], h = -9; pts.forEach(function (p) { var s = (p[0] - c.x) * d[0] + (p[1] - c.y) * d[1] + (p[2] - c.z) * d[2]; if (s > h) h = s; }); R.push([d[0], d[1], d[2], h]); }
  return function (d, m) { var b = 9; for (var i = 0; i < n; i++) { var q = R[i], s = q[0] * d.x + q[1] * d.y + q[2] * d.z; if (s > 0.12) { var a = (q[3] + m) / s; if (a < b) b = a; } } return b; };
}
/* het vlak waar een hoed of band op rust: vooraan hoger dan achteraan */
function rand(k, voor, achter) {
  var c = k.kop, zv = -9, za = 9; c.schedel.forEach(function (p) { if (p[1] < c.oy + 0.06) { zv = Math.max(zv, p[2]); za = Math.min(za, p[2]); } });
  var hv = c.oy + voor, ha = c.oy + achter, t = Math.atan2(hv - ha, zv - za), mid = v3(0, (hv + ha) / 2, (zv + za) / 2);
  var F = v3(0, Math.sin(t), Math.cos(t)), U = v3(0, Math.cos(t), -Math.sin(t)), X = v3(1, 0, 0);
  var R = { c: mid, F: F, U: U, X: X, diep: (zv - za) / 2, d: U.dot(mid) };
  R.schil = omhulsel(c.schedel, mid);
  R.dir = function (f, e) { return F.clone().multiplyScalar(Math.cos(f) * Math.cos(e)).addScaledVector(X, Math.sin(f) * Math.cos(e)).addScaledVector(U, Math.sin(e)); };
  R.op = function (f, e, m) { var d = R.dir(f, e); return mid.clone().addScaledVector(d, R.schil(d, m)); };
  return R;
}
/* ---------- vormen bouwen ---------- */
function Vorm() { this.P = []; this.C = []; this.I = []; this.uv = null; }
Vorm.prototype.punt = function (p, k) { this.P.push(p.x, p.y, p.z); this.C.push(k.r, k.g, k.b); return this.P.length / 3 - 1; };
Vorm.prototype.net = function (nu, nv, f, kl, om) {      /* f(u, v) met u, v van 0 tot 1 */
  var b = this.P.length / 3, i, j; for (j = 0; j <= nv; j++) for (i = 0; i <= nu; i++) { this.punt(f(i / nu, j / nv), typeof kl === 'function' ? kl(i / nu, j / nv) : kl); }
  for (j = 0; j < nv; j++) for (i = 0; i < nu; i++) { var a = b + j * (nu + 1) + i, c = a + nu + 1; if (om) this.I.push(a, c, a + 1, a + 1, c, c + 1); else this.I.push(a, a + 1, c, a + 1, c + 1, c); } return this;
};
Vorm.prototype.buis = function (pts, r, kl, dicht, seg, plat) {      /* ronde (of platte) draad langs punten */
  var c = new T.CatmullRomCurve3(pts, !!dicht, 'centripetal'), n = seg || pts.length * 5, g = new T.TubeGeometry(c, n, 1, 8, !!dicht), a = g.attributes.position, b = this.P.length / 3, i, v = v3(0, 0, 0);
  for (i = 0; i < a.count; i++) { var ring = Math.floor(i / 9), t = ring / n, q = c.getPointAt(klem(t, 0, 1)); v.fromBufferAttribute(a, i).sub(q); if (plat) v.multiply(plat); this.punt(q.addScaledVector(v, typeof r === 'function' ? r(t) : r), kl); }
  for (i = 0; i < g.index.count; i++) this.I.push(g.index.getX(i) + b); g.dispose(); return this;
};
Vorm.prototype.bol = function (c, r, kl, sx, sy, sz, n) { n = n || 12; return this.net(n, Math.ceil(n * 0.7), function (u, v) { var a = u * 6.28319, e = (v - 0.5) * Math.PI; return v3(c.x + Math.cos(a) * Math.cos(e) * r * (sx || 1), c.y + Math.sin(e) * r * (sy || 1), c.z - Math.sin(a) * Math.cos(e) * r * (sz || 1)); }, kl); };
Vorm.prototype.klaar = function () {
  /* normalen glad over de naden heen */
  var D = { P: new Float32Array(this.P), N: new Float32Array(this.P.length), n: this.P.length / 3, I: this.I }; normalen(D);
  var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(D.P, 3)); g.setAttribute('normal', new T.BufferAttribute(D.N, 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(this.C), 3)); if (this.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(this.uv), 2)); g.setIndex(this.I); g.userData.gedeeld = true; return g;
};
function kl(h) { return new T.Color(h); }
/* ---------- stukken van de huid (sokken, polsbanden, mouwen), recht afgesneden ---------- */
/* maten: lijst van functies van een punt; alleen waar ze allemaal positief zijn, blijft het stuk over. dik(p, i): afstand tot de huid */
function snijd(k, D, eisen, dik, filter) {
  var P = [], N = [], B = [], W = [], I = [], plek = {}, z = samen(D), i, j, m;
  function lp(i) { var q = { p: [D.P[i * 3], D.P[i * 3 + 1], D.P[i * 3 + 2]], n: [D.N[i * 3], D.N[i * 3 + 1], D.N[i * 3 + 2]], b: {}, s: 'v' + z[i], uv: null }; for (var j = 0; j < 4; j++) { var w = D.W[i * 4 + j]; if (w > 0) q.b[D.B[i * 4 + j]] = (q.b[D.B[i * 4 + j]] || 0) + w; } return q; }
  function meng(a, b, t) { var q = { p: [], n: [], b: {}, s: null }; for (var j = 0; j < 3; j++) { q.p[j] = a.p[j] + (b.p[j] - a.p[j]) * t; q.n[j] = a.n[j] + (b.n[j] - a.n[j]) * t; } Object.keys(a.b).forEach(function (x) { q.b[x] = (q.b[x] || 0) + a.b[x] * (1 - t); }); Object.keys(b.b).forEach(function (x) { q.b[x] = (q.b[x] || 0) + b.b[x] * t; }); return q; }
  function zet(q) {
    var s = q.s || q.p.map(function (x) { return Math.round(x * 20000); }).join(); if (plek[s] != null) return plek[s]; var l = Math.hypot(q.n[0], q.n[1], q.n[2]) || 1, e = dik ? dik(v3(q.p[0], q.p[1], q.p[2])) : 0;
    for (var j = 0; j < 3; j++) { P.push(q.p[j] + q.n[j] / l * e); N.push(q.n[j] / l); }
    var o = Object.keys(q.b).sort(function (a, b) { return q.b[b] - q.b[a]; }).slice(0, 4), t = 0; o.forEach(function (x) { t += q.b[x]; }); for (j = 0; j < 4; j++) { B.push(o[j] == null ? 0 : +o[j]); W.push(o[j] == null ? 0 : q.b[o[j]] / t); }
    return (plek[s] = P.length / 3 - 1);
  }
  for (i = 0; i < D.I.length; i += 3) {
    var ia = D.I[i], ib = D.I[i + 1], ic = D.I[i + 2]; if (filter && !(filter(ia) && filter(ib) && filter(ic))) continue; var vl = [lp(ia), lp(ib), lp(ic)];
    for (m = 0; m < eisen.length && vl.length > 2; m++) {
      var uit = [], f = vl.map(function (q) { return eisen[m](q.p[0], q.p[1], q.p[2]); });
      for (j = 0; j < vl.length; j++) { var q = (j + 1) % vl.length; if (f[j] >= 0) uit.push(vl[j]); if ((f[j] >= 0) !== (f[q] >= 0)) uit.push(meng(vl[j], vl[q], f[j] / (f[j] - f[q]))); } vl = uit;
    }
    if (vl.length < 3) continue; var ids = vl.map(zet); for (j = 1; j < ids.length - 1; j++) if (ids[0] !== ids[j] && ids[j] !== ids[j + 1] && ids[0] !== ids[j + 1]) I.push(ids[0], ids[j], ids[j + 1]);
  }
  return { P: P, N: N, B: B, W: W, I: I };
}
function velGeo(q, uv) {
  var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(q.P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(q.N), 3));
  g.setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(q.B), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(new Float32Array(q.W), 4)); if (uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(q.I); g.userData.gedeeld = true; return g;
}
/* bandje rond een arm of been: de rand krijgt een omslag zodat je dikte ziet */
function langs(a, b) { var d = b.clone().sub(a), l = d.length(); d.divideScalar(l); return function (x, y, z) { return ((x - a.x) * d.x + (y - a.y) * d.y + (z - a.z) * d.z) / l; }; }
function omArm(k, zij, a, b, t0, t1, dik) {
  var A = k.bot[zij + a], B = k.bot[zij + b], f = langs(A, B), l = A.distanceTo(B), s = zij === 'Left' ? 1 : -1, mg = new Set(); [a, b].concat(/Arm|Hand|Shoulder/.test(a) ? ['Hand', 'ForeArm', 'Arm', 'Shoulder', 'Rol0Arm', 'Rol1Arm'] : ['Foot', 'Leg', 'ToeBase', 'UpLeg']).forEach(function (n) { if (k.nr[zij + n] != null) mg.add(k.nr[zij + n]); });
  var H = k.huid; function hoort(i) { var w = 0; for (var j = 0; j < 4; j++) if (mg.has(H.B[i * 4 + j])) w += H.W[i * 4 + j]; return w > 0.5 && H.P[i * 3] * s > 0; }
  return snijd(k, H, [function (x, y, z) { return (f(x, y, z) - t0) * l; }, function (x, y, z) { return (t1 - f(x, y, z)) * l; }], function (p) { var t = f(p.x, p.y, p.z), r = Math.min(t - t0, t1 - t) * l; return dik(t, r); }, hoort);
}

/* ---------- stoffen met patroon ---------- */
var PATROON = { effen: 0, streep: 1, hoepels: 2, ruit: 3, stippen: 4, diagonaal: 5, pro: 6, camo: 7, regenboog: 8, raglan: 9, borstband: 10, krijtstreep: 11, sjerp: 12, helft: 13, verloop: 14, bliksem: 15, golven: 16, retro: 17, mozaiek: 18, galaxy: 19, neon: 20, goud: 21, divisie: 22, zijstreep: 30, zoom: 31, tweekleur: 40, retroschoen: 41 };
var GLSL = [
/* KP (patroon) en KS (soort kleding) staan vast per stof: elke stof krijgt zo alleen haar eigen stukje mee. Alles in een keer duurde 3 tot 6 seconden om klaar te zetten, nu 0,1 tot 0,4 (meten: speler/stofproef.sh) */
'const int uPat = KP; const int uSoort = KS; uniform vec3 uA, uB, uC, uS, uD; uniform vec4 uM; uniform vec3 uBeen; varying vec3 vRust;',
'float kH(vec3 p){ p = fract(p * vec3(.1031,.11369,.13787)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }',
/* ruis uit een klein plaatje (ruisKaart): acht keer rekenen per punt maakte het klaarzetten van de stof seconden trager op een laptop */
'#if __VERSION__ >= 300',
'uniform highp sampler2D uRuis;',
'float kN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); ivec2 a = ivec2(i.xy + vec2(37.,17.) * i.z), m = ivec2(63); vec2 u = mix(mix(texelFetch(uRuis, a & m, 0).rg, texelFetch(uRuis, (a + ivec2(1,0)) & m, 0).rg, f.x), mix(texelFetch(uRuis, (a + ivec2(0,1)) & m, 0).rg, texelFetch(uRuis, (a + ivec2(1,1)) & m, 0).rg, f.x), f.y); return mix(u.x, u.y, f.z); }',
'#else',
'float kN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(kH(i),kH(i+vec3(1,0,0)),f.x),mix(kH(i+vec3(0,1,0)),kH(i+vec3(1,1,0)),f.x),f.y),mix(mix(kH(i+vec3(0,0,1)),kH(i+vec3(1,0,1)),f.x),mix(kH(i+vec3(0,1,1)),kH(i+vec3(1,1,1)),f.x),f.y),f.z); }',
'#endif',
'float kF(vec3 p){ return kN(p)*.55 + kN(p*2.1+7.)*.3 + kN(p*4.3+3.)*.15; }',
'float kT(float d){ float a = max(fwidth(d)*.75, 1e-5); return smoothstep(-a, a, d); }',
'float kL(float d, float w){ return kT(w - abs(d)); }',
'float kZ(float x){ return abs(fract(x) - .5) * 2.; }',
'vec3 kBoog(float u){ u = clamp(u, 0., .9999) * 6.; vec3 k[6]; k[0]=vec3(.40,.16,.72); k[1]=vec3(.10,.38,.92); k[2]=vec3(.12,.62,.26); k[3]=vec3(1.,.80,.10); k[4]=vec3(1.,.48,.07); k[5]=vec3(.86,.12,.13); int i = int(floor(u)); vec3 a = k[0], b = k[0]; for (int j = 0; j < 6; j++) { if (j == i) a = k[j]; if (j == i + 1) b = k[j]; } if (i == 5) b = a; float f = fract(u); return mix(a, b, smoothstep(1. - max(fwidth(u), .02), 1., f)); }',
/* plaats rond de romp: onderaan de hoek, naar de schouders toe de breedte (anders lopen alle lijnen samen bij de hals) */
'float kRond(vec3 p, float z){ bool m = uM.z > .5; float bx = m ? .185 : .145, a = atan(p.x / bx, z / .115) / 6.28318, b = p.x / bx * .205; if (z < 0.) b = (p.x < 0. ? -.5 : .5) - b; return mix(a, b, smoothstep(uS.y - .2, uS.y - .06, p.y)); }',
'vec3 kPatroon(){',
' vec3 p = vRust, k = uA; if (uPat == 0) return k;',
' vec3 q = vec3(abs(p.x), p.y, p.z) - uS; float a = dot(q, uD), r = length(q - uD * a);',
' bool mouw = uM.z > .5 && dot(q, vec3(.98,-.2,0.)) > -.012 && r < .125;',
' float y = mouw ? uS.y - .015 - a : p.y;',
' float t = mouw ? atan(q.z, dot(q, vec3(-uD.y, uD.x, 0.))) / 6.28318 * .34 : kRond(p, p.z - uM.w);',
' float n = mouw ? 1. : 1., u = clamp((y - uM.x) / (uM.y - uM.x), 0., 1.), z = p.z - uM.w;',
' if (uPat == 1) k = mix(uA, uB, kT(kZ(y / .062) - .56));',
' else if (uPat == 2) k = mix(uA, uB, kT(kZ(y / .15 + .28) - .5));',
' else if (uPat == 3) { float d = kZ(t * 14.) + kZ(y / .15); k = mix(uA, uB, kT(d - 1.)); float l1 = abs(fract(t * 14. + y / .15) - .5), l2 = abs(fract(t * 14. - y / .15) - .5); k = mix(k, uC, .75 * max(kT(.018 - l1), kT(.018 - l2))); }',
' else if (uPat == 4) { vec2 g = vec2(t * 30., y / .034); float o = mod(floor(g.y), 2.) * .5; vec2 f = vec2(fract(g.x + o) - .5, fract(g.y) - .5); k = mix(uA, uB, kT(.27 - length(f))); }',
' else if (uPat == 5) k = mix(uA, uB, kT(kZ(t * 9. + y / .11) - .62));',
' else if (uPat == 6) { float s = abs(abs(t) - .25); vec2 g = vec2(t * 74., y / .0125); g.x += mod(floor(g.y), 2.) * .5; float st = kT(.46 * smoothstep(.95, .15, u) - length(fract(g) - .5));',
'  k = mix(uA, uB, st * .8); if (mouw) { k = mix(uA, uB, kT(uS.y - .105 - y)); k = mix(k, vec3(.96), kL(y - (uS.y - .105), .0028)); } else { float br = .052 + .05 * smoothstep(.75, .1, u); k = mix(k, uB, kT(br - s)); k = mix(k, vec3(.96), kL(s - br, .0045)); float v = y - (uM.y - .055) - abs(p.x) * .22; k = mix(k, uB, kT(v)); k = mix(k, vec3(.96), kL(v, .0025)); } }',
' else if (uPat == 7) { float f = kF(p * 15.), g = kF(p * 17. + 31.); k = uA; k = mix(k, uB, kT(f - .53)); k = mix(k, uC, kT(g - .56)); k = mix(k, uB * .45, kT(kF(p * 21. + 70.) - .64)); }',
' else if (uPat == 8) k = kBoog(mouw ? clamp(1. - a / .2, 0., 1.) : u);',
' else if (uPat == 9) { float s = uM.z > .5 ? abs(p.x) - mix(uS.x * .84, uS.x * .3, clamp((p.y - uS.y + .15) / .22, 0., 1.)) : .062 - abs(abs(t) - .25); bool m2 = mouw || (p.y > uS.y - .2 && uM.z > .5) || uM.z < .5; if (m2) { k = mix(uA, uB, mouw ? 1. : kT(s)); if (!mouw) k = mix(k, uC, kL(s, .003)); } }',
' else if (uPat == 10) { float d = y - uS.y + .165; if (!mouw) { k = mix(uA, uB, kL(d, .03)); k = mix(k, uC, kL(abs(d) - .042, .0045)); } else k = mix(uA, uB, kT(uS.y - .12 - y)); }',
' else if (uPat == 11) k = mix(uA, uB, kT(.075 - kZ(t * 34.)));',
' else if (uPat == 12) { float d = (p.y - uS.y + .19) * .74 - p.x * .68 * sign(z); if (!mouw) { k = mix(uA, uB, kL(d, .042)); k = mix(k, uC, kL(abs(d) - .053, .004)); } }',
' else if (uPat == 13) { k = mix(uA, uB, kT(p.x)); k = mix(k, uC, kL(p.x, .0022)); }',
' else if (uPat == 14) k = mix(uB, uA, smoothstep(.08, .92, u));',
' else if (uPat == 15) { float d = y - uS.y + .2 - (kZ(t * 7.) - .5) * .075; k = uA; if (!mouw) { k = mix(k, uB, kL(d, .024)); k = mix(k, uC, kL(abs(d + .001) - .035, .0045)); } else k = mix(uA, uB, kT(uS.y - .12 - y)); }',
' else if (uPat == 16) { float w = y + sin(t * 6.28318 * 7.) * .012 + sin(t * 6.28318 * 3. + 1.) * .008; float f = fract(w / .085); k = mix(uA, uB, kT(f - .5) * kT(1. - f)); k = mix(k, uC, kL(f - .5, .07)); }',
' else if (uPat == 17) { float d = p.y - uS.y + .2 - abs(p.x) * .42; if (!mouw) { k = mix(k, uB, kL(d, .016)); k = mix(k, uC, kL(d + .036, .016)); k = mix(k, uB * .45, kL(d + .072, .016)); } else { float e = y - uS.y + .11; k = mix(k, uB, kL(e, .008)); k = mix(k, uC, kL(e + .018, .008)); } }',
' else if (uPat == 18) { vec2 g = vec2(t * 26., y / .042); vec2 f = fract(g), c = floor(g); float h = kH(vec3(c, f.x + f.y > 1. ? 3. : 9.)); k = mix(uA, uB, smoothstep(.15, .85, h * .55 + (1. - u) * .5)); k *= .86 + .28 * h; }',
' else if (uPat == 19) { float f = kF(p * 7. + 3.), g = kF(p * 11. + 20.); k = mix(vec3(.028,.022,.10), vec3(.23,.07,.46), smoothstep(.35, .7, f)); k = mix(k, vec3(.06,.33,.66), smoothstep(.52, .78, g) * .8); k = mix(k, vec3(.86,.24,.60), smoothstep(.6, .82, f * .6 + g * .45) * .6); vec3 c = floor(p * 95.), e = fract(p * 95.) - .5; float s = kH(c); k += vec3(1.) * step(.972, s) * smoothstep(.36, .05, length(e)) * 1.2; }',
' else if (uPat == 20) { k = uA; float d = y - uS.y + .2; float v = abs(p.x) * .55; k = mix(k, uB, kL(d - v, .0055)); k = mix(k, uB, kL(d - v + .024, .0035)); k = mix(k, uB, kL(d - v + .043, .002)); float s = abs(abs(t) - .25); if (!mouw) k = mix(k, uB, kL(s - .045, .0035)); else { k = uA; k = mix(k, uB, kL(y - uS.y + .11, .005)); } }',
' else if (uPat == 21) { float d = kZ(t * 20.) + kZ(y / .1); k = uA * (.93 + .12 * kT(d - 1.)); float l1 = abs(fract(t * 20. + y / .1) - .5), l2 = abs(fract(t * 20. - y / .1) - .5); k = mix(k, uB, .55 * max(kT(.03 - l1), kT(.03 - l2))); if (!mouw) { float s = abs(abs(t) - .25); k = mix(k, uB, .8 * kT(.05 - s)); } }',
' else if (uPat == 22) { if (!mouw) { float d = p.y - uS.y + .235 - abs(p.x) * .5; k = mix(k, uB, kL(d, .015)); k = mix(k, uB, kL(d + .042, .015)); k = mix(k, uB, kL(d + .084, .015)); float s = abs(abs(t) - .25); k = mix(k, uB, kT(.05 - s)); k = mix(k, uC, kL(s - .05, .004)); } else { k = mix(uA, uB, kT(uS.y - .115 - y)); k = mix(k, uC, kL(y - uS.y + .115, .003)); } }',
' else if (uPat == 30) { float d = p.z - uBeen.y; if (abs(p.x) > uBeen.x) { k = mix(k, uB, kL(d, .014)); k = mix(k, uC, kL(abs(d) - .021, .0028)); } }',
' else if (uPat == 31) { k = mix(uA, uB, kT(uM.x + .032 - p.y)); k = mix(k, uC, kL(p.y - uM.x - .032, .0025)); }',
' else if (uPat == 40) { float f = (p.z - uBeen.y) / uBeen.z; k = mix(uA, uB, kT(.34 + (p.y - uM.x) * 1.2 - f)); k = mix(k, uB, kT(f - .8 + (p.y - uM.x) * 1.4)); }',
' else if (uPat == 41) { float f = (p.z - uBeen.y) / uBeen.z - (p.y - uM.x) * 2.4; k = mix(k, uB, kL(f - .33, .03)); k = mix(k, uB, kL(f - .45, .03)); k = mix(k, uC, kT(.12 - (p.z - uBeen.y) / uBeen.z)); }',
' return k; }',
/* versie 231 (vraag van Victor: de kledij veel mooier): plooien, naden, stiksels en zachte schaduw. uSoort: 1 = T-shirt, 2 = topje, 3 = broek, 4 = rokje, 5 = schoen, 6 = boord.
   uPl = hoe het lijf nu staat: draai, vooroverbuigen, linkerarm en rechterarm omhoog. Enkel de sterkte van de plooien hangt ervan af, niet hun plaats: anders zwemmen ze over de stof */
'uniform vec4 uPl; uniform vec3 uKr; uniform float uHem; varying float vZoom; vec2 kDh = vec2(0.);',
'float kV(vec3 p){ float n = kN(p), r = 1. - abs(2. * n - 1.); return n * .55 + r * r * .45; }',
'float kD(float d, float w){ return kL(d, w) * clamp(2.2 * w / max(fwidth(d), 1e-6), 0., 1.); }',   /* dunne lijn die van ver verdwijnt in plaats van dik te worden */
'vec2 kMouw(vec3 p, out float a, out vec3 w){ vec3 q = vec3(abs(p.x), p.y, p.z) - uS; a = dot(q, uD); w = q - uD * a; float s = dot(q, vec3(.98,-.2,0.)) + .012; return vec2(uSoort == 1 ? smoothstep(-.02, .025, s) * smoothstep(.14, .12, length(w)) : 0., s); }',
'float kHoogte(vec3 p){',
' float zz = p.z - uM.w, k = p.x < 0. ? 3.7 : 11.3, h = 0.;',
' if (uSoort == 1 || uSoort == 2) {',
'  float a; vec3 w; vec2 m = kMouw(p, a, w); float d = uS.y - p.y, st = uSoort == 1 ? 1. : .7, kant = zz > 0. ? 1. : -1., b = smoothstep(.05, .2, d) * (1. - .45 * smoothstep(.3, .52, d));',
'  if (m.x < 1.) {',
'   float s = smoothstep(-.11, .11, p.x), tw = uPl.x * kant;',   /* schuine plooien van elke oksel naar de andere heup, sterker als het lijf draait of de arm omhoog gaat */
'   h = kV(vec3((p.x + d * .52) * 17. + 4., (d - p.x * .52) * 3., zz * 5.)) * s * b * (.0095 + .009 * max(tw, 0.) + .007 * uPl.z);',
'   h += kV(vec3((p.x - d * .52) * 17. + 31., (d + p.x * .52) * 3., zz * 5. + 9.)) * (1. - s) * b * (.0095 + .009 * max(-tw, 0.) + .007 * uPl.w);',
'   h += kV(vec3(p.x * 14., d * 2.4, zz * 14.)) * smoothstep(.22, .5, d) * .010;',   /* onderaan valt de stof recht naar beneden */
'   h += kV(vec3(p.x * 7. + 3., d * 21. + abs(p.x) * 9., zz * 7.)) * smoothstep(.2, .3, d) * smoothstep(.48, .38, d) * (.0028 + .011 * max(uPl.y, 0.));',
'   vec2 v = vec2(abs(p.x) - uS.x * .84, p.y - uS.y + .1); float R = length(v), t = atan(v.y, -v.x);',
'   h += kV(vec3(t * 2.7 + k, R * 5., zz > 0. ? 2. : 9.)) * exp(-R * R * 120.) * smoothstep(.0, .035, R) * smoothstep(0., .03, abs(zz)) * (.007 + .006 * (p.x > 0. ? uPl.z : uPl.w));',
'   h *= st;',
'  }',
'  if (m.x > 0.) h = mix(h, kV(vec3(w.x * 24. + a * 9. + k, a * 8., w.z * 24.)) * .0062 + kV(vec3(w.x * 44. + k, a * 14., w.z * 44. + a * 14.)) * .0018, m.x);',
' } else if (uSoort == 3) {',
'  vec2 v = vec2(abs(p.x) - .012, p.y - uKr.y + .065); float R = length(v), t = atan(v.y, v.x), lx = abs(p.x) - uKr.x - (uKr.y - p.y) * .14, lz = p.z - uKr.z, d = uKr.y - p.y;',
'  h = kV(vec3(t * 2.5 + k, R * 5., zz > 0. ? 2. : 9.)) * exp(-R * R * 60.) * smoothstep(0., .03, R) * smoothstep(0., .03, abs(zz)) * .0095;',
'  h += kV(vec3(lx * 16. + d * 2. + k, d * 3.8, lz * 16. - d * 2.)) * smoothstep(-.06, .16, d) * .0105 + kV(vec3(lx * 32. + k, d * 8., lz * 32.)) * smoothstep(0., .2, d) * .0024;',
' } else if (uSoort == 4) h = kV(vec3(p.x * 9., p.y * 9. + 3., zz * 9.)) * .0016;',
' return uSoort < 5 ? h * (.4 + .6 * smoothstep(.004, .045, vZoom)) : 0.; }',
'float kSt(float t){ return step(.34, fract(t * 240.)); }',   /* steekjes van 4 mm */
'vec3 kSchoen(vec3 p, vec3 k, inout float lijn, inout float diep){',   /* neus, hiel, rand onderaan en zijstukken met stiksels */
' float f = (p.z - uBeen.y) / uBeen.z, y = p.y - uM.x, x = abs(p.x) - uKr.x;',
' float neus = f - .79 + y * 1.1, hiel = .2 - y * .9 - f, rand = .016 + .01 * smoothstep(.6, .95, f) + .012 * smoothstep(.3, .05, f) - y, z1 = f - .40 - y * 1.5, z2 = f - .52 - y * 1.5;',
' float stuk = max(max(kT(neus), kT(hiel)), kT(rand)), vak = kT(z1) * kT(-z2) * (1. - stuk);',
' float mesh = (1. - stuk) * (1. - vak) * smoothstep(.028, .036, y); vec2 g = vec2(p.z * 260. + p.y * 40., p.y * 260. + p.x * 180.); g.x += mod(floor(g.y), 2.) * .5; k *= 1. - .17 * mesh * smoothstep(.36, .22, length(fract(g) - .5)) * smoothstep(.75, .3, max(fwidth(g.x), fwidth(g.y)));',
' k *= 1. - .07 * stuk + .05 * vak;',
' float r = min(min(abs(neus), abs(hiel)) * uBeen.z, abs(rand)); if (vak > 0. || abs(z1) < .02 || abs(z2) < .02) r = min(r, min(abs(z1), abs(z2)) * uBeen.z + 9. * kT(max(neus, max(hiel, rand))));',
' diep = max(diep, kD(r, .0011)); lijn = max(lijn, kD(r - .0032, .0005) * kSt(p.z + p.y * .7)); return k; }',
'vec3 kStof(){',
' vec3 p = vRust, k = kPatroon(), px = dFdx(p), py = dFdy(p); if (uSoort == 0) return k;',
' float l = dot(k, vec3(.3,.59,.11)), zz = p.z - uM.w, lijn = 0., diep = 0., ks = atan(p.x, zz) / 6.28318, nb = smoothstep(.02, .007, max(length(px), length(py)));',
' if (uSoort < 6) k *= 1. - .24 * smoothstep(.4, .95, l) * clamp(1. - metalness * 1.8, 0., 1.);',   /* wit is nooit helemaal wit: anders zie je geen plooi meer */
' if (uSoort < 5 && nb > 0.) { vec3 hh = vec3(0.); for (int i = 0; i < 3; i++) hh[i] = kHoogte(i == 0 ? p : i == 1 ? p + px : p + py); float h = hh.x; kDh = (hh.yz - h) * nb; k *= 1. + clamp(h / .012 - .5, -.5, .5) * .22 * nb; }',
' if (uSoort == 1 || uSoort == 2) {',
'  float a; vec3 w; vec2 m = kMouw(p, a, w); float d = uS.y - p.y; bool mw = m.x > .5;',
'  if (uSoort == 1 && abs(m.y) < .02 && length(w) < .13) { diep = max(diep, kD(m.y, .0011)); lijn = max(lijn, kD(m.y + .0055, .0005) * kSt(p.y + p.z * .7)); }',
'  if (!mw) { float s = (abs(ks) - .25) * .95; if (d > .11) diep = max(diep, kD(s, .0009)); if (uSoort == 1 && d < .05 && d > -.08) { float e = p.z - uS.z - .004; diep = max(diep, kD(e, .0009)); lijn = max(lijn, kD(e - .005, .0005) * kSt(p.x)); }',
'   vec2 v = vec2(abs(p.x) - uS.x * .9, p.y - uS.y + .12); k *= 1. - .22 * exp(-dot(v, v) * 420.); }',
'  if (vZoom < .03) { float e = mw ? atan(w.z, dot(w, vec3(-uD.y, uD.x, 0.))) * .055 : ks * .95; bool on = p.y < uS.y - .3; float z1 = on ? .0195 : .0042, z2 = on ? .0165 : .0072; lijn = max(lijn, max(kD(vZoom - z1, .0005), kD(vZoom - z2, .0005)) * kSt(e)); diep = max(diep, .5 * kD(vZoom - (on ? .0212 : .0088), .0009)); k *= 1. - .1 * smoothstep(.004, 0., vZoom); }',
' } else if (uSoort == 3 || uSoort == 4) {',
'  k *= 1. - .5 * smoothstep(uHem - .045, uHem + .006, p.y);',   /* schaduw van het shirt erboven */
'  if (uSoort == 3) { float s = (p.z - uKr.z - .004); bool zij = abs(p.x) > uKr.x + .02; if (zij) { diep = max(diep, kD(s, .001)); lijn = max(lijn, kD(s - .006, .0005) * kSt(p.y)); float y = uKr.y + .02 - p.y; vec2 b = vec2(s - .012 - max(y, 0.) * .16, y); if (y > -.06 && y < .1) { diep = max(diep, kD(b.x, .0016)); lijn = max(lijn, kD(b.x - .006, .0005) * kSt(p.y)); } }',
'   if (abs(p.x) < .03) { diep = max(diep, kD(p.x, .001) * step(uKr.y - .1, p.y)); if (zz > 0.) lijn = max(lijn, kD(p.x - .006, .0005) * kSt(p.y) * step(uKr.y - .06, p.y)); }',
'   vec2 v = vec2(p.x, p.y - uKr.y + .1); k *= 1. - .3 * exp(-dot(v, v) * 330.); }',
'  if (uSoort == 4) { float f = fract(ks * 36. + 36.), v = smoothstep(uKr.y + .03, uKr.y - .12, p.y); k *= 1. - v * (.34 * smoothstep(.78, .9, f) * (1. - smoothstep(.96, 1., f)) + .13 * smoothstep(.22, 0., f)); k *= 1. + v * .05 * smoothstep(.4, .75, f); }',
'  if (vZoom < .03 && p.y < uKr.y) lijn = max(lijn, max(kD(vZoom - .0195, .0005), kD(vZoom - .0165, .0005)) * kSt(uSoort == 3 ? atan(p.z - uKr.z, abs(p.x) - uKr.x - .04) * .11 : ks * 1.1));',
'  if (uHem > 5.) { float t = uM.y - p.y; if (t < .034) k *= .9 + .14 * smoothstep(-.6, .6, sin(p.y * 1500.)) * step(.004, t); diep = max(diep, kD(t - .035, .0012)); lijn = max(lijn, kD(t - .0385, .0005) * kSt(atan(zz, p.x) * .15)); }',   /* tailleband: alleen op de fotootjes te zien (kledijfoto.js), anders hangt het shirt erover */
' } else if (uSoort == 5) k = kSchoen(p, k, lijn, diep);',
' else { vec3 q = vec3(abs(p.x), p.y, p.z) - uS, w = q - uD * dot(q, uD); bool arm = dot(q, uD) > .03; float e = arm ? atan(w.z, dot(w, vec3(-uD.y, uD.x, 0.))) * .055 : atan(p.x, zz) * .075; float r = e * 330.; k *= 1. - .2 * smoothstep(.25, .0, abs(fract(r) - .5)) * clamp(.4 / max(fwidth(r), 1e-4), 0., 1.); k *= .97; }',   /* geribd boordje */
' k *= 1. - .3 * diep; k = mix(k, l < .06 ? k + .06 : k * .74, lijn * .8);',
' return k; }',
/* de plooien als echt reliëf voor het licht */
'vec3 kBult(vec3 pos, vec3 n, float kant){ vec3 a = dFdx(pos), b = dFdy(pos), r1 = cross(b, n), r2 = cross(n, a); float det = dot(a, r1) * kant; vec3 g = sign(det) * (kDh.x * r1 + kDh.y * r2); return normalize(abs(det) * n - g); }'].join('\n');
var HAAR = 'uniform vec4 uVlak; uniform vec2 uWeg; uniform float uStaart; varying vec3 vRust;';
/* 64 x 64 toevalsgetallen; groen = rood van een plek verder (37, 17), zo geeft een plaatje twee lagen tegelijk */
var RUIS = null;
function ruisKaart() {
  if (RUIS) return RUIS; var z = 20231, n = 64, v = [], d = new Uint8Array(n * n * 4), i, x, y;
  for (i = 0; i < n * n; i++) { z = z + 0x6D2B79F5 | 0; var t = Math.imul(z ^ z >>> 15, 1 | z); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; v.push(((t ^ t >>> 14) >>> 0) / 4294967296); }
  for (y = 0; y < n; y++) for (x = 0; x < n; x++) { i = (y * n + x) * 4; d[i] = v[y * n + x] * 255; d[i + 1] = v[(y + 17) % n * n + (x + 37) % n] * 255; d[i + 3] = 255; }
  RUIS = new T.DataTexture(d, n, n, T.RGBAFormat); RUIS.magFilter = RUIS.minFilter = T.NearestFilter; RUIS.generateMipmaps = false; RUIS.needsUpdate = true; return RUIS;
}
/* een materiaal klaarmaken voor patronen; de kleur zit dan in de uniforms en m.color blijft wit */
K.stof = function (m, k, soort) {
  T = window.THREE; var S = k.bot.LeftArm, D = k.bot.LeftForeArm.clone().sub(S).normalize(), z0 = 9, z1 = -9, y0 = 9, y1 = -9;
  var lijst = soort === 'schoen' ? k.D['Sneaker leather'] : soort === 'broek' ? (k.D['Loose shorts fabric'] || k.D['Fitted mini skirt']) : k.shirt;
  lijst.forEach(function (d) { for (var i = 0; i < d.n; i++) { var y = d.P[i * 3 + 1], z = d.P[i * 3 + 2]; y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } });
  var u = m.userData.kl = { uA: { value: kl('#ffffff') }, uB: { value: kl('#ffffff') }, uC: { value: kl('#ffffff') }, uS: { value: S.clone() }, uD: { value: D },
    uM: { value: new T.Vector4(y0, y1, soort === 'shirt' && k.g === 'm' ? 1 : 0, soort === 'broek' && k.rok ? k.rok.cz : (z0 + z1) / 2) }, uPl: { value: new T.Vector4(0, 0, 0, 0) }, uKr: { value: (soort === 'schoen' ? k.bot.LeftFoot : k.bot.LeftUpLeg).clone() }, uHem: { value: k.hem }, uBeen: { value: soort === 'schoen' ? v3(0, z0, z1 - z0) : v3(k.bot.LeftUpLeg.x * 0.9, k.bot.LeftUpLeg.z + 0.004, 1) } };
  m.defines = Object.assign({}, m.defines, { KP: 0, KS: window.GEENPLOOI ? 0 : soort === 'schoen' ? 5 : soort === 'boord' ? 6 : soort === 'broek' ? (k.g === 'v' ? 4 : 3) : k.g === 'v' ? 2 : 1 });
  m.onBeforeCompile = function (s) {
    Object.keys(u).forEach(function (n) { s.uniforms[n] = u[n]; }); s.uniforms.uRuis = { value: ruisKaart() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRust; attribute float aZoom; varying float vZoom;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRust = position; vZoom = aZoom;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= kStof();').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (uSoort > 0) normal = kBult(-vViewPosition, normal, faceDirection);');
  };
  m.customProgramCacheKey = function () { return 'kl-stof'; }; m.needsUpdate = true;
  if (m.normalScale) m.normalScale.set(0.06, 0.06);
};
/* onder een rokje draag je een broekje in dezelfde kleur: dan zie je geen been door de stof als de knieën buigen */
K.broekje = function (m, k) {
  var d = k.D['Fitted mini skirt'], y0 = 9; if (!d) return; d.forEach(function (q) { for (var i = 0; i < q.n; i++) y0 = Math.min(y0, q.P[i * 3 + 1]); });
  var u = m.userData.broekje = { value: new T.Color('#16181c') }, h = { value: new T.Vector2(y0 + 0.012, k.bot.Hips.y + 0.02) };
  m.onBeforeCompile = function (s) {
    s.uniforms.uBr = u; s.uniforms.uBh = h;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRust;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRust = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRust; uniform vec3 uBr; uniform vec2 uBh;').replace('#include <color_fragment>', '#include <color_fragment>\nif (vRust.y > uBh.x && vRust.y < uBh.y && abs(vRust.x) < .27) diffuseColor.rgb = uBr;');
  };
  m.customProgramCacheKey = function () { return 'kl-broekje'; }; m.needsUpdate = true;
};
K.patroon = function (m, naam, a, b, c) { var u = m.userData.kl; if (!u) return; var n = PATROON[naam] || 0; if (m.defines.KP !== n) { m.defines.KP = n; m.needsUpdate = true; } u.uA.value.set(a); u.uB.value.set(b || a); u.uC.value.set(c || b || a); };
/* haar: alles binnen een strook van het hoofd kan verdwijnen (onder een hoed of band) */
K.haar = function (m) {
  if (m.userData.klh) return; T = window.THREE; var u = m.userData.klh = { uVlak: { value: new T.Vector4(0, 1, 0, 0) }, uWeg: { value: new T.Vector2(9, 9) }, uStaart: { value: -9 }, uMid: { value: new T.Vector3() }, uVoor: { value: new T.Vector3(0, 0, 1) }, uStraal: { value: new T.Vector3(1, 1, 0) }, uRust: { value: new T.Matrix4() }, uTerug: { value: new T.Matrix4() } };
  m.onBeforeCompile = function (s) {
    s.uniforms.uVlak = u.uVlak; s.uniforms.uWeg = u.uWeg; ['uStaart', 'uMid', 'uVoor', 'uStraal', 'uRust', 'uTerug'].forEach(function (n) { s.uniforms[n] = u[n]; });
    /* dik haar wordt onder een band of rand tegen het hoofd gedrukt */
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRust; uniform vec4 uVlak; uniform vec2 uWeg; uniform vec3 uMid, uVoor, uStraal; uniform mat4 uRust, uTerug;').replace('#include <begin_vertex>', ['#include <begin_vertex>', 'vRust = (uRust * vec4(position, 1.)).xyz;', 'if (uStraal.z > .5) {', ' float hh = dot(uVlak.xyz, vRust) - uVlak.w, ho = max(max(uWeg.x - hh, hh - uWeg.y), 0.); vec3 hq = vRust - uMid; float hf = dot(hq, uVoor), he = length(vec2(hq.x / uStraal.x, hf / uStraal.y));',
      ' if (he > 1.045) { float hn = 1.045 + (he - 1.045) * smoothstep(-.004, .055, ho), hk = hn / he - 1.; transformed += mat3(uTerug) * (vec3(1., 0., 0.) * hq.x * hk + uVoor * hf * hk); }', '}'].join('\n'));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HAAR).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat hd = dot(uVlak.xyz, vRust) - uVlak.w; if (hd > uWeg.x && hd < uWeg.y && vRust.z > uStaart) discard;');
  };
  m.customProgramCacheKey = function () { return 'kl-haar'; }; m.needsUpdate = true;
};
/* een kleine lichtkoepel: zonder iets om te weerspiegelen is goud zwart */
var GLANS = null;
K.glans = function () {
  if (GLANS) return GLANS; T = window.THREE; var c = document.createElement('canvas'); c.width = 256; c.height = 128; var x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.42, '#c9d3df'); g.addColorStop(0.5, '#8b93a0'); g.addColorStop(0.58, '#6a6f78'); g.addColorStop(1, '#4b4e55'); x.fillStyle = g; x.fillRect(0, 0, 256, 128);
  [[30, 26, 26, 14], [120, 34, 40, 10], [205, 24, 22, 18]].forEach(function (q) { var r = x.createRadialGradient(q[0], q[1], 1, q[0], q[1], q[2]); r.addColorStop(0, '#ffffff'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(q[0] - q[2], q[1] - q[2], q[2] * 2, q[2] * 2); });
  GLANS = new T.CanvasTexture(c); GLANS.mapping = T.EquirectangularReflectionMapping; GLANS.encoding = T.sRGBEncoding; GLANS.userData.gedeeld = true; return GLANS;
};

/* ---------- hoofd: hoeden, petten, banden en kronen ---------- */
var PI = Math.PI;
function lichter(c, f) { var q = kl(c); return f > 0 ? q.lerp(kl('#ffffff'), f) : q.multiplyScalar(1 + f); }
/* de klep: a = richting (0 = vooraan) */
function klep(V, R, a, m, len, kleur, onder) {
  var hoek = 1.06, dik = 0.0028;
  function p(u, v, y) { var s = u * 2 - 1, f = a + s * hoek, b = R.op(f, 0.02, m), L = len * Math.pow(1 - Math.pow(Math.abs(s), 2.6), 0.62), d = R.F.clone().multiplyScalar(Math.cos(a)).addScaledVector(R.X, Math.sin(a)), q = L / len; return b.addScaledVector(d, L * v).addScaledVector(R.U, y * (0.25 + 0.75 * q) - (0.020 * s * s * v + 0.010 * v + 0.007 * v * v) * q); }
  V.net(36, 8, function (u, v) { return p(u, v, 0); }, function (u, v) { return v > 0.86 && v < 0.99 ? lichter(kleur, -0.12) : kl(kleur); }); V.net(36, 8, function (u, v) { return p(u, v, -dik); }, kl(onder), true);
  V.net(36, 1, function (u, v) { return p(u, 1, -dik * v); }, lichter(kleur, -0.1));
}
function teken(R, a, m, e0, e1, br) { var V = new Vorm(); V.uv = []; for (var j = 0; j <= 8; j++) for (var i = 0; i <= 8; i++) V.uv.push(i / 8, j / 8); V.net(8, 8, function (u, v) { return R.op(a + (u - 0.5) * br, e0 + (e1 - e0) * v, m(a, e0) + 0.0009); }, kl('#ffffff')); return V.klaar(); }
var HOED = {
  pet: function (k, c, o) {
    var om = o && o.om, a = om ? PI : 0, R = om ? rand(k, 0.062, -0.004) : rand(k, 0.05, 0.004), V = new Vorm(), m = function (f, e) { return 0.0085 + 0.011 * Math.sin(e) + 0.007 * Math.max(0, Math.cos(f - a)) * Math.sin(2 * e); };
    V.net(72, 14, function (u, v) { var f = u * 2 * PI, e = v * PI / 2; return R.op(f, e, m(f, e)); }, function (u, v) { return v < 0.07 ? lichter(c, -0.14) : kl(c); });
    V.net(72, 2, function (u, v) { var f = u * 2 * PI; return R.op(f, v * 0.05, m(f, 0) - 0.0035 * (v > 0 ? 1 : 0)); }, lichter(c, -0.35), true);
    [0, 1, 2].forEach(function (i) { var l = []; for (var j = -10; j <= 10; j++) { var e = PI / 2 - Math.abs(j) / 10 * (PI / 2 - 0.04), f = a + i * PI / 3 + (j < 0 ? PI : 0); l.push(R.op(f, e, m(f, e) + 0.0002)); } V.buis(l, 0.0009, lichter(c, -0.2), false, 60); });
    V.bol(R.op(0, PI / 2, m(0, PI / 2) + 0.001), 0.0075, lichter(c, -0.08), 1, 0.55, 1); klep(V, R, a, 0.0085, 0.074, c, lichter(c, -0.3));
    var licht = kl(c).r * 0.3 + kl(c).g * 0.59 + kl(c).b * 0.11 > 0.55; return { R: R, weg: [0.002, 9], d: [[V.klaar(), 'stof'], [teken(R, a, m, 0.2, 0.66, 0.42), licht ? 'tekenz' : 'tekenw']] };
  },
  zonneklep: function (k, c) {
    var R = rand(k, 0.046, 0.012), V = new Vorm(), m = function () { return 0.0055; };
    V.net(72, 5, function (u, v) { var f = u * 2 * PI, h = 0.30 - 0.10 * (1 - Math.cos(f)) / 2, d = 0.0028 * Math.sin(v * PI); return R.op(f, v * h, 0.005 + d); }, function (u, v) { return v < 0.15 || v > 0.85 ? lichter(c, -0.12) : kl(c); });
    klep(V, R, 0, 0.006, 0.076, c, lichter(c, -0.3)); return { R: R, weg: [0.003, 0.021], d: [[V.klaar(), 'stof'], [teken(R, 0, function () { return 0.0085; }, 0.05, 0.28, 0.24), 'tekenz']] };
  },
  zweetband: function (k, c) {
    var R = rand(k, 0.05, 0.026), V = new Vorm(); V.net(120, 10, function (u, v) { var f = u * 2 * PI; return R.op(f, (v - 0.5) * 0.36, 0.0015 + 0.0062 * Math.pow(Math.sin(v * PI), 0.45) + 0.0004 * Math.sin(u * 377)); }, function (u, v) { return lichter(c, -0.05 * (Math.round(u * 120 + v * 10) % 2)); });
    var l = kl(c); return { R: R, weg: [-0.013, 0.013], d: [[V.klaar(), 'stof'], [teken(R, 0, function () { return 0.0077; }, -0.12, 0.12, 0.25), l.r * 0.3 + l.g * 0.59 + l.b * 0.11 > 0.55 ? 'tekenz' : 'tekenw']] };
  },
  haarband: function (k, c) {
    var R = rand(k, 0.054, 0.014), V = new Vorm(); V.net(96, 6, function (u, v) { var f = u * 2 * PI, a = 0.5 + 0.5 * Math.cos(f); return R.op(f, (v - 0.5) * (0.17 + 0.13 * a), 0.0028 + 0.0018 * Math.sin(v * PI) + 0.0007 * Math.sin(v * 16 + 3 * Math.sin(f * 2))); }, function (u, v) { return Math.abs(v - 0.5) > 0.36 ? kl('#ffffff') : kl(c); });
    var K0 = R.op(PI, 0, 0.007), A = R.F.clone().negate(); V.bol(K0, 0.0125, lichter(c, -0.08), 1.25, 0.95, 0.8);
    [[-1, 0.105], [1, 0.082]].forEach(function (q) { var s = q[0]; V.net(5, 12, function (u, v) { var br = 0.008 + 0.010 * v; return K0.clone().addScaledVector(R.X, s * (0.008 + 0.026 * v) + (u - 0.5) * br * 1.5).addScaledVector(A, 0.004 + 0.014 * Math.sin(v * 2.6) + 0.002 * Math.sin(u * 6 + v * 7)).add(v3(0, -q[1] * v - 0.003 * Math.abs(u - 0.5) * (v > 0.95 ? -6 : 0), 0)); }, function (u, v) { return v > 0.92 ? kl('#ffffff') : kl(c); }); });
    return { R: R, weg: [-0.0075, 0.0075], d: [[V.klaar(), 'stof']] };
  },
  vissershoedje: function (k, c) {
    var R = rand(k, 0.044, 0.0), V = new Vorm(), top = R.op(0, PI / 2, 0.006).sub(R.c).dot(R.U), m = 0.012;
    function dm(f, e) { var p = R.op(f, e, m + 0.012 * Math.sin(2 * e)), h = p.clone().sub(R.c).dot(R.U), w = top * 1.02, h2 = w * Math.tanh(h / w * 1.25) / Math.tanh(1.25); return p.addScaledVector(R.U, h2 - h + 0.004); }
    V.net(72, 14, function (u, v) { return dm(u * 2 * PI, v * PI / 2); }, function (u, v) { return kl(c); });
    function br(u, v, d) { var f = u * 2 * PI, b = dm(f, 0), n = R.dir(f, 0); return b.addScaledVector(n, 0.05 * v + d * 0.4).addScaledVector(R.U, -0.030 * v - 0.012 * v * v - d); }
    V.net(72, 7, function (u, v) { return br(u, v, 0); }, function (u, v) { return Math.round(v * 7) % 2 ? lichter(c, -0.09) : kl(c); }); V.net(72, 5, function (u, v) { return br(u, v, 0.002); }, lichter(c, -0.22), true); V.net(72, 1, function (u, v) { return br(u, 1, 0.002 * v); }, lichter(c, -0.1));
    var l = [], i; for (i = 0; i < 48; i++) { var p = dm(i / 48 * 2 * PI, 0.95); l.push(p.addScaledVector(R.dir(i / 48 * 2 * PI, 0.7), 0.0004)); } V.buis(l, 0.0009, lichter(c, -0.2), true, 96);
    return { R: R, weg: [0.0, 9], d: [[V.klaar(), 'stof'], [teken(R, 0, function () { return 0.0155; }, 0.2, 0.52, 0.32), 'tekenw']] };
  },
  muts: function (k, c) {
    var R = rand(k, 0.044, -0.018), V = new Vorm(), rb = function (u) { return 0.0011 * Math.cos(u * 2 * PI * 46); };
    V.net(276, 12, function (u, v) { var f = u * 2 * PI, e = v * PI / 2; return R.op(f, e, 0.010 + 0.02 * Math.pow(Math.sin(e), 2) + rb(u) * Math.cos(e)).addScaledVector(R.F, -0.012 * Math.sin(e) * Math.sin(e)); }, function (u) { return lichter(c, -0.07 * (0.5 - 0.5 * Math.cos(u * 2 * PI * 46))); });
    V.net(276, 8, function (u, v) { var f = u * 2 * PI; return R.op(f, -0.03 + 0.5 * v, 0.0115 + 0.0045 * Math.pow(Math.sin(v * PI), 0.4) + rb(u)); }, function (u) { return lichter(c, 0.1 - 0.08 * (0.5 - 0.5 * Math.cos(u * 2 * PI * 46))); });
    pluis(V, R.op(0, PI / 2, 0.052).addScaledVector(R.F, -0.012), 0.029, kl('#f4f4f4')); return { R: R, weg: [0.0, 9], d: [[V.klaar(), 'stof']] };
  },
  kerstmuts: function (k) {
    var R = rand(k, 0.05, 0.004), V = new Vorm(), rood = '#c9202b', i, e0 = 0.95, bs = []; V.net(72, 10, function (u, v) { var f = u * 2 * PI, e = v * e0; return R.op(f, e, 0.011 + 0.006 * Math.sin(e) + 0.001 * Math.sin(f * 5 + e * 6)); }, kl(rood));
    var mid = v3(0, 0, 0); for (i = 0; i < 72; i++) { bs.push(R.op(i / 72 * 2 * PI, e0, 0.011 + 0.006 * Math.sin(e0) + 0.001 * Math.sin(i / 72 * 2 * PI * 5 + e0 * 6))); mid.add(bs[i]); } mid.divideScalar(72);
    var C = new T.CatmullRomCurve3([mid, mid.clone().addScaledVector(R.U, 0.042).addScaledVector(R.X, 0.010).addScaledVector(R.F, -0.004), mid.clone().addScaledVector(R.U, 0.072).addScaledVector(R.X, 0.054).addScaledVector(R.F, -0.015), mid.clone().addScaledVector(R.U, 0.036).addScaledVector(R.X, 0.108).addScaledVector(R.F, -0.025), mid.clone().addScaledVector(R.U, -0.03).addScaledVector(R.X, 0.132).addScaledVector(R.F, -0.03)]), t0 = C.getTangent(0);
    V.net(72, 22, function (u, v) { var q = new T.Quaternion().setFromUnitVectors(t0, C.getTangent(v)), s = 1 - 0.86 * Math.pow(v, 1.1) + 0.05 * Math.sin(v * PI); return C.getPoint(v).add(bs[Math.round(u * 72) % 72].clone().sub(mid).multiplyScalar(s * (1 + 0.05 * Math.sin(v * 20) * v)).applyQuaternion(q)); }, kl(rood));
    pluis(V, C.getPoint(1), 0.024, kl('#ffffff'));
    V.net(160, 14, function (u, v) { var f = u * 2 * PI, a = v * 2 * PI, r = 0.0165 + 0.0034 * (ruis(Math.round(u * 160) % 160, Math.round(v * 14) % 14) - 0.5), b = R.op(f, 0.06, 0.009); return b.addScaledVector(R.dir(f, 0), Math.cos(a) * r * 0.75).addScaledVector(R.U, Math.sin(a) * r); }, function (u, v) { return lichter('#ffffff', -0.05 * (Math.round(u * 160 + v * 14) % 2)); });
    return { R: R, weg: [-0.004, 9], d: [[V.klaar(), 'stof']] };
  },
  lauwerkrans: function (k) {
    var R = rand(k, 0.058, 0.03), V = new Vorm(), g = kl('#ffffff'), i, l = []; for (i = 0; i <= 40; i++) l.push(R.op(0.32 + i / 40 * (2 * PI - 0.64), 0, 0.006)); V.buis(l, 0.0016, g, false, 120);
    [-1, 1].forEach(function (s) { for (var i = 0; i < 17; i++) for (var j = 0; j < 2; j++) blad(s, 0.27 + i * 0.168, j); });
    function blad(s, f, j) { var a = R.op(s * f, 0.0, 0.0065), nm = R.dir(s * f, 0), tg = R.op(s * (f - 0.1), 0, 0.0065).sub(a).normalize(), op = R.U.clone(), L = 0.030 - 0.004 * j, r = tg.clone().multiplyScalar(0.84).addScaledVector(op, j ? -0.40 : 0.62).addScaledVector(nm, 0.30).normalize(), w = new T.Vector3().crossVectors(r, nm).normalize(), n2 = new T.Vector3().crossVectors(w, r).normalize(); V.net(6, 8, function (u, v) { var x = u * 2 - 1, br = 0.0068 * Math.pow(Math.sin(Math.pow(v, 0.8) * PI), 0.85); return a.clone().addScaledVector(r, v * L).addScaledVector(w, x * br).addScaledVector(n2, (Math.abs(x) - 0.4) * br * 0.55 + 0.004 * v * v); }, g); }
    return { R: R, weg: [-0.004, 0.010], d: [[V.klaar(), 'goud']] };
  },
  kroon: function (k) {
    var R = rand(k, 0.080, 0.062), V = new Vorm(), W = new Vorm(), g = kl('#ffffff'), n = 8;
    function p(f, h, d) { return R.op(f, 0, 0.007 + (d || 0)).addScaledVector(R.U, h).addScaledVector(R.dir(f, 0), h * 0.16); }
    function hh(u) { var x = Math.abs((u * n) % 1 - 0.5) * 2; return 0.026 + 0.031 * Math.pow(x, 1.7); }
    V.net(192, 6, function (u, v) { return p(u * 2 * PI, v * hh(u)); }, g); V.net(192, 6, function (u, v) { return p(u * 2 * PI, v * hh(u), -0.0022); }, g, true); V.net(192, 1, function (u, v) { return p(u * 2 * PI, hh(u), -0.0022 * v); }, g);
    [0.001, 0.017].forEach(function (h) { var l = []; for (var i = 0; i < 48; i++) l.push(p(i / 48 * 2 * PI, h, 0.0006)); V.buis(l, 0.0019, g, true, 144); });
    for (var i = 0; i < n; i++) { V.bol(p(i / n * 2 * PI, 0.0595, -0.001), 0.0042, g); W.bol(p(i / n * 2 * PI, 0.009, 0.0006), 0.0046, kl(['#c81e3a', '#1f58d6'][i % 2]), 1, 1, 1, 10); W.bol(p((i + 0.5) / n * 2 * PI, 0.009, 0.0004), 0.0027, kl('#f5f8ff'), 1, 1, 1, 8); }
    return { R: R, weg: [-0.001, 0.019], d: [[V.klaar(), 'goud'], [W.klaar(), 'steen']] };
  }
};
function ruis(a, b) { var s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }
function pluis(V, c, r, k0) { V.net(56, 34, function (u, v) { var a = u * 2 * PI, e = (v - 0.5) * PI, j = Math.round(v * 34), q = r * (1 + (j === 0 || j === 34 ? 0 : 0.17 * (ruis(Math.round(u * 56) % 56, j) - 0.5))); return v3(c.x + Math.cos(a) * Math.cos(e) * q, c.y + Math.sin(e) * q, c.z - Math.sin(a) * Math.cos(e) * q); }, function (u, v) { return lichter('#' + k0.getHexString(), -0.06 * (Math.round(u * 56 + v * 34) % 2)); }); }
/* ---------- brillen ---------- */
var GLAS = {      /* omtrek van een glas rond (0,0), in mm; x naar de slaap toe */
  bril: function (a) { return super2(a, 25, 18.5, 3.2, 0.06); }, zonnebril: function (a) { return super2(a, 27, 20, 3.0, 0.14); }, rond: function (a) { return super2(a, 21.5, 21.5, 2, 0); },
  piloot: function (a) { var p = super2(a, 27, 22, 2.35, 0.0); if (p[1] < 0) { p[0] += p[1] * -0.10; p[1] *= 1.18; } return p; }
};
function super2(a, w, h, n, sch) { var c = Math.cos(a), s = Math.sin(a), r = Math.pow(Math.pow(Math.abs(c), n) + Math.pow(Math.abs(s), n), -1 / n), y = s * r * h; return [c * r * w * (1 + sch * y / h * 0.5), y + (y > 0 ? sch * c * r * 6 : 0)]; }
function bril(k, id, sc) {
  var c = k.kop, ox = Math.abs(c.oog.x), y0 = c.oy - 0.002, sport = id === 'sportbril', dun = id === 'piloot' || id === 'rond', V = new Vorm(), G = new Vorm(), wit = kl('#ffffff'), mm = 0.001, i;
  /* hoe ver steekt het gezicht uit achter de glazen (zonder de neus)? */
  var vorm = sport ? null : GLAS[id], cx = Math.max(ox + 0.001, sport ? 0 : 0.0315), kr = sport ? 5.2 : 2.6, zf = -9;
  c.p.forEach(function (q) { var a = Math.abs(q[0]); if (a < 0.017 || a > cx + 0.02 || q[1] > y0 + 0.021 || q[1] < y0 - 0.021) return; zf = Math.max(zf, q[2] + kr * a * a); }); zf += dun ? 0.0035 : 0.0045;
  function op(x, y, d) { return v3(x, y0 + y, zf - kr * x * x + (y - 0.0) * 0.10 + (d || 0)); }
  var zijX, zijY;
  if (sport) {
    /* één doorlopend vizier met een uitsparing voor de neus */
    var B = 0.069, on = function (x) { var a = Math.abs(x); return -0.021 + 0.017 * Math.exp(-Math.pow(a / 0.0135, 2)) + 0.012 * Math.pow(a / B, 3); }, bo = function (x) { return 0.0195 - 0.008 * Math.pow(Math.abs(x) / B, 3); };
    G.net(40, 8, function (u, v) { var x = (u * 2 - 1) * B; return op(x, on(x) + (bo(x) - on(x)) * v, 0.0016 * Math.sin(v * PI)); }, function (u, v) { return lichter(sc, v * 0.45 - 0.2); });
    var l = []; for (i = -20; i <= 20; i++) l.push(op(i / 20 * B, bo(i / 20 * B), 0.0004)); V.buis(l, 0.0026, wit, false, 80); zijX = B; zijY = 0.0135;
    [-1, 1].forEach(function (s) { V.bol(op(s * 0.0085, -0.007, -0.002), 0.003, wit, 0.8, 1.6, 1); });
  } else {
    [-1, 1].forEach(function (s) {
      var l = [], q; for (i = 0; i < 44; i++) { q = vorm(i / 44 * 2 * PI); l.push(op(s * (cx + q[0] * mm), q[1] * mm)); } V.buis(l, dun ? 0.0009 : 0.0019, wit, true, 88);
      if (id === 'zonnebril') V.net(44, 1, function (u, v) { q = vorm(u * 2 * PI); return op(s * (cx + q[0] * mm * (1 + 0.06 * v)), q[1] * mm * (1 + 0.06 * v), 0.0012); }, wit);
      G.net(44, 6, function (u, v) { q = vorm(u * 2 * PI); return op(s * (cx + q[0] * mm * v), q[1] * mm * v, 0.0002); }, function (u, v) { q = vorm(u * 2 * PI); return id === 'bril' || id === 'rond' ? wit : lichter(id === 'piloot' ? '#4a5a3a' : '#15181d', q[1] < 0 ? 0.22 * -q[1] * v / 22 : 0); });
      if (dun) V.bol(op(s * 0.0095, -0.007, -0.004), 0.0028, wit, 0.7, 1.5, 1, 8);
    });
    var bx = cx - vorm(PI)[0] * -mm; bx = cx + vorm(PI)[0] * mm; var by = id === 'piloot' ? 0.007 : 0.004; V.buis([op(-bx, by), op(-bx * 0.4, by + 0.0028, 0.0015), op(bx * 0.4, by + 0.0028, 0.0015), op(bx, by)], dun ? 0.001 : 0.002, wit, false, 24);
    if (id === 'piloot') V.buis([op(-bx - 0.004, 0.0165), op(0, 0.0185, 0.001), op(bx + 0.004, 0.0165)], 0.0009, wit, false, 24);
    zijX = cx + vorm(0.35)[0] * mm; zijY = 0.0085;
  }
  /* poten: van het scharnier langs de slaap, over het oor en erachter naar beneden */
  var oor = c.oor, by2 = c.oy + 0.0035, bz = oor.lel[2] - 0.004;
  [-1, 1].forEach(function (s) {
    var h = op(zijX, zijY), l = [v3(s * h.x, h.y, h.z)], n = 5; for (var j = 1; j <= n; j++) { var t = j / n, z = h.z + (bz - h.z) * t, y = h.y + (by2 - h.y) * t, x = Math.max(breed(k, y, z), h.x * (1 - t)) + 0.0024; if (j === 1) x = Math.max(x, h.x + 0.0012); if (j === n) x = Math.max(breed(k, y + 0.004, z), 0.066) + 0.001; l.push(v3(s * x, y, z)); }
    var e = l[n]; l.push(v3(s * (Math.abs(e.x) - 0.001), e.y - 0.006, e.z - 0.014), v3(s * (Math.abs(e.x) - 0.004), e.y - 0.024, e.z - 0.022)); V.buis(l, dun ? 0.0009 : 0.0016, wit, false, 60, dun ? null : v3(0.7, 1.5, 0.7));
  });
  return { d: [[V.klaar(), id === 'piloot' ? 'goud' : id === 'rond' ? 'staal' : 'montuur'], [G.klaar(), id === 'bril' || id === 'rond' ? 'helder' : sport ? 'spiegel' : 'donkerglas']] };
}
/* ---------- sieraden en polsen ---------- */
function sieraad(k, id, sc) {
  var o = k.kop.oor, L = o.lel, V = new Vorm(), wit = kl('#ffffff');
  if (id === 'oorbellen' || id === 'oorstekers') {
    [-1, 1].forEach(function (s) {
      var c = v3(s * (L[0] + 0.0005), L[1] + 0.0035, L[2]);
      if (id === 'oorstekers') { V.bol(c.clone().add(v3(s * 0.0022, 0.0018, 0.001)), 0.0034, wit, 0.75, 1, 1, 10); return; }
      var r = 0.0105, l = [], m = c.clone().add(v3(s * 0.001, -r + 0.001, 0)); for (var i = 0; i < 28; i++) { var a = i / 28 * 2 * PI; l.push(v3(m.x + s * 0.0018 * Math.sin(a), m.y + Math.cos(a) * r, m.z + Math.sin(a) * r)); } V.buis(l, 0.00135, wit, true, 56);
    });
    return { d: [[V.klaar(), id === 'oorstekers' ? 'diamant' : 'goud']] };
  }
  /* ketting: ligt rond de hals, vooraan lager */
  var N = k.bot.Neck, H = k.huid, vr = k.g === 'v', c0 = v3(0, N.y - 0.012, N.z + 0.012), X = v3(1, 0, 0), n = 64, pt = [], i, j;
  /* hoe ver zit de huid in richting d, in een schijf loodrecht op U */
  function huidR(d, U, mx) { var b = 0; for (var j = 0; j < H.n; j++) { var x = H.P[j * 3] - c0.x, y = H.P[j * 3 + 1] - c0.y, z = H.P[j * 3 + 2] - c0.z; if (Math.abs(x * U.x + y * U.y + z * U.z) > 0.009) continue; var r = x * d.x + y * d.y + z * d.z, q = Math.hypot(x - d.x * r, y - d.y * r, z - d.z * r); if (r > b && r < mx && q < 0.016) b = r; } return b; }
  if (vr) for (i = 0; i < 24 && Math.max(huidR(X, v3(0, 1, 0), 0.16), huidR(v3(-1, 0, 0), v3(0, 1, 0), 0.16)) > 0.071; i++) c0.y += 0.004;   /* zo laag als kan, maar niet over de schouders */
  for (i = 0; i < n; i++) { var a = i / n * 2 * PI, t = vr ? 0.25 + 0.4 * (1 + Math.cos(a)) / 2 : 0.42, U = v3(0, Math.cos(t), Math.sin(t)), F = v3(0, -Math.sin(t), Math.cos(t)), d = F.multiplyScalar(Math.cos(a)).addScaledVector(X, Math.sin(a)); pt.push([d, huidR(d, U, vr ? 0.125 : 0.16)]); }
  for (j = 0; j < 3; j++) pt = pt.map(function (q, i) { return [q[0], Math.max(q[1], (pt[(i + 1) % n][1] + pt[(i + n - 1) % n][1]) / 2)]; });
  var P = pt.map(function (q) { return c0.clone().addScaledVector(q[0], q[1] + 0.0022); }), C = new T.CatmullRomCurve3(P, true), len = C.getLength(), sch = Math.round(len / 0.0052);
  for (i = 0; i < sch; i++) V.bol(C.getPointAt(i / sch), 0.0024, wit, 1, 1, 1, 6);
  var hg = P[0].clone().add(v3(0, -0.012, 0.0025)); V.bol(hg, 0.0088, wit, 1, 1, 0.42, 16); return { huid: [[V, 'goud']] };
}
function pols(k, id, sc) {
  var uit = [], beide = ['Left', 'Right'];
  function band(zij, t0, t1, d, bol) { return velGeo(omArm(k, zij, 'ForeArm', 'Hand', t0, t1, function (t, r) { return d + bol * Math.sqrt(klem(r / 0.006, 0, 1)); })); }
  if (/^polsband/.test(id)) beide.forEach(function (z) { uit.push([band(z, 0.70, 0.95, 0.0008, 0.0052), 'polsstof']); });
  else if (id === 'horloge') {
    uit.push([band('Left', 0.845, 0.93, 0.0009, 0.0014), 'rubber']); var A = k.bot.LeftForeArm, B = k.bot.LeftHand, m = A.clone().lerp(B, 0.888), as = B.clone().sub(A).normalize(), H = k.huid;
    var I = k.bot.LeftHandIndex1, P = k.bot.LeftHandPinky1, n = new T.Vector3().crossVectors(I.clone().sub(P), as).normalize(); if (n.x < 0) n.negate(); n.addScaledVector(as, -n.dot(as)).normalize(); var b = 0; for (var i = 0; i < H.n; i++) { var x = H.P[i * 3] - m.x, y = H.P[i * 3 + 1] - m.y, z = H.P[i * 3 + 2] - m.z, l = x * as.x + y * as.y + z * as.z, h = x * n.x + y * n.y + z * n.z; if (Math.abs(l) < 0.014 && h < 0.06 && Math.hypot(x - n.x * h - as.x * l, y - n.y * h - as.y * l, z - n.z * h - as.z * l) < 0.012) b = Math.max(b, h); }
    var S = new T.Vector3().crossVectors(as, n), V = new Vorm(), W = new Vorm(), c = m.clone().addScaledVector(n, b), wit = kl('#ffffff');
    function doos(V, maat, prof, kleur) { V.net(48, prof.length - 1, function (u, v) { var q = prof[Math.round(v * (prof.length - 1))], a = u * 2 * PI, s = super2(a, maat * q[0], maat * q[0] * 1.12, 4, 0); return c.clone().addScaledVector(S, s[0]).addScaledVector(as, s[1]).addScaledVector(n, q[1]); }, kleur); }
    doos(V, 0.0172, [[0.9, -0.002], [1, 0.0015], [1, 0.0068], [0.94, 0.0088], [0.86, 0.0092]], wit); doos(W, 0.0172, [[0.86, 0.0091], [0.5, 0.0096], [0.0001, 0.0097]], kl('#07090c')); doos(W, 0.0172, [[0.60, 0.0099], [0.52, 0.0099]], kl(sc)); doos(W, 0.0172, [[0.42, 0.0099], [0.36, 0.0099]], kl('#ffffff'));
    uit.push([V, 'staal', 'Left'], [W, 'scherm', 'Left']);
  } else if (id === 'armsleeve') { var a = k.bot.RightArm, f = langs(a, k.bot.RightForeArm), g = langs(k.bot.RightForeArm, k.bot.RightHand), mg = arm(k, 'Right'); uit.push([velGeo(snijd(k, k.huid, [function (x, y, z) { return (f(x, y, z) - 0.42) * 0.28; }, function (x, y, z) { return (0.93 - g(x, y, z)) * 0.25; }], function () { return 0.0016; }, mg)), 'armstof']); }
  else if (id === 'ondershirt') beide.forEach(function (z) { var f = langs(k.bot[z + 'Arm'], k.bot[z + 'ForeArm']), g = langs(k.bot[z + 'ForeArm'], k.bot[z + 'Hand']), mg = arm(k, z, k.g === 'v'), S = k.bot[z + 'Arm']; uit.push([velGeo(snijd(k, k.huid, [function (x, y, w) { return k.g === 'v' ? Math.min((Math.abs(x) - S.x * z0(z) * 0.62), S.y + 0.055 - y) : (f(x, y, w) - 0.12) * 0.28; }, function (x, y, w) { return (0.95 - g(x, y, w)) * 0.25; }], function () { return 0.0022; }, mg)), 'onderstof']); });
  return { vel: uit };
  function z0(z) { return z === 'Left' ? 1 : -1; }
}
function arm(k, zij, ruim) { var s = zij === 'Left' ? 1 : -1, H = k.huid, mg = {}; ['Arm', 'ForeArm', 'Hand'].concat(ruim ? ['Shoulder'] : []).concat(k.nr.LeftRol0Arm != null ? ['Rol0Arm', 'Rol1Arm'] : []).forEach(function (n) { mg[k.nr[zij + n]] = 1; }); if (ruim) ['Spine1', 'Spine2', 'Neck'].forEach(function (n) { mg[k.nr[n]] = 1; }); return function (i) { var w = 0; for (var j = 0; j < 4; j++) if (mg[H.B[i * 4 + j]]) w += H.W[i * 4 + j]; return w > 0.4 && H.P[i * 3] * s > 0; }; }
/* ---------- sokken ---------- */
var SOK = { laag: [0.85, 'wit'], laagzwart: [0.85, 'zwart'], hoog: [0.60, 'wit'], hoogzwart: [0.60, 'zwart'], sport: [0.60, 'sport'], strepen: [0.57, 'wit', 'sport'], retro: [0.57, 'wit', 'retro'], knie: [0.12, 'zwart'] };
function sokken(k, id) {
  var q = SOK[id] || SOK.laag, uit = []; ['Left', 'Right'].forEach(function (z) {
    function st(a, b, e) { return velGeo(omArm(k, z, 'Leg', 'Foot', a, b, function (t, r) { return e + 0.0014 * trap(0.03, 0.0, (t - q[0]) * 0.5) * Math.min(1, r / 0.002); })); }
    uit.push([st(q[0], 1.12, 0.0016), 'sok_' + q[1]]); if (q[2]) [0.05, 0.085].forEach(function (d, i) { uit.push([st(q[0] + d, q[0] + d + 0.02, 0.0022), q[2] === 'sport' ? 'sok_sport' : i ? 'sok_blauw' : 'sok_rood']); });
  });
  return { vel: uit };
}
/* ---------- materialen ---------- */
function maak(naam, sc, wit) {
  var g = K.glans(), S = function (o) { return new T.MeshStandardMaterial(o); }, m;
  if (naam === 'stof') m = S({ vertexColors: true, roughness: 0.92, side: T.DoubleSide });
  else if (naam === 'goud') m = S({ color: '#f0b93a', roughness: 0.24, metalness: 0.92, envMap: g, envMapIntensity: 1.25, side: T.DoubleSide });
  else if (naam === 'staal') m = S({ color: '#aeb6c0', roughness: 0.28, metalness: 0.9, envMap: g, envMapIntensity: 1.1 });
  else if (naam === 'diamant') m = S({ color: '#ffffff', roughness: 0.05, metalness: 0.75, envMap: g, envMapIntensity: 1.6 });
  else if (naam === 'steen') m = S({ vertexColors: true, roughness: 0.08, metalness: 0.35, envMap: g, envMapIntensity: 1.2 });
  else if (naam === 'montuur') m = S({ color: '#15171b', roughness: 0.32, metalness: 0.1, envMap: g, envMapIntensity: 0.5, side: T.DoubleSide });
  else if (naam === 'helder') m = S({ color: '#eaf3fb', roughness: 0.04, metalness: 0.2, envMap: g, envMapIntensity: 0.8, transparent: true, opacity: 0.16, side: T.DoubleSide, depthWrite: false });
  else if (naam === 'donkerglas') m = S({ vertexColors: true, roughness: 0.06, metalness: 0.4, envMap: g, envMapIntensity: 0.55, side: T.DoubleSide, transparent: true, opacity: 0.94 });
  else if (naam === 'spiegel') m = S({ vertexColors: true, roughness: 0.08, metalness: 0.7, envMap: g, envMapIntensity: 1.1, side: T.DoubleSide });
  else if (naam === 'rubber') m = S({ color: '#1a1c20', roughness: 0.7, side: T.DoubleSide });
  else if (naam === 'scherm') m = S({ vertexColors: true, roughness: 0.12, metalness: 0.1, envMap: g, envMapIntensity: 0.35, side: T.DoubleSide });
  else if (naam === 'tekenw' || naam === 'tekenz') { m = S({ transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false, side: T.DoubleSide }); m.userData.teken = naam === 'tekenw'; }
  else m = S({ color: sc, roughness: 0.92, side: T.DoubleSide });
  return m;
}
var SOKKL = { wit: '#f2f2f0', zwart: '#1b1c20', rood: '#c43b3b', blauw: '#1d4fa8' };
/* oude looks: bril, zonnebril en oorbellen stonden vroeger bij de extra's */
K.nieuw = function (av) {
  var e = av.extra, o = null; if (e === 'bril' || e === 'zonnebril') o = { bril: av.bril && av.bril !== 'geen' ? av.bril : e, extra: 'geen' }; else if (e === 'oorbellen') o = { sieraad: av.sieraad && av.sieraad !== 'geen' ? av.sieraad : e, extra: 'geen' };
  return o ? Object.assign({}, av, o) : av;
};
var KLEUR = { wit: '#f4f4f2', zwart: '#1a1c20' };
function hoed(k, id, sc) {
  var m = /^(pet|zweetband)(wit|zwart)$/.exec(id); if (m) return HOED[m[1]](k, KLEUR[m[2]]);
  if (id === 'petachter') return HOED.pet(k, sc, { om: true }); if (id === 'zonneklep') return HOED.zonneklep(k, KLEUR.wit); if (id === 'muts') return HOED.muts(k, sc); if (id === 'vissershoedje') return HOED.vissershoedje(k, '#2b3a55');
  return HOED[id] ? HOED[id](k, sc) : null;
}
function haal(k, slot, id, sc) {
  var s = slot + id + (slot === 'sokken' ? '' : sc); if (k.geo[s]) return k.geo[s]; var r = slot === 'extra' ? hoed(k, id, sc) : slot === 'bril' ? bril(k, id, sc) : slot === 'sieraad' ? sieraad(k, id, sc) : slot === 'pols' ? pols(k, id, sc) : sokken(k, id);
  if (r && r.huid) r.vel = r.huid.map(function (q) { return [huidVorm(k, q[0], k.huid), q[1]]; });
  if (r && r.vel) r.vel = r.vel.map(function (q) { return q[2] ? [q[0].klaar(), q[1], q[2]] : q; });
  return (k.geo[s] = r);
}
K.haal = haal;
var OORUIT = { bob: 0.028, lang: 0.02, vlecht: 0.016, boxbraids: 0.02 };
function oorUit(H, k, av) { var h = av.hair || 'eigen', m = k.g !== 'v' ? 0 : h === 'eigen' ? (k.donker ? 0.013 : 0) : OORUIT[h] ? OORUIT[h] + (k.donker ? 0.009 : 0) : 0; if (m && av.sieraad === 'oorstekers') m += 0.006; return 1 + m / k.kop.oor.lel[0]; }
function weg(l) { (l || []).forEach(function (m) { if (m.parent) m.parent.remove(m); m.material.dispose(); }); }
/* alles aandoen wat bij dit uiterlijk hoort; teken(wit) geeft het SwingLab-teken als canvas */
K.kleed = function (H, av, sc, teken) {
  var k = H.kl; if (!k) return; T = window.THREE; H.los = H.los || {}; av = K.nieuw(av); var tk = teken(true) ? 1 : 0;
  function vast(geo, mat, bot) { var m = new T.Mesh(geo, mat), b = null; H.model.traverse(function (o) { if (o.isBone && kort(o) === bot) b = o; }); m.matrixAutoUpdate = false; m.matrix.copy(k.inv[bot]); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; b.add(m); return m; }
  function vel(geo, mat) { var m = new T.SkinnedMesh(geo, mat); H.thuis.add(m); m.bind(H.skel, new T.Matrix4()); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; return m; }
  ['extra', 'bril', 'sieraad', 'pols', 'sokken'].forEach(function (slot) {
    var id = av[slot] || (slot === 'sokken' ? 'laag' : 'geen'), s = id + sc + tk; if (H.los[slot] && H.los[slot].s === s) return; if (H.los[slot]) weg(H.los[slot].l); var L = H.los[slot] = { s: s, l: [], r: null }; if (id === 'geen') return;
    var r = null; try { r = haal(k, slot, id, sc); } catch (e) { if (window.console) console.warn('SwingLab extra', slot, id, e); } if (!r) return; L.r = r;
    (r.d || []).forEach(function (q) {
      var m = maak(q[1], sc); if (m.userData.teken != null) { var c = teken(m.userData.teken); if (!c) return; var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; m.map = t; }
      var o = vast(q[0], m, 'Head'); if (/teken|helder/.test(q[1])) { o.castShadow = false; o.renderOrder = q[1] === 'helder' ? 4 : 3; } L.l.push(o);
      if (slot === 'sieraad') { o.userData.oor0 = o.matrix.clone(); L.oor = o; }
    });
    (r.vel || []).forEach(function (q) {
      var n = q[1], kleur = sc; if (n.indexOf('sok_') === 0) kleur = SOKKL[n.slice(4)] || sc; else if (n === 'polsstof') kleur = id === 'polsbandwit' ? KLEUR.wit : id === 'polsbandzwart' ? KLEUR.zwart : sc; else if (n === 'armstof') kleur = '#1b1d22'; else if (n === 'onderstof') kleur = '#f1f2f3';
      var m = maak(n, kleur); L.l.push(q[2] ? vast(q[0], m, 'LeftForeArm') : vel(q[0], m));
    });
  });
  /* oren onder het haar: de oorbellen iets naar buiten, zodat je ze ziet */
  var so = H.los.sieraad && H.los.sieraad.oor; if (so) so.matrix.copy(so.userData.oor0).multiply(new T.Matrix4().makeScale(oorUit(H, k, av), 1, 1));
  if (!H.los.zool) { H.los.zool = { l: [] }; ['zool', 'onder'].forEach(function (n) { k.zolen[n].forEach(function (g) { var m = vel(g, new T.MeshStandardMaterial({ roughness: 0.75, side: T.DoubleSide })); m.userData.zool = n; H.los.zool.l.push(m); }); }); H.model.traverse(function (o) { if (o.isMesh && !o.userData.zool && /midsole|outsole/i.test(o.material.name || '')) { o.visible = false; o.userData.hideAlways = true; } }); }
  /* haar onder de hoed weg */
  var r = H.los.extra && H.los.extra.r, hoedje = !!(r && r.R); (H.cat.hair || []).concat((H.extraMeshes || []).filter(function (m) { return !m.userData.baard; }).map(function (m) { m.material.userData.rust = m.userData.rust; return m.material; })).forEach(function (m) { K.haar(m); var u = m.userData.klh; if (m.userData.rust) { u.uRust.value.copy(m.userData.rust); u.uTerug.value.copy(m.userData.rust).invert(); } if (hoedje) { u.uVlak.value.set(r.R.U.x, r.R.U.y, r.R.U.z, r.R.d); u.uWeg.value.set(r.weg[0], r.weg[1]); u.uStaart.value = k.g === 'v' && (!av.hair || av.hair === 'eigen') ? r.R.c.z - r.R.diep - 0.014 : -9; u.uMid.value.copy(r.R.c); u.uVoor.value.copy(r.R.F); u.uStraal.value.set(r.R.op(PI / 2, 0, 0.002).sub(r.R.c).length(), r.R.diep + 0.002, av.hair && av.hair !== 'eigen' ? 1 : 0); } else { u.uWeg.value.set(9, 9); u.uStraal.value.z = 0; } });
  (H.cat.hairMesh || []).concat(H.extraMeshes || []).forEach(function (o) { o.castShadow = !hoedje; });
};
K.zool = function (H, a, b) { if (H.los && H.los.zool) H.los.zool.l.forEach(function (m) { m.material.color.set(m.userData.zool === 'zool' ? a : b); }); };
K._ = { rand: rand, Vorm: Vorm, snijd: snijd, velGeo: velGeo, omArm: omArm, langs: langs, breed: breed, kl: kl, v3: v3, klem: klem, trap: trap, huidBij: huidBij };
})();
