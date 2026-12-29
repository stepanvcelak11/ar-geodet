# -*- coding: utf-8 -*-
u"""Regrese k v449 (26. 12. 2026): hranice jedním vypínačem, trasa mimo cizí zahrady, hranice v Evropě,
Zakázky v pravém sloupci, uklizená bublina, přehledná karta bodu.

  Z1 pravý sloupec Základu: Body, Zakázky, Nový bod, Vrstvy, Nastavení
  Z2 Zakázky: list s počtem bodů, klepnutí přepne zakázku
  Z3 bublina nahoře: z akcí jen Detail GPS; kolečko pohledu má zase 54 px
  Z4 okno Nastavení bez rozostření (hlášení z iPhonu: rozmazaný nápis)
  K  karta bodu: jméno bez křížku, vzdálenost vedle jména, údaje v řádcích, souřadnice jdou zkopírovat
  H1 výchozí stav: stažené parcely se samy nekreslí v mapě ani v kameře
  H2 zapnutí → kamera a čáry; v mapě žádná tyrkysová plocha
  H3 vypnutí JDE I Z POHLEDU MAPA, z kamery zmizí všechno (i můj pozemek) a drží po novém spuštění
  E  hranice mimo Česko: FR přes síť (podvržená odpověď), AT řekne, že data nejsou
  T1 cena: zahrada drahá, ostatní komunikace levná, parcela s cílem a můj pozemek nezdražené
  T2 zahrada mezi mnou a cílem → trasa ji obejde; když to jinak nejde, řekne to
  Z  bez chyb stránky
"""
import json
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
from test_v448 import JS  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9449)
LAT, LNG = T.LAT, T.LNG
vysledky = []


def ok(jmeno, podminka, detail=''):
    vysledky.append((jmeno, bool(podminka), detail))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


def ctverec(la, lo, dla, dlo):
    return [[lo, la], [lo + dlo, la], [lo + dlo, la + dla], [lo, la + dla], [lo, la]]


async def cesta(route, request):
    u = request.url
    if u.startswith(('http://127.0.0.1', 'data:', 'blob:')):
        return await route.continue_()
    cors = {'Access-Control-Allow-Origin': '*'}
    if 'ags.cuzk.gov.cz' in u and '/5/query' in u:
        if 'cisloparcely%2Cvymeraparcely' in u:   # js/cadastre-vector.js
            f = [{'attributes': {'id': i, 'cisloparcely': str(i), 'vymeraparcely': 400, 'zdroj': 1}, 'geometry': {'rings': [ctverec(LAT - 0.0001, LNG - 0.00015 + (i - 1) * 0.0003, 0.0002, 0.0003)]}} for i in (1, 2)]
            return await route.fulfill(status=200, headers=cors, content_type='application/json', body=json.dumps({'features': f}))
        return await route.fulfill(status=200, headers=cors, content_type='application/json', body='{"features":[]}')
    if 'apicarto.ign.fr' in u:
        f = [{'type': 'Feature', 'properties': {'idu': '75056000AB0012', 'section': 'AB', 'numero': '0012', 'nom_com': 'Paris', 'contenance': 640},
              'geometry': {'type': 'MultiPolygon', 'coordinates': [[ctverec(48.8565, 2.3520, 0.0002, 0.0003)]]}}]
        return await route.fulfill(status=200, headers=cors, content_type='application/json', body=json.dumps({'type': 'FeatureCollection', 'features': f}))
    return await route.abort()

CEKEJ = "document.body.classList.contains('app-started') && window.AGPozemek && window.AGParcely && window.AGZdroje && AGZdroje.oblast && window.AGTrasa && window.AGMapaParcely && document.getElementById('ms-hranice') && typeof userLat === 'number' && userLat"
CARY = "document.querySelectorAll('#ar-overlay svg line').length"
TYRKYS = "(() => { let n = 0; map.eachLayer(l => { if (l instanceof L.Polygon && l.options.color === '#22d3ee') n++; }); return n; })()"


