# Audit před vydáním na Google Play v Evropě (1. 12. 2026, v433)

Zadání: „projdi celou aplikaci a zkontroluj, zda vše funguje — jazyky, všechny nástroje a funkce,
mapa po celé Evropě, výpočty na pozadí".

## Jak se kontrolovalo

| Oblast | Jak | Výsledek |
|---|---|---|
| Regresní testy | všech 90 sad (CI seznam + pár mimo CI), Playwright | 86 prošlo; 4 neprošly jen kvůli sandboxu (CDN pro axe/pdf.js blokované, 2× časování při souběhu) — v CI zelené |
| Výpočty (jádro) | `scripts/run_js_tests.py` (V8) | 75/75 (přidány 4 nové případy) |
| Převody souřadnic | 92 míst ve 45 zemích, appka vs. PROJ 9.8 se sítěmi (OSTN15, RDNAPTRANS, CHENyx06, HD72, BEV, JTSK03, EGM2008) | po opravách vše do 0,5 m kromě Británie (1,8 m, viz níže) |
| Geoid / výšky | EGM2008 v appce vs. PROJ `us_nga_egm08_25` | do 9 cm všude, i na ostrovech |
| Určení země | 89 míst: pobřeží, ostrovy, hraniční města | opraveno pobřeží; hranice se setrvačností |
| Mapa | hlavičky všech 77 souborů PMTiles ve vydání `mapa-data` | celá Evropa do zoomu 15 vč. Kanár, Azor, Madeiry, Svalbardu |
| Jazyky | 8 jazyků, každý ve „své" zemi (en Londýn, de Berlín, pl Varšava, es Madrid, it Řím, fr Paříž, nl Amsterdam, pt Lisabon): hlavní okna + každý nástroj z panelu Nástroje (≈ 60), hledá se čeština a chyby stránky | bez chyb stránky; jediný zbytek češtiny (fr „ŘLP") opraven |
| Data překladů | slovník, návody, předpisy, úlohy, co je nového × 8 jazyků | úplné (1 397 + 9 329 hesel na jazyk) |

## Opraveno ve v433

1. **Rumunsko (Stereo 70) o 38 m vedle.** EPSG udává rotace Helmertovy transformace v konvenci
   *coordinate frame*, proj4 `+towgs84` čeká *position vector* → znaménka rotací obrácená. Test měl
   toleranci 40 m s mylným komentářem, že „PROJ bere jinou sadu" — referenční hodnota v testu byla
   přitom správná. Teď 0,00 m.
2. **Země na pobřeží.** Zjednodušené obrysy (~1 km) minou pobřežní města; rozhodoval pak nejmenší
   bbox → Split a Dubrovník = Bosna, Istanbul = Řecko (= špatný souřadnicový systém). Teď nejbližší
   obrys do 40 km.
3. **Hraniční města** (Český Těšín, Görlitz, Komárno…): setrvačnost — kdo byl v zemi X a je do 2,5 km
   od jejího obrysu, zůstává v X. Výjimka: enklávy (Baarle-Hertog) → ruční volba země.
4. **Severní Irsko** dostávalo britskou síť (OSGB) — správně je irské ITM (EPSG 2157).
5. **Madeira a Azory** dostávaly pevninský PT-TM06 — teď UTM (28N, 25/26N).
6. **Geoid na ostrovech** mimo evropský výřez (Kanáry, Madeira, Azory, západ Islandu, Svalbard) šel
   z hrubé 1° světové mřížky — výška až 2,5 m vedle. Doplněny 5' bloky do `data/egm2008.bin`
   (+78 kB), generátor `scripts/gen_zeme_data.py` je zná (`DALSI`).
7. **Mapa na Azorech / Svalbardu „jinde na světě"** sahala po `svet.pmtiles`, který ve vydání není →
   prázdná mapa. Teď se vezme soubor mateřské země.
8. **Hlášky serveru česky.** 80 chybových hlášek workeru (špatné heslo, zamčený účet, Pro, záloha,
   firma…) nebylo ve slovníku → cizinec viděl češtinu. Doplněny do `data/jazyky.json` (8 jazyků);
   DOM překladač je přeloží sám.
9. **„PL-2000 pásmo 7"** — české slovo v názvu systému ve všech jazycích → „PL-2000 strefa 7".
10. **Dronové zóny** otevíraly všude českou mapu ŘLP (DronView). Mimo ČR teď appka poradí, ať se
    hledá mapa UAS zón tamního úřadu (odkazy na cizí mapy se z auditu ověřit nedaly).

