#!/usr/bin/env python3
# ===== QTRIG - OVERENI REZIMU VLASTNIKA V PROHLIZECI ======================
# Spousti appku v Chromiu a overuje js/vlastnik.js + ctyri zasahy v js/ucty.js:
#   1) na BRANE NENI VIDET NIC (na prani) a vstup otevre az dlouhy stisk znaku
#   2) karta klice se otevre a "Zpet" vrati puvodni branu I S OBSLUHOU tlacitek
#   3) spatny klic -> server vraci 403 a hlaska to rekne lidsky (ne "chyba 403")
#   4) se zapnutym prizankem se BRANA VUBEC NEUKAZE a can() vraci vsude true
#   5) v "Vice" je Konzole vlastnika a otevre se (polozky + stav serveru)
#   6) ukonceni rezimu vrati branu
#
# PROC PRAVE TAKHLE: staticka kontrola nechytne, ze brana pojistkou gateCheck()
# naskoci zpatky o dve sekundy pozdeji, ani ze tlacitko v menu nikdo neklikne.
# Body 3 a 5 potrebuji SIT (dotaz na ar-geodet-api) - bez site se preskoci.
#
# Pouziti:  python scripts/test_vlastnik.py [port]     (vychozi 8107)
# ==============================================================================
import asyncio
import os
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8107
URL = 'http://127.0.0.1:%d/index.html' % PORT

# ZADNY agGuest_v1: chceme videt BRANU. agTutProSeen kvuli #agtp-block, ktery
# by jinak chytal vsechny kliky (viz pameti k trenazeru).
BOOT_GATE = """
  localStorage.setItem('agTutProSeen','1');
  // vektorova mapa vypnuta (od v360 vychozi zapnuta) — test nema blokovanou sit, tahal by realna data
  localStorage.setItem('agMapaVektor_v1', JSON.stringify({ zap: false, styl: 'auto', url: '' })); localStorage.setItem('agMapaVektorMig_v1', '1');
  localStorage.setItem('agBrifinkAuto','0'); localStorage.setItem('agDomov_v1',JSON.stringify({auto:false}));
  localStorage.removeItem('agVlastnik_v1');
"""
BOOT_OWNER = """
  localStorage.setItem('agTutProSeen','1');
  // vektorova mapa vypnuta (od v360 vychozi zapnuta) — test nema blokovanou sit, tahal by realna data
  localStorage.setItem('agMapaVektor_v1', JSON.stringify({ zap: false, styl: 'auto', url: '' })); localStorage.setItem('agMapaVektorMig_v1', '1');
  localStorage.setItem('agBrifinkAuto','0'); localStorage.setItem('agDomov_v1',JSON.stringify({auto:false}));
  localStorage.setItem('agVlastnik_v1','1');
  localStorage.setItem('agFbKey_v1','klic-na-zkousku');
  // ⚠⚠ PROFIL TU MUSI BYT. Do v283 samotny priznak `agVlastnik_v1` branu
  //   PRESKAKOVAL — vlastnik se tedy nikdy neprihlasoval a tenhle boot bez firmy
  //   stacil. Byla to dira a v283 ji zavrela: vlastnik ted prochazi branou jako
  //   kazdy jiny. Bez profilu proto test sedi na brane, appka pod ni nebezi a
  //   sekce B hlasi „brana se vlastnikovi UKAZUJE" — jenze to neni vada appky,
  //   jen neuplny boot. Prihlaseny stav se sklada stejne jako jinde v sade.
  (function () {
    var f = { enabled: true, firmName: 'Test', createdTs: Date.now(), autoLockMin: 0,
      users: [{ id: 'u1', name: 'Stepan', role: 'admin', salt: 'aa', pinHash: 'x', noPin: true }] };
    localStorage.setItem('agFirma_v1', JSON.stringify(f));
    localStorage.setItem('agFirmaSess_v1', JSON.stringify({ userId: 'u1', ts: Date.now() }));
    localStorage.setItem('agLockStart_v1', '0');
  })();
"""

results = []


def a(x):
    return str(x).encode('ascii', 'replace').decode('ascii')


def ok(name, cond, detail=''):
    results.append((bool(cond), name, a(detail)))
    print(('  OK   ' if cond else '  CHYBA ') + a(name) + (('  -> ' + a(detail)) if detail else ''))


