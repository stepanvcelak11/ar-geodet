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

    // Odložené moduly, které ZŮSTÁVAJÍ. Všechno ostatní z ag/lazy se nestáhne.
    var MODULY = [
        // body: karta, fotky a popisy, seznam, export / import, záloha
        'karta-bodu-plus.js', 'kalkulacka.js', 'vlastni-pole.js', 'sdilet-soubor.js', 'export.js', 'kml-export.js',
        'dxf-export.js', 'csv-validate.js', 'zaloha.js', 'zaloha-ucet.js', 'cuzk-geodata.js', 'nacrt-na-mapu.js',
        // dohledání bodu: cíl navigace na hraně displeje, kruh nejistoty, úřední body v cizině
        'cil-navigace.js', 'nejistota.js', 'body-sk.js', 'body-svet.js',
        // mapa: tvůj styl, panel Mapa a vrstvy, katastr a parcely, ortofoto mimo ČR, popisky, offline
        'mapa-styl.js', 'mapa-vektor.js', 'mapa-data.js', 'mapa-parcely.js', 'mapa-panel.js', 'mapa-popisky.js',
        'cadastre-vector.js', 'parcela-klik.js', 'zdroje-zemi.js', 'oblasti-offline.js', 'ag-store.js',
        'dmr-terrain.js', 'zeme-svet.js', 'wmm2025-koef.js',
        // AR: srovnání severu
        'ar-calibrate.js',
        // nastavení
        'nastaveni-hledani.js', 'nastaveni-poradek.js', 'pristupnost.js', 'android.js',
        // účet, firma, cloud, zakázky
        'domov.js', 'ucty-okna.js', 'ucty-admin-vstup.js', 'ucty-admin.js', 'passkey.js', 'cloud-sync.js', 'fronta.js',
        // Pro (zdarma na požádání), novinky, zpětná vazba — tudy si lidi řeknou o nástroje zpátky
        'pro-karta.js', 'pro-prehled.js', 'pro-koupe.js', 'co-je-noveho.js', 'historie-aktualizaci.js', 'zpetna-vazba.js',
        // vlastník appky (konzole, přehled používání, vydávání verzí)
        'vlastnik.js', 'vlastnik-plus.js', 'sprava-appky.js', 'pro-klice.js', 'prodej-konzole.js', 'hlaseni-provozu.js'
    ];
    // Nástroje z registru, které zůstávají (zatím žádný — tlačítko Nástroje je schované).
    var NASTROJE = [];
    // Tlačítka do schovaných věcí.
    var SKRYT = [
        '#dock-nastroje-btn',                                         // pravý sloupec: Nástroje
        '#pruv-menu-btn', '#side-menu .menu-btn[onclick*="startTutorial"]', '#set-navod-btn',   // Průvodce úkolem, Návod
        '#ag-kb-acts [data-a="check"]', '#ag-kb-acts [data-a="ref"]', '#ag-kb-hint',           // karta: Kontrolní bod, Opravit GPS
        '#ag-kb-nastroje', '#ag-kb-hledat',                            // karta: Nástroje k bodu, Průvodce hledáním
        '#exp-share-qr', '#exp-scan-qr', '#exp-protokol',              // Mé body: QR, protokol
        '#custom-modal-overlay button[onclick*="foto-body.js"]',       // Nový bod: Z fotky (OCR)
        '#custom-modal-overlay button[onclick*="agOpenBrutalGps"]',    //           Přesná GPS
        '#ms-trasa', '#ms-hlidac', '#ms-overlay', '#ms-presnost',      // Mapa a vrstvy: trasa, hlídač, vlastní podklad, korekce GPS
        '.qc-chip .qc-why',                                            // Nový bod: „Proč?" u kódu kvality (vede do Předpisů)
        '#ag-domov [data-agd="poslat"]', '#ag-domov [data-agd="nacist"]',      // Domů: přenos zakázky,
        '#ag-domov [data-agd="qr"]', '#ag-domov [data-agd="skenovat"]',        //       body přes QR,
        '#ag-domov [data-agd="jednoduchy"]',                                    //       Jednoduchý režim,
        '#ag-domov [data-agd="pocasi"]', '#ag-domov [data-agd="brifink"]'       //       celé počasí a brífink
    ];

    var plna = false;
    try { plna = localStorage.getItem(LS_PLNA) === '1'; } catch (e) { /* bez úložiště = základ */ }
    var aktivni = !plna;

    var mod = {};
    MODULY.forEach(function (f) { mod['js/' + f] = 1; });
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
        st.textContent = SKRYT.map(function (s) { return 'html.ag-zaklad ' + s.split(', ').join(', html.ag-zaklad '); }).join(',\n') + '{display:none!important;}';
        (document.head || document.documentElement).appendChild(st);
        // Mapa a vrstvy: záložka Nástroje pryč úplně (ukazatel záložek se počítá z jejich počtu)
        try { if (localStorage.getItem('agMapaPanelTab') === 'nastroje') localStorage.setItem('agMapaPanelTab', 'vrstvy'); } catch (e) { /* nic */ }
        var uklid = function () { var b = document.querySelector('#ms-tabs [data-ms-tab="nastroje"]'); if (b) b.remove(); };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', uklid); else uklid();
    }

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

    window.AGZaklad = { aktivni: function () { return aktivni; }, off: off, moduly: MODULY.slice(), nastroje: NASTROJE.slice(), skryt: SKRYT.slice(), prepnout: prepnout };
})();
