// ===== QTRIG — STAVOVÁ BUBLINA „MŮŽU TOMU VĚŘIT?" (ODPOJITELNÁ vrstva) =====
// Neinvazivní vrstva: NEEDITUJE logika.js ani grafika.js, jen čte globály.
// Odpovídá na jedinou otázku terénu: „můžu teď uložit bod, nebo je to k ničemu?"
//
// JEDNA bublina nahoře uprostřed místo pěti rozházených panelů (na přání):
//   • Sbaleno = semafor + dvě čísla:  ● ±0,8 m · 214,6°
//     (tečka má barvu NEJHORŠÍHO ze stavů GPS / sever / data / baterie).
//   • Když se stav zhorší, bublina se na 10 s rozšíří o krátký text („Srovnej
//     sever") a pak se zase stáhne na tečku a čísla — neřve pořád.
//   • Klepnutí = detail se ROZBALÍ NA MÍSTĚ (pod pilulkou, kamera zůstane vidět):
//     řádky GPS · Sever · Data · Baterie s radou, co udělat, + akce
//     Detail GPS. Klepnutí mimo zavře.
//   • Rozbalený detail NIKDY nesahá na ovládání: jeho strop se počítá z živé polohy
//     svislé lišty #dock (Nástroje / Body / Nový bod…) a přebývající obsah roluje.
//     Když se ho uživatel půl minuty nedotkne, sbalí se sám.
//   • Kalibrace severu má EXPIRACI: po 30 minutách nebo 200 m od místa srovnání
//     zežloutne („srovnej znovu"). Zdroj: obalený nudgeHeadingOffset + AGPose.
//   • O polohu se stará sloupec upozornění (#ag-stack z js/upozorneni.js), který
//     si bublinu adoptuje jako první prvek — pod ní se řadí ostatní hlášky, nikdy
//     přes sebe. Bez toho modulu ji ukotví vlastní CSS (fixed, nahoře uprostřed).
//
// CO SE SLUČUJE (skryje se, dokud je bublina zapnutá — v DOM ale zůstává, takže
// moduly, které na prvky sahají, jedou dál):
//   #compass-debug (azimut) · #gps-avg (průměrování) · #ag-cstab (stabilita
//   kompasu) · #info (stavové hlášky — propíšou se do bubliny na 6 s).
// ⚠ BUBLINA SE UŽ NEDÁ VYPNOUT (13. 9. 2026, přání uživatele: „Vypnout bublinu a vrátit
//   původní panely dej pryč"). Tlačítko v detailu i přepínač v Nastavení → Vzhled jsou
//   pryč, on() vrací vždy true; starý klíč agStatusBar='0' v telefonu se ignoruje.
//   Původní panely (#compass-debug, #gps-avg, #ag-cstab, #info) zůstávají v DOM schované.
//
// Odstranění: smaž js/stavovy-pruh.js + řádek <script> v index.html (a v sw.js).
// ================================================================================
(function () {
    'use strict';

    var CAL_KEY = 'agCalibInfo';           // {ts,lat,lng} posledního srovnání severu
    var TILE_CACHE = 'argeodet-offline-v12';   // shodné se sw.js / logika.js
    var CAL_MAX_AGE = 30 * 60 * 1000;      // 30 min
    var CAL_MAX_DIST = 200;                // m od místa srovnání
    var ALERT_MS = 10000;                  // jak dlouho svítí text upozornění po změně
    var MSG_MS = 6000;                     // jak dlouho svítí hláška z #info

    var HIDE_IDS = ['compass-debug', 'gps-avg', 'ag-cstab', 'info'];

    var _bat = null;                        // {level,charging} nebo null (nepodporováno)
    var _tilesCached = null;                // null = nezjištěno, jinak boolean
    var _lastFixTs = null, _lastLat = null, _lastLng = null;
    var _open = false;                      // rozbalený detail
    var _alertKey = null, _alertTs = 0;     // co a odkdy hlásíme v hlavičce
    var _msg = null, _msgTs = 0;            // poslední hláška z #info
    var _lastHead = '', _lastBody = '';     // co už je v DOM (nepřepisovat zbytečně)
    var _openTs = 0;                        // kdy naposled uživatel s rozbaleným detailem pracoval
    var AUTO_CLOSE_MS = 30000;              // po půl minutě klidu se detail sbalí sám
    var _azTs = 0;                          // škrcení přepisů azimutu (viz mirrorAz)
    // Co fitHead() z pilulky uřízl (azimut / přesnost), aby se hláška vešla, a u jaké
    // hlášky. Další překreslení TÉŽE hlášky se staví rovnou bez uříznutých kusů —
    // viz „BLIKÁNÍ ZLEVA DOPRAVA" u headHtml().
    var _trim = { txt: '', az: false, acc: false };

    function on() { return true; }   // bublina jde vždy; vypínač zrušen 13. 9. 2026 (viz hlavička)

    // ---- SPOJENÍ PODLE TOHO, JESTLI DATA OPRAVDU CHODÍ (18. 9. 2026 večer, T5) -------------
    // `navigator.onLine` říká jen „telefon má síťové rozhraní". V terénu je běžný stav
    // „jedna čárka": online je true, ale ČÚZK, worker ani data mapy nedojdou — a řádek Data
    // tvrdil „Internet je. Katastr i mapy se donačtou." Tady se počítá z posledního SKUTEČNÉHO
    // výsledku: obal nad window.fetch si pamatuje čas poslední odpovědi z cizí domény a časy
    // selhání (TypeError / abort po timeoutu). Vlastní soubory appky se nepočítají — ty jdou
    // z cache service workeru i bez signálu a vypadaly by jako „data chodí".
    var SPOJ = { lastOk: 0, lastFail: 0, fails: [], n: 0 };
    var SLABY_OKNO_MS = 60000, SLABY_MIN_SELHANI = 2, DATA_CHODI_MS = 60000;
    function spojZaznam(ok) {
        var now = Date.now();
        SPOJ.n++;
        if (ok) { SPOJ.lastOk = now; return; }
        SPOJ.lastFail = now; SPOJ.fails.push(now);
        while (SPOJ.fails.length && now - SPOJ.fails[0] > SLABY_OKNO_MS) SPOJ.fails.shift();
    }
    function spojCizi(u) {
        try { var s = String(u && u.url ? u.url : u || ''); return /^https?:\/\//i.test(s) && s.indexOf(location.origin + '/') !== 0; } catch (e) { return false; }
    }
    (function obalFetch() {
        if (typeof window.fetch !== 'function' || window.fetch.__agSpoj) return;
        var puv = window.fetch;
        var obal = function (u, o) {
            var cizi = spojCizi(u);
            var p = puv.apply(this, arguments);
            if (!cizi) return p;
            return p.then(function (r) { spojZaznam(true); return r; }, function (e) { spojZaznam(false); throw e; });
        };
        obal.__agSpoj = 1;
        try { window.fetch = obal; } catch (e) { /* nejde přepsat — zůstane navigator.onLine */ }
    })();
    // Veřejné pro test i pro jiné moduly: kdy naposled data došla / selhala.
    window.AGSpojeni = {
        stav: function () {
            var now = Date.now();
            var selhani = SPOJ.fails.filter(function (t) { return now - t <= SLABY_OKNO_MS; }).length;
            var okPred = SPOJ.lastOk ? now - SPOJ.lastOk : null;
            if (selhani >= SLABY_MIN_SELHANI && (okPred == null || okPred > 30000)) return { k: 'slaby', selhani: selhani, okPred: okPred };
            if (okPred != null && okPred <= DATA_CHODI_MS) return { k: 'chodi', selhani: selhani, okPred: okPred };
            return { k: 'klid', selhani: selhani, okPred: okPred };
        },
        zaznam: spojZaznam,
        _debug: function () { return { n: SPOJ.n, lastOk: SPOJ.lastOk, lastFail: SPOJ.lastFail, fails: SPOJ.fails.length }; }
    };
    // překlad (js/jazyky.js) se zástupci {x}; česky vrací původní text
    function T(cs, o) { var v = cs; try { if (window.AGJazyk) v = AGJazyk.t(cs); } catch (e) { v = cs; } return o ? String(v).replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function pred(ms) { var s = Math.round(ms / 1000); return s < 60 ? s + ' s' : Math.round(s / 60) + ' min'; }
    function esc(s) { return (window.AG && AG.esc) ? AG.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function haveUser() { return (typeof userLat !== 'undefined' && userLat != null && typeof userLng !== 'undefined' && userLng != null); }
    function calInfo() { try { return JSON.parse(localStorage.getItem(CAL_KEY)); } catch (e) { return null; } }
    function num(v, d) { var s = (+v).toFixed(d == null ? 1 : d); return s.replace('.', ','); }
    function metry(v) { return (v >= 10 ? num(v, 0) : num(v, 1)) + ' m'; }
    // JEDINÝ formát přesnosti v celé bublině. Dřív se totéž číslo psalo třemi způsoby
    // (pilulka metry() na 1 desetinu, řádek detailu num() a nadpis acc.toFixed(0)),
    // takže sbalená pilulka hlásila „±4,4 m" a po rozkliknutí stálo „GPS ±4 m" —
    // uživatel to (právem) čte jako dvě různé přesnosti. Číslo se smí formátovat
    // JEN tady; kdo potřebuje jiné zaokrouhlení, ať ho změní pro všechna místa.
    function accTxt(v) { return '±' + metry(v); }
    // Průměrovaná střední chyba se od živé přesnosti musí odlišit ZNAČKOU, ne
    // formátem — „⌀" je stejné jako v modálu Detail GPS („Stř. chyba ⌀").
    function avgTxt(v) { return '⌀ ±' + num(v, 2) + ' m'; }

    // ---- sběr stavů -----------------------------------------------------------------
    // GPS: přesnost + čerstvost fixu (změna souřadnic = fix; watchPosition v logice
    // hlásí průběžně, takže stárnutí = signál se ztratil)
    function gpsState() {
        var acc = (typeof currentGpsAccuracy !== 'undefined' && currentGpsAccuracy) ? currentGpsAccuracy : null;
        if (window.AGFix && AGFix.err === 1 && !haveUser()) return { c: 'red', t: 'Poloha zakázaná', d: 'Appka nemá povolenou polohu.', a: 'Povol ji v nastavení telefonu u téhle appky a klepni na Zkusit znovu.' };
        if (!haveUser() || acc == null) return { c: 'red', t: 'GPS —', d: 'Bez GPS fixu.', a: 'Jdi pod otevřené nebe a počkej. V budově GPS nechytneš.' };
        var age = _lastFixTs ? (Date.now() - _lastFixTs) : null;
        if (age != null && age > 30000) return { c: 'red', t: 'GPS ztracena', d: T('Poslední fix před {n} s.', { n: Math.round(age / 1000) }), a: 'Signál se ztratil — vyjdi zpod střechy/stromů a počkej na nový fix.' };
        if (acc <= 5 && (age == null || age <= 12000)) return { c: 'green', t: 'GPS ' + accTxt(acc), d: T('Přesnost {a}, fix čerstvý.', { a: accTxt(acc) }), a: 'Dobré podmínky. Pro bod nech doběhnout průměrování.' };
        if (acc <= 15) return { c: 'yellow', t: 'GPS ' + accTxt(acc), d: T('Přesnost {a}.', { a: accTxt(acc) }), a: 'Počkej 30–60 s v klidu, nebo poodejdi 5 m od zdí a aut. Budovy a stromy signál odrážejí.' };
        return { c: 'red', t: 'GPS ' + accTxt(acc), d: T('Přesnost {a} — na ukládání bodů to nestačí.', { a: accTxt(acc) }), a: 'Přesuň se na volné prostranství. Nejlepší bod z telefonu dá Nový bod → Změřit přesněji.' };
    }
    // průměrování GPS (dřívější panel #gps-avg): {txt, detail} nebo null
    function avgInfo() {
        var r = null;
        try { r = (typeof gpsAvgResult !== 'undefined') ? gpsAvgResult : null; } catch (e) { r = null; }
        if (!r) return null;
        if (r.coarse) return { txt: null, detail: esc(T('Síťová poloha {a} — počkej na satelitní fix.', { a: accTxt(r.acc) })) };
        // ⚠ #2 RUCNI POLOHA z mapy: prumer se u ni zamerne nesbira (n zustane 0),
        // takze bez teto vetve by bublina navzdy hlasila "Prumeruji...", i kdyz appka
        // polohu zna. Rikame nahlas, ze to neni mereni — cislo je z meritka mapy.
        if (r.manual) return { txt: null, detail: esc(T('Poloha odečtená z mapy {a} — není to měření, přesnost vychází z měřítka mapy.', { a: accTxt(r.acc) })) };
        if (!(r.n >= 2)) return { txt: null, detail: esc(T('Průměruji…')) };
        var kolik = (r.total && r.total > r.n) ? T('{n} z {t}', { n: r.n, t: r.total }) : ('' + r.n);
        return { txt: avgTxt(r.sterr), detail: T('<b>{v}</b> = stř. chyba průměru z <b>{k} měření</b> (rozptyl σ ±{s} m). Stejné číslo je v „Detail GPS".', { v: avgTxt(r.sterr), k: kolik, s: num(r.sigma, 2) }) };
    }
    // AR / sever: resekce (AGPose) > ruční srovnání (calInfo) > nic
    function arState() {
        // Kompas bez povolení (iPhone, „Nepovolit" u pohybu a orientace) = AR nemá čím otáčet
        // obraz a zůstane prázdné. Bez téhle větve tu dál svítilo smířlivé „sever jede z kompasu
        // telefonu", i když žádný kompas neběžel. Příznak nastavuje js/grafika.js (startCompass).
        if (window.AGCompassDenied) return { c: 'red', t: 'Kompas ✗', d: 'Aplikace nemá povolený přístup k pohybu a orientaci — kompas mlčí a AR neukáže značky ani šipku.', a: 'Zavři appku úplně, otevři ji znovu a na dotaz odpověz Povolit. Ikonu z plochy nemaž, smazala by se s ní i data. Mapa a měření fungují dál.' };
        if (window.AGPose && window.AGPose.valid && window.AGPose.source === 'resection') {
            var age = Math.round((Date.now() - (window.AGPose.ts || 0)) / 60000);
            return { c: 'green', t: 'AR ✓ resekce', d: (age ? T('Stanovisko zakotveno resekcí před {n} min', { n: age }) : T('Stanovisko zakotveno resekcí')) + (window.AGPose.posSigma != null ? ' (±' + num(window.AGPose.posSigma, 2) + ' m)' : '') + '.', a: 'Nejlepší možný stav. Když poodejdeš, kotva se sama zruší.' };
        }
        var ci = calInfo();
        var hoff = (typeof userHeadingOffset !== 'undefined') ? userHeadingOffset : 0;
        if (ci && ci.ts) {
            var ageMs = Date.now() - ci.ts;
            var dist = null;
            if (haveUser() && ci.lat != null && typeof getDistance === 'function') { try { dist = getDistance(userLat, userLng, ci.lat, ci.lng); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'stavovy-pruh:arState'); } }
            var stale = ageMs > CAL_MAX_AGE || (dist != null && dist > CAL_MAX_DIST);
            if (!stale) return { c: 'green', t: 'AR ✓', d: T('Sever srovnán před {n} min', { n: Math.round(ageMs / 60000) }) + (dist != null ? ' (' + T('{d} m odsud', { d: Math.round(dist) }) + ')' : '') + '.', a: 'Platí. Po přesunu jinam nebo za ~30 min srovnej znovu.' };
            return { c: 'yellow', t: 'AR ?', d: (dist != null ? T('Sever byl srovnán před {n} min a {d} m odsud — už nemusí platit.', { n: Math.round(ageMs / 60000), d: Math.round(dist) }) : T('Sever byl srovnán před {n} min — už nemusí platit.', { n: Math.round(ageMs / 60000) })), a: 'Když značky nesedí, srovnej sever znovu: Nastavení → AR kamera → Kompas a kalibrace.' };
        }
        if (hoff) return { c: 'yellow', t: 'AR ~', d: 'Sever má ruční korekci, ale nevím odkdy.', a: 'Když značky nesedí, srovnej sever znovu: Nastavení → AR kamera → Kompas a kalibrace.' };
        return { c: 'yellow', t: 'AR kompas', d: 'Sever jede jen z kompasu telefonu (typicky ±5–15°).', a: 'Když značky nesedí, srovnej sever znovu: Nastavení → AR kamera → Kompas a kalibrace.' };
    }
    // stabilita kompasu (dřívější prvek #ag-cstab) — jen doplněk do řádku Sever
    function cstabText() {
        try {
            var s = window.AGCompassStability ? window.AGCompassStability.score : null;
            if (s == null) return '';
            return ' ' + T(s >= 70 ? 'Kompas klidný ({s} %).' : (s >= 40 ? 'Kompas kolísá ({s} %).' : 'Kompas neklidný ({s} %).'), { s: s });
        } catch (e) { return ''; }
    }
    function dataState() {
        var onl = (typeof navigator !== 'undefined') ? navigator.onLine : true;
        var tip = _tilesCached ? 'Offline mapa je uložená — výpadek nevadí.' : 'Tip: před cestou do terénu ulož mapu — Nastavení → Zakázka a data → „Uložit pro offline".';
        if (onl) {
            var sp = window.AGSpojeni ? AGSpojeni.stav() : { k: 'klid' };
            if (sp.k === 'slaby') return { c: 'yellow', t: 'Signál slabý', d: (sp.okPred != null ? T('Telefon hlásí internet, ale data nechodí — poslední odpověď před {p}, {n}× selhání za minutu.', { p: pred(sp.okPred), n: sp.selhani }) : T('Telefon hlásí internet, ale data nechodí — od startu nedošla žádná odpověď, {n}× selhání za minutu.', { n: sp.selhani })), a: T('Body z ČÚZK a mapa se dotáhnou, až signál zesílí; měření a ukládání běží dál.') + ' ' + (_tilesCached ? T('Offline mapa je uložená.') : '') };
            if (sp.k === 'chodi') return { c: 'green', t: 'Data chodí', d: T('Internet je, poslední odpověď před {p}. Katastr i mapy se donačtou.', { p: pred(sp.okPred) }), a: tip };
            return { c: 'green', t: 'Online', d: 'Internet je. Katastr i mapy se donačtou.', a: tip };
        }
        if (_tilesCached) return { c: 'yellow', t: 'Offline ✓', d: 'Bez internetu, ale offline mapa je uložená.', a: 'Vše důležité funguje. Katastr online se nedotáhne.' };
        return { c: 'red', t: 'Offline!', d: 'Bez internetu a bez uložené offline mapy.', a: 'Body a měření fungují dál, ale mapa bude prázdná. Příště: Nastavení → Zakázka a data → „Uložit pro offline".' };
    }
    // BEZ SIGNÁLU NAHLAS (v461): černá mapa bez jediného slova vypadala jako rozbitá appka. Řádek pod bublinou
    // řekne, co se děje a co funguje; po návratu signálu zmizí sám, křížkem do dalšího výpadku.
    var _bezOd = 0, _bezZavreno = false;
    function bezSignalu() {
        var je = false;
        try { je = document.body.classList.contains('app-started') && (navigator.onLine === false || AGSpojeni.stav().k === 'slaby'); } catch (e) { je = false; }
        var el = document.getElementById('ag-bezsig');
        if (!je) { _bezOd = 0; _bezZavreno = false; if (el) el.remove(); return; }
        if (!_bezOd) _bezOd = Date.now();
        if (el || _bezZavreno || Date.now() - _bezOd < 4000) return;
        if (!document.getElementById('ag-bezsig-css')) {
            var s = document.createElement('style'); s.id = 'ag-bezsig-css';
            s.textContent = '#ag-bezsig{position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 50px);z-index:935;display:flex;align-items:center;gap:6px;width:max-content;max-width:min(430px,calc(100vw - 24px));'
                + 'padding:8px 4px 8px 14px;border-radius:14px;border:1px solid var(--warning,#fbbf24);background:var(--glass-bg,rgba(24,28,33,.94));color:var(--text-color,#eceef2);font:400 calc(14px * var(--ag-font-scale,1))/1.35 var(--font-ui,system-ui);}'
                + '#ag-bezsig button{flex:0 0 auto;min-width:44px;min-height:44px;border:0;background:none;color:inherit;font-size:20px;}';
            document.head.appendChild(s);
        }
        el = document.createElement('div'); el.id = 'ag-bezsig'; el.setAttribute('role', 'status');
        el.innerHTML = '<span>' + esc(T('Bez signálu. Tvoje body i měření fungují, mapa a úřední body se doplní samy.')) + '</span><button type="button" aria-label="' + esc(T('Zavřít')) + '">×</button>';
        el.querySelector('button').onclick = function () { _bezZavreno = true; el.remove(); };
        document.body.appendChild(el);
    }
    setInterval(bezSignalu, 3000);
    window.addEventListener('online', function () { SPOJ.fails.length = 0; setTimeout(bezSignalu, 200); });
    function batState() {
        if (!_bat) return null;
        var p = Math.round(_bat.level * 100);
        if (_bat.charging) return { c: 'green', t: T('{p}% (nabíjí se)', { p: p }), d: T('Baterie {p} %, nabíjí se.', { p: p }), a: '' };
        if (p >= 35) return { c: 'green', t: p + '%', d: T('Baterie {p} %.', { p: p }), a: '' };
        if (p >= 15) return { c: 'yellow', t: p + '%', d: T('Baterie {p} % — AR s kamerou žere hodně.', { p: p }), a: 'Přepni na „Pouze mapa" (kolečko vpravo dole), displej ztlum. Úsporný režim appka řeší sama mimo AR.' };
        return { c: 'red', t: p + '%', d: T('Baterie {p} % — dojede ti během měření.', { p: p }), a: 'Zapni úsporný režim telefonu, používej jen mapu a zavři AR. Data máš uložená průběžně.' };
    }

    // ---- hlavička bubliny --------------------------------------------------------
    // azimut zrcadlíme z #compass-debug (jednotné jednotky °/gon i varování ⚠,
    // které tam píše grafika.js) — bez vlastního přepočtu a vlastního časovače
    // ⚠ 31. 8. 2026 — PILULKA UKAZOVALA „Azimut: --", TEDY PRÁZDNOU HODNOTU.
    // Odmítalo se to podle `/^--/`, jenže #compass-debug má popisek ve vlastním
    // <span class="hud-k"> jen tehdy, když ho stihl přestavět HUD. Než k tomu dojde
    // (a v prohlížeči bez kompasu vůbec nikdy), je uvnitř prostý text
    // „Azimut: --" — ten na `^--` nesedne, takže placka propustila pomlčky dál
    // a ve stavovém pruhu svítilo „· Azimut: --" vedle věty, která už říkala,
    // že se čeká. Teď se popisek utne, ať je ve spanu nebo ne, a odmítá se
    // všechno, v čem nezůstalo ČÍSLO.
    function azHtml() {
        var el = document.getElementById('compass-debug');
        if (!el) return '';
        var h = el.innerHTML || '';
        h = h.replace(/<span class="hud-k">[^<]*<\/span>/i, '').trim();
        var plain = h.replace(/<[^>]*>/g, '').replace(/^[^:]{0,16}:\s*/, '').trim();
        if (!plain || !/\d/.test(plain)) return '';
        return h;
    }
    // Pilulka ukazuje ŽIVOU přesnost telefonu — tedy PŘESNĚ to číslo, co po rozkliknutí
    // stojí na řádku GPS — a teprve za ní, když už průměrování dává smysl, střední chybu
    // průměru se značkou ⌀. Dřív živé číslo průměr PŘEPSAL: ve sbalené pilulce svítilo
    // „±0,35 m", v rozbaleném detailu „±4,2 m", a nikde nebylo vidět, že jsou to dvě
    // různé věci (okamžitá přesnost fixu × přesnost průměru z N měření).
    // v451 STÁŘÍ JE SOUČÁST PŘESNOSTI. Po ztrátě signálu tu dál svítilo „±4,0 m", i když poloha byla
    // minutu stará. Od 10 s číslo zšedne a řekne své stáří, od 30 s číslo zmizí úplně.
    function stariFixu() {
        if (window.AGManualPos && AGManualPos.active) return 0;
        return _lastFixTs ? Date.now() - _lastFixTs : 0;
    }
    function accHtml() {
        var st = stariFixu(); if (st > 30000) return '<span class="ag-sp-old">' + esc(T('Bez GPS {t}', { t: pred(st) })) + '</span>';
        var acc = (typeof currentGpsAccuracy !== 'undefined' && currentGpsAccuracy) ? currentGpsAccuracy : null;
        var live = acc ? accTxt(acc) : '—';
        if (acc && st > 10000) return '<span class="ag-sp-old">' + live + ' · ' + esc(T('před {n} s', { n: Math.round(st / 1000) })) + '</span>';
        var a = avgInfo();
        // bez živé přesnosti jen rozptyl — pomlčka před ním nic neříká a bere místo hlášce
        if (a && a.txt) return (acc ? live + '<span class="ag-sp-sep"> · </span>' : '') + '<span class="ag-sp-avg">' + a.txt + '</span>';
        return live;
    }
    // co je nejhorší a jak to pojmenovat jednou větou
    function alertFor(g, ar, d, b) {
        if (g.t === 'Poloha zakázaná') return { c: 'red', k: 'gps-zak', t: 'Poloha zakázaná' };
        if (g.t === 'GPS ztracena') return { c: 'red', k: 'gps-ztr', t: 'GPS ztracena' };
        if (g.c === 'red') return { c: 'red', k: 'gps-r', t: 'GPS nestačí' };
        if (ar.c === 'red') return { c: 'red', k: 'ar-r', t: 'Kompas nepovolen' };
        if (d.c === 'red') return { c: 'red', k: 'data-r', t: 'Offline bez mapy' };
        if (b && b.c === 'red') return { c: 'red', k: 'bat-r', t: 'Baterie dochází' };
        if (g.c === 'yellow') return { c: 'yellow', k: 'gps-y', t: 'Slabá GPS' };
        if (ar.c === 'yellow') return { c: 'yellow', k: 'ar-y', t: 'Srovnej sever' };
        if (d.c === 'yellow') return { c: 'yellow', k: 'data-y', t: 'Jedeš offline' };
        if (b && b.c === 'yellow') return { c: 'yellow', k: 'bat-y', t: 'Slabá baterie' };
        return null;
    }
    function worst(g, ar, d, b) {
        var cs = [g.c, ar.c, d.c].concat(b ? [b.c] : []);
        if (cs.indexOf('red') >= 0) return 'red';
        if (cs.indexOf('yellow') >= 0) return 'yellow';
        return 'green';
    }

    // ---- styly -----------------------------------------------------------------------
    function injectStyles() {
        if (document.getElementById('ag-sp-style')) return;
        var st = document.createElement('style');
        st.id = 'ag-sp-style';
        st.textContent = [
            // bublina
            // ⚠ ŠÍŘKA JE CELÁ ŘADA. Od 29. 8. do 30. 8. 2026 stála vlevo nahoře silueta
            // přesnosti a bublina se o ni odsouvala (proměnná --ag-sil-w); text se tím
            // mačkal do dvou řádků. Silueta je pryč (uživatel: „za tu cenu to není
            // třeba"), takže bublina je zase vystředěná přes celou šířku a hláška se
            // vejde na jeden řádek. Nevracet odsazení bez toho, že by vlevo nahoře
            // zase něco stálo.
            // ⚠⚠ HUBENA A PODLOUHLA PILULKA, NE TLUSTY PRUH (nahlaseno 31. 8. 2026:
            //   „nech ji jak byla puvodne hubena a podlouhla, ted je tam tlusty pruh").
            //   Sirka je v poradku a zustava cela rada (94vw, viz nize) — problem byla
            //   VYSKA. Delalo ji dohromady trojí: `border-radius:18px` misto pilulky,
            //   pismo 12,5px a hlavne odsazeni hlavicky 7px svisle. Puvodni bublina
            //   z 7193091 mela `border-radius:999px`, pismo 11px a odsazeni 4px.
            //   NEZVETSOVAT bez skutecneho duvodu — merit vysku, ne jen „vypada to ok".
            '#ag-sp{position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 4px + min(env(safe-area-inset-top,0px), 16px));z-index:645;',
            '  display:none;flex-direction:column;border-radius:999px;overflow:hidden;cursor:pointer;',
            '  background:var(--glass-bg,rgba(18,22,28,0.88));border:1px solid var(--glass-border,rgba(255,255,255,0.12));',
            '  backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 2px 10px rgba(0,0,0,0.35);',
            // ⚠ VELIKOST PILULKY — DOLADĚNO 31. 8. 2026, NESRAŽOVAT ZPĚT.
            //   Po „odtučnění" ve v270 byla uživateli už příliš hubená („někdy
            //   byla nahoře tlustší, o malilinko bych ji zvětšil, ale ne moc"),
            //   takže se vrátil jen KOUSÍCEK: písmo 11 → 12 px a svislé odsazení
            //   hlavičky 4 → 5 px (tedy +2 px výšky). Celkem je pilulka o 3 px
            //   vyšší než v270 a pořád o 3 px nižší než „tlustý pruh" z v269
            //   (12,5px písmo + 7px odsazení), který uživatel reklamoval.
            //   STROP: víc už ne — text se pak na 320px displeji začne uřezávat
            //   třemi tečkami a čísla (přesnost, azimut) se začnou tlačit ven.
            '  font:600 12px/1 var(--font-ui,system-ui);color:var(--text-color,#eceef2);max-width:94vw;}',
            'body.app-started #ag-sp.ag-sp-on{display:flex;}',
            // rozbaleny detail uz pilulka byt nemuze (je to karta) — tam kulate rohy
            '#ag-sp.ag-sp-open{border-radius:16px;}',
            '#ag-sp.ui-faded{opacity:0.3;}',
            // hlavička (sbalený stav)
            // flex-wrap: pilulka je uzka (max 94vw) a text upozorneni je jediny prvek,
            // ktery se umi zkratit (ma overflow:hidden) — pri plnem obsahu (upozorneni +
            // prumer presnosti + azimut) tak na uzkem telefonu POHLTIL CELE ZKRACENI
            // a zbylo z nej 41 px z potrebnych 171, tedy „Ome...". Se zalamovanim se
            // misto toho odsunou CISLA na druhy radek a text zustane cely.
            // ⚠ JEDEN RADEK (flex-wrap:nowrap). Zalamovani sem prislo, protoze text
            //   upozorneni pohltil cele zkraceni a z cisel zbyla pulka — jenze tim
            //   bublina narostla na dva radky a byl z ni „tlusty pruh". Resi se to
            //   jinak: text ma `min-width:0` a zkracuje se tremi teckami (viz nize),
            //   takze cisla zustanou na svem a vyska se nehne.
            // padding svisle 5px (bylo 4px) — viz poznámka u velikosti pilulky výš.
            // VODOROVNĚ ZŮSTÁVÁ 11px: šířka je tu vzácná, na 320px displeji ji
            // potřebuje text upozornění, aby se neuřízl.
            '.ag-sp-head{display:flex;flex-wrap:nowrap;align-items:center;gap:6px;padding:5px 11px;white-space:nowrap;',
            '  font-variant-numeric:tabular-nums;}',
            '.ag-sp-dot{width:7px;height:7px;border-radius:50%;flex:0 0 auto;}',
            '.ag-sp-dot.green{background:#34d399;box-shadow:0 0 5px rgba(52,211,153,0.8);}',
            '.ag-sp-dot.yellow{background:#fbbf24;box-shadow:0 0 5px rgba(251,191,36,0.8);}',
            '.ag-sp-dot.red{background:#fb7185;box-shadow:0 0 5px rgba(251,113,133,0.9);animation:agSpBlink 1.2s ease-in-out infinite;}',
            '@keyframes agSpBlink{0%,100%{opacity:1}50%{opacity:0.35}}',
            '.ag-sp-num{font-family:var(--font-mono,ui-monospace,Menlo,monospace);font-weight:700;color:var(--data,#e6bd76);}',
            '.ag-sp-old{color:var(--text-muted);font-weight:600;}',
            'body.ag-fix-lost #ag-kb-dist,body.ag-fix-lost #sheet-dist,body.ag-fix-lost #ag-kapsa-d{opacity:.45;}',
            '.ag-sp-num sup{font-size:calc(9px * var(--ag-font-scale, 1));margin-left:1px;opacity:0.7;}',
            '.ag-sp-avg{opacity:0.82;}',
            '.ag-sp-sep{opacity:0.32;}',
            '.ag-sp-alert{font-weight:700;}',
            '.ag-sp-alert.yellow{color:var(--warning,#fbbf24);}',
            '.ag-sp-alert.red{color:var(--danger,#fb7185);}',
            '.ag-sp-msg{font-weight:600;opacity:0.85;flex:1 1 auto;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
            // SLOUČENÝ PRUH: text upozornění z centra + počítadlo, když jich visí víc.
            // Text se musí umět zkrátit, jinak by dlouhá hláška vytlačila čísla
            // (přesnost a azimut) mimo pilulku — a ta jsou tu to hlavní.
            // ⚠ JEDEN RADEK. Dvouradkove zalomeni (29. 8. 2026) sem prislo jen proto, ze
            // bublina byla uzsi o siluetu presnosti vlevo nahore. Silueta je od 30. 8.
            // pryc, bublina ma zase celou sirku a hlaska se na radek vejde — dva radky
            // z ni delaly „zmacklou" placku. Kdyz se text presto nevejde, radeji se
            // useknou tri tecky nez aby narostla vyska; cisla vedle nej mohou spadnout
            // na dalsi radek (flex-wrap vyse).
            // ⚠ `min-width:0`, ne `min(44vw, 9.5em)`. Flexovy prvek ma implicitne
            //   `min-width:auto`, takze se pod svuj obsah nesmrskne — s pevnym
            //   spodkem 44vw vytlacil text pri plnem obsahu cisla z pilulky ven
            //   (a s flex-wrap misto toho na druhy radek). S nulou se zkrati text,
            //   coz je spravne poradi obeti: cisla jsou tu to hlavni.
            '.ag-sp-head .ag-sp-alert{flex:1 1 auto;min-width:0;max-width:100%;overflow:hidden;',
            '  text-overflow:ellipsis;white-space:nowrap;}',
            '.ag-sp-ncount{font-family:var(--font-mono,ui-monospace,monospace);font-weight:700;',
            '  font-size:calc(9.5px * var(--ag-font-scale, 1));line-height:1;padding:2px 5px;border-radius:999px;',
            '  background:var(--surface-3,rgba(255,255,255,0.14));color:var(--text-color,#e6e8eb);flex:0 0 auto;}',
            // křížek „Rozumím" u textu upozornění ve SBALENÉ pilulce. ⚠ VÝŠKA PILULKY
            // SE NESMÍ HNOUT (viz strop u velikosti výše) — tlačítko je 18 px, ale
            // zápornými okraji zabírá ve flexu jen 12 px jako písmo; přesah 3 px na
            // každou stranu se vejde do svislého odsazení hlavičky (5 px).
            '.ag-sp-x{flex:0 0 auto;width:18px;height:18px;margin:-3px 0;padding:0;border:none;border-radius:50%;',
            '  background:var(--surface-3,rgba(255,255,255,0.14));color:inherit;',
            '  font:700 12px/18px var(--font-ui,system-ui);cursor:pointer;-webkit-tap-highlight-color:transparent;}',
            '.ag-sp-x:focus-visible{outline:2px solid var(--accent,#2f9e74);outline-offset:1px;}',
            // terč prstu 34 px, kresba zůstává 18 px (12. 9. 2026: křížek se netrefil)
            '.ag-sp-x{position:relative;}.ag-sp-x::before{content:"";position:absolute;inset:-8px;border-radius:50%;}',
            'body.ag-glove .ag-sp-x{width:24px;height:24px;margin:-6px 0;line-height:24px;}',
            // řádek v rozbaleném detailu, který vede na kartu se všemi hláškami
            '.ag-sp-note{display:flex;align-items:center;gap:8px;width:100%;margin:0 0 8px;padding:9px 10px;',
            '  border-radius:10px;cursor:pointer;text-align:left;',
            '  background:rgba(255,255,255,0.06);border:1px solid var(--glass-border,rgba(255,255,255,0.12));',
            '  color:var(--text-color,#e6e8eb);font:600 calc(12.5px * var(--ag-font-scale, 1))/1.35 var(--font-ui,system-ui),sans-serif;}',
            '.ag-sp-note-tx{flex:1 1 auto;min-width:0;}',
            '.ag-sp-note-go{opacity:0.5;flex:0 0 auto;}',
            '.ag-sp-note:focus-visible{outline:2px solid var(--accent,#2f9e74);outline-offset:2px;}',
            '.ag-sp-caret{flex:0 0 auto;align-self:center;margin-left:4px;width:5px;height:5px;box-sizing:border-box;',
            '  border-right:1.6px solid currentColor;border-bottom:1.6px solid currentColor;border-radius:1px;',
            '  opacity:0.45;transform:rotate(45deg);transform-origin:60% 60%;transition:transform .16s ease;}',
            '#ag-sp.ag-sp-open .ag-sp-caret{transform:rotate(-135deg);}',
            '@media (prefers-reduced-motion: reduce){.ag-sp-caret{transition:none;}}',
            // rozbalený detail (na místě, pod hlavičkou)
            // OPRAVA 27. 7. — „rozbalená lišta se překrývá s Nástroji a Body“.
            // PŘÍČINA: detail neměl žádný výškový strop. Se čtyřmi řádky (GPS · Sever ·
            // Data · Baterie) včetně rad a třemi tlačítky naroste
            // přes 350 px, začíná hned pod výřezem a je široký min(86vw,336px) — spadne
            // tedy přesně do dráhy svislé lišty #dock (ta má střed v 60 % výšky displeje).
            // ŘEŠENÍ: strop --ag-sp-maxh počítá fitBody() z živé polohy #dock; co se
            // nevejde, roluje (touch-action musí být pan-y — html+body mají none).
            '.ag-sp-body{width:min(86vw,336px);padding:2px 13px 11px;border-top:1px solid var(--glass-border,rgba(255,255,255,0.1));',
            '  cursor:default;animation:agSpIn 0.16s ease both;',
            '  max-height:var(--ag-sp-maxh,46vh);overflow-y:auto;overscroll-behavior:contain;',
            '  -webkit-overflow-scrolling:touch;touch-action:pan-y;}',
            '@keyframes agSpIn{from{opacity:0;transform:translateY(-4px);}}',
            '.ag-sp-row{display:flex;gap:8px;align-items:flex-start;padding:8px 0;border-bottom:1px solid var(--glass-border,rgba(255,255,255,0.07));}',
            '.ag-sp-row:last-of-type{border-bottom:none;}',
            '.ag-sp-row .ag-sp-dot{margin-top:4px;}',
            '.ag-sp-k{font-size:calc(11.5px * var(--ag-font-scale, 1));font-weight:700;width:52px;flex:0 0 auto;}',
            '.ag-sp-v{flex:1;min-width:0;font:400 11.5px/1.4 var(--font-ui,system-ui);color:var(--text-muted,#9aa1ac);white-space:normal;}',
            '.ag-sp-v b{color:var(--text-color,#eceef2);font-weight:600;}',
            '.ag-sp-v .ag-sp-a{display:block;margin-top:2px;color:var(--text-color,#eceef2);}',
            '.ag-sp-a::before{content:"→ ";color:var(--accent,#2f9e74);font-weight:700;}',
            '.ag-sp-acts{display:flex;gap:6px;margin-top:10px;}',
            '.ag-sp-acts button{flex:1;padding:9px 5px;border-radius:10px;cursor:pointer;',
            '  border:1px solid var(--glass-border,rgba(255,255,255,0.14));background:var(--surface-2,rgba(255,255,255,0.07));',
            '  color:inherit;font:600 10.5px/1.15 var(--font-ui,system-ui);}',
            '.ag-sp-acts button.ag-sp-prim{background:var(--accent,#2f9e74);border-color:transparent;color:#fff;}',
            // venku dobře viditelná varianta
            'body.outdoor-mode #ag-sp{background:#0a0e1a;border-color:rgba(255,255,255,0.85);font-size:calc(13px * var(--ag-font-scale, 1));}',
            'body.light-mode.outdoor-mode #ag-sp{background:#fff;border-color:rgba(10,14,26,0.7);}',
            'body.ag-glove #ag-sp .ag-sp-head{padding:6px 13px;font-size:calc(12.5px * var(--ag-font-scale, 1));}',
            'body.ag-glove #ag-sp .ag-sp-acts button{padding:12px 5px;}',
            // sloučené panely — dokud je bublina zapnutá, jsou schované (v DOM zůstávají)
            'body.ag-bubble #compass-debug,body.ag-bubble #gps-avg,',
            'body.ag-bubble #ag-cstab,body.ag-bubble #info{display:none !important;}'
        ].join('\n');
        (document.head || document.documentElement).appendChild(st);
    }

    // ---- UI --------------------------------------------------------------------------
    function ensureBar() {
        var el = document.getElementById('ag-sp');
        if (el) return el;
        el = document.createElement('div');
        el.id = 'ag-sp';
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('aria-label', 'Stav měření — klepni pro detail a rady');
        el.addEventListener('click', function (e) {
            // křížek „Rozumím" ve sbalené hlavičce — vyškrtne hlášku, detail neotvírá
            var x = e.target.closest && e.target.closest('.ag-sp-x');
            if (x) {
                e.stopPropagation();
                try { if (window.AGNotify && typeof AGNotify.dismiss === 'function') AGNotify.dismiss(x.getAttribute('data-note')); }
                catch (err) { window.AG && AG.swallow && AG.swallow(err, 'stavovy-pruh:dismissNote'); }
                _lastHead = _lastBody = '';
                renderBar();
                return;
            }
            if (e.target.closest('.ag-sp-body')) return;   // klik uvnitř detailu nezavírá
            toggle();
        });
        el.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
        });
        (document.body || document.documentElement).appendChild(el);
        // pozici NEŘEŠÍME přes AGHud (drag/pinch) — sloupec #ag-stack prvek adoptuje
        // a přepne na position:static, takže by tažení stejně nic nedělalo
        mirrorAz();
        mirrorInfo();
        mirrorFade();
        return el;
    }
    function toggle() {
        _open = !_open;
        if (_open) { _alertTs = 0; _openTs = Date.now(); }   // po otevření už není co blikat v hlavičce
        _lastHead = _lastBody = '';   // vynutit překreslení
        renderBar();
    }
    function close() { if (!_open) return; _open = false; _lastHead = _lastBody = ''; renderBar(); }

    // Nejzávažnější upozornění z centra (js/upozorneni.js). Dokud je jeho karta
    // sbalená, NEKRESLÍ si vlastní pilulku a text patří do tohohle pruhu — nahoře
    // je pak jeden pruh místo dvou nad sebou.
    function noteNow() {
        try {
            if (!window.AGNotify || typeof AGNotify.worst !== 'function') return null;
            return AGNotify.worst();
        } catch (e) { return null; }
    }
    // Úrovně se v obou modulech jmenují JINAK: centrum upozornění má
    // danger/warn/ok/info (LVL v js/upozorneni.js), tenhle pruh green/yellow/red
    // (stejná jména mají i .ag-sp-dot a .ag-sp-alert v CSS). Tady je ten převod.
    function noteCls(level) {
        if (level === 'danger') return 'red';
        if (level === 'warn') return 'yellow';
        return 'green';
    }

    function headHtml(g, ar, d, b) {
        var w = worst(g, ar, d, b);
        var note = noteNow();
        // Upozornění PŘEBIJE i tečku závažnosti: centrum agreguje víc modulů než
        // tenhle pruh, takže když hlásí kritický stav, nesmí tu svítit zelená.
        // ⚠ 31. 8. 2026 — ODDĚLOVAČE SE LEPILY NATVRDO ZA KAŽDÝ KUS, takže když další
        // kus nebyl, zůstala v pilulce viset tečka: bez GPS fixu se četlo
        // „GPS bez fixu 7 s — poloha může být posunutá · —". Teď se kusy sbírají do
        // seznamu a tečky se dosadí AŽ MEZI TY, které opravdu jsou.
        var h = '<span class="ag-sp-dot ' + (note ? noteCls(note.level) : w) + '"></span>';
        var parts = [];
        var alertTxt = '';   // text hlášky v pilulce (kvůli _trim, viz níže)
        if (note) {
            // Vlastní alertFor() se záměrně přeskakuje — centrum tu hlášku už nese
            // (jinak by tu „Srovnej sever" stálo dvakrát vedle sebe).
            // Křížek = „Rozumím": vyškrtne hlášku ROVNOU z pilulky (jedno ťuknutí),
            // dřív vedla jediná cesta přes detail → kartu upozornění (tři ťuknutí).
            // O paměť odkliknutí se stará modul hlášky (gps-warn se ozve zas až při
            // výrazném zhoršení) — tady se jen volá AGNotify.dismiss(id).
            // note.short = kratší podoba pro pilulku (modul ji dá, když je věta dlouhá)
            alertTxt = String(note.short || note.text || '');
            parts.push('<span class="ag-sp-alert ' + noteCls(note.level) + '">' + esc(alertTxt) + '</span>'
                + (note.count > 1 ? '<span class="ag-sp-ncount">' + note.count + '</span>' : '')
                + (note.id ? '<button type="button" class="ag-sp-x" data-note="' + esc(note.id)
                    + '" aria-label="' + esc(window.AGJazyk ? AGJazyk.t('Rozumím, skrýt upozornění') : 'Rozumím, skrýt upozornění') + '">×</button>' : ''));   // pruh se překresluje často — přeložit hned, ne až pozorovatelem
        } else if (_msg && (Date.now() - _msgTs) < MSG_MS) {
            // hláška z #info (krátkodobá: „Stahuji data…")
            alertTxt = String(_msg);
            parts.push('<span class="ag-sp-msg">' + esc(alertTxt) + '</span>');
        } else {
            var al = alertFor(g, ar, d, b);
            if (al && (Date.now() - _alertTs) < ALERT_MS) { alertTxt = T(al.t); parts.push('<span class="ag-sp-alert ' + al.c + '">' + esc(alertTxt) + '</span>'); }
        }
        // BLIKÁNÍ ZLEVA DOPRAVA (nahlášeno 15. 9. 2026: „upozornění v horní bublině mi
        // bliká zleva doprava, je to otravné"). PŘÍČINA: když se hláška s čísly do
        // pilulky nevešla, fitHead() azimut (a přesnost) z DOM vyhodil — jenže
        // mirrorAz() pak 5× za vteřinu zjistil, že `.ag-sp-az` chybí, a vynutil
        // renderBar(), který azimut zase postavil; o snímek později ho fitHead zase
        // uřízl. Pilulka je vystředěná, takže s každým cyklem změnila šířku a text
        // hlášky poskočil doleva a zpět. ŘEŠENÍ: co fitHead u dané hlášky uřízl, se
        // při dalším překreslení TÉŽE hlášky už do HTML nedává (a mirrorAz chybějící
        // azimut v takovém případě nedohání). Jiná hláška = měří se znovu.
        var keep = !!(alertTxt && _trim.txt === alertTxt);
        // sestaveno z čísel, ne z textu uživatele. Prázdná pomlčka se ukáže, JEN když
        // vedle ní nestojí věta, která už říká totéž slovy („GPS bez fixu…").
        var accv = accHtml();
        if (accv && !((accv === '—' || stariFixu() > 30000) && parts.length) && !(keep && _trim.acc)) parts.push('<span class="ag-sp-num ag-sp-acc">' + accv + '</span>');
        var az = azHtml();
        if (az && !(keep && _trim.az)) parts.push('<span class="ag-sp-num ag-sp-az">' + az + '</span>');
        h += parts.join('<span class="ag-sp-sep">·</span>');
        // šipka je PRÁZDNÝ span obarvený v CSS — dřív to byly znaky ▴/▾, které si
        // každý systém bere z jiného záložního fontu (na iOS vyjdou o polovinu
        // menší) a přepnutí znaku byl skok. Viz stejná oprava v js/nastroje-ukony.js.
        h += '<span class="ag-sp-caret"></span>';
        return h;
    }
    function row(name, s, extra) {
        if (!s) return '';
        return '<div class="ag-sp-row"><span class="ag-sp-dot ' + s.c + '"></span><span class="ag-sp-k">' + esc(name) + '</span>'
            + '<span class="ag-sp-v">' + esc(T(s.d)) + (extra || '') + (s.a ? '<span class="ag-sp-a">' + esc(T(s.a)) + '</span>' : '') + '</span></div>';
    }
    function actsHtml() {
        var h = '';
        // jen Detail GPS (v449, uživatel: „ten zbytek bych dal pryč, zbytečně to tam překáží"):
        // Srovnat sever, Skóre místa a Proč ± z bubliny pryč
        if (typeof window.openGpsAvgModal === 'function') h += '<button type="button" data-act="gps">Detail GPS</button>';
        return h ? '<div class="ag-sp-acts">' + h + '</div>' : '';
    }
    function bodyHtml(g, ar, d, b) {
        var a = avgInfo();
        var gExtra = (a && a.detail) ? (' ' + a.detail) : '';
        var az = azHtml();
        var arExtra = (az ? (' ' + T('Azimut <b>{a}</b>.', { a: az })) : '') + cstabText();
        // Když v pruhu svítí upozornění, musí z něj vést cesta ke VŠEM hláškám.
        // Klepnutí na pruh záměrně dál otevírá tenhle detail (nemění se pod rukou,
        // co tlačítko dělá) a odsud se jde na kartu upozornění.
        var note = noteNow();
        var noteRow = note
            ? '<button type="button" class="ag-sp-note" data-act="notes">'
              + '<span class="ag-sp-dot ' + noteCls(note.level) + '"></span>'
              + '<span class="ag-sp-note-tx">' + esc(note.text) + '</span>'
              + (note.count > 1 ? '<span class="ag-sp-ncount">' + note.count + '</span>' : '')
              + '<span class="ag-sp-note-go" aria-hidden="true">›</span></button>'
            : '';
        return noteRow
            + row('GPS', g, gExtra)
            + row('Sever', ar, arExtra)
            + row('Data', d)
            + row('Baterie', b)
            + actsHtml();
    }
    function renderBar() {
        var el = ensureBar();
        var live = on();
        el.classList.toggle('ag-sp-on', live);
        document.body.classList.toggle('ag-bubble', live);
        if (!live) { if (_open) _open = false; return; }

        var g = gpsState(), ar = arState(), d = dataState(), b = batState();
        // změna problému → znovu na 10 s ukázat text
        var al = alertFor(g, ar, d, b);
        var key = al ? al.k : null;
        if (key !== _alertKey) { _alertKey = key; _alertTs = key ? Date.now() : 0; }

        var head = headHtml(g, ar, d, b);
        var body = _open ? bodyHtml(g, ar, d, b) : '';
        if (head === _lastHead && body === _lastBody) return;   // nic se nezměnilo — nepsat do DOM
        var headChanged = (head !== _lastHead), bodyChanged = (body !== _lastBody);
        _lastHead = head; _lastBody = body;
        el.classList.toggle('ag-sp-open', _open);
        el.setAttribute('aria-expanded', _open ? 'true' : 'false');
        // PROBLIKÁVÁNÍ (nahlášeno 8. 8. 2026 z telefonu: „pilulka při svipu problikává
        // tím, jak se aktualizuje").
        // PŘÍČINA: tady se přepisoval CELÝ innerHTML pilulky při každé změně. Detail
        // .ag-sp-body má náběhovou animaci `agSpIn` a ta se znovuvytvořením uzlu
        // PŘEHRÁLA ZNOVU — každé dvě vteřiny tedy celý rozbalený panel blikl. A protože
        // rozbalený detail obsahuje živé hodnoty (přesnost, azimut, baterie), měnil se
        // skoro pořád. Navíc mirrorAz() nuluje _lastHead, takže se překreslovalo i tehdy,
        // když se ve skutečnosti nic nezměnilo.
        // ŘEŠENÍ: hlavička a detail se přepisují ZVLÁŠŤ a jen ta část, která se opravdu
        // změnila. Uzel .ag-sp-body tak zůstane týž → animace se nepřehrává a posluchač
        // na něm drží (nemusí se navěšovat znovu).
        var headEl = el.querySelector('.ag-sp-head');
        var bodyEl = el.querySelector('.ag-sp-body');
        if (!headEl) {                       // první vykreslení — postavit kostru
            el.innerHTML = '<div class="ag-sp-head"></div>';
            headEl = el.querySelector('.ag-sp-head');
            bodyEl = null;
        }
        if (headChanged) { headEl.innerHTML = head; fitHead(headEl); }
        if (!_open) {
            if (bodyEl) bodyEl.remove();     // sbaleno → detail pryč (animace při dalším otevření je ŽÁDOUCÍ)
        } else {
            if (!bodyEl) {
                bodyEl = document.createElement('div');
                bodyEl.className = 'ag-sp-body';
                bodyEl.addEventListener('click', onAct);
                el.appendChild(bodyEl);
                bodyEl.innerHTML = body;
            } else if (bodyChanged) {
                bodyEl.innerHTML = body;     // TÝŽ uzel → agSpIn se nepřehraje
            }
        }
        fitBody();
    }
    // Když se hláška s čísly do pilulky nevejde, uřízlo se dřív TŘEMI TEČKAMI SLOVO
    // („GPS bez fixu 6 s · poloha…" — viděno 13. 9. 2026 na 390 px). Hláška je to
    // hlavní; čísla si člověk přečte po klepnutí. Pořadí obětí: azimut, pak přesnost.
    function fitHead(headEl) {
        // čtení scrollWidth hned po innerHTML = vynucený layout celé stránky;
        // po snímku (AG.poPaint) je zadarmo — viz js/ag-guard.js 3c
        if (window.AG && AG.poPaint) { AG.poPaint('sp-head', function () { fitHeadNow(headEl); }); return; }
        fitHeadNow(headEl);
    }
    function fitHeadNow(headEl) {
        try {
            var al = headEl.querySelector('.ag-sp-alert') || headEl.querySelector('.ag-sp-msg');   // i kratkodoba hlaska (Stahuji data)
            if (!al) { _trim = { txt: '', az: false, acc: false }; return; }
            var txt = al.textContent || '';
            if (txt !== _trim.txt) _trim = { txt: txt, az: false, acc: false };   // jiná hláška → měřit znovu
            var kusy = ['.ag-sp-az', '.ag-sp-acc'];
            for (var i = 0; i < kusy.length; i++) {
                if (al.scrollWidth <= al.clientWidth + 1) return;
                var n = headEl.querySelector(kusy[i]);
                if (!n) continue;
                var sep = n.previousElementSibling;
                if (sep && sep.classList.contains('ag-sp-sep')) sep.remove();
                n.remove();
                if (kusy[i] === '.ag-sp-az') _trim.az = true; else _trim.acc = true;
            }
        } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'stavovy-pruh:fitHead'); }
    }
    // Strop rozbaleného detailu, aby NIKDY nesahal na svislou lištu ovládání.
    // Počítá se z živého getBoundingClientRect(): lišta si mění polohu podle režimu
    // levé ruky, výšky displeje i počtu chipů, takže pevná hodnota v CSS by dřív
    // nebo později neseděla. Když lišta není vidět (modul odpojen), strop drží
    // spodní hrana okna.
    function fitBody() {
        if (window.AG && AG.poPaint) { AG.poPaint('sp-body', fitBodyNow); return; }
        fitBodyNow();
    }
    function fitBodyNow() {
        try {
            var el = document.getElementById('ag-sp'); if (!el) return;
            var bodyEl = el.querySelector('.ag-sp-body'); if (!bodyEl) return;
            var top = bodyEl.getBoundingClientRect().top;
            var limit = window.innerHeight;
            var dock = document.getElementById('dock');
            if (dock) {
                var r = dock.getBoundingClientRect();
                // jen když je lišta vidět a leží POD začátkem detailu (jinak by strop vyšel záporně)
                if (r.height > 0 && r.width > 0 && r.top > top + 60) limit = Math.min(limit, r.top);
            }
            bodyEl.style.maxHeight = Math.max(150, Math.round(limit - top - 12)) + 'px';
        } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'stavovy-pruh:fitBody'); }
    }
    function onAct(e) {
        var btn = e.target.closest('button[data-act]');
        if (!btn) return;
        e.stopPropagation();
        var act = btn.getAttribute('data-act');
        close();
        try {
            if (act === 'notes') { if (window.AGNotify && AGNotify.expand) AGNotify.expand(); }
            else if (act === 'gps') { if (typeof window.openGpsAvgModal === 'function') window.openGpsAvgModal(); }
        } catch (err) { window.AG && AG.swallow && AG.swallow(err, 'stavovy-pruh:onAct'); }
    }

    // ---- zdroje dat --------------------------------------------------------------------
    // časová značka srovnání severu: obal nudgeHeadingOffset (volá ho ar-calibrate,
    // ar-calib2, orient-point…) — uloží ts + polohu, od kterých se počítá expirace
    function wrapCalib() {
        if (window.__agSpCalWrapped || typeof window.nudgeHeadingOffset !== 'function') return;
        var orig = window.nudgeHeadingOffset;
        window.nudgeHeadingOffset = function () {
            var r = orig.apply(this, arguments);
            try { localStorage.setItem(CAL_KEY, JSON.stringify({ ts: Date.now(), lat: (haveUser() ? userLat : null), lng: (haveUser() ? userLng : null) })); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'stavovy-pruh:nudgeHeadingOffset'); }
            return r;
        };
        window.__agSpCalWrapped = true;
    }
    // azimut: přepisujeme jen když se text v #compass-debug opravdu změní
    // (grafika.js tam píše taky jen při změně) — žádný vlastní časovač navíc
    function mirrorAz() {
        try {
            var src = document.getElementById('compass-debug');
            if (!src || window.__agSpAzMo || typeof MutationObserver === 'undefined') return;
            window.__agSpAzMo = new MutationObserver(function () {
                // grafika.js přepisuje azimut i 60×/s — do bubliny stačí 5×/s
                // (co se nestihne, dorovná pravidelný tick); jinak zbytečně žere baterii.
                // POZOR na pořadí: škrcení MUSÍ být první. Dokud tu stálo `on()` nad ním,
                // sáhlo se do localStorage při KAŽDÉ změně azimutu (naměřeno 25 čtení/s
                // v klidovém AR) jen proto, aby se o řádek níž zjistilo, že se překreslovat
                // nebude. localStorage je synchronní, takže to ubíralo i plynulost.
                var t = Date.now();
                if (t - _azTs < 200) return;
                if (!on()) return;
                _azTs = t;
                var el = document.querySelector('#ag-sp .ag-sp-az');
                var az = azHtml();
                if (el && az) { el.innerHTML = az; _lastHead = ''; }
                else if (!el && !_trim.az) { _lastHead = ''; renderBar(); }   // uříznutý kvůli hlášce → nedohánět (blikání)
            });
            window.__agSpAzMo.observe(src, { childList: true, subtree: true, characterData: true });
        } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'stavovy-pruh:mirrorAz'); }
    }
    // stavové hlášky z #info („Stahuji data…", chyba GPS) — ukázat v bublině na 6 s
    function mirrorInfo() {
        try {
            var src = document.getElementById('info');
            if (!src || window.__agSpInfoMo || typeof MutationObserver === 'undefined') return;
            window.__agSpInfoMo = new MutationObserver(function () {
                var t = (src.textContent || '').replace(/\s+/g, ' ').trim();
                if (!t || t === _msg) return;
                _msg = t; _msgTs = Date.now(); _lastHead = '';
                renderBar();
            });
            window.__agSpInfoMo.observe(src, { childList: true, subtree: true, characterData: true });
        } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'stavovy-pruh:mirrorInfo'); }
    }
    // vyblednutí HUD po nečinnosti: zrcadlíme .ui-faded z #compass-debug (řeší grafika.js)
    function syncFade() {
        var el = document.getElementById('ag-sp'); if (!el) return;
        if (_open) { el.classList.remove('ui-faded'); return; }   // rozbalený detail nikdy neblednem
        var src = document.getElementById('compass-debug');
        el.classList.toggle('ui-faded', !!(src && src.classList.contains('ui-faded')));
    }
    function mirrorFade() {
        try {
            var src = document.getElementById('compass-debug');
            if (!src || window.__agSpFadeMo || typeof MutationObserver === 'undefined') return;
            window.__agSpFadeMo = new MutationObserver(syncFade);
            window.__agSpFadeMo.observe(src, { attributes: true, attributeFilter: ['class'] });
            syncFade();
        } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'stavovy-pruh:mirrorFade'); }
    }
    function watchBattery() {
        if (!navigator.getBattery) return;
        navigator.getBattery().then(function (b) {
            function upd() { _bat = { level: b.level, charging: b.charging }; renderBar(); }
            b.addEventListener('levelchange', upd);
            b.addEventListener('chargingchange', upd);
            upd();
        }).catch(function () {});
    }
    function checkTiles() {
        if (typeof caches === 'undefined') { _tilesCached = false; return; }
        // + vlastní mapa v telefonu (js/mapa-vektor.js: prohlížení i uložené okolí/oblasti)
        var vek = (window.AGMapaVektor && AGMapaVektor.vTelefonu) ? AGMapaVektor.vTelefonu().then(function (v) { return (v.prohlizeni || 0) + (v.ulozeno || 0); }).catch(function () { return 0; }) : Promise.resolve(0);
        Promise.all([caches.open(TILE_CACHE).then(function (c) { return c.keys(); }).then(function (k) { return k.length; }).catch(function () { return 0; }), vek])
            .then(function (a) { _tilesCached = (a[0] + a[1]) > 10; })
            .catch(function () { _tilesCached = false; });
    }
    function trackFix() {
        // preferuj přesný timestamp fixu z logika.js (window.AGFix, čte ho i gps-trust.js)
        if (window.AGFix && window.AGFix.ts) { _lastFixTs = window.AGFix.ts; return; }
        if (!haveUser()) return;
        if (userLat !== _lastLat || userLng !== _lastLng) { _lastLat = userLat; _lastLng = userLng; _lastFixTs = Date.now(); }
    }

    // ---- život modulu --------------------------------------------------------------------
    var _n = 0;
    function tick() {
        try {
            injectStyles();
            wrapCalib();
            trackFix();
            // rozbalený detail a půl minuty bez doteku → sbalit, ať nestíní ovládání
            if (_open && _openTs && (Date.now() - _openTs) > AUTO_CLOSE_MS) close();
            renderBar();
            if (_open) fitBody();      // lišta i obsah mění výšku i mimo překreslení
            syncFade();
            if ((_n++ % 15) === 0) checkTiles();   // ~1× za 30 s
        } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'stavovy-pruh:tick'); }
    }
    function init() {
        injectStyles();
        watchBattery();
        checkTiles();
        window.addEventListener('online', renderBar);
        window.addEventListener('offline', renderBar);
        // klepnutí mimo bublinu ji zase sbalí
        if (!window.__agSpOutside) {
            window.__agSpOutside = true;
            document.addEventListener('click', function (e) {
                if (!_open) return;
                if (e.target.closest && e.target.closest('#ag-sp')) return;
                close();
            }, true);
        }
        // práce s rozbaleným detailem (rolování, klepnutí) odkládá auto-sbalení
        if (!window.__agSpKeep) {
            window.__agSpKeep = true;
            ['touchstart', 'pointerdown', 'scroll'].forEach(function (evt) {
                document.addEventListener(evt, function (e) {
                    if (!_open) return;
                    try { if (e.target && e.target.closest && e.target.closest('#ag-sp')) _openTs = Date.now(); } catch (err) { window.AG && AG.swallow && AG.swallow(err, 'stavovy-pruh:init'); }
                }, true);
            });
            window.addEventListener('resize', function () {
                if (_open) fitBody();
                // jiná šířka → hláška se s čísly možná vejde (nebo naopak): měřit znovu
                if (_trim.az || _trim.acc) { _trim = { txt: '', az: false, acc: false }; _lastHead = ''; renderBar(); }
            });
        }
        if (!window.__agSpTimer) window.__agSpTimer = (window.AG && AG.uiInterval ? AG.uiInterval : setInterval)(tick, 2000);
        tick();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
    window.addEventListener('load', function () { setTimeout(init, 400); });

    window.AGStatusBar = {
        open: function () { if (!_open) { _open = true; _alertTs = 0; _openTs = Date.now(); _lastHead = _lastBody = ''; renderBar(); } },
        close: close,
        refresh: function () { _lastHead = _lastBody = ''; renderBar(); }
    };
})();
