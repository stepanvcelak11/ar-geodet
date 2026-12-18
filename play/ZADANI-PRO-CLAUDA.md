# Zadání pro Clauda na mém počítači (Warp / Claude Code)

Vlož do relace celý text níž (od čáry). Relace musí běžet na tvém počítači, ve stejné složce
jako rozbalený zip, a musí umět ovládat prohlížeč: rozšíření Claude in Chrome, nebo ovládání
počítače (computer use). Do Google Play Console se přihlas sám, ještě než začneš, včetně ověření
v telefonu.

---

Jsi v rozbalené složce `qtrig-google-play/`. Je v ní všechno, co potřebuji k vydání appky QTRIG
v Google Play česky a anglicky. Aplikace v Play Console už existuje: balíček
`cz.stepanvcelak.argeodet`, interní test s balíčkem ze 13. 9. 2026. V prohlížeči jsem přihlášený do
Google Play Console.

Postupuj podle `SPUSTENI.md` (kroky 1–6) a všechno v Play Console vyplň a nahraj sám:

1. Hlavní záznam v obchodě, čeština: krátký a dlouhý popis z `texty.md`, snímky
   `cs/screenshots/01…07`, feature graphic `cs/feature.png`. První snímek nech AR fotku, pokud
   tam už je.
2. Překlad záznamu, angličtina en-US i en-GB (strojový překlad nezapínat): texty z `en/listing.md`,
   snímky `en/screenshots/01…07`, feature graphic `en/feature.png`.
3. Obsah aplikace: přístup k aplikaci (demo účet, oddíl „App access“ v `en/listing.md`),
   zabezpečení dat (tabulka v `en/listing.md`, včetně denního hlášení provozu), URL zásad
   soukromí a smazání účtu, reklamy NE, nákupy v aplikaci NE, hodnocení obsahu, cílová skupina 18+.
   **Před každým odesláním těchhle prohlášení mi ukaž, co jsi vyplnil, a počkej, až to potvrdím.**
4. Nastavení obchodu: kategorie Nástroje. Země: všechny evropské státy (seznam v `SPUSTENI.md`, krok 5).
5. Uzavřený test: vytvoř nebo otevři stopu, povyš vydání z interního testu, poznámky k vydání
   (`<cs-CZ>` z `texty.md`, `<en-US>` z `en/listing.md`). Jako testery nastav Google skupinu.
   Když ji nemám, řekni mi a pomoz mi ji založit. **Před „Odeslat ke kontrole“ se mě zeptej.**
6. Když Console u balíčku nahlásí příliš nízké cílové API (targetSdk), zastav se a řekni mi.
   Balíček se pak musí vygenerovat znovu v PWABuilderu (návod je v `PUBLIKACE.md`).

Status obchodníka: **nejsem obchodník** (nic neprodávám, Pro je zdarma na žádost).
Na konci mi napiš, co je hotové, co čeká na kontrolu Googlu a co zbývá na mně.
