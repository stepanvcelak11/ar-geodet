// ===== QTRIG — SMOKE TEST (Playwright) ======================================
// Appka nemá build ani testy: každá změna se dosud zkoušela až na telefonu
// v terénu. Tenhle test v CI odpoví na to nejdůležitější: NASTARTUJE appka a
// nespadl při startu některý z ~100 modulů?
//
// Co dělá:
//   • pustí index.html v Chromiu s podvrženou GPS (Praha), falešnou kamerou
//     a podvrženým kompasem (CDP DeviceOrientation),
//   • nastartuje appku PŘIHLÁŠENOU k lokálnímu prostoru (host byl 6. 9. 2026 zrušen),
//   • klikne „Spustit vyhledávání" a čeká, až se appka rozjede,
//   • posbírá chyby z konzole a nezachycené výjimky (síťové chyby ignoruje —
//     dlaždice mapy a ČÚZK v CI nejsou k dispozici),
//   • zkontroluje, že jsou na obrazovce klíčové prvky a že se zaregistrovaly
//     nástroje, a uloží screenshot jako artefakt.
//
// Spuštění lokálně:  npm i && npx playwright install --with-deps chromium && npm run test:smoke
// ================================================================================
import { test, expect } from '@playwright/test';

// ZÁKLAD (v444, js/zaklad.js): smoke testy jedou PLNOU appku — hlídají i schované nástroje,
// které se budou vracet. Osekanou appku, jakou vidí lidi, hlídá scripts/test_zaklad.py.
test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => { try { localStorage.setItem('agPlnaVerze_v1', '1'); } catch (e) { /* nic */ } });
});

const PRAHA = { latitude: 50.0875, longitude: 14.4213 };

// Chyby, které v CI nejsou vada appky (není síť na dlaždice/ČÚZK, chybí povolení…)
const IGNORE = [
    /Failed to load resource/i,
    /net::ERR_/i,
    /ERR_INTERNET_DISCONNECTED/i,
    /tile\.openstreetmap/i,
    /ags\.cuzk\.(cz|gov\.cz)/i,
    /services\.cuzk/i,
    /Service Worker/i,
    /favicon/i,
    /geolocation/i,
    /A listener indicated an asynchronous response/i,
];
const isIgnored = (t) => IGNORE.some((re) => re.test(t));

