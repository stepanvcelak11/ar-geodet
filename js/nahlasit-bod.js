// ===== QTRIG — NAHLÁSIT ZNIČENÝ BOD ÚŘADU (ODPOJITELNÁ, v452) ==============================
// Karta úředního bodu ČÚZK → „Nahlásit závadu úřadu". Appka připraví, co hlášení potřebuje
// (vyhláška 31/1995 Sb.: okres, katastrální území, číslo bodu a druh závady), a otevře formulář
// dataz.cuzk.gov.cz/oznameni.php, který ho pošle správci bodu. ODESÍLÁ VŽDYCKY ČLOVĚK — appka
// nikam nic neposílá a jméno ani kontakt do textu sama nedává.
//   • Text je vždycky česky (čte ho český úřad), okno kolem v jazyce appky.
//   • Klepnutí na řádek zkopíruje jen tu hodnotu, formulář má políčka zvlášť.
//   • Závada a popis zůstanou u bodu (AGPole.setInfo hl*), dokončit jde i později se signálem.
//     „Zničený" a „nenalezený" se zároveň vyznačí v mapě (AGPole.setStav).
//   • Jestli formulář bere fotky, se z vývoje nedalo ověřit → fotka jde uložit zvlášť pod číslem bodu.
// API window.AGHlasBod: otevri(pt), text(pt, zavada, popis), jde(pt).
// Odstranění: smaž js/nahlasit-bod.js + řádek v index.html, položku v js/zaklad.js a přegeneruj sw.js.
// ==========================================================================================
(function () {
    'use strict';
    if (window.AGHlasBod) return;
    var FORM = 'https://dataz.cuzk.gov.cz/oznameni.php';
    var SLUZBA = 'https://portal.gov.cz/sluzby-vs/oznameni-zmen-a-zjistenych-zavad-v-udajich-o-bodu-bodoveho-pole-S8008';
    // [klíč, tlačítko, věta do hlášení (česky), stav v mapě]
    var ZAVADY = [['znicen', 'Zničený', 'značka bodu je zničená', 'znicen'], ['poskozen', 'Poškozený', 'značka bodu je poškozená', null],
        ['nenalezen', 'Nenašel jsem ho', 'bod nebyl na místě nalezen', 'nenalezen'], ['udaje', 'Nesedí údaje', 'geodetické údaje neodpovídají skutečnosti', null]];
    function swallow(e, k) { try { window.AG && AG.swallow && AG.swallow(e, 'nahlasit-bod:' + k); } catch (x) { /* nic */ } }
    function T(s, o) { var v = s; try { v = window.AGJazyk ? AGJazyk.t(s) : s; } catch (e) { v = s; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function esc(s) { return (window.AG && AG.esc) ? AG.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function toast(t) { try { quickToast(t); } catch (e) { swallow(e, 'toast'); } }   // eslint-disable-line no-undef
    // jen body z databáze ČÚZK (cizina má ve `vrstva` kód země a jiný úřad)
    function jde(p) { return !!(p && p.cat !== 'CUSTOM' && p.rawData && (typeof p.vrstva === 'number' || p.rawData.GEODETICKE_UDAJE) && !/^(sk|ch|nl|at|de|fr|es)_/.test(String(p.id))); }
    function pole(p) {
        var r = p.rawData || {}, y = parseFloat(r.Y), x = parseFloat(r.X), o = [['Číslo bodu', p.cislo12 || (p.name && p.name !== 'Bod' ? p.name : 'neuvedeno')]];
        var druh = String(p.druh || '').replace(/ — ETRS89.*$/, ''); if (druh) o.push(['Druh bodu', druh]);
        if (p.porad) o.push(['Nivelační pořad', p.porad]);
        if (p.okres || r.NAZEV_OKRES) o.push(['Okres', p.okres || r.NAZEV_OKRES]);
        if (p.ku || r.NAZEV_KU) o.push(['Katastrální území', p.ku || r.NAZEV_KU]);
        if (isFinite(y) && isFinite(x)) o.push(['Souřadnice S-JTSK', 'Y ' + y.toFixed(2) + ', X ' + x.toFixed(2)]);
        return o;
    }
    function zavada(k) { return ZAVADY.find(function (z) { return z[0] === k; }) || ZAVADY[0]; }
    function text(p, k, popis) {
        var d = new Date(), v = zavada(k)[2] + (popis ? '. ' + popis.trim() : '');
        return 'Oznámení závady na bodu bodového pole\n' + pole(p).map(function (x) { return x[0] + ': ' + x[1]; }).join('\n') + '\nZávada: ' + v + '\nZjištěno: ' + d.getDate() + '. ' + (d.getMonth() + 1) + '. ' + d.getFullYear();
    }
    function kopiruj(t) {
        try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).catch(function (e) { swallow(e, 'kopie'); }); return; } } catch (e) { swallow(e, 'kopie'); }
        try { var a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); } catch (e2) { swallow(e2, 'kopie2'); }
    }
    function sPolem(cb) { if (window.AGPole) { cb(); return; } try { if (window.AGLazy && AGLazy.need) AGLazy.need('js/vlastni-pole.js', cb); } catch (e) { swallow(e, 'pole'); } }

    var _p = null, _k = 'znicen';
    function styl() {
        if (document.getElementById('ag-hb-css')) return;
        var s = document.createElement('style'); s.id = 'ag-hb-css';
        s.textContent = '#ag-hb-t{font:400 calc(16px * var(--ag-font-scale,1))/1.4 var(--font-ui,system-ui);}#ag-hb-t h4{margin:16px 0 8px;font-size:calc(14px * var(--ag-font-scale,1));color:var(--text-muted);font-weight:600;}'
            + '#ag-hb-z{display:grid;grid-template-columns:1fr 1fr;gap:8px;}#ag-hb-z button{min-height:52px;margin:0;border:1px solid var(--glass-border-strong,rgba(127,127,127,.45));border-radius:12px;background:var(--surface-1,rgba(127,127,127,.08));color:var(--text-color);font:600 calc(16px * var(--ag-font-scale,1))/1.2 var(--font-ui,system-ui);cursor:pointer;}'
            + '#ag-hb-z button[aria-pressed="true"]{background:var(--accent-fill,#21815b);border-color:transparent;color:#fff;}'
            + '#ag-hb-popis{width:100%;box-sizing:border-box;min-height:76px;margin:0;padding:12px;border-radius:12px;border:1px solid var(--glass-border-strong,rgba(127,127,127,.45));background:var(--surface-1,rgba(127,127,127,.08));color:var(--text-color);font:inherit;resize:vertical;}'
            + '.ag-hb-d{display:flex;align-items:center;gap:12px;width:100%;min-height:48px;margin:0;padding:8px 2px;border:0;border-bottom:1px solid var(--glass-border,rgba(127,127,127,.25));background:none;color:var(--text-color);font:inherit;text-align:left;cursor:pointer;}'
            + '.ag-hb-d span{flex:1;min-width:0;}.ag-hb-d small{display:block;color:var(--text-muted);font-size:calc(13px * var(--ag-font-scale,1));}.ag-hb-d b{font-weight:600;overflow-wrap:anywhere;}.ag-hb-d em{flex:none;font-style:normal;color:var(--accent);font-size:calc(14px * var(--ag-font-scale,1));}'
            + '#ag-hb-f{display:flex;gap:8px;flex-wrap:wrap;align-items:center;}#ag-hb-f img{width:72px;height:72px;object-fit:cover;border-radius:10px;}#ag-hb-f .btn{width:auto;margin:0;min-height:48px;padding:8px 14px;}'
            + '#ag-hb-pozn{margin:14px 0 10px;color:var(--text-muted);font-size:calc(14px * var(--ag-font-scale,1));}#ag-hb-pozn a{color:var(--accent);}';
        document.head.appendChild(s);
    }
    function okno() {
        var m = document.getElementById('ag-hb-modal'); if (m) return m;
        styl();
        m = document.createElement('div'); m.className = 'modal-overlay'; m.id = 'ag-hb-modal'; m.style.zIndex = '100003';
        m.innerHTML = '<div class="modal-content"><h3 style="color:var(--accent);margin:0 0 4px;">' + esc(T('Nahlásit závadu úřadu')) + '</h3><div class="modal-body" id="ag-hb-t"></div>'
            + '<button type="button" class="btn btn-primary" id="ag-hb-ven" style="margin-top:12px;">' + esc(T('Zkopírovat text a otevřít formulář')) + '</button>'
            + '<button type="button" class="btn btn-secondary" id="ag-hb-zpet" style="margin-top:10px;">' + esc(T('Zpět')) + '</button></div>';
        document.body.appendChild(m);
        m.querySelector('#ag-hb-zpet').addEventListener('click', function () { uloz(); m.style.display = 'none'; });
        m.querySelector('#ag-hb-ven').addEventListener('click', ven);
        m.querySelector('#ag-hb-t').addEventListener('click', klik);
        m.querySelector('#ag-hb-t').addEventListener('change', function (e) { if (e.target.id === 'ag-hb-popis') uloz(); });
        return m;
    }
    function popis() { var a = document.getElementById('ag-hb-popis'); return a ? a.value : ''; }
    function uloz(cas) { var o = { hlz: _k, hlp: popis().trim() }; if (cas) o.hlt = Date.now(); var id = _p && _p.id; sPolem(function () { try { AGPole.setInfo(id, o); } catch (e) { swallow(e, 'uloz'); } }); }
    function otevri(p) {
        if (!jde(p)) return;
        _p = p; _k = 'znicen';
        var m = okno(), t = m.querySelector('#ag-hb-t');
        t.innerHTML = '<h4>' + esc(T('Co je s bodem?')) + '</h4><div id="ag-hb-z">' + ZAVADY.map(function (z) { return '<button type="button" data-z="' + z[0] + '">' + esc(T(z[1])) + '</button>'; }).join('') + '</div>'
            + '<h4>' + esc(T('Popis (česky)')) + '</h4><textarea id="ag-hb-popis" maxlength="600" placeholder="' + esc(T('např. při opravě chodníku někdo značku vykopal')) + '"></textarea>'
            + '<h4>' + esc(T('Údaje do formuláře, klepnutím zkopíruješ')) + '</h4>' + pole(p).map(function (x) { return '<button type="button" class="ag-hb-d" data-kopie="' + esc(x[1]) + '"><span><small>' + esc(T(x[0])) + '</small><b>' + esc(x[1]) + '</b></span><em>' + esc(T('Kopírovat')) + '</em></button>'; }).join('')
            + '<h4>' + esc(T('Fotka')) + '</h4><div id="ag-hb-f"></div>'
            + '<p id="ag-hb-pozn"><span id="ag-hb-kdy"></span>' + esc(T('Hlášení odešleš ty sám ve formuláři ČÚZK. Appka nic neposílá.')) + ' <a href="' + SLUZBA + '" target="_blank" rel="noopener">' + esc(T('Popis služby na gov.cz')) + '</a></p>';
        m.style.display = 'flex'; m.querySelector('.modal-content').scrollTop = 0; t.scrollTop = 0;
        oznac(); fotky();
        sPolem(function () {
            var i = AGPole.info(p.id) || {}, a = document.getElementById('ag-hb-popis'); if (_p !== p || !a) return;
            if (i.hlz) { _k = i.hlz; oznac(); }
            if (i.hlp && !a.value) a.value = i.hlp;
            if (i.hlt) document.getElementById('ag-hb-kdy').textContent = T('Formulář jsi otevřel {d}.', { d: new Date(i.hlt).toLocaleDateString((window.AGJazyk && AGJazyk.locale) ? AGJazyk.locale() : 'cs-CZ') }) + ' ';
        });
    }
    function oznac() { document.querySelectorAll('#ag-hb-z button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-z') === _k)); }); }
    function fotky() {
        var p = _p, f = document.getElementById('ag-hb-f'); if (!f || typeof loadPointDoc !== 'function') return;
        loadPointDoc(p.id).then(function (d) {   // eslint-disable-line no-undef
            if (_p !== p) return;
            var a = (d && (d.photos || (d.photo ? [d.photo] : []))) || [];
            f.innerHTML = a.map(function (u) { return '<img alt="" src="' + esc(u) + '">'; }).join('')
                + (a.length < 3 ? '<button type="button" class="btn btn-secondary" data-foto><svg class="icon"><use href="#i-camera"/></svg> ' + esc(T('Vyfotit')) + '</button>' : '')
                + (a.length && window.AGFotky ? '<button type="button" class="btn btn-secondary" data-uloz>' + esc(T(a.length > 1 ? 'Uložit fotky' : 'Uložit fotku')) + '</button>' : '');
            f._a = a;
        }).catch(function (e) { swallow(e, 'fotky'); });
    }
    function ulozFotky(a) {
        var jm = AGFotky.jmeno(_p), s = a.map(AGFotky.bajty).filter(Boolean); if (!s.length) return;
        var b = s.length === 1 ? new Blob([s[0].data], { type: 'image/jpeg' }) : AGFotky.zip(s.map(function (x, i) { return { jmeno: jm + (i ? '_' + (i + 1) : '') + '.' + x.pripona, data: x.data }; }));
        Promise.resolve(window.agShareOrDownload(b, jm + (s.length === 1 ? '.' + s[0].pripona : '.zip'), s.length === 1 ? 'image/jpeg' : 'application/zip')).catch(function (e) { swallow(e, 'ulozFotky'); });
    }
    function klik(e) {
        var b = e.target.closest ? e.target.closest('button') : null; if (!b) return;
        if (b.hasAttribute('data-z')) { _k = b.getAttribute('data-z'); oznac(); uloz(); }
        else if (b.hasAttribute('data-kopie')) { kopiruj(b.getAttribute('data-kopie')); var em = b.querySelector('em'); em.textContent = '✓ ' + T('Zkopírováno'); setTimeout(function () { em.textContent = T('Kopírovat'); }, 1800); }
        else if (b.hasAttribute('data-foto')) { if (window.agVyfotBod) agVyfotBod(_p.id, fotky); }
        else if (b.hasAttribute('data-uloz')) ulozFotky(document.getElementById('ag-hb-f')._a || []);
    }
    function ven() {
        var p = _p, z = zavada(_k);
        kopiruj(text(p, _k, popis()));
        if (navigator.onLine === false) { uloz(); toast(T('Bez signálu se formulář neotevře. Hlášení zůstane u bodu, dokonči ho později.')); return; }
        uloz(true);
        if (z[3]) sPolem(function () { try { AGPole.setStav(p.id, z[3]); } catch (e) { swallow(e, 'stav'); } });
        toast(T('Text je zkopírovaný, vlož ho do formuláře.'));
        try { window.open(FORM, '_blank', 'noopener'); } catch (e) { swallow(e, 'form'); }
    }

    // ---- tlačítko v kartě úředního bodu (obal showDetails jako js/cuzk-geodata.js) --------------
    function obal() {
        if (typeof showDetails !== 'function' || showDetails.__aghb) return;   // eslint-disable-line no-undef
        var _orig = showDetails;   // eslint-disable-line no-undef
        showDetails = function (pt) {   // eslint-disable-line no-undef, no-global-assign
            var v = _orig.apply(this, arguments);
            try {
                var b = document.getElementById('ag-hb-btn');
                if (!jde(pt)) { if (b) b.style.display = 'none'; return v; }
                if (!b) {
                    b = document.createElement('button'); b.type = 'button'; b.id = 'ag-hb-btn'; b.className = 'btn btn-secondary'; b.style.margin = '0 0 10px';
                    b.innerHTML = '<svg class="icon"><use href="#i-flag"/></svg> ' + esc(T('Nahlásit závadu úřadu'));
                    var a = document.getElementById('highlight-btn') || document.getElementById('close-card-btn'); if (a && a.parentNode) a.parentNode.parentNode.insertBefore(b, a.parentNode);   // vlastní řádek nad lištou karty
                }
                b.style.display = ''; b.onclick = function () { otevri(pt); };
            } catch (e) { swallow(e, 'karta'); }
            return v;
        };
        for (var k in _orig) if (Object.prototype.hasOwnProperty.call(_orig, k)) showDetails[k] = _orig[k];   // příznaky ostatních obalů   // eslint-disable-line no-undef
        showDetails.__aghb = true;   // eslint-disable-line no-undef
    }
    obal();
    window.addEventListener('load', function () { setTimeout(obal, 500); });
    window.AGHlasBod = { otevri: otevri, text: text, jde: jde };
})();
