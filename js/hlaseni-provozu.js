// ===== QTRIG — HLÁŠENÍ PROVOZU (ODPOJITELNÁ vrstva) ===========================
// PROBLÉM (14. 11. 2026, vlastník): „nevidím, že by appku někdo zapnul — přitom mi
// člověk napsal, že ji používá, a vím o dalších dvou." Grafy v konzoli vlastníka
// stály jen na záznamech užívání (js/ucty.js usageLog), a ty vznikají JEN ve
// firemním režimu a na server odcházejí jen s přihlášením do firmy. Kdo appku
// používal sám za sebe, byl pro konzoli neviditelný.
//
// ŘEŠENÍ: 1× denně (při prvním spuštění dne, když je signál) pošle appka na
// POST /alive jen tohle:
//   dev    náhodný kód zařízení (vyrobený tady, NEodvozený z telefonu)
//   ver    verze appky (v426…)
//   tarif  'pro' / 'zaklad'
//   lang   jazyk appky
//   os     systém (iOS 18.1 PWA, Android 15…)
//   ucet   kód účtu, je-li člověk přihlášený (aby mu vlastník mohl dát Pro)
//   nastroje  { klíč nástroje: kolikrát otevřen } od posledního hlášení (23. 12. 2026,
//          vlastník: „chci vědět, co lidi v appce používají") — jen klíč a počet, nic
//          o tom, co v nástroji dělali. Počítá se klepnutí na dlaždici nebo řádek nástroje,
//          otevření odloženého nástroje (js/lazy-tools.js) a stránky Jednoduchého režimu (jr:…).
// Žádná poloha, body, jméno ani obsah. Server drží jeden řádek na zařízení a den.
//
// VYPNUTÍ: Nastavení → Účet a aplikace → Soukromí → „Hlášení provozu". ROZHODNUTÍ VLASTNÍKA: kdo si
// hlášení vypne, nemá Pro (js/licence.js jePro() se ptá AGHlaseni.vypnuto()) —
// vlastník ho pak nevidí a Pro mu nemůže dát ani ověřit. Přepínač na to PŘED
// vypnutím upozorní (a řekne, jestli Pro právě ztrácí, nebo ho nebude moct dostat).
// Vlastník appky (konzole) Pro neztrácí nikdy.
//
// Odstranění: smaž tenhle soubor + řádek v index.html (a přegeneruj sw.js);
// js/licence.js bez AGHlaseni bere hlášení jako zapnuté.
// ================================================================================
(function () {
    'use strict';
    if (window.__agHlaseniInit) return;
    window.__agHlaseniInit = true;

    var LS_VYP = 'agHlaseni_v1';        // '0' = vypnuto (čte i js/licence.js, proto jednoduchý klíč)
    var LS_DEV = 'agHlaseniDev_v1';     // náhodný kód zařízení
    var LS_DEN = 'agHlaseniDen_v1';     // den posledního úspěšného hlášení (YYYY-MM-DD)
    var LS_NAS = 'agHlaseniNastroje_v1'; // { klíč: počet } otevřených nástrojů od posledního hlášení
    var API_FALLBACK = 'https://ar-geodet-api.ar-geodet.workers.dev';

    function swallow(e, kde) { try { if (window.AG && AG.swallow) AG.swallow(e, 'hlaseni-provozu:' + kde); } catch (e2) { /* nic */ } }
    function T(cs, o) { var v = cs; try { if (window.AGJazyk) v = AGJazyk.t(cs); } catch (e) { v = cs; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { swallow(e, 'ls'); } return null; }

    function vypnuto() { return ls(LS_VYP) === '0'; }
    function dnes() { return new Date().toISOString().slice(0, 10); }
    function kodZarizeni() {
        var d = ls(LS_DEV);
        if (d && /^[a-z0-9]{12,40}$/.test(d)) return d;
        var b = '';
        try {
            var a = new Uint8Array(12); crypto.getRandomValues(a);
            for (var i = 0; i < a.length; i++) b += (a[i] % 36).toString(36);
        } catch (e) { for (var j = 0; j < 16; j++) b += Math.floor(Math.random() * 36).toString(36); }
        d = 'z' + b;
        ls(LS_DEV, d);
        return d;
    }
    // CESTA NOVÁČKA (v448): z nových telefonů kolik lidí uvidí hranici pozemku a kolik se vrátí do týdne.
    // Jen tři počítadla bez údajů navíc, každé z telefonu nejvýš jednou; telefony z doby před v448 se nepočítají.
    var LS_CESTA = 'agCesta_v1';
    if (!ls(LS_CESTA)) ls(LS_CESTA, JSON.stringify(ls(LS_DEV) ? { konec: 1 } : {}));   // nový = ještě nemá kód zařízení
    function cesta() {
        var c = null; try { c = JSON.parse(ls(LS_CESTA) || 'null'); } catch (e) { c = null; }
        if (!c || c.konec) return true;
        var zmena = false;
        if (!c.od) { c.od = Date.now(); zmena = true; nastroj('z:f1-start'); }
        var dny = (Date.now() - c.od) / 864e5;
        if (!c.h && videl()) { c.h = 1; zmena = true; nastroj('z:f2-hranice'); }
        if (!c.n && dny <= 7 && new Date(c.od).toDateString() !== new Date().toDateString()) { c.n = 1; zmena = true; nastroj('z:f3-navrat'); }
        if ((c.h && c.n) || dny > 8) { c.konec = 1; zmena = true; }
        if (zmena) ls(LS_CESTA, JSON.stringify(c));
        return !!c.konec;
    }
    function videl() {
        try {
            if (window.AGPozemek && AGPozemek.parcely().length) return true;
            if (viewMode !== 'map' && window.AGParcely && AGParcely.arZap() && AGParcely.tady()) return true;
            return !!(viewMode !== 'ar' && visSettings.showKatastr && map.getZoom() >= 16);
        } catch (e) { return false; }
    }
    var _tc = setInterval(function () { if (document.body.classList.contains('app-started') && cesta()) clearInterval(_tc); }, 5000);

    // čitelná podoba pro člověka (do Nastavení, ať ji může nadiktovat vlastníkovi)
    function kodCitelny() { var d = kodZarizeni().slice(1, 9).toUpperCase(); return d.slice(0, 4) + '-' + d.slice(4); }

    function verze() {
        try {
            var l = document.querySelector('link[rel="stylesheet"][href*="css/style.css?v="]');
            var m = l && (l.getAttribute('href') || '').match(/\?v=(\d+)/);
            if (m) return 'v' + m[1];
        } catch (e) { swallow(e, 'verze'); }
        return '';
    }
    function system() {
        var ua = String(navigator.userAgent || ''), d;
        var i = /iPhone OS (\d+)_(\d+)/.exec(ua), a = /Android ([\d.]+)/.exec(ua);
        d = i ? ('iOS ' + i[1] + '.' + i[2]) : a ? ('Android ' + a[1]) : (/Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'jiny');
        try { if (window.matchMedia && matchMedia('(display-mode: standalone)').matches) d += ' PWA'; } catch (e) { swallow(e, 'pwa'); }
        return d;
    }
    function api() {
        try { var f = window.AGUcty && AGUcty.getFirm && AGUcty.getFirm(); if (f && f.api) return f.api; } catch (e) { swallow(e, 'api'); }
        try { if (window.AGUcty && AGUcty.DEFAULT_API) return AGUcty.DEFAULT_API; } catch (e) { swallow(e, 'api2'); }
        return API_FALLBACK;
    }
    function ucet() {
        try { var u = window.AGUcty && AGUcty.ucet && AGUcty.ucet(); if (u && u.code) return String(u.code); } catch (e) { swallow(e, 'ucet'); }
        return null;
    }

    // ---- počty otevřených nástrojů ---------------------------------------------------
    var _posl = { k: '', t: 0 };
    function nastroj(k) {
        try {
            k = String(k || '').replace(/[^\w:.\-]/g, '').slice(0, 40);
            if (!k || vypnuto()) return;
            var ted = Date.now();
            if (_posl.k === k && ted - _posl.t < 1500) return;   // klepnutí na dlaždici + otevření téhož = jednou
            _posl = { k: k, t: ted };
            var o = {}; try { o = JSON.parse(ls(LS_NAS) || '{}') || {}; } catch (e) { o = {}; }
            if (!o[k] && Object.keys(o).length >= 80) return;
            o[k] = Math.min(999, (o[k] || 0) + 1);
            ls(LS_NAS, JSON.stringify(o));
        } catch (e) { swallow(e, 'nastroj'); }
    }
    function klicDlazdice(el) {
        var k = el.getAttribute('data-tool') || el.getAttribute('data-k');
        if (k) return k;
        var m = /^\s*([A-Za-z_$][\w$]*)\s*\(/.exec(el.getAttribute('onclick') || '');
        return m ? m[1] : '';
    }
    document.addEventListener('click', function (e) {
        try {
            var el = e.target && e.target.closest && e.target.closest('.tool-tile, .ag-uk-i[data-k], .ag-uk-sub-i[data-k]');
            if (el) nastroj(klicDlazdice(el));
        } catch (err) { swallow(err, 'klik'); }
    }, true);

    var _bezi = false;
    // AUTOMATICKÝ PROHLÍŽEČ (testy v CI, Playwright: navigator.webdriver) NIC NEHLÁSÍ — jinak by
    // každý běh testů přidal do grafů vlastníka „zařízení", která nikdo nedrží v ruce.
    // Test samotného hlášení si to povolí klíčem agHlaseniTest_v1.
    function automat() { try { return navigator.webdriver === true && localStorage.getItem('agHlaseniTest_v1') !== '1'; } catch (e) { return false; } }
    function nahlas(vynutit) {
        if (vypnuto() || _bezi || automat()) return;
        if (!vynutit && ls(LS_DEN) === dnes()) return;
        if (navigator.onLine === false) return;
        _bezi = true;
        var telo = {
            dev: kodZarizeni(), ver: verze(),
            tarif: (window.AGLic && AGLic.isPro && AGLic.isPro()) ? 'pro' : 'zaklad',
            lang: (function () { try { return (window.AGJazyk && AGJazyk.get && AGJazyk.get()) || 'cs'; } catch (e) { return 'cs'; } })(),
            os: system(), ucet: ucet()
        };
        var poslane = null;
        try { poslane = JSON.parse(ls(LS_NAS) || 'null'); } catch (e) { poslane = null; }
        if (poslane && Object.keys(poslane).length) telo.nastroje = poslane;
        try {
            fetch(api() + '/alive', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(telo), cache: 'no-store', keepalive: true })
                .then(function (r) {
                    if (!(r && r.ok)) return;
                    ls(LS_DEN, dnes());
                    // odečíst jen to, co odešlo — co se mezitím otevřelo, zůstane na příště
                    if (poslane) {
                        var o = {}; try { o = JSON.parse(ls(LS_NAS) || '{}') || {}; } catch (e) { o = {}; }
                        Object.keys(poslane).forEach(function (k) { o[k] = (o[k] || 0) - poslane[k]; if (!(o[k] > 0)) delete o[k]; });
                        ls(LS_NAS, Object.keys(o).length ? JSON.stringify(o) : null);
                    }
                })
                .catch(function () { /* bez signálu — zkusí se příště */ })
                .then(function () { _bezi = false; });
        } catch (e) { _bezi = false; swallow(e, 'fetch'); }
    }

    function zmenaPro() { try { window.dispatchEvent(new CustomEvent('aglic:zmena', { detail: window.AGLic && AGLic.stav ? AGLic.stav() : {} })); } catch (e) { swallow(e, 'zmena'); } }

    // ---- přepínač v Nastavení → Soukromí ------------------------------------------
    function popisek() {
        return '<span class="st-lab">' + T('Hlášení provozu') + '<small>'
            + T('Jednou denně pošle jen náhodný kód zařízení, verzi appky, Základ/Pro, jazyk, systém a které nástroje kolikrát otevřel — žádnou polohu, body ani jméno. Bez něj nejde mít Pro.')
            + ' ' + T('Kód zařízení:') + ' <b id="ag-hl-kod">' + kodCitelny() + '</b></small></span>';
    }
    // Nastavení → Účet a aplikace, nová sekce „Soukromí" nad „Aplikace"
    function vlozPrepinac() {
        if (document.getElementById('ag-hl-row')) return true;
        var tab = document.getElementById('tab-ucet');
        if (!tab) return false;
        var kotva = null;
        Array.prototype.forEach.call(tab.querySelectorAll('.set-h'), function (h) { if (!kotva && /Aplikace|App/i.test(h.textContent)) kotva = h; });
        var nad = document.createElement('div');
        nad.className = 'set-h'; nad.id = 'ag-hl-h'; nad.textContent = T('Soukromí');
        var div = document.createElement('div');
        div.className = 'st-row'; div.id = 'ag-hl-row';
        div.setAttribute('data-ns-keep', '');   // krátké nastavení (js/nastaveni-hledani.js) ho nesmí schovat
        div.innerHTML = popisek() + '<label class="st-sw"><input type="checkbox" id="ag-hl-switch"><span class="st-sw-face"></span></label>';
        if (kotva) { tab.insertBefore(nad, kotva); tab.insertBefore(div, kotva); }
        else { tab.appendChild(nad); tab.appendChild(div); }
        var cb = div.querySelector('#ag-hl-switch');
        cb.checked = !vypnuto();
        cb.addEventListener('change', function () {
            if (cb.checked) { zapni(); return; }
            cb.checked = true;          // dokud nepotvrdí, zůstává zapnuto
            potvrdVypnuti().then(function (ano) {
                if (!ano) return;
                vypni();
                cb.checked = false;
            });
        });
        return true;
    }
    function maProTed() {
        // Pro, které by vypnutím zmizelo (vlastník appky ho neztrácí, viz js/licence.js)
        try { var s = window.AGLic && AGLic.stav && AGLic.stav(); return !!(s && s.pro && s.zdroj !== 'vlastnik'); } catch (e) { return false; }
    }
    function potvrdVypnuti() {
        var maPro = maProTed();
        var msg = maPro
            ? T('<b>Přijdeš o verzi Pro.</b> Pro platí jen se zapnutým hlášením — bez něj tě autor appky nevidí a nemůže ti Pro ověřit. Zámky Pro se vrátí hned po vypnutí; po zapnutí se Pro zase obnoví.')
            : T('<b>Nebudeš moct dostat verzi Pro.</b> Pro jde mít jen se zapnutým hlášením — bez něj tě autor appky nevidí, takže ti Pro nemůže dát ani ověřit.');
        msg += '<br><br>' + T('Hlášení posílá jen náhodný kód zařízení, verzi appky, Základ/Pro, jazyk, systém a které nástroje kolikrát otevřel — žádnou polohu, body ani jméno.');
        var o = { title: T('Vypnout hlášení provozu?'), message: msg, okText: maPro ? T('Vypnout a přijít o Pro') : T('Vypnout'), cancelText: T('Nechat zapnuté'), danger: true };
        try { if (typeof window.agAsk === 'function') return Promise.resolve(window.agAsk(msg, o)); } catch (e) { swallow(e, 'ask'); }
        return Promise.resolve(window.confirm(msg.replace(/<[^>]+>/g, '')));
    }
    function vypni() {
        var predtim = window.AGLic && AGLic.isPro && AGLic.isPro();
        ls(LS_VYP, '0');
        ls(LS_NAS, null);   // vypnuto = nic nepočítat a nic neposlat
        if (predtim) zmenaPro();
        try { if (typeof quickToast === 'function') quickToast(T('Hlášení provozu vypnuto.')); } catch (e) { swallow(e, 'toast'); }
    }
    function zapni() {
        var predtim = window.AGLic && AGLic.isPro && AGLic.isPro();
        ls(LS_VYP, null);
        if (!predtim && window.AGLic && AGLic.isPro()) zmenaPro();
        nahlas(true);
        try { if (typeof quickToast === 'function') quickToast(T('Hlášení provozu zapnuto.')); } catch (e) { swallow(e, 'toast'); }
    }

    function start() {
        if (!vlozPrepinac()) setTimeout(vlozPrepinac, 3000);
        setTimeout(function () { nahlas(false); }, 4000);   // až po startu, ať nebrzdí první obraz
    }
    window.addEventListener('online', function () { setTimeout(function () { nahlas(false); }, 2000); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') nahlas(false); });   // přes půlnoc otevřená appka

    window.AGHlaseni = { vypnuto: vypnuto, nahlas: nahlas, kod: kodCitelny, zarizeni: kodZarizeni, nastroj: nastroj,
        pocty: function () { try { return JSON.parse(ls(LS_NAS) || '{}') || {}; } catch (e) { return {}; } } };
    if (document.body && document.body.classList.contains('app-started')) start();
    else window.addEventListener('ag:app-started', start, { once: true });
})();