async function bootApp(page, context) {
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error' && !isIgnored(m.text())) errors.push('console: ' + m.text()); });
    page.on('pageerror', (e) => { const t = String(e); if (!isIgnored(t)) errors.push('pageerror: ' + t); });

    // ⚠ SENZORY PATŘÍ K TELEFONU. Bez accelerometer/gyroscope/magnetometer se
    //   v novějším Chromiu neodemkne kompas a appka (správně) hlásí, že nemá
    //   povolený přístup k pohybu a orientaci — celoobrazovkovou hláškou, přes
    //   kterou pak neprojde ani jeden klik.
    await context.grantPermissions(
        ['geolocation', 'accelerometer', 'gyroscope', 'magnetometer'],
        { origin: 'http://127.0.0.1:8099' });
    await context.setGeolocation(PRAHA);

    // ⚠ HOST BYL 6. 9. 2026 ZRUSEN — bez profilu se do appky nedostane nikdo.
    // Test proto appku nastartuje PRIHLASENOU k lokalnimu prostoru: je to
    // presne ten stav, ktery v telefonu zustane po beznem prihlaseni, ne
    // zvlastni cesta dovnitr (tentyz seed ma scripts/ag_boot.py pro testy
    // v Pythonu). Zamek pri startu je vypnuty, jinak by appka chtela heslo.
    await page.addInitScript(() => {
        try {
            const UID = 'test-user-1';
            localStorage.setItem('agFirma_v1', JSON.stringify({
                enabled: true, cloud: false, firmName: 'Testovaci mereni',
                perms: {}, users: [{ id: UID, name: 'Tester', role: 'admin' }],
                fetchedTs: Date.now()
            }));
            localStorage.setItem('agFirmaSess_v1', JSON.stringify({ userId: UID, ts: Date.now() }));
            localStorage.setItem('agLockStart_v1', '0');
            localStorage.removeItem('agGuest_v1');
            localStorage.setItem('agTutProSeen', '1');       // ať nevyskočí prohlídka
            // Ranní brífink (js/brifink.js) se sám otevře 1× denně a je to celoobrazovkový
            // modál — přes něj se nedá klikat a testy pak umíraly na timeout. Vypínáme ho
            // NATVRDO ('agBrifinkAuto' = '0') a k tomu značíme, že dnes už byl
            // ('agBrifinkLastShown'). Dřív tu byl klíč 'agBrifinkSeen_v1', který ale
            // brifink.js vůbec nečte — potlačení tedy nefungovalo.
            localStorage.setItem('agBrifinkAuto', '0');
            localStorage.setItem('agBrifinkLastShown', new Date().toISOString().slice(0, 10));
            // Úvodní obrazovka Domů (js/domov.js) je taky celoobrazovková — v testech vypnutá.
            localStorage.setItem('agDomov_v1', JSON.stringify({ auto: false }));
        } catch (e) { }
        // Značka „odložené moduly jsou dotažené". Většina nástrojů se načítá až po
        // vykreslení (js/lazy-load.js) a test, který na to nepočká, hlásí náhodně
        // „chybí dlaždice" nebo „funkce není". Posluchač MUSÍ být z init skriptu —
        // událost přijde dřív, než se test stihne zeptat. Init skript běží při
        // KAŽDÉ navigaci, takže značka platí i po reloadu appky.
        window.__agLazyDone = false;
        window.addEventListener('ag:lazy-done', () => { window.__agLazyDone = true; });
    });

    // ⚠⚠ ŽIVÝ KOMPAS — TOHLE DRŽELO NASAZENÍ OD 5. 9. 2026.
    // `DeviceOrientation.setDeviceOrientationOverride` (CDP) doručí JEDINOU událost,
    // a to v okamžiku volání. Appka si ale posluchač věší až později a v Chromiu
    // navíc nejdřív jen 'deviceorientationabsolute' (relativní až po 1,2 s — viz
    // startCompass v js/grafika.js), takže tu jedinou událost vždycky PROŠVIHNE
    // a nedostane ani jeden údaj o směru. Watchdog v grafika.js to po 8 s správně
    // vyhodnotí jako mrtvý kompas a otevře celoobrazovkový modál „Kompas mlčí"
    // (.ag-dlg-overlay), který pak spolkne KAŽDÝ klik → čtyři testy umřely na
    // timeout „element is visible, enabled and stable" a s nimi i deploy na Pages.
    // ⚠ U vývojáře to nešlo reprodukovat: bez funkční kamery spadne appka do režimu
    //   Mapa a watchdog se v něm vrací dřív, takže modál nevyskočí. Na runneru
    //   kamera (fake device) JE, takže appka je v AR a modál přijde.
    // Skutečný telefon posílá orientaci desetkrát za vteřinu — tak ji posílá i test.
    // Hodnoty jsou konstantní schválně: appce stačí živý senzor, otáčející se mapa
    // by jen rozhoupala ostatní testy. Init skript běží i po reloadu („den v terénu").
    // ⚠⚠ A DRUHÁ POLOVINA TÉHOŽ: POVOLENÍ K POHYBU A ORIENTACI.
    //   Kde prohlížeč zná `DeviceOrientationEvent.requestPermission` (iOS Safari a
    //   novější Chromium), zeptá se appka na svolení — a mimo gesto uživatele
    //   odpověď „granted" nepřijde. Appka pak zcela správně otevře hlášku „Kompas
    //   nemá povolení", jenže ta zase leží přes celou obrazovku a spolkne kliky.
    //   Grant výše to řeší tam, kde Chromium na permissions dá; tohle je pojistka
    //   pro build, kde se ptá i tak. Emuluje se telefon, na kterém člověk přístup
    //   POVOLIL — což je stav, ve kterém má smoke test appku zkoušet. Šahá se na to
    //   jen tehdy, když ta funkce vůbec existuje, takže jinde se nemění nic.
    await page.addInitScript(() => {
        for (const E of [window.DeviceOrientationEvent, window.DeviceMotionEvent]) {
            if (E && typeof E.requestPermission === 'function') {
                E.requestPermission = () => Promise.resolve('granted');
            }
        }
        const TICK = { alpha: 120, beta: 80, gamma: 2, absolute: true };
        const posli = () => {
            // ⚠ Init skript běží i nad PRÁZDNÝM dokumentem (about:blank před navigací),
            //   kde `DeviceOrientationEvent` nemusí existovat — bez téhle stráže by tam
            //   tikající kopie házela výjimku desetkrát za vteřinu a shodila by test
            //   „appka nastartuje BEZ CHYB v konzoli" na chybě, kterou vyrobil test sám.
            if (typeof DeviceOrientationEvent === 'undefined') return;
            window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', TICK));
            window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', TICK));
        };
        setInterval(posli, 100);
    });

    await page.goto('/index.html', { waitUntil: 'domcontentloaded' });

    // Stav „zařízení" držíme i přes CDP, ať sedí i to, na co se appka zeptá sama.
    const cdp = await context.newCDPSession(page);
    await cdp.send('DeviceOrientation.setDeviceOrientationOverride', { alpha: 120, beta: 80, gamma: 2 });

    // ⚠ 31. 8. 2026: úvodní obrazovka („Spustit vyhledávání") je ZRUŠENÁ — jediným
    // vchodem je přihlášení. V režimu host se appka rozjede sama (enterApp v
    // js/ucty.js), takže se na nic neklepe a jen se počká na `app-started`.
    await expect.poll(() => page.evaluate(() => document.body.classList.contains('app-started')), { timeout: 20000 }).toBe(true);

    // Dotáhni odložené moduly HNED a počkej, až budou venku. Dřív tu byla jen
    // pevná pauza 4 s a test si zahrával s náhodou: kolik nástrojů se do té doby
    // stihlo zaregistrovat, takový byl výsledek. Na zatíženém runneru to je jinak
    // než na vývojářském stroji a přibývající moduly to posouvají.
    await page.evaluate(() => { try { window.AGLazy && window.AGLazy.flush && window.AGLazy.flush(); } catch (e) { } });
    await page.waitForFunction(() => {
        if (window.__agLazyDone === true) return true;
        // pojistka: kdyby vrstva js/lazy-load.js zmizela ze sestavy, událost by
        // nikdy nepřišla a test by umřel na timeout místo toho, aby prošel
        return document.querySelectorAll('script[type="ag/lazy"][data-src]').length === 0;
    }, null, { timeout: 40000 });

    // …a teprve pak nech chvíli běžet smyčky modulů (bublina, mapa, HUD) — chyby
    // se často objeví až v prvním intervalu, ne při načtení. Dlaždice se navíc
    // doregistrovávají vlastními tiky modulů (1,2–1,7 s).
    await page.waitForTimeout(3000);

    // DIAGNOSTIKA: když něco leží přes celou appku (modál, brána, brífink), klikání
    // v dalších testech umře na timeout a z hlášky se nedá poznat proč. Radši to
    // řekneme jménem prvku hned tady.
    // ⚠ `.ag-dlg-overlay` (agConfirm/agAlert z js/vylepseni.js) v tomhle seznamu
    //   6. 9. 2026 CHYBĚLA — a byl to přesně ten prvek, který appku na CI zavřel
    //   („Kompas mlčí"). Diagnostika mlčela a čtyři testy místo jména viníka hlásily
    //   jen „timeout“. Proto se sem bere i on a hlásí se i TEXT okna, ne jen třída.
    const blokuje = await page.evaluate(() => {
        const jde = [];
        document.querySelectorAll('.modal-overlay, .ag-dlg-overlay, #ag-gate, #ag-login').forEach((el) => {
            const s = getComputedStyle(el);
            if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return;
            const r = el.getBoundingClientRect();
            if (r.width > innerWidth * 0.6 && r.height > innerHeight * 0.6) {
                const popis = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
                jde.push((el.id || el.className) + (popis ? ' — „' + popis + '"' : ''));
            }
        });
        return jde;
    });
    // Stav kompasu do hlášky: většina celoobrazovkových oken, která tady kdy
    // vyskočila, byla právě o kompasu — a bez těchhle tří čísel se příčina hádá
    // naslepo přes celé kolo CI (logy Actions jsou bez tokenu nedostupné).
    const kompas = await page.evaluate(() => ({
        maRequestPermission: (typeof DeviceOrientationEvent !== 'undefined')
            ? typeof DeviceOrientationEvent.requestPermission : 'DeviceOrientationEvent chybí',
        appHlasiOdmitnuti: !!window.AGCompassDenied,
        rezim: document.body.classList.contains('cam-live') ? 'AR/dělené' : 'mapa',
    }));
    expect(blokuje, 'přes appku leží celoobrazovkový prvek — další testy by umřely na timeout.'
        + ' Stav kompasu: ' + JSON.stringify(kompas)).toEqual([]);

    return errors;
}

