# -*- coding: utf-8 -*-
u"""DOBROVOLNÝ PŘÍSPĚVEK (18. 12. 2026, rozhodnutí vlastníka).

„Pro bude pro každého, kdo o něj požádá, a k tomu dostane možnost dobrovolně přispět — přes web."
Karta Pro (js/pro-karta.js) ukáže tomu, kdo Pro MÁ, tlačítko „Dobrovolně přispět autorovi" → QR
(SPAYD v Kč, EPC/GiroCode v €). V appce z Google Play NIKDY (platby mimo Play Billing). Údaje
účtu jen ze serveru (/config → prispevek, proměnné workeru PRISPEVEK_*).

  P1  s Pro a s údaji ze serveru: tlačítko je vidět
  P2  QR v Kč: SPAYD s IBAN, částkou 200 a zprávou
  P3  „vlastní částka": SPAYD bez částky
  P4  € (SEPA): EPC QR (BCD/002/SCT, příjemce, IBAN, EUR10.00)
  P5  v appce z Google Play (TWA) se příspěvek neukáže
  P6  bez údajů ze serveru se neukáže
  P7  bez Pro (Základ) se neukáže — Pro se žádá, nekupuje
  Z   bez chyb stránky
"""
import os
import sys
import json
import asyncio

sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ag_boot import boot  # noqa: E402
import test_v329 as V  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9150)
VYSLEDKY = []
CFG = {'iban': 'CZ6508000000192000145399', 'ucet': '19-2000145399/0800', 'prijemce': 'Ukazkovy Prijemce'}


def ok(jmeno, podminka, detail=''):
    VYSLEDKY.append(bool(podminka))
    print(('OK    ' if podminka else 'CHYBA ') + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


async def karta(br, url, tarif, extra, chyby):
    ctx = await br.new_context(locale='cs-CZ', viewport={'width': 393, 'height': 852}, service_workers='block')
    page = await ctx.new_page()
    page.on('pageerror', lambda e: chyby.append(str(e)[:200]))
    await page.route('**/*', V.route_vse)
    await page.add_init_script(boot(tarif=tarif) + "localStorage.setItem('agZemeUvod_v1','CZ'); " + extra)
    await page.goto(url, wait_until='domcontentloaded', timeout=90000)
    await V.cekej(page, "document.body.classList.contains('app-started') && !!window.AGProZamky", 60)
    await page.evaluate("() => document.querySelectorAll('.ag-dlg-overlay.open .ag-dlg-btn:not(.ag-ok)').forEach(b => b.click())")
    await page.evaluate("() => AGProZamky.prehled()")
    await V.cekej(page, "!!window.AGProKarta && !!document.querySelector('#ag-pro-modal.on .agp-acts')", 15)
    await page.wait_for_timeout(500)
    return ctx, page


async def beh(url):
    chyby = []
    zapis = "localStorage.setItem('agPrispevek_v1', %r);" % json.dumps(CFG)
    async with async_playwright() as p:
        br = await p.chromium.launch()
        ctx, page = await karta(br, url, 'pro', zapis, chyby)
        ok('P1 s Pro a s údaji ze serveru: tlačítko „Dobrovolně přispět autorovi"', await page.evaluate("() => !!document.querySelector('#ag-pro-modal .agp-prispet')"))
        await page.click('#ag-pro-modal .agp-prispet')
        await V.cekej(page, "!!document.querySelector('#agp-pr-qr img')", 10)
        q = await page.evaluate("() => document.getElementById('agp-pr-qr').getAttribute('data-qr')")
        ok('P2 QR v Kč: SPAYD s IBAN, částkou a zprávou', q == 'SPD*1.0*ACC:CZ6508000000192000145399*AM:200.00*CC:CZK*MSG:QTRIG PRISPEVEK*RN:Ukazkovy Prijemce', q)
        await page.click('#ag-pro-modal [data-c="0"]')
        q = await page.evaluate("() => document.getElementById('agp-pr-qr').getAttribute('data-qr')")
        ok('P3 vlastní částka: SPAYD bez částky', q.startswith('SPD*1.0*ACC:CZ65') and '*AM:' not in q, q)
        await page.click('#ag-pro-modal [data-m="EUR"]')
        q = await page.evaluate("() => document.getElementById('agp-pr-qr').getAttribute('data-qr')")
        ok('P4 € (SEPA): EPC QR', q.split('\n')[:8] == ['BCD', '002', '1', 'SCT', '', 'Ukazkovy Prijemce', 'CZ6508000000192000145399', 'EUR10.00'] and q.endswith('QTRIG prispevek'), repr(q))
        await ctx.close()

        ctx, page = await karta(br, url, 'pro', zapis + "localStorage.setItem('agTwa_v1','1');", chyby)
        ok('P5 v appce z Google Play (TWA) se příspěvek neukáže', await page.evaluate("() => !document.querySelector('#ag-pro-modal .agp-prispet')"))
        await ctx.close()
        ctx, page = await karta(br, url, 'pro', '', chyby)
        ok('P6 bez údajů ze serveru se neukáže', await page.evaluate("() => !document.querySelector('#ag-pro-modal .agp-prispet')"))
        await ctx.close()
        ctx, page = await karta(br, url, 'zaklad', zapis, chyby)
        ok('P7 bez Pro (Základ) se neukáže, je tam „Požádat o Pro"', await page.evaluate("() => !document.querySelector('#ag-pro-modal .agp-prispet') && !!document.querySelector('#ag-pro-modal .agp-zadost')"))
        await ctx.close()
        await br.close()
    ok('Z bez chyb stránky', not chyby, chyby[:5])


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
