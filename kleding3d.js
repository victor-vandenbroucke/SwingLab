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
  var H = k.huid = k.D.Skin[0], b = k.bot; if (window.SwingGezicht && !window.GEENGEZICHT) try { SwingGezicht.vorm(k, M); } catch (e) { if (window.console) console.warn('SwingLab gezicht', e); }   /* versie 279 */
  nekschuin(k); if (!window.GEENSLB) { schoudergordel(k); gladBot(H, 8, gordel); } H.zoek = rooster(H.P, H.n);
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
K.leef = function (H3, dt, rust) {
  K.wacht = null; if (!H3.kl || !H3.B || !H3.B.hips) return; T = window.THREE; dt = klem(dt || 0.016, 0.001, 0.05); if (H3.los && H3.los.kostuum && H3.los.kostuum.r) { if (H3.los.kostuum.mantel) mantelLeef(H3, dt, rust); return; }   /* geen rok en geen plooien onder een kostuum */ var hb = H3.B.hips, L = H3.leven || (H3.leven = { p: v3(0, 0, 0), v: v3(0, 0, 0), a: v3(0, 0, 0), q: new T.Quaternion(), qv: null, w: 0, sn: null, t: v3(0, 0, 0), u: v3(0, 0, 0), pl: new T.Vector4() });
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
'  float lx = abs(p.x) - uKr.x - (uKr.y - p.y) * .14, lz = p.z - uKr.z, d = uKr.y - p.y;',
'  h = kV(vec3(lx * 16. + d * 2. + k, d * 3.8, lz * 16. - d * 2.)) * smoothstep(-.06, .16, d) * .0105 + kV(vec3(lx * 32. + k, d * 8., lz * 32.)) * smoothstep(0., .2, d) * .0024;',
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
'   }',   /* versie 234 (vraag van Victor): geen ster van kreukels en geen donkere vlek aan het kruis */
'  if (uSoort == 4) { float f = fract(ks * 36. + 36.), v = smoothstep(uKr.y + .03, uKr.y - .12, p.y); k *= 1. - v * (.34 * smoothstep(.78, .9, f) * (1. - smoothstep(.96, 1., f)) + .13 * smoothstep(.22, 0., f)); k *= 1. + v * .05 * smoothstep(.4, .75, f); }',
'  if (vZoom < .03 && p.y < uKr.y) lijn = max(lijn, max(kD(vZoom - .0195, .0005), kD(vZoom - .0165, .0005)) * kSt(uSoort == 3 ? atan(p.z - uKr.z, abs(p.x) - uKr.x - .04) * .11 : ks * 1.1));',
'  if (uHem > 5.) { float t = uM.y - p.y; if (t < .034) k *= .9 + .14 * smoothstep(-.6, .6, sin(p.y * 1500.)) * step(.004, t); diep = max(diep, kD(t - .035, .0012)); lijn = max(lijn, kD(t - .0385, .0005) * kSt(atan(zz, p.x) * .15)); }',   /* tailleband: alleen op de fotootjes te zien (kledijfoto.js), anders hangt het shirt erover */
' } else if (uSoort == 5) k = kSchoen(p, k, lijn, diep);',
' else { vec3 q = vec3(abs(p.x), p.y, p.z) - uS, w = q - uD * dot(q, uD); bool arm = dot(q, uD) > .03; float e = arm ? atan(w.z, dot(w, vec3(-uD.y, uD.x, 0.))) * .055 : atan(p.x, zz) * .075; float r = e * 330.; k *= 1. - .2 * smoothstep(.25, .0, abs(fract(r) - .5)) * clamp(.4 / max(fwidth(r), 1e-4), 0., 1.); k *= .97; }',   /* geribd boordje */
' k *= 1. - .3 * diep; k = mix(k, l < .06 ? k + .06 : k * .74, lijn * .8);',
' return k; }',
/* de plooien als echt reliëf voor het licht */
'vec3 kBult(vec3 pos, vec3 n, float kant){ vec3 a = dFdx(pos), b = dFdy(pos), r1 = cross(b, n), r2 = cross(n, a); float det = dot(a, r1) * kant; vec3 g = sign(det) * (kDh.x * r1 + kDh.y * r2); return normalize(abs(det) * n - g); }'].join('\n');
/* uKlep (versie 274): vooraan mag het stuk zonder haar hoger zijn dan opzij en achteraan (x = hoeveel hoger, y en z = van waar tot waar rond het hoofd), voor een zonneklep */
var KLEPH = 'uniform vec3 uMid, uVoor, uKlep; float klepH(vec3 p) { vec3 q = p - uMid; float f = dot(q, uVoor); return uKlep.x * smoothstep(uKlep.y, uKlep.z, f / max(.001, length(vec2(q.x, f)))); }';
var HAAR = 'uniform vec4 uVlak; uniform vec2 uWeg; uniform float uStaart, uLaag; varying vec3 vRust; ' + KLEPH;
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
  if (m.userData.klh) return; T = window.THREE; var u = m.userData.klh = { uKop: { value: new Float32Array(63) }, uDruk: { value: new T.Vector2(9, 9) }, uOor: { value: new T.Vector4(0, 0, 1, 1) }, uOorX: { value: 0 }, uVal: { value: new T.Vector3(0.055, 0.012, 0) }, uPers: { value: -9 }, uTil: { value: new T.Vector3() }, uAchter: { value: new T.Vector3() }, uVlak: { value: new T.Vector4(0, 1, 0, 0) }, uWeg: { value: new T.Vector2(9, 9) }, uStaart: { value: -9 }, uMid: { value: new T.Vector3() }, uVoor: { value: new T.Vector3(0, 0, 1) }, uStraal: { value: new T.Vector3(1, 1, 0) }, uLaag: { value: -9 }, uKlep: { value: new T.Vector3(0, 0, 1) }, uRust: { value: new T.Matrix4() }, uTerug: { value: new T.Matrix4() } };
  m.onBeforeCompile = function (s) {
    s.uniforms.uVlak = u.uVlak; s.uniforms.uWeg = u.uWeg; ['uStaart', 'uLaag', 'uMid', 'uVoor', 'uKlep', 'uStraal', 'uRust', 'uTerug', 'uKop', 'uDruk', 'uOor', 'uOorX', 'uPers', 'uTil', 'uVal', 'uAchter'].forEach(function (n) { s.uniforms[n] = u[n]; });
    /* dik haar wordt onder een band of rand tegen het hoofd gedrukt. Versie 275: tegen de echte vorm van het hoofd (uKop, uit kopMaat) en nooit platter dan het oor, anders komt er huid door. uTil schuift de paardenstaart onder een hoed */
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRust; uniform vec4 uVlak; uniform vec2 uWeg; uniform vec3 uStraal; uniform mat4 uRust, uTerug; uniform float uLaag, uKop[63], uOorX, uPers, uStaart; uniform vec2 uDruk; uniform vec3 uTil, uVal, uAchter; uniform vec4 uOor; ' + KLEPH + ' float kopR(float a, float h) { a = clamp(a, 0., 1.) * 8.; h = clamp((h + .09) / .03, 0., 6.); float i = min(floor(a), 7.), j = min(floor(h), 5.); int n = int(j) * 9 + int(i); return mix(mix(uKop[n], uKop[n + 1], a - i), mix(uKop[n + 9], uKop[n + 10], a - i), h - j); }').replace('#include <begin_vertex>', ['#include <begin_vertex>', 'vRust = (uRust * vec4(position, 1.)).xyz;',
      /* versie 275: draagt iemand oorbellen, dan ligt lang haar achter het oor: schuin over de slaap naar achter (uAchter: diepte, hoogte van de bocht, hoe schuin; 0 = uit) */
      'if (uAchter.z > 0.) { float az = min(0., uAchter.x + max(0., vRust.y - uAchter.y) * uAchter.z - vRust.z) * .88 * smoothstep(.046, .064, abs(vRust.x)); vRust.z += az; transformed += mat3(uTerug) * vec3(0., 0., az); }',
      'if (uStraal.z > .5 && vRust.y > uLaag) {', ' float hh = dot(uVlak.xyz, vRust) - uVlak.w, ho = max(max(uDruk.x - hh, hh - uDruk.y - klepH(vRust)), 0.);',
      ' if (ho < uVal.x && vRust.z > uPers - .04) { vec3 hq = vRust - uMid; float hf = dot(hq, uVoor), hx = max(abs(hq.x), .001), he = length(vec2(hx, hf)), hl = kopR(atan(hx, hf) / 3.14159, hh) + uVal.z;',
      '  if (he > hl) { float hn = hl + (he - hl) * smoothstep(-.004, uVal.x, ho), ow = smoothstep(1.7, 1., length(vec2((vRust.z - uOor.x) / uOor.z, (vRust.y - uOor.y) / uOor.w))) * smoothstep(-.001, uVal.y, ho); if (ow > 0.) hn = max(hn, min(he, he * uOorX * (.8 + .2 * ow) / hx));',
      '   float hk = (hn / he - 1.) * smoothstep(uLaag, uLaag + .03, vRust.y) * smoothstep(uPers - .04, uPers, vRust.z); transformed += mat3(uTerug) * (vec3(1., 0., 0.) * hq.x * hk + uVoor * hf * hk); } } }',
      'if (uTil.y != 0.) transformed += mat3(uTerug) * uTil * smoothstep(uStaart + .012, uStaart - .004, vRust.z);'].join('\n'));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HAAR).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat hd = dot(uVlak.xyz, vRust) - uVlak.w; if (hd > uWeg.x && hd < uWeg.y + klepH(vRust) && vRust.z > uStaart && vRust.y > uLaag) discard;');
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

