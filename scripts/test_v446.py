# -*- coding: utf-8 -*-
u"""Regrese k v446 (24. 12. 2026): připomínky k osekané appce (Základ), druhé kolo.

Uživatel (snímek splitu s Doveď mě na bod 768): „Navigace v mapě nefunguje" — v Základu vedla k cíli
jen přímka, protože trasa podle terénu (js/trasa-terenem.js + js/hrany.js) byla schovaná.
A k Nastavení → Účet a aplikace: „ta část nastavení ať je viditelná jen pro vlastníka".

  T  NAVIGACE V MAPĚ (Základ, vlastní mapa z fixture)
     T1  moduly trasy a hran jsou v Základu načtené
     T2  Doveď mě na bod za budovou: trasa má ≥ 3 lomy a je delší než přímka; v mapě je čára trasy
  V  NASTAVENÍ → ÚČET A APLIKACE
     V1  vlastník: sekce „Vlastník aplikace" — konzole, schránka, správa aplikace, Klíče Pro, sdílet QR
         jsou v ní (pod nadpisem, ne v Účtu ani v Aplikaci)
     V2  běžný uživatel (i se zapomenutým klíčem v telefonu): ani nadpis, ani tlačítka vlastníka
  Z  bez chyb stránky
"""
import os
import sys
import json
import asyncio

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import test_mapa_vektor as T  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9290)
LAT, LNG = T.LAT, T.LNG
vysledky = []


def ok(jmeno, podminka, detail=''):
    vysledky.append((jmeno, bool(podminka), detail))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


async def route_vse(route, request):
    u = request.url
    try:
        if 'cuzk.cz/' in u or 'cuzk.gov.cz/' in u or 'openstreetmap' in u or 'workers.dev' in u or 'protomaps.github.io' in u or 'amazonaws.com' in u:
            return await route.abort()
    except Exception:
        pass
    try:
        await route.continue_()
    except Exception:
        pass


UCET = """() => { const tab = document.getElementById('tab-ucet'); const out = []; let sek = '';
    for (const e of tab.children) {
        const vid = e.getBoundingClientRect().height > 0 && getComputedStyle(e).display !== 'none' && !e.hidden;
        if (e.classList.contains('set-h')) { if (vid) sek = e.textContent.trim(); else sek = '(skrytý) ' + e.textContent.trim(); continue; }
        const bs = e.tagName === 'BUTTON' ? [e] : [...e.querySelectorAll('button')];
        bs.forEach(b => { const v = b.getBoundingClientRect().height > 0 && getComputedStyle(b).display !== 'none' && !b.hidden; if (v) out.push([sek, b.id, b.textContent.trim().slice(0, 40)]); });
    } return out; }"""
VL = ['agv-set-btn', 'ag-fb-inbox-btn', 'ag-sa-set-btn', 'set-mirror-ag-pk-menu-btn', 'set-sdilet-app']


async def otevri_ucet(page):
    await page.evaluate("() => openSettings()")
    await page.wait_for_timeout(800)
    await page.evaluate("() => switchTab('tab-ucet', document.querySelector('.set-cat[data-tab=\"tab-ucet\"]'))")
    await page.wait_for_timeout(1800)   # poradek srovnává se zpožděním
    return await page.evaluate(UCET)