test('appka nastartuje bez chyb a má klíčové prvky', async ({ page, context }, testInfo) => {
    const errors = await bootApp(page, context);

    await testInfo.attach('hlavni-obrazovka.png', { body: await page.screenshot(), contentType: 'image/png' });

    // 1) žádná nezachycená chyba
    expect(errors, 'chyby v konzoli při startu:\n' + errors.join('\n')).toEqual([]);

    // 2) stavová bublina (js/stavovy-pruh.js) je vidět a má obsah
    const bubble = page.locator('#ag-sp');
    await expect(bubble).toBeVisible();
    // ⚠ Dřív se chtělo „m" — v CI bez přesnosti GPS je to ale „—" a písmeno „m" dodávalo
    //   jen náhodou slovo „může" v hlášce („poloha může být posunutá"). Po zkrácení
    //   hlášky (12. 9. 2026, „poloha nejistá") test spadl, ač bublina byla v pořádku.
    //   Obsah = přesnost v metrech NEBO azimut ve stupních — jedno z toho tam musí být.
    await expect(bubble).toContainText(/\d\s*m|°/);

    // 3) dok a mapa
    await expect(page.locator('#dock .dock-primary')).toBeVisible();
    await expect(page.locator('#map')).toBeVisible();

    // 4) zaregistrovaly se nástroje (dlaždice v modálu Nástroje)
    // Mez je 60, ne 25: appka jich má přes 80 a chyba, kvůli které se jich
    // registrovala jen ČÁST (43 ze 70 při self-reloadu), by pod hranicí 25 prošla.
    // Na to, že se počkalo na dotažení odložených modulů, je teď spoleh.
    const tiles = await page.locator('#tools-modal .tool-tile').count();
    expect(tiles, 'počet dlaždic v Nástrojích').toBeGreaterThan(60);

    // 5) klíčová API modulů existují (když modul spadne, globál chybí)
    const apis = await page.evaluate(() => ({
        geoCore: typeof window.GeoCore,
        statusBar: typeof window.AGStatusBar,
        mapRot: typeof window.AGMapRot,
        mini: typeof window.AGMini,
        karta: typeof window.AGKartaBodu,
        fieldTools: typeof window.agRegisterFieldTool,
    }));
    expect(apis).toEqual({
        geoCore: 'object', statusBar: 'object', mapRot: 'object',
        mini: 'object', karta: 'object', fieldTools: 'function',
    });
});

test('otáčení mapy: sever nahoře zamkne rotaci', async ({ page, context }) => {
    await bootApp(page, context);

    // panel Vrstvy → segment „Otáčení mapy" (js/map-rotate.js)
    // Vstup se hledá stejně jako níž u řádku Terén: kolečko v mapě je výchozím
    // nastavením schované, panel otevírá „Vrstvy" v liště (viz js/map-tools.js).
    await page.locator('#dock-vice-btn:visible, #map-ctrl-toggle:visible').first().click();
    // od v350 má panel záložky (js/mapa-panel.js) — Otáčení mapy je v patře Podklad
    const tabPod = page.locator('#ms-tabs [data-ms-tab="podklad"]');
    if (await tabPod.count()) await tabPod.click();
    const seg = page.locator('#ms-rot');
    await expect(seg).toBeVisible();

    await seg.locator('button[data-m="north"]').click();
    await expect.poll(() => page.evaluate(() => {
        const t = document.getElementById('map-wrapper').style.transform || '';
        const m = /rotate\((-?[\d.]+)deg\)/.exec(t);
        return m ? Math.abs(parseFloat(m[1])) : -1;
    }), { timeout: 6000 }).toBeLessThan(0.2);
    expect(await page.evaluate(() => window.AGMapRot.mode)).toBe('north');

    // zpátky na „po směru chůze" — rotace se musí zase řídit kompasem
    await seg.locator('button[data-m="course"]').click();
    expect(await page.evaluate(() => window.AGMapRot.mode)).toBe('course');
});

test('sbalitelný nástroj: vytyčení přímky běží dál v proužku', async ({ page, context }) => {
    await bootApp(page, context);

    // ⚠⚠ OSA JE OD 11. 9. 2026 PLACENÝ NÁSTROJ (`pro: 1` u 'stakeout-line' v
    // js/tools-registry.js) a zámky Pro drží i na PŘÍMÉ volání globálu (v283).
    // Bez odemčení se agOpenStakeLine() tiše nedostane dál, #agsl-modal nenaskočí
    // a tenhle test padal na „element(s) not found" — a s ním zastavil nasazení
    // v287 na Pages (8e399cc), přestože appka byla v pořádku. Stejný vzor má níž
    // test DGPS. Ve vydání ZÁKLAD js/stakeout-line.js v balíčku není, globál
    // chybí a test se přeskočí (to je správně, nic se tam sbalit nedá).
    await page.evaluate(() => { try { AGLic.uloz(AGLic.vyrob(1, 0)); } catch (e) {} });

    // nástroj otevřeme jeho vlastním globálem (test nezávisí na rozložení dlaždic)
    const opened = await page.evaluate(() => {
        if (typeof window.agOpenStakeLine === 'function') { window.agOpenStakeLine(); return true; }
        return false;
    });
    test.skip(!opened, 'js/stakeout-line.js neexportuje agOpenStakeLine — přeskočeno');

    const modal = page.locator('#agsl-modal');
    await expect(modal).toBeVisible();

    // Tlačítko „Sbalit" se 29. 8. 2026 z pilulky v hlavičce (.ag-mini-btn) změnilo
    // na kulaté vedle křížku (.ag-mini-fab) — viz js/mini-panel.js. Test na starou
    // třídu padal a s ním celý workflow včetně nasazení na Pages, přestože appka
    // byla v pořádku. Bereme obě jména, ať přejmenování shodí test až tehdy, když
    // tlačítko opravdu zmizí.
    const collapse = modal.locator('.ag-mini-fab, .ag-mini-btn');
    await expect(collapse).toBeVisible();
    await collapse.click();

    // proužek nahoře je vidět, modál ne — ale pořád je „otevřený" (běží mu smyčka)
    await expect(page.locator('#ag-mini')).toBeVisible();
    await expect(modal).toBeHidden();
    expect(await page.evaluate(() => document.getElementById('agsl-modal').style.display)).toBe('flex');

    // klepnutí na proužek nástroj vrátí
    await page.locator('#ag-mini').click();
    await expect(modal).toBeVisible();
    await expect(page.locator('#ag-mini')).toBeHidden();
});

// ===== REGRESE z prohlížečového auditu 8.8. =====================================
// Čtyři chyby, které se v konzoli NEPROJEVILY jako error (takže je test „žádné chyby
// v konzoli" propustil) a přesto byly vidět na obrazovce. Každá má vlastní tvrzení.

test('REGRESE: appka se po startu sama NEREloaduje', async ({ page, context }) => {
    // sw.js volá při 'activate' clients.claim(). Na PRVNÍM načtení (ještě bez
    // controlleru) tím vystřelí 'controllerchange' hned po instalaci — a handler
    // v js/logika.js appku ~2 s po klepnutí na „Spustit vyhledávání" natvrdo
    // reloadoval zpátky na úvodní obrazovku. Navíc se tím přerušilo dotahování
    // modulů, takže se zaregistrovala jen ČÁST nástrojů (43 místo 70).
    await bootApp(page, context);
    const boot1 = await page.evaluate(() => performance.timeOrigin);
    await page.waitForTimeout(6000);           // reload chodil cca 2 s po startu
    const boot2 = await page.evaluate(() => performance.timeOrigin);
    expect(boot2, 'stránka se znovu načetla (performance.timeOrigin se změnil)').toBe(boot1);
    expect(await page.evaluate(() => document.body.classList.contains('app-started'))).toBe(true);
});

