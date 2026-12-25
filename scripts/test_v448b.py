# -*- coding: utf-8 -*-
u"""Regrese k v448 (25. 12. 2026): první minuta s appkou a nový bod.

  G  PRVNÍ OBRAZOVKA (vydání Základ)
     G1  první tlačítko je „Začít bez účtu", Face ID se novému člověku nenabízí; na Androidu se tak nejmenuje
     G2  klepnutí vede rovnou do mapy, bez Domů a bez otázky „Kde dnes měříš?"
     G3  po pěti bodech přijde nabídka účtu; v Mých bodech stojí řádek o záloze
  N  NOVÝ BOD
     N1  karta: přesnost lidsky (žádný kód kvality), název předvyplněný, Uložit tady ≥ 44 px
     N2  Uložit tady = bod uložený; Podrobnosti odkryjí celý formulář; úprava bodu jde rovnou do něj
  M  ZMĚŘIT PŘESNĚJI
     M1  výpočet: průměr tří měření, odlehlé odečty pryč, přesnost z rozdílů a nikdy pod 1 m
     M2  1. měření bod založí a nechá připomínku; 3. měření ho uzavře s průměrem
  Q  kódy kvality v kódu ani v textech appky nejsou
  Z  bez chyb stránky
"""
import io
import os
import re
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

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9292)
SNIMKY = next((a for a in sys.argv[1:] if a.startswith('/')), None)
LAT, LNG = T.LAT, T.LNG
vysledky = []


def ok(jmeno, podminka, detail=''):
    vysledky.append((jmeno, bool(podminka), detail))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


