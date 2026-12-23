// ===== QTRIG — KRESBA Z KÓDŮ, GSI a PRŮSEČÍK (ES modul, čistá logika) =========
// (23. 12. 2026, v443 — technický refaktor podle návrhu 8: čistá logika do js/esm/)
//
// Bez DOM a bez globálů appky: všechno, co potřebuje svět kolem (souřadnice bodu,
// kódovník), dostane jako parametr. Díky tomu se testuje přímo v Node
// (scripts/test_esm.mjs) a stejný výpočet sdílejí dva klasické skripty:
//   • js/vymenne-formaty.js — linie z kódů do DXF / LandXML / protokolu, slova GSI-16,
//   • js/hledani-bodu.js    — průsečík dvou kružnic z oměrných měr.
// Do appky ho dostane můstek js/esm/index.mjs jako window.AGEsm.kresba.
// ================================================================================

/** Bodové kódy, které bez přípony /Z /K /U linii netvoří. */
export const BODOVE_KODY = Object.freeze(['šachta', 'vpusť', 'sloup', 'strom', 'roh budovy', 'hydrant', 'kanál', 'poklop', 'znak', 'bod']);

/** „plot/K" → { zaklad: 'plot', pripona: 'K' }; bez přípony pripona = ''. */
export function rozeberKod(kod) {
    const s = String(kod == null ? '' : kod).trim(), m = /\/([ZKUzku])$/.exec(s);
    return { zaklad: (m ? s.slice(0, m.index) : s).trim(), pripona: m ? m[1].toUpperCase() : '' };
}

/** Výchozí rozhodnutí, jestli je kód bodový; kódovník (druh „bod" / „linie") má přednost. */
export function jeBodovyKod(zaklad, kodovnik = []) {
    const z = String(zaklad || '').toLowerCase();
    for (const k of kodovnik || []) {
        if (String(k && k.kod).toLowerCase() !== z) continue;
        const d = String(k.druh || '');
        if (/lin|čár|car|hran|plot|obrys/i.test(d)) return false;
        if (/bod/i.test(d)) return true;
    }
    return BODOVE_KODY.includes(z);
}

/** Délka lomené čáry a (u uzavřené, aspoň 3 vrcholy) plocha v rovině; body {e, n}. */
export function delkaPlocha(c, uzavrena = false) {
    let d = 0, a = 0;
    for (let i = 1; i < c.length; i++) d += Math.hypot(c[i].e - c[i - 1].e, c[i].n - c[i - 1].n);
    const uz = uzavrena && c.length >= 3;
    if (uz) {
        d += Math.hypot(c[0].e - c[c.length - 1].e, c[0].n - c[c.length - 1].n);
        for (let j = 0; j < c.length; j++) { const p1 = c[j], p2 = c[(j + 1) % c.length]; a += p1.e * p2.n - p2.e * p1.n; }
        a = Math.abs(a) / 2;
    }
    return { delka: d, plocha: uz ? a : null };
}

/**
 * Linie z kódů. Body v POŘADÍ MĚŘENÍ; stejný kód = jedna linie, /Z začne novou,
 * /K ukončí, /U ukončí a uzavře. Bodové kódy bez přípony linii netvoří.
 * @param body      [{ kod, ... }]
 * @param moznosti  { jeBodovy(zaklad) → bool, souradnice(bod) → {e, n} | null }
 * @returns [{ kod, body: [...], uzavrena, delka, plocha }] — jen linie se 2+ body
 */
export function linieZKodu(body, moznosti = {}) {
    const jeBodovy = moznosti.jeBodovy || ((z) => jeBodovyKod(z));
    const souradnice = moznosti.souradnice || (() => null);
    const otevrene = new Map(), hotove = [];
    const uzavri = (k) => { const l = otevrene.get(k); if (l) { if (l.body.length >= 2) hotove.push(l); otevrene.delete(k); } };
    for (const p of body || []) {
        if (!p || p.kod == null || String(p.kod).trim() === '') continue;
        const r = rozeberKod(p.kod);
        if (!r.zaklad) continue;
        const k = r.zaklad.toLowerCase();
        if (!r.pripona && jeBodovy(r.zaklad)) continue;
        if (r.pripona === 'Z') uzavri(k);
        if (!otevrene.has(k)) otevrene.set(k, { kod: r.zaklad, body: [], uzavrena: false });
        const l = otevrene.get(k);
        l.body.push(p);
        if (r.pripona === 'K') uzavri(k);
        else if (r.pripona === 'U') { l.uzavrena = l.body.length >= 3; uzavri(k); }
    }
    [...otevrene.keys()].forEach(uzavri);
    for (const l of hotove) Object.assign(l, delkaPlocha(l.body.map(souradnice).filter(Boolean), l.uzavrena));
    return hotove;
}

/**
 * Jedno slovo Leica GSI-16: WI (2) + info (4) + znaménko + 16 znaků dat (24 znaků
 * i s mezerou na konci). Číslo = metry → mm (jednotka „0" v info), text = zarovnaný
 * doprava nulami, bez diakritiky a mezer.
 */
export function gsiSlovo(wi, info4, hodnota) {
    let s, znam = '+';
    if (typeof hodnota === 'number') { znam = hodnota < 0 ? '-' : '+'; s = String(Math.round(Math.abs(hodnota) * 1000)); }
    else s = String(hodnota == null ? '' : hodnota).replace(/\s+/g, '_').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x21-\x7e]/g, '_');
    if (s.length > 16) s = s.slice(-16);
    return String(wi) + String(info4) + znam + s.padStart(16, '0') + ' ';
}

/**
 * Průsečík kružnic se středy A, B {x, y} a poloměry ra, rb (rovina, metry).
 * { r: [0–2 bodů], d: vzdálenost středů, duvod?: 'stejne' | 'daleko' | 'uvnitr' }
 * Tolerance 5 cm, ať se kružnice „na dotyk" s mírami na centimetry neminou.
 */
export function prusecikKruznic(A, ra, B, rb) {
    const dx = B.x - A.x, dy = B.y - A.y, d = Math.sqrt(dx * dx + dy * dy);
    if (!(d > 0.01)) return { r: [], d, duvod: 'stejne' };
    if (d > ra + rb + 0.05) return { r: [], d, duvod: 'daleko' };
    if (d < Math.abs(ra - rb) - 0.05) return { r: [], d, duvod: 'uvnitr' };
    const a = (ra * ra - rb * rb + d * d) / (2 * d), h2 = ra * ra - a * a, h = h2 > 0 ? Math.sqrt(h2) : 0;
    const mx = A.x + a * dx / d, my = A.y + a * dy / d;
    if (h < 0.005) return { r: [{ x: mx, y: my }], d };
    return { r: [{ x: mx + h * dy / d, y: my - h * dx / d }, { x: mx - h * dy / d, y: my + h * dx / d }], d };
}
