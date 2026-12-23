# -*- coding: utf-8 -*-
u"""HLEDÁNÍ BODU (v441, js/hledani-bodu.js) — průvodce od cesty po „našel".

  D1  nástroj otevře úvod s nejbližšími body (úřední 1047 ve 40 m)
  F1  bod ve 40 m → fáze „Blízko" sama (automatika), navádění nastaví cíl appky
  F2  ruční fáze Cesta → „Navést"; Na místě → co hledat u PBPP (hřeb)
  S1  „Našel" uloží stav do AGPole (stejné úložiště jako JR) a pošle sdílený stav s klíčem a poznámkou
  S2  stav od ostatních (GET /body/stav) se ukáže jako „ostatní: našli 2×"
  O1  průsečík kružnic (výpočet): A(0,0) r5, B(8,0) r5 → (4, ±3)
  O2  průsečík z oměrných přes mapu: dvě věci klepnutím do mapy + míry → průsečík na bodě (< 0,3 m), hledá se na něm
  P1  příprava zakázky: bod ve výřezu, spustit obchůzku → plán uložen, průvodce na prvním bodu
  K1  hledač kovu bez magnetometru poctivě řekne, že to tady nejde
  C1  karta bodu má „Průvodce hledáním" a otevře průvodce pro ten bod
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

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9173)
VYSLEDKY = []


def ok(jmeno, podminka, detail=''):
    VYSLEDKY.append(bool(podminka))
    print(('OK    ' if podminka else 'CHYBA ') + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


SHOTS = os.environ.get('SHOTS') or ''


async def snimek(page, jm):
    if SHOTS:
        await page.wait_for_timeout(300)
        await page.screenshot(path=os.path.join(SHOTS, jm + '.png'))


TXT = "() => (document.getElementById('ag-hb-body') || {}).textContent || ''"


async def hlavni(url):
    async with async_playwright() as p:
        br = await p.chromium.launch()
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 393, 'height': 852}, has_touch=True, is_mobile=True, service_workers='block',
                                   geolocation={'latitude': V.LAT, 'longitude': V.LNG, 'accuracy': 4}, permissions=['geolocation'])
        page = await ctx.new_page()
        chyby = []
        page.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        posl = []

        async def route(r, q):
            if '/body/stav' in q.url:
                if q.method == 'POST':
                    posl.append(json.loads(q.post_data or '{}'))
                    return await r.fulfill(status=200, content_type='application/json', body='{"ok":true}', headers={'Access-Control-Allow-Origin': '*'})
                k = q.url.split('k=')[1].split('&')[0] if 'k=' in q.url else ''
                from urllib.parse import unquote
                ks = [x for x in unquote(k).split(',') if x]
                return await r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                                       body=json.dumps({'stavy': {x: {'ok': 2, 'nenalezen': 0, 'znicen': 0, 'posl': {'s': 'ok', 'ts': 1}, 'pozn': []} for x in ks}}))
            if q.url.endswith('/alive'):
                return await r.fulfill(status=200, content_type='application/json', body='{"ok":true}', headers={'Access-Control-Allow-Origin': '*'})
            return await V.route_vse(r, q)
        await page.route('**/*', route)
        await page.add_init_script(boot(tarif='pro') + V.SEED + "localStorage.setItem('agViewMode','map'); localStorage.setItem('agZemeUvod_v1','CZ'); localStorage.setItem('agHlaseniTest_v1','1'); localStorage.setItem('agHlaseniDen_v1', new Date().toISOString().slice(0,10));")
        await page.goto(url, wait_until='domcontentloaded', timeout=90000)
        await V.cekej(page, "document.body.classList.contains('app-started') && !!window.AGLazyTools && typeof userLat === 'number' && userLat && arPoints.some(p => p.id === 'p_ppbp')", 60)

        await page.evaluate("() => AGLazyTools.open('hledani')")
        await V.cekej(page, "!!document.querySelector('#ag-hb .hb-li[data-id=\"p_ppbp\"]')", 20)
        await snimek(page, '1-uvod')
        ok('D1 úvod: nejbližší body, úřední 1047', '1047' in await page.evaluate(TXT), await page.evaluate(TXT))

        await page.click('#ag-hb .hb-li[data-id="p_ppbp"]')
        await V.cekej(page, "!!document.querySelector('#ag-hb .hb-faze button.on')", 15)
        f1 = await page.evaluate("() => ({ f: document.querySelector('#ag-hb .hb-faze button.on').getAttribute('data-f'), auto: document.querySelector('#ag-hb .hb-faze button.on').classList.contains('auto'), cil: highlightedPointId })")
        await snimek(page, '2-blizko')
        ok('F1 40 m → fáze Blízko automaticky, cíl navigace nastaven', f1['f'] == 'blizko' and f1['auto'] and f1['cil'] == 'p_ppbp', f1)

        await page.click('#ag-hb .hb-faze button[data-f="cesta"]')
        t_cesta = await page.evaluate(TXT)
        await page.click('#ag-hb .hb-faze button[data-f="misto"]')
        t_misto = await page.evaluate(TXT)
        await snimek(page, '3-na-miste')
        ok('F2 ruční fáze: Cesta má Navést, Na místě co hledat u PBPP (hřeb)', 'Navést' in t_cesta and 'hřeb' in t_misto and 'Průsečík z oměrných' in t_misto, [t_cesta[:200], t_misto[:300]])

        await page.fill('#ag-hb-poz', 'u obrubníku')
        await page.click('#ag-hb .hb-pata button[data-s="ok"]')
        await V.cekej(page, "window.AGPole && AGPole.stav('p_ppbp') && AGPole.stav('p_ppbp').s === 'ok'", 10)
        for _ in range(20):
            if posl:
                break
            await page.wait_for_timeout(200)
        st = await page.evaluate("() => AGPole.stav('p_ppbp')")
        pp = posl[0] if posl else {}
        ok('S1 Našel → AGPole stav ok + sdílený stav (klíč PBPP:1047:lat:lng, poznámka, kód zařízení)',
           st and st.get('s') == 'ok' and pp.get('s') == 'ok' and str(pp.get('k', '')).startswith('PBPP:1047:') and pp.get('pozn') == 'u obrubníku' and len(pp.get('dev', '')) >= 12, [st, pp])
        await page.wait_for_timeout(800)
        ok('S2 stav od ostatních: „ostatní: našli 2×"', 'ostatní: našli 2×' in await page.evaluate(TXT), await page.evaluate(TXT))

        o1 = await page.evaluate("() => AGHledani.prusecik({x:0,y:0}, 5, {x:8,y:0}, 5).r.map(p => [Math.round(p.x*1000)/1000, Math.round(p.y*1000)/1000]).sort((a,b)=>a[1]-b[1])")
        ok('O1 průsečík kružnic: (4, −3) a (4, 3)', o1 == [[4, -3], [4, 3]], o1)

        # O2: věc A 6 m východně od bodu (míra 6), věc B 8 m severně (míra 8) → průsečík = bod
        await page.click('#ag-hb .hb-faze button[data-f="misto"]')
        await page.click('#ag-hb [data-a="omerne"]')
        pt = await page.evaluate("() => { const p = arPoints.find(x => x.id === 'p_ppbp'); return [p.lat, p.lng]; }")
        k = math.cos(pt[0] * math.pi / 180)
        A = [pt[0], pt[1] + 6 / (111320 * k)]
        B = [pt[0] + 8 / 110540, pt[1]]
        for key, ll in (('a', A), ('b', B)):
            await page.click('#ag-hb [data-a="vyberMapa"][data-k="%s"]' % key)
            await V.cekej(page, "!!document.getElementById('ag-hb-pick')", 5)
            await page.evaluate("(ll) => map.fire('click', { latlng: L.latLng(ll[0], ll[1]) })", ll)
            await V.cekej(page, "!document.getElementById('ag-hb-pick')", 5)
        await page.fill('#ag-hb input[data-om="a"]', '6,00')
        await page.fill('#ag-hb input[data-om="b"]', '8')
        await page.click('#ag-hb [data-a="spocti"]')
        await snimek(page, '4-prusecik')
        if SHOTS:
            await page.evaluate("() => { document.getElementById('ag-hb').style.display = 'none'; map.setView([AGHledani.nahradni().lat, AGHledani.nahradni().lng], 20); }")
            await snimek(page, '5-prusecik-mapa')
            await page.evaluate("() => { document.getElementById('ag-hb').style.display = 'flex'; }")
        n = await page.evaluate("() => { const n = AGHledani.nahradni(); const p = arPoints.find(x => x.id === 'p_ppbp'); if (!n) return null; const dy = (n.lat - p.lat) * 110540, dx = (n.lng - p.lng) * 111320 * Math.cos(p.lat * Math.PI / 180); return Math.hypot(dx, dy); }")
        vrstva = await page.evaluate("() => { let c = 0; map.eachLayer(l => { if (l instanceof L.Circle && !(l instanceof L.CircleMarker && !l.getRadius)) c++; }); return c; }")
        await page.click('#ag-hb [data-a="hledejPrusecik"]')
        ok('O2 průsečík z oměrných přes mapu leží na bodě (< 0,3 m), kružnice v mapě, hledá se na něm',
           n is not None and n < 0.3 and vrstva >= 2 and 'míříš na průsečík oměrných' in await page.evaluate(TXT), [n, vrstva])

        await page.click('#ag-hb [data-a="domu"]')
        await page.click('#ag-hb [data-a="priprava"]')
        await V.cekej(page, "/Příprava zakázky/.test(document.getElementById('ag-hb-body').textContent)", 10)
        await page.evaluate("() => map.setView([arPoints.find(x => x.id === 'p_ppbp').lat, arPoints.find(x => x.id === 'p_ppbp').lng], 17)")
        await page.click('#ag-hb [data-a="zpet"]')
        await page.click('#ag-hb [data-a="priprava"]')
        await page.wait_for_timeout(500)
        tp = await page.evaluate(TXT)
        await snimek(page, '6-priprava')
        await page.click('#ag-hb [data-a="spust"]')
        await page.wait_for_timeout(500)
        plan = await page.evaluate("() => JSON.parse(localStorage.getItem('agHledaniPlan_v1') || 'null')")
        ok('P1 příprava: body ve výřezu, obchůzka uložena a průvodce na prvním bodu',
           '1047' in tp and plan and plan['i'] == 0 and 'p_ppbp' in plan['ids'] and await page.evaluate("() => AGHledani.cil() && !!document.querySelector('#ag-hb .hb-dalsi')"), [tp[:300], plan])

        await page.click('#ag-hb [data-a="domu"]')
        await page.click('#ag-hb [data-a="kov"]')
        ok('K1 hledač kovu bez magnetometru: poctivé vysvětlení', 'iPhonu' in await page.evaluate(TXT) and 'Generic Sensor' in await page.evaluate(TXT), await page.evaluate(TXT))

        await page.evaluate("() => { document.getElementById('ag-hb').style.display = 'none'; const p = arPoints.find(x => x.id === 'p_ppbp'); showDetails(p, 40); }")
        await V.cekej(page, "!!document.getElementById('ag-kb-hledat')", 30)
        await page.click('#ag-kb-hledat')
        await V.cekej(page, "document.getElementById('ag-hb').style.display === 'flex' && AGHledani.cil() && AGHledani.cil().id === 'p_ppbp' && !!document.querySelector('#ag-hb .hb-faze')", 10)
        ok('C1 karta bodu → „Průvodce hledáním" otevře průvodce pro ten bod', await page.evaluate("() => document.getElementById('ag-hb').style.display === 'flex' && AGHledani.cil().id === 'p_ppbp'"))

        if os.environ.get('SHOT'):
            await page.screenshot(path=os.environ['SHOT'])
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
