/* SwingLab, versie 238: oudere iPhones en Macs (Safari voor 16.2, dus iOS 15 en ouder).
   Die kennen color-mix() niet. Safari slaat dan de hele regel over: vakken worden doorzichtig, de balk onderaan zwart (foto's van Victor, iPhone met iOS 15.8).
   Dit bestand laadt alleen op zo'n toestel, vlak na de stijl en voor er iets getekend is. Het herschrijft de stijl:
   - elke color-mix(in srgb, A p%, B) wordt een gewone rgba() met een rekensom per kleurkanaal;
   - elke kleurvariabele die in zo'n mengsel zit, krijgt haar kanalen erbij: --ink geeft ook --ink-r, --ink-g, --ink-b (en --ink-a als ze doorzichtig kan zijn).
   Zo blijft alles meeveranderen met de sport en met licht en donker. Nieuwe color-mix in de stijl werkt dus vanzelf ook hier.
   Nameten: Voorbeelden/bron/trofeeen/proef-oud.js vergelijkt elke kleur met een browser die color-mix wel kent. */
(function () {
  'use strict';
  if (window.SWINGLAB_OUD || (!window.SWINGLAB_OUDTEST && window.CSS && CSS.supports && CSS.supports('color', 'color-mix(in srgb, red, blue)'))) return;
  window.SWINGLAB_OUD = { fout: [] };
  var NAAM = { white: [255, 255, 255, 1], black: [0, 0, 0, 1], transparent: [0, 0, 0, 0] }, KAN = ['r', 'g', 'b', 'a'], DEF = {}, NODIG = {};

  /* het haakje dat bij s[i] = '(' hoort */
  function dicht(s, i) {
    var d = 0, q = '';
    for (; i < s.length; i++) {
      var c = s[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(') d++; else if (c === ')' && !--d) return i;
    }
    return -1;
  }
  /* knippen op t, maar niet binnen haakjes */
  function knip(s, t) {
    var uit = [], d = 0, van = 0, i;
    for (i = 0; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')') d--; else if (!d && (t === ' ' ? /\s/.test(s[i]) : s[i] === t)) { uit.push(s.slice(van, i)); van = i + 1; } }
    uit.push(s.slice(van)); return uit.map(function (x) { return x.trim(); }).filter(Boolean);
  }
  /* een kleur lezen: {c: [r, g, b, a]}, {v: naam, t: reserve} of {a, b, p}. Geen kleur = null */
  function kleur(s) {
    s = s.trim(); var m, d, l = s.toLowerCase();
    if (NAAM.hasOwnProperty(l)) return { c: NAAM[l] };
    if ((m = /^#([0-9a-f]{3,8})$/i.exec(s))) {
      var h = m[1]; if (h.length < 5) h = h.replace(/./g, '$&$&'); if (h.length !== 6 && h.length !== 8) return null;
      return { c: [0, 2, 4, 6].map(function (i) { var x = h.substr(i, 2); return i === 6 ? (x ? parseInt(x, 16) / 255 : 1) : parseInt(x, 16); }) };
    }
    if (!/\)$/.test(s) || dicht(s, s.indexOf('(')) !== s.length - 1) return null;
    if ((m = /^rgba?\(([^()]*)\)$/i.exec(s))) {
      d = m[1].split(/[\s,\/]+/).filter(Boolean); if (d.length < 3) return null;
      d = d.map(function (x, i) { return /%$/.test(x) ? parseFloat(x) * (i < 3 ? 2.55 : .01) : parseFloat(x); }); if (d.some(isNaN)) return null;
      return { c: [d[0], d[1], d[2], d.length > 3 ? d[3] : 1] };
    }
    if ((m = /^var\(\s*--([\w-]+)\s*(?:,([\s\S]*))?\)$/.exec(s))) {
      var t = m[2] == null ? null : kleur(m[2]); if (m[2] != null && !t) return null;
      return { v: m[1], t: t };
    }
    if (/^color-mix\(/i.test(s)) {
      d = knip(s.slice(10, -1), ','); if (d.length !== 3 || !/^in\s+srgb$/i.test(d[0])) return null;
      var een = deel(d[1]), twee = deel(d[2]); if (!een || !twee) return null;
      return { a: een.k, b: twee.k, p: een.p != null ? een.p : twee.p == null ? '.5' : '(1 - ' + twee.p + ')' };
    }
    return null;
  }
  /* 'var(--ink) 11%' geeft de kleur en het aandeel. Het aandeel kan ook een variabele zijn (--gpn): die krijgt er --gpn-n bij, als gewoon getal */
  function deel(s) {
    var w = knip(s, ' '), p = null, i, m;
    for (i = w.length - 1; i >= 0 && w.length > 1; i--) {
      if (/^[\d.]+%$/.test(w[i])) { p = getal(parseFloat(w[i]) / 100); w.splice(i, 1); break; }
      if ((m = /^var\(\s*--([\w-]+)\s*\)$/.exec(w[i])) && i > 0) { NODIG[m[1]] = 'n'; p = 'var(--' + m[1] + '-n)'; w.splice(i, 1); break; }
    }
    var k = w.length === 1 && kleur(w[0]); return k ? { k: k, p: p } : null;
  }
  function getal(x) { return String(+x.toFixed(5)); }
  /* is een kleur nooit doorzichtig? Wat de app zelf zet (setProperty, style="") is altijd een volle kleur */
  function vol(k, diep) {
    if (k.c) return k.c[3] === 1;
    if (k.a) return vol(k.a, diep) && vol(k.b, diep);
    if ((diep = diep || 0) > 8) return false;
    return (!k.t || vol(k.t, diep + 1)) && (DEF[k.v] || []).every(function (x) { return !!x && vol(x, diep + 1); });
  }
  function weg(k) { return !!k.c && k.c[3] === 0; }
  /* de rekensom voor een kanaal (0 tot 3) */
  function som(k, i) {
    if (k.c) return getal(k.c[i]);
    if (k.v) return i === 3 && vol(k) ? '1' : 'var(--' + k.v + '-' + KAN[i] + (k.t ? ',' + som(k.t, i) : '') + ')';
    var p = k.p, q = /^[\d.]+$/.test(p) ? getal(1 - p) : '(1 - ' + p + ')', va = vol(k.a), vb = vol(k.b);
    if (weg(k.b)) return i < 3 ? som(k.a, i) : va ? p : '(' + som(k.a, 3) + '*' + p + ')';
    if (weg(k.a)) return i < 3 ? som(k.b, i) : vb ? q : '(' + som(k.b, 3) + '*' + q + ')';
    if (va && vb) return i === 3 ? '1' : '(' + som(k.a, i) + '*' + p + ' + ' + som(k.b, i) + '*' + q + ')';
    var a = '(' + som(k.a, 3) + '*' + p + ' + ' + som(k.b, 3) + '*' + q + ')';
    return i === 3 ? a : '((' + som(k.a, i) + '*' + som(k.a, 3) + '*' + p + ' + ' + som(k.b, i) + '*' + som(k.b, 3) + '*' + q + ')/' + a + ')';
  }
  function reken(x) { return /^[\d.]+$/.test(x) ? x : 'calc(' + x + ')'; }
  function rgba(k) { return 'rgba(' + [0, 1, 2, 3].map(function (i) { return reken(som(k, i)); }).join(',') + ')'; }
  /* elke color-mix in een waarde vervangen */
  function vervang(w) {
    for (var i = w.indexOf('color-mix('), e, k; i >= 0; i = w.indexOf('color-mix(', i + 1)) {
      e = dicht(w, i + 9); k = e > 0 && kleur(w.slice(i, e + 1));
      if (k) w = w.slice(0, i) + rgba(k) + w.slice(e + 1); else SWINGLAB_OUD.fout.push(w.slice(i, i + 90));
    }
    return w;
  }
  /* welke variabelen zitten er in een kleur? */
  function namen(k) { if (k.v) { if (!NODIG[k.v]) NODIG[k.v] = 'k'; if (k.t) namen(k.t); } else if (k.a) { namen(k.a); namen(k.b); } }
  /* de kanalen van een variabele: [['--ink-r', '18'], ...] */
  function kanalen(n, w) {
    if (NODIG[n] === 'n') return /%\s*$/.test(w) ? [['--' + n + '-n', getal(parseFloat(w) / 100)]] : [];
    var k = kleur(w); if (!k) return [];
    return KAN.slice(0, vol({ v: n }) ? 3 : 4).map(function (c, i) { return ['--' + n + '-' + c, som(k, i)]; });
  }

  /* de stijl doorlopen: f krijgt elke 'naam:waarde' en geeft wat er in de plaats komt */
  function doorloop(css, f) {
    var uit = '', van = 0, d = 0, re = /["'(){};]/g, m, c;
    while ((m = re.exec(css))) {
      c = m[0];
      if (c === '"' || c === "'") { for (var i = m.index + 1; i < css.length && css[i] !== c; i++) if (css[i] === '\\') i++; re.lastIndex = i + 1; }
      else if (c === '(') d++; else if (c === ')') d--;
      else if (!d) {
        var stuk = css.slice(van, m.index), p = c === '{' ? -1 : stuk.indexOf(':');
        uit += (p > 0 ? f(stuk.slice(0, p).trim(), stuk.slice(p + 1).trim(), stuk) : stuk) + c; van = m.index + 1;
      }
    }
    return uit + css.slice(van);
  }
  function kaal(w) { return w.replace(/\s*!important\s*$/i, ''); }

  var stijlen = Array.prototype.slice.call(document.querySelectorAll('style')), css = stijlen.map(function (s) { return s.textContent.replace(/\/\*[\s\S]*?\*\//g, ''); });
  var ruw = {};
  css.forEach(function (t) {
    doorloop(t, function (n, w, stuk) {
      if (n.slice(0, 2) === '--') (ruw[n.slice(2)] = ruw[n.slice(2)] || []).push(kaal(w));
      for (var i = w.indexOf('color-mix('), e, k; i >= 0; i = w.indexOf('color-mix(', i + 1)) { e = dicht(w, i + 9); k = e > 0 && kleur(w.slice(i, e + 1)); if (k) namen(k); }
      return stuk;
    });
  });
  /* ook de variabelen waar die variabelen zelf naar verwijzen */
  for (var klaar = {}, rij; (rij = Object.keys(NODIG).filter(function (n) { return !klaar[n]; })).length;) rij.forEach(function (n) {
    klaar[n] = 1; if (NODIG[n] === 'n') return;
    DEF[n] = (ruw[n] || []).map(kleur); DEF[n].forEach(function (k) { if (k) namen(k); });
  });
  css.forEach(function (t, i) {
    stijlen[i].textContent = doorloop(t, function (n, w, stuk) {
      var extra = '', v = n.slice(2);
      if (n.slice(0, 2) === '--' && NODIG[v]) { var hard = kaal(w) !== w ? '!important' : ''; extra = kanalen(v, kaal(w)).map(function (x) { return ';' + x[0] + ':' + x[1] + hard; }).join(''); }
      return (w.indexOf('color-mix(') < 0 ? stuk : n + ':' + vervang(w)) + extra;
    });
  });

  /* kleuren die de app zelf zet: met setProperty, of in style="" van nieuwe stukken pagina */
  var zet = CSSStyleDeclaration.prototype.setProperty, haal = CSSStyleDeclaration.prototype.removeProperty;
  function bij(stijl, n, w, h) { if (NODIG[n]) kanalen(n, String(w)).forEach(function (x) { zet.call(stijl, x[0], x[1], h || ''); }); }
  CSSStyleDeclaration.prototype.setProperty = function (n, w, h) { zet.call(this, n, w, h || ''); if (String(n).slice(0, 2) === '--') bij(this, n.slice(2), w, h); };
  CSSStyleDeclaration.prototype.removeProperty = function (n) { var o = this, v = String(n).slice(2); if (NODIG[v] === 'k') KAN.forEach(function (c) { haal.call(o, n + '-' + c); }); return haal.call(this, n); };
  var lijst = Object.keys(NODIG);
  function eigen(e) { if (e.style) lijst.forEach(function (n) { var w = e.style.getPropertyValue('--' + n); if (w) bij(e.style, n, w.trim()); }); }
  if (window.MutationObserver) new MutationObserver(function (l) {
    l.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (e) {
      if (e.nodeType !== 1) return; if (e.hasAttribute('style')) eigen(e);
      if (e.firstElementChild) Array.prototype.forEach.call(e.querySelectorAll('[style*="--"]'), eigen);
    }); });
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