/* versie 270: een lichtkoepel met veel kleine felle lampen, zodat elk vlakje van een geslepen steen anders oplicht */
var VONK = null;
K.vonken = function () {
  if (VONK) return VONK; T = window.THREE; var c = document.createElement('canvas'); c.width = 512; c.height = 256; var x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256), i; g.addColorStop(0, '#f2f7ff'); g.addColorStop(0.45, '#b4c4dc'); g.addColorStop(1, '#6b7a94'); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
  for (i = 0; i < 90; i++) { var w = 10 + ruis(i, 1) * 34, h = 8 + ruis(i, 2) * 22; x.fillStyle = ['#ffffff', '#ffffff', '#3a465c', '#ffffff', '#dff0ff', '#2b3548', '#ffe9c8', '#cfe0ff'][i % 8]; x.fillRect(ruis(i, 3) * 512 - w / 2, ruis(i, 4) * 256 - h / 2, w, h); }
  VONK = new T.CanvasTexture(c); VONK.mapping = T.EquirectangularReflectionMapping; VONK.encoding = T.sRGBEncoding; VONK.userData.gedeeld = true; return VONK;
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
    var licht = kl(c).r * 0.3 + kl(c).g * 0.59 + kl(c).b * 0.11 > 0.55; return { R: R, weg: [0.002, 9], staart: om ? 0.034 : false, d: [[V.klaar(), 'stof'], [teken(R, a, m, 0.2, 0.66, 0.42), licht ? 'tekenz' : 'tekenw']] };
  },
  zonneklep: function (k, c) {
    /* versie 274, vraag van Victor: past op elk kapsel. De voorkant is hoog zoals bij een echte zonneklep (geen blote huid meer onder de haarlijn) en loopt opzij naar een smalle band. Het haar verdwijnt precies onder die vorm (klepH), op de schuine kant iets later: anders zie je daar een randje huid */
    var R = rand(k, 0.046, 0.012), V = new Vorm(), laag = 0.019, hoog = 0.048, C0 = 0.10, C1 = 0.68, E = [], i, j;
    for (i = 0; i <= 96; i++) { var f0 = i / 96 * 2 * PI, h0 = laag + (hoog - laag) * trap(C0, C1, Math.cos(f0)), e0 = h0 / 0.1; for (j = 0; j < 5; j++) e0 = Math.asin(Math.min(0.9, h0 / R.schil(R.dir(f0, e0), 0.005))); E.push(e0); }
    var top = function (u) { return E[Math.round(u * 96)]; };
    V.net(96, 8, function (u, v) { return R.op(u * 2 * PI, v * top(u), 0.005 + 0.0028 * Math.sin(v * PI)); }, function (u, v) { return v < 0.1 || v > 0.9 ? lichter(c, -0.12) : kl(c); });
    V.net(96, 1, function (u, v) { return R.op(u * 2 * PI, top(u), 0.005 - 0.0065 * v); }, lichter(c, -0.2));   /* de dikte bovenaan: anders kijk je tussen klep en hoofd */
    klep(V, R, 0, 0.006, 0.076, c, lichter(c, -0.3)); return { R: R, weg: [0.0015, laag - 0.0008], klep: [hoog - laag, C0 + 0.055, C1 + 0.055], d: [[V.klaar(), 'stof'], [teken(R, 0, function () { return 0.0085; }, 0.12, 0.37, 0.27), 'tekenz']] };
  },
  zweetband: function (k, c) {
    var R = rand(k, 0.05, 0.026), V = new Vorm(); V.net(120, 10, function (u, v) { var f = u * 2 * PI; return R.op(f, (v - 0.5) * 0.36, 0.0015 + 0.0062 * Math.pow(Math.sin(v * PI), 0.45) + 0.0004 * Math.sin(u * 377)); }, function (u, v) { return lichter(c, -0.05 * (Math.round(u * 120 + v * 10) % 2)); });
    var l = kl(c); return { R: R, weg: [-0.013, 0.013], d: [[V.klaar(), 'stof'], [teken(R, 0, function () { return 0.0077; }, -0.12, 0.12, 0.25), l.r * 0.3 + l.g * 0.59 + l.b * 0.11 > 0.55 ? 'tekenz' : 'tekenw']] };
  },
  haarband: function (k, c) {
    var R = rand(k, 0.054, 0.014), V = new Vorm(); V.net(96, 6, function (u, v) { var f = u * 2 * PI, a = 0.5 + 0.5 * Math.cos(f); return R.op(f, (v - 0.5) * (0.17 + 0.13 * a), 0.0064 + 0.0018 * Math.sin(v * PI) + 0.0007 * Math.sin(v * 16 + 3 * Math.sin(f * 2))); }, function (u, v) { return Math.abs(v - 0.5) > 0.36 ? kl('#ffffff') : kl(c); });
    var K0 = R.op(PI, 0, 0.007), A = R.F.clone().negate(); V.bol(K0, 0.0125, lichter(c, -0.08), 1.25, 0.95, 0.8);
    [[-1, 0.105], [1, 0.082]].forEach(function (q) { var s = q[0]; V.net(5, 12, function (u, v) { var br = 0.008 + 0.010 * v; return K0.clone().addScaledVector(R.X, s * (0.008 + 0.026 * v) + (u - 0.5) * br * 1.5).addScaledVector(A, 0.004 + 0.014 * Math.sin(v * 2.6) + 0.002 * Math.sin(u * 6 + v * 7)).add(v3(0, -q[1] * v - 0.003 * Math.abs(u - 0.5) * (v > 0.95 ? -6 : 0), 0)); }, function (u, v) { return v > 0.92 ? kl('#ffffff') : kl(c); }); });
    return { R: R, weg: [-0.0075, 0.0075], druk: [-0.0125, 0.0125], d: [[V.klaar(), 'stof']] };
  },
  vissershoedje: function (k, c) {
    var R = rand(k, 0.044, 0.0), V = new Vorm(), top = R.op(0, PI / 2, 0.006).sub(R.c).dot(R.U), m = 0.012;
    function dm(f, e) { var p = R.op(f, e, m + 0.012 * Math.sin(2 * e)), h = p.clone().sub(R.c).dot(R.U), w = top * 1.02, h2 = w * Math.tanh(h / w * 1.25) / Math.tanh(1.25); return p.addScaledVector(R.U, h2 - h + 0.004); }
    V.net(72, 14, function (u, v) { return dm(u * 2 * PI, v * PI / 2); }, function (u, v) { return kl(c); });
    function br(u, v, d) { var f = u * 2 * PI, b = dm(f, 0), n = R.dir(f, 0); return b.addScaledVector(n, 0.05 * v + d * 0.4).addScaledVector(R.U, -0.030 * v - 0.012 * v * v - d); }
    V.net(72, 7, function (u, v) { return br(u, v, 0); }, function (u, v) { return Math.round(v * 7) % 2 ? lichter(c, -0.09) : kl(c); }); V.net(72, 5, function (u, v) { return br(u, v, 0.002); }, lichter(c, -0.22), true); V.net(72, 1, function (u, v) { return br(u, 1, 0.002 * v); }, lichter(c, -0.1));
    var l = [], i; for (i = 0; i < 48; i++) { var p = dm(i / 48 * 2 * PI, 0.95); l.push(p.addScaledVector(R.dir(i / 48 * 2 * PI, 0.7), 0.0004)); } V.buis(l, 0.0009, lichter(c, -0.2), true, 96);
    return { R: R, weg: [0.0, 9], staart: 0.040, d: [[V.klaar(), 'stof'], [teken(R, 0, function () { return 0.0155; }, 0.2, 0.52, 0.32), 'tekenw']] };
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
    return { R: R, weg: [9, 9], druk: [-0.012, 0.016], d: [[V.klaar(), 'goud']] };
  },
  kroon: function (k) {
    var R = rand(k, 0.080, 0.062), V = new Vorm(), W = new Vorm(), g = kl('#ffffff'), n = 8;
    function p(f, h, d) { return R.op(f, 0, 0.007 + (d || 0)).addScaledVector(R.U, h).addScaledVector(R.dir(f, 0), h * 0.16); }
    function hh(u) { var x = Math.abs((u * n) % 1 - 0.5) * 2; return 0.026 + 0.031 * Math.pow(x, 1.7); }
    V.net(192, 6, function (u, v) { return p(u * 2 * PI, v * hh(u)); }, g); V.net(192, 6, function (u, v) { return p(u * 2 * PI, v * hh(u), -0.0022); }, g, true); V.net(192, 1, function (u, v) { return p(u * 2 * PI, hh(u), -0.0022 * v); }, g);
    [0.001, 0.017].forEach(function (h) { var l = []; for (var i = 0; i < 48; i++) l.push(p(i / 48 * 2 * PI, h, 0.0006)); V.buis(l, 0.0019, g, true, 144); });
    for (var i = 0; i < n; i++) { V.bol(p(i / n * 2 * PI, 0.0595, -0.001), 0.0042, g); W.bol(p(i / n * 2 * PI, 0.009, 0.0006), 0.0046, kl(['#c81e3a', '#1f58d6'][i % 2]), 1, 1, 1, 10); W.bol(p((i + 0.5) / n * 2 * PI, 0.009, 0.0004), 0.0027, kl('#f5f8ff'), 1, 1, 1, 8); }
    return { R: R, weg: [9, 9], druk: [-0.003, 0.021], val: 0.034, d: [[V.klaar(), 'goud'], [W.klaar(), 'steen']] };   /* niets weghalen, enkel plat drukken: anders zie je van boven huid achter de rand */
  }
};
function ruis(a, b) { var s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }
function pluis(V, c, r, k0) { V.net(56, 34, function (u, v) { var a = u * 2 * PI, e = (v - 0.5) * PI, j = Math.round(v * 34), q = r * (1 + (j === 0 || j === 34 ? 0 : 0.17 * (ruis(Math.round(u * 56) % 56, j) - 0.5))); return v3(c.x + Math.cos(a) * Math.cos(e) * q, c.y + Math.sin(e) * q, c.z - Math.sin(a) * Math.cos(e) * q); }, function (u, v) { return lichter('#' + k0.getHexString(), -0.06 * (Math.round(u * 56 + v * 34) % 2)); }); }
/* ---------- brillen ---------- */
var GLAS = {      /* omtrek van een glas rond (0,0), in mm; x naar de slaap toe */
  bril: function (a) { return super2(a, 25, 18.5, 3.2, 0.06); }, zonnebril: function (a) { return super2(a, 27, 20, 3.0, 0.14); }, rond: function (a) { return super2(a, 21.5, 21.5, 2, 0); },
  /* versie 270: een hart, en de grote vierkante glazen van de diamanten bril */
  hartbril: function (a) { var c = Math.cos(a); return [27 * c * c * c, 1.42 * (13 * Math.sin(a) + 5 * Math.cos(2 * a) + 2 * Math.sin(3 * a) - Math.cos(4 * a)) + 3.2]; }, diamantbril: function (a) { return super2(a, 27.5, 20.5, 3.6, 0.13); },
  piloot: function (a) { var p = super2(a, 27, 22, 2.35, 0.0); if (p[1] < 0) { p[0] += p[1] * -0.10; p[1] *= 1.18; } return p; }
};
function super2(a, w, h, n, sch) { var c = Math.cos(a), s = Math.sin(a), r = Math.pow(Math.pow(Math.abs(c), n) + Math.pow(Math.abs(s), n), -1 / n), y = s * r * h; return [c * r * w * (1 + sch * y / h * 0.5), y + (y > 0 ? sch * c * r * 6 : 0)]; }
function bril(k, id, sc) {
  if (id === 'pixelbril') return pixelbril(k); if (id === 'skibril') return skibril(k, sc);
  var c = k.kop, ox = Math.abs(c.oog.x), y0 = c.oy - 0.002, sport = id === 'sportbril', dun = id === 'piloot' || id === 'rond', hart = id === 'hartbril', dia = id === 'diamantbril', V = new Vorm(), G = new Vorm(), Z = new Vorm(), FK = [], wit = kl(hart ? '#e3224c' : '#ffffff'), mm = 0.001, i;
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
      var l = [], q; var nr = hart ? 96 : 44; for (i = 0; i < nr; i++) { q = vorm(i / nr * 2 * PI); l.push(op(s * (cx + q[0] * mm), q[1] * mm)); } V.buis(l, dun ? 0.0009 : hart ? 0.0023 : dia ? 0.0030 : 0.0019, wit, true, nr * 2);
      /* de diamanten bril: stenen rond elk glas */
      if (dia) { var Cr = new T.CatmullRomCurve3(l, true), ns = 26; for (i = 0; i < ns; i++) { var ps = Cr.getPointAt(i / ns), nz = v3(2 * kr * ps.x, 0.05, 1).normalize(); steen(Z, ps.clone().addScaledVector(nz, 0.0018), nz, 0.0031, '#ffffff', { h: 0.55 }); if (i % 4 === (s > 0 ? 0 : 2)) FK.push([ps.clone().addScaledVector(nz, 0.005), 0.042]); } }
      if (id === 'zonnebril') V.net(44, 1, function (u, v) { q = vorm(u * 2 * PI); return op(s * (cx + q[0] * mm * (1 + 0.06 * v)), q[1] * mm * (1 + 0.06 * v), 0.0012); }, wit);
      G.net(hart ? 96 : 44, 6, function (u, v) { q = vorm(u * 2 * PI); return op(s * (cx + q[0] * mm * v), q[1] * mm * v, 0.0002); }, function (u, v) { q = vorm(u * 2 * PI); return id === 'bril' || id === 'rond' ? wit : hart ? kl('#7d0f2b').lerp(kl('#ff6f92'), klem(0.5 - q[1] * v / 46, 0, 1) * 0.7) : dia ? kl('#7a4a12').lerp(kl('#ffd98a'), klem(0.5 - q[1] * v / 40, 0, 1)) : lichter(id === 'piloot' ? '#4a5a3a' : '#15181d', q[1] < 0 ? 0.22 * -q[1] * v / 22 : 0); });
      if (dun) V.bol(op(s * 0.0095, -0.007, -0.004), 0.0028, wit, 0.7, 1.5, 1, 8);
    });
    var bx = cx - vorm(PI)[0] * -mm; bx = cx + vorm(PI)[0] * mm; var by = id === 'piloot' ? 0.007 : 0.004; V.buis([op(-bx, by), op(-bx * 0.4, by + 0.0028, 0.0015), op(bx * 0.4, by + 0.0028, 0.0015), op(bx, by)], dun ? 0.001 : 0.002, wit, false, 24);
    if (id === 'piloot') V.buis([op(-bx - 0.004, 0.0165), op(0, 0.0185, 0.001), op(bx + 0.004, 0.0165)], 0.0009, wit, false, 24);
    zijX = cx + vorm(0.35)[0] * mm; zijY = 0.0085;
  }
  poten(V, k, op(zijX, zijY), wit, dun ? 0.0009 : 0.0016, dun ? null : v3(0.7, 1.5, 0.7));
  if (hart) return { d: [[V.klaar(), 'lak'], [G.klaar(), 'donkerglas']] }; if (dia) return { d: [[V.klaar(), 'goud'], [G.klaar(), 'spiegel'], [Z.klaar(), 'briljant'], [fonkels(FK), 'fonkel']] };
  return { d: [[V.klaar(), id === 'piloot' ? 'goud' : id === 'rond' ? 'staal' : 'montuur'], [G.klaar(), id === 'bril' || id === 'rond' ? 'helder' : sport ? 'spiegel' : 'donkerglas']] };
}
/* de poten van een bril: van het scharnier langs de slaap, over het oor en erachter naar beneden */
function poten(V, k, h, kleur, r, plat) {
  var oor = k.kop.oor, by2 = k.kop.oy + 0.0035, bz = oor.lel[2] - 0.004;
  [-1, 1].forEach(function (s) {
    var l = [v3(s * h.x, h.y, h.z)], n = 5; for (var j = 1; j <= n; j++) { var t = j / n, z = h.z + (bz - h.z) * t, y = h.y + (by2 - h.y) * t, x = Math.max(breed(k, y, z), h.x * (1 - t)) + (k.g === 'm' && j > 1 && j < n ? 0.0056 : 0.0024); if (j === 1) x = Math.max(x, h.x + 0.0012); if (j === n) x = Math.max(breed(k, y + 0.004, z), 0.066) + 0.001; l.push(v3(s * x, y, z)); }
    var e = l[n]; l.push(v3(s * (Math.abs(e.x) - 0.001), e.y - 0.006, e.z - 0.014), v3(s * (Math.abs(e.x) - 0.004), e.y - 0.024, e.z - 0.022)); V.buis(l, r, kleur, false, 60, plat);
  });
}
/* versie 270: een zonnebril van blokjes en een skibril */
function pixelbril(k) {
  var c = k.kop, V = new Vorm(), y0 = c.oy + 0.0005, px = 0.0044, kr = 2.2, zf = -9, z = kl('#0d0e12'), rij = [[0, 15], [0, 14], [1, 14, 1], [2, 13], [3, 12], [4, 11]], wit = { '1,4': 1, '1,5': 1, '2,5': 1, '2,6': 1, '3,6': 1, '3,7': 1, '1,8': 1, '2,9': 1, '3,10': 1 };
  c.p.forEach(function (q) { var a = Math.abs(q[0]); if (a < 0.017 || a > 0.058 || q[1] > y0 + 0.008 || q[1] < y0 - 0.026) return; zf = Math.max(zf, q[2] + kr * a * a); }); zf += 0.0055;
  function vol(r, i) { var a = i < 0 ? -i - 1 : i, q = rij[r]; return !!q && a >= q[0] && a <= q[1]; }
  function p(x, r, d) { return v3(x * px, y0 - r * px, zf - kr * x * x * px * px - r * px * 0.06 + d); }
  function vier(a, b, e, f, kk) { V.drie(a, b, e, kk); V.drie(a, e, f, kk); }
  for (var r = 0; r < rij.length; r++) for (var i = -16; i < 16; i++) { if (!vol(r, i)) continue; var a = i < 0 ? -i - 1 : i, kk = wit[r + ',' + (i < 0 ? a : 18 - a)] && a > 2 ? kl('#f4f6fa') : z, d = 0.0045;
    vier(p(i, r + 1, 0), p(i + 1, r + 1, 0), p(i + 1, r, 0), p(i, r, 0), kk); vier(p(i + 1, r + 1, -d), p(i, r + 1, -d), p(i, r, -d), p(i + 1, r, -d), z);
    if (!vol(r - 1, i)) vier(p(i, r, 0), p(i + 1, r, 0), p(i + 1, r, -d), p(i, r, -d), z); if (!vol(r + 1, i)) vier(p(i, r + 1, -d), p(i + 1, r + 1, -d), p(i + 1, r + 1, 0), p(i, r + 1, 0), z);
    if (!vol(r, i - 1)) vier(p(i, r + 1, -d), p(i, r + 1, 0), p(i, r, 0), p(i, r, -d), z); if (!vol(r, i + 1)) vier(p(i + 1, r + 1, 0), p(i + 1, r + 1, -d), p(i + 1, r, -d), p(i + 1, r, 0), z); }
  poten(V, k, p(15.6, 0.5, -0.003), z, 0.0021, v3(0.8, 1.0, 0.8)); return { d: [[V.klaar(), 'lak']] };
}
function skibril(k, sc) {
  var c = k.kop, V = new Vorm(), G = new Vorm(), W = new Vorm(), B = 0.074, kr = 5.0, y0 = c.oy + 0.001, zf = -9, i, K = ['#ffb13c', '#ff4f7b', '#8a3cff', '#1fb6ff'].map(kl);
  c.p.forEach(function (q) { var a = Math.abs(q[0]); if (a > B - 0.006 || q[1] > y0 + 0.026 || q[1] < y0 - 0.006) return; zf = Math.max(zf, q[2] + kr * a * a); }); zf += 0.006;
  function on(x) { var a = Math.abs(x); return -0.0265 + 0.0175 * Math.exp(-Math.pow(a / 0.0145, 2)) + 0.013 * Math.pow(a / B, 5); } function bo(x) { return 0.0300 - 0.013 * Math.pow(Math.abs(x) / B, 5); }
  function op(x, y, d) { return v3(x, y0 + y, zf - kr * x * x + y * 0.06 + (d || 0)); }
  G.net(56, 14, function (u, v) { var x = (u * 2 - 1) * B; return op(x, on(x) + (bo(x) - on(x)) * v, 0.0035 * Math.sin(v * PI)); }, function (u, v) { var q = klem((1 - u) * 0.62 + v * 0.38, 0, 0.999) * 3, j = Math.floor(q); return K[j].clone().lerp(K[j + 1], q - j); });
  var l = []; for (i = -26; i <= 26; i++) l.push([i / 26 * B, bo(i / 26 * B)]); for (i = 26; i >= -26; i--) l.push([i / 26 * B, on(i / 26 * B)]);
  V.buis(l.map(function (q) { return op(q[0], q[1], 0.0002); }), 0.0034, kl('#f3f5f8'), true, 220);
  V.net(l.length, 3, function (u, v) { var q = l[Math.round(u * l.length) % l.length], a = Math.abs(q[0]); return op(q[0] * (1 - 0.02 * v), q[1] * (1 - 0.05 * v), -0.001 - 0.020 * v * (0.55 + 0.45 * a / B)); }, function (u, v) { return v < 0.4 ? kl('#f3f5f8') : kl('#23262e'); });
  var R = rand(k, 0.020, Math.max(0.030, c.oor.bov[1] - c.oy + 0.020)), h = op(B - 0.002, 0.004, -0.012), f0 = Math.atan2(h.x, h.clone().sub(R.c).dot(R.F));
  W.net(96, 4, function (u, v) { var f = f0 + u * (2 * PI - 2 * f0), t = Math.min(u, 1 - u), e = R.op(f, 0, 0.0125).addScaledVector(R.U, (v - 0.5) * 0.028), q = klem(t / 0.06, 0, 1), s = f < PI ? 1 : -1; return v3(s * h.x, h.y + (v - 0.5) * 0.028, h.z).lerp(e, q * q * (3 - 2 * q)); }, function (u, v) { return Math.abs(v - 0.5) < 0.2 ? kl('#f3f5f8') : kl(sc); });
  R.d = R.U.dot(R.c); return { R: R, weg: [-0.010, 0.010], voor: -9, achter: h.z - 0.03, d: [[V.klaar(), 'lak'], [G.klaar(), 'spiegel'], [W.klaar(), 'stof']] };
}
/* ---------- sieraden en polsen ---------- */
function sieraad(k, id, sc) {
  if (SIER[id]) return SIER[id](k, sc); var o = k.kop.oor, L = o.lel, V = new Vorm(), wit = kl('#ffffff');
  if (id === 'oorbellen' || id === 'oorstekers') {
    [-1, 1].forEach(function (s) {
      var c = v3(s * (L[0] + 0.0005), L[1] + 0.0035, L[2]);
      if (id === 'oorstekers') { V.bol(c.clone().add(v3(s * 0.0022, 0.0018, 0.001)), 0.0034, wit, 0.75, 1, 1, 10); return; }
      var r = 0.0105, l = [], m = c.clone().add(v3(s * 0.001, -r + 0.001, 0)); for (var i = 0; i < 28; i++) { var a = i / 28 * 2 * PI; l.push(v3(m.x + s * 0.0018 * Math.sin(a), m.y + Math.cos(a) * r, m.z + Math.sin(a) * r)); } V.buis(l, 0.00135, wit, true, 56);
    });
    return { d: [[V.klaar(), id === 'oorstekers' ? 'diamant' : 'goud']] };
  }
  /* ketting: ligt rond de hals, vooraan lager */
  var h = halslijn(k, 0.0022), P = h.P, C = h.C, sch = Math.round(h.len / 0.0052), i;
  for (i = 0; i < sch; i++) V.bol(C.getPointAt(i / sch), 0.0024, wit, 1, 1, 1, 6);
  var hg = P[0].clone().add(v3(0, -0.012, 0.0025)); V.bol(hg, 0.0088, wit, 1, 1, 0.42, 16); return { huid: [[V, 'goud']] };
}
function pols(k, id, sc) {
  if (POLS[id]) return POLS[id](k, sc); var uit = [], beide = ['Left', 'Right'];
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
/* ---------- versie 270: nieuwe extra's (vraag van Victor: "nog wat van extras ... en iets exclusiever zo iets van 50k, dan moet het er wel echt goed uitzien") ---------- */
Vorm.prototype.drie = function (a, b, c, k1, k2, k3) { var i = this.P.length / 3; this.punt(a, k1); this.punt(b, k2 || k1); this.punt(c, k3 || k1); this.I.push(i, i + 1, i + 2); return this; };
/* een geslepen steen: c = midden, nm = waar de platte bovenkant naar kijkt. o.druppel = peervorm met de punt naar o.op */
function steen(V, c, nm, r, kleur, o) {
  o = o || {}; var N = nm.clone().normalize(), op = o.op || (Math.abs(N.y) < 0.9 ? v3(0, 1, 0) : v3(0, 0, 1)), X = new T.Vector3().crossVectors(op, N).normalize(), Y = new T.Vector3().crossVectors(N, X), n = o.n || 8, h = o.h || 0.42, kk = kl(kleur), st = 2 * PI / n;
  function p(a, q, z) { var x = Math.cos(a) * q, y = Math.sin(a) * q; if (o.druppel && y > 0) { x *= 1 - 0.62 * y; y *= 1.55; } return c.clone().addScaledVector(X, x * r * (o.sx || 1)).addScaledVector(Y, y * r * (o.sy || 1)).addScaledVector(N, z * r); }
  for (var i = 0; i < n; i++) { var a = (i + (o.dr || 0)) * st, b = a + st, m = a + st / 2, A = p(a, 0.56, h), B = p(b, 0.56, h), M = p(m, 0.86, h * 0.56), G = p(a, 1, 0), L = p(b, 1, 0); V.drie(p(0, 0, h), A, B, kk); V.drie(A, M, B, kk); V.drie(A, G, M, kk); V.drie(B, M, L, kk); V.drie(G, L, M, kk); V.drie(G, p(0, 0, -0.7), L, kk); }
}
/* een zeskantig kristal met een punt */
function kristal(V, b, d, len, r, k0, k1, dr) {
  var N = d.clone().normalize(), X = new T.Vector3().crossVectors(Math.abs(N.x) < 0.8 ? v3(1, 0, 0) : v3(0, 0, 1), N).normalize(), Y = new T.Vector3().crossVectors(N, X), a0 = kl(k0), a1 = kl(k1), am = a0.clone().lerp(a1, 0.55);
  function p(i, q, z) { var a = (i % 6) / 6 * 2 * PI + (dr || 0), s = r * q * (i % 2 ? 0.82 : 1); return b.clone().addScaledVector(X, Math.cos(a) * s).addScaledVector(Y, Math.sin(a) * s).addScaledVector(N, z * len); }
  function h(i) { return 0.62 + 0.07 * ((i % 6) % 3); }
  for (var i = 0; i < 6; i++) { var A = p(i, 0.78, 0), B = p(i + 1, 0.78, 0), C = p(i, 1, h(i)), D = p(i + 1, 1, h(i + 1)); V.drie(A, B, D, a0, a0, am); V.drie(A, D, C, a0, am, am); V.drie(C, D, p(0, 0, 1), am, am, a1); }
}
/* fonkelingen: kleine sterretjes die om de beurt oplichten. l = [[punt, maat in m, fase, tempo], ...] */
function fonkels(l) { var g = new T.BufferGeometry(), P = [], F = []; l.forEach(function (q, i) { P.push(q[0].x, q[0].y, q[0].z); F.push(q[2] == null ? ruis(i, 3) * 6.283 : q[2], q[3] || 0.7 + ruis(i, 7) * 0.8, q[1]); }); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('aF', new T.BufferAttribute(new Float32Array(F), 3)); g.userData.gedeeld = true; return g; }
function bol3(r, a) { return v3(Math.cos(a) * r, 0, Math.sin(a) * r); }
/* een ring rond het hoofd met een eigen doorsnede: prof = [[hoe ver (1 = tegen het hoofd), hoogte in m], ...] */
function omdraai(V, R, m, prof, kleur, nu) { nu = nu || 72; var b = []; for (var i = 0; i <= nu; i++) b.push(R.op(i / nu * 2 * PI, 0, m).sub(R.c)); return V.net(nu, prof.length - 1, function (u, v) { var q = prof[Math.round(v * (prof.length - 1))], j = Math.round(u * nu); return R.c.clone().addScaledVector(b[j], q[0]).addScaledVector(R.U, q[1]); }, kleur); }
/* een beugel van oor tot oor: haar in die strook gaat weg of wordt plat gedrukt, maar enkel boven R.laag */
function beugel(k, z, y) {
  var c = k.kop, mid = v3(0, c.oy + 0.03, z), schil = omhulsel(c.schedel, mid), R = { c: mid, U: v3(0, 0, 1), F: v3(0, 1, 0), X: v3(1, 0, 0), d: z, laag: y };
  R.dir = function (f) { return v3(Math.sin(f), Math.cos(f), 0); }; R.op = function (f, e, m) { var d = R.dir(f); return mid.clone().addScaledVector(d, schil(d, m)); }; R.diep = schil(v3(0, 1, 0), 0); R.schil = schil; R.draai = v3(0, c.oor.uit[1], z); return R;
}
HOED.bandana = function (k, c) {
  var R = rand(k, 0.056, 0.006), V = new Vorm(), donker = lichter(c, -0.3), wit = kl('#ffffff');
  function m(f, e) { return 0.0052 + 0.004 * Math.sin(e) + 0.0011 * Math.sin(f * 9 + e * 4) * Math.max(0, -Math.cos(f)) * Math.cos(e); }
  /* het patroon: bloemetjes van stippen op vaste plaatsen op de schedel */
  var bl = []; for (var j = 0; j < 5; j++) { var e0 = 0.17 + j * 0.27, n = Math.max(1, Math.round(17 * Math.cos(e0))); for (var i = 0; i < n; i++) bl.push(R.dir((i + (j % 2) * 0.5) / n * 2 * PI, e0)); }
  function pat(f, e) { var d = R.dir(f, e), b = 9; bl.forEach(function (q) { var h = d.distanceTo(q); if (h < b) b = h; }); return e < 0.035 ? donker : b < 0.03 ? wit : b > 0.055 && b < 0.07 ? lichter(c, 0.62) : kl(c); }
  V.net(180, 46, function (u, v) { var f = u * 2 * PI, e = v * PI / 2; return R.op(f, e, m(f, e)); }, function (u, v) { return pat(u * 2 * PI, v * PI / 2); });
  V.net(120, 6, function (u, v) { var f = u * 2 * PI, a = v * PI; return R.op(f, 0.005, 0.004).addScaledVector(R.dir(f, 0), Math.sin(a) * 0.0046).addScaledVector(R.U, -Math.cos(a) * 0.0068); }, kl(c));
  var K0 = R.op(PI, 0.02, 0.010), A = R.F.clone().negate(); V.bol(K0, 0.0125, lichter(c, -0.06), 1.35, 0.95, 0.85);
  [[-1, 0.085, 0.4], [1, 0.108, -0.2]].forEach(function (q) { var s = q[0]; V.net(8, 18, function (u, v) { var br = 0.012 + 0.020 * Math.sin(Math.min(1, v * 1.25) * PI / 2) * (v > 0.82 ? 1 - (v - 0.82) * 4.4 : 1); return K0.clone().addScaledVector(R.X, s * (0.006 + 0.034 * v) + (u - 0.5) * br).addScaledVector(A, 0.004 + 0.016 * Math.sin(v * 2.7) + 0.0032 * Math.sin(u * 7 + v * 6 + q[2])).add(v3(0, -q[1] * v, 0)); }, function (u, v) { var x = Math.abs((v * 5) % 1 - 0.5), y = Math.abs(u - 0.5); return x * x * 1.6 + y * y < 0.022 ? wit : u < 0.07 || u > 0.93 ? donker : kl(c); }); });
  return { R: R, weg: [-0.004, 9], d: [[V.klaar(), 'stof']] };
};
HOED.kattenoren = function (k) {
  var R = beugel(k, k.kop.oor.uit[2] + 0.012, k.kop.oy + 0.01), V = new Vorm(), Bd = new Vorm(), l = [], z = '#24262c', i;
  for (i = -24; i <= 24; i++) l.push(R.op(i / 24 * 1.72, 0, 0.0082)); Bd.buis(l, 0.0036, kl(z), false, 96, v3(1, 1, 1.5));
  [-1, 1].forEach(function (s) {
    var a = R.op(s * 0.36, 0, 0.007), b = R.op(s * 0.88, 0, 0.007), m = a.clone().lerp(b, 0.5), op = v3(s * 0.42, 1, 0).normalize(), br = a.distanceTo(b) / 2, X = b.clone().sub(a).normalize(), H = 0.058;
    function p(u, v, d, q) { var x = u * 2 - 1, w = br * q * Math.pow(1 - v, 0.72) * (1 + 0.22 * Math.sin(v * PI)); return m.clone().addScaledVector(X, x * w).addScaledVector(op, -0.004 + v * H * q + (1 - q) * 0.006).add(v3(0, 0, d - (1 - x * x) * 0.011 * (1 - v * 0.6) + 0.004)); }
    V.net(14, 14, function (u, v) { return p(u, v, 0, 1); }, function (u) { return u < 0.09 || u > 0.91 ? kl('#3a3d46') : kl(z); }); V.net(14, 14, function (u, v) { return p(u, v, -0.004, 1); }, kl(z), true);
    V.net(12, 12, function (u, v) { return p(u, v, 0.0012, 0.7); }, function (u, v) { return kl('#ff9ec2').lerp(kl('#ffd6e6'), v); });
  });
  return { R: R, weg: [9, 9], druk: [-0.0045, 0.0045], kantel: k.g === 'v' ? { knotjes: 0.40, knot: 0.17, puf: 0.17 } : null, d: [[Bd.klaar(), 'stof'], [V.klaar(), 'stof', 'Head', k.g === 'm' ? { afro: 0.018, krullen: 0.014, dreads: 0.014 } : { afro: 0.046, krullen: 0.040, puf: 0.004, dreads: 0.018 }]] };
};
HOED.hogehoed = function (k, c) {
  var R = rand(k, 0.052, 0.022), V = new Vorm(), z = '#1b1d23', m = 0.0072, H = 0.150;
  omdraai(V, R, m, [[1.0, -0.004], [1.0, 0.004], [1.0, 0.033]], kl(c)); omdraai(V, R, m, [[0.985, 0.032], [0.965, 0.07], [0.975, 0.11], [1.03, H - 0.004], [1.036, H], [1.022, H + 0.0035], [0.6, H + 0.0045], [0.001, H + 0.005]], function (u, v) { return v > 0.5 ? kl('#24272e') : kl(z); });
  function br(u, v, d) { var f = u * 2 * PI, q = R.op(f, 0, m), s = Math.sin(f), w = v; return q.addScaledVector(R.dir(f, 0), 0.052 * w + d * 0.3).addScaledVector(R.U, -0.004 + 0.030 * s * s * Math.pow(w, 1.7) - 0.009 * w * Math.cos(f) * Math.cos(f) - d); }
  V.net(96, 8, function (u, v) { return br(u, v, 0); }, kl(z)); V.net(96, 8, function (u, v) { return br(u, v, 0.0026); }, kl('#14151a'), true); var l = []; for (var i = 0; i < 72; i++) l.push(br(i / 72, 1, 0.0013)); V.buis(l, 0.0026, kl('#30333c'), true, 144);
  return { R: R, weg: [-0.003, 9], staart: 0.016, d: [[V.klaar(), 'satijn']] };
};
HOED.cowboyhoed = function (k) {
  var R = rand(k, 0.050, 0.014), V = new Vorm(), G = new Vorm(), leer = '#8a5a34', m = 0.008, top = R.op(0, PI / 2, 0.006).sub(R.c).dot(R.U), H = top + 0.030, wit = kl('#ffffff');
  function kap(u, v) {
    var f = u * 2 * PI, b = R.op(f, 0, m).sub(R.c), t = Math.min(1, v / 0.62), s = 1 - 0.13 * t, h = H * t; if (v > 0.62) { var q = (v - 0.62) / 0.38, a = q * PI / 2; s = 0.87 * Math.cos(a) + 0.0001; h = H + 0.006 * Math.sin(a * 2); }
    var p = b.multiplyScalar(s), x = p.dot(R.X), z = p.dot(R.F), hoog = Math.max(0, h / H - 0.55) / 0.45;   /* de deuk in het midden en twee knepen vooraan */
    h -= 0.030 * hoog * hoog * Math.exp(-Math.pow(x / 0.022, 2)) * (0.75 + 0.25 * Math.cos(f)) + 0.012 * hoog * Math.max(0, -Math.cos(f)) * q0(v);
    var kn = 0.016 * hoog * Math.exp(-Math.pow((Math.abs(x) - 0.045) / 0.02, 2)) * Math.max(0, z / 0.09); return R.c.clone().add(p).addScaledVector(R.U, h).addScaledVector(R.X, -Math.sign(x) * kn).addScaledVector(R.F, -kn * 0.6);
  }
  function q0(v) { return v > 0.62 ? 1 : 0; }
  V.net(96, 26, function (u, v) { return kap(u, v); }, function (u, v) { return lichter(leer, -0.05 + 0.05 * Math.sin(u * 40) * Math.sin(v * 30) + (v > 0.62 ? 0.05 : 0)); });
  function br(u, v, d) { var f = u * 2 * PI, s = Math.sin(f), c = Math.cos(f), L = 0.080 - 0.010 * s * s; return R.op(f, 0, m).addScaledVector(R.dir(f, 0), L * v * (1 - 0.30 * s * s * v) + d * 0.3).addScaledVector(R.U, 0.062 * Math.pow(Math.abs(s), 2.4) * Math.pow(v, 1.7) - (0.018 * c * c) * v - d); }
  V.net(120, 10, function (u, v) { return br(u, v, 0); }, function (u, v) { return v > 0.86 && v < 0.94 ? lichter(leer, 0.28) : kl(leer); }); V.net(120, 10, function (u, v) { return br(u, v, 0.0028); }, lichter(leer, -0.25), true); V.net(120, 1, function (u, v) { return br(u, 1, 0.0028 * v); }, lichter(leer, -0.15));
  omdraai(V, R, m, [[1.012, 0.001], [1.022, 0.004], [1.010, 0.021], [0.99, 0.024]], kl('#2c1d13'), 96);
  for (var i = 0; i < 26; i++) { var f = (i + 0.5) / 26 * 2 * PI; if (Math.cos(f) > 0.93) continue; G.bol(R.op(f, 0, m).sub(R.c).multiplyScalar(1.02).add(R.c).addScaledVector(R.U, 0.0125), 0.0026, wit, 1, 1, 1, 8); }
  var g = R.op(0, 0, m).sub(R.c).multiplyScalar(1.03).add(R.c).addScaledVector(R.U, 0.0125), l = []; for (i = 0; i < 28; i++) { var s = super2(i / 28 * 2 * PI, 0.0125, 0.0098, 4, 0); l.push(g.clone().addScaledVector(R.X, s[0]).addScaledVector(R.U, s[1])); } G.buis(l, 0.0017, wit, true, 56); G.bol(g, 0.0058, wit, 1, 1, 0.5, 12);
  return { R: R, weg: [-0.002, 9], staart: 0.022, d: [[V.klaar(), 'stof'], [G.klaar(), 'goud']] };
};
HOED.vikinghelm = function (k) {
  var R = rand(k, 0.056, 0.004), V = new Vorm(), G = new Vorm(), Q = new Vorm(), w = kl('#ffffff'), m = function (e) { return 0.0095 + 0.010 * Math.sin(e); }, i;
  V.net(96, 20, function (u, v) { var e = v * PI / 2; return R.op(u * 2 * PI, e, m(e)); }, w); V.net(96, 2, function (u, v) { return R.op(u * 2 * PI, 0.05 * v, 0.0045); }, w, true);
  G.net(120, 6, function (u, v) { return R.op(u * 2 * PI, 0.17 * v - 0.012, m(0) + 0.0012 + 0.0022 * Math.sin(v * PI)); }, w);
  [0, PI / 2].forEach(function (a) { G.net(4, 60, function (u, v) { var h = v * PI, f = h < PI / 2 ? a : a + PI, e = h < PI / 2 ? h : PI - h, zij = R.dir(a + PI / 2, 0); return R.op(f, e, m(e) + 0.0026 - 0.002 * Math.pow(u * 2 - 1, 2)).addScaledVector(zij, (u - 0.5) * 0.020); }, w); });
  for (i = 0; i < 20; i++) { var f = (i + 0.5) / 20 * 2 * PI; G.bol(R.op(f, 0.073, m(0) + 0.0036), 0.0030, w, 1, 1, 1, 8); }
  [-1, 1].forEach(function (s) {
    var b = R.op(s * PI / 2, 0.42, 0.008), o = R.X.clone().multiplyScalar(s), U = R.U, F = R.F, p = [b, b.clone().addScaledVector(o, 0.034).addScaledVector(U, 0.004), b.clone().addScaledVector(o, 0.066).addScaledVector(U, 0.026).addScaledVector(F, 0.004), b.clone().addScaledVector(o, 0.076).addScaledVector(U, 0.066).addScaledVector(F, 0.012), b.clone().addScaledVector(o, 0.062).addScaledVector(U, 0.106).addScaledVector(F, 0.022)];
    var C = new T.CatmullRomCurve3(p, false, 'centripetal'), n = 40, X0 = v3(0, 0, 1); Q.net(18, n, function (u, v) { var c = C.getPoint(v), t = C.getTangent(v), Y = new T.Vector3().crossVectors(t, X0).normalize(), Z = new T.Vector3().crossVectors(Y, t), r = 0.0165 * Math.pow(1 - v, 0.72) + 0.0004 + 0.0007 * Math.cos(v * 60) * (1 - v); return c.addScaledVector(Y, Math.cos(u * 2 * PI) * r).addScaledVector(Z, Math.sin(u * 2 * PI) * r); }, function (u, v) { return v < 0.62 ? kl('#efe3c8').multiplyScalar(0.93 + 0.07 * Math.cos(v * 60)) : kl('#efe3c8').lerp(kl('#5b4530'), (v - 0.62) / 0.38); });
    var l = []; for (i = 0; i < 24; i++) { var c = C.getPoint(0.10), t = C.getTangent(0.10), Y = new T.Vector3().crossVectors(t, X0).normalize(), Z = new T.Vector3().crossVectors(Y, t); l.push(c.addScaledVector(Y, Math.cos(i / 24 * 2 * PI) * 0.0168).addScaledVector(Z, Math.sin(i / 24 * 2 * PI) * 0.0168)); } G.buis(l, 0.0034, w, true, 48);
  });
  return { R: R, weg: [-0.003, 9], d: [[V.klaar(), 'staal'], [G.klaar(), 'goud'], [Q.klaar(), 'ivoor']] };
};
HOED.koptelefoon = function (k, c) {
  var o = k.kop.oor, yo = (o.lel[1] + o.bov[1]) / 2, zo = (o.lel[2] + o.bov[2]) / 2, R = beugel(k, zo, o.lel[1] - 0.012), V = new Vorm(), W = new Vorm(), z = '#1d1f25', x0 = o.uit[0], i;
  /* de band: buitenkant glad, binnenkant een kussentje */
  V.net(120, 8, function (u, v) { var f = (u * 2 - 1) * 1.62, a = v * 2 * PI, d = R.dir(f); return R.op(f, 0, 0.0185).addScaledVector(d, Math.cos(a) * 0.0045).add(v3(0, 0, Math.sin(a) * 0.0135)); }, kl(z));
  V.net(80, 8, function (u, v) { var f = (u * 2 - 1) * 0.85, a = v * 2 * PI, d = R.dir(f); return R.op(f, 0, 0.0125).addScaledVector(d, Math.cos(a) * 0.0068).add(v3(0, 0, Math.sin(a) * 0.0118)); }, kl('#34373f'));
  [-1, 1].forEach(function (s) {
    var M = v3(s * (x0 + 0.004), yo, zo), prof = [[0.026, -0.016], [0.036, -0.0135], [0.0395, -0.006], [0.037, 0.001]], schaal = [[0.034, 0.001], [0.0385, 0.004], [0.0385, 0.013], [0.0345, 0.019], [0.027, 0.0215]], kap = [[0.027, 0.0215], [0.0262, 0.0228], [0.018, 0.0236], [0.0001, 0.024]];
    function rnd(V, pr, kleur) { V.net(48, pr.length - 1, function (u, v) { var q = pr[Math.round(v * (pr.length - 1))], a = u * 2 * PI; return v3(M.x + s * q[1], M.y + Math.sin(a) * q[0] * 1.12, M.z + Math.cos(a) * q[0]); }, kleur); }
    rnd(V, prof, kl('#3a3d46')); rnd(V, schaal, kl(z)); rnd(W, [[0.0272, 0.0212], [0.0284, 0.0222], [0.0272, 0.0236], [0.0245, 0.0238]], kl(c)); rnd(V, kap, kl('#2a2d35'));
    var t = R.op(s * 1.58, 0, 0.0185); [-1, 1].forEach(function (q) { W.buis([t.clone().add(v3(0, 0.012, q * 0.006)), v3(M.x + s * 0.0135, yo + 0.038, zo + q * 0.014), v3(M.x + s * 0.012, yo + 0.012, zo + q * 0.041)], 0.0024, kl('#c9ced6'), false, 24); });
  });
  return { R: R, weg: [9, 9], druk: [-0.0135, 0.0135], kantel: k.g === 'v' ? { knotjes: 0.40, knot: 0.20, puf: 0.20 } : null, d: [[V.klaar(), 'lak'], [W.klaar(), 'lak']] };   /* niets weghalen, enkel plat drukken: anders zie je een streep huid onder de band */
};
HOED.tiara = function (k) {
  var R = rand(k, 0.082, 0.034), V = new Vorm(), G = new Vorm(), w = kl('#ffffff'), F = [], l = [], i, mg = 0.0135;
  function p(f, h, d) { return R.op(f, 0, mg + (d || 0)).addScaledVector(R.U, h).addScaledVector(R.dir(f, 0), h * 0.10); }
  for (i = -40; i <= 40; i++) l.push(p(i / 40 * 1.75, 0)); V.buis(l, 0.0019, w, false, 160); l = []; for (i = -34; i <= 34; i++) l.push(p(i / 34 * 1.45, 0.0075)); V.buis(l, 0.0012, w, false, 140);
  for (i = -14; i <= 14; i++) steen(G, p(i * 0.098, 0.0038, 0.0014), R.dir(i * 0.098, 0), 0.0026, '#ffffff');
  var n = 5, st = 0.262; for (i = -n; i <= n; i++) {
    var f = i * st, hh = 0.017 + 0.031 * Math.exp(-Math.pow(i / 2.3, 2)), br = st * 0.5, pts = []; for (var j = 0; j <= 18; j++) { var t = j / 18; pts.push(p(f + br * Math.sin((t - 0.5) * 2 * 2.05) / Math.sin(2.05) * (0.72 + 0.5 * Math.sin(t * PI)) * 0.86, 0.0075 + hh * Math.pow(Math.sin(t * PI), 0.85))); } V.buis(pts, 0.00125, w, false, 60);
    V.buis([p(f, 0.0075), p(f, 0.0075 + hh * 0.5)], 0.0009, w, false, 6);
    var q = p(f, 0.0075 + hh * 0.60, 0.0006); steen(G, q, R.dir(f, 0.08), 0.0034 + hh * 0.062, i % 2 ? '#ffffff' : '#bfe0ff', { druppel: 1, op: R.U }); steen(G, p(f, 0.0105 + hh, 0.0002), R.dir(f, 0.1), 0.0027 + hh * 0.022, '#ffffff'); F.push([p(f, 0.0105 + hh, 0.004), 0.030], [q.addScaledVector(R.dir(f, 0), 0.004), 0.034]);
  }
  return { R: R, weg: [9, 9], druk: [-0.003, 0.010], voor: p(1.62, 0).z, d: [[V.klaar(), 'platina'], [G.klaar(), 'briljant'], [fonkels(F), 'fonkel']] };
};
/* exclusief: een kroon van ijskristallen */
HOED.ijskroon = function (k) {
  var R = rand(k, 0.080, 0.060), V = new Vorm(), G = new Vorm(), Y = new Vorm(), w = kl('#ffffff'), F = [], i, n = 17;
  function p(f, h, d) { return R.op(f, 0, 0.0085 + (d || 0)).addScaledVector(R.U, h).addScaledVector(R.dir(f, 0), h * 0.12); }
  V.net(144, 8, function (u, v) { var a = v * 2 * PI; return p(u * 2 * PI, 0.0075 - 0.0085 * Math.cos(a), 0.0026 * Math.sin(a)); }, w); [-0.001, 0.016].forEach(function (h) { var l = []; for (var i = 0; i < 60; i++) l.push(p(i / 60 * 2 * PI, h, 0.0016)); V.buis(l, 0.0018, w, true, 180); });
  for (i = 0; i < 26; i++) { var fs = i / 26 * 2 * PI, q = p(fs, 0.0076, 0.0032); steen(G, q, R.dir(fs, 0), i % 2 ? 0.0030 : 0.0054, i % 2 ? '#ffffff' : '#3f9dff', i % 2 ? null : { sy: 1.15 }); if (!(i % 2)) F.push([q.clone().addScaledVector(R.dir(fs, 0), 0.004), 0.030]); }
  for (i = 0; i < n; i++) {
    var f = i / n * 2 * PI, voor = Math.exp(-Math.pow(Math.atan2(Math.sin(f), Math.cos(f)) / 0.95, 2)), L = (0.040 + 0.044 * voor) * (i % 2 ? 0.74 : 1), sch = (ruis(i, 5) - 0.5) * 0.22, tg = R.op(f + 0.05, 0, 0).sub(R.op(f - 0.05, 0, 0)).normalize(), d = R.U.clone().addScaledVector(R.dir(f, 0), 0.20 + 0.10 * ruis(i, 9)).addScaledVector(tg, sch), b = p(f, 0.012, 0.0004);
    kristal(Y, b, d, L, 0.0078 + 0.0022 * voor, '#2f8df0', '#f4fcff', ruis(i, 2) * 3); F.push([b.clone().addScaledVector(d.clone().normalize(), L * 0.97), 0.050]);
    [-1, 1].forEach(function (s) { var g = f + s * PI / n * 0.62, d2 = R.U.clone().addScaledVector(R.dir(g, 0), 0.42 + 0.2 * ruis(i, 11 + s)).addScaledVector(tg, s * 0.34); kristal(Y, p(g, 0.012, 0.0012), d2, L * (0.36 + 0.16 * ruis(i, 13 + s)), 0.0046, '#4aa6ff', '#e6f7ff', i); });
  }
  return { R: R, weg: [9, 9], druk: [-0.004, 0.021], val: 0.034, d: [[V.klaar(), 'platina'], [G.klaar(), 'briljant'], [Y.klaar(), 'ijs'], [fonkels(F), 'fonkel']] };
};
/* exclusief: een zwevende ring van licht boven het hoofd */
HOED.aureool = function (k) {
  var c = k.kop, zv = -9, za = 9; c.schedel.forEach(function (p) { zv = Math.max(zv, p[2]); za = Math.min(za, p[2]); }); var M = v3(0, c.top + 0.066, (zv + za) / 2 - 0.004), sch = -0.20, F = v3(0, -Math.sin(sch), Math.cos(sch)), U = v3(0, Math.cos(sch), Math.sin(sch)), X = v3(1, 0, 0), r0 = 0.094, V = new Vorm(), L = new Vorm(), W = new Vorm(), G = new Vorm(), w = kl('#ffffff'), l = [], i;
  function p(a, r, h) { return M.clone().addScaledVector(F, Math.cos(a) * r).addScaledVector(X, Math.sin(a) * r).addScaledVector(U, h); }
  function ring(V, prof, kleur, n) { V.net(n || 144, prof.length - 1, function (u, v) { var q = prof[Math.round(v * (prof.length - 1))]; return p(u * 2 * PI, r0 + q[0], q[1]); }, kleur); }
  /* twee gouden randen met licht ertussen, en stenen aan de buitenkant */
  ring(V, [[-0.0075, 0.0052], [0.0040, 0.0060], [0.0062, 0.0042], [0.0052, 0.0022], [-0.0062, 0.0022], [-0.0075, 0.0052]], w); ring(V, [[-0.0075, -0.0052], [0.0040, -0.0060], [0.0062, -0.0042], [0.0052, -0.0022], [-0.0062, -0.0022], [-0.0075, -0.0052]], w);
  ring(L, [[-0.0055, -0.0024], [-0.0066, 0], [-0.0055, 0.0024], [0.0040, 0.0024], [0.0056, 0], [0.0040, -0.0024], [-0.0055, -0.0024]], kl('#fff3c4'));
  W.net(96, 14, function (u, v) { var a = u * 2 * PI, e = v * 2 * PI; return p(a, r0 + Math.cos(e) * 0.031, Math.sin(e) * 0.027); }, kl('#ffd25e'));
  for (i = 0; i < 24; i++) { var a = i / 24 * 2 * PI, n = p(a, 1, 0).sub(M); steen(G, p(a, r0 + 0.0060, 0), n, i % 3 ? 0.0021 : 0.0038, i % 3 ? '#fff6dc' : '#ffffff', { n: 8 }); l.push([p(a, r0 + 0.009, 0.001), i % 3 ? 0.030 : 0.052, -a * 2, 1.5]); }
  /* hoger boven een grote bos haar */
  var op = k.g === 'm' ? { afro: 0.022, krullen: 0.040, dreads: 0.022, knot: 0.030, kuif: 0.040, hanenkam: 0.085 } : { afro: 0.055, krullen: 0.050, dreads: 0.028, knot: 0.062, knotjes: 0.034, puf: 0.115, boxbraids: 0.012 }; return { d: [[W.klaar(), 'gloed'], [L.klaar(), 'licht'], [V.klaar(), 'goud'], [G.klaar(), 'briljant'], [fonkels(l), 'fonkel']].map(function (q) { return [q[0], q[1], 'Head', op]; }) };
};
/* ---------- nieuwe sieraden en polsen ---------- */
/* de lijn rond de hals waar een ketting op ligt; m = afstand tot de huid */
function halslijn(k, m) {
  var N = k.bot.Neck, H = k.huid, vr = k.g === 'v', c0 = v3(0, N.y - 0.012, N.z + 0.012), X = v3(1, 0, 0), n = 64, pt = [], i, j;
  function huidR(d, U, mx) { var b = 0; for (var j = 0; j < H.n; j++) { var x = H.P[j * 3] - c0.x, y = H.P[j * 3 + 1] - c0.y, z = H.P[j * 3 + 2] - c0.z; if (Math.abs(x * U.x + y * U.y + z * U.z) > 0.009) continue; var r = x * d.x + y * d.y + z * d.z, q = Math.hypot(x - d.x * r, y - d.y * r, z - d.z * r); if (r > b && r < mx && q < 0.016) b = r; } return b; }
  if (vr) for (i = 0; i < 24 && Math.max(huidR(X, v3(0, 1, 0), 0.16), huidR(v3(-1, 0, 0), v3(0, 1, 0), 0.16)) > 0.071; i++) c0.y += 0.004;   /* zo laag als kan, maar niet over de schouders */
  for (i = 0; i < n; i++) { var a = i / n * 2 * PI, t = vr ? 0.25 + 0.4 * (1 + Math.cos(a)) / 2 : 0.42, U = v3(0, Math.cos(t), Math.sin(t)), F = v3(0, -Math.sin(t), Math.cos(t)), d = F.multiplyScalar(Math.cos(a)).addScaledVector(X, Math.sin(a)); pt.push([d, huidR(d, U, vr ? 0.125 : 0.16)]); }
  for (j = 0; j < 3; j++) pt = pt.map(function (q, i) { return [q[0], Math.max(q[1], (pt[(i + 1) % n][1] + pt[(i + n - 1) % n][1]) / 2)]; });
  var P = pt.map(function (q) { return c0.clone().addScaledVector(q[0], q[1] + m); }), C = new T.CatmullRomCurve3(P, true); return { C: C, P: P, len: C.getLength(), uit: function (t) { var p = C.getPointAt(t), d = p.clone().sub(c0), g = C.getTangentAt(t); return d.addScaledVector(g, -d.dot(g)).normalize(); } };
}
/* een ring rond de pols, op maat van de huid: t = plaats tussen elleboog (0) en hand (1) */
function polsring(k, zij, t, m, n) {
  var A = k.bot[zij + 'ForeArm'], B = k.bot[zij + 'Hand'], c = A.clone().lerp(B, t), as = B.clone().sub(A).normalize(), H = k.huid, S = v3(0, 0, 1).addScaledVector(as, -as.z).normalize(), N = new T.Vector3().crossVectors(as, S), P = [], n0 = 32, r = [], i, j; n = n || n0;
  for (i = 0; i < n0; i++) r.push(0.018); for (j = 0; j < H.n; j++) { var q = v3(H.P[j * 3], H.P[j * 3 + 1], H.P[j * 3 + 2]).sub(c), l = q.dot(as); if (Math.abs(l) > 0.012) continue; q.addScaledVector(as, -l); var d = q.length(); if (d > 0.06) continue; var h = Math.round((Math.atan2(q.dot(N), q.dot(S)) / (2 * PI) + 1) * n0) % n0; r[h] = Math.max(r[h], d); }
  for (j = 0; j < 3; j++) r = r.map(function (x, i) { return Math.max(x * 0.995, (r[(i + 1) % n0] + r[(i + n0 - 1) % n0]) / 2); });
  function op(a, e) { var x = ((a / (2 * PI)) % 1 + 1) % 1 * n0, i = Math.floor(x), u = x - i, R = r[i % n0] * (1 - u) + r[(i + 1) % n0] * u + m + (e || 0); return c.clone().addScaledVector(S, Math.cos(a) * R).addScaledVector(N, Math.sin(a) * R); }
  for (i = 0; i < n; i++) P.push(op(i / n * 2 * PI)); return { P: P, op: op, c: c, as: as, S: S, N: N };
}
var SIER = {
  oorhangers: function (k) {
    var L = k.kop.oor.lel, V = new Vorm(), G = new Vorm(), w = kl('#ffffff'), F = []; [-1, 1].forEach(function (s) {
      var c = v3(s * (L[0] + 0.0028), L[1] + 0.0042, L[2] + 0.0005), n = v3(s, 0, 0.55); V.bol(c, 0.0030, w, 0.8, 1, 1, 10); steen(G, c.clone().addScaledVector(n, 0.0018), n, 0.0026, '#ffffff'); V.buis([c.clone().add(v3(0, -0.002, 0)), c.clone().add(v3(s * 0.0006, -0.010, 0))], 0.0007, w, false, 8);
      var d = c.clone().add(v3(s * 0.0008, -0.0215, 0)), l = [], N = n.clone().normalize(), X = new T.Vector3().crossVectors(v3(0, 1, 0), N).normalize(); for (var i = 0; i < 24; i++) { var a = i / 24 * 2 * PI, x = Math.cos(a), y = Math.sin(a); if (y > 0) { x *= 1 - 0.62 * y; y *= 1.55; } l.push(d.clone().addScaledVector(X, x * 0.0068).add(v3(0, y * 0.0068, 0))); } V.buis(l, 0.0009, w, true, 60);
      steen(G, d, N, 0.0060, '#1fb980', { druppel: 1, op: v3(0, 1, 0), n: 10 }); steen(G, d, N.clone().negate(), 0.0060, '#1fb980', { druppel: 1, op: v3(0, 1, 0), n: 10 }); F.push([d.clone().addScaledVector(N, 0.005), 0.026]);
    }); return { d: [[V.klaar(), 'goud'], [G.klaar(), 'briljant'], [fonkels(F), 'fonkel']] };
  },
  parelketting: function (k) { var h = halslijn(k, 0.0040), V = new Vorm(), n = Math.round(h.len / 0.0088), i; for (i = 0; i < n; i++) V.bol(h.C.getPointAt(i / n), 0.0043, kl('#ffffff'), 1, 1, 1, 10); return { huid: [[V, 'parel']] }; },
  schakelketting: function (k) {
    var h = halslijn(k, 0.0046), V = new Vorm(), n = Math.round(h.len / 0.0098), w = kl('#ffffff'), i, j; for (i = 0; i < n; i++) { var t = i / n, c = h.C.getPointAt(t), g = h.C.getTangentAt(t), u = h.uit(t), z = new T.Vector3().crossVectors(g, u), a = 0.62, y = z.clone().multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a)), l = [];
      for (j = 0; j < 14; j++) { var q = super2(j / 14 * 2 * PI, 0.0082, 0.0060, 2.6, 0); l.push(c.clone().addScaledVector(g, q[0]).addScaledVector(y, q[1])); } V.buis(l, 0.0021, w, true, 14); }
    return { huid: [[V, 'goud']] };
  },
  racketketting: function (k) {
    var h = halslijn(k, 0.0018), V = new Vorm(), B = new Vorm(), w = kl('#ffffff'), n = Math.round(h.len / 0.0040), i; for (i = 0; i < n; i++) V.bol(h.C.getPointAt(i / n), 0.0015, w, 1, 1, 1, 6);
    var c = h.P[0].clone().add(v3(0, -0.021, 0.0050)), l = [], X = v3(1, 0, 0), Y = v3(0, 0.96, -0.28); V.buis([h.P[0].clone(), h.P[0].clone().add(v3(0, -0.006, 0.003))], 0.0011, w, false, 6);
    for (i = 0; i < 30; i++) { var a = i / 30 * 2 * PI; l.push(c.clone().addScaledVector(X, Math.cos(a) * 0.0082).addScaledVector(Y, Math.sin(a) * 0.0100)); } V.buis(l, 0.0013, w, true, 60);
    for (i = -2; i <= 2; i++) { var x = i * 0.0029, y = 0.0100 * Math.sqrt(1 - Math.pow(x / 0.0082, 2)); V.buis([c.clone().addScaledVector(X, x).addScaledVector(Y, -y), c.clone().addScaledVector(X, x).addScaledVector(Y, y)], 0.00045, w, false, 4); y = i * 0.0034; x = 0.0082 * Math.sqrt(1 - Math.pow(y / 0.0100, 2)); V.buis([c.clone().addScaledVector(X, -x).addScaledVector(Y, y), c.clone().addScaledVector(X, x).addScaledVector(Y, y)], 0.00045, w, false, 4); }
    V.buis([c.clone().addScaledVector(Y, -0.0100), c.clone().addScaledVector(Y, -0.0145), c.clone().addScaledVector(Y, -0.0230)], 0.0017, w, false, 12); B.bol(c.clone().add(v3(0.0108, -0.0135, 0.0016)), 0.0040, kl('#d8f03c'), 1, 1, 1, 14);
    return { huid: [[V, 'goud'], [B, 'lak']] };
  },
  /* exclusief: een rij diamanten rond de hals met een grote blauwe steen */
  diamantketting: function (k) {
    var h = halslijn(k, 0.0036), V = new Vorm(), G = new Vorm(), w = kl('#ffffff'), F = [], t = 0, i, j, R = [];
    /* vooraan groot, achteraan klein */
    while (t < 0.5) { var r = 0.0026 + 0.0026 * Math.pow(Math.cos(t * PI), 2); R.push([t, r]); if (t) R.push([1 - t, r]); t += (r + 0.0026 + 0.0026 * Math.pow(Math.cos((t + 0.012) * PI), 2)) * 1.08 / h.len; }
    R.forEach(function (q, i) { var c = h.C.getPointAt(q[0] % 1), u = h.uit(q[0] % 1), g = h.C.getTangentAt(q[0] % 1), z = new T.Vector3().crossVectors(g, u), l = []; for (j = 0; j < 12; j++) { var a = j / 12 * 2 * PI; l.push(c.clone().addScaledVector(g, Math.cos(a) * q[1] * 1.02).addScaledVector(z, Math.sin(a) * q[1] * 1.02)); } V.buis(l, 0.0007, w, true, 12); steen(G, c.addScaledVector(u, 0.0006), u, q[1] * 0.97, '#ffffff'); if (i % 3 === 0) F.push([c.clone().addScaledVector(u, 0.004), 0.030]); });
    var n = v3(0, 0.10, 1).normalize(), Y = v3(0, 0.98, -0.18), P = h.P[0].clone().add(v3(0, -0.0255, 0.0058)), l = []; steen(G, h.P[0].clone().add(v3(0, -0.0080, 0.0030)), n, 0.0034, '#ffffff');
    function rnd(s, r, n0, f) { for (var j = 0; j < n0; j++) { var a = j / n0 * 2 * PI, x = Math.cos(a), y = Math.sin(a); if (y > 0) { x *= 1 - 0.62 * y; y *= 1.55; } f(P.clone().addScaledVector(v3(1, 0, 0), x * r).addScaledVector(Y, y * r), j); } }
    rnd(0, 0.0086, 36, function (p) { l.push(p); }); V.buis(l, 0.0009, w, true, 72); rnd(0, 0.0104, 20, function (p, j) { steen(G, p, n, 0.0016, '#ffffff'); if (j % 4 === 0) F.push([p.clone().add(v3(0, 0, 0.003)), 0.024]); }); l = []; rnd(0, 0.0121, 36, function (p) { l.push(p); }); V.buis(l, 0.0007, w, true, 72);
    steen(G, P, n, 0.0082, '#1c6bff', { druppel: 1, op: Y, n: 12 }); F.push([P.clone().add(v3(-0.002, 0.003, 0.006)), 0.060, 0, 0.9], [P.clone().add(v3(0.003, -0.003, 0.006)), 0.036, 2.4, 1.1]);
    return { huid: [[V, 'platina'], [G, 'briljant']], los: [[fonkels(F), 'fonkel', 'Neck']] };
  }
};
var POLS = {
  vriendenbandjes: function (k) {
    var KL = [['#ff5a7a', '#ffd23f', '#3ec7b4', '#5b8cff'], ['#7a4be0', '#ff9a3c', '#ffffff'], ['#22b36b', '#ffffff', '#1f5fd6']], V = new Vorm(); [0.80, 0.855, 0.91].forEach(function (t, b) { var q = polsring(k, 'Left', t, 0.0026), C = new T.CatmullRomCurve3(q.P, true), n = Math.round(C.getLength() / 0.0056), K = KL[b]; for (var i = 0; i < n; i++) V.bol(C.getPointAt(i / n), 0.0029, kl(K[(b === 1 ? Math.floor(i / 2) : i) % K.length]), 1, 1, 1, 8); }); return { bot: [[V.klaar(), 'lak', 'LeftForeArm']] };
  },
  armband: function (k) { var V = new Vorm(), G = new Vorm(), w = kl('#ffffff'); [[0.79, 0.0019], [0.845, 0.0024], [0.90, 0.0019]].forEach(function (x, b) { var q = polsring(k, 'Left', x[0], 0.0034), r = x[1]; V.net(96, 10, function (u, v) { var a = u * 2 * PI, e = v * 2 * PI, s = b === 1 ? 0.0005 * Math.cos(u * 96 * 1.5 + e * 2) : 0; return q.op(a, Math.cos(e) * (r + s)).addScaledVector(q.as, Math.sin(e) * (r + s) * 1.7); }, w); }); return { bot: [[V.klaar(), 'goud', 'LeftForeArm']] }; },
  /* exclusief: gouden horloge met diamanten rond de wijzerplaat */
  goudhorloge: function (k) {
    var q = polsring(k, 'Left', 0.885, 0.0026), V = new Vorm(), G = new Vorm(), W = new Vorm(), w = kl('#ffffff'), F = [], I = k.bot.LeftHandIndex1, P = k.bot.LeftHandPinky1, as = q.as, n = new T.Vector3().crossVectors(I.clone().sub(P), as).normalize(), i; if (n.x < 0) n.negate(); n.addScaledVector(as, -n.dot(as)).normalize();
    var a0 = Math.atan2(n.dot(q.N), n.dot(q.S)), S = new T.Vector3().crossVectors(as, n), c = q.op(a0, -0.0008), r0 = 0.0178, nl = 30;
    /* de band: drie rijen schakels naast elkaar */
    for (i = 0; i < nl; i++) { var a = a0 + 0.42 + (i + 0.5) / nl * (2 * PI - 0.84), da = (2 * PI - 0.84) / nl * 0.43; [[-0.0072, 0.0030], [0, 0.0034], [0.0072, 0.0030]].forEach(function (z, j) { var pr = [[-1, 0], [-0.9, 0.0016], [-0.4, 0.0024], [0.4, 0.0024], [0.9, 0.0016], [1, 0]]; V.net(5, 5, function (u, v) { var x = pr[Math.round(u * 5)], y = pr[Math.round(v * 5)]; return q.op(a + x[0] * da, Math.min(x[1], y[1]) * (j === 1 ? 1.25 : 1)).addScaledVector(as, z[0] + y[0] * z[1]); }, w); }); }
    function rnd(V, prof, kleur, m) { V.net(m || 64, prof.length - 1, function (u, v) { var p = prof[Math.round(v * (prof.length - 1))], a = u * 2 * PI; return c.clone().addScaledVector(S, Math.cos(a) * p[0]).addScaledVector(as, Math.sin(a) * p[0]).addScaledVector(n, p[1]); }, kleur); }
    rnd(V, [[r0 * 0.92, -0.002], [r0 * 1.05, 0.0012], [r0 * 1.07, 0.0052], [r0 * 1.03, 0.0074], [r0 * 0.80, 0.0086], [r0 * 0.76, 0.0080]], w); rnd(W, [[r0 * 0.77, 0.0080], [r0 * 0.4, 0.0081], [0.0001, 0.0081]], function (u, v) { return kl('#0c5a3c').lerp(kl('#1f9a68'), 1 - v * 0.9); });
    for (i = 0; i < 24; i++) { var h = i / 24 * 2 * PI, p = c.clone().addScaledVector(S, Math.cos(h) * r0 * 0.915).addScaledVector(as, Math.sin(h) * r0 * 0.915).addScaledVector(n, 0.0080); steen(G, p, n, 0.00205, '#ffffff'); if (i % 3 === 0) F.push([p.clone().addScaledVector(n, 0.003), 0.026]); }
    for (i = 0; i < 12; i++) { h = i / 12 * 2 * PI; var d = S.clone().multiplyScalar(Math.cos(h)).addScaledVector(as, Math.sin(h)); V.buis([c.clone().addScaledVector(d, r0 * 0.56).addScaledVector(n, 0.0084), c.clone().addScaledVector(d, r0 * 0.68).addScaledVector(n, 0.0084)], i % 3 ? 0.00035 : 0.0006, w, false, 3); }
    [[2.2, 0.36, 0.0006], [0.55, 0.56, 0.00045]].forEach(function (x) { var d = S.clone().multiplyScalar(Math.cos(x[0])).addScaledVector(as, Math.sin(x[0])); V.buis([c.clone().addScaledVector(n, 0.0088), c.clone().addScaledVector(d, r0 * x[1]).addScaledVector(n, 0.0088)], x[2], w, false, 4); }); V.bol(c.clone().addScaledVector(n, 0.0088), 0.0011, w, 1, 1, 1, 8);
    V.bol(c.clone().addScaledVector(as, r0 * 1.14).addScaledVector(n, 0.0036), 0.0024, w, 1, 1, 1, 10); F.push([c.clone().addScaledVector(S, r0 * 0.7).addScaledVector(as, r0 * 0.6).addScaledVector(n, 0.012), 0.055, 1, 0.8]);
    return { bot: [[V.klaar(), 'goud', 'LeftForeArm'], [W.klaar(), 'scherm', 'LeftForeArm'], [G.klaar(), 'briljant', 'LeftForeArm'], [fonkels(F), 'fonkel', 'LeftForeArm']] };
  }
};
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
  /* versie 270 */
  else if (naam === 'lak') m = S({ vertexColors: true, roughness: 0.34, metalness: 0.08, envMap: g, envMapIntensity: 0.55, side: T.DoubleSide });
  else if (naam === 'satijn') m = S({ vertexColors: true, roughness: 0.46, metalness: 0.05, envMap: g, envMapIntensity: 0.5, side: T.DoubleSide });
  else if (naam === 'ivoor') m = S({ vertexColors: true, roughness: 0.42, metalness: 0, envMap: g, envMapIntensity: 0.4 , side: T.DoubleSide });
  else if (naam === 'parel') m = S({ color: '#f7efe6', roughness: 0.22, metalness: 0.12, envMap: g, envMapIntensity: 0.75 });
  else if (naam === 'platina') m = S({ color: '#dfe6ee', roughness: 0.2, metalness: 0.92, envMap: g, envMapIntensity: 1.25, side: T.DoubleSide });
  else if (naam === 'briljant') m = S({ vertexColors: true, flatShading: true, roughness: 0.04, metalness: 0.92, envMap: K.vonken(), envMapIntensity: 1.9, side: T.DoubleSide });
  else if (naam === 'ijs') m = S({ vertexColors: true, flatShading: true, roughness: 0.06, metalness: 0.32, envMap: K.vonken(), envMapIntensity: 1.15, emissive: '#1b5fae', emissiveIntensity: 0.32, transparent: true, opacity: 0.9, side: T.DoubleSide });
  else if (naam === 'goudzacht') m = S({ vertexColors: true, roughness: 0.28, metalness: 0.42, envMap: g, envMapIntensity: 0.9, side: T.DoubleSide });
  else if (naam === 'goudvlak') m = S({ color: '#ffc737', flatShading: true, roughness: 0.22, metalness: 0.85, envMap: g, envMapIntensity: 1.3, side: T.DoubleSide });
  else if (naam === 'vizier') m = S({ color: '#ffb02e', roughness: 0.05, metalness: 0.95, envMap: g, envMapIntensity: 1.35, transparent: true, opacity: 0.58, depthWrite: false });
  else if (naam === 'licht') m = new T.MeshBasicMaterial({ vertexColors: true });
  /* versie 272: zachte pluche met korte haartjes; de korrel zit vast aan het pak en verdwijnt van ver */
  else if (naam === 'pluche') { m = S({ vertexColors: true, roughness: 1, side: T.DoubleSide }); m.onBeforeCompile = function (s) {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRust;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRust = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', ['#include <common>', 'varying vec3 vRust;', 'float plH(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
      'float plR(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(plH(i), plH(i + vec3(1, 0, 0)), f.x), mix(plH(i + vec3(0, 1, 0)), plH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(plH(i + vec3(0, 0, 1)), plH(i + vec3(1, 0, 1)), f.x), mix(plH(i + vec3(0, 1, 1)), plH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }'].join('\n'))
      .replace('#include <normal_fragment_maps>', ['#include <normal_fragment_maps>', '{ vec3 pw = fwidth(vRust); float pf = max(pw.x, max(pw.y, pw.z)), pv = 1. - smoothstep(.0012, .0045, pf); if (pv > .01) {',
        ' float ph = plR(vRust * vec3(150., 240., 150.)) + .45 * plR(vRust * 420.); vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1) * faceDirection;',
        ' vec3 gr = sign(dt) * (dFdx(ph) * r1 + dFdy(ph) * r2) * .00048 * pv; normal = normalize(abs(dt) * normal - gr); diffuseColor.rgb *= 1. + (.07 * ph - .05) * pv; } }',
        'diffuseColor.rgb += .10 * pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.) * diffuseColor.rgb;'].join('\n'));
  }; m.customProgramCacheKey = function () { return 'kl-pluche'; }; }
  else if (naam === 'vleugel') m = S({ vertexColors: true, roughness: 0.16, metalness: 0, envMap: g, envMapIntensity: 0.6, transparent: true, opacity: 0.66, depthWrite: false, side: T.DoubleSide });
  else if (naam === 'gloed') m = new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute vec3 color; varying vec3 vC, vN, vK; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vC = color; vN = normalMatrix * normal; vK = -p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 vC, vN, vK; void main(){ float d = abs(dot(normalize(vN), normalize(vK))); gl_FragColor = vec4(vC, pow(d, 2.2) * .5); }' });
  else if (naam === 'fonkel') m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uS: { value: 400 } },
    vertexShader: 'attribute vec3 aF; uniform float uT, uS; varying float vA; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); vA = pow(max(0., sin(uT * aF.y + aF.x)), 9.); gl_Position = vA < .02 ? vec4(2., 2., 2., 1.) : projectionMatrix * m; gl_Position.z -= .0006; gl_PointSize = max(2., aF.z * uS * (.45 + .55 * vA) / max(.05, -m.z)); }',
    fragmentShader: 'varying float vA; void main(){ vec2 p = abs(gl_PointCoord * 2. - 1.); float a = exp(-p.x * 22.) * pow(max(0., 1. - p.y), 1.6) + exp(-p.y * 22.) * pow(max(0., 1. - p.x), 1.6) + .9 * exp(-dot(p, p) * 34.); if (a < .02) discard; gl_FragColor = vec4(1., 1., 1., min(1., a) * vA); }' });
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
  var s = slot + id + (slot === 'sokken' || slot === 'kostuum' ? '' : sc); if (k.geo[s]) return k.geo[s]; var r = slot === 'extra' ? hoed(k, id, sc) : slot === 'bril' ? bril(k, id, sc) : slot === 'sieraad' ? sieraad(k, id, sc) : slot === 'pols' ? pols(k, id, sc) : slot === 'kostuum' ? KOSTUUM[id] && KOSTUUM[id](k) : sokken(k, id);
  if (r && r.huid) r.vel = r.huid.map(function (q) { return [huidVorm(k, q[0], k.huid), q[1]]; });
  if (r && r.vel) r.vel = r.vel.map(function (q) { return q[2] ? [q[0].klaar(), q[1], q[2]] : q; });
  return (k.geo[s] = r);
}
K.haal = haal;
/* versie 275: bij deze kapsels ligt het haar achter het oor als je oorbellen draagt (vroeger hingen ze buiten op het haar) */
var ACHTER = { bob: 1, lang: 1, vlecht: 1, boxbraids: 1, dreads: 1, krullen: 1 };
function achterOor(k, av) { var h = av.hair || 'eigen'; return !!ACHTER[h === 'eigen' && k.g === 'v' && k.donker ? 'vlecht' : h]; }
/* de fonkelingen lopen op de klok, en blijven even groot op elk scherm. window.FONKEL = vaste tijd, voor een foto */
/* ---------- versie 270: kostuums (vraag van Victor: "Kan je ook geen kostuums toevoegen van grappige personages") ----------
   Allemaal eigen personages, niets uit een film of een ander spel. Een kostuum vervangt shirt, broek en haar: een ruim pak op maat van het lichaam (romp, mouwen, broekspijpen),
   een kap met een opening voor het gezicht, en daarop staart, oren, hoorn ... Alles van dezelfde stof is een geheel, dus een kostuum kost het beeld minder dan gewone kleren. */
