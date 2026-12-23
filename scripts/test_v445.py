# -*- coding: utf-8 -*-
u"""Regrese k v445 (23. 12. 2026): připomínky k osekané appce (Základ).

Uživatel: „u katastru se ne všechno obtáhne … ve Vrstvách jsou jen Parcely a v Podkladu je toho víc,
rozstřít půl na půl … nastavení celé projít, ať je tam jen to, co je potřeba … mně jako vlastníkovi
to tam nech, abych viděl, kolik lidí appku používá a co používají."

Všechno běží v ZÁKLADU (bez agPlnaVerze_v1) nad vlastní mapou z fixture a podstrčeným RÚIAN.

  K  KATASTR (js/mapa-parcely.js)
     K1  pod přiblížením 16: vektor se nestahuje a WMS katastr ZŮSTÁVÁ na mapě (dřív zmizel → nic)
     K2  z17, RÚIAN odpovídá pomalu: během stahování je WMS na mapě; po stažení vektor aktivní a WMS pryč
     K3  RÚIAN selže v novém místě: WMS zůstane, vektor neaktivní (dřív díra bez hranic)
     K4  strop stran (hustá zástavba): obdélník se rozpůlí a dotáhne; všechny parcely v paměti, aktivní
  P  PANEL MAPA A VRSTVY půl na půl
     P1  Podklad: Mapa + Ortofoto (2 karty), otáčení; Vrstvy: Katastr, Parcely, Země měření
     P2  výšky obou pater se liší nejvýš o třetinu; klepnutí na Katastr ve Vrstvách ho zapne
  N  NASTAVENÍ
     N1  schované: řazení nástrojů, GPS v nástrojích, simulace země, adresa dat mapy, Co je v Pro
     N2  zůstává: levá ruka, vibrace, Šetřit baterii, Země měření, jazyk, záloha, Hlášení provozu
     N3  podtitulky sekcí odpovídají obsahu (bez „trasa", „hlídač", „jednoduchý režim", „návod")
  U  CO LIDI POUŽÍVAJÍ
     U1  klepnutí na Nový bod, Mé body, Vrstvy, Katastr, Doveď mě, AR → klíče z:… v hlášení provozu
     U2  konzole vlastníka popíše klíče z:… česky (Základ: …)
     U3  konzole vlastníka: Přehled užívání se otevře (moje-aktivita.js je v Základu)
  Z  bez chyb stránky
"""
import os
import sys
import json
import asyncio
from urllib.parse import urlparse, parse_qs

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import test_mapa_vektor as T  # noqa: E402  (server s fixture, cekej, INIT, LAT/LNG)

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9285)
LAT, LNG = T.LAT, T.LNG
vysledky = []
R = {'dotazy': 0, 'zdrzeni': 0, 'chyba': False, 'strop': False}
BUNKA_LNG = 0.004


def ok(jmeno, podminka, detail=''):
    vysledky.append((jmeno, bool(podminka), detail))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


def parcely(bb, offset, plna):
    u"""Parcely v obdélníku bb: malé čtverce v mřížce. plna=True → plná strana 1000 + exceededTransferLimit."""
    x0, y0, x1, y1 = bb
    feats = []
    n = 1000 if plna else 3
    for i in range(n):
        k = offset + i
        cx = x0 + (x1 - x0) * ((k * 37) % 997 + 0.5) / 997.0
        cy = y0 + (y1 - y0) * ((k * 61) % 991 + 0.5) / 991.0
        d = 0.00002
        ring = [[cx - d, cy - d], [cx + d, cy - d], [cx + d, cy + d], [cx - d, cy + d], [cx - d, cy - d]]
        pid = int(round(cx * 1e6)) * 1000003 + int(round(cy * 1e6))
        feats.append({'attributes': {'id': pid, 'cisloparcely': str(k), 'zdroj': 1, 'druhpozemkukod': 2}, 'geometry': {'rings': [ring]}})
    out = {'features': feats}
    if plna:
        out['exceededTransferLimit'] = True
    return json.dumps(out)