test('REGRESE: vstupy modulů a řádek terénu se vloží', async ({ page, context }) => {
    // Původně to hlídalo tlačítka Geo zpravodaje a Předpisů NA ÚVODNÍ OBRAZOVCE:
    // oba moduly volaly wrap.insertBefore(btn, kotva…), ale kotva ležela
    // v .w-c-actions, ne přímo v .modal-content → NotFoundError (jen console.warn)
    // a tlačítka chyběla.
    //
    // ⚠ 31. 8. 2026: úvodní obrazovka je zrušená, takže obě tlačítka NEMAJÍ kam
    // přibýt a jejich vkládací funkce tiše vyskočí (querySelector vrátí null).
    // Moduly zůstávají dostupné jinudy a hlídá se to tady:
    //   • Geo zpravodaj — tlačítko v bočním menu (#zpr-menu-btn),
    //   • Předpisy a odchylky — dlaždice v Nástrojích (registrace field-tool).
    // ⚠ 11. 9. 2026: terénní AR (DMR 5G) je ZRUŠENÝ na přání uživatele — řádek
    // #ms-terrain ani #btn-terrain už neexistují; js/dmr-terrain.js zůstal jen
    // jako datová služba výšek. Panel se místo toho hlídá kartou „Katastr"
    // (#btn-katastr, v index.html natvrdo — když panel nenaskočí, chybí i on).
    const warns = [];
    page.on('console', (m) => { if (m.type() === 'warning' && /insertBefore/.test(m.text())) warns.push(m.text()); });

    // ⚠⚠ STARTUJE SE PŘES bootApp, NE VLASTNÍ CESTOU. Tenhle test si dřív appku
    //   rozjížděl sám (vlastní init skript + goto) a byl JEDINÝ takový v souboru.
    //   Tím si ale nechal ujít všechno, co bootApp pro test zařizuje — hlavně
    //   ŽIVÝ KOMPAS a povolení k pohybu a orientaci. Appka proto po 8 s otevřela
    //   celoobrazovkovou hlášku o kompasu a klepnutí na „Více" umřelo na timeout:
    //   9. 9. 2026 zbyl po opravě zbytku sady jako poslední červený test a sám
    //   držel nasazení. Seed byl přitom TOTOŽNÝ s tím v bootApp, jen opsaný.
    //   Dvě cesty do appky = jedna z nich zaostane; ať je tedy jedna.
    await bootApp(page, context);

    // Geo zpravodaj je od 18. 9. 2026 VYPNUTÝ (modul odpojen v index.html, kód zůstává) → tlačítko #zpr-menu-btn NESMÍ být.
    await expect(page.locator('#zpr-menu-btn'), 'tlačítko Geo zpravodaj v bočním menu (vypnuto)').toHaveCount(0);
    await expect.poll(() => page.evaluate(
        () => document.querySelectorAll('#tools-modal [data-tool="predpisy"]').length
    ), { timeout: 20000 }).toBe(1);
    await page.waitForTimeout(500);

    // ⚠⚠ PANEL SE OTEVÍRÁ Z LIŠTY, NE KOLEČKEM V MAPĚ. Dřív se tu klepalo na
    //   #map-ctrl-toggle — jenže to tlačítko je od 9. 8. 2026 VÝCHOZE SCHOVANÉ
    //   (`body.ag-mapfab-off`, js/map-tools.js): když týž panel otevírá „Vrstvy"
    //   v liště, dvě vstupní místa nemají smysl. Appka je tedy v pořádku a test
    //   měl vadu — klepal na knoflík, který uživatel nevidí, a od 5. 9. 2026 kvůli
    //   tomu padal CELÝ smoke test. S ním se zastavilo i nasazení na Pages, takže
    //   sedm commitů po sobě vůbec nevyjelo ven.
    //   Testuje se proto CESTA, ne konkrétní knoflík: panel musí jít otevřít tím,
    //   co je vidět. Když se vstup zase přesune, test spadne na jasné hlášce.
    const vstup = page.locator('#dock-vice-btn:visible, #map-ctrl-toggle:visible').first();
    await expect(vstup, 'panel „Mapa a vrstvy" nemá viditelný vstup — ani lišta, ani kolečko v mapě')
        .toBeVisible({ timeout: 10000 });
    await vstup.click();
    // 18. 9. 2026: Katastr je karta v záložce PODKLAD (vedle Mapy a Ortofota), ne řádek ve Vrstvách
    const tabPod = page.locator('#ms-tabs [data-ms-tab="podklad"]');
    if (await tabPod.count()) await tabPod.click();
    await expect(page.locator('#btn-katastr'), 'karta „Katastr" v panelu Mapa → Podklad').toBeVisible();

    expect(warns, 'insertBefore selhalo:\n' + warns.join('\n')).toEqual([]);
});

