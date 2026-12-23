# -*- coding: utf-8 -*-
u"""POPISKY BODŮ V MAPĚ BEZ PŘEKRYVU (23. 12. 2026).

Hodnocení appky: v mapě se popisky překrývaly (A-104 přes A-103) a lezly pod boční
sloupec tlačítek. Teď js/mapa-popisky.js schová text popisku, který by překážel.
  P1  hustý shluk bodů: žádné dva VIDITELNÉ popisky se nepřekrývají, část je schovaná
  P2  žádný viditelný popisek neleží pod bočním sloupcem tlačítek (#dock)
  P3  značky (ikony) zůstávají všechny — mizí jen text
  P4  navigovaný bod má popisek vždy, i uprostřed shluku
  P5  po přiblížení se schovaných popisků ubude
  Z   bez chyb stránky
"""
import os
import sys
import json
import math
import asyncio

sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ag_boot import boot  # noqa: E402
import test_v329 as V  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9153)
VYSLEDKY = []
KL = 111320.0 * math.cos(math.radians(V.LAT))


def body():
    out = []
    # shluk 5 × 5 bodů po 2,5 m a řada bodů vpravo (pod bočním sloupcem)
    for i in range(5):
        for j in range(5):
            out.append({'id': 'b%d%d' % (i, j), 'name': 'A-1%d%d' % (i, j), 'lat': V.LAT + (i - 2) * 2.5 / 111320.0,
                        'lng': V.LNG + (j - 2) * 2.5 / KL, 'cat': 'CUSTOM', 'type': 'custom', 'hidden': False})
    for i in range(8):
        out.append({'id': 'r%d' % i, 'name': 'R-%d' % i, 'lat': V.LAT + (i - 4) * 9 / 111320.0, 'lng': V.LNG + 72 / KL,
                    'cat': 'CUSTOM', 'type': 'custom', 'hidden': False})
    return out


STAV = r"""() => {
  const els = [...document.querySelectorAll('#map .map-label-text')];
  const vid = els.filter(e => getComputedStyle(e).visibility !== 'hidden').map(e => ({ t: e.textContent, r: e.getBoundingClientRect() }));
  let kolize = [];
  for (let i = 0; i < vid.length; i++) for (let j = i + 1; j < vid.length; j++) {
    const a = vid[i].r, b = vid[j].r;
    if (a.left < b.right - 1 && a.right - 1 > b.left && a.top < b.bottom - 1 && a.bottom - 1 > b.top) kolize.push(vid[i].t + '×' + vid[j].t);
  }
  const dock = [...document.querySelectorAll('#dock .dock-btn')].map(b => b.getBoundingClientRect()).filter(r => r.width);
  const podDockem = vid.filter(v => dock.some(d => v.r.left < d.right && v.r.right > d.left && v.r.top < d.bottom && v.r.bottom > d.top)).map(v => v.t);
  return { n: els.length, vid: vid.length, skryto: els.length - vid.length, kolize: kolize.slice(0, 5), podDockem: podDockem,
           ikony: document.querySelectorAll('#map .custom-map-marker').length, texty: vid.map(v => v.t) };
}"""


def ok(jmeno, podminka, detail=''):
    VYSLEDKY.append(bool(podminka))
    print(('OK    ' if podminka else 'CHYBA ') + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


async def beh(url):
    async with async_playwright() as p:
        br = await p.chromium.launch()
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, service_workers='block',
                                   geolocation={'latitude': V.LAT, 'longitude': V.LNG, 'accuracy': 3}, permissions=['geolocation'])
        page = await ctx.new_page()
        chyby = []
        page.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        await page.route('**/*', V.route_vse)
        await page.add_init_script(boot(tarif='pro') + "localStorage.setItem('agZemeUvod_v1','CZ'); localStorage.setItem('agSlabsiTelefon_v1','off'); localStorage.setItem('agViewMode','map');"
                                   "localStorage.setItem('default_arCustomPoints12', %s);" % json.dumps(json.dumps(body())))
        await page.goto(url, wait_until='domcontentloaded', timeout=90000)
        await V.cekej(page, "document.body.classList.contains('app-started') && typeof userLat === 'number' && userLat && arPoints.length >= 33", 60)
        await page.evaluate("() => document.querySelectorAll('.ag-dlg-overlay.open .ag-dlg-btn:not(.ag-ok)').forEach(b => b.click())")
        ok('P0 modul načtený', await V.cekej(page, "!!window.AGMapaPopisky", 40))
        await page.evaluate("() => { map.setView([%f, %f], 19, { animate: false }); drawAllMarkersOnMap(); }" % (V.LAT, V.LNG))
        await page.wait_for_timeout(2500)
        await page.evaluate("() => AGMapaPopisky.ted()")
        s = await page.evaluate(STAV)
        ok('P1 žádné dva viditelné popisky se nepřekrývají a část je schovaná', s['n'] >= 25 and not s['kolize'] and s['skryto'] > 0, s)
        ok('P2 žádný viditelný popisek pod bočním sloupcem', not s['podDockem'], s['podDockem'])
        ok('P3 značky zůstaly všechny', s['ikony'] >= 33, s['ikony'])
        await page.evaluate("() => { highlightedPointId = 'b22'; AGMapaPopisky.ted(); }")
        s4 = await page.evaluate(STAV)
        ok('P4 navigovaný bod (A-122 uprostřed shluku) má popisek', 'A-122' in s4['texty'], s4['texty'])
        await page.evaluate("() => { highlightedPointId = null; map.setView([%f, %f], 21, { animate: false }); }" % (V.LAT, V.LNG))
        await page.wait_for_timeout(1500)
        await page.evaluate("() => AGMapaPopisky.ted()")
        s5 = await page.evaluate(STAV)
        ok('P5 po přiblížení méně schovaných', s5['n'] and (s5['skryto'] / float(s5['n'])) < (s['skryto'] / float(s['n'])), (s['skryto'], s['n'], s5['skryto'], s5['n']))
        if os.environ.get('SHOT'):
            await page.evaluate("() => { map.setView([%f, %f], 19, { animate: false }); }" % (V.LAT, V.LNG))
            await page.wait_for_timeout(1200)
            await page.screenshot(path=os.environ['SHOT'])
        ok('Z bez chyb stránky', not chyby, chyby[:5])
        await br.close()


def main():
    srv, url = V.server(PORT)
    if not srv:
        print('CHYBA server nenastartoval'); sys.exit(1)
    try:
        asyncio.run(beh(url))
    finally:
        srv.terminate()
    n = len(VYSLEDKY); d = sum(VYSLEDKY)
    print('\n%d/%d OK' % (d, n))
    sys.exit(0 if d == n else 1)


if __name__ == '__main__':
    main()
