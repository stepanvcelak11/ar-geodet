# -*- coding: utf-8 -*-
u"""Regrese k v452 (30. 12. 2026): práce na místě. V Základu (výchozí zjednodušená appka), O1 v plné verzi.

  F1  fotky ven v ZIPu podle čísel bodů: jména, dvojí čísla, zakázané znaky, seznam souřadnic, poznámky
  F2  Mé body → bod → Vyfotit uloží fotku k bodu; Export → Fotky podle čísel pošle ZIP
  O1  Než odjedeš: najde bez fotky, změřené jednou, nepřesné, nevytyčené, dvojí čísla, bez zálohy, fotky jen v telefonu
  O2  klepnutí na bod k němu vede; foťák u řádku ho vyfotí a řádek zmizí
  O3  hotová zakázka: „můžeš jet", žádná planá varování; vstup z Domů i z Mých bodů
  H1  hlášení úřadu: text má číslo, okres, k. ú., závadu a datum; vlastní ani cizí bod tlačítko nemá
  H2  otevře se formulář ČÚZK, text je ve schránce, bod je v mapě zničený, appka sama nic neposílá
  H3  bez signálu se formulář neotevírá a hlášení zůstane u bodu
  J   anglická appka: okna přeložená, hlášení úřadu dál česky
"""
import os
import io
import sys
import base64
import asyncio
import zipfile

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import test_mapa_vektor as T  # noqa: E402
import test_v448 as V  # noqa: E402

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9520)
JEN = [a for a in sys.argv[1:] if not a.isdigit()]
LAT, LNG = T.LAT, T.LNG
vysledky = []
ZAKLAD = T.INIT + "localStorage.removeItem('agPlnaVerze_v1');localStorage.setItem('agZemeUvod_v1','CZ');"
JEDNOU = "if(!localStorage.getItem('__t452')){%s;localStorage.setItem('__t452','1');}"
CEKEJ = ("document.body.classList.contains('app-started') && window.AGFotky && window.AGOdjezd && window.AGHlasBod && window.agVyfotBod"
         " && window.AGDomov && document.getElementById('mng-odjezd') && document.getElementById('exp-fotky')")
JPG = "(b=>{const c=document.createElement('canvas');c.width=c.height=8;c.getContext('2d').fillStyle=b;c.getContext('2d').fillRect(0,0,8,8);return c.toDataURL('image/jpeg')})"
POMOC = """window.__P=n=>persistentCustomPoints.find(p=>p.name===n);window.__J=%s;
window.__ven=[];window.agShareOrDownload=(b,n)=>{__ven.push({b,n});return Promise.resolve('share')};
window.__b64=async b=>{const u=new Uint8Array(await b.arrayBuffer());let s='';u.forEach(x=>s+=String.fromCharCode(x));return btoa(s)};
window.__u=agCuzkBod(18,{ZTLTL:'1425',CISLO:20,PL:0,DRUH:'TB',Y:'  741867.21',X:' 1042850.48',VYSKA:'   234.76',GEODETICKE_UDAJE:'https://geoportal.cuzk.cz/x',NAZEV_OKRES:'Hlavní město Praha',NAZEV_KU:'Nové Město'},%f,%f,20);arPoints.push(__u);
window.__okna=[];window.__s='';navigator.clipboard.writeText=t=>{__s=t;return Promise.resolve()};window.open=u=>{__okna.push(u);return null};""" % (JPG, LNG + 2e-4, LAT)
RADKY = "async()=>(await AGOdjezd.zkontroluj()).reduce((o,x)=>(o[x.k]=[x.stav,x.n||0,(x.body||[]).map(p=>p.name).sort().join(',')],o),{})"


def ok(jmeno, podminka, detail=''):
    vysledky.append((jmeno, bool(podminka), detail))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:700]), flush=True)


