// ===== QTRIG — KALIBRACE GPS CHŮZÍ PO HRANĚ (ODPOJITELNÁ vrstva) ===============
// GPS neví, kde je obrubník, hrana chodníku, svodidlo nebo osa pokládky — ty to víš.
// Když ujdeš 30–50 m PODÉL známé čáry, appka má desítky fixů, o nichž ví, že leží
// na té čáře. Z jejich příčné odchylky vyjde AKTUÁLNÍ chybový vektor GPS na tomhle
// místě a v tuhle chvíli — a ten platí dalších ~15 minut v okruhu stovek metrů,
// protože chyba ionosféry a drah družic je pomalá a plošná.
//
// Je to jako „Posun GPS na známý bod", ale BEZ ZASTAVOVÁNÍ: kalibruješ cestou.
// Výsledek jde do téhož window.agRefShift (js/ref-calibration.js), takže se
// přičítá k nově ukládaným bodům a Brutální GPS ho zná.
//
// MATEMATIKA: fix p_i, nejbližší úsek čáry se směrem u_i a normálou n_i (vpravo
// od směru chůze), příčná odchylka e_i = n_i·(p_i − čára) − boční odstup. Chyba GPS
// v (konstantní přes chůzi): e_i ≈ n_i·v  →  nejmenší čtverce  [Σ n nᵀ] v = Σ n e.
//   • ROVNÁ čára: podél čáry chybu vidět NEJDE — řeší se jen kolmá složka
//     (v = ē·n̄). U silnice je to přesně ta, o kterou jde.
//   • LOMENÁ čára (úseky se liší směrem ≥ 30°): plný 2D vektor.
// Robustnost: 2× ořez |r| > 3·MAD (kolem budov GPS uskočí). Fixy se berou jen
// v chůzi (rychlost ≥ 0,3 m/s nebo posun ≥ 0,5 m), s accuracy ≤ 20 m, v rozsahu čáry.
//
// ČÁRA: klepnutím do mapy (od–kam, klidně víc lomových bodů) nebo ze dvou uložených
// bodů. Boční odstup = kolik metrů od klepnuté čáry doopravdy jdeš (+ vpravo ve
// směru chůze, − vlevo). Pozor: čára odečtená z podkladové mapy je přesná jen jako
// ten podklad (ortofoto ČÚZK ~0,2–0,5 m); z DXF/uložených bodů je přesná úplně.
//
// 2. KOLO (15. 9. 2026, uživatel: „ušel bych trojúhelník, čtverec nebo plusko… obešel
// bych pozemek… kalibrace před měřením a po měření a korekce bodů i trochu zpětně"):
//   • UZAVŘENÝ TVAR: čáru jde zavřít (tlačítko Uzavřít, nebo klepnutí k prvnímu
//     vrcholu) — obvod pozemku, plusko, čtverec. Lomená čára řeší celý vektor
//     (bylo už dřív), nově se počítá i PLAVÁNÍ chyby během chůze (první vs. druhá
//     půlka fixů) — u uzavřeného tvaru je to totéž co uzávěr obchůzky.
//   • ODKUD JE ČÁRA: appka si pamatuje zdroj (ortofoto / uliční mapa / hranice
//     z katastru / uložené body) a jeho přesnost přičte k odhadu chyby korekce.
//     Uliční mapa (OSM) je na kalibraci nevhodná (čáry kreslené od ruky, ±1–5 m)
//     — okno to řekne a doporučí ortofoto. Klepnutí do 4 m od lomového bodu
//     parcely (js/cadastre-vector.js, uložené parcely) se na něj přichytí.
//   • KALIBRACE PŘED A PO: když se zapíná nová korekce a předchozí (src 'hrana',
//     do 90 min a 500 m) ještě platí, body uložené MEZI oběma chůzemi dostanou
//     vektor INTERPOLOVANÝ podle času uložení (u Brutální GPS podle středu
//     okupace) a přepočítají se zpětně. Každý bod si nese, co dostal
//     (p.refShift z js/ref-calibration.js, p.prov.refShift z js/brutal-gps.js),
//     takže se nahrazuje, ne sčítá; přepočtený bod má refShift.interp a podruhé
//     se už nebere. Rozdíl obou chůzí je zároveň hlídač: nad 1 m appka řekne,
//     že GPS dnes plave a měření mezi tím je nejisté.
//
// 3. KOLO (19. 9. 2026, uživatel: „hrany podél silnice, který se dá kalibrovat za chůze … abych je
// mohl vidět a případně využívat pro tu kalibraci"):
//   • PARCELY Z VLASTNÍ MAPY: když karta Katastr kreslí hranice vektorově (js/mapa-parcely.js),
//     jsou parcely už v telefonu — klepnutí do 4 m se na hranici přichytí HNED, bez dotazu
//     na RÚIAN (snapParcelyMapy). Živé dotažení zůstává pro ortofoto / rastr.
//   • CHODNÍK Z MAPY: vlastní mapa nově kreslí chodníky a přechody (OSM) jako hranu podél
//     silnice; klepnutí do 4 m od ní se přichytí na nejbližší místo čáry (snapChodnik) —
//     ale jen když nechytil katastr, a čára platí za „uliční mapu" (±2 m, LINE_ACC.osm):
//     chodník v OSM je kreslený od ruky, katastr nebo ortofoto jsou přesnější a okno to říká.
//
// Vstup: dlaždice „Kalibrace chůzí po hraně" v Nástrojích (Přesné měření),
// načítá se až na klepnutí. Odstranění: smaž js/kalibrace-hranou.js + záznam v
// js/lazy-tools.js a js/tools-registry.js (+ data/navody.json), přegeneruj sw.js.
// ================================================================================
(function () {
    'use strict';
    if (window.AGHrana) return;

    var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20 21 4"/><path d="M6 21v-2a3 3 0 0 1 3-3h0a3 3 0 0 0 3-3v-2"/><circle cx="14" cy="6" r="2"/><path d="M17 21l2-4-3-2"/></svg>';
    var DLG_ID = 'ag-hr-modal';
    var BAR_ID = 'ag-hr-bar';
    var LS_LAST = 'agHranaLast_v1';
    var LS_HIST = 'agHranaHist_v1';   // posledních pár kalibrací (čas, vektor, místo) — na hlídání plavání chyby
    var CLOSE_SNAP_M = 3;      // m — klepnutí takhle blízko prvního vrcholu (≥ 3 vrcholy) tvar uzavře
    var KAT_SNAP_M = 4;        // m — přichycení klepnutí k lomovému bodu parcely z katastru
    var PREV_MAX_MIN = 90;     // min — starší předchozí kalibrace se za „před" nebere
    var PREV_MAX_M = 500;      // m — vzdálenější předchozí kalibrace se za „před" nebere
    var DRIFT_WARN_M = 1.0;    // m — nad to je plavání chyby GPS „neklidný den"
    // Přesnost čáry podle zdroje (m, 1σ). Přičítá se k chybě korekce: kalibrace nikdy
    // není lepší než to, po čem jdeš.
    var LINE_ACC = { orto: 0.35, osm: 2.0, katastr: 0.3, ukm: 1.0, body: 0.05 };
    var LINE_LABEL = { orto: 'z ortofota', osm: 'z uliční mapy', katastr: 'z hranice katastru (DKM)', ukm: 'z hranice katastru (UKM — analogová mapa)', body: 'z uložených bodů' };
    var ACC_MAX = 20;          // m — horší fix se nepočítá
    var SPEED_MIN = 0.3;       // m/s — pod tím stojím (fix se hromadí na jednom místě)
    var MOVE_MIN = 0.5;        // m — náhrada rychlosti, když ji telefon nehlásí
    var CROSS_MAX = 15;        // m — dál od čáry než tohle = nejdu po ní
    var MARGIN_M = 3;          // m — tolerance před začátkem / za koncem čáry
    var MIN_FIX = 12;          // minimum použitelných fixů
    var MIN_LEN = 15;          // m — minimální projitá délka
    var ANGLE_2D = 30;         // ° — od tohohle rozdílu směrů úseků jde řešit i podélnou složku

    // ---- pomocné ---------------------------------------------------------------------
    function swallow(e, kde) { try { window.AG && AG.swallow && AG.swallow(e, 'hrana:' + kde); } catch (e2) { /* nic */ } }
    function agAlert(t, m) { try { if (typeof window.agAlert === 'function') return window.agAlert({ title: t, message: m }); } catch (e) { swallow(e, 'agAlert'); } try { agInfo(t + (m ? '\n\n' + String(m).replace(/<[^>]*>/g, '') : '')); } catch (e) { swallow(e, 'agInfo'); } }
    function toast(m) { try { return (window.AG && AG.toast) ? AG.toast(m) : (typeof quickToast === 'function' ? quickToast(m) : agInfo(m)); } catch (e) { swallow(e, 'toast'); } }
    function esc(s) { return (window.AG && AG.esc) ? AG.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function byId(id) { return document.getElementById(id); }
    // překlad (js/jazyky.js) se zástupci {n} — v češtině vrací původní text
    function T(cs, o) { var v = cs; try { if (window.AGJazyk) v = AGJazyk.t(cs); } catch (e) { v = cs; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function fmt(v, d) { return (isFinite(v) ? v.toFixed(d == null ? 2 : d) : '–').replace('.', ','); }
    function mPerDeg(lat) {
        if (typeof GeoCore !== 'undefined' && GeoCore.metersPerDeg) { try { var m = GeoCore.metersPerDeg(lat); if (m && m.lat) return m; } catch (e) { swallow(e, 'mPerDeg'); } }
        return { lat: 111320, lng: 111320 * Math.cos(lat * Math.PI / 180) };
    }
    function median(a) { var s = a.slice().sort(function (p, q) { return p - q; }); var n = s.length; if (!n) return NaN; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
    function points() { try { return (typeof persistentCustomPoints !== 'undefined' && Array.isArray(persistentCustomPoints)) ? persistentCustomPoints : []; } catch (e) { return []; } }
    function theMap() { try { return (typeof map !== 'undefined' && map) ? map : null; } catch (e) { return null; } }
    function leaflet() { try { return (typeof L !== 'undefined') ? L : null; } catch (e) { return null; } }

    // ---- geometrie čáry --------------------------------------------------------------
    // Čára = lomená, v rovině (metry od prvního vrcholu). Vrací pro bod: nejbližší
    // úsek, staničení s (m od začátku), příčnou odchylku e (m, + vpravo od směru).
    function Line(verts) {
        this.lat0 = verts[0].lat; this.lng0 = verts[0].lng; this.m = mPerDeg(this.lat0);
        var self = this;
        this.v = verts.map(function (p) { return self.xy(p.lat, p.lng); });
        this.seg = []; this.len = 0;
        var i;
        for (i = 0; i + 1 < this.v.length; i++) {
            var a = this.v[i], b = this.v[i + 1], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
            if (L < 0.2) continue;
            this.seg.push({ a: a, b: b, ux: dx / L, uy: dy / L, L: L, s0: this.len, brg: Math.atan2(dx, dy) * 180 / Math.PI });
            this.len += L;
        }
        // uzavřený tvar = poslední vrchol leží na prvním (obvod pozemku, plusko, čtverec)
        var f = this.v[0], l = this.v[this.v.length - 1];
        this.closed = this.v.length >= 4 && Math.hypot(l.x - f.x, l.y - f.y) < 0.5;
    }
    Line.prototype.xy = function (lat, lng) { return { x: (lng - this.lng0) * this.m.lng, y: (lat - this.lat0) * this.m.lat }; };
    Line.prototype.project = function (lat, lng) {
        var p = this.xy(lat, lng), best = null, i;
        for (i = 0; i < this.seg.length; i++) {
            var s = this.seg[i], rx = p.x - s.a.x, ry = p.y - s.a.y;
            var t = rx * s.ux + ry * s.uy;                       // podél
            var tc = Math.max(0, Math.min(s.L, t));
            var cx = s.a.x + tc * s.ux, cy = s.a.y + tc * s.uy;
            var d = Math.hypot(p.x - cx, p.y - cy);
            if (!best || d < best.d) {
                // normála vpravo od směru chůze: (uy, -ux)
                best = { d: d, seg: s, s: s.s0 + t, e: rx * s.uy - ry * s.ux, nx: s.uy, ny: -s.ux, inside: t >= -MARGIN_M && t <= s.L + MARGIN_M };
            }
        }
        return best;
    };
    // Liší se směry úseků natolik, že jde řešit i podélnou složku?
    Line.prototype.spread = function () {
        var mx = 0, i, j;
        for (i = 0; i < this.seg.length; i++) for (j = i + 1; j < this.seg.length; j++) {
            var d = Math.abs(this.seg[i].brg - this.seg[j].brg) % 180; d = Math.min(d, 180 - d);
            if (d > mx) mx = d;
        }
        return mx;
    };

    // ---- odhad chybového vektoru ------------------------------------------------------
    // fixes: [{nx, ny, e, s, acc}] (e už bez bočního odstupu). Vrací {vE, vN, b, sigma,
    // sterr, n, mode, both}; vE/vN = chyba GPS (kolik GPS přičítá) → korekce je −v.
    //
    // ZPŘESNĚNÍ (15. 9. 2026, uživatel: „lze tu kalibraci chůzí ještě zpřesnit?"):
    //   • VÁHY 1/acc² — fix s ±3 m má 16× větší slovo než fix s ±12 m (u budov, pod stromy).
    //   • TAM A ZPĚT: telefon nedržíš přesně nad čárou, ale třeba 0,3 m vpravo od své
    //     stopy (pravá ruka). Při chůzi tam to vypadá jako chyba GPS +0,3 m vpravo, při
    //     chůzi zpět −0,3 m — takže se to od skutečné chyby GPS (která směr chůze nezná)
    //     dá ODDĚLIT: e_i = n_i·v + dir_i·b, dir = ±1 podle směru chůze. Řeší se, jen
    //     když jsou oba směry zastoupené aspoň čtvrtinou fixů; jinak b = 0 a chyba
    //     držení telefonu zůstane v korekci (řekne to výsledek).
    //   • NEZÁVISLÉ FIXY: fixy po sekundě jsou korelované (filtr v telefonu), za
    //     nezávislý se bere ~1 na 5 s → poctivější odhad chyby korekce.
    function solveLin(A, b, w) {
        // vážené nejmenší čtverce pro k ≤ 3 neznámých: (AᵀWA) x = AᵀWb, Gaussova eliminace
        var k = A[0].length, N = [], r = [], i, j, l;
        for (i = 0; i < k; i++) { N.push([]); r.push(0); for (j = 0; j < k; j++) N[i].push(0); }
        for (l = 0; l < A.length; l++) for (i = 0; i < k; i++) { r[i] += w[l] * A[l][i] * b[l]; for (j = 0; j < k; j++) N[i][j] += w[l] * A[l][i] * A[l][j]; }
        for (i = 0; i < k; i++) {
            var piv = i; for (j = i + 1; j < k; j++) if (Math.abs(N[j][i]) > Math.abs(N[piv][i])) piv = j;
            if (Math.abs(N[piv][i]) < 1e-9) return null;
            if (piv !== i) { var t = N[i]; N[i] = N[piv]; N[piv] = t; var tr = r[i]; r[i] = r[piv]; r[piv] = tr; }
            for (j = i + 1; j < k; j++) { var f = N[j][i] / N[i][i]; for (l = i; l < k; l++) N[j][l] -= f * N[i][l]; r[j] -= f * r[i]; }
        }
        var x = []; for (i = 0; i < k; i++) x.push(0);
        for (i = k - 1; i >= 0; i--) { var sum = r[i]; for (j = i + 1; j < k; j++) sum -= N[i][j] * x[j]; x[i] = sum / N[i][i]; }
        return x;
    }
    // PLAVÁNÍ CHYBY BĚHEM CHŮZE: vektor z první a z druhé půlky fixů (podle času) zvlášť,
    // rozdíl = o kolik se chyba GPS za dobu chůze posunula. U uzavřeného tvaru je to
    // totéž, co geodet zná jako uzávěr obchůzky. Řeší se stejným režimem jako celek.
    function driftOf(fixes, twoD, b) {
        var withT = fixes.filter(function (f) { return f.t; });
        if (withT.length < 2 * MIN_FIX) return null;
        var srt = withT.slice().sort(function (a, b) { return a.t - b.t; });
        var span = (srt[srt.length - 1].t - srt[0].t) / 1000;
        if (span < 40) return null;
        var half = srt.length >> 1;
        // držení telefonu stranou (b z celku, tam a zpět) se odečte předem — jinak by
        // cesta tam v první půlce a zpět v druhé vypadala jako plavání o 2·b
        function cp(f) { return { nx: f.nx, ny: f.ny, e: f.e - (b != null ? (f.dir || 0) * b : 0), s: f.s, acc: f.acc, t: f.t }; }
        var p1 = solve(srt.slice(0, half).map(cp), twoD, true);
        var p2 = solve(srt.slice(half).map(cp), twoD, true);
        if (!p1 || !p2) return null;
        return { dE: p2.vE - p1.vE, dN: p2.vN - p1.vN, mag: Math.hypot(p2.vE - p1.vE, p2.vN - p1.vN), span: span };
    }
    function solve(fixes, twoD, noDrift) {
        var i, last = null, nF = 0, nB = 0;
        // směr chůze u fixu: podle staničení proti předchozímu (malé couvání = šum → drž minulý směr)
        for (i = 0; i < fixes.length; i++) {
            var f = fixes[i], d = 0;
            if (last != null) d = f.s > last + 0.3 ? 1 : (f.s < last - 0.3 ? -1 : 0);
            f.dir = d || (i > 0 ? fixes[i - 1].dir : 0) || 0;
            f.w = 1 / Math.pow(Math.max(2, f.acc || 5), 2);
            last = f.s;
        }
        if (fixes.length > 1 && !fixes[0].dir) fixes[0].dir = fixes[1].dir || 1;
        fixes.forEach(function (f) { if (f.dir > 0) nF++; else if (f.dir < 0) nB++; });
        var both = Math.min(nF, nB) >= Math.max(6, 0.25 * fixes.length);
        var use = fixes.slice(), it, res = null;
        for (it = 0; it < 3; it++) {
            // střední normála (1D) + podmíněnost pro 2D z vážené matice Σ w n nᵀ
            var Sxx = 0, Sxy = 0, Syy = 0, nEx = 0, nEy = 0, sw = 0;
            use.forEach(function (f) { Sxx += f.w * f.nx * f.nx; Sxy += f.w * f.nx * f.ny; Syy += f.w * f.ny * f.ny; nEx += f.w * f.nx; nEy += f.w * f.ny; sw += f.w; });
            var det = Sxx * Syy - Sxy * Sxy, tr = Sxx + Syy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
            var lmin = tr / 2 - disc, lmax = tr / 2 + disc;
            var mode = (twoD && lmax > 0 && lmin / lmax >= 0.1) ? '2d' : '1d';
            var nl = Math.hypot(nEx, nEy) || 1; nEx /= nl; nEy /= nl;
            var A = [], bvec = [], wv = [];
            use.forEach(function (f) {
                var row = mode === '2d' ? [f.nx, f.ny] : [f.nx * nEx + f.ny * nEy];
                if (both) row.push(f.dir);
                A.push(row); bvec.push(f.e); wv.push(f.w);
            });
            var x = solveLin(A, bvec, wv);
            if (!x) { mode = '1d'; A = use.map(function (f) { return [f.nx * nEx + f.ny * nEy]; }); x = solveLin(A, bvec, wv) || [0]; }
            var vE, vN, b = null;
            if (mode === '2d') { vE = x[0]; vN = x[1]; if (both && x.length > 2) b = x[2]; }
            else { vE = x[0] * nEx; vN = x[0] * nEy; if (both && x.length > 1) b = x[1]; }
            var r = use.map(function (f) { return f.e - (f.nx * vE + f.ny * vN) - (b != null ? f.dir * b : 0); });
            var med = median(r), mad = median(r.map(function (v) { return Math.abs(v - med); })) * 1.4826;
            var thr = Math.max(3 * mad, 0.8);
            var keep = use.filter(function (f, k) { return Math.abs(r[k]) <= thr; });
            var s2 = 0, sw2 = 0; r.forEach(function (v, k) { s2 += use[k].w * v * v; sw2 += use[k].w; });
            var kPar = (mode === '2d' ? 2 : 1) + (b != null ? 1 : 0);
            var sigma = Math.sqrt((s2 / sw2) * use.length / Math.max(1, use.length - kPar));
            // nezávislé fixy: ~1 na 5 s (podle skutečných časů, když jsou)
            var span = 0; try { var t0 = Infinity, t1 = -Infinity; use.forEach(function (f) { if (f.t) { t0 = Math.min(t0, f.t); t1 = Math.max(t1, f.t); } }); if (isFinite(t0) && t1 > t0) span = (t1 - t0) / 1000; } catch (e) { span = 0; }
            var nEff = Math.max(1, Math.min(use.length, span ? Math.round(span / 5) + 1 : Math.round(use.length / 5)));
            res = { vE: vE, vN: vN, b: b, sigma: sigma, n: use.length, mode: mode, both: both, nF: nF, nB: nB, dropped: fixes.length - use.length, nEff: nEff };
            if (keep.length === use.length || keep.length < MIN_FIX / 2) break;
            use = keep;
        }
        if (res) {
            res.sterr = res.sigma / Math.sqrt(res.nEff);
            if (!noDrift) { try { res.drift = driftOf(fixes, twoD, res.b); } catch (e) { res.drift = null; swallow(e, 'drift'); } }
        }
        return res;
    }

    // ---- KALIBRACE PŘED A PO: zpětný přepočet bodů uložených mezi dvěma chůzemi -------
    // Bod měřený v čase t mezi kalibrací „před" (prev) a „po" (next) dostane vektor
    // interpolovaný podle času: s(t) = prev + (next − prev)·(t − t_prev)/(t_next − t_prev).
    // Chyba GPS neplave lineárně, takže to plavání srazí zhruba na polovinu, ne na
    // nulu — ale je to nejlevnější zpřesnění, které tu je. Bod si nese, co dostal
    // (refShift), takže se předchozí vektor NAHRADÍ, ne přičte.
    function pointTime(p) { var pr = p.prov || {}; if (pr.t0 && pr.ts && pr.t0 < pr.ts) return (pr.t0 + pr.ts) / 2; return pr.ts || p.mts || 0; }
    function appliedShift(p) { return p.refShift || (p.prov && p.prov.refShift) || null; }
    function setAppliedShift(p, s) { if (p.prov && p.prov.refShift) p.prov.refShift = s; else p.refShift = s; }
    function interpShift(prev, next, t) {
        var f = Math.max(0, Math.min(1, (t - prev.t) / Math.max(1, next.t - prev.t)));
        return { dlat: prev.dlat + (next.dlat - prev.dlat) * f, dlng: prev.dlng + (next.dlng - prev.dlng) * f, f: f };
    }
    // Předchozí korekce, která se bere jako „před": z chůze po hraně, zapnutá, do 90 min a 500 m.
    function prevShiftFor(q) {
        var s = null;
        try { s = window.agRefShift || JSON.parse(localStorage.getItem('agRefShift') || 'null'); } catch (e) { s = null; }
        if (!s || s.src !== 'hrana' || !s.on || !s.t || !isFinite(s.dlat) || !isFinite(s.dlng)) return null;
        if (Date.now() - s.t > PREV_MAX_MIN * 60000) return null;
        if (isFinite(s.lat) && isFinite(s.lng) && isFinite(q.lat) && isFinite(q.lng)) {
            var m = mPerDeg(q.lat);
            if (Math.hypot((s.lng - q.lng) * m.lng, (s.lat - q.lat) * m.lat) > PREV_MAX_M) return null;
        }
        return s;
    }
    function betweenCandidates(prev, tNext) {
        return points().filter(function (p) {
            var a = appliedShift(p); if (!a || a.t !== prev.t || a.interp) return false;
            if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return false;
            var t = pointTime(p); return t > prev.t && t <= tNext + 60000;
        });
    }
    function reapply(prev, next, cands) {
        var n = 0, sum = 0;
        cands.forEach(function (p) {
            var t = pointTime(p), s = interpShift(prev, next, t);
            var before = { name: p.name, lat: p.lat, lng: p.lng, vyska: (p.vyska != null ? p.vyska : null), acc: (p.acc != null ? p.acc : null), cat: p.cat, prov: (p.prov ? JSON.parse(JSON.stringify(p.prov)) : null) };
            var m = mPerDeg(p.lat), ddlat = s.dlat - prev.dlat, ddlng = s.dlng - prev.dlng;
            p.lat += ddlat; p.lng += ddlng;
            var byl = appliedShift(p) || {};
            setAppliedShift(p, { dlat: s.dlat, dlng: s.dlng, t: prev.t, src: byl.src || 'hrana', interp: next.t, f: Math.round(s.f * 100) / 100 });
            sum += Math.hypot(ddlng * m.lng, ddlat * m.lat); n++;
            try {
                if (typeof arPoints !== 'undefined' && Array.isArray(arPoints)) {
                    var tw = null, k; for (k = 0; k < arPoints.length; k++) if (arPoints[k].id === p.id) { tw = arPoints[k]; break; }
                    // i refShift/prov — kartu bodu kreslí js/karta-bodu-plus.js z arPoints, ne z persistentCustomPoints
                    if (tw) { tw.lat = p.lat; tw.lng = p.lng; tw.refShift = p.refShift; tw.prov = p.prov; if (tw.element) { tw.element.remove(); tw.element = null; } }
                }
            } catch (e) { swallow(e, 'reapply:ar'); }
            try { if (window.AGJournal) window.AGJournal.commit({ op: 'edit', id: p.id, before: before, after: p, origin: 'hrana' }); } catch (e) { swallow(e, 'reapply:journal'); }
        });
        if (n) {
            try { if (typeof setStoredData === 'function') setStoredData('arCustomPoints12', JSON.stringify(points())); } catch (e) { swallow(e, 'reapply:store'); }
            try { if (typeof drawAllMarkersOnMap === 'function') drawAllMarkersOnMap(); } catch (e) { swallow(e, 'reapply:map'); }
            try { if (typeof initARMarkers === 'function') initARMarkers(); } catch (e) { swallow(e, 'reapply:ar2'); }
            try { if (typeof updateInfoPanel === 'function') updateInfoPanel(); } catch (e) { swallow(e, 'reapply:info'); }
            try { if (typeof renderManageList === 'function') renderManageList(); } catch (e) { swallow(e, 'reapply:list'); }
        }
        return { n: n, avg: n ? sum / n : 0 };
    }

    // ---- stav ------------------------------------------------------------------------
    var _verts = [];            // vrcholy čáry [{lat,lng}]
    var _line = null;
    var _offset = 0;            // boční odstup (m, + vpravo)
    var _walk = null;           // { fixes:[], raw:0, lastPos, start, wake, watch }
    var _result = null;
    var _layer = null;          // Leaflet vrstvy čáry
    var _pickOn = false;
    var _src = null;            // odkud je čára: {kind:'orto'|'osm'|'katastr'|'body', acc}
    var _katCache = null;       // lomové body parcel z katastru (jen po dobu klepání)
    var _pk = { kat: 0, ukm: 0, chod: 0 };   // kolik klepnutí se přichytilo (katastr, z toho UKM, chodník)
    var _poZmene = null;        // co překreslit, když se vrchol posune (lišta okna / průvodce jednoduchého režimu)
    var _bezOkna = false;       // průvodce jednoduchého režimu: okno kalibrace se neukazuje

    // ---- zdroj čáry a jeho přesnost ------------------------------------------------------
    function baseLayerKind() {
        try { if (typeof visSettings !== 'undefined' && visSettings && visSettings.baseLayer === 'ortofoto') return 'orto'; } catch (e) { swallow(e, 'baseLayer'); }
        return 'osm';
    }
    function lineAcc() { return _src ? _src.acc : LINE_ACC.orto; }
    function srcLabel() {
        if (!_src) return '';
        return T(LINE_LABEL[_src.kind] || '') + ' (±' + fmt(_src.acc, _src.acc < 0.1 ? 2 : 1) + ' m)';
    }
    // Lomové body parcel z js/cadastre-vector.js (uložené v zakázce) — klepnutí do 4 m
    // od nich se přichytí, protože hranice z katastru je přesnější než klepnutí prstem.
    function katVertices() {
        if (_katCache) return _katCache;
        var out = [];
        try {
            if (typeof getStoredData === 'function') {
                var raw = getStoredData('agCadastreParcels');
                var arr = raw ? (JSON.parse(raw) || []) : [];
                arr.forEach(function (pc) { (pc.rings || []).forEach(function (r) { r.forEach(function (v) { if (v && isFinite(v.lat) && isFinite(v.lng)) out.push(v); }); }); });
            }
        } catch (e) { swallow(e, 'katVertices'); }
        _katCache = out;
        return out;
    }
    // HRANICE KATASTRU ŽIVĚ Z RÚIAN (16. 9. 2026, otázka: „co když budu klikat hranice
    // katastrální mapy?"). Když je zapnutá vrstva Katastr a v zakázce nejsou stažené
    // parcely, stáhne se obrys parcely pod prstem (RÚIAN vrstva 5, stejný host jako
    // bodová pole) a klepnutí do 4 m se přichytí na NEJBLIŽŠÍ MÍSTO HRANICE (kolmý
    // průmět na úsek, ne jen lomový bod). Zdroj geometrie parcely (DKM / UKM) určuje,
    // jak čáře věřit: DKM ±0,3 m, UKM (přepočtená analogová mapa) ±1 m.
    var RUIAN_PARC = 'https://ags.cuzk.gov.cz/arcgis/rest/services/RUIAN/Prohlizeci_sluzba_nad_daty_RUIAN/MapServer/5/query';
    var _katLive = [];          // [{rings:[[{lat,lng}...]], zdroj:1|2}] stažené během klepání
    function katastrOn() { try { return !!(typeof visSettings !== 'undefined' && visSettings && visSettings.showKatastr); } catch (e) { return false; } }
    function fetchParcela(ll) {
        var p = { geometry: JSON.stringify({ x: ll.lng, y: ll.lat, spatialReference: { wkid: 4326 } }), geometryType: 'esriGeometryPoint', inSR: '4326', outSR: window.agSR ? agSR() : '4326',
            spatialRel: 'esriSpatialRelIntersects', outFields: 'id,zdroj', returnGeometry: 'true', f: 'json' };
        var url = RUIAN_PARC + '?' + Object.keys(p).map(function (k) { return k + '=' + encodeURIComponent(p[k]); }).join('&');
        var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
        return fetch(url, ctrl ? { signal: ctrl.signal } : undefined).then(function (r) { return r.json(); }).then(function (j) {
            clearTimeout(t);
            if (window.AGMrizka) AGMrizka.esri(j);
            var f = j && j.features && j.features[0]; if (!f || !f.geometry || !f.geometry.rings) return null;
            var o = { zdroj: (f.attributes && f.attributes.zdroj) || 1, rings: f.geometry.rings.map(function (r) { return r.map(function (c) { return { lat: c[1], lng: c[0] }; }); }) };
            _katLive.push(o);
            return o;
        }).catch(function () { clearTimeout(t); return null; });
    }
    // nejbližší místo na hranici (průmět na úseky všech kruhů) do KAT_SNAP_M
    function snapNaHranici(ll, parc) {
        var m = mPerDeg(ll.lat), best = null;
        (parc.rings || []).forEach(function (ring) {
            for (var i = 0; i + 1 < ring.length; i++) {
                var ax = (ring[i].lng - ll.lng) * m.lng, ay = (ring[i].lat - ll.lat) * m.lat;
                var bx = (ring[i + 1].lng - ll.lng) * m.lng, by = (ring[i + 1].lat - ll.lat) * m.lat;
                var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
                var tt = L2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0;
                var px = ax + tt * dx, py = ay + tt * dy, d = Math.hypot(px, py);
                if (d <= KAT_SNAP_M && (!best || d < best.d)) best = { d: d, lat: ll.lat + py / m.lat, lng: ll.lng + px / m.lng, zdroj: parc.zdroj };
            }
        });
        return best;
    }
    function snapKatastr(ll) {
        var vs = katVertices(); if (!vs.length) return null;
        var m = mPerDeg(ll.lat), best = null, i;
        for (i = 0; i < vs.length; i++) {
            var d = Math.hypot((vs[i].lng - ll.lng) * m.lng, (vs[i].lat - ll.lat) * m.lat);
            if (d <= KAT_SNAP_M && (!best || d < best.d)) best = { d: d, lat: vs[i].lat, lng: vs[i].lng };
        }
        return best;
    }
    // parcely, které už má vlastní mapa (karta Katastr + vektor, js/mapa-parcely.js): bez sítě
    function snapParcelyMapy(ll) {
        var P = window.AGMapaParcely; if (!P || !P.aktivni || !P.aktivni()) return null;
        var arr = []; try { arr = P.parcely() || []; } catch (e) { swallow(e, 'parcelyMapy'); return null; }
        var m = mPerDeg(ll.lat), dl = KAT_SNAP_M / m.lat, dg = KAT_SNAP_M / m.lng, best = null;
        for (var i = 0; i < arr.length; i++) {
            var pc = arr[i], r0 = pc.rings && pc.rings[0]; if (!r0 || !r0.length) continue;
            // hrubý odhad: klepnutí musí být uvnitř obálky parcely rozšířené o dosah přichycení
            var minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
            for (var k = 0; k < r0.length; k++) { var q = r0[k]; if (q.lat < minLat) minLat = q.lat; if (q.lat > maxLat) maxLat = q.lat; if (q.lng < minLng) minLng = q.lng; if (q.lng > maxLng) maxLng = q.lng; }
            if (ll.lat < minLat - dl || ll.lat > maxLat + dl || ll.lng < minLng - dg || ll.lng > maxLng + dg) continue;
            var sn = snapNaHranici(ll, pc);
            if (sn && (!best || sn.d < best.d)) best = sn;
        }
        return best;
    }
    // chodník / přechod z vlastní mapy (OSM): nejbližší místo čáry do KAT_SNAP_M; jen když je vektor na mapě
    function snapChodnik(ll) {
        var MV = window.AGMapaVektor, el = document.getElementById('map');
        if (!MV || !MV.cary || !el || !el.classList.contains('base-vektor')) return null;
        var kinds = (window.AGMapaStyl && AGMapaStyl.CHODNIKY) || ['sidewalk', 'crossing'];
        var lines = []; try { lines = MV.cary('roads', ['path']) || []; } catch (e) { swallow(e, 'chodniky'); return null; }
        var m = mPerDeg(ll.lat), best = null;
        lines.forEach(function (ln) {
            var kd = ln.vlastnosti && ln.vlastnosti.kind_detail; if (kinds.indexOf(kd) < 0) return;
            for (var i = 0; i + 1 < ln.length; i++) {
                var ax = (ln[i].lng - ll.lng) * m.lng, ay = (ln[i].lat - ll.lat) * m.lat, bx = (ln[i + 1].lng - ll.lng) * m.lng, by = (ln[i + 1].lat - ll.lat) * m.lat;
                var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
                var tt = L2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0;
                var px = ax + tt * dx, py = ay + tt * dy, d = Math.hypot(px, py);
                if (d <= KAT_SNAP_M && (!best || d < best.d)) best = { d: d, lat: ll.lat + py / m.lat, lng: ll.lng + px / m.lng, kd: kd };
            }
        });
        return best;
    }
    function nearFirst(ll) {
        if (_verts.length < 3) return false;
        var m = mPerDeg(ll.lat), f = _verts[0];
        return Math.hypot((f.lng - ll.lng) * m.lng, (f.lat - ll.lat) * m.lat) <= CLOSE_SNAP_M;
    }

    // ---- kreslení do mapy ---------------------------------------------------------------
    function drawLine() {
        var m = theMap(), Lf = leaflet(); if (!m || !Lf) return;
        clearLine();
        try {
            _layer = Lf.layerGroup().addTo(m);
            if (_verts.length >= 2) Lf.polyline(_verts.map(function (p) { return [p.lat, p.lng]; }), { color: '#fbbf24', weight: 4, opacity: 0.9, dashArray: '8 6' }).addTo(_layer);
            _verts.forEach(function (p, i) { Lf.circleMarker([p.lat, p.lng], { radius: 6, color: '#fbbf24', fillColor: i === 0 ? '#22c55e' : (i === _verts.length - 1 ? '#ef4444' : '#fbbf24'), fillOpacity: 1, weight: 2 }).addTo(_layer); });
        } catch (e) { swallow(e, 'drawLine'); }
    }
    function clearLine() { try { if (_layer) { _layer.remove(); _layer = null; } } catch (e) { swallow(e, 'clearLine'); } }

    // ---- výběr čáry: společné pro okno (lišta nad mapou) i průvodce jednoduchého režimu ----
    function isClosed() { return _verts.length >= 4 && new Line(_verts).closed; }
    function zmena() { drawLine(); try { if (_poZmene) _poZmene(); } catch (e) { swallow(e, 'poZmene'); } }
    function zacniCaru() {
        _verts = []; drawLine();
        _katCache = null; _katLive = [];
        _pk = { kat: 0, ukm: 0, chod: 0 };
        var base = baseLayerKind();
        _src = { kind: base, acc: LINE_ACC[base] };
        _result = null;
        _pickOn = true;
    }
    // konec klepání: zdroj čáry podle toho, co se přichytilo (katastr > chodník > podklad)
    function dokonciCaru(cancel) {
        _pickOn = false; _poZmene = null;
        if (cancel) { _verts = []; clearLine(); _src = null; }
        else if (_pk.kat) _src = _pk.ukm ? { kind: 'ukm', acc: LINE_ACC.ukm } : { kind: 'katastr', acc: LINE_ACC.katastr };
        else if (_pk.chod) _src = { kind: 'osm', acc: LINE_ACC.osm };
        _katCache = null; _katLive = [];
    }
    function closeShape(tise) {
        if (_verts.length < 3 || isClosed()) return false;
        _verts.push({ lat: _verts[0].lat, lng: _verts[0].lng });
        zmena();
        if (!tise) toast(T('Tvar uzavřen — {m} m obvodu. Řeší se celý vektor chyby.', { m: fmt(new Line(_verts).len, 0) }));
        return true;
    }
    // klepnutí do mapy → vrchol (s přichycením ke katastru / chodníku jako dřív)
    function pridejVrchol(ll) {
        if (!ll || !isFinite(ll.lat) || !isFinite(ll.lng)) return false;
        if (isClosed()) return false;                     // uzavřený tvar už další body nebere
        if (nearFirst(ll)) return closeShape();           // klepnutí k prvnímu vrcholu = uzavřít
        var sn = snapKatastr(ll);
        // parcely už načtené vlastní mapou (karta Katastr + vektor): přichytit hned, bez sítě
        if (!sn && katastrOn()) { var sp = snapParcelyMapy(ll); if (sp) { sn = sp; if (sp.zdroj === 2) _pk.ukm++; } }
        if (sn) { ll = { lat: sn.lat, lng: sn.lng }; _pk.kat++; }
        // chodník / přechod z vlastní mapy (±2 m) — jen když katastr nechytil
        var sc = null;
        if (!sn) { sc = snapChodnik(ll); if (sc) { ll = { lat: sc.lat, lng: sc.lng }; _pk.chod++; } }
        var v = { lat: ll.lat, lng: ll.lng };
        _verts.push(v);
        zmena();
        // bez stažených parcel, ale s katastrem na mapě: hranici dotáhnout živě a
        // vrchol na ni posunout, jakmile odpověď dorazí (vrchol už v čáře je, jen se posune)
        if (!sn && !sc && katastrOn() && navigator.onLine !== false) {
            var hotovo = function (parc) {
                if (!parc || !_pickOn || _verts.indexOf(v) < 0) return;
                var s2 = snapNaHranici(ll, parc); if (!s2) return;
                v.lat = s2.lat; v.lng = s2.lng; _pk.kat++; if (s2.zdroj === 2) _pk.ukm++;
                zmena();
            };
            var cached = null;
            for (var i = 0; i < _katLive.length && !cached; i++) { if (snapNaHranici(ll, _katLive[i])) cached = _katLive[i]; }
            if (cached) hotovo(cached); else fetchParcela(ll).then(hotovo);
        }
        return true;
    }

    // ---- výběr čáry klepnutím do mapy (vzor js/pocasi.js pickOnMap) -----------------------
    function pickOnMap() {
        var m = theMap();
        var vm = null; try { vm = viewMode; } catch (e) { swallow(e, 'vm'); }
        if (!m) { agAlert('Mapa', 'Mapa zatím neběží — přepni na mapu.'); return; }
        if (vm === 'ar') { agAlert('Mapa', 'Přepni na mapu nebo dělené zobrazení, pak klepni do mapy.'); return; }
        zacniCaru();
        var dlg = byId(DLG_ID); if (dlg) dlg.style.display = 'none';
        var bar = document.createElement('div');
        bar.id = BAR_ID;
        bar.innerHTML = '<span id="ag-hr-bar-txt">' + T('Klepni na <b>začátek</b> čáry, po které půjdeš') + '</span>'
            + '<button type="button" id="ag-hr-bar-close" style="display:none" title="Spojit poslední bod s prvním — obvod pozemku, plusko, čtverec">Uzavřít tvar</button>'
            + '<button type="button" id="ag-hr-bar-ok" style="display:none">Hotovo</button>'
            + '<button type="button" id="ag-hr-bar-x">Zrušit</button>';
        document.body.appendChild(bar);
        function txt() {
            var t = byId('ag-hr-bar-txt'), ok = byId('ag-hr-bar-ok'), cl = byId('ag-hr-bar-close'); if (!t) return;
            var vek = false; try { vek = document.getElementById('map').classList.contains('base-vektor'); } catch (e) { self.AG && AG.swallow(e, 'kalibrace-hranou:470'); }
            if (_verts.length === 0) t.innerHTML = T('Klepni na <b>začátek</b> čáry, po které půjdeš') + (katastrOn() ? '<br><small>' + (vek ? T('Katastr je zapnutý — klepnutí do 4 m od hranice parcely se na ni přichytí; chodník z mapy chytí taky (jen ±2 m)') : T('Katastr je zapnutý — klepnutí do 4 m od hranice parcely se na ni přichytí')) + '</small>' : (vek ? '<br><small>Chodník z mapy se přichytí (±2 m) — přesnější je zapnout Katastr (hranice ±0,3 m) nebo ortofoto</small>' : (baseLayerKind() === 'osm' ? '<br><small style="color:var(--warning,#fbbf24)">Máš uliční mapu — přepni na ortofoto, tam hranu vidíš (±0,3 m místo metrů)</small>' : '')));
            else if (_verts.length === 1) t.innerHTML = T('Teď <b>konec</b> (nebo další lomový bod)');
            else { var ln = new Line(_verts); t.innerHTML = '<b>' + T('{n} body', { n: _verts.length }) + '</b> · ' + fmt(ln.len, 0) + ' m · ' + (ln.closed ? T('uzavřený tvar → celý vektor') : (ln.spread() >= ANGLE_2D ? T('lomená → celý vektor') : T('rovná → jen kolmá složka'))) + (_pk.kat ? ' · ' + T('{n}× hranice katastru', { n: _pk.kat }) : '') + (_pk.chod ? ' · ' + T('{n}× chodník z mapy (±2 m)', { n: _pk.chod }) : '') + '<br><small>' + T('další lom, Uzavřít tvar (obvod, plusko), nebo Hotovo') + '</small>'; }
            if (ok) ok.style.display = _verts.length >= 2 ? '' : 'none';
            if (cl) cl.style.display = (_verts.length >= 3 && !isClosed()) ? '' : 'none';
        }
        _poZmene = txt;
        function end(cancel) {
            try { m.off('click', onClick); } catch (e) { swallow(e, 'off'); }
            bar.remove();
            dokonciCaru(cancel);
            if (dlg) dlg.style.display = 'flex';
            render();
        }
        function onClick(e) {
            var ll = null;
            try { if (e.originalEvent && typeof window.agScreenToLatLng === 'function') ll = window.agScreenToLatLng(e.originalEvent.clientX, e.originalEvent.clientY); } catch (err) { swallow(err, 'onClick'); }
            if (!ll && e.latlng) ll = e.latlng;
            pridejVrchol(ll);
        }
        bar.querySelector('#ag-hr-bar-x').addEventListener('click', function () { end(true); });
        bar.querySelector('#ag-hr-bar-ok').addEventListener('click', function () { end(false); });
        bar.querySelector('#ag-hr-bar-close').addEventListener('click', function () { closeShape(); });
        m.on('click', onClick);
        txt();
    }

    // ---- chůze ---------------------------------------------------------------------------
    function startWalk() {
        if (_verts.length < 2) { agAlert('Čára', 'Nejdřív vyber čáru — aspoň začátek a konec.'); return; }
        _line = new Line(_verts);
        if (_line.len < MIN_LEN) { agAlert('Čára', T('Čára má jen {m} m — pro kalibraci potřebuji aspoň {min} m.', { m: fmt(_line.len, 0), min: MIN_LEN })); return; }
        if (!navigator.geolocation) { agAlert('GPS', 'Telefon nehlásí polohu.'); return; }
        _walk = { fixes: [], raw: 0, bad: 0, lastPos: null, start: Date.now(), watch: null, wake: null, sumLat: 0, sumLng: 0 };
        _result = null;
        try { _walk.watch = navigator.geolocation.watchPosition(onFix, function () {}, { enableHighAccuracy: true, maximumAge: 0, timeout: 27000 }); } catch (e) { swallow(e, 'watch'); }
        try { if ('wakeLock' in navigator) navigator.wakeLock.request('screen').then(function (w) { _walk.wake = w; }).catch(function () {}); } catch (e) { swallow(e, 'wake'); }
        drawLine();
        if (_bezOkna) return;            // průvodce jednoduchého režimu má vlastní obrazovku
        var dlg = byId(DLG_ID); if (dlg) dlg.style.display = 'none';
        var bar = document.createElement('div');
        bar.id = BAR_ID; bar.className = 'walk';
        bar.innerHTML = '<div id="ag-hr-live"><span class="ag-hr-pulse"></span>Jdi podél čáry od zeleného k červenému…</div>'
            + '<button type="button" id="ag-hr-bar-stop"><svg class="icon"><use href="#i-stop"/></svg> Zastavit a spočítat</button>';
        document.body.appendChild(bar);
        bar.querySelector('#ag-hr-bar-stop').addEventListener('click', function () { stopWalk(); finish(); });
    }
    function onFix(pos) {
        var w = _walk; if (!w || !_line) return;
        var c = pos.coords; w.raw++;
        if (c.accuracy == null || c.accuracy > ACC_MAX) { w.bad++; live(); return; }
        // v chůzi? rychlost od telefonu, jinak posun od minulého použitého fixu
        var moving = (typeof c.speed === 'number' && isFinite(c.speed)) ? c.speed >= SPEED_MIN : null;
        if (moving === null) {
            if (w.lastPos) { var mm = mPerDeg(c.latitude); moving = Math.hypot((c.longitude - w.lastPos.lng) * mm.lng, (c.latitude - w.lastPos.lat) * mm.lat) >= MOVE_MIN; }
            else moving = true;
        }
        w.lastPos = { lat: c.latitude, lng: c.longitude };
        if (!moving) { live(); return; }
        var pr = _line.project(c.latitude, c.longitude);
        if (!pr || !pr.inside || pr.d > CROSS_MAX) { w.bad++; live(); return; }
        w.fixes.push({ nx: pr.nx, ny: pr.ny, e: pr.e - _offset, s: pr.s, acc: c.accuracy, t: pos.timestamp || Date.now(), lat: c.latitude, lng: c.longitude });
        w.sumLat += c.latitude; w.sumLng += c.longitude;
        live();
    }
    function live() {
        var el = byId('ag-hr-live'), w = _walk; if (!el || !w) return;
        var n = w.fixes.length;
        var s = '<span class="ag-hr-pulse"></span><b>' + n + '</b> ' + T('fixů');
        if (n) {
            var last = w.fixes[n - 1];
            var smin = Infinity, smax = -Infinity; w.fixes.forEach(function (f) { if (f.s < smin) smin = f.s; if (f.s > smax) smax = f.s; });
            s += ' · ' + T('projito {a} z {b} m', { a: fmt(Math.max(0, smax - smin), 0), b: fmt(_line.len, 0) }) + ' · ' + T('teď') + ' ' + (last.e >= 0 ? '+' : '−') + fmt(Math.abs(last.e), 1) + ' m ' + (last.e >= 0 ? T('vpravo') : T('vlevo')) + ' · ±' + Math.round(last.acc) + ' m';
            if (n >= 5) { var q = solve(w.fixes, _line.spread() >= ANGLE_2D); if (q) s += '<br>' + T('zatím: GPS lže o') + ' <b>' + fmt(Math.hypot(q.vE, q.vN), 1) + ' m</b>'; }
        } else if (w.raw) s += ' · ' + (w.bad ? T('fixy mimo čáru / nepřesné ({n})', { n: w.bad }) : T('stojím? jdi dál'));
        el.innerHTML = s;
    }
    function stopWalk() {
        var w = _walk; if (!w) return;
        try { if (w.watch != null) navigator.geolocation.clearWatch(w.watch); } catch (e) { swallow(e, 'clearWatch'); }
        try { if (w.wake) w.wake.release(); } catch (e) { swallow(e, 'unwake'); }
        var bar = byId(BAR_ID); if (bar) bar.remove();
        var dlg = byId(DLG_ID); if (dlg && !_bezOkna) dlg.style.display = 'flex';
    }
    // průběh chůze (čísla, ne HTML) — pro průvodce jednoduchého režimu
    function stavChuze() {
        var w = _walk; if (!w || !_line) return null;
        var n = w.fixes.length, smin = Infinity, smax = -Infinity;
        w.fixes.forEach(function (f) { if (f.s < smin) smin = f.s; if (f.s > smax) smax = f.s; });
        var o = { n: n, raw: w.raw, bad: w.bad, prosel: n ? Math.max(0, smax - smin) : 0, delka: _line.len, potreba: { fixu: MIN_FIX, m: MIN_LEN }, chyba: null, acc: n ? w.fixes[n - 1].acc : null, odstup: n ? w.fixes[n - 1].e : null };
        if (n >= 5) { var q = solve(w.fixes, _line.spread() >= ANGLE_2D); if (q) o.chyba = Math.hypot(q.vE, q.vN); }
        return o;
    }
    function finish() {
        var w = _walk; _walk = null;
        if (!w || !_line) { render(); return; }
        var n = w.fixes.length;
        var smin = Infinity, smax = -Infinity; w.fixes.forEach(function (f) { if (f.s < smin) smin = f.s; if (f.s > smax) smax = f.s; });
        var walked = n ? Math.max(0, smax - smin) : 0;
        if (n < MIN_FIX || walked < MIN_LEN) {
            _result = { err: T('Málo dat: {n} použitelných fixů, projito {m} m (potřebuji ≥ {nmin} fixů a ≥ {lmin} m).', { n: n, m: fmt(walked, 0), nmin: MIN_FIX, lmin: MIN_LEN }) + ' ' + (w.bad ? T('{n} fixů bylo mimo čáru nebo nepřesných.', { n: w.bad }) : '') };
            render(); return;
        }
        var q = solve(w.fixes, _line.spread() >= ANGLE_2D);
        q.walked = walked; q.lat = w.sumLat / n; q.lng = w.sumLng / n; q.t = Date.now(); q.spread = _line.spread();
        q.closed = !!_line.closed;
        // celková chyba korekce = chyba z fixů ⊕ přesnost čáry (po čem jdeš)
        q.lineAcc = lineAcc(); q.src = _src ? _src.kind : null;
        q.total = Math.sqrt(q.sterr * q.sterr + q.lineAcc * q.lineAcc);
        _result = q;
        try { localStorage.setItem(LS_LAST, JSON.stringify({ t: q.t, vE: q.vE, vN: q.vN, sterr: q.sterr, mode: q.mode, n: q.n, walked: walked })); } catch (e) { swallow(e, 'lsLast'); }
        render();
    }
    // historie kalibrací (posledních 12) — na porovnání „před × po" v okně
    function hist() { try { var a = JSON.parse(localStorage.getItem(LS_HIST) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
    function histPush(q) {
        try { var a = hist(); a.push({ t: q.t, vE: q.vE, vN: q.vN, sterr: q.sterr, total: q.total, mode: q.mode, lat: q.lat, lng: q.lng }); localStorage.setItem(LS_HIST, JSON.stringify(a.slice(-12))); } catch (e) { swallow(e, 'hist'); }
    }

    // ---- zapnutí korekce (sdílený mechanismus js/ref-calibration.js) ---------------------
    function applyShift(q) {
        var m = mPerDeg(q.lat);
        // GPS přičítá v → k novým bodům se přičte −v
        var acc = (q.total != null && isFinite(q.total)) ? q.total : q.sterr;
        var s = { dlat: -q.vN / m.lat, dlng: -q.vE / m.lng, t: Date.now(), acc: Math.round(acc * 100) / 100, on: true, lat: q.lat, lng: q.lng, src: 'hrana', mode: q.mode };
        // KALIBRACE PŘED A PO: předchozí chůze (do 90 min / 500 m) + body uložené mezi tím
        var prev = prevShiftFor(q), cands = prev ? betweenCandidates(prev, s.t) : [];
        var mm = prev ? mPerDeg(prev.lat || q.lat) : null;
        var jump = prev ? Math.hypot((s.dlng - prev.dlng) * mm.lng, (s.dlat - prev.dlat) * mm.lat) : null;
        window.agRefShift = s;
        try { localStorage.setItem('agRefShift', JSON.stringify(s)); } catch (e) { swallow(e, 'saveShift'); }
        histPush(q);
        toast(T('Korekce GPS zapnuta: {m} m{kolmo} — přičítá se k novým bodům. Hlídám 20 min a 300 m, nahoře vidíš pilulku.', { m: fmt(Math.hypot(q.vE, q.vN)), kolmo: (q.mode === '1d' ? ' ' + T('(kolmo k čáře)') : '') }));
        try { if (window.agRefShiftWatch) window.agRefShiftWatch(); } catch (e) { swallow(e, 'watch'); }
        if (prev && jump != null) {
            var minutes = Math.max(1, Math.round((s.t - prev.t) / 60000));
            var msg = T('Od minulé chůze (před {min} min) se chyba GPS posunula o <b>{m} m</b>', { min: minutes, m: fmt(jump) }) + ' — ' + (jump > DRIFT_WARN_M ? T('GPS dnes plave, měření mezi tím je nejisté.') : T('klidná GPS.'));
            if (cands.length) {
                var doIt = function () {
                    var r = reapply(prev, s, cands);
                    if (r.n) toast(T('Přepočítáno {n} bodů podle času měření, průměrný posun {m} m.', { n: r.n, m: fmt(r.avg) }));
                    render();
                };
                var txt = msg + '<br><br>' + T('Mezi oběma chůzemi jsi uložil <b>{n} bodů</b> ({jmena}). Přepočítat je <b>podle času měření</b> (bod uprostřed dostane půlku rozdílu)? Změna jde do žurnálu.', { n: cands.length, jmena: cands.map(function (p) { return esc(p.name); }).slice(0, 6).join(', ') + (cands.length > 6 ? '…' : '') });
                if (typeof window.agConfirm === 'function') {
                    window.agConfirm({ title: 'Kalibrace před a po', message: txt, okText: T('Přepočítat {n} bodů', { n: cands.length }), cancelText: 'Nechat' }).then(function (ok) { if (ok) doIt(); });
                } else doIt();
            } else if (jump > DRIFT_WARN_M) agAlert('Kalibrace před a po', msg);
        }
    }
    function shiftOff() {
        var s = window.agRefShift; if (s) { s.on = false; try { localStorage.setItem('agRefShift', JSON.stringify(s)); } catch (e) { swallow(e, 'off'); } }
        toast('Korekce GPS vypnuta.');
        try { if (window.agRefShiftWatch) window.agRefShiftWatch(); } catch (e) { swallow(e, 'watch'); }
    }

    // ---- UI --------------------------------------------------------------------------------
    function css() {
        if (!window.AG || !AG.style) return;
        AG.style('ag-hr-style', [
            '#ag-hr-modal .modal-content{max-width:520px;}',
            '.hr-p{font-size:calc(12.5px * var(--ag-font-scale,1));opacity:.85;margin:0 0 10px;line-height:1.45;}',
            '.hr-card{border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:10px 12px;margin:8px 0;background:rgba(255,255,255,.04);font-size:calc(13px * var(--ag-font-scale,1));line-height:1.45;}',
            '.hr-card.amber{border-color:rgba(251,191,36,.45);background:rgba(251,191,36,.08);}',
            '.hr-card.green{border-color:rgba(74,222,128,.45);background:rgba(74,222,128,.08);}',
            '.hr-row{display:flex;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap;}',
            '.hr-row label{font-size:calc(12px * var(--ag-font-scale,1));opacity:.8;min-width:120px;}',
            '.hr-row input,.hr-row select{flex:1;min-width:90px;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:rgba(0,0,0,.25);color:inherit;font-size:calc(14px * var(--ag-font-scale,1));}',
            '.hr-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;}',
            '.hr-btns .btn{flex:1;min-width:140px;margin:0;}',
            '#ag-hr-modal .btn:disabled{opacity:.45;}',
            '.hr-how{margin:0 0 10px;font-size:calc(12.5px * var(--ag-font-scale,1));}',
            '.hr-how summary{cursor:pointer;color:var(--accent);font-weight:600;padding:6px 0;}',
            '.hr-simple{border:1px solid rgba(74,222,128,.35);background:rgba(74,222,128,.06);border-radius:12px;padding:4px 12px;}',
            '.hr-how ol{padding-left:18px;margin:6px 0;}',
            '.hr-how li{margin:4px 0;line-height:1.4;}',
            '.hr-big{font-size:calc(30px * var(--ag-font-scale,1));font-weight:700;text-align:center;font-variant-numeric:tabular-nums;margin:6px 0;}',
            '#' + BAR_ID + '{position:fixed;left:50%;transform:translateX(-50%);z-index:100001;bottom:max(18px,env(safe-area-inset-bottom));display:flex;gap:10px;align-items:center;background:rgba(8,11,15,.9);border:1px solid rgba(255,255,255,.16);border-radius:16px;padding:10px 14px;color:#fff;font-size:calc(13px * var(--ag-font-scale,1));box-shadow:0 6px 24px rgba(0,0,0,.4);max-width:calc(100vw - 24px);flex-wrap:wrap;justify-content:center;}',
            '#' + BAR_ID + ' button{border:none;border-radius:999px;padding:8px 14px;background:rgba(255,255,255,.14);color:#fff;font-size:calc(13px * var(--ag-font-scale,1));cursor:pointer;}',
            '#' + BAR_ID + ' #ag-hr-bar-ok,#' + BAR_ID + ' #ag-hr-bar-stop{background:var(--accent,#3b82f6);font-weight:600;}',
            '#' + BAR_ID + '.walk{flex-direction:column;min-width:260px;}',
            '.ag-hr-pulse{display:inline-block;width:10px;height:10px;border-radius:50%;background:#22c55e;margin-right:6px;animation:hrPulse 1.2s infinite;}',
            '@keyframes hrPulse{0%{opacity:.3}50%{opacity:1}100%{opacity:.3}}'
        ].join('\n'));
    }
    function ensureModal() {
        if (byId(DLG_ID)) return;
        css();
        var el = document.createElement('div');
        el.className = 'modal-overlay'; el.id = DLG_ID; el.setAttribute('data-ag-needs', 'gps');
        el.innerHTML = '<div class="modal-content">'
            + '<h3 style="color:var(--accent); margin-top:0; margin-bottom:5px;">' + ICON + ' Kalibrace chůzí po hraně</h3>'
            + '<div class="modal-body" id="ag-hr-body"></div>'
            + '<button class="btn btn-secondary" style="margin-top:15px;" id="ag-hr-close">Zavřít</button>'
            + '</div>';
        document.body.appendChild(el);
        function close() { if (_walk) stopWalk(); _walk = null; clearLine(); el.style.display = 'none'; }
        el.querySelector('#ag-hr-close').addEventListener('click', close);
        el.addEventListener('mousedown', function (e) { if (e.target === el) close(); });
        window.addEventListener('pagehide', function () { if (_walk) stopWalk(); _walk = null; });
    }
    function open() { _bezOkna = false; ensureModal(); byId(DLG_ID).style.display = 'flex'; if (_verts.length) drawLine(); render(); }

    function howTo() {
        return '<details class="hr-how"><summary>Jak to funguje, jaká je přesnost a jak dlouho to platí</summary>'
            + '<p class="hr-p">' + T('<b>Proč to jde.</b> Chyba GPS v telefonu není náhodný rozptyl kolem správného místa — v danou chvíli je to hlavně <b>jeden vektor</b> (třeba 2 m na severovýchod), který vzniká v ionosféře, troposféře a v drahách družic. Ten vektor se mění <b>pomalu</b> (v řádu čtvrthodin) a v okruhu stovek metrů je pro všechny telefony <b>skoro stejný</b>. Přesně na tom stojí i profesionální DGPS/RTK: referenční stanice na známém bodě změří, o kolik GPS lže, a rover si to odečte. Tady je „referenční stanice" tvoje chůze po známé hraně.') + '</p>'
            + '<p class="hr-p">' + T('<b>Jak to appka počítá.</b> Každý fix GPS při chůzi promítne na nejbližší úsek čáry a spočítá <b>příčnou odchylku</b> (o kolik jsi podle GPS vedle čáry, minus tvůj boční odstup). Když je 40 fixů v průměru 2,3 m vlevo od hrany, GPS lže o 2,3 m doprava — a to se u nových bodů odečte. Hrubé uskoky (odraz od budovy) se vyřadí (3× MAD), z rozptylu zbylých vyjde odhad chyby korekce. Na <b>rovné</b> čáře jde vidět jen složka <b>kolmo k čáře</b> — podél ní by se každý bod hodil stejně dobře, takže podélná zůstane nula. Proto je u <b>silnice</b> ideální jít podél obrubníku: příčná složka je ta, o kterou při pokládce jde. Na <b>lomené</b> čáře (zatáčka, roh ≥ 30°) vyjde vektor celý.') + '</p>'
            + '<p class="hr-p">' + T('<b>Na jakou přesnost se dá dostat.</b> Chyba korekce ≈ rozptyl fixů ÷ √(nezávislých fixů) ⊕ přesnost samotné čáry. Prakticky: 30–50 m chůze s fixy ±3–5 m dá kolmou složku na <b>±0,3–0,5 m</b>; s dobrým signálem a 80 m chůze <b>±0,2 m</b>. Čára klepnutá z mapy přidává chybu podkladu (ortofoto ČÚZK ~0,2–0,5 m, uliční mapa i víc) — hrana z <b>DXF nebo z bodů, které znáš</b>, tuhle chybu nemá. Z holého telefonu (±3–5 m) se tak dostaneš na půl metru kolmo k hraně — ne na RTK, ale na pokládku, kontrolu hrany nebo dohledání bodu to obvykle stačí. Odhad chyby vidíš u výsledku. Fixy se váží podle své přesnosti (±3 m má 16× větší slovo než ±12 m), hrubé uskoky se vyřadí. <b>Nejpřesnější je jít tam i zpět:</b> telefon nedržíš přesně nad svou stopou (v pravé ruce je o 0,2–0,4 m vpravo) a při chůzi zpět se ta chyba otočí — appka ji tak oddělí od skutečné chyby GPS.') + '</p>'
            + '<p class="hr-p">' + T('<b>Jak dlouho to platí.</b> Korekce má hlídanou platnost <b>20 min a 300 m</b> od místa chůze: po zapnutí je nahoře pilulka „Korekce GPS · ještě X min · Y m od místa" (zelená = platí, oranžová = blíží se hranice, červená = za hranicí) a appka tě upozorní <b>5 min před vypršením</b>, po vypršení, na <b>200 m</b> a na 300 m. Sama korekci nevypíná — když víš, že je dnes GPS klidná, můžeš měřit dál, jen už za to appka neručí. Obnova = prostě projdi hranu znovu (klidně cestou zpět).') + '</p>'
            + '<p class="hr-p">' + T('<b>Uzavřený tvar místo přímky.</b> Na rovné čáře vyjde jen kolmá složka; když obejdeš <b>roh, čtverec, plusko nebo celý obvod pozemku</b> (klepni „Uzavřít tvar" nebo klepni zpátky k prvnímu bodu), úseky míří různými směry a vyjde <b>celý vektor</b>. Appka navíc porovná první a druhou půlku chůze — o kolik se chyba GPS během chůze posunula (u obchůzky je to totéž co uzávěr). Nad 1 m je to neklidný den: kalibruj častěji.') + '</p>'
            + '<p class="hr-p">' + T('<b>Kalibrace před a po.</b> Chyba GPS mezi dvěma chůzemi plave (za 20 min typicky 0,5–1 m). Když projdeš hranu <b>před</b> měřením i <b>po</b> něm (do 90 min a 500 m), appka nabídne body uložené mezi tím <b>přepočítat podle času</b>: bod změřený uprostřed dostane půlku rozdílu obou vektorů, bod těsně po první chůzi skoro nic. Chyba neplave lineárně, takže to plavání srazí zhruba na polovinu — ale je to nejlevnější zpřesnění, které tu je. Každý bod si nese, co dostal, takže se vektor nahrazuje, ne sčítá (i u Přesné GPS). Změny jdou do žurnálu.') + '</p>'
            + '<p class="hr-p">' + T('<b>Odkud je čára, tak přesná je korekce.</b> Ortofoto ČÚZK ±0,2–0,5 m (ostrá hrana na zemi: obrubník, hrana asfaltu, pata zdi — ne střecha, ta je na fotce posunutá), hranice z katastru v DKM ±0,14–0,3 m (plot na ní často neleží), uložené či importované body ±cm, <b>uliční mapa ±1–5 m = na kalibraci nevhodná</b>. Přesnost čáry se přičítá k odhadu chyby a vidíš ji u výsledku.') + '</p>'
            + '<p class="hr-p">' + T('<b>Hranice z katastru:</b> zapni vrstvu Katastr a klepni do 4 m od hranice — čára se na ni přichytí (obrys parcely se stáhne z RÚIAN, nebo se vezmou parcely uložené v zakázce). Pozor: hranici v terénu nevidíš, jít po ní jde jen tam, kde ji něco vyznačuje (mezník, plot, obrubník — a ten na ní často neleží). V území s <b>UKM</b> (přepočtená analogová mapa) je hranice jen na metry a appka s tím počítá (±1 m).') + '</p>'
            + '<ol>'
            + '<li>' + T('<b>Vyber čáru</b>: klepni v mapě na začátek a konec (klidně i lomy) hrany, po které opravdu půjdeš — obrubník, hrana chodníku, plot, čára z DXF. Nebo dva uložené body.') + '</li>'
            + '<li>' + T('Zadej <b>boční odstup</b>: jdeš-li 0,4 m vpravo od klepnuté hrany, zadej +0,4 (vlevo záporně).') + '</li>'
            + '<li>' + T('<b>Spusť chůzi</b> a jdi rovnoměrně od zeleného konce k červenému, telefon volně v ruce. Stačí 30–50 m.') + '</li>'
            + '<li>' + T('<b>Zastav a spočítat</b> → zapni korekci. Přičítá se k nově ukládaným bodům (jako „Posun GPS na známý bod"), s upozorněním po 20 min / 300 m.') + '</li>'
            + '<li>' + T('Až doměříš, <b>projdi hranu znovu</b> (klidně cestou zpět) → body mezi oběma chůzemi se přepočítají podle času.') + '</li>'
            + '</ol>'
            + '<p class="hr-p">' + T('Čára klepnutá z mapy je jen tak přesná jako podklad (ortofoto ~0,2–0,5 m) — nejlepší je hrana z DXF nebo z bodů, které znáš. Korekce se týká <b>ukládaných bodů</b>, ne živé polohy v navigaci.') + '</p>'
            + '</details>';
    }
    // Jednoduché vysvětlení pro nové lidi (uživatel 15. 9. 2026: „pro nové lidi je to
    // složité na pochopení, ke každému dej jednoduché vysvětlení s postupem").
    function simple() {
        return '<details class="hr-how hr-simple" open><summary>Jednoduše: co to dělá a jak na to</summary>'
            + '<p class="hr-p">' + T('GPS v telefonu se plete o pár metrů — ale chvíli <b>pořád stejným směrem</b>. Když projdeš kus hrany, kterou appka zná z mapy, zjistí, <b>o kolik a kam</b> se teď plete, a u bodů, které pak uložíš, to odečte.') + '</p>'
            + '<ol>'
            + '<li>' + T('V mapě přepni na <b>ortofoto</b> a najdi ostrou hranu na zemi: obrubník, hranu asfaltu, patu zdi.') + '</li>'
            + '<li>' + T('<b>Vybrat v mapě</b> → naklepej hranu. Nejlíp roh, plusko nebo celý obvod pozemku (<b>Uzavřít tvar</b>) — pak vyjde chyba v obou směrech, na přímce jen kolmo.') + '</li>'
            + '<li>' + T('<b>Spustit chůzi</b> a projdi ji, ideálně tam i zpět. Stačí 30–50 m.') + '</li>'
            + '<li>' + T('<b>Zastavit a spočítat → Zapnout korekci.</b> Změř body (nejlíp <b>Přesnou GPS</b>).') + '</li>'
            + '<li>' + T('Až skončíš, <b>projdi hranu ještě jednou</b> — body mezi tím se zpřesní zpětně.') + '</li>'
            + '</ol>'
            + '<p class="hr-p">' + T('Co čekat: z ±3–5 m holé GPS na <b>±0,3–0,5 m</b>. Platí ~20 minut a ~300 m od místa chůze.') + '</p>'
            + '</details>';
    }
    function render() {
        var body = byId('ag-hr-body'); if (!body) return;
        var pts = points();
        var opts = '<option value="">—</option>' + pts.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>'; }).join('');
        var lineTxt = '<i>zatím žádná</i>';
        if (_verts.length >= 2) {
            var ln = new Line(_verts);
            lineTxt = '<b>' + T('{n} body', { n: _verts.length }) + '</b>, ' + fmt(ln.len, 0) + ' m' + ' · ' + (ln.closed ? T('uzavřený tvar → celý vektor') : (ln.spread() >= ANGLE_2D ? T('lomená → celý vektor') : T('rovná → jen kolmá složka')))
                + (_src ? '<br><span style="opacity:.8;font-size:.92em">' + T('Čára') + ' ' + srcLabel() + (_src.kind === 'osm' ? ' — <span style="color:var(--warning,#fbbf24)">uliční mapa je na kalibraci nevhodná, přepni na ortofoto a naklepej znovu</span>' : '') + '</span>' : '');
        }
        var cur = window.agRefShift, curTxt = '';
        if (cur && cur.on) {
            var mm = mPerDeg(cur.lat || 49.8), stv = null;
            try { stv = window.agRefShiftStav ? window.agRefShiftStav() : null; } catch (e) { swallow(e, 'stav'); }
            var barva = stv ? (stv.stav === 'bad' ? 'amber' : (stv.stav === 'warn' ? 'amber' : 'green')) : '';
            curTxt = '<div class="hr-card ' + barva + '">Teď zapnutá korekce: <b>' + fmt(Math.hypot(cur.dlng * mm.lng, cur.dlat * mm.lat)) + ' m</b>' + (cur.src === 'hrana' ? ' (z chůze po hraně)' : ' (z „Posun GPS na známý bod")')
                + (stv ? '<br>' + (stv.zbyva != null ? (stv.zbyva > 0 ? '<b>' + T('platí ještě {n} min', { n: stv.zbyva }) + '</b>' : '<b>' + T('starší než {n} min — už neručím', { n: stv.maxMin }) + '</b>') : '') + (stv.dist != null ? ' · <b>' + Math.round(stv.dist) + ' m</b> ' + T('od místa kalibrace (hranice {m} m)', { m: stv.maxM }) : '') : '')
                + (stv && stv.stav !== 'ok' ? '<br><span style="opacity:.85">Blížíš se hranici platnosti — projdi hranu znovu, ať korekce sedí na tuhle chvíli a tohle místo.</span>' : '')
                + ' <button class="btn btn-secondary" id="ag-hr-off" style="width:auto;padding:4px 10px;margin:6px 0 0;">Vypnout</button></div>';
        }
        var resTxt = '';
        if (_result) {
            if (_result.err) resTxt = '<div class="hr-card amber">' + esc(_result.err) + '</div>';
            else {
                var q = _result, mag = Math.hypot(q.vE, q.vN), brg = ((Math.atan2(q.vE, q.vN) * 180 / Math.PI) + 360) % 360;
                resTxt = '<div class="hr-card green"><b>Výsledek:</b> GPS tu lže o <span class="hr-big" style="display:block">' + fmt(mag) + ' m</span>'
                    + T('směrem {b}° ({e} m V / {n} m S)', { b: Math.round(brg), e: fmt(q.vE), n: fmt(q.vN) }) + ' — ' + (q.mode === '1d' ? T('<b>jen kolmo k čáře</b>, podélná složka zůstává neznámá') : T('celý vektor (lomená čára)')) + '<br>'
                    + T('{n} fixů', { n: q.n }) + (q.dropped ? ' ' + T('({n} vyřazeno)', { n: q.dropped }) : '') + ' ' + T('na {m} m', { m: fmt(q.walked, 0) }) + (q.closed ? ' ' + T('(uzavřený tvar)') : '') + ' · ' + T('rozptyl ±{m} m', { m: fmt(q.sigma, 1) }) + ' · ' + T('odhad chyby korekce') + ' <b>±' + fmt(q.sterr) + ' m</b>'
                    + (q.lineAcc != null ? ' · ' + T('čára') + ' ' + (q.src ? T(LINE_LABEL[q.src] || '') + ' ' : '') + '±' + fmt(q.lineAcc, q.lineAcc < 0.1 ? 2 : 1) + ' m → <b>' + T('celkem ±{m} m', { m: fmt(q.total) }) + '</b>' : '')
                    + (q.drift && q.drift.mag != null ? '<br>' + T('Během chůze ({min} min) se chyba GPS posunula o <b>{m} m</b>', { min: Math.round(q.drift.span / 60), m: fmt(q.drift.mag, 1) }) + ' — ' + (q.drift.mag > DRIFT_WARN_M ? '<span style="color:var(--warning,#fbbf24)">' + T('GPS dnes plave, kalibruj častěji a měř hned po chůzi.') + '</span>' : T('klidná GPS.')) : '')
                    + (q.b != null ? '<br>' + T('Šel jsi tam i zpět → oddělil jsem <b>držení telefonu {m} m {strana}</b> od tvé stopy (do korekce se nepočítá).', { m: fmt(Math.abs(q.b)), strana: (q.b >= 0 ? T('vpravo') : T('vlevo')) }) : '<br><span style="opacity:.8">' + T('Tip: jdi po hraně <b>tam i zpět</b> — appka pak oddělí, o kolik držíš telefon stranou od své stopy (jinak to zůstane v korekci, typicky 0,2–0,4 m).') + '</span>')
                    + '<br><span style="opacity:.8;font-size:.92em">' + (q.mode === '1d' ? T('Po zapnutí budou nové body kolmo k hraně přesné zhruba na ±{m} m (podél hrany zůstává chyba GPS); platnost 20 min / 300 m odsud, hlídá se.', { m: fmt(Math.max(q.total != null ? q.total : q.sterr, 0.2), 1) }) : T('Po zapnutí budou nové body  přesné zhruba na ±{m} m; platnost 20 min / 300 m odsud, hlídá se.', { m: fmt(Math.max(q.total != null ? q.total : q.sterr, 0.2), 1) })) + (prevShiftFor(q) ? ' <b>' + T('Předchozí chůze ještě platí → po zapnutí nabídnu přepočet bodů změřených mezi tím.') + '</b>' : '') + '</span></div>'
                    + '<div class="hr-btns"><button class="btn btn-primary" id="ag-hr-apply"><svg class="icon"><use href="#i-check"/></svg> Zapnout korekci</button><button class="btn btn-secondary" id="ag-hr-again">↻ Jít znovu</button></div>';
            }
        }
        body.innerHTML = simple() + howTo()
            + '<p class="hr-p">' + T('Ujdi kus podél <b>hrany, kterou znáš</b> (obrubník, chodník, plot, osa z DXF), a appka z toho zjistí, o kolik tady a teď GPS lže. Bez zastavování.') + '</p>'
            + curTxt + resTxt
            + '<div class="hr-card"><div>Čára: ' + lineTxt + '</div>'
            + '<div class="hr-btns"><button class="btn btn-primary" id="ag-hr-pick"><svg class="icon"><use href="#i-map"/></svg> Vybrat v mapě (od–kam, nebo obejít tvar)</button></div>'
            + (pts.length >= 2 ? '<div class="hr-row" style="margin-top:8px;"><label>Nebo z bodů: od</label><select id="ag-hr-pa">' + opts + '</select></div><div class="hr-row"><label>do</label><select id="ag-hr-pb">' + opts + '</select></div>' : '')
            + '<div class="hr-row" style="margin-top:8px;"><label>Boční odstup (m)</label><input id="ag-hr-off-in" type="text" inputmode="decimal" value="' + fmt(_offset, 1) + '"><span style="opacity:.7;font-size:.9em">+ vpravo / − vlevo ve směru chůze</span></div>'
            + '</div>'
            + '<button class="btn btn-primary" id="ag-hr-go" style="margin-top:10px;"' + (_verts.length >= 2 ? '' : ' disabled') + '><svg class="icon"><use href="#i-navigation"/></svg> Spustit chůzi po čáře</button>';
        byId('ag-hr-pick').addEventListener('click', pickOnMap);
        var pa = byId('ag-hr-pa'), pb = byId('ag-hr-pb');
        function fromPts() {
            var a = null, b = null; pts.forEach(function (p) { if (p.id === pa.value) a = p; if (p.id === pb.value) b = p; });
            if (a && b && a !== b) {
                _verts = [{ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }];
                // přesnost čáry = horší z obou bodů (importované/vytyčené ±cm, měřené GPS podle acc)
                function pAcc(p) { var o = p.prov && p.prov.origin; if (p.acc != null && isFinite(p.acc)) return Math.max(LINE_ACC.body, p.acc); return (o === 'gps-avg' || o === 'ruc') ? 0.5 : LINE_ACC.body; }
                _src = { kind: 'body', acc: Math.round(Math.max(pAcc(a), pAcc(b)) * 100) / 100 };
                drawLine(); render();
            }
        }
        if (pa && pb) { pa.addEventListener('change', fromPts); pb.addEventListener('change', fromPts); }
        byId('ag-hr-off-in').addEventListener('change', function () { var v = parseFloat(String(byId('ag-hr-off-in').value).replace(',', '.')); _offset = isFinite(v) ? Math.max(-10, Math.min(10, v)) : 0; });
        byId('ag-hr-go').addEventListener('click', function () { var v = parseFloat(String(byId('ag-hr-off-in').value).replace(',', '.')); _offset = isFinite(v) ? Math.max(-10, Math.min(10, v)) : 0; startWalk(); });
        var ap = byId('ag-hr-apply'); if (ap) ap.addEventListener('click', function () { applyShift(_result); _result = null; render(); });
        var ag = byId('ag-hr-again'); if (ag) ag.addEventListener('click', function () { _result = null; startWalk(); });
        var off = byId('ag-hr-off'); if (off) off.addEventListener('click', function () { shiftOff(); render(); });
    }

    // ---- registrace ----------------------------------------------------------------------
    // PRŮVODCE JEDNODUCHÉHO REŽIMU (16. 11. 2026): stejné výpočty, jen bez okna — čáru klepe
    // do mapy jednoduchý režim, chůzi a výsledek ukazuje na vlastní obrazovce velkým písmem.
    var pruvodce = {
        zacni: function (poZmene) {
            if (_walk) { stopWalk(); _walk = null; }
            _bezOkna = true; _offset = 0;
            zacniCaru(); _poZmene = poZmene || null;
        },
        pridej: pridejVrchol,
        vratBod: function () { if (!_verts.length) return; _verts.pop(); zmena(); },
        uzavri: function () { return closeShape(true); },
        cara: function () {
            var o = { n: _verts.length, delka: 0, uzavrena: false, lomena: false, kat: _pk.kat, chod: _pk.chod, ortofoto: baseLayerKind() === 'orto', min: MIN_LEN };
            if (_verts.length >= 2) { var ln = new Line(_verts); o.delka = ln.len; o.uzavrena = !!ln.closed; o.lomena = ln.spread() >= ANGLE_2D; }
            return o;
        },
        hotovaCara: function () { dokonciCaru(false); drawLine(); },
        jdi: function () { _bezOkna = true; startWalk(); return !!_walk; },
        chuze: stavChuze,
        spocitej: function () { if (!_walk) return _result; stopWalk(); finish(); return _result; },
        vysledek: function () { return _result; },
        zapni: function () { if (!_result || _result.err) return false; applyShift(_result); _result = null; return true; },
        vypni: shiftOff,
        konec: function () {
            if (_walk) { stopWalk(); _walk = null; }
            if (_pickOn) dokonciCaru(true);
            _verts = []; _result = null; clearLine(); _bezOkna = false; _poZmene = null;
        }
    };
    window.AGHrana = { open: open, pruvodce: pruvodce, _test: { Line: Line, solve: solve, ANGLE_2D: ANGLE_2D, interpShift: interpShift, betweenCandidates: betweenCandidates, reapply: reapply, prevShiftFor: prevShiftFor, pointTime: pointTime, LINE_ACC: LINE_ACC, snapNaHranici: snapNaHranici, fetchParcela: fetchParcela, snapParcelyMapy: snapParcelyMapy, snapChodnik: snapChodnik } };
    function register() {
        if (typeof window.agRegisterFieldTool === 'function') {
            window.agRegisterFieldTool({ id: 'kalibrace-hranou', label: 'Kalibrace chůzí po hraně', icon: ICON, cat: 'AR a kalibrace', onClick: open, order: 71 });
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', register);
    else register();
    window.addEventListener('load', function () { setTimeout(register, 350); });
})();
