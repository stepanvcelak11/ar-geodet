// QTRIG â€” Service Worker (verze = SHELL_CACHE niz; TENTO komentar needituj)
// Strategie: vlastni kod = CACHE-FIRST (verzovano bumpem SHELL_CACHE + update banner),
//            index.html (navigace) = stale-while-revalidate (pojistka),
//            CDN/dlazdice = NEJDRIV CACHE.
// Instalace je ODOLNA: jeden nedostupny soubor neshodi prevzeti nove verze.
//
// DVE oddelene cache:
//   SHELL_CACHE â€” kod appky + knihovny z CDN. Verzuje se (bump pri vydani), pri aktivaci
//                 se stare verze maze => uzivatel po updatu dostane cerstvy kod.
//   TILE_CACHE  â€” mapove dlazdice ulozene tlacitkem "Ulozit pro Offline". STABILNI nazev,
//                 NEMAZE se pri updatu => update kodu nesmaze uzivateli stazene mapy.
const SHELL_CACHE = 'argeodet-shell-v462';   // 1. 1. 2027: Navigace v kapse: zvuk jedním klepnutím za chůze, Bzučení na iPhonu
const PROHLIZENE_CACHE = 'argeodet-prohlizene-v1';   // dlazdice z prohlizeni, se stropem (js/uvolnit-misto.js ji umi smazat)
const TILE_CACHE = 'argeodet-offline-v12'; // shodne s caches.open(...) v logika.js — nemenit
// FONT_CACHE — vlastni pisma (fonts/*.woff2, ~209 kB). Pisma se NIKDY nemeni,
// takze by bylo plytvani stahovat je znovu pri kazdem bumpu verze. STABILNI nazev,
// nemaze se pri updatu (stejny princip jako TILE_CACHE u mapovych dlazdic).
const FONT_CACHE = 'argeodet-fonts-v1';
// DICT_CACHE — rozsirujici slovniky data/jazyky-en|de|pl.json (~480 kB na jazyk).
// V predcache ZAMERNE nejsou (stahuje se az ten jeden zvoleny, viz js/jazyky.js),
// takze je ukladala jen behova vetev fetch handleru — a ta je posilala do
// VERZOVANE SHELL_CACHE, kterou activate pri kazdem bumpu smaze. Cizojazycna
// appka pak po aktualizaci spadla zpatky do cestiny (offline uz slovnik nebyla
// odkud vzit) a online ho stahovala znovu po kazdem vydani. STABILNI nazev,
// stejny princip jako FONT_CACHE. Bumpnout jen pri zmene obsahu slovniku.
const DICT_CACHE = 'argeodet-dict-v1';
// LIB_CACHE — knihovny z cizich CDN (cdn.jsdelivr.net: tesseract pro cteni
// souradnic z fotky, jspdf pro protokol o vytyceni, jejich fonty). V predcache
// nejsou (stahuji se az pri prvnim pouziti nastroje), takze je ukladala jen
// behova vetev fetch handleru — a ta je posilala do VERZOVANE SHELL_CACHE,
// kterou activate pri kazdem bumpu smaze. Geodet, ktery rano prevzal aktualizaci
// a odjel k pokladce bez signalu, tak prisel o OCR i o PDF protokol, i kdyz mu
// den predtim offline fungovaly. STABILNI nazev, stejny princip jako FONT_CACHE.
const LIB_CACHE = 'argeodet-lib-v1';
// OWNER_CACHE — znacka „tenhle telefon je vlastnika" (zapisuje js/vlastnik.js pri
// zapnuti rezimu vlastnika, maze pri ukonceni). Service worker nevidi do
// localStorage, Cache Storage je jedine, co sdili se strankou. Viz brzda vydani nize.
const OWNER_CACHE = 'ag-vlastnik';
// MAPA_CACHE / MAPA_OFFLINE — vlastní mapa v telefonu (js/mapa-vektor.js, ZdrojSCache): kusy souboru
// PMTiles z prohlížení (se stropem) a z „Uložit okolí" (bez stropu); stažené oblasti mají každá
// svou 'argeodet-mapa-o-<id>'. Zapisuje je stránka, SW je jen nesmí při aktualizaci smazat
// (activate nechává vše s předponou 'argeodet-mapa-'). Názvy MUSÍ sedět s js/mapa-vektor.js.
const MAPA_CACHE = 'argeodet-mapa-v1';
const MAPA_OFFLINE = 'argeodet-mapa-offline-v1';
const KEEP_CACHES = [SHELL_CACHE, TILE_CACHE, FONT_CACHE, DICT_CACHE, LIB_CACHE, OWNER_CACHE, MAPA_CACHE, MAPA_OFFLINE, PROHLIZENE_CACHE];