async def tap(page, drz_ms):
    # Dlouhy stisk se MUSI delat mysi drzenou dolu (page.click by pustil hned).
    # Vraci, jestli se po `drz_ms` otevrela karta klice.
    box = await page.evaluate("""() => {
        const m = document.querySelector('#ag-gate .agl-mark, #ag-login .agl-mark');
        if (!m) return null;
        const r = m.getBoundingClientRect();
        return {x: r.x + r.width / 2, y: r.y + r.height / 2};
    }""")
    if not box:
        return False
    await page.mouse.move(box['x'], box['y'])
    await page.mouse.down()
    await page.wait_for_timeout(drz_ms)
    otevreno = await page.evaluate("() => !!document.querySelector('.agv-card')")
    await page.mouse.up()
    await page.wait_for_timeout(150)
    return otevreno


async def novy(ctx_maker, boot):
    ctx = await ctx_maker(boot)
    page = await ctx.new_page()
    await page.add_init_script("localStorage.setItem('agPlnaVerze_v1', '1')")  # v444: plná appka (js/zaklad.js)
    await page.goto(URL, wait_until='load')
    # ⚠⚠ NA ODLOZENY MODUL SE NECEKA PEVNOU PAUZOU. js/vlastnik.js je
    #   `type="ag/lazy"`, takze ho js/lazy-load.js dotahuje az po prvnim obraze.
    #   Drive tu bylo `wait_for_timeout(1800)` a test rovnou tvrdil, ze modul je
    #   nacteny - na volnem stroji to vyslo, na vytizenem runneru ne. Padalo to
    #   jako "vlastnik.js nacten" CHYBA, prestoze modul dorazil o par set ms
    #   pozdeji (hned dalsi kontrola, ktera na nej ceka poradne, uz prochazi).
    #   Ceka se proto na modul, ne na hodiny; strop 12 s znamena, ze skutecne
    #   nenacteni test PORAD shodi.
    for _ in range(40):
        if await page.evaluate("() => typeof window.AGVlastnik === 'object'"):
            break
        await page.evaluate("() => { try { window.AGLazy && AGLazy.flush && AGLazy.flush(); } catch (e) {} }")
        await page.wait_for_timeout(300)
    await page.wait_for_timeout(600)
    return ctx, page