function pakMaat(k) {
  if (k.pak) return k.pak; var H = k.huid, b = k.bot, S = b.LeftArm, NS = 48, arm = {}, P = [], Q = { P: [], B: [], W: [] }, i, j, q, tau = 2 * PI;
  Object.keys(k.nr).forEach(function (n) { if (/Arm|Hand/.test(n)) arm[k.nr[n]] = 1; });
  k.shirt.concat([H]).forEach(function (D) { for (i = 0; i < D.n; i++) { var y = D.P[i * 3 + 1], a = 0; for (q = 0; q < 4; q++) if (arm[D.B[i * 4 + q]]) a += D.W[i * 4 + q]; if (y > b.Head.y || (a < 0.4 && y < k.hem - (D === H ? -0.03 : 0.01))) continue; for (q = 0; q < 4; q++) { if (q < 3) Q.P.push(D.P[i * 3 + q]); Q.B.push(D.B[i * 4 + q]); Q.W.push(D.W[i * 4 + q]); } if (a < 0.4) P.push([D.P[i * 3], y, D.P[i * 3 + 2]]); } });
  Q.n = Q.P.length / 3;
  var y0 = k.hem + 0.055, y1 = S.y - 0.075, n1 = 20, n2 = 12, n0 = 9, yC = b.LeftUpLeg.y - 0.100, top = b.Neck.y + 0.004, R = [], E = 1.42;
  function midden(y) { var a = 9, c = -9; P.forEach(function (p) { if (Math.abs(p[1] - y) < 0.03) { a = Math.min(a, p[2]); c = Math.max(c, p[2]); } }); return (a + c) / 2; } var z0 = midden(y0 + 0.03), z1 = midden(y1);
  for (j = 0; j <= n1 + n2; j++) { var t = Math.min(1, j / n1), r = new Float32Array(NS); R.push({ y: y0 + (y1 - y0) * t, z: z0 + (z1 - z0) * t, e: j > n1 ? (j - n1) / n2 * E : 0, r: r }); }
  P.forEach(function (p) { R.forEach(function (o, j) {
    var x = p[0], y = p[1] - o.y, z = p[2] - o.z, h = Math.hypot(x, z), a = (Math.atan2(x, z) / tau + 1) * NS, d, br; if (j <= n1) { if (Math.abs(y) > 0.016) return; d = h; } else { d = Math.hypot(h, y); if (y < -0.01 || Math.abs(Math.atan2(y, h) - o.e) > 0.11) return; }
    br = 1.3 / Math.max(0.35, Math.cos(o.e)); for (var i = Math.ceil(a - br); i <= a + br; i++) { var s = (i + NS * 2) % NS; if (d > o.r[s]) o.r[s] = d; }
  }); });
  R.forEach(function (o) { if (o.e > 0.1) for (var i = 0; i < NS; i++) o.r[i] = Math.min(o.r[i], (top - y1) / Math.sin(o.e)); var c = o.r.slice(0); for (var i = 0; i < NS; i++) if (!c[i]) for (var d = 1; d < NS / 2; d++) { var p = c[(i + d) % NS], u = c[(i + NS - d) % NS]; if (p || u) { o.r[i] = p && u ? (p + u) / 2 : p || u; break; } } });
  for (q = 0; q < 4; q++) { var oud = R.map(function (o) { return o.r.slice(0); }); R.forEach(function (o, j) { var a = oud[Math.max(0, j - 1)], c = oud[Math.min(R.length - 1, j + 1)], e = oud[j]; for (var i = 0; i < NS; i++) o.r[i] = Math.max(q < 2 ? e[i] - 0.003 : 0, (e[i] * 2 + e[(i + 1) % NS] + e[(i + NS - 1) % NS] + a[i] + c[i]) / 6); }); }
  var on = []; for (j = 0; j < n0; j++) { t = 1 - j / n0; on.push({ y: y0 + (yC - y0) * t, z: z0, e: 0, r: R[0].r.map(function (v) { return v * Math.pow(1 - 0.998 * Math.pow(t, 2.5), 0.46); }) }); } R = on.concat(R);
  /* been: hoe dik is de huid op een hoogte */
  function dik(A, B, t) { var m = 0, c = A.clone().lerp(B, t), d = B.clone().sub(A).normalize(); for (var i = 0; i < H.n; i++) { var x = H.P[i * 3] - c.x, y = H.P[i * 3 + 1] - c.y, z = H.P[i * 3 + 2] - c.z, l = x * d.x + y * d.y + z * d.z; if (Math.abs(l) > 0.02 || H.P[i * 3] < 0) continue; var r = Math.hypot(x - d.x * l, y - d.y * l, z - d.z * l); if (r < 0.12) m = Math.max(m, r); } return m; }
  var M = k.pak = { R: R, n: R.length - 1, v0: n0, v1: n0 + n1, bron: Q, NS: NS, knie: dik(b.LeftLeg, b.LeftFoot, 0.03) || 0.06, kuit: dik(b.LeftLeg, b.LeftFoot, 0.3) || 0.058, enkel: dik(b.LeftLeg, b.LeftFoot, 0.82) || 0.045 };
  M.heup = R[n0 + 1].r[NS / 4];
  /* een punt op het pak: u = rondom (0 vooraan, 0,25 links), v = rij van beneden naar boven, m = zo ver erbuiten */
  M.op = function (u, v, m) { v = klem(v, 0, M.n); var j = Math.min(M.n - 1, Math.floor(v)), f = v - j, a = R[j], c = R[j + 1], x = ((u % 1) + 1) % 1 * NS, i = Math.floor(x), g = x - i, r0 = a.r[i % NS] * (1 - g) + a.r[(i + 1) % NS] * g, r1 = c.r[i % NS] * (1 - g) + c.r[(i + 1) % NS] * g, e = a.e + (c.e - a.e) * f, r = r0 + (r1 - r0) * f + (v < 1 ? m * v : m), h = u * tau; return v3(Math.sin(h) * Math.cos(e) * r, a.y + (c.y - a.y) * f + Math.sin(e) * r, a.z + (c.z - a.z) * f + Math.cos(h) * Math.cos(e) * r); };
  M.rij = function (y) { for (var j = 0; j < M.v1; j++) if (R[j + 1].y >= y) return j + klem((y - R[j].y) / (R[j + 1].y - R[j].y), 0, 1); return M.v1; };
  return M;
}
/* verzamelt alle stukken van een kostuum, per stof een geheel dat met de botten meebeweegt */
function Pak(k) { this.k = k; this.M = pakMaat(k); this.m = {}; this.F = []; }
Pak.prototype.erbij = function (mat, g, bw, kleur) {
  var o = this.m[mat] || (this.m[mat] = { P: [], N: [], C: [], B: [], W: [], I: [] }), n0 = o.P.length / 3, P = g.P, N = g.N, i, q, n = P.length / 3; for (i = 0; i < n * 3; i++) { o.P.push(P[i]); o.N.push(N[i]); }
  for (i = 0; i < n; i++) { var c = g.C ? [g.C[i * 3], g.C[i * 3 + 1], g.C[i * 3 + 2]] : (c = kleur(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), [c.r, c.g, c.b]); o.C.push(c[0], c[1], c[2]); var w = bw(i, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); for (q = 0; q < 4; q++) { o.B.push(w[q] ? w[q][0] : 0); o.W.push(w[q] ? w[q][1] : 0); } }
  for (i = 0; i < g.I.length; i++) o.I.push(g.I[i] + n0); return this;
};
function vormUit(V) { var D = { P: new Float32Array(V.P), N: new Float32Array(V.P.length), n: V.P.length / 3, I: V.I }; normalen(D); return { P: D.P, N: D.N, C: V.C, I: V.I }; }
/* vast aan een bot, of verdeeld over botten: f(x, y, z) geeft [[bot, gewicht], ...] */
Pak.prototype.star = function (V, mat, bot) { var j = this.k.nr[bot]; return this.erbij(mat, vormUit(V), function () { return [[j, 1]]; }); };
Pak.prototype.zacht = function (V, mat, f) { var nr = this.k.nr; return this.erbij(mat, vormUit(V), function (i, x, y, z) { return f(x, y, z).map(function (q) { return [nr[q[0]], q[1]]; }); }); };
/* beweegt mee met het lichaam eronder */
Pak.prototype.lijf = function (V, mat) {
  var z = this.M.bron.mee || (this.M.bron.mee = meeMet(this.M.bron)); return this.erbij(mat, vormUit(V), function (i, x, y, w) { return z(x, y, w); });
};
/* met welke botten beweegt een punt mee? Gewogen naar wat er dichtbij ligt. De punten liggen gesorteerd in vakjes van 2 cm, een rij vakjes staat dus achter elkaar: dit is vier vijfde van het werk aan een kostuum */
function meeMet(Q) {
  var n = Q.n, m = 0.02, lo = [9, 9, 9], hi = [-9, -9, -9], i, q, c; for (i = 0; i < n * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], Q.P[i]); hi[i % 3] = Math.max(hi[i % 3], Q.P[i]); }
  var X = Math.floor((hi[0] - lo[0]) / m) + 1, Y = Math.floor((hi[1] - lo[1]) / m) + 1, Z = Math.floor((hi[2] - lo[2]) / m) + 1, S = new Int32Array(X * Y * Z + 1), vak = new Int32Array(n), P = new Float64Array(n * 3), B = new Uint16Array(n * 4), W = new Float64Array(n * 4), som = new Float64Array(1024);
  for (i = 0; i < n; i++) { vak[i] = (Math.floor((Q.P[i * 3] - lo[0]) / m) * Y + Math.floor((Q.P[i * 3 + 1] - lo[1]) / m)) * Z + Math.floor((Q.P[i * 3 + 2] - lo[2]) / m); S[vak[i] + 1]++; } for (i = 0; i < X * Y * Z; i++) S[i + 1] += S[i]; var plek = S.slice(0);
  for (i = 0; i < n; i++) { c = plek[vak[i]]++; for (q = 0; q < 4; q++) { if (q < 3) P[c * 3 + q] = Q.P[i * 3 + q]; B[c * 4 + q] = Q.B[i * 4 + q]; W[c * 4 + q] = Q.W[i * 4 + q]; } }
  return function (x, y, z) {
    var r = 0.02, d2 = 81, dm = 0, rond = 0, L = [];
    for (;;) {
      var a0 = Math.max(0, Math.floor((x - r - lo[0]) / m)), a1 = Math.min(X - 1, Math.floor((x + r - lo[0]) / m)), b0 = Math.max(0, Math.floor((y - r - lo[1]) / m)), b1 = Math.min(Y - 1, Math.floor((y + r - lo[1]) / m)), c0 = Math.max(0, Math.floor((z - r - lo[2]) / m)), c1 = Math.min(Z - 1, Math.floor((z + r - lo[2]) / m)), r2 = r * r;
      if (c0 <= c1) for (var a = a0; a <= a1; a++) for (var b = b0; b <= b1; b++) { var v = (a * Y + b) * Z; for (var j = S[v + c0], e = S[v + c1 + 1]; j < e; j++) {
        var dx = P[j * 3] - x, dy = P[j * 3 + 1] - y, dz = P[j * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz; if (!rond) { if (d < d2) d2 = d; continue; } if (d > r2) continue;
        var w = Math.exp((dm - Math.sqrt(d)) / 0.012); for (var k = j * 4; k < j * 4 + 4; k++) if (W[k]) { if (!som[B[k]]) L.push(B[k]); som[B[k]] += W[k] * w; }
      } }
      if (rond) break; if (d2 <= r2) { rond = 1; dm = Math.sqrt(d2); r = dm + 0.03; } else { r *= 1.6; if (r > 0.5) return [[0, 1]]; }
    }
    L.sort(function (p, q) { return som[q] - som[p] || p - q; }); var t = 0, uit = []; for (var i = 0; i < L.length && i < 4; i++) t += som[L[i]]; for (i = 0; i < L.length; i++) { if (i < 4) uit.push([L[i], som[L[i]] / t]); som[L[i]] = 0; } return uit;
  };
}
Pak.prototype.vel = function (g, mat, kleur) { return this.erbij(mat, g, function (i) { var l = []; for (var q = 0; q < 4; q++) l.push([g.B[i * 4 + q], g.W[i * 4 + q]]); return l; }, kleur); };
Pak.prototype.klaar = function () {
  var m = this.m, uit = { vel: Object.keys(m).map(function (n) { var o = m[n], g = velGeo(o); g.setAttribute('color', new T.BufferAttribute(new Float32Array(n === 'licht' ? o.C : o.C.map(function (c) { return Math.pow(c, 1.55) * 0.84; })), 3)); return [g, n]; }) };   /* zonder dit worden felle kleuren bijna wit in het licht van het veld */ if (this.F.length) uit.los = this.F.map(function (q) { return [fonkels(q[0]), 'fonkel', q[1]]; }); if (this.mantel) uit.mantel = this.mantel; if (this.d) uit.d = this.d; if (this.vorm) uit.vorm = this.vorm; return uit;
};
function eenKleur(c) { c = kl(c); return function () { return c; }; }
/* het pak zelf. o: lijf, mouw, been, hand (kleur of niets), boord, buik {k, br, van, tot, streep}, m = hoe ruim, bol = dikke buik, mv(u, v) = eigen kleur van de romp */
function onesie(P, o) {
  var k = P.k, M = P.M, b = k.bot, S = b.LeftArm, V = new Vorm(), lk = kl(o.lijf), m0 = o.m == null ? 0.010 : o.m, vb = M.rij(S.y - 0.33);
  function dik(u, v) { var f = Math.cos(u * 2 * PI), y = (v - vb) / 7; return m0 + (o.bol || 0) * Math.exp(-y * y) * (f > 0 ? 0.35 + 0.65 * f : 0.35 + 0.1 * f) + 0.0022 * Math.sin(u * 2 * PI * 7 + v * 0.7) * Math.sin(v * 0.55 + 1) * (o.strak ? 0 : 1) + (o.ring ? o.ring(v) : 0); }
  P.dik = dik; V.net(96, M.n * 2, function (u, v) { return M.op(u, v * M.n, dik(u, v * M.n)); }, function (u, v) { return o.kleur ? o.kleur(u, v * M.n, M) || lk : lk; }); P.lijf(V, o.stof || 'stof');
  if (o.buik) { var B = new Vorm(), q = o.buik, va = M.rij(q.van == null ? k.hem + 0.02 : S.y - q.van), vz = M.rij(S.y - (q.tot || 0.11)), vm = (va + vz) / 2, bk = kl(q.k), sk = q.streep ? kl(q.streep) : null; B.net(56, q.streep ? 46 : 20, function (u, v) { var a = u * 2 * PI, x = Math.sin(a) * (q.br || 0.15) * v * (1 + 0.12 * Math.cos(a)), y = vm - Math.cos(a) * (vz - va) / 2 * v; return M.op(x, y, dik(x, y) + 0.0024 - 0.0034 * Math.pow(v, 14)); }, function (u, v) { if (!sk) return bk; var y = vm - Math.cos(u * 2 * PI) * (vz - va) / 2 * v, s = (y / 2.6) % 1; return s < 0.16 ? sk : bk; }); P.lijf(B, o.stof || 'stof'); }
  ['Left', 'Right'].forEach(function (z) {
    var A = b[z + 'Arm'], E = b[z + 'ForeArm'], H = b[z + 'Hand'], f = langs(A, E), g = langs(E, H), lb = E.distanceTo(H), d0 = o.strak ? 0.0030 : 0.0100, eind = o.lang || 0.95;
    /* de mouw: een koker rond de arm, van in de schouder tot aan de pols. t: 0 = schouder, 1 = elleboog, 2 = pols */
    var NA = 28, t0 = -0.14, t1 = 1 + eind, NR = 46, MA = kokerMaat(k, k.huid, arm(k, z), function (x, y, w) { var a = f(x, y, w), c = g(x, y, w); return a < 1 && c < 0.05 ? a : 1 + Math.max(0, c); }, function (t) { function r(t) { return t <= 1 ? A.clone().lerp(E, t) : E.clone().lerp(H, t - 1); } if (Math.abs(t - 1) > 0.3) return r(t); var q = (t - 0.7) / 0.6, a = r(0.7).lerp(E, q); return a.lerp(E.clone().lerp(r(1.3), q), q); }, t0, t1, NR, NA, 0.072), Mw = new Vorm(), c1 = kl(o.mouw || o.lijf), c2 = kl(o.boord || o.mouw || o.lijf), mk = o.mouwkl;
    function dm(t, a) { var x = d0 - (o.strak ? 0.0012 * trap(1.2, 1.9, t) : 0.0025 * trap(1, 1.8, t)); if (!o.strak) x += 0.0042 * trap(t1 - 0.15, t1 - 0.12, t) - 0.012 * trap(t1 - 0.025, t1, t) + 0.0013 * Math.sin(t * 24 + a * 2) * trap(0, 0.3, t); else x -= 0.003 * trap(t1 - 0.02, t1, t); return x + (o.mring ? o.mring(t) : 0); }
    function bol(t) { var q = klem((0.20 - t) / (0.20 - t0), 0, 1); return Math.sqrt(Math.max(0.0004, 1 - Math.pow(q, 2.6))); }   /* de schouder is rond en dicht */
    Mw.net(NA, NR * 2, function (u, v) { var t = t0 + (t1 - t0) * v; var r = MA(t, u, true); return MA(t, u, (r + dm(t, u * 2 * PI)) * bol(t) - r); }, function (u, v) { var t = t0 + (t1 - t0) * v; return (mk && mk(t)) || (t > t1 - 0.14 && !o.strak ? c2 : c1); }); P.lijf(Mw, o.stof || 'stof');
    /* bij de vrouw loopt de huid door over de schouder: daar een laagje stof dat precies meebeweegt */
    if (k.g === 'v') P.vel(snijd(k, k.huid, [function (x, y) { return y - S.y + 0.15; }, function (x, y) { return b.Neck.y - 0.012 - y; }, function (x, y, w) { return (0.42 - f(x, y, w)) * A.distanceTo(E); }, function (x) { return (z === 'Left' ? x : -x) - (o.sch ? S.x * o.sch : 0.03); }], function (p) { return (o.strak ? 0.0026 : 0.0075) * trap(0.42, 0.25, f(p.x, p.y, p.z)); }), o.stof || 'stof', function () { return c1; });
    else k.shirt.forEach(function (D) { var s = z === 'Left' ? 1 : -1, la = A.distanceTo(E); P.vel(snijd(k, D, [function (x) { return s * x - S.x * (o.sch || 0.60); }, function (x, y, w) { return (0.36 - f(x, y, w)) * la; }, function (x, y) { return y - S.y + 0.24; }], function (p) { return (o.strak ? 0.001 : 0.007) - 0.030 * trap(0.06, 0.36, f(p.x, p.y, p.z)) - 0.014 * trap(S.x * 0.80, S.x * 0.60, s * p.x); }, function (i) { var w = 0; for (var q = 0; q < 4; q++) if (['Arm', 'Rol0Arm', 'Shoulder'].some(function (n) { return D.B[i * 4 + q] === k.nr[z + n]; })) w += D.W[i * 4 + q]; return w > 0.2; }), o.stof || 'stof', function () { return c1; }); });
    if (o.hand) P.vel(snijd(k, k.huid, [function (x, y, w) { return (g(x, y, w) - (o.handVan || 0.9)) * lb; }], function (p) { var t = g(p.x, p.y, p.z); return o.strak ? 0.0016 + 0.0085 * trap(0.74, 0.54, t) : 0.0013 + 0.0045 * trap(1.02, 0.9, t); }, o.vinger ? hand(k, z) : arm(k, z)), o.stof || 'stof', eenKleur(o.hand));
    been(P, z, o); (P.mouw = P.mouw || {})[z] = function (t, u, m) { var r = MA(t, u, true); return MA(t, u, (r + dm(t, u * 2 * PI)) * bol(t) - r + (m || 0)); };   /* een punt op de mouw, m = zo ver erbuiten. u: 0 = vooraan */
  });
  /* de hals: van de kap naar de schouders */
  if (o.hals !== false) { var N = new Vorm(), nk = b.Neck, hd = b.Head, hk = kl(o.hals || o.lijf); N.net(48, 14, function (u, v) { var a = u * 2 * PI, y = hd.y + 0.012 + (S.y - 0.015 - hd.y - 0.012) * v, zc = hd.z + (nk.z - hd.z) * klem(v * 1.4, 0, 1) + 0.004, r = 0.074 + 0.0035 * Math.sin(v * 13) * trap(1, 0.6, v) + 0.034 * v * v; return v3(Math.sin(a) * r * (1 + 0.25 * v), y - 0.02 * Math.cos(a) * v, zc + Math.cos(a) * r); }, hk, true); P.zacht(N, o.stof || 'stof', function (x, y) { var t = klem((y - nk.y) / (hd.y - nk.y), -1, 1), h = klem(t, 0, 1) * 0.8, s2 = klem(-t * 1.6, 0, 1); return [['Head', h], ['Neck', (1 - h) * (1 - s2)], ['Spine2', (1 - h) * s2]]; }); }
}
/* hoe dik is een arm of been rondom, op elke hoogte? tv = plaats langs het bot, as = punt van de as. Waar het model geen huid heeft (onder een mouw), loopt de maat gewoon door */
function kokerMaat(k, H, wie, tv, as, t0, t1, nr, na, max) {
  var R = [], F = [], i, j, st = (t1 - t0) / nr, tau = 2 * PI;
  for (j = 0; j <= nr; j++) { var t = t0 + st * j, d = as(t + 0.12).sub(as(t - 0.12)).normalize(), X = v3(0, 0, 1).addScaledVector(d, -d.z).normalize(); R.push(new Float32Array(na)); F.push({ c: as(t), X: X, Y: new T.Vector3().crossVectors(d, X) }); }
  for (i = 0; i < H.n; i++) { if (!wie(i)) continue; var x = H.P[i * 3], y = H.P[i * 3 + 1], z = H.P[i * 3 + 2], e = (tv(x, y, z) - t0) / st; for (j = Math.max(0, Math.ceil(e - 1.6)); j <= Math.min(nr, e + 1.6); j++) { var f = F[j], p = v3(x, y, z).sub(f.c), a = p.dot(f.X), b = p.dot(f.Y), r = Math.min(max, Math.hypot(a, b)), h = (Math.atan2(b, a) / tau + 1) * na; for (var q = Math.ceil(h - 1.5); q <= h + 1.5; q++) if (r > R[j][q % na]) R[j][q % na] = r; } }
  var g = R.map(function (r) { var m = 0; r.forEach(function (v) { if (v) m++; }); return m > na * 0.7; }), e0 = g.indexOf(true), e1 = g.lastIndexOf(true);
  R.forEach(function (r, j) { if (j < e0 || j > e1) return; var c = r.slice(0); for (var i = 0; i < na; i++) if (!c[i]) for (var d = 1; d < na / 2; d++) { var p = c[(i + d) % na], u = c[(i + na - d) % na]; if (p || u) { r[i] = p && u ? (p + u) / 2 : p || u; break; } } });
  for (j = e0 - 1; j >= 0; j--) R[j] = R[e0].map(function (v) { return Math.min(max, v * (1 + 0.30 * Math.min(0.5, (e0 - j) * st))); }); for (j = e1 + 1; j <= nr; j++) R[j] = R[e1].slice(0);
  for (var w = 0; w < 3; w++) { var oud = R.map(function (r) { return r.slice(0); }); R.forEach(function (r, j) { var a = oud[Math.max(0, j - 1)], c = oud[Math.min(nr, j + 1)], e = oud[j]; for (var i = 0; i < na; i++) r[i] = Math.max(w < 2 ? e[i] - 0.002 : 0, (e[i] * 2 + e[(i + 1) % na] + e[(i + na - 1) % na] + a[i] + c[i]) / 6); }); }
  return function (t, u, m) { var e = klem((t - t0) / st, 0, nr), j = Math.min(nr - 1, Math.floor(e)), f = e - j, h = ((u % 1) + 1) % 1 * na, i = Math.floor(h), s = h - i, a = R[j], c = R[j + 1], r = (a[i % na] * (1 - s) + a[(i + 1) % na] * s) * (1 - f) + (c[i % na] * (1 - s) + c[(i + 1) % na] * s) * f, A = F[j], B = F[j + 1], x = Math.cos(u * tau), y = Math.sin(u * tau), D = A.X.clone().lerp(B.X, f).multiplyScalar(x).add(A.Y.clone().lerp(B.Y, f).multiplyScalar(y)).normalize(); if (m === true) return r; return A.c.clone().lerp(B.c, f).addScaledVector(D, Math.max(0.004, r + m)); };
}
function been(P, z, o) {
  var k = P.k, M = P.M, b = k.bot, s = z === 'Left' ? 1 : -1, A = b[z + 'UpLeg'], K = b[z + 'Leg'], F = b[z + 'Foot'], V = new Vorm(), er = o.strak ? 0.004 : 0.016, top = A.y + 0.075, eind = F.y + (o.beenTot == null ? 0.018 : o.beenTot), rT = Math.min(0.105, M.heup * 0.52 + 0.004), xT = s * Math.min(Math.abs(A.x), M.heup + (o.strak ? 0.002 : 0.012) - rT), bk = kl(o.been || o.lijf), bd = kl(o.boord || o.been || o.lijf);
  var KN = [[0, rT * 0.45], [0.15, rT], [0.30, rT * 0.98], [0.56, M.knie + er + 0.004], [0.70, M.kuit + er], [0.88, M.enkel + er * 0.9], [0.945, M.enkel + er * 0.55], [0.965, M.enkel + er * 0.9], [1, M.enkel + er * 0.7]];
  function straal(t) { for (var i = 1; i < KN.length; i++) if (t <= KN[i][0]) { var f = (t - KN[i - 1][0]) / (KN[i][0] - KN[i - 1][0]); f = f * f * (3 - 2 * f); return KN[i - 1][1] + (KN[i][1] - KN[i - 1][1]) * f; } return KN[KN.length - 1][1]; }
  function as(y) { if (y > K.y) { var t = klem((y - K.y) / (A.y - K.y), 0, 1.3); return [K.x + (xT - K.x) * Math.min(1, t), K.z + (A.z - K.z) * t]; } t = (K.y - y) / (K.y - F.y); return [K.x + (F.x - K.x) * t, K.z + (F.z - K.z) * t]; }
  var bz = {}; ['UpLeg', 'Leg', 'Foot'].forEach(function (n) { bz[k.nr[z + n]] = 1; }); var H = k.huid, MB = kokerMaat(k, H, function (i) { var w = 0; for (var q = 0; q < 4; q++) if (bz[H.B[i * 4 + q]]) w += H.W[i * 4 + q]; return w > 0.5 && H.P[i * 3 + 1] < A.y - 0.03; }, function (x, y) { return (top - y) / (top - eind); }, function (t) { var y = top + (eind - top) * t, c = as(y); return v3(c[0], y, c[1]); }, 0, 1, 44, 32, 0.12);
  function bp(u, v, m) { var y = top + (eind - top) * v, c = as(y), a = u * 2 * PI, r = Math.max(straal(v), MB(v, -u, true) + (o.strak ? 0.0045 : 0.010) * (1 - 0.6 * trap(0.93, 1, v))) * (1 + (o.strak ? 0 : 0.022 * Math.sin(a * 5 + v * 7) * Math.sin(v * 17))) + (o.bring ? o.bring(v) : 0) + (m || 0); return v3(c[0] + Math.sin(a) * r, y, c[1] + Math.cos(a) * r - 0.006 * trap(0.6, 0.72, v) * trap(0.95, 0.8, v)); }
  function bw(x, y) { var h = trap(A.y - 0.05, A.y + 0.07, y), l = trap(K.y + 0.055, K.y - 0.055, y); return h > 0 ? [[z + 'UpLeg', 1 - h], ['Hips', h]] : [[z + 'UpLeg', 1 - l], [z + 'Leg', l]]; }
  bp.w = bw; bp.knie = (top - K.y) / (top - eind); (P.pijp = P.pijp || {})[z] = bp;   /* een punt op de broekspijp (v: 0 = heup, 1 = voet), en waarmee het meebeweegt */
  V.net(32, 60, function (u, v) { return bp(u, v, 0); }, function (u, v) { return o.beenkl ? o.beenkl(v, u) || bk : v > 0.95 && !o.strak ? bd : bk; }, true);
  P.zacht(V, o.stof || 'stof', bw);
}
/* de kap: een hoek rond de as van het gezicht (0 = boven, + = links van de speler), th = hoe ver van het gezicht */
function kap(k, o) {
  o = o || {}; var K = k.kop, z0 = 9, z1 = -9; K.schedel.forEach(function (p) { z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }); var c = v3(0, K.oy - 0.006, (z0 + z1) / 2 - 0.004), hul = omhulsel(K.p, c), ax = Math.abs(K.oor.uit[0]) + (o.ruim || 0.010), bt = K.top - c.y + (o.top || 0.022), bb = 0.125, cv = z1 - c.z + 0.012, ca = c.z - z0 + (o.achter || 0.020), Q = { c: c };
  Q.dir = function (a, th) { return v3(Math.sin(a) * Math.sin(th), Math.cos(a) * Math.sin(th), Math.cos(th)); };
  Q.r = function (d) { var e = 1 / Math.pow(Math.pow(Math.abs(d.x) / ax, 2.3) + Math.pow(Math.abs(d.y) / (d.y > 0 ? bt : bb), 2.3) + Math.pow(Math.abs(d.z) / (d.z > 0 ? cv : ca), 2.3), 1 / 2.3); return Math.max(e, hul(d, 0.008)); };
  Q.op = function (a, th, m) { var d = Q.dir(a, th); return c.clone().addScaledVector(d, Q.r(d) + (m || 0)); };
  Q.open = o.open || function (a) { var u = Math.cos(a); return u > 0 ? 1.04 - 0.30 * u * u : 1.04 + 0.10 * u * u; };
  Q.net = function (V, kleur) { V.net(80, 28, function (u, v) { var a = u * 2 * PI, t0 = Q.open(a); return Q.op(a, t0 + (PI - t0 - 0.001) * v, 0.0012 * Math.sin(a * 6) * Math.sin(v * PI)); }, typeof kleur === 'function' ? function (u, v) { var a = u * 2 * PI, t0 = Q.open(a); return kleur(a, t0 + (PI - t0) * v); } : kl(kleur)); };
  Q.boord = function (V, r, kleur, m) { var l = []; for (var i = 0; i < 64; i++) { var a = i / 64 * 2 * PI; l.push(Q.op(a, Q.open(a) - 0.015, m == null ? 0.001 : m)); } V.buis(l, r, kl(kleur), true, 192); return l; };
  Q.nm = function (a, th) { var p = Q.op(a, th), x = Q.op(a + 0.02, th).sub(p), y = Q.op(a, th + 0.02).sub(p), n = new T.Vector3().crossVectors(x, y).normalize(); return n.dot(p.clone().sub(c)) < 0 ? n.negate() : n; }; return Q;
}
/* een pluchen kegel (vin, stekel, oor): voet, richting, breedterichting, lengte, breed, dik; buig = naar achter */
function vin(V, p, op, br, len, w, d, kleur, buig, top) { var O = op.clone().normalize(), X = br.clone().addScaledVector(O, -br.dot(O)).normalize(), Z = new T.Vector3().crossVectors(O, X), k1 = kl(top || kleur), k0 = kl(kleur); V.net(20, 10, function (u, v) { var a = u * 2 * PI, s = Math.pow(1 - v, 0.62) * (1 - 0.12 * v); return p.clone().addScaledVector(O, len * v).addScaledVector(X, Math.cos(a) * w * s + (buig || 0) * v * v).addScaledVector(Z, Math.sin(a) * d * s); }, function (u, v) { return k0.clone().lerp(k1, v * v); }); }
/* een staart: punten, straal(t); beweegt met de heupen mee */
function slurf(V, pts, r, kleur, n) { var C = new T.CatmullRomCurve3(pts, false, 'centripetal'); n = n || 30; V.net(18, n, function (u, v) { var c = C.getPoint(v), t = C.getTangent(v), X = v3(1, 0, 0).addScaledVector(t, -t.x).normalize(), Y = new T.Vector3().crossVectors(t, X), q = r(v); return c.addScaledVector(X, Math.cos(u * 2 * PI) * q).addScaledVector(Y, Math.sin(u * 2 * PI) * q); }, typeof kleur === 'function' ? kleur : kl(kleur)); return C; }
function oogbal(P, c, n, r, o) { o = o || {}; var W = new Vorm(), N = n.clone().normalize(); W.bol(c, r, kl(o.wit || '#fbfbf7'), 1, 1, 1, 22); var q = c.clone().addScaledVector(N, r * 0.52); W.bol(q, r * 0.62, kl('#101216'), 1, 1, 1, 16); var h = c.clone().addScaledVector(N, r * 1.02).add(v3(r * 0.2, r * 0.3, 0)); W.bol(h, r * 0.14, kl('#ffffff'), 1, 1, 1, 8); P.star(W, 'lak', 'Head'); }
/* schoenen: hoe ver steekt de neus uit */
function neus(k, z) { var s = z === 'Left' ? 1 : -1, m = [0, 0, -9], x0 = 9, x1 = -9; k.D['Sneaker leather'].forEach(function (D) { for (var i = 0; i < D.n; i++) { var x = D.P[i * 3] * s; if (x < 0) continue; if (D.P[i * 3 + 2] > m[2]) m = [D.P[i * 3], D.P[i * 3 + 1], D.P[i * 3 + 2]]; } var zt = m[2] - 0.05; for (i = 0; i < D.n; i++) if (D.P[i * 3] * s > 0 && D.P[i * 3 + 2] > zt) { x0 = Math.min(x0, D.P[i * 3] * s); x1 = Math.max(x1, D.P[i * 3] * s); } }); return { z: m[2], y: m[1], x: (x0 + x1) / 2 * s, br: (x1 - x0) / 2 }; }
function tenen(P, kleur, n, r, len, mat) { ['Left', 'Right'].forEach(function (z) { var q = neus(P.k, z), V = new Vorm(); for (var i = 0; i < n; i++) { var x = (i - (n - 1) / 2) / ((n - 1) / 2), p = v3(q.x + x * q.br * 0.78, q.y - 0.004, q.z - 0.012 - x * x * 0.012); if (len) vin(V, p, v3(x * 0.35, -0.12, 1), v3(1, 0, 0), len, r, r * 0.8, kleur); else V.bol(p, r, kl(kleur), 1, 0.8, 1.2, 12); } P.star(V, mat || 'lak', P.k.nr[z + 'ToeBase'] != null ? z + 'ToeBase' : z + 'Foot'); }); }
/* onderdelen langs de rug: f(punt, richting naar achter, bot, i) */
function rug(P, n, f) { var M = P.M, b = P.k.bot, B = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck']; for (var i = 0; i < n; i++) { var v = M.v0 + 1.5 + (M.v1 + 5 - M.v0 - 1.5) * i / (n - 1), p = M.op(0.5, v, P.dik(0.5, v)), q = M.op(0.5, v + 0.4, P.dik(0.5, v)).sub(p).normalize(), nn = v3(0, q.z, -q.y), bot = 'Hips'; if (nn.z > 0) nn.negate(); B.forEach(function (x) { if (b[x] && b[x].y < p.y) bot = x; }); f(p, nn, bot === 'Neck' ? 'Spine2' : bot, i, q); } }
/* een doos met ronde hoeken op het pak (rugzak, paneel). Geeft het vlak terug: op(x, y, h) */
function doos(M, V, vv, u0, bw, bh, d, kleur, m) { var p = M.op(u0, vv, m || 0.018), n = M.op(u0, vv, 0.05).sub(M.op(u0, vv, 0)).normalize(), up = v3(0, 1, 0).addScaledVector(n, -n.y).normalize(), X = new T.Vector3().crossVectors(up, n), q = kl(kleur); V.net(28, 6, function (u, v) { var pr = [[1, -0.004], [1, d * 0.7], [0.97, d * 0.92], [0.92, d], [0.5, d], [0.2, d], [0.0001, d]][Math.round(v * 6)], s = super2(u * 2 * PI, bw * pr[0], bh * pr[0], 7, 0); return p.clone().addScaledVector(X, s[0]).addScaledVector(up, s[1]).addScaledVector(n, pr[1]); }, q); return { p: p, n: n, X: X, up: up, op: function (x, y, h) { return p.clone().addScaledVector(X, x).addScaledVector(up, y).addScaledVector(n, h); } }; }
/* versie 271. Een riem rond het middel: rij, hoogte in rijen, dikte */
function riem(P, V, v, h, d, kleur) { V.net(96, 6, function (a, b) { return P.M.op(a, v + (b - 0.5) * h, P.dik(a, v) + 0.002 + d * Math.sqrt(Math.max(0, 1 - Math.pow(b * 2 - 1, 4)))); }, typeof kleur === 'function' ? kleur : kl(kleur)); }
/* de hele hand, ook de vingers */
function hand(k, zij) { var H = k.huid, mg = {}; Object.keys(k.nr).forEach(function (n) { if (n.indexOf(zij) === 0 && /Arm|Hand/.test(n)) mg[k.nr[n]] = 1; }); return function (i) { var w = 0; for (var j = 0; j < 4; j++) if (mg[H.B[i * 4 + j]]) w += H.W[i * 4 + j]; return w > 0.4; }; }
/* de onderkant van de kin en de hals onder een masker, dicht op de huid */
function kin(P, kleur, stof) { var k = P.k, b = k.bot; P.vel(snijd(k, k.huid, [function (x, y, z) { return k.kop.oy - 0.050 - y; }, function (x, y, z) { return y - b.Neck.y - 0.010; }, function (x) { return 0.085 - Math.abs(x); }], function () { return 0.0042; }), stof || 'stof', eenKleur(kleur)); }
/* een punt op het gezicht van een kap: x = naar links gedraaid, y = omhoog (hoeken), m = erbuiten */
function voor(Q, x, y, m) { var d = v3(Math.sin(x) * Math.cos(y), Math.sin(y), Math.cos(x) * Math.cos(y)); return Q.c.clone().addScaledVector(d, Q.r(d) + (m || 0)); }
/* een plat stuk op een oppervlak: f(x, y, m), midden, halve maten, dikte, macht (2 = ovaal, 6 = bijna een rechthoek) */
function plak(V, f, x0, y0, bx, by, d, kleur, n, draai) { var c = Math.cos(draai || 0), s = Math.sin(draai || 0); V.net(28, 6, function (u, v) { var q = super2(u * 2 * PI, bx * Math.max(v, 1e-4), by * Math.max(v, 1e-4), n || 2, 0); return f(x0 + q[0] * c - q[1] * s, y0 + q[0] * s + q[1] * c, d * Math.sqrt(Math.max(0, 1 - Math.pow(v, 6))) + 0.0004); }, kl(kleur)); }
/* een bot van een skelet, plat op het pak: f(t, x, m) */
function botje(V, f, t0, t1, b, h, kleur, dun) { V.net(8, 28, function (u, v) { var x = u * 2 - 1, e = Math.min(v, 1 - v), kn = (dun || 0.62) + Math.exp(-Math.pow((e - 0.075) / 0.075, 2)) * (0.86 + 0.14 * Math.cos(x * 5)), s = Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(1, e / 0.06), 2))); return f(t0 + (t1 - t0) * v, x * b * kn * s, h * Math.sqrt(Math.max(0, 1 - x * x)) * (0.35 + 0.65 * s) - 0.001); }, kl(kleur)); }
/* versie 272. Een lijn op een oppervlak, vast van breedte of met bw(t): f(x, y, m), punten [x, y], halve breedte, dikte. schuin = breedte recht opzij gemeten (voor letters met schuine poten) */
function lint(V, f, pts, bw, d, kleur, n, dicht, schuin) {
  var c = pts.length > 2 ? new T.CatmullRomCurve3(pts.map(function (p) { return v3(p[0], p[1], 0); }), !!dicht, 'centripetal') : new T.LineCurve3(v3(pts[0][0], pts[0][1], 0), v3(pts[1][0], pts[1][1], 0));
  V.net(n || pts.length * 5, 6, function (u, v) { var p = c.getPoint(u), t = c.getTangent(u), b = (typeof bw === 'function' ? bw(u) : bw) * (1 - 2 * v), h = 1 - Math.pow(Math.abs(2 * v - 1), 6); return schuin ? f(p.x + b, p.y, d * h + 0.0003) : f(p.x + t.y * b, p.y - t.x * b, d * h + 0.0003); }, kl(kleur)); return V;
}
/* een plat stuk met een eigen omtrek (punten [x, y]), op een oppervlak f(x, y, m): V = het vlak, R = de rand eromheen */
function knip(V, R, f, pts, d, kleur, keer) {
  var o = 0, i, r, q = kl(kleur), n = pts.length; for (i = 0; i < n; i++) o += pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1]; if (o < 0) pts = pts.slice(0).reverse();
  var L = pts.slice(0), D = T.ShapeUtils.triangulateShape(pts.map(function (p) { return new T.Vector2(p[0], p[1]); }), []).map(function (t) { var a = L[t[0]], b = L[t[1]], c = L[t[2]]; return (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) < 0 ? [t[0], t[2], t[1]] : t; });
  for (r = 0; r < (keer == null ? 2 : keer); r++) { var M = {}, N = []; var mid = function (a, b) { var s = a < b ? a + '_' + b : b + '_' + a; if (M[s] == null) { M[s] = L.length; L.push([(L[a][0] + L[b][0]) / 2, (L[a][1] + L[b][1]) / 2]); } return M[s]; }; D.forEach(function (t) { var a = mid(t[0], t[1]), b = mid(t[1], t[2]), c = mid(t[2], t[0]); N.push([t[0], a, c], [a, t[1], b], [c, b, t[2]], [a, b, c]); }); D = N; }
  var b0 = V.P.length / 3; L.forEach(function (p) { V.punt(f(p[0], p[1], d), q); }); D.forEach(function (t) { V.I.push(b0 + t[0], b0 + t[1], b0 + t[2]); });
  R.net(n, 1, function (u, v) { var p = pts[Math.round(u * n) % n]; return f(p[0], p[1], v ? -0.001 : d); }, q, true);
}
/* het teken van SwingLab: de S (nagetekend van het icoon van de app, in stippen van 512) en de bal ernaast */
var TEKEN_S = [[355, 142], ['L', 232, 142], ['C', 180, 142, 150, 168, 130, 196], ['C', 108, 226, 114, 277, 165, 277], ['L', 325, 277], ['C', 345, 277, 358, 281, 363, 288], ['C', 352, 299, 340, 302, 325, 302], ['L', 215, 302], ['C', 175, 302, 155, 312, 135, 331], ['L', 84, 380], ['L', 250, 380], ['C', 318, 380, 345, 350, 370, 318], ['C', 404, 274, 396, 228, 330, 228], ['L', 185, 228], ['C', 165, 228, 152, 224, 152, 217], ['C', 154, 208, 168, 205, 188, 205], ['L', 262, 205], ['C', 290, 205, 305, 196, 318, 182]];
function tekenBal(V, B, f, x, y, r, groen, wit) { B.net(44, 8, function (u, v) { var a = u * 2 * PI, q = Math.max(v, 1e-4) * r; return f(x + Math.cos(a) * q, y + Math.sin(a) * q, 0.0036 * Math.sqrt(Math.max(0, 1 - Math.pow(v, 10))) + 0.0003); }, kl(groen)); lint(V, f, [[-0.905, 0.425], [-0.60, 0.455], [-0.30, 0.33], [-0.04, 0.05], [0.20, -0.26], [0.50, -0.445], [0.905, -0.425]].map(function (p) { return [x + p[0] * r, y + p[1] * r]; }), 0.075 * r, 0.0046, wit, 44); }
function tekenSL(f, x, y, br, zwart, groen, wit) {
  var s = br / 383, pts = [], q = null, A = new Vorm(), R = new Vorm(), B = new Vorm(), W = new Vorm(); function op(a, b) { return [x + (a - 275.5) * s, y - (b - 248) * s]; }
  TEKEN_S.forEach(function (p) { if (typeof p[0] === 'number') { q = p; pts.push(op(p[0], p[1])); return; } if (p[0] === 'L') { pts.push(op(p[1], p[2])); q = [p[1], p[2]]; return; } for (var i = 1; i <= 10; i++) { var t = i / 10, e = 1 - t; pts.push(op(e * e * e * q[0] + 3 * e * e * t * p[1] + 3 * e * t * t * p[3] + t * t * t * p[5], e * e * e * q[1] + 3 * e * e * t * p[2] + 3 * e * t * t * p[4] + t * t * t * p[6])); } q = [p[5], p[6]]; });
  knip(A, R, f, pts, 0.0034, zwart, 3); var b = op(418, 165); tekenBal(W, B, f, b[0], b[1], 49 * s, groen, wit); return [A, R, B, W];
}
/* het woord SwingLab in ronde, dikke letters. Hoogte van een hoofdletter = 1; per letter: breedte, dan de lijnen */
var LETTERS = [[0.62, [[0.565, 0.775], [0.47, 0.885], [0.32, 0.918], [0.17, 0.875], [0.105, 0.745], [0.17, 0.615], [0.32, 0.535], [0.475, 0.46], [0.545, 0.30], [0.475, 0.14], [0.31, 0.082], [0.145, 0.115], [0.055, 0.235]]],
  [1.02, [[0.085, 0.72], [0.295, 0]], [[0.295, 0], [0.51, 0.72]], [[0.51, 0.72], [0.725, 0]], [[0.725, 0], [0.935, 0.72]]], [0.18, [[0.09, 0], [0.09, 0.72]], ['o', 0.09, 0.93]],
  [0.60, [[0.09, 0], [0.09, 0.72]], [[0.10, 0.32], [0.13, 0.50], [0.215, 0.61], [0.315, 0.635], [0.42, 0.605], [0.495, 0.50], [0.51, 0.36], [0.51, 0.18], [0.51, 0]]],
  [0.66, ['O', 0.32], [[0.57, 0.72], [0.57, 0.02]], [[0.57, 0.08], [0.56, -0.07], [0.48, -0.185], [0.33, -0.225], [0.18, -0.19], [0.085, -0.095]]], [0.52, [[0.09, 0], [0.09, 1]], [[0.09, 0.085], [0.52, 0.085]]],
  [0.65, ['O', 0.32], [[0.565, 0], [0.565, 0.72]]], [0.66, [[0.09, 0], [0.09, 1]], ['O', 0.34]]];
