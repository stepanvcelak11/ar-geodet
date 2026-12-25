# -*- coding: utf-8 -*-
u"""ZÁKLAD (v444, js/zaklad.js) — osekaná appka pro vydání.

Uživatel 23. 12. 2026: nechat přidávání bodů, seznam bodů, nastavení, mapu s katastrem a stylem
mapy, vrstvy (ortofoto) a bod v AR, v mapě a ve splitu; ostatní schovat a vracet na požádání.

  Z1  základ je zapnutý: pravý sloupec Body · Nový bod · Vrstvy · Nastavení, Nástroje schované
  Z2  schované moduly se nestáhnou (Hledání bodu, Jednoduchý režim, tachymetrie, brutální GPS…),
      základní ano (karta bodu, fotky bodů, panel mapy, vlastní mapa, cíl navigace)
  B1  nový vlastní bod z formuláře (S-JTSK) se uloží a je v Mé body
  B2  Nový bod: jen Z průměru GPS a Z mapy (OCR a Přesná GPS schované)
  K1  karta vlastního bodu: Doveď mě funguje, Kontrolní bod / Opravit GPS / Průvodce hledáním nejsou
  K2  karta úředního bodu: Doveď mě, souřadnice, odkaz na geodetické údaje ČÚZK
  M1  Mapa a vrstvy: Podklad (Mapa, Ortofoto, Katastr) a Vrstvy, záložka Nástroje není
  V1  zobrazení mapa → AR → split (both) bez chyby
  N1  Nastavení se otevře
  O1  vlastník má v menu „Plná verze"; po přepnutí je appka plná (Nástroje zpět), a zase zpátky
  Z   bez chyb stránky
"""
import os
import sys
import asyncio

sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ag_boot import boot  # noqa: E402
import test_v329 as V  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9176)
VYSLEDKY = []


