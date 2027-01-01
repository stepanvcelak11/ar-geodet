# -*- coding: utf-8 -*-
u"""Regrese k v454 (1. 1. 2027): zvuk Navigace v kapse jde během chůze vypnout i zapnout jedním klepnutím.

  Z1  Android: klepnutí = hned ticho (pípání i hlas), vibrace jedou dál; druhé klepnutí zvuk vrátí a zopakuje směr
  Z2  dlouhý dotek ani velká plocha (stehno v kapse) zvuk nepřepne; ticho nepřežije konec navigace a nemění nastavení
  Z3  všechno zvukové vypnuté v nastavení → Zapnout zvuk zapne pípání
  B1  iPhone: Bzučení je ve výchozím stavu vypnuté; zapnuté hraje hluboký tón se stejným počtem pulzů, Vypnout zvuk ho utne
  B2  Android Bzučení nenabízí a ani uložené nehraje
  S1  šipka k bodu hned podle kompasu (iPhone), ještě vstoje; otáčí se s telefonem, přímo = zelená, u bodu zmizí
  S2  bez kompasu (nebo s nespolehlivým) šipka není a za chůze se objeví podle jejího směru
  T   tlačítka se vejdou i na malý displej s velkým písmem a nepřekrývají se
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

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9540)
LAT, LNG = T.LAT, T.LNG
vysledky = []
SPEH = """window._vib=[];window._rec=[];window._ton=[];window._zije=0;
if(window.speechSynthesis)speechSynthesis.speak=function(u){window._rec.push(u.text)};
(()=>{const P=OscillatorNode.prototype,a=P.start,o=P.stop;P.start=function(t){_ton.push([this.type,Math.round(this.frequency.value)]);_zije++;return a.call(this,t)};P.stop=function(t){if(t===undefined)_zije--;return o.call(this,t)}})();"""
ANDROID = "Navigator.prototype.vibrate=function(v){if(v)window._vib.push(v);return true;};"
IPHONE = "delete Navigator.prototype.vibrate;"
ZVUK = '#ag-kapsa-zvuk'
NUL = "(() => { _vib.length = 0; _rec.length = 0; _ton.length = 0; _zije = 0; })()"
STAV = "(() => ({ v: _vib.length, r: _rec.slice(), t: _ton.slice(), z: _zije, b: (document.getElementById('ag-kapsa-zvuk') || {}).textContent, k: AGKapsa.nastaveni().kanal }))()"


def ok(jmeno, podminka, detail=''):
    vysledky.append(bool(podminka))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:900]), flush=True)


async def beh(url):
    from playwright.async_api import async_playwright
    chyby = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch()

        async def okno(extra, sirka=390, vyska=844):
            ctx = await br.new_context(locale='cs-CZ', viewport={'width': sirka, 'height': vyska}, has_touch=True, is_mobile=True, service_workers='block',
                                       geolocation={'latitude': LAT, 'longitude': LNG, 'accuracy': 4}, permissions=['geolocation'])
            p = await ctx.new_page()
            p.on('pageerror', lambda e: chyby.append(str(e)[:200]))
            await p.route('**/*', V.route_vse)
            await p.add_init_script(T.INIT + "localStorage.removeItem('agPlnaVerze_v1');localStorage.setItem('agZemeUvod_v1','CZ');" + SPEH + extra)
            await p.goto(url, wait_until='domcontentloaded')
            await T.cekej(p, "document.body.classList.contains('app-started') && window.AGLazy && window.AGDomov", 60)
            await p.evaluate("() => new Promise(r => AGLazy.need('js/navigace-kapsa.js', r))")
            await p.evaluate("([la, lo]) => { const b = { id: 'kap-1', name: 'M12', lat: la + 0.0012, lng: lo, type: 'custom', cat: 'CUSTOM', hidden: false }; arPoints.push(b); highlightedPointId = 'kap-1'; AGKapsa.otevri(); }", [LAT, LNG])
            p.la = LAT
            return ctx, p

        async def jdi(ctx, p, kroku):
            for _ in range(kroku):
                p.la += 1.6 / 111320
                await ctx.set_geolocation({'latitude': p.la, 'longitude': LNG, 'accuracy': 4})
                await p.wait_for_timeout(600)

        async def android():
            ctx, p = await okno(ANDROID + "localStorage.setItem('agKapsa_v1', JSON.stringify({interval:3,kanal:{vib:true,zvuk:true,hlas:true,bzuk:true}}));")
            nab = await p.evaluate("[...document.querySelectorAll('#ag-kapsa [data-k^=\"kanal.\"]')].map(x => x.dataset.k.slice(6))")
            await p.locator('#ag-kapsa [data-a="start"]').click()
            await jdi(ctx, p, 12)
            a = await p.evaluate(STAV)
            ok('B2 Android: Bzučení se nenabízí ani nehraje', nab == ['vib', 'zvuk', 'hlas'] and a['t'] and not any(x[1] == 230 for x in a['t']), [nab, a])
            # signál hraje → klepnutí ho utne
            await p.evaluate("(() => { _zije = 0; AGKapsa._test.zazni('blizko', [400, 90, 400, 90, 400], 0, true); })()")
            hraje = await p.evaluate("_zije")
            await p.locator(ZVUK).tap()
            zije = await p.evaluate("_zije")
            await p.evaluate(NUL)
            await jdi(ctx, p, 9)
            b = await p.evaluate(STAV)
            ulozeno = await p.evaluate("JSON.parse(localStorage.getItem('agKapsa_v1')).kanal")
            await p.evaluate(NUL)
            await p.locator(ZVUK).tap()
            c = await p.evaluate(STAV)
            ok('Z1 klepnutí = ticho hned, vibrace dál; druhé vrátí zvuk i směr', hraje == 3 and zije == 0 and b['v'] >= 1 and not b['t'] and not b['r'] and b['b'] == 'Zapnout zvuk'
               and len(c['t']) == 3 and any('Rovně' in r for r in c['r']) and c['b'] == 'Vypnout zvuk', [hraje, zije, b, c])
            cdp = await ctx.new_cdp_session(p)
            bx = await p.locator(ZVUK).bounding_box()
            bod = {'x': bx['x'] + bx['width'] / 2, 'y': bx['y'] + bx['height'] / 2}

            async def dotek(r, ms):
                await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [dict(bod, radiusX=r, radiusY=r)]})
                await p.wait_for_timeout(ms)
                await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                await p.wait_for_timeout(250)
                return (await p.evaluate(STAV))['b']
            dl, vel, norm = await dotek(8, 950), await dotek(60, 60), await dotek(8, 60)
            await p.evaluate("AGKapsa.konec()")
            await p.evaluate("AGKapsa.spustit()")
            znovu = await p.evaluate(STAV)
            ok('Z2 kapsa nepřepne, prst ano; po konci je zvuk zase podle nastavení', dl == 'Vypnout zvuk' and vel == 'Vypnout zvuk' and norm == 'Zapnout zvuk'
               and znovu['b'] == 'Vypnout zvuk' and ulozeno['zvuk'] and ulozeno['hlas'], [dl, vel, norm, znovu, ulozeno])
            await ctx.close()

        async def iphone():
            ctx, p = await okno(IPHONE)
            vych = (await p.evaluate(STAV))['k']
            await p.evaluate(NUL)
            await p.locator('#ag-kapsa [data-a="zkus"][data-s="sikmo"]').click()
            bez = (await p.evaluate(STAV))['t']
            await p.locator('#ag-kapsa [data-k="kanal.zvuk"]').click()
            await p.locator('#ag-kapsa [data-k="kanal.hlas"]').click()
            await p.locator('#ag-kapsa [data-k="kanal.bzuk"]').click()
            await p.evaluate(NUL)
            await p.locator('#ag-kapsa [data-a="zkus"][data-s="primo"]').click()
            s = await p.evaluate(STAV)
            await p.locator('#ag-kapsa [data-a="start"]').click()
            await p.evaluate("AGKapsa._test.zazni('blizko', [400, 90, 400], 0, false)")
            await p.evaluate("_zije = 2")
            await p.locator(ZVUK).tap()
            u = await p.evaluate(STAV)
            ok('B1 iPhone: Bzučení až po zapnutí, 3 pulzy 230 Hz, Vypnout zvuk ho utne', vych['bzuk'] is False and not any(x[1] == 230 for x in bez) and len(bez) == 2
               and s['t'] == [['sine', 230]] * 3 and u['z'] == 0 and u['b'] == 'Zapnout zvuk', [vych, bez, s, u])
            await p.evaluate("AGKapsa.konec(); AGKapsa.otevri()")
            await p.locator('#ag-kapsa [data-k="kanal.bzuk"]').click()
            await p.locator('#ag-kapsa [data-a="start"]').click()
            a = await p.evaluate(STAV)
            await p.evaluate(NUL)
            await p.locator(ZVUK).tap()
            b = await p.evaluate(STAV)
            ok('Z3 vše vypnuté → Zapnout zvuk zapne pípání a pípne', a['b'] == 'Zapnout zvuk' and b['b'] == 'Vypnout zvuk' and b['k']['zvuk'] and len(b['t']) == 1, [a, b])
            await ctx.close()

        KOMP = "(() => { window._hl = 0; clearInterval(window._ki); window._ki = setInterval(() => { const e = new Event('deviceorientation'); Object.assign(e, { webkitCompassHeading: _hl, webkitCompassAccuracy: window._ha || 8, alpha: 0, beta: 40, gamma: 0 }); window.dispatchEvent(e); }, 50); })()"
        SIP = "(() => { const s = document.getElementById('ag-kapsa-sipka'); return { v: s.style.visibility, u: AGKapsa._test.uhelSipky(), z: s.classList.contains('rovne'), t: document.getElementById('ag-kapsa-txt').textContent }; })()"

        async def sipka():
            ctx, p = await okno(IPHONE)
            await p.evaluate("AGKapsa.spustit()")
            await p.wait_for_timeout(500)
            bez = await p.evaluate(SIP)
            await p.evaluate(KOMP)
            out = []
            for h in (0, 90, 350):              # bod je na severu
                await p.evaluate("h => { _hl = h; }", h)
                await p.wait_for_timeout(2500)
                out.append(await p.evaluate(SIP))
            await p.evaluate("window._ha = 60")
            await p.wait_for_timeout(600)
            spatny = await p.evaluate(SIP)
            await p.evaluate("window._ha = 8")
            await ctx.set_geolocation({'latitude': LAT + 0.0012, 'longitude': LNG, 'accuracy': 4})
            await p.wait_for_timeout(2500)
            u_bodu = await p.evaluate(SIP)
            dekl = 8                            # magnetická deklinace v ČR ~5° + vyhlazení
            ok('S1 šipka hned vstoje a otáčí se s telefonem', [x['v'] for x in out] == ['visible'] * 3 and abs(out[0]['u']) < dekl and out[0]['z'] and abs(out[1]['u'] + 90) < dekl and not out[1]['z']
               and abs(out[2]['u'] - 10) < dekl and out[0]['t'] == 'Jdi podle šipky' and u_bodu['v'] == 'hidden', [out, u_bodu])
            ok('S2 bez kompasu nebo s nespolehlivým šipka není', bez['v'] == 'hidden' and 'Vyjdi' in bez['t'] and spatny['v'] == 'hidden', [bez, spatny])
            await ctx.close()

        async def sipka_chuze():
            ctx, p = await okno(ANDROID)
            await p.evaluate("AGKapsa.spustit()")
            await jdi(ctx, p, 10)
            r = await p.evaluate(SIP)
            ok('S2 za chůze bez kompasu šipka podle směru chůze', r['v'] == 'visible' and abs(r['u']) < 10 and r['z'], r)
            await ctx.close()

        async def maly():
            ctx, p = await okno(IPHONE, 320, 568)
            r = await p.evaluate("""() => { document.documentElement.style.setProperty('--ag-font-scale', '1.3'); AGKapsa.spustit();
              const q = ['ag-kapsa-zvuk', 'ag-kapsa-konec'].map(i => document.getElementById(i).getBoundingClientRect()), d = document.getElementById('ag-kapsa-cerna').firstChild.getBoundingClientRect(); document.getElementById('ag-kapsa-sipka').style.visibility = 'visible';
              return [d.top, q[0].top, q[0].bottom, q[1].top, q[1].bottom, q[0].height, Math.max(q[0].right, q[1].right)]; }""")
            ok('T  malý displej: obě tlačítka celá a od sebe', r[0] >= 0 and r[3] - r[2] >= 16 and r[4] <= 568 and r[5] >= 60 and r[6] <= 320, r)
            # v455: na šířku se vejde všechno; druhé spuštění nenechá viset černou obrazovku
            await p.evaluate("AGKapsa.konec()")
            await p.set_viewport_size({'width': 667, 'height': 375})
            s = await p.evaluate("""() => { AGKapsa.spustit(); AGKapsa.spustit(); document.getElementById('ag-kapsa-sipka').style.visibility = 'visible';
              const kol = [...document.getElementById('ag-kapsa-cerna').children].map(x => x.getBoundingClientRect()), ven = kol.filter(b => b.top < 0 || b.bottom > 375 || b.left < 0 || b.right > 667).length;
              let pres = 0; kol.forEach((a, i) => kol.slice(i + 1).forEach(b => { if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) pres++; }));
              const n = document.querySelectorAll('#ag-kapsa-cerna').length; AGKapsa.konec(); return [ven, pres, n, document.querySelectorAll('#ag-kapsa-cerna').length]; }""")
            ok('T2 na šířku nic nepřečnívá a dvojí spuštění jde ukončit', s == [0, 0, 1, 0], s)
            await ctx.close()

        async def jedna(f):
            try:
                await f()
            except Exception as e:
                ok(f.__name__ + ' proběhne', False, repr(e))
        await asyncio.gather(jedna(android), jedna(iphone), jedna(maly), jedna(sipka_chuze))
        await jedna(sipka)                      # sama: kompas kreslí po snímcích a víc stránek naráz ho přiškrtí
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
