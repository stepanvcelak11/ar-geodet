# -*- coding: utf-8 -*-
u"""Regrese k v450 (26. 12. 2026): navigace v kapse, hodinky Garmin, značky terénu, celý svět, trasa pryč.

  V  VÝPOČET SMĚRU Z CHŮZE (simulace se šumem GPS): přímo / šikmo / pryč / zpátky, stání = ticho,
     otočka se pozná do 6 s, u bodu „blízko" a pak „jsi u bodu"
  N  NASTAVENÍ: poškozené uložené hodnoty se srovnají, počty jdou změnit a přežijí nové otevření
  K  NAVIGACE V KAPSE v Základu: karta bodu → V kapse → Spustit; vibruje 3× při chůzi k bodu a 1× od bodu;
     černá obrazovka nic nepropustí, krátké klepnutí ji nezavře, podržení ano; bez vibrací to řekne
  H  HODINKY: bez účtu to řekne; kód → /watch/claim; zvolený bod → /watch/target i s počty vibrací; konec → stop
  T  TERÉN: strmá stráň dá značku, rovina žádnou; sráz, lom a důl; klepnutí ukáže kartu; vypínač ve Vrstvách
  R  počítaná trasa je pryč, k cíli vede přímá čára
  S  SVĚT: v New Yorku země XX, UTM 18N, mapa světa, karta „Appka funguje i tady"
  Z  bez chyb stránky
"""
import json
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

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9450)
LAT, LNG = T.LAT, T.LNG
vysledky = []


def ok(jmeno, podminka, detail=''):
    vysledky.append((jmeno, bool(podminka), detail))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:700]))


async def cesta(route, request):
    if request.url.startswith(('http://127.0.0.1', 'data:', 'blob:')):
        return await route.continue_()
    return await route.abort()

SIM = """() => {
    const K = AGKapsa._test, rad = Math.PI / 180; let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, g = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.283 * rnd());
    // bloudění polohy: za chůze 0,12 × přesnost za vteřinu, vestoje 0,05 (telefon na místě polohu drží líp)
    function beh(smer, v, acc, sek, start) {
        const bl = acc * (v ? 0.12 : 0.05);
        let la = 50, lo = 15, s = {}, bx = 0, by = 0, out = []; const c = { lat: 50 + start / 111320, lng: 15 };
        for (let t = 0; t < sek * 1000; t += 1000) {
            const a = (typeof smer === 'function' ? smer(t / 1000) : smer) * rad; la += v * Math.cos(a) / 111320; lo += v * Math.sin(a) / 111320 / Math.cos(50 * rad);
            bx = bx * 0.97 + g() * bl; by = by * 0.97 + g() * bl;
            const p = { lat: la + (by + g() * 0.3) / 111320, lng: lo + (bx + g() * 0.3) / 71555, acc: acc };
            for (const dt of [0, 500]) { const u = K.krok(s, t + dt, p, c, K.VYCHOZI); if (u) out.push({ t: t / 1000, s: u.stav, n: u.novy, d: u.dorazil, h: u.hlas }); }
        } return out;
    }
    const podil = (o, st) => o.length ? o.filter(x => x.s === st).length / o.length : 0;
    const ot = beh(t => t < 30 ? 0 : 180, 1.3, 4, 60, 300).filter(x => x.t >= 30 && x.s === 'pryc')[0], doj = beh(0, 1.3, 4, 60, 60);
    return { primo: podil(beh(0, 1.3, 4, 60, 300), 'primo'), sikmo: podil(beh(50, 1.3, 4, 60, 300), 'sikmo'), pryc: podil(beh(110, 1.3, 4, 60, 300), 'pryc'), zpet: podil(beh(180, 1.3, 4, 60, 300), 'pryc'),
             stoji: beh(0, 0, 4, 60, 300).length, otocka: ot && ot.t - 30, zpetHlas: ot && ot.h, blizko: doj.some(x => x.s === 'blizko' && !x.d), uBodu: doj.filter(x => x.d).map(x => x.h),
             vzory: [K.vzorVibraci('pryc', K.VYCHOZI).length, K.vzorVibraci('sikmo', K.VYCHOZI).length, K.vzorVibraci('primo', K.VYCHOZI).length], srov: K.srovnej({ stav: { pryc: { n: 99, vib: 'x' } }, interval: 'abc', blizko: 7, hlasitost: -5, delka: 'q' }) };
}"""
CEKEJ = "document.body.classList.contains('app-started') && window.AGKapsa && window.AGHodinky && window.AGMapaTeren && window.AGCilNav && typeof userLat === 'number' && userLat"