test('REGRESE: lazy nástroj s objektovým API (DGPS) appku nezamrzne', async ({ page, context }) => {
    // js/dgps.js se brání dvojímu načtení přes `if (window.AGDgps) return;`. Tam ale
    // ležel ZÁSTUPCE z js/lazy-tools.js, takže se modul rovnou ukončil a nic
    // nedefinoval; openTool pak vyresolvoval znovu tentýž stub a zavolal ho:
    //   stub -> load() (slib už splněný) -> stub -> …
    // Nekonečná smyčka v mikrotaskách = úplné zamrznutí appky (nereagovalo nic,
    // ani vykreslování). Test proto hlídá, že appka po otevření DGPS ODPOVÍDÁ.
    await bootApp(page, context);

    // ⚠⚠ VE VYDÁNÍ ZÁKLAD TENHLE TEST PROJÍT NEMŮŽE. `scripts/vydani.py --zaklad`
    // placené moduly z balíčku MAŽE (js/dgps.js je jedním ze 41), ale položka
    // v manifestu js/lazy-tools.js zůstává a ukazuje na soubor, který tam už není.
    // Zástupce se proto zavolá, stažení skončí 404 a #ag-dgps-modal nenaskočí —
    // naměřeno 10. 9. 2026 nad sestaveným Základem: ani za 15 s, a to i s odemčeným
    // Pro (appka přitom žije, takže o tu regresi se nejedná). `pages.yml` pouští
    // smoke DVAKRÁT, nad Pro i nad Základem; bez tohohle přeskočení by druhý běh
    // zastavil nasazení pokaždé.
    const jeZaklad = await page.evaluate(() => window.__AG_VYDANI === 'zaklad');
    test.skip(jeZaklad, 'vydání ZÁKLAD placené moduly nemá — js/dgps.js se z balíčku maže');

    // POZOR — proč NE klepnutí na dlaždici (kvůli tomu byl tenhle test od zavedení
    // červený a s ním celý workflow, včetně nasazení na Pages):
    // bootApp startuje appku přihlášenou (dřív to byl režim HOST, ten byl 6. 9.
    // 2026 zrušen). Klepnutí na dlaždici se tu přesto NEPOUŽÍVÁ: js/ucty.js umí
    // dlaždici podle role skrýt (`data-agucty="1"` + display:none v ticku), a test,
    // který stojí na tom, že je vidět, je pak rukojmím nastavení oprávnění.
    // Regrese, o kterou tu jde, je navíc v otevírací funkci, ne v dlaždici.
    //
    // Otevíráme proto stejným globálem, na který ukazuje i dlaždice
    // (js/lazy-tools.js, `open: 'AGDgps.open'`). Regrese se tím testuje beze změny:
    // window.AGDgps.open je před načtením ZÁSTUPCE (_agLazyStub) a právě jeho
    // zavolání dřív roztočilo nekonečnou smyčku.
    // ⚠⚠ DGPS je PLACENÝ nástroj (`pro: 1` v js/tools-registry.js) a od v283 drží
    // zámky Pro i na PŘÍMÉ volání globálu, ne jen na klepnutí do mřížky. Bez
    // odemčení se `AGDgps.open()` tiše nedostane dál, #ag-dgps-modal nenaskočí a
    // test spadne na vypršení — ačkoli appka je v pořádku.
    // Naměřeno 10. 9. 2026 nad mainem 9d47b1a, tentýž strom: BEZ odemčení se modál
    // neukázal ani za 15 s (appka přitom žila, počítala dál), S odemčením naskočil
    // za 0,5 s i s obsahem. Před v283 tenhle test procházel, protože zámky Pro
    // přímé volání nehlídaly — proto se pád objevil až po sloučení v283 na main
    // a zastavil nasazení v `pages.yml`.
    await page.evaluate(() => { try { AGLic.uloz(AGLic.vyrob(1, 0)); } catch (e) {} });

    expect(await page.evaluate(() => !!(window.AGDgps && window.AGDgps.open && window.AGDgps.open._agLazyStub)),
        'AGDgps.open měl být před otevřením zástupce z lazy-tools.js — jinak tenhle test netestuje nic').toBe(true);
    await page.evaluate(() => window.AGDgps.open());

    // modál se dotáhne asynchronně (lazy load) — a hlavně: appka musí žít
    await expect(page.locator('#ag-dgps-modal')).toBeVisible({ timeout: 15000 });
    await expect.poll(() => page.evaluate(() => 1 + 1), { timeout: 5000 }).toBe(2);
    await expect(page.locator('#ag-dgps-modal')).toContainText('Základna');

    // pojistka proti návratu smyčky: opener už NESMÍ být zástupce
    expect(await page.evaluate(() => !!(window.AGDgps && window.AGDgps.open && window.AGDgps.open._agLazyStub)),
        'AGDgps.open zůstal zástupcem z lazy-tools.js').toBe(false);
});

test('karta bodu: mozaika dat, náčrt okolí a akce', async ({ page, context }) => {
    await bootApp(page, context);

    // vlastní bod 30 m severně od podvržené polohy → karta se otevře přes showDetails
    const ok = await page.evaluate(() => {
        // POZOR: arPoints je v logika.js `let` na nejvyšší úrovni — tedy globální
        // lexikální binding, NE vlastnost window. Sahat na `window.arPoints` proto
        // vždy vrátilo undefined a celý test se tiše přeskakoval.
        if (typeof showDetails !== 'function' || typeof arPoints === 'undefined') return false;
        const pt = {
            id: 'test-bod-1', name: 'TEST-1', type: 'custom', cat: 'CUSTOM',
            lat: 50.0875 + 0.00027, lng: 14.4213, vyska: 200.5
        };
        arPoints.push(pt);
        showDetails(pt, 30);
        return true;
    });
    test.skip(!ok, 'showDetails/arPoints nejsou globální — přeskočeno');

    await expect(page.locator('#bottom-sheet')).toHaveClass(/open/);
    // od 12. 9. 2026 je karta PŘEHLED o bodu (bez navigačního pruhu): mozaika dat + náčrt okolí
    await expect(page.locator('#ag-kb-bento')).toBeVisible();
    await expect(page.locator('#ag-kb-bento .yx')).toContainText('S-JTSK Y');
    await expect(page.locator('#ag-kb-dist')).toContainText('m');
    await expect(page.locator('#ag-kb-bento')).toContainText('200,50 m');   // výška bodu v dlaždici
    await expect(page.locator('#ag-kb-sk svg')).toBeVisible();
    await expect(page.locator('#ag-kb-acts button[data-a="nav"]')).toContainText('Doveď mě');
    await expect(page.locator('#ag-kb-acts button[data-a="check"]')).toBeVisible();
});

// ================================================================================
//  STAVOVA BUBLINA: JEDEN RADEK PRES CELOU SIRKU
// ================================================================================
// Silueta presnosti (panacek s kruhem) stala vlevo nahore od 29. do 30. 8. 2026 a
// bublina se o ni odsouvala doprava — text se tim mackal do dvou radku. Uzivatel ji
// zrusil („za tu cenu to neni treba"). Tenhle test hlida, ze se odsazeni nevrati:
// bublina musi byt vystredena a jeji hlaska na JEDNOM radku.
test('stavova bublina: vystredena pres celou sirku, hlaska na jednom radku', async ({ page, context }) => {
    await context.setGeolocation({ ...PRAHA, accuracy: 2 });
    const errors = await bootApp(page, context);

    const sp = page.locator('#ag-sp');
    await expect(sp).toBeVisible();

    const m = await page.evaluate(() => {
        const el = document.getElementById('ag-sp');
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const a = el.querySelector('.ag-sp-alert');
        return {
            stred: Math.abs((r.left + r.right) / 2 - innerWidth / 2),
            maxW: cs.maxWidth,
            sirkaOkna: innerWidth,
            zalomeni: a ? getComputedStyle(a).whiteSpace : 'nowrap',
            silueta: !!document.getElementById('ag-sil'),
            vyska: Math.round(r.height),
            wrap: getComputedStyle(el.querySelector('.ag-sp-head')).flexWrap,
        };
    });

    // panacek uz v appce nesmi byt
    expect(m.silueta).toBe(false);
    // bublina stoji ve stredu obrazovky (odchylka do 2 px kvuli zaokrouhleni)
    expect(m.stred).toBeLessThan(2);
    // ma k dispozici celou sirku (94vw), ne 94vw minus silueta
    expect(parseFloat(m.maxW)).toBeGreaterThan(m.sirkaOkna * 0.9);
    // hlaska se neláme na dva radky
    expect(m.zalomeni).toBe('nowrap');
    // ⚠ HUBENA PILULKA, NE TLUSTY PRUH (31. 8. 2026). Sbalena bublina merila 48 px,
    // protoze se hlavicka zalamovala na dva radky a mela odsazeni 7px + pismo 12,5px.
    // Namereno po oprave: 21 px. Strop 30 px nechava rezervu na vetsi pismo v
    // nastaveni, ale druhy radek uz se pod nej nevejde.
    expect(m.wrap).toBe('nowrap');
    expect(m.vyska).toBeLessThan(30);

    expect(errors, errors.join('\n')).toEqual([]);
});

