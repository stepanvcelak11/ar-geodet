#!/usr/bin/env python3
# -*- coding: utf-8 -*-
# ===== QTRIG — GRAFIKA NA PROPAGACI (sociální sítě) — 18. 12. 2026 ==================
# Uživatel: „chci dnes dát appku na Google Play i v angličtině — připrav vše, i podklady na
# propagaci". Ze SKUTEČNÝCH snímků appky (play/{cs,en}/raw/*.png, dělá scripts/gen_play_en.py)
# poskládá obrázky pro příspěvky:
#
#   play/propagace/{cs,en}/ctverec-1-appka.png      1080 x 1080   oznámení (LinkedIn, Facebook, Instagram)
#   play/propagace/{cs,en}/ctverec-2-jednoduchy.png 1080 x 1080   jednoduchý režim
#   play/propagace/{cs,en}/ctverec-3-evropa.png     1080 x 1080   celá Evropa
#   play/propagace/{cs,en}/ctverec-4-testeri.png    1080 x 1080   nábor testerů (uzavřený test)
#   play/propagace/{cs,en}/story-1-appka.png        1080 x 1920   story / status
#
# Napřed: python scripts/gen_play_en.py cs  a  python scripts/gen_play_en.py en
# Použití: python scripts/gen_propagace.py [port]
# =====================================================================================
import asyncio
import os
import subprocess
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'play', 'propagace')
TMP = os.path.join(ROOT, 'tmp', 'propagace')
PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 8490)

T = {
    'cs': {
        'appka': ('Body bodového pole v telefonu', 'Zvedni telefon a uvidíš, kde bod je a kam jít. Mapa, katastr, vytyčení — i bez signálu.', '01-map'),
        'jednoduchy': ('Jednoduchý režim', 'Dvě velká tlačítka: přidat bod a navigovat k bodu. Výška z DMR 5G místo GPS z mobilu.', '03-simple-mode'),
        'evropa': ('Funguje po celé Evropě', 'Národní souřadnice ve 45 zemích. Appka sama řekne, co která země zveřejňuje.', '05-europe'),
        'testeri': ('Hledám testery', 'Máš Android? Pomoz mi dostat QTRIG do Google Play — stačí appku 14 dní nesmazat.', '04-new-point'),
        'pata': 'Zdarma · Google Play · 9 jazyků',
        'pata_t': 'Ozvi se mi — pošlu odkaz',
    },
    'en': {
        'appka': ('Survey control points in your phone', 'Raise the phone and see where the point is and which way to go. Map, cadastre, setting out — even offline.', '01-map'),
        'jednoduchy': ('Simple mode', 'Two big buttons: add a point, navigate to a point. Height from the terrain model, not phone GPS.', '03-simple-mode'),
        'evropa': ('Works across Europe', 'National grid in 45 countries. The app tells you what each country publishes.', '05-europe'),
        'testeri': ('Looking for testers', 'Got an Android phone? Help me get QTRIG onto Google Play — just keep it installed for 14 days.', '04-new-point'),
        'pata': 'Free · Google Play · 9 languages',
        'pata_t': 'Message me — I will send the link',
    },
}

