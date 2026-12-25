// ===== QTRIG — AR PROJEKCE: jedno místo, kde se bod v terénu mění v místo na displeji ======
// Do v447 měl stejný výpočet každý AR modul zvlášť (deset kopií) a s ním i stejné chyby:
//   • pevný zorný úhel 90° × 75°, ačkoli na výšku drženém telefonu je z kamery vidět jen
//     výřez kolem 34° (celá obrazovka) nebo 41° (split) → značky se tlačily ke středu,
//   • náklon obrazu s obráceným znaménkem a bez otočení displeje,
//   • úhly se na displej kladly lineárně, což u bodů pod nohama a u krajů nesedí.
//
// ZORNÝ ÚHEL se nehádá: telefon má jeden stálý údaj — úhel DELŠÍ strany obrazu kamery
// (visSettings.fovKam, výchozí hodnota odpovídá hlavnímu objektivu 26 mm). Z něj, z rozměru
// videa a z rozměru okna (object-fit: cover ořezává) vyjde viditelná šířka a výška pro
// každé rozvržení zvlášť. Kalibrace (fov-kalibrace, ar-calib2, vylepseni) mění jen fovKam.
//
// PROMÍTÁNÍ je obyčejná dírková kamera: bod se převede do soustavy kamery (vpravo, dolů,
// dopředu — v metrech), otočí o náklon a vydělí vzdáleností dopředu. Čáry se před kamerou
// ořezávají (usecka), takže hranice, která vede kolem tebe, zmizí tam, kde opravdu mizí.
// ================================================================================
(function () {
    'use strict';
    if (window.AGProjekce) return;
    var D = Math.PI / 180;
    var VYCHOZI = 67;            // ° delší strany obrazu; 26 mm, snímač 4:3
    var MIN = 40, MAX = 120;
    var BLIZKO = 0.05;           // m — rovina, před kterou se už nekreslí

    var LS = 'agFovKam_v1', _ulozeny;
    function vis() { try { return (typeof visSettings !== 'undefined' && visSettings) ? visSettings : null; } catch (e) { return null; } }
    // kalibrace patří telefonu, ne zakázce: nová zakázka si ji vezme z localStorage
    function zaber() {
        var v = vis(), z = v && +v.fovKam;
        if (z >= MIN && z <= MAX) return z;
        if (_ulozeny === undefined) { try { _ulozeny = +localStorage.getItem(LS) || 0; } catch (e) { _ulozeny = 0; } }
        return (_ulozeny >= MIN && _ulozeny <= MAX) ? _ulozeny : VYCHOZI;
    }

    // rozměry: okno s kamerou a obraz videa (než se kamera rozběhne, 16:9 natočené jako okno)
    function rozmery() {
        var box = document.getElementById('camera-container'), v = document.getElementById('camera-feed');
        var W = (box && box.clientWidth) || window.innerWidth || 390, H = (box && box.clientHeight) || window.innerHeight || 844;
        var vw = v && v.videoWidth, vh = v && v.videoHeight;
        if (!vw || !vh) { var naVysku = (window.innerHeight || 844) >= (window.innerWidth || 390); vw = naVysku ? 720 : 1280; vh = naVysku ? 1280 : 720; }
        return { W: W, H: H, vw: vw, vh: vh };
    }
    // kolik z delší strany obrazu (v násobcích její poloviny) je vidět vodorovně a svisle
    function podily() {
        var r = rozmery(), dl = Math.max(r.vw, r.vh), sc = Math.max(r.W / r.vw, r.H / r.vh);
        return { h: r.W / sc / dl, v: r.H / sc / dl };
    }
    var _cache = null, _cacheT = 0, _cacheZ = null;
    // viditelný zorný úhel právě teď: { h, v } ve stupních
    function fov() {
        var t = Date.now(), z = zaber();
        if (_cache && t - _cacheT < 250 && _cacheZ === z) return _cache;   // clientWidth každý snímek = zbytečný layout
        var p = podily(), k = Math.tan(z / 2 * D);
        _cache = { h: 2 * Math.atan(k * p.h) / D, v: 2 * Math.atan(k * p.v) / D };
        _cacheT = t; _cacheZ = z;
        return _cache;
    }
    // celý obraz videa (bez ořezu oknem) — pro sledování pohybu v obraze
    function obraz() {
        var r = rozmery(), dl = Math.max(r.vw, r.vh), k = Math.tan(zaber() / 2 * D);
        return { h: 2 * Math.atan(k * r.vw / dl) / D, v: 2 * Math.atan(k * r.vh / dl) / D };
    }
    // KALIBRACE: „teď je na šířku displeje vidět h stupňů" → přepočet na stálý údaj telefonu
    function nastavSirku(h, neukladat) {
        h = +h; var s = vis(); if (!s || !isFinite(h) || h <= 0 || h >= 170) return null;
        return nastavZaber(2 * Math.atan(Math.tan(h / 2 * D) / podily().h) / D, neukladat);
    }
    function nastavZaber(z, neukladat) {
        var s = vis(); if (!s || !isFinite(+z)) return null;
        s.fovKam = Math.round(Math.max(MIN, Math.min(MAX, +z)) * 10) / 10;
        _cache = null;
        if (!neukladat) {
            _ulozeny = s.fovKam; try { localStorage.setItem(LS, String(s.fovKam)); } catch (e) { /* zůstane v zakázce */ }
            try { if (typeof setStoredData === 'function') setStoredData('arVisSettings12', JSON.stringify(s)); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'ar-projekce:uloz'); }
        }
        var sl = document.getElementById('s-fovkam'), tx = document.getElementById('s-fovkam-val');
        if (sl) sl.value = s.fovKam; if (tx) tx.innerText = Math.round(s.fovKam);
        return s.fovKam;
    }

    function uhelDispleje() {
        var a = (window.screen && screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle
            : (typeof window.orientation === 'number' ? window.orientation : 0);
        return ((a % 360) + 360) % 360;
    }
    // náklon obrazu z beta/gamma (radiány, −π..π); kladně = obsah se na displeji otáčí po směru hodin
    function naklon(beta, gamma) {
        var b = beta * D, g = gamma * D;
        var r = -Math.atan2(Math.cos(b) * Math.sin(g), Math.sin(b)) - uhelDispleje() * D;
        return Math.atan2(Math.sin(r), Math.cos(r));
    }

    function naDisplej(c, pj, vOff) {
        return { x: 50 + (c.r / c.f) / Math.tan(pj.halfH * D) * 50, y: 50 + (c.d / c.f) / Math.tan(pj.halfV * D) * 50 - (vOff || 0) };
    }
    // Bod: dist = vodorovná vzdálenost (m), diff = azimut od směru kamery (°), dolu = o kolik m je pod kamerou.
    // pj = { pitch (° pod obzor), roll (rad), halfH, halfV }. Vrací x, y v % překryvu; pred = je před kamerou.
    function bod(dist, diff, dolu, pj, vOff) {
        var a = diff * D, p = (pj.pitch || 0) * D, vpred = dist * Math.cos(a);
        var r = dist * Math.sin(a), f = vpred * Math.cos(p) + dolu * Math.sin(p), d = dolu * Math.cos(p) - vpred * Math.sin(p);
        if (pj.roll) { var cr = Math.cos(pj.roll), sr = Math.sin(pj.roll), t = r * cr - d * sr; d = r * sr + d * cr; r = t; }
        var c = { r: r, d: d, f: f }, pred = f > BLIZKO;
        var o = naDisplej(pred ? c : { r: r, d: d, f: BLIZKO }, pj, vOff);
        return { x: o.x, y: o.y, diff: diff, dist: dist, pred: pred, kam: c, pj: pj, vOff: vOff || 0 };
    }
    // Úsečka mezi dvěma body z bod(): { x1, y1, x2, y2 } nebo null, když je celá za kamerou.
    function usecka(a, b) {
        if (!a || !b || (!a.pred && !b.pred)) return null;
        function rez(z, k) {   // z je za rovinou, k před ní
            var t = (BLIZKO - z.kam.f) / (k.kam.f - z.kam.f);
            return naDisplej({ r: z.kam.r + (k.kam.r - z.kam.r) * t, d: z.kam.d + (k.kam.d - z.kam.d) * t, f: BLIZKO }, k.pj, k.vOff);
        }
        var p = a.pred ? a : rez(a, b), q = b.pred ? b : rez(b, a);
        // celá vedle displeje → nekreslit
        if ((p.x < -5 && q.x < -5) || (p.x > 105 && q.x > 105) || (p.y < -5 && q.y < -5) || (p.y > 105 && q.y > 105)) return null;
        return { x1: p.x, y1: p.y, x2: q.x, y2: q.y };
    }
    // Zeměpisný bod → displej. o: { lat, lng, heading, pj, oko (výška očí m), vOff, dz (výška terénu bodu vůči mně) }
    function zem(lat, lng, o) {
        var dist = getDistance(o.lat, o.lng, lat, lng), brg = getBearing(o.lat, o.lng, lat, lng);
        return bod(dist, ((brg - o.heading + 540) % 360) - 180, o.oko - (o.dz || 0), o.pj, o.vOff);
    }
    // Opačně: místo na displeji (% šířky a výšky) → { odch: ° od směru kamery, dolu: ° pod obzorem }
    function uhly(x, y, pj, vOff) {
        var r = (x - 50) / 50 * Math.tan(pj.halfH * D), d = (y - 50 + (vOff || 0)) / 50 * Math.tan(pj.halfV * D), f = 1;
        if (pj.roll) { var cr = Math.cos(pj.roll), sr = Math.sin(pj.roll), t = r * cr + d * sr; d = -r * sr + d * cr; r = t; }
        var p = (pj.pitch || 0) * D, vpred = f * Math.cos(p) - d * Math.sin(p), dolu = f * Math.sin(p) + d * Math.cos(p);
        return { odch: Math.atan2(r, vpred) / D, dolu: Math.atan2(dolu, Math.hypot(r, vpred)) / D };
    }

    window.AGProjekce = { VYCHOZI: VYCHOZI, MIN: MIN, MAX: MAX, zaber: zaber, fov: fov, obraz: obraz, nastavSirku: nastavSirku, nastavZaber: nastavZaber,
        uhelDispleje: uhelDispleje, naklon: naklon, bod: bod, usecka: usecka, zem: zem, uhly: uhly };
})();
