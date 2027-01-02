// ===== QTRIG - TECHNICKA CAST (logika) =====
// Vypocty, prevody souradnic, stahovani dat z CUZK, GPS, ukladani, zakazky.
// Nacita se PRED grafika.js a sdili s ni globalni promenne.

// PILULKA „STAHUJI NOVOU VERZI" (16. 9. 2026): jediný prvek #ag-upd-pill, který se
// vytvoří až při první potřebě. Stavy: start (0 %), progress (n/celkem → pruh),
// done (fajfka, zmizí po 6 s), install (nová verze se právě nasazuje — točící
// se kolečko do reloadu), hide. Styl v css/style.css (#ag-upd-pill).
// Překlad textu, který si logika skládá sama (čísla v jedné větě). V češtině vrací
// přesně původní text; {x} = zástupci, aby se věta trefila do slovníku celá.
function _lgT(cs, o) { let v = cs; try { if (window.AGJazyk) v = AGJazyk.t(cs); } catch (e) { v = cs; } return o ? String(v).replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
function agUpdPill(stav, info) {
    try {
        let el = document.getElementById('ag-upd-pill');
        if (stav === 'hide') { if (el) el.classList.remove('on'); return; }
        if (!el) {
            el = document.createElement('div'); el.id = 'ag-upd-pill'; el.setAttribute('role', 'status');
            el.innerHTML = '<span class="ag-upd-ic"><svg class="icon"><use href="#i-rotate-ccw"/></svg></span><span class="ag-upd-txt"></span><span class="ag-upd-bar"><i></i></span>';
            document.body.appendChild(el);
        }
        const txt = el.querySelector('.ag-upd-txt'), bar = el.querySelector('.ag-upd-bar i');
        clearTimeout(el._t);
        el.classList.remove('done', 'spin');
        if (stav === 'start') { txt.textContent = 'Stahuji novou verzi…'; bar.style.width = '4%'; el.classList.add('spin'); }
        else if (stav === 'progress' && info && info.total) {
            const pct = Math.max(4, Math.min(100, Math.round(info.done / info.total * 100)));
            txt.textContent = _lgT('Stahuji novou verzi…') + ' ' + pct + ' %'; bar.style.width = pct + '%'; el.classList.add('spin');
        }
        else if (stav === 'install') { txt.textContent = 'Nasazuji novou verzi…'; bar.style.width = '100%'; el.classList.add('spin'); }
        else if (stav === 'done') {
            txt.textContent = 'Nová verze stažena — zavři appku a spusť ji znovu, pak se použije'; bar.style.width = '100%'; el.classList.add('done');
            el._t = setTimeout(() => el.classList.remove('on'), 9000);
        }
        el.classList.add('on');
    } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agUpdPill'); }
}

if ('serviceWorker' in navigator) {
            // UPDATE: novou verzi NEaktivujeme automaticky (rusivy reload uprostred prace);
            // nabidneme listu 'nova verze - klepni pro obnoveni' (showUpdateBanner -> applyUpdate -> SKIP_WAITING).
            let _swReloaded = false;
            // POZOR (nalezeno 8.8. v prohlizeci): sw.js pri 'activate' vola clients.claim().
            // Na PRVNIM nacteni (jeste bez controlleru) tim controllerchange vystreli hned po
            // instalaci — a tenhle handler appku ~2 s po klepnuti na „Spustit vyhledavani"
            // natvrdo reloadnul zpatky na uvodni obrazovku. Reload smi nastat JEN kdyz novy
            // SW prebira uz drive ovladanou stranku (= skutecna aktualizace po applyUpdate).
            const _hadController = !!navigator.serviceWorker.controller;
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                // prvni zabrani (bez controlleru na startu) NENI aktualizace — nereloaduj.
                // Vyjimka: uzivatel klepnul na listu "nova verze" (applyUpdate v grafika.js).
                if (!_hadController && !window.__agUpdateRequested) return;
                if (_swReloaded) return; _swReloaded = true; window.location.reload();
            });
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('./sw.js').then(reg => {
                    // ⚠⚠ NOVÁ VERZE SE NASAZUJE SAMA PŘI STARTU (8. 9. 2026).
                    //   Dřív se tu jen ukázala lišta a čekalo se, až na ni někdo klepne —
                    //   uživatel to označil za „strašně náročný a zbytečný" a chce, aby
                    //   stačilo appku zavřít a znovu otevřít. Když tedy při startu čeká
                    //   nachystaný service worker, pustíme ho DOVNITŘ hned a stránku
                    //   jednou obnovíme. Děje se to v první vteřině po spuštění, kdy
                    //   uživatel stejně ještě nic nedělá.
                    //   ⚠ POJISTKA PROTI SMYČCE: `agSwSelfUpdate` v sessionStorage. Kdyby
                    //     se nový worker z jakéhokoli důvodu nedokázal ujmout vlády
                    //     (zamítnutá aktivace, chyba v sw.js), reload by se opakoval
                    //     donekonečna. Značka žije jen po dobu jednoho spuštění appky,
                    //     takže při příštím otevření se pokus poctivě zopakuje.
                    //   ⚠ Když se do 4 s nic nestane, ukáže se aspoň oznamovací lišta —
                    //     ať člověk ví, proč appka pořád vypadá po staru.
                    if (reg.waiting && navigator.serviceWorker.controller) {
                        let uzZkouseno = false;
                        try { uzZkouseno = sessionStorage.getItem('agSwSelfUpdate') === '1'; } catch (e) { uzZkouseno = false; }
                        if (uzZkouseno) showUpdateBanner();
                        else {
                            try { sessionStorage.setItem('agSwSelfUpdate', '1'); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:selfUpdate'); }
                            // aby handler controllerchange výš reload povolil (bere to jako
                            // vyžádanou obnovu, ne jako první zabrání stránky)
                            window.__agUpdateRequested = true;
                            // „Co je nového" se po obnově ukáže samo — viz js/co-je-noveho.js
                            try { localStorage.setItem('agCjnPoAktualizaci', '1'); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:selfUpdate2'); }
                            try { reg.waiting.postMessage('SKIP_WAITING'); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:selfUpdate3'); }
                            agUpdPill('install');
                            setTimeout(() => { if (!_swReloaded) { agUpdPill('hide'); showUpdateBanner(); } }, 4000);
                        }
                    }
                    reg.addEventListener('updatefound', () => {
                        const nw = reg.installing; if (!nw) return;
                        // ANIMACE STAHOVÁNÍ (16. 9. 2026): nový service worker si během install
                        // tahá ~240 souborů a hlásí postup (sw.js posílá {agUpdate:{done,total}}).
                        // Bez toho appka mlčela a člověk nevěděl, že se něco děje.
                        if (navigator.serviceWorker.controller) agUpdPill('start');
                        nw.addEventListener('statechange', () => {
                            if (nw.state === 'installed' && navigator.serviceWorker.controller) { agUpdPill('done'); showUpdateBanner(); }
                            else if (nw.state === 'redundant') agUpdPill('hide');
                        });
                    });
                    navigator.serviceWorker.addEventListener('message', (ev) => {
                        const d = ev && ev.data;
                        if (d && d.agUpdate && navigator.serviceWorker.controller) agUpdPill('progress', d.agUpdate);
                    });
                    // PWA se na mobilu většinou jen PROBUDÍ z pozadí (žádná navigace),
                    // takže prohlížeč sám novou verzi sw.js nezkontroluje třeba celý den.
                    // Kontrolujeme při každém návratu do popředí + každých 15 minut.
                    // BATERIE: reg.update() je sitovy dotaz, ktery obchazi HTTP cache. Driv se
                    // poustel pri KAZDEM navratu do popredi (a to hned 2x — visibilitychange
                    // i pageshow) a jeste kazdych 15 minut, takze v terenu delal desitky
                    // radiovych probuzeni denne. Staci nejvys 1x za 10 minut a jen kdyz je sit.
                    // (10 min je kompromis: uspora + nova verze se pri testovani na mobilu
                    // pozna dost rychle; studeny start appky kontroluje vzdy, mimo tento limit.)
                    let _lastChk = 0;
                    const chk = () => {
                        if (navigator.onLine === false) return;
                        const now = Date.now();
                        if (now - _lastChk < 10 * 60 * 1000) return;
                        _lastChk = now;
                        try { reg.update(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:chk'); }
                    };
                    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') chk(); });
                    window.addEventListener('pageshow', chk);
                    setInterval(chk, 15 * 60 * 1000);
                    chk();
                }).catch(() => {});
            });
        }
        // ČÍSLA Z FORMULÁŘŮ: jedno místo pro celou appku. js/vstupy.js je odpojitelná
        // vrstva, takže když chybí, spadne se na parseFloat s ručním převodem čárky.
        function agNumIn(idOrEl) {
            if (typeof window.agNum === 'function') return window.agNum(idOrEl);
            const el = (typeof idOrEl === 'string') ? document.getElementById(idOrEl) : idOrEl;
            const raw = el && 'value' in el ? el.value : idOrEl;
            const v = parseFloat(String(raw == null ? '' : raw).replace(/\s/g, '').replace(',', '.'));
            return isFinite(v) ? v : NaN;
        }
        window.agNumIn = agNumIn;
        // MÍSTNÍ ROVINNÉ SOUŘADNICE (16. 9. 2026, měření mimo ČR): všechno, co uživatel VIDÍ,
        // ZADÁVÁ nebo EXPORTUJE, jde přes registr zemí (js/sour-zeme.js) — v ČR je to dál
        // S-JTSK {y,x} kladné, v Německu E/N, v Polsku X/Y… Přímé proj4 na EPSG:5514 zůstává
        // jen tam, kde jde o data ČÚZK/RÚIAN/VFK (ta jsou v Křováku vždy).
        function agMistni(lat, lng) {
            try { if (window.GeoCore && GeoCore.toMistni) return GeoCore.toMistni(lat, lng); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agMistni'); }
            const r = proj4("EPSG:4326", "EPSG:5514", [lng, lat]); return { y: Math.abs(r[0]), x: Math.abs(r[1]) };
        }
        window.agMistni = agMistni;
        // DESETINNÁ MÍSTA SOUŘADNIC (24. 9. 2026, 7. hodnocení f2 — z ověření: „zaokrouhluje to na 2
        // desetinná a já chci na 3“): 2 = cm (výchozí), 3 = mm. Body se ukládají přesně (lat/lng),
        // tohle řídí jen zobrazení, předvyplnění formulářů a export. ⚠ Formulář úpravy bodu MUSÍ
        // dostat plnou přesnost, jinak uložení tiše uřízne 3. místo.
        function agDes() { try { return localStorage.getItem('agDesMista_v1') === '3' ? 3 : 2; } catch (e) { return 2; } }
        function agFmtM(v, d) { v = Number(v); return isFinite(v) ? v.toFixed(d == null ? agDes() : d) : ''; }
        function agSetDes(d) {
            try { localStorage.setItem('agDesMista_v1', String(d === 3 ? 3 : 2)); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agSetDes'); }
            var seg = document.getElementById('seg-des');
            if (seg) seg.querySelectorAll('.st-seg-b').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-des') === String(agDes())); });
            try { if (typeof renderManageList === 'function') renderManageList(); } catch (e) { self.AG && AG.swallow(e, 'logika:154'); }
            try { document.dispatchEvent(new CustomEvent('ag:des', { detail: { des: agDes() } })); } catch (e) { self.AG && AG.swallow(e, 'logika:155'); }
        }
        // do FORMULÁŘŮ (úprava bodu, předvyplnění): nikdy méně, než bod skutečně má — bod s mm ukáže 3 místa i při volbě 2,
        // jinak by „Uložit“ po úpravě názvu tiše uřízlo 3. desetinné místo
        function agFmtPresne(v) { v = Number(v); if (!isFinite(v)) return ''; var m = Math.round(v * 1000); return (m % 10 !== 0 || agDes() === 3) ? (m / 1000).toFixed(3) : v.toFixed(2); }
        window.agDes = agDes; window.agFmtM = agFmtM; window.agSetDes = agSetDes; window.agFmtPresne = agFmtPresne;
        // Tvar pole [y, x] pro moduly, které dřív četly proj4 výsledek přes Math.abs(s[0]), Math.abs(s[1]).
        window.agMistniPole = function (lat, lng) { const m = agMistni(lat, lng); return [m.y, m.x]; };
        // Popisky os a výšky podle země ("Y"/"X"/"Bpv" v ČR).
        function agOsy() {
            try { if (window.AGSour) return AGSour.popisky(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agOsy'); }
            return { osaA: 'Y', osaB: 'X', system: 'S-JTSK', vyska: 'Bpv', krovak: true, zeme: 'CZ' };
        }
        window.agOsy = window.agOsy || agOsy;
        window.agSys = window.agSys || function () { return agOsy().krovak ? 'S-JTSK' : agOsy().system; };
        proj4.defs("EPSG:5514","+proj=krovak +lat_0=49.5 +lon_0=24.83333333333333 +alpha=30.28813972222222 +k=0.9999 +x_0=0 +y_0=0 +ellps=bessel +towgs84=570.8,85.7,462.8,4.998,1.587,5.261,3.56 +units=m +no_defs");
        const map = L.map('map', { maxZoom: 22, minZoom: 10, zoomSnap: 0, zoomDelta: 1, zoomControl: false, dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false });
        // SLABŠÍ TELEFON (js/slabsi-telefon.js, 15. 9. 2026 — plynulost 2. kolo, bod 06):
        // dlaždice se načítají až po dotažení posunu (updateWhenIdle — Leaflet to na
        // mobilu dělá sám, tady i pro případ desktopového UA), zásoba za okrajem jen
        // jedna řada (keepBuffer 1 místo 2) a přepočet výřezu nejvýš 2,5×/s. Během
        // posunu prstem se tak nedekódují obrázky, které stejně za chvíli zmizí.
        // Rozhoduje se při startu (lite je uložený příznak / paměť telefonu); změna
        // režimu v Nastavení platí od dalšího spuštění.
        const _liteTiles = (window.AGLite && AGLite.lite) ? { updateWhenIdle: true, keepBuffer: 1, updateInterval: 400 } : {};
        // DLAŽDICE PO VÝPADKU (v461): Leaflet je zkusí jednou; katastr i ortofoto zůstaly prázdné, dokud člověk
        // nepohnul mapou. Nepovedené se zkoušejí znovu po 8, 16… s (nejdéle 64 s) a hned po návratu signálu.
        // Musí stát PŘED vytvořením vrstev: platí jen pro ty, které vzniknou po něm.
        L.TileLayer.addInitHook(function () {
            const vr = this; let zle = [], t = null, n = 0;
            const znovu = () => {
                t = null; const k = zle; zle = [];
                k.forEach(e => { const d = vr._tiles && Object.keys(vr._tiles).some(x => vr._tiles[x].el === e.tile); if (d) try { e.tile.src = vr.getTileUrl(e.coords); } catch (x) { /* vrstva mezitím zmizela */ } });
            };
            vr.on('tileerror', e => { zle.push(e); if (zle.length > 200) zle.shift(); if (!t) t = setTimeout(znovu, Math.min(64000, 8000 * Math.pow(2, n++))); });
            vr.on('tileload', () => { n = 0; });
            vr.on('remove', () => { zle = []; clearTimeout(t); t = null; n = 0; });
            window.addEventListener('online', () => { if (zle.length) { clearTimeout(t); n = 0; t = setTimeout(znovu, 500); } });
        });
        // KLASICKÁ MAPA OSM JE PRYČ (15. 10. 2026, uživatel: „při zapínání mi tam problikne klasická
        // mapa… dej ji úplně pryč"). Podklad „osm" je jen prázdné místo, do kterého js/mapa-vektor.js
        // vloží vlastní mapu, jakmile se načte; do té doby je pod body barva země vlastní mapy (CSS).
        const osmLayer = L.layerGroup();
        // Podklady CUZK (overeno: WMS 1.3.0, EPSG:3857). Ortofoto = base, katastr KN = pruhledny overlay nad base.
        const ortofotoLayer = L.tileLayer.wms('https://ags.cuzk.gov.cz/arcgis1/services/ORTOFOTO/MapServer/WMSServer', Object.assign({ layers: '0', format: 'image/jpeg', version: '1.3.0', maxZoom: 22, zIndex: 1, attribution: '© ČÚZK' }, _liteTiles));
        const katastrLayer = L.tileLayer.wms('https://services.cuzk.cz/wms/wms.asp', Object.assign({ layers: 'KN', format: 'image/png', transparent: true, version: '1.3.0', maxZoom: 22, zIndex: 2, attribution: '© ČÚZK' }, _liteTiles));
        const baseLayers = { osm: osmLayer, ortofoto: ortofotoLayer };
        osmLayer.addTo(map);
        // VYCHOZI POHLED HNED PRI STARTU (oprava „bod vytvořený offline není vidět"):
        // bez setView nemá Leaflet střed/zoom a přidání značky do mapy VYHODÍ výjimku —
        // offline bez GPS fixu (uvnitř budovy) se pak body nevykreslily vůbec, dokud
        // nepřišla síťová poloha (data/wifi). Použijeme poslední známou polohu, jinak ČR.
        (function () {
            let p = null; try { p = JSON.parse(localStorage.getItem('arLastPos')); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agNumIn'); }
            if (p && isFinite(p.lat) && isFinite(p.lng)) map.setView([p.lat, p.lng], 17, { animate: false });
            else map.setView([49.8, 15.5], 7, { animate: false });
        })();
        const markersGroup = L.layerGroup().addTo(map);
        
        let projects;
        try { projects = JSON.parse(localStorage.getItem('arProjectsList')); } catch (e) { projects = null; } // poskozeny zapis nesmi shodit start
        if (!Array.isArray(projects) || !projects.length) projects = [{id:'default', name:'Výchozí zakázka'}];
        let activeProjectId = localStorage.getItem('arActiveProjectId') || 'default';
        if (!localStorage.getItem('arProjects_migrated')) {
            ['arFilters12', 'arRadiusMap', 'arRadiusAR', 'arOfflinePoints12', 'arCustomPoints12', 'arVisSettings12', 'arLines12', 'arHeadingOffset'].forEach(k => {
                let v = localStorage.getItem(k); if(v) localStorage.setItem('default_' + k, v);
            });
            localStorage.setItem('arProjects_migrated', 'true');
        }
        function getStoreKey(key) { return `${activeProjectId}_${key}`; }

        // ---- IndexedDB pro velka data (body): bez ~5MB limitu localStorage ----
        // Velka pole bodu drzime v IndexedDB; v pameti je synchronni cache (_idbMem),
        // aby getStoredData/setStoredData zustaly synchronni jako dosud.
        const IDB_KEYS = ['arOfflinePoints12', 'arCustomPoints12'];
        let _idb = null, _idbOk = false, _idbMem = {};
        // ⚠ v451 (29. 12. 2026) ČTENÍ, KTERÉ SELHALO, NENÍ PRÁZDNÁ ZAKÁZKA. Dřív obojí
        // vrátilo null: appka ukázala prázdnou zakázku a první uložený bod přepsal všechny
        // ostatní. Proto se výsledek rozlišuje ({ok, val}), zrušená transakce (plné úložiště,
        // iOS po uspání) se bere jako chyba a mrtvé spojení se otevře znovu.
        function _openIdb() {
            return new Promise((resolve) => {
                if (_idb) return resolve(_idb);
                let req; try { req = indexedDB.open('argeodet', 1); } catch (e) { return resolve(null); }
                const cas = setTimeout(() => resolve(null), 6000);   // iOS umí open() nechat viset navždy
                req.onupgradeneeded = () => { try { req.result.createObjectStore('kv'); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:onupgradeneeded'); } };
                req.onsuccess = () => {
                    clearTimeout(cas);
                    const d = req.result; _idb = d; _idbOk = true;
                    d.onclose = () => { if (_idb === d) _idb = null; };
                    d.onversionchange = () => { try { d.close(); } catch (e) { /* už zavřené */ } if (_idb === d) _idb = null; };
                    try { localStorage.setItem('agIdbJelo', '1'); } catch (e) { /* plno */ }
                    resolve(d);
                };
                req.onerror = () => { clearTimeout(cas); resolve(null); };
            });
        }
        function _idbOp2(mode, fn, znovu) {
            return _openIdb().then((db) => {
                if (!db) return { ok: false, val: null };
                let tx, r;
                try { tx = db.transaction('kv', mode); r = fn(tx.objectStore('kv')); }
                catch (e) {
                    try { if (tx) tx.abort(); } catch (e2) { /* už skončila */ }
                    if (_idb === db) _idb = null;                       // zavřené spojení: příště otevřít nové
                    return znovu ? { ok: false, val: null } : _idbOp2(mode, fn, true);
                }
                return new Promise((resolve) => {
                    tx.oncomplete = () => resolve({ ok: true, val: r ? r.result : null });
                    tx.onerror = tx.onabort = () => resolve({ ok: false, val: null });
                });
            });
        }
        function _idbOp(mode, fn) { return _idbOp2(mode, fn).then(v => v.ok ? v.val : null); }
        function _idbGet(fk) { return _idbOp('readonly', s => s.get(fk)); }
        function _idbSet(fk, v) { return _idbOp('readwrite', s => s.put(v, fk)); }
        function _idbDel(fk) { return _idbOp('readwrite', s => s.delete(fk)); }
        // Smazani vsech klicu s danym prefixem (napr. "<zakazka>_doc_") — pro uklid pri mazani zakazky.
        function _idbDelByPrefix(prefix) {
            return _idbOp('readwrite', s => {
                try {
                    const kr = s.getAllKeys();
                    kr.onsuccess = () => { (kr.result || []).forEach(k => { if (typeof k === 'string' && k.indexOf(prefix) === 0) { try { s.delete(k); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:onsuccess'); } } }); };
                } catch (e) {
                    try { const cur = s.openCursor(); cur.onsuccess = (ev) => { const c = ev.target.result; if (c) { if (typeof c.key === 'string' && c.key.indexOf(prefix) === 0) c.delete(); c.continue(); } }; } catch (e2) { window.AG && AG.swallow && AG.swallow(e2, 'logika:onsuccess'); }
                }
                return null;
            });
        }
        // Nacteni VSECH klicu s danym prefixem jednim pruchodem kurzorem.
        // Seznam bodu drive pro kazdy radek pustil vlastni _idbGet('doc_<id>') —
        // u 500 bodu to bylo 500 transakci pri kazdem prekresleni seznamu.
        function idbGetByPrefix(prefix) {
            return new Promise((resolve) => {
                _openIdb().then((db) => {
                    if (!db) return resolve({});
                    try {
                        const out = {};
                        const tx = db.transaction('kv', 'readonly');
                        const req = tx.objectStore('kv').openCursor();
                        req.onsuccess = (e) => {
                            const c = e.target.result; if (!c) return;
                            if (typeof c.key === 'string' && c.key.indexOf(prefix) === 0) out[c.key.slice(prefix.length)] = c.value;
                            c.continue();
                        };
                        tx.oncomplete = () => resolve(out);
                        tx.onerror = () => resolve(out);
                    } catch (e) { resolve({}); }
                });
            });
        }
        window.idbGetByPrefix = idbGetByPrefix;

        // Jednorazove varovani, kdyz zapis bodu do IndexedDB tise selze (kvota / iOS eviction / poskozena tx).
        // Bez tohohle vypadaly body ulozene (drzi je _idbMem cache), ale po reloadu byly PRYC.
        let _idbWriteWarned = false;
        function _warnStorageWriteFail(savedToFallback) {
            if (_idbWriteWarned) return; _idbWriteWarned = true;
            const msg = savedToFallback
                ? 'POZOR: databáze telefonu odmítla zápis bodů. Data jsou dočasně zachráněna v záložním úložišti a po restartu se vrátí, ale udělej co nejdřív zálohu (Nastavení → Záloha a údržba → Stáhnout zálohu) a uvolni místo v telefonu.'
                : 'POZOR: bod se nepodařilo trvale uložit (databáze telefonu odmítla zápis — nejspíš plné úložiště). Data se mohou po zavření aplikace ztratit.\n\nUvolni místo a udělej zálohu (Nastavení → Záloha a údržba → Stáhnout zálohu).';
            try { agInfo(msg); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:_warnStorageWriteFail'); }
        }
        // dump/restore celeho kv storu — pro zalohu vsech dat (zaloha.js)
        function idbDumpAll() {
            return new Promise((resolve) => {
                _openIdb().then((db) => {
                    if (!db) return resolve({});
                    try {
                        const out = {};
                        const tx = db.transaction('kv', 'readonly');
                        const req = tx.objectStore('kv').openCursor();
                        req.onsuccess = (e) => { const c = e.target.result; if (c) { out[c.key] = c.value; c.continue(); } };
                        tx.oncomplete = () => resolve(out);
                        tx.onerror = () => resolve(out);
                    } catch (e) { resolve({}); }
                });
            });
        }
        // vrací true, jen když se VŠECHNO zapsalo a jde přečíst zpátky (jinak transakce nezmění nic)
        function idbRestoreAll(obj) {
            if (!obj || typeof obj !== 'object') return Promise.resolve(true);
            const klice = Object.keys(obj);
            return _idbOp2('readwrite', store => {
                // OPRAVA: napred vycistit cely store, jinak stare klice (z puvodniho stavu)
                // prezijou a smichaji se s obnovenymi daty. Clear+put v JEDNE tx = atomicke.
                store.clear();
                klice.forEach(k => store.put(obj[k], k));
                return null;
            }).then(r => r.ok ? _idbOp2('readonly', s => s.getAllKeys()).then(q => q.ok && klice.every(k => q.val.indexOf(k) >= 0)) : false);
        }
        // ---- BODY ZAKÁZKY: SLOUČIT, NEPŘEPISOVAT (v451) ----------------------------------
        // Zakázka je v databázi jeden text se všemi body. Kdo ho uložil celý, přepsal i to, co
        // mezitím uložilo druhé okno appky, nebo co se předtím nepodařilo přečíst. Zápis proto
        // v TÉŽE transakci nejdřív přečte, co na disku je, a sloučí tři verze: co jsme znali
        // (základ), co máme teď (moje) a co je na disku. Když se disk od posledka nezměnil
        // (běžný stav), nic se neporovnává a zapíše se rovnou.
        const BODY_KEY = 'arCustomPoints12';
        const _naDisku = {};      // klíč -> text, který jsme na disku viděli naposledy
        const _nejdePrecist = {}; // klíč -> čtení selhalo, obsah disku neznáme
        const _cekaZapis = {}, _pise = {};
        let _bodyZakazka = null;  // které zakázce patří persistentCustomPoints v paměti
        function _jeBody(fk) { return fk.slice(-BODY_KEY.length - 1) === '_' + BODY_KEY; }
        function _poleBodu(t) { try { const a = typeof t === 'string' ? JSON.parse(t) : t; return Array.isArray(a) ? a.filter(p => p && typeof p === 'object') : null; } catch (e) { return null; } }
        function _klicBodu(p) { return p.id != null ? 'i' + p.id : 'n' + p.name + '|' + p.lat + '|' + p.lng; }
        // vrací { text, pridat: [body od jinud], zmenit: [body změněné jinde], ubrat: [klíče smazané jinde] }
        function _sloucBody(zakladT, mojeT, diskT) {
            const moje = _poleBodu(mojeT) || [], disk = _poleBodu(diskT);
            if (!disk) return { text: mojeT, pridat: [], zmenit: [], ubrat: [] };
            const Z = {}, D = {}, M = {};
            (_poleBodu(zakladT) || []).forEach(p => { Z[_klicBodu(p)] = JSON.stringify(p); });
            disk.forEach(p => { D[_klicBodu(p)] = p; });
            const out = [], pridat = [], zmenit = [], ubrat = [];
            moje.forEach(p => {
                const k = _klicBodu(p), d = D[k], z = Z[k], m = JSON.stringify(p); M[k] = 1;
                if (!d) { if (z !== undefined && z === m) { ubrat.push(k); return; } out.push(p); return; }   // smazáno jinde a já na něj nesáhl
                const ds = JSON.stringify(d);
                if (ds === m) { out.push(p); return; }
                const jinde = ds !== z, tady = m !== z;
                if (jinde && (!tady || (+d.mts || 0) > (+p.mts || 0))) { out.push(d); zmenit.push(d); } else out.push(p);
            });
            // na disku navíc: znal jsem ho = smazal jsem ho já; neznal = přidalo ho druhé okno
            disk.forEach(d => { const k = _klicBodu(d); if (!M[k] && !(k in Z)) { out.push(d); pridat.push(d); } });
            return { text: JSON.stringify(out), pridat, zmenit, ubrat };
        }
        // co přišlo odjinud, promítnout do paměti, mapy a seznamu
        function _prevezmiBody(fk, sl) {
            _idbMem[fk] = sl.text;
            if (_bodyZakazka == null || fk !== _bodyZakazka + '_' + BODY_KEY) return;
            if (!sl.pridat.length && !sl.zmenit.length && !sl.ubrat.length) return;
            const ven = (k) => { const i = arPoints.findIndex(p => p.cat === 'CUSTOM' && _klicBodu(p) === k); if (i >= 0) { const a = arPoints[i]; if (a.element) a.element.remove(); if (a.distElement) a.distElement.remove(); arPoints.splice(i, 1); } };
            sl.ubrat.forEach(k => { persistentCustomPoints = persistentCustomPoints.filter(p => _klicBodu(p) !== k); ven(k); });
            sl.zmenit.concat(sl.pridat).forEach(d => {
                const k = _klicBodu(d), i = persistentCustomPoints.findIndex(p => _klicBodu(p) === k);
                if (typeof d.lat !== 'number' || typeof d.lng !== 'number' || !isFinite(d.lat) || !isFinite(d.lng)) return;
                if (i >= 0) persistentCustomPoints[i] = d; else persistentCustomPoints.push(d);
                ven(k); arPoints.push({ ...d, hidden: false });
            });
            ['drawAllMarkersOnMap', 'initARMarkers', 'renderManageList', 'updateInfoPanel'].forEach(f => { try { if (typeof window[f] === 'function') window[f](); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:_prevezmiBody'); } });
        }
        let _kanalBodu = null;
        try { if (typeof BroadcastChannel === 'function') { _kanalBodu = new BroadcastChannel('ag-body'); _kanalBodu.onmessage = (e) => { if (e && e.data && e.data.fk) _srovnejSDiskem(e.data.fk); }; } } catch (e) { _kanalBodu = null; }
        // druhé okno zapsalo (nebo se appka vrátila z pozadí): přečíst disk a převzít rozdíl
        function _srovnejSDiskem(fk) {
            if (_bodyZakazka == null || fk !== _bodyZakazka + '_' + BODY_KEY || _pise[fk]) return Promise.resolve(false);
            return _idbOp2('readonly', s => s.get(fk)).then(r => {
                if (!r.ok || _pise[fk] || fk !== _bodyZakazka + '_' + BODY_KEY) return false;
                const bylo = !!_nejdePrecist[fk]; delete _nejdePrecist[fk];
                if (r.val == null || r.val === _naDisku[fk]) return true;
                const sl = _sloucBody(_naDisku[fk], JSON.stringify(persistentCustomPoints), r.val);
                _naDisku[fk] = r.val; _prevezmiBody(fk, sl);
                if (bylo) { try { quickToast(_lgT('Body jsou načtené.')); } catch (e) { /* start */ } }
                return true;
            });
        }
        document.addEventListener('visibilitychange', () => { if (!document.hidden && _bodyZakazka != null) _srovnejSDiskem(_bodyZakazka + '_' + BODY_KEY); });
        // seznam zakázek a spojnice jsou v localStorage: změnu z druhého okna převzít hned
        window.addEventListener('storage', (e) => {
            try {
                if (e.key === 'arProjectsList' && e.newValue) { const l = JSON.parse(e.newValue); if (Array.isArray(l) && l.length) { projects = l; if (typeof renderProjectSelect === 'function') renderProjectSelect(); } }
                else if (e.key === getStoreKey('arLines12') && _bodyZakazka === activeProjectId) { loadLines(); if (typeof drawAllMarkersOnMap === 'function') drawAllMarkersOnMap(); }
            } catch (err) { window.AG && AG.swallow && AG.swallow(err, 'logika:storage'); }
        });
        function _zapisBody(fk, val) {
            _cekaZapis[fk] = val;
            if (_pise[fk]) return;          // rozepsaný zápis si vezme nejnovější verzi sám
            _pise[fk] = true;
            const krok = (pokus) => {
                const v = _cekaZapis[fk], zaklad = _naDisku[fk]; delete _cekaZapis[fk];
                let sl = null;
                _idbOp2('readwrite', s => {
                    const g = s.get(fk);
                    g.onsuccess = () => {
                        const disk = g.result;
                        sl = (disk == null || disk === zaklad || disk === v) ? { text: v, pridat: [], zmenit: [], ubrat: [] } : _sloucBody(zaklad, v, disk);
                        s.put(sl.text, fk);
                    };
                    return g;
                }).then(r => {
                    if (r.ok && sl) {
                        _naDisku[fk] = sl.text; delete _nejdePrecist[fk];
                        try { localStorage.removeItem(fk); localStorage.removeItem(fk + '_znam'); } catch (e) { /* nic */ }
                        if (_cekaZapis[fk] !== undefined) { if (sl.text !== v) _cekaZapis[fk] = _sloucBody(v, _cekaZapis[fk], sl.text).text; }
                        if (sl.text !== v) _prevezmiBody(fk, sl);
                        try { if (_kanalBodu) _kanalBodu.postMessage({ fk }); } catch (e) { /* zavřený kanál */ }
                        if (_cekaZapis[fk] !== undefined) return krok(0);
                        _pise[fk] = false;
                        return;
                    }
                    const nejnovejsi = _cekaZapis[fk] !== undefined ? _cekaZapis[fk] : v; _cekaZapis[fk] = nejnovejsi;
                    if (pokus < 2) { setTimeout(() => krok(pokus + 1), pokus ? 1200 : 300); return; }
                    delete _cekaZapis[fk]; _pise[fk] = false;
                    // ZÁCHRANA: k bodům i seznam těch, které jsme znali — při startu se pozná, co jsem smazal já
                    let saved = false;
                    try {
                        localStorage.setItem(fk, nejnovejsi); saved = true;
                        localStorage.setItem(fk + '_znam', JSON.stringify((_poleBodu(_naDisku[fk]) || []).map(p => ({ id: p.id, name: p.name, lat: p.lat, lng: p.lng }))));
                    } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:_zapisBody'); }
                    if (!_nejdePrecist[fk] || !saved) _warnStorageWriteFail(saved);
                });
            };
            krok(0);
        }
        // Smí se z paměti usuzovat, co v zakázce JE a co NENÍ? (synchronizace, záloha do účtu)
        window.agBodyNacteny = () => _bodyZakazka === activeProjectId && !_nejdePrecist[activeProjectId + '_' + BODY_KEY];

        // nahydruje velka data aktivni zakazky do synchronni cache (+ jednorazova migrace z localStorage)
        async function hydrateActiveProject() {
            const pid = activeProjectId;
            for (const key of IDB_KEYS) {
                const fk = `${pid}_${key}`, body = key === BODY_KEY;
                let r = await _idbOp2('readonly', s => s.get(fk));
                for (let i = 0; !r.ok && _idb && i < 2; i++) { await new Promise(z => setTimeout(z, 200 + i * 500)); r = await _idbOp2('readonly', s => s.get(fk)); }
                const ls = localStorage.getItem(fk);
                if (!r.ok) {
                    if (ls != null) _idbMem[fk] = ls; else delete _idbMem[fk];
                    delete _naDisku[fk];
                    if (body && localStorage.getItem('agIdbJelo')) { _nejdePrecist[fk] = 1; _hlidejNacteni(fk, 0); }
                    continue;
                }
                let val = r.val; delete _nejdePrecist[fk];
                if (ls != null) {
                    // v localStorage leží poslední verze, kterou databáze nevzala → sloučit, ne zahodit
                    if (body && val != null) val = _sloucBody(localStorage.getItem(fk + '_znam'), ls, val).text;
                    else if (val == null) val = ls;
                    if (await _idbSet(fk, val) != null) { try { localStorage.removeItem(fk); localStorage.removeItem(fk + '_znam'); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:hydrateActiveProject'); } }
                }
                if (val != null) _idbMem[fk] = val; else delete _idbMem[fk];
                if (body) { if (val != null) _naDisku[fk] = val; else delete _naDisku[fk]; }
            }
        }
        // Čtení selhalo i napotřetí: říct to a zkoušet dál. Nic se nepřepíše (zápis disk napřed přečte).
        function _hlidejNacteni(fk, n) {
            if (n === 0) { setTimeout(() => { try { if (_nejdePrecist[fk]) agInfo(_lgT('Body téhle zakázky se teď nedají načíst z paměti telefonu. Nic se nesmazalo a appka to zkouší dál.') + '\n\n' + _lgT('Když se do minuty neukážou, appku úplně zavři a znovu otevři.')); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:_hlidejNacteni'); } }, 1500); }
            setTimeout(() => {
                if (!_nejdePrecist[fk]) return;
                const dal = () => { if (_nejdePrecist[fk] && n < 20) _hlidejNacteni(fk, n + 1); };
                _srovnejSDiskem(fk).then(dal, dal);
            }, n < 3 ? 2000 : 8000);
        }
        function getStoredData(key) {
            const fk = getStoreKey(key);
            if (IDB_KEYS.indexOf(key) >= 0) return (fk in _idbMem) ? _idbMem[fk] : localStorage.getItem(fk);
            return localStorage.getItem(fk);
        }
        let _quotaWarned = false;
        function setStoredData(key, val) {
            if (window._agObnovuje) return true;      // běží obnova zálohy (js/zaloha.js): stav z paměti je už starý
            const fk = getStoreKey(key);
            if (IDB_KEYS.indexOf(key) >= 0) {
                if (key === BODY_KEY) {
                    // ⚠ v451: během přepínání zakázky už je aktivní nová, ale v paměti jsou ještě body
                    // té staré. Zápis v tu chvíli přepsal cizí zakázku. Body patří té, ze které přišly.
                    const cil = (_bodyZakazka == null ? activeProjectId : _bodyZakazka) + '_' + BODY_KEY;
                    _idbMem[cil] = val;
                    if (_idbOk) { _zapisBody(cil, val); return true; }
                    if (cil !== fk) { try { localStorage.setItem(cil, val); return true; } catch (e) { return false; } }
                } else {
                    // úřední body se dají stáhnout znovu: stačí jedno opakování a záchrana
                    _idbMem[fk] = val;
                    if (_idbOk) {
                        const tryWrite = (attempt) => _idbSet(fk, val).then(res => {
                            if (res != null) { try { localStorage.removeItem(fk); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:tryWrite'); } return; }
                            if (attempt < 1) setTimeout(() => { if (_idbMem[fk] === val) tryWrite(attempt + 1); }, 500);
                        });
                        tryWrite(0);
                        return true;
                    }
                }
            }
            try { localStorage.setItem(fk, val); return true; }
            catch (e) {
                if (!_quotaWarned) { _quotaWarned = true; agInfo('Úložiště telefonu je plné — data se neuložila. Uvolni místo (smaž starou zakázku nebo stáhnuté offline okolí v Nastavení).'); }
                return false;
            }
        }
        function removeStoredData(key) {
            const fk = getStoreKey(key);
            if (IDB_KEYS.indexOf(key) >= 0) { delete _idbMem[fk]; if (_idbOk) _idbDel(fk); }
            localStorage.removeItem(fk);
        }

        // BATERIE: vychozi zobrazeni je Mapa (kamera uspana), ne „Dělené" — to drzelo zivou
        // kameru i mapu naraz. Posledni pouzity rezim prepise loadProjectSettings z localStorage.
        let appStarted = false, viewMode = 'map', searchQuery = '', cameraStarted = false, currentVideoStream = null;
        // DOSAH BODŮ (14. 9. 2026): 300 m v mapě (dřív 1000) a 100 m v AR (dřív 150).
        // Kilometrový okruh z ČÚZK = stovky značek a slabší telefon se sekal; kdo chce
        // vidět dál, posune táhla v Nastavení (Data / AR & přesnost).
        let mapRadius = 300, arRadius = 100;
        let userLat = null, userLng = null, userAlt = null, userMarker = null, lastFetchLat = null, lastFetchLng = null, lastCenterLat = null, lastCenterLng = null;
        let _lastAutoFetchTs = 0;   // kdy naposled dosahlo automatickeho (pri chuzi) stahovani z CUZK
        let currentHeading = 0, currentGpsAccuracy = 0, accuracyCircle = null, magneticDeclination = 0;
        let smoothedHeading = null, gpsCourse = null, gpsSpeed = 0, headingCorrection = 0, userHeadingOffset = 0;
        function quickToast(msg) {
            let t = document.getElementById('quick-toast');
            if (!t) { t = document.createElement('div'); t.id = 'quick-toast'; t.style.cssText = 'position:fixed; left:50%; top:calc(env(safe-area-inset-top,0px) + 70px); transform:translateX(-50%); z-index:1000002; background:rgba(20,24,30,0.92); color:#fff; padding:10px 16px; border-radius:10px; font-size:calc(14px * var(--ag-font-scale, 1)); border:1px solid rgba(255,255,255,0.15); pointer-events:none; transition:opacity 0.3s; max-width:80vw; text-align:center;'; document.body.appendChild(t); }
            t.innerText = msg; t.style.opacity = '1'; clearTimeout(t._timer);
            t._timer = setTimeout(() => { t.style.opacity = '0'; }, 2600);
        }
        // Kratka haptika (ulozeni bodu, potvrzeni akce). Jediny spolecny vstup pro vibrace,
        // respektuje visSettings.vibrationEnabled (default zapnuto; iOS Safari vibrace neumi — tise nic).
        // ---- CISLA Z FORMULARU: desetinna CARKA -----------------------------------
        // Ceska klavesnice pise "596956,46". <input type="number"> ale podle specifikace
        // drzi jen tecku: Chrome/Firefox carku samy prepisou, Safari (a tedy iPhone v PWA)
        // NE — pole je "badInput" a .value vrati PRAZDNY retezec. Uzivatel videl v poli
        // "596956,46" a appka mu napsala "Vyplnte souradnice!". Proto jsou pole, do kterych
        // se pisou merene hodnoty, prepnute na type="text" inputmode="decimal" (ciselna
        // klavesnice vyjede stejne, obsah nikdo nezahazuje) a VSECHNA cisla chodi tudy.
        //
        // SAMO agNum() ZDE UZ NENI: bydli v js/vstupy.js a je JEDNO pro celou appku.
        // Krátce tu byly definice dve (kazda z jedne souzezne vetve) a protoze logika.js
        // se nacita POZDEJI, prepsala tu spravnou svou vlastni — ta ale neumela cist pole
        // podle ID a pri chybe vracela null misto NaN. `isNaN(null)` je FALSE, takze
        // necitelna souradnice prosla kontrolou v saveCustomPoint az do proj4.
        // Cte se tedy VZDY pres agNumIn() vyse; kdyz je vstupy.js odpojeny, ma vlastni
        // fallback (taky s NaN).

        // ---- HLEDANI BODU: jeden filtr pro mapu, AR i seznamy --------------------
        // Driv byl `pt.name.toLowerCase().includes(q)` zkopirovany na 8 mistech:
        // nehledal v KODU bodu (pozdejsi funkce) a "sachta" nenaslo "sachta" s hackem.
        // agFold = male pismeno bez diakritiky. Vysledek se cachuje ve WeakMap, aby se
        // normalize() nevolal 60x za sekundu na kazdy bod v renderAR — a hlavne aby se
        // do bodu nezapisovaly pomocne vlastnosti (body se ukladaji pres JSON.stringify).
        // Pojistka pro pripad, ze normalize('NFD') neni k dispozici (starsi WebView,
        // engine bez ICU) — tam by se diakritika tise NEsundala a hledani by prestalo
        // byt slepe k hackum, aniz by to cokoli ohlasilo. Tabulka je levna a jista.
        var _AG_DIA = { '\u00e1': 'a', '\u010d': 'c', '\u010f': 'd', '\u00e9': 'e', '\u011b': 'e',
                        '\u00ed': 'i', '\u0148': 'n', '\u00f3': 'o', '\u0159': 'r', '\u0161': 's',
                        '\u0165': 't', '\u00fa': 'u', '\u016f': 'u', '\u00fd': 'y', '\u017e': 'z' };
        function agFold(s) {
            s = String(s == null ? '' : s).toLowerCase();
            try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agFold'); }
            return s.replace(/[\u00e1\u010d\u010f\u00e9\u011b\u00ed\u0148\u00f3\u0159\u0161\u0165\u00fa\u016f\u00fd\u017e]/g,
                             function (c) { return _AG_DIA[c] || c; });
        }
        window.agFold = agFold;
        var _agFoldCache = (typeof WeakMap === 'function') ? new WeakMap() : null;
        var _agQRaw = null, _agQFold = '';
        function agMatchQuery(pt, q) {
            if (!q) return true;
            if (q !== _agQRaw) { _agQRaw = q; _agQFold = agFold(q); }
            if (!_agQFold) return true;
            if (!pt) return false;
            var src = (pt.name || '') + '\u0000' + (pt.kod || '');
            var c = _agFoldCache && _agFoldCache.get(pt);
            if (!c || c.src !== src) {
                c = { src: src, idx: agFold(pt.name || '') + ' ' + agFold(pt.kod || '') };
                if (_agFoldCache) _agFoldCache.set(pt, c);
            }
            return c.idx.indexOf(_agQFold) >= 0;
        }
        window.agMatchQuery = agMatchQuery;

        function agVibe(pattern) { try { if (visSettings.vibrationEnabled !== false && navigator.vibrate) navigator.vibrate(pattern || 30); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agVibe'); } }
        window.agVibe = agVibe;
        // ---- SERIE CISLOVANI BODU (per zakazka): z posledniho ulozeneho nazvu "PREFIX123"
        // si zapamatujeme prefix+cislo a pri dalsim novem bodu predvyplnime nasledujici.
        // Zadne UI navic: kdo cisluje, dostane dalsi cislo; kdo pojmenovava slovy, tomu se nic nevnucuje.
        function _serieLoad() { try { const s = JSON.parse(getStoredData('agPointSerie') || 'null'); return (s && typeof s.prefix === 'string' && isFinite(s.next)) ? s : null; } catch (e) { return null; } }
        function _serieSaveFromName(name) {
            const m = /^(.*?)(\d{1,9})$/.exec(String(name || '').trim());
            if (!m) { removeStoredData('agPointSerie'); return; }
            // delku cisla drzime kvuli nulam na zacatku ("001" -> "002")
            try { setStoredData('agPointSerie', JSON.stringify({ prefix: m[1], next: parseInt(m[2], 10) + 1, pad: m[2].length })); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:_serieSaveFromName'); }
        }
        // Dalsi volny nazev v serii — preskakuje uz existujici (import mohl cislo obsadit)
        function agNextSerieName() {
            const s = _serieLoad(); if (!s) return '';
            let n = s.next;
            for (let i = 0; i < 500; i++) {
                const cand = s.prefix + String(n).padStart(s.pad || 0, '0');
                if (!persistentCustomPoints.some(p => p.name === cand)) return cand;
                n++;
            }
            return '';
        }
        window.agNextSerieName = agNextSerieName;
        // ---- KODY BODU: historie naposledy pouzitych kodu (spolecna pres zakazky) + vychozi nabidka
        const AG_KOD_DEFAULTS = ['obruba', 'hrana asfaltu', 'šachta', 'vpusť', 'sloup', 'plot', 'roh budovy', 'strom'];
        function agKodHistory() {
            let h = [];
            try { h = JSON.parse(localStorage.getItem('agKodHistory') || '[]'); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agKodHistory'); }
            if (!Array.isArray(h)) h = [];
            AG_KOD_DEFAULTS.forEach(k => { if (h.indexOf(k) < 0) h.push(k); });
            // kódovník z kanceláře má přednost (jeho kódy kancelář umí nakreslit)
            const kv = agKodovnik().map(x => x.kod);
            if (kv.length) h = kv.concat(h.filter(k => kv.indexOf(k) < 0 && AG_KOD_DEFAULTS.indexOf(k) < 0));
            return h.slice(0, kv.length ? Math.max(12, kv.length) : 12);
        }
        // KÓDOVÁNÍ PRO KRESBU V KANCELÁŘI (Kontrola výkresu → CAD, kresba z kódů):
        // stejný kód = body se spojí do linie v pořadí měření; přípona /Z začne novou linii,
        // /K ji ukončí, /U ji uzavře (budova). Do historie se pamatuje kód BEZ přípony.
        function agKodZaklad(kod) { return String(kod || '').trim().replace(/\/[ZKUzku]$/, '').trim(); }
        window.agKodZaklad = agKodZaklad;
        // kódovník z kanceláře (CSV „kod;popis;druh;…" z Kontroly výkresu) — kódy jdou do nabídky jako první
        function agKodovnik() {
            try { var k = JSON.parse(localStorage.getItem('agKodovnik') || '[]'); return Array.isArray(k) ? k : []; } catch (e) { return []; }
        }
        function agKodovnikZTextu(text) {
            var out = [], videno = {};
            String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).forEach(function (r, i) {
                var c = r.split(r.indexOf(';') >= 0 ? ';' : ',').map(function (x) { return x.trim().replace(/^"|"$/g, ''); });
                var kod = c[0] || '';
                if (!kod || (i === 0 && /^k[oó]d$/i.test(kod)) || videno[kod.toUpperCase()]) return;
                videno[kod.toUpperCase()] = 1;
                out.push({ kod: kod.slice(0, 60), popis: (c[1] || '').slice(0, 80), druh: (c[2] || '').toLowerCase() });
            });
            return out;
        }
        window.agKodovnik = agKodovnik; window.agKodovnikZTextu = agKodovnikZTextu;
        function agKodRemember(kod) {
            kod = agKodZaklad(kod);
            if (!kod) return;
            try {
                let h = []; try { h = JSON.parse(localStorage.getItem('agKodHistory') || '[]'); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agKodRemember'); }
                if (!Array.isArray(h)) h = [];
                h = [kod].concat(h.filter(k => k !== kod)).slice(0, 12);
                localStorage.setItem('agKodHistory', JSON.stringify(h));
            } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agKodRemember'); }
        }
        window.agKodHistory = agKodHistory; window.agKodRemember = agKodRemember;
        // priprava formulare na DALSI bod serie („Uložit a další"): nove cislo, prazdne souradnice
        function agPrepNextPoint() {
            const nm = document.getElementById('custom-name');
            if (nm) { nm.value = agNextSerieName(); if (nm.value) { nm.dataset.agAutofill = '1'; nm.addEventListener('input', function () { delete nm.dataset.agAutofill; }, { once: true }); } }
            ['custom-y', 'custom-x', 'custom-z'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
            // kód zůstane (další bod téže linie), jen bez přípony /Z /K /U — ta platí pro jeden bod
            { const kd = document.getElementById('custom-kod'); if (kd && kd.value) { kd.value = agKodZaklad(kd.value); try { if (window.agRenderKodRidici) agRenderKodRidici(); } catch (e) { self.AG && AG.swallow(e, 'logika:516'); } } }
            const _n = document.getElementById('custom-acc-note'); if (_n) _n.style.display = 'none';
            pendingPointAccuracy = null; window._agPointOrigin = null;
            try { if (typeof resetNewPointExtras === 'function') resetNewPointExtras(null); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agPrepNextPoint'); }
            // další bod = zase průměr GPS sám (R1) — i když u předchozího bodu uživatel Y/X přepsal rukou
            try { agAutoGpsStart(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agPrepNextPoint:auto'); }
        }
        let gpsSamples = [], gpsAvgResult = null, _gpsJump = 0;
        let arPoints = [], persistentCustomPoints = [], hideBtnLogic = null, editingCustomPointId = null, highlightedPointId = null, activePointIdForModal = null;
        let compassUnit = 'deg'; let compassZeroOffset = 0;
        let measA = null, measB = null, pendingPointAccuracy = null, mapAddMode = false;
        let wakeLock = null;
        let pointLines = []; let connectFirstPt = null; let areaVertices = [];
        let connectMode = false, areaMode = false;
        let filters = { tb: true, zhb: true, pbpp: true, nivel: true, custom: true };

        let visSettings = { maxARPoints: 60, arVerticalOffset: 0, markerScale: 1.0, markerOpacity: 100, colTb: '#8b5cf6', colZhb: '#0ea5e9', colPbpp: '#3b82f6', colNivel: '#ef4444', colCustom: '#34d399', arrowScale: 1.0, arrowOpacity: 90, arrowShape: '1', colArrow: '#34d399', panelOpacity: 85, menuScale: 1.0, hudTop: 55, hudSide: 15, wakeLockEnabled: true, vibrationEnabled: true, outdoorMode: false, leftHand: false, anim: 'auto', dockArc: 13, katastrSource: 'mapycz', baseLayer: 'osm', showKatastr: false, headingSmoothing: 75, autoCompassCorrection: false, tiltCompensation: true, fovH: 90, fovV: 75, eyeHeight: 1.6 };
        
        // Stazene uredni body ziji jen v pameti (initFetch je pridava, neubira) -> pred prepnutim
        // zakazky je ulozime, at se neztrati. Jen kdyz nejake jsou (neprepiseme ulozena data prazdnem).
        function _persistOfficialPoints() { try { if (arPoints.some(p => p.cat !== 'CUSTOM')) setStoredData('arOfflinePoints12', JSON.stringify(arPoints.filter(p => p.cat !== 'CUSTOM'))); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:_persistOfficialPoints'); } }
        // ⚠ Čtlo to #w-project-select z úvodní obrazovky, ta je od 31. 8. 2026 zrušená
        // (viz komentář v index.html). Přepínač zakázek je v Nastavení → Data. Bez téhle
        // pojistky by funkce spadla na `.value` z null — volá ji ještě js/pokracovat.js
        // jako záložní cestu, když není k dispozici changeProjectFromSettings().
        function changeProject() {
            const sel = document.getElementById('s-project-select') || document.getElementById('w-project-select');
            if (!sel || !sel.value) return;
            _persistOfficialPoints(); activeProjectId = sel.value; localStorage.setItem('arActiveProjectId', activeProjectId); hydrateActiveProject().then(loadProjectSettings);
        }
        function createNewProject() {
            const create = (name) => { if(!name) return; _persistOfficialPoints(); let id = 'proj_' + Date.now(); projects.push({id: id, name: name}); localStorage.setItem('arProjectsList', JSON.stringify(projects)); activeProjectId = id; localStorage.setItem('arActiveProjectId', activeProjectId); renderProjectSelect(); hydrateActiveProject().then(loadProjectSettings); };
            // in-app dialog místo nativního prompt() (vzhledem i chováním ladí se zbytkem appky)
            if (window.agPrompt) window.agPrompt({ title: 'Nová zakázka', message: 'Pojmenuj zakázku (lokalita / parcela / zakázkové číslo).', placeholder: 'Např. Pole u lesa 123/4', okText: 'Vytvořit' }).then(create);
            else create(prompt("Název nové zakázky:"));
        }
        function deleteProject() {
            if(projects.length <= 1) return agInfo("Nelze smazat poslední zakázku.");
            // ⚠ #4: POTVRZENI MUSI ZUSTAT SYNCHRONNI (nativni confirm). js/undo.js i
            // js/kos.js tuhle funkci obaluji a porovnavaji stav TESNE pred a po volani —
            // asynchronni dialog by jim vratil "nic se nezmenilo", takze by se neukazalo
            // "Vratit zpet" a do kose by nepadlo NIC. In-app dialog dodava js/vylepseni.js
            // tim, ze window.confirm docasne podstrci `true` (tam je i hezci text);
            // tenhle retezec je zaloha pro pripad, ze je vrstva vylepseni vypnuta.
            // Text rika naplno, co se z kose vrati a co uz ne — slib "30 dni v kosi"
            // na fotky, hlasovky ani podlozene plany NEPLATI (leží ve vlastnich
            // databazich, ktere kos neumi zachytit).
            if(!confirm(_lgT("Opravdu smazat aktuální zakázku?") + "\n\n" + _lgT("Z koše půjde 30 dní vrátit body, spojnice, zápisníky a nastavení zakázky.") + "\n" + _lgT("NENÁVRATNĚ se smažou fotky u bodů, hlasovky a podložené plány — pokud je potřebuješ, nejdřív si stáhni zálohu (Nastavení → Záloha a údržba)."))) return;
            const pid = activeProjectId;
            // UKLID PODLE PREFIXU, ne rucnim vyctem: VSECHNA per-zakazkova data zacinaji
            // `${pid}_` (getStoreKey). Rucni seznam klicu tu zastaraval — ~13 klicu modulu
            // (vytycovaci checklist, Helmert, epochy, zapisniky, vrstvy...) zustavalo po
            // smazani zakazky navzdy jako sirotci. Prefix smete i vsechny budouci klice.
            _idbDelByPrefix(pid + "_");
            // ⚠ #13: VYCISTIT I SYNCHRONNI CACHE _idbMem. js/undo.js pri "Vratit zpet"
            // zapisuje jen klice, ktere se proti snimku LISI (`if (_idbMem[k] === s.mem[k]) return`).
            // Kdyz tu po smazani zustane klic `<zakazka>_arCustomPoints12` se starou
            // hodnotou, porovnani vyjde na rovnost, zapis do IndexedDB se preskoci a
            // obnova je jen zdanliva: v bezici appce jsou body zpatky, po restartu pryc.
            try { Object.keys(_idbMem).forEach(k => { if (k.indexOf(pid + "_") === 0) delete _idbMem[k]; }); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:deleteProject'); }
            try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.indexOf(pid + "_") === 0) localStorage.removeItem(k); } } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:deleteProject'); }
            // Moduly s VLASTNI IndexedDB (fotky vytyceni, rastr podkladu...) si uklidi samy.
            // Zurnal (argeodet-journal) se ZAMERNE nemaze — auditni stopa prezije i zakazku.
            try { document.dispatchEvent(new CustomEvent('ag:project-deleted', { detail: { id: pid } })); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:deleteProject'); }
            projects = projects.filter(p => p.id !== pid);
            localStorage.setItem('arProjectsList', JSON.stringify(projects));
            activeProjectId = projects[0].id; localStorage.setItem('arActiveProjectId', activeProjectId);
            renderProjectSelect(); hydrateActiveProject().then(loadProjectSettings);
        }

        function loadProjectSettings() {
            let f = getStoredData('arFilters12'); try { filters = f ? JSON.parse(f) : null; } catch (e) { filters = null; } if (!filters || typeof filters !== 'object') filters = { tb: true, zhb: true, pbpp: true, nivel: true, custom: true };
            let m = getStoredData('arRadiusMap'); if(m) mapRadius = parseInt(m); else mapRadius = 300;
            let a = getStoredData('arRadiusAR'); if(a) arRadius = parseInt(a); else arRadius = 100;
            // JEDNORÁZOVÝ PŘECHOD NA MENŠÍ DOSAH (14. 9. 2026): každé uložení Nastavení
            // zapisuje obě táhla, takže skoro každý má uložených 1000/150 — přesně staré
            // výchozí hodnoty, které si nikdo nevolil. Ty se jednou srovnají na nové
            // výchozí; kdo si dosah nastavil na cokoli jiného, tomu se nesahá.
            if (!getStoredData('arDosah315')) {
                if (mapRadius === 1000) { mapRadius = 300; setStoredData('arRadiusMap', 300); }
                if (arRadius === 150) { arRadius = 100; setStoredData('arRadiusAR', 100); }
                setStoredData('arDosah315', '1');
            }
            let vs = getStoredData('arVisSettings12'); if(vs) { try { var _vs = JSON.parse(vs); if (_vs && typeof _vs === 'object') visSettings = Object.assign(visSettings, _vs); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:loadProjectSettings'); } }
            if (typeof _severV2 !== 'undefined') _severV2 = false; let ho = getStoredData('arHeadingOffset'); userHeadingOffset = ho ? (parseFloat(ho) || 0) : 0;

            arPoints.forEach(p => { if(p.element) p.element.remove(); }); arPoints = []; persistentCustomPoints = [];
            let off = getStoredData('arOfflinePoints12'); if(off) { try { var _off = JSON.parse(off); if (Array.isArray(_off)) _off.forEach(p => { if (!p || typeof p.lat !== 'number' || typeof p.lng !== 'number' || !isFinite(p.lat) || !isFinite(p.lng)) return; p.element=null; p.distElement=null; p.ringElement=null; p.bestAccuracy=null; p.hidden=false; agCuzkMigrujBod(p); arPoints.push(p); }); }catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:loadProjectSettings'); } }
            let cust = getStoredData('arCustomPoints12'); if(cust) { try { var _cust = JSON.parse(cust); if (Array.isArray(_cust)) persistentCustomPoints = _cust.filter(p => {
                // v455: souřadnice uložené jako text se převedou — dřív bod potichu zmizel a další uložení ho smazalo
                if (!p || typeof p !== 'object') return false;
                ['lat', 'lng', 'vyska'].forEach(k => { if (typeof p[k] === 'string' && p[k].trim() !== '' && isFinite(+p[k])) p[k] = +p[k]; });
                if (!isFinite(p.lat) || !isFinite(p.lng) || typeof p.lat !== 'number' || typeof p.lng !== 'number') return false;
                if (!p.id) p.id = 'cp_' + Date.now() + '_' + Math.round(Math.random() * 1e6);   // bez id nešel smazat ani upravit
                return true;
            }); } catch (e) {
                // nečitelný záznam nepřepsat: kopie zůstane stranou pro případnou ruční záchranu
                try { localStorage.setItem('agPoskozeneBody_v1', cust); } catch (e2) { /* plno */ }
                window.AG && AG.swallow && AG.swallow(e, 'logika:loadProjectSettings');
            } }
            _bodyZakazka = activeProjectId;   // od teď paměť patří téhle zakázce
            loadLines();
            // OPRAVA: vlastni body musi po startu i do arPoints (AR + mapa), ne jen do seznamu spravy
            persistentCustomPoints.forEach(pt => arPoints.push({...pt, hidden: false}));

            document.getElementById('w-map-radius-slider').value = mapRadius; document.getElementById('w-map-radius-val').innerText = mapRadius;
            document.getElementById('w-ar-radius-slider').value = arRadius; document.getElementById('w-ar-radius-val').innerText = arRadius;
            document.getElementById('w-f-tb').checked = filters.tb; document.getElementById('w-f-zhb').checked = filters.zhb; document.getElementById('w-f-pbpp').checked = filters.pbpp; document.getElementById('w-f-nivel').checked = filters.nivel; document.getElementById('w-f-custom').checked = filters.custom;
            // BATERIE: predvybrat POSLEDNI pouzity rezim zobrazeni misto natvrdo „Dělené".
            // Dělené = ziva kamera A mapa naraz, tedy nejdrazsi kombinace; kdo jede v Mapě,
            // musel si ji driv prepinat po kazdem startu znovu. Ulozeno mimo zakazky
            // (localStorage 'agViewMode'), protoze je to volba zarizeni, ne projektu.
            try {
                var _vm = localStorage.getItem('agViewMode');
                if (_vm === 'both' || _vm === 'map' || _vm === 'ar') {
                    viewMode = _vm;
                    var _vr = document.getElementsByName('w-view');
                    for (var _i = 0; _i < _vr.length; _i++) _vr[_i].checked = (_vr[_i].value === _vm);
                }
            } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:loadProjectSettings'); }

            applyVisualSettings();
            if(appStarted) { drawAllMarkersOnMap(); initARMarkers(); if(userLat && userLng) initFetch(userLat, userLng); }
        }

        window.addEventListener('DOMContentLoaded', () => { renderProjectSelect(); hydrateActiveProject().then(loadProjectSettings); });

        // Zamítnutý wake lock (NotAllowedError: stránka na pozadí, úsporný režim, nízká
        // baterie, iOS bez povolení) je BĚŽNÝ stav, ne chyba — displej prostě zhasne
        // jako obvykle. Do 13. 9. 2026 se zapisoval do Protokolu chyb a v hlášeních od
        // lidí strašil jako „Wake Lock permission request denied".
        async function requestWakeLock() { if ('wakeLock' in navigator && visSettings.wakeLockEnabled) { try { wakeLock = await navigator.wakeLock.request('screen'); } catch (err) { if (!(err && err.name === 'NotAllowedError')) { window.AG && AG.swallow && AG.swallow(err, 'logika:requestWakeLock'); } } } }
        document.addEventListener('visibilitychange', () => { if (wakeLock !== null && document.visibilityState === 'visible' && visSettings.wakeLockEnabled) { requestWakeLock(); } });
        // BATERIE: displej je největší spotřebič a wake lock se dřív NIKDY neuvolnil —
        // zapomenutý telefon v kapse svítil, dokud nedošla baterie. Politiku (kdy pustit,
        // kdy zase vzít) drží js/power-save.js; tady je jen bezpečné uvolnění/obnova.
        // Měřicí moduly (brutální GPS, DGPS…) si drží VLASTNÍ wake lock, takže uvolnění
        // tohoto jim měření nepřeruší — displej zůstane rozsvícený po dobu měření.
        function releaseWakeLock() { try { if (wakeLock) { wakeLock.release(); } } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:releaseWakeLock'); } wakeLock = null; }
        window.agRequestWakeLock = requestWakeLock;
        window.agReleaseWakeLock = releaseWakeLock;
        window.agWakeLockHeld = function () { return wakeLock !== null; };

        function setMeasurePoint(type) { if (!userLat || !userLng) return agInfo("Hledám GPS polohu. Počkej chvíli…"); const pt = { lat: userLat, lng: userLng, alt: userAlt }; let altStr = "Výška: nedostupná"; if (pt.alt !== null) { let bpv = pt.alt - getGeoidUndulation(pt.lat, pt.lng); altStr = _lgT('Výška ({sys}): {z} m', { sys: agOsy().vyska, z: bpv.toFixed(1) }); } let sjtsk = agMistni(pt.lat, pt.lng); let coordsStr = `${agOsy().osaA}: ${sjtsk.y.toFixed(2)} | ${agOsy().osaB}: ${sjtsk.x.toFixed(2)}<br><span style="opacity:0.7;">${altStr}</span>`; if (type === 'A') { measA = pt; document.getElementById('meas-a-coords').innerHTML = coordsStr; } else { measB = pt; document.getElementById('meas-b-coords').innerHTML = coordsStr; } calcMeasure(); }
        function calcMeasure() { if (!measA || !measB) return; const hDist = getDistance(measA.lat, measA.lng, measB.lat, measB.lng); document.getElementById('meas-horiz').innerText = `${hDist.toFixed(2)} m`; if (measA.alt !== null && measB.alt !== null) { const elev = measB.alt - measA.alt; const slant = Math.sqrt(hDist * hDist + elev * elev); document.getElementById('meas-elev').innerText = `${elev > 0 ? '+' : ''}${elev.toFixed(2)} m`; document.getElementById('meas-slant').innerText = `${slant.toFixed(2)} m`; } else { document.getElementById('meas-elev').innerText = "Nedostupné"; document.getElementById('meas-slant').innerText = "Nedostupné"; } }
        function resetMeasure() { measA = null; measB = null; document.getElementById('meas-a-coords').innerHTML = "Nenastaveno"; document.getElementById('meas-b-coords').innerHTML = "Nenastaveno"; document.getElementById('meas-horiz').innerText = "-- m"; document.getElementById('meas-elev').innerText = "-- m"; document.getElementById('meas-slant').innerText = "-- m"; }
        function updateFilters() { filters.tb = document.getElementById('f-tb').checked; filters.zhb = document.getElementById('f-zhb').checked; filters.pbpp = document.getElementById('f-pbpp').checked; filters.nivel = document.getElementById('f-nivel').checked; filters.custom = document.getElementById('f-custom').checked; setStoredData('arFilters12', JSON.stringify(filters)); drawAllMarkersOnMap(); }
        
        window.fetchDistantArea = async function(lat, lng, radius) {
            map.closePopup(); document.getElementById('info').innerHTML = _lgT('Stahuji vzdálenou oblast…');
            showOfflineProgress(0, 6, 'Stahuji body v oblasti\u2026', 'krok\u016f');
            const rad = radius || mapRadius;
            let found = await fetchGeodata(lat, lng, rad, false, function(dn, tt) { updateOfflineProgress(dn, tt); });
            hideOfflineProgress();
            updateInfoPanel();
            if ((lastFetchNetworkError || lastFetchServerError) && found === 0) { agInfo((lastFetchNetworkError ? "ČÚZK je nedostupné nebo jsi offline." : "ČÚZK právě neodpovídá (možná dočasný limit).") + " Zkus to znovu.\n\nDříve uložené offline body zůstaly zachované."); return; }
            // Body i mapu rovnou ulozime pro offline -> kliknuti do mapy = oblast funguje i bez internetu.
            // POJISTKA: neprepisujeme ulozena data prazdnem (kdyz fetch vratil 0 kvuli chybe, ktera nebyla sit).
            if (arPoints.some(p => p.cat !== 'CUSTOM')) setStoredData('arOfflinePoints12', JSON.stringify(arPoints.filter(p => p.cat !== 'CUSTOM')));
            let tileMsg = '';
            if ('caches' in window) { try { const res = await cacheTilesForArea(lat, lng, rad, true); tileMsg = '\n' + offlineResultMsg(res); } catch (e) { tileMsg = '\n' + _lgT('Mapu se nepodařilo uložit offline:') + ' ' + ((e && e.message) ? e.message : e); } }
            agInfo(_lgT('Staženo {n} bodů ve vybrané oblasti — uloženo pro offline.', { n: found }) + tileMsg);
        };

        
        // Ulozeni mapy pro oblast (vlastni mapa do MAPA_OFFLINE, katastr/ortofoto WMS do TILE_CACHE), aby mapa fungovala offline.
        // Vraci podrobny vysledek vc. duvodu selhani — at nezustava nejasne "ulozeno X z Y".
        // STAHOVANI DLAZDIC S TIMEOUTEM. Bez nej se na mizerne siti jedno viseci
        // spojeni nikdy nevrati, cely blok Promise.all na nem uvizne a ukazatel
        // prubehu zamrzne uprostred (u 3000 dlazdic nadobro).
        // ZAMERNE to NENI fetchWithTimeout() nize: ta pri chybe nastavuje
        // lastFetchNetworkError, coz je priznak stahovani BODU z CUZK - dlazdice
        // by tim lhaly do hlaseni chyb u bodu.
        function _fetchTile(url, opts, ms = 8000) {
            const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), ms);
            const o = Object.assign({}, opts, { signal: ctrl.signal });
            return fetch(url, o).finally(() => clearTimeout(t));
        }

        // Offline ulozeni WMS dlazdic (katastr KN / ortofoto) pro oblast. URL generujeme PRES Leaflet
        // getTileUrl teze vrstvy, kterou appka pouziva -> adresy se PRESNE shoduji s tim, co appka
        // pozdeji zada, takze je SW offline najde (jinak by cache-miss = prazdna mapa). Setrime CUZK:
        // jen pracovni zoomy a strop poctu dlazdic (jinak celou vrstvu preskocime).
        async function _cacheWmsForArea(cache, layer, minLat, maxLat, minLon, maxLon, zooms, cap) {
            const out = { ok: 0, total: 0, net: 0, http: 0, quota: 0, skipped: false };
            if (!layer || typeof layer.getTileUrl !== 'function' || typeof L === 'undefined') return out;
            const wasOnMap = map.hasLayer(layer);
            if (!wasOnMap) { try { layer.addTo(map); } catch (e) { return out; } }   // onAdd nastavi _crs/_wmsVersion/_map
            let urls = [];
            try {
                zooms.forEach(z => {
                    let minX = Math.floor((minLon + 180) / 360 * Math.pow(2, z)), maxX = Math.floor((maxLon + 180) / 360 * Math.pow(2, z));
                    let minY = Math.floor((1 - Math.log(Math.tan(maxLat * Math.PI / 180) + 1 / Math.cos(maxLat * Math.PI / 180)) / Math.PI) / 2 * Math.pow(2, z));
                    let maxY = Math.floor((1 - Math.log(Math.tan(minLat * Math.PI / 180) + 1 / Math.cos(minLat * Math.PI / 180)) / Math.PI) / 2 * Math.pow(2, z));
                    for (let x = minX; x <= maxX; x++) { for (let y = minY; y <= maxY; y++) { const c = L.point(x, y); c.z = z; try { urls.push(layer.getTileUrl(c)); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:_cacheWmsForArea'); } } }
                });
            } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:_cacheWmsForArea'); }
            if (!wasOnMap) { try { map.removeLayer(layer); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:_cacheWmsForArea'); } }
            out.total = urls.length;
            if (urls.length === 0) return out;
            if (urls.length > cap) { out.skipped = true; return out; }
            for (let i = 0; i < urls.length; i += 8) {
                const chunk = urls.slice(i, i + 8);
                await Promise.all(chunk.map(async u => {
                    // WMS dlazdice jsou cross-origin bez CORS -> no-cors (opaque), cachovat lze.
                    try { const r = await _fetchTile(u, { mode: 'no-cors' }); if (r.type !== 'opaque' && !r.ok) { out.http++; return; } try { await cache.put(u, r); out.ok++; } catch (e) { out.quota++; } }
                    catch (e) { out.net++; }
                }));
            }
            return out;
        }
        async function cacheTilesForArea(centerLat, centerLng, radius, includeCuzk = false) {
            if (!('caches' in window)) return { unsupported: true, ok: 0, total: 0, net: 0, http: 0, quota: 0 };
            const latOffset = radius / 111320; const lonOffset = radius / (111320 * Math.cos(centerLat * Math.PI / 180));
            const minLat = centerLat - latOffset, maxLat = centerLat + latOffset, minLon = centerLng - lonOffset, maxLon = centerLng + lonOffset;
            // VLASTNÍ MAPA (15. 10. 2026 — rastr OSM je z appky pryč): do telefonu jdou kusy dat
            // vlastní mapy pro obdélník kolem bodu (js/mapa-vektor.js, ulozOblast → MAPA_OFFLINE).
            // Data mají nejvýš z15 (Protomaps), podrobnější zoom si mapa dokreslí z nich, takže
            // stačí z10–z15 — pro okolí 1 km je to pár desítek kusů, ne tisíce dlaždic jako u rastru.
            let ok = 0, total = 0, net = 0, http = 0, quota = 0;
            if (window.AGMapaVektor && AGMapaVektor.ulozOblast) {
                showOfflineProgress(0, 1);
                try {
                    const r = await AGMapaVektor.ulozOblast({ s: minLat, w: minLon, n: maxLat, e: maxLon }, [10, 11, 12, 13, 14, 15], (h, n) => updateOfflineProgress(h, n), 3000);
                    if (r.tooMany) { hideOfflineProgress(); return { tooMany: true, ok: 0, total: r.total, net: 0, http: 0, quota: 0 }; }
                    ok = r.ok + r.chybi; total = r.total; net = r.net;
                } catch (e) {
                    window.AG && AG.swallow && AG.swallow(e && /NetworkError|signál/.test(String(e && e.message)) ? e : new Error('NetworkError: ' + ((e && e.message) || e)), 'logika:cacheTilesForArea');
                    net = 1; total = Math.max(total, 1);
                }
            }
            const cache = await caches.open('argeodet-offline-v12');
            let wms = null;
            if (includeCuzk) {
                // Katastralni mapa KN je pro geodeta v terenu nejdulezitejsi -> pracovni zoomy 17-18.
                // Ortofoto jen z17 (jinak stovky dlazdic a zbytecna zatez CUZK). Strop na vrstvu.
                wms = {};
                try { wms.katastr = await _cacheWmsForArea(cache, (typeof katastrLayer !== 'undefined' ? katastrLayer : null), minLat, maxLat, minLon, maxLon, [17, 18], 1500); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:cacheTilesForArea'); }
                try { wms.ortofoto = await _cacheWmsForArea(cache, (typeof ortofotoLayer !== 'undefined' ? ortofotoLayer : null), minLat, maxLat, minLon, maxLon, [17], 900); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:cacheTilesForArea'); }
            }
            hideOfflineProgress();
            return { ok, total, net, http, quota, wms };
        }
        // Srozumitelna hlaska z vysledku cacheTilesForArea (misto tiche castecne chyby).
        function offlineResultMsg(res) {
            if (res.unsupported) return "Tento prohlížeč nepodporuje offline ukládání mapy.";
            if (res.tooMany) return _lgT('Oblast je příliš velká ({n} dílků mapy). Zmenši poloměr stahování a zkus to znovu.', { n: res.total });
            if (res.total === 0) return "V oblasti nejsou žádné mapové dlaždice ke stažení.";
            let msg = _lgT('Uloženo {ok} z {n} dílků mapy.', { ok: res.ok, n: res.total });
            const failed = res.total - res.ok;
            if (failed > 0) {
                let why = [];
                if (res.net) why.push(_lgT('{n}× výpadek sítě / offline', { n: res.net }));
                if (res.http) why.push(_lgT('{n}× server odmítl', { n: res.http }));
                if (res.quota) why.push(_lgT('{n}× plné úložiště', { n: res.quota }));
                msg += '\n' + _lgT('⚠ {n} dílků se NEULOŽILO', { n: failed }) + (why.length ? ` (${why.join(', ')})` : '') + '.\n' + _lgT('Místo se může offline zobrazit prázdné. Zkus to znovu s lepším signálem nebo menším poloměrem.');
            }
            if (res.wms) {
                const w = res.wms;
                const line = (name, r) => { if (!r) return ''; if (r.skipped) return `\n${name}: ` + _lgT('oblast moc velká pro offline ({n} dílků) — zmenši poloměr.', { n: r.total }); if (r.total === 0) return ''; return `\n${name}: ` + _lgT('uloženo {ok} z {n} dílků', { ok: r.ok, n: r.total }) + (r.ok < r.total ? ' ⚠' : ''); };
                msg += line(_lgT('Katastr KN'), w.katastr) + line(_lgT('Ortofoto'), w.ortofoto);
            }
            return msg;
        }
        async function saveForOffline() {
            if (!userLat || !userLng) { agInfo("Počkej na načtení GPS polohy."); return; }
            const officialPoints = arPoints.filter(p => p.cat !== 'CUSTOM');
            if (!setStoredData('arOfflinePoints12', JSON.stringify(officialPoints))) { return; }
            if (!('caches' in window)) { agInfo("Tento prohlížeč nepodporuje offline ukládání mapy."); return; }
            try {
                const res = await cacheTilesForArea(userLat, userLng, mapRadius, true);
                agInfo(_lgT('Uloženo {n} bodů pro tuto zakázku.', { n: officialPoints.length }) + '\n' + offlineResultMsg(res));
            } catch (e) { hideOfflineProgress(); agInfo(_lgT("Stahování mapy se nezdařilo:") + " " + ((e && e.message) ? e.message : e)); }
        }

        function hideCurrentPoint() { if (hideBtnLogic) hideBtnLogic(); closeBottomSheet(); quickToast('Bod skryt. Obnovíš ho v Nastavení → Záloha a údržba → Skryté body.'); } function restoreHiddenPoints() { const n = arPoints.filter(p => p.hidden).length; arPoints.forEach(p => p.hidden = false); initARMarkers(); drawAllMarkersOnMap(); document.getElementById('settings-modal').style.display = 'none'; updateInfoPanel(); if (typeof renderManageList === 'function' && document.getElementById('manage-modal').style.display === 'flex') renderManageList(); quickToast(n ? ('Obnoveno ' + n + ' skrytých bodů.') : 'Žádné body nebyly skryté.'); } function clearAllPoints() {
            // Destruktivní akce bez záchrany v koši/undo → vždy potvrdit (s počtem bodů).
            const n = arPoints.filter(p => p.cat !== 'CUSTOM').length;
            const msg = _lgT('Opravdu vymazat stažené úřední body této zakázky{n}?', { n: n ? ' (' + n + ')' : '' }) + '\n' + _lgT('Vlastní body zůstanou. Znovu stáhnout je půjde jen s internetem.');
            const doIt = () => { arPoints.forEach(p => { if(p.element) p.element.remove(); }); arPoints = []; removeStoredData('arOfflinePoints12'); document.getElementById('settings-modal').style.display = 'none'; if (userLat && userLng) initFetch(userLat, userLng); };
            if (window.agConfirm) { window.agConfirm({ title: 'Vymazat stáhnuté okolí', message: msg.replace(/\n/g, '<br>'), okText: 'Vymazat', danger: true }).then(ok => { if (ok) doIt(); }); }
            else if (confirm(msg)) doIt();
        } function getVisiblePointsCount() { return arPoints.filter(p => !p.hidden && p.currentDist <= arRadius && agMatchQuery(p, searchQuery)).length; }
        // ⚠ #9 CESTA SOUBORU VEN. Všechny tři exporty níže šly přes „data:" URL
        // s atributem download. Na iOS Safari (a v PWA z plochy iPhonu obzvlášť)
        // to nestáhne nic — odkaz text buď jen otevře v prohlížeči, nebo neudělá
        // vůbec nic. Jediná spolehlivá cesta ven je systémový list sdílení;
        // sjednocuje ji window.agShareOrDownload (js/sdilet-soubor.js, eager
        // v index.html). Kdyby ten modul chyběl, zůstane stažení odkazem jako dřív.
        function _exportVen(filename, mime, text) {
            const blob = new Blob([text], { type: mime + ';charset=utf-8' });
            if (typeof window.agShareOrDownload === 'function') {
                return window.agShareOrDownload(blob, filename, mime)['catch'](function (e) {
                    window.AG && AG.swallow && AG.swallow(e, 'logika:_exportVen');
                    return 'fail';
                });
            }
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = filename;
            document.body.appendChild(a); a.click(); a.remove();
            // Odklad kvůli Safari: revoke hned po click() stihne URL zneplatnit dřív,
            // než ji prohlížeč vůbec začne číst.
            setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:_exportVen'); } }, 1500);
        }
        function exportPoints() { if (persistentCustomPoints.length === 0) return agInfo("Nem\u00e1te \u017e\u00e1dn\u00e9 body."); _exportVen(`moje_body_${activeProjectId}.json`, 'application/json', JSON.stringify(persistentCustomPoints)); }
        // Export do CSV / TXT: radky "nazev;Y;X[;Z[;kod]]". CSV ma BOM kvuli diakritice v Excelu.
        // Jeden stavitel radku pro oba soubory; radky jdou rovnou zpet naimportovat.
        function _radkySouradnic() {
            // = + - @ na zacatku nazvu nebo kodu spusti v Excelu vzorec → apostrof pred nej (cislo „-3“ ne)
            const cisty = t => { t = String(t).replace(/[;\r\n\t]/g, ' '); return /^[=@+\-]/.test(t) && !/^[+\-]?[\d.,]+$/.test(t) ? "'" + t : t; };
            const jadro = () => {
                const o = agOsy(), L = persistentCustomPoints.map(pt => {
                    const sj = agMistni(pt.lat, pt.lng), kd = pt.kod ? cisty(pt.kod) : '';
                    return cisty(pt.name == null ? 'Bod' : pt.name) + ';' + agFmtM(sj.y) + ';' + agFmtM(sj.x) + (pt.vyska != null ? ';' + agFmtM(pt.vyska) : (kd ? ';' : '')) + (kd ? ';' + kd : '');
                });
                // Mimo Česko prvni radek rika, V CEM cisla jsou. V Česku se soubor nemeni (S-JTSK, Kokeš a Groma ho ctou jako drive).
                if (!o.krovak || o.zeme !== 'CZ') { const p = persistentCustomPoints[0], c = agMistni(p.lat, p.lng).crs; if (c) L.unshift('# EPSG:' + (c.epsg || '?') + ' ' + c.nazev + ' (' + c.osy.join(', ') + ')'); }
                return L;
            };
            return window.AGSour && AGSour.vJednomPasmu ? AGSour.vJednomPasmu(persistentCustomPoints, jadro) : jadro();
        }
        function exportPointsCSV() {
            if (persistentCustomPoints.length === 0) return agInfo("Nemáš žádné body.");
            _exportVen(`body_${activeProjectId}.csv`, 'text/csv', "\uFEFF" + _radkySouradnic().join("\r\n") + "\r\n");
        }
        function exportPointsTXT() {
            if (persistentCustomPoints.length === 0) return agInfo("Nem\u00e1te \u017e\u00e1dn\u00e9 body.");
            _exportVen(`body_${activeProjectId}.txt`, 'text/plain', _radkySouradnic().join("\r\n") + "\r\n");
        }
        // S-JTSK Y,X (kladne) -> WGS84. Pořadí os podle ROZSAHŮ pro ČR (Y 400-935k,
        // X 935-1300k) — sdílená logika v GeoCore.fromSJTSK; mimo rozsah padá na min/max.
        // Vstup od uživatele / import v rovině TÉ země, kde stojím (v ČR = sjtskToLatLng).
        function mistniToLatLng0(a, b) {
            try { if (window.GeoCore && GeoCore.fromMistni) return GeoCore.fromMistni(a, b); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:mistniToLatLng'); }
            return sjtskToLatLng(a, b);
        }
        // ZPŘESNĚNÍ NA mm (24. 9. 2026, f2 — 3 desetinná místa): zpětný převod rovina → WGS84 nebyl
        // přesnou inverzí dopředného (agMistni) — tam a zpět až 1,4 mm, takže bod zadaný jako
        // 1042118.375 se v kartě ukázal .374. Dvě Newtonovy korekce podle dopředného převodu srazí
        // rozdíl pod 1 µm. Jen když je výchozí rozdíl malý (< 5 cm = tentýž systém) a korekce ho
        // opravdu zmenší; jinak se vrátí původní výsledek beze změny.
        function zpresniLL(ll, a, b) {
            if (!ll || !isFinite(ll.lat) || !isFinite(ll.lng)) return ll;
            var f = agMistni(ll.lat, ll.lng); if (!f || !isFinite(f.y) || !isFinite(f.x)) return ll;
            var ty = a, tx = b;
            if (Math.abs(f.y - b) + Math.abs(f.x - a) < Math.abs(f.y - a) + Math.abs(f.x - b)) { ty = b; tx = a; }
            var r0 = Math.hypot(f.y - ty, f.x - tx);
            if (!(r0 < 0.05) || r0 < 1e-6) return ll;
            var h = 1e-6;
            for (var i = 0; i < 3; i++) {
                var f1 = agMistni(ll.lat + h, ll.lng), f2 = agMistni(ll.lat, ll.lng + h);
                var a11 = (f1.y - f.y) / h, a21 = (f1.x - f.x) / h, a12 = (f2.y - f.y) / h, a22 = (f2.x - f.x) / h;
                var det = a11 * a22 - a12 * a21; if (!det || !isFinite(det)) break;
                var ey = ty - f.y, ex = tx - f.x;
                var n = { lat: ll.lat + (a22 * ey - a12 * ex) / det, lng: ll.lng + (-a21 * ey + a11 * ex) / det };
                var fn = agMistni(n.lat, n.lng), rn = Math.hypot(fn.y - ty, fn.x - tx);
                if (!(rn < r0)) break;
                ll = Object.assign({}, ll, n); f = fn; r0 = rn;
                if (r0 < 1e-6) break;
            }
            return ll;
        }
        function mistniToLatLng(a, b) {
            var ll = mistniToLatLng0(a, b);
            try { ll = zpresniLL(ll, a, b); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:zpresniLL'); }
            return ll;
        }
        window.mistniToLatLng = mistniToLatLng;
        function sjtskToLatLng(a, b) {
            if (typeof GeoCore !== 'undefined' && GeoCore.fromSJTSK) return GeoCore.fromSJTSK(a, b);
            let Y = Math.min(Math.abs(a), Math.abs(b)), X = Math.max(Math.abs(a), Math.abs(b));
            let wgs = proj4("EPSG:5514", "EPSG:4326", [-Y, -X]); return { lat: wgs[1], lng: wgs[0] };
        }
        // Parser seznamu souradnic: radky "cislo Y X [Z]" oddelene ; , tab nebo mezerou.
        function parseCoordsCSV(text) {
            // Sloupec je CISLO jen tehdy, kdyz je cislem CELY. Driv se pouzival
            // parseFloat, ktery bere jen zacatek retezce: parseFloat('3B') === 3.
            // Geodeticky kod bodu zacinajici cislici (3B, 2A, 1K — bezne v seznamech
            // z Kokese/Gromy) se proto tise ulozil jako VYSKA 3 m a kod se zahodil.
            // Vyska 3 m v Bpv v CR neexistuje (nejniz ~115 m), takze to nikdy nebylo
            // spravne — jen to nebylo videt.
            const _num = (t) => {
                const s = String(t).trim().replace(/(\d)[ \u00a0\u202f](?=\d{3}(\D|$))/g, '$1').replace(',', '.');   // i „741 867,21“ z Excelu
                return /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s) ? parseFloat(s) : NaN;
            };
            // CSV podle normy (v455): pole v uvozovkách, uvnitř smí být oddělovač i zdvojená uvozovka
            const _pole = (r, d) => {
                const o = []; let b = '', q = false;
                for (let i = 0; i < r.length; i++) {
                    const z = r[i];
                    if (q) { if (z !== '"') b += z; else if (r[i + 1] === '"') { b += '"'; i++; } else q = false; }
                    else if (z === '"' && !b.trim()) { q = true; b = ''; }
                    else if (z === d) { o.push(b); b = ''; } else b += z;
                }
                o.push(b); return o;
            };
            // řádky s daty, které se nepodařilo přečíst — volající to řekne, nesmí zmizet potichu
            const _vadne = []; let _nacteno = false;
            let out = [];
            // systém souřadnic z hlavičky („# EPSG:25832 …“) — viz AGSour.zeSeznamu
            const _e = /EPSG[:\s]*(\d{4,5})/i.exec(String(text).slice(0, 600)), _epsg = _e ? +_e[1] : null;
            const _ll = (a, b) => (window.AGSour && AGSour.zeSeznamu) ? AGSour.zeSeznamu(a, b, _epsg) : sjtskToLatLng(a, b);
            text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach(line => {
                line = line.trim(); if (!line || line.startsWith('#') || line.startsWith('//')) return;
                // „5001, 741867.21, 1042850.48“ má mezery i čárky: čárka odděluje, když po ní zbudou celá čísla
                const _carky = line.indexOf(',') >= 0 ? _pole(line, ',').map(t => t.trim()) : [];
                const _jeCarka = line.indexOf('"') >= 0 || _carky.slice(1).filter(t => t !== '' && !/\s/.test(t) && !isNaN(_num(t))).length >= 2;
                let delim = line.indexOf(';') >= 0 ? ';' : (line.indexOf('\t') >= 0 ? '\t' : (/\s/.test(line) && !(_carky.length >= 3 && _jeCarka) ? /\s+/ : ','));
                let parts = (typeof delim === 'string' ? _pole(line, delim) : line.split(delim)).map(t => t.trim()).filter(t => t !== '');
                let nums = parts.slice(1).map(_num).filter(v => !isNaN(v));
                if (parts.length < 3 || nums.length < 2) { if (_nacteno || nums.length) _vadne.push(line); return; }
                _nacteno = true;
                let c = _ll(nums[0], nums[1]);
                // volitelny 4. sloupec = vyska Z (Bpv); posledni NEcislený sloupec = kod bodu (obruba, šachta...)
                const _last = parts[parts.length - 1];
                const kod = (parts.length >= 4 && isNaN(_num(_last))) ? _last : null;
                out.push({ name: parts[0].replace(/^'(?=[=@+\-])/, ''), lat: c.lat, lng: c.lng, vyska: (nums.length >= 3 && isFinite(nums[2]) ? nums[2] : null), kod: kod });
            });
            if (_vadne.length) Object.defineProperty(out, 'vadne', { value: _vadne });
            return out;
        }
        // Jediny zdroj vkladani vlastnich bodu do zakazky: dedup podle cisla+lat+lng (vc. lng!),
        // obnova foto-dokumentace (p.doc). Pouziva import ze souboru i vlozeni v pruvodci.
        window.addImportedPoints = function (arr) {
            if (typeof persistentCustomPoints === 'undefined' || !Array.isArray(arr)) return 0;
            let added = 0; const _bylo = [], _jinde = [];
            arr.forEach(p => {
                if (typeof p.lat !== 'number' || typeof p.lng !== 'number' || isNaN(p.lat) || isNaN(p.lng)) return;
                // #3 Helmertova lokalizace: srovnej systematiku GPS JEN u nově měřených GPS bodů
                // (origin 'gps-avg'). Importované přesné S-JTSK, resekční a foto body se NEtransformují.
                try {
                    var _po = p.origin || (p.prov && p.prov.origin);
                    if (window.AGLocalize && window.AGLocalize.active && _po === 'gps-avg' && !p._localized) {
                        var _c = window.AGLocalize.apply(p.lat, p.lng);
                        if (_c && isFinite(_c[0]) && isFinite(_c[1])) { p.lat = _c[0]; p.lng = _c[1]; if (p.vyska != null && window.AGLocalize.applyZ) p.vyska = window.AGLocalize.applyZ(_c[0], _c[1], p.vyska); p._localized = true; }
                    }
                } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:addImportedPoints'); }
                const _ex = persistentCustomPoints.find(ex => ex.name === p.name && Math.abs(ex.lat - p.lat) < 0.0001 && Math.abs(ex.lng - p.lng) < 0.0001);
                if (_ex) { (Math.hypot((_ex.lat - p.lat) * 111320, (_ex.lng - p.lng) * 111320 * Math.cos(p.lat * Math.PI / 180)) > 0.015 ? _jinde : _bylo).push(String(p.name)); return; }
                const id = 'cp_' + Date.now() + '_' + Math.round(Math.random() * 1e6);
                const np = { id: id, name: p.name || 'Bod', lat: p.lat, lng: p.lng, cat: 'CUSTOM', type: 'custom' };
                if (p.kod) np.kod = String(p.kod).slice(0, 60);
                if (p.vyska != null && isFinite(p.vyska)) np.vyska = Math.round(p.vyska * 1000) / 1000;   // na mm (24. 9.: seznamy mají 3 desetinná místa)
                if (p.acc != null && isFinite(p.acc)) np.acc = Math.round(p.acc * 100) / 100;
                // #5 provenience: trvale u bodu drž, odkud vznikl (import/přenos/měření) + kdy + přesnost
                np.prov = (p.prov && typeof p.prov === 'object') ? p.prov : { origin: p.origin || 'import', ts: Date.now(), acc: (np.acc != null ? np.acc : null) };
                if (!np.prov.opr && window.AGMrizka && AGMrizka.nacteno() && Date.now() - (np.prov.ts || 0) < 60000) np.prov.opr = 1;   // převedeno už mřížkou ČÚZK (js/oprava-bodu.js)
                persistentCustomPoints.push(np);
                arPoints.push({ ...np, hidden: false });   // OPRAVA: hned i do pameti (AR+mapa), jinak videt az po restartu
                if (p.doc && typeof savePointDoc === 'function') { try { savePointDoc(id, (typeof _normalizeDoc === 'function' ? _normalizeDoc(p.doc) : p.doc)); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:addImportedPoints'); } }
                try { if (window.AGJournal) window.AGJournal.commit({ op: 'add', id: id, after: np, origin: np.prov.origin }); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:addImportedPoints'); }
                added++;
            });
            setStoredData('arCustomPoints12', JSON.stringify(persistentCustomPoints));
            if (typeof drawAllMarkersOnMap === 'function') drawAllMarkersOnMap();
            if (typeof initARMarkers === 'function') initARMarkers();
            if (typeof renderManageList === 'function') renderManageList();
            if (typeof updateInfoPanel === 'function') updateInfoPanel();
            if (userLat && userLng && typeof initFetch === 'function') initFetch(userLat, userLng);
            window._agImportInfo = { pridano: added, bylo: _bylo, jinde: _jinde };   // pro hlášku v importPoints
            return added;
        };
        // Detekce kódování: české seznamy souřadnic (Kokeš/Groma/VKM/GP) bývají Windows-1250,
        // ne UTF-8. Zkusíme UTF-8; když vzniknou náhradní znaky (�), spadneme na Windows-1250.
        function _agDecodeText(buf) {
            try {
                var utf = new TextDecoder('utf-8', { fatal: false }).decode(buf);
                if (utf.indexOf('�') >= 0) { try { return new TextDecoder('windows-1250').decode(buf); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:_agDecodeText'); } }
                return utf;
            } catch (e) { try { return new TextDecoder('windows-1250').decode(buf); } catch (e2) { return ''; } }
        }
        window._agDecodeBuf = _agDecodeText;
        // co se při importu stalo: přidáno / už tam je / stejné číslo jinde / nepřečtené řádky (v455)
        window.agImportZprava = function (added, imported) {
            const _i = window._agImportInfo || {}, _z = [_lgT('Přidáno bodů: {n}', { n: added })];
            const _par = (a) => a.slice(0, 5).join(', ') + (a.length > 5 ? '…' : '');
            if (_i.bylo && _i.bylo.length) _z.push(_lgT('Už v zakázce jsou: {n}', { n: _i.bylo.length }));
            if (_i.jinde && _i.jinde.length) _z.push(_lgT('Stejné číslo, ale o kousek jinde: {n} ({b}). Nechal jsem původní polohu. Chceš-li novou, staré body nejdřív smaž.', { n: _i.jinde.length, b: _par(_i.jinde) }));
            if (imported && imported.vadne) _z.push(_lgT('Nepřečtené řádky: {n}. První je „{r}“.', { n: imported.vadne.length, r: imported.vadne[0].slice(0, 60) }));
            return _z.join('\n\n');
        };
        function importPoints(event) {
            const file = event.target.files[0]; if (!file) return;
            const fname = (file.name || '').toLowerCase();
            const reader = new FileReader();
            reader.onload = function(e) {
                // čteme binárně a detekujeme kódování (kvůli diakritice v číslech/názvech bodů)
                let txt = (typeof e.target.result === 'string') ? e.target.result : _agDecodeText(e.target.result);
                // VFK (výměnný formát ČÚZK): detekce podle přípony nebo obsahu (&B/&D bloky)
                const looksVfk = fname.endsWith('.vfk') || (/^&[HBD]/m.test(txt) && txt.indexOf('&D') >= 0);
                if (looksVfk && typeof window.importVFKText === 'function') {
                    const addedV = window.importVFKText(txt);
                    if (addedV > 0) agInfo(_lgT('Přidáno bodů z VFK: {n}', { n: addedV }));
                    else agInfo(_lgT('Ve VFK se nepodařilo najít body se souřadnicemi (S-JTSK).'));
                    event.target.value = ''; return;
                }
                let imported = null;
                // JSON zkoušet, jen když tak vypadá: z běžného CSV dělal plané „Něco se pokazilo“ (v455)
                if (/^[\uFEFF\s]*[[{]/.test(txt)) {
                    let j = null; try { j = JSON.parse(txt.replace(/^\uFEFF/, '')); } catch (err) { /* není to JSON → zkusí se jako seznam */ }
                    if (Array.isArray(j)) imported = j;
                    else if (j) { agInfo(_lgT('Tohle není seznam bodů. Jestli je to záloha appky, nahraj ji v Nastavení tlačítkem Obnovit ze zálohy.')); event.target.value = ''; return; }
                }
                if (!imported) imported = parseCoordsCSV(txt);
                if (!imported || imported.length === 0) { agInfo(_lgT('V souboru se nenašly žádné body.') + '\n\n' + _lgT('Umím CSV a TXT s řádky číslo; Y; X (oddělené středníkem, čárkou, tabulátorem nebo mezerou), JSON a VFK.')); event.target.value = ''; return; }
                const added = window.addImportedPoints(imported);
                agInfo(window.agImportZprava(added, imported));
                event.target.value = '';
            };
            reader.readAsArrayBuffer(file);
        }
        // Pozn.: potvrzení musí zůstat synchronní (confirm) — undo.js tuto funkci obaluje
        // snapshotem před/po a async dialog by mu rozbil detekci změny (žádný toast Vrátit zpět).
        // skipConfirm: hromadne mazani z panelu Body uz ma JEDNO spolecne potvrzeni — bez nej
        // by 30 vybranych bodu znamenalo 30 confirm dialogu. Kos/undo obaluji tuto funkci dal.
        // batch (3. argument): pri hromadnem mazani se persist ani prekresleni NEDELA
        // po kazdem bodu — volajici to udela JEDNOU na konci pres flushPointsAfterBulk().
        // Driv kazde jedno smazani znovu serializovalo cele pole bodu i spojnic a
        // zapisovalo je do IndexedDB, takze 500 vybranych bodu = 500 zapisu po ~100 kB.
        function persistCustomPoints() { setStoredData('arCustomPoints12', JSON.stringify(persistentCustomPoints)); }
        // v451: vrátit smazané body a spojnice zpátky do OTEVŘENÉ zakázky (Vrátit zpět, koš).
        // Nic jiného se nedotkne. `mts` = teď, jinak by firemní cloud návrat zahodil (viz undo.js).
        window.agVlozZpet = function (body, cary) {
            let n = 0; const ted = Date.now();
            (body || []).forEach(b => {
                if (!b || persistentCustomPoints.some(p => p.id === b.id)) return;
                b.mts = ted; persistentCustomPoints.push(b);
                arPoints.push({ ...b, hidden: false, element: null, distElement: null }); n++;
                try { if (window.AGJournal) AGJournal.commit({ op: 'restore', id: b.id, after: b, origin: (b.prov && b.prov.origin) || null }); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agVlozZpet'); }
            });
            (cary || []).forEach(l => { if (l && !pointLines.some(x => x.id === l.id)) pointLines.push(l); });
            persistCustomPoints(); saveLines();
            ['drawAllMarkersOnMap', 'initARMarkers', 'renderManageList', 'updateInfoPanel'].forEach(f => { try { if (typeof window[f] === 'function') window[f](); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agVlozZpet'); } });
            return n;
        };
        function flushPointsAfterBulk() { persistCustomPoints(); saveLines(); updateInfoPanel(); }
        function deleteCustomPoint(id, skipConfirm, batch) {
            const _pt = persistentCustomPoints.find(p => p.id === id);
            // POTVRZENI: in-app dialog misto nativniho confirm() (ten na iOS mrazi kamerovy
            // stream v AR a na Androidu vyhodi stranku z fullscreenu). Dialog je
            // ASYNCHRONNI, takze po potvrzeni volame funkci ZNOVU pres
            // window.deleteCustomPoint — a ne primo. Je totiz obalena v js/undo.js,
            // js/kos.js i js/journal.js, ktere kolem volani porovnavaji stav (undo toast,
            // kos, zurnal). Prime volani by mazalo mimo ne a "Vratit zpet" by se
            // nikdy neukazalo.
            // Hromadne mazani chodi vzdy se skipConfirm=true (panel Body ma jedno
            // spolecne potvrzeni), takze se tady u davky nikdy neptame.
            if (!skipConfirm) {
                agAsk(_lgT('Smazat bod „{n}"?', { n: (_pt && _pt.name) || _lgT('bez názvu') }) + '\n' + _lgT('Vrátit ho půjde 30 dní: Mé body → Smazané.'), { title: 'Smazat bod', okText: 'Smazat', danger: true })
                    .then(ok => { if (ok) window.deleteCustomPoint(id, true, batch); });
                return;
            }
            persistentCustomPoints = persistentCustomPoints.filter(p => p.id !== id);
            pointLines = pointLines.filter(l => l.aId !== id && l.bId !== id);
            // arPoints uklidit JESTE PRED prekreslenim mapy: driv se drawAllMarkersOnMap()
            // volalo, kdyz byl mazany bod v arPoints porad — jeho znacka se tedy znovu
            // vykreslila a z mapy zmizela az pri nejakem dalsim prekresleni.
            const idx = arPoints.findIndex(p => p.id === id);
            if (idx !== -1) { if (arPoints[idx].element) arPoints[idx].element.remove(); arPoints.splice(idx, 1); }
            if (batch) return;
            persistCustomPoints(); saveLines(); renderManageList(); drawAllMarkersOnMap(); updateInfoPanel();
        }
        // Vyplnit Y/X z PRUMEROVANE GPS polohy (presnejsi nez jeden odecet) + ulozit dosazenou presnost
        // silent=true (18. 9. 2026, R1 „Nový bod na dvě klepnutí“): volá se SAMO při otevření okna a pak
        // každou vteřinu, dokud uživatel souřadnice nepřepíše — nesmí vyskakovat dialog, důvod
        // „ještě nemám průměr“ jde do řádku #custom-acc-note. Vrací true, když pole vyplnilo.
        function fillAveragedGPS(silent) {
            const _note = function (html) { const n = document.getElementById('custom-acc-note'); if (!n) return; n.style.display = 'block'; n.innerHTML = html; };
            // krátká věta se překresluje každou vteřinu (agAutoGpsStart) a překladač DOMu ji míjel → t() (T6)
            const _rekni = function (dlouhe, kratke) { if (silent) { try { if (window.AGJazyk) kratke = AGJazyk.t(kratke); } catch (e) { /* česky */ } _note('<span style="opacity:.8">' + kratke + '</span>'); return false; } agInfo(dlouhe); return false; };
            // ⚠ #2 POLOHA Z MAPY: odecet prstem do ortofota NENI mereni. Vyplnime ho —
            // je to casto poctivejsi zdroj nez GPS mezi panelaky — ale s VLASTNI
            // presnosti (z meritka mapy) a s vlastni provenienci, at appka netvrdi
            // "zprumerovano z 300 mereni". Tahle odbocka MUSI byt uplne prvni: pri rucni
            // poloze se prumer zamerne nesbira (viz updateGpsAveraging), takze by se driv
            // trefila hlaska "Pockejte na ustaleni prumerovani GPS" a bod by nesel vyplnit.
            const _mpf = window.AGManualPos;
            if (_mpf && _mpf.active && _mpf.lat != null) {
                const _sjm = agMistni(_mpf.lat, _mpf.lng);
                document.getElementById('custom-y').value = agFmtPresne(_sjm.y);
                document.getElementById('custom-x').value = agFmtPresne(_sjm.x);
                pendingPointAccuracy = _mpf.acc;
                // origin 'mapa' zaroven VYRADI bod z Helmertovy lokalizace (ta bezi jen nad
                // 'gps-avg', viz saveCustomPoint) — posunout rucne trefeny roh budovy
                // o systematiku GPS staveniste znamena odsunout ho prave odtud, kam clovek miril.
                window._agPointOrigin = 'mapa';
                // vysku z mapy appka nezna; stara hodnota v poli by byla podvrzena
                const _zm = document.getElementById('custom-z'); if (_zm) _zm.value = '';
                const _nm = document.getElementById('custom-acc-note');
                if (_nm) {
                    _nm.style.display = 'block';
                    let _tv = function (cs) { try { return window.AGJazyk ? AGJazyk.t(cs) : cs; } catch (e) { return cs; } };
                    _nm.innerHTML = _tv('Poloha <b>odečtená z mapy</b>') + ' — ±' + (Math.round(_mpf.acc * 10) / 10).toFixed(1).replace('.', ',')
                        + ' m. ' + _tv('Není to měření: přesnost vychází z měřítka mapy při klepnutí, ne z GPS. Výšku z mapy appka neurčí.');
                }
                return;
            }
            // BRANA CERSTVOSTI: kdyz GPS prestala dodavat fixy (tunel, suspend), prumer je
            // ze STARE polohy — bod by se tise ulozil jinam, nez clovek stoji.
            const _fx = window.AGFix;
            if (_fx && _fx.ts && (Date.now() - _fx.ts) > 10000) { const _st = Math.round((Date.now() - _fx.ts) / 1000); return _rekni(_lgT('Poloha je stará {s} s — GPS teď nedodává čerstvé fixy.', { s: _st }) + '\n\n' + _lgT('Počkej pod volným nebem na obnovení signálu a zkus to znovu.'), _lgT('GPS nedodává čerstvé fixy ({s} s) — souřadnice se doplní, až se signál vrátí.', { s: _st })); }
            if (gpsAvgResult && gpsAvgResult.coarse) { return _rekni(_lgT("Slabý GNSS signál — telefon hlásí síťovou polohu ±{a} m, ne satelitní fix.", { a: Math.round(gpsAvgResult.acc) }) + "\n\n" + _lgT("Vyjdi pod volné nebe a počkej, až se přesnost zlepší pod 20 m."), _lgT('Zatím jen síťová poloha ±{a} m — čekám na satelitní fix, souřadnice se doplní samy.', { a: Math.round(gpsAvgResult.acc) })); }
            if (!gpsAvgResult || gpsAvgResult.n < 2) { return _rekni("Počkej na ustálení průměrování GPS (stůj chvíli na místě).", _lgT('Průměruji GPS{n} — stůj chvíli na místě, souřadnice se doplní samy.', { n: (gpsAvgResult && gpsAvgResult.n ? ' (' + _lgT('{n} měření', { n: gpsAvgResult.n }) + ')' : '') })); }
            const r = gpsAvgResult; let sjtsk = agMistni(r.lat, r.lng);
            document.getElementById('custom-y').value = agFmtPresne(sjtsk.y);
            document.getElementById('custom-x').value = agFmtPresne(sjtsk.x);
            pendingPointAccuracy = r.sterr;
            window._agPointOrigin = 'gps-avg';   // #2/#5: tenhle bod vzniká z GPS průměru → správná provenience + brána pro Helmert (#3)
            // VYSKA: prumerovana elipsoidicka vyska -> Bpv (odecet undulace geoidu). Chybi-li (desktop), Z necham.
            let bpv = null;
            const _z = document.getElementById('custom-z');
            if (r.alt != null && agGeoidHotovy()) { bpv = r.alt - getGeoidUndulation(r.lat, r.lng); if (_z) _z.value = bpv.toFixed(2); }
            else if (_z) _z.value = '';
            const note = document.getElementById('custom-acc-note');
            if (note) {
                note.style.display = 'block';
                // věta s čísly se do slovníku celým textem netrefí → překlad se zástupci (13. 10. 2026)
                const _tr = function (cs, o) { let v = cs; try { if (window.AGJazyk) v = AGJazyk.t(cs); } catch (e) { v = cs; } return v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }); };
                let h = _tr('Zprůměrováno z {n} měření · ⌀ přesnost {p} · σ ±{s} m', { n: `<b>${r.n}</b>`, p: `<b>±${r.sterr.toFixed(2)} m</b>`, s: r.sigma.toFixed(2) });
                h += bpv != null ? ' · ' + _tr('výška {sys} {z}', { sys: agOsy().vyska, z: `<b>${bpv.toFixed(2)} m</b>` }) + (r.altSterr != null ? ` (±${r.altSterr.toFixed(2)} m, ${r.altN}×)` : '') : ` · <span style="opacity:.7">${_tr('výšku telefon nehlásí', {})}</span>`;
                note.innerHTML = h;
            }
            return true;
        }
        // ---- R1: souřadnice z GPS průměru SAMY při otevření okna Nový bod (18. 9. 2026) ----------
        // Dřív: Nový bod → klepnout na „Z průměru GPS“ (i když bylo zvýrazněné jako hlavní) → Uložit.
        // Teď se pole vyplní hned a každou vteřinu se ZPŘESŇUJÍ (průměr roste), dokud uživatel
        // Y/X nepřepíše, nevybere jiný zdroj (mapa, fotka) nebo okno nezavře. Nový bod → Uložit = 2 klepnutí.
        let _agAutoGpsTimer = null;
        function agAutoGpsStart() {
            agAutoGpsStop();
            const y = document.getElementById('custom-y'), x = document.getElementById('custom-x');
            if (!y || !x) return;
            y.dataset.agAuto = '1'; x.dataset.agAuto = '1';
            const stop = function () { delete y.dataset.agAuto; delete x.dataset.agAuto; agAutoGpsStop(); };
            y.addEventListener('input', stop, { once: true }); x.addEventListener('input', stop, { once: true });
            const tick = function () {
                const ov = document.getElementById('custom-modal-overlay');
                if (!ov || ov.style.display === 'none' || y.dataset.agAuto !== '1' || (window._agPointOrigin && window._agPointOrigin !== 'gps-avg')) { agAutoGpsStop(); return; }
                try { fillAveragedGPS(true); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agAutoGps'); }
            };
            tick();
            _agAutoGpsTimer = setInterval(tick, 1000);
        }
        function agAutoGpsStop() { if (_agAutoGpsTimer) { clearInterval(_agAutoGpsTimer); _agAutoGpsTimer = null; } }
        window.agAutoGpsStart = agAutoGpsStart; window.agAutoGpsStop = agAutoGpsStop;
        
        // Nový bod musí být v AR i mapě vidět HNED (terénní bug: aktivní „Hledat konkrétní
        // bod" nebo vypnutý filtr „Vlastní" ho tiše schovaly — vypadalo to, že se bod
        // nevytvořil, a pomohl až restart appky, který hledání resetoval).
        let _saveToastShown = false;   // hlidac, at obecne „Bod ulozen“ neprebije durazneji hlaseni nize
        function ensureFreshPointVisible(pt) {
            // vzdálenost/azimut spočti hned — jinak se dopočítají až s dalším GPS fixem
            try {
                const _anch = !!(window.AGPose && window.AGPose.valid && window.AGPose.originLat != null);
                const _oLat = _anch ? window.AGPose.originLat : userLat, _oLng = _anch ? window.AGPose.originLng : userLng;
                if (_oLat != null && _oLng != null) { pt.currentDist = getDistance(_oLat, _oLng, pt.lat, pt.lng); pt.currentBearing = getBearing(_oLat, _oLng, pt.lat, pt.lng); arPoints.sort((a, b) => (a.currentDist || 0) - (b.currentDist || 0)); }
            } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:ensureFreshPointVisible'); }
            // aktivní hledání jména by nový bod schovalo → zrušit a říct to na rovinu
            if (!agMatchQuery(pt, searchQuery)) {
                const _q = searchQuery; searchQuery = '';
                const _inp = document.getElementById('s-search-name'); if (_inp) _inp.value = '';
                quickToast('Zrušeno hledání „' + _q + '", aby byl nový bod vidět.'); _saveToastShown = true;
            }
            // vypnutý filtr „Vlastní" → bod by nebyl vidět v AR ani v mapě
            if (!filters.custom) {
                filters.custom = true; setStoredData('arFilters12', JSON.stringify(filters));
                const _c1 = document.getElementById('f-custom'); if (_c1) _c1.checked = true;
                const _c2 = document.getElementById('w-f-custom'); if (_c2) _c2.checked = true;
                quickToast('Zapnut druh bodů „Vlastní" — nový bod by jinak nebyl vidět.'); _saveToastShown = true;
            }
            // bod dál, než kam AR ukazuje → vysvětlit (v mapě bod je)
            if (pt.currentDist != null && pt.currentDist > arRadius) {
                quickToast('Bod uložen — je ' + Math.round(pt.currentDist) + ' m daleko, v AR se ukáže do ' + Math.round(arRadius) + ' m. Přibliž se, zvětši viditelnost v Nastavení → Časté, nebo bod zvýrazni pro navigaci.'); _saveToastShown = true;
            }
        }
        // ===== HLIDANI DUPLICIT PRI UKLADANI NOVEHO BODU ==========================
        // Presnost mereni preklepy neodhali. Bod ulozeny 3 cm od uz existujiciho
        // (dvojity tap na Ulozit, druhe zamereni tehoz rohu) i druhy bod se stejnym
        // cislem dosud prosly uplne tise a nasly se az v kancelari nad exportem.
        const _DUP_DIST = 0.15;   // m — pod tim uz clovek stoji na tomtez miste
        function _dupWarning(name, lat, lng) {
            let near = null, nd = Infinity;
            const nameKey = String(name).trim().toLowerCase();
            let sameName = null;
            for (let i = 0; i < persistentCustomPoints.length; i++) {
                const p = persistentCustomPoints[i];
                if (p.lat != null && p.lng != null) {
                    const d = getDistance(lat, lng, p.lat, p.lng);
                    if (d < nd) { nd = d; near = p; }
                }
                if (!sameName && String(p.name).trim().toLowerCase() === nameKey) sameName = p;
            }
            const tooClose = (near && nd < _DUP_DIST) ? near : null;
            if (!tooClose && !sameName) return null;
            const dTxt = nd < 1 ? (Math.round(nd * 100) + ' cm') : (nd.toFixed(2) + ' m');
            let msg = '';
            if (tooClose) {
                msg += 'Jen <b>' + dTxt + '</b> odsud už leží bod <b>„' + _escHtml(tooClose.name) + '"</b>.';
                if (sameName && sameName.id === tooClose.id) msg += ' Vypadá to, že se ukládá dvakrát totéž.';
                else msg += ' Nechceš spíš upravit ten stávající?';
            }
            if (sameName && (!tooClose || sameName.id !== tooClose.id)) {
                if (msg) msg += '<br><br>';
                msg += 'Bod s názvem <b>„' + _escHtml(name) + '"</b> v zakázce už je. Dva body se stejným číslem se v exportu ani v CAD nerozliší.';
            }
            return { title: tooClose ? 'Bod skoro na stejném místě' : 'Název už je použitý', message: msg };
        }
        let _dupAckOnce = false;   // po potvrzeni "Uložit i tak" se saveCustomPoint zavola znovu

        // ⚠ #12: PO RUCNI ZMENE SOURADNICE UZ STARA PROVENIENCE NEPLATI.
        // Editacni vetev saveCustomPoint drive prepsala jen name/lat/lng/vyska/kod —
        // `acc` i `prov` zustavaly z puvodniho mereni. Bod prepsany z papiru nebo
        // z uredniho vypisu se tedy dal tvaril jako "průměr GPS ±0,35 m" a tohle cislo
        // slo do karty bodu, do zurnalu, do protokolu i do firemniho cloudu.
        // Nova presnost pri editaci VZNIKNOUT NEMUZE: tlacitko "Z průměru GPS" sedi
        // v #custom-create-helpers, ktere editCustomPoint schova. Presnost proto
        // poctive zahodime a duvera.js u origin 'edit' rekne, ze cislo neni.
        // POZOR na prejmenovani: kdyz se souradnice ani vyska NEZMENILY, provenienci
        // NECHAVAME — jinak by pouhe prepsani nazvu zahodilo i presnost z kontrolniho
        // mereni (prov.trueAcc), tedy to jedine cislo, ktere opravdu vzniklo merenim.
        // Porovnava se v S-JTSK na dve desetinna mista, tedy PRESNE v tom tvaru, jaky
        // do formulare zapsal editCustomPoint — zpetny prevod pres proj4 by jinak
        // i pri necinnosti vratil rozdil v milimetrech a "zmenu" hlasil vzdycky.
        function _provPoEdici(stary, inputY, inputX, vyska) {
            try {
                const sj = agMistni(stary.lat, stary.lng);
                const stejneYX = sj.y.toFixed(2) === (agOsy().krovak ? Math.abs(inputY) : inputY).toFixed(2)
                    && sj.x.toFixed(2) === (agOsy().krovak ? Math.abs(inputX) : inputX).toFixed(2);
                const staraZ = (stary.vyska == null || !isFinite(stary.vyska)) ? null : Math.round(stary.vyska * 100) / 100;
                if (stejneYX && staraZ === vyska) return null;   // jen prejmenovani/kod -> puvod zustava
                const p = stary.prov || {};
                return { origin: 'edit', ts: Date.now(), acc: null, prevOrigin: p.origin || null, opr: 1 };
            } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:_provPoEdici'); return null; }
        }

        function saveCustomPoint(keepOpen) {
            let name = String(document.getElementById('custom-name').value || '').trim();
            if (!name) name = agNextSerieName() || "Bod";   // prazdne pole: dalsi cislo serie misto kolidujiciho "Bod"
            const kod = String((document.getElementById('custom-kod') || { value: '' }).value || '').trim();
            // ČÍSLA Z FORMULÁŘE: přes agNum() (js/vstupy.js) — česká klávesnice píše
            // desetinnou ČÁRKU a Safari/iOS takové <input type="number"> vrátí jako
            // prázdné. Pole jsou proto type="text" inputmode="decimal" a parsuje se tady.
            let inputY = agNumIn('custom-y'); let inputX = agNumIn('custom-x');
            if (isNaN(inputY) || isNaN(inputX)) {
                // říct KTERÉ pole je špatně — „Vyplňte souřadnice!" u viditelně
                // vyplněného pole byla nejčastější záhada v terénu
                const _bad = [isNaN(inputY) ? 'Y' : null, isNaN(inputX) ? 'X' : null].filter(Boolean).join(' a ');
                const _prazdne = !String((document.getElementById('custom-y') || {}).value || '').trim() && !String((document.getElementById('custom-x') || {}).value || '').trim();
                return agInfo(_prazdne ? 'Vyplň souřadnice Y a X.' : ('Souřadnici ' + _bad + ' se nepodařilo přečíst — zkontroluj, jestli tam není písmeno navíc. Čárka i tečka jsou v pořádku.'));
            }
            let _ll = mistniToLatLng(inputY, inputX); let lng = _ll.lng; let lat = _ll.lat; var _zin = agNumIn('custom-z'); var vyska = isFinite(_zin) ? Math.round(_zin * 100) / 100 : null;
            // #2/#3: nový bod z GPS průměru srovnej Helmertovou lokalizací staveniště (když je aktivní).
            // Jen pro nově měřený GPS bod — ne při editaci ani u ručně zadaných S-JTSK.
            try {
                if (!editingCustomPointId && window._agPointOrigin === 'gps-avg' && window.AGLocalize && window.AGLocalize.active) {
                    var _lc = window.AGLocalize.apply(lat, lng);
                    if (_lc && isFinite(_lc[0]) && isFinite(_lc[1])) { lat = _lc[0]; lng = _lc[1]; if (vyska != null && window.AGLocalize.applyZ) vyska = window.AGLocalize.applyZ(lat, lng, vyska); }
                }
            } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:saveCustomPoint'); }
            // Kontrola az TEDY: souradnice uz jsou po pripadne Helmertove lokalizaci,
            // takze merime vzdalenost k tomu, co se opravdu ulozi. Formular zustava
            // otevreny, takze po potvrzeni staci zavolat funkci znovu — vsechny vstupy
            // se precmou stejne (prevod je deterministicky).
            if (!editingCustomPointId && !_dupAckOnce) {
                const _w = _dupWarning(name, lat, lng);
                if (_w) {
                    // agConfirm bere HTML; agAsk by <b> vyeskapoval na doslovny text
                    const _q = window.agConfirm
                        ? agConfirm({ title: _w.title, message: _w.message, okText: 'Uložit i tak' })
                        : agAsk(_w.message.replace(/<[^>]*>/g, ''), { title: _w.title, okText: 'Uložit i tak' });
                    _q.then(ok => {
                        if (!ok) return;
                        _dupAckOnce = true;
                        try { saveCustomPoint(keepOpen); } finally { _dupAckOnce = false; }
                    });
                    return;
                }
            }
            let savedId = editingCustomPointId;
            _saveToastShown = false;
            // ⚠ #23 ČAS POSLEDNÍ ÚPRAVY (`mts`) PRO FIREMNÍ CLOUD. js/cloud-sync.js řeší
            // konflikty podle „poslední úprava vyhrává", ale bod žádné takové pole neměl —
            // posílal se čas ODESLÁNÍ. Kdo byl den v lese bez signálu, večer po připojení
            // přepsal odpolední opravu z kanceláře. `prov.ts` použít nelze, to je čas
            // VZNIKU bodu (a při pouhém přejmenování se navíc záměrně nemění).
            // Razítko se posouvá při KAŽDÉ editaci, i při přejmenování — pro kolegu je
            // změna názvu stejná změna jako změna souřadnice.
            if (editingCustomPointId) { const idx = persistentCustomPoints.findIndex(p => p.id === editingCustomPointId); let _editProv = null; const _mts = Date.now(); if(idx !== -1) { _editProv = _provPoEdici(persistentCustomPoints[idx], inputY, inputX, vyska); persistentCustomPoints[idx].mts = _mts; persistentCustomPoints[idx].name = name; persistentCustomPoints[idx].lat = lat; persistentCustomPoints[idx].lng = lng; persistentCustomPoints[idx].vyska = vyska; persistentCustomPoints[idx].kod = kod || undefined; if (_editProv) { persistentCustomPoints[idx].prov = _editProv; delete persistentCustomPoints[idx].acc; } } const arIdx = arPoints.findIndex(p => p.id === editingCustomPointId); if (arIdx !== -1) { arPoints[arIdx].mts = _mts; arPoints[arIdx].name = name; arPoints[arIdx].lat = lat; arPoints[arIdx].lng = lng; arPoints[arIdx].vyska = vyska; arPoints[arIdx].kod = kod || undefined; if (_editProv) { arPoints[arIdx].prov = _editProv; delete arPoints[arIdx].acc; } if(arPoints[arIdx].element) { arPoints[arIdx].element.remove(); arPoints[arIdx].element = null; } } } else { const newPoint = { id: 'cp_' + Date.now() + '_' + Math.round(Math.random() * 1e6), name: name, lat: lat, lng: lng, cat: "CUSTOM", type: "custom", mts: Date.now() }; if (vyska != null) newPoint.vyska = vyska; if (kod) newPoint.kod = kod; if (pendingPointAccuracy != null) newPoint.acc = Math.round(pendingPointAccuracy * 100) / 100; newPoint.prov = { origin: (window._agPointOrigin || 'ruc'), ts: Date.now(), opr: 1, acc: (newPoint.acc != null ? newPoint.acc : null) }; if (vyska != null && window._agPointOrigin === 'gps-avg' && (window._agZSrc === 'dmr' || window._agZSrc === 'gps')) newPoint.prov.z = window._agZSrc; persistentCustomPoints.push(newPoint); const _arNew = {...newPoint, hidden: false}; arPoints.push(_arNew); savedId = newPoint.id; try { ensureFreshPointVisible(_arNew); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika'); } try { if (window.AGJournal) window.AGJournal.commit({ op: 'add', id: newPoint.id, after: newPoint, origin: newPoint.prov.origin }); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika'); } } pendingPointAccuracy = null; window._agPointOrigin = null; setStoredData('arCustomPoints12', JSON.stringify(persistentCustomPoints));
            saveNewPointDoc(savedId);
            try { if (window.AGDraft) AGDraft.clear('novy-bod'); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika'); }   // rozepsany bod je ulozeny -> draft pryc
            const _wasEdit = !!editingCustomPointId;
            // serii posouva jen NOVY bod — prejmenovani stareho bodu na "500" by jinak
            // preskocilo cislovani rozdelane rady
            if (!_wasEdit) _serieSaveFromName(name);
            if (kod) agKodRemember(kod);
            agVibe(30);                                     // hmatove potvrzeni ulozeni (v rukavicich/na slunci)
            const _next = (keepOpen && !_wasEdit);
            drawAllMarkersOnMap(); if (!_next) closeCustomModal(); initARMarkers(); if (userLat && userLng) { updateInfoPanel(); } fixAppLayout();
            if (_next) { agPrepNextPoint(); quickToast('Bod „' + name + '" uložen — formulář je připravený na další číslo.'); }
            else if (!_wasEdit && !_saveToastShown && userLat && userLng) quickToast('Bod „' + name + '" uložen.');
            // BEZ GPS FIXU (offline/uvnitř): mapa by mohla mířit úplně jinam a v AR se bez
            // polohy nic nevykreslí — vycentrujeme mapu na nový bod a řekneme to na rovinu.
            if (!userLat || !userLng) { try { map.setView([lat, lng], Math.max(map.getZoom(), 17), { animate: false }); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika'); } quickToast('Bod uložen a je v mapě. V AR se ukáže, až telefon určí polohu (GPS).'); }
        }
        // Popis + fotka zadané při TVORBĚ bodu (formulář Vložit bod) -> foto-dokumentace bodu
        // (stejné úložiště jako na kartě bodu: savePointDoc v kalkulacka.js).
        function saveNewPointDoc(id) {
            try {
                const ta = document.getElementById('custom-note');
                const note = ta ? ta.value.trim() : '';
                const photo = window._agNewPtPhoto || null;
                if (!id || (!note && !photo) || typeof savePointDoc !== 'function' || typeof loadPointDoc !== 'function') { window._agNewPtPhoto = null; return; }
                loadPointDoc(id).then(doc => {
                    doc = (typeof _normalizeDoc === 'function' ? _normalizeDoc(doc || {}) : (doc || { photos: [] }));
                    if (!Array.isArray(doc.photos)) doc.photos = [];
                    if (note) doc.note = note;
                    if (photo && doc.photos.length < 3) doc.photos.push(photo);
                    doc.t = Date.now();
                    savePointDoc(id, doc);
                });
                window._agNewPtPhoto = null;
            } catch (e) { window._agNewPtPhoto = null; }
        }
        // náhled + zmenšení fotky přiložené ve formuláři nového bodu
        function agNewPointPhoto(event) {
            const file = event.target.files && event.target.files[0]; event.target.value = '';
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    let dataUrl = null;
                    try { dataUrl = (typeof _photoToDataUrl === 'function') ? _photoToDataUrl(img) : null; } catch (err) { window.AG && AG.swallow && AG.swallow(err, 'logika:onload'); }
                    if (!dataUrl) { agInfo('Fotku se nepodařilo zpracovat.'); return; }
                    window._agNewPtPhoto = dataUrl;
                    const pv = document.getElementById('custom-photo-note');
                    if (pv) { pv.style.display = 'block'; pv.innerHTML = 'Fotka přiložena ✓ <button type="button" onclick="window._agNewPtPhoto=null; this.parentNode.style.display=\'none\';" style="border:none; background:rgba(255,255,255,0.12); color:inherit; border-radius:99px; padding:3px 10px; margin-left:6px; cursor:pointer;">Odebrat</button>'; }
                };
                img.onerror = () => agInfo('Soubor není platný obrázek.');
                img.src = e.target.result;
            };
            reader.readAsDataURL(file);
        }


        // ČÍSLO BODU z atributů služby. TB/ZhB: CISLO je číslo na triangulačním listu a
        // PŘIDRUŽENÝ (zajišťovací) bod má TOTÉŽ číslo + pořadové PL → „19.3" (jinak by
        // v mapě stály tři body „19" vedle sebe — 16. 9. 2026). Prázdné = „Bod".
        function extractPointNumber(props) {
            if (!props) return "Bod";
            const upperProps = {}; for (let key in props) upperProps[key.toUpperCase()] = props[key];
            const ok = (v) => v != null && String(v).trim() !== "" && String(v).trim() !== "Null";
            let name = null;
            for (const k of ['CISLO', 'CISLO_BODU', 'VLASTNI_CISLO', 'OZNACENI', 'UPLNE_CISLO', 'NAZEV']) { if (ok(upperProps[k])) { name = String(upperProps[k]).trim(); break; } }
            if (name == null) return "Bod";
            const pl = parseInt(upperProps['PL'], 10);
            if (ok(upperProps['ZTLTL']) && pl > 0 && name.indexOf('.') < 0) name += '.' + pl;
            return name;
        }
        // VZDALENOST — pocita GeoCore (jediny autoritativni prevod, testovany proti
        // geodetice WGS84 v tests/cases-geo.js). Fallback nize je pro pripad bez geo-core.js.
        //
        // CHYBA (opraveno): drive tady bylo pevne R = 6371e3, tedy GLOBALNI stredni polomer
        // Zeme. V sirkach CR je skutecny (Gaussuv) polomer ~6382 km, takze KAZDA vzdalenost
        // v appce vychazela systematicky KRATKA o ~1700 ppm — vcetne cisla na stitku AR
        // znacky, podle ktereho se v terenu dohledava bod:
        //      100 m -> -17 cm      200 m -> -34 cm      500 m -> -85 cm      1 km -> -1,7 m
        // Nove Gaussuv polomer ve stredni sirce obou bodu -> chyba < 32 ppm (0,65 cm na 200 m).
        function getDistance(lat1, lon1, lat2, lon2) {
            if (typeof GeoCore !== 'undefined' && GeoCore.getDistance) return GeoCore.getDistance(lat1, lon1, lat2, lon2);
            const _A = 6378137.0, _E2 = 0.00669438002290;          // GRS80
            const sm = Math.sin(((lat1 + lat2) / 2) * Math.PI / 180);
            const w2 = 1 - _E2 * sm * sm, w = Math.sqrt(w2);
            const R = Math.sqrt((_A * (1 - _E2) / (w2 * w)) * (_A / w));   // sqrt(M*N) ve stredni sirce
            const f1 = lat1 * Math.PI/180, f2 = lat2 * Math.PI/180;
            const df = (lat2-lat1) * Math.PI/180, dl = (lon2-lon1) * Math.PI/180;
            const a = Math.sin(df/2) * Math.sin(df/2) + Math.cos(f1) * Math.cos(f2) * Math.sin(dl/2) * Math.sin(dl/2);
            return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
        }
        function getBearing(lat1, lon1, lat2, lon2) { const toRad = deg => deg * Math.PI / 180; const toDeg = rad => rad * 180 / Math.PI; const dLon = toRad(lon2 - lon1); const y = Math.sin(dLon) * Math.cos(toRad(lat2)); const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon); return (toDeg(Math.atan2(y, x)) + 360) % 360; }
        // rozdil dvou azimutu normalizovany do <-180, 180>
        function angDiff(a, b) { return ((a - b + 540) % 360) - 180; }
        // cyklicke vyhlazeni uhlu (resi prechod 359 -> 0); alpha 0..1 (vyssi = rychlejsi)
        function smoothAngle(prev, next, alpha) { if (prev === null) return ((next % 360) + 360) % 360; return ((prev + alpha * angDiff(next, prev)) % 360 + 360) % 360; }
        // MAGNETICKA DEKLINACE: kompas (senzor) meri magneticky sever, ale azimuty (getBearing)
        // pocitame k zemepisnemu severu. V CR je deklinace ~+5-6 vychodne a roste -> bez korekce
        // systematicka chyba smeru. Aproximace WMM2025 (linearni fit pro CR), driftuje +0.13 /rok.
        function getDeclination(lat, lng) {
            if (typeof GeoCore !== 'undefined' && GeoCore.declination) return GeoCore.declination(lat, lng); // + clamp na bbox CR
            const now = new Date(); const year = now.getFullYear() + now.getMonth() / 12;
            return 5.65 + 0.25 * (lng - 15.5) - 0.05 * (lat - 49.8) + 0.13 * (year - 2025);
        }
        // VYSKA: coords.altitude je elipsoidicka (WGS84). Pro Bpv (vyska nad morem v CR) odecist
        // undulaci kvazigeoidu CR-2005 (~44-47 m). Linearni aproximace, presnost ~1-2 m
        // (hluboko pod svislou chybou telefonni GPS), odstranuje systematicky posun ~45 m.
        // UNDULACE GEOIDU: vzorec (±1–2 m) zpřesněný nejbližším bodem ČÚZK určeným
        // v ETRS89 (HEL − Bpv, viz agGeoidLocal) — přenáší se rozdíl vůči vzorci,
        // takže sklon geoidu mezi bodem a místem drží vzorec a hodnotu bod.
        // VÝŠKA SMÍ DO BODU, AŽ KDYŽ JE ČÍM JI POČÍTAT (v461). Mimo Česko platí světový geoid; než se první
        // vteřiny stáhne, počítal se český vzorec a výška byla o 3–7 m vedle (Košice 7,4 m) — napořád.
        window.agGeoidHotovy = function () {
            try { if (window.AGSour && AGSour.kod() !== 'CZ' && window.AGGeoid && !AGGeoid.nacteno()) { AGGeoid.tahni(); return false; } } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agGeoidHotovy'); }
            return true;
        };
        // změna geoidu během průměrování: staré vzorky výšky jsou z jiného vzorce (iPhone ji z něj přepočítává)
        ['ag:geoid', 'ag:zeme'].forEach(u => document.addEventListener(u, () => { try { gpsSamples.forEach(s => { s.alt = null; }); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:vyskyZnovu'); } }));
        function getGeoidUndulation(lat, lng) {
            const vz = (typeof GeoCore !== 'undefined' && GeoCore.geoidUndulation) ? GeoCore.geoidUndulation(lat, lng) : (45.5 + 0.55 * (lng - 15.5) - 0.4 * (lat - 49.8));
            try {
                const loc = window.agGeoidLocal ? window.agGeoidLocal(lat, lng) : null;
                if (loc && loc.N != null && isFinite(loc.N) && Math.abs(loc.N - 45) < 5) {
                    const vzBod = (typeof GeoCore !== 'undefined' && GeoCore.geoidUndulation) ? GeoCore.geoidUndulation(loc.lat, loc.lng) : (45.5 + 0.55 * (loc.lng - 15.5) - 0.4 * (loc.lat - 49.8));
                    return loc.N + (vz - vzBod);
                }
            } catch (e) { /* vzorec stačí */ }
            return vz;
        }
        // ============================================================================
        // AGPose — JEDINÝ zdroj pravdy o poloze/orientaci "stanoviska" pro AR i měřické
        // moduly. Dřív se přesná póza z resekce (solveResection) spočítala a ZAHODILA;
        // AR dál kotvilo na syrový GPS fix a značky tančily ±3–7 m. Teď: resekce nastaví
        // origin, renderAR z něj čte a syrová GPS slouží jen jako "drift detektor".
        // Priorita zdrojů: resection > (gps s ref-shiftem) > raw. Vše 100% offline.
        // ============================================================================
        window.AGPose = window.AGPose || (function () {
            var P = {
                originLat: null, originLng: null, originZ: null,
                headingOffset: 0, posSigma: null, eyeH: null,
                source: 'gps', ts: 0, valid: false, note: ''
            };
            function _ensureBadge() {
                var el = document.getElementById('agpose-badge');
                if (el) return el;
                if (!document.getElementById('agpose-badge-css')) {
                    var st = document.createElement('style'); st.id = 'agpose-badge-css';
                    st.textContent = '#agpose-badge{position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 54px);z-index:640;display:none;align-items:center;gap:7px;'
                        + 'background:rgba(16,32,22,.82);color:#d7ffe6;border:1px solid rgba(52,211,153,.5);border-radius:99px;padding:5px 6px 5px 12px;font-size:calc(12.5px * var(--ag-font-scale, 1));font-weight:600;'
                        + 'backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);box-shadow:0 4px 16px rgba(0,0,0,.35);pointer-events:auto;}'
                        + '#agpose-badge .dot{width:8px;height:8px;border-radius:50%;background:#34d399;box-shadow:0 0 8px #34d399;animation:agposePulse 1.8s ease-in-out infinite;}'
                        + '#agpose-badge button{border:none;background:rgba(255,255,255,.14);color:#fff;border-radius:99px;padding:3px 9px;font-size:calc(11.5px * var(--ag-font-scale, 1));cursor:pointer;font-weight:600;}'
                        + '@keyframes agposePulse{0%,100%{opacity:1}50%{opacity:.35}}'
                        + 'body.left-hand #agpose-badge{}';
                    (document.head || document.documentElement).appendChild(st);
                }
                el = document.createElement('div'); el.id = 'agpose-badge';
                (document.body || document.documentElement).appendChild(el);
                return el;
            }
            function _badge() {
                var el = _ensureBadge();
                if (!el) return;
                if (P.valid && P.source === 'resection') {
                    el.style.display = 'flex';
                    el.innerHTML = '<span class="dot"></span>Zakotveno · resekce'
                        + (P.posSigma != null ? ' ±' + P.posSigma.toFixed(2) + ' m' : '')
                        + '<button type="button" onclick="window.AGPose.clear(true)">zrušit</button>';
                } else { el.style.display = 'none'; }
            }
            P.set = function (pose) {
                if (!pose || pose.originLat == null || pose.originLng == null) return;
                P.originLat = pose.originLat; P.originLng = pose.originLng;
                P.originZ = (pose.originZ != null) ? pose.originZ : null;
                P.posSigma = (pose.posSigma != null) ? pose.posSigma : null;
                P.eyeH = (pose.eyeH != null) ? pose.eyeH : null;
                P.headingOffset = (pose.headingOffset != null) ? pose.headingOffset : 0;
                P.source = pose.source || 'resection';
                P.note = pose.note || '';
                P.ts = Date.now(); P.valid = true;
                // #3 drift baseline: ulož GPS polohu V OKAMŽIKU zakotvení. Drift pak měříme jako
                // posun GPS_teď vs GPS_baseline (skutečná chůze), NE vzdálenost origin↔GPS (to je jen
                // velikost GPS biasu, kterou resekce právě opravila → jinak by se dobrá resekce hned smazala).
                P.gpsBaseLat = (typeof userLat === 'number' && isFinite(userLat)) ? userLat : null;
                P.gpsBaseLng = (typeof userLng === 'number' && isFinite(userLng)) ? userLng : null;
                P._driftFixes = 0;
                // #10: přepočítej AR vzdálenosti/azimuty HNED z nového originu, ať značky neskáčou až po dalším GPS fixu
                try { if (typeof arPoints !== 'undefined' && arPoints && arPoints.length && typeof getBearing === 'function') { arPoints.forEach(function (p) { p.currentDist = getDistance(P.originLat, P.originLng, p.lat, p.lng); p.currentBearing = getBearing(P.originLat, P.originLng, p.lat, p.lng); }); window._lastCalcAnchored = true; } } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:set'); }
                try { window.dispatchEvent(new CustomEvent('agpose:change', { detail: { valid: true, source: P.source } })); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:set'); }
                _badge();
            };
            // vrací [lat,lng] originu když platný, jinak fallback (typicky syrová GPS)
            P.origin = function (fallLat, fallLng) {
                return (P.valid && P.originLat != null) ? [P.originLat, P.originLng] : [fallLat, fallLng];
            };
            P.clear = function (userInitiated) {
                var was = P.valid;
                P.valid = false; P.source = 'gps'; P.originLat = P.originLng = P.originZ = P.posSigma = null;
                P.gpsBaseLat = P.gpsBaseLng = null; P._driftFixes = 0;
                // #10: zpět na syrovou GPS — přepočítej hned
                try { if (typeof arPoints !== 'undefined' && arPoints && arPoints.length && typeof getBearing === 'function' && typeof userLat === 'number' && userLat != null) { arPoints.forEach(function (p) { p.currentDist = getDistance(userLat, userLng, p.lat, p.lng); p.currentBearing = getBearing(userLat, userLng, p.lat, p.lng); }); window._lastCalcAnchored = false; } } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:clear'); }
                if (was) { try { window.dispatchEvent(new CustomEvent('agpose:change', { detail: { valid: false } })); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:clear'); } }
                _badge();
                if (userInitiated && typeof quickToast === 'function') quickToast('Kotvení zrušeno — AR jede zpět z GPS.');
            };
            // drift detektor: volá se s každým GPS fixem. Měří posun GPS_teď vs GPS_baseline
            // (z okamžiku zakotvení) = skutečná chůze. Práh 8 m je nad běžným šumem telefonní
            // GPS (posSigma resekce sem NEpatří — to je bias, ne pohyb). Když baseline chybí,
            // doplní se z prvního fixu (žádné falešné smazání).
            P._driftFixes = 0;
            P.checkDrift = function (lat, lng) {
                if (!P.valid || P.source !== 'resection' || lat == null) return;
                if (typeof getDistance !== 'function') return;
                if (P.gpsBaseLat == null || P.gpsBaseLng == null) { P.gpsBaseLat = lat; P.gpsBaseLng = lng; return; }
                var d = getDistance(P.gpsBaseLat, P.gpsBaseLng, lat, lng);
                var thr = 8;
                if (d > thr) {
                    // hystereze: 3 fixy za sebou mimo práh, ať nás nerozhodí jeden výstřel GPS
                    if (++P._driftFixes >= 3) {
                        P._driftFixes = 0;
                        P.clear(false);
                        if (typeof quickToast === 'function') quickToast('Odešel jsi ze stanoviska — AR zpět na GPS. Znovu zakotvi resekcí.');
                    }
                } else { P._driftFixes = 0; }
            };
            return P;
        })();
        // ROBUSTNI PRUMEROVANI GPS: median + MAD filtr hrubych chyb (prumer i 2-sigma prah
        // si outlier nafoukne sam, median ne), pak vazeny prumer podle hlasene presnosti fixu.
        // sterr pocitame z efektivniho n (po sobe jdouci fixy jsou korelovane, nejsou nezavisle).
        function _median(arr) { const a = arr.slice().sort((p, q) => p - q); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
        function updateGpsAveraging(lat, lng, acc, speed, alt, altAcc) {
            // ⚠ #2 RUCNI POLOHA (js/poloha-z-mapy.js): do prumeru padala pri KAZDEM fixu
            // tataz rucne zadana souradnice (volajici uz userLat/userLng prepsal), takze
            // sigma vysla 0 a appka u bodu trefeneho prstem hlasila "prumer z 300 mereni,
            // ⌀ ±0,30 m". Vzorky proto nesbirame vubec a vysledek drzi rovnou odecet
            // z mapy — vcetne jeho vlastni, poctive horsi presnosti.
            const _mpu = window.AGManualPos;
            if (_mpu && _mpu.active && _mpu.lat != null) {
                gpsSamples = [];
                gpsAvgResult = { lat: _mpu.lat, lng: _mpu.lng, n: 0, total: 0, sigma: null, sterr: _mpu.acc, acc: _mpu.acc, coarse: false, alt: null, altSterr: null, altN: 0, manual: true, ts: Date.now() };
                if (typeof updateGpsAvgPanel === 'function') updateGpsAvgPanel();
                return;
            }
            // HRUBY FIX: presnost horsi nez GPS_COARSE_ACC = sitova/fused poloha (Wi-Fi/cell), ne
            // realny satelitni GNSS. Takove vzorky do presneho prumeru NEpoustime — jinak vyleze
            // klidne +-17 m i na otevrenem poli (garbage in). Misto toho oznacime stav "coarse"
            // a appka rekne "cekam na satelitni fix". Mame-li uz dobre vzorky, hruby fix ignorujeme.
            const GPS_COARSE_ACC = 20;
            if (acc && acc > GPS_COARSE_ACC) {
                if (!gpsSamples.length) { gpsAvgResult = { coarse: true, acc: acc, n: 0, total: 0, manual: false, ts: Date.now() }; if (typeof updateGpsAvgPanel === 'function') updateGpsAvgPanel(); }
                return;
            }
            if (gpsSamples.length) {
                const ref = gpsAvgResult || gpsSamples[gpsSamples.length - 1];
                const moved = getDistance(ref.lat, ref.lng, lat, lng);
                // Reset prumeru jen na SKUTECNY pohyb (chuze dle rychlosti), NE na ojedinely
                // skok GPS sumu pri slabem signalu — jinak se prumer nikdy nenaakumuluje prave
                // tam, kde je signal nejhorsi (u zastavby/lesa). Prah skoku skalujeme hlasenou
                // presnosti a vyzadujeme 2 po sobe jdouci skoky, nez zahodime nasbirane vzorky
                // (ojedinely spike stejne odfiltruje MAD orez nize).
                const walking = (speed != null && isFinite(speed) && speed > 0.5);
                const jumpThr = Math.max(15, 3 * (acc || 5));
                if (walking) { gpsSamples = []; _gpsJump = 0; }
                else if (moved > jumpThr) { if (++_gpsJump >= 2) { gpsSamples = []; _gpsJump = 0; } }
                else { _gpsJump = 0; }
            }
            gpsSamples.push({ t: Date.now(), lat: lat, lng: lng, acc: (acc || 0), alt: (alt != null && isFinite(alt) ? alt : null), altAcc: (altAcc != null && isFinite(altAcc) ? altAcc : null) });
            if (gpsSamples.length > 300) gpsSamples.shift();
            const total = gpsSamples.length;
            // lokalni rovinne souradnice v metrech (kolem prvniho vzorku); poloměry
            // křivosti elipsoidu místo konstanty 111320 (ta má ~0,15 % systematickou chybu)
            const lat0 = gpsSamples[0].lat, lng0 = gpsSamples[0].lng;
            const _mpd = GeoCore.metersPerDeg(lat0);
            const mLat = _mpd.lat, mLng = _mpd.lng;
            let used = gpsSamples.map(s => ({ s: s, x: (s.lng - lng0) * mLng, y: (s.lat - lat0) * mLat }));
            let cx = _median(used.map(p => p.x)), cy = _median(used.map(p => p.y));
            for (let it = 0; it < 3 && used.length >= 5; it++) {
                const r = used.map(p => Math.hypot(p.x - cx, p.y - cy));
                const thr = Math.max(3 * 1.4826 * _median(r), 1.5); // prah min 1.5 m, at nezahazujeme bezny sum
                const inl = used.filter((p, i) => r[i] <= thr);
                if (inl.length < 3 || inl.length === used.length) { if (inl.length >= 3) used = inl; break; }
                used = inl;
                cx = _median(used.map(p => p.x)); cy = _median(used.map(p => p.y));
            }
            // VAHA VZORKU = 1/acc² (hlasena presnost)  ×  vaha USTALENI (delka mereni).
            // Prvni sekundy po zacatku serie jsou nejhorsi: telefonem se jeste hybe,
            // prijimac dopocitava ionosfericky model a multipath filtr, drzi se v ruce.
            // Cim dele lezi na miste, tim vic vzorku dava a tim je kazdy z nich vic
            // "usazeny" -> vaha roste linearne z SETTLE_MIN na 1 za SETTLE_FULL sekund.
            // Vazi se CAS OD ZACATKU SERIE (ne poradi vzorku): pri prerusovanem signalu
            // se pocet fixu a doba mereni rozchazeji, a rozhoduje doba.
            const SETTLE_MIN = 0.25, SETTLE_FULL = 60;
            const _t0s = used.reduce((mn, p) => Math.min(mn, p.s.t || 0), Infinity);
            const _settle = (s) => {
                const age = ((s.t || 0) - _t0s) / 1000;
                if (!isFinite(age) || age <= 0) return SETTLE_MIN;
                return SETTLE_MIN + (1 - SETTLE_MIN) * Math.min(1, age / SETTLE_FULL);
            };
            let sw = 0, swx = 0, swy = 0;
            used.forEach(p => { const w = _settle(p.s) / Math.pow(Math.max(p.s.acc || 5, 1), 2); sw += w; swx += w * p.x; swy += w * p.y; });
            const wx = swx / sw, wy = swy / sw;
            // sigma kolem TEHOZ stredu, ktery hlasime (vazeny prumer), s N-2 stupni
            // volnosti (2D stred). Drive se pocitalo kolem prumeru, ale delilo plnym N.
            const _resX = used.map(p => p.x - wx), _resY = used.map(p => p.y - wy);
            const sigma = Math.sqrt(_resX.reduce((a, v, i) => a + v * v + _resY[i] * _resY[i], 0) / Math.max(1, used.length - 2));
            // Efektivni pocet NEZAVISLYCH vzorku: fixy 1 Hz jsou silne korelovane
            // (multipath se dekoreluje az za desitky sekund). Lag-1 autokorelace
            // rezidui + cap podle delky mereni (tau ~30 s). Drive N/4 — ~10x optimisticke.
            const neff = GeoCore.effectiveN(_resX, _resY, used.map(p => p.s.t || 0), 30);
            // POZOR na falesnou presnost: sterr je jen VNITRNI rozptyl prumeru. Mobilni GNSS bez
            // RTK ma ale dominantni SYSTEMATICKOU slozku (multipath/troposfera/konstelace), kterou
            // prumerovani NEodstrani. Proto sterr zdola omezime podilem nejlepsi hlasene presnosti
            // podle DOBY mereni (GeoCore.dnoPrumeru), at panel po 15 s nehlasi metr tam, kde je jich pet.
            const bestAcc = used.reduce((m, p) => Math.min(m, (p.s.acc || 99)), 99);
            const _dnoK = GeoCore.dnoPrumeru((used.reduce((m, p) => Math.max(m, p.s.t || 0), 0) - _t0s) / 1000);
            const sterrFloor = Math.max(_dnoK * bestAcc, 0.2);
            const sterr = Math.max(sigma / Math.sqrt(neff), sterrFloor);
            const meanAcc = used.reduce((a, p) => a + (p.s.acc || 0), 0) / used.length;
            // --- VYSKA (Z): robustni prumer ELIPSOIDICKE vysky z dobrych (polohove inlier) fixu.
            // Svisla GPS chyba je 1.5-3x horsi nez vodorovna -> stejne jako polohu ji prumerujeme
            // (median + MAD orez svislych outlieru, vazeny prumer podle altitudeAccuracy). Prevod na
            // Bpv (odecet undulace geoidu) az pri vyplneni do bodu. alt==null (desktop) -> neurci se.
            let altMean = null, altSterr = null, altN = 0;
            {
                let aS = used.map(p => p.s).filter(s => s.alt != null && isFinite(s.alt));
                if (aS.length >= 2) {
                    const amed = _median(aS.map(s => s.alt));
                    if (aS.length >= 5) {
                        const athr = Math.max(3 * 1.4826 * _median(aS.map(s => Math.abs(s.alt - amed))), 1.0); // min 1 m svisle
                        const inl = aS.filter(s => Math.abs(s.alt - amed) <= athr);
                        if (inl.length >= 3) aS = inl;
                    }
                    let asw = 0, asum = 0;
                    // stejne vazeni ustalenim jako u polohy (svisla slozka se usazuje jeste dele)
                    aS.forEach(s => { const w = _settle(s) / Math.pow(Math.max(s.altAcc || 10, 1), 2); asw += w; asum += w * s.alt; });
                    altMean = asum / asw;
                    const _resZ = aS.map(s => s.alt - altMean);
                    const asig = Math.sqrt(_resZ.reduce((a, v) => a + v * v, 0) / Math.max(1, aS.length - 1));
                    // svisla chyba je korelovana jeste silneji nez poloha (ionosfera) -> tau 45 s
                    const neffV = GeoCore.effectiveN(_resZ, null, aS.map(s => s.t || 0), 45);
                    const bestAltAcc = aS.reduce((mn, s) => Math.min(mn, (s.altAcc || 99)), 99);
                    altSterr = Math.max(asig / Math.sqrt(neffV), Math.max(Math.max(0.5, _dnoK) * bestAltAcc, 0.4));
                    altN = aS.length;
                }
            }
            // ⚠ #22: `ts` je RAZITKO CERSTVOSTI vysledku. Kdyz GPS prestane dodavat fixy
            // (auto, tunel, iOS suspend), updateGpsAveraging se prestane volat a tenhle
            // objekt drzi starou hodnotu donekonecna — cetlo ho ale devet modulu bez
            // jakekoli brany (protokol vytyceni, Helmert, offset, kontrola vrstvy...),
            // takze do dokumentu na stavbu slo cislo z jine hodiny. Ptejte se agAvgFresh().
            gpsAvgResult = { lat: lat0 + wy / mLat, lng: lng0 + wx / mLng, n: used.length, total: total, sigma: sigma, sterr: sterr, acc: meanAcc, coarse: false, alt: altMean, altSterr: altSterr, altN: altN, manual: false, ts: Date.now() };
            if (typeof updateGpsAvgPanel === 'function') updateGpsAvgPanel();
        }
        // SPOLECNA BRANA CERSTVOSTI pro vsechny ctenare gpsAvgResult (#22). Vraci false
        // i pro rucni polohu z mapy tam, kde volajici chce jen skutecne mereni
        // (`agAvgFresh(15000, true)`); bez druheho argumentu rucni poloha projde, protoze
        // je to platna — jen jinak vznikla — poloha.
        window.agAvgFresh = function (maxMs, jenMereni) {
            const r = gpsAvgResult;
            if (!r || !r.ts) return false;
            if (jenMereni && r.manual) return false;
            return (Date.now() - r.ts) < (maxMs || 15000);
        };

        // FETCH s timeoutem: aby se stahovani nezaseklo navzdy, kdyz CUZK neodpovida.
        // Pri chybe site/timeoutu nastavi lastFetchNetworkError a chybu znovu vyhodi (puvodni try/catch ji spolkne).
        let lastFetchNetworkError = false;
        let lastFetchServerError = false;   // HTTP 4xx/5xx/429 nebo ArcGIS {error} — ODLISENO od "prazdna oblast"
        function fetchWithTimeout(url, ms = 12000) {
            const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), ms);
            return fetch(url, { signal: ctrl.signal })
                .catch(err => { lastFetchNetworkError = true; throw err; })
                .finally(() => clearTimeout(t));
        }
        function _sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
        // Robustni nacteni JSON z CUZK: kontroluje response.ok i ArcGIS chybu (HTTP 200 s {error}),
        // s retry+backoffem na docasne chyby (429/5xx/timeout). Vraci data nebo null (a nastavi flag).
        // DRIVE: response.json() se volalo na cokoliv -> 429/HTML chyba spadla do prazdneho catch a
        // vypadala jako "zadne body", takze limit/vypadek byl k nerozeznani od prazdne oblasti.
        async function _cuzkFetchJson(url, tries = 3) {
            let delay = 600;
            for (let attempt = 1; attempt <= tries; attempt++) {
                try {
                    const res = await fetchWithTimeout(url);
                    if (!res.ok) {
                        if ((res.status === 429 || res.status >= 500) && attempt < tries) { await _sleep(delay); delay *= 2; continue; }
                        lastFetchServerError = true; return null;
                    }
                    let data;
                    try { data = await res.json(); }
                    catch (e) { if (attempt < tries) { await _sleep(delay); delay *= 2; continue; } lastFetchServerError = true; return null; }
                    if (data && data.error) { if (attempt < tries) { await _sleep(delay); delay *= 2; continue; } lastFetchServerError = true; return null; }
                    return data;
                } catch (e) {
                    // sit/timeout: fetchWithTimeout uz nastavil lastFetchNetworkError
                    if (attempt < tries) { await _sleep(delay); delay *= 2; continue; }
                    return null;
                }
            }
            return null;
        }
        // stabilni ID z polohy bodu -> pri opakovanem fetchi si bod udrzi stejne id (zvyrazneni, detail)
        function stableId(lat, lng) { return 'p_' + lat.toFixed(6) + '_' + lng.toFixed(6); }
        // BODY ULOŽENÉ STARŠÍ VERZÍ APPKY (16. 9. 2026): tíhový bod měl cat 'TB' a
        // přidružený bod k TB jméno bez pořadového čísla („19" místo „19.3"). Bez
        // převodu by se po stažení objevil vedle starého nový bod se správným jménem.
        function agCuzkMigrujBod(p) {
            try {
                if (!p || p.cat === 'CUSTOM') return;
                if (p.vrstva === 48 || /t[íi]hov/i.test(p.druh || '')) { p.cat = 'TIHA'; p.type = 'tihovy'; }
                if (!p.rawData) return;
                // jméno přepočítat jen u TB/ZhB (pořadové číslo přidruženého bodu) — jinde
                // by se mohlo přepsat jméno, které si uživatel ručně upravil
                if (p.cat === 'TB' || p.cat === 'ZHB') { const nm = extractPointNumber(p.rawData); if (nm && nm !== 'Bod' && nm !== p.name) p.name = nm; }
            } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:migrujBod'); }
        }

        // ============================================================================
        // BODOVÁ POLE ČÚZK — CO KTERÁ VRSTVA SLUŽBY ZNAMENÁ (ověřeno 15. 9. 2026
        // proti ags.cuzk.gov.cz/arcgis/rest/services/BodovaPole/MapServer).
        // ⚠⚠ Do 15. 9. 2026 appka stahovala vrstvy [1, 2, 4, 5, 6] a třídila je
        //   „1 = TB, 2 = ZhB, 4/5 = nivelace". Číslování služby ale je jiné:
        //   1 = POPISKY stanic CZEPOS, 2/4 = ZPBP (trigonometrické) v ETRS89,
        //   5 = jen popisky, 6 = přidružený bod. Zhušťovací body (22–40), PPBP (42),
        //   nivelace (44/46) ani tíhové body (48) se přes vrstvy nestahovaly vůbec
        //   — zachraňoval to jen záložní identify(layers=all), který je ale třídil
        //   podle téhož špatného klíče: trigonometrický bod skončil jako „ZhB",
        //   ZhB jako „PBPP" a ZRUŠENÉ body (vrstvy 10–16, 30–36) se ukazovaly
        //   jako platné. Tahle tabulka je teď JEDINÉ místo, kde se o vrstvě
        //   rozhoduje; čte ji fetchGeodata, js/cadastre-area.js i balíčky oblastí.
        //   cat = kategorie appky (filtry, barvy, ikony), druh = text do karty,
        //   etrs = souřadnice B/L/HEL jsou přímo ETRS89 (kotva pro GNSS),
        //   zrus = zrušený bod (nezobrazuje se), lbl = jen popisky (duplikát).
        //   ⚠ LICHÉ VRSTVY 3–49 = „Čísla bodů …" (popisky). identify(layers=all) je vrací
        //   taky — do 16. 9. 2026 tu chyběly, padaly na heuristiku a POPISEK ZRUŠENÉHO
        //   bodu (11, 13, 15, 17, 31–37) se ukazoval jako platný „PBPP" (ověřeno: TB 39
        //   na TL 1420, vrstva 10 zrušený + 11 popisek → v mapě bod 39). Doplněné níž.
        const AG_CUZK_VRSTVY = {
            0: { lbl: 1 }, 1: { lbl: 1 },                                   // stanice CZEPOS — na střechách, ne v terénu
            2: { cat: 'TB', druh: 'Trigonometrický bod (ZPBP) — ETRS89 static', etrs: 1 },
            4: { cat: 'TB', druh: 'Trigonometrický bod (ZPBP) — ETRS89 RTK', etrs: 1 },
            6: { cat: 'TB', druh: 'Přidružený bod k TB — ETRS89', etrs: 1 },
            8: { cat: 'TB', druh: 'Přidružený bod k TB — ETRS89 RTK', etrs: 1 },
            10: { zrus: 1 }, 12: { zrus: 1 }, 14: { zrus: 1 }, 16: { zrus: 1 },
            18: { cat: 'TB', druh: 'Trigonometrický bod (ZPBP)' },
            20: { cat: 'TB', druh: 'Přidružený bod k TB' },
            22: { cat: 'ZHB', druh: 'Zhušťovací bod — ETRS89 static', etrs: 1 },
            24: { cat: 'ZHB', druh: 'Zhušťovací bod — ETRS89 RTK', etrs: 1 },
            26: { cat: 'ZHB', druh: 'Přidružený bod k ZhB — ETRS89', etrs: 1 },
            28: { cat: 'ZHB', druh: 'Přidružený bod k ZhB — ETRS89 RTK', etrs: 1 },
            30: { zrus: 1 }, 32: { zrus: 1 }, 34: { zrus: 1 }, 36: { zrus: 1 },
            38: { cat: 'ZHB', druh: 'Zhušťovací bod' },
            40: { cat: 'ZHB', druh: 'Přidružený bod k ZhB' },
            42: { cat: 'PBPP', druh: 'Podrobný polohový bod (PPBP)' },
            44: { cat: 'NIVEL', druh: 'Základní nivelační bod (ZVBP)' },
            46: { cat: 'NIVEL', druh: 'Podrobný nivelační bod (PVBP)' },
            // TÍHOVÝ BOD = VLASTNÍ KATEGORIE (16. 9. 2026, uživatel: „ať se mi nezobrazují
            // jako polohové body"). Dřív cat 'TB' → karta hlásila „Trigonometrický bod",
            // v mapě fialový trojúhelník. Tíhový bod má jméno (NAZEV_BODU), bývá v budově
            // a na kotvení polohy se nehodí (poloha v ČÚZK jen orientačně).
            48: { cat: 'TIHA', druh: 'Tíhový bod (ZTBP)' }
        };
        // popisky („Čísla bodů …") — liché vrstvy 3–49, každá = duplikát sudé vrstvy pod ní
        for (let _l = 3; _l <= 49; _l += 2) AG_CUZK_VRSTVY[_l] = { lbl: 1 };
        // Vrstvy s BODY (bez popisků, bez zrušených) — tohle se stahuje dotazem po vrstvách.
        const AG_CUZK_BODOVE_VRSTVY = Object.keys(AG_CUZK_VRSTVY).map(Number).filter(k => AG_CUZK_VRSTVY[k].cat);
        window.AG_CUZK_VRSTVY = AG_CUZK_VRSTVY; window.AG_CUZK_BODOVE_VRSTVY = AG_CUZK_BODOVE_VRSTVY;

        function _cuzkNum(v) { if (v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; }
        function _cuzkStr(v) { if (v == null) return null; const t = String(v).trim(); return (t === '' || t === 'Null') ? null : t; }
        // Jeden prvek ze služby BodovaPole → bod appky. Vrací null u popisků, zrušených
        // bodů a stanic CZEPOS (počítá je do `stat`, když je předané). Neznámé číslo
        // vrstvy (kdyby ČÚZK službu zase přečíslovalo) padá na starou heuristiku
        // podle tvaru čísla, aby body nezmizely — jen budou hůř roztříděné.
        function agCuzkBod(layerId, props, lng, lat, dist, stat) {
            const ln = parseInt(layerId, 10);
            const v = AG_CUZK_VRSTVY[ln];
            if (v && v.lbl) return null;
            if (v && v.zrus) { if (stat) stat.zrusene = (stat.zrusene || 0) + 1; return null; }
            const cisloBodu = extractPointNumber(props);
            let cat, druh = null, etrs = false;
            if (v) { cat = v.cat; druh = v.druh; etrs = !!v.etrs; }
            else { const up = cisloBodu.toUpperCase(); cat = (up.includes('-') || up.includes('NIVEL')) ? 'NIVEL' : 'PBPP'; }
            const g = (k) => { for (const key in props) if (key.toUpperCase() === k) return props[key]; return null; };
            const pt = {
                id: stableId(lat, lng), name: cisloBodu, lat: lat, lng: lng, cat: cat,
                type: (cat === 'NIVEL' ? 'vyskovy' : (cat === 'TIHA' ? 'tihovy' : 'polohovy')), rawData: props, hidden: false,
                currentDist: (dist == null ? 0 : dist), bestAccuracy: null, vrstva: ln, druh: druh
            };
            // ÚPLNÉ ČÍSLO BODU (12 míst). TB/ZhB: 0009 + list ZTLTL(4) + číslo(3) + pořadové
            // přidruženého PL(1). Appka do karty dřív dávala jen „28" — a takových je
            // na každém triangulačním listu jedno. PPBP: kód k.ú.(6) + 00 + číslo(4).
            const ztltl = _cuzkStr(g('ZTLTL')), cis = _cuzkNum(g('CISLO')), ku = _cuzkNum(g('CISLO_KU'));
            if (ztltl && cis != null && (cat === 'TB' || cat === 'ZHB')) {
                const pl = _cuzkNum(g('PL')) || 0;
                pt.cislo12 = '0009' + ('0000' + ztltl).slice(-4) + ('000' + Math.round(cis)).slice(-3) + String(pl).slice(-1);
                pt.list = ztltl;
            } else if (ku != null && cis != null && cat === 'PBPP') {
                pt.cislo12 = ('000000' + Math.round(ku)).slice(-6) + '00' + ('0000' + Math.round(cis)).slice(-4);
            }
            pt.ku = _cuzkStr(g('NAZEV_KU')); pt.okres = _cuzkStr(g('NAZEV_OKRES'));
            pt.vyska = _cuzkNum(g('VYSKA'));                          // Bpv (m); nivelace na mm
            const pres = _cuzkNum(g('PRESNOST')); if (pres != null) pt.presnost = pres;   // PPBP: třída přesnosti
            pt.porad = _cuzkStr(g('PORAD'));                          // nivelace: pořad (např. PNS-JM, KP)
            pt.nazevBodu = _cuzkStr(g('NAZEV_BODU'));                 // tíhové body mají jméno
            // Mapový list: ZM 1:50 000 (TB/ZhB) a SMO-5 (název + číslo). Jediná věc ze
            // surových polí služby, kterou karta jinak nikde neměla.
            pt.zm50 = _cuzkStr(g('ZM50'));
            const smoN = _cuzkStr(g('NAZEV_SMO5')), smoC = _cuzkStr(g('CISLO_SMO5'));
            pt.smo5 = (smoN && smoC) ? smoN + ' (' + smoC + ')' : (smoN || smoC);
            // Y, X přímo z databáze ČÚZK místo zeměpisných souřadnic přepočtených serverem (js/souradnice-cz.js);
            // id zůstává z původních, drží se ho skryté body a poznámky.
            const _yx = window.AGMrizka ? AGMrizka.bod(props, lat, lng) : null;
            if (_yx) { pt.lat = _yx.lat; pt.lng = _yx.lng; }
            if (etrs) {
                const B = _cuzkNum(g('B')), L = _cuzkNum(g('L')), HEL = _cuzkNum(g('HEL'));
                // Souřadnice přímo z ETRS89 jsou přesnější než převod S-JTSK → WGS84
                // na serveru (rozdíl ~10 cm) — pro kotvení GNSS na bod se berou ty.
                if (B != null && L != null && Math.abs(B - lat) < 0.001 && Math.abs(L - lng) < 0.001) { pt.lat = B; pt.lng = L; pt.id = stableId(B, L); }
                if (HEL != null) { pt.hel = HEL; if (pt.vyska != null) pt.geoidN = Math.round((HEL - pt.vyska) * 1000) / 1000; }
                pt.metoda = _cuzkStr(g('GPS'));
            }
            return pt;
        }
        window.agCuzkBod = agCuzkBod;

        // Řádky do karty bodu z toho, co normalizace vytáhla (grafika.js je vloží
        // pod nadmořskou výšku). Prázdné pole = nic navíc (vlastní bod).
        function agCuzkKartaRows(pt) {
            if (!pt || pt.cat === 'CUSTOM' || !pt.rawData) return '';
            const esc = (t) => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
            const row = (l, v) => `<div class="geo-data-row" style="border:none; padding: 4px 0;"><span class="geo-label" style="color:var(--text-color);">${l}:</span><span class="geo-value">${v}</span></div>`;
            const f3 = (n) => n.toFixed(3).replace('.', ',');
            let h = '';
            if (pt.druh) h += row('Druh', esc(pt.druh));
            if (pt.zdroj && pt.vrstva && pt.vrstva !== 'CZ') h += row('Zdroj', esc(pt.zdroj));   // cizí bodová pole (SK, CH, NL)
            if (pt.list && (pt.cat === 'TB' || pt.cat === 'ZHB')) h += row('Triangulační list', esc(pt.list) + ' <span style="opacity:.7;">' + _lgT('· bod {n}', { n: esc(pt.name) }) + '</span>');
            if (pt.cislo12) h += row('Úplné číslo', `<span style="font-family:var(--font-mono,monospace);letter-spacing:.04em;">${esc(pt.cislo12)}</span>`);
            if (pt.ku || pt.okres) h += row('Kat. území', esc([pt.ku, pt.okres].filter(Boolean).join(' · ')));
            if (pt.presnost != null) h += row('Třída přesnosti', esc(pt.presnost) + ' <span style="opacity:.7;">(nižší = přesnější)</span>');
            if (pt.porad) h += row('Nivelační pořad', esc(pt.porad));
            if (pt.nazevBodu) h += row('Název', esc(pt.nazevBodu));
            if (pt.hel != null) h += row('Elipsoidická výška (ETRS89)', f3(pt.hel) + ' m' + (pt.metoda ? ` <span style="opacity:.7;">${esc(pt.metoda)}</span>` : ''));
            if (pt.geoidN != null) h += row('Odchylka geoidu N', f3(pt.geoidN) + ' m <span style="opacity:.7;">= výška GPS − Bpv zde</span>');
            if (pt.zm50 || pt.smo5) h += row('Mapový list', esc([pt.zm50 ? 'ZM50 ' + pt.zm50 : null, pt.smo5 ? 'SMO-5 ' + pt.smo5 : null].filter(Boolean).join(' · ')));
            return h;
        }
        window.agCuzkKartaRows = agCuzkKartaRows;

        // MÍSTNÍ UNDULACE GEOIDU z nejbližšího bodu určeného v ETRS89 (HEL − Bpv).
        // Lineární vzorec v GeoCore má chybu 1–2 m; body ČÚZK s elipsoidickou výškou
        // dávají N na centimetry a leží v průměru pár km od sebe. Bere se nejbližší
        // do 15 km a přenáší se jen ROZDÍL vůči vzorci (sklon geoidu vzorec drží).
        let _geoidMemo = { k: '', v: null };
        window.agGeoidLocal = function (lat, lng) {
            try {
                const k = lat.toFixed(3) + ',' + lng.toFixed(3);
                if (_geoidMemo.k === k) return _geoidMemo.v;
                let best = null, bd = 15000;
                for (let i = 0; i < arPoints.length; i++) {
                    const p = arPoints[i]; if (p.geoidN == null) continue;
                    const d = getDistance(lat, lng, p.lat, p.lng);
                    if (d < bd) { bd = d; best = p; }
                }
                _geoidMemo = { k: k, v: best ? { N: best.geoidN, dist: bd, lat: best.lat, lng: best.lng, name: best.name } : null };
                // Nic v načtených bodech → zkusit stažený balíček oblasti (asynchronně;
                // tenhle dotaz vrátí vzorec, další už bod z balíčku).
                if (!best && window.AGOblasti && AGOblasti.etrs) {
                    AGOblasti.etrs(lat, lng).then(r => { if (r && _geoidMemo.k === k) _geoidMemo.v = r; }).catch(() => {});
                }
                return _geoidMemo.v;
            } catch (e) { return null; }
        };

        // Sestavení bodů z odpovědi ČÚZK do arPoints (společné pro identify i dotazy po vrstvách).
        // Vrací počet nově přidaných / obnovených bodů.
        function _cuzkVlozBody(items, lat, lng, fetchRadius, najdi, pridej, stat) {
            let n = 0;
            items.forEach(it => {
                if (!it || !it.geometry || !isFinite(it.geometry.x) || !isFinite(it.geometry.y)) return;
                const dist = getDistance(lat, lng, it.geometry.y, it.geometry.x);
                if (dist > fetchRadius + 5) return;
                const pt = agCuzkBod(it.layerId, it.attributes, it.geometry.x, it.geometry.y, dist, stat);
                if (!pt) return;
                const existing = najdi(pt.name, pt.lat);
                if (!existing) { arPoints.push(pt); pridej(pt); n++; }
                else {
                    if (existing.hidden) { existing.hidden = false; n++; }
                    // Dřív stažený bod bez nových polí (starší verze appky) si je doplní.
                    if (existing.druh == null && pt.druh) ['druh', 'cislo12', 'ku', 'okres', 'presnost', 'porad', 'hel', 'geoidN', 'metoda', 'vrstva', 'vyska', 'nazevBodu', 'list', 'zm50', 'smo5'].forEach(k => { if (pt[k] != null) existing[k] = pt[k]; });
                    // ⚠ KATEGORIE PODLE VRSTVY SLUŽBY, NE PODLE STARÉHO ZÁZNAMU (17. 9. 2026, hlášení:
                    //   „tíhový bod se zobrazuje jako kolečko, v druhu bodu je Tíhový bod, ale nahoře
                    //   PPBP"). Bod stažený starší verzí měl cat 'PBPP'; doplnil se mu jen `druh`,
                    //   kategorie zůstala → kolečko v mapě, špatný nadpis karty. Vrstva ČÚZK je
                    //   autoritativní; značka v mapě se přestaví sama (klíč id|cat|name), AR prvek zahodit.
                    if (pt.cat && existing.cat !== pt.cat && existing.cat !== 'CUSTOM') { existing.cat = pt.cat; existing.type = pt.type; if (existing.element) { try { existing.element.remove(); } catch (e) { self.AG && AG.swallow(e, 'logika:1826'); } existing.element = null; } }
                }
            });
            return n;
        }

        async function fetchGeodata(lat, lng, radius, clearExisting = false, onProgress = null) {
            lastFetchNetworkError = false; lastFetchServerError = false;
            if (clearExisting) { arPoints.forEach(p => { if(p.element) p.element.remove(); }); arPoints = []; persistentCustomPoints.forEach(pt => arPoints.push({...pt})); }
            // ⚠⚠ REJSTŘÍK MÍSTO arPoints.find() V CYKLU (8. 9. 2026). Pro každý
            //   stažený prvek se tu hledalo lineárně přes CELÉ pole bodů, tedy
            //   O(vlastní body × stažené prvky). Naměřeno v prohlížeči (CPU 4×,
            //   1000 vlastních bodů, 2250 stažených prvků): porovnávací funkce se
            //   zavolala 2 697 379×. Právě proto appka prvních pár vteřin po
            //   objevení obrazovky „nejede plynule" a proč to rostlo s počtem bodů
            //   (dlouhé úlohy 915 ms při 0 bodech, 2193 ms při 1000, 4066 ms při 3000).
            //   Rejstřík se staví JEDNOU a při vkládání se rovnou doplňuje.
            const _ixJm = new Map();
            const _ixPridej = (pt) => { let a = _ixJm.get(pt.name); if (!a) _ixJm.set(pt.name, a = []); a.push(pt); };
            arPoints.forEach(_ixPridej);
            const _najdiBod = (jm, la) => {
                const a = _ixJm.get(jm);
                if (!a) return undefined;
                for (let i = 0; i < a.length; i++) if (Math.abs(a[i].lat - la) < 0.00001) return a[i];
                return undefined;
            };
            const fetchRadius = radius || mapRadius; const latOffset = fetchRadius / 111320; const lngOffset = fetchRadius / (111320 * Math.cos(lat * Math.PI / 180));
            const bbox = `${lng - lngOffset},${lat - latOffset},${lng + lngOffset},${lat + latOffset}`;
            let newFoundCount = 0; const stat = {};
            _geoidMemo = { k: '', v: null };

            // 1) STAŽENÁ OBLAST V TELEFONU (js/oblasti-offline.js — okres/kraj/ČR).
            //    Když je místo pokryté, body se berou z telefonu a na síť se nesahá
            //    vůbec: žádné čekání, funguje bez signálu, ČÚZK dostane pokoj.
            let zTelefonu = false;
            try {
                if (window.AGOblasti && AGOblasti.pokryto(lat, lng)) {
                    if (onProgress) onProgress(1, 6);
                    const loc = await AGOblasti.body(lat, lng, fetchRadius);
                    if (loc) { newFoundCount += _cuzkVlozBody(loc, lat, lng, fetchRadius, _najdiBod, _ixPridej, stat); zTelefonu = true; }
                }
            } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:fetchGeodata:oblast'); }

            // MIMO ČESKO SE NA ČÚZK NESAHÁ (19. 9. 2026, E2): při startu v Amsterdamu šlo 31 dotazů na
            // ags.cuzk.gov.cz nad Nizozemskem — nic nevrátí, jen stojí data a spouští „Body z ČÚZK nedošly".
            // Cizí úřední body mají vlastní moduly (js/body-sk.js, js/body-svet.js), které se ptají registru.
            let mimoCZ = false;
            try { mimoCZ = !!(window.AGSour && AGSour.kod && AGSour.kod() !== 'CZ'); } catch (e) { mimoCZ = false; }
            if (!zTelefonu && !mimoCZ) {
                // 2) JEDEN DOTAZ identify(layers=all). Do 15. 9. 2026 se posílalo 5 dotazů po
                //    vrstvách + identify navíc, tedy 6 kol na síť při každé dávce za chůze.
                //    identify vrátí VŠECHNY vrstvy naráz: tolerance je v pixelech obrázku,
                //    takže se výřez nastaví přesně na obálku poloměru (1000 px = 2·r) a
                //    tolerance 500 px = přesně r. Popisky a zrušené body vyřadí agCuzkBod.
                if (onProgress) onProgress(1, 6);
                const idUrl = `https://ags.cuzk.gov.cz/arcgis/rest/services/BodovaPole/MapServer/identify?geometry=${lng},${lat}&geometryType=esriGeometryPoint&sr=4326&layers=all&tolerance=500&mapExtent=${bbox}&imageDisplay=1000,1000,96&returnGeometry=true&f=json`;
                let idData = null;
                try { idData = await _cuzkFetchJson(idUrl); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:fetchGeodata'); }
                if (idData && Array.isArray(idData.results)) {
                    newFoundCount += _cuzkVlozBody(idData.results, lat, lng, fetchRadius, _najdiBod, _ixPridej, stat);
                } else {
                    // 3) ZÁLOHA: dotazy po vrstvách (16 vrstev, po čtyřech naráz), když identify
                    //    neodpoví. Stejná data, jen víc kol na síť.
                    const vrstvy = AG_CUZK_BODOVE_VRSTVY.slice();
                    let _gstep = 1;
                    while (vrstvy.length) {
                        const davka = vrstvy.splice(0, 4);
                        if (onProgress) onProgress(Math.min(5, ++_gstep), 6);
                        const odp = await Promise.all(davka.map(layerId => {
                            const url = `https://ags.cuzk.gov.cz/arcgis/rest/services/BodovaPole/MapServer/${layerId}/query?where=1%3D1&geometry=${bbox}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=true&outSR=${window.agSR ? agSR() : 4326}&f=json`;
                            return _cuzkFetchJson(url).then(d => ({ layerId, d: window.AGMrizka ? AGMrizka.esri(d) : d })).catch(() => ({ layerId, d: null }));
                        }));
                        odp.forEach(o => {
                            if (!o.d || !Array.isArray(o.d.features)) return;
                            newFoundCount += _cuzkVlozBody(o.d.features.map(f => ({ layerId: o.layerId, attributes: f.attributes, geometry: f.geometry })), lat, lng, fetchRadius, _najdiBod, _ixPridej, stat);
                        });
                    }
                }
            }
            if (stat.zrusene) window._agCuzkZrusene = stat.zrusene;   // jen pro diagnostiku (karta stavu)
            // Kazde zvlast: kdyz spadne initARMarkers (AR), MUSI se stejne prekreslit
            // mapa — jinak jedna chyba v AR schova body i v mape.
            if (onProgress) onProgress(6, 6);
            try { initARMarkers(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:fetchGeodata'); }
            try { drawAllMarkersOnMap(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:fetchGeodata'); }
            return newFoundCount;
        }

        async function initFetch(lat, lng) {
            document.getElementById('info').innerHTML = _lgT('Stahuji data…'); let _agStahuje = true;
            // Slabý signál (18. 9. 2026 večer, T5): každý dotaz na ČÚZK má 12 s a tři pokusy, vrstev je víc,
            // takže „Stahuji data…" umělo svítit minuty. Po 15 s bez odpovědi řekne pilulka, co se děje.
            var _agSlaby = setTimeout(function () {
                try {
                    var sp = window.AGSpojeni ? AGSpojeni.stav() : null;
                    var info = document.getElementById('info');
                    if (info && _agStahuje) info.innerHTML = (sp && sp.k === 'chodi') ? _lgT('Stahuji data… (ČÚZK odpovídá pomalu)') : _lgT('Body z ČÚZK nedošly, signál je slabý. Zkouším dál.');
                } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:initFetch'); }
            }, 15000);
            try {
                // STAHOVÁNÍ JDE PO JEDNOM (v461): start a načtení zakázky se při druhém spuštění trefily do sebe,
                // každé si postavilo vlastní rejstřík a všechny úřední body byly dvakrát (Brno 110 místo 55).
                const _r = (window._agRadaBodu || Promise.resolve()).catch(() => {}).then(() => fetchGeodata(lat, lng, mapRadius, false));
                window._agRadaBodu = _r; await _r;
                _persistOfficialPoints();   // bez signálu musí být vidět, co už tu člověk jednou měl
            } finally { _agStahuje = false; clearTimeout(_agSlaby); }
            const officialCount = arPoints.filter(p => p.cat !== 'CUSTOM').length;
            if ((lastFetchNetworkError || lastFetchServerError) && officialCount === 0) {
                const why = lastFetchNetworkError ? _lgT('nedostupné nebo jsi offline') : _lgT('teď neodpovídá');
                document.getElementById('info').innerHTML = `<div class="rdt"><span class="rdt-l">ČÚZK</span> <span class="rdt-v" style="color:var(--danger);">${why}</span></div>`;
            } else if (typeof updateInfoPanel === 'function') { updateInfoPanel(); }
            // VÝPADEK SIGNÁLU (v461): do v460 se stahovalo jednou a dost — body se vrátily, až když člověk ušel 110 m.
            clearTimeout(window._agZnovuT);
            if (lastFetchNetworkError || lastFetchServerError) {
                window._agZnovuN = (window._agZnovuN || 0) + 1;
                window._agZnovuT = setTimeout(() => { if (userLat && userLng && !document.hidden) initFetch(userLat, userLng); }, Math.min(120000, 15000 * window._agZnovuN));
            } else window._agZnovuN = 0;
        }
        function _agZkusHned() { if (window._agZnovuN && userLat && userLng) { clearTimeout(window._agZnovuT); window._agZnovuN = 0; initFetch(userLat, userLng); } }
        window.addEventListener('online', () => setTimeout(_agZkusHned, 800));
        document.addEventListener('visibilitychange', () => { if (!document.hidden) _agZkusHned(); });
        // jiná země = jiný zdroj bodů (Hodonín po přesném obrysu: z „Slovenska" zpátky na ČÚZK)
        document.addEventListener('ag:zeme', () => { if (userLat && userLng && appStarted) { lastFetchLat = userLat; lastFetchLng = userLng; initFetch(userLat, userLng); } });


        // TRVALÉ ÚLOŽIŠTĚ: na iOS hrozí smazání dat (localStorage i IndexedDB) po ~7 dnech
        // nečinnosti. Požádáme o trvalé úložiště — pomáhá na Androidu/desktopu, na iOS neuškodí.
        // Vysledek si pamatujeme (window._agPersisted) -> ukazatel uloziste v Nastavenich pak muze
        // uzivatele varovat, kdyz je trvale uloziste ODMITNUTE (typicky iOS) a data hrozi smazanim.
        window._agPersisted = null;
        try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(function (g) { window._agPersisted = !!g; }).catch(function () {}); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:initFetch'); }

        // Ukazatel obsazeni uloziste + stavu trvaleho uloziste + posledni zalohy (Nastaveni -> Udrzba).
        // Dava uzivateli VIDITELNOST driv, nez narazi do kvoty a body se prestanou ukladat.
        window.agRenderStorageUsage = async function () {
            const el = document.getElementById('storage-usage'); if (!el) return;
            let parts = [];
            try {
                if (navigator.storage && navigator.storage.estimate) {
                    const est = await navigator.storage.estimate();
                    const used = est.usage || 0, quota = est.quota || 0;
                    // česky s čárkou („0,0 MB"), kvóta v GB, když je nad 1 GB („z ~3,0 GB") — dřív „0.0 MB z ~3072.0 MB"
                    const mb = n => (n / 1048576).toFixed(1).replace('.', ',');
                    const gb = n => n >= 1073741824 ? (n / 1073741824).toFixed(1).replace('.', ',') + ' GB' : mb(n) + ' MB';
                    const pct = quota ? Math.round(used / quota * 100) : 0;
                    let line = _lgT('Využito {u}', { u: `<b>${mb(used)} MB</b>` }) + (quota ? ' ' + _lgT('z ~{q} ({p} %)', { q: gb(quota), p: pct }) : '');
                    if (quota && pct >= 85) line += ' <span style="color:var(--danger);">⚠ skoro plné</span>';
                    parts.push(line);
                } else parts.push(_lgT('Prohlížeč nehlásí obsazení úložiště.'));
            } catch (e) { parts.push(_lgT('Obsazení úložiště se nepodařilo zjistit.')); }
            if (window._agPersisted === true) parts.push(_lgT('trvalé úložiště: <b>ano</b>'));
            else if (window._agPersisted === false) parts.push(_lgT('trvalé: <b>ne</b> — na iOS hrozí smazání dat po ~7 dnech nečinnosti, dělej zálohy'));
            try {
                const last = parseInt(localStorage.getItem('arLastBackupAt') || '0', 10);
                if (last) { const d = Math.round((Date.now() - last) / 86400000); parts.push(_lgT('poslední záloha: {d}', { d: '<b>' + (d <= 0 ? _lgT('dnes') : _lgT('{n} dní zpět', { n: d })) + '</b>' })); }
                else parts.push('<span style="color:var(--warning);">' + _lgT('záloha zatím nebyla stažena') + '</span>');
            } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:initFetch'); }
            el.innerHTML = parts.join(' · ');
        };

        // Stav pro preskok prepoctu vzdalenosti/azimutu, kdyz uzivatel stoji (setri CPU pri stovkach bodu).
        let _lastCalcLat = null, _lastCalcLng = null, _lastCalcCount = 0;
        // SLEDOVANI POLOHY: driv se watchPosition registroval JEDNOU pri startu. Kdyz
        // uzivatel omylem ukl "Nepovolit" (nebo byl v tunelu pri startu), nesla poloha
        // uz nijak nahodit — museloval zabit appku a spustit ji znovu. Ted je to funkce,
        // kterou umi znovu zavolat tlacitko "Zkusit znovu" v chybove hlasce.
        let _gpsWatchId = null;
        // VÝŠKA Z TELEFONU → vždy nad elipsoidem. Android ji tak posílá; iPhone (WebKit, CLLocation.altitude)
        // posílá rovnou nadmořskou výšku a appka z ní do v447 odečítala geoid podruhé (−45 m).
        window.agVyskaElips = function (c) {
            if (!c || c.altitude == null || !isFinite(c.altitude)) return null;
            const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
            return ios ? c.altitude + getGeoidUndulation(c.latitude, c.longitude) : c.altitude;
        };
        function agStartGpsWatch() {
            if (!("geolocation" in navigator)) return false;
            // stary watch zrusit, jinak by po opakovanem spusteni bezely dva naráz (a zral baterii)
            if (_gpsWatchId != null) { try { navigator.geolocation.clearWatch(_gpsWatchId); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agStartGpsWatch'); } _gpsWatchId = null; }
            _gpsWatchId = navigator.geolocation.watchPosition(
                (position) => {
                    userLat = position.coords.latitude; userLng = position.coords.longitude;
                    // POLOHA Z MAPY (js/poloha-z-mapy.js): uzivatel si polohu odecetl z ortofota,
                    // protoze pod stromy / mezi domy je GPS horsi nez to, co sam v podkladu vidi.
                    // Surovy fix predame modulu (poznava po nem ODCHOD ze stanoviska — rozdil dvou
                    // fixu je pouzitelny, i kdyz je absolutni poloha vedle), do appky jde rucni.
                    // Modul se pri odchodu sam vypne, proto se na .active pta znovu.
                    var _mp = window.AGManualPos;
                    if (_mp && _mp.active) _mp.onFix(position.coords.latitude, position.coords.longitude, position.coords.accuracy);
                    if (_mp && _mp.active) { userLat = _mp.lat; userLng = _mp.lng; }
                    // ŽIVÝ POSUN GPS (js/korekce-z-mapy.js, 16. 9. 2026): oprava z klepnutí do mapy
                    // se přičítá už k surovému fixu, takže ji vidí AR, navigace i průměr GPS.
                    // Surový fix zůstává v AGFixRaw (nástroj z něj počítá další korekci). Vrací ho
                    // window.agZivyPosun (js/ref-calibration.js) jen dokud platí (10 min / 100 m).
                    window.AGFixRaw = { ts: Date.now(), lat: position.coords.latitude, lng: position.coords.longitude, acc: position.coords.accuracy };
                    if (!(_mp && _mp.active) && typeof window.agZivyPosun === 'function') {
                        var _zp = window.agZivyPosun();
                        if (_zp && isFinite(_zp.dlat) && isFinite(_zp.dlng)) { userLat += _zp.dlat; userLng += _zp.dlng; }
                    }
                    // HLÍDAČ SKOKŮ (js/hlidac-skoku.js, 4. 11. 2026): fix dál, než dovolují kroky
                    // od posledního dobrého fixu = skok GPS u budovy → poloha jde podle kroků
                    // a kompasu. Odmítnutý fix nejde ani do průměru (_dr), je to odlehlá hodnota.
                    var _dr = null;
                    if (!(_mp && _mp.active) && typeof window.agHlidacSkoku === 'function') {
                        try { _dr = window.agHlidacSkoku(userLat, userLng, position.coords.accuracy, position.coords.speed); } catch (e) { _dr = null; }
                        if (_dr) { userLat = _dr.lat; userLng = _dr.lng; }
                    }
                    try { if (window.AGSour) AGSour.poloha(userLat, userLng); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:AGSour.poloha'); }
                    magneticDeclination = getDeclination(userLat, userLng);
                    try { if (window.AGPose) window.AGPose.checkDrift(userLat, userLng); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agStartGpsWatch'); }   // #1: kotvení se zneplatní, když reálně odejdu ze stanoviska
                    userAlt = agVyskaElips(position.coords);
                    currentGpsAccuracy = position.coords.accuracy;
                    // pri rucni poloze plati presnost odectu z mapy, ne presnost GPS
                    if (_mp && _mp.active) currentGpsAccuracy = _mp.acc;
                    if (_dr) currentGpsAccuracy = _dr.acc;
                    // ⚠ typeof: první fix (cache polohy, power-save.js _startOne) přišel dřív, než se
                    //   vyhodnotila grafika.js, a v jednoduchém režimu to vyhodilo toast „Něco se
                    //   pokazilo (power-save:_startOne: updateInfoPanel is not defined)" (19. 9. 2026, G2).
                    if (typeof updateInfoPanel === 'function') updateInfoPanel();
                    // SEMAFOR DUVERY POLOHY: timestamp posledniho fixu pro js/gps-trust.js.
                    // Bez nej se zamrzla GPS (tunel, iOS suspend) nepozna — userLat/acc drzi
                    // posledni hodnotu a AR/mereni tise jede ze stare polohy.
                    // manual: poloha je odectena z mapy (js/poloha-z-mapy.js) — kdo AGFix cte,
                    // ma vedet, ze to neni satelitni fix
                    window.AGFix = { ts: Date.now(), lat: userLat, lng: userLng, acc: currentGpsAccuracy, alt: userAlt, err: null, manual: !!(_mp && _mp.active) };
                    // posledni znama poloha pro vychozi pohled mapy pri pristim startu (i offline); max 1x/30 s
                    if (!window._agLastPosTs || Date.now() - window._agLastPosTs > 30000) { window._agLastPosTs = Date.now(); try { localStorage.setItem('arLastPos', JSON.stringify({ lat: userLat, lng: userLng })); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:agStartGpsWatch'); } }
                    gpsSpeed = (position.coords.speed != null && !isNaN(position.coords.speed)) ? position.coords.speed : 0;
                    if (position.coords.heading != null && !isNaN(position.coords.heading) && gpsSpeed > 0.5) gpsCourse = position.coords.heading;
                    if (!_dr) updateGpsAveraging(userLat, userLng, currentGpsAccuracy, gpsSpeed, userAlt, position.coords.altitudeAccuracy);
                    if (accuracyCircle) { accuracyCircle.setLatLng([userLat, userLng]); accuracyCircle.setRadius(currentGpsAccuracy); accuracyCircle.setStyle({ color: currentGpsAccuracy >= 7 ? '#ef4444' : '#34d399', fillColor: currentGpsAccuracy >= 7 ? '#ef4444' : '#34d399' }); } else { accuracyCircle = L.circle([userLat, userLng], { radius: currentGpsAccuracy, color: currentGpsAccuracy >= 7 ? '#ef4444' : '#34d399', fillColor: currentGpsAccuracy >= 7 ? '#ef4444' : '#34d399', fillOpacity: 0.15, weight: 2 }).addTo(map); }
                    // RUCNI POLOHA: kruh jantarovy a cerchovany, at se neplete se zelenym
                    // (= dobrym) GPS fixem. Prebarvit se musi pri KAZDEM fixu, protoze radek
                    // vyse barvu porad prepisuje podle currentGpsAccuracy.
                    if (_mp && _mp.active && accuracyCircle) accuracyCircle.setStyle({ color: '#f59e0b', fillColor: '#f59e0b', dashArray: '5 5' });

                    if (highlightedPointId) { let hlPt = arPoints.find(p => p.id === highlightedPointId); if (hlPt) { if (hlPt.bestAccuracy === null || currentGpsAccuracy < hlPt.bestAccuracy) { hlPt.bestAccuracy = currentGpsAccuracy; } } }

                    var _movedCalc = (_lastCalcLat === null) ? 999 : getDistance(_lastCalcLat, _lastCalcLng, userLat, userLng);
                    // #1 AGPose: když je stanovisko zakotvené (resekce), počítej AR vzdálenosti/azimuty
                    // z originu, ne ze syrového GPS fixu — konec ±m tančení. Bez kotvení = GPS jako dřív.
                    var _anch = !!(window.AGPose && window.AGPose.valid && window.AGPose.originLat != null);
                    var _oc = _anch ? [window.AGPose.originLat, window.AGPose.originLng] : [userLat, userLng];
                    if (_movedCalc > 0.25 || arPoints.length !== _lastCalcCount || _anch !== window._lastCalcAnchored) { window._lastCalcAnchored = _anch; var _brgLim = (arRadius || 150) * 1.25;
                        // VYKON: currentBearing potrebuje jen AR projekce, a ta stejne vsechno
                        // za arRadius zahodi. Prepocet bezi po kazdych 0,25 m chuze, takze u
                        // zakazky s tisicem bodu to usetri polovinu goniometrie za sekundu.
                        // Kdo azimut potrebuje i dal (cil navigace), ma u sebe fallback
                        // `pt.currentBearing != null ? ... : getBearing(...)`.
                        // ⚠ AZIMUT I PRO VYBRANÉ VZDÁLENÉ BODY (js/ar-dosah.js). Bez toho by
                        //   měl bod za _brgLim `currentBearing === null` a renderAR by ho
                        //   neměl kam v obraze posadit — výběr obdélníkem by navenek
                        //   „nefungoval", i když by řezem prošel.
                        var _dsh = window.AGDosah;
                        arPoints.forEach(p => { p.currentDist = getDistance(_oc[0], _oc[1], p.lat, p.lng); p.currentBearing = (p.currentDist <= _brgLim || (_dsh && _dsh.vzdy(p.id))) ? getBearing(_oc[0], _oc[1], p.lat, p.lng) : null; }); arPoints.sort((a, b) => a.currentDist - b.currentDist); _lastCalcLat = userLat; _lastCalcLng = userLng; _lastCalcCount = arPoints.length; }
                    // dosah bodů v mapě je od uživatele — po kusu chůze mapu dokreslit (grafika.js)
                    if (typeof _mapDosahCheck === 'function') { try { _mapDosahCheck(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:mapDosah'); } }
                    if (activePointIdForModal) { const activePt = arPoints.find(p => p.id === activePointIdForModal); if (activePt) { const newDist = getDistance(userLat, userLng, activePt.lat, activePt.lng); const distEl = document.getElementById('sheet-distance-val'); if (distEl) distEl.innerText = `${newDist.toFixed(1).replace('.', ',')} m`; const gpsEl = document.getElementById('sheet-gps-val'); if (gpsEl) gpsEl.innerText = currentGpsAccuracy.toFixed(1); } }
                    if (lastCenterLat === null) { map.setView([userLat, userLng], 19, { animate: false }); lastCenterLat = userLat; lastCenterLng = userLng; } else if (!window._mapHold && getDistance(lastCenterLat, lastCenterLng, userLat, userLng) > 1.5) { map.setView([userLat, userLng], map.getZoom(), { animate: false }); lastCenterLat = userLat; lastCenterLng = userLng; }
                    // BATERIE/RADIO: dotazovat CUZK po kazdych 25 m chuze bylo silne redundantni —
                    // stahuje se okruh o polomeru mapRadius, takze dve sousedni davky se
                    // prekryvaji z >90 %, a jedna davka = 6 URL (pri chybe az 3 pokusy kazda).
                    // Nove: krok podle polomeru (ctvrtina, 40-150 m), nejvys 1 davka za 45 s
                    // a nic pri offline. Rucni akce (ulozeni nastaveni, import, zmena zakazky)
                    // dal fetchuji okamzite — omezeni plati jen na automatiku pri chuzi.
                    if (lastFetchLat === null || lastFetchLng === null) { lastFetchLat = userLat; lastFetchLng = userLng; if (appStarted) setTimeout(() => initFetch(userLat, userLng), 1000); }
                    else {
                        const moved = getDistance(lastFetchLat, lastFetchLng, userLat, userLng);
                        const step = Math.max(40, Math.min(150, (mapRadius || 500) / 4));
                        if (moved > step && appStarted && (navigator.onLine !== false || (window.AGOblasti && AGOblasti.pokryto(userLat, userLng))) && (Date.now() - _lastAutoFetchTs) > 45000) {
                            lastFetchLat = userLat; lastFetchLng = userLng; _lastAutoFetchTs = Date.now();
                            initFetch(userLat, userLng);
                        }
                    }
                    // VYKON: ikonu stavime JEN pri prvnim fixu. Driv se pri kazdem fixu (~1x/s)
                    // vytvarel novy L.divIcon vcetne parsovani HTML, i kdyz se pak jen presunul
                    // uz existujici marker pres setLatLng.
                    if (userMarker) userMarker.setLatLng([userLat, userLng]);
                    else {
                        const userIcon = L.divIcon({ className: 'custom-user-icon', html: `<div id="user-direction-container" style="transition: transform 0.1s linear; width: 44px; height: 44px; display: flex; justify-content: center; align-items: center;"><div style="position:absolute; width: 28px; height: 28px; background: rgba(47,158,116, 0.3); border-radius: 50%; filter: blur(3px);"></div><svg width="24" height="24" viewBox="0 0 24 24" style="z-index: 2; transform: translateY(-3px); filter: drop-shadow(0px 4px 6px rgba(0,0,0,0.6));"><path d="M12,2 L22,20 L12,16 L2,20 Z" fill="#34d399" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg></div>`, iconSize: [44, 44], iconAnchor: [22, 22] });
                        userMarker = L.marker([userLat, userLng], {icon: userIcon, zIndexOffset: 1000}).addTo(map);
                    }
                },
                (error) => {
                    // cesky a s akci (drive syrova anglicka hlaska prohlizece), + zaznam pro gps-trust
                    const code = (error && error.code) || 0;
                    window.AGFix = Object.assign(window.AGFix || {}, { err: code, errTs: Date.now() });
                    if (appStarted) {
                        const czech = { 1: _lgT('přístup k poloze je zakázán — povolte ho telefonu v nastavení'), 2: _lgT('poloha není dostupná (žádný signál GNSS)'), 3: _lgT('čekání na polohu vypršelo (slabý signál)') };
                        // U ZAMITNUTE POLOHY (kód 1) je samotna hlaska slepa ulicka: povolit
                        // se to da jen v nastaveni telefonu a appka pak potrebuje NOVY watch.
                        // Proto tlacitko primo v hlasce misto restartu cele appky.
                        const rada = (code === 1)
                            ? ' ' + _lgT('Povol polohu v nastavení telefonu a pak klepni na Zkusit znovu.')
                            : ' ' + _lgT('Vyjdi pod otevřené nebe a klepni na Zkusit znovu.');
                        document.getElementById('info').innerHTML =
                            _lgT('Chyba GPS:') + ' ' + (czech[code] || (error && error.message) || _lgT('neznámá chyba')) + rada
                            + ' <button type="button" class="info-retry" onclick="agRetryGps()">' + _lgT('Zkusit znovu') + '</button>';
                    }
                },
                { enableHighAccuracy: true, maximumAge: 0, timeout: 27000 }
            );
            return true;
        }
        // Nove zaregistrovani sledovani polohy z chybove hlasky (tlacitko "Zkusit znovu").
        window.agRetryGps = function () {
            const el = document.getElementById('info');
            if (el) el.innerHTML = _lgT('Zkouším znovu najít polohu…');
            if (!agStartGpsWatch() && el) el.innerHTML = _lgT('Tento prohlížeč neumí určovat polohu.');
        };
        agStartGpsWatch();

        // ===== SPOJNICE BODU (datova cast) =====
        // Ulozene cary mezi body: {id, aId, bId, aLat, aLng, bLat, bLng}. Per zakazka (klic arLines12).
        // Souradnice se ukladaji i primo do spojnice -> cara drzi, i kdyz bod zrovna neni stazeny.
        function loadLines() { pointLines = []; const l = getStoredData('arLines12'); if (l) { try { pointLines = JSON.parse(l); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:loadLines'); } } }
        function saveLines() { setStoredData('arLines12', JSON.stringify(pointLines)); }
        function resolveLineEnd(id, fLat, fLng) { const p = arPoints.find(q => q.id === id) || persistentCustomPoints.find(q => q.id === id); return p ? { lat: p.lat, lng: p.lng } : { lat: fLat, lng: fLng }; }
        function addLine(a, b) {
            if (!a || !b || a.id === b.id) return false;
            if (pointLines.find(l => (l.aId === a.id && l.bId === b.id) || (l.aId === b.id && l.bId === a.id))) return false;
            pointLines.push({ id: 'ln_' + Date.now() + '_' + Math.round(Math.random() * 1e6), aId: a.id, bId: b.id, aName: a.name, bName: b.name, aLat: a.lat, aLng: a.lng, bLat: b.lat, bLng: b.lng });
            saveLines(); return true;
        }
        function deleteLine(id) { pointLines = pointLines.filter(l => l.id !== id); saveLines(); drawAllLinesOnMap(); }
        function lineEndName(id, stored) { const p = arPoints.find(q => q.id === id) || persistentCustomPoints.find(q => q.id === id); return (p && p.name) || stored || '?'; }
        // spolecny test filtru a vyhledavani (stejna logika jako pri kresleni mapy/AR)
        function passesFilters(pt) {
            if (pt.hidden) return false;
            if (pt.cat === 'TB' && !filters.tb) return false; if (pt.cat === 'ZHB' && !filters.zhb) return false;
            if (pt.cat === 'PBPP' && !filters.pbpp) return false; if (pt.cat === 'NIVEL' && !filters.nivel) return false;
            if (pt.cat === 'CUSTOM' && !filters.custom) return false;
            if (!agMatchQuery(pt, searchQuery)) return false;
            return true;
        }

        // ===== MERENI PLOCHY =====
        // Plocha Gaussovou (shoelace) formuli a obvod v ROVINNYCH souradnicich S-JTSK -> pro CR presne.
        function polygonAreaPerimeter(verts) {
            if (!verts || verts.length < 2) return { area: 0, perim: 0 };
            const pts = verts.map(v => { const m = agMistni(v.lat, v.lng); return [m.y, m.x]; });
            let perim = 0;
            for (let i = 1; i < pts.length; i++) perim += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
            let area = 0;
            if (verts.length >= 3) {
                // redukce o prvni vrchol: souciny surovych S-JTSK souradnic (~10^12) by
                // v double ztracely presnost vzajemnym rusenim clenu
                const y0 = pts[0][0], x0 = pts[0][1];
                for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; area += (pts[i][0] - y0) * (pts[j][1] - x0) - (pts[j][0] - y0) * (pts[i][1] - x0); }
                area = Math.abs(area) / 2;
                perim += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]); // uzavreni obvodu
            }
            return { area: area, perim: perim };
        }

        // ===== OCR: precteni cisla bodu a souradnic S-JTSK z fotky =====
        // Tesseract.js se nacita az pri prvnim pouziti (velka knihovna + jazykova data) -> prvni
        // pouziti vyzaduje internet, pak uz drzi v cache (sw.js LIB_CACHE).
        let _tessLoadPromise = null;
        // Jádro, pomocné vlákno i jazyková data leží v appce (v461) — dřív je knihovna brala z cizího serveru.
        AG.ocrCesty = function () { const u = p => new URL('js/lib/ocr-5.1.1/' + p, document.baseURI).href; return { workerPath: u('worker.min.js'), corePath: u('').replace(/\/$/, ''), langPath: u('').replace(/\/$/, '') }; };
        function ensureTesseract() {
            if (window.Tesseract) return Promise.resolve();
            if (!_tessLoadPromise) {
                _tessLoadPromise = new Promise((resolve, reject) => {
                    const sc = document.createElement('script');
                    sc.src = 'js/lib/tesseract-5.1.1.js';
                    sc.onload = () => resolve();
                    sc.onerror = () => { _tessLoadPromise = null; reject(new Error('Nepodařilo se stáhnout OCR knihovnu — první použití vyžaduje internet.')); };
                    document.head.appendChild(sc);
                });
            }
            return _tessLoadPromise;
        }
        function _loadImageFromFile(file) { return new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => reject(new Error('Fotku se nepodařilo načíst.')); im.src = URL.createObjectURL(file); }); }
        // PREDZPRACOVANI PRO OCR: zmenseni + prevod do seda + roztazeni kontrastu (2.-98. percentil).
        // Fotky z terenu byvaji stitky/papir v ruznem svetle - bez normalizace kontrastu
        // Tesseract casto necte nic. Volitelne binarizace (2. pruchod pri neuspechu).
        function _prepForOcr(img, maxDim, binarize) {
            const k = Math.min(1, maxDim / Math.max(img.width, img.height));
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
            const ctx = c.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(img, 0, 0, c.width, c.height);
            try {
                const id = ctx.getImageData(0, 0, c.width, c.height), d = id.data;
                const n = d.length / 4, gray = new Uint8Array(n);
                const hist = new Uint32Array(256);
                for (let i = 0, j = 0; j < n; i += 4, j++) { const g = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0; gray[j] = g; hist[g]++; }
                // 2. a 98. percentil pro roztazeni kontrastu
                let lo = 0, hi = 255, acc = 0;
                for (let g = 0; g < 256; g++) { acc += hist[g]; if (acc >= n * 0.02) { lo = g; break; } }
                acc = 0;
                for (let g = 255; g >= 0; g--) { acc += hist[g]; if (acc >= n * 0.02) { hi = g; break; } }
                const span = Math.max(1, hi - lo);
                // prah pro binarizaci = prumer roztazeneho jasu (jednoducha globalni varianta)
                let thr = 0;
                if (binarize) { let sum = 0; for (let j = 0; j < n; j++) sum += Math.max(0, Math.min(255, (gray[j] - lo) * 255 / span)); thr = sum / n; }
                for (let i = 0, j = 0; j < n; i += 4, j++) {
                    let v = Math.max(0, Math.min(255, (gray[j] - lo) * 255 / span));
                    if (binarize) v = v > thr ? 255 : 0;
                    d[i] = d[i + 1] = d[i + 2] = v;
                }
                ctx.putImageData(id, 0, 0);
            } catch (e) { /* i bez predzpracovani ma OCR smysl */ }
            return c;
        }
        // Z prectenych cisel vybere Y (400-910 km) a X (930-1230 km) dle rozsahu S-JTSK v CR;
        // rozsahy se neprekryvaji -> prirazeni je jednoznacne. Navic:
        //  - stitky "Y: 596956.46" maji prednost pred hadanim podle rozsahu,
        //  - cisla psana s mezerami po tisicich ("596 956,46") se slepi dohromady,
        //  - desetinne cislo 100-1700 = vyska Z (Bpv), cislo bodu = prvni male cele cislo.
        function parseOcrCoords(text) {
            let y = null, x = null, z = null, name = null;
            const inY = v => v >= 400000 && v <= 910000, inX = v => v >= 930000 && v <= 1230000;
            // varianta textu se slepenymi tisicovymi skupinami: "596 956,46" -> "596956,46"
            const merged = text.replace(/(\d)[ \t]+(?=\d{3}(?:\D|$))/g, '$1');
            // 1) oznacene souradnice Y:/X:/Z: (nejspolehlivejsi)
            [text, merged].forEach(t => {
                const my = t.match(/(?:^|[^A-Za-z])[Yy]\s*[:=\-]?\s*(\d{6}(?:[.,]\d+)?)/);
                const mx = t.match(/(?:^|[^A-Za-z])[Xx]\s*[:=\-]?\s*(\d{6,7}(?:[.,]\d+)?)/);
                const mz = t.match(/(?:^|[^A-Za-z])[Zz]\s*[:=\-]?\s*(\d{2,4}(?:[.,]\d+)?)/);
                if (y === null && my) { const v = parseFloat(my[1].replace(',', '.')); if (inY(v)) y = v; }
                if (x === null && mx) { const v = parseFloat(mx[1].replace(',', '.')); if (inX(v)) x = v; }
                if (z === null && mz) { const v = parseFloat(mz[1].replace(',', '.')); if (v >= 100 && v <= 1700) z = v; }
            });
            // 2) podle rozsahu S-JTSK (z obou variant textu)
            const cands = [];
            [text, merged].forEach(t => (t.match(/\d+(?:[.,]\d+)?/g) || []).forEach(tok => cands.push(tok)));
            cands.forEach(tok => {
                const v = parseFloat(tok.replace(',', '.'));
                if (!isFinite(v)) return;
                if (y === null && inY(v)) y = v;
                else if (x === null && inX(v)) x = v;
                else if (z === null && tok.search(/[.,]/) >= 0 && v >= 100 && v <= 1700 && v !== y && v !== x) z = v;
                else if (name === null && v >= 1 && v < 100000 && tok.search(/[.,]/) < 0 && v !== y && v !== x) name = tok;
            });
            return { y: y, x: x, z: z, name: name };
        }
        async function ocrFromPhoto(event) {
            const file = event.target.files[0]; event.target.value = ''; if (!file) return;
            showOfflineProgress(0, 100, 'Čtu souřadnice z fotky…', '%');
            let worker = null;
            try {
                await ensureTesseract();
                const img = await _loadImageFromFile(file);
                worker = await Tesseract.createWorker('eng', 1, { ...AG.ocrCesty(), logger: m => { if (m.status === 'recognizing text') updateOfflineProgress(Math.round((m.progress || 0) * 100), 100); } });
                await worker.setParameters({
                    tessedit_char_whitelist: '0123456789.,;:=-/YXZyxz ',
                    preserve_interword_spaces: '1',
                    tessedit_pageseg_mode: '6'   // souvisly blok textu (stitek/tabulka souradnic)
                });
                // 1. pruchod: sedotonova fotka s roztazenym kontrastem
                const res1 = await worker.recognize(_prepForOcr(img, 2000, false));
                let best = parseOcrCoords((res1 && res1.data && res1.data.text) ? res1.data.text : '');
                // 2. pruchod jen kdyz chybi Y nebo X: tvrda binarizace (pomaha u slabeho tisku / rytych cisel)
                if (best.y === null || best.x === null) {
                    showOfflineProgress(0, 100, 'Čtu souřadnice z fotky (2. pokus)…', '%');
                    const res2 = await worker.recognize(_prepForOcr(img, 2000, true));
                    const alt = parseOcrCoords((res2 && res2.data && res2.data.text) ? res2.data.text : '');
                    best = { y: best.y !== null ? best.y : alt.y, x: best.x !== null ? best.x : alt.x, z: best.z !== null ? best.z : alt.z, name: best.name !== null ? best.name : alt.name };
                }
                hideOfflineProgress();
                applyOcrParsed(best);
            } catch (e) {
                hideOfflineProgress();
                agInfo('Čtení z fotky se nezdařilo: ' + ((e && e.message) ? e.message : e));
            } finally { if (worker) { try { await worker.terminate(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'logika:ocrFromPhoto'); } } }
        }
        // Vysledek OCR jen PREDVYPLNI formular - ulozeni az po kontrole uzivatelem
        // (nepozorovany preklep od OCR je horsi nez rucni prepis).
        function applyOcrParsed(r) {
            const note = document.getElementById('ocr-note');
            if (r.y === null && r.x === null && r.z === null && r.name === null) {
                if (note) { note.style.display = 'block'; note.innerHTML = 'Z fotky se nepodařilo nic přečíst. Zkus ostřejší záběr zblízka, kolmo na text, bez stínů.'; }
                return;
            }
            if (r.name !== null && !document.getElementById('custom-name').value) document.getElementById('custom-name').value = r.name;
            if (r.y !== null) document.getElementById('custom-y').value = agFmtPresne(r.y);
            if (r.x !== null) document.getElementById('custom-x').value = agFmtPresne(r.x);
            if (r.z !== null) { const _z = document.getElementById('custom-z'); if (_z && !_z.value) _z.value = r.z.toFixed(2); }
            if (note) {
                note.style.display = 'block';
                // OCR cte text z FOTKY, tedy libovolny cizi retezec -> escapovat.
                const _e = (window.AG && AG.esc) ? AG.esc : function (x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
                note.innerHTML = _lgT('Přečteno z fotky:') + ' ' + (r.name !== null ? _lgT('bod') + ' <b>' + _e(r.name) + '</b> · ' : '')
                    + (r.y !== null ? 'Y <b>' + agFmtM(r.y) + '</b>' : _lgT('Y se nenašlo')) + ' · '
                    + (r.x !== null ? 'X <b>' + agFmtM(r.x) + '</b>' : _lgT('X se nenašlo'))
                    + (r.z !== null ? ' · Z <b>' + r.z.toFixed(2) + '</b>' : '')
                    + '<br><b>Zkontroluj hodnoty proti originálu</b> — OCR se může splést.';
            }
        }
        // zpetna kompatibilita: puvodni vstup s textem (napr. z jinych modulu)
        function applyOcrResult(text) { applyOcrParsed(parseOcrCoords(text)); }
