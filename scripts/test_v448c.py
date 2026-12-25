# -*- coding: utf-8 -*-
u"""Regrese k v448 (25. 12. 2026): přesnost souřadnic (js/souradnice-cz.js, js/oprava-bodu.js).

  S  PŘEVOD  S1 mřížka ČÚZK sedí s úředním převodem na 2 cm (dřív ~16 cm), tam i zpět
             S2 výška podle CR-2005 (Praha 44,91 m)
             S3 poloha z GPS se posune o pohyb evropské desky (~0,95 m k jihozápadu); přijímače s opravami ne
  C  ČÚZK    C1 parcely si appka říká v S-JTSK a převede je sama; odpověď ve stupních projde beze změny
             C2 úřední bod bere Y, X z databáze, id zůstává
  B  STARŠÍ BODY  B1 bod zadaný v S-JTSK: Y, X zůstanou, poloha se přepočte, jen jednou
             B2 bod změřený GPS se neposune; výška o geoid níž (iPhone) se opraví, správná ne
             B3 nově zadaný bod se už nepřepočítává
  Z  bez chyb stránky
"""
import io
import json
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
from test_v448 import UA_A, route_vse  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9294)
LAT, LNG = 50.0755, 14.4378
vysledky = []
# [délka, šířka, Y, X] z PROJ 9 s tabulkou ČÚZK cz_cuzk_table_-y-x_3_v1710 (ETRS89 -> S-JTSK)
REF = json.load(io.open(os.path.join(ROOT, 'tests', 'sjtsk-cuzk.json'), encoding='utf-8'))


def ok(jmeno, podminka, detail=''):
    vysledky.append((jmeno, bool(podminka), detail))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


STARE = [
    {'id': 'cp_1', 'name': '1', 'lat': 50.0760000, 'lng': 14.4380000, 'cat': 'CUSTOM', 'type': 'custom', 'prov': {'origin': 'ruc', 'ts': 1700000000000}},
    {'id': 'cp_2', 'name': '2', 'lat': 50.0761000, 'lng': 14.4381000, 'cat': 'CUSTOM', 'type': 'custom', 'vyska': 155.3, 'prov': {'origin': 'gps-avg', 'ts': 1700000000000}},
    {'id': 'cp_3', 'name': '3', 'lat': 50.0762000, 'lng': 14.4382000, 'cat': 'CUSTOM', 'type': 'custom', 'vyska': 203.0, 'prov': {'origin': 'gps-avg', 'ts': 1700000000000}},
]
START = """window.__AG_VYDANI = 'zaklad'; localStorage.setItem('arCompassCalibShown','1'); localStorage.setItem('agCookie','1');
if (!localStorage.getItem('_t')) { localStorage.setItem('_t','1'); localStorage.setItem('default_arCustomPoints12', JSON.stringify(%s)); }""" % json.dumps(STARE)


