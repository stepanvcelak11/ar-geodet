# Texty do Google Play — QTRIG

Připraveno k okopírování do Play Console → **Grow → Store presence → Main store listing**.
Limity znaků hlídá `python play/kontrola-textu.py`.

Přepsáno **13. 9. 2026**, aktualizováno **18. 12. 2026** podle appky v436+ (jednoduchý režim, výška
z DMR 5G, celá Evropa, Pro zdarma na žádost). Snímky: `play/cs/screenshots/01…07` (nové, ze živé appky)
nebo starší `play/snimky/` (z iPhonu, s AR pohledem).

---

## Název aplikace (max 30 znaků)

```
QTRIG
```

## Krátký popis (max 80 znaků)

```
Bodové pole v rozšířené realitě. Mapa, katastr, vytyčování i bez signálu.
```

## Dlouhý popis (max 4000 znaků)

```
QTRIG je terénní pomůcka pro geodety. Zvedneš telefon, namíříš ho před sebe a v obraze kamery uvidíš, kde jsou body bodového pole a kam máš jít — bez papírových náčrtů a bez zdlouhavého dohledávání.

VYHLEDÁVÁNÍ BODŮ V TERÉNU
• Body bodového pole vidíš přímo v obraze kamery, se vzdáleností a směrem
• Karta bodu: vzdálenost, azimut, souřadnice S-JTSK, výška Bpv a rádius, ve kterém bod hledat
• Navádění šipkou až k bodu, s trasou kolem plotů a budov

JEDNODUCHÝ REŽIM
• Dvě velká tlačítka: PŘIDAT BOD a NAVIGOVAT K BODU, mapa pod prstem
• Velké písmo a tlačítka i do rukavic; deset oblíbených nástrojů na jedno klepnutí
• Průvodci krok za krokem: změřit vzdálenost, vytyčit body, zpřesnit GPS chůzí po hraně

MAPA A KATASTR, I OFFLINE
• Vlastní vektorová mapa celé Evropy, katastrální hranice a parcelní čísla, ortofoto
• Stažení okolí nebo celého okresu do telefonu pro práci bez signálu

VLASTNÍ BODY A ZAKÁZKY
• Nový bod z průměru GPS, klepnutím do mapy nebo přečtením souřadnic z fotky
• Výška z DMR 5G (±0,3 m) místo GPS z mobilu
• Kódy bodů (obruba, šachta, vpusť…) rovnou do CSV a DXF, body řazené do zakázek
• Automatická záloha do účtu — reset telefonu tě nepřipraví o den práce

MĚŘENÍ A VYTYČOVÁNÍ
• Vytyčování bodů, přímek a lomené osy se staničením a průběžnou odchylkou
• Oměrné míry, plochy, protínání, rajón, volné stanovisko, kalkulačka s postupem výpočtu
• Metr v kameře, libela a srovnání severu podle známých bodů

PŘESNOST NA OČÍCH
• Stav GPS a odhad přesnosti pořád na obrazovce; mapa, kde se dá měřit
• Poznámka: appka je orientační pomůcka, ne měřicí přístroj — přesnost odpovídá GPS a kompasu v telefonu, ne geodetické aparatuře

KDE CO FUNGUJE
• Celá Evropa: mapa (i offline), souřadnice v národním systému 45 zemí, výšky, vlastní body, měření a vytyčování
• Úřední body: Česko, Slovensko, Rakousko, Švýcarsko, Nizozemsko, Francie, Španělsko a tři německé spolkové země
• Katastr: Česko, Slovensko, Polsko, Rakousko, Švýcarsko, Nizozemsko, Francie, Belgie (Vlámsko), Maďarsko, Slovinsko
• Přesná výška terénu: Česko, Švýcarsko, Francie
• V každé zemi appka po prvním spuštění sama ukáže, co tam umí

DO TERÉNU
• Funguje offline, šetří baterii, čitelná na slunci, ovládání jednou rukou, režim levé ruky
• V 9 jazycích: čeština, angličtina, němčina, polština, španělština, italština, francouzština, nizozemština, portugalština
• Pro studenty: cvičné úlohy, poznávačka bodů a vzorce

ZÁKLAD A PRO
• Základ je zdarma napořád: hledání bodů, mapa, katastr, vlastní body, oměrné, vytyčení podle seznamu, kalkulačka a další
• Pro přidává osu, rajón, geo-fotku, sdílené zakázky pro firmu a účty s rolemi
• Pro je zdarma — stačí o něj požádat přímo z appky

DATA A SOUKROMÍ
Body bodového pole a katastr jsou z otevřených dat zeměměřických úřadů (ČÚZK, v cizině jejich tamní obdoby), mapa © přispěvatelé OpenStreetMap. K používání je potřeba účet (jméno a heslo, bez e-mailu). Poloha i obraz kamery se zpracovávají jen v telefonu; na server jdou údaje účtu, anonymní záznamy užívání, hlášení chyb a záloha bodů (jde vypnout). Žádná reklama. Účet jde kdykoli smazat přímo v appce.
```

