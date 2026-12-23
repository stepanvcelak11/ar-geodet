// ===== QTRIG — HLEDÁNÍ BODU: průvodce od cesty až po „našel" (ODPOJITELNÁ vrstva) =====
// (23. 12. 2026, vlastník: „kdybys zapomněl, jak appka funguje, a věděl jen, že cílem je
//  dohledávání geodetických bodů — jak bys ji postavil?")
//
// MYŠLENKA: místo krabice nástrojů JEDNA cesta k bodu, která se sama mění podle vzdálenosti:
//   CESTA     (> 50 m)   vzdálenost, směr, „Navést" (šipka v mapě i AR) — nic víc.
//   BLÍZKO    (5–50 m)   GPS mobilu (±3–5 m) tu přestává stačit → fotka, místopis, stabilizace.
//   NA MÍSTĚ  (< 5 m)    „co hledat" podle druhu bodu, oměrné míry, hledač kovu, Našel/Nenašel/Zničený.
// Fázi jde přepnout i ručně (u stolu, nebo když GPS v lese blbne).
//
// ČÁSTI (všechno v jednom okně):
//   • průvodce k bodu (fáze výš) + DOKUMENTACE bodu na jednom místě (S-JTSK, výška, místopis
//     ČÚZK, karta bodu s náčrtem, geodetické údaje),
//   • PRŮSEČÍK Z OMĚRNÝCH MĚR: dvě míry k pevným věcem (roh domu, sloup) → dvě kružnice →
//     kde bod MUSÍ ležet. Funguje i při GPS ±5 m, protože se počítá od věcí na místě.
//     Pevnou věc vybereš klepnutím do mapy, nebo „stojím na ní" (GPS).
//   • CO HLÁSÍ OSTATNÍ: Našel/Nenašel/Zničený + krátká poznámka se u ÚŘEDNÍCH bodů sdílí
//     přes worker (POST/GET /body/stav, v35). Klíč = druh:číslo:poloha z katalogu, takže
//     je u všech stejný. Vlastní body se nesdílí nikdy. Kdo má vypnuté hlášení provozu,
//     nic neposílá (jen čte).
//   • PŘÍPRAVA ZAKÁZKY: body ve výřezu mapy → vyřadit zničené (vlastní i nahlášené) →
//     seřadit obchůzku → uložit místopisy offline → průvodce jde bod po bodu („Další bod").
//   • HLEDAČ KOVU (pokus): magnetometr telefonu hlásí železo (čep, trubku, ochrannou tyč)
//     na pár desítek cm. Webová appka k němu smí jen v Chrome na Androidu se zapnutou volbou
//     Generic Sensor Extra Classes — jinde to appka poctivě řekne.
//
// Stav bodu se ukládá do js/vlastni-pole.js (AGPole.setStav) — STEJNÉ úložiště jako
// jednoduchý režim, takže barevné puntíky v mapě i JR vidí totéž.
//
// Odstranění: smaž tenhle soubor + záznam 'hledani' v js/lazy-tools.js a js/tools-registry.js
// (a přegeneruj sw.js); karta bodu (js/karta-bodu-plus.js) tlačítko bez modulu nevykreslí.
// ================================================================================
(function () {
    'use strict';
    if (window.AGHledani) return;

    var ID = 'ag-hb', STYLE_ID = 'ag-hb-style';
    var LS_PLAN = 'agHledaniPlan_v1';      // { ids: [], i: 0, t } — obchůzka z přípravy zakázky
    var LS_SDIL = 'agHledaniSdil_v1';      // { klíč: { ...stav od ostatních, _t } } — offline zásoba
    var CACHE = 'ag-hledani-mistopis-v1';  // místopisy ČÚZK uložené na cestu
    var API_FALLBACK = 'https://ar-geodet-api.ar-geodet.workers.dev';

    var cil = null;          // bod, který hledám (objekt z arPoints)
    var nahradni = null;     // { lat, lng, txt } — průsečík oměrných: hledám TADY, ne v katalogu
    var faze = null;         // null = automaticky podle vzdálenosti, jinak 'cesta' | 'blizko' | 'misto'
    var obrazovka = 'domu';  // 'domu' | 'bod' | 'omerne' | 'priprava' | 'kov'
    var timer = null, vrstva = null, sdil = {};
    var om = { a: null, b: null };   // { lat, lng, txt, d }

    function swallow(e, kde) { try { if (window.AG && AG.swallow) AG.swallow(e, 'hledani-bodu:' + kde); } catch (e2) { /* nic */ } }
    function T(cs, o) { var v = cs; try { if (window.AGJazyk) v = AGJazyk.t(cs); } catch (e) { v = cs; } return o ? String(v).replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function esc(s) { return (window.AG && AG.esc) ? AG.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function toast(t) { try { if (typeof quickToast === 'function') quickToast(t); } catch (e) { swallow(e, 'toast'); } }
    function vibruj(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* nic */ } }
    function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { swallow(e, 'ls'); } return null; }
    function json(k, def) { try { var s = ls(k); return s ? JSON.parse(s) : def; } catch (e) { return def; } }
    function fmt(n, d) { return Number(n).toFixed(d == null ? 0 : d).replace('.', ','); }
    function datum(t) { try { return new Date(t).toLocaleDateString(window.AGJazyk && AGJazyk.locale ? AGJazyk.locale() : 'cs-CZ'); } catch (e) { return ''; } }

    // ---- poloha, směr, body appky -------------------------------------------------------
    function ja() {
        try { if (typeof userLat === 'number' && typeof userLng === 'number' && isFinite(userLat) && userLat) return { lat: userLat, lng: userLng }; } catch (e) { swallow(e, 'ja'); }
        return null;
    }
    function presnost() { try { return (typeof currentGpsAccuracy === 'number' && currentGpsAccuracy > 0) ? currentGpsAccuracy : null; } catch (e) { return null; } }
    function smer() { try { if (typeof smoothedHeading === 'number' && isFinite(smoothedHeading)) return smoothedHeading; } catch (e) { swallow(e, 'smer'); } return null; }
    function body() { try { return (typeof arPoints !== 'undefined' && Array.isArray(arPoints)) ? arPoints : []; } catch (e) { return []; } }
    function podleId(id) { var a = body(); for (var i = 0; i < a.length; i++) if (a[i] && a[i].id === id) return a[i]; return null; }
    function uredni(p) { return !!(p && p.type !== 'custom' && p.cat && p.cat !== 'CUSTOM'); }
    function cislo(p) { var r = (p && p.rawData) || {}; return String(r.CISLO_BODU || r.cislo_bodu || (p && p.name) || ''); }
    function vzd(a, b) {
        var R = 6371000, f1 = a.lat * Math.PI / 180, f2 = b.lat * Math.PI / 180, df = f2 - f1, dl = (b.lng - a.lng) * Math.PI / 180;
        var h = Math.sin(df / 2) * Math.sin(df / 2) + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) * Math.sin(dl / 2);
        return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
    }
    function azimut(a, b) {
        var f1 = a.lat * Math.PI / 180, f2 = b.lat * Math.PI / 180, dl = (b.lng - a.lng) * Math.PI / 180;
        var y = Math.sin(dl) * Math.cos(f2), x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
        return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    }
    // místní rovina (metry) kolem bodu o — pro kružnice oměrných stačí bohatě
    function doRoviny(o, p) { var k = Math.cos(o.lat * Math.PI / 180); return { x: (p.lng - o.lng) * 111320 * k, y: (p.lat - o.lat) * 110540 }; }
    function zRoviny(o, q) { var k = Math.cos(o.lat * Math.PI / 180); return { lat: o.lat + q.y / 110540, lng: o.lng + q.x / (111320 * k) }; }
    function kamJdu() { return nahradni || cil; }

    function api() {
        try { var f = window.AGUcty && AGUcty.getFirm && AGUcty.getFirm(); if (f && f.api) return f.api; } catch (e) { swallow(e, 'api'); }
        try { if (window.AGUcty && AGUcty.DEFAULT_API) return AGUcty.DEFAULT_API; } catch (e) { swallow(e, 'api2'); }
        return API_FALLBACK;
    }

    // ---- stav bodu: vlastní (AGPole) + sdílený (worker) -----------------------------------
    function pole(cb) { if (window.AGPole) { cb(); return; } try { if (window.AGLazy && AGLazy.need) AGLazy.need('js/vlastni-pole.js', cb); } catch (e) { swallow(e, 'pole'); } }
    function mujStav(p) { try { return window.AGPole && p ? AGPole.stav(p.id) : null; } catch (e) { return null; } }
    // klíč sdíleného stavu: druh:číslo:poloha z katalogu (4 desetinná místa ≈ 10 m) — čísla PBPP
    // se v různých katastrech opakují, katalogová poloha je u všech stejná
    function klic(p) {
        if (!uredni(p) || !isFinite(p.lat) || !isFinite(p.lng)) return null;
        var c = cislo(p).replace(/[^\w.\-]/g, '').slice(0, 20);
        if (!c) return null;
        return String(p.cat).replace(/[^\w]/g, '').slice(0, 6) + ':' + c + ':' + p.lat.toFixed(4) + ':' + p.lng.toFixed(4);
    }
    function nactiSdilene(pts) {
        var ks = [];
        pts.forEach(function (p) { var k = klic(p); if (k && ks.indexOf(k) < 0) ks.push(k); });
        var zasoba = json(LS_SDIL, {});
        ks.forEach(function (k) { if (zasoba[k]) sdil[k] = zasoba[k]; });
        if (!ks.length || navigator.onLine === false) return Promise.resolve(sdil);
        return fetch(api() + '/body/stav?k=' + encodeURIComponent(ks.slice(0, 60).join(',')), { cache: 'no-store' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) {
                if (!d || !d.stavy) return sdil;
                ks.forEach(function (k) { sdil[k] = d.stavy[k] || { ok: 0, nenalezen: 0, znicen: 0 }; sdil[k]._t = Date.now(); zasoba[k] = sdil[k]; });
                var klice = Object.keys(zasoba);
                if (klice.length > 800) klice.sort(function (a, b) { return (zasoba[a]._t || 0) - (zasoba[b]._t || 0); }).slice(0, klice.length - 800).forEach(function (k) { delete zasoba[k]; });
                ls(LS_SDIL, JSON.stringify(zasoba));
                return sdil;
            })['catch'](function () { return sdil; });
    }
    function posliSdileny(p, s, pozn) {
        var k = klic(p);
        if (!k) return;
        try { if (window.AGHlaseni && AGHlaseni.vypnuto && AGHlaseni.vypnuto()) return; } catch (e) { swallow(e, 'vyp'); }
        var dev = null;
        try { dev = window.AGHlaseni && AGHlaseni.zarizeni ? AGHlaseni.zarizeni() : null; } catch (e) { swallow(e, 'dev'); }
        if (!dev) return;
        try {
            fetch(api() + '/body/stav', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', keepalive: true,
                body: JSON.stringify({ dev: dev, k: k, s: s || null, pozn: pozn ? String(pozn).slice(0, 140) : '' }) })
                .then(function () { return nactiSdilene([p]); })
                .then(function () { if (obrazovka === 'bod') kresli(); })['catch'](function () { /* bez signálu — zůstane jen u mě */ });
        } catch (e) { swallow(e, 'post'); }
    }
    function sdilenyText(p) {
        var k = klic(p), s = k && sdil[k];
        if (!s) return '';
        var c = [];
        if (s.ok) c.push(T('našli {n}×', { n: s.ok }));
        if (s.nenalezen) c.push(T('nenašli {n}×', { n: s.nenalezen }));
        if (s.znicen) c.push(T('zničený {n}×', { n: s.znicen }));
        return c.join(' · ');
    }
    function asiZniceny(p) {
        var m = mujStav(p); if (m && m.s === 'znicen') return true;
        var k = klic(p), s = k && sdil[k];
        return !!(s && s.znicen && s.znicen > (s.ok || 0));
    }

    // ---- fáze podle vzdálenosti -----------------------------------------------------------
    function fazeTed(d) {
        if (faze) return faze;
        if (d == null) return 'cesta';
        var acc = presnost() || 5;
        if (d <= Math.max(5, Math.min(acc, 12))) return 'misto';
        if (d <= 50) return 'blizko';
        return 'cesta';
    }
    var CO_HLEDAT = {
        TB: 'Kamenný hranol s vytesaným křížkem na hlavě, obvykle pár cm nad zemí. Blízko bývá ochranná tyč s tabulkou. Pod kamenem je podzemní značka — nekopej zbytečně.',
        ZHB: 'Kamenný hranol s křížkem, nebo čep či hřeb ve skále, zdi nebo betonu. Ochranná tyč bývá jen u některých.',
        PBPP: 'Kovový hřeb, čep nebo kolík — často v asfaltu, obrubníku, betonu nebo u rohu plotu. Někdy plastový mezník. Hledej u hran a obrubníků.',
        NIVEL: 'Nivelační značka: kovový čep s číslem ve zdi budovy, mostu nebo propustku (sokl, 0,3–1 m nad zemí), nebo hřebová značka v kameni.',
        TIHA: 'Tíhový bod bývá v budově nebo u ní — poloha je jen orientační, hledej podle místopisu.'
    };
    function coHledat(p) {
        var inf = null; try { inf = window.AGPole ? AGPole.info(p.id) : null; } catch (e) { swallow(e, 'info'); }
        var t = [];
        if (inf && inf.stab && window.AGPole && AGPole.STAB) t.push(T('Stabilizace: {s}', { s: T(AGPole.STAB[inf.stab] || inf.stab) }));
        if (inf && inf.popis) t.push(T('Místopis: {p}', { p: inf.popis }));
        t.push(T(CO_HLEDAT[p.cat] || 'Hledej podle svého místopisu a fotky. Pomůže kovová tyč nebo detektor.'));
        return t;
    }

    // ---- okno --------------------------------------------------------------------------------
    var SIPKA = '<svg viewBox="0 0 100 100" class="hb-sip"><path d="M50 6 L80 86 L50 70 L20 86 Z" fill="currentColor"/></svg>';
    function injectStyles() {
        if (document.getElementById(STYLE_ID)) return;
        var s = document.createElement('style'); s.id = STYLE_ID;
        s.textContent = [
            '#' + ID + ' .modal-content{max-width:560px;}',
            '#' + ID + ' .hb-h{margin:0 0 4px;color:var(--accent);font:800 calc(22px * var(--ag-font-scale,1))/1.15 var(--font-display,system-ui);padding-right:44px;}',
            '#' + ID + ' .hb-sub{margin:0 0 12px;color:var(--text-muted,#9aa1ac);font-size:13px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;}',
            '#' + ID + ' .hb-chip{display:inline-block;padding:3px 9px;border-radius:999px;border:1px solid var(--glass-border,rgba(255,255,255,.14));font:600 11.5px/1.3 var(--font-ui,system-ui);}',
            '#' + ID + ' .hb-chip.ok{color:#3fbc8c;border-color:rgba(63,188,140,.5);}#' + ID + ' .hb-chip.zle{color:#e0574a;border-color:rgba(224,87,74,.5);}#' + ID + ' .hb-chip.poz{color:var(--warning,#fbbf24);border-color:rgba(251,191,36,.5);}',
            '#' + ID + ' .hb-faze{display:flex;gap:6px;margin:0 0 12px;}',
            '#' + ID + ' .hb-faze button{flex:1;padding:9px 4px;border-radius:12px;border:1px solid var(--glass-border,rgba(255,255,255,.12));background:var(--surface-1,rgba(255,255,255,.04));color:inherit;font:600 13px/1.2 var(--font-ui,system-ui);}',
            '#' + ID + ' .hb-faze button.on{background:var(--accent,#2f9e74);border-color:transparent;color:#fff;}',
            '#' + ID + ' .hb-faze button.auto{outline:2px dashed var(--accent,#2f9e74);outline-offset:2px;}',
            '#' + ID + ' .hb-velke{display:flex;align-items:center;gap:16px;padding:14px;border-radius:16px;background:var(--surface-1,rgba(255,255,255,.05));border:1px solid var(--glass-border,rgba(255,255,255,.1));margin:0 0 12px;}',
            '#' + ID + ' .hb-sip{width:84px;height:84px;color:var(--accent,#2f9e74);transition:transform .25s ease;flex:none;}',
            '#' + ID + ' .hb-d{font:800 calc(44px * var(--ag-font-scale,1))/1 var(--font-mono,ui-monospace,monospace);}',
            '#' + ID + ' .hb-d small{font-size:.45em;font-weight:600;color:var(--text-muted,#9aa1ac);}',
            '#' + ID + ' .hb-m{color:var(--text-muted,#9aa1ac);font-size:13px;margin-top:4px;}',
            '#' + ID + ' .hb-box{padding:12px;border-radius:14px;background:var(--surface-1,rgba(255,255,255,.04));border:1px solid var(--glass-border,rgba(255,255,255,.08));margin:0 0 10px;font-size:14px;line-height:1.45;}',
            '#' + ID + ' .hb-box h4{margin:0 0 6px;font:700 13px/1.2 var(--font-ui,system-ui);text-transform:uppercase;letter-spacing:.06em;color:var(--text-muted,#9aa1ac);}',
            '#' + ID + ' .hb-box ul{margin:0;padding-left:18px;}#' + ID + ' .hb-box li{margin:3px 0;}',
            '#' + ID + ' .hb-box img{width:100%;border-radius:10px;display:block;margin-top:6px;}',
            '#' + ID + ' .hb-akce{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 10px;}',
            '#' + ID + ' .hb-akce .btn{margin:0;width:100%;}',
            '#' + ID + ' .hb-pata{position:sticky;bottom:0;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:10px 0 calc(env(safe-area-inset-bottom,0px) + 4px);background:var(--bg,#0b0e13);}',
            '#' + ID + ' .hb-pata button{padding:14px 4px;border-radius:14px;border:1px solid var(--glass-border,rgba(255,255,255,.14));background:var(--surface-1,rgba(255,255,255,.05));color:inherit;font:700 15px/1.1 var(--font-ui,system-ui);}',
            '#' + ID + ' .hb-pata button.on[data-s=ok]{background:#2f9e74;color:#fff;border-color:transparent;}',
            '#' + ID + ' .hb-pata button.on[data-s=nenalezen]{background:#b7791f;color:#fff;border-color:transparent;}',
            '#' + ID + ' .hb-pata button.on[data-s=znicen]{background:#c0392b;color:#fff;border-color:transparent;}',
            '#' + ID + ' .hb-pata .hb-dalsi{grid-column:1/-1;background:var(--accent,#2f9e74);color:#fff;border-color:transparent;}',
            '#' + ID + ' .hb-li{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:11px 12px;margin:0 0 6px;border-radius:12px;border:1px solid var(--glass-border,rgba(255,255,255,.1));background:var(--surface-1,rgba(255,255,255,.04));color:inherit;font:600 14px/1.3 var(--font-ui,system-ui);}',
            '#' + ID + ' .hb-li .n{flex:1;min-width:0;}#' + ID + ' .hb-li small{display:block;font-weight:500;color:var(--text-muted,#9aa1ac);font-size:12px;}',
            '#' + ID + ' .hb-li b{font-family:var(--font-mono,ui-monospace,monospace);}',
            '#' + ID + ' .hb-li.pryc{opacity:.45;}',
            '#' + ID + ' .hb-li input{width:20px;height:20px;flex:none;}',
            '#' + ID + ' .hb-om{display:grid;grid-template-columns:1fr 92px;gap:6px;align-items:center;margin:6px 0;}',
            '#' + ID + ' .hb-om input{width:100%;padding:10px;border-radius:10px;border:1px solid var(--glass-border,rgba(255,255,255,.14));background:var(--bg-input,#0b0e13);color:inherit;font:600 16px/1 var(--font-mono,ui-monospace,monospace);}',
            '#' + ID + ' .hb-om .btns{grid-column:1/-1;display:flex;gap:6px;}#' + ID + ' .hb-om .btns .btn{flex:1;margin:0;}',
            '#' + ID + ' .hb-vysl{font:700 16px/1.4 var(--font-ui,system-ui);color:var(--accent,#2f9e74);}',
            '#' + ID + ' .hb-kov{height:22px;border-radius:999px;background:var(--bg-input,#0b0e13);overflow:hidden;border:1px solid var(--glass-border,rgba(255,255,255,.14));}',
            '#' + ID + ' .hb-kov i{display:block;height:100%;width:0;background:linear-gradient(90deg,#2f9e74,#fbbf24,#e0574a);transition:width .15s;}',
            '#' + ID + ' .hb-poz{width:100%;padding:10px;border-radius:10px;border:1px solid var(--glass-border,rgba(255,255,255,.14));background:var(--bg-input,#0b0e13);color:inherit;font-size:14px;margin-top:6px;}',
            '#' + ID + ' .hb-zpet{background:none;border:0;padding:4px 0;margin:0 0 2px;color:var(--accent,#2f9e74);font:700 14px/1.2 var(--font-ui,system-ui);cursor:pointer;}',
            '#ag-hb-pick{position:fixed;left:12px;right:12px;top:calc(env(safe-area-inset-top,0px) + 12px);z-index:100005;display:flex;gap:10px;align-items:center;padding:12px 14px;border-radius:14px;background:rgba(20,24,30,.94);color:#fff;font:600 14px/1.3 var(--font-ui,system-ui);box-shadow:0 8px 24px rgba(0,0,0,.4);}',
            '#ag-hb-pick span{flex:1;}#ag-hb-pick button{padding:8px 12px;border-radius:10px;border:0;background:#fff;color:#111;font-weight:700;}',
        ].join('\n');
        document.head.appendChild(s);
    }
    function okno() {
        var m = document.getElementById(ID);
        if (m) return m;
        injectStyles();
        m = document.createElement('div');
        m.className = 'modal-overlay'; m.id = ID;
        m.innerHTML = '<div class="modal-content"><div id="ag-hb-body"></div></div>';
        m.addEventListener('click', onClick);
        m.addEventListener('input', onInput);
        document.body.appendChild(m);
        // zavření (křížek js/modal-close.js, tah do strany) = zastavit tik a hledač kovu
        new MutationObserver(function () { if (m.style.display === 'none') stop(); }).observe(m, { attributes: true, attributeFilter: ['style'] });
        return m;
    }
    function el() { return document.getElementById('ag-hb-body'); }
    function stop() { if (timer) { clearInterval(timer); timer = null; } kovStop(); }
    function start() { if (!timer) timer = setInterval(tik, 1000); }

    // ---- obrazovka DOMŮ: nejbližší úřední body ------------------------------------------------
    function nejblizsi(n) {
        var j = ja(), a = body().filter(function (p) { return p && !p.hidden && isFinite(p.lat) && isFinite(p.lng); });
        if (j) a = a.map(function (p) { return { p: p, d: vzd(j, p) }; }).sort(function (x, y) { return x.d - y.d; });
        else a = a.map(function (p) { return { p: p, d: null }; });
        return a.slice(0, n);
    }
    function radekBodu(x, extra) {
        var p = x.p, m = mujStav(p), sd = sdilenyText(p);
        var stav = m ? ({ ok: T('ověřen ✓'), nenalezen: T('nenalezen'), znicen: T('zničený') })[m.s] : '';
        return '<button type="button" class="hb-li' + (asiZniceny(p) ? ' pryc' : '') + '" data-a="vyber" data-id="' + esc(p.id) + '">' + (extra || '')
            + '<span class="n">' + esc(p.name || cislo(p)) + ' <small>' + esc(druh(p)) + (stav ? ' · ' + esc(stav) : '') + (sd ? ' · ' + esc(T('ostatní: {s}', { s: sd })) : '') + '</small></span>'
            + (x.d != null ? '<b>' + esc(x.d < 1000 ? fmt(x.d) + ' m' : fmt(x.d / 1000, 1) + ' km') + '</b>' : '') + '</button>';
    }
    function druh(p) {
        return T(({ TB: 'Trigonometrický bod', ZHB: 'Zhušťovací bod', PBPP: 'Podrobný polohový bod', NIVEL: 'Nivelační bod', TIHA: 'Tíhový bod' })[p.cat] || 'Vlastní bod');
    }
    function kresliDomu() {
        var b = el(); if (!b) return;
        var a = nejblizsi(8), plan = json(LS_PLAN, null);
        var h = '<h3 class="hb-h">' + esc(T('Hledání bodu')) + '</h3>'
            + '<p class="hb-sub">' + esc(T('Vyber bod — appka tě povede od cesty až k „našel". Okno se samo mění podle vzdálenosti.')) + '</p>';
        if (plan && plan.ids && plan.ids.length) {
            h += '<div class="hb-box"><h4>' + esc(T('Rozdělaná obchůzka')) + '</h4>' + esc(T('{i} z {n} bodů', { i: Math.min(plan.i + 1, plan.ids.length), n: plan.ids.length }))
                + '<div class="hb-akce" style="margin-top:8px;"><button type="button" class="btn btn-primary" data-a="pokracuj">' + esc(T('Pokračovat')) + '</button>'
                + '<button type="button" class="btn btn-secondary" data-a="zrusplan">' + esc(T('Zrušit obchůzku')) + '</button></div></div>';
        }
        h += '<div class="hb-akce"><button type="button" class="btn btn-secondary" data-a="priprava">' + esc(T('Příprava zakázky')) + '</button>'
            + '<button type="button" class="btn btn-secondary" data-a="kov">' + esc(T('Hledač kovu (pokus)')) + '</button></div>';
        h += '<div class="hb-box"><h4>' + esc(T('Nejbližší body')) + '</h4>' + (a.length ? a.map(function (x) { return radekBodu(x); }).join('')
            : esc(T('V okolí zatím nejsou žádné body. Počkej na GPS, nebo posuň mapu a nech body načíst.'))) + '</div>';
        b.innerHTML = h;
        nactiSdilene(a.map(function (x) { return x.p; })).then(function () { if (obrazovka === 'domu') { var b2 = el(); if (b2 && b2.querySelector('.hb-box')) kresliDomuSeznam(a); } });
    }
    function kresliDomuSeznam(a) {
        var boxy = el().querySelectorAll('.hb-box'), box = boxy[boxy.length - 1];
        if (box && a.length) box.innerHTML = '<h4>' + esc(T('Nejbližší body')) + '</h4>' + a.map(function (x) { return radekBodu(x); }).join('');
    }

    // ---- obrazovka BOD: průvodce ------------------------------------------------------------
    function kresli() {
        var b = el(); if (!b || !cil) return;
        var j = ja(), k = kamJdu(), d = j ? vzd(j, k) : null, f = fazeTed(d);
        var m = mujStav(cil), sd = sdilenyText(cil), plan = json(LS_PLAN, null);
        var h = '<button type="button" class="hb-zpet" data-a="domu">' + esc(T('‹ Jiný bod')) + '</button>'
            + '<h3 class="hb-h">' + esc(cil.name || cislo(cil)) + '</h3><div class="hb-sub"><span class="hb-chip">' + esc(druh(cil)) + '</span>';
        if (m) h += '<span class="hb-chip ' + ({ ok: 'ok', nenalezen: 'poz', znicen: 'zle' })[m.s] + '">' + esc(({ ok: T('ověřen ✓'), nenalezen: T('nenalezen'), znicen: T('zničený') })[m.s]) + ' ' + esc(datum(m.t)) + '</span>';
        if (sd) h += '<span class="hb-chip">' + esc(T('ostatní: {s}', { s: sd })) + '</span>';
        if (nahradni) h += '<span class="hb-chip poz">' + esc(T('míříš na průsečík oměrných')) + '</span>';
        h += '</div>';
        h += '<div class="hb-faze">' + [['cesta', 'Cesta'], ['blizko', 'Blízko'], ['misto', 'Na místě']].map(function (x) {
            return '<button type="button" data-a="faze" data-f="' + x[0] + '" class="' + (f === x[0] ? 'on' : '') + (!faze && f === x[0] ? ' auto' : '') + '">' + esc(T(x[1])) + '</button>';
        }).join('') + '</div>';
        h += '<div class="hb-velke"><span id="ag-hb-sip">' + SIPKA + '</span><div><div class="hb-d" id="ag-hb-d">' + (d == null ? '—' : esc(fmt(d, d < 10 ? 1 : 0))) + ' <small>m</small></div>'
            + '<div class="hb-m" id="ag-hb-m"></div></div></div>';
        if (f === 'cesta') {
            h += '<div class="hb-akce"><button type="button" class="btn btn-primary" data-a="navest">' + esc(T('Navést (šipka v mapě i AR)')) + '</button>'
                + '<button type="button" class="btn btn-secondary" data-a="mapa">' + esc(T('Ukázat v mapě')) + '</button></div>';
            h += '<div class="hb-box">' + esc(T('Jdi podle šipky. Až budeš do 50 m, okno se přepne na hledání podle místopisu a fotky.')) + '</div>';
        } else if (f === 'blizko') {
            h += '<div class="hb-box"><h4>' + esc(T('Teď už ne GPS')) + '</h4>' + esc(T('GPS mobilu má chybu {a} m — na posledních metrech bod najdou oměrné míry a místopis, ne šipka.', { a: fmt(presnost() || 5) })) + '</div>';
            h += '<div class="hb-box" id="ag-hb-foto" style="display:none;"></div>';
            h += '<div class="hb-box"><h4>' + esc(T('Co hledat')) + '</h4><ul>' + coHledat(cil).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>';
            h += '<div class="hb-akce"><button type="button" class="btn btn-primary" data-a="omerne">' + esc(T('Průsečík z oměrných')) + '</button>'
                + '<button type="button" class="btn btn-secondary" data-a="karta">' + esc(T('Náčrt a karta bodu')) + '</button></div>';
        } else {
            h += '<div class="hb-box"><h4>' + esc(T('Co hledat')) + '</h4><ul>' + coHledat(cil).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>';
            h += '<div class="hb-box" id="ag-hb-foto" style="display:none;"></div>';
            h += '<div class="hb-akce"><button type="button" class="btn btn-primary" data-a="omerne">' + esc(T('Průsečík z oměrných')) + '</button>'
                + '<button type="button" class="btn btn-secondary" data-a="kov">' + esc(T('Hledač kovu (pokus)')) + '</button></div>';
        }
        // dokumentace bodu — všechno na jednom místě
        h += '<details class="hb-box"' + (f !== 'cesta' ? ' open' : '') + '><summary><h4 style="display:inline;">' + esc(T('Dokumentace bodu')) + '</h4></summary>' + dokumentace(cil) + '</details>';
        if (uredni(cil)) h += '<div class="hb-box"><h4>' + esc(T('Poznámka pro ostatní')) + '</h4><input class="hb-poz" id="ag-hb-poz" maxlength="140" placeholder="' + esc(T('např. pod zaparkovaným autem, zarostlé, 2 m za plotem')) + '">'
            + '<div class="hb-m">' + esc(T('Stav a poznámka u úředních bodů uvidí ostatní uživatelé appky (bez jména).')) + '</div></div>';
        h += '<div class="hb-pata">' + [['ok', 'Našel ✓'], ['nenalezen', 'Nenašel'], ['znicen', 'Zničený']].map(function (x) {
            return '<button type="button" data-a="stav" data-s="' + x[0] + '" class="' + (m && m.s === x[0] ? 'on' : '') + '">' + esc(T(x[1])) + '</button>';
        }).join('');
        if (plan && plan.ids && plan.ids.length) h += '<button type="button" class="hb-dalsi" data-a="dalsi">' + esc(plan.i + 1 < plan.ids.length ? T('Další bod › ({i}/{n})', { i: plan.i + 2, n: plan.ids.length }) : T('Obchůzka hotová')) + '</button>';
        h += '</div>';
        b.innerHTML = h;
        fotka();
        tik();
    }
    function dokumentace(p) {
        var r = p.rawData || {}, rad = [];
        try {
            if (typeof window.agMistniPole === 'function' && isFinite(p.lat)) {
                var c = window.agMistniPole(p.lat, p.lng);
                rad.push('<li>S-JTSK Y ' + esc(fmt(Math.abs(c[0]), 2)) + ' · X ' + esc(fmt(Math.abs(c[1]), 2)) + '</li>');
            }
        } catch (e) { swallow(e, 'jtsk'); }
        if (r.VYSKA) rad.push('<li>' + esc(T('Výška')) + ' ' + esc(String(r.VYSKA).replace('.', ',')) + ' m</li>');
        if (uredni(p)) rad.push('<li>' + esc(T('Číslo bodu')) + ' <b>' + esc(cislo(p)) + '</b></li>');
        var gu = r.GEODETICKE_UDAJE || r.geodeticke_udaje;
        var h = '<ul>' + rad.join('') + '</ul><div class="hb-akce" style="margin-top:8px;">';
        if (gu && /^https:\/\//.test(gu)) h += '<a class="btn btn-secondary" href="' + esc(gu) + '" target="_blank" rel="noopener" data-a="gu">' + esc(T('Místopis ČÚZK')) + '</a>';
        h += '<button type="button" class="btn btn-secondary" data-a="karta">' + esc(T('Náčrt a karta bodu')) + '</button>';
        if (typeof window.agOpenGeodata === 'function' && uredni(p)) h += '<button type="button" class="btn btn-secondary" data-a="geodata">' + esc(T('Geodetické údaje (ČÚZK)')) + '</button>';
        return h + '</div>';
    }
    function fotka() {
        var box = document.getElementById('ag-hb-foto');
        if (!box || !window.AGPole || !cil) return;
        var inf = AGPole.info(cil.id);
        if (!inf || !inf.foto) return;
        AGPole.foto(inf.foto).then(function (r) {
            var blob = r && (r instanceof Blob ? r : (r.blob || r.b));
            if (!blob || !document.getElementById('ag-hb-foto')) return;
            box.style.display = '';
            box.innerHTML = '<h4>' + esc(T('Fotka z minula')) + '</h4><div class="hb-m" id="ag-hb-az"></div><img alt="" src="' + URL.createObjectURL(blob) + '">';
            box.setAttribute('data-az', inf.az != null ? inf.az : '');
        })['catch'](function (e) { swallow(e, 'foto'); });
    }
    function tik() {
        if (obrazovka !== 'bod' || !cil) return;
        var j = ja(), k = kamJdu();
        var dEl = document.getElementById('ag-hb-d'), mEl = document.getElementById('ag-hb-m'), sEl = document.querySelector('#ag-hb-sip .hb-sip');
        if (!dEl) return;
        if (!j) { dEl.innerHTML = '— <small>m</small>'; if (mEl) mEl.textContent = T('Čekám na GPS…'); return; }
        var d = vzd(j, k), az = azimut(j, k), hd = smer(), acc = presnost();
        dEl.innerHTML = esc(fmt(d, d < 10 ? 1 : 0)) + ' <small>m</small>';
        if (sEl) sEl.style.transform = 'rotate(' + Math.round(hd != null ? az - hd : az) + 'deg)';
        var t = [];
        t.push(hd != null ? T('směr {a}°', { a: Math.round(az) }) : T('azimut {a}° (kompas neběží — šipka ukazuje od severu)', { a: Math.round(az) }));
        if (acc) t.push(T('GPS ±{a} m', { a: fmt(acc) }));
        if (d > 50) t.push(T('pěšky asi {m} min', { m: Math.max(1, Math.round(d / 70)) }));
        if (mEl) mEl.textContent = t.join(' · ');
        var azEl = document.getElementById('ag-hb-az'), fb = document.getElementById('ag-hb-foto');
        if (azEl && fb && fb.getAttribute('data-az') !== '') {
            var faz = +fb.getAttribute('data-az');
            azEl.textContent = hd == null ? T('Fotka míří na {a}°', { a: Math.round(faz) }) : (function () { var dd = ((faz - hd) % 360 + 540) % 360 - 180; return Math.abs(dd) <= 10 ? T('✓ Díváš se jako fotka') : (dd > 0 ? T('Otoč se doprava o {a}°', { a: Math.round(dd) }) : T('Otoč se doleva o {a}°', { a: Math.round(-dd) })); })();
        }
        // přechod fáze sám od sebe (jen v automatice) = překreslit a cuknout
        if (!faze) {
            var cur = document.querySelector('#' + ID + ' .hb-faze button.on');
            var f = fazeTed(d);
            if (cur && cur.getAttribute('data-f') !== f) { vibruj(f === 'misto' ? [30, 60, 30] : 25); kresli(); }
        }
    }

    // ---- akce --------------------------------------------------------------------------------
    function onClick(e) {
        var b = e.target.closest('[data-a]'); if (!b) return;
        var a = b.getAttribute('data-a');
        if (a === 'gu') return;   // odkaz ven — nechat prohlížeč
        if (a === 'vyber') { otevriBod(podleId(b.getAttribute('data-id'))); return; }
        if (a === 'domu') { cil = null; nahradni = null; faze = null; obrazovka = 'domu'; kresliDomu(); return; }
        if (a === 'faze') { var f = b.getAttribute('data-f'); faze = (faze === f) ? null : f; kresli(); return; }
        if (a === 'navest') { navest(cil); return; }
        if (a === 'mapa') { zavri(); try { if (window.map && cil) map.setView([cil.lat, cil.lng], Math.max(map.getZoom(), 18)); } catch (err) { swallow(err, 'mapa'); } return; }
        if (a === 'karta') { var p = cil; zavri(); try { var j = ja(); if (typeof showDetails === 'function') showDetails(p, j ? vzd(j, p) : 0); } catch (err) { swallow(err, 'karta'); } return; }
        if (a === 'geodata') { try { window.agOpenGeodata(cil); } catch (err) { swallow(err, 'geodata'); } return; }
        if (a === 'stav') { nastavStav(b.getAttribute('data-s')); return; }
        if (a === 'dalsi') { dalsi(); return; }
        if (a === 'omerne') { obrazovka = 'omerne'; kresliOmerne(); return; }
        if (a === 'zpet') { obrazovka = cil ? 'bod' : 'domu'; kovStop(); if (cil) kresli(); else kresliDomu(); return; }
        if (a === 'vyberMapa') { vyberVMape(b.getAttribute('data-k')); return; }
        if (a === 'stojim') { var jj = ja(); if (!jj) { toast(T('Čekám na GPS…')); return; } om[b.getAttribute('data-k')] = { lat: jj.lat, lng: jj.lng, txt: T('kde stojím') }; kresliOmerne(); return; }
        if (a === 'spocti') { spocti(); return; }
        if (a === 'hledejPrusecik') { obrazovka = 'bod'; faze = null; kresli(); return; }
        if (a === 'zrusPrusecik') { nahradni = null; om = { a: null, b: null }; uklidVrstvu(); obrazovka = 'bod'; kresli(); return; }
        if (a === 'priprava') { obrazovka = 'priprava'; kresliPripravu(); return; }
        if (a === 'seradit') { seradit(); return; }
        if (a === 'offline') { ulozOffline(); return; }
        if (a === 'spust') { spustObchuzku(); return; }
        if (a === 'pokracuj') { var pl = json(LS_PLAN, null); if (pl) otevriBod(podleId(pl.ids[pl.i])); return; }
        if (a === 'zrusplan') { ls(LS_PLAN, null); kresliDomu(); return; }
        if (a === 'kov') { obrazovka = 'kov'; kresliKov(); return; }
        if (a === 'kovNula') { kovNula(); return; }
    }
    function onInput(e) {
        var t = e.target;
        if (t && t.getAttribute && t.getAttribute('data-om')) { var k = t.getAttribute('data-om'), v = parseFloat(String(t.value).replace(',', '.')); if (om[k]) om[k].d = isFinite(v) ? v : null; else om[k] = { d: isFinite(v) ? v : null }; }
    }
    function navest(p) {
        try {
            var cur = (typeof highlightedPointId !== 'undefined') ? highlightedPointId : null;
            if (cur !== p.id && typeof highlightPoint === 'function') highlightPoint(p);
            toast(T('Cíl: {n} — šipka a vzdálenost jedou.', { n: p.name || cislo(p) }));
        } catch (e) { swallow(e, 'navest'); }
    }
    function nastavStav(s) {
        if (!cil) return;
        var p = cil, pozn = (document.getElementById('ag-hb-poz') || {}).value || '';
        pole(function () {
            var cur = AGPole.stav(p.id), nove = (cur && cur.s === s) ? null : s;
            AGPole.setStav(p.id, nove);
            vibruj(30);
            toast(nove ? ({ ok: T('Bod označen jako nalezený.'), nenalezen: T('Bod označen jako nenalezený.'), znicen: T('Bod označen jako zničený.') })[nove] : T('Stav bodu zrušen.'));
            posliSdileny(p, nove, pozn);
            kresli();
        });
    }
    function otevriBod(p) {
        if (!p) { toast(T('Bod už v okolí není načtený.')); return; }
        cil = p; nahradni = null; faze = null; om = { a: null, b: null }; uklidVrstvu();
        obrazovka = 'bod';
        navest(p);
        pole(function () { kresli(); });
        kresli();
        nactiSdilene([p]).then(function () { if (obrazovka === 'bod') kresli(); });
        start();
    }
    function dalsi() {
        var plan = json(LS_PLAN, null); if (!plan) return;
        if (plan.i + 1 >= plan.ids.length) { ls(LS_PLAN, null); toast(T('Obchůzka hotová.')); cil = null; obrazovka = 'domu'; kresliDomu(); return; }
        plan.i++; ls(LS_PLAN, JSON.stringify(plan));
        otevriBod(podleId(plan.ids[plan.i]));
    }

    // ---- PRŮSEČÍK Z OMĚRNÝCH MĚR --------------------------------------------------------------
    function kresliOmerne() {
        var b = el(); if (!b) return;
        function radek(k, jm) {
            var x = om[k] || {};
            return '<div class="hb-box"><h4>' + esc(T(jm)) + '</h4><div class="hb-om"><span>' + esc(x.lat != null ? T('vybráno: {t}', { t: x.txt || '' }) : T('nevybráno')) + '</span>'
                + '<input type="text" inputmode="decimal" data-om="' + k + '" placeholder="m" value="' + (x.d != null ? esc(fmt(x.d, 2)) : '') + '">'
                + '<div class="btns"><button type="button" class="btn btn-secondary" data-a="vyberMapa" data-k="' + k + '">' + esc(T('Klepnout do mapy')) + '</button>'
                + '<button type="button" class="btn btn-secondary" data-a="stojim" data-k="' + k + '">' + esc(T('Stojím na ní')) + '</button></div></div></div>';
        }
        b.innerHTML = '<h3 class="hb-h">' + esc(T('Průsečík z oměrných')) + '</h3>'
            + '<p class="hb-sub">' + esc(T('Z geodetických údajů nebo náčrtu opiš dvě oměrné míry k pevným věcem (roh domu, sloup, roh plotu). Appka nakreslí dvě kružnice — bod leží na jejich průsečíku.')) + '</p>'
            + radek('a', 'Pevná věc A') + radek('b', 'Pevná věc B')
            + '<div class="hb-akce"><button type="button" class="btn btn-primary" data-a="spocti">' + esc(T('Spočítat průsečík')) + '</button>'
            + '<button type="button" class="btn btn-secondary" data-a="zpet">' + esc(T('‹ Zpět')) + '</button></div>'
            + '<div class="hb-box" id="ag-hb-vysl" style="display:none;"></div>';
        if (nahradni) ukazVysledek();
    }
    function vyberVMape(k) {
        var m = document.getElementById(ID);
        if (!window.map || !map.once) { toast(T('Mapa není k dispozici.')); return; }
        var predtim = null;
        try { if (typeof viewMode !== 'undefined' && viewMode === 'ar') { predtim = viewMode; viewMode = 'map'; if (typeof applyViewMode === 'function') applyViewMode(); } } catch (e) { swallow(e, 'view'); }
        m.style.visibility = 'hidden'; m.style.pointerEvents = 'none';
        var lista = document.createElement('div'); lista.id = 'ag-hb-pick';
        lista.innerHTML = '<span>' + esc(T('Klepni do mapy na pevnou věc {k} (roh domu, sloup…)', { k: k.toUpperCase() })) + '</span><button type="button">' + esc(T('Zrušit')) + '</button>';
        document.body.appendChild(lista);
        function konec() {
            lista.remove(); m.style.visibility = ''; m.style.pointerEvents = '';
            try { if (predtim) { viewMode = predtim; if (typeof applyViewMode === 'function') applyViewMode(); } } catch (e) { swallow(e, 'view2'); }
        }
        function klik(ev) {
            var d = om[k] && om[k].d;
            om[k] = { lat: ev.latlng.lat, lng: ev.latlng.lng, txt: T('bod v mapě'), d: d };
            konec(); kresliOmerne(); kresliVrstvu();
        }
        map.once('click', klik);
        lista.querySelector('button').addEventListener('click', function () { try { map.off('click', klik); } catch (e) { swallow(e, 'off'); } konec(); });
    }
    // průsečík dvou kružnic v rovině; vrací 0–2 řešení
    function prusecik(A, ra, B, rb) {
        var dx = B.x - A.x, dy = B.y - A.y, d = Math.sqrt(dx * dx + dy * dy);
        if (!(d > 0.01)) return { r: [], d: d, duvod: 'stejne' };
        if (d > ra + rb + 0.05) return { r: [], d: d, duvod: 'daleko' };
        if (d < Math.abs(ra - rb) - 0.05) return { r: [], d: d, duvod: 'uvnitr' };
        var a = (ra * ra - rb * rb + d * d) / (2 * d), h2 = ra * ra - a * a, h = h2 > 0 ? Math.sqrt(h2) : 0;
        var mx = A.x + a * dx / d, my = A.y + a * dy / d;
        if (h < 0.005) return { r: [{ x: mx, y: my }], d: d };
        return { r: [{ x: mx + h * dy / d, y: my - h * dx / d }, { x: mx - h * dy / d, y: my + h * dx / d }], d: d };
    }
    function spocti() {
        var A = om.a, B = om.b;
        if (!A || A.lat == null || !B || B.lat == null) { toast(T('Vyber obě pevné věci (mapa nebo „Stojím na ní").')); return; }
        if (!(A.d > 0) || !(B.d > 0)) { toast(T('Zadej obě oměrné míry v metrech.')); return; }
        var o = { lat: A.lat, lng: A.lng }, pa = doRoviny(o, A), pb = doRoviny(o, B);
        var v = prusecik(pa, A.d, pb, B.d);
        if (!v.r.length) {
            toast(v.duvod === 'daleko' ? T('Kružnice se nepotkají — věci jsou od sebe {d} m, míry dohromady méně. Zkontroluj míry nebo vybrané věci.', { d: fmt(v.d, 1) })
                : v.duvod === 'uvnitr' ? T('Jedna kružnice leží uvnitř druhé — zkontroluj míry.') : T('Obě pevné věci jsou na stejném místě.'));
            return;
        }
        // ze dvou řešení to blíž katalogové poloze bodu
        var ref = cil ? doRoviny(o, cil) : null, best = v.r[0];
        if (ref && v.r.length === 2) { var d0 = Math.hypot(v.r[0].x - ref.x, v.r[0].y - ref.y), d1 = Math.hypot(v.r[1].x - ref.x, v.r[1].y - ref.y); if (d1 < d0) best = v.r[1]; }
        var ll = zRoviny(o, best);
        nahradni = { lat: ll.lat, lng: ll.lng, txt: T('průsečík oměrných'), druhe: v.r.length === 2 ? zRoviny(o, best === v.r[0] ? v.r[1] : v.r[0]) : null };
        vibruj(30);
        kresliVrstvu(); ukazVysledek();
    }
    function ukazVysledek() {
        var box = document.getElementById('ag-hb-vysl'); if (!box || !nahradni) return;
        var h = '<div class="hb-vysl">' + esc(T('Bod leží na průsečíku.')) + '</div>';
        if (cil) h += '<div class="hb-m">' + esc(T('Od polohy z katalogu {d} m', { d: fmt(vzd(cil, nahradni), 1) })) + (nahradni.druhe ? ' · ' + esc(T('druhý průsečík je {d} m odsud — vybral jsem ten blíž katalogu', { d: fmt(vzd(nahradni, nahradni.druhe), 1) })) : '') + '</div>';
        var j = ja(); if (j) h += '<div class="hb-m">' + esc(T('Od tebe {d} m', { d: fmt(vzd(j, nahradni), 1) })) + '</div>';
        h += '<div class="hb-akce" style="margin-top:8px;"><button type="button" class="btn btn-primary" data-a="hledejPrusecik">' + esc(T('Hledat na průsečíku')) + '</button>'
            + '<button type="button" class="btn btn-secondary" data-a="zrusPrusecik">' + esc(T('Zrušit průsečík')) + '</button></div>';
        box.innerHTML = h; box.style.display = '';
    }
    function uklidVrstvu() { try { if (vrstva && window.map) map.removeLayer(vrstva); } catch (e) { swallow(e, 'vrstva'); } vrstva = null; }
    function kresliVrstvu() {
        if (!window.L || !window.map) return;
        uklidVrstvu();
        try {
            vrstva = L.layerGroup();
            ['a', 'b'].forEach(function (k) {
                var x = om[k]; if (!x || x.lat == null) return;
                L.circleMarker([x.lat, x.lng], { radius: 6, color: '#fbbf24', weight: 2, fillOpacity: 0.9 }).bindTooltip(k.toUpperCase(), { permanent: true, direction: 'top' }).addTo(vrstva);
                if (x.d > 0) L.circle([x.lat, x.lng], { radius: x.d, color: '#fbbf24', weight: 2, fill: false, dashArray: '6 6' }).addTo(vrstva);
            });
            if (nahradni) {
                L.circleMarker([nahradni.lat, nahradni.lng], { radius: 9, color: '#e0574a', weight: 3, fillColor: '#fff', fillOpacity: 1 }).bindTooltip(T('průsečík'), { permanent: true, direction: 'right' }).addTo(vrstva);
                if (nahradni.druhe) L.circleMarker([nahradni.druhe.lat, nahradni.druhe.lng], { radius: 5, color: '#e0574a', weight: 1, fillOpacity: 0.3 }).addTo(vrstva);
            }
            vrstva.addTo(map);
        } catch (e) { swallow(e, 'kresliVrstvu'); }
    }

    // ---- PŘÍPRAVA ZAKÁZKY -------------------------------------------------------------------
    var _pripr = null;   // [{ p, on }]
    function bodyVyrezu() {
        var a = body().filter(function (p) { return p && !p.hidden && isFinite(p.lat) && isFinite(p.lng); }), b = null;
        try { if (window.map && map.getBounds) b = map.getBounds(); } catch (e) { swallow(e, 'bounds'); }
        if (b) a = a.filter(function (p) { return b.contains([p.lat, p.lng]); });
        else { var j = ja(); if (j) a = a.filter(function (p) { return vzd(j, p) <= 1000; }); }
        return a.slice(0, 60);
    }
    function kresliPripravu() {
        var b = el(); if (!b) return;
        if (!_pripr) {
            _pripr = bodyVyrezu().map(function (p) { return { p: p, on: true }; });
            nactiSdilene(_pripr.map(function (x) { return x.p; })).then(function () {
                if (!_pripr) return;
                _pripr.forEach(function (x) { if (asiZniceny(x.p)) x.on = false; });
                if (obrazovka === 'priprava') kresliPripravu();
            });
            _pripr.forEach(function (x) { if (asiZniceny(x.p)) x.on = false; });
        }
        var n = _pripr.filter(function (x) { return x.on; }).length, pryc = _pripr.filter(function (x) { return asiZniceny(x.p); }).length;
        var h = '<h3 class="hb-h">' + esc(T('Příprava zakázky')) + '</h3>'
            + '<p class="hb-sub">' + esc(T('Body ve výřezu mapy. Zničené (tvoje i nahlášené ostatními) jsou rovnou vyřazené — nemusíš k nim chodit.')) + '</p>'
            + '<div class="hb-box">' + esc(T('Vybráno {n} z {c} bodů', { n: n, c: _pripr.length })) + (pryc ? ' · ' + esc(T('zničených {z}', { z: pryc })) : '') + delkaTrasy() + '</div>'
            + '<div class="hb-akce"><button type="button" class="btn btn-secondary" data-a="seradit">' + esc(T('Seřadit obchůzku')) + '</button>'
            + '<button type="button" class="btn btn-secondary" data-a="offline">' + esc(T('Uložit místopisy offline')) + '</button>'
            + '<button type="button" class="btn btn-primary" data-a="spust"' + (n ? '' : ' disabled') + '>' + esc(T('Spustit obchůzku')) + '</button>'
            + '<button type="button" class="btn btn-secondary" data-a="zpet">' + esc(T('‹ Zpět')) + '</button></div>';
        var j = ja();
        h += '<div class="hb-box" id="ag-hb-pr">' + (_pripr.length ? _pripr.map(function (x, i) {
            return radekBodu({ p: x.p, d: j ? vzd(j, x.p) : null }, '<input type="checkbox" data-pr="' + i + '"' + (x.on ? ' checked' : '') + '>');
        }).join('') : esc(T('Ve výřezu mapy nejsou body. Posuň nebo oddal mapu nad území zakázky a nech body načíst.'))) + '</div>';
        b.innerHTML = h;
        Array.prototype.forEach.call(b.querySelectorAll('input[data-pr]'), function (cb) {
            cb.addEventListener('click', function (e) { e.stopPropagation(); _pripr[+cb.getAttribute('data-pr')].on = cb.checked; kresliPripravu(); });
        });
        // klepnutí na řádek v přípravě nespouští hledání — jen přepne výběr
        Array.prototype.forEach.call(b.querySelectorAll('#ag-hb-pr .hb-li'), function (r) { r.setAttribute('data-a', 'nic'); r.addEventListener('click', function (e) { if (e.target.tagName !== 'INPUT') { var cb = r.querySelector('input'); cb.click(); } }); });
    }
    function delkaTrasy() {
        var sel = (_pripr || []).filter(function (x) { return x.on; }); if (sel.length < 2) return '';
        var s = 0, j = ja(), pred = j || sel[0].p;
        sel.forEach(function (x) { s += vzd(pred, x.p); pred = x.p; });
        return ' · ' + esc(T('trasa asi {d}', { d: s < 1000 ? fmt(s) + ' m' : fmt(s / 1000, 1) + ' km' }));
    }
    // nejbližší soused od mé polohy — na obchůzku pár desítek bodů bohatě stačí
    function seradit() {
        if (!_pripr) return;
        var sel = _pripr.filter(function (x) { return x.on; }), zbytek = _pripr.filter(function (x) { return !x.on; });
        var out = [], pred = ja() || (sel[0] && sel[0].p);
        while (sel.length) {
            var bi = 0, bd = Infinity;
            for (var i = 0; i < sel.length; i++) { var d = vzd(pred, sel[i].p); if (d < bd) { bd = d; bi = i; } }
            pred = sel[bi].p; out.push(sel.splice(bi, 1)[0]);
        }
        _pripr = out.concat(zbytek);
        toast(T('Obchůzka seřazená od nejbližšího bodu.'));
        kresliPripravu();
    }
    function ulozOffline() {
        if (!_pripr) return;
        var url = [];
        _pripr.forEach(function (x) { if (!x.on) return; var g = x.p.rawData && (x.p.rawData.GEODETICKE_UDAJE || x.p.rawData.geodeticke_udaje); if (g && /^https:\/\//.test(g)) url.push(g); });
        if (!('caches' in window)) { toast(T('Tenhle prohlížeč neumí ukládat offline.')); return; }
        if (!url.length) { toast(T('Vybrané body nemají odkaz na místopis — offline jsou jen data bodů a stav od ostatních.')); return; }
        var ok = 0;
        caches.open(CACHE).then(function (c) {
            return Promise.all(url.map(function (u) {
                return fetch(u, { mode: 'no-cors', cache: 'no-store' }).then(function (r) { ok++; return c.put(u, r); })['catch'](function () { /* jeden místopis nevadí */ });
            }));
        }).then(function () { toast(T('Offline uloženo {n} z {c} místopisů.', { n: ok, c: url.length })); })['catch'](function (e) { swallow(e, 'cache'); toast(T('Uložení se nepovedlo.')); });
    }
    function spustObchuzku() {
        var ids = (_pripr || []).filter(function (x) { return x.on; }).map(function (x) { return x.p.id; });
        if (!ids.length) return;
        ls(LS_PLAN, JSON.stringify({ ids: ids, i: 0, t: Date.now() }));
        _pripr = null;
        otevriBod(podleId(ids[0]));
    }

    // ---- HLEDAČ KOVU (pokus) ------------------------------------------------------------------
    var kov = { s: null, nula: null, posl: null, tikV: 0 };
    function kresliKov() {
        var b = el(); if (!b) return;
        var umi = typeof window.Magnetometer === 'function';
        var h = '<h3 class="hb-h">' + esc(T('Hledač kovu (pokus)')) + '</h3>'
            + '<p class="hb-sub">' + esc(T('Magnetometr telefonu zachytí železo (čep, trubku, ochrannou tyč) asi do 20–30 cm. Nenahradí detektor — pomůže na posledním metru.')) + '</p>';
        if (!umi) {
            h += '<div class="hb-box">' + esc(T('Tenhle telefon nebo prohlížeč webové appce magnetometr nepůjčí. Na iPhonu to nejde vůbec; v Chrome na Androidu zapni chrome://flags → „Generic Sensor Extra Classes" a appku znovu otevři.')) + '</div>';
        } else {
            h += '<div class="hb-velke" style="flex-direction:column;align-items:stretch;"><div class="hb-d" id="ag-hb-kd">— <small>µT</small></div><div class="hb-kov"><i id="ag-hb-kb"></i></div>'
                + '<div class="hb-m" id="ag-hb-km">' + esc(T('Drž telefon naplocho kousek nad zemí, mimo auto a plot, a klepni na Vynulovat. Pak pomalu přejížděj nad místem.')) + '</div></div>'
                + '<div class="hb-akce"><button type="button" class="btn btn-primary" data-a="kovNula">' + esc(T('Vynulovat')) + '</button></div>';
        }
        h += '<div class="hb-akce"><button type="button" class="btn btn-secondary" data-a="zpet">' + esc(T('‹ Zpět')) + '</button></div>';
        b.innerHTML = h;
        if (umi) kovStart();
    }
    function kovStart() {
        if (kov.s) return;
        try {
            var s = new window.Magnetometer({ frequency: 20 });
            s.addEventListener('reading', function () {
                var v = Math.sqrt(s.x * s.x + s.y * s.y + s.z * s.z);
                kov.posl = v; if (kov.nula == null) kov.nula = v;
                var d = Math.abs(v - kov.nula), dEl = document.getElementById('ag-hb-kd'), bEl = document.getElementById('ag-hb-kb');
                if (dEl) dEl.innerHTML = esc(fmt(d, 1)) + ' <small>µT ' + esc(T('nad nulou')) + '</small>';
                if (bEl) bEl.style.width = Math.min(100, d / 40 * 100) + '%';
                var t = Date.now();
                if (d > 12 && t - kov.tikV > 350) { kov.tikV = t; vibruj(d > 30 ? 60 : 20); }
            });
            s.addEventListener('error', function (ev) {
                var m = document.getElementById('ag-hb-km');
                if (m) m.textContent = (ev.error && ev.error.name === 'NotAllowedError') ? T('Prohlížeč přístup k magnetometru nepovolil.') : T('Magnetometr se nepodařilo spustit.');
                kovStop();
            });
            s.start(); kov.s = s;
        } catch (e) { swallow(e, 'kov'); var m = document.getElementById('ag-hb-km'); if (m) m.textContent = T('Magnetometr se nepodařilo spustit.'); }
    }
    function kovNula() { if (kov.posl != null) { kov.nula = kov.posl; toast(T('Vynulováno.')); } }
    function kovStop() { try { if (kov.s) kov.s.stop(); } catch (e) { swallow(e, 'kovStop'); } kov.s = null; kov.nula = null; }

    // ---- veřejné ------------------------------------------------------------------------------
    function open(pt) {
        var m = okno();
        m.style.display = 'flex';
        if (pt && pt.id) { otevriBod(pt); return; }
        if (cil && obrazovka === 'bod') { kresli(); start(); return; }
        obrazovka = 'domu'; kresliDomu(); start();
    }
    function zavri() { var m = document.getElementById(ID); if (m) m.style.display = 'none'; stop(); }

    window.agOpenHledani = open;
    window.AGHledani = {
        open: open, close: zavri, klic: klic, prusecik: prusecik, fazeTed: fazeTed,
        cil: function () { return cil; }, nahradni: function () { return nahradni; }
    };
})();
