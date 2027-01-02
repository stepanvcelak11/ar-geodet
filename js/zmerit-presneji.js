// ===== QTRIG — ZMĚŘIT PŘESNĚJI: třikrát minutu, s odstupem (ODPOJITELNÁ vrstva, v448) ====
// Dlouhé stání na místě telefonu skoro nepomůže: chyba polohy se během pár minut mění jen pomalu
// (odrazy od domů, atmosféra), takže stovky odečtů za sebou řeknou pořád totéž a jejich malý rozptyl
// klame. Pomůže měřit znovu za chvíli. Appka tedy změří minutu, bod uloží a připomene dvě další
// měření; mezitím jde dělat cokoli jiného. Výsledek je průměr tří měření a přesnost se bere z toho,
// jak se od sebe liší (js/esm nezná; počítá se v prumer() níž).
//
// Rozdělané měření přežije zavření appky (per zakázka, klíč agZmerPresneji_v1).
// Odstranění: smaž js/zmerit-presneji.js + řádek v index.html, položku v js/zaklad.js a přegeneruj sw.js.
// ==========================================================================================
(function () {
    'use strict';
    if (window.AGZmer) return;
    var KLIC = 'agZmerPresneji_v1', TRVA = 60000, ODSTUP = 5 * 60000, MIN_FIXU = 15, BLIZKO = 25, PODLAHA = 1.0;
    function g(n) { try { return (0, eval)('typeof ' + n + ' !== "undefined" ? ' + n + ' : undefined'); } catch (e) { return undefined; } }
    function swallow(e, k) { try { window.AG && AG.swallow && AG.swallow(e, 'zmerit-presneji:' + k); } catch (x) { /* nic */ } }
    function T(s, o) { var v = s; try { v = window.AGJazyk ? AGJazyk.t(s) : s; } catch (e) { v = s; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function cz(v, d) { return (+v).toFixed(d == null ? 1 : d).replace('.', ','); }
    function med(a) { a = a.slice().sort(function (x, y) { return x - y; }); var m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
    function mpd(lat) { try { return GeoCore.metersPerDeg(lat); } catch (e) { return { lat: 111200, lng: 111320 * Math.cos(lat * Math.PI / 180) }; } }

    // ---- výpočet (čisté funkce, testuje scripts/test_v448b.py) ----
    // jedno měření: medián bez odlehlých odečtů
    function jedno(f) {
        if (!f || f.length < 3) return null;
        var m = mpd(f[0].lat), X = f.map(function (p) { return (p.lng - f[0].lng) * m.lng; }), Y = f.map(function (p) { return (p.lat - f[0].lat) * m.lat; });
        var cx = med(X), cy = med(Y), r = X.map(function (x, i) { return Math.hypot(x - cx, Y[i] - cy); }), pr = Math.max(1.5, 3 * 1.4826 * med(r));
        var I = r.map(function (v, i) { return i; }).filter(function (i) { return r[i] <= pr; }), sx = 0, sy = 0, sw = 0;
        I.forEach(function (i) { var w = 1 / Math.pow(Math.max(f[i].acc || 5, 1), 2); sw += w; sx += w * X[i]; sy += w * Y[i]; });
        var alt = f.filter(function (p) { return p.alt != null; }).map(function (p) { return p.alt; });
        return { lat: f[0].lat + sy / sw / m.lat, lng: f[0].lng + sx / sw / m.lng, alt: alt.length >= 3 ? med(alt) : null, acc: med(f.map(function (p) { return p.acc || 5; })), n: I.length, t: Date.now() };
    }
    // víc měření → průměr a poctivá přesnost: z rozdílů mezi měřeními, nejmíň 1 m (společnou chybu nevidí)
    function prumer(M) {
        var m = mpd(M[0].lat), k = M.length, lat = 0, lng = 0;
        M.forEach(function (p) { lat += p.lat / k; lng += p.lng / k; });
        var d = M.map(function (p) { return Math.hypot((p.lat - lat) * m.lat, (p.lng - lng) * m.lng); }), ss = d.reduce(function (a, v) { return a + v * v; }, 0);
        var alt = M.filter(function (p) { return p.alt != null; }).map(function (p) { return p.alt; }), nej = 0;
        M.forEach(function (p, i) { M.forEach(function (q, j) { if (j > i) nej = Math.max(nej, Math.hypot((p.lat - q.lat) * m.lat, (p.lng - q.lng) * m.lng)); }); });
        // malé počty: rozptyl ze dvou tří čísel vychází náhodně nízký → Studentův násobek (68 %, 2D)
        var odh = k >= 2 ? Math.sqrt(ss / (k - 1) / k) * (k === 2 ? 1.8 : 1.3) : med(M.map(function (p) { return p.acc; }));
        return { lat: lat, lng: lng, alt: alt.length ? med(alt) : null, pres: Math.max(PODLAHA, odh), rozdil: nej, n: k };
    }

    // ---- stav ----
    function nacti() { try { return JSON.parse(getStoredData(KLIC) || 'null') || null; } catch (e) { return null; } }
    function uloz(s) { try { setStoredData(KLIC, s ? JSON.stringify(s) : ''); } catch (e) { swallow(e, 'uloz'); } }
    var _bezi = null, _el = null, _cip = null;

    function styl() {
        if (document.getElementById('ag-zm-css')) return;
        var s = document.createElement('style'); s.id = 'ag-zm-css';
        s.textContent = '#ag-zm{position:fixed;inset:0;z-index:9600;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(6,9,12,.62);}'
            + '#ag-zm .k{width:100%;max-width:380px;background:var(--surface-1,#161b22);color:var(--text-color,#eceef2);border-radius:18px;padding:22px 20px;text-align:center;font:400 calc(16px * var(--ag-font-scale,1))/1.45 var(--font-ui,system-ui);}'
            + '#ag-zm h2{margin:0 0 6px;font-size:calc(20px * var(--ag-font-scale,1));}#ag-zm .c{font:700 calc(56px * var(--ag-font-scale,1))/1.1 var(--font-ui,system-ui);font-variant-numeric:tabular-nums;margin:10px 0;}'
            + '#ag-zm .p{height:8px;border-radius:4px;background:var(--surface-3,rgba(127,127,127,.25));overflow:hidden;margin:6px 0 14px;}#ag-zm .p i{display:block;height:100%;width:0;background:var(--accent,#2f9e74);}'
            + '#ag-zm .btn{width:100%;min-height:50px;margin-top:10px;}'
            + '#ag-zm-cip{position:fixed;left:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 14px);z-index:930;display:flex;align-items:center;gap:8px;max-width:calc(100vw - 110px);min-height:48px;padding:8px 14px;border:1px solid var(--accent-line,rgba(127,127,127,.4));border-radius:14px;'
            + 'background:var(--surface-1,#161b22);color:var(--text-color,#eceef2);font:600 calc(15px * var(--ag-font-scale,1))/1.25 var(--font-ui,system-ui);text-align:left;box-shadow:0 6px 20px rgba(0,0,0,.35);cursor:pointer;}'
            + '#ag-zm-cip.ted{border-color:var(--accent,#2f9e74);border-width:2px;}';
        document.head.appendChild(s);
    }
    function zavri() { if (_bezi) { clearInterval(_bezi.iv); _bezi = null; } if (_el) { _el.remove(); _el = null; } cip(); }
    function karta(html) {
        styl(); if (!_el) { _el = document.createElement('div'); _el.id = 'ag-zm'; _el.setAttribute('role', 'dialog'); _el.setAttribute('aria-modal', 'true'); document.body.appendChild(_el); }
        _el.innerHTML = '<div class="k">' + html + '</div>';
        var z = _el.querySelector('[data-z]'); if (z) z.addEventListener('click', zavri);
        return _el;
    }

    // ---- měření ----
    function mer(s) {
        var kolikate = s.m.length + 1, od = Date.now(), fx = [], posl = 0;
        karta('<h2>' + esc(T('Měření {k} ze 3', { k: kolikate })) + '</h2><div>' + esc(T('Polož telefon na bod nebo ho nad ním drž v klidu.')) + '</div><div class="c">60</div><div class="p"><i></i></div><div class="s"></div>'
            + '<button type="button" class="btn btn-secondary" data-z>' + esc(T('Zrušit')) + '</button>');
        var c = _el.querySelector('.c'), p = _el.querySelector('.p i'), t = _el.querySelector('.s');
        _bezi = { iv: setInterval(function () {
            var f = window.AGFix, ub = Date.now() - od;
            if (f && f.ts && f.ts !== posl && f.ts >= od && !f.manual && !(f.acc > 20)) { posl = f.ts; fx.push({ lat: f.lat, lng: f.lng, acc: f.acc, alt: f.alt }); }
            var zb = Math.max(0, Math.ceil((api.trva - ub) / 1000)); c.textContent = zb; p.style.width = Math.min(100, ub / api.trva * 100) + '%';
            var a = g('currentGpsAccuracy'); t.textContent = fx.length ? (a ? T('Telefon hlásí ±{a} m', { a: Math.round(a) }) : '') : T('Čekám na polohu z družic…');
            if (ub < api.trva) return;
            if (fx.length < api.minFixu) {   // slabý signál: počkat ještě půl minuty, pak to říct
                if (ub < api.trva * 1.5) return;
                clearInterval(_bezi.iv); _bezi = null;
                karta('<h2>' + esc(T('Tady to nejde změřit')) + '</h2><div>' + esc(T('Telefon nedostal dost poloh z družic. Popojdi dál od domu nebo stromů a zkus to znovu.')) + '</div><button type="button" class="btn btn-secondary" data-z>' + esc(T('Zavřít')) + '</button>');
                return;
            }
            clearInterval(_bezi.iv); _bezi = null; hotovo(s, jedno(fx));
        }, 250) };
    }
    function hotovo(s, j) {
        s.m.push(j); s.dalsi = Date.now() + api.odstup;
        var v = prumer(s.m); zapis(s, v);
        try { if (typeof agVibe === 'function') agVibe([40, 60, 40]); } catch (e) { swallow(e, 'vibrace'); }
        var konec = s.m.length >= 3; uloz(konec ? null : s);
        if (konec) karta('<h2>' + esc(T('{n} je změřený třikrát', { n: s.jmeno })) + '</h2><div class="c">±' + cz(v.pres) + ' m</div><div>' + esc(T('Měření se od sebe lišila nejvýš o {r} m.', { r: cz(v.rozdil) })) + ' ' + esc(window.agSlovyPresnost ? agSlovyPresnost(v.pres) : '') + '</div><button type="button" class="btn btn-primary" data-z>' + esc(T('Hotovo')) + '</button>');
        else karta('<h2>' + esc(T('{n} je uložený', { n: s.jmeno })) + '</h2><div>' + esc(T('Vrať se k němu za 5 minut a změř ho znovu. Zatím můžeš dělat cokoli jiného, připomenu se.')) + '</div>'
            + '<button type="button" class="btn btn-primary" data-z>' + esc(T('Rozumím')) + '</button>');
        cip();
    }
    // zapíše průměr do bodu (první měření bod založí)
    function zapis(s, v) {
        try {
            var body = persistentCustomPoints, p = s.id ? body.find(function (x) { return x.id === s.id; }) : null, lat = v.lat, lng = v.lng;   // eslint-disable-line no-undef
            var z = v.alt != null && (!window.agGeoidHotovy || agGeoidHotovy()) && typeof getGeoidUndulation === 'function' ? Math.round((v.alt - getGeoidUndulation(lat, lng)) * 100) / 100 : null;
            if (!p) { p = { id: 'cp_' + Date.now() + '_' + Math.round(Math.random() * 1e6), name: s.jmeno, lat: lat, lng: lng, cat: 'CUSTOM', type: 'custom' }; body.push(p); s.id = p.id; }
            var pr = { lat: lat, lng: lng, acc: Math.round(v.pres * 100) / 100, mts: Date.now(), prov: { origin: 'gps-avg', ts: Date.now(), acc: Math.round(v.pres * 100) / 100, mereni: v.n, rozdil: Math.round(v.rozdil * 100) / 100 } };
            if (z != null) { pr.vyska = z; pr.prov.z = 'gps'; }
            Object.assign(p, pr);
            var a = arPoints.find(function (x) { return x.id === p.id; }); if (a) { Object.assign(a, pr); if (a.element) { a.element.remove(); a.element = null; } }   // eslint-disable-line no-undef
            else { a = Object.assign({}, p); arPoints.push(a); }   // eslint-disable-line no-undef
            persistCustomPoints(); if (typeof ensureFreshPointVisible === 'function') ensureFreshPointVisible(a);
            drawAllMarkersOnMap(); initARMarkers(); updateInfoPanel();
        } catch (e) { swallow(e, 'zapis'); }
    }

    // ---- připomínka: kde a kdy pokračovat ----
    function cip() {
        var s = nacti(), jde = s && !_bezi && !_el && document.body.classList.contains('app-started');
        if (s && s.id && !(g('persistentCustomPoints') || []).some(function (p) { return p.id === s.id; })) { uloz(null); s = null; jde = false; }   // bod mezitím smazaný
        if (!jde) { if (_cip) { _cip.remove(); _cip = null; } return; }
        styl();
        if (!_cip) { _cip = document.createElement('button'); _cip.type = 'button'; _cip.id = 'ag-zm-cip'; _cip.addEventListener('click', pokracuj); document.body.appendChild(_cip); }
        var zb = s.dalsi - Date.now(), tx = zb > 0 ? T('{n}: znovu za {t}', { n: s.jmeno, t: Math.floor(zb / 60000) + ':' + ('0' + Math.floor(zb / 1000) % 60).slice(-2) }) : T('{n}: změřit znovu ({k}. ze 3)', { n: s.jmeno, k: s.m.length + 1 });
        if (_cip.textContent !== tx) _cip.textContent = tx; _cip.classList.toggle('ted', zb <= 0);
    }
    function pokracuj() {
        var s = nacti(); if (!s) return;
        var m = s.m[s.m.length - 1], la = g('userLat'), ln = g('userLng'), d = la != null ? getDistance(la, ln, m.lat, m.lng) : null, brzo = s.dalsi - Date.now() > 0;
        if (_cip) { _cip.remove(); _cip = null; }
        var daleko = d != null && d > BLIZKO;
        karta('<h2>' + esc(s.jmeno) + '</h2><div>' + esc(daleko ? T('Jsi od bodu {d} m. Dojdi k němu a měř na stejném místě.', { d: Math.round(d) }) : brzo ? T('Ještě je brzy. Čím delší odstup, tím víc měření pomůže.') : T('Postav se na stejné místo jako minule.')) + '</div>'
            + (daleko ? '' : '<button type="button" class="btn btn-primary" data-m>' + esc(T(brzo ? 'Měřit už teď' : 'Změřit')) + '</button>')
            + '<button type="button" class="btn btn-secondary" data-z>' + esc(T('Později')) + '</button><button type="button" class="btn btn-secondary" data-k>' + esc(T('Stačí to takhle')) + '</button>');
        var bm = _el.querySelector('[data-m]'); if (bm) bm.addEventListener('click', function () { mer(s); });
        _el.querySelector('[data-k]').addEventListener('click', function () { uloz(null); zavri(); });
    }
    function start(jmeno) {
        if (_bezi) return;
        var mp = window.AGManualPos; if (mp && mp.active) { try { agInfo(T('Poloha je teď ručně z mapy. Vypni ji a pak měř.')); } catch (e) { swallow(e, 'rucni'); } return; }
        uloz(null); mer({ jmeno: jmeno, id: null, m: [], dalsi: 0 });
    }
    setInterval(cip, 1000);
    var api = window.AGZmer = { start: start, pokracuj: pokracuj, jedno: jedno, prumer: prumer, stav: nacti, trva: TRVA, odstup: ODSTUP, minFixu: MIN_FIXU };
})();
