# -*- coding: utf-8 -*-
u"""Regrese k v451 (29. 12. 2026): appka nesmí ztratit body.

  D1  Základ: hromadně smazané body jdou vrátit z „Smazané" v Mých bodech
  D2  dvě otevřená okna: body z obou zůstanou; smazaný bod se nevrátí; úprava v jednom okně se nepřepíše
  D3  jednou nepovedené čtení databáze nepřepíše zakázku; body se samy dotáhnou
  D4  databáze odmítne zápis: appka to řekne a po restartu bod je
  D5  „Vrátit zpět" u bodu nezahodí bod uložený po smazání
  D6  „Vrátit zpět" u zakázky nesmaže body jiné zakázky
  D7  Oprava GPS neposune ručně zadané souřadnice; bod z GPS ano; prošlá oprava se nepoužije
  D8  zápis během přepínání zakázky nejde do cizí zakázky
  D9  po nepovedeném čtení synchronizace nic nesmaže kolegům; hromadné mazání chce potvrzení
  D10 souřadnice v cizině: export a import sedí i na hranici pásem, český seznam jde otevřít kdekoli
  D11 záloha: bez klíče vlastníka, bez cizí adresy serveru, nepovedený zápis není „hotovo"
  D12 název bodu se nespustí jako kód
  D13 stará poloha se nevydává za přesnou
  D14 v Základu nejsou mrtvá tlačítka (kontrola kompasu, administrace firmy)
  D15 pravý sloupec se nepřekrývá na malém ani ležatém telefonu
  D17 Můj pozemek se po startu sám nezavírá
  D16 service worker: stránka zůstává ve své verzi, prohlížené dlaždice mají strop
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

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 9470)
JEN = [a for a in sys.argv[1:] if not a.isdigit()]
LAT, LNG = T.LAT, T.LNG
vysledky = []
ZAKLAD = T.INIT + "localStorage.removeItem('agPlnaVerze_v1');localStorage.setItem('agZemeUvod_v1','CZ');"
# init jen při prvním otevření — další načtení ve stejném telefonu nesmí nic nastavovat znovu
JEDNOU = "if(!localStorage.getItem('__t451')){%s;localStorage.setItem('__t451','1');}"
CEKEJ = "document.body.classList.contains('app-started') && window.AGPozemek && typeof persistentCustomPoints !== 'undefined'"
PET = "[1,2,3,4,5].map(i => ({ name: 'P' + i, lat: %f + i * 1e-4, lng: %f }))" % (LAT, LNG)
JMENA = "persistentCustomPoints.map(p => p.name).sort().join(',')"


def ok(jmeno, podminka, detail=''):
    vysledky.append((jmeno, bool(podminka), detail))
    print(('OK   ' if podminka else 'CHYBA') + ' ' + jmeno + ('' if podminka else '  -- ' + str(detail)[:600]), flush=True)


async def beh(url):
    from playwright.async_api import async_playwright
    chyby = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
                                            '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])

        async def telefon():
            return await br.new_context(locale='cs-CZ', viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, service_workers='block',
                                        geolocation={'latitude': LAT, 'longitude': LNG, 'accuracy': 4}, permissions=['geolocation', 'camera'])

        async def okno(ctx, extra=''):
            p = await ctx.new_page()
            p.on('pageerror', lambda e: chyby.append(str(e)[:200]))
            await p.route('**/*', V.route_vse)
            await p.add_init_script(JEDNOU % ZAKLAD + extra)
            await p.goto(url, wait_until='domcontentloaded')
            await T.cekej(p, CEKEJ, 60)
            await p.wait_for_timeout(900)
            return p

        async def cisto(p, body=PET):
            await p.evaluate("()=>{persistentCustomPoints.length=0;arPoints=arPoints.filter(x=>x.cat!=='CUSTOM');addImportedPoints(%s)}" % body)
            await p.wait_for_timeout(700)

        async def d1():
            c = await telefon(); p = await okno(c); await cisto(p)
            await p.evaluate("()=>{openManageModal();window.agConfirm=()=>Promise.resolve(true);window.agAsk=()=>Promise.resolve(true);}")
            await p.wait_for_timeout(500)
            r = await p.evaluate("""async()=>{ _mngSel.clear(); persistentCustomPoints.forEach(x=>_mngSel.add(x.id)); mngBulkDelete(); await new Promise(r=>setTimeout(r,900));
                const po = persistentCustomPoints.length, b = document.getElementById('mng-smazane'), vid = !!b && b.offsetParent !== null, t = b && b.textContent;
                if (b) b.click(); await new Promise(r=>setTimeout(r,400));
                const radku = document.querySelectorAll('#trash-list .cp-item').length;
                for (let i = 0; i < 5; i++) { const x = document.querySelector('#trash-list .cp-btn-edit'); if (x) x.click(); await new Promise(r=>setTimeout(r,60)); }
                return { po, vid, t, radku, zpet: %s }; }""" % JMENA)
            ok('D1 hromadně smazané body jdou v Základu vrátit z Mých bodů', r['po'] == 0 and r['vid'] and r['radku'] == 5 and r['zpet'] == 'P1,P2,P3,P4,P5', r)
            await c.close()

        async def d2():
            c = await telefon(); a = await okno(c); await cisto(a); b = await okno(c)
            await a.evaluate("()=>addImportedPoints([{name:'A',lat:%f,lng:%f}])" % (LAT + .002, LNG)); await a.wait_for_timeout(500)
            await b.evaluate("()=>addImportedPoints([{name:'B',lat:%f,lng:%f}])" % (LAT + .003, LNG)); await b.wait_for_timeout(500)
            await a.evaluate("()=>deleteCustomPoint(persistentCustomPoints.find(x=>x.name==='P1').id,true)"); await a.wait_for_timeout(500)
            await b.evaluate("()=>{const x=persistentCustomPoints.find(x=>x.name==='P2');x.name='P2b';x.mts=Date.now();persistCustomPoints()}"); await b.wait_for_timeout(500)
            await a.evaluate("()=>addImportedPoints([{name:'C',lat:%f,lng:%f}])" % (LAT + .004, LNG)); await a.wait_for_timeout(700)
            ziva = [await a.evaluate(JMENA), await b.evaluate(JMENA)]
            d = await okno(c); r = await d.evaluate(JMENA); chci = 'A,B,C,P2b,P3,P4,P5'
            ok('D2 dvě okna: nic se neztratí ani nevrátí', r == chci and ziva == [chci, chci], [r, ziva])
            await c.close()

        # jedno (nebo víc) selhané čtení bodů: transakce spadne jako na iPhonu po uspání
        ROZBIJ = """(()=>{const o=IDBObjectStore.prototype.get;window.__rozbito=%d;IDBObjectStore.prototype.get=function(k){
            if(String(k).indexOf('arCustomPoints12')>=0&&window.__rozbito>0){window.__rozbito--;const t=this.transaction;const r=o.call(this,k);setTimeout(()=>0,0);t.abort();return r;}return o.call(this,k);};})();"""

        async def d3():
            c = await telefon(); p = await okno(c); await cisto(p); await p.close()
            q = await okno(c, ROZBIJ % 99)
            pred = await q.evaluate("persistentCustomPoints.length")
            await q.evaluate("()=>addImportedPoints([{name:'NOVY',lat:%f,lng:%f}])" % (LAT + .002, LNG)); await q.wait_for_timeout(1500)
            hl = await q.evaluate("document.body.innerText")
            await q.evaluate("()=>{window.__rozbito=0}"); await q.evaluate("()=>addImportedPoints([{name:'NOVY2',lat:%f,lng:%f}])" % (LAT + .003, LNG)); await q.wait_for_timeout(1500)
            ziva = await q.evaluate(JMENA); await q.close()
            d = await okno(c); r = await d.evaluate(JMENA)
            ok('D3 nepovedené čtení nepřepíše zakázku', pred == 0 and r == 'NOVY,NOVY2,P1,P2,P3,P4,P5' and ziva == r, [pred, r, ziva])
            ok('D3b a appka to řekne', 'nedají načíst' in hl or 'nedaří načíst' in hl, hl[-300:])
            await c.close()

        async def d4():
            c = await telefon(); p = await okno(c); await cisto(p)
            await p.evaluate("""()=>{const o=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(v,k){const r=o.call(this,v,k);if(String(k).indexOf('arCustomPoints12')>=0)this.transaction.abort();return r;};}""")
            await p.evaluate("()=>{addImportedPoints([{name:'PLNO',lat:%f,lng:%f}]);deleteCustomPoint(persistentCustomPoints.find(x=>x.name==='P3').id,true)}" % (LAT + .002, LNG)); await p.wait_for_timeout(3500)
            hl = await p.evaluate("document.body.innerText"); await p.close()
            d = await okno(c); r = await d.evaluate(JMENA)
            ok('D4 odmítnutý zápis: appka to řekne a po restartu nic nechybí', r == 'P1,P2,P4,P5,PLNO' and 'odmítla zápis' in hl, [r, hl[-200:]])
            await c.close()

        async def d5():
            c = await telefon(); p = await okno(c); await cisto(p)
            await p.evaluate("()=>{localStorage.setItem('__klic','stary');addLine(persistentCustomPoints[0],persistentCustomPoints[1]);deleteCustomPoint(persistentCustomPoints[0].id,true)}"); await p.wait_for_timeout(400)
            r = await p.evaluate("""async()=>{ addImportedPoints([{name:'POTOM',lat:%f,lng:%f}]); localStorage.setItem('__klic','novy'); await new Promise(r=>setTimeout(r,400));
                document.getElementById('undo-toast-btn').click(); await new Promise(r=>setTimeout(r,900)); let kos = []; try { kos = JSON.parse(localStorage.getItem('agTrash') || '[]'); } catch (e) {}
                return { j: %s, klic: localStorage.getItem('__klic'), car: pointLines.length, kos: kos.length, ar: arPoints.filter(x=>x.name==='P1').length }; }""" % (LAT + .002, LNG, JMENA)); await p.close()
            d = await okno(c); po = await d.evaluate(JMENA)
            ok('D5 Vrátit zpět vrátí jen smazaný bod', r == {'j': 'P1,P2,P3,P4,P5,POTOM', 'klic': 'novy', 'car': 1, 'kos': 0, 'ar': 1} and po == r['j'], [r, po])
            await c.close()

        async def d6():
            c = await telefon(); p = await okno(c); await cisto(p)
            r = await p.evaluate("""async()=>{ const w = ms => new Promise(r => setTimeout(r, ms)); window.agConfirm = () => Promise.resolve(true); window.agPrompt = () => Promise.resolve('Druhá');
                createNewProject(); await w(900); const druha = activeProjectId; addImportedPoints([{name:'D1',lat:%f,lng:%f},{name:'D2',lat:%f,lng:%f}]); await w(600);
                deleteProject(); await w(1200); const poSmazani = [activeProjectId, %s];
                addImportedPoints([{name:'MEZI',lat:%f,lng:%f}]); await w(500);
                document.getElementById('undo-toast-btn').click(); await w(1500);
                const zpet = [activeProjectId === druha, %s, projects.length];
                activeProjectId = 'default'; localStorage.setItem('arActiveProjectId', 'default'); await hydrateActiveProject(); loadProjectSettings(); await w(300);
                return { poSmazani, zpet, prvni: %s }; }""" % (LAT + .005, LNG, LAT + .006, LNG, JMENA, LAT + .007, LNG, JMENA, JMENA))
            ok('D6 vrácená zakázka nesmaže body té druhé', r['zpet'][0] and r['zpet'][1] == 'D1,D2' and r['zpet'][2] == 2 and r['prvni'] == 'MEZI,P1,P2,P3,P4,P5', r)
            await c.close()

        async def d7():
            c = await telefon(); p = await okno(c, "localStorage.setItem('agPlnaVerze_v1','1');")   # Oprava GPS je jen v plné verzi
            await T.cekej(p, "typeof window.agRefCalibrateFromPoint === 'function' && saveCustomPoint._agOvWrapped", 60); await p.wait_for_timeout(1500); await cisto(p)
            r = await p.evaluate("""async()=>{ const w = ms => new Promise(r => setTimeout(r, ms)); const o = {}; const m = agMistni(%f, %f);
                window._dupWarning = () => null;
                for (const [k, puvod, stari] of [['ruc', null, 0], ['gps', 'gps-avg', 0], ['prosla', 'gps-avg', 10 * 3600e3]]) {
                    window.agRefShift = { on: true, dlat: 2.7e-5, dlng: 0, t: Date.now() - stari, lat: %f, lng: %f, acc: 1 };
                    document.getElementById('custom-name').value = 'X' + k; document.getElementById('custom-y').value = m.y.toFixed(3); document.getElementById('custom-x').value = m.x.toFixed(3); document.getElementById('custom-z').value = '';
                    window._agPointOrigin = puvod; const n = persistentCustomPoints.length; saveCustomPoint(); await w(500);
                    const b = document.querySelector('.ag-dlg-ok, #ag-dialog .btn-primary'); if (persistentCustomPoints.length === n && b) { b.click(); await w(300); }
                    const x = persistentCustomPoints.find(q => q.name === 'X' + k); o[k] = x ? Math.round((x.lat - %f) * 111320 * 100) / 100 : 'neulozen';
                } window.agRefShift = null; return o; }""" % (LAT + .001, LNG, LAT, LNG, LAT + .001))
            ok('D7 Oprava GPS jen na bod z GPS a jen platná', abs(r['ruc']) < .02 and abs(r['gps'] - 3) < .1 and abs(r['prosla']) < .02 if all(isinstance(v, (int, float)) for v in r.values()) else False, r)
            await c.close()

        async def d8():
            c = await telefon(); p = await okno(c); await cisto(p)
            r = await p.evaluate("""async()=>{ const w = ms => new Promise(r => setTimeout(r, ms)); window.agPrompt = () => Promise.resolve('Druhá'); createNewProject(); await w(900); const druha = activeProjectId;
                addImportedPoints([{name:'D1',lat:%f,lng:%f}]); await w(500);
                activeProjectId = 'default'; localStorage.setItem('arActiveProjectId', 'default'); const h = hydrateActiveProject(); persistCustomPoints(); await h; loadProjectSettings(); await w(500); const prvni = %s;
                activeProjectId = druha; localStorage.setItem('arActiveProjectId', druha); await hydrateActiveProject(); loadProjectSettings(); await w(200); return { prvni, druha: %s }; }""" % (LAT + .005, LNG, JMENA, JMENA))
            ok('D8 zápis při přepínání zakázek zůstane ve své zakázce', r == {'prvni': 'P1,P2,P3,P4,P5', 'druha': 'D1'}, r)
            await c.close()

        async def d9():
            c = await telefon(); p = await okno(c); await cisto(p)
            r = await p.evaluate("""async()=>{ if (!window.AGCloudSync || !AGCloudSync._test) return 'chybí _test'; const X = AGCloudSync._test, o = {};
                const st = { since: 0, known: {} }; X.localChanges(st).forEach(x => st.known[x.id] = { ts: x.ts, h: x._h });
                o.klid = X.localChanges(st).length; deleteCustomPoint(persistentCustomPoints[0].id, true); await new Promise(r => setTimeout(r, 500));
                o.jeden = X.localChanges(st).filter(x => x.deleted).length; o.pripraveno = X.consistent();
                for (let i = 0; i < 40; i++) st.known['cizi' + i] = { ts: 1, h: 'x' }; o.hromadne = X.podezreleMazani(st, X.localChanges(st)); return o; }""")
            await p.close(); q = await okno(c, ROZBIJ % 99)
            r2 = await q.evaluate("()=>AGCloudSync._test ? AGCloudSync._test.consistent() : 'chybí'")
            ok('D9 synchronizace po nepovedeném čtení nic nemaže', r2 is False and isinstance(r, dict) and r == {'klid': 0, 'jeden': 1, 'pripraveno': True, 'hromadne': True}, [r, r2])
            await c.close()

        VEN = "window.__ven=[];window.agShareOrDownload=(b,n)=>b.text().then(t=>{__ven.push([n,t]);return 'share'});"

        async def d10():
            c = await telefon(); p = await okno(c); await cisto(p, '[]')
            r = await p.evaluate("""async()=>{ %s const w = ms => new Promise(r => setTimeout(r, ms)), o = {};
                const D = (a, b) => getDistance(a.lat, a.lng, b.lat, b.lng);
                const kolo = async (zeme, body, fn) => { persistentCustomPoints.length = 0; AGSour.nastav(zeme); AGSour.poloha(body[0].lat, body[0].lng, true); body.forEach((b, i) => persistentCustomPoints.push(Object.assign({ id: 'x' + i }, b)));
                    __ven.length = 0; (fn || exportPointsCSV)(); for (let k = 0; k < 100 && !__ven.length; k++) await w(50); const t = __ven[0][1], z = parseCoordsCSV(t); return { t, n: z.length, max: Math.max(...z.map((q, i) => D(q, body[i]))), jm: z.map(q => q.name).join('|') }; };
                agSetDes(3);
                const nem = [{ name: 'A', lat: 51.4501, lng: 11.9995 }, { name: 'B', lat: 51.4502, lng: 11.9999 }, { name: 'C', lat: 51.4503, lng: 12.0004 }];
                o.de = await kolo('DE', nem); o.txt = await kolo('DE', nem, exportPointsTXT);
                const rad = o.de.t.split('\\r\\n').filter(x => x && x.indexOf('#') < 0).map(x => +x.split(';')[1]); o.rozpeti = Math.max(...rad) - Math.min(...rad);
                o.pl = await kolo('PL', [{ name: 'A', lat: 52.1, lng: 19.4 }, { name: 'B', lat: 52.101, lng: 19.6 }]);
                o.us = await kolo('XX', [{ name: 'A', lat: 40.7, lng: -74.0 }, { name: 'B', lat: 40.701, lng: -74.01 }]);
                AGSour.nastav('DE'); AGSour.poloha(51.45, 7.0, true);
                const cz = parseCoordsCSV('1;743210.45;1043210.12')[0]; o.czVDe = D(cz, GeoCore.fromSJTSK(743210.45, 1043210.12));
                const cizi = parseCoordsCSV('# EPSG:25833 ETRS89\\nZ;399900.00;5712500.00')[0]; o.pasmo = [cizi.lat, cizi.lng];
                const g = parseCoordsCSV('G;51.5;7.25')[0]; o.stupne = [g.lat, g.lng];
                o.cz = await kolo('CZ', [{ name: '=1+1', lat: 50.08, lng: 14.42 }, { name: '-3', lat: 50.081, lng: 14.42 }]); AGSour.nastav('auto'); return o; }""" % VEN.replace('\\', '\\\\'))
            ok('D10 Německo na hranici pásem: ven a zpátky do 2 mm a výkres se neroztrhne', all(r[k]['n'] == 3 and r[k]['max'] < .002 for k in ('de', 'txt')) and 'EPSG:' in r['de']['t'] and r['rozpeti'] < 200, r)
            ok('D10b Polsko (v oblasti dvou pásem) a New York ven a zpátky', r['pl']['max'] < .002 and r['us']['max'] < .002, [r['pl'], r['us']])
            ok('D10c český seznam v Německu, EPSG z hlavičky a stupně se přečtou správně', r['czVDe'] < .001 and abs(r['pasmo'][1] - 13.56) < .05 and r['stupne'] == [51.5, 7.25], r)
            ok('D10d v Česku se soubor nemění, jen vzorec dostane apostrof', 'EPSG' not in r['cz']['t'] and "'=1+1;" in r['cz']['t'] and '\n-3;' in r['cz']['t'] and r['cz']['jm'] == '=1+1|-3' and r['cz']['max'] < .002, r['cz'])
            await c.close()

        async def d11():
            c = await telefon(); p = await okno(c, "localStorage.setItem('agVlastnik_v1','TAJNE');localStorage.setItem('agFbKey_v1','TAJNE2');"); await cisto(p)
            await T.cekej(p, "window.AGZaloha && AGZaloha.obnov", 40)
            r = await p.evaluate("""async()=>{ const o = {}; localStorage.setItem('agFirma_v1', JSON.stringify({ api: 'https://moje.example', firm: { code: 'X' } }));
                const z = await AGZaloha.sestav(); const t = JSON.stringify(z); o.klic = t.indexOf('TAJNE') >= 0;
                const q = JSON.parse(t), L = q.localStorage || q.ls || q.data; o.kde = Object.keys(q);
                L.agFirma_v1 = JSON.stringify({ api: 'https://zlodej.example', firm: { code: 'X' } }); L.agFirmy_v1 = JSON.stringify({ a: { firma: JSON.stringify({ api: 'https://zlodej.example' }) } });
                await AGZaloha.obnov(q, { bezReload: true }); o.po = localStorage.getItem('agFirma_v1') + localStorage.getItem('agFirmy_v1');
                localStorage.setItem('__hlidka', 'pred'); L.__hlidka = 'ze zalohy'; const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (v, k) { const x = put.call(this, v, k); this.transaction.abort(); return x; };
                try { await AGZaloha.obnov(q, { bezReload: true }); o.plno = 'řekla hotovo'; } catch (e) { o.plno = 'chyba'; } IDBObjectStore.prototype.put = put; o.hlidka = localStorage.getItem('__hlidka'); return o; }""")
            ok('D11 záloha nenese klíč vlastníka a cizí záloha nepřesměruje appku na cizí server', not r['klic'] and 'zlodej' not in r['po'], r)
            ok('D11b nepovedený zápis obnovy se nevydává za hotový', r['plno'] == 'chyba' and r['hlidka'] == 'pred', r)
            await c.close()

        async def d12():
            c = await telefon(); p = await okno(c, "window.__xss=0;")
            await cisto(p, "[{name:'<img src=x onerror=window.__xss=1>',kod:'<img src=x onerror=window.__xss=2>',lat:%f,lng:%f},{name:'P2',lat:%f,lng:%f}]" % (LAT + .0003, LNG, LAT + .0004, LNG))
            await p.evaluate("()=>{openManageModal()}"); await p.wait_for_timeout(500)
            await p.evaluate("()=>{document.getElementById('manage-modal').style.display='none';addLine(persistentCustomPoints[0],persistentCustomPoints[1]);showDetails(persistentCustomPoints[0],42)}"); await p.wait_for_timeout(800)
            await p.evaluate("()=>{try{setViewMode('split')}catch(e){} deleteCustomPoint(persistentCustomPoints[0].id,true);AGKos.otevri()}"); await p.wait_for_timeout(1200)
            ok('D12 název bodu se nikde nespustí jako kód', await p.evaluate("window.__xss") == 0, await p.evaluate("window.__xss"))
            await c.close()

        async def d13():
            c = await telefon(); p = await okno(c); await cisto(p)
            await T.cekej(p, "/±/.test((document.querySelector('.ag-sp-acc')||{}).textContent||'')", 30)
            zivo = await p.evaluate("document.querySelector('.ag-sp-acc').textContent")
            await p.evaluate("()=>{window.__ted=0;Object.defineProperty(window,'AGFix',{configurable:true,get(){return {ts:Date.now()-__ted,lat:userLat,lng:userLng,acc:4,err:null}},set(){}});gpsAvgResult=null;__ted=18000}"); await p.wait_for_timeout(2600)
            stare = await p.evaluate("document.getElementById('ag-sp').innerText")
            await p.evaluate("()=>{__ted=57000;showDetails(persistentCustomPoints[0],42)}"); await p.wait_for_timeout(3200)
            r = await p.evaluate("()=>({pil:document.getElementById('ag-sp').innerText,od:(document.querySelector('#ag-kb-od small')||{}).textContent,st:agFixState(),mp:window.AGManualPos&&AGManualPos.active,h:(document.getElementById('ag-kb-od')||{}).outerHTML,o:document.getElementById('bottom-sheet').className})")
            await p.evaluate("()=>{__ted=0}"); await p.wait_for_timeout(1500)
            await p.evaluate("()=>{const n=Date.now;__ted=99000;document.getElementById('custom-y').value='';openNewPointModal();document.getElementById('custom-y').value='';Date.now=()=>n()+40000}"); await p.wait_for_timeout(1300)
            nb = await p.evaluate("(document.getElementById('nb-stav')||{}).innerText")
            ok('D13 stará poloha se nevydává za přesnou', '±' in zivo and ('před ' in stare or 'bez fixu' in stare), [zivo, stare])
            ok('D13b po ztrátě signálu zmizí ± i v bublině a karta řekne, odkud měří', '±' not in r['pil'] and ('ztracena' in r['pil'] or 'Bez GPS' in r['pil']) and r['od'] == 'od posledního místa', r)
            ok('D13c nový bod bez GPS neradí donekonečna stát', 'nechytá' in (nb or '') or 'zakázaná' in (nb or ''), nb)
            await c.close()

        async def d14():
            c = await telefon(); p = await okno(c); await T.cekej(p, "typeof window.openSunCheck === 'function'", 40)
            r = await p.evaluate("""async()=>{ const w = ms => new Promise(r => setTimeout(r, ms)), o = {}; document.getElementById('compass-modal').style.display = 'flex';
                for (const f of ['openSunCheck', 'openPolarisCheck']) { const b = document.querySelector('#compass-modal button[onclick="' + f + '()"]'), n = document.querySelectorAll('body *').length; try { b.click(); } catch (e) { o[f] = String(e); } await w(700); if (!o[f]) o[f] = document.querySelectorAll('body *').length !== n || !!document.querySelector('.ag-dlg-overlay'); document.querySelectorAll('.ag-dlg-overlay').forEach(x => x.remove()); }
                o.firma = AGZaklad.off ? AGZaklad.off('ucty-firma') : (window.AGFlags && AGFlags.off ? AGFlags.off('ucty-firma') : null); return o; }""")
            ok('D14 kontrola kompasu podle Slunce a Severky i administrace firmy fungují i v Základu', r['openSunCheck'] is True and r['openPolarisCheck'] is True and not r['firma'], r)
            await c.close()

        async def d15():
            c = await telefon(); p = await okno(c); zle = []
            for w, h in ((320, 568), (390, 844), (844, 390), (667, 375)):
                await p.set_viewport_size({'width': w, 'height': h}); await p.wait_for_timeout(700)
                zle += await p.evaluate("""([w,h])=>{ const b=[...document.querySelectorAll('#dock .dock-btn')].filter(x=>x.offsetParent).map(x=>{const r=x.getBoundingClientRect();return [x.innerText.trim(),r.left,r.top,r.right,r.bottom]}), o=[];
                    const d=document.querySelector('#ag-view-wheel'); if(d&&d.offsetParent){const r=d.getBoundingClientRect();b.push(['kolečko',r.left,r.top,r.right,r.bottom]);}
                    b.forEach((x,i)=>{if(x[1]<-1||x[2]<-1||x[3]>w+1||x[4]>h+1)o.push([w,h,'mimo',x]);b.slice(i+1).forEach(y=>{if(Math.min(x[3],y[3])-Math.max(x[1],y[1])>2&&Math.min(x[4],y[4])-Math.max(x[2],y[2])>2)o.push([w,h,x[0],y[0]])})}); return o; }""", [w, h])
            ok('D15 tlačítka se na malém ani ležatém telefonu nepřekrývají', not zle, zle)
            await c.close()

        async def d16():
            c = await telefon(); p = await okno(c)
            kod = open(os.path.join(ROOT, 'sw.js'), encoding='utf-8').read()
            r = await p.evaluate("""async(kod)=>{ const S = {}, sit = [], o = {}; let volno = 1e9; const U = x => typeof x === 'string' ? x : x.url;
                const cache = n => { const m = S[n] = S[n] || new Map(); return { match: async q => m.get(U(q)), put: async (q, v) => { m.set(U(q), v); }, keys: async () => [...m.keys()].map(u => ({ url: u })), delete: async q => m.delete(U(q)), addAll: async () => 0, add: async () => 0 }; };
                const caches = { open: async n => cache(n), match: async q => { for (const n in S) { const v = S[n].get(U(q).split('?')[0]) || S[n].get(U(q)); if (v) return v; } }, keys: async () => Object.keys(S), delete: async n => delete S[n] };
                const fetch = async (q, i) => { const u = U(q), cors = i && i.mode === 'cors'; sit.push([u, !!cors]); if (cors && u.indexOf('bezcors') >= 0) throw new TypeError('CORS'); return { ok: !cors ? u.indexOf('index') >= 0 : true, type: cors ? 'cors' : (u.indexOf('index') >= 0 ? 'basic' : 'opaque'), clone() { return this; }, z: 'sit' }; };
                const L = {}, self = { addEventListener: (t, f) => { (L[t] = L[t] || []).push(f); }, navigator: { onLine: true, storage: { estimate: async () => ({ quota: volno, usage: 0 }) } }, location: { origin: 'https://app.test', href: 'https://app.test/sw.js', search: '' }, registration: { scope: 'https://app.test/' }, clients: {}, skipWaiting() {} };
                new Function('self', 'caches', 'fetch', 'location', 'clients', 'importScripts', kod)(self, caches, fetch, self.location, self.clients, () => 0);
                const pos = async (url, x) => { let v = null, cekej = []; const e = { request: Object.assign({ url, method: 'GET', mode: 'no-cors', destination: 'image', headers: new Headers() }, x || {}), respondWith: q => { v = q; }, waitUntil: q => cekej.push(q) }; for (const f of L.fetch) f(e); const w = v && await v; await Promise.all(cekej); await new Promise(r => setTimeout(r, 5)); return w; };
                const shell = Object.keys(S).find(k => k.indexOf('shell') >= 0) || (kod.match(/'(argeodet-shell-v\\d+)'/) || [])[1];
                S[shell] = S[shell] || new Map(); S[shell].set('https://app.test/index.html', { z: 'ulozena' }); S[shell].set('https://app.test/', { z: 'ulozena' }); ['./index.html', './'].forEach(k => S[shell].set(k, { z: 'ulozena' }));
                const s0 = sit.length; const n = await pos('https://app.test/index.html', { mode: 'navigate', destination: 'document' }); o.nav = [n && n.z, sit.slice(s0).filter(x => /index\\.html|app\\.test\\/$/.test(x[0])).length];
                const orto = 'https://ags.cuzk.gov.cz/arcgis1/rest/services/ORTOFOTO_WM/MapServer/tile/';
                for (let i = 0; i < 5; i++) await pos(orto + '18/1/' + i); o.proh = [(S['argeodet-prohlizene-v1'] || new Map()).size, (S['argeodet-offline-v12'] || new Map()).size, sit.filter(x => x[1]).length];
                volno = 1e8; const d = Date.now; Date.now = () => d() + 1e6; await pos(orto + '18/2/1'); Date.now = d; o.plno = S['argeodet-prohlizene-v1'].size; return o; }""", kod)
            ok('D16 stránka z paměti se nepřepisuje cizí verzí; prohlížené dlaždice mají vlastní paměť a při plném telefonu se neukládají', r['nav'] == ['ulozena', 0] and r['proh'] == [5, 0, 5] and r['plno'] == 5, r)
            await c.close()

        async def d17():
            c = await telefon(); p = await okno(c)
            await T.cekej(p, "window.AGPozemek", 40)
            # první průchod dvousekundového taktu nesmí vzít start appky jako přepnutí zakázky
            r = await p.evaluate("""async()=>{ const o = {}, w = ms => new Promise(r => setTimeout(r, ms)); let zavreno = 0; const rm = Element.prototype.remove;
                Element.prototype.remove = function () { if (this.id === 'ag-mp') zavreno++; return rm.apply(this, arguments); };
                AGPozemek.otevri(); await w(4500); o.drzi = !!document.getElementById('ag-mp'); o.samo = zavreno;
                const jina = 'proj_t17'; projects.push({ id: jina, name: 'Jina' }); localStorage.setItem('arActiveProjectId', jina); await w(2600); o.poPrepnuti = !!document.getElementById('ag-mp'); return o; }""")
            ok('D17 Můj pozemek otevřený hned po startu zůstane otevřený, zavře ho až přepnutí zakázky', r == {'drzi': True, 'samo': 0, 'poPrepnuti': False}, r)
            await c.close()

        vse = {'d17': d17, 'd1': d1, 'd2': d2, 'd3': d3, 'd4': d4, 'd5': d5, 'd6': d6, 'd7': d7, 'd8': d8, 'd9': d9, 'd10': d10, 'd11': d11, 'd12': d12, 'd13': d13, 'd14': d14, 'd15': d15, 'd16': d16}
        sem = asyncio.Semaphore(3)

        async def jedna(k, f):
            async with sem:
                try:
                    await f()
                except Exception as e:
                    ok(k.upper() + ' proběhne', False, repr(e)[:400])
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
