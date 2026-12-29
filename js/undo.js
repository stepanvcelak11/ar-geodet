// ===== QTRIG - UNDO U MAZANI =====
// Po smazani zakazky / vlastniho bodu nabidne "Vratit zpet". Neinvazivni: obali existujici
// globalni funkce (deleteProject, deleteCustomPoint) z logika.js bez zasahu do jejich vnitrku.
//
// ⚠ v451 (29. 12. 2026) VRACI SE JEN TO, CO SE SMAZALO. Driv se pred kazdym mazanim vyfotilo
// CELE uloziste a "Vratit zpet" ho cele vratilo. Bod ulozeny mezi smazanim a vracenim tim
// zmizel (prumerovani casto dobehne prave v tech osmi vterinach) a s nim i cokoli dalsiho,
// co se mezitim ulozilo: nastaveni, prihlaseni, fronta k odeslani. U zakazky to bylo horsi:
// appka se po smazani prepne na jinou a jeji body ve snimku chybely, takze je vraceni SMAZALO.

(function () {
    'use strict';
    function sw(e, k) { if (window.AG && AG.swallow) AG.swallow(e, 'undo:' + k); }
    function kopie(x) { return JSON.parse(JSON.stringify(x)); }

    // ---- jeden bod ----------------------------------------------------------------
    // Vlozi zpatky body a spojnice (js/logika.js agVlozZpet) a zapomene je v kosi.
    function vratBody(body, cary) {
        try { if (typeof window.agVlozZpet === 'function') window.agVlozZpet(body, cary); } catch (e) { sw(e, 'vratBody'); }
        try { if (window.AGKos) body.forEach(function (p) { AGKos.zapomen('point', p.id); }); } catch (e) { sw(e, 'vratBody:kos'); }
    }
    function snimekBodu(id) {
        try {
            const p = persistentCustomPoints.find(x => x.id === id);
            if (!p) return null;
            return { bod: kopie(p), cary: kopie((typeof pointLines !== 'undefined' ? pointLines : []).filter(l => l.aId === id || l.bId === id)) };
        } catch (e) { sw(e, 'snimekBodu'); return null; }
    }

    // ---- cela zakazka ---------------------------------------------------------------
    // Vsechno, co k zakazce patri, ma klic `<zakazka>_…` (localStorage i cache databaze).
    function snimekZakazky() {
        try {
            const pid = activeProjectId, pref = pid + '_', i = projects.findIndex(p => p.id === pid);
            if (i < 0) return null;
            const s = { pid: pid, i: i, zakazka: kopie(projects[i]), ls: {}, mem: {} };
            for (let j = 0; j < localStorage.length; j++) { const k = localStorage.key(j); if (k && k.indexOf(pref) === 0) s.ls[k] = localStorage.getItem(k); }
            if (typeof _idbMem !== 'undefined' && _idbMem) Object.keys(_idbMem).forEach(k => { if (k.indexOf(pref) === 0) s.mem[k] = _idbMem[k]; });
            return s;
        } catch (e) { sw(e, 'snimekZakazky'); return null; }
    }
    // ⚠ #23 VRACENY BOD JE CERSTVA ZMENA. Firemni cloud (js/cloud-sync.js) resi konflikty podle
    // casu upravy `mts` a zapis se starsim casem server MLCKY zahodi. Po smazani uz na bod ma
    // nahrobek s casem smazani, takze bod s puvodnim `mts` by u kolegu zustal smazany.
    function orazitkuj(t) {
        try { const a = JSON.parse(t); if (!Array.isArray(a)) return t; const n = Date.now(); a.forEach(p => { if (p && p.id) p.mts = n; }); return JSON.stringify(a); }
        catch (e) { return t; }
    }
    function vratZakazku(s) {
        const zapisy = [];
        try {
            if (typeof _persistOfficialPoints === 'function') _persistOfficialPoints();   // stazene body zakazky, ze ktere odchazime
            if (!projects.some(p => p.id === s.pid)) projects.splice(Math.min(s.i, projects.length), 0, s.zakazka);
            localStorage.setItem('arProjectsList', JSON.stringify(projects));
            Object.keys(s.ls).forEach(k => { const v = /_arCustomPoints12$/.test(k) ? orazitkuj(s.ls[k]) : s.ls[k]; if (localStorage.getItem(k) !== v) localStorage.setItem(k, v); });
            Object.keys(s.mem).forEach(k => {
                const v = /_arCustomPoints12$/.test(k) ? orazitkuj(s.mem[k]) : s.mem[k];
                if (typeof _idbSet === 'function') zapisy.push(_idbSet(k, v));
            });
            activeProjectId = s.pid; localStorage.setItem('arActiveProjectId', s.pid);
        } catch (e) { sw(e, 'vratZakazku'); }
        try { if (window.AGKos) AGKos.zapomen('project', s.pid); } catch (e) { sw(e, 'vratZakazku:kos'); }
        // ⚠ #13 nejdriv dopsat, pak precist z disku a teprve z toho kreslit: obnova nesmi
        // vypadat hotova, kdyz se do databaze nezapsala.
        const kresli = () => {
            try {
                if (typeof renderProjectSelect === 'function') renderProjectSelect();
                if (typeof loadProjectSettings === 'function') loadProjectSettings();
                if (typeof renderManageList === 'function') renderManageList();
            } catch (e) { sw(e, 'vratZakazku:kresli'); }
            // Tezke prekresleni nad zivou kamerou ji umi "zamrznout" -> ozivit
            try { if (typeof ensureCameraAlive === 'function') setTimeout(() => ensureCameraAlive(true), 250); } catch (e) { sw(e, 'vratZakazku:kamera'); }
        };
        return Promise.all(zapisy).catch(() => null).then(() => (typeof hydrateActiveProject === 'function') ? hydrateActiveProject() : null).then(kresli, kresli);
    }

    let toast = null, hideTimer = null;
    function showUndo(msg, vrat) {
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'undo-toast';
            toast.style.cssText = 'position:fixed; left:50%; bottom:calc(env(safe-area-inset-bottom, 0px) + 88px); transform:translateX(-50%); z-index:1000001; '
                + 'display:flex; align-items:center; gap:10px; max-width:90%; padding:8px 8px 8px 16px; '
                + 'border-radius:12px; background:rgba(17,22,33,0.96); color:#fff; '
                + 'font-family:var(--font-display,sans-serif); '
                + 'box-shadow:0 8px 26px rgba(0,0,0,0.55); border:1px solid var(--glass-border,rgba(255,255,255,0.12));';
            const label = document.createElement('span'); label.id = 'undo-toast-label';
            label.style.cssText = 'font-size:calc(14px * var(--ag-font-scale, 1)); line-height:1.25;';   // nowrap zrusen: hlasky hromadnych operaci se nevesly
            const btn = document.createElement('button'); btn.id = 'undo-toast-btn';
            btn.textContent = 'Vrátit zpět';
            btn.style.cssText = 'flex:none; padding:8px 16px; border:none; border-radius:9px; cursor:pointer; '
                + 'background:var(--accent,#2f9e74); color:#0b1020; font-weight:700; font-size:calc(13px * var(--ag-font-scale, 1)); line-height:1; white-space:nowrap;';
            toast.appendChild(label); toast.appendChild(btn);
            document.body.appendChild(toast);
        }
        const label = document.getElementById('undo-toast-label');
        const btn = document.getElementById('undo-toast-btn');
        label.textContent = msg;
        btn.onclick = function () { hide(); vrat(); };
        toast.style.display = 'flex';
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(hide, 8000);
    }
    function hide() { if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; } if (toast) toast.style.display = 'none'; }

    // ⚠⚠ #27 PRENOS PRIZNAKU OBALENI. deleteCustomPoint obaluji ctyri moduly
    // (kos -> undo -> kalkulacka -> journal -> logika) a kazdy si dava vlastni
    // priznak. Kdyz ho novy obal nezdedi, priznaky predchozich ZMIZI — v bezici
    // appce pak plati jen pojistka toho posledniho v rade a kdokoli dalsi muze
    // obalit podruhe (dvojity toast „Vratit zpet", dvojity zapis do zurnalu).
    function wrap(name, snimek, ukaz) {
        const orig = window[name];
        if (typeof orig !== 'function' || orig._undoWrapped) return;   // idempotence (dvojí načtení)
        window[name] = function () {
            const s = snimek.apply(this, arguments);
            const ret = orig.apply(this, arguments);
            try { if (s) ukaz(s, arguments); } catch (e) { sw(e, 'wrap'); }
            return ret;
        };
        try { for (const k in orig) { if (/Wrapped$/.test(k)) window[name][k] = orig[k]; } } catch (e) { sw(e, 'wrap:priznaky'); }
        window[name]._undoWrapped = true;
    }

    wrap('deleteProject', snimekZakazky, function (s) {
        if (!projects.some(p => p.id === s.pid)) showUndo('Zakázka smazána', () => vratZakazku(s));
    });
    wrap('deleteCustomPoint', snimekBodu, function (s, args) {
        if (args[2]) return;   // hromadne mazani si vraceni celeho vyberu nabidne samo (js/grafika.js)
        if (!persistentCustomPoints.some(p => p.id === s.bod.id)) showUndo('Bod smazán', () => vratBody([s.bod], s.cary));
    });

    // Verejne API: stejny toast "Vrátit zpět" pro akce, ktere si vraceni resi samy.
    // Pouziva ho js/grafika.js u hromadnych operaci (posun, precislovani, kod, Helmert),
    // ktere driv nesly vratit vubec — zurnal si sice pamatoval before/after, ale
    // nikdo z nej neumel nic obnovit.
    window.AGUndo = {
        toast: function (msg, onUndo) {
            if (typeof onUndo !== 'function') return;
            showUndo(msg, onUndo);
        },
        vratBody: vratBody,
        hide: hide
    };
})();