// ================================================================================
//  REGRESE: posluchači se při zavření okna odhlásí
// ================================================================================
// Měřeno 29. 8. 2026: appka ŽÁDNÝ podstatný únik nemá (10 otevření a zavření všech
// nástrojů přidalo 7 posluchačů celkem, což je jednorázová inicializace). Poměr
// 1139 addEventListener : 27 removeEventListener ve zdrojácích klame — drtivá
// většina se navěsí JEDNOU při startu. Tenhle test to drží: kdyby někdo příště
// zapsal posluchač do open() bez odhlášení v close(), počet poroste lineárně.
test('REGRESE: opakované otevření okna nehromadí posluchače', async ({ page, context }) => {
    await page.addInitScript(() => {
        const T = new Map();
        const kam = (o) => (o === window ? 'window' : o === document ? 'document'
            : o === document.body ? 'body' : null);
        const obal = (jmeno, delta) => {
            const orig = EventTarget.prototype[jmeno];
            EventTarget.prototype[jmeno] = function (typ) {
                const k = kam(this);
                if (k) T.set(k + ':' + typ, (T.get(k + ':' + typ) || 0) + delta);
                return orig.apply(this, arguments);
            };
        };
        obal('addEventListener', 1);
        obal('removeEventListener', -1);
        window.__posluchacu = () => { let s = 0; for (const v of T.values()) if (v > 0) s += v; return s; };
    });

    const errors = await bootApp(page, context);

    // Protokol kvality je vlastní okno tohohle projektu a zavírá se přes AG.scope —
    // na něm se dá únik změřit spolehlivě a bez klikání do cizích modálů.
    //
    // ⚠⚠ VE VYDÁNÍ ZÁKLAD TENHLE TEST PROJÍT NEMŮŽE. Měří se na okně Protokol
    // kvality, což je PLACENÝ nástroj — `scripts/vydani.py --zaklad` maže
    // js/kvalita-bodu.js z balíčku, takže `agOpenKvalitaBodu` v Základu vůbec
    // není. Není to vada Základu, je to jeho rozsah.
    const jeZaklad = await page.evaluate(() => window.__AG_VYDANI === 'zaklad');
    test.skip(jeZaklad, 'vydání ZÁKLAD placené moduly nemá — js/kvalita-bodu.js se z balíčku maže');

    await expect.poll(() => page.evaluate(() => typeof window.agOpenKvalitaBodu),
        { timeout: 15000 }).toBe('function');

    const pred = await page.evaluate(() => {
        window.agOpenKvalitaBodu(); window.AGKvalita.close();   // první otevření = jednorázová stavba okna
        return window.__posluchacu();
    });
    const po = await page.evaluate(() => {
        for (let i = 0; i < 15; i++) { window.agOpenKvalitaBodu(); window.AGKvalita.close(); }
        return window.__posluchacu();
    });

    // ⚠ PROC PRAH A NE PRESNA NULA: pocitadlo sleduje VSECHNY posluchace na
    // window/document/body, takze do nej promlouva i bezny provoz appky behem
    // tech 15 kol — dorazivsi odlozeny modul, mapa, GPS, casovace. Sum je +-2
    // a umi byt i ZAPORNY (nasazeni na Pages kvuli tomu stalo od 6. 9. 2026:
    // jeden beh hlasil +1, opakovani -1 — a zaporny unik neexistuje).
    // Test tim neztraci smysl: kdyby okno neodhlasovalo byt JEDINY posluchac na
    // otevreni, pricte jich 15, ne jeden.
    const PRAH = 5;
    expect(po - pred, `po 15 otevřeních a zavřeních přibylo ${po - pred} posluchačů (práh ${PRAH}; skutečný únik dělá ~15) — okno je neodhlašuje`).toBeLessThan(PRAH);
    expect(errors, errors.join('\n')).toEqual([]);
});

// ================================================================================
//  REGRESE: přihlášení se nesmí zaseknout napořád
// ================================================================================
// Nahlášeno z terénu 29. 8. 2026: „zadávám správné heslo a hned mě to vykopne, že
// je moc pokusů." Byly to DVĚ vady, které se navzájem krmily:
//   1) klient počítal jako „špatné heslo" KAŽDOU odpověď serveru, tedy i 429
//      („moc pokusů") — jeden zámek na serveru tak přidával chyby i v telefonu,
//   2) počitadlo v localStorage se NIKDY nesnižovalo a mazal ho jen ÚSPĚŠNÝ
//      přihlášení. Kdo se dostal přes 9 chyb, dostával od té chvíle 15minutový
//      zámek po každém dalším nezdaru — a k úspěchu se nemohl dostat, protože
//      appka odmítla i správné heslo dřív, než se zeptala serveru.
const FIRMA_TEST = {
    enabled: true, cloud: true, api: 'https://ar-geodet-api.ar-geodet.workers.dev',   // v461: jiný server appka nepustí (seznam povolených adres); odpovědi jsou podvržené
    code: 'TESTFIRMA', name: 'Testovaci',
    users: [{ id: 'u1', name: 'Stepan', role: 'vedeni' }],
};

async function bootLogin(page, context, failZaznam, odpoved) {
    await page.addInitScript(([f, z]) => {
        try {
            localStorage.setItem('agFirma_v1', JSON.stringify(f));
            localStorage.setItem('agTutProSeen', '1');
            localStorage.setItem('agBrifinkAuto', '0');
            localStorage.setItem('agDomov_v1', JSON.stringify({ auto: false }));
            if (z === null) localStorage.removeItem('agLoginFail_v1');
            else localStorage.setItem('agLoginFail_v1', JSON.stringify(z));
        } catch (e) { }
    }, [FIRMA_TEST, failZaznam]);

    let dotazu = 0;
    {
        await context.route(/^https:\/\/ar-geodet-api\.ar-geodet\.workers\.dev\/.*/, (route) => {
            if (!odpoved) return route.abort();   // nic nesmí dojít na skutečný server
            dotazu++;
            route.fulfill({
                status: odpoved.status, contentType: 'application/json',
                headers: { 'Access-Control-Allow-Origin': '*' },
                body: JSON.stringify({ error: odpoved.error }),
            });
        });
    }
    await page.goto('/index.html', { waitUntil: 'load' });
    await expect(page.locator('#ag-login')).toBeAttached({ timeout: 20000 });
    await page.waitForTimeout(1500);
    return () => dotazu;
}

const stavPrihlaseni = (page) => page.evaluate(() => {
    const btn = document.querySelector('#ag-login .agl-pinbox .agl-btn');
    return {
        tlacitko: (btn?.textContent || '').trim(),
        zamceno: !!btn?.disabled,
        pocitadlo: localStorage.getItem('agLoginFail_v1'),
        hlaska: (document.querySelector('#ag-login .agl-err')?.textContent || '').trim(),
    };
});