async def beh(url):
    from playwright.async_api import async_playwright
    fx = url.replace('/index.html', '/tests/fixtures/mapa-praha.pmtiles')
    async with async_playwright() as pw:
        br = await pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, service_workers='block',
                                   geolocation={'latitude': LAT, 'longitude': LNG, 'accuracy': 4}, permissions=['geolocation', 'camera', 'clipboard-read', 'clipboard-write'])
        p = await ctx.new_page()
        chyby = []
        p.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        await p.route('**/*', cesta)
        await p.add_init_script(T.INIT + "localStorage.removeItem('agPlnaVerze_v1');localStorage.setItem('agPozemekCip_v1','1');"
                                "localStorage.setItem('arProjectsList', JSON.stringify([{id:'default',name:'Výchozí zakázka'},{id:'proj_b',name:'Pole u lesa'}]));"
                                "if(!localStorage.getItem('proj_b_arCustomPoints12')) localStorage.setItem('proj_b_arCustomPoints12', JSON.stringify([{id:'b1',name:'B1',lat:%f,lng:%f,cat:'CUSTOM',type:'custom'}]));"
                                "localStorage.setItem('agMapaVektor_v1', JSON.stringify({zap:true, styl:'auto', url:%s}));" % (LAT, LNG, json.dumps(fx)))
        await p.goto(url, wait_until='domcontentloaded', timeout=60000)
        await p.wait_for_function(CEKEJ, timeout=60000)

        # ---------------- Z: sloupec, zakázky, bublina, okno ----------------
        d = await p.evaluate("[...document.querySelectorAll('#dock .dock-btn')].filter(b => b.offsetHeight).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map(b => b.textContent.trim())")
        ok('Z1 pravý sloupec', len(d) == 5 and 'Zakázky' in d and 'Nástroje' not in d, d)
        await p.locator('#dock-zakazky-btn').click()
        await p.wait_for_function("/1 bod/.test((document.querySelector('.zz-i[data-id=\"proj_b\"]') || {}).textContent || '')", timeout=8000)
        z = await p.evaluate("[...document.querySelectorAll('.zz-i')].map(b => [b.dataset.id, b.classList.contains('on'), b.textContent])")
        await p.locator('.zz-i[data-id="proj_b"]').click()
        await p.wait_for_timeout(900)
        z2 = await p.evaluate("[activeProjectId, !!document.querySelector('.zz-list'), persistentCustomPoints.map(q => q.name)]")
        ok('Z2 zakázky: otevřená první, klepnutí přepne', len(z) == 2 and z[0][1] and not z[1][1] and z2 == ['proj_b', False, ['B1']], [z, z2])
        await p.evaluate("document.querySelector('#ag-sp .ag-sp-head, #ag-sp').click()")
        await p.wait_for_timeout(500)
        b = await p.evaluate("[...document.querySelectorAll('.ag-sp-acts button')].map(x => x.textContent.trim())")
        kol = await p.evaluate("Math.round(document.getElementById('ag-view-wheel').getBoundingClientRect().width)")
        ok('Z3 bublina jen Detail GPS, kolečko 54 px', b == ['Detail GPS'] and kol == 54, [b, kol])
        await p.evaluate("document.body.click(); openSettings()")
        await p.wait_for_timeout(700)
        o = await p.evaluate("(() => { const m = document.getElementById('settings-modal'), c = m.querySelector('.modal-content'), g = getComputedStyle(c); return [getComputedStyle(m).backdropFilter, g.backdropFilter, g.transform, g.backgroundColor]; })()")
        ok('Z4 Nastavení ostré: bez filtru, bez posunuté vrstvy, plná barva', o[0] == 'none' and o[1] == 'none' and o[2] == 'none' and o[3].startswith('rgb('), o)
        await p.evaluate("document.getElementById('settings-modal').classList.remove('ag-open'); document.getElementById('settings-modal').style.display = 'none'")

        # ---------------- K: karta bodu ----------------
        await p.evaluate("(() => { const q = persistentCustomPoints[0]; q.z = 250.5; q.acc = 1.4; q.prov = { origin: 'gps-avg', ts: Date.now() }; showDetails(q, 12); })()")
        await p.wait_for_function("document.getElementById('ag-kb-bento') && document.getElementById('ag-kb-dist')", timeout=8000)
        await p.wait_for_timeout(700)
        k = await p.evaluate("""(() => { const r = i => document.getElementById(i).getBoundingClientRect(), t = r('det-title'), od = r('ag-kb-od');
            return { jm: document.getElementById('det-title').textContent, vedle: od.top < t.bottom && od.left > t.left, radky: [...document.querySelectorAll('#ag-kb-bento small')].map(x => x.textContent), prava: new Set([...document.querySelectorAll('#ag-kb-bento b')].map(x => Math.round(x.getBoundingClientRect().right))).size }; })()""")
        await p.locator('#ag-kb-bento .yx').click()
        await p.wait_for_timeout(300)
        schr = await p.evaluate("navigator.clipboard.readText()")
        ok('K karta: jméno, vzdálenost vedle, řádky zarovnané, kopie souřadnic', k['jm'] == 'B1' and k['vedle'] and len(k['radky']) >= 5 and k['prava'] == 1 and re.match(r'^\d+,\d\d \d+,\d\d$', schr or ''), [k, schr])
        await p.evaluate("closeBottomSheet()")

        # ---------------- H: hranice ----------------
        await p.evaluate(JS + "; 1")
        await p.evaluate("window.setInterval(() => __ev('deviceorientationabsolute', { alpha: 315, beta: 65, gamma: 0, absolute: true }, null, 1), 60)")
        await p.evaluate("viewMode = 'ar'; applyViewMode()")
        await p.evaluate("AGParcely.stahni(200)")
        await p.wait_for_timeout(900)
        h1 = [await p.evaluate("AGParcely.seznam().length"), await p.evaluate(CARY), await p.evaluate(TYRKYS), await p.evaluate("AGParcely.arZap()")]
        ok('H1 bez zapnutí se nic nekreslí', h1 == [2, 0, 0, False], h1)

        async def klep():
            await p.evaluate("document.getElementById('map-controls').classList.add('expanded'); document.querySelector('#ms-tabs [data-ms-tab=\"vrstvy\"]').click()")
            await p.wait_for_timeout(350)
            await p.locator('#ms-hranice').click()
            await p.wait_for_timeout(1300)
        await p.evaluate("viewMode = 'map'; applyViewMode()")
        await klep()
        h2 = [await p.evaluate("viewMode"), await p.evaluate(CARY), await p.evaluate(TYRKYS), await p.evaluate("document.getElementById('ms-hranice').getAttribute('aria-pressed')")]
        ok('H2 zapnuto: čáry v kameře, mapa bez tyrkysové', h2[0] == 'ar' and h2[1] >= 2 and h2[2] == 0 and h2[3] == 'true', h2)
        await p.evaluate("AGParcely.moje([[{lat:%f,lng:%f},{lat:%f,lng:%f}]]); viewMode = 'map'; applyViewMode()" % (LAT + 0.0001, LNG, LAT + 0.0001, LNG + 0.0003))
        await klep()
        await p.evaluate("viewMode = 'ar'; applyViewMode()")
        await p.wait_for_timeout(800)
        h3 = [await p.evaluate("AGParcely.arZap()"), await p.evaluate(CARY), await p.evaluate("document.getElementById('ms-hranice').getAttribute('aria-pressed')"), await p.evaluate("viewMode")]
        await p.evaluate("viewMode = 'map'; applyViewMode()")
        await p.reload(wait_until='domcontentloaded')
        await p.wait_for_function(CEKEJ, timeout=60000)
        h4 = [await p.evaluate("AGParcely.arZap()"), await p.evaluate(TYRKYS)]
        ok('H3 vypnuto z pohledu Mapa = pryč všude a napořád', h3[:3] == [False, 0, 'false'] and h4 == [False, 0], [h3, h4])

        # ---------------- T: trasa ----------------
        await p.wait_for_function("window.AGMapaVektor && AGMapaVektor.stav() === 'zapnuto' && AGMapaVektor.mapa().isStyleLoaded()", timeout=60000)
        t = await p.evaluate("""async ([la, lo]) => {
            const m = AGHrany.mPerDeg(la), me = { lat: la, lng: lo }, c = { id: 'cil-449', name: 'C', lat: la + 60 / m.lat, lng: lo };
            // prázdná krajina: ať cenu určují jen parcely
            const hned = AGMapaData.oblastHned; AGMapaData.oblastHned = () => ({ landcover: [], landuse: [], water: [], buildings: [], roads: [], pois: [] });
            const ob = (id, e0, n0, e1, n1, druh, vyuziti) => AGMapaParcely._test.pridej({ attributes: { id: id, cisloparcely: String(id), druhpozemkukod: druh, zpusobyvyuzitipozemku: vyuziti || null, zdroj: 1 }, geometry: { rings: [[[lo + e0 / m.lng, la + n0 / m.lat], [lo + e1 / m.lng, la + n0 / m.lat], [lo + e1 / m.lng, la + n1 / m.lat], [lo + e0 / m.lng, la + n1 / m.lat], [lo + e0 / m.lng, la + n0 / m.lat]]] } });
            AGMapaParcely._test.vymaz(); const bez = AGTrasa.spocitej(me, c);
            ob(1, -14, 20, 14, 45, 5); ob(2, 30, 20, 50, 45, 14, 17); ob(3, -6, 52, 6, 70, 5); ob(4, -50, 20, -30, 45, 5);
            const puv = AGPozemek.parcely; AGPozemek.parcely = () => [{ id: '4' }];
            const r = AGTrasa.rastr(me, c), cena = (e, n) => { const q = r.px({ lat: la + n / m.lat, lng: lo + e / m.lng }); return +r.cost[q.y * r.W + q.x].toFixed(1); };
            const ceny = { zahrada: cena(5, 32), cesta: cena(40, 32), cil: cena(3, 56), moje: cena(-40, 32) };
            const s = AGTrasa.spocitej(me, c); AGPozemek.parcely = puv;
            AGMapaParcely._test.vymaz(); ob(5, -400, 20, 400, 45, 5); const zed = AGTrasa.spocitej(me, c); AGMapaParcely._test.vymaz(); AGMapaData.oblastHned = hned;
            return { ceny, bez: bez && bez.delka, s: s && [s.delka, s.cizi], zed: zed && zed.cizi };
        }""", [LAT, LNG])
        c = t['ceny']
        ok('T1 ceny parcel', c['zahrada'] >= 15 and c['cesta'] <= 2 and c['cil'] < 8 and c['moje'] < 8, c)
        ok('T2 zahradu obejde; když to nejde, přizná to', t['s'] and t['s'][0] > 68 and t['s'][1] < 4 and t['zed'] and t['zed'] > 4, t)

        # ---------------- E: Evropa ----------------
        e = await p.evaluate("""async () => { AGSour.nastav('FR'); const o = await AGZdroje.oblast(48.8566, 2.3522, 100), q = o[0];
            const v = { umi: AGZdroje.umi(), q: q && [q.cislo, q.vymera, q.kuNazev, q.rings[0][0]] };
            AGSour.nastav('AT'); v.at = AGZdroje.umi(); await new Promise(r => setTimeout(r, 2300));
            v.radek = document.querySelector('#ms-hranice em').textContent; v.muj = document.getElementById('ms-pozemek').hidden; AGSour.nastav('auto'); return v; }""")
        ok('E hranice mimo Česko', e['umi'] and e['q'] == ['AB 0012', 640, 'Paris', {'lat': 48.8565, 'lng': 2.352}] and not e['at'] and u'zemi' in e['radek'] and e['muj'], e)
        ok('Z bez chyb stránky', not chyby, chyby[:5])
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
