# -*- coding: utf-8 -*-
u"""VÝMĚNNÉ FORMÁTY + KRESBA Z KÓDŮ + PROTOKOL ZAKÁZKY (v443, js/vymenne-formaty.js)

  K1  kresba z kódů: plot,plot,plot/K,plot,plot → 2 linie (3 + 2 body); /K linii ukončí
  K2  budova/Z … budova/U → uzavřená linie, plocha čtverce 10×10 m ≈ 100 m²
  K3  bodové kódy (šachta) linii netvoří; šachta/Z s příponou ano
  G1  GSI-16: řádky „*110001+…", slova po 24 znacích, 81 = Y a 82 = X S-JTSK kladně v mm, 83 výška, 71 kód
  X1  LandXML: platné XML, CgPoint pro každý bod (sever východ výška), PlanFeature pro každou linii z kódů
  D1  DXF: vrstvy KOD_PLOT a KOD_BUDOVA, 3 POLYLINE, uzavřená budova (70 = 9)
  E1  posuvník exportu nabízí GSI-16 a LandXML
  P1  Protokol zakázky: tlačítko v Mé body, tabulka bodů, linie s plochou, náčrt se 4 liniemi
  P2  nástroj „Protokol zakázky" v registru
  P3  Tisk / PDF zavolá window.print, Uložit HTML dá samostatný HTML soubor
  Z   bez chyb stránky
"""
import os
import re
import sys
import asyncio

sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ag_boot import boot  # noqa: E402
import test_v329 as V  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9175)
VYSLEDKY = []


def ok(jmeno, podminka, detail=''):
    VYSLEDKY.append(bool(podminka))
    print(('OK    ' if podminka else 'CHYBA ') + jmeno + ('' if podminka else '  -- ' + str(detail)[:700]))


SEED_BODY = r"""() => {
  const k = Math.cos(V_LAT * Math.PI / 180), dl = m => m / 110540, dn = m => m / (111320 * k);
  const mk = (n, e, nm, kod, h) => ({ id: 'c_t' + nm, name: nm, lat: V_LAT + dl(n), lng: V_LNG + dn(e), cat: 'CUSTOM', type: 'custom', kod: kod, vyska: h, acc: 0.8, prov: { origin: 'gps-avg', n: 30, acc: 0.8 } });
  const P = [
    mk(0, 0, '501', 'plot', 250.1), mk(0, 5, '502', 'plot', 250.2), mk(0, 10, '503', 'plot/K', 250.3),
    mk(5, 0, '504', 'plot', 250.4), mk(5, 5, '505', 'plot', 250.5),
    mk(20, 20, '506', 'budova/Z', 251), mk(20, 30, '507', 'budova', 251), mk(30, 30, '508', 'budova', 251), mk(30, 20, '509', 'budova/U', 251),
    mk(40, 0, '510', 'šachta', 249), mk(41, 0, '511', 'šachta', 249),
    mk(50, 0, '512', 'šachta/Z', 249), mk(50, 3, '513', 'šachta/K', 249),
    mk(60, 0, '514', '', null)
  ];
  persistentCustomPoints.length = 0; P.forEach(p => persistentCustomPoints.push(p));
  window._cap = [];
  window.agShareOrDownload = (blob, name, mime) => blob.text().then(t => { window._cap.push({ name: name, mime: mime, t: t }); return 'download'; });
  return P.length;
}"""