function woord(f, x, y, br, kleur) {
  var V = new Vorm(), t = 0.10, tot = LETTERS.reduce(function (a, l) { return a + l[0] + t; }, -t), s = br / tot, x0 = x - br / 2; function g(a, b, m) { return f(x0 + a * s, y + (b - 0.40) * s, m); }
  LETTERS.forEach(function (l) { l.slice(1).forEach(function (p) {
    var o = x0; function h(a, b, m) { return g(a, b, m); } if (p[0] === 'o') { plak(V, h, p[1], p[2], 0.108, 0.108, 0.0026, kleur, 2); return; }
    if (p[0] === 'O') { var c = []; for (var i = 0; i < 16; i++) c.push([p[1] + Math.cos(i / 8 * PI) * 0.238, 0.36 + Math.sin(i / 8 * PI) * 0.276]); lint(V, h, c, 0.085, 0.0026, kleur, 40, true); return; }
    lint(V, h, p, 0.087, 0.0026, kleur, p.length > 2 ? p.length * 4 : 6, false, p.length === 2 && p[0][1] !== p[1][1]);
  }); x0 += (l[0] + t) * s; }); return V;
}
var KOSTUUM = {
  kikker: function (k) {
    var P = new Pak(k), g = '#58b83a', d = '#3f9427', V = new Vorm(), Q = kap(k), L = new Vorm(); onesie(P, { lijf: g, boord: d, bol: 0.024, buik: { k: '#e9f3bf' }, kleur: function (u, v) { var x = Math.abs(u - 0.5); for (var i = 0; i < 9; i++) { var a = ruis(i, 1) * 0.30 - 0.15, b = 9 + ruis(i, 2) * 20; if (Math.hypot((u - 0.5 - a) * 9, (v - b) * 0.42) < 0.55 + ruis(i, 3) * 0.35) return kl(d); } return x > 9 ? null : kl(g); } });
    Q.net(V, function (a, th) { for (var i = 0; i < 6; i++) { var q = Q.dir(ruis(i, 4) * 2.6 - 1.3, 1.7 + ruis(i, 5) * 0.9); if (Q.dir(a, th).distanceTo(q) < 0.16 + ruis(i, 6) * 0.08) return kl(d); } return kl(g); }); Q.boord(V, 0.0062, '#e9f3bf');
    [-1, 1].forEach(function (s) { var p = Q.op(s * 0.62, 1.16, 0.013), n = v3(s * 0.22, 0.10, 1).normalize(); V.net(30, 14, function (u, v) { var a = u * 2 * PI, e = v * 1.72, X = new T.Vector3().crossVectors(v3(0, 1, 0), n).normalize(), Y = new T.Vector3().crossVectors(n, X), z = v3(0, 0.55, -1).normalize(), x2 = new T.Vector3().crossVectors(v3(0, 1, 0), z).normalize(), y2 = new T.Vector3().crossVectors(z, x2); return p.clone().addScaledVector(z, Math.cos(e) * 0.0365).addScaledVector(x2, Math.cos(a) * Math.sin(e) * 0.0365).addScaledVector(y2, Math.sin(a) * Math.sin(e) * 0.0365); }, kl(g)); oogbal(P, p, n, 0.034); L.bol(Q.op(s * 0.17, 0.86, 0.0015), 0.0028, kl('#2c6b1a'), 1.3, 0.8, 1, 8); L.bol(Q.op(s * 1.62, 1.16, -0.004), 0.013, kl('#ff9fb0'), 0.5, 0.8, 1, 12); });
    P.star(V, 'stof', 'Head'); P.star(L, 'stof', 'Head'); tenen(P, '#8fdc62', 3, 0.0155, 0); return P.klaar();
  },
  kip: function (k) {
    var P = new Pak(k), w = '#f6f3ea', o = '#ffa01f', r = '#e02b2f', V = new Vorm(), Q = kap(k), L = new Vorm(), S = k.bot.LeftArm; onesie(P, { lijf: w, boord: '#e6e0d0', bol: 0.026, been: o, beenkl: function (v) { return v < 0.545 ? kl(w) : null; }, bring: function (v) { return 0.022 * trap(0.30, 0.48, v) * trap(0.56, 0.52, v) + 0.0022 * Math.cos(v * 190) * trap(0.6, 0.64, v) * trap(0.94, 0.9, v); } });
    /* veren in rijen, elke rij half over de volgende */
    var Vr = new Vorm(); for (var rij = 0; rij < 9; rij++) { var vr = P.M.v1 + 1.5 - rij * 2.75, nr = 17, ln = 3.7; for (var j = 0; j < nr; j++) { var u0 = (j + (rij % 2) * 0.5) / nr; Vr.net(5, 6, (function (u0, vr, l2) { return function (u, v) { var x = u * 2 - 1, w = 0.036 * Math.pow(Math.max(0, 1 - Math.pow(v, 3.2)), 0.6), q = vr - v * l2; return P.M.op(u0 + x * w, q, P.dik(u0, q) + 0.001 + 0.0105 * v * (1 - 0.55 * x * x)); }; })(u0, vr, ln * (0.9 + 0.2 * ruis(j, rij))), function (u, v) { return kl(w).lerp(kl('#cfc3a4'), Math.pow(v, 3) * 0.85 + (Math.abs(u - 0.5) < 0.12 ? 0.12 : 0)); }); } } P.lijf(Vr, 'stof');
    Q.net(V, w); Q.boord(V, 0.0062, '#fffdf6');
    /* de kam, van voor naar achter */
    [[0.88, 0.030, 0.020], [1.18, 0.046, 0.024], [1.52, 0.050, 0.025], [1.86, 0.040, 0.022], [2.14, 0.026, 0.018]].forEach(function (q) { var p = Q.op(0, q[0], -0.008), n = Q.nm(0, q[0]); V.net(18, 12, function (u, v) { var a = u * 2 * PI, e = (v - 0.5) * PI, x = v3(0, n.z, -n.y); return p.clone().addScaledVector(n, q[1] * 0.42 + Math.sin(e) * q[1] * 0.62).addScaledVector(x, Math.cos(a) * Math.cos(e) * q[2]).add(v3(Math.sin(a) * Math.cos(e) * 0.0095, 0, 0)); }, kl(r)); });
    /* bek boven het voorhoofd, lelletjes onder de kin, ogen opzij */
    var bp = Q.op(0, 0.80, -0.006); L.net(24, 12, function (u, v) { var a = u * 2 * PI, s = Math.pow(1 - v, 0.8), y = Math.sin(a); return bp.clone().add(v3(Math.cos(a) * 0.027 * s, 0.004 + y * (y > 0 ? 0.019 : 0.008) * s - 0.020 * v * v, 0.062 * v)); }, function (u, v) { return kl(o).lerp(kl('#ffc04a'), v * 0.5); }); [-1, 1].forEach(function (s) { L.bol(bp.clone().add(v3(s * 0.0085, 0.0165, 0.018)), 0.0020, kl('#7a3a00'), 1, 0.7, 1.5, 6); var e = Q.op(s * 0.64, 1.03, 0.001), n = Q.nm(s * 0.64, 1.03).add(v3(0, 0, 0.9)); oogbal(P, e, n, 0.0165); V.bol(Q.op(PI - s * 0.16, 1.13, 0.012).add(v3(0, -0.016, 0.006)), 0.013, kl(r), 0.75, 1.5, 0.6, 14); });
    P.star(V, 'stof', 'Head'); P.star(L, 'lak', 'Head');
    /* veren onder de armen en een staart */
    ['Left', 'Right'].forEach(function (z) { var A = k.bot[z + 'Arm'], E = k.bot[z + 'ForeArm'], H = k.bot[z + 'Hand'], F = [new Vorm(), new Vorm()]; for (var i = 0; i < 13; i++) { var t = 0.30 + i * 0.125, op = t > 1, a = op ? E : A, b = op ? H : E, c = a.clone().lerp(b, op ? t - 1 : t), d = b.clone().sub(a).normalize(), n = v3(0, -1, -0.15).addScaledVector(d, d.y).normalize(), len = 0.060 + 0.030 * Math.sin((t - 0.3) / 1.5 * PI); c.addScaledVector(n, 0.026); if (t < 1.88) vin(F[op ? 1 : 0], c, n.clone().addScaledVector(d, 0.35), d, len, 0.022, 0.0035, w, 0.006, '#d9d0ba'); } P.star(F[0], 'stof', z + 'Arm'); P.star(F[1], 'stof', z + 'ForeArm'); });
    var st = P.M.op(0.5, P.M.v0 + 2, 0.012), X = new Vorm(); [-2, -1, 0, 1, 2].forEach(function (i) { vin(X, st.clone().add(v3(i * 0.014, 0, 0.018)), v3(i * 0.24, 1.0 - Math.abs(i) * 0.1, -0.72), v3(1, 0, 0), 0.27 - Math.abs(i) * 0.028, 0.046, 0.020, w, 0, '#ffffff'); }); P.star(X, 'stof', 'Hips'); tenen(P, '#ffb545', 3, 0.012, 0.045); return P.klaar();
  },
  banaan: function (k) {
    var P = new Pak(k), g = '#ffd52e', d = '#e2a90f', V = new Vorm(), Q = kap(k, { ruim: 0.014, top: 0.030, achter: 0.026 }), br = '#5a3a17', i; function lijn(a) { return Math.abs(((a / (2 * PI) * 5 + 10.5) % 1) - 0.5) < 0.030; }
    onesie(P, { lijf: g, boord: d, bol: 0.020, hand: '#fbfaf5', kleur: function (u, v) { return lijn(u * 2 * PI) ? kl(d) : null; } });
    Q.net(V, g); Q.boord(V, 0.0066, d);
    /* de punt van de banaan: gebogen naar achter, met een bruin steeltje */
    var t0 = v3(0, Q.c.y + 0.078, Q.c.z - 0.006), C = new T.CatmullRomCurve3([t0, v3(0, k.kop.top + 0.045, Q.c.z - 0.002), v3(0, k.kop.top + 0.115, Q.c.z - 0.016), v3(0, k.kop.top + 0.175, Q.c.z - 0.052), v3(0, k.kop.top + 0.212, Q.c.z - 0.092)], false, 'centripetal'), r0 = Math.abs(k.kop.oor.uit[0]) + 0.004;
    V.net(60, 34, function (u, v) { var c = C.getPoint(v), t = C.getTangent(v), Y = new T.Vector3().crossVectors(t, v3(1, 0, 0)).normalize(), a = u * 2 * PI, r = (v < 0.86 ? 0.0165 + (r0 - 0.0165) * Math.pow(1 - v / 0.86, 0.70) * (1 - 0.10 * Math.sin(v / 0.86 * PI)) : 0.0165 - 0.0015 * Math.sin((v - 0.86) / 0.14 * PI)) * (1 + 0.035 * Math.pow(Math.abs(Math.cos(a * 2.5)), 6)); if (v > 0.995) r = 0.0001; return c.add(v3(Math.sin(a) * r, 0, 0)).addScaledVector(Y, Math.cos(a) * -r * (1 + 0.10 * (1 - v))); }, function (u, v) { return v > 0.93 ? kl(br) : v > 0.80 ? kl('#c9c23a').lerp(kl(br), klem((v - 0.88) / 0.05, 0, 1)) : v > 0.6 ? kl(g).lerp(kl('#d9cf3a'), (v - 0.6) / 0.2) : lijn(u * 2 * PI) ? kl(d) : kl(g); });
    P.star(V, 'stof', 'Head');
    /* sticker met een lachje */
    var M = P.M, vs = M.rij(k.bot.LeftArm.y - 0.17), Z = new Vorm(), L = new Vorm(); function st(x, y, m) { return M.op(0.062 + x, vs + y, P.dik(0.062 + x, vs + y) + m); } Z.net(32, 4, function (u, v) { return st(Math.sin(u * 2 * PI) * 0.031 * v, Math.cos(u * 2 * PI) * 1.25 * v, 0.0022); }, function (u, v) { return v > 0.85 ? kl('#ffffff') : kl('#2467d8'); }); var l = []; for (i = 0; i <= 10; i++) { var a = (i / 10 - 0.5) * 2.2; l.push(st(Math.sin(a) * 0.0145, -Math.cos(a) * 0.62 + 0.10, 0.0032)); } L.buis(l, 0.0014, kl('#ffffff'), false, 24); [-1, 1].forEach(function (s) { L.bol(st(s * 0.0075, 0.34, 0.0026), 0.0025, kl('#ffffff'), 1, 1.3, 0.6, 8); }); P.lijf(Z, 'lak'); P.lijf(L, 'lak'); return P.klaar();
  },
  haai: function (k) {
    var P = new Pak(k), g = '#5f86a6', d = '#4a6d8b', w = '#f3f6f8', V = new Vorm(), Q = kap(k, { top: 0.028 }), L = new Vorm(), G = new Vorm(), i;
    onesie(P, { lijf: g, boord: d, bol: 0.018, buik: { k: w, br: 0.165 } });
    Q.net(V, function (a, th) { var d0 = Q.dir(a, th); return d0.y < -0.30 && d0.z > -0.45 ? kl(w) : kl(g); });
    /* snuit over het voorhoofd */
    var p0 = Q.c.clone().add(v3(0, 0.074, 0.020)), ax = Math.abs(k.kop.oor.uit[0]) * 0.94; V.net(44, 22, function (u, v) { var a = u * 2 * PI, s = Math.pow(1 - v * v, 0.55), y = Math.cos(a), lz = 0.150 * v; return p0.clone().add(v3(Math.sin(a) * ax * s * (1 - 0.18 * v), y * (y > 0 ? 0.056 : 0.026) * s + 0.006 * v, lz)); }, function (u) { return Math.cos(u * 2 * PI) < -0.45 ? kl(w) : kl(g); }, true);
    Q.boord(V, 0.0085, '#d8596b', 0.0015);
    /* tanden rond het gezicht: boven naar beneden, onder naar boven */
    for (i = -7; i <= 7; i++) { var a = i * 0.155, p = Q.op(a, Q.open(a) - 0.045, 0.0035), n = Q.op(a, Q.open(a) - 0.25, 0.006).sub(p); vin(L, p, n.normalize(), v3(Math.cos(a), -Math.sin(a), 0), i % 2 ? 0.017 : 0.022, 0.0078, 0.0030, '#ffffff'); } for (i = -5; i <= 5; i++) { a = PI + i * 0.17; p = Q.op(a, Q.open(a) - 0.04, 0.0035); n = Q.op(a, Q.open(a) - 0.22, 0.007).sub(p); vin(L, p, n.normalize(), v3(Math.cos(a), -Math.sin(a), 0), i % 2 ? 0.012 : 0.016, 0.0070, 0.0028, '#ffffff'); }
    [-1, 1].forEach(function (s) { var e = p0.clone().add(v3(s * ax * 0.93, 0.020, 0.052)); L.bol(e, 0.0125, kl('#0e1116'), 0.6, 1, 1, 16); L.bol(e.clone().add(v3(s * 0.0062, 0.0045, 0.005)), 0.0026, kl('#ffffff'), 1, 1, 1, 8); L.bol(p0.clone().add(v3(s * 0.020, 0.030, 0.134)), 0.0030, kl('#2f4a62'), 1, 0.7, 1, 8); for (var j = 0; j < 3; j++) { var l = []; for (var q = 0; q <= 6; q++) l.push(Q.op(s * (1.42 + q * 0.09), 1.48 + j * 0.13 + 0.012 * Math.sin(q / 6 * PI), 0.0012)); G.buis(l, 0.0018, kl('#32506a'), false, 12); } });
    P.star(V, 'stof', 'Head'); P.star(G, 'stof', 'Head'); P.star(L, 'lak', 'Head');
    /* rugvin, staart en vinnen aan de armen */
    var R = new Vorm(), vr = P.M.v1 - 3, rp = P.M.op(0.5, vr, -0.004); vin(R, rp, v3(0, 0.55, -1), v3(0, 1, 0.55), 0.150, 0.082, 0.013, g, -0.075, d); P.star(R, 'stof', 'Spine2');
    var X = new Vorm(), h = P.M.op(0.5, P.M.v0 + 1, -0.03), C = slurf(X, [h, h.clone().add(v3(0, -0.030, -0.09)), h.clone().add(v3(0, -0.085, -0.19)), h.clone().add(v3(0, -0.115, -0.29))], function (t) { return 0.070 * Math.pow(1 - t, 0.75) + 0.012; }, function (u, v) { return Math.sin(u * 2 * PI) > 0.45 ? kl(g) : kl(g); }), e0 = C.getPoint(0.94); vin(X, e0, v3(0, 1, -0.75), v3(0, 0.75, 1), 0.165, 0.040, 0.010, g, 0, d); vin(X, e0, v3(0, -0.9, -0.7), v3(0, -0.7, 0.9), 0.115, 0.034, 0.010, g, 0, d); P.star(X, 'stof', 'Hips'); return P.klaar();
  },
  dino: function (k) {
    var P = new Pak(k), g = '#3fa66a', d = '#2f8453', o = '#ff8f2b', V = new Vorm(), Q = kap(k, { top: 0.026 }), L = new Vorm(), i, a; function vlek(a, b) { for (var i = 0; i < 12; i++) if (Math.hypot(a - ruis(i, 1), (b - ruis(i, 2)) * 1.2) < 0.045 + 0.03 * ruis(i, 3)) return true; return false; }
    onesie(P, { lijf: g, boord: d, bol: 0.026, buik: { k: '#ffe9a8', streep: '#eec877', br: 0.155 }, kleur: function (u, v, M) { return vlek(u, v / M.n) && Math.abs(u - 0.5) < 0.36 ? kl(d) : null; } });
    Q.net(V, function (a, th) { return vlek(((a / (2 * PI)) + 1) % 1, th / PI) ? kl(d) : kl(g); });
    var p0 = Q.c.clone().add(v3(0, 0.072, 0.022)), ax = Math.abs(k.kop.oor.uit[0]) * 0.86; V.net(44, 22, function (u, v) { var a = u * 2 * PI, y = Math.cos(a), s = Math.pow(1 - Math.pow(v, 5), 0.5), kn = 1 - 0.16 * Math.sin(Math.min(1, v * 1.4) * PI); return p0.clone().add(v3(Math.sin(a) * ax * s * kn, y * (y > 0 ? 0.044 + 0.010 * v : 0.026) * s + 0.004 * v, 0.148 * v)); }, function (u, v) { return Math.cos(u * 2 * PI) < -0.5 ? kl('#ffe9a8') : kl(g); }, true); Q.boord(V, 0.0072, '#ffe9a8', 0.0012);
    for (i = -6; i <= 6; i++) { a = i * 0.17; var p = Q.op(a, Q.open(a) - 0.04, 0.0035), n = Q.op(a, Q.open(a) - 0.24, 0.006).sub(p); if (i % 2 === 0) vin(L, p, n.normalize(), v3(Math.cos(a), -Math.sin(a), 0), 0.014, 0.0062, 0.0030, '#ffffff'); }
    [-1, 1].forEach(function (s) { var e = p0.clone().add(v3(s * 0.043, 0.050, 0.030)), nn = v3(s * 0.45, 0.15, 1); V.net(26, 12, function (u, v) { var a = u * 2 * PI, q = v * 1.62, z = v3(s * -0.1, 0.62, -1).normalize(), x = new T.Vector3().crossVectors(v3(0, 1, 0), z).normalize(), y = new T.Vector3().crossVectors(z, x); return e.clone().addScaledVector(z, Math.cos(q) * 0.0275).addScaledVector(x, Math.cos(a) * Math.sin(q) * 0.0275).addScaledVector(y, Math.sin(a) * Math.sin(q) * 0.0275); }, kl(g)); oogbal(P, e, nn, 0.0255, { wit: '#fff7d2' }); V.bol(p0.clone().add(v3(s * 0.024, 0.047, 0.128)), 0.0088, kl(g), 1, 0.9, 1, 10); L.bol(p0.clone().add(v3(s * 0.025, 0.050, 0.1355)), 0.0040, kl('#1f5a38'), 1, 1, 0.6, 8); });
    /* stekels van het voorhoofd tot het puntje van de staart */
    for (i = 0; i < 5; i++) { var th = 1.06 + i * 0.36, sp = Q.op(0, th, -0.006), sn = Q.nm(0, th); vin(V, sp, sn, v3(0, sn.z, -sn.y), 0.036 + 0.010 * Math.sin(i / 4 * PI), 0.020, 0.0095, o, 0.012, '#ffc257'); } P.star(V, 'stof', 'Head'); P.star(L, 'lak', 'Head');
    var stk = {}; rug(P, 7, function (p, n, bot, i, q) { var W = stk[bot] || (stk[bot] = new Vorm()); vin(W, p.clone().addScaledVector(n, -0.006), n, q, 0.054 + 0.018 * Math.sin(i / 6 * PI), 0.034, 0.013, o, -0.008, '#ffc257'); }); Object.keys(stk).forEach(function (b) { P.star(stk[b], 'stof', b); });
    var X = new Vorm(), h = P.M.op(0.5, P.M.v0 + 1, -0.05), C = slurf(X, [h, h.clone().add(v3(0, -0.045, -0.12)), h.clone().add(v3(0.01, -0.150, -0.24)), h.clone().add(v3(0.05, -0.200, -0.37)), h.clone().add(v3(0.11, -0.165, -0.47))], function (t) { return 0.098 * Math.pow(1 - t, 0.85) + 0.004; }, function (u, v) { return Math.sin(u * 2 * PI) < -0.55 ? kl('#ffe9a8') : kl(g); }, 36); for (i = 0; i < 6; i++) { var t = 0.12 + i * 0.15, c = C.getPoint(t), tg = C.getTangent(t), up = v3(0, 1, 0).addScaledVector(tg, -tg.y).normalize(), rr = 0.098 * Math.pow(1 - t, 0.85); vin(X, c.addScaledVector(up, rr - 0.005), up, tg, 0.036 * (1 - t * 0.5), 0.022 * (1 - t * 0.45), 0.010 * (1 - t * 0.4), o, 0.008, '#ffc257'); } P.star(X, 'stof', 'Hips'); tenen(P, '#fff3d0', 3, 0.0095, 0.026); return P.klaar();
  },
  eenhoorn: function (k) {
    var P = new Pak(k), w = '#fbf7fb', RB = ['#ff6fa8', '#ff9f5a', '#ffd84d', '#6fd98a', '#5ab8ff', '#a47bff'], V = new Vorm(), Q = kap(k), G = new Vorm(), i;
    onesie(P, { lijf: w, boord: '#ffc3dd', bol: 0.020, buik: { k: '#ffd9e8' } });
    /* een regenboog met twee wolkjes op de buik */
    var Rb = new Vorm(), vb = P.M.rij(k.bot.LeftArm.y - 0.30); function bg(a, r, m) { var x = Math.sin(a) * r / 1.07, y = vb + Math.cos(a) * r / 0.0202; return P.M.op(x, y, P.dik(x, y) + m); } Rb.net(40, 23, function (u, v) { return bg((u - 0.5) * 2.9, 0.038 + 0.054 * v, 0.0046 + 0.0022 * Math.sin(v * PI)); }, function (u, v) { return kl(RB[5 - Math.min(5, Math.floor(v * 5.999))]); }); [-1, 1].forEach(function (s) { [[0, 0, 0.0185], [-0.020, -0.004, 0.0135], [0.020, -0.004, 0.0140]].forEach(function (q) { var c = bg(s * 1.45, 0.065, 0.004).add(v3(q[0], q[1] - 0.004, 0)); Rb.bol(c, q[2], kl('#ffffff'), 1, 0.85, 0.5, 14); }); }); P.lijf(Rb, 'stof');
    Q.net(V, w); Q.boord(V, 0.0064, '#ffc3dd');
    /* gouden hoorn met een draai */
    var hp = Q.op(0, 0.98, -0.010), hn = v3(0, 0.80, 0.62).normalize(), X = v3(1, 0, 0), Y = new T.Vector3().crossVectors(hn, X), HL = 0.135; G.net(28, 60, function (u, v) { var a = u * 2 * PI, r = 0.0165 * (1 - v) + 0.0006; r *= 1 + 0.16 * Math.cos(a - v * 26); return hp.clone().addScaledVector(hn, HL * v).addScaledVector(X, Math.cos(a) * r).addScaledVector(Y, Math.sin(a) * r); }, function (u, v) { return kl('#ffc23a').lerp(kl('#fff1b8'), v * 0.8); });
    [-1, 1].forEach(function (s) { var e = Q.op(s * 0.62, 1.38, -0.008), n = Q.nm(s * 0.62, 1.38).add(v3(0, 0.75, 0.15)); vin(V, e, n, v3(1, 0, 0.35), 0.056, 0.0185, 0.0090, w, s * 0.006); vin(V, e.clone().add(v3(0, 0.004, 0.0062)), n, v3(1, 0, 0.35), 0.040, 0.0110, 0.0052, '#ffb3d1', s * 0.004); /* dichte oogjes met wimpers */ var l = [], j; for (j = 0; j <= 8; j++) { var f = j / 8 * 2 - 1; l.push(Q.op(s * (0.50 + f * 0.17), 0.985 + 0.045 * (1 - f * f), 0.0022)); } V.buis(l, 0.0020, kl('#4a3558'), false, 20); for (j = 0; j < 3; j++) { var q = l[2 + j * 2]; V.buis([q, q.clone().add(v3(s * 0.004 * (j - 0.4), -0.0065, 0.0045))], 0.0011, kl('#4a3558'), false, 4); } });
    /* manen: krullen in regenboogkleuren van het voorhoofd tot in de nek */
    for (i = 0; i < 15; i++) { var th = 1.02 + i * 0.135, s2 = i % 2 ? 1 : -1, c = Q.op(s2 * 0.11, th, 0.010), n2 = Q.nm(0, th); V.net(16, 10, function (u, v) { var a = u * 2 * PI, e = (v - 0.5) * PI, q = 0.0245 - 0.004 * Math.abs(i - 6) / 8; return c.clone().addScaledVector(n2, Math.sin(e) * q * 0.85).addScaledVector(v3(0, n2.z, -n2.y), Math.cos(a) * Math.cos(e) * q).add(v3(Math.sin(a) * Math.cos(e) * q * 0.95, 0, 0)); }, kl(RB[i % 6])); }
    P.star(V, 'stof', 'Head'); P.star(G, 'goudzacht', 'Head');
    var Z = new Vorm(), h = P.M.op(0.5, P.M.v0 + 2.5, -0.004); for (i = 0; i < 9; i++) { var x = (i - 4) * 0.011, z = ruis(i, 21); slurf(Z, [h.clone().add(v3(x * 0.5, 0, 0.01)), h.clone().add(v3(x * 1.6, 0.030, -0.055 - z * 0.02)), h.clone().add(v3(x * 3.0, -0.060, -0.115 - z * 0.03)), h.clone().add(v3(x * 2.8 + 0.01, -0.200, -0.105 - z * 0.03)), h.clone().add(v3(x * 3.6, -0.315 + z * 0.05, -0.150))], function (t) { return 0.0155 * Math.pow(Math.sin(klem(t * 0.93 + 0.07, 0, 1) * PI), 0.55) + 0.001; }, RB[i % 6], 26); } P.star(Z, 'stof', 'Hips');
    P.F.push([[[hp.clone().addScaledVector(hn, HL), 0.050], [hp.clone().addScaledVector(hn, HL * 0.55).add(v3(0.010, 0, 0.012)), 0.032]], 'Head']); return P.klaar();
  },
  superheld: function (k) {
    var P = new Pak(k), A = '#7645d8', B = '#ffc21f', M = P.M, S = k.bot.LeftArm, K = k.kop, G = new Vorm(), vb = M.rij(k.hem + 0.075), i;
    onesie(P, { lijf: A, strak: 1, stof: 'satijn', m: 0.0035, hals: false, lang: 0.62, hand: B, handVan: 0.52, beenTot: 0.0, beenkl: function (v) { return v > 0.70 ? kl(B) : v < 0.125 ? kl('#3a1f96') : null; }, bring: function (v) { return 0.005 * trap(0.70, 0.71, v) + 0.004 * trap(0.72, 0.70, v) * trap(0.68, 0.70, v); }, kleur: function (u, v) { return v < vb - 0.4 ? kl('#3a1f96') : null; } });
    /* hals: dicht tegen de huid */
    P.vel(snijd(k, k.huid, [function (x, y, z) { return y - S.y + 0.02 - 0.05 * trap(0.09, 0.02, Math.abs(x)); }, function (x, y, z) { return k.bot.Neck.y + 0.028 - y + (z - k.bot.Neck.z) * -0.15; }, function (x) { return S.x * 0.75 - Math.abs(x); }], function () { return 0.0022; }), 'satijn', eenKleur(A));
    /* masker: uit de huid van het gezicht gesneden, met gaten voor de ogen */
    var ox = Math.abs(K.oog.x); P.vel(snijd(k, k.huid, [function (x, y, z) { var a = Math.abs(x); return 1 - Math.pow(a / 0.074, 4) - Math.pow(Math.abs(y - K.oy - 0.002 - a * 0.14) / (0.0265 - 0.010 * Math.exp(-a * a / 0.00018)), 2.4); }, function (x, y, z) { return z - K.oog.z + 0.045; }, function (x, y) { var a = Math.abs(x) - ox; return Math.hypot(a / 0.0185, (y - K.oy - a * 0.14) / 0.0105) - 1; }], function () { return 0.0022; }), 'satijn', eenKleur('#2a1573'));
    /* gordel, gesp en ster op de borst */
    var W = new Vorm(); W.net(96, 6, function (u, v) { return M.op(u, vb + (v - 0.5) * 1.75, 0.0050 + 0.0052 * Math.sqrt(Math.max(0, 1 - Math.pow(v * 2 - 1, 4)))); }, kl(B)); P.lijf(W, 'satijn');
    function ster(vv, u0, r, m, d) { var c = M.op(u0, vv, m), n = M.op(u0, vv, m + 0.01).sub(c).normalize(), up = v3(0, 1, 0).addScaledVector(n, -n.y).normalize(), X = new T.Vector3().crossVectors(up, n), w = kl('#ffffff'), p = []; for (var i = 0; i < 10; i++) { var a = i / 10 * 2 * PI, q = r * (i % 2 ? 0.46 : 1); p.push(c.clone().addScaledVector(X, Math.sin(a) * q).addScaledVector(up, Math.cos(a) * q)); } var t = c.clone().addScaledVector(n, d); for (i = 0; i < 10; i++) G.drie(t, p[(i + 1) % 10], p[i], w); }
    var vs = M.rij(S.y - 0.115), D = new Vorm(); D.net(48, 6, function (u, v) { var a = u * 2 * PI; return M.op(Math.sin(a) * 0.068 * v, vs + Math.cos(a) * 3.0 * v, 0.0062 - 0.002 * Math.pow(v, 8)); }, function (u, v) { return v > 0.86 ? kl(B) : kl('#3a1f96'); }); P.lijf(D, 'satijn'); ster(vs, 0, 0.041, 0.0075, 0.013); P.lijf(G, 'goudvlak'); G = new Vorm(); G.bol(M.op(0, vb, 0.0085), 0.021, kl('#ffe08a'), 1.15, 0.95, 0.35, 24); P.star(G, 'goudzacht', 'Hips');
    P.mantel = { kleur: '#e08a00', voering: '#b8201c' };
    /* twee gouden knopen houden de mantel vast */
    var Kn = new Vorm(); [-1, 1].forEach(function (s) { Kn.bol(mantelPunt(k, s), 0.0165, kl('#ffe08a'), 1, 1, 0.7, 18); }); P.lijf(Kn, 'goudzacht'); return P.klaar();
  },
  /* versie 271: nog zeven eigen personages. Een bestaande held uit een film, spel of merk mag niet (auteursrecht). De spinnenheld is weg sinds versie 272 (vraag van Victor) */
  bij: function (k) {
    var P = new Pak(k), g = '#ffc52b', z = '#26221f', V = new Vorm(), L = new Vorm(), W = new Vorm(), Q = kap(k), M = P.M, i;
    onesie(P, { lijf: g, mouw: z, been: z, boord: '#ffd766', bol: 0.032, kleur: function (u, v) { return v > 3 && v < M.v1 - 1.5 && Math.floor((v - 3) / 3.7) % 2 === 0 ? kl(z) : null; } });
    Q.net(V, function (a, th) { return th > 1.62 && th < 2.06 || th > 2.5 ? kl(z) : kl(g); }); Q.boord(V, 0.0070, z);
    /* een kraag van zachte bolletjes */
    var nk = k.bot.Neck, C = new Vorm(); for (i = 0; i < 90; i++) { var a = i * 2.39996, y = (i % 3) - 1, r = 0.104 + 0.012 * ruis(i, 3) - 0.008 * Math.abs(y); C.bol(v3(Math.sin(a) * r * 1.15, nk.y - 0.012 + 0.020 * y - 0.030 * Math.cos(a), nk.z + 0.012 + Math.cos(a) * r), 0.027 + 0.007 * ruis(i, 5), kl(i % 2 ? "#fffdf6" : "#fff4d8"), 1, 0.92, 1, 9); } P.star(C, "stof", "Spine2");
    [-1, 1].forEach(function (s) {
      /* voelsprieten */
      var b = Q.op(s * 0.30, 1.12, -0.004), e = b.clone().add(v3(s * 0.050, 0.092, 0.036)); V.buis([b, b.clone().add(v3(s * 0.010, 0.050, 0.004)), e], 0.0034, kl(z), false, 24); V.bol(e, 0.0145, kl(z), 1, 1, 1, 16);
      oogbal(P, voor(Q, s * 0.34, 0.90, -0.003), v3(s * 0.36, 0.48, 1), 0.0175);
      /* twee vleugels aan elke kant, met nerven */
      [[0.370, 0.118, 0.62, 0.030], [0.270, 0.086, -0.16, -0.075]].forEach(function (q) {
        var p = M.op(0.5 - s * 0.045, M.rij(k.bot.LeftArm.y - 0.10 + q[3]), 0.012), d = v3(s * Math.cos(q[2]), Math.sin(q[2]), -0.30).normalize(), o = v3(-s * Math.sin(q[2]), Math.cos(q[2]), 0), n = new T.Vector3().crossVectors(d, o).normalize(), wt = kl('#eaf6ff'), rd = kl('#ffffff');
        function pt(x, y, m) { return p.clone().addScaledVector(d, q[0] * x).addScaledVector(o, y).addScaledVector(n, m + 0.020 * Math.sin(x * PI) * 0.6); } function br(x) { return q[1] * Math.pow(Math.max(0, x), 0.55) * Math.pow(Math.max(0, 1 - x), 0.36) * 1.28; }
        W.net(18, 14, function (u, v) { var x = u, y = (v * 2 - 1) * br(x); return pt(x, y, 0.0016); }, function (u, v) { return Math.abs(v * 2 - 1) > 0.86 ? rd : wt; });
        var l = [], j; for (j = 0; j <= 40; j++) { var t = j / 20, x = t < 1 ? t : 2 - t; l.push(pt(x, (t < 1 ? 1 : -1) * br(x), 0)); } L.buis(l, 0.0026, kl('#cfe4f2'), false, 80); [-0.5, 0, 0.5].forEach(function (y0) { l = []; for (j = 1; j <= 9; j++) l.push(pt(j / 10, y0 * br(j / 10), 0.002)); L.buis(l, 0.0014, kl('#cfe4f2'), false, 18); });
      });
    });
    P.star(V, 'stof', 'Head'); P.star(W, 'vleugel', 'Spine2'); P.star(L, 'lak', 'Spine2');
    var X = new Vorm(), h = M.op(0.5, M.v0 + 0.6, -0.030); vin(X, h, v3(0, -0.30, -1), v3(1, 0, 0), 0.150, 0.052, 0.052, z, -0.010, '#4a4440'); P.star(X, 'stof', 'Hips'); return P.klaar();
  },
  panda: function (k) {
    var P = new Pak(k), w = '#f7f5f0', z = '#232428', V = new Vorm(), L = new Vorm(), G = new Vorm(), Q = kap(k, { top: 0.026 }), M = P.M;
    onesie(P, { lijf: w, mouw: z, been: z, boord: '#3b3d43', bol: 0.038, hals: z, kleur: function (u, v) { return v > M.v1 - 3.2 ? kl(z) : null; } });
    Q.net(V, w); Q.boord(V, 0.0066, '#ffffff');
    [-1, 1].forEach(function (s) {
      var e = Q.op(s * 0.74, 1.56, 0.012), n = Q.nm(s * 0.74, 1.56); V.bol(e, 0.036, kl(z), 1, 1, 0.62, 22); V.bol(e.clone().add(v3(0, -0.002, 0.0145)), 0.022, kl('#4a4c54'), 1, 1, 0.50, 16);
      plak(V, function (x, y, m) { return voor(Q, x, y, m); }, s * 0.340, 0.88, 0.165, 0.205, 0.006, z, 2.2, s * 0.55); oogbal(P, voor(Q, s * 0.318, 0.895, -0.006), v3(s * 0.32, 0.46, 1), 0.0175);
    });
    /* snuitje op de rand van de kap */
    var p = voor(Q, 0, 0.700, 0.002); V.bol(p, 0.031, kl('#ffffff'), 1.25, 0.72, 0.80, 22); L.bol(p.clone().add(v3(0, 0.007, 0.0235)), 0.0100, kl('#17181b'), 1.35, 0.85, 0.75, 14); P.star(V, 'stof', 'Head'); P.star(L, 'lak', 'Head');
    var t = new Vorm(); t.bol(M.op(0.5, M.v0 + 2.2, 0.030), 0.046, kl(w), 1, 1, 0.9, 20); P.star(t, 'stof', 'Hips');
    /* een takje bamboe in de borstzak */
    var vz = M.rij(k.bot.LeftArm.y - 0.175); function zak(x, y, m) { return M.op(x, vz + y, P.dik(x, vz + y) + m); } plak(G, zak, 0.105, 0, 0.052, 2.0, 0.006, '#e6e2d8', 7); P.lijf(G, 'stof'); var B = new Vorm(), b0 = zak(0.105, 0.6, 0.007), up = v3(0.012, 1, 0.05).normalize(); B.net(14, 24, function (u, v) { var a = u * 2 * PI, kn = Math.exp(-Math.pow(((v * 3.2) % 1 - 0.5) / 0.05, 2)); return b0.clone().addScaledVector(up, v * 0.085).add(v3(Math.cos(a) * (0.0058 + 0.0014 * kn), 0, Math.sin(a) * (0.0058 + 0.0014 * kn))); }, kl('#7fbf4a')); [[0.050, 1, 0.5], [0.066, -1, 0.9], [0.083, 1, 1.2], [0.084, -0.4, 1.4]].forEach(function (q) { vin(B, b0.clone().addScaledVector(up, q[0]), v3(q[1], q[2], 0.25), v3(0.2, -0.4 * q[1], 0.6), 0.048, 0.0078, 0.0016, '#4f9a35', 0, '#8fce5a'); }); P.lijf(B, 'lak'); return P.klaar();
  },
  ninja: function (k) {
    var P = new Pak(k), z = '#2b3150', d = '#1c2036', r = '#e0342f', gr = '#8e94a8', V = new Vorm(), R = new Vorm(), M = P.M, K = k.kop, i, S = k.bot.LeftArm;
    onesie(P, { lijf: z, boord: d, m: 0.007, mouwkl: function (t) { return t > 1.12 && t < 1.90 ? kl(Math.floor((t - 1.12) * 13) % 2 ? gr : '#a7adbf') : null; }, mring: function (t) { return -0.0035 * trap(1.08, 1.14, t) + 0.0016 * Math.abs(Math.sin(t * 13 * PI)) * trap(1.12, 1.16, t) * trap(1.92, 1.88, t); }, beenkl: function (v) { return v > 0.66 && v < 0.94 ? kl(Math.floor(v * 36) % 2 ? gr : '#a7adbf') : v >= 0.94 ? kl(d) : null; }, bring: function (v) { return -0.006 * trap(0.60, 0.68, v) + 0.0018 * Math.abs(Math.sin(v * 36 * PI)) * trap(0.66, 0.68, v) * trap(0.95, 0.93, v); } });
    /* kap met enkel een spleet voor de ogen */
    var Q = kap(k, { ruim: 0.006, top: 0.012, achter: 0.010, open: function (a) { var s = Math.sin(a), c = Math.cos(a); return 1 / Math.sqrt(Math.pow(s / 0.92, 2) + Math.pow(c / (c > 0 ? 0.30 : 0.24), 2)); } });
    Q.net(V, z); Q.boord(V, 0.0040, d, 0.0012); [0.62, 0.86].forEach(function (y, j) { var l = []; for (i = -10; i <= 10; i++) l.push(voor(Q, i * 0.085, -y + 0.10 * Math.pow(i / 10, 2) + (j ? 0.05 : 0) * i / 10, 0.0010)); V.buis(l, 0.0024, kl(d), false, 60); }); P.star(V, 'stof', 'Head');
    kin(P, z);
    /* rode band met een knoop en twee linten achteraan */
    var hb = 0.052; function band(a, y, m) { var q = v3(Math.sin(a), 0, Math.cos(a)); q.y = (K.oy + hb + 0.012 * Math.cos(a) + y - Q.c.y) / 0.098; q.normalize(); return Q.c.clone().addScaledVector(q, Q.r(q) + m); } R.net(96, 6, function (u, v) { return band(u * 2 * PI, (v - 0.5) * 0.036, 0.0022 + 0.0028 * Math.sqrt(Math.max(0, 1 - Math.pow(v * 2 - 1, 4)))); }, kl(r)); var kn = band(PI, 0, 0.010); R.bol(kn, 0.0155, kl('#c42823'), 1.3, 0.95, 0.85, 14); [[-1, 0.19, 0.3], [1, 0.235, 1.4]].forEach(function (q) { R.net(6, 24, function (u, v) { return kn.clone().add(v3(q[0] * (0.006 + 0.050 * v) + (u - 0.5) * 0.030, -q[1] * v + 0.010 * Math.sin(v * 5 + q[2]), -0.012 - 0.055 * Math.sin(v * 2.2) - 0.007 * Math.sin(v * 9 + q[2]))); }, function (u, v) { return kl(r).lerp(kl('#a81f1c'), v * 0.6); }); }); P.star(R, 'satijn', 'Head');
    /* gekruiste jas, sjerp en linten aan de heup */
    var J = new Vorm(), vb = M.rij(k.hem + 0.085), vt = M.v1 + 5; [[1, 0.0066], [-1, 0.0030]].forEach(function (q) { var s = q[0]; J.net(6, 40, function (u, v) { var x = s * (0.150 - 0.235 * v), y = vt + (vb - vt) * v; x += (u - 0.5) * 0.050; return M.op(x, y, P.dik(x, y) + q[1] + 0.0022 * Math.sin(u * PI)); }, function (u) { return u < 0.18 || u > 0.82 ? kl(gr) : kl(d); }); }); P.lijf(J, 'stof');
    var G = new Vorm(); riem(P, G, vb, 3.4, 0.0062, function (u, v) { return Math.abs(v - 0.5) < 0.05 || Math.abs(v - 0.24) < 0.04 || Math.abs(v - 0.76) < 0.04 ? kl('#b52521') : kl(r); }); P.lijf(G, 'satijn'); var H = new Vorm(), kp = M.op(0.13, vb, P.dik(0.13, vb) + 0.012); H.bol(kp, 0.021, kl('#c42823'), 1, 1.1, 0.7, 16); [[-0.010, 0.20, 0.2], [0.020, 0.16, 1.3]].forEach(function (q) { H.net(6, 18, function (u, v) { return kp.clone().add(v3(q[0] * (0.4 + v) + (u - 0.5) * (0.026 + 0.012 * v) + 0.030 * v, -q[1] * v, 0.010 + 0.016 * Math.sin(v * 3 + q[2]))); }, function (u, v) { return kl(r).lerp(kl('#a81f1c'), v * 0.6); }); }); P.star(H, 'satijn', 'Hips'); return P.klaar();
  },
  skelet: function (k) {
    var P = new Pak(k), z = '#1b1c22', b = '#f3efe0', V = new Vorm(), B = new Vorm(), M = P.M, K = k.kop, S = k.bot.LeftArm, i, ox = Math.abs(K.oog.x);
    onesie(P, { lijf: z, strak: 1, m: 0.0050, hand: b, handVan: 0.93, vinger: 1, hals: z });
    /* een doodshoofd als kap: twee oogkassen, daaronder is het gezicht zwart */
    var x0, R0 = 0.300, Q = kap(k, { ruim: 0.006, top: 0.014, achter: 0.010, open: function (a) { var c = Math.cos(a), s = Math.abs(Math.sin(a)), x = 0.29; return x * s + Math.sqrt(R0 * R0 - x * x * c * c); } });
    Q.net(V, function (a, th) { var d = Q.dir(a, th); return d.y < -0.80 || d.y < -0.35 && d.z < -0.1 ? kl(z) : kl(b); }); Q.boord(V, 0.0052, '#d9d2ba', 0.0006); function f(x, y, m) { return voor(Q, x, y, m); }
    [-1, 1].forEach(function (s) { plak(V, f, s * 0.080, -0.275, 0.050, 0.078, 0.0016, z, 2, s * 0.35); plak(V, f, s * 0.70, -0.46, 0.10, 0.17, 0.0012, '#b9b197', 2, s * 0.5); }); kin(P, b, 'ivoor');
    plak(V, f, 0, -0.565, 0.41, 0.136, 0.0014, z, 5); for (i = -4; i <= 4; i++) { plak(V, f, i * 0.088, -0.505, 0.038, 0.055, 0.0062, '#fffdf2', 5); plak(V, f, i * 0.085, -0.628, 0.036, 0.052, 0.0062, '#fffdf2', 5); } P.star(V, 'ivoor', 'Head');
    P.vel(snijd(k, k.huid, [function (x, y, w) { return 1 - Math.pow(Math.abs(x) / 0.085, 4) - Math.pow(Math.abs(y - K.oy) / 0.050, 4); }, function (x, y, w) { return w - K.oog.z + 0.055; }, function (x, y) { var a = Math.abs(x) - ox; return Math.hypot(a / 0.0180, (y - K.oy - a * 0.10) / 0.0100) - 1; }], function () { return 0.0018; }), 'stof', eenKleur('#121318'));
    /* ribben, borstbeen, sleutelbeen, wervels en bekken */
    function lijf(u, v, m) { return M.op(u, v, P.dik(u, v) + m); } var vt = M.rij(S.y - 0.055), vo = M.rij(S.y - 0.30), hr = (vt - vo) / 5.2;
    botje(B, function (t, x, m) { return lijf(x / 0.80, vt + 1.4 - t * hr * 4.0, m); }, 0, 1, 0.017, 0.0095, b, 0.85);
    [-1, 1].forEach(function (s) { for (i = 0; i < 6; i++) { var len = [0.150, 0.180, 0.195, 0.195, 0.180, 0.150][i]; B.net(6, 26, function (u, v) { var x = u * 2 - 1, e = Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(1, (1 - v) / 0.10), 2))), t = 0.012 + (len + 0.03) * v; return lijf(s * t, vt + 0.4 - i * hr * (i > 4 ? 0.96 : 1) + 1.15 * Math.sin(v * PI * 0.62) - (i > 3 ? 1.3 * (1 - v) * (i - 3) * 0.55 : 0) + x * 0.46 * e, 0.0085 * Math.sqrt(Math.max(0, 1 - x * x)) * (0.4 + 0.6 * e) - 0.0008); }, kl(b)); }
      botje(B, function (t, x, m) { return lijf(s * (0.018 + 0.150 * t), vt + 2.9 + 1.0 * t + x / 0.019, m); }, 0, 1, 0.0085, 0.0085, b, 0.8);
      B.net(26, 8, function (u, v) { var a = u * 2 * PI, q = 0.35 + 0.65 * v, vm = M.rij(k.hem + 0.035); return lijf(s * (0.088 + Math.sin(a) * 0.070 * q), vm + Math.cos(a) * 2.5 * q * (1 - 0.25 * Math.sin(a)) + 0.6 * Math.sin(a), 0.0085 * Math.sin(v * PI)); }, kl(b)); });
    for (i = 0; i < 5; i++) plak(B, lijf, 0, vo - 1.2 - i * 1.32, 0.021, 0.50, 0.0085, b, 3); for (i = 0; i < 11; i++) plak(B, lijf, 0.5, vt + 3 - i * 1.75, 0.022, 0.62, 0.0090, b, 3); P.lijf(B, 'ivoor');
    var A = new Vorm(); [['Left', 1], ['Right', -1]].forEach(function (q) { var z2 = q[0], s = q[1], u0 = s > 0 ? 0.90 : 0.10, m = P.mouw[z2], p = P.pijp[z2], n = p.knie, D = new Vorm(); function am(du) { return function (t, x, h) { return m(t, u0 + du + x / 0.30, h); }; }
      botje(A, am(0), 0.10, 0.93, 0.0150, 0.0100, b); botje(A, am(0.055), 1.07, 1.88, 0.0095, 0.0085, b); botje(A, am(-0.055), 1.07, 1.88, 0.0095, 0.0085, b);
      function lg(du) { return function (t, x, h) { return p(s * 0.02 + du + x / 0.44, t, h); }; } botje(D, lg(0), 0.17, n - 0.045, 0.0220, 0.0120, b); plak(D, function (x, y, h) { return p(s * 0.02 + x, n + y, h); }, 0, 0, 0.056, 0.030, 0.0130, b, 2.4); botje(D, lg(-0.012 * s), n + 0.045, 0.955, 0.0185, 0.0110, b); botje(D, lg(0.075 * s), n + 0.06, 0.955, 0.0080, 0.0080, b); P.zacht(D, 'ivoor', p.w); }); P.lijf(A, 'ivoor'); return P.klaar();
  },
  piraat: function (k) {
    var P = new Pak(k), j = '#26356e', gd = '#ffc83d', M = P.M, K = k.kop, S = k.bot.LeftArm, V = new Vorm(), G = new Vorm(), B = new Vorm(), Z = new Vorm(), W = new Vorm(), i, a, bruin = '#5a3520';
    onesie(P, { lijf: '#f6f1e4', mouw: j, been: '#3a2c2a', boord: '#f6f1e4', hals: false, m: 0.008, handVan: 0.95, kleur: function (u, v) { return v > M.v1 + 9.5 ? null : Math.floor(v / 2.1) % 2 ? kl('#cf3434') : null; }, mring: function (t) { return 0.020 * trap(1.50, 1.56, t) * trap(1.86, 1.84, t); }, mouwkl: function (t) { return t > 1.52 && t < 1.60 ? kl(gd) : t > 1.60 && t < 1.84 ? kl('#c5302f') : null; }, beenkl: function (v) { return v > 0.60 && v < 0.63 ? kl(gd) : v > 0.60 ? kl(bruin) : null; }, bring: function (v) { return 0.017 * trap(0.585, 0.60, v) * trap(0.70, 0.67, v) - 0.004 * trap(0.70, 0.74, v); } });
    /* open jas met gouden rand en knopen */
    var vo = M.rij(k.hem - 0.02), vt = M.v1 + 8.5, u0 = 0.070; function jas(x, v, m) { var y = vo + (vt - vo) * v, w = u0 * (1 + 0.55 * Math.pow(1 - v, 2) - 0.15 * trap(0.86, 1, v)); return M.op(w + (1 - 2 * w) * x, y, P.dik(x, Math.max(y, vo)) + 0.0125 + 0.030 * Math.pow(1 - v, 3) + (m || 0)); }
    V.net(96, 44, function (u, v) { return jas(u, v); }, kl(j)); V.net(96, 44, function (u, v) { return jas(u, v, -0.004); }, kl('#c5302f'), true); P.lijf(V, 'stof'); [0, 1].forEach(function (x) { var l = []; for (i = 0; i <= 26; i++) l.push(jas(x, i / 26, -0.001)); G.buis(l, 0.0052, kl(gd), false, 90); for (i = 0; i < 5; i++) G.bol(jas(x ? 0.945 : 0.055, 0.30 + i * 0.13, 0.002), 0.0095, kl('#ffe08a'), 1, 1, 0.7, 12); }); var l = []; for (i = 0; i <= 60; i++) l.push(jas(i / 60, 0, -0.001)); G.buis(l, 0.0052, kl(gd), false, 160);
    /* epauletten */
    ['Left', 'Right'].forEach(function (z) { var s = z === 'Left' ? 1 : -1, A = k.bot[z + 'Arm'], E = new Vorm(), F = new Vorm(), c = A.clone().add(v3(s * -0.004, 0.056, 0)); E.bol(c, 0.056, kl(gd), 1.05, 0.30, 0.95, 22); for (i = 0; i < 22; i++) { a = (i / 21 - 0.5) * 3.3; var p = c.clone().add(v3(s * Math.cos(a) * 0.056, -0.004, Math.sin(a) * 0.052)); F.buis([p, p.clone().add(v3(s * 0.010 * Math.cos(a), -0.016, Math.sin(a) * 0.006)), p.clone().add(v3(s * 0.009 * Math.cos(a), -0.038, Math.sin(a) * 0.006))], 0.0036, kl('#f0b62e'), false, 6); } P.star(E, 'goudzacht', z + 'Arm'); P.star(F, 'goudzacht', z + 'Arm'); });
    /* riem met grote gesp */
    var vb = M.rij(k.hem + 0.070); riem(P, W, vb, 2.5, 0.0060, '#2a1a12'); P.lijf(W, 'lak'); function gs(x, y, m) { return M.op(x, vb + y, P.dik(x, vb) + 0.0085 + m); } l = []; for (i = 0; i < 40; i++) { var q = super2(i / 40 * 2 * PI, 0.046, 1.75, 6, 0); l.push(gs(q[0], q[1], 0.001)); } G.buis(l, 0.0056, kl('#ffe08a'), true, 80); plak(G, gs, 0.020, 0, 0.026, 0.16, 0.004, '#ffe08a', 4); P.lijf(G, 'goudzacht');
    /* hoofddoek, ooglapje, oorring en steek */
    P.d = HOED.bandana(k, '#c5302f').d; var ox = Math.abs(K.oog.x), oz = K.oog.z, O = new Vorm();
    O.net(30, 8, function (u, v) { var a = u * 2 * PI, x = Math.sin(a) * 0.0235 * v, y = Math.cos(a) * 0.0205 * v - 0.004 * v * Math.abs(Math.sin(a)); return v3(ox + x, K.oy + y + 0.001, oz + 0.021 - 0.009 * v * v - Math.max(0, x) * 0.42); }, kl('#17181c'));
    var R = rand(k, 0.056, 0.012), m0 = 0.012, zw = '#23202a'; [[-1, 0.12], [1, 0.0]].forEach(function (q) { }); P.star(O, 'stof', 'Head');
    /* het koord van het lapje: schuin over het voorhoofd, en boven het oor naar achter */
    var kc = v3(0, K.oy, k.kop.oog.z - 0.075), kh = omhulsel(K.p, kc), ke = v3(ox, K.oy + 0.008, oz + 0.018).sub(kc).normalize(), Ko = new Vorm(); [[-0.92, 0.40], [0.96, 0.20]].forEach(function (q) { var e = v3(q[0], q[1], 0); e.addScaledVector(ke, -e.dot(ke)).normalize(); l = []; for (i = 0; i <= 16; i++) { var f = 0.10 + i / 16 * 1.75, dd = ke.clone().multiplyScalar(Math.cos(f)).addScaledVector(e, Math.sin(f)); l.push(kc.clone().addScaledVector(dd, kh(dd, 0.0012))); } Ko.buis(l, 0.0021, kl('#17181c'), false, 50); }); P.star(Ko, 'stof', 'Head');
    var H = new Vorm(), I = new Vorm(), top = R.op(0, PI / 2, 0.012).sub(R.c).dot(R.U) + 0.022; H.net(72, 14, function (u, v) { var f = u * 2 * PI, a = v * PI / 2, p = R.op(f, 0, m0).sub(R.c).multiplyScalar(Math.pow(Math.cos(a), 0.55) + 0.0001); return R.c.clone().add(p).addScaledVector(R.U, top * Math.sin(a)); }, kl(zw));
    function rd(f, v, m) { var s = Math.pow(0.5 + 0.5 * Math.cos(3 * f), 0.8), L = (0.100 + 0.030 * (1 - s)) * v, op = s * trap(0.12, 0.55, v); return R.op(f, 0, m0).addScaledVector(R.dir(f, 0), L * (1 - 0.86 * op) + 0.012 * s * v + m * op).addScaledVector(R.U, 0.118 * s * Math.pow(v, 1.15) + 0.020 * (1 - s) * v * v - m * (1 - op)); }
    H.net(144, 14, function (u, v) { return rd(u * 2 * PI, v, 0); }, kl(zw)); H.net(144, 14, function (u, v) { return rd(u * 2 * PI, v, 0.0030); }, kl('#2d2a36'), true); l = []; for (i = 0; i < 120; i++) l.push(rd(i / 120 * 2 * PI, 1, 0.0015)); I.buis(l, 0.0048, kl(gd), true, 260); P.star(H, 'stof', 'Head'); P.star(I, 'goudzacht', 'Head');
    /* doodshoofdje met twee gekruiste rackets */
    var c = rd(0, 0.60, 0.0055), up = rd(0, 0.72, 0.0055).sub(rd(0, 0.48, 0.0055)).normalize(), n = new T.Vector3().crossVectors(R.X, up).normalize(), D = new Vorm(), wt = kl('#fbf7ea'), zk = kl(zw); function pt(x, y, z) { return c.clone().addScaledVector(R.X, x).addScaledVector(up, y).addScaledVector(n, z); }
    [-1, 1].forEach(function (s) { var e = pt(s * 0.036, 0.030, 0.003), h = pt(-s * 0.036, -0.026, 0.003), rk = []; D.buis([h, pt(s * 0.016, 0.014, 0.003)], 0.0030, wt, false, 6); for (i = 0; i < 24; i++) { a = i / 24 * 2 * PI; var x = Math.cos(a) * 0.0150, y = Math.sin(a) * 0.0190, d = 0.86 * s; rk.push(e.clone().addScaledVector(R.X, x * Math.cos(d) + y * Math.sin(d)).addScaledVector(up, -x * Math.sin(d) + y * Math.cos(d))); } D.buis(rk, 0.0027, wt, true, 40); });
    D.net(24, 12, function (u, v) { var a = u * 2 * PI, e = v * PI / 2; return pt(Math.cos(a) * Math.sin(e) * 0.0190, 0.006 + Math.sin(a) * Math.sin(e) * 0.0175, 0.003 + Math.cos(e) * 0.010); }, wt); D.net(20, 8, function (u, v) { var q = super2(u * 2 * PI, 0.0110 * Math.max(v, 1e-4), 0.0080 * Math.max(v, 1e-4), 4, 0); return pt(q[0], -0.013 + q[1], 0.003 + 0.007 * Math.sqrt(1 - v * v * 0.98)); }, wt); [-1, 1].forEach(function (s) { D.bol(pt(s * 0.0072, 0.005, 0.0110), 0.0052, zk, 1, 1, 0.5, 12); }); D.bol(pt(0, -0.0035, 0.0118), 0.0021, zk, 0.8, 1.2, 0.5, 8); [-1, 0, 1].forEach(function (x) { D.buis([pt(x * 0.0052, -0.0095, 0.0098), pt(x * 0.0052, -0.0180, 0.0090)], 0.0007, zk, false, 4); }); P.star(D, 'ivoor', 'Head');
    /* rode veer opzij */
    var Fv = new Vorm(), v0 = rd(-1.9, 0.55, -0.004), as = [v0, v0.clone().add(v3(-0.012, 0.085, -0.030)), v0.clone().add(v3(-0.020, 0.150, -0.095)), v0.clone().add(v3(-0.018, 0.165, -0.175))], C = new T.CatmullRomCurve3(as, false, 'centripetal'); Fv.net(12, 40, function (u, v) { var x = u * 2 - 1, p = C.getPoint(v), t = C.getTangent(v), o = new T.Vector3().crossVectors(t, v3(1, 0, 0)).normalize(), b = 0.030 * Math.pow(Math.sin(klem(v * 0.96 + 0.04, 0, 1) * PI), 0.55) * (1 + 0.07 * Math.sin(v * 70)); return p.addScaledVector(o, x * b).add(v3(0.010 * x * x, 0, 0)).addScaledVector(t, -Math.abs(x) * 0.016); }, function (u, v) { return Math.abs(u - 0.5) < 0.05 ? kl('#fff2dc') : kl('#e5383b').lerp(kl('#ff8a6b'), v * 0.6); }); P.star(Fv, 'stof', 'Head');
    P.vel(snijd(k, k.huid, [function (x, y, z) { return y - S.y + 0.055 - 0.02 * trap(0.09, 0.02, Math.abs(x)); }, function (x, y, z) { return k.bot.Neck.y + 0.002 - y + (z - k.bot.Neck.z) * -0.30; }, function (x) { return S.x * 0.75 - Math.abs(x); }], function () { return 0.0045; }), 'stof', eenKleur('#f6f1e4')); return P.klaar();
  },
  robot: function (k) {
    var P = new Pak(k), w = '#dfe5ec', gr = '#707b8a', d = '#2f3743', cy = '#4fe6ff', o = '#ff9a2e', M = P.M, S = k.bot.LeftArm, K = k.kop, i, V = new Vorm(), L = new Vorm(), G = new Vorm();
    function rib(t, n) { return Math.abs(Math.sin(t * n * PI)); }
    onesie(P, { lijf: d, m: 0.010, stof: 'lak', hand: '#4b5563', vinger: 1, hals: false, mouw: gr, been: gr, boord: d, mring: function (t) { return 0.0070 * rib(t, 12); }, mouwkl: function (t) { return rib(t, 12) < 0.35 ? kl(d) : null; }, bring: function (v) { return 0.0080 * rib(v, 22) * trap(0.16, 0.2, v); }, beenkl: function (v) { return rib(v, 22) < 0.35 ? kl(d) : null; } });
    /* de romp is een doos met ronde hoeken */
    var y0 = k.hem + 0.075, y1 = S.y + 0.045, zf = -9, za = 9, hx = Math.abs(S.x) * 0.97; for (i = 0; i <= 24; i++) { var v = M.rij(y0) + (M.v1 - M.rij(y0)) * i / 24; zf = Math.max(zf, M.op(0, v, 0.026).z); za = Math.min(za, M.op(0.5, v, 0.026).z); } var zm = (zf + za) / 2, hz = (zf - za) / 2;
    var PR = [[0.0001, 0], [0.80, 0], [0.93, 0.004], [0.99, 0.020], [1, 0.045]]; function romp(u, v, m) { var a = u * 2 * PI, H = y1 - y0, n = PR.length - 1, s, y; if (v < 0.2) { var q = v / 0.2 * n, j = Math.min(n - 1, Math.floor(q)), f = q - j; s = PR[j][0] + (PR[j + 1][0] - PR[j][0]) * f; y = PR[j][1] + (PR[j + 1][1] - PR[j][1]) * f; } else if (v > 0.8) { q = (1 - v) / 0.2 * n; j = Math.min(n - 1, Math.floor(q)); f = q - j; s = PR[j][0] + (PR[j + 1][0] - PR[j][0]) * f; y = H - PR[j][1] - (PR[j + 1][1] - PR[j][1]) * f; } else { s = 1; y = 0.045 + (H - 0.09) * (v - 0.2) / 0.6; } var tp = 0.86 + 0.14 * y / H, p = super2(a, (hx * tp + (m || 0)) * s, (hz + (m || 0)) * s, 6, 0); return v3(p[1] === undefined ? 0 : p[0], y0 + y, zm + p[1]); }
    V.net(96, 40, function (u, v) { return romp(u, v); }, function (u, v) { return v > 0.225 && v < 0.29 ? kl(o) : kl(w); }); P.lijf(V, 'lak');
    /* scherm op de borst met een hartslag, knoppen en een rooster */
    function vk(x, y, m) { return v3(x, y, zf + (m || 0)); } var B = new Vorm(), ys = y0 + (y1 - y0) * 0.66; plak(B, function (x, y, m) { return vk(x, ys + y, m); }, 0, 0, hx * 0.60, 0.062, 0.010, '#8c97a6', 7); plak(B, function (x, y, m) { return vk(x, ys + y, 0.0085 + m); }, 0, 0, hx * 0.53, 0.050, 0.003, '#0d1a2b', 8); var l = []; for (i = 0; i <= 28; i++) { var h = i / 28 * 2 - 1, e = Math.abs(h + 0.05) < 0.10 ? 0.030 * Math.sin((h + 0.15) * 31) : Math.abs(h - 0.55) < 0.12 ? 0.012 * Math.cos((h - 0.55) * 13) : 0; l.push(vk(h * hx * 0.47, ys + e, 0.0128)); } L.buis(l, 0.0019, kl(cy), false, 110);
    [['#ff5a4d', -0.46], ['#ffd84d', -0.20], ['#4dff8a', 0.06]].forEach(function (q) { G.bol(vk(q[1] * hx, ys - 0.100, 0.004), 0.0140, kl('#8c97a6'), 1, 1, 0.45, 16); L.bol(vk(q[1] * hx, ys - 0.100, 0.0085), 0.0098, kl(q[0]), 1, 1, 0.6, 14); }); for (i = 0; i < 4; i++) plak(B, function (x, y, m) { return vk(x, y, m); }, hx * 0.46, ys - 0.082 - i * 0.0125, hx * 0.17, 0.0036, 0.003, d, 6);
    [-1, 1].forEach(function (s) { [y0 + 0.038, y1 - 0.040].forEach(function (y) { G.bol(vk(s * hx * 0.80, y, 0), 0.0085, kl('#b6bfca'), 1, 1, 0.6, 12); }); }); P.lijf(B, 'lak');
    /* schouders, ellebogen en knieen */
    ['Left', 'Right'].forEach(function (z) { var A = k.bot[z + 'Arm'], E = k.bot[z + 'ForeArm'], H = k.bot[z + 'Hand'], N = k.bot[z + 'Leg'], s = z === 'Left' ? 1 : -1, a = new Vorm(), b = new Vorm(), c = new Vorm(), n = new Vorm(), m = P.mouw[z], p = P.pijp[z], ux = E.clone().sub(A).normalize(); a.bol(A.clone().addScaledVector(ux, 0.020), 0.079, kl(w), 1, 1, 1, 26); var rg = []; for (i = 0; i < 40; i++) rg.push(m(0.36, i / 40, 0.006)); a.buis(rg, 0.0085, kl(o), true, 80); P.star(a, 'lak', z + 'Arm'); b.bol(E, 0.054, kl(w), 1, 1, 1, 22); P.star(b, 'lak', z + 'ForeArm');
      c.net(40, 12, function (u, v) { var t = 1.42 + 0.46 * v, r = [-0.006, 0.010, 0.014, 0.015, 0.016, 0.017, 0.018, 0.019, 0.020, 0.021, 0.021, 0.018, -0.002][Math.round(v * 12)]; return m(t, u, r); }, function (u, v) { return v > 0.70 && v < 0.84 ? kl(o) : kl(w); }); P.lijf(c, 'lak');
      n.net(40, 18, function (u, v) { return p(u, p.knie + 0.10 + (0.985 - p.knie - 0.10) * v, 0.010 * trap(0, 0.06, v) + 0.012 * v - 0.012 * trap(0.95, 1, v)); }, function (u, v) { return v > 0.80 && v < 0.88 ? kl(o) : kl(w); }); plak(n, function (x, y, h) { return p(x, p.knie + y, h + 0.004); }, 0, 0, 0.155, 0.060, 0.016, w, 4); P.zacht(n, 'lak', p.w); });
    /* hoofd: een doos met een venster, lichtjes en antennes */
    var c0 = v3(0, K.oy + 0.004, (Math.min.apply(null, K.schedel.map(function (p) { return p[2]; })) + K.oog.z) / 2 + 0.018), ax = 0.118, by = 0.130, cz = 0.128; function rs(x, y, z) { return 1 / Math.pow(Math.pow(Math.abs(x) / ax, 7) + Math.pow(Math.abs(y) / by, 7) + Math.pow(Math.abs(z) / cz, 7), 1 / 7); } function hd(a, th, m) { var x = Math.sin(a) * Math.sin(th), y = Math.cos(a) * Math.sin(th), z = Math.cos(th), r = rs(x, y, z) + (m || 0); return c0.clone().add(v3(x * r, y * r, z * r)); }
    function rn(a) { var s = super2(PI / 2 - a, 0.088, 0.094, 5, 0), y = s[1] - 0.012, x = s[0]; return Math.atan2(Math.hypot(x, y), cz); }
    function rand2(a) { var s = super2(PI / 2 - a, 0.088, 0.094, 5, 0), q = v3(s[0], s[1] - 0.012, cz).normalize(); return { a: Math.atan2(q.x, q.y), t: Math.acos(q.z) }; }
    var H2 = new Vorm(); H2.net(128, 34, function (u, v) { var e = rand2(u * 2 * PI), t = e.t + (PI - e.t - 0.001) * Math.pow(v, 0.85); return hd(e.a, t); }, kl(w)); H2.net(96, 6, function (u, v) { var e = rand2(u * 2 * PI), p = hd(e.a, e.t); return p.add(v3((c0.x - p.x) * 0.08 * v, (c0.y - p.y) * 0.08 * v, -0.075 * v)); }, kl(d), true); H2.net(64, 14, function (u, v) { var e = rand2(u * 2 * PI), t = e.t + 0.02 + (PI - e.t - 0.03) * v; return hd(e.a, t, -0.006); }, kl(d), true); l = []; for (i = 0; i < 96; i++) { var e2 = rand2(i / 96 * 2 * PI); l.push(hd(e2.a, e2.t, 0.001)); } H2.buis(l, 0.0062, kl(o), true, 220); P.star(H2, 'lak', 'Head');
    var N = new Vorm(), at = new Vorm(), Li = new Vorm(); [-1, 1].forEach(function (s) { N.net(32, 6, function (u, v) { var q = [[0.036, -0.004], [0.036, 0.010], [0.031, 0.015], [0.018, 0.016], [0.015, 0.026], [0.013, 0.028], [0.0001, 0.028]][Math.round(v * 6)], a = u * 2 * PI; return v3(s * (ax + q[1]), c0.y + 0.004 + Math.cos(a) * q[0], c0.z + Math.sin(a) * q[0]); }, function (u, v) { return v > 0.55 ? kl(o) : kl('#8c97a6'); }); });
    var tp = v3(0, c0.y + by, c0.z); N.net(28, 5, function (u, v) { var q = [[0.030, -0.002], [0.030, 0.007], [0.022, 0.012], [0.010, 0.013], [0.0075, 0.016], [0.0001, 0.016]][Math.round(v * 5)], a = u * 2 * PI; return tp.clone().add(v3(Math.cos(a) * q[0], q[1], Math.sin(a) * q[0])); }, kl('#8c97a6')); l = []; for (i = 0; i <= 90; i++) { var a = i / 90 * 2 * PI * 5; l.push(tp.clone().add(v3(Math.cos(a) * 0.0065, 0.013 + 0.058 * i / 90, Math.sin(a) * 0.0065))); } at.buis(l, 0.0019, kl(gr), false, 240); P.star(at, 'lak', 'Head'); Li.bol(tp.clone().add(v3(0, 0.083, 0)), 0.0155, kl(o), 1, 1, 1, 20); for (i = 0; i < 5; i++) Li.bol(v3((i - 2) * 0.021, c0.y + by * 0.835, c0.z + cz * 0.985), 0.0056, kl(i % 2 ? cy : '#c4f7ff'), 1, 1, 0.6, 10); P.star(Li, 'licht', 'Head'); P.star(N, 'lak', 'Head');
    /* hals met ringen, en een sleutel op de rug om hem op te winden */
    var J = new Vorm(), ny = k.bot.Neck.y - 0.030, nz = k.bot.Neck.z + 0.010, hh = c0.y - by + 0.012 - ny; J.net(40, 40, function (u, v) { var a = u * 2 * PI, r = 0.066 + 0.0065 * rib(v, 5), f = v; return v3(Math.sin(a) * r, ny + hh * v, nz + (c0.z - nz) * f * 0.55 + Math.cos(a) * r); }, function (u, v) { return rib(v, 5) < 0.35 ? kl(d) : kl(gr); }); P.zacht(J, 'lak', function (x, y) { var t = klem((y - ny) / hh, 0, 1); return [['Head', t * 0.8], ['Neck', (1 - Math.abs(t - 0.5) * 2) * 0.5 + 0.2 * t], ['Spine2', 1 - t * 0.8 - (1 - Math.abs(t - 0.5) * 2) * 0.5 - 0.2 * t]]; });
    var W = new Vorm(), wy = y0 + (y1 - y0) * 0.60, wz = za; W.buis([v3(0, wy, wz + 0.01), v3(0, wy, wz - 0.050)], 0.0090, kl('#ffd27a'), false, 6); [-1, 1].forEach(function (s) { l = []; for (i = 0; i < 24; i++) { var a = i / 24 * 2 * PI; l.push(v3(s * 0.034 + Math.cos(a) * 0.028, wy + Math.sin(a) * 0.024, wz - 0.056)); } W.buis(l, 0.0078, kl('#ffd27a'), true, 48); }); P.star(W, 'goudzacht', 'Spine2');
    P.lijf(G, 'lak'); P.lijf(L, 'licht'); return P.klaar();
  },
  /* exclusief: harnas met helm, pluim en mantel */
  ridder: function (k) {
    var P = new Pak(k), r = '#c4262e', gd = '#ffd05a', M = P.M, S = k.bot.LeftArm, K = k.kop, i, j, l, V = new Vorm(), G = new Vorm(), vb = M.rij(k.hem + 0.105), wit = kl('#ffffff');
    onesie(P, { lijf: '#626c7a', strak: 1, stof: 'satijn', m: 0.0045, hand: '#7b8594', handVan: 0.90, vinger: 1, hals: '#626c7a' });
    function sier(f, n, dikte) { l = []; for (var q = 0; q <= n; q++) l.push(f(q / n)); G.buis(l, dikte || 0.0040, kl(gd), false, Math.round(n * 1.5)); }
    /* borstplaat met een scherpe naad in het midden, en ringen over de heup */
    var vt = M.v1 + 5.5; function bp(u, v, m) { var y = vb + (vt - vb) * v, x = Math.abs(((u + 0.5) % 1) - 0.5); return M.op(u, y, P.dik(u, y) + 0.0095 + 0.0170 * Math.exp(-Math.pow(x / 0.045, 2)) * Math.sin(klem(v * 1.05, 0, 1) * PI) + 0.006 * trap(0.05, 0, v) - 0.004 * trap(0.95, 1, v) + (m || 0)); }
    V.net(112, 30, function (u, v) { return bp(u, v); }, wit); sier(function (t) { return bp(t, 0, 0.001); }, 60); sier(function (t) { return bp(t, 1, 0.000); }, 60);
    for (j = 0; j < 4; j++) (function (j) { function f(u, v, m) { var y = vb - 0.2 - j * 1.55 - 1.9 * v; return M.op(u, y, 0.013 + 0.0050 * j + 0.0085 * v + (m || 0)); } V.net(96, 5, function (u, v) { return f(u, v); }, wit); if (j === 3) sier(function (t) { return f(t, 1, 0.001); }, 60); })(j); P.lijf(V, 'platina');
    /* wapenschild op de borst: een bal met kroon */
    var vs = M.rij(S.y - 0.135), Sch = new Vorm(); function sp(x, y, m) { return M.op(x, vs + y, P.dik(x, vs + y) + 0.0275 + m); } function schild(sc, m, kleur) { Sch.net(40, 8, function (u, v) { var a = u * 2 * PI, x = Math.sin(a), y = Math.cos(a), yy = y > 0 ? 0.92 * Math.pow(y, 0.35) : -1.18 * Math.pow(-y, 0.85), xx = Math.sign(x) * Math.pow(Math.abs(x), 0.62) * (y < 0 ? Math.pow(1 - Math.pow(-y, 2.2), 0.55) : 1); return sp(xx * 0.052 * sc * v, yy * 2.35 * sc * v, m - 0.0030 * Math.pow(v, 8)); }, kl(kleur)); } schild(1.10, 0.0010, gd); schild(0.98, 0.0032, r); P.lijf(Sch, 'lak'); var Bal = new Vorm(), bc = sp(0, -0.55, 0.005); Bal.bol(bc, 0.0165, kl(gd), 1, 1, 0.40, 22); [-1, 0, 1].forEach(function (x) { plak(Bal, sp, x * 0.0115, 1.02 + 0.12 * (x ? 0 : 1), 0.0036, 0.44, 0.0060, gd, 2); }); plak(Bal, sp, 0, 0.60, 0.0170, 0.14, 0.0060, gd, 5); P.lijf(Bal, 'goudzacht');
    /* schouders, armen, benen */
    ['Left', 'Right'].forEach(function (z) {
      var s = z === 'Left' ? 1 : -1, A = k.bot[z + 'Arm'], E = k.bot[z + 'ForeArm'], m = P.mouw[z], p = P.pijp[z], ux = E.clone().sub(A).normalize(), a = new Vorm(), g = new Vorm(), b = new Vorm(), c = new Vorm(), n = new Vorm(), gn = new Vorm(), up = v3(0, 1, 0).addScaledVector(ux, -ux.y).normalize(), zz = new T.Vector3().crossVectors(ux, up);
      for (j = 0; j < 4; j++) (function (j) { var x0 = -0.030 + j * 0.034, R = 0.088 - j * 0.0065; function f(u, v) { var h = (u - 0.5) * 3.9, e = v * 1.0, q = j ? 1 + 0.05 * v : Math.sin(0.35 + 1.22 * v); return A.clone().addScaledVector(ux, x0 + 0.040 * e).addScaledVector(up, Math.cos(h) * R * q).addScaledVector(zz, Math.sin(h) * R * 0.92 * q); } a.net(26, 6, f, wit); l = []; for (i = 0; i <= 30; i++) l.push(f(i / 30, 1)); g.buis(l, j === 3 ? 0.0042 : 0.0024, kl(gd), false, 36); })(j); P.star(a, 'platina', z + 'Arm'); P.star(g, 'goudzacht', z + 'Arm');
      b.net(36, 16, function (u, v) { return m(0.42 + 0.44 * v, u, 0.0065 + 0.004 * Math.sin(v * PI)); }, wit); b.net(40, 18, function (u, v) { return m(1.18 + 0.74 * v, u, 0.0055 + 0.005 * Math.sin(v * PI * 0.6) + 0.018 * trap(0.70, 1, v)); }, wit); P.lijf(b, 'platina'); sier(function (t) { return m(1.92, t, 0.0290); }, 30, 0.0036); c.bol(E, 0.0545, wit, 1, 1, 1.06, 20); P.star(c, 'platina', z + 'ForeArm');
      n.net(40, 20, function (u, v) { return p(u, 0.20 + (p.knie - 0.055 - 0.20) * v, 0.0065 + 0.004 * Math.sin(v * PI)); }, wit); n.net(40, 26, function (u, v) { return p(u, p.knie + 0.050 + (0.955 - p.knie - 0.050) * v, 0.0065 + 0.0075 * Math.exp(-Math.pow((((u + 0.5) % 1) - 0.5) / 0.05, 2)) + 0.006 * trap(0.85, 1, v)); }, wit); n.net(40, 12, function (u, v) { return p(u, p.knie - 0.075 + 0.150 * v, 0.0080 + 0.022 * Math.sin(v * PI) * (0.35 + 0.65 * Math.max(0, Math.cos(u * 2 * PI)))); }, wit); P.zacht(n, 'platina', p.w); [[p.knie - 0.075, 0.0085], [p.knie + 0.075, 0.0085], [0.955, 0.0135]].forEach(function (q) { l = []; for (i = 0; i < 40; i++) l.push(p(i / 40, q[0], q[1])); gn.buis(l, 0.0032, kl(gd), true, 48); }); P.zacht(gn, 'goudzacht', p.w); });
    /* helm met open vizier */
    var Q = kap(k, { ruim: 0.014, top: 0.030, achter: 0.026 }), H = new Vorm(), D = new Vorm(), F = new Vorm(); Q.net(H, '#ffffff'); H.net(8, 32, function (u, v) { var th = 0.86 + 1.75 * v, x = (u * 2 - 1), h = 0.018 * Math.sin(v * PI) * (1 - Math.pow(Math.abs(x), 1.6)); return Q.op(x * 0.075 / Math.sin(th), th, h); }, wit);
    function viz(x, y, m) { var a = x * 1.30, t = Math.abs(x), th = 0.90 + 0.46 * y + 0.42 * Math.pow(t, 2.2) * (1 - y * 0.55); return Q.op(a * (1 - 0.10 * t), th, 0.0085 + (m || 0) + 0.036 * (1 - y) * Math.pow(Math.max(0, 1 - t * t), 0.8)); } H.net(60, 14, function (u, v) { return viz(u * 2 - 1, v); }, wit); [0.30, 0.50].forEach(function (y) { [-1, 1].forEach(function (s) { l = []; for (i = 0; i <= 10; i++) l.push(viz(s * (0.10 + 0.045 * i), y, 0.0010)); D.buis(l, 0.0030, kl('#15181d'), false, 20); }); }); P.star(H, 'platina', 'Head'); P.star(D, 'lak', 'Head');
    var L = new Vorm(); l = []; for (i = 0; i <= 40; i++) l.push(viz(i / 20 - 1, 0, 0.0005)); L.buis(l, 0.0036, kl(gd), false, 60); [-1, 1].forEach(function (s) { L.bol(Q.op(s * 1.42, 1.33, 0.014), 0.0135, kl(gd), 0.6, 1, 1, 16); }); l = Q.boord(L, 0.0050, gd, 0.0010); L.bol(Q.op(0, 1.72, 0.018), 0.0140, kl(gd), 1, 1, 1, 16); P.star(L, 'goudzacht', 'Head');
    /* pluim */
    var b0 = Q.op(0, 1.72, 0.020); for (j = 0; j < 9; j++) (function (j) { var x = (j - 4) / 4, z = ruis(j, 31), C = new T.CatmullRomCurve3([b0, b0.clone().add(v3(x * 0.012, 0.075 + 0.020 * z, -0.018)), b0.clone().add(v3(x * 0.036, 0.120 + 0.030 * z - 0.02 * x * x, -0.085)), b0.clone().add(v3(x * 0.050, 0.070 + 0.03 * z, -0.165)), b0.clone().add(v3(x * 0.056, -0.055 - 0.05 * z, -0.205))], false, 'centripetal'); F.net(10, 26, function (u, v) { var a = u * 2 * PI, c = C.getPoint(v), t = C.getTangent(v), X = v3(1, 0, 0).addScaledVector(t, -t.x).normalize(), Y = new T.Vector3().crossVectors(t, X), q = 0.0195 * Math.pow(Math.sin(klem(v * 0.95 + 0.05, 0, 1) * PI), 0.5) * (1 + 0.10 * Math.sin(v * 60 + a * 3)) + 0.0006; return c.addScaledVector(X, Math.cos(a) * q).addScaledVector(Y, Math.sin(a) * q * 0.8); }, function (u, v) { return kl(r).lerp(kl('#ff6a55'), 0.55 * v * (0.6 + 0.4 * z)); }); })(j); P.star(F, 'stof', 'Head');
    P.mantel = { kleur: r, voering: '#ffc044' }; [-1, 1].forEach(function (s) { G.bol(mantelPunt(k, s, -0.012), 0.0170, kl(gd), 1, 1, 0.7, 18); }); P.lijf(G, 'goudzacht');
    P.F.push([[[Q.op(0.55, 1.45, 0.018), 0.060, 0, 0.8], [viz(-0.45, 0.1, 0.004), 0.045, 2.1, 0.7]], 'Head'], [[[bp(0.055, 0.62, 0.004), 0.060, 3.6, 0.6], [bp(0.90, 0.42, 0.004), 0.045, 5.0, 0.8]], 'Spine2']); return P.klaar();
  },
  /* exclusief */
  astronaut: function (k) {
    var P = new Pak(k), w = '#f2f4f7', gr = '#aeb6c2', o = '#ff7a2f', M = P.M, S = k.bot.LeftArm, K = k.kop, i, z0 = 9, z1 = -9; function ribbel(t, n) { return Math.abs(Math.sin(t * n)); }
    onesie(P, { lijf: w, bol: 0.012, m: 0.018, hand: '#8f98a6', boord: gr, ring: function (v) { return 0.004 * ribbel(v, 0.62) * trap(M.v1 + 4, M.v1, v); }, mring: function (t) { return 0.0085 * ribbel(t, 9.5) * trap(0.1, 0.35, t) * trap(1.86, 1.78, t); }, mouwkl: function (t) { return t > 0.50 && t < 0.60 ? kl(o) : t > 1.80 ? kl(gr) : null; }, bring: function (v) { return 0.010 * ribbel(v, 21) * trap(0.18, 0.26, v) * trap(0.95, 0.9, v); }, beenkl: function (v) { return v > 0.33 && v < 0.375 ? kl(o) : v > 0.93 ? kl(gr) : null; } });
    /* zwart-wit kapje onder de helm */
    var V = new Vorm(), Q = kap(k, { ruim: 0.004, top: 0.010, achter: 0.008 }); Q.net(V, function (a, th) { return Math.abs(Math.sin(a) * Math.sin(th)) > 0.52 ? kl('#24272e') : kl('#f7f8fa'); }); Q.boord(V, 0.0042, '#24272e'); P.star(V, 'stof', 'Head');
    /* helm */
    var c = v3(0, K.oy + 0.004, Q.c.z + 0.006), R = 0.158, H = new Vorm(), G = new Vorm(), L = new Vorm(), wit = kl('#ffffff'); function bp(a, th, m) { return c.clone().add(v3(Math.sin(a) * Math.sin(th), Math.cos(a) * Math.sin(th) * 1.02, Math.cos(th)).multiplyScalar(R + (m || 0))); } function rn(a) { return 1.22 + 0.16 * Math.cos(a); }
    H.net(72, 22, function (u, v) { var a = u * 2 * PI, t = rn(a); return bp(a, t + (PI - t - 0.001) * v, 0.004); }, function (u, v) { var a = u * 2 * PI, t = rn(a), th = t + (PI - t) * v; return Math.abs(Math.sin(a) * Math.sin(th)) < 0.10 && Math.cos(a) > 0 ? kl(o) : kl(w); }); H.net(72, 14, function (u, v) { var a = u * 2 * PI, t = rn(a); return bp(a, t + (PI - t - 0.001) * v, -0.001); }, kl('#c9d0da'), true); P.star(H, 'lak', 'Head');
    G.net(64, 20, function (u, v) { var a = u * 2 * PI; return bp(a, rn(a) * v, 0); }, wit); P.star(G, 'vizier', 'Head'); var l = []; for (i = 0; i < 64; i++) l.push(bp(i / 64 * 2 * PI, rn(i / 64 * 2 * PI), 0.004)); L.buis(l, 0.0062, kl('#ffcf4d'), true, 160); P.star(L, 'goudzacht', 'Head');
    [-1, 1].forEach(function (s) { var q = bp(s * 1.62, 1.66, 0.004), D = new Vorm(); D.net(32, 5, function (u, v) { var p = [[0.034, -0.006], [0.034, 0.008], [0.029, 0.013], [0.016, 0.0145], [0.012, 0.011], [0.0001, 0.011]][Math.round(v * 5)], a = u * 2 * PI; return q.clone().add(v3(s * p[1], Math.cos(a) * p[0], Math.sin(a) * p[0])); }, function (u, v) { return v > 0.7 ? kl(o) : kl(gr); }); P.star(D, 'lak', 'Head'); });
    var an = bp(0.62, 2.0, 0.002), Y = new Vorm(), Li = new Vorm(); Y.buis([an, an.clone().add(v3(0.012, 0.045, -0.004)), an.clone().add(v3(0.020, 0.085, -0.010))], 0.0022, kl(gr), false, 14); P.star(Y, 'lak', 'Head'); Li.bol(an.clone().add(v3(0.0205, 0.090, -0.011)), 0.0070, kl('#ff4b3a'), 1, 1, 1, 14); P.star(Li, 'licht', 'Head');
    /* ring aan de hals */
    var N = new Vorm(), ny = k.bot.Neck.y + 0.004, nz = k.bot.Neck.z + 0.014; N.net(64, 10, function (u, v) { var a = u * 2 * PI, e = v * 2 * PI; return v3(Math.sin(a) * (0.116 + Math.cos(e) * 0.012), ny + Math.sin(e) * 0.016 - Math.cos(a) * 0.014, nz + Math.cos(a) * (0.108 + Math.cos(e) * 0.012)); }, wit); P.star(N, 'platina', 'Spine2');
    /* bedieningskastje op de borst */
    var B = new Vorm(), vk = M.rij(S.y - 0.155), D = doos(M, B, vk, 0, 0.074, 0.046, 0.030, '#dfe4ea'); [-1, 0, 1].forEach(function (x, j) { var p = D.op(-0.040 + (x + 1) * 0.022, 0.020, 0.030); B.net(14, 3, function (u, v) { var q = [[0.0075, 0], [0.0075, 0.007], [0.006, 0.0085], [0.0001, 0.0085]][Math.round(v * 3)], a = u * 2 * PI; return p.clone().addScaledVector(D.X, Math.cos(a) * q[0]).addScaledVector(D.up, Math.sin(a) * q[0]).addScaledVector(D.n, q[1]); }, kl(['#e23d3d', '#2f7bff', '#ffc21f'][j])); }); var Li2 = new Vorm(); [0, 1, 2, 3].forEach(function (j) { Li2.bol(D.op(-0.046 + j * 0.0165, -0.018, 0.0305), 0.0046, kl(['#4dff8a', '#4dff8a', '#ffd84d', '#ff5a4d'][j]), 1, 1, 0.6, 10); }); var sc = D.op(0.045, 0.004, 0.0306); B.net(4, 4, function (u, v) { return sc.clone().addScaledVector(D.X, (u - 0.5) * 0.038).addScaledVector(D.up, (v - 0.5) * 0.050); }, kl('#0d1a2b')); l = []; for (i = 0; i <= 12; i++) l.push(sc.clone().addScaledVector(D.X, (i / 12 - 0.5) * 0.032).addScaledVector(D.up, [0, 0, 0, 0.004, -0.004, 0.015, -0.013, 0.006, 0, 0, 0, 0, 0][i]).addScaledVector(D.n, 0.0012)); Li2.buis(l, 0.0009, kl('#5fe3ff'), false, 40); P.star(B, 'lak', 'Spine2'); P.star(Li2, 'licht', 'Spine2');
    /* rugzak met zuurstof, slangen naar voor */
    var Rz = new Vorm(), vr = M.rij(S.y - 0.17), E = doos(M, Rz, vr, 0.5, 0.128, 0.190, 0.092, w, 0.010); [-1, 1].forEach(function (s) { Rz.net(24, 10, function (u, v) { var a = u * 2 * PI, y = (v - 0.5) * 0.30, r = 0.033 * Math.sqrt(Math.max(0.0001, 1 - Math.pow(Math.abs(v * 2 - 1), 7))); return E.op(s * 0.062 + Math.cos(a) * r, y - 0.01, 0.092 + Math.sin(a) * r); }, function (u, v) { return Math.abs(v - 0.5) < 0.06 || Math.abs(v - 0.82) < 0.035 ? kl(o) : kl(gr); }); }); Rz.net(20, 4, function (u, v) { return E.op((u - 0.5) * 0.19, 0.150 + (v - 0.5) * 0.030, 0.0935); }, kl(o)); P.star(Rz, 'lak', 'Spine2');
    var Sl = new Vorm(); [-1, 1].forEach(function (s) { var a = D.op(s * 0.062, -0.030, 0.014), u = s * 0.25; Sl.buis([a, M.op(s * 0.12, vk - 3, 0.040), M.op(u, vk - 2.2, 0.036), M.op(s * 0.38, vk - 1, 0.040), E.op(-s * 0.090, -0.050, 0.030)], 0.0080, kl('#c9d0da'), false, 60); }); P.star(Sl, 'lak', 'Spine2');
    /* ster op de arm en gordel */
    var Gd = new Vorm(), vg = M.rij(k.hem + 0.10); Gd.net(96, 6, function (u, v) { return M.op(u, vg + (v - 0.5) * 2, P.dik(u, vg) + 0.004 + 0.006 * Math.sqrt(Math.max(0, 1 - Math.pow(v * 2 - 1, 4)))); }, function (u, v) { return u < 0.045 || u > 0.955 ? kl(o) : kl('#7d8796'); }); P.lijf(Gd, 'stof');
    P.F.push([[[bp(-0.75, 0.62, 0.004), 0.075, 0, 0.8], [bp(-0.95, 0.80, 0.004), 0.040, 1.4, 0.8], [bp(0.6, rn(0.6), 0.008), 0.050, 3.1, 0.7]], 'Head']); return P.klaar();
  }
};
/* versie 272 (vraag van Victor, naar zijn beeld): de mascotte van SwingLab, een pluchen pak met een groot vierkant hoofd */
KOSTUUM.mascotte = function (k) {
  var P = new Pak(k), M = P.M, S = k.bot.LeftArm, K = k.kop, w = '#d8d7dd', z = '#1c1d21', li = '#a6d41a', i, N = 5, kb = k.bot;
  /* zwarte joggingbroek, zwarte mouwen met plooien, dikke groene polsband */
  onesie(P, { lijf: z, m: 0.006, hals: false, sch: 0.92, lang: 0.98, stof: 'pluche', kleur: function (u, v) { return v > M.rij(S.y - 0.06) ? kl(w) : null; }, mring: function (t) { var q = (t - 1.872) / 0.088; return 0.0046 * Math.pow(Math.abs(Math.sin(t * 10.5 + 0.4)), 1.5) * trap(0.35, 0.7, t) * trap(1.80, 1.70, t) + (Math.abs(q) < 1 ? 0.0135 * Math.sqrt(1 - Math.pow(q, 4)) : 0); }, mouwkl: function (t) { return t > 1.782 ? kl(li) : null; },
    bring: function (v) { return 0.004 * trap(0.15, 0.4, v) * trap(0.66, 0.60, v) + 0.0085 * Math.pow(Math.abs(Math.sin(v * 40)), 1.4) * trap(0.76, 0.84, v) * trap(0.938, 0.92, v) + 0.006 * trap(0.78, 0.86, v) * trap(0.95, 0.93, v) - 0.004 * trap(0.93, 0.945, v); } });
  /* dikke witte handschoenen */
  ['Left', 'Right'].forEach(function (q) { var E = kb[q + 'ForeArm'], H = kb[q + 'Hand'], g = langs(E, H), lb = E.distanceTo(H); P.vel(snijd(k, k.huid, [function (x, y, c) { return (g(x, y, c) - 0.90) * lb; }], function (p) { return 0.0060 + 0.0040 * trap(1.10, 0.92, g(p.x, p.y, p.z)); }, hand(k, q)), 'pluche', eenKleur(w)); });
  /* de romp: een zacht kussen, dat enkel met de rug meebuigt */
  var y0 = k.hem + 0.040, y1 = S.y + 0.088, HY = y1 - y0, hx = Math.abs(S.x) + 0.008, zf = -9, za = 9, rr = 0.058; for (i = 0; i <= 24; i++) { var v = M.rij(y0) + (M.v1 - M.rij(y0)) * i / 24; zf = Math.max(zf, M.op(0, v, 0.022).z); za = Math.min(za, M.op(0.5, v, 0.022).z); } var zm = (zf + za) / 2, hz = Math.max((zf - za) / 2 + 0.008, hx * 0.74);
  function wx(y) { var t = klem((y - y0) / HY, 0, 1); return hx * (1.015 - 0.055 * t + 0.022 * Math.sin(t * PI)); } function wz(y) { var t = klem((y - y0) / HY, 0, 1); return hz * (0.985 + 0.035 * Math.sin(t * PI)); }
  function duik(y) { var e = klem(Math.min(y - y0, y1 - y) / rr, 0, 1); return rr * (1 - Math.sqrt(1 - (1 - e) * (1 - e))); }   /* hoeveel smaller aan de ronde randen */
  var RIJ = [[y0, 0.0001], [y0, 0.5]]; for (i = 0; i <= 7; i++) RIJ.push([y0 + rr * (1 - Math.cos(i / 7 * PI / 2)), 1]); for (i = 1; i < 16; i++) RIJ.push([y0 + rr + (HY - 2 * rr) * i / 16, 1]); for (i = 7; i >= 0; i--) RIJ.push([y1 - rr * (1 - Math.cos(i / 7 * PI / 2)), 1]); RIJ.push([y1, 0.5], [y1, 0.0001]);
  function rug(x, y) { var a = trap(kb.Spine.y - 0.05, kb.Spine.y + 0.05, y), b = Math.min(a, trap(kb.Spine1.y - 0.05, kb.Spine1.y + 0.05, y)), c = Math.min(b, trap(kb.Spine2.y - 0.05, kb.Spine2.y + 0.05, y)); return [['Hips', 1 - a], ['Spine', a - b], ['Spine1', b - c], ['Spine2', c]]; }
  function romp(V, stof) { P.zacht(V, stof || 'pluche', rug); }
  var V = new Vorm(); V.net(112, RIJ.length - 1, function (u, v) { var r = RIJ[Math.round(v * (RIJ.length - 1))], d = duik(r[0]), p = super2(u * 2 * PI, (wx(r[0]) - d) * r[1], (wz(r[0]) - d) * r[1], N, 0); return v3(p[0], r[0], zm + p[1]); }, kl(w)); romp(V);
  function diep(x, y) { return wz(y) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / wx(y), N)), 1 / N); } function vr(x, y, m) { return v3(x, y, zm + diep(x, y) + m); } function ac(x, y, m) { return v3(-x, y, zm - diep(x, y) - m); }
  tekenSL(vr, 0.004, y1 - HY * 0.435, hx * 1.62, z, li, w).forEach(function (q) { romp(q); });
  tekenSL(ac, 0.004, y1 - HY * 0.535, hx * 1.22, z, li, w).forEach(function (q) { romp(q); }); romp(woord(ac, 0, y1 - HY * 0.225, hx * 1.46, z));
  /* het hoofd */
  var ax = hx * 0.97, by = 0.198, cz = 0.188, rk = Math.min.apply(null, K.schedel.map(function (p) { return p[2]; })), c0 = v3(0, y1 + by - 0.012, (rk + K.oog.z) / 2 + 0.012);
  function sm(y) { return 1 - 0.035 * y / by; } function hd(a, th, m) { var x = Math.sin(a) * Math.sin(th), y = Math.cos(a) * Math.sin(th), q = Math.cos(th), r = 1 / Math.pow(Math.pow(Math.abs(x) / ax, N) + Math.pow(Math.abs(y) / by, N) + Math.pow(Math.abs(q) / cz, N), 1 / N) + (m || 0); return c0.clone().add(v3(x * r * sm(y * r), y * r, q * r)); }
  function gz(x, y, m) { return c0.clone().add(v3(x, y, cz * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / (ax * sm(y)), N) - Math.pow(Math.abs(y) / by, N)), 1 / N) + m)); }
  function kop(V, stof) { P.star(V, stof || 'pluche', 'Head'); }
  var H = new Vorm(); H.net(112, 56, function (u, v) { return hd(u * 2 * PI, 0.0005 + (PI - 0.001) * v); }, kl(w)); kop(H);
  /* naad rondom, waar het voorstuk aan het achterstuk vastzit */
  var Nd = new Vorm(); Nd.net(160, 6, function (u, v) { var q = -0.34 * cz + (v - 0.5) * 0.0064, f = Math.pow(1 - Math.pow(Math.abs(q) / cz, N), 1 / N), m = 0.0010 + 0.0005 * Math.sin(v * PI), s2 = super2(u * 2 * PI, ax * f + m, by * f + m, N, 0); return c0.clone().add(v3(s2[0] * sm(s2[1]), s2[1], q)); }, kl('#c3c2ca')); kop(Nd);
  /* ogen, wenkbrauwen, lachende mond met een groene tong */
  var O = new Vorm(), G = new Vorm(), W = new Vorm(), Wb = new Vorm(), eb = 0.148 * ax, eh = 0.290 * by;
  [-1, 1].forEach(function (s) { var x = s * 0.385 * ax, y = 0.150 * by; plak(O, gz, x, y, eb, eh, 0.0060, '#141518', 2); plak(G, function (a, b, m) { return gz(a, b, m + 0.0056); }, x + 0.05 * eb, y + 0.47 * eh, eb * 0.37, eh * 0.27, 0.0014, '#ffffff', 2);
    lint(Wb, gz, [[-0.255, 0.33], [-0.205, 0.43], [-0.115, 0.515], [-0.01, 0.555], [0.065, 0.55]].map(function (p) { return [x - s * p[0] * ax, y + p[1] * by]; }), function (t) { return by * 0.058 * (0.62 + 0.38 * t) * Math.sqrt(Math.max(0.0004, 1 - Math.pow(Math.abs(2 * t - 1), 9))); }, 0.0060, z, 34); });
  function mb(X) { return -0.235 - 0.075 * (1 - X * X); } function mo(X) { return -0.235 - 0.415 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(X), 2.1)), 0.66); }
  W.net(56, 14, function (u, v) { var X = 2 * u - 1; return gz(X * 0.385 * ax, by * (mb(X) + (mo(X) - mb(X)) * v), 0.0030 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2 * v - 1), 10))) + 0.0003); }, kl('#0c0d0f'), true);
  var Tg = new Vorm(); Tg.net(30, 8, function (u, v) { var X = 0.05 + (2 * u - 1) * 0.54, o = mo(X) + 0.022, b = Math.max(o, -0.625 + 0.185 * Math.sqrt(Math.max(0, 1 - Math.pow((X - 0.05) / 0.54, 2)))); return gz(X * 0.385 * ax, by * (b + (o - b) * v), 0.0034 + 0.0040 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2 * v - 1), 3))) * Math.sin(u * PI)); }, function (u, v) { return kl(li).lerp(kl('#6f9a08'), 0.55 * Math.exp(-Math.pow((u - 0.5) / 0.03, 2)) * trap(0.9, 0.3, v)); }, true);
  kop(O, 'satijn'); kop(G, 'satijn'); kop(Wb); kop(W, 'satijn'); kop(Tg);
  /* de bal op zijn wang, rond de hoek van het hoofd */
  var az = 0.80, Rz = Math.pow(Math.pow(Math.sin(az) / ax, N) + Math.pow(Math.cos(az) / cz, N), -1 / N); function wang(x, y, m) { var a = az + Math.atan2(x, Rz * 0.93), yy = -0.375 * by + y, r = Math.pow((1 - Math.pow(Math.abs(yy) / by, N)) / (Math.pow(Math.abs(Math.sin(a)) / (ax * sm(yy)), N) + Math.pow(Math.abs(Math.cos(a)) / cz, N)), 1 / N) + m; return c0.clone().add(v3(Math.sin(a) * r, yy, Math.cos(a) * r)); }
  var Bw = new Vorm(), Bn = new Vorm(); tekenBal(Bn, Bw, wang, 0, 0, 0.385 * by, li, w); kop(Bw); kop(Bn);
  /* tussen hoofd en romp: een zachte hals, je ziet hem enkel als het hoofd kantelt */
  var J = new Vorm(), ny = y1 - 0.045, nh = 0.085, nz = kb.Neck.z + 0.010; J.net(48, 12, function (u, v) { var a = u * 2 * PI; return v3(Math.sin(a) * ax * 0.62, ny + nh * v, nz + (c0.z - nz) * v + Math.cos(a) * cz * 0.62); }, kl('#e4e4e9')); P.zacht(J, 'pluche', function (x, y) { var t = klem((y - ny) / nh, 0, 1); return [['Head', t * 0.8], ['Neck', (1 - Math.abs(t - 0.5) * 2) * 0.5 + 0.2 * t], ['Spine2', 1 - t - (1 - Math.abs(t - 0.5) * 2) * 0.5]]; });
  /* armen en racket blijven buiten het dikke pak: het spel krijgt de maat van kussen en hoofd (zie vorm) */
  var B0 = k.vorm, vm = P.vorm = Object.assign({}, B0, { lijf: B0.lijf.slice(0), kop: [] }), NS = B0.NS, st = B0.st; function rand(a, b, z0) { var h = new Float32Array(NS + 1); h.z = z0; h.max = 0; for (var i = 0; i < NS; i++) { var q = (i + 0.5) / NS * 2 * PI; h[i] = Math.pow(Math.pow(Math.abs(Math.cos(q)) / a, N) + Math.pow(Math.abs(Math.sin(q)) / b, N), -1 / N); h.max = Math.max(h.max, h[i]); } h[NS] = h[0]; return h; }
  for (i = Math.ceil(y0 / st); i <= y1 / st; i++) { var d0 = duik(i * st); vm.lijf[i] = rand(wx(i * st) - d0, wz(i * st) - d0, zm); } for (i = Math.ceil((c0.y - by) / st); i <= (c0.y + by) / st; i++) { var yk = (i * st - c0.y) / by, fk = Math.pow(Math.max(0.0001, 1 - Math.pow(Math.abs(yk), N)), 1 / N); vm.kop[i] = rand(ax * sm(yk * by) * fk, cz * fk, c0.z); }
  P.F.push([[[wang(-0.030, 0.034, 0.008), 0.055, 0, 0.8], [gz(-0.62 * ax, 0.80 * by, 0.006), 0.045, 2.2, 0.7]], 'Head'], [[[vr(hx * 0.68, y1 - HY * 0.24, 0.010), 0.055, 3.6, 0.7]], 'Spine2']); return P.klaar();
};
K.KOSTUUM = KOSTUUM;
/* wat er onder een kostuum anders is: geen haar (onder de kap), geen hoed of sieraad, en schoenen in de kleur van het pak. De keuzes van de speler blijven gewoon bewaard */
var KOVER = { superheld: { hair: null, bril: 'geen', shoes: 'k_goud' }, astronaut: { shoes: 'k_maan' }, kikker: { shoes: 'k_kikker' }, kip: { shoes: 'k_kip' }, banaan: { shoes: 'k_banaan' }, haai: { shoes: 'k_haai' }, dino: { shoes: 'k_dino' }, eenhoorn: { shoes: 'k_eenhoorn' }, bij: { shoes: 'k_bij' }, panda: { shoes: 'k_panda' }, ninja: { shoes: 'k_ninja', beard: 'geen' }, skelet: { shoes: 'k_skelet', beard: 'geen' }, piraat: { shoes: 'k_piraat' }, robot: { shoes: 'k_robot' }, ridder: { shoes: 'k_ridder' }, mascotte: { shoes: 'k_mascotte', beard: 'geen', sokken: 'laagzwart' } };
K.SCHOEN = { k_goud: { k: ['#ffc21f'], veter: '#e39a10', zool: '#3a1f96', onder: '#3a1f96' }, k_maan: { k: ['#f2f4f7'], veter: '#ff7a2f', zool: '#aeb6c2', onder: '#7d8796' }, k_kikker: { k: ['#58b83a'], veter: '#8fdc62', zool: '#3f9427', onder: '#2c6b1a' }, k_kip: { k: ['#ffa01f'], veter: '#ffc56b', zool: '#e07f0a', onder: '#b86200' }, k_banaan: { k: ['#ffd52e'], veter: '#fff2b0', zool: '#5a3a17', onder: '#5a3a17' }, k_haai: { k: ['#5f86a6'], veter: '#f3f6f8', zool: '#f3f6f8', onder: '#4a6d8b' }, k_dino: { k: ['#3fa66a'], veter: '#ffc257', zool: '#2f8453', onder: '#1f5a38' }, k_eenhoorn: { k: ['#fbf7fb'], veter: '#ff8fbf', zool: '#ffc3dd', onder: '#a47bff' },
  k_bij: { k: ['#26221f'], veter: '#ffc52b', zool: '#ffc52b', onder: '#26221f' }, k_panda: { k: ['#232428'], veter: '#f7f5f0', zool: '#f7f5f0', onder: '#232428' }, k_ninja: { k: ['#1c2036'], veter: '#e0342f', zool: '#8e94a8', onder: '#1c2036' }, k_skelet: { k: ['#1b1c22'], veter: '#f3efe0', zool: '#f3efe0', onder: '#1b1c22' }, k_piraat: { k: ['#3a2417'], veter: '#e8b441', zool: '#1d130d', onder: '#1d130d' }, k_robot: { k: ['#4b5563'], veter: '#35e0ff', zool: '#c9d1db', onder: '#2a313b' }, k_ridder: { k: ['#a9b2bf'], veter: '#e8b441', zool: '#5d6673', onder: '#3d444e' }, k_mascotte: { k: ['#ffffff'], veter: '#ffffff', zool: '#c4ec2c', onder: '#b6e01e' } };
