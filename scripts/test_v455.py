# -*- coding: utf-8 -*-
u"""Regrese k v455 (1. 1. 2027): průběžné testování — import seznamů bodů.

  I1  CSV v uvozovkách, „čárka a mezera“, mezery v tisících, BOM a hlavička, kód s oddělovačem v uvozovkách
  I2  běžné CSV nehlásí plané „Něco se pokazilo“; záloha appky a prázdný soubor řeknou, co s nimi
  I3  nepřečtený řádek, bod, který už v zakázce je, a stejné číslo jinde se ohlásí (dřív se zahodily potichu)
  G1  Geodetické údaje ukazují ÚŘEDNÍ Y/X z databáze (ne zpětný přepočet), popisky řečí člověka, výška 0,00 se neukazuje
  J1  německy jsou přeložené hlášky v horní bublině i okno Geodetické údaje
  S1  telefon na šířku: v Mých bodech jsou vidět body, v Geodetických údajích údaje, panel Vrstvy nezakrývá tlačítka
  S2  320 px a písmo 130 %: volby v Nastavení nevyjedou z displeje
  U1  stará data: souřadnice uložené jako text a bod bez id se načtou, nečitelný záznam zůstane odložený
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

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9550)
LAT, LNG = T.LAT, T.LNG
vysledky = []
NUL = ("() => { persistentCustomPoints.length = 0; arPoints = arPoints.filter(x => x.cat !== 'CUSTOM'); openManageModal(); window.__info = null; window.__t = [];"
       " if (!window.__ai) { window.__ai = 1; agInfo = x => { __info = String(x); }; const q = quickToast; quickToast = function (x) { __t.push(String(x)); return q.apply(this, arguments); }; } }")


def ok(jmeno, podminka, detail=''):
    vysledky.append(bool(podminka))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:900]), flush=True)


async def beh(url):
    from playwright.async_api import async_playwright
    chyby = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, service_workers='block',
                                   geolocation={'latitude': LAT, 'longitude': LNG, 'accuracy': 4}, permissions=['geolocation'])
        p = await ctx.new_page()
        p.on('pageerror', lambda e: chyby.append(str(e)[:200]))
        await p.route('**/*', V.route_vse)
        await p.add_init_script(T.INIT + "localStorage.removeItem('agPlnaVerze_v1');localStorage.setItem('agZemeUvod_v1','CZ');")
        await p.goto(url, wait_until='domcontentloaded')
        await T.cekej(p, "document.body.classList.contains('app-started') && window.agImportZprava && window.AGDomov", 60)

        async def imp(text, jmeno='seznam.csv', nul=True):
            if nul:
                await p.evaluate(NUL)
            await p.evaluate("() => { window.__info = null; }")
            await p.locator('#import-file').set_input_files({'name': jmeno, 'mimeType': 'text/plain', 'buffer': text.encode('utf-8')})
            await T.cekej(p, "window.__info !== null", 10)
            return await p.evaluate("() => ({ b: persistentCustomPoints.map(x => [x.name, +x.lat.toFixed(5), +x.lng.toFixed(5), x.vyska == null ? null : x.vyska, x.kod || null]), i: __info, t: __t })")

        B1 = ['5001', 50.09007, 14.43399, 234.76]
        tvary = {
            'uvozovky': '"5001","741867,21","1042850,48","234,76"\n',
            'carka_mezera': '5001, 741867.21, 1042850.48, 234.76\n',
            'tisice': '5001;741 867,21;1 042 850,48;234,76\n',
            'bom': '\ufeffČíslo;Y;X;Z\n5001;741867,21;1042850,48;234,76\n',
            'mezery': '5001 741867,21 1042850,48 234,76\n',
        }
        zle = {}
        for k, t in tvary.items():
            r = await imp(t)
            if [x[:4] for x in r['b']] != [B1] or 'Nepřečtené' in r['i'] or r['t']:
                zle[k] = r
        kod = await imp('5001;741867.21;1042850.48;234.76;"roh; vlevo ""A"""\n')
        ok('I1 pět tvarů seznamu dá tentýž bod, kód v uvozovkách zůstane celý', not zle and kod['b'][0][4] == 'roh; vlevo "A"', [zle, kod])

        zaloha = await imp('{"ver":1}', 'zaloha.json')
        nic = await imp('ahoj;svete\n')
        ok('I2 záloha a prázdný seznam řeknou, co dál; nic planého', 'Obnovit ze zálohy' in zaloha['i'] and 'nenašly žádné body' in nic['i'] and not zaloha['t'] and not nic['t'], [zaloha, nic])

        a = await imp('5001;741867.21;1042850.48;1\n5002;74x;104\n5003;741860.1;1042850.48;1\n')
        b = await imp('5001;741867.21;1042850.48;1\n5003;741860.9;1042850.48;1\n5004;741850;1042850;1\n', nul=False)
        ok('I3 nepřečtený řádek, opakovaný bod i posunutý bod se ohlásí', 'Přidáno bodů: 2' in a['i'] and 'Nepřečtené řádky: 1' in a['i'] and '5002;74x' in a['i']
           and 'Přidáno bodů: 1' in b['i'] and 'Už v zakázce jsou: 1' in b['i'] and 'o kousek jinde: 1 (5003)' in b['i'] and len(b['b']) == 3, [a, b])
        bod = '''vyska => agCuzkBod(18, { ZTLTL: '1425', CISLO: 12, PL: 2, DRUH: 'TB', Y: '  742774.07', X: ' 1041570.24', VYSKA: vyska, B: null, GPS: null, ZM50: ' 1224', TYPV: 0, OBJECTID: 2530, ID: 2530,
            GEODETICKE_UDAJE: 'https://geoportal.cuzk.cz/x', NAZEV_OKRES: 'Hlavní město Praha', NAZEV_KU: 'Bubeneč', NAZEV_SMO5: 'PRAHA 7-0' }, 14.41899, 50.10035, 10, {})'''
        cti = "v => { document.querySelectorAll('.modal-overlay').forEach(m => m.style.display = 'none'); agOpenGeodata((" + bod + ")(v)); return [...document.querySelectorAll('#aggd-body .geo-data-row')].map(r => [...r.children].map(c => c.textContent).join(' ')).join(' # ') + '|' + !!document.getElementById('aggd-mist'); }"
        g0, g1 = await p.evaluate(cti, '     0.00'), await p.evaluate(cti, '   234.76')
        ok('G1 úřední souřadnice, lidské popisky, výška 0 se neukáže', all(x in g1 for x in ('742774.07', '1041570.24', '234.76 m', 'Katastrální území Bubeneč', 'Triangulační list 1425', 'Přidružený bod 2', 'Mapový list PRAHA 7-0', '|true'))
           and not any(x in g1 for x in ('Nazev', 'Ztltl', 'Objectid', 'Typv', 'https')) and 'Výška' not in g0, [g0, g1])

        nem = await p.evaluate("async () => { await AGJazyk.set('de'); for (let i = 0; i < 40 && AGJazyk.t('Srovnej sever') === 'Srovnej sever'; i++) await new Promise(r => setTimeout(r, 100)); return ['Stahuji data…', 'Srovnej sever', 'GPS nestačí', 'Jedeš offline', 'Kompas nepovolen', 'Hledám GPS signál…', 'Triangulační list'].map(k => AGJazyk.t(k)); }")
        okno_de = await p.evaluate(cti, '   234.76')
        ok('J1 německy přeloženo', nem[0] == 'Lade Daten…' and nem[1] == 'Norden ausrichten' and 'Triangulierungsblatt' in okno_de and 'Höhe Bpv' in okno_de, [nem, okno_de])
        sirka = '''async () => {
            const cekej = ms => new Promise(r => setTimeout(r, ms)), R = s => document.querySelector(s).getBoundingClientRect(), o = {};
            document.querySelectorAll('.modal-overlay').forEach(m => m.style.display = 'none');
            addImportedPoints([...Array(20).keys()].map(i => ({ name: 'S' + i, lat: 50.09 + i * 1e-3, lng: 14.43 })));
            toggleMapControls(); await cekej(500); const d = R('#dock'), m = R('#map-sheet'); o.mezera = Math.round(d.left - m.right); toggleMapControls();
            openManageModal(); await cekej(600); const c = document.querySelector('#manage-modal .modal-content'); c.scrollTop = 150; await cekej(200);
            o.body = [...document.querySelectorAll('#manage-list .cp-item')].filter(e => { const a = e.getBoundingClientRect(); return a.top >= 0 && a.bottom <= innerHeight; }).length;
            o.krizek = R('#manage-modal .agmc-x').top >= 0; closeManageModal(); await cekej(300);
            (VYROB)('   234.76');
            await cekej(300); o.udaje = [...document.querySelectorAll('#aggd-body .geo-data-row')].filter(e => e.getBoundingClientRect().bottom <= innerHeight).length;
            document.getElementById('aggd-modal').style.display = 'none'; return o; }'''.replace('VYROB', cti)
        await p.set_viewport_size({'width': 780, 'height': 360})
        await p.wait_for_timeout(400)
        s1 = await p.evaluate(sirka)
        ok('S1 na šířku jsou vidět body i údaje a vrstvy nic nezakrývají', s1['mezera'] >= 0 and s1['body'] >= 2 and s1['krizek'] and s1['udaje'] >= 5, s1)
        await p.set_viewport_size({'width': 320, 'height': 640})
        s2 = await p.evaluate('''async () => { visSettings.fontScale = 1.3; document.getElementById('v-font-scale').value = 130; document.documentElement.style.setProperty('--ag-font-scale', 1.3); openSettings(); await new Promise(r => setTimeout(r, 600));
            return [...document.querySelectorAll('#settings-modal .st-seg')].filter(e => e.offsetWidth).map(e => Math.round(e.getBoundingClientRect().right)); }''')
        ok('S2 volby v Nastavení se vejdou', len(s2) >= 2 and max(s2) <= 320, s2)
        import json
        for data, cekam in ((json.dumps([{'id': 'a', 'name': 'T1', 'lat': '50.0757', 'lng': '14.4381', 'vyska': '234.5', 'cat': 'CUSTOM', 'type': 'custom'}, {'name': 'T2', 'lat': 50.0758, 'lng': 14.4382, 'cat': 'CUSTOM', 'type': 'custom'}, None]), True), ('[{"id":"a","na', False)):
            c2 = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, service_workers='block')
            q = await c2.new_page()
            await q.route('**/*', V.route_vse)
            await q.add_init_script(T.INIT + "localStorage.setItem('default_arCustomPoints12', %s);" % json.dumps(data))
            await q.goto(url, wait_until='domcontentloaded')
            await T.cekej(q, "document.body.classList.contains('app-started')", 60)
            await q.wait_for_timeout(400)
            u = await q.evaluate("() => [persistentCustomPoints.map(x => [x.name, x.lat, x.vyska == null ? null : x.vyska, !!x.id]), localStorage.getItem('agPoskozeneBody_v1')]")
            if cekam:
                ok('U1 body se souřadnicemi v textu a bez id přežijí', u[0] == [['T1', 50.0757, 234.5, True], ['T2', 50.0758, None, True]], u)
            else:
                ok('U1 nečitelný záznam zůstal odložený', u[1] == data, u)
            await c2.close()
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