const ASSETS_TO_CACHE = [
    // >>> GENEROVANO scripts/gen_sw_assets.py — needitovat rucne
    // (spust: python scripts/gen_sw_assets.py ; pri vydani --bump)
    './',
    './index.html',
    './manifest.json',
    './icon.svg',
    './apple-touch-icon.png',
    './icon-192.png',
    './icon-512.png',
    './icon-maskable-192.png',
    './icon-maskable-512.png',
    './css/fonts.css',
    './js/lib/leaflet-1.9.4.css',
    './css/tokens.css?v=462',
    './css/style.css?v=462',
    './css/vylepseni.css?v=462',
    './css/pro-vzhled.css',
    './css/gps-warn.css',
    './css/compass-stability.css',
    './css/cadastre-area.css',
    './css/ar-fusion.css',
    './css/power-save.css',
    './css/seznam-souradnic.css',
    './css/tools-polish.css',
    './css/jednoduchy-rezim.css',
    './css/domov.css',
    './css/nav-pas.css',
    './css/tokens-outdoor.css',
    './css/dmt-volume.css',
    './css/check-distance.css',
    './css/predpisy.css',
    './css/gnss-quality.css',
    './css/calib-profiles.css',
    './css/ref-calibration.css',
    './css/sky-obstruction.css',
    './css/brutal-gps.css',
    './css/ar-calibrate.css',
    './js/zaklad.js',
    './js/lib/proj4-2.9.0.min.js',
    './js/souradnice-cz.js',
    './js/sour-zeme.js',
    './js/geo-core.js',
    './js/err-log.js',
    './js/ag-guard.js',
    './js/priznaky.js',
    './js/jazyky.js',
    './js/dialog-bridge.js',
    './js/vstupy.js',
    './js/lib/leaflet-1.9.4.js',
    './js/power-save.js',
    './js/slabsi-telefon.js',
    './js/idle-timers.js',
    './js/logika.js',
    './js/ar-projekce.js',
    './js/grafika.js',
    './js/bez-polohy.js',
    './js/journal.js',
    './js/dmt-volume.js',
    './js/check-distance.js',
    './js/lib/satellite-5.0.0.min.js',
    './js/vytycovani.js',
    './js/protokol-vytyceni.js',
    './js/cil-navigace.js',
    './js/nav-pas.js',
    './js/cela-obrazovka.js',
    './js/historie-aktualizaci.js',
    './js/zpetna-vazba.js',
    './js/zdravi-appky.js',
    './js/chybovy-rozpocet.js',
    './js/prvni-mereni.js',
    './js/sprava-appky.js',
    './js/vlastnik.js',
    './js/vlastnik-plus.js',
    './js/karta-bodu-plus.js',
    './js/satelity.js',
    './js/kalkulacka.js',
    './js/sdilet-soubor.js',
    './js/export.js',
    './js/kompas-check.js',
    './js/zaloha.js',
    './js/auto-zaloha.js',
    './js/undo.js',
    './js/kos.js',
    './js/kvalita-bodu.js',
    './js/zakazky.js',
    './js/zakazka-sablony.js',
    './js/zmenit-zakazku.js',
    './js/co-je-noveho.js',
    './js/pruvodce.js',
    './js/sdileni.js',
    './js/tachymetrie.js',
    './js/predpisy.js',
    './js/gnss-quality.js',
    './js/gps-warn.js',
    './js/gps-trust.js',
    './js/draft-store.js',
    './js/csv-validate.js',
    './js/kml-export.js',
    './js/dxf-export.js',
    './js/vymenne-formaty.js',
    './js/seznam-souradnic.js',
    './js/vfk.js',
    './js/compass-stability.js',
    './js/calib-profiles.js',
    './js/ref-calibration.js',
    './js/sky-obstruction.js',
    './js/cadastre-area.js',
    './js/bodove-pole.js',
    './js/dvoji-mereni.js',
    './js/balicek-zakazky.js',
    './js/ar-fusion.js',
    './js/ar-dosah.js',
    './js/ar-visual-track.js',
    './js/theme-dark.js',
    './js/dmr-terrain.js',
    './js/oprava-bodu.js',
    './js/mezniky.js',
    './js/muj-pozemek.js',
    './js/wmm2025-koef.js',
    './js/zeme-svet.js',
    './js/mapa-styl.js',
    './js/mapa-vektor.js',
    './js/mapa-parcely.js',
    './js/hrany.js',
    './js/prichyceni.js',
    './js/hrana-auto.js',
    './js/hlidac-skoku.js',
    './js/hlidac-okoli.js',
    './js/hledat-misto.js',
    './js/mapa-data.js',
    './js/mapa-teren.js',
    './js/navigace-kapsa.js',
    './js/hodinky.js',
    './js/zdroje-zemi.js',
    './js/foto-body.js',
    './js/terenni-zkouska.js',
    './js/body-sk.js',
    './js/body-svet.js',
    './js/mapa-panel.js',
    './js/mapa-popisky.js',
    './js/parcela.js',
    './js/tools-registry.js',
    './js/licence.js',
    './js/field-tools.js',
    './js/domov.js',
    './js/lazy-tools.js',
    './js/offset-point.js',
    './js/brutal-gps.js',
    './js/gps-campaign.js',
    './js/gps-semafor.js',
    './js/stakeout-line.js',
    './js/stakeout-line-ar.js',
    './js/nastroje-parky.js',
    './js/track-log.js',
    './js/tools-back.js',
    './js/modal-close.js',
    './js/android.js',
    './js/esm/index.mjs',
    './js/lazy-load.js',
    './js/track-ar.js',
    './js/linalg.js',
    './js/ar-intersection.js',
    './js/rajon.js',
    './js/localization-helmert.js',
    './js/utility-networks.js',
    './js/epochy.js',
    './js/epochy-pripominky.js',
    './js/ar-calibrate.js',
    './js/project-import.js',
    './js/geo-overlay.js',
    './js/cadastre-vector.js',
    './js/parcela-klik.js',
    './js/nacrt-na-mapu.js',
    './js/tutorial-pro.js',
    './js/tools-plus.js',
    './js/tools-simple.js',
    './js/jednoduchy-rezim.js',
    './js/hlaseni-provozu.js',
    './js/vlastni-pole.js',
    './js/profily.js',
    './js/pokracovat.js',
    './js/shortcuts.js',
    './js/fullscreen.js',
    './js/view-cycle.js',
    './js/map-tools.js',
    './js/poloha-z-mapy.js',
    './js/app-search.js',
    './js/pdf-protocol.js',
    './js/vylepseni.js',
    './js/welcome-card.js',
    './js/ucty.js',
    './js/ucty-admin-vstup.js',
    './js/ucty-admin.js',
    './js/cloud-sync.js',
    './js/zavady.js',
    './js/brifink.js',
    './js/hlasovky.js',
    './js/slunce.js',
    './js/bezpecnost.js',
    './js/usadit-ar.js',
    './js/tools-hub.js',
    './js/stavovy-pruh.js',
    './js/upozorneni.js',
    './js/filtr-info.js',
    './js/nastroje-ukony.js',
    './js/pro-zamky.js',
    './js/pro-karta.js',
    './js/pro-prehled.js',
    './js/pro-klice.js',
    './js/pro-koupe.js',
    './js/prodej-konzole.js',
    './js/moje-aktivita.js',
    './js/nastaveni-hledani.js',
    './js/nastaveni-poradek.js',
    './js/gesta-zkratky.js',
    './js/kompas-magneticky.js',
    './js/vyska-gps.js',
    './js/offline-sbal.js',
    './js/ucty-privacy.js',
    './js/map-rotate.js',
    './js/karta-bodu.js',
    './js/overeni-bodu.js',
    './js/cuzk-geodata.js',
    './js/ag-store.js',
    './js/oblasti-offline.js',
    './js/uvolnit-misto.js',
    './js/ag-pocty.js',
    './js/duvera.js',
    './js/fronta.js',
    './js/kolize-bodu.js',
    './js/plakat-dne.js',
    './js/prohlidka.js',
    './js/mini-panel.js',
    './js/motivy-teren.js',
    './js/sever-slunce.js',
    './js/foto-protinani.js',
    './js/zaloha-ucet.js',
    './js/pristupnost.js',
    './js/moje-presnost.js',
    './js/nejistota.js',
    './js/novy-bod.js',
    './js/zmerit-presneji.js',
    './js/fotky-export.js',
    './js/nez-odjedes.js',
    './js/nahlasit-bod.js',
    './js/host-zaloha.js',
    './js/presnost-nastroje.js',
    './js/kotva-nabidka.js',
    './js/passkey.js',
    './js/ucty-okna.js',
    './js/pocasi.js',
    './js/hledani-bodu.js',
    './js/zapisnik.js',
    './js/dgps.js',
    './js/mapa-kvality-gps.js',
    './js/pohled-3d.js',
    './css/pohled-3d.css',
    './js/mistopisny-nacrt.js',
    './css/mistopisny-nacrt.css',
    './js/vrstvy.js',
    './js/denik-dne.js',
    './js/kniha-jizd.js',
    './js/postupy.js',
    './js/gnss-forecast.js',
    './js/korekce.js',
    './js/checklist.js',
    './js/ar-resection.js',
    './js/free-station.js',
    './js/orient-point.js',
    './js/ar-calib2.js',
    './js/fov-kalibrace.js',
    './js/ar-metr.js',
    './js/indoor.js',
    './js/obchuzka.js',
    './js/akusticky-dalkomer.js',
    './js/kalibrace-hranou.js',
    './js/korekce-z-mapy.js',
    './js/presne-mereni.js',
    './js/pdr-offset.js',
    './js/vyska-objektu.js',
    './js/job-transfer.js',
    './js/geo-foto.js',
    './js/kde-je.js',
    './js/rocenka.js',
    './js/hidden-points.js',
    './js/vzorce.js',
    './js/esm/presnost.mjs',
    './js/esm/kresba.mjs',
    './data/predpisy.json',
    './data/co-je-noveho.json',
    './data/jazyky.json',
    './data/navody.json',
    './data/egm2008.bin',
    './data/cz-mrizka.bin',
    './data/zeme-hranice.json',
    './data/mapa-dily.json',
    './css/bodove-pole.css',
    './css/dvoji-mereni.css',
    './css/balicek-zakazky.css',
    './css/oblasti-offline.css',
    './css/duvera.css',
    './css/rocenka.css',
    './css/kolize-bodu.css',
    './css/motivy-teren.css',
    './js/lib/qrcode.min.js',
    './js/lib/jsqr.min.js',
    './fonts/inter-var-latin.woff2',
    './fonts/inter-var-latin-ext.woff2',
    './fonts/jetbrains-mono-var-latin.woff2',
    './fonts/jetbrains-mono-var-latin-ext.woff2',
    './fonts/sora-var-latin.woff2',
    './fonts/sora-var-latin-ext.woff2',
    './js/lib/images/layers.png',
    './js/lib/images/layers-2x.png',
    './js/lib/images/marker-icon.png',
    // <<< KONEC GENEROVANEHO SEZNAMU
];

