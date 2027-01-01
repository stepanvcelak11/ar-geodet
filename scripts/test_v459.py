# -*- coding: utf-8 -*-
u"""Regrese k v459 (1. 1. 2027): odkaz na bod se nesmí ztratit cestou do appky.

  P1  kdo má Pro, toho appka při startu přepne na ./pro/ — odkaz na bod i zkratka z plochy jdou s ním (dřív se zahodily)
  P2  odkaz vytvořený v Pro vede na kořen appky, ne na /pro/ (kolega Pro mít nemusí)
  O1  stránka se obnoví dřív, než se odkaz vyřídí (nová verze při startu) → bod se uloží i tak, a jen jednou
  O2  prošlý nevyřízený odkaz se nepoužije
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

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9590)
ODKAZ = 'bod=50.0761234,14.4387654,Roh%2C%20plot%205%20%25'
START = "document.body && document.body.classList.contains('app-started') && window.AGLazy"
vysledky = []


def ok(jmeno, podminka, detail=''):
    vysledky.append(bool(podminka))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:900]), flush=True)


async def beh(url):
    from playwright.async_api import async_playwright
    chyby = []
    koren = url.split('/index.html')[0]
    sp = '&' if '?' in url else '?'
    async with async_playwright() as pw:
        br = await pw.chromium.launch()

        async def stranka(extra=''):
            ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, service_workers='block',
                                       geolocation={'latitude': T.LAT, 'longitude': T.LNG, 'accuracy': 4}, permissions=['geolocation'])
            p = await ctx.new_page()
            p.on('pageerror', lambda e: chyby.append(str(e)[:200]))
            await p.route('**/*', V.route_vse)
            # INIT jen napoprvé, ať obnova stránky nesmaže uložené body
            await p.add_init_script("if (location.pathname.indexOf('/pro') < 0 && !sessionStorage.__x) { sessionStorage.__x = 1;" + T.INIT
                                    + "localStorage.removeItem('agPlnaVerze_v1');localStorage.setItem('agZemeUvod_v1','CZ'); }" + extra)
            return ctx, p

        async def prechod():
            videl = []
            for q in (ODKAZ, 'zkratka=novy-bod'):
                ctx, p = await stranka("Object.defineProperty(window, '__AG_VYDANI', { value: 'zaklad', writable: false });")

                async def pro(route):
                    videl.append(route.request.url)
                    await route.fulfill(status=200, content_type='text/html', body='<p>pro</p>')
                await p.route(lambda u: u.startswith(koren + '/pro/'), pro)
                await p.goto(url + sp + q, wait_until='domcontentloaded', timeout=60000)
                n = len(videl)
                for _ in range(100):
                    if len(videl) > n or (videl and q in videl[-1]):
                        break
                    await p.wait_for_timeout(300)
                await ctx.close()
            ok('P1 přechod na ./pro/ předá odkaz na bod i zkratku', len(videl) == 2 and ODKAZ in videl[0] and 'zkratka=novy-bod' in videl[1], videl)

        async def obnova():
            ctx, p = await stranka()
            await p.goto(url + sp + ODKAZ, wait_until='domcontentloaded', timeout=60000)
            # modul odkaz z adresy přečetl; stránka se obnoví dřív, než ho stihl vyřídit
            await T.cekej(p, "location.search.indexOf('bod=') < 0 && window.AGHledat", 60)
            pred = await p.evaluate("() => { const n = persistentCustomPoints.filter(x => x.name === 'Roh, plot 5 %').length, c = sessionStorage.getItem('agOdkazBod_v1'); location.reload(); return [n, !!c]; }")
            await p.wait_for_timeout(500)
            await T.cekej(p, START, 60)
            await T.cekej(p, "typeof highlightedPointId !== 'undefined' && !!highlightedPointId", 40)
            a = await p.evaluate("() => [persistentCustomPoints.filter(x => x.name === 'Roh, plot 5 %').length, sessionStorage.getItem('agOdkazBod_v1')]")
            await p.wait_for_timeout(700)
            await p.evaluate("() => sessionStorage.setItem('agOdkazBod_v1', JSON.stringify({ lat: 50.07, lng: 14.43, nazev: 'STARY', t: Date.now() - 3600000 }))")
            await p.reload(wait_until='domcontentloaded')
            await T.cekej(p, START + " && window.AGHledat", 60)
            await p.wait_for_timeout(3500)
            b = await p.evaluate("() => [persistentCustomPoints.map(x => x.name), sessionStorage.getItem('agOdkazBod_v1')]")
            ok('O1 obnova stránky odkaz neztratí a bod je jen jednou', pred == [0, True] and a == [1, None] and b[0].count('Roh, plot 5 %') == 1, [pred, a, b])
            ok('O2 hodinu starý nevyřízený odkaz se nepoužije', 'STARY' not in b[0] and b[1] is None, b)
            u = await p.evaluate("() => { const r = []; for (const c of ['/x/pro/', '/x/pro/index.html', '/x/', '/pro-body/']) { history.replaceState(null, '', c); r.push(new URL(AGHledat.odkaz(50.5, 14.5, 'A')).pathname); } return r; }")
            ok('P2 odkaz z Pro vede na kořen appky', u == ['/x/', '/x/', '/x/', '/pro-body/'], u)
            await ctx.close()

        async def jedna(f):
            try:
                await f()
            except Exception as e:
                ok(f.__name__ + ' proběhne', False, repr(e))
        await asyncio.gather(jedna(prechod), jedna(obnova))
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
