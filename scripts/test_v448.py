# -*- coding: utf-8 -*-
u"""Regrese k v448 (25. 12. 2026): kamera ukazuje tam, kam má.

  K  KOMPAS
     K1  Android s requestPermission (Chrome 151+): poslouchá absolutní senzor, azimut 96° (ne 356°)
     K2  iPhone: k magnetickému webkitCompassHeading se přičte deklinace
     K3  iPhone: staré srovnání severu se převede jednou (deklinace se nezapočítá dvakrát)
  P  PROMÍTÁNÍ (js/ar-projekce.js)
     P1  bod 10° vpravo leží tam, kde ho ukáže objektiv 26 mm — celá obrazovka i split
     P2  telefon nakloněný o 10°: obzor se otočí proti náklonu
     P3  na šířku: dva body vedle sebe leží vedle sebe
     P4  úsečka vedoucí za záda se ořízne, tam a zpět přes uhly() sedí
  H  HLÁŠKY
     H1  zakázaná poloha: celá obrazovka s postupem, „Pokračovat jen s mapou" ji zavře
     H2  nikde se neradí smazat ikonu z plochy
     H3  řádek o nejistotě je vidět, i když je cíl v záběru
  V  VÝŠKA
     V1  iPhone (nadmořská) i Android (elipsoid) dají stejnou výšku Bpv
  Z  bez chyb stránky
"""
import io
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
from ag_boot import BOOT_UCET  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9291)
LAT, LNG = T.LAT, T.LNG
UA_A = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36'
UA_I = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
vysledky = []


def ok(jmeno, podminka, detail=''):
    vysledky.append((jmeno, bool(podminka), detail))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]))


async def route_vse(route, request):
    u = request.url
    if u.startswith('http://127.0.0.1') or u.startswith('http://localhost') or u.startswith('data:') or u.startswith('blob:'):
        return await route.continue_()
    return await route.abort()

# video na výšku 720×1280 jako skutečný telefon (umělá kamera Chromia dává 640×480)
VIDEO = """Object.defineProperty(HTMLVideoElement.prototype,'videoWidth',{get(){return %d}});Object.defineProperty(HTMLVideoElement.prototype,'videoHeight',{get(){return %d}});"""
UHEL = "Object.defineProperty(ScreenOrientation.prototype,'angle',{get(){return %d}});"
KLID = "localStorage.setItem('arCompassCalibShown','1');"

# udalost(typ, {alpha,beta,gamma,absolute}, webkit)
JS = r"""window.__w = ms => new Promise(r => setTimeout(r, ms));
window.__ev = async (typ, o, wk, n) => { for (let i = 0; i < (n || 30); i++) { const e = new DeviceOrientationEvent(typ, o); if (wk != null) Object.defineProperty(e, 'webkitCompassHeading', { value: wk }); window.dispatchEvent(e); await __w(40); } };
window.__klid = () => { visSettings.headingSmoothing = 0; visSettings.autoCompassCorrection = false; visSettings.eyeHeight = 0.001; visSettings.arVerticalOffset = 0; };
window.__bod = (id, az, d) => { let pt = arPoints.find(p => p.id === id); if (!pt) { pt = { id: id, name: id, type: 'custom', cat: 'CUSTOM', hidden: false, lat: userLat, lng: userLng }; arPoints.push(pt); initARMarkers(); }
  pt.lat = userLat + d * Math.cos(az * Math.PI / 180) / 111200; pt.lng = userLng + d * Math.sin(az * Math.PI / 180) / (111320 * Math.cos(userLat * Math.PI / 180)); pt.currentDist = d; pt.currentBearing = az; return pt; };
window.__kde = pt => { const m = pt.element && pt.element.style.opacity !== '0' && pt.element.style.transform.match(/translate3d\(([-0-9.]+)px, ([-0-9.]+)px/), b = document.getElementById('ar-overlay'); return m ? [+(m[1] / b.clientWidth * 100).toFixed(1), +(m[2] / b.clientHeight * 100).toFixed(1)] : null; };"""


