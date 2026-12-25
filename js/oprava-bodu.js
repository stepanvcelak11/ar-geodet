// ===== QTRIG — OPRAVA BODŮ ULOŽENÝCH STARŠÍ VERZÍ (v448) ================================
// Dvě chyby, které v uložených bodech zůstaly i po opravě výpočtu:
//   1. Bod zadaný nebo nahraný v S-JTSK: platí Y, X, zeměpisné souřadnice z něj počítal hrubší
//      vzorec → přepočtou se podle mřížky ČÚZK (Y, X zůstanou, bod se posune o ~10–50 cm).
//   2. Bod změřený iPhonem: výška byla o geoid (~45 m) níž → přičte se, ale JEN když je bod
//      30–60 m pod terénem podle ČÚZK. Jinak se nic nemění.
// Každý bod nejvýš jednou (prov.opr), jen body starší než tahle verze. Změřené GPS se neposouvají.
// Odstranění: smaž soubor + <script> v index.html + řádek v js/zaklad.js.
// ================================================================================
(function () {
    'use strict';
    if (window.AGOpravaBodu) return;
    var ZADANE = { ruc: 1, 'import': 1, 'foto-ocr': 1, edit: 1, vykres: 1, 'helmert-hromadne': 1 };
    function swallow(e, kde) { try { window.AG && AG.swallow && AG.swallow(e, 'oprava-bodu:' + kde); } catch (x) { /* nic */ } }
    function body() { return typeof persistentCustomPoints !== 'undefined' && Array.isArray(persistentCustomPoints) ? persistentCustomPoints : []; }
    function zapis(p, zmena) {
        Object.assign(p, zmena); p.mts = Date.now();
        arPoints.forEach(function (a) { if (a.id === p.id) { Object.assign(a, zmena); a.prov = p.prov; a.mts = p.mts; } });
    }
    function uloz() {
        setStoredData('arCustomPoints12', JSON.stringify(persistentCustomPoints));
        try { drawAllMarkersOnMap(); initARMarkers(); } catch (e) { swallow(e, 'kresli'); }
    }
    function poloha() {
        var n = 0;
        body().forEach(function (p) {
            var v = p.prov; if (!v || v.opr || !ZADANE[v.origin] || !(v.ts < verzeOd())) return;
            var q = AGMrizka.prepocti(p.lat, p.lng); if (!q) return;
            v.opr = 1; zapis(p, q); n++;
        });
        if (n) uloz();
        return n;
    }
    // hranice „starý bod": kdy tenhle telefon poprvé pustil novou verzi (js/souradnice-cz.js)
    function verzeOd() { var t = 0; try { t = +localStorage.getItem('agDeska_v1'); } catch (e) { t = 0; } return t || Date.now(); }
    function vyska() {
        var kand = body().filter(function (p) { var v = p.prov; return v && !v.oprv && v.origin === 'gps-avg' && v.z !== 'dmr' && v.ts < verzeOd() && p.vyska != null && isFinite(p.vyska); }).slice(0, 25);
        if (!kand.length || typeof window.terrainElevAsync !== 'function' || navigator.onLine === false) return Promise.resolve(0);
        var n = 0, sahnuto = false;
        return kand.reduce(function (s, p) {
            return s.then(function () { return terrainElevAsync(p.lat, p.lng); }).then(function (t) {
                if (t == null) return;
                p.prov.oprv = 1; sahnuto = true;
                var d = p.vyska - t;
                if (d > -60 && d < -30) { zapis(p, { vyska: Math.round((p.vyska + getGeoidUndulation(p.lat, p.lng)) * 1000) / 1000 }); n++; }
            }).catch(function (e) { swallow(e, 'teren'); });
        }, Promise.resolve()).then(function () { if (sahnuto) uloz(); return n; });
    }
    function spust() {
        if (!window.AGMrizka) return Promise.resolve(0);
        return AGMrizka.hotovo.then(function () { var a = poloha(); return vyska().then(function (b) { return a + b; }); }).catch(function (e) { swallow(e, 'spust'); return 0; });
    }
    window.AGOpravaBodu = { spust: spust };
    var posl = null;   // jiná zakázka = jiné body
    setInterval(function () {
        var id = null; try { id = localStorage.getItem('arActiveProjectId') || 'default'; } catch (e) { return; }
        if (id !== posl && typeof appStarted !== 'undefined' && appStarted) { posl = id; setTimeout(spust, 1500); }
    }, 4000);
})();
