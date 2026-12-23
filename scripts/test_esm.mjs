// ===== QTRIG — TESTY ES MODULŮ (js/esm/*.mjs) PŘÍMO V NODE =====================
// (6. 10. 2026, hodnocení — návrh 8). ES moduly appky jsou čistá logika bez DOM,
// takže se dají testovat bez prohlížeče: `node --test scripts/test_esm.mjs`.
// Běží v CI (release-check.yml). Prohlížečové testy (test_nejistota.py,
// test_presnost_nastroje.py, test_kotva_nabidka.py) pak ověřují, že je appka
// přes můstek js/esm/index.mjs opravdu používá.
// ================================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as P from '../js/esm/presnost.mjs';
import * as K from '../js/esm/kresba.mjs';
import { readdirSync } from 'node:fs';

const blizko = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

test('sigmaKompasu: srovnaný sever ±1° jen 30 min, pak rozptyl (1–15°), jinak ±5°', () => {
    const ted = 1e12;
    assert.deepEqual(P.sigmaKompasu({ kalibraceTs: ted - 60e3, rozptyl: 9, ted }), { kompas: 1, zdroj: 'kalibrace' });
    assert.deepEqual(P.sigmaKompasu({ kalibraceTs: ted - 31 * 60e3, rozptyl: 9, ted }), { kompas: 9, zdroj: 'rozptyl' });
    assert.equal(P.sigmaKompasu({ rozptyl: 0.2, ted }).kompas, 1);
    assert.equal(P.sigmaKompasu({ rozptyl: 40, ted }).kompas, 15);
    assert.deepEqual(P.sigmaKompasu({ ted }), { kompas: 5, zdroj: 'vychozi' });
});

test('sigmaBodu: zákon hromadění chyb, v mapě bez kompasu', () => {
    const s = P.sigmaBodu({ gps: 4, kompas: 5, d: 30 });
    blizko(s.napric, 30 * Math.sin(5 * Math.PI / 180));
    blizko(s.bod, Math.hypot(4, 30 * Math.sin(5 * Math.PI / 180)));
    assert.equal(P.sigmaBodu({ gps: 4, kompas: 5, d: 30, sKompasem: false }).bod, 4);
    assert.equal(P.sigmaBodu({ gps: 3, kompas: 5, d: -10 }).bod, 3);   // záporná vzdálenost = 0
});

test('posunOMetry: 10 m na sever / východ', () => {
    const lat = 50.0755, lng = 14.4378;
    const s = P.posunOMetry(lat, lng, 10, 0), v = P.posunOMetry(lat, lng, 10, 90);
    blizko((s.lat - lat) * 111320, 10, 1e-6); blizko(s.lng, lng, 1e-12);
    blizko((v.lng - lng) * 111320 * Math.cos(lat * Math.PI / 180), 10, 1e-6); blizko(v.lat, lat, 1e-12);
});

test('telefonStaci: true/false, null když není co porovnat', () => {
    assert.equal(P.telefonStaci(0.1, 4), false);
    assert.equal(P.telefonStaci(1, 0.5), true);
    assert.equal(P.telefonStaci(1, 1), true);
    assert.equal(P.telefonStaci(null, 4), null);
    assert.equal(P.telefonStaci(1, null), null);
});

test('dosahKotvy: 1,5 × přesnost, mezi 3 a 10 m', () => {
    assert.equal(P.dosahKotvy(1), 3);
    assert.equal(P.dosahKotvy(4), 6);
    assert.equal(P.dosahKotvy(20), 10);
});

test('můstek js/esm/index.mjs vystaví všechny moduly jako window.AGEsm', async () => {
    globalThis.window = {}; globalThis.document = { dispatchEvent() {} };
    globalThis.CustomEvent = class { constructor(t) { this.type = t; } };
    await import('../js/esm/index.mjs');
    assert.ok(Object.isFrozen(window.AGEsm));
    assert.equal(window.AGEsm.presnost.sigmaBodu, P.sigmaBodu);
    // každý modul z js/esm (kromě můstku) je v můstku naimportovaný
    const most = readFileSync(new URL('../js/esm/index.mjs', import.meta.url), 'utf8');
    assert.match(most, /from '\.\/presnost\.mjs'/);
    assert.equal(window.AGEsm.kresba.linieZKodu, K.linieZKodu);
    for (const f of readdirSync(new URL('../js/esm/', import.meta.url)).filter((x) => x.endsWith('.mjs') && x !== 'index.mjs')) {
        assert.ok(most.includes(`from './${f}'`), `můstek neimportuje js/esm/${f}`);
    }
});

