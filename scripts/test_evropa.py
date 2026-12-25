# -*- coding: utf-8 -*-
u"""EVROPA PŘED GOOGLE PLAY (1. 12. 2026) — opravy z auditu „projdi celou appku".

  M  mapa na ostrovech mimo registr zemí: Azory → pt.pmtiles (dřív svet.pmtiles = 404,
     prázdná mapa), Kanáry → es díl, Madeira → pt
  Z  země na pobřeží: Split = Chorvatsko (dřív Bosna), systém HTRS96/TM
  P  hlášky serveru (špatné heslo, zamčený účet…) se v cizím jazyce ukážou přeložené
  R  Rumunsko: Stereo 70 sedí s PROJ (dřív 38 m vedle — obrácená znaménka rotací)
  D  dronové zóny: mimo Česko neotevírat českou mapu ŘLP, poradit
  K  karta „Měříš v zemi" ukazuje i výšku terénu (přesná / orientační); dlouhý dialog se vejde na malý telefon
  F  karta Pro: zdarma na žádost, bez „od roku 2027 za předplatné"
  Z9 bez chyb stránky
"""
import os
import sys
import asyncio

sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ag_boot import boot  # noqa: E402
import test_v329 as V  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9147)
VYSLEDKY = []


def ok(jmeno, podminka, detail=''):
    VYSLEDKY.append(bool(podminka))
    print(('OK    ' if podminka else 'CHYBA ') + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


async def misto(ctx, page, lat, lng):
    await ctx.set_geolocation({'latitude': lat, 'longitude': lng, 'accuracy': 5})
    await page.evaluate("(a) => { if (window.AGSour) AGSour.poloha(a[0], a[1], true); }", [lat, lng])
    await page.wait_for_timeout(600)


async def beh(url):
    async with async_playwright() as p:
        br = await p.chromium.launch()
        ctx = await br.new_context(locale='de-DE', viewport={'width': 393, 'height': 852}, service_workers='block',
                                   geolocation={'latitude': 37.7412, 'longitude': -25.6756, 'accuracy': 5}, permissions=['geolocation'])
        page = await ctx.new_page()
        chyby = []
        page.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        await page.route('**/*', V.route_vse)
        await page.add_init_script(boot(tarif='pro') + "localStorage.setItem('agZemeUvod_v1','CZ'); localStorage.setItem('agJazyk_v1','de'); localStorage.setItem('agLang','de');")
        await page.goto(url, wait_until='domcontentloaded', timeout=90000)
        ok('A0 start', await V.cekej(page, "document.body.classList.contains('app-started') && !!window.AGSour && AGSour.maHranice() && !!window.AGMapaVektor", 60))
        await V.cekej(page, "typeof userLat === 'number' && Math.abs(userLat - 37.74) < 0.01", 20)

        # ---- M mapa na ostrovech
        await misto(ctx, page, 37.7412, -25.6756)
        # mimo registr nechává appka poslední zemi; „jinde na světě" je ruční volba (Nastavení → Země)
        m = await page.evaluate("() => { AGSour.nastav('XX'); const r = [AGSour.kod(), AGMapaVektor.url(), AGSour.crs(37.7412, -25.6756).nazev]; AGSour.nastav('auto'); return r; }")
        ok('M1 Azory „jinde na světě": mapa z pt.pmtiles (ne neexistující svet), UTM 26N', m[0] == 'XX' and m[1].endswith('/pt.pmtiles') and '26' in m[2], m)
        await misto(ctx, page, 32.6669, -16.9241)
        m = await page.evaluate("() => [AGSour.kod(), AGMapaVektor.url(), AGSour.crs(32.6669, -16.9241).epsg]")
        ok('M2 Madeira: Portugalsko, mapa pt, systém UTM 28N (ne pevninský PT-TM06)', m[0] == 'PT' and m[1].endswith('/pt.pmtiles') and m[2] == 32628, m)
        await misto(ctx, page, 28.1235, -15.4363)
        m = await page.evaluate("() => [AGSour.kod(), AGSour.crs(28.1235, -15.4363).nazev]")
        ok('M3 Kanáry: Španělsko, ETRS89 / UTM 28N', m[0] == 'ES' and '28' in m[1], m)

        # ---- Z pobřeží
        await misto(ctx, page, 45.8150, 15.9819)      # Záhřeb
        await misto(ctx, page, 43.5081, 16.4402)      # Split
        z = await page.evaluate("() => [AGSour.kod(), agSys()]")
        ok('Z1 Split = Chorvatsko (HTRS96/TM), ne Bosna', z[0] == 'HR' and 'HTRS96' in z[1], z)
        await misto(ctx, page, 41.0082, 28.9784)
        ok('Z2 Istanbul = Turecko, ne Řecko', await page.evaluate("() => AGSour.kod()") == 'TR', await page.evaluate("() => AGSour.kod()"))

        # ---- P překlad hlášek serveru (DOM překladač)
        await page.evaluate("() => { const d = document.createElement('div'); d.id = 'ag-test-err'; d.className = 'err'; document.body.appendChild(d); d.textContent = 'x'; setTimeout(() => { d.textContent = 'Nesprávný kód nebo heslo.'; }, 50); }")
        ok('P1 „Nesprávný kód nebo heslo." se německy ukáže přeloženě', await V.cekej(page, "document.getElementById('ag-test-err').textContent === 'Falscher Code oder falsches Passwort.'", 5),
           await page.evaluate("() => document.getElementById('ag-test-err').textContent"))
        ok('P2 hlášky serveru jsou ve slovníku (zamčený účet, Pro, záloha)', await page.evaluate("""() => ['Účet je dočasně zamčený kvůli mnoha pokusům o přihlášení. Zkus to za 15 minut.', 'Tohle je ve verzi Pro.', 'Dnes už bylo záloh dost. Zítra zase.']
            .every(s => AGJazyk.t(s) !== s)"""))

        # ---- R Rumunsko
        r = await page.evaluate("() => { AGSour.nastav('RO'); const m = AGSour.doMistnich(44.4268, 26.1025); AGSour.nastav('auto'); return m; }")
        ok('R1 Bukurešť ve Stereo 70 sedí s PROJ (587904,32 / 325824,39) do 0,5 m', abs(r['x'] - 587904.32) < 0.5 and abs(r['y'] - 325824.39) < 0.5, r)
        # ---- D dronové zóny: DronView ŘLP pokrývá jen Česko
        d = await page.evaluate("""() => { let otevreno = null; const o = window.open; window.open = (u) => { otevreno = u; return null; };
            AGSour.nastav('FR'); window.openDronView(); window.open = o;
            const dlg = [...document.querySelectorAll('.ag-dlg-overlay.open')].map(x => x.innerText).join(' ');   // číst hned: změna země otevře vlastní kartu
            AGSour.nastav('auto');
            document.querySelectorAll('.ag-dlg-overlay.open .ag-dlg-btn').forEach(b => b.click());
            return { otevreno, dlg }; }""")
        ok('D1 dronové zóny ve Francii neotevřou českou mapu ŘLP, ale poradí (německy)', d['otevreno'] is None and 'Tschechien' in d['dlg'] and 'Frankreich' in d['dlg'], d)
        # ---- K karta „Měříš v zemi": i výška terénu (7. 12. 2026, oznámení před vydáním v celé Evropě)
        await page.evaluate("() => new Promise(r => { if (window.AGZdroje) return r(); if (window.AGLazy && AGLazy.need) AGLazy.need('js/zdroje-zemi.js', r); else r(); })")
        k = await page.evaluate("""() => { AGZdroje.uvod('FR', true); document.querySelectorAll('.ag-dlg-overlay.open details').forEach(x => { x.open = true; }); const t = [...document.querySelectorAll('.ag-dlg-overlay.open')].map(x => x.innerText).join(' ');
            document.querySelectorAll('.ag-dlg-overlay.open .ag-dlg-btn').forEach(b => b.click()); return t; }""")
        ok('K1 karta Francie: řádek Geländehöhe s RGE ALTI', 'Geländehöhe' in k and 'RGE ALTI' in k, k[:300])
        ok('K1b karta Francie: úřední body ANO (IGN), i když modul bodů ještě nebyl načtený', 'IGN (géodésie)' in k, k[:400])
        k = await page.evaluate("""() => { AGZdroje.uvod('PL', true); document.querySelectorAll('.ag-dlg-overlay.open details').forEach(x => { x.open = true; }); const t = [...document.querySelectorAll('.ag-dlg-overlay.open')].map(x => x.innerText).join(' ');
            document.querySelectorAll('.ag-dlg-overlay.open .ag-dlg-btn').forEach(b => b.click()); return t; }""")
        ok('K2 karta Polska: výška terénu jen orientačně', 'Geländehöhe' in k and '±5' in k, k[:300])
        # dlouhá karta na malém telefonu (360 × 640): nadpis i tlačítko musí být na obrazovce (18. 12. 2026)
        await page.set_viewport_size({'width': 360, 'height': 640})
        await page.wait_for_timeout(300)
        g = await page.evaluate("""() => { AGZdroje.uvod('FR', true); document.querySelectorAll('.ag-dlg-overlay.open details').forEach(x => { x.open = true; });
            const t = document.querySelector('.ag-dlg-overlay.open .ag-dlg-title').getBoundingClientRect();
            const b = document.querySelector('.ag-dlg-overlay.open .ag-dlg-ok').getBoundingClientRect();
            const m = document.querySelector('.ag-dlg-overlay.open .ag-dlg-msg');
            const r = { t: t.top, b: b.bottom, h: innerHeight, scroll: m.scrollHeight > m.clientHeight };
            document.querySelectorAll('.ag-dlg-overlay.open .ag-dlg-btn').forEach(x => x.click()); return r; }""")
        ok('K3 dlouhá karta na malém telefonu: nadpis i tlačítko vidět, text se posouvá', g['t'] >= 0 and g['b'] <= g['h'] and g['scroll'], g)
        await page.set_viewport_size({'width': 393, 'height': 852})

        # ---- F Pro zdarma na žádost (rozhodnutí 7. 12. 2026): žádné „od roku 2027 za předplatné"
        ctx2 = await br.new_context(locale='de-DE', viewport={'width': 393, 'height': 852}, service_workers='block')
        p2 = await ctx2.new_page()
        p2.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        await p2.route('**/*', V.route_vse)
        await p2.add_init_script(boot(tarif='zaklad') + "localStorage.setItem('agZemeUvod_v1','CZ'); localStorage.setItem('agJazyk_v1','de'); localStorage.setItem('agLang','de');")
        await p2.goto(url, wait_until='domcontentloaded', timeout=90000)
        await V.cekej(p2, "document.body.classList.contains('app-started') && !!window.AGProZamky", 60)
        await p2.evaluate("() => AGProZamky.prehled()")
        await V.cekej(p2, "!!document.querySelector('#ag-pro-modal.on .agp-akce')", 15)
        await p2.wait_for_timeout(600)
        a = await p2.evaluate("() => (document.querySelector('#ag-pro-modal .agp-akce') || {}).innerText || ''")
        ok('F1 karta Pro: „Pro ist kostenlos", bez data a bez předplatného', 'Pro ist kostenlos' in a and '2027' not in a and 'Abo' not in a, a)
        await ctx2.close()
        ok('Z9 bez chyb stránky', not chyby, chyby[:5])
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
