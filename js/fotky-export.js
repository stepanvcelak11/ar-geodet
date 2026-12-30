// ===== QTRIG — FOTKY PODLE ČÍSEL BODŮ (ODPOJITELNÁ, v452) ==================================
// Při zaměření sítí a objektů se fotky odevzdávají pod čísly bodů. Dřív je geodet doma přejmenovával
// ručně. Tady: body se importují z přístroje, u bodu se klepne na Vyfotit a z Mých bodů → Export
// jde ven jeden ZIP: 4001.jpg, 4001_2.jpg, souradnice.csv (jde zpátky naimportovat) a fotky.csv
// (soubor;bod;souřadnice;poznámka). Úřední body mají jako jméno úplné číslo bodu.
//   ⚠ ZIP se skládá PŘED klepnutím na „Uložit nebo poslat": navigator.share musí odejít přímo
//     z klepnutí, po čekání ho iPhone odmítne (viz js/sdilet-soubor.js).
//   ZIP je bez komprese (fotky už zabalené jsou), jména v UTF-8.
// API window.AGFotky: otevri, zip(soubory) → Blob, sestav() → {soubory, fotek, bodu, bez}.
// Odstranění: smaž js/fotky-export.js + řádek v index.html, položku v js/zaklad.js a přegeneruj sw.js.
// ==========================================================================================
(function () {
    'use strict';
    if (window.AGFotky) return;
    var LS = 'agFotkyZip_v1';
    function swallow(e, k) { try { window.AG && AG.swallow && AG.swallow(e, 'fotky-export:' + k); } catch (x) { /* nic */ } }
    function T(s, o) { var v = s; try { v = window.AGJazyk ? AGJazyk.t(s) : s; } catch (e) { v = s; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }
    function esc(s) { return (window.AG && AG.esc) ? AG.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function moje() { try { return persistentCustomPoints; } catch (e) { return []; } }   // eslint-disable-line no-undef
    function vsechny() { try { return arPoints; } catch (e) { return []; } }   // eslint-disable-line no-undef
    function pid() { try { return String(activeProjectId); } catch (e) { return ''; } }   // eslint-disable-line no-undef

    // ---- ZIP ----------------------------------------------------------------------------------
    var TAB = null;
    function crc32(u) {
        var i, k, c;
        if (!TAB) { TAB = new Uint32Array(256); for (i = 0; i < 256; i++) { c = i; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; TAB[i] = c >>> 0; } }
        c = 0xFFFFFFFF;
        for (i = 0; i < u.length; i++) c = TAB[(c ^ u[i]) & 255] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    }
    // soubory: [{jmeno, data: Uint8Array, t: ms}]
    function zip(soubory) {
        var casti = [], adresar = [], pos = 0, enc = new TextEncoder();
        soubory.forEach(function (f) {
            var jm = enc.encode(f.jmeno), d = new Date(f.t || Date.now()), crc = crc32(f.data), n = f.data.length;
            var cas = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, den = Math.max(0, d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
            var spolecne = function (v, o) { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 4, 0, true); v.setUint16(o + 6, cas, true); v.setUint16(o + 8, den, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, n, true); v.setUint32(o + 18, n, true); v.setUint16(o + 22, jm.length, true); v.setUint16(o + 24, 0, true); };
            var h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); spolecne(h, 4);
            var c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); spolecne(c, 6); c.setUint32(42, pos, true);
            casti.push(h.buffer, jm, f.data); adresar.push(c.buffer, jm);
            pos += 30 + jm.length + n;
        });
        var vel = adresar.reduce(function (s, x) { return s + x.byteLength; }, 0), k = new DataView(new ArrayBuffer(22));
        k.setUint32(0, 0x06054b50, true); k.setUint16(8, soubory.length, true); k.setUint16(10, soubory.length, true); k.setUint32(12, vel, true); k.setUint32(16, pos, true);
        return new Blob(casti.concat(adresar, [k.buffer]), { type: 'application/zip' });
    }

    // ---- obsah --------------------------------------------------------------------------------
    function bajty(url) {   // dataURL → {data, pripona}
        var m = /^data:image\/([a-z0-9.+-]+)[^,]*;base64,(.*)$/i.exec(url || ''); if (!m) return null;
        var b = atob(m[2]), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
        return { data: u, pripona: /jpe?g/i.test(m[1]) ? 'jpg' : m[1].toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) };
    }
    // číslo bodu → bezpečné jméno souboru (Windows, iOS i Android)
    function jmeno(p) {
        var s = String((p.cat !== 'CUSTOM' && p.cislo12) || p.name || 'bod').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 60);
        return s && !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s) ? s : 'bod-' + s;
    }
    function bunka(t) { t = String(t == null ? '' : t).replace(/[;\s]+/g, ' ').trim(); return /^[=@+\-]/.test(t) && !/^[+\-]?[\d.,]+$/.test(t) ? "'" + t : t; }
    function text(s) { return new TextEncoder().encode('\uFEFF' + s + '\r\n'); }
    function sestav() {
        if (typeof loadAllPointDocs !== 'function') return Promise.reject(new Error('docs'));
        return loadAllPointDocs().then(function (docs) {
            var ma = {}, body = [];
            moje().concat(vsechny()).forEach(function (p) { if (p && p.id != null && !ma[p.id]) { ma[p.id] = 1; body.push(p); } });
            var out = [], radky = [], poradi = {}, obsazeno = {}, fotek = 0, sFotkou = 0, bez = [];
            var sj = function (p) { try { var a = agMistni(p.lat, p.lng); return [agFmtM(a.y), agFmtM(a.x)]; } catch (e) { return ['', '']; } };   // eslint-disable-line no-undef
            var projdi = function () {
                body.forEach(function (p) {
                    var d = docs[p.id], f = ((d && d.photos) || []).map(bajty).filter(Boolean), v = p.cat === 'CUSTOM';
                    if (!f.length) { if (v) bez.push(p); if (!d || !d.note) return; }
                    var zakl = jmeno(p), k = zakl.toLowerCase(), c = sj(p), z = p.vyska != null ? agFmtM(p.vyska) : '';   // eslint-disable-line no-undef
                    var radek = function (soubor) { radky.push([soubor, bunka(p.name), c[0], c[1], z, bunka(d.note)].join(';')); };
                    if (!f.length) { radek(''); return; }
                    sFotkou++;
                    f.forEach(function (x) {
                        // dva body se stejným číslem i bod „4001_2" vedle druhé fotky bodu 4001: počítadlo jede dál, žádná fotka se nepřepíše
                        var n, jm;
                        do { n = poradi[k] = (poradi[k] || 0) + 1; jm = zakl + (n > 1 ? '_' + n : '') + '.' + x.pripona; } while (obsazeno[jm.toLowerCase()]);
                        obsazeno[jm.toLowerCase()] = 1;
                        out.push({ jmeno: jm, data: x.data, t: d.t }); fotek++; radek(jm);
                    });
                });
            };
            // stejné pásmo jako souradnice.csv, ať si obě tabulky neodporují
            var osy = ['Y', 'X'], pasmo = moje().length ? moje() : body.filter(function (p) { return docs[p.id]; });
            var vse = function () { projdi(); try { if (pasmo.length) osy = agMistni(pasmo[0].lat, pasmo[0].lng).crs.osy || osy; } catch (e) { swallow(e, 'osy'); } };   // eslint-disable-line no-undef
            if (window.AGSour && AGSour.vJednomPasmu && pasmo.length) AGSour.vJednomPasmu(pasmo, vse); else vse();
            if (radky.length) out.push({ jmeno: T('fotky') + '.csv', data: text([T('fotka'), T('bod'), osy[0], osy[1], T('výška'), T('poznámka')].join(';') + '\r\n' + radky.join('\r\n')) });
            if (moje().length && typeof _radkySouradnic === 'function') out.push({ jmeno: T('souradnice') + '.csv', data: text(_radkySouradnic().join('\r\n')) });   // eslint-disable-line no-undef
            return { soubory: out, fotek: fotek, bodu: sFotkou, bez: bez };
        });
    }
    function nazevZakazky() {
        var n = ''; try { var p = projects.find(function (x) { return String(x.id) === pid(); }); n = p && p.name; } catch (e) { swallow(e, 'zakazka'); }   // eslint-disable-line no-undef
        return jmeno({ cat: 'CUSTOM', name: n || pid() || 'QTRIG' }).replace(/ /g, '_');
    }
    // kolik fotek už z téhle zakázky odešlo (čte js/nez-odjedes.js)
    function odeslano() { try { return (JSON.parse(localStorage.getItem(LS) || '{}') || {})[pid()] || null; } catch (e) { return null; } }

    // ---- okno ---------------------------------------------------------------------------------
    function okno() {
        var m = document.getElementById('ag-fotky-modal');
        if (!m) {
            m = document.createElement('div'); m.className = 'modal-overlay'; m.id = 'ag-fotky-modal'; m.style.zIndex = '100002';
            m.innerHTML = '<div class="modal-content"><h3 style="color:var(--accent);margin:0 0 12px;">' + esc(T('Fotky podle čísel bodů')) + '</h3><div class="modal-body" id="ag-fotky-t" style="font:400 calc(16px * var(--ag-font-scale,1))/1.45 var(--font-ui,system-ui);"></div>'
                + '<button type="button" class="btn btn-primary" id="ag-fotky-ven" style="margin-top:14px;display:none;"></button><button type="button" class="btn btn-secondary" id="ag-fotky-zpet" style="margin-top:10px;">' + esc(T('Zpět')) + '</button></div>';
            document.body.appendChild(m);
            m.querySelector('#ag-fotky-zpet').addEventListener('click', function () { m.style.display = 'none'; });
        }
        return m;
    }
    function otevri() {
        var m = okno(), t = m.querySelector('#ag-fotky-t'), b = m.querySelector('#ag-fotky-ven');
        b.style.display = 'none'; t.textContent = T('Chystám fotky…'); m.style.display = 'flex';
        return sestav().then(function (r) {
            if (!r.fotek) {
                t.innerHTML = '<b>' + esc(T('V zakázce zatím není žádná fotka.')) + '</b><br>' + esc(T('Otevři bod v Mých bodech a klepni na Vyfotit. Fotka se uloží k číslu bodu a tady půjdou všechny ven najednou.'));
                return r;
            }
            var blob = zip(r.soubory), mb = blob.size / 1048576, jm = T('fotky') + '_' + nazevZakazky() + '.zip';
            var jmena = r.soubory.filter(function (f) { return !/\.csv$/.test(f.jmeno); }).map(function (f) { return f.jmeno; });
            var bez = r.bez.map(function (p) { return p.name; });
            t.innerHTML = '<div style="display:flex;gap:10px;margin:0 0 12px;">' + [[r.fotek, T('fotek')], [r.bodu, T('bodů')], [(mb < 0.1 ? '<0,1' : mb < 10 ? mb.toFixed(1).replace('.', ',') : Math.round(mb)), 'MB']].map(function (x) {
                return '<div style="flex:1;padding:12px;border-radius:12px;background:var(--surface-2,rgba(127,127,127,.12));"><b style="display:block;font-size:calc(22px * var(--ag-font-scale,1));">' + esc(x[0]) + '</b><small>' + esc(x[1]) + '</small></div>';
            }).join('') + '</div><p style="margin:0 0 10px;">' + esc(jmena.slice(0, 4).join(', ')) + (jmena.length > 4 ? '…' : '') + '</p>'
                + '<p style="margin:0 0 10px;">' + esc(T('V balíčku je i seznam souřadnic a tabulka s poznámkami.')) + '</p>'
                + (bez.length ? '<p style="margin:0;color:var(--warning,#fbbf24);">' + esc(T('Bez fotky: {b}', { b: bez.slice(0, 12).join(', ') + (bez.length > 12 ? '…' : '') })) + '</p>' : '');
            b.textContent = T('Uložit nebo poslat ZIP'); b.style.display = '';
            b.onclick = function () {
                Promise.resolve(window.agShareOrDownload(blob, jm, 'application/zip')).then(function (v) {
                    if (v === 'abort') return;
                    try { var a = JSON.parse(localStorage.getItem(LS) || '{}') || {}; a[pid()] = { t: Date.now(), n: r.fotek }; localStorage.setItem(LS, JSON.stringify(a)); } catch (e) { swallow(e, 'ls'); }
                    b.textContent = '✓ ' + T('Hotovo');
                }, function (e) { swallow(e, 'ven'); if (typeof agInfo === 'function') agInfo(T('Soubor se nepodařilo uložit.')); });   // eslint-disable-line no-undef
            };
            return r;
        }).catch(function (e) { swallow(e, 'sestav'); t.textContent = T('Fotky se nepodařilo načíst. Zkus to znovu.'); });
    }

    function vlozTlacitko() {
        var q = document.getElementById('exp-actions');
        if (!q || document.getElementById('exp-fotky')) return;
        var b = document.createElement('button');
        b.type = 'button'; b.id = 'exp-fotky';
        b.innerHTML = '<svg class="icon"><use href="#i-camera"/></svg><span>' + esc(T('Fotky podle čísel')) + '</span>';
        b.addEventListener('click', otevri);
        q.appendChild(b);
    }
    vlozTlacitko();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', vlozTlacitko);
    window.AGFotky = { otevri: otevri, zip: zip, sestav: sestav, jmeno: jmeno, bajty: bajty, odeslano: odeslano };
})();
