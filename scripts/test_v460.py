# -*- coding: utf-8 -*-
u"""Regrese k v460 (1. 1. 2027): hledání parcely podle katastru a výpadek katastru.

  P1  rozpoznání zápisu: „12/3 Lhota", „p. č.", „parcela", „Lhota 12/3" (parcela i adresa); „Lhota 12" zůstává adresa
  P2  katastr přesně toho jména je první, i když jich stejně začíná přes padesát (dřív se v prvních 20 vůbec neobjevil)
  P3  bez háčků: „zizkov", „usti nad labem"; cizí jména, která jen sedí na zástupné znaky, se nepletou
  P4  parcela neexistuje → řekne to, a adresy nevydává za parcely
  P5  „Lhota 12/3": adresa i parcela, parcela jen v katastru přesně toho jména
  K1  výpadek při klepnutí do mapy: srozumitelná věta bez technických hlášek
  K2  hranice se po výpadku dotáhnou samy, bez pohnutí mapou
"""
import json
import os
import re
import sys
import asyncio
from urllib.parse import unquote_plus

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import test_mapa_vektor as T  # noqa: E402
import test_v448 as V  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9600)
KU = {100 + i: u'Lhota u Místa %d' % i for i in range(52)}
KU.update({744409: u'Lhota', 727415: u'Žižkov', 797596: u'Žižkovo Pole', 660761: u'Jirkov', 695998: u'Miskovice', 774871: u'Ústí nad Labem', 300: u'Lhotka'})
PARC = {'12/3': [105, 744409, 300], '120': [797596, 727415, 774871]}
stav = {'vypadek': False}
vysledky = []


def ok(jmeno, podminka, detail=''):
    vysledky.append(bool(podminka))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:900]), flush=True)


def like(vzor, text):
    return re.match('^' + ''.join('.*' if c == '%' else '.' if c == '_' else re.escape(c) for c in vzor) + '$', text.upper()) is not None


async def sit(route, request):
    u = unquote_plus(request.url)
    hl = {'access-control-allow-origin': '*'}
    if 'photon.komoot.io' in u:
        f = [{'geometry': {'coordinates': [T.LNG, T.LAT]}, 'properties': {'street': 'Lhota', 'housenumber': '12/3', 'city': 'Lhota', 'countrycode': 'CZ'}}]
        await route.fulfill(json={'features': f if 'Lhota' in u else []}, headers=hl)
        return
    m = re.search(r'RUIAN.*MapServer/(\d+)/query', u)
    if not m:
        await V.route_vse(route, request)
        return
    if stav['vypadek']:
        await route.fulfill(status=200, body='<html>odstavka</html>', content_type='text/html', headers=hl)
        return
    v, f = int(m.group(1)), []
    kolik = int((re.search(r'resultRecordCount=(\d+)', u) or [0, '1000'])[1])
    if v == 7 and 'LIKE' in u:
        vz = re.findall(r"LIKE '([^']*)'", u)
        f = [{'attributes': {'kod': k, 'nazev': n}} for k, n in KU.items() if any(like(x, n) for x in vz)]
    elif v == 5 and 'cisloparcely=' in u:
        c, ids = re.search(r"cisloparcely='([^']*)'", u)[1], [int(x) for x in re.search(r'IN \(([\d,]*)\)', u)[1].split(',')]
        f = [{'attributes': {'id': k, 'cisloparcely': c, 'druhcislovanikod': 2, 'vymeraparcely': 100, 'katastralniuzemi': k, 'zdroj': 1},
              'geometry': {'rings': [[[14.4, 50.1], [14.401, 50.1], [14.401, 50.101], [14.4, 50.1]]]}} for k in PARC.get(c, []) if k in ids]
    elif v == 5:
        f = [{'attributes': {'id': 9, 'cisloparcely': '9', 'zdroj': 1}, 'geometry': {'rings': [[[T.LNG - .001, T.LAT - .001], [T.LNG + .001, T.LAT - .001], [T.LNG + .001, T.LAT + .001], [T.LNG - .001, T.LAT - .001]]]}}]
    await route.fulfill(body=json.dumps({'features': f[:kolik]}), content_type='application/json', headers=hl)


