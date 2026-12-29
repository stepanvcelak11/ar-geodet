// ===== QTRIG — VÝMĚNNÉ FORMÁTY + KRESBA Z KÓDŮ + PROTOKOL ZAKÁZKY (v443, ODPOJITELNÁ vrstva) =====
// Neinvazivní: NEEDITUJE logika.js ani grafika.js, čte persistentCustomPoints, pointLines,
// projects/activeProjectId a pomocníky agMistniPole / AGSour.proCad / agOsy.
//
// 1) KRESBA Z KÓDŮ (window.AGKresba.linie)
//    Kódování existuje od dávna (Vložit bod → Kód, přípony /Z /K /U, viz logika.js
//    agKodZaklad), ale appka z něj sama nic nekreslila — linie vznikly až v kanceláři.
//    Pravidla (stejná, jaká uživatel v nápovědě kódu čte):
//      • body se stejným kódem se v POŘADÍ MĚŘENÍ (pořadí v seznamu bodů) spojí do linie,
//      • /Z začne novou linii téhož kódu, /K linii ukončí, /U ji ukončí a uzavře (budova),
//      • bodové kódy (šachta, vpusť, sloup, strom, roh budovy a kódy z kódovníku s druhem
//        „bod") linii netvoří — leda by měly příponu /Z, /K nebo /U.
//    Linie z kódů jde do DXF (vrstva KOD_<kód>, POLYLINE R12), do LandXML (PlanFeature)
//    a do náčrtu v protokolu.
//
// 2) GSI-16 (Leica) — window.exportPointsGSI
//    Slovo = WI (2) + 4 znaky info + znaménko + 16 znaků dat + mezera; řádek začíná „*".
//    11 číslo bodu, 81/82/83 souřadnice v mm (jednotka „0"), 71 kód.
//    V ČR jde S-JTSK KLADNĚ: 81 = Y, 82 = X — tak to od Leicy čte Groma, Kokeš i MicroGeo.
//    Jinde 81 = východ, 82 = sever místního systému země (AGSour.proCad).
//
// 3) LandXML 1.2 — window.exportPointsLandXML
//    CgPoint „sever východ výška" v CAD orientaci (stejně jako DXF: v ČR záporný Křovák
//    EPSG:5514, jinde východ/sever), linie z kódů jako PlanFeature, spojnice jako PlanFeature.
//
// 4) PROTOKOL ZAKÁZKY — window.agOpenProtokolZakazky
//    JEDEN dokument místo tří: hlavička, souhrn, náčrt, body s kódem a přesností,
//    linie z kódů (délka, plocha), vytyčení (projekt → skutečnost, z js/protokol-vytyceni.js),
//    poznámka a podpis. Tisk / PDF přes prohlížeč (@media print) — bez CDN knihovny,
//    takže funguje offline. Uložit jako HTML jde přes agShareOrDownload.
//
// Odstranění: smaž tento soubor + řádek v index.html (+ položku v sw.js, záznam v registru).
// ================================================================================
(function () {
    'use strict';
    if (window.AGKresba) return;

    var ID = 'ag-pz';

    function T(s, p) { try { if (window.AGJazyk && AGJazyk.t) return AGJazyk.t(s, p); } catch (e) { /* nic */ } return p ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return p[k] != null ? p[k] : m; }) : s; }
    function swallow(e, kde) { try { if (window.AG && AG.swallow) AG.swallow(e, kde || 'vymenne-formaty'); } catch (err) { /* nic */ } }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function info(t) { try { (window.quickToast || window.agInfo || alert)(t); } catch (e) { swallow(e, 'info'); } }
    function body() { try { return (typeof persistentCustomPoints !== 'undefined' && Array.isArray(persistentCustomPoints)) ? persistentCustomPoints.filter(function (p) { return p && isFinite(+p.lat) && isFinite(+p.lng); }) : []; } catch (e) { return []; } }
    function spojnice() { try { return (typeof pointLines !== 'undefined' && Array.isArray(pointLines)) ? pointLines : []; } catch (e) { return []; } }
    function osy() { try { if (window.agOsy) return agOsy(); } catch (e) { swallow(e, 'osy'); } return { osaA: 'Y', osaB: 'X', system: 'S-JTSK', vyska: 'Bpv', krovak: true }; }
    function zakazka() {
        try {
            var p = (typeof projects !== 'undefined' && Array.isArray(projects)) ? projects.find(function (x) { return x && x.id === activeProjectId; }) : null;
            return (p && p.name) || T('Zakázka');
        } catch (e) { return T('Zakázka'); }
    }
    function nazevSouboru(pripona) {
        var z = String(zakazka()).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'zakazka';
        return z + '_' + new Date().toISOString().slice(0, 10) + '.' + pripona;
    }
    // místní souřadnice v podobě, jakou čte člověk (S-JTSK kladně Y, X)
    function mistni(p) { try { var m = window.agMistniPole(+p.lat, +p.lng); if (m && isFinite(m[0]) && isFinite(m[1])) return { a: m[0], b: m[1] }; } catch (e) { swallow(e, 'mistni'); } return null; }
    // CAD orientace (východ, sever) — jako js/dxf-export.js
    function cad(p) {
        try {
            if (window.AGSour && AGSour.proCad) { var c = AGSour.proCad(+p.lat, +p.lng); if (c && isFinite(c.x) && isFinite(c.y)) return { e: c.x, n: c.y }; }
            var m = mistni(p); if (m) return osy().krovak ? { e: -m.a, n: -m.b } : { e: m.a, n: m.b };
        } catch (e) { swallow(e, 'cad'); }
        return null;
    }
    function vyska(p) { return (p.vyska != null && p.vyska !== '' && isFinite(+p.vyska)) ? +p.vyska : null; }
    function presnost(p) { var q = p.prov || {}; var a = q.acc != null ? q.acc : p.acc; return (a != null && isFinite(+a)) ? +a : null; }
    function cislo(n, d) { return (n == null || !isFinite(n)) ? '—' : Number(n).toFixed(d == null ? 2 : d); }
    function stahni(text, jmeno, mime) {
        var blob = new Blob([text], { type: mime + ';charset=utf-8' });
        if (typeof window.agShareOrDownload === 'function') return window.agShareOrDownload(blob, jmeno, mime)['catch'](function (e) { swallow(e, 'stahni'); });
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = jmeno; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        return Promise.resolve('download');
    }

    // ---------- 1) KRESBA Z KÓDŮ ----------
    // Výpočet (rozbor kódu, linie, délka a plocha, slovo GSI) je od v443 v ES modulu
    // js/esm/kresba.mjs (window.AGEsm.kresba, testy v scripts/test_esm.mjs). Tady jen
    // dodáváme svět appky: souřadnice bodu (cad) a kódovník z kanceláře.
    function K() { return (window.AGEsm && window.AGEsm.kresba) || null; }
    function kodovnik() { try { return window.agKodovnik ? agKodovnik() : []; } catch (e) { swallow(e, 'kodovnik'); return []; } }
    function rozeber(kod) { var k = K(); return k ? k.rozeberKod(kod) : { zaklad: String(kod || '').trim(), pripona: '' }; }
    function linie(pts) {
        var k = K(); if (!k) return [];
        var kv = kodovnik();
        return k.linieZKodu(pts || body(), { jeBodovy: function (z) { return k.jeBodovyKod(z, kv); }, souradnice: cad });
    }

    // ---------- 2) GSI-16 ----------
    function gsiSlovo(wi, info4, hodnota) { return K().gsiSlovo(wi, info4, hodnota); }
    function gsiText(pts) {
        var krovak = osy().krovak, L = [], n = 0;
        pts.forEach(function (p) {
            var y, x;
            if (krovak) { var m = mistni(p); if (!m) return; y = m.a; x = m.b; }
            else { var c = cad(p); if (!c) return; y = c.e; x = c.n; }
            n++;
            var blok = String(n % 10000); while (blok.length < 4) blok = '0' + blok;
            var r = '*' + gsiSlovo('11', blok, String(p.name || n)) + gsiSlovo('81', '..00', y) + gsiSlovo('82', '..00', x);
            var h = vyska(p); if (h != null) r += gsiSlovo('83', '..00', h);
            if (p.kod) r += gsiSlovo('71', '....', String(p.kod));
            L.push(r);
        });
        return L.join('\r\n') + (L.length ? '\r\n' : '');
    }
    window.exportPointsGSI = function () {
        var pts = body();
        if (!K()) { info(T('Export se nepodařil — prohlížeč nenačetl výpočetní modul. Zkus appku zavřít a otevřít.')); return; }
        if (!pts.length) { info(T('Nemáš žádné body.')); return; }
        stahni(gsiText(pts), nazevSouboru('gsi'), 'text/plain');
    };

    // ---------- 3) LandXML ----------
    function x(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function landXmlText(pts) {
        var o = osy(), dnes = new Date(), jmena = {}, out = [];
        function jmeno(p) { var j = String(p.name || p.id), k = j, i = 2; while (jmena[k] && jmena[k] !== p.id) k = j + '_' + (i++); jmena[k] = p.id; p._lx = k; return k; }
        out.push('<?xml version="1.0" encoding="UTF-8"?>');
        out.push('<LandXML xmlns="http://www.landxml.org/schema/LandXML-1.2" version="1.2" date="' + dnes.toISOString().slice(0, 10) + '" time="' + dnes.toTimeString().slice(0, 8) + '">');
        out.push('  <Units><Metric linearUnit="meter" areaUnit="squareMeter" volumeUnit="cubicMeter" angularUnit="decimal degrees" directionUnit="decimal degrees"/></Units>');
        out.push('  <CoordinateSystem name="' + x(o.krovak ? 'S-JTSK / Krovak East North' : o.system) + '"' + (o.krovak ? ' epsgCode="5514"' : (o.epsg ? ' epsgCode="' + x(o.epsg) + '"' : '')) + ' verticalDatum="' + x(o.vyska || '') + '"/>');
        out.push('  <Application name="QTRIG" manufacturer="QTRIG" version="443"/>');
        out.push('  <Project name="' + x(zakazka()) + '"/>');
        out.push('  <CgPoints>');
        var jsou = {};
        pts.forEach(function (p) {
            var c = cad(p); if (!c) return;
            var h = vyska(p); jsou[p.id] = 1;
            out.push('    <CgPoint name="' + x(jmeno(p)) + '"' + (p.kod ? ' code="' + x(p.kod) + '"' : '') + '>' + c.n.toFixed(3) + ' ' + c.e.toFixed(3) + (h != null ? ' ' + h.toFixed(3) : '') + '</CgPoint>');
        });
        out.push('  </CgPoints>');
        var L = linie(pts), sp = spojnice(), f = [];
        L.forEach(function (l, i) {
            var b = l.body.filter(function (p) { return jsou[p.id]; }); if (b.length < 2) return;
            if (l.uzavrena) b = b.concat([b[0]]);
            var g = [];
            for (var k = 1; k < b.length; k++) g.push('        <Line><Start pntRef="' + x(b[k - 1]._lx) + '"/><End pntRef="' + x(b[k]._lx) + '"/></Line>');
            f.push('    <PlanFeature name="' + x(l.kod + ' ' + (i + 1)) + '" code="' + x(l.kod) + '">\n      <CoordGeom>\n' + g.join('\n') + '\n      </CoordGeom>\n    </PlanFeature>');
        });
        sp.forEach(function (s, i) {
            var a = cad({ lat: s.aLat, lng: s.aLng }), b = cad({ lat: s.bLat, lng: s.bLng }); if (!a || !b) return;
            f.push('    <PlanFeature name="' + x(T('spojnice') + ' ' + (i + 1)) + '">\n      <CoordGeom>\n        <Line><Start>' + a.n.toFixed(3) + ' ' + a.e.toFixed(3) + '</Start><End>' + b.n.toFixed(3) + ' ' + b.e.toFixed(3) + '</End></Line>\n      </CoordGeom>\n    </PlanFeature>');
        });
        if (f.length) out.push('  <PlanFeatures name="' + x(T('Kresba z kódů')) + '">\n' + f.join('\n') + '\n  </PlanFeatures>');
        out.push('</LandXML>');
        pts.forEach(function (p) { delete p._lx; });
        return out.join('\n') + '\n';
    }
    window.exportPointsLandXML = function () {
        var pts = body();
        if (!pts.length) { info(T('Nemáš žádné body.')); return; }
        stahni(landXmlText(pts), nazevSouboru('xml'), 'application/xml');
    };

    // ---------- DXF: linie z kódů (volá js/dxf-export.js, když tenhle modul běží) ----------
    // v451: celý soubor v jednom pásmu (viz AGSour.vJednomPasmu)
    ['exportPointsGSI', 'exportPointsLandXML'].forEach(function (n) { var f = window[n]; if (typeof f !== 'function' || f.__pasmo) return; window[n] = function () { var a = arguments, t = this, b = (typeof persistentCustomPoints !== 'undefined') ? persistentCustomPoints : []; return window.AGSour && AGSour.vJednomPasmu ? AGSour.vJednomPasmu(b, function () { return f.apply(t, a); }) : f.apply(t, a); }; window[n].__pasmo = true; });
    function dxfVrstva(kod) {
        return ('KOD_' + String(kod).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9_\-$]+/g, '_')).slice(0, 31);
    }
    function dxfLinie(pts) {
        var L = linie(pts), vrstvy = {}, ent = [];
        function g(c, v) { ent.push(String(c)); ent.push(String(v)); }
        L.forEach(function (l) {
            var c = l.body.map(function (p) { var q = cad(p); return q ? { e: q.e, n: q.n, h: vyska(p) || 0 } : null; }).filter(Boolean);
            if (c.length < 2) return;
            var v = dxfVrstva(l.kod); vrstvy[v] = 1;
            g(0, 'POLYLINE'); g(8, v); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, (l.uzavrena ? 1 : 0) | 8);
            c.forEach(function (q) { g(0, 'VERTEX'); g(8, v); g(10, q.e.toFixed(3)); g(20, q.n.toFixed(3)); g(30, q.h.toFixed(3)); g(70, 32); });
            g(0, 'SEQEND'); g(8, v);
        });
        return { vrstvy: Object.keys(vrstvy), entity: ent, pocet: L.length };
    }

    // ---------- 4) PROTOKOL ZAKÁZKY ----------
    var METODA = { 'gps-avg': 'GPS průměrování', 'gps': 'GPS jednorázově', 'ruc': 'ručně zadáno', 'import': 'import', 'mapa': 'z mapy', 'rajon': 'rajón', 'protinani': 'protínání', 'tachy': 'tachymetrie', 'katastr': 'přichyceno k lomu parcely', 'vykres': 'přichyceno k bodu výkresu', 'mapa-budova': 'přichyceno k rohu budovy', 'edit': 'upraveno' };
    function metoda(p) { var q = p.prov || {}, o = q.origin || p.origin || ''; var t = METODA[o] ? T(METODA[o]) : (o || '—'); if (q.n) t += ' (' + q.n + '×)'; return t; }
    function naceti() {
        try {
            var w = (typeof window.agFirmName === 'function') ? window.agFirmName() : '';
            if (w) return w;
            var f = JSON.parse(localStorage.getItem('agFirma_v1') || 'null');
            return (f && f.firmName && f.firmName !== 'Moje firma') ? f.firmName : '';
        } catch (e) { return ''; }
    }
    function nacrt(pts, L) {
        var c = pts.map(function (p) { var q = cad(p); return q ? { p: p, e: q.e, n: q.n } : null; }).filter(Boolean);
        if (!c.length) return '';
        var mnE = Infinity, mxE = -Infinity, mnN = Infinity, mxN = -Infinity;
        c.forEach(function (q) { mnE = Math.min(mnE, q.e); mxE = Math.max(mxE, q.e); mnN = Math.min(mnN, q.n); mxN = Math.max(mxN, q.n); });
        var W = 640, H = 360, pad = 28, sx = (mxE - mnE) || 1, sy = (mxN - mnN) || 1, k = Math.min((W - 2 * pad) / sx, (H - 2 * pad) / sy);
        var ox = (W - sx * k) / 2, oy = (H - sy * k) / 2;
        function X(e) { return (ox + (e - mnE) * k).toFixed(1); }
        function Y(n) { return (H - oy - (n - mnN) * k).toFixed(1); }
        var s = '<svg class="pz-nacrt" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(T('Náčrt zakázky')) + '">';
        s += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#fff" stroke="#bbb"/>';
        spojnice().forEach(function (l) {
            var a = cad({ lat: l.aLat, lng: l.aLng }), b = cad({ lat: l.bLat, lng: l.bLng }); if (!a || !b) return;
            s += '<line x1="' + X(a.e) + '" y1="' + Y(a.n) + '" x2="' + X(b.e) + '" y2="' + Y(b.n) + '" stroke="#2563eb" stroke-width="1.2" stroke-dasharray="5 3"/>';
        });
        L.forEach(function (l) {
            var q = l.body.map(cad).filter(Boolean); if (q.length < 2) return;
            var d = q.map(function (v, i) { return (i ? 'L' : 'M') + X(v.e) + ' ' + Y(v.n); }).join(' ') + (l.uzavrena ? ' Z' : '');
            s += '<path d="' + d + '" fill="' + (l.uzavrena ? 'rgba(15,118,110,.08)' : 'none') + '" stroke="#0f766e" stroke-width="1.8"/>';
        });
        c.forEach(function (q) {
            s += '<circle cx="' + X(q.e) + '" cy="' + Y(q.n) + '" r="3" fill="#111"/>';
            if (c.length <= 80) s += '<text x="' + (+X(q.e) + 5) + '" y="' + (+Y(q.n) - 5) + '" font-size="10" fill="#111">' + esc(q.p.name || '') + '</text>';
        });
        // sever a měřítko
        // měřítko 1–2–5 × 10ⁿ, asi čtvrtina šířky náčrtu
        var m0 = Math.pow(10, Math.floor(Math.log10(Math.max(1, sx / 4)))), m = [5, 2, 1].map(function (f) { return f * m0; }).filter(function (v) { return v <= Math.max(1, sx / 4); })[0] || m0, mp = m * k;
        s += '<g font-size="10" fill="#333"><path d="M' + (W - 20) + ' 30 l6 14 h-12 z" fill="#333"/><text x="' + (W - 23) + ' " y="24">S</text>';
        s += '<line x1="14" y1="' + (H - 14) + '" x2="' + (14 + mp).toFixed(1) + '" y2="' + (H - 14) + '" stroke="#333" stroke-width="2"/><text x="14" y="' + (H - 18) + '">' + m + ' m</text></g>';
        return s + '</svg>';
    }
    function vytyceni() {
        try { if (window.AGProtVyt && AGProtVyt.radky) return AGProtVyt.radky(); } catch (e) { swallow(e, 'vyt'); }
        return [];
    }
    function protokolHtml() { return window.AGSour && AGSour.vJednomPasmu ? AGSour.vJednomPasmu(body(), protokolHtml0) : protokolHtml0(); }
    function protokolHtml0() {
        var pts = body(), L = linie(pts), V = vytyceni(), o = osy(), vyt = V.filter(function (r) { return r.dp != null; });
        var overeno = pts.filter(function (p) { return p.prov && p.prov.recheck && isFinite(p.prov.recheck.d); }).length;
        var h = '<div class="pz-dok">';
        h += '<header class="pz-hl"><div><div class="pz-app">QTRIG</div><h1>' + esc(T('Protokol zakázky')) + '</h1><div class="pz-zak">' + esc(zakazka()) + '</div></div>';
        h += '<table class="pz-meta"><tr><th>' + esc(T('Datum')) + '</th><td>' + esc(new Date().toLocaleString()) + '</td></tr>';
        h += '<tr><th>' + esc(T('Souřadnice')) + '</th><td>' + esc(o.krovak ? 'S-JTSK (EPSG:5514)' : (o.system || '')) + '</td></tr>';
        h += '<tr><th>' + esc(T('Výšky')) + '</th><td>' + esc(o.vyska || '—') + '</td></tr>';
        var f = naceti(); if (f) h += '<tr><th>' + esc(T('Zhotovitel')) + '</th><td>' + esc(f) + '</td></tr>';
        h += '</table></header>';
        h += '<section class="pz-souhrn"><div><b>' + pts.length + '</b>' + esc(T('bodů')) + '</div><div><b>' + L.length + '</b>' + esc(T('linií z kódů')) + '</div><div><b>' + vyt.length + '</b>' + esc(T('vytyčeno')) + '</div><div><b>' + overeno + '</b>' + esc(T('ověřeno kontrolou')) + '</div></section>';
        if (pts.length) h += '<section><h2>' + esc(T('Náčrt')) + '</h2>' + nacrt(pts, L) + '</section>';
        h += '<section><h2>' + esc(T('Body')) + '</h2><div class="pz-tw"><table class="pz-t"><thead><tr><th>' + esc(T('Číslo')) + '</th><th>' + esc(T('Kód')) + '</th><th>' + esc(o.osaA || 'Y') + '</th><th>' + esc(o.osaB || 'X') + '</th><th>' + esc(T('Výška')) + '</th><th>± m</th><th>' + esc(T('Metoda')) + '</th><th>' + esc(T('Kontrola')) + '</th></tr></thead><tbody>';
        pts.forEach(function (p) {
            var m = mistni(p), a = presnost(p), rc = p.prov && p.prov.recheck;
            h += '<tr><td>' + esc(p.name || '') + '</td><td>' + esc(p.kod || '') + '</td><td class="n">' + (m ? cislo(m.a) : '—') + '</td><td class="n">' + (m ? cislo(m.b) : '—') + '</td><td class="n">' + cislo(vyska(p)) + '</td><td class="n">' + cislo(a) + '</td><td>' + esc(metoda(p)) + '</td><td class="n">' + (rc && isFinite(rc.d) ? 'Δ ' + cislo(rc.d) : '') + '</td></tr>';
        });
        if (!pts.length) h += '<tr><td colspan="8">' + esc(T('V zakázce nejsou žádné vlastní body.')) + '</td></tr>';
        h += '</tbody></table></div></section>';
        if (L.length) {
            h += '<section><h2>' + esc(T('Linie z kódů')) + '</h2><div class="pz-tw"><table class="pz-t"><thead><tr><th>' + esc(T('Kód')) + '</th><th>' + esc(T('Body')) + '</th><th>' + esc(T('Počet')) + '</th><th>' + esc(T('Délka')) + ' m</th><th>' + esc(T('Plocha')) + ' m²</th></tr></thead><tbody>';
            L.forEach(function (l) {
                h += '<tr><td>' + esc(l.kod) + (l.uzavrena ? ' <i>(' + esc(T('uzavřená')) + ')</i>' : '') + '</td><td>' + esc((l.body[0].name || '') + ' – ' + (l.body[l.body.length - 1].name || '')) + '</td><td class="n">' + l.body.length + '</td><td class="n">' + cislo(l.delka) + '</td><td class="n">' + (l.plocha != null ? cislo(l.plocha, 1) : '') + '</td></tr>';
            });
            h += '</tbody></table></div></section>';
        }
        if (V.length) {
            h += '<section><h2>' + esc(T('Vytyčení')) + '</h2><div class="pz-tw"><table class="pz-t"><thead><tr><th>' + esc(T('Bod')) + '</th><th>ΔY</th><th>ΔX</th><th>Δp</th><th>' + esc(T('Mez')) + '</th><th>± m</th><th>' + esc(T('Výsledek')) + '</th></tr></thead><tbody>';
            V.forEach(function (r) {
                var v = r.dp == null ? T('bez skutečné polohy') : (!r.prukazne ? T('neprůkazné') : (r.ok ? T('v mezi') : T('mimo mez')));
                h += '<tr><td>' + esc(r.name) + '</td><td class="n">' + cislo(r.dy) + '</td><td class="n">' + cislo(r.dx) + '</td><td class="n">' + cislo(r.dp) + '</td><td class="n">' + cislo(r.mez) + '</td><td class="n">' + cislo(r.acc) + '</td><td>' + esc(v) + '</td></tr>';
            });
            h += '</tbody></table></div></section>';
        }
        h += '<section><h2>' + esc(T('Poznámka')) + '</h2><div class="pz-pozn" contenteditable="true" data-ph="' + esc(T('Sem můžeš dopsat poznámku k zakázce…')) + '"></div></section>';
        h += '<section class="pz-podpis"><div>' + esc(T('Zpracoval')) + ': ____________________</div><div>' + esc(T('Podpis')) + ': ____________________</div></section>';
        h += '<footer class="pz-pata">' + esc(T('Souřadnice určené telefonem jsou orientační; přesnost u každého bodu je ta, kterou telefon v tu chvíli dosáhl. Podkladová data © ČÚZK a OpenStreetMap.')) + '</footer>';
        return h + '</div>';
    }
    var CSS = [
        '#' + ID + '{position:fixed;inset:0;z-index:20500;background:rgba(0,0,0,.55);display:none;overflow:auto;-webkit-overflow-scrolling:touch;}',
        '#' + ID + ' .pz-lista{position:sticky;top:0;display:flex;gap:8px;flex-wrap:wrap;padding:10px max(12px,env(safe-area-inset-right)) 10px max(12px,env(safe-area-inset-left));background:var(--bg,#111);border-bottom:1px solid var(--surface-3,#333);}',
        '#' + ID + ' .pz-lista button{flex:1 1 28%;width:auto;margin:0;min-height:44px;padding:6px 10px;font-size:14px;}#' + ID + ' .pz-lista button[data-pz="zavri"]{flex:0 0 48px;}',
        '#' + ID + ' .pz-dok{background:#fff;color:#111;max-width:820px;margin:12px auto 40px;padding:22px 20px;border-radius:8px;font:13px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;}',
        '#' + ID + ' .pz-hl{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;border-bottom:2px solid #0f766e;padding-bottom:10px;margin-bottom:12px;}',
        '#' + ID + ' .pz-app{font-weight:800;color:#0f766e;letter-spacing:.08em;font-size:11px;}',
        '#' + ID + ' h1{margin:2px 0;font-size:22px;color:#111;}#' + ID + ' .pz-zak{font-size:15px;font-weight:600;}',
        '#' + ID + ' h2{font-size:14px;margin:16px 0 6px;color:#0f766e;text-transform:uppercase;letter-spacing:.04em;}',
        '#' + ID + ' .pz-meta th{text-align:left;font-weight:600;padding:1px 10px 1px 0;color:#444;}#' + ID + ' .pz-meta td{padding:1px 0;}',
        '#' + ID + ' .pz-souhrn{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;}#' + ID + ' .pz-souhrn div{border:1px solid #ddd;border-radius:6px;padding:6px 8px;font-size:12px;color:#444;}#' + ID + ' .pz-souhrn b{display:block;font-size:20px;color:#111;}',
        '#' + ID + ' .pz-tw{overflow-x:auto;-webkit-overflow-scrolling:touch;}@media print{#' + ID + ' .pz-tw{overflow:visible;}}',
        '#' + ID + ' .pz-nacrt{width:100%;height:auto;display:block;}',
        '#' + ID + ' .pz-t{width:100%;border-collapse:collapse;font-size:12px;}#' + ID + ' .pz-t th,#' + ID + ' .pz-t td{border-bottom:1px solid #e3e3e3;padding:4px 5px;text-align:left;vertical-align:top;}#' + ID + ' .pz-t th{background:#f3f5f5;font-weight:700;}#' + ID + ' .pz-t td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;}',
        '#' + ID + ' .pz-pozn{min-height:48px;border:1px dashed #bbb;border-radius:6px;padding:6px 8px;}#' + ID + ' .pz-pozn:empty:before{content:attr(data-ph);color:#888;}',
        '#' + ID + ' .pz-podpis{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:22px;}',
        '#' + ID + ' .pz-pata{margin-top:18px;border-top:1px solid #ddd;padding-top:8px;font-size:11px;color:#555;}',
        '@media print{body>*:not(#' + ID + '){display:none!important;}#' + ID + '{position:static!important;display:block!important;background:#fff!important;overflow:visible!important;}#' + ID + ' .pz-lista{display:none!important;}#' + ID + ' .pz-dok{margin:0;max-width:none;padding:0;border-radius:0;}#' + ID + ' .pz-pozn{border:0;}#' + ID + ' .pz-pozn:empty{display:none;}#' + ID + ' tr{break-inside:avoid;}}'
    ].join('\n');
    // samostatný soubor (Uložit HTML): bez překryvu appky a lišty, styly jen pro dokument
    function cssSamostatne() {
        return CSS.split('\n').filter(function (r) { return r.indexOf('#' + ID + '{') !== 0 && r.indexOf('.pz-lista') < 0 && r.indexOf('@media print') !== 0; })
            .join('\n').split('#' + ID + ' ').join('')
            + '\nbody{margin:0;background:#eef1f1;}@media print{body{background:#fff;}.pz-dok{margin:0;max-width:none;padding:0;border-radius:0;}.pz-pozn{border:0;}tr{break-inside:avoid;}}';
    }
    function zavri() { var el = document.getElementById(ID); if (el) el.style.display = 'none'; }
    function open() {
        var el = document.getElementById(ID);
        if (!el) {
            var st = document.createElement('style'); st.id = ID + '-css'; st.textContent = CSS; document.head.appendChild(st);
            el = document.createElement('div'); el.id = ID; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', T('Protokol zakázky'));
            document.body.appendChild(el);
            el.addEventListener('click', function (ev) {
                var b = ev.target.closest && ev.target.closest('[data-pz]'); if (!b) return;
                var a = b.getAttribute('data-pz');
                if (a === 'tisk') { try { window.print(); } catch (e) { swallow(e, 'tisk'); } }
                else if (a === 'html') {
                    var d = el.querySelector('.pz-dok');
                    stahni('<!DOCTYPE html><html lang="cs"><head><meta charset="utf-8"><title>' + esc(T('Protokol zakázky') + ' — ' + zakazka()) + '</title><style>' + cssSamostatne() + '</style></head><body>' + (d ? d.outerHTML : '') + '</body></html>', nazevSouboru('html'), 'text/html');
                }
                else if (a === 'gsi') window.exportPointsGSI();
                else if (a === 'xml') window.exportPointsLandXML();
                else if (a === 'zavri') zavri();
            });
        }
        var nakresli = function () {
            el.innerHTML = '<div class="pz-lista"><button type="button" class="btn btn-primary" data-pz="tisk">' + esc(T('Tisk / PDF')) + '</button><button type="button" class="btn" data-pz="html">' + esc(T('Uložit HTML')) + '</button><button type="button" class="btn" data-pz="gsi">GSI-16</button><button type="button" class="btn" data-pz="xml">LandXML</button><button type="button" class="btn btn-secondary" data-pz="zavri" aria-label="' + esc(T('Zavřít')) + '">✕</button></div>' + protokolHtml();
            el.style.display = 'block';
        };
        // vytyčení dodává js/protokol-vytyceni.js (odložený) — kdyby ještě neběžel, dotáhneme ho
        if (!window.AGProtVyt && window.AGLazy && typeof AGLazy.need === 'function') AGLazy.need('js/protokol-vytyceni.js', nakresli);
        else nakresli();
    }
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') zavri(); });

    // tlačítko „Protokol zakázky" v Mé body → Export / Import (vedle Import / QR)
    function vlozTlacitko() {
        var q = document.getElementById('exp-actions');
        if (!q || document.getElementById('exp-protokol')) return;
        var b = document.createElement('button');
        b.type = 'button'; b.id = 'exp-protokol'; b.title = T('Protokol zakázky');
        b.innerHTML = '<svg class="icon"><use href="#i-file-text"/></svg><span>' + esc(T('Protokol')) + '<br>' + esc(T('zakázky')) + '</span>';
        b.addEventListener('click', open);
        q.appendChild(b);
    }
    vlozTlacitko();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', vlozTlacitko);

    window.agOpenProtokolZakazky = open;
    window.AGKresba = { linie: linie, rozeber: rozeber, dxf: dxfLinie, gsi: gsiText, landxml: landXmlText, protokol: protokolHtml, open: open, close: zavri };
})();
