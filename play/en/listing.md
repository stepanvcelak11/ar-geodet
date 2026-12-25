# QTRIG — English store listing for Google Play

Everything needed to publish QTRIG in English on Google Play. Copy the blocks into
**Play Console → Grow users → Store presence → Main store listing → Manage translations → English**.
Character limits are checked by `python play/kontrola-textu.py` (it checks this file too).

Prepared **17 October 2026**, updated **25 December 2026** for the basic app (v448: start without an account, one-tap points, plot boundaries in Czechia).
The Czech listing is in `play/texty.md`; the overall procedure is in `PUBLIKACE.md`.

---

## How to add English in Play Console (step by step) — written in Czech for you

> Aplikace v Playi je **jedna** (balíček `cz.stepanvcelak.argeodet`). Angličtina se nepřidává jako
> nová appka, ale jako **překlad záznamu v obchodě**. Appka sama se přepne do angličtiny podle jazyka
> telefonu (js/jazyky.js) — nový `.aab` **nahrávat netřeba**.
>
> 1. Play Console → QTRIG → **Růst uživatelů → Prezentace v obchodě → Hlavní záznam v obchodě**.
> 2. Vpravo nahoře **Spravovat překlady → Přidat vlastní překlady** → zaškrtni **angličtina (Spojené
>    státy) – en-US** (doporučuji přidat i **angličtina (Spojené království) – en-GB**; texty jsou stejné).
>    ⚠ Nezapínej „Strojový překlad Google" — přepsal by tvé texty.
> 3. Přepni se nahoře na jazyk **English** a vlož bloky níž: *App name*, *Short description*, *Full description*.
> 4. Grafika pro angličtinu (v téže obrazovce, záložka jazyka English):
>    - **App icon** se nepřekládá (zůstává `icon-512.png`),
>    - **Feature graphic**: `play/en/feature.png` (1024 × 500),
>    - **Phone screenshots**: `play/en/screenshots/01-map.png` … `07-tools.png` (7 snímků, 1080 × 1920, v tomhle pořadí).
>      Snímky dělá `python scripts/gen_play_en.py` ze skutečné appky v angličtině. AR pohled (kamera) headless
>      vyfotit nejde: když na telefonu přepnutém do angličtiny uděláš snímek obrazovky AR a uložíš ho do kořene
>      repa jako `EN_AR.PNG`, skript ho přidá jako první snímek a feature graphic ho použije.
> 5. **Uložit** (dole). Překlad jde do kontroly spolu s dalším odesláním změn (*Přehled publikování → Odeslat změny ke kontrole*).
> 6. **Obsah aplikace (Policy → App content)** je společný pro všechny jazyky. Česká URL tam zůstávají; anglický
>    uživatel se na nich přepne odkazem „English" vpravo nahoře. Pokud chceš, aby tam byla anglická URL, použij
>    ty níž — **obě verze říkají totéž**. Formulář **Zabezpečení dat** musíš ale **aktualizovat** (záloha do účtu
>    a statistika telefonů přibyly 25. 9. 2026, viz oddíl Data safety níž) — jinak hrozí zamítnutí.
> 7. **Země a oblasti** (*Produkční verze → Země / oblasti*): vlastní mapa má data jen pro **Evropu**
>    (všechny evropské státy včetně UK, Turecka a Ukrajiny). Úřední body bodového pole appka umí v CZ, SK, AT,
>    CH, NL, FR, ES a v části Německa (Berlín, Meklenbursko, Bádensko-Württembersko). **Doporučení: vydej jen
>    v evropských zemích.** V USA, Kanadě nebo Austrálii by appka neměla mapu ani body a sbírala by špatná hodnocení.
> 8. **Kontaktní údaje** (*Nastavení obchodu*): e-mail pro uživatele je povinný a zobrazí se v obchodě anglicky
>    i česky — vyplň ho, pokud ještě není.

---

## App name (max 30 characters)

```
QTRIG – survey points in AR
```

## Short description (max 80 characters)

```
Find survey points and saved places in your camera. Maps that work offline.
```

