// ===== QTRIG - ZALOHA / OBNOVA VSECH DAT =====
// Export/import KOMPLETNIHO stavu appky (vsechny zakazky + nastaveni) do jednoho souboru.
// Pojistka proti tomu, ze localStorage tise spadne/vycisti se. Cte/zapisuje primo
// localStorage, nezavisle na ostatnich modulech. Po obnove se appka znovu nacte (reload).

(function () {
    'use strict';
    function T(cs, o) { var v = cs; try { if (window.AGJazyk) v = AGJazyk.t(cs); } catch (e) { v = cs; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }

    // Poslat zálohu ven z telefonu. Vrací Promise s tím, CO se stalo ('share' /
    // 'download' / 'abort') — razítko „zálohováno" se totiž smí napsat jen tehdy,
    // když soubor někde opravdu přistál. Na iPhonu (PWA z plochy) atribut download
    // u blob: URL mlčky nic neudělá, proto se jde přes js/sdilet-soubor.js; kdyby
    // ten modul chyběl, zůstane stažení odkazem jako dřív.
    function _ven(filename, text) {
        const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
        if (typeof window.agShareOrDownload === 'function') return window.agShareOrDownload(blob, filename, 'application/json');
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return Promise.resolve('download');
    }

    function _pocetBodu() {
        try { if (typeof persistentCustomPoints !== 'undefined' && Array.isArray(persistentCustomPoints)) return persistentCustomPoints.length; }
        catch (e) { window.AG && AG.swallow && AG.swallow(e, 'zaloha:_pocetBodu'); }
        return 0;
    }

    // JEDINÉ místo v appce, kde se píše razítko poslední zálohy. Klíče jsou historicky
    // TŘI (každá vrstva si zavedla vlastní) a čtou je různá místa — arLastBackupAt
    // výpis úložiště v logika.js, agLastBackupTs pruh v auto-zaloha.js, agLastBackup
    // vylepseni.js. Píšeme všechny naráz, aby jedna vrstva neměla zálohu za čerstvou
    // a druhá za starou. Vedle razítka jde i počet bodů, ať umí připomínka reagovat
    // na PŘÍRŮSTEK dat, ne jen na uplynulý čas.
    function _stampBackup() {
        try {
            const _ts = String(Date.now());
            localStorage.setItem('arLastBackupAt', _ts);
            localStorage.setItem('agLastBackupTs', _ts);
            localStorage.setItem('agLastBackup', _ts);
            localStorage.setItem('agLastBackupPts', String(_pocetBodu()));
            // Zakazka, ke ktere se ten pocet vaze. _pocetBodu() cte AKTIVNI zakazku,
            // kdezto zaloha je celeho stavu — bez teto znacky by pouhe prepnuti na
            // jinou zakazku s deseti body vyrobilo falesny "prirustek" a pruh by
            // vyzval k zaloze, kterou clovek prave udelal. Cte to js/auto-zaloha.js.
            try { localStorage.setItem('agLastBackupPid', String(typeof activeProjectId !== 'undefined' ? activeProjectId : '')); }
            catch (e2) { window.AG && AG.swallow && AG.swallow(e2, 'zaloha:_stampBackup'); }
            localStorage.removeItem('agBackupSnoozeTs');
        } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'zaloha:_stampBackup'); }
        if (typeof window.agRenderStorageUsage === 'function') { try { window.agRenderStorageUsage(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'zaloha:_stampBackup'); } }
    }

    // Po stažení appka NEMÁ jak zjistit, jestli soubor opravdu přistál v Souborech
    // (list sdílení jde zrušit, disk může být plný, PWA na iOS stahování tiše zahodí).
    // Dřív se razítko psalo naslepo — geodet pak sedm dní žil v přesvědčení, že zálohu
    // má. Radši se jednou zeptáme, než abychom mu lhali.
    function _potvrdUlozeni() {
        const t = T('Uložila se záloha?');
        const m = T('Zkontroluj, že soubor') + ' <b>' + T('opravdu') + '</b> ' + T('přistál v Souborech / iCloudu. Dokud to nepotvrdíš, appka zálohu za hotovou nepovažuje a bude ti ji dál připomínat.');
        try {
            if (typeof window.agConfirm === 'function') {
                return Promise.resolve(window.agConfirm({ title: t, message: m, okText: T('Ano, uložilo se'), cancelText: T('Nezdařilo se') })).then(ok => !!ok);
            }
        } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'zaloha:_potvrdUlozeni'); }
        try { return Promise.resolve(window.confirm(t + '\n\n' + T('Uložil se soubor do Souborů / iCloudu?'))); }
        catch (e) { return Promise.resolve(false); }
    }

    // DALSI IndexedDB databaze modulu — DRIVE v zaloze NEBYLY (zurnal, rastr podkladu,
    // fotky vytyceni se "uplnou" zalohou tise ztracely). Hodnoty jsou JSON-safe
    // (dataURL retezce / plain objekty). argeodet-usage ZAMERNE chybi: telemetrie
    // ma vlastni sync do cloudu, do zalohy dat nepatri.
    const EXTRA_DBS = {
        'argeodet-journal': { store: 'ops', schema: function (db) { var os = db.createObjectStore('ops', { keyPath: 'seq', autoIncrement: true }); os.createIndex('proj', 'proj', { unique: false }); os.createIndex('pt', ['proj', 'id'], { unique: false }); } },
        'agGeoOverlay': { store: 'kv', schema: function (db) { db.createObjectStore('kv'); } },
        'arGeodetFotky': { store: 'fotky', schema: function (db) { db.createObjectStore('fotky'); } },
        // Tyhle tri chybely a "Stahnout zalohu (vse)" se pritom tvarila kompletni.
        // Cely obsah techhle modulu lezi VYHRADNE v IndexedDB (v localStorage maji
        // jen par prepinacu), takze po obnove na novem telefonu byly geo-fotky,
        // hlasovky i fotky zavad nenavratne pryc — a u zavad zbyl seznam s mrtvymi
        // odkazy na fotky. Presne ten scenar, kvuli kteremu js/auto-zaloha.js
        // zalohu pripomina (iOS smaze uloziste PWA po ~7 dnech neaktivity).
        'agGeoFoto1': { store: 'foto', schema: function (db) { db.createObjectStore('foto', { keyPath: 'id' }); } },
        'agHlasovky1': { store: 'rec', schema: function (db) { db.createObjectStore('rec', { keyPath: 'id' }); } },
        'arGeodetZavady': { store: 'fotky', schema: function (db) { db.createObjectStore('fotky'); } },
        // v457: fotky místa u bodu (js/vlastni-pole.js) v souboru „vše“ chyběly, po obnově zbyl jen odkaz na ně
        'agPoleFoto': { store: 'f', schema: function (db) { db.createObjectStore('f'); } }
    };
    // KLICE, KTERE DO ZALOHY NESMI. Zaloha je jeden JSON, ktery uzivatel posila
    // mailem nebo AirDropem - drive s ni odchazel i PRISTUP K FIREMNIMU UCTU:
    //   agFirmaTok_v1   ... Bearer token tohoto zarizeni (plati 60 dni)
    //   agFirmaOff_v1   ... sul + PBKDF2 hash hesla (offline overovadlo)
    //   agFirmaBio_v1   ... navazani na Face ID / odemknuti telefonem
    //   agFirmaTrust_v1 ... pamatovane prihlaseni
    //   agFirmaSess_v1  ... aktivni prihlaseni
    //   agFirmaLastUser_v1 / agFirmaDevUsers_v1 ... kdo se na TOMHLE telefonu prihlasil
    //   agLoginFail_v1  ... brzda proti hadani hesla (obnovou by sla obejit)
    // Vsechny jsou navic vazane na konkretni telefon, takze v jinem zarizeni
    // stejne nedavaji smysl. agFirma_v1 (konfigurace firmy) v zaloze ZUSTAVA -
    // bez ni by obnova firemnimu uzivateli appku nerozchodila.
    // POZOR: seznam je vyctem, ne prefixem 'agFirma' - ten by sebral i agFirma_v1.
    const SECRET_KEYS = [
        'agFirmaTok_v1', 'agFirmaOff_v1', 'agFirmaBio_v1', 'agFirmaTrust_v1',
        'agFirmaSess_v1', 'agFirmaLastUser_v1', 'agFirmaDevUsers_v1',
        'agLoginFail_v1',
        // v451: klic vlastnika je hlavni klic k cele sprave (ucty, tarify, vzkazy). Do zalohy nesmi.
        'agFbKey_v1', 'agVlastnik_v1'
    ];
    // ⚠ v451 ADRESA SERVERU NENI DATO. Zaloha od nekoho ciziho umela prepsat adresu v agFirma_v1,
    // zatimco prihlaseni z telefonu zustalo: appka pak poslala platny token na cizi server.
    // Obnovi se jen adresa, kterou uz tenhle telefon pouziva; jinak plati vychozi.
    function bezCizihoServeru(v, ted) {
        let moje = null; try { moje = (JSON.parse(ted || 'null') || {}).api || null; } catch (e) { moje = null; }
        const projdi = o => { if (!o || typeof o !== 'object') return; Object.keys(o).forEach(k => {
            if (k === 'api') { if (o.api !== moje) delete o.api; return; }
            if (typeof o[k] === 'string' && o[k].charAt(0) === '{') { try { const z = JSON.parse(o[k]); projdi(z); o[k] = JSON.stringify(z); } catch (e) { /* obycejny text */ } } else projdi(o[k]);
        }); };
        try { const o = JSON.parse(v); projdi(o); return JSON.stringify(o); } catch (e) { return null; }
    }
    function isSecretKey(k) { return SECRET_KEYS.indexOf(k) >= 0; }

    // ZANORENA KOPIE TYCHZ UDAJU. Ulozene firmy (agFirmy_v1) drzi u KAZDEHO profilu
    // snapshot PROF_KEYS (js/ucty.js) - a v nem je zase agFirmaTok_v1 a agFirmaOff_v1.
    // Vyhozeni klicu o uroven vys je tedy neodstrani; profily se musi projit zvlast.
    // Kdyz obsahu nerozumime, klic radeji vypustime celý - nejistota se nevyvazi.
    // Dusledek pro uzivatele: po obnove zalohy chce prepnuti na JINOU firmu jedno
    // online prihlaseni. Prihlaseni do te prave aktivni zustava (viz import nize).
    var PROFILES_KEY = 'agFirmy_v1';
    function stripProfiles(json) {
        var a;
        try { a = JSON.parse(json); } catch (e) { return null; }
        if (!Array.isArray(a)) return null;
        a.forEach(function (p) {
            if (p && p.snap) SECRET_KEYS.forEach(function (k) { try { delete p.snap[k]; } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'zaloha:stripProfiles'); } });
        });
        try { return JSON.stringify(a); } catch (e) { return null; }
    }

    function _openDb(name, cfg) {
        return new Promise(function (res) {
            var r; try { r = indexedDB.open(name, 1); } catch (e) { return res(null); }
            r.onupgradeneeded = function (e) { try { if (!e.target.result.objectStoreNames.contains(cfg.store)) cfg.schema(e.target.result); } catch (er) { window.AG && AG.swallow && AG.swallow(er, 'zaloha:onupgradeneeded'); } };
            r.onsuccess = function () {
                var d = r.result;
                // SAMOLÉČBA (18. 9. 2026): databázi mohl přehled místa (js/ag-store.js) založit
                // prázdnou — sklad chybí a obnova by padla; o verzi výš ho schéma doplní.
                if (d && !d.objectStoreNames.contains(cfg.store)) {
                    var v2 = d.version + 1; try { d.close(); } catch (e) { self.AG && AG.swallow(e, 'zaloha:136'); }
                    var r2; try { r2 = indexedDB.open(name, v2); } catch (e) { return res(null); }
                    r2.onupgradeneeded = r.onupgradeneeded;
                    r2.onsuccess = function () { res(r2.result); };
                    r2.onerror = function () { res(null); };
                    r2.onblocked = function () { res(null); };
                    return;
                }
                res(d);
            };
            r.onerror = function () { res(null); };
            r.onblocked = function () { res(null); };
        });
    }
    // ⚠⚠ BLOB SE DO JSONU NEVEJDE. Geo-fotky (agGeoFoto1) i hlasovky (agHlasovky1)
    // drží média jako Blob a `JSON.stringify(blob)` z něj udělá `{}` — záloha by
    // tedy vypadala kompletní, ale obnovila by fotky a nahrávky PRÁZDNÉ, což je
    // horší než je tam nemít vůbec (uživatel se na ni spolehne). Proto se každý
    // Blob v hodnotě převede na dataURL a při obnově zpátky. Ostatní databáze
    // (dataURL řetězce, plain objekty) tím projdou beze změny.
    var BLOB_MARK = '__agBlob';
    function _blobToDataUrl(b) {
        return new Promise(function (res) {
            try {
                var fr = new FileReader();
                fr.onload = function () { res({ __agBlob: 1, type: b.type || '', d: String(fr.result || '') }); };
                fr.onerror = function () { res(null); };
                fr.readAsDataURL(b);
            } catch (e) { res(null); }
        });
    }
    function _dataUrlToBlob(o) {
        try {
            var s = String(o.d || ''), i = s.indexOf(',');
            if (i < 0) return null;
            var bin = atob(s.slice(i + 1));
            var arr = new Uint8Array(bin.length);
            for (var n = 0; n < bin.length; n++) arr[n] = bin.charCodeAt(n);
            return new Blob([arr], { type: o.type || '' });
        } catch (e) { return null; }
    }
    // Projde vlastní vlastnosti hodnoty a Bloby vymění za značku (a zpět).
    function _packRow(v) {
        if (!v || typeof v !== 'object') return Promise.resolve(v);
        var jobs = [];
        Object.keys(v).forEach(function (k) {
            if (typeof Blob !== 'undefined' && v[k] instanceof Blob) {
                jobs.push(_blobToDataUrl(v[k]).then(function (packed) { v[k] = packed; }));
            }
        });
        return jobs.length ? Promise.all(jobs).then(function () { return v; }) : Promise.resolve(v);
    }
    function _unpackRow(v) {
        if (!v || typeof v !== 'object') return v;
        Object.keys(v).forEach(function (k) {
            var x = v[k];
            if (x && typeof x === 'object' && x[BLOB_MARK]) v[k] = _dataUrlToBlob(x);
        });
        return v;
    }

    function _dumpDb(name, cfg) {
        return _openDb(name, cfg).then(function (db) {
            return new Promise(function (res) {
                if (!db || !db.objectStoreNames.contains(cfg.store)) return res(null);
                try {
                    var rows = [], inline = false;
                    var tx = db.transaction(cfg.store, 'readonly');
                    var st = tx.objectStore(cfg.store);
                    inline = st.keyPath != null;
                    var cur = st.openCursor();
                    cur.onsuccess = function (e) { var c = e.target.result; if (c) { rows.push([c.key, c.value]); c.continue(); } };
                    tx.oncomplete = function () {
                        try { db.close(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'zaloha:oncomplete'); }
                        Promise.all(rows.map(function (r) { return _packRow(r[1]); }))
                            .then(function () { res({ inline: inline, rows: rows }); })
                            ['catch'](function () { res({ inline: inline, rows: rows }); });
                    };
                    tx.onerror = function () { try { db.close(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'zaloha:onerror'); } res(null); };
                    tx.onabort = tx.onerror;
                } catch (e) { res(null); }
            });
        });
    }
    function _restoreDb(name, cfg, dump) {
        return _openDb(name, cfg).then(function (db) {
            return new Promise(function (res) {
                if (!db || !dump || !Array.isArray(dump.rows) || !db.objectStoreNames.contains(cfg.store)) { if (db) try { db.close(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'zaloha:_restoreDb'); } return res(false); }
                try {
                    var tx = db.transaction(cfg.store, 'readwrite');
                    var st = tx.objectStore(cfg.store);
                    try { st.clear(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'zaloha:_restoreDb'); }
                    dump.rows.forEach(function (row) { try { var v = _unpackRow(row[1]); if (dump.inline) st.put(v); else st.put(v, row[0]); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'zaloha:_restoreDb'); } });
                    tx.oncomplete = function () { try { db.close(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'zaloha:oncomplete'); } res(true); };
                    tx.onerror = function () { try { db.close(); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'zaloha:onerror'); } res(false); };
                    tx.onabort = tx.onerror;      // plný telefon transakci zruší bez onerror → obnova by čekala navždy
                } catch (e) { res(false); }
            });
        });
    }

    // Vlastní práce zálohy. Ven se volá přes window.exportAllData níž, který k tomu
    // přidává hlášku o neúspěchu — tichý pád (velký JSON.stringify se všemi fotkami,
    // plné úložiště) byl to nejhorší, co appka mohla udělat: po kliknutí na
    // „Zálohovat" se prostě nestalo nic.
    // SESTAVENÍ ZÁLOHY (25. 9. 2026: vytaženo, ať ho sdílí ruční soubor i záloha do účtu
    // js/zaloha-ucet.js). opts.bezExtra = bez dalších databází (fotky, hlasovky, žurnál,
    // rastr podkladu) — do účtu jdou jen data bodů a nastavení, fotky by ho přeplnily.
    async function _sestav(opts) {
        opts = opts || {};
        const data = {};
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (isSecretKey(k)) continue;          // prihlasovaci udaje do souboru nepatri
            data[k] = localStorage.getItem(k);
        }
        if (typeof data[PROFILES_KEY] === 'string') {
            const _clean = stripProfiles(data[PROFILES_KEY]);
            if (_clean === null) delete data[PROFILES_KEY]; else data[PROFILES_KEY] = _clean;
        }
        const idb = (typeof idbDumpAll === 'function') ? await idbDumpAll() : {};
        const extra = {};
        if (!opts.bezExtra) for (const name of Object.keys(EXTRA_DBS)) {
            try { const d = await _dumpDb(name, EXTRA_DBS[name]); if (d && d.rows.length) extra[name] = d; } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'zaloha:onerror'); }
        }
        return {
            app: 'QTRIG', type: opts.typ || 'full-backup', version: 3,
            exportedAt: new Date().toISOString(), keys: Object.keys(data).length, data: data, idb: idb, extra: extra
        };
    }
    async function _exportAllData() {
        const payload = await _sestav();
        const d = new Date(payload.exportedAt); const p = n => String(n).padStart(2, '0');
        const how = await _ven(`ar-geodet-zaloha-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.json`, JSON.stringify(payload));
        // Zrušený list sdílení = nic se neuložilo. Razítko se nepíše a pruh připomínky
        // zůstane viset — o to tu celou dobu jde.
        if (how === 'abort') return false;
        // Po sdílení víme, že soubor někam odešel; po stažení to appka nepozná a zeptá se.
        const ok = (how === 'share') ? true : await _potvrdUlozeni();
        if (ok) _stampBackup();
        return ok;
    }

    // Vrací Promise<boolean>: true = záloha je opravdu venku (a razítko je zapsané).
    // Nikdy se nezamítá — chybu ohlásí uživateli a vrátí false, aby ji nikdo nespolkl
    // cestou (do „Zálohovat" se dá kliknout i z Nastavení, mimo js/auto-zaloha.js).
    window.exportAllData = async function () {
        try { return await _exportAllData(); }
        catch (e) {
            console.warn('[zaloha] export', e);
            const m = (e && e.message) ? String(e.message) : T('Zkus uvolnit místo v telefonu a opakovat.');
            try {
                if (typeof window.agAlert === 'function') window.agAlert({ title: T('Záloha se nezdařila'), message: m });
                else if (typeof agInfo === 'function') agInfo(T('Záloha se nezdařila: {m}', { m: m }));
            } catch (e2) { window.AG && AG.swallow && AG.swallow(e2, 'zaloha:exportAllData'); }
            return false;
        }
    };
    // ⚠ Vlaječka pro js/vylepseni.js:728 (wrapBackup). Ten si kolem exportAllData
    // přidával VLASTNÍ obal, který razítko 'agLastBackup' psal bezpodmínečně hned po
    // zavolání — tedy i po „Nezdařilo se". Tím by celá poctivost razítka padla, protože
    // připomínka v js/auto-zaloha.js bere z historických klíčů to NEJNOVĚJŠÍ. Flag je
    // jeho vlastní pojistka proti dvojímu obalení, takže stačí ji nasadit tady.
    window.exportAllData._agStamp = true;

    // ⚠ 29. 8. 2026: PŘIPOMÍNKA ZÁLOHY UŽ TADY NENÍ. Byla tu jako toast po 14 dnech
    // a spolu s modálem z js/vylepseni.js a pruhem z js/auto-zaloha.js na uživatele
    // po startu vyskakovala tři upozornění na totéž, každé s vlastním razítkem
    // i odkladem. Zbyl JEDEN pruh v js/auto-zaloha.js.

    window.importAllData = function (event) {
        const file = event.target.files[0]; event.target.value = '';
        if (!file) return;
        const r = new FileReader();
        r.onload = async function (e) {
            let payload;
            try { payload = JSON.parse(e.target.result); }
            catch (err) { agInfo(T('Soubor zálohy je poškozený nebo to není JSON.')); return; }
            if (!payload || typeof payload.data !== 'object' || payload.data === null) {
                agInfo(T('Tohle nevypadá jako záloha QTRIG.')); return;
            }
            const keys = Object.keys(payload.data);
            // destruktivni potvrzeni v app dialogu (fallback na nativni, kdyz bridge chybi)
            const msg = T('Obnovit zálohu ({n} položek)?', { n: keys.length }) + '\n\n' + T('Přepíše současná data této aplikace a stránka se znovu načte.');
            const ok = (typeof window.agAsk === 'function') ? await agAsk(msg, { danger: true, okText: T('Obnovit') }) : confirm(msg);
            if (!ok) return;
            try { await _obnov(payload); } catch (err) { agInfo((err && err.message) ? err.message : String(err)); }
        };
        r.readAsText(file);
    };
    // OBNOVA ZE ZÁLOHY (sdílená: soubor i záloha z účtu). Vyhodí Error se srozumitelnou
    // zprávou; při úspěchu stránku znovu načte (opts.bezReload = nechá na volajícím).
    // ZÁMEK ZÁPISU (v457): než se stránka znovu načte, ukládají ostatní moduly svůj stav z paměti
    // (při odchodu, časovačem) a přepsaly by čerstvě obnovená data těmi starými. Do konce obnovy
    // proto do úložiště nikdo jiný nepíše; načtení stránky zámek samo zruší.
    let _odemkni = null;
    function _zamkni() {
        const P = Storage.prototype, p = { setItem: P.setItem, removeItem: P.removeItem, clear: P.clear };
        Object.keys(p).forEach(k => { P[k] = function () { return this === localStorage ? undefined : p[k].apply(this, arguments); }; });
        window._agObnovuje = true;
        _odemkni = () => { Object.keys(p).forEach(k => { P[k] = p[k]; }); window._agObnovuje = false; _odemkni = null; };
    }
    async function _obnov(payload, opts) {
        try { return await _obnovData(payload, opts); }
        catch (e) { if (_odemkni) _odemkni(); throw e; }
    }
    async function _obnovData(payload, opts) {
        opts = opts || {};
        if (!payload || typeof payload.data !== 'object' || payload.data === null) throw new Error(T('Tohle nevypadá jako záloha QTRIG.'));
        const keys = Object.keys(payload.data);
        {
            // Atomicky: snapshot -> smazat -> zapsat; pri chybe (plna kvota) vratit snapshot,
            // aby nikdy nezustal polovicne obnoveny stav (cast klicu novych, cast starych).
            const snapshot = {};
            for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); snapshot[k] = localStorage.getItem(k); }
            try {
                localStorage.clear();
                keys.forEach(k => {
                    if (isSecretKey(k)) return;
                    let v = payload.data[k];
                    if (typeof v !== 'string') return;
                    // starsi zalohy (porizene pred touhle opravou) nesou udaje i uvnitr profilu
                    if (k === PROFILES_KEY) { const c = stripProfiles(v); if (c === null) return; v = c; }
                    if (k === 'agFirma_v1' || k === PROFILES_KEY) { v = bezCizihoServeru(v, snapshot.agFirma_v1); if (v === null) return; }
                    localStorage.setItem(k, v);
                });
                // Prihlaseni patri TOMUHLE telefonu, ne zaloze: stara (nebo cizi)
                // zaloha nesmi podstrcit svuj token ani odhlasit toho, kdo obnovuje.
                SECRET_KEYS.forEach(k => { if (typeof snapshot[k] === 'string') localStorage.setItem(k, snapshot[k]); });
            } catch (err) {
                try { localStorage.clear(); Object.keys(snapshot).forEach(k => localStorage.setItem(k, snapshot[k])); } catch (e2) { window.AG && AG.swallow && AG.swallow(e2, 'zaloha:obnov'); }
                throw new Error(T('Obnova se nezdařila (úložiště plné?), původní data byla vrácena beze změny: {e}', { e: ((err && err.message) ? err.message : err) }));
            }
            _zamkni();
            if (payload.idb && typeof idbRestoreAll === 'function') {
                try { if (!(await idbRestoreAll(payload.idb))) throw new Error(T('databáze telefonu zápis odmítla')); }
                catch (e3) {
                    // V-04: „Obnoveno“ se smí říct, jen když se body opravdu zapsaly a jdou přečíst zpátky
                    if (_odemkni) _odemkni();
                    try { localStorage.clear(); Object.keys(snapshot).forEach(k => localStorage.setItem(k, snapshot[k])); } catch (e2) { window.AG && AG.swallow && AG.swallow(e2, 'zaloha:obnov:zpet'); }
                    throw new Error(T('Obnova se nezdařila, původní data zůstala beze změny: {e}', { e: ((e3 && e3.message) ? e3.message : e3) }));
                }
            }
            // zalohy v3: obnova dalsich databazi (zurnal, rastr podkladu, fotky vytyceni);
            // starsi zalohy (v2) polozku extra nemaji -> preskoci se
            let nevesloSe = false;
            if (payload.extra && typeof payload.extra === 'object') {
                for (const name of Object.keys(EXTRA_DBS)) {
                    if (payload.extra[name]) { try { if (!(await _restoreDb(name, EXTRA_DBS[name], payload.extra[name]))) nevesloSe = true; } catch (e4) { nevesloSe = true; window.AG && AG.swallow && AG.swallow(e4, 'zaloha:importAllData'); } }
                }
            }
            if (opts.bezReload) _odemkni();
            else {
                if (nevesloSe && typeof window.agAlert === 'function') {
                    try { await window.agAlert({ title: T('Obnova není úplná'), message: T('Body a nastavení jsou zpátky, ale část fotek nebo nahrávek se obnovit nepodařila. Nejspíš je v telefonu málo místa. Soubor zálohy si nech.') }); }
                    catch (e5) { window.AG && AG.swallow && AG.swallow(e5, 'zaloha:obnov:hlaska'); }
                }
                location.reload();
            }
        }
        return true;
    }
    window.AGZaloha = { sestav: _sestav, obnov: _obnov };
})();
