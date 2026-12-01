/* =====================================================================
   OMWEG VOOR NETWERKEN DIE SUPABASE BLOKKEREN (zoals een schoolwifi)
   ---------------------------------------------------------------------
   Werkt samen met de Cloudflare Worker (zie de instructies).
   Vul hieronder het adres van je Cloudflare Worker in. Zolang dat niet
   is ingevuld, blijft de app gewoon rechtstreeks met Supabase werken.

   Hoe het werkt:
     1. eerst rechtstreeks naar Supabase, met een tijdslimiet van 7 seconden
     2. lukt dat niet, of komt er een blokkeerpagina van het netwerk terug,
        dan dezelfde vraag via de omweg
     3. de app onthoudt dat voor de rest van de sessie
     4. bestaat de omweg niet (404), dan gewoon weer rechtstreeks
   ===================================================================== */

/* === VUL HIER HET ADRES VAN JE CLOUDFLARE WORKER IN === */
window.SWINGLAB_OMWEG = "https://swinglab-omweg.victor-vandenbroucke18.workers.dev";
/* (vervang dit adres door https://swinglab-omweg.JOUWNAAM.workers.dev om de omweg uit te schakelen) */

(function () {
  var OMWEG_URL = (window.SWINGLAB_OMWEG || '').replace(/\/$/, '');
  function base() { var c = window.SWINGLAB_SUPABASE; return c && c.url ? c.url.replace(/\/$/, '') : ''; }
  var viaOmweg = (function () { try { return sessionStorage.getItem('omweg-via') === 'omweg' ? true : null; } catch (e) { return null; } })();
  function mogelijk() { return /^https?:$/.test(location.protocol) && !/localhost|127\.0\.0\.1/.test(location.hostname) && OMWEG_URL && !/JOUWNAAM/.test(OMWEG_URL); }
  function naarOmweg() { viaOmweg = true; try { sessionStorage.setItem('omweg-via', 'omweg'); } catch (e) {} }
  function blokkeer(r) { return (r.headers.get('content-type') || '').includes('text/html'); }

  window.omwegFetch = function (invoer, opties) {
    var SUPABASE_URL = base();
    var adres = typeof invoer === 'string' ? invoer : invoer.url;
    if (!SUPABASE_URL || !adres.indexOf || adres.indexOf(SUPABASE_URL) !== 0 || !mogelijk()) return fetch(invoer, opties);
    var pad = adres.slice(SUPABASE_URL.length), rechtstreeks = SUPABASE_URL + pad, omweg = OMWEG_URL + pad;
    var zonderSignaal = Object.assign({}, opties);
    var kopie = (typeof Request !== 'undefined' && invoer instanceof Request) ? invoer.clone() : null;

    if (viaOmweg === true) {
      return fetch(kopie ? new Request(omweg, kopie) : omweg, zonderSignaal).then(function (r) {
        if (r.status === 404 || blokkeer(r)) { viaOmweg = false; return fetch(kopie ? new Request(rechtstreeks, invoer) : rechtstreeks, opties); }
        return r;
      }, function () { viaOmweg = false; return fetch(kopie ? new Request(rechtstreeks, invoer) : rechtstreeks, opties); });
    }
    var limiet = (viaOmweg === null && typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? { signal: AbortSignal.timeout(7000) } : {};
    return fetch(kopie ? new Request(rechtstreeks, kopie.clone ? kopie.clone() : kopie) : rechtstreeks, Object.assign({}, opties, limiet)).then(function (r) {
      if (blokkeer(r)) { naarOmweg(); return fetch(kopie ? new Request(omweg, kopie) : omweg, zonderSignaal); }
      viaOmweg = false; return r;
    }, function (e) {
      if (e && e.name === 'AbortError' && opties && opties.signal && opties.signal.aborted) throw e;
      naarOmweg(); return fetch(kopie ? new Request(omweg, kopie) : omweg, zonderSignaal);
    });
  };
})();