## Full description (max 4000 characters)

```
QTRIG shows survey control points and your own points in the phone camera. Raise the phone, look around and follow the arrow.

POINTS
• Save a point where you stand with one tap, or pick it on the map
• "Measure more accurately": three short measurements spaced apart instead of one random reading
• Point list with notes and photos, coordinate import and export
• Take me there: arrow and distance on the map and in the camera, with a route along paths

OFFICIAL SURVEY POINTS
• Control points on the map and in the camera, with distance and direction
• Point card: coordinates, height and the circle to search in

MAP
• Our own map of the whole of Europe, plus orthophoto and cadastre where the country publishes them
• Map view, camera view, or both at once
• Download an area and keep working without signal

LAND BOUNDARIES (CZECHIA)
• Find a plot by address, by parcel number or by tapping the map
• The app leads you to each corner and draws the boundary in the camera view
• It tells you whether the boundary comes from a digital map or a converted paper one
• Need it exact? The app prepares a request you can send to a surveyor

HONEST ABOUT ACCURACY
A phone usually knows its position to 2–5 metres. QTRIG does not hide that: for every point and boundary you see how large an area to search. The app is a guide, not a surveying instrument. Only a surveyor can set out an exact property boundary.

WHAT WORKS WHERE
• All of Europe: offline map, your own points, coordinates in the national grid of 45 countries (S-JTSK, British National Grid, Lambert-93, RD, LV95, ETRS89 / UTM…)
• Official control points: Czechia, Slovakia, Austria, Switzerland, the Netherlands, France, Spain and three German states
• Cadastre on the map: Czechia, Slovakia, Poland, Austria, Switzerland, the Netherlands, France, Belgium (Flanders), Hungary, Slovenia

FREE, NO ADS, NO ACCOUNT REQUIRED
Start right away without an account. If you create one (a name and a password, no e-mail), your points are backed up and available on another phone. Your location and the camera image are processed only on the phone. The server receives anonymous usage records and error reports and, if you have an account, its data and a backup of your points (backup and usage records can be turned off). You can delete your account at any time in the app.

9 languages: English, Czech, German, Polish, Spanish, Italian, French, Dutch and Portuguese.

Survey points and cadastral data come from the open data of national mapping and cadastral agencies (e.g. ČÚZK in Czechia, BEV in Austria, swisstopo in Switzerland, IGN in France). The map is © OpenStreetMap contributors.
```

---

## Release notes — "What's new" (max 500 characters, language en-US)

Used in *Testing / Production → Create release → Release notes*. The text goes between the tags:

```
<en-US>
• Start without an account
• New point with one tap, and "Measure more accurately" when it matters
• The camera now shows points where they really are
• In Czechia: find your plot by address, walk to its corners, see the boundary in the camera
• More accurate Czech coordinates and heights
• Larger text and buttons
</en-US>
```

(Czech for the same release: block `<cs-CZ>` in `play/texty.md` → Poznámky k vydání.)

---

## Other Console fields (English)

**Privacy policy URL** (one URL for all languages — the Czech one is fine, it links to English;
use this one if you prefer English as the main language):
```
https://qtrig.pages.dev/privacy
```

**Account deletion URL** (Data safety → Delete account URL):
```
https://qtrig.pages.dev/account-deletion
```

**Category:** Tools · **Tags:** Maps, Navigation & GPS tools, Productivity (choose what Console offers)

**Contact e-mail:** your support e-mail (required) · **Website:** `https://qtrig.pages.dev/`

---

## App access (instructions for the reviewer, in English)

The app starts without an account; an account is optional (backup, company). Give the reviewer a demo account anyway:
**App content → App access → All or some functionality is restricted → Add instructions:**

- **Name:** Demo account
- **Username / account code, Password:** only in Play Console, never in this public repository
- **Any other information required to access the app:**

