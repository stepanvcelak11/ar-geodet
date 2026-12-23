# -*- coding: utf-8 -*-
u"""POČASÍ NA JEDNÉ KARTĚ (23. 12. 2026).

Dřív 3 700 řádků a 33 zdrojů, teď jedna karta z Open-Meteo. Test podstrčí předpověď
(nárazy 12 m/s, déšť za 3 hodiny) a ověří:
  W1  karta se otevře z dlaždice / agOpenPocasi a ukáže teplotu a popis
  W2  souhrn „jak se dnes měří" hlásí déšť i nárazy (stativ zatížit)
  W3  hodinovka má 12 sloupců, další dny 3 řádky
  W4  cache agWeatherCache_v1 má tvar, který čtou korekce / checklist / bezpečnost / deník
  W5  klidná předpověď → „Na měření dobře"
  W6  bez sítě a bez cache slušná hláška, žádná výjimka
  Z   bez chyb stránky
"""
import os
import sys
import json
import time
import asyncio

sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ag_boot import boot  # noqa: E402
import test_v329 as V  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9152)
VYSLEDKY = []


def predpoved(narazy, dest_za_h):
    now = int(time.time()) // 3600 * 3600
    hod = [now + i * 3600 for i in range(-2, 46)]
    den0 = now - (now % 86400)
    return {
        'utc_offset_seconds': 3600,
        'current': {'temperature_2m': 7.4, 'apparent_temperature': 4.1, 'relative_humidity_2m': 81, 'precipitation': 0,
                    'cloud_cover': 70, 'pressure_msl': 1016.2, 'wind_speed_10m': 5.1, 'wind_gusts_10m': narazy, 'wind_direction_10m': 250, 'weather_code': 3},
        'hourly': {'time': hod, 'temperature_2m': [7 + (i % 5) * 0.3 for i in range(len(hod))],
                   'precipitation_probability': [80 if (dest_za_h is not None and i >= 2 + dest_za_h) else 5 for i in range(len(hod))],
                   'precipitation': [1.2 if (dest_za_h is not None and i >= 2 + dest_za_h) else 0 for i in range(len(hod))],
                   'weather_code': [61 if (dest_za_h is not None and i >= 2 + dest_za_h) else 3 for i in range(len(hod))],
                   'wind_speed_10m': [5.0] * len(hod), 'wind_gusts_10m': [narazy] * len(hod), 'cloud_cover': [70] * len(hod)},
        'daily': {'time': [den0, den0 + 86400, den0 + 2 * 86400], 'weather_code': [61, 3, 0], 'temperature_2m_max': [9.1, 8, 6], 'temperature_2m_min': [2.2, 1, -1],
                  'precipitation_sum': [4.2, 0, 0], 'precipitation_probability_max': [80, 10, 0], 'wind_speed_10m_max': [6, 4, 3],
                  'wind_gusts_10m_max': [narazy, 8, 6], 'sunrise': [den0 + 27000, den0 + 113400, den0 + 199800], 'sunset': [den0 + 57600, den0 + 144000, den0 + 230400]}
    }


def ok(jmeno, podminka, detail=''):
    VYSLEDKY.append(bool(podminka))
    print(('OK    ' if podminka else 'CHYBA ') + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


async def beh(url):
    stav = {'data': predpoved(12.0, 3), 'abort': False}

    async def meteo(route):
        if stav['abort']:
            return await route.abort()
        await route.fulfill(status=200, content_type='application/json', body=json.dumps(stav['data']))

    async with async_playwright() as p:
        br = await p.chromium.launch()
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, service_workers='block',
                                   geolocation={'latitude': V.LAT, 'longitude': V.LNG, 'accuracy': 3}, permissions=['geolocation'])
        page = await ctx.new_page()
        chyby = []
        page.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        await page.route('**/*', V.route_vse)
        await page.route('**/api.open-meteo.com/**', meteo)
        await page.add_init_script(boot(tarif='pro') + "localStorage.setItem('agZemeUvod_v1','CZ'); localStorage.setItem('agSlabsiTelefon_v1','off'); localStorage.removeItem('agWeatherCache_v1');")
        await page.goto(url, wait_until='domcontentloaded', timeout=90000)
        await V.cekej(page, "document.body.classList.contains('app-started') && typeof userLat === 'number' && userLat", 60)
        await page.evaluate("() => document.querySelectorAll('.ag-dlg-overlay.open .ag-dlg-btn:not(.ag-ok)').forEach(b => b.click())")

        await page.evaluate("() => AGLazyTools.open('pocasi')")
        await V.cekej(page, "document.querySelector('#ag-wx-card .wx-t')", 30)
        w1 = await page.evaluate("() => { const m = document.getElementById('ag-wx-card'); return m && { vid: getComputedStyle(m).display !== 'none', t: m.querySelector('.wx-t').textContent, p: m.querySelector('.wx-p').textContent }; }")
        ok('W1 karta otevřená: 7° Zataženo', w1 and w1['vid'] and w1['t'].startswith('7') and 'Zataženo' in w1['p'], w1)
        v = await page.evaluate("() => [...document.querySelectorAll('#ag-wx-card .wx-v li')].map(l => l.className + ': ' + l.textContent)")
        ok('W2 souhrn hlásí déšť a nárazy (stativ zatížit)', any('Déšť od' in x for x in v) and any('stativ zatížit' in x and x.startswith('pozor') for x in v), v)
        w3 = await page.evaluate("() => ({ h: document.querySelectorAll('#ag-wx-card .wx-hod > div').length, d: document.querySelectorAll('#ag-wx-card .wx-dny > div').length })")
        ok('W3 12 hodin a 3 dny', w3 == {'h': 12, 'd': 3}, w3)
        c = await page.evaluate("""() => { const c = JSON.parse(localStorage.getItem('agWeatherCache_v1')); const d = c.data;
            return { top: ['t', 'lat', 'lon', 'data'].every(k => k in c), cur: ['temp', 'hum', 'pmsl', 'code', 'cloud', 'wind', 'gusts', 'precip'].every(k => k in d.current),
                     h: ['t', 'temp', 'prob', 'precip', 'code', 'wind', 'gusts'].every(k => k in d.hourly[0]) && d.hourly[0].t < 1e11,
                     dd: ['tmin', 'tmax', 'pprob', 'wmax'].every(k => k in d.daily[0]), pmsl: d.current.pmsl }; }""")
        ok('W4 cache má tvar pro korekce, checklist, bezpečnost a deník (časy v sekundách)', c['top'] and c['cur'] and c['h'] and c['dd'] and c['pmsl'] == 1016.2, c)

        stav['data'] = predpoved(4.0, None)
        await page.click('#ag-wx-obnov')
        await page.wait_for_timeout(1200)
        v = await page.evaluate("() => [...document.querySelectorAll('#ag-wx-card .wx-v li')].map(l => l.className + ': ' + l.textContent)")
        ok('W5 klidná předpověď → „Na měření dobře"', len(v) == 1 and v[0].startswith('ok') and 'Na měření dobře' in v[0], v)

        stav['abort'] = True
        await page.evaluate("() => { localStorage.removeItem('agWeatherCache_v1'); AGPocasi.close(); }")
        await page.evaluate("() => AGPocasi.open()")
        await page.wait_for_timeout(1500)
        t6 = await page.evaluate("() => document.getElementById('ag-wx-body').textContent")
        ok('W6 bez sítě a bez dat: hláška místo výjimky', 'nepodařilo stáhnout' in t6, t6)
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