def ok(jmeno, podminka, detail=''):
    VYSLEDKY.append(bool(podminka))
    print(('OK    ' if podminka else 'CHYBA ') + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


VIDET = "(sel) => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden'; }"
STAZENO = "() => performance.getEntriesByType('resource').map(e => e.name.split('?')[0]).filter(n => /\\/js\\//.test(n)).map(n => 'js/' + n.split('/js/').pop())"
ZAKLAD = "localStorage.removeItem('agPlnaVerze_v1');"   # ag_boot zapíná plnou verzi — tady ji ruší
# ag_boot při každém načtení znovu zapne plnou verzi; přepínač vlastníka ale stránku znovu načte.
# Stav přepínače proto přežije reload přes sessionStorage (poprvé = základ).
PREZIJ = ("(function () { var v = sessionStorage.getItem('_pv');"
          " if (v === '1') localStorage.setItem('agPlnaVerze_v1', '1'); else localStorage.removeItem('agPlnaVerze_v1');"
          " addEventListener('pagehide', function () { sessionStorage.setItem('_pv', localStorage.getItem('agPlnaVerze_v1') || '0'); }); })();")


async def hlavni(url):
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 393, 'height': 852}, has_touch=True, is_mobile=True, service_workers='block',
                                   geolocation={'latitude': V.LAT, 'longitude': V.LNG, 'accuracy': 4}, permissions=['geolocation', 'camera'])
        page = await ctx.new_page()
        chyby = []
        page.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        await page.route('**/*', V.route_vse)
        await page.add_init_script(boot(tarif='pro') + V.SEED + ZAKLAD + "localStorage.setItem('agViewMode','map'); localStorage.setItem('agZemeUvod_v1','CZ');")
        await page.goto(url, wait_until='domcontentloaded', timeout=90000)
        await V.cekej(page, "document.body.classList.contains('app-started') && !!window.AGZaklad && typeof showDetails === 'function'", 60)
        await V.cekej(page, "!!window.AGKartaBodu || !!document.querySelector('script[src*=\"karta-bodu-plus\"]')", 30)
        await page.wait_for_timeout(5000)

        sloupec = {k: await page.evaluate(VIDET, s) for k, s in (('nastroje', '#dock-nastroje-btn'), ('vrstvy', '#dock-vice-btn'))}
        tl = await page.evaluate("() => [...document.querySelectorAll('button')].filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && getComputedStyle(b).display !== 'none'; }).map(b => b.textContent.trim())")
        ok('Z1 základ: Body · Nový bod · Vrstvy · Nastavení, Nástroje schované',
           await page.evaluate("() => AGZaklad.aktivni() && document.documentElement.classList.contains('ag-zaklad')") and not sloupec['nastroje'] and sloupec['vrstvy']
           and all(x in tl for x in ('Body', 'Nový bod', 'Nastavení')), [sloupec, tl[:20]])

        st = await page.evaluate(STAZENO)
        pryc = [f for f in ('js/jednoduchy-rezim.js', 'js/tachymetrie.js', 'js/brutal-gps.js', 'js/hledani-bodu.js', 'js/tutorial-pro.js', 'js/epochy.js', 'js/vymenne-formaty.js') if f in st]
        chybi = [f for f in ('js/karta-bodu-plus.js', 'js/kalkulacka.js', 'js/mapa-panel.js', 'js/mapa-vektor.js', 'js/cil-navigace.js', 'js/zaklad.js') if f not in st]
        ok('Z2 schované moduly se nestáhnou, základní ano', not pryc and not chybi and not await page.evaluate("() => typeof window.agOpenHledani === 'function'"), [pryc, chybi])

        await page.evaluate("() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Nový bod'); b.click(); }")
        await V.cekej(page, "document.getElementById('custom-modal-overlay').style.display !== 'none' && document.getElementById('custom-modal-overlay').getBoundingClientRect().width > 0", 10)
        await page.evaluate("() => { const v = document.getElementById('nb-vic'); if (v && v.offsetHeight) v.click(); }")   # v448: pole jsou pod „Podrobnosti"
        await page.wait_for_timeout(300)
        pomocnici = await page.evaluate("() => [...document.querySelectorAll('#custom-modal-overlay .modal-body button')].filter(b => b.getBoundingClientRect().width > 0 && b.querySelector('span')).map(b => b.textContent.replace(/\\s+/g, ' ').trim())")
        ok('B2 Nový bod: Z průměru GPS a Z mapy, bez OCR a Přesné GPS',
           any('průměru' in x for x in pomocnici) and any(x == 'Z mapy' for x in pomocnici) and not any('OCR' in x or 'Přesná' in x for x in pomocnici), pomocnici)
        yx = await page.evaluate("() => agMistniPole(arPoints.find(p => p.id === 'p_ppbp').lat + 0.0002, arPoints.find(p => p.id === 'p_ppbp').lng)")
        await page.fill('#custom-name', 'Z-777')
        await page.evaluate("(yx) => { const y = document.getElementById('custom-y') || document.getElementById('custom-sjtsk-y'); const x = document.getElementById('custom-x') || document.getElementById('custom-sjtsk-x'); y.value = yx[0].toFixed(2); x.value = yx[1].toFixed(2); y.dispatchEvent(new Event('input', {bubbles: true})); x.dispatchEvent(new Event('input', {bubbles: true})); }", yx)
        await page.evaluate("() => { const b = [...document.querySelectorAll('#custom-modal-overlay button')].find(b => b.textContent.trim() === 'Uložit'); b.click(); }")
        await V.cekej(page, "persistentCustomPoints.some(p => p.name === 'Z-777')", 10)
        await page.evaluate("() => { document.querySelectorAll('.ag-dlg-overlay.open button').forEach(b => { if (/Uložit|Ano|Pokračovat/.test(b.textContent)) b.click(); }); }")
        await page.evaluate("() => openManageModal()")
        await page.wait_for_timeout(800)
        ok('B1 nový vlastní bod se uložil a je v Mé body', await page.evaluate("() => persistentCustomPoints.some(p => p.name === 'Z-777') && /Z-777/.test(document.getElementById('manage-list').textContent)"))
        ok('B1b Mé body: bez sdílení QR, export je', not await page.evaluate(VIDET, '#exp-share-qr') and await page.evaluate("() => !!document.getElementById('exp-fmt')"))
        await page.evaluate("() => closeManageModal()")

        await page.evaluate("() => { const p = arPoints.find(x => x.name === 'Z-777'); showDetails(p, 20); }")
        await V.cekej(page, "!!document.querySelector('#ag-kb-acts [data-a=\"nav\"]')", 30)
        await page.wait_for_timeout(600)
        k1 = {s: await page.evaluate(VIDET, s) for s in ('#ag-kb-acts [data-a="nav"]', '#ag-kb-acts [data-a="check"]', '#ag-kb-acts [data-a="ref"]', '#ag-kb-hledat', '#ag-kb-nastroje', '#ag-kb-hint')}
        await page.click('#ag-kb-acts [data-a="nav"]')
        await page.wait_for_timeout(500)
        cil = await page.evaluate("() => { const p = arPoints.find(x => x.name === 'Z-777'); return highlightedPointId === p.id; }")
        ok('K1 karta vlastního bodu: Doveď mě vede na bod; Kontrolní bod, Opravit GPS, Průvodce hledáním, Nástroje k bodu nejsou',
           k1['#ag-kb-acts [data-a="nav"]'] and cil and not any(v for k, v in k1.items() if 'nav' not in k), [k1, cil])
        await page.evaluate("() => closeBottomSheet()")
        await page.evaluate("() => showDetails(arPoints.find(p => p.id === 'p_ppbp'), 40)")
        await V.cekej(page, "!!document.querySelector('#ag-kb-acts [data-a=\"nav\"]') && /1047/.test(document.getElementById('det-body').textContent + (document.getElementById('det-title') || {}).textContent)", 30)
        await page.wait_for_timeout(1500)
        k2 = await page.evaluate("() => ({ t: document.getElementById('bottom-sheet') ? document.getElementById('bottom-sheet').textContent : document.body.textContent })")
        ok('K2 karta úředního bodu: Doveď mě, S-JTSK, geodetické údaje ČÚZK', 'Doveď mě' in k2['t'] and 'S-JTSK' in k2['t'] and 'geodetické údaje' in k2['t'].lower() and 'Průvodce hledáním' not in k2['t'], k2['t'][:400])
        await page.evaluate("() => closeBottomSheet()")

        await page.evaluate("() => document.getElementById('dock-vice-btn').click()")
        await V.cekej(page, "!!document.querySelector('#ms-tabs [data-ms-tab=\"podklad\"]')", 10)
        await page.evaluate("() => document.querySelector('#ms-tabs [data-ms-tab=\"podklad\"]').click()")
        await page.wait_for_timeout(600)
        m1 = await page.evaluate("() => ({ taby: [...document.querySelectorAll('#ms-tabs [data-ms-tab]')].map(b => b.getAttribute('data-ms-tab')), t: document.getElementById('map-sheet').textContent })")
        ok('M1 Mapa a vrstvy: Podklad (Mapa, Ortofoto, Katastr) + Vrstvy, bez záložky Nástroje',
           m1['taby'] == ['podklad', 'vrstvy'] and all(x in m1['t'] for x in ('Ortofoto', 'Katastr', 'Mapa')) and not await page.evaluate(VIDET, '#ms-trasa'), m1)
        await page.evaluate("() => { const x = document.getElementById('map-ctrl-close'); if (x) x.click(); }")

        for mode in ('ar', 'both', 'map'):
            await page.evaluate("(m) => { viewMode = m; localStorage.setItem('agViewMode', m); applyViewMode(); }", mode)
            await page.wait_for_timeout(900)
        ok('V1 mapa → AR → split → mapa bez chyby', not chyby, chyby)

        await page.evaluate("() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Nastavení'); b.click(); }")
        await page.wait_for_timeout(800)
        ok('N1 Nastavení se otevře', await page.evaluate(VIDET, '#settings-modal .modal-content'))
        await ctx.close()

        # vlastník: přepínač Plná verze ↔ Základ
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 393, 'height': 852}, service_workers='block')
        page = await ctx.new_page()
        page.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        await page.route('**/*', V.route_vse)
        await page.add_init_script(boot(tarif='pro') + PREZIJ + "localStorage.setItem('agVlastnik_v1','1'); localStorage.setItem('agZemeUvod_v1','CZ');")
        await page.goto(url, wait_until='domcontentloaded', timeout=90000)
        await V.cekej(page, "document.body.classList.contains('app-started') && !!document.getElementById('ag-zaklad-btn')", 60)
        pred = await page.evaluate("() => ({ z: AGZaklad.aktivni(), t: document.getElementById('ag-zaklad-btn').textContent })")
        async with page.expect_navigation(timeout=60000):
            await page.evaluate("() => { setTimeout(() => document.getElementById('ag-zaklad-btn').click(), 50); }")
        await V.cekej(page, "document.body.classList.contains('app-started') && !!window.AGZaklad && !!document.getElementById('ag-zaklad-btn')", 60)
        po = await page.evaluate("() => ({ z: AGZaklad.aktivni(), t: document.getElementById('ag-zaklad-btn').textContent, n: getComputedStyle(document.getElementById('dock-nastroje-btn')).display })")
        async with page.expect_navigation(timeout=60000):
            await page.evaluate("() => { setTimeout(() => document.getElementById('ag-zaklad-btn').click(), 50); }")
        await V.cekej(page, "document.body.classList.contains('app-started') && !!window.AGZaklad", 60)
        zpet = await page.evaluate("() => AGZaklad.aktivni() && localStorage.getItem('agPlnaVerze_v1') === null")
        ok('O1 vlastník: Plná verze zapne vše (Nástroje zpět), Zpět na základ vrátí osekanou',
           pred['z'] and 'Plná verze' in pred['t'] and not po['z'] and 'základ' in po['t'] and po['n'] != 'none' and zpet, [pred, po, zpet])
        await ctx.close()
        await br.close()
    ok('Z bez chyb stránky', not chyby, chyby)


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