async def beh(url):
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        br = await pw.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
        chyby = []

        async def stranka(init='', ua=UA_A, vp=(390, 844), povol=True):
            ctx = await br.new_context(locale='cs-CZ', viewport={'width': vp[0], 'height': vp[1]}, user_agent=ua, has_touch=True, is_mobile=True, service_workers='block',
                                       geolocation={'latitude': LAT, 'longitude': LNG, 'accuracy': 4}, permissions=(['geolocation'] if povol else []) + ['camera'])
            page = await ctx.new_page()
            page.on('pageerror', lambda e: chyby.append('pageerror: ' + str(e)[:200]))
            await page.route('**/*', route_vse)
            await page.add_init_script(BOOT_UCET + KLID + VIDEO % ((720, 1280) if vp[1] > vp[0] else (1280, 720)) + JS + init)
            await page.goto(url, wait_until='domcontentloaded', timeout=60000)
            await T.cekej(page, "document.body.classList.contains('app-started')", 60)
            if povol:
                await T.cekej(page, "typeof userLat === 'number' && !!userLat && !!magneticDeclination", 40)
            await page.touchscreen.tap(60, 500)   # gesto pro requestPermission
            await page.wait_for_timeout(1500)
            return ctx, page

        # ---------------- K1, P1–P4, H3: Android ----------------
        ctx, page = await stranka()
        r = await page.evaluate("""async () => { __klid(); viewMode = 'both'; applyViewMode(); await __w(300);
            for (let i = 0; i < 30; i++) { window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha: 270, beta: 90, gamma: 0, absolute: true })); await __w(30);
              window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 10, beta: 90, gamma: 0, absolute: false })); await __w(30); }
            return { perm: typeof DeviceOrientationEvent.requestPermission, h: currentHeading, d: magneticDeclination }; }""")
        ok('K1 Android s requestPermission: azimut 90° + deklinace', r['perm'] == 'function' and abs(r['h'] - 90 - r['d']) < 0.7, r)
        p1 = await page.evaluate("""async () => { const o = {}; for (const m of ['ar', 'both']) { viewMode = m; applyViewMode(); await __w(900); const p = __bod('P', 10, 30);
            await __ev('deviceorientationabsolute', { alpha: magneticDeclination, beta: 90, gamma: 0, absolute: true });
            const b = document.getElementById('camera-container'), W = b.clientWidth, H = b.clientHeight, k = Math.tan(33.5 * Math.PI / 180);
            const pul = k * (W / Math.max(W / 720, H / 1280)) / 1280; o[m] = { je: __kde(p), ma: 50 + Math.tan(10 * Math.PI / 180) / pul * 50, h: currentHeading, fov: AGProjekce.fov() }; } return o; }""")
        ok('P1 bod 10° vpravo sedí na objektiv 26 mm (celá obrazovka i split)', all(v['je'] and abs(v['je'][0] - v['ma']) < 1.2 for v in p1.values()), p1)
        p2 = await page.evaluate("""async () => { viewMode = 'ar'; applyViewMode(); await __w(600); const L = __bod('L', -8, 30), P = __bod('P', 8, 30);
            // telefon otočený o 10° po směru hodin kolem osy pohledu (míří na sever, svisle)
            const a = 10 * Math.PI / 180, R = [[Math.cos(a), Math.sin(a)], [0, 0], [-Math.sin(a), Math.cos(a)]];
            const beta = Math.asin(R[2][1]) , gam = Math.atan2(-R[2][0], 0.0001), al = Math.atan2(-R[0][1], 0.0001);
            await __ev('deviceorientationabsolute', { alpha: ((al * 180 / Math.PI) + magneticDeclination + 360) % 360, beta: beta * 180 / Math.PI, gamma: Math.min(89.9, gam * 180 / Math.PI), absolute: true });
            return { h: currentHeading, roll: _arProj.roll * 180 / Math.PI, L: __kde(L), P: __kde(P) }; }""")
        ok('P2 náklon po směru hodin: pravý bod je na displeji výš než levý', p2['L'] and p2['P'] and p2['P'][1] < p2['L'][1] - 2 and abs(abs(p2['roll']) - 10) < 1.5, p2)
        p4 = await page.evaluate("""() => { const pj = { pitch: 25, roll: 0.3, halfH: 17, halfV: 33 }; let mx = 0;
            for (let i = 0; i < 400; i++) { const di = Math.random() * 60 - 30, d = 2 + Math.random() * 40, b = AGProjekce.bod(d, di, 1.6, pj, 5); if (!b.pred) continue; const u = AGProjekce.uhly(b.x, b.y, pj, 5); mx = Math.max(mx, Math.abs(u.odch - di), Math.abs(u.dolu - Math.atan2(1.6, d) * 180 / Math.PI)); }
            const rov = { pitch: 0, roll: 0, halfH: 17, halfV: 33 }, a = AGProjekce.bod(20, 0, 1.6, rov, 0), z = AGProjekce.bod(20, 175, 1.6, rov, 0), zz = AGProjekce.bod(20, -175, 1.6, rov, 0);
            const u = AGProjekce.usecka(a, z); return { mx: mx, u: u, zz: AGProjekce.usecka(z, zz) }; }""")
        ok('P4 promítání tam a zpět sedí, čára za záda se ořízne dolů pod nohy', p4['mx'] < 1e-6 and p4['zz'] is None and p4['u'] and p4['u']['y2'] > 100, p4)
        h3 = await page.evaluate("""async () => { visSettings.eyeHeight = 1.6; const p = __bod('P', 0, 12); highlightedPointId = p.id;
            await __ev('deviceorientationabsolute', { alpha: magneticDeclination, beta: 88, gamma: 0, absolute: true }, null, 60);
            const e = document.getElementById('ag-nej-hud'), i = document.getElementById('ar-hud-info'), q = e && e.getBoundingClientRect(); highlightedPointId = null;
            return { t: e && e.textContent, h: q && q.height, stitek: i && i.style.display }; }""")
        ok('H3 řádek o okruhu hledání je vidět, i když je štítek schovaný', h3['t'] and h3['h'] > 10 and h3['stitek'] == 'none', h3)
        await ctx.close()

        # ---------------- P3: na šířku ----------------
        ctx, page = await stranka(UHEL % 90, vp=(844, 390))
        p3 = await page.evaluate("""async () => { __klid(); viewMode = 'ar'; applyViewMode(); await __w(600); const L = __bod('L', -10, 30), P = __bod('P', 10, 30);
            // horní hrana telefonu míří doleva, kamera na sever
            await __ev('deviceorientationabsolute', { alpha: (90 + magneticDeclination) % 360, beta: 0, gamma: -89.99, absolute: true });
            return { h: currentHeading, roll: _arProj.roll * 180 / Math.PI, L: __kde(L), P: __kde(P) }; }""")
        ok('P3 na šířku: levý bod vlevo, pravý vpravo, oba stejně vysoko', p3['L'] and p3['P'] and p3['L'][0] < 40 and p3['P'][0] > 60 and abs(p3['L'][1] - p3['P'][1]) < 2, p3)
        await ctx.close()

        # ---------------- K2, K3, V1: iPhone ----------------
        BEZ = "try { delete window.ondeviceorientationabsolute; delete Window.prototype.ondeviceorientationabsolute; } catch (e) {}"
        ctx, page = await stranka(BEZ, ua=UA_I)
        k2 = await page.evaluate("""async () => { __klid(); const abs = 'ondeviceorientationabsolute' in window; setStoredData('arSeverV2', ''); _severV2 = false; userHeadingOffset = 0;
            await __ev('deviceorientation', { alpha: 10, beta: 90, gamma: 0 }, 90); const a = currentHeading;
            setStoredData('arSeverV2', ''); _severV2 = false; userHeadingOffset = 7; await __ev('deviceorientation', { alpha: 10, beta: 90, gamma: 0 }, 90); const b = currentHeading;
            await __ev('deviceorientation', { alpha: 10, beta: 90, gamma: 0 }, 90);
            return { abs: abs, a: a, b: b, c: currentHeading, d: magneticDeclination }; }""")
        ok('K2 iPhone: magnetických 90° → 90° + deklinace', not k2['abs'] and abs(k2['a'] - 90 - k2['d']) < 0.7, k2)
        ok('K3 iPhone: staré srovnání +7° zůstane 97° (deklinace se nepřičte dvakrát), a jen jednou', abs(k2['b'] - 97) < 0.7 and abs(k2['c'] - 97) < 0.7, k2)
        v1 = await page.evaluate("""() => { const N = getGeoidUndulation(userLat, userLng), c = { latitude: userLat, longitude: userLng, altitude: 250 }; const ios = agVyskaElips(c) - N;
            const ua = navigator.userAgent; Object.defineProperty(navigator, 'userAgent', { value: 'Android', configurable: true }); const andr = agVyskaElips({ latitude: userLat, longitude: userLng, altitude: 250 + N }) - N; Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true });
            return { ios: ios, andr: andr, nic: agVyskaElips({ altitude: null }) }; }""")
        ok('V1 iPhone i Android: stejná nadmořská výška 250 m', abs(v1['ios'] - 250) < 0.01 and abs(v1['andr'] - 250) < 0.01 and v1['nic'] is None, v1)
        await ctx.close()

        # ---------------- H1: zakázaná poloha ----------------
        ctx, page = await stranka(povol=False)
        vid = await T.cekej(page, "!!document.getElementById('ag-bez-polohy')", 30)
        t = await page.evaluate("() => { const e = document.getElementById('ag-bez-polohy'); return e ? e.innerText : ''; }")
        if vid:
            await page.tap('#ag-bp-mapa')
            await page.wait_for_timeout(2500)
        po = await page.evaluate("() => ({ je: !!document.getElementById('ag-bez-polohy'), rezim: viewMode })")
        ok('H1 zakázaná poloha: celá obrazovka s postupem, jde pokračovat s mapou', vid and 'Zkusit znovu' in t and not po['je'] and po['rezim'] == 'map', [vid, t, po])
        await ctx.close()

        ok('Z bez chyb stránky', not chyby, chyby[:5])
        await br.close()


def h2():
    spatne = []
    for f in sorted(os.listdir(os.path.join(ROOT, 'js'))):
        if f.endswith('.js'):
            s = io.open(os.path.join(ROOT, 'js', f), encoding='utf-8').read()
            if re.search(r'ikonu smaž|smaž ji a přidej', s):
                spatne.append(f)
    ok('H2 žádná hláška neradí smazat ikonu z plochy', not spatne, spatne)


def main():
    h2()
    srv, url = T.server(PORT)
    if not srv:
        ok('server', False, 'test_server nenastartoval')
    else:
        try:
            asyncio.run(beh(url))
        finally:
            srv.terminate()
    spatne = [v for v in vysledky if not v[1]]
    print('%d/%d OK' % (len(vysledky) - len(spatne), len(vysledky)))
    return 1 if spatne else 0


if __name__ == '__main__':
    sys.exit(main())