Object.keys(K.SCHOEN).forEach(function (n) { var s = K.SCHOEN[n]; function dof(h) { return '#' + [1, 3, 5].map(function (i) { return ('0' + Math.round(Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 1.55) * 0.9 * 255).toString(16)).slice(-2); }).join(''); } s.k = s.k.map(dof); ['veter', 'zool', 'onder'].forEach(function (x) { s[x] = dof(s[x]); }); });
K.verkleed = function (av) {
  var id = av && av.kostuum; if (!id || !KOSTUUM[id]) return av; var o = Object.assign({}, av, { extra: 'geen', sieraad: 'geen', pols: 'geen', sokken: 'laag', hair: 'kaal' }), v = KOVER[id] || {};
  Object.keys(v).forEach(function (n) { o[n] = v[n] == null ? av[n] : v[n]; }); return o;
};
/* de cape van superheld en ridder. Versie 271 (vraag van Victor: ze ging door de benen): ze is een rooster dat elk beeld opnieuw valt. Elke baan hangt als een touw aan de schouders en legt zich over alles wat erachter steekt:
   rug, billen, dijen, kuiten en hielen (I.bol: bollen die aan een bot vastzitten, zo dik als het kostuum daar is). Voorbij het laatste punt hangt ze gewoon verder naar beneden. */