// Vlastni pisma ukladame do FONT_CACHE, aby prezila update kodu (viz vyse).
// POZOR: pisma appky lezi v /fonts/ (variabilni rezy), ne v /css/fonts/. Kdyz se
// tady testovala jen stara cesta, do stabilni FONT_CACHE nespadlo NIC a vsech
// 209 kB pisem se stahovalo znovu pri KAZDEM bumpu SHELL_CACHE — presne to, cemu
// mela FONT_CACHE zabranit. Obe cesty tu nechavame kvuli starym instalacim.
function isFont(url) { return url.includes('/fonts/') || url.endsWith('.woff2'); }
// Pozor na pomlcku: jadro ./data/jazyky.json patri do predcache a ma se s verzi
// obnovovat, do DICT_CACHE smi jen rozsireni data/jazyky-xx.json.
// + data registru zemí (geoid EGM2008 ~740 kB, obrysy zemí ~170 kB; 16. 9. 2026): stejný
// princip — stahují se jednou, s verzí kódu se nemění, nesmí je smazat bump SHELL_CACHE.
function isDict(url) { return isLangData(url) || url.includes('/data/egm2008') || url.includes('/data/zeme-'); }
// Soubory PO JAZYCE (18. 9. 2026): rozšíření slovníku data/jazyky-xx.json a lokalizované kopie
// data/navody-xx.json, predpisy-xx.json, ulohy-xx.json. Mění se s každým vydáním (nové překlady),
// ale v předcache nejsou (stahuje se jen zvolený jazyk) a DICT_CACHE se s verzí nemaže — čistý
// cache-first by tedy cizojazyčnou appku navždy držel na prvním staženém slovníku. Proto
// stale-while-revalidate: odpoví se z cache hned (offline funguje), na pozadí se stáhne čerstvá
// kopie do DICT_CACHE (GitHub Pages vrací 304, když se soubor nezměnil). Projeví se od dalšího startu.
function isLangData(url) { return /\/data\/(jazyky|navody|predpisy|ulohy|co-je-noveho|zpravodaj)-[a-z]{2}\.json/.test(url); }