```
On the start screen tap "Start without an account". An account is optional (backup of points): tap "I already have an account" and enter the account code and the password. The app switches to English automatically when the phone language is English. Finding official survey control points in the camera needs a location in a country that publishes them (e.g. Czechia, Austria, Switzerland, France); elsewhere in Europe the app shows the map, cadastre where available and the user's own points. Camera, location and motion permissions are requested when they are first needed.
```

⚠ The old demo account was published here and stays in the repository history: create a new one and delete the old one.

---

## Data safety (answers — same for all languages)

⚠ **Update needed compared with 13 Sept 2026:** since 25 Sept 2026 the app sends an automatic
**backup of points to the account** (on by default, can be turned off) and optional anonymous
**phone accuracy statistics**. Passkeys store only a public key. The table below is current and
matches `privacy.html` / `soukromi.html`.

- Does your app collect or share any of the required user data types? **Yes**
- Is all of the user data collected by your app encrypted in transit? **Yes** (HTTPS)
- Do you provide a way for users to request that their data is deleted? **Yes** →
  `https://qtrig.pages.dev/account-deletion`

All types below are **Collected**, **not Shared**, processed **not ephemerally**.

| Category | Data type | Required / optional | Purpose | Note |
|---|---|---|---|---|
| Personal info | Name | Required | App functionality, Account management | the name chosen at sign-up (need not be real) |
| Personal info | Email address / Phone number | Optional | Developer communications | only if the user fills in a contact |
| App activity | App interactions | Required | Analytics, App functionality | which tools were opened, number of points added — no coordinates |
| App activity | Other user-generated content | Optional | App functionality | **backup of the user's points, jobs and settings** (can be turned off), messages to the author, company point sync |
| App info and performance | Crash logs | Required | Analytics | error text, app version, phone type |
| App info and performance | Other app performance data | Optional | Analytics | phone model + accuracy figures from the Field test, anonymous, can be turned off |
| Device or other IDs | Device or other IDs | Required | Analytics, Fraud prevention, security | anonymous identifier derived from the browser; **daily usage ping** since v427 — a random device code created by the app + app version, plan, language, OS and account code, once a day (can be turned off in Settings → Account → Privacy; privacy.html#hlaseni) |
| Location | Approximate / Precise location | **Not collected** | — | processed only on the phone; sent to third parties (mapping agencies, weather) only as a query parameter, not stored by the app's server |
| Photos and videos | — | **Not collected** | — | camera used for the live view only, nothing uploaded |
| Audio | Voice or sound recordings | **Not collected by the app** | — | voice notes stay on the phone; speech-to-text uses the system's recogniser (Google/Apple), which the user can switch off |
| Financial info | — | **Not collected** | — | nothing is sold inside the Google Play app |

> Judgement call — **point coordinates in the backup**: they are positions of things the user
> measured, i.e. user-created content, not the device's location history, so they are declared as
> *Other user-generated content*. If a reviewer asks, explain exactly that.

## Content rating (IARC questionnaire)

Category **Reference, News, or Educational / Utility**. No violence, sexuality, language, controlled
substances, gambling; users cannot interact or share content with strangers (company sharing is
invite-only); no purchases in the Google Play app → expected rating **3+ / PEGI 3 / Everyone**.

## Target audience and content

- Target age group: **18 and over** (professional tool) · The app is **not** designed for children
- Ads: **No** · In-app purchases: **No** (Pro is free on request; there is no purchase in the Play app)
- News app: No · Government app: No · Health: No · Financial features: No
- **Foreground service / special permissions:** none beyond camera, location and motion requested by the web app

---

## Graphics checklist

| Asset | File | Size |
|---|---|---|
| App icon | `icon-512.png` | 512 × 512 (shared for all languages) |
| Feature graphic | `play/en/feature.png` | 1024 × 500 |
| Phone screenshots | `play/en/screenshots/01-map.png` … `05-tools.png` | 1080 × 1920 |
| (optional) AR screenshot | put `EN_AR.PNG` in the repo root and run `python scripts/gen_play_en.py` | 1080 × 1920 |

The screenshots show the real app in English (own points of a job in central Prague, the QTRIG map),
not drawings — Google rejects listings with misleading screenshots.
