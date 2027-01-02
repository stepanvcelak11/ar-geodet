// ===== QTRIG — MŮJ POZEMEK A HRANICE V KAMEŘE (ODPOJITELNÁ vrstva, v448) ===============
// PROČ: kvůli hranici pozemku si appku otevře nejvíc lidí, ale cesta k ní vedla přes Vrstvy →
// Parcely (vektor) → Stáhnout → AR. Teď:
//   • HRANICE V KAMEŘE (Vrstvy): JEDEN VYPÍNAČ. Zapnuto = parcely kolem mě se stáhnou a svítí v kameře,
//     vypnuto = v kameře nic (ani jantarový Můj pozemek). V mapě má hranice na starosti řádek Katastr.
//   • MŮJ POZEMEK: adresa, „12/3 Lhota", nebo „stojím na něm" → vybrané parcely (klepnutím do mapy
//     se přidá zahrada nebo dvorek) → doveď mě na roh / ukaž v kameře.
//   • CHCI TO PŘESNĚ: připravené zadání pro geodeta a odkaz na geodety v okolí.
// U hranice vždy stojí, z čeho je: digitální mapa, nebo přepočtená papírová (metry vedle).
//
// Data: RÚIAN přes js/parcela-klik.js, parcely a kreslení v kameře js/cadastre-vector.js, adresy
// Photon (OSM). Do map.on('click') se zapojuje přes AGPozemek.armed (js/grafika.js). Mimo Česko parcely
// z AGZdroje.oblast/parcela (js/zdroje-zemi.js); kde stát data nedává, řádek to řekne (AGZdroje.umi).
// Odstranění: smaž js/muj-pozemek.js + řádek v index.html, položku v js/zaklad.js, přegeneruj sw.js.
// ========================================================================================
(function () {
    'use strict';
    if (window.AGPozemek) return;
    var KLIC = 'agMujPozemek_v1', LS_CIP = 'agPozemekCip_v1', BARVA = '#f59e0b';
    var POLE = 'id,cisloparcely,druhcislovanikod,vymeraparcely,katastralniuzemi,zdroj';
    var RUIAN = 'https://ags.cuzk.gov.cz/arcgis/rest/services/RUIAN/Prohlizeci_sluzba_nad_daty_RUIAN/MapServer/';
    var _p = [], _ov = null, _vrstva = null, _seq = 0, _stav = '', _cip = null, _zak = null, _kat = false, _mz = null;

    function swallow(e, k) { try { window.AG && AG.swallow && AG.swallow(e, 'muj-pozemek:' + k); } catch (x) { /* nic */ } }
    function T(s, o) { var v = s; try { v = window.AGJazyk ? AGJazyk.t(s) : s; } catch (e) { v = s; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
    function toast(m) { try { quickToast(m); } catch (e) { swallow(e, 'toast'); } }
    function q(s) { return _ov.querySelector(s); }
    function mapa() { try { return map; } catch (e) { return null; } }
    function ja() { try { return userLat != null ? { lat: userLat, lng: userLng } : null; } catch (e) { return null; } }
    function vzd(a, b) { return GeoCore.getDistance(a.lat, a.lng, b.lat, b.lng); }
    function m(d) { return d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'; }
    function zeme() { try { return (window.AGSour && AGSour.kod()) || 'CZ'; } catch (e) { return 'CZ'; } }
    function cesko() { return zeme() === 'CZ'; }
    function umi() { var j = ja(); return cesko() || !!(window.AGZdroje && AGZdroje.umi && AGZdroje.umi(null, j && j.lat, j && j.lng)); }
    function rezim(r) { try { viewMode = r; if (window.agRememberViewMode) agRememberViewMode(r); applyViewMode(); if (window.agSyncViewControls) agSyncViewControls(); } catch (e) { swallow(e, 'rezim'); } }
    function pocitej(k) { try { if (window.AGHlaseni) AGHlaseni.nastroj(k); } catch (e) { swallow(e, 'pocitej'); } }

    // ---- parcely z RÚIAN ----------------------------------------------------------------
    function parcela(f) {
        var a = f.attributes || {};
        return { id: String(a.id), cislo: (a.druhcislovanikod === 1 ? 'st. ' : '') + a.cisloparcely, vymera: +a.vymeraparcely || 0, ku: a.katastralniuzemi, zdroj: a.zdroj || 1,
            rings: ((f.geometry || {}).rings || []).map(function (r) { return r.map(function (c) { return { lat: c[1], lng: c[0] }; }); }) };
    }
    function vMiste(lat, lng) {
        if (!cesko()) return (AGZdroje.parcela(lat, lng) || Promise.reject(new Error('země'))).then(function (p) {
            if (!p || !p.rings.length) return null;
            return { id: String(p.id || p.cislo), cislo: p.cislo, vymera: +p.vymera || 0, ku: '', kuNazev: p.obec || p.ku || '', zdroj: 1, rings: p.rings.map(function (x) { return x.map(function (c) { return { lat: c[0], lng: c[1] }; }); }) };
        });
        return AGParcelaKlik.dotaz(5, lat, lng, POLE, true).then(function (f) {
            if (!f[0]) return null;
            var p = parcela(f[0]);
            return AGParcelaKlik.dotaz(7, lat, lng, 'kod,nazev', false).then(function (k) { if (k[0]) p.kuNazev = k[0].attributes.nazev; return p; }, function () { return p; });
        });
    }
    // Slabý signál umí spojení nechat viset bez konce → po 12 s to vzdát a říct to.
    function stahni(u) {
        var c = typeof AbortController === 'function' ? new AbortController() : null, t = setTimeout(function () { if (c) c.abort(); }, 12000);
        return fetch(u, c ? { signal: c.signal } : undefined).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (d) { clearTimeout(t); return d; }, function (e) { clearTimeout(t); throw e; });
    }
    function sql(vrstva, kde, pole, geom, kolik) {
        var u = RUIAN + vrstva + '/query?where=' + encodeURIComponent(kde) + '&outFields=' + pole + '&returnGeometry=' + geom + '&outSR=' + (window.agSR ? agSR() : '4326') + '&resultRecordCount=' + (kolik || 20) + '&f=json';
        return stahni(u).then(function (j) { if (j.error) throw new Error(j.error.message || 'RÚIAN'); if (window.AGMrizka) AGMrizka.esri(j); return j.features || []; });
    }
    // „12/3 Lhota", „st. 45, k. ú. Lhota", „p. č. 12/3 Lhota" = parcela. „Lhota 12/3" může být parcela i dům
    // → otoceno: hledá se obojí a parcela jen v katastru přesně toho jména. Cokoli jiného je adresa.
    function cisloParcely(t) {
        var x = /^\s*(?:parc\D*?|p\.?\s*č\.?\s*)?(st\.?\s*)?(\d+(?:\/\d+)?)[\s,]+(?:k\.?\s*ú\.?\s*)?([^\d,]{2,})$/i.exec(t);
        if (x) return { st: !!x[1], cislo: x[2], ku: x[3].trim() };
        x = /^\s*(?:k\.?\s*ú\.?\s*)?([^\d,]{2,}?)[\s,]+(?:parc\D*?|p\.?\s*č\.?\s*)?(st\.?\s*)?(\d+\/\d+)\s*$/i.exec(t);
        return x ? { st: !!x[2], cislo: x[3], ku: x[1].trim(), otoceno: true } : null;
    }
    function fold(t) { return String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
    // ⚠ Katastrů na „Lhota…" je 52 a ČÚZK hledá včetně háčků. Dřív se bralo prvních 20 bez pořadí: samotná Lhota
    //   mezi nimi nebyla a „zizkov" nenašel nic. Teď: první dvě písmena ve všech podobách, dál „_" místo
    //   písmene, které může mít háček, přesný výběr až tady; stejné jméno má přednost.
    var HACKY = { a: 'AÁ', c: 'CČ', d: 'DĎ', e: 'EÉĚ', i: 'IÍ', n: 'NŇ', o: 'OÓ', r: 'RŘ', s: 'SŠ', t: 'TŤ', u: 'UÚŮ', y: 'YÝ', z: 'ZŽ' };
    function vzoryKu(jmeno) {
        var f = fold(jmeno).replace(/[^a-z0-9 .\-]/g, '_'), zac = [''], zb = '';
        f.split('').forEach(function (c, i) {
            var v = HACKY[c];
            if (i > 1) { zb += v ? '_' : c.toUpperCase(); return; }
            zac = [].concat.apply([], zac.map(function (z) { return (v || c.toUpperCase()).split('').map(function (x) { return z + x; }); }));
        });
        return zac.map(function (z) { return "UPPER(nazev) LIKE '" + z + zb + "%'"; }).join(' OR ');
    }
    function hledejParcelu(c) {
        var cil = fold(c.ku), j = ja();
        return sql(7, vzoryKu(c.ku), 'kod,nazev', false, 1000).then(function (ku) {
            var jm = {}, rad = {}, d = function (p) { return j && p.rings[0] ? vzd(j, p.rings[0][0]) : 0; };
            ku.map(function (k) { var n = fold(k.attributes.nazev); return { k: k.attributes.kod, n: k.attributes.nazev, r: n === cil ? 0 : n.indexOf(cil + ' ') === 0 ? 1 : n.indexOf(cil) === 0 ? 2 : 9 }; })
                .filter(function (x) { return c.otoceno ? x.r === 0 : x.r < 9; }).sort(function (a, b) { return a.r - b.r; }).slice(0, 120).forEach(function (x) { jm[x.k] = x.n; rad[x.k] = x.r; });
            if (!Object.keys(jm).length) return [];
            return sql(5, "cisloparcely='" + c.cislo + "' AND katastralniuzemi IN (" + Object.keys(jm).map(Number).join(',') + ')' + (c.st ? ' AND druhcislovanikod=1' : ''), POLE, true, 200)
                .then(function (f) {
                    return f.map(parcela).sort(function (a, b) { return rad[a.ku] - rad[b.ku] || d(a) - d(b); }).slice(0, 20)
                        .map(function (p) { p.kuNazev = jm[p.ku]; return { nazev: T('Parcela {c}', { c: p.cislo }), popis: T('k.ú. {n}', { n: p.kuNazev || p.ku }), p: p }; });
                });
        });
    }
    function hledejAdresu(t) {
        var j = ja(), u = 'https://photon.komoot.io/api/?limit=8' + (cesko() ? '&bbox=12.0,48.5,18.9,51.1' : '') + '&q=' + encodeURIComponent(t) + (j ? '&lat=' + j.lat.toFixed(2) + '&lon=' + j.lng.toFixed(2) : '');
        return stahni(u).then(function (d) {
            return (d.features || []).filter(function (f) { return !f.properties.countrycode || f.properties.countrycode === zeme(); }).map(function (f) {
                var a = f.properties, ul = (a.street || (a.housenumber ? a.city || a.locality || '' : '')) + (a.housenumber ? ' ' + a.housenumber : '');
                return { nazev: a.name || ul.trim() || t, popis: [a.name ? ul.trim() : '', a.district, a.city, a.county].filter(function (x, i, s) { return x && s.indexOf(x) === i; }).join(', '), lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
            });
        });
    }

    // ---- obvod a rohy vybraných parcel (společné hrany sousedních parcel jsou uvnitř) ------
    function kl(v) { return v.lat.toFixed(6) + ',' + v.lng.toFixed(6); }
    function obvod() {
        var h = {}, out = [];
        _p.forEach(function (p) { p.rings.forEach(function (r) { for (var i = 0; i + 1 < r.length; i++) { var a = kl(r[i]), b = kl(r[i + 1]), k = a < b ? a + '|' + b : b + '|' + a; if (a === b) continue; if (h[k]) h[k].n++; else h[k] = { n: 1, a: r[i], b: r[i + 1] }; } }); });
        Object.keys(h).forEach(function (k) { if (h[k].n === 1) out.push([h[k].a, h[k].b]); });
        return out;
    }
    function rohy() {
        var u = {}, out = [];
        obvod().forEach(function (e) { [[e[0], e[1]], [e[1], e[0]]].forEach(function (x) { var k = kl(x[0]); (u[k] = u[k] || { v: x[0], s: [] }).s.push(GeoCore.getBearing(x[0].lat, x[0].lng, x[1].lat, x[1].lng)); }); });
        Object.keys(u).forEach(function (k) {   // zlom pod 8° není roh, jen lom přímé hranice
            var s = u[k].s, d = s.length === 2 ? Math.abs(((s[0] - s[1]) % 360 + 540) % 360 - 180) : 0;
            var v = { lat: u[k].v.lat, lng: u[k].v.lng }; v.mez = _mz ? AGMezniky.jeZnak(_mz, v) : null;
            if (d < 172 || v.mez) { v.acc = _mz ? AGMezniky.presnost(_mz, v) : null; out.push(v); }   // mezník v přímce je taky cíl
        });
        return out.map(function (r, i) { r.c = i + 1; return r; });
    }
    function nejblizsi(jenMez) { var j = ja(); if (!j) return null; return rohy().filter(function (r) { return !jenMez || r.mez; }).map(function (r) { r.d = vzd(j, r); return r; }).sort(function (a, b) { return a.d - b.d; })[0] || null; }
    // mezníky, přesnost rohů, budovy a břemena (js/mezniky.js); co chybí, dotáhne se a karta se překreslí
    function meze() {
        _mz = window.AGMezniky ? AGMezniky.proPozemek(_p, function (d) { _mz = d; kresli(); if (jeOtevreno() && _stav === 'pozemek') vykresli('pozemek'); }) : null;
    }
    function nazevRohu(r) { return T('Roh {n}', { n: r.c }) + ' (' + _p.map(function (p) { return p.cislo; }).slice(0, 2).join(', ') + ')'; }
    function kartaRohu(r) {
        if (!window.AGMezniky || !cesko()) { doved(r); return; }
        zavri(); AGMezniky.karta({ lat: r.lat, lng: r.lng, nazev: nazevRohu(r), zpet: function () { otevri('pozemek'); } });
    }

    // ---- mapa a kamera -------------------------------------------------------------------
    function kresli() {
        var mp = mapa(); if (!mp || typeof L === 'undefined') return;
        if (_vrstva) { mp.removeLayer(_vrstva); _vrstva = null; }
        if (window.AGParcely && AGParcely.moje) AGParcely.moje(obvod());
        if (!_p.length) return;
        _vrstva = L.layerGroup().addTo(mp);
        _p.forEach(function (p) { L.polygon(p.rings.map(function (r) { return r.map(function (v) { return [v.lat, v.lng]; }); }), { stroke: false, fillColor: BARVA, fillOpacity: 0.16, interactive: false }).addTo(_vrstva); });
        obvod().forEach(function (e) { L.polyline([[e[0].lat, e[0].lng], [e[1].lat, e[1].lng]], { color: BARVA, weight: 4, interactive: false }).addTo(_vrstva); });
        if (!jeOtevreno()) return;
        ((_mz && _mz.bre) || []).forEach(function (b) { b.r.forEach(function (x) { L.polygon(x, { color: '#a78bfa', weight: 2, dashArray: '5 5', fillOpacity: 0.12, interactive: false }).addTo(_vrstva); }); });
        rohy().slice(0, 60).forEach(function (r) {
            L.marker([r.lat, r.lng], { icon: L.divIcon({ className: 'ag-mp-roh' + (r.mez ? ' mez' : ''), html: '<i>' + r.c + '</i>', iconSize: [44, 44], iconAnchor: [22, 22] }), zIndexOffset: 1200 })
                .on('click', function (ev) { L.DomEvent.stopPropagation(ev); kartaRohu(r); }).addTo(_vrstva);
        });
    }
    function ukazVse() {
        var mp = mapa(), b = []; _p.forEach(function (p) { p.rings.forEach(function (r) { r.forEach(function (v) { b.push([v.lat, v.lng]); }); }); });
        if (!mp || !b.length) return;
        try { window._mapHold = true; } catch (e) { swallow(e, 'hold'); }
        if (typeof viewMode !== 'undefined' && viewMode === 'ar') rezim('map');
        agDoObrazu(b, { t: 60, r: 30, b: Math.round(window.innerHeight * 0.52) + 16, l: 30 }, 20);
    }
    function uloz() { try { setStoredData(KLIC, _p.length ? JSON.stringify(_p) : ''); } catch (e) { swallow(e, 'uloz'); } }
    // Karta se smí zavřít jen při skutečném přepnutí zakázky. Dřív to hlídal až dvousekundový takt
    // a první průchod bral start jako změnu: karta otevřená hned po spuštění se sama zavřela.
    function srovnejZakazku() {
        var z = null; try { z = localStorage.getItem('arActiveProjectId') || 'default'; } catch (e) { z = 'default'; }
        if (z === _zak) return;
        var poprve = _zak === null; _zak = z; if (!poprve && jeOtevreno()) zavri(); nacti();
    }
    function nacti() { try { _p = JSON.parse(getStoredData(KLIC) || '[]') || []; } catch (e) { _p = []; } meze(); kresli(); }

    function doved(r) {
        zavri(); cil(nazevRohu(r), r.lat, r.lng);
    }
    // založí bod z katastru a nastaví ho jako cíl (podruhé se nezdvojí); volá i js/mezniky.js
    function cil(jm, lat, lng) {
        var r = { lat: lat, lng: lng }, zaklad = jm, nas = arPoints.filter(function (p) { return p.cat === 'CUSTOM' && typeof p.name === 'string' && (p.name === zaklad || p.name.indexOf(zaklad + ' · ') === 0); });
        var blizko = function (p) { return Math.abs(p.lat - lat) < 2e-6 && Math.abs(p.lng - lng) < 3e-6; }, mam = nas.filter(blizko)[0];
        if (mam) jm = mam.name; else if (nas.length) jm += ' · ' + (nas.length + 1);   // druhý mezník téže parcely
        var najdi = function () {
            return arPoints.filter(function (p) { return p.cat === 'CUSTOM' && p.name === jm && blizko(p); })[0];
        };
        try {
            if (!najdi()) addImportedPoints([{ name: jm, lat: r.lat, lng: r.lng, origin: 'katastr' }]);
            var pt = najdi(); if (!pt) return;
            if (highlightedPointId !== pt.id) highlightPoint(pt);
        } catch (e) { swallow(e, 'doved'); return; }
        pocitej('z:pozemek-roh');
        try { window._mapHold = false; } catch (e) { swallow(e, 'hold'); }
        var j = ja(), d = j ? vzd(j, r) : null;
        toast(d == null ? T('Cíl: {b}. Čekám na polohu.', { b: jm }) : T('{b}: {d}. Jdi podle šipky.', { b: jm, d: m(d) }));
    }
    function doKamery() {
        var n = nejblizsi(); pocitej('z:pozemek-kamera');
        if (n && n.d > 300) { toast(T('Pozemek je {d} daleko. V kameře ho uvidíš, až budeš blíž než 300 m.', { d: m(n.d) })); return; }
        zavri(); if (window.AGParcely) AGParcely.ar(true); if (viewMode === 'map') rezim('ar'); rekniPresnost(_p); radky();
    }
    function rekniPresnost(p) {
        var ukm = (p || []).some(function (x) { return x && x.zdroj === 2; }), a = window.agPresnostTed ? agPresnostTed() : null;
        toast(ukm ? T('Katastr je tu z papírové mapy, hranice může být o metry vedle.') : a ? T('Poloha telefonu je na ±{m} m, o tolik může být hranice posunutá.', { m: a.toFixed(0) }) : T('Hranice jsou orientační, posunuté o chybu GPS.'));
    }
    // vypínač ve Vrstvách. VYPNOUT JDE VŽDYCKY A Z KAŽDÉHO POHLEDU (v449: v pohledu Mapa se klepnutím
    // místo vypnutí znovu zapínalo, takže se hranic nešlo zbavit).
    function hranice() {
        var P = window.AGParcely; if (!P) return;
        if (P.arZap()) { P.ar(false); toast(T('Hranice v kameře vypnuté.')); radky(); return; }
        if (!umi()) { toast(T('V téhle zemi stát hranice pozemků jako data nedává.')); return; }
        if (!ja()) { toast(T('Čekám na polohu. Zkus to za chvíli.')); return; }
        var ukaz = function () { P.ar(true); if (viewMode === 'map') rezim('ar'); rekniPresnost([P.tady()]); pocitej('z:hranice-ar'); radky(); };
        if (P.tady()) { ukaz(); return; }
        if (navigator.onLine === false) { toast(T('Hranice tady ještě nejsou stažené a není signál.')); return; }
        toast(T('Stahuji hranice kolem tebe…'));
        P.stahni(200).then(function () { if (P.seznam().length) ukaz(); else toast(T('Tady katastr žádnou parcelu nevede.')); }, function () { toast(T('Katastr teď neodpovídá. Zkus to za chvíli.')); });
    }

    // ---- karta dole -----------------------------------------------------------------------
    function styl() {
        if (document.getElementById('ag-mp-css')) return;
        var f = function (n) { return 'calc(' + n + 'px * var(--ag-font-scale,1))'; }, s = document.createElement('style'); s.id = 'ag-mp-css';
        s.textContent = '#ag-mp{position:fixed;left:0;right:0;bottom:0;z-index:9600;max-height:52vh;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:16px 18px calc(16px + env(safe-area-inset-bottom,0px));border-radius:22px 22px 0 0;'
            + 'background:var(--panel-solid,var(--bg-color,#12161c));border-top:1px solid var(--glass-border,rgba(255,255,255,.14));box-shadow:0 -8px 30px rgba(0,0,0,.4);color:var(--text-color,#eceef2);font:400 ' + f(14) + '/1.45 var(--font-ui,system-ui);max-width:560px;margin:0 auto;}'
            + '#ag-mp h3{margin:0 52px 2px 0;font:700 ' + f(19) + '/1.25 var(--font-display,system-ui);}#ag-mp p{margin:6px 0 10px;}#ag-mp .t{color:var(--text-muted,#9aa1ac);font-size:' + f(13.5) + ';}'
            + '#ag-mp .btn{width:100%;min-height:46px;margin:9px 0 0;font-size:' + f(15) + ';}#ag-mp .r{display:flex;gap:10px;}#ag-mp .r .btn{flex:1;min-height:44px;font-size:' + f(14) + ';}'
            + '#ag-mp .x{position:absolute;right:12px;top:12px;width:44px;height:44px;border:0;border-radius:50%;background:var(--surface-2,rgba(127,127,127,.14));color:inherit;font-size:24px;line-height:1;cursor:pointer;}'
            + '#ag-mp form{display:flex;gap:8px;margin-top:10px;}#ag-mp input{flex:1;min-width:0;min-height:48px;padding:0 14px;border-radius:12px;border:1px solid var(--border-color);background:var(--surface-2,rgba(127,127,127,.12));color:var(--text-color);font-size:' + f(16) + ';}#ag-mp form .btn{width:auto;margin:0;min-height:48px;padding:0 18px;}'
            + '#ag-mp .v{display:block;width:100%;min-height:48px;padding:10px 2px;border:0;border-bottom:1px solid var(--glass-border,rgba(255,255,255,.12));background:none;color:inherit;text-align:left;font:600 ' + f(16) + '/1.3 var(--font-ui,system-ui);cursor:pointer;}#ag-mp .v small{display:block;font-weight:400;font-size:' + f(14) + ';color:var(--text-muted,#9aa1ac);}'
            + '#ag-mp .z{padding:12px 14px;border-radius:12px;background:var(--surface-2,rgba(127,127,127,.12));white-space:pre-line;}'
            + '.ag-mp-roh i{display:flex;align-items:center;justify-content:center;width:26px;height:26px;margin:9px;border-radius:50%;background:#fff;border:2px solid ' + BARVA + ';color:#1a1206;font:700 13px/1 var(--font-ui,system-ui);box-shadow:0 1px 4px rgba(0,0,0,.5);}.ag-mp-roh.mez i{background:' + BARVA + ';border-color:#fff;}'
            + '#ag-mp-cip{position:fixed;left:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 14px);z-index:930;display:flex;align-items:center;max-width:calc(100vw - 110px);border:1px solid ' + BARVA + ';border-radius:16px;background:var(--glass-bg,rgba(24,28,33,.9));color:var(--text-color,#eceef2);}'
            + '#ag-mp-cip button{min-height:44px;border:0;background:none;color:inherit;font:600 ' + f(14) + '/1.3 var(--font-ui,system-ui);cursor:pointer;text-align:left;padding:8px 4px 8px 16px;}#ag-mp-cip button+button{min-width:46px;padding:0;text-align:center;font-size:22px;}'
            + 'body:not(.app-started) #ag-mp-cip,body:has(#ag-zm-cip) #ag-mp-cip,body:has(#ag-mp) #ag-mp-cip,body:has(#map-controls.expanded) #ag-mp-cip{display:none;}';
        document.head.appendChild(s);
    }
    function jeOtevreno() { return !!(_ov && _ov.parentNode); }
    function otevri(kde) {
        if (!umi()) { toast(T('V téhle zemi stát hranice pozemků jako data nedává.')); return; }
        srovnejZakazku();
        if (!_ov) {
            styl(); _ov = document.createElement('div'); _ov.id = 'ag-mp'; _ov.setAttribute('role', 'dialog'); _ov.setAttribute('aria-label', T('Můj pozemek'));
            _ov.addEventListener('click', klik);
            _ov.addEventListener('submit', function (e) { e.preventDefault(); hledej(q('input').value); });
        }
        document.body.appendChild(_ov); API.armed = true; if (_p.length && !_mz) meze();
        try { document.getElementById('map-controls').classList.remove('expanded'); if (!visSettings.showKatastr) { toggleKatastr(); _kat = true; } if (viewMode === 'ar') rezim('map'); } catch (e) { swallow(e, 'otevri'); }
        vykresli(kde || (_p.length ? 'pozemek' : 'hledat')); kresli(); if (_p.length) ukazVse();
    }
    // Katastr zapnula karta sama → sama ho zase vypne, ať po ní v mapě nic nezůstane
    function zavri() {
        _seq++; API.armed = false; if (_ov) _ov.remove(); kresli(); cip();
        if (_kat) { _kat = false; try { if (visSettings.showKatastr) toggleKatastr(); if (window.agSyncViewControls) agSyncViewControls(); } catch (e) { swallow(e, 'katastr'); } }
    }
    function btn(a, t, trida) { return '<button type="button" class="btn ' + (trida || 'btn-secondary') + '" data-a="' + a + '">' + t + '</button>'; }
    function zadani() {
        var p = _p[0], v = _p.reduce(function (s, x) { return s + x.vymera; }, 0);
        // česky v každém jazyce appky: čte to český geodet
        return 'Dobrý den, potřebuji vytyčit hranici pozemku.\nParcela: ' + _p.map(function (x) { return x.cislo; }).join(', ') + '\nKatastrální území: ' + (p.kuNazev || '') + ' (' + p.ku + ')'
            + '\nVýměra: ' + v.toLocaleString('cs-CZ') + ' m², rohů: ' + rohy().length + '\nKolik by to stálo a kdy by to šlo?';
    }
    function ukmJe() { return _p.some(function (x) { return x.zdroj === 2; }); }
    function vykresli(s) {
        _stav = s; var h = '<button type="button" class="x" data-a="zavri" aria-label="' + T('Zavřít') + '">×</button>';
        if (s === 'hledat') {
            h += '<h3>' + T('Kde je tvůj pozemek?') + '</h3><p class="t">' + (cesko() ? T('Napiš adresu, nebo číslo parcely a katastr. Nebo klepni na pozemek v mapě.') : T('Napiš adresu, nebo klepni na pozemek v mapě.')) + '</p>'
                + '<form><input type="search" autocomplete="off" enterkeyhint="search" aria-label="' + T('Adresa nebo parcela') + '" placeholder="' + (cesko() ? T('Lhota 12, nebo 123/4 Lhota') : T('Ulice a obec')) + '"><button type="submit" class="btn btn-primary">' + T('Najít') + '</button></form><div class="s" role="status"></div>'
                + btn('tady', T('Stojím na něm'));
        } else if (s === 'pozemek') {
            var v = _p.reduce(function (a, x) { return a + x.vymera; }, 0), n = nejblizsi(true) || nejblizsi(), rs = rohy(), mezn = rs.filter(function (r) { return r.mez; }).length, slova = window.AGMezniky && !ukmJe() ? AGMezniky.slovaHranice(rs.map(function (r) { return r.acc; })) : '', bre = _mz ? AGMezniky.slovaBremena(_mz.bre) : '', p = _p[0], ukm = _p.some(function (x) { return x.zdroj === 2; });
            h += '<h3>' + esc((_p.length > 1 ? T('Parcely {c}', { c: _p.map(function (x) { return x.cislo; }).join(', ') }) : T('Parcela {c}', { c: p.cislo }))) + '</h3>'
                + '<p class="t">' + esc(p.kuNazev || '') + (p.kuNazev ? ' · ' : '') + v.toLocaleString('cs-CZ') + ' m²<br>' + T('Zahrada nebo dvorek vedle? Klepni na ně v mapě a přidají se.') + '</p>'
                + (_mz && _mz.zn ? '<p>' + (mezn ? T('Mezníky v katastru: {n} z {c} rohů. V mapě jsou plně vybarvené.', { n: mezn, c: rs.length }) : T('Mezníky tu katastr u žádného rohu nevede.')) + '</p>' : '')
                + (n ? btn('roh', T(n.mez ? 'Doveď mě na nejbližší mezník ({d})' : 'Doveď mě na nejbližší roh ({d})', { d: m(n.d) }), 'btn-primary') : '') + btn('kamera', T('Ukázat hranici v kameře'))
                + '<p class="t" style="margin-top:14px;">' + (ukm ? T('Katastr je tu z papírové mapy, hranice může být o metry vedle.') : slova ? slova + ' ' + T('Telefon k tomu přidá svou chybu, obvykle pár metrů.') : T('Hranice je z digitální mapy katastru. Telefon ji ukáže posunutou o chybu GPS, obvykle o pár metrů.')) + (rs.length && cesko() && window.AGMezniky ? ' ' + T('Klepni na číslo rohu v mapě a najdeš ho pásmem.') : '') + '</p>' + (bre ? '<p class="t">' + bre + '</p>' : '')
                + '<div class="r">' + (cesko() ? btn('geodet', T('Chci to přesně')) : '') + btn('jina', T('Jiný pozemek')) + btn('sundat', T('Sundat z mapy')) + '</div>';
        } else {
            h += '<h3>' + T('Přesnou hranici vytyčí geodet') + '</h3><p>' + T('Než postavíš plot nebo se začneš bavit se sousedem, telefon nestačí. Geodet rohy označí v terénu a sepíše protokol, který musí ověřit autorizovaný zeměměřický inženýr.') + '</p>'
                + '<div class="z">' + esc(zadani()) + '</div>' + btn('posli', T('Poslat tohle geodetovi'), 'btn-primary') + btn('okoli', T('Geodeti v okolí') + ' ↗') + btn('zpet', T('Zpět'));
        }
        _ov.innerHTML = h; _ov.scrollTop = 0;
    }
    function rekni(t) { var s = q('.s'); if (s) s.textContent = t; else toast(t); }
    function hledej(t) {
        t = String(t || '').trim(); if (!t) return;
        if (navigator.onLine === false) { rekni(T('Hledání potřebuje signál.')); return; }
        var sq = ++_seq, c = cesko() ? cisloParcely(t) : null; rekni(T('Hledám…'));
        var chyb = 0, nic = function (k) { return function (e) { chyb++; swallow(e, k); return []; }; }, bezParcely = false, pr;
        if (c && c.otoceno) pr = Promise.all([hledejAdresu(t).catch(nic('adresa')), hledejParcelu(c).catch(nic('parcela'))]).then(function (v) { if (!v[0].length && !v[1].length && chyb) throw new Error('bez odpovědi'); return v[0].concat(v[1]); });
        else if (c) pr = hledejParcelu(c).then(function (r) { if (r.length) return r; bezParcely = true; return hledejAdresu(t).catch(nic('adresa')); }, function (e) { swallow(e, 'parcela'); return hledejAdresu(t); });
        else pr = hledejAdresu(t);
        pr.then(function (r) {
            if (sq !== _seq || _stav !== 'hledat') return;
            if (!r.length && bezParcely) { rekni(T('Parcelu {c} v katastru {k} jsem nenašel. Zkontroluj číslo, nebo klepni na pozemek v mapě.', { c: c.cislo, k: c.ku })); return; }
            if (!r.length) { rekni(T('Nic jsem nenašel. Zkus obec a číslo domu, nebo klepni na pozemek v mapě.')); return; }
            var s = q('.s'); s.innerHTML = (bezParcely ? '<p class="t">' + esc(T('Parcelu {c} v katastru {k} jsem nenašel. Tohle jsou adresy:', { c: c.cislo, k: c.ku })) + '</p>' : '') + r.map(function (x, i) { return '<button type="button" class="v" data-i="' + i + '">' + esc(x.nazev) + '<small>' + esc(x.popis) + '</small></button>'; }).join('');
            _ov._r = r;
        }).catch(function (e) { swallow(e, 'hledej'); if (sq === _seq) rekni(T('Hledání teď neodpovídá. Klepni na pozemek v mapě.')); });
    }
    function pridej(p) {
        var i = _p.findIndex(function (x) { return x.id === p.id; });
        if (i >= 0) { if (_p.length > 1) _p.splice(i, 1); } else _p.push(p);
        uloz(); meze(); kresli(); vykresli('pozemek');
        try { var h = mapa().getBounds(); if (_p.length > 1 && i < 0 && !p.rings[0].every(function (v) { return h.contains([v.lat, v.lng]); })) ukazVse(); } catch (e) { swallow(e, 'pridej'); }
    }
    // klepnutí do mapy (js/grafika.js, když je karta otevřená), výsledek hledání, „stojím na něm"
    function vezmi(lat, lng, znovu) {
        if (!jeOtevreno()) otevri(znovu ? 'hledat' : null);
        if (navigator.onLine === false) { rekni(T('Údaje o parcele potřebují signál.')); return Promise.resolve(); }
        var sq = ++_seq; rekni(T('Hledám parcelu…'));
        return vMiste(lat, lng).then(function (p) {
            if (sq !== _seq) return;
            if (!p) { rekni(T('Tady katastr žádnou parcelu nevede.')); return; }
            if (znovu) _p = [];
            var nova = !_p.length; pridej(p); if (nova) ukazVse();
            pocitej('z:pozemek');
        }).catch(function (e) { swallow(e, 'vezmi'); if (sq === _seq) rekni(T('Katastr teď neodpovídá. Zkus to za chvíli.')); });
    }
    function klik(e) {
        var i = e.target.closest('[data-i]'), b = e.target.closest('[data-a]'), a = b && b.getAttribute('data-a'), j = ja();
        if (i) { var r = _ov._r[+i.getAttribute('data-i')]; if (r.p) { _p = []; pridej(r.p); ukazVse(); } else vezmi(r.lat, r.lng, true); return; }
        if (a === 'zavri') zavri();
        else if (a === 'tady') { if (j) vezmi(j.lat, j.lng, true); else rekni(T('Čekám na polohu. Zkus to za chvíli.')); }
        else if (a === 'roh') { var n = nejblizsi(true) || nejblizsi(); if (n) doved(n); }
        else if (a === 'kamera') doKamery();
        else if (a === 'geodet') { pocitej('z:geodet'); vykresli('geodet'); }
        else if (a === 'zpet') vykresli('pozemek');
        else if (a === 'jina') { _p = []; uloz(); meze(); kresli(); vykresli('hledat'); }
        else if (a === 'sundat') { _p = []; uloz(); meze(); zavri(); }
        else if (a === 'posli') {
            var t = zadani(), kop = function () { navigator.clipboard.writeText(t).then(function () { toast(T('Zadání zkopírované, vlož ho do zprávy.')); }, function (x) { swallow(x, 'kopie'); }); };
            if (navigator.share) navigator.share({ text: t }).catch(function (x) { if (!x || x.name !== 'AbortError') kop(); }); else if (navigator.clipboard) kop();
        } else if (a === 'okoli') {
            var v = _p[0].rings[0][0]; window.open('https://mapy.com/fnc/v1/search?query=geodet&center=' + v.lng.toFixed(2) + ',' + v.lat.toFixed(2) + '&zoom=11', '_blank', 'noopener');
        }
    }

    // ---- vstupy: řádky ve Vrstvách, nabídka novému člověku v mapě ----------------------------
    function radky() {
        var r = document.querySelector('#map-sheet section[data-ms-tab="vrstvy"] .ms-rows'); if (!r) return;
        if (!document.getElementById('ms-pozemek')) {
            var h = document.createElement('div'); h.style.display = 'contents';
            h.innerHTML = '<button type="button" class="ms-row" id="ms-pozemek"><svg class="icon"><use href="#i-map-pin"/></svg><span class="ms-row-t">' + T('Můj pozemek') + '<em>' + T('Podle adresy nebo parcely, pak tě dovede na roh') + '</em></span><span class="ms-go" aria-hidden="true">›</span></button>'
                + '<button type="button" class="ms-row" id="ms-hranice"><svg class="icon"><use href="#i-camera"/></svg><span class="ms-row-t">' + T('Hranice v kameře') + '<em></em></span><span class="ms-sw" aria-hidden="true"></span></button>';
            r.appendChild(h);
            document.getElementById('ms-pozemek').addEventListener('click', function () { otevri(); });
            document.getElementById('ms-hranice').addEventListener('click', function () { document.getElementById('map-controls').classList.remove('expanded'); hranice(); });
        }
        var u = umi(), hr = document.getElementById('ms-hranice'), zap = !!(window.AGParcely && AGParcely.arZap()), em = hr.querySelector('em');
        document.getElementById('ms-pozemek').hidden = !u;
        hr.classList.toggle('ctrl-active', zap); hr.setAttribute('aria-pressed', zap ? 'true' : 'false');
        var tx = u || zap ? T('Svítí v kameře kolem tebe. V mapě je zapíná Katastr.') : T('V téhle zemi stát hranice pozemků jako data nedává.');
        if (em.textContent !== tx) em.textContent = tx;
    }
    function cip() {
        var skryt = false; try { skryt = !!localStorage.getItem(LS_CIP); } catch (e) { skryt = true; }
        var chce = !skryt && !_p.length && umi() && ja() && typeof persistentCustomPoints !== 'undefined' && persistentCustomPoints.length < 3;
        if (!chce) { if (_cip) { _cip.remove(); _cip = null; } return; }
        if (_cip) return;
        if (!document.getElementById('ag-mp-css')) styl();
        _cip = document.createElement('div'); _cip.id = 'ag-mp-cip';
        _cip.innerHTML = '<button type="button">' + T('Kde je můj pozemek?') + '</button><button type="button" aria-label="' + T('Schovat') + '">×</button>';
        _cip.firstChild.addEventListener('click', function () { otevri(); });
        _cip.lastChild.addEventListener('click', function () { try { localStorage.setItem(LS_CIP, '1'); } catch (e) { swallow(e, 'cip'); } cip(); });
        document.body.appendChild(_cip);
    }
    document.addEventListener('ag:hranice', radky);
    setInterval(function () {
        if (typeof appStarted === 'undefined' || !appStarted || !mapa()) return;
        srovnejZakazku(); radky(); cip();
    }, 2000);

    var API = window.AGPozemek = { armed: false, tap: function (lat, lng) { vezmi(lat, lng); }, otevri: otevri, zavri: zavri, vezmi: vezmi, hranice: hranice, rohy: rohy, parcely: function () { return _p; }, cisloParcely: cisloParcely, zadani: zadani, styl: styl, cil: cil };
})();