// Od v461 se zadna knihovna netaha z ciziho serveru (cdn.jsdelivr.net): PDF, cteni fotek i jejich
// data lezi v js/lib a fonts. Kdo by ovladl cizi server, dostal by jinak svuj kod primo do appky.
function isLib(url) { return url.includes('protomaps.github.io/basemaps-assets'); }   // + písma vektorové mapy (glyfy)
// VLASTNÍ KNIHOVNY S VERZÍ V NÁZVU (14. 10. 2026, hlášení z terénu: „nelze načíst js/lib/maplibre-gl-5.24.0.js"):
// MapLibre (~1 MB) a spol. se stahují až při zapnutí vektorové mapy, v předcache nejsou — a běhová větev
// je ukládala do VERZOVANÉ SHELL_CACHE, kterou každá aktualizace smaže. Po aktualizaci bez signálu pak
// vektorová mapa nešla. Verze je v názvu souboru, obsah pod týmž jménem se nemění → stabilní LIB_CACHE.
function isOwnLib(url) { return (url.includes('/js/lib/') && /-\d+\.\d+[\d.]*(\.min)?\.(js|css)(\?|$)/.test(url)) || url.includes('/js/lib/ocr-') || url.includes('/fonts/DejaVuSans-'); }

// Mapove dlazdice (OSM, CUZK WMS) ukladame do TILE_CACHE, aby prezily update kodu.
function isTile(url) {
    return url.includes('tile.openstreetmap.org')
        || url.includes('cuzk.gov.cz/arcgis1')   // ortofoto WMS
        || url.includes('services.cuzk.cz/wms')   // katastr WMS
        || url.includes('services.cuzk.gov.cz/wms')
        // oficialni mistopisne nacrty bodu (karta bodu, 15. 9. 2026) — obrazky od CUZK
        // maji prezit update kodu stejne jako dlazdice, aby nacrt fungoval i bez signalu
        || url.includes('dataz.cuzk.gov.cz/') || url.includes('bodovapole.cuzk.gov.cz/')
        // zdroje po zemích (js/zdroje-zemi.js, 17. 9. 2026): katastr a ortofoto sousedů + Esri
        || url.includes('skgeodesy.sk/') || url.includes('gugik.gov.pl/') || url.includes('geoportal.gov.pl/') || url.includes('bev.gv.at/') || url.includes('wien.gv.at/basemap')
        || url.includes('service.pdok.nl/') || url.includes('data.geopf.fr/') || url.includes('wms.geo.admin.ch/') || url.includes('eprostor.gov.si/') || url.includes('api.vlaanderen.be/')
        || url.includes('lechnerkozpont.hu/') || url.includes('ign.es/wms') || url.includes('server.arcgisonline.com/');
}

