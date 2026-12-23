// ===== QTRIG — JEDNODUCHÝ REŽIM (ODPOJITELNÁ vrstva) ========================
// Celá appka schovaná za dvě tlačítka: PŘIDAT BOD a NAVIGOVAT K BODU.
//
// PROČ: appka umí přes 60 nástrojů, mapu, katastr, AR a firemní účty. To je
// správně pro geodeta, ale ne pro den, kdy potřebuješ jen „označit si místo" a
// „dojít zpátky" — nebo pro člověka, kterému appku půjčíš do ruky. Zapnutý
// jednoduchý režim proto NEschovává funkce do podmenu, on je celé vypne: není
// vidět mapa, kamera, dok, HUD ani nástroje. Zůstane holá obrazovka se dvěma
// tlačítky.
//
// CO REŽIM UMÍ (a nic víc — to je jeho smysl):
//   • PŘIDAT BOD  → název (předvyplněný dalším číslem série) + jedna volba
//                   „Z GPS" (6 s průměrování na místě) nebo „Ručně" (Y, X
//                   v S-JTSK) → ULOŽIT.
//   • NAVIGOVAT   → seznam bodů OD NEJBLIŽŠÍHO PO NEJVZDÁLENĚJŠÍ — moje body zakázky
//                   a od 19. 9. 2026 i ÚŘEDNÍ BODY (ČÚZK: TB, ZhB, PPBP, nivelační, tíhové)
//                   stažené kolem mé polohy (arPoints; stahuje je logika.js podle GPS
//                   i v tomhle režimu), s malým štítkem druhu; po klepnutí
//                   celoobrazovková šipka + vzdálenost.
//   • malý odkaz „Celá appka" vpravo nahoře → zpátky do plné appky.
//   • MAPA (4. 11. 2026, přání: „hodila by se tam i mapa, ale ať je to pořád jednoduchý
//     režim"): na domovské stránce okno s mapou appky (táž vektorová mapa, žádná druhá
//     instance — prvek #map se do okna jen PŘESUNE a při odchodu vrátí). Bez vrstev,
//     tlačítek a otáčení; klepnutí na bod v mapě = navigace k němu. V navigaci menší
//     mapa s čarou k cíli. Nic jiného z plné appky klepnutím do mapy otevřít nejde
//     (modály plné appky leží POD přebalem a otevřely by se neviditelně).
//   • POSLAT BOD z navigace (odkaz ?bod= z js/hledat-misto.js, jinak souřadnice).
//   • 14. 11. 2026 (přání: „jednoduchý mód je pomalu ta nejlepší verze … ale appka měla
//     pointu té kamery"):
//       – mapou jde hýbat prstem (posun, dva prsty = zoom, kolečko myši). Ovládání mapy
//         v plné appce visí na #map-container (grafika.js), takže v okně režimu nefungovalo
//         vůbec — tady má vlastní. Posun vypne sledování polohy (window._mapHold) a objeví
//         se tlačítko „Vycentrovat", stejně jako v plné appce.
//       – přepínač MAPA / KAMERA: místo mapy živý obraz s body v AR (#camera-container se
//         do okna přesune stejně jako mapa). Volba se pamatuje (agJrPohled_v1).
//       – klepnutí na bod (v mapě i na značku v kameře) = KARTA BODU (souřadnice, výška,
//         vzdálenost, azimut) s tlačítkem Navigovat. Dřív rovnou navigace.
//       – NÁSTROJE schované pod malým tlačítkem vpravo nahoře: napoprvé si uživatel vybere
//         nejvýš 10 nástrojů, pak vidí jen je (výběr jde kdykoli změnit). Nástroj se
//         spustí klepnutím na svou dlaždici v mřížce (jako js/nastroje-ukony.js — platí
//         práva rolí, zámky Pro i počítání použití). Okna nástrojů leží POD přebalem,
//         proto se přebal na dobu nástroje SCHOVÁ (pauza) a vrátí se sám, až se okno
//         nástroje zavře — nebo tlačítkem „Jednoduchý režim" nahoře.
//
// NEINVAZIVNÍ: NEEDITUJE logika.js ani grafika.js. Body ukládá JEDINOU
// oficiální cestou — window.addImportedPoints() (stejně jako import, hlasové
// kódování i brutální GPS), takže platí dedup, žurnál, Helmertova lokalizace
// i provenience bodu. Vypnutím režimu je appka přesně tam, kde byla.
//
// BATERIE: při zapnutí se zastaví kamera a zobrazení se přepne na „Mapa"
// (nejlevnější režim appky) — kamera pod neprůhledným přebalem by jela naprázdno.
// Původní zobrazení se při odchodu vrátí. Kompas běží dál, bez něj by nešla
// šipka. Přepočet navigace jede 5x/s, ne na každou událost kompasu (~60/s).
//
// ZAPÍNÁ SE: Nastavení → Vzhled → Ovládání → „Jednoduchý režim".
// Volba je GLOBÁLNÍ (ne per zakázka) a přežije restart — kdo si appku takhle
// nastavil, chce ji tak mít i zítra.
//
// Odstranění: smaž js/jednoduchy-rezim.js + css/jednoduchy-rezim.css + jejich
// dva řádky v index.html (a přegeneruj sw.js).
// ================================================================================
(function () {
    'use strict';
    if (window.__agJrInit) return;
    window.__agJrInit = true;

    var KEY = 'agJednoduchy_v1';       // '1' = režim zapnut (globální, ne per zakázka)
    // DÉLKA PRŮMĚROVÁNÍ „Z GPS" si volí uživatel (14. 11. 2026: „místo 5 vteřin ať je to 10, nebo
    // ať si člověk vybere, jak dlouho tam chce stát"). Výchozí 10 s, pamatuje se poslední volba.
    var DOBY = [5, 10, 30, 60], DOBA_KEY = 'agJrDoba_v1';
    function doba() { try { var v = parseInt(localStorage.getItem(DOBA_KEY), 10); return DOBY.indexOf(v) >= 0 ? v : 10; } catch (e) { return 10; } }
    var TICK_MS = 200;                 // přepočet navigace i vzdáleností v seznamu
    var DOMA_M = 0.5;                  // pod tuhle vzdálenost hlásíme „JSI NA BODĚ"

    var root = null, stranky = {}, aktivni = 'home';
    var tick = null;                   // interval běžící jen když je co počítat
    var cil = null;                    // bod, ke kterému se právě naviguje
    var doma = false;                  // už jsme na bodu ohlásili příchod?
    var predchoziView = null;          // zobrazení appky před zapnutím režimu
    var novy = null;                   // rozdělaný bod: {lat, lng, acc, vyska, zpusob}
    var avgT = null, avgDo = 0, avgVzorky = [];
    var filtr = '';
    var POHLED_KEY = 'agJrPohled_v1';  // 'kamera' | 'mapa' — co ukazuje okno na domovské stránce
    var NAS_KEY = 'agJrNastroje_v1';   // JSON pole klíčů dlaždic, které si uživatel vybral
    var NAS_MAX = 10;
    var karta = null;                  // bod, jehož karta je otevřená

    function swallow(e, kde) { try { if (window.AG && AG.swallow) AG.swallow(e, 'jednoduchy-rezim:' + kde); } catch (e2) { /* ani logovat nejde */ } }

    // ---- most k appce: všechno přes typeof, ať modul přežije i odpojení jádra ----
    function zapnuto() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
    function nastav(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { swallow(e, 'nastav'); } }
    function maFix() { try { return (typeof userLat !== 'undefined' && userLat != null && typeof userLng !== 'undefined' && userLng != null); } catch (e) { return false; } }
    // úřední body (ČÚZK) stažené kolem mé polohy — vše v arPoints, co není moje (CUSTOM) ani schované
    function uredni() {
        try {
            if (typeof arPoints === 'undefined' || !Array.isArray(arPoints)) return [];
            var out = [], viden = {};
            for (var i = 0; i < arPoints.length; i++) {
                var p = arPoints[i];
                if (!p || p.cat === 'CUSTOM' || p.hidden || typeof p.lat !== 'number' || typeof p.lng !== 'number' || viden[p.id]) continue;
                viden[p.id] = 1; out.push(p);
            }
            return out;
        } catch (e) { return []; }
    }
    function katLabel(c) { return { TB: 'TB', ZHB: 'ZhB', PBPP: 'PPBP', NIVEL: 'nivelační', TIHA: 'tíhový' }[c] || 'úřední'; }
    var UREDNICH_MAX = 80;             // v seznamu nejvýš 80 nejbližších úředních bodů (hledáním se najde kterýkoli)
    function body() {
        try { return (typeof persistentCustomPoints !== 'undefined' && Array.isArray(persistentCustomPoints)) ? persistentCustomPoints : []; }
        catch (e) { return []; }
    }
    function vzdal(la1, lo1, la2, lo2) {
        try { if (typeof getDistance === 'function') return getDistance(la1, lo1, la2, lo2); } catch (e) { swallow(e, 'vzdal'); }
        var R = 6371000, r = Math.PI / 180;
        var a = Math.sin((la2 - la1) * r / 2), b = Math.sin((lo2 - lo1) * r / 2);
        var c = a * a + Math.cos(la1 * r) * Math.cos(la2 * r) * b * b;
        return 2 * R * Math.atan2(Math.sqrt(c), Math.sqrt(1 - c));
    }
    function azimut(la1, lo1, la2, lo2) {
        try { if (typeof getBearing === 'function') return getBearing(la1, lo1, la2, lo2); } catch (e) { swallow(e, 'azimut'); }
        var r = Math.PI / 180, d = (lo2 - lo1) * r;
        var y = Math.sin(d) * Math.cos(la2 * r);
        var x = Math.cos(la1 * r) * Math.sin(la2 * r) - Math.sin(la1 * r) * Math.cos(la2 * r) * Math.cos(d);
        return (Math.atan2(y, x) / r + 360) % 360;
    }
    // Směr, kam je otočený telefon. smoothedHeading je null, dokud nepřijde první
    // událost kompasu (počítač, zamítnuté povolení na iOS) — pak šipku neukazujeme
    // jako pravdu, ale řekneme azimut číslem.
    function smer() {
        try {
            if (typeof smoothedHeading === 'number' && isFinite(smoothedHeading)) return smoothedHeading;
        } catch (e) { swallow(e, 'smer'); }
        return null;
    }
    function toast(t) { try { if (typeof quickToast === 'function') quickToast(t); } catch (e) { swallow(e, 'toast'); } }
    function vibruj(p) { try { if (typeof agVibe === 'function') agVibe(p); } catch (e) { swallow(e, 'vibruj'); } }
    // překlad věty se zástupci {n}… (13. 10. 2026); česky vrací přesně původní text
    function T(cs, o) { var v = cs; try { if (window.AGJazyk) v = AGJazyk.t(cs); } catch (e) { v = cs; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function cislo(n, des) { return String(n.toFixed(des == null ? 1 : des)).replace('.', ','); }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

    // ---- stavba obrazovek (jednou; pak se jen přepínají) -------------------------
    function ikona(id, tridy) { return '<svg class="' + (tridy || 'icon') + '" aria-hidden="true"><use href="#' + id + '"/></svg>'; }

    function build() {
        if (root) return root;
        root = document.createElement('div');
        root.id = 'ag-jr';
        root.setAttribute('data-no-swipe', '');   // gesta appky sem nepatří, jsou to jiné obrazovky
        // js/mini-panel.js bere každé velké okno nad z-index 1000 za nástroj a přidá mu
        // „Sbalit" vpravo nahoře — přesně přes „Celá appka". Přebal nástroj není.
        root.setAttribute('data-ag-mini-off', '');
        root.innerHTML = ''
            // ---------- domů ----------
            + '<section class="jr-page" id="ag-jr-home">'
            + '  <div class="jr-top"><div class="jr-stav" id="ag-jr-stav">Hledám GPS…</div>'
            + '    <button type="button" class="jr-maly jr-ikonka" id="ag-jr-nas-btn" aria-label="Nástroje" title="Nástroje">' + ikona('i-grid') + '</button>'
            + '    <button type="button" class="jr-maly" id="ag-jr-konec">Celá appka</button></div>'
            + '  <div class="jr-mapa" id="ag-jr-mapa-home" hidden>'
            + '    <button type="button" class="jr-pohled" id="ag-jr-pohled" data-jr-ovl></button>'
            + '    <button type="button" class="jr-mapa-ja" data-jr-ja aria-label="Vycentrovat na mou polohu" hidden>' + ikona('i-locate') + '<span>Vycentrovat</span></button>'
            + '    <div class="jr-mapa-tip" id="ag-jr-tip">klepni na bod = informace</div>'
            + '    <div class="jr-karta" id="ag-jr-karta" data-jr-ovl hidden></div>'
            + '    <button type="button" class="jr-vrstvy-btn" id="ag-jr-vrstvy-btn" data-jr-ovl aria-label="Vrstvy mapy">' + ikona('i-layers') + '<span>Vrstvy</span></button>'
            + '    <div class="jr-vrstvy" id="ag-jr-vrstvy" data-jr-ovl hidden></div>'
            + '    <div class="jr-mereni" id="ag-jr-mereni" hidden></div>'
            + '  </div>'
            + '  <div class="jr-souhrn" id="ag-jr-souhrn"></div>'
            + '  <div class="jr-hlavni">'
            + '    <button type="button" class="jr-velke jr-velke-pridat" id="ag-jr-pridat">' + ikona('i-plus') + 'PŘIDAT BOD<small>tady stojím, ulož si to</small></button>'
            + '    <button type="button" class="jr-velke jr-velke-jit" id="ag-jr-jit">' + ikona('i-navigation') + 'NAVIGOVAT K BODU<small>šipka a vzdálenost</small></button>'
            + '  </div>'
            + '</section>'
            // ---------- nový bod ----------
            + '<section class="jr-page" id="ag-jr-new">'
            + '  <div class="jr-top"><div class="jr-stav" id="ag-jr-stav2">&nbsp;</div>'
            + '    <button type="button" class="jr-maly" data-jr-zpet="home">Zpět</button></div>'
            + '  <div class="jr-nadpis">Nový bod</div>'
            + '  <div class="jr-telo">'
            + '    <label class="jr-label" for="ag-jr-nazev">Název / číslo bodu</label>'
            + '    <input type="text" id="ag-jr-nazev" class="jr-vstup" autocomplete="off" placeholder="Např. 101">'
            + '    <label class="jr-label">Odkud souřadnice</label>'
            + '    <div class="jr-zpusob">'
            + '      <button type="button" id="ag-jr-zgps">' + ikona('i-locate') + 'Z GPS</button>'
            + '      <button type="button" id="ag-jr-zruky">' + ikona('i-edit') + 'Ručně</button>'
            + '    </div>'
            + '    <div class="jr-doba" id="ag-jr-doba"><span>Jak dlouho měřit z GPS</span><div class="jr-doba-seg" role="group" aria-label="Jak dlouho měřit z GPS">'
            + DOBY.map(function (d) { return '<button type="button" data-doba="' + d + '">' + (d < 60 ? d + ' s' : (d / 60) + ' min') + '</button>'; }).join('') + '</div></div>'
            + '    <div id="ag-jr-rucne" hidden>'
            + '      <div class="jr-dvojice">'
            + '        <div><label class="jr-label" for="ag-jr-y">' + agSys() + ' ' + agOsy().osaA + ' (m)</label><input type="text" id="ag-jr-y" class="jr-vstup" inputmode="decimal" autocomplete="off" placeholder="596956,46"></div>'
            + '        <div><label class="jr-label" for="ag-jr-x">' + agSys() + ' ' + agOsy().osaB + ' (m)</label><input type="text" id="ag-jr-x" class="jr-vstup" inputmode="decimal" autocomplete="off" placeholder="1163343,34"></div>'
            + '      </div>'
            + '    </div>'
            + '    <div class="jr-vysledek" id="ag-jr-vysledek" hidden></div>'
            + '    <div class="jr-vyska" id="ag-jr-vyska" hidden></div>'
            + '    <details class="jr-pole" id="ag-jr-pole"><summary>Místopis pro příští dohledání <small>nepovinné</small></summary>'
            + '      <div class="jr-pole-telo" id="ag-jr-pole-telo"></div>'
            + '    </details>'
            + '  </div>'
            + '  <div class="jr-pata"><button type="button" class="jr-ulozit" id="ag-jr-ulozit" disabled>ULOŽIT</button></div>'
            + '</section>'
            // ---------- seznam bodů ----------
            + '<section class="jr-page" id="ag-jr-list">'
            + '  <div class="jr-top"><div class="jr-stav" id="ag-jr-stav3">&nbsp;</div>'
            + '    <button type="button" class="jr-maly" data-jr-zpet="home">Zpět</button></div>'
            + '  <div class="jr-nadpis">Kam jít?</div>'
            + '  <input type="search" id="ag-jr-hledat" class="jr-vstup" placeholder="Hledat číslo bodu…" autocomplete="off" hidden>'
            + '  <div class="jr-telo" id="ag-jr-seznam"></div>'
            + '</section>'
            // ---------- navigace ----------
            + '<section class="jr-page" id="ag-jr-go">'
            + '  <div class="jr-top"><div class="jr-stav" id="ag-jr-stav4">&nbsp;</div>'
            + '    <button type="button" class="jr-maly" data-jr-zpet="list">Zpět</button></div>'
            + '  <div class="jr-cil" id="ag-jr-cilnazev">—</div>'
            + '  <div class="jr-sipka-box">'
            + '    <svg id="ag-jr-sipka" viewBox="0 0 100 100" aria-hidden="true">'
            + '      <path id="ag-jr-sipka-tvar" d="M50 6 L92 52 L68 52 L68 94 L32 94 L32 52 L8 52 Z" fill="var(--color-arrow)"/>'
            + '    </svg>'
            + '  </div>'
            + '  <div class="jr-vzdalenost" id="ag-jr-vzd">—</div>'
            + '  <div class="jr-pozn" id="ag-jr-pozn">&nbsp;</div>'
            + '  <div class="jr-mapa jr-mapa-go" id="ag-jr-mapa-go" hidden><button type="button" class="jr-mapa-ja" data-jr-ja aria-label="Vycentrovat" hidden>' + ikona('i-locate') + '<span>Vycentrovat</span></button></div>'
            + '  <div class="jr-hledej" id="ag-jr-hledej" hidden></div>'
            + '  <button type="button" class="jr-ulozit jr-vyt-btn" id="ag-jr-vyt-btn" hidden></button>'
            + '  <div class="jr-vyt-ok" id="ag-jr-vyt-ok" hidden></div>'
            + '  <button type="button" class="jr-maly jr-poslat" id="ag-jr-poslat">Poslat bod</button>'
            + '</section>'
            // ---------- průvodce: změřit vzdálenost ----------
            + '<section class="jr-page" id="ag-jr-mer">'
            + '  <div class="jr-top"><div class="jr-stav" id="ag-jr-stav5">&nbsp;</div>'
            + '    <button type="button" class="jr-maly" data-jr-zpet="home">Zpět</button></div>'
            + '  <div class="jr-nadpis">Změřit vzdálenost</div>'
            + '  <div class="jr-krok" id="ag-jr-mer-krok"></div>'
            + '  <div class="jr-mer-vysl" id="ag-jr-mer-vysl"></div>'
            + '  <div class="jr-pata"><button type="button" class="jr-ulozit" id="ag-jr-mer-btn"></button>'
            + '    <button type="button" class="jr-maly jr-plna" data-jr-plna="openMeasureModal">Plná verze nástroje</button></div>'
            + '</section>'
            // ---------- průvodce: vytyčit body ----------
            + '<section class="jr-page" id="ag-jr-vyt">'
            + '  <div class="jr-top"><div class="jr-stav" id="ag-jr-stav6">&nbsp;</div>'
            + '    <button type="button" class="jr-maly" data-jr-zpet="home">Zpět</button></div>'
            + '  <div class="jr-nadpis">Vytyčit body</div>'
            + '  <div class="jr-krok jr-krok-maly" id="ag-jr-vyt-stav"></div>'
            + '  <div class="jr-telo" id="ag-jr-vyt-seznam"></div>'
            + '  <div class="jr-pata"><div class="jr-pata-rada"><button type="button" class="jr-maly" id="ag-jr-vyt-protokol">Protokol vytyčení</button></div>'
            + '    <button type="button" class="jr-maly jr-plna" data-jr-plna="openStakeoutModal">Plná verze nástroje</button></div>'
            + '</section>'
            // ---------- průvodce: zpřesnit GPS chůzí po hraně ----------
            + '<section class="jr-page" id="ag-jr-hr">'
            + '  <div class="jr-top"><div class="jr-stav" id="ag-jr-stav7">&nbsp;</div>'
            + '    <button type="button" class="jr-maly" data-jr-zpet="home">Zpět</button></div>'
            + '  <div class="jr-nadpis">Zpřesnit GPS</div>'
            + '  <div class="jr-krok" id="ag-jr-hr-krok"></div>'
            + '  <div class="jr-mapa jr-mapa-hr" id="ag-jr-mapa-hr" hidden><button type="button" class="jr-mapa-ja" data-jr-ja aria-label="Vycentrovat" hidden>' + ikona('i-locate') + '<span>Vycentrovat</span></button></div>'
            + '  <div class="jr-hr-info" id="ag-jr-hr-info"></div>'
            + '  <div class="jr-pata"><div class="jr-pata-rada" id="ag-jr-hr-mala"></div>'
            + '    <button type="button" class="jr-ulozit" id="ag-jr-hr-btn"></button>'
            + '    <button type="button" class="jr-maly jr-plna" id="ag-jr-hr-plna">Plná verze nástroje</button></div>'
            + '</section>'
            // ---------- nástroje (vrstva nad domovskou stránkou) ----------
            + '<section class="jr-nas" id="ag-jr-nas" hidden>'
            + '  <div class="jr-top"><div class="jr-nadpis jr-nas-nadpis" id="ag-jr-nas-nadpis">Nástroje</div>'
            + '    <button type="button" class="jr-maly" id="ag-jr-nas-zavri">Zavřít</button></div>'
            + '  <div class="jr-nas-info" id="ag-jr-nas-info"></div>'
            + '  <input type="search" id="ag-jr-nas-hledat" class="jr-vstup" placeholder="Hledat nástroj…" autocomplete="off" hidden>'
            + '  <div class="jr-telo" id="ag-jr-nas-seznam"></div>'
            + '  <div class="jr-pata" id="ag-jr-nas-pata"></div>'
            + '</section>';
        document.body.appendChild(root);

        ['home', 'new', 'list', 'go', 'mer', 'vyt', 'hr'].forEach(function (k) { stranky[k] = root.querySelector('#ag-jr-' + k); });

        root.querySelector('#ag-jr-konec').addEventListener('click', function () { vypni(); });
        root.querySelector('#ag-jr-pridat').addEventListener('click', otevriNovy);
        root.querySelector('#ag-jr-jit').addEventListener('click', otevriSeznam);
        Array.prototype.forEach.call(root.querySelectorAll('[data-jr-zpet]'), function (b) {
            b.addEventListener('click', function () { zpet(b.getAttribute('data-jr-zpet')); });
        });
        root.querySelector('#ag-jr-zgps').addEventListener('click', zmerGps);
        Array.prototype.forEach.call(root.querySelectorAll('[data-doba]'), function (b) {
            b.addEventListener('click', function () {
                if (avgT) return;   // během měření se délka nemění
                try { localStorage.setItem(DOBA_KEY, b.getAttribute('data-doba')); } catch (e) { swallow(e, 'doba'); }
                obnovDobu(); vibruj(8);
            });
        });
        obnovDobu();
        root.querySelector('#ag-jr-zruky').addEventListener('click', prepniRucne);
        root.querySelector('#ag-jr-ulozit').addEventListener('click', uloz);
        root.querySelector('#ag-jr-nazev').addEventListener('input', prepocitejUlozit);
        root.querySelector('#ag-jr-y').addEventListener('input', rucneZmena);
        root.querySelector('#ag-jr-x').addEventListener('input', rucneZmena);
        root.querySelector('#ag-jr-poslat').addEventListener('click', poslatBod);
        Array.prototype.forEach.call(root.querySelectorAll('.jr-mapa'), function (slot) { hlidejKlepnutiDoMapy(slot); hlidejGesta(slot); });
        Array.prototype.forEach.call(root.querySelectorAll('[data-jr-ja]'), function (b) {
            b.addEventListener('click', function (e) { e.stopPropagation(); vycentruj(); });
        });
        root.querySelector('#ag-jr-pohled').addEventListener('click', function (e) { e.stopPropagation(); prepniPohled(); });
        root.querySelector('#ag-jr-nas-btn').addEventListener('click', otevriNastroje);
        root.querySelector('#ag-jr-mer-btn').addEventListener('click', merKlik);
        root.querySelector('#ag-jr-vrstvy-btn').addEventListener('click', function (e) { e.stopPropagation(); prepniVrstvy(); });
        root.querySelector('#ag-jr-vyt-protokol').addEventListener('click', function () { proNebo('protokol-vytyceni', function () { spustFn('AGProtVyt.open', 'js/protokol-vytyceni.js'); }); });
        root.querySelector('#ag-jr-vyt-btn').addEventListener('click', vytKlik);
        root.querySelector('#ag-jr-hr-btn').addEventListener('click', hrKlik);
        root.querySelector('#ag-jr-hr-plna').addEventListener('click', function () { hrKonec(); ukaz('home'); spustFn('AGHrana.open', 'js/kalibrace-hranou.js', true); });
        Array.prototype.forEach.call(root.querySelectorAll('[data-jr-plna]'), function (b) {
            b.addEventListener('click', function () { spustNastroj(b.getAttribute('data-jr-plna'), true); });
        });
        root.querySelector('#ag-jr-nas-zavri').addEventListener('click', zavriNastroje);
        var nh = root.querySelector('#ag-jr-nas-hledat');
        nh.addEventListener('input', function () { _nasFiltr = nh.value.trim().toLowerCase(); vykresliNastroje(); });
        var h = root.querySelector('#ag-jr-hledat');
        h.addEventListener('input', function () { filtr = h.value.trim().toLowerCase(); vykresliSeznam(); });
        return root;
    }

    // ---- přepínání obrazovek -----------------------------------------------------
    function ukaz(kam) {
        var bylo = aktivni;
        aktivni = kam;
        try { if (kam !== bylo && window.AGHlaseni && AGHlaseni.nastroj) AGHlaseni.nastroj('jr:' + kam); } catch (e) { /* počítadlo hlášení provozu */ }
        Object.keys(stranky).forEach(function (k) {
            if (stranky[k]) stranky[k].classList.toggle('jr-vidno', k === kam);
        });
        zavriKartu(); zavriVrstvy(); mereniPryc();
        if (kam !== 'go') { hledejPryc(); cilAppkyPryc(); }
        if (kam === 'home' || kam === 'list') _vytycuji = false;
        if (kam !== 'go') { var vb = root.querySelector('#ag-jr-vyt-btn'); if (vb) vb.hidden = true; vytOkPryc(); }
        if (bylo === 'hr' && kam !== 'hr') hrKonec();
        if (kam === 'home') {
            if (pohled() === 'kamera' && kameraDo(true)) { /* okno drží kamera */ }
            else { kameraDo(false); mapaDo('#ag-jr-mapa-home'); }
            souhrn();
        } else {
            kameraDo(false);
            if (kam === 'go') mapaDo('#ag-jr-mapa-go'); else if (kam === 'hr') mapaDo('#ag-jr-mapa-hr'); else mapaDo(null);
        }
        if (kam !== bylo && (kam === 'home' || kam === 'go' || kam === 'hr')) window._mapHold = false;   // nová stránka = zase sledovat polohu
        if (kam !== 'go') caraPryc();
        obnovPohledBtn();
        hlidejTik();
    }

    // ---- MAPA V JEDNODUCHÉM REŽIMU (4. 11. 2026) ------------------------------------
    // Prvek #map (Leaflet + vektorová mapa) se PŘESUNE do okna stránky a při odchodu
    // vrátí na původní místo (#map-wrapper). Druhá mapa by stála paměť a stahování
    // znovu; tahle je hotová, s body i polohou. Mimo #map-wrapper se neotáčí podle
    // kompasu (js/map-rotate.js otáčí obal) — v jednoduchém režimu je sever nahoře.
    var _mapaDomov = null, _mapaSlot = null, _cara = null;
    function leafletMapa() { try { return (typeof map !== 'undefined' && map && typeof map.invalidateSize === 'function') ? map : null; } catch (e) { return null; } }
    function mapaDo(sel) {
        var el = document.getElementById('map'), m = leafletMapa();
        var slot = sel ? root.querySelector(sel) : null;
        Array.prototype.forEach.call(root.querySelectorAll('.jr-mapa'), function (s) { s.hidden = !((el && m && s === slot) || (_kamera && s.id === 'ag-jr-mapa-home')); });
        if (!el || !m) return;
        if (!slot) {
            if (_mapaDomov && el.parentNode !== _mapaDomov.parent) {
                try { _mapaDomov.parent.insertBefore(el, _mapaDomov.next && _mapaDomov.next.parentNode === _mapaDomov.parent ? _mapaDomov.next : null); } catch (e) { swallow(e, 'mapaZpet'); }
                setTimeout(function () { try { m.invalidateSize(false); } catch (e) { swallow(e, 'mapaZpetSize'); } }, 30);
            }
            _mapaSlot = null;
            return;
        }
        if (!_mapaDomov || el.parentNode === _mapaDomov.parent) _mapaDomov = { parent: el.parentNode, next: el.nextSibling };
        if (el.parentNode !== slot) slot.insertBefore(el, slot.firstChild);
        var novy = _mapaSlot !== sel;
        _mapaSlot = sel;
        setTimeout(function () {
            try { m.invalidateSize(false); } catch (e) { swallow(e, 'mapaSize'); }
            if (novy && sel === '#ag-jr-mapa-home') naMe(false);
        }, 30);
    }
    function naMe(animuj) {
        var m = leafletMapa(); if (!m || !maFix()) return;
        try { m.setView([userLat, userLng], Math.max(m.getZoom() || 0, 17), { animate: !!animuj }); } catch (e) { swallow(e, 'naMe'); }
    }
    // „Vycentrovat": zapne zpátky sledování polohy (jako #map-recenter v plné appce).
    // V navigaci místo středu na mně ukáže zase celou čáru ke konci.
    function vycentruj() {
        window._mapHold = false;
        var m = leafletMapa();
        if (aktivni === 'go' && _cara && m) { try { m.fitBounds(_cara.getBounds(), { padding: [28, 28], maxZoom: 19, animate: true }); } catch (e) { swallow(e, 'vycentrujGo'); } }
        else naMe(true);
        obnovNaMe();
    }
    // tlačítko „Vycentrovat" jen když mapa nesleduje polohu (uživatel s ní pohnul)
    var _drzi = null;
    function obnovNaMe() {
        var d = !!window._mapHold && !_kamera;
        if (d === _drzi) return;
        _drzi = d;
        Array.prototype.forEach.call(root.querySelectorAll('[data-jr-ja]'), function (b) { b.hidden = !d; });
    }

    // ---- POSUN A ZOOM PRSTEM (14. 11. 2026) -----------------------------------------
    // Leaflet má vlastní tažení vypnuté (logika.js: dragging:false, touchZoom:false) —
    // mapu v plné appce posouvá grafika.js posluchači na #map-container. Jenže v okně
    // jednoduchého režimu #map v #map-container NENÍ, takže se mapou nedalo hnout vůbec.
    // Tady je tedy totéž v malém: jeden prst = posun, dva prsty = zoom kolem středu prstů,
    // myš = tažení a kolečko. Sever je v okně vždy nahoře, takže posun se nepřepočítává.
    var _posunT = 0;                   // kdy naposledy skončil posun (klepnutí hned po něm není klepnutí)
    function bodVOkne(m, x, y) { return m.mouseEventToContainerPoint({ clientX: x, clientY: y }); }
    function hlidejGesta(slot) {
        var g = null;
        var mimo = function (e) { return _kamera || (e.target && e.target.closest && e.target.closest('button, [data-jr-ovl]')); };
        var vzd2 = function (t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1; };
        var stred2 = function (t) { return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 }; };
        var zacni = function (t, m) {
            if (t.length >= 2) g = { dva: true, d: vzd2(t), z: m.getZoom(), pohnul: true };
            else g = { dva: false, x: t[0].clientX, y: t[0].clientY, sx: t[0].clientX, sy: t[0].clientY, pohnul: g ? g.pohnul : false };
        };
        // PODRŽENÍ PRSTU = vzdálenost a azimut ode mě k tomu místu (14. 11. 2026, bod 11)
        var dlouhy = null;
        var zrusDlouhy = function () { if (dlouhy) { clearTimeout(dlouhy); dlouhy = null; } };
        slot.addEventListener('touchstart', function (e) {
            zrusDlouhy();
            if (mimo(e)) return;
            var m = leafletMapa(); if (!m) return;
            zacni(e.touches, m);
            if (e.touches.length === 1) {
                var x = e.touches[0].clientX, y = e.touches[0].clientY;
                dlouhy = setTimeout(function () { dlouhy = null; if (g && !g.dva && !g.pohnul) { g.pohnul = true; _posunT = Date.now(); zmerUPrstu(m, x, y); } }, 550);
            }
        }, { passive: true });
        slot.addEventListener('touchmove', function (e) {
            if (!g) return;
            var m = leafletMapa(); if (!m) return;
            if (e.cancelable) e.preventDefault();
            var t = e.touches;
            if (t.length !== 1 || Math.hypot(t[0].clientX - (g.sx || 0), t[0].clientY - (g.sy || 0)) >= 8) zrusDlouhy();
            try {
                if (g.dva && t.length >= 2) {
                    var z = Math.max(m.getMinZoom(), Math.min(m.getMaxZoom(), g.z + Math.log(vzd2(t) / g.d) / Math.LN2));
                    var c = stred2(t);
                    m.setZoomAround(bodVOkne(m, c.x, c.y), z, { animate: false });
                    window._mapHold = true;
                } else if (!g.dva && t.length === 1) {
                    var dx = t[0].clientX - g.x, dy = t[0].clientY - g.y;
                    if (!g.pohnul && Math.hypot(t[0].clientX - g.sx, t[0].clientY - g.sy) < 8) return;   // chvění prstu při klepnutí
                    g.pohnul = true;
                    m.panBy([-dx, -dy], { animate: false });
                    g.x = t[0].clientX; g.y = t[0].clientY;
                    window._mapHold = true;
                }
            } catch (er) { swallow(er, 'gesto'); }
            obnovNaMe();
        }, { passive: false });
        var konec = function (e) {
            zrusDlouhy();
            if (!g) return;
            var m = leafletMapa();
            if (g.pohnul) _posunT = Date.now();
            if (e.touches && e.touches.length === 1 && m) { g.dva = false; zacni(e.touches, m); g.pohnul = true; return; }
            if (!e.touches || !e.touches.length) g = null;
        };
        slot.addEventListener('touchend', konec);
        slot.addEventListener('touchcancel', konec);
        // myš (počítač, tablet s myší)
        var mys = null;
        slot.addEventListener('mousedown', function (e) {
            if (e.button !== 0 || mimo(e) || !leafletMapa()) return;
            mys = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, pohnul: false };
            var mm = leafletMapa(), mx = e.clientX, my = e.clientY;
            zrusDlouhy();
            dlouhy = setTimeout(function () { dlouhy = null; if (mys && !mys.pohnul) { mys.pohnul = true; _posunT = Date.now(); zmerUPrstu(mm, mx, my); mys = null; } }, 550);
        });
        window.addEventListener('mousemove', function (e) {
            if (!mys) return;
            var m = leafletMapa(); if (!m) { mys = null; return; }
            if (!mys.pohnul && Math.hypot(e.clientX - mys.sx, e.clientY - mys.sy) < 5) return;
            mys.pohnul = true; zrusDlouhy();
            try { m.panBy([mys.x - e.clientX, mys.y - e.clientY], { animate: false }); } catch (er) { swallow(er, 'mys'); }
            mys.x = e.clientX; mys.y = e.clientY;
            window._mapHold = true; obnovNaMe();
        });
        window.addEventListener('mouseup', function () { zrusDlouhy(); if (mys && mys.pohnul) _posunT = Date.now(); mys = null; });
        slot.addEventListener('wheel', function (e) {
            if (mimo(e)) return;
            var m = leafletMapa(); if (!m) return;
            e.preventDefault();
            try {
                var z = Math.max(m.getMinZoom(), Math.min(m.getMaxZoom(), m.getZoom() - Math.sign(e.deltaY) * 0.5));
                m.setZoomAround(bodVOkne(m, e.clientX, e.clientY), z, { animate: false });
            } catch (er) { swallow(er, 'kolecko'); }
            window._mapHold = true; obnovNaMe();
        }, { passive: false });
    }

    // Klepnutí do okna: CAPTURE zastaví událost dřív, než dojde do Leafletu nebo na
    // značku v kameře (jejich vlastní okna by se otevřela POD přebalem, neviditelně).
    // Místo toho se najde bod a ukáže se jeho KARTA. V mapě nejbližší bod do 36 px,
    // v kameře značka, na kterou prst padl.
    function hlidejKlepnutiDoMapy(slot) {
        ['click', 'dblclick', 'contextmenu'].forEach(function (typ) {
            slot.addEventListener(typ, function (e) {
                if (e.target && e.target.closest && e.target.closest('button, [data-jr-ovl]')) return;
                e.stopPropagation(); e.preventDefault();
                if (typ === 'click' && aktivni === 'hr') { if (Date.now() - _posunT >= 350) hrKlepnuti(e); return; }
                if (typ !== 'click' || aktivni !== 'home') return;
                if (Date.now() - _posunT < 350) return;          // konec tažení, ne klepnutí
                try {
                    var nej = null;
                    if (_kamera) {
                        var mk = e.target && e.target.closest && e.target.closest('.ar-marker');
                        if (mk && typeof arPoints !== 'undefined') arPoints.forEach(function (p) { if (!nej && p && p.element === mk) nej = p; });
                    } else {
                        var m = leafletMapa(); if (!m) return;
                        var bodKlik = m.mouseEventToContainerPoint(e), nejD = 36;
                        body().concat(uredni()).forEach(function (p) {
                            if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return;
                            var q = m.latLngToContainerPoint([p.lat, p.lng]);
                            var d = Math.hypot(q.x - bodKlik.x, q.y - bodKlik.y);
                            if (d < nejD) { nejD = d; nej = p; }
                        });
                    }
                    if (nej) otevriKartu(nej); else zavriKartu();
                } catch (er) { swallow(er, 'klikMapa'); }
            }, true);
        });
    }

    // ---- KARTA BODU (14. 11. 2026) ----------------------------------------------------
    function najdiBod(id) {
        var p = null;
        body().concat(uredni()).forEach(function (q) { if (!p && q.id === id) p = q; });
        if (!p) try { if (typeof arPoints !== 'undefined') arPoints.forEach(function (q) { if (!p && q && q.id === id) p = q; }); } catch (e) { swallow(e, 'najdiBod'); }
        return p;
    }
    function otevriKartu(p) {
        var el = root.querySelector('#ag-jr-karta'); if (!el || !p) return;
        karta = p;
        var moje = body().indexOf(p) >= 0 || p.cat === 'CUSTOM';
        var osy = { osaA: 'Y', osaB: 'X', vyska: 'Bpv' }, sys = 'S-JTSK', mi = null;
        try { if (typeof agOsy === 'function') osy = agOsy(); if (typeof agSys === 'function') sys = agSys(); } catch (e) { swallow(e, 'kartaOsy'); }
        try { if (typeof agMistni === 'function') mi = agMistni(p.lat, p.lng); } catch (e) { swallow(e, 'kartaMistni'); }
        var fm = function (v) { try { if (typeof agFmtM === 'function') return agFmtM(v).replace('.', ','); } catch (e) { swallow(e, 'fm'); } return cislo(v, 2); };
        var vyska = (p.vyska != null && isFinite(p.vyska)) ? Number(p.vyska) : null;
        var cluster = (p._arCluster && p._arCluster.length) ? p._arCluster.length : 0;
        var html = '<div class="jr-karta-hl"><b>' + esc(p.name || T('Bod')) + '</b>'
            + '<span class="jr-radek-kat">' + esc(moje ? T('můj bod') : katLabel(p.cat)) + '</span>'
            + '<button type="button" class="jr-karta-x" id="ag-jr-karta-x" aria-label="Zavřít">×</button></div>'
            + '<div class="jr-karta-vzd" id="ag-jr-karta-vzd">' + kartaVzd(p) + '</div>';
        if (mi && isFinite(mi.y) && isFinite(mi.x)) html += '<div class="jr-karta-r">' + esc(sys) + ' <span>' + esc(osy.osaA) + '</span> <b>' + fm(mi.y) + '</b> · <span>' + esc(osy.osaB) + '</span> <b>' + fm(mi.x) + '</b></div>';
        if (vyska != null) html += '<div class="jr-karta-r">' + T('Výška') + ' <span>' + esc(osy.vyska || 'Bpv') + '</span> <b>' + cislo(vyska, 2) + ' m</b></div>';
        if (p.kod) html += '<div class="jr-karta-r">' + T('Kód') + ' <b>' + esc(p.kod) + '</b></div>';
        if (cluster) html += '<div class="jr-karta-r jr-karta-pozn">' + T('Za ním je v záběru ještě {n} dalších bodů — přibliž se nebo je najdi v Navigovat.', { n: cluster }) + '</div>';
        // MÍSTOPIS A STAV (vlastní bodové pole, js/vlastni-pole.js)
        var inf = pole() ? AGPole.info(p.id) : null, stx = pole() ? AGPole.stavText(p.id) : '', stS = pole() ? AGPole.stav(p.id) : null;
        var STAB = (window.AGPole && AGPole.STAB) || {};
        if (inf && (inf.stab || inf.popis)) html += '<div class="jr-karta-r jr-karta-mist">' + (inf.stab ? '<b>' + esc(T(STAB[inf.stab] || inf.stab)) + '</b>' : '') + (inf.stab && inf.popis ? ' · ' : '') + esc(inf.popis || '') + '</div>';
        if (inf && inf.foto) html += '<div class="jr-karta-foto"><img alt="" id="ag-jr-karta-img"><button type="button" class="jr-maly" id="ag-jr-karta-kam">' + T('Fotka přes kameru') + '</button></div>';
        var link = moje ? null : geoUdaje(p);
        if (link) html += '<div class="jr-karta-nacrt" id="ag-jr-karta-nacrt"><span class="jr-karta-pozn">' + T('Načítám místopis ČÚZK…') + '</span></div>';
        html += '<div class="jr-karta-stav">' + (stx ? '<span class="jr-st-' + esc(stS.s) + '">' + esc(stx) + '</span>' : '<span class="jr-karta-pozn">' + T('V terénu zatím neověřen') + '</span>')
            + '<div class="jr-hl-btn"><button type="button" data-st="ok" class="' + (stS && stS.s === 'ok' ? 'on' : '') + '">' + T('Nalezen ✓') + '</button><button type="button" data-st="nenalezen" class="' + (stS && stS.s === 'nenalezen' ? 'on' : '') + '">' + T('Nenalezen') + '</button><button type="button" data-st="znicen" class="' + (stS && stS.s === 'znicen' ? 'on' : '') + '">' + T('Zničen') + '</button></div></div>';
        html += '<div class="jr-karta-akce"><button type="button" class="jr-maly" id="ag-jr-karta-mist">' + (inf ? T('Upravit místopis') : T('Doplnit místopis / fotku')) + '</button></div>';
        html += '<button type="button" class="jr-karta-jit" id="ag-jr-karta-jit">' + ikona('i-navigation') + T('Navigovat sem') + '</button>';
        el.innerHTML = html;
        el.hidden = false;
        Array.prototype.forEach.call(el.querySelectorAll('.jr-karta-stav [data-st]'), function (b) {
            b.addEventListener('click', function (e) { e.stopPropagation(); nastavStav(p.id, b.getAttribute('data-st')); });
        });
        el.querySelector('#ag-jr-karta-mist').addEventListener('click', function (e) {
            e.stopPropagation();
            zajistiPole(function () {
                var cur = AGPole.info(p.id) || {}, st = { stab: cur.stab || null, popis: cur.popis || '', foto: cur.foto || null, az: cur.az != null ? cur.az : null };
                var box = document.createElement('div'); box.className = 'jr-pole-telo';
                el.innerHTML = '<div class="jr-karta-hl"><b>' + esc(p.name || T('Bod')) + '</b><span class="jr-radek-kat">' + T('místopis') + '</span></div>';
                el.appendChild(box);
                poleEditor(box, st, function (ano) {
                    if (ano) { AGPole.setInfo(p.id, { stab: st.stab, popis: (st.popis || '').trim(), foto: st.foto, az: st.az }); toast(T('Místopis uložen.')); }
                    otevriKartu(p);
                });
            });
        });
        if (inf && inf.foto) {
            AGPole.foto(inf.foto).then(function (u) { var im = el.querySelector('#ag-jr-karta-img'); if (u && im) im.src = u; });
            el.querySelector('#ag-jr-karta-kam').addEventListener('click', function (e) { e.stopPropagation(); AGPole.kameraSFotkou(inf.foto, inf.az).catch(function (er) { toast(er.message); }); });
        }
        if (link) nacrtCuzk(link).then(function (j) {
            var box = el.querySelector('#ag-jr-karta-nacrt'); if (!box || karta !== p) return;
            if (!j) { box.innerHTML = '<a href="' + esc(link) + '" target="_blank" rel="noopener">' + T('Místopis ČÚZK (geodetické údaje)') + '</a>'; return; }
            var hl = null; j.img.forEach(function (i) { if (!hl && (i.role === 'nacrt' || i.role === 'detail')) hl = i; }); hl = hl || j.img[0];
            box.innerHTML = '<img src="' + esc(hl.url) + '" alt="' + esc(T('Místopisný náčrt ČÚZK')) + '" referrerpolicy="no-referrer" loading="lazy">'
                + '<a href="' + esc(link) + '" target="_blank" rel="noopener">' + T('Celé geodetické údaje') + '</a>';
        });
        el.querySelector('#ag-jr-karta-x').addEventListener('click', function (e) { e.stopPropagation(); zavriKartu(); });
        el.querySelector('#ag-jr-karta-jit').addEventListener('click', function (e) { e.stopPropagation(); var id = p.id; zavriKartu(); naviguj(id); });
        vibruj(12);
    }
    function kartaVzd(p) {
        if (!maFix()) return T('Čekám na GPS.');
        var d = vzdal(userLat, userLng, p.lat, p.lng), az = azimut(userLat, userLng, p.lat, p.lng);
        return T('{d} od tebe · azimut {a}°', { d: '<b>' + popisD(d) + '</b>', a: cislo(az, 0) });
    }
    function zavriKartu() {
        karta = null;
        var el = root && root.querySelector('#ag-jr-karta');
        if (el) { el.hidden = true; el.innerHTML = ''; }
    }

    // ==== 14. 11. 2026 (2. kolo): MAPA PRO DOHLEDÁVÁNÍ ================================
    // ---- měření podržením prstu ---------------------------------------------------------
    var _mer2 = null;
    function mereniPryc() {
        if (_mer2) { try { _mer2.vrstvy.forEach(function (l) { l.remove(); }); } catch (e) { swallow(e, 'mereniPryc'); } clearTimeout(_mer2.t); _mer2 = null; }
        var el = root && root.querySelector('#ag-jr-mereni'); if (el) el.hidden = true;
    }
    function zmerUPrstu(m, x, y) {
        mereniPryc();
        if (!m || typeof L === 'undefined') return;
        var ll; try { ll = m.containerPointToLatLng(bodVOkne(m, x, y)); } catch (e) { return; }
        var vr = [];
        try { vr.push(L.circleMarker(ll, { radius: 6, color: '#fff', weight: 2, fillColor: '#f59e0b', fillOpacity: 1, interactive: false }).addTo(m)); } catch (e) { swallow(e, 'mereniBod'); }
        var t;
        if (maFix()) {
            try { vr.push(L.polyline([[userLat, userLng], ll], { color: '#f59e0b', weight: 3, dashArray: '4 6', interactive: false }).addTo(m)); } catch (e) { swallow(e, 'mereniCara'); }
            t = T('{d} od tebe · azimut {a}°', { d: '<b>' + popisD(vzdal(userLat, userLng, ll.lat, ll.lng)) + '</b>', a: cislo(azimut(userLat, userLng, ll.lat, ll.lng), 0) });
        } else t = T('Čekám na GPS.');
        var el = root.querySelector('#ag-jr-mereni');
        el.innerHTML = t; el.hidden = false;
        vibruj(15);
        _mer2 = { vrstvy: vr, t: setTimeout(mereniPryc, 5000) };
    }

    // ---- Pro zámek a spuštění funkce plné appky ------------------------------------------
    function proNebo(k, fn) {
        try {
            if (window.AGProZamky && AGProZamky.zamceno(k)) { pauza(); AGProZamky.karta(k); return; }
        } catch (e) { swallow(e, 'proNebo'); }
        fn();
    }
    // „AGProtVyt.open" / „openBalicekZakazky" — když modul ještě není načtený, načte ho (ag/lazy)
    function najdiFn(cesta) {
        var o = window, c = cesta.split('.');
        for (var i = 0; i < c.length; i++) { o = o ? o[c[i]] : null; }
        return typeof o === 'function' ? o : null;
    }
    function spustFn(cesta, src, bezNavratu) {
        pauza(bezNavratu);
        var jdi = function () {
            var f = najdiFn(cesta);
            if (!f) { obnovZPauzy(); toast(T('Nástroj teď není k dispozici.')); return; }
            try { var ctx = cesta.indexOf('.') > 0 ? window[cesta.split('.')[0]] : window; f.call(ctx); } catch (e) { swallow(e, 'spustFn'); obnovZPauzy(); }
            if (_pauza && oknoUprostred()) _pauza.videl = true;
        };
        if (najdiFn(cesta)) { jdi(); return; }
        try { if (window.AGLazy && AGLazy.need) { AGLazy.need(src, jdi); return; } } catch (e) { swallow(e, 'spustFnNeed'); }
        jdi();
    }

    // ---- VRSTVY v okně mapy (bod 7) -------------------------------------------------------
    function zavriVrstvy() { var el = root && root.querySelector('#ag-jr-vrstvy'); if (el) el.hidden = true; }
    function prepniVrstvy() {
        var el = root.querySelector('#ag-jr-vrstvy');
        if (!el.hidden) { el.hidden = true; return; }
        zavriKartu(); mereniPryc();
        vykresliVrstvy(); el.hidden = false;
    }
    function zamek(k) { try { return !!(window.AGProZamky && AGProZamky.zamceno(k)); } catch (e) { return false; } }
    function podklad() { try { return (typeof visSettings !== 'undefined' && visSettings && visSettings.baseLayer === 'ortofoto') ? 'ortofoto' : 'mapa'; } catch (e) { return 'mapa'; } }
    function katastrZap() { try { return !!(typeof visSettings !== 'undefined' && visSettings && visSettings.showKatastr); } catch (e) { return false; } }
    var _kvalitaVid = false;
    function kvalitaZap() { return _kvalitaVid; }
    function vykresliVrstvy() {
        var el = root.querySelector('#ag-jr-vrstvy'), pd = podklad(), Z = '<span class="jr-zamek" aria-label="Pro">' + ikona('i-lock') + '</span>';
        el.innerHTML = '<div class="jr-vr-h">' + T('Podklad') + '</div>'
            + '<div class="jr-vr-seg"><button type="button" data-vr="mapa" class="' + (pd === 'mapa' ? 'on' : '') + '">' + T('Mapa') + '</button>'
            + '<button type="button" data-vr="ortofoto" class="' + (pd === 'ortofoto' ? 'on' : '') + '">' + T('Ortofoto') + '</button></div>'
            + '<button type="button" class="jr-vr-r' + (katastrZap() ? ' on' : '') + '" data-vr="katastr"><span>' + T('Katastr') + (zamek('cadastre-vector') ? Z : '') + '<small>' + T('hranice a čísla parcel') + '</small></span><i></i></button>'
            + '<button type="button" class="jr-vr-r' + (kvalitaZap() ? ' on' : '') + '" data-vr="kvalita"><span>' + T('Kde se dá měřit') + '<small>' + T('kvalita GPS podle budov a lesa') + '</small></span><i></i></button>'
            + '<div class="jr-vr-h">' + T('Přesnost a data') + '</div>'
            + '<button type="button" class="jr-vr-a" data-vr="hrana">' + T('Zpřesnit GPS chůzí po hraně') + (zamek('kalibrace-hranou') ? Z : '') + '</button>'
            + '<button type="button" class="jr-vr-a" data-vr="balicek">' + T('Stáhnout okolí zakázky do telefonu') + (zamek('balicek-zakazky') ? Z : '') + '</button>';
        Array.prototype.forEach.call(el.querySelectorAll('[data-vr]'), function (b) {
            b.addEventListener('click', function (e) { e.stopPropagation(); vrstvaAkce(b.getAttribute('data-vr')); });
        });
    }
    function vrstvaAkce(a) {
        try {
            if (a === 'mapa') { if (window.AGMapaPanel && AGMapaPanel.vektor) AGMapaPanel.vektor(); else if (typeof agMapSetBase === 'function') agMapSetBase('osm'); }
            else if (a === 'ortofoto') { if (typeof agMapSetBase === 'function') agMapSetBase('ortofoto'); }
            else if (a === 'katastr') { if (zamek('cadastre-vector')) { zavriVrstvy(); proNebo('cadastre-vector', function () {}); return; } if (typeof toggleKatastr === 'function') toggleKatastr(); }
            else if (a === 'kvalita') {
                if (window.AGKvalitaGpsMapa && AGKvalitaGpsMapa.posledni && AGKvalitaGpsMapa.posledni()) _kvalitaVid = !!AGKvalitaGpsMapa.prepni();
                else if (typeof window.agOpenKvalitaGpsMapa === 'function') { window.agOpenKvalitaGpsMapa(); _kvalitaVid = true; }
            }
            else if (a === 'hrana') { zavriVrstvy(); otevriHr(); return; }
            else if (a === 'balicek') { zavriVrstvy(); proNebo('balicek-zakazky', function () { spustFn('openBalicekZakazky', 'js/balicek-zakazky.js'); }); return; }
        } catch (e) { swallow(e, 'vrstva:' + a); }
        vibruj(10);
        setTimeout(function () { var m = leafletMapa(); try { if (m) m.invalidateSize(false); } catch (e) { swallow(e, 'vrSize'); } if (!root.querySelector('#ag-jr-vrstvy').hidden) vykresliVrstvy(); }, 250);
    }

    // ---- KVALITA GPS v mapě a stav korekce (bod 8) -----------------------------------------
    // Kruh kolem mé polohy o poloměru přesnosti GPS: zelená do 3 m, oranžová do 8 m, pak červená.
    var _kruh = null;
    function barvaPresnosti(a) { return a <= 3 ? '#22c55e' : (a <= 8 ? '#f59e0b' : '#ef4444'); }
    function presnost() { try { return (typeof currentGpsAccuracy === 'number' && isFinite(currentGpsAccuracy)) ? currentGpsAccuracy : null; } catch (e) { return null; } }
    function kruhGps() {
        var m = leafletMapa(), a = presnost();
        var chce = m && maFix() && a != null && !_kamera && (aktivni === 'home' || aktivni === 'go' || aktivni === 'hr') && !_pauza && typeof L !== 'undefined';
        if (!chce) { if (_kruh) { try { _kruh.remove(); } catch (e) { swallow(e, 'kruhPryc'); } _kruh = null; } return; }
        var c = barvaPresnosti(a);
        try {
            if (!_kruh) _kruh = L.circle([userLat, userLng], { radius: a, color: c, weight: 2, fillColor: c, fillOpacity: 0.12, interactive: false, className: 'jr-gps-kruh' }).addTo(m);
            else { _kruh.setLatLng([userLat, userLng]); _kruh.setRadius(a); _kruh.setStyle({ color: c, fillColor: c }); }
        } catch (e) { swallow(e, 'kruh'); }
    }
    // korekce GPS (posun na známý bod, chůze po hraně, DGPS) — pilulka plné appky je pod přebalem
    function korekceText() {
        try {
            var sh = window.agRefShift;
            if (!sh || !sh.on || !sh.t || Date.now() - sh.t > 20 * 60000) return '';
            var d = Math.hypot((sh.dlat || 0) * 111320, (sh.dlng || 0) * 111320 * Math.cos((userLat || 50) * Math.PI / 180));
            var zdroj = /hrana/.test(sh.src || '') ? T('podle hrany') : (sh.src === 'dgps' ? 'DGPS' : T('na známý bod'));
            return ' · <span class="jr-korekce">' + T('korekce {z} {d} m', { z: zdroj, d: cislo(d, 1) }) + '</span>';
        } catch (e) { return ''; }
    }

    // ---- MÍSTOPIS BODU: editor (nový bod i karta) ------------------------------------------
    // stav editoru: { stab, popis, foto, az } — nic z toho není povinné
    function poleEditor(box, st, onUloz) {
        var STAB = (window.AGPole && AGPole.STAB) || { hreb: 'hřeb', kolik: 'kolík', znak: 'znak (barva)', kamen: 'kámen', jine: 'jiné' };
        box.innerHTML = '<div class="jr-label">' + T('Čím je bod označený') + '</div><div class="jr-chips">'
            + Object.keys(STAB).map(function (k) { return '<button type="button" data-stab="' + k + '" class="' + (st.stab === k ? 'on' : '') + '">' + esc(T(STAB[k])) + '</button>'; }).join('') + '</div>'
            + '<label class="jr-label">' + T('Popis místa') + '<textarea class="jr-vstup jr-popis" rows="2" placeholder="' + esc(T('např. roh plotu, 1,2 m od sloupku')) + '">' + esc(st.popis || '') + '</textarea></label>'
            + '<div class="jr-pole-foto"><button type="button" class="jr-maly" data-foto>' + ikona('i-camera') + ' ' + (st.foto ? T('Vyfotit znovu') : T('Vyfotit místo')) + '</button><img alt="" hidden></div>'
            + (onUloz ? '<div class="jr-pata-rada"><button type="button" class="jr-maly" data-zrus>' + T('Zrušit') + '</button><button type="button" class="jr-ulozit jr-ulozit-maly" data-uloz>' + T('ULOŽIT') + '</button></div>' : '');
        var img = box.querySelector('img');
        if (st.foto && window.AGPole) AGPole.foto(st.foto).then(function (u) { if (u) { img.src = u; img.hidden = false; } });
        Array.prototype.forEach.call(box.querySelectorAll('[data-stab]'), function (b) {
            b.addEventListener('click', function (e) {
                e.stopPropagation();
                st.stab = (st.stab === b.getAttribute('data-stab')) ? null : b.getAttribute('data-stab');
                Array.prototype.forEach.call(box.querySelectorAll('[data-stab]'), function (x) { x.classList.toggle('on', x.getAttribute('data-stab') === st.stab); });
            });
        });
        box.querySelector('.jr-popis').addEventListener('input', function (e) { st.popis = e.target.value; });
        box.querySelector('[data-foto]').addEventListener('click', function (e) {
            e.stopPropagation();
            var go = function () {
                AGPole.porizFoto().then(function (r) { st.foto = r.foto; st.az = r.az; img.src = r.dataUrl; img.hidden = false; }).catch(function (er) { if (er && er.message !== 'zrušeno') toast(er.message); });
            };
            if (window.AGPole) go(); else if (window.AGLazy) AGLazy.need('js/vlastni-pole.js', go);
        });
        if (onUloz) {
            box.querySelector('[data-uloz]').addEventListener('click', function (e) { e.stopPropagation(); onUloz(true); });
            box.querySelector('[data-zrus]').addEventListener('click', function (e) { e.stopPropagation(); onUloz(false); });
        }
    }
    function pole() { return window.AGPole || null; }
    function zajistiPole(cb) { if (window.AGPole) { cb(); return; } try { if (window.AGLazy && AGLazy.need) AGLazy.need('js/vlastni-pole.js', cb); } catch (e) { swallow(e, 'pole'); } }

    // ---- CÍL APPKY = trasa terénem kolem plotů (bod 9) ---------------------------------------
    // Nastaví cíl navigace plné appky (highlightedPointId), takže js/trasa-terenem.js spočítá trasu
    // po cestách a kolem hranic pozemků. Šipka jednoduchého režimu pak míří na další lom trasy.
    var _cilAppky = null;
    function cilAppky(p) {
        try {
            if (typeof highlightedPointId === 'undefined') return;
            if (_cilAppky == null) _cilAppky = { pred: highlightedPointId };
            highlightedPointId = p.id;
            if (typeof drawAllMarkersOnMap === 'function') drawAllMarkersOnMap();
            if (window.AGTrasa && AGTrasa.prepocitej) setTimeout(function () { try { AGTrasa.prepocitej('jednoduchy'); } catch (e) { swallow(e, 'trasa'); } }, 50);
        } catch (e) { swallow(e, 'cilAppky'); }
    }
    function cilAppkyPryc() {
        if (_cilAppky == null) return;
        try { highlightedPointId = _cilAppky.pred || null; if (typeof drawAllMarkersOnMap === 'function') drawAllMarkersOnMap(); if (window.AGTrasa && AGTrasa.prepocitej) AGTrasa.prepocitej('jednoduchy'); } catch (e) { swallow(e, 'cilAppkyPryc'); }
        _cilAppky = null;
    }
    function trasaJede() { try { return !!(cil && window.AGTrasa && AGTrasa.aktivni && AGTrasa.aktivni(cil.id)); } catch (e) { return false; } }

    // ---- HLEDACÍ REŽIM: posledních 10 m (bod 3) ------------------------------------------------
    var _hledej = null, _nejistota = null;
    function hledejPryc() {
        _hledej = null;
        var el = root && root.querySelector('#ag-jr-hledej'); if (el) { el.hidden = true; el.innerHTML = ''; }
        if (_nejistota) { try { _nejistota.remove(); } catch (e) { swallow(e, 'nejistotaPryc'); } _nejistota = null; }
    }
    function hledejTik(d) {
        var el = root.querySelector('#ag-jr-hledej');
        if (!cil || d == null || d > 10) { if (_hledej) hledejPryc(); return; }
        var a = presnost() || 5;
        // kruh nejistoty kolem cíle: bod je někde v něm (GPS ± a)
        var m = leafletMapa();
        try {
            if (m && typeof L !== 'undefined') {
                if (!_nejistota) _nejistota = L.circle([cil.lat, cil.lng], { radius: a, color: '#f59e0b', weight: 2, dashArray: '5 5', fillColor: '#f59e0b', fillOpacity: 0.08, interactive: false }).addTo(m);
                else { _nejistota.setLatLng([cil.lat, cil.lng]); _nejistota.setRadius(a); }
            }
        } catch (e) { swallow(e, 'nejistota'); }
        // vibrace po každém metru blíž (pod 5 m)
        if (_hledej && d < 5 && Math.floor(d) < _hledej.m) vibruj(20);
        if (!_hledej || _hledej.id !== cil.id) {
            _hledej = { id: cil.id, m: Math.floor(d) };
            var inf = pole() ? AGPole.info(cil.id) : null, stx = pole() ? AGPole.stavText(cil.id) : '';
            var STAB = (window.AGPole && AGPole.STAB) || {};
            var h = '<div class="jr-hl-t">' + T('Bod je tady někde blízko — hledej v kruhu ±{a} m.', { a: '<b>' + cislo(a, 1) + '</b>' }) + '</div>';
            if (inf && (inf.stab || inf.popis)) h += '<div class="jr-hl-r">' + (inf.stab ? '<b>' + esc(T(STAB[inf.stab] || inf.stab)) + '</b>' : '') + (inf.stab && inf.popis ? ' · ' : '') + esc(inf.popis || '') + '</div>';
            if (stx) h += '<div class="jr-hl-r jr-hl-stav">' + esc(stx) + '</div>';
            if (inf && inf.foto) h += '<div class="jr-hl-foto"><img alt="" id="ag-jr-hl-img"><div><div id="ag-jr-hl-smer"></div><button type="button" class="jr-maly" id="ag-jr-hl-kam">' + T('Fotka přes kameru') + '</button></div></div>';
            h += '<div class="jr-hl-btn"><button type="button" data-st="ok">' + T('Nalezen ✓') + '</button><button type="button" data-st="nenalezen">' + T('Nenalezen') + '</button><button type="button" data-st="znicen">' + T('Zničen') + '</button></div>';
            el.innerHTML = h; el.hidden = false;
            if (inf && inf.foto) {
                AGPole.foto(inf.foto).then(function (u) { var im = el.querySelector('#ag-jr-hl-img'); if (u && im) im.src = u; });
                el.querySelector('#ag-jr-hl-kam').addEventListener('click', function () { AGPole.kameraSFotkou(inf.foto, inf.az).catch(function (er) { toast(er.message); }); });
            }
            Array.prototype.forEach.call(el.querySelectorAll('[data-st]'), function (b) {
                b.addEventListener('click', function () { nastavStav(cil.id, b.getAttribute('data-st')); _hledej = null; });
            });
            vibruj([20, 40, 20]);
        }
        _hledej.m = Math.min(_hledej.m, Math.floor(d));
        var sm = el.querySelector('#ag-jr-hl-smer'), inf2 = pole() ? AGPole.info(cil.id) : null, h2 = smer();
        if (sm && inf2 && inf2.az != null) {
            var t = T('Fotka míří na {a}°', { a: inf2.az });
            if (h2 != null) { var dd = ((inf2.az - h2) % 360 + 540) % 360 - 180; t = Math.abs(dd) <= 10 ? T('✓ Míříš jako fotka') : (dd > 0 ? T('Otoč se doprava o {a}°', { a: Math.round(dd) }) : T('Otoč se doleva o {a}°', { a: Math.round(-dd) })); }
            if (sm.textContent !== t) sm.textContent = t;
        }
    }
    function nastavStav(id, s) {
        zajistiPole(function () {
            var cur = AGPole.stav(id);
            AGPole.setStav(id, cur && cur.s === s ? null : s);
            vibruj(30);
            toast(cur && cur.s === s ? T('Stav bodu zrušen.') : ({ ok: T('Bod označen jako nalezený.'), nenalezen: T('Bod označen jako nenalezený.'), znicen: T('Bod označen jako zničený.') })[s]);
            if (karta && karta.id === id) otevriKartu(karta);
        });
    }

    // ---- MÍSTOPISNÝ NÁČRT ČÚZK pro úřední bod (bod 10) ---------------------------------------
    // Stejná zásoba i služba jako karta bodu plné appky (js/karta-bodu-plus.js, agNacrtCuzk_v1).
    function geoUdaje(p) {
        try {
            var r = p.rawData || null; if (!r) return null;
            var a = r.attributes || r;
            if (a.GEODETICKE_UDAJE && /^http/.test(String(a.GEODETICKE_UDAJE))) return String(a.GEODETICKE_UDAJE);
            for (var k in a) if (typeof a[k] === 'string' && /^https?:\/\//.test(a[k])) return a[k];
        } catch (e) { swallow(e, 'geoUdaje'); }
        return null;
    }
    function nacrtCuzk(link) {
        try { var all = JSON.parse(localStorage.getItem('agNacrtCuzk_v1') || '{}'), r = all[link]; if (r && Array.isArray(r.img)) return Promise.resolve(r); } catch (e) { swallow(e, 'nacrtCache'); }
        if (navigator.onLine === false) return Promise.resolve(null);
        var api = 'https://ar-geodet-api.ar-geodet.workers.dev';
        try { if (window.AGUcty) api = (typeof AGUcty.apiUrl === 'function' ? AGUcty.apiUrl() : '') || AGUcty.DEFAULT_API || api; } catch (e) { swallow(e, 'nacrtApi'); }
        return fetch(api + '/cuzk/nacrt?u=' + encodeURIComponent(link)).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
            if (!j || !j.ok || !Array.isArray(j.img) || !j.img.length) return null;
            try { var all = JSON.parse(localStorage.getItem('agNacrtCuzk_v1') || '{}'); all[link] = { img: j.img, page: j.page || '', ts: Date.now() }; localStorage.setItem('agNacrtCuzk_v1', JSON.stringify(all)); } catch (e) { swallow(e, 'nacrtPut'); }
            return j;
        }).catch(function () { return null; });
    }

    // ---- MAPA / KAMERA (14. 11. 2026) -------------------------------------------------
    // #camera-container (video + AR značky) se do okna PŘESUNE stejně jako mapa. Zobrazení
    // appky se přepne na „ar" (applyViewMode spustí kameru i značky); zpátky „map" kameru
    // zastaví — BATERIE: kamera jede jen na domovské stránce a jen v pohledu Kamera.
    var _kamera = false, _kamDomov = null;
    function pohled() { try { return localStorage.getItem(POHLED_KEY) === 'kamera' ? 'kamera' : 'mapa'; } catch (e) { return 'mapa'; } }
    function nastavPohled(v) { try { localStorage.setItem(POHLED_KEY, v); } catch (e) { swallow(e, 'nastavPohled'); } }
    function nastavView(v) {
        try {
            if (typeof viewMode === 'undefined' || viewMode === v) return;
            viewMode = v;
            if (typeof applyViewMode === 'function') applyViewMode();
        } catch (e) { swallow(e, 'nastavView'); }
    }
    function kameraDo(zap) {
        var cam = document.getElementById('camera-container');
        var slot = root && root.querySelector('#ag-jr-mapa-home');
        if (zap) {
            if (!cam || !slot || typeof applyViewMode !== 'function') return false;
            if (_kamera && cam.parentNode === slot) return true;
            mapaDo(null);                                // mapa domů (v plné appce teď nebude vidět)
            if (!_kamDomov || cam.parentNode === _kamDomov.parent) _kamDomov = { parent: cam.parentNode, next: cam.nextSibling };
            _kamera = true;
            slot.hidden = false;
            slot.classList.add('jr-kamera');
            slot.insertBefore(cam, slot.firstChild);
            nastavView('ar');
            return true;
        }
        if (!_kamera) return false;
        _kamera = false;
        nastavView('map');
        if (slot) slot.classList.remove('jr-kamera');
        if (cam && _kamDomov && cam.parentNode !== _kamDomov.parent) {
            try { _kamDomov.parent.insertBefore(cam, _kamDomov.next && _kamDomov.next.parentNode === _kamDomov.parent ? _kamDomov.next : null); } catch (e) { swallow(e, 'kameraZpet'); }
        }
        return false;
    }
    function prepniPohled() {
        var nove = pohled() === 'kamera' ? 'mapa' : 'kamera';
        nastavPohled(nove);
        zavriKartu();
        if (nove === 'kamera') { if (!kameraDo(true)) { nastavPohled('mapa'); toast(T('Kamera tu není k dispozici.')); } }
        else { kameraDo(false); mapaDo('#ag-jr-mapa-home'); window._mapHold = false; }
        obnovPohledBtn();
        vibruj(10);
    }
    function obnovPohledBtn() {
        var b = root && root.querySelector('#ag-jr-pohled'); if (!b) return;
        b.innerHTML = _kamera ? (ikona('i-map') + '<span>' + T('Mapa') + '</span>') : (ikona('i-camera') + '<span>' + T('Kamera') + '</span>');
        b.setAttribute('aria-label', _kamera ? T('Přepnout na mapu') : T('Přepnout na kameru'));
        var tip = root.querySelector('#ag-jr-tip');
        if (tip) tip.textContent = _kamera ? T('klepni na značku bodu = informace') : T('klepni na bod = informace');
        obnovNaMe();
    }
    // Kameru může appka sama vypnout (nepovolená kamera → handleCameraError přepne na
    // „map" a ukáže návod; dialog je nad přebalem). Pak okno vrátíme na mapu.
    function hlidejKameru() {
        if (!_kamera) return;
        try {
            if (typeof viewMode !== 'undefined' && viewMode === 'map') {
                _kamera = false;
                var slot = root.querySelector('#ag-jr-mapa-home'); slot.classList.remove('jr-kamera');
                var cam = document.getElementById('camera-container');
                if (cam && _kamDomov && cam.parentNode !== _kamDomov.parent) _kamDomov.parent.insertBefore(cam, _kamDomov.next && _kamDomov.next.parentNode === _kamDomov.parent ? _kamDomov.next : null);
                nastavPohled('mapa');
                if (aktivni === 'home') mapaDo('#ag-jr-mapa-home');
                obnovPohledBtn();
            }
        } catch (e) { swallow(e, 'hlidejKameru'); }
    }

    // ---- NÁSTROJE (14. 11. 2026) ------------------------------------------------------
    // Seznam si NEVEDE vlastní nástroje: čte dlaždice z mřížky #tools-modal a spouští je
    // klepnutím na dlaždici (stejně jako js/nastroje-ukony.js), takže platí práva rolí,
    // zámky Pro i počítání použití. Uživatel si vybere nejvýš 10 — víc by z malého
    // tlačítka udělalo zase celou appku.
    var _nasRezim = 'seznam', _nasVyber = [], _nasFiltr = '';
    function tileKey(t) {
        var dt = t.getAttribute('data-tool'); if (dt) return dt;
        var ms = (t.getAttribute('onclick') || '').match(/([A-Za-z_$][\w$]*)\s*\(/g);
        return ms ? ms[ms.length - 1].replace(/\s*\($/, '') : null;
    }
    function tileLabel(t) {
        var s = t.querySelector('span'), d = document.createElement('div');
        d.innerHTML = ((s ? s.innerHTML : t.innerHTML) || '').replace(/<br\s*\/?>/gi, ' ');
        return (d.textContent || '').replace(/\s+/g, ' ').trim();
    }
    function dlazdice() {
        var out = [], viden = {};
        var tiles = document.querySelectorAll('#tools-modal .tool-grid .tool-tile');
        for (var i = 0; i < tiles.length; i++) {
            var t = tiles[i], k = tileKey(t);
            if (!k || viden[k]) continue;
            if (t.hasAttribute('data-agucty') || t.hasAttribute('data-ag-hidden')) continue;   // role / schované uživatelem
            try { if (window.AGProZamky && AGProZamky.zamceno(k)) continue; } catch (e) { swallow(e, 'pro'); }
            var lab = tileLabel(t); if (!lab) continue;
            viden[k] = 1;
            var svg = t.querySelector('svg');
            out.push({ k: k, label: lab, svg: svg ? svg.outerHTML : '', el: t });
        }
        return out;
    }
    function vybrane() {
        try { var a = JSON.parse(localStorage.getItem(NAS_KEY)); return Array.isArray(a) ? a.slice(0, NAS_MAX) : null; } catch (e) { return null; }
    }
    function ulozVybrane(a) { try { localStorage.setItem(NAS_KEY, JSON.stringify(a.slice(0, NAS_MAX))); } catch (e) { swallow(e, 'ulozVybrane'); } }
    function otevriNastroje() {
        var v = vybrane();
        if (!v || !v.length) {
            // napoprvé: předvybraná základní sada (kolik se vejde), ať stačí potvrdit
            var mam = {}; dlazdice().forEach(function (d) { mam[d.k] = 1; });
            var base = []; try { base = (window.AGReg && AGReg.baseSet()) || []; } catch (e) { swallow(e, 'base'); }
            _nasVyber = base.filter(function (k) { return mam[k]; }).slice(0, NAS_MAX);
            _nasRezim = 'vyber';
        } else _nasRezim = 'seznam';
        _nasFiltr = '';
        var h = root.querySelector('#ag-jr-nas-hledat'); h.value = '';
        root.querySelector('#ag-jr-nas').hidden = false;
        vykresliNastroje();
    }
    function zavriNastroje() {
        var el = root && root.querySelector('#ag-jr-nas'); if (el) el.hidden = true;
    }
    function vykresliNastroje() {
        var box = root.querySelector('#ag-jr-nas-seznam'), pata = root.querySelector('#ag-jr-nas-pata');
        var info = root.querySelector('#ag-jr-nas-info'), h = root.querySelector('#ag-jr-nas-hledat');
        var vse = dlazdice(), html = '';
        if (_nasRezim === 'seznam') {
            root.querySelector('#ag-jr-nas-nadpis').textContent = T('Moje nástroje');
            info.hidden = true; h.hidden = true;
            var podle = {}; vse.forEach(function (d) { podle[d.k] = d; });
            var v = (vybrane() || []).filter(function (k) { return podle[k]; });
            v.forEach(function (k) {
                var d = podle[k];
                html += '<button type="button" class="jr-radek jr-nas-radek" data-jr-nas="' + esc(k) + '">' + d.svg + '<span class="jr-radek-jm">' + esc(d.label) + '</span></button>';
            });
            if (!v.length) html = '<div class="jr-prazdno">' + T('Žádný z vybraných nástrojů tu teď není.') + '</div>';
            box.innerHTML = html;
            pata.innerHTML = '<button type="button" class="jr-maly jr-nas-upravit" id="ag-jr-nas-upravit">' + T('Upravit výběr') + '</button>';
            pata.querySelector('#ag-jr-nas-upravit').addEventListener('click', function () { _nasVyber = (vybrane() || []).slice(); _nasRezim = 'vyber'; vykresliNastroje(); });
            Array.prototype.forEach.call(box.querySelectorAll('[data-jr-nas]'), function (b) {
                b.addEventListener('click', function () { spustNastroj(b.getAttribute('data-jr-nas')); });
            });
            return;
        }
        // výběr
        root.querySelector('#ag-jr-nas-nadpis').textContent = T('Vyber si nástroje');
        info.hidden = false;
        info.innerHTML = T('Vyber nejvýš {max} nástrojů, které budeš používat. Ostatní zůstanou schované. Vybráno: {n}/{max}.', { max: NAS_MAX, n: '<b>' + _nasVyber.length + '</b>' });
        h.hidden = vse.length <= 12;
        var f = _nasFiltr;
        // vybrané nahoře (v pořadí výběru), pak zbytek v pořadí mřížky
        var poradi = _nasVyber.map(function (k) { for (var i = 0; i < vse.length; i++) if (vse[i].k === k) return vse[i]; return null; }).filter(Boolean);
        vse.forEach(function (d) { if (_nasVyber.indexOf(d.k) < 0) poradi.push(d); });
        poradi.forEach(function (d) {
            if (f && d.label.toLowerCase().indexOf(f) < 0) return;
            var on = _nasVyber.indexOf(d.k) >= 0, plno = !on && _nasVyber.length >= NAS_MAX;
            html += '<button type="button" class="jr-radek jr-nas-radek' + (on ? ' jr-nas-on' : '') + (plno ? ' jr-nas-plno' : '') + '" aria-pressed="' + (on ? 'true' : 'false') + '" data-jr-vyb="' + esc(d.k) + '">'
                + d.svg + '<span class="jr-radek-jm">' + esc(d.label) + '</span><span class="jr-nas-check" aria-hidden="true">' + (on ? '✓' : '') + '</span></button>';
        });
        if (!html) html = '<div class="jr-prazdno">' + (vse.length ? T('Žádný nástroj tomu hledání neodpovídá.') : T('Nástroje se ještě načítají — zkus to za chvíli.')) + '</div>';
        box.innerHTML = html;
        pata.innerHTML = '<button type="button" class="jr-ulozit" id="ag-jr-nas-hotovo"' + (_nasVyber.length ? '' : ' disabled') + '>' + (_nasVyber.length ? T('HOTOVO') : T('VYBER ASPOŇ JEDEN')) + '</button>';
        pata.querySelector('#ag-jr-nas-hotovo').addEventListener('click', function () {
            if (!_nasVyber.length) return;
            ulozVybrane(_nasVyber);
            _nasRezim = 'seznam'; _nasFiltr = ''; root.querySelector('#ag-jr-nas-hledat').value = '';
            vykresliNastroje();
        });
        Array.prototype.forEach.call(box.querySelectorAll('[data-jr-vyb]'), function (b) {
            b.addEventListener('click', function () {
                var k = b.getAttribute('data-jr-vyb'), i = _nasVyber.indexOf(k);
                if (i >= 0) _nasVyber.splice(i, 1);
                else if (_nasVyber.length >= NAS_MAX) { toast(T('Nejvýš {n} nástrojů — nejdřív nějaký odeber.', { n: NAS_MAX })); return; }
                else _nasVyber.push(k);
                var sc = box.scrollTop;
                vykresliNastroje();
                box.scrollTop = sc;
            });
        });
    }

    // ---- PAUZA PŘEBALU PO DOBU NÁSTROJE ------------------------------------------------
    // Okna nástrojů mají z-index do 99999, přebal 999995 — nástroj by se otevřel POD ním.
    // Přebal se proto schová (mapa i kamera se vrátí do plné appky, kde s nimi nástroje
    // počítají) a nahoře zůstane tlačítko „Jednoduchý režim". Když nástroj otevřel okno
    // a to se zase zavřelo (uprostřed obrazovky je zase mapa), přebal se vrátí sám.
    var _pauza = null, _pill = null;
    // Nástroje se ZJEDNODUŠENÝM POSTUPEM (14. 11. 2026, výběr uživatele): místo okna plné
    // appky vlastní obrazovka krok za krokem. Počítá ale VŽDY původní nástroj (stejné funkce
    // appky), takže výsledek je stejný jako v plné verzi. „Plná verze nástroje" je na každé
    // obrazovce průvodce.
    var PRUVODCE = { openMeasureModal: otevriMer, openStakeoutModal: otevriVyt, 'kalibrace-hranou': otevriHr };
    function spustNastroj(k, plna) {
        var d = null; dlazdice().forEach(function (x) { if (x.k === k) d = x; });
        if (!d) { toast(T('Nástroj teď není k dispozici.')); return; }
        zavriNastroje();
        if (!plna && PRUVODCE[k]) { PRUVODCE[k](); return; }
        pauza(k === 'kalibrace-hranou' || k === 'startAreaMode');
        if (k === 'brutal-gps') presnaGps();
        try { d.el.click(); } catch (e) { swallow(e, 'spustNastroj'); obnovZPauzy(); return; }
        // okno nástroje se většinou otevře hned — zaznamenat to dřív než první tik hlídače
        // (kdo okno rychle zavře, nesmí zůstat v plné appce)
        if (_pauza && oknoUprostred()) _pauza.videl = true;
    }
    function oknoUprostred() {
        try {
            var el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
            if (!el || el === document.body || el === document.documentElement) return false;
            if (el.closest('#map-container, #camera-container, #ag-jr-pill')) return false;
            return true;
        } catch (e) { return false; }
    }
    // bezNavratu: nástroj pracuje S MAPOU (kalibrace po hraně: čára se klepe do mapy, okno se
    // při tom schová) — hlídač by „prázdný střed = nástroj skončil" vrátil přebal přes mapu
    // uprostřed práce (15. 11. 2026: „kalibrace po hraně blbne"). Zpátky jen tlačítkem nahoře.
    function pauza(bezNavratu) {
        kameraDo(false); mapaDo(null); caraPryc(); zavriKartu();
        if (tick) { clearInterval(tick); tick = null; }
        root.classList.add('jr-pauza');
        document.body.classList.add('ag-jr-pauza');
        zvetsi(true);
        if (!_pill) {
            _pill = document.createElement('button');
            _pill.type = 'button'; _pill.id = 'ag-jr-pill';
            _pill.addEventListener('click', function () { zavriOknaNastroju(); obnovZPauzy(); });
            document.body.appendChild(_pill);
        }
        _pill.innerHTML = '‹ ' + esc(T('Jednoduchý režim'));
        _pill.hidden = false;
        _pauza = { videl: false, prazdno: 0, bez: !!bezNavratu, t: setInterval(function () {
            if (!_pauza || _pauza.bez) return;
            if (oknoUprostred()) { _pauza.videl = true; _pauza.prazdno = 0; return; }
            if (_pauza.videl && ++_pauza.prazdno >= 2) obnovZPauzy();
        }, 300) };
    }
    // ---- PRŮVODCE: ZPŘESNIT GPS CHŮZÍ PO HRANĚ (16. 11. 2026) ---------------------------
    // Okno „Kalibrace chůzí po hraně" je na terénní práci složité a v jednoduchém režimu musel
    // přebal ustoupit plné appce (15. 11. 2026: „kalibraci nejde naklikat v jednoduchém režimu").
    // Tady jsou tři kroky na vlastní obrazovce: 1) klepni hranu do mapy (podklad se sám přepne
    // na ortofoto), 2) JDU a projdi ji, 3) ZAPNOUT ZPŘESNĚNÍ. Počítá VŽDY js/kalibrace-hranou.js
    // (AGHrana.pruvodce) — stejné přichytávání ke katastru, stejný výpočet i hlídání platnosti.
    var _hr = null;   // { krok: 'cara'|'jit'|'chuze'|'vysl', prepnul: bool, info: '' }
    function hrApi() { return (window.AGHrana && AGHrana.pruvodce) ? AGHrana.pruvodce : null; }
    function otevriHr() {
        proNebo('kalibrace-hranou', function () {
            var dal = function () {
                if (!hrApi()) { toast(T('Nástroj teď není k dispozici.')); return; }
                _hr = { krok: 'cara', prepnul: false, info: null };
                ukaz('hr');
                if (podklad() !== 'ortofoto' && navigator.onLine !== false) {
                    try {
                        if (typeof agMapSetBase === 'function') {
                            _hr.vektor = !!(window.AGMapaVektor && AGMapaVektor.stav && AGMapaVektor.stav() === 'zapnuto');
                            agMapSetBase('ortofoto'); _hr.prepnul = true;
                        }
                    } catch (e) { swallow(e, 'hrOrto'); }
                }
                hrApi().zacni(hrVykresli);
                setTimeout(function () { naMe(false); }, 60);
                hrVykresli();
            };
            if (hrApi()) { dal(); return; }
            try {
                if (window.AGLazyTools && AGLazyTools.nacti) { AGLazyTools.nacti('kalibrace-hranou').then(dal, function () { dal(); }); return; }
            } catch (e) { swallow(e, 'hrNacti'); }
            dal();
        });
    }
    function hrKonec() {
        if (!_hr) return;
        var h = _hr; _hr = null;
        try { if (hrApi()) hrApi().konec(); } catch (e) { swallow(e, 'hrKonec'); }
        // podklad zpátky TIŠE: přes panel Mapa by bez signálu vyskočilo „vektorová mapa se nezapnula"
        if (h.prepnul && podklad() === 'ortofoto') {
            try {
                if (typeof agMapSetBase === 'function') agMapSetBase('osm');
                if (h.vektor && window.AGMapaVektor && AGMapaVektor.stav() !== 'zapnuto' && window.AGMapaPanel && AGMapaPanel.vektor) AGMapaPanel.vektor();
            } catch (e) { swallow(e, 'hrPodklad'); }
        }
    }
    function hrKlepnuti(e) {
        if (!_hr || _hr.krok !== 'cara' || !hrApi()) return;
        var m = leafletMapa(); if (!m) return;
        try { if (hrApi().pridej(m.mouseEventToLatLng(e))) vibruj(10); } catch (er) { swallow(er, 'hrKlep'); }
    }
    function korekceZapnuta() {
        try {
            var sh = window.agRefShift; if (!sh || !sh.on) return null;
            var st = window.agRefShiftStav ? window.agRefShiftStav() : null;
            if (st && st.zbyva != null && st.zbyva <= 0) return null;
            var d = Math.hypot((sh.dlat || 0) * 111320, (sh.dlng || 0) * 111320 * Math.cos((sh.lat || userLat || 50) * Math.PI / 180));
            return { d: d, zbyva: st ? st.zbyva : null };
        } catch (e) { return null; }
    }
    function hrVykresli() {
        if (!_hr || !root) return;
        var api = hrApi(); if (!api) return;
        var krok = root.querySelector('#ag-jr-hr-krok'), info = root.querySelector('#ag-jr-hr-info');
        var btn = root.querySelector('#ag-jr-hr-btn'), mala = root.querySelector('#ag-jr-hr-mala');
        var k = function (c, t) { return '<span class="jr-krok-c">' + c + '</span><span>' + t + '</span>'; };
        var tl = function (id, t) { return '<button type="button" class="jr-maly" data-hr="' + id + '">' + t + '</button>'; };
        var h = '', m = '';
        btn.disabled = false;
        root.querySelector('#ag-jr-hr').classList.toggle('jr-hr-bezmapy', _hr.krok === 'vysl');
        if (_hr.krok === 'cara') {
            var c = api.cara();
            krok.innerHTML = k('1/3', c.n === 0 ? T('Klepni do mapy na začátek ostré hrany — obrubník, hrana asfaltu, pata zdi.') : (c.n === 1 ? T('Teď klepni na konec hrany (nebo na roh, kde se lomí).') : T('Další roh, nebo DALŠÍ.')));
            if (c.n >= 2) {
                h = '<b>' + T('{n} body', { n: c.n }) + ' · ' + cislo(c.delka, 0) + ' m</b> · '
                    + (c.uzavrena || c.lomena ? T('roh nebo tvar → zpřesní se všemi směry') : T('rovná hrana → zpřesní se jen napříč hranou'))
                    + (c.kat ? ' · ' + T('přichyceno ke katastru') : '');
                if (c.delka < c.min) { h += '<br><span class="jr-hr-pozor">' + T('Hrana je krátká — potřebuji aspoň {m} m.', { m: c.min }) + '</span>'; btn.disabled = true; }
            } else {
                h = T('Nejlepší je roh nebo celý obvod pozemku. Hrana musí mít aspoň {m} m.', { m: c.min });
                var kz = korekceZapnuta();
                if (kz) { h += '<div class="jr-hr-zap">' + T('Zpřesnění je zapnuté: {d} m', { d: cislo(kz.d, 1) }) + (kz.zbyva != null ? ' · ' + T('platí ještě {n} min', { n: kz.zbyva }) : '') + '</div>'; m += tl('vypnout', T('Vypnout zpřesnění')); }
                btn.disabled = true;
            }
            if (c.n > 0) m = tl('zpet', T('Vrátit bod'));
            if (c.n >= 3 && !c.uzavrena) m += tl('uzavri', T('Uzavřít tvar'));
            btn.textContent = T('DALŠÍ');
        } else if (_hr.krok === 'jit') {
            krok.innerHTML = k('2/3', T('Postav se na zelený začátek, klepni JDU a jdi po hraně až na červený konec.'));
            h = T('Telefon drž volně v ruce, jdi normálním krokem. Když to jde, vrať se i zpátky — vyjde to přesněji.');
            m = tl('cara', T('Změnit hranu'));
            btn.textContent = T('JDU');
        } else if (_hr.krok === 'chuze') {
            krok.innerHTML = k('2/3', T('Jdi po hraně…'));
            h = hrChuzeHtml();
            m = tl('zrusit', T('Zrušit'));
            btn.textContent = T('HOTOVO, SPOČÍTAT');
        } else {
            var r = api.vysledek();
            if (!r || r.err) {
                krok.innerHTML = k('!', T('Nevyšlo to'));
                h = '<div class="jr-hr-pozor">' + esc(r && r.err ? r.err : T('Žádná data z chůze.')) + '</div>';
                btn.textContent = T('ZKUSIT ZNOVU');
                m = tl('cara', T('Změnit hranu'));
            } else {
                var chyba = Math.hypot(r.vE, r.vN), pr = (r.total != null && isFinite(r.total)) ? r.total : r.sterr;
                krok.innerHTML = k('3/3', T('Hotovo'));
                h = '<div class="jr-mer-hlavni">' + cislo(chyba, 1) + ' m</div><div class="jr-mer-pod">' + T('o tolik se tu teď GPS plete') + '</div>'
                    + '<div class="jr-hr-txt">' + (r.mode === '1d' ? T('Po zapnutí budou nové body přesné asi na ±{m} m napříč hranou (podél hrany zůstane chyba GPS).', { m: cislo(pr, 1) }) : T('Po zapnutí budou nové body přesné asi na ±{m} m.', { m: cislo(pr, 1) }))
                    + ' ' + T('Platí asi 20 minut a 300 m odsud.') + '</div>';
                btn.textContent = T('ZAPNOUT ZPŘESNĚNÍ');
                m = tl('znovu', T('Jít znovu'));
            }
        }
        _hr.info = null;
        info.innerHTML = h;
        mala.innerHTML = m; mala.hidden = !m;
        Array.prototype.forEach.call(mala.querySelectorAll('[data-hr]'), function (b) {
            b.addEventListener('click', function () { hrMaly(b.getAttribute('data-hr')); });
        });
    }
    function hrChuzeHtml() {
        var st = hrApi() && hrApi().chuze();
        if (!st) return '';
        var pod = Math.max(0, Math.min(1, Math.min(st.prosel / st.potreba.m, st.n / st.potreba.fixu)));
        var h = '';
        if (st.chyba != null) h += '<div class="jr-mer-hlavni">' + cislo(st.chyba, 1) + ' m</div><div class="jr-mer-pod">' + T('zatím se tu GPS plete o') + '</div>';
        else if (!st.n) h += '<div class="jr-hr-txt">' + (st.bad ? T('Jsi daleko od hrany, nebo je GPS teď nepřesná — dojdi k hraně.') : T('Čekám na první měření — vyraz.')) + '</div>';
        else h += '<div class="jr-hr-txt">' + T('Měřím…') + '</div>';
        h += '<div class="jr-hr-prubeh"><i style="width:' + Math.round(pod * 100) + '%"></i></div>'
            + '<div class="jr-hr-txt">' + T('prošel jsi {a} z {b} m · {n} měření', { a: cislo(st.prosel, 0), b: cislo(st.delka, 0), n: st.n })
            + (pod >= 1 ? ' · <b>' + T('už stačí, klidně můžeš skončit') + '</b>' : '') + '</div>';
        return h;
    }
    function hrTik() {
        if (!_hr || _hr.krok !== 'chuze') return;
        var h = hrChuzeHtml();
        if (h === _hr.info) return;
        _hr.info = h;
        var el = root.querySelector('#ag-jr-hr-info'); if (el) el.innerHTML = h;
    }
    function hrMaly(a) {
        var api = hrApi(); if (!_hr || !api) return;
        if (a === 'zpet') api.vratBod();
        else if (a === 'uzavri') api.uzavri();
        else if (a === 'vypnout') { api.vypni(); }
        else if (a === 'cara') { api.zacni(hrVykresli); _hr.krok = 'cara'; }
        else if (a === 'zrusit') { api.spocitej(); _hr.krok = 'jit'; }
        else if (a === 'znovu') { _hr.krok = 'jit'; }
        vibruj(8);
        hrVykresli();
    }
    function hrKlik() {
        var api = hrApi(); if (!_hr || !api) return;
        if (_hr.krok === 'cara') { api.hotovaCara(); _hr.krok = 'jit'; }
        else if (_hr.krok === 'jit') {
            if (!maFix()) { toast(T('Čekám na GPS.')); return; }
            if (!api.jdi()) return;
            _hr.krok = 'chuze'; window._mapHold = false; naMe(true);
        } else if (_hr.krok === 'chuze') { api.spocitej(); _hr.krok = 'vysl'; }
        else {
            var r = api.vysledek();
            if (!r || r.err) { _hr.krok = 'jit'; }
            else { api.zapni(); vibruj([20, 40, 20]); zpet('home'); return; }
        }
        vibruj(12);
        hrVykresli();
    }
    // ---- PRŮVODCE: ZMĚŘIT VZDÁLENOST ----------------------------------------------------
    // Body A a B ukládá setMeasurePoint() plné appky a výsledek čte z jejího okna (#meas-*):
    // stejný výpočet (vodorovně, převýšení z GPS výšek, šikmo) jako v Měření vzdálenosti.
    var _mer = null;
    function otevriMer() {
        _mer = { krok: 'A', a: null };
        try { if (typeof resetMeasure === 'function') resetMeasure(); } catch (e) { swallow(e, 'merReset'); }
        ukaz('mer');
        merVykresli();
    }
    function merVykresli() {
        var k = root.querySelector('#ag-jr-mer-krok'), v = root.querySelector('#ag-jr-mer-vysl'), b = root.querySelector('#ag-jr-mer-btn');
        if (_mer.krok === 'A') {
            k.innerHTML = '<span class="jr-krok-c">1/2</span>' + T('Stoupni si na první místo a klepni na tlačítko.');
            v.innerHTML = ''; v.hidden = true;
            b.textContent = T('TADY JE ZAČÁTEK');
        } else if (_mer.krok === 'B') {
            k.innerHTML = '<span class="jr-krok-c">2/2</span>' + T('Dojdi na druhé místo a klepni na tlačítko.');
            v.hidden = false; merTik();
            b.textContent = T('TADY JE KONEC');
        } else {
            k.innerHTML = '<span class="jr-krok-c">✓</span>' + T('Hotovo.');
            var cti = function (id) { var e = document.getElementById(id); return e ? e.textContent.trim() : '—'; };
            v.hidden = false;
            v.innerHTML = '<div class="jr-mer-hlavni">' + esc(cti('meas-horiz')).replace('.', ',') + '</div>'
                + '<div class="jr-mer-pod">' + T('vodorovně') + '</div>'
                + '<div class="jr-mer-r">' + T('Převýšení') + ' <b>' + esc(cti('meas-elev')).replace('.', ',') + '</b></div>'
                + '<div class="jr-mer-r">' + T('Šikmo') + ' <b>' + esc(cti('meas-slant')).replace('.', ',') + '</b></div>';
            b.textContent = T('MĚŘIT ZNOVU');
        }
        merTik();
    }
    function merTik() {
        var b = root.querySelector('#ag-jr-mer-btn'); if (!b || !_mer) return;
        b.disabled = (_mer.krok !== 'hotovo') && !maFix();
        if (_mer.krok === 'B' && _mer.a) {
            var v = root.querySelector('#ag-jr-mer-vysl');
            var t = maFix() ? ('<div class="jr-mer-hlavni">' + popisD(vzdal(_mer.a.lat, _mer.a.lng, userLat, userLng)) + '</div><div class="jr-mer-pod">' + T('od začátku (zatím)') + '</div>') : '<div class="jr-mer-pod">' + T('Čekám na GPS.') + '</div>';
            if (v.innerHTML !== t) v.innerHTML = t;
        }
    }
    function merKlik() {
        if (!_mer) return;
        if (_mer.krok === 'hotovo') { otevriMer(); return; }
        if (!maFix() || typeof setMeasurePoint !== 'function') { toast(T('Čekám na GPS.')); return; }
        try { setMeasurePoint(_mer.krok); } catch (e) { swallow(e, 'merBod'); return; }
        vibruj(30);
        if (_mer.krok === 'A') { _mer.a = { lat: userLat, lng: userLng }; _mer.krok = 'B'; }
        else _mer.krok = 'hotovo';
        merVykresli();
    }

    // ---- PRŮVODCE: VYTYČIT BODY -----------------------------------------------------
    // Seznam a odškrtnutí jsou z js/vytycovani.js (stakeoutCandidates, isStaked,
    // toggleStaked — ten zapíše i dosaženou přesnost do protokolu), navigace je šipka
    // jednoduchého režimu. Po „Vytyčeno" jde rovnou na nejbližší další nevytyčený bod.
    var _vytycuji = false;
    function vytOk() { return typeof stakeoutCandidates === 'function' && typeof isStaked === 'function' && typeof toggleStaked === 'function'; }
    function otevriVyt() {
        if (!vytOk()) {
            if (window.AGLazy && AGLazy.need) { try { AGLazy.need('js/vytycovani.js', function () { if (vytOk()) otevriVyt(); }); } catch (e) { swallow(e, 'vytNeed'); } }
            return;
        }
        _vytycuji = true;
        ukaz('vyt');
        vytVykresli();
    }
    function vytKandidati() {
        var c = []; try { c = stakeoutCandidates(); } catch (e) { swallow(e, 'vytKand'); }
        return c.map(function (p) { return { p: p, d: maFix() ? vzdal(userLat, userLng, p.lat, p.lng) : null, hotovo: isStaked(p.id) }; })
            .sort(function (a, b) { if (a.hotovo !== b.hotovo) return a.hotovo ? 1 : -1; return (a.d == null || b.d == null) ? 0 : a.d - b.d; });
    }
    function vytVykresli() {
        var box = root.querySelector('#ag-jr-vyt-seznam'), st = root.querySelector('#ag-jr-vyt-stav');
        var k = vytKandidati(), hot = k.filter(function (x) { return x.hotovo; }).length, html = '';
        st.innerHTML = k.length ? T('Vytyčeno {h} z {n}. Klepni na bod — šipka tě k němu dovede.', { h: '<b>' + hot + '</b>', n: '<b>' + k.length + '</b>' }) : '';
        if (!k.length) html = '<div class="jr-prazdno">' + T('V zakázce nejsou body k vytyčení. Nahraj je v Celé appce (import souboru) nebo je přidej tlačítkem Přidat bod.') + '</div>';
        k.forEach(function (x) {
            html += '<button type="button" class="jr-radek' + (x.hotovo ? ' jr-vyt-hotovo' : '') + '" data-jr-vyt="' + esc(x.p.id) + '">'
                + '<span class="jr-radek-jm">' + (x.hotovo ? '✓ ' : '') + esc(x.p.name || T('Bod')) + '</span>'
                + '<span class="jr-radek-vzd" data-jr-vd="' + esc(x.p.id) + '">' + popisD(x.d) + '</span></button>';
        });
        box.innerHTML = html;
        Array.prototype.forEach.call(box.querySelectorAll('[data-jr-vyt]'), function (b) {
            b.addEventListener('click', function () { naviguj(b.getAttribute('data-jr-vyt')); });
        });
    }
    function vytTik() {
        if (!maFix()) return;
        Array.prototype.forEach.call(root.querySelectorAll('#ag-jr-vyt-seznam [data-jr-vd]'), function (s) {
            var p = najdiBod(s.getAttribute('data-jr-vd')); if (!p) return;
            var t = popisD(vzdal(userLat, userLng, p.lat, p.lng)); if (s.textContent !== t) s.textContent = t;
        });
    }
    function vytBod(id) { try { if (typeof arPoints !== 'undefined') for (var i = 0; i < arPoints.length; i++) if (arPoints[i] && arPoints[i].id === id) return arPoints[i]; } catch (e) { swallow(e, 'vytBod'); } return null; }
    function vytBtn() {
        var b = root && root.querySelector('#ag-jr-vyt-btn'); if (!b) return;
        b.hidden = !(_vytycuji && cil && vytOk());
        if (b.hidden) return;
        var h = isStaked(cil.id);
        b.textContent = h ? T('✓ VYTYČENO — zrušit') : T('VYTYČENO ✓');
        b.classList.toggle('jr-vyt-zrus', h);
    }
    function vytKlik() {
        if (!cil || !vytOk()) return;
        var p = vytBod(cil.id) || cil, bylo = isStaked(p.id);
        try { toggleStaked(p); } catch (e) { swallow(e, 'vytToggle'); return; }
        if (bylo) { vytBtn(); return; }
        vibruj([30, 40, 30]);
        // místo okamžitého skoku na další bod: „✓ vytyčen" + Vyfotit kolík + Další bod (14. 11. 2026, bod 5)
        var dalsi = vytKandidati().filter(function (x) { return !x.hotovo; })[0];
        var ok = root.querySelector('#ag-jr-vyt-ok'), b = root.querySelector('#ag-jr-vyt-btn');
        b.hidden = true;
        ok.innerHTML = '<div class="jr-vyt-ok-t">' + T('✓ Bod {n} vytyčen.', { n: esc(cil.name || '') }) + '</div>'
            + '<div class="jr-pata-rada"><button type="button" class="jr-maly" id="ag-jr-vyt-foto">' + ikona('i-camera') + ' ' + T('Vyfotit kolík') + '</button>'
            + '<button type="button" class="jr-ulozit jr-ulozit-maly" id="ag-jr-vyt-dalsi">' + (dalsi ? T('DALŠÍ: {d}', { d: esc(dalsi.p.name || '') }) : T('HOTOVO')) + '</button></div>';
        ok.hidden = false;
        var id = p.id;
        ok.querySelector('#ag-jr-vyt-foto').addEventListener('click', function () {
            zajistiPole(function () {
                AGPole.porizFoto().then(function (r) {
                    // k záznamu vytyčení (js/vytycovani.js stakeoutData) — veze se se zakázkou, protokol ho zná
                    try { if (typeof stakeoutData !== 'undefined' && stakeoutData[id]) { stakeoutData[id].foto = r.foto; stakeoutData[id].fotoAz = r.az; if (typeof saveStakeout === 'function') saveStakeout(); } } catch (e) { swallow(e, 'vytFoto'); }
                    AGPole.setInfo('vyt:' + id, { foto: r.foto, az: r.az });
                    toast(T('Fotka kolíku uložena.'));
                    var fb = ok.querySelector('#ag-jr-vyt-foto'); if (fb) fb.innerHTML = '✓ ' + T('Vyfoceno');
                }).catch(function (er) { if (er && er.message !== 'zrušeno') toast(er.message); });
            });
        });
        ok.querySelector('#ag-jr-vyt-dalsi').addEventListener('click', function () {
            vytOkPryc();
            var d2 = vytKandidati().filter(function (x) { return !x.hotovo; })[0];
            if (d2) naviguj(d2.p.id);
            else { toast(T('Všechny body jsou vytyčené.')); cil = null; otevriVyt(); }
        });
    }
    function vytOkPryc() { var ok = root && root.querySelector('#ag-jr-vyt-ok'); if (ok) { ok.hidden = true; ok.innerHTML = ''; } }

    // ---- PŘESNÁ GPS: stejné okno, jednodušší podoba ------------------------------------
    // Měření (zahřátí, filtry, otáčení o 90°, vážený průměr) zůstává beze změny — jen se
    // pod body.ag-jr-pauza schovají vysvětlivky, statistiky a opakovaná sezení
    // (css/jednoduchy-rezim.css), nahoru přibude krátký návod a název se předvyplní.
    function presnaGps() {
        var n = 0, t = setInterval(function () {
            var ov = document.getElementById('ag-bgps-overlay');
            if (ov || ++n > 30) clearInterval(t);
            if (!ov) return;
            if (!ov.querySelector('.bgps-jr-tip')) {
                var tip = document.createElement('div');
                tip.className = 'bgps-jr-tip';
                tip.innerHTML = T('Polož telefon displejem nahoru <b>středem na bod</b> a klepni na <b>Spustit</b>. Když appka řekne, otoč ho o 90°. Pak <b>Uložit bod</b>.');
                var top = ov.querySelector('.bgps-top');
                if (top && top.parentNode) top.parentNode.insertBefore(tip, top.nextSibling);
            }
            var nm = ov.querySelector('#bgps-name');
            if (nm && !nm.value) nm.value = navrhNazev();
        }, 100);
    }

    // NÁSTROJ V JEDNODUCHÉM REŽIMU (14. 11. 2026, přání: „nástroje by mohly mít zjednodušenou
    // podobu, ale stejnou funkčnost"): po dobu nástroje se písmo appky zvětší o 15 % (násobí se
    // volba uživatele z Nastavení, ne přepisuje) a css/jednoduchy-rezim.css pod třídou
    // body.ag-jr-pauza zvětší tlačítka a políčka v oknech nástrojů. Funkce ani postup se nemění.
    var ZVETSENI = 1.15, _pismoPred = null;
    function zvetsi(zap) {
        var de = document.documentElement;
        try {
            if (zap && _pismoPred == null) {
                _pismoPred = de.style.getPropertyValue('--ag-font-scale') || '';
                var v = parseFloat(getComputedStyle(de).getPropertyValue('--ag-font-scale')) || 1;
                de.style.setProperty('--ag-font-scale', String(Math.round(v * ZVETSENI * 100) / 100));
            } else if (!zap && _pismoPred != null) {
                if (_pismoPred) de.style.setProperty('--ag-font-scale', _pismoPred); else de.style.removeProperty('--ag-font-scale');
                _pismoPred = null;
            }
        } catch (e) { swallow(e, 'zvetsi'); }
    }
    // Ruční návrat tlačítkem: okno nástroje by jinak zůstalo otevřené pod přebalem
    // a vyskočilo by při příštím nástroji (a hlídač návratu by ho bral za nový nástroj).
    function zavriOknaNastroju() {
        try {
            // kalibrace po hraně: rozklepaná čára (lišta „Zrušit" nad mapou) by zůstala viset
            // pod přebalem a dál chytala klepnutí do mapy
            var hx = document.getElementById('ag-hr-bar-x'); if (hx) hx.click();
            var hm = document.getElementById('ag-hr-modal'); if (hm && hm.style.display !== 'none' && !document.getElementById('ag-hr-bar')) hm.style.display = 'none';
            Array.prototype.forEach.call(document.querySelectorAll('.modal-overlay'), function (m) {
                if (m.style.display && m.style.display !== 'none') m.style.display = 'none';
                m.classList.remove('open');
            });
            var bg = document.getElementById('ag-bgps-overlay');
            if (bg && bg.classList.contains('on')) { var x = bg.querySelector('#bgps-close'); if (x) x.click(); }
        } catch (e) { swallow(e, 'zavriOkna'); }
    }
    function obnovZPauzy() {
        if (_pauza) { clearInterval(_pauza.t); _pauza = null; }
        if (_pill) _pill.hidden = true;
        document.body.classList.remove('ag-jr-pauza');
        zvetsi(false);
        if (!root || !zapnuto()) return;
        root.classList.remove('jr-pauza');
        ukaz(aktivni);
    }

    function caraPryc() {
        if (_cara) { try { _cara.remove(); } catch (e) { swallow(e, 'caraPryc'); } _cara = null; }
    }
    function cara() {
        var m = leafletMapa(); if (!m || !cil || !maFix() || typeof L === 'undefined') return;
        if (trasaJede()) { if (_cara) caraPryc(); return; }   // trasu terénem kreslí js/trasa-terenem.js sám
        var ll = [[userLat, userLng], [cil.lat, cil.lng]];
        try {
            if (!_cara) {
                _cara = L.polyline(ll, { color: '#f59e0b', weight: 4, dashArray: '8 8', interactive: false }).addTo(m);
                m.fitBounds(_cara.getBounds(), { padding: [28, 28], maxZoom: 19, animate: false });
            } else _cara.setLatLngs(ll);
        } catch (e) { swallow(e, 'cara'); }
    }
    // jedna řádka nad tlačítky: kolik bodů mám a který jsem uložil naposledy
    function souhrn() {
        var el = root && root.querySelector('#ag-jr-souhrn'); if (!el) return;
        var b = body(), t = '';
        if (b.length) {
            var posl = b[b.length - 1];
            t = T('Bodů v zakázce: {n} · naposledy {p}', { n: '<b>' + b.length + '</b>', p: '<b>' + esc(posl.name || T('Bod')) + '</b>' });
        }
        el.innerHTML = t;
        el.hidden = !t;
    }
    function poslatBod() {
        if (!cil) return;
        var nazev = cil.name || T('Bod');
        try { if (window.AGHledat && AGHledat.sdilej) { AGHledat.sdilej(cil.lat, cil.lng, nazev); return; } } catch (e) { swallow(e, 'poslat'); }
        var t = nazev + ' — ' + cil.lat.toFixed(6) + ', ' + cil.lng.toFixed(6);
        try { if (navigator.share) { navigator.share({ title: nazev, text: t }).catch(function () { /* zrušeno */ }); return; } } catch (e) { swallow(e, 'share'); }
        try { if (navigator.clipboard) { navigator.clipboard.writeText(t); toast(T('Zkopírováno') + ': ' + t); return; } } catch (e) { swallow(e, 'clip'); }
        toast(t);
    }
    function zpet(kam) {
        if (kam === 'list' && _vytycuji) { cil = null; doma = false; otevriVyt(); return; }
        if (kam === 'home') { zrusMereni(); _vytycuji = false; }
        if (kam === 'list') { cil = null; doma = false; }
        ukaz(kam);
        if (kam === 'list') vykresliSeznam();
    }

    // Interval běží jen tam, kde se čísla opravdu mění (seznam, navigace, měření).
    function hlidejTik() {
        var chce = (aktivni === 'list' || aktivni === 'go' || avgT != null || aktivni === 'home' || aktivni === 'mer' || aktivni === 'vyt' || aktivni === 'hr');
        if (chce && !tick) tick = setInterval(tikni, TICK_MS);
        if (!chce && tick) { clearInterval(tick); tick = null; }
    }

    function tikni() {
        stavGps();
        hlidejKameru();
        kruhGps();
        if (aktivni === 'home' || aktivni === 'go' || aktivni === 'hr') obnovNaMe();
        if (karta) { var kv = root.querySelector('#ag-jr-karta-vzd'), kt = kartaVzd(karta); if (kv && kv.innerHTML !== kt) kv.innerHTML = kt; }
        if (aktivni === 'list') obnovVzdalenosti();
        if (aktivni === 'go') vykresliNavigaci();
        if (aktivni === 'mer') merTik();
        if (aktivni === 'vyt') vytTik();
        if (aktivni === 'hr') hrTik();
    }

    // Přepisuje se JEN při změně textu. Tik jede 5x/s, ale ± se mění nejvýš
    // jednou za sekundu — bez téhle stráže by se čtyři prvky přepisovaly
    // (a přepočítávaly rozvržení) 20x/s pro nic.
    var _stavText = null;
    function stavGps() {
        var txt, bez;
        if (!maFix()) { txt = 'Hledám GPS…'; bez = true; }
        else {
            var a = 0;
            try { a = (typeof currentGpsAccuracy === 'number' && isFinite(currentGpsAccuracy)) ? currentGpsAccuracy : 0; } catch (e) { swallow(e, 'stavGps'); }
            txt = 'GPS ± <b>' + cislo(a, 1) + ' m</b>' + korekceText(); bez = false;
        }
        if (txt === _stavText) return;
        _stavText = txt;
        ['#ag-jr-stav', '#ag-jr-stav2', '#ag-jr-stav3', '#ag-jr-stav4', '#ag-jr-stav5', '#ag-jr-stav6', '#ag-jr-stav7'].forEach(function (sel) {
            var el = root.querySelector(sel); if (!el) return;
            el.innerHTML = txt;
            el.classList.toggle('jr-bez', bez);
        });
    }

    // ---- NOVÝ BOD ----------------------------------------------------------------
    var _novyPole = null;
    function otevriNovy() {
        novy = null;
        zrusMereni();
        root.querySelector('#ag-jr-nazev').value = navrhNazev();
        root.querySelector('#ag-jr-y').value = '';
        root.querySelector('#ag-jr-x').value = '';
        root.querySelector('#ag-jr-rucne').hidden = true;
        root.querySelector('#ag-jr-zgps').classList.remove('jr-vybrano');
        root.querySelector('#ag-jr-zruky').classList.remove('jr-vybrano');
        vysledek('', false);
        prepocitejUlozit();
        _novyPole = { stab: null, popis: '', foto: null, az: null };
        var pd = root.querySelector('#ag-jr-pole'); pd.open = false;
        poleEditor(root.querySelector('#ag-jr-pole-telo'), _novyPole, null);
        ukaz('new');
    }

    // Předvyplněný název: nejdřív série appky (tu vede i „Nový bod" v plné appce,
    // takže si obě cesty nečíslují každá po svém). Když série ještě není — třeba
    // body přišly importem — dopočítá se z NEJVYŠŠÍHO čísla v zakázce. Jinak by
    // uživatel jednoduchého režimu musel číslo vymyslet, a to je přesně ta práce,
    // kterou mu tenhle režim má sundat.
    function navrhNazev() {
        try { if (typeof window.agNextSerieName === 'function') { var n = window.agNextSerieName(); if (n) return n; } } catch (e) { swallow(e, 'navrhNazev'); }
        var max = null, pad = 0, prefix = '';
        body().forEach(function (p) {
            var m = /^(.*?)(\d{1,9})$/.exec(String(p.name || '').trim());
            if (!m) return;
            var v = parseInt(m[2], 10);
            if (max == null || v > max) { max = v; pad = m[2].length; prefix = m[1]; }
        });
        if (max == null) return '';
        var kand = prefix + String(max + 1).padStart(pad, '0');
        var obsazeno = body().some(function (p) { return p.name === kand; });
        return obsazeno ? '' : kand;
    }

    function vysledek(html, chyba) {
        var v = root.querySelector('#ag-jr-vysledek');
        v.innerHTML = html;
        v.hidden = !html;
        v.classList.toggle('jr-chyba', !!chyba);
    }

    // Zamčené tlačítko bez důvodu je past: na obrazovce nic jiného není, takže se
    // nemá čeho chytit. Popisek proto říká, CO ještě chybí.
    function prepocitejUlozit() {
        var jm = root.querySelector('#ag-jr-nazev').value.trim();
        var maSouradnice = !!(novy && isFinite(novy.lat) && isFinite(novy.lng));
        var b = root.querySelector('#ag-jr-ulozit');
        b.disabled = !(jm && maSouradnice);
        b.innerText = !maSouradnice ? 'NEJDŘÍV SOUŘADNICE' : (!jm ? 'ZADEJ NÁZEV BODU' : 'ULOŽIT');
    }

    function prepniRucne() {
        zrusMereni();
        novy = null;
        root.querySelector('#ag-jr-zgps').classList.remove('jr-vybrano');
        root.querySelector('#ag-jr-zruky').classList.add('jr-vybrano');
        root.querySelector('#ag-jr-rucne').hidden = false;
        vysledek('', false);
        rucneZmena();
        try { root.querySelector('#ag-jr-y').focus(); } catch (e) { swallow(e, 'prepniRucne'); }
    }

    function cti(id) {
        var el = root.querySelector(id);
        var s = String(el && el.value != null ? el.value : '').replace(/\s/g, '').replace(',', '.');
        return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : NaN;
    }

    function rucneZmena() {
        var y = cti('#ag-jr-y'), x = cti('#ag-jr-x');
        if (!isFinite(y) || !isFinite(x)) { novy = null; vysledek('', false); prepocitejUlozit(); return; }
        var c = null;
        try { if (typeof sjtskToLatLng === 'function') c = mistniToLatLng(y, x); } catch (e) { swallow(e, 'rucneZmena'); }
        if (!c || !isFinite(c.lat) || !isFinite(c.lng)) { novy = null; vysledek('Souřadnice se nepodařilo převést.', true); prepocitejUlozit(); return; }
        novy = { lat: c.lat, lng: c.lng, acc: null, vyska: null, zpusob: 'ruc' };
        var kde = maFix() ? (' — ' + T('od tebe {d}', { d: '<b>' + cislo(vzdal(userLat, userLng, c.lat, c.lng), 1) + ' m</b>' })) : '';
        vysledek(T('Zadáno ručně') + kde + '.', false);
        prepocitejUlozit();
    }

    // Průměrování GPS: 6 s, vzorky bereme z polohy, kterou appka už sleduje
    // (watchPosition v logika.js) — druhý watchPosition by jen žral baterii a
    // vracel by přesně totéž.
    function zmerGps() {
        if (avgT) { dokonciMereni(); return; }             // druhé klepnutí = „stačilo"
        if (!maFix()) { vysledek('GPS zatím nemá polohu. Počkej pár vteřin venku pod nebem.', true); return; }
        novy = null;
        var vb = root.querySelector('#ag-jr-vyska'); if (vb) { vb.innerHTML = ''; vb.hidden = true; }
        root.querySelector('#ag-jr-zruky').classList.remove('jr-vybrano');
        root.querySelector('#ag-jr-zgps').classList.add('jr-vybrano');
        root.querySelector('#ag-jr-rucne').hidden = true;
        avgVzorky = [];
        avgDo = Date.now() + doba() * 1000;
        prepocitejUlozit();
        avgT = setInterval(function () {
            if (maFix()) {
                var acc = null, alt = null;
                try { acc = (typeof currentGpsAccuracy === 'number' && isFinite(currentGpsAccuracy)) ? currentGpsAccuracy : null; } catch (e) { swallow(e, 'zmerGps'); }
                try { alt = (typeof userAlt !== 'undefined' && userAlt != null && isFinite(userAlt)) ? userAlt : null; } catch (e) { swallow(e, 'zmerGps'); }
                var p = avgVzorky[avgVzorky.length - 1];
                if (!p || p.lat !== userLat || p.lng !== userLng) avgVzorky.push({ lat: userLat, lng: userLng, acc: acc, alt: alt });
            }
            var zbyva = Math.max(0, Math.ceil((avgDo - Date.now()) / 1000));
            vysledek(T('Měřím… ještě {s} ({n} vzorků). Stůj na místě — klepnutím na „Z GPS" to ukončíš dřív.', { s: '<b>' + zbyva + ' s</b>', n: avgVzorky.length }), false);
            if (Date.now() >= avgDo) dokonciMereni();
        }, 250);
        hlidejTik();
        vysledek(T('Měřím… ještě {s} (0 vzorků). Stůj na místě.', { s: '<b>' + doba() + ' s</b>' }), false);
    }

    function obnovDobu() {
        var d = doba();
        Array.prototype.forEach.call(root.querySelectorAll('[data-doba]'), function (b) { var on = parseInt(b.getAttribute('data-doba'), 10) === d; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    }
    function zrusMereni() {
        var vb = root && root.querySelector('#ag-jr-vyska'); if (vb) { vb.innerHTML = ''; vb.hidden = true; }
        if (avgT) { clearInterval(avgT); avgT = null; }
        avgVzorky = [];
        hlidejTik();
    }

    function dokonciMereni() {
        if (avgT) { clearInterval(avgT); avgT = null; }
        hlidejTik();
        var n = avgVzorky.length;
        if (!n) { vysledek('Za dobu měření nepřišla ani jedna poloha. Zkus to venku pod nebem.', true); prepocitejUlozit(); return; }
        var sLat = 0, sLng = 0, sAcc = 0, nAcc = 0, sAlt = 0, nAlt = 0, i;
        for (i = 0; i < n; i++) {
            sLat += avgVzorky[i].lat; sLng += avgVzorky[i].lng;
            if (avgVzorky[i].acc != null) { sAcc += avgVzorky[i].acc; nAcc++; }
            if (avgVzorky[i].alt != null) { sAlt += avgVzorky[i].alt; nAlt++; }
        }
        var lat = sLat / n, lng = sLng / n;
        var acc = nAcc ? sAcc / nAcc : null;
        // rozptyl vzorků kolem průměru — poctivější číslo než to, co hlásí telefon
        var rozptyl = 0;
        for (i = 0; i < n; i++) rozptyl += vzdal(lat, lng, avgVzorky[i].lat, avgVzorky[i].lng);
        rozptyl = rozptyl / n;
        // výška: elipsoidická z GPS → Bpv (stejný převod jako karta bodu)
        var vyska = null;
        if (nAlt) {
            var und = 0;
            try { if (typeof getGeoidUndulation === 'function') und = getGeoidUndulation(lat, lng) || 0; } catch (e) { swallow(e, 'dokonciMereni'); }
            vyska = (sAlt / nAlt) - und;
        }
        var sigAlt = null;
        if (nAlt >= 2) { var mA = sAlt / nAlt, vA = 0; for (i = 0; i < n; i++) if (avgVzorky[i].alt != null) vA += Math.pow(avgVzorky[i].alt - mA, 2); sigAlt = Math.sqrt(vA / (nAlt - 1)); }
        novy = { lat: lat, lng: lng, acc: acc, vyska: (vyska != null && isFinite(vyska)) ? vyska : null, zpusob: 'gps-avg', zVyska: (vyska != null && isFinite(vyska)) ? 'gps' : null, sigAlt: sigAlt };
        avgVzorky = [];
        vysledek(T('Změřeno z GPS: počet vzorků {n}, rozptyl {r}', { n: '<b>' + n + '</b>', r: '<b>' + cislo(rozptyl, 2) + ' m</b>' })
            + (acc != null ? ', ' + T('přesnost ± {a}', { a: '<b>' + cislo(acc, 1) + ' m</b>' }) : '') + '.', false);
        vibruj(25);
        prepocitejUlozit();
        vyskaZTerenu(novy);
    }

    // ---- VÝŠKA Z TERÉNNÍHO MODELU (1. 12. 2026, „tahá appka výšky z DMR? bude to přesnější") --
    // Plná appka to dělá od 6. 10. (js/vyska-gps.js v okně Vložit bod), jednoduchý režim ukládal
    // jen výšku z GPS (±1,5–4 m). Tady TOTÉŽ pravidlo: je-li v zemi přesný výškopis (DMR 5G,
    // swissALTI3D, RGE ALTI) a rozdíl GPS − terén není podezřele velký, vezme se výška terénu
    // (±0,3 m). Při velkém rozdílu (násep, most, čerstvý zásyp — DMR měří starý terén) zůstává
    // GPS a člověk rozhodne. Vypínač je společný: Nastavení → Mapa a body → „Výška bodu z terénního modelu".
    function terenAuto() { try { if (window.AGVyska && AGVyska.autoZap) return AGVyska.autoZap(); var o = JSON.parse(localStorage.getItem('agVyskaTeren_v1') || 'null'); return !(o && o.vyp); } catch (e) { return true; } }
    function vyskaZTerenu(bod) {
        var box = root.querySelector('#ag-jr-vyska'); if (box) { box.innerHTML = ''; box.hidden = true; }
        if (!bod || typeof window.terrainElevAsync !== 'function') return;
        var info = null; try { info = window.terrainElevInfo ? window.terrainElevInfo() : null; } catch (e) { info = null; }
        if (!info || !info.presne) return;   // jen orientační výškopis (±5 m) — GPS nepřepisovat
        window.terrainElevAsync(bod.lat, bod.lng).then(function (v) {
            if (novy !== bod || v == null || !isFinite(v)) return;
            bod.teren = v; bod.vyskaGps = bod.vyska;
            var sig = info.sigma || 0.3, gs = bod.sigAlt != null ? bod.sigAlt : 2;
            var d = (bod.vyska != null) ? bod.vyska - v : null;
            var big = d != null && Math.abs(d) > Math.max(2.5, 2 * gs, 2 * sig);
            if (bod.vyska == null || (!big && terenAuto())) { bod.vyska = v; bod.zVyska = 'dmr'; }
            vyskaUkaz(bod, info, big);
        });
    }
    function vyskaUkaz(bod, info, big) {
        var box = root.querySelector('#ag-jr-vyska'); if (!box) return;
        var zdroj = info.zdroj || 'DMR 5G', sig = info.sigma || 0.3;
        var h;
        if (bod.zVyska === 'dmr') {
            h = '<div>' + ikona('i-check') + ' ' + T('Výška z terénu ({z}): {v} m ±{s} — přesnější než GPS z mobilu.', { z: esc(zdroj), v: '<b>' + cislo(bod.teren, 2) + '</b>', s: cislo(sig, 1) }) + '</div>'
                + (bod.vyskaGps != null ? '<button type="button" class="jr-maly" data-jr-z="gps">' + T('Vrátit výšku z GPS') + ' (' + cislo(bod.vyskaGps, 2) + ')</button>' : '');
        } else {
            h = '<div>' + (big ? T('Výška z GPS se od terénu liší o {d} m — stojíš na náspu, mostě nebo zásypu? Terén z leteckého skenu tu může být starý.', { d: '<b>' + cislo(Math.abs(bod.vyskaGps - bod.teren), 1) + '</b>' })
                : T('Zůstává výška z GPS.')) + '</div>'
                + '<button type="button" class="jr-maly" data-jr-z="dmr">' + T('Vzít výšku terénu') + ' (' + cislo(bod.teren, 2) + ')</button>';
        }
        box.innerHTML = h; box.hidden = false;
        var b = box.querySelector('[data-jr-z]');
        if (b) b.addEventListener('click', function () {
            if (b.getAttribute('data-jr-z') === 'gps') { bod.vyska = bod.vyskaGps; bod.zVyska = 'gps'; }
            else { bod.vyska = bod.teren; bod.zVyska = 'dmr'; }
            vibruj(10); vyskaUkaz(bod, info, big);
        });
    }

    function uloz() {
        var jm = root.querySelector('#ag-jr-nazev').value.trim();
        if (!jm || !novy) return;
        if (typeof window.addImportedPoints !== 'function') { vysledek('Ukládání bodů není dostupné.', true); return; }
        var zaznam = {
            name: jm, lat: novy.lat, lng: novy.lng,
            vyska: (novy.vyska != null) ? novy.vyska : undefined,
            acc: (novy.acc != null) ? novy.acc : undefined,
            origin: novy.zpusob
        };
        // odkud je výška (karta bodu ukáže „z terénu"; js/ref-calibration.js na ni nepřičte posun GPS)
        if (novy.zpusob === 'gps-avg' && novy.vyska != null && novy.zVyska) zaznam.prov = { origin: 'gps-avg', ts: Date.now(), acc: (novy.acc != null ? novy.acc : null), z: novy.zVyska };
        var pridano = 0;
        try { pridano = window.addImportedPoints([zaznam]); } catch (e) { swallow(e, 'uloz'); }
        if (!pridano) { vysledek(T('Bod se neuložil — číslo „{n}" už na tomhle místě v zakázce je.', { n: esc(jm) }), true); return; }
        bumpSerie(jm);
        // místopis k nově uloženému bodu (když něco vyplnil)
        try {
            var np = _novyPole;
            if (np && (np.stab || (np.popis || '').trim() || np.foto)) {
                var b = body(), id = null;
                for (var bi = b.length - 1; bi >= 0 && !id; bi--) if (b[bi] && b[bi].name === jm) id = b[bi].id;
                if (id) zajistiPole(function () { AGPole.setInfo(id, { stab: np.stab, popis: (np.popis || '').trim(), foto: np.foto, az: np.az }); });
            }
        } catch (e) { swallow(e, 'ulozPole'); }
        vibruj(40);
        toast(T('Bod {n} uložen.', { n: jm }));
        novy = null;
        ukaz('home');
    }

    // po uložení posuneme sérii i pro „Nový bod" v plné appce — jinak by si obě
    // cesty číslovaly každá po svém a v zakázce by vznikly díry
    function bumpSerie(name) {
        try {
            var m = /^(.*?)(\d{1,9})$/.exec(String(name || '').trim());
            if (!m || typeof setStoredData !== 'function') return;
            setStoredData('agPointSerie', JSON.stringify({ prefix: m[1], next: parseInt(m[2], 10) + 1, pad: m[2].length }));
        } catch (e) { swallow(e, 'bumpSerie'); }
    }

    // ---- SEZNAM BODŮ -------------------------------------------------------------
    function otevriSeznam() {
        filtr = '';
        var h = root.querySelector('#ag-jr-hledat');
        h.value = '';
        h.hidden = (body().length + uredni().length) <= 12;    // u hrstky bodů je hledání jen překážka navíc
        ukaz('list');
        vykresliSeznam();
    }

    // ⚠ Vrací OBALY {id, name, d}, ne body samotné. Kdyby se vzdálenost zapsala
    // do objektu bodu, odešla by při nejbližším uložení do JSON.stringify
    // (persistentCustomPoints se ukládá celé) a usadila by se v zakázce i v exportu.
    function serazene() {
        var pts = body().map(function (p) { return { id: p.id, name: p.name || 'Bod', lat: p.lat, lng: p.lng, d: null, kat: null }; });
        var ur = uredni().map(function (p) { return { id: p.id, name: p.name || 'Bod', lat: p.lat, lng: p.lng, d: null, kat: p.cat || 'X' }; });
        if (filtr) { var f = function (p) { return p.name.toLowerCase().indexOf(filtr) >= 0; }; pts = pts.filter(f); ur = ur.filter(f); }
        var podle;
        if (maFix()) {
            pts.concat(ur).forEach(function (p) { p.d = vzdal(userLat, userLng, p.lat, p.lng); });
            podle = function (a, b) { return a.d - b.d; };
        } else {
            podle = function (a, b) { return a.name.localeCompare(b.name, 'cs', { numeric: true }); };
        }
        ur.sort(podle);
        if (!filtr && ur.length > UREDNICH_MAX) ur = ur.slice(0, UREDNICH_MAX);
        pts = pts.concat(ur); pts.sort(podle);
        return pts;
    }

    function vykresliSeznam() {
        var box = root.querySelector('#ag-jr-seznam');
        var pts = serazene();
        var html = '';
        if (!pts.length) {
            html = '<div class="jr-prazdno">' + ((body().length + uredni().length)
                ? 'Žádný bod tomu hledání neodpovídá.'
                : 'Zatím tu není žádný bod.<br>Ulož si první tlačítkem <b>Přidat bod</b>.') + '</div>';
        }
        pts.forEach(function (p) {
            html += '<button type="button" class="jr-radek' + (p.kat ? ' jr-radek-ur' : '') + '" data-jr-id="' + esc(p.id) + '">'
                + '<span class="jr-radek-jm">' + esc(p.name || T('Bod')) + (p.kat ? ' <span class="jr-radek-kat">' + esc(katLabel(p.kat)) + '</span>' : '') + '</span>'
                + '<span class="jr-radek-vzd" data-jr-d="' + esc(p.id) + '">' + popisD(p.d) + '</span>'
                + '</button>';
        });
        // úřední body ještě nejsou (appka je stahuje podle GPS sama; bez signálu z offline oblasti) → nabídnout stažení teď
        if (!filtr && !uredni().length) {
            html += '<div class="jr-prazdno jr-uredni-tip">Úřední body (ČÚZK) kolem tebe se stáhnou samy podle polohy.'
                + (maFix() && typeof initFetch === 'function' ? '<br><button type="button" class="jr-maly" id="ag-jr-stahnout">Stáhnout okolí teď</button>' : '') + '</div>';
        }
        box.innerHTML = html;
        Array.prototype.forEach.call(box.querySelectorAll('[data-jr-id]'), function (b) {
            b.addEventListener('click', function () { naviguj(b.getAttribute('data-jr-id')); });
        });
        var st = box.querySelector('#ag-jr-stahnout');
        if (st) st.addEventListener('click', function () {
            st.disabled = true; st.textContent = 'Stahuji…';
            try { var r = initFetch(userLat, userLng); if (r && r.then) r.then(function () { vykresliSeznam(); }, function () { vykresliSeznam(); }); else setTimeout(vykresliSeznam, 4000); }
            catch (e) { swallow(e, 'stahnout'); setTimeout(vykresliSeznam, 4000); }
        });
    }

    function popisD(d) {
        if (d == null) return '—';
        if (d >= 1000) return cislo(d / 1000, 2) + ' km';
        return cislo(d, d < 10 ? 1 : 0) + ' m';
    }

    // Přepisujeme JEN čísla vzdáleností. Pořadí se přerovná až na další otevření
    // seznamu — kdyby se řádky přeskládaly pod prstem, uživatel by klepl na jiný bod,
    // než na který mířil.
    function obnovVzdalenosti() {
        if (!maFix()) return;
        var box = root.querySelector('#ag-jr-seznam');
        var mapa = {};
        body().concat(uredni()).forEach(function (p) { mapa[p.id] = vzdal(userLat, userLng, p.lat, p.lng); });
        Array.prototype.forEach.call(box.querySelectorAll('[data-jr-d]'), function (s) {
            var d = mapa[s.getAttribute('data-jr-d')];
            var t = popisD(d == null ? null : d);
            if (s.textContent !== t) s.textContent = t;
        });
    }

    // ---- NAVIGACE ----------------------------------------------------------------
    function naviguj(id) {
        var p = najdiBod(id);
        if (!p) return;
        caraPryc();
        cil = p; doma = false;
        _uhel = 0; _vzdText = null; _poznText = null;
        root.querySelector('#ag-jr-sipka').style.transform = 'rotate(0deg)';
        root.querySelector('#ag-jr-cilnazev').innerText = p.name || T('Bod');
        ukaz('go');
        hledejPryc();
        cilAppky(p);
        vytOkPryc();
        vytBtn();
        vykresliNavigaci();
    }

    // Úhel se NEZAOKROUHLUJE do 0–360, ale drží se spojitě (viz _uhel). Kdyby se
    // šipka přepínala z 359° na 1°, CSS přechod by ji přetočil skoro celé kolo
    // dozadu — přesně v okamžiku, kdy se člověk otáčí k severu.
    var _uhel = 0, _vzdText = null, _poznText = null;
    function vykresliNavigaci() {
        if (!cil) return;
        var vzdEl = root.querySelector('#ag-jr-vzd');
        var poznEl = root.querySelector('#ag-jr-pozn');
        var sipka = root.querySelector('#ag-jr-sipka');
        var go = stranky.go;
        var vzdHtml, poznTxt, varovani = false;

        if (!maFix()) {
            vzdHtml = '—';
            poznTxt = 'Čekám na GPS.';
            varovani = true;
            go.classList.remove('jr-doma');
        } else {
            var d = vzdal(userLat, userLng, cil.lat, cil.lng);
            var az = azimut(userLat, userLng, cil.lat, cil.lng);
            var h = smer();
            // TRASA TERÉNEM (kolem budov, vody a plotů): šipka míří na další lom, vzdálenost je po trase
            // Velké číslo zůstává VZDUŠNOU ČAROU (to geodet čeká a s tím počítá kruh nejistoty);
            // délka po trase jde do poznámky pod ním.
            var poTrase = false, trasaM = null;
            if (trasaJede() && d > 12) {
                try { var ts = AGTrasa.smer(), tz = AGTrasa.zbyva(); if (ts != null) { az = ts; poTrase = true; } if (tz != null && isFinite(tz)) trasaM = tz; } catch (e) { swallow(e, 'trasaNav'); }
            }

            // Desetiny mají smysl jen zblízka. „734,9 m" je jednak nesmysl (GPS má
            // metry), jednak poslední číslice při chůzi bliká a oko na ní visí.
            vzdHtml = (d >= 1000) ? (cislo(d / 1000, 2) + '<span>km</span>')
                : (cislo(d, d < 10 ? 2 : (d < 100 ? 1 : 0)) + '<span>m</span>');

            if (h == null) {
                // bez kompasu šipka lže — otočíme ji na sever a řekneme azimut číslem
                _uhel = 0;
                poznTxt = T('Kompas nehlásí směr — jdi po azimutu {a}°. (Šipka míří na sever.)', { a: cislo(az, 0) });
                varovani = true;
            } else {
                var rel = ((az - h) % 360 + 360) % 360;
                var delta = ((rel - _uhel) % 360 + 540) % 360 - 180;   // nejkratší cesta
                _uhel += delta;
                poznTxt = (d <= DOMA_M) ? 'Jsi na bodě.' : (poTrase ? (trasaM != null ? T('Po trase {d} — šipka vede po cestě kolem plotů a budov.', { d: popisD(trasaM) }) : T('Jdi za šipkou — vede po cestě kolem plotů a budov.')) : 'Drž telefon před sebou a jdi za šipkou.');
            }
            sipka.style.transform = 'rotate(' + _uhel.toFixed(1) + 'deg)';

            var jeDoma = (d <= DOMA_M);
            go.classList.toggle('jr-doma', jeDoma);
            if (jeDoma && !doma) { doma = true; vibruj([40, 60, 40]); }
            if (!jeDoma && d > DOMA_M * 3) doma = false;   // hystereze, ať to nevibruje na hraně
            hledejTik(vzdal(userLat, userLng, cil.lat, cil.lng));
        }

        cara();
        // hledací panel nebo „✓ vytyčen" na obrazovce → šipka a mapa se zmenší (css .jr-plno)
        var plno = !root.querySelector('#ag-jr-hledej').hidden || !root.querySelector('#ag-jr-vyt-ok').hidden;
        if (go.classList.contains('jr-plno') !== plno) { go.classList.toggle('jr-plno', plno); setTimeout(function () { var m = leafletMapa(); try { if (m) m.invalidateSize(false); } catch (e) { swallow(e, 'plnoSize'); } }, 50); }
        if (vzdHtml !== _vzdText) { vzdEl.innerHTML = vzdHtml; _vzdText = vzdHtml; }
        if (poznTxt !== _poznText) { poznEl.innerText = poznTxt; _poznText = poznTxt; }
        poznEl.classList.toggle('jr-varovani', varovani);
    }

    // ---- zapnutí / vypnutí režimu -------------------------------------------------
    function zapni(tiche) {
        nastav(true);
        build();
        // BATERIE: kamera pod neprůhledným přebalem by jela naprázdno.
        try {
            if (typeof viewMode !== 'undefined') {
                predchoziView = viewMode;
                if (viewMode !== 'map') { viewMode = 'map'; if (typeof applyViewMode === 'function') applyViewMode(); }
            }
            if (typeof stopCameraStream === 'function') stopCameraStream();
        } catch (e) { swallow(e, 'zapni'); }
        try { if (typeof startCompass === 'function') startCompass(); } catch (e) { swallow(e, 'zapni'); }
        try { if (typeof requestWakeLock === 'function') requestWakeLock(); } catch (e) { swallow(e, 'zapni'); }
        root.classList.add('jr-on');
        document.body.classList.add('ag-jr-on');
        cil = null; doma = false; novy = null;
        ukaz('home');
        stavGps();
        synchronizujPrepinac();
        if (!tiche) toast(T('Jednoduchý režim zapnut.'));
    }

    function vypni() {
        nastav(false);
        zrusMereni();
        hrKonec();
        if (tick) { clearInterval(tick); tick = null; }
        cil = null; novy = null;
        if (_pauza) { clearInterval(_pauza.t); _pauza = null; }
        if (_pill) _pill.hidden = true;
        document.body.classList.remove('ag-jr-pauza');
        zvetsi(false);
        if (root) { kameraDo(false); zavriKartu(); zavriNastroje(); mapaDo(null); caraPryc(); root.classList.remove('jr-on', 'jr-pauza'); }
        document.body.classList.remove('ag-jr-on');
        // vrať zobrazení, které měl uživatel před zapnutím
        try {
            if (predchoziView && typeof viewMode !== 'undefined' && viewMode !== predchoziView) {
                viewMode = predchoziView;
                if (typeof applyViewMode === 'function') applyViewMode();
            }
        } catch (e) { swallow(e, 'vypni'); }
        predchoziView = null;
        synchronizujPrepinac();
    }

    // ---- přepínač v Nastavení → Vzhled → Ovládání ---------------------------------
    function vlozPrepinac() {
        if (document.getElementById('ag-jr-setrow')) return;
        var kotva = document.getElementById('s-vibration');   // stabilní řádek v sekci „Ovládání"
        var radek = kotva ? kotva.closest('.st-row') : null;
        if (!radek || !radek.parentNode) return;
        var div = document.createElement('div');
        div.className = 'st-row'; div.id = 'ag-jr-setrow';
        // ⚠ BEZ TOHOHLE JE PŘEPÍNAČ NEDOSAŽITELNÝ PRO TOHO, KDO HO POTŘEBUJE.
        // js/nastaveni-hledani.js schová v „krátkém nastavení" každý řádek, který
        // nezná (třída ag-ns-adv), a odkryje ho až tlačítko „Zobrazit vše" —
        // tedy přesně to hrabání v nastavení, před kterým má tenhle režim utéct.
        // data-ns-keep je oficiální výjimka toho modulu (stejně ji používá volba
        // jazyka, ze stejného důvodu).
        div.setAttribute('data-ns-keep', '');
        div.innerHTML = '<span class="st-lab">Jednoduchý režim<small>místo celé appky jen mapa (nebo kamera s body), „Přidat bod", „Navigovat k bodu" a tvých až 10 nástrojů pod malým tlačítkem. Zpátky odkazem „Celá appka" vpravo nahoře.</small></span>'
            + '<label class="st-sw"><input type="checkbox" id="ag-jr-switch"><span class="st-sw-face"></span></label>';
        radek.parentNode.insertBefore(div, radek.nextSibling);
        var cb = div.querySelector('#ag-jr-switch');
        cb.checked = zapnuto();
        cb.addEventListener('change', function () {
            if (cb.checked) {
                // ať uživatel vidí, co se stalo: zavři Nastavení, jinak by nový přebal
                // překryl modál a vypadalo by to jako zamrznutí
                try { var m = document.getElementById('settings-modal'); if (m) m.style.display = 'none'; } catch (e) { swallow(e, 'vlozPrepinac'); }
                zapni(false);
            } else vypni();
        });
    }

    function synchronizujPrepinac() {
        var cb = document.getElementById('ag-jr-switch');
        if (cb) cb.checked = zapnuto();
    }

    // ---- start --------------------------------------------------------------------
    function sundejPlachtu() {
        try { document.documentElement.classList.remove('ag-jr-prelock'); } catch (e) { swallow(e, 'sundejPlachtu'); }
    }

    function start() {
        vlozPrepinac();
        if (zapnuto()) zapni(true);
        sundejPlachtu();
        // POJISTKA (15. 11. 2026, „občas se mi zapne klasicky, i když mám jednoduchý režim"):
        // když je režim zapnutý, ale přebal není vidět a nic ho nepozastavilo (nástroj, Domů),
        // vrátit ho. Po startu, po zavření Domů i po návratu z pozadí.
        var hlidej = function () {
            try {
                if (!zapnuto() || _pauza) return;
                if (document.body.classList.contains('ag-domov-on')) return;   // Domů je nahoře, zavřením se ukáže režim
                if (!root || !root.classList.contains('jr-on')) zapni(true);
            } catch (e) { swallow(e, 'hlidej'); }
        };
        document.addEventListener('ag:domov-zavreno', function () { setTimeout(hlidej, 50); });
        document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(hlidej, 300); });
        setInterval(hlidej, 3000);
    }

    // POJISTKA: kdyby se appka nikdy nerozjela (nedokončené přihlášení, chyba
    // v jádru), plachta by zůstala viset přes celou obrazovku. Po 15 s ji sundáme
    // i bez startu — ať uživatel vidí aspoň to, co appka zvládla.
    setTimeout(sundejPlachtu, 15000);

    if (document.body && document.body.classList.contains('app-started')) start();
    else window.addEventListener('ag:app-started', start, { once: true });

    window.AGJednoduchy = {
        stranka: function () { return aktivni; },
        naviguj: function (id) { naviguj(id); },
        zapnuto: zapnuto,
        zapni: function () { zapni(false); },
        vypni: vypni,
        pohled: function () { return _kamera ? 'kamera' : 'mapa'; },
        prepniPohled: prepniPohled,
        karta: function () { return karta ? karta.id : null; },
        otevriKartu: function (id) { var p = najdiBod(id); if (p) otevriKartu(p); },
        nastroje: otevriNastroje,
        pauza: function () { return !!_pauza; },
        // Domů (js/domov.js) otevírá věci plné appky — přebal na tu dobu ustoupí (vrátí se sám)
        pozastav: function () { if (zapnuto() && root && root.classList.contains('jr-on') && !_pauza) pauza(); },
        obnov: obnovZPauzy
    };
})();