async def beh(url):
    from playwright.async_api import async_playwright
    fixture = url.replace('/index.html', '/tests/fixtures/mapa-praha.pmtiles')
    async with async_playwright() as pw:
        br = await pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        chyby = []

        async def stranka(extra):
            ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True,
                                       geolocation={'latitude': LAT, 'longitude': LNG, 'accuracy': 3}, permissions=['geolocation'], service_workers='block')
            page = await ctx.new_page()
            page.on('pageerror', lambda e: chyby.append('pageerror: ' + str(e)[:200]))
            await page.route('**/*', route_vse)
            await page.add_init_script(T.INIT + "localStorage.removeItem('agPlnaVerze_v1');"   # ZÁKLAD
                                       + "localStorage.setItem('agMapaVektor_v1', JSON.stringify({zap:true, styl:'auto', url:%s}));" % json.dumps(fixture) + extra)
            await page.goto(url, wait_until='domcontentloaded', timeout=60000)
            await T.cekej(page, "document.body.classList.contains('app-started') && !!window.AGZaklad && AGZaklad.aktivni()", 60)
            return ctx, page

        # ---------------- T: navigace v mapě + V1 vlastník ----------------
        ctx, page = await stranka("localStorage.setItem('agVlastnik_v1','1'); localStorage.setItem('agFbKey_v1','klic-na-zkousku');")
        ok('T1 Základ: moduly trasy a hran načtené', await T.cekej(page, "window.AGTrasa && AGTrasa.prepocitej && window.AGHrany && window.AGMapaVektor && AGMapaVektor.stav() === 'zapnuto' && AGMapaVektor.mapa().isStyleLoaded()", 60),
           await page.evaluate("() => [typeof window.AGTrasa, typeof window.AGHrany, window.AGMapaVektor && AGMapaVektor.stav()]"))
        await page.evaluate("() => map.setView([%f, %f], 17, { animate: false })" % (LAT, LNG))
        await page.wait_for_timeout(2500)
        t2 = await page.evaluate("""() => { var me = { lat: %f, lng: %f };
            var b = AGHrany.budovyPolygony(me.lat, me.lng, 80).map(x => { var r = x.rings[0]; var cx = 0, cy = 0; r.forEach(q => { cx += q.lng; cy += q.lat; }); return { lat: cy / r.length, lng: cx / r.length, d: AGHrany.dist(me, { lat: cy / r.length, lng: cx / r.length }) }; }).filter(x => x.d > 15).sort((a, b) => a.d - b.d)[0];
            if (!b) return { chyba: 'žádná budova' };
            var m = AGHrany.mPerDeg(me.lat); var L = b.d; var ux = (b.lng - me.lng) * m.lng / L, uy = (b.lat - me.lat) * m.lat / L;
            var c = { lat: b.lat + uy * 30 / m.lat, lng: b.lng + ux * 30 / m.lng };
            var p = { id: 'cil-446', name: 'Cil', lat: c.lat, lng: c.lng, type: 'custom', cat: 'CUSTOM', hidden: false }; arPoints.push(p);
            showDetails(p, AGHrany.dist(me, c)); return { primka: AGHrany.dist(me, c) }; }""" % (LAT, LNG))
        await T.cekej(page, "!!document.querySelector('#ag-kb-acts [data-a=\"nav\"]')", 20)
        await page.wait_for_timeout(800)
        await page.evaluate("() => document.querySelector('#ag-kb-acts [data-a=\"nav\"]').click()")
        hotovo = await T.cekej(page, "highlightedPointId === 'cil-446' && AGTrasa.trasa() && AGTrasa.trasa().body.length >= 3", 25)
        t2b = await page.evaluate("""() => { var t = AGTrasa.trasa(); var car = 0; map.eachLayer(l => { if (l instanceof L.Polyline && !(l instanceof L.Polygon) && l.getLatLngs().length >= 3) car++; });
            return t ? { lomu: t.body.length, delka: t.delka, cil: highlightedPointId, car: car } : { cil: highlightedPointId, car: car }; }""")
        ok('T2 Doveď mě: trasa po terénu (≥ 3 lomy, delší než přímka) a čára v mapě',
           hotovo and t2.get('primka') and t2b.get('delka', 0) > t2['primka'] * 1.02 and t2b['car'] >= 1, [t2, t2b])
        await page.evaluate("() => { try { closeBottomSheet(); } catch (e) {} }")

        u = await otevri_ucet(page)
        sekce = {b: s for s, b, _ in u}
        ok('V1 vlastník: konzole, schránka, správa aplikace, Klíče Pro a sdílet QR v sekci „Vlastník aplikace"',
           all(sekce.get(i) == 'Vlastník aplikace' for i in VL if i != 'set-sdilet-app') and sekce.get('agv-set-btn') == 'Vlastník aplikace', u)
        await ctx.close()

        # ---------------- V2: běžný uživatel se zapomenutým klíčem ----------------
        ctx, page = await stranka("localStorage.removeItem('agVlastnik_v1'); localStorage.setItem('agFbKey_v1','klic-na-zkousku');")
        await page.wait_for_timeout(2500)
        u = await otevri_ucet(page)
        nadpis = await page.evaluate("() => [...document.querySelectorAll('#tab-ucet .set-h')].filter(h => /Vlastník aplikace/.test(h.textContent) && h.getBoundingClientRect().height > 0).length")
        ok('V2 běžný uživatel: žádné tlačítko vlastníka ani nadpis Vlastník aplikace', not any(b in VL for _, b, _ in u) and nadpis == 0, [u, nadpis])
        await ctx.close()

        ok('Z bez chyb stránky', not chyby, chyby[:5])
        await br.close()


def main():
    srv, url = T.server(PORT)
    if not srv:
        ok('server', False, 'test_server nenastartoval')
    else:
        try:
            asyncio.run(beh(url))
        finally:
            srv.terminate()
    n = sum(1 for _, p, _ in vysledky if p)
    print('\n%d/%d OK' % (n, len(vysledky)))
    for j, p, d in vysledky:
        if not p:
            print('  CHYBA', j, str(d)[:300])
    sys.exit(0 if n == len(vysledky) else 1)


if __name__ == '__main__':
    main()