test('REGRESE: zaseklé počitadlo pokusů se odpustí (jinak se nedá přihlásit vůbec)', async ({ page, context }) => {
    // přesně ten zaseknutý záznam z verze před opravou: velké n, zámek do budoucna,
    // a hlavně BEZ `ts` — nemáme podle čeho soudit stáří, takže se musí zahodit
    await bootLogin(page, context, { n: 12, until: Date.now() + 900000 });
    const s = await stavPrihlaseni(page);
    expect(s.zamceno, 'staré počitadlo drží uživatele zamčeného napořád').toBe(false);
    expect(s.tlacitko).toBe('Přihlásit');
    expect(s.pocitadlo).toBe(null);
});

test('REGRESE: čerstvý zámek platí dál (brzda proti hádání hesla nesmí zmizet)', async ({ page, context }) => {
    await bootLogin(page, context, { n: 7, until: Date.now() + 300000, ts: Date.now() });
    const s = await stavPrihlaseni(page);
    expect(s.zamceno, 'brzda proti hádání hesla přestala fungovat').toBe(true);
    expect(s.tlacitko).toBe('Zamčeno');
    expect(s.hlaska).toContain('Příliš mnoho pokusů');
});

test('REGRESE: 429 ze serveru se NEpočítá jako špatné heslo, 401 ano', async ({ page, context }) => {
    // 429 = brzda na serveru. Počítat ji jako uhádnutí hesla znamenalo, že se obě
    // brzdy sčítaly, až se přihlášení zaseklo úplně.
    const dotazu429 = await bootLogin(page, context, null,
        { status: 429, error: 'Příliš mnoho pokusů. Zkus to za 15 minut.' });
    await page.evaluate(() => {
        for (let i = 0; i < 3; i++) {
            document.querySelector('#ag-login .agl-user')?.click();
            const p = document.querySelector('#ag-login input.agl-pin'); if (p) p.value = 'spravneheslo';
            document.querySelector('#ag-login .agl-pinbox .agl-btn')?.click();
        }
    });
    await page.waitForTimeout(2500);
    expect(dotazu429(), 'dotazy vůbec nedošly na (podvržený) server').toBeGreaterThan(0);
    const po429 = await stavPrihlaseni(page);
    expect(po429.pocitadlo, 'brzda serveru přidala chybu i do telefonu — přesně to zaseklo přihlášení').toBe(null);
});

test('REGRESE: 401 (opravdu špatné heslo) se počítat MUSÍ', async ({ page, context }) => {
    await bootLogin(page, context, null, { status: 401, error: 'Nesprávné jméno nebo heslo.' });
    await page.evaluate(() => {
        for (let i = 0; i < 3; i++) {
            document.querySelector('#ag-login .agl-user')?.click();
            const p = document.querySelector('#ag-login input.agl-pin'); if (p) p.value = 'spatneheslo';
            document.querySelector('#ag-login .agl-pinbox .agl-btn')?.click();
        }
    });
    await page.waitForTimeout(2500);
    const s = await stavPrihlaseni(page);
    expect(s.pocitadlo, 'špatné heslo se přestalo počítat — PIN by šlo uhádnout hrubou silou').not.toBe(null);
    expect(JSON.parse(s.pocitadlo).n).toBeGreaterThan(0);
});

// ===== DEN V TERÉNU (dlouhý průchod appkou) =====================================
// Ostatní testy zkoušejí appku po kouskách: nastartuje, otevře se okno, spočítá se
// číslo. Chyby, které lidi z terénu hlásí nejčastěji, ale nejsou v jednom kroku —
// jsou ve ŠVU mezi kroky: bod se uloží, ale nepřežije zabití appky; odškrtnutí
// zůstane, ale ztratí se, kde jsi doopravdy stál; po restartu se dotáhne jen část
// nástrojů. Tenhle test projde celý den najednou a přes restart.
//
// Krok „RESTART" je tu jádro věci: iOS Safari běžně zabije PWA při přepnutí na
// foťák nebo při telefonátu. Co restart nepřežije, je v terénu ztracená práce.
test('den v terénu: bod → vytyčení → restart appky → nic se neztratilo', async ({ page, context }) => {
    const errors = await bootApp(page, context);

    // Test běží nad OBĚMA vydáními. Jádro (bod, výška, odškrtnutí, rozdělaná
    // práce, přežití restartu) se kontroluje v obou; placené části níž jen v PRO.
    const jeZaklad = await page.evaluate(() => window.__AG_VYDANI === 'zaklad');

    // ---- 1) nový bod přes SKUTEČNÝ formulář (ne přes API) --------------------
    await page.evaluate(() => openNewPointModal());
    await expect(page.locator('#custom-modal-overlay')).toBeVisible({ timeout: 8000 });
    // v448: okno je nejdřív malé (Uložit tady), pole se souřadnicemi jsou pod „Podrobnosti"
    const vic = page.locator('#nb-vic');
    if (await vic.isVisible()) await vic.click();

    // 5 m severně od podvržené polohy; do polí jdou S-JTSK metry s desetinnou ČÁRKOU
    const yx = await page.evaluate(() => {
        const s = proj4('EPSG:4326', 'EPSG:5514', [14.4213, 50.0875 + 5 / 111320]);
        return { y: Math.abs(s[0]).toFixed(2).replace('.', ','), x: Math.abs(s[1]).toFixed(2).replace('.', ',') };
    });
    await page.fill('#custom-name', 'DEN1');
    await page.fill('#custom-y', yx.y);
    await page.fill('#custom-x', yx.x);
    await page.fill('#custom-z', '312,45');
    await page.click('#custom-modal-overlay .btn-primary:visible');

    await expect.poll(() => page.evaluate(
        () => persistentCustomPoints.some((p) => p.name === 'DEN1')), { timeout: 8000 }).toBe(true);

    const bod = await page.evaluate(() => {
        const p = persistentCustomPoints.find((q) => q.name === 'DEN1');
        return { vyska: p.vyska, vAr: arPoints.some((q) => q.name === 'DEN1') };
    });
    expect(bod.vyska, 'výška Z se neuložila').toBe(312.45);
    expect(bod.vAr, 'bod se neobjevil v zobrazení (arPoints)').toBe(true);

    // ---- 2) vytyčení: odškrtnutí musí zapsat i SKUTEČNOU polohu --------------
    // Bez ní je „protokol vytyčení" jen soupis toho, co se mělo vytyčit
    // (js/protokol-vytyceni.js).
    const vytyceni = await page.evaluate(() => {
        const p = arPoints.find((q) => q.name === 'DEN1');
        toggleStaked(p);
        const rec = stakeoutData[p.id];
        const r = (window.AGProtVyt ? AGProtVyt.radky() : []).find((x) => x.name === 'DEN1');
        return { odskrtnuto: !!rec, poloha: !!(rec && rec.sy), vProtokolu: !!r, dp: r && r.dp != null ? r.dp : null };
    });
    expect(vytyceni.odskrtnuto, 'bod se neodškrtl').toBe(true);
    // ⚠⚠ ZÁPIS SKUTEČNÉ POLOHY A PROTOKOL VYTYČENÍ JSOU PLACENÉ. Dělá je
    // js/protokol-vytyceni.js a `scripts/vydani.py --zaklad` ho z balíčku maže,
    // takže v Základu neexistuje `rec.sy` ani `AGProtVyt`. Odškrtnutí samo je
    // jádro a kontroluje se v obou vydáních.
    if (!jeZaklad) {
        expect(vytyceni.poloha, 'k odškrtnutí se nezapsala skutečná poloha').toBe(true);
        expect(vytyceni.vProtokolu, 'bod není v protokolu vytyčení').toBe(true);
        // bod je 5 m od podvržené polohy telefonu → odchylka musí vyjít kolem 5 m
        expect(vytyceni.dp).toBeGreaterThan(3);
        expect(vytyceni.dp).toBeLessThan(8);
    }

    // ---- 3) rozdělaná práce (js/draft-store.js) ------------------------------
    await page.evaluate(() => {
        AGDraft.register('test-den', { label: 'Zkouška', open: () => { } });
        AGDraft.save('test-den', { krok: 2 }, 'Zkouška');
    });
    await page.waitForTimeout(900);      // AGDraft má debounce 400 ms

    // ---- 4) RESTART APPKY ----------------------------------------------------
    // POZOR: podvržený kompas (CDP) přežije reload sám; druhý override skončí
    // chybou „sensor type is already overridden", proto se neposílá znovu.
    await page.reload({ waitUntil: 'domcontentloaded' });
    // úvodní obrazovka zrušená (31. 8. 2026) → v režimu host se appka rozjede sama
    await expect.poll(() => page.evaluate(
        () => document.body.classList.contains('app-started')), { timeout: 20000 }).toBe(true);
    await page.evaluate(() => { try { window.AGLazy && window.AGLazy.flush && window.AGLazy.flush(); } catch (e) { } });
    await page.waitForFunction(() => {
        if (window.__agLazyDone === true) return true;
        // pojistka: kdyby vrstva js/lazy-load.js zmizela ze sestavy, událost by
        // nikdy nepřišla a test by umřel na timeout místo toho, aby prošel
        return document.querySelectorAll('script[type="ag/lazy"][data-src]').length === 0;
    }, null, { timeout: 40000 });
    await page.waitForTimeout(2000);

    // ---- 5) co všechno restart přežilo --------------------------------------
    const po = await page.evaluate(() => {
        const p = persistentCustomPoints.find((q) => q.name === 'DEN1');
        const ar = arPoints.find((q) => q.name === 'DEN1');
        const rec = ar ? stakeoutData[ar.id] : null;
        const d = window.AGDraft ? AGDraft.load('test-den') : null;
        const r = (window.AGProtVyt ? AGProtVyt.radky() : []).find((x) => x.name === 'DEN1');
        return {
            bod: !!p, vyska: p ? p.vyska : null,
            odskrtnuto: !!rec, poloha: !!(rec && rec.sy),
            draft: d ? d.state.krok : null,
            protokol: !!r,
            dlazdic: document.querySelectorAll('#tools-modal .tool-tile').length,
        };
    });
    expect(po.bod, 'bod nepřežil restart appky').toBe(true);
    expect(po.vyska, 'výška se restartem ztratila').toBe(312.45);
    expect(po.odskrtnuto, 'odškrtnutí vytyčení nepřežilo restart').toBe(true);
    expect(po.draft, 'rozdělaná práce se po restartu nenabídla').toBe(2);
    if (!jeZaklad) {
        expect(po.poloha, 'skutečná poloha u odškrtnutí nepřežila restart').toBe(true);
        expect(po.protokol, 'protokol vytyčení po restartu bod nevidí').toBe(true);
    }
    // Dlaždic je v každém vydání jinak: js/tools-registry.js má 49 nástrojů
    // s `pro: 1` a 55 základních, takže Základ se přes 60 nikdy nedostane.
    // Práh hlídá, že se po restartu nezaregistroval jen zlomek nástrojů.
    expect(po.dlazdic, 'po restartu se zaregistrovala jen část nástrojů')
        .toBeGreaterThan(jeZaklad ? 40 : 60);

    expect(errors, 'chyby v konzoli:\n' + errors.join('\n')).toEqual([]);
});