// ---- js/esm/kresba.mjs (v443) ----------------------------------------------------
const bod = (name, kod, e, n) => ({ name, kod, e, n });
const xy = (p) => ({ e: p.e, n: p.n });

test('rozeberKod: přípony /Z /K /U (i malými), bez přípony prázdná', () => {
    assert.deepEqual(K.rozeberKod('plot/K'), { zaklad: 'plot', pripona: 'K' });
    assert.deepEqual(K.rozeberKod(' roh budovy/u '), { zaklad: 'roh budovy', pripona: 'U' });
    assert.deepEqual(K.rozeberKod('obruba'), { zaklad: 'obruba', pripona: '' });
    assert.deepEqual(K.rozeberKod(null), { zaklad: '', pripona: '' });
});

test('jeBodovyKod: výchozí bodové kódy, kódovník má přednost', () => {
    assert.equal(K.jeBodovyKod('Šachta'.toLowerCase()), true);
    assert.equal(K.jeBodovyKod('plot'), false);
    assert.equal(K.jeBodovyKod('sloup', [{ kod: 'sloup', druh: 'linie' }]), false);
    assert.equal(K.jeBodovyKod('XY1', [{ kod: 'xy1', druh: 'bod' }]), true);
});

test('linieZKodu: pořadí měření, /K ukončí, /Z začne novou, bodové kódy ne', () => {
    const B = [bod('1', 'plot', 0, 0), bod('2', 'obruba', 0, 9), bod('3', 'plot', 3, 4), bod('4', 'plot/K', 6, 8),
        bod('5', 'plot', 0, 0), bod('6', 'plot', 1, 0), bod('7', 'obruba/Z', 5, 5), bod('8', 'obruba', 5, 6), bod('9', 'šachta', 1, 1), bod('10', 'šachta', 2, 2)];
    const L = K.linieZKodu(B, { souradnice: xy });
    assert.deepEqual(L.map((l) => [l.kod, l.body.map((b) => b.name)]), [['plot', ['1', '3', '4']], ['plot', ['5', '6']], ['obruba', ['7', '8']]]);
    blizko(L[0].delka, 10);
    assert.equal(L[0].plocha, null);
});

test('linieZKodu: /U uzavře (plocha čtverce), samotný bod linii netvoří', () => {
    const B = [bod('a', 'budova/Z', 0, 0), bod('b', 'budova', 10, 0), bod('c', 'budova', 10, 10), bod('d', 'budova/U', 0, 10), bod('e', 'plot', 50, 50)];
    const L = K.linieZKodu(B, { souradnice: xy });
    assert.equal(L.length, 1);
    assert.equal(L[0].uzavrena, true);
    blizko(L[0].plocha, 100); blizko(L[0].delka, 40);
});

test('delkaPlocha: uzavřená se 2 vrcholy plochu nemá', () => {
    assert.deepEqual(K.delkaPlocha([{ e: 0, n: 0 }, { e: 3, n: 4 }], true), { delka: 5, plocha: null });
});

test('gsiSlovo: 24 znaků, mm se znaménkem, text bez diakritiky zarovnaný nulami', () => {
    assert.equal(K.gsiSlovo('81', '..00', 741812.38), '81..00+0000000741812380 ');
    assert.equal(K.gsiSlovo('82', '..00', -12.3456), '82..00-0000000000012346 ');
    assert.equal(K.gsiSlovo('11', '0001', 'P 12'), '110001+000000000000P_12 ');
    assert.equal(K.gsiSlovo('71', '....', 'šachta'), '71....+0000000000sachta ');
    assert.equal(K.gsiSlovo('11', '0001', 'X'.repeat(20)).length, 24);
});

test('prusecikKruznic: dvě řešení, dotyk, daleko, uvnitř, stejné středy', () => {
    const r = K.prusecikKruznic({ x: 0, y: 0 }, 5, { x: 8, y: 0 }, 5).r.map((p) => [Math.round(p.x * 1e6) / 1e6, Math.round(p.y * 1e6) / 1e6]).sort((a, b) => a[1] - b[1]);
    assert.deepEqual(r, [[4, -3], [4, 3]]);
    assert.equal(K.prusecikKruznic({ x: 0, y: 0 }, 4, { x: 8, y: 0 }, 4).r.length, 1);
    assert.equal(K.prusecikKruznic({ x: 0, y: 0 }, 2, { x: 8, y: 0 }, 2).duvod, 'daleko');
    assert.equal(K.prusecikKruznic({ x: 0, y: 0 }, 10, { x: 1, y: 0 }, 2).duvod, 'uvnitr');
    assert.equal(K.prusecikKruznic({ x: 1, y: 1 }, 3, { x: 1, y: 1 }, 3).duvod, 'stejne');
});
