/* SwingLab: kapsels op maat van elk hoofd (versie 234, vraag van Victor: sommige kapsels pasten alleen bij mannen, en er mochten er bij).
   Geen bestanden om te laden: het haar groeit op de schedel van de speler zelf, dus het past bij man en vrouw, licht en donker.
   Twee bouwstenen: VACHT (laagjes boven elkaar met gaatjes erin: afro, stoppels, krullend kort haar) en LOKKEN (draden langs een pad: krullen, dreads, vlechten, knotten).
   Gebruik: SwingKapsel.heeft(g, id) en SwingKapsel.maak(k, id) -> [[vorm, stof], ...]. k = de maten uit kleding3d.js (H3.kl). Nakijken: speler/kapsel.js in Voorbeelden/bron */
(function () {
'use strict';
var T, PI = Math.PI, KAP = window.SwingKapsel = {};
function klem(v, a, b) { return v < a ? a : v > b ? b : v; }
function trap(a, b, x) { x = klem((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
function mix(a, b, t) { return a + (b - a) * t; }
function v3(x, y, z) { return new T.Vector3(x, y, z); }
function toeval(z) { return function () { z = z + 0x6D2B79F5 | 0; var t = Math.imul(z ^ z >>> 15, 1 | z); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- het oor: de echte omtrek, van opzij gezien (versie 236) ---------- */
/* De huid rond het oor geeft een vlakke wang (vlak); wat er minstens 2,5 mm uitsteekt is oor. Alles ten opzichte van het punt dat het verst uitsteekt: z naar voor, y omhoog */
function oorMaat(c) {
  var E = c.oor.uit, Q = [], M = [], i, j, q, C = [0.010, -0.014], NR = 36, R = [], oor = [], K;
  function rho(z, y) { return Math.hypot((z - C[0]) / 0.019, (y - C[1]) / 0.030); }
  function rij(z, y) { z *= 25; y *= 25; return [1, z, y, z * z, z * y, y * y]; }
  c.p.forEach(function (p) { var z = p[2] - E[2], y = p[1] - E[1], x = Math.abs(p[0]); if (Math.abs(z - 0.01) < 0.06 && y > -0.05 && y < 0.06 && x > 0.045) Q.push([z, y, x]); });
  for (i = 0; i < 6; i++) M.push([0, 0, 0, 0, 0, 0, 0]);
  Q.forEach(function (p) { var r = rho(p[0], p[1]); if (r < 1.3 || r > 2.5) return; var b = rij(p[0], p[1]); for (i = 0; i < 6; i++) { for (j = 0; j < 6; j++) M[i][j] += b[i] * b[j]; M[i][6] += b[i] * p[2]; } });
  for (i = 0; i < 6; i++) { q = i; for (j = i + 1; j < 6; j++) if (Math.abs(M[j][i]) > Math.abs(M[q][i])) q = j; K = M[i]; M[i] = M[q]; M[q] = K; for (j = 0; j < 6; j++) if (j !== i) { var d = M[j][i] / (M[i][i] || 1e-9); for (q = i; q < 7; q++) M[j][q] -= d * M[i][q]; } }
  function vlak(z, y) { var b = rij(z, y), s = 0; for (var n = 0; n < 6; n++) s += b[n] * M[n][6] / (M[n][n] || 1e-9); return s; }
  Q.forEach(function (p) { if (rho(p[0], p[1]) < 1.6 && p[2] - vlak(p[0], p[1]) > 0.0025) oor.push(p); });
  /* omtrek: per richting het verste punt van het oor */
  for (i = 0; i < NR; i++) { var h = i / NR * 2 * PI, ver = 0; oor.forEach(function (p) { var z = p[0] - C[0], y = p[1] - C[1], a = Math.atan2(y, z) - h; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (a < 0.2) ver = Math.max(ver, Math.hypot(z, y) * Math.cos(a)); }); R.push(ver); }
  for (i = 0; i < NR; i++) if (!R[i]) { for (j = 1; j < NR / 2; j++) { var l = R[(i + NR - j) % NR], r = R[(i + j) % NR]; if (l || r) { R[i] = l && r ? (l + r) / 2 : l || r; break; } } if (!R[i]) R[i] = 0.02; }
  R = R.map(function (x, n) { return (R[(n + NR - 1) % NR] + 2 * x + R[(n + 1) % NR]) / 4; });
  var L = R.map(function (r, n) { var a = n / NR * 2 * PI; return [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r]; }), O = { L: L, C: C, vlak: vlak, zb: 9, zf: -9, top: -9, topz: 0 };
  L.forEach(function (p) { O.zb = Math.min(O.zb, p[0]); O.zf = Math.max(O.zf, p[0]); if (p[1] > O.top) { O.top = p[1]; O.topz = p[0]; } });
  O.binnen = function (z, y, m) { var a = Math.atan2(y - C[1], z - C[0]) / (2 * PI) * NR; a = (a + NR) % NR; var n = Math.floor(a), f = a - n; return Math.hypot(z - C[0], y - C[1]) < mix(R[n % NR], R[(n + 1) % NR], f) + (m || 0); };
  /* de bovenrand van het oor op plaats z */
  O.boven = function (z) { var y = -9; for (var n = 0; n < NR; n++) { var a = L[n], b = L[(n + 1) % NR]; if ((a[0] - z) * (b[0] - z) <= 0 && a[0] !== b[0]) y = Math.max(y, mix(a[1], b[1], (z - a[0]) / (b[0] - a[0]))); } return y; };
  return O;
}

/* ---------- de schedel: hoe ver is de huid in elke richting, zonder de oren ---------- */
var NA = 72, NE = 36;
function schedel(k) {
  if (k.schil) return k.schil;
  var c = k.kop, E = c.oor.uit, oor = oorMaat(c), zv = -9, za = 9, i, j, q; c.schedel.forEach(function (p) { if (p[1] < c.oy + 0.06) { zv = Math.max(zv, p[2]); za = Math.min(za, p[2]); } });
  var m = v3(0, c.oy + 0.02, (zv + za) / 2), R = new Float32Array(NA * (NE + 1)), P = [], bov = [E[0], E[1] + oor.top, E[2] + oor.topz];
  function punt(X, Y, Z) { var x = X - m.x, y = Y - m.y, z = Z - m.z, r = Math.hypot(x, y, z) || 1; if (r > 0.05) P.push(x / r, y / r, z / r, r); }
  /* het oor zelf telt niet mee: daar komt de vlakke huid eronder */
  c.p.forEach(function (p) { if (Math.abs(p[0]) > 0.045 && oor.binnen(p[2] - E[2], p[1] - E[1], 0.002)) return; punt(p[0], p[1], p[2]); });
  for (i = -0.02; i < 0.045; i += 0.005) for (j = -0.05; j < 0.03; j += 0.005) if (oor.binnen(i, j, 0.002)) { q = oor.vlak(i, j); punt(q, E[1] + j, E[2] + i); punt(-q, E[1] + j, E[2] + i); }
  for (j = 0; j <= NE; j++) for (i = 0; i < NA; i++) {
    var a = i / NA * 2 * PI, e = j / NE * PI - PI / 2, dx = Math.sin(a) * Math.cos(e), dy = Math.sin(e), dz = Math.cos(a) * Math.cos(e), s = 0.0028, w = 0, som = 0;
    for (var n = 0; n < 5 && w < 0.4; n++, s *= 3) { w = som = 0; for (q = 0; q < P.length; q += 4) { var t = 1 - (P[q] * dx + P[q + 1] * dy + P[q + 2] * dz); if (t < s * 5) { t = Math.exp(-t / s); w += t; som += t * P[q + 3]; } } }
    var mx = 0; for (q = 0; q < P.length; q += 4) if (P[q] * dx + P[q + 1] * dy + P[q + 2] * dz > 0.9975) mx = Math.max(mx, P[q + 3]);
    R[j * NA + i] = Math.max(w ? som / w : 0.09, mx - 0.0004);
  }
  /* een keer glad strijken, maar nooit onder de huid */
  var R1 = R.slice(); for (j = 1; j < NE; j++) for (i = 0; i < NA; i++) { var l = (i + NA - 1) % NA, r1 = (i + 1) % NA; R[j * NA + i] = Math.max(R1[j * NA + i], (R1[j * NA + i] * 2 + R1[j * NA + l] + R1[j * NA + r1] + R1[(j - 1) * NA + i] + R1[(j + 1) * NA + i]) / 6); }
  var S = k.schil = { m: m, oy: c.oy, top: c.top, hoog: c.top - c.oy, E: E, bov: bov, lel: c.oor.lel, aE: Math.atan2(E[0], E[2] - m.z), oor: oor, v: k.g === 'v', zv: zv, za: za };
  S.r = function (a, e) { a = a / (2 * PI); a = (a - Math.floor(a)) * NA; e = klem((e + PI / 2) / PI, 0, 1) * NE; var i0 = Math.floor(a), j0 = Math.min(NE - 1, Math.floor(e)), f = a - i0, g = e - j0, i1 = (i0 + 1) % NA; i0 %= NA; return mix(mix(R[j0 * NA + i0], R[j0 * NA + i1], f), mix(R[(j0 + 1) * NA + i0], R[(j0 + 1) * NA + i1], f), g); };
  S.d = function (a, e) { return v3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };
  S.op = function (a, e, dik) { return S.d(a, e).multiplyScalar(S.r(a, e) + (dik || 0)).add(m); };
  S.hoek = function (p) { var x = p.x - m.x, y = p.y - m.y, z = p.z - m.z, r = Math.hypot(x, y, z) || 1e-6; return [Math.atan2(x, z), Math.asin(klem(y / r, -1, 1)), r]; };
  /* richting loodrecht op de schedel */
  S.n = function (a, e) { var h = 0.06; if (e > 1.45) return v3(0, 1, 0); var u = S.op(a + h, e).sub(S.op(a - h, e)), w = S.op(a, Math.min(e + h, 1.5)).sub(S.op(a, e - h)); return w.cross(u).negate().normalize(); };
  /* de haarlijn: hoogte per richting (0 = voorhoofd, pi = nek), rond het oor heen */
  var H = S.hoog, vr = S.v, xs = oor.vlak(0.008, 0.008), sb = E[1] + oor.boven(oor.zf - 0.0015) - (vr ? 0.003 : 0.013);   /* onderkant van de bakkebaard */
  function hoekZ(z) { return Math.atan2(xs, E[2] + z - m.z); }   /* richting van een plaats naast het oor */
  var aF = S.aF = hoekZ(oor.zf + 0.0005), aB = S.aB = hoekZ(oor.zb + 0.0015), L = [[0, c.oy + H * 0.63], [0.3, c.oy + H * 0.64], [0.66, c.oy + H * (vr ? 0.60 : 0.655)], [aF - 0.36, c.oy + H * (vr ? 0.36 : 0.40)], [aF - 0.2, c.oy + H * 0.10], [aF - 0.11, sb], [aF, sb]];
  /* rond het oor: tegen de bovenrand, achteraan net onder de rand, en dan meteen naar beneden tot bij de oorlel */
  for (i = 1; i < 14; i++) { var zo = mix(oor.zf + 0.0005, oor.zb + 0.0015, i / 14); L.push([hoekZ(zo), Math.max(i < 3 ? sb : -9, E[1] + oor.boven(zo) + mix(0.0012, -0.0015, i / 14))]); }
  L.push([aB, E[1] + oor.boven(oor.zb + 0.0015) - 0.002], [aB + 0.035, c.oy - (vr ? 0.034 : 0.042)], [aB + 0.32, c.oy - (vr ? 0.052 : 0.058)], [PI + 0.01, c.oy - 0.074]);
  S.lijn = function (a) { a = Math.abs(a); if (a > PI) a = 2 * PI - a; for (var i = 1; i < L.length; i++) if (a <= L[i][0]) { var t = (a - L[i - 1][0]) / (L[i][0] - L[i - 1][0] || 1); return mix(L[i - 1][1], L[i][1], a > aF && a < aB ? t : trap(0, 1, t)); } return L[L.length - 1][1]; };
  S.eLijn = function (a, op) { var y = S.lijn(a) + (op || 0), lo = -1.2, hi = 1.5; for (var i = 0; i < 18; i++) { var e = (lo + hi) / 2; if (S.op(a, e).y < y) lo = e; else hi = e; } return (lo + hi) / 2; };
  /* hoe dik het laagje onder Sportief is (STIJL.onder): alleen rond het oor */
  S.onderDik = function (a, y) { a = Math.abs(a); var y0 = E[1] + oor.top; return mix(vr ? 0.0018 : 0.0024, 0.0006, Math.max(trap(y0 - 0.004, y0 + 0.02, y), trap(aB + 0.3, aB + 0.6, a), trap(aF - 0.2, aF - 0.35, a))); };
  /* nu richtingen rond het hoofd, dichter bij elkaar waar de haarlijn rond het oor draait */
  S.rond = function (nu) { var n = nu / 2, som = [0], M = 720, i, U = [], j = 0; function w(a) { return 1 + 1.6 * trap(aF - 0.3, aF - 0.05, a) * trap(aB + 0.3, aB + 0.08, a) + 3 * Math.exp(-Math.pow((a - aB - 0.01) / 0.05, 2)) + 1.5 * Math.exp(-Math.pow((a - aF) / 0.05, 2)); } for (i = 0; i < M; i++) som.push(som[i] + w((i + 0.5) / M * PI)); for (i = 0; i <= n; i++) { var d = som[M] * i / n; while (j < M - 1 && som[j + 1] < d) j++; U.push(klem((j + (d - som[j]) / (som[j + 1] - som[j])) / M, 0, 1) * PI); } for (i = n - 1; i > 0; i--) U.push(2 * PI - U[i]); return U; };
  /* hoort dit stuk haarlijn bij het oor? daar staat het haar meteen vol, elders loopt het zacht uit */
  S.bijOor = function (a) { a = Math.abs(a); if (a > PI) a = 2 * PI - a; return trap(aF - 0.06, aF, a) * trap(aB + 0.22, aB + 0.06, a); };
  return S;
}

/* ---------- stoffen ---------- */
var RUISGL = ['#if __VERSION__ >= 300', 'uniform highp sampler2D uRuis;',
'float kN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); ivec2 a = ivec2(i.xy + vec2(37.,17.) * i.z), m = ivec2(63); vec2 u = mix(mix(texelFetch(uRuis, a & m, 0).rg, texelFetch(uRuis, (a + ivec2(1,0)) & m, 0).rg, f.x), mix(texelFetch(uRuis, (a + ivec2(0,1)) & m, 0).rg, texelFetch(uRuis, (a + ivec2(1,1)) & m, 0).rg, f.x), f.y); return mix(u.x, u.y, f.z); }',
'#else', 'float kN(vec3 p){ return .5 + .25 * (sin(p.x * 2.1 + p.z) + sin(p.y * 1.9 + p.x * .7)); }', '#endif'].join('\n');
var BULT = 'vec3 hBult(vec3 pos, vec3 n, float kant, vec2 dh){ vec3 a = dFdx(pos), b = dFdy(pos), r1 = cross(b, n), r2 = cross(n, a); float det = dot(a, r1) * kant; return normalize(abs(det) * n - sign(det) * (dh.x * r1 + dh.y * r2)); }';
/* soort: 'vacht' of 'lok'. fr = fijnheid (per meter), dr = hoeveel gaatjes binnen en buiten, ruw = hoe dof, bult = reliëf */
KAP.stof = function (soort, o) {
  T = window.THREE; o = o || {}; var m = new T.MeshStandardMaterial({ color: '#5a3a22', roughness: o.ruw == null ? 0.78 : o.ruw, metalness: 0, vertexColors: true, side: soort === 'vacht' ? T.FrontSide : T.DoubleSide });
  m.name = 'kapsel'; var U = { uRuis: { value: window.SwingKleding._.ruis() }, uFr: { value: o.fr || 200 }, uDr: { value: new T.Vector2(o.dr ? o.dr[0] : 0.3, o.dr ? o.dr[1] : 0.7) }, uBult: { value: o.bult == null ? 0.0016 : o.bult }, uGl: { value: o.glans || 0 } };
  window.SwingKleding.haar(m); var hoed = m.onBeforeCompile;   /* onder een hoed verdwijnt dit haar net als het andere */
  m.onBeforeCompile = function (s) {
    hoed(s); Object.keys(U).forEach(function (n) { s.uniforms[n] = U[n]; });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aH; varying vec4 vH; varying vec3 vRr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = aH; vRr = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vH; varying vec3 vRr; uniform float uFr, uBult, uGl; uniform vec2 uDr; float hG = 0.;\n' + RUISGL + '\n' + BULT)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (soort === 'vacht' ?
        /* vH = wortel (xyz) en laag (w) ; de kleur van het punt: r = schaduw, g = hoe dicht het haar staat */
        'vec3 hq = vH.xyz * uFr; float hw = clamp(1.4 - max(max(fwidth(hq.x), fwidth(hq.y)), fwidth(hq.z)) * .8, 0., 1.); float hn = mix(.52, kN(hq) * .62 + kN(hq * 2.17 + 5.3) * .38, hw); if (hn < mix(uDr.x, uDr.y, vH.w) + (1. - vColor.g) * .75) discard; diffuseColor.rgb = diffuse * vColor.r * mix(.5, 1.06, smoothstep(.0, 1., vH.w)) * (.62 + .72 * smoothstep(.3, .75, hn)); hG = hn;'
        /* vH.x = rond de lok, y = langs de lok (m), z = nummer, w = 0 gewoon, 1 = vlecht, 2 = dread */
        : 'float ha = vH.x * 6.28318, hs; if (vH.w > 1.5) hs = kN(vec3(cos(ha) * 3. + 9., sin(ha) * 3. + 9., vH.y * 260. + vH.z * 7.)) * .8 + .1; else if (vH.w > .5) { float hz = fract(vH.x * 2.) - .5, hv = fract(vH.y * 72. + abs(hz) * 1.5 + vH.z); hs = smoothstep(0., .3, hv) * smoothstep(1., .72, hv) * smoothstep(0., .09, abs(hz)) * (.72 + .28 * kN(vec3(hv * 9., vH.y * 40., vH.z))); } else hs = kN(vec3(cos(ha) * uFr + 40., sin(ha) * uFr + 40., vH.y * 16. + vH.z * 7.)) * .7 + kN(vec3(cos(ha) * uFr * 2.1 + 90., sin(ha) * uFr * 2.1 + 90., vH.y * 22. + vH.z * 3.)) * .3; if (vColor.g < .99 && hs * .8 + .1 < 1. - vColor.g) discard; diffuseColor.rgb = diffuse * vColor.r * (.5 + .68 * hs); hG = hs;'))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = hBult(-vViewPosition, normal, faceDirection, vec2(dFdx(hG), dFdy(hG)) * uBult);');
    if (o.glans) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, uGl, smoothstep(.4, .8, hG));');
  };
  m.customProgramCacheKey = function () { return 'kl-kapsel-' + soort + (o.glans ? 'g' : ''); }; return m;
};

/* ---------- vacht ---------- */
/* P = punten op de huid, O = buitenkant (zelfde rooster van nu x nv, rond gesloten), lagen = lijst van 0 tot 1. ruimte: 0 = haar groeit recht uit de wortel, 1 = sponzig (afro). dicht(i) = 0 kaal tot 1 vol */
function vacht(P, O, nu, nv, lagen, o) {
  var n = P.length, L = lagen.length, pos = new Float32Array(n * L * 3), nor = new Float32Array(n * L * 3), h = new Float32Array(n * L * 4), col = new Float32Array(n * L * 3), I = [], ix = [], i, j, q, v = v3(0, 0, 0);
  for (j = 0; j < nv - 1; j++) for (i = 0; i < nu; i++) { var a = j * nu + i, b = j * nu + (i + 1) % nu, c = a + nu, d = b + nu; ix.push(a, b, c, b, d, c); }
  function normalen(X) { var N = X.map(function () { return v3(0, 0, 0); }), e1 = v3(0, 0, 0), e2 = v3(0, 0, 0); for (var t = 0; t < ix.length; t += 3) { e1.subVectors(X[ix[t + 1]], X[ix[t]]); e2.subVectors(X[ix[t + 2]], X[ix[t]]); e1.cross(e2); N[ix[t]].add(e1); N[ix[t + 1]].add(e1); N[ix[t + 2]].add(e1); }
    var top = v3(0, 0, 0); for (t = n - nu; t < n; t++) top.add(N[t]); for (t = n - nu; t < n; t++) N[t].copy(top); N.forEach(function (x) { x.normalize(); }); return N; }
  var NO = normalen(O), sch = o.schaduw || function () { return 1; }, dicht = o.dicht || function () { return 1; };
  for (q = 0; q < L; q++) { var t = lagen[q], rel = L > 1 ? q / (L - 1) : 1; for (i = 0; i < n; i++) {
    v.copy(P[i]).lerp(O[i], t); var z = q * n + i; pos[z * 3] = v.x; pos[z * 3 + 1] = v.y; pos[z * 3 + 2] = v.z; nor[z * 3] = NO[i].x; nor[z * 3 + 1] = NO[i].y; nor[z * 3 + 2] = NO[i].z;
    var w = o.ruimte || 0; h[z * 4] = mix(P[i].x, v.x, w); h[z * 4 + 1] = mix(P[i].y, v.y, w); h[z * 4 + 2] = mix(P[i].z, v.z, w); h[z * 4 + 3] = q === 0 && o.kern ? 0 : Math.max(0.001, rel); col[z * 3] = sch(i, rel); col[z * 3 + 1] = q === 0 && o.kern ? 2 : dicht(i, rel); col[z * 3 + 2] = 1; }
    for (i = 0; i < ix.length; i++) I.push(ix[i] + q * n); }
  var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('aH', new T.BufferAttribute(h, 4)); g.setIndex(I); g.userData.gedeeld = true; return g;
}
/* het haarveld van een hoofd: rooster van de haarlijn tot de kruin. a = richting, e = hoogtehoek, d = afstand tot de haarlijn (m) */
function veld(S, nu, nv, op) {
  var F = { nu: nu, nv: nv, P: [], a: [], e: [], d: [], n: [], o: [] }, i, j, E0 = [], A = S.rond(nu), H = [], q, x = v3(0, 0, 0), y = v3(0, 0, 0);
  for (i = 0; i < nu; i++) { E0.push(S.eLijn(A[i], op)); H.push(S.op(A[i], E0[i], 0.0015)); }
  for (j = 0; j < nv; j++) for (i = 0; i < nu; i++) {
    var a = A[i], t = Math.pow(j / (nv - 1), 1.25), e = mix(E0[i], PI / 2, t), p = S.op(a, e, 0.0015), d = 9, o = 0; F.P.push(p); F.e.push(e); F.n.push(S.n(a, e)); F.a.push(a > PI ? a - 2 * PI : a);
    /* echte afstand tot de haarlijn, niet alleen naar beneden: anders is het haar vlak achter het oor meteen dik */
    for (q = -16; q < 16; q++) { var u = (i + q + nu) % nu, h = H[u], h1 = H[(u + 1) % nu]; x.subVectors(h1, h); y.subVectors(p, h); var f = klem(y.dot(x) / (x.lengthSq() || 1), 0, 1), r = y.addScaledVector(x, -f).length(); if (r < d) { d = r; o = S.bijOor(mix(A[u], u === nu - 1 ? 2 * PI : A[u + 1], f)); } } F.d.push(d); F.o.push(o);
  }
  return F;
}
function lagen(van, tot, n) { var l = [], i; if (LICHT) n = Math.max(3, Math.round(n * 0.6)); for (i = 0; i < n; i++) l.push(mix(van, tot, i / (n - 1))); return l; }
/* een bol van vacht (afropuf, knotjes van kroeshaar) */
function bolVacht(c, R, as, kern, n, o) {
  var q = new T.Quaternion().setFromUnitVectors(v3(0, 1, 0), as), nu = 36, nv = 18, P = [], O = [], z = toeval(o.zaad || 5), i, j; for (j = 0; j < nv; j++) for (i = 0; i < nu; i++) { var a = i / nu * 2 * PI, e = mix(-1.25, PI / 2, j / (nv - 1)), d = v3(Math.sin(a) * Math.cos(e), Math.sin(e) * (o.plat || 0.94), Math.cos(a) * Math.cos(e)).applyQuaternion(q), b = 1 + 0.035 * Math.sin(a * 3 + 1 + e * 2) + 0.03 * Math.sin(a * 5 + e * 5); P.push(c.clone()); O.push(c.clone().addScaledVector(d, R * b)); }
  return vacht(P, O, nu, nv, lagen(kern, 1, n), Object.assign({ kern: 1, ruimte: 1, schaduw: function (i) { return mix(0.66, 1, trap(-1.2, 0.5, mix(-1.25, PI / 2, Math.floor(i / nu) / (nv - 1)))); } }, o));
}

/* ---------- lokken ---------- */
/* in een wedstrijd zie je een kapsel van ver: dan half zoveel punten en minder lagen (KAP.maak(k, id, true)) */
var LICHT = false;
function Lokken() { this.P = []; this.N = []; this.H = []; this.C = []; this.I = []; this.nr = 0; }
/* pts = pad, br = halve breedte (getal of functie van t), dik = halve dikte, naar(p, t) = de kant waar de platte zijde naar wijst, sch = schaduw(t), soort: 0 gewoon, 1 vlecht, 2 dread */
Lokken.prototype.lok = function (pts, br, dik, naar, sch, soort, kanten) {
  if (LICHT) { kanten = Math.max(4, Math.min(8, (kanten || 6) - 2)); if (pts.length > 12) pts = pts.filter(function (p, i) { return i % 2 === 0 || i === pts.length - 1; }); }
  var n = pts.length, K = kanten || 6, b = this.P.length / 3, i, j, tg = v3(0, 0, 0), bi = null, no = v3(0, 0, 0), l = 0, nr = this.nr++ * 0.37, x = v3(0, 0, 0);
  for (i = 0; i < n; i++) { var t = i / (n - 1), p = pts[i]; tg.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(); if (i) l += p.distanceTo(pts[i - 1]);
    var r = naar(p, t), nb = tg.clone().cross(r); if (nb.lengthSq() < 0.02) nb = bi ? bi.clone() : tg.clone().cross(v3(0.3, 0.2, 1)); nb.normalize(); if (bi) { if (nb.dot(bi) < 0) nb.negate(); nb.lerp(bi, 0.35).normalize(); } bi = nb; no.crossVectors(bi, tg).normalize();
    var w = typeof br === 'function' ? br(t) : br, d = typeof dik === 'function' ? dik(t) : dik == null ? w : dik, s = typeof sch === 'function' ? sch(t) : sch == null ? 1 : sch;
    for (j = 0; j <= K; j++) { var a = j / K * 2 * PI, ca = Math.cos(a), sa = Math.sin(a); x.copy(p).addScaledVector(bi, ca * w).addScaledVector(no, sa * d); this.P.push(x.x, x.y, x.z); x.set(0, 0, 0).addScaledVector(bi, ca * d).addScaledVector(no, sa * w).normalize(); this.N.push(x.x, x.y, x.z); this.H.push(j / K, l, nr, soort || 0); this.C.push(s, 1, 1); }
    if (i) for (j = 0; j < K; j++) { var q = b + (i - 1) * (K + 1) + j, u = q + K + 1; this.I.push(q, u, q + 1, q + 1, u, u + 1); } }
  return this;
};
Lokken.prototype.klaar = function () { var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.C, 3)); g.setAttribute('aH', new T.Float32BufferAttribute(this.H, 4)); g.setIndex(this.I); g.userData.gedeeld = true; return g; };
/* de weg van een lok die uit de schedel groeit en valt: blijft buiten het hoofd en uit het gezicht. o: lang, stap, val (hoe vlug hij naar beneden buigt), dik (afstand tot het hoofd), start (richting), gez (hoek van het gezicht) */
function pad(S, a, e, o) {
  var p = S.op(a, e, 0.002), d = (o.start || S.n(a, e)).clone().normalize(), L = [p.clone()], n = Math.max(3, Math.round(o.lang / o.stap)), g = v3(0, -1, 0), i, gez = o.gez == null ? S.aE - 0.4 : o.gez, vr = (o.start && o.start.voor) || 0;
  for (i = 0; i < n; i++) {
    d.lerp(g, o.val * (0.4 + i / n) * (1 - 0.6 * vr * (1 - i / n))).normalize(); var h0 = S.hoek(p); if (p.y > S.oy - 0.01) d.addScaledVector(S.d(h0[0], h0[1]), -(0.3 + 0.6 * vr) * klem((h0[2] - S.r(h0[0], h0[1]) - (o.dik || 0.008) * 1.2) / 0.02, 0, 1)).normalize();   /* haar heeft gewicht: het blijft tegen het hoofd */
    p = p.clone().addScaledVector(d, o.stap); var h = S.hoek(p);
    if (Math.abs(h[0]) < gez && p.y < S.lijn(h[0]) + 0.004 && h[1] < 1.2) { h[0] = Math.sign(h[0] || (a >= 0 ? 1 : -1)) * mix(Math.abs(h[0]), gez, 0.4); p.copy(S.d(h[0], h[1])).multiplyScalar(h[2]).add(S.m); }
    var r = S.r(h[0], h[1]) + (o.dik || 0.008) * Math.min(1, (i + 1) / 2) + (Math.abs(Math.abs(h[0]) - S.aE) < 0.32 && p.y < S.bov[1] + 0.012 ? 0.018 : 0); h = S.hoek(p);
    /* onder het hoofd: niet dichter bij de nek dan de achterkant van de haarlijn */
    if (h[2] < r) p.copy(S.d(h[0], h[1])).multiplyScalar(r).add(S.m);
    if (p.y < S.oy - 0.07) { var rr = Math.hypot(p.x, p.z - S.m.z + 0.02), m = 0.074 + (o.dik || 0); if (rr < m) { p.x *= m / rr; p.z = (p.z - S.m.z + 0.02) * m / rr + S.m.z - 0.02; } }
    d.subVectors(p, L[L.length - 1]).normalize(); L.push(p);
  }
  return L;
}
/* wortels gelijk verdeeld over het haar: [a, e, afstand tot de haarlijn] */
function wortels(S, n, rnd, op, schud) {
  var U = [], ga = PI * (3 - Math.sqrt(5)), N = Math.round(n * 2.1), i; for (i = 0; i < N; i++) { var y = 1 - 1.7 * (i + 0.5) / N, e = Math.asin(y), a = (ga * i) % (2 * PI); if (a > PI) a -= 2 * PI; a += (rnd() - 0.5) * (schud || 0.1) / Math.max(0.3, Math.cos(e)); e += (rnd() - 0.5) * (schud || 0.1); var l = S.eLijn(a, op); if (e > l) U.push([a, Math.min(e, 1.55), (e - l) * S.r(a, e)]); } return U;
}
/* langs het hoofd naar beneden, vooraan opzij en naar achter; op = hoeveel hij eerst van het hoofd af staat */
function valt(S, a, e, op, rnd) { var n = S.n(a, e), h = v3(n.x, 0, n.z); if (h.lengthSq() < 0.01) h.set(rnd() - 0.5, 0, rnd() - 0.6); h.normalize(); var d = v3(0, -1, 0).addScaledVector(n, n.y).add(h.multiplyScalar(0.6 * Math.max(0, n.y))), voor = trap(1.55, 0.8, Math.abs(a)) * trap(1.5, 1.15, e); if (d.lengthSq() > 1e-6) d.normalize(); d.lerp(v3(Math.sign(n.x || rnd() - 0.5) * 0.8, 0.1, -0.7), voor).normalize(); d.addScaledVector(n, op * (1 - 0.65 * voor)).normalize(); d.voor = voor; return d; }
function naarBuiten(S) { return function (p) { return v3(p.x - S.m.x, (p.y - S.m.y) * 0.8, p.z - S.m.z).normalize(); }; }
/* glad naar achteren gekamd haar, met lijnen naar een knot. doel(P) = het punt waar het haar van P naartoe loopt */
function gekamd(S, doel, o) {
  o = o || {}; var F = veld(S, 72, 24, o.op), P = F.P, O = [], i, C = [], n = P.length;
  for (i = 0; i < n; i++) { var D = doel(P[i]), as = D.clone().sub(S.m).normalize(), r = P[i].clone().sub(S.m), x = v3(1, 0, 0).cross(as).normalize(), y = as.clone().cross(x), w = Math.atan2(r.dot(y), r.dot(x)), dik = o.dikte ? o.dikte(F, i) : 0.0006 + (o.dik || 0.007) * trap(0, 0.034, F.d[i]) + 0.0012 * Math.sin(w * 21) * trap(0.004, 0.03, F.d[i]); O.push(P[i].clone().addScaledVector(F.n[i], dik)); C.push([w, P[i].distanceTo(D)]); }
  var g = vacht(P, O, F.nu, F.nv, [1], { schaduw: function (i) { return mix(0.72, 1, trap(0, 0.03, F.d[i])); } }), h = g.attributes.aH, cc = g.attributes.color, nr = v3(0, 0, 0);
  /* als lok getekend: lijnen langs de kam richting. Punten op de naad (hoek springt) zijn klein genoeg om niet op te vallen */
  for (i = 0; i < n; i++) { h.setXYZW(i, C[i][0] / (2 * PI), C[i][1], 0, 0); cc.setXY(i, mix(0.74, 1, trap(0, 0.03, F.d[i])) * (o.tint || 1), klem(mix(0.12, 1.02, trap(0, 0.012, F.d[i] + 0.012 * F.o[i])), 0, 1) * (o.dicht ? o.dicht(F, i) : 1)); } return g;
}
/* een knot: brede lokken die rond een bol draaien */
function knot(LK, c, as, R, o) {
  o = o || {}; var q = new T.Quaternion().setFromUnitVectors(v3(0, 1, 0), as), n = o.n || 9, i, j; function op(a, e, r) { return v3(Math.sin(a) * Math.cos(e), Math.sin(e) * 0.86, Math.cos(a) * Math.cos(e)).multiplyScalar(r).applyQuaternion(q).add(c); }
  for (i = 0; i < n; i++) { var L = [], a0 = i / n * 2 * PI; for (j = 0; j <= 16; j++) { var t = j / 16; L.push(op(a0 + t * 2.7, mix(-0.95, 1.5, t), R * (1 - 0.05 * Math.sin(t * PI) + 0.03 * (i % 2)))); } LK.lok(L, function (t) { return R * (0.12 + 0.34 * Math.sin(PI * (0.1 + 0.8 * t))); }, function (t) { return R * (0.05 + 0.2 * Math.sin(PI * (0.08 + 0.84 * t))); }, function (p) { return p.clone().sub(c).normalize(); }, function (t) { return mix(0.62, 1, trap(0, 0.4, t)) * mix(1, 0.74, trap(0.8, 1, t)); }, 0, 8); }
  /* binnenkant dicht, en een elastiek */
  var B = []; for (j = 0; j <= 10; j++) B.push(c.clone().addScaledVector(as, R * mix(-0.72, 0.72, j / 10))); LK.lok(B, function (t) { return R * 0.84 * Math.sqrt(Math.max(0.01, 1 - Math.pow(t * 2 - 1, 2))); }, null, function () { return Math.abs(as.x) > 0.7 ? v3(0, 0, 1) : v3(1, 0, 0); }, 0.45, 0, 12);
  var El = []; for (j = 0; j <= 20; j++) El.push(op(j / 20 * 2 * PI, -1.08, R * 1.0)); LK.lok(El, 0.0042, 0.0042, function (p) { return p.clone().sub(c).normalize(); }, 0.12, 2, 6); return LK;
}

/* ---------- de kapsels ---------- */
var STIJL = {
  /* onder Sportief: vol en tegen het oor aan, hogerop flinterdun (dan vult het enkel de gaatjes), en niets waar het voorhoofd bloot hoort te zijn */
  onder: function (S) {
    var D = S.op(PI, S.v ? 0.42 : 0.95, 0.004); function dicht(F, i) { var a = Math.abs(F.a[i]); return Math.max(trap(0.016, 0.028, F.d[i]) * (a < S.aF - 0.2 ? 1 : 0), trap(S.aF - (S.v ? 0.02 : 0.24), S.aF - (S.v ? 0 : 0.14), a)) * Math.max(trap(S.aB + 0.42, S.aB + 0.3, a), trap(0.02, 0.03, F.d[i])); }
    return [[gekamd(S, function () { return D; }, { dikte: function (F, i) { return S.onderDik(F.a[i], F.P[i].y); }, dicht: dicht, tint: S.v ? 0.62 : 0.6 }), stof('lok', { fr: S.v ? 40 : 64, ruw: S.v ? 0.62 : 0.85, bult: 0.0005 })]];
  },
  afro: function (S) {
    var F = veld(S, 72, 30, 0), v = S.v, c = S.m.clone().add(v3(0, v ? 0.012 : 0.012, v ? -0.012 : -0.008)), R = v ? [0.142, 0.150, 0.146] : [0.120, 0.127, 0.128], O = F.P.map(function (p, i) {
      var d = p.clone().sub(c).normalize(), r = 1 / Math.hypot(d.x / R[0], d.y / R[1], d.z / R[2]), b = 1 + 0.02 * Math.sin(F.a[i] * 4 + F.e[i] * 3) + 0.018 * Math.sin(F.a[i] * 7 - F.e[i] * 6), uit = c.clone().addScaledVector(d, r * b), q = klem(F.d[i] / (v ? 0.062 : 0.052), 0, 1); q = Math.sqrt(1 - (1 - q) * (1 - q)); return p.clone().lerp(uit, 0.03 + 0.97 * q); });
    return [[vacht(F.P, O, F.nu, F.nv, lagen(0.7, 1, 11), { kern: 1, ruimte: 1, schaduw: function (i) { return mix(0.55, 1, trap(-0.5, 0.7, F.e[i])); } }), stof('vacht', { fr: v ? 185 : 205, dr: [0.26, 0.66], ruw: 0.95, bult: 0.003 })]];
  },
  buzz: function (S) { return stoppels(S, 0.0042, 0.9); },
  fade: function (S) {
    var F = veld(S, 72, 30, 0.002), O = [], D = [], y0 = S.oy + S.hoog * 0.34, y1 = S.oy + S.hoog * 0.78; F.P.forEach(function (p, i) { var h = trap(y0, y1, p.y), ach = trap(1.9, 3, Math.abs(F.a[i])), rnd = trap(0, 0.02, F.d[i]); O.push(p.clone().addScaledVector(F.n[i].clone().lerp(v3(0, 1, 0.12), 0.45 * h).normalize(), (0.0022 + 0.024 * h + 0.004 * trap(0.3, 0.8, h) * Math.sin(p.x * 160) * Math.sin(p.z * 150)) * mix(0.4, 1, rnd))); D.push(klem(mix(0.4, 1.06, trap(S.oy - 0.06, y0 + 0.012, p.y)), 0, 1.1)); });
    return [[vacht(F.P, O, F.nu, F.nv, lagen(0.12, 1, 14), { ruimte: 0.45, dicht: function (i, r) { return D[i]; }, schaduw: function (i) { return mix(0.8, 1, trap(y0, y1, F.P[i].y)); } }), stof('vacht', { fr: 330, dr: [0.12, 0.62], ruw: 0.9, bult: 0.0018 })]];
  },
  krullen: function (S) {
    var rnd = toeval(41), LK = new Lokken(), v = S.v, B = naarBuiten(S), F = veld(S, 60, 20, 0.002), y1 = S.oy + S.hoog * 0.5;
    var O = F.P.map(function (p, i) { return p.clone().addScaledVector(F.n[i], (v ? 0.016 : mix(0.004, 0.016, trap(S.oy, y1, p.y))) * trap(-0.002, 0.03, F.d[i]) + 0.001); });
    wortels(S, v ? 165 : 190, rnd, v ? 0.006 : 0.012, 0.16).forEach(function (q) {
      var a = q[0], e = q[1], p = S.op(a, e), bv = trap(S.oy - 0.02, y1, p.y), lang = v ? mix(0.085, 0.15, trap(0.2, 1.3, e)) * (0.85 + 0.3 * rnd()) : mix(0.012, 0.043, bv) * (0.8 + 0.45 * rnd()), voor = Math.abs(a) < 0.9 ? 1 : 0;
      var st = S.n(a, e).multiplyScalar(v ? 1 : 1.2).add(v3((rnd() - 0.5) * 0.7 + (v ? Math.sign(p.x || rnd() - 0.5) * 0.7 * voor : 0), v ? 0.45 : 0.35, (rnd() - 0.5) * 0.6 + (v ? -0.7 : 0.1) * voor));
      var L = pad(S, a, e, { lang: lang, stap: 0.0042, val: v ? 0.13 : 0.1, dik: v ? 0.014 + 0.012 * rnd() : 0.010 + 0.006 * rnd(), start: st, gez: v ? S.aE - 0.34 : 0 }), W = [], hr = v ? 0.0072 : 0.0055, ph = rnd() * 6.28, kant = rnd() < 0.5 ? -1 : 1, bi = v3(0, 0, 0), no = v3(0, 0, 0), t = v3(0, 0, 0);
      L.forEach(function (x, i) { t.subVectors(L[Math.min(L.length - 1, i + 1)], L[Math.max(0, i - 1)]).normalize(); bi.crossVectors(t, Math.abs(t.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0)).normalize(); no.crossVectors(bi, t); var f = ph + kant * i * 1.12, h = hr * Math.min(1, i / 2.5) * mix(1, 0.72, i / L.length); W.push(x.clone().addScaledVector(bi, Math.cos(f) * h).addScaledVector(no, Math.sin(f) * h)); });
      var c = new T.CatmullRomCurve3(W), m = Math.max(7, Math.round(W.length * 1.35)), w0 = v ? 0.0060 : 0.0050, diep = 0.8 + 0.25 * rnd(); LK.lok(c.getPoints(m), function (t) { return w0 * (t > 0.8 ? mix(1, 0.3, (t - 0.8) / 0.2) : 1); }, function (t) { return w0 * 0.72 * (t > 0.8 ? mix(1, 0.3, (t - 0.8) / 0.2) : 1); }, B, function (t) { return diep * mix(0.5, 1.02, trap(0, 0.55, t)); }, 0, 5);
    });
    return [[vacht(F.P, O, F.nu, F.nv, lagen(0.3, 1, 5), { kern: 1, ruimte: 0.6, schaduw: function () { return 0.6; } }), stof('vacht', { fr: 230, dr: [0.2, 0.55], ruw: 0.95 })], [LK.klaar(), stof('lok', { fr: 3.2, ruw: 0.62, bult: 0.0009 })]];
  },
  boxbraids: function (S) {
    var rnd = toeval(31), LK = new Lokken(), B = naarBuiten(S);
    wortels(S, 165, rnd, 0.005, 0.04).forEach(function (q) {
      var a = q[0], e = q[1], lang = mix(0.13, 0.245, trap(-0.4, 1.4, e)) * (0.96 + 0.08 * rnd()), L = pad(S, a, e, { lang: lang, stap: 0.0085, val: 0.3, dik: 0.006 + 0.008 * rnd(), start: valt(S, a, e, 0.12, rnd), gez: S.aE - 0.32 }), c = new T.CatmullRomCurve3(L), dp = 0.84 + 0.2 * rnd();
      LK.lok(c.getPoints(Math.round(L.length * 1.2)), function (t) { return 0.0047 * (t > 0.94 ? 0.6 : 1); }, null, B, function (t) { return dp * mix(0.6, 1, trap(0, 0.3, t)); }, 1, 6);
    });
    return stoppels(S, 0.0026, 1).concat([[LK.klaar(), stof('lok', { ruw: 0.7, bult: 0.0014 })]]);
  },
  dreads: function (S) {
    var rnd = toeval(77), LK = new Lokken(), v = S.v, B = naarBuiten(S), F = veld(S, 60, 18, 0.001), O = F.P.map(function (p, i) { return p.clone().addScaledVector(F.n[i], 0.0045 * trap(-0.002, 0.02, F.d[i]) + 0.0006); });
    wortels(S, v ? 118 : 104, rnd, 0.007, 0.07).forEach(function (q) {
      var a = q[0], e = q[1], p = S.op(a, e), lang = v ? mix(0.12, 0.215, trap(-0.4, 1.4, e)) : mix(0.055, 0.12, trap(-0.4, 1.4, e)); lang *= 0.9 + 0.2 * rnd();
      var L = pad(S, a, e, { lang: lang, stap: 0.0085, val: 0.2, dik: 0.009 + 0.012 * rnd(), start: valt(S, a, e, 0.5, rnd), gez: S.aE - 0.3 }), c = new T.CatmullRomCurve3(L), w0 = (v ? 0.0072 : 0.0074) * (0.86 + 0.28 * rnd()), f = rnd() * 9, diep = 0.82 + 0.22 * rnd();
      LK.lok(c.getPoints(Math.round(L.length * 1.5)), function (t) { return w0 * (1 + 0.1 * Math.sin(t * 34 + f)) * (t > 0.88 ? mix(1, 0.45, (t - 0.88) / 0.12) : 1) * mix(0.8, 1, trap(0, 0.15, t)); }, null, B, function (t) { return diep * mix(0.55, 1, trap(0, 0.35, t)); }, 2, 7);
    });
    return [[vacht(F.P, O, F.nu, F.nv, lagen(0.4, 1, 4), { kern: 1, ruimte: 0.4, schaduw: function () { return 0.55; } }), stof('vacht', { fr: 300, dr: [0.2, 0.55], ruw: 0.95 })], [LK.klaar(), stof('lok', { ruw: 0.92, bult: 0.0012 })]];
  },
  knot: function (S) {
    var e = S.v ? 1.08 : 0.72, D = S.op(PI, e, 0.004), as = S.d(PI, e).add(v3(0, S.v ? 0.25 : 0.12, 0)).normalize(), R = S.v ? 0.040 : 0.032, LK = new Lokken(); knot(LK, D.clone().addScaledVector(as, R * 0.82), as, R, { n: 9 });
    return [[gekamd(S, function () { return D; }, { dik: 0.008 }), stof('lok', { fr: 24, ruw: 0.6, bult: 0.0007 })], [LK.klaar(), stof('lok', { fr: 3.4, ruw: 0.58, bult: 0.0009 })]];
  },
  knotjes: function (S) {
    var LK = new Lokken(), D = [-1, 1].map(function (s) { return S.op(s * 1.75, 0.86, 0.004); }), as = D.map(function (d) { return d.clone().sub(S.m).normalize().add(v3(0, 0.2, 0)).normalize(); }); D.forEach(function (d, i) { knot(LK, d.clone().addScaledVector(as[i], 0.024), as[i], 0.034, { n: 8 }); });
    return [[gekamd(S, function (p) { return D[p.x < 0 ? 0 : 1]; }, { dik: 0.008 }), stof('lok', { fr: 24, ruw: 0.6, bult: 0.0007 })], [LK.klaar(), stof('lok', { fr: 3.4, ruw: 0.58, bult: 0.0009 })]];
  },
  puf: function (S) {
    var D = S.op(PI, 1.02, 0.004), as = S.d(PI, 1.02).add(v3(0, 0.1, 0)).normalize(), LK = new Lokken(), El = [], j, q = new T.Quaternion().setFromUnitVectors(v3(0, 1, 0), as); for (j = 0; j <= 20; j++) El.push(v3(Math.sin(j / 20 * 2 * PI) * 0.026, 0.004, Math.cos(j / 20 * 2 * PI) * 0.026).applyQuaternion(q).add(D)); LK.lok(El, 0.006, 0.006, function (p) { return p.clone().sub(D).normalize(); }, 0.12, 2, 7);
    return [[gekamd(S, function () { return D; }, { dik: 0.007 }), stof('lok', { fr: 26, ruw: 0.7, bult: 0.0009 })], [LK.klaar(), stof('lok', { ruw: 0.8 })], [bolVacht(D.clone().addScaledVector(as, 0.056), 0.090, as, 0.72, 10, { plat: 0.86 }), stof('vacht', { fr: 190, dr: [0.26, 0.66], ruw: 0.95, bult: 0.003 })]];
  },
  /* vlechtjes strak op het hoofd, van voor naar achter */
  cornrows: function (S) {
    var LK = new Lokken(), B = naarBuiten(S), n = S.v ? 9 : 10, i, j; for (i = 0; i < n; i++) {
      var x = (i - (n - 1) / 2) / ((n - 1) / 2), a0 = x * (S.aE - 0.42), L = [], e0 = S.eLijn(a0, 0.003), kant = Math.sign(x) || 1, a1 = PI - Math.abs(x) * 0.62, m = 30;
      /* een boog over het hoofd: elk vlechtje blijft in zijn eigen baan */
      var s0 = S.d(a0, e0), s1 = S.d(kant * a1, S.eLijn(a1, 0.012)), h = v3(x * 0.92, Math.sqrt(Math.max(0.05, 1 - x * x * 0.72)), -0.12).normalize();
      for (j = 0; j <= m; j++) { var t = j / m, d = s0.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(h, 2 * t * (1 - t) * 1.25).addScaledVector(s1, t * t).normalize(), q = [Math.atan2(d.x, d.z), Math.asin(klem(d.y, -1, 1))]; L.push(S.op(q[0], q[1], 0.003)); }
      if (S.v) { var p = L[L.length - 1].clone(), r = v3(p.x * 2.2, -1, -0.5).normalize(); for (j = 1; j <= 9; j++) { p = p.clone().addScaledVector(r, 0.0075); r.lerp(v3(0, -1, 0), 0.25).normalize(); L.push(p); } }
      var c = new T.CatmullRomCurve3(L), w = S.v ? 0.0066 : 0.0062; LK.lok(c.getSpacedPoints(S.v ? 58 : 46), function (t) { return w * mix(0.55, 1, trap(0, 0.1, t)) * (t > 0.93 ? mix(1, 0.4, (t - 0.93) / 0.07) : 1); }, function (t) { return 0.0056 * mix(0.5, 1, trap(0, 0.1, t)) * (t > 0.93 ? mix(1, 0.4, (t - 0.93) / 0.07) : 1); }, B, 1, 1, 8);
    }
    return stoppels(S, 0.0024, 0.78).concat([[LK.klaar(), stof('lok', { ruw: 0.7, bult: 0.0016 })]]);
  },
  hanenkam: function (S) {
    var rnd = toeval(19), LK = new Lokken(), n = 30, i, r; for (r = 0; r < 3; r++) for (i = 0; i < n; i++) {
      var t = (i + (r === 1 ? 0.5 : 0) + rnd() * 0.3) / n, e0 = S.eLijn(0, 0.004), boog = mix(e0, PI - S.eLijn(PI, 0.012), t), a = boog > PI / 2 ? PI : 0, e = boog > PI / 2 ? PI - boog : boog, p = S.op(a, e, -0.002), d = S.d(a, e), hg = (0.05 + 0.045 * Math.sin(PI * klem(t * 0.9 + 0.12, 0, 1))) * (0.86 + 0.24 * rnd()), x = (r - 1) * 0.0075, u = d.clone().add(v3((r - 1) * -0.05 + (rnd() - 0.5) * 0.06, 0.12, (rnd() - 0.5) * 0.2)).normalize(), L = [], j, kr = (rnd() - 0.5) * 0.012;
      p.x += x; for (j = 0; j <= 7; j++) L.push(p.clone().addScaledVector(u, hg * j / 7).add(v3(0, 0, -0.012 * Math.pow(j / 7, 2) + kr * Math.pow(j / 7, 2)))); (function (dp) { LK.lok(L, function (q) { return 0.0105 * Math.pow(1 - q, 0.55) + 0.0004; }, function (q) { return 0.0045 * Math.pow(1 - q, 0.6) + 0.0003; }, function () { return v3(1, 0, 0); }, function (q) { return dp * mix(0.42, 1.05, trap(0, 0.6, q)); }, 0, 6); })(0.85 + 0.25 * rnd());
    }
    return stoppels(S, 0.0024, 0.72).concat([[LK.klaar(), stof('lok', { fr: 3.5, ruw: 0.62, bult: 0.001 })]]);
  },
  /* korte coupe met een scheiding opzij: lokken die vanaf de kruin over het hoofd liggen */
  kort: function (S) {
    var rnd = toeval(61), LK = new Lokken(), B = naarBuiten(S), F = veld(S, 72, 26, 0.002), kr = S.d(PI, 1.18), sch = 0.034, y0 = S.oy - 0.075, y1 = S.oy + S.hoog * 0.35;
    var D = F.P.map(function (p) { return klem(mix(0.55, 1.06, trap(y0, y0 + 0.05, p.y)), 0, 1.1); }), O = F.P.map(function (p, i) { return p.clone().addScaledVector(F.n[i], mix(0.0035, 0.008, trap(y0, y1, p.y)) * mix(0.5, 1, trap(0, 0.015, F.d[i]))); });
    wortels(S, 400, rnd, 0.003, 0.09).forEach(function (q) {
      var a = q[0], e = q[1], p = S.op(a, e, 0.002), hoog = trap(S.oy + S.hoog * 0.12, S.oy + S.hoog * 0.6, p.y); if (hoog < 0.08) return;
      var voor = trap(S.m.z - 0.01, S.zv - 0.015, p.z) * trap(1.3, 0.7, Math.abs(a)), kant = p.x > sch ? 1 : -1, lang = mix(0.020, 0.046, hoog) * (0.85 + 0.3 * rnd()) * (1 + 0.35 * voor), N = 8, L = [p.clone()], x = p.clone(), vol = 0.0045 + 0.0045 * rnd() * hoog + 0.007 * voor;
      for (var i = 1; i <= N; i++) {
        var h = S.hoek(x), n = S.n(h[0], h[1]), nx = S.d(h[0], h[1]), u = nx.clone().sub(kr); u.add(v3(kant * (1.5 * voor + 0.25 * hoog), 0, -0.35 * voor)).add(v3((rnd() - 0.5) * 0.22, 0, (rnd() - 0.5) * 0.22)); u.addScaledVector(n, -u.dot(n)).normalize();
        x = x.clone().addScaledVector(u, lang / N); h = S.hoek(x); var t = i / N, r = S.r(h[0], h[1]) + 0.002 + vol * Math.sin(PI * Math.min(1, 0.12 + t * 0.8)); x.copy(S.d(h[0], h[1])).multiplyScalar(r).add(S.m);
        var lijn = S.lijn(h[0]) + 0.001; if (x.y < lijn && Math.abs(h[0]) < S.aE + 0.2) { h = S.hoek(x); x.copy(S.d(h[0], h[1] + (lijn - x.y) / h[2])).multiplyScalar(r).add(S.m); }
        L.push(x);
      }
      var dp = 0.84 + 0.26 * rnd(), w = 0.0066 + 0.003 * rnd(); LK.lok(L, function (t) { return w * mix(0.7, 1, trap(0, 0.25, t)) * Math.pow(1 - t, 0.45) + 0.0004; }, function (t) { return 0.0027 * Math.pow(1 - t, 0.5) + 0.0003; }, B, function (t) { return dp * mix(0.6, 1.03, trap(0, 0.55, t)); }, 0, 6);
    });
    return [[vacht(F.P, O, F.nu, F.nv, lagen(0.12, 1, 7), { ruimte: 0, dicht: function (i) { return D[i]; }, schaduw: function (i) { return mix(0.92, 0.62, trap(y0, y1, F.P[i].y)); } }), stof('vacht', { fr: 560, dr: [0.12, 0.52], ruw: 0.9, bult: 0.0007 })], [LK.klaar(), stof('lok', { fr: 3.6, ruw: 0.5, bult: 0.0009 })]];
  },
  /* steil haar tot aan de kin: elke lok loopt van de scheiding over het hoofd naar beneden en draait onderaan naar binnen */
  bob: function (S) {
    var rnd = toeval(47), LK = new Lokken(), B = naarBuiten(S), kin = S.oy - 0.100, px = 0.030, th0 = S.eLijn(0.3, 0.004), th1 = PI / 2 + 0.5;
    function oor(a, y) { var q = (Math.abs(a) - S.aE) / 0.42; return 0.017 * Math.exp(-q * q) * trap(S.oy + 0.055, S.oy + 0.012, y); }
    [1, -1].forEach(function (kant) {
      var N = kant > 0 ? 96 : 116; for (var i = 0; i < N; i++) {
        var u = klem((i + rnd() * 0.9) / N, 0, 1), A = kant * mix(S.aE - 0.50, PI + 0.12, u), v = Math.pow(u, 0.75), th = mix(th0, th1, v), d0 = v3(px / 0.1 + kant * 0.02, Math.sin(th), Math.cos(th)).normalize(), d1 = S.d(A, -0.02), laag = 0.0045 + 0.0085 * rnd(), hk = Math.acos(klem(d0.dot(d1), -1, 1)), L = [], j, h, p, r;
        for (j = 0; j <= 10; j++) {
          var t = j / 10, sl = Math.sin(hk), d = d0.clone().multiplyScalar(Math.sin((1 - t) * hk) / sl).addScaledVector(d1, Math.sin(t * hk) / sl); h = S.hoek(d.clone().add(S.m)); r = S.r(h[0], h[1]); p = d.clone().multiplyScalar(r).add(S.m);
          var lijn = S.lijn(h[0]) + 0.003; if (Math.abs(h[0]) < S.aE - 0.45 && p.y < lijn) { h[1] += (lijn - p.y) / h[2] / Math.max(0.4, Math.cos(h[1])) * (h[2] / r); r = S.r(h[0], h[1]); }
          p = S.d(h[0], h[1]).multiplyScalar(r + laag * mix(0.35, 1, trap(0, 0.35, t)) + oor(h[0], p.y)).add(S.m); L.push(p);
        }
        var e = L[10], a = Math.atan2(e.x - S.m.x, e.z - S.m.z), rr = Math.hypot(e.x - S.m.x, e.z - S.m.z), eind = kin + 0.006 * rnd() - 0.012 * (1 - u);
        for (j = 1; j <= 6; j++) { var s = j / 6, rs = rr + 0.005 * Math.sin(PI * s * 0.8) - 0.013 * Math.pow(trap(0.55, 1, s), 1.4) + oor(a, S.oy) - oor(a, e.y); L.push(v3(S.m.x + Math.sin(a) * rs, mix(e.y, eind, s), S.m.z + Math.cos(a) * rs)); }
        (function (dp, w) { LK.lok(new T.CatmullRomCurve3(L).getPoints(20), function (t) { return w * mix(0.45, 1, trap(0, 0.3, t)) * (t > 0.92 ? mix(1, 0.6, (t - 0.92) / 0.08) : 1); }, function (t) { return 0.0024 * mix(0.5, 1, trap(0, 0.3, t)); }, B, function (t) { return dp * mix(0.7, 1.03, trap(0, 0.4, t)); }, 0, 6); })(0.88 + 0.18 * rnd(), 0.0115 + 0.004 * rnd());
      }
    });
    return stoppels(S, 0.003, 1.2).concat([[LK.klaar(), stof('lok', { fr: 4.6, ruw: 0.5, bult: 0.0006 })]]);
  },
  kuif: function (S) {
    var rnd = toeval(23), LK = new Lokken(), B = naarBuiten(S), F = veld(S, 72, 26, 0.002), y0 = S.oy + S.hoog * 0.30, y1 = S.oy + S.hoog * 0.74, D = [], O = F.P.map(function (p, i) { var h = trap(y0, y1, p.y); D.push(klem(mix(0.6, 1.06, trap(S.oy - 0.06, y0 + 0.006, p.y)), 0, 1.1)); return p.clone().addScaledVector(F.n[i], (0.003 + 0.011 * h) * mix(0.5, 1, trap(0, 0.02, F.d[i]))); });
    var lijst = wortels(S, 250, rnd, 0.004, 0.13).filter(function (q) { var p = S.op(q[0], q[1]); return p.y > S.oy + S.hoog * 0.63; }); lijst.sort(function (p, q) { return S.op(p[0], p[1]).z - S.op(q[0], q[1]).z; });
    lijst.forEach(function (q) {
      var p = S.op(q[0], q[1], 0.002), vz = trap(S.m.z - 0.05, S.zv - 0.01, p.z), hg = mix(0.019, 0.062, vz) * (0.88 + 0.24 * rnd()), u = v3(p.x * 3.2 + (rnd() - 0.5) * 0.16, mix(0.45, 1.05, vz), mix(-0.9, 0.30, vz)).normalize(), L = [p.clone()], j, x = p.clone(), bocht = v3((rnd() - 0.5) * 0.12 + p.x * 1.2, -0.06, -1).normalize();
      for (j = 1; j <= 9; j++) { x = x.clone().addScaledVector(u, hg / 9 * 1.25); u.lerp(bocht, 0.10 + 0.05 * j / 9).normalize(); var h = S.hoek(x), r = S.r(h[0], h[1]) + 0.010 + 0.006 * vz; if (h[2] < r) x.copy(S.d(h[0], h[1])).multiplyScalar(r).add(S.m); L.push(x); }
      var dp = 0.86 + 0.24 * rnd(), w = mix(0.0058, 0.0084, vz) + 0.0025 * rnd(); LK.lok(L, function (t) { return w * Math.pow(1 - t, 0.5) * mix(0.75, 1, trap(0, 0.3, t)) + 0.0005; }, function (t) { return 0.0036 * Math.pow(1 - t, 0.5) + 0.0004; }, B, function (t) { return dp * mix(0.46, 1.04, trap(0, 0.6, t)); }, 0, 6);
    });
    return [[vacht(F.P, O, F.nu, F.nv, lagen(0.15, 1, 7), { ruimte: 0, dicht: function (i) { return D[i]; }, schaduw: function (i) { return mix(0.9, 0.6, trap(y0, y1, F.P[i].y)); } }), stof('vacht', { fr: 520, dr: [0.12, 0.55], ruw: 0.9, bult: 0.0008 })], [LK.klaar(), stof('lok', { fr: 3.4, ruw: 0.55, bult: 0.0009 })]];
  }
};
function stof(soort, o) { return function () { return KAP.stof(soort, o); }; }
function stoppels(S, dik, vol) {
  var F = veld(S, 64, 24, 0.001), O = F.P.map(function (p, i) { return p.clone().addScaledVector(F.n[i], dik); });
  return [[vacht(F.P, O, F.nu, F.nv, lagen(0.02, 1, 5), { dicht: function (i) { return vol * mix(0.62, 1.02, trap(0, 0.022, F.d[i] + 0.022 * F.o[i])); } }), stof('vacht', { fr: 760, dr: [0.16, 0.5], ruw: 0.95, bult: 0.0006 })]];
}
KAP.LIJST = { m: ['kort', 'afro', 'buzz', 'hanenkam', 'cornrows', 'fade', 'krullen', 'kuif', 'dreads', 'knot'], v: ['bob', 'afro', 'cornrows', 'krullen', 'dreads', 'knot', 'knotjes', 'puf', 'boxbraids'] };
/* onder deze kapsels uit een bestand komt een dun laagje eigen haar (STIJL.onder), enkel bij de lichte modellen: hun haar stopte voor en achter het oor te vroeg */
KAP.ONDER = { eigen: 1 };
/* Lang en Vlecht komen uit een bestand. Bij de vlecht hing de pony voor een oog: die gaat nu opzij. rust = van de maten van het bestand naar die van het lichaam */
KAP.pony = function (k, naam, geo, rust) {
  T = window.THREE; if (naam !== 'braid01' && naam !== 'long01') return geo; k.pony = k.pony || {}; if (k.pony[naam]) return k.pony[naam];
  var S = schedel(k), g = geo.clone(), a = new T.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3), t = rust.clone().invert(), v = v3(0, 0, 0), i, som = 0;
  for (i = 0; i < a.count; i++) { v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(rust); var h = S.hoek(v); if (Math.abs(h[0]) < 0.6 && v.y < S.oy && v.y > S.oy - 0.05) som += Math.sign(h[0]); }
  for (i = 0; i < a.count; i++) {
    v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(rust); var q = S.hoek(v);
    if (naam === 'braid01') { var kant = som < 0 ? -1 : 1, x = q[0] * kant, gr = 0.86, van = -0.45; if (x > van && x < gr + 0.35) { var naar = mix(gr - 0.1, gr + 0.35, (x - van) / (gr + 0.35 - van)), f2 = 1 - trap(S.oy + S.hoog * 0.16, S.oy + S.hoog * 0.62, v.y), nx = mix(x, naar, f2) * kant, r = Math.max(q[2], S.r(nx, q[1]) + 0.008); v.copy(S.d(nx, q[1])).multiplyScalar(r).add(S.m); } }
    /* nooit in de schedel, anders schijnt de huid erdoor */
    q = S.hoek(v); if (v.y > S.lijn(q[0]) && q[2] < S.r(q[0], q[1]) + 0.005) v.copy(S.d(q[0], q[1])).multiplyScalar(S.r(q[0], q[1]) + 0.005).add(S.m);
    v.applyMatrix4(t); a.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('position', a); g.userData.gedeeld = true; return (k.pony[naam] = g);
};
/* het eigen haar van het model (Sportief) net boven dat laagje houden. Eén keer per model */
KAP.til = function (k, geo, rust) {
  if (geo.userData.getild) return; geo.userData.getild = true; T = window.THREE; var S = schedel(k), P = geo.attributes.position, a = new T.BufferAttribute(new Float32Array(P.count * 3), 3), t = rust.clone().invert(), v = v3(0, 0, 0), i;
  for (i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); var o = v.clone(); v.applyMatrix4(rust); var q = S.hoek(v), r = S.r(q[0], q[1]) + 0.0024 + S.onderDik(q[0], v.y); if (v.y > S.oy - 0.07 && q[2] < r) o.copy(S.d(q[0], q[1]).multiplyScalar(r).add(S.m)).applyMatrix4(t); a.setXYZ(i, o.x, o.y, o.z); }
  geo.setAttribute('position', a);
};
KAP.heeft = function (g, id) { return (KAP.LIJST[g] || []).indexOf(id) >= 0; };
KAP.maak = function (k, id, licht) {
  T = window.THREE; k.kapsel = k.kapsel || {}; var s = id + (licht ? '-' : ''); if (!k.kapsel[s]) { var S = schedel(k); LICHT = !!licht; try { k.kapsel[s] = STIJL[id](S); } finally { LICHT = false; } } return k.kapsel[s];
};
KAP._ = { schedel: schedel, STIJL: STIJL };
})();
