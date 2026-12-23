// ===== QTRIG — POPISKY BODŮ V MAPĚ BEZ PŘEKRYVU (ODPOJITELNÁ vrstva, ag/lazy) ====
// (23. 12. 2026, hodnocení appky: „popisky bodů v mapě se překrývají" — A-104 přes A-103,
//  SO-21 přes G-12 a popisky pod bočním sloupcem tlačítek)
//
// CO DĚLÁ: po každém posunu, přiblížení, dokreslení nebo srovnání natočení mapy projde
// popisky ve výřezu PODLE DŮLEŽITOSTI a každý, který by překryl už umístěný popisek,
// boční sloupec tlačítek (#dock), schová. ZNAČKA BODU ZŮSTÁVÁ VŽDY —
// mizí jen text; po přiblížení se popisky zase rozestoupí a vrátí.
//
// POŘADÍ DŮLEŽITOSTI: navigovaný bod → otevřený bod → bližší k mé poloze (nebo ke středu
// mapy, dokud není GPS). Stejný princip jako declutter štítků v AR (grafika.js renderAR).
//
// NAPOJENÍ (grafika.js): značka nese `m._agPt = pt`; po dokreslení (_mkUklid) a po
// srovnání natočení popisků (_lblApply) se volá AGMapaPopisky.prepocti(). Sám si navěsí
// moveend / zoomend. Bez souboru se popisky kreslí jako dřív (všechny).
// ODSTRANĚNÍ: smaž tento soubor + řádek <script type="ag/lazy"> v index.html, přegeneruj sw.js.
// ================================================================================
(function () {
    'use strict';
    if (window.AGMapaPopisky) return;

    var TRIDA = 'ag-lbl-skryt';
    var PAD = 2;                   // px vůle mezi popisky
    var _t = null, _navazano = false, _posl = { n: 0, skryto: 0 };

    function swallow(e, kde) { try { window.AG && AG.swallow && AG.swallow(e, 'mapa-popisky:' + kde); } catch (x) { /* nic */ } }
    function g(name) { try { return (0, eval)('typeof ' + name + ' !== "undefined" ? ' + name + ' : undefined'); } catch (e) { return undefined; } }

    function styl() {
        if (document.getElementById('ag-lbl-css')) return;
        var st = document.createElement('style'); st.id = 'ag-lbl-css';
        st.textContent = '.map-label-text.' + TRIDA + '{visibility:hidden;}';
        document.head.appendChild(st);
    }
    function zOff(l, v) { try { if (l._agZ !== v && l.setZIndexOffset) { l.setZIndexOffset(v); l._agZ = v; } } catch (e) { swallow(e, 'z'); } }
    function prekryv(a, b) { return a.left < b.right + PAD && a.right + PAD > b.left && a.top < b.bottom + PAD && a.bottom + PAD > b.top; }

    function prepocti() {
        if (_t) return;
        _t = setTimeout(function () { _t = null; try { proved(); } catch (e) { swallow(e, 'proved'); } }, 60);
    }
    function proved() {
        var map = g('map'), grp = g('markersGroup');
        if (!map || !grp || !map.getContainer) return;
        styl();
        // ⚠ kontejner mapy je kvůli otáčení VĚTŠÍ než displej — výřez = průnik s oknem
        var k0 = map.getContainer().getBoundingClientRect();
        var cr = { left: Math.max(0, k0.left), top: Math.max(0, k0.top), right: Math.min(window.innerWidth, k0.right), bottom: Math.min(window.innerHeight, k0.bottom) };
        if (cr.right <= cr.left || cr.bottom <= cr.top) return;
        var hi = g('highlightedPointId'), akt = g('activePointIdForModal');
        var my = { lat: g('userLat'), lng: g('userLng') };
        if (!(my.lat && my.lng)) { var c = map.getCenter(); my = { lat: c.lat, lng: c.lng }; }
        var kos = Math.cos(my.lat * Math.PI / 180);

        var polozky = [];
        grp.eachLayer(function (l) {
            var el = l.getElement && l.getElement(); if (!el) return;
            var lbl = el.querySelector('.map-label-text'); if (!lbl) return;
            var pt = l._agPt || null;
            var ll = l.getLatLng(), dy = ll.lat - my.lat, dx = (ll.lng - my.lng) * kos;
            var pr = (pt && pt.id === hi) ? 0 : ((pt && pt.id === akt) ? 1 : 2);
            // PŘÍSTUPNOST: značka je tlačítko (Leaflet) a jméno bere z textu popisku. Schovaný popisek
            // (visibility:hidden) jméno nedá → čtečka by hlásila „tlačítko" bez názvu (axe aria-command-name).
            if (!el.getAttribute('aria-label')) { var jm = (pt && (pt.name || pt.id)) || (lbl.textContent || '').trim(); if (jm) el.setAttribute('aria-label', String(jm)); }
            polozky.push({ lbl: lbl, l: l, pr: pr, d: dx * dx + dy * dy });
        });
        // nejdřív odkrýt, ať se měří skutečný obrys (visibility nemění rozměry, ale pro jistotu)
        var vyrez = [], i;
        for (i = 0; i < polozky.length; i++) {
            var r = polozky[i].lbl.getBoundingClientRect();
            if (r.right < cr.left || r.left > cr.right || r.bottom < cr.top || r.top > cr.bottom || !r.width) {
                polozky[i].lbl.classList.remove(TRIDA); zOff(polozky[i].l, 0); continue;   // mimo výřez: nic neřešit
            }
            polozky[i].r = r;
            vyrez.push(polozky[i]);
        }
        vyrez.sort(function (a, b) { return a.pr - b.pr || a.d - b.d; });

        // překážky: boční sloupec tlačítek (cizí ikony ne — v hustém shluku by pak nezbyl
        // jediný popisek; popisek přes sousední značku je menší zlo než žádný)
        var prekazky = [];
        var dock = document.getElementById('dock');
        if (dock && dock.offsetParent !== null) {
            Array.prototype.forEach.call(dock.querySelectorAll('.dock-btn, button'), function (b) {
                var br = b.getBoundingClientRect(); if (br.width && br.height) prekazky.push(br);
            });
        }

        var umistene = [], skryto = 0;
        for (i = 0; i < vyrez.length; i++) {
            var p = vyrez[i], rr = p.r, koliduje = false, j;
            if (p.pr > 0) {
                for (j = 0; j < umistene.length && !koliduje; j++) if (prekryv(rr, umistene[j])) koliduje = true;
                for (j = 0; j < prekazky.length && !koliduje; j++) if (prekryv(rr, prekazky[j])) koliduje = true;
            }
            if (koliduje) { if (!p.lbl.classList.contains(TRIDA)) p.lbl.classList.add(TRIDA); zOff(p.l, 0); skryto++; }
            // značka s viditelným popiskem nad sousedy — jinak by její text ležel pod jejich ikonami
            else { if (p.lbl.classList.contains(TRIDA)) p.lbl.classList.remove(TRIDA); zOff(p.l, p.pr === 0 ? 2000 : 1000); umistene.push(rr); }
        }
        _posl = { n: vyrez.length, skryto: skryto };
    }

    function navaz() {
        if (_navazano) return;
        var map = g('map');
        if (!map || !map.on) { setTimeout(navaz, 800); return; }
        _navazano = true;
        map.on('moveend zoomend resize', prepocti);
        window.addEventListener('resize', prepocti);
        prepocti();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', navaz);
    else navaz();

    window.AGMapaPopisky = { prepocti: prepocti, ted: function () { proved(); return _posl; }, stav: function () { return _posl; } };
})();