// v451 DLAZDICE PRI PROHLIZENI vs. ULOZENE PRO OFFLINE. Co si clovek ulozil tlacitkem, je
// v TILE_CACHE a nemaze se. Dlazdice, ktere se jen mihly pri posouvani mapy, maji vlastni
// mezipamet se stropem: drive se hromadily bez konce, a protoze prohlizec kazdou "nepruhlednou"
// odpoved (server bez CORS) zapocita jako ~7 MB, dokazaly vycerpat misto i pro zapis bodu.
const PROHLIZENE_MAX = 600;
const bezCors = new Set();
async function stahniDlazdici(req) {
    const host = new URL(req.url).host;
    if (!bezCors.has(host)) {
        try { return await fetch(req.url, { mode: 'cors', credentials: 'omit' }); }   // skutecna velikost a viditelny stav
        catch (e) { if (self.navigator && self.navigator.onLine === false) throw e; }
    }
    const r = await fetch(req);
    if (r && r.type === 'opaque') bezCors.add(host);
    return r;
}
let mistoTs = 0, mistoOk = true;
async function jeMisto() {
    if (Date.now() - mistoTs < 60000) return mistoOk;
    mistoTs = Date.now();
    try { const e = await self.navigator.storage.estimate(); mistoOk = !(e && e.quota) || e.quota - e.usage > 200e6; } catch (e) { mistoOk = true; }
    return mistoOk;   // pod 200 MB maji prednost body
}
async function ulozProhlizenou(req, res) {
    try {
        if (!(await jeMisto())) return;
        const c = await caches.open(PROHLIZENE_CACHE);
        await c.put(req, res);
        if (Math.random() < 0.05) {
            const k = await c.keys(), pryc = k.length - PROHLIZENE_MAX;
            if (pryc > 0) await Promise.all(k.slice(0, pryc).map(x => c.delete(x)));
        }
    } catch (e) { /* plno: dlazdice se priste stahne znovu */ }
}

// Predchozi verze shellu (argeodet-shell-v211 pri instalaci v212). Slouzi jako
// ZALOHA pri instalaci: kdyz nejde sit, vezmeme starou kopii souboru misto zadne.
async function previousShellCaches() {
    try {
        const keys = await caches.keys();
        return keys.filter(k => k.indexOf('argeodet-shell-') === 0 && k !== SHELL_CACHE);
    } catch (e) { return []; }
}

