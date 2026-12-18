# -*- coding: utf-8 -*-
u"""JEDNODUCHÝ REŽIM V CIZÍM JAZYCE (18. 12. 2026, příprava vydání v Google Play v angličtině).

Jazykový průchod 1. 12. 2026 (8 jazyků × všechny nástroje) procházel plnou appku — obrazovky
jednoduchého režimu ne. Při focení anglických snímků se tam ukázalo „Místopis pro příští
dohledání". Tahle sada projde v angličtině VŠECHNY obrazovky režimu a hledá českou diakritiku:

  domů · karta bodu · vrstvy · nástroje · nový bod (Z GPS, Ručně, místopis) · seznam · navigace ·
  zpřesnit GPS (krok 1)

  B1  nikde žádná čeština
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

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9149)
JAZ = next((a for a in sys.argv[1:] if not a.isdigit()), 'en')
VYSLEDKY = []
# vlastní jména (data, ne text appky)
POVOLENO = {'ČÚZK', 'RÚIAN', 'Křovák', 'Náměstí', 'Míru', 'Slezská', 'Korunní', 'Blanická', 'Šumavská', 'Římská', 'Sázavská', 'Bělehradská', 'Francouzská', 'Vinohradská'}
CZ = re.compile(r'[ěščřžýůďťňĚŠČŘŽÝŮĎŤŇ]')
DOMU = """() => { for (let i = 0; i < 4 && AGJednoduchy.stranka() !== 'home'; i++) { const b = [...document.querySelectorAll('#ag-jr .jr-page.jr-vidno [data-jr-zpet]')][0]; if (b) b.click(); } return AGJednoduchy.stranka(); }"""
SBER = """() => { const out = new Set(); const root = document.getElementById('ag-jr'); if (!root) return [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t.length < 3 || !/[ěščřžýůďťňĚŠČŘŽÝŮĎŤŇ]/.test(t)) continue; const el = n.parentElement;
    if (!el || el.closest('script,style,svg,textarea,input,.leaflet-container,#map,.maplibregl-map')) continue;
    let p = el, hid = false; while (p && p !== document.body) { const cs = getComputedStyle(p); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) { hid = true; break; } p = p.parentElement; } if (hid) continue;
    const r = el.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) continue; out.add(t.slice(0, 160)); }
  return [...out]; }"""


def ok(jmeno, podminka, detail=''):
    VYSLEDKY.append(bool(podminka))
    print(('OK    ' if podminka else 'CHYBA ') + jmeno + ('' if podminka else '  -- ' + str(detail)[:2500]))


def cesky(s):
    s = re.sub(r'"[^"]*("|$)|„[^“]*(“|$)', ' ', s)
    return [w for w in re.findall(r'[\wÀ-ž]+', s) if CZ.search(w) and w not in POVOLENO]


async def sber(page):
    a = set(await page.evaluate(SBER))
    await page.wait_for_timeout(900)
    b = set(await page.evaluate(SBER))
    return sorted(s for s in (a & b) if cesky(s))


async def beh(url):
    async with async_playwright() as p:
        br = await p.chromium.launch()
        ctx = await br.new_context(locale='en-GB', viewport={'width': 393, 'height': 852}, service_workers='block', has_touch=True, is_mobile=True,
                                   geolocation={'latitude': V.LAT, 'longitude': V.LNG, 'accuracy': 3}, permissions=['geolocation'])
        page = await ctx.new_page()
        chyby = []
        page.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        await page.route('**/*', V.route_vse)
        body = ('[' + ','.join('{"id":"cp_j%d","name":"T-%d","lat":%f,"lng":%f,"cat":"CUSTOM","type":"custom","vyska":250.1}' % (i, i, V.LAT + 0.0003 * i, V.LNG + 0.0004 * i) for i in range(1, 4)) + ']')
        await page.add_init_script(boot(tarif='pro') + "localStorage.setItem('agZemeUvod_v1','CZ'); localStorage.setItem('agJednoduchy_v1','1');"
                                   "localStorage.setItem('agJazyk_v1','%s'); localStorage.setItem('agLang','%s'); localStorage.setItem('agDomov_v1', JSON.stringify({auto:false}));"
                                   "localStorage.setItem('agJrDoba_v1','5'); localStorage.setItem('default_arCustomPoints12', %r);" % (JAZ, JAZ, body))
        await page.goto(url, wait_until='domcontentloaded', timeout=90000)
        await V.cekej(page, "document.body.classList.contains('ag-jr-on') && window.AGJazyk && AGJazyk.get() === '%s'" % JAZ, 60)
        await page.wait_for_timeout(1500)
        zavri = "() => document.querySelectorAll('.ag-dlg-overlay.open .ag-dlg-btn:not(.ag-ok)').forEach(b => b.click())"
        await page.evaluate(zavri)
        nalez = {}

        async def misto(nazev):
            z = await sber(page)
            if z:
                nalez[nazev] = z

        await misto('domů')
        await page.evaluate("() => AGJednoduchy.otevriKartu('cp_j1')")
        await page.wait_for_timeout(700)
        await misto('karta bodu')
        await page.evaluate("() => { const k = document.getElementById('ag-jr-karta'); if (k) k.hidden = true; }")
        await page.click('#ag-jr-vrstvy-btn')
        await page.wait_for_timeout(500)
        await misto('vrstvy')
        await page.click('#ag-jr-vrstvy-btn')
        await page.evaluate("() => AGJednoduchy.nastroje()")
        await page.wait_for_timeout(800)
        await misto('nástroje')
        await page.evaluate("() => { const b = document.getElementById('ag-jr-nas-zavri'); if (b) b.click(); }")
        await page.click('#ag-jr-pridat')
        await page.wait_for_timeout(500)
        await misto('nový bod')
        await page.evaluate("() => { window.terrainElevAsync = () => Promise.resolve(250.2); }")
        await page.click('#ag-jr-zgps')
        await V.cekej(page, "!document.getElementById('ag-jr-ulozit').disabled", 15)
        await page.wait_for_timeout(600)
        await page.evaluate("() => { const d = document.getElementById('ag-jr-pole'); if (d) d.open = true; }")
        await page.wait_for_timeout(500)
        await misto('nový bod: změřeno + místopis')
        await page.click('#ag-jr-zruky')
        await page.wait_for_timeout(400)
        await misto('nový bod: ručně')
        await page.evaluate(DOMU)
        await page.click('#ag-jr-jit')
        await page.wait_for_timeout(700)
        await misto('seznam')
        await page.evaluate("() => { const r = document.querySelector('#ag-jr-seznam [data-id], #ag-jr-seznam button'); if (r) r.click(); }")
        await page.wait_for_timeout(1200)
        await misto('navigace')
        await page.evaluate(DOMU)
        # průvodce Zpřesnit GPS (Vrstvy → Zpřesnit GPS chůzí po hraně), krok 1
        await V.cekej(page, "!!window.AGProZamky && !AGProZamky.zamceno('kalibrace-hranou')", 20)
        await page.click('#ag-jr-vrstvy-btn')
        await page.click('#ag-jr-vrstvy [data-vr="hrana"]')
        await V.cekej(page, "AGJednoduchy.stranka() === 'hr'", 10)
        await page.wait_for_timeout(600)
        await misto('zpřesnit GPS')
        await page.evaluate(DOMU)
        ok('A1 režim běží a průchod se dostal až na konec', await page.evaluate("() => AGJednoduchy.zapnuto()"))
        ok('B1 žádná čeština v jednoduchém režimu (%d míst)' % sum(len(v) for v in nalez.values()), not nalez,
           '\n' + '\n'.join('  %s: %s' % (k, ' | '.join(v[:6])) for k, v in nalez.items()))
        ok('Z bez chyb stránky', not chyby, chyby[:5])
        await br.close()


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
