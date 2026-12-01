# -*- coding: utf-8 -*-
u"""VÝŠKA Z TERÉNNÍHO MODELU V JEDNODUCHÉM REŽIMU (1. 12. 2026).

Otázka: „tahá appka výšky z DMR? Bude to přesnější jak GPS v mobilu." Plná appka ano (okno
Vložit bod, js/vyska-gps.js), jednoduchý režim ukládal jen výšku z GPS (±1,5–4 m).

  V1  GPS výška blízko terénu → uloží se výška z terénu (DMR 5G), prov.z = 'dmr', panel to řekne
  V2  „Vrátit výšku z GPS" → uloží se GPS
  V3  velký rozdíl (násep) → zůstává GPS, nabídne „Vzít výšku terénu"
  V4  vypnutý přepínač v Nastavení → zůstává GPS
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

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9148)
VYSLEDKY = []


def ok(jmeno, podminka, detail=''):
    VYSLEDKY.append(bool(podminka))
    print(('OK    ' if podminka else 'CHYBA ') + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


ZAVRI = "() => { document.querySelectorAll('.ag-dlg-overlay.open .ag-dlg-btn:not(.ag-ok)').forEach(b => b.click()); }"


async def bod(page, cdp, nazev, alt, teren):
    # GPS: výška elipsoidická = Bpv + undulace (appka ji odečte); terén podstrčený
    N = await page.evaluate("(a) => getGeoidUndulation(a[0], a[1])", [V.LAT, V.LNG])
    await cdp.send('Emulation.setGeolocationOverride', {'latitude': V.LAT, 'longitude': V.LNG, 'accuracy': 3, 'altitude': alt + N, 'altitudeAccuracy': 3})
    await page.evaluate("(t) => { window.terrainElevAsync = () => Promise.resolve(t); window.terrainElevInfo = () => ({ kod: 'CZ', zdroj: 'DMR 5G', sigma: 0.3, system: 'Bpv', presne: true }); }", teren)
    await page.click('#ag-jr-pridat')
    await page.fill('#ag-jr-nazev', nazev)
    await page.click('#ag-jr-zgps')
    await V.cekej(page, "!document.getElementById('ag-jr-ulozit').disabled", 15)
    await V.cekej(page, "!document.getElementById('ag-jr-vyska').hidden", 5)
    return await page.evaluate("() => document.getElementById('ag-jr-vyska').innerText")


async def ulozeny(page, nazev):
    return await page.evaluate("(n) => { const p = persistentCustomPoints.find(x => x.name === n); return p ? { vyska: p.vyska, z: p.prov && p.prov.z } : null; }", nazev)


async def beh(url):
    async with async_playwright() as p:
        br = await p.chromium.launch()
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 393, 'height': 852}, service_workers='block',
                                   geolocation={'latitude': V.LAT, 'longitude': V.LNG, 'accuracy': 3}, permissions=['geolocation'])
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        chyby = []
        page.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        await page.route('**/*', V.route_vse)
        await page.add_init_script(boot(tarif='pro') + "localStorage.setItem('agZemeUvod_v1','CZ'); localStorage.setItem('agJednoduchy_v1','1'); localStorage.setItem('agDomov_v1', JSON.stringify({auto:false})); localStorage.setItem('agJrDoba_v1','5');")
        await page.goto(url, wait_until='domcontentloaded', timeout=90000)
        await V.cekej(page, "document.body.classList.contains('ag-jr-on') && typeof getGeoidUndulation === 'function'", 60)
        await page.wait_for_timeout(800)
        await page.evaluate(ZAVRI)

        t = await bod(page, cdp, 'V1', 301.0, 300.20)
        ok('V1a panel: výška z terénu DMR 5G 300,20', 'z terénu' in t and '300,20' in t, t)
        await page.click('#ag-jr-ulozit')
        u = await ulozeny(page, 'V1')
        ok('V1b uložená výška z terénu (prov.z = dmr)', u and abs(u['vyska'] - 300.20) < 0.005 and u['z'] == 'dmr', u)

        await bod(page, cdp, 'V2', 301.0, 300.20)
        await page.click('#ag-jr-vyska [data-jr-z="gps"]')
        await page.click('#ag-jr-ulozit')
        u = await ulozeny(page, 'V2')
        ok('V2 „Vrátit výšku z GPS" → uloží GPS (≈301,0, prov.z = gps)', u and abs(u['vyska'] - 301.0) < 0.6 and u['z'] == 'gps', u)

        t = await bod(page, cdp, 'V3', 306.0, 300.20)
        ok('V3a velký rozdíl (násep): zůstává GPS, varování', 'liší' in t and 'Vzít výšku terénu' in t, t)
        await page.click('#ag-jr-ulozit')
        u = await ulozeny(page, 'V3')
        ok('V3b uložená výška z GPS', u and abs(u['vyska'] - 306.0) < 0.6 and u['z'] == 'gps', u)

        await page.evaluate("() => localStorage.setItem('agVyskaTeren_v1', JSON.stringify({vyp: true}))")
        t = await bod(page, cdp, 'V4', 301.0, 300.20)
        await page.click('#ag-jr-ulozit')
        u = await ulozeny(page, 'V4')
        ok('V4 vypnutý přepínač: zůstává GPS', u and u['z'] == 'gps' and abs(u['vyska'] - 301.0) < 0.6, [u, t])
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
