# -*- coding: utf-8 -*-
u"""Regrese k úklidu 18. 9. 2026 (v360): navigace k dalekému bodu, podklad mapy, Nástroje, Nastavení → Aplikace.

  (A trasa k dalekému cíli: počítaná trasa terénem je od v450 pryč.)
  B  PODKLAD MAPY: karta rastru (#ms-base-osm) je pryč; v Podkladu jsou Mapa (vektor), Ortofoto a Katastr
     (přepínač vrstvy, #btn-katastr); ve Vrstvách řádek Katastrální mapa už není; vektor je VÝCHOZÍ zapnutý
     (bez uložené volby + fixture → stav zapnuto); hlídač okolí hlásí toastem, ne dialogem.
  C  NÁSTROJE (uživatel prošel všechny): 17 dalších schovaných (strop 30), žádný schovaný nástroj v seznamu
     úkonů ani v okně rozcestníku; Srovnat AR = jen Kompas + Srovnat sever; Přesné měření = průvodce, Přesná GPS,
     Opravit GPS (rozcestník: chůzí po hraně · z mapy · podle bodu), Dvěma telefony (DGPS · akustika),
     Kontrolní měření, Kde se dá měřit; Lovci bodů v Učit se; Skryté body v Zaznamenat; Vzdálené body do AR
     v Podkladech; „Proč ±N m?" bere živou přesnost GPS; profily práce bez schovaných nástrojů;
     Korekce přejmenovaná na „Skutečnou délku z pásma nebo dálkoměru".
  D  NASTAVENÍ → APLIKACE (dřív Údržba + boční „Více"): čtyři sekce v pořadí Pomoc a návody · O aplikaci ·
     Záloha · Místo v telefonu; tlačítka modulů na svém místě (Funguje mi všechno?, Napsat autorovi pod Pomoc;
     Historie pod O aplikaci); žádné tlačítko „Více" (toggleMenu); Skryté body v Data → Zakázka; pruh pod
     záložkami = Návod; záložka se jmenuje Aplikace; hledání v Nastavení zná „Aplikace".
  E  bez chyb stránky

Spuštění:  python scripts/test_v360.py [port]
"""
import io
import os
import re
import sys
import json
import asyncio

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import test_mapa_vektor as T  # noqa: E402  (server s fixture, stranka, cekej, INIT)

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9260)
vysledky = []


def ok(jmeno, podminka, detail=''):
    vysledky.append((jmeno, bool(podminka), detail))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:500]))


def src(rel):
    return io.open(os.path.join(ROOT, rel), encoding='utf-8').read()


SCHOVANE = ['ar-metr', 'openCheckDist', 'openDmtVolume', 'track-log', 'kvalita-bodu', 'overeni-bodu', 'usadit-ar',
            'srovnat-sever', 'ar-calib2', 'orient-point', 'sever-slunce', 'fov-kalib', 'ar-visual-track',
            'sky-obstruction', 'prohlidka', 'brifink']


def staticke():
    ok('A0s mapa-data: limity dlaždic po zoomu (z15/z14/z13), cache ≥ 64', "MAX_DLAZDIC = { 15: 16, 14: 25, 13: 64 }" in src('js/mapa-data.js') and 'MAX_CACHE = 100' in src('js/mapa-data.js'))
    ix = src('index.html')
    ok('B0s index.html: bez karty rastru, Katastr karta v Podkladu, žádný řádek Katastrální mapa ve Vrstvách', 'id="ms-base-osm"' not in ix and 'id="btn-katastr" class="ms-pod-c' in ix and 'class="ms-row" id="btn-katastr"' not in ix)
    ok('B0s mapa-vektor: výchozí zapnuto', "var st = { zap: true, styl: 'auto', url: '' }" in src('js/mapa-vektor.js'))
    h = src('js/hlidac-okoli.js')
    ok('B0s hlídač okolí hlásí změnu stavu toastem, ne dialogem agInfo (s mapou pro všechny by nag vyskakoval u každého domu)', "window.agInfo && window.agInfo(s.text" not in h and "quickToast" in h[h.index('function tik()'):h.index('function popisProBod')])
    r = src('js/tools-registry.js')
    for k in SCHOVANE:
        m = re.search(r"\{ k: '%s'[^\n]*" % re.escape(k), r)
        ok('C0s %s je hidden' % k, m and 'hidden: 1' in m.group(0), m and m.group(0)[:80])
    ok('C0s strop schovaných je 30', 'HIDDEN_MAX = 30' in src('scripts/check_tools_registry.py'))
    ok('C0s rozcestníky opravit-gps a dva-telefony v registru i v HUBS', "k: 'opravit-gps'" in r and "k: 'dva-telefony'" in r and "id: 'opravit-gps'" in src('js/tools-hub.js') and "id: 'dva-telefony'" in src('js/tools-hub.js'))
    ok('C0s korekce přejmenovaná', "vl: 'Skutečnou délku z pásma nebo dálkoměru'" in r and "vl: 'S korekcí na teplotu a tlak'" not in r)
    ok('C0s profily práce bez schovaných nástrojů', not any(("'%s'" % k) in r[r.index('var PROFILES'):r.index('var T = [')] for k in SCHOVANE))
    ok('C0s návody rozcestníků ve všech jazycích', all(('"opravit-gps"' in src('data/navody%s.json' % l) and '"dva-telefony"' in src('data/navody%s.json' % l)) for l in ['', '-en', '-de', '-pl', '-es', '-it']))
    ok('D0s index.html (18. 9. večer): stránka Záloha a údržba bez „Více", Skryté body v ní, žádný pruh #ag-set-strip', 'toggleMenu' not in ix[ix.index('id="tab-udrzba"'):ix.index('id="tab-ucet"')] and ix.index('id="set-skryte-body"') > ix.index('id="tab-udrzba"') and ix.index('id="set-skryte-body"') < ix.index('id="tab-ucet"') and 'id="ag-set-strip"' not in ix)


