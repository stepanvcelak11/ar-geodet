// ===== QTRIG — HODINKY GARMIN: propojení a cíl navigace z mobilu (ag/lazy) =================
// (v450, uživatel: „dát do nastavení možnost propojit si to s Garmin hodinkami, aby fungoval mobil
//  s hodinkami navzájem a ta navigace s těma vibracema")
//
// PROČ PŘES INTERNET: webová appka se k hodinkám po Bluetooth nedostane (tu linku drží Garmin Connect
// a doprovodná aplikace musí být nativní). Jde to proto oklikou:
//     mobil ──HTTPS──▶ náš server ◀──makeWebRequest (přes Garmin Connect)── hodinky (garmin/hodinky)
// PÁROVÁNÍ: šestimístný kód ukážou HODINKY a opíše se sem — hodinky nemají klávesnici.
// CÍL: jakmile je v mobilu bod zvolený k navádění („Doveď mě" i „V kapse"), pošle se na server jen
// ten jeden bod (číslo + souřadnice) a počty vibrací z Navigace v kapse; po zrušení navádění se smaže.
// Hodinky se ptají samy každých pár vteřin a vedou podle vlastní GPS, i když signál mezitím zmizí.
// Vyžaduje účet s Pro (server /watch/*). Server: cloud/worker.js, /watch/claim a /watch/target.
// Odstranění: smaž js/hodinky.js + <script> a řádek #set-hodinky v index.html + záznam v js/zaklad.js;
// python scripts/gen_sw_assets.py --bump.
// ==========================================================================================
(function () {
    'use strict';
    if (window.AGHodinky) return;
    var ID = 'ag-hodinky', KEY = 'agHodinky_v1', STYLE_ID = 'ag-hodinky-style';
    function swallow(e, kde) { try { window.AG && AG.swallow && AG.swallow(e, 'hodinky:' + kde); } catch (e2) { /* nic */ } }
    function T(cs, o) { var v = cs; try { if (window.AGJazyk) v = AGJazyk.t(cs); } catch (e) { v = cs; } return o ? String(v).replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
    function toast(t) { try { if (typeof quickToast === 'function') quickToast(t); } catch (e) { swallow(e, 'toast'); } }

    var st = {}; try { st = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { st = {}; }
    function uloz() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { swallow(e, 'uloz'); } }
    function ucet() { var u = window.AGUcty; return (u && typeof u.cloudFetch === 'function') ? u : null; }
    function prihlasen() { var u = ucet(); try { return !!(u && u.currentUser && u.currentUser()); } catch (e) { return false; } }
    function zakazka() { try { if (window.AGCloudSync) return AGCloudSync.jobKey(); } catch (e) { swallow(e, 'zakazka'); } return 'default'; }

    // ---- cíl do hodinek ---------------------------------------------------------------------------
    var poslany = null, chyba = 0;
    function cil(pt) {
        var u = ucet(); if (!st.job || !u) return Promise.resolve(false);
        if (!pt) {
            if (!poslany) return Promise.resolve(true);
            poslany = null;
            return u.cloudFetch('/watch/target', { method: 'POST', body: { stop: true } }).then(function (r) { return !!(r && r.ok); }, function (e) { swallow(e, 'stop'); return false; });
        }
        var n = null; try { n = window.AGKapsa ? AGKapsa.nastaveni() : JSON.parse(localStorage.getItem('agKapsa_v1') || 'null'); } catch (e) { n = null; }
        var otisk = pt.id + '|' + pt.lat + '|' + pt.lng + '|' + JSON.stringify(n && [n.stav, n.interval, n.blizko]);
        if (poslany === otisk) return Promise.resolve(true);
        poslany = otisk;
        var s = (n && n.stav) || {}, vib = function (k, d) { return s[k] ? s[k].n : d; };
        return u.cloudFetch('/watch/target', { method: 'POST', body: {
            c: String(pt.name || 'Bod'), la: +pt.lat, lo: +pt.lng, k: pt.kod || '',
            v: { p: vib('pryc', 1), s: vib('sikmo', 2), r: vib('primo', 3), i: (n && n.interval) || (n ? 60 : 5), b: (n && n.blizko) || 10 }
        } }).then(function (r) {
            if (r && r.ok) { chyba = 0; toast(T('Bod {n} odeslán do hodinek', { n: pt.name || '' })); return true; }
            poslany = null; chyba = Date.now();
            return false;
        }, function (e) { poslany = null; chyba = Date.now(); swallow(e, 'cil'); return false; });
    }
    function najdi(id) {
        var a = (typeof arPoints !== 'undefined' && arPoints) || [], i;
        for (i = 0; i < a.length; i++) if (a[i] && a[i].id === id) return a[i];
        return null;
    }
    // hlídá, ke kterému bodu se zrovna jde (volba vzniká na víc místech: karta, mapa, seznam)
    function hlidej() {
        try {
            if (!st.job || !navigator.onLine || (chyba && Date.now() - chyba < 60000)) return;
            var id = (typeof highlightedPointId !== 'undefined') ? highlightedPointId : null, p = id != null ? najdi(id) : null;
            if (p) cil(p); else if (id == null && poslany) cil(null);
        } catch (e) { swallow(e, 'hlidej'); }
    }
    var _t = null;
    function zapni() { if (!_t && st.job) _t = setInterval(hlidej, 3000); }

    // ---- okno -------------------------------------------------------------------------------------
    function injectStyles() {
        if (document.getElementById(STYLE_ID)) return;
        var s = document.createElement('style'), I = '#' + ID; s.id = STYLE_ID;
        s.textContent = [
            I + ' .modal-content{max-width:520px;}',
            I + ' h3{margin:0 0 6px;padding-right:44px;color:var(--accent);}',
            I + ' p,' + I + ' li{font-size:calc(14px * var(--ag-font-scale,1));line-height:1.45;color:var(--text-muted);}' + I + ' p{margin:0 0 12px;}' + I + ' ol{margin:0 0 14px;padding-left:22px;}' + I + ' li{margin:0 0 6px;}' + I + ' li b{color:var(--text-main,inherit);}',
            I + ' input[type=text]{text-align:center;font:700 calc(28px * var(--ag-font-scale,1))/1.2 var(--font-mono,ui-monospace,monospace);letter-spacing:.18em;text-transform:uppercase;margin:4px 0 10px;}',
            I + ' .hg-st{min-height:22px;margin:10px 0 0;font-weight:600;color:var(--text-main,inherit);}',
            I + ' .hg-ok{padding:12px;border-radius:12px;border:1px solid var(--glass-border);background:var(--surface-2,rgba(127,127,127,.1));color:var(--text-main,inherit);}'
        ].join('\n');
        document.head.appendChild(s);
    }
    function stav(t) { var x = document.getElementById('ag-hodinky-st'); if (x) x.textContent = t || ''; }
    function kresli() {
        var b = document.getElementById(ID + '-body'); if (!b) return;
        var h = '<h3>' + esc(T('Hodinky Garmin')) + '</h3>';
        if (st.job) {
            h += '<p class="hg-ok">' + esc(T('Hodinky jsou propojené.')) + ' ' + esc(T('Zakázka: {z}', { z: st.job })) + '</p>'
                + '<p>' + esc(T('Dej u bodu Doveď mě nebo V kapse. Bod naskočí na hodinkách do půl minuty a hodinky tě povedou vibracemi: 1× jdeš pryč, 2× šikmo, 3× přímo k bodu.')) + '</p>'
                + '<button type="button" class="btn btn-secondary" data-a="zkus">' + esc(T('Zjistit, jestli hodinky odpovídají')) + '</button>'
                + '<button type="button" class="btn btn-secondary" data-a="odpoj">' + esc(T('Odpojit hodinky')) + '</button>';
        } else if (!prihlasen()) {
            h += '<p>' + esc(T('Nejdřív se přihlas k účtu. Bez něj server nepozná, které hodinky patří k tobě.')) + '</p>';
        } else {
            h += '<ol><li>' + esc(T('Na hodinkách otevři QTRIG, dlouze podrž tlačítko nahoru a vyber Synchronizovat s mobilem.')) + '</li><li>' + esc(T('Hodinky ukážou šestimístný kód. Opiš ho sem.')) + '</li></ol>'
                + '<input type="text" id="ag-hodinky-kod" aria-label="' + esc(T('Kód z hodinek')) + '" inputmode="text" autocomplete="off" autocapitalize="characters" maxlength="7" placeholder="ABC234">'
                + '<button type="button" class="btn btn-primary" data-a="paruj">' + esc(T('Propojit hodinky')) + '</button>'
                + '<p style="margin-top:14px">' + esc(T('Aplikace do hodinek je zatím zkušební a do hodinek se nahrává z počítače. Není v obchodě Garmin.')) + '</p>';
        }
        h += '<p class="hg-st" id="ag-hodinky-st" role="status"></p>'
            + '<p style="margin-top:12px">' + esc(T('Bod, ke kterému jdeš, jde do hodinek přes náš server. Po ukončení navádění se tam smaže.')) + '</p>';
        b.innerHTML = h;
    }
    function hlaska(r) {
        var s = r ? r.status : 0;
        return s === 404 ? T('Kód neplatí. Nech si na hodinkách ukázat nový.')
            : s === 409 ? T('Tenhle kód už byl použitý.')
            : s === 401 ? T('Nejdřív se přihlas k účtu.')
            : s === 402 ? T('Hodinky jsou ve verzi Pro. Pro ti zapneme zdarma, stačí si o něj říct v Nastavení → Účet a aplikace.')
            : T('Nepovedlo se to ({s}). Zkus to za chvíli znovu.', { s: s });
    }
    function onClick(e) {
        var t = e.target.closest && e.target.closest('[data-a]'); if (!t) return;
        var a = t.getAttribute('data-a'), u = ucet();
        if (a === 'paruj') {
            var p = document.getElementById('ag-hodinky-kod'), kod = String(p.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (kod.length !== 6) { stav(T('Kód má šest znaků.')); p.focus(); return; }
            if (!u) return;
            t.disabled = true; stav(T('Propojuji…'));
            var job = zakazka();
            u.cloudFetch('/watch/claim', { method: 'POST', body: { code: kod, job: job } }).then(function (r) {
                t.disabled = false;
                if (r && r.ok) { st = { job: job, od: Date.now() }; uloz(); zapni(); kresli(); stav(T('Hotovo, na hodinkách to naskočí do pár vteřin.')); hlidej(); }
                else stav(hlaska(r));
            }, function (er) { t.disabled = false; swallow(er, 'claim'); stav(T('Server neodpovídá.')); });
        } else if (a === 'odpoj') {
            cil(null); st = {}; uloz(); if (_t) { clearInterval(_t); _t = null; } kresli();
            stav(T('Odpojeno v mobilu. Na hodinkách párování zmizí, až je propojíš s jiným účtem.'));
        } else if (a === 'zkus') {
            if (!u) return;
            stav(T('Ptám se…'));
            u.cloudFetch('/watch/target').then(function (r) {
                if (!r || !r.ok) { stav(hlaska(r)); return; }
                var d = r.data || {};
                stav(!d.t ? T('Teď k žádnému bodu nejdeš. Vyber bod, dej Doveď mě a zkus to znovu.')
                    : d.seen ? T('Hodinky si bod {n} vyzvedly.', { n: d.t.c }) : T('Bod {n} čeká na serveru, hodinky si pro něj ještě nepřišly. Mají zapnutou aplikaci QTRIG a jsou u telefonu?', { n: d.t.c }));
            }, function (er) { swallow(er, 'zkus'); stav(T('Server neodpovídá.')); });
        }
    }
    function otevri() {
        injectStyles();
        var m = document.getElementById(ID);
        if (!m) {
            m = document.createElement('div'); m.className = 'modal-overlay'; m.id = ID;
            m.innerHTML = '<div class="modal-content"><div class="modal-body" id="' + ID + '-body"></div></div>';
            m.addEventListener('click', onClick);
            document.body.appendChild(m);
        }
        kresli();
        m.style.zIndex = '100002'; m.style.display = 'flex';
    }

    window.AGHodinky = { otevri: otevri, cil: cil, propojeno: function () { return !!st.job; }, _test: { hlidej: hlidej } };
    zapni();
})();