function mantelPunt(k, x, m) { var M = pakMaat(k); return M.op(0.5 - x * 0.335, M.v1 + 8.2 - 1.4 * x * x, 0.012 - (m || 0)); }
var MB = ['Spine', 'Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot', 'Spine1', 'Spine2', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftShoulder', 'RightShoulder'];
var MBE = MB.map(function (n) { return /Spine$|Foot|Hand/.test(n) ? 1 : 0; });   /* deze bijwerken doet hun ouders mee */
function mantelGeo(k, q, r) {
  var M = pakMaat(k), S = k.bot.LeftArm, V = new Vorm(), nu = 36, nv = 26, len = S.y - k.bot.LeftLeg.y + 0.06, a = kl(q.kleur), b = kl(q.voering), i, j, e, PT = [], VK = {}, AZ = new Float32Array((nu + 1) * (nv + 1)), TT = new Float32Array((nu + 1) * 3), B = k.bot;
  for (i = 0; i <= 60; i++) for (j = 0; j <= M.n * 2; j++) PT.push(M.op(0.2 + i / 100, j / 2, 0.010));
  /* alle punten van het kostuum zelf, met het bot waar ze het meest aan hangen: ook platen, laarzen en riemen tellen mee */
  var LP = {}, NM = {}, HP = []; Object.keys(k.nr).forEach(function (n) { NM[k.nr[n]] = n; });
  function erbij(n, p) { if (/UpLeg$|Leg$|Foot$|(Left|Right)Arm$|ForeArm$/.test(n)) (LP[n] || (LP[n] = [])).push(p); else if (/^(Spine|Hips|Neck)|Shoulder$/.test(n) && p.z < 0.02 && Math.abs(p.x) < 0.26) { PT.push(p); if (p.y > S.y - 0.06) HP.push(p); } }
  (r.vel || []).forEach(function (o) { var g = o[0], P = g.attributes.position, X = g.attributes.skinIndex, W = g.attributes.skinWeight; if (!P || !X || o[2]) return; for (i = 0; i < P.count; i++) { var m = 0, w = -1; for (e = 0; e < 4; e++) if (W.array[i * 4 + e] > w) { w = W.array[i * 4 + e]; m = X.array[i * 4 + e]; } erbij(NM[m] || '', v3(P.array[i * 3], P.array[i * 3 + 1], P.array[i * 3 + 2])); } });
  (r.d || []).concat(r.bot || [], r.los || []).forEach(function (o) { var P = o[0].attributes.position; if (o[2] && !/goud/.test(o[1])) for (i = 0; i < P.count; i++) erbij(o[2], v3(P.array[i * 3], P.array[i * 3 + 1], P.array[i * 3 + 2])); });
  PT.forEach(function (p) { var s = Math.floor(p.x / 0.022) * 1000 + Math.floor(p.y / 0.022); (VK[s] || (VK[s] = [])).push(p); });
  function rug(x, y) { var m = 9, a = Math.floor(x / 0.022), b = Math.floor(y / 0.022); for (var i = a - 1; i <= a + 1; i++) for (var j = b - 1; j <= b + 1; j++) (VK[i * 1000 + j] || []).forEach(function (p) { if (Math.abs(p.y - y) < 0.022 && Math.abs(p.x - x) < 0.022 && p.z < m) m = p.z; }); return m > 8 ? 0.2 : m; }
  /* de bollen: middel en bil hangen vast aan het lijf, de rest aan het been. Straal = hoe ver het kostuum daar naar achter en opzij komt */
  var bol = [], keten = [];
  ['Left', 'Right'].forEach(function (z, zi) {
    var s = zi ? -1 : 1, U = B[z + 'UpLeg'], K2 = B[z + 'Leg'], F = B[z + 'Foot'], l = []; s = U.x > 0 ? 1 : -1;
    function plat(bot, x, y, r0) { var m = Math.min(rug(x, y), rug(x, y + 0.04), rug(x, y - 0.04), rug(x + 0.02, y), rug(x - 0.02, y)); l.push(bol.length); bol.push({ b: MB.indexOf(bot), p: v3(x, y, m + r0), r: r0 }); }
    plat('Spine2', s * 0.070, (B.Spine2.y + S.y) / 2, 0.085); plat('Spine2', s * 0.070, B.Spine2.y, 0.085); plat('Spine1', s * 0.070, B.Spine1.y + 0.01, 0.085); plat('Spine', s * 0.065, B.Spine.y + 0.03, 0.085); plat('Hips', s * 0.070, (B.Spine.y + U.y) / 2 + 0.02, 0.085); plat('Hips', s * 0.085, U.y + 0.01, 0.100); plat('Hips', s * 0.085, U.y - 0.055, 0.100);
    var arm = [], kant = l; l = []; plat('Spine', s * 0.155, B.Spine.y + 0.04, 0.050); plat('Hips', s * 0.155, (B.Spine.y + U.y) / 2 + 0.02, 0.050); plat('Hips', s * 0.155, U.y, 0.050); keten.push(l); l = kant;   /* de zijkant van heup en middel */
    function lid(w) {
      var ax = K2.clone().copy(w[2]).sub(w[1]), L2 = ax.lengthSq(), R = w[3].map(function () { return 0.045; }); (LP[w[0]] || []).forEach(function (p) { var f = ((p.x - w[1].x) * ax.x + (p.y - w[1].y) * ax.y + (p.z - w[1].z) * ax.z) / L2, dx = p.x - w[1].x - ax.x * f, dz = p.z - w[1].z - ax.z * f, h = Math.hypot(dx, dz); if (dz > -0.3 * h) return; w[3].forEach(function (g, n) { if (Math.abs(f - g) < 0.14 && h > R[n]) R[n] = h; }); });
      w[3].forEach(function (g, n) { l.push(bol.length); bol.push({ b: MB.indexOf(w[0]), p: v3(w[1].x + ax.x * g, w[1].y + ax.y * g, w[1].z + ax.z * g), r: Math.min(R[n], 0.15) }); });
    }
    lid([z + 'UpLeg', U, K2, [0.30, 0.52, 0.76, 1.0]]); lid([z + 'Leg', K2, F, [0.16, 0.36, 0.60, 0.88]]);
    var hz = 9, hy = 9; (LP[z + 'Foot'] || []).forEach(function (p) { hz = Math.min(hz, p.z); hy = Math.min(hy, p.y); }); if (hz > 8) { hz = F.z - 0.06; hy = 0.02; } l.push(bol.length); bol.push({ b: MB.indexOf(z + 'Foot'), p: v3(F.x, Math.min(hy + 0.05, F.y), Math.max(hz, F.z - 0.09) + 0.048), r: 0.048 }); l.push(bol.length); bol.push({ b: MB.indexOf(z + 'Foot'), p: v3(F.x, Math.min(hy + 0.045, F.y), F.z + 0.12), r: 0.048 }); keten.push(l);
    /* de arm, voor als een elleboog of een hand achter de rug komt. In de rusthouding wijst hij opzij: dik = rondom gemeten */
    l = arm; [[z + 'Arm', B[z + 'Arm'], B[z + 'ForeArm'], [0.45, 0.72, 1.0]], [z + 'ForeArm', B[z + 'ForeArm'], B[z + 'Hand'], [0.35, 0.70, 1.0]]].forEach(function (w) { w[3].forEach(function (g) { var c = w[1].clone().lerp(w[2], g), m = 0.036; (LP[w[0]] || []).forEach(function (p) { var ax = w[2].clone().sub(w[1]), f = p.clone().sub(w[1]).dot(ax) / ax.lengthSq(); if (Math.abs(f - g) < 0.14) m = Math.max(m, p.distanceTo(w[1].clone().addScaledVector(ax, f))); }); l.push(bol.length); bol.push({ b: MB.indexOf(w[0]), p: c, r: Math.min(m, 0.075) }); }); });
    l.push(bol.length); bol.push({ b: MB.indexOf(z + 'Hand'), p: B[z + 'Hand'].clone().lerp(B[z + 'ForeArm'], -0.30), r: 0.045 }); keten.push(arm);
  });
  /* de bovenrand ligt op het kostuum, niet erin: kraag en schouderplaten duwen ze naar buiten */
  var op = []; for (i = 0; i <= nu; i++) { var t0 = mantelPunt(k, i / nu * 2 - 1, 0), nn = mantelPunt(k, i / nu * 2 - 1, -0.01).sub(t0).normalize(), hg = 0; HP.forEach(function (p) { var h = (p.x - t0.x) * nn.x + (p.y - t0.y) * nn.y + (p.z - t0.z) * nn.z; if (h > hg && h < 0.05 && Math.hypot(p.x - t0.x - nn.x * h, p.y - t0.y - nn.y * h, p.z - t0.z - nn.z * h) < 0.022) hg = h; }); op.push(hg + 0.008); } for (e = 0; e < 3; e++) op = op.map(function (h, n) { return Math.max(h, ((op[n - 1] || h) + 2 * h + (op[n + 1] || h)) / 4); });
  [0, 1].forEach(function (laag) { V.net(nu, nv, function (u, v) { var x = u * 2 - 1, t = mantelPunt(k, x, -op[Math.round(u * nu)]), s = len * v, px = t.x + x * 0.115 * s / 0.8, py = t.y - s * 0.985, rz = Math.min(rug(px, py), rug(px, py + 0.03) + 0.006, rug(px, py - 0.03) + 0.006) - 0.012, n = Math.round(u * nu), m = Math.round(v * nv) * (nu + 1) + n; if (v < 0.02) rz = 0.3; if (!laag) { if (v === 0) { TT[n * 3] = t.x; TT[n * 3 + 1] = t.y; TT[n * 3 + 2] = t.z; } } return v3(px, py, Math.min(rz, t.z - s * 0.16)); }, laag ? b : function (u, v) { return v > 0.965 ? kl('#ffc044') : a; }, !!laag); });
  /* over de schouder naar de rug: per baan de punten waar een strak gespannen touw over zou liggen (pin). Daaruit ook hoe lang de baan moet zijn (sj) opdat de zoom recht hangt, en hoe ver de rug op elke hoogte naar achter komt (AZ) */
  var y1 = -9, y0 = B.Spine2.y - 0.03, yh = TT[(nu / 2) * 3 + 1] - len * 0.985, pin = [], SJ = [], EX = [], XM = 0, c; for (i = 0; i <= nu; i++) { y1 = Math.max(y1, TT[i * 3 + 1]); XM = Math.max(XM, Math.abs(TT[i * 3])); } XM *= 1.12; AZ.fill(9);   /* XM: achter de schouder liggen de banen netjes naast elkaar, anders vouwt de rand dubbel */
  for (c = 0; c <= nu / 2; c++) {
    var uu = c / (nu / 4) - 1, tx = TT[c * 6], ty = TT[c * 6 + 1], cy = ty, cz = TT[c * 6 + 2], LL = 0, li = [], pl = [[cy, cz]], vorig = 2.2, bij = PT.filter(function (p) { return p.y > y0 && p.y < ty + 0.008 + 0.07 * Math.abs(uu) && Math.abs(p.x - tx - (uu * XM - tx) * Math.min(1, Math.hypot(ty - p.y, cz - p.z) / 0.12) - uu * 0.14375 * Math.max(0, ty - p.y)) < 0.016; });
    for (e = 0; e < 40; e++) { var bh = -9, bp = null; bij.forEach(function (p) { var dy = cy - p.y, dz = cz - p.z, h; if (dy * dy + dz * dz < 1e-4 || (dy < 0.004 && dz < 0.015)) return; h = Math.atan2(dz, dy); if (h <= vorig + 0.02 && h > bh) { bh = h; bp = p; } }); if (!bp) break; LL += Math.hypot(cy - bp.y, cz - bp.z); vorig = bh; cy = bp.y; cz = bp.z; pl.push([cy, cz]); if (!li.length || Math.hypot(li[li.length - 1][0] - cy, li[li.length - 1][1] - cz) > 0.028) li.push([cy, cz]); }
    pin.push(li); LL += Math.max(0, cy - y0); SJ.push((LL + y0 - yh) / nv); EX.push(Math.max(0, LL - (ty - y0)));
    for (j = 0; j <= nv; j++) { var yy = y1 + (y0 - y1) * j / nv; for (e = 1; e < pl.length; e++) { var a0 = pl[e - 1], b0 = pl[e]; if (yy <= a0[0] && yy >= b0[0] && a0[0] - b0[0] > 1e-5 && (a0[1] - b0[1]) / (a0[0] - b0[0]) < 1.1) AZ[j * (nu / 2 + 1) + c] = a0[1] + (b0[1] - a0[1]) * (a0[0] - yy) / (a0[0] - b0[0]) - 0.014; } }
  }
  return { xm: XM, y1: y1, ys: nv / (y1 - y0), pin: pin, sj: SJ, ex: EX, g: V.klaar(), nu: nu, nv: nv, len: len, az: AZ, t: TT, bol: bol, keten: keten };
}
function mantelStof() { return new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 }); }
/* elke speler heeft zijn eigen rooster, want iedereen loopt anders */
function mantelEigen(k, I, H) {
  var g = new T.BufferGeometry(), a = I.g.attributes; ['position', 'normal', 'color'].forEach(function (n) { g.setAttribute(n, a[n].clone()); }); g.setIndex(I.g.index.clone()); g.attributes.position.setUsage(T.DynamicDrawUsage); g.attributes.normal.setUsage(T.DynamicDrawUsage);
  var bt = []; H.model.traverse(function (o) { if (o.isBone) { var n = MB.indexOf(kort(o)); if (n >= 0 && !bt[n]) bt[n] = o; } }); var nb = I.bol.length;
  return { i: I, g: g, bt: bt, inv: MB.map(function (n) { return k.inv[n]; }), A: MB.map(function () { return new T.Matrix4(); }), W: new T.Matrix4(), C: new Float32Array(nb * 4), Z: null, t: 0, w: 0, D: v3(0, -0.985, -0.16), E: v3(0, -1, 0), p: v3(0, 0, 0), v: v3(0, 0, 0), s: v3(0, 0, 0), er: 0, Y: new Float32Array(19 * (I.nv + 1)), Q: new Float32Array(19 * (I.nv + 1)), op: new Uint8Array(nb + 40) };
}
var PLOOI = new Float32Array(37).map(function (q, i) { return Math.cos((i / 18 - 1) * 14) * 0.017; }), KI = new Uint8Array(80), KR = new Float32Array(80), GR = [], DU = new Float32Array(37 * 27);
function mantelLeef(H3, dt, rust) {
  var L = H3.los.kostuum.mantel; L.dt = (L.dt || 0) + (dt || 0.016); if (rust && L.er) return; dt = L.dt; L.dt = 0;   /* rust = trage laptop: om het andere beeld */
  var I = L.i, m = L.m, A = L.A, C = L.C, nb = I.bol.length, nu = I.nu, nv = I.nv, nr = nv + 1, len = I.len, i, j, n, c; dt = klem(dt || 0.016, 0.004, 0.05);
  m.updateWorldMatrix(true, false); for (i = 0; i < L.bt.length; i++) if (L.bt[i] && MBE[i]) L.bt[i].updateWorldMatrix(true, false);
  var W = m.matrixWorld, e = W.elements, D = L.D, E = L.E, v = L.v, s = L.s, f = 1 - Math.exp(-7 * dt); if (!L.er) { L.er = 1; L.p.set(e[12], e[13], e[14]); }
  var vx = klem((e[12] - L.p.x) / dt, -8, 8), vz = klem((e[14] - L.p.z) / dt, -8, 8); L.p.set(e[12], e[13], e[14]); v.x += (vx - v.x) * f; v.z += (vz - v.z) * f;
  /* wat de stof voelt: naar beneden en tegen de wind, omgerekend naar het lichaam. D = aan de schouders (nooit naar voor), E = verder naar beneden, waar ze gewoon mag hangen */
  var gx = -v.x * 0.20, gy = -1, gz = -v.z * 0.20, l = Math.hypot(e[0], e[1], e[2]) || 1, x = (e[0] * gx + e[1] * gy + e[2] * gz) / l, y = (e[4] * gx + e[5] * gy + e[6] * gz) / l, z = (e[8] * gx + e[9] * gy + e[10] * gz) / l;
  E.y += (Math.min(y, -0.25) - E.y) * f; E.z += (z - E.z) * f; z = Math.min(z, -0.15); x = klem(x, -0.45, 0.45); y = Math.min(y, -0.25); n = Math.hypot(x, y, z); x /= n; y /= n; z /= n; s.x += ((x - D.x) * 70 - s.x * 11) * dt; s.y += ((y - D.y) * 70 - s.y * 11) * dt; s.z += ((z - D.z) * 70 - s.z * 11) * dt; D.x += s.x * dt; D.y += s.y * dt; D.z = Math.min(-0.13, D.z + s.z * dt);
  if (L.stil == null) L.stil = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); if (!L.stil) { L.w += (klem(Math.hypot(v.x, v.z) / 5, 0, 1) - L.w) * f; L.t = (L.t + dt * (1 + L.w * 1.6)) % 1000; }
  /* waar zitten billen en benen nu, gezien vanaf de rug? C = x, y, z, straal; Z = de z voor de stof: gaat een been weg, dan valt ze er rustig achteraan */
  var iW = L.W.copy(W).invert(); for (i = 0; i < MB.length; i++) if (L.bt[i]) A[i].multiplyMatrices(iW, L.bt[i].matrixWorld).multiply(L.inv[i]);
  var nieuw = !L.Z, Z = L.Z || (L.Z = new Float32Array(nb)), los = 1 - Math.exp(-9 * dt); for (i = 0; i < nb; i++) { var o = I.bol[i], q = o.p, M = A[o.b].elements; C[i * 4] = M[0] * q.x + M[4] * q.y + M[8] * q.z + M[12]; C[i * 4 + 1] = M[1] * q.x + M[5] * q.y + M[9] * q.z + M[13]; z = M[2] * q.x + M[6] * q.y + M[10] * q.z + M[14]; C[i * 4 + 2] = z; C[i * 4 + 3] = o.r + 0.014; Z[i] = nieuw || z < Z[i] ? z : Z[i] + (z - Z[i]) * los; }
  /* elke tweede baan: het touw */
  var t0 = Math.atan2(-D.z, -D.y), t1 = klem(Math.atan2(-E.z, -E.y), -0.7, 1.3), Y = L.Y, Q = L.Q, op = L.op, sx = D.x, sj;
  for (c = 0; c < 19; c++) {
    sj = I.sj[c]; len = sj * nv;
    var u = c / 9 - 1, li = I.pin[c], tx = I.t[c * 6], cy = I.t[c * 6 + 1], cz = I.t[c * 6 + 2], ty = cy, sp = 0, tf = t0; j = 0; op.fill(0);
    /* welke bollen liggen onder deze baan, en hoe breed zijn ze daar (ro)? */
    var kn = 0; for (i = 0; i < nb; i++) { var hang = ty - C[i * 4 + 1]; if (hang < 0.01) continue; var R = C[i * 4 + 3], dx = Math.abs(u * I.xm + (u * 0.14375 + sx) * hang - C[i * 4]), ro = dx < R * 0.7071 ? Math.sqrt(R * R - dx * dx) : R * 1.4142 - dx; if (ro < -0.10) continue; KI[kn] = i; KR[kn++] = ro; } for (i = 0; i < li.length; i++) { KI[kn] = nb + i; KR[kn++] = 0.021; }
    for (var beurt = 0; beurt < 22; beurt++) {
      var rest = len - sp, th = tf, bl = rest, best = -1, cs = Math.cos(th), sn = Math.sin(th);
      for (var kk = 0; kk < kn; kk++) {
        i = KI[kk]; if (op[i]) continue; var pn = i >= nb ? li[i - nb] : null, dy = cy - (pn ? pn[0] : C[i * 4 + 1]); if (dy < (pn ? -0.08 : 0.01)) continue; ro = KR[kk];
        var dz = cz - (pn ? pn[1] : Z[i]), d2 = dy * dy + dz * dz; if (dz * cs - dy * sn + ro <= 0 || d2 <= ro * ro + 1e-5) continue;   /* steekt niet voorbij het touw */ var a = Math.atan2(dz, dy) + Math.asin(ro / Math.sqrt(d2)); if (a <= th) continue; var ll = Math.sqrt(d2 - ro * ro), w = klem((rest + 0.05 - ll) / 0.08, 0, 1); if (w <= 0) continue; a = tf + (a - tf) * w; if (a > th) { th = a; bl = ll; best = i; cs = Math.cos(th); sn = Math.sin(th); }
      }
      th = Math.min(th, 2.1); var lang = best < 0 ? rest : Math.min(bl, rest); cs = Math.cos(th); sn = Math.sin(th); while (j < nr && j * sj <= sp + lang + 1e-5) { Y[c * nr + j] = cy - cs * (j * sj - sp); Q[c * nr + j] = cz - sn * (j * sj - sp); j++; }
      cy -= cs * lang; cz -= sn * lang; sp += lang; if (best < 0 || j >= nr) break; op[best] = 1; if (best < nb) tf = t1; else for (kk = nb; kk < best; kk++) op[kk] = 1;
    }
    for (; j < nr; j++) { Y[c * nr + j] = cy; Q[c * nr + j] = cz; }
  }
  /* stof knikt niet: hoeken zacht maken, langs de baan en opzij */
  for (n = 0; n < 2; n++) for (c = 0; c < 19; c++) { var py = Y[c * nr], pz = Q[c * nr]; for (j = 1; j < nv; j++) { i = c * nr + j; y = Y[i]; z = Q[i]; Y[i] = (py + 2 * y + Y[i + 1]) / 4; Q[i] = (pz + 2 * z + Q[i + 1]) / 4; py = y; pz = z; } }
  for (n = 0; n < 2; n++) for (c = 0; c < 19; c++) { py = Y[c * nr]; pz = Q[c * nr]; for (j = 1; j < 11; j++) { i = c * nr + j; y = Y[i]; z = Q[i]; Y[i] = (py + 2 * y + Y[i + 1]) / 4; Q[i] = (pz + 2 * z + Q[i + 1]) / 4; py = y; pz = z; } }   /* over de schouders extra rond */
  for (n = 0; n < 2; n++) for (j = 1; j < nr; j++) { py = Y[j]; pz = Q[j]; for (c = 0; c < 19; c++) { i = c * nr + j; y = Y[i]; z = Q[i]; var i2 = c < 18 ? i + nr : i; Y[i] = (py + 2 * y + Y[i2]) / 4; Q[i] = (pz + 2 * z + Q[i2]) / 4; py = y; pz = z; } }
  /* de grenzen van elke keten: ligt een punt daar buiten, dan hoeft er niets nagekeken te worden */
  for (var ke = 0; ke < I.keten.length; ke++) { var ket = I.keten[ke], gr = GR[ke] || (GR[ke] = new Float32Array(5)); gr[0] = gr[2] = gr[4] = 9; gr[1] = gr[3] = -9; for (n = 0; n < ket.length; n++) { i = ket[n] * 4; var r0 = C[i + 3]; gr[0] = Math.min(gr[0], C[i] - r0); gr[1] = Math.max(gr[1], C[i] + r0); gr[2] = Math.min(gr[2], C[i + 1] - r0); gr[3] = Math.max(gr[3], C[i + 1] + r0); gr[4] = Math.min(gr[4], C[i + 2] - r0); } }
  /* het rooster zelf, met plooien en wapperen, en als laatste: nergens in een been */
  var P = L.g.attributes.position.array, N = L.g.attributes.normal.array, b = nu + 1, half = b * nr, T1 = L.t, W1 = 0.10 + 0.9 * L.w, W2 = 0.018 * (1 + 2 * L.w);
  for (j = 0; j < nr; j++) for (i = 0; i <= nu; i++) {
    var uu = i / nu * 2 - 1, c0 = i >> 1, on = i & 1, sv = on ? j * (I.sj[c0] + I.sj[c0 + 1]) / 2 - (I.ex[c0] + I.ex[c0 + 1]) / 2 : j * I.sj[c0] - I.ex[c0]; if (sv < 0) sv = 0; var k0 = c0 * nr + j, xb = Math.min(1, j * I.sj[c0] / 0.12), X = I.t[i * 3] * (1 - xb) + uu * I.xm * xb + (uu * 0.14375 + sx) * sv; y = on ? (Y[k0] + Y[k0 + nr]) / 2 : Y[k0]; z = on ? (Q[k0] + Q[k0 + nr]) / 2 : Q[k0]; if (!j) { y = I.t[i * 3 + 1]; z = I.t[i * 3 + 2]; }
    z -= Math.sin(sv * 8 - T1 * 6 + uu * 2.3) * W1 * 0.05 * sv + Math.sin(sv * 3.2 - T1 * 2.3 - uu * 1.7) * W2 * sv + PLOOI[i] * sv; var zv = z, yk = (I.y1 - y) * I.ys; if (j && yk >= 0 && yk < nv) { var y2 = yk | 0, a0 = I.az[y2 * 19 + c0], a1 = I.az[(y2 + 1) * 19 + c0]; if (on) { a0 = Math.max(a0, I.az[y2 * 19 + c0 + 1]); a1 = Math.max(a1, I.az[(y2 + 1) * 19 + c0 + 1]); } if (a0 < 8 && a1 < 8) { a0 += (a1 - a0) * (yk - y2); if (z > a0) z = a0; } }
    for (ke = 0; ke < I.keten.length; ke++) { gr = GR[ke]; if (z < gr[4] || X < gr[0] || X > gr[1] || y < gr[2] || y > gr[3]) continue; ket = I.keten[ke]; for (n = 0; n < ket.length - 1; n++) {
      var g = ket[n] * 4, h = ket[n + 1] * 4, r1 = C[g + 3], r2 = C[h + 3], rm = r1 > r2 ? r1 : r2, za = C[g + 2], zb = C[h + 2]; if (z < (za < zb ? za : zb) - rm || (X < C[g] - rm && X < C[h] - rm) || (X > C[g] + rm && X > C[h] + rm) || (y < C[g + 1] - rm && y < C[h + 1] - rm) || (y > C[g + 1] + rm && y > C[h + 1] + rm)) continue; var bx = C[h] - C[g], by = C[h + 1] - C[g + 1], qx = X - C[g], qy = y - C[g + 1], q2 = bx * bx + by * by, tt = q2 > 1e-6 ? klem((qx * bx + qy * by) / q2, 0, 1) : 0, ex = qx - bx * tt, ey = qy - by * tt, rr = r1 + (r2 - r1) * tt, dd = rr * rr - ex * ex - ey * ey; if (dd > 0) { dd = za + (zb - za) * tt - Math.sqrt(dd); if (z > dd) z = dd; }
      if (zb < za) { dd = r2 * r2 - (X - C[h]) * (X - C[h]) - (y - C[h + 1]) * (y - C[h + 1]); if (dd > 0) { dd = zb - Math.sqrt(dd); if (z > dd) z = dd; } }
    } }
    n = (j * b + i) * 3; P[n] = X; P[n + 1] = y; P[n + 2] = zv; DU[j * b + i] = z - zv;
  }
  /* wat de stof wegduwt, duwt ook de stof ernaast mee: een glooiing in plaats van een scherpe hoek */
  for (j = 0; j < nr; j++) for (i = 0; i <= nu; i++) { n = j * b + i; if (i) DU[n] = Math.min(DU[n], DU[n - 1] + 0.006); if (j) DU[n] = Math.min(DU[n], DU[n - b] + 0.017); }
  for (j = nv; j >= 0; j--) for (i = nu; i >= 0; i--) { n = j * b + i; if (i < nu) DU[n] = Math.min(DU[n], DU[n + 1] + 0.006); if (j < nv) DU[n] = Math.min(DU[n], DU[n + b] + 0.017); }
  for (n = b; n < half; n++) P[n * 3 + 2] += Math.min(0, DU[n]);
  for (j = 0; j < nr; j++) for (i = 0; i <= nu; i++) { n = (j * b + i) * 3; var li = i ? n - 3 : n, re = i < nu ? n + 3 : n, bo = j ? n - b * 3 : n, on2 = j < nv ? n + b * 3 : n, ax = P[re] - P[li], ay = P[re + 1] - P[li + 1], az2 = P[re + 2] - P[li + 2], cx = P[on2] - P[bo], cy2 = P[on2 + 1] - P[bo + 1], cz2 = P[on2 + 2] - P[bo + 2], nx = ay * cz2 - az2 * cy2, ny = az2 * cx - ax * cz2, nz = ax * cy2 - ay * cx, nl = Math.hypot(nx, ny, nz) || 1, n2 = n + half * 3; nx /= nl; ny /= nl; nz /= nl; N[n] = nx; N[n + 1] = ny; N[n + 2] = nz; N[n2] = -nx; N[n2 + 1] = -ny; N[n2 + 2] = -nz; P[n2] = P[n]; P[n2 + 1] = P[n + 1]; P[n2 + 2] = P[n + 2]; }
  L.g.attributes.position.needsUpdate = true; L.g.attributes.normal.needsUpdate = true;
}

