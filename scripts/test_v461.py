# -*- coding: utf-8 -*-
u"""Regrese k v461 (2. 1. 2027): zabezpečení appky a opravy z terénu.

  S1  žádný příkaz tlačítka neskládá proměnnou do kódu (onclick="x('${…}')") — takové tlačítko by seznam povolených příkazů zablokoval
  S2  appka nenačítá skripty z cizích serverů a povolené adresy v index.html odpovídají kódu
  B1  cizí kód v názvu bodu se nespustí, odeslání na neznámou adresu se zastaví
  B2  AG.akce: povolený příkaz projde i s apostrofem v názvu, nepovolený ne
  B3  pozvánka v QR nesmí podstrčit jiný server
  U1  Zabezpečení účtu: změna hesla (špatné staré, krátké nové, dobře) a nový přístup se uloží
  U2  Odhlásit ostatní telefony: nový přístup se uloží
  U3  klíče Face ID jdou vypsat a zrušit
  U4  vstup do firmy na kód: appka řekne, že se čeká na správce, a firma nejde otevřít
  N1  bez signálu se ukáže upozornění a po návratu zmizí
  D1  dlaždice katastru a ortofota se po výpadku zkusí znovu (hlídač musí vzniknout dřív než vrstvy)
  P1  strop přesnosti průměru klesá s časem, ale nikdy pod daný základ
"""
import json
import os
import re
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

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9610)
vysledky = []
volani = []
klice = [{'id': 'k1', 'created': 1790000000000, 'used': 1790000000000, 'name': 'iPhone'}]


def ok(jmeno, podminka, detail=''):
    vysledky.append(bool(podminka))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:900]), flush=True)


def src(p):
    with open(os.path.join(ROOT, p), encoding='utf-8') as f:
        return f.read()


def staticke():
    import gen_csp
    spatne = []
    for f in sorted(os.listdir(os.path.join(ROOT, 'js'))):
        if not f.endswith('.js'):
            continue
        t = src('js/' + f)
        if re.search(r'''\son(click|change|input)="[^"]*\$\{''', t) or re.search(r'''\son(click|change|input)="[^"'\n]*\(\\?'[^"\n]*' ?\+''', t):
            spatne.append(f)
    ok('S1 příkazy tlačítek bez proměnných', not spatne, spatne)
    cizi = [f for f in os.listdir(os.path.join(ROOT, 'js')) if f.endswith('.js') and re.search(r'https://(cdn\.jsdelivr|unpkg|cdnjs)', src('js/' + f))]
    html = src('index.html')
    m = re.search(r'http-equiv="Content-Security-Policy" content="([^"]*)"', html)
    csp = m.group(1) if m else ''
    ok('S2 jen vlastní skripty a omezené adresy', not cizi and "script-src-elem 'self'" in csp and 'connect-src' in csp and ' * ' not in csp and "object-src 'none'" in csp and bool(gen_csp), [cizi, csp[:200]])