// ===== BRZDA VYDANI (12. 9. 2026) ==========================================
// Vlastnik appku vyviji a testuje na svem telefonu, ale lidem venku nesmi kazdy
// push skakat do appky. Nova verze se proto NEINSTALUJE, dokud ji vlastnik v
// konzoli nepusti ostatnim (POST /owner/vydat -> GET /vydano vraci cislo verze).
//   • telefon vlastnika (znacka OWNER_CACHE) dostava vzdy nejnovejsi verzi
//   • prvni instalace (zadna predchozi verze v cache) se nebrzdi — neni co drzet
//   • server nedostupny / brzda nenastavena (verze null) = brana OTEVRENA, jinak
//     by se appka pri vypadku Cloudflare nikdy neaktualizovala
// Kontrola bezi PRED stahovanim souboru: odmitnuta instalace stoji jeden maly
// dotaz, ne 2 MB dat. Prohlizec ji zkusi znovu pri pristi kontrole aktualizace.
const VYDANO_URL = 'https://ar-geodet-api.ar-geodet.workers.dev/vydano';
const SHELL_VERZE = parseInt((SHELL_CACHE.match(/v(\d+)$/) || [])[1], 10) || 0;
async function vydanoProOstatni() {
    try { if (await caches.has(OWNER_CACHE)) return true; } catch (e) { /* bez znacky = bezny telefon */ }
    if (!(await previousShellCaches()).length) return true;
    try {
        const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        const t = ctl ? setTimeout(() => ctl.abort(), 4000) : null;
        const r = await fetch(VYDANO_URL, { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
        if (t) clearTimeout(t);
        if (!r.ok) return true;
        const j = await r.json();
        if (j && j.verze != null && isFinite(j.verze) && SHELL_VERZE > Number(j.verze)) return false;
    } catch (e) { /* offline / vypadek = brana otevrena */ }
    return true;
}

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        if (!(await vydanoProOstatni())) throw new Error('QTRIG v' + SHELL_VERZE + ' ceka, az ji vlastnik pusti ostatnim');
        const cache = await caches.open(SHELL_CACHE);
        const fontCache = await caches.open(FONT_CACHE);
        // POSTUP STAHOVANI PRO APPKU (16. 9. 2026): otevrena stranka (jeste ovladana starym
        // workerem) dostane {agUpdate:{done,total}} po kazdych 8 souborech a na konci —
        // z toho kresli pilulku „Stahuji novou verzi… 42 %" (js/logika.js agUpdPill).
        const total = ASSETS_TO_CACHE.length; let done = 0;
        const hlas = () => { try { if (!self.clients || !self.clients.matchAll) return; self.clients.matchAll({ type: 'window', includeUncontrolled: true })
            .then(cs => cs.forEach(c => { try { c.postMessage({ agUpdate: { done, total } }); } catch (e) { /* nic */ } }))
            .catch(() => { /* nic */ }); } catch (e) { /* nic */ } };
        const krok = () => { done++; if (done % 8 === 0 || done === total) hlas(); };
        // Kazdy soubor zvlast â€” selhani jednoho nesmi zablokovat instalaci (a tim i aktualizaci).
        await Promise.allSettled(ASSETS_TO_CACHE.map(async url => {
            // PISMA: uz je mame z minule verze? Necha se to tak — jsou to ~900 kB, ktere
            // se nemeni, a stahovat je znovu pri kazdem bumpu verze by byla skoda dat.
            const font = isFont(url);
            const target = font ? fontCache : cache;
            if (font && await target.match(url)) { krok(); return; }
            try {
                // 'no-cache', NE 'reload': obe varianty jdou vzdy na server (takze
                // se nikdy nevezme zastarala kopie), ale 'reload' si vynuti PLNE
                // telo u vsech 239 polozek = ~2,3 MB gzip pri KAZDEM vydani, i kdyz
                // se zmenilo par set kB. 'no-cache' posle If-None-Match a na 304
                // vezme telo z HTTP cache — GitHub Pages ETag posila, takze se po
                // drate prenese jen to, co se opravdu zmenilo. To je rozdil pro
                // geodeta, ktery mackne "Aktualizovat" na mobilnich datech u silnice.
                const res = await fetch(new Request(url, { cache: 'no-cache' }));
                if (res && (res.ok || res.type === 'opaque')) await target.put(url, res);
            } catch (e) { /* offline / blokovany CDN â€” preskocit, nevadi */ }
            krok();
        }));
        // skipWaiting az na vyzadani z appky (po souhlasu uzivatele s obnovou)
    })());
});

// Jednorazovy uklid vadnych dlazdic: driv se do TILE_CACHE ulozila i chybova odpoved
// (404/429 od dlazdicoveho serveru) a cache-first ji pak vracel navzdy => v mape zustala
// trvala dira. Mazou se JEN odpovedi se stavem >= 400; opaque (status 0) a 200 zustavaji,
// takze uzivateli nezmizi mapy stazene pro offline.
async function purgeBadTiles() {
    try {
        const cache = await caches.open(TILE_CACHE);
        const reqs = await cache.keys();
        for (const req of reqs) {
            const res = await cache.match(req);
            if (res && res.status >= 400) await cache.delete(req);
        }
    } catch (e) { /* uklid je nepovinny */ }
}

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(key => !KEEP_CACHES.includes(key) && key.indexOf('argeodet-mapa-') !== 0).map(key => caches.delete(key))))
            .then(purgeBadTiles)
            .then(() => self.clients.claim())
    );
});

self.addEventListener('message', e => {
    if (e.data === 'SKIP_WAITING') self.skipWaiting();
    else if (e.data === 'AG_DOPLN') e.waitUntil(doplnChybejici(true));
});

