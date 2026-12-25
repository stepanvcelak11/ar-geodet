// ===== QTRIG — PŘESNÉ SOUŘADNICE V ČR (v448) ==========================================
// PROČ: Křovák se počítal jen ze sedmi čísel (+towgs84) — proti úřednímu převodu ČÚZK je to
// v průměru 16 cm vedle, místy půl metru. Výška brala světový geoid. A telefon hlásí polohu
// v systému, který se s evropskou deskou nehýbe: proti souřadnicím z katastru už o 95 cm.
//
// CO DĚLÁ (na jednom místě, zbytek appky o tom neví):
//   1. MŘÍŽKA ČÚZK — obalí globální proj4: každý převod z/do 'EPSG:5514' dostane opravu z
//      data/cz-mrizka.bin (46 kB, ČÚZK, CC BY 4.0, vyrábí scripts/gen_cz_mrizka.py). Proti
//      úřednímu převodu pak zbývá ~5 mm. Než se soubor stáhne, platí původní vzorec.
//   2. VÝŠKA — AGMrizka.N(lat,lng): kvazigeoid CR-2005 (js/sour-zeme.js undulace).
//   3. POSUN DESKY — poloha z GPS se přepočte z „dneška" do ETRS89 (1989), ve kterém jsou katastr
//      i úřední body. Přijímač s opravami (chyba pod půl metru) už ETRS89 posílá, ten se nemění;
//      zakázka srovnaná na známé body před touhle verzí taky ne (posun už má v sobě).
//   4. AGMrizka.esri(odpověď) — geometrie z ČÚZK vyžádaná v S-JTSK (outSR 5514) → lng/lat.
//
// Načítat HNED ZA proj4 a před vším, co převádí nebo sleduje polohu. Odstranění: smaž soubor +
// <script> v index.html; vše spadne na původní vzorec (dotazy ČÚZK se ptají na agSR()).
// ================================================================================
(function () {
    'use strict';
    if (window.AGMrizka || typeof proj4 !== 'function') return;
    function swallow(e, kde) { try { window.AG && AG.swallow && AG.swallow(e, 'souradnice-cz:' + kde); } catch (x) { /* nic */ } }

    var KR = 'EPSG:5514', RAD = 66, SL = 116, g = null, nacteno, puvodni = proj4;
    var hotovo = new Promise(function (r) { nacteno = r; });

    // složka k (0, 1 = oprava souřadnic v m; 2 = výška) bilineárně, null mimo mřížku
    function hodnota(lat, lng, k) {
        if (!g) return null;
        var i = (lat - 48.5) / 0.04, j = (lng - 12) / 0.06, i0 = Math.floor(i), j0 = Math.floor(j), s = 0;
        if (!(i0 >= 0 && j0 >= 0 && i0 < RAD - 1 && j0 < SL - 1)) return null;
        for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) {
            var v = g[((i0 + a) * SL + j0 + b) * 3 + k];
            if (v === -32768) return null;
            s += v * (a ? i - i0 : 1 - i + i0) * (b ? j - j0 : 1 - j + j0);
        }
        return s / 1000;
    }
    function pricti(xy, lng, lat, zn) {
        var a = hodnota(lat, lng, 0), b = hodnota(lat, lng, 1);
        return a == null || b == null ? xy : [xy[0] + zn * a, xy[1] + zn * b].concat(xy.slice(2));
    }
    function doKrovaka(z, c) {
        var ll = z === 'EPSG:4326' || z === 'WGS84' ? c : puvodni(z, 'EPSG:4326', c.slice());
        return pricti(puvodni(z, KR, c.slice()), ll[0], ll[1], 1);
    }
    function zKrovaka(na, c) {
        var ll = puvodni(KR, 'EPSG:4326', c.slice());
        for (var i = 0; i < 2; i++) ll = puvodni(KR, 'EPSG:4326', pricti(c, ll[0], ll[1], -1));   // oprava se bere v místě výsledku
        return na === 'EPSG:4326' || na === 'WGS84' ? ll : puvodni('EPSG:4326', na, ll);
    }
    function obal(z, na, c) {
        if (g && Array.isArray(c) && z !== na) {
            if (na === KR) return doKrovaka(z, c);
            if (z === KR) return zKrovaka(na, c);
        }
        return puvodni.apply(this, arguments);
    }
    Object.keys(puvodni).forEach(function (k) { obal[k] = puvodni[k]; });
    window.proj4 = obal;

    function zBufferu(ab) {
        if (ab.byteLength !== RAD * SL * 6) throw new Error('cz-mrizka.bin: ' + ab.byteLength + ' B');
        var dv = new DataView(ab), p = new Int16Array(RAD * SL * 3);
        for (var i = 0; i < p.length; i++) p[i] = dv.getInt16(i * 2, true);
        g = p; nacteno();
    }
    function tahni() {
        if (g || typeof fetch !== 'function') return;
        fetch('data/cz-mrizka.bin').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
            .then(zBufferu).catch(function (e) { swallow(e, 'fetch'); setTimeout(tahni, 60000); });
    }
    tahni();

    // ---- odpovědi ČÚZK (ArcGIS JSON) v S-JTSK → lng/lat na místě; co už je ve stupních, nechá být
    function bodLL(c) {
        if (!(Math.abs(c[0]) > 1000)) return c;
        var ll = obal(KR, 'EPSG:4326', [c[0], c[1]]);
        return [+ll[0].toFixed(8), +ll[1].toFixed(8)];
    }
    function esri(j) {
        try {
            ((j && (j.features || j.results)) || []).forEach(function (f) {
                var q = f.geometry; if (!q) return;
                if (q.rings) q.rings = q.rings.map(function (r) { return r.map(bodLL); });
                if (q.paths) q.paths = q.paths.map(function (r) { return r.map(bodLL); });
                if (typeof q.x === 'number') { var b = bodLL([q.x, q.y]); q.x = b[0]; q.y = b[1]; }
            });
        } catch (e) { swallow(e, 'esri'); }
        return j;
    }
    // úřední bod: souřadnice Y, X z databáze ČÚZK přebijí převod udělaný serverem (když k sobě patří)
    function bod(attr, lat, lng) {
        try {
            var c = function (k) { return parseFloat(String(attr[k]).replace(',', '.')); }, Y = Math.abs(c('Y')), X = Math.abs(c('X'));
            if (!g || !(Y > 4e5 && Y < 935e3 && X > 935e3 && X < 13e5)) return null;
            var ll = obal(KR, 'EPSG:4326', [-Y, -X]);
            return Math.abs(ll[1] - lat) < 3e-5 && Math.abs(ll[0] - lng) < 4e-5 ? { lat: ll[1], lng: ll[0] } : null;
        } catch (e) { swallow(e, 'bod'); return null; }
    }

    // ---- posun evropské desky (ITRF2014: otáčení −0,085 / −0,531 / 0,770 tisícin vteřiny za rok) ----
    var MAS = Math.PI / 648e6, OD = 'agDeska_v1', odKdy = 0;
    try { odKdy = +localStorage.getItem(OD); if (!odKdy) { odKdy = Date.now(); localStorage.setItem(OD, String(odKdy)); } } catch (e) { odKdy = Date.now(); }
    function rychlost(lat, lng) {   // [na východ, na sever] m/rok
        var f = lat * Math.PI / 180, l = lng * Math.PI / 180, R = 6378137, wx = -0.085 * MAS, wy = -0.531 * MAS, wz = 0.770 * MAS;
        return [R * (wz * Math.cos(f) - Math.sin(f) * (wx * Math.cos(l) + wy * Math.sin(l))), R * (wx * Math.sin(l) - wy * Math.cos(l))];
    }
    function srovnana() {   // zakázka srovnaná na známé body před touhle verzí
        try {
            var o = JSON.parse(localStorage.getItem((localStorage.getItem('arActiveProjectId') || 'default') + '_helmertLoc'));
            return !!(o && o.m && o.on !== false && !(+o.od >= odKdy));
        } catch (e) { return false; }
    }
    function deska(lat, lng, acc) {
        if (!(lat > 42 && lat < 72 && lng > -11 && lng < 32) || (acc != null && acc < 0.5) || srovnana()) return null;
        var v = rychlost(lat, lng), n = new Date().getFullYear() + new Date().getMonth() / 12 - 1989, m = 111320;
        return { lat: -v[1] * n / m, lng: -v[0] * n / (m * Math.cos(lat * Math.PI / 180)) };
    }
    function fix(p) {
        try {
            var c = p.coords, d = deska(c.latitude, c.longitude, c.accuracy); if (!d) return p;
            return { timestamp: p.timestamp, coords: { latitude: c.latitude + d.lat, longitude: c.longitude + d.lng, accuracy: c.accuracy,
                altitude: c.altitude, altitudeAccuracy: c.altitudeAccuracy, heading: c.heading, speed: c.speed } };
        } catch (e) { swallow(e, 'fix'); return p; }
    }
    try {
        var geo = navigator.geolocation;
        ['watchPosition', 'getCurrentPosition'].forEach(function (k) {
            if (!geo || typeof geo[k] !== 'function') return;
            var nat = geo[k].bind(geo);
            geo[k] = function (ok, chyba, o) { return nat(function (p) { if (typeof ok === 'function') ok(fix(p)); }, chyba, o); };
        });
    } catch (e) { swallow(e, 'geolocation'); }

    window.agSR = function () { return g ? '5514' : '4326'; };   // v čem si říkat ČÚZK o geometrii
    window.AGMrizka = {
        N: function (lat, lng) { var v = hodnota(lat, lng, 2); return v == null ? null : v + 42; },
        esri: esri, bod: bod, deska: deska, zBufferu: zBufferu, hotovo: hotovo, nacteno: function () { return !!g; },
        // souřadnice bodu, který appka uložila původním vzorcem (Y, X platí, zeměpisné se přepočtou)
        prepocti: function (lat, lng) { if (!g || hodnota(lat, lng, 0) == null) return null; var ll = zKrovaka('EPSG:4326', puvodni('EPSG:4326', KR, [lng, lat])); return { lat: ll[1], lng: ll[0] }; }
    };
})();
