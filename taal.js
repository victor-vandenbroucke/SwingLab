/* SwingLab in vier talen (versie 259). De app zelf is in het Nederlands geschreven; dit bestand zet elke tekst om net voor je hem ziet.
   In het Nederlands doet het niets. De vertalingen staan in taal-en.js, taal-fr.js en taal-es.js (gemaakt uit Voorbeelden/bron/taal, daar aanpassen).
   In een vertaling: {} = iets dat verandert (naam, getal), # = een getal. {1} {2} of #1 #2 = in een andere volgorde.
   Tekst die een speler zelf typte zit tussen twee onzichtbare tekens (TAAL.eigen) of in een vak met translate="no": die blijft altijd zoals ze is. */
(function () {
  'use strict';
  var TALEN = ['nl', 'en', 'fr', 'es'], LOC = { nl: 'nl-BE', en: 'en-GB', fr: 'fr-FR', es: 'es-ES' }, W = window.TAAL_WOORD = window.TAAL_WOORD || {};
  var ver = (/[?&]v=([\w.]+)/.exec((document.currentScript || {}).src || '') || [])[1] || '', nu = 'nl', D = null, KL = null, P = [], cache = new Map(), oud = new WeakMap(), oudA = new WeakMap(), kijker = null, mis = new Map(), na = [];
  var EIGEN = '\u2060', NUM = /\d+(?:[.,:\/]\d+)*/g, LET = /[A-Za-z\u00C0-\u024F]/, ATT = ['aria-label', 'placeholder', 'title', 'alt'];
  var NIET = '[translate="no"],script,style,textarea,[lang]:not(html)', NAMEN = '', WIE = Object.create(null), VAST = /^(Speler( \d+)?|Bot( \d+)?|Partner|AI([ -].*)?)$/,   /* VAST: namen die de app zelf geeft, die worden wel vertaald */ KLINK = /^[aeiou\u00C0-\u00C5\u00C8-\u00CF\u00D2-\u00D6\u00D9-\u00DC\u00E0-\u00E5\u00E8-\u00EF\u00F2-\u00F6\u00F9-\u00FC]/i;
  function geldig(t) { return TALEN.indexOf(t) >= 0 ? t : ''; }
  function lees() { try { return geldig((/[?&]taal=(\w\w)\b/.exec(location.search) || [])[1]) || geldig(localStorage.getItem('swinglab.taal')) || 'nl'; } catch (e) { return 'nl'; } }

  /* ---------- een tekst opzoeken ---------- */
  function laden(t) {   /* het woordenboek klaarzetten: vaste zinnen in een lijst, zinnen met {} als patroon */
    D = Object.create(null); KL = Object.create(null); P = []; cache = new Map(); var w = W[t]; if (!w) { D = null; return; }
    Object.keys(w).forEach(function (k) {
      if (k.indexOf('{}') < 0) { D[k] = w[k]; KL[k.toLowerCase()] = w[k]; return; }
      var los = k.split(/\{\}|#/).map(function (x) { return x.trim(); }).sort(function (a, b) { return b.length - a.length; })[0] || '', n = 0;
      P.push({ k: k, los: los, uit: w[k], lang: k.replace(/\{\}/g, '').length, r: new RegExp('^' + k.replace(/[.*+?^$()|[\]\\\/]/g, '\\$&').replace(/\{\}|#/g, function (x) { n++; return x === '#' ? '(\\d+(?:[.,:\\/]\\d+)*)' : '(.+?)'; }) + '$') });
    });
    P.sort(function (a, b) { return b.lang - a.lang; });   /* het langste patroon eerst: dat past het nauwkeurigst */
  }
  function getal(s) {   /* 9.850 en 12,5 zoals de taal het schrijft */
    if (nu === 'en') return s.replace(/\d+(?:[.,]\d+)+/g, function (x) { return /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(x) ? x.replace(/\./g, '\u0001').replace(',', '.').replace(/\u0001/g, ',') : /^\d+,\d+$/.test(x) ? x.replace(',', '.') : x; });
    if (nu === 'fr') return s.replace(/\d{1,3}(?:\.\d{3})+(?!\d)/g, function (x) { return x.replace(/\./g, '\u202F'); });
    return s;
  }
  function vul(uit, gaten) { var i = 0; return elisie(uit.replace(/\{(\d?)\}|#(\d?)/g, function (x, a, b) { var n = a || b, g = gaten[n ? n - 1 : i++]; return nu === 'fr' && KLINK.test(g) ? '\u0002' + g : g; })); }
  function elisie(s) { return s.indexOf('\u0002') < 0 ? s : s.replace(/(^|[\s\u00A0(])([Dd]|[Qq]u)e \u0002/g, "$1$2'").replace(/\u0002/g, ''); }   /* versie 265, Frans: de Emma wordt d'Emma */
  function teken(r, e) { return nu === 'fr' && /^[!?:;]/.test(e) ? r + '\u00A0' + e : nu === 'es' && /^[!?]/.test(e) && !/^[\u00A1\u00BF]/.test(r) ? (e.charAt(0) === '!' ? '\u00A1' : '\u00BF') + r + e : r + e; }   /* Frans: spatie voor een uitroepteken. Spaans: ook een teken vooraan */
  function hoofd(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function vast(c) {   /* exact, met getallen als #, of met een andere hoofdletter */
    if (WIE[c]) return c;   /* de naam van een speler */
    if (D[c] !== undefined) return D[c];
    var g = [], n = c.replace(NUM, function (x) { g.push(getal(x)); return '#'; }), r = g.length ? D[n] : undefined; if (r !== undefined) return vul(r, g);
    var k = KL[n.toLowerCase()]; if (k === undefined || k === n) return k === undefined ? null : c; k = vul(k, g);
    return n === n.toUpperCase() && n !== n.toLowerCase() && n.length > 2 ? k.toUpperCase() : /^[A-Z\u00C0-\u00DE]/.test(c) ? hoofd(k) : k.charAt(0).toLowerCase() + k.slice(1);
  }
  function patroon(c, diep, los) {   /* los = patronen met bijna geen vaste tekst ({} en {}): die komen pas als niets anders past */
    for (var i = 0; i < P.length; i++) { var p = P[i]; if (p.lang < 7 !== !!los || p.los && c.indexOf(p.los) < 0) continue; var m = p.r.exec(c); if (!m) continue;
      return vul(p.uit, m.slice(1).map(function (x) { var r = deel(x, diep + 1); if (r === null) { gat.set(x, p.k); r = getal(x); } return r; })); }
    return null;
  }
  var KNIP = ['\n', '. ', '! ', '? ', '; ', ' \u00B7 ', ': ', ', ', ' (', ' / ', ' - ', ' tegen ', ' en '], gat = new Map();
  function deel(c, diep) {   /* een stuk tekst; null als het niet gekend is */
    if (!LET.test(c)) return getal(c);
    var b = /^\s*/.exec(c)[0], e = /\s*$/.exec(c)[0]; if (b || e) { var k = deel(c.trim(), diep); return k === null ? null : b + k + e; }
    var r = vast(c); if (r !== null) return r;
    var l; for (var z = 1; z < 4 && z < c.length && /[.:!?\u2026,;)]/.test(c.charAt(c.length - z)); z++) if ((r = vast(c.slice(0, -z))) !== null) return teken(r, c.slice(-z));
    if ((l = /^([+\u2212x-])(\d.*)$/.exec(c)) && (r = deel(l[2], diep + 1)) !== null) return l[1] + r;
    if ((r = patroon(c, diep)) !== null) return r;
    if (diep > 4) return null;
    if ((l = /^([+\u2212-]?\d[\d.,:\/]*\s?%?)(\s+)(.+)$/.exec(c)) && (r = deel(l[3], diep + 1)) !== null) return getal(l[1]) + l[2] + r;
    for (var i = 0; i < KNIP.length; i++) { var q = KNIP[i], st = c.indexOf(q) < 0 ? null : c.split(q); if (!st || st.length > 12) continue; if (q === '. ') st = st.reduce(function (a, x) { if (a.length && /(^|\s)[A-Z\u00C0-\u00DE]$/.test(a[a.length - 1])) a[a.length - 1] += '. ' + x; else a.push(x); return a; }, []); if (st.length < 2) continue;   /* Emma V. is een naam */ var uit = [], ok = true;
      for (var j = 0; j < st.length && ok; j++) { var d = st[j] === '' ? '' : deel(st[j], diep + 1); if (d === null) ok = false; else uit.push(d); }
      if (ok) return uit.join(nu === 'fr' && /^[:;!?]/.test(q) ? '\u00A0' + q : q === ' en ' ? ' ' + (D['en'] || 'en') + ' ' : q === ' tegen ' ? ' ' + (D['tegen'] || 'tegen') + ' ' : q); }
    if ((l = /^([A-Z\u00C0-\u00DE]\S+) ([A-Z\u00C0-\u00DE]\S+)$/.exec(c)) && (r = vast(l[1])) !== null && (b = vast(l[2])) !== null) return r + ' ' + b;   /* Shirt Goud */
    return patroon(c, diep, true);
  }
  function t(s, enkelVast) {
    if (nu === 'nl' || !D || s == null) return s; s = String(s); if (!s || !LET.test(s) && !/\d[.,]\d/.test(s)) return s;
    if (s.indexOf(EIGEN) >= 0) {   /* versie 265: eerst de hele zin, met een teken op de plaats van de eigen tekst ("Kom je bij ... ?"). Is die zin niet gekend, dan stuk per stuk */
      var eig = [], z = s.replace(/\u2060([^\u2060]*)\u2060/g, function (x, a) { eig.push(a); return String.fromCharCode(0xE000 + eig.length - 1); }).split(EIGEN).join(''), u = t(z);
      if (u === z) u = z.split(/([\uE000-\uF8FF])/).map(function (x, i) { return i % 2 ? x : x ? t(x) : ''; }).join('');
      return elisie(u.replace(/[\uE000-\uF8FF]/g, function (x) { var e = eig[x.charCodeAt(0) - 0xE000]; return e === undefined ? x : nu === 'fr' && KLINK.test(e) ? '\u0002' + e : e; }));
    }
    var h = (enkelVast ? '1' : '0') + s, r = cache.get(h); if (r !== undefined) return r;
    if (enkelVast) { var c0 = s.trim(); r = !WIE[c0] && D[c0] !== undefined ? s.replace(c0, function () { return D[c0]; }) : s; }
    else { r = deel(s, 0); if (r === null && /\s{2}|\n/.test(s.trim())) r = deel(s.replace(/\s+/g, ' '), 0); if (r === null && /\S\s*\n\s*\S/.test(s)) return s.split('\n').map(function (x) { return t(x); }).join('\n');   /* regel per regel: een naam op de ene regel houdt de andere niet tegen */ if (r === null) { if (LET.test(s)) { var w = s.trim().replace(/\s+/g, ' '); mis.set(w, (mis.get(w) || 0) + 1); } r = getal(s); } }
    if (cache.size > 6000) cache.clear(); cache.set(h, r); return r;
  }

  /* ---------- de pagina ---------- */
  function stuk(n) {   /* een tekststuk op het scherm */
    var d = n.data, o = oud.get(n), p = n.parentNode; if (o && o.uit === d || !p || !p.closest || !d || !(LET.test(d) || /\d[.,]\d/.test(d))) return; if (p.closest(NIET)) return;
    var r = t(d, !!NAMEN && !!p.closest(NAMEN)); if (r !== d) { oud.set(n, { nl: d, uit: r }); n.data = r; } else if (o) oud.delete(n);
  }
  function eigenschap(el, a) {
    var v = el.getAttribute(a), o = oudA.get(el); if (!v || o && o[a] && o[a].uit === v || el.closest('[translate="no"]')) return;
    var r = t(v); if (r !== v) { if (!o) oudA.set(el, o = {}); o[a] = { nl: v, uit: r }; el.setAttribute(a, r); }
  }
  function loop(n, wat) {   /* alles onder n */
    if (n.nodeType === 3) { wat(n); return; } if (n.nodeType !== 1 && n.nodeType !== 9) return;
    if (n.nodeType === 1) { if (/^(SCRIPT|STYLE)$/.test(n.nodeName)) return; ATT.forEach(function (a) { if (n.hasAttribute(a)) wat(n, a); }); }
    var l = n.querySelectorAll ? n.querySelectorAll('[aria-label],[placeholder],[title],[alt]') : []; for (var i = 0; i < l.length; i++) for (var j = 0; j < 4; j++) if (l[i].hasAttribute(ATT[j])) wat(l[i], ATT[j]);
    var w = document.createTreeWalker(n, 4), x, alle = []; while ((x = w.nextNode())) alle.push(x); alle.forEach(function (y) { wat(y); });
  }
  function zet(n, a) { if (a) eigenschap(n, a); else stuk(n); }
  function terug(n, a) { var o = a ? (oudA.get(n) || {})[a] : oud.get(n); if (!o) return; if (a) { if (n.getAttribute(a) === o.uit) n.setAttribute(a, o.nl); } else if (n.data === o.uit) n.data = o.nl; }
  function kijk() {
    if (kijker || typeof MutationObserver === 'undefined') return;
    kijker = new MutationObserver(function (l) { for (var i = 0; i < l.length; i++) { var m = l[i]; if (m.type === 'characterData') stuk(m.target); else if (m.type === 'attributes') eigenschap(m.target, m.attributeName); else for (var j = 0; j < m.addedNodes.length; j++) loop(m.addedNodes[j], zet); } });
    kijker.observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATT });
  }
  /* code die een tekst terugleest om te kijken of hij al klopt, krijgt het Nederlands te zien. Anders tekent ze hem elk beeld opnieuw */
  var tc = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
  if (tc && tc.get && tc.configurable) Object.defineProperty(Element.prototype, 'textContent', { configurable: true, enumerable: true, set: function (v) { tc.set.call(this, v); }, get: function () {
    if (nu === 'nl') return tc.get.call(this); var f = this.firstChild; if (f && !f.nextSibling && f.nodeType === 3) { var o = oud.get(f); return o && o.uit === f.data ? o.nl : f.data; } return tc.get.call(this); } });

  function haal(taal, klaar) {   /* het woordenboek ophalen, als het er nog niet is */
    if (taal === 'nl' || W[taal]) { klaar(true); return; }
    var s = document.createElement('script'); s.src = 'taal-' + taal + '.js' + (ver ? '?v=' + ver : ''); s.onload = function () { klaar(!!W[taal]); }; s.onerror = function () { s.remove(); klaar(false); }; document.head.appendChild(s);
  }
  function wissel(taal) {
    if (nu !== 'nl') loop(document.documentElement, terug); if (kijker) kijker.takeRecords();
    nu = taal; document.documentElement.lang = taal; T.nu = taal; T.loc = LOC[taal]; if (taal === 'nl') { if (kijker) { kijker.disconnect(); kijker = null; } }
    else { laden(taal); loop(document.documentElement, zet); kijk(); }
    na.forEach(function (f) { try { f(taal); } catch (e) {} });
  }
  var T = window.TAAL = {
    nu: 'nl', loc: LOC.nl, talen: TALEN, t: t, mis: mis, gat: gat,
    eigen: function (s) { return s && nu !== 'nl' ? EIGEN + String(s).split(EIGEN).join('') + EIGEN : s; },   /* tekst van een speler: nooit vertalen */
    naam: function (n) { if (n && !VAST.test(n) && !WIE[n]) { WIE[n] = 1; cache.clear(); } return n; },   /* versie 265: de naam van een speler. "Bob" is ook een kapsel en "Wit" een kleur: vanaf nu blijft die tekst overal zoals hij is */
    namen: function (sel) { NAMEN = sel; },   /* plaatsen waar een naam staat: daar alleen vaste woorden vertalen, nooit een stuk */
    bij: function (f) { na.push(f); },   /* roep dit op als de taal verandert */
    zet: function (taal, onthoud, klaar) {
      taal = geldig(taal); klaar = klaar || function () {}; if (!taal) { klaar(false); return; }
      haal(taal, function (ok) { if (!ok) { klaar(false); return; } if (onthoud !== false) try { localStorage.setItem('swinglab.taal', taal); } catch (e) {} if (taal !== nu) wissel(taal); klaar(true); });
    }
  };
  /* bij het openen: de taal van de vorige keer, voor er iets te zien is */
  var eerst = lees();
  if (eerst !== 'nl') { nu = eerst; T.nu = eerst; T.loc = LOC[eerst]; document.documentElement.lang = eerst;
    window.TAAL_KLAAR = function () { if (W[eerst]) { laden(eerst); kijk(); loop(document.documentElement, zet); } else { nu = T.nu = 'nl'; T.loc = LOC.nl; document.documentElement.lang = 'nl'; } };
    document.write('<script src="taal-' + eerst + '.js' + (ver ? '?v=' + ver : '') + '"><\/script><script>TAAL_KLAAR()<\/script>'); }
})();
