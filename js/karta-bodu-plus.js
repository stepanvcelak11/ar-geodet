// ===== QTRIG — KARTA BODU, obsah (ODLOŽENÝ modul; eager shim je js/karta-bodu.js) =====
// Karta je PŘEHLED O BODU, ne navigace (na tu je mapa / AR / split — 12. 9. 2026):
//   • mozaika dat: Y/X velké + ikona druhu, přesnost barevně, stav vytyčení, výška,
//     „ode mě" (jen vzdálenost), kdo/kdy/odkud
//   • náčrt: u ÚŘEDNÍHO bodu OFICIÁLNÍ MÍSTOPISNÝ NÁČRT ČÚZK (15. 9. 2026, přání: „stáhnout
//     oficiální polohopis, vzít z něj čistě ten náčrt a hodit ho tam místo toho, co jsi
//     vytvářel ty — jsou tam míry k okolním věcem; odkaz na celý náčrt nechat") — obrázek
//     z geodetických údajů bodu, adresy zjišťuje worker (/cuzk/nacrt, cloud/worker.js),
//     obrázek jde rovnou od ČÚZK a service worker ho drží offline (TILE_CACHE).
//     U TB/ZhB je to celý list A4 → ukazuje se výřez pravého horního rohu (náčrt),
//     klepnutím celý list. Vlastní body, body bez odkazu a stav bez sítě dostanou
//     dál náčrt z appky: sousední body zakázky, oměrné v S-JTSK, parcely z vektorového
//     katastru nad ortofotem+KN; pod tím dlaždice oměrných
//   • odchylka ΔY/ΔX jen když stojíš na bodě (< 3 m) s průměrovanou polohou
//   • akce NAHOŘE (Doveď mě · Kontrolní bod · Vytyčeno) — do 13. 9. 2026 byly až pod
//     náčrtem a uživatel k „Doveď mě" musel rolovat („dej navádění někam nahoru");
//     karta jde tahat za proužek
// Fail-silent. Odstranění: smaž js/karta-bodu.js + řádek v index.html (a v sw.js).
// ==========================================================================================
(function () {
    'use strict';
    if (window.AGKartaBoduPlus) return;

    var TIMER = null, _pt = null;

    function esc(s) { return (window.AG && AG.esc) ? AG.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function n2(v) { return (Math.round(v * 100) / 100).toFixed(2).replace('.', ','); }
    function nD(v) { return Number(v).toFixed(window.agDes ? agDes() : 2).replace('.', ','); }   // výška podle volby 2/3 desetinných míst
    function n1(v) { return (Math.round(v * 10) / 10).toFixed(1).replace('.', ','); }
    // překlad věty se zástupci {n}… (13. 10. 2026) — v češtině vrací přesně původní text
    function tx(cs, o) { var v = cs; try { if (window.AGJazyk) v = AGJazyk.t(cs); } catch (e) { v = cs; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    // userLat aj. jsou v logika.js `let` (lexikální, ne window[...]) — proto Function
    var _gFn = {};
    function g(name) {
        try { if (name in window) return window[name]; } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:g'); }
        try {
            var f = _gFn[name] || (_gFn[name] = new Function('return typeof ' + name + '!=="undefined"?' + name + ':undefined'));
            return f();
        } catch (e) { return undefined; }
    }

    // ---- výpočty ----------------------------------------------------------------
    function myPos() {
        // PŘESNOST: pro odchylku má smysl jen průměrovaná poloha, ne poslední fix
        var r = g('gpsAvgResult');
        // #22 brána čerstvosti: gpsAvgResult drží poslední výsledek donekonečna (tunel, iOS suspend)
        var cerstve = (typeof window.agAvgFresh === 'function') ? window.agAvgFresh(15000) : true;
        if (r && r.ts && !cerstve) r = null;
        if (r && !r.coarse && r.n >= 2 && r.lat != null) return { lat: r.lat, lng: r.lng, alt: r.alt, sterr: r.sterr, n: r.n, avg: true };
        var la = g('userLat'), ln = g('userLng');
        if (la == null || ln == null) return null;
        return { lat: la, lng: ln, alt: g('userAlt'), sterr: g('currentGpsAccuracy'), n: 1, avg: false };
    }
    // Δ v S-JTSK (kladné Y/X jako všude v appce) — to je řeč, kterou geodet čte
    function deltaJtsk(from, to) {
        try {
            if (typeof proj4 !== 'function') return null;
            var a = window.agMistniPole(from.lat, from.lng);
            var b = window.agMistniPole(to.lat, to.lng);
            var dy = b[0] - a[0];
            var dx = b[1] - a[1];
            return { dy: dy, dx: dx, d: Math.sqrt(dy * dy + dx * dx) };
        } catch (e) { return null; }
    }
    function distTo(pt) {
        try {
            var la = g('userLat'), ln = g('userLng');
            if (la != null && typeof getDistance === 'function') return getDistance(la, ln, pt.lat, pt.lng);
        } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:distTo'); }
        return null;
    }
    // výška bodu: vlastní bod (pt.vyska) i úřední záznam ČÚZK (rawData)
    function ptElev(pt) {
        if (pt.vyska != null && isFinite(pt.vyska)) return Number(pt.vyska);
        try {
            var p = pt.rawData; if (!p) return null;
            // ČÚZK BodovaPole (ověřeno 12. 9. 2026): výška Bpv je ve VŠECH vrstvách (ZPBP, ZhB, PPBP,
            // ZVBP/PVBP = nivelační) v poli VYSKA; HEL je elipsoidická — tu nechceme.
            var KEYS = ['VYSKA_BPV', 'NADMORSKA_VYSKA', 'VYSKA_BODU', 'VYSKA_H', 'H_BPV', 'VYSKA', 'H'];
            for (var k in p) {
                if (KEYS.indexOf(k.toUpperCase()) < 0) continue;
                var v = parseFloat(String(p[k]).replace(',', '.'));
                if (isFinite(v) && v > 50 && v < 3000) return v;
            }
        } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:ptElev'); }
        return null;
    }

    // ---- styly --------------------------------------------------------------------
    function injectStyles() {
        if (document.getElementById('ag-kb-style')) return;
        var st = document.createElement('style');
        st.id = 'ag-kb-style';
        st.textContent = [
            '#ag-kb-nav{display:flex;align-items:center;gap:12px;margin:0 0 12px;padding:12px 14px;border-radius:14px;',
            '  background:var(--surface-1,rgba(255,255,255,0.05));border:1px solid var(--glass-border,rgba(255,255,255,0.09));}',
            '#ag-kb-dev{margin:0 0 12px;padding:11px 13px;border-radius:12px;font:600 12.5px/1.45 var(--font-ui,system-ui);',
            '  background:rgba(52,211,153,0.10);border-left:4px solid #34d399;}',
            '#ag-kb-dev.warn{background:rgba(251,191,36,0.10);border-left-color:#fbbf24;}',
            '#ag-kb-dev b{font-family:var(--font-mono,ui-monospace,Menlo,monospace);font-variant-numeric:tabular-nums;}',
            '#ag-kb-dev em{display:block;margin-top:3px;font-style:normal;font-weight:500;color:var(--text-muted,#9aa1ac);font-size:calc(11.5px * var(--ag-font-scale, 1));}',
            '#ag-kb-acts{display:flex;gap:7px;margin:0 0 14px;}',
            // Čtyři akce (u úředního bodu s „Našel jsem ho") do mřížky 2×2 (18. 9. 2026 večer, T4):
            // v řadě měl každý ~80 px, „Našel jsem ho / ještě 40 m" šlo na tři řádky a tlačítko bylo
            // o polovinu vyšší než sousedé. Ve dvou sloupcích má každé ~170 px a všechna jsou stejně vysoká.
            '#ag-kb-acts:has(> button:nth-child(4)){display:grid;grid-template-columns:1fr 1fr;}',
            '#ag-kb-acts button{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;padding:11px 4px;cursor:pointer;',
            '  border-radius:12px;border:1px solid var(--glass-border,rgba(255,255,255,0.14));background:var(--surface-2,rgba(255,255,255,0.07));',
            '  color:var(--text-color,#eceef2);font:600 11px/1.15 var(--font-ui,system-ui);text-align:center;}',
            '#ag-kb-acts button .icon{width:19px;height:19px;}',
            '#ag-kb-hint{margin:-8px 0 12px;font-size:calc(11.5px * var(--ag-font-scale, 1));line-height:1.45;color:var(--text-muted,#9aa1ac);}',
            '#ag-kb-hint b{color:var(--text-color,#eceef2);font-weight:600;}',
            '#ag-kb-acts button[data-a="nav"]:not(.on){background:var(--accent-fill,var(--accent-grad,#21815b));border-color:transparent;color:#fff;font-size:calc(14px * var(--ag-font-scale,1));}',
            '#ag-kb-acts button.on{background:var(--accent,#2f9e74);border-color:transparent;color:#fff;}',
            'body.ag-glove #ag-kb-acts button{padding:14px 4px;font-size:calc(12px * var(--ag-font-scale, 1));}',
            // hlavička: číslo velké, druh a kód jako štítky; původní řádky grafika.js jen schované
            '#bottom-sheet #det-title{font:800 calc(26px * var(--ag-font-scale,1))/1.1 var(--font-display,system-ui);letter-spacing:-.01em;margin:0 0 6px !important;}',
            '#bottom-sheet #det-subtitle{display:flex;flex-wrap:wrap;gap:6px;padding:0;background:none;border:0;margin:0 0 14px !important;font-size:calc(11px * var(--ag-font-scale,1)) !important;}',
            '#bottom-sheet #det-subtitle .ag-kb-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;font:600 11px/1 var(--font-ui,system-ui);',
            '  background:var(--surface-2,rgba(255,255,255,.07));border:1px solid var(--glass-border,rgba(255,255,255,.12));color:var(--text-muted,#9aa1ac);}',
            '#bottom-sheet #det-subtitle .ag-kb-chip svg{width:13px;height:13px;flex:none;margin:0;}',
            '#bottom-sheet #det-subtitle .ag-kb-chip.kod{color:var(--accent,#2f9e74);border-color:var(--accent-line,rgba(47,158,116,.4));background:var(--accent-soft,rgba(47,158,116,.12));}',
            '#bottom-sheet #det-subtitle .ag-kb-chip.ok{color:#3fbc8c;}',
            '#det-body > .geo-data-row,#det-body > div[style*="border-left:4px solid #fbbf24"],#det-body > div[style*="font-style:italic"]{display:none;}',
            '#bottom-sheet .sheet-actions .btn{border-radius:12px;}',
            // ===== KARTA JAKO PŘEHLED (12. 9. 2026): mozaika dat + náčrt okolí ===========
            '#ag-kb-nav{display:none;}',
            '#ag-kb-acts{margin:0 0 12px;}',
            // ===== ÚDAJE JAKO JEDEN SEZNAM (v449, uživatel: „hezčeji a přehledněji") =====
            // Devět dlaždic různé velikosti nešlo přelétnout očima. Teď: vlevo co, vpravo kolik, čísla
            // pod sebou zarovnaná doprava; vzdálenost je nahoře vedle jména, protože tu hledá každý první.
            '#ag-kb-od{float:right;margin:2px 0 0 14px;text-align:right;}',
            '#ag-kb-od b{display:block;font:700 calc(20px * var(--ag-font-scale,1))/1.15 var(--font-display,system-ui);font-variant-numeric:tabular-nums;color:var(--text-color,#e6e8eb);white-space:nowrap;}',
            '#ag-kb-od small{display:block;font:500 calc(12px * var(--ag-font-scale,1))/1.3 var(--font-ui,system-ui);color:var(--text-muted,#9aa1ac);}',
            '.ag-kb-bento{margin:0 0 12px;border-radius:14px;overflow:hidden;background:var(--surface-1,rgba(255,255,255,.05));border:1px solid var(--glass-border,rgba(255,255,255,.09));}',
            '.ag-kb-t{padding:0 14px;}',
            '.ag-kb-t:not(.yx),.ag-kb-t.yx>div{display:flex;align-items:baseline;justify-content:space-between;gap:16px;padding-block:10px;}',
            '.ag-kb-t+.ag-kb-t,.ag-kb-t.yx>div+div{border-top:1px solid var(--glass-border,rgba(255,255,255,.08));}',
            '.ag-kb-t small{flex:none;font:500 calc(13px * var(--ag-font-scale,1))/1.35 var(--font-ui,system-ui);color:var(--text-muted,#9aa1ac);}',
            '.ag-kb-t b{min-width:0;font:600 calc(14.5px * var(--ag-font-scale,1))/1.35 var(--font-ui,system-ui);font-variant-numeric:tabular-nums;color:var(--text-color,#e6e8eb);text-align:right;overflow-wrap:anywhere;}',
            '.ag-kb-t b i{font-style:normal;font-weight:500;color:var(--text-muted,#9aa1ac);}',
            // Y/X se NIKDY neuřezává ani neláme (320 px: popisek ~62 px + 12 znaků po ~10 px se vejde)
            '.ag-kb-t.yx b{font-size:calc(17px * min(1.2, var(--ag-font-scale,1)));font-weight:700;white-space:nowrap;}',
            '.ag-kb-t.yx{cursor:pointer;}',
            '.ag-kb-t.acc b::before{content:"";display:inline-block;width:9px;height:9px;margin-right:7px;border-radius:50%;background:var(--text-muted,#9aa1ac);}',
            '.ag-kb-t.acc.ok b::before{background:#3fbc8c;}.ag-kb-t.acc.warn b::before{background:var(--warning,#fbbf24);}.ag-kb-t.acc.bad b::before{background:#e2685f;}',
            '.ag-kb-sk{position:relative;margin:0 0 8px;border-radius:14px;overflow:hidden;background:#0f151d;border:1px solid var(--glass-border,rgba(255,255,255,.12));}',
            '.ag-kb-sk .lg{position:absolute;left:9px;top:7px;font:600 10px/1.4 var(--font-ui,system-ui);color:var(--text-muted,#9aa1ac);pointer-events:none;}',
            '.ag-kb-sk .lg i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px;vertical-align:middle;font-style:normal;}',
            '.ag-kb-sk .pz{position:absolute;left:0;right:0;bottom:0;padding:22px 10px 8px;text-align:center;font:500 11px/1.4 var(--font-ui,system-ui);color:var(--text-muted,#9aa1ac);background:linear-gradient(transparent,rgba(0,0,0,.55));pointer-events:none;}',
            '.ag-kb-om{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:0 0 4px;}',
            '.ag-kb-om div{padding:7px 6px;border-radius:10px;background:var(--surface-1,rgba(255,255,255,.05));border:1px solid var(--glass-border,rgba(255,255,255,.08));text-align:center;min-width:0;}',
            '.ag-kb-om small{display:block;font:600 9.5px/1.2 var(--font-ui,system-ui);color:var(--text-muted,#9aa1ac);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
            '.ag-kb-om b{display:block;font:700 calc(13px * var(--ag-font-scale,1))/1.3 var(--font-mono,ui-monospace,monospace);color:var(--warning,#fbbf24);}',
            '.ag-kb-sk .leaflet-container{background:#0f151d;font-family:var(--font-ui,system-ui);}',
            '.ag-kb-sk .leaflet-control-scale-line{background:rgba(11,15,21,.6);color:#e6e8eb;border-color:#e6e8eb;font-size:10px;}',
            '.ag-kb-ml{white-space:nowrap;font:700 11px/1 var(--font-mono,ui-monospace,Menlo,monospace);color:#e6e8eb;text-shadow:0 0 3px #000,0 0 3px #000,0 0 2px #000;}',
            '.ag-kb-ml.om{color:#fbbf24;font-weight:600;}.ag-kb-ml.ja{color:#3fbc8c;font-size:12.5px;}.ag-kb-ml.ty{color:#fff;font-family:var(--font-ui,system-ui);}',
            '.ag-kb-polo{position:absolute;right:8px;bottom:8px;z-index:500;display:inline-flex;align-items:center;gap:6px;padding:8px 11px;border-radius:999px;',
            '  background:rgba(11,15,21,.85);border:1px solid rgba(255,255,255,.2);color:#fff;font:700 11.5px/1 var(--font-ui,system-ui);text-decoration:none;}',
            '.ag-kb-polo .icon{width:14px;height:14px;}',
            '.ag-kb-sk .lg{z-index:500;left:6px;top:6px;padding:4px 8px;border-radius:8px;background:rgba(11,15,21,.72);color:#e6e8eb;}',
            // oficiální náčrt ČÚZK: černá kresba na bílé — bílý podklad i v tmavém motivu
            '.ag-kb-of{position:relative;background:#fff;min-height:120px;cursor:zoom-in;}',
            '.ag-kb-of img{display:block;width:100%;height:auto;max-height:300px;object-fit:contain;background:#fff;}',
            '.ag-kb-of.dva{display:grid;grid-template-columns:3fr 2fr;gap:0;}',
            '.ag-kb-of.dva img{max-height:240px;border-left:1px solid #ddd;}.ag-kb-of.dva img:first-child{border-left:0;}',
            // celý list geodetických údajů (TB/ZhB): náčrt je v pravém horním rohu listu A4
            // (x 64–100 %, y 10–35 %) → výřez přes procenta šířky, celý list po klepnutí
            '.ag-kb-of.list{overflow:hidden;aspect-ratio:1/1;}',
            '.ag-kb-of.list img{position:absolute;width:278%;max-width:none;max-height:none;height:auto;left:-178%;top:-38%;}',
            '.ag-kb-of.list.cely{aspect-ratio:auto;max-height:70vh;overflow:auto;cursor:zoom-out;}',
            '.ag-kb-of.list.cely img{position:static;width:100%;}',
            '.ag-kb-of.cely.dva{grid-template-columns:1fr;}.ag-kb-of.cely.dva img{border-left:0;border-top:1px solid #ddd;}.ag-kb-of.cely.dva img:first-child{border-top:0;}',
            '.ag-kb-of .wait{padding:26px 10px;text-align:center;font:500 12px/1.4 var(--font-ui,system-ui);color:#556;}',
            // patička pod náčrtem: popisek + odkaz na celé údaje (ne přes kresbu — čísla oměrných musí zůstat vidět)
            '.ag-kb-of-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px 6px 10px;background:#f3f4f6;color:#334;font:600 10.5px/1.3 var(--font-ui,system-ui);}',
            '.ag-kb-of-foot a{display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border-radius:999px;background:#0f151d;color:#fff;font:700 11px/1 var(--font-ui,system-ui);text-decoration:none;white-space:nowrap;}',
            '.ag-kb-of-foot a .icon{width:13px;height:13px;}',
            '.ag-kb-of .rozbal{position:absolute;right:8px;top:8px;z-index:2;padding:6px 9px;border-radius:999px;border:1px solid rgba(0,0,0,.2);background:rgba(255,255,255,.9);color:#223;font:700 10.5px/1 var(--font-ui,system-ui);cursor:pointer;}',
            '.ag-kb-app{display:block;width:100%;margin:0 0 8px;padding:8px 10px;border-radius:10px;border:1px dashed var(--glass-border,rgba(255,255,255,.2));background:transparent;color:var(--text-muted,#9aa1ac);font:600 11.5px/1.3 var(--font-ui,system-ui);cursor:pointer;text-align:center;}',
            // proužek karty = úchyt: větší plocha na prst, bez změny vzhledu
            '#bottom-sheet .sheet-handle{position:relative;}',
            '#bottom-sheet .sheet-handle::before{content:"";position:absolute;left:-60px;right:-60px;top:-14px;bottom:-14px;}',
            '#bottom-sheet{touch-action:pan-y;}',
            // světlý motiv: žlutá a zelená na bílé nejsou čitelné
            'body.light-mode .ag-kb-om b{color:#b45309;}'
        ].join('\n');
        (document.head || document.documentElement).appendChild(st);
    }

    // ---- vykreslení ------------------------------------------------------------------
    function fillDev(pt) {
        var box = document.getElementById('ag-kb-dev');
        if (!box) return;
        var me = myPos();
        if (!me) { box.style.display = 'none'; return; }
        var dd = deltaJtsk(me, pt);
        if (!dd) { box.style.display = 'none'; return; }
        // Odchylka dává smysl, jen když stojíš prakticky na bodě a máš průměr.
        // Daleko od bodu se box vůbec neukáže — karta je přehled, ne navigace (12. 9. 2026).
        var far = dd.d > 3;
        if (far) { box.style.display = 'none'; return; }
        box.style.display = '';
        var loose = !me.avg || (me.sterr != null && me.sterr > 0.5);
        box.classList.toggle('warn', far || loose);
        var cm = function (v) { return (v >= 0 ? '+' : '−') + Math.round(Math.abs(v) * 100) + ' cm'; };
        box.innerHTML = 'Stojím od bodu <b>' + (dd.d < 10 ? n2(dd.d) : n1(dd.d)) + ' m</b> — Δ Y <b>' + cm(dd.dy) + '</b>, Δ X <b>' + cm(dd.dx) + '</b>'
            + '<em>' + (far ? 'Jsi ještě daleko — čísla platí, až budeš stát na bodě.'
                : (loose ? 'Poloha zatím není zprůměrovaná (nebo je přesnost slabá) — nech GPS chvíli běžet.'
                    : tx('Z průměru {n} měření, ± {s} m.', { n: me.n, s: n2(me.sterr) }))) + '</em>';
    }

    // popisek tlačítka přeložený celý („Kontrolní bod"), zlom řádku až po překladu — jinak
    // by DOM překladač viděl dvě slova zvlášť a „bod" by se nepřeložilo (v440)
    function _T(cs) { try { return window.AGJazyk ? AGJazyk.t(cs) : cs; } catch (e) { return cs; } }
    function _dva(cs) { var s = _T(cs), i = s.indexOf(' '); return i > 0 ? esc(s.slice(0, i)) + '<br>' + esc(s.slice(i + 1)) : esc(s); }
    function actsHtml(pt) {
        var nav = (g('highlightedPointId') === pt.id);
        var staked = false;
        try { if (typeof window.isStaked === 'function') staked = !!window.isStaked(pt.id); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:actsHtml'); }
        var h = '<button type="button" data-a="nav" class="' + (nav ? 'on' : '') + '">'
            + '<svg class="icon"><use href="#i-navigation"/></svg><span>' + esc(_T(nav ? 'Navádí' : 'Doveď mě')) + '</span></button>'
            // V KAPSE (v450): k bodu bez koukání na mobil — vibrace, pípání, hlas (js/navigace-kapsa.js)
            + '<button type="button" data-a="kapsa"><svg class="icon"><use href="#i-vibrate"/></svg><span>' + esc(_T('V kapse')) + '</span></button>'
            + '<button type="button" data-a="check"><svg class="icon"><use href="#i-crosshair"/></svg><span>' + _dva('Kontrolní bod') + '</span></button>';
        // OPRAVIT GPS PODLE BODU (15. 9. 2026 večer): čtvereček rovnou v kartě, ať se nástroj
        // „Posun GPS na známý bod" nemusí hledat v Nástrojích. Upozornění „musíš stát na
        // bodě" a výpočet dělá js/ref-calibration.js (agRefCalibrateFromPoint), i s výškou.
        // tíhový bod: poloha v ČÚZK jen orientačně (bod bývá v budově) → GPS podle něj neopravovat
        if (isFinite(pt.lat) && isFinite(pt.lng) && pt.cat !== 'TIHA') {
            h += '<button type="button" data-a="ref" title="' + esc(_T('Stoupni si na bod a oprav podle něj GPS (polohu i výšku)')) + '"><svg class="icon"><use href="#i-locate"/></svg><span>' + _dva('Opravit GPS') + '</span></button>';
        }
        // „Vytyčeno" dává smysl jen u VLASTNÍHO bodu (vytyčuju svoje body, ne bodové
        // pole ČÚZK) — u úředního bodu tlačítko i dlaždice „Stav" zrušeny 16. 9. 2026.
        if (typeof window.toggleStaked === 'function' && pt.type === 'custom') {
            h += '<button type="button" data-a="staked" class="' + (staked ? 'on' : '') + '">'
                + '<svg class="icon"><use href="#i-check"/></svg><span>' + esc(_T('Vytyčeno')) + (staked ? ' ✓' : '') + '</span></button>';
        }
        return h;
    }

    function onAct(e) {
        var b = e.target.closest('button[data-a]');
        if (!b || !_pt) return;
        e.preventDefault(); e.stopPropagation();
        var a = b.getAttribute('data-a');
        try {
            if (a === 'nav') {
                if (typeof window.toggleHighlight === 'function') window.toggleHighlight();   // zavře kartu (původní chování)
            } else if (a === 'kapsa') {
                var pk = _pt, jdi = function () { if (window.AGKapsa) AGKapsa.proBod(pk); };
                if (window.AGKapsa) jdi(); else if (window.AGLazy && AGLazy.need) AGLazy.need('js/navigace-kapsa.js', jdi);
            } else if (a === 'staked') {
                if (typeof window.toggleStaked === 'function') window.toggleStaked(_pt);
                render(_pt);
            } else if (a === 'check') {
                newCheckPoint(_pt);
            } else if (a === 'ref') {
                opravitGps(_pt);
            }
        } catch (err) { window.AG && AG.swallow && AG.swallow(err, 'karta-bodu:onAct'); }
    }

    // „Opravit GPS": js/ref-calibration.js je odložený modul (ag/lazy) — poprvé se dotáhne.
    function opravitGps(pt) {
        var jdi = function () {
            if (typeof window.agRefCalibrateFromPoint === 'function') window.agRefCalibrateFromPoint(pt);
            else if (typeof window.agInfo === 'function') agInfo('Nástroj „Posun GPS na známý bod" není v této sestavě appky.');
        };
        if (typeof window.agRefCalibrateFromPoint === 'function') { jdi(); return; }
        try { if (window.AGLazy && typeof AGLazy.need === 'function') { AGLazy.need('js/ref-calibration.js', jdi); return; } } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:opravitGps'); }
        jdi();
    }

    // „Kontrolní bod": ulož, kde právě stojím, pod jménem odkazujícím na kontrolovaný bod.
    // Necháváme to na standardním formuláři (validace, kód bodu, fotka, QC brána) —
    // jen ho předvyplníme, aby to v terénu bylo na dvě klepnutí.
    function newCheckPoint(pt) {
        var me = myPos();
        if (!me) { if (typeof window.agInfo === 'function') agInfo('Nemám polohu — počkej na GPS fix.'); return; }
        try { if (typeof window.closeBottomSheet === 'function') closeBottomSheet(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:newCheckPoint'); }
        try {
            if (typeof window.openNewPointModal !== 'function') return;
            openNewPointModal();
            var nm = document.getElementById('custom-name');
            if (nm && !nm.value) nm.value = 'K_' + String(pt.name || '').replace(/\s+/g, '_');
            var note = document.getElementById('custom-note');
            var dd = deltaJtsk(me, pt);
            if (note && !note.value && dd) {
                note.value = 'Kontrola bodu ' + (pt.name || '') + ': ΔY ' + Math.round(dd.dy * 100) + ' cm, ΔX ' + Math.round(dd.dx * 100)
                    + ' cm, |d| ' + Math.round(dd.d * 100) + ' cm' + (me.avg ? (' (průměr ' + me.n + ' měření, ±' + n2(me.sterr) + ' m)') : '');
            }
            if (typeof window.fillAveragedGPS === 'function') fillAveragedGPS();
        } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:newCheckPoint'); }
    }

    // pořadí v #det-body: odchylka (jen u bodu) → mozaika → náčrt → oměrné → akce → bloky grafika.js → foto
    function render(pt) {
        injectStyles();
        _pt = pt;
        var body = document.getElementById('det-body');
        if (!body) return;
        var dev = document.getElementById('ag-kb-dev');
        if (!dev) { dev = document.createElement('div'); dev.id = 'ag-kb-dev'; body.insertBefore(dev, body.firstChild); }
        var acts = document.getElementById('ag-kb-acts');
        if (!acts) { acts = document.createElement('div'); acts.id = 'ag-kb-acts'; acts.addEventListener('click', onAct); }
        acts.innerHTML = actsHtml(pt);
        // Uživatel 16. 9. 2026: „Kontrolní bod a Opravit GPS — v čem se to liší?" → říct to rovnou v kartě.
        var hint = document.getElementById('ag-kb-hint');
        if (!hint) { hint = document.createElement('div'); hint.id = 'ag-kb-hint'; }
        hint.innerHTML = '<b>Kontrolní bod</b> = uloží, kde teď stojím, s odchylkou od tohoto bodu (jen záznam, nic nemění). '
            + (pt.cat !== 'TIHA' ? '<b>Opravit GPS</b> = stoupni si na bod a další měření se o zjištěnou chybu posunou.' : '');
        if (window.AGLite && AGLite.lite) hint.style.display = 'none';
        try { hlavicka(pt); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:hlavicka'); }
        try { mozaika(pt, body, dev); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:mozaika'); }
        try { nacrt(pt, body); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:nacrt'); }
        // akce hned nahoře, nad odchylkou i mozaikou — „Doveď mě" musí být na dosah bez rolování
        body.insertBefore(acts, body.firstChild);
        acts.insertAdjacentElement('afterend', hint);
        // HLEDÁNÍ BODU (v441, js/hledani-bodu.js): průvodce od cesty po „našel" — jen když modul v sestavě je
        var hb = document.getElementById('ag-kb-hledat');
        if (typeof window.agOpenHledani === 'function' && isFinite(pt.lat) && isFinite(pt.lng)) {
            if (!hb) { hb = document.createElement('button'); hb.type = 'button'; hb.id = 'ag-kb-hledat'; hb.className = 'btn btn-primary'; hb.style.cssText = 'width:100%;margin:0 0 12px;'; }
            hb.innerHTML = '<svg class="icon"><use href="#i-route"/></svg> ' + esc(_T('Průvodce hledáním'));
            hb.onclick = function () { var p = _pt; try { if (typeof closeBottomSheet === 'function') closeBottomSheet(); } catch (e) { /* nic */ } window.agOpenHledani(p); };
            acts.insertAdjacentElement('afterend', hb);
        } else if (hb) hb.remove();
        fillDev(pt); fillDist(pt);
        start();
    }

    // ---- hlavička: číslo + štítky (druh, kód, vytyčeno) ------------------------------------
    function hlavicka(pt) {
        var sub = document.getElementById('det-subtitle');
        if (!sub || sub.getAttribute('data-kb') === String(pt.id)) return;
        var druh = (sub.textContent || '').trim();
        sub.setAttribute('data-druh', druh);
        var jm = document.getElementById('det-title'); if (jm) jm.textContent = (jm.textContent || '').replace(/^#/, '');   // křížek před jménem nic neříká
        var h = '<span class="ag-kb-chip">' + ikona(pt) + esc(druh) + '</span>';
        if (pt.kod) h += '<span class="ag-kb-chip kod">' + esc(pt.kod) + '</span>';
        if (pt.list && (pt.cat === 'TB' || pt.cat === 'ZHB')) h += '<span class="ag-kb-chip kod" title="triangulační list">TL ' + esc(pt.list) + '</span>';
        if (pt.cat === 'TIHA' && pt.nazevBodu) h += '<span class="ag-kb-chip kod">' + esc(pt.nazevBodu) + '</span>';
        try { if (typeof agZHodinek === 'function' && agZHodinek(pt)) h += '<span class="ag-kb-chip"><svg class="icon"><use href="#i-watch"/></svg> z hodinek</span>'; } catch (e) { self.AG && AG.swallow(e, 'karta-bodu-plus:329'); }
        sub.innerHTML = h;
        sub.setAttribute('data-kb', String(pt.id));
    }

    // ---- souřadnice bodu v S-JTSK (kladné Y/X jako všude v appce) ----------------------------
    function jtsk(pt) {
        try {
            if (pt.type === 'custom' || !pt.rawData) {
                if (typeof proj4 !== 'function') return null;
                var c = window.agMistniPole(pt.lat, pt.lng);
                return { y: c[0], x: c[1] };
            }
            var p = pt.rawData, sY = null, sX = null;
            for (var k in p) {
                var K = k.toUpperCase(), v = parseFloat(String(p[k]).replace(',', '.'));
                if (!isFinite(v)) continue;
                if (K === 'Y' || K === 'SOURADNICE_Y') sY = v;
                if (K === 'X' || K === 'SOURADNICE_X') sX = v;
            }
            // Úřední bod bez Y/X v datech (slovenské body z WMS GKÚ, body z cizích zdrojů,
            // starší mezipaměť): spočítat z polohy, ať v kartě nesvítí pomlčky (18. 9. 2026).
            if (sY == null || sX == null) {
                if (typeof proj4 !== 'function' || !isFinite(pt.lat) || !isFinite(pt.lng)) return null;
                var c2 = window.agMistniPole(pt.lat, pt.lng);
                return { y: c2[0], x: c2[1] };
            }
            return sY < sX ? { y: sY, x: sX } : { y: sX, x: sY };   // Y je vždy to menší
        } catch (e) { return null; }
    }
    function fmtS(v) { return v.toFixed(window.agDes ? agDes() : 2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
    var DRUH_IKONA = {
        CUSTOM: '<path d="M9 3h6l-1 8H10z"/><path d="M11 11l1 10 1-10"/><path d="M5 21h14"/>',
        TB: '<path d="M12 4l9 16H3z"/><circle cx="12" cy="14" r="2"/>',
        ZHB: '<path d="M12 4l9 16H3z"/><path d="M12 10v8M8 18h8"/>',
        PBPP: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/>',
        NIVEL: '<path d="M4 18h16M6 14h12M8 10h8M10 6h4"/>',
        TIHA: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><circle cx="12" cy="12" r="2.2"/>'
    };
    function ikona(pt) {
        var d = DRUH_IKONA[pt.cat] || DRUH_IKONA.CUSTOM;
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
    }

    // ---- mozaika dat („bento") --------------------------------------------------------------
    function mozaika(pt, body, dev) {
        var old = document.getElementById('ag-kb-bento'); if (old) old.remove();
        var oldG = document.getElementById('ag-kb-grid'); if (oldG) oldG.remove();
        var oldR = document.getElementById('ag-kb-radius'); if (oldR) oldR.remove();
        var t = [];
        // složené řádky („datum · průměr GPS") překladač DOMu celým textem nenajde → po kouscích přes T() (13. 10. 2026)
        var T = function (cs) { try { return window.AGJazyk ? AGJazyk.t(cs) : cs; } catch (e) { return cs; } };
        function tile(cls, lbl, val, extra) { t.push('<div class="ag-kb-t ' + cls + '"' + (extra || '') + '><small>' + esc(T(lbl)) + '</small>' + val + '</div>'); }
        var s = jtsk(pt);
        var sub = document.getElementById('det-subtitle');
        var druh = (sub && sub.getAttribute('data-druh')) || '';
        // Y a X — klepnutí obojí zkopíruje
        t.push('<div class="ag-kb-t yx" role="button" tabindex="0" title="' + esc(T('Zkopírovat souřadnice')) + '"><div><small>' + agSys() + ' ' + agOsy().osaA + '</small><b>' + (s ? fmtS(s.y) : '—') + '</b></div><div><small>' + agSys() + ' ' + agOsy().osaB + '</small><b>' + (s ? fmtS(s.x) : '—') + '</b></div></div>');
        var z = ptElev(pt);
        // odkud výška je (js/vyska-gps.js → prov.z, 6. 10. 2026): z terénního modelu je o řád přesnější než z GPS
        var zZdroj = (z != null && pt.prov && pt.prov.z) ? (pt.prov.z === 'dmr' ? 'z terénu' : (pt.prov.z === 'gps' ? 'z GPS' : '')) : '';
        tile('', T('Výška') + ' ' + T(agOsy().vyska || ''), '<b>' + (z != null ? nD(z) + ' m' : '—') + (zZdroj ? ' <i>' + esc(T(zZdroj)) + '</i>' : '') + '</b>');
        // přesnost: barevná tečka
        if (pt.acc != null && isFinite(pt.acc)) tile('acc ' + (pt.acc <= 0.5 ? 'ok' : (pt.acc <= 2 ? 'warn' : 'bad')), 'Přesnost', '<b>±' + n2(pt.acc) + ' m</b>');
        else if (pt.type !== 'custom') tile('acc ok', 'Přesnost', '<b class="t">' + esc(T('úřední bod')) + '</b>');
        // (neznámá přesnost řádek nemá: „neuvedena" nic neříká; „Stav: vytyčeno" zrušen 16. 9. 2026 na přání)
        var kdy = (pt.prov && pt.prov.ts) || pt.mts || null, kdyS = null;
        if (kdy) { try { kdyS = new Date(kdy).toLocaleString((window.AGJazyk && AGJazyk.locale) ? AGJazyk.locale() : 'cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { self.AG && AG.swallow(e, 'karta-bodu-plus:398'); } }
        var ZDROJ = { 'gps-avg': 'průměr GPS', gps: 'GPS', import: 'import ze souboru', firma: 'z firmy', foto: 'z fotky', map: 'z mapy', resekce: 'resekce', protinani: 'protínání', argeo: 'přenos zakázky', watch: 'hodinky', ruc: 'ručně', katastr: 'přichyceno k lomu parcely (katastr)', vykres: 'přichyceno k bodu výkresu', 'mapa-budova': 'přichyceno k rohu budovy (mapa)' };
        var o = pt.prov && pt.prov.origin;
        var odkud = o ? (ZDROJ[o] ? T(ZDROJ[o]) : o) : (pt.type !== 'custom' ? T('bodové pole ČÚZK') : null);
        var kdo = pt.prov && pt.prov.kdo;
        var puvod = [kdo, kdyS, odkud].filter(Boolean).join(' · ');
        if (puvod) tile('', kdyS ? 'Změřeno' : 'Zdroj', '<b class="t">' + esc(puvod) + '</b>');
        // KOREKCE GPS (15. 9. 2026, sekce Přesné měření): bod z GPS si nese, co se k němu
        // přičetlo — kalibrace chůzí po hraně / posun na známý bod / DGPS živě (refShift,
        // u Přesné GPS v prov.refShift) nebo zpětná oprava z QR základny (prov.dgps).
        // Bez dlaždice by karta říkala „průměr GPS ±0,4 m" a mlčela o půl metru, který
        // bod dostal kalibrací zpátky na místo.
        var rs = pt.refShift || (pt.prov && pt.prov.refShift), korTxt = null;
        if (rs && isFinite(rs.dlat) && isFinite(rs.dlng)) {
            var korM = Math.hypot(rs.dlng * 111320 * Math.cos(((isFinite(pt.lat) ? pt.lat : 49.8)) * Math.PI / 180), rs.dlat * 111320);
            var KDO = { hrana: 'chůze po hraně', ref: 'známý bod', 'dgps-live': 'DGPS živě', mapa: 'klepnutí do mapy' };
            korTxt = n2(korM) + ' m · ' + T(KDO[rs.src] || 'kalibrace GPS') + (rs.interp ? ' · ' + T('před a po') : '');
        } else if (pt.prov && pt.prov.dgps && isFinite(pt.prov.dgps.mag)) korTxt = n2(pt.prov.dgps.mag) + ' m · ' + T('DGPS z QR') + (pt.prov.dgps.base ? ' (' + pt.prov.dgps.base + ')' : '');
        if (korTxt) tile('', 'Korekce GPS', '<b class="t">' + esc(korTxt) + '</b>');
        // úřední bod: výšku už máme v mozaice, v zeleném rámečku (stabilizace…) by byla dvakrát
        if (z != null) { var dup = body.querySelectorAll('.geo-highlight .geo-data-row'); for (var d = 0; d < dup.length; d++) { var dl = dup[d].querySelector('.geo-label'); if (dl && /^Nadmořská/.test(dl.textContent || '')) dup[d].remove(); } }
        // když v rámečku (stabilizace, kód…) po tom úklidu nic nezbylo, zůstával prázdný
        // modrý proužek pod náčrtem (15. 9. 2026) → schovat
        try { var gh = body.querySelector('.geo-highlight'); if (gh && !(gh.textContent || '').trim()) gh.style.display = 'none'; } catch (e) { self.AG && AG.swallow(e, 'karta-bodu-plus:421'); }
        var box = document.createElement('div'); box.id = 'ag-kb-bento'; box.className = 'ag-kb-bento';
        box.innerHTML = t.join('');
        (dev || body.firstChild).insertAdjacentElement('afterend', box);
        var yx = box.querySelector('.yx');
        if (yx && s) yx.onclick = function () {
            var tx = fmtS(s.y).replace(/\s/g, '') + ' ' + fmtS(s.x).replace(/\s/g, '');
            try { navigator.clipboard.writeText(tx).then(function () { quickToast(T('Souřadnice zkopírované.')); }, function (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:kopie'); }); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:kopie'); }
        };
        // vzdálenost vedle jména
        var od = document.getElementById('ag-kb-od'), h2 = document.getElementById('det-title');
        if (!od) { od = document.createElement('div'); od.id = 'ag-kb-od'; }
        od.innerHTML = '<b id="ag-kb-dist">— m</b><small>' + esc(T('od tebe')) + '</small>';
        if (h2) h2.parentNode.insertBefore(od, h2);
    }
    // „Ode mě": jen vzdálenost — žádné šipky, karta nenavádí
    function fillDist(pt) {
        var d = document.getElementById('ag-kb-dist'); if (!d) return;
        var dist = distTo(pt);
        d.textContent = (dist == null) ? '— m' : (dist < 10 ? n2(dist) : (dist < 1000 ? n1(dist) + ' m' : (dist / 1000).toFixed(1).replace('.', ',') + ' km'));
        if (dist != null && dist < 10) d.textContent += ' m';
        // bez čerstvé GPS se vzdálenost počítá od posledního známého místa — říct to
        var fs = window.agFixState ? agFixState() : null, sm = d.nextElementSibling, od = _T(fs && fs.state === 'lost' && !(window.AGManualPos && AGManualPos.active) ? 'od posledního místa' : 'od tebe');
        if (sm && sm.textContent !== od) sm.textContent = od;
    }

    // sousedé: max 5 do 150 m, jinak 3 nejbližší do 500 m; parcely z klíče agCadastreParcels
    function enu(lat0, lng0, lat, lng) {
        var m = (window.GeoCore && GeoCore.metersPerDeg) ? GeoCore.metersPerDeg(lat0) : { lat: 111320, lng: 111320 * Math.cos(lat0 * Math.PI / 180) };
        return { e: (lng - lng0) * m.lng, n: (lat - lat0) * m.lat };
    }
    function sousede(pt) {
        var all = g('arPoints') || [], out = [];
        for (var i = 0; i < all.length; i++) {
            var q = all[i];
            if (!q || q === pt || q.id === pt.id || q.hidden || q.lat == null) continue;
            var o = enu(pt.lat, pt.lng, q.lat, q.lng), d = Math.sqrt(o.e * o.e + o.n * o.n);
            if (d > 500 || d < 0.01) continue;
            var dj = deltaJtsk(pt, q);
            out.push({ pt: q, e: o.e, n: o.n, d: dj ? dj.d : d });
        }
        out.sort(function (a, b) { return a.d - b.d; });
        var blizko = out.filter(function (x) { return x.d <= 150; }).slice(0, 5);
        return blizko.length >= 2 ? blizko : out.slice(0, 3);
    }
    function parcely() {
        try {
            if (typeof getStoredData !== 'function') return [];
            var s = getStoredData('agCadastreParcels');
            return s ? (JSON.parse(s) || []) : [];
        } catch (e) { return []; }
    }
    var _mapa = null;
    function polohopisUrl(pt) {
        try {
            var p = pt.rawData; if (!p) return null;
            if (p.GEODETICKE_UDAJE && /^http/.test(String(p.GEODETICKE_UDAJE))) return String(p.GEODETICKE_UDAJE);
            for (var k in p) if (typeof p[k] === 'string' && /^http/.test(p[k])) return p[k];
        } catch (e) { self.AG && AG.swallow(e, 'karta-bodu-plus:466'); }
        return null;
    }
    function omerneHtml(sb) {
        return sb.slice(0, 3).map(function (q) { return '<div><small>→ ' + esc(String(q.pt.name || '')) + '</small><b>' + (q.d < 10 ? n2(q.d) : n1(q.d)) + ' m</b></div>'; }).join('');
    }
    function nacrt(pt, body) {
        var old = document.getElementById('ag-kb-sk'); if (old) old.remove();
        var oldO = document.getElementById('ag-kb-om'); if (oldO) oldO.remove();
        var oldA = document.getElementById('ag-kb-app'); if (oldA) oldA.remove();
        if (_mapa) { try { _mapa.remove(); } catch (e) { self.AG && AG.swallow(e, 'karta-bodu-plus:476'); } _mapa = null; }
        var sb = sousede(pt);
        _nacrtSeq++;
        // ÚŘEDNÍ BOD S ODKAZEM NA GEODETICKÉ ÚDAJE → oficiální místopisný náčrt ČÚZK
        // (viz hlavička). Když ho nelze sehnat (bez sítě a bez zásoby, ČÚZK bez obrázku),
        // spadne to na náčrt z appky níž.
        var link = polohopisUrl(pt);
        if (link && !_appNacrt[link]) { nacrtCuzk(pt, body, sb, link); return; }
        // Leaflet je v index.html natvrdo (defer), takže tu vždycky je; kdyby ne, náčrt se
        // prostě nekreslí (mozaika a oměrné zůstávají). SVG záloha byla, ale stála 6 kB startu.
        if (!(window.L && typeof L.map === 'function')) return;
        nacrtMapa(pt, body, sb);
    }

    // ---- oficiální náčrt ČÚZK ----------------------------------------------------------
    var _nacrtSeq = 0;             // překreslení karty jiným bodem zahodí odpověď, která ještě letí
    var _appNacrt = {};            // odkaz → 1: uživatel si u tohoto bodu přepnul na náčrt z appky
    var NACRT_LS = 'agNacrtCuzk_v1';   // { odkaz: { img:[{url,role}], page, ts } } — bez sítě se bere odsud
    var NACRT_TTL = 90 * 864e5;
    function nacrtCacheGet(link) {
        try {
            var all = JSON.parse(localStorage.getItem(NACRT_LS) || '{}'), r = all[link];
            if (r && r.ts && Date.now() - r.ts < NACRT_TTL && Array.isArray(r.img)) return r;
        } catch (e) { self.AG && AG.swallow(e, 'karta-bodu-plus:499'); }
        return null;
    }
    function nacrtCachePut(link, r) {
        try {
            var all = JSON.parse(localStorage.getItem(NACRT_LS) || '{}');
            all[link] = { img: r.img, page: r.page || '', ts: Date.now() };
            var keys = Object.keys(all);
            if (keys.length > 400) { keys.sort(function (a, b) { return (all[a].ts || 0) - (all[b].ts || 0); }); keys.slice(0, keys.length - 300).forEach(function (k) { delete all[k]; }); }
            localStorage.setItem(NACRT_LS, JSON.stringify(all));
        } catch (e) { self.AG && AG.swallow(e, 'karta-bodu-plus:509'); }
    }
    function apiBase() {
        var b = '';
        try { if (window.AGUcty) b = (typeof AGUcty.apiUrl === 'function' ? AGUcty.apiUrl() : '') || AGUcty.DEFAULT_API || ''; } catch (e) { b = ''; }
        return b || 'https://ar-geodet-api.ar-geodet.workers.dev';
    }
    // adresy obrázků: zásoba v telefonu, jinak worker (ČÚZK stránku prohlížeč sám číst nesmí — CORS)
    function nacrtZdroj(link) {
        var c = nacrtCacheGet(link);
        if (c) return Promise.resolve(c);
        if (navigator.onLine === false) return Promise.reject(new Error('offline'));
        var u = apiBase() + '/cuzk/nacrt?u=' + encodeURIComponent(link);
        var f = (typeof fetchWithTimeout === 'function') ? fetchWithTimeout(u, 15000) : fetch(u);
        return f.then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
            .then(function (j) {
                if (!j || !j.ok || !Array.isArray(j.img) || !j.img.length) throw new Error('bez obrázku');
                nacrtCachePut(link, j);
                return j;
            });
    }
    function nacrtCuzk(pt, body, sb, link) {
        var seq = _nacrtSeq;
        var sk = document.createElement('div'); sk.id = 'ag-kb-sk'; sk.className = 'ag-kb-sk';
        sk.innerHTML = '<div class="ag-kb-of" id="ag-kb-of"><div class="wait">Načítám oficiální náčrt ČÚZK…</div></div>'
            + '<div class="ag-kb-of-foot"><span>Místopisný náčrt © ČÚZK · klepnutím zvětšíš</span>'
            + '<a href="' + esc(link) + '" target="_blank" rel="noopener"><svg class="icon"><use href="#i-file-text"/></svg> Celé geodetické údaje</a></div>';
        var bento = document.getElementById('ag-kb-bento');
        (bento || body.firstChild).insertAdjacentElement('afterend', sk);
        if (sb.length) {
            var om = document.createElement('div'); om.id = 'ag-kb-om'; om.className = 'ag-kb-om';
            om.innerHTML = omerneHtml(sb);
            sk.insertAdjacentElement('afterend', om);
        }
        var stary = body.querySelector(':scope > a.btn-link'); if (stary) stary.style.display = 'none';
        nacrtZdroj(link).then(function (j) {
            if (seq !== _nacrtSeq || !document.body.contains(sk)) return;
            var of = sk.querySelector('#ag-kb-of'); if (!of) return;
            var imgs = j.img, hl = null, det = null, list = null;
            for (var i = 0; i < imgs.length; i++) {
                if (!hl && imgs[i].role === 'nacrt') hl = imgs[i];
                else if (!det && imgs[i].role === 'detail') det = imgs[i];
                else if (!list && imgs[i].role === 'list') list = imgs[i];
            }
            if (!hl && !list) { hl = imgs[0]; }
            var h = '';
            if (hl) {
                h += '<img src="' + esc(hl.url) + '" alt="Místopisný náčrt ČÚZK" referrerpolicy="no-referrer" loading="lazy">';
                if (det) { h += '<img src="' + esc(det.url) + '" alt="Detail stabilizace" referrerpolicy="no-referrer" loading="lazy">'; of.classList.add('dva'); }
            } else {
                h += '<img src="' + esc(list.url) + '" alt="Geodetické údaje ČÚZK" referrerpolicy="no-referrer" loading="lazy">'
                    + '<button type="button" class="rozbal" data-act="list">Celý list</button>';
                of.classList.add('list');
            }
            of.innerHTML = h;
            // NÁČRT NA MAPĚ (17. 9. 2026, výběr N2): tlačítko pod náčrtem — modul je odložený (ag/lazy),
            // poprvé se dotáhne; bez něj (odstraněn) tlačítko není.
            try {
                var nmUrl = hl ? hl.url : (list ? list.url : ''), nmRole = hl ? 'nacrt' : 'list';
                var nmMount = function () { if (!window.AGNacrtMapa || seq !== _nacrtSeq || !document.body.contains(sk) || document.getElementById('ag-kb-nm')) return; sk.insertAdjacentElement('afterend', AGNacrtMapa.cardButton(pt, nmUrl, nmRole)); };
                if (window.AGNacrtMapa) nmMount();
                else if (window.AGLazy && typeof AGLazy.need === 'function') AGLazy.need('js/nacrt-na-mapu.js', nmMount);
            } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:nacrtMapa'); }
            // obrázek nedorazil (ČÚZK bez signálu a nic v zásobě) → náčrt z appky
            var im = of.querySelector('img');
            im.addEventListener('error', function () { if (seq === _nacrtSeq && document.body.contains(sk)) { nacrtSpadni(pt, body, sb, 'Náčrt ČÚZK se nenačetl (bez signálu?)'); } });
            of.addEventListener('click', function (e) {
                var b = e.target.closest ? e.target.closest('button[data-act]') : null;
                if (of.classList.contains('list')) {
                    var cely = !of.classList.contains('cely');
                    of.classList.toggle('cely', cely);
                    var bt = of.querySelector('.rozbal'); if (bt) bt.textContent = cely ? 'Jen náčrt' : 'Celý list';
                    return;
                }
                if (b) return;
                of.classList.toggle('cely');    // obyčejný náčrt: klepnutí zvětší (bez stropu výšky)
                var im2 = of.querySelector('img'); if (im2) im2.style.maxHeight = of.classList.contains('cely') ? 'none' : '';
            });
            // přepínač na náčrt z appky (sousední body a oměrné) — na přání zůstává oficiální jako výchozí
            if (window.L && typeof L.map === 'function') {
                var app = document.createElement('button'); app.type = 'button'; app.id = 'ag-kb-app'; app.className = 'ag-kb-app';
                app.textContent = _T('Ukázat náčrt z appky (sousední body a oměrné)');
                app.addEventListener('click', function () { _appNacrt[link] = 1; nacrt(pt, body); });
                (document.getElementById('ag-kb-om') || sk).insertAdjacentElement('afterend', app);
            }
        }).catch(function (e) {
            if (seq !== _nacrtSeq || !document.body.contains(sk)) return;
            window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:nacrtCuzk');
            nacrtSpadni(pt, body, sb, (e && e.message === 'offline') ? 'Náčrt ČÚZK až se signálem' : 'ČÚZK teď náčrt nedal');
        });
    }
    function nacrtSpadni(pt, body, sb, proc) {
        var sk = document.getElementById('ag-kb-sk'); if (sk) sk.remove();
        var om = document.getElementById('ag-kb-om'); if (om) om.remove();
        if (!(window.L && typeof L.map === 'function')) return;
        nacrtMapa(pt, body, sb);
        var lg = document.querySelector('#ag-kb-sk .lg');
        if (lg && proc) lg.insertAdjacentHTML('beforeend', ' &nbsp;· ' + esc(tx(proc)));
    }
    // náčrt nad ortofotem ČÚZK + KN; statická mapa (karta se posouvá), sever nahoře; offline = TILE_CACHE
    function nacrtMapa(pt, body, sb) {
        var sk = document.createElement('div'); sk.id = 'ag-kb-sk'; sk.className = 'ag-kb-sk';
        var link = polohopisUrl(pt);
        sk.innerHTML = '<div id="ag-kb-mapa" style="height:220px;"></div>'
            + '<div class="lg"><i style="background:#3fbc8c"></i>tento bod' + (sb.length ? ' &nbsp;<i style="background:#e6e8eb"></i>sousední body &nbsp;<i style="background:#fbbf24;border-radius:0;height:2px"></i>oměrné' : '') + '</div>'
            + (link ? '<a class="ag-kb-polo" href="' + esc(link) + '" target="_blank" rel="noopener"><svg class="icon"><use href="#i-file-text"/></svg> Celé geodetické údaje ČÚZK</a>' : '')
            + ((!sb.length) ? '<div class="pz">Zatím jen tenhle bod. Přidej další body zakázky a náčrt se doplní sám.</div>' : '');
        var bento = document.getElementById('ag-kb-bento');
        (bento || body.firstChild).insertAdjacentElement('afterend', sk);
        if (sb.length) {
            var om = document.createElement('div'); om.id = 'ag-kb-om'; om.className = 'ag-kb-om';
            om.innerHTML = omerneHtml(sb);
            sk.insertAdjacentElement('afterend', om);
        }
        if (link && _appNacrt[link]) {
            var zpet = document.createElement('button'); zpet.type = 'button'; zpet.id = 'ag-kb-app'; zpet.className = 'ag-kb-app';
            zpet.textContent = 'Zpět na oficiální náčrt ČÚZK';
            zpet.addEventListener('click', function () { delete _appNacrt[link]; nacrt(pt, body); });
            (document.getElementById('ag-kb-om') || sk).insertAdjacentElement('afterend', zpet);
        }
        if (link) { var stary = body.querySelector(':scope > a.btn-link'); if (stary) stary.style.display = 'none'; }
        var el = sk.querySelector('#ag-kb-mapa');
        var m = L.map(el, { zoomControl: false, attributionControl: false, dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, tap: false, zoomSnap: 0, maxZoom: 22, minZoom: 10 });
        _mapa = m;
        try {
            L.tileLayer.wms('https://ags.cuzk.gov.cz/arcgis1/services/ORTOFOTO/MapServer/WMSServer', { layers: '0', format: 'image/jpeg', version: '1.3.0', maxZoom: 22, opacity: .85 }).addTo(m);
            L.tileLayer.wms('https://services.cuzk.cz/wms/wms.asp', { layers: 'KN', format: 'image/png', transparent: true, version: '1.3.0', maxZoom: 22, opacity: .9 }).addTo(m);
        } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:podklad'); }
        var lab = function (ll, txt, cls, dx, dy) {
            L.marker(ll, { icon: L.divIcon({ className: 'ag-kb-ml ' + (cls || ''), html: esc(txt), iconSize: null, iconAnchor: [-(dx || 8), (dy == null ? 8 : dy)] }), interactive: false }).addTo(m);
        };
        var pts = [[pt.lat, pt.lng]];
        // parcely ze staženého katastru (offline) — slabé bílé linky
        try {
            var pc = parcely(), nP = 0;
            for (var p = 0; p < pc.length && nP < 300; p++) {
                var rings = pc[p].rings || [];
                for (var r = 0; r < rings.length; r++) {
                    var blizko = false;
                    for (var k = 0; k < rings[r].length; k += 3) { var o = enu(pt.lat, pt.lng, rings[r][k].lat, rings[r][k].lng); if (Math.abs(o.e) < 200 && Math.abs(o.n) < 200) { blizko = true; break; } }
                    if (!blizko) continue;
                    L.polyline(rings[r].map(function (c) { return [c.lat, c.lng]; }), { color: '#ffffff', opacity: .55, weight: 1, interactive: false }).addTo(m); nP++;
                }
            }
        } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:parcely'); }
        for (var i = 0; i < sb.length; i++) {
            var q = sb[i], ll = [q.pt.lat, q.pt.lng];
            pts.push(ll);
            L.polyline([[pt.lat, pt.lng], ll], { color: '#fbbf24', weight: 2, dashArray: '5 4', opacity: .9, interactive: false }).addTo(m);
            if (i < 3) lab([(pt.lat + q.pt.lat) / 2, (pt.lng + q.pt.lng) / 2], (q.d < 10 ? n2(q.d) : n1(q.d)) + ' m', 'om', -18, 8);
            L.circleMarker(ll, { radius: 5, color: '#0b0f15', weight: 1.5, fillColor: '#e6e8eb', fillOpacity: 1, interactive: false }).addTo(m);
            lab(ll, String(q.pt.name || ''), '', 7, 14);
        }
        var la = g('userLat'), ln = g('userLng');
        if (la != null && ln != null) {
            var me = enu(pt.lat, pt.lng, la, ln), R = 15;
            for (i = 0; i < sb.length; i++) R = Math.max(R, Math.sqrt(sb[i].e * sb[i].e + sb[i].n * sb[i].n));
            if (Math.abs(me.e) < R * 1.2 && Math.abs(me.n) < R * 1.2) {
                L.circleMarker([la, ln], { radius: 5, color: '#0b0f15', weight: 1.5, fillColor: '#ffffff', fillOpacity: 1, interactive: false }).addTo(m);
                lab([la, ln], 'ty', 'ty', 8, 6);
            }
        }
        L.circleMarker([pt.lat, pt.lng], { radius: 12, color: '#3fbc8c', weight: 1, opacity: .5, fill: false, interactive: false }).addTo(m);
        L.circleMarker([pt.lat, pt.lng], { radius: 6.5, color: '#0b0f15', weight: 1.5, fillColor: '#3fbc8c', fillOpacity: 1, interactive: false }).addTo(m);
        lab([pt.lat, pt.lng], String(pt.name || ''), 'ja', 9, 22);
        try { L.control.scale({ imperial: false, position: 'bottomleft', maxWidth: 90 }).addTo(m); } catch (e) { self.AG && AG.swallow(e, 'karta-bodu-plus:674'); }
        function usad() {
            try {
                // karta zavřená dřív, než doběhla animace → mapka už v DOM není (jinak
                // Leaflet hodí „Cannot set properties of undefined" a appka ukáže chybu)
                if (!m || !m._container || !document.body.contains(m._container)) return;
                m.invalidateSize();
                if (pts.length > 1) m.fitBounds(pts, { padding: [28, 28], maxZoom: 21 });
                else m.setView([pt.lat, pt.lng], 19.5);
            } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:usad'); }
        }
        usad(); setTimeout(usad, 60); setTimeout(usad, 450);   // karta se ještě vysouvá (animace 0,45 s)
    }
    // karta za proužek/nadpis: tah nahoru zvětší (≤ 92 %), tah dolů zmenší, delší tah/švih zavře
    var _dragOn = false;
    function sheetDrag() {
        var sheet = document.getElementById('bottom-sheet');
        if (!sheet || _dragOn) return;
        _dragOn = true;
        var cont = sheet.querySelector('.sheet-content');
        var y0 = 0, x0 = 0, t0 = 0, h0 = 0, active = false, smer = 0, zHandle = false, custom = false;
        var VH = function () { return window.innerHeight || 800; };
        function start(e) {
            if (!sheet.classList.contains('open')) return;
            var t = e.touches ? e.touches[0] : e;
            var cil = e.target;
            zHandle = !(cont && cont.contains(cil)) || !!(cil.closest && cil.closest('#det-title,#det-subtitle'));
            if (!zHandle && cont && cont.scrollTop > 0) return;
            y0 = t.clientY; x0 = t.clientX; t0 = Date.now(); h0 = sheet.getBoundingClientRect().height; active = true; smer = 0;
            custom = !!sheet.style.height;
        }
        function move(e) {
            if (!active) return;
            var t = e.touches ? e.touches[0] : e;
            var dy = t.clientY - y0, dx = t.clientX - x0;
            if (!smer) { if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return; if (Math.abs(dx) > Math.abs(dy)) { active = false; return; } smer = dy > 0 ? 1 : -1; if (smer < 0 && !zHandle) { active = false; return; } sheet.style.transition = 'none'; sheet.style.animation = 'none'; }
            if (e.cancelable) e.preventDefault();
            if (dy < 0) {   // nahoru = zvětšit
                var h = Math.min(VH() * 0.92, h0 - dy);
                sheet.style.height = h + 'px'; sheet.style.maxHeight = '92%'; sheet.style.transform = 'translateY(0)';
            } else {        // dolů = zmenšit až po minimum, pak odsouvat
                var minH = Math.min(h0, VH() * 0.32);
                var h2 = h0 - dy;
                if (custom && h2 > minH) { sheet.style.height = h2 + 'px'; sheet.style.transform = 'translateY(0)'; }
                else { if (custom) sheet.style.height = minH + 'px'; sheet.style.transform = 'translateY(' + (custom ? dy - (h0 - minH) : dy) + 'px)'; }
            }
        }
        function end(e) {
            if (!active) return;
            active = false;
            var t = (e.changedTouches && e.changedTouches[0]) || e;
            var dy = t.clientY - y0, dt = Math.max(1, Date.now() - t0);
            sheet.style.transition = ''; sheet.style.animation = 'none';
            if (!smer) return;
            var posun = 0; try { posun = parseFloat((/translateY\(([-\d.]+)px\)/.exec(sheet.style.transform) || [])[1]) || 0; } catch (x) { posun = 0; }
            // zavřít: odsunuto o > 90 px, nebo švih, nebo tah přes půlku původní výšky karty
            if (posun > 90 || (dy > 40 && dy / dt > 0.6) || dy > h0 * 0.5) {
                sheet.style.transform = ''; sheet.style.height = ''; sheet.style.maxHeight = '';
                try { if (typeof window.closeBottomSheet === 'function') closeBottomSheet(); else sheet.classList.remove('open'); } catch (x) { sheet.classList.remove('open'); }
                return;
            }
            sheet.style.transform = 'translateY(0)';
        }
        sheet.addEventListener('touchstart', start, { passive: true });
        sheet.addEventListener('touchmove', move, { passive: false });
        sheet.addEventListener('touchend', end, { passive: true });
        sheet.addEventListener('touchcancel', end, { passive: true });
        // po zavření vrátit výchozí výšku i animaci otevření
        var mo = new MutationObserver(function () { if (!sheet.classList.contains('open')) { sheet.style.transform = ''; sheet.style.animation = ''; } });
        mo.observe(sheet, { attributes: true, attributeFilter: ['class'] });
    }

    // živé hodnoty, dokud je karta otevřená (2×/s stačí — čísla se čtou očima)
    function start() {
        stop();
        TIMER = (window.AG && AG.uiInterval ? AG.uiInterval : setInterval)(function () {
            var sheet = document.getElementById('bottom-sheet');
            if (!sheet || !sheet.classList.contains('open') || !_pt) { stop(); return; }
            try { fillDev(_pt); fillDist(_pt); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:start'); }
        }, 500);
    }
    function stop() { if (TIMER) { (window.AG && AG.clearUiInterval ? AG.clearUiInterval : clearInterval)(TIMER); TIMER = null; } }

    // ---- napojení na appku ---------------------------------------------------------------
    // „Zvýraznit" v původní liště karty přejmenujeme — dělá navigaci, ne zvýraznění
    function relabel() {
        var b = document.getElementById('highlight-btn');
        if (!b || b._agKb) return;
        var s = b.querySelector('span');
        if (s && /Zvýraznit/i.test(s.textContent)) { b.style.display = 'none'; b._agKb = true; }   // nahradila ho dlaždice „Doveď mě"
    }

    function init() {
        injectStyles();
        relabel();
        try { sheetDrag(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'karta-bodu:sheetDrag'); }
        if (!window.__agKbWatch) {
            window.__agKbWatch = setInterval(relabel, 1500);
            setTimeout(function () { clearInterval(window.__agKbWatch); window.__agKbWatch = 0; }, 15000);
        }
    }
    init();
    window.AGKartaBoduPlus = { render: render, refresh: function () { if (_pt) render(_pt); } };
    // karta uz muze byt otevrena (shim ji otevrel driv, nez tenhle modul dojel)
    try { var bs = document.getElementById('bottom-sheet'); if (bs && bs.classList.contains('open') && window.__agKbCekaBod) render(window.__agKbCekaBod); } catch (e) { self.AG && AG.swallow(e, 'karta-bodu-plus:778'); }
})();