async def beh(url):
    from playwright.async_api import async_playwright
    chyby = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch()

        async def okno(body, extra='', cekej=''):
            ctx = await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, service_workers='block',
                                       geolocation={'latitude': LAT, 'longitude': LNG, 'accuracy': 4}, permissions=['geolocation', 'clipboard-read', 'clipboard-write'])
            p = await ctx.new_page()
            p.on('pageerror', lambda e: chyby.append(str(e)[:200]))
            await p.route('**/*', V.route_vse)
            await p.add_init_script(JEDNOU % ZAKLAD + extra)
            await p.goto(url, wait_until='domcontentloaded')
            await T.cekej(p, CEKEJ + cekej, 60)
            await p.wait_for_timeout(500)
            await p.evaluate("(b)=>{persistentCustomPoints.length=0;arPoints=arPoints.filter(x=>x.cat!=='CUSTOM');addImportedPoints(b.map((n,i)=>({name:n,lat:%f+(i+1)*1e-4,lng:%f})));%s}" % (LAT, LNG, POMOC), body)
            await p.wait_for_timeout(300)
            return ctx, p

        async def f1():
            c, p = await okno(['4001', '4002', '4001', 'K1/2:a', '4001_2', '=1+1'])
            r = await p.evaluate("""async()=>{const P=persistentCustomPoints,j=__J('#fff');
              await savePointDoc(P[0].id,{photos:[j,j],note:'šoupě; hl. 1,2\\nm',t:Date.now()});await savePointDoc(P[2].id,{photos:[j]});await savePointDoc(P[3].id,{photos:[j]});
              await savePointDoc(P[4].id,{photos:[j]});await savePointDoc(P[5].id,{photos:[j],note:'=HYPERLINK(1)'});await savePointDoc(__u.id,{photos:[j]});await savePointDoc(P[1].id,{photos:[],note:'jen text'});
              const s=await AGFotky.sestav();return {z:await __b64(AGFotky.zip(s.soubory)),fotek:s.fotek,bodu:s.bodu,bez:s.bez.map(x=>x.name)}}""")
            z = zipfile.ZipFile(io.BytesIO(base64.b64decode(r['z'])))
            jm = z.namelist()
            ok('F1 fotky mají jméno podle čísla bodu, dvojí číslo ani „4001_2" nic nepřepíše, úřední bod má úplné číslo',
               z.testzip() is None and [x for x in jm if x.endswith('.jpg')] == ['4001.jpg', '4001_2.jpg', '4001_3.jpg', 'K1-2-a.jpg', '4001_2_2.jpg', '=1+1.jpg', '000914250200.jpg']
               and all(z.read(x)[:2] == b'\xff\xd8' for x in jm if x.endswith('.jpg')), jm)
            ok('F1 počty a body bez fotky', r['fotek'] == 7 and r['bodu'] == 6 and r['bez'] == ['4002'], r | {'z': ''})
            sour = z.read('souradnice.csv').decode('utf-8-sig').strip().split('\r\n')
            exp = await p.evaluate("()=>_radkySouradnic()")
            fot = z.read('fotky.csv').decode('utf-8-sig').strip().split('\r\n')
            ok('F1 seznam souřadnic je stejný jako export CSV', sour == exp and len(sour) == 6, sour)
            ok('F1 tabulka fotek: hlavička, poznámka bez středníku a nového řádku, vzorec neškodný, bod jen s poznámkou',
               fot[0] == 'fotka;bod;Y;X;výška;poznámka' and fot[1].startswith('4001.jpg;4001;') and fot[1].endswith(';šoupě hl. 1,2 m') and all(x.count(';') == 5 for x in fot)
               and any(x.endswith(";'=HYPERLINK(1)") for x in fot) and any(x.startswith(';4002;') and x.endswith('jen text') for x in fot), fot)
            ok('F1 souřadnice ve fotky.csv sedí na seznam', fot[1].split(';')[2:4] == sour[0].split(';')[1:3], [fot[1], sour[0]])
            await c.close()

        async def f2():
            c, p = await okno(['4001', '4002'])
            await p.evaluate("()=>openManageModal()")
            await p.wait_for_timeout(600)
            await p.locator('.cp-item.mngr').first.click()
            foto = base64.b64decode((await p.evaluate("()=>__J('#0a0')")).split(',')[1])
            async with p.expect_file_chooser() as fc:
                await p.locator('.mngr-act[data-a="foto"]').click()
            await (await fc.value).set_files({'name': 'IMG_1.jpg', 'mimeType': 'image/jpeg', 'buffer': foto})
            await p.wait_for_timeout(700)
            n = await p.evaluate("async()=>((await loadPointDoc(__P('4001').id))||{photos:[]}).photos.length")
            ok('F2 Vyfotit v seznamu uloží fotku k bodu', n == 1, n)
            await p.locator('#manage-modal .exp-menu summary').click()
            videt = await p.locator('#exp-fotky').is_visible()
            await p.locator('#exp-fotky').click()
            await p.locator('#ag-fotky-ven').wait_for(state='visible', timeout=5000)
            txt = await p.locator('#ag-fotky-t').inner_text()
            await p.locator('#ag-fotky-ven').click()
            await p.wait_for_timeout(200)
            v = await p.evaluate("()=>({n:__ven[0]&&__ven[0].n,t:__ven[0]&&__ven[0].b.type,od:AGFotky.odeslano()})")
            ok('F2 Export → Fotky podle čísel pošle ZIP a řekne, který bod fotku nemá', videt and '4001.jpg' in txt and '4002' in txt and (v['n'] or '').startswith('fotky_') and v['n'].endswith('.zip')
               and v['t'] == 'application/zip' and v['od'] and v['od']['n'] == 1, [txt, v])
            # bez fotek: vysvětlení místo prázdného tlačítka
            await p.evaluate("async()=>{await deletePointDoc(__P('4001').id);await AGFotky.otevri()}")
            ok('F2 bez fotek poradí, jak na to, a nenabízí prázdný soubor', not await p.locator('#ag-fotky-ven').is_visible() and 'Vyfotit' in await p.locator('#ag-fotky-t').inner_text())
            await c.close()

        async def o1():
            # Vytyčení se značí jen v plné verzi, tak se celá kontrola zkouší v ní
            c, p = await okno(['A', 'B', 'C', 'D', 'a'], "localStorage.setItem('agPlnaVerze_v1','1');", " && typeof stakeoutData !== 'undefined'")
            r0 = await p.evaluate(RADKY)
            ok('O1 zakázka bez fotek a vytyčování: žádné plané varování o fotkách, jen záloha a dvojí číslo',
               r0.get('foto', [''])[0] == 'info' and 'vytyceni' not in r0 and 'jednou' not in r0 and 'zip' not in r0 and r0['cisla'] == ['zle', 2, 'A,a'] and r0['zaloha'][:2] == ['zle', 5], r0)
            r = await p.evaluate("""async()=>{const P=__P,t=Date.now(),g=(n,o)=>Object.assign(P(n),{acc:o.acc,prov:Object.assign({origin:'gps-avg',ts:t},o)});
              await savePointDoc(P('A').id,{photos:[__J('#fff')]});g('B',{acc:4.2});g('C',{acc:.9,mereni:3});g('D',{acc:.8});P('D').prov.trueAcc=5.5;
              stakeoutData[P('A').id]={t:t};P('a').name='E';return (%s)()}""" % RADKY)
            ok('O1 najde všechno, co chybí', r['foto'] == ['zle', 4, 'B,C,D,E'] and r['jednou'] == ['zle', 1, 'B'] and r['presnost'] == ['zle', 2, 'B,D'] and r['vytyceni'] == ['zle', 1, 'E']
               and 'cisla' not in r and r['zip'][:2] == ['zle', 1], r)
            await c.close()

        async def o2():
            c, p = await okno(['A', 'B', 'C'])
            await p.evaluate("async()=>{await savePointDoc(__P('A').id,{photos:[__J('#fff')]});await AGOdjezd.otevri()}")
            await p.locator('#ag-odj-t [data-k="foto"]').click()
            foto = base64.b64decode((await p.evaluate("()=>__J('#0a0')")).split(',')[1])
            async with p.expect_file_chooser() as fc:
                await p.locator('#ag-odj-t [data-foto]').first.click()
            await (await fc.value).set_files({'name': 'x.jpg', 'mimeType': 'image/jpeg', 'buffer': foto})
            await p.wait_for_timeout(700)
            zb = await p.locator('#ag-odj-t [data-jdi] b').all_inner_texts()
            ok('O2 foťák u řádku bod vyfotí a bod ze seznamu zmizí', zb == ['C'], zb)
            male = await p.evaluate("()=>[...document.querySelectorAll('#ag-odj-modal button')].filter(b=>b.offsetParent&&(b.textContent.trim()||b.dataset.foto)).map(b=>[b.textContent.slice(0,20),Math.round(b.getBoundingClientRect().height)]).filter(x=>x[1]<44)")
            ok('O2 tlačítka jsou dost velká na prst', not male, male)
            await p.locator('#ag-odj-t [data-jdi]').first.click()
            await p.wait_for_timeout(400)
            r = await p.evaluate("()=>({cil:highlightedPointId===__P('C').id,zavreno:document.getElementById('ag-odj-modal').style.display})")
            ok('O2 klepnutí na bod okno zavře a vede k bodu', r == {'cil': True, 'zavreno': 'none'}, r)
            await c.close()

        async def o3():
            c, p = await okno(['A', 'B'])
            await p.evaluate("""async()=>{for(const n of ['A','B'])await savePointDoc(__P(n).id,{photos:[__J('#fff')]});await AGFotky.otevri();document.getElementById('ag-fotky-ven').click();document.getElementById('ag-fotky-zpet').click();
              localStorage.setItem('agLastBackupTs',String(Date.now()+1000));openManageModal()}""")
            await p.wait_for_timeout(500)
            await p.locator('#mng-odjezd').click()
            await p.wait_for_timeout(500)
            t = await p.locator('#ag-odj-t').inner_text()
            ok('O3 hotová zakázka: můžeš jet', 'můžeš jet' in t and '!' not in t, t)
            await p.evaluate("()=>{AGOdjezd.zavri();closeManageModal();AGDomov.otevri()}")
            await p.wait_for_timeout(500)
            await p.locator('#ag-domov [data-agd="odjezd"]').click()
            await p.wait_for_timeout(500)
            r = await p.evaluate("()=>({okno:document.getElementById('ag-odj-modal').style.display,domu:AGDomov.otevreno()})")
            ok('O3 z Domů se otevře totéž', r['okno'] == 'flex' and not r['domu'], r)
            await p.evaluate("()=>{persistentCustomPoints.length=0;return AGOdjezd.otevri()}")
            ok('O3 prázdná zakázka to řekne', 'nejsou žádné body' in await p.locator('#ag-odj-t').inner_text())
            await c.close()

        async def h1():
            c, p = await okno(['A'])
            t = await p.evaluate("()=>AGHlasBod.text(__u,'znicen','vykopaný při opravě chodníku ')")
            ok('H1 text hlášení má číslo, okres, k. ú., závadu a popis', all(x in t for x in ('Číslo bodu: 000914250200', 'Druh bodu: Trigonometrický bod (ZPBP)', 'Okres: Hlavní město Praha', 'Katastrální území: Nové Město',
               'Y 741867.21, X 1042850.48', 'Závada: značka bodu je zničená. vykopaný při opravě chodníku\n', 'Zjištěno: ')), t)
            r = await p.evaluate("""()=>{const v=()=>{const b=document.getElementById('ag-hb-btn');return !!(b&&b.style.display!=='none')},o={};
              showDetails(__u,20);o.uredni=v();showDetails(persistentCustomPoints[0],10);o.vlastni=v();showDetails(Object.assign({},__u,{id:'ch_1',vrstva:'CH',rawData:{X:1}}),10);o.svycarsky=v();return o}""")
            ok('H1 tlačítko má jen bod ČÚZK', r == {'uredni': True, 'vlastni': False, 'svycarsky': False}, r)
            await c.close()

        async def h2():
            c, p = await okno(['A'])
            ven = []
            p.on('request', lambda q: ven.append(q.url) if 'cuzk.gov.cz' in q.url and 'dataz' in q.url else None)
            await p.evaluate("()=>showDetails(__u,20)")
            await p.wait_for_timeout(600)
            await p.locator('#ag-hb-btn').click()
            await p.wait_for_timeout(500)
            await p.locator('[data-kopie="Nové Město"]').click()
            k = await p.evaluate('()=>__s')
            await p.locator('#ag-hb-popis').fill('rozbitý hranol')
            await p.locator('#ag-hb-ven').click()
            await p.wait_for_timeout(400)
            r = await p.evaluate("async()=>({okna:__okna,s:__s,st:(AGPole.stav(__u.id)||{}).s,i:AGPole.info(__u.id)})")
            ok('H2 klepnutí na údaj zkopíruje jen ten údaj', k == 'Nové Město', k)
            ok('H2 otevře se formulář ČÚZK a text je ve schránce', r['okna'] == ['https://dataz.cuzk.gov.cz/oznameni.php'] and 'rozbitý hranol' in r['s'] and '000914250200' in r['s'], r)
            ok('H2 bod je označený jako zničený, appka sama nic neposlala', r['st'] == 'znicen' and r['i'].get('hlt') and not ven, [r, ven])
            await p.locator('[data-z="udaje"]').click()
            await p.locator('#ag-hb-zpet').click()
            await p.evaluate("()=>AGHlasBod.otevri(__u)")
            await p.wait_for_timeout(300)
            r = await p.evaluate("()=>({z:document.querySelector('#ag-hb-z [aria-pressed=true]').dataset.z,p:document.getElementById('ag-hb-popis').value,k:document.getElementById('ag-hb-kdy').textContent})")
            ok('H2 rozepsané hlášení u bodu zůstane', r['z'] == 'udaje' and r['p'] == 'rozbitý hranol' and 'otevřel' in r['k'], r)
            await c.close()

        async def h3():
            c, p = await okno(['A'])
            await p.evaluate("()=>AGHlasBod.otevri(__u)")
            await c.set_offline(True)
            await p.locator('#ag-hb-popis').fill('chybí')
            await p.locator('#ag-hb-ven').click()
            await p.wait_for_timeout(300)
            r = await p.evaluate("()=>({o:__okna.length,p:(AGPole.info(__u.id)||{}).hlp,t:(AGPole.info(__u.id)||{}).hlt||0})")
            ok('H3 bez signálu se formulář neotevře a hlášení zůstane', r == {'o': 0, 'p': 'chybí', 't': 0}, r)
            await c.close()

        async def j():
            c, p = await okno(['A', 'B'], "localStorage.setItem('agJazyk_v1','en');")
            await p.evaluate("async()=>{await savePointDoc(__P('A').id,{photos:[__J('#fff')]});await AGOdjezd.otevri()}")
            await p.wait_for_timeout(300)
            a = await p.locator('#ag-odj-modal').inner_text()
            await p.evaluate("()=>{AGOdjezd.zavri();return AGFotky.otevri()}")
            b = await p.locator('#ag-fotky-modal').inner_text()
            await p.evaluate("()=>{document.getElementById('ag-fotky-modal').style.display='none';AGHlasBod.otevri(__u)}")
            await p.wait_for_timeout(300)
            d = (await p.locator('#ag-hb-modal').inner_text())
            t = await p.evaluate("()=>AGHlasBod.text(__u,'znicen','')")
            ok('J okna jsou anglicky', 'Before you leave' in a and 'Points without a photo' in a and 'Photos by point number' in b and 'Copy the text and open the form' in d
               and not [x for x in 'ěřůž' if x in a + b], [a, b, d])
            await p.evaluate("()=>{document.getElementById('ag-hb-modal').style.display='none';showDetails(__u,20)}")
            await p.wait_for_timeout(2000)
            ok('J staré „Zvýraznit" je v kartě schované i mimo češtinu', not await p.locator('#highlight-btn').is_visible())
            ok('J hlášení úřadu zůstává česky', 'Číslo bodu:' in t and 'zničená' in t, t)
            await c.close()

        vse = {'f1': f1, 'f2': f2, 'o1': o1, 'o2': o2, 'o3': o3, 'h1': h1, 'h2': h2, 'h3': h3, 'j': j}
        sem = asyncio.Semaphore(3)

        async def jedna(k, f):
            async with sem:
                try:
                    await f()
                except Exception as e:
                    ok(k.upper() + ' proběhne', False, repr(e)[:500])
        await asyncio.gather(*[jedna(k, f) for k, f in vse.items() if not JEN or k in JEN])
        ok('Z bez chyb stránky', not chyby, chyby[:4])
        await br.close()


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
