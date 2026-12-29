# -*- coding: utf-8 -*-
u"""Regrese k v448 (25. 12. 2026): Můj pozemek, hranice v kameře, geodet, cesta nováčka (js/muj-pozemek.js).

  P  P1  nový člověk vidí v mapě „Kde je můj pozemek?"; jde schovat
     P2  adresa → parcela; klepnutí do mapy přidá sousední, další klepnutí ji zase ubere
     P3  rohy jen na vnějším obvodu (společná hrana a lom v přímce nejsou roh)
     P4  „Doveď mě na nejbližší roh" založí bod a nastaví cíl; podruhé se nezdvojí
     P5  „12/3 Lhota" hledá parcelu, „Lhota 12" adresu
     P6  výběr přežije nové spuštění
  K  K1  Vrstvy: „Hranice v kameře" jedním klepnutím stáhne parcely a přepne do kamery; čáry jsou v obraze
     K2  „Ukázat hranici v kameře" kreslí můj obvod silně
     K3  v Základu není u katastru ani u hranic zámek Pro
  G  zadání pro geodeta: parcely, katastr, výměra, počet rohů
  C  cesta nováčka: start a hranice se započtou jednou; starší telefon se nepočítá
  R  čitelnost karty: písmo ≥ 13 px, tlačítka ≥ 40 px (v449: menší, uživatel nechtěl zvětšené ovládání)
  Z  bez chyb stránky
"""
import json
import os
import re
import sys
import asyncio
from urllib.parse import unquote

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import test_mapa_vektor as T  # noqa: E402
from test_v448 import UA_A, route_vse, JS  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9296)
SNIMKY = next((a for a in sys.argv[1:] if a.startswith('/')), None)
LAT, LNG = 50.0755, 14.4378
D, S = 0.0002, 0.0003          # ~22 × 21 m
vysledky = []


def ok(jmeno, podminka, detail=''):
    vysledky.append((jmeno, bool(podminka), detail))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


def ctverec(la, lo, navic=False):
    r = [[lo, la], [lo + S, la], [lo + S, la + D], [lo, la + D], [lo, la]]
    if navic:
        r.insert(1, [lo + S / 2, la])   # lom na přímce
    return r


A = {'attributes': {'id': 11, 'cisloparcely': '12/3', 'druhcislovanikod': 2, 'vymeraparcely': 470, 'katastralniuzemi': 123456, 'zdroj': 1}, 'geometry': {'rings': [ctverec(LAT - D / 2, LNG - S / 2, True)]}}
B = {'attributes': {'id': 12, 'cisloparcely': '45', 'druhcislovanikod': 1, 'vymeraparcely': 480, 'katastralniuzemi': 123456, 'zdroj': 1}, 'geometry': {'rings': [ctverec(LAT - D / 2, LNG + S / 2)]}}
dotazy = []


async def cesta(route):
    u = unquote(route.request.url)
    if 'photon.komoot.io' in u:
        dotazy.append('photon')
        await route.fulfill(json={'features': [{'geometry': {'coordinates': [LNG, LAT]}, 'properties': {'street': 'Lhota', 'housenumber': '12', 'city': 'Lhota', 'countrycode': 'CZ'}}]}, headers={'access-control-allow-origin': '*'})
        return
    m = re.search(r'MapServer/(\d+)/query', u)
    if 'RUIAN' in u and m:
        v = int(m.group(1))
        f = []
        if v == 7:
            f = [{'attributes': {'kod': 123456, 'nazev': 'Lhota'}}]
        elif v == 5 and 'cisloparcely=' in u:
            dotazy.append('parcela')
            f = [A]
        elif v == 5:
            x = re.search(r'"x":([\d.]+)', u)
            f = [A, B] if not x else ([A] if float(x.group(1)) < LNG + S / 2 else [B])
        await route.fulfill(body=json.dumps({'features': f}), content_type='application/json', headers={'access-control-allow-origin': '*'})
        return
    await route_vse(route, route.request)


START = """window.__AG_VYDANI = 'zaklad'; localStorage.setItem('arCompassCalibShown','1'); localStorage.setItem('agCookie','1');"""
CEKEJ = "typeof appStarted !== 'undefined' && appStarted && window.AGPozemek && window.AGParcelaKlik && window.AGParcely && userLat && window.AGMrizka"