async def sit(route, request):
    u = request.url
    hl = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}
    if 'workers.dev' in u:
        cesta = re.sub(r'\?.*', '', u.split('workers.dev', 1)[1])
        if request.method == 'OPTIONS':
            await route.fulfill(status=204, headers=hl)
            return
        telo = {}
        try:
            telo = request.post_data_json or {}
        except Exception:
            pass
        if request.method == 'POST':
            volani.append((cesta, telo))
        st, d = 200, {'ok': True}
        if cesta == '/password':
            if telo.get('old') != 'stareheslo':
                st, d = 401, {'error': u'Staré heslo nesouhlasí.'}
            else:
                d = {'ok': True, 'token': 'NOVY1'}
        elif cesta == '/account/odhlasit':
            d = {'ok': True, 'token': 'NOVY2'}
        elif cesta == '/passkey/list':
            d = {'ok': True, 'klice': klice}
        elif cesta == '/passkey/delete':
            klice[:] = [k for k in klice if k['id'] != telo.get('id')]
        elif cesta == '/spaces/join':
            d = {'ok': True, 'ceka': True, 'firmId': 'F2', 'prostory': [
                {'uid': 'u1', 'firmId': 'F1', 'role': 'admin', 'vlastni': True},
                {'uid': 'u2', 'firmId': 'F2', 'role': 'zamestnanec', 'vlastni': False, 'zablokovan': True, 'nazev': 'Geo Test'}]}
        elif cesta == '/config':
            st, d = 500, {'error': 'x'}
        await route.fulfill(status=st, body=json.dumps(d), content_type='application/json', headers=hl)
        return
    await V.route_vse(route, request)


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
        await p.add_init_script(T.INIT + "localStorage.setItem('agZemeUvod_v1','CZ');")
        try:
            await p.goto(url, wait_until='domcontentloaded', timeout=60000)
            await T.cekej(p, "document.body && document.body.classList.contains('app-started') && window.AGUcty && window.AG && AG.akce && window.GeoCore", 60)
            r = await p.evaluate("""async () => {
                addImportedPoints([{ name: '<img src=x onerror="window.__zle=1">', lat: 49.1952, lng: 16.6069 }]);
                document.body.insertAdjacentHTML('beforeend', '<div id="t1"><img src=x onerror="window.__zle=2"></div>');
                await new Promise(r => setTimeout(r, 900));
                let u; try { await fetch('https://utocnik.example/?x=1'); u = 'odeslo'; } catch (e) { u = 'stop'; }
                return [window.__zle || 0, u];
            }""")
            ok('B1 cizí kód se nespustí a data neodejdou', r == [0, 'stop'], r)
            r = await p.evaluate("""async () => {
                const d = document.createElement('div'); d.id = 't2'; window.__a = [];
                const puv = window.openCalcPicker; window.openCalcPicker = x => __a.push(x);
                d.innerHTML = '<button ' + AG.akce('openCalcPicker', "O'Hara \\"1\\" <b>") + '>x</button><button ' + AG.akce('alert', 'zle') + '>y</button>';
                document.body.appendChild(d); let zle = 0; const al = window.alert; window.alert = () => { zle++; };
                d.querySelectorAll('button').forEach(b => b.click()); window.alert = al; window.openCalcPicker = puv; d.remove();
                return [__a, zle];
            }""")
            ok('B2 příkaz s apostrofem projde, nepovolený ne', r == [["O'Hara \"1\" <b>"], 0], r)
            t = src('js/ucty-okna.js')
            ok('B3 server z QR se nečte', 'c[2]' not in t, 'c[2]')

            # účet v telefonu (bez přihlašovacích obrazovek)
            await p.evaluate("""() => {
                localStorage.setItem('agFirmaTok_v1', JSON.stringify({ token: 'STARY', userId: 'u1' }));
                localStorage.setItem('agUcet_v1', JSON.stringify({ id: 'a1', code: 'ABCD2345', name: 'Test', tarif: 'zaklad' }));
            }""")
            mauc = await p.evaluate("() => { const k = Object.keys(localStorage).filter(x => /cet/i.test(x)); return k; }")
            await p.evaluate("() => AGUcty.zabezpeceni()")
            je = await T.cekej(p, "!!document.querySelector('#ag-zabezp')", 15)
            ok('U0 okno Zabezpečení účtu se otevře', je, mauc)
            if je:
                tok = "() => JSON.parse(localStorage.getItem('agFirmaTok_v1')).token"

                async def zmen(a, b):
                    await p.fill('#agz-old', a)
                    await p.fill('#agz-new', b)
                    await p.click('#agz-go')
                    await T.cekej(p, "!/Měním/.test(document.querySelector('#agz-err').innerText)", 10)
                    return await p.evaluate("() => document.querySelector('#agz-err').innerText")
                a = await zmen('stareheslo', 'kratke')
                b = await zmen('spatne', 'noveheslo1')
                t1 = await p.evaluate(tok)
                c = await zmen('stareheslo', 'noveheslo1')
                ok('U1 změna hesla', 'aspoň 8' in a and 'nesouhlasí' in b and t1 == 'STARY' and 'změněné' in c and await p.evaluate(tok) == 'NOVY1', [a, b, t1, c])
                await p.click('#agz-out')
                await T.cekej(p, "/Hotovo/.test(document.querySelector('#agz-out-err').innerText)", 10)
                ok('U2 odhlášení ostatních', await p.evaluate(tok) == 'NOVY2' and ('/account/odhlasit', {}) in volani, volani)
                v = await p.evaluate("() => [!document.querySelector('#agz-klice-box').hidden, document.querySelector('#agz-klice').innerText]")
                await p.click('#agz-klice button')
                pryc = await T.cekej(p, "document.querySelector('#agz-klice-box').hidden", 10)
                ok('U3 klíče vypsat a zrušit', v[0] and 'iPhone' in v[1] and pryc, v)
                sirka = await p.evaluate("() => [...document.querySelectorAll('#ag-zabezp .agl-card *')].every(e => e.getBoundingClientRect().right <= innerWidth && e.getBoundingClientRect().left >= 0)")
                ok('U0b okno se vejde na šířku', sirka)
                await p.click('#agz-zpet')
            else:
                ok('U1–U3', False, 'okno není')
            await p.evaluate("() => AGUcty.showProstory()")
            if await T.cekej(p, "!!document.querySelector('#agp-kod')", 15):
                await p.fill('#agp-kod', 'ABC234')
                await p.click('#agp-join')
                await T.cekej(p, "/Geo Test/.test((document.querySelector('#ag-prostory') || {}).innerText || '')", 10)
                r = await p.evaluate("() => { const b = document.querySelector('#ag-prostory [data-firm=F2]'); return [b && b.disabled, b && b.innerText, document.body.innerText.indexOf('Žádost je u správce firmy') >= 0]; }")
                ok('U4 vstup do firmy čeká na správce', r[0] and 'Čeká na povolení' in r[1] and r[2], r)
            else:
                ok('U4 vstup do firmy čeká na správce', False, 'obrazovka prostorů se neotevřela')
            await p.evaluate("() => document.querySelectorAll('#ag-prostory,.ag-dlg-overlay').forEach(e => e.remove())")

            await ctx.set_offline(True)
            await p.evaluate("() => window.dispatchEvent(new Event('offline'))")
            je = await T.cekej(p, "(() => { const e = document.querySelector('#ag-bezsig'); return !!(e && e.getClientRects().length && /Bez signálu/.test(e.innerText)); })()", 40)
            stav0 = await p.evaluate("() => [navigator.onLine, document.body.className, document.visibilityState, (document.querySelector('#ag-bezsig') || {}).outerHTML || null]")
            await ctx.set_offline(False)
            await p.evaluate("() => window.dispatchEvent(new Event('online'))")
            pryc = await T.cekej(p, "(() => { const e = document.querySelector('#ag-bezsig'); return !e || !e.getClientRects().length; })()", 20)
            ok('N1 upozornění bez signálu', je and pryc, [je, pryc, stav0])
            r = await p.evaluate("""async () => {
                const out = [];
                for (const l of [katastrLayer, baseLayers.ortofoto]) {
                    const z = { ...l._tiles }; let n = 0; const puv = l.getTileUrl; l.getTileUrl = () => { n++; return 'data:,'; };
                    const el = { src: '' }; l._tiles = { x: { el } }; l.fire('tileerror', { tile: el, coords: {} });
                    dispatchEvent(new Event('online')); await new Promise(r => setTimeout(r, 900));
                    l._tiles = z; l.getTileUrl = puv; out.push(n);
                }
                return out;
            }""")
            ok('D1 dlaždice se po výpadku zkusí znovu', r == [1, 1], r)
            r = await p.evaluate("() => [0, 10, 90, 600, 36000].map(s => GeoCore.dnoPrumeru(s))")
            ok('P1 strop přesnosti průměru', r[0] == 1 and all(a >= b for a, b in zip(r, r[1:])) and r[-1] == 0.3, r)
        except Exception as e:
            ok('běh proběhne', False, repr(e))
        ok('Z  žádná chyba stránky', not chyby, chyby)
        await br.close()


def main():
    staticke()
    srv, url = T.server(PORT)
    try:
        asyncio.run(beh(url))
    finally:
        srv.terminate()
    print('\n%d/%d OK' % (sum(vysledky), len(vysledky)))
    return 0 if vysledky and all(vysledky) else 1


if __name__ == '__main__':
    sys.exit(main())
