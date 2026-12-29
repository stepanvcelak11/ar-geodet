// ===== QTRIG — ZNAČKY TERÉNU V MAPĚ: prudký svah, sráz, skála, lom, důl, jeskyně (ag/lazy) =====
// (v450, uživatel: „do mapy bych přidal značky prudkého stoupání, skála, důl a takhle, aby to
//  člověk nemusel čistě z vrstevnic … viditelnější, jasnější")
//
// Funguje na celém světě a nad oběma podklady (Mapa i Ortofoto) — značky jsou Leaflet markery POD body.
// ODKUD TO JE:
//   • sráz        = hrana „cliff" z vlastní mapy (OSM; js/mapa-data.js, jde i offline); skála a lom
//                   = plochy bare_rock a quarry z téže mapy,
//   • důl, šachta, štola, jeskyně, závrt = OpenStreetMap přes Overpass (v dlaždicích mapy nejsou);
//     jeden dotaz na čtverec 0,05°, výsledek leží v telefonu 60 dní,
//   • prudký svah = spočítaný ze světového modelu výšek (AWS Terrarium, z14, skutečná podrobnost ~30 m):
//     svah na 40 m, který trvá aspoň 100 m; ≥ 30 % = prudký, ≥ 60 % = velmi prudký; mezi domy se
//     neukazuje (model bere střechy jako terén). Je to ODHAD — zářez nebo zídku model nevidí,
//     proto to říká i karta po klepnutí.
// HUSTOTA: svět se dělí na čtverce podle přiblížení (~95 px na obrazovce, nejméně 60 m) a z každého jde
//   nejvýš jedna značka od druhu — nejstrmější místo, resp. prostředek hrany. Od přiblížení 14.
// Vypínač: Vrstvy → Terén: svahy, skály, doly. Odstranění: smaž js/mapa-teren.js + <script> a řádek
// #ms-teren v index.html + záznam v js/zaklad.js; python scripts/gen_sw_assets.py --bump.
// ==========================================================================================
(function () {
    'use strict';
    if (window.AGMapaTeren) return;
    var swallow = function (e, kde) { try { window.AG && AG.swallow && AG.swallow(e, 'mapa-teren:' + kde); } catch (e2) { /* nic */ } };
    function T(cs, o) { var v = cs; try { if (window.AGJazyk) v = AGJazyk.t(cs); } catch (e) { v = cs; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

    var KEY = 'agMapaTeren_v1', st = { zap: true };
    try { var s0 = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s0 && s0.zap != null) st.zap = !!s0.zap; } catch (e) { swallow(e, 'load'); }
    function uloz() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { swallow(e, 'save'); } }

    var MIN_ZOOM = 14, PRUDKY = 30, VELMI = 60, STROP = 60;

    // Kresby 24×24, tučné tvary bez tenkých čar — čitelné i na 26 px a na slunci
    var DRUHY = {
        svah: { n: 'Prudký svah', b: '#d97706', p: 2, i: '<path d="M2 20 17 5v15z" fill="#fff"/><path d="M21 14V4m-3 3 3-3 3 3" stroke="#fff" stroke-width="2.4" fill="none" transform="translate(-1 0)"/>' },
        svah2: { n: 'Velmi prudký svah', b: '#c2410c', p: 1, i: '<path d="M6 21 15 3v18z" fill="#fff"/><path d="M20 14V4m-3 3 3-3 3 3" stroke="#fff" stroke-width="2.4" fill="none" transform="translate(-1 0)"/>' },
        sraz: { n: 'Sráz', b: '#b91c1c', p: 0, i: '<path d="M2 5h11v4l-2 3 2 3-1 6H2z" fill="#fff"/><path d="M19 6v10m-3-3 3 3 3-3" stroke="#fff" stroke-width="2.4" fill="none"/>' },
        skala: { n: 'Skála', b: '#57534e', p: 3, i: '<path d="M2 20 8 7l4 5 4-8 6 16z" fill="#fff"/><path d="m8 7 1 6 3-1" stroke="#57534e" stroke-width="1.6" fill="none"/>' },
        lom: { n: 'Lom', b: '#7c2d12', p: 3, i: '<path d="M2 5h6v5h4v5h4v5H2z" fill="#fff"/><path d="m15 4 6 6M21 4l-6 6" stroke="#fff" stroke-width="2.4"/>' },
        dul: { n: 'Důl nebo šachta', b: '#111827', p: 0, i: '<path d="m4 20 11-13M20 20 9 7" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/><path d="M12 5c3-2 6-1 8 2M12 5C9 3 6 4 4 7" stroke="#fff" stroke-width="2.8" fill="none" stroke-linecap="round"/>' },
        jeskyne: { n: 'Jeskyně', b: '#4338ca', p: 1, i: '<path d="M2 20c0-9 4-15 10-15s10 6 10 15h-6c0-5-1-8-4-8s-4 3-4 8z" fill="#fff"/>' },
        zavrt: { n: 'Propad nebo závrt', b: '#7e22ce', p: 1, i: '<path d="M2 7h6l2 8h4l2-8h6" stroke="#fff" stroke-width="2.8" fill="none" stroke-linejoin="round"/><path d="M12 3v7m-2.500-2.500 2.500 2.500 2.500-2.500" stroke="#fff" stroke-width="2.200" fill="none"/>' }
    };

    // ---- geometrie --------------------------------------------------------------------------
    var M = 111320;
    function mapa() { try { return (typeof map !== 'undefined' && map && map.getZoom) ? map : null; } catch (e) { return null; } }
    function obal(m) { var b = m.getBounds(); return { s: b.getSouth(), n: b.getNorth(), w: b.getWest(), e: b.getEast() }; }
    // strana čtverce v metrech pro dané přiblížení; mocnina dvou, ať se mřížka při zoomu nehýbe plynule
    function krok(zoom, lat) {
        var mpx = 156543.034 * Math.cos(lat * Math.PI / 180) / Math.pow(2, zoom);
        return Math.max(60, 60 * Math.pow(2, Math.ceil(Math.log(95 * mpx / 60) / Math.LN2)));
    }
    function bunka(lat, lng, k) {
        var i = Math.floor(lat * M / k), c = Math.max(0.05, Math.cos((i + 0.5) * k / M * Math.PI / 180));
        return i + '_' + Math.floor(lng * M * c / k);
    }

    // ---- prudké svahy z výškových dlaždic -----------------------------------------------------
    var TEREN = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', TZ = 14, _vysky = {}, _poradi = [];
    function pixely(z, x, y) {
        return new Promise(function (res, rej) {
            var img = new Image(); img.crossOrigin = 'anonymous';
            img.onload = function () {
                try {
                    var cv = document.createElement('canvas'); cv.width = cv.height = 256; var c = cv.getContext('2d', { willReadFrequently: true });
                    c.drawImage(img, 0, 0); var d = c.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536);
                    for (var i = 0; i < 65536; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
                    res(h);
                } catch (e) { rej(e); }
            };
            img.onerror = function () { rej(new Error('NetworkError: výšky ' + z + '/' + x + '/' + y)); };
            img.src = TEREN.replace('{z}', z).replace('{x}', x).replace('{y}', y);
        });
    }
    // Místa se svahem ≥ PRUDKY v dlaždici: [{lat, lng, sk (%), az (kam stoupá)}], v mřížce po ~20 m.
    function svahy(h, x, y) {
        var n = Math.pow(2, TZ), latS = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / n))), mpx = 40075016.686 * Math.cos(latS) / n / 256;
        var r = Math.max(1, Math.round(20 / mpx)), R = Math.max(r + 1, Math.round(48 / mpx)), out = [];
        for (var py = R; py < 256 - R; py += r) for (var px = R; px < 256 - R; px += r) {
            var i = py * 256 + px, dx = (h[i + r] - h[i - r]) / (2 * r * mpx), dy = (h[i - r * 256] - h[i + r * 256]) / (2 * r * mpx);
            var sk = Math.sqrt(dx * dx + dy * dy) * 100;
            if (!(sk >= PRUDKY) || sk > 400 || h[i] < -500) continue;   // > 400 % = díra v datech, ne stěna
            // Model výšek je z družic a radaru: střechy a koruny stromů v něm zůstávají. Kraj lesa nebo dům udělá
            // schod jen na jednom místě — skutečný svah pokračuje, takže musí být strmý i na ~100 m stejným směrem.
            var Dx = (h[i + R] - h[i - R]) / (2 * R * mpx), Dy = (h[i - R * 256] - h[i + R * 256]) / (2 * R * mpx), S2 = Math.sqrt(Dx * Dx + Dy * Dy) * 100;
            if (S2 < 0.75 * PRUDKY || dx * Dx + dy * Dy < 0.8 * sk * S2 / 10000) continue;
            out.push({ lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + (py + 0.5) / 256) / n))) * 180 / Math.PI,
                lng: (x + (px + 0.5) / 256) / n * 360 - 180, sk: sk, az: (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360 });
        }
        return out;
    }
    function svahyDlazdice(x, y) {
        var k = x + '/' + y; if (_vysky[k]) return _vysky[k];
        var p = _vysky[k] = AGMapaTeren._pixely(TZ, x, y).then(function (h) { return svahy(h, x, y); });
        // nepovedená dlaždice musí pryč i z pořadí: bez signálu by se tam hromadila a úklid by pak smazal i tu právě vracenou
        p.catch(function () { if (_vysky[k] === p) delete _vysky[k]; var i = _poradi.indexOf(k); if (i >= 0) _poradi.splice(i, 1); });
        _poradi.push(k); while (_poradi.length > 60) delete _vysky[_poradi.shift()];
        return p;
    }
    function nactiSvahy(b) {
        var n = Math.pow(2, TZ);
        function tx(lng) { return Math.floor((lng + 180) / 360 * n); }
        function ty(lat) { var r = Math.max(-85, Math.min(85, lat)) * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n); }
        var ps = [], x0 = tx(b.w), x1 = tx(b.e), y0 = ty(b.n), y1 = ty(b.s);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) > 16) return Promise.resolve([]);   // dřív, než se cokoli začne stahovat
        for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) ps.push(svahyDlazdice(((x % n) + n) % n, y).catch(function () { return []; }));
        return Promise.all(ps).then(function (v) { return [].concat.apply([], v); });
    }

    // ---- srázy, skály, lomy z vlastní mapy ----------------------------------------------------
    function stred(cara) {
        var L = 0, d = [], i;
        for (i = 1; i < cara.length; i++) { var c = Math.cos(cara[i].lat * Math.PI / 180), v = Math.hypot((cara[i].lat - cara[i - 1].lat) * M, (cara[i].lng - cara[i - 1].lng) * M * c); d.push(v); L += v; }
        var z = L / 2; for (i = 0; i < d.length; i++) { if (z <= d[i] || i === d.length - 1) { var t = d[i] ? Math.min(1, z / d[i]) : 0; return { lat: cara[i].lat + (cara[i + 1].lat - cara[i].lat) * t, lng: cara[i].lng + (cara[i + 1].lng - cara[i].lng) * t, delka: L }; } z -= d[i]; }
        return null;
    }
    function teziste(r) { var a = 0, o = 0; r.forEach(function (q) { a += q.lat; o += q.lng; }); return { lat: a / r.length, lng: o / r.length }; }
    function nactiMapu(b) {
        if (!window.AGMapaData || !AGMapaData.oblast) return Promise.resolve([]);
        // Kvůli značkám se 1 MB knihoven mapy nestahuje: skály přijdou, až si je načte sama mapa (událost ag:mapa-vektor).
        if (!window.pmtiles) return Promise.resolve([]);
        var z = AGMapaData.tilesPro(b, 15).length <= 16 ? 15 : 14;
        return AGMapaData.oblast(b, z).then(function (d) {
            var out = [];
            (d.earth || []).forEach(function (f) {
                if (f.props.kind !== 'cliff') return;
                f.lines.forEach(function (l) { var q = stred(l); if (q && q.delka > 4) out.push({ typ: 'sraz', lat: q.lat, lng: q.lng, nazev: f.props['name:cs'] || f.props.name || '' }); });
            });
            (d.landuse || []).forEach(function (f) {
                var typ = f.props.kind === 'quarry' ? 'lom' : (f.props.kind === 'bare_rock' ? 'skala' : null); if (!typ) return;
                f.polys.forEach(function (p) { var q = teziste(p[0]); q.typ = typ; q.nazev = f.props['name:cs'] || f.props.name || ''; out.push(q); });
            });
            var z60 = {};   // čtverce 60 m s domem (i sousední) — tam svah z modelu výšek neplatí
            (d.buildings || []).forEach(function (f) { f.polys.forEach(function (p) { var q = p[0][0], a = 60 / M, o = a / Math.max(0.05, Math.cos(q.lat * Math.PI / 180)); for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) z60[bunka(q.lat + i * a, q.lng + j * o, 60)] = 1; }); });
            out.domy = z60; return out;
        }).catch(function () { return []; });   // mapa pro místo není / bez signálu — chybu už hlásí mapa sama
    }

    // ---- doly, jeskyně, závrty z OpenStreetMap --------------------------------------------------
    // Čtverec 0,05° (~5 km) v jednom dotazu; v telefonu 60 dní (nejvýš 60 čtverců), po chybě 5 minut ticho.
    var OVERPASS = 'https://overpass-api.de/api/interpreter', OSM_KEY = 'agTerenOsm_v1', D = 0.05, _osm = null, _bezi = {}, _pauza = 0;
    function osm() { if (!_osm) { try { _osm = JSON.parse(localStorage.getItem(OSM_KEY) || '{}') || {}; } catch (e) { _osm = {}; } } return _osm; }
    function osmUloz() {
        try {
            var ks = Object.keys(_osm); if (ks.length > 60) ks.sort(function (a, b) { return _osm[a].t - _osm[b].t; }).slice(0, ks.length - 60).forEach(function (k) { delete _osm[k]; });
            localStorage.setItem(OSM_KEY, JSON.stringify(_osm));
        } catch (e) { swallow(e, 'osmUloz'); }
    }
    function dotaz(s, w) {
        var bb = '(' + [s, w, s + D, w + D].map(function (v) { return v.toFixed(3); }).join(',') + ')';
        return '[out:json][timeout:20];(nwr["natural"~"^(cave_entrance|sinkhole)$"]' + bb + ';nwr["man_made"~"^(mineshaft|adit)$"]' + bb
            + ';nwr["historic"~"^(mine|mine_shaft|mine_adit)$"]' + bb + ';node["natural"~"^(rock|stone|cliff)$"]' + bb + ';);out tags center 300;';
    }
    function typOsm(t) {
        if (t.natural === 'cave_entrance') return 'jeskyne';
        if (t.natural === 'sinkhole') return 'zavrt';
        if (t.natural === 'cliff') return 'sraz';
        if (t.natural === 'rock' || t.natural === 'stone') return 'skala';
        return (t.man_made === 'mineshaft' || t.man_made === 'adit' || /^mine/.test(t.historic || '')) ? 'dul' : null;
    }
    function ctverec(s, w) {
        var k = s.toFixed(2) + '_' + w.toFixed(2), O = osm(), ma = O[k];
        if (ma && Date.now() - ma.t < 60 * 864e5) return Promise.resolve(ma.b);
        if (_bezi[k]) return _bezi[k];
        if (Date.now() < _pauza || navigator.onLine === false) return Promise.resolve(ma ? ma.b : []);
        _bezi[k] = AGMapaTeren._osmFetch(dotaz(s, w)).then(function (j) {
            var b = (j.elements || []).map(function (e) {
                var t = e.tags || {}, c = e.center || e, typ = typOsm(t); if (!typ || c.lat == null) return null;
                return { typ: typ, lat: +c.lat.toFixed(6), lng: +c.lon.toFixed(6), nazev: String(t['name:cs'] || t.name || '').slice(0, 60) };
            }).filter(Boolean);
            O[k] = { t: Date.now(), b: b }; osmUloz(); return b;
        }).catch(function (e) { _pauza = Date.now() + 300000; swallow(new Error('NetworkError: Overpass ' + ((e && e.message) || e)), 'osm'); return ma ? ma.b : []; })
            .then(function (b) { delete _bezi[k]; return b; });
        return _bezi[k];
    }
    function nactiOsm(b) {
        var ps = [], i0 = Math.floor(b.s / D), i1 = Math.floor(b.n / D), j0 = Math.floor(b.w / D), j1 = Math.floor(b.e / D);
        if ((i1 - i0 + 1) * (j1 - j0 + 1) > 6) return Promise.resolve([]);
        for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++) ps.push(ctverec(i * D, j * D));
        return Promise.all(ps).then(function (v) { return [].concat.apply([], v); });
    }

    // ---- výběr: z každého čtverce jen to podstatné --------------------------------------------
    function vyber(vse, b, zoom) {
        var k = krok(zoom, (b.s + b.n) / 2), by = {};
        vse.forEach(function (q) {
            if (q.lat < b.s || q.lat > b.n || q.lng < b.w || q.lng > b.e) return;
            var typ = q.typ || (q.sk >= VELMI ? 'svah2' : 'svah'), d = DRUHY[typ];
            // svahy, srázy a skály se o čtverec dělí (vyhraje nebezpečnější); důl, jeskyně, závrt a lom zůstanou vždy
            var kl = bunka(q.lat, q.lng, k) + (/^(dul|jeskyne|zavrt|lom)$/.test(typ) ? typ : '');
            var ma = by[kl]; if (ma && (DRUHY[ma.typ].p < d.p || (ma.typ === typ && (ma.sk || 0) >= (q.sk || 0)))) return;
            by[kl] = { typ: typ, lat: q.lat, lng: q.lng, nazev: q.nazev || '', sk: q.sk, az: q.az };
        });
        return Object.keys(by).map(function (x) { return by[x]; }).sort(function (a, c) { return DRUHY[a.typ].p - DRUHY[c.typ].p || (c.sk || 0) - (a.sk || 0); })
            // dva sousední čtverce můžou mít místo těsně u společné hrany → slabší z dvojice pryč, ať se štítky nekryjí
            .filter(function (q, i, vs) {
                if (/^(dul|jeskyne|zavrt|lom)$/.test(q.typ)) return true;
                var c = Math.cos(q.lat * Math.PI / 180);
                q.pryc = vs.slice(0, i).some(function (o) { return !o.pryc && Math.hypot((o.lat - q.lat) * M, (o.lng - q.lng) * M * c) < 0.5 * k; });
                return !q.pryc;
            }).slice(0, STROP);
    }

    // ---- kreslení -------------------------------------------------------------------------------
    var _vrstva = null, _znacky = [], _tik = null, _beh = 0;
    function styl() {
        if (document.getElementById('ag-teren-css')) return;
        var el = document.createElement('style'); el.id = 'ag-teren-css';
        el.textContent = '.ag-teren{position:absolute;left:0;top:0;transform:rotate(var(--ag-teren-rot,0deg))}'
            + '.ag-teren i{position:absolute;left:-15px;top:-15px;width:30px;height:30px;border-radius:9px;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center}'
            + '.ag-teren svg{width:20px;height:20px;display:block}'
            + '.ag-teren b{position:absolute;top:16px;left:0;transform:translateX(-50%);font:700 11px/14px system-ui,sans-serif;color:#111;background:#fff;border-radius:4px;padding:0 4px;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,.4)}';
        document.head.appendChild(el);
    }
    function svet(az) { return ['sever', 'severovýchod', 'východ', 'jihovýchod', 'jih', 'jihozápad', 'západ', 'severozápad'][Math.round(az / 45) % 8]; }
    function karta(q) {
        var d = DRUHY[q.typ], h = '<b>' + esc(T(d.n)) + (q.nazev ? ' — ' + esc(q.nazev) : '') + '</b><br>';
        if (q.sk) h += esc(T('sklon asi {p} % ({s}°), stoupá na {k}', { p: q.sk > 100 ? '> 100' : Math.round(q.sk), s: Math.round(Math.atan(q.sk / 100) * 180 / Math.PI), k: T(svet(q.az)) })) + '<br><small>' + esc(T('Odhad ze světového modelu výšek (podrobnost asi 30 m). Zídku ani zářez cesty neukáže.')) + '</small>';
        else h += '<small>' + esc(T('Údaj z OpenStreetMap. Že tu značka není, neznamená, že je místo bezpečné.')) + '</small>';
        return h;
    }
    function kresli(sez) {
        var m = mapa(); if (!m) return; styl();
        if (!m.getPane('agTeren')) { var p = m.createPane('agTeren'); p.style.zIndex = 590; }   // pod body (markerPane 600)
        if (!_vrstva) _vrstva = L.layerGroup();
        if (!m.hasLayer(_vrstva)) _vrstva.addTo(m);
        _vrstva.clearLayers(); _znacky = sez;
        sez.forEach(function (q) {
            var d = DRUHY[q.typ];
            L.marker([q.lat, q.lng], { pane: 'agTeren', keyboard: false, title: T(d.n), icon: L.divIcon({ className: '', iconSize: [0, 0],
                html: '<div class="ag-teren"><i style="background:' + d.b + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + d.i + '</svg></i>' + (q.sk ? '<b>' + (q.sk > 100 ? '&gt; 100' : Math.round(q.sk / 5) * 5) + ' %</b>' : '') + '</div>' }) })
                .bindPopup(function () { return karta(q); }).addTo(_vrstva);
        });
        otoc();
    }
    function schovej() { _znacky = []; if (_vrstva) { _vrstva.clearLayers(); _vrstva.remove(); } }
    function otoc() { try { var m = mapa(), r = (typeof mapRotation === 'number') ? mapRotation : 0; if (m) m.getContainer().style.setProperty('--ag-teren-rot', r + 'deg'); } catch (e) { swallow(e, 'otoc'); } }
    function vidno() { var m = mapa(); if (!m) return false; var s = m.getSize(); return s.x > 0 && s.y > 0; }

    function obnov() {
        var m = mapa(), ja = ++_beh; if (!m) return Promise.resolve(0);
        if (!st.zap || m.getZoom() < MIN_ZOOM) { schovej(); return Promise.resolve(0); }
        if (!vidno()) return Promise.resolve(0);
        var b = obal(m), z = m.getZoom(), casti = [[], [], []];
        // každý zdroj kreslí, jakmile dorazí — pomalý Overpass nesmí zdržet svahy
        return Promise.all([nactiMapu(b), nactiSvahy(b), nactiOsm(b)].map(function (p, i) {
            return p.then(function (v) { casti[i] = v; if (ja !== _beh || !st.zap) return; var dm = casti[0].domy || {};
                kresli(vyber(casti[0].concat(casti[1].filter(function (q) { return !dm[bunka(q.lat, q.lng, 60)]; }), casti[2]), b, z)); }, function (e) { swallow(e, 'cast' + i); });
        })).then(function () { return _znacky.length; });
    }
    function naplanuj() { clearTimeout(_tik); _tik = setTimeout(function () { obnov().catch(function (e) { swallow(e, 'obnov'); }); }, 500); }

    function nastav(o) { if (o && o.zap != null) st.zap = !!o.zap; uloz(); if (st.zap) naplanuj(); else { _beh++; schovej(); } ui(); }
    function ui() {
        var r = document.getElementById('ms-teren'); if (!r) return;
        r.hidden = false; r.classList.toggle('ctrl-active', st.zap); r.setAttribute('aria-pressed', st.zap ? 'true' : 'false');
        if (!r.__w) { r.__w = true; r.addEventListener('click', function () { nastav({ zap: !st.zap }); }); }
    }
    function start() {
        ui(); var n = 0;
        (function cekej() {
            var m = mapa(); if (!m || typeof L === 'undefined') { if (n++ < 200) setTimeout(cekej, 300); return; }
            m.on('moveend zoomend resize', naplanuj); setInterval(otoc, 400); naplanuj();
        })();
        document.addEventListener('ag:mapa-vektor', naplanuj); window.addEventListener('online', naplanuj);
    }

    window.AGMapaTeren = { nastav: nastav, zapnuto: function () { return st.zap; }, obnov: obnov, znacky: function () { return _znacky.slice(); }, DRUHY: DRUHY,
        _pixely: pixely, _osmFetch: function (q) { return fetch(OVERPASS, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); },
        _test: { svahy: svahy, vyber: vyber, krok: krok, dotaz: dotaz, typOsm: typOsm, vymaz: function () { _osm = {}; _pauza = 0; _vysky = {}; _poradi = []; try { localStorage.removeItem(OSM_KEY); } catch (e) { swallow(e, 'vymaz'); } } } };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
