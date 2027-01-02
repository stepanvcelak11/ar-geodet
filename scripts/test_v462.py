# -*- coding: utf-8 -*-
u"""Regrese k v462 (2. 1. 2027): mezníky z katastru, hledání pásmem, přesnost hranice slovy (js/mezniky.js).

  M  M1  Můj pozemek řekne, u kolika rohů katastr vede mezník, a jak přesná je hranice; břemeno jen u mojí parcely
     M2  roh s mezníkem je v mapě vybarvený, tlačítko vede na nejbližší MEZNÍK (ne na bližší roh bez mezníku)
     M3  karta rohu: mezník ano / ne, přesnost místa slovy; chyba katastru ≠ „mezník tu není"
     M4  mezníky v mapě jsou jen se zapnutým Katastrem a zblízka, klepnutí otevře kartu a založí bod
  P  P1  pásmo: délky sedí na centimetr, kontrolní délka mezi rohy domu, oba rohy v dohledu (ne přes dům)
     P2  A, B i roh jsou na displeji nad kartou, i když je mapa otočená
     P3  „Jiné dva rohy" nabídne jinou dvojici
     P4  u rohu (do 15 m) se nabídne pásmo samo, dál ne
  O  O1  po ztrátě signálu a novém spuštění roh i pásmo fungují z paměti
  K  K1  karta klepnutí do parcely: přesnost, mezníky, břemeno
  C  C1  mimo Česko se nic z toho neptá a neukazuje
  Z  bez chyb stránky
"""
import asyncio
import json
import math
import os
import re
import sys
from urllib.parse import unquote

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import test_mapa_vektor as T  # noqa: E402
from test_v448 import UA_A, route_vse  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9462)
# střed v S-JTSK (záporné osy jako EPSG:5514); parcela 20 × 15 m, dům 10 × 8 m kus vedle
X0, Y0 = -740000.0, -1045000.0
vysledky = []


def ok(jmeno, podminka, detail=''):
    vysledky.append((jmeno, bool(podminka), detail))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:700]))


def b(x, y):
    return [round(X0 + x, 2), round(Y0 + y, 2)]


PARC = [b(0, 0), b(20, 0), b(20, 15), b(0, 15), b(0, 0)]
DUM = [b(4, 20), b(14, 20), b(14, 28), b(4, 28), b(4, 20)]
ZNAKY = [b(20, 0), b(20, 15)]             # mezník jen u pravých dvou rohů
CARY = [(PARC[0], PARC[1], 1.51), (PARC[1], PARC[2], 0.18), (PARC[2], PARC[3], 1.51), (PARC[3], PARC[0], 1.51)]
A = {'attributes': {'id': 11, 'cisloparcely': '12/3', 'druhcislovanikod': 2, 'vymeraparcely': 300, 'katastralniuzemi': 123456, 'zdroj': 1}, 'geometry': {'rings': [PARC]}}
stav = {'wfs': True, 'dotazy': []}


def fc(cleny):
    return '<FeatureCollection xmlns="http://www.opengis.net/wfs/2.0">' + ''.join('<member>' + c + '</member>' for c in cleny) + '</FeatureCollection>'


def pos(v):
    return ' '.join('%.2f %.2f' % tuple(p) for p in v)


def wfs(u):
    typ = re.search(r'CP-EXT:(\w+)', u).group(1)
    stav['dotazy'].append(typ)
    if typ == 'PlanimetrySupplement':
        z = ['<cp-ext:PlanimetrySupplement gml:id="PS.%d"><cp-ext:type xlink:href="https://x/OtherFeatureTypeValue/BorderMark"/><gml:pos>%s</gml:pos></cp-ext:PlanimetrySupplement>' % (i, pos([p])) for i, p in enumerate(ZNAKY)]
        return fc(z + ['<cp-ext:PlanimetrySupplement gml:id="PS.9"><cp-ext:type xlink:href="https://x/OtherFeatureTypeValue/Tree"/><gml:pos>%s</gml:pos></cp-ext:PlanimetrySupplement>' % pos([PARC[0]])])
    if typ == 'CadastralBoundary':
        return fc(['<cp:estimatedAccuracy uom="m">%s</cp:estimatedAccuracy><gml:posList>%s</gml:posList>' % (a, pos([p, q])) for p, q, a in CARY])
    if typ == 'Easement':
        return fc(['<cp-ext:easementType xlink:href="https://x/EasementTypeValue/%s"/><gml:posList>%s</gml:posList><cp-ext:parcel xlink:href="http://x?Id=CPX.%d"/>' % (t, pos(PARC), i) for t, i in (('PathwayEasement', 11), ('MiningEasement', 99))])
    return fc([])


