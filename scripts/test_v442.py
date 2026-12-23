# -*- coding: utf-8 -*-
u"""v442 — lehčí start: vlastníkovské moduly jen vlastníkovi, zrušená stará vektorová mapa.

  S1  index.html: pro-klice.js a prodej-konzole.js mají data-na-vyzadani; vektor-mapa.js pryč (i ze sw.js)
  S2  cela-obrazovka, track-ar, vyska-gps jsou odložené (ag/lazy), ne <script defer>
  B1  běžný uživatel: po doběhnutí odložené fronty se pro-klice/prodej-konzole/vektor-mapa NESTÁHLY
  B2  odložené moduly přesto naběhly (AGCelaObrazovka, AGTrackAR, AGVyska)
  V1  vlastník: Dílna klíčů Pro se dotáhne sama (AGProKlice) a položka „Klíče Pro" je v menu
  V2  vlastník: Lidé a prodej se otevře přes AGLazy.need (AGProdej)
  Z   bez chyb stránky
"""
import os
import sys
import asyncio

sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ag_boot import boot  # noqa: E402
import test_v329 as V  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9174)
VYSLEDKY = []
# příprava vlastníka převzatá z test_vlastnik.py (import by ten test spustil)
BOOT_OWNER = """
  localStorage.setItem('agTutProSeen','1');
  // vektorova mapa vypnuta (od v360 vychozi zapnuta) — test nema blokovanou sit, tahal by realna data
  localStorage.setItem('agMapaVektor_v1', JSON.stringify({ zap: false, styl: 'auto', url: '' })); localStorage.setItem('agMapaVektorMig_v1', '1');
  localStorage.setItem('agBrifinkAuto','0'); localStorage.setItem('agDomov_v1',JSON.stringify({auto:false}));
  localStorage.setItem('agVlastnik_v1','1');
  localStorage.setItem('agFbKey_v1','klic-na-zkousku');
  // ⚠⚠ PROFIL TU MUSI BYT. Do v283 samotny priznak `agVlastnik_v1` branu
  //   PRESKAKOVAL — vlastnik se tedy nikdy neprihlasoval a tenhle boot bez firmy
  //   stacil. Byla to dira a v283 ji zavrela: vlastnik ted prochazi branou jako
  //   kazdy jiny. Bez profilu proto test sedi na brane, appka pod ni nebezi a
  //   sekce B hlasi „brana se vlastnikovi UKAZUJE" — jenze to neni vada appky,
  //   jen neuplny boot. Prihlaseny stav se sklada stejne jako jinde v sade.
  (function () {
    var f = { enabled: true, firmName: 'Test', createdTs: Date.now(), autoLockMin: 0,
      users: [{ id: 'u1', name: 'Stepan', role: 'admin', salt: 'aa', pinHash: 'x', noPin: true }] };
    localStorage.setItem('agFirma_v1', JSON.stringify(f));
    localStorage.setItem('agFirmaSess_v1', JSON.stringify({ userId: 'u1', ts: Date.now() }));
    localStorage.setItem('agLockStart_v1', '0');
  })();
"""


def ok(jmeno, podminka, detail=''):
    VYSLEDKY.append(bool(podminka))
    print(('OK    ' if podminka else 'CHYBA ') + jmeno + ('' if podminka else '  -- ' + str(detail)[:500]))


def src(p):
    return open(os.path.join(ROOT, p), encoding='utf-8').read()


STAZENO = "() => performance.getEntriesByType('resource').map(e => e.name.split('/').pop().split('?')[0])"


async def spust(br, url, extra, chyby):
    ctx = await br.new_context(locale='cs-CZ', viewport={'width': 393, 'height': 852}, service_workers='block')
    page = await ctx.new_page()
    page.on('pageerror', lambda e: chyby.append(str(e)[:200]))
    await page.route('**/*', V.route_vse)
    await page.add_init_script(boot(tarif='pro') + "localStorage.setItem('agZemeUvod_v1','CZ');" + extra)
    await page.goto(url, wait_until='domcontentloaded', timeout=90000)
    await V.cekej(page, "document.body.classList.contains('app-started') && !!window.AGLazy", 60)
    await V.cekej(page, "!!window.AGCelaObrazovka && !!window.AGTrackAR && !!window.AGVyska", 40)
    await page.wait_for_timeout(4500)
    return ctx, page


async def hlavni(url):
    h = src('index.html')
    ok('S1 pro-klice a prodej-konzole na vyžádání, vektor-mapa pryč',
       'data-src="js/pro-klice.js" data-na-vyzadani' in h and 'data-src="js/prodej-konzole.js" data-na-vyzadani' in h
       and 'vektor-mapa.js' not in h and 'vektor-mapa.js' not in src('sw.js') and not os.path.exists(os.path.join(ROOT, 'js/vektor-mapa.js')))
    ok('S2 cela-obrazovka, track-ar, vyska-gps odložené',
       all(('data-src="js/%s.js"' % f) in h and ('<script defer src="js/%s.js"' % f) not in h for f in ('cela-obrazovka', 'track-ar', 'vyska-gps')))
    chyby = []
    async with async_playwright() as p:
        br = await p.chromium.launch()
        ctx, page = await spust(br, url, "localStorage.removeItem('agVlastnik_v1');", chyby)
        st = await page.evaluate(STAZENO)
        ok('B1 běžný uživatel nestáhl pro-klice, prodej-konzole ani vektor-mapa',
           not any(x in st for x in ('pro-klice.js', 'prodej-konzole.js', 'vektor-mapa.js')) and 'vlastnik.js' in st,
           [x for x in st if 'klice' in x or 'prodej' in x or 'vektor' in x])
        ok('B2 odložené moduly naběhly', await page.evaluate("() => !!(window.AGCelaObrazovka && window.AGTrackAR && window.AGVyska) && !window.AGProKlice"))
        await ctx.close()

        ctx, page = await spust(br, url, BOOT_OWNER, chyby)
        await V.cekej(page, "!!window.AGProKlice && !!document.getElementById('ag-pk-menu-btn')", 20)
        ok('V1 vlastník: Dílna klíčů Pro se dotáhla a je v menu', await page.evaluate("() => !!window.AGProKlice && !!document.getElementById('ag-pk-menu-btn')"))
        await page.evaluate("() => AGLazy.need('js/prodej-konzole.js', function () {})")
        await V.cekej(page, "!!window.AGProdej", 20)
        ok('V2 vlastník: Lidé a prodej přes AGLazy.need', await page.evaluate("() => !!window.AGProdej && typeof AGProdej.open === 'function'"))
        await ctx.close()
        await br.close()
    ok('Z bez chyb stránky', not chyby, chyby)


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