CSS = r'''
@font-face{font-family:'Inter';src:url('../../fonts/inter-var-latin.woff2') format('woff2');font-weight:100 900;unicode-range:U+0000-00FF,U+2000-206F,U+20AC}
@font-face{font-family:'Inter';src:url('../../fonts/inter-var-latin-ext.woff2') format('woff2');font-weight:100 900;unicode-range:U+0100-024F,U+1E00-1EFF}
@font-face{font-family:'Sora';src:url('../../fonts/sora-var-latin.woff2') format('woff2');font-weight:100 900;unicode-range:U+0000-00FF,U+2000-206F}
@font-face{font-family:'Sora';src:url('../../fonts/sora-var-latin-ext.woff2') format('woff2');font-weight:100 900;unicode-range:U+0100-024F,U+1E00-1EFF}
*{box-sizing:border-box;margin:0;padding:0}
body{background:#222;font-family:'Inter','Segoe UI',system-ui,sans-serif}
.p{position:relative;overflow:hidden;color:#eef2f6;background:radial-gradient(120% 80% at 80% 0%,#173b30 0%,#0f1216 55%),#0f1216;margin:20px}
.p::before{content:'';position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:54px 54px}
.brand{position:absolute;left:64px;top:56px;display:flex;align-items:center;gap:18px;font-weight:800;letter-spacing:.18em;font-size:30px;color:#3fbc8c}
.brand svg{width:64px;height:64px}
.txt{position:absolute;left:64px;right:520px;top:190px}
.txt h1{font-family:'Sora','Inter',sans-serif;font-size:66px;line-height:1.04;font-weight:800;letter-spacing:-.02em}
.txt p{margin-top:26px;font-size:31px;line-height:1.38;color:#b9c3cf}
.pata{position:absolute;left:64px;bottom:60px;font-size:28px;font-weight:700;color:#e6bd76}
.phone{position:absolute;right:56px;top:150px;width:438px;height:780px;border-radius:46px;padding:12px;background:#05070a;box-shadow:0 30px 80px rgba(0,0,0,.55),0 0 0 2px rgba(255,255,255,.08)}
.phone img{width:100%;height:100%;object-fit:cover;object-position:top;border-radius:36px;display:block}
.story .txt{left:70px;right:70px;top:210px;text-align:center}
.story .txt h1{font-size:84px}
.story .txt p{font-size:38px}
.story .phone{left:50%;right:auto;transform:translateX(-50%);top:700px;width:600px;height:1067px}
.story .pata{left:0;right:0;text-align:center;bottom:auto;top:560px;font-size:34px}
.story .brand{left:50%;transform:translateX(-50%)}
'''


def panel(jazyk, klic, logo, story=False):
    t = T[jazyk]
    nadpis, veta, shot = t[klic]
    pata = t['pata_t'] if klic == 'testeri' else t['pata']
    w, h = (1080, 1920) if story else (1080, 1080)
    nazev = ('story-1-%s' % klic) if story else ('ctverec-%d-%s' % (['appka', 'jednoduchy', 'evropa', 'testeri'].index(klic) + 1, klic))
    return ('<div class="p%s" data-out="%s" style="width:%dpx;height:%dpx"><div class="brand">%s<span>QTRIG</span></div>'
            '<div class="txt"><h1>%s</h1><p>%s</p></div><div class="pata">%s</div>'
            '<div class="phone"><img src="../../play/%s/raw/%s.png"></div></div>'
            % (' story' if story else '', nazev, w, h, logo, nadpis, veta, pata, jazyk, shot))


def server():
    srv = subprocess.Popen([sys.executable, os.path.join(ROOT, 'scripts', 'test_server.py'), str(PORT)], cwd=ROOT,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(30):
        try:
            urllib.request.urlopen('http://127.0.0.1:%d/index.html' % PORT, timeout=1).read(64)
            return srv
        except Exception:
            time.sleep(0.4)
    srv.terminate()
    return None


async def main():
    from playwright.async_api import async_playwright
    with open(os.path.join(ROOT, 'icon.svg'), encoding='utf-8') as f:
        logo = f.read()
    os.makedirs(TMP, exist_ok=True)
    srv = server()
    if not srv:
        print('server nenastartoval')
        return 2
    try:
        async with async_playwright() as pw:
            br = await pw.chromium.launch()
            for jazyk in ('cs', 'en'):
                os.makedirs(os.path.join(OUT, jazyk), exist_ok=True)
                casti = [panel(jazyk, k, logo) for k in ('appka', 'jednoduchy', 'evropa', 'testeri')] + [panel(jazyk, 'appka', logo, story=True)]
                with open(os.path.join(TMP, 'index.html'), 'w', encoding='utf-8') as f:
                    f.write('<!doctype html><html lang="%s"><meta charset="utf-8"><style>%s</style><body>%s</body></html>' % (jazyk, CSS, ''.join(casti)))
                page = await br.new_page(viewport={'width': 1200, 'height': 2000})
                await page.goto('http://127.0.0.1:%d/tmp/propagace/index.html' % PORT)
                await page.wait_for_timeout(1500)
                for el in await page.query_selector_all('.p'):
                    cil = os.path.join(OUT, jazyk, (await el.get_attribute('data-out')) + '.png')
                    await el.screenshot(path=cil)
                    print('  ' + os.path.relpath(cil, ROOT))
                await page.close()
            await br.close()
    finally:
        srv.terminate()
    return 0


if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