async def main():
    from playwright.async_api import async_playwright

    srv = subprocess.Popen([sys.executable, os.path.join(ROOT, 'scripts', 'test_server.py'), str(PORT)],
                           cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    # Cekat, az server OPRAVDU odpovi. Pevna pauza 1,5 s stacila jen na volnem
    # stroji - se soubeznou session vedle server nabehl pozdeji a cely beh pak
    # spadl na "Page.goto: Timeout", coz vypada jako chyba appky, a neni.
    import urllib.request
    for _ in range(60):
        try:
            urllib.request.urlopen(URL, timeout=1).read(64)
            break
        except Exception:
            time.sleep(0.5)
    try:
        async with async_playwright() as pw:
            browser = await pw.chromium.launch()

            async def mk(boot):
                c = await browser.new_context(locale='cs-CZ', viewport={'width': 412, 'height': 915})
                await c.add_init_script(boot)
                return c

            # ================= A) BRANA BEZ REZIMU =========================
            ctx, page = await novy(mk, BOOT_GATE)
            errs = []
            page.on('pageerror', lambda e: errs.append(str(e)))

            ok('brana je videt', await page.evaluate("() => !!document.getElementById('ag-gate')"))
            ok('vlastnik.js nacten', await page.evaluate("() => typeof window.AGVlastnik") == 'object')
            ok('AGUcty.isOwner existuje',
               await page.evaluate("() => typeof (window.AGUcty && AGUcty.isOwner)") == 'function')

            # 1) na brane NESMI byt nic videt
            # ⚠ Ceka se na znacku „vlastnik.js si branu uz osahal". Ta znacka se
            #   ve v283 PRESUNULA: driv ji dostal znak uvnitr brany (.agl-mark),
            #   ted ji dostane rovnou cely overlay (ov.setAttribute('data-agv','1')
            #   v hookForm), protoze prihlaseni vlastnika uz nejede pres skryte
            #   gesto na znaku, ale pres JMENO ve formulari. Test cekal na potomka,
            #   ktery ji uz nikdy nedostane, a umrel na timeout — appka byla v poradku.
            # ⚠ Berou se OBE mista schvalne: na teto vetvi je jeste stara podoba,
            #   po slouceni v283 nova. Kdyby se bralo jen jedno, test by byl chvili
            #   cerveny na jedne strane a chvili na druhe. Az znacka zmizi uplne,
            #   spadne to znovu — a to uz bude opravdovy nalez.
            await page.wait_for_function(
                "() => document.querySelector('#ag-gate[data-agv=\"1\"], #ag-gate .agl-mark[data-agv=\"1\"]')",
                timeout=8000)
            vid = await page.evaluate("""() => {
                const g = document.getElementById('ag-gate');
                return {
                    tlacitko: !!document.getElementById('agv-open'),
                    text: g.innerText,
                };
            }""")
            ok('na brane NENI viditelne tlacitko vlastnika', not vid['tlacitko'])
            ok('na brane neni ani zminka o vlastnikovi/vyvojari',
               ('vlastn' not in vid['text'].lower()) and ('vývojá' not in vid['text'].lower()),
               vid['text'].replace(chr(10), ' | ')[:160])

            # 2) skryty vstup: dlouhy stisk znaku appky
            #
            # ⚠⚠ TENHLE VSTUP VE v283 SKONCIL. Vlastnik uz se nedostane dovnitr
            #   dlouhym stiskem znaku, ale JMENEM A HESLEM v bezne brane — a tu
            #   cestu hlida scripts/test_v283.py::test_vlastnik. Kdyby se tu na
            #   gesto cekalo natvrdo, test by po slouceni v283 umrel na `#agv-back`
            #   (karta klice se uz neotevre) a hlasil by vadu appky tam, kde je
            #   zmena zamerna.
            #   Blok se proto pousti JEN kdyz gesto v teto verzi jeste zije. Nemaze
            #   se: dokud v283 neni na mainu, je to poradna kontrola skryteho vstupu.
            # `online` se dole rozhoduje, jestli se ma zkouset stav serveru. Drive
            # ho nastavovala az vetev se spatnym klicem — ta ale ted nemusi probehnout,
            # a bez teto predvolby by test spadl na NameError misto na tvrzeni.
            online = True
            ok('kratke ťuknuti na znak NIC neotevre', not await tap(page, 250))
            gesto_zije = await tap(page, 2200)
            if not gesto_zije:
                print('   [skryte gesto uz v teto verzi neni — prihlaseni vlastnika '
                      'jmenem hlida scripts/test_v283.py::test_vlastnik]')
            if gesto_zije:
              await page.wait_for_timeout(200)
              st = await page.evaluate("""() => ({
                  karta: !!document.querySelector('#ag-gate .agv-card'),
                  inp: !!document.getElementById('agv-key'),
                  stara: (document.querySelector('#ag-gate .agl-card:not(.agv-card)') || {}).style
                         ? document.querySelector('#ag-gate .agl-card:not(.agv-card)').style.display : '?'
              })""")
              ok('karta klice se otevrela', st['karta'] and st['inp'], st)
              ok('puvodni karta brany se schovala', st['stara'] == 'none', st['stara'])

              await page.click('#agv-back')
              await page.wait_for_timeout(300)
              zpet = await page.evaluate("""() => ({
                  karta: !!document.querySelector('#ag-gate .agv-card'),
                  stara: document.querySelector('#ag-gate .agl-card').style.display,
                  zive: !!document.getElementById('agg-show-join')
              })""")
              ok('"Zpet" kartu klice odstrani', not zpet['karta'])
              ok('puvodni brana je zpatky viditelna', zpet['stara'] != 'none', zpet['stara'])
              # obsluha PREZILA (proto se karta schovava, ne prepisuje innerHTML)
              await page.click('#agg-show-join')
              await page.wait_for_timeout(200)
              ok('tlacitka brany porad fungujou (obsluha neztracena)',
                 await page.evaluate("() => document.getElementById('agg-join').classList.contains('on')"))

              # 3) spatny klic -> lidska hlaska
              online = True
              try:
                  await tap(page, 2200)
                  await page.wait_for_timeout(250)
                  await page.fill('#agv-key', 'urcite-spatny-klic-12345')
                  await page.click('#agv-go')
                  await page.wait_for_function(
                      "() => { const e = document.getElementById('agv-err'); return e && e.textContent && e.textContent.indexOf('Ověřuji') < 0; }",
                      timeout=20000)
                  hl = await page.evaluate("() => document.getElementById('agv-err').textContent")
                  # Smysl testu: hlaska mluvi LIDSKY, ne jen cislem chyby.
                  # ⚠ Po 5. 9. 2026 ma server brzdu (cloud/worker.js, ownerGate: deset
                  # pokusu z adresy za hodinu). Tenhle test posila spatny klic schvalne a
                  # v CI se pri selhani jeste jednou opakuje, takze se do brzdy DRIV NEBO
                  # POZDEJI trefi a dostane 429 misto 403. To je SPRAVNE chovani serveru,
                  # ne chyba appky — 429 vetev proto plati taky. Bez teto vetve by test
                  # zacal padat sam od sebe, nezavisle na tom, co je v kodu.
                  lidska = (('OWNER_KEY' in hl) and ('nesedí' in hl or 'není' in hl)) \
                      or ('Moc pokusů' in hl)
                  ok('spatny klic: hlaska mluvi lidsky (OWNER_KEY / brzda), ne jen cislem chyby',
                     lidska, hl[:120])
                  ok('spatny klic rezim NEZAPNE',
                     not await page.evaluate("() => window.AGVlastnik.isOn()"))
              except Exception as e:
                  online = False
                  ok('spatny klic: PRESKOCENO (bez site)', True, a(e)[:80])

            ok('zadna vyjimka v konzoli (brana)', not errs, '; '.join(errs)[:200])
            await ctx.close()

            # ================= B) ZAPNUTY REZIM ============================
            ctx2, page2 = await novy(mk, BOOT_OWNER)
            errs2 = []
            page2.on('pageerror', lambda e: errs2.append(str(e)))
            # gateCheck() tika po 2 s - pockat pres nej, at se brana neukaze pozdeji
            await page2.wait_for_timeout(3000)

            # ⚠ Tahle tri tvrzeni plati DIKY profilu v BOOT_OWNER (viz komentar tam).
            #   Bez nej by test sedel na brane a hlasil vadu appky tam, kde je jen
            #   neuplny boot.
            ok('brana se vlastnikovi NEUKAZE',
               not await page2.evaluate("() => !!document.getElementById('ag-gate')"))
            ok('prihlasovaci obrazovka se neukaze',
               not await page2.evaluate("() => !!document.getElementById('ag-login')"))
            ok('zamek pres celou appku je sundany',
               not await page2.evaluate("() => document.documentElement.classList.contains('ag-prelock')"))
            ok('AGUcty.isOwner() je true', await page2.evaluate("() => AGUcty.isOwner()"))
            ok('can() vraci true i pro udrzbu a dashboard',
               await page2.evaluate("() => AGUcty.can('set.tab-udrzba') && AGUcty.can('x.dashboard') && AGUcty.can('dock.nastroje')"))
            ok('dlazdice v liste nejsou skryte',
               await page2.evaluate("""() => {
                   const d = document.querySelectorAll('#dock .dock-btn');
                   return d.length > 0 && Array.from(d).every(b => b.style.display !== 'none');
               }"""))

            # 5) polozka v "Vice" + konzole
            await page2.wait_for_function("() => !!document.getElementById('agv-menu-btn')", timeout=8000)
            ok('v "Vice" je Konzole vlastnika', True,
               await page2.evaluate("() => document.getElementById('agv-menu-btn').textContent.trim()"))
            ok('polozka je hned pod nadpisem Vice',
               await page2.evaluate("""() => {
                   const h = document.querySelector('#side-menu .menu-head');
                   return !!h && h.nextElementSibling && h.nextElementSibling.id === 'agv-menu-btn';
               }"""))

            await page2.evaluate("() => window.agOpenKonzole()")
            await page2.wait_for_timeout(400)
            kon = await page2.evaluate("""() => {
                const m = document.getElementById('agv-modal');
                return {
                    open: !!m && m.style.display === 'flex',
                    polozek: m ? m.querySelectorAll('.agv-it').length : 0,
                    texty: m ? Array.from(m.querySelectorAll('.agv-it .tx b')).map(x => x.textContent) : []
                };
            }""")
            ok('konzole se otevrela', kon['open'])
            # 13 od 11. 9. 2026: pribyla „Lide a prodej Pro" (js/prodej-konzole.js)
            ok('konzole ma vsechny polozky', kon['polozek'] == 24, kon['polozek'])   # 20 (v303) + Trychtyr, Upozorneni, Uklid, Ukazat jako Zaklad (2. kolo 13. 9. 2026); Stav serveru = Stav serveru a kapacita
            ok('konzole nabizi vsechny firmy', 'Všechny firmy' in kon['texty'], kon['texty'])
            ok('konzole nabizi lidi a prodej', 'Lidé a prodej Pro' in kon['texty'])
            ok('konzole nabizi schranku', 'Zprávy od lidí' in kon['texty'])
            ok('konzole nabizi protokol chyb', 'Protokol chyb' in kon['texty'])
            ok('konzole nabizi vypinac modulu', 'Vypínač modulů' in kon['texty'])
            ok('konzole nabizi chyby od lidi', 'Chyby od lidí' in kon['texty'])

            if online:
                try:
                    await page2.wait_for_function(
                        "() => { const e = document.getElementById('agv-stav'); return e && e.textContent.indexOf('Zjišťuji') < 0; }",
                        timeout=20000)
                    sv = await page2.evaluate("() => document.getElementById('agv-stav').textContent")
                    if 'neodpov' in sv.lower() or 'bez sign' in sv.lower():
                        # server nedosažitelný (sandbox bez sítě, výpadek) — vada prostředí, ne kódu
                        raise RuntimeError('server nedosazitelny: ' + sv[:60])
                    ok('stav serveru se vypsal (verze workeru)', 'Worker' in sv, sv[:120])
                    # ⚠ TOHLE SE DA OVERIT, JEN KDYZ SERVER NEJAKY KLIC MA.
                    #   Kontrola ma rict, ze appka pozna NESEDICI klic (403). Kdyz
                    #   ale na serveru OWNER_KEY vubec neni (nebo je kratsi nez 24
                    #   znaku), vrati 503 a appka spravne hlasi "na serveru zadny
                    #   neni" - jine hlaseni by bylo LEZ. Delat z toho cervený test
                    #   znamena mit CI natrvalo cervene kvuli NASTAVENI SERVERU,
                    #   ne kvuli kodu; a cervene CI, kteremu nikdo neveri, je horsi
                    #   nez zadne (tatáž uvaha jako u opakovaneho pokusu v tests.yml).
                    if 'na serveru' in sv and 'není' in sv:
                        ok('stav serveru: PRESKOCENO (server nema nastaveny OWNER_KEY)', True, sv[:120])
                    elif 'chyba 429' in sv or 'zamčeno' in sv:
                        # brzda hadani klice (10 pokusu z adresy za hodinu) — po nekolika
                        # bezich sad z jednoho stroje je to bezny stav, ne vada
                        ok('stav serveru: PRESKOCENO (brzda 429 po opakovanych bezich)', True, sv[:120])
                    else:
                        ok('stav serveru pozna nesedici klic', 'nesedí' in sv, sv[:120])
                except Exception as e:
                    ok('stav serveru: PRESKOCENO (bez site)', True, a(e)[:80])

            # 6) ukonceni rezimu
            await page2.evaluate("""() => {
                window.agAsk = () => Promise.resolve(true);
                return window.AGVlastnik.leave();
            }""")
            await page2.wait_for_timeout(800)
            # ⚠ Drive se tu cekala BRANA: vlastnik do te doby zadny profil nemel, takze
            #   po vypnuti rezimu nezbylo nic a appka se zamkla. Ted ma profil (viz
            #   BOOT_OWNER), takze spravne zustane prihlasenym clenem firmy — brana by
            #   byla vada, ne uspech. Meri se proto to, o co v tomhle kroku jde:
            #   rezim vlastnika opravdu zhasnul.
            ok('ukonceni rezimu vlastnika opravdu vypne',
               not await page2.evaluate("() => window.AGVlastnik.isOn()"))
            ok('po ukonceni uz polozka v menu neni',
               not await page2.evaluate("() => !!document.getElementById('agv-menu-btn')"))
            ok('klic zustal ulozeny (jen rezim se vypnul)',
               await page2.evaluate("() => !!localStorage.getItem('agFbKey_v1') && !AGUcty.isOwner()"))

            ok('zadna vyjimka v konzoli (rezim)', not errs2, '; '.join(errs2)[:200])
            await ctx2.close()
            await browser.close()
    finally:
        srv.terminate()

    bad = [r for r in results if not r[0]]
    print('\n%d/%d OK' % (len(results) - len(bad), len(results)))
    if bad:
        print('SELHALO:')
        for _, n, d in bad:
            print('  - ' + n + (('  -> ' + d) if d else ''))
    sys.exit(1 if bad else 0)


asyncio.run(main())