async def route_vse(route, request):
    u = request.url
    try:
        if 'Prohlizeci_sluzba_nad_daty_RUIAN/MapServer/5/query' in u:
            R['dotazy'] += 1
            q = parse_qs(urlparse(u).query)
            bb = [float(x) for x in q['geometry'][0].split(',')]
            off = int(q.get('resultOffset', ['0'])[0])
            if R['zdrzeni']:
                await asyncio.sleep(R['zdrzeni'])
            if R['chyba']:
                return await route.fulfill(status=500, content_type='application/json', body='{"error":{"message":"test"}}')
            # strop: obdélník širší než jedna buňka vrací pořád plné strany (6 × 1000 = strop)
            plna = R['strop'] and (bb[2] - bb[0]) > BUNKA_LNG * 1.5
            return await route.fulfill(status=200, content_type='application/json', body=parcely(bb, off, plna))
        if 'cuzk.cz/' in u or 'cuzk.gov.cz/' in u or 'openstreetmap' in u or 'protomaps.github.io' in u or 'amazonaws.com' in u:
            return await route.abort()
        if 'workers.dev' in u:
            if '/owner/grafy' in u:
                return await route.fulfill(status=200, content_type='application/json', body=json.dumps({
                    'od': '2026-11-24', 'do': '2026-12-23', 'dni': 30, 'zarizeni': [], 'zarizeniVerze': [],
                    'zarizeniNastroje': [{'k': 'z:novy-bod', 'lidi': 7, 'n': 40}, {'k': 'z:dovedme', 'lidi': 5, 'n': 22}, {'k': 'z:pohled-ar', 'lidi': 4, 'n': 9}],
                    'lide': [], 'akce': [], 'body': [], 'ucty': [], 'chyby': [], 'dotazy': [], 'verze': [], 'nastroje': [], 'minule': {}}))
            return await route.abort()
    except Exception:
        pass
    try:
        await route.continue_()
    except Exception:
        pass


VIDET = "(sel) => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== 'none'; }"