START = """window.__AG_VYDANI = 'zaklad'; localStorage.setItem('arCompassCalibShown','1'); localStorage.setItem('agCookie','1');"""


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

        async def snimek(jm):
            if SNIMKY:
                await page.screenshot(path=os.path.join(SNIMKY, jm + '.png'))

        await T.cekej(page, "!!document.getElementById('agg-look')", 30)
        await page.wait_for_timeout(600)
        g1 = await page.evaluate("""() => { const v = [...document.querySelectorAll('#ag-gate button')].filter(b => b.getBoundingClientRect().height > 0); return { t: v.map(b => b.textContent.trim()), h: v[0] && v[0].getBoundingClientRect().height, bio: agBioText('Přihlásit přes Face ID') }; }""")
        await snimek('gate')
        ok('G1 první je „Začít bez účtu", Face ID se novému nenabízí', g1['t'] and g1['t'][0] == 'Začít bez účtu' and g1['h'] >= 44 and not any('Face ID' in x for x in g1['t']) and 'Face ID' not in g1['bio'], g1)
        await page.tap('#agg-look')
        bezi = await T.cekej(page, "document.body.classList.contains('app-started') && !!window.AGNovyBod && !!window.AGZmer && !!window.AGHostZaloha && !!userLat", 60)
        await page.wait_for_timeout(2500)
        g2 = await page.evaluate("() => ({ domov: !!(document.getElementById('ag-domov') && getComputedStyle(document.getElementById('ag-domov')).display !== 'none'), tx: document.body.innerText.includes('Kde dnes měříš') })")
        await snimek('mapa')
        ok('G2 rovnou mapa, žádné Domů', bezi and not g2['domov'] and not g2['tx'], [bezi, g2])

        # ---------------- N ----------------
        await page.evaluate("""() => { let i = 0; window.__fx = setInterval(() => { i++; gpsAvgResult = { lat: %f, lng: %f, n: 20 + i, total: 20 + i, sigma: 0.8, sterr: 0.3, acc: 4, coarse: false, alt: null, ts: Date.now() }; currentGpsAccuracy = 4; AGFix = Object.assign(window.AGFix || {}, { ts: Date.now(), lat: %f + (i %% 5) * 2e-6, lng: %f, acc: 4, alt: 300, err: null, manual: false }); }, 100); }""" % (LAT, LNG, LAT, LNG))
        await page.evaluate("() => { openNewPointModal(); }")
        await page.wait_for_timeout(1800)
        n1 = await page.evaluate("""() => { const v = s => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().height : 0; };
            return { t: document.getElementById('nb-karta').innerText, nazev: document.getElementById('nb-nazev').value, ul: v('#nb-ulozit'), y: v('#custom-y'), zam: document.getElementById('nb-ulozit').disabled, vse: document.getElementById('custom-modal-overlay').innerText }; }""")
        await snimek('novy-bod')
        ok('N1 karta: přesnost lidsky, název Bod 1, jen to hlavní', re.search(r'Poloha na ±1,\d m', n1['t']) and 'na hranici pozemku ne' in n1['t'] and n1['nazev'] == 'Bod 1' and n1['ul'] >= 44 and n1['y'] == 0 and not n1['zam'] and not re.search(r'kód', n1['vse']), n1)
        await page.tap('#nb-ulozit')
        await page.wait_for_timeout(1200)
        n2 = await page.evaluate("() => ({ n: persistentCustomPoints.map(p => [p.name, p.prov && p.prov.origin, 'qc' in (p.prov || {})]), otevreno: document.getElementById('custom-modal-overlay').style.display })")
        await page.evaluate("() => { openNewPointModal(); }")
        await page.wait_for_timeout(700)
        await page.tap('#nb-vic')
        await page.wait_for_timeout(300)
        vic = await page.evaluate("() => ({ y: document.getElementById('custom-y').getBoundingClientRect().height, dalsi: document.getElementById('nb-nazev').value })")
        await page.evaluate("() => { closeCustomModal(); editCustomPoint(persistentCustomPoints[0].id); }")
        await page.wait_for_timeout(400)
        uprava = await page.evaluate("() => ({ y: document.getElementById('custom-y').getBoundingClientRect().height, k: document.getElementById('nb-karta').getBoundingClientRect().height })")
        await page.evaluate("() => { closeCustomModal(); }")
        ok('N2 Uložit tady uloží; Podrobnosti i úprava mají celý formulář', n2['n'] == [['Bod 1', 'gps-avg', False]] and n2['otevreno'] == 'none' and vic['y'] > 0 and vic['dalsi'] == 'Bod 2' and uprava['y'] > 0 and uprava['k'] == 0, [n2, vic, uprava])

        # ---------------- M ----------------
        m1 = await page.evaluate("""() => { const m = GeoCore.metersPerDeg(50), P = (x, y, a) => ({ lat: 50 + y / m.lat, lng: 15 + x / m.lng, acc: a || 4, alt: 300 });
            const f = []; for (let i = 0; i < 30; i++) f.push(P((i % 3 - 1) * 0.3, (i % 5 - 2) * 0.2)); f.push(P(40, 40), P(-35, 10)); const j = AGZmer.jedno(f);
            const M = [P(0, 0), P(3, 0), P(0, 3)], v = AGZmer.prumer(M), tes = AGZmer.prumer([P(0, 0), P(0.1, 0), P(0, 0.1)]);
            return { jx: (j.lng - 15) * m.lng, jy: (j.lat - 50) * m.lat, vx: (v.lng - 15) * m.lng, vy: (v.lat - 50) * m.lat, pres: v.pres, roz: v.rozdil, tes: tes.pres }; }""")
        ok('M1 výpočet měření', abs(m1['jx']) < 0.1 and abs(m1['jy']) < 0.1 and abs(m1['vx'] - 1) < 0.01 and abs(m1['vy'] - 1) < 0.01 and 1.2 < m1['pres'] < 2.5 and abs(m1['roz'] - 4.24) < 0.02 and m1['tes'] == 1, m1)
        await page.evaluate("() => { AGZmer.trva = 2500; AGZmer.odstup = 1500; AGZmer.minFixu = 5; openNewPointModal(); }")
        await page.wait_for_timeout(700)
        await page.tap('#nb-presneji')
        await page.wait_for_timeout(700)
        await snimek('mereni')
        await T.cekej(page, "!!document.querySelector('#ag-zm .btn-primary')", 12)
        po1 = await page.evaluate("() => ({ b: persistentCustomPoints.map(p => [p.name, p.prov.mereni]), t: document.getElementById('ag-zm').innerText })")
        await snimek('po1')
        await page.tap('#ag-zm .btn-primary')
        await page.wait_for_timeout(2600)
        cip = await page.evaluate("() => { const e = document.getElementById('ag-zm-cip'); return e ? [e.textContent, e.getBoundingClientRect().height] : null; }")
        await snimek('cip')
        for _ in range(2):
            await page.tap('#ag-zm-cip')
            await page.wait_for_timeout(300)
            await page.tap('#ag-zm [data-m]')
            await page.wait_for_timeout(400)
            await T.cekej(page, "!!document.querySelector('#ag-zm .btn-primary[data-z]')", 12)
            t3 = await page.evaluate("() => document.getElementById('ag-zm').innerText")
            await page.tap('#ag-zm .btn-primary[data-z]')
            await page.wait_for_timeout(2600)
        po3 = await page.evaluate("() => ({ b: persistentCustomPoints.map(p => [p.name, p.prov.mereni || 0, p.acc]), stav: AGZmer.stav(), cip: !!document.getElementById('ag-zm-cip') })")
        ok('M2 třikrát změřeno: bod založený po prvním, připomínka, na konci průměr', po1['b'] == [['Bod 1', None], ['Bod 2', 1]] and 'za 5 minut' in po1['t'] and cip and 'změřit znovu (2. ze 3)' in cip[0] and cip[1] >= 44
           and 'třikrát' in t3 and po3['b'][1][1] == 3 and po3['stav'] is None and not po3['cip'], [po1, cip, t3, po3])

        # ---------------- G3 ----------------
        await page.evaluate("""() => { for (let i = 0; i < 4; i++) persistentCustomPoints.push({ id: 'h' + i, name: 'H' + i, lat: %f + i * 1e-4, lng: %f, cat: 'CUSTOM', type: 'custom' }); }""" % (LAT, LNG))
        dot = await T.cekej(page, "[...document.querySelectorAll('.ag-dlg-overlay')].some(e => /bodů jen v tomhle telefonu/.test(e.innerText))", 15)
        await snimek('nabidka')
        await page.evaluate("() => { const b = [...document.querySelectorAll('.ag-dlg-overlay button')].find(b => b.textContent.trim() === 'Teď ne'); if (b) b.click(); }")
        await page.wait_for_timeout(500)
        await page.evaluate("() => { openManageModal(); }")
        await page.wait_for_timeout(4500)
        rad = await page.evaluate("() => { const r = document.getElementById('ag-host-radek'); return r ? [r.innerText, r.getBoundingClientRect().height] : null; }")
        await snimek('body')
        ok('G3 nabídka účtu po pěti bodech a řádek v Mých bodech', dot and rad and 'jen v tomhle telefonu' in rad[0] and rad[1] > 40, [dot, rad])
        await ctx.close()
        ok('Z bez chyb stránky', not chyby, chyby[:5])
        await br.close()


def q():
    spatne = []
    for f in sorted(os.listdir(os.path.join(ROOT, 'js'))):
        if not f.endswith('.js') or f == 'predpisy.js':    # Předpisy citují vyhlášku
            continue
        for r in io.open(os.path.join(ROOT, 'js', f), encoding='utf-8').read().split('\n'):
            if re.search(r'horší než kód|kódu? kvality|AGQc', r) and not re.match(r'\s*(//|\*|/\*)', r):
                spatne.append(f + ': ' + r.strip()[:80])
    spatne = [s for s in spatne if not s.startswith('tools-hub.js')]
    ok('Q kódy kvality v appce nejsou', not spatne and not os.path.exists(os.path.join(ROOT, 'js', 'qc-engine.js')), spatne)


def main():
    q()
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
