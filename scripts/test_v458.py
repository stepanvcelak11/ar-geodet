# -*- coding: utf-8 -*-
u"""Regrese k v458 (1. 1. 2027): odkaz na bod od kolegy a hledání.

  O1  odkaz ?bod= funguje i v Základu: bod je v zakázce, je cílem navigace, adresa se vyčistí; bez odkazu se modul nenačte
  O2  odkaz přenese přesnou polohu (do 1 cm) a celý název i s čárkou, procentem a háčky; geo: také
  O3  kvůli odkazu se v Základu neobjeví schovaná tlačítka (Najít místo, Poslat odkaz)
  S1  souřadnice: mezery v tisících, popisky Y/X, prohozené X Y, světové strany, minuty s desetinami; text zůstane text
  L1  seznam bodů hledá bez ohledu na háčky
"""
import os
import sys
import asyncio

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import test_mapa_vektor as T  # noqa: E402
import test_v448 as V  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9580)
LA, LO = 50.0761234, 14.4387654
vysledky = []


def ok(jmeno, podminka, detail=''):
    vysledky.append(bool(podminka))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:900]), flush=True)


async def beh(url):
    from playwright.async_api import async_playwright
    chyby = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch()

        async def stranka(u, plna):
            ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, service_workers='block',
                                       geolocation={'latitude': T.LAT, 'longitude': T.LNG, 'accuracy': 4}, permissions=['geolocation'])
            p = await ctx.new_page()
            p.on('pageerror', lambda e: chyby.append(str(e)[:200]))
            await p.route('**/*', V.route_vse)
            await p.add_init_script(T.INIT + ("localStorage.setItem('agPlnaVerze_v1','1');" if plna else "localStorage.removeItem('agPlnaVerze_v1');") + "localStorage.setItem('agZemeUvod_v1','CZ');")
            await p.goto(u, wait_until='domcontentloaded', timeout=60000)
            await T.cekej(p, "document.body && document.body.classList.contains('app-started') && window.AGLazy", 60)
            return ctx, p

        async def hledani():
            ctx, p = await stranka(url, True)
            await p.evaluate("() => AGLazy.flush && AGLazy.flush()")
            await T.cekej(p, "window.AGHledat", 60)
            r = await p.evaluate("qs => qs.map(q => { const c = AGHledat.souradnice(q); return c && [c.lat, c.lng]; })",
                                 ['743012,45 1043120,10', '743 012,45 1 043 120,10', 'Y=743012.45; X=1043120.10', '1043120,10 743012,45', '-743012.45 -1043120.10'])
            ok('S1a S-JTSK: tisíce, popisky, prohozené, záporné = tentýž bod', all(x and abs(x[0] - 50.08626) < 1e-4 and abs(x[1] - 14.41865) < 1e-4 for x in r), r)
            r = await p.evaluate("qs => qs.map(q => { const c = AGHledat.souradnice(q); return c && [+c.lat.toFixed(4), +c.lng.toFixed(4)]; })",
                                 ['50.0755N, 14.4378E', '14.4378E 50.0755N', 'N 50°04.530 E 014°26.268', '50°4\'31.8"N 14°26\'16.1"E', 'S 33°52.128 E 151°12.558', '-33.8688 151.2093', '33.8688S 151.2093E', 'W 0°07.5 N 51°30'])
            cz, syd = [50.0755, 14.4378], [-33.8688, 151.2093]
            ok('S1b světové strany a minuty', r == [cz, cz, cz, cz, syd, syd, syd, [51.5, -0.125]], r)
            r = await p.evaluate("qs => qs.map(q => AGHledat.souradnice(q))", ['Hlavní 12, Praha 1', '4001', '110 00 Praha', 'Brno 602 00', '602123456'])
            ok('S1c adresa a číslo bodu nejsou souřadnice', r == [None] * 5, r)
            await p.evaluate("() => { addImportedPoints(['Žižkov 12', 'zizkov 13', 'Roh'].map((n, i) => ({ name: n, lat: 50.076 + i * 1e-4, lng: 14.438 }))); openManageModal(); }")
            o, radku = {}, "document.querySelectorAll('#manage-list .cp-item[data-mng-text]').length"
            await T.cekej(p, radku + " >= 4", 15)      # seznam se po vložení bodů staví znovu → počkat, až je celý a v klidu
            await p.wait_for_timeout(800)
            for q in ('zizkov', 'ŽIŽ', 'roh', 'xyz'):
                await p.locator('#mng-search').fill(q)
                await p.wait_for_timeout(150)
                o[q] = await p.evaluate("() => [...document.querySelectorAll('#manage-list .cp-item[data-mng-text]')].filter(e => e.style.display !== 'none').length")
            ok('L1 seznam hledá bez háčků', o == {'zizkov': 2, 'ŽIŽ': 2, 'roh': 1, 'xyz': 0}, o)
            u = await p.evaluate("([a, b]) => ['Roh, plot 5 %', 'Žluťoučký + 1 & #2'].map(n => AGHledat.odkaz(a, b, n))", [LA, LO])
            await ctx.close()
            u = [x[x.index('?') + 1:] for x in u] + ['geo=geo:%s,%s%%3Fq%%3D5%%2520%%2525' % (LA, LO)]
            cil = {}

            async def odkaz(i):
                ctx, p = await stranka(url + ('&' if '?' in url else '?') + u[i], False)
                await T.cekej(p, "typeof highlightedPointId !== 'undefined' && !!highlightedPointId", 40)
                cil[i] = await p.evaluate("() => { const b = persistentCustomPoints.find(x => x.id === highlightedPointId); return b && { n: b.name, la: b.lat, lo: b.lng, s: location.search, z: document.documentElement.classList.contains('ag-zaklad') }; }")
                if i == 0:
                    await p.evaluate("() => showDetails(persistentCustomPoints.find(x => x.id === highlightedPointId), 40)")
                    await p.wait_for_timeout(1200)
                    v = await p.evaluate("() => ['btn-hledat-misto', 'ag-kb-share'].map(i => { const e = document.getElementById(i); return !!e && getComputedStyle(e).display !== 'none'; })")
                    ok('O3 schovaná tlačítka zůstanou schovaná', v == [False, False], v)
                await ctx.close()

            async def bez():
                ctx, p = await stranka(url, False)
                await p.evaluate("() => AGLazy.flush && AGLazy.flush()")
                await p.wait_for_timeout(1500)
                cil['bez'] = await p.evaluate("() => !!window.AGHledat")
                await ctx.close()
            await asyncio.gather(odkaz(0), odkaz(1), odkaz(2), bez())
            ok('O1 odkaz v Základu: bod je cíl a adresa čistá; bez odkazu se modul nenačte', all(cil[i] and cil[i]['z'] and 'bod=' not in cil[i]['s'] and 'geo=' not in cil[i]['s'] for i in range(3)) and cil['bez'] is False, cil)
            ok('O2 poloha do 1 cm a celý název', [cil[i]['n'] for i in range(3)] == ['Roh, plot 5 %', 'Žluťoučký + 1 & #2', '5 %'] and all(abs(cil[i]['la'] - LA) < 1e-7 and abs(cil[i]['lo'] - LO) < 1e-7 for i in range(3)), cil)

        try:
            await hledani()
        except Exception as e:
            ok('běh proběhne', False, repr(e))
        ok('Z  žádná chyba stránky', not chyby, chyby)
        await br.close()


def main():
    srv, url = T.server(PORT)
    try:
        asyncio.run(beh(url))
    finally:
        srv.terminate()
    print('\n%d/%d OK' % (sum(vysledky), len(vysledky)))
    return 0 if vysledky and all(vysledky) else 1


if __name__ == '__main__':
    sys.exit(main())