async def beh(url):
    from playwright.async_api import async_playwright
    fixture = url.replace('/index.html', '/tests/fixtures/mapa-praha.pmtiles')
    async with async_playwright() as pw:
        br = await pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
                                            '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
        chyby = []
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True,
                                   geolocation={'latitude': LAT, 'longitude': LNG, 'accuracy': 3}, permissions=['geolocation', 'camera'], service_workers='block')
        page = await ctx.new_page()
        page.on('pageerror', lambda e: chyby.append('pageerror: ' + str(e)[:200]))
        await page.route('**/*', route_vse)
        init = T.INIT + ("localStorage.removeItem('agPlnaVerze_v1');"   # ZÁKLAD — ag_boot zapíná plnou verzi
                         "localStorage.setItem('agVlastnik_v1','1'); localStorage.setItem('agFbKey_v1','klic-na-zkousku');"
                         "localStorage.setItem('agHlaseni_v1','1');"
                         "localStorage.setItem('agMapaVektor_v1', JSON.stringify({zap:true, styl:'auto', url:%s}));" % json.dumps(fixture)
                         + "try{var v=JSON.parse(localStorage.getItem('arVisSettings12')||'{}');v.showKatastr=false;v.baseLayer='osm';localStorage.setItem('arVisSettings12',JSON.stringify(v));}catch(e){}")
        await page.add_init_script(init)
        await page.goto(url, wait_until='domcontentloaded', timeout=60000)
        ok('A0 appka nastartovala v Základu', await T.cekej(page, "document.body.classList.contains('app-started') && !!window.AGZaklad && AGZaklad.aktivni()", 60))
        ok('A1 vektorová mapa běží, modul parcel načtený', await T.cekej(page, "window.AGMapaVektor && AGMapaVektor.stav() === 'zapnuto' && AGMapaVektor.mapa() && AGMapaVektor.mapa().isStyleLoaded() && !!window.AGMapaParcely", 60))

        # ---------------- K: katastr ----------------
        await page.evaluate("() => map.setView([%f, %f], 15, { animate: false })" % (LAT, LNG))
        await page.evaluate("() => toggleKatastr()")
        await page.wait_for_timeout(1500)
        k1 = await page.evaluate("() => ({ a: AGMapaParcely.aktivni(), wms: map.hasLayer(katastrLayer), kat: visSettings.showKatastr })")
        ok('K1 z15: vektor neaktivní, WMS katastr zůstává, nic se nestahuje', k1['kat'] and not k1['a'] and k1['wms'] and R['dotazy'] == 0, [k1, R])

        R['zdrzeni'] = 2.5
        await page.evaluate("() => map.setView([%f, %f], 17, { animate: false })" % (LAT, LNG))
        await page.wait_for_timeout(1300)
        k2a = await page.evaluate("() => ({ a: AGMapaParcely.aktivni(), wms: map.hasLayer(katastrLayer), busy: AGMapaParcely.stat().busy })")
        ok('K2a během stahování (pomalý RÚIAN) je WMS na mapě, vektor ještě neaktivní', k2a['busy'] and k2a['wms'] and not k2a['a'], k2a)
        ok('K2b po stažení: vektor aktivní, WMS pryč, parcely v paměti', await T.cekej(page, "AGMapaParcely.aktivni() && !map.hasLayer(katastrLayer) && AGMapaParcely.pocet() > 0", 30),
           await page.evaluate("() => [AGMapaParcely.aktivni(), map.hasLayer(katastrLayer), AGMapaParcely.stat()]"))
        R['zdrzeni'] = 0

        R['chyba'] = True
        await page.evaluate("() => map.setView([%f, %f], 17, { animate: false })" % (LAT + 0.02, LNG + 0.03))
        await T.cekej(page, "AGMapaParcely.stat().chyby > 0 && !AGMapaParcely.stat().busy", 20)
        await page.wait_for_timeout(500)
        k3 = await page.evaluate("() => ({ a: AGMapaParcely.aktivni(), wms: map.hasLayer(katastrLayer), st: AGMapaParcely.stat() })")
        ok('K3 RÚIAN selže v novém místě: WMS zůstane, vektor neaktivní', k3['wms'] and not k3['a'], k3)
        R['chyba'] = False

        R['strop'] = True
        n0 = R['dotazy']
        await page.evaluate("() => map.setView([%f, %f], 18, { animate: false })" % (LAT - 0.02, LNG - 0.03))
        ok('K4 strop stran: obdélník se rozpůlí a dotáhne, výřez celý → vektor aktivní, WMS pryč',
           await T.cekej(page, "AGMapaParcely.aktivni() && !map.hasLayer(katastrLayer) && !AGMapaParcely.stat().busy", 60),
           [R['dotazy'] - n0, await page.evaluate("() => [AGMapaParcely.aktivni(), map.hasLayer(katastrLayer), AGMapaParcely.stat()]")])
        ok('K4b rozpůlení opravdu proběhlo (víc dotazů než 6 stran jednoho obdélníku)', R['dotazy'] - n0 > 6, R['dotazy'] - n0)
        R['strop'] = False
        await page.evaluate("() => toggleKatastr()")
        await page.evaluate("() => map.setView([%f, %f], 17, { animate: false })" % (LAT, LNG))
        await page.wait_for_timeout(600)

        # ---------------- P: panel ----------------
        await page.evaluate("() => document.getElementById('dock-vice-btn').click()")
        await T.cekej(page, "!!document.querySelector('#ms-tabs [data-ms-tab=\"podklad\"]')", 10)
        vys = {}
        for t in ('podklad', 'vrstvy'):
            await page.evaluate("(t) => document.querySelector('#ms-tabs [data-ms-tab=\"' + t + '\"]').click()", t)
            await page.wait_for_timeout(700)
            vys[t] = await page.evaluate("(t) => { const s = document.querySelector('#map-sheet section[data-ms-tab=\"' + t + '\"]'); const vid = e => e && e.getBoundingClientRect().height > 0;"
                                         " return { h: Math.round(document.getElementById('map-sheet').getBoundingClientRect().height),"
                                         " karty: [...s.querySelectorAll('.ms-pod .ms-pod-c')].filter(vid).map(b => b.id), kat: !!s.querySelector('#btn-katastr'),"
                                         " rot: vid(s.querySelector('#ms-rot')), zeme: !!s.querySelector('#ms-zeme'), parc: !!s.querySelector('#ms-parcely') }; }", t)
        ok('P1 Podklad = Mapa + Ortofoto + otáčení; Vrstvy = Katastr + Parcely + Země měření',
           vys['podklad']['karty'] == ['ms-base-vektor', 'btn-baselayer'] and vys['podklad']['rot'] and not vys['podklad']['kat']
           and vys['vrstvy']['kat'] and vys['vrstvy']['parc'] and vys['vrstvy']['zeme'], vys)
        hp, hv = vys['podklad']['h'], vys['vrstvy']['h']
        await page.evaluate("() => document.getElementById('btn-katastr').click()")
        await page.wait_for_timeout(600)
        zap = await page.evaluate("() => visSettings.showKatastr && document.getElementById('btn-katastr').classList.contains('ctrl-active')")
        ok('P2 patra zhruba stejně vysoká, Katastr ve Vrstvách se klepnutím zapne', max(hp, hv) <= 1.34 * min(hp, hv) and zap, [hp, hv, zap])
        await page.evaluate("() => document.getElementById('btn-katastr').click()")
        await page.evaluate("() => { const x = document.getElementById('map-ctrl-close') || document.querySelector('#map-sheet .ms-close'); if (x) x.click(); }")

        # ---------------- N: nastavení ----------------
        await page.evaluate("() => openSettings()")
        await page.wait_for_timeout(900)
        pod = await page.evaluate("() => Object.fromEntries([...document.querySelectorAll('.set-cat[data-tab]')].map(b => [b.getAttribute('data-tab'), (b.querySelector('small') || {}).textContent || '']))")
        ok('N3 podtitulky sekcí bez trasy, hlídače, jednoduchého režimu a návodu',
           not any(w in ' '.join(pod.values()) for w in ('trasa', 'hlídač', 'jednoduchý režim', 'návod', 'gesta', 'přichytávání')), pod)
        schovane = {}
        for tab, sels in (('tab-ovladani', ['.st-row:has(#s-tool-sort)']), ('tab-vykon', ['.st-row:has(#agp-gps)']),
                          ('tab-mapa', ['#s-zeme-sim', '#s-mapa-vektor-vice']), ('tab-ucet', ['#set-mirror-ag-prehled-menu-btn'])):
            await page.evaluate("(t) => switchTab(t, document.querySelector('.set-cat[data-tab=\"' + t + '\"]'))", tab)
            await page.wait_for_timeout(500)
            for s in sels:
                schovane[s] = await page.evaluate(VIDET, s)
        ok('N1 schované: řazení nástrojů, GPS v nástrojích, simulace země, adresa dat mapy, Co je v Pro', not any(schovane.values()), schovane)
        zust = {}
        for tab, sels in (('tab-ovladani', ['#s-lefthand', '#s-vibration']), ('tab-vykon', ['#agp-enabled']),
                          ('tab-mapa', ['#s-zeme']), ('tab-vzhled', ['#ag-lang-sel']), ('tab-udrzba', ['#ag-zu-ted']), ('tab-ucet', ['#agv-set-btn'])):
            await page.evaluate("(t) => switchTab(t, document.querySelector('.set-cat[data-tab=\"' + t + '\"]'))", tab)
            await page.wait_for_timeout(500)
            for s in sels:
                zust[s] = await page.evaluate("(sel) => { const e = document.querySelector(sel); if (!e) return false; const r = (e.closest('.st-row') || e).getBoundingClientRect(); return r.width > 0 && r.height > 0; }", s)
        ok('N2 zůstává: levá ruka, vibrace, Šetřit baterii, Země měření, jazyk, záloha, konzole vlastníka', all(zust.values()), zust)
        await page.evaluate("() => { const m = document.getElementById('settings-modal'); if (m) m.style.display = 'none'; }")

        # ---------------- U: co lidi používají ----------------
        await page.evaluate("() => localStorage.removeItem('agHlaseniNastroje_v1')")
        await page.evaluate("() => document.querySelector('.dock-btn[onclick^=\"openNewPointModal\"]').click()")
        await page.wait_for_timeout(1700)
        await page.evaluate("() => { if (typeof closeCustomModal === 'function') closeCustomModal(); }")
        await page.evaluate("() => document.querySelector('.dock-btn[onclick^=\"openManageModal\"]').click()")
        await page.wait_for_timeout(1700)
        await page.evaluate("() => { if (typeof closeManageModal === 'function') closeManageModal(); }")
        await page.evaluate("() => showDetails(arPoints[0], 30)")
        await T.cekej(page, "!!document.querySelector('#ag-kb-acts [data-a=\"nav\"]')", 20)
        await page.wait_for_timeout(1600)
        await page.evaluate("() => document.querySelector('#ag-kb-acts [data-a=\"nav\"]').click()")
        await page.wait_for_timeout(1600)
        await page.evaluate("() => { viewMode = 'ar'; applyViewMode(); }")
        await page.wait_for_timeout(2500)
        await page.evaluate("() => { viewMode = 'map'; applyViewMode(); }")
        await page.wait_for_timeout(1700)
        poc = await page.evaluate("() => window.AGHlaseni ? AGHlaseni.pocty() : null")
        ok('U1 základní úkony se počítají pod klíči z:… (Nový bod, Mé body, karta, Doveď mě, AR)',
           poc and all(k in poc for k in ('z:novy-bod', 'z:me-body', 'z:dovedme', 'z:pohled-ar')) and any(k.startswith('z:karta') for k in poc), poc)

        await page.evaluate("() => AGVlastnik.open()")
        await page.wait_for_timeout(800)
        await page.evaluate("() => { const b = [...document.querySelectorAll('.agv-it')].find(x => /Grafy/.test(x.textContent)); b.click(); }")
        u2 = await T.cekej(page, "/Základ: Nový bod — otevřít/.test(document.body.textContent) && /Základ: Doveď mě/.test(document.body.textContent)", 20)
        ok('U2 konzole vlastníka popíše klíče z:… česky (Základ: …)', u2, await page.evaluate("() => (document.querySelector('.agvp-g') || document.body).textContent.slice(0, 300)"))
        await page.evaluate("() => { try { AGVlastnik.close(); } catch (e) {} AGVlastnik.open(); }")
        await page.wait_for_timeout(800)
        await page.evaluate("() => { const b = [...document.querySelectorAll('.agv-it')].find(x => /Přehled užívání/.test(x.textContent)); b.click(); }")
        await page.wait_for_timeout(1500)
        u3 = await page.evaluate("() => ({ chybi: /Modul není v aplikaci/.test(document.body.textContent), fn: typeof window.agOpenMojeAktivita })")
        ok('U3 konzole: Přehled užívání se otevře (moje-aktivita.js je v Základu)', not u3['chybi'] and u3['fn'] == 'function', u3)

        ok('Z bez chyb stránky', not chyby, chyby[:5])
        await ctx.close()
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
    n = sum(1 for _, p, _ in vysledky if p)
    print('\n%d/%d OK' % (n, len(vysledky)))
    for j, p, d in vysledky:
        if not p:
            print('  CHYBA', j, str(d)[:300])
    sys.exit(0 if n == len(vysledky) else 1)


if __name__ == '__main__':
    main()