async def beh(url):
    from playwright.async_api import async_playwright
    fx = url.replace('/index.html', '/tests/fixtures/mapa-praha.pmtiles')
    chyby = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])

        async def stranka(la, lo, extra=''):
            ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, service_workers='block',
                                       geolocation={'latitude': la, 'longitude': lo, 'accuracy': 4}, permissions=['geolocation', 'camera'])
            p = await ctx.new_page()
            p.on('pageerror', lambda e: chyby.append(str(e)[:200]))
            await p.route('**/*', cesta)
            await p.add_init_script(T.INIT + "localStorage.removeItem('agPlnaVerze_v1');localStorage.setItem('agMapaVektor_v1', JSON.stringify({zap:true, styl:'auto', url:%s}));" % json.dumps(fx)
                                    + "window._vib=[];navigator.vibrate=function(v){if(v)window._vib.push(v);return true;};window._rec=[];if(window.speechSynthesis)speechSynthesis.speak=function(u){window._rec.push(u.text);};" + extra)
            await p.goto(url, wait_until='domcontentloaded', timeout=60000)
            await p.wait_for_function(CEKEJ, timeout=60000)
            return ctx, p

        ctx, p = await stranka(LAT, LNG)
        # ---------------- V + N: výpočet ----------------
        s = await p.evaluate(SIM)
        ok('V1 směr z chůze: přímo, šikmo, pryč, zpátky', min(s['primo'], s['sikmo'], s['pryc'], s['zpet']) >= 0.85, s)
        ok('V2 stání = ticho, otočka do 6 s s hlasem „Zpátky"', s['stoji'] <= 1 and s['otocka'] is not None and s['otocka'] <= 6 and 'Zpátky' in s['zpetHlas'], s)
        ok('V3 blízko a pak jednou „Jsi u bodu."', s['blizko'] and s['uBodu'] == ['Jsi u bodu.'], s)
        q = s['srov']
        ok('N1 počty 1/2/3 a poškozené nastavení se srovná', s['vzory'] == [1, 3, 5] and q['stav']['pryc'] == {'n': 5, 'vib': True, 'zvuk': True, 'hlas': True} and q['interval'] == 5 and q['blizko'] == 10 and q['hlasitost'] == 10 and q['delka'] == 'stredni', s)

        # ---------------- K: navigace v kapse ----------------
        await p.evaluate("([la, lo]) => { const b = { id: 'kap-1', name: 'M12', lat: la + 0.0012, lng: lo, type: 'custom', cat: 'CUSTOM', hidden: false }; arPoints.push(b); showDetails(b, 133); }", [LAT, LNG])
        await p.wait_for_selector('#ag-kb-acts [data-a="kapsa"]', timeout=10000)
        await p.wait_for_timeout(700)
        await p.locator('#ag-kb-acts [data-a="kapsa"]').click()
        await p.wait_for_selector('#ag-kapsa [data-a="start"]', timeout=8000)
        await p.locator('#ag-kapsa [data-a="plus"][data-s="pryc"]').click()
        await p.locator('#ag-kapsa [data-a="min"][data-s="pryc"]').click()
        await p.locator('#ag-kapsa [data-a="zkus"][data-s="sikmo"]').click()
        z = await p.evaluate("[_vib.slice(-1)[0].length, highlightedPointId, document.querySelector('#ag-kapsa .kp-cil').textContent, JSON.parse(localStorage.getItem('agKapsa_v1')).stav.pryc.n]")
        ok('K1 karta → V kapse: bod je cíl, Vyzkoušet vibruje 2×, počty se ukládají', z[0] == 3 and z[1] == 'kap-1' and 'M12' in z[2] and z[3] == 1, z)
        await p.locator('#ag-kapsa [data-a="start"]').click()
        await p.wait_for_selector('#ag-kapsa-cerna', timeout=5000)
        await p.evaluate("_vib.length = 0")

        async def jdi(kroku, sm):
            for i in range(kroku):
                jdi.la += sm * 1.6 / 111320
                await ctx.set_geolocation({'latitude': jdi.la, 'longitude': LNG, 'accuracy': 4})
                await p.wait_for_timeout(600)
        jdi.la = LAT
        await jdi(14, 1)
        k = await p.evaluate("[_vib.map(v => v.length), _rec, document.getElementById('ag-kapsa-txt').textContent, document.getElementById('ag-kapsa-d').textContent]")
        ok('K2 chůze k bodu = 3 vibrace a hlas „Rovně"', 5 in k[0] and any('Rovně' in r for r in k[1]) and k[2] == 'Rovně' and k[3].endswith(' m'), k)
        await p.evaluate("_vib.length = 0")
        await jdi(16, -1)
        k = await p.evaluate("[_vib.map(v => v.length), document.getElementById('ag-kapsa-txt').textContent]")
        ok('K3 chůze od bodu = 1 vibrace, „Zpátky"', k[0] and k[0][-1] == 1 and k[1] == 'Zpátky', k)
        oken = "[...document.querySelectorAll('.modal-overlay')].filter(m => m.offsetHeight && getComputedStyle(m).visibility !== 'hidden' && +getComputedStyle(m).opacity > 0).length"
        pred = await p.evaluate(oken)
        await p.mouse.click(370, 700)
        await p.locator('#ag-kapsa-konec').click()
        zije = await p.evaluate("[AGKapsa.bezi(), !!document.getElementById('ag-kapsa-cerna'), " + oken + "]")
        bx = await p.locator('#ag-kapsa-konec').bounding_box()
        await p.mouse.move(bx['x'] + 40, bx['y'] + 20)
        await p.mouse.down()
        await p.wait_for_timeout(1800)
        await p.mouse.up()
        po = await p.evaluate("[AGKapsa.bezi(), !!document.getElementById('ag-kapsa-cerna')]")
        ok('K4 klepnutí nic neudělá, podržení ukončí', zije == [True, True, pred] and po == [False, False], [zije, po])
        # poloha zamrzne v kapse → dva dlouhé pulzy a hlas, ne ticho (vypadalo by jako „jdeš dobře")
        await p.evaluate("(() => { highlightedPointId = 'kap-1'; AGKapsa.spustit(); _vib.length = 0; _rec.length = 0; AGFix.ts = Date.now() - 20000; })()")
        await p.wait_for_timeout(1300)
        z = await p.evaluate("[_vib, _rec, document.getElementById('ag-kapsa-txt').textContent]")
        await p.evaluate("AGFix.ts = Date.now()")
        await p.wait_for_timeout(700)
        z2 = await p.evaluate("(() => { const t = document.getElementById('ag-kapsa-txt').textContent; AGKapsa.konec(); return t; })()")
        ok('K6 zamrzlá poloha se ozve jednou a po obnovení zmizí', len(z[0]) == 1 and z[0][0] == [900, 300, 900] and any('přestala' in r for r in z[1]) and 'přestala' in z[2] and 'přestala' not in z2, [z, z2])
        n = await p.evaluate("(() => { openSettings(); return ['set-kapsa', 'set-hodinky'].map(i => { const b = document.getElementById(i); return b && b.closest('.settings-tab').id; }); })()")
        ok('K5 Nastavení → Ovládání: Navigace v kapse a Hodinky Garmin', n == ['tab-ovladani', 'tab-ovladani'], n)
        await p.evaluate("document.getElementById('settings-modal').style.display = 'none'")

        # ---------------- H: hodinky ----------------
        h = await p.evaluate("""async () => {
            window._net = []; const puv = window.AGUcty, falesny = { currentUser: () => ({ id: 'u', name: 'Test' }), cloudFetch: (c, o) => { _net.push([c, o && o.body]); const kod = o && o.body && o.body.code; return Promise.resolve(kod === 'ZZZZZZ' ? { ok: false, status: 402 } : { ok: true, status: 200, data: { t: { c: 'M12' }, seen: 5 } }); } };
            window.AGUcty = Object.assign({}, puv, { currentUser: () => null }); AGHodinky.otevri(); const bez = document.getElementById('ag-hodinky-body').textContent;
            window.AGUcty = Object.assign({}, puv, falesny); AGHodinky.otevri();
            const k = document.getElementById('ag-hodinky-kod'), t = () => document.querySelector('#ag-hodinky [data-a="paruj"]').click(), st = () => document.getElementById('ag-hodinky-st').textContent;
            k.value = 'ab'; t(); const kratky = st(); k.value = 'zzz-zzz'; t(); await new Promise(r => setTimeout(r, 50)); const pro = st();
            k.value = 'abc 234'; t(); await new Promise(r => setTimeout(r, 100)); const hotovo = document.getElementById('ag-hodinky-body').textContent;
            AGHodinky._test.hlidej(); await new Promise(r => setTimeout(r, 50));
            document.querySelector('#ag-hodinky [data-a="zkus"]').click(); await new Promise(r => setTimeout(r, 50)); const zk = st();
            highlightedPointId = null; AGHodinky._test.hlidej(); await new Promise(r => setTimeout(r, 50));
            document.querySelector('#ag-hodinky [data-a="odpoj"]').click(); document.getElementById('ag-hodinky').style.display = 'none'; window.AGUcty = puv;
            return { bez, kratky, pro, hotovo, zk, net: _net, zbyl: localStorage.getItem('agHodinky_v1') };
        }""")
        ok('H1 bez účtu to řekne, krátký kód a chybějící Pro taky', 'přihlas' in h['bez'] and 'šest' in h['kratky'] and 'Pro' in h['pro'] and 'zdarma' in h['pro'], h)
        claim = [b for c, b in h['net'] if c == '/watch/claim'][-1]
        cil = [b for c, b in h['net'] if c == '/watch/target' and b and 'la' in b]
        ok('H2 kód se spáruje a zvolený bod jde do hodinek i s počty vibrací', claim['code'] == 'ABC234' and claim['job'] and 'propojené' in h['hotovo'] and len(cil) == 1 and cil[0]['c'] == 'M12' and cil[0]['v'] == {'p': 1, 's': 2, 'r': 3, 'i': 5, 'b': 10}, h)
        ok('H3 konec navádění bod smaže, odpojení zapomene párování', ['/watch/target', {'stop': True}] in h['net'] and h['zbyl'] == '{}' and 'M12' in h['zk'], h)

        # ---------------- R: přímka místo trasy ----------------
        await p.evaluate("highlightedPointId = 'kap-1'; viewMode = 'map'; applyViewMode(); updateNavGlow()")
        await p.wait_for_timeout(500)
        r = await p.evaluate("(() => { let n = []; map.eachLayer(l => { if (l instanceof L.Polyline && l.options.dashArray === '10,8') n.push(l.getLatLngs().length); }); return [n, typeof window.AGTrasa, !!document.getElementById('ms-trasa')]; })()")
        ok('R1 k cíli vede jen přímá čára, počítaná trasa ani její vypínač nejsou', r == [[2], 'undefined', False], r)
        await p.evaluate("highlightedPointId = null; updateNavGlow()")

        # ---------------- T: terén ----------------
        t = await p.evaluate("""async ([la, lo]) => {
            const px = AGMapaTeren._pixely, os = AGMapaTeren._osmFetch, ob = AGMapaData.oblast, m = 1 / 111320;
            AGMapaTeren._test.vymaz();
            const vyska = f => () => { const d = new Uint8ClampedArray(256 * 256 * 4); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const h = f(x, y) + 32768, i = (y * 256 + x) * 4; d[i] = Math.floor(h / 256); d[i + 1] = Math.floor(h) % 256; d[i + 2] = Math.round((h % 1) * 256) % 256; d[i + 3] = 255; } return Promise.resolve(d); };
            const sluz = { landcover: [], water: [], buildings: [], roads: [], pois: [], landuse: [{ geom: 'Polygon', props: { kind: 'quarry' }, polys: [[[[-60, 40], [-20, 40], [-20, 90], [-60, 90], [-60, 40]].map(q => ({ lat: la + q[1] * m, lng: lo + q[0] * m * 1.55 }))]] }], earth: [{ geom: 'LineString', props: { kind: 'cliff' }, lines: [[{ lat: la - 90 * m, lng: lo - 60 * m }, { lat: la - 90 * m, lng: lo + 60 * m }]] }] };
            AGMapaData.oblast = () => Promise.resolve(sluz);
            AGMapaTeren._osmFetch = () => Promise.resolve({ elements: [{ type: 'node', lat: la + 100 * m, lon: lo + 120 * m, tags: { man_made: 'mineshaft', name: 'Jáma Anna' } }] });
            map.setView([la, lo], 16, { animate: false });
            const poc = () => { const z = {}; AGMapaTeren.znacky().forEach(q => z[q.typ] = (z[q.typ] || 0) + 1); return z; };
            AGMapaTeren._pixely = vyska(() => 250); await AGMapaTeren.obnov(); const rovina = poc();
            AGMapaTeren._test.vymaz(); AGMapaTeren._pixely = vyska((x, y) => 250 + (255 - y) * 2.6); await AGMapaTeren.obnov(); const stran = poc();
            const mk = [...document.querySelectorAll('.leaflet-agTeren-pane .leaflet-marker-icon')], ro = mk.map(e => e.getBoundingClientRect()); let kryti = 0;
            ro.forEach((a, i) => ro.slice(i + 1).forEach(b => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 6 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 6) kryti++; }));
            const strmy = AGMapaTeren.znacky().filter(q => /svah/.test(q.typ))[0];
            const radek = document.getElementById('ms-teren'), vid = !radek.hidden; radek.click(); await new Promise(r => setTimeout(r, 300)); const vyp = document.querySelectorAll('.leaflet-agTeren-pane .leaflet-marker-icon').length; radek.click();
            AGMapaTeren._pixely = px; AGMapaTeren._osmFetch = os; AGMapaData.oblast = ob;
            // bez signálu na jednom místě: 70 marných pokusů o tutéž dlaždici nesmí nic shodit
            AGMapaTeren._test.vymaz(); AGMapaTeren._pixely = () => Promise.reject(new Error('bez signálu')); let pad = 0;
            for (let i = 0; i < 70; i++) { try { await AGMapaTeren.obnov(); } catch (e) { pad++; } }
            for (let i = 0; i < 6; i++) { try { AGMapaTeren.obnov(); } catch (e) { pad++; } }
            AGMapaTeren._pixely = px;
            return { pad, rovina, stran, kryti, sk: strmy && strmy.sk, vid, vyp, n: mk.length };
        }""", [LAT, LNG])
        ok('T1 rovina bez svahů, ale sráz, lom a důl jsou v mapě', not t['rovina'].get('svah') and not t['rovina'].get('svah2') and t['rovina'].get('sraz') and t['rovina'].get('lom') and t['rovina'].get('dul'), t)
        ok('T2 stráň má značky svahu, štítky se nekryjí', (t['stran'].get('svah', 0) + t['stran'].get('svah2', 0)) >= 3 and t['kryti'] == 0, t)
        ok('T3 vypínač ve Vrstvách značky schová', t['vid'] and t['vyp'] == 0 and t['n'] > 0, t)
        ok('T4 dlouho bez signálu: opakované neúspěchy nic neshodí', t['pad'] == 0, t)
        await ctx.close()

        # ---------------- S: svět ----------------
        ctx, p = await stranka(40.7128, -74.0060, "localStorage.setItem('agMapaVektor_v1', JSON.stringify({zap:true, styl:'den', url:''}));localStorage.removeItem('agZemeUvod_v1');")
        w = await p.evaluate("[AGSour.kod(), AGSour.text(userLat, userLng), AGMapaVektor.url(), AGSour.popisky().system]")
        ok('S1 New York: země XX, UTM 18N, mapa celého světa', w[0] == 'XX' and '583' in w[1] and w[2].endswith('svet.pmtiles') and '18' in w[3], w)
        # úvodní karta: ukáže se, že appka funguje, ne „Měříš v zemi: XX"
        try:
            await p.wait_for_function("(() => { const t = document.body.innerText; if (t.includes('funguje i tady') || t.includes('zemi: XX')) return true; document.querySelectorAll('.ag-dlg-overlay.open button').forEach(b => b.click()); return false; })()", polling=700, timeout=25000)
        except Exception:
            pass
        k = await p.evaluate("document.body.innerText")
        ok('S2 karta mimo Evropu: appka funguje i tady', 'zemi: XX' not in k and 'funguje i tady' in k, k[:400])
        v = await p.evaluate("(() => { addImportedPoints([{ name: 'vys', lat: userLat + 1e-4, lng: userLng }]); showDetails(persistentCustomPoints.slice(-1)[0], 11); return document.getElementById('bottom-sheet').innerText; })()")
        ok('S3 karta bodu v New Yorku nepíše Bpv', 'Bpv' not in v and 'ýška' in v, v[:300])
        await ctx.close()
        await br.close()
    ok('Z bez chyb stránky', not chyby, chyby[:4])


def main():
    srv, url = T.server(PORT)
    try:
        asyncio.run(beh(url))
    finally:
        srv.terminate()
    zle = [v for v in vysledky if not v[1]]
    print('\n%d/%d OK' % (len(vysledky) - len(zle), len(vysledky)))
    return 1 if zle else 0


if __name__ == '__main__':
    sys.exit(main())
