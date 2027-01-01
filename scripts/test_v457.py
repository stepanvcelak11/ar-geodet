# -*- coding: utf-8 -*-
u"""Regrese k v457 (1. 1. 2027): záloha „vše“ a obnova nesmí nic ztratit.

  Z1  fotka místa u bodu (agPoleFoto) je v souboru zálohy a po obnově v jiném telefonu zase u bodu
  Z2  body, zakázky i nastavení sedí; stav z paměti (aktivita, rozdělaný zápis bodů) obnovená data nepřepíše
  Z3  když se fotky nevejdou, obnova se nezasekne a řekne to; po potvrzení se appka načte s body
  Z4  neúspěšná obnova databáze: zámek zápisu se uvolní a původní data zůstanou
  A1  Moje aktivita: souhrnná věta je celá přeložená
  P1  nová zakázka: otázka na převzetí nastavení nabízí „Nechat výchozí“, ne „Zrušit“
"""
import os
import sys
import json
import asyncio

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import test_mapa_vektor as T  # noqa: E402
import test_v448 as V  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9570)
vysledky = []
NAPLN = """async () => {
    addImportedPoints([{ name: 'Ž1', lat: 50.0761, lng: 14.4381 }, { name: 'L2', lat: 50.0762, lng: 14.4381 }]);
    projects.push({ id: 'proj_x', name: 'Druhá' }); localStorage.setItem('arProjectsList', JSON.stringify(projects));
    const b = persistentCustomPoints.find(x => x.name === 'Ž1'), f = await AGPole.ulozFoto('data:image/png;base64,iVBORw0KGgo=');
    AGPole.setInfo(b.id, { popis: 'za plotem', foto: f, az: 90 });
    await new Promise(r => setTimeout(r, 700));
    const z = await AGZaloha.sestav(); z.data.agAkt_v1 = JSON.stringify({ v: 1, days: { '2026-12-24': { ms: 7200000, dist: 4321, up: 0, down: 0, steps: 0, pts: { a: 7, e: 0, d: 0 }, tools: {} } } });
    return JSON.stringify(z);
}"""
STAV = """async () => { const b = persistentCustomPoints.find(x => x.name === 'Ž1'), i = b && AGPole.info(b.id), f = i && await AGPole.foto(i.foto);
    return { b: persistentCustomPoints.map(x => x.name), p: projects.map(x => x.name), popis: i && i.popis, f: f && f.slice(0, 15), akt: (JSON.parse(localStorage.getItem('agAkt_v1') || '{}').days || {})['2026-12-24'] }; }"""


def ok(jmeno, podminka, detail=''):
    vysledky.append(bool(podminka))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:900]), flush=True)


