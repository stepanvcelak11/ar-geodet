# Spuštění v Google Play — kontrolní seznam (18. 12. 2026)

Všechno, co je potřeba k tomu, aby šel QTRIG do Google Play česky i anglicky a pak už jen
přibývali testeři. Postupuj odshora. Soubory jsou v repu (na GitHubu: složka `play/`).

**Stav appky:** verze v436. Před přípravou prošla celá sada 85 regresních testů a jádro
výpočtů. Nově přibyla kontrola jednoduchého režimu v cizím jazyce (viz `docs/AUDIT-PLAY-EVROPA-2026-12-01.md`).
Nový `.aab` **nahrávat netřeba**. Appka si nové verze bere z webu sama, balíček je jen obal.
Výjimka je v kroku 6.

---

## 0. Než začneš (5 minut)

- [ ] **Demo účet pro kontrolora Googlu** se pořád přihlásí: na telefonu „Přihlásit (mám kód účtu)“,
      kód `SUQP2D36`, heslo `Geodet-Demo-2026`. Heslo se obnovit nedá. Kdyby nešel, založ nový účet
      a údaje přepiš v kroku 3. (Ze sandboxu se to ověřit nedalo, server tam není dostupný.)
- [ ] Na serveru **nenastavuj `PRODEJ_IBAN`**. Bez něj appka nic neprodává a Pro je jen „na žádost“.
- [ ] **Dobrovolný příspěvek** (volitelné, od v437): v Cloudflare → Workers → `ar-geodet-api` → Settings →
      Variables nastav `PRISPEVEK_IBAN` (IBAN účtu), `PRISPEVEK_UCET` (např. „123456789/0800“) a
      `PRISPEVEK_PRIJEMCE` (jméno příjemce, pro QR v eurech povinné). Kdo má Pro, pak ve **webové** verzi
      v kartě Pro uvidí „Dobrovolně přispět autorovi“ s QR kódem. V aplikaci z Google Play se to neukáže nikdy.
      Bez těchhle proměnných se příspěvek nikde neukazuje.

## 1. Záznam v obchodě — čeština

*Play Console → QTRIG → Růst uživatelů → Prezentace v obchodě → Hlavní záznam v obchodě*

- [ ] **Krátký a dlouhý popis**: bloky z `play/texty.md`. Dlouhý popis je přepsaný: jednoduchý režim,
      výška z DMR 5G, kde co funguje, Pro zdarma. Má 3 096 znaků z 4 000.
- [ ] **Snímky telefonu** (volitelně vyměnit): `play/cs/screenshots/01-map.png … 07-tools.png`
      (7 kusů, 1080 × 1920, nové ze živé appky v436). Starší sada z iPhonu s AR pohledem je v `play/snimky/`.
      Doporučení: první nech AR fotku z `play/snimky/01-ar.png` a za ni dej nové snímky. Pořadí jde v Console přetahovat.
- [ ] **Feature graphic**: `play/cs/feature.png` (nová) nebo dosavadní `play/snimky/feature.png`.
- [ ] Ikona zůstává `icon-512.png`.

## 2. Záznam v obchodě — angličtina

Stejná obrazovka, vpravo nahoře **Spravovat překlady → Přidat vlastní překlady**:
**angličtina (Spojené státy) – en-US** a **angličtina (Spojené království) – en-GB**.
⚠ Nezapínej strojový překlad.

- [ ] **App name, Short description, Full description**: bloky z `play/en/listing.md` (3 630 znaků).
- [ ] **Phone screenshots**: `play/en/screenshots/01-map.png … 07-tools.png` (7 kusů, v tomhle pořadí).
- [ ] **Feature graphic**: `play/en/feature.png`.
- [ ] Totéž pro en-GB (texty i obrázky jsou stejné).

## 3. Obsah aplikace (společný pro všechny jazyky)

*Zásady a programy → Obsah aplikace*

- [ ] **Přístup k aplikaci**: demo účet a anglický návod pro kontrolora, oddíl „App access“ v `play/en/listing.md`.
- [ ] **Zabezpečení dat**: ⚠ **aktualizovat**. Tabulka v `play/en/listing.md` (Data safety) a `play/texty.md`.
      Nově je tam **denní hlášení provozu** (od v427): náhodný kód zařízení, verze, jazyk, systém
      a kód účtu jednou denně, jde vypnout. Patří do řádku „Device or other IDs“. Bez něj hrozí zamítnutí.
- [ ] **URL zásad ochrany soukromí**: `https://stepanvcelak11.github.io/ar-geodet/privacy.html`
      (anglicky; česká `soukromi.html` na ni odkazuje a obráceně).
- [ ] **URL pro smazání účtu**: `https://stepanvcelak11.github.io/ar-geodet/account-deletion.html`
- [ ] **Reklamy**: ne. **Nákupy v aplikaci**: ne. **Finanční funkce**: ne. **Zdraví**: ne. **Zpravodajská appka**: ne. **Vládní appka**: ne.
- [ ] **Hodnocení obsahu (IARC)**: oddíl „Content rating“, očekávaný výsledek 3+ / PEGI 3.
- [ ] **Cílová skupina**: 18+, appka není určená dětem.
- [ ] **Status obchodníka (EU, DSA)**: **nejsem obchodník**. Nic neprodáváš, Pro je zdarma na žádost.

## 4. Nastavení obchodu

- [ ] **Kategorie**: Nástroje (Tools). **Kontaktní e-mail**: povinný, zobrazí se v obchodě.
- [ ] **Web**: `https://stepanvcelak11.github.io/ar-geodet/`

