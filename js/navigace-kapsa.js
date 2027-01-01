// ===== QTRIG — NAVIGACE V KAPSE: k bodu bez koukání na mobil (ag/lazy) =====================
// (v450, uživatel: „bez toho, že by se člověk díval do mobilu … čistě podle vibrací. Když jde od bodu
//  pryč, zavibruje jednou. Šikmo k němu 2krát. Přímo k bodu 3krát. Do 10 metrů začne hodně vibrovat"
//  + „ať tam fungují i zvukové hlášky" + „to může člověk nastavit, kdy to má jak vibrovat, jaký zvuk")
//
// SMĚR SE BERE Z CHŮZE, NE Z KOMPASU: telefon v kapse leží jakkoli, takže kompas nic neříká. Srovnává
// se, kam jsem se za posledních pár metrů posunul, se směrem k bodu. Důsledek: když se STOJÍ, směr
// neexistuje a telefon mlčí — říká to i úvodní okno.
// ČTYŘI STAVY: pryc (víc než 80° vedle) · sikmo (25–80°) · primo (do 25°) · blizko (v okruhu podle přesnosti GPS nebo v nastaveném).
// Mezi stavy je 8° rezerva a stav musí vydržet dva kroky po sobě, ať to na hranici nepřeskakuje.
// KANÁLY: vibrace (jen telefony, co je umí — iPhone v prohlížeči NE), pípání, hlas; hodinky Garmin
// dostanou cíl i počty vibrací přes js/hodinky.js a vibrují samy.
// DISPLEJ MUSÍ ZŮSTAT ROZSVÍCENÝ: web se zhasnutým displejem nesmí vibrovat ani číst GPS. Proto černá
// obrazovka přes všechno (OLED ji skoro nesvítí), zámek proti zhasnutí a žádné klepnutí neprojde do
// appky. Ven se jde podržením tlačítka — v kapse se samo nestiskne.
// Odstranění: smaž js/navigace-kapsa.js + <script> a řádek #set-kapsa v index.html, tlačítko
// data-a="kapsa" v js/karta-bodu-plus.js a záznam v js/zaklad.js; python scripts/gen_sw_assets.py --bump.
// ==========================================================================================
(function () {
    'use strict';
    if (window.AGKapsa) return;
    var ID = 'ag-kapsa', KEY = 'agKapsa_v1', STYLE_ID = 'ag-kapsa-style';
    function swallow(e, kde) { try { window.AG && AG.swallow && AG.swallow(e, 'navigace-kapsa:' + kde); } catch (e2) { /* nic */ } }
    function T(cs, o) { var v = cs; try { if (window.AGJazyk) v = AGJazyk.t(cs); } catch (e) { v = cs; } return o ? String(v).replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

    // ---- nastavení -----------------------------------------------------------------------------
    var STAVY = [
        { k: 'pryc', n: 'Jdeš pryč od bodu', p: 'zpátky, doleva nebo doprava' },
        { k: 'sikmo', n: 'Jdeš šikmo k bodu', p: 'trochu vlevo nebo vpravo' },
        { k: 'primo', n: 'Jdeš přímo k bodu', p: 'pokračuj rovně' },
        { k: 'blizko', n: 'Jsi blízko', p: 'dlouhé silné vibrace, pak vytáhni mobil' }
    ];
    var VYCHOZI = {
        kanal: { vib: true, zvuk: true, hlas: true, bzuk: false },
        stav: {
            pryc: { n: 1, vib: true, zvuk: true, hlas: true }, sikmo: { n: 2, vib: true, zvuk: true, hlas: true },
            primo: { n: 3, vib: true, zvuk: true, hlas: true }, blizko: { n: 5, vib: true, zvuk: true, hlas: true }
        },
        delka: 'stredni', interval: 5, blizko: 0, hlasitost: 80, dalka: 50, pozor: true, verze: 2      // blizko 0 = podle přesnosti GPS
    };
    var DELKY = { kratka: 130, stredni: 240, dlouha: 420 };
    function klon(o) { return JSON.parse(JSON.stringify(o)); }
    function cislo(x, def, od, po) { x = +x; return isFinite(x) ? Math.min(po, Math.max(od, x)) : def; }
    // z uloženého se bere jen to, co sedí — poškozený zápis nesmí rozbít navigaci
    function srovnej(s) {
        var v = klon(VYCHOZI);
        if (!s || typeof s !== 'object') return v;
        ['vib', 'zvuk', 'hlas', 'bzuk'].forEach(function (k) { if (s.kanal && typeof s.kanal[k] === 'boolean') v.kanal[k] = s.kanal[k]; });
        STAVY.forEach(function (x) {
            var a = s.stav && s.stav[x.k]; if (!a) return;
            v.stav[x.k].n = Math.round(cislo(a.n, v.stav[x.k].n, 1, 5));
            ['vib', 'zvuk', 'hlas'].forEach(function (k) { if (typeof a[k] === 'boolean') v.stav[x.k][k] = a[k]; });
        });
        if (DELKY[s.delka]) v.delka = s.delka;
        if ([0, 3, 5, 8, 15].indexOf(+s.interval) >= 0) v.interval = +s.interval;
        // do v455 bylo výchozích 10 m a ukládalo se s každou změnou → stará desítka není volba, platí GPS
        if ([0, 5, 10, 20, 30].indexOf(+s.blizko) >= 0 && !(+s.blizko === 10 && !(+s.verze >= 2))) v.blizko = +s.blizko;
        if ([0, 25, 50, 100].indexOf(+s.dalka) >= 0) v.dalka = +s.dalka;
        v.hlasitost = Math.round(cislo(s.hlasitost, v.hlasitost, 10, 100));
        if (typeof s.pozor === 'boolean') v.pozor = s.pozor;
        return v;
    }
    var nast; try { nast = srovnej(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { nast = klon(VYCHOZI); }
    function uloz() { try { localStorage.setItem(KEY, JSON.stringify(nast)); } catch (e) { swallow(e, 'uloz'); } }
    function umiVibrovat() { return typeof navigator.vibrate === 'function'; }

    // ---- výpočet (čisté funkce, testují se bez telefonu) ------------------------------------------
    var RAD = Math.PI / 180;
    function vzdal(a, b) { var y = (b.lat - a.lat) * 111320, x = (((b.lng - a.lng + 540) % 360) - 180) * 111320 * Math.cos((a.lat + b.lat) / 2 * RAD); return Math.sqrt(x * x + y * y); }
    function azimut(a, b) { var y = (b.lat - a.lat), x = (((b.lng - a.lng + 540) % 360) - 180) * Math.cos((a.lat + b.lat) / 2 * RAD); return (Math.atan2(x, y) / RAD + 360) % 360; }
    function rozdil(a, b) { return ((a - b + 540) % 360) - 180; }     // −180…180, kladné = doprava

    // Kurz chůze: poloha teď proti nejbližší starší poloze, která je aspoň `min` metrů daleko. Kratší
    // základna by z nepřesnosti GPS udělala šum, delší by reagovala na otočení pozdě.
    function kurzChuze(hist, acc) {
        var n = hist.length; if (n < 2) return null;
        var ted = hist[n - 1], min = Math.min(8, Math.max(4, (acc || 8) * 0.5)), i, posun4 = 0, pul = null, zac = null;
        for (i = n - 2; i >= 0 && ted.t - hist[i].t <= 5000; i--) {
            posun4 = Math.max(posun4, vzdal(hist[i], ted)); zac = hist[i];
            if (!pul && ted.t - hist[i].t >= 2400) pul = hist[i];
        }
        if (posun4 < Math.min(3.2, Math.max(2.2, (acc || 8) * 0.4))) return null;      // stojí: za 5 s nic, co by nebylo jen chvění GPS
        // chůze má obě půlky posledních pěti vteřin stejným směrem; chvění polohy na místě ne
        if (pul && zac && pul !== zac && vzdal(zac, pul) > 0.4 && Math.abs(rozdil(azimut(pul, ted), azimut(zac, pul))) > 75) return null;
        for (i = n - 2; i >= 0 && ted.t - hist[i].t <= 15000; i--) if (vzdal(hist[i], ted) >= min) return azimut(hist[i], ted);
        return null;
    }
    // stav podle odchylky; `byl` = dosavadní stav (hranice se posune o 8° v jeho prospěch)
    function stavPodle(odch, byl) {
        var a = Math.abs(odch), m1 = 25, m2 = 80;
        if (byl === 'primo') m1 += 8;
        else if (byl === 'sikmo') m2 += 8;
        else if (byl === 'pryc') m2 -= 8;
        return a <= m1 ? 'primo' : a <= m2 ? 'sikmo' : 'pryc';
    }
    function vetaSmeru(stav, odch) {
        if (stav === 'primo') return T('Rovně');
        if (stav === 'sikmo') return odch > 0 ? T('Trochu doprava') : T('Trochu doleva');
        if (Math.abs(odch) > 135) return T('Zpátky');
        return odch > 0 ? T('Doprava') : T('Doleva');
    }
    function jazyk() { return (window.AGJazyk && AGJazyk.locale) ? AGJazyk.locale() : 'cs-CZ'; }
    function desetiny(x) { try { return x.toLocaleString(jazyk(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }); } catch (e) { return x.toFixed(1); } }
    function kratce(d) { return d >= 1000 ? desetiny(d / 1000) + ' km' : Math.round(d) + ' m'; }
    function vetaDalky(d) {
        if (d >= 1000) return T('{n} kilometrů', { n: desetiny(d / 1000) });
        var m = Math.round(d); if (m === 1) return T('1 metr'); if (m >= 2 && m <= 4) return T('{n} metry', { n: m });
        return T('{n} metrů', { n: d >= 200 ? Math.round(d / 10) * 10 : d >= 30 ? Math.round(d / 5) * 5 : Math.round(d) });
    }

    // KDY PŘESTAT VÉST (v456, uživatel: „navádět tak dlouho, jak je dobrá GPS … ať mě to nestopne na 10 m"):
    // směr má smysl, dokud je bod dál než nepřesnost polohy. Pod 3 m už směr z chůze nejde poznat.
    function okruhBlizko(acc, nastaveno) { return Math.max(nastaveno || 3, Math.min(20, acc || 8)); }

    // Jeden krok navádění. `s` = paměť (mění se), vrací null nebo { stav, odch, d, novy, dorazil, hlas }.
    function krok(s, ted, poloha, cil, n) {
        s.hist = s.hist || [];
        var posl = s.hist[s.hist.length - 1];
        if (!posl || posl.lat !== poloha.lat || posl.lng !== poloha.lng) { s.hist.push({ t: ted, lat: poloha.lat, lng: poloha.lng }); s.zmena = ted; }
        else if (ted - posl.t > 1500) s.hist.push({ t: ted, lat: poloha.lat, lng: poloha.lng });     // stojí → ať se to z dějin pozná
        while (s.hist.length && ted - s.hist[0].t > 20000) s.hist.shift();
        var d = vzdal(poloha, cil), acc = poloha.acc || 8, okruh = okruhBlizko(acc, n.blizko), stav, odch = null;
        s.d = d;
        if (acc > 60) { s.cekam = 'slaba'; return null; }
        if (d <= okruh || (s.stav === 'blizko' && d <= Math.max(okruh * 1.3, okruh + 2))) stav = 'blizko';
        else {
            var k = kurzChuze(s.hist, acc);
            if (k == null) { s.cekam = 'stojis'; s.kand = null; return null; }
            odch = rozdil(azimut(poloha, cil), k);
            stav = stavPodle(odch, s.stav);
        }
        s.cekam = null; s.odch = odch;
        // nový stav musí vydržet dva kroky (kromě „blízko" — tam se nečeká)
        if (stav !== s.stav && stav !== 'blizko' && s.stav) {
            if (s.kand !== stav) { s.kand = stav; return null; }
        }
        s.kand = null;
        var novy = stav !== s.stav, po = (stav === 'blizko' ? 12 : d <= 25 ? Math.min(3, n.interval) : n.interval) * 1000;      // blízko: jednou a pak jen připomenout, dřív to hučelo bez přestávky
        s.stav = stav;
        var dorazil = stav === 'blizko' && !s.dorazil && d <= Math.max(3, Math.min(5, acc * 0.6));
        if (stav !== 'blizko') s.dorazil = false;
        if (!novy && !dorazil && (!po || ted - (s.posledni || 0) < po)) return null;
        var dozniva = dorazil && !novy && ted - (s.posledni || 0) < 4000;      // „blízko“ ještě zní → dojití řekne jen hlas
        s.posledni = ted;
        if (dorazil) s.dorazil = true;
        // hlas: změna směru hned, jinak jen po ujitém úseku (ať to pořád nemluví)
        var hlas = null;
        if (dorazil) hlas = T('Jsi u bodu.');
        else if (stav === 'blizko') { if (novy) hlas = T('Bod je blízko.') + ' ' + vetaDalky(d); }
        else if (novy) hlas = vetaSmeru(stav, odch) + ', ' + vetaDalky(d);
        else if (n.dalka && s.hlasD != null && Math.abs(s.hlasD - d) >= n.dalka) hlas = vetaDalky(d);
        if (hlas) s.hlasD = d;
        return { stav: stav, odch: odch, d: d, novy: novy, dorazil: dorazil, hlas: hlas, dozniva: dozniva };
    }

    // vzor vibrací: n pulzů s mezerou, kterou jde v kapse rozeznat; „blízko" = dlouhé silné
    function vzorVibraci(stav, n) {
        var L = DELKY[n.delka] || 240, v = [], i, p = n.stav[stav].n;
        if (stav === 'blizko') L = Math.max(400, L * 1.6);
        var mezera = stav === 'blizko' ? 90 : Math.max(170, L * 0.8);
        for (i = 0; i < p; i++) { if (i) v.push(Math.round(mezera)); v.push(Math.round(L)); }
        return v;
    }

    // ---- výstupy: vibrace, pípání, hlas, bzučení -----------------------------------------------------------
    var ac = null;
    function zvukStart() {
        try {
            // iPhone: ať pípá i s přepínačem na tichý režim (Safari 16.4+)
            if (navigator.audioSession) navigator.audioSession.type = 'playback';
        } catch (e) { swallow(e, 'audioSession'); }
        try {
            var A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
            if (!ac) ac = new A();
            if (ac.state !== 'running') ac.resume();
        } catch (e) { swallow(e, 'zvukStart'); }
        return ac;
    }
    var TON = { pryc: 520, sikmo: 1050, primo: 1900, blizko: 2600, pozor: 780 };
    // VYPNOUT = HNED TICHO (v453): rozehrané pípání jinak dojelo ještě několik sekund po vypnutí
    var hraje = [];
    function zmlkni() { hraje.forEach(function (o) { try { o.disconnect(); o.stop(); } catch (e) { /* už dohrál */ } }); hraje = []; }
    // ZVUK BĚHEM CHŮZE (v454, uživatel: „ať jde zvuk vypnout hned a případně i hned zapnout během navigování")
    function ztlumeno() { return !!(bezi && bezi.ticho); }
    function tony(c, druh, hz, g, vzor, vystup) {
        var t = c.currentTime + 0.03;
        for (var i = 0; i < vzor.length; i++) {
            var dl = vzor[i] / 1000;
            if (i % 2 === 0) {
                var o = c.createOscillator(), z = c.createGain();
                o.type = druh; o.frequency.value = hz;
                z.gain.setValueAtTime(0.0001, t); z.gain.exponentialRampToValueAtTime(Math.max(0.0002, g), t + 0.012);
                z.gain.setValueAtTime(Math.max(0.0002, g), t + Math.max(0.02, dl - 0.03)); z.gain.exponentialRampToValueAtTime(0.0001, t + dl);
                o.connect(z); z.connect(vystup); o.start(t); o.stop(t + dl + 0.02);
                hraje.push(o); o.onended = function () { var ja = this; hraje = hraje.filter(function (x) { return x !== ja; }); };
            }
            t += dl;
        }
    }
    // BZUČENÍ: náhrada vibrací tam, kde je web nesmí pustit (iPhone). Hluboký tón naplno rozechvívá tělo
    // telefonu; 230 Hz = kůže je nejcitlivější na 200–300 Hz. Jestli to projde kapsou, záleží na telefonu
    // a látce → ve výchozím stavu vypnuté a v okně je napsané, ať si to člověk vyzkouší.
    var BZUK_HZ = 230;
    function bzuci() { return nast.kanal.bzuk && !umiVibrovat(); }
    // strana: −1 vlevo … 1 vpravo (ve sluchátkách je slyšet, na kterou stranu se má zabočit)
    function zazni(stav, vzor, strana, pip) {
        zmlkni();
        var bz = bzuci(); if (ztlumeno() || (!pip && !bz)) return;
        var c = zvukStart(); if (!c) return;
        try {
            if (bz) tony(c, 'sine', BZUK_HZ, pip ? 0.55 : 1, vzor, c.destination);
            if (!pip) return;
            var vystup = c.destination;
            if (c.createStereoPanner) { var pan = c.createStereoPanner(); pan.pan.value = Math.max(-0.9, Math.min(0.9, strana || 0)); pan.connect(vystup); vystup = pan; }
            tony(c, 'square', TON[stav] || 1000, Math.pow(nast.hlasitost / 100, 1.6) * (bz ? 0.45 : 0.9), vzor, vystup);
        } catch (e) { swallow(e, 'zazni'); }
    }
    function mluv(txt, hned) {
        try {
            var S = window.speechSynthesis; if (!S || !window.SpeechSynthesisUtterance || ztlumeno()) return;
            if (S.speaking || S.pending) { if (!hned) return; S.cancel(); }
            var u = new SpeechSynthesisUtterance(txt), loc = jazyk();
            u.lang = loc; u.volume = nast.hlasitost / 100; u.rate = 1.05;
            var v = S.getVoices().filter(function (x) { return String(x.lang).replace('_', '-').toLowerCase().indexOf(loc.slice(0, 2)) === 0; });
            if (v.length) u.voice = v.filter(function (x) { return x.localService; })[0] || v[0];
            S.speak(u);
        } catch (e) { swallow(e, 'mluv'); }
    }
    function signal(stav, udalost) {
        var a = nast.stav[stav], v = vzorVibraci(stav, nast), o = udalost || {};
        if (!o.dozniva && nast.kanal.vib && a.vib && umiVibrovat()) { try { navigator.vibrate(v); } catch (e) { swallow(e, 'vibrace'); } }
        if (!o.dozniva) zazni(stav, v, o.odch == null ? 0 : Math.sin(o.odch * RAD), nast.kanal.zvuk && a.zvuk);
        if (nast.kanal.hlas && a.hlas && o.hlas) mluv(o.hlas, !!(o.novy || o.dorazil));
    }

    // ---- běh ------------------------------------------------------------------------------------
    var bezi = null;       // { cil, s, tik, wake }
    function cil() {
        try {
            var id = (typeof highlightedPointId !== 'undefined') ? highlightedPointId : null; if (id == null) return null;
            var a = (typeof arPoints !== 'undefined' && arPoints) || [], b = (typeof persistentCustomPoints !== 'undefined' && persistentCustomPoints) || [], i;
            for (i = 0; i < a.length; i++) if (a[i] && a[i].id === id) return a[i];
            for (i = 0; i < b.length; i++) if (b[i] && b[i].id === id) return b[i];
        } catch (e) { swallow(e, 'cil'); }
        return null;
    }
    function poloha() {
        try {
            if (typeof userLat === 'number' && typeof userLng === 'number' && isFinite(userLat) && isFinite(userLng))
                return { lat: userLat, lng: userLng, acc: (typeof currentGpsAccuracy === 'number' && currentGpsAccuracy > 0) ? currentGpsAccuracy : null };
        } catch (e) { swallow(e, 'poloha'); }
        return null;
    }
    function nesvit() {
        if (!bezi || document.visibilityState !== 'visible') return;
        // bez zámku displej po chvíli zhasne a navádění umlkne → musí se to říct hned, ne až v lese
        var ne = function () { var x = document.querySelector('#ag-kapsa-cerna .kp-p'); if (x) x.textContent = T('Telefon nedovolí držet displej rozsvícený. V jeho nastavení prodluž dobu do zamčení, jinak navigace po zhasnutí umlkne.'); };
        if (!('wakeLock' in navigator)) { ne(); return; }
        navigator.wakeLock.request('screen').then(function (w) { if (bezi) bezi.wake = w; else w.release(); }, ne);
    }
    // VÝSTRAHA: sráz, důl nebo lom, který zná mapa, do 25 m v půlkruhu před sebou. Víc appka neví.
    function pozor(p, k) {
        if (!nast.pozor || !window.AGMapaTeren || !AGMapaTeren.znacky) return;
        var z = AGMapaTeren.znacky(), ted = Date.now(); bezi.pozor = bezi.pozor || {};
        for (var i = 0; i < z.length; i++) {
            var q = z[i]; if (!/^(sraz|dul|lom|zavrt)$/.test(q.typ)) continue;
            var d = vzdal(p, q), kl = q.typ + Math.round(q.lat * 5000) + '_' + Math.round(q.lng * 5000);
            if (d > 25 || (k != null && Math.abs(rozdil(azimut(p, q), k)) > 90) || ted - (bezi.pozor[kl] || 0) < 45000) continue;
            bezi.pozor[kl] = ted;
            if (nast.kanal.vib && umiVibrovat()) { try { navigator.vibrate([1200]); } catch (e) { swallow(e, 'vibrace'); } }
            zazni('pozor', [900], 0, nast.kanal.zvuk);
            if (nast.kanal.hlas) mluv(T('Pozor') + ': ' + T(AGMapaTeren.DRUHY[q.typ].n) + ', ' + vetaDalky(d), true);
            pis(T('Pozor') + ': ' + T(AGMapaTeren.DRUHY[q.typ].n));
            return true;
        }
    }
    // POLOHA SE PŘESTALA OBNOVOVAT: v kapse je ticho stejné jako „jdeš dobře", tak to musí být slyšet a cítit.
    // Dva dlouhé pulzy, pak znovu po půl minutě; s poslední známou polohou se dál nenavádí.
    var MLCI = 15000;
    function zamrzla() {
        var f = window.AGFix, ted = Date.now();
        if (!f || !f.ts || f.manual || ted - f.ts < MLCI) { bezi.mlci = 0; return false; }
        var t = T('Poloha se přestala obnovovat');
        pis(t); bezi.s.hist = []; bezi.s.kand = null;
        var z = document.getElementById('ag-kapsa-zn'); if (z) z.textContent = '!';
        if (!bezi.mlci || ted - bezi.mlci >= 30000) {
            bezi.mlci = ted;
            if (nast.kanal.vib && umiVibrovat()) { try { navigator.vibrate([900, 300, 900]); } catch (e) { swallow(e, 'vibrace'); } }
            zazni('pozor', [600, 250, 600], 0, nast.kanal.zvuk);
            if (nast.kanal.hlas) mluv(t + '. ' + T('Zastav se.'), true);
        }
        return true;
    }
    function pis(t) { var x = document.getElementById('ag-kapsa-txt'); if (x) x.textContent = t; }
    function tik() {
        if (!bezi) return;
        if (document.visibilityState !== 'visible') return;
        var p = poloha(), c = bezi.cil, d = document.getElementById('ag-kapsa-d'), z = document.getElementById('ag-kapsa-zn');
        if (!p) { pis(T('Čekám na GPS…')); return; }
        if (zamrzla()) return;
        var u = krok(bezi.s, Date.now(), p, c, nast);
        if (d) d.textContent = kratce(bezi.s.d);
        if (pozor(p, kurzChuze(bezi.s.hist, p.acc))) { bezi.s.posledni = Date.now(); return; }
        if (bezi.s.cekam) { pis(bezi.s.cekam === 'slaba' ? T('Slabá poloha, čekám') : vyzva()); if (z) z.textContent = '·'; }
        if (!u) return;
        if (z) z.textContent = u.stav === 'blizko' ? '◎' : new Array(nast.stav[u.stav].n + 1).join('●');
        pis(u.dorazil ? T('Jsi u bodu') : u.stav === 'blizko' ? (bezi.s.dorazil ? T('Jsi u bodu') : T('Bod je blízko')) : vetaSmeru(u.stav, u.odch));
        signal(u.stav, u);
    }
    function spustit() {
        if (bezi) return;      // podruhé = druhá černá obrazovka, kterou už by nešlo zavřít (v455)
        var c = cil(); if (!c) { okno(); return; }
        zavriOkno();
        bezi = { cil: { id: c.id, name: c.name, lat: +c.lat, lng: +c.lng }, s: {}, view: null };
        zvukStart();                                    // musí být v klepnutí, jinak telefon zvuk nepustí
        // kamera v kapse jen žere baterii → po dobu navigace mapa
        try { if (typeof viewMode !== 'undefined' && viewMode !== 'map') { bezi.view = viewMode; viewMode = 'map'; if (typeof applyViewMode === 'function') applyViewMode(); } } catch (e) { swallow(e, 'view'); }
        try { if (typeof closeBottomSheet === 'function') closeBottomSheet(); } catch (e) { swallow(e, 'karta'); }
        cerna(c);
        otocSipku(); pis(vyzva());
        bezi.tikSipky = setInterval(otocSipku, 100);
        nesvit();
        var p = poloha();
        if (nast.kanal.hlas) mluv(T('Navigace spuštěna.') + (p ? ' ' + vetaDalky(vzdal(p, bezi.cil)) + '.' : '') + ' ' + vyzva() + '.', true);
        bezi.tik = setInterval(tik, 500);
        try { if (window.AGHodinky) AGHodinky.cil(c); } catch (e) { swallow(e, 'hodinky'); }
        tik();
    }
    function konec() {
        if (!bezi) return;
        clearInterval(bezi.tik); clearInterval(bezi.tikSipky); zmlkni();
        try { if (bezi.wake) bezi.wake.release(); } catch (e) { swallow(e, 'wake'); }
        try { if (umiVibrovat()) navigator.vibrate(0); if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { swallow(e, 'konec'); }
        try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch (e) { swallow(e, 'audioSession'); }
        var v = bezi.view; bezi = null;
        try { if (v) { viewMode = v; if (typeof applyViewMode === 'function') applyViewMode(); } } catch (e) { swallow(e, 'view'); }
        var el = document.getElementById('ag-kapsa-cerna'); if (el) el.remove();
    }
    document.addEventListener('visibilitychange', function () { if (bezi && document.visibilityState === 'visible') { bezi.s.hist = []; nesvit(); } });

    // jedno klepnutí = ticho (pípání, hlas i bzučení), druhé = zase zvuk, rovnou s posledním signálem.
    // Vibrace Androidu a hodinek jedou dál. Ticho platí jen pro tuhle cestu, nastavení nemění.
    function slyset() { return !ztlumeno() && (nast.kanal.zvuk || nast.kanal.hlas || bzuci()); }
    function prepniZvuk() {
        if (!bezi) return;
        if (slyset()) {
            bezi.ticho = true; zmlkni();
            try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { swallow(e, 'ticho'); }
        } else {
            bezi.ticho = false;
            if (!nast.kanal.zvuk && !nast.kanal.hlas && !bzuci()) { nast.kanal.zvuk = true; uloz(); }
            zvukStart();                                // jsme v klepnutí → telefon zvuk pustí
            var x = bezi.s;
            if (x.stav && !x.cekam) signal(x.stav, { odch: x.odch, novy: true, hlas: x.stav === 'blizko' ? T('Bod je blízko.') : vetaSmeru(x.stav, x.odch) + ', ' + vetaDalky(x.d) });
            else zazni('sikmo', [120], 0, nast.kanal.zvuk);
        }
        kresliZvuk();
    }
    function kresliZvuk() {
        var b = document.getElementById('ag-kapsa-zvuk'); if (!b) return;
        var zni = slyset(); b.classList.toggle('ticho', !zni);
        b.querySelector('span').textContent = T(zni ? 'Vypnout zvuk' : 'Zapnout zvuk');
    }

    // ŠIPKA K BODU (v454, uživatel: „jednoduchá šipka, abych věděl, kam se mám vydat, protože momentálně
    // vlastně nevím"). S mobilem v ruce ukazuje podle kompasu hned, ještě než člověk vyjde. Bez živého
    // kompasu až za chůze podle jejího směru; když není ani to, šipka se schová — radši žádná než falešná.
    function kompas() {
        try {
            if (typeof currentHeading !== 'number' || !isFinite(currentHeading)) return null;
            if (!(performance.now() - window._lastOriTs < 2000)) return null;      // currentHeading bez senzoru zůstává na 0
            var e = (typeof _lastGoodEvent !== 'undefined') ? _lastGoodEvent : null; if (!e) return null;
            if (typeof e.webkitCompassHeading === 'number') return (e.webkitCompassAccuracy < 0 || e.webkitCompassAccuracy > 45) ? null : currentHeading;
            return (e.absolute === true || (typeof _haveAbsoluteHeading !== 'undefined' && _haveAbsoluteHeading)) ? currentHeading : null;
        } catch (x) { return null; }
    }
    // kam ukázat vůči horní hraně telefonu (°), null = nevím nebo už jsem u bodu
    function uhelSipky() {
        var p = poloha(); if (!bezi || !p || bezi.mlci || (p.acc || 8) > 60) return null;
        var d = vzdal(p, bezi.cil); if (bezi.s.dorazil || d < Math.max(2, Math.min(5, (p.acc || 8) * 0.6))) return null;
        var k = kompas(); if (k == null) k = kurzChuze(bezi.s.hist || [], p.acc);
        return k == null ? null : rozdil(azimut(p, bezi.cil), k);
    }
    function otocSipku() {
        var el = document.getElementById('ag-kapsa-sipka'); if (!el || !bezi) return;
        var u = uhelSipky(); bezi.sipka = u != null;
        el.style.visibility = u == null ? 'hidden' : 'visible'; if (u == null) return;
        // nejkratší cestou, ať se přes sever neprotočí dokola
        var ted = bezi.uhel == null ? u : bezi.uhel + rozdil(u, bezi.uhel); bezi.uhel = ted;
        el.style.transform = 'rotate(' + ted.toFixed(1) + 'deg)';
        el.classList.toggle('rovne', Math.abs(u) <= 20);
    }
    function vyzva() { return bezi && bezi.sipka ? T('Jdi podle šipky') : T('Vyjdi, ať poznám směr'); }

    // ---- černá obrazovka ------------------------------------------------------------------------
    var DRZ = 1200;
    function cerna(c) {
        injectStyles();
        var el = document.createElement('div'); el.id = 'ag-kapsa-cerna';
        el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', T('Navigace v kapse'));
        el.innerHTML = '<div class="kp-n">' + esc(c.name || '') + '</div><svg id="ag-kapsa-sipka" viewBox="0 0 100 100" aria-hidden="true" style="visibility:hidden"><path d="M50 4 88 92 50 72 12 92Z"/></svg><div class="kp-d" id="ag-kapsa-d">—</div><div class="kp-z" id="ag-kapsa-zn" aria-hidden="true">·</div>'
            + '<div class="kp-t" id="ag-kapsa-txt" role="status">' + esc(T('Vyjdi, ať poznám směr')) + '</div>'
            + '<div class="kp-p">' + esc(T('Nezhasínej displej. Dej mobil do kapsy a dívej se, kam jdeš.')) + '</div>'
            + '<button type="button" id="ag-kapsa-zvuk"><svg class="icon" aria-hidden="true"><use href="#i-sound"/></svg><span></span></button>'
            + '<button type="button" id="ag-kapsa-konec"><i></i><span>' + esc(T('Podrž pro konec')) + '</span></button>';
        document.body.appendChild(el);
        // klepnutí prstem ano, látka a stehno v kapse ne: dlouhý dotek, velká plocha nebo druhý prst se neberou
        var tl = el.querySelector('#ag-kapsa-zvuk'), dotek = null;
        tl.addEventListener('pointerdown', function (e) { dotek = { t: Date.now(), ok: e.isPrimary !== false && Math.max(e.width || 0, e.height || 0) < 80 }; });
        tl.addEventListener('click', function (e) { var d = dotek; dotek = null; if (e.detail && d && (!d.ok || Date.now() - d.t > 700)) return; prepniZvuk(); });
        kresliZvuk();
        var b = el.querySelector('#ag-kapsa-konec'), casovac = null, x0 = 0, y0 = 0;
        // krátké klepnutí nic neukončí (kapsa), ale musí říct proč — jinak to vypadá, že pípání nejde vypnout
        var od = 0, napis = b.querySelector('span'), zpet = null;
        function pust() {
            if (casovac && Date.now() - od < DRZ) { napis.textContent = T('Drž prst, dokud se tlačítko nevyplní'); clearTimeout(zpet); zpet = setTimeout(function () { napis.textContent = T('Podrž pro konec'); }, 2500); }
            clearTimeout(casovac); casovac = null; b.classList.remove('drzi');
        }
        // iPhone: dlouhý stisk jinak patří systému (lupa, výběr textu) a podržení by se zrušilo
        b.addEventListener('touchstart', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
        b.addEventListener('pointerdown', function (e) { x0 = e.clientX; y0 = e.clientY; od = Date.now(); b.classList.add('drzi'); clearTimeout(casovac); casovac = setTimeout(konec, DRZ); });
        b.addEventListener('pointermove', function (e) { if (casovac && Math.hypot(e.clientX - x0, e.clientY - y0) > 60) pust(); });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (u) { b.addEventListener(u, pust); });
        // klávesnice a odečítač: podržet neumí → dvakrát Enter
        var enter = 0; b.addEventListener('keydown', function (e) { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (!e.repeat && Date.now() - enter < 1500) konec(); else if (!e.repeat) enter = Date.now(); });
        // nic neprojde do appky pod tím
        ['click', 'touchstart', 'touchmove', 'contextmenu', 'dblclick', 'wheel'].forEach(function (u) { el.addEventListener(u, function (e) { e.stopPropagation(); if (e.cancelable && u !== 'click' && u !== 'touchstart') e.preventDefault(); }, { passive: false }); });
    }

    // ---- okno: co který signál znamená + nastavení ------------------------------------------------
    function injectStyles() {
        if (document.getElementById(STYLE_ID)) return;
        var s = document.createElement('style'), I = '#' + ID; s.id = STYLE_ID;
        s.textContent = [
            '#ag-kapsa-cerna{position:fixed;inset:0;z-index:2000010;background:#000;color:#8b949e;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:calc(env(safe-area-inset-top,0px) + 20px) 20px calc(env(safe-area-inset-bottom,0px) + 28px);text-align:center;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;}',
            '#ag-kapsa-cerna .kp-n{font:600 calc(17px * var(--ag-font-scale,1))/1.2 var(--font-ui,system-ui);}',
            '#ag-kapsa-sipka{width:min(46vw,24vh,210px);height:min(46vw,24vh,210px);flex:none;margin:4px 0 8px;fill:#fbbf24;transition:transform .14s linear;}#ag-kapsa-sipka.rovne{fill:#34d399;}@media (prefers-reduced-motion:reduce){#ag-kapsa-sipka{transition:none;}}',
            '#ag-kapsa-cerna .kp-d{font:800 calc(56px * var(--ag-font-scale,1))/1 var(--font-mono,ui-monospace,monospace);color:#c9d1d9;}',
            '#ag-kapsa-cerna .kp-z{font-size:26px;letter-spacing:8px;color:#34d399;height:34px;line-height:34px;}',
            '#ag-kapsa-cerna .kp-t{font:700 calc(20px * var(--ag-font-scale,1))/1.25 var(--font-ui,system-ui);color:#c9d1d9;min-height:26px;}',
            '#ag-kapsa-cerna .kp-p{font-size:calc(13.5px * var(--ag-font-scale,1));line-height:1.4;max-width:300px;margin-bottom:26px;}',
            '#ag-kapsa-zvuk{display:flex;align-items:center;justify-content:center;gap:10px;min-width:210px;min-height:64px;margin-bottom:22px;padding:0 22px;border-radius:999px;border:1px solid #34d399;background:#06281d;color:#d1fae5;font:700 calc(17px * var(--ag-font-scale,1))/1 var(--font-ui,system-ui);touch-action:manipulation;}#ag-kapsa-zvuk .icon{width:22px;height:22px;}',
            '#ag-kapsa-zvuk.ticho{border-color:#4b5563;background:#0d1117;color:#c9d1d9;}#ag-kapsa-zvuk.ticho .icon{opacity:.45;}',
            '#ag-kapsa-konec{position:relative;overflow:hidden;min-width:210px;min-height:60px;border-radius:999px;border:1px solid #4b5563;background:#0d1117;color:#c9d1d9;font:700 calc(16px * var(--ag-font-scale,1))/1 var(--font-ui,system-ui);touch-action:none;}',
            '#ag-kapsa-konec i{position:absolute;left:0;top:0;bottom:0;width:0;background:#7f1d1d;}#ag-kapsa-konec.drzi i{width:100%;transition:width ' + DRZ + 'ms linear;}#ag-kapsa-konec span{position:relative;}',
            '@media (max-height:640px){#ag-kapsa-cerna{gap:5px;}#ag-kapsa-sipka{width:17vh;height:17vh;margin:0 0 4px;}#ag-kapsa-cerna .kp-p{margin-bottom:10px;}#ag-kapsa-zvuk{min-height:60px;margin-bottom:14px;}#ag-kapsa-cerna .kp-d{font-size:calc(44px * var(--ag-font-scale,1));}}',
            // na šířku: šipka vlevo, údaje uprostřed, tlačítka vpravo
            '@media (orientation:landscape) and (max-height:500px){#ag-kapsa-cerna{display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-rows:repeat(5,auto);align-content:center;gap:4px 22px;padding:12px calc(env(safe-area-inset-right,0px) + 20px) 12px calc(env(safe-area-inset-left,0px) + 20px);}#ag-kapsa-sipka{grid-column:1;grid-row:1/6;width:min(52vh,30vw);height:min(52vh,30vw);align-self:center;margin:0;}#ag-kapsa-cerna>div{grid-column:2;}#ag-kapsa-cerna .kp-p{margin:0 auto;font-size:calc(12.5px * var(--ag-font-scale,1));}#ag-kapsa-cerna .kp-d{font-size:calc(38px * var(--ag-font-scale,1));white-space:nowrap;}#ag-kapsa-cerna .kp-z{height:22px;line-height:22px;}#ag-kapsa-cerna .kp-t{font-size:calc(17px * var(--ag-font-scale,1));min-height:22px;}#ag-kapsa-zvuk{grid-column:3;grid-row:1/4;align-self:end;margin-bottom:14px;}#ag-kapsa-konec{grid-column:3;grid-row:4/6;align-self:start;}#ag-kapsa-zvuk,#ag-kapsa-konec{min-width:190px;}}',
            I + ' .modal-content{max-width:560px;}',
            I + ' h3{margin:0 0 4px;padding-right:44px;color:var(--accent);}' + I + ' h4{margin:18px 0 6px;font:700 calc(13px * var(--ag-font-scale,1))/1.2 var(--font-ui,system-ui);color:var(--text-muted);}',
            I + ' p{margin:0 0 12px;font-size:calc(14px * var(--ag-font-scale,1));line-height:1.45;color:var(--text-muted);}',
            I + ' .kp-cil{display:flex;align-items:baseline;gap:10px;margin:0 0 12px;font:700 calc(18px * var(--ag-font-scale,1))/1.25 var(--font-ui,system-ui);}' + I + ' .kp-cil span{margin-left:auto;font-family:var(--font-mono,monospace);white-space:nowrap;}',
            I + ' .kp-s{padding:11px 0;border-bottom:1px solid var(--glass-border);}' + I + ' .kp-s:last-of-type{border-bottom:0;}',
            I + ' .kp-sh{display:flex;align-items:center;gap:10px;}' + I + ' .kp-sh b{flex:1;font-size:calc(15px * var(--ag-font-scale,1));}' + I + ' .kp-sh small{display:block;font-weight:400;font-size:calc(12.5px * var(--ag-font-scale,1));color:var(--text-muted);}',
            I + ' .kp-b{min-height:44px;padding:8px 14px;border-radius:12px;border:1px solid var(--glass-border);background:var(--surface-2,rgba(127,127,127,.12));color:var(--text-main,inherit);font:600 calc(13.5px * var(--ag-font-scale,1))/1.1 var(--font-ui,system-ui);}',
            I + ' .kp-r{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:8px;}',
            I + ' .kp-poc{display:inline-flex;align-items:center;margin-right:auto;border:1px solid var(--glass-border);border-radius:12px;}' + I + ' .kp-poc button{width:40px;height:44px;border:0;background:none;color:inherit;font:700 20px/1 var(--font-ui,system-ui);}' + I + ' .kp-poc output{min-width:26px;text-align:center;font:700 calc(15px * var(--ag-font-scale,1))/1 var(--font-mono,monospace);}',
            I + ' .kp-ch{position:relative;display:inline-flex;margin:0;}' + I + ' .kp-ch input{position:absolute;opacity:0;width:100%;height:100%;margin:0;}' + I + ' .kp-ch span{display:flex;align-items:center;min-height:44px;padding:0 10px;border-radius:999px;border:1px solid var(--glass-border);font:600 calc(13px * var(--ag-font-scale,1))/1.1 var(--font-ui,system-ui);}',
            I + ' .kp-ch input:checked+span{background:var(--accent-fill,var(--accent));border-color:transparent;color:#fff;}' + I + ' .kp-ch input:focus-visible+span{box-shadow:0 0 0 3px var(--accent-soft);}' + I + ' .kp-ch input:disabled+span{opacity:.45;text-decoration:line-through;}',
            I + ' label.kp-l{display:flex;align-items:center;gap:12px;min-height:48px;margin:0;font-size:calc(14.5px * var(--ag-font-scale,1));}' + I + ' label.kp-l>span{flex:1;}' + I + ' label.kp-l select{width:auto;max-width:52%;margin:0;min-height:44px;}' + I + ' label.kp-l input[type=range]{flex:1;margin:0;}' + I + ' label.kp-l input[type=checkbox]{width:24px;height:24px;flex:none;margin:0;}',
            I + ' details{margin:14px 0 0;padding:0 12px 12px;}' + I + ' details summary{padding:0;min-height:44px;display:flex;align-items:center;font:700 calc(15px * var(--ag-font-scale,1))/1.2 var(--font-ui,system-ui);cursor:pointer;}',
            I + ' .kp-poz{padding:10px 12px;border-radius:12px;background:rgba(217,119,6,.14);border:1px solid rgba(217,119,6,.45);color:var(--text-main,inherit);}'
        ].join('\n');
        document.head.appendChild(s);
    }
    function vyber(k, moznosti) { return '<select data-v="' + k + '">' + moznosti.map(function (m) { return '<option value="' + m[0] + '"' + (String(nast[k]) === String(m[0]) ? ' selected' : '') + '>' + esc(m[1]) + '</option>'; }).join('') + '</select>'; }
    var KAN = [['vib', 'Vibrace'], ['zvuk', 'Pípání'], ['hlas', 'Hlas'], ['bzuk', 'Bzučení']];
    // v453: co telefon neumí nebo je vypnuté nahoře, se u signálů vůbec neukazuje. Přeškrtnutá volba, která
    // nejde zapnout, vypadala na iPhonu jako chyba („nelze mi použít vybrané Vibrace").
    function jde(k) { return k === 'vib' ? umiVibrovat() : k === 'bzuk' ? !umiVibrovat() : true; }
    function necoZapnute() { return KAN.some(function (x) { return jde(x[0]) && nast.kanal[x[0]]; }); }
    function kanaly(kde, o) {
        return KAN.filter(function (x) { return jde(x[0]) && (kde === 'kanal' || (x[0] !== 'bzuk' && nast.kanal[x[0]])); }).map(function (x) {
            return '<label class="kp-ch"><input type="checkbox" data-k="' + kde + '.' + x[0] + '"' + (o[x[0]] ? ' checked' : '') + '><span>' + esc(T(x[1])) + '</span></label>';
        }).join('');
    }
    function kresli(rozbal) {
        var b = document.getElementById(ID + '-body'); if (!b) return;
        var c = cil(), p = poloha(), h = '<h3>' + esc(T('Navigace v kapse')) + '</h3>';
        if (c) h += '<div class="kp-cil">' + esc(c.name || T('Bod')) + (p ? '<span>' + esc(kratce(vzdal(p, c))) + '</span>' : '') + '</div>';
        h += '<p>' + esc(T(umiVibrovat() ? 'Mobil dáš do kapsy a k bodu dojdeš podle vibrací, pípání nebo hlasu. Směr pozná z tvé chůze, takže když stojíš, mlčí. Vede rovně: ploty, vodu ani cesty nezná.'
            : 'Mobil dáš do kapsy a k bodu dojdeš podle pípání nebo hlasu. Směr pozná z tvé chůze, takže když stojíš, mlčí. Vede rovně: ploty, vodu ani cesty nezná.')) + '</p>';
        if (c) h += '<button type="button" class="btn btn-primary" data-a="start">' + esc(T('Spustit navigaci')) + '</button>';
        else h += '<p class="kp-poz">' + esc(T('Nejdřív klepni v mapě nebo v seznamu na bod a dej V kapse.')) + '</p>';
        h += '<h4>' + esc(T('Čím se má ozvat')) + '</h4><div class="kp-r">' + kanaly('kanal', nast.kanal) + '</div>';
        if (!umiVibrovat()) h += '<p style="margin-top:10px">' + esc(T('iPhone webovým appkám vibrovat nedovolí. Náhrada na zkoušku je Bzučení, hluboký tón, který mobil rozechvěje. Dej hlasitost telefonu naplno a zkus, jestli ho v kapse ucítíš.')) + '</p>';
        if (!necoZapnute()) h += '<p class="kp-poz" style="margin-top:10px">' + esc(T('Všechno je vypnuté, mobil v kapse zůstane potichu. Zapni aspoň jedno.')) + '</p>';
        h += '<h4>' + esc(T('Co který signál znamená')) + '</h4>' + STAVY.map(function (x) {
            var a = nast.stav[x.k];
            return '<div class="kp-s"><div class="kp-sh"><b>' + esc(T(x.n)) + '<small>' + esc(T(x.k === 'blizko' && !umiVibrovat() ? 'dlouhé pípání, pak vytáhni mobil' : x.p)) + '</small></b><button type="button" class="kp-b" data-a="zkus" data-s="' + x.k + '">' + esc(T('Vyzkoušet')) + '</button></div>'
                + '<div class="kp-r"><span class="kp-poc"><button type="button" data-a="min" data-s="' + x.k + '" aria-label="' + esc(T('Méně opakování')) + '">−</button><output>' + a.n + '×</output><button type="button" data-a="plus" data-s="' + x.k + '" aria-label="' + esc(T('Víc opakování')) + '">+</button></span>' + kanaly(x.k, a) + '</div></div>';
        }).join('');
        h += '<details data-r="dalsi"' + (rozbal ? ' open' : '') + '><summary>' + esc(T('Jak často, jak dlouho a jak nahlas')) + '</summary>'
            + '<label class="kp-l"><span>' + esc(T('Opakovat signál')) + '</span>' + vyber('interval', [[0, T('jen při změně')], [3, T('každé 3 s')], [5, T('každých 5 s')], [8, T('každých 8 s')], [15, T('každých 15 s')]]) + '</label>'
            + '<label class="kp-l"><span>' + esc(T('Délka jednoho signálu')) + '</span>' + vyber('delka', [['kratka', T('krátká')], ['stredni', T('střední')], ['dlouha', T('dlouhá')]]) + '</label>'
            + '<label class="kp-l"><span>' + esc(T('Blízko je do')) + '</span>' + vyber('blizko', [[0, T('podle přesnosti GPS')], [5, '5 m'], [10, '10 m'], [20, '20 m'], [30, '30 m']]) + '</label>'
            + '<label class="kp-l"><span>' + esc(T('Hlas říká vzdálenost')) + '</span>' + vyber('dalka', [[0, T('jen při změně směru')], [25, T('po 25 m')], [50, T('po 50 m')], [100, T('po 100 m')]]) + '</label>'
            + '<label class="kp-l"><span>' + esc(T('Hlasitost')) + '</span><input type="range" min="10" max="100" step="10" data-v="hlasitost" value="' + nast.hlasitost + '"></label>'
            + '<label class="kp-l"><span>' + esc(T('Varovat před srázem, dolem a lomem, které zná mapa')) + '</span><input type="checkbox" data-v="pozor"' + (nast.pozor ? ' checked' : '') + '></label>'
            + '<button type="button" class="kp-b" data-a="vychozi">' + esc(T('Vrátit výchozí nastavení')) + '</button></details>'
            + '<h4>' + esc(T('Hodinky Garmin')) + '</h4><p>' + esc(T('Spárované hodinky dostanou bod samy a povedou tě vibracemi na ruce.')) + '</p><button type="button" class="kp-b" data-a="hodinky">' + esc(T('Propojit hodinky')) + '</button>';
        b.innerHTML = h;
    }
    function onClick(e) {
        var t = e.target.closest && e.target.closest('[data-a]'); if (!t) return;
        var a = t.getAttribute('data-a'), s = t.getAttribute('data-s');
        if (a === 'start') spustit();
        else if (a === 'zkus') signal(s, { odch: s === 'sikmo' ? 45 : s === 'pryc' ? 100 : 0, novy: true, hlas: s === 'blizko' ? T('Bod je blízko.') + ' ' + vetaDalky(8) : vetaSmeru(s, s === 'sikmo' ? 45 : s === 'pryc' ? 100 : 0) + ', ' + vetaDalky(120) });
        else if (a === 'min' || a === 'plus') { nast.stav[s].n = Math.min(5, Math.max(1, nast.stav[s].n + (a === 'plus' ? 1 : -1))); uloz(); t.parentNode.querySelector('output').textContent = nast.stav[s].n + '×'; }
        else if (a === 'vychozi') { nast = klon(VYCHOZI); uloz(); kresli(true); }
        else if (a === 'hodinky') { var jdi = function () { if (window.AGHodinky) AGHodinky.otevri(); }; if (window.AGHodinky) jdi(); else if (window.AGLazy && AGLazy.need) AGLazy.need('js/hodinky.js', jdi); }
    }
    function onChange(e) {
        var t = e.target, k = t.getAttribute('data-k'), v = t.getAttribute('data-v');
        if (k) {
            k = k.split('.');
            if (k[0] === 'kanal') { nast.kanal[k[1]] = t.checked; uloz(); if (!t.checked) { if (k[1] === 'zvuk' || k[1] === 'bzuk') zmlkni(); if (k[1] === 'hlas' && window.speechSynthesis) speechSynthesis.cancel(); } var r = document.querySelector('#' + ID + ' details'); kresli(r && r.open); var zn = document.querySelector('#' + ID + ' [data-k="' + k.join('.') + '"]'); if (zn) zn.focus(); return; }
            nast.stav[k[0]][k[1]] = t.checked;
        } else if (v) nast[v] = t.type === 'checkbox' ? t.checked : v === 'delka' ? t.value : +t.value;
        uloz();
    }
    function okno() {
        injectStyles();
        var m = document.getElementById(ID);
        if (!m) {
            m = document.createElement('div'); m.className = 'modal-overlay'; m.id = ID;
            m.innerHTML = '<div class="modal-content"><div class="modal-body" id="' + ID + '-body"></div></div>';
            m.addEventListener('click', onClick); m.addEventListener('change', onChange);
            document.body.appendChild(m);
        }
        kresli();
        m.style.zIndex = '100001'; m.style.display = 'flex';
    }
    function zavriOkno() { var m = document.getElementById(ID); if (m) m.style.display = 'none'; }
    // z karty bodu: bod se rovnou stane cílem
    function proBod(pt) {
        try {
            if (pt && typeof highlightedPointId !== 'undefined' && highlightedPointId !== pt.id && typeof highlightPoint === 'function') highlightPoint(pt);
            if (typeof closeBottomSheet === 'function') closeBottomSheet();
        } catch (e) { swallow(e, 'proBod'); }
        okno();
    }

    window.AGKapsa = {
        otevri: okno, proBod: proBod, spustit: spustit, konec: konec, bezi: function () { return !!bezi; }, nastaveni: function () { return klon(nast); },
        _test: { krok: krok, kurzChuze: kurzChuze, stavPodle: stavPodle, vzorVibraci: vzorVibraci, srovnej: srovnej, vzdal: vzdal, azimut: azimut, VYCHOZI: VYCHOZI, tik: tik, zazni: zazni, uhelSipky: uhelSipky, vetaDalky: vetaDalky }
    };
})();