async def beh(url):
    from playwright.async_api import async_playwright
    fixture = url.replace('/index.html', '/tests/fixtures/mapa-praha.pmtiles')
    async with async_playwright() as pw:
        br = await pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        chyby = []
        # ŽÁDNÁ uložená volba mapy (agMapaVektor_v1) — vektor musí naběhnout sám; adresa dat = fixture přes Nastavení → Data
        init = T.INIT + "localStorage.removeItem('agMapaVektor_v1'); localStorage.setItem('agMapaVektor_v1', JSON.stringify({url:%s}));" % json.dumps(fixture)
        ctx, page = await T.stranka(br, url, init, chyby)
        ok('0 appka nastartovala', await T.cekej(page, "document.body.classList.contains('app-started')"))

        # ================= B: podklad ==========================================================
        ok('B1 vektorová mapa naběhla SAMA (bez uložené volby zap)', await T.cekej(page, "window.AGMapaVektor && AGMapaVektor.nastaveni().zap === true && AGMapaVektor.stav() === 'zapnuto' && AGMapaVektor.mapa() && AGMapaVektor.mapa().isStyleLoaded()", 90), await page.evaluate("() => window.AGMapaVektor && [AGMapaVektor.stav(), AGMapaVektor.nastaveni(), AGMapaVektor.chyba()]"))
        await page.evaluate("() => { document.getElementById('map-controls').classList.add('expanded'); AGMapaPanel.tab('podklad'); }")
        await page.wait_for_timeout(400)
        b2 = await page.evaluate("""() => { var pod = document.querySelector('.ms-tab[data-ms-tab="podklad"]'); var karty = Array.from(pod.querySelectorAll('#ms-base .ms-pod-c')).map(b => ({ id: b.id, on: b.classList.contains('on'), t: b.querySelector('b').textContent.trim() }));
            var vr = document.querySelector('.ms-tab[data-ms-tab="vrstvy"]'); return { karty: karty, rastr: !!document.getElementById('ms-base-osm'), katastrVeVrstvach: !!vr.querySelector('#btn-katastr'), katastrVPodkladu: !!pod.querySelector('#btn-katastr') }; }""")
        ok('B2 Podklad = Mapa (svítí) · Ortofoto · Katastr; bez karty rastru; Katastr není ve Vrstvách', b2 and [k['id'] for k in b2['karty']] == ['ms-base-vektor', 'btn-baselayer', 'btn-katastr'] and b2['karty'][0]['on'] and b2['karty'][0]['t'] == 'Mapa' and not b2['karty'][1]['on'] and not b2['rastr'] and b2['katastrVPodkladu'] and not b2['katastrVeVrstvach'], b2)
        b3 = await page.evaluate("() => { var k = document.getElementById('btn-katastr'); k.click(); var po = k.classList.contains('ctrl-active') && !!visSettings.showKatastr; k.click(); return { po: po, zpet: !k.classList.contains('ctrl-active') && !visSettings.showKatastr, mapaOn: document.getElementById('ms-base-vektor').classList.contains('on') }; }")
        ok('B3 karta Katastr zapíná/vypíná vrstvu, karta Mapa svítí dál', b3 and b3['po'] and b3['zpet'] and b3['mapaOn'], b3)
        await page.evaluate("() => { document.getElementById('map-controls').classList.remove('expanded'); }")

        # ================= C: nástroje =========================================================
        await page.evaluate("() => { document.getElementById('map-controls').classList.remove('expanded'); }")
        await page.tap('#dock-nastroje-btn')
        ok('C0 seznam úkonů otevřený', await T.cekej(page, "window.AGUkony && document.getElementById('ag-uk-list') && getComputedStyle(document.getElementById('tools-modal')).display !== 'none'", 30))
        await page.evaluate("() => { currentGpsAccuracy = 2.7; AGUkony.rebuild(); }")
        await page.wait_for_timeout(400)
        c = await page.evaluate("""() => {
            var host = document.getElementById('ag-uk-list'); var strany = {};
            host.querySelectorAll('.ag-uk-page').forEach(function (p) { strany[p.getAttribute('data-page')] = Array.from(p.querySelectorAll('.ag-uk-i:not(.ag-uk-sub-i)')).map(r => r.getAttribute('data-k')).filter(Boolean); });
            var vsechny = [].concat.apply([], Object.keys(strany).map(k => strany[k]));
            var hub = host.querySelector('.ag-uk-i[data-k="opravit-gps"]'); var hubSub = hub ? hub.querySelector('.ag-uk-i-h, small, .ag-uk-sub-t') : null;
            var hubRow = hub && hub.textContent;
            var gnss = host.querySelector('.ag-uk-i[data-k="gnss-signal"]'); if (gnss) gnss.click();
            var procRow = host.querySelector('.ag-uk-sub-i[data-k="chybovy-rozpocet"]');
            return { strany: strany, vsechny: vsechny, hubRow: hubRow, proc: procRow && procRow.textContent, hubItems: AGReg.hubItems('gnss-signal'), pod: AGReg.hubItems('podklady-katastr'), skryte: AGReg.get('hidden-points').verb, dosah: AGReg.hubOf('ar-dosah') }; }""")
        schov_v_seznamu = [k for k in SCHOVANE if c and k in c['vsechny']]
        ok('C1 žádný schovaný nástroj v seznamu úkonů', c and not schov_v_seznamu, schov_v_seznamu)
        ok('C2 Srovnat AR = jen Kompas + Srovnat sever', c and c['strany'].get('Srovnat AR') == ['kompas', 'agOpenCalibrate'], c and c['strany'].get('Srovnat AR'))
        ok('C3 Přesné měření = průvodce, Přesná GPS, Opravit GPS, Dvěma telefony, Kontrolní měření, Kde se dá měřit, Terénní zkouška', c and c['strany'].get('Přesné měření') == ['presne-mereni', 'brutal-gps', 'opravit-gps', 'dva-telefony', 'dvoji-mereni', 'kvalita-gps-mapa', 'terenni-zkouska'], c and c['strany'].get('Přesné měření'))
        ok('C4 řádek Opravit GPS vypisuje své položky', c and c['hubRow'] and 'chůzí po hraně' in c['hubRow'] and 'z mapy za chůze' in c['hubRow'] and 'podle známého bodu' in c['hubRow'], c and c['hubRow'])
        ok('C5 „Proč ±2,7 m?" bere živou přesnost GPS (rozbalený Signál GNSS)', c and c['proc'] and 'Proč ±2,7 m?' in c['proc'], c and c['proc'])
        ok('C6 hubItems bez schovaných (sky-obstruction), Podklady mají ar-dosah, ne prohlidku', c and 'sky-obstruction' not in c['hubItems'] and 'ar-dosah' in c['pod'] and 'prohlidka' not in c['pod'], c and (c['hubItems'], c['pod']))
        # „Učit se" je sekce na stránce Další (sloučená slovesa, test_v332 A3b)
        ok('C7 Skryté body v Zaznamenat, Vzdálené body v rozcestníku Podklady', c and c['skryte'] == 'Zaznamenat' and c['dosah'] == 'podklady-katastr' and 'hidden-points' in c['strany'].get('Zaznamenat', []) and 'hidden-points' not in c['strany'].get('Katastr a podklady', []), c and (c['skryte'], c['dosah'], c['strany'].get('dalsi')))
        await page.evaluate("() => { document.getElementById('tools-modal').style.display = 'none'; }")

        # ================= D: Nastavení → Záloha a údržba + Účet a aplikace (18. 9. večer: stránky místo záložky Aplikace) ====
        await page.evaluate("() => { openSettings(); switchTab('tab-udrzba'); }")
        await page.wait_for_timeout(1200)
        d = await page.evaluate("""() => {
            function sekce(id) { var tab = document.getElementById(id); var out = [], cur = null;
                Array.from(tab.children).forEach(function (el) { if (el.classList.contains('ag-set-drop') || getComputedStyle(el).display === 'none') return;
                    if (el.classList.contains('set-h')) { cur = { h: (el.getAttribute('data-ag-cs') || el.textContent).trim(), ids: [] }; out.push(cur); } else if (cur) { cur.ids.push(el.id || (el.getAttribute('onclick') || '').slice(0, 30)); } });
                return out; }
            var sk = document.getElementById('set-skryte-body');
            return { udrzba: sekce('tab-udrzba'), ucet: sekce('tab-ucet'), lbl: document.getElementById('set-title').textContent.trim(),
                     vice: !!document.getElementById('tab-udrzba').querySelector('[onclick*="toggleMenu"]'), strip: !!document.getElementById('ag-set-strip'),
                     skryteVUdrzbe: !!(sk && sk.closest('#tab-udrzba')), back: !document.getElementById('set-back').hidden,
                     fb: (function () { var b = document.getElementById('ag-fb-set-btn'); return b ? getComputedStyle(b).display : 'neni'; })(),
                     zdravi: (function () { var b = document.getElementById('ag-zdravi-set-btn'); return b ? getComputedStyle(b).display : 'neni'; })() };
        }""")
        nadpisy = [x['h'] for x in d['udrzba']] if d else []
        ok('D1 Záloha a údržba: sekce v pořadí Záloha · Body · Místo v telefonu', d and nadpisy[:3] == ['Záloha', 'Body', 'Místo v telefonu'], nadpisy)
        def sek(h, kde='udrzba'):
            return next((x['ids'] for x in d[kde] if x['h'] == h), []) if d else []
        ok('D2 Napsat autorovi a Funguje mi všechno? v Nastavení NEJSOU (jsou v Nástrojích)', d and d['fb'] in ('neni', 'none') and d['zdravi'] in ('neni', 'none'), d and (d['fb'], d['zdravi']))
        ok('D3 Účet a aplikace: O aplikaci + Historie + Návod pod sekcí Aplikace', 'set-about-btn' in sek('Aplikace', 'ucet') and 'hist-set-btn' in sek('Aplikace', 'ucet') and 'set-navod-btn' in sek('Aplikace', 'ucet'), sek('Aplikace', 'ucet'))
        ok('D4 Záloha má tlačítka zálohy; Místo v telefonu má úklid, Uvolnit místo a profil zařízení', any('exportAllData' in x for x in sek('Záloha')) and any('clearAllPoints' in x for x in sek('Místo v telefonu')) and 'ag-uvolnit' in sek('Místo v telefonu') and 'ag-dev-box' in sek('Místo v telefonu'), (sek('Záloha'), sek('Místo v telefonu')))
        ok('D5 stránka se jmenuje Záloha a údržba, má Zpět, bez „Více" a bez pruhu', d and d['lbl'] == 'Záloha a údržba' and d['back'] and not d['vice'] and not d['strip'], d and (d['lbl'], d['back'], d['vice'], d['strip']))
        ok('D6 Skryté body na stránce Záloha a údržba (sekce Body)', d and d['skryteVUdrzbe'] and 'set-skryte-body' in sek('Body'), d)
        await page.evaluate("() => { document.getElementById('settings-modal').style.display = 'none'; }")

        vazne = [x for x in chyby if 'Failed to load resource' not in x and 'WebGL' not in x and 'ERR_FAILED' not in x]
        ok('E bez chyb stránky', not vazne, vazne[:5])
        await ctx.close()


def main():
    staticke()
    srv, url = T.server(PORT)
    if not srv:
        print('CHYBA: server se nepodarilo spustit'); return 2
    try:
        asyncio.run(beh(url))
    finally:
        srv.terminate()
    spatne = [v for v in vysledky if not v[1]]
    print('-' * 60)
    print('proslo %d / %d' % (len(vysledky) - len(spatne), len(vysledky)))
    return 1 if spatne else 0


if __name__ == '__main__':
    sys.exit(main())