## 5. Země a oblasti

- [ ] Vyber **všechny evropské státy** (EU, Velká Británie, Norsko, Švýcarsko, Island, Lichtenštejnsko,
      západní Balkán, Turecko, Ukrajina, Moldavsko). Mimo Evropu appka nemá mapu ani body. Hodnocení
      z USA nebo Austrálie by bylo špatné.
- [ ] Co kde funguje, říká dlouhý popis (oddíl „Kde co funguje / What works where“) a v appce karta
      „Měříš v zemi“, která se ukáže sama po prvním spuštění v cizí zemi.

## 6. Uzavřený test

*Testování → Uzavřené testování*

- [ ] Vytvoř stopu (nebo otevři existující) a **vytvoř vydání**: buď **povýšíš** vydání z interního
      testu (balíček ze 13. 9. 2026), nebo nahraješ `.aab`.
      ⚠ Když Console u balíčku hlásí **příliš nízké cílové API (targetSdk)**, vygeneruj nový balíček
      v aktuálním **PWABuilderu**: stejný název balíčku `cz.stepanvcelak.argeodet`, stejný podpisový klíč
      (postup v `PUBLIKACE.md`, krok A2). Otisk klíče je už v `assetlinks.json`, nic dalšího se nemění.
- [ ] **Poznámky k vydání**: bloky `<cs-CZ>` z `play/texty.md` a `<en-US>` z `play/en/listing.md`.
- [ ] **Testeři**: nejjednodušší je **Google skupina**. Na groups.google.com založ skupinu
      (např. „QTRIG testeri“, kdo má odkaz, smí se přidat) a její adresu vlož jako seznam testerů.
      Pak už jen posíláš odkaz a lidé se přidávají sami. Druhá možnost je seznam e-mailů.
- [ ] **Odešli ke kontrole** (Přehled publikování → Odeslat změny). Kontrola trvá pár hodin až dní.
- [ ] Po schválení zkopíruj **opt-in odkaz** testu a rozešli ho.

## 7. Testeři — 12 lidí, 14 dní bez přerušení

- [ ] Pozvi **16–18 lidí**, ne přesně 12. Když jich klesne pod 12, okno 14 dní začíná znovu.
- [ ] Texty pozvánky: `play/pozvanka-testeri.md` (CZ) a `play/en/tester-invitation.md` (EN),
      tedy dlouhá, krátká a připomínka po pár dnech.
- [ ] Příspěvky na nábor (Facebook skupiny, LinkedIn, Reddit): `play/propagace/prispevky.md`, oddíl A,
      s obrázkem `play/propagace/{cs,en}/ctverec-4-testeri.png`.
- [ ] Každý tester potřebuje **Android a vlastní Google účet**. iPhone se nepočítá.
- [ ] Za 3–5 dní pošli připomínku (text C v pozvánce).

## 8. Po 14 dnech: žádost o produkci

*Přehled → Žádost o přístup k produkci.* Google se ptá na průběh testu. Koncepty odpovědí
(uprav podle skutečnosti, piš pravdu):

1. **Jak jste testery získal?** — Kolegové z oboru a lidé z geodetických skupin na sociálních sítích
   a LinkedInu; pozvánka s opt-in odkazem, přes Google skupinu.
2. **Jak snadné bylo testery najít?** — (doplň: snadné / středně / obtížné a proč)
3. **Jak testeři appku používali?** — Hledání bodů v kameře, přidávání vlastních bodů, mapa offline,
   jednoduchý režim, vytyčování. (doplň, co ti psali)
4. **Jakou zpětnou vazbu jste dostal a co jste změnil?** — (doplň konkrétně: opravy z verzí během
   testu. Appka se aktualizuje z webu, takže změny jsou průběžně v „Co je nového“ v appce.)
5. **Komu je appka určená?** — Geodetům a zeměměřičům v Evropě, firmám se sdílenými zakázkami
   a studentům geodézie.
6. **V čem je appka užitečná?** — Rychlé dohledání bodů bodového pole v terénu (AR + navigace),
   vytyčení a výpočty bez další techniky, i offline; podpora národních souřadnicových systémů 45 zemí.
7. **Jak jste ověřil, že je appka připravená?** — Uzavřený test 14+ dní, automatické testy každé
   verze (regrese, geodetické výpočty proti referenční knihovně PROJ, 9 jazyků), oprava hlášených chyb.

## 9. Po spuštění

- [ ] Oznámení: `play/propagace/prispevky.md`, oddíl B, s obrázky `ctverec-1/2/3` a `story-1`.
- [ ] Veřejný odkaz: `https://play.google.com/store/apps/details?id=cz.stepanvcelak.argeodet`

---

### Přehled souborů

| Co | Česky | Anglicky |
|---|---|---|
| Texty obchodu, data safety, app access | `play/texty.md` | `play/en/listing.md` |
| Snímky 1080 × 1920 (7) | `play/cs/screenshots/` | `play/en/screenshots/` |
| Feature graphic 1024 × 500 | `play/cs/feature.png` | `play/en/feature.png` |
| Pozvánka testerům | `play/pozvanka-testeri.md` | `play/en/tester-invitation.md` |
| Příspěvky na sítě | `play/propagace/prispevky.md` | (tamtéž, EN část) |
| Obrázky na sítě | `play/propagace/cs/` | `play/propagace/en/` |

Znovu vyrobit: `python scripts/gen_play_en.py cs`, `python scripts/gen_play_en.py en`,
`python scripts/gen_propagace.py`. Limity znaků hlídá `python play/kontrola-textu.py`.
