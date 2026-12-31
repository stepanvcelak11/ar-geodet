// ===== QTRIG — NEŽ ODJEDEŠ (ODPOJITELNÁ, v452) =============================================
// Vracet se na místo kvůli jednomu bodu stojí půl dne. Jedno okno před odjezdem řekne, co v zakázce
// chybí: body bez fotky, změřené jen jednou, nepřesné, nevytyčené, dvojí čísla, záloha, fotky
// jen v telefonu a neodeslaná práce. Řádek se rozbalí na body, klepnutí na bod k němu dovede,
// foťák vpravo ho rovnou vyfotí.
//   • Žluté je jen to, co opravdu vypadá jako opomenutí: „bez fotky" teprve když se v zakázce
//     fotí, „nevytyčené" teprve když se vytyčuje. Jinak je řádek šedý nebo není vůbec.
//   • Změřené jen jednou = bod z GPS telefonu bez druhého určení (importované body se nepočítají).
// Vstupy: Mé body (tlačítko pod Export / Import) a Domů (dlaždice). API window.AGOdjezd: otevri, zkontroluj.
// Odstranění: smaž js/nez-odjedes.js + řádek v index.html, položku v js/zaklad.js, dlaždici v js/domov.js a přegeneruj sw.js.
// ==========================================================================================
(function () {
    'use strict';
    if (window.AGOdjezd) return;
    var MEZ = 3;   // m; horší přesnost bodu se hlásí
    function swallow(e, k) { try { window.AG && AG.swallow && AG.swallow(e, 'nez-odjedes:' + k); } catch (x) { /* nic */ } }
    function T(s, o) { var v = s; try { v = window.AGJazyk ? AGJazyk.t(s) : s; } catch (e) { v = s; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function esc(s) { return (window.AG && AG.esc) ? AG.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function moje() { try { return persistentCustomPoints.filter(function (p) { return p; }); } catch (e) { return []; } }   // eslint-disable-line no-undef
    function cz(v, d) { return v.toFixed(d).replace('.', ','); }
    function cas(p) { return Math.max(+(p.prov && p.prov.ts) || 0, +p.mts || 0); }
    function presnost(p) { var r = p.prov || {}, a = r.trueAcc != null ? r.trueAcc : (r.acc != null ? r.acc : p.acc); a = parseFloat(a); return isFinite(a) ? a : null; }
    function zGps(p) { return /^(gps|gps-avg|dgps)$/.test((p.prov && p.prov.origin) || ''); }
    function jednou(p) { var r = p.prov || {}; return zGps(p) && r.trueAcc == null && !r.recheck && !(r.mereni >= 2); }

    // poslední záloha: do souboru (js/zaloha.js) nebo do účtu (js/zaloha-ucet.js)
    function zaloha() {
        var t = 0;
        ['agLastBackupTs', 'arLastBackupAt', 'agLastBackup'].forEach(function (k) { try { var s = localStorage.getItem(k), v = +s; if (!isFinite(v)) v = Date.parse(s) || 0; if (v > t) t = v; } catch (e) { swallow(e, 'zaloha'); } });
        try { var u = JSON.parse(localStorage.getItem('agZalohaUcet_v1') || '{}') || {}; if (+u.ts > t) t = +u.ts; } catch (e) { swallow(e, 'zalohaUcet'); }
        return t;
    }
    function ucet() { try { return !!(window.AGZalohaUcet && window.AGUcty && AGUcty.ucet && AGUcty.ucet()); } catch (e) { return false; } }
    function firma() { try { return !!(window.AGCloudSync && AGCloudSync.enabled()); } catch (e) { return false; } }

    // → [{k, stav: 'zle'|'info'|'ok', t, n, body, pozn, akce}]
    function zkontroluj() {
        return Promise.resolve(typeof loadAllPointDocs === 'function' ? loadAllPointDocs() : {}).catch(function () { return {}; }).then(function (docs) {   // eslint-disable-line no-undef
            var P = moje(), r = [], add = function (k, stav, t, o) { r.push(Object.assign({ k: k, stav: stav, t: t }, o || {})); };
            var fotek = function (p) { var d = docs[p.id]; return (d && d.photos && d.photos.length) || 0; };
            if (!P.length) return r;
            var bez = P.filter(function (p) { return !fotek(p); }), celkem = P.reduce(function (s, p) { return s + fotek(p); }, 0);
            if (!bez.length) add('foto', 'ok', T('Všechny body mají fotku'));
            else add('foto', celkem ? 'zle' : 'info', T(celkem ? 'Body bez fotky' : 'Žádný bod nemá fotku'), { body: bez, foto: 1 });

            var g = P.filter(zGps), j = g.filter(jednou);
            if (j.length) add('jednou', 'zle', T('Změřené jen jednou'), { body: j, pozn: T('Druhé měření po 5 minutách odhalí chybu, o které telefon neví.') });
            else if (g.length) add('jednou', 'ok', T('Body z GPS mají druhé měření'));

            var h = P.filter(function (p) { var a = presnost(p); return a != null && a > MEZ; }).sort(function (a, b) { return presnost(b) - presnost(a); });
            if (h.length) add('presnost', 'zle', T('Přesnost horší než {m} m', { m: MEZ }), { body: h, detail: function (p) { return '±' + cz(presnost(p), 1) + ' m'; } });

            var vyt = function (p) { try { return isStaked(p.id); } catch (e) { return false; } };   // eslint-disable-line no-undef
            if (P.some(vyt)) {
                var nev = P.filter(function (p) { return !vyt(p) && !zGps(p); });
                if (nev.length) add('vytyceni', 'zle', T('Nevytyčené body'), { body: nev }); else add('vytyceni', 'ok', T('Všechno je vytyčené'));
            }

            var m = {}, dv = [];
            P.forEach(function (p) { var k = String(p.name || '').trim().toLowerCase(); if (k) (m[k] = m[k] || []).push(p); });
            Object.keys(m).forEach(function (k) { if (m[k].length > 1) dv = dv.concat(m[k]); });
            if (dv.length) add('cisla', 'zle', T('Stejné číslo u více bodů'), { body: dv });

            var ceka = 0; try { ceka = (window.AGFronta && AGFronta.stav && AGFronta.stav().ceka) || 0; } catch (e) { swallow(e, 'fronta'); }
            if (ceka) add('fronta', 'zle', T('Čeká na signál a odeslání'), { n: ceka });

            var z = zaloha(), nove = P.filter(function (p) { return !z || cas(p) > z; });
            if (firma() && !ceka) add('zaloha', 'ok', T('Body jsou sdílené s firmou'));
            else if (nove.length) add('zaloha', 'zle', T('Body, které nejsou v záloze'), { n: nove.length, akce: T('Zálohovat') });
            else add('zaloha', 'ok', T('Body jsou zálohované'));

            if (celkem) {
                var od = window.AGFotky ? AGFotky.odeslano() : null;
                if (od && od.n >= celkem) add('zip', 'ok', T('Fotky jsou uložené mimo telefon'));
                else if (window.AGFotky) add('zip', 'zle', T('Fotky jen v telefonu'), { n: celkem, pozn: T('Záloha do účtu fotky neobsahuje.'), akce: T('Uložit fotky') });
            }
            var por = { zle: 0, info: 1, ok: 2 };
            return r.map(function (x, i) { x.i = i; if (x.n == null && x.body) x.n = x.body.length; return x; }).sort(function (a, b) { return por[a.stav] - por[b.stav] || a.i - b.i; });
        });
    }

    // ---- okno ---------------------------------------------------------------------------------
    var _r = [], _rozb = null;
    function styl() {
        if (document.getElementById('ag-odj-css')) return;
        var s = document.createElement('style'); s.id = 'ag-odj-css';
        s.textContent = '#ag-odj-t{font:400 calc(16px * var(--ag-font-scale,1))/1.35 var(--font-ui,system-ui);}'
            + '#ag-odj-sum{margin:0 0 12px;padding:14px 16px;border-radius:14px;background:var(--surface-2,rgba(127,127,127,.12));font-weight:600;font-size:calc(18px * var(--ag-font-scale,1));}'
            + '#ag-odj-sum small{display:block;font-weight:400;font-size:calc(14px * var(--ag-font-scale,1));color:var(--text-muted);margin-top:2px;}'
            + '.ag-odj-r{border-bottom:1px solid var(--glass-border,rgba(127,127,127,.25));}'
            + '.ag-odj-h{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;padding:10px 4px;margin:0;border:0;background:none;color:var(--text-color);font:inherit;text-align:left;}'
            + 'button.ag-odj-h{cursor:pointer;}.ag-odj-h>span:nth-child(2){flex:1;min-width:0;}.ag-odj-h small{display:block;color:var(--text-muted);font-size:calc(13.5px * var(--ag-font-scale,1));}'
            + '.ag-odj-i{flex:none;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;}'
            + '.ag-odj-r[data-s="ok"] .ag-odj-i{color:var(--accent);background:var(--accent-soft,rgba(47,158,116,.16));}.ag-odj-r[data-s="ok"]{color:var(--text-muted);}'
            + '.ag-odj-r[data-s="zle"] .ag-odj-i{color:var(--warning);border:2px solid var(--warning);}.ag-odj-r[data-s="info"] .ag-odj-i{color:var(--text-muted);border:2px solid var(--glass-border-strong,rgba(127,127,127,.5));}'
            + '.ag-odj-n{flex:none;font-weight:700;font-variant-numeric:tabular-nums;}.ag-odj-s{flex:none;transition:transform .18s;}.ag-odj-r.on .ag-odj-s{transform:rotate(90deg);}'
            + '.ag-odj-r .btn{width:auto;flex:none;margin:0;min-height:44px;padding:8px 14px;}'
            + '.ag-odj-b{padding:0 0 10px 42px;}.ag-odj-b div{display:flex;align-items:center;gap:8px;}'
            + '.ag-odj-b button{display:flex;align-items:center;gap:8px;min-height:48px;margin:0;border:0;border-radius:10px;background:none;color:var(--text-color);font:inherit;cursor:pointer;}'
            + '.ag-odj-b button[data-jdi]{flex:1;min-width:0;padding:4px 0;text-align:left;}.ag-odj-b button[data-jdi] b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;}.ag-odj-b button[data-jdi] i{font-style:normal;color:var(--text-muted);font-variant-numeric:tabular-nums;}'
            + '.ag-odj-b button[data-foto]{flex:none;width:48px;justify-content:center;margin:3px 0;min-height:44px;background:var(--accent-soft,rgba(47,158,116,.16));color:var(--accent);}.ag-odj-b p{margin:6px 0 0;color:var(--text-muted);font-size:calc(14px * var(--ag-font-scale,1));}';
        document.head.appendChild(s);
    }
    function okno() {
        var m = document.getElementById('ag-odj-modal'); if (m) return m;
        styl();
        m = document.createElement('div'); m.className = 'modal-overlay'; m.id = 'ag-odj-modal'; m.style.zIndex = '100002';
        m.innerHTML = '<div class="modal-content"><h3 style="color:var(--accent);margin:0 0 12px;">' + esc(T('Než odjedeš')) + '</h3><div class="modal-body" id="ag-odj-t"></div>'
            + '<button type="button" class="btn btn-secondary" id="ag-odj-zpet" style="margin-top:12px;">' + esc(T('Zpět')) + '</button></div>';
        document.body.appendChild(m);
        m.querySelector('#ag-odj-zpet').addEventListener('click', zavri);
        m.querySelector('#ag-odj-t').addEventListener('click', klik);
        return m;
    }
    function zavri() { var m = document.getElementById('ag-odj-modal'); if (m) m.style.display = 'none'; }
    function daleko(p) {
        try { if (userLat == null) return ''; var d = getDistance(userLat, userLng, p.lat, p.lng); return d < 1000 ? Math.round(d) + ' m' : cz(d / 1000, 1) + ' km'; } catch (e) { return ''; }   // eslint-disable-line no-undef
    }
    function radek(x) {
        var otv = x.body && x.body.length, on = otv && _rozb === x.k, zn = x.stav === 'ok' ? '✓' : (x.stav === 'zle' ? '!' : '–');
        var h = '<div class="ag-odj-r' + (on ? ' on' : '') + '" data-s="' + x.stav + '"><' + (otv ? 'button type="button" aria-expanded="' + on + '" data-k="' + x.k + '"' : 'div') + ' class="ag-odj-h"><span class="ag-odj-i" aria-hidden="true">' + zn + '</span><span>' + esc(x.t) + (x.pozn ? '<small>' + esc(x.pozn) + '</small>' : '') + '</span>'
            + (x.stav !== 'ok' && x.n ? '<span class="ag-odj-n">' + x.n + '</span>' : '') + (x.akce ? '<button type="button" class="btn btn-secondary" data-akce="' + x.k + '">' + esc(x.akce) + '</button>' : '') + (otv ? '<span class="ag-odj-s" aria-hidden="true">›</span>' : '') + '</' + (otv ? 'button' : 'div') + '>';
        if (on) {
            h += '<div class="ag-odj-b">' + x.body.slice(0, 40).map(function (p) {
                return '<div><button type="button" data-jdi="' + esc(p.id) + '"><b>' + esc(p.name) + '</b><i>' + esc(x.detail ? x.detail(p) : daleko(p)) + '</i></button>'
                    + (x.foto ? '<button type="button" data-foto="' + esc(p.id) + '" aria-label="' + esc(T('Vyfotit')) + '"><svg class="icon"><use href="#i-camera"/></svg></button>' : '') + '</div>';
            }).join('') + (x.body.length > 40 ? '<p>' + esc(T('a dalších {n}', { n: x.body.length - 40 })) + '</p>' : '') + '<p>' + esc(T('Klepni na bod a dovedu tě k němu.')) + '</p></div>';
        }
        return h + '</div>';
    }
    function kresli() {
        var t = document.getElementById('ag-odj-t'); if (!t) return;
        if (!_r.length) { t.innerHTML = '<div id="ag-odj-sum">' + esc(T('V zakázce zatím nejsou žádné body.')) + '</div>'; return; }
        var z = _r.filter(function (x) { return x.stav === 'zle'; }).length, n = moje().length;
        t.innerHTML = '<div id="ag-odj-sum">' + esc(z ? T('Ještě se podívej na žluté řádky') : T('Nic nechybí, můžeš jet')) + '<small>' + esc(T('Bodů v zakázce: {n}', { n: n })) + '</small></div>' + _r.map(radek).join('');
    }
    function obnov() { return zkontroluj().then(function (r) { _r = r; kresli(); return r; }).catch(function (e) { swallow(e, 'kontrola'); }); }
    function otevri() {
        var m = okno(); _r = []; _rozb = null; document.getElementById('ag-odj-t').textContent = T('Kontroluji zakázku…');
        m.style.display = 'flex';
        return obnov();
    }
    function klik(e) {
        var b = e.target.closest ? e.target.closest('button') : null; if (!b) return;
        var id = b.getAttribute('data-jdi');
        if (id) {
            zavri();
            try { if (window.AGDomov && AGDomov.otevreno && AGDomov.otevreno()) AGDomov.zavri(); } catch (er) { swallow(er, 'domov'); }
            var bod = moje().find(function (p) { return String(p.id) === id; }); if (bod) focusPointFromList(bod.id); return;   // eslint-disable-line no-undef
        }
        if (b.hasAttribute('data-foto')) { if (window.agVyfotBod) agVyfotBod(b.getAttribute('data-foto'), obnov); return; }
        var a = b.getAttribute('data-akce');
        if (a === 'zip') { AGFotky.otevri(); return; }
        if (a === 'zaloha') {
            b.disabled = true; b.textContent = T('Zálohuji…');
            var p = ucet() && navigator.onLine !== false ? AGZalohaUcet.zalohuj(true).then(function (v) { if (!v.ok && typeof agInfo === 'function') agInfo(T('Záloha se nezdařila: {m}', { m: v.msg || '' })); }) : Promise.resolve(window.exportAllData && exportAllData());   // eslint-disable-line no-undef
            p.catch(function (er) { swallow(er, 'zalohuj'); }).then(obnov); return;
        }
        var k = b.getAttribute('data-k'); if (k) { _rozb = _rozb === k ? null : k; kresli(); }
    }
    // návrat z uložení fotek → řádek se přepočítá
    document.addEventListener('click', function (e) { if (e.target && e.target.id === 'ag-fotky-zpet') { var m = document.getElementById('ag-odj-modal'); if (m && m.style.display === 'flex') obnov(); } });

    function vlozTlacitko() {
        var d = document.querySelector('#manage-modal .exp-menu'); if (!d || document.getElementById('mng-odjezd')) return;
        var b = document.createElement('button'); b.type = 'button'; b.id = 'mng-odjezd'; b.className = 'btn btn-secondary'; b.style.cssText = 'flex:none;margin:0 0 12px;';
        b.innerHTML = '<svg class="icon"><use href="#i-check"/></svg> ' + esc(T('Než odjedeš: co chybí'));
        b.addEventListener('click', otevri);
        d.parentNode.insertBefore(b, d.nextSibling);
    }
    vlozTlacitko();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', vlozTlacitko);
    window.AGOdjezd = { otevri: otevri, zavri: zavri, zkontroluj: zkontroluj };
    window.agOpenOdjezd = otevri;
})();