async def beh(url):
    from playwright.async_api import async_playwright
    chyby = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch()

        async def nacti(p):
            await T.cekej(p, "document.body && document.body.classList.contains('app-started') && window.AGZaloha && window.AGLazy", 60)
            await p.evaluate("() => AGLazy.flush && AGLazy.flush()")
            await T.cekej(p, "window.AGPole && typeof agOpenMojeAktivita === 'function' && document.querySelector('#tools-modal [data-tool]')", 60)

        async def stranka(jazyk='cs'):
            ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 800}, has_touch=True, is_mobile=True, service_workers='block',
                                       geolocation={'latitude': T.LAT, 'longitude': T.LNG, 'accuracy': 4}, permissions=['geolocation'])
            p = await ctx.new_page()
            p.on('pageerror', lambda e: chyby.append(str(e)[:200]))
            await p.route('**/*', V.route_vse)
            # INIT jen napoprvé: po obnově se musí načíst to, co obnova zapsala
            await p.add_init_script("if (!sessionStorage.__x) { sessionStorage.__x = 1;" + T.INIT + "localStorage.setItem('agJazyk_v1','%s'); }" % jazyk)
            await p.goto(url, wait_until='domcontentloaded', timeout=60000)
            await nacti(p)
            return ctx, p

        ctx, p = await stranka()
        z = await p.evaluate(NAPLN)
        await ctx.close()
        d = json.loads(z)

        async def cisty():
            ctx, p = await stranka()
            await p.evaluate("() => addImportedPoints([{ name: 'CIZÍ', lat: 50.07, lng: 14.43 }])")
            # během obnovy se ještě něco pokusí uložit body i nastavení z paměti
            async with p.expect_navigation(timeout=30000):
                await p.evaluate("""z => { const r = idbRestoreAll; idbRestoreAll = o => r(o).then(v => { setStoredData('arCustomPoints12', JSON.stringify(persistentCustomPoints)); localStorage.setItem('agAkt_v1', '{}'); return v; });
                    AGZaloha.obnov(JSON.parse(z)); }""", z)
            await nacti(p)
            s = await p.evaluate(STAV)
            ok('Z1 fotka místa je v záloze a po obnově u bodu', 'agPoleFoto' in d['extra'] and s['f'] == 'data:image/png;' and s['popis'] == 'za plotem', [list(d['extra']), s])
            ok('Z2 body, zakázky a aktivita sedí, paměť je nepřepsala', 'CIZÍ' not in s['b'] and 'Ž1' in s['b'] and 'L2' in s['b'] and 'Druhá' in s['p'] and s['akt'] and s['akt']['pts']['a'] == 7, s)
            await ctx.close()

        async def plno():
            ctx, p = await stranka()
            await p.evaluate("""z => { const t = IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction = function (s, m) { const x = t.apply(this, arguments); if (this.name === 'agPoleFoto' && m === 'readwrite') setTimeout(() => { try { x.abort(); } catch (e) { } }, 0); return x; };
                AGZaloha.obnov(JSON.parse(z)); }""", z)
            o = p.locator('.ag-dlg-overlay.open')
            await o.wait_for(timeout=15000)
            txt = await o.inner_text()
            async with p.expect_navigation(timeout=30000):
                await o.locator('button').last.click()
            await nacti(p)
            s = await p.evaluate(STAV)
            ok('Z3 fotky se nevešly → řekne to, body jsou zpátky', 'není úplná' in txt and 'L2' in s['b'], [txt, s])
            e = await p.evaluate("""async z => { idbRestoreAll = async () => false; let m = ''; const pred = localStorage.length; try { await AGZaloha.obnov(JSON.parse(z), { bezReload: true }); } catch (x) { m = x.message; }
                localStorage.setItem('agZk', '1'); return [m, localStorage.getItem('agZk'), window._agObnovuje, localStorage.length - pred]; }""", z)
            ok('Z4 neúspěšná obnova uvolní zámek a data zůstanou', 'původní data' in e[0] and e[1] == '1' and e[2] is False and e[3] == 1, e)
            await ctx.close()

        async def nemecky():
            ctx, p = await stranka('de')
            await T.cekej(p, "AGJazyk.t('Nechat výchozí') === 'Standard behalten'", 30)
            await p.evaluate("() => { const n = new Date(), k = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0'); "
                             "const d = JSON.stringify({ v: 1, days: { [k]: { ms: 7200000, dist: 4321, up: 30, down: 0, steps: 5000, pts: { a: 7, e: 2, d: 1 }, tools: {} } } }); sessionStorage.__d = d; }")
            # modul drží den v paměti → nastavit před načtením
            await p.add_init_script("if (sessionStorage.__d) { localStorage.setItem('agAkt_v1', sessionStorage.__d); }")
            await p.reload(wait_until='domcontentloaded')
            await nacti(p)
            await T.cekej(p, "AGJazyk.t('Nechat výchozí') === 'Standard behalten'", 30)
            await p.evaluate("() => agOpenMojeAktivita()")
            await p.wait_for_timeout(500)
            v = await p.evaluate("() => document.querySelector('.ag-akt-sum').innerText")
            ok('A1 souhrn aktivity německy', all(x in v for x in ('in der App', 'gelaufen', '7 neue Punkte', '2× Punkt geändert', '1× Punkt gelöscht', 'Anstieg')) and 'nov' not in v and 'krok' not in v, v)
            await p.evaluate("() => { document.querySelectorAll('.modal-overlay').forEach(m => m.style.display = 'none'); setStoredData('arRadiusMap', '200'); createNewProject(); }")
            await p.locator('.ag-dlg-overlay.open input').fill('Neu 1')
            await p.locator('.ag-dlg-overlay.open input').press('Enter')
            b = p.locator('.ag-dlg-overlay.open button', has_text='Standard behalten')
            await b.wait_for(timeout=10000)
            await b.click()
            ok('P1 „Nechat výchozí“ místo „Zrušit“, zakázka zůstane', 'Neu 1' in await p.evaluate("() => projects.find(x => x.id === activeProjectId).name"))
            await ctx.close()

        async def jedna(f):
            try:
                await f()
            except Exception as e:
                ok(f.__name__ + ' proběhne', False, repr(e))
        await asyncio.gather(jedna(cisty), jedna(plno), jedna(nemecky))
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