async def beh(url):
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        br = await pw.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
        chyby = []
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, user_agent=UA_A, has_touch=True, is_mobile=True, service_workers='block',
                                   geolocation={'latitude': LAT, 'longitude': LNG, 'accuracy': 4}, permissions=['geolocation', 'camera', 'accelerometer', 'gyroscope', 'magnetometer', 'clipboard-read', 'clipboard-write'])
        ctx.set_default_timeout(8000)
        page = await ctx.new_page()
        page.on('pageerror', lambda e: chyby.append('pageerror: ' + str(e)[:200]))
        await page.route('**/*', cesta)
        await page.add_init_script(START)
        await page.goto(url, wait_until='domcontentloaded', timeout=25000)
        await page.locator('#agg-look').click()
        await page.wait_for_function(CEKEJ, timeout=30000)
        await page.locator('#ag-mp-cip').wait_for(timeout=8000)
        tx = await page.inner_text('#ag-mp-cip')
        if SNIMKY:
            await page.screenshot(path=SNIMKY + '/p1.png')
        await page.locator('#ag-mp-cip button').first.click()
        ok('P1 v mape je nabidka „Kde je muj pozemek?"', u'Kde je můj pozemek?' in tx and await page.locator('#ag-mp input').count() == 1, tx)

        await page.fill('#ag-mp input', 'Lhota 12')
        await page.locator('#ag-mp form button').click()
        await page.locator('#ag-mp .v').first.click()
        await page.wait_for_function("AGPozemek.parcely().length === 1")
        t1 = await page.inner_text('#ag-mp')
        await page.evaluate("map.fire('click', { latlng: L.latLng(%f, %f) })" % (LAT, LNG + S))
        await page.wait_for_function("AGPozemek.parcely().length === 2")
        t2 = await page.inner_text('#ag-mp')
        if SNIMKY:
            await page.wait_for_timeout(700)
            await page.screenshot(path=SNIMKY + '/p2.png')
        r2 = await page.evaluate("AGPozemek.rohy().length")
        zad = await page.evaluate("AGPozemek.zadani()")
        await page.evaluate("map.fire('click', { latlng: L.latLng(%f, %f) })" % (LAT, LNG + S))
        await page.wait_for_function("AGPozemek.parcely().length === 1")
        r1 = await page.evaluate("AGPozemek.rohy().length")
        ok('P2 adresa najde parcelu, klepnuti prida sousedni a zase ubere', 'Parcela 12/3' in t1 and '470' in t1 and 'Parcely 12/3, st. 45' in t2 and '950' in t2, [t1, t2])
        ok('P3 rohy jen na obvodu: jedna parcela 4, dve vedle sebe 4', r1 == 4 and r2 == 4, [r1, r2])
        ok('G zadani pro geodeta', all(x in zad for x in ('12/3, st. 45', 'Lhota (123456)', '950', u'rohů: 4')), zad)

        cit = await page.evaluate("""() => [...document.querySelectorAll('#ag-mp *')].filter(e => e.offsetWidth).map(e => { const c = getComputedStyle(e), r = e.getBoundingClientRect();
            const tx = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); return [e.tagName, tx ? parseFloat(c.fontSize) : 99, e.tagName === 'BUTTON' ? Math.min(r.width, r.height) : 99]; }).filter(x => x[1] < 13 || x[2] < 40)""")
        ok('R citelnost karty', not cit, cit)
        await page.locator('#ag-mp [data-a="geodet"]').click()
        g = await page.inner_text('#ag-mp')
        if SNIMKY:
            await page.screenshot(path=SNIMKY + '/p3.png')
        await page.locator('#ag-mp [data-a="posli"]').click()
        await page.wait_for_timeout(300)
        sch = await page.evaluate("navigator.clipboard.readText().catch(() => '')")
        ok('G zadani se posle nebo zkopiruje', u'vytyčit hranici' in g and (u'12/3' in sch), sch)
        await page.locator('#ag-mp [data-a="zpet"]').click()

        await page.locator('#ag-mp [data-a="roh"]').click()
        d = await page.evaluate("""() => { const p = arPoints.find(q => q.id === highlightedPointId), n = persistentCustomPoints.length; return { jm: p && p.name, n, or: p && p.prov && p.prov.origin, ot: !!document.getElementById('ag-mp') }; }""")
        n2 = await page.evaluate("""async () => { AGPozemek.otevri(); document.querySelector('#ag-mp [data-a="roh"]').click(); return [persistentCustomPoints.length, !!highlightedPointId]; }""")
        ok('P4 doved me na roh: bod zalozen, cil nastaven, podruhe se nezdvoji', d['jm'] and d['jm'].startswith('Roh ') and d['n'] == 1 and d['or'] == 'katastr' and not d['ot'] and n2 == [1, True], [d, n2])

        dotazy.clear()
        c = await page.evaluate("[AGPozemek.cisloParcely('12/3 Lhota'), AGPozemek.cisloParcely('st. 45, k. ú. Horní Lhota'), AGPozemek.cisloParcely('Lhota 12'), AGPozemek.cisloParcely('Lhota')]")
        await page.evaluate("AGPozemek.otevri('hledat')")
        await page.fill('#ag-mp input', '12/3 Lhota')
        await page.locator('#ag-mp form button').click()
        await page.locator('#ag-mp .v').first.wait_for()
        v = await page.inner_text('#ag-mp .v')
        ok('P5 cislo parcely vs. adresa', c[0] == {'st': False, 'cislo': '12/3', 'ku': 'Lhota'} and c[1] == {'st': True, 'cislo': '45', 'ku': u'Horní Lhota'} and c[2] is None and c[3] is None and dotazy == ['parcela'] and 'Lhota' in v, [c, dotazy, v])
        await page.locator('#ag-mp .v').first.click()
        await page.wait_for_function("AGPozemek.parcely().length === 1")

        # telefon míří na severovýchod a trochu k zemi (událost z kompasu Androidu)
        await page.evaluate(JS + "; 1")
        await page.evaluate("window.setInterval(() => __ev('deviceorientationabsolute', { alpha: 315, beta: 65, gamma: 0, absolute: true }, null, 1), 60)")
        await page.locator('#ag-mp [data-a="kamera"]').click()
        await page.wait_for_timeout(1500)
        k2 = await page.evaluate("({ v: viewMode, n: document.querySelectorAll('#ar-overlay svg line.moje').length, h: currentHeading })")
        if SNIMKY:
            await page.screenshot(path=SNIMKY + '/p4.png')
        ok('K2 muj obvod v kamere', k2['v'] == 'ar' and k2['n'] >= 1, k2)

        await page.evaluate("AGParcely.ar(false); viewMode = 'map'; applyViewMode();")
        await page.evaluate("document.getElementById('map-controls').classList.add('expanded'); document.querySelector('#ms-tabs [data-ms-tab=\"vrstvy\"]').click()")
        await page.wait_for_timeout(400)
        zam = await page.evaluate("""['btn-katastr','ms-pozemek','ms-hranice'].map(i => { const e = document.getElementById(i); return [i, e.offsetHeight >= 44, !!e.querySelector('.ms-lock, .ag-pro-zamek, [class*="lock"]') || /ms-pro|locked/.test(e.className)]; }).concat([['ms-parcely', document.getElementById('ms-parcely').offsetHeight === 0, false]])""")
        if SNIMKY:
            await page.screenshot(path=SNIMKY + '/p5.png')
        await page.locator('#ms-hranice').click()
        await page.wait_for_function("viewMode === 'ar' && AGParcely.seznam().length === 2")
        await page.wait_for_timeout(700)
        k1 = await page.evaluate("document.querySelectorAll('#ar-overlay svg line:not(.moje)').length")
        ok('K1 hranice v kamere jednim klepnutim', k1 >= 2, k1)
        ok('K3 katastr a hranice bez zamku', all(z[1] and not z[2] for z in zam), zam)

        await page.wait_for_timeout(5500)
        po = await page.evaluate("({ p: AGHlaseni.pocty(), c: JSON.parse(localStorage.getItem('agCesta_v1')) })")
        await page.reload(wait_until='domcontentloaded')
        await page.wait_for_function(CEKEJ, timeout=30000)
        await page.wait_for_function("AGPozemek.parcely().length === 1", timeout=8000)
        ok('P6 vyber prezije nove spusteni', True)
        await page.wait_for_timeout(5500)
        p2 = await page.evaluate("AGHlaseni.pocty()")
        await page.evaluate("localStorage.removeItem('agCesta_v1'); localStorage.removeItem('agHlaseniNastroje_v1')")
        await page.reload(wait_until='domcontentloaded')
        await page.wait_for_function(CEKEJ + " && window.AGHlaseni", timeout=30000)
        await page.wait_for_timeout(5500)
        p3 = await page.evaluate("AGHlaseni.pocty()")
        ok('C cesta novacka: start a hranice jednou, starsi telefon nic', po['p'].get('z:f1-start') == 1 and po['p'].get('z:f2-hranice') == 1 and p2.get('z:f1-start') == 1 and p2.get('z:f2-hranice') == 1
           and 'z:f1-start' not in p3 and 'z:f2-hranice' not in p3, [po, p2, p3])
        ok('Z bez chyb stranky', not chyby, chyby[:5])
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
    spatne = [v for v in vysledky if not v[1]]
    print('%d/%d OK' % (len(vysledky) - len(spatne), len(vysledky)))
    return 1 if spatne else 0


if __name__ == '__main__':
    sys.exit(main())