---

## Poznámky k vydání (max 500 znaků, cs-CZ)

Vkládá se do *Testování / Produkce → Vytvořit vydání → Poznámky k vydání* vedle bloku `<en-US>` z `play/en/listing.md`:

```
<cs-CZ>
• Jednoduchý režim: dvě velká tlačítka, mapa pod prstem, průvodci krok za krokem
• Nový bod si vezme výšku z DMR 5G místo GPS z mobilu
• Souřadnice v národním systému 45 evropských zemí; appka řekne, co která země zveřejňuje
• Appka v 9 jazycích
• Pro je zdarma na žádost přímo z appky
</cs-CZ>
```

## Ostatní pole v Console

**Zásady ochrany soukromí (Privacy policy URL)**
```
https://stepanvcelak11.github.io/ar-geodet/soukromi.html
```

**Kategorie:** Nástroje (Tools) · značky: geodézie, mapy, měření

**Ikona 512×512:** `icon-512.png` (v kořeni repa; ikona Q, od 11. 9. 2026)
**Feature graphic 1024×500:** `play/snimky/feature.png`
**Screenshoty telefonu:** `play/snimky/01-ar.png` … `05-novy-bod.png` (1080×1920, v tomhle pořadí)

> Obrázky vyrábí `python scripts/gen_play_snimky.py` ze **skutečných snímků běžící appky**
> (fotky z iPhonu v kořeni repa, `IMG_*.PNG`, ty se do repa neverzují). Skript ustřihne
> stavový řádek iOS a snímek posadí do rámu 9:16 s nadpisem v písmech appky; logo ve
> feature graphic je přímo `icon.svg`.
>
> **Druhá sada — propagační panely `play/promo/`** (`python scripts/gen_promo.py` z předlohy
> `play/promo.html`): rám s nadpisem, telefon se **skutečným snímkem** (od 13. 9. 2026, dřív
> kreslená scéna), dvě vyzdvižené karty s čísly opsanými ze snímku, výhody, patička.
> Do obchodu jdou obě sady — `play/snimky/` je čistá (jen nadpis + snímek), `play/promo/`
> hutnější (víc textu, karty). Vyber jednu, nemíchat. `play/promo/feature.png` je druhá
> varianta feature graphic (logo + text + odznaky, bez telefonu).
> Starší `play/screenshoty/` a `play/feature-graphic.png` (logo před přejmenováním) jsou zastaralé.
>
> Když se appka překreslí, vyfotit znovu (AR pohled jde jen na telefonu — headless nemá
> kameru) a spustit skript znovu; nadpisy jsou v něm v tabulce `SNIMKY`.

---

## App access (přístup pro recenzenta) — POZOR, tady se to nejčastěji zasekne

⚠⚠ Appka **vyžaduje účet hned při startu** (host byl zrušen 6. 9. 2026). Kontrolor Googlu se
bez přihlašovacích údajů nedostane nikam a vydání se vrátí zamítnuté. Správně:

> **All or some functionality is restricted** → přidej přihlašovací údaje:
>
> - Uživatelské jméno (kód účtu): `SUQP2D36`
> - Heslo: `Geodet-Demo-2026`
> - Instrukce: *Na úvodní obrazovce klepni na „Přihlásit se (mám kód účtu)", zadej kód
>   účtu a heslo. Účet je v tarifu Základ — přesně to, co dostane běžný uživatel.
>   Vyhledávání bodů v kameře vyžaduje polohu v ČR (data ČÚZK); mimo ČR appka ukáže mapu
>   a vlastní body.*

