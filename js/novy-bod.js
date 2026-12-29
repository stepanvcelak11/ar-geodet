// ===== QTRIG — NOVÝ BOD NA JEDNO KLEPNUTÍ (ODPOJITELNÁ vrstva, v448) ============
// Okno „Vložit bod" mělo devět polí a statistiku průměrování, i když 9 z 10 bodů je „tady, kde
// stojím". Tenhle modul nad něj dá kartu: jak přesná je poloha (lidsky), název, Uložit tady,
// Změřit přesněji. Celý formulář (souřadnice, kód, výška, popis, fotka) je o klepnutí dál.
// Formulář sám se nemění — karta jen volá saveCustomPoint() a skrývá zbytek třídou .nb-mini.
//
// Dává i window.agSlovyPresnost(m) a window.agPresnostTed() — lidské hodnocení přesnosti místo
// kódů kvality z vyhlášky (ty mobil nikdy nesplní, do v447 tu svítilo „horší než kód 5").
// Odstranění: smaž js/novy-bod.js + řádek v index.html, položku v js/zaklad.js a přegeneruj sw.js.
// ==================================================================================
(function () {
    'use strict';
    if (window.AGNovyBod) return;
    function g(n) { try { return (0, eval)('typeof ' + n + ' !== "undefined" ? ' + n + ' : undefined'); } catch (e) { return undefined; } }
    function swallow(e, k) { try { window.AG && AG.swallow && AG.swallow(e, 'novy-bod:' + k); } catch (x) { /* nic */ } }
    function T(s, o) { var v = s; try { v = window.AGJazyk ? AGJazyk.t(s) : s; } catch (e) { v = s; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function cz(v) { return (+v).toFixed(v < 10 ? 1 : 0).replace('.', ','); }

    window.agSlovyPresnost = function (m) {
        if (m == null || !isFinite(m)) return '';
        if (m <= 1.6) return T('Na plot nebo strom to stačí, na hranici pozemku ne.');
        if (m <= 4) return T('Stačí na orientaci, místo pak hledej kolem sebe.');
        return T('Zatím jen přibližně. Počkej chvíli nebo popojdi dál od domu.');
    };
    // Přesnost TEĎ: průměrování srazí šum, ale ne pomalé chyby (atmosféra, odrazy) — proto se z přesnosti,
    // kterou hlásí čip, nechává třetina a pod 1 m appka nejde.
    window.agPresnostTed = function () {
        var r = g('gpsAvgResult'); if (!r || r.coarse || !(r.sterr >= 0)) return null;
        if (window.agFixState && agFixState().state === 'lost' && !(window.AGManualPos && AGManualPos.active)) return null;   // stará poloha není přesnost TEĎ
        return Math.max(1, Math.hypot(r.sterr, 0.35 * (g('currentGpsAccuracy') || 5)));
    };

    var ov = null, k = null, iv = null, od = Date.now();
    function el(id) { return document.getElementById(id); }
    function styl() {
        var s = document.createElement('style'); s.id = 'ag-nb-css';
        s.textContent = '#nb-karta{display:none;}#custom-modal-overlay.nb-mini #nb-karta{display:block;}'
            + '#custom-modal-overlay.nb-mini .modal-body>*:not(#nb-karta){display:none!important;}#custom-modal-overlay.nb-mini .row-buttons{display:none!important;}'
            + '#nb-karta{font:400 calc(16px * var(--ag-font-scale,1))/1.45 var(--font-ui,system-ui);}#nb-stav{padding:14px 16px;border-radius:14px;background:var(--surface-2,rgba(127,127,127,.12));margin:0 0 14px;}'
            + '#nb-stav b{display:block;font-size:calc(19px * var(--ag-font-scale,1));line-height:1.3;}#nb-karta label{display:block;margin:0 0 4px;font-size:calc(15px * var(--ag-font-scale,1));}'
            + '#nb-karta .btn{width:100%;min-height:54px;margin-top:12px;font-size:calc(17px * var(--ag-font-scale,1));}#nb-karta .btn small{display:block;font-weight:400;font-size:calc(14px * var(--ag-font-scale,1));}'
            + '#nb-dalsi{display:flex;gap:10px;margin-top:4px;}#nb-dalsi .btn{flex:1;min-height:48px;font-size:calc(15px * var(--ag-font-scale,1));}#nb-ulozit:disabled{opacity:.55;}';
        document.head.appendChild(s);
    }
    function postav() {
        ov = el('custom-modal-overlay'); var body = ov && ov.querySelector('.modal-body'); if (!body) return false;
        styl();
        k = document.createElement('div'); k.id = 'nb-karta';
        k.innerHTML = '<div id="nb-stav" role="status"><b></b><span></span></div><label for="nb-nazev">' + T('Název') + '</label><input type="text" id="nb-nazev" autocomplete="off">'
            + '<button type="button" class="btn btn-primary" id="nb-ulozit">' + T('Uložit tady') + '</button>'
            + '<button type="button" class="btn btn-secondary" id="nb-presneji">' + T('Změřit přesněji') + '<small>' + T('3× minutu, s odstupem') + '</small></button>'
            + '<div id="nb-dalsi"><button type="button" class="btn btn-secondary" id="nb-mapa">' + T('Z mapy') + '</button><button type="button" class="btn btn-secondary" id="nb-vic">' + T('Podrobnosti') + '</button></div>';
        body.insertBefore(k, body.firstChild);
        el('nb-nazev').addEventListener('input', function () { el('custom-name').value = this.value; delete el('custom-name').dataset.agAutofill; });
        el('nb-ulozit').addEventListener('click', function () { try { window.saveCustomPoint(); } catch (e) { swallow(e, 'uloz'); } });
        el('nb-presneji').addEventListener('click', function () { var n = el('nb-nazev').value.trim() || nazev(); try { closeCustomModal(); } catch (e) { swallow(e, 'zavri'); } if (window.AGZmer) AGZmer.start(n); });
        el('nb-mapa').addEventListener('click', function () { try { agAutoGpsStop(); startMapPick(); } catch (e) { swallow(e, 'mapa'); } });
        el('nb-vic').addEventListener('click', function () { ov.classList.remove('nb-mini'); });
        return true;
    }
    // „Bod N" = první volné číslo; rozdělaná řada z formuláře má přednost
    function nazev() {
        var a = {}, i = 1; (g('persistentCustomPoints') || []).forEach(function (p) { a[String(p.name).trim().toLowerCase()] = 1; });
        var zaklad = T('Bod'); while (a[(zaklad + ' ' + i).toLowerCase()]) i++; return zaklad + ' ' + i;
    }
    function tik() {
        if (!ov || ov.style.display === 'none' || !ov.classList.contains('nb-mini')) { clearInterval(iv); iv = null; return; }
        var b = el('nb-stav').firstChild, s = el('nb-stav').lastChild, je = !!el('custom-y').value, m = window.agPresnostTed(), r = g('gpsAvgResult'), h, d;
        var mp = window.AGManualPos;
        if (mp && mp.active) { h = T('Poloha odečtená z mapy'); d = T('±{m} m podle měřítka mapy.', { m: cz(mp.acc) }); }
        else if (je && m != null) { h = T('Poloha na ±{m} m', { m: cz(m) }); d = window.agSlovyPresnost(m); }
        else if (r && r.coarse) { h = T('Poloha zatím jen na ±{m} m', { m: Math.round(r.acc) }); d = T('Vyjdi pod otevřené nebe a chvíli počkej.'); }
        // „Hledám…" jen dokud je co hledat: zakázaná poloha a dlouhé ticho mají vlastní radu
        else if (window.AGFix && AGFix.err === 1) { h = T('Poloha je zakázaná'); d = T('Povol ji v nastavení telefonu, nebo vyber místo v mapě.'); }
        else if (Date.now() - (window.AGFix && AGFix.ts || od) > 30000) { h = T('GPS se nechytá'); d = T('Vyjdi pod otevřené nebe, nebo vyber místo v mapě.'); }
        else { h = T('Hledám polohu…'); d = T('Stůj chvíli na místě.'); }
        if (b.textContent !== h) b.textContent = h; if (s.textContent !== d) s.textContent = d;
        el('nb-ulozit').disabled = !je; el('nb-presneji').style.display = (mp && mp.active) || !window.AGZmer ? 'none' : '';
    }
    function otevri() {
        if (!k && !postav()) return;
        od = Date.now(); el('custom-modal-title').textContent = T('Nový bod');
        var n = el('custom-name'); if (!n.value) { n.value = nazev(); n.dataset.agAutofill = '1'; }
        el('nb-nazev').value = n.value; ov.classList.add('nb-mini'); tik(); if (!iv) iv = setInterval(tik, 500);
    }
    // ostatní cesty do okna (úprava bodu, z mapy, z fotky) chtějí celý formulář
    function obal(jm, po, pred) {
        var o = window[jm]; if (typeof o !== 'function' || o.__nb) return;
        var w = function () { if (pred) pred(); var r = o.apply(this, arguments); try { if (po) po(); } catch (e) { swallow(e, jm); } return r; };
        w.__nb = true; window[jm] = w;
    }
    function cely() { var o = el('custom-modal-overlay'); if (o) o.classList.remove('nb-mini'); }
    function start() { obal('openNewPointModal', otevri); obal('closeCustomModal', null, cely); obal('editCustomPoint', null, cely); obal('openNewPointFromMap', null, cely); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    window.AGNovyBod = { otevri: otevri, cely: cely, nazev: nazev };
})();
