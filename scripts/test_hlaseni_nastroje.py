# -*- coding: utf-8 -*-
u"""HLÁŠENÍ PROVOZU — POČTY OTEVŘENÝCH NÁSTROJŮ (v440, worker v34).

Vlastník chce vědět, co lidi v appce používají — i ti bez účtu a bez firmy. Hlášení
provozu (js/hlaseni-provozu.js) teď nese i { klíč nástroje: kolikrát } od minula.

  N1  otevření odloženého nástroje se započítá (AGLazyTools.open)
  N2  klepnutí na dlaždici + otevření téhož nástroje = jedno otevření
  N3  hlášení pošle počty v poli `nastroje`, jen klíče a čísla
  N4  po úspěšném odeslání se odeslané počty vynulují
  N5  když server neodpoví, počty zůstanou na příště
  N6  vypnuté hlášení nic nepočítá a nic neposílá
  Z   bez chyb stránky
"""
import os
import sys
import json
import asyncio

sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ag_boot import boot  # noqa: E402
import test_v329 as V  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9171)
VYSLEDKY = []


def ok(jmeno, podminka, detail=''):
    VYSLEDKY.append(bool(podminka))
    print(('OK    ' if podminka else 'CHYBA ') + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


async def hlavni(url):
    async with async_playwright() as p:
        br = await p.chromium.launch()
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 393, 'height': 852}, service_workers='block',
                                   geolocation={'latitude': V.LAT, 'longitude': V.LNG, 'accuracy': 4}, permissions=['geolocation'])
        page = await ctx.new_page()
        chyby = []
        page.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        hl = []
        stav = {'ok': True}

        async def route(r, q):
            if q.url.endswith('/alive') and q.method == 'POST':
                hl.append(json.loads(q.post_data or '{}'))
                if not stav['ok']:
                    return await r.fulfill(status=503, body='', headers={'Access-Control-Allow-Origin': '*'})
                return await r.fulfill(status=200, content_type='application/json', body='{"ok":true}', headers={'Access-Control-Allow-Origin': '*'})
            if 'api.open-meteo.com' in q.url:
                return await r.fulfill(status=503, body='')
            return await V.route_vse(r, q)
        await page.route('**/*', route)
        # hlášení dnes už proběhlo → start nic nepošle, test si ho vynutí sám
        await page.add_init_script(boot(tarif='pro') + "localStorage.setItem('agZemeUvod_v1','CZ'); localStorage.setItem('agDomov_v1', JSON.stringify({auto:false})); localStorage.setItem('agHlaseniTest_v1', '1'); localStorage.setItem('agHlaseniDen_v1', new Date().toISOString().slice(0,10));")
        await page.goto(url, wait_until='domcontentloaded', timeout=90000)
        await V.cekej(page, "document.body.classList.contains('app-started') && !!window.AGHlaseni && !!window.AGLazyTools", 60)
        await page.evaluate("() => localStorage.removeItem('agHlaseniNastroje_v1')")

        await page.evaluate("() => AGLazyTools.open('pocasi')")
        await page.wait_for_timeout(600)
        p1 = await page.evaluate("() => AGHlaseni.pocty()")
        ok('N1 otevření odloženého nástroje se započítá', p1.get('pocasi') == 1, p1)
        await page.evaluate("() => { document.querySelectorAll('.modal').forEach(m => { if (m.style.display === 'flex') m.style.display = 'none'; }); const c = document.getElementById('ag-wx-card'); if (c) c.remove(); }")

        # dlaždice + otevření téhož = jednou (dlaždice s data-tool vložená do stránky)
        await page.evaluate("""() => {
            const d = document.createElement('div'); d.className = 'tool-tile'; d.setAttribute('data-tool', 'vzorce');
            d.textContent = 'x'; d.style.cssText = 'position:fixed;left:0;top:0;width:40px;height:40px;z-index:99999';
            d.addEventListener('click', () => AGHlaseni.nastroj('vzorce'));
            document.body.appendChild(d); d.click(); d.remove();
        }""")
        p2 = await page.evaluate("() => AGHlaseni.pocty()")
        ok('N2 dlaždice + otevření téhož = jedno otevření', p2.get('vzorce') == 1, p2)

        hl.clear()
        await page.evaluate("() => AGHlaseni.nahlas(true)")
        for _ in range(30):
            if hl:
                break
            await page.wait_for_timeout(200)
        h = hl[0] if hl else {}
        n = h.get('nastroje') or {}
        ok('N3 hlášení nese počty nástrojů, jen klíče a čísla',
           n.get('pocasi') == 1 and n.get('vzorce') == 1 and all(isinstance(v, int) for v in n.values()) and set(h.keys()) <= {'dev', 'ver', 'tarif', 'lang', 'os', 'ucet', 'nastroje'}, h)
        await page.wait_for_timeout(500)
        p3 = await page.evaluate("() => AGHlaseni.pocty()")
        ok('N4 po úspěšném odeslání se počty vynulují', p3 == {}, p3)

        stav['ok'] = False
        await page.evaluate("() => { AGHlaseni.nastroj('katastr'); }")
        hl.clear()
        await page.evaluate("() => AGHlaseni.nahlas(true)")
        for _ in range(30):
            if hl:
                break
            await page.wait_for_timeout(200)
        await page.wait_for_timeout(500)
        p4 = await page.evaluate("() => AGHlaseni.pocty()")
        ok('N5 bez odpovědi serveru počty zůstanou na příště', len(hl) == 1 and p4.get('katastr') == 1, [hl, p4])

        await page.evaluate("() => { localStorage.setItem('agHlaseni_v1', '0'); localStorage.removeItem('agHlaseniNastroje_v1'); AGHlaseni.nastroj('vytycovani'); }")
        hl.clear()
        await page.evaluate("() => AGHlaseni.nahlas(true)")
        await page.wait_for_timeout(1200)
        p5 = await page.evaluate("() => AGHlaseni.pocty()")
        ok('N6 vypnuté hlášení nic nepočítá ani neposílá', not hl and p5 == {}, [hl, p5])

        ok('Z bez chyb stránky', not chyby, chyby)
        await br.close()


def main():
    srv, url = V.server(PORT)
    if not srv:
        print('CHYBA server nenastartoval'); sys.exit(1)
    try:
        asyncio.run(hlavni(url))
    finally:
        srv.terminate()
    n = len(VYSLEDKY); d = sum(VYSLEDKY)
    print('\n%d/%d OK' % (d, n))
    sys.exit(0 if d == n else 1)


if __name__ == '__main__':
    main()