// DOPLNĚNÍ PŘEDCACHE (14. 10. 2026, hlášení z terénu: v411 nenačetla 10 odložených modulů).
// Instalace bere každý soubor zvlášť a výpadek signálu PŘESKOČÍ — to je správně (jinak by se
// aktualizace nedokončila nikdy), jenže aktivace pak smaže starou cache a chybějící soubory
// už nikdo nedoplnil: bez signálu se ty nástroje neotevřely vůbec, a se signálem až po
// náhodném stažení. Teď se chybějící položky dotahují samy — při otevření appky (navigace)
// a když appka hlásí, že je zase online (js/lazy-load.js → zpráva 'AG_DOPLN').
let _doplnTs = 0;
async function doplnChybejici(hned) {
    const ted = Date.now();
    if (!hned && ted - _doplnTs < 10 * 60 * 1000) return;
    _doplnTs = ted;
    try {
        const cache = await caches.open(SHELL_CACHE);
        const fontCache = await caches.open(FONT_CACHE);
        for (const url of ASSETS_TO_CACHE) {
            const target = isFont(url) ? fontCache : cache;
            if (await target.match(url)) continue;
            try {
                const res = await fetch(new Request(url, { cache: 'no-cache' }));
                if (res && (res.ok || res.type === 'opaque')) await target.put(url, res);
            } catch (e) {
                if (self.navigator && self.navigator.onLine === false) return;   // zase bez signálu — příště
            }
        }
    } catch (e) { /* doplnění je nepovinné */ }
}

// PUSH PRO VLASTNIKA (13. 9. 2026): odber zaklada jen konzole vlastnika (cloud/worker.js
// /owner/push), bezni uzivatel zadny push nikdy nedostane — handler je tu ale pro vsechny,
// protoze service worker je jeden. Payload: {t: nadpis, b: text, go: pohled konzole}.
// Klepnuti otevre appku s ?konzole=<pohled>; js/vlastnik.js podle toho konzoli otevre.
self.addEventListener('push', event => {
    let d = {};
    try { d = event.data ? event.data.json() : {}; } catch (e) { d = { t: 'QTRIG', b: event.data ? event.data.text() : '' }; }
    event.waitUntil(self.registration.showNotification(d.t || 'QTRIG', {
        body: d.b || '', tag: 'qtrig-' + (d.go || 'konzole'), renotify: true,
        icon: './icon-192.png', badge: './icon-192.png', data: { go: d.go || '' }
    }));
});
self.addEventListener('notificationclick', event => {
    event.notification.close();
    const go = (event.notification.data && event.notification.data.go) || '';
    const cil = './index.html?konzole=' + encodeURIComponent(go || '1');
    event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
        for (const c of list) {
            if ('focus' in c) { try { c.postMessage({ agKonzole: go || '1' }); } catch (e) {} return c.focus(); }
        }
        return self.clients.openWindow(cil);
    }));
});