async def beh(url):
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        br = await pw.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
        chyby = []
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, user_agent=UA_A, has_touch=True, is_mobile=True, service_workers='block',
                                   geolocation={'latitude': LAT, 'longitude': LNG, 'accuracy': 4}, permissions=['geolocation', 'camera', 'accelerometer', 'gyroscope', 'magnetometer'])
        ctx.set_default_timeout(5000)
        page = await ctx.new_page()
        page.on('pageerror', lambda e: chyby.append('pageerror: ' + str(e)[:200]))
        await page.route('**/*', route_vse)
        await page.add_init_script(START)
        await page.goto(url, wait_until='domcontentloaded', timeout=60000)
        await page.wait_for_function("window.AGMrizka && AGMrizka.nacteno() && window.GeoCore && typeof agCuzkBod === 'function'", timeout=30000)

        r = await page.evaluate("""(R) => { let a = [], b = []; R.forEach(q => { const s = GeoCore.toSJTSK(q[1], q[0]); a.push(Math.hypot(s.y - q[2], s.x - q[3]));
            const w = GeoCore.fromSJTSK(q[2], q[3]); b.push(GeoCore.getDistance(w.lat, w.lng, q[1], q[0])); }); const m = x => x.sort((p, q) => p - q)[x.length >> 1];
            return { a: m(a), b: m(b), ma: Math.max(...a), n: a.length }; }""", REF)
        ok('S1 prevod S-JTSK proti uradnimu: median pod 1 cm, nejvys 6 cm', r['n'] > 40 and r['a'] < 0.01 and r['b'] < 0.01 and r['ma'] < 0.06, r)
        n = await page.evaluate("({n: AGMrizka.N(50.08, 14.42), g: GeoCore.geoidUndulation(50.08, 14.42)})")
        ok('S2 vyska podle CR-2005: Praha 44,91 m', abs(n['n'] - 44.91) < 0.02 and abs(n['g'] - n['n']) < 0.001, n)

        await page.evaluate("document.querySelector('#agg-look, #start-btn') && (document.querySelector('#agg-look') || document.querySelector('#start-btn')).click()")
        await page.wait_for_function("typeof appStarted !== 'undefined' && appStarted && window.AGFixRaw", timeout=30000)
        f = await page.evaluate("""([la, lo]) => ({ e: (AGFixRaw.lng - lo) * 111320 * Math.cos(la * Math.PI / 180), n: (AGFixRaw.lat - la) * 111320,
            rtk: AGMrizka.deska(la, lo, 0.03), usa: AGMrizka.deska(40, -100, 4) })""", [LAT, LNG])
        ok('S3 poloha z GPS je v ETRS89: o ~0,78 m na zapad a ~0,58 m na jih; prijimac s opravami beze zmeny', abs(f['e'] + 0.78) < 0.06 and abs(f['n'] + 0.58) < 0.06 and f['rtk'] is None and f['usa'] is None, f)

        c = await page.evaluate("""async () => { const o = {}; const f0 = window.fetchWithTimeout; let u = '';
            window.fetchWithTimeout = (x) => { u = x; const s = GeoCore.toSJTSK(50.0755, 14.4378);
                return Promise.resolve(new Response(JSON.stringify({ features: [{ attributes: { id: 1, cisloparcely: '12/3' }, geometry: { rings: [[[-s.y, -s.x], [-s.y + 10, -s.x], [-s.y, -s.x + 10], [-s.y, -s.x]]] } }] }))); };
            o.sr = agSR();
            const ll = AGMrizka.esri({ features: [{ geometry: { x: 14.4, y: 50 } }] }); o.st = ll.features[0].geometry;
            for (let i = 0; i < 40 && !(window.AGParcelaKlik && AGParcelaKlik.dotaz); i++) await new Promise(r => setTimeout(r, 100));
            if (window.AGParcelaKlik && AGParcelaKlik.dotaz) { const d = await AGParcelaKlik.dotaz(5, 50.0755, 14.4378, 'id', true); o.b = d[0].geometry.rings[0][0]; o.u = u; }
            window.fetchWithTimeout = f0;
            const s = GeoCore.toSJTSK(50.0755, 14.4378), p = agCuzkBod(6, { Y: ' ' + s.y.toFixed(2), X: ' ' + s.x.toFixed(2), CISLO: 5 }, 14.4378020, 50.0755010, 0);
            const q = agCuzkBod(6, { CISLO: 5 }, 14.4378020, 50.0755010, 0);
            o.p = p && { d: GeoCore.getDistance(p.lat, p.lng, 50.0755, 14.4378), id: p.id === q.id }; return o; }""")
        ok('C1 parcely: dotaz s outSR=5514, geometrie prevedena na 1 cm; stupne beze zmeny', c['sr'] == '5514' and c['st'] == {'x': 14.4, 'y': 50} and 'outSR=5514' in c.get('u', '')
           and abs(c['b'][0] - 14.4378) < 1.5e-7 and abs(c['b'][1] - 50.0755) < 1e-7, c)
        ok('C2 uredni bod podle Y, X z databaze, id beze zmeny', c['p'] and c['p']['d'] < 0.01 and c['p']['id'], c.get('p'))

        b = await page.evaluate("""async () => { for (let i = 0; i < 60 && !window.AGOpravaBodu; i++) await new Promise(r => setTimeout(r, 100));
            window.terrainElevAsync = () => Promise.resolve(200); const st = JSON.parse(JSON.stringify(persistentCustomPoints));
            await AGOpravaBodu.spust(); const a1 = JSON.parse(JSON.stringify(persistentCustomPoints)); await AGOpravaBodu.spust();
            const a2 = JSON.parse(JSON.stringify(persistentCustomPoints)); addImportedPoints([{ name: 'novy', lat: 50.0770, lng: 14.4390 }]); await AGOpravaBodu.spust();
            const nv = persistentCustomPoints.find(p => p.name === 'novy');
            return { a1, a2, nv, ar: arPoints.find(p => p.id === 'cp_1'), ul: JSON.parse(getStoredData('arCustomPoints12')).length }; }""")
        a1, a2 = {p['id']: p for p in b['a1']}, {p['id']: p for p in b['a2']}
        posun = ((a1['cp_1']['lat'] - 50.0760) * 111320, (a1['cp_1']['lng'] - 14.4380) * 71500)
        vel = (posun[0] ** 2 + posun[1] ** 2) ** 0.5
        ok('B1 bod zadany v S-JTSK se prepocetl jednou (o %.2f m), i v AR' % vel, 0.03 < vel < 0.6 and a2['cp_1']['lat'] == a1['cp_1']['lat'] and b['ar']['lat'] == a1['cp_1']['lat'], [posun, a1['cp_1'], a2['cp_1']])
        ok('B2 bod z GPS stoji; vyska 45 m pod terenem opravena, dobra ne', a1['cp_2']['lat'] == 50.0761 and abs(a1['cp_2']['vyska'] - 200.2) < 0.1 and a2['cp_2']['vyska'] == a1['cp_2']['vyska'] and a1['cp_3']['vyska'] == 203.0, [a1['cp_2'], a2['cp_2'], a1['cp_3']])
        ok('B3 novy bod se neprepocitava', b['nv']['lat'] == 50.0770 and b['nv']['prov'].get('opr') == 1, b['nv'])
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