var FTIK = null; function fonkelTik(r, s, c) { var u = this.material.uniforms; if (!FTIK) FTIK = { v: new T.Vector2(), stil: !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) }; u.uT.value = window.FONKEL != null ? window.FONKEL : FTIK.stil ? 2 : performance.now() / 1000 % 10000; r.getDrawingBufferSize(FTIK.v); u.uS.value = FTIK.v.y * c.projectionMatrix.elements[5] / 2; this.material.uniformsNeedUpdate = true; }
function weg(l) { (l || []).forEach(function (m) { if (m.parent) m.parent.remove(m); if (m.userData.leeft) m.geometry.dispose(); if (m.material.userData.teken != null && m.material.map) m.material.map.dispose(); m.material.dispose(); }); }   /* het teken op een pet is een eigen plaatje: mee opruimen */
/* versie 275: hoe ver het hoofd steekt rond een hoed: 9 richtingen (vooraan tot achteraan) op 7 hoogtes (9 cm onder tot 9 cm boven de rand), plus 2,5 mm voor het haar */
function kopMaat(k, R) {
  if (R.kop) return R.kop; var A = R.kop = new Float32Array(63), O = k.kop.oor, i, j, n;
  if (!k.kop.zonderOor) k.kop.zonderOor = k.kop.p.filter(function (q) { return !(Math.abs(q[0]) > O.uit[0] - 0.021 && Math.abs(q[2] - O.uit[2]) < 0.034 && q[1] > O.lel[1] - 0.008 && q[1] < O.bov[1] + 0.008); });
  var schil = omhulsel(k.kop.zonderOor, R.c);
  for (i = 0; i < 9; i++) for (j = 0; j < 7; j++) { var f = i / 8 * PI, h = -0.09 + j * 0.03, a = -1.45, b = 1.45, e, s; for (n = 0; n < 14; n++) { e = (a + b) / 2; s = schil(R.F.clone().multiplyScalar(Math.cos(f) * Math.cos(e)).addScaledVector(R.X, Math.sin(f) * Math.cos(e)).addScaledVector(R.U, Math.sin(e)), 0); if (s * Math.sin(e) < h) a = e; else b = e; } A[j * 9 + i] = Math.max(0.02, s * Math.cos(e) + 0.0033); }
  return A;
}
/* een beugel die bij dit kapsel wat meer naar voren staat (r.kantel): dan ligt hij voor de knotjes en niet erdoor */
function kantelR(r, haar) {
  var R = r.R, a = r.kantel && r.kantel[haar]; if (!a) return R; if (R.kr) return R.kr; var x = new T.Vector3(1, 0, 0), c = R.c.clone().sub(R.draai).applyAxisAngle(x, a).add(R.draai), U = R.U.clone().applyAxisAngle(x, a);
  return R.kr = { c: c, U: U, F: R.F.clone().applyAxisAngle(x, a), X: R.X, d: U.dot(c), laag: R.laag, diep: R.diep };
}
/* de paardenstaart komt onder een dichte hoed uit in plaats van er half door: r.staart = hoeveel lager nog, voor een brede rand */
function staartTil(H, k, r) {
  var zs = r.R.c.z - r.R.diep - 0.014, top = -9; if (k.staart == null) { (H.cat.hairMesh || []).forEach(function (o) { var p = o.geometry.attributes.position; for (var i = 0; i < p.count; i++) if (p.getZ(i) < zs - 0.004) top = Math.max(top, p.getY(i)); }); k.staart = top; }
  var ra = r.R.c.y - r.R.diep * r.R.F.y; return k.staart < 0 ? null : v3(0, Math.min(-0.001, ra + 0.004 - (r.staart || 0) - k.staart), 0.012);
}
/* alles aandoen wat bij dit uiterlijk hoort; teken(wit) geeft het SwingLab-teken als canvas */
K.kleed = function (H, av, sc, teken) {
  var k = H.kl; if (!k) return; T = window.THREE; H.los = H.los || {}; av = K.nieuw(av); var tk = teken(true) ? 1 : 0;
  function vast(geo, mat, bot) { var ster = !!geo.attributes.aF, m = ster ? new T.Points(geo, mat) : new T.Mesh(geo, mat), b = null; if (ster) m.onBeforeRender = fonkelTik; H.model.traverse(function (o) { if (o.isBone && kort(o) === bot) b = o; }); m.matrixAutoUpdate = false; m.matrix.copy(k.inv[bot]); m.castShadow = !ster; m.receiveShadow = true; m.frustumCulled = false; b.add(m); return m; }
  function vel(geo, mat) { var m = new T.SkinnedMesh(geo, mat); H.thuis.add(m); m.bind(H.skel, new T.Matrix4()); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; return m; }
  ['kostuum', 'extra', 'bril', 'sieraad', 'pols', 'sokken'].forEach(function (slot) {
    var id = av[slot] || (slot === 'sokken' ? 'laag' : 'geen'), s = id + sc + tk + (/^(kattenoren|aureool|koptelefoon)$/.test(id) ? av.hair : ''); if (H.los[slot] && H.los[slot].s === s) return; if (H.los[slot]) weg(H.los[slot].l); var L = H.los[slot] = { s: s, l: [], r: null }; if (id === 'geen') return;
    var r = null; try { r = haal(k, slot, id, sc); } catch (e) { if (window.console) console.warn('SwingLab extra', slot, id, e); } if (!r) return; L.r = r;
    (r.d || []).concat(r.bot || [], r.los || []).forEach(function (q) {
      var m = maak(q[1], sc); if (m.userData.teken != null) { var c = teken(m.userData.teken); if (!c) return; var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; m.map = t; }
      var o = vast(q[0], m, q[2] || 'Head'); if (/teken|helder|gloed|licht|fonkel/.test(q[1])) { o.castShadow = false; o.renderOrder = q[1] === 'helder' ? 4 : q[1] === 'fonkel' ? 6 : 3; } L.l.push(o);
      if (q[3] && q[3][av.hair]) o.matrix.multiply(new T.Matrix4().makeTranslation(0, q[3][av.hair], 0));   /* oren boven een dikke bos haar uit */
      if (r.kantel && r.kantel[av.hair]) { var kc = r.R.draai; o.matrix.multiply(new T.Matrix4().makeTranslation(kc.x, kc.y, kc.z).multiply(new T.Matrix4().makeRotationX(r.kantel[av.hair])).multiply(new T.Matrix4().makeTranslation(-kc.x, -kc.y, -kc.z))); }
      if (slot === 'sieraad' && !q[2]) L.oor = 1;
    });
    (r.vel || []).forEach(function (q) {
      var n = q[1], kleur = sc; if (n.indexOf('sok_') === 0) kleur = SOKKL[n.slice(4)] || sc; else if (n === 'polsstof') kleur = id === 'polsbandwit' ? KLEUR.wit : id === 'polsbandzwart' ? KLEUR.zwart : sc; else if (n === 'armstof') kleur = '#1b1d22'; else if (n === 'onderstof') kleur = '#f1f2f3';
      var m = maak(n, kleur), o = q[2] ? vast(q[0], m, 'LeftForeArm') : vel(q[0], m); if (/^(vizier|licht|vleugel)$/.test(n)) { o.castShadow = false; o.renderOrder = 4; } L.l.push(o);
    });
    if (r.mantel) { if (!r.mantel.geo) r.mantel.geo = mantelGeo(k, r.mantel, r); var mt = L.mantel = mantelEigen(k, r.mantel.geo, H); mt.m = vast(mt.g, mantelStof(), 'Spine2'); mt.m.userData.leeft = 1; L.l.push(mt.m); }
  });
  /* een kostuum komt in de plaats van shirt en broek */
  var ko = !!(H.los.kostuum && H.los.kostuum.r); if (H.los.ko !== ko) {
    H.los.ko = ko; if (!H.los.stofM) { var mk = H.cat.shirt.concat(H.cat.boord, H.cat.bottom, H.cat.band); H.los.stofM = []; H.model.traverse(function (o) { if (o.isMesh && !o.userData.hideAlways && [].concat(o.material).some(function (m) { return mk.indexOf(m) >= 0; })) H.los.stofM.push(o); }); }
    H.los.stofM.forEach(function (o) { o.visible = !ko; });
  }
  if (H.decals) H.decals.forEach(function (d) { if (ko) d.mesh.visible = false; });
  /* oorbellen aan? Dan ligt lang haar achter het oor */
  var so = H.los.sieraad && H.los.sieraad.oor;
  if (!H.los.zool) { H.los.zool = { l: [] }; ['zool', 'onder'].forEach(function (n) { k.zolen[n].forEach(function (g) { var m = vel(g, new T.MeshStandardMaterial({ roughness: 0.75, side: T.DoubleSide })); m.userData.zool = n; H.los.zool.l.push(m); }); }); H.model.traverse(function (o) { if (o.isMesh && !o.userData.zool && /midsole|outsole/i.test(o.material.name || '')) { o.visible = false; o.userData.hideAlways = true; } }); }
  /* haar onder de hoed weg */
  var r = H.los.extra && H.los.extra.r; if (!(r && r.R)) r = H.los.bril && H.los.bril.r; var hoedje = !!(r && r.R), RR = hoedje && kantelR(r, av.hair), km = hoedje && kopMaat(k, RR), achter = !!so && achterOor(k, av), /* het eigen kapsel van de donkere vrouw is een vlecht, geen paardenstaart */ eigenH = !av.hair || av.hair === 'eigen', vl = av.hair === 'vlecht' || (eigenH && k.g === 'v' && k.donker), eigenV = eigenH && k.g === 'v' && !vl, O = k.kop.oor, til = hoedje && eigenV && r.weg[0] < 9 && r.weg[1] >= 9 && r.staart !== false ? staartTil(H, k, r) : null; (H.cat.hair || []).concat((H.extraMeshes || []).filter(function (m) { return !m.userData.baard; }).map(function (m) { m.material.userData.rust = m.userData.rust; return m.material; })).forEach(function (m) { K.haar(m); var u = m.userData.klh; if (achter) u.uAchter.value.set(O.uit[2] - 0.012, O.bov[1] - 0.034, 2.6); else u.uAchter.value.z = 0; if (m.userData.rust) { u.uRust.value.copy(m.userData.rust); u.uTerug.value.copy(m.userData.rust).invert(); } if (hoedje) { u.uVlak.value.set(RR.U.x, RR.U.y, RR.U.z, RR.d); u.uVal.value.set(r.val || (r.R.laag == null ? 0.055 : 0.032), r.R.laag != null ? 0 : r.weg[0] < 9 && r.weg[1] >= 9 ? 0.003 : 0.012, k.g === 'v' && (av.hair === 'lang' || vl) ? 0.002 : 0); u.uWeg.value.set(r.weg[0], r.weg[1]); u.uDruk.value.fromArray(r.druk || r.weg); u.uKop.value.set(km); u.uPers.value = r.voor != null ? r.voor : -9; u.uOorX.value = O.uit[0] + 0.0045; u.uOor.value.set(O.uit[2], (O.lel[1] + O.bov[1]) / 2, 0.020, (O.bov[1] - O.lel[1]) / 2 + 0.004); if (til) u.uTil.value.copy(til); else u.uTil.value.set(0, 0, 0); if (r.klep) u.uKlep.value.fromArray(r.klep); else u.uKlep.value.set(0, 0, 1); u.uLaag.value = r.R.laag == null ? -9 : r.R.laag; u.uStaart.value = r.voor != null ? r.voor : eigenV ? r.R.c.z - r.R.diep - 0.014 : -9; u.uMid.value.copy(RR.c); u.uVoor.value.copy(RR.F); u.uStraal.value.set(r.R.op(PI / 2, 0, 0.002).sub(r.R.c).length(), r.R.diep + 0.002, !eigenH || vl ? 1 : 0); } else { u.uWeg.value.set(9, 9); u.uStraal.value.z = 0; u.uTil.value.set(0, 0, 0); } });
  (H.cat.hairMesh || []).concat(H.extraMeshes || []).forEach(function (o) { o.castShadow = !hoedje && !achter; });
};
K.zool = function (H, a, b) { if (H.los && H.los.zool) H.los.zool.l.forEach(function (m) { m.material.color.set(m.userData.zool === 'zool' ? a : b); }); };
K._ = { rand: rand, Vorm: Vorm, snijd: snijd, velGeo: velGeo, omArm: omArm, langs: langs, breed: breed, kl: kl, v3: v3, klem: klem, trap: trap, huidBij: huidBij, ruis: ruisKaart };
})();