self.addEventListener('fetch', event => {
    const url = event.request.url;
    if (url.includes('cuzk.gov.cz/arcgis/rest')) return; // dotazy na bodova pole vzdy ze site
    if (url.includes('celestrak.org')) return; // drahy druzic (TLE) vzdy ze site â€” appka si je cachuje sama v localStorage
    if (url.includes('api.open-meteo.com') || url.includes('geocoding-api.open-meteo.com') || url.includes('api.met.no')
        || url.includes('api.brightsky.dev') || url.includes('api.rainviewer.com') || url.includes('rainviewer.com/v2')
        || url.includes('tilecache.rainviewer.com')) return; // pocasi + srazkovy radar vzdy ze site â€” posledni data si pocasi.js cachuje samo v localStorage
    // FIREMNI CLOUD API (login/config/chat/sync/pos/stats) VZDY ZE SITE.
    // Driv spadalo pod obecnou cache-first vetev pro cizi domeny dole, a protoze
    // js/ucty.js posila GET bez razitka, mely /config i /chat?after=N porad stejnou
    // URL => SW od DRUHEHO dotazu vracel ulozenou odpoved a na sit uz nesel.
    // Dusledek: nova zprava v chatu nedorazila, zmena opravneni ani vzdaleny
    // vypinac modulu se neprojevily a synchronizace bodu zamrzla — az do bumpu
    // SHELL_CACHE. Posledni znamy stav si appka drzi sama v localStorage.
    if (url.includes('.workers.dev')) return;

    // Vlastni kod aplikace (stejny puvod): CACHE-FIRST. Cerstvy kod se k uzivateli
    // dostava JEN pres bump verze SW (install znovu stahne ASSETS_TO_CACHE ->
    // update banner -> SKIP_WAITING -> reload). Driv tu byl stale-while-revalidate
    // na KAZDY soubor: v terenu zbytecne stahoval JS znovu a znovu a per-file
    // revalidace umela namichat nekompatibilni verze (index v141 + logika v140).
    // Vyjimka: NAVIGACE (index.html) zustava SWR jako pojistka, kdyby se pri
    // vydani zapomnel bumpnout SHELL_CACHE.
    // VEKTOROVÁ MAPA (16. 9. 2026): data PMTiles se čtou HTTP Range požadavky — Cache API
    // rozsahy neumí (vrátila by celý soubor nebo špatné bajty), proto jdou vždy mimo SW.
    if (url.includes('.pmtiles')) return;
    if (url.startsWith(self.location.origin)) {
        const isNav = event.request.mode === 'navigate' || url === self.location.origin + '/' || url.endsWith('/index.html');
        if (isNav) {
            try { event.waitUntil(doplnChybejici(false)); } catch (e) { /* nic */ }
            event.respondWith(
                // ignoreSearch: klic cache je cela URL VCETNE query, ale v predcache je
                // jen './index.html' a './'. Zkratky z plochy (manifest.json: Novy bod,
                // Pokracovat) i pozvankovy odkaz ?firma=... proto v cache
                // minuly a offline skoncily jako net::ERR_FAILED — appka se ze zkratky
                // bez signalu VUBEC neotevrela. Obsah index.html je na query nezavisly
                // (parametr ctou az js/shortcuts.js a js/ucty.js z location.search).
                // ⚠ v451: NIC NEOBNOVOVAT NA POZADI. Stranka z mezipameti patri ke stejne verzi
                // kodu. Drive se pri kazdem otevreni stahla cerstva a ulozila ke STAREMU kodu, takze
                // kdo cekal na vydani (brzda), mel od druheho startu novou stranku se starym
                // JavaScriptem. O novou verzi se stara instalace noveho workeru.
                caches.match(event.request, { ignoreSearch: true }).then(cached => {
                    if (cached) return cached;
                    return fetch(event.request).then(response => {
                        if (response && response.ok) {
                            const clone = response.clone();
                            // klic BEZ query, at se v cache nekupi ./index.html?firma=XXXX
                            caches.open(SHELL_CACHE).then(cache => cache.put('./index.html', clone));
                        }
                        return response;
                    });
                })
            );
            return;
        }
        if (isLangData(url)) {
            // Klic BEZ query: soupis zmen (js/co-je-noveho.js) si pridava razitko ?t=,
            // aby sel vzdy cerstvy — s razitkem v klici by se cache plnila kopiemi
            // a offline by nikdy nic nenasel.
            const key = url.split('?')[0];
            event.respondWith(
                caches.match(key).then(cached => {
                    const network = fetch(event.request).then(response => {
                        if (response && response.ok) {
                            const clone = response.clone();
                            caches.open(DICT_CACHE).then(cache => cache.put(key, clone));
                        }
                        return response;
                    }).catch(() => cached);
                    return cached || network;
                })
            );
            return;
        }
        event.respondWith(
            caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
                if (response && response.ok) {
                    const clone = response.clone();
                    // pisma do vlastni (neverzovane) cache, at prezijou update kodu
                    caches.open(isFont(url) ? FONT_CACHE : (isDict(url) ? DICT_CACHE : (isOwnLib(url) ? LIB_CACHE : SHELL_CACHE)))
                        .then(cache => cache.put(event.request, clone));
                }
                return response;
            }))
        );
        return;
    }

    // hledani mist: odpoved plati ted, ne napořád (a adresy, ktere clovek hledal, tu nemaji co lezet)
    if (url.includes('photon.komoot.io') || url.includes('nominatim.openstreetmap.org')) return;
    // dlazdice map; nacrty bodu (dataz, bodovapole) zustavaji natrvalo ve vetvi niz
    if (isTile(url) && !/(dataz|bodovapole)\.cuzk/.test(url)) {
        event.respondWith(caches.match(event.request).then(c => c || stahniDlazdici(event.request).then(r => {
            if (r && (r.ok || r.type === 'opaque')) event.waitUntil(ulozProhlizenou(event.request, r.clone()));
            return r;
        })).catch(() => Response.error()));
        return;
    }

    // Knihovny z CDN, fonty a dlazdice map: NEJDRIV CACHE (rychle, setri data, funguje offline).
    // caches.match() prohledava obe cache, takze najde i offline ulozene dlazdice.
    event.respondWith(
        caches.match(event.request).then(cachedResponse => {
            if (cachedResponse) return cachedResponse;
            return fetch(event.request).then(response => {
                // Ulozit JEN povedenou odpoved. Driv se cachovalo cokoli vcetne 404/429
                // od dlazdicoveho serveru => takova dira v mape uz zustala navzdy,
                // protoze cache-first ji dal vracel misto noveho pokusu.
                const okToCache = response && (response.ok || response.type === 'opaque');
                if (url.startsWith('http') && okToCache) {
                    const targetCache = isTile(url) ? TILE_CACHE
                        : (isFont(url) ? FONT_CACHE
                            : (isLib(url) ? LIB_CACHE : SHELL_CACHE));
                    const responseClone = response.clone();
                    caches.open(targetCache).then(cache => cache.put(event.request, responseClone));
                }
                return response;
            }).catch(() => {});
        })
    );
});
