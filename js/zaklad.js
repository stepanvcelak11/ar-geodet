// ===== QTRIG — ZÁKLAD: osekaná appka pro vydání (v444) ============================
// Uživatel 23. 12. 2026: „Ta aplikace je přehod na spoustu věcí, je to složité a zahlcující —
// brutálně osekat. Nechat přidávání bodů, seznam bodů, nastavení, mapu s katastrem, můj styl
// mapy, vrstvy (ortofoto), bod v AR, v mapě a ve splitu. Po vydání budeme vracet, co lidi
// budou chtít." Tvůj (Claudův) návrh Hledání bodu dát stranou.
//
// JAK TO FUNGUJE — NIC SE NEMAŽE:
//   • ODLOŽENÉ MODULY (ag/lazy v index.html) mimo seznam MODULY níž se vůbec nestáhnou.
//     Jde to přes existující vypínač modulů (js/priznaky.js → AGFlags.off), takže všechno, co
//     na vypnutý modul čeká přes AGLazy.need, dostane callback a appka nepadá.
//   • NÁSTROJE z registru (js/tools-registry.js) a z odložených nástrojů (js/lazy-tools.js)
//     se nezaregistrují; tlačítko Nástroje v pravém sloupci zmizí.
//   • Tlačítka, která vedou do schovaných věcí (karta bodu, Mé body, Nový bod, menu Více,
//     panel Mapa a vrstvy), schová CSS třída html.ag-zaklad.
//
// JAK VRÁTIT NÁSTROJ (až o něj někdo požádá):
//   1) přidej jeho soubor do MODULY (a jeho id z registru do NASTROJE),
//   2) když má tlačítko v SKRYT, smaž odtamtud řádek,
//   3) když vracíš první nástroj, smaž ze SKRYT i '#dock-nastroje-btn'.
//   Vlastník appky si umí přepnout celou plnou verzi: menu Více → „Plná verze (vlastník)".
//   Ta je uložená jen v jeho telefonu (localStorage agPlnaVerze_v1) a testy v CI ji používají,
//   aby hlídaly i schované nástroje, které se budou vracet.
//
// Odpojitelné: smaž tento soubor a řádek <script src="js/zaklad.js"> v index.html → plná appka.
// ================================================================================
(function () {
    'use strict';
    if (window.AGZaklad) return;
    var LS_PLNA = 'agPlnaVerze_v1';
    // Adresa, se kterou se appka otevřela: moduly si parametry hned mažou, ale přechod na ./pro/ (js/ucty.js) je musí předat dál.
    try { window.__agAdresa = location.search || ''; } catch (e) { window.__agAdresa = ''; }

    // Odložené moduly, které ZŮSTÁVAJÍ. Všechno ostatní z ag/lazy se nestáhne.
    var MODULY = [
        // body: karta, fotky a popisy, seznam, export / import, záloha
        'karta-bodu-plus.js', 'kalkulacka.js', 'vlastni-pole.js', 'sdilet-soubor.js', 'export.js', 'kml-export.js',
        'dxf-export.js', 'csv-validate.js', 'zaloha.js', 'zaloha-ucet.js', 'cuzk-geodata.js', 'nacrt-na-mapu.js',
        'fotky-export.js', 'nez-odjedes.js', 'nahlasit-bod.js', // v452: fotky podle čísel bodů, Než odjedeš, hlášení zničeného bodu
        'oprava-bodu.js',                                       // v448: přepočet bodů uložených starší verzí
        'mezniky.js',                                           // v462: mezníky z katastru, hledání pásmem, přesnost hranice slovy
        'muj-pozemek.js',                                       // v448: Můj pozemek, Hranice v kameře, najít geodeta
        'novy-bod.js', 'zmerit-presneji.js', 'host-zaloha.js',   // v448: Nový bod na jedno klepnutí, měření 3× s odstupem, nabídka účtu
        // dohledání bodu: cíl navigace na hraně displeje, kruh nejistoty, úřední body v cizině
        'kos.js',                                               // v451: smazané body a zakázky jdou 30 dní vrátit
        'navigace-kapsa.js', 'hodinky.js',                      // v450: navigace v kapse, cíl do hodinek Garmin
        'cil-navigace.js', 'nejistota.js', 'body-sk.js', 'body-svet.js',
        // mapa: tvůj styl, panel Mapa a vrstvy, katastr a parcely, ortofoto mimo ČR, popisky, offline
        'mapa-teren.js',                                        // v450: značky prudkých svahů, srázů, skal, lomů, dolů a jeskyní
        'mapa-styl.js', 'mapa-vektor.js', 'mapa-data.js', 'mapa-parcely.js', 'mapa-panel.js', 'mapa-popisky.js',
        'cadastre-vector.js', 'parcela-klik.js', 'zdroje-zemi.js', 'oblasti-offline.js', 'ag-store.js',
        'dmr-terrain.js', 'zeme-svet.js', 'wmm2025-koef.js',
        // AR: srovnání severu
        'gps-trust.js',                                         // v451: ztracená a zakázaná poloha — bez něj appka v Základu mlčela
        'ar-calibrate.js', 'kompas-check.js',                    // v451: kontrola podle Slunce a Severky (tlačítka v Kompasu vedla do prázdna)
        // nastavení
        'nastaveni-hledani.js', 'nastaveni-poradek.js', 'pristupnost.js', 'android.js',
        // účet, firma, cloud, zakázky
        'domov.js', 'ucty-okna.js', 'ucty-admin-vstup.js', 'ucty-admin.js', 'passkey.js', 'cloud-sync.js', 'fronta.js',
        // Pro (zdarma na požádání), novinky, zpětná vazba — tudy si lidi řeknou o nástroje zpátky
        'pro-karta.js', 'pro-prehled.js', 'pro-koupe.js', 'co-je-noveho.js', 'historie-aktualizaci.js', 'zpetna-vazba.js',
        // vlastník appky (konzole, přehled používání, vydávání verzí)
        'vlastnik.js', 'vlastnik-plus.js', 'sprava-appky.js', 'pro-klice.js', 'prodej-konzole.js', 'hlaseni-provozu.js',
        'moje-aktivita.js'   // konzole vlastníka → Přehled užívání (v445)
    ];
    // Nástroje z registru, které zůstávají: jen administrace firmy (otevírá se z menu Více, ne z Nástrojů).
    var NASTROJE = ['ucty-firma'];
    // Tlačítka do schovaných věcí.
    var SKRYT = [
        '#dock-nastroje-btn',                                         // pravý sloupec: Nástroje
        '#pruv-menu-btn', '#side-menu .menu-btn[onclick*="startTutorial"]', '#set-navod-btn',   // Průvodce úkolem, Návod
        '#ag-kb-acts [data-a="check"]', '#ag-kb-acts [data-a="ref"]', '#ag-kb-hint',           // karta: Kontrolní bod, Opravit GPS
        '#ag-kb-nastroje', '#ag-kb-hledat',                            // karta: Nástroje k bodu, Průvodce hledáním
        '#exp-share-qr', '#exp-scan-qr', '#exp-protokol',              // Mé body: QR, protokol
        '#custom-modal-overlay button[onclick*="foto-body.js"]',       // Nový bod: Z fotky (OCR)
        '#custom-modal-overlay button[onclick*="agOpenBrutalGps"]',    //           Přesná GPS
        '#btn-hledat-misto', '#ag-kb-share',                          // načte se jen kvůli odkazu na bod (viz níž)
        '#ms-parcely',                                                 // nahradily Můj pozemek a Hranice v kameře
        '#ms-hlidac', '#ms-overlay', '#ms-presnost',      // Mapa a vrstvy: hlídač, vlastní podklad, korekce GPS
        '#ag-domov [data-agd="poslat"]', '#ag-domov [data-agd="nacist"]',      // Domů: přenos zakázky,
        '#ag-domov [data-agd="qr"]', '#ag-domov [data-agd="skenovat"]',        //       body přes QR,
        '#ag-domov [data-agd="jednoduchy"]',                                    //       Jednoduchý režim,
        '#ag-domov [data-agd="pocasi"]', '#ag-domov [data-agd="brifink"]',      //       celé počasí a brífink
        // Nastavení (v445, uživatel: „celé projít, ať je tam jen to, co je potřeba"):
        '.st-row:has(#s-tool-sort)', '.st-row:has(#agp-gps)',                  // řazení nástrojů, GPS v nástrojích
        '#s-zeme-sim', '#s-zeme-rtk', '#s-mapa-vektor-vice', '.set-h:has(+ #s-mapa-vektor-vice)', // simulace země, adresa dat mapy
        '#ag-prehled-menu-btn', '#set-mirror-ag-prehled-menu-btn'               // Co je v Pro (vypisuje schované nástroje)
    ];

    var plna = false;
    try { plna = localStorage.getItem(LS_PLNA) === '1'; } catch (e) { /* bez úložiště = základ */ }
    var aktivni = !plna;

    var mod = {};
    MODULY.forEach(function (f) { mod['js/' + f] = 1; });
    // ODKAZ NA BOD od kolegy (?bod=, geo:) musí fungovat i v Základu (v458): modul se načte, jen když s ním appka startuje
    // (agOdkazBod_v1 = odkaz už z adresy přečtený, ale ještě nevyřízený — stránka se mezitím obnovila)
    try { if (/[?&](bod|geo)=/.test(location.search || '') || sessionStorage.getItem('agOdkazBod_v1')) mod['js/hledat-misto.js'] = 1; } catch (e) { /* bez odkazu */ }
    var nas = {};
    NASTROJE.forEach(function (k) { nas[k] = 1; });

    function soubor(s) { return String(s).split('?')[0].replace(/^\.\//, ''); }
    // id nástroje? (jen registr — obecné data-k třeba v přihlašování se vypínat nesmí)
    function jeNastroj(k) {
        try {
            if (window.AGReg && AGReg.all) { var a = AGReg.all(); for (var i = 0; i < a.length; i++) if (a[i] && a[i].k === k) return true; }
            if (window.AGLazyTools && AGLazyTools.manifest) { var m = AGLazyTools.manifest; for (var j = 0; j < m.length; j++) if (m[j] && m[j].id === k) return true; }
        } catch (e) { /* nic */ }
        return false;
    }
    function off(co) {
        if (!aktivni || !co) return false;
        var s = String(co);
        if (/\.m?js(\?|$)/.test(s)) {
            s = soubor(s);
            if (s.indexOf('js/') !== 0 && s.indexOf('/js/') >= 0) s = s.slice(s.indexOf('/js/') + 1);
            if (s.indexOf('js/lib/') === 0) return !mod[s];
            return s.indexOf('js/') === 0 && !mod[s];
        }
        return !nas[s] && jeNastroj(s);
    }

    if (aktivni) {
        document.documentElement.classList.add('ag-zaklad');
        var st = document.createElement('style');
        st.id = 'ag-zaklad-css';
        // každý selektor zvlášť: prohlížeč, který nezná třeba :has(), zahodí jen to jedno pravidlo, ne všechna
        st.textContent = SKRYT.map(function (s) { return 'html.ag-zaklad ' + s.split(', ').join(', html.ag-zaklad ') + '{display:none!important;}'; }).join('\n');
        (document.head || document.documentElement).appendChild(st);
        // Mapa a vrstvy: záložka Nástroje pryč úplně (ukazatel záložek se počítá z jejich počtu)
        try { if (localStorage.getItem('agMapaPanelTab') === 'nastroje') localStorage.setItem('agMapaPanelTab', 'vrstvy'); } catch (e) { /* nic */ }
        var uklid = function () { var b = document.querySelector('#ms-tabs [data-ms-tab="nastroje"]'); if (b) b.remove(); rozloz();
            // Zakázky na místo Nástrojů (oblouk sloupce se počítá z pořadí tlačítek, proto přesun, ne jen schování)
            var zk = document.getElementById('dock-zakazky-btn'), na = document.getElementById('dock-nastroje-btn');
            if (zk && na) { na.parentNode.insertBefore(zk, na); na.parentNode.appendChild(na); } };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', uklid); else uklid();
    } else {   // plná verze má dál Nástroje, šesté tlačítko by se na malý displej nevešlo
        var pryc = function () { var z = document.getElementById('dock-zakazky-btn'); if (z) z.remove(); };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pryc); else pryc();
    }

    // PANEL MAPA A VRSTVY půl na půl (v445, uživatel: „v Podkladu je toho víc, ve Vrstvách jen Parcely —
    // rozstřít, ať není jedno obrovský a jedno malý"). Katastr je VRSTVA přes podklad (přepínač, ne
    // třetí podklad), tak jde do Vrstev jako řádek; Země měření (odkud jsou katastr a body) za ním.
    // Podklad = Mapa a Ortofoto, styl mapy, otáčení. Prvky se jen přesunou (id, onclick, zámek Pro zůstanou).
    function rozloz() {
        var kat = document.getElementById('btn-katastr'), rows = document.querySelector('#map-sheet section[data-ms-tab="vrstvy"] .ms-rows');
        if (!kat || !rows || kat.parentNode === rows) return;
        if (!kat.querySelector('.ms-kat-t')) {
            var t = document.createElement('span'); t.className = 'ms-kat-t';
            Array.prototype.slice.call(kat.querySelectorAll('b, small')).forEach(function (x) { t.appendChild(x); });
            kat.appendChild(t);
        }
        rows.insertBefore(kat, rows.firstChild);
        var zeme = document.getElementById('ms-zeme');
        if (zeme && rows.parentNode) rows.parentNode.appendChild(zeme);
    }
    if (aktivni) {
        var st2 = document.createElement('style');
        st2.id = 'ag-zaklad-panel-css';
        st2.textContent = 'html.ag-zaklad #map-sheet .ms-pod{grid-template-columns:repeat(2,1fr);}'
            + 'html.ag-zaklad #ag-domov .agd-akce{grid-template-columns:repeat(2,minmax(0,1fr));}'
            + 'html.ag-zaklad #map-sheet .ms-rows #btn-katastr{flex-direction:row;align-items:center;gap:12px;width:100%;padding:8px 34px 8px 8px;min-height:var(--tap-min,44px);}'
            + 'html.ag-zaklad #map-sheet .ms-rows #btn-katastr .ms-swatch{flex:none;width:64px;height:44px;}'
            + 'html.ag-zaklad #map-sheet .ms-rows #btn-katastr::after{top:50%;right:12px;margin-top:-5px;}'
            + 'html.ag-zaklad #map-sheet .ms-kat-t{display:flex;flex-direction:column;gap:2px;min-width:0;}'
            + 'html.ag-zaklad #map-sheet section[data-ms-tab="vrstvy"] > #ms-zeme{margin-top:10px;}';
        (document.head || document.documentElement).appendChild(st2);
    }

    // Podtitulky sekcí Nastavení podle toho, co v Základu opravdu je
    var PODTITULKY = {
        'tab-mapa': 'hledat bod, tlačítko vrstev, země měření',
        'tab-ovladani': 'levá ruka, rukavice, vibrace',
        'tab-vykon': 'úsporné zobrazení, úspora baterie',
        'tab-ucet': 'prostory, Pro, verze, sdílet QR, soukromí'
    };
    function podtitulky() {
        Object.keys(PODTITULKY).forEach(function (t) {
            var el = document.querySelector('.set-cat[data-tab="' + t + '"] .tb-tx small');
            if (el) el.textContent = (window.AGJazyk && AGJazyk.t) ? AGJazyk.t(PODTITULKY[t]) : PODTITULKY[t];
        });
    }
    if (aktivni) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', podtitulky); else podtitulky(); }

    // Přepínač pro vlastníka (menu Více): Plná verze ↔ Základ. Běžný uživatel ho nevidí.
    function vlastnik() { try { return localStorage.getItem('agVlastnik_v1') === '1'; } catch (e) { return false; } }
    function prepnout() {
        try { if (aktivni) localStorage.setItem(LS_PLNA, '1'); else localStorage.removeItem(LS_PLNA); } catch (e) { /* nic */ }
        location.reload();
    }
    function tlacitko() {
        var menu = document.getElementById('side-menu');
        if (!menu) return;
        var b = document.getElementById('ag-zaklad-btn');
        if (!vlastnik()) { if (b) b.remove(); return; }
        // (konzole vlastníka má v menu Více vlastní zlaté tlačítko — js/vlastnik.js injectMenu)
        if (b) return;
        b = document.createElement('button');
        b.id = 'ag-zaklad-btn'; b.type = 'button'; b.className = 'menu-btn';
        b.innerHTML = '<svg class="icon"><use href="#i-settings"/></svg> ' + (aktivni ? 'Plná verze (vlastník)' : 'Zpět na základ (vlastník)');
        b.title = aktivni ? 'Zobrazit všechny schované nástroje — jen v tomhle telefonu' : 'Vrátit osekanou appku, jakou vidí lidi';
        b.addEventListener('click', prepnout);
        var host = menu.querySelector('.menu-scroll') || menu;
        host.appendChild(b);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tlacitko); else tlacitko();
    setInterval(tlacitko, 3000);

    // CO LIDI V ZÁKLADU POUŽÍVAJÍ (v445, vlastník: „abych viděl, kolik lidí appku používá a co používají").
    // Hlášení provozu (js/hlaseni-provozu.js) dosud počítalo jen klepnutí na NÁSTROJE — v Základu žádné
    // nejsou, takže by statistika zůstala prázdná. Tady se počítají základní úkony pod klíči „z:…"
    // (jen klíč a počet, nic o bodech; vypnuté hlášení nepočítá nic). Počítá se i v plné verzi.
    var POPISY = {
        'z:f1-start': 'Cesta nováčka 1/3: spustil appku', 'z:f2-hranice': 'Cesta nováčka 2/3: uviděl hranici', 'z:f3-navrat': 'Cesta nováčka 3/3: vrátil se do týdne',
        'z:pozemek': 'Můj pozemek — vybrán', 'z:pozemek-roh': 'Můj pozemek — doveď na roh', 'z:pozemek-kamera': 'Můj pozemek — v kameře', 'z:hranice-ar': 'Hranice v kameře', 'z:geodet': 'Chci to přesně (geodet)',
        'z:novy-bod': 'Nový bod — otevřít', 'z:bod-gps': 'Nový bod z GPS', 'z:bod-mapa': 'Nový bod z mapy', 'z:bod-ulozen': 'Bod uložen', 'z:bod-presneji': 'Změřit přesněji',
        'z:me-body': 'Mé body — seznam', 'z:export': 'Export bodů', 'z:import': 'Import bodů',
        'z:karta-uredni': 'Karta úředního bodu', 'z:karta-vlastni': 'Karta vlastního bodu', 'z:dovedme': 'Doveď mě', 'z:kapsa': 'Navigace v kapse',
        'z:gu': 'Geodetické údaje ČÚZK', 'z:pohled-ar': 'Zobrazení AR', 'z:pohled-mapa': 'Zobrazení Mapa', 'z:pohled-split': 'Zobrazení Split',
        'z:vrstvy': 'Mapa a vrstvy — otevřít', 'z:katastr': 'Katastr zap/vyp', 'z:ortofoto': 'Podklad Ortofoto', 'z:mapa': 'Podklad Mapa',
        'z:parcely': 'Parcely (vektor)', 'z:nastaveni': 'Nastavení', 'z:domu': 'Domů — zakázky', 'z:napsat': 'Napsat autorovi',
        'z:fotky': 'Fotky podle čísel (ZIP)', 'z:odjezd': 'Než odjedeš', 'z:hlaseni': 'Nahlásit závadu úřadu'
    };
    function zapocti(k) { try { if (window.AGHlaseni && AGHlaseni.nastroj) AGHlaseni.nastroj(k); } catch (e) { /* nic */ } }
    var KLIKY = [
        ['#exp-fotky', 'z:fotky'], ['#mng-odjezd, #ag-domov [data-agd="odjezd"]', 'z:odjezd'], ['#ag-hb-ven', 'z:hlaseni'],
        ['.dock-btn[onclick^="openNewPointModal"]', 'z:novy-bod'], ['.dock-btn[onclick^="openManageModal"]', 'z:me-body'],
        ['#dock-vice-btn', 'z:vrstvy'], ['.dock-btn[onclick^="openSettings"]', 'z:nastaveni'],
        ['#custom-modal-overlay button[onclick*="fillAveragedGPS"]', 'z:bod-gps'], ['#custom-modal-overlay button[onclick*="startMapPick"], #nb-mapa', 'z:bod-mapa'], ['#nb-presneji', 'z:bod-presneji'],
        ['#ag-kb-acts [data-a="nav"]', 'z:dovedme'], ['#ag-kb-acts [data-a="kapsa"]', 'z:kapsa'], ['#btn-katastr', 'z:katastr'], ['#btn-baselayer', 'z:ortofoto'], ['#ms-base-vektor', 'z:mapa'],
        ['#ms-parcely', 'z:parcely'], ['#exp-actions button, #exp-actions [data-fmt]', 'z:export'], ['#agd-menu-btn', 'z:domu'], ['#ag-fb-menu-btn', 'z:napsat']
    ];
    document.addEventListener('click', function (e) {
        try {
            var t = e.target; if (!t || !t.closest) return;
            for (var i = 0; i < KLIKY.length; i++) if (t.closest(KLIKY[i][0])) { zapocti(KLIKY[i][1]); return; }
            var b = t.closest('button');
            if (!b) return;
            var tx = (b.textContent || '').trim();
            if (b.closest('#custom-modal-overlay') && /^Uložit/.test(tx)) zapocti('z:bod-ulozen');
            else if (b.closest('#custom-modal-overlay') && /^Z mapy$/.test(tx)) zapocti('z:bod-mapa');
            else if (/geodetické údaje/i.test(tx)) zapocti('z:gu');
            else if (b.closest('#manage-modal') && /^Import/.test(tx)) zapocti('z:import');
        } catch (er) { /* nic */ }
    }, true);
    // karta bodu: obalit showDetails (úřední × vlastní bod)
    function obalKartu() {
        try {
            var o = window.showDetails;
            if (typeof o !== 'function' || o.__agZaklad) return;
            var w = function (pt) { try { zapocti(pt && pt.type === 'custom' ? 'z:karta-vlastni' : 'z:karta-uredni'); } catch (e) { /* nic */ } return o.apply(this, arguments); };
            w.__agZaklad = true;
            window.showDetails = w;
        } catch (e) { /* nic */ }
    }
    // zobrazení AR / Mapa / Split: počítá se změna (výchozí při startu ne)
    var _pohled = null;
    function hlidejPohled() {
        try {
            var v = (typeof viewMode !== 'undefined') ? viewMode : null;   // eslint-disable-line no-undef
            if (_pohled === null) { _pohled = v; return; }
            if (v && v !== _pohled) { _pohled = v; zapocti(v === 'ar' ? 'z:pohled-ar' : v === 'both' ? 'z:pohled-split' : 'z:pohled-mapa'); }
        } catch (e) { /* nic */ }
    }
    window.addEventListener('ag:app-started', function () { obalKartu(); hlidejPohled(); setTimeout(obalKartu, 4000); setInterval(hlidejPohled, 1500); }, { once: true });

    window.AGZaklad = { aktivni: function () { return aktivni; }, off: off, moduly: MODULY.slice(), nastroje: NASTROJE.slice(), skryt: SKRYT.slice(), prepnout: prepnout, popisy: POPISY, zapocti: zapocti };
})();
