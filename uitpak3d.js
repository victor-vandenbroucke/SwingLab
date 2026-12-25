/* SwingLab: de 3D-spelers uitpakken (versie 224).
   De bestanden in speler3d/ zijn gewone .glb-bestanden waarvan de vorm slim is opgeschreven: elk punt wordt voorspeld uit zijn buren en alleen het kleine verschil staat erin.
   Zo'n rij kleine getallen perst de website zelf heel klein. Dit stukje rekent alles terug en geeft een gewone .glb aan de GLTFLoader, zodat de rest van het spel niets merkt.
   Inpakken gebeurt met Voorbeelden/bron/speler/lichter.html. Verander je hier iets, pak dan alles opnieuw in en hoog VAST in sw.js op.
   - SwingPak.open(buffer)                          geeft de gewone .glb terug
   - SwingPak.laad(adres, klaar, voortgang, mis)    zoals GLTFLoader.load */
(function () {
'use strict';
var K = window.SwingPak = {};
/* een richting op twee getallen (achtvlak): zo is een normaal 2 in plaats van 6 bytes */
K.plat = function (x, y, z, S, uit) {
  var l = Math.abs(x) + Math.abs(y) + Math.abs(z); if (!l) { uit[0] = uit[1] = 0; return; } x /= l; y /= l;
  if (z < 0) { var a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b; }
  uit[0] = Math.round(x * S); uit[1] = Math.round(y * S);
};
K.bol = function (a, b, S, uit, o) {
  var x = a / S, y = b / S, z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { var p = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), q = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = p; y = q; }
  var l = 32767 / Math.sqrt(x * x + y * y + z * z); uit[o] = Math.round(x * l); uit[o + 1] = Math.round(y * l); uit[o + 2] = Math.round(z * l);
};
/* de gladde richting van het oppervlak zelf, over naden heen. Wat het model daarvan afwijkt, staat apart in het bestand */
K.glad = function (P, n, I, S) {
  var m = new Map(), id = new Int32Array(n), N = new Float64Array(n * 3), i, k, uit = new Int32Array(n * 2), q = [0, 0];
  for (i = 0; i < n; i++) { k = (P[i * 3] + 32768) * 4294967296 + (P[i * 3 + 1] + 32768) * 65536 + P[i * 3 + 2] + 32768; var j = m.get(k); if (j === undefined) m.set(k, j = i); id[i] = j; }
  for (i = 0; i < I.length; i += 3) {
    var a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    var x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (k = 0; k < 3; k++) { j = id[I[i + k]] * 3; N[j] += x; N[j + 1] += y; N[j + 2] += z; }
  }
  for (i = 0; i < n; i++) { j = id[i] * 3; K.plat(N[j], N[j + 1], N[j + 2], S, q); uit[i * 2] = q[0]; uit[i * 2 + 1] = q[1]; }
  return uit;
};
/* de driehoeken: vanaf een rand de volgende driehoek aanplakken. Per rand één cijfer: 0 nieuw punt, 1 en 2 sluit aan op de buur links of rechts, 3 hier houdt het op, 4 een bekend punt */
K.net = function (n, t, vraag, verwijs, zaad) {
  var I = new Uint32Array(t * 3), A = new Int32Array(n), B = new Int32Array(n), C = new Int32Array(n), open = new Map(), uitg = new Int32Array(n).fill(-1), ing = new Int32Array(n).fill(-1), st = [], nr = 0, w = 0, l0 = -1, l1 = -1, l2 = -1;
  function rand(x, y, z) { var r = y * n + x; if (open.has(r)) open.delete(r); else { open.set(x * n + y, z); uitg[x] = y; ing[y] = x; st.push(x, y, z); } }
  function zet(x, y, z) { I[w++] = x; I[w++] = y; I[w++] = z; rand(x, y, z); rand(y, z, x); rand(z, x, y); }
  function nieuw(a, b, c) { A[nr] = a; B[nr] = b; C[nr] = c; return nr++; }
  while (w < I.length) {
    if (!st.length) {
      var los = zaad(), s = [0, 0, 0], L = [l0, l1, l2];
      for (var k = 0; k < 3; k++) { var v = los ? verwijs() : 0; s[k] = v ? nr - v : k ? nieuw(s[0], l0 < 0 ? s[0] : L[k], l0 < 0 ? s[0] : l0) : nieuw(l0, l0, l0); }
      l0 = s[0]; l1 = s[1]; l2 = s[2]; zet(s[0], s[1], s[2]); continue;
    }
    var c = st.pop(), b = st.pop(), a = st.pop(); if (open.get(a * n + b) !== c) continue;
    var q = vraag(a, b, ing[a], uitg[b]); if (q === 3) continue;
    zet(b, a, q === 0 ? nieuw(a, b, c) : q === 1 ? ing[a] : q === 2 ? uitg[b] : nr - verwijs());
  }
  return { I: I, A: A, B: B, C: C };
};
K.open = function (buf) {
  var dv = new DataView(buf), jl = dv.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), P = J.extras && J.extras.pak; if (!P) return buf;
  var bin = 28 + jl, S = {}, o = bin; P.rij.forEach(function (r) { S[r[0]] = { d: new Uint8Array(buf, o, r[1]), i: 0 }; o += r[1]; });
  function byte(s) { return s.d[s.i++]; }
  function getal(s) { var v = s.d[s.i++], x; if (v === 255) { x = S.x; v = x.d[x.i] | x.d[x.i + 1] << 8 | x.d[x.i + 2] << 16; x.i += 3; } return v & 1 ? -(v + 1) / 2 : v / 2; }
  function lang(s) { var v = 0, m = 1, b; do { b = s.d[s.i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; }
  function ruw(s, n) { var b = S[s].d.slice(S[s].i, S[s].i + n); S[s].i += n; return b; }
  var stuk = [], lengte = 0; J.accessors = []; J.bufferViews = [];
  function kijk(b, extra) { var v = { buffer: 0, byteOffset: lengte, byteLength: b.byteLength }; if (extra) v.target = extra; J.bufferViews.push(v); stuk.push(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); lengte += b.byteLength + 3 & ~3; return J.bufferViews.length - 1; }
  function lijst(b, soort, type, n, norm, doel, mm) { var a = { bufferView: kijk(b, doel), componentType: soort, type: type, count: n }; if (norm) a.normalized = true; if (mm) { a.min = mm[0]; a.max = mm[1]; } J.accessors.push(a); return J.accessors.length - 1; }

  P.vorm.forEach(function (V, vi) {
    var n = V.n, i, k, trio = 0, rest = 0;
    var G = K.net(n, V.t, function () { if (!rest) { trio = byte(S.k); rest = 3; } var q = trio % 5; trio = (trio - q) / 5; rest--; return q; }, function () { return lang(S.r); }, function () { return byte(S.z); });
    var I = G.I, A = G.A, B = G.B, C = G.C, pr = J.meshes[V.m].primitives[V.p], at = pr.attributes = {};
    function voorspel(s, m) { var D = new Int32Array(n * m); for (var i = 0; i < n; i++) { var a = A[i] * m, b = B[i] * m, c = C[i] * m; for (var k = 0; k < m; k++) D[i * m + k] = getal(s) + (a < 0 ? 0 : D[a + k] + D[b + k] - D[c + k]); } return D; }
    /* plaats */
    var D = voorspel(S.p, 3), uit = new Int16Array(n * 4), mn = [9e9, 9e9, 9e9], mx = [-9e9, -9e9, -9e9];
    for (i = 0; i < n; i++) for (k = 0; k < 3; k++) { var v = Math.max(-32767, Math.min(32767, D[i * 3 + k] * V.q)); uit[i * 4 + k] = v; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
    at.POSITION = lijst(uit, 5122, 'VEC3', n, true, 34962, [mn, mx]); J.bufferViews[J.bufferViews.length - 1].byteStride = 8;
    /* richting */
    var N = V.g ? K.glad(D, n, I, V.s) : new Int32Array(n * 2), M = new Int16Array(n * 4), max = V.s;
    for (i = 0; i < n; i++) { for (k = 0; k < 2; k++) { v = getal(S.n) + (V.g ? N[i * 2 + k] : A[i] < 0 ? 0 : N[A[i] * 2 + k]); if (v > max) v -= 2 * max + 1; else if (v < -max) v += 2 * max + 1; N[i * 2 + k] = v; } K.bol(N[i * 2], N[i * 2 + 1], max, M, i * 4); }
    at.NORMAL = lijst(M, 5122, 'VEC3', n, true, 34962); J.bufferViews[J.bufferViews.length - 1].byteStride = 8;
    /* plek op het plaatje */
    if (V.u) { D = voorspel(S.u, 2); var U = V.u.length > 1 ? new Float32Array(n * 2) : new Uint16Array(n * 2); for (i = 0; i < n * 2; i++) U[i] = V.u.length > 1 ? V.u[1 + i % 2] + D[i] * V.u[0] : Math.round(D[i] * 65535 / V.u[0]); at.TEXCOORD_0 = lijst(U, V.u.length > 1 ? 5126 : 5123, 'VEC2', n, V.u.length < 2, 34962); }
    /* aan welke botten het vastzit, en hoe hard */
    var F = new Uint8Array(n * 4), W = new Uint8Array(n * 4);
    for (i = 0; i < n; i++) {
      var a = A[i] * 4, b = B[i] * 4, m = byte(S.j), e = i * 4, zelf = a >= 0 && F[a] === F[b] && F[a + 1] === F[b + 1] && F[a + 2] === F[b + 2] && F[a + 3] === F[b + 3], som = 0;
      for (k = 0; k < 4; k++) F[e + k] = m >> k & 1 ? byte(S.b) : a < 0 ? 0 : F[a + k];
      for (k = 0; k < 3; k++) { v = getal(S.w) + (a < 0 ? 0 : zelf ? W[a + k] + W[b + k] + 1 >> 1 : W[a + k]); W[e + k] = v; som += v; } W[e + 3] = 255 - som;
    }
    at.JOINTS_0 = lijst(F, 5121, 'VEC4', n, false, 34962); at.WEIGHTS_0 = lijst(W, 5121, 'VEC4', n, true, 34962);
    pr.indices = lijst(n < 65535 ? new Uint16Array(I) : I, n < 65535 ? 5123 : 5125, 'SCALAR', I.length, false, 34963);
  });
  /* botten in rust, en de bewegingen */
  J.skins.forEach(function (s) { s.inverseBindMatrices = lijst(ruw('f', s.joints.length * 64), 5126, 'MAT4', s.joints.length); });
  (P.beweeg || []).forEach(function (c) {
    var T = c.t.map(function (n) { var b = ruw('f', n * 4), f = new Float32Array(b.buffer, b.byteOffset, n); return lijst(b, 5126, 'SCALAR', n, false, 0, [[f[0]], [f[n - 1]]]); }), an = { name: c.n, samplers: [], channels: [] };
    c.k.forEach(function (q) {
      var n = c.t[q[1]], u; if (q[2]) u = lijst(ruw('f', n * 12), 5126, 'VEC3', n); else { var R = new Int16Array(n * 4); for (var k = 0; k < 4; k++) for (var i = 0; i < n; i++) R[i * 4 + k] = getal(S.a) + (i > 1 ? 2 * R[i * 4 + k - 4] - R[i * 4 + k - 8] : i ? R[k] : 0); u = lijst(R, 5122, 'VEC4', n, true); }
      an.channels.push({ sampler: an.samplers.length, target: { node: q[0], path: q[2] ? 'translation' : 'rotation' } }); an.samplers.push({ input: T[q[1]], output: u, interpolation: 'LINEAR' });
    });
    (J.animations || (J.animations = [])).push(an);
  });
  (J.images || []).forEach(function (im, i) { im.bufferView = kijk(ruw('i', P.beeld[i])); });
  delete J.extras; J.buffers = [{ byteLength: lengte }];
  var js = new TextEncoder().encode(JSON.stringify(J)), jp = js.length + 3 & ~3, R = new Uint8Array(28 + jp + lengte), rd = new DataView(R.buffer);
  rd.setUint32(0, 0x46546C67, true); rd.setUint32(4, 2, true); rd.setUint32(8, R.length, true); rd.setUint32(12, jp, true); rd.setUint32(16, 0x4E4F534A, true); R.fill(32, 20, 20 + jp); R.set(js, 20); rd.setUint32(20 + jp, lengte, true); rd.setUint32(24 + jp, 0x004E4942, true);
  stuk.forEach(function (b, i) { R.set(b, 28 + jp + J.bufferViews[i].byteOffset); });
  return R.buffer;
};
K.laad = function (adres, klaar, voortgang, mis) {
  var l = new window.THREE.FileLoader(); l.setResponseType('arraybuffer');
  l.load(adres, function (b) { try { new window.THREE.GLTFLoader().parse(K.open(b), '', klaar, mis); } catch (e) { if (mis) mis(e); } }, voortgang, mis);
};
})();
