// ===== QTRIG — MEZNÍKY Z KATASTRU, HLEDÁNÍ PÁSMEM, PŘESNOST HRANICE SLOVY (ODPOJITELNÁ, v462) =====
// PROČ: GPS v telefonu dovede člověka na pár metrů, mezník má ale deset centimetrů. Katastr přitom
// u každého lomu hranice ví, jestli tam je označený (mezník, trubka, kříž), a jak přesně je zaměřený.
//   • MEZNÍKY V MAPĚ: se zapnutým Katastrem, od přiblížení 18. Vypne se s Katastrem, vlastní vypínač nemá.
//   • KARTA ROHU: je tu mezník? jak přesné je místo? → doveď mě sem / najdi ho pásmem.
//   • PÁSMO: dva rohy domů v dohledu a dvě délky. Kde se potkají, tam je roh. Délka mezi oběma rohy
//     domu je kontrola, že člověk stojí u těch správných.
//   • BŘEMENA zakreslená v katastru (cesta, vedení…) — jen druh; co přesně platí, je v Nahlížení do KN.
//
// DATA (bezplatná, © ČÚZK): WFS „INSPIRE CPX" — PlanimetrySupplement/BorderMark (znaky),
//   CadastralBoundary/estimatedAccuracy (m), Easement (druh + čísla parcel). Ověřeno 2. 1. 2027 na 10 místech:
//   97 z 97 znaků leží na lomu parcely na centimetr; přesnost čáry = HORŠÍ z obou konců (1 741 čar bez
//   výjimky) → přesnost rohu = NEJLEPŠÍ z čar, které v něm končí. Budovy: RÚIAN vrstva 3.
// Jen Česko. Data k Mému pozemku se ukládají do zakázky, okolí posledních cílů do telefonu (bez signálu).
// Odstranění: smaž js/mezniky.js + řádek v index.html, položku v js/zaklad.js, přegeneruj sw.js.
// ================================================================================================
(function () {
    'use strict';
    if (window.AGMezniky) return;
    var WFS = 'https://services.cuzk.gov.cz/wfs/inspire-CPX-wfs.asp?service=WFS&version=2.0.0&request=GetFeature&srsName=urn:ogc:def:crs:EPSG::5514&typeNames=CP-EXT:';
    var RUIAN = 'https://ags.cuzk.gov.cz/arcgis/rest/services/RUIAN/Prohlizeci_sluzba_nad_daty_RUIAN/MapServer/3/query?where=1%3D1&outFields=kod&returnGeometry=true&outSR=5514&inSR=4326&geometryType=esriGeometryEnvelope&spatialRel=esriSpatialRelIntersects&resultRecordCount=1000&f=json&geometry=';
    var KLIC = 'agMujPozemekMeze_v1', LS_OKOLI = 'agMeznikOkoli_v1', BARVA = '#f59e0b';
    var MIN_Z = 18, BX = 0.004, BY = 0.0025, PASMO = 30, PASMO_MAX = 50;
    var _ov = null, _cil = null, _d = null, _par = [], _i = 0, _stav = '', _kresba = null, _seq = 0;
    var _zn = {}, _bunky = {}, _vrstva = null, _nacitam = false, _pauza = 0, _cip = null, _cipNe = {};
    var _meze = null, _mezeKlic = '', _mezeBezi = '', _mezeKdy = 0;

    function swallow(e, k) { try { window.AG && AG.swallow && AG.swallow(e, 'mezniky:' + k); } catch (x) { /* nic */ } }
    function T(s, o) { var v = s; try { v = window.AGJazyk ? AGJazyk.t(s) : s; } catch (e) { v = s; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
    function toast(m) { try { quickToast(m); } catch (e) { swallow(e, 'toast'); } }
    function mapa() { try { return map && map.getBounds ? map : null; } catch (e) { return null; } }
    function ja() { try { return userLat != null ? { lat: userLat, lng: userLng } : null; } catch (e) { return null; } }
    function cesko() { try { var k = window.AGSour && AGSour.kod ? AGSour.kod() : 'CZ'; return !k || k === 'CZ'; } catch (e) { return true; } }
    function pocitej(k) { try { if (window.AGHlaseni) AGHlaseni.nastroj(k); } catch (e) { swallow(e, 'pocitej'); } }
    function cislo(x, des) { try { return x.toLocaleString(document.documentElement.lang || 'cs', { minimumFractionDigits: des, maximumFractionDigits: des }); } catch (e) { return x.toFixed(des); } }
    function delka(d) { return cislo(d, 2) + '\u00a0m'; }
    function dalka(d) { return d < 1000 ? Math.round(d) + ' m' : cislo(d / 1000, 1) + ' km'; }
    function kolik(a) { return a < 0.95 ? Math.max(10, Math.round(a * 10) * 10) + ' cm' : cislo(a, 1) + ' m'; }

    // ---- místní metry kolem bodu (elipsoid, na 100 m pod milimetr; kulová vzdálenost by ujela o centimetry) ----
    function metry(lat) {
        var f = lat * Math.PI / 180, s = Math.sin(f), w = Math.sqrt(1 - 0.00669438 * s * s), a = 6378137 * Math.PI / 180;
        return { x: a / w * Math.cos(f), y: a * (1 - 0.00669438) / (w * w * w) };
    }
    function vuci(c) { var k = metry(c.lat); return function (la, lo) { return { x: (lo - c.lng) * k.x, y: (la - c.lat) * k.y, lat: la, lng: lo }; }; }
    function vzd(a, b) { var q = vuci(a)(b.lat, b.lng); return Math.hypot(q.x, q.y); }
    function ramec(c, m) { var k = metry(c.lat); return [c.lng - m / k.x, c.lat - m / k.y, c.lng + m / k.x, c.lat + m / k.y]; }

    // ---- stažení ------------------------------------------------------------------------------------
    function stahni(u, text) {
        var c = typeof AbortController === 'function' ? new AbortController() : null, t = setTimeout(function () { if (c) c.abort(); }, 15000);
        return fetch(u, c ? { signal: c.signal } : undefined).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return text ? r.text() : r.json(); })
            .then(function (d) { clearTimeout(t); return d; }, function (e) { clearTimeout(t); throw e; });
    }
    // dvojice čísel v S-JTSK → [lat, lng] stejnou cestou jako parcely (js/souradnice-cz.js)
    function naLL(text) {
        var v = text.trim().split(/\s+/).map(Number), r = [], i;
        for (i = 0; i + 1 < v.length; i += 2) r.push([v[i], v[i + 1]]);
        return AGMrizka.esri({ features: [{ geometry: { rings: [r] } }] }).features[0].geometry.rings[0].map(function (c) { return [c[1], c[0]]; });
    }
    function wfs(typ, b) {
        return stahni(WFS + typ + '&count=3000&bbox=' + [b[1], b[0], b[3], b[2]].map(function (x) { return x.toFixed(7); }).join(',') + ',urn:ogc:def:crs:EPSG::4258', true).then(function (t) {
            if (t.indexOf('FeatureCollection') < 0) throw new Error('WFS ' + typ);
            return t.match(/<(?:\w+:)?member>[\s\S]*?<\/(?:\w+:)?member>/g) || [];
        });
    }
    function znaky(b) {
        return wfs('PlanimetrySupplement', b).then(function (m) {
            return m.filter(function (x) { return x.indexOf('/BorderMark') > 0; }).map(function (x) {
                var p = /<gml:pos>([^<]+)/.exec(x), id = /gml:id="([^"]+)"/.exec(x), l = p && naLL(p[1])[0];
                return l ? [l[0], l[1], id ? id[1] : p[1]] : null;
            }).filter(Boolean);
        });
    }
    // přesnost v lomech `body`: nejlepší z čar, které v lomu končí
    function presnosti(b, body) {
        return wfs('CadastralBoundary', b).then(function (m) {
            var out = body.map(function (p) { return [p.lat, p.lng, null]; }), h = {};
            out.forEach(function (o, i) { var k = o[0].toFixed(5); (h[k] = h[k] || []).push(i); });
            m.forEach(function (x) {
                var a = /estimatedAccuracy uom="m">([\d.]+)/.exec(x), g = /<gml:posList[^>]*>([^<]+)/.exec(x); if (!a || !g) return;
                naLL(g[1]).forEach(function (v) {
                    [-1e-5, 0, 1e-5].forEach(function (d) { (h[(v[0] + d).toFixed(5)] || []).forEach(function (i) {
                        var o = out[i]; if (Math.abs(o[0] - v[0]) < 1.5e-6 && Math.abs(o[1] - v[1]) < 2.2e-6 && (o[2] == null || +a[1] < o[2])) o[2] = +a[1];
                    }); });
                });
            });
            return out.filter(function (o) { return o[2] != null; });
        });
    }
    function budovy(b) {
        return stahni(RUIAN + b.map(function (x) { return x.toFixed(7); }).join(',')).then(function (j) {
            if (!j || j.error) throw new Error('RÚIAN');
            return (AGMrizka.esri(j).features || []).filter(function (f) { return f.geometry && f.geometry.rings && f.geometry.rings[0]; })
                .map(function (f) { return f.geometry.rings[0].map(function (c) { return [+c[1].toFixed(8), +c[0].toFixed(8)]; }); });
        });
    }
    function bremena(b, ids) {
        return wfs('Easement', b).then(function (m) {
            var out = [];
            m.forEach(function (x) {
                var p = (x.match(/Id=CPX\.(\d+)/g) || []).map(function (s) { return s.slice(7); }), t = /EasementTypeValue\/(\w+)/.exec(x);
                if (!t || !p.some(function (i) { return ids.indexOf(i) >= 0; })) return;
                out.push({ t: t[1], r: (x.match(/<gml:posList[^>]*>[^<]+/g) || []).map(function (s) { return naLL(s.replace(/^[^>]*>/, '')); }) });
            });
            return out;
        });
    }
    function bezChyby(p, k) { return p.catch(function (e) { swallow(e, k); return null; }); }   // null = nevím (≠ prázdno)

    // ---- okolí jednoho cíle: znaky a budovy do 45 m, přesnost lomu ------------------------------------
    function zasoba() { try { return JSON.parse(localStorage.getItem(LS_OKOLI) || '[]') || []; } catch (e) { return []; } }
    function zTelefonu(c) {
        if (_meze && _meze.b && c.lng > _meze.b[0] && c.lng < _meze.b[2] && c.lat > _meze.b[1] && c.lat < _meze.b[3] && _meze.zn && _meze.bud && (presnost(_meze, c) != null || navigator.onLine === false)) return _meze;
        return zasoba().filter(function (o) { return o && o.c && vzd(o.c, c) < 0.3; })[0] || null;
    }
    function okoli(c) {
        var z = zTelefonu(c); if (z && z.zn && z.bud) return Promise.resolve(z);
        if (navigator.onLine === false) return Promise.resolve(z);
        var b = ramec(c, 45), s = AGMrizka.hotovo || Promise.resolve();
        return s.then(function () {
            return Promise.all([bezChyby(znaky(b), 'znaky'), bezChyby(budovy(b), 'budovy'), bezChyby(presnosti(ramec(c, 1.5), [c]), 'presnost')]);
        }).then(function (r) {
            var d = { c: { lat: c.lat, lng: c.lng }, zn: r[0], bud: r[1], lo: r[2], t: Date.now() };
            if (d.zn || d.bud) try { localStorage.setItem(LS_OKOLI, JSON.stringify([d].concat(zasoba().filter(function (o) { return o && o.c && vzd(o.c, c) >= 0.3; })).slice(0, 6))); } catch (e) { swallow(e, 'zasoba'); }
            return d;
        });
    }
    function jeZnak(d, c) { return d && d.zn ? d.zn.some(function (z) { return vzd(c, { lat: z[0], lng: z[1] }) < 0.15; }) : null; }
    function presnost(d, c) { var v = d && d.lo ? d.lo.filter(function (o) { return vzd(c, { lat: o[0], lng: o[1] }) < 0.15; })[0] : null; return v ? v[2] : null; }

    // ---- data k Mému pozemku (js/muj-pozemek.js) ------------------------------------------------------
    function klicParcel(p) { return p.map(function (x) { return x.id; }).sort().join(','); }
    // vrátí, co je hned po ruce; když něco chybí, dotáhne to a pak zavolá hotovo()
    function proPozemek(parcely, hotovo) {
        if (!cesko() || !parcely.length || !window.AGMrizka) return null;
        var k = klicParcel(parcely);
        if (_mezeKlic !== k || !_meze) {
            var u = null; try { u = JSON.parse(getStoredData(KLIC) || 'null'); } catch (e) { u = null; }
            _meze = u && u.k === k ? u : null; _mezeKlic = k;
        }
        var m = _meze, cele = m && m.zn && m.bud && m.lo && m.bre;
        if (cele || navigator.onLine === false || _mezeBezi === k || (m && Date.now() - _mezeKdy < 20000)) return m;
        _mezeBezi = k; _mezeKdy = Date.now();
        var b = [Infinity, Infinity, -Infinity, -Infinity], body = [], ids = parcely.map(function (p) { return String(p.id); });
        parcely.forEach(function (p) { p.rings.forEach(function (r) { r.forEach(function (v) { body.push(v); b[0] = Math.min(b[0], v.lng); b[1] = Math.min(b[1], v.lat); b[2] = Math.max(b[2], v.lng); b[3] = Math.max(b[3], v.lat); }); }); });
        var s = { lat: (b[1] + b[3]) / 2, lng: (b[0] + b[2]) / 2 }, me = metry(s.lat), o = 40, velka = (b[2] - b[0]) * me.x > 600 || (b[3] - b[1]) * me.y > 600;
        var sir = [b[0] - o / me.x, b[1] - o / me.y, b[2] + o / me.x, b[3] + o / me.y];
        (AGMrizka.hotovo || Promise.resolve()).then(function () {
            return Promise.all([m && m.zn || bezChyby(znaky(sir), 'znaky'), velka ? null : m && m.bud || bezChyby(budovy(sir), 'budovy'),
                velka ? [] : m && m.lo || bezChyby(presnosti(b, body), 'presnost'), m && m.bre || bezChyby(bremena(b, ids), 'bremena')]);
        }).then(function (r) {
            var n = { k: k, b: [sir[0] + 5 / me.x, sir[1] + 5 / me.y, sir[2] - 5 / me.x, sir[3] - 5 / me.y], zn: r[0], bud: r[1], lo: r[2], bre: r[3] };
            _mezeBezi = '';
            if (_mezeKlic !== k) return;
            _meze = n; try { setStoredData(KLIC, JSON.stringify(n)); } catch (e) { swallow(e, 'uloz'); }
            hotovo(n);
        }).catch(function (e) { _mezeBezi = ''; swallow(e, 'proPozemek'); });
        return m;
    }

    // ---- slova --------------------------------------------------------------------------------------
    function slovaRoh(a) {
        if (a == null) return '';
        return a <= 0.3 ? T('Místo je v katastru zaměřené, sedí asi na {m}.', { m: kolik(a) }) : T('Místo je převzaté ze starší mapy. Ve skutečnosti může být asi o {m} jinde.', { m: kolik(a) });
    }
    function slovaHranice(a) {   // a = přesnosti rohů parcely
        var v = (a || []).filter(function (x) { return x != null; }); if (!v.length) return '';
        var dobre = v.filter(function (x) { return x <= 0.3; }), hor = Math.max.apply(null, v), lep = dobre.length ? Math.max.apply(null, dobre) : 0;
        if (dobre.length === v.length) return T('Hranice je v katastru zaměřená, sedí asi na {m}.', { m: kolik(lep) });
        if (!dobre.length) return T('Hranice je převzatá ze starší mapy. Ve skutečnosti může být asi o {m} jinde.', { m: kolik(hor) });
        return T('Zaměřené rohy: {n} z {c}, sedí asi na {a}. Ostatní jsou ze starší mapy a můžou být asi o {b} jinde.', { n: dobre.length, c: v.length, a: kolik(lep), b: kolik(hor) });
    }
    var DRUHY = [[/^(Pathway|Walk|Ride)/, 'cesta nebo průchod'], [/^(powerLine|ElectricitySupply)/, 'elektřina'], [/^Utility/, 'vedení'], [/^Water/, 'voda'],
        [/^(Fence|Wall|Gablewall)/, 'plot nebo zeď'], [/^Maintenance/, 'opravy a údržba'], [/^(Use|Flat|CoUse|Consumption|Accommodation)/, 'užívání'], [/^Mining/, 'dolování']];
    function slovaBremena(bre) {
        if (!bre || !bre.length) return '';
        var d = [];
        bre.forEach(function (x) { DRUHY.forEach(function (r) { if (r[0].test(x.t) && d.indexOf(r[1]) < 0) d.push(r[1]); }); });
        return (d.length ? T('V katastru je tu zakreslené věcné břemeno: {d}.', { d: d.map(function (x) { return T(x); }).join(', ') }) : T('V katastru je tu zakreslené věcné břemeno.')) + ' ' + T('Co přesně platí, je v Nahlížení do KN.');
    }
    // karta klepnutí do parcely (js/parcela-klik.js): rings = [[lat, lng], …]
    function oParcele(id, rings) {
        var body = [], b = [Infinity, Infinity, -Infinity, -Infinity];
        rings.forEach(function (r) { r.slice(1).forEach(function (c) { body.push({ lat: c[0], lng: c[1] }); b = [Math.min(b[0], c[1]), Math.min(b[1], c[0]), Math.max(b[2], c[1]), Math.max(b[3], c[0])]; }); });
        if (!body.length || (b[2] - b[0]) > 0.009 || (b[3] - b[1]) > 0.006) return Promise.resolve(null);
        return (AGMrizka.hotovo || Promise.resolve()).then(function () { return Promise.all([bezChyby(presnosti(b, body), 'presnost'), bezChyby(bremena(b, [String(id)]), 'bremena'), bezChyby(znaky(b), 'znaky')]); })
            .then(function (r) {
                return { hranice: slovaHranice((r[0] || []).map(function (o) { return o[2]; })), bremena: slovaBremena(r[1]),
                    mezniky: r[2] ? body.filter(function (c) { return jeZnak({ zn: r[2] }, c); }).length : null, rohu: body.length };
            });
    }

    // ---- PÁSMO: dva pevné body v dohledu ---------------------------------------------------------------
    function protne(a, b, c, d) {   // úsečky se opravdu kříží (dotyk a společná přímka se nepočítá)
        function s(p, q, r) { return (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); }
        var e = 1e-4, k = s(a, b, c), l = s(a, b, d), m = s(c, d, a), n = s(c, d, b);
        return ((k > e && l < -e) || (k < -e && l > e)) && ((m > e && n < -e) || (m < -e && n > e));
    }
    function uvnitr(p, r) { var c = false; for (var i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i].y > p.y) !== (r[j].y > p.y) && p.x < (r[j].x - r[i].x) * (p.y - r[i].y) / (r[j].y - r[i].y) + r[i].x) c = !c; return c; }
    function volno(a, b, dom) {   // mezi body nestojí dům; konce o 5 cm kratší, ať nevadí vlastní roh
        var d = Math.hypot(b.x - a.x, b.y - a.y); if (d < 0.2) return true;
        var k = 0.05 / d, p = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, q = { x: b.x - (b.x - a.x) * k, y: b.y - (b.y - a.y) * k }, s = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        return !dom.some(function (r) {
            for (var i = 0; i + 1 < r.length; i++) if (protne(p, q, r[i], r[i + 1])) return true;
            return uvnitr(s, r) && !r.some(function (v, i) { return i && naCare(s, r[i - 1], v); });
        });
    }
    function naCare(p, a, b) { var d = Math.hypot(b.x - a.x, b.y - a.y); return d > 0 && Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / d < 0.03; }
    function dvojice(cil, bud, zn) {
        var f = vuci(cil), X = { x: 0, y: 0 }, K = [], vsechny = {};
        var dom = (bud || []).map(function (r) { return r.map(function (v) { return f(v[0], v[1]); }); }).filter(function (r) { return r.length > 3 && r.some(function (p) { return Math.hypot(p.x, p.y) < 70; }); });
        dom.forEach(function (r) { r.slice(1).forEach(function (p) { var k = p.x.toFixed(1) + ',' + p.y.toFixed(1); vsechny[k] = (vsechny[k] || 0) + 1; }); });
        dom.forEach(function (r) {
            var n = r.length - 1, pl = 0, i; for (i = 0; i < n; i++) pl += r[i].x * r[i + 1].y - r[i + 1].x * r[i].y;
            for (i = 0; i < n; i++) {
                var p = r[i], a = r[(i + n - 1) % n], b = r[i + 1], u = { x: p.x - a.x, y: p.y - a.y }, v = { x: b.x - p.x, y: b.y - p.y }, lu = Math.hypot(u.x, u.y), lv = Math.hypot(v.x, v.y);
                var zlom = Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y) * 180 / Math.PI * (pl > 0 ? 1 : -1), d = Math.hypot(p.x, p.y);
                // jen pořádný vystouplý roh, který člověk na domě pozná; roh společný dvěma domům v řadě vidět není
                if (d > PASMO_MAX || d < 0.3 || zlom < 30 || zlom > 150 || lu < 1 || lv < 1 || vsechny[p.x.toFixed(1) + ',' + p.y.toFixed(1)] > 1) continue;
                K.push({ x: p.x, y: p.y, lat: p.lat, lng: p.lng, d: d, pen: 0, dum: true });
            }
        });
        (zn || []).forEach(function (z) { var p = f(z[0], z[1]), d = Math.hypot(p.x, p.y); if (d >= 0.3 && d <= PASMO_MAX) K.push({ x: p.x, y: p.y, lat: z[0], lng: z[1], d: d, pen: 8, dum: false }); });
        K = K.filter(function (k) { return volno(X, k, dom); }).sort(function (a, b) { return a.d + a.pen - b.d - b.pen; }).slice(0, 26);
        var P = [];
        K.forEach(function (a, i) { K.slice(i + 1).forEach(function (b) {
            var s = Math.abs(a.x * b.y - a.y * b.x) / (a.d * b.d), ab = Math.hypot(a.x - b.x, a.y - b.y); if (s < 0.45 || ab < 1) return;
            var k = volno(a, b, dom);   // bez kontrolní délky jen když není nic lepšího
            P.push({ a: a, b: b, ab: k ? ab : null, s: (a.d + b.d) / 2 / s + a.pen + b.pen + (k ? 0 : 8) + (Math.max(a.d, b.d) > PASMO ? 25 : 0) });
        }); });
        P.sort(function (p, q) { return p.s - q.s; });
        // další nabídka má mít aspoň jeden roh, který ještě nebyl (jinak by „Jiné dva rohy" nabízely skoro totéž)
        var out = [], bylo = [];
        P.forEach(function (p) { if (out.length < 6 && (!out.length || bylo.indexOf(p.a) < 0 || bylo.indexOf(p.b) < 0)) { out.push(p); bylo.push(p.a, p.b); } });
        return out;
    }
    function naRohuDomu(cil, bud) { return (bud || []).some(function (r) { return r.some(function (v) { return vzd(cil, { lat: v[0], lng: v[1] }) < 0.3; }); }); }

    // ---- kreslení k otevřené kartě ----------------------------------------------------------------------
    function smazKresbu() { var m = mapa(); if (_kresba && m) m.removeLayer(_kresba); _kresba = null; }
    function znacka(la, lo, html, z) { return L.marker([la, lo], { icon: L.divIcon({ className: 'ag-mz-zn', html: html, iconSize: [44, 44], iconAnchor: [22, 22] }), interactive: false, zIndexOffset: z || 1300 }); }
    function kresli() {
        smazKresbu(); var m = mapa(); if (!m || !_cil || typeof L === 'undefined') return;
        _kresba = L.layerGroup().addTo(m);
        var b = [[_cil.lat, _cil.lng]], p = _stav === 'pasmo' && _par[_i];
        if (p) b.push([p.a.lat, p.a.lng], [p.b.lat, p.b.lng]);
        try { window._mapHold = true; } catch (e) { swallow(e, 'hold'); }
        agDoObrazu(b, { t: 70, r: 40, b: _ov && _ov.offsetHeight ? _ov.offsetHeight + 40 : 300, l: 40 }, p ? 22 : 20);
        if (p) {
            (_d.bud || []).forEach(function (r) { if (r.some(function (v) { return vzd(_cil, { lat: v[0], lng: v[1] }) < 60; })) L.polygon(r, { color: '#94a3b8', weight: 2, fillColor: '#94a3b8', fillOpacity: 0.28, interactive: false }).addTo(_kresba); });
            [['A', p.a], ['B', p.b]].forEach(function (x) {
                var k = x[1], px = m.latLngToContainerPoint([k.lat, k.lng]).distanceTo(m.latLngToContainerPoint([_cil.lat, _cil.lng]));
                L.polyline([[k.lat, k.lng], [_cil.lat, _cil.lng]], { color: '#111', weight: 6, opacity: 0.55, interactive: false }).addTo(_kresba);
                L.polyline([[k.lat, k.lng], [_cil.lat, _cil.lng]], { color: '#fff', weight: 3, dashArray: '8 6', interactive: false }).addTo(_kresba);
                if (px > 110) znacka((k.lat + _cil.lat) / 2, (k.lng + _cil.lng) / 2, '<b>' + delka(k.d) + '</b>', 1350).addTo(_kresba);   // krátká délka je jen v kartě
                znacka(k.lat, k.lng, '<i>' + x[0] + '</i>').addTo(_kresba);
            });
        }
        znacka(_cil.lat, _cil.lng, '<u></u>', 1400).addTo(_kresba);
    }

    // ---- karta dole -------------------------------------------------------------------------------------
    function styl() {
        if (document.getElementById('ag-mz-css')) return;
        AGPozemek.styl();   // stejný list jako Můj pozemek
        var s = document.createElement('style'), f = function (n) { return 'calc(' + n + 'px * var(--ag-font-scale,1))'; }; s.id = 'ag-mz-css';
        s.textContent = document.getElementById('ag-mp-css').textContent.replace(/#ag-mp/g, '#ag-mz')
            + '#ag-mz .mira{display:flex;gap:10px;margin:10px 0;}#ag-mz .mira div{flex:1;padding:10px 12px;border-radius:12px;background:var(--surface-2,rgba(127,127,127,.12));font-size:' + f(14) + ';}#ag-mz .mira b{display:block;font:700 ' + f(22) + '/1.25 var(--font-display,system-ui);font-variant-numeric:tabular-nums;}'
            + 'body:has(#ag-mz) #ag-mp-cip,body:has(#ag-mz-cip) #ag-mp-cip,body:has(#ag-mp) #ag-mz-cip{display:none;}'
            + '.ag-mz-zn{display:flex!important;align-items:center;justify-content:center;pointer-events:none;}'
            + '.ag-mz-zn i{display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;background:#fff;border:2px solid #111;color:#111;font:700 15px/1 var(--font-ui,system-ui);box-shadow:0 1px 4px rgba(0,0,0,.5);}'
            + '.ag-mz-zn b{padding:3px 8px;border-radius:9px;background:#111;color:#fff;font:700 14px/1.2 var(--font-ui,system-ui);white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.5);}'
            + '.ag-mz-zn u{width:20px;height:20px;border-radius:50%;background:' + BARVA + ';border:3px solid #fff;box-shadow:0 0 0 2px #111,0 1px 6px rgba(0,0,0,.6);}'
            + '.ag-mz-bod{display:flex!important;align-items:center;justify-content:center;}.ag-mz-bod i{width:11px;height:11px;border-radius:50%;background:#fff;border:3px solid ' + BARVA + ';box-shadow:0 0 0 1px rgba(0,0,0,.65);}';
        document.head.appendChild(s);
    }
    function otevreno() { return !!(_ov && _ov.parentNode); }
    function btn(a, t, k) { return '<button type="button" class="btn ' + (k || 'btn-secondary') + '" data-a="' + a + '">' + t + '</button>'; }
    // c = { lat, lng, nazev, popis, zpet: fn }
    function karta(c, rovnou) {
        styl();
        if (!_ov) { _ov = document.createElement('div'); _ov.id = 'ag-mz'; _ov.setAttribute('role', 'dialog'); _ov.addEventListener('click', klik); }
        try { document.getElementById('map-controls').classList.remove('expanded'); if (viewMode === 'ar') { viewMode = 'map'; if (window.agRememberViewMode) agRememberViewMode('map'); applyViewMode(); if (window.agSyncViewControls) agSyncViewControls(); } } catch (e) { swallow(e, 'karta'); }
        _cil = c; _d = null; _par = []; _i = 0; _stav = 'nacitam'; var sq = ++_seq;
        _ov.setAttribute('aria-label', c.nazev); document.body.appendChild(_ov); obnov(); cip(); vykresli(); kresli();
        okoli(c).then(function (d) {
            if (sq !== _seq || !otevreno()) return;
            _d = d; _stav = 'roh'; if (rovnou) pasmo(); else { vykresli(); kresli(); }
        }).catch(function (e) { swallow(e, 'okoli'); if (sq === _seq && otevreno()) { _stav = 'roh'; vykresli(); } });
    }
    function zavri() { _seq++; _stav = ''; if (_ov) _ov.remove(); smazKresbu(); _cil = null; obnov(); try { window._mapHold = false; } catch (e) { swallow(e, 'hold'); } }
    function vykresli() {
        var z = jeZnak(_d, _cil), j = ja(), h = '<button type="button" class="x" data-a="zavri" aria-label="' + T('Zavřít') + '">×</button>';
        if (_stav === 'nacitam') h += '<h3>' + esc(_cil.nazev) + '</h3><p class="t" role="status">' + T('Ptám se katastru…') + '</p>';
        else if (_stav === 'roh') {
            h += '<h3>' + esc(_cil.nazev) + '</h3>'
                + '<p>' + (z ? T('Katastr tu vede mezník. Hledej kámen, plastový znak, trubku nebo kříž v betonu. Může být pod drnem, nebo už zničený.')
                    : z === false ? T('Mezník tu katastr nevede. Roh označený být může, ale nespoléhej na to.')
                    : T('Jestli je tu mezník, teď nevím. Katastr neodpovídá nebo není signál.')) + '</p>';
            var s = slovaRoh(presnost(_d, _cil)); if (s) h += '<p class="t">' + s + '</p>';
            h += btn('doved', T('Doveď mě sem') + (j ? ' (' + dalka(vzd(j, _cil)) + ')' : ''), 'btn-primary') + btn('pasmo', T('Najít ho pásmem')) + (_cil.zpet ? btn('zpet', T('Zpět')) : '');
        } else {
            var p = _par[_i], a = presnost(_d, _cil);
            h += '<h3>' + T('Najdi ho pásmem') + '</h3>';
            if (p) {
                h += '<div class="mira"><div>' + (p.a.dum ? T('Od rohu domu A') : T('Od mezníku A')) + '<b>' + delka(p.a.d) + '</b></div><div>' + (p.b.dum ? T('Od rohu domu B') : T('Od mezníku B')) + '<b>' + delka(p.b.d) + '</b></div></div>'
                    + '<p>' + T('Kde se obě délky potkají, tam hledej. Pásmo drž vodorovně.') + '</p>'
                    + (p.ab ? '<p>' + T('Nejdřív kontrola: mezi A a B má být {d}. Když to nesedí, stojíš u jiného rohu.', { d: delka(p.ab) }) + '</p>' : '')
                    + '<p class="t">' + (a != null && a > 0.3 ? slovaRoh(a) : T('Hledej v okruhu asi 30 cm.')) + '</p>'
                    + (_par.length > 1 ? btn('jine', T('Jiné dva rohy')) : '');
            } else h += '<p>' + (naRohuDomu(_cil, _d && _d.bud) ? T('Tenhle roh je přímo na rohu domu, pásmo nepotřebuješ.')
                : _d && _d.bud ? T('V dohledu do 50 m tu nejsou dva rohy domů ani jiné mezníky, od kterých by šlo měřit.')
                : T('Budovy kolem se nepodařilo načíst. Zkus to se signálem.')) + '</p>';
            h += btn('roh', T('Zpět'));
        }
        _ov.innerHTML = h; _ov.scrollTop = 0;
    }
    function pasmo() { _par = _d ? dvojice(_cil, _d.bud, _d.zn) : []; _i = 0; _stav = 'pasmo'; vykresli(); kresli(); pocitej('z:mezniky-pasmo'); }
    function klik(e) {
        var b = e.target.closest('[data-a]'), a = b && b.getAttribute('data-a'), c = _cil; if (!a) return;
        if (a === 'zavri') zavri();
        else if (a === 'zpet') { zavri(); c.zpet(); }
        else if (a === 'roh') { _stav = 'roh'; vykresli(); kresli(); }
        else if (a === 'pasmo') pasmo();
        else if (a === 'jine') { _i = (_i + 1) % _par.length; vykresli(); kresli(); }
        else if (a === 'doved') { zavri(); AGPozemek.cil(c.bod || c.nazev, c.lat, c.lng); }
    }

    // ---- mezníky v mapě (se zapnutým Katastrem) -----------------------------------------------------------
    function chce() { var m = mapa(); try { return !!(appStarted && m && visSettings.showKatastr && cesko() && window.AGMrizka && m.getZoom() >= MIN_Z && !document.getElementById('ag-mp') && !otevreno()); } catch (e) { return false; } }
    function nazevZnaku(z) {
        var p = null; try { p = (window.AGMapaParcely ? AGMapaParcely.parcely() : []).filter(function (q) { return q.rings.some(function (r) { return r.some(function (v) { return Math.abs(v.lat - z[0]) < 1.5e-6 && Math.abs(v.lng - z[1]) < 2.2e-6; }); }); })[0]; } catch (e) { swallow(e, 'nazev'); }
        return p && p.cislo ? T('Mezník u parcely {c}', { c: p.cislo }) : T('Mezník z katastru');
    }
    function obnov() {
        var m = mapa(); if (_vrstva && m) { m.removeLayer(_vrstva); _vrstva = null; }
        if (!chce()) return;
        styl(); _vrstva = L.layerGroup().addTo(m);
        var b = m.getBounds().pad(0.1), n = 0, i;
        for (i in _zn) {
            if (n > 250 || !b.contains([_zn[i][0], _zn[i][1]])) continue; n++;
            (function (z) {
                L.marker([z[0], z[1]], { icon: L.divIcon({ className: 'ag-mz-bod', html: '<i></i>', iconSize: [34, 34], iconAnchor: [17, 17] }), keyboard: false, title: T('Mezník z katastru'), zIndexOffset: -200 })
                    .on('click', function (ev) { L.DomEvent.stopPropagation(ev); var t = nazevZnaku(z); karta({ lat: z[0], lng: z[1], nazev: t }); }).addTo(_vrstva);
            })(_zn[i]);
        }
        if (_nacitam || navigator.onLine === false || Date.now() < _pauza) return;
        var v = m.getBounds(), x0 = Math.floor(v.getWest() / BX), x1 = Math.floor(v.getEast() / BX), y0 = Math.floor(v.getSouth() / BY), y1 = Math.floor(v.getNorth() / BY), chy = [], x, y;
        for (x = x0; x <= x1; x++) for (y = y0; y <= y1; y++) if (!_bunky[x + '_' + y]) chy.push([x, y]);
        if (!chy.length || chy.length > 30) return;
        var xs = chy.map(function (c) { return c[0]; }), ys = chy.map(function (c) { return c[1]; });
        _nacitam = true;
        znaky([Math.min.apply(null, xs) * BX, Math.min.apply(null, ys) * BY, (Math.max.apply(null, xs) + 1) * BX, (Math.max.apply(null, ys) + 1) * BY]).then(function (r) {
            if (Object.keys(_zn).length > 8000) { _zn = {}; _bunky = {}; }
            r.forEach(function (z) { _zn[z[2]] = z; }); chy.forEach(function (c) { _bunky[c[0] + '_' + c[1]] = 1; });
        }).catch(function (e) { swallow(e, 'mapa'); _pauza = Date.now() + 30000; setTimeout(obnov, 30500); }).then(function () { _nacitam = false; obnov(); });
    }

    // ---- „dohledat pásmem", když člověk dojde k rohu ---------------------------------------------------------
    function cilNavigace() {
        try {
            if (!highlightedPointId || !cesko()) return null;
            var p = arPoints.filter(function (q) { return q.id === highlightedPointId; })[0], j = ja();
            return p && p.prov && p.prov.origin === 'katastr' && j && vzd(j, p) < 15 ? p : null;
        } catch (e) { return null; }
    }
    function cip() {
        var p = otevreno() || document.getElementById('ag-mp') ? null : cilNavigace(); if (p && _cipNe[p.id]) p = null;
        if (!p || !window.AGPozemek || !window.AGMrizka) { if (_cip) { _cip.remove(); _cip = null; } return; }
        if (_cip) return;
        styl(); _cip = document.createElement('div'); _cip.id = 'ag-mz-cip';
        _cip.innerHTML = '<button type="button">' + T('Jsi blízko. Najít ho pásmem?') + '</button><button type="button" aria-label="' + T('Schovat') + '">×</button>';
        _cip.firstChild.addEventListener('click', function () { var q = cilNavigace() || p; karta({ lat: q.lat, lng: q.lng, nazev: q.name, bod: q.name }, true); });
        _cip.lastChild.addEventListener('click', function () { _cipNe[p.id] = 1; cip(); });
        document.body.appendChild(_cip);
    }

    function start() {
        var m = mapa(); if (!m) { setTimeout(start, 1500); return; }
        var t = null, n = function () { clearTimeout(t); t = setTimeout(obnov, 400); };
        m.on('moveend zoomend', n); document.addEventListener('ag:mapa-parcely', n); document.addEventListener('ag:zeme', n); window.addEventListener('online', function () { _pauza = 0; n(); });
        var byl = null; setInterval(function () { try { var k = chce(); if (k !== byl) { byl = k; obnov(); } cip(); } catch (e) { swallow(e, 'takt'); } }, 1500);
    }
    start();

    window.AGMezniky = { karta: karta, zavri: zavri, proPozemek: proPozemek, jeZnak: jeZnak, presnost: presnost, slovaHranice: slovaHranice, slovaBremena: slovaBremena, oParcele: oParcele, dvojice: dvojice, okoli: okoli, pocet: function () { return Object.keys(_zn).length; } };
})();
