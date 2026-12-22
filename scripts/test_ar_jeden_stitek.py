# -*- coding: utf-8 -*-
u"""JEDEN ŠTÍTEK PŘI NAVIGACI V AR (22. 12. 2026).

Hlášení: „Při navigaci se mi zobrazují dvě tabulky a to nechci, ať se mi zobrazuje pouze jedna
jako dříve — tam, kde je ten bod." V kameře byla značka bodu (514 · 169,6 m) A ZÁROVEŇ štítek
na konci pásu šipek (#514 · 179,2 m · hledej v okruhu). Teď:

  S1  značka cíle v záběru → štítek na konci pásu (#ar-hud-info) je schovaný, šipky zůstávají
  S2  cíl mimo záběr (za zády / vedle) → štítek je vidět (kam a jak daleko)
  S3  po zrušení navigace se celý HUD schová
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

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9151)
VYSLEDKY = []
BOD = [{'id': 'cil_1', 'name': 'C-1', 'lat': V.LAT, 'lng': V.LNG + 40 / (111320.0 * math.cos(math.radians(V.LAT))), 'cat': 'CUSTOM', 'type': 'custom', 'hidden': False}]
KOMPAS = """(alpha) => new Promise(res => { let i = 0; const t = setInterval(() => { const ev = new Event('deviceorientationabsolute'); ev.alpha = alpha; ev.beta = 85; ev.gamma = 0; ev.absolute = true; window.dispatchEvent(ev); if (++i > 40) { clearInterval(t); res(); } }, 30); })"""
STAV = """() => { const p = arPoints.find(x => x.id === 'cil_1'); const r = p && p.element ? p.element.getBoundingClientRect() : null;
  const ov = document.getElementById('ar-overlay').getBoundingClientRect();
  const vidno = !!(p && p.element && p._opLast === '1' && r && r.width && r.left + r.width / 2 >= ov.left && r.left + r.width / 2 <= ov.right);
  return { hud: getComputedStyle(document.getElementById('ar-hud')).display, info: getComputedStyle(document.getElementById('ar-hud-info')).display, znacka: vidno }; }"""


def ok(jmeno, podminka, detail=''):
    VYSLEDKY.append(bool(podminka))
    print(('OK    ' if podminka else 'CHYBA ') + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


async def beh(url):
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'])
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, service_workers='block',
                                   geolocation={'latitude': V.LAT, 'longitude': V.LNG, 'accuracy': 3}, permissions=['geolocation', 'camera'])
        page = await ctx.new_page()
        chyby = []
        page.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        await page.route('**/*', V.route_vse)
        await page.add_init_script(boot(tarif='pro') + "try { if (window.DeviceOrientationEvent) delete DeviceOrientationEvent.requestPermission; } catch (e) {} localStorage.setItem('agZemeUvod_v1','CZ'); localStorage.setItem('agSlabsiTelefon_v1','off'); localStorage.setItem('agViewMode','both');"
                                   "localStorage.setItem('default_arCustomPoints12', %s);" % json.dumps(json.dumps(BOD)))
        await page.goto(url, wait_until='domcontentloaded', timeout=90000)
        await V.cekej(page, "document.body.classList.contains('app-started') && typeof userLat === 'number' && userLat && arPoints.some(x => x.id === 'cil_1')", 60)
        await page.evaluate("() => document.querySelectorAll('.ag-dlg-overlay.open .ag-dlg-btn:not(.ag-ok)').forEach(b => b.click())")
        # dělené zobrazení (v režimu Mapa se AR projekce nekreslí); kamera v headless nejede — vadí jen dialog
        await page.evaluate("() => { viewMode = 'both'; try { applyViewMode(); } catch (e) {} }")
        await page.wait_for_timeout(800)
        await page.evaluate("() => document.querySelectorAll('.ag-dlg-overlay.open .ag-dlg-btn').forEach(b => b.click())")
        await page.evaluate("() => { highlightedPointId = 'cil_1'; }")
        stavy = []
        await page.wait_for_timeout(1200)
        for hd in (0, 90, 180, 270):      # cíl leží na východě (90°); absolutní alpha = 360 − směr
            await page.evaluate(KOMPAS, (360 - hd) % 360)
            await page.wait_for_timeout(300)
            st = await page.evaluate(STAV)
            st['smer'] = hd
            stavy.append(st)
        vidno = [s for s in stavy if s['znacka']]
        mimo = [s for s in stavy if not s['znacka']]
        ok('S0 navigační HUD (šipky) běží ve všech směrech', all(s['hud'] != 'none' for s in stavy), stavy)
        ok('S1 značka cíle v záběru → štítek na konci šipek schovaný', vidno and all(s['info'] == 'none' for s in vidno), stavy)
        ok('S2 cíl mimo záběr → štítek je vidět', mimo and all(s['info'] != 'none' for s in mimo), stavy)
        await page.evaluate("() => { highlightedPointId = null; }")
        await page.evaluate(KOMPAS, 0)
        ok('S3 po zrušení navigace se HUD schová', await page.evaluate("() => getComputedStyle(document.getElementById('ar-hud')).display === 'none'"))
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
