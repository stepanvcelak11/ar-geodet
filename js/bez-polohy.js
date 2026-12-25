// ===== QTRIG — ZAKÁZANÁ POLOHA (ODPOJITELNÁ vrstva, v448) ======================
// Když člověk polohu nepovolí, zbyla do v447 tmavá obrazovka s červenou tečkou a radou „jdi pod
// otevřené nebe", která mu nepomůže. Tahle vrstva řekne, co se stalo a kudy ven: povolit polohu
// (postup podle telefonu), zkusit znovu, nebo pokračovat jen s mapou.
//
// Spouští ji window.AGFix.err === 1 (kód „PERMISSION_DENIED" z watchPosition v js/logika.js).
// Odstranění: smaž js/bez-polohy.js + řádek v index.html a přegeneruj sw.js.
// ================================================================================
(function () {
    'use strict';
    if (window.AGBezPolohy) return;
    var _el = null, _odlozeno = false;
    function T(s) { try { return window.AGJazyk ? AGJazyk.t(s) : s; } catch (e) { return s; } }
    function swallow(e, k) { try { window.AG && AG.swallow && AG.swallow(e, 'bez-polohy:' + k); } catch (x) { /* nic */ } }
    function maPolohu() { try { return typeof userLat !== 'undefined' && userLat != null; } catch (e) { return false; } }
    function zakazana() { return !!(window.AGFix && window.AGFix.err === 1) && !maPolohu(); }
    function postup() {
        var ua = navigator.userAgent, plocha = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
        if (/iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1))
            return T('Nastavení telefonu → Soukromí a zabezpečení → Polohové služby → zapnout, a u Safari zvolit „Při používání aplikace". Zapni i „Přesná poloha".');
        if (plocha) return T('Podrž ikonu appky → Informace o aplikaci → Oprávnění → Poloha → Povolit při používání. Zapni i přesnou polohu.');
        return T('Klepni na ikonu vlevo od adresy webu → Oprávnění → Poloha → Povolit. Poloha musí být zapnutá i v telefonu.');
    }
    function ukaz() {
        if (_el) return;
        _el = document.createElement('div'); _el.id = 'ag-bez-polohy'; _el.setAttribute('role', 'dialog'); _el.setAttribute('aria-labelledby', 'ag-bp-h');
        _el.style.cssText = 'position:fixed;inset:0;z-index:19000;display:flex;align-items:center;justify-content:center;padding:24px 20px;background:var(--bg-color,#0e1216);overflow:auto;';
        _el.innerHTML = '<div style="max-width:420px;width:100%;color:var(--text-color,#eceef2);font:400 calc(16px * var(--ag-font-scale,1))/1.5 var(--font-ui,system-ui);">'
            + '<h2 id="ag-bp-h" style="margin:0 0 10px;font-size:calc(24px * var(--ag-font-scale,1));line-height:1.2;">' + T('Appka nevidí, kde jsi') + '</h2>'
            + '<p style="margin:0 0 14px;">' + T('Poloha je pro ni zakázaná. Bez ní neumí ukázat body kolem tebe ani navést v kameře.') + '</p>'
            + '<p style="margin:0 0 20px;padding:12px 14px;border-radius:12px;background:var(--surface-2,rgba(255,255,255,.07));">' + postup() + '</p>'
            + '<button type="button" class="btn btn-primary" id="ag-bp-znovu" style="min-height:52px;width:100%;">' + T('Zkusit znovu') + '</button>'
            + '<button type="button" class="btn btn-secondary" id="ag-bp-mapa" style="min-height:48px;width:100%;margin-top:10px;">' + T('Pokračovat jen s mapou') + '</button></div>';
        document.body.appendChild(_el);
        document.getElementById('ag-bp-znovu').addEventListener('click', function () {
            if (window.AGFix) window.AGFix.err = null;
            skryj();
            try { window.agRetryGps(); } catch (e) { swallow(e, 'znovu'); }
        });
        document.getElementById('ag-bp-mapa').addEventListener('click', function () {
            _odlozeno = true; skryj();
            try { if (typeof viewMode !== 'undefined' && viewMode !== 'map') { viewMode = 'map'; applyViewMode(); } } catch (e) { swallow(e, 'mapa'); }
        });
    }
    function skryj() { if (_el) { _el.remove(); _el = null; } }
    function tik() {
        if (maPolohu()) { skryj(); _odlozeno = false; return; }
        if (!_odlozeno && zakazana() && document.body.classList.contains('app-started')) ukaz();
    }
    setInterval(tik, 1000);
    // povolení změněné v nastavení se projeví samo, bez klepnutí
    try {
        if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'geolocation' }).then(function (p) {
            p.onchange = function () { if (p.state === 'granted' && !maPolohu()) { if (window.AGFix) window.AGFix.err = null; _odlozeno = false; skryj(); try { window.agRetryGps(); } catch (e) { swallow(e, 'povoleno'); } } };
        }).catch(function () { /* prohlížeč neumí */ });
    } catch (e) { swallow(e, 'permissions'); }
    window.AGBezPolohy = { ukaz: ukaz, skryj: skryj };
})();