async def cesta(route):
    u = unquote(route.request.url)
    h = {'access-control-allow-origin': '*'}
    if 'inspire-CPX-wfs' in u:
        if not stav['wfs']:
            await route.fulfill(status=503, body='', headers=h)
            return
        await route.fulfill(body=wfs(u), content_type='text/xml', headers=h)
        return
    m = re.search(r'RUIAN.*MapServer/(\d+)/query', u)
    if m:
        v = int(m.group(1))
        f = {7: [{'attributes': {'kod': 123456, 'nazev': 'Lhota'}}], 5: [A], 3: [{'attributes': {'kod': 1}, 'geometry': {'rings': [DUM]}}] if 'Envelope' in u else []}.get(v, [])
        await route.fulfill(body=json.dumps({'features': f}), content_type='application/json', headers=h)
        return
    await route_vse(route, route.request)


CEKEJ = "typeof appStarted !== 'undefined' && appStarted && window.AGPozemek && window.AGMezniky && window.AGParcelaKlik && !!userLat && !!window.AGMrizka && AGMrizka.nacteno()"
NA_DISPLEJI = """() => { const k = document.querySelector('#ag-mz').getBoundingClientRect(); return [...document.querySelectorAll('.ag-mz-zn')].filter(e => e.querySelector('i,u')).map(e => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return x > 8 && x < innerWidth - 8 && y > 40 && y < k.top - 6; }); }"""


async def start(ctx, url, chyby):
    p = await ctx.new_page()
    p.on('pageerror', lambda e: chyby.append('pageerror: ' + str(e)[:200]))
    p.on('console', lambda m: chyby.append(m.text[:200]) if 'Content Security' in m.text else None)
    await p.route('**/*', cesta)
    await p.add_init_script("window.__AG_VYDANI = 'zaklad'; localStorage.setItem('arCompassCalibShown','1'); localStorage.setItem('agCookie','1');")
    await p.goto(url, wait_until='domcontentloaded', timeout=25000)
    await p.locator('#agg-look').click()
    await p.wait_for_function(CEKEJ, timeout=30000)
    return p