Demo účet byl založen 6. 9. 2026 na ostrém serveru (viz paměť projektu). Před odesláním
k recenzi si **ověř, že se s ním pořád jde přihlásit** (heslo se nedá obnovit — kdyby ne,
založ v appce nový demo účet a údaje tady přepiš).

## Data safety (Zabezpečení dat)

Musí sedět s `soukromi.html` (a anglickou `privacy.html`). ⚠ **17. 10. 2026 aktualizováno:** od 25. 9. 2026
appka zálohuje body do účtu a posílá anonymní statistiku přesnosti telefonů — formulář v Console
je potřeba **upravit** podle tabulky níž (anglické znění v `play/en/listing.md`). Vyplň takhle:

- **Sbíráte nebo sdílíte uživatelská data?** ANO
- **Šifrováno při přenosu:** ANO (HTTPS)
- **Může uživatel požádat o smazání dat:** ANO — **URL pro smazání účtu:**
  ```
  https://stepanvcelak11.github.io/ar-geodet/smazani-uctu.html
  ```
  (appka umožňuje založit účet → Google vyžaduje i cestu ke smazání, v appce je
  Nastavení → Více → O aplikaci → Smazat účet)

Typy dat (vše *shromažďováno*, nic *sdíleno s třetími stranami*, účel vždy
*Funkčnost aplikace* + u záznamů užívání a chyb *Analytika*):

| Skupina | Položka | Povinné? | Poznámka |
|---|---|---|---|
| Osobní údaje | Jméno | povinné | jméno, které si člověk zvolí při založení účtu (nemusí být pravé) |
| Osobní údaje | Jiné info (kontakt) | volitelné | telefon/e-mail, jen když si ho sám vyplní |
| Aktivita v aplikaci | Interakce v aplikaci | povinné | které nástroje se otevřely, kolik bodů přibylo — bez souřadnic |
| Aktivita v aplikaci | Jiný obsah vytvořený uživatelem | volitelné | **záloha bodů, zakázek a nastavení do účtu** (od 25. 9. 2026 automaticky, jde vypnout), zprávy autorovi, hodnocení, body ve firmě při synchronizaci |
| Informace a výkon aplikace | Protokoly chyb | povinné | text chyby, verze appky, druh telefonu |
| Informace a výkon aplikace | Jiné údaje o výkonu aplikace | volitelné | model telefonu + přesnosti z Terénní zkoušky, anonymně, jde vypnout (Moje přesnost) |
| Zařízení nebo jiné ID | ID zařízení | povinné | anonymní identifikátor odvozený z prohlížeče; **denní hlášení provozu** od v427 — náhodný kód zařízení vytvořený appkou + verze, tarif, jazyk, systém a kód účtu jednou denně (jde vypnout v Nastavení → Účet → Soukromí; soukromi.html#hlaseni) |
| Poloha | Přesná poloha | **NE — nesbírá se** | zpracovává se jen v telefonu; do dotazů třetích stran (ČÚZK, mapy, počasí) jde jako parametr, ale server aplikace ji neukládá |

- **Fotografie/kamera:** kamera se používá jen k živému obrazu, snímky se nikam neodesílají → nedeklaruje se
- **Finanční info:** NE (v appce z Playe se nic nekupuje; Pro je zdarma na žádost — rozhodnuto 7. 12. 2026)

## Content rating (Hodnocení obsahu)

Vyplní se dotazníkem IARC: **Nástroj / utilita**, žádné násilí, hazard, drogy,
uživatelský obsah sdílený s cizími lidmi ani nákupy → vyjde **3+ / Everyone**.

## Target audience (Cílová skupina)

- Věková skupina: **18 a více** (pracovní nástroj)
- Appka **necílí na děti**
- Reklamy: **NE**
- Nákupy v aplikaci: **NE** (viz Finanční info výše; kdyby se někdy prodávalo Pro přímo
  v appce z Playe, muselo by to jít přes Google Play Billing — teď se v TWA nákup schovává,
  `js/pro-zamky.js` → `jeTwa()`)