// ===== SERVICE WORKER ===========================================================
// PROC ZVLAST BLOK: `serviceWorkers` je v playwright.config.mjs v globalnim `use`
// nastaveny na 'block' (v ostatnich testech SW jen sumi — cachuje a hlasi chyby
// u nedostupnych CDN). Prepnout ho uvnitr testu nejde, jde to jen pres test.use()
// v samostatnem describe bloku; zbylym testum tak 'block' zustava.
//
// PROC TO TU MUSI BYT: sw.js je soubor, u ktereho tichá chyba boli nejvic —
// preklep znamena, ze se novy service worker NENAINSTALUJE, telefon zustane
// napořád na stare verzi appky a nikde se to neohlasi. Ani jeden ze smoke testu
// dosud SW vubec nespustil.
test.describe('service worker', () => {
    test.use({ serviceWorkers: 'allow' });

    test('sw.js se zaregistruje a dojde do stavu activated', async ({ page }) => {
        await page.goto('/');
        // Registrace visi na window 'load' (js/logika.js), instalace jeste stahne
        // predcache — proto vlastni cekani s velkorysym stropem misto expect timeoutu.
        const stav = await page.evaluate(async () => {
            const reg = await Promise.race([
                navigator.serviceWorker.ready,
                new Promise((r) => setTimeout(() => r(null), 60000)),
            ]);
            if (!reg) return { stav: null, skript: null, cache: [] };
            // ⚠⚠ `ready` SE SPLNÍ UŽ VE STAVU 'activating', NE AŽ 'activated'.
            //   Registrace je „aktivní" ve chvíli, kdy worker existuje — jeho
            //   `activate` (mazání starých cache + clients.claim) ale ještě běží.
            //   Odečíst stav hned v další řádce je proto sázka na to, kdo bude
            //   rychlejší; naměřeno: první odečet 'activating', o 200 ms později
            //   'activated'. Test na tom padal a shazoval s sebou CELÉ NASAZENÍ,
            //   přestože sw.js je v pořádku. Čeká se tedy na skutečný přechod.
            const cil = await new Promise((r) => {
                const t0 = Date.now();
                (function zkus() {
                    const w = reg.active;
                    if (w && w.state === 'activated') return r(w.state);
                    if (Date.now() - t0 > 30000) return r(w ? w.state : null);
                    setTimeout(zkus, 150);
                })();
            });
            let cache = [];
            try { cache = await caches.keys(); } catch (e) { }
            return {
                stav: cil,
                skript: reg.active ? reg.active.scriptURL : null,
                cache,
            };
        });
        expect(stav.stav, 'service worker se nedostal do stavu activated (chyba syntaxe v sw.js? selhala instalace?)').toBe('activated');
        expect(stav.skript || '', 'aktivovany worker neni nas sw.js').toContain('sw.js');
        expect(stav.cache.some((k) => k.startsWith('argeodet-shell-')),
            'instalace nezalozila SHELL_CACHE — predcache neprobehla: ' + stav.cache.join(', ')).toBe(true);
    });
});