Hlídá: `scripts/test_evropa.py` (11 kontrol, v CI) + nové případy v `tests/cases-zeme.js`.

## Zbývá — rozhodnutí nebo práce mimo kód

### ⚠ 1. Platba za Pro v aplikaci z Google Play (nejdůležitější)
Pro (digitální funkce appky) se kupuje **QR platbou převodem na účet**. Pravidla Google Play
(Payments policy) chtějí u digitálního obsahu v appce z Playe **Google Play Billing**; v EHP jde i
alternativní fakturace / externí nabídky, ale jen po přihlášení do programu Googlu (a s poplatkem).
Placení převodem uvnitř appky z Playe hrozí zamítnutím nebo stažením. Možnosti:
- a) v TWA z Playe tlačítko Koupit skrýt (Pro jen přes web), nebo
- b) Play Billing přes Digital Goods API (PWABuilder to u TWA umí), nebo
- c) přihlásit se do EEA programu alternativní fakturace / external offers.

Navíc je platba **jen v Kč a jen českým QR (SPAYD)** — banky v DE/AT/NL/… ho nečtou (tam je běžný
EPC QR / GiroCode, na Slovensku PAY by square). Pro cizince je koupě dnes prakticky nepoužitelná.

### 2. Status obchodníka (DSA) v Play Console
Od 2025 musí vývojáři v EU v Play Console vyplnit, zda jsou **obchodník** (trader). Kdo prodává
(Pro), je obchodník → adresa, telefon a e-mail se ukážou veřejně u aplikace. Bez vyplnění Google
appku uživatelům v EU nezobrazí.

### 3. Obchodní podmínky jen česky
`podminky.html` je jen v češtině; zásady soukromí a smazání účtu mají anglickou verzi. Pro prodej
spotřebitelům v EU dát podmínky aspoň anglicky.

### 4. Británie 1,8 m
Převod do British National Grid jde přes Helmerta (`+towgs84`), oficiální je síť **OSTN15** — rozdíl
až ~1,9 m (pod přesností GPS telefonu ±3 m, ale pro britského geodeta znatelný). proj4 v appce NTv2
umí; zkouška prořídlé sítě ukázala skoky u pobřeží, takže by šlo o plný soubor (~7 MB, jen pro GB,
na vyžádání). Doporučeno jako další krok, ne blokující.

### 5. Co se ze sandboxu ověřit nedalo
- Živá dostupnost GitHub Pages (assetlinks, soukromí) a workeru `/mapa/` — proxy je blokuje. Soubory
  map ověřeny přímo ve vydání GitHubu (77/77, čtení po kouskách funguje).
- Cílové API Androidu v `.aab` (Play chce aktuální targetSdk) — balíček z PWABuilderu je mimo repo;
  při dalším nahrání vygenerovat nový v aktuálním PWABuilderu.
- Katastr/ortofoto služby cizích států (WMS) — síť sandboxu je blokuje.

## Rozhodnutí vlastníka (7. 12. 2026)

| Bod | Rozhodnutí | Stav |
|---|---|---|
| 1 Platba za Pro | **Pro zdarma pro všechny na žádost**, placení se teď neřeší | Hotovo: karta Pro bez „od roku 2027 za předplatné"; koupě se ukáže jen s `PRODEJ_IBAN` na serveru a v appce z Playe nikdy (`jeTwa`) — **na serveru `PRODEJ_IBAN` nenastavovat** |
| 2 Status obchodníka | odpadá s bodem 1 (nic se neprodává) | v Play Console vyplnit „nejsem obchodník" |
| 3 Měna / QR | odpadá s bodem 1 | — |
| 4 Podmínky anglicky | odpadá s bodem 1 | — |
| 5 OSTN15 (Británie) | zatím ne | odchylka 1,8 m zůstává |
| 6 Země | **vydat v celé Evropě s oznámením, co kde funguje** | Hotovo: karta „Měříš v zemi" (sama po startu v cizině, i v Nastavení → Země měření) má nově i řádek Výška terénu; oddíl „Kde co funguje" v dlouhém popisu Play (cs i en) |
| 7 Nový balíček z PWABuilderu | bez odpovědi | na vlastníkovi při dalším nahrání |
