// ===== QTRIG — BEZ ÚČTU: připomenout zálohu, až je co zálohovat (ODPOJITELNÁ, v448) ====
// Kdo začal „bez účtu" (js/ucty.js → lokalniNahled), má body jen v telefonu. Dokud jich pár nemá,
// nic se neptá. Od pěti bodů dostane jednou nabídku účtu, po dalších dvaceti znovu; v Mých bodech
// stojí stálý řádek. Založením účtu se s body nic nestane, zůstanou v telefonu a začnou se zálohovat
// (js/zaloha-ucet.js).
// Odstranění: smaž js/host-zaloha.js + řádek v index.html, položku v js/zaklad.js a přegeneruj sw.js.
// ==========================================================================================
(function () {
    'use strict';
    if (window.AGHostZaloha) return;
    var LS = 'agHostZaloha_v1', PRVNI = 5, DALSI = 20;
    function swallow(e, k) { try { window.AG && AG.swallow && AG.swallow(e, 'host-zaloha:' + k); } catch (x) { /* nic */ } }
    function T(s, o) { var v = s; try { v = window.AGJazyk ? AGJazyk.t(s) : s; } catch (e) { v = s; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function host() { try { var f = window.AGUcty && AGUcty.getFirm(); return !!(f && f.lokalniNahled); } catch (e) { return false; } }
    function pocet() { try { return persistentCustomPoints.length; } catch (e) { return 0; } }   // eslint-disable-line no-undef
    function zalozit() { try { document.getElementById('manage-modal').style.display = 'none'; AGUcty.showRegister(); } catch (e) { swallow(e, 'zalozit'); } }
    function volno() { return !document.querySelector('.ag-dlg-overlay.open, .modal-overlay.ag-open, #ag-reg, #ag-gate, #ag-login, #ag-zm, #ag-bez-polohy'); }
    function ptej() {
        var n = pocet(), pri = 0; try { pri = +localStorage.getItem(LS) || PRVNI; } catch (e) { pri = PRVNI; }
        if (n < pri || !volno() || typeof window.agConfirm !== 'function') return;
        try { localStorage.setItem(LS, String(n + DALSI)); } catch (e) { swallow(e, 'ls'); }
        agConfirm({ title: T('Máš {n} bodů jen v tomhle telefonu', { n: n }), message: T('Když telefon ztratíš nebo appku smažeš, zmizí s ním. S účtem se zálohují samy. Nechce e-mail, stačí jméno a heslo.'), okText: T('Založit účet'), cancelText: T('Teď ne') })
            .then(function (ano) { if (ano) zalozit(); });
    }
    function radek() {
        var m = document.getElementById('manage-modal'), r = document.getElementById('ag-host-radek');
        if (!m || !host() || !pocet()) { if (r) r.remove(); return; }
        if (r) return;
        var kam = m.querySelector('.modal-body'); if (!kam) return;
        r = document.createElement('div'); r.id = 'ag-host-radek';
        r.style.cssText = 'display:flex;align-items:center;gap:12px;padding:10px 12px;margin:0 0 12px;border-radius:12px;border:1px solid var(--warning,#fbbf24);font:400 calc(15px * var(--ag-font-scale,1))/1.35 var(--font-ui,system-ui);';
        r.innerHTML = '<span style="flex:1;">' + T('Body jsou jen v tomhle telefonu.') + '</span><button type="button" class="btn btn-secondary" style="width:auto;margin:0;min-height:44px;padding:8px 14px;">' + T('Založit účet') + '</button>';
        r.querySelector('button').addEventListener('click', zalozit);
        kam.insertBefore(r, kam.firstChild);
    }
    setInterval(function () { if (!document.body.classList.contains('app-started')) return; radek(); if (host()) ptej(); }, 4000);
    window.AGHostZaloha = { host: host, ptej: ptej, radek: radek };
})();
