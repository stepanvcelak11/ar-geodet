# -*- coding: utf-8 -*-
u"""Regrese k v456 (1. 1. 2027): Navigace v kapse vede tak dlouho, jak dovolí přesnost GPS.

  K1  při ±3 m vede směrem až na ~3 m (dřív končila na 10 m), při ±10 m dál končí kolem 10 m
  K2  „blízko“ zazní jednou a pak jen připomene po 12 s (dřív se dlouhý signál opakoval bez přestávky)
  K3  do 25 m se signál opakuje nejpozději po 3 s, dál podle nastavení
  K4  staré uložených 10 m = nové „podle přesnosti GPS“, vlastní volba (i nových 10 m) zůstane
  K5  blízké vzdálenosti česky: 1 metr, 3 metry, 8 metrů; volba v nastavení je přeložená
  H1  320 px a písmo 130 %: Hledat místo a Hledání bodu nemají tlačítko za okrajem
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

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9560)
vysledky = []

# rovná chůze 1,3 m/s k bodu 50 m daleko, přesná poloha; u bodu se člověk zastaví
SIM = """acc => {
    const K = AGKapsa._test, s = {}, c = { lat: 50 + 50 / 111320, lng: 15 }, out = []; let y = 0;
    for (let t = 0; t < 90000; t += 500) {
        if (t % 1000 === 0 && !s.dorazil) y += 1.3;
        const u = K.krok(s, t, { lat: 50 + y / 111320, lng: 15, acc: acc }, c, K.VYCHOZI);
        if (u) out.push({ t: t / 1000, s: u.stav, d: 50 - y, zni: !u.dozniva, h: u.hlas });
    }
    const bl = out.filter(x => x.s === 'blizko'), sm = out.filter(x => x.s !== 'blizko'), roz = a => a.slice(1).map((x, i) => x.t - a[i].t);
    return { posledni: sm[sm.length - 1].d, blizko: bl[0].d, hl: bl.map(x => x.h).filter(Boolean), mezery: roz(bl.filter(x => x.zni)), daleko: roz(sm.filter(x => x.d > 27)), u: roz(sm.filter(x => x.d <= 25)) };
}"""


def ok(jmeno, podminka, detail=''):
    vysledky.append(bool(podminka))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:900]), flush=True)


async def beh(url):
    from playwright.async_api import async_playwright
    chyby = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch()

        async def stranka(jazyk, w, pismo, zapis=''):
            ctx = await br.new_context(locale='cs-CZ', viewport={'width': w, 'height': 700}, has_touch=True, is_mobile=True, service_workers='block',
                                       geolocation={'latitude': T.LAT, 'longitude': T.LNG, 'accuracy': 4}, permissions=['geolocation'])
            p = await ctx.new_page()
            p.on('pageerror', lambda e: chyby.append(str(e)[:200]))
            await p.route('**/*', V.route_vse)
            await p.add_init_script(T.INIT + "localStorage.setItem('agPlnaVerze_v1','1');localStorage.setItem('agJazyk_v1','%s');%s" % (jazyk, zapis))
            await p.goto(url, wait_until='domcontentloaded', timeout=60000)
            await T.cekej(p, "document.body.classList.contains('app-started') && window.AGLazy", 60)
            await p.evaluate("fs => document.documentElement.style.setProperty('--ag-font-scale', fs)", pismo)
            await p.evaluate("() => AGLazy.flush && AGLazy.flush()")
            await T.cekej(p, "window.AGKapsa && window.AGReg", 60)
            return ctx, p

        async def vypocet():
            ctx, p = await stranka('cs', 390, 1)
            a, b = await p.evaluate(SIM, 3), await p.evaluate(SIM, 10)
            ok('K1 ±3 m: směr až pod 6 m a blízko do 3 m; ±10 m: blízko kolem 10 m', a['posledni'] < 6 and a['blizko'] <= 3 and 8 <= b['blizko'] <= 10, [a, b])
            ok('K2 blízko zazní jednou, pak po 12 s', a['mezery'] and min(a['mezery']) >= 12 and b['mezery'] and min(b['mezery'][1:] or [12]) >= 12 and min(b['mezery']) >= 4
               and any('Jsi u bodu' in h for h in a['hl']), [a, b])
            ok('K3 do 25 m signál po 3 s, dál po 5 s', max(a['u']) <= 3 and min(a['daleko']) >= 5, a)
            r = await p.evaluate("() => { const f = o => AGKapsa._test.srovnej(o).blizko; return [f({ blizko: 10 }), f({ blizko: 20 }), f({ blizko: 10, verze: 2 }), f({ blizko: 0, verze: 2 }), f(null), AGKapsa._test.srovnej({ blizko: 10 }).verze]; }")
            ok('K4 staré výchozí 10 m → podle GPS, vlastní volba zůstane', r == [0, 20, 10, 0, 0, 2], r)
            m = await p.evaluate("() => [1.2, 3, 8, 47].map(AGKapsa._test.vetaDalky)")
            ok('K5 metry se skloňují', m == ['1 metr', '3 metry', '8 metrů', '45 metrů'], m)
            await ctx.close()

        async def nemecky():
            ctx, p = await stranka('de', 320, 1.3, "localStorage.setItem('agKapsa_v1', JSON.stringify({blizko:10,hlasitost:60}));")
            await T.cekej(p, "AGJazyk.t('1 metr') === '1 Meter'", 30)
            await p.evaluate("() => AGKapsa.otevri()")
            await p.evaluate("() => { document.querySelector('#ag-kapsa details').open = true; }")
            v = await p.evaluate("() => { const s = document.querySelector('#ag-kapsa select[data-v=\"blizko\"]'), r = s.getBoundingClientRect(); return [s.options[s.selectedIndex].textContent, r.right <= innerWidth && r.left >= 0]; }")
            await p.locator('#ag-kapsa select[data-v="blizko"]').select_option('10')
            u = await p.evaluate("() => { const n = JSON.parse(localStorage.getItem('agKapsa_v1')); return [n.blizko, AGKapsa._test.srovnej(n).blizko, n.hlasitost]; }")
            ok('K5b nastavení: výchozí „podle přesnosti GPS“ německy, volba 10 m se uloží', v == ['nach GPS-Genauigkeit', True] and u == [10, 10, 60], [v, u])
            await p.evaluate("() => document.querySelectorAll('.modal-overlay').forEach(m => m.style.display = 'none')")
            ven = {}
            for k in ('hledat-misto', 'hledani'):
                await p.evaluate("k => { const r = AGReg.get(k), b = document.querySelector('#tools-modal [data-tool=\"' + k + '\"]'); if (b) b.click(); else window[r.fn](); document.getElementById('tools-modal').style.display = 'none'; }", k)
                await p.wait_for_timeout(700)
                ven[k] = await p.evaluate("() => { const b = [...document.querySelectorAll('#aghm-form button, .hb-akce .btn')].filter(e => e.checkVisibility()); return [b.length, b.filter(e => { const r = e.getBoundingClientRect(); return r.right > innerWidth || r.left < 0; }).map(e => e.textContent)]; }")
            ok('H1 tlačítka se vejdou na 320 px s písmem 130 %', all(x[0] > 0 and not x[1] for x in ven.values()), ven)
            await ctx.close()

        async def jedna(f):
            try:
                await f()
            except Exception as e:
                ok(f.__name__ + ' proběhne', False, repr(e))
        await asyncio.gather(jedna(vypocet), jedna(nemecky))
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
