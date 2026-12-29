# Texty do Google Play — QTRIG

Připraveno k okopírování do Play Console → **Grow → Store presence → Main store listing**.
Limity znaků hlídá `python play/kontrola-textu.py`.

Přepsáno **13. 9. 2026**, aktualizováno **25. 12. 2026** podle základní verze appky (v448: Můj pozemek, hranice
v kameře, bez povinného účtu). Text slibuje jen to, co člověk v základní verzi opravdu najde. Snímky: `play/cs/screenshots/01…07` (nové, ze živé appky)
nebo starší `play/snimky/` (z iPhonu, s AR pohledem).

---

## Název aplikace (max 30 znaků)

```
QTRIG
```

## Krátký popis (max 80 znaků)

```
Hranice pozemku a geodetické body v kameře telefonu. Mapa, katastr, offline.
```

## Dlouhý popis (max 4000 znaků)

```
QTRIG ti ukáže v kameře telefonu, kudy vede hranice pozemku a kde jsou geodetické body. Zvedneš telefon, podíváš se kolem sebe a jdeš podle šipky.

MŮJ POZEMEK
• Najdi ho podle adresy, čísla parcely nebo klepnutím do mapy
• Appka tě dovede na každý roh a ukáže hranici přímo v obraze kamery
• U hranice stojí, jestli je z digitální mapy, nebo z přepočtené papírové
• Potřebuješ to přesně? Appka připraví zadání pro geodeta (vše v Česku)

BODY
• Nový bod jedním klepnutím tam, kde stojíš, nebo z mapy
• „Změřit přesněji“: tři krátká měření s odstupem místo jednoho náhodného
• Seznam bodů, popis a fotka u bodu, vložení a export souřadnic
• Doveď mě: šipka a vzdálenost v mapě i v kameře, s trasou po cestách

GEODETICKÉ BODY
• Úřední body bodového pole v mapě i v kameře, se vzdáleností a směrem
• Karta bodu: souřadnice, výška a v jakém okruhu bod hledat

MAPA
• Vlastní mapa celé Evropy, ortofoto a katastr s čísly parcel
• Pohled na mapu, do kamery, nebo obojí naráz
• Oblast si stáhneš do telefonu a appka funguje i bez signálu

PŘESNOST NAROVINU
Telefon určí polohu obvykle na 2 až 5 metrů. QTRIG to nezakrývá: u bodu i hranice vidíš, jak velký kruh máš prohledat. Appka je pomůcka na orientaci, ne měřicí přístroj. Přesnou hranici pozemku vytyčí jen geodet.
Převody do S-JTSK a výšky Bpv počítá s mřížkami ČÚZK.

KDE CO FUNGUJE
• Celá Evropa: mapa i bez signálu, vlastní body, souřadnice v národním systému 45 zemí
• Úřední body: Česko, Slovensko, Rakousko, Švýcarsko, Nizozemsko, Francie, Španělsko a tři německé spolkové země
• Katastr v mapě: Česko, Slovensko, Polsko, Rakousko, Švýcarsko, Nizozemsko, Francie, Belgie (Vlámsko), Maďarsko, Slovinsko

ZDARMA, BEZ REKLAM A BEZ POVINNÉHO ÚČTU
Začneš hned, účet není potřeba. Když si ho založíš (jméno a heslo, bez e-mailu), body se zálohují a najdeš je i v jiném telefonu. Poloha i obraz kamery se zpracovávají jen v telefonu. Na server jdou anonymní záznamy užívání a hlášení chyb, a když máš účet, i jeho údaje a záloha bodů (záloha i záznamy užívání jdou vypnout). Účet smažeš kdykoli přímo v appce.

9 jazyků: čeština, angličtina, němčina, polština, španělština, italština, francouzština, nizozemština, portugalština.

Úřední body a katastr jsou z otevřených dat zeměměřických úřadů (ČÚZK, v cizině jejich tamní obdoby), mapa © přispěvatelé OpenStreetMap.
```

---

## Poznámky k vydání (max 500 znaků, cs-CZ)

Vkládá se do *Testování / Produkce → Vytvořit vydání → Poznámky k vydání* vedle bloku `<en-US>` z `play/en/listing.md`:

```
<cs-CZ>
• Můj pozemek: najdi ho podle adresy nebo parcely, appka tě dovede na roh
• Hranice v kameře jedním klepnutím
• Nový bod jedním klepnutím a „Změřit přesněji“
• Bez účtu: appku zkusíš hned
• Kamera ukazuje body tam, kde opravdu jsou; přesnější převod do S-JTSK
• Větší písmo a tlačítka
</cs-CZ>
```

## Ostatní pole v Console

**Zásady ochrany soukromí (Privacy policy URL)**
```
https://qtrig.pages.dev/soukromi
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

## App access (přístup pro recenzenta)

Od v448 jde appka spustit **bez účtu** (první tlačítko „Začít bez účtu“), kontrolor se tedy dovnitř
dostane sám. Účet je potřeba jen na zálohu bodů a firmu, proto mu přesto dej demo účet:

> **All or some functionality is restricted** → přidej přihlašovací údaje:
>
> - Uživatelské jméno (kód účtu) a heslo: **jen v Play Console, do repa je nepiš** (repo je veřejné)
> - Instrukce: *Na úvodní obrazovce klepni na „Začít bez účtu“. Účet je nepovinný (záloha bodů):
>   „Přihlásit se“ a zadej kód a heslo. Úřední body v kameře vyžadují polohu v zemi, která je
>   zveřejňuje (např. Česko); jinde appka ukáže mapu a vlastní body.*

⚠ Starý demo účet měl kód i heslo tady v souboru a zůstaly v historii repa. **Založ nový**, údaje vlož jen
do Play Console a starý účet v appce smaž (heslo se nedá obnovit, ulož si ho).

## Data safety (Zabezpečení dat)

Musí sedět s `soukromi.html` (a anglickou `privacy.html`). ⚠ **17. 10. 2026 aktualizováno:** od 25. 9. 2026
appka zálohuje body do účtu a posílá anonymní statistiku přesnosti telefonů — formulář v Console
je potřeba **upravit** podle tabulky níž (anglické znění v `play/en/listing.md`). Vyplň takhle:

- **Sbíráte nebo sdílíte uživatelská data?** ANO
- **Šifrováno při přenosu:** ANO (HTTPS)
- **Může uživatel požádat o smazání dat:** ANO — **URL pro smazání účtu:**
  ```
  https://qtrig.pages.dev/smazani-uctu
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
| Aktivita v aplikaci | Jiný obsah vytvořený uživatelem | volitelné | **záloha bodů, zakázek a nastavení do účtu** (od 25. 9. 2026 automaticky, jde vypnout), zprávy autorovi, hodnocení, body ve firmě při synchronizaci, od v450 bod, ke kterému se jde, když si člověk spáruje hodinky Garmin (po ukončení se smaže) |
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