async def beh(url):
    from playwright.async_api import async_playwright
    chyby = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, service_workers='block',
                                   geolocation={'latitude': T.LAT, 'longitude': T.LNG, 'accuracy': 4}, permissions=['geolocation'])
        p = await ctx.new_page()
        p.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        await p.route('**/*', sit)
        await p.add_init_script(T.INIT + "localStorage.removeItem('agPlnaVerze_v1');localStorage.setItem('agZemeUvod_v1','CZ');")
        try:
            await p.goto(url, wait_until='domcontentloaded', timeout=60000)
            await T.cekej(p, "document.body && document.body.classList.contains('app-started') && window.AGPozemek && window.AGParcelaKlik && window.AGMapaParcely && window.AGMrizka", 60)
            r = await p.evaluate("qs => qs.map(q => { const c = AGPozemek.cisloParcely(q); return c && [c.st ? 1 : 0, c.cislo, c.ku, c.otoceno ? 1 : 0].join('|'); })",
                                 ['12/3 Lhota', 'st. 45, k. ú. Horní Lhota', 'p. č. 12/3, k. ú. Lhota', 'parcela st. 45 Lhota', 'parc. č. 120 Žižkov', 'Lhota 12/3', 'Lhota st. 45/1', 'Lhota 12', 'Lhota', 'Nám. 1. máje 5'])
            ok('P1 zápis parcely a adresy', r == ['0|12/3|Lhota|0', '1|45|Horní Lhota|0', '0|12/3|Lhota|0', '1|45|Lhota|0', '0|120|Žižkov|0', '0|12/3|Lhota|1', '1|45/1|Lhota|1', None, None, None], r)

            async def hledej(q):
                await p.evaluate("() => AGPozemek.otevri('hledat')")
                await p.fill('#ag-mp input', q)
                await p.evaluate("() => document.querySelector('#ag-mp form button').click()")
                await T.cekej(p, "!/^Hledám/.test(document.querySelector('#ag-mp .s').innerText)", 15)
                return await p.evaluate("() => [[...document.querySelectorAll('#ag-mp .v')].map(e => e.innerText.replace('\\n', ' | ')), document.querySelector('#ag-mp .s').innerText]")
            r = (await hledej('12/3 Lhota'))[0]
            ok('P2 přesný katastr první, podobné až za ním', r == ['Parcela 12/3 | k.ú. Lhota', 'Parcela 12/3 | k.ú. Lhota u Místa 5'], r)
            a, b = (await hledej('120 zizkov'))[0], (await hledej('120 usti nad labem'))[0]
            ok('P3 bez háčků', a == ['Parcela 120 | k.ú. Žižkov', 'Parcela 120 | k.ú. Žižkovo Pole'] and b == ['Parcela 120 | k.ú. Ústí nad Labem'], [a, b])
            a, b = await hledej('777 Žižkov'), await hledej('777 Lhota')
            ok('P4 parcela není: řekne to', not a[0] and '777' in a[1] and 'Žižkov' in a[1] and len(b[0]) == 1 and 'jsem nenašel' in b[1] and 'adresy' in b[1], [a, b])
            r = (await hledej('Lhota 12/3'))[0]
            ok('P5 adresa i parcela', len(r) == 2 and 'Lhota 12/3' in r[0] and r[1] == 'Parcela 12/3 | k.ú. Lhota', r)
            await p.evaluate("() => AGPozemek.zavri()")

            stav['vypadek'] = True
            await p.evaluate("([a, b]) => AGParcelaKlik.tap(a, b)", [T.LAT, T.LNG])
            await T.cekej(p, "!/Hledám/.test(document.querySelector('#agpk-body').innerText)", 15)
            r = await p.evaluate("() => document.querySelector('#agpk-body').innerText")
            ok('K1 výpadek srozumitelně', 'Katastr teď neodpovídá' in r and 'JSON' not in r and 'token' not in r, r)
            await p.evaluate("() => AGParcelaKlik.close()")
            await p.evaluate("([a, b]) => { document.getElementById('map').classList.add('base-vektor'); if (!visSettings.showKatastr) toggleKatastr(); map.setView([a, b], 18, { animate: false }); }", [T.LAT, T.LNG])
            je = await T.cekej(p, "AGMapaParcely.stat().chyby > 0", 20)
            stav['vypadek'] = False
            ok('K2 hranice se po výpadku dotáhnou samy', je and await T.cekej(p, "AGMapaParcely.pocet() > 0 && AGMapaParcely.aktivni()", 40), await p.evaluate("() => AGMapaParcely.stat()"))
        except Exception as e:
            ok('běh proběhne', False, repr(e))
        ok('Z  žádná chyba stránky', not chyby, chyby)
        await br.close()


def main():
    srv, url = T.server(PORT)
    try:
        asyncio.run(beh(url))
    finally:
        srv.terminate()
    print('\n%d/%d OK' % (sum(vysledky), len(vysledky)))
    return 0 if vysledky and all(vysledky) else 1


if __name__ == '__main__':
    sys.exit(main())
