# -*- coding: utf-8 -*-
u"""Regrese k v453 (1. 1. 2027): Navigace v kapse na telefonu, který z webu vibrovat neumí (iPhone).

  I1  bez navigator.vibrate okno vibrace nenabízí (nahoře ani u signálů), neslibuje je a řekne proč;
      od v454 nabízí vypnuté Bzučení
  I2  vypnutý hlas zmizí i u signálů, žádná volba není zašedlá; všechno vypnuté = upozornění, start jde dál
  I3  Nastavení → Ovládání na iPhonu neukazuje vypínač vibrací
  P1  vypnutí pípání ho hned utiší; prst na „Podrž pro konec“: klepnutí poradí, podržení ukončí a ztichne
  A1  telefon s vibracemi má všechno jako dřív
"""
import os
import sys
import asyncio

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import test_mapa_vektor as T  # noqa: E402
import test_v448 as V  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9530)
LAT, LNG = T.LAT, T.LNG
vysledky = []
STAV = """() => { const q = s => [...document.querySelectorAll('#ag-kapsa ' + s)];
  return { hore: q('[data-k^="kanal."]').map(x => x.dataset.k.slice(6)), dole: [...new Set(q('.kp-s [data-k]').map(x => x.dataset.k.split('.')[1]))],
           zase: q('input:disabled, button:disabled').length, text: document.getElementById('ag-kapsa-body').textContent, start: q('[data-a="start"]').length }; }"""
RADEK = "(() => { openSettings(); switchTab('tab-ovladani'); return document.getElementById('s-vibration').closest('.st-row').offsetHeight; })()"


def ok(jmeno, podminka, detail=''):
    vysledky.append(bool(podminka))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:700]), flush=True)


async def beh(url):
    from playwright.async_api import async_playwright
    chyby = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch()

        async def okno(extra):
            ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, service_workers='block',
                                       geolocation={'latitude': LAT, 'longitude': LNG, 'accuracy': 4}, permissions=['geolocation'])
            p = await ctx.new_page()
            p.on('pageerror', lambda e: chyby.append(str(e)[:200]))
            await p.route('**/*', V.route_vse)
            await p.add_init_script(T.INIT + "localStorage.removeItem('agPlnaVerze_v1');localStorage.setItem('agZemeUvod_v1','CZ');" + extra)
            await p.goto(url, wait_until='domcontentloaded')
            await T.cekej(p, "document.body.classList.contains('app-started') && window.AGLazy && window.AGDomov", 60)
            await p.evaluate("() => new Promise(r => AGLazy.need('js/navigace-kapsa.js', r))")
            await p.evaluate("([la, lo]) => { const b = { id: 'kap-1', name: 'M12', lat: la + 0.0012, lng: lo, type: 'custom', cat: 'CUSTOM', hidden: false }; arPoints.push(b); highlightedPointId = 'kap-1'; AGKapsa.otevri(); }", [LAT, LNG])
            return ctx, p

        ctx, p = await okno("delete Navigator.prototype.vibrate;")
        s = await p.evaluate(STAV)
        ok('I1 iPhone: jen pípání a hlas, vysvětlení, žádný slib vibrací', s['hore'] == ['zvuk', 'hlas', 'bzuk'] and s['dole'] == ['zvuk', 'hlas'] and s['zase'] == 0
           and 'iPhone webovým appkám vibrovat nedovolí' in s['text'] and 'podle pípání nebo hlasu' in s['text'] and 'silné vibrace' not in s['text'] and 'dlouhé pípání' in s['text'], s)
        await p.locator('#ag-kapsa [data-k="kanal.hlas"]').click()
        a = await p.evaluate(STAV)
        await p.locator('#ag-kapsa [data-k="kanal.zvuk"]').click()
        b = await p.evaluate(STAV)
        await p.locator('#ag-kapsa [data-k="kanal.zvuk"]').click()
        c = await p.evaluate(STAV)
        ok('I2 vypnutý hlas zmizí i dole, vše vypnuté = upozornění a start zůstává', a['dole'] == ['zvuk'] and a['zase'] == 0 and 'zůstane potichu' not in a['text']
           and b['dole'] == [] and 'zůstane potichu' in b['text'] and b['start'] == 1 and b['zase'] == 0 and c['dole'] == ['zvuk'] and 'zůstane potichu' not in c['text'], [a, b, c])
        await p.evaluate("document.getElementById('ag-kapsa').style.display = 'none'")
        ok('I3 Nastavení bez vypínače vibrací', await p.evaluate(RADEK) == 0)
        # pípání: rozehraný signál „blízko" (5 dlouhých) se vypnutím utne, ne že dojede
        OSC = "(() => { window.__zije = 0; const st = OscillatorNode.prototype.stop, sa = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (t) { __zije++; return sa.call(this, t); }; OscillatorNode.prototype.stop = function (t) { if (t === undefined) __zije--; return st.call(this, t); }; })()"
        await p.evaluate(OSC)
        await p.evaluate("AGKapsa.otevri()")
        await p.locator('#ag-kapsa [data-a="zkus"][data-s="blizko"]').click()
        hraje = await p.evaluate("__zije")
        await p.locator('#ag-kapsa [data-k="kanal.zvuk"]').click()
        ticho = await p.evaluate("[__zije, AGKapsa.nastaveni().kanal.zvuk]")
        await p.locator('#ag-kapsa [data-k="kanal.zvuk"]').click()
        await p.locator('#ag-kapsa [data-a="start"]').click()
        bx = await p.locator('#ag-kapsa-konec').bounding_box()
        cdp = await ctx.new_cdp_session(p)
        bod = [{'x': bx['x'] + 60, 'y': bx['y'] + 30}]
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': bod})
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        await p.wait_for_timeout(200)
        kr = await p.evaluate("[AGKapsa.bezi(), document.getElementById('ag-kapsa-konec').textContent]")
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': bod})
        await p.wait_for_timeout(400)
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': bod[0]['x'] + 25, 'y': bod[0]['y'] + 30}]})
        await p.wait_for_timeout(1300)
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        dl = await p.evaluate("[AGKapsa.bezi(), !!document.getElementById('ag-kapsa-cerna')]")
        ok('P1 pípání jde vypnout hned, navigace podržením prstu', hraje > 0 and ticho == [0, False] and kr[0] and 'Drž prst' in kr[1] and dl == [False, False], [hraje, ticho, kr, dl])
        await ctx.close()

        ctx, p = await okno("Navigator.prototype.vibrate = function () { return true; };")
        s = await p.evaluate(STAV)
        await p.evaluate("document.getElementById('ag-kapsa').style.display = 'none'")
        v = await p.evaluate(RADEK)
        ok('A1 Android: vibrace, pípání i hlas a vypínač v Nastavení', s['hore'] == ['vib', 'zvuk', 'hlas'] and s['dole'] == ['vib', 'zvuk', 'hlas'] and s['zase'] == 0
           and 'nedovolí' not in s['text'] and 'silné vibrace' in s['text'] and v > 20, [s, v])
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