async def hlavni(url):
    async with async_playwright() as p:
        br = await p.chromium.launch()
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 393, 'height': 852}, service_workers='block',
                                   geolocation={'latitude': V.LAT, 'longitude': V.LNG, 'accuracy': 4}, permissions=['geolocation'])
        page = await ctx.new_page()
        chyby = []
        page.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        await page.route('**/*', V.route_vse)
        await page.add_init_script(boot(tarif='pro') + V.SEED + "localStorage.setItem('agViewMode','map'); localStorage.setItem('agZemeUvod_v1','CZ');")
        await page.goto(url, wait_until='domcontentloaded', timeout=90000)
        await V.cekej(page, "document.body.classList.contains('app-started') && !!window.AGKresba && typeof window.exportPointsDXF === 'function' && !!window.AGSour", 60)
        n = await page.evaluate(SEED_BODY.replace('V_LAT', repr(V.LAT)).replace('V_LNG', repr(V.LNG)))

        L = await page.evaluate("() => AGKresba.linie().map(l => ({ kod: l.kod, n: l.body.map(b => b.name), u: l.uzavrena, d: l.delka, a: l.plocha }))")
        plot = [l for l in L if l['kod'] == 'plot']
        ok('K1 plot: 2 linie (501–503, 504–505), /K ukončí', [l['n'] for l in plot] == [['501', '502', '503'], ['504', '505']] and abs(plot[0]['d'] - 10) < 0.2, L)
        bud = [l for l in L if l['kod'] == 'budova']
        ok('K2 budova /Z … /U uzavřená, plocha ≈ 100 m², obvod ≈ 40 m', len(bud) == 1 and bud[0]['u'] and abs(bud[0]['a'] - 100) < 1.5 and abs(bud[0]['d'] - 40) < 0.4, bud)
        sach = [l for l in L if l['kod'] == 'šachta']
        ok('K3 šachta bez přípony linii netvoří, šachta/Z…/K ano', len(sach) == 1 and sach[0]['n'] == ['512', '513'] and len(L) == 4, L)

        await page.evaluate("() => exportPointsGSI()")
        await V.cekej(page, "window._cap.length >= 1", 10)
        g = await page.evaluate("() => window._cap[0]")
        rows = [r for r in g['t'].split('\r\n') if r]
        r0 = rows[0] if rows else ''
        slova = r0[1:].split(' ')[:-1] if r0 else []
        m = await page.evaluate("() => agMistniPole(persistentCustomPoints[0].lat, persistentCustomPoints[0].lng)")
        w81 = next((w for w in slova if w.startswith('81')), '')
        w82 = next((w for w in slova if w.startswith('82')), '')
        ok('G1 GSI-16: *110001+…501, slova 24 znaků, 81=Y a 82=X kladně v mm, 83 výška, 71 kód',
           g['name'].endswith('.gsi') and len(rows) == n and r0.startswith('*110001+') and slova[0].endswith('501') and all(len(w) == 23 for w in slova)
           and w81[6] == '+' and abs(int(w81[7:]) - round(m[0] * 1000)) <= 1 and abs(int(w82[7:]) - round(m[1] * 1000)) <= 1
           and any(w.startswith('83..00+') and w.endswith('250100') for w in slova) and any(w.startswith('71....+') and w.endswith('plot') for w in slova),
           [g['name'], r0, m])

        await page.evaluate("() => exportPointsLandXML()")
        await V.cekej(page, "window._cap.length >= 2", 10)
        x = await page.evaluate("""() => { const t = window._cap[1].t; const d = new DOMParser().parseFromString(t, 'application/xml');
            const err = d.getElementsByTagName('parsererror').length; const cg = [...d.getElementsByTagName('CgPoint')];
            const c0 = cg[0] ? cg[0].textContent.trim().split(/\\s+/).map(Number) : [];
            const cad = AGSour.proCad(persistentCustomPoints[0].lat, persistentCustomPoints[0].lng);
            return { name: window._cap[1].name, err, n: cg.length, kod: cg[0] && cg[0].getAttribute('code'), pf: [...d.getElementsByTagName('PlanFeature')].map(f => f.getAttribute('code')),
                     dn: c0[0] - cad.y, de: c0[1] - cad.x, h: c0[2], epsg: (d.getElementsByTagName('CoordinateSystem')[0] || { getAttribute: () => '' }).getAttribute('epsgCode') }; }""")
        ok('X1 LandXML: platné, 14 CgPoint (sever východ výška), 4 PlanFeature z kódů, EPSG 5514',
           x['name'].endswith('.xml') and x['err'] == 0 and x['n'] == n and x['kod'] == 'plot' and sorted(x['pf']) == ['budova', 'plot', 'plot', 'šachta']
           and abs(x['dn']) < 0.002 and abs(x['de']) < 0.002 and abs(x['h'] - 250.1) < 0.001 and x['epsg'] == '5514', x)

        await page.evaluate("() => exportPointsDXF()")
        await V.cekej(page, "window._cap.length >= 3", 10)
        d = await page.evaluate("() => window._cap[2].t")
        dl = d.split('\n')
        polys = [i for i, v in enumerate(dl) if v.strip() == 'POLYLINE']
        flag_bud = None
        for i in polys:
            if dl[i + 2].strip() == 'KOD_BUDOVA':
                j = dl.index(' 70', i) if ' 70' in dl[i:] else None
                seg = [s.strip() for s in dl[i:i + 20]]
                k = seg.index('70') if '70' in seg else -1
                flag_bud = seg[k + 1] if k >= 0 else None
        ok('D1 DXF: vrstvy KOD_PLOT, KOD_BUDOVA, KOD_SACHTA, 4 POLYLINE, budova uzavřená (70 = 9)',
           'KOD_PLOT' in d and 'KOD_BUDOVA' in d and 'KOD_SACHTA' in d and len(polys) == 4 and flag_bud == '9' and d.count('SEQEND') == 4, [len(polys), flag_bud])

        e = await page.evaluate("() => { openManageModal && openManageModal(); agExpInit(); const s = document.getElementById('exp-fmt'); const out = []; for (let i = 0; i <= +s.max; i++) { s.value = i; agExpFmt(); out.push(document.getElementById('exp-fmt-name').textContent); } return out; }")
        ok('E1 posuvník exportu: GSI-16 (Leica) a LandXML', 'GSI-16 (Leica)' in e and 'LandXML' in e, e)

        await V.cekej(page, "!!document.getElementById('exp-protokol')", 10)
        await page.evaluate("() => document.querySelector('#manage-modal details.exp-menu').open = true")
        await page.click('#exp-protokol')
        await V.cekej(page, "document.getElementById('ag-pz') && document.getElementById('ag-pz').style.display === 'block'", 15)
        pz = await page.evaluate("""() => { const el = document.getElementById('ag-pz'); const t = [...el.querySelectorAll('table.pz-t')];
            return { radky: t[0] ? t[0].querySelectorAll('tbody tr').length : 0, linie: t[1] ? t[1].querySelectorAll('tbody tr').length : 0,
                     txt: el.textContent, plocha: t[1] ? [...t[1].querySelectorAll('tbody tr')].map(r => r.cells[4].textContent).filter(Boolean) : [], cesty: el.querySelectorAll('svg.pz-nacrt path[stroke="#0f766e"]').length }; }""")
        ok('P1 Protokol zakázky: 14 bodů, 4 linie, plocha budovy, náčrt se 4 liniemi',
           pz['radky'] == n and pz['linie'] == 4 and 'Linie z kódů' in pz['txt'] and len(pz['plocha']) == 1 and abs(float(pz['plocha'][0]) - 100) < 1.5 and pz['cesty'] == 4 and 'S-JTSK' in pz['txt'], {k: (v if k != 'txt' else v[:300]) for k, v in pz.items()})
        if os.environ.get('SHOT'):
            await page.screenshot(path=os.environ['SHOT'], full_page=False)

        reg = await page.evaluate("() => { const r = (window.AGReg && AGReg.all) ? AGReg.all() : []; const e = r.find && r.find(x => x.k === 'protokol-zakazky'); return !!e && typeof window.agOpenProtokolZakazky === 'function'; }")
        ok('P2 nástroj Protokol zakázky v registru', reg)

        await page.evaluate("() => { window._tisk = 0; window.print = () => { window._tisk++; }; }")
        await page.click('#ag-pz [data-pz="tisk"]')
        await page.click('#ag-pz [data-pz="html"]')
        await V.cekej(page, "window._cap.length >= 4", 10)
        h = await page.evaluate("() => ({ tisk: window._tisk, c: window._cap[3] })")
        ok('P3 Tisk / PDF volá print, Uložit HTML = samostatný dokument',
           h['tisk'] == 1 and h['c']['name'].endswith('.html') and h['c']['t'].startswith('<!DOCTYPE html>') and 'pz-dok' in h['c']['t'] and '#ag-pz' not in h['c']['t'], [h['tisk'], h['c']['name'], h['c']['t'][:200]])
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
