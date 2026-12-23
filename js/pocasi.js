// ===== QTRIG — POČASÍ NA MĚŘENÍ (jedna karta, ODPOJITELNÁ vrstva) =============
// (23. 12. 2026, přestavba podle hodnocení appky: „počasí dej na jednu kartu")
//
// Dřív tu bylo 3 700 řádků: 33 zdrojů, vážené průměry, trefnost modelů, výstrahy,
// výběr místa v mapě. Pro geodeta stačí jedno okno, ve kterém hned vidí, jestli
// se dnes dá měřit: déšť, nárazy větru (stativ, hranol), mráz, vedro a bouřka —
// a k tomu teplota, tlak a vlhkost pro atmosférickou korekci dálkoměru.
//
// ZDROJ: jedno volání Open-Meteo (best_match = nejlepší model pro místo, v ČR i ICON-D2
// a ALADIN), časy v unixových sekundách, vítr v m/s.
//
// ⚠ CACHE `agWeatherCache_v1` ČTOU I DALŠÍ MODULY — tvar se nesmí měnit:
//   { t, lat, lon, placeName, data: { off, current, hourly[], daily[] } }
//   current = { temp, feels, hum, precip, cloud, pmsl, wind, gusts, dir, code }
//   hourly  = [{ t (s), temp, prob, precip, code, wind, gusts, cloud }]
//   daily   = [{ t (s), code, tmax, tmin, psum, pprob, wmax, gmax, sunrise, sunset }]
//   Čtou ji: korekce.js (teplota/tlak/vlhkost), checklist.js, bezpecnost.js,
//   denik-dne.js, plakat-dne.js, gnss-forecast.js, grafika.js (oblačnost pro slunce).
//
// ODSTRANĚNÍ: smaž tento soubor + položku 'pocasi' v js/lazy-tools.js (MANIFEST)
//   a v js/tools-registry.js; přegeneruj sw.js. Kdo čte cache, bez ní mlčí.
// ================================================================================
(function () {
    'use strict';
    if (window.AGPocasi) return;

    var ID = 'ag-wx-card', STYLE_ID = 'ag-wx-card-style';
    var LS_CACHE = 'agWeatherCache_v1';
    var MAX_AGE = 30 * 60e3;              // čerstvá data se znovu nestahují dřív než za 30 min
    var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v2M4.9 4.9l1.4 1.4M2 12h2M19.1 4.9l-1.4 1.4M17 12a5 5 0 0 0-9.9-1"/><path d="M8 20h9a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.4 1.8A3 3 0 0 0 8 20z"/></svg>';

    function t(cs, p) {
        var s = cs;
        try { s = window.AGJazyk ? AGJazyk.t(cs) : cs; } catch (e) { s = cs; }
        if (p) Object.keys(p).forEach(function (k) { s = s.split('{' + k + '}').join(p[k]); });
        return s;
    }
    function swallow(e, kde) { try { window.AG && AG.swallow && AG.swallow(e, 'pocasi:' + kde); } catch (x) { /* nic */ } }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function cislo(v, d) { return (v == null || !isFinite(v)) ? '–' : (+v).toFixed(d || 0).replace('.', ','); }

    // ---- WMO kódy počasí → text ---------------------------------------------------------
    function popis(code) {
        if (code == null) return '';
        if (code === 0) return t('Jasno');
        if (code <= 2) return t('Polojasno');
        if (code === 3) return t('Zataženo');
        if (code === 45 || code === 48) return t('Mlha');
        if (code >= 51 && code <= 57) return t('Mrholení');
        if (code >= 61 && code <= 67) return t('Déšť');
        if (code >= 71 && code <= 77) return t('Sníh');
        if (code >= 80 && code <= 82) return t('Přeháňky');
        if (code === 85 || code === 86) return t('Sněhové přeháňky');
        if (code >= 95) return t('Bouřka');
        return '';
    }

    // ---- poloha -----------------------------------------------------------------------------
    function poloha() {
        try {
            if (typeof userLat === 'number' && typeof userLng === 'number' && userLat && userLng) return { lat: userLat, lon: userLng };
        } catch (e) { /* globály ještě nejsou */ }
        try { var p = JSON.parse(localStorage.getItem('arLastPos') || 'null'); if (p && isFinite(p.lat) && isFinite(p.lng)) return { lat: +p.lat, lon: +p.lng }; } catch (e) { swallow(e, 'lastPos'); }
        return null;
    }
    function cache() { try { return JSON.parse(localStorage.getItem(LS_CACHE) || 'null'); } catch (e) { return null; } }
    function blizko(c, p) { return c && p && Math.abs(c.lat - p.lat) < 0.05 && Math.abs(c.lon - p.lon) < 0.07; }

    // ---- stažení a převod na tvar cache ------------------------------------------------------
    function url(p) {
        return 'https://api.open-meteo.com/v1/forecast?latitude=' + p.lat.toFixed(3) + '&longitude=' + p.lon.toFixed(3)
            + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,cloud_cover,pressure_msl,wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code'
            + '&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,cloud_cover'
            + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset'
            + '&forecast_days=3&timezone=auto&timeformat=unixtime&wind_speed_unit=ms';
    }
    function prevod(j) {
        var c = j.current || {}, h = j.hourly || {}, d = j.daily || {};
        var data = {
            off: j.utc_offset_seconds != null ? j.utc_offset_seconds : -new Date().getTimezoneOffset() * 60,
            current: {
                temp: c.temperature_2m, feels: c.apparent_temperature, hum: c.relative_humidity_2m,
                precip: c.precipitation, cloud: c.cloud_cover, pmsl: c.pressure_msl,
                wind: c.wind_speed_10m, gusts: c.wind_gusts_10m, dir: c.wind_direction_10m, code: c.weather_code
            },
            hourly: [], daily: []
        };
        var i;
        for (i = 0; h.time && i < h.time.length; i++) {
            data.hourly.push({ t: h.time[i], temp: at(h.temperature_2m, i), prob: at(h.precipitation_probability, i), precip: at(h.precipitation, i),
                code: at(h.weather_code, i), wind: at(h.wind_speed_10m, i), gusts: at(h.wind_gusts_10m, i), cloud: at(h.cloud_cover, i) });
        }
        for (i = 0; d.time && i < d.time.length; i++) {
            data.daily.push({ t: d.time[i], code: at(d.weather_code, i), tmax: at(d.temperature_2m_max, i), tmin: at(d.temperature_2m_min, i),
                psum: at(d.precipitation_sum, i), pprob: at(d.precipitation_probability_max, i), wmax: at(d.wind_speed_10m_max, i),
                gmax: at(d.wind_gusts_10m_max, i), sunrise: at(d.sunrise, i), sunset: at(d.sunset, i) });
        }
        return data;
    }
    function at(a, i) { return (a && a[i] != null) ? a[i] : null; }

    var _bezi = null;
    function nacti(vynutit) {
        var p = poloha(), c = cache();
        if (!vynutit && c && c.data && blizko(c, p) && Date.now() - c.t < MAX_AGE) return Promise.resolve({ pack: c, stale: false });
        if (!p) return Promise.resolve(c && c.data ? { pack: c, stale: true } : { chyba: 'poloha' });
        if (navigator.onLine === false) return Promise.resolve(c && c.data ? { pack: c, stale: true } : { chyba: 'sit' });
        if (_bezi) return _bezi;
        _bezi = Promise.race([
            fetch(url(p)).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }),
            new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, 10000); })
        ]).then(function (j) {
            if (!j || !j.current) throw new Error('bad');
            var pack = { t: Date.now(), lat: p.lat, lon: p.lon, placeName: (c && blizko(c, p) && c.placeName) || null, data: prevod(j) };
            try { localStorage.setItem(LS_CACHE, JSON.stringify(pack)); } catch (e) { swallow(e, 'save'); }
            return { pack: pack, stale: false };
        })['catch'](function (e) {
            swallow(e, 'fetch');
            return c && c.data ? { pack: c, stale: true } : { chyba: 'sit' };
        }).then(function (r) { _bezi = null; return r; });
        return _bezi;
    }

    // ---- verdikt „jak se dnes měří" ----------------------------------------------------------
    // Prahy: nárazy nad 10 m/s rozkmitají stativ i výtyčku s hranolem, nad 15 m/s je měření
    // s výtyčkou nespolehlivé; pod −5 °C zpomaluje displej a baterie, nad 30 °C se tetelí vzduch.
    function verdikt(data) {
        var nowS = Date.now() / 1000, out = [], hod = (data.hourly || []).filter(function (h) { return h.t >= nowS - 1800 && h.t <= nowS + 12 * 3600; });
        var dest = null, bourka = null, gmax = 0, tmin = Infinity, tmax = -Infinity;
        hod.forEach(function (h) {
            if (dest == null && ((h.prob != null && h.prob >= 50) || (h.precip != null && h.precip >= 0.3))) dest = h.t;
            if (bourka == null && h.code != null && h.code >= 95) bourka = h.t;
            if (h.gusts != null && h.gusts > gmax) gmax = h.gusts;
            if (h.temp != null) { tmin = Math.min(tmin, h.temp); tmax = Math.max(tmax, h.temp); }
        });
        if (bourka != null) out.push({ s: 'zle', txt: t('Bouřka kolem {h} — se stativem a výtyčkou do bezpečí.', { h: hodina(bourka, data.off) }) });
        if (dest != null) out.push({ s: 'pozor', txt: dest <= nowS + 900 ? t('Teď prší nebo začne pršet.') : t('Déšť od {h}.', { h: hodina(dest, data.off) }) });
        if (gmax >= 15) out.push({ s: 'zle', txt: t('Nárazy větru až {v} m/s — měření s výtyčkou nespolehlivé.', { v: cislo(gmax) }) });
        else if (gmax >= 10) out.push({ s: 'pozor', txt: t('Nárazy větru až {v} m/s — stativ zatížit, výtyčku držet.', { v: cislo(gmax) }) });
        if (tmin <= -5) out.push({ s: 'pozor', txt: t('Mráz až {v} °C — náhradní baterie do tepla.', { v: cislo(tmin) }) });
        if (tmax >= 30) out.push({ s: 'pozor', txt: t('Vedro až {v} °C — tetelení vzduchu ruší dlouhé záměry.', { v: cislo(tmax) }) });
        if (!out.length) out.push({ s: 'ok', txt: t('Na měření dobře — příštích 12 hodin bez deště a silného větru.') });
        return out;
    }
    function hodina(sec, off) {
        var d = new Date((sec + (off || 0)) * 1000);
        return ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2);
    }
    function den(sec, off, i) {
        if (i === 0) return t('Dnes');
        if (i === 1) return t('Zítra');
        try {
            var loc = (window.AGJazyk && AGJazyk.locale) ? AGJazyk.locale() : 'cs-CZ';
            var w = new Date((sec + (off || 0)) * 1000).toLocaleDateString(loc, { weekday: 'short', timeZone: 'UTC' });
            return w.charAt(0).toUpperCase() + w.slice(1);
        } catch (e) { return ''; }
    }
    // směr větru jako šipka (KAM fouká), bez zkratek světových stran — ty by překladač
    // stránky mohl splést s jinými slovy (např. „Z")
    function smer(deg) {
        if (deg == null || !isFinite(deg)) return '';
        var sip = ['↓', '↙', '←', '↖', '↑', '↗', '→', '↘'];
        return '<span aria-hidden="true">' + sip[Math.round(((deg % 360) + 360) % 360 / 45) % 8] + '</span>';
    }

    // ---- vykreslení ------------------------------------------------------------------------
    function injectStyles() {
        if (document.getElementById(STYLE_ID)) return;
        var st = document.createElement('style'); st.id = STYLE_ID;
        var F = function (px) { return 'calc(' + px + 'px * var(--ag-font-scale,1))'; };
        st.textContent = [
            '#' + ID + ' .wx-ted{display:flex;align-items:center;gap:14px;margin:4px 0 10px;}',
            '#' + ID + ' .wx-t{font-size:' + F(44) + ';font-weight:800;line-height:1;}',
            '#' + ID + ' .wx-p{font-weight:700;font-size:' + F(16) + ';}',
            '#' + ID + ' .wx-m{color:var(--text-muted,#9aa1ac);font-size:' + F(13) + ';}',
            '#' + ID + ' .wx-v{list-style:none;margin:0 0 12px;padding:0;display:flex;flex-direction:column;gap:6px;}',
            '#' + ID + ' .wx-v li{padding:9px 12px;border-radius:10px;font-size:' + F(14) + ';line-height:1.35;border-left:4px solid;background:var(--glass-bg,rgba(255,255,255,.05));}',
            '#' + ID + ' .wx-v .ok{border-color:#10b981;} #' + ID + ' .wx-v .pozor{border-color:#f59e0b;} #' + ID + ' .wx-v .zle{border-color:#ef4444;}',
            '#' + ID + ' .wx-g{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 14px;margin-bottom:12px;font-size:' + F(14) + ';}',
            '#' + ID + ' .wx-g b{display:block;font-size:' + F(11) + ';text-transform:uppercase;letter-spacing:.04em;color:var(--text-muted,#9aa1ac);font-weight:700;}',
            '#' + ID + ' .wx-h{font-size:' + F(11.5) + ';font-weight:700;text-transform:uppercase;letter-spacing:.04em;opacity:.6;margin:12px 0 6px;}',
            '#' + ID + ' .wx-hod{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;scrollbar-width:none;}',
            '#' + ID + ' .wx-hod div{flex:0 0 58px;text-align:center;padding:7px 2px;border-radius:10px;background:var(--glass-bg,rgba(255,255,255,.05));font-size:' + F(12.5) + ';line-height:1.45;}',
            '#' + ID + ' .wx-hod .d{color:#60a5fa;} #' + ID + ' .wx-hod .w{color:#f59e0b;}',
            '#' + ID + ' .wx-dny{display:flex;flex-direction:column;}',
            '#' + ID + ' .wx-dny div{display:grid;grid-template-columns:3.6em 1fr auto auto;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--glass-border,rgba(255,255,255,.08));font-size:' + F(14) + ';}',
            '#' + ID + ' .wx-pata{display:flex;gap:8px;margin-top:12px;}',
            '#' + ID + ' .wx-pata .btn{flex:1 1 0;width:auto;min-width:0;margin:0;}',
            '#' + ID + ' .wx-stav{font-size:' + F(12) + ';color:var(--text-muted,#9aa1ac);margin-top:10px;}'
        ].join('\n');
        document.head.appendChild(st);
    }
    function build() {
        var m = document.getElementById(ID);
        if (m) return m;
        injectStyles();
        m = document.createElement('div');
        m.className = 'modal-overlay'; m.id = ID;
        m.innerHTML = '<div class="modal-content">'
            + '<h3 style="color:var(--accent);margin-top:0;display:flex;align-items:center;gap:8px;"><span style="width:22px;height:22px;display:inline-block;">' + ICON + '</span> ' + esc(t('Počasí na měření')) + '</h3>'
            + '<div class="modal-body" id="ag-wx-body"></div>'
            + '<div class="wx-pata">'
            + '<button type="button" class="btn btn-secondary" id="ag-wx-obnov">' + esc(t('Obnovit')) + '</button>'
            + (hasKorekce() ? '<button type="button" class="btn btn-secondary" id="ag-wx-kor">' + esc(t('Korekce dálkoměru')) + '</button>' : '')
            + '</div></div>';
        document.body.appendChild(m);
        m.querySelector('#ag-wx-obnov').addEventListener('click', function () { obnov(true); });
        var kor = m.querySelector('#ag-wx-kor');
        if (kor) kor.addEventListener('click', function () { close(); otevriKorekce(); });
        return m;
    }
    function hasKorekce() { return !!document.querySelector('.tool-tile[data-tool="korekce"]') || !!(window.AGLazyTools && AGLazyTools.manifest && AGLazyTools.manifest.some(function (x) { return x.id === 'korekce'; })); }
    function otevriKorekce() {
        var tile = document.querySelector('.tool-tile[data-tool="korekce"]');
        if (tile) { tile.click(); return; }
        if (window.AGLazyTools && AGLazyTools.open) AGLazyTools.open('korekce');
    }

    function html(r) {
        if (r.chyba) return '<p class="wx-m">' + esc(r.chyba === 'poloha' ? t('Počasí ukážu, až bude známá poloha.') : t('Počasí se teď nepodařilo stáhnout — zkontroluj připojení.')) + '</p>';
        var d = r.pack.data, c = d.current || {}, nowS = Date.now() / 1000;
        var h = '<div class="wx-ted"><div class="wx-t">' + cislo(c.temp) + '°</div><div><div class="wx-p">' + esc(popis(c.code)) + '</div>'
            + '<div class="wx-m">' + esc(t('pocitově {v} °C', { v: cislo(c.feels) })) + '</div></div></div>';
        h += '<ul class="wx-v">' + verdikt(d).map(function (v) { return '<li class="' + v.s + '">' + esc(v.txt) + '</li>'; }).join('') + '</ul>';
        h += '<div class="wx-g">'
            + '<div><b>' + esc(t('Vítr')) + '</b>' + cislo(c.wind) + ' m/s ' + smer(c.dir) + '</div>'
            + '<div><b>' + esc(t('Nárazy')) + '</b>' + cislo(c.gusts) + ' m/s</div>'
            + '<div><b>' + esc(t('Tlak')) + '</b>' + cislo(c.pmsl) + ' hPa</div>'
            + '<div><b>' + esc(t('Vlhkost')) + '</b>' + cislo(c.hum) + ' %</div>'
            + '</div>';
        var hod = (d.hourly || []).filter(function (x) { return x.t >= nowS - 1800; }).slice(0, 12);
        if (hod.length) {
            h += '<div class="wx-h">' + esc(t('Příštích 12 hodin')) + '</div><div class="wx-hod">' + hod.map(function (x) {
                return '<div><div>' + hodina(x.t, d.off) + '</div><div><b>' + cislo(x.temp) + '°</b></div>'
                    + '<div class="d">' + (x.prob != null ? cislo(x.prob) + ' %' : '–') + '</div><div class="w">' + cislo(x.gusts != null ? x.gusts : x.wind) + ' m/s</div></div>';
            }).join('') + '</div>';
        }
        if ((d.daily || []).length) {
            h += '<div class="wx-h">' + esc(t('Další dny')) + '</div><div class="wx-dny">' + d.daily.slice(0, 3).map(function (x, i) {
                return '<div><span>' + esc(den(x.t, d.off, i)) + '</span><span>' + esc(popis(x.code)) + '</span>'
                    + '<span class="wx-m">' + (x.pprob != null ? cislo(x.pprob) + ' %' : '') + '</span>'
                    + '<span><b>' + cislo(x.tmax) + '°</b> / ' + cislo(x.tmin) + '°</span></div>';
            }).join('') + '</div>';
        }
        var min = Math.max(0, Math.round((Date.now() - r.pack.t) / 60000));
        h += '<div class="wx-stav">' + esc(r.stale ? t('Bez připojení — data staré {m} min.', { m: min }) : t('Aktualizováno před {m} min · Open-Meteo', { m: min })) + '</div>';
        return h;
    }
    function obnov(vynutit) {
        var body = document.getElementById('ag-wx-body'); if (!body) return Promise.resolve();
        var c = cache();
        if (c && c.data) body.innerHTML = html({ pack: c, stale: true });
        else body.innerHTML = '<p class="wx-m">' + esc(t('Stahuji počasí…')) + '</p>';
        return nacti(vynutit).then(function (r) { var b = document.getElementById('ag-wx-body'); if (b) b.innerHTML = html(r); return r; });
    }
    function open() { var m = build(); m.style.display = 'flex'; return obnov(false); }
    function close() { var m = document.getElementById(ID); if (m) m.style.display = 'none'; }

    function register() {
        try {
            if (typeof window.agRegisterFieldTool === 'function') {
                window.agRegisterFieldTool({ id: 'pocasi', label: t('Počasí'), icon: ICON, cat: 'Pomůcky', onClick: open, order: 7 });
            }
        } catch (e) { swallow(e, 'register'); }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', register);
    else register();
    window.addEventListener('load', function () { setTimeout(register, 350); });

    window.agOpenPocasi = open;
    window.AGPocasi = {
        open: open, close: close, nacti: nacti, verdikt: verdikt, prevod: prevod,
        // pro js/akusticky-dalkomer.js (teplota pro rychlost zvuku)
        aktualni: function () { var c = cache(); return c && c.data ? c.data.current : null; }
    };
})();