async def beh(url):
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        br = await pw.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
        chyby = []
        tr = await (await br.new_context()).new_page()
        # poloha: 1 m od levého dolního rohu (bez mezníku), přes převod appky
        await tr.goto(url, wait_until='domcontentloaded')
        await tr.wait_for_function("!!window.GeoCore && typeof GeoCore.fromSJTSK === 'function'", timeout=20000)
        ll = await tr.evaluate("([y, x]) => { const r = GeoCore.fromSJTSK(y, x); return [r.lat, r.lng]; }", [-b(1, 1)[0], -b(1, 1)[1]])
        await tr.context.close()
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, user_agent=UA_A, has_touch=True, is_mobile=True, service_workers='block',
                                   geolocation={'latitude': ll[0], 'longitude': ll[1], 'accuracy': 4}, permissions=['geolocation', 'camera', 'accelerometer', 'gyroscope', 'magnetometer'])
        ctx.set_default_timeout(9000)
        p = await start(ctx, url, chyby)

        # ---- Můj pozemek ----
        await p.evaluate("AGPozemek.vezmi(%f, %f, true)" % tuple(ll))
        await p.wait_for_function("/Mezníky v katastru/.test((document.querySelector('#ag-mp') || {}).innerText || '')", timeout=15000)
        t = await p.inner_text('#ag-mp')
        ok('M1 mezniky, presnost a bremeno slovy', u'2 z 4 rohů' in t and u'Zaměřené rohy: 2 z 4, sedí asi na 20 cm' in t and u'o 1,5 m jinde' in t and u'věcné břemeno: cesta nebo průchod.' in t and u'dolování' not in t, t)
        n = await p.evaluate("[document.querySelectorAll('.ag-mp-roh').length, document.querySelectorAll('.ag-mp-roh.mez').length, AGPozemek.rohy().map(r => [!!r.mez, r.acc])]")
        ok('M2a roh s meznikem je vybarveny', n[0] == 4 and n[1] == 2 and sorted(n[2]) == [[False, 1.51], [False, 1.51], [True, 0.18], [True, 0.18]], n)

        # ---- karta rohu ----
        await p.evaluate("[...document.querySelectorAll('.ag-mp-roh.mez')][0].click()")
        await p.locator('#ag-mz [data-a="pasmo"]').wait_for()
        a = await p.inner_text('#ag-mz')
        await p.locator('#ag-mz [data-a="zpet"]').click()
        await p.locator('#ag-mp').wait_for()
        await p.evaluate("[...document.querySelectorAll('.ag-mp-roh:not(.mez)')][0].click()")
        await p.locator('#ag-mz [data-a="pasmo"]').wait_for()
        c = await p.inner_text('#ag-mz')
        ok('M3a karta rohu', u'Katastr tu vede mezník' in a and u'zaměřené, sedí asi na 20 cm' in a and u'Mezník tu katastr nevede' in c and u'asi o 1,5 m jinde' in c, [a, c])
        await p.locator('#ag-mz [data-a="zavri"]').click()

        # ---- pásmo: roh (20; 15), dům (4–14; 20–28) ----
        await p.evaluate("""() => { const r = AGPozemek.rohy().filter(r => r.mez).sort((a, b) => b.lat - a.lat)[0]; AGMezniky.karta({ lat: r.lat, lng: r.lng, nazev: 'Roh' }); }""")
        await p.locator('#ag-mz [data-a="pasmo"]').click()
        await p.wait_for_timeout(400)
        tx = await p.inner_text('#ag-mz')
        delky = [float(x.replace(',', '.')) for x in re.findall(r'(\d+,\d\d)\sm', tx)]
        # z rohu jsou vidět (14; 20), (4; 20), (14; 28); zadní (4; 28) je za domem
        body = {'A': (14, 20), 'B': (4, 20), 'C': (14, 28)}
        d = {k: math.hypot(20 - v[0], 15 - v[1]) for k, v in body.items()}
        mozne = [(d[i], d[j], math.hypot(body[i][0] - body[j][0], body[i][1] - body[j][1])) for i in body for j in body if i != j] + \
                [(d[i], 15.0, math.hypot(body[i][0] - 20, body[i][1])) for i in body] + [(15.0, d[i], math.hypot(body[i][0] - 20, body[i][1])) for i in body]
        ok('P1 delky a kontrola sedi na centimetr', len(delky) == 3 and any(all(abs(x - y) < 0.011 for x, y in zip(delky, m)) for m in mozne), [delky, mozne])
        vid = [await p.evaluate(NA_DISPLEJI)]
        ok('P2a A, B i roh nad kartou', len(vid[0]) == 3 and all(vid[0]), vid)
        v2 = await p.evaluate("AGMezniky.dvojice({ lat: 0, lng: 0 }, [], [])")
        ok('P1b bez domu zadna dvojice', v2 == [], v2)
        jine = await p.locator('#ag-mz [data-a="jine"]').count()
        if jine:
            await p.locator('#ag-mz [data-a="jine"]').click()
        ok('P3 jine dva rohy', jine == 1 and await p.inner_text('#ag-mz') != tx, tx)
        await p.locator('#ag-mz [data-a="zavri"]').click()
        ok('P5 po zavreni nic nezustane', await p.evaluate("!document.querySelector('.ag-mz-zn, #ag-mz')"))

        # ---- otočená mapa ----
        rot = await p.evaluate("""() => { const w = document.getElementById('map-wrapper'), pts = [[%f, %f]].concat(AGPozemek.rohy().map(r => [r.lat, r.lng])), out = []; window._mapHold = true; w.style.transition = 'none';
            for (const h of [0, 35, 137, 290]) { const o = map.latLngToContainerPoint(pts[1]); w.style.transformOrigin = o.x + 'px ' + o.y + 'px'; w.style.transform = 'translate(-50%%,-50%%) rotate(' + (-h) + 'deg)'; mapRotation = h;
                agDoObrazu(pts, { t: 60, r: 30, b: 400, l: 30 }, 22); const g = L.layerGroup().addTo(map);
                out.push(pts.map(q => L.marker(q, { icon: L.divIcon({ className: 'zz', iconSize: [2, 2], iconAnchor: [1, 1] }) }).addTo(g).getElement().getBoundingClientRect()).every(r => r.left > 27 && r.left < innerWidth - 27 && r.top > 57 && r.top < innerHeight - 397)); g.remove(); }
            mapRotation = 0; w.style.transform = ''; window._mapHold = false; return out; }""" % tuple(ll))
        ok('P2b vejde se i pri otocene mape', rot == [True] * 4, rot)

        # ---- dovedení: na mezník, i když je holý roh blíž ----
        await p.evaluate("AGPozemek.otevri()")
        tl = await p.inner_text('#ag-mp [data-a="roh"]')
        await p.locator('#ag-mp [data-a="roh"]').click()
        cil = await p.evaluate("(() => { const q = arPoints.filter(x => x.id === highlightedPointId)[0]; return q && { n: q.name, mez: AGPozemek.rohy().some(r => r.mez && Math.abs(r.lat - q.lat) < 2e-6 && Math.abs(r.lng - q.lng) < 3e-6), o: q.prov && q.prov.origin }; })()")
        ok('M2b vede na nejblizsi meznik', u'nejbližší mezník' in tl and cil and cil['mez'] and cil['o'] == 'katastr', [tl, cil])
        await p.wait_for_timeout(2200)
        dal = await p.locator('#ag-mz-cip').count()
        g = await p.evaluate("(() => { const q = arPoints.filter(x => x.id === highlightedPointId)[0]; return [q.lat, q.lng]; })()")
        await ctx.set_geolocation({'latitude': g[0] - 0.00003, 'longitude': g[1], 'accuracy': 4})
        await p.locator('#ag-mz-cip').wait_for(timeout=12000)
        await p.locator('#ag-mz-cip button').first.click()
        await p.locator('#ag-mz .mira').wait_for()
        ok('P4 pasmo se nabidne az u rohu', dal == 0, dal)
        await p.locator('#ag-mz [data-a="zavri"]').click()

        # ---- mezníky v mapě ----
        await p.evaluate("viewMode = 'map'; applyViewMode(); window._mapHold = true; map.setView([%f, %f], 19, { animate: false })" % tuple(ll))
        await p.wait_for_timeout(1800)
        bez = await p.locator('.ag-mz-bod').count()
        await p.evaluate("toggleKatastr()")
        await p.wait_for_function("document.querySelectorAll('.ag-mz-bod').length === 2")
        await p.evaluate("map.setZoom(16, { animate: false })")
        await p.wait_for_function("document.querySelectorAll('.ag-mz-bod').length === 0")
        await p.evaluate("map.setZoom(19, { animate: false })")
        await p.wait_for_function("document.querySelectorAll('.ag-mz-bod').length === 2")
        await p.evaluate("document.querySelectorAll('.ag-mz-bod')[0].click()")
        await p.locator('#ag-mz [data-a="doved"]').click()
        jm = await p.evaluate("arPoints.filter(x => x.id === highlightedPointId)[0].name")
        ok('M4 mezniky jen s Katastrem, klepnuti zalozi bod', bez == 0 and re.match(u'(Mezník|Roh)', jm), [bez, jm])
        await p.evaluate("toggleKatastr()")
        await p.wait_for_function("document.querySelectorAll('.ag-mz-bod').length === 0")

        # ---- karta parcely ----
        await p.evaluate("AGParcelaKlik.tap(%f, %f)" % tuple(ll))
        await p.wait_for_function("(document.querySelector('#agpk-mez') || {}).innerText")
        k = await p.inner_text('#agpk-body')
        ok('K1 karta parcely', u'Zaměřené rohy: 2 z 4' in k and u'Mezníky v katastru: 2 z 4' in k and u'cesta nebo průchod' in k and u'na cm až dm' not in k, k)
        await p.evaluate("AGParcelaKlik.close()")

        # ---- bez signálu po novém spuštění ----
        stav['wfs'] = False
        await p.reload(wait_until='domcontentloaded')
        await p.wait_for_function(CEKEJ + " && AGPozemek.parcely().length === 1", timeout=30000)
        await ctx.set_offline(True)
        await p.evaluate("AGPozemek.otevri()")
        o1 = await p.inner_text('#ag-mp')
        await p.evaluate("[...document.querySelectorAll('.ag-mp-roh.mez')][1].click()")
        await p.locator('#ag-mz [data-a="pasmo"]').click()
        o2 = await p.inner_text('#ag-mz')
        await ctx.set_offline(False)
        ok('O1 bez signalu z pameti', u'2 z 4 rohů' in o1 and len(re.findall(r'\d+,\d\d\sm', o2)) >= 2, [o1, o2])
        await p.locator('#ag-mz [data-a="zavri"]').click()

        # ---- výpadek katastru: neříkat „mezník tu není" ----
        await p.evaluate("AGMezniky.karta({ lat: %f, lng: %f, nazev: 'Zkouška' })" % (ll[0] + 0.01, ll[1]))
        await p.locator('#ag-mz [data-a="pasmo"]').wait_for(timeout=12000)
        v = await p.inner_text('#ag-mz')
        ok('M3b vypadek katastru neni "meznik tu neni"', u'teď nevím' in v and u'nevede' not in v, v)
        await p.locator('#ag-mz [data-a="zavri"]').click()

        # ---- mimo Česko ----
        stav['wfs'], stav['dotazy'] = True, []
        c1 = await p.evaluate("""() => { const k = AGSour.kod; AGSour.kod = () => 'DE'; visSettings.showKatastr = true; map.fire('moveend'); const r = AGMezniky.proPozemek(AGPozemek.parcely(), () => {}); return new Promise(d => setTimeout(() => { const n = document.querySelectorAll('.ag-mz-bod').length; AGSour.kod = k; visSettings.showKatastr = false; d([r, n]); }, 2000)); }""")
        ok('C1 mimo Cesko nic', c1 == [None, 0] and not stav['dotazy'], [c1, stav['dotazy']])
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
